---
title: 在 AWS EKS 上部署 Doris 集群
sidebar_label: AWS EKS 部署建议
language: zh-CN
description: "使用 Doris Operator 前如何准备 Amazon EKS：托管节点组、gp3 存储卷、内网负载均衡、不写密钥访问 S3、不允许特权容器时的节点设置，以及更换节点时如何保持 Doris 可用。"
---

本文介绍使用 Doris Operator 部署 Doris 之前，如何准备 Amazon EKS。文中的命令在 EKS 1.36、Doris 4.1.6 和 Doris Operator 27.0.0 上执行过。

需要先安装 [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)、[eksctl](https://docs.aws.amazon.com/eks/latest/eksctl/installation.html)、`kubectl` 和 [Helm](https://helm.sh/docs/intro/install/)。如果已有集群，请从[使用已有集群](#existing-cluster)开始。

## 选择节点的管理方式 {#node-management}

Doris 的数据保存在 Pod 的存储卷上。每更换一个节点，上面的 Pod 都要停止，再到其他节点上启动。请选择由你决定更换时间的方式。

| 方式 | 谁更换节点 | 适用范围 |
| --- | --- | --- |
| [托管节点组](https://docs.aws.amazon.com/eks/latest/userguide/managed-node-groups.html)（推荐） | 每次升级由你发起，AWS 只更换出故障的节点 | FE、BE、MetaService 和 FoundationDB |
| [Karpenter](https://karpenter.sh/) | Karpenter 自行增减节点，也会为了节省费用更换节点 | 随负载伸缩的 CN 和计算组。需要[添加注解](#node-changes)，避免 Karpenter 迁移运行中的 Pod |
| [EKS 自治模式（Auto Mode）](https://docs.aws.amazon.com/eks/latest/userguide/automode.html)（不推荐） | 每个节点最多运行 21 天，到期由 AWS 更换，无法关闭 | Doris 没有在该模式下测试过 |

## 新建集群

### 第 1 步：创建 EKS 集群 {#create-eks-cluster}

将以下内容保存为 `cluster.yaml`，并按需修改名称、地域、可用区和实例类型。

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

创建集群，大约需要 20 分钟。

```shell
eksctl create cluster -f cluster.yaml
```

- **操作系统**：使用 Amazon Linux 2023。从 Kubernetes 1.33 起，AWS 不再提供 Amazon Linux 2 镜像。
- **网络**：设置 `privateNetworking: true` 后，节点没有公网地址，通过 eksctl 创建的 NAT 网关从 Docker Hub 拉取镜像。
- **可用区**：三个节点分布在三个可用区，一个可用区发生故障时 Doris 仍然可用。默认情况下，Operator 会尽量将 Pod 分散到不同的节点。
- **节点角色**：eksctl 会创建 IAM 角色，并授予节点所需的权限。如果自行创建角色，请附加 `AmazonEKSWorkerNodePolicy` 和 `AmazonEC2ContainerRegistryPullOnly`；如果 VPC CNI 插件没有自己的 IAM 角色，还需要附加 `AmazonEKS_CNI_Policy`。

:::caution 注意
本文的早期版本要求为节点角色授予 `AmazonEC2FullAccess`。Doris 不需要该权限，请将其移除，因为节点上的所有 Pod 都可以使用节点角色的权限。
:::

### 第 2 步：创建 StorageClass {#storage-class}

EKS 没有默认的 StorageClass，没有指定 StorageClass 的 PVC 会一直处于 `Pending` 状态。将以下内容保存为 `gp3.yaml`：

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

设置 `WaitForFirstConsumer` 后，存储卷会创建在 Pod 所在节点的可用区。设置 `reclaimPolicy: Delete` 后，删除 PVC 会同时删除 EBS 卷和其中的数据。

### 第 3 步：安装 AWS Load Balancer Controller {#load-balancer}

如果所有客户端都运行在同一个 Kubernetes 集群中，可以跳过这一步。

没有该控制器时，`LoadBalancer` 类型的 Service 由 EKS 自带的旧组件处理。旧组件创建的是 Classic Load Balancer，没有注解说明时会对公网开放，[AWS 已不推荐使用](https://docs.aws.amazon.com/eks/latest/userguide/network-load-balancing.html)。

```shell
VPC_ID=$(aws eks describe-cluster --region us-east-1 --name doris --query cluster.resourcesVpcConfig.vpcId --output text)
helm upgrade --install aws-load-balancer-controller aws-load-balancer-controller \
  --repo https://aws.github.io/eks-charts --version 3.8.0 -n kube-system --wait \
  --set clusterName=doris --set region=us-east-1 --set vpcId=$VPC_ID \
  --set serviceAccount.name=aws-load-balancer-controller --set keepTLSSecret=true
```

在组件的 `service` 字段中设置以下注解，完整示例见[第 5 步](#deploy-doris)。

| 注解 | 值 | 作用 |
| --- | --- | --- |
| `service.beta.kubernetes.io/aws-load-balancer-type` | `external` | 由该控制器创建 Network Load Balancer |
| `service.beta.kubernetes.io/aws-load-balancer-nlb-target-type` | `ip` | 连接直接发送到 Pod |
| `service.beta.kubernetes.io/aws-load-balancer-scheme` | `internal` | 只有 VPC 内和与其连通的网络中的客户端可以访问 |

:::caution 注意
新建的 Doris 集群中，`root` 和 `admin` 用户没有密码。[设置好这两个密码](../integrated-storage-compute/install-config-cluster.md#配置管理用户名和密码)之前，请只使用内网负载均衡。

如果必须从公网访问 Doris，请将 `aws-load-balancer-scheme` 设置为 `internet-facing`，并在 `service.beta.kubernetes.io/load-balancer-source-ranges` 中列出允许访问的地址，例如 `203.0.113.0/24`。Doris 的 MySQL 端口和 HTTP 端口默认不加密，密码会以明文传输。
:::

如需关闭负载均衡，请同时移除这些注解和 `type: LoadBalancer`，然后在 AWS 上确认负载均衡已经删除。

### 第 4 步：不写密钥访问 S3 {#s3}

如果 Doris 不使用 S3，可以跳过这一步。存算分离集群的数据保存在 S3 上，需要完成这一步；其他集群可以用它进行导入、导出和备份。

使用 [EKS Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html) 时，IAM 角色与 ServiceAccount 关联，Doris 和 Kubernetes 中都不保存访问密钥。请使用 Doris 4.1.5 或更高版本。

将以下内容保存为 `s3.yaml`，并替换 `<your-bucket>`：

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

然后在 `feSpec` 和 `beSpec` 中设置 `serviceAccount: doris-s3`；存算分离集群则在 `metaService`、`feSpec` 和每个计算组中设置。Pod 在创建时获得凭证，因此已经运行的 Pod 需要重启。

在 SQL 中，还需要告诉 Doris 从哪里获取凭证：将 `s3.credentials_provider_type` 设置为 `CONTAINER`。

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

`CREATE REPOSITORY` 也使用该属性。如果没有设置，Doris 会改用节点角色，语句报错 `Status Code: 403`，或者提示角色 `…NodeInstanceRole…` 没有权限。

如果使用的是 [IAM roles for service accounts（IRSA）](https://docs.aws.amazon.com/eks/latest/userguide/iam-roles-for-service-accounts.html)，而不是 EKS Pod Identity，请将该属性设置为 `WEB_IDENTITY`。

### 第 5 步：部署 Doris {#deploy-doris}

[安装 Doris Operator](../integrated-storage-compute/install-doris-operator.md)，然后将以下内容保存为 `doris.yaml`。这是一个包含 3 个 FE 和 3 个 BE 的 `DorisCluster`，用到了上面各步准备的内容。示例中的 `requests` 可以和 Operator 一起放进三个 `m6i.2xlarge` 节点，生产环境请选用更大的节点和 `requests`。如果跳过了第 4 步，请删除 `serviceAccount`；如果跳过了第 3 步，请删除 `service`。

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

FE 和 BE 大约 5 分钟后就绪，其中大部分时间用于拉取镜像。负载均衡的地址是 FE Service 的 `EXTERNAL-IP`，请从 VPC 内的机器连接：

```shell
kubectl -n doris get service warehouse-fe-service
mysql -h <EXTERNAL-IP> -P 9030 -uroot
```

部署存算分离集群时，在 [`DorisDisaggregatedCluster`](../separating-storage-compute/install-doris-cluster.md) 中使用相同的注解、节点标签和 StorageClass。

---

## 使用已有集群 {#existing-cluster}

请为 Doris 使用独立的节点组，避免其他工作负载与 Doris 争用内存和磁盘。然后对照上面的[第 1 步](#create-eks-cluster)到[第 4 步](#s3)检查集群，并检查节点的系统设置。以下命令从 Pod 中读取这些设置，因为容器内的限制与节点上的不同：

```shell
kubectl run node-check --rm -i --restart=Never --image=busybox \
  --overrides='{"spec":{"nodeName":"<node-name>"}}' -- \
  sh -c 'cat /proc/swaps /proc/sys/vm/max_map_count /sys/kernel/mm/transparent_hugepage/enabled; ulimit -n'
```

| 设置 | BE 的要求 | EKS 上的 Amazon Linux 2023 |
| --- | --- | --- |
| swap | 关闭，即 `/proc/swaps` 只有表头 | 已关闭 |
| `vm.max_map_count` | 不小于 `2000000` | `524288`。默认情况下，Operator 会通过特权初始化容器调高该值，无需修改 |
| 透明大页 | `[madvise]` 或 `[never]` | `[madvise]` |
| 打开文件数（`ulimit -n`） | 不小于 `60000` | `65536` |

打开文件数的限制由容器运行时设置，节点上 `/etc/security/limits.conf` 中的配置对容器不起作用。

从 Kubernetes 1.35 起，Bottlerocket 默认开启 swap。开启 swap 时 BE 无法启动，请在节点的 user data 中[将其关闭](#no-privileged-mode)。

---

## 不允许特权容器时 {#no-privileged-mode}

默认情况下，BE 有一个以特权模式运行的初始化容器，用于设置 `vm.max_map_count`。如果安全策略不允许，请在节点启动时设置该值。

**使用 eksctl 时**，在节点组中添加 `preBootstrapCommands`：

```yaml
managedNodeGroups:
- name: doris
  # ...
  preBootstrapCommands:
  - echo 'vm.max_map_count=2000000' > /etc/sysctl.d/99-zz-doris.conf
  - sysctl -p /etc/sysctl.d/99-zz-doris.conf
```

**使用启动模板时**（例如在 EC2 控制台或 Terraform 中），使用以下 user data。必须采用这种 MIME 格式；如果直接填写 Shell 脚本，AWS 创建节点组会失败。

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

请像示例中那样只加载这一个文件。`sysctl --system` 还会读取 `/etc/sysctl.conf`，将该值改回 `524288`。

**使用 Bottlerocket 时**，采用以下设置：

```toml
[settings.kernel.sysctl]
"vm.max_map_count" = "2000000"

[settings.kernel.zram]
size = "0"
```

修改 user data 只对新节点生效。请更换现有节点，并使用[使用已有集群](#existing-cluster)中的命令检查该值，然后告诉 Operator 节点已经准备好：

- 以 root 运行的镜像：设置 [`skipDefaultSystemInit: true`](preparation.mdx#skip-default-system-init)。
- [非 root 镜像](../upgrade-to-non-root.md#pod-settings)：设置 `systemInitMode: NodePrepared`。使用这类镜像时，Doris 也可以在强制执行 `restricted` Pod 安全标准的命名空间中运行。

---

## 更换节点时保持 Doris 可用 {#node-changes}

升级节点组、机器发生故障，或者 Karpenter 为节省费用调整节点时，节点都会被更换。详细说明、可直接使用的清单，以及在 EKS 上测得的时间，参见 [Maintenance and failures of Kubernetes nodes](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/node_maintenance.md)。要点如下：

- **为每个组件创建 PodDisruptionBudget**，再升级节点组。Operator 不会创建它。在 3 个 FE、4 个 BE 的测试中，没有 PodDisruptionBudget 时写入中断 236 秒，有则中断 99 秒。
- **告诉 Karpenter 不要迁移 Doris。** 在 CN 或计算组的 `annotations` 中添加 `karpenter.sh/do-not-disrupt: "true"`。否则，Karpenter 可能将 Pod 从没有用满的节点上移走；在测试中，只有一个 Pod 的计算组因此查询失败了 130 秒。
- **每个可用区都留出空余资源。** EBS 卷不能离开所在的可用区。如果该可用区没有空余资源，使用该卷的 Pod 会一直处于 `Pending` 状态。
- **计算存储卷的数量。** 一个 `m6i.2xlarge` 节点大约可以挂载 24 个 EBS 卷，每个 FE 和 BE 的每一项 `persistentVolumes` 占用一个。达到上限后，即使 CPU 和内存有空余，新的 Pod 也会处于 `Pending` 状态，并提示 `node(s) exceed max volume count`。
- **让 Pod 等待负载均衡。** 为命名空间添加标签：

  ```shell
  kubectl label namespace doris elbv2.k8s.aws/pod-readiness-gate-inject=enabled
  ```

  该标签只对之后创建的 Pod 生效，因此从下一次逐个重启开始起作用：负载均衡开始向上一个 FE 发送请求之后，Kubernetes 才会重启下一个 FE。逐个重启 3 个 FE 时，没有该标签，经过负载均衡读取用户表最长中断 39 秒；有该标签则没有失败。每个 FE 的重启会多用 35～50 秒。
- **在客户端重试。** 更换 Master FE 时，写入会中断约一分钟。这段时间查询 `information_schema.tables` 也会失败（例如 dbt 用它列出表），因为 Doris 会把这类查询交给 Master FE。请将连接超时设置为 1～2 秒，因为在某个可用区的 FE 刚停止时，负载均衡仍可能返回该可用区的地址。

---

## 从 Amazon ECR 拉取镜像

BE 镜像约 3 GB。每个新节点都要从 Docker Hub 拉取它，而 Docker Hub 限制匿名拉取的次数，NAT 网关也按流量收费。如果经常增加节点，或者节点无法访问 Docker Hub，请将镜像复制到 Amazon ECR。复制时请包含所有架构，例如使用 [crane](https://github.com/google/go-containerregistry/tree/main/cmd/crane)：

```shell
aws ecr create-repository --region us-east-1 --repository-name doris
aws ecr get-login-password --region us-east-1 | crane auth login -u AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com
crane copy apache/doris:be-4.1.6 <account-id>.dkr.ecr.us-east-1.amazonaws.com/doris:be-4.1.6
```

[第 1 步](#create-eks-cluster)中的节点角色已经可以从 Amazon ECR 拉取镜像，无需设置 `imagePullSecrets`。

---

## 常见问题

### Q: PVC 一直处于 `Pending` 状态，缺了什么？

执行 `kubectl -n doris describe pvc <name>` 查看。常见原因是没有默认的 StorageClass（见[第 2 步](#storage-class)），或者没有安装 `aws-ebs-csi-driver` 插件。Pod 分配到节点之前，显示 `waiting for first consumer` 是正常的。

### Q: Service 没有 `EXTERNAL-IP`，哪里出了问题？

执行 `kubectl -n doris describe service warehouse-fe-service` 查看。如果事件中有关于 `elasticloadbalancing` 的 `AccessDenied`，说明 AWS Load Balancer Controller 启动时，它的 Pod Identity 关联还没有创建。请重启该控制器：

```shell
kubectl -n kube-system rollout restart deployment aws-load-balancer-controller
```

### Q: 创建节点组失败，提示 user data 有问题，为什么？

启动模板的 user data 直接填写了 Shell 脚本，请改用 [MIME 格式](#no-privileged-mode)。

### Q: 在新节点上启动 Doris 需要多长时间？

请按 4～5 分钟估计。在测试中，机器约 40 秒后可用，拉取 BE 镜像又用了 70～80 秒；将系统盘的吞吐量提高到 4 倍，只节省了 11～14 秒。如果等不了这么久，请预留一个空闲节点。
