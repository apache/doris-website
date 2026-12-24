---
{
    "title": "MAP_AGG",
    "language": "en",
    "description": "MAP_AGG aggregates key-value pairs into a MAP. Learn how Doris handles duplicate keys, NULLs, and IPv4 and IPv6 keys."
}
---

## Description

The MAP_AGG function is used to form a mapping structure based on key-value pairs from multiple rows of data.

For duplicate keys, `MAP_AGG` keeps the value encountered first during aggregation and ignores subsequent values for a key that already exists. When partial aggregate states are merged, the value already present in the destination state is also retained.

“Encountered first” refers to processing order, not insertion order. Scanning, parallel execution, and the order in which partial states are merged can affect which value is retained, so the value selected for a duplicate key is not guaranteed to be the same across queries. An outer `ORDER BY` only sorts result rows; it does not determine which value is retained for a duplicate key.

## Syntax

```sql
MAP_AGG(<expr1>, <expr2>)
MAP_AGG_V2(<expr1>, <expr2>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<expr1>` | Key expression. Supports Boolean, integer, floating-point, DECIMAL, date and time (including `TIMESTAMP_NS` and `TIMESTAMPTZ`), string, UUID, IPv4, and IPv6 types. See the execution version requirement below. |
| `<expr2>` | Value expression. Its type determines the value type of the resulting MAP. It can be NULL. |

In the development version and 4.1.6, `MAP_AGG` and `MAP_AGG_V2` use the same implementation. IPv4 and IPv6 keys require [be_exec_version](../../../admin-manual/config/fe-config.md#be_exec_version) 17 or higher. Upgrade all participating nodes before using IP keys. The maximum execution version in 4.2.0 is 14, so IP keys are unavailable in that release.

## Return Value

Returns a `MAP`, or an empty map if there are no input rows. The function keeps `NULL` keys and values. It treats multiple `NULL` keys as duplicates.

## Example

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

The following query contains a duplicate key, so the result contains only one key-value pair. The result can be `{1:"a"}` or `{1:"b"}`, depending on which value is processed first. One possible output is:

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

In the development version and 4.1.6, you can aggregate by IP address. This example sorts the keys so you can check the result.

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

A `NULL` key or value still produces a key-value pair.

```sql
SELECT MAP_AGG(CAST(NULL AS INT), 100), MAP_AGG(4, CAST(NULL AS INT));
```

```text
{null:100}  {4:null}
```
