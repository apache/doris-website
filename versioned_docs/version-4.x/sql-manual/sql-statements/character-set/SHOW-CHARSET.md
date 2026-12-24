---
{
    "title": "SHOW CHARSET",
    "language": "en",
    "description": "View the character set and collation with SHOW CHARSET or SHOW CHARACTER SET and filter the result with LIKE or WHERE."
}
---

## Description

`SHOW CHARSET` and `SHOW CHARACTER SET` are equivalent. They display the server character set, its description, the collation for the current session, and the maximum bytes per character. Without a filter, the statement returns one row.

## Syntax

```sql
SHOW { CHARSET | CHARACTER SET } [ LIKE '<pattern>' | WHERE <condition> ];
```

## Optional Parameters

Starting with 4.1.6 / 4.2.0, you can use one of the following filters. If no row matches, Doris returns an empty result.

- `LIKE` matches only the character set name and ignores case. `%` matches any number of characters and `_` matches one character.
- `WHERE` can reference any column listed below. Enclose `Default collation` in backticks because its name contains a space.

## Return Value

| Column | Description |
| --- | --- |
| Charset | Character set name |
| Description | Character set description |
| Default collation | The current session's `collation_connection` value |
| Maxlen | Maximum bytes per character |

## Examples

```sql
SHOW CHARSET;
```

```text
+---------+---------------+-------------------+--------+
| Charset | Description   | Default collation | Maxlen |
+---------+---------------+-------------------+--------+
| utf8mb4 | UTF-8 Unicode | utf8mb4_0900_bin  | 4      |
+---------+---------------+-------------------+--------+
```

Filter by character set name. In the session shown above, this statement still returns the `utf8mb4` row.

```sql
SHOW CHARACTER SET LIKE 'UTF8%';
```

Filter by collation and maximum bytes per character. This query returns one row in the same session. Changing the length condition to `Maxlen > 4` returns an empty result.

```sql
SHOW CHARSET WHERE `Default collation` = 'utf8mb4_0900_bin' AND Maxlen = 4;
```
