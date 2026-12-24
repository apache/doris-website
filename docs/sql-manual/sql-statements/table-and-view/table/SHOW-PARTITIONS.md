---
{
    "title": "SHOW PARTITIONS",
    "language": "en",
    "description": "This statement is used to display partition information. It supports internal tables and partitioned tables in Hive Catalogs and Paimon Catalogs."
}
---

## Descriptions

This statement is used to display partition information. It supports internal tables (Internal Catalog) and partitioned tables in Hive Catalogs and Paimon Catalogs (since 3.1.0).

For tables in Hive Catalogs and Paimon Catalogs:

- All partitions of the table are returned, including multi-level partitions.
- Hive tables return only the `Partition` column. Paimon tables return five columns: `Partition`, `PartitionKey`, `RecordCount`, `FileSizeInBytes`, and `FileCount`. See [Return Value](#return-value).
- Since 5.0.0, a Hive Catalog can also access Paimon tables in the Hive Metastore, and this statement returns the same five columns for these tables. See [Access Paimon Tables](../../../../lakehouse/catalogs/hive-catalog.mdx#paimon-tables) in the Hive Catalog documentation.

## Syntax

```sql
SHOW [ TEMPORARY ] PARTITIONS
    FROM [ <catalog_name>. ][ <db_name>. ] <table_name>
    [ <where_clause> ]
    [ ORDER BY <order_by_key> ]
    [ LIMIT <limit_rows> ];
```

## Required Parameters
**1. `<table_name>`**

The name of the table for which partition information needs to be viewed must be specified.


## Optional Parameters
**1. `TEMPORARY`**

Whether to query the information of temporary partitions. Applies only to internal tables.

**2. `<catalog_name>`**

The name of the Catalog that contains the table. If omitted, the current Catalog is used.

**3. `<db_name>`**

The name of the database for which partition information needs to be viewed must be specified.

**4. `<where_clause>`**

Filter conditions, supporting filtering on columns such as PartitionId, PartitionName, State, Buckets, ReplicationNum, LastConsistencyCheckTime, etc.

Please note that:
1. Currently, the where clause only supports the `=`, `!=`, `like` operator for string type PartitionName, State. For the other columns only support operators such as `=`, `!=`, `>`, `<`, `>=`, `<=`.
2. When using the above operators in the where clause, the column name needs to be on the left side.
3. Where clause can contains `AND`.
4. For tables in Hive Catalogs and Paimon Catalogs, only filtering by `PartitionName` (the partition name) is supported, for example `WHERE PartitionName = 'region=east'` or `WHERE PartitionName LIKE 'region=%'`. Filter conditions on other columns have no effect.

**5. `<order_by_key>`**

Sorting conditions, supporting sorting on columns such as PartitionId, PartitionName, State, Buckets, ReplicationNum, LastConsistencyCheckTime, etc. For tables in Hive Catalogs and Paimon Catalogs, results are always sorted by partition name, and `ORDER BY` only determines ascending or descending order, for example `ORDER BY PartitionName DESC`.

**6. `<limit_rows>`**

The maximum number of rows returned.

## Return Value

Internal tables return the following columns:

| Columns                  | DataType | Note                                                                                                                                                          |
|--------------------------|----------|---------------------------------------------------------------------------------------------------------------------------------------------------------------|
| PartitionId              | bigint   | Partition ID                                                                                                                                                  |
| PartitionName            | varchar  | Partition Name                                                                                                                                                |
| VisibleVersion           | int      | The maximum VisibleVersion of the tablets in this partition.                                                                                                  |
| VisibleVersionTime       | datetime | The time of the most recent VisibleVersion in this partition.                                                                                                 |
| State                    | varchar  | The State of this partition                                                                                                                                   |
| PartitionKey             | datetime | The partition key of this  partition                                                                                                                          |
| Range                    | datetime | The Range of this partition                                                                                                                                   |
| DistributionKey          | varchar  | The distribution key of this  partition                                                                                                                       |
| Buckets                  | int      | The bucket num of this partition                                                                                                                              |
| ReplicationNum           | int      | The replica num of this partition                                                                                                                             |
| StorageMedium            | varchar  | The storage medium of this partition                                                                                                                          |
| CooldownTime             | datetime | The cooldown time of this partition. If there is no hot-cold separation, the value of this field is [9999-12-31 23:59:59], which means it is always hot data. |
| RemoteStoragePolicy      | varchar  | The remote storage policy of this partition.                                                                                                                  |
| LastConsistencyCheckTime | datetime | The time of the last partition consistency check for this partition.                                                                                          |
| DataSize                 | int      | The data size under this partition.                                                                                                                           |
| IsInMemory               | boolean  | Whether it is an in-memory partition, the default is false.                                                                                                   |
| ReplicaAllocation        | varchar  | The replica distribution strategy of this partition.                                                                                                          |
| IsMutable                | boolean  | Whether the partition is mutable, the default is true.                                                                                                        |
| SyncWithBaseTables       | boolean  | Whether the partition is synchronized with the data of the base table.                                                                                        |
| UnsyncTables             | varchar  | Whether the partition is a partition of an unsynchronized table.                                                                                              |

Tables in Hive Catalogs and Paimon Catalogs return the following columns:

| Columns | DataType | Note |
|---|---|---|
| Partition | varchar | The partition name, for example `pt1=2024-10-10/pt2=beijing` |
| PartitionKey | varchar | Returned only for Paimon tables. The partition column names of the table, separated by commas; the same in every row |
| RecordCount | varchar | Returned only for Paimon tables. The number of records in the partition |
| FileSizeInBytes | varchar | Returned only for Paimon tables. The total size of the data files in the partition, in bytes |
| FileCount | varchar | Returned only for Paimon tables. The number of data files in the partition |


## Access Control Requirements
The SHOW permission for the table to be viewed is required.



## Examples

1. Show all non-temporary partition information for a specified table in a specified database.

```sql
SHOW PARTITIONS FROM t_agg;
```
```text
+-------------+---------------+----------------+---------------------+--------+--------------+-------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+-----------+------------+-------------------------+-----------+--------------------+--------------+
| PartitionId | PartitionName | VisibleVersion | VisibleVersionTime  | State  | PartitionKey | Range | DistributionKey | Buckets | ReplicationNum | StorageMedium | CooldownTime        | RemoteStoragePolicy | LastConsistencyCheckTime | DataSize  | IsInMemory | ReplicaAllocation       | IsMutable | SyncWithBaseTables | UnsyncTables |
+-------------+---------------+----------------+---------------------+--------+--------------+-------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+-----------+------------+-------------------------+-----------+--------------------+--------------+
| 170307      | t_agg         | 4              | 2024-11-05 16:13:40 | NORMAL |              |       | k1              | 1       | 1              | HDD           | 9999-12-31 23:59:59 |                     | NULL                     | 806.000 B | false      | tag.location.default: 1 | true      | true               | NULL         |
+-------------+---------------+----------------+---------------------+--------+--------------+-------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+-----------+------------+-------------------------+-----------+--------------------+--------------+
```
2. Show all temporary partition information for a specified table in a specified database.

```sql
SHOW TEMPORARY PARTITIONS FROM t_temp;
```
```text
+-------------+---------------+----------------+---------------------+--------+--------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+----------+------------+-------------------------+-----------+--------------------+--------------+
| PartitionId | PartitionName | VisibleVersion | VisibleVersionTime  | State  | PartitionKey | Range                                                                                                    | DistributionKey | Buckets | ReplicationNum | StorageMedium | CooldownTime        | RemoteStoragePolicy | LastConsistencyCheckTime | DataSize | IsInMemory | ReplicaAllocation       | IsMutable | SyncWithBaseTables | UnsyncTables |
+-------------+---------------+----------------+---------------------+--------+--------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+----------+------------+-------------------------+-----------+--------------------+--------------+
| 828863      | tp2020        | 1              | 2025-01-22 16:19:50 | NORMAL | create_time  | [types: [DATETIMEV2]; keys: [2020-01-01 00:00:00]; ..types: [DATETIMEV2]; keys: [2021-01-01 00:00:00]; ) | reference_no    | 1       | 1              | SSD           | 9999-12-31 23:59:59 |                     | NULL                     | 0.000    | false      | tag.location.default: 1 | true      | true               | NULL         |
+-------------+---------------+----------------+---------------------+--------+--------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+----------+------------+-------------------------+-----------+--------------------+--------------+
```

3. Show the information of a specified non-temporary partition for a specified table in a specified database, and filter the results.

```sql
SHOW PARTITIONS FROM t_agg WHERE PartitionName = "p2024";
```
```text
+-------------+---------------+----------------+---------------------+--------+-----------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+-----------+------------+-------------------------+-----------+--------------------+--------------+
| PartitionId | PartitionName | VisibleVersion | VisibleVersionTime  | State  | PartitionKey    | Range                                                                                                    | DistributionKey | Buckets | ReplicationNum | StorageMedium | CooldownTime        | RemoteStoragePolicy | LastConsistencyCheckTime | DataSize  | IsInMemory | ReplicaAllocation       | IsMutable | SyncWithBaseTables | UnsyncTables |
+-------------+---------------+----------------+---------------------+--------+-----------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+-----------+------------+-------------------------+-----------+--------------------+--------------+
| 169851      | p2024         | 2              | 2024-11-05 14:14:29 | NORMAL | idp_create_time | [types: [DATETIMEV2]; keys: [2024-01-01 00:00:00]; ..types: [DATETIMEV2]; keys: [2025-01-01 00:00:00]; ) | idp_es_id       | 3       | 1              | HDD           | 9999-12-31 23:59:59 |                     | NULL                     | 27.396 KB | false      | tag.location.default: 1 | true      | true               | NULL         |
+-------------+---------------+----------------+---------------------+--------+-----------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+-----------+------------+-------------------------+-----------+--------------------+--------------+
```

4. Show the information of the latest non-temporary partition for a specified table in a specified database.

```sql
SHOW PARTITIONS FROM t_agg ORDER BY PartitionId DESC LIMIT 1;
```
```text
+-------------+---------------+----------------+---------------------+--------+-----------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+----------+------------+-------------------------+-----------+--------------------+--------------+
| PartitionId | PartitionName | VisibleVersion | VisibleVersionTime  | State  | PartitionKey    | Range                                                                                                    | DistributionKey | Buckets | ReplicationNum | StorageMedium | CooldownTime        | RemoteStoragePolicy | LastConsistencyCheckTime | DataSize | IsInMemory | ReplicaAllocation       | IsMutable | SyncWithBaseTables | UnsyncTables |
+-------------+---------------+----------------+---------------------+--------+-----------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+----------+------------+-------------------------+-----------+--------------------+--------------+
| 169866      | p2025         | 1              | 2024-11-05 14:13:56 | NORMAL | idp_create_time | [types: [DATETIMEV2]; keys: [2025-01-01 00:00:00]; ..types: [DATETIMEV2]; keys: [2026-01-01 00:00:00]; ) | idp_es_id       | 3       | 1              | HDD           | 9999-12-31 23:59:59 |                     | NULL                     | 0.000    | false      | tag.location.default: 1 | true      | true               | NULL         |
+-------------+---------------+----------------+---------------------+--------+-----------------+----------------------------------------------------------------------------------------------------------+-----------------+---------+----------------+---------------+---------------------+---------------------+--------------------------+----------+------------+-------------------------+-----------+--------------------+--------------+
```

5. Show all partitions of a Hive table in a Hive Catalog.

```sql
SHOW PARTITIONS FROM hive_ctl.hive_db.hive_table;
```
```text
+-----------------------------+
| Partition                   |
+-----------------------------+
| pt1=2024-10-10/pt2=beijing  |
| pt1=2024-10-10/pt2=shanghai |
| pt1=2024-10-11/pt2=beijing  |
| pt1=2024-10-11/pt2=shanghai |
| pt1=2024-10-12/pt2=nanjing  |
+-----------------------------+
```

6. Show all partitions of a Paimon table. The table can be in a Paimon Catalog, or, since 5.0.0, accessed through a Hive Catalog.

```sql
SHOW PARTITIONS FROM paimon_ctl.paimon_db.events;
```
```text
+-------------+--------------+-------------+-----------------+-----------+
| Partition   | PartitionKey | RecordCount | FileSizeInBytes | FileCount |
+-------------+--------------+-------------+-----------------+-----------+
| region=east | region       | 2           | 1806            | 2         |
| region=west | region       | 1           | 903             | 1         |
+-------------+--------------+-------------+-----------------+-----------+
```

The values of `FileSizeInBytes` and `FileCount` depend on how the data was written, the file format, and the compression method. The values in this example are only illustrative.
