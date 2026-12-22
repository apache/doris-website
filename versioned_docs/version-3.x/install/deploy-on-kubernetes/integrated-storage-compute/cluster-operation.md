---
{
    "title": "Cluster Operation",
    "language": "en",
    "description": "In the k8s environment, the service will enter the CrashLoopBackOff state due to some unexpected things."
}
---

## How to enter the container when the pod crashes

In the k8s environment, the service will enter the `CrashLoopBackOff` state due to some unexpected things. You can view the pod status and pod_name under the specified namespace through the `kubectl get pod --namespace ${namespace}` command.

In this state, the cause of the service problem cannot be determined simply by using the describe and logs commands. When the service enters the `CrashLoopBackOff` state, there needs to be a mechanism that allows the pod deploying the service to enter the `running` state so that users can enter the container for debugging through exec.

Doris Operator provides a `Debug` running mode. The following describes how to enter Debug mode for manual debugging when the service enters `CrashLoopBackOff`, and how to return to normal startup state after solving the problem.


### Start Debug mode

When a pod of the service enters CrashLoopBackOff or cannot be started normally during normal operation, take the following steps to put the service into `Debug` mode and manually start the service to find the problem.

1. **Use the following command to add annotation to the pod with problems.**
  ```shell
  $ kubectl annotate pod ${pod_name} --namespace ${namespace} apache.org.doris/runmode=debug
  ```
  When the service is restarted next time, the service will detect the annotation that identifies the `Debug` mode startup, and will enter the `Debug` mode to start, and the pod status will be `running`.

2. **When the service enters `Debug` mode, the pod of the service is displayed in a normal state. Users can enter the inside of the pod through the following command**

  ```shell
  $ kubectl --namespace ${namespace} exec -ti ${pod_name} bash
  ```

3. **Manually start the service under `Debug`. When the user enters the pod, manually execute the `start_xx.sh` script by modifying the port of the corresponding configuration file. The script directory is under `/opt/apache-doris/xx/bin`.**

  FE needs to modify `query_port`, BE needs to modify `heartbeat_service_port`
  The main purpose is to avoid misleading the flow by accessing the crashed node through service in `Debug` mode.

### Exit Debug mode

When the service locates the problem, it needs to exit the `Debug` operation. At this time, you only need to delete the corresponding pod according to the following command, and the service will start in the normal mode.
```shell
$ kubectl delete pod ${pod_name} --namespace ${namespace}
```

:::tip Tip  
**After entering the pod, you need to modify the port information of the configuration file before you can manually start the corresponding Doris component.**

- FE needs to modify the `query_port=9030` configuration with the default path: `/opt/apache-doris/fe/conf/fe.conf`.
- BE needs to modify the `heartbeat_service_port=9050` configuration with the default path: `/opt/apache-doris/be/conf/be.conf`.  
:::

## Upgrading doris cluster

This document describes how to use updates to upgrade an Apache Doris cluster based on a Doris Operator deployment.

Similar to conventionally deployed cluster upgrades, Doris clusters deployed by Doris Operator still require rolling upgrades from BE to FE nodes. Doris Operator is based on Kubernetes'  [Performing a Rolling Update](https://kubernetes.io/docs/tutorials/kubernetes-basics/update/update-intro/) provides rolling upgrade capabilities.

### Things to note before upgrading

- It is recommended that the upgrade operation be performed during off-peak periods.
- During the rolling upgrade process, the connection to the closed node will fail, causing the request to fail. For this type of business, it is recommended to add retry capabilities to the client.
- Before upgrading, you can read the [General Upgrade Manual](https://doris.apache.org/docs/dev/admin-manual/cluster-management/upgrade) to help you understand some principles and precautions during the upgrade. .
- The compatibility of data and metadata cannot be verified before upgrading. Therefore, cluster upgrade must avoid single copy of data and single FE FOLLOWER node in the cluster.
- Nodes will be restarted during the upgrade process, so unnecessary cluster balancing and replica repair logic may be triggered. Please shut it down first with the following command.
```mysql
admin set frontend config("disable_balance" = "true");
admin set frontend config("disable_colocate_balance" = "true");
admin set frontend config("disable_tablet_scheduler" = "true");
```
- When upgrading Doris, please follow the principle of not upgrading across two or more key node versions. If you want to upgrade across multiple key node versions, upgrade to the latest key node version first, and then upgrade in sequence. If it is a non-key node version, You can ignore skipping. For details, please refer to [Upgrade Version Instructions](https://doris.apache.org/docs/dev/admin-manual/cluster-management/upgrade/#doris-release-notes)

### Upgrade operation

The order of node types in the upgrade process is as follows. If a certain type of node does not exist, it will be skipped:
```shell
   cn/be -> fe -> broker
```
It is recommended to modify the `image` of the corresponding cluster components in sequence and then apply the configuration. After the current type of component is fully upgraded and the status returns to normal, the rolling upgrade of the next type of node can be performed.

#### Upgrade BE

If you retain the cluster's crd (Doris Operator defines the abbreviation of `DorisCluster` type resource name) file, you can upgrade by modifying the configuration file and running the `kubectl apply` command.

1. Modify `spec.beSpec.image`

  Change `apache/doris:be-2.1.8` to `apache/doris:be-2.1.9`
  ```shell
  $ vim doriscluster-sample.yaml
  ```

2. Save the changes and apply the changes to be upgraded:
  ```shell
  $ kubectl apply -f doriscluster-sample.yaml -n doris
  ```

It can also be modified directly through `kubectl edit dcr`.

1. Check the dcr list under namespace `doris` to obtain the `cluster_name` that needs to be updated.
  ```shell
  $ kubectl get dcr -n doris
  NAME                  FESTATUS    BESTATUS    CNSTATUS
  doriscluster-sample   available   available
  ```

2. Modify, save and take effect
  ```shell
  $ kubectl edit dcr doriscluster-sample -n doris
  ```
  After entering the text editor, you will find `spec.beSpec.image` and change `apache/doris:be-2.1.8` to `apache/doris:be-2.1.9`

3. View the upgrade process and results:
  ```shell
  $ kubectl get pod -n doris
  ```
  
When all Pods are rebuilt and enter the Running state, the upgrade is complete.

#### Upgrade FE

If you retain the cluster's crd (Doris Operator defines the abbreviation of the `DorisCluster` type resource name) file, you can upgrade by modifying the configuration file and running the `kubectl apply` command.

1. Modify `spec.feSpec.image`

  Change `apache/doris:fe-2.1.8` to `apache/doris:fe-2.1.9`
  ```shell
  $ vim doriscluster-sample.yaml
  ```

2. Save the changes and apply the changes to be upgraded:
  ```shell
  $ kubectl apply -f doriscluster-sample.yaml -n doris
  ```
  
  It can also be modified directly through `kubectl edit dcr`.

1. Modify, save and take effect
  ```shell
  $ kubectl edit dcr doriscluster-sample -n doris
  ```
  After entering the text editor, you will find `spec.feSpec.image` and change `apache/doris:fe-2.1.8` to `apache/doris:fe-2.1.9`

2. View the upgrade process and results:
  ```shell
  $ kubectl get pod -n doris
  ```

When all Pods are rebuilt and enter the Running state, the upgrade is complete.

### After the upgrade is completed
#### Verify cluster node status

Access Doris through `mysql-client` through the method provided in the [Access Doris Cluster](./access-cluster) document.

Use SQL such as `show frontends` and `show backends` to view the version and status of each component.
```mysql
mysql> show frontends\G;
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
If the `Alive` status of the FE node is true and the `Version` value is the new version, the FE node is upgraded successfully.

```mysql
mysql> show backends\G;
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

If the `Alive` status of the BE node is true and the `Version` value is the new version, the BE node is upgraded successfully.

#### Restore cluster replica synchronization and balancing
After confirming that the status of each node is correct, execute the following SQL to restore cluster balancing and replica repair:
```
admin set frontend config("disable_balance" = "false");
admin set frontend config("disable_colocate_balance" = "false");
admin set frontend config("disable_tablet_scheduler" = "false");
```

## Starting FE with `metadata_failure_recovery` Mode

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

If FE needs longer to start than the [startup probe timeout](./install-config-cluster.md#startup-probe-timeout) allows (at least 360 seconds), kubelet restarts the container before FE is up. In that case, raise `startTimeout` of FE in the `DorisCluster` resource first. The change restarts the FE Pods one at a time. In a cluster without a Master, the rolling update stops after the first Pod, because that FE cannot become ready. Delete the Pod of the chosen FE, but not its PVC, so that the Pod is created again with the new timeout:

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
