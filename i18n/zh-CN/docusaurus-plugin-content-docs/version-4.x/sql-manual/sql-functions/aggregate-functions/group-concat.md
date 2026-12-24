---
{
    "title": "GROUP_CONCAT",
    "language": "zh-CN",
    "description": "GROUP_CONCAT 将组内的非 NULL 值连接成字符串，支持去重、排序和指定常量分隔符。"
}
---

## 描述

`GROUP_CONCAT` 将每组中的非 `NULL` 值连接成一个字符串。默认保留重复值（`ALL`）。可以使用 `DISTINCT` 去重，在函数内使用 `ORDER BY` 指定连接顺序。

## 语法

```sql
GROUP_CONCAT([ALL | DISTINCT] <str> [, <sep>]
             [ORDER BY <expr> [ASC | DESC] [NULLS FIRST | NULLS LAST] [, ...]])
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<str>` | 必选。要连接的字符串表达式。 |
| `<sep>` | 可选。字符串常量，默认为逗号 `','`，不附加空格。传入空字符串 `''` 时直接拼接各值。 |
| `<expr>` | 可选。用于确定组内连接顺序的可排序列或表达式，可指定多个，默认升序。省略 `ORDER BY` 时不保证连接顺序。 |

4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，Doris 会检查分隔符是否为常量。即使某列在组内的值都相同，也不能使用该列作为分隔符。例如，`GROUP_CONCAT(name, sep_col ORDER BY id)` 会报错 `separator must be a constant`。如果需要用竖线分隔，请改为 `GROUP_CONCAT(name, '|' ORDER BY id)`。此限制也适用于 `DISTINCT` 和 `MULTI_DISTINCT_GROUP_CONCAT`。

## 返回值

返回 `VARCHAR` 类型的字符串。输入中部分值为 `NULL` 时跳过这些值。没有输入行、所有值均为 `NULL` 或分隔符为 `NULL` 时返回 `NULL`。

## 示例 {#举例}

按升序连接，保留重复项并跳过 `NULL`。

```sql
WITH t AS (
    SELECT 'b' AS v UNION ALL SELECT NULL UNION ALL SELECT 'a' UNION ALL SELECT 'b'
)
SELECT GROUP_CONCAT(v ORDER BY v) AS result FROM t;
```

```text
+--------+
| result |
+--------+
| a,b,b  |
+--------+
```

去重后按降序连接，使用自定义分隔符。

```sql
WITH t AS (
    SELECT 'b' AS v UNION ALL SELECT 'a' UNION ALL SELECT 'b'
)
SELECT GROUP_CONCAT(DISTINCT v, ' - ' ORDER BY v DESC) AS result FROM t;
```

```text
+--------+
| result |
+--------+
| b - a  |
+--------+
```

输入值全为 `NULL`，或分隔符为 `NULL` 时，结果均为 `NULL`。

```sql
SELECT GROUP_CONCAT(CAST(NULL AS VARCHAR)) AS null_values,
       GROUP_CONCAT('a', NULL) AS null_separator;
```

```text
+-------------+----------------+
| null_values | null_separator |
+-------------+----------------+
| NULL        | NULL           |
+-------------+----------------+
```

对空结果集进行聚合。

```sql
SELECT GROUP_CONCAT(v) AS result FROM (SELECT 'a' AS v) t WHERE 1 = 0;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```
