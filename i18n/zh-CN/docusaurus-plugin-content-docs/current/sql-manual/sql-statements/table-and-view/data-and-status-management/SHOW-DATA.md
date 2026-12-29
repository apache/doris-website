---
{
    "title": "SHOW DATA",
    "language": "zh-CN",
    "description": "SHOW DATA 语句用于展示数据量、副本数量以及统计行数信息。该语句具有以下功能："
}
---

## 描述

`SHOW DATA` 语句用于展示数据量、副本数量以及统计行数信息。该语句具有以下功能：

- 可以展示当前数据库下所有表的数据量和副本数量
- 可以展示指定表的物化视图数据量、副本数量和统计行数
- 可以展示数据库的配额使用情况
- 支持按照数据量、副本数量等进行排序

## 语法

```sql
SHOW DATA [ FROM [<db_name>.]<table_name> ] [ ORDER BY <order_by_clause> ];
SHOW DATA PROPERTIES ("entire_warehouse" = "true" [ , "db_names" = "<db_list>" ]);
```

其中：

```sql
order_by_clause:
    <column_name> [ ASC | DESC ] [ , <column_name> [ ASC | DESC ] ... ]
```

## 可选参数

**1. `FROM [<db_name>.]<table_name>`**

> 指定要查看的表名。可以包含数据库名称。
>
> 未指定此参数时，`SHOW DATA;` 展示当前数据库下的表；未选择数据库时，展示所有数据库。

**2. `ORDER BY <order_by_clause>`**

> 指定结果集的排序方式。
>
> 可以对任意列进行升序（ASC）或降序（DESC）排序。
>
> 支持多列组合排序。

**3. `PROPERTIES`**

> 设置 `"entire_warehouse" = "true"` 可查看整个数仓的用量，不受当前数据库影响。可选的 `db_names` 按逗号分隔的数据库名称列表过滤结果，例如 `"db_names" = "db1,db2"`。

## 返回值

根据不同查询场景，返回以下结果集：

- 指定 `"entire_warehouse" = "true"` 时，结果包括数据库名称 `DBName`、数据量 `DataSize` 和回收站数据量 `RecycleSize`，数据量以字节为单位。当前开发版还返回 `ChangelogSize` 列，4.2 版本无此列。
- 未选择数据库且执行 `SHOW DATA;` 时：

| 列名 | 说明 |
|------|------|
| DbId | 数据库 ID |
| DbName | 数据库名称 |
| Size | 数据库总数据量 |
| RemoteSize | 远程存储数据量 |
| ChangelogSize | 变更日志数据量（当前开发版） |
| RecycleSize | 回收站数据量 |
| RecycleRemoteSize | 回收站远程存储数据量 |

- 指定 FROM 子句时（展示表级别信息）：

| 列名 | 说明 |
|------|------|
| TableName | 表名 |
| IndexName | 索引（物化视图）名称 |
| Size | 数据大小 |
| ReplicaCount | 副本数量 |
| RowCount | 统计行数（仅在查看具体表时显示）|

## 权限控制

根据查询范围，需要相应权限：

| 权限（Privilege） | 对象（Object） | 说明（Notes）                           |
| :---------------- | :------------- | :-------------------------------------- |
| SELECT            | 表（Table）    | 需要对查看的表有 SELECT 权限            |
| ADMIN_PRIV | 全局 | 未选择数据库时，执行 `SHOW DATA;` 查看所有数据库需要此权限。 |

## 注意事项

- 自 4.2.1 起，在存算分离模式下，以下两种结果都包含 `__remote_spill__` 行，并将其计入总量，即使用量为 `0` 也显示该行：
  - 未选择数据库时执行 `SHOW DATA;`：查看 `Size` 列，而不是 `RemoteSize` 列。
  - 执行 `SHOW DATA PROPERTIES ("entire_warehouse" = "true");` 且不指定 `db_names`：查看 `DataSize` 列。
- 该行汇总存活 BE 最近上报的[远端落盘](../../../../admin-manual/workload-management/spill-disk.md#remote-spill-monitoring)对象占用（字节），不是查询累计写入量。落盘文件不归属于某个数据库，因此指定 `db_names`、查看当前库的表或指定表时不显示该行。
- 数据量统计包含所有副本的总数据量
- 副本数量包含表的所有分区以及所有物化视图的副本数量
- 统计行数时，以多个副本中行数最大的那个副本为准
- 结果集中的 `Total` 行表示汇总数据
- 结果集中的 `Quota` 行表示当前数据库设置的配额
- 结果集中的 `Left` 行表示剩余配额
- 如果需要查看各个 Partition 的大小，请使用 `SHOW PARTITIONS` 命令

## 示例

- 在存算分离模式下查看整个数仓的用量（示例中远端落盘占用 1 MiB）：

    ```sql
    SHOW DATA PROPERTIES ("entire_warehouse" = "true");
    ```

    ```text
    DBName            DataSize  RecycleSize  ChangelogSize
    db1               2097152   0            0
    __remote_spill__  1048576   0            0
    total             3145728   0            0
    ```

- 在同一存算分离集群中，不选择数据库，以管理员身份查看所有数据库的用量：

    ```sql
    SHOW DATA;
    ```

    ```text
    DbId   DbName            Size     RemoteSize  ChangelogSize  RecycleSize  RecycleRemoteSize
    21009  db1               2097152  0           0              0            0
    NULL   __remote_spill__  1048576  0           0              0            0
    Total  NULL              3145728  0           0              0            0
    ```

- 展示当前数据库下所有表的数据量信息：

    ```sql
    USE db1;
    SHOW DATA;
    ```

    ```text
    +-----------+-------------+--------------+
    | TableName | Size        | ReplicaCount |
    +-----------+-------------+--------------+
    | tbl1      | 900.000 B   | 6            |
    | tbl2      | 500.000 B   | 3            |
    | Total     | 1.400 KB    | 9            |
    | Quota     | 1024.000 GB | 1073741824   |
    | Left      | 1021.921 GB | 1073741815   |
    +-----------+-------------+--------------+
    ```

- 展示指定表的详细数据量信息：

    ```sql
    SHOW DATA FROM example_db.test;
    ```

    ```text
    +-----------+-----------+-----------+--------------+----------+
    | TableName | IndexName | Size      | ReplicaCount | RowCount |
    +-----------+-----------+-----------+--------------+----------+
    | test      | r1        | 10.000MB  | 30           | 10000    |
    |           | r2        | 20.000MB  | 30           | 20000    |
    |           | test2     | 50.000MB  | 30           | 50000    |
    |           | Total     | 80.000    | 90           |          |
    +-----------+-----------+-----------+--------------+----------+
    ```

- 按照副本数量降序、数据量升序排序：

    ```sql
    SHOW DATA ORDER BY ReplicaCount DESC, Size ASC;
    ```

    ```text
    +-----------+-------------+--------------+
    | TableName | Size        | ReplicaCount |
    +-----------+-------------+--------------+
    | table_c   | 3.102 KB    | 40           |
    | table_d   | .000        | 20           |
    | table_b   | 324.000 B   | 20           |
    | table_a   | 1.266 KB    | 10           |
    | Total     | 4.684 KB    | 90           |
    | Quota     | 1024.000 GB | 1073741824   |
    | Left      | 1024.000 GB | 1073741734   |
    +-----------+-------------+--------------+
    ```
