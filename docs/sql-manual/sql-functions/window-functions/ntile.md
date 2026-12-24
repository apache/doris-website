---
{
    "title": "NTILE",
    "language": "en",
    "description": "NTILE divides the rows in each window partition into evenly sized buckets and returns the bucket number for each row."
}
---

## Description

`NTILE` divides the ordered rows in each window partition into the specified number of buckets, numbered from 1. If the rows do not divide evenly, lower-numbered buckets receive the extra rows. Bucket sizes differ by at most one row.

## Syntax

```sql
NTILE(<constant_value>) OVER (
    [PARTITION BY <partition_expr> [, ...]]
    [ORDER BY <order_expr> [ASC | DESC] [NULLS FIRST | NULLS LAST] [, ...]
        [ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW]]
)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<constant_value>` | Required. The bucket count must be a constant expression that folds to a positive integer. Since 4.2.0, Doris rejects `LARGEINT` arguments even if the value fits in a `BIGINT`. |
| `<partition_expr>` | Optional. Expression that partitions the rows. If omitted, all rows belong to one partition. |
| `<order_expr>` | Optional. Expression that orders the rows within each partition. For reproducible results, use sort keys that uniquely determine the order. |

## Return Value

Returns the bucket number of each row as a `BIGINT`, starting at 1. Valid inputs never return `NULL`. A `NULL`, zero, or negative bucket count raises an error. Rows with `NULL` sort keys still receive a bucket number.

## Usage Notes

The `ORDER BY` inside `OVER` determines bucket assignment. The outer `ORDER BY` controls the display order. An explicit window frame requires an `ORDER BY` inside `OVER`. The only supported frame is `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, which Doris uses by default.

<a id="examples"></a>

## Example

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

Bucket numbering restarts in each partition. A row with a `NULL` score still receives a bucket number.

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

Passing `NULL` as the bucket count fails during analysis. The error message includes the following text.

```sql
SELECT NTILE(NULL) OVER (ORDER BY number) FROM numbers("number" = "2");
```

```text
The bucket of NTILE must be a integer: ...
```
