---
title: Deploying a Doris Cluster on AWS EKS
sidebar_label: AWS EKS Deployment Recommendations
language: en
description: "How to prepare Amazon EKS for Doris Operator: managed node groups, gp3 volumes, internal load balancers, access to S3 without keys, node settings when privileged containers are not allowed, and how to keep Doris available while nodes are replaced."
---

This page describes how to prepare Amazon EKS before you deploy Doris with Doris Operator. The commands were run on EKS 1.36 with Doris 4.1.6 and Doris Operator 27.0.0.

To follow it, you need the [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html), [eksctl](https://docs.aws.amazon.com/eks/latest/eksctl/installation.html), `kubectl`, and [Helm](https://helm.sh/docs/intro/install/). If you already have a cluster, start with [Use an existing cluster](#existing-cluster).

## Choose how the nodes are managed {#node-management}

Doris keeps its data on the volumes of its Pods. Each time a node is replaced, the Pods on it stop and start again on another node. Choose an option in which you decide when this happens.

| Option | Who replaces nodes | Use it for |
| --- | --- | --- |
| [Managed node group](https://docs.aws.amazon.com/eks/latest/userguide/managed-node-groups.html) (recommended) | You start each upgrade. AWS only replaces nodes that fail | FE, BE, MetaService, and FoundationDB |
| [Karpenter](https://karpenter.sh/) | Karpenter adds and removes nodes by itself, also to save costs | CN and compute groups that scale with the load. [Add an annotation](#node-changes) so that Karpenter does not move running Pods |
| [EKS Auto Mode](https://docs.aws.amazon.com/eks/latest/userguide/automode.html) (not recommended) | AWS replaces each node after 21 days at the latest. You cannot turn this off | Doris has not been tested in this mode |

## Create a cluster

### Step 1: Create the EKS cluster {#create-eks-cluster}

Save the following as `cluster.yaml`. Change the name, the region, the Availability Zones, and the instance type as needed.

```yaml
apiVersion: eksctl.io/v1alpha5
kind: ClusterConfig
metadata:
  name: doris
  region: us-east-1
  version: "1.36"
availabilityZones: [us-east-1a, us-east-1b, us-east-1c]
iam:
  podIdentityAssociations:
  - namespace: kube-system
    serviceAccountName: aws-load-balancer-controller
    wellKnownPolicies:
      awsLoadBalancerController: true
addonsConfig:
  autoApplyPodIdentityAssociations: true
addons:
- name: eks-pod-identity-agent
- name: vpc-cni
- name: coredns
- name: kube-proxy
- name: aws-ebs-csi-driver
managedNodeGroups:
- name: doris
  amiFamily: AmazonLinux2023
  instanceType: m6i.2xlarge
  desiredCapacity: 3
  minSize: 3
  maxSize: 6
  volumeType: gp3
  volumeSize: 100
  privateNetworking: true
  labels:
    workload: doris
```

Create the cluster. This takes about 20 minutes.

```shell
eksctl create cluster -f cluster.yaml
```

- **Operating system**: use Amazon Linux 2023. AWS provides no Amazon Linux 2 images for Kubernetes 1.33 and later.
- **Network**: with `privateNetworking: true`, the nodes have no public addresses. They pull images from Docker Hub through the NAT gateway that eksctl creates.
- **Availability Zones**: three nodes in three zones let Doris survive the loss of one zone. By default, the Operator spreads the Pods over the nodes if it can.
- **Node role**: eksctl creates an IAM role with the permissions that the nodes need. If you create the role yourself, attach `AmazonEKSWorkerNodePolicy` and `AmazonEC2ContainerRegistryPullOnly`. Also attach `AmazonEKS_CNI_Policy` if the VPC CNI add-on has no IAM role of its own.

:::caution
Earlier versions of this page listed `AmazonEC2FullAccess` for the node role. Doris does not need it. Remove it, because every Pod on a node can use the permissions of the node role.
:::

### Step 2: Create a StorageClass {#storage-class}

EKS has no default StorageClass. A PVC that does not name one stays `Pending`. Save the following as `gp3.yaml`:

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: gp3
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: ebs.csi.aws.com
parameters:
  type: gp3
  encrypted: "true"
reclaimPolicy: Delete
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
```

```shell
kubectl apply -f gp3.yaml
```

With `WaitForFirstConsumer`, a volume is created in the zone of the node that runs the Pod. With `reclaimPolicy: Delete`, deleting a PVC deletes the EBS volume and its data.

### Step 3: Install the AWS Load Balancer Controller {#load-balancer}

Skip this step if all clients run in the same Kubernetes cluster.

Without this controller, an older component of EKS handles Services of the type `LoadBalancer`. It creates a Classic Load Balancer, which is open to the internet unless an annotation says otherwise, and [AWS recommends not to use it anymore](https://docs.aws.amazon.com/eks/latest/userguide/network-load-balancing.html).

```shell
VPC_ID=$(aws eks describe-cluster --region us-east-1 --name doris --query cluster.resourcesVpcConfig.vpcId --output text)
helm upgrade --install aws-load-balancer-controller aws-load-balancer-controller \
  --repo https://aws.github.io/eks-charts --version 3.8.0 -n kube-system --wait \
  --set clusterName=doris --set region=us-east-1 --set vpcId=$VPC_ID \
  --set serviceAccount.name=aws-load-balancer-controller --set keepTLSSecret=true
```

Set the following annotations in the `service` field of a component. [Step 5](#deploy-doris) has a complete example.

| Annotation | Value | Effect |
| --- | --- | --- |
| `service.beta.kubernetes.io/aws-load-balancer-type` | `external` | The controller creates a Network Load Balancer |
| `service.beta.kubernetes.io/aws-load-balancer-nlb-target-type` | `ip` | Connections go directly to the Pods |
| `service.beta.kubernetes.io/aws-load-balancer-scheme` | `internal` | Only clients in the VPC and in connected networks can reach it |

:::caution
In a new Doris cluster, `root` and `admin` have no password. Keep the load balancer internal until you have [set both passwords](../integrated-storage-compute/install-config-cluster.md#configure-admin-username-and-password).

If Doris has to be reachable from the internet, set the scheme to `internet-facing` and list the addresses that may connect in `service.beta.kubernetes.io/load-balancer-source-ranges`, for example `203.0.113.0/24`. By default, Doris does not encrypt the connections to its MySQL and HTTP ports, so passwords are sent in plain text.
:::

To close the load balancer, remove the annotations together with `type: LoadBalancer`. Then check in AWS that it is gone.

### Step 4: Give Doris access to S3 without keys {#s3}

Skip this step if Doris does not use S3. Compute-storage decoupled clusters need it for their data. Other clusters can use it for loading, exporting, and backups.

With [EKS Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html), you attach an IAM role to a ServiceAccount, and no access key is stored in Doris or Kubernetes. Use Doris 4.1.5 or later.

Save the following as `s3.yaml` and replace `<your-bucket>`:

```yaml
apiVersion: eksctl.io/v1alpha5
kind: ClusterConfig
metadata:
  name: doris
  region: us-east-1
iam:
  podIdentityAssociations:
  - namespace: doris
    serviceAccountName: doris-s3
    createServiceAccount: true
    permissionPolicy:
      Version: "2012-10-17"
      Statement:
      - Effect: Allow
        Action:
        - s3:ListBucket
        - s3:GetBucketLocation
        - s3:GetBucketVersioning
        - s3:GetLifecycleConfiguration
        Resource: arn:aws:s3:::<your-bucket>
      - Effect: Allow
        Action:
        - s3:PutObject
        - s3:GetObject
        - s3:GetObjectVersion
        - s3:DeleteObject
        - s3:DeleteObjectVersion
        - s3:AbortMultipartUpload
        - s3:ListMultipartUploadParts
        Resource: arn:aws:s3:::<your-bucket>/*
```

```shell
eksctl create podidentityassociation -f s3.yaml
```

Then set `serviceAccount: doris-s3` in `feSpec` and `beSpec`, or in `metaService`, `feSpec`, and each compute group of a compute-storage decoupled cluster. A Pod gets its credentials when it is created, so restart Pods that were already running.

In SQL, also tell Doris where its credentials come from. Set `s3.credentials_provider_type` to `CONTAINER`:

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault PROPERTIES (
    "type" = "S3",
    "provider" = "S3",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.region" = "us-east-1",
    "s3.bucket" = "<your-bucket>",
    "s3.root.path" = "doris",
    "use_path_style" = "false",
    "s3.credentials_provider_type" = "CONTAINER"
);

SELECT * FROM S3(
    "uri" = "s3://<your-bucket>/data/orders.csv",
    "format" = "csv",
    "column_separator" = ",",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.region" = "us-east-1",
    "s3.credentials_provider_type" = "CONTAINER"
);
```

`CREATE REPOSITORY` takes the same property. If it is missing, Doris uses the role of the node instead. The statement then fails with `Status Code: 403`, or with a message that the role `…NodeInstanceRole…` is not authorized.

If you use [IAM roles for service accounts (IRSA)](https://docs.aws.amazon.com/eks/latest/userguide/iam-roles-for-service-accounts.html) instead of EKS Pod Identity, set the property to `WEB_IDENTITY`.

### Step 5: Deploy Doris {#deploy-doris}

[Install Doris Operator](../integrated-storage-compute/install-doris-operator.md). Then save the following as `doris.yaml`. It is a `DorisCluster` with three FEs and three BEs that uses everything from the steps above. Its requests fit on three `m6i.2xlarge` nodes together with the Operator. Choose larger nodes and requests for production. Remove `serviceAccount` if you skipped step 4, and `service` if you skipped step 3.

```yaml
apiVersion: doris.selectdb.com/v1
kind: DorisCluster
metadata:
  name: warehouse
  namespace: doris
spec:
  feSpec:
    replicas: 3
    image: apache/doris:fe-4.1.6
    requests:
      cpu: "2"
      memory: 8Gi
    limits:
      cpu: "4"
      memory: 12Gi
    nodeSelector:
      workload: doris
    serviceAccount: doris-s3
    service:
      type: LoadBalancer
      annotations:
        service.beta.kubernetes.io/aws-load-balancer-type: external
        service.beta.kubernetes.io/aws-load-balancer-nlb-target-type: ip
        service.beta.kubernetes.io/aws-load-balancer-scheme: internal
    persistentVolumes:
    - name: fe-meta
      mountPath: /opt/apache-doris/fe/doris-meta
      persistentVolumeClaimSpec:
        storageClassName: gp3
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 50Gi
  beSpec:
    replicas: 3
    image: apache/doris:be-4.1.6
    requests:
      cpu: "3"
      memory: 16Gi
    limits:
      cpu: "8"
      memory: 16Gi
    nodeSelector:
      workload: doris
    serviceAccount: doris-s3
    persistentVolumes:
    - name: be-storage
      mountPath: /opt/apache-doris/be/storage
      persistentVolumeClaimSpec:
        storageClassName: gp3
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 200Gi
```

```shell
kubectl apply -f doris.yaml
kubectl -n doris get doriscluster warehouse
```

FE and BE are ready after about five minutes, most of which is for pulling the images. The address of the load balancer is the `EXTERNAL-IP` of the FE Service. Connect to it from a machine in the VPC:

```shell
kubectl -n doris get service warehouse-fe-service
mysql -h <EXTERNAL-IP> -P 9030 -uroot
```

For a compute-storage decoupled cluster, use the same annotations, node labels, and StorageClass in the [`DorisDisaggregatedCluster`](../separating-storage-compute/install-doris-cluster.md).

---

## Use an existing cluster {#existing-cluster}

Use a separate node group for Doris, so that other workloads do not compete with it for memory and disk. Then compare your cluster with steps [1](#create-eks-cluster) to [4](#s3) above, and check the settings of the nodes. The following command reads them from a Pod, because the limits in a container differ from those on the node:

```shell
kubectl run node-check --rm -i --restart=Never --image=busybox \
  --overrides='{"spec":{"nodeName":"<node-name>"}}' -- \
  sh -c 'cat /proc/swaps /proc/sys/vm/max_map_count /sys/kernel/mm/transparent_hugepage/enabled; ulimit -n'
```

| Setting | Required by BE | Amazon Linux 2023 on EKS |
| --- | --- | --- |
| Swap | Off. `/proc/swaps` shows only the header line | Off |
| `vm.max_map_count` | At least `2000000` | `524288`. By default, the Operator raises it with a privileged init container, so you do not have to change anything |
| Transparent huge pages | `[madvise]` or `[never]` | `[madvise]` |
| Open files (`ulimit -n`) | At least `60000` | `65536` |

The container runtime sets the limit of open files. Entries in `/etc/security/limits.conf` of the node have no effect on containers.

On Bottlerocket, swap is on by default since Kubernetes 1.35. BE does not start with swap, so [turn it off](#no-privileged-mode) in the user data of the node.

---

## If privileged containers are not allowed {#no-privileged-mode}

By default, BE has an init container that runs in privileged mode and sets `vm.max_map_count`. If your policies forbid this, set the value when a node starts.

**With eksctl**, add `preBootstrapCommands` to the node group:

```yaml
managedNodeGroups:
- name: doris
  # ...
  preBootstrapCommands:
  - echo 'vm.max_map_count=2000000' > /etc/sysctl.d/99-zz-doris.conf
  - sysctl -p /etc/sysctl.d/99-zz-doris.conf
```

**With a launch template**, for example in the EC2 console or in Terraform, use the following user data. It must have this MIME format. With a plain shell script, AWS fails to create the node group.

```text
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="BOUNDARY"

--BOUNDARY
Content-Type: text/x-shellscript; charset="us-ascii"

#!/bin/bash
echo 'vm.max_map_count=2000000' > /etc/sysctl.d/99-zz-doris.conf
sysctl -p /etc/sysctl.d/99-zz-doris.conf

--BOUNDARY--
```

Load only this file, as in the example. `sysctl --system` also reads `/etc/sysctl.conf`, which sets the value back to `524288`.

**On Bottlerocket**, use these settings:

```toml
[settings.kernel.sysctl]
"vm.max_map_count" = "2000000"

[settings.kernel.zram]
size = "0"
```

A change of the user data applies to new nodes only. Replace the existing nodes, and check the value with the command from [Use an existing cluster](#existing-cluster). Then tell the Operator that the nodes are prepared:

- Images that run as root: set [`skipDefaultSystemInit: true`](preparation.mdx#skip-default-system-init).
- [Non-root images](../upgrade-to-non-root.md#pod-settings): set `systemInitMode: NodePrepared`. With these images, Doris also runs in a namespace that enforces the `restricted` Pod Security Standard.

---

## Keep Doris available while nodes change {#node-changes}

Nodes are replaced when you upgrade a node group, when a machine fails, or when Karpenter saves costs. [Maintenance and failures of Kubernetes nodes](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/node_maintenance.md) has the details, the manifests, and the times that were measured on EKS. In short:

- **Create a PodDisruptionBudget for each component** before you upgrade a node group. The Operator does not create one. In a test with three FEs and four BEs, writes stopped for 236 seconds without budgets and for 99 seconds with them.
- **Tell Karpenter not to move Doris.** Add the annotation `karpenter.sh/do-not-disrupt: "true"` to the `annotations` of the CN or the compute group. Otherwise, Karpenter can move a Pod from a node that is not fully used. The queries of a compute group with one Pod then failed for 130 seconds.
- **Keep spare capacity in each Availability Zone.** An EBS volume cannot leave its zone. If a zone has no room, a Pod with a volume in this zone stays `Pending`.
- **Count the volumes.** An `m6i.2xlarge` takes about 24 EBS volumes. Each FE and BE needs one for each entry in `persistentVolumes`. When the limit is reached, new Pods stay `Pending` with `node(s) exceed max volume count`, even if CPU and memory are free.
- **Let Pods wait for the load balancer.** Label the namespace:

  ```shell
  kubectl label namespace doris elbv2.k8s.aws/pod-readiness-gate-inject=enabled
  ```

  The label applies to Pods that are created later, so it takes effect with the next rolling restart. Kubernetes then restarts an FE only when the load balancer sends requests to the previous one. Without the label, reads of user tables through the load balancer failed for up to 39 seconds during a rolling restart of three FEs. With it, none failed. The restart of each FE takes 35 to 50 seconds longer.
- **Retry in the client.** Writes stop for about a minute when the master FE changes. Queries of `information_schema.tables`, with which dbt lists the tables, for example, fail during this time too, because Doris sends them to the master FE. Use a connection timeout of 1 to 2 seconds, because the load balancer can still hand out the address of a zone whose FE has just stopped.

---

## Pull the images from Amazon ECR

The BE image is about 3 GB. Every new node pulls it from Docker Hub, which limits anonymous pulls, and through the NAT gateway, which charges for each GB. Copy the images to Amazon ECR if you add nodes often or if the nodes cannot reach Docker Hub. Copy them for all architectures, for example with [crane](https://github.com/google/go-containerregistry/tree/main/cmd/crane):

```shell
aws ecr create-repository --region us-east-1 --repository-name doris
aws ecr get-login-password --region us-east-1 | crane auth login -u AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com
crane copy apache/doris:be-4.1.6 <account-id>.dkr.ecr.us-east-1.amazonaws.com/doris:be-4.1.6
```

The node role from [Step 1](#create-eks-cluster) can already pull from Amazon ECR, so no `imagePullSecrets` are needed.

---

## FAQ

### Q: A PVC stays `Pending`. What is missing?

Run `kubectl -n doris describe pvc <name>`. The usual causes are a missing default StorageClass ([step 2](#storage-class)) and a missing `aws-ebs-csi-driver` add-on. `waiting for first consumer` is normal until the Pod has a node.

### Q: The Service has no `EXTERNAL-IP`. What is wrong?

Run `kubectl -n doris describe service warehouse-fe-service`. If the events show `AccessDenied` for `elasticloadbalancing`, the AWS Load Balancer Controller started before its Pod Identity association existed. Restart it:

```shell
kubectl -n kube-system rollout restart deployment aws-load-balancer-controller
```

### Q: The node group fails with a message about user data. Why?

The user data of the launch template is a plain shell script. Use the [MIME format](#no-privileged-mode).

### Q: How long does it take until Doris runs on a new node?

Plan for four to five minutes. In a test, the machine was ready after about 40 seconds, and pulling the BE image took another 70 to 80 seconds. A root volume with four times the throughput saved only 11 to 14 seconds. If this is too long, keep a spare node.
