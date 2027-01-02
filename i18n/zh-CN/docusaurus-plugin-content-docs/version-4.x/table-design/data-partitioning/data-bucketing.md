---
{
    "title": "数据分桶",
    "language": "zh-CN",
    "mdx": {"format": "mdx"},
    "description": "通过按天分区的订单表示例，了解如何在 Apache Doris 中选择 Hash 或 Random 分桶、选取分桶键和估算桶数。使用 EXPLAIN 对比分区和分桶裁剪效果，并为新增分区调整桶数。",
    "keywords": [
        "Doris 数据分桶",
        "Hash 分桶",
        "Random 分桶",
        "分桶键选择",
        "分桶数量",
        "tablet",
        "数据倾斜"
    ]
}
---

import TabletPruning from '@site/src/components/TabletPruning';

{/* 知识类型: 架构选型决策 / 配置参数 */}
{/* 适用场景: 建表设计 / 性能调优 / 数据倾斜处理 */}

一个分区可以根据业务需求进一步划分为多个数据分桶（Bucket），每个分桶都作为一个物理数据分片（Tablet）存储。合理的分桶策略可以有效降低查询时的数据扫描量，提升查询性能并增加并发处理能力。

本文以按天分区的订单明细表为例，先选择分桶方式，再选择分桶键，最后确定分桶数量与后续维护方式。假设最常见的查询是统计某个商家一天的销售额。

## 快速决策

在建表时，可按以下顺序完成分桶设计：

| 步骤 | 决策项 | 关键依据 |
|------|------|----------|
| 1 | 选择分桶方式 | 先检查表模型。经常按固定列等值过滤时考虑 Hash，缺少合适的分桶键时考虑 Random。 |
| 2 | 选择分桶键（仅 Hash 分桶） | 检查常用过滤列在单个分区内的分布。本例按商家查询，先评估 `seller_id`。 |
| 3 | 确定分桶数量 | 根据每个分区的数据量和集群资源估算，或使用 `BUCKETS AUTO`。 |
| 4 | 规划分桶维护策略 | 数据量增长时，区分要调整的是新分区还是已有分区。 |

## 一、选择分桶方式

Doris 支持两种分桶方式：**Hash 分桶**与 **Random 分桶**。两者的核心差异如下：

| 对比项 | Hash 分桶 | Random 分桶 |
|--------|----------|------------|
| 数据分布方式 | 按分桶键的 Hash 值划分 | 在分区内随机分配 |
| 是否需要分桶键 | 需要 | 不需要 |
| 是否支持分桶裁剪 | 支持 | 不支持 |
| 适用表模型 | DUPLICATE / UNIQUE / AGGREGATE | DUPLICATE 及部分 AGGREGATE 表 |
| 数据倾斜风险 | 取决于分桶键选择 | 较低 |
| 适用场景 | 频繁按分桶键等值过滤 | 任意维度分析、易倾斜数据 |

### 1. Hash 分桶

建表时，选择一列或多列作为分桶键，可以指定固定桶数，也可以使用 `BUCKETS AUTO`。在同一分区内，Doris 根据分桶键的 Hash 值和桶数确定目标桶。分桶键值相同的行一定落入同一个桶，不同的键值也可能落入同一个桶。

下图展示了 1 月 2 日的分区 `p250102`，其中 8 个桶的序号为 0 到 7。按 `seller_id` 分桶时，商家 42 的两笔订单都写入 7 号桶。查询这一天该商家的订单时，Doris 可以跳过其他日期的分区和当天其余 7 个桶。

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Hash 分桶时，商家 7 的订单 1004 写入 0 号桶，商家 42 的订单 1002 和 1003 都写入 7 号桶。](/images/table-desigin/hash-bucket-orders.png)

</div>

**推荐使用场景：**

- 业务频繁按某个字段进行等值过滤时，可将该字段作为分桶键，利用分桶裁剪减少扫描量。
- 同一分区内各个键值对应的数据量较为均匀，不易出现倾斜。

**示例：** 创建带有 Hash 分桶的表，详细语法请参考 [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md)。

使用有建库、建表、写入和查询权限的账号，在测试环境中创建 `demo` 库。示例使用单副本，便于在单 BE 环境中运行。生产环境请按可靠性要求设置副本数。

```sql
CREATE DATABASE IF NOT EXISTS demo;
```

```sql
CREATE TABLE demo.hash_bucket_tbl(
    dt          DATE NOT NULL,
    seller_id   BIGINT NOT NULL,
    order_id    BIGINT NOT NULL,
    amount      INT NOT NULL
)
DUPLICATE KEY(dt, seller_id, order_id)
PARTITION BY RANGE(dt) (
    PARTITION p250101 VALUES [("2025-01-01"), ("2025-01-02")),
    PARTITION p250102 VALUES [("2025-01-02"), ("2025-01-03"))
)
DISTRIBUTED BY HASH(seller_id) BUCKETS 8
PROPERTIES ("replication_num" = "1");

INSERT INTO demo.hash_bucket_tbl VALUES
    ('2025-01-01', 42, 1001,  80),
    ('2025-01-02', 42, 1002, 120),
    ('2025-01-02', 42, 1003,  30),
    ('2025-01-02',  7, 1004,  50);
```

示例中，`DISTRIBUTED BY HASH(seller_id)` 指定使用商家 ID 作为分桶键，`BUCKETS 8` 为**每个分区**创建 8 个桶。订单 1002 和 1003 都属于商家 42，因此落在 `p250102` 的同一个桶中。

### 2. Random 分桶

Random 分桶在每个分区中随机分配数据，不依赖于某个字段的 Hash 值。这样能降低热门键值造成的数据倾斜风险，但批次较少或大小相差较大时，各桶的数据量仍可能不均匀。

在常规随机写入模式下，同一写入实例会按分区、按批次选择 Tablet。假设将 `p250102` 中的三笔订单分两批写入。商家 42 的订单 1002 和 1003 如果分属不同批次，就可能写入不同的 Tablet。图中的批次划分和目标桶仅为示例。

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Random 分桶示例中，批次 A 的订单 1004 和 1002 写入 3 号桶，批次 B 的订单 1003 写入 4 号桶。](/images/table-desigin/random-bucket-orders.png)

</div>

对于支持 `load_to_single_tablet` 的导入方式，将其设为 `true` 可启用单分片导入模式。同一写入实例会为每个目标分区选定一个 Tablet 并在后续批次中复用，有助于减少小批量导入产生的写放大和 Compaction 开销。

**推荐使用场景：**

- 任意维度分析，业务无固定的过滤或关联列。
- 经常查询的列或组合列数据分布极不均匀，难以找到合适的分桶键。

**不适用场景：**

- 需要按键裁剪的点查。Random 分桶仍支持分区裁剪，但无法根据商家 ID 排除命中分区内的桶。
- UNIQUE 表和包含 `REPLACE` 或 `REPLACE_IF_NOT_NULL` 聚合列的 AGGREGATE 表不支持 Random 分桶。只使用 `SUM` 聚合列的 AGGREGATE 表可以使用 Random 分桶。

**示例：** 创建带有 Random 分桶的表，详细语法请参考 [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md)。

```sql
CREATE TABLE demo.random_bucket_tbl(
    dt          DATE NOT NULL,
    seller_id   BIGINT NOT NULL,
    order_id    BIGINT NOT NULL,
    amount      INT NOT NULL
)
DUPLICATE KEY(dt, seller_id, order_id)
PARTITION BY RANGE(dt) (
    PARTITION p250101 VALUES [("2025-01-01"), ("2025-01-02")),
    PARTITION p250102 VALUES [("2025-01-02"), ("2025-01-03"))
)
DISTRIBUTED BY RANDOM BUCKETS 8
PROPERTIES ("replication_num" = "1");

INSERT INTO demo.random_bucket_tbl SELECT * FROM demo.hash_bucket_tbl;
```

`DISTRIBUTED BY RANDOM` 无需指定分桶键。两张表的分区、每个分区的桶数和订单数据相同，便于比较查询时的扫描范围。

## 二、选择分桶键

:::tip 提示

只有 Hash 分桶需要选择分桶键，Random 分桶不需要。

:::

分桶键可以是一列或多列，不同表模型对分桶键的限制如下：

| 表模型 | 可选分桶键 |
|--------|----------|
| DUPLICATE | 任意 Key 列或 Value 列 |
| AGGREGATE / UNIQUE | 必须从 Key 列中选择 |

### 选择原则

按照业务查询特征，可参考以下原则选择分桶键：

| 原则 | 说明 | 对订单查询的影响 |
|------|------|------|
| 利用查询过滤条件 | 优先考虑经常用于等值过滤的列 | 按商家查销售额时，`HASH(seller_id)` 支持按商家裁剪。 |
| 利用高基数列 | 除了不同值的数量，还要检查热门值占比 | 如果某个商家占当天订单的 80%，按商家分桶会把这些订单放在同一个桶中，增加桶数也无法将其拆开。 |
| 高并发点查场景 | 选择点查时能给出完整键值的列 | 按订单号等值查询时，`HASH(order_id)` 可在每个命中分区中定位一个桶。 |
| 大吞吐查询场景 | 单列分布不均时，可以评估复合分桶键 | `HASH(seller_id, order_id)` 可分散大商家的订单，但只按商家查询时通常无法裁剪桶。 |

### 验证分桶裁剪

先去掉下面两条语句中的 `EXPLAIN`，查询商家 42 在 1 月 2 日的销售额。两张表都应返回 `150`（`120 + 30`）。再执行完整语句，比较执行计划中扫描节点的 `partitions` 和 `tablets` 字段。

```sql
EXPLAIN SELECT SUM(amount) FROM demo.hash_bucket_tbl
WHERE dt = '2025-01-02' AND seller_id = 42;

EXPLAIN SELECT SUM(amount) FROM demo.random_bucket_tbl
WHERE dt = '2025-01-02' AND seller_id = 42;
```

预期两张表都只选中 1 月 2 日的分区（`partitions=1/2`）。Hash 表只需访问当天 8 个 Tablet 中的 1 个（`tablets=1/8`），Random 表则保留当天的全部 8 个（`tablets=8/8`）。

下图对比了这两张表和另外两种分桶键。保持日期和商家条件不变，勾选“订单 1002”，观察复合分桶键选中的 Tablet 数如何变化。再取消日期条件，看看查询会涉及几个分区。每格代表一个 Tablet，选中比例不能直接换算为耗时或读取字节数。

<TabletPruning />

## 三、确定分桶数量

对于基表的每个分区，一个桶对应一个数据分片（Tablet）。不计副本和额外的物化索引时，基表的 Tablet 总数为各分区桶数之和。各分区桶数相同时，可简化为：

```text
Tablet 总数 = 分区数 × 每个分区的桶数
```

本例中，每张表有 2 个分区，每个分区有 8 个桶，共 16 个 Tablet。

:::caution 注意

修改默认桶数不会改变已有分区的桶数。确定分桶数量时，需预先考虑数据增长和机器扩容情况。

:::

自 2.0 版本起，Doris 支持根据集群资源和预估数据量自动设置分区的桶数。需要精确控制桶数时可手动指定。

### 1. 手动设置分桶数

通过 `DISTRIBUTED` 语句指定分桶数量：

```sql
-- Set hash bucket num to 8
DISTRIBUTED BY HASH(seller_id) BUCKETS 8

-- Set random bucket num to 8
DISTRIBUTED BY RANDOM BUCKETS 8
```

#### 决策原则

确定分桶数量时，遵循以下两个原则。当二者冲突时，**优先考虑大小原则**。

1. **大小原则**：每个 Tablet 的压缩后数据大小（不含索引）建议保持在 **1 GB 到 20 GB** 之间，Unique Key 表建议不超过 **10 GB**。
    - Tablet 过小会增加元数据管理压力，还可能影响聚合效果。
    - Tablet 过大不利于副本迁移与补齐，Schema Change 失败后重试的代价也更高。
    - 有 ADMIN 权限的用户可执行 `SHOW TABLETS FROM demo.hash_bucket_tbl PARTITIONS(p250102);`，按 `TabletId` 区分不同的 Tablet，比较行数和数据大小。多副本情况下，同一 Tablet 会出现多行。

2. **数量原则**：结合 BE 数量、磁盘数和常用查询命中的分区数，评估可并行读写的 Tablet 数量。桶数过少可能限制并行度，过多则会增加写入和管理开销。

:::caution MOW 表还需关注单 Tablet 行数

对于 MOW Unique Key 表，除压缩后数据大小外，还应评估单个 Tablet 的物理行数。Base Compaction 需要为参与合并的输入物理行建立行号转换映射，主体约占 8 字节/行。窄表或压缩率较高的表，即使 Tablet 大小符合上述建议，也可能因行数过多而出现 Compaction 内存不足。详细估算和处理建议参见 [MOW 大 Tablet 的 Compaction 内存开销](../../admin-manual/trouble-shooting/compaction.md#mow-compaction-memory)。

:::

此外还需注意：

- 可以将 BE 数量的整数倍作为候选桶数，但这不能保证各桶数据量均匀。
- 单个分区的分桶数通常建议不超过 **128**。如果需要更多桶，可先考虑缩小每个分区的范围。

#### 推荐配置示例

假设集群有 10 台 BE，每台 BE 一块磁盘。订单表每天写入约 200 GB 未压缩数据，压缩后每个日分区约 40 GB（单副本，不含索引）。可按以下方式比较候选桶数：

| 每个分区的桶数 | 平均每个 Tablet 的大小 |
|-----------------|-----------------|
| 8（本例） | 40 GB ÷ 8 = 5 GB |
| 10 | 40 GB ÷ 10 = 4 GB |
| 20 | 40 GB ÷ 20 = 2 GB |

三种方案的平均大小都在建议范围内。用实际业务数据比较各 Tablet 的大小、查询延迟和导入吞吐量，再确定桶数。

:::tip 提示

使用 `SHOW PARTITIONS FROM demo.hash_bucket_tbl;` 查看各分区的 `DataSize` 和 `ReplicationNum`。在存算一体集群中，`DataSize` 统计各副本的大小。副本齐全且没有额外物化索引时，可用 `DataSize ÷ ReplicationNum ÷ Buckets` 粗估单个 Tablet 的平均大小。`SHOW DATA` 返回表或索引的统计值，不能直接用作单个分区的大小。

:::

### 2. 自动设置分桶数

`BUCKETS AUTO` 在创建分区时确定桶数。动态分区可以根据历史分区的数据量估算后续分区的桶数。手动添加分区时，省略分布子句会沿用表的默认分桶配置。

如需尝试自动分桶，请使用新的表名，按分桶方式选择下面一组子句，替换前面建表语句中的 `DISTRIBUTED BY` 和 `PROPERTIES` 部分。

```sql
-- Set hash bucket auto
DISTRIBUTED BY HASH(seller_id) BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")

-- Set random bucket auto
DISTRIBUTED BY RANDOM BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")
```

`estimate_partition_size` 是可选的字符串，表示**单个分区的预估未压缩数据量**。本例中每天写入 200 GB 未压缩数据，因此填写 `200G`。

- 省略该属性时，建表的初始桶数默认为 10。显式提供估值时，Doris 根据估值和集群资源计算初始桶数。
- 该参数仅影响前期估算，不影响后续根据历史分区数据进行的推算。
- `estimate_partition_size` 只能在建表时设置，不能通过 `ALTER TABLE ... SET` 修改。尝试修改会报错 `You can not modify estimate partition size`。
- 从 4.0.1 起，自动 RANGE 分区支持根据历史数据推算桶数，建表时不能将 `AUTO PARTITION BY LIST` 与 `BUCKETS AUTO` 一起使用。

推算出的分桶数会被限制在 FE 配置项 `autobucket_min_buckets` 与 `autobucket_max_buckets` 之间：

| FE 配置项 | 默认值 | 说明 |
|---|---|---|
| `autobucket_min_buckets` | 3 | 自动分桶推算结果的下限。**Doris 4.0 系列自 4.0.8 版本起、4.1 系列自 4.1.4 版本起，默认值由 `1` 调整为 `3`** |
| `autobucket_max_buckets` | 128 | 自动分桶推算结果的上限 |

:::caution 版本行为变更（4.0.8 / 4.1.4）

在上述版本中，使用默认配置时，自动推算的桶数下限从 1 调整为 3，以改善小分区的并行度。

该变更只影响升级后**新创建**的分区，已有分区的分桶数保持不变。如需沿用旧行为，可将 `autobucket_min_buckets` 显式设置回 `1`。

:::

## 四、维护数据分桶

:::tip 提示

`ADD PARTITION` 可以单独指定新分区的桶数，分桶方式和分桶键须与表定义一致。此操作不会重新分配已有分区中的数据。

:::

假设从 1 月 3 日起，每天的订单量翻倍。具有表 ALTER 权限的用户可以为两张表各新增一个 16 桶的分区。

```sql
ALTER TABLE demo.hash_bucket_tbl
ADD PARTITION p250103 VALUES [("2025-01-03"), ("2025-01-04"))
DISTRIBUTED BY HASH(seller_id) BUCKETS 16;

ALTER TABLE demo.random_bucket_tbl
ADD PARTITION p250103 VALUES [("2025-01-03"), ("2025-01-04"))
DISTRIBUTED BY RANDOM BUCKETS 16;

SHOW PARTITIONS FROM demo.hash_bucket_tbl;
SHOW PARTITIONS FROM demo.random_bucket_tbl;
```

查看 `PartitionName` 和 `Buckets` 两列。两张表的预期结果如下：

```text
PartitionName    Buckets
p250101          8
p250102          8
p250103          16
```

前两个分区各保留 8 个桶。每张表现在有 `8 + 8 + 16 = 32` 个 Tablet。

- 若要调整后续新分区的默认桶数，参见 [ALTER TABLE DISTRIBUTION](../../sql-manual/sql-statements/table-and-view/table/ALTER-TABLE-DISTRIBUTION.md)。使用[动态分区](./dynamic-partitioning.md)时，还需检查 `dynamic_partition.buckets` 设置。
- 若要调整已有分区的桶数，可评估使用[临时分区](../../data-operate/delete/table-temp-partition.md)重写数据并替换原分区。替换前需校验数据，并处理重写期间的新增写入。
