---
{
    "title": "Upgrade to non-root Doris images on Kubernetes",
    "sidebar_label": "Upgrade to non-root images",
    "language": "en",
    "description": "Switch a Kubernetes cluster to non-root Doris images with Operator 26.0.1. Check volume permissions, upgrade each component, and verify existing data.",
    "keywords": ["Doris Operator", "Kubernetes", "non-root images", "cluster upgrade", "PVC permissions", "fsGroup", "default-init"]
}
---

Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, Doris offers [Ubuntu 26.04 and Red Hat UBI 9 images](intro.mdx#choose-image) for FE, BE, and MetaService (MS). Both variants run as the non-root user `doris` (UID/GID `10001:10001`) by default.

:::tip Doris Operator 27.0.0 and later
You do not need the steps on this page if you [upgrade the Operator](upgrade-operator.md) first. When you change the image of a component from a root image to a non-root image, Operator 27.0.0 and later make the existing files on its PVCs accessible to the new user before Doris starts. [Non-root images and existing volumes](https://github.com/apache/doris-operator/blob/27.0.0/doc/non-root-runtime.md#installation-and-upgrade) describes this, and what to prepare for shared volumes, NFS, and namespaces with restricted Pod security.
:::

**If you use Doris Operator 26.0.1, you can keep that version.** Before switching from images that run as root, check two things.

- **Can Doris write to existing files?** Replacing an image leaves file ownership unchanged. For example, an FE that ran as root may have created `process.lock` with owner `root:root` and mode `0644`. The `doris` user can read that file but cannot write to it, so the FE fails to start.
- **Who configures the BE nodes?** By default, Operator 26.0.1 uses the BE image for the privileged `default-init` container. It does not explicitly set UID 0 for that container. After the image change, the init container may lack permission to change node settings, leaving the Pod stuck in the Init phase.

This change affects the Linux user that runs each container. Your Doris SQL accounts and passwords stay the same. You do not need to reset the SQL `root` password.

## 1. Check the upgrade path and record the current state

This example upgrades `doriscluster-sample` from 4.1.5 to 4.1.6. It uses the namespace and resource names from the [integrated storage and compute tutorial](integrated-storage-compute/install-doris-cluster.md). Replace them with your own and check [version compatibility](../../admin-manual/cluster-management/upgrade.md#version-compatibility) before changing Doris versions.

```shell
kubectl config current-context
kubectl -n doris get doriscluster,sts,pod,pvc
kubectl -n doris get pvc -o custom-columns='NAME:.metadata.name,UID:.metadata.uid,PV:.spec.volumeName'
```

Connect to the FE and save the output of both statements. Also save a query that reads existing application data and its results for comparison after the upgrade.

```sql
SHOW FRONTENDS;
SHOW BACKENDS;
```

| Check | What to verify |
| --- | --- |
| Member addresses | Record the FE `Name` and `ClusterId` and the BE `BackendId` and `LastStartTime`. If `Host` contains an IP address, [migrate to FQDN mode](integrated-storage-compute/migrate-to-fqdn.md) first. The new images default to hostnames when `fe.conf` omits `enable_fqdn_mode`. An FE that previously registered by IP may fail to recognize itself. |
| Volumes | Record each PVC's UID, PV name, and mount path. Check the FE `doris-meta` directory, every BE path in `storage_root_path`, and any custom log and cache directories. Move persistent data out of `emptyDir` before recreating a Pod to avoid losing that data. |
| Backups | Verify that you can restore the cluster configuration, credentials, FE metadata, and BE data. For compute-storage decoupled clusters, also protect the data in FoundationDB and object storage according to your backup policy. |

## 2. Prepare the nodes and configure Pod permissions {#pod-settings}

This section also applies to new clusters. On every node eligible to run a BE, have the node administrator set `vm.max_map_count` to at least `2000000` and disable swap. Check that the open file limit inside the container is at least `60000`. When you skip the default initialization as shown below, Operator 26.0.1 also sets `SKIP_CHECK_ULIMIT=true`, so the BE skips these checks at startup.

The following fragment shows the BE settings for an integrated cluster. Merge the fields into the existing resource, keeping the original replica counts, volume definitions, ConfigMaps, and Secrets. `securityContext` sets the Pod's user, group, and volume access group. `containerSecurityContext` limits the privileges of the main container.

```yaml
spec:
  beSpec:
    image: apache/doris:be-4.1.6-ubuntu26.04
    skipDefaultSystemInit: true
    enableWorkloadGroup: false
    securityContext:
      runAsNonRoot: true
      runAsUser: 10001
      runAsGroup: 10001
      fsGroup: 10001
      seccompProfile:
        type: RuntimeDefault
    containerSecurityContext:
      privileged: false
      allowPrivilegeEscalation: false
      capabilities:
        drop: ["ALL"]
```

Only the BE needs the two switches in this example. `skipDefaultSystemInit: true` skips the default initialization. `enableWorkloadGroup: false` prevents Operator 26.0.1 from running the BE in privileged mode to configure CPU control groups. For FE and MS, change the component image and copy only the two security context blocks.

| Deployment mode | Where to set the security contexts | Where to set the two BE switches |
| --- | --- | --- |
| Integrated storage and compute (`DorisCluster`) | `spec.feSpec` and `spec.beSpec` | `spec.beSpec` |
| Compute-storage decoupled (`DorisDisaggregatedCluster`) | `spec.metaService`, `spec.feSpec`, and each entry in `spec.computeGroups` | Each compute group |

**For an existing cluster, prepare the changes now and apply them one component at a time in step 3.** Check for container-level `runAsUser: 0` or `runAsNonRoot: false` and any custom `systemInitialization`. Container-level settings override the Pod's user settings. Skipping the default initialization leaves custom init containers in place.

### Check existing init containers {#existing-init}

```shell
kubectl -n doris get sts doriscluster-sample-be \
  -o jsonpath='{.spec.template.spec.initContainers[*].name}{"\n"}'
```

If the output includes `default-init`, changing `skipDefaultSystemInit` alone does not remove the entry that Operator 26.0.1 already added to the StatefulSet. Schedule a maintenance window to remove it as described below. For a compute-storage decoupled cluster, check the StatefulSet for each compute group.

## 3. Switch images one component at a time

| Deployment mode | Upgrade order |
| --- | --- |
| Integrated storage and compute | Upgrade the BEs first. Verify that you can read the original data, then upgrade the FEs. See [Upgrade Doris Cluster](integrated-storage-compute/cluster-operation.md#upgrade-doris-cluster). |
| Compute-storage decoupled | Upgrade MS and any separately deployed Recycler instances first, then the BEs one compute group at a time, and finally the FEs. See the [upgrade process overview](../../compute-storage-decoupled/upgrade.md#upgrade-process-overview). Edit the existing resource and retain all compute groups and their `uniqueId` values. |

If UID `10001` can read and write the existing files and no `default-init` remains, edit the resource in the order above. For example, run `kubectl -n doris edit doriscluster doriscluster-sample`, update the image and permissions in `spec.beSpec`, and complete the checks in step 4 before updating `spec.feSpec`. For a compute-storage decoupled cluster, edit the corresponding `DorisDisaggregatedCluster`. Replacing the compute group list with a single entry removes the other groups.

Schedule a maintenance window if the volumes need offline permission changes or if `default-init` is still present. Support for `fsGroup` depends on the storage driver. Check permissions on the existing files as well as the mount directory.

### Offline upgrade example with one FE and one BE

:::warning
These commands interrupt service and apply only to an integrated cluster with one FE, one BE, and a dedicated Operator with one replica. Do not run the scale-down commands with a shared Operator or a multi-replica cluster. In those environments, follow your cluster maintenance procedure to update permissions on each volume.
:::

**Stop writes and back up the data.** Pause writes and loads and wait for in-flight transactions to finish. Confirm that the Operator manages only this cluster and that the label selector below matches only its Pod. Check that `WHEN_SCALED` is `Retain` or unset for both StatefulSets. If it is `Delete`, stop here. Scaling down could delete the PVCs.

```shell
kubectl -n doris get pod -l control-plane=doris-operator
kubectl -n doris get sts doriscluster-sample-fe doriscluster-sample-be \
  -o custom-columns='NAME:.metadata.name,WHEN_SCALED:.spec.persistentVolumeClaimRetentionPolicy.whenScaled'
```

Pause the dedicated Operator so it cannot recreate Pods during maintenance. Temporarily scale down the StatefulSets. Setting the replica counts in `DorisCluster` to zero could trigger the removal of Doris members.

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=3m &&
  kubectl -n doris scale sts doriscluster-sample-be --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod/doriscluster-sample-be-0 --timeout=8m &&
  kubectl -n doris scale sts doriscluster-sample-fe --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod/doriscluster-sample-fe-0 --timeout=8m
```

Once both Pods have terminated, take snapshots or cold backups of the FE and BE volumes at the same point in time. Verify that you can restore the backups before changing any permissions.

**Upgrade the BE first.** Unmount the FE volume from the backup environment and restart the FE with its original image. The Operator waits for the FE to become available before it starts the BE. Leave the FE volume permissions unchanged for now because the old FE can still create files owned by root.

```shell
kubectl -n doris scale sts doriscluster-sample-fe --current-replicas=0 --replicas=1 &&
  kubectl -n doris rollout status sts/doriscluster-sample-fe --timeout=15m
```

Confirm that the FE is still the Master of the original cluster and that the original `BackendId` is still registered. Have the storage administrator mount each BE data volume separately and grant `10001:10001` access to its directories and read/write access to existing files. Use the following command only after confirming that `/mnt/doris-volume` is the root of a dedicated PVC mounted in the maintenance environment. Never run it recursively on a shared directory or a parent directory on the host.

```shell
chown -Rh 10001:10001 /mnt/doris-volume
```

Unmount the volume from the maintenance environment. Run `kubectl -n doris edit doriscluster doriscluster-sample` and change only `spec.beSpec`. Set `image` to `apache/doris:be-4.1.6-ubuntu26.04` and add the security contexts and both BE switches from step 2.

If `default-init` was the only init container listed in step 2, remove that entry while the Operator is still paused and the BE replica count is still zero. Skip this command if there are no init containers. If other init containers are present, review their purpose and permissions first.

```shell
kubectl -n doris patch sts doriscluster-sample-be --type=json -p='[
  {"op":"test","path":"/spec/replicas","value":0},
  {"op":"test","path":"/spec/template/spec/initContainers/0/name","value":"default-init"},
  {"op":"remove","path":"/spec/template/spec/initContainers/0"}
]'
```

Resume the Operator and wait for the BE to start with the new image. Complete the checks in step 4 to verify that the original BE has rejoined and the data is readable before upgrading the FE.

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=0 --replicas=1
kubectl -n doris get sts,pod
```

**Upgrade the FE.** Keep the BE running and writes paused. Pause the dedicated Operator again and stop only the FE.

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=3m &&
  kubectl -n doris scale sts doriscluster-sample-fe --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod/doriscluster-sample-fe-0 --timeout=8m
```

Confirm that the original FE metadata volume contains `image/ROLE`. Grant `10001:10001` access as you did for the BE volume, paying particular attention to `process.lock`, `bdb`, and `image`. Unmount the volume from the maintenance environment. Edit the same `DorisCluster`, set `spec.feSpec.image` to `apache/doris:fe-4.1.6-ubuntu26.04`, and add the security contexts from step 2. Restore the Operator to one replica.

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=0 --replicas=1
kubectl -n doris rollout status deploy/doris-operator
```

## 4. Verify the upgrade

```shell
kubectl -n doris get doriscluster,pod,pvc
kubectl -n doris exec doriscluster-sample-be-0 -c be -- id
kubectl -n doris exec doriscluster-sample-fe-0 -c fe -- id
```

1. Wait for the Operator and the upgraded components to become ready. Confirm that each upgraded Pod uses the target image and runs with UID and GID `10001`. Verify that the PVC UIDs and PV names match the originals.
2. Run `SHOW FRONTENDS` and `SHOW BACKENDS` again. Check that member identities and hosts are unchanged, the upgraded components report the expected version, and `Alive` is `true`. For each restarted BE, verify that `LastStartTime` has changed and `LastHeartbeat` continues to advance.
3. Compare the results of the original query row by row. Once all components have been upgraded, write a new record to a test table and read it back before resuming application writes.

When a BE gets a new IP address, Kubernetes may report the Pod as Ready while the FE still shows `Alive=true` for the previous process. If a query returns error 1105 (`no queryable replicas`), wait for a fresh heartbeat and retry only the read query. Do not drop and re-add the BE.

If the FE starts with an empty cluster, the volume identities change, or the data differs, keep writes paused. Check the volume mounts, permissions, and FQDNs. To roll back, use the original images and configuration and restore the matching FE and BE backups from the same point in time to empty volumes. Do not open volumes modified by the new version with the old binaries. Restoring a backup discards writes made after the backup.
