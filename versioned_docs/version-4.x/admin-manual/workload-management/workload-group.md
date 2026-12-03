---
{
    "title": "Workload Group: In-Process Resource Isolation Guide for Doris",
    "sidebar_label": "Workload Group",
    "language": "en",
    "description": "Learn how to use Workload Group for fine-grained isolation of CPU, memory, and IO resources inside the Doris BE process, preventing high-load queries from affecting online business.",
    "keywords": ["Workload Group", "resource isolation", "CPU limit", "memory limit", "IO limit", "CGroup", "query queueing", "workload management", "workload group configuration", "doris resource management"]
}
---

<!-- Knowledge type: Architecture decision -->

Workload Group is a logical resource isolation mechanism inside the Doris process. It performs fine-grained partitioning of CPU, memory, and IO resources within the BE process so that different business workloads do not interfere with each other.

![workload_group](/images/workload_group_arch.png)

The following three types of resource isolation are currently supported:

- **CPU resource**: supports CPU soft limit (minimum guarantee) and CPU hard limit (maximum cap)
- **Memory resource**: supports memory soft limit and memory hard limit
- **IO resource**: supports limiting the IO bandwidth produced by reading local files and remote files

:::tip In-process isolation vs. inter-process isolation

Workload Group provides in-process resource isolation, which is fundamentally different from inter-process isolation methods such as Resource Group and Compute Group:

1. **In-process isolation** has shared components (such as shared caches and RPC thread pools) that cannot be isolated. High-load tasks may still affect the latency of low-load tasks, although the impact is significantly reduced compared to having no controls at all.
2. **Selection guidance**: Choose Workload Group when some latency is tolerable and lower cost is preferred. Choose Resource Group or Compute Group when complete isolation is required and higher cost is acceptable, in which case high-priority workloads are assigned to dedicated BE nodes.

:::

## Version notes

<!-- Knowledge type: Configuration parameters -->

| Version | Description |
|---------|-------------|
| Doris 2.0 | Workload Group feature introduced, no dependency on CGroup |
| Doris 2.1 | Workload Group requires CGroup; the system automatically creates an undeletable `normal` group |
| Doris 4.0 | The CPU soft limit/hard limit concepts are unified as `min_cpu_percent` / `max_cpu_percent`, and the memory soft limit/hard limit concepts are unified as `min_memory_percent` / `max_memory_percent` |

**Upgrade notes**:

- **1.2 → 2.0**: It is recommended to enable the Workload Group feature only after the full cluster upgrade is complete. Upgrading only some follower FE nodes may cause the un-upgraded nodes to lack metadata, resulting in query failures.
- **2.0 → 2.1**: Configure the CGroup environment first, then upgrade to version 2.1.

**Migrating 2.x / 3.x Workload Group properties to 4.x**:

The following old properties are no longer accepted by `CREATE WORKLOAD GROUP` or `ALTER WORKLOAD GROUP`. Update scripts and examples when upgrading:

| Old property | 4.x configuration |
| --- | --- |
| `cpu_share` | Use `min_cpu_percent` for the minimum CPU guarantee. A relative weight is not a percentage, so choose a percentage for the workload rather than copying the old value. |
| `cpu_hard_limit` | Use `max_cpu_percent` for the CPU cap. |
| `memory_limit`, `enable_memory_overcommit` | Use `min_memory_percent` and `max_memory_percent` for the memory guarantee and cap. There is no separate memory-overcommit switch. |
| `spill_threshold_low_watermark`, `spill_threshold_high_watermark` | Use `memory_low_watermark` and `memory_high_watermark`. |
| `tag` | Bind the group with `FOR <compute_group>` instead of a `tag` property. In non-cloud mode this identifies the resource group. |

Historical metadata is converted during loading. In particular, a group with memory overcommit enabled is converted to `max_memory_percent = 100%`, and its `min_memory_percent` defaults to `0%`; the old memory percentage does not become a minimum guarantee. After upgrading, inspect `SHOW WORKLOAD GROUPS` and set the guarantees, caps, and watermarks explicitly for your workloads.

The BE configuration `mem_limit` and the query session variable `exec_mem_limit` still exist. They control process and query memory respectively and are not the removed Workload Group property `memory_limit`.

## Core properties

<!-- Knowledge type: Configuration parameters -->

### CPU resource parameters

| Parameter | Value range | Description |
|-----------|-------------|-------------|
| `min_cpu_percent` | [0%, 100%] | The minimum CPU bandwidth reserved for this Workload Group. When there is CPU contention, other groups cannot preempt this bandwidth; when resources are idle, the group may use more than this value. |
| `max_cpu_percent` | [1%, 100%] | The upper bound of CPU bandwidth for this Workload Group. Regardless of the current CPU utilization, the CPU usage of this group does not exceed this value. |

Constraints: the sum of `min_cpu_percent` across Workload Groups in the same compute group (resource group in non-cloud mode) cannot exceed 100%, and `min_cpu_percent` cannot be greater than `max_cpu_percent`.

`min_cpu_percent` defaults to `0%`, and `max_cpu_percent` defaults to `100%`.

**Scenario example**: A company's sales department (CPU-intensive, high priority) and marketing department (CPU-intensive, low priority) share the same Doris instance. You can assign 40% `min_cpu_percent` to the sales Workload Group and configure 30% `max_cpu_percent` for the marketing Workload Group, ensuring that the sales business obtains stable CPU resources.

### Memory resource parameters

| Parameter | Value range | Description |
|-----------|-------------|-------------|
| `min_memory_percent` | [0%, 100%] | The minimum amount of memory reserved for this Workload Group. When memory is insufficient, the system allocates memory according to this value; if necessary, some queries are killed to release memory, ensuring that other groups have enough available memory. |
| `max_memory_percent` | [1%, 100%] | The memory upper bound for this Workload Group. When the memory used by queries exceeds this value, spilling to disk is triggered or queries are killed. |

Constraints: the sum of `min_memory_percent` across Workload Groups in the same compute group (resource group in non-cloud mode) cannot exceed 100%, and `min_memory_percent` cannot be greater than `max_memory_percent`.

`min_memory_percent` defaults to `0%`, and `max_memory_percent` defaults to `100%`. Both percentages are relative to the BE process memory limit determined by `mem_limit` in `be.conf`. The sum of `max_memory_percent` across groups may exceed 100%; this does not increase physical memory.

### Other properties

| Property name | Data type | Default value | Value range | Description |
|---------------|-----------|---------------|-------------|-------------|
| `max_concurrency` | Integer | 2147483647 | [0, 2147483647] | Maximum query concurrency, unlimited by default. When the number of running queries reaches the upper bound, new queries enter the queueing logic. |
| `max_queue_size` | Integer | 0 | [0, 2147483647] | The length of the query queue. The default is 0, meaning no queueing; when the queue is full, new queries fail directly. |
| `queue_timeout` | Integer | 0 | [0, 2147483647] |Queue timeout in milliseconds. The default 0 uses the query timeout; a positive value uses the smaller of this value and the query timeout. Zero does not disable queuing; `max_queue_size` controls whether a waiting queue is available. |
| `scan_thread_num` | Integer | -1 | -1 / [1, 2147483647] | The number of threads used for scan by the current Workload Group. When set to -1, BE uses `doris_scanner_thread_pool_thread_num` if it is positive; otherwise BE determines the default from the CPU core count. |
| `max_remote_scan_thread_num` | Integer | -1 | -1 / [1, 2147483647] | The maximum number of threads in the scan thread pool for reading external data sources. When set to -1, BE decides on its own (usually related to the number of cores). |
| `min_remote_scan_thread_num` | Integer | -1 | -1 / [1, 2147483647] | The minimum number of threads in the scan thread pool for reading external data sources. When set to -1, BE decides on its own (usually related to the number of cores). |
| `read_bytes_per_second` | Integer | -1 | -1 / [1, 9223372036854775807] | The maximum IO throughput (bytes/second) when reading Doris internal tables. The default is -1, meaning no limit. This value is bound to a folder rather than a disk, and the directory of spilled files is also subject to this constraint. |
| `remote_read_bytes_per_second` | Integer | -1 | -1 / [1, 9223372036854775807] | The maximum IO throughput (bytes/second) when reading Doris external tables. The default is -1, meaning no limit. |
| `memory_low_watermark` | Integer percentage | 75% | [1%, 100%] | Low memory watermark relative to the group memory cap derived from `max_memory_percent`. Queries enter low-memory mode above this watermark. |
| `memory_high_watermark` | Integer percentage | 85% | [1%, 100%] | High memory watermark relative to the group memory cap, used for memory-pressure control and query memory allocation. |
| `slot_memory_policy` | String | none | none / fixed / dynamic | Query memory allocation policy based on slots. See [Spill to disk](./spill-disk). |

`memory_low_watermark` must not exceed `memory_high_watermark`. The remote scan thread minimum and maximum must both be -1 or both be positive, with the minimum no greater than the maximum.

## Configure Workload Group

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Pre-deployment check / Environment acceptance -->

### Step 1: Configure the CGroup environment

The CPU management of Workload Group relies on the CGroup component. If you only need to manage memory and IO resources, you can skip this step.

**1. Confirm the CGroup version**

```shell
cat /proc/filesystems | grep cgroup
nodev	cgroup
nodev	cgroup2
nodev	cgroupfs
```

In the output, `cgroup` indicates CGroup V1 is installed, and `cgroup2` indicates CGroup V2 is installed.

**2. Confirm the currently effective version**

```shell
# If this path exists, the currently effective version is CGroup V1
/sys/fs/cgroup/cpu/

# If this path exists, the currently effective version is CGroup V2
/sys/fs/cgroup/cgroup.controllers
```

**3. Create a doris directory under the CGroup path**

```shell
# CGroup V1: create under the cpu directory
mkdir /sys/fs/cgroup/cpu/doris

# CGroup V2: create under the cgroup directory
mkdir /sys/fs/cgroup/doris
```

**4. Grant read/write/execute permissions to the BE process**

```shell
# CGroup V1
chmod 770 /sys/fs/cgroup/cpu/doris
chown -R doris:doris /sys/fs/cgroup/cpu/doris

# CGroup V2
chmod 770 /sys/fs/cgroup/doris
chown -R doris:doris /sys/fs/cgroup/doris
```

**5. Additional operations for CGroup V2 (skip for V1)**

Modify the permissions of the root-directory `cgroup.procs` file so that processes can be moved between CGroup directories:

```shell
chmod a+w /sys/fs/cgroup/cgroup.procs
```

Confirm that the cpu controller is enabled for the doris directory. If `doris/cgroup.controllers` does not contain `cpu`, run the following command to enable it:

```shell
# After successful execution, a cpu.max file appears under the doris directory, and the output of cgroup.controllers includes cpu
# If it fails, the parent directory has not enabled the cpu controller either; enable it for the parent directory first
echo +cpu > ../cgroup.subtree_control
```

**6. Modify the BE configuration to specify the CGroup path**

```shell
# CGroup V1
doris_cgroup_cpu_path = /sys/fs/cgroup/cpu/doris

# CGroup V2
doris_cgroup_cpu_path = /sys/fs/cgroup/doris
```

**7. Restart BE**

After the restart, seeing `add thread xxx to group` in the `be.INFO` log indicates that the configuration is successful.

:::tip CGroup usage notes

1. It is recommended to deploy only one BE instance per machine. The current Workload Group feature does not support deploying multiple BEs on a single machine.
2. After a machine reboot, the configuration under the CGroup path is cleared. For persistence, use systemd to set the creation and authorization operations as a system service, executed automatically on each reboot.
3. When using CGroup inside a container, the container must have permissions to operate on the host.

:::

#### Using Workload Group in containers

<!-- Knowledge type: Operational steps -->

The CPU management of Workload Group is implemented based on CGroup. When using it in a container, start the container in privileged mode so that the Doris process has permission to read and write the host's CGroup files.

CPU resources inside a container are further partitioned on top of the container's available resources. For example, if the host has 64 cores, the container is allocated 8 cores, and the Workload Group is configured with a CPU hard limit of 50%, the actual number of usable cores is 4 (8 cores × 50%).

The memory management and IO management of Workload Group are implemented internally by Doris and do not depend on external components. There is no difference between using them in a container or on a physical machine. To use Doris on Kubernetes, it is recommended to deploy with Doris Operator, which abstracts away the underlying permission details.

### Step 2: Create a Workload Group

<!-- Knowledge type: Operational steps -->

```sql
CREATE WORKLOAD GROUP IF NOT EXISTS g1
PROPERTIES (
    "min_cpu_percent" = "10%"
);
```

This example sets the minimum CPU resource percentage to 10%. Starting from version 2.1, the system automatically creates a group named `normal`, which cannot be deleted.

:::caution Cloud mode requires an explicit compute group
All CREATE / ALTER / DROP WORKLOAD GROUP examples in this document omit the `FOR <compute_group>` clause, and they only work as-is in **non-cloud (storage-compute coupled) mode**, where they apply to the default resource group.

**In cloud (storage-compute decoupled) mode, the `FOR <compute_group>` clause must be specified explicitly**; otherwise the statement fails with: `Must specify compute group via 'FOR <compute_group>' in cloud mode.` See [Bind Workload Group to Compute Group](./workload-group-bind-compute-group) for details.
:::

For the complete syntax, see: [CREATE-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-GROUP)

### Step 3: Grant permissions to a user and bind the Workload Group

<!-- Knowledge type: Operational steps -->

**Check user permissions**

Query the `information_schema.workload_groups` system table to return the Workload Groups that the current user is allowed to use:

```sql
SELECT name FROM information_schema.workload_groups;
+--------+
| name   |
+--------+
| normal |
| g1     |
+--------+
```

**Grant permissions**

If the user cannot see the target Workload Group, run the GRANT statement using an administrator account:

```sql
GRANT USAGE_PRIV ON WORKLOAD GROUP 'g1' TO 'user_1'@'%';
```

For more authorization operations, see: [GRANT-TO](../../sql-manual/sql-statements/account-management/GRANT-TO)

**Binding methods**

Two binding methods are supported. The session variable has higher priority than the user property:

| Binding method | Command | Description |
|----------------|---------|-------------|
| user property (persistent) | `SET PROPERTY 'default_workload_group' = 'g1';` | The default Workload Group used by the user, cannot be empty |
| session variable (temporary) | `SET workload_group = 'g1';` | Only takes effect in the current session, empty by default |

## Manage Workload Group

<!-- Knowledge type: Operational steps -->

### View Workload Group

**Method 1: SHOW statement**

```sql
SHOW WORKLOAD GROUPS;
```

Reference: [SHOW-WORKLOAD-GROUPS](../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS)

**Method 2: System table query**

```sql
SELECT name, min_cpu_percent FROM information_schema.workload_groups WHERE name = 'g1';
+------+-----------------+
| name | min_cpu_percent |
+------+-----------------+
| g1   | 10%             |
+------+-----------------+
```

### Modify Workload Group

```sql
ALTER WORKLOAD GROUP g1 PROPERTIES('min_cpu_percent' = '20%');

SELECT min_cpu_percent FROM information_schema.workload_groups WHERE name = 'g1';
+-----------------+
| min_cpu_percent |
+-----------------+
| 20%             |
+-----------------+
```

Reference: [ALTER-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-GROUP)

### Drop Workload Group

```sql
DROP WORKLOAD GROUP g1;
```

Reference: [DROP-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/DROP-WORKLOAD-GROUP)

## Effect verification

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

The following steps use ClickBench to illustrate verification. Historical CPU and IO measurements below illustrate the effect; actual results depend on the test environment.

### Verify the memory hard limit effect

Adhoc queries can have unpredictable memory usage. Set `max_memory_percent` to cap the memory tracked for their Workload Group on each BE. Memory pressure can trigger spilling for supported operators when spilling is enabled, or query cancellation when memory cannot be reclaimed.

**Without the memory hard limit enabled**

Here this means using the default `max_memory_percent = 100%`, with no smaller group-specific cap; the BE process and query memory limits still apply.

1. In a test environment, create a group and bind each load-test connection to it. The following example uses an administrator account in non-cloud mode. For cloud mode, add `FOR <compute_group>` to each CREATE / ALTER statement and use that compute group for the test connections.

    ```sql
    CREATE WORKLOAD GROUP g2 PROPERTIES (
        'min_memory_percent' = '0%',
        'max_memory_percent' = '100%'
    );
    SET workload_group = 'g2';
    ```

2. Run ClickBench q29 with 3 concurrent connections, each using `g2`, and record per-BE group memory usage:

    ```sql
    SELECT u.BE_ID, u.WORKLOAD_GROUP_ID,
           u.MEMORY_USAGE_BYTES / 1024 / 1024 AS wg_mem_used_mb
    FROM information_schema.workload_group_resource_usage u
    JOIN information_schema.workload_groups g ON u.WORKLOAD_GROUP_ID = g.ID
    WHERE g.NAME = 'g2' AND g.COMPUTE_GROUP = 'default';
    ```

    In cloud mode, replace `default` with the compute group name. Process RSS is usually higher than the memory tracked for a single group because it also includes shared caches, metadata, and other components.

**With the memory hard limit enabled**

1. Set the group cap to 1% of the BE process memory limit. Set the minimum to 0% as well so it cannot exceed the new cap:

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES (
        'min_memory_percent' = '0%',
        'max_memory_percent' = '1%'
    );
    SHOW WORKLOAD GROUPS LIKE 'g2';
    ```

2. Repeat the same workload and monitoring query. The cap in bytes is `1% x BE process memory limit`, where the process limit is determined by `mem_limit` in `be.conf`. For example, a 100 GiB process limit gives this group a 1 GiB cap on that BE. Memory watermarks can cause intervention before the cap is reached; sampling and reclamation are not instantaneous.

3. Observe memory usage, query results, and `be.INFO`. Depending on the query and spill settings, queries may spill or fail with a memory-limit error. Do not expect a fixed 1.5 GB usage or a particular error string: those depend on the BE memory limit, query, concurrency, and version.

:::tip Usage recommendation

A low memory cap can cause many queries to fail. In production, combine a suitable `max_memory_percent` with query queuing and spilling to control memory pressure while preserving query success rate.

:::

### Verify the CPU hard limit effect

The typical workloads of Doris fall into three categories, with the following recommended configuration strategies:

| Workload type | Characteristics | Recommended configuration |
|---------------|-----------------|---------------------------|
| Core reporting queries | CPU-intensive, high availability requirements | CPU soft limit, configured with higher priority |
| Adhoc queries | Random SQL, unknown resource usage | CPU hard limit, configured with a low value |
| ETL queries | Fixed SQL, occasional resource spikes | CPU hard limit, to prevent impact on online business |

When the CPU of BE is saturated, the overall cluster availability noticeably degrades (including reduced available CPU for internal components such as RPC components). Therefore, **CPU hard limits are recommended in production environments**, rather than soft limits.

**Test environment**: 1 FE, 1 BE, 96-core machine; dataset is ClickBench, test SQL is q29.

If reusing `g2` from the memory test, restore its memory cap and reset CPU settings so that the 1% memory cap does not interfere with the CPU test:

```sql
ALTER WORKLOAD GROUP g2 PROPERTIES (
    'max_memory_percent' = '100%',
    'min_cpu_percent' = '0%',
    'max_cpu_percent' = '100%'
);
```

1. Use jmeter to issue 3 concurrent queries, pushing the BE process CPU usage to a high level. (The top command shows CPU usage at 7600%, that is, about 76 cores.)

    ![use workload group cpu](/images/workload-management/use_wg_cpu_1.png)

2. Change the CPU hard limit of the Workload Group to 10%:

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES('max_cpu_percent' = '10%');
    ```

3. Rerun the load test. The process can only use about 9 to 10 cores, accounting for 10% of the total number of cores:

    ![use workload group cpu](/images/workload-management/use_wg_cpu_2.png)

4. Confirm via the system table that CPU usage is controlled at around 10%:

    ```sql
    SELECT CPU_USAGE_PERCENT FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +-------------------+
    | CPU_USAGE_PERCENT |
    +-------------------+
    |              9.57 |
    +-------------------+
    1 row in set (0.02 sec)
    ```

:::tip Notes

1. It is recommended that the cumulative CPU values across Workload Groups in the same compute group (resource group in non-cloud mode) not be set to exactly 100%, leaving a portion for other components to ensure availability in low-latency scenarios. If latency is not a concern and maximum resource utilization is desired, the cumulative value can be set to 100%.
2. The interval at which FE synchronizes Workload Group metadata to BE is 30 seconds. Changes may take up to 30 seconds to take effect.

:::

:::tip Notes for high-throughput ingestion

Using a query workload to test the CPU hard limit gives more accurate results. High-throughput ingestion may trigger Compaction, causing the observed value to exceed the Workload Group configured value, because the Compaction workload is not currently managed by Workload Group.

:::

### Verify the local IO hard limit effect

When an OLAP system runs ETL or large Adhoc queries, scanning multiple disk files in parallel with multiple threads produces large disk IO, which affects other online queries. By configuring an IO bandwidth cap on offline ETL tasks, you can reduce the impact on online reporting and analytics.

**Test environment**: 1 FE, 1 BE, 96-core machine; dataset is ClickBench.

**Without the IO hard limit enabled**

1. Disable the cache:

    ```sql
    -- Clear the operating system cache
    sync; echo 3 > /proc/sys/vm/drop_caches

    -- Disable the BE page cache
    disable_storage_page_cache = true
    ```

2. Perform a full table scan on the ClickBench table (single concurrency):

    ```sql
    SET dry_run_query = true;
    SELECT * FROM hits.hits;
    ```

3. Querying the system table shows the maximum throughput is about 3 GB/s:

    ```sql
    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 1146.6208400726318 |
    +--------------------+
    1 row in set (0.03 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 3496.2762966156006 |
    +--------------------+
    1 row in set (0.04 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 2192.7690029144287 |
    +--------------------+
    1 row in set (0.02 sec)
    ```

4. Use the pidstat command to view process IO (the first column is the process ID, the second column is the read IO throughput in KB/s). Without limits, the maximum throughput is about 2 GB/s:

    ![use workload group io](/images/workload-management/use_wg_io_1.png)

**With the IO hard limit enabled**

1. Disable the cache:

    ```sql
    -- Clear the operating system cache
    sync; echo 3 > /proc/sys/vm/drop_caches

    -- Disable the BE page cache
    disable_storage_page_cache = true
    ```

2. Limit the maximum read throughput to 100 MB/s:

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES('read_bytes_per_second' = '104857600');
    ```

3. The system table shows the maximum IO throughput is controlled at about 98 MB/s:

    ```sql
    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 97.94296646118164  |
    +--------------------+
    1 row in set (0.03 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 98.37584781646729  |
    +--------------------+
    1 row in set (0.04 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 98.06641292572021  |
    +--------------------+
    1 row in set (0.02 sec)
    ```

4. Use the pidstat tool to view the maximum process IO throughput, which is about 131 MB/s:

    ![use workload group io](/images/workload-management/use_wg_io_2.png)

:::tip Notes

1. `LOCAL_SCAN_BYTES_PER_SECOND` in the system table is a process-level aggregated value. If 12 file paths are configured, this value is the maximum across the IO of the 12 paths. To see the IO throughput for each file path in detail, check the Grafana monitoring.
2. Due to the existence of the operating system and Doris Page Cache, the IO observed through Linux IO monitoring scripts is usually smaller than the value in the system table.

:::

### Verify the remote IO hard limit effect

BrokerLoad and S3Load are common methods for large-batch data ingestion. When Doris uses multiple threads to pull data in parallel from HDFS/S3, it puts heavy pressure on external storage, affecting the stability of other jobs. By configuring a remote IO bandwidth cap, you can reduce the impact of ingestion on other business.

**Test environment**: 1 FE + 1 BE deployed on the same machine, 16 cores, 64 GB memory; the test data is 10 million rows from the ClickBench dataset, uploaded to S3.

View the Schema information:

```sql
DESC FUNCTION s3 (
    "URI" = "https://bucketname/1kw.tsv",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "format" = "csv",
    "use_path_style" = "true"
);
```

**Without limiting remote read IO**

1. Issue a single-concurrency full table scan:

    ```sql
    -- Set to scan data only, do not return results
    SET dry_run_query = true;

    SELECT * FROM s3(
        "URI" = "https://bucketname/1kw.tsv",
        "s3.access_key" = "ak",
        "s3.secret_key" = "sk",
        "format" = "csv",
        "use_path_style" = "true"
    );
    ```

2. The system table shows the remote IO throughput is about 837 MB/s. (The actual throughput is affected by the bandwidth between BE and the external storage.)

    ```sql
    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     837 |
    +---------+
    1 row in set (0.104 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     867 |
    +---------+
    1 row in set (0.070 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     867 |
    +---------+
    1 row in set (0.186 sec)
    ```

3. Use `sar -n DEV 1 3600` to view machine network bandwidth (the first column is the number of bytes received per second, in KB/s). The machine-level maximum network bandwidth is about 1033 MB/s:

    ![use workload group rio](/images/workload-management/use_wg_rio_1.png)

**After limiting remote read IO**

1. Limit the remote read IO throughput to 100 MB/s:

    ```sql
    ALTER WORKLOAD GROUP normal PROPERTIES('remote_read_bytes_per_second' = '104857600');
    ```

2. Issue a single-concurrency full table scan:

    ```sql
    SET dry_run_query = true;

    SELECT * FROM s3(
        "URI" = "https://bucketname/1kw.tsv",
        "s3.access_key" = "ak",
        "s3.secret_key" = "sk",
        "format" = "csv",
        "use_path_style" = "true"
    );
    ```

3. The system table shows the remote read IO throughput is controlled at around 100 MB/s. (It fluctuates due to algorithm design; brief peaks are normal.)

    ```sql
    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |      56 |
    +---------+
    1 row in set (0.010 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     131 |
    +---------+
    1 row in set (0.009 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     111 |
    +---------+
    1 row in set (0.009 sec)
    ```

4. Use `sar -n DEV 1 3600` to view the NIC received traffic (the first column is the amount of data received per second). The maximum value becomes about 207 MB/s, and the IO limit has taken effect. (The sar command shows machine-level traffic, which is usually larger than the Doris statistical value.)

    ![use workload group rio](/images/workload-management/use_wg_rio_2.png)

## FAQ

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

### Q: The CPU hard limit is configured but does not take effect
1. **Environment initialization failure**: Get the target group ID from `SHOW WORKLOAD GROUPS`, then check whether the `/sys/fs/cgroup/cpu/doris/query/<workload_group_id>/tasks` file under the CGroup V1 path contains the thread IDs of the corresponding Workload Group (use `top -H -b -n 1 -p pid` to obtain them), and whether the value of `cpu.cfs_quota_us` is -1 (a value of -1 means the hard limit is not in effect).
2. **The BE process CPU exceeds the configured value**: Workload Group manages query threads and the memtable flush threads for ingestion. Other components inside BE (such as Compaction) also consume CPU, so process CPU usage is usually higher than the Workload Group configured value. You can create a test Workload Group and check the Workload Group's own CPU usage through `information_schema.workload_group_resource_usage` (supported from version 2.1.6).

### Q: The default Workload Group count is limited to 15
Workload Group divides single-machine resources. Too many groups result in too few resources per group. If your business genuinely needs more groups, consider splitting the cluster into multiple BE sets and creating different Workload Groups for each set; you can also modify the FE configuration `workload_group_max_num` to temporarily bypass this limit.

### Q: After configuring many Workload Groups, the error "Resource temporarily unavailable" appears
Each Workload Group is an independent set of thread pools. When too many are created, the number of threads the BE process tries to start may exceed the upper limit allowed by the operating system. Solution: modify the operating system configuration to allow the BE process to create more threads.
