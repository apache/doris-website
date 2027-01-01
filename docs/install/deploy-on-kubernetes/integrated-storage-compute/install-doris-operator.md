---
{
    "title": "01 Deploy Doris Operator",
    "language": "en",
    "description": "Use Doris Operator 27.0.0 as an example to install Apache Doris Operator on Kubernetes with YAML manifests or Helm: install the CRDs with server-side apply, deploy the Operator, wait for the controller to become ready, and run integrated storage and compute and compute-storage decoupled clusters in the same Kubernetes cluster.",
    "keywords": ["Doris Operator", "Kubernetes", "K8s", "CRD", "Operator deployment", "Helm", "integrated storage and compute", "server-side apply"]
}
---

This page uses Doris Operator 27.0.0 as an example to describe how to install Doris Operator in three steps: install the CRDs, deploy the Operator, and wait for the Operator to become ready. You can also [install it with Helm](#install-with-helm). The Operator and the Doris clusters created later are in the `doris` namespace. Before you start, complete the [preparation checks](../doris-operator/preparation.mdx).

If an earlier version of Doris Operator already runs in this Kubernetes cluster, follow [Upgrade Doris Operator](../upgrade-operator.md) instead.

The commands on this page can be run repeatedly. The CRDs, the deployment manifest, and the Operator image use the same version, so you do not pick up unreleased changes from the `master` branch.

## Step 1: Install the CRDs

```shell
DORIS_OPERATOR_VERSION=27.0.0
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

Expected output:

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisscaletargets.autoscaling.doris.apache.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

`crds.yaml` contains `DorisCluster` for the integrated storage and compute mode, `DorisDisaggregatedCluster` for the compute-storage decoupled mode, and `DorisScaleTarget`, which the Operator uses for autoscaling. The CRD file is larger than 1 MB, so `--server-side` is required: a regular `kubectl apply` fails because the `last-applied-configuration` annotation exceeds the size limit, and `kubectl create` fails with `AlreadyExists` when it is run again.

## Step 2: Deploy the Operator

Apply the deployment manifest of the same version:

```shell
DORIS_OPERATOR_VERSION=27.0.0
kubectl apply -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/operator.yaml
```

Expected output:

```text
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
deployment.apps/doris-operator created
```

The manifest uses the image `apache/doris:operator-27.0.0`. If the nodes pull images from a private registry, download the manifest first and change its `image` before you apply it.

The manifest creates the `doris` namespace, where the Doris cluster is deployed later as well. When you run the command again, `created` in the output changes to `unchanged` or `configured`.

## Step 3: Wait for the Operator to become ready

```shell
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
kubectl -n doris get pods
```

Expected output:

```text
deployment "doris-operator" successfully rolled out
NAME                              READY   STATUS    RESTARTS   AGE
doris-operator-5665bb679c-ttdh5   1/1     Running   0          20s
```

When `rollout status` succeeds and the Pod is `1/1 Running`, you can [deploy the Doris cluster](install-doris-cluster.md).

If the wait times out, troubleshoot as follows:

```shell
kubectl -n doris describe pod -l control-plane=doris-operator
kubectl -n doris logs deployment/doris-operator -c dorisoperator --tail=100
```

| Symptom | Common causes |
| --- | --- |
| `Pending` | The nodes do not have enough allocatable resources. The Operator requests 1 CPU / 2Gi |
| `ImagePullBackOff` or `ErrImagePull` | The nodes cannot reach Docker Hub, or the image name is wrong. Check the Events in the `describe` output for the specific error |
| `CrashLoopBackOff` | Check the Operator logs. A common cause is that the CRDs are missing or do not match the Operator version; run Step 1 again |

## Install with Helm {#install-with-helm}

Instead of the three steps above, you can install the Operator with Helm 3.11.3 or later. The chart also installs the CRDs:

```shell
helm repo add doris https://doris.apache.org/charts --force-update
helm repo update doris
helm install operator doris/doris-operator --version 27.0.0 -n doris --create-namespace
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
```

The Helm repository of Apache Doris has the charts from 27.0.0 on. The charts up to 25.8.0 came from another repository. If you have added that one with the name `doris`, `--force-update` replaces it.

To use your own settings, such as the image repository of a private registry, add `-f values.yaml`. `helm show values doris/doris-operator --version 27.0.0` lists the settings.

There are also charts for the clusters: [`doris/doris`](https://github.com/apache/doris-operator/blob/27.0.0/helm-charts/doris/README.md) for the integrated storage and compute mode, and [`doris/doris-disaggregated`](https://github.com/apache/doris-operator/blob/27.0.0/helm-charts/doris-disaggregated/README.md) for the compute-storage decoupled mode. Set the image tags of your Doris version in their values, because their default versions are older.

## Run both modes in one cluster {#run-both-modes}

Integrated storage and compute clusters and compute-storage decoupled clusters can run in the same Kubernetes cluster and share one set of CRDs and one Operator. `crds.yaml` contains the CRDs of both modes, and the Operator starts the controllers for both modes.

In version 27.0.0, `operator.yaml` and `disaggregated-operator.yaml` have the same content, so you can use either of them. In version 26.0.1 and earlier, only `disaggregated-operator.yaml` grants the permissions that the compute-storage decoupled controller needs.
