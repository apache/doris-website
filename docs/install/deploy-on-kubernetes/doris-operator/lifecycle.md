---
{
    "title": "Doris Operator Lifecycle Management",
    "sidebar_label": "Lifecycle Management",
    "language": "en",
    "description": "Explains the main behavior of Doris Operator during cluster creation, scaling, configuration changes, rolling updates, and deletion.",
    "keywords": ["Doris Operator lifecycle", "scale out", "scale in", "rolling update", "configuration change", "DorisCluster", "DorisDisaggregatedCluster"]
}
---

Doris Operator manages Doris clusters through the Reconcile loop. After a Doris custom resource is changed, the Operator updates underlying Kubernetes resources according to the new desired state and, when needed, performs Doris metadata-level actions.

This document explains the operational semantics behind those changes.

## Cluster creation

When you create a `DorisCluster` or `DorisDisaggregatedCluster`, the Operator creates the underlying Kubernetes resources according to the component configuration in the resource.

For compute-storage integrated clusters, FE is usually created first:

![Cluster creation flow for DorisCluster](/images/doris-operator/mermaid/11-lifecycle-doriscluster-creation.jpg)

For compute-storage decoupled clusters, MetaService is created first:

![Cluster creation flow for DorisDisaggregatedCluster](/images/doris-operator/mermaid/12-lifecycle-decoupled-cluster-creation.jpg)

If dependencies are not ready, the Operator keeps waiting and retries in later Reconcile loops.

## Scale out

Scaling out is usually done by increasing a component's `replicas` field. For example:

```yaml
spec:
  beSpec:
    replicas: 5
```

After the Operator detects the change, it updates the corresponding `StatefulSet`. Kubernetes creates the new Pods, and the Operator continues checking readiness and updating CR `status`.

For compute-storage decoupled clusters, scaling out a ComputeGroup is done in the same way:

```yaml
spec:
  computeGroups:
    - uniqueId: adhoc-query
      replicas: 5
```

Pay attention to:

- Whether the cluster has enough CPU, memory, and storage.
- Whether new Pods can be scheduled.
- Whether PVCs can be bound.
- Whether new nodes can register with the Doris cluster.

## Scale in

Scale-in is riskier than scale-out because it may affect data replicas, metadata quorum, node roles, or service capacity.

:::caution Caution
Before scaling in a production cluster, confirm Doris replica status, business traffic, and rollback options.
:::

### Compute-storage integrated clusters

Scale-in risks differ by component:

| Component | Main concern |
| --- | --- |
| FE | The Operator removes Observers from Doris before it stops them. It does not remove Followers, because Doris needs more than half of them |
| BE | The Operator does not move data. Decommission the BE in Doris first |
| CN | No data replicas, but scale-in affects compute capacity and cache |
| Broker | Check whether external access tasks still depend on it |

For the steps, see [Node Scale-In](../integrated-storage-compute/cluster-operation.md#node-scale-in). This behavior applies to Doris Operator 27.0.0 and later.

### Compute-storage decoupled clusters

When scaling in a ComputeGroup, Doris metadata-level actions may be required. The behavior depends on `enableDecommission`:

| Configuration | Behavior |
| --- | --- |
| `enableDecommission: true` | The nodes hand their work over to the nodes that stay before they are removed |
| `enableDecommission: false` | One node after the other finishes its running work and is removed |

Before scaling in, confirm current data distribution and business traffic. For the steps, see [Scale Compute Capacity](../separating-storage-compute/config-cg.md#scaling-compute-groups).

## Configuration changes

Doris startup configuration is usually mounted through `ConfigMap`. Whether a change requires a restart depends on the configuration type and Operator settings.

For compute-storage integrated clusters:

```yaml
spec:
  enableRestartWhenConfigChange: true
```

When this is enabled, core ConfigMap changes can trigger a rolling restart.

Check the following when changing configuration:

- Whether ConfigMap keys match component requirements, such as `fe.conf`.
- Whether configured directories match PVC mount paths.
- Whether ports, FQDN, and authentication settings match the Kubernetes network model.
- Whether the change takes effect only after component restart.

## Rolling updates

Changing component images, some Pod template fields, or configuration hashes can trigger a StatefulSet rolling update.

Recommended practice:

- Perform the update during off-peak hours.
- Make sure the cluster has no unresolved failures first.
- Confirm client retry behavior.
- Follow Doris version upgrade documentation for upgrade order. If you change the images of BE and FE at the same time, Doris Operator 27.0.0 and later update FE only after all BEs run the new image and are ready.

### FE JVM heap settings after an Operator upgrade

Starting with Doris Operator 26.1.0, new clusters with an FE container memory limit default to 80% of that limit for both the initial and maximum JVM heap. Existing clusters keep their previous heap settings by default when you upgrade the Operator. To switch policies and roll the FE Pods during a maintenance window, see [Enable automatic sizing after upgrading the Operator](../separating-storage-compute/config-fe.md#enable-fe-heap-after-operator-upgrade).

## Cluster deletion

After the Doris custom resource is deleted, the Operator enters cleanup flow and removes Kubernetes resources that it manages.

Before deletion, confirm:

- Whether PVCs should be retained.
- Whether object storage, FoundationDB, or other external dependencies are shared.
- Whether data and metadata backups are needed.
- Whether clients are still connected.

:::caution Caution
Deleting the CR can remove the corresponding Kubernetes resources. Confirm cleanup scope and backup strategy before proceeding.
:::

## Observing lifecycle operations

Lifecycle completion should be judged using CR `status`, Kubernetes resource state, and Doris component state together.

```shell
kubectl get dcr -n ${namespace}
kubectl describe dcr ${cluster_name} -n ${namespace}
kubectl get ddc -n ${namespace}
kubectl describe ddc ${cluster_name} -n ${namespace}
kubectl get pod,sts,svc,pvc -n ${namespace}
```

If status does not converge for a long time, continue with Operator logs and Kubernetes Events to determine whether the problem is in scheduling, storage binding, configuration mounting, node registration, or Doris metadata operations.
