---
{
    "title": "01 Deploy Doris Operator",
    "language": "en",
    "description": "Use Doris Operator 26.0.1 as an example to install Apache Doris Operator on Kubernetes: install the CRDs with server-side apply, pin the Operator image version, wait for the controller to become ready, and run integrated storage and compute and compute-storage decoupled clusters in the same Kubernetes cluster.",
    "keywords": ["Doris Operator", "Kubernetes", "K8s", "CRD", "Operator deployment", "integrated storage and compute", "server-side apply"]
}
---

This page uses Doris Operator 26.0.1 as an example to describe how to install Doris Operator in three steps: install the CRDs, deploy the Operator, and wait for the Operator to become ready. The Operator and the Doris clusters created later are in the `doris` namespace. Before you start, complete the [preparation checks](../doris-operator/preparation.mdx).

The commands on this page can be run repeatedly. The CRDs, the deployment manifest, and the Operator image use the same version, so you do not pick up unreleased changes from the `master` branch or the `latest` image.

## Step 1: Install the CRDs

```shell
DORIS_OPERATOR_VERSION=26.0.1
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

Expected output:

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

`crds.yaml` contains both `DorisCluster` for the integrated storage and compute mode and `DorisDisaggregatedCluster` for the compute-storage decoupled mode. The CRD file is larger than 1 MB, so `--server-side` is required: a regular `kubectl apply` fails because the `last-applied-configuration` annotation exceeds the size limit, and `kubectl create` fails with `AlreadyExists` when it is run again.

## Step 2: Deploy the Operator

Download the deployment manifest of the same version and pin its image to `apache/doris:operator-26.0.1`:

```shell
DORIS_OPERATOR_VERSION=26.0.1
curl -fsSL -o doris-operator.yaml \
  https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/operator.yaml
sed -i.bak "s#apache/doris:operator-latest#apache/doris:operator-${DORIS_OPERATOR_VERSION}#" doris-operator.yaml
grep 'image:' doris-operator.yaml
```

Expected output:

```text
          image: apache/doris:operator-26.0.1
```

The deployment manifest in the `26.0.1` tag still references `apache/doris:operator-latest`, so the `sed` command replaces it with the pinned version. The `-i.bak` form works on both Linux and macOS, and keeps the original file as `doris-operator.yaml.bak`.

After confirming the image version, deploy the Operator:

```shell
kubectl apply -f doris-operator.yaml
```

Expected output:

```text
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
validatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-validate-webhook created
mutatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-mutate-webhook created
secret/doris-operator-secret-cert created
service/doris-operator-service created
deployment.apps/doris-operator created
```

The manifest creates the `doris` namespace, where the Doris cluster is deployed later as well. When you run the command again, `created` in the output changes to `unchanged` or `configured`.

:::tip Tip
If you also plan to deploy a compute-storage decoupled cluster in the same Kubernetes cluster, use `disaggregated-operator.yaml` instead of `operator.yaml`. For details, see [Run both modes in one cluster](#run-both-modes).
:::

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

## Run both modes in one cluster {#run-both-modes}

Integrated storage and compute clusters and compute-storage decoupled clusters can run in the same Kubernetes cluster and share one set of CRDs and one Operator:

- **CRDs**: `crds.yaml` already contains the CRDs of both modes, so you only need to install it once. The CRD installation command in the compute-storage decoupled tutorial is the same as Step 1 and can be run again without errors.
- **Operator**: `operator.yaml` and `disaggregated-operator.yaml` create the same set of resources (the `doris-operator` Deployment and ServiceAccount in the `doris` namespace, the cluster-scoped `doris-operator` ClusterRole, and so on) and both start the controllers for both modes.
  - In **Doris Operator 26.0.1 and earlier**, `disaggregated-operator.yaml` additionally grants `pods: delete`, `pods/exec: create`, and `events: update` (on `leader-election-role`) compared with `operator.yaml`, which the compute-storage decoupled controller uses. To run both modes on 26.0.1, download `disaggregated-operator.yaml`, pin its image in the same way as Step 2, and run `kubectl apply`; after that, do not apply `operator.yaml` to the cluster again, or those additional permissions are removed.
  - In **Doris Operator releases after 26.0.1**, `operator.yaml` and `disaggregated-operator.yaml` grant the same RBAC permissions.

## Upgrade Doris Operator and RBAC permissions {#upgrade-operator-rbac}

When upgrading from Doris Operator 26.0.1 (or earlier) to **Doris Operator releases after 26.0.1** (required before switching workloads to non-root Doris images or configuring `systemInitMode`, `volumePermissionMigration`, or non-root Workload Group CPU control):

1. **Upgrade CRDs and Operator first**: Apply the target release's `crds.yaml` with `kubectl apply --server-side` and apply the matching `operator.yaml` (or `disaggregated-operator.yaml`) before changing any workload image or CR fields. Existing StatefulSets keep their current image, init containers, and configured runtime identity until you explicitly change those settings.
2. **Verify updated RBAC rules**: If you manage custom RBAC manifests instead of applying the upstream manifest directly, compare against the 26.0.1 `operator.yaml` baseline and ensure the Operator service account includes the following additions:
   - `doris-operator` `ClusterRole`:
     - `pods`: `create`, `delete` (in addition to `get`, `list`, `watch`, `update` in 26.0.1 `operator.yaml`; 26.0.1 `operator.yaml` does not grant `pods: delete`) to run and clean up short-lived image-identity probe Pods and manage Pod lifecycle.
     - `pods/exec`: `create` (unified across both `operator.yaml` and `disaggregated-operator.yaml`).
     - `configmaps`: `create`, `update` (in addition to `get`, `list`, `watch`) to persist PVC permission migration progress in `doris-volume-migration-<hash>`.
     - `events`: `create`, `patch` to record migration, Workload Group helper, and reconciliation events in workload namespaces.
   - `leader-election-role` `Role` (in the Operator namespace):
     - `events`: `update` (in addition to `create` and `patch`).
3. **Note removed unused grants and optional webhooks**: Doris Operator releases after 26.0.1 also drop unused runtime RBAC grants (`clusterrolebindings`, `rolebindings`, `serviceaccounts`, `mutatingwebhookconfigurations`, `validatingwebhookconfigurations`, and `secrets: update`, keeping read-only `secrets` access) and make admission validation webhooks opt-in. After upgrading a standalone YAML deployment with validation disabled, inspect and remove any leftover webhook configurations, `doris-operator-service`, and `doris-operator-secret-cert` from 26.0.1 if they are no longer used.
