---
{
    "title": "DROP INDEX",
    "language": "en",
    "description": "Drop an index from a table or remove inverted index files from selected partitions while keeping the index definition."
}
---

## Description

Drop an index from a table or remove inverted index files from selected partitions while keeping the index definition.

## Syntax

```sql
DROP INDEX [ IF EXISTS ] <index_name> ON [ <db_name> . ] <table_name>
    [ PARTITION ( <partition_name> [, ...] ) ];

ALTER TABLE [ <db_name> . ] <table_name> DROP INDEX [ IF EXISTS ] <index_name>
    [ PARTITION ( <partition_name> [, ...] ) ];
```

## Required Parameters

**1. `<index_name>`** is the name of the index.

**2. `<table_name>`** is the table that contains the index.

## Optional Parameters

**1. `<db_name>`** specifies the database. The default is the current database.

**2. `IF EXISTS`** skips the operation if the index does not exist. If the index exists but a partition name is invalid, the statement still fails.

**3. `PARTITION`** specifies one or more partitions. You can also write `PARTITIONS`. Omitting the clause drops the index definition from the entire table. This applies to inverted indexes and ANN indexes. In the current development version, `DROP INDEX` cannot drop a VARIANT values index.

### Restrictions on dropping index files by partition

The current development version and the 4.1 series starting with 4.1.6 support dropping inverted index files by partition. Version 4.2.0 does not support this syntax.

- Use a partitioned table in compute-storage coupled mode. The FE setting [enable_light_index_change](../../../../admin-manual/config/fe-config.md#enable_light_index_change) must be `true` (the default).
- In the current development version, each target partition must contain only local data. The operation fails if the table or target partition has a storage policy or the partition has data in remote storage. Tables with Changelog enabled also do not support dropping index files by partition.
- Only inverted indexes on non-VARIANT columns are supported. List existing permanent partitions explicitly. Temporary partitions and `PARTITIONS (*)` are not supported.
- Run this operation separately from other `ALTER TABLE` changes. If a build or drop job is still running for the same index on a target partition, wait for it to finish before retrying. Renaming the partition does not remove the conflict.

## Access Control Requirements

The user executing this SQL command must have at least the following privileges:

| Privilege            | Object             | Notes                                         |
|:---------------------|:-------------------|:----------------------------------------------|
| ALTER_PRIV           | Table              | DROP INDEX is an ALTER operation on the table |

## Examples

### Drop the index from the entire table

```sql
DROP INDEX IF EXISTS index_name ON table1;
```

### Remove index files from an older partition

This example creates a test table in the current database. You need privileges to create, load, query, and alter the table.

```sql
CREATE TABLE index_demo (
    id INT NOT NULL,
    tag VARCHAR(50),
    INDEX idx_tag (tag) USING INVERTED
)
DUPLICATE KEY(id)
PARTITION BY RANGE(id) (
    PARTITION p1 VALUES LESS THAN (100),
    PARTITION p2 VALUES LESS THAN (200)
)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO index_demo VALUES (10, 'old'), (110, 'new');
DROP INDEX idx_tag ON index_demo PARTITION (p1);
SHOW BUILD INDEX WHERE TableName = 'index_demo';
```

Doris removes the files asynchronously. Wait until the corresponding job reaches `FINISHED` before checking the table definition and data.

```sql
SHOW INDEX FROM index_demo;
SELECT id, tag FROM index_demo ORDER BY id;
```

`SHOW INDEX` still lists `idx_tag`. Doris removes the existing index files only from `p1`. The index on `p2` is unchanged, and both rows remain in the table.

```text
10   old
110  new
```

New writes can still generate index files. To rebuild the index for existing data in `p1`, run [BUILD INDEX](./BUILD-INDEX.md) and check the job status with [SHOW BUILD INDEX](./SHOW-BUILD-INDEX.md).

```sql
BUILD INDEX idx_tag ON index_demo PARTITION (p1);
SHOW BUILD INDEX WHERE TableName = 'index_demo';
```
