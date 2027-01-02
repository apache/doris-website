---
{
    "title": "Spill Query Intermediate Results to Disk",
    "sidebar_label": "Spill Intermediate Results to Disk",
    "language": "en",
    "description": "Configure and monitor Apache Doris query spilling to local disk or, since 4.2.1, to object storage in compute-storage decoupled mode.",
    "keywords": ["spill", "spill disk", "remote spill", "large query out of memory", "OOM", "memory management", "workload group", "query stability"]
}
---

<!-- Knowledge type: concept introduction + procedure -->

## Why spilling is needed

The Doris compute layer is based on an MPP architecture. All compute tasks run in BE memory, and data exchange between nodes also relies on memory, so memory management directly affects query stability. As more users migrate **ETL data processing, multi-table materialized view processing, and complex ad-hoc queries** to Doris, a single node often cannot hold all intermediate state in memory.

**Spilling** frees memory by writing intermediate results, such as aggregation state and sorted runs, to temporary files. By default, the BE writes these files to local disk. Since 4.2.1, clusters in compute-storage decoupled mode can also [spill to remote object storage](#remote-spill). Spilling has three benefits:

| Benefit | Description |
|------|------|
| Scalability | Handles datasets that exceed a single node's memory limit |
| Stability | Reduces query errors or process crashes caused by out-of-memory conditions |
| Flexibility | Runs more complex queries without adding hardware |

Operators that currently support spilling: Hash Join, Aggregation, Sort, and CTE.

:::caution Note
Spilling adds I/O and can increase query latency significantly. Adjust `query_timeout` accordingly. Use a dedicated disk or SSD for local spill. If local space is limited, consider remote spill and account for network latency, bandwidth, and object storage costs.

**Query spilling is disabled by default.**
:::

## How spilling is triggered

Doris uses a **reserve memory** mechanism to control when spilling happens. The flow is as follows:

1. During execution, Doris estimates the memory required to process each Block and requests it from the unified memory manager.
2. The global memory allocator checks whether this request exceeds the memory limit of the Query, Workload Group, or process.
3. When the limit is exceeded, the request fails. Doris suspends the current Query and triggers spilling on its largest operator.
4. After spilling completes, the Query continues to execute.

## Memory management hierarchy

Doris memory management has three levels: **process level -> Workload Group level -> Query level**. Spilling behavior is constrained by all three.

### Process-level memory (BE)

The `mem_limit` parameter in `be.conf` controls the upper memory limit of the entire BE process. When memory usage exceeds this threshold, Doris cancels the Query that is currently requesting memory, and an asynchronous background task kills some Queries or releases caches.

**Two common problem scenarios:**

- **Mixed deployment**: When BE shares a host with FE, Kafka, HDFS, or other processes, the actual available memory may be far smaller than `mem_limit`. The memory release mechanism then fails, and the OS OOM Killer is triggered.
- **Containerized deployment**: In K8s or Cgroup environments, Doris automatically detects the container's memory configuration, so no manual adjustment is needed.

### Workload Group memory

<!-- Knowledge type: parameter reference -->

| Parameter | Description |
|------|------|
| `max_memory_percent` | The maximum percentage of process memory this Workload Group can use. Exceeding it triggers spilling or kills queries. |
| `min_memory_percent` | The minimum percentage of memory guaranteed to this Workload Group. When memory is tight, the system allocates by this value to ensure other groups have enough memory. |
| `memory_low_watermark` | Low memory watermark, 75% of the group memory cap by default. Queries enter low-memory mode above it. |
| `memory_high_watermark` | High memory watermark, 85% of the group memory cap by default, used for memory-pressure control and slot memory budgets. |

Constraints: the sum of `min_memory_percent` across Workload Groups in the same compute group (resource group in non-cloud mode) must not exceed 100%, and a single group's `min_memory_percent` must not be greater than its `max_memory_percent`.

### Query-level memory

#### Static memory allocation

`exec_mem_limit` is set before a Query runs through a session variable and cannot be modified dynamically during execution.

:::warning Upgrade note
The default value of `exec_mem_limit` was 2 GB before **version 3.1**, and was changed to 100 GB in version 3.1 and later, where it actually takes effect on the BE side. Before upgrading to version 3.1 or later, explicitly set this parameter to `100g` to prevent existing queries from being canceled due to exceeding the limit or from triggering unexpected spilling.
:::

#### Slot-based dynamic memory allocation

Under static allocation, users often cannot accurately estimate the memory a single Query needs and tend to set it too high (such as half of the process memory), which breaks fine-grained control. The Workload Group slot mechanism solves this problem.

**How it works:**

- The Workload Group memory limit (called `group_memory_limit` below) is `max_memory_percent / 100 x BE process memory limit`. The BE process memory limit is determined by `mem_limit` in `be.conf`; `group_memory_limit` is a calculated value used in this explanation, not a Workload Group property. Slot allocation uses the high-watermark memory budget `slot_memory_budget = group_memory_limit x memory_high_watermark / 100`. With a positive `max_concurrency`, each slot under the fixed policy has a budget of `slot_memory_budget / max_concurrency`.
- By default, each Query takes 1 slot. To use more memory, modify the session variable `query_slot_count`.
- When a Query takes more slots, the number of Queries the Workload Group can run concurrently decreases automatically, and new Queries enter the queue.

**Possible values of `slot_memory_policy`:**

| Value | Description |
|----|------|
| `none` | Default. Does not divide query memory by slots; `exec_mem_limit` and the group memory cap still apply. |
| `fixed` | Slot memory budget per Query = `slot_memory_budget x query_slot_count / max_concurrency`. Fixed allocation by concurrency. |
| `dynamic` | Under memory pressure, each Query receives a budget proportional to `slot_memory_budget x query_slot_count / sum(running query slots)` (ignoring byte rounding). Below the low watermark and without forced tightening, queries may use the larger shared budget. |

The slot-derived memory budget is also capped by `exec_mem_limit`; a slot policy cannot raise that query limit. Exceeding the effective budget can trigger spilling when enabled and supported, or query cancellation. Set an appropriate positive `max_concurrency` when configuring `slot_memory_policy`.

## Enable query spilling

<!-- Knowledge type: procedure -->

### Step 1: Configure BE spill paths

Choose the spill destination in `be.conf` on each BE and restart the BEs after editing the file. Selecting a destination does not enable spilling. Complete Step 2 as well.

#### Local disk (default)

```properties
spill_storage_root_path=/mnt/disk1/spilltest/doris/be/storage;/mnt/disk2/doris-spill;/mnt/disk3/doris-spill
spill_storage_limit=100%
```

| Parameter | Description |
|------|------|
| `spill_storage_root_path` | Storage path for spill files. Defaults to the same value as `storage_root_path`. A dedicated disk path is recommended. |
| `spill_storage_limit` | Spill space per local path. Accepts an absolute size (such as `100G`) or a percentage (default `20%`). Does not limit object storage usage. |

#### Remote spill (since 4.2.1) {#remote-spill}

Remote spill requires compute-storage decoupled mode (Cloud mode) and object storage. HDFS is not supported. Setting `spill_storage_type=remote` in integrated mode prevents the BE from starting.

1. Make sure every BE can read, write, list, and delete spill objects in the target bucket. On instances with [Storage Vaults](../../compute-storage-decoupled/managing-storage-vault.md), run `SHOW STORAGE VAULTS;`. Choose an object storage vault on which you have `USAGE` and note its numeric ID in the second column.
2. Set bucket lifecycle rules on `<vault prefix>/spill/` to expire old objects and abort incomplete multipart uploads. Allow more time than your longest query runs so that the rules do not delete active files. A restarted BE does not clean up remote objects left by a crash.
3. Add the following to each BE's `be.conf` and restart the BEs. Replace `123` with the vault ID, not its name. For automatic selection, omit the `spill_remote_storage_vault_id` line. This example sets a remote spill limit of 100 GiB per BE:

```properties
spill_storage_type=remote
spill_remote_storage_vault_id=123
spill_storage_limit_bytes=107374182400
```

**Vault selection**: If you omit the ID, the BE selects the object storage vault with the largest numeric ID for new files, regardless of the default vault setting. On instances without Storage Vaults, omit the ID to use the instance's latest object storage. Existing files are read and deleted at their original location.

**Failure handling**: If the target is unavailable or the spill limit is reached, the query can fail. The BE does not fall back to local disk. External writers that require local file paths still use local directories.

**Optional limits and tuning**:

| BE setting | Default | Effect |
|---|---|---|
| [`spill_storage_limit_bytes`](../config/be-config.md#spill_storage_limit_bytes) | `0` | No additional byte limit by default. A positive value caps each local path and the remote store separately. The local `spill_storage_limit` still applies. |
| [`spill_remote_max_inflight_upload_bytes`](../config/be-config.md#spill_remote_max_inflight_upload_bytes) | 256 MiB | Spill writers wait when the shared upload queue reaches this threshold. It is not a hard memory limit. |
| [`spill_remote_read_coalesce_bytes`](../config/be-config.md#spill_remote_read_coalesce_bytes) | 8 MiB | Combine adjacent blocks to reduce read requests. Set to `0` to disable coalescing. |

After the restart, an administrator can run `SHOW BACKEND CONFIG LIKE 'spill_storage_type';` and check that `Value` is `remote` on each BE. To switch back to local spill, set `spill_storage_type=local` and restart the BEs.

### Step 2: Configure FE session variables

```sql
SET enable_spill = true;
SET exec_mem_limit = '10g';
SET query_timeout = 3600;
```

| Variable | Description |
|------|------|
| `enable_spill` | Whether to enable spilling. Default is `false`. When enabled, spilling is triggered automatically when memory is tight. |
| `exec_mem_limit` | Maximum memory available to a single Query. |
| `query_timeout` | Spilling increases query latency, so increase the timeout accordingly (in seconds). |

Run this query in the same test session. It needs no tables. The `SET_VAR` hint requests forced spilling for this statement only. Do not use it in production queries.

```sql
SET enable_profile = true;
SELECT /*+ SET_VAR(enable_force_spill=true, spill_min_revocable_mem=1048576) */
       number % 1000000 AS k, COUNT(*) AS n
FROM numbers("number" = "2000000")
GROUP BY k
ORDER BY k
LIMIT 3;
```

```text
k  n
0  2
1  2
2  2
```

The result rows alone do not prove that spilling occurred. Check the [query profile](../../query-acceleration/query-profile.md) for `Spilled: true`. For remote spill, `SpillRemoteUploadBytes` is positive after a successful upload.

### Step 3: Configure Workload Group (optional)

Adjust `max_memory_percent` to prevent a single Workload Group from exhausting process memory:

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('max_memory_percent'='90%');
```

Enable slot-based dynamic memory allocation so that large queries spill first:

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('slot_memory_policy'='dynamic');
```

### Memory threshold after aggregation starts spilling

Versions 4.1.6 and 4.2.0 lowered the default [spill_aggregation_sink_mem_limit_bytes](../../sql-manual/basic-element/session-variables.md#spill_aggregation_sink_mem_limit_bytes) from 64 GiB to 64 MiB. This threshold applies only after aggregation has started spilling. If the number of writes changes after an upgrade, check whether the session still uses the old setting. Doris caps values above 4 GiB at 4 GiB.

Since 4.1.6 and 4.2.0, the FE also clamps out-of-range spill partition counts, recursion depth, buffer size, and sort merge budget to the nearest limit. The development version rejects new negative inputs and clamps only nonnegative values. After tuning these settings, run `SHOW VARIABLES LIKE 'spill_%';` to check the effective session values. See [Spill settings](../../sql-manual/basic-element/session-variables.md#spill-settings) for defaults and ranges.

## Monitor spilling status

<!-- Knowledge type: monitoring and operations -->

### Remote spill traffic and storage usage {#remote-spill-monitoring}

Since 4.2.1, you can distinguish cumulative query I/O from current object storage usage:

```sql
SHOW PROC "/current_queries";
SHOW DATA PROPERTIES ("entire_warehouse" = "true");
```

- **Cumulative I/O per query**: While the query runs, use another session with `ADMIN_PRIV` or `NODE_PRIV` on the FE running the query. Find its `QueryId` in the [running query statistics](./query-progress-monitor.md) and check `SpillWriteBytesToRemoteStorage` and `SpillReadBytesFromRemoteStorage`. The spill columns in `backend_active_tasks` cover local disk only.
- **Current usage**: In the `__remote_spill__` row of [SHOW DATA](../../sql-manual/sql-statements/table-and-view/data-and-status-management/SHOW-DATA.md), `DataSize` sums the remote spill object bytes last reported by live BEs. It is neither cumulative bytes written nor a measure of provider billing.

Since 4.2.1, a background task deletes both local and remote spill files and retries failed deletions. Closing a writer can still wait for pending uploads. After a query finishes, usage may not drop until deletion succeeds and the BEs report again.

### Audit log

The FE audit log records local and remote spill I/O separately for each query. Statistics may be incomplete if the FE times out waiting for final BE reports. Example for remote spill:

```text
SpillWriteBytesToLocalStorage=0|SpillReadBytesFromLocalStorage=0|SpillWriteBytesToRemoteStorage=503412182|SpillReadBytesFromRemoteStorage=503412182
```

| Field | Description |
|------|------|
| `SpillWriteBytesToLocalStorage` | Total data written to disk during spilling (bytes). |
| `SpillReadBytesFromLocalStorage` | Total data read from disk during spilling (bytes). |
| `SpillWriteBytesToRemoteStorage` | Cumulative bytes written to remote spill files by the query (since 4.2.1). |
| `SpillReadBytesFromRemoteStorage` | Cumulative bytes read from remote spill files by the query (since 4.2.1). |

If audit log ingestion is enabled, see [audit_log](../system-tables/internal_schema/audit_log.md) for the corresponding columns.

### Query Profile

After a query triggers spilling, counters prefixed with `Spill` appear in the Profile. Using HashJoin Build HashTable as an example:

```text
PARTITIONED_HASH_JOIN_SINK_OPERATOR  (id=4  ,  nereids_id=179):(ExecTime:  6sec351ms)
      -  Spilled:  true
      -  CloseTime:  528ns
      -  ExecTime:  6sec351ms
      -  InitTime:  5.751us
      -  InputRows:  6.001215M  (6001215)
      -  MemoryUsage:  0.00  
      -  MemoryUsagePeak:  554.42  MB
      -  MemoryUsageReserved:  1024.00  KB
      -  OpenTime:  2.267ms
      -  PendingFinishDependency:  0ns
      -  SpillBuildTime:  2sec437ms
      -  SpillInMemRow:  0
      -  SpillMaxRowsOfPartition:  68.569K  (68569)
      -  SpillMinRowsOfPartition:  67.455K  (67455)
      -  SpillPartitionShuffleTime:  836.302ms
      -  SpillPartitionTime:  131.839ms
      -  SpillTotalTime:  5sec563ms
      -  SpillWriteBlockBytes:  714.13  MB
      -  SpillWriteBlockCount:  1.344K  (1344)
      -  SpillWriteFileBytes:  244.40  MB
      -  SpillWriteFileTime:  350.754ms
      -  SpillWriteFileTotalCount:  32
      -  SpillWriteRows:  6.001215M  (6001215)
      -  SpillWriteSerializeBlockTime:  4sec378ms
      -  SpillWriteTaskCount:  417
      -  SpillWriteTaskWaitInQueueCount:  0
      -  SpillWriteTaskWaitInQueueTime:  8.731ms
      -  SpillWriteTime:  5sec549ms
```

`Spilled: true` indicates that the operator has spilled. For remote spill, also check these operator counters:

| Counter | Description |
|---|---|
| `SpillRemoteUploadBytes` | Total bytes in successfully closed remote spill part files. Query statistics can count writes before the upload completes, so the two values may differ if an upload fails. |
| `SpillRemoteUploadTime` | Time spent appending data and closing remote files. |
| `SpillRemoteUploadWaitTime` | Time spent waiting for space in the shared upload queue. |
| `SpillRemoteReadRequests` | Successful logical reads, excluding retries inside the storage client. |

### System table `backend_active_tasks`

Use these columns in `information_schema.backend_active_tasks` to check local spill I/O per BE for running queries:

| Column | Description |
|------|------|
| `SPILL_WRITE_BYTES_TO_LOCAL_STORAGE` | Spill data already written to disk by the current query (bytes). |
| `SPILL_READ_BYTES_FROM_LOCAL_STORAGE` | Spill data already read from disk by the current query (bytes). |

```sql
SELECT * FROM information_schema.backend_active_tasks;
```

Sample output:

```text
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| BE_ID | FE_HOST    | WORKLOAD_GROUP_ID | QUERY_ID                          | TASK_TIME_MS | TASK_CPU_TIME_MS | SCAN_ROWS | SCAN_BYTES | BE_PEAK_MEMORY_BYTES | CURRENT_USED_MEMORY_BYTES | SHUFFLE_SEND_BYTES | SHUFFLE_SEND_ROWS | QUERY_TYPE | SPILL_WRITE_BYTES_TO_LOCAL_STORAGE | SPILL_READ_BYTES_FROM_LOCAL_STORAGE |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| 10009 | 10.16.10.8 |                 1 | 6f08c74afbd44fff-9af951270933842d |        13612 |            11025 |  12002430 | 1960955904 |            733243057 |                  70113260 |                  0 |                 0 | SELECT     |                          508110119 |                            26383070 |
| 10009 | 10.16.10.8 |                 1 | 871d643b87bf447b-865eb799403bec96 |            0 |                0 |         0 |          0 |                    0 |                         0 |                  0 |                 0 | SELECT     |                                  0 |                                   0 |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
```

## Performance reference (TPC-DS 10TB)

<!-- Knowledge type: test data -->

The following data comes from a single-concurrency test on Alibaba Cloud servers, which verifies that spilling allows all 99 TPC-DS queries to finish in an extreme scenario where the ratio of memory to data is about **1:52**.

**Test environment:**

- 1 FE: 16 vCPU cores, 32 GiB memory (ecs.c6.4xlarge)
- 3 BE: 16 vCPU cores, 64 GiB memory (ecs.g6.4xlarge)
- Test data: TPC-DS 10TB, mounted through an Alibaba Cloud DLF Catalog

**Total time: 28,102.386 seconds**

| Query | Time (ms) | Query | Time (ms) | Query | Time (ms) |
|-------|---------|-------|---------|-------|---------|
| query1 | 29092 | query34 | 84055 | query67 | 3939554 |
| query2 | 130003 | query35 | 69885 | query68 | 183648 |
| query3 | 96119 | query36 | 148662 | query69 | 11031 |
| query4 | 1199097 | query37 | 21598 | query70 | 137901 |
| query5 | 212719 | query38 | 164746 | query71 | 166454 |
| query6 | 62259 | query39 | 5874 | query72 | 2859001 |
| query7 | 209154 | query40 | 51602 | query73 | 92015 |
| query8 | 62433 | query41 | 563 | query74 | 336694 |
| query9 | 579371 | query42 | 93005 | query75 | 838989 |
| query10 | 54260 | query43 | 67769 | query76 | 174235 |
| query11 | 560169 | query44 | 79527 | query77 | 174525 |
| query12 | 26084 | query45 | 26575 | query78 | 1956786 |
| query13 | 228756 | query46 | 134991 | query79 | 162259 |
| query14 | 1137097 | query47 | 161873 | query80 | 602088 |
| query15 | 27509 | query48 | 153657 | query81 | 16184 |
| query16 | 84806 | query49 | 259387 | query82 | 56292 |
| query17 | 288164 | query50 | 141421 | query83 | 26211 |
| query18 | 94770 | query51 | 158056 | query84 | 11906 |
| query19 | 124955 | query52 | 91392 | query85 | 57739 |
| query20 | 30970 | query53 | 89497 | query86 | 34350 |
| query21 | 4333 | query54 | 124118 | query87 | 173631 |
| query22 | 9890 | query55 | 82584 | query88 | 449003 |
| query23 | 1757755 | query56 | 152110 | query89 | 113799 |
| query24 | 399553 | query57 | 83417 | query90 | 30825 |
| query25 | 291474 | query58 | 259580 | query91 | 12239 |
| query26 | 79832 | query59 | 177125 | query92 | 26695 |
| query27 | 175894 | query60 | 161729 | query93 | 275828 |
| query28 | 647497 | query61 | 258058 | query94 | 56464 |
| query29 | 1299597 | query62 | 39619 | query95 | 64932 |
| query30 | 11434 | query63 | 91258 | query96 | 48102 |
| query31 | 106665 | query64 | 234882 | query97 | 597371 |
| query32 | 33481 | query65 | 278610 | query98 | 112399 |
| query33 | 146101 | query66 | 90246 | query99 | 64472 |

In the future, spilling support will be extended to more operators (such as Window Function and Intersect), and spill performance will continue to be optimized.
