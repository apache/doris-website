---
{
    "title": "SHOW PARTITIONS",
    "language": "zh-CN",
    "description": "该语句用于展示分区信息。支持内表，以及 Hive Catalog 和 Paimon Catalog 中的分区表。"
}
---

## 描述

该语句用于展示分区信息。支持内表（Internal Catalog），以及 Hive Catalog 和 Paimon Catalog（自 3.1.0 版本起）中的分区表。

对于 Hive Catalog 和 Paimon Catalog 中的表：

- 返回表的所有分区，包括多级分区。
- Hive 表只返回 `Partition` 一列；Paimon 表返回 `Partition`、`PartitionKey`、`RecordCount`、`FileSizeInBytes`、`FileCount` 五列，见[返回值](#返回值)。
- 自 5.0.0 版本起，Hive Catalog 也可以访问 Hive Metastore 中的 Paimon 表，对这些表执行该语句同样返回上述五列。详见 Hive Catalog 文档中的[访问 Paimon 表](../../../../lakehouse/catalogs/hive-catalog.mdx#paimon-tables)。

## 语法

```sql
SHOW [ TEMPORARY ] PARTITIONS
    FROM [ <catalog_name>. ][ <db_name>. ] <table_name>
    [ <where_clause> ]
    [ ORDER BY <order_by_key> ]
    [ LIMIT <limit_rows> ];
```

## 必选参数
**1. `<table_name>`**

需要指定查看分区信息的表名称。


## 可选参数
**1. `TEMPORARY`**

是否需要列出临时分区。只适用于内表。

**2. `<catalog_name>`**

表所在的 Catalog 名称。不指定时，使用当前 Catalog。

**3. `<db_name>`**

需要指定查看分区信息的数据库名称。

**4. `<where_clause>`**

过滤条件，支持 `PartitionId`,`PartitionName`,`State`,`Buckets`,`ReplicationNum`,`LastConsistencyCheckTime` 等列的过滤。

需要注意的是：
1. 目前 `where`子句等操作符。对字符型的 `PartitionName`, `State` 只支持`=`、`!=`、`like` 操作符。对其余的只支持 `=`、`!=`、`>`、`<`、`>=`、`<=` 操作符。
2. `where`子句使用上面的操作符时，列名需要在左侧。
3. `where`子句可以包含`AND`。
4. 对于 Hive Catalog 和 Paimon Catalog 中的表，只支持按 `PartitionName`（即分区名）过滤，例如 `WHERE PartitionName = 'region=east'` 或 `WHERE PartitionName LIKE 'region=%'`。其他列上的过滤条件不会生效。


**5. `<order_by_key>`**

排序条件，支持 `PartitionId`,`PartitionName`,`State`,`Buckets`,`ReplicationNum`,`LastConsistencyCheckTime` 等列的排序。对于 Hive Catalog 和 Paimon Catalog 中的表，结果始终按分区名排序，`ORDER BY` 只决定升序或降序，例如 `ORDER BY PartitionName DESC`。

**6. `<limit_rows>`**

返回的最大行数。

## 返回值

内表返回以下列：

| 列名                              | 类型       | 说明                                                         |
|---------------------------------|----------|------------------------------------------------------------|
| PartitionId | bigint   | 分区 ID                                                      |
| PartitionName | varchar  | 分区名称                                                       |
| VisibleVersion | int      | 该分区下，最大的 tablet 的 VisibleVersion                           |
| VisibleVersionTime | datetime | 该分区下，最近一次的 VisibleVersionde 时间                             |
| State | varchar  | 分区状态                                                       |
| PartitionKey | datetime | 分区键                                                        |
| Range | datetime | 该分区的分区区间                                                   |
| DistributionKey | varchar  | 该分区的分布键                                                    |
| Buckets | int      | 该分区的分桶数                                                    |
| ReplicationNum | int      | 该分区的副本书                                                    |
| StorageMedium | varchar  | 该分区的存储介质                                                   |
| CooldownTime | datetime | 该分区的降冷时间，如果没有冷热分离，该字段的值为 `[9999-12-31 23:59:59]` ，即一直为热数据。 |
| RemoteStoragePolicy | varchar  | 该分区的远端存储策略                                                 |
| LastConsistencyCheckTime | datetime | 该分区的上一次的分区一致性检查的时间                                         |
| DataSize | int      | 该分区下的数据大小                                                  |
| IsInMemory | boolean  | 是否为内存分区，默认为 `false`                                        |
| ReplicaAllocation | varchar  | 该分区的副本分布策略                                                 |
| IsMutable | boolean  | 该分区是否为可变分区，默认为 `true`                                      |
| SyncWithBaseTables | boolean  | 该分区是否和基表的数据同步保持一致                                          |
| UnsyncTables | varchar  | 该分区是否是非同步表的分区                                              |

Hive Catalog 和 Paimon Catalog 中的表返回以下列：

| 列名 | 类型 | 说明 |
|---|---|---|
| Partition | varchar | 分区名，例如 `pt1=2024-10-10/pt2=beijing` |
| PartitionKey | varchar | 仅 Paimon 表返回。表的分区列名，多个分区列以逗号分隔，每一行都相同 |
| RecordCount | varchar | 仅 Paimon 表返回。分区的记录数 |
| FileSizeInBytes | varchar | 仅 Paimon 表返回。分区数据文件的总大小，单位为字节 |
| FileCount | varchar | 仅 Paimon 表返回。分区的数据文件数 |


## 权限控制
需要具备要查看的表的 `SHOW` 权限。



## 示例

1. 展示指定 db 下指定表的所有非临时分区信息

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
2. 展示指定 db 下指定表的所有临时分区信息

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

3. 展示指定 db 下指定表的指定非临时分区的信息，并对结果进行过滤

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

4. 展示指定 db 下指定表的最新非临时分区的信息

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

5. 展示 Hive Catalog 中 Hive 表的所有分区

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

6. 展示 Paimon 表的所有分区。表可以位于 Paimon Catalog 中，也可以自 5.0.0 版本起通过 Hive Catalog 访问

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

其中 `FileSizeInBytes` 和 `FileCount` 取决于写入方式、文件格式和压缩方式，示例中的数值仅作示意。
