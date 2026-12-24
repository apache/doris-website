---
{
    "title": "Cluster Operations",
    "language": "en",
    "description": "Doris cluster operations guide: service scaling, rolling upgrades, CrashLoopBackOff handling, Debug mode startup, metadata recovery, and other cluster management operations in Kubernetes environments.",
    "keywords": ["Doris cluster operations", "scaling", "rolling upgrade", "CrashLoopBackOff", "Debug mode", "metadata recovery", "K8s", "Kubernetes"]
}
---

## How to Enter the Container When the Service Crashes

In a K8s environment, services may enter the `CrashLoopBackOff` state due to unexpected events. You can use the `kubectl get pod --namespace ${namespace}` command to view the pod status and pod_name under the specified namespace.

In this state, the describe and logs commands alone cannot determine the cause of the service failure. When the service enters the `CrashLoopBackOff` state, a mechanism is needed to allow the deployed pod to enter the `running` state so that you can use exec to enter the container for debugging.

Doris Operator provides a `Debug` running mode. The following describes how to enter Debug mode for manual debugging when a service enters `CrashLoopBackOff`, and how to restore normal startup after the issue is resolved.

### Start Debug Mode

When a service pod enters CrashLoopBackOff or fails to start normally during normal operation, follow these steps to put the service into `Debug` mode for manual startup and troubleshooting.

1. **Add an annotation to the problematic pod using the following command**

  ```shell
  kubectl annotate pod ${pod_name} --namespace ${namespace} apache.org.doris/runmode=debug
  ```

  When the service restarts next time, it detects the annotation that identifies `Debug` mode startup and enters `Debug` mode startup, with the pod status as `running`.

2. **When the service enters `Debug` mode, the service pod displays as normal status. You can enter the pod using the following command**

  ```shell
  kubectl --namespace ${namespace} exec -ti ${pod_name} bash
  ```
  
3. **Manually start the service in `Debug` mode. After entering the pod, modify the relevant ports in the configuration file and manually execute the `start_xx.sh` script. The script directory is `/opt/apache-doris/xx/bin`.**

  FE needs to modify `query_port`, and BE needs to modify `heartbeat_service_port`, to avoid the crashed node still being accessible through the service in `Debug` mode and causing traffic misdirection.

### Exit Debug Mode

After locating the issue, exit `Debug` mode by deleting the corresponding pod with the following command. The service then starts in normal mode.

```shell
kubectl delete pod ${pod_name} --namespace ${namespace}
```

:::tip Tip
**After entering the pod, you must modify the port information in the configuration file before manually starting the corresponding Doris components.**
- For FE, modify the `query_port=9030` configuration. The default path is `/opt/apache-doris/fe/conf/fe.conf`.
- For BE, modify the `heartbeat_service_port=9050` configuration. The default path is `/opt/apache-doris/be/conf/be.conf`.
:::

## Service Scaling

Scaling Doris on K8s is achieved by modifying the replicas field of the corresponding component in the DorisCluster resource. You can either edit the resource directly or use commands.

### Get DorisCluster Resources

Use the command `kubectl --namespace {namespace} get doriscluster` to get the name of deployed DorisCluster (dcr for short) resources. In this document, we use `doris` as the namespace.

```shell
kubectl --namespace doris get doriscluster
NAME                  FESTATUS    BESTATUS    CNSTATUS   BROKERSTATUS
doriscluster-sample   available   available
```

### Scale Resources

All K8s operations are performed by modifying resources to a final state, with the Operator service automatically handling the operation. Scaling can be done by entering edit mode directly with `kubectl --namespace {namespace}  edit doriscluster {dcr_name}` to modify the replicas value of the corresponding spec. After saving and exiting, Doris Operator completes the operation. You can also scale different components using the following commands.

#### Scale FE

1. **View the current number of FE services**

  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=fe"
  NAME                       READY   STATUS    RESTARTS       AGE
  doriscluster-sample-fe-0   1/1     Running   0              10d
  ```

2. **Scale FE**

  ```shell
  kubectl --namespace doris patch doriscluster doriscluster-sample --type merge --patch '{"spec":{"feSpec":{"replicas":3}}}'
  ```

3. **Verify the scaling result**
  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=fe"
  NAME                       READY   STATUS    RESTARTS   AGE
  doriscluster-sample-fe-2   1/1     Running   0          9m37s
  doriscluster-sample-fe-1   1/1     Running   0          9m37s
  doriscluster-sample-fe-0   1/1     Running   0          8m49s
  ```

#### Scale BE

1. **View the current number of BE services**

  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=be"
  NAME                       READY   STATUS    RESTARTS      AGE
  doriscluster-sample-be-0   1/1     Running   0             3d2h
  ```

2. **Scale BE**

  ```shell
  kubectl --namespace doris patch doriscluster doriscluster-sample --type merge --patch '{"spec":{"beSpec":{"replicas":3}}}'
  ```

3. **Verify the scaling result**
  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=be"
  NAME                       READY   STATUS    RESTARTS      AGE
  doriscluster-sample-be-0   1/1     Running   0             3d2h
  doriscluster-sample-be-2   1/1     Running   0             12m
  doriscluster-sample-be-1   1/1     Running   0             12m
  ```

### Node Scale-In

For node scale-in, Doris-Operator currently does not provide good support for safe node decommissioning. You can still reduce the replicas attribute of cluster components to reduce the number of FE or BE nodes. This directly stops the node to take it offline. The current version of Doris-Operator does not implement [decommission](../../../sql-manual/sql-statements/cluster-management/instance-management/DECOMMISSION-BACKEND) for safe replica migration before going offline. This may cause some issues. Note the following:

- Taking a BE node offline rashly when a table has only a single replica will definitely result in data loss. Avoid this operation as much as possible.

- Avoid arbitrarily taking FE Follower nodes offline, as it may cause metadata corruption and affect the service.

- FE Observer type nodes can be taken offline arbitrarily without risk.

- CN nodes do not hold data replicas and can be taken offline arbitrarily. However, this will lose the remote data cache on that CN node, causing some performance regression for data queries in the short term.

## Upgrade Doris Cluster

Upgrading the Doris cluster as a whole requires upgrading BE first, then FE. Doris Operator implements rolling smooth upgrades for each component based on Kubernetes' [rolling update feature](https://kubernetes.io/docs/tutorials/kubernetes-basics/update/update-intro/).

### Notes Before Upgrade

- It is recommended to perform upgrade operations during off-peak business hours.

- During the rolling upgrade process, connections to closed nodes will become invalid, causing request failures. For such businesses, it is recommended to add retry capability on the client side.

- Before upgrading, you can read the [General Upgrade Manual](../../../admin-manual/cluster-management/upgrade.md) to understand some principles and considerations during the upgrade.

- Before the upgrade, the compatibility of data and metadata cannot be verified. Therefore, the cluster upgrade must avoid scenarios with single-replica data and a single FE FOLLOWER node in the cluster.

- During the upgrade, nodes will be restarted, which may trigger unnecessary cluster balancing and replica repair logic. Disable them first using the following commands:

```
admin set frontend config("disable_balance" = "true");
admin set frontend config("disable_colocate_balance" = "true");
admin set frontend config("disable_tablet_scheduler" = "true");
```

- When upgrading Doris, follow the principle of not skipping two or more key node versions. To upgrade across multiple key node versions, first upgrade to the nearest key node version, then upgrade in sequence. Non-key node versions can be skipped. For details, refer to [Upgrade Version Notes](../../../admin-manual/cluster-management/upgrade.md).

### Upgrade Operations

The order of node types during the upgrade process is as follows. Skip a type if no node of that type exists:

```
  cn/be -> fe -> broker
```

It is recommended to modify the `image` of the corresponding cluster component in sequence, then apply the configuration. Wait until the components of the current type are fully upgraded and the status is restored to normal before performing the rolling upgrade of the next type of nodes.

#### Upgrade BE

If the cluster's CRD (Doris Operator defines `DorisCluster` as the abbreviation of the resource type name) file is preserved, you can upgrade by modifying the configuration file and running `kubectl apply`.

1. Modify `spec.beSpec.image`

   Change `apache/doris:be-2.1.8` to `apache/doris:be-2.1.9`.
  
2. Save the changes and apply this modification to upgrade FE:

   ```shell
   kubectl apply -f doriscluster-sample.yaml -n doris
   ```

You can also modify it directly using `kubectl edit dcr`.

1. View the dcr list under namespace 'doris' and get the `cluster_name` to be updated:

   ```shell
   $ kubectl get dcr -n doris
   NAME                  FESTATUS    BESTATUS    CNSTATUS
   Doriscluster-sample   available   available
   ```

2. Modify, save, and apply:

   ```shell
   kubectl edit dcr doriscluster-sample -n doris
   ```
  
   After entering the text editor, find `spec.beSpec.image` and change `apache/doris:be-2.1.8` to `apache/doris:be-2.1.9`.

3. View the upgrade process and result:

   ```shell
   kubectl get pod -n doris
   ```
  
The upgrade is complete when all Pods are recreated and enter the Running state.

#### Upgrade FE

If the cluster's crd (Doris-Operator defines `DorisCluster` as the abbreviation of the resource type name) file is preserved, you can upgrade by modifying the configuration file and running `kubectl apply`.

1. Modify `spec.feSpec.image`

   Change `apache/doris:fe-2.1.8` to `apache/doris:fe-2.1.9`.

   ```shell
   vim doriscluster-sample.yaml
   ```

2. Save the changes and apply this modification to upgrade FE:

   ```shell
   kubectl apply -f doriscluster-sample.yaml -n doris
   ```

You can also modify it directly using `kubectl edit dcr`.

1. Modify, save, and apply:

   ```shell
   kubectl edit dcr doriscluster-sample -n doris
   ```

   After entering the text editor, find `spec.feSpec.image` and change `apache/doris:fe-2.1.8` to `apache/doris:fe-2.1.9`.

2. View the upgrade process and result:
   ```shell
   kubectl get pod -n doris
   ```
  
The upgrade is complete when all Pods are recreated and enter the Running state.

### Upgrade from Root Images to Non-Root Images {#upgrade-root-to-non-root}

:::note Version requirements
Upgrading to non-root Doris images with automatic PVC permission migration (`volumePermissionMigration`), `systemInitMode`, and non-root Workload Group CPU control requires **Doris Operator releases after 26.0.1** (these fields are not in 26.0.1 CRDs). Official Doris 4.1.5 and 4.2.0 runtime images still run as root; official non-root images (defaulting to UID/GID `10001`) come from Doris `master` (`apache/doris#70821`, planned for a future Doris 4.2.x release), or custom builds from the Doris runtime Dockerfiles.
:::

When upgrading an existing cluster from root Doris images to non-root Doris images, follow these rules:

1. **Upgrade Doris Operator and CRDs first** (see [Upgrade Doris Operator and RBAC permissions](install-doris-operator.md#upgrade-operator-rbac)) before updating component images.
2. **Remove explicit UID `0` overrides**: Delete any explicit `runAsUser: 0` / `runAsNonRoot: false` from `containerSecurityContext` or `securityContext`, and pin immutable image tags or digests.
3. **Prepare nodes and choose `systemInitMode`**: Non-root BE/CN components default to `systemInitMode: NodePrepared` (requiring `vm.max_map_count >= 2000000`, swap disabled, and soft `nofile >= 60000` on eligible nodes). Set `systemInitMode: Operator` explicitly if you still rely on the privileged `default-init` container.
4. **Do not mix layout changes with migration**: Perform replica scaling or mount layout changes separately from cross-identity (root → non-root) image upgrades.

| Transition | Required CR change | Operator behavior |
| --- | --- | --- |
| New non-root cluster | Create the normal CR | Resolves image UID/GID, sets `fsGroup`, and verifies writable PVC mounts as that user; no root repair container. |
| Root image → non-root image | Update `image` (and optional `volumePermissionMigration`) | With default `mode: Auto`, dry-runs the new Pod template and repairs eligible dedicated PVCs before starting the target user. If `enableWorkloadGroup: true`, replaces the privileged main container with the unprivileged container + `doris-cgroup-helper` sidecar. |
| Non-root → non-root (same UID/GID) | Update `image` | Reuses permissions and checks access without repeated full-tree repair. |
| Non-root → non-root (different UID/GID) | Set `volumePermissionMigration.mode: VerifyOnly` with `source` and `target` `{uid, gid}` | Rejects automatic rewrite; verifies externally prepared PVCs as the target UID/GID. |

#### Monitor PVC Permission Migration and Roll Back Safely

- **Pre-rollout admission dry-run**: Before the first rollout of a migration, Doris Operator dry-runs a Pod of the new revision (including the Workload Group helper) with the API server. If admission rejects it (for example, a root repair init container in a `restricted` namespace), the StatefulSet keeps its current template, no migration state or PVC protection is recorded, and the `Reconciled` status condition / Warning event (`VolumePermissionMigrationBlocked`) quotes the admission error.
- **Progress tracking**: Doris Operator records PVC migration state in a ConfigMap named `doris-volume-migration-<hash>` (`progress.json`) in the workload namespace, and reports progress in the `VolumePermissionMigration` status condition (`InProgress` or `PodWaiting`). A claim reaches `Verified` after the permission init succeeds and a Pod on the target revision becomes Ready. A PVC finalizer prevents claim name reuse while a repair is armed.
- **External storage preparation (`VerifyOnly`)**: Neither root nor a privileged container can bypass NFS `root_squash`, server-side ACLs, read-only exports, or admission policies that prohibit all UID-`0` containers. In those environments, prepare the exported directories on the storage server for the target numeric UID/GID and set `volumePermissionMigration.mode: VerifyOnly` with `source` and `target`. On a running cluster, old Pods keep writing until replaced, so if `check-volume-permissions` fails on newly written files, re-prepare that volume and delete the waiting Pod to retry immediately.
- **Safe rollback**:
  - If the old Pod at every affected ordinal is still unchanged, restoring the previous image and CR configuration cancels the migration.
  - Once any old Pod has been replaced (or state is uncertain), stop any running repair, prepare PVC permissions for the previous UID/GID, and declare a reverse `VerifyOnly` migration (`source` = new UID/GID, `target` = old UID/GID). Keep the same PVCs and the Operator progress ConfigMap during rollback to preserve writes made after migration.

### Post-Upgrade Handling

#### Verify Cluster Node Status

Use the method provided in the [Access Doris Cluster](install-config-cluster.md#access-configuration) document to access Doris through `mysql-client`.

Use SQL such as `show frontends` and `show backends` to view the version and status of each component.

```sql
show frontends\G;
*************************** 1. row ***************************
              Name: fe_13c132aa_3281_4f4f_97e8_655d01287425
              Host: doriscluster-sample-fe-0.doriscluster-sample-fe-internal.doris.svc.cluster.local
       EditLogPort: 9010
          HttpPort: 8030
         QueryPort: 9030
           RpcPort: 9020
ArrowFlightSqlPort: -1
              Role: FOLLOWER
          IsMaster: false
         ClusterId: 1779160761
              Join: true
             Alive: true
 ReplayedJournalId: 2422
     LastStartTime: 2024-02-19 06:38:47
     LastHeartbeat: 2024-02-19 09:31:33
          IsHelper: true
            ErrMsg:
           Version: doris-2.1.0
  CurrentConnected: Yes
*************************** 2. row ***************************
              Name: fe_f1a9d008_d110_4780_8e60_13d392faa54e
              Host: doriscluster-sample-fe-2.doriscluster-sample-fe-internal.doris.svc.cluster.local
       EditLogPort: 9010
          HttpPort: 8030
         QueryPort: 9030
           RpcPort: 9020
ArrowFlightSqlPort: -1
              Role: FOLLOWER
          IsMaster: true
         ClusterId: 1779160761
              Join: true
             Alive: true
 ReplayedJournalId: 2423
     LastStartTime: 2024-02-19 06:37:35
     LastHeartbeat: 2024-02-19 09:31:33
          IsHelper: true
            ErrMsg:
           Version: doris-2.1.0
  CurrentConnected: No
*************************** 3. row ***************************
              Name: fe_e42bf9da_006f_4302_b861_770d2c955a47
              Host: doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local
       EditLogPort: 9010
          HttpPort: 8030
         QueryPort: 9030
           RpcPort: 9020
ArrowFlightSqlPort: -1
              Role: FOLLOWER
          IsMaster: false
         ClusterId: 1779160761
              Join: true
             Alive: true
 ReplayedJournalId: 2422
     LastStartTime: 2024-02-19 06:38:17
     LastHeartbeat: 2024-02-19 09:31:33
          IsHelper: true
            ErrMsg:
           Version: doris-2.1.0
  CurrentConnected: No
3 rows in set (0.02 sec)
```

If the FE node's `alive` status is true and the `Version` value is the new version, the FE node has been upgraded successfully.

```sql
show backends\G;
*************************** 1. row ***************************
              BackendId: 10002
                   Host: doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local
          HeartbeatPort: 9050
                 BePort: 9060
               HttpPort: 8040
               BrpcPort: 8060
     ArrowFlightSqlPort: -1
          LastStartTime: 2024-02-19 06:37:56
          LastHeartbeat: 2024-02-19 09:32:43
                  Alive: true
   SystemDecommissioned: false
              TabletNum: 14
       DataUsedCapacity: 0.000
     TrashUsedCapcacity: 0.000
          AvailCapacity: 12.719 GB
          TotalCapacity: 295.167 GB
                UsedPct: 95.69 %
         MaxDiskUsedPct: 95.69 %
     RemoteUsedCapacity: 0.000
                    Tag: {"location" : "default"}
                 ErrMsg:
                Version: doris-2.1.0
                 Status: {"lastSuccessReportTabletsTime":"2024-02-19 09:31:48","lastStreamLoadTime":-1,"isQueryDisabled":false,"isLoadDisabled":false}
HeartbeatFailureCounter: 0
               NodeRole: mix
*************************** 2. row ***************************
              BackendId: 10003
                   Host: doriscluster-sample-be-1.doriscluster-sample-be-internal.doris.svc.cluster.local
          HeartbeatPort: 9050
                 BePort: 9060
               HttpPort: 8040
               BrpcPort: 8060
     ArrowFlightSqlPort: -1
          LastStartTime: 2024-02-19 06:37:35
          LastHeartbeat: 2024-02-19 09:32:43
                  Alive: true
   SystemDecommissioned: false
              TabletNum: 8
       DataUsedCapacity: 0.000
     TrashUsedCapcacity: 0.000
          AvailCapacity: 12.719 GB
          TotalCapacity: 295.167 GB
                UsedPct: 95.69 %
         MaxDiskUsedPct: 95.69 %
     RemoteUsedCapacity: 0.000
                    Tag: {"location" : "default"}
                 ErrMsg:
                Version: doris-2.1.0
                 Status: {"lastSuccessReportTabletsTime":"2024-02-19 09:31:43","lastStreamLoadTime":-1,"isQueryDisabled":false,"isLoadDisabled":false}
HeartbeatFailureCounter: 0
               NodeRole: mix
*************************** 3. row ***************************
              BackendId: 11024
                   Host: doriscluster-sample-be-2.doriscluster-sample-be-internal.doris.svc.cluster.local
          HeartbeatPort: 9050
                 BePort: 9060
               HttpPort: 8040
               BrpcPort: 8060
     ArrowFlightSqlPort: -1
          LastStartTime: 2024-02-19 08:50:36
          LastHeartbeat: 2024-02-19 09:32:43
                  Alive: true
   SystemDecommissioned: false
              TabletNum: 0
       DataUsedCapacity: 0.000
     TrashUsedCapcacity: 0.000
          AvailCapacity: 12.719 GB
          TotalCapacity: 295.167 GB
                UsedPct: 95.69 %
         MaxDiskUsedPct: 95.69 %
     RemoteUsedCapacity: 0.000
                    Tag: {"location" : "default"}
                 ErrMsg:
                Version: doris-2.1.0
                 Status: {"lastSuccessReportTabletsTime":"2024-02-19 09:32:04","lastStreamLoadTime":-1,"isQueryDisabled":false,"isLoadDisabled":false}
HeartbeatFailureCounter: 0
               NodeRole: mix
3 rows in set (0.01 sec)
```

If the BE node's `alive` status is true and the `Version` value is the new version, the BE node has been upgraded successfully.

#### Restore Cluster Replica Synchronization and Balancing

After confirming that each node is in the correct state, execute the following SQL to restore cluster balancing and replica repair:

```sql
admin set frontend config("disable_balance" = "false");
admin set frontend config("disable_colocate_balance" = "false");
admin set frontend config("disable_tablet_scheduler" = "false");
```

## Start FE in metadata_failure_recovery Mode

FE keeps its metadata in BDB JE and replicates it to all FEs. A Master needs the votes of a majority of the Followers. When a majority of the Followers lose their metadata at the same time, for example because their PVCs are lost together with their nodes, no Master can be elected and the cluster stops serving. In `metadata_failure_recovery` mode, one Follower resets the BDB JE replication group so that it is the only member, and starts as the Master. All other FEs are then rebuilt from it.

:::caution Caution
- Use this mode only when no Master can be elected. While a Master is running, an FE that lost its metadata does not need this mode: delete the PVC and the Pod of that FE. The StatefulSet creates both again, and the FE copies the metadata from the Master when it starts.
- Metadata that only the other FEs have is lost.
- This mode does not repair an FE in IP mode whose Pod IP has changed: in this mode, FE does not update its own address in the metadata.
:::

How a cluster without a Master behaves on Kubernetes:

- An FE Pod with ordinal 0 that starts with empty metadata waits 60 seconds for a Master. If none answers, it creates a new, empty cluster. That FE reports ready, so the FE Service sends clients to it, and other FEs that start with empty metadata can join it.
- The FEs of such a new cluster use the same replication group name and the same addresses as the FEs they replaced. If they run during the recovery, they take part in elections and can be added to the replication group of the recovered FE. Every metadata write then fails with `InsufficientReplicasException`. Step 4 stops them.
- The startup script only checks whether the Pod has the annotation `selectdb.com.doris/recovery`. It ignores the value, so `false` also starts recovery mode. As long as the annotation is on a Pod, every restart of that FE container resets the replication group again. If other FEs are running at that time, the cluster splits into two clusters, each with its own Master.

The examples use the namespace `doris` and the cluster `doriscluster-sample`, and recover from `doriscluster-sample-fe-1`.

### Step 1: Choose the FE to Recover From

1. Print the cluster ID of a BE and of every FE:

   ```shell
   kubectl -n doris exec doriscluster-sample-be-0 -c be -- cat /opt/apache-doris/be/storage/cluster_id
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- cat /opt/apache-doris/fe/doris-meta/image/VERSION
   ```

   Only an FE whose `clusterId` equals the cluster ID of the BE has the metadata of this cluster. An FE without the file has no metadata, and an FE with another `clusterId` belongs to a new, empty cluster.

2. Of these FEs, keep the Followers: the Pods whose ordinal is smaller than `electionNumber` of FE (3 by default). For them, `/opt/apache-doris/fe/doris-meta/image/ROLE` shows `role=FOLLOWER`. You cannot recover from an Observer: its FE exits with `Current node is not in the electable_nodes list`.

3. Print the last VLSN of each of these Followers, and choose the one with the largest value:

   ```shell
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- bash -c 'cd /opt/apache-doris/fe/doris-meta/bdb && f=$(ls *.jdb | tail -n 2 | head -n 1) && $JAVA_HOME/bin/java -cp "$(ls /opt/apache-doris/fe/lib/je-*.jar)" com.sleepycat.je.util.DbPrintLog -h . -r -q -s 0x${f%.jdb} | grep -o "<vlsn v=\"[0-9]*\"" | tail -n 1 | sed "s/[^0-9]//g"'
   ```

   The command only reads the metadata, and it also works while FE is running. Do not compare the `VLSN` lines that the FE container prints when it starts: they are written when replicas connect, and do not show how far each FE got.

If a container restarts too often to run these commands, put its Pod into Debug mode first, as in step 4.

### Step 2: Back Up the Metadata

Copy the metadata of the chosen FE, and of every other FE that has metadata of this cluster, out of the Pods:

```shell
kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- tar -C /opt/apache-doris/fe -czf - doris-meta > doriscluster-sample-fe-1-doris-meta.tar.gz
```

### Step 3: Raise the Startup Timeout If Needed

If FE needs longer to start than the [startup probe timeout](install-config-cluster.md#startup-probe-timeout-configuration) allows (at least 360 seconds), kubelet restarts the container before FE is up. In that case, raise `startTimeout` of FE in the `DorisCluster` resource first. The change restarts the FE Pods one at a time. In a cluster without a Master, the rolling update stops after the first Pod, because that FE cannot become ready. Delete the Pod of the chosen FE, but not its PVC, so that the Pod is created again with the new timeout:

```shell
kubectl -n doris delete pod doriscluster-sample-fe-1
```

Do this before you add any annotation by hand: such an annotation is lost when its Pod is created again.

### Step 4: Stop the Other FEs

Put every FE Pod except the chosen one into [Debug mode](#start-debug-mode), and stop its FE:

```shell
kubectl -n doris annotate pod doriscluster-sample-fe-0 apache.org.doris/runmode=debug
kubectl -n doris exec doriscluster-sample-fe-0 -c fe -- /opt/apache-doris/fe/bin/stop_fe.sh
```

The container restarts in Debug mode and runs `doris-debug` in place of FE. A container that is waiting to restart (`CrashLoopBackOff`) enters Debug mode when it starts again. Debug mode only keeps an FE that has metadata from starting. An FE Pod without metadata keeps restarting, which is harmless unless it is FE 0 (see above): once FE 0 has created a new cluster, put it into Debug mode as well.

Check that FE runs in no Pod except the chosen one. For a stopped FE, the following command prints `0`:

```shell
kubectl -n doris exec doriscluster-sample-fe-0 -c fe -- bash -c "ps -eo args | grep '[o]rg.apache.doris.DorisFE' | wc -l"
```

### Step 5: Start the Chosen FE in Recovery Mode

1. Add the annotation to the Pod of the chosen FE:

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 selectdb.com.doris/recovery=true
   ```

2. Wait until the container sees the annotation. kubelet updates the file within about a minute:

   ```shell
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- cat /etc/podinfo/annotations
   ```

3. Restart the FE container. Do not delete the Pod, because that removes the annotation:

   ```shell
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- /opt/apache-doris/fe/bin/stop_fe.sh
   ```

4. Check that FE started in recovery mode:

   ```shell
   kubectl -n doris logs doriscluster-sample-fe-1 -c fe | grep "start with meta run start_fe.sh"
   ```

   The last line lists `--metadata_failure_recovery` in the options:

   ```text
   [Tue Dec 22 05:34:44 UTC 2026] start with meta run start_fe.sh with additional options: '--console --metadata_failure_recovery'
   ```

### Step 6: Check the Recovered FE

When the Pod is ready, connect to its FE, for example with `kubectl -n doris exec -it doriscluster-sample-fe-1 -c fe -- mysql -h127.0.0.1 -P9030 -uroot` (add `-p` if `root` has a password), and check:

- `SHOW FRONTENDS`: this FE has `IsMaster` = `true`, and the other FEs have `Alive` = `false`.
- `SHOW BACKENDS`: the BEs have `Alive` = `true`.
- Queries return your data, and a write, such as an `INSERT` into a test table, succeeds.

If writes hang and `kubectl -n doris logs doriscluster-sample-fe-1 -c fe | grep InsufficientReplicasException` finds lines, another FE was running and joined the replication group. Stop it as in step 4, then restart the FE container again as in item 3 of step 5.

### Step 7: Remove the Annotation and Restart FE

1. Remove the annotation. Setting it to `false` does not help, because the value is ignored:

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 selectdb.com.doris/recovery-
   ```

2. Run `cat /etc/podinfo/annotations` in the container until the annotation is gone. Then restart the FE container with `stop_fe.sh`, as in step 5.

3. Check the startup line as in step 5: the options are now only `--console`, and FE starts as the Master again.

### Step 8: Rebuild the Other FEs

Rebuild all other FEs, Followers and Observers, at the same time: delete the PVCs that hold their metadata, then their Pods. Their metadata belongs to the old replication group, or to a new, empty cluster, and the recovered FE rejects it. When they are rebuilt together, the recovered FE is the only FE that the rebuilt FEs can reach through the FE Service.

```shell
kubectl -n doris get pod doriscluster-sample-fe-0 -o jsonpath='{.spec.volumes[*].persistentVolumeClaim.claimName}'
kubectl -n doris delete pvc meta-doriscluster-sample-fe-0 meta-doriscluster-sample-fe-2 --wait=false
kubectl -n doris delete pod doriscluster-sample-fe-0 doriscluster-sample-fe-2 --grace-period=5
```

The first command lists the PVCs of a Pod. Pods in Debug mode do not stop on `SIGTERM`, so a short grace period saves waiting for the whole grace period. The StatefulSet creates the Pods and their PVCs again, without the Debug mode annotation. When each FE starts, the startup script registers it with the Master again, and the FE copies the metadata from the Master. It keeps its row in `SHOW FRONTENDS`, so you do not need `ALTER SYSTEM DROP FOLLOWER` or `DROP OBSERVER`. Run `SHOW FRONTENDS` until every FE has `Alive` = `true` and a `ReplayedJournalId` close to that of the Master.
