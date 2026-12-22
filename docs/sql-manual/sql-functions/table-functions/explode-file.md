---
{
    "title": "EXPLODE_FILE / EXPLODE_FILE_OUTER",
    "language": "en",
    "description": "Use EXPLODE_FILE and EXPLODE_FILE_OUTER in Doris 4.2.1 and later to expand FILE fields and handle NULL inputs."
}
---

## Description

Since Doris 4.2.1, use `EXPLODE_FILE` or `EXPLODE_FILE_OUTER` with [LATERAL VIEW](../../../query-data/lateral-view.md) to expand a `FILE` value into six columns. Use `EXPLODE_FILE_OUTER` to keep rows with NULL inputs.

## Syntax

```sql
EXPLODE_FILE(<file>)
EXPLODE_FILE_OUTER(<file>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<file>` | An expression of type [FILE](../../basic-element/sql-data-types/data-type-overview.md#file-type). |

## Return Value

A non-NULL input produces one row. The six columns are `uri` (STRING), `offset` (BIGINT), `size` (BIGINT), `content_type` (STRING), `checksum` (STRING), and `inline` (VARBINARY). Provide six aliases in the same order. For a NULL input, `EXPLODE_FILE` returns no rows and `EXPLODE_FILE_OUTER` returns one row with NULL in all six columns.

## Example

The following examples use a [Paimon BLOB column](../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) and require Doris 5.0.0 or later. The current development build does not yet support reading Paimon BLOBs. Spark and Doris need access to the same Paimon catalog.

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

The sample table uses inline mode by default. An empty payload still produces a row.

```sql
SELECT id, LENGTH(payload) AS bytes
FROM blob_demo
LATERAL VIEW EXPLODE_FILE(image) f AS file_uri, pos_bytes, size_bytes, mime_type, digest_value, payload
ORDER BY id;
```

```text
id  bytes
2   0
3   4
```

Use `EXPLODE_FILE_OUTER` to keep the first row as well.

```sql
SELECT id, LENGTH(payload) AS bytes
FROM blob_demo
LATERAL VIEW EXPLODE_FILE_OUTER(image) f AS file_uri, pos_bytes, size_bytes, mime_type, digest_value, payload
ORDER BY id;
```

```text
id  bytes
1   NULL
2   0
3   4
```
