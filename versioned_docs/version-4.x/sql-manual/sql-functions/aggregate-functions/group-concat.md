---
{
    "title": "GROUP_CONCAT",
    "language": "en",
    "description": "GROUP_CONCAT joins non-NULL values in each group into a string, with optional deduplication, ordering, and a constant separator."
}
---

## Description

`GROUP_CONCAT` joins the non-`NULL` values in each group into one string. The default (`ALL`) keeps duplicates. Use `DISTINCT` to remove duplicates and `ORDER BY` inside the function to control the order of the values.

## Syntax

```sql
GROUP_CONCAT([ALL | DISTINCT] <str> [, <sep>]
             [ORDER BY <expr> [ASC | DESC] [NULLS FIRST | NULLS LAST] [, ...]])
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<str>` | Required. The string expression to concatenate. |
| `<sep>` | Optional. A constant string. The default is a comma (`','`) with no space. Use an empty string (`''`) to concatenate values directly. |
| `<expr>` | Optional. One or more sortable columns or expressions. The default sort order is ascending. Without `ORDER BY`, the order of the values is unspecified. |

Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, Doris checks that the separator is constant. A column is invalid even when all its values within a group are identical. For example, `GROUP_CONCAT(name, sep_col ORDER BY id)` fails with `separator must be a constant`. To separate names with a vertical bar, use `GROUP_CONCAT(name, '|' ORDER BY id)`. The same rule applies to `DISTINCT` and `MULTI_DISTINCT_GROUP_CONCAT`.

## Return Value

Returns a `VARCHAR` string. The function skips individual `NULL` values. It returns `NULL` if there are no input rows, if every input value is `NULL`, or if the separator is `NULL`.

## Example

Sort the values in ascending order, keeping duplicates and skipping `NULL`.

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

Remove duplicates, sort in descending order, and use a custom separator.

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

Both an all-`NULL` input and a `NULL` separator produce `NULL`.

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

Aggregate an empty result set.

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
