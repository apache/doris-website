---
{
    "title": "ALTER VIEW",
    "language": "en",
    "description": "Change the definition of an internal Doris view, or add or replace Doris SQL in an existing Iceberg view backed by the Hive Metastore."
}
---

## Description

Use `ALTER VIEW ... AS` to change the definition of an internal Doris view.

Starting in 5.0.0, you can use `ADD DIALECT` or `MODIFY DIALECT` to add or replace the Doris SQL in an existing Iceberg view. These clauses require an Iceberg HMS catalog with dialect mode enabled. They preserve the SQL for other dialects, the declared columns, and the view properties.

## Syntax

To change the definition of an internal Doris view, use the following syntax.

```sql
ALTER VIEW [<db_name>.]<view_name>
 [(<column_definition>)]
AS <query_stmt>
```

Use the following syntax for `<column_definition>`.

```sql
column_definition:
    <column_name> [COMMENT '<comment>'] [,...]
```

To add or replace Doris SQL in an Iceberg view, use one of the following statements.

```sql
ALTER VIEW [[<catalog_name>.]<db_name>.]<view_name> ADD DIALECT AS <query_stmt>
ALTER VIEW [[<catalog_name>.]<db_name>.]<view_name> MODIFY DIALECT AS <query_stmt>
```

First, run [SHOW VIEW DIALECTS](./SHOW-VIEW-DIALECTS.md) to check which SQL statements the current view version stores. Dialect names are case-insensitive. Both clauses operate on the `doris` dialect, so write `AS` and the query immediately after `DIALECT`.

| Current view version | Clause | Effect |
| --- | --- | --- |
| Has no Doris SQL | `ADD DIALECT` | Appends a `doris` query after the existing SQL statements. Fails if the view already has Doris SQL. |
| Has Doris SQL | `MODIFY DIALECT` | Replaces the Doris query in place, preserving the original capitalization of the dialect name. Identical SQL text causes no write. Fails if the view has no Doris SQL. |

## Required Parameters

**1. `<view_name>`**
> The name of the view to modify.

**2. `<query_stmt>`**
> The SELECT query that defines the view. When adding or replacing Doris SQL in an Iceberg view, the query output must match the view's declared columns. See [Usage Notes](#usage-notes).

## Optional Parameters

**1. `<db_name>`**
> The database that contains the view. Defaults to the current database.

**2. `<column_definition>`**
> Applies only to internal Doris views. `<column_name>` specifies the column name and `<comment>` specifies its comment.

**3. `<catalog_name>`**
> The catalog that contains the Iceberg view. Defaults to the current catalog. If you specify a catalog, also specify a database.

## Access Control Requirements

| Privilege | Object | Notes |
| --- | --- | --- |
| ALTER_PRIV | Target view | Required to modify the view. |
| SELECT_PRIV | Tables, views, and materialized views that the query reads | Required on the columns the query reads, including those read by subqueries. |

You can run `ADD DIALECT` and `MODIFY DIALECT` without `SELECT_PRIV` on the target view itself. You need that privilege to query the view and verify the results.

## Usage Notes

The following rules apply only to `ADD DIALECT` and `MODIFY DIALECT`.

- Use an Iceberg catalog backed by the Hive Metastore (HMS) with dialect mode enabled (`type = iceberg`, `iceberg.catalog.type = hms`, and `iceberg.view.dialect-mode = true`). The catalog's Hive configuration must enable Iceberg's metastore lock (`iceberg.engine.hive.lock-enabled`, default `true`). For setup and examples, see [Add or replace Doris SQL in an Iceberg view](../../../../lakehouse/catalogs/iceberg-catalog.mdx#add-doris-sql-to-view).
- Iceberg REST catalogs and Hive catalogs do not support these clauses. The target must be an existing Iceberg view. Tables, traditional Hive views, and views that require definer rights (`security = definer`) are unsupported.
- Doris parses the query in the default SQL mode and resolves table names using the view's saved namespace and [catalog mappings](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-name-resolution). The query cannot use `INTO OUTFILE` or reference the target view directly or indirectly.
- The query must return the declared number of columns in the declared order. Column names must match case-insensitively. Each result type must match the declared type or [widen to it](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-columns). For example, `INT` can widen to `BIGINT`. Converting `BIGINT` to `INT` requires an explicit `CAST`. Doris does not check the nullability of top-level columns when writing the SQL.
- Doris records `doris` as the writing engine. Other Iceberg catalogs also select the Doris SQL when reading this version, even with dialect mode disabled.

## Example

### Modify an internal Doris view

```sql
ALTER VIEW example_db.example_view
(
  c1 COMMENT "column 1",
  c2 COMMENT "column 2",
  c3 COMMENT "column 3"
)
AS SELECT k1, k2, SUM(v1) FROM example_table
GROUP BY k1, k2;
```

### Add and replace Doris SQL in an Iceberg view

Assume `iceberg_hms` is an Iceberg HMS catalog with dialect mode enabled. The view `demo_db.v_demo` stores only Spark SQL and declares one column, `declared_col INT`. The different constants in this example show which query Doris runs.

```sql
ALTER VIEW iceberg_hms.demo_db.v_demo
ADD DIALECT AS SELECT CAST(42 AS INT) AS declared_col;

SELECT * FROM iceberg_hms.demo_db.v_demo;
```

```text
+--------------+
| declared_col |
+--------------+
|           42 |
+--------------+
```

The view now has Doris SQL. Use `MODIFY DIALECT` to replace it, then query the view again.

```sql
ALTER VIEW iceberg_hms.demo_db.v_demo
MODIFY DIALECT AS SELECT CAST(43 AS INT) AS declared_col;

SELECT * FROM iceberg_hms.demo_db.v_demo;
```

```text
+--------------+
| declared_col |
+--------------+
|           43 |
+--------------+
```

If you use `AS other_col` in the query, Doris prompts you to use `AS declared_col`. Run `DESC iceberg_hms.demo_db.v_demo` to check the view's declared columns.
