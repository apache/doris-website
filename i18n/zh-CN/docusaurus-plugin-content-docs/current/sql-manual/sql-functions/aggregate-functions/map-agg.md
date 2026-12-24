---
{
    "title": "MAP_AGG",
    "language": "zh-CN",
    "description": "MAP_AGG 将一组键值对聚合为 MAP，介绍重复键、NULL 和 4.1.6 中 IP 键的处理规则。"
}
---

## 描述

MAP_AGG 函数用于根据多行数据中的键值对形成一个映射结构。

对于相同的 key，`MAP_AGG` 保留聚合过程中先遇到的 value；如果 key 已存在，则忽略后来遇到的 value。合并局部聚合结果时，同样保留目标聚合状态中已有 key 的 value。

这里的“先遇到”指执行时的处理顺序，不代表数据写入顺序。扫描、并行执行和局部聚合结果的合并顺序都可能影响最终保留的 value，因此重复 key 对应的 value 不保证在多次查询之间保持一致。查询外层的 `ORDER BY` 只对结果行排序，不能决定重复 key 保留哪个 value。

## 语法

```sql
MAP_AGG(<expr1>, <expr2>)
MAP_AGG_V2(<expr1>, <expr2>)
```

## 参数 {#参数说明}

| 参数 | 描述 |
| --- | --- |
| `<expr1>` | 键表达式。支持布尔、整数、浮点、DECIMAL、日期时间（含 `TIMESTAMP_NS` 和 `TIMESTAMPTZ`）、字符串、UUID、IPv4 和 IPv6 类型。IP 键的版本要求见下文。 |
| `<expr2>` | 值表达式，决定返回 MAP 的值类型。支持上述类型，可为 NULL。 |

在当前开发版本和 4.1.6 中，`MAP_AGG` 和 `MAP_AGG_V2` 使用同一实现。以 IPv4 或 IPv6 为键时，要求 [be_exec_version](../../../admin-manual/config/fe-config.md#be_exec_version) 至少为 17。请在所有参与执行的节点升级完成后再使用。4.2.0 的最高执行版本为 14，不支持 IP 键。

## 返回值

返回 `MAP`。没有输入行时返回空 MAP。NULL 键和值会保留，多个 NULL 键按重复键处理。

## 示例 {#举例}

```sql
-- setup
CREATE TABLE nation (
    n_nationkey INT,
    n_name STRING,
    n_regionkey INT
) DISTRIBUTED BY HASH(n_nationkey) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO nation VALUES
    (0, 'ALGERIA', 0),
    (1, 'ARGENTINA', 1),
    (2, 'BRAZIL', 1),
    (3, 'CANADA', 1);
```

```sql
select `n_regionkey`, map_agg(`n_nationkey`, `n_name`) from `nation` group by `n_regionkey`;
```

```text
+-------------+-----------------------------------------+
| n_regionkey | map_agg(`n_nationkey`, `n_name`)        |
+-------------+-----------------------------------------+
|           0 | {0:"ALGERIA"}                           |
|           1 | {1:"ARGENTINA", 2:"BRAZIL", 3:"CANADA"} |
+-------------+-----------------------------------------+
```

```sql
select map_agg(`n_name`, `n_nationkey` % 5) from `nation`;
```

```text
+------------------------------------------------------+
| map_agg(`n_name`, `n_nationkey` % 5)                 |
+------------------------------------------------------+
| {"ALGERIA":0, "ARGENTINA":1, "BRAZIL":2, "CANADA":3} |
+------------------------------------------------------+
```

```sql
select map_agg(`n_name`, `n_nationkey` % 5) from `nation` where n_nationkey is null;
```

```text
+--------------------------------------+
| map_agg(`n_name`, `n_nationkey` % 5) |
+--------------------------------------+
| {}                                   |
+--------------------------------------+
```


下面的查询包含两个相同的 key，结果只包含一个键值对。输出可能为 `{1:"a"}` 或 `{1:"b"}`，取决于执行时先处理哪个 value。以下是一种可能的输出：

```sql
SELECT MAP_AGG(k, v) AS result
FROM (
    SELECT 1 AS k, 'a' AS v
    UNION ALL
    SELECT 1 AS k, 'b' AS v
) AS input;
```

```text
+---------+
| result  |
+---------+
| {1:"a"} |
+---------+
```

当前开发版本和 4.1.6 支持直接按 IP 地址聚合。以下示例对键排序，便于核对结果。

```sql
WITH hosts AS (
    SELECT CAST('192.168.0.1' AS IPV4) AS ip, 10 AS hits
    UNION ALL
    SELECT CAST('192.168.0.2' AS IPV4), 20
)
SELECT ARRAY_SORT(MAP_KEYS(MAP_AGG_V2(ip, hits))) FROM hosts;
```

```text
["192.168.0.1", "192.168.0.2"]
```

键或值为 NULL 时，仍会产生键值对。

```sql
SELECT MAP_AGG(CAST(NULL AS INT), 100), MAP_AGG(4, CAST(NULL AS INT));
```

```text
{null:100}  {4:null}
```
