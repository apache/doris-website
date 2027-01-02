---
{
    "title": "数据分桶",
    "language": "zh-CN",
    "mdx": {"format": "mdx"},
    "description": "一个分区可以根据业务需求进一步划分为多个数据分桶（bucket）。每个分桶都作为一个物理数据分片（tablet）存储。合理的分桶策略可以有效降低查询时的数据扫描量，提升查询性能并增加并发处理能力。"
}
---

import TabletPruning from '@site/src/components/TabletPruning';

一个分区可以根据业务需求进一步划分为多个数据分桶（bucket）。每个分桶都作为一个物理数据分片（tablet）存储。合理的分桶策略可以有效降低查询时的数据扫描量，提升查询性能并增加并发处理能力。

本文以按天分区的订单明细表为例，先选择分桶方式，再选择分桶键，最后确定分桶数量与后续维护方式。假设最常见的查询是统计某个商家一天的销售额。

## 分桶方式

Doris 支持两种分桶方式：Hash 分桶与 Random 分桶。

### Hash 分桶

建表时，选择一列或多列作为分桶键，可以指定固定桶数，也可以使用 `BUCKETS AUTO`。在同一分区内，Doris 根据分桶键的 Hash 值和桶数确定目标桶。分桶键值相同的行一定落入同一个桶，不同的键值也可能落入同一个桶。

下图展示了 1 月 2 日的分区 `p250102`，其中 8 个桶的序号为 0 到 7。按 `seller_id` 分桶时，商家 42 的两笔订单都写入 7 号桶。查询这一天该商家的订单时，Doris 可以跳过其他日期的分区和当天其余 7 个桶。

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Hash 分桶时，商家 7 的订单 1004 写入 0 号桶，商家 42 的订单 1002 和 1003 都写入 7 号桶。](/images/table-desigin/hash-bucket-orders.png)

</div>

推荐在以下场景中使用 Hash 分桶：

* 业务频繁按某个字段进行等值过滤时，可将该字段作为分桶键，利用分桶裁剪减少扫描量。

* 同一分区内各个键值对应的数据量较为均匀，不易出现倾斜。

以下示例展示了如何创建带有 Hash 分桶的表。详细语法请参考 [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md)。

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

### Random 分桶

Random 分桶在每个分区中随机分配数据，不依赖于某个字段的 Hash 值。这样能降低热门键值造成的数据倾斜风险，但批次较少或大小相差较大时，各桶的数据量仍可能不均匀。

在常规随机写入模式下，同一写入实例会按分区、按批次选择 Tablet。假设将 `p250102` 中的三笔订单分两批写入。商家 42 的订单 1002 和 1003 如果分属不同批次，就可能写入不同的 Tablet。图中的批次划分和目标桶仅为示例。

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Random 分桶示例中，批次 A 的订单 1004 和 1002 写入 3 号桶，批次 B 的订单 1003 写入 4 号桶。](/images/table-desigin/random-bucket-orders.png)

</div>

对于支持 `load_to_single_tablet` 的导入方式，将其设为 `true` 可启用单分片导入模式。同一写入实例会为每个目标分区选定一个 Tablet 并在后续批次中复用，有助于减少小批量导入产生的写放大和 Compaction 开销。

在以下场景中，建议使用 Random 分桶：

* 在任意维度分析的场景中，业务没有固定的过滤或关联列。

* 经常查询的列或组合列数据分布极不均匀，难以找到合适的分桶键。

使用 Random 分桶时需注意以下限制。

* 需要按键裁剪的点查不适合使用 Random 分桶。Doris 仍可按日期裁剪分区，但无法根据商家 ID 排除命中分区内的桶。

* UNIQUE 表和包含 `REPLACE` 或 `REPLACE_IF_NOT_NULL` 聚合列的 AGGREGATE 表不支持 Random 分桶。只使用 `SUM` 聚合列的 AGGREGATE 表可以使用 Random 分桶。

以下示例展示了如何创建带有 Random 分桶的表。详细语法请参考 [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md)。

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

## 选择分桶键

:::tip 提示

只有 Hash 分桶需要选择分桶键，Random 分桶不需要选择分桶键。

:::

分桶键可以是一列或者多列。DUPLICATE 表的 Key 列与 Value 列都可以作为分桶键。AGGREGATE 和 UNIQUE 表的分桶列必须从 Key 列中选择。

通常情况下，可以根据以下规则选择分桶键：

* **利用查询过滤条件**。优先选择经常用于等值过滤的列。按商家查销售额时，`HASH(seller_id)` 支持按商家裁剪。

* **利用高基数列**。除了不同值的数量，还要检查热门值占比。如果某个商家占当天订单的 80%，按商家分桶会把这些订单放在同一个桶中，增加桶数也无法将其拆开。

* **高并发点查场景**。选择点查时能给出完整键值的列。按订单号等值查询时，`HASH(order_id)` 可在每个命中分区中定位一个桶。

* **大吞吐查询场景**。单列分布不均时，可以评估复合分桶键。`HASH(seller_id, order_id)` 可分散大商家的订单，但只按商家查询时通常无法裁剪桶。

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

## 选择分桶数量

在 Doris 中，基表每个分区的一个桶对应一个数据分片（Tablet）。不计副本和额外的物化索引时，基表的 Tablet 总数为各分区桶数之和。各分区桶数相同时，可用分区数乘以每个分区的桶数。本例中，每张表有 2 个分区，每个分区有 8 个桶，共 16 个 Tablet。修改默认桶数不会改变已有分区的桶数。

在确定分桶数量时，需预先考虑机器扩容情况。自 2.0 版本起，Doris 支持根据机器资源和集群信息自动设置分区中的分桶数。

### 手动设置分桶数

通过 `DISTRIBUTED` 语句可以指定分桶数量：

```sql
-- Set hash bucket num to 8
DISTRIBUTED BY HASH(seller_id) BUCKETS 8

-- Set random bucket num to 8
DISTRIBUTED BY RANDOM BUCKETS 8
```

在决定分桶数量时，通常遵循数量与大小两个原则，当发生冲突时，优先考虑大小原则：

* **大小原则**。建议每个 Tablet 的压缩后数据大小（不含索引）保持在 **1 GB 到 20 GB** 之间，Unique Key 表建议不超过 **10 GB**。过小的 Tablet 可能导致聚合效果不佳，增加元数据管理压力。过大的 Tablet 则不利于副本迁移、补齐，且会增加 Schema Change 操作的失败重试代价。有 ADMIN 权限的用户可执行 `SHOW TABLETS FROM demo.hash_bucket_tbl PARTITIONS(p250102);`，按 `TabletId` 区分不同的 Tablet，比较行数和数据大小。多副本情况下，同一 Tablet 会出现多行。

* **数量原则**。结合 BE 数量、磁盘数和常用查询命中的分区数，评估可并行读写的 Tablet 数量。桶数过少可能限制并行度，过多则会增加写入和管理开销。

:::caution MOW 表还需关注单 Tablet 行数

对于 MOW Unique Key 表，除压缩后数据大小外，还应评估单个 Tablet 的物理行数。Base Compaction 需要为参与合并的输入物理行建立行号转换映射，主体约占 8 字节/行。窄表或压缩率较高的表，即使 Tablet 大小符合上述建议，也可能因行数过多而出现 Compaction 内存不足。详细估算和处理建议参见 [MOW 大 Tablet 的 Compaction 内存开销](../../admin-manual/trouble-shooting/compaction.md#mow-compaction-memory)。

:::

可以将 BE 数量的整数倍作为候选桶数，但这不能保证各桶数据量均匀。通常每个分区的分桶数不应超过 **128**。如果需要更多桶，可先考虑缩小每个分区的范围。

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

### 自动设置分桶数

`BUCKETS AUTO` 在创建分区时确定桶数。在 Doris 3.x 中，[动态分区](./dynamic-partitioning.md)可根据历史分区的数据量估算后续分区的桶数。[自动分区](./auto-partitioning.md)创建的新分区沿用表的默认分桶配置。手动添加分区时，如果省略分布子句，也会沿用表的默认分桶配置。

如需试用自动分桶，请在前面的建表示例中使用新表名，并将 `DISTRIBUTED BY` 和 `PROPERTIES` 子句替换为下面对应的两行。

```sql
-- Set hash bucket auto
DISTRIBUTED BY HASH(seller_id) BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")

-- Set random bucket auto
DISTRIBUTED BY RANDOM BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")
```

`estimate_partition_size` 是可选的字符串，表示**单个分区的预估未压缩数据量**。本例中每天写入 200 GB 未压缩数据，因此填写 `200G`。显式提供估值时，Doris 根据估值和集群资源计算初始桶数。省略该属性时，建表时的初始默认桶数为 10。该参数不影响动态分区后续根据历史分区数据进行的推算。`estimate_partition_size` 只能在建表时设置，不能通过 `ALTER TABLE ... SET` 修改。尝试修改会报错 `You can not modify estimate partition size`。

## 维护数据分桶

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

* 若要调整后续新分区的默认桶数，可对非 Colocate 分区表使用 `ALTER TABLE ... MODIFY DISTRIBUTION`。使用[动态分区](./dynamic-partitioning.md)时，还需检查 `dynamic_partition.buckets` 设置。

* 若要调整已有分区的桶数，可评估使用[临时分区](../../data-operate/delete/table-temp-partition.md)重写数据并替换原分区。替换前需校验数据，并处理重写期间的新增写入。
