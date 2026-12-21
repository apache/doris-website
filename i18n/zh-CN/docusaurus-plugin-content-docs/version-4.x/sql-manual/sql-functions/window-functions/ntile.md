---
{
    "title": "NTILE",
    "language": "zh-CN",
    "description": "NTILE 将窗口分区内的有序行均匀分配到指定数量的桶，并返回每一行的桶编号。"
}
---

## 描述

NTILE() 是一个窗口函数，用于将有序数据集平均分配到指定数量的桶中。桶的编号从 1 开始顺序编号，直到指定的桶数。当数据无法平均分配时，优先将多出的记录分配给编号较小的桶，使得各个桶中的行数最多相差 1。

## 语法

```sql
NTILE(<constant_value>) OVER (
    [PARTITION BY <partition_expr> [, ...]]
    [ORDER BY <order_expr> [ASC | DESC] [NULLS FIRST | NULLS LAST] [, ...]
        [ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW]]
)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<constant_value>` | 桶数，必须为能折叠成正整数的常量表达式。自 4.2.0 起不接受 `LARGEINT`，即使值未超出 `BIGINT` 范围也会报错 |
| `<partition_expr>` | 可选，窗口分区表达式。省略时所有行属于同一分区 |
| `<order_expr>` | 可选，窗口内的排序表达式。需要稳定分桶时，请使用能唯一确定行顺序的排序键 |

## 返回值

返回 `BIGINT` 类型的桶编号，从 1 开始。合法输入不会返回 `NULL`。桶数为 `NULL`、0 或负数时查询报错。排序列中的 `NULL` 仍参与排序和分桶。

## 使用说明

窗口内的 `ORDER BY` 决定分桶结果，查询最外层的 `ORDER BY` 决定结果显示顺序。显式指定窗口范围时必须使用窗口内的 `ORDER BY`。窗口范围只支持 `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`，省略时自动使用该范围。

<a id="举例"></a>

## 示例

```sql
WITH student_scores AS (
    SELECT 'Alice' AS name, 98 AS score UNION ALL SELECT 'Bob', 95
    UNION ALL SELECT 'Charlie', 90 UNION ALL SELECT 'David', 85
    UNION ALL SELECT 'Eve', 82 UNION ALL SELECT 'Frank', 78
    UNION ALL SELECT 'Grace', 75 UNION ALL SELECT 'Henry', 70
)
SELECT name, score, NTILE(4) OVER (ORDER BY score DESC) AS quarter
FROM student_scores ORDER BY score DESC;
```

```text
+----------+-------+---------+
| name     | score | quarter |
+----------+-------+---------+
| Alice    | 98    | 1       |
| Bob      | 95    | 1       |
| Charlie  | 90    | 2       |
| David    | 85    | 2       |
| Eve      | 82    | 3       |
| Frank    | 78    | 3       |
| Grace    | 75    | 4       |
| Henry    | 70    | 4       |
+----------+-------+---------+
```

每个分区独立编号。排序列为 NULL 的行仍有桶编号。

```sql
WITH scores AS (
    SELECT 1 AS grp, 12 AS score UNION ALL SELECT 1, NULL
    UNION ALL SELECT 2, 10
)
SELECT grp, score, NTILE(2) OVER (PARTITION BY grp ORDER BY score DESC NULLS LAST) AS bucket_id
FROM scores ORDER BY grp, bucket_id;
```

```text
+-----+-------+-----------+
| grp | score | bucket_id |
+-----+-------+-----------+
| 1   | 12    | 1         |
| 1   | NULL  | 2         |
| 2   | 10    | 1         |
+-----+-------+-----------+
```

直接传入 `NULL` 时，分析阶段拒绝该参数。错误信息包含以下内容。

```sql
SELECT NTILE(NULL) OVER (ORDER BY number) FROM numbers("number" = "2");
```

```text
The bucket of NTILE must be a integer: ...
```
