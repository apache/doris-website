---
{
    "title": "TRY_PARSE_TO_VARIANT",
    "language": "en",
    "description": "TRY_PARSE_TO_VARIANT parses one complete JSON value into VARIANT and returns SQL NULL on a parse error, such as empty input, malformed JSON, or duplicate object keys."
}
---

## Description

`TRY_PARSE_TO_VARIANT` tries to parse one complete JSON value into `VARIANT`. The `TRY_` prefix means that a parse error returns SQL `NULL` instead of failing the query. This function is available in Doris 4.1.4 and later. This page describes its behavior in Doris 5.0.0 and later; the parse errors under [Return Value](#return-value) apply since Doris 4.2.0.

## Syntax

```sql
TRY_PARSE_TO_VARIANT(<json_value>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<json_value>` | A `CHAR`, `VARCHAR`, or `STRING` expression containing one complete JSON value, or a `JSON`/`JSONB` expression. JSON/JSONB input is converted to JSON text and then parsed as VARIANT. |

## Return Value

Returns a nullable `VARIANT` value.

- Valid input returns the parsed VARIANT value.
- Malformed JSON, including an empty SQL string `''`, and numbers outside the parser's supported range return SQL `NULL`.
- Duplicate object keys, keys longer than `variant_max_json_key_length` bytes (BE configuration, default 255), nesting deeper than 128 levels, and invalid UTF-8 also return SQL `NULL`.
- `TRY_PARSE_TO_VARIANT('{}')` returns an empty object. `TRY_PARSE_TO_VARIANT('""')` returns an empty string value.
- SQL `NULL` input returns SQL `NULL`.
- The JSON literal `null` returns a VARIANT `null`, not SQL `NULL`.

:::info Version
These parse errors apply since Doris 4.2.0. In 4.2.x, they apply in full only when the FE configuration `enable_variant_v2` is `true`. Before 4.2.0, text that is not valid JSON, including JSON with an out-of-range number, is returned as a VARIANT string; it becomes SQL `NULL` only when the BE configuration `variant_throw_exeception_on_invalid_json` (removed in 4.2.0) is `true`. An empty string returns an empty object `{}`.
:::

## Example

Keep valid values and turn parse errors into SQL `NULL`:

```sql
SELECT CAST(
           TRY_PARSE_TO_VARIANT('{"id": 1}')
           AS STRING
       ) AS valid_value,
       TRY_PARSE_TO_VARIANT('{"id": 1, "id": 2}') IS NULL AS duplicate_is_null,
       TRY_PARSE_TO_VARIANT(NULL) IS NULL AS input_is_null;
```

```text
+-------------+-------------------+---------------+
| valid_value | duplicate_is_null | input_is_null |
+-------------+-------------------+---------------+
| {"id":1}    |                 1 |             1 |
+-------------+-------------------+---------------+
```

Parse JSON/JSONB input:

```sql
SELECT CAST(
           TRY_PARSE_TO_VARIANT(CAST('[10, 20, 30]' AS JSON))
           AS STRING
       ) AS value;
```

```text
+------------+
| value      |
+------------+
| [10,20,30] |
+------------+
```

Compare a valid JSON `null` with two inputs that fail to parse.

```sql
SELECT TRY_PARSE_TO_VARIANT('null') IS NULL AS json_null_is_sql_null,
       TRY_PARSE_TO_VARIANT('') IS NULL AS empty_input_is_null,
       TRY_PARSE_TO_VARIANT('{"id":') IS NULL AS malformed_is_null;
```

```text
+-----------------------+---------------------+-------------------+
| json_null_is_sql_null | empty_input_is_null | malformed_is_null |
+-----------------------+---------------------+-------------------+
|                     0 |                   1 |                 1 |
+-----------------------+---------------------+-------------------+
```

## Usage Notes

- Use [PARSE_TO_VARIANT](./parse-to-variant.md) when a parse error should fail the query and expose the data-quality problem.
- This function converts only parse errors to SQL `NULL`; it does not change the meaning of a valid JSON `null` value.
- Load jobs such as Stream Load parse JSON text with the same rules as this function. See [Parse errors](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#parse-errors).
