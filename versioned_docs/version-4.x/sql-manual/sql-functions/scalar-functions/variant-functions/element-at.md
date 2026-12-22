---
{
    "title": "ELEMENT_AT",
    "language": "en",
    "description": "Read an ARRAY, MAP, STRUCT, VARIANT, or FILE value by index, key, or field name."
}
---

## Description {#function}

Extracts a value by index, key, or field name. Returns NULL for a NULL container.

## Syntax

```sql
ELEMENT_AT(<container>, <key_or_index>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<container>` | An ARRAY, MAP, STRUCT, VARIANT, or FILE expression. |
| `<key_or_index>` | An integer index for ARRAY, a key of the corresponding type for MAP, or a constant position or field name for STRUCT. For VARIANT, use a field name or an array index. For FILE, use a constant field name. |

## Return Value

- For ARRAY or MAP, returns the element or value. An out-of-range index or missing key returns NULL. A MAP can have a NULL key, in which case a lookup by NULL returns its associated value.
- For STRUCT, returns the value in the field's original type. Positions start at 1. Field names are case-insensitive. An invalid position or field name causes an error.
- For VARIANT, returns the selected VARIANT value. A missing path returns NULL.
- For [FILE](../../../basic-element/sql-data-types/data-type-overview.md#file-type), supported since Doris 4.2.1, `uri`, `content_type`, and `checksum` return VARCHAR. `offset` and `size` return BIGINT. A missing field value returns NULL. An unknown field name or `inline` causes an error. To read inline bytes, use [FL_GET_BINARY](../binary-functions/fl-get-binary.md).

## Notes

For ARRAY, `ELEMENT_AT(arr, i)` is equivalent to `arr[i]`. Indexes start at 1. Negative indexes count from the end, with `-1` selecting the last element and `-2` the next to last.

## Example {#examples}

ARRAY access with a positive index, a negative index, and an index outside the array.

```sql
SELECT ELEMENT_AT(arr, 2), arr[-1], ELEMENT_AT(arr, 0)
FROM (SELECT [1, 2, 3] AS arr) AS t;
```

```text
2  3  NULL
```

Look up an existing key and a missing key in a MAP.

```sql
SELECT ELEMENT_AT(MAP('a', 1, 'b', 2), 'a'), ELEMENT_AT(MAP('a', 1), 'c');
```

```text
1  NULL
```

Read STRUCT fields by position and name, as with `STRUCT_ELEMENT`.

```sql
SELECT ELEMENT_AT(NAMED_STRUCT('name', 'Jack', 'id', 1728923), 1),
       ELEMENT_AT(NAMED_STRUCT('name', 'Jack', 'id', 1728923), 'id');
```

```text
Jack  1728923
```

Read a VARIANT field by name.

```sql
SELECT ELEMENT_AT(CAST('{"a": 1, "b": 2}' AS VARIANT), 'a');
```

```text
1
```

Since 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, an untyped NULL container also returns NULL.

```sql
SELECT ELEMENT_AT(NULL, 1), ELEMENT_AT(NULL, 'k');
```

```text
NULL  NULL
```

The following example requires Doris 5.0.0 or later. Read descriptors from the `blob_demo` table in the [Paimon BLOB example](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) to get each value’s length in bytes.

```sql
SELECT id, ELEMENT_AT(image, 'size') AS bytes
FROM blob_demo@options('blob-as-descriptor'='true')
ORDER BY id;
```

```text
id  bytes
1   NULL
2   0
3   4
```
