---
{
    "title": "L1_DISTANCE",
    "language": "en",
    "description": "Calculate the distance between two points in L1 space (vector values are coordinates)"
}
---

## Description

Calculate the distance between two points in L1 space (vector values are coordinates)

## Syntax

```sql
L1_DISTANCE(<array1>, <array2>)
```

## Parameters

| Parameter | Description |
| -- | -- |
| `<array1>` | The first vector. Supported array element types are TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, and DOUBLE. A non-empty array must not contain `NULL` elements. Since 4.2.1, the whole array can be `NULL` or empty (`[]`). |
| `<array2>` | The second vector. Supported array element types are TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, and DOUBLE. A non-empty array must not contain `NULL` elements. Since 4.2.1, the whole array can be `NULL` or empty (`[]`). |

When both arrays are non-empty, they must have the same number of elements.

## Return Value

Returns the Manhattan distance between two vectors as a nullable `FLOAT`. Array inputs follow these rules:

- If either whole array is `NULL` or empty (`[]`), the result is `NULL`, including `NULL`/`NULL` and `[]`/`[]`.
- A non-empty array containing a `NULL` element raises an error. Passing `NULL` or `[]` as the other argument does not make that invalid array valid.
- Two non-empty arrays with different numbers of elements raise an error.

Since 4.2.1, the result is nullable, and a `NULL` or empty array returns `NULL`. Before 4.2.1, the return type is a non-nullable `FLOAT`, a `NULL` array raises an error such as `First argument for function l1_distance cannot be null`, and an empty array raises a size-mismatch error unless the other array is also empty.

## Example

```sql
SELECT L1_DISTANCE([4, 5], [6, 8]),L1_DISTANCE([3, 6], [4, 5]);
```

```text
+-----------------------------+-----------------------------+
| l1_distance([4, 5], [6, 8]) | l1_distance([3, 6], [4, 5]) |
+-----------------------------+-----------------------------+
|                           5 |                           2 |
+-----------------------------+-----------------------------+
```

If an input array contains a `NULL` element, the function returns an error:

```sql
SELECT L1_DISTANCE([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function l1_distance cannot have null
```

Since 4.2.1, empty-array and `NULL` inputs return `NULL`:

```sql
SELECT L1_DISTANCE(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       L1_DISTANCE(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
