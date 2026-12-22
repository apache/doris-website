---
{
    "title": "SHOW VIEW DIALECTS",
    "language": "en",
    "description": "Lists the SQL stored in a view of an Iceberg or Hive catalog and marks the SQL that Doris runs when the view is queried."
}
---

## Description

Shows the stored representations of an external view and identifies the SQL that Doris selects. In [Iceberg view dialect mode](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode), use this statement to check whether the current version of an Iceberg view contains executable Doris SQL. If selection fails, the result gives the reason.

This statement is supported since version 5.0.0.

## Syntax

```sql
SHOW VIEW DIALECTS FROM [[<catalog_name>.]<db_name>.]<view_name>
```

## Required Parameters

**1. `<view_name>`**
> The name of the view.

## Optional Parameters

**1. `<catalog_name>`**
> The catalog of the view. Defaults to the current catalog.

**2. `<db_name>`**
> The database of the view. Defaults to the current database. To specify a catalog, also specify a database.

## Return Value

| Column | Description |
|---|---|
| `View` | The name of the view. |
| `Kind` | How Doris reads the view, which decides the rows returned. See the next table. |
| `Version` | The current version of the view. It has a value only when `Kind` is `ICEBERG_VIEW`, and is empty otherwise. |
| `Dialect` | The dialect of the SQL. For `ICEBERG_VIEW`, Doris preserves the stored spelling. A representation without a dialect displays its type in angle brackets, such as `<type>`. |
| `Selected` | The row with `true` is the SQL that Doris runs when the view is queried. |
| `Sql` | The SQL text. |
| `Diagnostic` | Why Doris cannot pick a SQL to run, the same on every row. Empty when Doris can pick one. |

Values of `Kind`:

| `Kind` | When | Rows returned |
|---|---|---|
| `LEGACY` | The catalog does not have the dialect mode enabled. | One row: the SQL that Doris runs by the default rule. The other SQL of the view is not shown. For views in a Hive catalog and traditional Hive views in an Iceberg catalog, `Dialect` is `hive` and `Sql` is the SQL stored in the Hive Metastore. For the default rule, see [SQL selection](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-sql-selection). |
| `ICEBERG_VIEW` | The catalog has the dialect mode enabled, and the view is an Iceberg view. | One row for each stored representation in the current version, in stored order. When there are no representations, Doris returns one diagnostic row with empty `Dialect` and `Sql` values. |
| `HIVE_VIEW` | The catalog has the dialect mode enabled, and the view is a traditional Hive view. | One row: the HiveQL of the view, with `Dialect` set to `hive`. |

## Access Control Requirements

The user executing this SQL command must have at least the following privileges:

| Privilege | Object | Notes |
| :-------- | :----- | :---- |
| Any of SELECT_PRIV, LOAD_PRIV, ALTER_PRIV, CREATE_PRIV, DROP_PRIV, and SHOW_VIEW_PRIV | View | No privilege on the tables that the view reads is needed |

## Usage Notes

- Use this command on external views, such as Iceberg and Hive views. For an internal view or a table, the command returns `SHOW VIEW DIALECTS requires an external view` after the privilege check. An asynchronous materialized view returns an error directing you to `SHOW CREATE MATERIALIZED VIEW`.
- Without the dialect mode, only one row is returned, and the other SQL stored in the view is not shown. To see every SQL of an Iceberg view, for example to check whether the view has a Doris SQL, run the statement in a catalog with the dialect mode enabled. To keep the behavior of an existing catalog, create another catalog on the same metadata service with the dialect mode enabled, as in the [example](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-example).
- Doris selects a representation without analyzing its SQL. `Selected = true` identifies that representation. A query can still fail during SQL analysis or execution, for example because of a missing catalog mapping or insufficient privileges on a referenced table.
- `Diagnostic` can have a value only when `Kind` is `ICEBERG_VIEW`. It is the same as the error of a query on the view:

| `Diagnostic` | Cause |
|---|---|
| `View <view_name>: no executable SQL representation. Stored dialects: [<dialects>], enabled converters: []` | The view has no Doris SQL. `Stored dialects` lists the dialects stored in the view, in lowercase. `enabled converters` is reserved and is always empty for now. |
| `View <view_name>: duplicate SQL dialect <dialect>` | Several SQL of the view have the same dialect, compared case-insensitively, such as `doris` and `DORIS`. |
| `View <view_name>: invalid SQL representation with an empty dialect or SQL` | A SQL of the view has an empty dialect or an empty SQL text. |

Starting in 5.0.0, you can add missing Doris SQL with [ALTER VIEW ... ADD DIALECT](./ALTER-VIEW.md) in an Iceberg HMS catalog with dialect mode enabled. To replace existing Doris SQL, use `MODIFY DIALECT`.

## Examples

The examples use the catalogs and views of the [example](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-example) in the Iceberg catalog documentation: `iceberg_ctl` uses the default settings, and `iceberg_view_ctl` has the dialect mode enabled. Both connect to the same Iceberg REST catalog. The view `v_demo` stores a `spark` SQL and a `doris` SQL, and its current version records Spark as the writing engine. The view `v_spark_only` stores only a `spark` SQL.

With dialect mode enabled, the command shows every stored representation. `Selected` is `true` on the `doris` row, which is the SQL that Doris runs:

```sql
SHOW VIEW DIALECTS FROM iceberg_view_ctl.demo_db.v_demo;
```

```text
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
| View   | Kind         | Version | Dialect | Selected | Sql                                   | Diagnostic |
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
| v_demo | ICEBERG_VIEW | 2       | spark   | false    | SELECT CAST(7 AS INT) AS spark_value  |            |
| v_demo | ICEBERG_VIEW | 2       | doris   | true     | SELECT CAST(42 AS INT) AS doris_value |            |
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
```

When the view has no Doris SQL, `Selected` is `false` on every row, and `Diagnostic` gives the reason. A query on the view fails with the same error:

```sql
SHOW VIEW DIALECTS FROM iceberg_view_ctl.demo_db.v_spark_only\G
```

```text
*************************** 1. row ***************************
      View: v_spark_only
      Kind: ICEBERG_VIEW
   Version: 1
   Dialect: spark
  Selected: false
       Sql: SELECT CAST(7 AS INT) AS spark_value
Diagnostic: View v_spark_only: no executable SQL representation. Stored dialects: [spark], enabled converters: []
```

In a catalog without the dialect mode, only the SQL that Doris runs by the default rule is returned. The current version of `v_demo` was written by Spark, so the Spark SQL is returned, and the Doris SQL is not shown:

```sql
SHOW VIEW DIALECTS FROM iceberg_ctl.demo_db.v_demo;
```

```text
+--------+--------+---------+---------+----------+--------------------------------------+------------+
| View   | Kind   | Version | Dialect | Selected | Sql                                  | Diagnostic |
+--------+--------+---------+---------+----------+--------------------------------------+------------+
| v_demo | LEGACY |         | spark   | true     | SELECT CAST(7 AS INT) AS spark_value |            |
+--------+--------+---------+---------+----------+--------------------------------------+------------+
```
