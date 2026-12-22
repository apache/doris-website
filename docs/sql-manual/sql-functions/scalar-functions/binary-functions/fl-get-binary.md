---
{
    "title": "FL_GET_BINARY",
    "language": "en",
    "description": "Use FL_GET_BINARY in Doris 4.2.1 and later to extract inline bytes from a FILE value and distinguish empty data from NULL."
}
---

## Description

Extracts the inline bytes from a `FILE` value. Available since Doris 4.2.1.

## Syntax

```sql
FL_GET_BINARY(<file>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<file>` | An expression of type [FILE](../../../basic-element/sql-data-types/data-type-overview.md#file-type). A path string is not accepted. |

## Return Value

The return type is `VARBINARY`. A NULL input or a file descriptor without inline data returns NULL. The function does not fetch data from the URI. An empty inline value returns a binary value of length zero.

## Example

A NULL input returns NULL.

```sql
SELECT FL_GET_BINARY(NULL);
```

```text
NULL
```

The following examples use a [Paimon BLOB column](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) and require Doris 5.0.0 or later. The current development build does not yet support reading Paimon BLOBs. Spark and Doris need access to the same Paimon catalog.

In Spark SQL, select a Paimon database where you can create tables and write data. Set `blob-field` to store `image` as a Paimon BLOB.

```sql
CREATE TABLE blob_demo (id INT, image BINARY)
USING paimon TBLPROPERTIES (
    'file.format' = 'parquet',
    'row-tracking.enabled' = 'true',
    'data-evolution.enabled' = 'true',
    'blob-field' = 'image',
    'write-only' = 'true'
);

INSERT INTO blob_demo
SELECT 1, CAST(NULL AS BINARY)
UNION ALL SELECT 2, UNHEX('')
UNION ALL SELECT 3, UNHEX('004100FF');

SELECT COUNT(*) AS rows_loaded FROM blob_demo;
```

```text
rows_loaded
3
```

Run the remaining statements in Doris. Select the catalog and database that point to the same Paimon table. You need `SELECT_PRIV` on the table.

```sql
SELECT id, LENGTH(FL_GET_BINARY(image)) AS bytes
FROM blob_demo@options('blob-as-descriptor'='false')
ORDER BY id;
```

```text
id  bytes
1   NULL
2   0
3   4
```

Convert the bytes to hexadecimal to check the embedded zero byte.

```sql
SELECT HEX(CAST(FL_GET_BINARY(image) AS STRING))
FROM blob_demo@options('blob-as-descriptor'='false')
WHERE id = 3;
```

```text
004100FF
```

In [descriptor mode](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob), even a nonempty BLOB has no inline data.

```sql
SELECT FL_GET_BINARY(image)
FROM blob_demo@options('blob-as-descriptor'='true')
WHERE id = 3;
```

```text
NULL
```
