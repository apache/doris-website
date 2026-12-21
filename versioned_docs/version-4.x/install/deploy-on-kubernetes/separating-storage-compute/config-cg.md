---
{
    "title": "Configuring Compute Groups",
    "language": "en",
    "description": "Configure Doris compute groups on Kubernetes: BE replicas, CPU and memory, service access, startup options, persistent storage, and scaling operations.",
    "keywords": ["Doris", "Storage-Compute Decoupling", "Kubernetes", "Compute Group", "BE", "NodePort", "LoadBalancer", "Persistent Storage", "ConfigMap"]
}
---

A Compute Group is a collection of BE nodes that handle the same task. This document describes how to configure Compute Groups in the `DorisDisaggregatedCluster` resource by use case, mainly covering:

- **Basic deployment**: quick setup of a single compute group or multiple compute groups
- **Resource control**: limiting compute resources such as CPU and memory
- **Access control**: accessing BE services from inside or outside the cluster through different methods
- **Startup customization**: customizing BE startup parameters through ConfigMap
- **Data persistence**: persistent storage for cache, logs, and StreamLoad staging data
- **Scaling**: add or remove BE nodes and compute groups, with scale-in checks

## Scenario 1: Quickly Set Up a Single Compute Group

### Minimal Configuration

The simplest compute group configuration contains only 3 fields:

```yaml
spec:
  computeGroups:
  - uniqueId: ${uniqueId}
    image: ${beImage}
    replicas: 1
```

### Field Descriptions

| Field | Description |
|------|------|
| `uniqueId` | The unique identifier of the compute group, which is also the name of the compute group. Once set, it cannot be modified. The name must match the rule `[a-zA-Z][0-9a-zA-Z_]+` |
| `image` | The image address for deploying the BE service. Use the images provided by the [Apache Doris official image registry](https://hub.docker.com/r/apache/doris) |
| `replicas` | The number of BE service nodes in the compute group |

### Node system initialization {#be-system-initialization}

By default on root images, Doris Operator adds a privileged `default-init` init container to raise `vm.max_map_count` to at least `2000000` and turn active swap off. In **Doris Operator 26.0.1 and earlier**, `default-init` runs `sysctl -w vm.max_map_count=2000000 && swapoff -a` silently (exiting with code `32` if `swapoff -a` fails). In **Doris Operator releases after 26.0.1**, `default-init` checks and prints current `vm.max_map_count` and `/proc/swaps` values, verifies that both changes took effect, and exits with code `1` plus a diagnostic message retained in the Pod termination message if the node cannot be modified from the container.

In **Doris Operator releases after 26.0.1**, each compute group supports `systemInitMode` (`Operator` or `NodePrepared`, not present in 26.0.1 CRDs) while keeping BE startup checks enabled in both explicit modes:

| Setting | Behavior |
| --- | --- |
| `systemInitMode: Operator` | Adds the privileged `default-init` init container (UID/GID `0`, using the compute group image) to raise low `vm.max_map_count` values and disable active swap. These commands modify underlying Linux node settings and affect other workloads on the node. |
| `systemInitMode: NodePrepared` | Omits `default-init` and relies on administrator-prepared nodes (`vm.max_map_count >= 2000000`, swap disabled, and numeric soft `nofile >= 60000`). Keeps BE startup checks enabled. |
| Omitted (default) | Selects `NodePrepared` automatically when the compute container resolves to a non-root identity (a non-zero UID from the security context or image, or `runAsNonRoot: true`), and keeps legacy `default-init` for root identities. |

When node administrators have already prepared the required settings, set `systemInitMode: NodePrepared` on the compute-group entry (keeping other fields and compute groups in your manifest):

```yaml
spec:
  computeGroups:
    - uniqueId: cg1
      systemInitMode: NodePrepared
```

:::tip Tip
On **Doris Operator 26.0.1 and earlier**—or in local test environments where swap remains enabled on the node (such as kind in Docker Desktop), where `NodePrepared` would fail BE's startup check—omit `systemInitMode` and set `skipDefaultSystemInit: true`. The Operator removes `default-init` and injects `SKIP_CHECK_ULIMIT=true` (skipping BE startup checks for `vm.max_map_count`, swap, and file descriptors). In 26.0.1 and earlier, toggling `skipDefaultSystemInit` on a deployed cluster does not remove `default-init`; delete the cluster resource (PVCs are kept) and redeploy, or upgrade the Operator first. `skipDefaultSystemInit: true` conflicts with setting an explicit `systemInitMode`.
:::

## Scenario 2: Deploy Multiple Compute Groups for Business Isolation

The `DorisDisaggregatedCluster` resource supports deploying multiple compute groups, and each compute group is independent of the others. The following example shows the configuration for deploying two compute groups named `cg1` and `cg2`:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    image: ${beImage}
    replicas: 3
  - uniqueId: cg2
    image: ${beImage}
    replicas: 2
```

The replica counts of each compute group are described as follows:

| Compute Group Name | Replicas |
|------|------|
| `cg1` | 3 |
| `cg2` | 2 |

Here, `${beImage}` represents the BE service image to be deployed.

:::tip Tip
Although compute groups are independent of each other, it is recommended that the BE service images used by all compute groups in the same storage-compute decoupled cluster remain consistent.
:::

## Scenario 3: Limit the Compute Resources of a Compute Group

In the [default deployment example](https://github.com/apache/doris-operator/blob/26.0.1/doc/examples/disaggregated/cluster/ddc-sample.yaml) for storage-compute decoupling, no limits are placed on the compute resources used by the BE service. `DorisDisaggregatedCluster` uses Kubernetes [resources.requests and resources.limits](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/#requests-and-limits) to specify CPU and memory resources.

For example, to configure the BE in the compute group named `cg1` to use 8c 8Gi of resources:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    requests:
      cpu: 8
      memory: 8Gi
    limits:
      cpu: 8
      memory: 8Gi
```

Update the configuration above into the [`DorisDisaggregatedCluster` resource](./install-doris-cluster.md#ddc-manifest) to be deployed for it to take effect.

## Scenario 4: Configure the Access Method of a Compute Group

By default, a compute group does not directly expose services externally. Doris Operator provides a Service in the `DorisDisaggregatedCluster` resource as an access proxy for the compute group. The Service supports three external exposure modes. Choose the one that fits your access source:

| Access Mode | Applicable Scenario | Characteristics |
|------|------|------|
| `ClusterIP` | Access from within the Kubernetes cluster | Default mode, providing an internal cluster address |
| `NodePort` | Access from outside a self-managed Kubernetes cluster | Exposes services through host machine ports |
| `LoadBalancer` | Access from outside a cloud platform Kubernetes cluster | A load balancer provided by the cloud service provider |

### 4.1 ClusterIP (Access Within the Cluster)

The [ClusterIP access mode](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip) provides an internal address within the Kubernetes cluster, which serves as the entry point for accessing the service inside Kubernetes.

#### Step 1: Configure ClusterIP as the Service Type

Doris enables the ClusterIP access mode on Kubernetes by default. You can use it without additional configuration.

#### Step 2: Get the Service Access Address

After deploying the cluster, use the following command to view the Service exposed by the compute group:

```shell
kubectl -n doris get svc
```

The result is as follows:

```shell
NAME                                     TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)                               AGE
test-disaggregated-cluster-cg1           ClusterIP   10.152.183.154   <none>        9060/TCP,8040/TCP,9050/TCP,8060/TCP   2d
```

In the result above, the externally usable Service for the compute group with `uniqueId` `cg1` under the namespace `doris` is obtained.

### 4.2 NodePort (External Access for Self-Managed Clusters)

To access Doris from outside the Kubernetes cluster, choose the [NodePort mode](https://kubernetes.io/docs/concepts/services-networking/service/#type-nodeport). The NodePort mode provides two port allocation methods:

| Allocation Method | Description |
|------|------|
| Dynamic host port allocation | When no port mapping is explicitly set, Kubernetes automatically allocates an unused host port (default range 30000-32767) when creating the Pod |
| Static host port allocation | When a port mapping is explicitly specified, Kubernetes will assign that fixed port if the host port is unoccupied and has no conflict |

Static allocation requires planning the port mapping. Doris provides the following ports for interaction with the outside:

**Table 1: BE Service Port Descriptions**

| Port Name | Default Port | Port Description |
|------|------|------|
| Web Server Port | 8040 | The HTTP server port on the BE, used to view BE information |

#### Static Allocation Configuration

The following example maps port 8040 on the BE in the compute group named `cg1` to port 31012 on the host:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    service:
      type: NodePort
      portMaps:
      - nodePort: 31012
        targetPort: 8040
```

#### Dynamic Allocation Configuration

The configuration for the compute group named `cg1` to use the dynamic NodePort access mode is as follows:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    service:
      type: NodePort
```

### 4.3 LoadBalancer (External Access in Cloud Environments)

The [LoadBalancer mode](https://kubernetes.io/docs/concepts/services-networking/service/#loadbalancer) is suitable for Kubernetes environments on cloud platforms and uses a load balancer provided by the cloud service provider. Set the type to `LoadBalancer` in `computeGroup.service` as shown below:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    service:
      type: LoadBalancer
      annotations:
        service.beta.kubernetes.io/load-balancer-type: "external"
```

## Scenario 5: Customize the BE Startup Configuration

In the default deployment, the BE service of each compute group starts with the default configuration file inside the image. Doris Operator uses Kubernetes ConfigMap to mount custom startup configuration files. The overall flow is as follows:

| Stage | Description |
|------|------|
| Input | A custom `be.conf` configuration file |
| Operation | Create a ConfigMap and mount it to the `/etc/doris` directory |
| Output | The BE service of the compute group starts with the custom configuration |

### Step 1: Create a ConfigMap That Contains the Startup Information

The following shows an example of a ConfigMap that can be used by a BE service:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: be-configmap
  labels:
    app.kubernetes.io/component: be
data:
  be.conf: |
    # For jdk 17, this JAVA_OPTS will be used as default JVM options
    JAVA_OPTS_FOR_JDK_17="-Xmx1024m -DlogPath=$LOG_DIR/jni.log -Xlog:gc*:$LOG_DIR/be.gc.log.$CUR_DATE:time,uptime:filecount=10,filesize=50M -Djavax.security.auth.useSubjectCredsOnly=false -Dsun.security.krb5.debug=true -Dsun.java.command=DorisBE -XX:-CriticalJNINatives -XX:+IgnoreUnrecognizedVMOptions --add-opens=java.base/java.lang=ALL-UNNAMED --add-opens=java.base/java.lang.invoke=ALL-UNNAMED --add-opens=java.base/java.lang.reflect=ALL-UNNAMED --add-opens=java.base/java.io=ALL-UNNAMED --add-opens=java.base/java.net=ALL-UNNAMED --add-opens=java.base/java.nio=ALL-UNNAMED --add-opens=java.base/java.util=ALL-UNNAMED --add-opens=java.base/java.util.concurrent=ALL-UNNAMED --add-opens=java.base/java.util.concurrent.atomic=ALL-UNNAMED --add-opens=java.base/sun.nio.ch=ALL-UNNAMED --add-opens=java.base/sun.nio.cs=ALL-UNNAMED --add-opens=java.base/sun.security.action=ALL-UNNAMED --add-opens=java.base/sun.util.calendar=ALL-UNNAMED --add-opens=java.security.jgss/sun.security.krb5=ALL-UNNAMED --add-opens=java.management/sun.management=ALL-UNNAMED"
    file_cache_path = [{"path":"/opt/apache-doris/be/file_cache","total_size":107374182400,"query_limit":107374182400}]
    deploy_mode = cloud
```

:::tip Tip
The startup configuration of the BE service in a storage-compute decoupled cluster must set `file_cache_path`. For the format, refer to the [Storage-Compute Decoupled `be.conf` configuration](../../deploy-manually/separating-storage-compute-deploy-manually) section.
:::

### Step 2: Deploy the ConfigMap

Use the following command to deploy the ConfigMap containing the custom startup configuration to the Kubernetes cluster:

```shell
kubectl apply -n ${namespace} -f ${beConfigMapFileName}.yaml
```

Parameter descriptions:

| Parameter | Description |
|------|------|
| `${namespace}` | The namespace where the `DorisDisaggregatedCluster` is deployed |
| `${beConfigMapFileName}` | The file name containing the custom ConfigMap |

### Step 3: Update the DorisDisaggregatedCluster Resource

Update the [`DorisDisaggregatedCluster` resource](./install-doris-cluster.md#ddc-manifest) to mount the ConfigMap. The configuration is as follows:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    configMaps:
    - name: be-configmap
      mountPath: "/etc/doris"
```

:::tip Tip
The startup configuration must be mounted to the `/etc/doris` directory.
:::

## Scenario 6: Configure Persistent Storage for a Compute Group

In the default deployment, the BE service uses Kubernetes [EmptyDir](https://kubernetes.io/zh-cn/docs/concepts/storage/volumes/#emptydir) as the cache for the service. The `EmptyDir` mode is a non-persistent storage mode. After the service restarts, the cached data is lost, and query efficiency is reduced accordingly.

To ensure that the BE service does not lose cached data after a restart and that query efficiency is not reduced, you need to persist the cached data. The key storage paths involved in the BE service are as follows:

| Storage Path | Purpose |
|------|------|
| BE log directory | BE service logs are output to standard output and also written to the directory specified by `LOG_DIR` in the startup configuration |
| `/opt/apache-doris/be/storage` | The staging location for data when importing in StreamLoad mode, used to prevent the loss of staged data after an abnormal service restart |
| BE cache directory | Query cache. Data loss after a restart reduces query efficiency |

### 6.1 Persistent Storage Example

The following is a sample configuration for mounting persistent storage for data that needs to be persisted:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    persistentVolumes:
    - mountPaths:
      - /opt/apache-doris/be/log
      persistentVolumeClaimSpec:
        # storageClassName: ${storageclass_name}
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 300Gi
    - mountPaths:
      - /opt/apache-doris/be/storage
      persistentVolumeClaimSpec:
        # storageClassName: ${storageclass_name}
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 300Gi
    - persistentVolumeClaimSpec:
        # storageClassName: ${storageclass_name}
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 500Gi
```

Description of the configuration above:

- The log directory uses a custom storage configuration and mounts a 300Gi storage disk
- The directory used for WAL and StreamLoad imports is configured to mount a 300Gi storage disk
- The cache directory uses the storage template and mounts a 500Gi storage disk

:::tip Tip
If the `mountPaths` array is empty, the current storage configuration is treated as a template configuration.
:::

### 6.2 Do Not Persist Logs

If you do not want to persist logs and only output them to standard output, configure as follows:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    logNotStore: true
```

## Scenario 7: Scale Compute Capacity {#scaling-compute-groups}

Scale a compute group by changing the `DorisDisaggregatedCluster` resource. Its `replicas` field counts BE nodes, not copies of the data in object storage. Increasing this value adds compute capacity; reducing it removes BE nodes and their local cache.

The procedures below follow [Doris Operator 26.0.1](https://github.com/apache/doris-operator/tree/26.0.1). Use the CRDs and Operator image from the same release. Scale-in behavior also depends on the BE image; do not assume that every image supports graceful shutdown.

### 7.1 Prepare and Inspect the Cluster

Before changing capacity:

- Confirm that FE, MetaService, FoundationDB, and the current BE nodes are healthy. The Operator must be able to connect to FE with the management credentials configured in [Configure Authentication](config-cluster.md).
- Check Kubernetes CPU, memory, and storage capacity, including whether new PVCs can be bound. Keep enough ready BE nodes to handle the remaining workload.
- For scale-in, reduce or redirect traffic first and allow running queries and load jobs to finish. Check client retries and load-job status after the operation.

The following examples use namespace `doris`, cluster `test-disaggregated-cluster`, and compute group `cg1`. Replace these names with your own:

```shell
kubectl get ddc test-disaggregated-cluster -n doris -o yaml
kubectl get pods,sts,pvc -n doris
```

Connect to the FE SQL endpoint as an administrator and record the current compute groups and BE nodes:

```sql
SHOW COMPUTE GROUPS;
SHOW BACKENDS;
```

Edit the complete manifest used to deploy the cluster, then apply it:

```shell
kubectl apply -n doris -f ddc-sample.yaml
```

The YAML fragments below show only the fields to change. Preserve the other fields and all other entries in `spec.computeGroups`. Omitting an existing group requests its removal. Change the Doris custom resource instead of directly scaling its StatefulSet, so the Operator can coordinate Doris metadata and Kubernetes resources.

### 7.2 Scale Out an Existing Compute Group

For example, change `cg1` from 2 BE nodes to 3 in the complete manifest:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    image: ${beImage}
    replicas: 3
```

Retain the existing `uniqueId`, image, resource settings, ConfigMaps, and persistent-volume configuration. Apply the manifest. The Operator increases the StatefulSet replica count, and the new BE registers with the cluster during startup.

Verify that the group reaches 3 ready Pods and that `SHOW BACKENDS` lists the new BE with `Alive = true`. New nodes start with a cold cache; adding a node does not immediately give it the same cache as existing nodes.

### 7.3 Scale In an Existing Compute Group

The cluster-level Boolean `spec.enableDecommission` selects the BE removal path. Its default is `false`:

| Value | Behavior when reducing a compute group's `replicas` |
| --- | --- |
| `true` | Submit Doris BE decommission operations and keep the original StatefulSet replica count while decommission is in progress. After the selected nodes are decommissioned, remove them from Doris and reduce the StatefulSet. |
| `false` | Remove the selected BEs from Doris without the decommission step. Operator 26.0.1 first uses its graceful scale-in flow when the BE image supports it; otherwise it falls back to the direct-drop path. |

For example, to reduce `cg1` from 3 nodes to 2 through the decommission path, update the complete manifest as follows and apply it:

```yaml
spec:
  enableDecommission: true
  computeGroups:
  - uniqueId: cg1
    image: ${beImage}
    replicas: 2
```

The Operator selects nodes with Pod ordinals greater than or equal to the target replica count. Do not manually delete those Pods while decommission is running. Inspect progress with:

```shell
kubectl describe ddc test-disaggregated-cluster -n doris
kubectl get sts,pods,pvc -n doris
```

In Doris, run `SHOW BACKENDS;`. The Operator's decommission check waits until the selected BEs have `SystemDecommissioned = true` and `TabletNum = 0`, or have already been removed. A group can remain in `Decommissioning` while this is in progress. Completion requires both the target number of ready Pods and the corresponding BE membership in Doris.

:::caution Local storage during scale-in
Operator 26.0.1 deletes PVCs belonging to removed Pod ordinals after the StatefulSet is reduced. The underlying PV's reclaim policy determines what happens to the storage. Persisting cache, logs, or Stream Load staging data does not guarantee that those volumes survive scale-in. Finish dependent load jobs and retain any logs you need before removing a BE. Scaling back out does not guarantee restoration of its previous local data.
:::

### 7.4 Add or Remove an Entire Compute Group

To add a group, append a new entry with a new `uniqueId` while retaining every existing group. For example:

```yaml
spec:
  computeGroups:
  - uniqueId: cg1
    image: ${beImage}
    replicas: 2
  - uniqueId: cg2
    image: ${beImage}
    replicas: 2
```

Apply the complete manifest and wait until `cg2` is ready and visible in `SHOW COMPUTE GROUPS`. Configure user access and workload routing as described in [Managing Compute Groups](../../../compute-storage-decoupled/managing-compute-cluster.md) before sending traffic to it. Adding a group does not automatically move existing sessions to that group.

To remove a group, first move its queries and loads to another available group and update any user defaults or application settings that refer to it. Remove only that group's entry from the complete manifest and apply it. The Operator removes its BEs from Doris metadata, then removes its managed Service and StatefulSet.

:::caution Removing a group differs from reducing its replicas
In Operator 26.0.1, removing an entire `computeGroups` entry uses the BE drop path, even when `enableDecommission` is `true`. Do not use entry removal to request gradual decommission. Check for leftover PVCs after deletion and handle them according to your retention policy; do not assume the cleanup behavior is the same as scale-in within an existing group.
:::

### 7.5 Resource Changes and Other Components

| Change | Operation and constraint |
| --- | --- |
| Increase or decrease CPU/memory per BE | Change the group's `requests` and `limits` as described in Scenario 3, then apply the complete manifest. This changes the Pod template and can restart BEs. Check scheduling capacity before applying it. |
| Scale FE | Change `spec.feSpec.replicas`. The value must be at least `electionNumber`; extra FE nodes are Observers. The Operator removes selected Observers from Doris before reducing the StatefulSet. Do not change `electionNumber` on an existing cluster. See [Configure FE](config-fe.md). |
| Change MetaService, FoundationDB, or Storage Vault capacity | Manage these independently of compute-group replicas. Preserve their metadata and storage. BE scale-in is not a reason to delete their resources or object-storage data. See [Configure MetaService](config-ms.md) and [Deploy FoundationDB](install-fdb.md). |

### 7.6 Verify and Troubleshoot

After each change, check the compute group's phase in the custom resource, Pod readiness, and `SHOW BACKENDS` together. Confirm the target node count, `Alive = true` for retained nodes, removal of retired nodes, and successful queries and loads through the intended compute group.

If the operation stalls, inspect `kubectl describe ddc`, Pod Events, PVC binding, and Operator logs. `Pending` Pods often require checking scheduling or storage; `Decommissioning` requires checking Doris decommission progress; `ScaleDownFailed` requires checking the Operator's SQL error and FE connectivity or permissions. Resolve the reported cause before retrying or forcing resource deletion. See [Status and Troubleshooting](../doris-operator/status-and-troubleshooting.md).

## Planned BE restarts {#planned-be-restarts}

For a temporary restart, retain the BE registration and use graceful shutdown. In Doris 4.1.5 compute-storage decoupled mode, `DECOMMISSION BACKEND` is a persistent scale-in operation: restarting the Pod does not cancel it, and `CANCEL DECOMMISSION BACKEND` is unsupported. Use the scale-in workflow above when permanently removing a BE.

The rejection of plain `DROP BACKEND` is an intentional safeguard; see [DROP BACKEND](../../../sql-manual/sql-statements/cluster-management/instance-management/DROP-BACKEND.md) for the explicit `DROPP BACKEND` syntax. For permanent removal, prefer the Operator scale-in workflow to keep Doris metadata and Kubernetes resources consistent.

Doris Operator installs a BE `preStop` hook. The stock Doris 4.1.5 image's hook calls `stop_be.sh --grace`; the BE reports its shutdown state through heartbeats and waits for running queries. Before restarting:

1. Confirm that the other BEs in the compute group are healthy and have enough capacity.
2. Check the generated Pod's `terminationGracePeriodSeconds`. It must cover the query wait, the post-shutdown delay, and execution overhead. Doris 4.1.5 defaults to `grace_shutdown_wait_seconds=120` and `grace_shutdown_post_delay_seconds=30`. Operator 26.0.1 defaults the BE Pod grace period to 200 seconds, but an explicit `grace_shutdown_wait_seconds` in `be.conf` also changes the generated Pod value; check both settings together.
3. Use normal Pod deletion, which runs `preStop`, rather than force deletion:

   ```shell
   kubectl delete pod ${be_pod} -n ${namespace}
   ```

4. Wait for the replacement Pod to become Ready and for `SHOW BACKENDS` to report the BE alive with its shutdown state cleared. Verify queries and loads before restarting another BE.

Operator 26.0.1 also has a two-phase graceful rollout that requires a compatible BE image. The stock Doris 4.1.5 image does not meet that flow's compatibility check, so upgrading the Operator alone does not enable it for this image. The existing `preStop` hook remains the graceful-stop mechanism. Graceful shutdown reduces disruption; it cannot protect running queries after an abrupt node loss or forced termination.

## Non-Root Runtime, PVC Permission Migration, and Workload Group CPU Control {#non-root-runtime}

:::note Version requirements
- **Doris Operator**: `systemInitMode`, `enableWorkloadGroup` on compute groups, `volumePermissionMigration`, and the non-root `doris-cgroup-helper` sidecar require **Doris Operator releases after 26.0.1**. These fields are not in the 26.0.1 CRDs and fail CRD validation on 26.0.1.
- **Apache Doris images**: Official Doris 4.1.5 and 4.2.0 runtime images run as root. Official non-root runtime images (defaulting to UID/GID `10001`) come from Doris `master` (`apache/doris#70821`, planned for a future Doris 4.2.x release), or custom non-root images built from the Doris runtime Dockerfiles.
:::

In **Doris Operator releases after 26.0.1**, compute groups in `DorisDisaggregatedCluster` support running non-root Doris BE images, migrating existing PVC permissions when transitioning from root to non-root images, and enabling per-compute-group Workload Group CPU control.

### Per-Compute-Group Workload Group CPU Control (`enableWorkloadGroup`, Operator releases after 26.0.1)

Set `enableWorkloadGroup: true` (default `false`) on an individual compute group to enable OS-level Workload Group CPU control:

```yaml
spec:
  computeGroups:
    - uniqueId: cg1
      systemInitMode: NodePrepared
      enableWorkloadGroup: true
```

- **Root images**: The compute container runs in privileged mode and its entrypoint configures cgroups.
- **Non-root images**: The compute container remains unprivileged (no Linux capabilities) and Doris Operator injects a privileged restartable init sidecar (`doris-cgroup-helper`) with a shared Pod process namespace. Only `doris-cgroup-helper` mounts the host cgroup filesystem and delegates `/doris-helper/cgroup/query` to the compute container.
- **Requirements**: Non-root Workload Group CPU control requires Kubernetes 1.29+ native restartable init sidecars, Linux cgroup v2, the CPU controller, a containerd systemd scope on eligible nodes, and namespace admission permitting the privileged sidecar, host cgroup mount, and mount propagation. Run `dorisctl preflight -f ddc.yaml --operator-namespace doris --probe` to verify node eligibility before rollout.
- **`be.conf` & resource accounting**: Leave `doris_cgroup_cpu_path` unset or set it to `/doris-helper/cgroup`. The helper wrapper preserves an explicit positive `num_cores` in `be.conf` (or derives it from CPU affinity and cgroup `cpu.max`, disabling `BE_CPU_LIMIT` overrides) and keeps the BE leader process in its original container memory domain so `memory.max` is accurately enforced. Setting `enableWorkloadGroup: false` removes the sidecar on the next rollout.
- **Helm chart overrides**: When deploying with the disaggregated Helm chart, configure common compute-group defaults under `computeSpec` and per-group overrides (such as `enableWorkloadGroup`, `systemInitMode`, or `volumePermissionMigration`) under `computeGroupOverrides.<uniqueId>`.

### PVC Permission Migration (`volumePermissionMigration`, Operator releases after 26.0.1)

Each `computeGroups` entry (as well as `feSpec` and `metaService`) supports `volumePermissionMigration` when switching an existing cluster's runtime UID/GID:

- `mode: Auto` (default): Repairs eligible dedicated StatefulSet PVCs only during a root-to-non-root transition using a non-privileged UID-`0` init container (`CHOWN`, `FOWNER`, `DAC_OVERRIDE`). Rejects non-root-to-non-root UID/GID changes unless `VerifyOnly` is declared.
- `mode: VerifyOnly`: Verifies externally prepared PVCs (`check-volume-permissions`) as the target UID/GID without adding a repair init container or automatic `fsGroup`. Required for NFS `root_squash`, server-side ACLs, Restricted Pod Security namespaces, non-root-to-non-root UID changes, or rollbacks.

```yaml
spec:
  computeGroups:
    - uniqueId: cg1
      systemInitMode: NodePrepared
      volumePermissionMigration:
        mode: VerifyOnly
        source:
          uid: 0
          gid: 0
        target:
          uid: 10001
          gid: 10001
```

Progress is recorded in `doris-volume-migration-<hash>` ConfigMaps in the cluster namespace and in the cluster's `VolumePermissionMigration` status condition. For troubleshooting migration events, `doris-cgroup-helper` diagnostics, and rollback guidance, see [Non-root runtime, PVC migration, and cgroup helper troubleshooting](../doris-operator/status-and-troubleshooting.md#non-root-troubleshooting).
