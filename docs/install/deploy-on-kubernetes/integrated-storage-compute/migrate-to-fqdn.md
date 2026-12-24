---
{
    "title": "Migrate to FQDN Mode",
    "language": "en",
    "description": "Move a Doris storage-compute integrated cluster on Kubernetes from IP mode to FQDN mode in place, so that FE, BE, and CN Pods can rejoin the cluster after they get new IPs.",
    "keywords": ["FQDN mode", "IP mode", "enable_fqdn_mode", "HOST_TYPE", "Pod IP change", "is not added to the cluster", "Doris Operator", "K8s", "Kubernetes"]
}
---

A Doris node identifies itself to FE either by its hostname (FQDN mode) or by its IP (IP mode). On Kubernetes, a Pod gets a new IP whenever it is recreated, for example during an upgrade or after a node failure. A node in IP mode then no longer matches the address that the cluster registered for it, and an FE exits with an error like this:

```text
current node 10.244.1.12:9010 is not added to the cluster, will exit.
```

So Kubernetes deployments support only FQDN mode. This page uses the `doriscluster-sample` cluster in the `doris` namespace, whose FE uses the ConfigMap `fe-conf`, as an example to describe how to move a cluster that runs in IP mode to FQDN mode in place. The data stays where it is.

## Check the Address Mode

Connect to FE and list the frontends and backends:

```sql
SHOW FRONTENDS;
SHOW BACKENDS;
```

The cluster runs in IP mode when the `Host` column shows IPs:

```text
+-----------------------------------------+-------------+-------------+-...-+----------+-...-+-------+
| Name                                    | Host        | EditLogPort | ... | IsMaster | ... | Alive |
+-----------------------------------------+-------------+-------------+-...-+----------+-...-+-------+
| fe_65111d5d_a9a7_45ef_a6d1_c6ab2e533859 | 10.244.2.32 | 9010        | ... | true     | ... | true  |
| fe_db9a5015_81b6_4063_941c_fdc24186b15f | 10.244.1.12 | 9010        | ... | false    | ... | true  |
| fe_d28b7869_d5b5_4fe2_97b9_e659cf428ee3 | 10.244.2.31 | 9010        | ... | false    | ... | true  |
+-----------------------------------------+-------------+-------------+-...-+----------+-...-+-------+
```

A cluster ends up in IP mode in one of these ways:

- **Static Pod IPs**: earlier documentation described IP mode for Kubernetes clusters that keep Pod IPs after a restart. FE sets `enable_fqdn_mode = false` in `fe.conf`, and BE, CN, and Broker set the environment variable `HOST_TYPE=IP`.
- **`fe.conf` without `enable_fqdn_mode = true`**: with Doris Operator 26.0.1 and earlier, the released FE images use a `fe.conf` from a ConfigMap as it is, so FE starts in IP mode when that file does not set `enable_fqdn_mode = true`. The cluster works until the first Pod gets a new IP.

Doris Operator releases after 26.0.1 record a Warning event with reason `IPModeDeprecated` for a cluster that runs in IP mode:

```shell
kubectl -n doris get events --field-selector involvedObject.name=doriscluster-sample,reason=IPModeDeprecated
```

## Before You Start

- The cluster has at least three FE Followers, and every FE is alive. FEs are stopped one at a time, and the others must keep a majority. A cluster with fewer Followers cannot be migrated in place: create a new cluster in FQDN mode and move the data, for example with [backup](../../../admin-manual/data-admin/backup-restore/backup.md) and [restore](../../../admin-manual/data-admin/backup-restore/restore.md).
- The FE metadata (`/opt/apache-doris/fe/doris-meta`) is on persistent volumes, as described in [FE Persistent Storage Configuration](install-config-cluster.md#fe-persistent-storage-configuration). The last step restarts every Pod.
- The Doris version supports `ALTER SYSTEM MODIFY FRONTEND "<ip>:<edit_log_port>" HOSTNAME "<hostname>"`.
- Run the SQL statements as `root` or another user with the `Node_priv` privilege.

:::caution Caution
From Step 2 until its turn in Step 3, an FE that restarts for any reason starts in FQDN mode and exits with `is not added to the cluster`, because it is still registered by IP. If that happens, carry on with Step 3 for that FE. Finish the migration in one maintenance window.
:::

## Step 1: Stop Reconciliation

The Operator must not restart Pods during the migration: after Step 2, it would restart every FE to apply the new `fe.conf`, and FEs that are still registered by IP would not start.

- With a Doris Operator release later than 26.0.1, pause the reconciliation of the cluster:

  ```shell
  kubectl -n doris annotate doriscluster doriscluster-sample apache.org.doris/reconcile-paused=true
  ```

- With Doris Operator 26.0.1 and earlier, stop the Operator. This also stops the reconciliation of the other clusters that it manages until you start it again in Step 5:

  ```shell
  kubectl -n doris scale deployment doris-operator --replicas=0
  ```

## Step 2: Enable FQDN Mode in fe.conf

Edit the FE ConfigMap:

```shell
kubectl -n doris edit configmap fe-conf
```

In `fe.conf`, change `enable_fqdn_mode = false` to `enable_fqdn_mode = true`, or add `enable_fqdn_mode = true` if the file does not set it. Running FEs are not affected: FE reads `fe.conf` when it starts.

## Step 3: Migrate the FEs One at a Time

Migrate the Followers and Observers first, and the Master last. To find the Master, compare the `Host` of the row with `IsMaster` = `true` in `SHOW FRONTENDS` with the Pod IPs:

```shell
kubectl -n doris get pods -o wide
```

For each FE Pod, for example `doriscluster-sample-fe-1` with IP `10.244.1.12`:

1. Put the Pod into [Debug mode](cluster-operation.md#start-debug-mode) and stop FE:

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 apache.org.doris/runmode=debug
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- /opt/apache-doris/fe/bin/stop_fe.sh
   ```

   The container restarts in Debug mode: the Pod keeps running with the same IP, but FE does not run.

2. Through another FE, run `SHOW FRONTENDS` until the row of this FE shows `Alive` = `false`. When you stop the Master, also wait until another FE shows `IsMaster` = `true`.

3. Through another FE, register the FE by its hostname. The hostname is `<Pod name>.<cluster name>-fe-internal.<namespace>.svc.cluster.local`; `kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- hostname -f` prints it.

   ```sql
   ALTER SYSTEM MODIFY FRONTEND "10.244.1.12:9010"
       HOSTNAME "doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local";
   ```

4. Leave Debug mode. In Debug mode, the container runs `doris-debug` in place of FE; when `doris-debug` ends, the container goes on to start FE with the new `fe.conf`:

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 apache.org.doris/runmode-
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- pkill -f doris-debug
   ```

5. Run `SHOW FRONTENDS` until this FE is listed by its hostname with `Alive` = `true`, then go on with the next FE.

## Step 4: Migrate BE and CN

For each BE and CN Pod, register it by its hostname. BE and CN do not need a restart for this. The hostname is `<Pod name>.<cluster name>-be-internal.<namespace>.svc.cluster.local` for BE and `<Pod name>.<cluster name>-cn-internal.<namespace>.svc.cluster.local` for CN, and `HeartbeatPort` in `SHOW BACKENDS` gives the port:

```sql
ALTER SYSTEM MODIFY BACKEND "10.244.2.34:9050"
    HOSTNAME "doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local";
```

Run `SHOW BACKENDS` until every BE and CN is listed by its hostname with `Alive` = `true`.

Then remove `HOST_TYPE=IP` from the `envVars` of BE, CN, and Broker in the `DorisCluster` resource:

```shell
kubectl -n doris edit doriscluster doriscluster-sample
```

Reconciliation is still stopped, so the Pods keep running. Resume it right after this change: a BE or CN Pod that restarts while it still has `HOST_TYPE=IP` registers again by its IP.

## Step 5: Resume Reconciliation

- If you paused the cluster in Step 1, remove the annotation:

  ```shell
  kubectl -n doris annotate doriscluster doriscluster-sample apache.org.doris/reconcile-paused-
  ```

- If you stopped the Operator, start it again:

  ```shell
  kubectl -n doris scale deployment doris-operator --replicas=1
  ```

The Operator now restarts the FE Pods one at a time, because their readiness probe changes with FQDN mode, and the BE, CN, and Broker Pods, because their environment variables change. Wait until the rolling restarts finish:

```shell
kubectl -n doris get pods -w
```

Broker Pods register again by their hostnames when they restart. Remove the Broker entries that still use IPs, which `SHOW BROKER` lists as not alive:

```sql
ALTER SYSTEM DROP BROKER <broker_name> "<broker_ip>:<broker_ipc_port>";
```

## Verify the Migration

`SHOW FRONTENDS` and `SHOW BACKENDS` now list every node by its hostname with `Alive` = `true`:

```text
+-----------------------------------------+-----------------------------------------------------------------------------------+-...-+----------+-...-+-------+
| Name                                    | Host                                                                              | ... | IsMaster | ... | Alive |
+-----------------------------------------+-----------------------------------------------------------------------------------+-...-+----------+-...-+-------+
| fe_65111d5d_a9a7_45ef_a6d1_c6ab2e533859 | doriscluster-sample-fe-0.doriscluster-sample-fe-internal.doris.svc.cluster.local | ... | false    | ... | true  |
| fe_db9a5015_81b6_4063_941c_fdc24186b15f | doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local | ... | true     | ... | true  |
| fe_d28b7869_d5b5_4fe2_97b9_e659cf428ee3 | doriscluster-sample-fe-2.doriscluster-sample-fe-internal.doris.svc.cluster.local | ... | false    | ... | true  |
+-----------------------------------------+-----------------------------------------------------------------------------------+-...-+----------+-...-+-------+
```

To confirm, delete one FE Pod and one BE Pod. They get new IPs and rejoin the cluster:

```shell
kubectl -n doris delete pod doriscluster-sample-fe-2 doriscluster-sample-be-1
```
