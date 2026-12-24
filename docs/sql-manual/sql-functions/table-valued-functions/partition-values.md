---
{
    "title": "PARTITION_VALUES",
    "language": "en",
    "description": "Table function that generates a temporary table of partition values, allowing you to view the list of partition values for a specific TABLE."
}
---

## Description

Table function that generates a temporary table of partition values, allowing you to view the list of partition values for a specific TABLE.

This function is used in the FROM clause and supports Hive tables. Since 5.0.0, it also supports Paimon tables, including Paimon tables accessed through a [Hive Catalog](../../../lakehouse/catalogs/hive-catalog.mdx#paimon-tables).

## Usage Notes

- Partition columns of the following types are supported: BOOLEAN, TINYINT, SMALLINT, INT, BIGINT, FLOAT, DOUBLE, CHAR, VARCHAR, STRING, DATE, and DATETIME. Since 5.0.0, if a query references a partition column of another type, such as DECIMAL, in its SELECT list or filter conditions, planning fails, and `EXPLAIN` fails as well. Query only partition columns of supported types to get results.
- For a Paimon table, the returned partitions come from the table snapshot that the query uses, so they match what a scan of the table sees in the same query. Partitions newly committed by other engines or other Catalogs can be queried only after the snapshot cache expires or after `REFRESH TABLE`. Paimon Catalogs that use a REST metastore are an exception: their partition list follows the result returned by the REST service and may not match the snapshot that the query uses.
- If the type or nullability of a partition column changes after the query is planned and before the partition values are read (for example, because the table is dropped and recreated), or if the Paimon snapshot selected during planning becomes invalid, the query fails with an error that asks you to retry. Run the query again so that it is planned against the new table schema. This check takes full effect only after all FE and BE nodes are upgraded to 5.0.0 or later.

Common errors:

| Error | Cause | Action |
| --- | --- | --- |
| `partition_values() does not support partition column '<catalog>.<database>.<table>.<column>' of type <type>` | The query references a partition column of an unsupported type | Query only partition columns of supported types |
| `Partition column '<column>' changed in <catalog>.<database>.<table>: expected <planned_type>, found <current_type>. Retry the query.` | The type or nullability of a partition column changed after planning. The types in the error include nullability, such as `int NULL` | Run the query again |
| `Paimon partition_values() snapshot changed; retry the query` | The Paimon snapshot selected during planning no longer identifies the same metadata, for example because the table was recreated or the snapshot expired and was cleaned up | Run the query again |

## Syntax

```sql
PARTITION_VALUES(
    "catalog"="<catalog>",
    "database"="<database>",
    "table"="<table>"
)
```

## Required Parameters
| Field               | Description                                       |
|------------------|------------------------------------------|
| `<catalog>`  | Specifies the catalog name of the cluster to query.                     |
| `<database>` | Specifies the database name of the cluster to query.                           |
| `<table>`    | Specifies the table name of the cluster to query.                             |

## Return Value

The table to be queried has several partition fields, and the table will have several columns accordingly.

## Example

### Query Partition Values of a Hive Table

The table creation statement for `text_partitioned_columns` in the hive3 CATALOG under multi_catalog is as follows:

```sql
CREATE TABLE `text_partitioned_columns`(
  `t_timestamp` timestamp)
PARTITIONED BY (
 `t_int` int,
 `t_float` float,
 `t_string` string)
```

Data is as follows:

```text
mysql> select * from text_partitioned_columns;
+----------------------------+-------+---------+----------+
| t_timestamp                | t_int | t_float | t_string |
+----------------------------+-------+---------+----------+
| 2023-01-01 00:00:00.000000 |  NULL |     0.1 | test1    |
| 2023-01-02 00:00:00.000000 |  NULL |     0.2 | test2    |
| 2023-01-03 00:00:00.000000 |   100 |     0.3 | test3    |
+----------------------------+-------+---------+----------+
```

View the list of partition values for `text_partitioned_columns` in the hive3 CATALOG under multi_catalog:

```sql
select * from partition_values("catalog"="hive3", "database" = "multi_catalog","table" = "text_partitioned_columns");
```
```text
+-------+---------+----------+
| t_int | t_float | t_string |
+-------+---------+----------+
|   100 |     0.3 | test3    |
|  NULL |     0.2 | test2    |
|  NULL |     0.1 | test1    |
+-------+---------+----------+
```

### Query Partition Values of a Paimon Table

The following Paimon table is created through the Hive Catalog `hive_ctl`. Its partition column `amount` is of type DECIMAL, which is not a supported type:

```sql
CREATE TABLE hive_ctl.hive_db.amounts (
    id INT,
    region STRING,
    amount DECIMAL(10, 2)
) ENGINE=paimon
PARTITION BY (region, amount) ()
PROPERTIES ('file.format' = 'parquet');

INSERT INTO hive_ctl.hive_db.amounts VALUES (1, 'east', 1.25), (2, 'west', 2.50);
```

Querying only the `region` column returns results normally:

```sql
select region from partition_values("catalog" = "hive_ctl", "database" = "hive_db", "table" = "amounts") order by region;
```

```text
+--------+
| region |
+--------+
| east   |
| west   |
+--------+
```

Querying all columns references the `amount` column, so planning fails:

```sql
select * from partition_values("catalog" = "hive_ctl", "database" = "hive_db", "table" = "amounts");
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = partition_values() does not support partition column 'hive_ctl.hive_db.amounts.amount' of type decimalv3(10,2)
```
