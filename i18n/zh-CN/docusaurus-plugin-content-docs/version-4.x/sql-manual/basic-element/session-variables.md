---
{
    "title": "会话变量列表",
    "language": "zh-CN",
    "description": "Doris 会话变量（Session Variable）的取值、默认值与作用说明。"
}
---

:::caution 本页面正在建设中，尚不完善

本页面用于集中说明 Doris 的会话变量（Session Variable）。目前只收录了近期版本中**新增、默认值变更或已移除**的变量，尚未覆盖全部会话变量。未在本页出现的变量，可通过 `SHOW VARIABLES LIKE '<pattern>'` 查看当前取值。

关于变量的分类、作用域与设置方式，请参阅 [变量](./variables.md)。

:::

## 查看与设置

```sql
-- 查看
SHOW VARIABLES LIKE 'enable_file_scanner_v2';

-- 仅当前会话生效
SET enable_file_scanner_v2 = false;

-- 全局生效（对后续新建的会话生效）
SET GLOBAL enable_file_scanner_v2 = false;
```

## 4.2.0 版本变更概览

| 类别 | 变量 |
| --- | --- |
| 新增 | `iceberg_partition_overwrite_mode`、`inverted_index_snii_read_no_write_file_cache`、`index_disk_usage_max_tablets`、`index_disk_usage_position_detail_max_tablets` |
| 默认值变更 | `enable_expr_zonemap_filter`、`min_scanners_concurrency`、`num_partitions_in_batch_mode`、`num_files_in_batch_mode`、`spill_aggregation_sink_mem_limit_bytes` |
| 语义变更 | `max_allowed_packet` 开始限制入站逻辑包，`enable_pushdown_string_minmax` 保留为 `force_pushdown_zonemap_minmax` 的别名 |
| 移除 | `enable_common_expr_pushdown`、`enable_common_expr_pushdown_for_inverted_index` 及原有的八个 `default_variant_*` 变量，见[已移除的变量](#已移除的变量) |

表中的默认值针对未显式配置的场景。升级后请用 `SHOW GLOBAL VARIABLES` 和 `SHOW VARIABLES` 分别核对全局值与当前连接的值。

## 4.1.6 版本变更概览

| 类别 | 变量 |
| --- | --- |
| 新增 | `enable_dynamic_partition_drop_protection`、`authentication_policy`、`first_split_wait_timeout_ms`、`split_producer_parallelism` |
| 默认值变更 | `spill_aggregation_sink_mem_limit_bytes` 从 64 GiB 调整为 64 MiB |
| 行为变更 | `max_allowed_packet` 开始限制入站逻辑包。FE 将超出范围的[落盘参数](#spill-settings)调整到最近的边界值。 |

`first_split_wait_timeout_ms` 和 `split_producer_parallelism` 在 4.1 系列自 4.1.6 起支持，在 4.2 系列自 4.2.1 起支持。

## 4.1.5 版本变更概览

| 类别 | 变量 |
| --- | --- |
| 新增 | `enable_hyperscan_fallback` |
| 默认值变更 | `enable_file_cache`：`false` → `true` |
| 行为修正 | `profile_level` 随请求转发到 Master FE；`return_object_data_as_binary` 纳入 SQL Cache 结果区分 |

## 4.1.4 版本变更概览

| 类别 | 变量 |
| --- | --- |
| 新增 | `enable_file_scanner_v2`、`enable_external_scan_task_reuse`、`file_split_size_on_fe`、`file_split_size_on_be`、`enable_expr_zonemap_filter`、`enable_local_exchange_before_agg`、`enable_local_exchange_before_streaming_agg`、`runtime_filter_broadcast_join_producer_num`、`runtime_filter_tree_publish_max_send_bytes`、`bucket_shuffle_downgrade_ratio`、`eager_aggregation_on_broadcast_join`、`eager_agg_broadcast_row_count`、`force_eager_agg_hint`、`enable_topn_lazy_mat_phase2_no_write_file_cache`、`file_cache_query_limit_bytes`、`file_presigned_url_ttl_seconds`、`force_forward_all_queries` |
| 默认值 / 语义变更 | `max_scanners_concurrency`、`enable_runtime_filter_partition_prune`、`enable_nereids_distribute_planner` |
| 移除 | `eager_aggregation_on_join`、`plan_nereids_dump` |

## 动态分区

### `enable_dynamic_partition_drop_protection`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean，仅全局 |
| 默认值 | `OFF` |
| 版本 | 4.1.6 / 4.2.0 新增 |

设为 `ON` 后，集群的后台动态分区任务跳过自动删除，不影响自动创建或手动删除。恢复为 `OFF` 前应核对已过期的分区。操作步骤见[暂停自动删除分区](../../table-design/data-partitioning/dynamic-partitioning.md#drop-protection)。

## 外表扫描

### `enable_file_cache`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true`（4.1.5 之前为 `false`） |
| 版本 | 4.1.5 默认值变更 |

查询是否使用 File Cache。BE 的同名配置也必须开启；如果 BE 配置为 `false`，仅开启会话变量不会使用缓存。4.1.5 同时将两者的默认值改为 `true`。升级后应检查已有显式配置及持久化的全局变量，相关路径、容量与限制见 [File Cache](../../compute-storage-decoupled/file-cache/file-cache.md)。

### `enable_file_scanner_v2`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 新增 |

是否使用 File Scanner V2 扫描外部文件。开启后，`FileScanNode` 在支持的查询场景下使用新的原生扫描引擎，覆盖 Parquet、ORC、CSV、JSON 格式以及 Hive、Iceberg、Paimon、Hudi 等表格式。JDBC Catalog、Iceberg 系统表等场景仍走旧的扫描路径。

怀疑查询问题与新扫描器相关时，可以设置为 `false` 做对比验证。详见 [数据湖查询调优](../../lakehouse/best-practices/optimization.md)。

### `paimon_blob_max_size`

| 项 | 值 |
| --- | --- |
| 类型 | BIGINT，单位为字节，范围为 `1` 到 `2147483647` |
| 默认值 | `10485760`（10 MiB） |
| 版本 | 自 5.0.0 起支持 |

限制读取单个 [Paimon BLOB](../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) 时允许返回的内联内容大小。超过上限时查询失败。只读取描述符时不受该上限限制。两种模式均需开启 `enable_file_scanner_v2`。

### `first_split_wait_timeout_ms`

| 项 | 值 |
| --- | --- |
| 类型 | BIGINT，正整数，单位为毫秒 |
| 默认值 | `30000` |
| 版本 | 4.1 系列自 4.1.6 起支持，4.2 系列自 4.2.1 起支持 |

外表使用批量分片调度时，FE 等待首个文件分片的最长时间。实际等待上限取该值与语句执行超时时间的较小值。出现 `Timed out waiting for the first split` 时，先检查外部存储的文件列举耗时和分区数量，再考虑延长等待时间。

### `split_producer_parallelism`

| 项 | 值 |
| --- | --- |
| 类型 | INT，非负整数 |
| 默认值 | `0` |
| 版本 | 4.1 系列自 4.1.6 起支持，4.2 系列自 4.2.1 起支持 |

限制每个 [Hive 扫描](../../lakehouse/catalogs/hive-catalog.mdx#hive-split-settings) 并行生成文件分片的任务数。`0` 表示沿用 FE 的 [max_external_cache_loader_thread_pool_size](../../admin-manual/config/fe-config.md#max_external_cache_loader_thread_pool_size)（默认 `64`）。实际任务数还受待扫描分区数限制。

### `enable_external_scan_task_reuse`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 新增 |

是否复用同一条 SQL 中相同外表扫描节点生成的 Split。开启后，自连接、CTE 多次引用同一张外表时不再重复做切分规划，可以减少 FE 的规划耗时。适用于 Hive、Hudi、Iceberg、Paimon。

### `file_split_size_on_fe`

| 项 | 值 |
| --- | --- |
| 类型 | Long（字节） |
| 默认值 | `536870912`（512MB） |
| 版本 | 4.1.4 新增 |

支持 BE 二次切分时，FE 粗粒度文件分片的目标大小。取值为非正数时不启用 BE 二次切分，回退到 FE 的旧切分策略。

### `file_split_size_on_be`

| 项 | 值 |
| --- | --- |
| 类型 | Long（字节） |
| 默认值 | `67108864`（64MB） |
| 版本 | 4.1.4 新增 |

BE 上按 Parquet Row Group / ORC Stripe 做细粒度切分时的目标大小。由于 Row Group 与 Stripe 不可再分，单个分片的实际大小可能超过该目标值。

### `enable_expr_zonemap_filter`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true`（4.2.0 之前为 `false`） |
| 版本 | 4.1.4 新增，4.2.0 默认值变更 |

控制**遵循该变量的扫描器**是否启用表达式 ZoneMap 过滤。

File Scanner V2 始终启用安全的表达式 ZoneMap 过滤，不受该变量影响。

### `enable_runtime_filter_partition_prune`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 语义变更 |

控制**遵循该变量的扫描器**是否启用 Runtime Filter 分区裁剪。

自 4.1.4 版本起，File Scanner V2 始终启用安全的分区裁剪，把该变量设置为 `false` 对 File Scanner V2 无效。

### `max_scanners_concurrency`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `8`（4.1.4 之前为 `4`） |
| 版本 | 4.1.4 默认值变更 |

ScanNode 扫描数据的最大并发数。4.1.4 将默认值由 `4` 调整为 `8`，以改善扫描线程不足时的吞吐。如需保留旧行为，可显式设置回 `4`。

### `iceberg_partition_overwrite_mode`

| 项 | 值 |
| --- | --- |
| 类型 | String |
| 默认值 | `static` |
| 版本 | 4.2.0 新增 |

对 Iceberg 分区表执行 `INSERT OVERWRITE` 且未指定 `PARTITION` 时，`static` 覆盖整张表，即使输入为空也会清空表。要保留 4.1.5 只替换输入涉及分区的行为，请执行 `SET iceberg_partition_overwrite_mode = 'dynamic';`。显式指定静态分区值时不受此参数影响。详见 [Iceberg 覆盖写入](../../lakehouse/catalogs/iceberg-catalog.mdx#insert-overwrite)。

### `num_partitions_in_batch_mode`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `1`（4.1.5 为 `1024`） |
| 版本 | 4.2.0 默认值变更 |

控制 Hive、Hudi、MaxCompute 等外表扫描何时按分区数量分批获取扫描范围。默认值降低后，小规模扫描也更容易进入批量模式。

### `num_files_in_batch_mode`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `1`（4.1.5 为 `1024`） |
| 版本 | 4.2.0 默认值变更 |

控制支持按文件数切换的外表扫描何时分批获取扫描范围。例如 Hive 还会检查裁剪后的分区数，达到任一阈值即可使用批量模式。详见[外表扫描优化](../../lakehouse/best-practices/optimization.md)。

## 查询规划与执行

### `enable_nereids_distribute_planner`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 升级行为变更 |

是否使用 Nereids 分布式规划器。

4.1 系列自 4.1.4 版本起，仅当 `variable_version < 400`（通常为从 3.x 升级）时，迁移逻辑才会把该变量的**全局默认值刷新为 `true`**，即使此前持久化的是 `false`。已经运行在 4.x 的集群升级时不会再次刷新。升级后如果观察到查询计划的分布方式与升级前不同，可执行 `SET GLOBAL enable_nereids_distribute_planner = false;` 回退。

### `runtime_filter_broadcast_join_producer_num`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `3` |
| 版本 | 4.1.4 新增 |

Broadcast Join 场景下，每个 Runtime Filter 的生产者 BE 数量上限。小于等于 `0` 表示不限制。

Broadcast Join 的 Runtime Filter 由所有 Build 端 BE 重复生成同一份内容，限制生产者数量可以显著降低大集群下的 RPC 开销。仅对 Nereids 分布式规划路径生效，旧的 Coordinator 路径保持原有行为。

### `runtime_filter_tree_publish_max_send_bytes`

| 项 | 值 |
| --- | --- |
| 类型 | Long（字节） |
| 默认值 | `268435456`（256MB） |
| 版本 | 4.1.4 新增 |

全局 Runtime Filter 分发时，单次 RPC 发送的最大字节数。超过该阈值时改用树形（多级）分发，避免合并节点向所有 Scan 节点重复发送大 Filter。

取值为 `0` 表示关闭树形分发，退回直接分发。取值必须大于等于 `0`，否则设置时报错。

### `bucket_shuffle_downgrade_ratio`

| 项 | 值 |
| --- | --- |
| 类型 | Double |
| 默认值 | `0.8` |
| 版本 | 4.1.4 新增（实验性） |

当基表一侧的总桶数小于「总实例数 × 该比例」时，放弃 Bucket Shuffle Join，降级为普通 Shuffle Join。取值小于等于 `0` 时永不降级。默认值 `0.8` 保持原有行为。

### `enable_local_exchange_before_agg`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 新增 |

聚合算子之前是否插入 Local Exchange。

:::caution 注意
不建议关闭。4.1.4 之前的实现中，关闭该行为在串行 / 非 Hash Local Exchange 场景下可能返回**错误结果**，该问题已在 4.1.4 修复。
:::

### `enable_local_exchange_before_streaming_agg`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `false` |
| 版本 | 4.1.4 新增 |

Streaming 聚合算子之前是否插入 Local Exchange。

### `eager_aggregation_on_broadcast_join`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 新增 |

是否允许在 Broadcast Join 上做 Eager Aggregation（聚合下推）。

### `eager_agg_broadcast_row_count`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `250000` |
| 版本 | 4.1.4 新增 |

Broadcast Join 场景下判断是否做 Eager Aggregation 的行数阈值。

### `force_eager_agg_hint`

| 项 | 值 |
| --- | --- |
| 类型 | String |
| 默认值 | `""`（空） |
| 版本 | 4.1.4 新增 |

用于测试 / 调试 Eager Aggregation 下推的强制匹配 Hint，**不建议在生产环境使用**。

格式为 `<func>:<qualifier.column | *>=<push|nopush>`，多个条目以分号分隔，例如：

```sql
SET force_eager_agg_hint = 'sum:t1.a=push; sum:t2.a=nopush; count:*=push';
```

注意：Hint 按聚合函数匹配，但生效粒度是当前候选下推分支 / 子树，而不是单个聚合函数独立生效。同一分支中只要有任一匹配项为 `nopush`，该分支本次就不下推；否则只要有任一匹配项为 `push`，该分支本次可被强制下推，同分支内其他聚合函数会跟随这一分支级决定。

### `force_forward_all_queries`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `false` |
| 版本 | 4.1.4 新增 |

开启后，当前会话的所有查询都会被转发到 Master FE 执行。可用于排查主从 FE 元数据不一致导致的问题。该变量是 FE 同名配置的会话级开关。

### `min_scanners_concurrency`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `4`（4.1.5 为 `1`） |
| 版本 | 4.2.0 默认值变更 |

Scanner 最小并发度。升级后若小查询的并发资源占用升高，可在同一工作负载下对比 `1` 和 `4` 的查询耗时及内存用量。

### `force_pushdown_zonemap_minmax`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `false` |
| 版本 | 4.2.0 更名并扩展适用范围 |

当字符串边界被截断或 ZoneMap 仍包含已删除行时，是否强制从 ZoneMap 获取下推的 MIN/MAX。旧名 `enable_pushdown_string_minmax` 仍可使用。建议保留默认值，避免用不精确的边界代替实际极值。

## 查询落盘 {#spill-settings}

4.1.6 / 4.2.0 起，FE 会将下列变量的越界值调整到最近的边界。例如，将 `spill_hash_join_partition_count` 设为 `64` 后，使用 `SHOW VARIABLES LIKE 'spill_hash_join_partition_count';` 查看，生效值为 `32`。内存参数均以字节为单位。

### `spill_aggregation_sink_mem_limit_bytes`

| 项 | 值 |
| --- | --- |
| 类型 | BigInt |
| 默认值 | `67108864`（64 MiB，4.1.5 为 64 GiB） |
| 版本 | 4.1.6 / 4.2.0 默认值变更 |

聚合开始落盘后，Sink 可回收内存达到该值时主动落盘。该值不控制首次落盘时机。有效范围为 1 MiB 至 4 GiB，超出范围按最近边界处理。详见[磁盘落盘](../../admin-manual/workload-management/spill-disk.md)。

### `spill_buffer_size_bytes`

| 项 | 值 |
| --- | --- |
| 类型 | BIGINT |
| 默认值 | `8388608` |
| 范围 | 1 MiB 到 256 MiB |
| 版本 | 4.1.6 / 4.2.0 起由 FE 校正越界值 |

控制落盘缓冲区大小和排序归并时每个文件的读取缓冲区大小。

### `spill_aggregation_partition_count`

| 项 | 值 |
| --- | --- |
| 类型 | INT |
| 默认值 | `4` |
| 范围 | 2 到 32 |
| 版本 | 4.1.6 / 4.2.0 起由 FE 校正越界值 |

聚合落盘时的分区数。

### `spill_hash_join_partition_count`

| 项 | 值 |
| --- | --- |
| 类型 | INT |
| 默认值 | `4` |
| 范围 | 2 到 32 |
| 版本 | 4.1.6 / 4.2.0 起由 FE 校正越界值 |

Hash Join 落盘时的分区数。

### `spill_repartition_max_depth`

| 项 | 值 |
| --- | --- |
| 类型 | INT |
| 默认值 | `8` |
| 范围 | 1 到 128 |
| 版本 | 4.1.6 / 4.2.0 起由 FE 校正越界值 |

落盘时递归重分区的最大深度。达到该值后停止继续分区。

### `spill_sort_merge_mem_limit_bytes`

| 项 | 值 |
| --- | --- |
| 类型 | BIGINT |
| 默认值 | `67108864` |
| 范围 | 1 MiB 到 4 GiB |
| 版本 | 4.1.6 / 4.2.0 起由 FE 校正越界值 |

排序归并时用于计算并行读取文件数的内存预算。每轮最多归并 `max(8, floor(spill_sort_merge_mem_limit_bytes / spill_buffer_size_bytes))` 个文件，实际内存占用可能超过预算。

## 索引空间统计

### `index_disk_usage_max_tablets`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `20000` |
| 版本 | 4.2.0 新增 |

单次调用 [INDEX_DISK_USAGE](../sql-functions/table-valued-functions/index-disk-usage.md) 允许扫描的 Tablet 数上限，包含所选分区的基表和可见 Rollup。大表应通过 `partitions` 分批查询。

### `index_disk_usage_position_detail_max_tablets`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `10000` |
| 版本 | 4.2.0 新增 |

`INDEX_DISK_USAGE` 开启 `position_detail` 后的额外上限。两个上限同时生效，超过任一个都会报错。若只需索引总大小，保留 `position_detail="false"` 可避免额外的词典读取。

## 缓存

### `inverted_index_snii_read_no_write_file_cache`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `false` |
| 版本 | 4.2.0 新增 |

仅针对 [SNII 倒排索引](../../table-design/index/inverted-index/overview.md#使用-snii-存储倒排索引) 的读取。设为 `true` 时仍可读取缓存中的索引块，未命中时读取远端但不回填。不会改变其他格式的索引或数据文件读取策略。

### `file_cache_query_limit_bytes`

| 项 | 值 |
| --- | --- |
| 类型 | Long（字节） |
| 默认值 | `-1` |
| 版本 | 4.1.4 新增 |

单个查询在每个 BE 上最多允许通过 Read-Through 写入 File Cache 的远端扫描字节数：

- 小于 `0`：不限制（关闭该功能）；
- 等于 `0`：查询从一开始就不写 File Cache；
- 大于 `0`：累计远端扫描量达到该阈值后，不再写 File Cache。

用于避免一次性的大扫描把热数据从缓存中挤出。

### `enable_topn_lazy_mat_phase2_no_write_file_cache`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `false` |
| 版本 | 4.1.4 新增 |

开启后，TopN 延迟物化第二阶段的读取在 File Cache 未命中时直接读远端，并且**不把该次读取的数据写回 File Cache**。适用于 TopN 第二阶段读取模式随机、缓存命中率低的场景。

## AI 函数

### `file_presigned_url_ttl_seconds`

| 项 | 值 |
| --- | --- |
| 类型 | Long（秒） |
| 默认值 | `3600` |
| 版本 | 4.1.4 新增 |

多模态 `EMBED()` 场景中，为 S3 兼容存储对象生成的预签名 URL 的有效期。媒体文件较大、Provider 拉取耗时较长时可以适当调大。详见 [EMBED](../sql-functions/ai-functions/distance-functions/embed.md)。

### `embed_max_batch_size`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `5` |
| 版本 | 4.1.2 新增 |

[EMBED](../sql-functions/ai-functions/distance-functions/embed.md#控制批量请求大小) 单次请求最多携带的输入条数，必须大于 0。模型上下文长度等限制可能使实际批次更小。

## Profile 与结果输出

### `profile_level`

| 项 | 值 |
| --- | --- |
| 类型 | Integer（1、2、3） |
| 默认值 | `2` |
| 版本 | 4.1.5 修正转发行为 |

控制查询 Profile 的详细程度：`1` 收集合并后的计数，`2` 输出详细信息，`3` 额外开启部分可能影响性能的计数。自 4.1.5 版本起，转发到 Master FE 的查询会保留当前会话指定的级别。详见 [Query Profile](../../query-acceleration/query-profile.md)。

### `return_object_data_as_binary`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `false` |
| 版本 | 4.1.5 修正 SQL Cache 区分行为 |

控制 MySQL 结果中 HLL、BITMAP、QUANTILE_STATE 对象是否返回原始二进制数据；为 `false` 时返回 NULL。自 4.1.5 版本起，该变量参与 SQL 结果缓存的区分，避免开启二进制输出的会话复用关闭时缓存的 NULL 结果。

## 正则表达式

### `enable_hyperscan_fallback`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.5 新增 |

Hyperscan 无法编译模式时，是否允许回退到 RE2。为 `true` 时尝试 RE2；为 `false` 时返回 Hyperscan 编译错误。回退不会让 RE2 支持其本身不支持的语法。该变量与启用 Boost.Regex 高级语法的 `enable_extended_regex` 分别控制不同路径。详见 [REGEXP](../sql-functions/scalar-functions/string-functions/regexp.md)。

## MySQL 协议

### `authentication_policy`

| 项 | 值 |
| --- | --- |
| 类型 | String，全局只读 |
| 默认值 | `*,,` |
| 版本 | 4.1.6 / 4.2.0 新增 |

供 [MySQL 客户端](../../connection-integration/mysql-proto.mdx) 查询认证策略。执行 `SELECT @@authentication_policy;` 返回 `*,,`，表示单因素认证。该变量不能用来配置用户的认证方式。

### `max_allowed_packet`

| 项 | 值 |
| --- | --- |
| 类型 | Int |
| 默认值 | `16777216`（16 MiB） |
| 版本 | 4.1.6 / 4.2.0 起检查入站逻辑包 |

FE 接收一个 MySQL 逻辑包的最大字节数，超过时返回错误 1153 并断开连接。4.2.0 中，预处理语句的长参数还会按参数累计检查。详见 [MySQL 客户端连接](../../connection-integration/mysql-proto.mdx)。

## 已移除的变量

| 变量 | 移除版本 | 说明 |
| --- | --- | --- |
| `eager_aggregation_on_join` | 4.1.4 | 聚合下推策略调整，改用 `eager_aggregation_on_broadcast_join` 与 `eager_agg_broadcast_row_count` 控制。脚本中如仍设置该变量，需要删除 |
| `plan_nereids_dump` | 4.1.4 | 改为内部状态，仅在回放 Minidump 时由系统内部开启，不再支持通过 `SET` 设置 |
| `enable_common_expr_pushdown`、`enable_common_expr_pushdown_for_inverted_index` | 4.2.0 | `SET` 被忽略，读取 `@@变量名` 得到空字符串。请从连接初始化和调优脚本中删除 |
| `default_variant_max_subcolumns_count`、`default_variant_enable_typed_paths_to_sparse`、`default_variant_max_sparse_column_statistics_size`、`default_variant_sparse_hash_shard_count` | 4.2.0 | 这些旧变量已移除。按列指定 [VARIANT 属性](./sql-data-types/semi-structured/VARIANT.md#配置) |
| `default_variant_enable_doc_mode`、`default_variant_doc_materialization_min_rows`、`default_variant_doc_hash_shard_count`、`default_variant_enable_nested_group` | 4.2.0 | 删除旧的会话设置。请勿将内部调试变量用作生产环境的替代项 |
