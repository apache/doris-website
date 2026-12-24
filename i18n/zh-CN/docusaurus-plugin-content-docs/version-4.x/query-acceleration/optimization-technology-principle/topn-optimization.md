---
{
    "title": "Doris 4.x 的 TOPN 查询优化与 ORDER BY LIMIT 配置",
    "language": "zh-CN",
    "description": "了解 Doris 如何通过动态过滤、Key 前缀短路读取和全局延迟物化加速 ORDER BY LIMIT。查看各项优化的适用条件和参数，并用执行计划与 Query Profile 验证实际效果。",
    "keywords": ["Doris TOPN 优化", "ORDER BY LIMIT 加速", "topn_opt_limit_threshold", "topn_lazy_materialization_threshold", "enable_topn_lazy_mat_phase2_no_write_file_cache", "两阶段读取", "File Cache", "RuntimePredicate", "Zonemap 过滤"]
}
---

<!-- 知识类型：概念 + 配置 + 排查 -->
<!-- 适用场景：日志检索、明细查询、排序分页 -->

## 一句话定义

TOPN 查询优化是 Doris 针对 `ORDER BY ... LIMIT n` 类查询的自动加速能力，通过动态过滤、范围裁剪和延迟物化大幅减少扫描与排序开销。

## 阅读前 Checklist

- [ ] 我的 SQL 形如 `SELECT ... FROM t WHERE ... ORDER BY c1, c2 ... LIMIT n`
- [ ] 我知道表的 Key 模型和存储排序列
- [ ] 我知道查询的 `LIMIT`、`OFFSET` 以及哪些列只用于输出
- [ ] 我可以用 `EXPLAIN VERBOSE` 和 Query Profile 验证执行效果

## 典型 SQL 形态

TOPN 查询常见于日志检索等明细场景，Doris 会自动识别并优化：

```sql
SELECT * FROM tablex WHERE xxx ORDER BY c1, c2 ... LIMIT n
```

<!-- 知识类型：原理 -->
<!-- 适用场景：理解 Doris 内部如何加速 ORDER BY LIMIT -->

## 三大优化点

| 编号 | 优化点 | 原理简述 | 关键收益 |
| :--- | :--- | :--- | :--- |
| 优化 1 | 动态范围过滤（RuntimePredicate） | 根据当前 TopN 的边界值动态过滤不可能入选的行 | 下推到存储层时可通过 ZoneMap 跳过数据块 |
| 优化 2 | Key 前缀短路读取 | 按存储顺序或逆序读取，收集到足够的候选行后可提前停止 | 减少扫描行数 |
| 优化 3 | 全局延迟物化（两阶段读取） | 第一阶段读取排序、过滤和版本合并等操作需要的列及行标识，第二阶段按行标识回读其余列 | 减少第一阶段的读取量和排序时携带的数据量 |

<!-- 知识类型：限制 -->
<!-- 适用场景：判断当前查询能否享受 TOPN 优化 -->

## 适用限制

Doris 对内表分别判断这三项优化的适用条件。同一查询可以同时使用多项优化。

1. **动态范围过滤**取决于首个排序表达式、扫描行数估算和查询计划。Unique Key 的 Merge-on-Read（MoR）表也可以生成过滤条件。需要合并版本时，Value 列上的 TopN 过滤在合并后执行。
2. **Key 前缀短路读取**要求排序列匹配存储排序列的前缀，且排序方向一致。Duplicate Key 表和 Unique Key 的 Merge-on-Write（MoW）表可以在存储层提前停止读取。MoR 表需要先合并版本，不能直接截取每个 Segment 的前后若干行。
3. **全局延迟物化**要求扫描 Base Index，且有可以推迟到 TopN 之后读取的列。Aggregate Key 表不适用。自 4.1.5 起，Doris 会检查 `light_schema_change` 是否开启。MoR 表会在第一阶段保留合并版本所需的 Key 列，仍可延迟读取仅用于输出的 Value 列。

<!-- 知识类型：配置 -->
<!-- 适用场景：调优或关闭 TOPN 优化 -->

## 配置参数

以下会话变量分别控制各项优化及第二阶段缓存策略。

| 参数 | 默认值 | 作用 | 调优建议 |
| :--- | :--- | :--- | :--- |
| `topn_filter_ratio` | 0.5 | 有统计信息时，动态过滤要求 `LIMIT + OFFSET` 小于扫描节点估算行数（最少按 1 行计）乘以该比率 | 设为 `0` 可在有统计信息时关闭动态过滤 |
| `topn_opt_limit_threshold` | 1024 | 规划 Key 前缀短路读取时，局部排序节点的 `LIMIT` 必须大于 0 且不超过该阈值 | 设为 `0` 禁用该下推，全局延迟物化和动态过滤仍可生效 |
| `topn_lazy_materialization_threshold` | 1024 | 全局延迟物化要求阈值为正，且目标物理 TopN 节点的 `LIMIT` 不超过阈值 | 设为 `0` 或负数关闭普通内表的全局延迟物化 |
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | false | 在存算分离模式下，控制 Doris 内表的延迟物化第二阶段是否在 File Cache miss 时跳过缓存回写 | 仅在第二阶段读取的数据复用率低、容易污染缓存时开启 |

在 4.0 和 4.1 中，`enable_two_phase_read_opt` 仅控制旧版两阶段读取。关闭全局延迟物化后，符合条件的 Duplicate Key 和 Unique Key MoW 查询仍可能出现 `OPT TWO PHASE`。从 4.2 起，旧开关不再控制 TopN 读取。

带 `OFFSET` 时，各节点的 `LIMIT` 可能不同。例如，`LIMIT 4 OFFSET 2` 的局部 TopN 需要 6 行，合并节点只返回 4 行。两个阈值都为 4 时，局部排序超过下推阈值，但合并后仍可延迟物化。

<!-- 知识类型：操作 -->
<!-- 适用场景：验证 TOPN 优化是否启用 -->

## 检查 TOPN 优化是否启用

用 `EXPLAIN VERBOSE` 查看 FE 生成的计划，再用 Query Profile 确认 BE 的实际读取量。

- `TOPN OPT` 表示计划包含动态过滤。实际过滤行数取决于数据分布和过滤条件生效的时机。
- `VOlapScanNode` 下的 `SORT LIMIT` 表示 FE 请求按 Key 顺序限制读取。BE 还需检查是否需要合并版本等条件。请核对各扫描实例的 `RowsRead`。
- `VMaterializeNode` 表示全局延迟物化。`column_descs_lists` 列出第二阶段回读的列。

在空的测试库中创建 MoR 表，写入 10 行，再把 Key 为 `(1, 1)` 的 `s` 从 100 更新为 0。使用 `ANALYZE TABLE` 收集统计信息，供优化器估算行数。按 `s` 降序取前 4 行，预期返回的 `id` 依次为 2、3、4、5。

```sql
CREATE TABLE ver_mor (
    id INT NOT NULL,
    k2 INT NOT NULL,
    s INT,
    a VARCHAR(40),
    b VARCHAR(40)
)
UNIQUE KEY(id, k2)
DISTRIBUTED BY HASH(id) BUCKETS 3
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true",
    "enable_unique_key_merge_on_write" = "false"
);

INSERT INTO ver_mor VALUES
    (1, 1, 100, 'old', 'x'), (2, 1, 90, 'a', 'x'), (3, 1, 80, 'b', 'x'),
    (4, 1, 70, 'c', 'x'), (5, 1, 60, 'd', 'x'), (6, 1, 50, 'e', 'x'),
    (7, 1, 40, 'f', 'x'), (8, 1, 30, 'g', 'x'), (9, 1, 20, 'h', 'x'),
    (10, 1, 10, 'i', 'x');

INSERT INTO ver_mor VALUES (1, 1, 0, 'new', 'x');
ANALYZE TABLE ver_mor WITH SYNC;

EXPLAIN VERBOSE
SELECT id, k2, s, a, b
FROM ver_mor
ORDER BY s DESC NULLS LAST, id
LIMIT 4;
```

下例展示了计划中各列的读取阶段。节点编号和是否出现 `TOPN OPT` 取决于实际计划。

```text
3:VMaterializeNode
|  column_descs_lists[[`a` varchar(40) NULL, `b` varchar(40) NULL]]
2:VMERGING-EXCHANGE
1:VTOP-N(50)
0:VOlapScanNode(35)
   TOPN OPT:1
   final projections: id[#0], k2[#1], s[#2], __DORIS_GLOBAL_ROWID_COL__ver_mor[#7]
```

第一阶段读取 `id`、`k2`、`s` 和行标识。即使 `k2` 没有参与排序，合并版本时仍然需要它。全局 TopN 选出 4 行后，第二阶段只为这 4 行回读 `a` 和 `b`。在相同结构的 MoW 表上，`k2` 也可以推迟到第二阶段读取。

<!-- 知识类型：配置 + 操作 + 排查 -->
<!-- 适用场景：存算分离集群控制 TOPN 延迟物化第二阶段的 File Cache 写入 -->

## 控制延迟物化第二阶段的 File Cache 写入

在存算分离集群中，TOPN 延迟物化的第二阶段会按第一阶段选出的行号读取其余列。若少量结果行分散在大量 Segment 中，这些离散读取填充的缓存块可能很少被再次访问，并挤占热点数据的缓存空间。此时可以开启 `enable_topn_lazy_mat_phase2_no_write_file_cache`，让第二阶段在缓存未命中时直接读取远端存储而不回写 File Cache。

该开关不改变查询结果，只改变第二阶段的 File Cache miss 处理方式：

| 设置 | 第二阶段读取行为 |
| :--- | :--- |
| `false`（默认） | 沿用常规的读穿透与回写策略：缓存 miss 时读取远端数据，并将读取的数据写入 File Cache |
| `true` | 仅当本次读取范围被状态为 `DOWNLOADED` 的缓存块完整覆盖时读取本地缓存；只要存在未缓存或尚未下载完成的范围，本次读取范围就直接从远端读取，且不创建或写入缓存块 |

开启该开关时请注意以下边界：

- 只在存算分离模式下生效，并且只控制 Doris 内表的 TOPN 延迟物化第二阶段；当前不控制外表的第二阶段读取。
- 同时支持开启和未开启行存的 Doris 内表。
- 不会清理已有缓存，也不会改变第一阶段、其他查询或其他算子的缓存写入行为。因此，整个查询的 File Cache 写入量仍可能大于 0。
- 若 File Cache 未启用，或者执行计划中没有 `MaterializeNode`，该开关不会产生额外效果。

### 基本使用

以下示例要求使用存算分离集群，BE 已启用 File Cache，并使用具备建表、删表、写入和查询权限的用户执行。先创建一个 Duplicate Key 内表：

```sql
DROP TABLE IF EXISTS topn_file_cache_demo;

CREATE TABLE topn_file_cache_demo (
    id BIGINT NOT NULL,
    event_time DATETIME NOT NULL,
    payload VARCHAR(128) NOT NULL
)
ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true"
);

INSERT INTO topn_file_cache_demo VALUES
    (1, '2026-01-01 10:00:00', 'alpha'),
    (2, '2026-01-02 10:00:00', 'beta'),
    (3, '2026-01-03 10:00:00', 'gamma');
```

开启 Profile 和第二阶段不回写策略，然后检查执行计划并执行查询：

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

EXPLAIN SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;

SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;
```

执行计划中应包含 `MaterializeNode`。查询结果如下；开关开启或关闭不会改变结果：

```text
+----+---------+
| id | payload |
+----+---------+
|  3 | gamma   |
|  2 | beta    |
+----+---------+
2 rows in set
```

如需恢复默认的缓存回写行为，执行：

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;
```

### 通过 Profile 验证缓存策略

将 `profile_level` 设为 `2` 后，在 Query Profile 的 `MaterializeNode` 对应执行算子中查看以下第二阶段专用指标：

| 观测维度 | 聚合指标 | 含义 |
| :--- | :--- | :--- |
| 读取规模 | `TopNLazyMaterializationSecondPhaseRowsRead`、`TopNLazyMaterializationSecondPhaseSegmentsRead` | 第二阶段读取的行数和涉及的 Segment 数 |
| 本地缓存读取 | `TopNLazyMaterializationSecondPhaseLocalIOCount`、`TopNLazyMaterializationSecondPhaseLocalIOBytes`、`TopNLazyMaterializationSecondPhaseLocalIOTime` | 从 File Cache 读取的次数、字节数和耗时 |
| 远端读取 | `TopNLazyMaterializationSecondPhaseRemoteIOCount`、`TopNLazyMaterializationSecondPhaseRemoteIOBytes`、`TopNLazyMaterializationSecondPhaseRemoteIOTime` | 从远端存储读取的次数、字节数和耗时 |
| 跳过缓存 | `TopNLazyMaterializationSecondPhaseSkipCacheIOCount` | 从远端读取但未写入 File Cache 的次数 |
| 缓存写入 | `TopNLazyMaterializationSecondPhaseWriteCacheBytes`、`TopNLazyMaterializationSecondPhaseWriteCacheIOTime` | 写入 File Cache 的字节数和耗时 |

开启不回写策略后，可以按以下特征确认行为：

| 缓存状态 | 预期指标特征 |
| :--- | :--- |
| 本次读取范围未被完整缓存 | `RemoteIOCount`、`RemoteIOBytes` 和 `SkipCacheIOCount` 大于 0，`WriteCacheBytes` 为 0 |
| 本次读取范围被已下载缓存块完整覆盖 | `LocalIOCount` 和 `LocalIOBytes` 大于 0，`RemoteIOCount`、`RemoteIOBytes` 和 `WriteCacheBytes` 为 0 |

Profile 还提供分 BE 指标。`TopNLazyMaterializationSecondPhasePerBackend` 列出 BE，其他指标在聚合指标名称的 `SecondPhase` 后增加 `PerBackend`，例如 `TopNLazyMaterializationSecondPhasePerBackendRowsRead` 和 `TopNLazyMaterializationSecondPhasePerBackendWriteCacheBytes`。各数组按下标与 BE 列表一一对应，并会累计同一查询中多次第二阶段 Fetch 的数据。

:::note
`TopNLazyMaterializationSecondPhaseWriteCacheBytes` 只统计延迟物化第二阶段。若通用 File Cache 指标仍显示写入，请先判断写入是否来自第一阶段或其他算子。有关 Profile 的获取方法，参见 [Query Profile 分析](../query-profile.md)。
:::

<!-- 知识类型：操作 -->
<!-- 适用场景：评估 TOPN 优化的实际收益 -->

## 检查 TOPN 优化执行效果

在单独的会话中运行上面的 MoR 查询。两次执行之间仅改变全局延迟物化阈值。

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;

SET topn_lazy_materialization_threshold = 0;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;

SET topn_lazy_materialization_threshold = 1024;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;
```

比较两次查询的结果、耗时与扫描字节数。阈值为 `0` 时，计划中应没有 `VMaterializeNode`。恢复为 `1024` 后，若出现该节点，可在支持该指标的版本中查看 `TopNLazyMaterializationSecondPhaseRowsRead`。本例的一次执行中，各扫描实例的 `RowsRead` 分别为 3、3、4，第一阶段共读 10 行，第二阶段只回读 4 行。实际扫描行数可能因数据分布和过滤效果而异。

如需单独验证动态过滤，在有统计信息时固定其他设置，分别将 `topn_filter_ratio` 设为 `0` 和 `0.5`，对比计划中的 `TOPN OPT` 和 Profile 中的下列指标。

| 指标 | 含义 | 期望趋势 |
| :--- | :--- | :--- |
| `RowsZonemapRuntimePredicateFiltered` | 通过 RuntimePredicate 过滤掉的行数 | 越大越好 |
| `NumSegmentFiltered` | 过滤掉的数据文件（Segment）个数 | 越大越好 |
| `BlockConditionsFilteredZonemapRuntimePredicateTime` | RuntimePredicate 过滤数据的耗时 | 越小越好 |

> 注意：2.0.3 之前的版本中 `RuntimePredicate` 的指标尚未独立统计，可通过通用 Zonemap 指标大致观察。

**Profile 示例**：

```text
    SegmentIterator:
          -  BitmapIndexFilterTimer:  46.54us
          -  BlockConditionsFilteredBloomFilterTime:  10.352us
          -  BlockConditionsFilteredDictTime:  7.299us
          -  BlockConditionsFilteredTime:  202.23ms
          -  BlockConditionsFilteredZonemapRuntimePredicateTime:  0ns
          -  BlockConditionsFilteredZonemapTime:  402.917ms
          -  BlockInitSeekCount:  399
          -  BlockInitSeekTime:  11.309ms
          -  BlockInitTime:  215.59ms
          -  BlockLoadTime:  7s567ms
          -  BlocksLoad:  392.97K  (392970)
          -  CachedPagesNum:  0
          -  CollectIteratorMergeTime:  0ns
          -  CollectIteratorNormalTime:  0ns
          -  CompressedBytesRead:  29.76  MB
          -  DecompressorTimer:  427.713ms
          -  ExprFilterEvalTime:  3s930ms
          -  FirstReadSeekCount:  392.921K  (392921)
          -  FirstReadSeekTime:  528.287ms
          -  FirstReadTime:  1s134ms
          -  IOTimer:  51.286ms
          -  InvertedIndexFilterTime:  49.457us
          -  InvertedIndexQueryBitmapCopyTime:  0ns
          -  InvertedIndexQueryBitmapOpTime:  0ns
          -  InvertedIndexQueryCacheHit:  0
          -  InvertedIndexQueryCacheMiss:  0
          -  InvertedIndexQueryTime:  0ns
          -  InvertedIndexSearcherOpenTime:  0ns
          -  InvertedIndexSearcherSearchTime:  0ns
          -  LazyReadSeekCount:  0
          -  LazyReadSeekTime:  0ns
          -  LazyReadTime:  106.952us
          -  NumSegmentFiltered:  0
          -  NumSegmentTotal:  50
          -  OutputColumnTime:  61.987ms
          -  OutputIndexResultColumnTimer:  12.345ms
          -  RawRowsRead:  3.929151M  (3929151)
          -  RowsBitmapIndexFiltered:  0
          -  RowsBloomFilterFiltered:  0
          -  RowsConditionsFiltered:  6.38976M  (6389760)
          -  RowsDictFiltered:  0
          -  RowsInvertedIndexFiltered:  0
          -  RowsKeyRangeFiltered:  0
          -  RowsShortCircuitPredFiltered:  0
          -  RowsShortCircuitPredInput:  0
          -  RowsStatsFiltered:  6.38976M  (6389760)
          -  RowsVectorPredFiltered:  0
          -  RowsVectorPredInput:  0
          -  RowsZonemapRuntimePredicateFiltered:  6.38976M  (6389760)
          -  SecondReadTime:  0ns
          -  ShortPredEvalTime:  0ns
          -  TotalPagesNum:  2.301K  (2301)
          -  UncompressedBytesRead:  137.99  MB
          -  VectorPredEvalTime:  0ns
```

<!-- 知识类型：FAQ -->
<!-- 适用场景：常见疑问与故障排查 -->

## 常见问题（FAQ / Troubleshooting）

**Q1：EXPLAIN 中没有 `TOPN OPT`，可能是哪些原因？**

检查首个排序表达式是否支持动态过滤，以及过滤条件能否传递到扫描节点。有统计信息时，如果 `LIMIT + OFFSET` 达到或超过扫描行数估算值乘以 `topn_filter_ratio` 的结果，Doris 会跳过该过滤。

**Q2：为什么查询反而变慢了？**

比较扫描行数、排序耗时和第二阶段回读开销。若返回的行分散在大量 Segment 中，离散读取的开销可能超过第一阶段节省的读取量。

**Q3：如何单独关闭普通内表的全局延迟物化？**

执行 `SET topn_lazy_materialization_threshold = 0;`，保持 `topn_opt_limit_threshold` 和 `topn_filter_ratio` 不变。若在 4.0 或 4.1 上对比 Duplicate Key 或 Unique Key MoW 表，请在两次测试前都执行 `SET enable_two_phase_read_opt = false;`，避免触发旧版读取路径。

**Q4：为什么 MoR 表的计划有 `SORT LIMIT 4`，扫描却读取了更多行？**

MoR 需要合并同一个 Key 的不同版本。多个扫描实例各自选取候选行，合并前读取的行数可能超过全局 `LIMIT`。即使第一阶段扫描了全表，第二阶段仍然可以只回读最终入选的 4 行。

**Q5：开启第二阶段不回写策略后，为什么查询仍有 File Cache 写入？**

该策略只控制 Doris 内表的 TOPN 延迟物化第二阶段。第一阶段、其他算子和外表读取仍可能写入 File Cache。请使用 `TopNLazyMaterializationSecondPhaseWriteCacheBytes` 判断第二阶段是否发生写入，不要使用整个查询的写入量代替该指标。

### 能否提高 1024 阈值以优化更大的 LIMIT？ {#larger-topn-limits}

可以。两个阈值默认均为 1024。针对 `LIMIT 5000` 的查询，评估全局延迟物化时提高 `topn_lazy_materialization_threshold`。若要评估 Key 前缀下推，则单独调整 `topn_opt_limit_threshold`。例如，以下设置只提高全局延迟物化阈值。

```sql
SET topn_lazy_materialization_threshold = 10000;
```

在有代表性的并发负载下，对比调整前后的执行计划、查询耗时、峰值内存及第二阶段读取量。回读行数较多时，存算分离集群的远端 I/O 成本可能增加。实验结束后可用 `SET topn_lazy_materialization_threshold = 1024;` 恢复默认值。

## 相关参数对照速查

| 想要的效果 | 设置方式 |
| :--- | :--- |
| 禁用 Key 前缀排序下推 | `SET topn_opt_limit_threshold = 0;` |
| 关闭普通内表的全局延迟物化 | `SET topn_lazy_materialization_threshold = 0;` |
| 调整生成动态过滤的比率阈值 | 修改 `topn_filter_ratio` |
| 第二阶段缓存 miss 时不回写 File Cache | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;` |
| 恢复第二阶段默认的缓存回写行为 | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;` |
