---
{
    "title": "BE Configuration",
    "language": "en",
    "toc_min_heading_level": 2,
    "toc_max_heading_level": 4,
    "description": "This document mainly introduces the relevant configuration items of BE."
}
---

# BE Configuration

This document mainly introduces the relevant configuration items of BE.

The BE configuration file `be.conf` is usually stored in the `conf/` directory of the BE deployment path. In version 0.14, another configuration file `be_custom.conf` will be introduced. The configuration file is used to record the configuration items that are dynamically configured and persisted by the user during operation.

After the BE process is started, it will read the configuration items in `be.conf` first, and then read the configuration items in `be_custom.conf`. The configuration items in `be_custom.conf` will overwrite the same configuration items in `be.conf`.

The location of the `be_custom.conf` file can be configured in `be.conf` through the `custom_config_dir` configuration item.

## View configuration items

There are two ways to view the configuration items of BE:

1. BE web page

    Users can view the current configuration items by visiting BE's web page:

    `http://be_host:be_webserver_port/varz`

2. View by command

   You can view the configuration items of the BE in the MySQL client with the following command,Concrete language law reference [SHOW-CONFIG](../../sql-manual/sql-statements/cluster-management/instance-management/SHOW-FRONTEND-CONFIG):

    `SHOW BACKEND CONFIG;`

    The meanings of the columns in the results are as follows:

    1. BackendId: the id of backend.
    2. Host: the IP of backend.
    3. Key: the name of the configuration item.
    4. Value: The value of the current configuration item.
    5. Type: The configuration item value type, such as integer or string.
    6. IsMutable: whether it can be dynamically configured. If true, the configuration item can be dynamically configured at runtime. If false, it means that the configuration item can only be configured in be.conf and takes effect after restarting BE.

## Set configuration items

There are two ways to configure BE configuration items:

1. Static configuration

   Add and set configuration items in the `conf/be.conf` file. The configuration items in `be.conf` will be read when BE starts. Configuration items not in `be.conf` will use default values.

2. Dynamic configuration

   After BE starts, the configuration items can be dynamically set with the following commands.

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?{key}={value}
    ```

   In version 0.13 and before, the configuration items modified in this way will become invalid after the BE process restarts. In 0.14 and later versions, the modified configuration can be persisted through the following command. The modified configuration items are stored in the `be_custom.conf` file.

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?{key}={value}\&persist=true
    ```

## Examples

1. Modify `max_base_compaction_threads` statically

   By adding in the `be.conf` file:

   `max_base_compaction_threads=5`

   Then restart the BE process to take effect the configuration.

2. Modify `streaming_load_max_mb` dynamically

   After BE starts, the configuration item `streaming_load_max_mb` is dynamically set by the following command:

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?streaming_load_max_mb=1024
    ```

   The return value is as follows, indicating that the setting is successful.

    ```
    {
        "status": "OK",
        "msg": ""
    }
    ```

   The configuration will become invalid after the BE restarts. If you want to persist the modified results, use the following command:

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?streaming_load_max_mb=1024\&persist=true
    ```

## Configurations

### Services

#### `deploy_mode`

* Type: string
* Description:  The mode in which BE runs. `cloud` indicates the decoupled storage-compute mode.
* Default value: ""

#### `bvar_max_dump_multi_dimension_metric_num`

* Type: string
* Description: Supported since version 4.1.5. Maximum number of multidimensional bvar metric samples exported by `/brpc_metrics`. Set to `0` to disable these samples. Changes require a BE restart.
* Default value: 5000

#### `be_port`

* Type: int32
* Description:  The port of the thrift server on BE which used to receive requests from FE
* Default value: 9060

#### `heartbeat_service_port`

* Type: int32
* Description: Heartbeat service port (thrift) on BE, used to receive heartbeat from FE
* Default value: 9050

#### `webserver_port`

* Type: int32
* Description: Service port of http server on BE
* Default value: 8040

#### `brpc_port`

* Type: int32
* Description: The port of BRPC on BE, used for communication between BEs
* Default value: 8060

#### `arrow_flight_sql_port`

* Type: int32
* Description: The port of Arrow Flight SQL server on BE, used for communication between Arrow Flight Client and BE
* Default value: -1

#### `enable_https`

* Type: bool
* Description: Whether https is supported. If so, configure `ssl_certificate_path` and `ssl_private_key_path` in be.conf.
* Default value: false

#### `priority_networks`

* Description: Declare a selection strategy for those servers with many IPs. Note that at most one ip should match this list. This is a semicolon-separated list in CIDR notation, such as 10.10.10.0/24. If there is no IP matching this rule, one will be randomly selected
* Default value: blank

#### `storage_root_path`

* Type: string

* Description: data root path, separate by ';'.you can specify the storage medium of each root path, HDD or SSD. you can add capacity limit at the end of each root path, separate by ','.If the user does not use a mix of SSD and HDD disks, they do not need to configure the configuration methods in Example 1 and Example 2 below, but only need to specify the storage directory; they also do not need to modify the default storage media configuration of FE.

  eg.1: `storage_root_path=/home/disk1/doris.HDD;/home/disk2/doris.SSD;/home/disk2/doris`

    - 1./home/disk1/doris.HDD, indicates that the storage medium is HDD;
    - 2./home/disk2/doris.SSD, indicates that the storage medium is SSD;
    - 3./home/disk2/doris, indicates that the storage medium is HDD by default

  eg.2: `storage_root_path=/home/disk1/doris,medium:hdd;/home/disk2/doris,medium:ssd`

    - 1./home/disk1/doris,medium:hdd, indicates that the storage medium is HDD;
    - 2./home/disk2/doris,medium:ssd, indicates that the storage medium is SSD;

* Default value: ${DORIS_HOME}/storage

#### `heartbeat_service_thread_count`

* Type: int32
* Description: The number of threads that execute the heartbeat service on BE. the default is 1, it is not recommended to modify
* Default value: 1

#### `ignore_broken_disk`

* Type: bool
* Description: When BE starts, check ``storage_root_path`` All paths under configuration.

    -  `ignore_broken_disk=true`

  If the path does not exist or the file (bad disk) cannot be read or written under the path, the path will be ignored. If there are other available paths, the startup will not be interrupted.

    -  `ignore_broken_disk=false`

  If the path does not exist or the file (bad disk) cannot be read or written under the path, the system will abort the startup failure and exit.

* Default value: false

#### `mem_limit`

* Type: string
* Description: Limit the percentage of the server's maximum memory used by the BE process. It is used to prevent BE memory from occupying too the machine's memory. This parameter must be greater than 0. When the percentage is greater than 100%, the value will default to 100%.
* Default value: 90%

#### `cluster_id`

* Type: int32
* Description: Configure the cluster id to which the BE belongs.
    - This value is usually delivered by the FE to the BE by the heartbeat, no need to configure. When it is confirmed that a BE belongs to a certain Doris cluster, it can be configured. The cluster_id file under the data directory needs to be modified to make sure same as this parament.
* Default value: -1

#### `custom_config_dir`

* Description: Configure the location of the `be_custom.conf` file. The default is in the `conf/` directory.
    - In some deployment environments, the `conf/` directory may be overwritten due to system upgrades. This will cause the user modified configuration items to be overwritten. At this time, we can store `be_custom.conf` in another specified directory to prevent the configuration file from being overwritten.
* Default value: blank

#### `trash_file_expire_time_sec`

* Description: The interval for cleaning the recycle bin is 24 hours. When the disk space is insufficient, the file retention period under trash may not comply with this parameter
* Default value: 86400

#### `es_http_timeout_ms`

* Description: The timeout period for connecting to ES via http.
* Default value: 5000 (ms)

#### `es_scroll_keepalive`

* Description: es scroll keep-alive hold time
* Default value: 5 (m)

#### `external_table_connect_timeout_sec`

* Type: int32
* Description: The timeout when establishing connection with external table such as ODBC table.
* Default value: 5 seconds

#### `pipeline_status_report_interval`

* Description: Interval between profile reports
* Default value: 5 seconds

#### `brpc_max_body_size`

* Description: This configuration is mainly used to modify the parameter `max_body_size` of brpc.

  - Sometimes the query fails and an error message of `body_size is too large` will appear in the BE log. This may happen when the SQL mode is "multi distinct + no group by + more than 1T of data".This error indicates that the packet size of brpc exceeds the configured value. At this time, you can avoid this error by increasing the configuration.

#### `brpc_socket_max_unwritten_bytes`

* Description: This configuration is mainly used to modify the parameter `socket_max_unwritten_bytes` of brpc.
  - Sometimes the query fails and an error message of `The server is overcrowded` will appear in the BE log. This means there are too many messages to buffer at the sender side, which may happen when the SQL needs to send large bitmap value. You can avoid this error by increasing the configuration.

#### `transfer_large_data_by_brpc`

* Type: bool
* Description: This configuration is used to control whether to serialize the protoBuf request and embed the Tuple/Block data into the controller attachment and send it through http brpc when the length of the Tuple/Block data is greater than 1.8G. To avoid errors when the length of the protoBuf request exceeds 2G: Bad request, error_text=[E1003]Fail to compress request. In the past version, after putting Tuple/Block data in the attachment, it was sent through the default baidu_std brpc, but when the attachment exceeds 2G, it will be truncated. There is no 2G limit for sending through http brpc.
* Default value: true

#### `brpc_num_threads`

* Description: This configuration is mainly used to modify the number of bthreads for brpc. The default value is set to 256.
  - User can set this configuration to a larger value to get better QPS performance. For more information, please refer to `https://github.com/apache/incubator-brpc/blob/master/docs/cn/benchmark.md`
* Default value: 256

#### `thrift_rpc_timeout_ms`

* Description: thrift default timeout time
* Default value: 60000

#### `thrift_client_retry_interval_ms`

* Type: int64
* Description: Used to set retry interval for thrift client in be to avoid avalanche disaster in fe thrift server, the unit is ms.
* Default value: 1000

#### `thrift_connect_timeout_seconds`

* Description: The default thrift client connection timeout time
* Default value: 3 (s)

#### `thrift_server_type_of_fe`

* Type: string
* Description:This configuration indicates the service model used by FE's Thrift service. The type is string and is case-insensitive. This parameter needs to be consistent with the setting of fe's thrift_server_type parameter. Currently there are two values for this parameter, `THREADED` and `THREAD_POOL`.

    - If the parameter is `THREADED`, the model is a non-blocking I/O model.

    - If the parameter is `THREAD_POOL`, the model is a blocking I/O model.

#### `thrift_max_message_size`

Default: 100MB

The maximum size of a (received) message of the thrift server, in bytes. If the size of the message sent by the client exceeds this limit, the Thrift server will reject the request and close the connection. As a result, the client will encounter the error: "connection has been closed by peer." In this case, you can try increasing this parameter.

#### `txn_commit_rpc_timeout_ms`

* Description:txn submit rpc timeout
* Default value: 60,000 (ms)

#### `txn_map_shard_size`

* Description: txn_map_lock fragment size, the value is 2^n, n=0,1,2,3,4. This is an enhancement to improve the performance of managing txn
* Default value: 128

#### `txn_shard_size`

* Description: txn_lock shard size, the value is 2^n, n=0,1,2,3,4, this is an enhancement function that can improve the performance of submitting and publishing txn
* Default value: 1024

#### `unused_rowset_monitor_interval`

* Description: Time interval for clearing expired Rowset
* Default value: 30 (s)

#### `max_client_cache_size_per_host`

* Description: The maximum number of client caches per host. There are multiple client caches in BE, but currently we use the same cache size configuration. If necessary, use different configurations to set up different client-side caches
* Default value: 10

#### `string_type_length_soft_limit_bytes`

* Type: int32
* Description: The soft limit of the maximum length of String type.
* Default value: 1,048,576

#### `big_column_size_buffer`

* Type: int64
* Description: When using the odbc external table, if a column type of the odbc source table is HLL, CHAR or VARCHAR, and the length of the column value exceeds this value, the query will report an error 'column value length longer than buffer length'. You can increase this value
* Default value: 65535

#### `small_column_size_buffer`

* Type: int64
* Description:  When using the odbc external table, if a column type of the odbc source table is not HLL, CHAR or VARCHAR, and the length of the column value exceeds this value, the query will report an error 'column value length longer than buffer length'. You can increase this value
* Default value: 100

### ANN indexes

#### `ann_index_build_threads_per_task`

* Type: int32
* Default value: `-1`
* Dynamically configurable: No
* Description: Since versions 4.1.6 and 4.2.0, sets the number of OpenMP threads that each ANN training or vector insertion call reserves. Specify a positive integer or `-1` for automatic sizing. On first use, the BE selects one thread if it detects fewer than 32 available CPU cores, or four otherwise. Each reservation is capped at `omp_threads_limit`. Restart the BE for changes to take effect. See [ANN index management](../../table-design/index/vector-index/index-management.md#ann-build-threads).

#### `enable_ann_index_empty_array`

* Type: bool
* Default value: false
* Dynamically configurable: Yes
* Description: Supported since version 4.2.1. Allows empty arrays (`[]`) in ANN-indexed `ARRAY<FLOAT> NOT NULL` columns. Data rows are retained, but empty arrays have no ANN index entries. Non-empty vectors must still match `dim` and contain no `NULL` elements; SQL `NULL` vectors are not supported. This setting does not control the NULL return rules of scalar distance functions.

Enable this on every BE only after all FEs and BEs have been upgraded to 4.2.1 or later. After writing empty arrays, keep it enabled for compaction, index rebuilds, and Group Commit WAL replay. Disabling it does not change reads of existing data, but later writes or rebuilds can fail. Downgrading to older versions without sparse ANN row-ID support is unsupported. See [Empty vectors and NULL distances](../../table-design/index/vector-index/overview.md#empty-vectors-and-null-distances) for query and sorting limitations.

#### `ann_index_build_min_segment_rows`

* Type: int64
* Default value: 0
* Dynamically configurable: Yes
* Description: Minimum non-empty vector count for building a segment's ANN index. Must be at least `0`. The effective threshold is the greater of this value and the algorithm's minimum training sample count. `0` adds no extra threshold and does not disable algorithm training requirements. Since 4.2.1, a segment with data rows but only empty arrays persists an empty index without this threshold. See [ANN Index Management](../../table-design/index/vector-index/index-management.md#empty-vectors-and-segment-indexes).

### Query

#### `spill_storage_type`

* Type: string
* Default value: `local`
* Dynamically configurable: No
* Description: Since 4.2.1, use `local` for local disk or `remote` for object storage (compute-storage decoupled mode only). The value `s3` is not valid. This setting does not replace the session variable `enable_spill`. Before enabling [remote spill](../workload-management/spill-disk.md#remote-spill), configure the bucket lifecycle rules described there.

#### `spill_remote_storage_vault_id`

* Type: string
* Default value: Empty string
* Dynamically configurable: No
* Description: Since 4.2.1, set this to the numeric ID of the object storage vault for remote spill, not its name. If empty, instances with Storage Vaults use the object storage vault with the largest numeric ID. Other instances use their latest object storage.

#### `spill_storage_limit_bytes`

* Type: int64
* Default value: `0`
* Dynamically configurable: Yes
* Description: Since 4.2.1, this limit applies separately to each local spill path and the remote spill store on each BE, not per query or per cluster. Specify a nonnegative number of bytes. `0` disables this additional cap. Local paths remain subject to `spill_storage_limit`. The lower limit applies. Part file footers count toward usage but bypass the check at close, so usage can slightly exceed the limit.

#### `spill_remote_max_inflight_upload_bytes`

* Type: int64
* Default value: `268435456` (256 MiB)
* Dynamically configurable: Yes
* Description: Since 4.2.1, remote spill writers wait when the estimated size of buffers waiting in the BE's shared upload queue reaches this threshold in bytes. Must be positive. It excludes buffers being filled or uploaded, so it is not a hard memory limit.

#### `spill_remote_read_coalesce_bytes`

* Type: int64
* Default value: `8388608` (8 MiB)
* Dynamically configurable: Yes
* Description: Since 4.2.1, this setting limits how many bytes of adjacent spill blocks a remote read can combine. The session variable `spill_buffer_size_bytes` also caps the combined read. Specify a nonnegative value. `0` disables coalescing. A single large block or the offset array in a file footer can require a larger read.

#### `enable_task_executor_in_internal_table`

* Type: bool
* Description: Controls whether scans of internal tables use the task executor. Since version 4.2.0, scans use a thread pool by default. Restart the BE after changing this setting.
* Default value: false (true in 4.1.5)

#### `enable_task_executor_in_external_table`

* Type: bool
* Description: Controls whether scans of external tables use the task executor. Since version 4.2.0, scans use a thread pool by default. Restart the BE after changing this setting.
* Default value: false (true in 4.1.5)

#### `lookup_connection_cache_block_pool_size`

* Type: int32
* Description: Added in 4.2.0. Number of reusable result blocks retained per point lookup connection cache entry. Valid values range from `1` to `32`. For wide tables or many concurrent connections, start with the default to limit memory use. Supports dynamic configuration.
* Default value: 1

#### `ignore_not_found_file_in_external_table`

* Type: bool
* Description: Whether external table readers can skip missing files. Supports dynamic configuration. Since version 4.1.5, this setting never permits missing data or delete files in committed Iceberg snapshots: a query fails even when it is `true`, to avoid silently returning an incomplete snapshot.
* Default value: true

#### `parquet_metadata_size_limit`

* Type: int64
* Description: Supported since version 4.1.5. Maximum serialized file footer metadata size, in bytes, for the native Parquet V2 reader. Must be greater than `0`. Exceeding it returns `Parquet v2 footer size ... exceeds metadata limit ...`. Supports dynamic configuration. Increase it within your memory budget for valid files with large footers.
* Default value: 268435456 (256 MiB)

#### `fragment_mgr_asynic_work_pool_queue_size`

* Description: The upper limit of asynic work that can be processed on a single node
* Default value: 4096

#### `fragment_mgr_asynic_work_pool_thread_num_min`

* Description: Number of threads to execute asynic work. By default, the minimum number of threads is 16.
* Default value: 16

#### `fragment_mgr_asynic_work_pool_thread_num_max`

* Description: Follow up asynic work create threads dynamically, with a maximum of 512 threads created.
* Default value: 512

#### `doris_scanner_row_num`

* Description: The maximum number of data rows returned by each scanning thread in a single execution
* Default value: 16384

#### `doris_scanner_row_bytes`

* Description: single read execute fragment row bytes
    - Note: If there are too many columns in the table, you can adjust this config if you encounter a `select *` stuck
* Default value: 10485760

#### `doris_scanner_thread_pool_queue_size`

* Type: int32
* Description: The queue length of the Scanner thread pool. In Doris' scanning tasks, each Scanner will be submitted as a thread task to the thread pool waiting to be scheduled, and after the number of submitted tasks exceeds the length of the thread pool queue, subsequent submitted tasks will be blocked until there is a empty slot in the queue.
* Default value: 102400

#### `doris_scanner_thread_pool_thread_num`

* Type: int32
* Description: The number of threads in the Scanner thread pool. In Doris' scanning tasks, each Scanner will be submitted as a thread task to the thread pool to be scheduled. This parameter determines the size of the Scanner thread pool.
* Default value: Depending on cpu cores. Equal to `max(48, 2 * num_of_cpu_cores)`

#### `doris_max_remote_scanner_thread_pool_thread_num`

* Type: int32
* Description: Max thread number of Remote scanner thread pool. Remote scanner thread pool is used for scan task of all external data sources.
* Default: 512

#### `exchg_node_buffer_size_bytes`

* Type: int32
* Description: The size of the Buffer queue of the ExchangeNode node, in bytes. After the amount of data sent from the Sender side is larger than the Buffer size of ExchangeNode, subsequent data sent will block until the Buffer frees up space for writing.
* Default value: 10485760

#### `doris_scan_range_max_mb`

* Type: int32
* Description: The maximum amount of data read by each OlapScanner.
* Default value: 1024

### compaction

#### `enable_compaction_task_tracker`

* Type: bool
* Description: Supported since versions 4.0.6 and 4.1.1. Controls whether the BE tracks compaction tasks. See [be_compaction_tasks](../system-tables/information_schema/be_compaction_tasks.md). Supports dynamic configuration.
* Default value: true

#### `compaction_task_tracker_max_records`

* Type: int32
* Description: Supported since versions 4.0.6 and 4.1.1. Number of completed compaction tasks each BE retains. A nonpositive value stops the BE from recording new history. This limit does not apply to active tasks. Supports dynamic configuration.
* Default value: 10000

#### `compaction_promotion_version_count`

* Type: int64
* Description: Applies only to Unique Key tables with Merge-on-Write enabled. Sets the version span at which cumulative compaction output is promoted to the base level. Since 4.2.0, the version span alone no longer triggers promotion by default. Supports dynamic configuration.
* Default value: 9223372036854775807 (1000 before 4.2.0)

#### `disable_auto_compaction`

* Type: bool
* Description: Whether disable automatic compaction task
  - Generally it needs to be turned off. When you want to manually operate the compaction task in the debugging or test environment, you can turn on the configuration.
* Default value: false

#### `enable_vertical_compaction`

* Type: bool
* Description: Whether to enable vertical compaction
* Default value: true

#### `vertical_compaction_num_columns_per_group`

* Type: int32
* Description: In vertical compaction, column number for every group
* Default value: 5

#### `vertical_compaction_max_row_source_memory_mb`

* Type: int32
* Description: In vertical compaction, max memory usage for row_source_buffer,The unit is MB.
* Default value: 200

#### `vertical_compaction_max_segment_size`

* Type: int32
* Description: In vertical compaction, max dest segment file size, The unit is m bytes.
* Default value: 268435456

#### `enable_ordered_data_compaction`

* Type: bool
* Description: Whether to enable ordered data compaction
* Default value: true

#### `ordered_data_compaction_min_segment_size`

* Type: int32
* Description: In ordered data compaction, min segment size for input rowset, The unit is m bytes.
* Default value: 10485760

#### `max_base_compaction_threads`

* Type: int32
* Description: The maximum of thread number in base compaction thread pool, -1 means one thread per disk.
* Default value: 4

#### `generate_compaction_tasks_interval_ms`

* Description: Minimal interval (ms) to generate compaction tasks
* Default value: 10 (ms)

#### `base_compaction_min_rowset_num`

* Description: One of the triggering conditions of BaseCompaction: The limit of the number of Cumulative files to be reached. After reaching this limit, BaseCompaction will be triggered
* Default value: 5

#### `base_compaction_min_data_ratio`

* Description: One of the trigger conditions of BaseCompaction: Cumulative file size reaches the proportion of Base file
* Default value: 0.3 (30%)

#### `total_permits_for_compaction_score`

* Type: int64
* Description: The upper limit of "permits" held by all compaction tasks. This config can be set to limit memory consumption for compaction.
* Default value: 10000
* Dynamically modifiable: Yes

#### `compaction_promotion_size_mbytes`

* Type: int64
* Description: The total disk size of the output rowset of cumulative compaction exceeds this configuration size, and the rowset will be used for base compaction. The unit is m bytes.
  - Generally, if the configuration is less than 2G, in order to prevent the cumulative compression time from being too long, resulting in the version backlog.
* Default value: 1024

#### `compaction_promotion_ratio`

* Type: double
* Description: When the total disk size of the cumulative compaction output rowset exceeds the configuration ratio of the base version rowset, the rowset will be used for base compaction.
  - Generally, it is recommended that the configuration should not be higher than 0.1 and lower than 0.02.
* Default value: 0.05

#### `compaction_promotion_min_size_mbytes`

* Type: int64
* Description: If the total disk size of the output rowset of the cumulative compaction is lower than this configuration size, the rowset will not undergo base compaction and is still in the cumulative compaction process. The unit is m bytes.
  - Generally, the configuration is within 512m. If the configuration is too large, the size of the early base version is too small, and base compaction has not been performed.
* Default value: 128

#### `compaction_min_size_mbytes`

* Type: int64
* Description: When the cumulative compaction is merged, the selected rowsets to be merged have a larger disk size than this configuration, then they are divided and merged according to the level policy. When it is smaller than this configuration, merge directly. The unit is m bytes.
  - Generally, the configuration is within 128m. Over configuration will cause more cumulative compaction write amplification.
* Default value: 64

#### `default_rowset_type`

* Type: string
* Description: Identifies the storage format selected by BE by default. The configurable parameters are: "**ALPHA**", "**BETA**". Mainly play the following two roles
  - When the storage_format of the table is set to Default, select the storage format of BE through this configuration.
  - Select the storage format of when BE performing Compaction
* Default value: BETA

#### `cumulative_compaction_min_deltas`

* Description: Cumulative compaction strategy: the minimum number of incremental files
* Default value: 5

#### `cumulative_compaction_max_deltas`

* Description: Cumulative compaction strategy: the maximum number of incremental files
* Default value: 1000

#### `base_compaction_trace_threshold`

* Type: int32
* Description: Threshold to logging base compaction's trace information, in seconds
* Default value: 10

Base compaction is a long time cost background task, this configuration is the threshold to logging trace information. Trace information in log file looks like:

```
W0610 11:26:33.804431 56452 storage_engine.cpp:552] execute base compaction cost 0.00319222
BaseCompaction:546859:
  - filtered_rows: 0
   - input_row_num: 10
   - input_rowsets_count: 10
   - input_rowsets_data_size: 2.17 KB
   - input_segments_num: 10
   - merge_rowsets_latency: 100000.510ms
   - merged_rows: 0
   - output_row_num: 10
   - output_rowset_data_size: 224.00 B
   - output_segments_num: 1
0610 11:23:03.727535 (+     0us) storage_engine.cpp:554] start to perform base compaction
0610 11:23:03.728961 (+  1426us) storage_engine.cpp:560] found best tablet 546859
0610 11:23:03.728963 (+     2us) base_compaction.cpp:40] got base compaction lock
0610 11:23:03.729029 (+    66us) base_compaction.cpp:44] rowsets picked
0610 11:24:51.784439 (+108055410us) compaction.cpp:46] got concurrency lock and start to do compaction
0610 11:24:51.784818 (+   379us) compaction.cpp:74] prepare finished
0610 11:26:33.359265 (+101574447us) compaction.cpp:87] merge rowsets finished
0610 11:26:33.484481 (+125216us) compaction.cpp:102] output rowset built
0610 11:26:33.484482 (+     1us) compaction.cpp:106] check correctness finished
0610 11:26:33.513197 (+ 28715us) compaction.cpp:110] modify rowsets finished
0610 11:26:33.513300 (+   103us) base_compaction.cpp:49] compaction finished
0610 11:26:33.513441 (+   141us) base_compaction.cpp:56] unused rowsets have been moved to GC queue
```

#### `cumulative_compaction_trace_threshold`

* Type: int32
* Description: Threshold to logging cumulative compaction's trace information, in seconds
  - Similar to `base_compaction_trace_threshold`.
* Default value: 2

#### `compaction_task_num_per_disk`

* Type: int32
* Description: The number of compaction tasks which execute in parallel for a disk(HDD).
* Default value: 4

#### `compaction_task_num_per_fast_disk`

* Type: int32
* Description: The number of compaction tasks which execute in parallel for a fast disk(SSD).
* Default value: 8

#### `cumulative_compaction_rounds_for_each_base_compaction_round`

* Type: int32
* Description: How many rounds of cumulative compaction for each round of base compaction when compaction tasks generation.
* Default value: 9

#### `max_cumu_compaction_threads`

* Type: int32
* Description: The maximum of thread number in cumulative compaction thread pool, -1 means one thread per disk.
* Default value: -1

#### `enable_segcompaction`

* Type: bool
* Description: Enable to use segment compaction during loading to avoid -238 error
* Default value: true

#### `segcompaction_batch_size`

* Type: int32
* Description: Segment compaction is triggered when the number of segments exceeds this threshold. This configuration also limits the maximum number of raw segments in a single segment compaction task.
* Default value: 10

#### `segcompaction_candidate_max_rows`

* Type: int32
* Description: Max row count allowed in a single source segment, bigger segments will be skipped.
* Default value: 1048576

#### `segcompaction_candidate_max_bytes`

* Type: int64
* Description: Max file size allowed in a single source segment, bigger segments will be skipped.
* Default value: 104857600

#### `segcompaction_task_max_rows`

* Type: int32
* Description: Max total row count allowed in a single segcompaction task.
* Default value: 1572864

#### `segcompaction_task_max_bytes`

* Type: int64
* Description: Max total file size allowed in a single segcompaction task.
* Default value: 157286400

#### `segcompaction_num_threads`

* Type: int32
* Description: Global segcompaction thread pool size.
* Default value: 5

#### `disable_compaction_trace_log`

* Type: bool
* Description: disable the trace log of compaction
  - If set to true, the `cumulative_compaction_trace_threshold` and `base_compaction_trace_threshold` won't work and log is disabled.
* Default value: true

#### `pick_rowset_to_compact_interval_sec`

* Type: int64
* Description: select the time interval in seconds for rowset to be compacted.
* Default value: 86400

#### `update_replica_infos_interval_seconds`

* Description: Minimal interval (s) to update peer replica infos
* Default value: 60 (s)

#### `cold_data_compaction_score_threshold`

* Type: int32
* Description: This configuration specifies the minimum compaction score threshold for cold data before triggering compaction. When the compaction score of cold data exceeds this threshold, compaction will be considered. Adjusting this value helps control the frequency and aggressiveness of compaction on cold data in remote storage. Supported since 3.1.3.
* Default value: 100

#### `cold_data_compaction_thread_num`

* Type: int32
* Description: The number of threads used for cold data compaction. This configuration controls the degree of parallelism for cold data compaction tasks. Increasing this value allows more compaction tasks on cold data to run simultaneously, which may improve throughput but also increase resource usage.
* Default value: 2

#### `cold_data_compaction_interval_sec`

* Type: int32
* Description: The time interval in seconds between triggers for cold data compaction. A shorter interval means compaction on cold data will be considered more frequently, potentially leading to faster cleanup but higher resource consumption.
* Default value: 1800 (seconds)

#### `enable_compaction_pause_on_high_memory`

* Type: bool
* Description: Whether to pause compaction tasks when process memory usage is high. Supports dynamic modification.
  - When enabled, the BE pauses compaction while memory is under pressure, prioritizing queries and loads.
  - However, pausing compaction makes tablets with a high compaction score even harder to merge, which reinforces the metadata and memory backlog it was meant to relieve. **Starting from version 4.0.8, the default value changed from `true` to `false`**, so compaction is no longer paused because of high memory by default.
  - Set it back to `true` to keep the old behavior.
* Default value: false (was true before 4.0.8)

### Load

#### `request_cdc_client_timeout_ms`

* Type: int32
* Description: CDC client request timeout in milliseconds. Supports dynamic configuration. Version 4.1.5 raises the default from `60000` to `120000` to allow slower CDC requests.
* Default value: 120000 (60000 before 4.1.5)

#### `enable_table_memtable_flush_backpressure`

* Type: bool
* Description: Added in version 4.1.4. Whether to block new writes to a table when too many of its MemTables on this BE are still waiting to be flushed. Used together with the FE configuration `enable_adaptive_random_bucket_load` to keep MemTables from piling up and inflating memory during adaptive random bucket loads.
* Default value: true

#### `table_memtable_flush_pending_count_limit`

* Type: int32
* Description: Added in version 4.1.4. The maximum number of MemTables of a single table that may be waiting to be flushed on this BE. Once the limit is exceeded, new writes are blocked until it drops below the limit. It only takes effect when `enable_table_memtable_flush_backpressure = true`.
* Default value: 10

#### `group_commit_max_wal_num_per_table`

* Type: int32
* Description: Added in version 4.1.4. The maximum number of Group Commit WAL files that may exist for a single table; `0` means no limit. When WAL replay keeps failing so that WALs accumulate beyond this limit, `async_mode` Group Commit loads for that table are rejected with an `EXCEEDED_LIMIT` error whose message looks like `Too many group commit async WALs for table ...`. The limit prevents WALs from growing without bound and filling up the disk.
* Default value: 10

#### `enable_stream_load_record`

* Type: bool
* Description:Whether to enable stream load record function, the default is false.
* Default value: false

#### `load_data_reserve_hours`

* Description: Used for mini load. The mini load data file will be deleted after this time
* Default value: 4 (h)

#### `push_worker_count_high_priority`

* Description: Import the number of threads for processing HIGH priority tasks
* Default value: 3

#### `push_worker_count_normal_priority`

* Description: Import the number of threads for processing NORMAL priority tasks
* Default value: 3

#### `enable_single_replica_load`

* Description: Whether to enable the single-copy data import function
* Default value: true

#### `load_error_log_reserve_hours`

* Description: The load error log will be deleted after this time
* Default value: 48 (h)

#### `load_error_log_limit_bytes`

* Description: The loading error logs larger than this value will be truncated
* Default value: 209715200 (byte)

#### `load_process_max_memory_limit_percent`

* Description: The percentage of the upper memory limit occupied by all imported threads on a single node, the default is 50%
  - Set these default values very large, because we don't want to affect load performance when users upgrade Doris. If necessary, the user should set these configurations correctly
* Default value: 50 (%)

#### `load_process_soft_mem_limit_percent`

* Description: The soft limit refers to the proportion of the load memory limit of a single node. For example, the load memory limit for all load tasks is 20GB, and the soft limit defaults to 50% of this value, that is, 10GB. When the load memory usage exceeds the soft limit, the job with the largest memory consumption will be selected to be flushed to release the memory space, the default is 50%
* Default value: 50 (%)

#### `slave_replica_writer_rpc_timeout_sec`

* Type: int32
* Description: This configuration is mainly used to modify timeout of brpc between master replica and slave replica, used for single replica load.
* Default value: 60

#### `max_segment_num_per_rowset`

* Type: int32
* Description: Used to limit the number of segments in the newly generated rowset when importing. If the threshold is exceeded, the import will fail with error -238. Too many segments will cause compaction to take up a lot of memory and cause OOM errors.
* Default value: 200

#### `high_priority_flush_thread_num_per_store`

* Type: int32
* Description: The number of flush threads per store path allocated for the high priority import task.
* Default value: 1

#### `routine_load_consumer_pool_size`

* Type: int32
* Description: The number of caches for the data consumer used by the routine load.
* Default value: 10

#### `multi_table_batch_plan_threshold`

* Type: int32
* Description: For single-stream-multi-table load. When receive a batch of messages from kafka, if the size of batch is more than this threshold, we will request plans for all related tables.
* Default value: 200

#### `multi_table_max_wait_tables`

* Type: int32
* Description: Used in single-stream-multi-table load. When receiving a batch of messages from Kafka, if the size of the table wait for plan is more than this threshold, we will request plans for all related tables.The param is aimed to avoid requesting and executing too many plans at once. Performing small batch processing on multiple tables during the loaded process can reduce the pressure of a single RPC and improve the real-time processing of data.
* Default value: 5

#### `single_replica_load_download_num_workers`

* Type: int32
* Description:This configuration is mainly used to modify the number of http worker threads for segment download, used for single replica load. When the load concurrency increases, you can adjust this parameter to ensure that the Slave replica synchronizes data files from the Master replica timely. If needed, `webserver_num_workers` should also be increased for better IO performance.
* Default value: 64

#### `load_task_high_priority_threshold_second`

* Type: int32
* Description: When the timeout of an import task is less than this threshold, Doris will consider it to be a high priority task. High priority tasks use a separate pool of flush threads.
* Default: 120

#### `min_load_rpc_timeout_ms`

* Type: int32
* Description: The minimum timeout for each rpc in the load job.
* Default: 20

#### `kafka_api_version_request`

* Type: bool
* Description: If the dependent Kafka version is lower than 0.10.0.0, this value should be set to false.
* Default: true

#### `kafka_broker_version_fallback`

* Description: If the dependent Kafka version is lower than 0.10.0.0, the value set by the fallback version kafka_broker_version_fallback will be used if the value of kafka_api_version_request is set to false, and the valid values are: 0.9.0.x, 0.8.x.y.
* Default: 0.10.0

#### `max_consumer_num_per_group`

* Description: The maximum number of consumers in a data consumer group, used for routine load
* Default: 3

#### `streaming_load_max_mb`

* Type: int64
* Description: Limits the maximum request body size for a single Stream Load. JSON loads without `read_json_by_line=true` are also subject to `streaming_load_json_max_mb`.
  - Stream Load is generally suitable for loading data less than a few GB, not suitable for loading too large data.
* Default value: 102400 (MB)
* Dynamically modifiable: Yes

This is the source-code default; the effective value depends on the deployment configuration. Users with ADMIN_PRIV can run `SHOW BACKEND CONFIG LIKE 'streaming_load_max_mb';` to check the effective value on each BE. This parameter can be changed dynamically without restarting the BE. For managed cloud services, use the configuration mechanism provided by the service or contact the administrator to confirm or adjust the value.

**Version history:**

- In the 3.x series, the default for `streaming_load_max_mb` increased from 10240 MB (10 GB) to 102400 MB (100 GB) in Doris 3.0.2. Doris 3.0.0 and 3.0.1 use the 10 GB default.
- In the 2.1 series, the same change took effect in 2.1.7.
- Doris 4.x and dev retain the 100 GB default. The effective value depends on your deployment configuration.

#### `streaming_load_json_max_mb`

* Type: int64
* Description: it is used to limit the maximum amount of json data allowed in one Stream load. The unit is MB.
  - Some data formats, such as JSON, cannot be split. Doris must read all the data into the memory before parsing can begin. Therefore, this value is used to limit the maximum amount of data that can be loaded in a single Stream load.
* Default value: 100
* Dynamically modifiable: Yes

#### `olap_table_sink_send_interval_microseconds`

* Description: While loading data, there's a polling thread keep sending data to corresponding BE from Coordinator's sink node. This thread will check whether there's data to send every `olap_table_sink_send_interval_microseconds` microseconds.
* Default value: 1000

#### `olap_table_sink_send_interval_auto_partition_factor`

* Description: If we load data to a table which enabled auto partition. the interval of `olap_table_sink_send_interval_microseconds` is too slow. In that case the real interval will multiply this factor.
* Default value: 0.001

#### `enable_group_commit_streamload_be_forward`

* Type: bool
* Description: Whether to enable Stream Load BE forwarding for Group Commit in compute-storage decoupled mode. Added in version 4.0.8 in the Doris 4.0 series and in version 4.1.4 in the 4.1 series. Supports dynamic modification.
  - This capability solves the problem where a load balancer randomly spreads Group Commit requests for the same table across different BEs, preventing effective batching: once enabled, the BE forwards the request to a single target BE.
  - **Starting from version 4.0.8, the BE endpoint `/api/{db}/{table}/_stream_load_forward` is gated by this configuration: when it is `false`, requests to that endpoint return `403 Forbidden` with `Stream load forward is disabled`; when it is `true`, requests to that endpoint must also pass authentication and require the global `LOAD` privilege.**
  - Deployments that rely on this forwarding must set the configuration to `true` on both FE and BE (see the FE configuration of the same name in [FE Configuration](./fe-config)).
* Default value: false

### Thread

#### `delete_worker_count`

* Description: Number of threads performing data deletion tasks
* Default value: 3

#### `clear_transaction_task_worker_count`

* Description: Number of threads used to clean up transactions
* Default value: 1

#### `clone_worker_count`

* Description: Number of threads used to perform cloning tasks
* Default value: 3

#### `be_service_threads`

* Type: int32
* Description: The number of execution threads of the thrift server service on BE which represents the number of threads that can be used to execute FE requests.
* Default value: 64

#### `download_worker_count`

* Description: The number of download threads.
* Default value: 1

#### `drop_tablet_worker_count`

* Description: Number of threads to delete tablet
* Default value: 3

#### `flush_thread_num_per_store`

* Description: The number of threads used to refresh the memory table per store
* Default value: 2

#### `publish_version_worker_count`

* Description: the count of thread to publish version
* Default value: 8

#### `upload_worker_count`

* Description: Maximum number of threads for uploading files
* Default value: 1

#### `webserver_num_workers`

* Description: Webserver default number of worker threads
* Default value: 48

#### `send_batch_thread_pool_thread_num`

* Type: int32
* Description: The number of threads in the SendBatch thread pool. In NodeChannels' sending data tasks, the SendBatch operation of each NodeChannel will be submitted as a thread task to the thread pool to be scheduled. This parameter determines the size of the SendBatch thread pool.
* Default value: 64

#### `send_batch_thread_pool_queue_size`

* Type: int32
* Description: The queue length of the SendBatch thread pool. In NodeChannels' sending data tasks,  the SendBatch operation of each NodeChannel will be submitted as a thread task to the thread pool waiting to be scheduled, and after the number of submitted tasks exceeds the length of the thread pool queue, subsequent submitted tasks will be blocked until there is a empty slot in the queue.
* Default value: 102400

#### `make_snapshot_worker_count`

* Description: Number of threads making snapshots
* Default value: 5

#### `release_snapshot_worker_count`

* Description: Number of threads releasing snapshots
* Default value: 5

### Memory

#### `madvise_huge_pages`

* Type: bool
* Description: Whether to use linux memory huge pages.
* Default value: false

#### `max_memory_sink_batch_count`

* Description: The maximum external scan cache batch count, which means that the cache max_memory_cache_batch_count * batch_size row, the default is 20, and the default value of batch_size is 1024, which means that 20 * 1024 rows will be cached
* Default value: 20

#### `memory_max_alignment`

* Description: Maximum alignment memory
* Default value: 16

#### `mmap_buffers`

* Description: Whether to use mmap to allocate memory
* Default value: false

#### `memtable_mem_tracker_refresh_interval_ms`

* Description: Interval in milliseconds between memtable flush mgr refresh iterations
* Default value: 100

#### `zone_map_row_num_threshold`

* Type: int32
* Description: If the number of rows in a page is less than this value, no zonemap will be created to reduce data expansion
* Default value: 20

#### `memory_mode`

* Type: string
* Description: Control gc of tcmalloc, in performance mode Doris releases memory of tcmalloc cache when usage >= 90% * mem_limit, otherwise, doris releases memory of tcmalloc cache when usage >= 50% * mem_limit;
* Default value: performance

#### `max_sys_mem_available_low_water_mark_bytes`

* Type: int64
* Description: The maximum low water mark of the system `/proc/meminfo/MemAvailable`, Unit byte, default 1.6G, actual low water mark=min(1.6G, MemTotal * 10%), avoid wasting too much memory on machines with large memory larger than 16G. Turn up max. On machines with more than 16G memory, more memory buffers will be reserved for Full GC. Turn down max. will use as much memory as possible.
* Default value: 1717986918

#### `memory_limitation_per_thread_for_schema_change_bytes`

* Description: Maximum memory allowed for a single schema change task
* Default value: 2147483648 (2GB)

#### `mem_tracker_consume_min_size_bytes`

* Type: int32
* Description: The minimum length of TCMalloc Hook when consume/release MemTracker. Consume size smaller than this value will continue to accumulate to avoid frequent calls to consume/release of MemTracker. Decreasing this value will increase the frequency of consume/release. Increasing this value will cause MemTracker statistics to be inaccurate. Theoretically, the statistical value of a MemTracker differs from the true value = ( mem_tracker_consume_min_size_bytes * the number of BE threads where the MemTracker is located).
* Default value: 1,048,576

#### `min_buffer_size`

* Description: Minimum read buffer size
* Default value: 1024 (byte)

#### `write_buffer_size`

* Description: The size of the buffer before flashing
  - Imported data is first written to a memory block on the BE, and only written back to disk when this memory block reaches the threshold. The default size is 200MB. too small a threshold may result in a large number of small files on the BE. This threshold can be increased to reduce the number of files. However, too large a threshold may cause RPC timeouts
* Default value: 209,715,200

#### `remote_storage_read_buffer_mb`

* Type: int32
* Description: The cache size used when reading files on hdfs or object storage.
  - Increasing this value can reduce the number of calls to read remote data, but it will increase memory overhead.
* Default value: 16 (MB)

#### `file_cache_type`

* Type: string
* Description: Type of cache file.`whole_file_cache`: download the entire segment file, `sub_file_cache`: the segment file is divided into multiple files by size. if set "", no cache, please set this parameter when caching is required.
* Default value: ""

#### `path_gc_check`

* Type：bool
* Description: Whether to enable the recycle scan data thread check
* Default：true

#### `path_gc_check_interval_second`

* Description: Recycle scan data thread check interval
* Default：86400 (s)

#### `path_gc_check_step`

* Default：1000

#### `path_gc_check_step_interval_ms`

* Default：10 (ms)

#### `scan_context_gc_interval_min`

* Description: This configuration is used for the context gc thread scheduling cycle. Note: The unit is minutes, and the default is 5 minutes
* Default：5

### Storage

#### `s3_client_http_scheme`

* Type: string
* Description: Since 4.2.0, the BE uses HTTPS by default for S3 endpoints without a scheme. Valid values are `http` and `https`. An explicit endpoint scheme takes precedence. Restart the BE after changing this setting.
* Default value: `https` (`http` before 4.2.0)

#### `enable_kuromoji_analyzer`

* Type: bool
* Description: Supported since versions 4.1.6 and 4.2.0. Enables the [Kuromoji Japanese analyzer](../../table-design/index/inverted-index/overview.md#kuromoji). Enable this setting on every BE that writes data, builds indexes, or runs queries using Kuromoji. Each BE must be able to load the dictionary from `${inverted_index_dict_path}/kuromoji`. Supports dynamic configuration.
* Default value: false

#### `enable_gram_index_regexp`

* Type: bool
* Description: Supported since version 4.2.0. Controls whether Doris tries to use a [Gram index (Experimental)](../../table-design/index/inverted-index/gram-index.md) to filter candidate rows for constant `LIKE` and `REGEXP` patterns. When disabled, Doris still evaluates the original expression. Supports dynamic configuration.
* Default value: true

#### `gram_index_max_candidate_ratio_bp`

* Type: int32
* Description: Supported since version 4.2.0. When a segment lacks a filtering budget based on term distribution, Doris skips Gram filtering if the fraction of candidate rows exceeds this threshold. Specify a nonnegative number of basis points. The default of 15 means 0.15%. Set to 0 to disable this check. Supports dynamic configuration.
* Default value: 15

#### `gram_index_candidate_ratio_min_rows`

* Type: int32
* Description: Supported since version 4.2.0. Minimum number of rows in a segment for the Gram candidate ratio check to apply. Specify a nonnegative integer. Set to 0 to apply the check regardless of segment size. Supports dynamic configuration.
* Default value: 65536

#### `enable_gram_index_adaptive_density`

* Type: bool
* Description: Supported since version 4.2.0. Estimates the density for a sparse Gram index from a sample of each segment during index construction. If disabled or if the sample is too small, Doris uses the tokenizer's `density` setting. This option has no effect in dense mode. Supports dynamic configuration.
* Default value: true

#### `gram_index_min_literal_bytes`

* Type: int32
* Description: Supported since version 4.2.0. Target minimum literal length in bytes when estimating Gram density. Specify a positive integer. Doris uses the larger of this value and the tokenizer's `max_gram`. Supports dynamic configuration.
* Default value: 12

#### `gram_index_density_coverage_permille`

* Type: int32
* Description: Supported since version 4.2.0. Target fraction of windows covered when estimating Gram density, in parts per thousand. Valid values range from 1 to 1000. The default of 950 means 95% coverage. Supports dynamic configuration.
* Default value: 950

#### `gram_index_density_sample_bytes`

* Type: int64
* Description: Supported since version 4.2.0. Number of bytes to sample per segment when estimating sparse Gram index density. Specify a nonnegative integer. The sample size includes per-row overhead. Supports dynamic configuration.
* Default value: 4194304

#### `inverted_index_skip_norms_for_variant`

* Type: bool
* Description: Supported since version 4.1.5. Supports dynamic configuration. Set to `true` to save storage by omitting norms by default for tokenized inverted indexes on VARIANT paths. In 4.1.5, `true` overrides even an explicit `"norms" = "true"`. Since versions 4.1.6 and 4.2.0, an explicit `norms` index property takes precedence. The BE setting applies only if you omit that property. Setting `"norms" = "false"` always omits norms. Ordinary column indexes are unaffected. BM25 `score()` calculations that depend on norms fail on tokenized indexes without them. See [Relevance Scoring](../../table-design/index/inverted-index/scoring.md).
* Default value: false

#### `default_num_rows_per_column_file_block`

* Type: int32
* Description: Configure how many rows of data are contained in a single RowBlock.
* Default value: 1024

#### `disable_storage_page_cache`

* Type: bool
* Description: Disable to use page cache for index caching, this configuration only takes effect in BETA storage format, usually it is recommended to false
* Default value: false

#### `disk_stat_monitor_interval`

* Description: Disk status check interval
* Default value: 5 (s)

#### `max_free_io_buffers`

* Description: For each io buffer size, the maximum number of buffers that IoMgr will reserve ranges from 1024B to 8MB buffers, up to about 2GB buffers.
* Default value: 128

#### `max_garbage_sweep_interval`

* Description: The maximum interval for disk garbage cleaning
* Default value: 3600 (s)

#### `max_percentage_of_error_disk`

* Type: int32
* Description: The storage engine allows the percentage of damaged hard disks to exist. After the damaged hard disk exceeds the changed ratio, BE will automatically exit.
* Default value: 0

#### `min_garbage_sweep_interval`

* Description: The minimum interval between disk garbage cleaning
* Default value: 180 (s)

#### `pprof_profile_dir`

* Description: pprof profile save directory
* Default value: ${DORIS_HOME}/log

#### `small_file_dir`

* Description: Save files downloaded by SmallFileMgr
* Default value: ${DORIS_HOME}/lib/small_file/

#### `user_function_dir`

* Description: udf function directory
* Default value: `${DORIS_HOME}/lib/udf`

#### `storage_flood_stage_left_capacity_bytes`

* Description: The min bytes that should be left of a data dir.
* Default value: 1073741824

#### `storage_flood_stage_usage_percent`

* Description: The storage_flood_stage_usage_percent and storage_flood_stage_left_capacity_bytes configurations limit the maximum usage of the capacity of the data directory.
* Default value: 90 (90%)

#### `storage_medium_migrate_count`

* Description: the count of thread to clone
* Default value: 1

#### `storage_page_cache_limit`

* Description: Cache for storage page size
* Default value: 20%

#### `storage_page_cache_shard_size`

* Description: Shard size of StoragePageCache, the value must be power of two. It's recommended to set it to a value close to the number of BE cores in order to reduce lock contentions.
* Default value: 16

#### `index_page_cache_percentage`

* Type: int32
* Description: Index page cache as a percentage of total storage page cache, value range is [0, 100]
* Default value: 10

#### `segment_cache_capacity`
* Type: int32
* Description: Max number of segment cache (the key is rowset id) entries. -1 is for backward compatibility as fd_number * 2/5.
* Default value: -1

#### `storage_strict_check_incompatible_old_format`

* Type: bool
* Description: Used to check incompatible old format strictly
* Default value: true
* Dynamically modify: false

#### `sync_tablet_meta`

* Description: Whether the storage engine opens sync and keeps it to the disk
* Default value: true

#### `pending_data_expire_time_sec`

* Description: The maximum duration of unvalidated data retained by the storage engine
* Default value: 1800 (s)

#### `ignore_rowset_stale_unconsistent_delete`

* Type: boolean
* Description:It is used to decide whether to delete the outdated merged rowset if it cannot form a consistent version path.
  - The merged expired rowset version path will be deleted after half an hour. In abnormal situations, deleting these versions will result in the problem that the consistent path of the query cannot be constructed. When the configuration is false, the program check is strict and the program will directly report an error and exit.When configured as true, the program will run normally and ignore this error. In general, ignoring this error will not affect the query, only when the merged version is dispatched by fe, -230 error will appear.
* Default value: false

#### `create_tablet_worker_count`

* Description: Number of worker threads for BE to create a tablet
* Default value: 3

#### `check_consistency_worker_count`

* Description: The number of worker threads to calculate the checksum of the tablet
* Default value: 1

#### `max_tablet_version_num`

* Type: int
* Description: Limit the number of versions of a single tablet. It is used to prevent a large number of version accumulation problems caused by too frequent import or untimely compaction. When the limit is exceeded, the import task will be rejected.
* Default value: 2000

#### `tablet_map_shard_size`

* Description: tablet_map_lock fragment size, the value is 2^n, n=0,1,2,3,4, this is for better tablet management
* Default value: 4

#### `tablet_meta_checkpoint_min_interval_secs`

* Description: TabletMeta Checkpoint 线程轮询的时间间隔
* Default value: 600 (s)

#### `tablet_meta_checkpoint_min_new_rowsets_num`

* Description: The minimum number of Rowsets for storing TabletMeta Checkpoints
* Default value: 10

#### `tablet_rowset_stale_sweep_time_sec`

* Type: int64
* Description: It is used to control the expiration time of cleaning up the merged rowset version. When the current time now() minus the max created rowset's create time in a version path is greater than tablet_rowset_stale_sweep_time_sec, the current path is cleaned up and these merged rowsets are deleted, the unit is second.
  - When writing is too frequent, Fe may not be able to query the merged version, resulting in a query -230 error. This problem can be avoided by increasing this parameter.
* Default value: 300

#### `tablet_writer_open_rpc_timeout_sec`

* Description: Update interval of tablet state cache
    - The RPC timeout for sending a Batch (1024 lines) during import. The default is 60 seconds. Since this RPC may involve writing multiple batches of memory, the RPC timeout may be caused by writing batches, so this timeout can be adjusted to reduce timeout errors (such as send batch fail errors). Also, if you increase the write_buffer_size configuration, you need to increase this parameter as well.
* Default value: 60

#### `tablet_writer_ignore_eovercrowded`

* Type: bool
* Description: Used to ignore brpc error '[E1011]The server is overcrowded' when writing data.
* Default value: false

#### `streaming_load_rpc_max_alive_time_sec`

* Description: The lifetime of TabletsChannel. If the channel does not receive any data at this time, the channel will be deleted.
* Default value: 1200

#### `alter_tablet_worker_count`

* Description: The number of threads making schema changes
* Default value: 3

#### `alter_index_worker_count`

* Description: The number of threads making index change
* Default value: 3

#### `ignore_load_tablet_failure`

* Type: bool
* Description: It is used to decide whether to ignore errors and continue to start be in case of tablet loading failure
* Default value: false

When BE starts, a separate thread will be started for each data directory to load the meta information of the tablet header. In the default configuration, if a data directory fails to load a tablet, the startup process will terminate. At the same time, it will be displayed in the ` be The following error message is seen in the INFO ` log:

```
load tablets from header failed, failed tablets size: xxx, path=xxx
```

Indicates how many tablets failed to load in the data directory. At the same time, the log will also contain specific information about the tablets that failed to load. At this time, manual intervention is required to troubleshoot the cause of the error. After troubleshooting, there are usually two ways to restore:
  - The tablet information cannot be repaired. If the other copies are normal, you can delete the wrong tablet with the `meta_tool` tool.
  - Set `ignore_load_tablet_failure` to true, BE will ignore these faulty tablets and start normally

#### `report_disk_state_interval_seconds`

* Description: The interval time for the agent to report the disk status to FE
* Default value: 60 (s)

#### `result_buffer_cancelled_interval_time`

* Description: Result buffer cancellation time
* Default value: 300 (s)

#### `snapshot_expire_time_sec`

* Description: Snapshot file cleaning interval.
* Default value:172800 (48 hours)

### Log

#### `sys_log_dir`

* Type: string
* Description: Storage directory of BE log data
* Default value: `${DORIS_HOME}/log`

#### `sys_log_level`

* Description: Log Level: INFO < WARNING < ERROR < FATAL
* Default value: INFO

#### `sys_log_roll_mode`

* Description: The size of the log split, one log file is split every 1G
* Default value: SIZE-MB-1024

#### `sys_log_roll_num`

* Description: Number of log files kept
* Default value: 10

#### `sys_log_verbose_level`

* Description: Log display level, used to control the log output at the beginning of VLOG in the code
* Default value: 10

#### `sys_log_verbose_modules`

* Description: Log printing module, writing olap will only print the log under the olap module
* Default value: empty

#### `aws_log_level`

* Type: int32
* Description: log level of AWS SDK,
  ```
     Off = 0,
     Fatal = 1,
     Error = 2,
     Warn = 3,
     Info = 4,
     Debug = 5,
     Trace = 6
  ```
* Default value: 3

#### `log_buffer_level`

* Description: The log flushing strategy is kept in memory by default
* Default value: empty

### Others

#### `enable_arrow_input_validation`

* Type: bool
* Description: Added in version 4.1.4. Whether to validate the Arrow input buffers before converting Arrow data into Doris internal columns. Enabling it prevents malformed Arrow data from crashing the BE, at the cost of a small amount of extra validation overhead.
* Default value: true

#### `report_tablet_interval_seconds`

* Description: The interval time for the agent to report the olap table to the FE
* Default value: 60 (s)

#### `report_task_interval_seconds`

* Description: The interval time for the agent to report the task signature to FE
* Default value: 10 (s)

#### `periodic_counter_update_period_ms`

* Description: Update rate counter and sampling counter cycle
* Default value: 500 (ms)

#### `enable_metric_calculator`

* Description: If set to true, the metric calculator will run to collect BE-related indicator information, if set to false, it will not run
* Default value: true

#### `enable_system_metrics`

* Description: User control to turn on and off system indicators.
* Default value: true

#### `enable_token_check`

* Description: Used for forward compatibility, will be removed later.
* Default value: true

#### `max_runnings_transactions_per_txn_map`

* Description: Max number of txns for every txn_partition_map in txn manager, this is a self protection to avoid too many txns saving in manager
* Default value: 2000

#### `max_download_speed_kbps`

* Description: Maximum download speed limit
* Default value: 50000 (kb/s)

#### `download_low_speed_time`

* Description: Download time limit
* Default value: 300 (s)

#### `download_low_speed_limit_kbps`

* Description: Minimum download speed
* Default value: 50 (KB/s)

#### `enable_batch_download`

* Description: Whether to download files in batch, it is recommended to open it when the binlog is enabled.
* Default value: false

#### `priority_queue_remaining_tasks_increased_frequency`

* Description: the increased frequency of priority for remaining tasks in BlockingPriorityQueue
* Default value: 512


#### `jdbc_drivers_dir`

* Description: Default dirs to put jdbc drivers.
* Default value: `${DORIS_HOME}/jdbc_drivers`

#### `enable_simdjson_reader`

* Description: Whether enable simdjson to parse json while stream load
* Default value: true

#### `user_files_secure_path`

* Description: The storage directory for files queried by `local` table valued functions.
* Default value: `${DORIS_HOME}`

#### `brpc_streaming_client_batch_bytes`

* Description: The batch size for sending data by brpc streaming client
* Default value: 262144

#### `grace_shutdown_wait_seconds`

* Description: In cloud native deployment scenario, BE will be add to cluster and remove from cluster very frequently. User's query will fail if there is a fragment is running on the shuting down BE. Users could use stop_be.sh --grace, then BE will wait all running queries to stop to avoiding running query failure, but if the waiting time exceed the limit, then be will exit directly. During this period, FE will not send any queries to BE and waiting for all running queries to stop.
* Default value: 120

#### `enable_java_support`

* Description: BE Whether to enable the use of java-jni. When enabled, mutual calls between c++ and java are allowed. Currently supports hudi, java-udf, jdbc, max-compute, paimon, preload, avro
* Default value: true

#### `group_commit_wal_path`

* The `WAL` directory of group commit.
* Default: A directory named `wal` is created under each directory of the `storage_root_path`. Configuration examples:
  ```
  group_commit_wal_path=/data1/storage/wal;/data2/storage/wal;/data3/storage/wal
  ```

### Compute and Storage Disaggregated Mode

#### `warm_up_rowset_state_gc_grace_period_seconds`

* Type: int64
* Description: Supported since versions 4.1.6 and 4.2.0. Supports dynamic configuration. Sets the minimum number of seconds from the start of a Rowset warmup before the BE can remove its status record. Background cleanup removes only completed records for Rowsets absent from local metadata. Retaining recent records prevents duplicate warmups when warmup precedes metadata synchronization. This setting does not change cached file expiration.
* Default value: 3600

#### `file_cache_background_lru_dump_tail_record_num`

* Type: int64
* Description: Since version 4.2.0, the BE no longer dumps the tail of the File Cache LRU queue by default. Set a positive value to specify how many records to save from the tail. Supports dynamic configuration.
* Default value: 0 (5000000 before 4.2.0)

#### `enable_cloud_make_rs_visible_on_be`

* Type: bool
* Description: Controls whether the BE processes tasks that make committed rowsets visible. Enabled by default since version 4.2.0. Check the FE setting `enable_notify_be_after_load_txn_commit` as well. Supports dynamic configuration.
* Default value: true (false before 4.2.0)

#### `cloud_mow_sync_rowsets_when_load_txn_begin`

* Type: bool
* Description: Controls whether the BE synchronizes rowsets when a load transaction starts for a Merge-on-Write table. Disabled by default since version 4.2.0. Supports dynamic configuration.
* Default value: false (true before 4.2.0)

#### `enable_cloud_single_rowset_compaction`

* Type: bool
* Description: Added in version 4.2.0. Allows the `size_based` policy to [compact a single rowset in groups](../trouble-shooting/compaction.md#compacting-a-single-rowset-in-groups-in-compute-storage-decoupled-mode) when its segments overlap. Supports dynamic configuration.
* Default value: false

#### `cloud_single_rowset_compaction_min_segments`

* Type: int32
* Description: Added in version 4.2.0. Minimum number of overlapping segments in a rowset for grouped compaction. For a rowset that has already been grouped, the BE counts groups instead of segments. Supports dynamic configuration.
* Default value: 512

#### `cloud_single_rowset_compaction_segment_group_size`

* Type: int32
* Description: Added in version 4.2.0. Maximum number of segments per group when compacting a single rowset. If the rowset already has groups, this limit counts existing groups. Grouping requires a value greater than 1. Supports dynamic configuration.
* Default value: 64

#### `deploy_mode`

* Default: ""

* Description:  The mode in which BE runs. `cloud` indicates the decoupled storage-compute mode.

#### `meta_service_endpoint`

Default: ""

* Description: Endpoints of the meta service should be specified in the format 'host1:port,host2:port'. This value is usually delivered by the FE to the BE by the heartbeat, no need to configure.

#### `enable_file_cache`

Default: true (enabled by default since version 4.1.5; previously false; always on in compute-storage decoupled mode).

* Description: Whether to use file cache. Changes require a BE restart. The session variable `enable_file_cache` must also be enabled. Version 4.1.5 changes both the BE configuration and the session variable defaults to `true`; check existing explicit configuration and persisted global variables separately.

#### `enable_ms_rpc_host_level_rate_limit_dry_run`

* Type: bool
* Description: Supported since version 4.1.5. Supports dynamic configuration. Evaluates host-level rate limiting for BE-to-Meta-Service RPCs without waiting. It is independent of `enable_ms_rpc_host_level_rate_limit`: evaluation runs even if that setting is `false`; when both are `true`, dry-run takes precedence. To enforce rate limiting, enable `enable_ms_rpc_host_level_rate_limit` and disable this setting.
* Default value: true

#### `enable_ms_backpressure_handling_dry_run`

* Type: bool
* Description: Supported since version 4.1.5. Supports dynamic configuration. Evaluates table-level adaptive rate limiting triggered by Meta Service `MS_BUSY` responses without waiting. It is independent of `enable_ms_backpressure_handling`; when both are `true`, dry-run takes precedence. To enforce table-level rate limiting, enable `enable_ms_backpressure_handling` and disable this setting.
* Default value: true

#### `cache_peer_read_failure_threshold`

* Type: int32
* Description: Supported since version 4.2.0. Supports dynamic configuration. Number of consecutive connection or RPC failures for a peer address that opens its circuit breaker. The effective minimum is `1`. This address-level state is shared by peer reads for different tablets, to avoid repeatedly connecting to an unreachable node.
* Default value: 3

#### `cache_peer_read_circuit_open_seconds`

* Type: int32
* Description: Supported since version 4.2.0. Supports dynamic configuration. Time in seconds during which an open peer circuit breaker rejects reads to that address. Negative values are treated as `0`. After this period, one recovery probe is allowed.
* Default value: 30

#### `delete_bitmap_store_v2_max_bytes_in_fdb`

* Type: int64
* Description: Maximum serialized size, in bytes, of a Delete Bitmap V2 stored directly in FDB in compute-storage decoupled mode. Supports dynamic configuration. Values above a nonnegative threshold are stored in an object storage file instead; a negative value disables this size-based spill. Version 4.1.5 raises the default from `1024` to `89000`, leaving room for extra message fields within a 90000-byte chunk.
* Default value: 89000 (1024 before 4.1.5)

#### `enable_remove_agg_pre_rowsets_delete_bitmap_by_keys`

* Type: bool
* Description: Supported since version 4.1.5. Supports dynamic configuration. When replacing aggregated historical Delete Bitmaps in compute-storage decoupled mode, deletes the records for the end version by key. Set to `false` to use range deletion. This only changes how the existing cleanup deletes records; it does not enable an additional cleanup task.
* Default value: true

#### `enable_remove_pre_rowsets_delete_bitmap_by_keys`

* Type: bool
* Description: Supported since version 4.1.5. Supports dynamic configuration. When cleaning up historical Delete Bitmaps within an aggregated range in compute-storage decoupled mode, deletes records by key from the start version (inclusive) to the end version (exclusive). Set to `false` to use range deletion. Existing cleanup switches and prerequisites still apply.
* Default value: true

#### `file_cache_path`

Default: [{"path":"${DORIS_HOME}/file_cache"}]
* Description: The disk paths and other parameters used for file cache, represented as an array, with one entry for each disk. The `path` specifies the disk path, and `total_size` limits the size of the cache; -1 or 0 will use the entire disk space.
* format: [{"path":"/path/to/file_cache","total_size":21474836480,{"path":"/path/to/file_cache2","total_size":21474836480}]

#### `enable_async_file_cache_write`

* Type: bool
* Description: Added in version 4.1.4. Whether to write the file cache asynchronously. When enabled, writing remote data back into the file cache is handed to a background thread pool instead of blocking the read path, which lowers cold-read latency.
* Default value: false

#### `async_file_cache_write_workers_per_disk`

* Type: int32
* Description: Added in version 4.1.4. The number of write threads used per cache disk when the file cache is written asynchronously. It only takes effect when `enable_async_file_cache_write = true`.
* Default value: 16

#### `async_file_cache_write_max_pending_bytes`

* Type: int64
* Description: Added in version 4.1.4. The maximum total size, in bytes, of data pending an asynchronous file cache write. Write-back requests beyond this limit are dropped, which does not affect query correctness but means the data is not cached. In 4.1.5 and 4.2.0, `-1` selects the larger of 1 GiB and 1% of the BE memory limit. An explicit limit must be positive. The limit covers both queued and running tasks and is divided equally among the cache instances that initialized successfully.
* Default value: -1

#### `enable_file_cache_write_from_s3_file_writer`

* Type: bool
* Description: Added in version 4.1.4. Whether to also write data into the local file cache while writing to object storage, so that freshly written data can be read from the cache directly.
* Default value: true

#### `enable_file_cache_write_index_file_only`

* Type: bool
* Description: Added in version 4.1.4. Whether to write only index files into the file cache. Enabling it keeps indexes resident in the cache first when cache space is limited.
* Default value: false

#### `enable_cache_read_from_peer`

* Type: bool
* Description: Master switch for peer cache read. When on, a local File Cache miss first tries to read the block from the File Cache of another BE (in the same compute group or another one) and falls back to object storage only if no BE has it. Same-group and cross-group peer reads are controlled together by this switch; cross-group reads cannot be turned off separately. Cross-group peer read is supported since version 4.2.0, which also removed the configuration item `cache_read_from_peer_expired_seconds`. See [Peer Cache Read](../../compute-storage-decoupled/file-cache/file-cache-peer-read).
* Default value: false (enable explicitly when needed)

#### `enable_peer_s3_race`

* Type: bool
* Description: Added in version 4.2.0. Whether a peer read races the object storage read, with the first result winning. When off, reads are sequential: peer candidates are tried one by one, and object storage is read only after all of them fail.
* Default value: true

#### `peer_race_hedge_delay_ms`

* Type: int32
* Description: Added in version 4.2.0. Head start given to the peer read during a race, in milliseconds. If the peer answers within it, the object storage read is not sent; `0` starts both reads at the same time.
* Default value: 20

#### `max_concurrent_peer_races`

* Type: int32
* Description: Added in version 4.2.0. Maximum number of concurrent peer-versus-object-storage races on one BE. Misses beyond this limit are read sequentially.
* Default value: 64

#### `peer_cache_fill_compute_group_id`

* Type: string
* Description: Added in version 4.2.0. Set on the BE that issues the read. ID of the compute group responsible for cross-group fills (the `compute_group_id` in the `Tag` column of `SHOW BACKENDS`, not the compute group name). When the chosen peer candidate belongs to this compute group, the request asks it to fetch the block from object storage and write it into its own File Cache if it does not have it. Empty means fills are not used.
* Default value: ""

#### `enable_peer_server_cache_fill`

* Type: bool
* Description: Added in version 4.2.0. Set on the BE that serves the cache. Whether to accept peer read requests that carry the fill flag. When off, blocks that are not cached locally are reported as not found and the requesting BE falls back to object storage.
* Default value: true

#### `peer_server_cache_fill_timeout_ms`

* Type: int32
* Description: Added in version 4.2.0. Maximum wait for one fill on the serving side, in milliseconds. On timeout the requesting BE falls back to object storage.
* Default value: 6000

#### `max_concurrent_peer_server_fills`

* Type: int32
* Description: Added in version 4.2.0. Maximum number of concurrent fills on the serving side. Fill requests beyond the limit are rejected and the requesting BE falls back to object storage.
* Default value: 32

#### `peer_rpc_failure_eviction_threshold`

* Type: int32
* Description: Added in version 4.2.0. A peer candidate is removed from the candidate list after this many consecutive RPC failures.
* Default value: 3

#### `peer_all_miss_cooldown_threshold`

* Type: int32
* Description: Added in version 4.2.0. Number of consecutive reads in which every peer candidate missed before the tablet enters a cooldown, during which reads go straight to object storage.
* Default value: 5

#### `peer_all_miss_cooldown_duration_s`

* Type: int64
* Description: Added in version 4.2.0. Length of the peer read cooldown, in seconds.
* Default value: 300

#### `peer_candidate_expiry_s`

* Type: int64
* Description: Added in version 4.2.0. Expiry of peer candidate entries, in seconds, measured from the last use. Expired entries are cleared from memory and fetched from FE again on the next miss.
* Default value: 3600

#### `peer_candidate_cleanup_interval_s`

* Type: int64
* Description: Added in version 4.2.0. Interval of the background job that clears expired peer candidates, in seconds.
* Default value: 3600

#### `peer_fetch_queue_timeout_ms`

* Type: int32
* Description: Added in version 4.2.0. Maximum time a peer read request may wait in the processing queue on the serving side, in milliseconds. Requests that wait longer are rejected so that the requesting BE falls back to object storage quickly.
* Default value: 100

#### `brpc_peer_fetch_pool_threads`

* Type: int32
* Description: Added in version 4.2.0. Size of the thread pool that handles peer read requests on the serving side, isolated from the thread pool of heavy RPCs such as loads. `-1` means `max(64, 2 × CPU cores)`. Not dynamically modifiable.
* Default value: -1

#### `brpc_peer_fetch_pool_max_queue_size`

* Type: int32
* Description: Added in version 4.2.0. Queue length of the peer read thread pool on the serving side. `-1` means `max(4096, 128 × CPU cores)`. Not dynamically modifiable.
* Default value: -1

#### `min_peer_race_s3_thread_num` / `max_peer_race_s3_thread_num`

* Type: int32
* Description: Added in version 4.2.0. Minimum / maximum number of threads in the pool that performs the object storage read on the requesting side during a peer-versus-object-storage race. Not dynamically modifiable.
* Default value: 0 / 32

#### `s3_get_requests_per_second_per_core` / `s3_put_requests_per_second_per_core`

* Type: int64
* Description: Added in version 4.1.4. The QPS limit for object storage GET / PUT requests, computed per CPU core. A negative value disables this mode and falls back to the legacy absolute token configuration; `0` means the QPS is not limited.
* Default value: -1

#### `s3_get_requests_per_second_max` / `s3_put_requests_per_second_max`

* Type: int64
* Description: Added in version 4.1.4. The hard upper bound on the GET / PUT QPS derived from the number of CPU cores. A value less than or equal to `0` means no upper bound.
* Default value: 0

#### `s3_get_bytes_per_second_per_core` / `s3_put_bytes_per_second_per_core`

* Type: int64
* Description: Added in version 4.1.4. The bandwidth limit for object storage GET / PUT, computed per CPU core (bytes per second per core). A value less than or equal to `0` means the bandwidth is not limited.
* Default value: -1

#### `s3_get_bytes_per_second_max` / `s3_put_bytes_per_second_max`

* Type: int64
* Description: Added in version 4.1.4. The hard upper bound, in bytes per second, on the GET / PUT bandwidth derived from the number of CPU cores. A value less than or equal to `0` means no upper bound.
* Default value: 0

#### `s3_rate_limiter_cpu_cores_override`

* Type: int32
* Description: Added in version 4.1.4. The number of CPU cores used to derive the rate limits above. A value less than or equal to `0` means the number of cores on the machine is detected automatically.
* Default value: 0

#### `s3_rate_limiter_log_interval`

* Type: int64
* Description: Added in version 4.1.4. The minimum interval, in milliseconds, between log entries printed when object storage rate limiting is triggered.
* Default value: 1000

#### `file_cache_mem_storage_shard_num`

* Type: int32
* Description: Added in version 4.1.4. The number of shards of the file cache memory storage, used to reduce lock contention under concurrent access.
* Default value: 1024

#### `time_series_max_tablet_version_num`

* Type: int
* Description: Limit the number of versions of a single tablet under the time-series compaction policy. It is used to prevent a large number of version accumulation problems caused by too frequent load or untimely compaction. When the limit is exceeded, the load task will be rejected.
* Default value: 20000
