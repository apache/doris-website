---
{
    "title": "SHOW DATA",
    "language": "en",
    "description": "The SHOW DATA statement is used to display information about data volume, replica count, and row statistics."
}
---

## Description

The `SHOW DATA` statement is used to display information about data volume, replica count, and row statistics. This statement has the following functionalities:

- It can display the data volume and replica count for all tables in the current database.
- It can show the data volume, replica count, and row statistics for a specified table's materialized views.
- It can display the quota usage of the database.
- It supports sorting by data volume, replica count, etc.

## Syntax

```sql
SHOW DATA [ FROM [<db_name>.]<table_name> ] [ ORDER BY <order_by_clause> ];
SHOW DATA PROPERTIES ("entire_warehouse" = "true" [ , "db_names" = "<db_list>" ]);
```

Where:

```sql
order_by_clause:
    <column_name> [ ASC | DESC ] [ , <column_name> [ ASC | DESC ] ... ]
```

## Optional Parameters

**1. `FROM [<db_name>.]<table_name>`**

> Specifies the name of the table to view. The database name can be included.
>
> Without this parameter, `SHOW DATA;` lists tables in the current database, or all databases if none is selected.

**2. `ORDER BY <order_by_clause>`**

> Specifies the sorting method for the result set.
>
> Any column can be sorted in ascending (ASC) or descending (DESC) order.
>
> Supports multi-column combination sorting.

**3. `PROPERTIES`**

> Set `"entire_warehouse" = "true"` to show warehouse usage regardless of the current database. Optionally filter by a comma-separated list of database names, for example `"db_names" = "db1,db2"`.

## Return Values

Depending on different query scenarios, the following result sets are returned:

- With `"entire_warehouse" = "true"`, the result includes `DBName` (database name), `DataSize` (data bytes), and `RecycleSize` (recycle bin bytes). The development version also returns `ChangelogSize`. Doris 4.2 does not.
- For `SHOW DATA;` with no database selected:

| Column Name      | Description                          |
|------------------|--------------------------------------|
| DbId             | Database ID                          |
| DbName           | Database name                        |
| Size             | Total data volume of the database    |
| RemoteSize       | Remote storage data volume           |
| ChangelogSize    | Changelog size (development version) |
| RecycleSize      | Recycle bin data volume              |
| RecycleRemoteSize| Recycle bin remote storage volume    |

- When the `FROM` clause is specified (displaying table-level information):

| Column Name      | Description                          |
|------------------|--------------------------------------|
| TableName        | Table name                           |
| IndexName        | Index (materialized view) name      |
| Size             | Data size                            |
| ReplicaCount     | Replica count                        |
| RowCount         | Row statistics (shown only when viewing a specific table) |

## Access Control Requirements

The required privilege depends on the scope of the query:

| Privilege       | Object      | Notes                                         |
| :-------------- | :---------- | :-------------------------------------------- |
| SELECT          | Table       | SELECT permission is required for viewing the table. |
| ADMIN_PRIV | Global | Required for `SHOW DATA;` with no database selected. |

## Usage Notes

- Since 4.2.1, in compute-storage decoupled mode, two listings include a `__remote_spill__` row and count it in the total, even when usage is zero:
  - For `SHOW DATA;` with no database selected, read `Size`, not `RemoteSize`.
  - For `SHOW DATA PROPERTIES ("entire_warehouse" = "true");` without `db_names`, read `DataSize`.
- The row sums the [remote spill](../../../../admin-manual/workload-management/spill-disk.md#remote-spill-monitoring) object bytes last reported by live BEs, not cumulative query writes. Spill files do not belong to a database. Filtering by `db_names`, listing tables in the current database, or specifying a table omits the row.
- The data volume statistics include the total data volume of all replicas.
- The replica count includes all partitions and replicas of all materialized views for the table.
- When counting rows, it considers the maximum row count among multiple replicas.
- The `Total` row in the result set indicates aggregated data.
- The `Quota` row in the result set indicates the current quota set for the database.
- The `Left` row in the result set indicates remaining quota.
- If you need to view the size of each partition, use the `SHOW PARTITIONS` command.

## Examples

- Show warehouse usage in compute-storage decoupled mode. In this example, remote spill occupies 1 MiB:

    ```sql
    SHOW DATA PROPERTIES ("entire_warehouse" = "true");
    ```

    ```text
    DBName            DataSize  RecycleSize  ChangelogSize
    db1               2097152   0            0
    __remote_spill__  1048576   0            0
    total             3145728   0            0
    ```

- As an administrator on the same cluster, list all databases with no database selected:

    ```sql
    SHOW DATA;
    ```

    ```text
    DbId   DbName            Size     RemoteSize  ChangelogSize  RecycleSize  RecycleRemoteSize
    21009  db1               2097152  0           0              0            0
    NULL   __remote_spill__  1048576  0           0              0            0
    Total  NULL              3145728  0           0              0            0
    ```

- Display data volume information for all tables in the current database:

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

- Display detailed data volume information for a specified table:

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
    |           | Total     | 80.000MB  | 90           |          |
    +-----------+-----------+-----------+--------------+----------+
    ```

- Sort by replica count in descending order and by data volume in ascending order:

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
