---
{
    "title": "INDEX_DISK_USAGE",
    "language": "en",
    "description": "Measure disk space used by inverted and ANN indexes on internal tables by partition, index, tablet, rowset, or segment."
}
---

## Description

Since 4.2.0, `INDEX_DISK_USAGE` reads index file metadata for an OLAP table in the internal catalog and reports disk usage for inverted and ANN indexes. You need `SHOW` access to the table. Doris selects one BE per tablet, so the result counts each tablet once regardless of its replica count.

:::caution Use with care on large tables

Reading index files across many partitions can generate substantial I/O, especially on object storage. Start with one partition during off-peak hours. Keep `level="tablet"` and `position_detail="false"` until you know the cost, then query additional partitions in batches.

The FE counts tablets in the base table and every visible rollup in the selected partitions. The `indexes` argument restricts the indexes reported, but does not reduce this count. An outer `WHERE` or `LIMIT` cannot replace `partitions`. Request SNII position details only when you need them because they require extra dictionary reads.

:::

## Syntax

```sql
INDEX_DISK_USAGE(
    "database" = "<database>",
    "table" = "<table>"
    [, "partitions" = "<partition_list>"]
    [, "indexes" = "<index_list>"]
    [, "level" = "<level>"]
    [, "position_detail" = "<position_detail>"]
)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `database` | Required. Nonempty database name in the internal catalog. |
| `table` | Required. Nonempty OLAP table name. Views and external tables are unsupported. |
| `partitions` | Optional comma-separated list of partition names. Defaults to all non-temporary partitions. Temporary partitions cannot be selected. |
| `indexes` | Optional comma-separated list of inverted or ANN index names. By default, the result includes all indexes and shared container overhead. Specifying names returns only matching indexes. |
| `level` | Optional. Defaults to `tablet`. Use `rowset` or `segment` for a finer breakdown. |
| `position_detail` | Optional boolean string. Defaults to `false`. For SNII term indexes that store positions, `true` separates position bytes from posting bytes without changing the total. |

Pass all arguments as strings. Omit an optional filter to leave it unrestricted. The string `"NULL"` is a literal value.

The [session variable](../../basic-element/session-variables.md#index_disk_usage_max_tablets) `index_disk_usage_max_tablets` limits each call to 20,000 tablets by default. With `position_detail="true"`, the additional `index_disk_usage_position_detail_max_tablets` limit defaults to 10,000. The query fails if either applicable limit is exceeded. Reduce the partition list before considering an increase.

## Return Value

Returns a table. Each unit of aggregation can produce multiple records for different indexes, subpaths, or structures. Names that cannot be resolved from the current schema are `NULL`. A component can also be `NULL` if it is inapplicable or cannot be measured separately. Treat these values separately from zero.

| Column | Type | Description |
| --- | --- | --- |
| `PARTITION_NAME`, `MATERIALIZED_INDEX_NAME` | VARCHAR | Partition and base table or rollup names. |
| `TABLET_ID`, `BACKEND_ID` | BIGINT | Tablet ID and the BE selected to read it. |
| `ROWSET_ID` | VARCHAR | Rowset ID. `NULL` at the `tablet` level. |
| `SEGMENT_ID` | INT | Segment ID. Only available at the `segment` level. |
| `INDEX_ID` | BIGINT | Index ID. `NULL` for shared container records. |
| `INDEX_NAME`, `INDEX_TYPE`, `COLUMN_NAME`, `INDEX_SUFFIX` | VARCHAR | Index name, type (`INVERTED` or `ANN`), column, and index suffix. A shared container has no single owning index. |
| `STRUCTURE`, `STORAGE_FORMAT` | VARCHAR | Structure (`TERM`, `BKD`, `ANN`, or `CONTAINER`) and storage format, such as `V3` or `SNII`. |
| `SEGMENT_COUNT`, `ROW_COUNT` | BIGINT | Segments and rows covered by the record. Different indexes can cover the same rows, so adding these counts across indexes overcounts table rows. |
| `TOTAL_BYTES` | BIGINT | Total bytes attributed to this record. To measure the entire index file, omit `indexes` and include `CONTAINER` records. |
| `DICT_BYTES`, `POSTING_BYTES` | BIGINT | Dictionary and posting list sizes in bytes. |
| `POSITION_BYTES` | BIGINT | Position data in bytes. When an SNII term index stores positions, this field defaults to `NULL` and `POSTING_BYTES` includes these bytes. SNII term indexes without positions return 0. |
| `STATS_BYTES`, `OTHER_BYTES` | BIGINT | Statistics metadata and other bytes. Shared container overhead appears in `OTHER_BYTES`. |
| `STATS_SOURCE` | VARCHAR | `FILE` in 4.2.0. Statistics come from index files. |

## Examples

### Start with one partition

The following example requires permissions to create a database and table, load data, and run queries. The single replica is for demonstration only.

```sql
CREATE DATABASE IF NOT EXISTS index_usage_demo;
USE index_usage_demo;

CREATE TABLE request_events (
    day_id INT,
    id BIGINT,
    message STRING,
    INDEX idx_message (message) USING INVERTED
        PROPERTIES ("parser" = "english", "support_phrase" = "true")
)
DUPLICATE KEY(day_id, id)
PARTITION BY RANGE(day_id) (
    PARTITION p1 VALUES LESS THAN (2),
    PARTITION p2 VALUES LESS THAN (3)
)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1", "inverted_index_storage_format" = "SNII");

INSERT INTO request_events VALUES
    (1, 1, 'network timeout'), (1, 2, 'network available'), (2, 3, 'timeout');

SELECT PARTITION_NAME, INDEX_NAME, STRUCTURE, SUM(TOTAL_BYTES) > 0 AS has_bytes
FROM INDEX_DISK_USAGE(
    "database" = "index_usage_demo", "table" = "request_events",
    "partitions" = "p1", "indexes" = "idx_message"
)
GROUP BY PARTITION_NAME, INDEX_NAME, STRUCTURE;
```

```text
+----------------+-------------+-----------+-----------+
| PARTITION_NAME | INDEX_NAME  | STRUCTURE | has_bytes |
+----------------+-------------+-----------+-----------+
| p1             | idx_message | TERM      |         1 |
+----------------+-------------+-----------+-----------+
```

To see the actual byte count, replace `SUM(TOTAL_BYTES) > 0` with `SUM(TOTAL_BYTES)`. The value depends on file layout and compaction progress.

### Inspect segments and shared overhead

```sql
SELECT STRUCTURE, INDEX_NAME, COUNT(SEGMENT_ID) > 0 AS has_segment
FROM INDEX_DISK_USAGE(
    "database" = "index_usage_demo", "table" = "request_events",
    "partitions" = "p1", "level" = "segment", "position_detail" = "true"
)
GROUP BY STRUCTURE, INDEX_NAME
ORDER BY STRUCTURE;
```

```text
+-----------+-------------+-------------+
| STRUCTURE | INDEX_NAME  | has_segment |
+-----------+-------------+-------------+
| CONTAINER | NULL        |           1 |
| TERM      | idx_message |           1 |
+-----------+-------------+-------------+
```

This example omits `indexes`, so the result includes the shared container overhead. To compare sizes of individual indexes, specify `indexes` and omit position details.
