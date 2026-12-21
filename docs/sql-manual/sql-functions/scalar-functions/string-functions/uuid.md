---
{
    "title": "UUID",
    "language": "en",
    "description": "Generate a random UUID as a 36-character string and compare UUID() with the native UUID generators."
}
---

## Description

The UUID function generates a random Universally Unique Identifier (UUID). The generated UUID conforms to RFC 4122 standard, with a format of 8-4-4-4-12 (36 characters including hyphens).

Since version 4.2.0, use [UUID_V4](../uuid-functions/uuid-v4.md) or [UUID_V7](../uuid-functions/uuid-v7.md) for a native [UUID](../../../basic-element/sql-data-types/uuid.md). `UUID()` still returns `VARCHAR`.

## Syntax

```sql
UUID()
```

## Parameters

| Parameter | Description |
| --- | --- |
| None | This function accepts no arguments, including `NULL`. |

## Return Value

Returns a non-null, 36-character `VARCHAR` in the format `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`. Each call generates a random UUID, so the values in these examples vary.

## Examples

1. Basic usage: generate single UUID
```sql
SELECT UUID();
```
```text
+--------------------------------------+
| UUID()                               |
+--------------------------------------+
| 29077778-fc5e-4603-8368-6b5f8fd55c24 |
+--------------------------------------+
```

2. Multiple calls generate different UUIDs
```sql
SELECT UUID(), UUID();
```
```text
+--------------------------------------+--------------------------------------+
| UUID()                               | UUID()                               |
+--------------------------------------+--------------------------------------+
| a1b2c3d4-e5f6-47a8-b9c0-d1e2f3a4b5c6 | f7e8d9c0-b1a2-4938-8756-c4d3e2f1a0b9 |
+--------------------------------------+--------------------------------------+
```

### Keywords

    UUID
