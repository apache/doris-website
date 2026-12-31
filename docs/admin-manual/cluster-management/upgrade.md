---
{
    "title": "Rolling Cluster Upgrade",
    "sidebar_label": "Cluster Upgrade",
    "language": "en",
    "description": "Compare Apache Doris releases, check for missing fixes across branches, test metadata compatibility, and verify a rolling upgrade of BE and FE nodes.",
    "keywords": [
        "Doris upgrade",
        "Doris rolling upgrade",
        "Doris cluster upgrade",
        "FE upgrade",
        "BE upgrade",
        "metadata compatibility testing",
        "metadata_failure_recovery",
        "disable_balance",
        "replica repair and balance",
        "Doris version numbering",
        "cross-version upgrade",
        "canary upgrade"
    ]
}
---

These rolling upgrade steps apply to integrated storage and compute clusters. For compute-storage decoupled clusters, review version compatibility here, then follow the [decoupled cluster upgrade guide](../../compute-storage-decoupled/upgrade.md).

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: Cluster upgrade / Version iteration / Rolling upgrade -->

[Choose a path](#applicable-scenarios) → [Check critical fixes](#cross-branch-fixes) → [Check workloads](#workload-checks) → [Prepare](#prerequisites) → [Test metadata](#metadata-compatibility-test) → [Upgrade nodes](#upgrade-steps) → [Verify](#verify-upgrade)

## Version Compatibility

Run `SELECT @@version_comment;` to check your current version. Doris generally uses `X.Y.Z` for the major, minor, and patch versions. **Changing either `X` or `Y` means switching branches.** See the [versioning rules](https://doris.apache.org/community/release-and-verify/release-versioning).

### Choose an Upgrade Path {#applicable-scenarios}

| Upgrade type | Recommended path | Which [release notes](https://doris.apache.org/releases/core/) to read |
| --- | --- | --- |
| Same branch, patch change only | Upgrade directly to the target patch | Review releases after your current version through the target, including skipped patches. Patches can also change features and defaults. |
| New minor version | Upgrade one minor version at a time | For each branch you enter, review its first release and all patches through the release you plan to install. Also [check existing fixes](#cross-branch-fixes). |
| New major version | First move to the latest minor version of your current major release | In addition to the cross-branch checks, look for changes to data formats, metadata migrations, and downgrade restrictions. |

Back up your data before switching branches. Even if the target release can read your existing data and metadata, you may be unable to downgrade directly.

### Can Switching Branches Reintroduce a Bug? {#cross-branch-fixes}

:::caution A higher version number does not guarantee that a fix is included

Doris branches have independent release schedules. Suppose a bug affects both branches and your current branch ships a fix after the target version was released. If you upgrade from the patched version to that target, the bug will recur under the same conditions.

:::

1. **Identify the fixes your workloads rely on.** Check production incident records and your current branch's release notes for symptoms, issue numbers, or PRs. If the target shipped earlier, start with fixes delivered on your current branch after that date.
2. **Check the exact target release.** Find the first release with the fix on the target branch. Check the release notes and, if needed, the code at the target release tag. Neither a later release date nor a merged PR guarantees that the target package includes the fix. If the release notes omit the issue, treat the fix as unconfirmed until you verify it.
3. **Test the target package.** Repeat the steps that originally triggered the bug in a test environment and compare the result with the expected behavior. If a critical fix is missing or still unconfirmed, defer the upgrade until you identify a release that includes it.

### Check Risks for Your Workloads {#workload-checks}

| What might change | How to check before upgrading |
| --- | --- |
| Node startup | Compare your settings with the target [FE configuration](../config/fe-config.md) and [BE configuration](../config/be-config.md). Check removed settings, defaults, and custom startup options. |
| Mixed-version execution | Check that every old and new BE supports the current [`be_exec_version`](../config/fe-config.md#be_exec_version). Wait until all participating nodes support a new format before enabling it. |
| Data loss or interrupted loads | Test overwrites on a scratch table with a subset of partitions and with empty input. Check whether load jobs pause, skip a change, or fail when the source schema changes. |
| Queries and clients | Compare row counts, column types, NULLs, ordering, and precision on identical data. Check that the target supports the SQL syntax and interfaces your scripts use. |
| Accounts and scripts | Test logins, loads, and administrative tasks with the roles your applications use. Check visible objects and permitted operations with a restricted account. |

See the target branch’s [release notes](https://doris.apache.org/releases/core/) for specific changes. For older settings and data, see the [migration reference for earlier releases](#per-version-upgrade-notes).

## Pre-upgrade Checks {#prerequisites}

<!-- Knowledge type: Pre-operation check -->
<!-- Applicable scenarios: Pre-upgrade preparation -->

- **Cluster and backups**. Check node health and versions with `SHOW FRONTENDS;` and `SHOW BACKENDS;`. Confirm that data has three replicas and back up the Master FE metadata. Use at least three FEs in production for high availability.
- **Compatibility**. Prepare a development machine or BE node for the [metadata compatibility test](#metadata-compatibility-test). The test must pass if you have a single FE or suspect a metadata incompatibility. Test critical queries, load jobs, and required fixes on the target version.
- **Client retries**. Configure retries for queries and Stream Load to handle node restarts. Routine Load, the Flink Doris Connector, and the Spark Doris Connector have built-in retries.
- **Installation package**. Download and extract the target release. `${DORIS_NEW_HOME}` is the root of the new package and `${DORIS_OLD_HOME}` is the production installation root. Both contain `fe/` and `be/`.

### Upgrade Considerations

Follow the [upgrade steps](#upgrade-steps) to back up and replace `bin/` and `lib/` on each FE and BE. On each FE, also back up and replace the default certificate directory. Keep your custom settings and certificates. Leave the `custom_lib/` directory containing third-party JARs intact. Restore replica repair and balancing when maintenance ends, even if you stop the upgrade early.

## Metadata Compatibility Test

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: Pre-upgrade verification / Metadata compatibility -->

Before each upgrade, we recommend testing whether an FE from the target release can load a copy of the Master FE metadata. If the load fails, investigate before upgrading production.

:::caution Use an isolated test environment

The [`--metadata_failure_recovery`](../config/fe-config.md#metadata_failure_recovery) flag resets the BDB JE replication group. Use a separate test installation and a copy of the metadata. Ensure the test FE cannot connect to the production cluster. Never run these steps against the production metadata directory.

:::

### 1. Back Up Metadata

Run `SHOW FRONTENDS;` and locate the FE with `IsMaster=true`. Back up its metadata directory. Check `meta_dir` in `fe.conf` for the actual location, which defaults to `fe/doris-meta`. You can leave the FE running during the backup.

### 2. Modify the FE Configuration File for Testing

Edit `fe.conf` in the test environment:

```shell
vi ${DORIS_NEW_HOME}/fe/conf/fe.conf
```

Use different ports and a different `cluster_id` from production. Check that `meta_dir` points to the test directory. This example uses the default `${DORIS_NEW_HOME}/fe/doris-meta`.

```text
http_port = 18030
rpc_port = 19020
query_port = 19030
arrow_flight_sql_port = 19040
edit_log_port = 19010
cluster_id = 123456
```

The following table explains the test settings.

| Parameter | Example value | Description |
| --- | --- | --- |
| `http_port` | 18030 | FE HTTP service port |
| `rpc_port` | 19020 | FE Thrift Server port |
| `query_port` | 19030 | FE MySQL protocol query port |
| `arrow_flight_sql_port` | 19040 | Arrow Flight SQL port |
| `edit_log_port` | 19010 | FE BDBJE communication port |
| `cluster_id` | 123456 | Test cluster ID, must differ from production |

### 3. Copy the Master FE Metadata

Set `${META_BACKUP}` to the backup directory containing `image/` and `bdb/` on the test machine. Copy the backup to an empty test metadata directory.

```shell
mkdir -p "${DORIS_NEW_HOME:?}/fe/doris-meta"
cp -R "${META_BACKUP:?}/." "${DORIS_NEW_HOME:?}/fe/doris-meta/"
```

### 4. Update the VERSION File in the Test Copy {#4-modify-the-cluster_id-in-the-metadata-version-file}

Edit `image/VERSION` in the test copy and set the existing `clusterId` to `123456`. This value must match `cluster_id` in the test `fe.conf`.

```shell
vi ${DORIS_NEW_HOME}/fe/doris-meta/image/VERSION
```

### 5. Start the FE Process in the Test Environment

```shell
sh ${DORIS_NEW_HOME}/fe/bin/start_fe.sh --daemon --metadata_failure_recovery
```

In versions before 2.0.2, add `metadata_failure_recovery=true` to `fe.conf` first, then start the FE process:

```shell
echo "metadata_failure_recovery=true" >> ${DORIS_NEW_HOME}/fe/conf/fe.conf
sh ${DORIS_NEW_HOME}/fe/bin/start_fe.sh --daemon
```

### 6. Verify That the FE Started Successfully

Connect to the test FE through a MySQL client, using `query_port` 19030 from the example above:

```shell
mysql -uroot -p -P19030 -h127.0.0.1
```

Run `SHOW DATABASES;` and confirm that the databases from the backup are present. Passing this test establishes that the target FE can load the metadata. Verify [cross-branch fixes](#cross-branch-fixes) and critical workloads on a test cluster as well.

## Upgrade Flow Overview

Disable replica repair and balancing → upgrade **BEs** → upgrade **Observer and Follower FEs** → upgrade the **Master FE last** → restore replica repair and balancing. Verify each node before proceeding to the next.

## Upgrade Steps

Complete the [pre-upgrade checks](#prerequisites). If you switch branches, [check that the target contains critical fixes](#cross-branch-fixes).

### Step 1: Disable Replica Repair and Balance

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: Pre-upgrade preparation -->

Restarting nodes can trigger unnecessary replica balancing and repair. Set all three options to `true` to suspend these operations during the upgrade.

```sql
admin set frontend config("disable_balance" = "true");
admin set frontend config("disable_colocate_balance" = "true");
admin set frontend config("disable_tablet_scheduler" = "true");
```

| Configuration | Value during upgrade | Effect |
| --- | --- | --- |
| `disable_balance` | `true` | Disables replica balancing, preventing replica migration triggered by node restarts |
| `disable_colocate_balance` | `true` | Disables replica balancing for Colocate Join tables |
| `disable_tablet_scheduler` | `true` | Disables tablet scheduling, preventing replica repair |

### Step 2: Upgrade BE Nodes

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: BE rolling upgrade -->

:::caution Check the execution versions supported by old and new BEs

**Before stopping the first BE**, run `SHOW FRONTEND CONFIG LIKE "be_exec_version";` on the Master FE. Compare `Value` with the [execution version ranges](../config/fe-config.md#be_exec_version) supported by the old and new BEs. A newer release can have a lower maximum execution version.

If the current value falls outside the common range, [adjust the FE configuration](../../sql-manual/sql-statements/cluster-management/instance-management/SET-FRONTEND-CONFIG.md) and verify the change. Stop the rollout if the ranges do not overlap. Recheck after a Master FE change or restart.

:::

In a multi-replica cluster, you can pick one BE node for a canary upgrade. After it is verified, upgrade the remaining nodes one by one.

#### 2.1 Stop the BE Node to Be Upgraded

```shell
sh ${DORIS_OLD_HOME}/be/bin/stop_be.sh
```

#### 2.2 Back Up the Existing `/bin` and `/lib` Directories

```shell
mv ${DORIS_OLD_HOME}/be/bin ${DORIS_OLD_HOME}/be/bin_back
mv ${DORIS_OLD_HOME}/be/lib ${DORIS_OLD_HOME}/be/lib_back
```

#### 2.3 Copy the New Version's `/bin` and `/lib` Directories

```shell
cp -r ${DORIS_NEW_HOME}/be/bin ${DORIS_OLD_HOME}/be/bin
cp -r ${DORIS_NEW_HOME}/be/lib ${DORIS_OLD_HOME}/be/lib
```

#### 2.4 Start the BE Node

```shell
sh ${DORIS_OLD_HOME}/be/bin/start_be.sh --daemon
```

#### 2.5 Verify the Upgrade

Connect to the cluster and check the node information:

```sql
show backends\G
```

If the `Alive` status of the BE node is `true` and the `Version` value is the new version, the node has been upgraded successfully. After confirming, upgrade the remaining BE nodes one by one in the same way.

### Step 3: Upgrade FE Nodes

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: FE rolling upgrade -->

When there are multiple FE nodes, upgrade the non-Master nodes (Observer or Follower) first, and upgrade the Master node last after all the others are done.

#### 3.1 Stop the FE Node to Be Upgraded

```shell
sh ${DORIS_OLD_HOME}/fe/bin/stop_fe.sh
```

#### 3.2 Back Up the Existing Directories

Back up the three directories `/bin`, `/lib`, and `/mysql_ssl_default_certificate`:

```shell
mv ${DORIS_OLD_HOME}/fe/bin ${DORIS_OLD_HOME}/fe/bin_back
mv ${DORIS_OLD_HOME}/fe/lib ${DORIS_OLD_HOME}/fe/lib_back
mv ${DORIS_OLD_HOME}/fe/mysql_ssl_default_certificate ${DORIS_OLD_HOME}/fe/mysql_ssl_default_certificate_back
```

#### 3.3 Copy the New Version's Directories

```shell
cp -r ${DORIS_NEW_HOME}/fe/bin ${DORIS_OLD_HOME}/fe/bin
cp -r ${DORIS_NEW_HOME}/fe/lib ${DORIS_OLD_HOME}/fe/lib
cp -r ${DORIS_NEW_HOME}/fe/mysql_ssl_default_certificate ${DORIS_OLD_HOME}/fe/mysql_ssl_default_certificate
```

#### 3.4 Start the FE Node

```shell
sh ${DORIS_OLD_HOME}/fe/bin/start_fe.sh --daemon
```

#### 3.5 Verify the Upgrade

Connect to the cluster and check the node information:

```sql
show frontends\G
```

If the `Alive` status of the FE node is `true` and the `Version` value is the new version, the node has been upgraded successfully.

#### 3.6 Upgrade the Remaining FE Nodes One by One

Upgrade the other non-Master FE nodes one by one in the same way, and **upgrade the Master FE node last**.

### Step 4: Re-enable Replica Repair and Balance

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: Post-upgrade cleanup -->

After the upgrade is complete and the `Alive` status of all BE nodes has returned to true, re-enable cluster replica repair and balance:

```sql
admin set frontend config("disable_balance" = "false");
admin set frontend config("disable_colocate_balance" = "false");
admin set frontend config("disable_tablet_scheduler" = "false");
```

## Verify the Upgrade {#verify-upgrade}

1. Run `SHOW BACKENDS;` and `SHOW FRONTENDS;`. Confirm that every node reports `Alive=true` and the target `Version`.
2. Verify that all three settings in the previous step are back to `false`. Check replica health and look for load jobs that keep failing or have paused unexpectedly.
3. Recheck critical query results, logins, and privileges with the same data and accounts. After switching branches, rerun the [regression tests for required fixes](#cross-branch-fixes).

## FAQ

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Upgrade failure / Exception handling -->

### Q: After the upgrade, a BE / FE node shows `Alive` as `false` and `Version` is still the old version. What should I do?

The process did not start, or the new version failed to start. Check the `be.log` / `fe.log` error logs and confirm that `/bin` and `/lib` were replaced correctly.

### Q: After the upgrade, the FE fails to start with a metadata incompatibility error. What should I do?

Pause the rollout and preserve the FE logs and pre-upgrade metadata backup. Repeat the [metadata compatibility test](#metadata-compatibility-test) in isolation. Across major or minor versions, do not assume an older FE can read metadata written by the new version.

### Q: After the upgrade, jar files in `custom_lib/` are missing. What happened?

Check whether the upgrade overwrote `custom_lib/`. Restore missing JARs from backup and preserve this directory during upgrades.

### Q: Stream Load tasks fail during the upgrade. Why?

Node restarts interrupt client connections. Add retry logic on the client side. Routine Load and the Flink/Spark Doris Connectors have built-in retries.

### Q: After the upgrade, the replica count is abnormal or replica migration happens frequently. What is wrong?

Check `disable_balance`, `disable_colocate_balance`, and `disable_tablet_scheduler`. All three should be `true` during the upgrade and `false` after maintenance.

### Q: Why did a minor version upgrade fail or bring back a fixed bug? {#q-a-cross-minor-version-upgrade-failed-why}

Check the [upgrade path](#applicable-scenarios) and FE and BE logs. If all nodes started but a previous bug has returned, [check whether the target release contains the fix](#cross-branch-fixes).

### Q: A single-FE cluster upgrade failed and metadata was lost. What should I do?

Stop the rollout, preserve the remaining metadata and logs, and check the pre-upgrade backup. A single-FE cluster must pass the [metadata compatibility test](#metadata-compatibility-test) before upgrading. Use at least three FEs for production.

## Migration Reference for Earlier Releases {#per-version-upgrade-notes}

These notes cover selected migration steps and behavior changes in earlier releases. Each section may use a different baseline. For other releases, consult the [release notes](https://doris.apache.org/releases/core/). When switching branches, also [check the fixes your workloads rely on](#cross-branch-fixes).

<!-- Document release-specific changes in the corresponding release notes. Update the general instructions when the upgrade procedure changes. -->

### Session variable migration when upgrading from 3.x to 4.0

FE tracks the migration progress of session variable defaults through the internal variable `variable_version`. When upgrading from 3.x to 4.0 (`variable_version` lower than 400), FE automatically adjusts the **global defaults** of the following variables:

| Variable | Default after migration | Description |
| --- | --- | --- |
| `enable_ansi_query_organization_behavior` | `false` | Keeps the 3.x query organization behavior so semantics do not change after the upgrade |
| `enable_new_type_coercion_behavior` | `false` | Keeps the 3.x type coercion behavior |
| `enable_sql_cache` | `true` | Enables SQL Cache |
| `enable_nereids_distribute_planner` | `true` | **Migration item added in version 4.0.8**, see below |

The migration runs only once, when `variable_version` is raised from below 400 to 400. It never overwrites a value the user has explicitly set afterwards.

### Upgrading to 4.0.8

:::caution Nereids distribute planner is enabled

Starting from version 4.0.8, upgrading from 3.x to 4.0 enables the Nereids distribute planner (`enable_nereids_distribute_planner`).

Before 4.0.8, if the cluster's metadata image had persisted `enable_nereids_distribute_planner=false`, that value was restored as-is after the upgrade and the cluster kept using the legacy distribute planner. Version 4.0.8 adds the variable to the `variable_version=400` migration, so the new distribute planner is enabled consistently after the upgrade.

If query plan distribution differs from before the upgrade, you can roll back with `SET GLOBAL enable_nereids_distribute_planner = false;` and report the affected queries.

:::

The following changes also need attention when upgrading to 4.0.8:

| Change | Affected scope | What to do |
| --- | --- | --- |
| Compaction is no longer paused on high memory (BE config `enable_compaction_pause_on_high_memory` default `true` → `false`) | All deployment modes | Set it back to `true` to keep the old behavior. See [BE Configuration](../config/be-config) |
| The minimum auto bucket number is raised from 1 to 3 (FE config `autobucket_min_buckets`) | Tables created with `BUCKETS AUTO` | Only newly created partitions are affected. See [Data Bucketing](../../table-design/data-partitioning/data-bucketing) |
| The BE `_stream_load_forward` endpoint requires the configuration to be enabled and requests to be authenticated | Deployments relying on Group Commit BE forwarding in decoupled mode | Set `enable_group_commit_streamload_be_forward=true` in every `be.conf` and make sure the load account holds the global `LOAD` privilege. See [Group Commit](../../data-operate/import/load-best-practices/group-commit-manual) |
| Node management APIs require the global `ADMIN` privilege | Automation calling `/rest/v2/manager/node/{action}/{be\|fe\|broker}` | Add authentication with an `ADMIN` account to the caller. See [Node Action](../open-api/fe-http/node-action) |
| Stream Load validates the account's access to the compute group that actually serves the request | Stream Load in decoupled mode | Grant the load account access to the corresponding compute group. See [Stream Load](../../data-operate/import/import-way/stream-load-manual) |
| In decoupled mode, data size is consistently reported as remote size | Scripts computing capacity from `SHOW TABLETS` or `information_schema.partitions` | Use `REMOTE_DATA_SIZE` instead. See [partitions](../system-tables/information_schema/partitions) |
| Sensitive Kafka properties of Routine Load jobs are masked as `******` in query results | Scripts reading credentials from `SHOW ROUTINE LOAD` | Read the original values from your configuration management instead. See [SHOW ROUTINE LOAD](../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD) |
| Warm-up timestamps change from `HH:mm:ss` to `yyyy-MM-dd HH:mm:ss` | Scripts parsing warm-up job status | Adjust the time parsing format. See [Read-Write Separation](../../compute-storage-decoupled/rw/read-write-separation) |
| Scan errors no longer carry the `failed to initialize storage reader` prefix | Monitoring rules matching on that prefix | Use the error code and the `tablet=` / `backend=` information instead |

### Upgrading to 4.1.4

:::caution Nereids distribute planner is enabled

Starting from version 4.1.4, upgrading **from 3.x to 4.1.4** refreshes the global default of the session variable `enable_nereids_distribute_planner` to `true`. The 4.0 series has behaved this way since 4.0.8.

The refresh only happens when the cluster's `variable_version` is below `400`, so a cluster already running 4.0.x or 4.1.x keeps whatever value it has persisted for this variable.

If query plan distribution differs from before the upgrade, you can roll back with `SET GLOBAL enable_nereids_distribute_planner = false;` and report the affected queries.

:::

:::caution The string form of floating-point values changes

Starting from version 4.1.4, converting a FLOAT / DOUBLE value to a string produces **the shortest string that round-trips back to the same value**, instead of a fixed number of significant digits. The stored value does not change, but its text form may differ from 4.1.3 (for example, `246.9120025634766` becomes `246.91200256347656`, and `0.0000123456` becomes `1.23456e-05`).

This affects MySQL protocol query results, `CAST(... AS STRING)`, the display of complex types / JSON / VARIANT, `SELECT INTO OUTFILE`, EXPORT, and floating-point columns of external tables. If a downstream system compares the string form of floating-point values exactly, adjust it after the upgrade. See [Floating-Point Types](../../sql-manual/basic-element/sql-data-types/numeric/FLOATING-POINT).

:::

The following changes also need attention when upgrading to 4.1.4:

**Removed interfaces and syntax**

| Change | Affected scope | What to do |
| --- | --- | --- |
| The `iceberg_meta()` table function is removed | SQL that reads Iceberg metadata through this table function | Use the Iceberg system tables `<table>$<system_table_name>` instead. See [ICEBERG_META](../../sql-manual/sql-functions/table-valued-functions/iceberg-meta) |
| The FE `/api/<ns>/<db>/<tbl>/upload` endpoints are removed, together with the FE config `http_load_submitter_max_worker_threads` | Scripts that upload small files for loading through these endpoints | Use Stream Load, the S3 TVF, or the HDFS TVF. See [Upload Action](../open-api/fe-http/upload-action) |
| The `PLAN REPLAYER PLAY '<file>'` statement is removed | Debugging flows that replay a minidump | Only `PLAN REPLAYER DUMP` remains |
| The `set_session_variable` action of workload policies is removed | Workload policies using that action | Use `cancel_query` / `move_query_to_group` instead |
| The BE config `get_stack_trace_tool` is removed, and the fields of the BE thread stack HTTP output change | Scripts collecting BE thread stacks | Parse the new output fields |
| The BE config `s3_client_retry_slow_down` is removed in decoupled mode | Deployments relying on it to control S3 throttling retries | No configuration is needed: BE now always retries S3 429 / 503, and Recycler never retries |
| The `HdfsIO` timer and its seven counters are removed from the query profile | Automation parsing the profile | Use the other IO-related counters instead |

**Default value and behavior changes**

| Change | Affected scope | What to do |
| --- | --- | --- |
| The minimum auto bucket number is raised from 1 to 3 (FE config `autobucket_min_buckets`) | Tables created with `BUCKETS AUTO` | Only newly created partitions are affected. See [Data Bucketing](../../table-design/data-partitioning/data-bucketing) |
| The FE config `default_get_version_from_ms_timeout_second` default changes from 3 to 30 | Decoupled mode | Nothing to do; it reduces query failures caused by Meta Service jitter |
| The BE config `enable_cache_read_from_peer` default changes from `true` to `false`, and `cache_read_from_peer_expired_seconds` is removed | Deployments relying on peer cache reads across compute groups | Set `enable_cache_read_from_peer=true` explicitly in `be.conf` to keep the old behavior |
| The session variable `eager_aggregation_on_join` is removed; `eager_aggregation_on_broadcast_join` (default `true`) and `eager_agg_broadcast_row_count` (default 250000) are added | Sessions / scripts that set `eager_aggregation_on_join` | Remove the assignments to that variable |
| In the `jobs()` table function, the streaming job column `Lag` is renamed to `LagBytes` and its unit changes from seconds to bytes; a `LastSourceEventTimestamp` column is added | Scripts parsing the `jobs()` output, monitoring based on the `streaming_job_per_job_lag` metric | Use the `LagBytes` column and the `streaming_job_per_job_lag_bytes` metric. See [Continuous Load](../../data-operate/import/import-way/streaming-job/continuous-load-overview) |
| Arrow Flight SQL returns `DATETIME` / `DATETIMEV2` as an Arrow Timestamp **without a time zone** (`TIMESTAMPTZ` stays time zone aware) | Clients reading time columns through Arrow Flight SQL | Interpret the values without a time zone |
| An aggregate function that contains another aggregate function in any of its arguments now reports `aggregate function cannot contain aggregate parameters` | Existing SQL such as `group_concat(x ORDER BY sum(k))` | Rewrite the SQL to aggregate first and then reference the result |
| Modifying `default.replication_num` or `default.replication_allocation` now removes the conflicting legacy property | Old tables whose metadata still carries both properties | No action needed. `SHOW CREATE TABLE` and the effective replica allocation now agree. **During a rolling upgrade**, only alter these two properties once every FE has been upgraded, otherwise old and new FEs may apply different replica settings |
| Paimon `paimon.table-option.*` catalog properties are restricted to an allowlist of seven keys | Catalogs using other `paimon.table-option.*` keys | Remove the keys outside the allowlist. See [Paimon Catalog](../../lakehouse/catalogs/paimon-catalog) |
| Storage properties add the reserved key `doris.fs.cache.key` and no longer apply the implicit `fs.<schema>.impl.disable.cache=true` default | Catalogs / TVFs that use external storage | **Upgrade the BE nodes before the FE nodes** |
| In decoupled mode, `ADMIN SET FRONTEND CONFIG` is restricted to the `root` user | Scripts changing FE configs at runtime with a non-root account | Use the root account, or set the configs in `fe.conf` instead |
| The FE configs `s3_load_endpoint_white_list`, `jdbc_driver_url_white_list` and `force_sqlserver_jdbc_encrypt_false` can no longer be modified at runtime | Scripts changing these configs through `ADMIN SET FRONTEND CONFIG` | Set them in `fe.conf` and restart the FE |
| Sensitive Kafka properties of Routine Load, and the `IV` / `CIPHER` columns of the `information_schema` encryption keys, are masked as `******` in query results | Scripts reading credentials from these results | Read the original values from your configuration management instead |

**Deployment and configuration file changes**

| Change | Affected scope | What to do |
| --- | --- | --- |
| The JDK 17 `JAVA_OPTS` must change `--add-opens=java.base/java.nio=ALL-UNNAMED` to `--add-opens=java.base/java.nio=org.apache.arrow.memory.core,ALL-UNNAMED` | Deployments with a customized `JAVA_OPTS_FOR_JDK_17` in `fe.conf` / `be.conf` | Sync this option from the `fe.conf` / `be.conf` shipped in the new release package. Otherwise Arrow-based features such as Arrow Flight SQL may fail to start or run |
| The BE `_stream_load_forward` endpoint requires the configuration to be enabled and requests to be authenticated | Deployments relying on Group Commit BE forwarding in decoupled mode | Set `enable_group_commit_streamload_be_forward=true` in every `be.conf` and make sure the load account holds the global `LOAD` privilege. See [Group Commit](../../data-operate/import/load-best-practices/group-commit-manual) |

### Upgrading to 4.1.5

The following changes are relative to 4.1.4.1. Before upgrading, check V1 inverted index settings, external table type mappings, and files containing historical dates.

**Removed interfaces and syntax**

| Change | Affected scope | What to do |
| --- | --- | --- |
| Creating V1 inverted indexes is prohibited; existing V1 tables cannot have more inverted indexes added | `CREATE TABLE`, `CREATE INDEX`, and `ALTER TABLE ADD INDEX` | Use V2 or V3 for new tables. Existing tables remain readable. Recreate a table if you need new indexes; `ALTER TABLE` cannot convert its storage format |
| Custom functions no longer accept variadic `...` signatures | Java / Python UDFs, UDAFs, UDTFs, and ALIAS FUNCTION | Use a fixed number of parameters or a single `ARRAY` parameter to receive multiple values. See [CREATE FUNCTION](../../sql-manual/sql-statements/function/CREATE-FUNCTION.md) |
| The `native` file format is removed | File reads or exports using this format | Use a supported format such as Parquet or ORC. Convert old files with the previous Doris version before upgrading |

**Default value and behavior changes**

| Change | Affected scope | What to do |
| --- | --- | --- |
| Catalog binary types always map to `VARBINARY`; time zone aware timestamp types always map to `TIMESTAMPTZ` | Hive, Iceberg, Paimon, and related JDBC type mappings | `enable.mapping.varbinary` and `enable.mapping.timestamp_tz` remain compatibility markers; setting them to `false` cannot restore the old mappings. Master FE persists the markers as `true` for old catalogs. Check client field types, time zones, and explicit casts |
| S3 / HDFS / LOCAL TVFs always preserve timestamp time zone semantics | Reading Parquet UTC Timestamp or ORC `TIMESTAMP_INSTANT` through TVFs | In 4.1.5, `enable_mapping_timestamp_tz` is accepted for compatibility and ignored even when `false`; `enable_mapping_varbinary` remains configurable and defaults to `false`. The current dev branch ignores both legacy flags and always maps binary types to `VARBINARY` and time zone aware timestamps to `TIMESTAMPTZ`. See [S3 TVF](../../sql-manual/sql-functions/table-valued-functions/s3.md) and [HDFS TVF](../../sql-manual/sql-functions/table-valued-functions/hdfs.md). The [LOCAL TVF](../../sql-manual/sql-functions/table-valued-functions/local.md) is disabled in 4.2.0 |
| The BE configuration and session variable `enable_file_cache` default changes from `false` to `true` | Remote file reads in integrated mode; BEs in compute-storage decoupled mode already force it on | Check cache paths, disk capacity, existing explicit BE configuration, and persisted global variables. See [File Cache](../../compute-storage-decoupled/file-cache/file-cache.md) |
| FE `meta_service_rpc_rate_limit_enabled` is enabled by default, with a new dry-run mode also enabled by default | FE-to-Meta-Service RPCs in compute-storage decoupled mode | The default only evaluates and records rate limiting. Set `meta_service_rpc_rate_limit_dry_run=false` to enforce it. The two new BE dry-run switches must also be disabled before they cause actual waiting. See [FE Configuration](../config/fe-config.md#meta_service_rpc_rate_limit_dry_run) and [BE Configuration](../config/be-config.md#enable_ms_rpc_host_level_rate_limit_dry_run) |
| `cloud_version_syncer_interval_second` default changes from `20` to `60` seconds, `cloud_get_version_task_batch_size` from `2000` to `200`, and the new maximum attempt count is `3` | Compute-storage decoupled clusters using background version synchronization | Configure explicit values if you need the old frequency or batch size. The interval requires an FE restart |
| FE `streaming_cdc_fetch_splits_batch_size` default changes from `100` to `16`; BE `request_cdc_client_timeout_ms` from `60000` to `120000` | Streaming CDC ingestion | No migration is required. Check explicit configuration if you have tuned throughput or timeouts |
| The legacy LDAP authentication path rejects empty passwords by default | Logins relying on LDAP unauthenticated Bind | Use a valid password. The compatibility switch `ldap_allow_empty_pass` defaults to `false` and requires an FE restart. The LDAP authentication plugin always rejects empty passwords. See [LDAP](../auth/authentication/ldap.md#empty-password-login) |
| Missing data or delete files in committed Iceberg snapshots always cause an error | Iceberg queries with `ignore_not_found_file_in_external_table=true` | Restore the missing files or use a valid snapshot. This switch can no longer skip committed Iceberg files |
| Invalid Iceberg `schema.name-mapping.default` values now cause an error instead of allowing a tolerant read | Tables with invalid name mapping properties | Fix or remove the property through the writer, then refresh Doris metadata. See [Iceberg Catalog](../../lakehouse/catalogs/iceberg-catalog.mdx) |
| Dictionary, warm-up, constraint, and other commands add privilege checks; column-level GRANT / REVOKE checks the operator's own privileges | Related operations accounts and automation scripts | Grant the required privileges on target and related objects. See the corresponding command documentation |
| New AI Resources created by root can only be altered or dropped by root | AI Resources created with the root marker from 4.1.5 onward | Use root for these operations. Resources without the marker from before the upgrade are unaffected. See [AI Resources](../../sql-manual/sql-functions/ai-functions/overview.md) |

**Deployment and configuration file changes**

| Change | Affected scope | What to do |
| --- | --- | --- |
| An effective FE setting of `inverted_index_storage_format=V1` prevents startup | Clusters that configured V1 in `fe.conf` or `fe_custom.conf` | **Before upgrading**, change it to `V2` or `V3` and check whether `fe_custom.conf` overrides `fe.conf` |
| Parquet export `enable_int96_timestamps` now defaults to `false`, using INT64 timestamps with logical types | Outfile / Export consumers that depend on the old INT96 format | Confirm support for logical INT64 timestamps. If the old format is required, explicitly set `enable_int96_timestamps=true`. Only `true` and `false` are accepted |
| Files using the old Doris DATE encoding can have a year-zero date offset | ORC / Parquet files exported by Doris containing `0000-01-01` through `0000-02-28` | Verify the file origin and migrate as described below. Upgrading the reader alone cannot restore the original dates |
| In 4.1.5, bundled Thrift upgrades from 0.16.0 to 0.24.0 and Iceberg SDK from 1.10.1 to 1.11.0 (the current dev branch uses Iceberg SDK 1.12.0) | Deployments that build Doris or reuse third-party dependency artifacts | Prepare dependencies from the source of the version you are building. Avoid reusing an old Thrift generator or mixing JAR versions |

#### Command Privilege Checks

Version 4.1.5 adds privilege checks to the following paths. For operations scripts and delegated accounts, check privileges on both target objects and any objects modified through cascading operations:

| Operation | Required privileges |
| --- | --- |
| `ADD CONSTRAINT` / `DROP CONSTRAINT` | `ALTER` on the target table; adding a foreign key also requires `ALTER` on the referenced table; dropping a primary key and cascading to foreign keys also requires `ALTER` on every table modified by the cascade |
| `CREATE DICTIONARY` / `DROP DICTIONARY` | Creating requires `CREATE` on the dictionary and `SELECT` on its source table; dropping requires `DROP` on the dictionary |
| `WARM UP COMPUTE GROUP` | `USAGE` on the target group and any specified source group, plus `SELECT` on explicit tables; `ON TABLES` rules also require global `ADMIN` |
| Cancel warm-up, clean up the catalog recycle bin, drop a stage, and manage TDE root keys | Global `ADMIN` |
| `/rest/v1` endpoints requiring administrative privileges | Both Basic and Cookie authentication require global `ADMIN` or `NODE`. A successful `/login` authenticates the user but does not grant access to administrative endpoints |

Metadata queries also become more tolerant: `information_schema.view_dependency` skips views whose definitions cannot be parsed or reference invalid objects, instead of failing the entire query. If a view is missing from the result, check its definition and FE warning logs. A missing row does not mean that the view has no dependencies.

#### Year-Zero DATE File Migration

Version 4.1.5 corrects the conversion of DATE values to proleptic Gregorian epoch days in Arrow, Parquet, and ORC V2. The old Doris encoding wrote an epoch day one greater than expected for `0000-01-01` through `0000-02-28`. Dates on or after `0000-03-01` are unaffected, and `0000-02-29` remains outside the supported Doris DATE range.

Old values cannot be distinguished automatically from valid new encodings. Verify files by their writer. For files where **all DATE fields** are confirmed to use the old Doris encoding, use the [offline migration tool](https://github.com/apache/doris/tree/4.1.5-release/tools/legacy_date_migration) in this release's source:

```bash
python tools/legacy_date_migration/migrate_legacy_dates.py \
  --input legacy.parquet --output migrated.parquet --format parquet \
  --confirm-legacy-doris-date-encoding
```

For ORC files, change `--format` to `orc`. The tool requires Python 3.8+ and PyArrow with support for the selected format. It writes a new file and does not overwrite the original. Do not run it on files from other writers, files with mixed origins, or files already migrated. After migration, use `enable_file_scanner_v2=true` and validate boundary dates, row counts, and NULL values against a trusted source before switching consumers. For table formats such as Iceberg, do not replace data files in place. Recreate the table through the table format's writer or perform a supported transactional rewrite, so that partitions, statistics, and snapshot metadata are recomputed consistently.

### Upgrading to 4.1.6

These changes are relative to 4.1.5. Before upgrading, check local login scripts, jobs that access BE-local files, and CDC jobs. After upgrading, rerun full-text searches on the same data to check results and score thresholds.

#### Disabled interfaces and rejected syntax

| Change | Affected scope | What to do |
| --- | --- | --- |
| The `LOCAL` table-valued function is disabled | Reads and writes through `LOCAL`, local storage access through `FILE`, and local wildcard expansion in `PARQUET_META` | Move files to object storage or HDFS and follow the [LOCAL migration guide](../../sql-manual/sql-functions/table-valued-functions/local.md). Use Stream Load to load files from the client. |
| Internal OLAP tables reject `PARTITION (column=value)` | `INSERT INTO` and `INSERT OVERWRITE` | Name existing partitions and supply partition column values in the input. For overwrite operations, [PARTITION (*)](../../sql-manual/sql-statements/data-modification/DML/INSERT-OVERWRITE.md#overwrite-auto-detect-partition) can detect the target partitions automatically. |
| `GROUP_CONCAT` requires a constant separator | Aggregates that use a column as the separator | Pass a constant as the second argument. See [GROUP_CONCAT](../../sql-manual/sql-functions/aggregate-functions/group-concat.md). |

#### Default and behavior changes

| Change | Affected scope | What to do |
| --- | --- | --- |
| The FE enforces the incoming MySQL logical packet size limit | Large batches and long SQL statements. The default `max_allowed_packet` is 16 MiB. | After error 1153, reconnect and reduce the batch size or use [Stream Load](../../data-operate/import/import-way/stream-load-manual.md). |
| CDC jobs that create tables automatically and use the default `schema_change_behavior=evolve` pause on unsupported schema changes | 4.1.5 skipped these changes. In 4.1.6 the job reports `[SCHEMA_CHANGE_UNSUPPORTED]` and does not resume automatically. | Compare the source and target schemas, resolve the mismatch, and resume the job as described in [Continuous Load](../../data-operate/import/import-way/streaming-job/continuous-load-overview.md). The default snapshot parallelism also changes from 1 to automatic selection. |
| Ordinary `SEARCH` terms treat NULLs and missing paths as nonmatches | Negated search conditions may return more rows. | Add `IS NOT NULL` to exclude NULLs. Check negated predicates against the [SEARCH examples](../../table-design/index/inverted-index/search-function.md#null-and-three-valued-logic). |
| BM25 statistics and some scoring rules change | Parallel scans share statistics within a tablet. On Merge-on-Write tables, only visible rows count. Each matching regular expression or wildcard clause contributes a constant score of 1. | Recheck [score()](../../table-design/index/inverted-index/scoring.md) rankings and thresholds. An explicit `norms` setting on a VARIANT path now takes precedence over the BE default. |
| Stricter JSON and regular expression validation | Incomplete JSON tokens, malformed numbers, and invalid regular expressions read from columns | Clean the source data first. Invalid JSON raises an error in strict cast mode and returns SQL NULL otherwise. Invalid patterns in columns cause [extraction or replacement](../../sql-manual/sql-functions/scalar-functions/string-functions/regexp-extract.md) to fail. |
| `spill_aggregation_sink_mem_limit_bytes` changes from 64 GiB to 64 MiB | Aggregations that have already started spilling. The FE also clamps out-of-range values to the supported range. | Use `SHOW VARIABLES LIKE 'spill_%';` to check the [spill settings](../../sql-manual/basic-element/session-variables.md#spill-settings) and review how often queries write to disk. |

#### Deployment and configuration checks

| Change | Affected scope | What to do |
| --- | --- | --- |
| [skip_localhost_auth_check](../config/fe-config.md#skip_localhost_auth_check) defaults to `false` | Scripts that connect to an FE from `127.0.0.1` as `root` or `admin` | Check each FE for explicit overrides and test logins with the account credentials. An explicit value of `true` continues to bypass the password check. |
| New checks for CDC driver downloads and MySQL JDBC URLs | CDC jobs with an HTTP or HTTPS `driver_url` and new or modified [MySQL JDBC catalogs](../../lakehouse/catalogs/jdbc-mysql-catalog.md) | Preinstall the driver or have a user with global `ADMIN_PRIV` configure the remote driver. Check the `LOCAL INFILE` options in the JDBC URL. |
| Compute-storage decoupled deployments use modulo placement for Colocate buckets by default | Clusters that relied on consistent hashing | To keep the old policy, set [enable_cloud_colocate_consistent_hash](../config/fe-config.md#enable_cloud_colocate_consistent_hash) to `true` in `fe.conf` on every FE and restart the FEs. |
| Table restores preserve secondary index IDs | Clusters configured with `restore_reset_index_id=true` | 4.1.6 no longer resets index IDs. You can remove the setting. |
| The maximum BE execution version increases from 13 to 17 | Rolling upgrades, version changes, and `MAP_AGG` queries with IP keys | Keep [be_exec_version](../config/fe-config.md#be_exec_version) within the range supported by all BEs. Verify that it has reached 17 before using IP keys. |

If you [bind an account to an authentication integration](../../sql-manual/sql-statements/account-management/ALTER-USER.md) after upgrading, use [SHOW CREATE USER](../../sql-manual/sql-statements/account-management/SHOW-CREATE-USER.md) to record the binding before rolling back the FEs. Back up the integration settings and verify that an administrator can log in to the older version.

### Upgrading to 4.2.0

These changes are relative to 4.1.5. When switching branches, [check existing fixes](#cross-branch-fixes) first. In 4.2.0, [`skip_localhost_auth_check`](../config/fe-config.md#skip_localhost_auth_check) defaults to `true` and [dropping inverted index files by partition](../../sql-manual/sql-statements/table-and-view/index/DROP-INDEX.md) is unsupported. Flight SQL clients should also check [`GetCatalogs` visibility and ordering](../../connection-integration/arrow-flight-sql.md#authentication-and-metadata-visibility).

**Before upgrading**, review Iceberg overwrite jobs, workflows that use BE-local files, and S3 endpoints without a scheme. **During the rolling upgrade**, wait until all participating nodes support the new formats before using SNII, UUID, or TIMESTAMP_NS.

This section describes an upgrade to 4.2.0. The development version differs in the following ways.

- `min_scanners_concurrency` defaults to `1` in the development version and `4` in 4.2.0. For CDC jobs with automatic table creation, snapshot parallelism defaults to one quarter of the BE CPU cores in the development version and half in 4.2.0. Both round down, with a minimum of 1 and a default cap of 16.
- The current development version sets `max_be_exec_version` to `21`. The execution version ceiling and Hive Catalog Shade version in the table below describe the 4.2.0 distribution.
- The development version no longer uses the FE settings `enable_variant_v2` and `enable_variant_escape_dots_in_keys`. To preserve dots in keys in a new internal table, set `variant_escape_dots_in_keys=true` explicitly.

#### Removed or disabled interfaces and syntax

| Change | Affected scope | What to do |
| --- | --- | --- |
| `LOCAL()` reads and writes fail with `LOCAL TVF is disabled.` | Direct BE-local access, local files through `FILE()`, expansion of local `file_path` wildcards in `PARQUET_META()`, and local Lance datasets | Use Stream Load to ingest local files. Move file analysis and exports to remote storage. See [Migrating from LOCAL](../../sql-manual/sql-functions/table-valued-functions/local.md). |
| Doris ignores `USE_CBO_RULE` and `NO_USE_CBO_RULE` | Queries that rely on hints to control cost-based rewrites | Remove the hints and compare plans with `EXPLAIN`. See [Migration and previous usage](../../query-acceleration/tuning/tuning-plan/controlling-hints-with-cbo-rule.md). |
| Two `enable_common_expr_pushdown` variables and eight `default_variant_*` variables were removed | Connection initialization, tuning, and table creation scripts | Remove the obsolete settings. `enable_pushdown_string_minmax` remains an alias. See [Removed variables](../../sql-manual/basic-element/session-variables.md#removed-variables). |
| A `$` suffix cannot immediately follow a closing backtick in a table reference | Metadata table names and aliases that start with `$` | Quote the entire name, as in `` SELECT * FROM `orders$files` ``. For an alias, use `AS` or separate it with whitespace. |
| `IN` lists reject ARRAY and STRUCT values, and MAP keys cannot be complex types | SQL that uses multiple fields as a single value | Compare scalar fields individually and move composite data to the value side of a map. See [IN](../../sql-manual/basic-element/operators/conditional-operators/in-operators.md) and [MAP](../../sql-manual/basic-element/sql-data-types/semi-structured/MAP.md). |

#### Default and behavior changes

| Change | Affected scope | What to do |
| --- | --- | --- |
| **Omitting `PARTITION` on an Iceberg partitioned table overwrites the entire table by default. Empty input clears the table.** | `INSERT OVERWRITE` jobs that supply only some partitions | To preserve dynamic partition replacement, run `SET iceberg_partition_overwrite_mode = 'dynamic';` in the writing session. See [Overwrite scope and empty inputs](../../lakehouse/catalogs/iceberg-catalog.mdx#insert-overwrite). |
| File TVFs preserve raw binary types. `enable_mapping_varbinary=false` no longer restores STRING | Queries that infer Parquet or ORC schemas through S3 or HDFS | Check `DESC FUNCTION` and update string expressions and destination columns. See [VARBINARY](../../sql-manual/basic-element/sql-data-types/binary-type/VARBINARY.md). |
| Iceberg `uuid` maps to native UUID. Time zone-naive nanosecond timestamps retain nine fractional digits | Clients and queries that read [Iceberg](../../lakehouse/catalogs/iceberg-catalog/doris-type-mapping.md) or [Paimon](../../lakehouse/catalogs/paimon-catalog/doris-type-mapping.md) | Review clients that expect `VARBINARY(16)` or microseconds. Cast UUID explicitly for text output and check rounding when reducing precision. |
| `PARSE_TO_VARIANT` fails on malformed JSON. Its TRY counterpart returns SQL NULL | Jobs that expect invalid JSON to be preserved as strings | Screen inputs with [TRY_PARSE_TO_VARIANT](../../sql-manual/sql-functions/scalar-functions/variant-functions/try-parse-to-variant.md). Remove `variant_throw_exeception_on_invalid_json` and `variant_enable_duplicate_json_path_check` from the BE configuration. |
| Doris checks the byte length of `CHAR` and `VARCHAR` defaults and schema change results | Multibyte defaults and existing values that exceed the new width after conversion | Check byte lengths with `LENGTH` before changing the schema. Widen the column or clean the data first. |
| Stricter `ARRAY_SORT` comparator and `NTILE` bucket checks. Consistent time zone offset parsing | Subtraction-based comparators and unusual offsets in timestamps | Return only the integers -1, 0, or 1 from the [comparator](../../sql-manual/sql-functions/scalar-functions/array-functions/array-sort.md). [NTILE](../../sql-manual/sql-functions/window-functions/ntile.md) rejects LARGEINT bucket counts. Check the [offset rules](./time-zone.md#time-zone-value-formats) for the input type. |
| `max_allowed_packet` limits inbound MySQL logical packets to 16 MiB by default | Large INSERT batches and long parameters in prepared statements | Reconnect after error 1153 and reduce the batch size. Check the [MySQL client](../../connection-integration/mysql-proto.mdx) handshake and long parameter settings. |
| More restrictive account and dictionary visibility. Data source properties are masked in display output | Scripts that inspect [mysql.user](../system-tables/mysql/user.md), remote FE connections, dictionaries, and catalogs | Grant the required privileges. Refreshing a [dictionary](../../query-acceleration/dictionary.md) requires LOAD on the target and SELECT on the source columns. Do not reuse masked values from [SHOW CREATE CATALOG](../../sql-manual/sql-statements/catalog/SHOW-CREATE-CATALOG.md) to recreate connections. |
| CDC jobs with automatic table creation default to half the executing BE's CPU cores for snapshots, rounded down, with a minimum of 1 and a default cap of 16. Unsupported schema changes pause the job | MySQL, PostgreSQL, and OceanBase streaming ingestion | Check source connection capacity. Set `snapshot_parallelism=1` for serial execution. For `SCHEMA_CHANGE_UNSUPPORTED`, follow the [streaming ingestion guide](../../data-operate/import/import-way/streaming-job/continuous-load-overview.md) before resuming. |
| Default scanner concurrency, scan range batch thresholds, and the aggregation spill threshold changed | External scans, memory-sensitive queries, and explicitly tuned sessions | Review [session variables](../../sql-manual/basic-element/session-variables.md#what-changed-in-420) and compare query profiles. Parallel BM25 scans now share statistics within each tablet, so review [score thresholds](../../table-design/index/inverted-index/scoring.md). |

#### Deployment and configuration changes

| Change | Affected scope | What to do |
| --- | --- | --- |
| S3 endpoints without a scheme default to HTTPS | FEs, BEs, Meta Service, and HTTP-only object storage | Review `s3_client_http_scheme` in `fe.conf`, `be.conf`, and `doris_cloud.conf`. Specify the [endpoint scheme](../../lakehouse/storages/s3.md) and verify certificate trust and connectivity. |
| The maximum BE execution version is 14 | Rolling upgrades and clusters that pin `be_exec_version` | Check the [execution versions supported by old and new BEs](../config/fe-config.md#be_exec_version) before upgrading. 4.2.0 does not support [MAP_AGG](../../sql-manual/sql-functions/aggregate-functions/map-agg.md) with IP keys. Verify that the execution version reaches 14 before using [TIMESTAMP_NS](../../sql-manual/basic-element/sql-data-types/date-time/TIMESTAMP-NS.md). |
| Paimon dependency upgraded to 2.1.0 and Hive Catalog Shade to 4.1.0 | Deployments with manually replaced connector JARs | Use dependencies that match the distribution and check custom classpaths. Review [restricted parameters](../../lakehouse/catalogs/jdbc-mysql-catalog.md) in MySQL JDBC URLs. |
| Additional privilege checks for remote CDC drivers and explicit Group Commit loads | Accounts using HTTP or HTTPS driver URLs or batch loading | Use preinstalled drivers for non-admin accounts. Check that [Stream Load](../../data-operate/import/import-way/stream-load-manual.md) accounts have LOAD on the target table. |
| In compute-storage decoupled mode, colocate consistent hashing defaults to off and load commits notify BEs by default | Custom bucket placement and Merge-on-Write ingestion | Review [FE](../config/fe-config.md#enable_cloud_colocate_consistent_hash) and [BE](../config/be-config.md#enable_cloud_make_rs_visible_on_be) settings. `cloud_mow_sync_rowsets_when_load_txn_begin` defaults to off. |
| File Cache no longer dumps the LRU tail by default. Merge-on-Write tables no longer promote rowsets based solely on version span by default | Clusters that depend on cache order after restarts or previous compaction policies | Review `file_cache_background_lru_dump_tail_record_num` and `compaction_promotion_version_count`. Monitor cache hit rates and [compaction](../trouble-shooting/compaction.md) load. |
| The new VARIANT key encoding requires support on all nodes | Internal tables with [variant_escape_dots_in_keys](../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#keep-dotted-keys-distinct) | Leave the setting off during the rolling upgrade. Upgrade every FE and BE and, in compute-storage decoupled mode, the Meta Service. Enable `enable_variant_v2` before `enable_variant_escape_dots_in_keys`. Downgrades are unsupported after creating tables with the new encoding. |
| GCS defaults to ADC when no keys or other credentials are specified | GCS access without explicit credentials | Make sure the nodes can obtain Application Default Credentials. Specify `gs.credential_provider_type=ANONYMOUS` for public objects. Storage vaults do not support anonymous access. See [GCP IAM](../../lakehouse/storages/gcs.md#gcp-iam). |
