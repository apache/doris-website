---
{
    "title": "Table Model Best Practices",
    "language": "en",
    "description": "Use two batches of purchases to see how the Doris table model and Key columns affect aggregation, COUNT(*) results, and query cost."
}
---

<!-- Knowledge type: Architecture selection decision + Configuration parameters + Performance tuning -->
<!-- Applicable scenarios: Model selection before table creation / Understanding data models / count(*) performance optimization -->

Why do an Aggregate table and a Unique table both return four rows for five purchases, yet show different amounts? The two batches below illustrate how to design keys, verify totals, and count rows.

## Data model selection recommendations

Before creating a table, use the [Table Model Overview](./intro.mdx) to decide how to handle repeated keys.

### Comparison of the three models

A Duplicate table can retain each purchase, a Unique table can replace a previous daily total with a new one, and an Aggregate table can add individual purchases to a daily total.

### Partial column update requirements

- [Partial column updates in the Unique model](../../data-operate/update/update-of-unique-model) require merge-on-write and the appropriate load option. With the default whole-row upsert, omitted columns can receive default values or NULL.
- [Partial column updates in the Aggregate model](../../data-operate/update/update-of-aggregate-model) can use `REPLACE_IF_NOT_NULL` to preserve omitted values. This function also ignores explicit NULLs, so you cannot use it to clear a value to NULL.

## Recommendations for column types when creating tables

<!-- Knowledge type: Configuration parameters -->

1. Place Key columns first in the schema, in the same order as in the key declaration.
2. For numeric IDs, choose the smallest integer type that covers the expected range.
3. For string IDs that must retain leading zeros, consider `VARCHAR(n)`. Set `n` to the maximum length in UTF-8 bytes. You can use `STRING` only for Value columns.

## Semantic differences of Key columns across models

<!-- Knowledge type: Architecture selection decision -->

If your key contains the user ID and purchase date, what changes when you add a store ID?

| Model | Key of `(user_id, spend_date)` | With `store_id` appended to the key |
| --- | --- | --- |
| Duplicate | Sorts by user and date and retains each purchase | Also sorts by store, with the same row count |
| Unique | Keeps one row per user per day | Keeps one row per user per day per store |
| Aggregate | Groups purchases by user and date | Groups purchases by user, date, and store |

If you only need to change the physical sort order of a Unique table, keep its primary key. Since 4.1.0, Unique tables with merge-on-write support a separate `ORDER BY` clause in [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md) to specify the sort columns.

## Limitations of the Aggregate model

<!-- Knowledge type: Performance tuning -->
<!-- Applicable scenarios: Performance troubleshooting / count(*) query optimization -->

An Aggregate table returns one result per complete key. The aggregation functions you specify at table creation determine what information remains available to queries.

### Example of consistency guarantees

Run the example in a test database. You need `CREATE_PRIV` on the database and `LOAD_PRIV` and `SELECT_PRIV` on the example table. The example uses a single replica for testing only.

Each input row represents one purchase. The `cost` column holds the purchase amount, and `input_rows` defaults to 1. Both columns are summed by user and date.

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

The two purchases by user 10001 on 2017-11-20 come from separate batches. Even if background compaction has yet to merge the batches, Doris completes the aggregation at query time and returns a total of 51 for two purchases.

### Semantic pitfall of inconsistent aggregation queries

```sql
SELECT MIN(cost) FROM daily_spend;
```

```text
5
```

This is the smallest daily total for any user. The individual purchase of 1 is already part of the daily total of 51. To track the smallest individual purchase as well, define another column with `MIN` and load the same purchase amount into both columns, or keep a separate table of individual purchases.

### count(*) query overhead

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

The five purchases involve three users and four distinct user-date pairs. `COUNT(*)` counts these four groups. If rows with the same key still need to be merged across batches, Doris uses the full key to identify the groups. Reading and merging the key columns can cost more as the number or width of those columns increases.

### count(*) performance optimization

Decide what you need to count before adding a counter column.

- To count **purchases**, use `SUM(input_rows)` to total the input records. Loading the same purchase twice counts it twice.
- To count **groups**, use `COUNT(*)`. If the query is expensive, consider adding a column defined as `group_marker BIGINT REPLACE NOT NULL DEFAULT "1"` and keep its value at 1 on every write. Each group then contributes 1 to `COALESCE(SUM(group_marker), 0)`, which also returns 0 for an empty table. Compare the execution times of both queries on your data.

## Merge-on-write implementation of the Unique model

<!-- Knowledge type: Performance tuning -->

Suppose you use `UNIQUE KEY(user_id, spend_date)` with `cost` as a regular Value column. Load the same two batches in order using whole-row upserts without a Sequence column. [Merge-on-write](./merge-on-write.md) marks overwritten rows in a delete bitmap. In the tables below, `TRUE` marks a deleted row.

**Batch 1 after the first load**

| user_id | spend_date | cost | delete bit |
| ------- | ---------- | ---- | ---------- |
| 10001   | 2017-11-20 | 50   | FALSE      |
| 10002   | 2017-11-21 | 39   | FALSE      |

**Batch 1 after the second load**

| user_id | spend_date | cost | delete bit |
| ------- | ---------- | ---- | ---------- |
| 10001   | 2017-11-20 | 50   | TRUE       |
| 10002   | 2017-11-21 | 39   | FALSE      |

**Batch 2**

| user_id | spend_date | cost | delete bit |
| ------- | ---------- | ---- | ---------- |
| 10001   | 2017-11-20 | 1    | FALSE      |
| 10001   | 2017-11-21 | 5    | FALSE      |
| 10003   | 2017-11-22 | 22   | FALSE      |

At query time, Doris skips the marked row without deduplicating by primary key again. `COUNT(*)` is still 4, but the amount for user 10001 on 2017-11-20 is now 1. If 1 is the corrected daily total, the result is correct. If 1 is another purchase, the table loses the earlier amount of 50.

## Duplicate model

<!-- Knowledge type: Architecture selection decision -->

A Duplicate table retains all five purchases from the two batches. `COUNT(*)` returns 5, and `MIN(cost)` returns 1. For daily totals, group by `user_id` and `spend_date` and sum `cost` at query time.
