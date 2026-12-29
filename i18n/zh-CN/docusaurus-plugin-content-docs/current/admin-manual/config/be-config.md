---
{
    "title": "BE 配置项",
    "language": "zh-CN",
    "toc_min_heading_level": 2,
    "toc_max_heading_level": 4,
    "description": "该文档主要介绍 BE 的相关配置项。"
}
---

<!-- Please sort the configuration alphabetically -->



该文档主要介绍 BE 的相关配置项。

BE 的配置文件 `be.conf` 通常存放在 BE 部署路径的 `conf/` 目录下。而在 0.14 版本中会引入另一个配置文件 `be_custom.conf`。该配置文件用于记录用户在运行时动态配置并持久化的配置项。

BE 进程启动后，会先读取 `be.conf` 中的配置项，之后再读取 `be_custom.conf` 中的配置项。`be_custom.conf` 中的配置项会覆盖 `be.conf` 中相同的配置项。

## 查看配置项

有两种方式能够查看 BE 配置项：

1. 通过 BE 前端页面查看

    在浏览器中打开 BE 前端页面：`http://be_host:be_webserver_port/varz`

2. 通过命令行查看

   可以在 MySQL 客户端中，通过以下命令查看 BE 的配置项，具体语法参照[SHOW-CONFIG](../../sql-manual/sql-statements/cluster-management/instance-management/SHOW-FRONTEND-CONFIG)：

    `SHOW BACKEND CONFIG;`

    结果中各列含义如下：

    1. BackendId: backend 节点 ID。
    2. Host: backend 节点 IP。
    3. Key: 配置项名称。
    4. Value: 配置项的值。
    5. Type: 配置项值类型，如整型、字符串。
    6. 是否可以动态配置。如果为 true，表示该配置项可以在运行时进行动态配置。如果 false，则表示该配置项只能在 `be.conf` 中配置并且重启 FE 后生效。

## 设置配置项

BE 的配置项有两种方式进行配置：

1. 静态配置

在 `conf/be.conf` 文件中添加和设置配置项。`be.conf` 中的配置项会在 BE 进行启动时被读取。没有在 `be.conf` 中的配置项将使用默认值。

2. 动态配置

BE 启动后，可以通过以下命令动态设置配置项。

  ```
  curl -X POST http://{be_ip}:{be_http_port}/api/update_config?{key}={value}
  ```

在 0.13 版本及之前，通过该方式修改的配置项将在 BE 进程重启后失效。在 0.14 及之后版本中，可以通过以下命令持久化修改后的配置。修改后的配置项存储在 `be_custom.conf` 文件中。

  ```
  curl -X POST http://{be_ip}:{be_http_port}/api/update_config?{key}={value}\&persist=true
  ```

## 应用举例

1. 静态方式修改 `max_base_compaction_threads`

通过在 `be.conf` 文件中添加：

`max_base_compaction_threads=5`

之后重启 BE 进程以生效该配置。

2. 动态方式修改 `streaming_load_max_mb`

BE 启动后，通过下面命令动态设置配置项 `streaming_load_max_mb`:

```bash
curl -X POST http://{be_ip}:{be_http_port}/api/update_config?streaming_load_max_mb=1024
```

返回值如下，则说明设置成功。

  ```
  {
      "status": "OK",
      "msg": ""
  }
  ```

BE 重启后该配置将失效。如果想持久化修改结果，使用如下命令：

  ```
  curl -X POST http://{be_ip}:{be_http_port}/api/update_config?streaming_load_max_mb=1024\&persist=true
  ```

## 配置项列表

### 服务

#### `bvar_max_dump_multi_dimension_metric_num`

* 类型：string
* 描述：自 4.1.5 版本起支持。`/brpc_metrics` 最多导出的多维 bvar 指标样本数。`0` 会禁用这类指标的导出；调整后需要重启 BE。
* 默认值：5000

#### `be_port`

* 类型：int32
* 描述：BE 上 Thrift Server 的端口号，用于接收来自 FE 的请求
* 默认值：9060

#### `heartbeat_service_port`

* 类型：int32
* 描述：BE 上心跳服务端口（Thrift），用于接收来自 FE 的心跳
* 默认值：9050

#### `webserver_port`

* 类型：int32
* 描述：BE 上的 HTTP Server 的服务端口
* 默认值：8040

#### `brpc_port`

* 类型：int32
* 描述：BE 上的 brpc 的端口，用于 BE 之间通讯
* 默认值：8060

#### `arrow_flight_sql_port`

* 类型：int32
* 描述：FE 上的 Arrow Flight SQL Server 的端口，用于从 Arrow Flight Client 和 BE 之间通讯
* 默认值：-1

#### `enable_https`

* 类型：bool
* 描述：是否支持 https. 如果是，需要在 be.conf 中配置`ssl_certificate_path`和`ssl_private_key_path`
* 默认值：false

#### `priority_networks`

* 描述：为那些有很多 ip 的服务器声明一个选择策略。请注意，最多应该有一个 ip 与此列表匹配。这是一个以分号分隔格式的列表，用 CIDR 表示法，例如 10.10.10.0/24，如果没有匹配这条规则的 ip，会随机选择一个。
* 默认值：空

#### `storage_root_path`

* 类型：string

* 描述：BE 数据存储的目录，多目录之间用英文状态的分号`;`分隔。可以通过路径区别存储目录的介质，HDD 或 SSD。可以添加容量限制在每个路径的末尾，通过英文状态逗号`,`隔开。如果用户不是 SSD 和 HDD 磁盘混合使用的情况，不需要按照如下示例一和示例二的配置方法配置，只需指定存储目录即可；也不需要修改 FE 的默认存储介质配置

  示例 1 如下：

  **注意：如果是 SSD 磁盘要在目录后面加上`.SSD`,HDD 磁盘在目录后面加`.HDD`**

  `storage_root_path=/home/disk1/doris.HDD;/home/disk2/doris.SSD;/home/disk2/doris`

  **说明**

    - /home/disk1/doris.HDD，表示存储介质是HDD;
    - /home/disk2/doris.SSD，表示存储介质是SSD；
    - /home/disk2/doris，存储介质默认为HDD

  示例 2 如下：

  **注意：不论 HHD 磁盘目录还是 SSD 磁盘目录，都无需添加后缀，storage_root_path 参数里指定 medium 即可**

  `storage_root_path=/home/disk1/doris,medium:hdd;/home/disk2/doris,medium:ssd`

  **说明**

    - /home/disk1/doris,medium:hdd，表示存储介质是HHD;
    - /home/disk2/doris,medium:ssd，表示存储介质是SSD;


* 默认值：${DORIS_HOME}/storage

#### `heartbeat_service_thread_count`

* 类型：int32
* 描述：执行 BE 上心跳服务的线程数，默认为 1，不建议修改
* 默认值：1

#### `ignore_broken_disk`

* 类型：bool
* 描述：当 BE 启动时，会检查``storage_root_path`` 配置下的所有路径。

  - `ignore_broken_disk=true`

  如果路径不存在或路径下无法进行读写文件 (坏盘)，将忽略此路径，如果有其他可用路径则不中断启动。

  - `ignore_broken_disk=false`

  如果路径不存在或路径下无法进行读写文件 (坏盘)，将中断启动失败退出。

* 默认值：false

#### `mem_limit`

* 类型：string
* 描述：限制 BE 进程使用服务器最大内存百分比。用于防止 BE 内存挤占太多的机器内存，该参数必须大于 0，当百分大于 100% 之后，该值会默认为 100%。
* 默认值：90%

#### `cluster_id`

* 类型：int32
* 描述：配置 BE 的所属于的集群 id。
  - 该值通常由 FE 通过心跳向 BE 下发，不需要额外进行配置。当确认某 BE 属于某一个确定的 Doris 集群时，可以进行配置，同时需要修改数据目录下的 cluster_id 文件，使二者相同。
* 默认值：-1

#### `custom_config_dir`

* 描述：配置 `be_custom.conf` 文件的位置。默认为 `conf/` 目录下。
  - 在某些部署环境下，`conf/`目录可能因为系统的版本升级被覆盖掉。这会导致用户在运行是持久化修改的配置项也被覆盖。这时，我们可以将 `be_custom.conf` 存储在另一个指定的目录中，以防止配置文件被覆盖。
* 默认值：空

#### `trash_file_expire_time_sec`

* 描述：回收站清理的间隔，24 个小时，当磁盘空间不足时，trash 下的文件保存期可不遵守这个参数
* 默认值：86400

#### `es_http_timeout_ms`

* 描述：通过 http 连接 ES 的超时时间，默认是 5 秒
* 默认值：5000 (ms)

#### `es_scroll_keepalive`

* 描述：es scroll keep-alive 保持时间，默认 5 分钟
* 默认值：5 (m)

#### `external_table_connect_timeout_sec`

* 类型：int32
* 描述：和外部表建立连接的超时时间。
* 默认值：5 秒

#### `pipeline_status_report_interval`

* 描述：配置文件报告之间的间隔；单位：秒
* 默认值：5

#### `brpc_max_body_size`

* 描述：这个配置主要用来修改 brpc 的参数 `max_body_size`。

  - 有时查询失败，在 BE 日志中会出现 `body_size is too large` 的错误信息。这可能发生在 SQL 模式为 multi distinct + 无 group by + 超过 1T 数据量的情况下。这个错误表示 brpc 的包大小超过了配置值。此时可以通过调大该配置避免这个错误。

#### `brpc_socket_max_unwritten_bytes`

* 描述：这个配置主要用来修改 brpc  的参数 `socket_max_unwritten_bytes`。

  - 有时查询失败，BE 日志中会出现 `The server is overcrowded` 的错误信息，表示连接上有过多的未发送数据。当查询需要发送较大的 bitmap 字段时，可能会遇到该问题，此时可能通过调大该配置避免该错误。

#### `transfer_large_data_by_brpc`

* 类型：bool
* 描述：该配置用来控制是否在 Tuple/Block data 长度大于 1.8G 时，将 protoBuf request 序列化后和 Tuple/Block data 一起嵌入到 controller attachment 后通过 http brpc 发送。为了避免 protoBuf request 的长度超过 2G 时的错误：Bad request, error_text=[E1003]Fail to compress request。在过去的版本中，曾将 Tuple/Block data 放入 attachment 后通过默认的 baidu_std brpc 发送，但 attachment 超过 2G 时将被截断，通过 http brpc 发送不存在 2G 的限制。
* 默认值：false（需要使用时显式开启）

#### `brpc_num_threads`

* 描述：该配置主要用来修改 brpc 中 bthreads 的数量。该配置的默认值被设置为 256。

  - 用户可以将该配置的值调大来获取更好的 QPS 性能。更多的信息可以参考 `https://github.com/apache/doris/blob/master/extension/DataX/doriswriter/doc/doriswriter.md`。
* 默认值：256

#### `thrift_rpc_timeout_ms`

* 描述：Thrift 默认超时时间
* 默认值：60000

#### `thrift_client_retry_interval_ms`

* 类型：int64
* 描述：用来为 be 的 thrift 客户端设置重试间隔，避免 FE 的 Thrift Server 发生雪崩问题，单位为 ms。
* 默认值：1000

#### `thrift_connect_timeout_seconds`

* 描述：默认 Thrift 客户端连接超时时间
* 默认值：3 (s)

#### `thrift_server_type_of_fe`

* 类型：string
* 描述：该配置表示 FE 的 Thrift 服务使用的服务模型，类型为 string, 大小写不敏感，该参数需要和 FE 的 thrift_server_type 参数的设置保持一致。目前该参数的取值有两个，`THREADED`和`THREAD_POOL`。

  - 若该参数为`THREADED`, 该模型为非阻塞式 I/O 模型，

  - 若该参数为`THREAD_POOL`, 该模型为阻塞式 I/O 模型。

#### `thrift_max_message_size`

默认值：100MB

Thrift 服务器接收请求消息的大小（字节数）上限。如果客户端发送的消息大小超过该值，那么 Thrift 服务器会拒绝该请求并关闭连接，这种情况下，client 会遇到错误：“connection has been closed by peer”，使用者可以尝试增大该参数以绕过上述限制。

#### `txn_commit_rpc_timeout_ms`

* 描述：txn 提交 rpc 超时
* 默认值：60000 (ms)

#### `txn_map_shard_size`

* 描述：txn_map_lock 分片大小，取值为 2^n，n=0,1,2,3,4。这是一项增强功能，可提高管理 txn 的性能
* 默认值：128

#### `txn_shard_size`

* 描述：txn_lock 分片大小，取值为 2^n，n=0,1,2,3,4，这是一项增强功能，可提高提交和发布 txn 的性能
* 默认值：1024

#### `unused_rowset_monitor_interval`

* 描述：清理过期 Rowset 的时间间隔
* 默认值：30 (s)

#### `max_client_cache_size_per_host`

* 描述：每个主机的最大客户端缓存数，BE 中有多种客户端缓存，但目前我们使用相同的缓存大小配置。如有必要，使用不同的配置来设置不同的客户端缓存。
* 默认值：10

#### `string_type_length_soft_limit_bytes`

* 类型：int32
* 描述：String 类型最大长度的软限，单位是字节
* 默认值：1048576

#### `big_column_size_buffer`

* 类型：int64
* 描述：当使用 odbc 外表时，如果 odbc 源表的某一列类型为 HLL, CHAR 或者 VARCHAR，并且列值长度超过该值，则查询报错'column value length longer than buffer length'. 可增大该值
* 默认值：65535

#### `small_column_size_buffer`

* 类型：int64
* 描述：当使用 odbc 外表时，如果 odbc 源表的某一列类型不是 HLL, CHAR 或者 VARCHAR，并且列值长度超过该值，则查询报错'column value length longer than buffer length'. 可增大该值
* 默认值：100

### ANN 索引

#### `ann_index_build_threads_per_task`

* 类型：int32
* 默认值：`-1`
* 是否支持动态修改：否
* 描述：4.1.6 / 4.2.0 起支持。指定每次 ANN 索引训练或添加向量时预留的 OpenMP 线程数。可设为正整数，或设为 `-1` 自动选择。BE 首次使用时检测到的可用 CPU 核数少于 32 时自动选择 1 个线程，否则选择 4 个。实际预留数不超过 `omp_threads_limit`。修改后需重启 BE。详见 [ANN 索引管理](../../table-design/index/vector-index/index-management.md#ann-build-threads)。

#### `enable_ann_index_empty_array`

* 类型：bool
* 默认值：false
* 是否支持动态修改：是
* 描述：自 4.2.1 版本起支持。允许向 `ARRAY<FLOAT> NOT NULL` 的 ANN 索引列写入空数组 `[]`。数据行保留，但空数组不生成 ANN 索引条目。非空向量仍须符合 `dim`，且不含 `NULL` 元素；不支持 SQL `NULL` 向量。此配置不控制标量距离函数的 NULL 返回规则。

所有 FE 和 BE 升级到 4.2.1 或更高版本后，再在所有 BE 上开启。写入空数组后，后续 compaction、索引重建和 Group Commit WAL 回放仍需要开启。关闭配置不会改变已有数据的读取，但后续写入或重建可能失败。不支持降级到不支持稀疏 ANN 行号的旧版本。查询及排序限制见[空向量与 NULL 距离](../../table-design/index/vector-index/overview.md#empty-vectors-and-null-distances)。

#### `ann_index_build_min_segment_rows`

* 类型：int64
* 默认值：0
* 是否支持动态修改：是
* 描述：构建 segment ANN 索引所需的最少非空向量数，必须大于等于 `0`。实际门槛为此值与算法最少训练样本数的较大值。`0` 表示不增加额外门槛，不会关闭算法自身的训练要求。自 4.2.1 版本起，包含数据行但全为空数组的 segment 会保存空索引，不受此门槛限制。详见 [ANN 索引管理](../../table-design/index/vector-index/index-management.md#empty-vectors-and-segment-indexes)。

### 查询

#### `spill_storage_type`

* 类型：string
* 默认值：`local`
* 是否支持动态修改：否
* 描述：自 4.2.1 起支持。`local` 将查询中间结果写入本地磁盘，`remote` 写入对象存储（仅限存算分离模式）。不能设为 `s3`。此项不代替会话变量 `enable_spill`。启用前请参阅[远端落盘](../workload-management/spill-disk.md#remote-spill)中的对象生命周期配置。

#### `spill_remote_storage_vault_id`

* 类型：string
* 默认值：空字符串
* 是否支持动态修改：否
* 描述：自 4.2.1 起支持。指定远端落盘使用的对象存储 Vault 的数字 ID，不是名称。留空时，启用 Storage Vault 的实例选择数字 ID 最大的对象存储 Vault，否则使用实例最新的对象存储。

#### `spill_storage_limit_bytes`

* 类型：int64
* 默认值：`0`
* 是否支持动态修改：是
* 描述：自 4.2.1 起支持。每个 BE 上的每个本地落盘路径和远端落盘存储分别应用此字节上限，不按查询或集群汇总。须为非负数，`0` 表示不设置额外上限。本地路径始终受 `spill_storage_limit` 限制，两个上限同时生效时取较小值。关闭分片文件时，文件尾部的元数据仍会计入用量，但写入时不检查上限，因此实际用量可能略高。

#### `spill_remote_max_inflight_upload_bytes`

* 类型：int64
* 默认值：`268435456`（256 MiB）
* 是否支持动态修改：是
* 描述：自 4.2.1 起支持。远端落盘上传队列的反压阈值（字节），须大于 `0`。BE 共享上传队列中等待上传的缓冲区估算总大小达到该值时，落盘写入器会等待。正在上传和仍在填充的缓冲区不计入，因此这不是内存硬上限。

#### `spill_remote_read_coalesce_bytes`

* 类型：int64
* 默认值：`8388608`（8 MiB）
* 是否支持动态修改：是
* 描述：自 4.2.1 起支持。一次远端读取可合并的相邻落盘数据块的字节上限，还受会话变量 `spill_buffer_size_bytes` 限制。须为非负数，`0` 表示关闭合并读取。单个大块或文件尾部的偏移量数组可能需要一次读取超过该上限的数据。

#### `enable_task_executor_in_internal_table`

* 类型：bool
* 描述：控制内表扫描是否使用 Task Executor。4.2.0 默认关闭，使用线程池调度。修改后需重启 BE。
* 默认值：false（4.1.5 为 true）

#### `enable_task_executor_in_external_table`

* 类型：bool
* 描述：控制外表扫描是否使用 Task Executor。4.2.0 默认关闭，使用线程池调度。修改后需重启 BE。
* 默认值：false（4.1.5 为 true）

#### `lookup_connection_cache_block_pool_size`

* 类型：int32
* 描述：4.2.0 新增。每个点查连接缓存条目保留的可复用结果块数。范围为 `1` 到 `32`。宽表、高连接数场景建议先使用默认值，避免预留过多内存。可动态修改。
* 默认值：1

#### `ignore_not_found_file_in_external_table`

* 类型：bool
* 描述：是否允许外表读取路径跳过不存在的文件，支持动态修改。自 4.1.5 版本起，Iceberg 已提交快照中的数据文件和删除文件不受此开关放宽：即使配置为 `true`，缺失文件仍会使查询报错，以避免静默返回不完整快照。
* 默认值：true


#### `parquet_metadata_size_limit`

* 类型：int64
* 描述：自 4.1.5 版本起支持。原生 Parquet V2 读取路径允许的序列化文件 Footer 元数据大小上限，单位为字节，必须大于 `0`。超过上限时返回 `Parquet v2 footer size ... exceeds metadata limit ...`。支持动态修改；遇到合法大 Footer 时可按内存预算适当提高该值。
* 默认值：268435456（256 MiB）

#### `fragment_mgr_asynic_work_pool_queue_size`

* 描述：单节点上异步任务的队列上限
* 默认值：4096

#### `fragment_mgr_asynic_work_pool_thread_num_min`

* 描述：处理异步任务的线程数，默认最小启动 16 个线程。
* 默认值：16

#### `fragment_mgr_asynic_work_pool_thread_num_max`

* 描述：根据后续任务动态创建线程，最大创建 512 个线程。
* 默认值：512

#### `doris_scanner_row_num`

* 描述：每个扫描线程单次执行最多返回的数据行数
* 默认值：16384

#### `doris_scanner_row_bytes`

* 描述：每个扫描线程单次执行最多返回的数据字节
  - 说明：如果表的列数太多，遇到 `select *` 卡主，可以调整这个配置
* 默认值：10485760

#### `doris_scanner_thread_pool_queue_size`

* 类型：int32
* 描述：Scanner 线程池的队列长度。在 Doris 的扫描任务之中，每一个 Scanner 会作为一个线程 Task 提交到线程池之中等待被调度，而提交的任务数目超过线程池队列的长度之后，后续提交的任务将阻塞直到队列之中有新的空缺。
* 默认值：102400

#### `doris_scanner_thread_pool_thread_num`

* 类型：int32
* 描述：Scanner 线程池线程数目。在 Doris 的扫描任务之中，每一个 Scanner 会作为一个线程 Task 提交到线程池之中等待被调度，该参数决定了 Scanner 线程池的大小。
* 默认值：取决于 CPU 核心数量。等于 `max(48, 2 * num_of_cpu_cores)`

#### `doris_max_remote_scanner_thread_pool_thread_num`

* 类型：int32
* 描述：Remote scanner thread pool 的最大线程数。Remote scanner thread pool 用于除内表外的所有 scan 任务的执行。
* 默认值：512

#### `exchg_node_buffer_size_bytes`

* 类型：int32
* 描述：ExchangeNode 节点 Buffer 队列的大小，单位为 byte。来自 Sender 端发送的数据量大于 ExchangeNode 的 Buffer 大小之后，后续发送的数据将阻塞直到 Buffer 腾出可写入的空间。
* 默认值：10485760

#### `doris_scan_range_max_mb`

* 类型：int32
* 描述：每个 OlapScanner 读取的最大数据量
* 默认值：1024

### compaction

#### `enable_compaction_task_tracker`

* 类型：bool
* 描述：4.0.6 / 4.1.1 起支持。控制 BE 是否跟踪 Compaction 任务，可动态修改。详见 [be_compaction_tasks](../system-tables/information_schema/be_compaction_tasks.md)。
* 默认值：true

#### `compaction_task_tracker_max_records`

* 类型：int32
* 描述：4.0.6 / 4.1.1 起支持。每个 BE 保留的已结束 Compaction 任务数，可动态修改。非正值停止保留新的历史记录，不限制活跃任务数。
* 默认值：10000

#### `compaction_promotion_version_count`

* 类型：int64
* 描述：只适用于 Unique Key Merge-on-Write 表。控制是否按版本跨度将 Cumulative Compaction 的输出提升到 Base 层。4.2.0 起默认不按版本跨度触发。可动态修改。
* 默认值：9223372036854775807（4.2.0 之前为 1000）

#### `disable_auto_compaction`

* 类型：bool
* 描述：关闭自动执行 compaction 任务
  - 一般需要为关闭状态，当调试或测试环境中想要手动操作 compaction 任务时，可以对该配置进行开启
* 默认值：false

#### `enable_vertical_compaction`

* 类型：bool
* 描述：是否开启列式 compaction
* 默认值：true

#### `vertical_compaction_num_columns_per_group`

* 类型：int32
* 描述：在列式 compaction 中，组成一个合并组的列个数
* 默认值：5

#### `vertical_compaction_max_row_source_memory_mb`

* 类型：int32
* 描述：在列式 compaction 中，row_source_buffer 能使用的最大内存，单位是 MB。
* 默认值：200

#### `vertical_compaction_max_segment_size`

* 类型：int32
* 描述：在列式 compaction 中，输出的 segment 文件最大值，单位是 m 字节。
* 默认值：1073741824

#### `enable_ordered_data_compaction`

* 类型：bool
* 描述：是否开启有序数据的 compaction
* 默认值：true

#### `ordered_data_compaction_min_segment_size`

* 类型：int32
* 描述：在有序数据 compaction 中，满足要求的最小 segment 大小，单位是 m 字节。
* 默认值：10485760

#### `segments_key_bounds_truncation_threshold`

* 类型：int32
* 描述：Segment 中存储的 key bounds（每个 segment 的最小/最大 key）的截断长度阈值。`-1` 表示不截断；设置为正值时，超过该长度的 key bounds 将被截断，以减小元数据体积。注意：一旦该功能被启用过（设置为非 `-1`），集群将不再支持降级以及备份恢复。支持动态修改。自 4.0.6 版本起，默认值由 `-1` 调整为 `36`。
* 默认值：36

#### `max_base_compaction_threads`

* 类型：int32
* 描述：Base Compaction 线程池中线程数量的最大值，-1 表示每个磁盘一个线程。
* 默认值：4

#### `generate_compaction_tasks_interval_ms`

* 描述：生成 compaction 作业的最小间隔时间
* 默认值：10（ms）

#### `base_compaction_min_rowset_num`

* 描述：BaseCompaction 触发条件之一：Cumulative 文件数目要达到的限制，达到这个限制之后会触发 BaseCompaction
* 默认值：5

#### `base_compaction_min_data_ratio`

* 描述：BaseCompaction 触发条件之一：Cumulative 文件大小达到 Base 文件的比例。
* 默认值：0.3（30%）

#### `total_permits_for_compaction_score`

* 类型：int64
* 描述：被所有的 compaction 任务所能持有的 "permits" 上限，用来限制 compaction 占用的内存。
* 默认值：10000
* 可动态修改：是

#### `compaction_promotion_size_mbytes`

* 类型：int64
* 描述：cumulative compaction 的输出 rowset 总磁盘大小超过了此配置大小，该 rowset 将用于 base compaction。单位是 m 字节。
  - 一般情况下，配置在 2G 以内，为了防止 cumulative compaction 时间过长，导致版本积压。
* 默认值：1024

#### `compaction_promotion_ratio`

* 类型：double
* 描述：cumulative compaction 的输出 rowset 总磁盘大小超过 base 版本 rowset 的配置比例时，该 rowset 将用于 base compaction。
  - 一般情况下，建议配置不要高于 0.1，低于 0.02。
* 默认值：0.05

#### `compaction_promotion_min_size_mbytes`

* 类型：int64
* 描述：Cumulative compaction 的输出 rowset 总磁盘大小低于此配置大小，该 rowset 将不进行 base compaction，仍然处于 cumulative compaction 流程中。单位是 m 字节。
  - 一般情况下，配置在 512m 以内，配置过大会导致 base 版本早期的大小过小，一直不进行 base compaction。
* 默认值：128

#### `compaction_min_size_mbytes`

* 类型：int64
* 描述：cumulative compaction 进行合并时，选出的要进行合并的 rowset 的总磁盘大小大于此配置时，才按级别策略划分合并。小于这个配置时，直接执行合并。单位是 m 字节。
  - 一般情况下，配置在 128m 以内，配置过大会导致 cumulative compaction 写放大较多。
* 默认值：64

#### `default_rowset_type`

* 类型：string
* 描述：标识 BE 默认选择的存储格式，可配置的参数为："**ALPHA**", "**BETA**"。主要起以下两个作用
  - 当建表的 storage_format 设置为 Default 时，通过该配置来选取 BE 的存储格式。
  - 进行 Compaction 时选择 BE 的存储格式
* 默认值：BETA

#### `cumulative_compaction_min_deltas`

* 描述：cumulative compaction 策略：最小增量文件的数量
* 默认值：5

#### `cumulative_compaction_max_deltas`

* 描述：cumulative compaction 策略：最大增量文件的数量
* 默认值：1000

#### `base_compaction_trace_threshold`

* 类型：int32
* 描述：打印 base compaction 的 trace 信息的阈值，单位秒
* 默认值：10

base compaction 是一个耗时较长的后台操作，为了跟踪其运行信息，可以调整这个阈值参数来控制 trace 日志的打印。打印信息如下：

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

* 类型：int32
* 描述：打印 cumulative compaction 的 trace 信息的阈值，单位秒
  - 与 base_compaction_trace_threshold 类似。
* 默认值：2

#### `compaction_task_num_per_disk`

* 类型：int32
* 描述：每个磁盘（HDD）可以并发执行的 compaction 任务数量。
* 默认值：4

#### `compaction_task_num_per_fast_disk`

* 类型：int32
* 描述：每个高速磁盘（SSD）可以并发执行的 compaction 任务数量。
* 默认值：8

#### `cumulative_compaction_rounds_for_each_base_compaction_round`

* 类型：int32
* 描述：Compaction 任务的生产者每次连续生产多少轮 cumulative compaction 任务后生产一轮 base compaction。
* 默认值：9

#### `max_cumu_compaction_threads`

* 类型：int32
* 描述：Cumulative Compaction 线程池中线程数量的最大值，-1 表示每个磁盘一个线程。
* 默认值：-1

#### `enable_segcompaction`

* 类型：bool
* 描述：在导入时进行 segment compaction 来减少 segment 数量，以避免出现写入时的 -238 错误
* 默认值：true

#### `segcompaction_batch_size`

* 类型：int32
* 描述：当 segment 数量超过此阈值时触发 segment compaction，该配置也限制了单个 segment compaction 任务中的最大原始 segment 数量。
* 默认值：10

#### `segcompaction_candidate_max_rows`

* 类型：int32
* 描述：segment compaction 任务中允许的单个原始 segment 行数，过大的 segment 将被跳过。
* 默认值：1048576

#### `segcompaction_candidate_max_bytes`

* 类型：int64
* 描述：segment compaction 任务中允许的单个原始 segment 大小（字节），过大的 segment 将被跳过。
* 默认值：104857600

#### `segcompaction_task_max_rows`

* 类型：int32
* 描述：单个 segment compaction 任务中允许的原始 segment 总行数。
* 默认值：1572864

#### `segcompaction_task_max_bytes`

* 类型：int64
* 描述：单个 segment compaction 任务中允许的原始 segment 总大小（字节）。
* 默认值：157286400

#### `segcompaction_num_threads`

* 类型：int32
* 描述：segment compaction 线程池大小。
* 默认值：5

#### `disable_compaction_trace_log`

* 类型：bool
* 描述：关闭 compaction 的 trace 日志
  - 如果设置为 true，`cumulative_compaction_trace_threshold` 和 `base_compaction_trace_threshold` 将不起作用。并且 trace 日志将关闭。
* 默认值：true

#### `pick_rowset_to_compact_interval_sec`

* 类型：int64
* 描述：选取 rowset 去合并的时间间隔，单位为秒
* 默认值：86400

#### `update_replica_infos_interval_seconds`

* 类型：int32
* 描述：更新 peer replica infos 的最小间隔时间
* 默认值：60（s）

#### `cold_data_compaction_score_threshold`

* 类型：int32
* 描述：该配置项指定触发冷数据 compaction 的最小 compaction 分数阈值。当冷数据的 compaction 分数超过该阈值时，会触发 compaction。调整该值有助于控制远程存储（如冷数据）上的 compaction 频率和激进程度。自 3.1.3 版本起支持。
* 默认值：100

#### `cold_data_compaction_thread_num`

* 类型：int32
* 描述：用于冷数据 compaction 的线程数。该配置项控制冷数据 compaction 任务的并发度，数值越大，同时进行的冷数据 compaction 任务越多，可以提升吞吐能力，但也会增加资源消耗。
* 默认值：2

#### `cold_data_compaction_interval_sec`

* 类型：int32
* 描述：触发冷数据 compaction 的时间间隔，单位为秒。间隔越短，冷数据 compaction 检查越频繁，有助于更快地清理冷数据，但也会消耗更多资源。
* 默认值：1800（秒）

#### `enable_compaction_pause_on_high_memory`

* 类型：bool
* 描述：进程内存使用率过高时，是否暂停 compaction 任务。支持动态修改。
  - 开启后，BE 在内存水位偏高时会暂停 compaction，以优先保障查询与导入。
  - 但暂停 compaction 会让 Compaction Score 高的 tablet 更难合并，反而加剧元数据与内存的积压，因此**自 4.0.8 版本起默认值由 `true` 调整为 `false`**，即默认不再因内存水位高而暂停 compaction。
  - 如需保留旧行为，可显式设置为 `true`。
* 默认值：false（4.0.8 之前为 true）

### 导入

#### `request_cdc_client_timeout_ms`

* 类型：int32
* 描述：CDC 客户端请求超时，单位为毫秒，支持动态修改。4.1.5 将默认值从 `60000` 调整为 `120000`，以容忍较慢的 CDC 请求。
* 默认值：120000（4.1.5 之前为 60000）

#### `enable_table_memtable_flush_backpressure`

* 类型：bool
* 描述：自 4.1.4 版本起新增。当同一张表在本 BE 上待 Flush 的 MemTable 数量过多时，是否阻塞该表的新写入。与 FE 配置 `enable_adaptive_random_bucket_load` 配合使用，避免自适应随机分桶导入时 MemTable 堆积导致内存膨胀。
* 默认值：true

#### `table_memtable_flush_pending_count_limit`

* 类型：int32
* 描述：自 4.1.4 版本起新增。单张表在本 BE 上待 Flush 的 MemTable 数量上限，超过后新的写入会被阻塞等待。仅在 `enable_table_memtable_flush_backpressure = true` 时生效。
* 默认值：10

#### `group_commit_max_wal_num_per_table`

* 类型：int32
* 描述：自 4.1.4 版本起新增。单张表允许存在的 Group Commit WAL 文件数量上限，取值为 `0` 表示不限制。当 WAL 回放持续失败导致 WAL 堆积并超过该上限时，该表的 `async_mode` Group Commit 导入会被拒绝，返回 `EXCEEDED_LIMIT` 错误，错误信息形如 `Too many group commit async WALs for table ...`。该限制用于避免 WAL 无限堆积占满磁盘。
* 默认值：10

#### `enable_stream_load_record`

* 类型：bool
* 描述：是否开启 stream load 操作记录，默认是不启用
* 默认值：false

#### `load_data_reserve_hours`

* 描述：用于 mini load。mini load 数据文件将在此时间后被删除
* 默认值：4（h）

#### `push_worker_count_high_priority`

* 描述：导入线程数，用于处理 HIGH 优先级任务
* 默认值：3

#### `push_worker_count_normal_priority`

* 描述：导入线程数，用于处理 NORMAL 优先级任务
* 默认值：3

#### `enable_single_replica_load`

* 描述：是否启动单副本数据导入功能
* 默认值：true

#### `load_error_log_reserve_hours`

* 描述：load 错误日志将在此时间后删除
* 默认值：48（h）

#### `load_error_log_limit_bytes`

* 描述：load 错误日志大小超过此值将被截断
* 默认值：209715200 (byte)

#### `load_process_max_memory_limit_percent`

* 描述：单节点上所有的导入线程占据的内存上限比例
  - 将这些默认值设置得很大，因为我们不想在用户升级 Doris 时影响负载性能。如有必要，用户应正确设置这些配置。
* 默认值：50（%）

#### `load_process_soft_mem_limit_percent`

* 描述：soft limit 是指站单节点导入内存上限的比例。例如所有导入任务导入的内存上限是 20GB，则 soft limit 默认为该值的 50%，即 10GB。导入内存占用超过 soft limit 时，会挑选占用内存最大的作业进行下刷以提前释放内存空间。
* 默认值：50（%）

#### `slave_replica_writer_rpc_timeout_sec`

* 类型：int32
* 描述：单副本数据导入功能中，Master 副本和 Slave 副本之间通信的 RPC 超时时间。
* 默认值：60

#### `max_segment_num_per_rowset`

* 类型：int32
* 描述：用于限制导入时，新产生的 rowset 中的 segment 数量。如果超过阈值，导入会失败并报错 -238。过多的 segment 会导致 compaction 占用大量内存引发 OOM 错误。
* 默认值：200

#### `high_priority_flush_thread_num_per_store`

* 类型：int32
* 描述：每个存储路径所分配的用于高优导入任务的 flush 线程数量。
* 默认值：1

#### `routine_load_consumer_pool_size`

* 类型：int32
* 描述：routine load 所使用的 data consumer 的缓存数量。
* 默认值：10

#### `multi_table_batch_plan_threshold`

* 类型：int32
* 描述：一流多表使用该配置，表示攒多少条数据再进行规划。过小的值会导致规划频繁，多大的值会增加内存压力和导入延迟。
* 默认值：200

#### `multi_table_max_wait_tables`

* 类型：int32
* 描述：一流多表使用该配置，如果等待执行的表的数量大于此阈值，将请求并执行所有相关表的计划。该参数旨在避免一次同时请求和执行过多的计划。将导入过程的多表进行小批处理，可以减少单次 rpc 的压力，同时可以提高导入数据处理的实时性。
* 默认值：5

#### `single_replica_load_download_num_workers`
* 类型：int32
* 描述：单副本数据导入功能中，Slave 副本通过 HTTP 从 Master 副本下载数据文件的工作线程数。导入并发增大时，可以适当调大该参数来保证 Slave 副本及时同步 Master 副本数据。必要时也应相应地调大`webserver_num_workers`来提高 IO 效率。
* 默认值：64

#### `load_task_high_priority_threshold_second`

* 类型：int32
* 描述：当一个导入任务的超时时间小于这个阈值是，Doris 将认为他是一个高优任务。高优任务会使用独立的 flush 线程池。
* 默认：120

#### `min_load_rpc_timeout_ms`

* 类型：int32
* 描述：load 作业中各个 rpc 的最小超时时间。
* 默认：20

#### `kafka_api_version_request`

* 类型：bool
* 描述：如果依赖的 kafka 版本低于 0.10.0.0, 该值应该被设置为 false。
* 默认：true

#### `kafka_broker_version_fallback`

* 描述：如果依赖的 kafka 版本低于 0.10.0.0, 当 kafka_api_version_request 值为 false 的时候，将使用回退版本 kafka_broker_version_fallback 设置的值，有效值为：0.9.0.x、0.8.x.y。
* 默认：0.10.0

#### `max_consumer_num_per_group`

* 描述：一个数据消费者组中的最大消费者数量，用于 routine load。
* 默认：3

#### `streaming_load_max_mb`

* 类型：int64
* 描述：限制单次 Stream Load 的最大请求体大小。未设置 `read_json_by_line=true` 的 JSON 导入还受 `streaming_load_json_max_mb` 限制。
  - Stream Load 一般适用于导入几个 GB 以内的数据，不适合导入过大的数据。
* 默认值：102400（MB）
* 可动态修改：是

以上为源码默认值，实际生效值以部署环境配置为准。具有 ADMIN_PRIV 权限的用户可通过 `SHOW BACKEND CONFIG LIKE 'streaming_load_max_mb';` 查看各 BE 的实际配置。该参数支持动态修改，无需重启 BE。托管云服务用户应通过服务提供的配置管理方式或联系管理员确认和调整配置。

**版本说明：**

- 在 3.x 系列中，`streaming_load_max_mb` 的默认值从 Doris 3.0.2 起由 10240 MB（10 GB）提高到 102400 MB（100 GB）；3.0.0 和 3.0.1 的默认值仍为 10 GB。
- 2.1 系列从 2.1.7 起进行相同调整。
- 4.x 和 dev 沿用 100 GB 的默认值。实际生效值以部署环境配置为准。

#### `streaming_load_json_max_mb`

* 类型：int64
* 描述：用于限制数据格式为 json 的一次 Stream load 导入中，允许的最大数据量。单位 MB。
  - 一些数据格式，如 JSON，无法进行拆分处理，必须读取全部数据到内存后才能开始解析，因此，这个值用于限制此类格式数据单次导入最大数据量。
* 默认值：100
* 可动态修改：是

#### `olap_table_sink_send_interval_microseconds`.

* 描述：数据导入时，Coordinator 的 sink 节点有一个轮询线程持续向对应 BE 发送数据。该线程将每隔 `olap_table_sink_send_interval_microseconds` 微秒检查是否有数据要发送。
* 默认值：1000

#### `olap_table_sink_send_interval_auto_partition_factor`.

* 描述：如果我们向一个启用了自动分区的表导入数据，那么 `olap_table_sink_send_interval_microseconds` 的时间间隔就会太慢。在这种情况下，实际间隔将乘以该系数。
* 默认值：0.001

#### `enable_group_commit_streamload_be_forward`

* 类型：bool
* 描述：是否开启存算分离模式下 Group Commit 的 Stream Load BE 转发能力。Doris 4.0 系列自 4.0.8 版本起新增，4.1 系列自 4.1.4 版本起新增。支持动态修改。
  - 该能力用于解决负载均衡器随机转发导致同一张表的 Group Commit 请求分散到不同 BE、无法有效攒批的问题：开启后 BE 会将请求转发到同一个 BE 节点。
  - **自 4.0.8 版本起，BE 上的 `/api/{db}/{table}/_stream_load_forward` 接口受该配置控制：配置为 `false` 时访问该接口会返回 `403 Forbidden`（提示 `Stream load forward is disabled`）；配置为 `true` 时访问该接口还需要通过认证，并要求全局 `LOAD` 权限。**
  - 依赖该转发能力的部署，需要在 FE 和 BE 上同时将该配置设置为 `true`（FE 侧同名配置见 [FE 配置项](./fe-config)）。
* 默认值：false

### 线程

#### `delete_worker_count`

* 描述：执行数据删除任务的线程数
* 默认值：3

#### `clear_transaction_task_worker_count`

* 描述：用于清理事务的线程数
* 默认值：1

#### `clone_worker_count`

* 描述：用于执行克隆任务的线程数
* 默认值：3

#### `be_service_threads`

* 类型：int32
* 描述：BE 上 Thrift Server Service 的执行线程数，代表可以用于执行 FE 请求的线程数。
* 默认值：64

#### `download_worker_count`

* 描述：下载线程数
* 默认值：1

#### `drop_tablet_worker_count`

* 描述：删除 tablet 的线程数
* 默认值：3

#### `flush_thread_num_per_store`

* 描述：每个 store 用于刷新内存表的线程数
* 默认值：2

#### `publish_version_worker_count`

* 描述：生效版本的线程数
* 默认值：8

#### `upload_worker_count`

* 描述：上传文件最大线程数
* 默认值：1

#### `webserver_num_workers`

* 描述：webserver 默认工作线程数
* 默认值：48

#### `send_batch_thread_pool_thread_num`

* 类型：int32
* 描述：SendBatch 线程池线程数目。在 NodeChannel 的发送数据任务之中，每一个 NodeChannel 的 SendBatch 操作会作为一个线程 Task 提交到线程池之中等待被调度，该参数决定了 SendBatch 线程池的大小。
* 默认值：64

#### `send_batch_thread_pool_queue_size`

* 类型：int32
* 描述：SendBatch 线程池的队列长度。在 NodeChannel 的发送数据任务之中，每一个 NodeChannel 的 SendBatch 操作会作为一个线程 Task 提交到线程池之中等待被调度，而提交的任务数目超过线程池队列的长度之后，后续提交的任务将阻塞直到队列之中有新的空缺。
* 默认值：102400

#### `make_snapshot_worker_count`

* 描述：制作快照的线程数
* 默认值：5

#### `release_snapshot_worker_count`

* 描述：释放快照的线程数
* 默认值：5

### 内存

#### `max_memory_sink_batch_count`

* 描述：最大外部扫描缓存批次计数，表示缓存 max_memory_cache_batch_count * batch_size row，默认为 20，batch_size 的默认值为 1024，表示将缓存 20 * 1024 行。
* 默认值：20

#### `memtable_mem_tracker_refresh_interval_ms`

* 描述：memtable 主动下刷时刷新内存统计的周期（毫秒）
* 默认值：100

#### `zone_map_row_num_threshold`

* 类型：int32
* 描述：如果一个 page 中的行数小于这个值就不会创建 zonemap，用来减少数据膨胀。
* 默认值：20

#### `memory_mode`

* 类型：string
* 描述：控制 tcmalloc 的回收。如果配置为 performance，内存使用超过 mem_limit 的 90% 时，doris 会释放 tcmalloc cache 中的内存，如果配置为 compact，内存使用超过 mem_limit 的 50% 时，doris 会释放 tcmalloc cache 中的内存。
* 默认值：performance

#### `max_sys_mem_available_low_water_mark_bytes`

* 类型：int64
* 描述：系统`/proc/meminfo/MemAvailable` 的最大低水位线，单位字节，默认 1.6G，实际低水位线=min(1.6G，MemTotal * 10%)，避免在大于 16G 的机器上浪费过多内存。调大 max，在大于 16G 内存的机器上，将为 Full GC 预留更多的内存 buffer；反之调小 max，将尽可能充分使用内存。
* 默认值：1717986918

#### `memory_limitation_per_thread_for_schema_change_bytes`

* 描述：单个 schema change 任务允许占用的最大内存。
* 默认值：2147483648 (2GB)

#### `mem_tracker_consume_min_size_bytes`

* 类型：int32
* 描述：TCMalloc Hook consume/release MemTracker 时的最小长度，小于该值的 consume size 会持续累加，避免频繁调用 MemTracker 的 consume/release，减小该值会增加 consume/release 的频率，增大该值会导致 MemTracker 统计不准，理论上一个 MemTracker 的统计值与真实值相差 = (mem_tracker_consume_min_size_bytes * 这个 MemTracker 所在的 BE 线程数)。
* 默认值：1048576

#### `min_buffer_size`

* 描述：最小读取缓冲区大小
* 默认值：1024 (byte)

#### `write_buffer_size`

* 描述：刷写前缓冲区的大小
  - 导入数据在 BE 上会先写入到一个内存块，当这个内存块达到阈值后才会写回磁盘。默认大小是 200MB。过小的阈值可能导致 BE 上存在大量的小文件。可以适当提高这个阈值减少文件数量。但过大的阈值可能导致 RPC 超时
* 默认值：209715200

#### `remote_storage_read_buffer_mb`

* 类型：int32
* 描述：读取 hdfs 或者对象存储上的文件时，使用的缓存大小。
  - 增大这个值，可以减少远端数据读取的调用次数，但会增加内存开销。
* 默认值：16MB

#### `path_gc_check`

* 类型：bool
* 描述：是否启用回收扫描数据线程检查
* 默认值：true

#### `path_gc_check_interval_second`

* 描述：回收扫描数据线程检查时间间隔
* 默认值：86400 (s)

#### `path_gc_check_step`

* 默认值：1000

#### `path_gc_check_step_interval_ms`

* 默认值：10 (ms)

#### `scan_context_gc_interval_min`

* 描述：此配置用于上下文 gc 线程调度周期
* 默认值：5 (分钟)

### 存储

#### `s3_client_http_scheme`

* 类型：string
* 描述：自 4.2.0 起，未显式指定协议的 S3 Endpoint 默认使用 HTTPS。可设为 `http` 或 `https`，已指定协议的地址不受影响。修改后需重启 BE。
* 默认值：`https`（4.2.0 之前为 `http`）

#### `enable_kuromoji_analyzer`

* 类型：bool
* 描述：自 4.1.6 / 4.2.0 起支持，可动态修改。启用 [Kuromoji 日文分词](../../table-design/index/inverted-index/overview.md#kuromoji)。参与写入、建索引和查询的 BE 都要开启，并能从 `${inverted_index_dict_path}/kuromoji` 加载词典。
* 默认值：false

#### `enable_gram_index_regexp`

* 类型：bool
* 描述：自 4.2.0 起支持，可动态修改。控制是否尝试用 [Gram 索引（Experimental）](../../table-design/index/inverted-index/gram-index.md) 过滤 `LIKE` 和 `REGEXP` 常量模式的候选行。关闭后仍按原始表达式匹配。
* 默认值：true

#### `gram_index_max_candidate_ratio_bp`

* 类型：int32
* 描述：自 4.2.0 起支持，可动态修改。当 Segment 没有可用的词项分布预算时，用候选行占比判断是否放弃 Gram 过滤。单位为基点，15 表示 0.15%。非负整数，0 关闭此比例检查。
* 默认值：15

#### `gram_index_candidate_ratio_min_rows`

* 类型：int32
* 描述：自 4.2.0 起支持，可动态修改。仅对行数达到此下限的 Segment 应用 Gram 候选行比例检查。非负整数，0 表示不限制最少行数。
* 默认值：65536

#### `enable_gram_index_adaptive_density`

* 类型：bool
* 描述：自 4.2.0 起支持，可动态修改。构建稀疏 Gram 索引时，按 Segment 的样本估算切分密度。关闭或样本不足时使用分词器配置的 `density`。不影响 dense 模式。
* 默认值：true

#### `gram_index_min_literal_bytes`

* 类型：int32
* 描述：自 4.2.0 起支持，可动态修改。估算 Gram 密度时希望覆盖的最短固定文本长度，单位为字节。取正整数，实际使用该值与分词器 `max_gram` 中的较大值。
* 默认值：12

#### `gram_index_density_coverage_permille`

* 类型：int32
* 描述：自 4.2.0 起支持，可动态修改。估算 Gram 密度时的目标窗口覆盖率，取值为 1 至 1000，单位为千分之一。950 表示目标覆盖率 95%。
* 默认值：950

#### `gram_index_density_sample_bytes`

* 类型：int64
* 描述：自 4.2.0 起支持，可动态修改。稀疏 Gram 索引每个 Segment 用于估算密度的采样字节预算，取非负整数。样本包含每行的管理开销。
* 默认值：4194304

#### `inverted_index_skip_norms_for_variant`

* 类型：bool
* 描述：自 4.1.5 起支持，可动态修改。设为 `true` 时，默认不为 VARIANT 路径上的分词倒排索引写入 Norms，以节省存储空间。4.1.5 中该配置会覆盖显式的 `"norms" = "true"`。自 4.1.6 / 4.2.0 起，索引显式指定的 `norms` 优先，仅在未指定时才使用此配置。普通列索引不受影响。显式设置 `"norms" = "false"` 始终省略 Norms。依赖 Norms 的 BM25 `score()` 无法在缺少 Norms 的分词索引上执行。详见[相关性评分](../../table-design/index/inverted-index/scoring.md)。
* 默认值：false

#### `default_num_rows_per_column_file_block`

* 类型：int32
* 描述：配置单个 RowBlock 之中包含多少行的数据。
* 默认值：1024

#### `disable_storage_page_cache`

* 类型：bool
* 描述：是否进行使用 page cache 进行 index 的缓存，该配置仅在 BETA 存储格式时生效
* 默认值：false

#### `disk_stat_monitor_interval`

* 描述：磁盘状态检查时间间隔。
* 默认值：5（s）

#### `max_garbage_sweep_interval`

* 描述：磁盘进行垃圾清理的最大间隔。
* 默认值：3600 (s)

#### `max_percentage_of_error_disk`

* 类型：int32
* 描述：存储引擎允许存在损坏硬盘的百分比，损坏硬盘超过改比例后，BE 将会自动退出。
* 默认值：0

#### `min_garbage_sweep_interval`

* 描述：磁盘进行垃圾清理的最小间隔
* 默认值：180 (s)

#### `pprof_profile_dir`

* 描述：pprof profile 保存目录。
* 默认值：${DORIS_HOME}/log

#### `small_file_dir`

* 描述：用于保存 SmallFileMgr 下载的文件的目录。
* 默认值：${DORIS_HOME}/lib/small_file/

#### `user_function_dir`

* 描述：udf 函数目录。
* 默认值：${DORIS_HOME}/lib/udf

#### `storage_flood_stage_left_capacity_bytes`

* 描述：数据目录应该剩下的最小存储空间，默认 1G。
* 默认值：1073741824


#### `storage_flood_stage_usage_percent`

* 描述：storage_flood_stage_usage_percent 和 storage_flood_stage_left_capacity_bytes 两个配置限制了数据目录的磁盘容量的最大使用。如果这两个阈值都达到，则无法将更多数据写入该数据目录。数据目录的最大已用容量百分比
* 默认值：90（90%）

#### `storage_medium_migrate_count`

* 描述：要克隆的线程数。
* 默认值：1

#### `storage_page_cache_limit`

* 描述：缓存存储页大小。
* 默认值：20%

#### `storage_page_cache_shard_size`

* 描述：StoragePageCache 的分片大小，值为 2^n (n=0,1,2,...)。建议设置为接近 BE CPU 核数的值，可减少 StoragePageCache 的锁竞争。
* 默认值：16

#### `index_page_cache_percentage`

* 类型：int32
* 描述：索引页缓存占总页面缓存的百分比，取值为[0, 100]。
* 默认值：10

#### `segment_cache_capacity`
* Type: int32
* Description: segment 元数据缓存（以 rowset id 为 key）的最大 rowset 个数。-1 代表向后兼容取值为 fd_number * 2/5
* Default value: -1

#### `storage_strict_check_incompatible_old_format`

* 类型：bool
* 描述：用来检查不兼容的旧版本格式时是否使用严格的验证方式。
  - 配置用来检查不兼容的旧版本格式时是否使用严格的验证方式，当含有旧版本的 `hdr` 格式时，使用严谨的方式时，程序会打出 `fatal log` 并且退出运行；否则，程序仅打印 `warn log`.
* 默认值：true
* 可动态修改：否

#### `sync_tablet_meta`

* 描述：存储引擎是否开 sync 保留到磁盘上
* 默认值：true

#### `pending_data_expire_time_sec`

* 描述：存储引擎保留的未生效数据的最大时长
* 默认值：1800 (s)

#### `create_tablet_worker_count`

* 描述：BE 创建 tablet 的工作线程数
* 默认值：3

#### `check_consistency_worker_count`

* 描述：计算 tablet 的校验和 (checksum) 的工作线程数
* 默认值：1

#### `max_tablet_version_num`

* 类型：int
* 描述：限制单个 tablet 最大 version 的数量。用于防止导入过于频繁，或 compaction 不及时导致的大量 version 堆积问题。当超过限制后，导入任务将被拒绝。
* 默认值：2000

#### `tablet_map_shard_size`

* 描述：tablet_map_lock 分片大小，值为 2^n, n=0,1,2,3,4，这是为了更好地管理 tablet
* 默认值：4

#### `tablet_meta_checkpoint_min_interval_secs`

* 描述：TabletMeta Checkpoint 线程轮询的时间间隔
* 默认值：600 (s)

#### `tablet_meta_checkpoint_min_new_rowsets_num`

* 描述：TabletMeta Checkpoint 的最小 Rowset 数目
* 默认值：10

#### `tablet_rowset_stale_sweep_time_sec`

* 类型：int64
* 描述：用来表示清理合并版本的过期时间，当当前时间 now() 减去一个合并的版本路径中 rowset 最近创建创建时间大于 tablet_rowset_stale_sweep_time_sec 时，对当前路径进行清理，删除这些合并过的 rowset, 单位为 s。
  - 当写入过于频繁，可能会引发 fe 查询不到已经合并过的版本，引发查询 -230 错误。可以通过调大该参数避免该问题。
* 默认值：300

#### `tablet_writer_open_rpc_timeout_sec`

* 描述：在远程 BE 中打开 tablet writer 的 rpc 超时。操作时间短，可设置短超时时间
  - 导入过程中，发送一个 Batch（1024 行）的 RPC 超时时间。默认 60 秒。因为该 RPC 可能涉及多个 分片内存块的写盘操作，所以可能会因为写盘导致 RPC 超时，可以适当调整这个超时时间来减少超时错误（如 send batch fail 错误）。同时，如果调大 write_buffer_size 配置，也需要适当调大这个参数
* 默认值：60

#### `tablet_writer_ignore_eovercrowded`

* 类型：bool
* 描述：写入时可忽略 brpc 的'[E1011]The server is overcrowded'错误。
  - 当遇到'[E1011]The server is overcrowded'的错误时，可以调整配置项`brpc_socket_max_unwritten_bytes`，但这个配置项不能动态调整。所以可通过设置此项为`true`来临时避免写失败。注意，此配置项只影响写流程，其他的 rpc 请求依旧会检查是否 overcrowded。
* 默认值：false

#### `streaming_load_rpc_max_alive_time_sec`

* 描述：TabletsChannel 的存活时间。如果此时通道没有收到任何数据，通道将被删除。
* 默认值：1200

#### `alter_tablet_worker_count`

* 描述：进行 schema change 的线程数
* 默认值：3

### `alter_index_worker_count`

* 描述：进行 index change 的线程数
* 默认值：3

#### `ignore_load_tablet_failure`

* 类型：bool
* 描述：用来决定在有 tablet 加载失败的情况下是否忽略错误，继续启动 be
* 默认值：false

BE 启动时，会对每个数据目录单独启动一个线程进行 tablet header 元信息的加载。默认配置下，如果某个数据目录有 tablet 加载失败，则启动进程会终止。同时会在 `be.INFO` 日志中看到如下错误信息：

```
load tablets from header failed, failed tablets size: xxx, path=xxx
```

表示该数据目录共有多少 tablet 加载失败。同时，日志中也会有加载失败的 tablet 的具体信息。此时需要人工介入来对错误原因进行排查。排查后，通常有两种方式进行恢复：

1. tablet 信息不可修复，在确保其他副本正常的情况下，可以通过 `meta_tool` 工具将错误的 tablet 删除。
2. 将 `ignore_load_tablet_failure` 设置为 true，则 BE 会忽略这些错误的 tablet，正常启动。

#### `report_disk_state_interval_seconds`

* 描述：代理向 FE 报告磁盘状态的间隔时间
* 默认值：60 (s)

#### `result_buffer_cancelled_interval_time`

* 描述：结果缓冲区取消时间
* 默认值：300 (s)

#### `snapshot_expire_time_sec`

* 描述：快照文件清理的间隔
* 默认值：172800 (48 小时)

### 日志

#### `sys_log_dir`

* 类型：string
* 描述：BE 日志数据的存储目录
* 默认值：${DORIS_HOME}/log

#### `sys_log_level`

* 描述：日志级别，INFO < WARNING < ERROR < FATAL
* 默认值：INFO

#### `sys_log_roll_mode`

* 描述：日志拆分的大小，每 1G 拆分一个日志文件
* 默认值：SIZE-MB-1024

#### `sys_log_roll_num`

* 描述：日志文件保留的数目
* 默认值：10

#### `sys_log_verbose_level`

* 描述：日志显示的级别，用于控制代码中 VLOG 开头的日志输出
* 默认值：10

#### `sys_log_verbose_modules`

* 描述：日志打印的模块，写 olap 就只打印 olap 模块下的日志
* 默认值：空

#### `aws_log_level`

* 类型：int32
* 描述：AWS SDK 的日志级别
  ```
     Off = 0,
     Fatal = 1,
     Error = 2,
     Warn = 3,
     Info = 4,
     Debug = 5,
     Trace = 6
  ```
* 默认值：3

#### `log_buffer_level`

* 描述：日志刷盘的策略，默认保持在内存中
* 默认值：空

### 其它

#### `enable_arrow_input_validation`

* 类型：bool
* 描述：自 4.1.4 版本起新增。在把 Arrow 数据转换为 Doris 内部列之前，是否校验 Arrow 输入缓冲区的合法性。开启后可以避免非法 Arrow 数据导致 BE 崩溃，代价是少量额外校验开销。
* 默认值：true

#### `report_tablet_interval_seconds`

* 描述：代理向 FE 报告 olap 表的间隔时间
* 默认值：60 (s)

#### `report_task_interval_seconds`

* 描述：代理向 FE 报告任务签名的间隔时间
* 默认值：10 (s)

#### `enable_metric_calculator`

* 描述：如果设置为 true，metric calculator 将运行，收集 BE 相关指标信息，如果设置成 false 将不运行
* 默认值：true

#### `enable_system_metrics`

* 描述：用户控制打开和关闭系统指标
* 默认值：true

#### `enable_token_check`

* 描述：用于向前兼容，稍后将被删除
* 默认值：true

#### `max_runnings_transactions_per_txn_map`

* 描述：txn 管理器中每个 txn_partition_map 的最大 txns 数，这是一种自我保护，以避免在管理器中保存过多的 txns
* 默认值：2000

#### `max_download_speed_kbps`

* 描述：最大下载速度限制
* 默认值：50000（kb/s）

#### `download_low_speed_time`

* 描述：下载时间限制
* 默认值：300 (s)

#### `download_low_speed_limit_kbps`

* 描述：下载最低限速
* 默认值：50 (KB/s)

#### `enable_batch_download`

* 描述：是否允许批量下载文件，建议只在开启 binlog 的情况下打开
* 默认值：false

#### `priority_queue_remaining_tasks_increased_frequency`

* 描述：BlockingPriorityQueue 中剩余任务的优先级频率增加
* 默认值:512

#### `jdbc_drivers_dir`

* 描述：存放 jdbc driver 的默认目录。
* 默认值：`${DORIS_HOME}/jdbc_drivers`

#### `enable_simdjson_reader`

* 描述：是否在导入 json 数据时用 simdjson 来解析。
* 默认值：true

#### `user_files_secure_path`

* 描述：`local` 表函数查询的文件的存储目录。
* 默认值：`${DORIS_HOME}`

#### `brpc_streaming_client_batch_bytes`

* 描述：brpc streaming 客户端发送数据时的攒批大小（字节）
* 默认值：262144

#### `grace_shutdown_wait_seconds`

* 描述：在云原生的部署模式下，为了节省资源一个 BE 可能会被频繁的加入集群或者从集群中移除。如果在这个 BE 上有正在运行的 Query，那么这个 Query 会失败。用户可以使用 stop_be.sh --grace 的方式来关闭一个 BE 节点，此时 BE 会等待当前正在这个 BE 上运行的所有查询都结束才会退出。同时，在这个时间范围内 FE 也不会分发新的 query 到这个机器上。如果超过 grace_shutdown_wait_seconds 这个阈值，那么 BE 也会直接退出，防止一些查询长期不退出导致节点没法快速下掉的情况。
* 默认值：120

#### `enable_java_support`

* 描述：BE 是否开启使用 java-jni，开启后允许 c++ 与 java 之间的相互调用。目前已经支持 hudi、java-udf、jdbc、max-compute、paimon、preload、avro
* 默认值：true

#### `group_commit_wal_path`

* 描述：Group Commit 存放 WAL 文件的目录，请参考 [Group Commit](../../data-operate/import/load-best-practices/group-commit-manual.md)
* 默认值：默认在用户配置的`storage_root_path`的各个目录下创建一个名为`wal`的目录。配置示例：
  ```
  group_commit_wal_path=/data1/storage/wal;/data2/storage/wal;/data3/storage/wal
  ```

### 存算分离模式

#### `warm_up_rowset_state_gc_grace_period_seconds`

* 类型：int64
* 描述：4.1.6 / 4.2.0 起支持，可动态修改。指定从 Rowset 预热开始到允许回收其状态记录的最短时间，单位为秒。后台清理时，只回收已结束且本地元数据中已找不到对应 Rowset 的记录。预热早于元数据同步时，保留近期记录可以避免重复预热。此项不控制缓存文件的过期时间。
* 默认值：3600

#### `file_cache_background_lru_dump_tail_record_num`

* 类型：int64
* 描述：自 4.2.0 起默认关闭 File Cache 的 LRU 队列尾部转储。正数指定要保留的尾部记录数。可动态修改。
* 默认值：0（4.2.0 之前为 5000000）

#### `enable_cloud_make_rs_visible_on_be`

* 类型：bool
* 描述：自 4.2.0 起默认开启。控制 BE 是否处理使已提交 Rowset 可见的任务。请同时核对 FE 的 `enable_notify_be_after_load_txn_commit`。可动态修改。
* 默认值：true（4.2.0 之前为 false）

#### `cloud_mow_sync_rowsets_when_load_txn_begin`

* 类型：bool
* 描述：自 4.2.0 起默认关闭。控制 Merge-on-Write 表在开始导入事务时是否同步 Rowset。可动态修改。
* 默认值：false（4.2.0 之前为 true）

#### `enable_cloud_single_rowset_compaction`

* 类型：bool
* 描述：4.2.0 新增。允许在 `size_based` 策略下对含重叠 Segment 的单个 Rowset 进行[分组 Compaction](../trouble-shooting/compaction.md#存算分离下单个-rowset-的分组-compaction)。可动态修改。
* 默认值：false

#### `cloud_single_rowset_compaction_min_segments`

* 类型：int32
* 描述：4.2.0 新增。单个 Rowset 至少包含这么多重叠单元才考虑分组 Compaction。首次按 Segment 数判断，已分组时按组数判断。可动态修改。
* 默认值：512

#### `cloud_single_rowset_compaction_segment_group_size`

* 类型：int32
* 描述：4.2.0 新增。单个 Rowset 分组 Compaction 每组最多包含的 Segment 数，已有分组时按组计。取值大于 1 时才能执行分组。可动态修改。
* 默认值：64

#### `deploy_mode`

* 默认值：""

* 描述：BE 运行的模式。`cloud` 表示算分离模式。

#### `meta_service_endpoint`

* 默认值：""

* 描述：Meta Service 的端点应以 'host1:port,host2:port' 的格式指定。该值通常由 FE 通过心跳传递给 BE，无需配置。

#### `enable_file_cache`

* 默认值：true（自 4.1.5 版本起默认开启，之前为 false；存算分离模式下始终开启）。

* 描述：是否使用文件缓存。此项需要重启 BE 生效；查询会话中的 `enable_file_cache` 也需开启。4.1.5 同时将 BE 配置和同名会话变量的默认值改为 `true`，已有显式配置和持久化的全局变量需单独检查。

#### `enable_ms_rpc_host_level_rate_limit_dry_run`

* 类型：bool
* 描述：自 4.1.5 版本起支持，支持动态修改。评估 BE 到 Meta Service 的主机级 RPC 限流，但不实际等待。它独立于 `enable_ms_rpc_host_level_rate_limit`：即使后者为 `false`，本项为 `true` 时也会评估；两者都为 `true` 时以观察模式为准。要实际限流，需要开启 `enable_ms_rpc_host_level_rate_limit` 并关闭本项。
* 默认值：true

#### `enable_ms_backpressure_handling_dry_run`

* 类型：bool
* 描述：自 4.1.5 版本起支持，支持动态修改。评估 Meta Service `MS_BUSY` 触发的表级自适应限流，但不实际等待。它独立于 `enable_ms_backpressure_handling`，两者都为 `true` 时以观察模式为准。要实际执行表级限流，需要开启 `enable_ms_backpressure_handling` 并关闭本项。
* 默认值：true

#### `cache_peer_read_failure_threshold`

* 类型：int32
* 描述：自 4.2.0 版本起支持，支持动态修改。对同一 Peer 地址连续发生连接或 RPC 失败后，打开地址级熔断器的阈值，实际至少为 `1`。该状态由不同 Tablet 的 Peer 读取共享，用于避免反复连接不可达节点。
* 默认值：3

#### `cache_peer_read_circuit_open_seconds`

* 类型：int32
* 描述：自 4.2.0 版本起支持，支持动态修改。地址级 Peer 读取熔断器打开后，拒绝向该地址发起读取的时间，单位为秒，负值按 `0` 处理；到期后允许一次恢复探测。
* 默认值：30

#### `delete_bitmap_store_v2_max_bytes_in_fdb`

* 类型：int64
* 描述：存算分离 Delete Bitmap V2 允许直接保存在 FDB 中的序列化大小阈值，单位为字节，支持动态修改。超过非负阈值时改写入对象存储文件；负值不按此阈值转存。4.1.5 将默认值从 `1024` 调整为 `89000`，为存储消息的额外字段预留空间，使其能够放入 90000 字节的分片。
* 默认值：89000（4.1.5 之前为 1024）

#### `enable_remove_agg_pre_rowsets_delete_bitmap_by_keys`

* 类型：bool
* 描述：自 4.1.5 版本起支持，支持动态修改。存算分离聚合替换历史 Delete Bitmap 时，对结束版本对应的记录按键删除；设为 `false` 使用范围删除。仅控制既有清理过程的删除方式，不开启额外清理任务。
* 默认值：true

#### `enable_remove_pre_rowsets_delete_bitmap_by_keys`

* 类型：bool
* 描述：自 4.1.5 版本起支持，支持动态修改。存算分离清理聚合范围内的历史 Delete Bitmap 时，对起始版本（含）至结束版本（不含）的记录按键删除；设为 `false` 使用范围删除。既有清理开关及适用条件仍生效。
* 默认值：true

#### `file_cache_path`

* 默认值： [{"path":"${DORIS_HOME}/file_cache"}]

* 描述：用于文件缓存的磁盘路径和其他参数，以数组形式表示，每个磁盘一个条目。`path` 指定磁盘路径，`total_size` 限制缓存的大小；-1 或 0 将使用整个磁盘空间。

* 格式： [{"path":"/path/to/file_cache","total_size":21474836480},{"path":"/path/to/file_cache2","total_size":21474836480}]

#### `enable_async_file_cache_write`

* 类型：bool
* 描述：自 4.1.4 版本起新增。是否异步写 File Cache。开启后，读远端数据时回写 File Cache 的动作会交给后台线程池执行，不再阻塞读路径，可以降低冷读延迟。
* 默认值：false

#### `async_file_cache_write_workers_per_disk`

* 类型：int32
* 描述：自 4.1.4 版本起新增。异步写 File Cache 时，每块缓存磁盘使用的写线程数。仅在 `enable_async_file_cache_write = true` 时生效。
* 默认值：16

#### `async_file_cache_write_max_pending_bytes`

* 类型：int64
* 描述：自 4.1.4 版本起新增。异步写 File Cache 的待写入数据总量上限，单位为字节。超过后新的回写请求会被丢弃（不影响查询正确性，只是不再写入缓存）。在 4.1.5 和 4.2.0 中，`-1` 表示取 1 GiB 和 BE 内存上限 1% 中的较大值。显式设置时必须为正数。该上限包含排队和正在执行的任务，由成功初始化的缓存实例均分。
* 默认值：-1

#### `enable_file_cache_write_from_s3_file_writer`

* 类型：bool
* 描述：自 4.1.4 版本起新增。写对象存储时，是否同时把数据写入本地 File Cache，使刚写入的数据可以直接命中缓存。
* 默认值：true

#### `enable_file_cache_write_index_file_only`

* 类型：bool
* 描述：自 4.1.4 版本起新增。是否只把索引文件写入 File Cache。开启后可以在缓存空间有限时优先保证索引常驻缓存。
* 默认值：false

#### `enable_cache_read_from_peer`

* 类型：bool
* 描述：Peer 读总开关。开启时，本地 File Cache 未命中先尝试从其他 BE（同计算组或其他计算组）的 File Cache 读取数据块，其他 BE 也没有时再回源对象存储。同计算组和跨计算组的 Peer 读由该开关一起控制，不能单独关闭跨计算组读取。自 4.2.0 版本起支持跨计算组 Peer 读，同时移除了配置项 `cache_read_from_peer_expired_seconds`。详见 [Peer 读](../../compute-storage-decoupled/file-cache/file-cache-peer-read)。
* 默认值：false（需要使用时显式开启）

#### `enable_peer_s3_race`

* 类型：bool
* 描述：自 4.2.0 版本起新增。Peer 读时是否与对象存储读取并发竞速，先返回者胜出。关闭后改为串行：先依次尝试 Peer 候选节点，全部失败再读对象存储。
* 默认值：true

#### `peer_race_hedge_delay_ms`

* 类型：int32
* 描述：自 4.2.0 版本起新增。竞速时给 Peer 读的先手时间，单位为毫秒。Peer 在该时间内返回则不再发起对象存储读取；取值为 `0` 表示两路同时发起。
* 默认值：20

#### `max_concurrent_peer_races`

* 类型：int32
* 描述：自 4.2.0 版本起新增。单个 BE 上同时进行的 Peer 与对象存储竞速数上限，超过后新的未命中请求退化为串行读取。
* 默认值：64

#### `peer_cache_fill_compute_group_id`

* 类型：string
* 描述：自 4.2.0 版本起新增。在发起读取的 BE 上配置，指定负责跨计算组回源填充的计算组 ID（`SHOW BACKENDS` 中 `Tag` 列的 `compute_group_id`，不是计算组名称）。当选中的 Peer 候选节点属于该计算组时，请求会要求对方在自身也未缓存时代为回源对象存储并写入其 File Cache。为空表示不使用回源填充。
* 默认值：""

#### `enable_peer_server_cache_fill`

* 类型：bool
* 描述：自 4.2.0 版本起新增。在提供缓存的 BE 上配置，是否接受带回源填充标记的 Peer 读请求。关闭后本机未缓存的数据块直接返回未找到，由请求方回退到对象存储。
* 默认值：true

#### `peer_server_cache_fill_timeout_ms`

* 类型：int32
* 描述：自 4.2.0 版本起新增。服务端一次回源填充的最长等待时间，单位为毫秒。超时后请求方回退到对象存储。
* 默认值：6000

#### `max_concurrent_peer_server_fills`

* 类型：int32
* 描述：自 4.2.0 版本起新增。服务端同时进行的回源填充数上限。超过后新的填充请求被直接拒绝，请求方回退到对象存储。
* 默认值：32

#### `peer_rpc_failure_eviction_threshold`

* 类型：int32
* 描述：自 4.2.0 版本起新增。某个 Peer 候选节点连续 RPC 失败达到该次数后被从候选列表中剔除。
* 默认值：3

#### `peer_all_miss_cooldown_threshold`

* 类型：int32
* 描述：自 4.2.0 版本起新增。某个 tablet 连续多少次"所有 Peer 候选节点都未命中"后进入冷却期，冷却期内直接读取对象存储。
* 默认值：5

#### `peer_all_miss_cooldown_duration_s`

* 类型：int64
* 描述：自 4.2.0 版本起新增。Peer 读冷却期的时长，单位为秒。
* 默认值：300

#### `peer_candidate_expiry_s`

* 类型：int64
* 描述：自 4.2.0 版本起新增。Peer 候选节点信息的过期时间，单位为秒，按最近一次使用时间计算。过期后从内存清理，下次未命中时重新向 FE 拉取。
* 默认值：3600

#### `peer_candidate_cleanup_interval_s`

* 类型：int64
* 描述：自 4.2.0 版本起新增。后台清理过期 Peer 候选节点的周期，单位为秒。
* 默认值：3600

#### `peer_fetch_queue_timeout_ms`

* 类型：int32
* 描述：自 4.2.0 版本起新增。服务端 Peer 读请求在处理队列中的最长等待时间，单位为毫秒。等待超过该时间的请求被拒绝，让请求方尽快回退到对象存储。
* 默认值：100

#### `brpc_peer_fetch_pool_threads`

* 类型：int32
* 描述：自 4.2.0 版本起新增。服务端处理 Peer 读请求的线程池大小，与导入等重负载 RPC 的线程池隔离。取值为 `-1` 表示使用 `max(64, 2 × CPU 核数)`。不支持动态修改。
* 默认值：-1

#### `brpc_peer_fetch_pool_max_queue_size`

* 类型：int32
* 描述：自 4.2.0 版本起新增。服务端 Peer 读线程池的队列长度。取值为 `-1` 表示使用 `max(4096, 128 × CPU 核数)`。不支持动态修改。
* 默认值：-1

#### `min_peer_race_s3_thread_num` / `max_peer_race_s3_thread_num`

* 类型：int32
* 描述：自 4.2.0 版本起新增。请求方在 Peer 与对象存储竞速时执行对象存储读取的线程池最小 / 最大线程数。不支持动态修改。
* 默认值：0 / 32

#### `s3_get_requests_per_second_per_core` / `s3_put_requests_per_second_per_core`

* 类型：int64
* 描述：自 4.1.4 版本起新增。按 CPU 核数计算的对象存储 GET / PUT 请求 QPS 限制（每核）。取值为负数表示不启用该方式，回退到旧的绝对令牌数配置；取值为 `0` 表示不限制 QPS。
* 默认值：-1

#### `s3_get_requests_per_second_max` / `s3_put_requests_per_second_max`

* 类型：int64
* 描述：自 4.1.4 版本起新增。由 CPU 核数推算出的 GET / PUT QPS 的硬上限。取值小于等于 `0` 表示不设上限。
* 默认值：0

#### `s3_get_bytes_per_second_per_core` / `s3_put_bytes_per_second_per_core`

* 类型：int64
* 描述：自 4.1.4 版本起新增。按 CPU 核数计算的对象存储 GET / PUT 带宽限制（每核字节数 / 秒）。取值小于等于 `0` 表示不限制带宽。
* 默认值：-1

#### `s3_get_bytes_per_second_max` / `s3_put_bytes_per_second_max`

* 类型：int64
* 描述：自 4.1.4 版本起新增。由 CPU 核数推算出的 GET / PUT 带宽硬上限，单位为字节 / 秒。取值小于等于 `0` 表示不设上限。
* 默认值：0

#### `s3_rate_limiter_cpu_cores_override`

* 类型：int32
* 描述：自 4.1.4 版本起新增。用于推算上述限流值的 CPU 核数。取值小于等于 `0` 时自动探测本机核数。
* 默认值：0

#### `s3_rate_limiter_log_interval`

* 类型：int64
* 描述：自 4.1.4 版本起新增。对象存储限流触发时打印日志的最小间隔，单位为毫秒。
* 默认值：1000

#### `file_cache_mem_storage_shard_num`

* 类型：int32
* 描述：自 4.1.4 版本起新增。File Cache 内存存储的分片数量，用于降低并发访问时的锁竞争。
* 默认值：1024

#### `time_series_max_tablet_version_num`

* 类型：int
* 描述：限制time series compaction 策略的 tablet 最大 version 的数量。用于防止导入过于频繁，或 compaction 不及时导致的大量 version 堆积问题。当超过限制后，导入任务将被拒绝。
* 默认值：20000
