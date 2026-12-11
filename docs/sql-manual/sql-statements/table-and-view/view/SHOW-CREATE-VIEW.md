---
{
    "title": "SHOW CREATE VIEW",
    "language": "en",
    "description": "Display the CREATE VIEW statement used to create the specified view."
}
---

## Description

Display the CREATE VIEW statement used to create the specified view.

## Syntax

```sql
SHOW CREATE VIEW [[<catalog_name>.]<db_name>.]<name>
```

## Required Parameters

`<name>` is the view name. Use `<db_name>` or `<catalog_name>.<db_name>` to qualify it. An omitted catalog or database defaults to the current one.

## Result Description

- View: The name of the queried view.
- Create View: The persisted SQL statement in the database.
- character_set_client: The value of the character_set_client system variable in the session when the view was created.
- collation_connection: The value of the collation_connection system variable in the session when the view was created.

## Access Control Requirements

Users executing this SQL command must have at least the following privileges:

| Privilege        | Object | Notes |
| ---------------- | ------ | ----- |
| SHOW_VIEW_PRIV   | Table  |       |

For an external view, any of `SELECT_PRIV`, `LOAD_PRIV`, `ALTER_PRIV`, `CREATE_PRIV`, `DROP_PRIV`, or `SHOW_VIEW_PRIV` on the view is sufficient.

View information can also be queried via the INFORMATION_SCHEMA.VIEWS table.

## Usage Notes

- For external views, use `SHOW CREATE TABLE` when dialect mode is off.
- Starting in 5.0.0, Iceberg REST and HMS catalogs and supported Hive catalogs accept `SHOW CREATE VIEW` when `iceberg.view.dialect-mode` is `true`. For an Iceberg view, the returned statement contains the declared column names and the selected Doris SQL. If the view has no Doris SQL, the command returns an error. Use [SHOW VIEW DIALECTS](./SHOW-VIEW-DIALECTS.md) to inspect the stored SQL and the selection result. See [Inspect a view's SQL](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-show).

## Examples

```sql
CREATE VIEW vtest AS SELECT 1, 'test';
SHOW CREATE VIEW vtest;
```

Query result:

```sql
+-------+------------------------------------------+----------------------+----------------------+
| View  | Create View                              | character_set_client | collation_connection |
+-------+------------------------------------------+----------------------+----------------------+
| vtest | CREATE VIEW `vtest` AS SELECT 1, 'test'; | utf8mb4              | utf8mb4_0900_bin     |
+-------+------------------------------------------+----------------------+----------------------+
```
