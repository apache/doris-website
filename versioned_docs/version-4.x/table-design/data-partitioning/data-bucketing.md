---
{
    "title": "Data Bucketing",
    "language": "en",
    "mdx": {"format": "mdx"},
    "description": "Choose Hash or Random bucketing, pick a bucket key, and size daily partitions in Apache Doris. Compare Tablet pruning with EXPLAIN and adjust new partitions.",
    "keywords": [
        "Doris data bucketing",
        "Hash bucketing",
        "Random bucketing",
        "bucket key selection",
        "bucket number",
        "tablet",
        "data skew"
    ]
}
---

import TabletPruning from '@site/src/components/TabletPruning';

{/* Knowledge type: Architecture decision / Configuration parameter */}
{/* Applicable scenarios: Table design / Performance tuning / Data skew handling */}

A partition can be further divided into multiple data buckets according to business requirements. Each bucket is stored as a physical data shard (Tablet). A reasonable bucketing strategy can effectively reduce the amount of data scanned at query time, improve query performance, and increase concurrent processing capability.

This guide uses an orders table partitioned by day to show how to choose a bucketing method, select a bucket key, determine the number of buckets, and maintain the table as it grows. The most common query calculates a seller's sales for a given day.

## Quick Decision

Use the following steps to plan how to bucket your data.

| Step | Decision Item | Key Considerations |
|------|------|----------|
| 1 | Choose the bucketing method | Check which methods your table model supports. Consider Hash for frequent equality filters on the same columns, or Random if you have no suitable bucket key. |
| 2 | Select the bucket key (Hash bucketing only) | Check how data is distributed across values of the filter columns within a partition. Start with `seller_id` for queries by seller. |
| 3 | Determine the number of buckets | Estimate the count from the data volume per partition and the available cluster resources, or use `BUCKETS AUTO`. |
| 4 | Plan the bucket maintenance strategy | As data grows, decide whether to adjust bucket counts for new or existing partitions. |

## 1. Choose the Bucketing Method

Doris supports both **Hash bucketing** and **Random bucketing**.

| Comparison Item | Hash Bucketing | Random Bucketing |
|--------|----------|------------|
| Data distribution method | By the hash of the bucket key | Randomly within each partition |
| Whether a bucket key is required | Required | Not required |
| Whether bucket pruning is supported | Supported | Not supported |
| Applicable table models | DUPLICATE / UNIQUE / AGGREGATE | DUPLICATE and some AGGREGATE tables |
| Risk of data skew | Depends on the choice of bucket key | Lower |
| Applicable scenarios | Frequent equality filters on the bucket key | Analysis across many dimensions or data prone to skew |

### 1. Hash Bucketing

When creating a table, choose one or more columns as the bucket key. You can specify a fixed bucket count or use `BUCKETS AUTO`. Within each partition, Doris uses the hash of the bucket key and the bucket count to select a bucket. Rows with the same key always go to the same bucket. Different keys can also map to the same bucket.

The diagram shows the eight buckets in the January 2 partition (`p250102`), numbered 0 through 7. With `HASH(seller_id)`, both orders for seller 42 go to bucket 7. A query for that seller on January 2 can skip the other partitions and the other seven buckets in `p250102`.

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Hash bucketing sends order 1004 for seller 7 to bucket 0 and orders 1002 and 1003 for seller 42 to bucket 7.](/images/table-desigin/hash-bucket-orders.png)

</div>

**Recommended scenarios**

- Queries frequently use equality filters on the same column. Using that column as the bucket key lets Doris skip irrelevant buckets.
- Data is distributed relatively evenly across key values within each partition.

**Create a table with Hash bucketing**

For detailed syntax, see [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md).

Create the `demo` database in a test environment using an account with permission to create databases and tables, load data, and run queries. The examples use a single replica so you can run them on one BE. In production, choose a replica count that meets your reliability requirements.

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

In this example, `DISTRIBUTED BY HASH(seller_id)` uses the seller ID as the bucket key. `BUCKETS 8` creates 8 buckets **per partition**. Orders 1002 and 1003 both belong to seller 42, so they go to the same bucket in `p250102`.

### 2. Random Bucketing

Random bucketing distributes data randomly within each partition without hashing a column. This reduces the risk of skew from frequently occurring key values. Buckets can still differ in size if you load only a few batches or if batch sizes vary widely.

With standard Random bucketing, a writer selects a Tablet for each batch in each partition. Suppose the same three orders in `p250102` arrive in two batches. Orders 1002 and 1003 for seller 42 can go to different Tablets if they arrive in different batches. The diagram shows one possible way to group the orders and assign the batches to buckets.

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Random bucketing example with orders 1004 and 1002 in batch A going to bucket 3 and order 1003 in batch B going to bucket 4.](/images/table-desigin/random-bucket-orders.png)

</div>

For load methods that support `load_to_single_tablet`, set it to `true` to enable single-tablet load mode. Each writer selects one Tablet per target partition and reuses it for subsequent batches. This can reduce write amplification and compaction overhead for small batches.

**Recommended scenarios**

- Queries analyze many dimensions without consistent filter or join columns.
- Frequently queried columns or combinations of columns are so skewed that it is difficult to find a suitable bucket key.

**Unsuitable scenarios**

- Point queries that require bucket pruning. With Random bucketing, Doris can still prune partitions by date, but it cannot use the seller ID to skip buckets in the selected partitions.
- UNIQUE tables and AGGREGATE tables with `REPLACE` or `REPLACE_IF_NOT_NULL` columns do not support Random bucketing. AGGREGATE tables that use only `SUM` for aggregation support it.

**Create a table with Random bucketing**

For detailed syntax, see [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md).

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

`DISTRIBUTED BY RANDOM` requires no bucket key. Both tables now have the same partitions, the same number of buckets per partition, and the same order data, so you can compare how many Tablets a query needs to scan.

## 2. Select the Bucket Key

:::tip Tip

Only Hash bucketing requires selecting a bucket key. Random bucketing does not.

:::

The bucket key can consist of one or more columns. The table model determines which columns you can use.

| Table Model | Eligible Bucket Keys |
|--------|----------|
| DUPLICATE | Any Key column or Value column |
| AGGREGATE / UNIQUE | Key columns only |

### Selection Principles

Use your query patterns and data distribution to select a bucket key.

| Principle | Description | Effect on Order Queries |
|------|------|------|
| Query filters | Prefer columns frequently used in equality filters. | `HASH(seller_id)` allows bucket pruning when you query sales by seller. |
| High cardinality | Check both the number of distinct values and the share of rows for the most frequent values. | If one seller accounts for 80% of the day's orders, bucketing by seller puts all those orders in one bucket. Adding more buckets cannot split them up. |
| High-concurrency point queries | Choose a key for which point queries specify a value for every column. | With `HASH(order_id)`, filtering on a single order ID selects one bucket in each matching partition. |
| High-throughput queries | Consider a composite key if a single column leads to skew. | `HASH(seller_id, order_id)` can spread a large seller's orders across buckets. Queries that filter only by seller usually lose bucket pruning. |

### Verify Bucket Pruning

To calculate total sales for seller 42 on January 2, run the two `SELECT` statements below without `EXPLAIN`. Both should return `150` (`120 + 30`). Then run them with `EXPLAIN` and compare the `partitions` and `tablets` fields in each plan's scan node.

```sql
EXPLAIN SELECT SUM(amount) FROM demo.hash_bucket_tbl
WHERE dt = '2025-01-02' AND seller_id = 42;

EXPLAIN SELECT SUM(amount) FROM demo.random_bucket_tbl
WHERE dt = '2025-01-02' AND seller_id = 42;
```

Both plans should select only the January 2 partition (`partitions=1/2`). For the Hash table, Doris needs to scan just one of the eight Tablets in that partition (`tablets=1/8`). For the Random table, the plan includes all eight (`tablets=8/8`).

The diagram compares these two tables with two alternative bucket keys. Keep the date and seller filters selected, then select **Order 1002** and watch how the Tablet count changes for the composite key. Clear the date filter to see how many partitions the query accesses. Each cell represents one Tablet. The fraction of Tablets selected does not directly predict query time or bytes read.

<TabletPruning />

## 3. Determine the Number of Buckets

Each bucket in a base table partition corresponds to one data shard (Tablet). Excluding replicas and additional materialized indexes, the total number of Tablets is the sum of the bucket counts across all partitions. If every partition has the same bucket count, you can use this formula.

```text
Total Tablets = Number of partitions × Buckets per partition
```

In this example, each table has 2 partitions with 8 buckets each, for a total of 16 Tablets.

:::caution Caution

Changing the default bucket count leaves existing partitions unchanged. Plan for data growth and cluster expansion when choosing a bucket count.

:::

Starting in version 2.0, Doris can determine the bucket count for a partition automatically based on cluster resources and estimated data volume. Specify the count manually when you need an exact number.

### 1. Manually Set the Number of Buckets

Specify the number of buckets in the `DISTRIBUTED` clause.

```sql
-- Set hash bucket num to 8
DISTRIBUTED BY HASH(seller_id) BUCKETS 8

-- Set random bucket num to 8
DISTRIBUTED BY RANDOM BUCKETS 8
```

#### Decision Principles

Consider both Tablet size and the number of Tablets. If the two guidelines conflict, **prioritize Tablet size**.

1. **Tablet size** — Aim for **1 GB to 20 GB** of compressed data per Tablet, excluding indexes. For Unique Key tables, keep each Tablet at or below **10 GB**.
    - Small Tablets increase metadata overhead and can make aggregation less effective.
    - Large Tablets complicate replica migration and recovery and increase the cost of retrying a failed schema change.
    - With ADMIN privileges, run `SHOW TABLETS FROM demo.hash_bucket_tbl PARTITIONS(p250102);` to compare row counts and data sizes by `TabletId`. Each replica of a Tablet appears in a separate row.

2. **Tablet count** — Estimate how many Tablets Doris can read or write in parallel based on the number of BEs and disks and the number of partitions a typical query accesses. Too few buckets can limit parallelism. Too many can increase write and management overhead.

:::caution Consider the row count of each MOW tablet

For MOW Unique Key tables, consider the physical row count of each tablet as well as its compressed data size. Base Compaction builds a rowid conversion map for the physical input rows being merged, with approximately 8 bytes per row for the main mapping storage. Narrow tables or tables with high compression ratios may run out of memory during compaction because of a high row count, even when the tablet size meets the recommendations above. For estimates and mitigation guidance, see [Compaction memory overhead on large MOW tablets](../../admin-manual/trouble-shooting/compaction.md#mow-compaction-memory).

:::

**Additional considerations**

- You can try a multiple of the number of BEs, but this does not guarantee evenly sized buckets.
- The number of buckets in a single partition should generally not exceed **128**. If you need more, consider splitting the data into more partitions first.

#### Recommended Configuration Examples

Suppose the cluster has 10 BEs with one disk each. The orders table receives about 200 GB of uncompressed data per day. After compression, a single replica of each daily partition occupies about 40 GB, excluding indexes. Divide this size by the number of buckets to compare candidate configurations.

| Buckets per Partition | Average Tablet Size |
|-----------------|-----------------|
| 8 (this example) | 40 GB ÷ 8 = 5 GB |
| 10 | 40 GB ÷ 10 = 4 GB |
| 20 | 40 GB ÷ 20 = 2 GB |

All three averages fall within the recommended range. Compare individual Tablet sizes, query latency, and load throughput with your actual data before choosing a bucket count.

:::tip Tip

Run `SHOW PARTITIONS FROM demo.hash_bucket_tbl;` to check `DataSize` and `ReplicationNum` for each partition. In integrated storage and compute mode, `DataSize` includes all replicas. If all replicas are present and there are no additional materialized indexes, use `DataSize ÷ ReplicationNum ÷ Buckets` to estimate the average Tablet size. `SHOW DATA` reports table or index sizes, so its output does not give the size of an individual partition.

:::

### 2. Automatically Set the Number of Buckets

`BUCKETS AUTO` determines the bucket count when Doris creates a partition. Dynamic partitioning can use historical partition sizes to estimate bucket counts for subsequent partitions. When you add a partition manually and omit the distribution clause, it inherits the table's default bucketing configuration.

To try automatic bucketing, use a new table name in the corresponding `CREATE TABLE` example above. Replace the `DISTRIBUTED BY` and `PROPERTIES` clauses with the matching pair below.

```sql
-- Set hash bucket auto
DISTRIBUTED BY HASH(seller_id) BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")

-- Set random bucket auto
DISTRIBUTED BY RANDOM BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")
```

The optional string property `estimate_partition_size` specifies the **estimated uncompressed size of one partition**. The example uses `200G` because each daily partition holds 200 GB of uncompressed data.

- If you omit this property, the initial bucket count defaults to 10 at table creation. If you provide an estimate, Doris calculates the initial count from the estimate and cluster resources.
- The property only affects the initial estimate. It has no effect on later calculations based on historical partition sizes.
- Set `estimate_partition_size` when creating the table. `ALTER TABLE ... SET` cannot change it and returns `You can not modify estimate partition size`.
- Starting in version 4.0.1, automatic RANGE partitioning can use historical data to estimate the bucket count. You cannot combine `AUTO PARTITION BY LIST` with `BUCKETS AUTO` when creating a table.

The FE settings `autobucket_min_buckets` and `autobucket_max_buckets` set the lower and upper bounds for the calculated bucket count.

| FE configuration | Default | Description |
|---|---|---|
| `autobucket_min_buckets` | 3 | Lower bound of the auto bucketing result. **The default changed from `1` to `3` in 4.0.8 for the 4.0 series and in 4.1.4 for the 4.1 series** |
| `autobucket_max_buckets` | 128 | Upper bound of the auto bucketing result |

:::caution Behavior change (4.0.8 / 4.1.4)

These versions raise the default minimum bucket count from 1 to 3 to improve parallelism for small partitions.

The change only affects partitions **created after** the upgrade. Existing partitions keep their bucket counts. Set `autobucket_min_buckets` back to `1` explicitly to keep the old behavior.

:::

## 4. Maintain Data Bucketing

:::tip Tip

Use `ADD PARTITION` to set the bucket count for an individual new partition. The bucketing method and bucket key must match the table definition. Data in existing partitions stays in its original buckets.

:::

Suppose you expect daily order volume to double starting January 3. With ALTER privileges on both tables, add a partition with 16 buckets to each table.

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

Check the `PartitionName` and `Buckets` columns. You should see the following values for both tables.

```text
PartitionName    Buckets
p250101          8
p250102          8
p250103          16
```

The first two partitions keep 8 buckets each. Each table now has `8 + 8 + 16 = 32` Tablets.

- To change the default bucket count for future partitions, see [ALTER TABLE DISTRIBUTION](../../sql-manual/sql-statements/table-and-view/table/ALTER-TABLE-DISTRIBUTION.md). If you use [dynamic partitioning](./dynamic-partitioning.md), also check the `dynamic_partition.buckets` setting.
- To change the bucket count of an existing partition, consider rewriting the data in a [temporary partition](../../data-operate/delete/table-temp-partition.md) and replacing the original partition. Before the swap, validate the data and account for any writes received during the rewrite.
