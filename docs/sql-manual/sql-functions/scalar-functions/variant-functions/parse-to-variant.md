---
{
    "title": "PARSE_TO_VARIANT",
    "language": "en",
    "description": "Parses one complete JSON value from text or a JSON/JSONB expression into a typed VARIANT value."
}
---

## Description

`PARSE_TO_VARIANT` parses one complete JSON value into `VARIANT`. It accepts JSON objects, arrays, strings, numbers, booleans, and the JSON literal `null`. This function is available in Doris 4.1.4 and later. This page describes its behavior in Doris 5.0.0 and later; the parse errors under [Return Value](#return-value) apply since Doris 4.2.0.

## Syntax

```sql
PARSE_TO_VARIANT(<json_value>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<json_value>` | A `CHAR`, `VARCHAR`, or `STRING` expression containing one complete JSON value, or a `JSON`/`JSONB` expression. JSON/JSONB input is converted to JSON text and then parsed as VARIANT. |

## Return Value

Returns a `VARIANT` value.

- SQL `NULL` input returns SQL `NULL`.
- The JSON literal `null` returns a VARIANT `null`, which is different from SQL `NULL`.
- The query fails on malformed JSON, including an empty SQL string `''`, or when a number exceeds the parser's supported range.
- The query also fails on duplicate object keys, keys longer than `variant_max_json_key_length` bytes (BE configuration, default 255), nesting deeper than 128 levels, or invalid UTF-8.
- Use `PARSE_TO_VARIANT('{}')` for an empty object and `PARSE_TO_VARIANT('""')` for an empty string value.

:::info Version
These parse errors apply since Doris 4.2.0. In 4.2.x, they apply in full only when the FE configuration `enable_variant_v2` is `true`. Before 4.2.0, text that is not valid JSON, including JSON with an out-of-range number, is returned as a VARIANT string; it makes the query fail only when the BE configuration `variant_throw_exeception_on_invalid_json` (removed in 4.2.0) is `true`. An empty string returns an empty object `{}`.
:::

## Example

Parse JSON text:

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"id": 42, "tags": ["doris", "sql"]}')
           AS STRING
       ) AS value;
```

```text
+----------------------------------+
| value                            |
+----------------------------------+
| {"id":42,"tags":["doris","sql"]} |
+----------------------------------+
```

Parse a JSON/JSONB expression:

```sql
SELECT CAST(
           PARSE_TO_VARIANT(CAST('{"id": 42}' AS JSON))
           AS STRING
       ) AS value;
```

```text
+-----------+
| value     |
+-----------+
| {"id":42} |
+-----------+
```

Extract a value and CAST it to a concrete SQL type:

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"user": {"id": 42}}')['user']['id']
           AS BIGINT
       ) AS user_id;
```

```text
+---------+
| user_id |
+---------+
|      42 |
+---------+
```

SQL `NULL` remains SQL `NULL`:

```sql
SELECT PARSE_TO_VARIANT(NULL) IS NULL AS is_sql_null;
```

```text
+-------------+
| is_sql_null |
+-------------+
|           1 |
+-------------+
```

Parse an empty JSON object and a JSON string with no characters.

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{}')) AS object_type,
       LENGTH(CAST(PARSE_TO_VARIANT('""') AS STRING)) AS string_length;
```

```text
+-------------+---------------+
| object_type | string_length |
+-------------+---------------+
| object      |             0 |
+-------------+---------------+
```

Duplicate keys return an error:

```sql
SELECT PARSE_TO_VARIANT('{"id": 1, "id": 2}');
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = [INVALID_ARGUMENT]Parse json document failed at row 0, error: [INVALID_ARGUMENT]Duplicate Variant object key
```

## Usage Notes

- Use [TRY_PARSE_TO_VARIANT](./try-parse-to-variant.md) when a parse error should return SQL `NULL` instead of failing the query.
- `PARSE_TO_VARIANT` explicitly parses JSON. By contrast, `CAST(string AS VARIANT)` and `INSERT` of a string into a VARIANT column keep the input as a VARIANT string and do not parse JSON. To write JSON text with `INSERT`, wrap it in `PARSE_TO_VARIANT`. See [Write data](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#write-data) and [CAST to VARIANT](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#cast-to-variant).
