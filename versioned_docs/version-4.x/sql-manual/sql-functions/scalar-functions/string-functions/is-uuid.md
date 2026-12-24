---
{
    "title": "IS_UUID",
    "language": "en",
    "description": "Check whether a string has a valid UUID text format and see how validation differs from the native UUID type."
}
---

## Description

`IS_UUID` checks whether a string matches one of the following three formats. Hexadecimal digits are case-insensitive. A `NULL` input returns `NULL`.

```text
aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
aaaaaaaabbbbccccddddeeeeeeeeeeee
{aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee}
```

The native [UUID type](../../../basic-element/sql-data-types/uuid.md), available since 4.2.0, rejects braces. To check whether a non-null string can be written to a UUID column, use [TO_UUID_OR_NULL](../uuid-functions/to-uuid-or-null.md) and check for `NULL`.

## Syntax

```sql
IS_UUID(<str>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<str>` | The string to validate against the formats above. |

## Return Value

Returns `BOOLEAN`. Valid text returns `TRUE` (displayed as `1`), invalid text returns `FALSE` (displayed as `0`), and `NULL` input returns `NULL`.

## Examples

```sql
select is_uuid("88a06b4a-732c-48bd-9984-fecb81285cc1");
```

```text
+-------------------------------------------------+
| is_uuid("88a06b4a-732c-48bd-9984-fecb81285cc1") |
+-------------------------------------------------+
|                                               1 |
+-------------------------------------------------+
```

```sql
SELECT IS_UUID('{88a06b4a-732c-48bd-9984-fecb81285cc1}') AS valid;
```

```text
+-------+
| valid |
+-------+
|     1 |
+-------+
```

```sql
select is_uuid("88a06b4a732c48bd9984fecb81285cc1");
```

```text
+---------------------------------------------+
| is_uuid("88a06b4a732c48bd9984fecb81285cc1") |
+---------------------------------------------+
|                                           1 |
+---------------------------------------------+
```

```sql
select is_uuid("{88a06b4a732c48bd9984fecb81285cc1}");
```

```text
+-----------------------------------------------+
| is_uuid("{88a06b4a732c48bd9984fecb81285cc1}") |
+-----------------------------------------------+
|                                             0 |
+-----------------------------------------------+
```

```sql
select is_uuid(NULL);
```

```text
+---------------+
| is_uuid(NULL) |
+---------------+
|          NULL |
+---------------+
```
