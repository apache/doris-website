---
{
    "title": "H3_CELL_TO_LAT_LNG",
    "language": "en",
    "description": "Experimental. Available only in versions later than Doris 4.2.0. Returns the center coordinates of an H3 cell."
}
---

:::caution Experimental feature

H3 functions are available only in Doris versions later than 4.2.0.

:::

## Description

Returns the center coordinates of an H3 cell. Points in the same cell share this center.

## Syntax

```sql
H3_CELL_TO_LAT_LNG(<cell>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<cell>` | `BIGINT`. A valid H3 cell ID, such as the result of [H3_LAT_LNG_TO_CELL](./h3-lat-lng-to-cell.md). |

## Return Value

Returns an `ARRAY<DOUBLE>` containing latitude followed by longitude in degrees. Returns NULL if the input is NULL or does not identify a valid H3 cell.

## Example

```sql
SELECT ARRAY_MAP(x -> ROUND(x, 9), H3_CELL_TO_LAT_LNG(644325524701193974));
```

```text
[55.712902431, 37.795066168]
```

```sql
SELECT H3_CELL_TO_LAT_LNG(0), H3_CELL_TO_LAT_LNG(NULL);
```

```text
NULL  NULL
```
