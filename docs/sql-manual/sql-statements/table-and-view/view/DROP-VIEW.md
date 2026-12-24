---
{
    "title": "DROP VIEW",
    "language": "en",
    "description": "Delete a view in the current or specified database."
}
---

## Description

Delete a view in the current or specified database.

Verify the object type before dropping an object in an external catalog. Doris 4.1.6 and 4.2.0 reject `DROP VIEW` on a table, even with `IF EXISTS`. In the current development version, plugin-based external catalogs may dispatch the operation based on the actual object type. Neither the statement type nor `IF EXISTS` reliably protects a table from accidental deletion. Use `DROP TABLE` to drop a table.

## Syntax

```sql
DROP VIEW [ IF EXISTS ] <name>
```
## Required Parameters

The name of the view to be deleted.

## Optional Parameters

**[ IF EXISTS ]**

If this parameter is specified, no error will be thrown when the view does not exist, and the deletion operation will be skipped directly.

## Access Control Requirements

The user executing this SQL command must have at least the following privileges:

| Privilege | Object | Notes |
| :-------- | :----- | :---- |
| DROP_PRIV | Table  |       |

## Usage Notes

Deleted views cannot be restored and must be recreated.

## Examples

```sql
CREATE VIEW vtest AS SELECT 1, 'test';
DROP VIEW IF EXISTS vtest;
```