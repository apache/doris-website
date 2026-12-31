---
{
    "title": "Deploy FoundationDB",
    "language": "en",
    "description": "Install a version-pinned FoundationDB Operator and database on Kubernetes, with mirrored images, resource planning, client compatibility and readiness checks.",
    "keywords": [
        "Doris",
        "Kubernetes",
        "FoundationDB",
        "fdb-kubernetes-operator",
        "resources",
        "VeloDB"
    ]
}
---

[FoundationDB](https://apple.github.io/foundationdb/#overview) (FDB) is a distributed database that provides strong consistency. Doris uses FoundationDB to store metadata in compute-storage decoupled mode.

Prepare a FoundationDB service before deploying Doris. Choose a deployment method based on your environment:

- Deploy directly on machines by following the [manual deployment guide](../../deploy-manually/separating-storage-compute-deploy-manually.md). Make sure MetaService can access FoundationDB after deployment.
- Deploy on Kubernetes with fdb-kubernetes-operator by following the steps below.

## Before you start

To deploy FoundationDB on Kubernetes, prepare:

- A Kubernetes account with permissions to create CRDs, RBAC resources and workloads.
- A writable SSD-backed StorageClass and nodes with enough capacity for the resources listed below.
- Working cluster DNS and connectivity from MetaService to FDB Pods.

The examples use FDB 7.3.69, which requires a compatible 7.3 client library in MetaService. If your Doris version uses a 7.1 client, follow the [FDB 7.1 instructions](#fdb-71). The Operator's client is used by the controller and does not update the client library in MetaService.

:::tip
This guide describes a new FDB installation. If an FDB Operator is already installed, check whether it can be reused to avoid multiple controllers managing the same namespace. CRDs are cluster-wide, so check compatibility with existing FDB clusters before updating them. Plan upgrades to existing clusters separately.
:::

## Versions and image sources

This guide uses the [deployment examples provided by VeloDB FDB Operator](https://github.com/velodb-dev/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb). The CRDs come from the [config/crd/bases](https://github.com/velodb-dev/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/crd/bases) directory of the same repository and match Operator v2.35.0. So that every download returns the same content, the download URLs in this guide are pinned to commit `d062b417991432f511bf907ba8649bf919ebc17d` on the `branch-2.35.0` branch. Compatibility and deployment customizations are described in the [sample guide](https://github.com/velodb-dev/fdb-kubernetes-operator/blob/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb/README.md). The examples use the following images:

| Component | Version | VeloDB image |
| --- | --- | --- |
| FDB Operator / matching CRDs | v2.35.0 | `velodb/fdb-kubernetes-operator:v2.35.0` |
| Controller client initializer / FDB database | 7.3.69 | `velodb/fdb-kubernetes-monitor:7.3.69` |

These images support linux/amd64 and linux/arm64. The examples use `imageType: unified`, so the FDB main container and sidecar share the Monitor image. The controller also uses this image to initialize its client.

Use the CRDs, Operator and cluster examples provided in this guide together. The generic examples directly under `config/samples/` and the Helm chart are separate installation paths; do not mix their controller, client or database settings with these versioned profiles.

## Resource planning {#resource-planning}

Plan resources for both the FDB Operator and the FDB cluster. The Operator requests and limits are **500m CPU / 256Mi**, and its client initializer requests and limits are **10m CPU / 50Mi**.

The VeloDB FDB Operator repository provides single- and double-replica cluster examples. Choose one based on your usage:

| Setting | Single replica (development) | Double replica |
| --- | --- | --- |
| storage / log / stateless Pods | 1 / 1 / 2 | 3 / 4 / 9 |
| Main container requests per Pod | 1 CPU / 1Gi | 1 CPU / 8Gi |
| Main container limits per Pod | 1 CPU / 2Gi | 2 CPU / 8Gi |
| Sidecar requests = limits per Pod | 100m CPU / 256Mi | 100m CPU / 256Mi |
| PVC per storage / log Pod | 10Gi / 10Gi | 200Gi / 100Gi |
| Total Pods / PVCs | 4 / 2 | 16 / 7 |
| Total requests including sidecars | **4.4 CPU / 5Gi** | **17.6 CPU / 132Gi** |
| Total requested PVC capacity | 20Gi | 1000Gi |

The totals include sidecars and exclude the Operator, MS/FE/BE and Kubernetes overhead. Stateless Pods do not need persistent data PVCs. Reserve extra Pod and storage capacity for rolling replacements.

The single-replica example is intended for small functional tests. It uses reduced memory settings, so check memory/cache configuration and watch for OOM errors under your workload. The upstream default is 1 CPU / 8Gi per main container, with equal requests and limits; see [resource requirements](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/warnings.md#resource-requirements).

A double-replica cluster needs at least three independent host failure domains. After deployment, check that storage, log and coordinator processes are distributed appropriately across nodes. The examples use preferred anti-affinity, which allows multiple Pods of the same role on a node. If you require one Pod of each role per node, the nine stateless Pods need at least nine schedulable nodes. See [fault domain configuration](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/fault_domains.md).

For production, use SSD storage and adjust resources based on metadata size, write load and recovery space. The example allocates 200Gi per storage Pod and 100Gi per log Pod; change these values as needed. When several Doris clusters share FDB, plan for their combined load and validate capacity before production use. Each storage/log Pod runs one server; adjust CPU and memory if you increase the number of processes.

## Deploy FoundationDB on Kubernetes

Deploying FoundationDB on Kubernetes involves four steps:

1. Download the deployment files.
2. Deploy the CRDs, FDB Operator and Monitor RBAC.
3. Deploy the FoundationDB cluster.
4. Check the cluster status.

The following steps use the `fdb-system` namespace. The Operator manages FDB clusters only in this namespace. To use another namespace, update the object namespaces and RBAC subject namespaces in the deployment files together.

### Step 1: Download the installation assets

Replace `/path/to/kubeconfig` with the configuration file for your Kubernetes cluster, then check existing FDB resources, controllers and StorageClasses:

```shell
export KUBECONFIG=/path/to/kubeconfig
kubectl --kubeconfig "$KUBECONFIG" get crd foundationdbclusters.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" get deployments -A
kubectl --kubeconfig "$KUBECONFIG" get storageclass
```

If FDB CRDs or a controller already exist, first check whether they can be reused. For a new environment, download the deployment files with the following commands:

```shell
FDB_REF=d062b417991432f511bf907ba8649bf919ebc17d
FDB_CRDS=https://raw.githubusercontent.com/velodb-dev/fdb-kubernetes-operator/${FDB_REF}/config/crd/bases
FDB_ASSETS=https://raw.githubusercontent.com/velodb-dev/fdb-kubernetes-operator/${FDB_REF}/config/samples/velodb
mkdir -p fdb-install && cd fdb-install
for resource in clusters backups restores; do
  curl -fSL "$FDB_CRDS/apps.foundationdb.org_foundationdb${resource}.yaml" -o "fdb-${resource}-crd.yaml"
done
curl -fSL "$FDB_ASSETS/operator.yaml" -o fdb-operator.yaml
curl -fSL "$FDB_ASSETS/monitor-rbac.yaml" -o fdb-monitor-rbac.yaml
# Development profile. Use cluster-double.yaml instead for the double profile.
curl -fSL "$FDB_ASSETS/cluster-single.yaml" -o fdb-cluster.yaml
```

### Step 2: Install CRDs, the controller and Monitor RBAC

The downloaded Operator, initializer and database profiles already use the VeloDB images listed above.

Deploy the CRDs, Operator and Monitor RBAC with the following commands:

```shell
kubectl --kubeconfig "$KUBECONFIG" create namespace fdb-system --dry-run=client -o yaml | \
  kubectl --kubeconfig "$KUBECONFIG" apply -f -
kubectl --kubeconfig "$KUBECONFIG" apply --server-side \
  -f fdb-clusters-crd.yaml -f fdb-backups-crd.yaml -f fdb-restores-crd.yaml
kubectl --kubeconfig "$KUBECONFIG" wait --for=condition=Established --timeout=60s \
  crd/foundationdbclusters.apps.foundationdb.org \
  crd/foundationdbbackups.apps.foundationdb.org \
  crd/foundationdbrestores.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-operator.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-monitor-rbac.yaml
```

When all three CRDs are Established and the Operator Deployment has rolled out successfully, continue with the FDB cluster. These commands can be run repeatedly. The CRDs use `--server-side` because the files are too large for the client-side last-applied annotation. If an existing resource conflicts, check its version and ownership before proceeding rather than overwriting it with `--force-conflicts`.

`fdb-monitor-rbac.yaml` creates a dedicated `fdb-monitor` ServiceAccount for FDB Pods, with get/list/watch/patch permissions on Pods in this namespace.

### Step 3: Configure and create the database

Open `fdb-cluster.yaml` and replace both `REPLACE_WITH_SSD_STORAGE_CLASS` values with your StorageClass. Adjust CPU, memory and PVC capacity using the resource planning section above. The single-replica example is for development; for production, choose double replication and size it for your workload.

The example already configures the Monitor ServiceAccount, host failure domain, FQDN routing and one server per Pod. When changing the configuration:

- Keep `spec.version`, `mainContainer.imageConfigs[].version` and `tag` consistent with the FDB version in the image. For 7.1, complete the [FDB 7.1 configuration](#fdb-71) first.
- The containers run with UID/GID 4059 and use `fsGroup: 4059` for volume permissions. Check that your CSI driver supports writes by this group. For custom images, adjust the identity to match the image.

After updating the configuration, deploy the cluster:

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-cluster.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb
```

The single example creates `fdb-single`; the double example creates `fdb-double`. The following commands use `fdb-single`; substitute `fdb-double` when appropriate.

### Step 4: Verify availability and reconciliation

Wait until the cluster is available, then check its status, Pods, and PVCs:

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get pods,pvc
```

When the single-replica example is ready, the expected output of the second command is:

```text
configured=true available=true fullReplication=true generation=1 reconciled=1
```

After deployment, check the following:

- Volumes are bound and the database containers start successfully. Pod Running alone is insufficient.
- `status.configured`, `status.health.available` and `status.health.fullReplication` are `true`.
- `status.generations.reconciled` has caught up with `metadata.generation`. An available database may still be reconciling replacements or shrink operations.

Once these checks pass, configure MetaService with the generated ConfigMap and verify that it connects to FDB before creating tables. Before production use, also validate cluster health, coordinator placement and availability during host failures.

## Get the ConfigMap that contains FoundationDB access information {#get-the-configmap-that-contains-foundationdb-access-information}

The Operator creates `<FoundationDBCluster name>-config` in the database namespace. Its `cluster-file` is the connection string of FDB:

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

The output is similar to the following:

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

If the output is empty, the FDB cluster has not finished its configuration yet; complete the checks in Step 4 first. Doris Operator reads `cluster-file` when it creates MetaService. If the ConfigMap does not contain this field, MetaService cannot connect to FDB.

Configure the Doris resource as follows; use `fdb-double-config` for the double example:

```yaml
spec:
  metaService:
    fdb:
      configMapNamespaceName:
        namespace: fdb-system
        name: fdb-single-config
```

Add this configuration to your `DorisDisaggregatedCluster` resource. For details, see [Configure MetaService](config-ms.md).

:::tip
Several Doris clusters can share one FDB. Keep the shared FDB when deleting an individual Doris cluster. When you delete a `FoundationDBCluster` resource, the FDB Operator also deletes its PVCs and its connection information ConfigMap, and the metadata in them cannot be recovered. Prepare a backup and recovery plan in advance.
:::

## Option for MetaService builds requiring FDB 7.1 {#fdb-71}

If MetaService uses a 7.1 client, you can create an FDB 7.1.67 cluster on amd64 nodes. Add the 7.1 client to the Operator with the following commands before deploying the FDB cluster:

```shell
curl -fSL "$FDB_ASSETS/operator-client-7.1.patch.yaml" -o fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system patch \
  deployment fdb-kubernetes-operator-controller-manager --type=strategic \
  --patch-file fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
```

Change `spec.version` and the main image config's `version` and `tag` to `7.1.67` in the copied cluster YAML. The 7.1.67 image is amd64-only: in mixed-architecture clusters, set `nodeSelector: {kubernetes.io/arch: amd64}` on the controller and every database Pod template. Use this configuration to create a new cluster compatible with your MetaService; it is not a procedure for downgrading an existing FDB cluster.

## Private registries and troubleshooting {#private-registries-and-troubleshooting}

If your environment cannot access Docker Hub, copy the required images to a private registry and update the deployment files:

- Operator and initializer: change `image`.
- FDB cluster: change `mainContainer.imageConfigs[].baseImage`, keeping the FDB version inside the image consistent with `spec.version`. In unified mode, the main container and sidecar share this image.
- If the registry requires authentication, configure `imagePullSecrets` in both the Operator and FDB Pod templates.

Include all enabled client initializer images and select platforms that match your nodes. Common deployment issues and checks are listed below:

| Symptom | Checks |
| --- | --- |
| Controller init fails / image cannot run | Mirror access, tag, node architecture; the optional 7.1 initializer is amd64-only |
| PVC or Pod Pending | StorageClass, CSI provisioning, capacity, resource requests, node selectors and anti-affinity |
| `File could not be written` | Volume ownership, UID/GID/fsGroup and CSI permission handling |
| FDB is not reconciled | Controller watch namespace/RBAC, Events, controller logs, replacement capacity and recovery progress |
| FDB is available but MS cannot connect | MetaService client compatibility, generated connection information, DNS and Pod networking |

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get events --sort-by=.metadata.creationTimestamp
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system logs \
  deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

Keep shared CRDs, FDB clusters and PVCs while troubleshooting to protect data used by existing clusters.
