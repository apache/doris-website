---
{
    "title": "Data Bucketing",
    "language": "en",
    "mdx": {"format": "mdx"},
    "description": "A partition can further be divided into different data buckets based on business logic. Each bucket will be stored as a physical data tablet."
}
---

import TabletPruning from '@site/src/components/TabletPruning';

A partition can further be divided into different data buckets based on business logic. Each bucket will be stored as a physical data tablet. A reasonable bucket strategy can effectively reduce the amount of data scanned during queries, thereby improving query performance and increasing query concurrency.

The examples use an orders table partitioned by day. The most common query calculates a seller's total sales for a given day.

## Bucket Methods

Doris supports two bucket methods: Hash Bucketing and Random Bucketing.

### Hash Bucketing

When creating a table, select one or more columns as the bucket key and specify a fixed bucket count or use `BUCKETS AUTO`. Within each partition, Doris uses the hash of the bucket key and the number of buckets to choose a bucket. Rows with the same key always share a bucket. Different keys can also map to the same bucket.

The diagram shows the eight buckets in the January 2 partition (`p250102`), numbered 0 through 7. With `HASH(seller_id)`, both orders for seller 42 go to bucket 7. A query for that seller on January 2 can skip the other partitions and the other seven buckets in `p250102`.

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Hash bucketing sends order 1004 for seller 7 to bucket 0 and orders 1002 and 1003 for seller 42 to bucket 7.](/images/table-desigin/hash-bucket-orders.png)

</div>

Consider Hash Bucketing in the following scenarios.

* Your queries frequently filter a column by equality. Using that column as the bucket key allows Doris to prune buckets.

* The volume of data per key is relatively uniform within each partition.

The following example shows how to create a table with Hash Bucketing. For syntax, see [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md).

Use an account with privileges to create databases and tables, load data, and run queries in a test environment. The examples use one replica so they can run on a single BE. In production, choose a replica count that meets your reliability requirements.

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

`DISTRIBUTED BY HASH(seller_id)` uses the seller ID as the bucket key. `BUCKETS 8` creates eight buckets **per partition**. Orders 1002 and 1003 both belong to seller 42, so they go to the same bucket in `p250102`.

### Random Bucketing

Random Bucketing distributes data within a partition independently of column values. It reduces the risk of skew from frequent keys. A small number of batches or large differences in batch sizes can still result in uneven distribution.

With standard Random bucketing, a writer selects a Tablet for each batch in each partition. Suppose the same three orders in `p250102` arrive in two batches. Orders 1002 and 1003 for seller 42 can go to different Tablets if they arrive in different batches. The diagram shows one possible way to group the orders and assign the batches to buckets.

<div style={{width: '50%', minWidth: 'min(18rem, 100%)', marginInline: 'auto'}}>

![Random bucketing example with orders 1004 and 1002 in batch A going to bucket 3 and order 1003 in batch B going to bucket 4.](/images/table-desigin/random-bucket-orders.png)

</div>

For load methods that support `load_to_single_tablet`, set it to `true` to enable single-tablet loading. Each writer selects one tablet per target partition and reuses it across batches. This can reduce write amplification and compaction overhead for small loads.

Consider Random Bucketing in the following scenarios.

* Your queries analyze multiple dimensions without consistently filtering or joining on a specific column.

* Frequently queried columns or combinations of columns are highly skewed, making it hard to find a suitable bucket key.

Random Bucketing has the following limitations.

* Point queries that rely on bucket pruning are a poor fit. Doris can still prune partitions by date, but it cannot use the seller ID to skip buckets in the selected partitions.

* UNIQUE tables and AGGREGATE tables with `REPLACE` or `REPLACE_IF_NOT_NULL` columns do not support Random Bucketing. AGGREGATE tables that use only `SUM` columns support it.

The following example shows how to create a table with Random Bucketing. For syntax, see [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE.md).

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

`DISTRIBUTED BY RANDOM` requires no bucket key. Both tables have the same partitions, bucket counts, and order data so you can compare how many tablets each query scans.

## Choosing Bucket Keys

:::tip Note

Only Hash Bucketing requires a bucket key.

:::

A bucket key can consist of one or more columns. In DUPLICATE tables, you can choose Key or Value columns. In AGGREGATE and UNIQUE tables, choose only Key columns.

Use the following rules to choose bucket keys.

* **Using Query Filter Conditions**. Prefer columns frequently used in equality filters. For sales by seller, `HASH(seller_id)` lets Doris prune buckets by seller ID.

* **Using High Cardinality Columns**. Check how frequent the most common values are as well as the number of distinct values. If one seller accounts for 80% of the day's orders, hashing by seller puts all those orders in a single bucket. Adding more buckets cannot split that seller's orders across buckets.

* **High-Concurrency Point Query Scenarios**. Choose a key whose complete value is available to the query. With `HASH(order_id)`, an equality filter on the order ID selects one bucket in each matching partition.

* **High-Throughput Query Scenarios**. Consider a composite key if a single column produces skew. `HASH(seller_id, order_id)` can distribute a large seller's orders across multiple buckets, but filtering only by seller generally prevents bucket pruning.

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

## Choosing the Number of Buckets

Each bucket in a base table partition corresponds to one data shard (Tablet). Excluding replicas and additional materialized indexes, the total number of Tablets is the sum of the bucket counts across all partitions. If all partitions have the same bucket count, multiply that count by the number of partitions. In this example, each table has 2 partitions with 8 buckets each, for a total of 16 Tablets. Changing the default bucket count leaves existing partitions unchanged.

When determining the number of buckets, you need to consider machine expansion in advance. Starting from version 2.0, Doris supports automatically setting the number of buckets in partitions based on machine resources and cluster information.

### Manually Setting the Number of Buckets

You can specify the number of buckets using the `DISTRIBUTED` statement:

```sql
-- Set hash bucket num to 8
DISTRIBUTED BY HASH(seller_id) BUCKETS 8

-- Set random bucket num to 8
DISTRIBUTED BY RANDOM BUCKETS 8
```

When determining the number of buckets, two principles are usually followed: quantity and size. If there is a conflict between the two, the size principle is prioritized:

* **Size Principle**. Aim for **1 GB to 20 GB** of compressed data per Tablet, excluding indexes. For Unique Key tables, keep each Tablet at or below **10 GB**. Small Tablets increase metadata overhead and can make aggregation less effective. Large Tablets complicate replica migration and recovery and increase the cost of retrying a failed schema change. With ADMIN privileges, run `SHOW TABLETS FROM demo.hash_bucket_tbl PARTITIONS(p250102);` to compare row counts and data sizes by `TabletId`. Each replica of a Tablet appears in a separate row.

* **Quantity Principle**. Consider the number of BEs, disks, and partitions that typical queries access to estimate how many Tablets can be read or written in parallel. Too few buckets can limit parallelism. Too many can increase write and management overhead.

:::caution Consider the row count of each MOW tablet

For MOW Unique Key tables, consider the physical row count of each tablet as well as its compressed data size. Base Compaction builds a rowid conversion map for the physical input rows being merged, with approximately 8 bytes per row for the main mapping storage. Narrow tables or tables with high compression ratios may run out of memory during compaction because of a high row count, even when the tablet size meets the recommendations above. For estimates and mitigation guidance, see [Compaction memory overhead on large MOW tablets](../../admin-manual/trouble-shooting/compaction.md#mow-compaction-memory).

:::

You can try a multiple of the number of BEs, but this does not guarantee evenly sized buckets. Generally, the bucket count per partition should not exceed **128**. If you need more, consider splitting the data into more partitions first.

Suppose the cluster has 10 BEs with one disk each. The orders table receives about 200 GB of uncompressed data per day. After compression, a single replica of each daily partition occupies about 40 GB, excluding indexes. Divide this size by the number of buckets to compare candidate configurations.

| Buckets per Partition | Average Tablet Size |
|-----------------|-----------------|
| 8 (this example) | 40 GB ÷ 8 = 5 GB |
| 10 | 40 GB ÷ 10 = 4 GB |
| 20 | 40 GB ÷ 20 = 2 GB |

All three averages fall within the recommended range. Compare individual Tablet sizes, query latency, and load throughput with your actual data before choosing a bucket count.

:::tip Note

Run `SHOW PARTITIONS FROM demo.hash_bucket_tbl;` to check `DataSize` and `ReplicationNum` for each partition. In integrated storage and compute mode, `DataSize` includes all replicas. If all replicas are present and there are no additional materialized indexes, use `DataSize ÷ ReplicationNum ÷ Buckets` to estimate the average Tablet size. `SHOW DATA` reports table or index sizes, so its output does not give the size of an individual partition.

:::

### Automatic Bucket Number Setting

`BUCKETS AUTO` determines the bucket count when Doris creates a partition. In Doris 3.x, [dynamic partitioning](./dynamic-partitioning.md) can use historical partition sizes to estimate bucket counts for subsequent partitions. Partitions created by [automatic partitioning](./auto-partitioning.md) and partitions added manually without a distribution clause inherit the table's default bucketing configuration.

To try automatic bucketing, use a new table name in the corresponding `CREATE TABLE` example above. Replace the `DISTRIBUTED BY` and `PROPERTIES` clauses with the matching pair below.

```sql
-- Set hash bucket auto
DISTRIBUTED BY HASH(seller_id) BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")

-- Set random bucket auto
DISTRIBUTED BY RANDOM BUCKETS AUTO
PROPERTIES ("replication_num" = "1", "estimate_partition_size" = "200G")
```

The optional string property `estimate_partition_size` specifies the **estimated uncompressed size of one partition**. The example uses `200G` because each daily partition holds 200 GB of uncompressed data. If you provide an estimate, Doris calculates the initial bucket count from the estimate and cluster resources. If you omit it, the initial bucket count defaults to 10 at table creation. The property does not affect subsequent calculations based on historical partition sizes for dynamic partitioning. Set `estimate_partition_size` when creating the table. `ALTER TABLE ... SET` cannot change it and returns `You can not modify estimate partition size`.

## Maintaining Data Buckets

:::tip Note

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

* To change the default bucket count for future partitions, use `ALTER TABLE ... MODIFY DISTRIBUTION` on a partitioned table that does not belong to a Colocate group. If you use [dynamic partitioning](./dynamic-partitioning.md), also check the `dynamic_partition.buckets` setting.

* To change the bucket count of an existing partition, consider rewriting the data in a [temporary partition](../../data-operate/delete/table-temp-partition.md) and replacing the original partition. Before the swap, validate the data and account for any writes received during the rewrite.
