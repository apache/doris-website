---
{
    "title": "表模型最佳实践",
    "language": "zh-CN",
    "description": "通过两批消费记录，对比 Apache Doris 明细模型、主键模型和聚合模型的查询结果。了解如何设计 Key 列、选择聚合函数，并区分 COUNT(*) 统计的分组数和原始记录数。"
}
---

<!-- 知识类型: 架构选型决策 + 配置参数 + 性能调优 -->
<!-- 适用场景: 建表前选型 / 数据模型理解 / count(*) 性能优化 -->

同样写入 5 笔消费记录，为什么聚合表和主键表都返回 4 行，金额却不同？下面用两批数据说明如何设计 Key 列、核对汇总结果和统计行数。

## 数据模型选择建议

建表前，先参考[表模型概述](./intro.mdx)，确定相同 Key 的数据再次写入时应怎样处理。

### 三种模型对比

以用户消费记录为例，明细模型（Duplicate Key）保留每笔消费，主键模型（Unique Key）可以用最新的日累计金额覆盖旧值，聚合模型（Aggregate Key）可以按天累加每笔消费金额。

### 部分列更新（Partial Column Update） {#部分列更新需求}

- [主键模型部分列更新](../../data-operate/update/update-of-unique-model)要求使用写时合并（Merge-on-Write），并通过相应的导入选项开启部分列更新。默认整行写入时，省略的列可能会被填入默认值或 NULL。
- [聚合模型部分列更新](../../data-operate/update/update-of-aggregate-model)可使用 `REPLACE_IF_NOT_NULL` 保留未提供的字段值。该函数也会忽略显式写入的 NULL，因此无法用它将已有值清空为 NULL。

## 建表时列类型建议

<!-- 知识类型: 配置参数 -->

1. 将 Key 列放在表结构的最前面，列顺序与 Key 声明一致。
2. 对数值型 ID，选择能覆盖预期取值范围的较小整数类型。
3. 对需要保留前导零的字符串 ID，可使用 `VARCHAR(n)`，按 UTF-8 编码后的最大字节数确定 `n`。`STRING` 只能用作 Value 列。

## Key 列在不同模型中的语义差异

<!-- 知识类型: 架构选型决策 -->

如果把用户 ID 和消费日期一起作为 Key，增加一列门店 ID 会产生什么影响？

| 模型 | Key 为 `(user_id, spend_date)` | 在 Key 末尾加入 `store_id` |
| --- | --- | --- |
| 明细模型 | 按用户和日期排序，保留每笔消费 | 还会按门店排序，行数不变 |
| 主键模型 | 每位用户每天保留一行 | 每位用户每天在每家门店各保留一行 |
| 聚合模型 | 按用户和日期汇总 | 按用户、日期和门店汇总 |

如果只想调整主键表的排序键（Sort Key），请保留原主键。自 4.1.0 起，写时合并主键表支持在 [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md) 中用 `ORDER BY` 单独指定排序列。

## 聚合模型（Aggregate Key Model）的局限性 {#aggregate-模型的局限性}

<!-- 知识类型: 性能调优 -->
<!-- 适用场景: 性能问题排查 / count(*) 查询优化 -->

聚合表按完整的 Key 返回汇总结果。建表时选择的聚合函数决定了以后还能从表中查到哪些信息。

### 一致性保证示例

在测试数据库中执行以下示例。需要数据库的 `CREATE_PRIV` 以及示例表的 `LOAD_PRIV` 和 `SELECT_PRIV` 权限。示例使用单副本，仅供测试。

每笔消费写入一行，`cost` 记录本次消费金额，`input_rows` 默认为 1。两列都按用户和日期求和。

```sql
CREATE TABLE daily_spend (
    user_id LARGEINT NOT NULL,
    spend_date DATE NOT NULL,
    cost BIGINT SUM NOT NULL,
    input_rows BIGINT SUM NOT NULL DEFAULT "1"
)
AGGREGATE KEY(user_id, spend_date)
DISTRIBUTED BY HASH(user_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO daily_spend (user_id, spend_date, cost) VALUES
    (10001, '2017-11-20', 50),
    (10002, '2017-11-21', 39);

INSERT INTO daily_spend (user_id, spend_date, cost) VALUES
    (10001, '2017-11-20', 1),
    (10001, '2017-11-21', 5),
    (10003, '2017-11-22', 22);

SELECT user_id, spend_date, cost, input_rows
FROM daily_spend
ORDER BY user_id, spend_date;
```

```text
user_id  spend_date  cost  input_rows
10001    2017-11-20    51           2
10001    2017-11-21     5           1
10002    2017-11-21    39           1
10003    2017-11-22    22           1
```

用户 10001 在 2017-11-20 的两笔消费分属两个批次。即使后台尚未合并这两个批次，Doris 也会在查询时完成聚合，返回总额 51 和笔数 2。

### 非一致聚合查询的语义陷阱

```sql
SELECT MIN(cost) FROM daily_spend;
```

```text
5
```

这里求的是所有用户每日消费总额中的最小值。单笔金额 1 已经计入当天的 51。如果还需要查询最小单笔金额，可以在建表时增加一个使用 `MIN` 的列，每次写入同一笔金额，或单独保留明细表。

### count(*) 查询的开销问题

```sql
SELECT COUNT(DISTINCT user_id) AS users_total,
       COUNT(*) AS user_days,
       SUM(input_rows) AS records_total
FROM daily_spend;
```

```text
users_total  user_days  records_total
          3          4              5
```

这 5 笔消费涉及 3 位用户，形成 4 个不同的用户与日期组合。`COUNT(*)` 统计的是这 4 组。当不同批次中仍有相同 Key 的数据需要合并时，Doris 需要根据完整的 Key 确定分组。Key 列越多、越宽，读取和合并这些列的开销可能越大。

### count(*) 性能优化方案

先确认要统计的对象，再决定是否增加计数列。

- 要统计**消费笔数**，用 `SUM(input_rows)` 汇总写入的记录数。重复写入同一笔消费会重复计数。
- 要统计**分组数**，直接使用 `COUNT(*)`。如果该查询开销较高，可评估增加 `group_marker BIGINT REPLACE NOT NULL DEFAULT "1"` 列，每次写入都保持值为 1。这样每组只贡献 1，用 `COALESCE(SUM(group_marker), 0)` 也能统计分组数，空表返回 0。请在实际数据上比较两种查询的耗时。

## 主键模型（Unique Key Model）的写时合并实现 {#unique-模型的写时合并实现}

<!-- 知识类型: 性能调优 -->

假设改用 `UNIQUE KEY(user_id, spend_date)`，`cost` 是普通 Value 列。按相同顺序整行写入两批数据，且未配置顺序列（Sequence Column）时，[写时合并](./merge-on-write.md)会在删除位图（delete bitmap）中标记被覆盖的旧行。下表用 `TRUE` 表示该行已被标记删除。

**第一次写入后的第一批数据**

| user_id | spend_date | cost | delete bit |
| ------- | ---------- | ---- | ---------- |
| 10001   | 2017-11-20 | 50   | FALSE      |
| 10002   | 2017-11-21 | 39   | FALSE      |

**第二次写入后的第一批数据**

| user_id | spend_date | cost | delete bit |
| ------- | ---------- | ---- | ---------- |
| 10001   | 2017-11-20 | 50   | TRUE       |
| 10002   | 2017-11-21 | 39   | FALSE      |

**第二批数据**

| user_id | spend_date | cost | delete bit |
| ------- | ---------- | ---- | ---------- |
| 10001   | 2017-11-20 | 1    | FALSE      |
| 10001   | 2017-11-21 | 5    | FALSE      |
| 10003   | 2017-11-22 | 22   | FALSE      |

查询时，Doris 跳过已标记的旧行，无需再按主键去重。`COUNT(*)` 仍为 4，但用户 10001 在 2017-11-20 的金额变成了 1。如果 1 是修正后的当日总额，结果符合预期。如果 1 是新增的消费金额，先前的 50 就会被覆盖。

## 明细模型（Duplicate Key Model） {#duplicate-模型}

<!-- 知识类型: 架构选型决策 -->

将同样的两批数据写入明细表，5 笔消费均可查询，`COUNT(*)` 为 5，`MIN(cost)` 为 1。需要按天汇总时，可以在查询中按 `user_id` 和 `spend_date` 分组，对 `cost` 求和。
