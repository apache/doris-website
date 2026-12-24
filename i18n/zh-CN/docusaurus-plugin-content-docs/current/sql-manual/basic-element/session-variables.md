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

上表列出的是 4.2.0 的变化。当前开发版的 `min_scanners_concurrency` 默认为 `1`。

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
| 新增 | `enable_file_scanner_v2`、`enable_expr_zonemap_filter`、`enable_local_exchange_before_agg`、`enable_local_exchange_before_streaming_agg`、`runtime_filter_broadcast_join_producer_num`、`runtime_filter_tree_publish_max_send_bytes`、`bucket_shuffle_downgrade_ratio`、`eager_aggregation_on_broadcast_join`、`eager_agg_broadcast_row_count`、`force_eager_agg_hint`、`enable_topn_lazy_mat_phase2_no_write_file_cache`、`file_cache_query_limit_bytes`、`file_presigned_url_ttl_seconds`、`force_forward_all_queries` |
| 语义变更 | `enable_runtime_filter_partition_prune`、`enable_nereids_distribute_planner` |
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

### `external_scan_consistent_hash_spread_num`

此参数适用于包含外部 split 分散调度功能的开发版本。对于同一个远程文件 split 的多次独立查询，可将扫描工作分散到合法候选 BE，减少持续的扫描热点。

| 项目 | 值 |
| --- | --- |
| 类型 | 整数 |
| 默认值 | `1` |
| 合法范围 | `0` 至 `2147483647` |
| 作用域 | 会话；`SET GLOBAL` 对之后创建的新会话生效 |

| 取值 | 行为 |
| --- | --- |
| `1`（默认） | 保留原调度策略、配置的候选数量及全局 split 再分配。**不表示只使用一个 BE**。 |
| `0` | 开启自动分散，使用查询计算组内全部合法候选 BE。开启 `enable_file_cache` 或 `use_consistent_hash_for_external_scan` 时使用一致性哈希，否则使用随机策略。 |
| `N > 1` | 开启文件缓存或一致性哈希时，在最多 N 个不同的哈希候选中分散，实际数量不超过合法候选 BE 数量；否则保留轮询调度。 |

```sql
-- 本会话开启自动分散，无需先开启文件缓存或哈希调度。
SET external_scan_consistent_hash_spread_num = 0;

-- 限制哈希候选范围，不要求集群恰好有三个 BE。
SET use_consistent_hash_for_external_scan = true;
SET external_scan_consistent_hash_spread_num = 3;

-- 保留原调度。
SET external_scan_consistent_hash_spread_num = 1;
-- 恢复编译默认值，同样为 1。
UNSET VARIABLE external_scan_consistent_hash_spread_num;
```

分散模式优先选择本次查询的调度 policy 中已分配扫描权重最小的候选，权重相同时均匀随机选择。每个 split 仅分配一次；不根据 BE 实时 CPU 选点，也不保证固定吞吐提升倍数。文件导入和 schema 扫描保留原行为。

在分散模式下，开启本地调度优化时，可远程访问的 split 仅在匹配其 Host 提示的 BE 已分配扫描权重不高于全部合法候选 BE 的最小值时，优先选择该 BE；否则按配置的调度策略选择。本地优先可能选择远程 split 哈希候选范围外的 BE。不可远程访问的 split 仍必须分配到匹配其强制 Host 的 BE。

分散模式关闭后续全局 split 再分配，以保持候选范围和本地约束。多 split 查询仅在各 split 的候选范围内均衡，可能不如原全局再分配均匀。

此参数不会开启文件缓存。文件缓存开启时，`0` 可能在全部合法候选 BE 保存相同数据，增加预热读取和缓存空间；显式 N 可限制远程哈希候选，但本地性仍优先。不会预先创建缓存副本。建议保留默认 `1`；当重复查询集中到已饱和 BE 且其他候选 BE 有可用容量时再开启分散，并使用相同查询、缓存状态和资源进行对比。

升级保留已持久化的全局值。修改编译默认值不会重置已保存的全局 `0`；若需新会话保留原调度，可执行 `SET GLOBAL external_scan_consistent_hash_spread_num = 1`。已有会话需单独修改会话值。负数、非整数和越界值会被拒绝。

### `enable_file_scanner_v2`

| 项 | 值 |
| --- | --- |
| 类型 | Boolean |
| 默认值 | `true` |
| 版本 | 4.1.4 新增 |

当前开发版的文件扫描统一使用 File Scanner V2。该变量保留用于兼容，设置为 `false` 不会切换回旧文件扫描器。向量检索等路径仍可能检查它，请保留默认值 `true`。详见[数据湖查询调优](../../lakehouse/best-practices/optimization.md)。

### `paimon_blob_max_size`

计划自 5.0.0 起支持，用于限制读取单个 [Paimon BLOB](../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) 时返回的内联内容大小。当前开发版快照仅预留了协议字段，尚未开放该变量和 BLOB 读取功能。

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

限制每个[分批扫描](../../lakehouse/catalogs/hive-catalog.mdx#hive-split-settings)并行生成文件分片的任务数。当前开发版中，`0` 表示由调度器按分区批次数和 [external_scan_split_threads](../../admin-manual/config/fe-config.md#external_scan_split_threads)（默认 `64`）两者中的较小值确定并发度。正整数会进一步限制并发度。按整表生成分片的流式扫描只使用一个任务。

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

控制支持分批扫描的外表何时按分区数量分批获取扫描范围。默认值降低后，小规模扫描也更容易进入批量模式。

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

dev 中默认值为 `true`。如需显式关闭分布式规划器，可执行 `SET GLOBAL enable_nereids_distribute_planner = false;`；当前会话需单独设置。4.1 系列的版本迁移逻辑与 dev 不同，不能据此假定升级一定覆盖已保存的全局设置。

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
| 默认值 | 开发版 `1`，4.2.0 为 `4`，4.1.5 为 `1` |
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

4.1.6 / 4.2.0 起，FE 会将下列变量的越界值调整到最近的边界。当前开发版拒绝新设置的负数，仅对非负值进行调整。例如，将 `spill_hash_join_partition_count` 设为 `64` 后，使用 `SHOW VARIABLES LIKE 'spill_hash_join_partition_count';` 查看，生效值为 `32`。内存参数均以字节为单位。

### `spill_aggregation_sink_mem_limit_bytes`

| 项 | 值 |
| --- | --- |
| 类型 | BigInt |
| 默认值 | `67108864`（64 MiB，4.1.5 为 64 GiB） |
| 版本 | 4.1.6 / 4.2.0 默认值变更 |

聚合开始落盘后，Sink 可回收内存达到该值时主动落盘。该值不控制首次落盘时机。有效范围为 1 MiB 至 4 GiB，当前开发版拒绝负数，非负数超出范围时按最近边界处理。详见[磁盘落盘](../../admin-manual/workload-management/spill-disk.md)。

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
| `default_variant_max_subcolumns_count`、`default_variant_enable_typed_paths_to_sparse`、`default_variant_max_sparse_column_statistics_size`、`default_variant_sparse_hash_shard_count` | 4.2.0 | 这些旧变量已移除。按列指定 [VARIANT 属性](./sql-data-types/semi-structured/VARIANT.md#column-properties) |
| `default_variant_enable_doc_mode`、`default_variant_doc_materialization_min_rows`、`default_variant_doc_hash_shard_count`、`default_variant_enable_nested_group` | 4.2.0 | 删除旧的会话设置。请勿将内部调试变量用作生产环境的替代项 |
