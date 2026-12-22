---
{
    "title": "H3_CELL_TO_BOUNDARY",
    "language": "en",
    "description": "Experimental. Available only in versions later than Doris 4.2.0. Returns the vertices of an H3 cell in boundary order."
}
---

:::caution Experimental feature

H3 functions are available only in Doris versions later than 4.2.0.

:::

## Description

Returns the vertices of an H3 cell in boundary order.

## Syntax

```sql
H3_CELL_TO_BOUNDARY(<cell>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<cell>` | `BIGINT`. A valid H3 cell ID, such as the result of [H3_LAT_LNG_TO_CELL](./h3-lat-lng-to-cell.md). |

## Return Value

Returns an `ARRAY<ARRAY<DOUBLE>>`. Each vertex is a `[latitude, longitude]` pair in degrees. The vertex count varies by cell. The first vertex is not repeated at the end. Returns NULL if the input is NULL or does not identify a valid H3 cell.

## Example

```sql
SELECT ARRAY_MAP(p -> ARRAY_MAP(x -> ROUND(x, 9), p),
                 H3_CELL_TO_BOUNDARY(644325524701193974));
```

```text
[[55.712900225, 37.795058112], [55.712897135, 37.79506507], [55.712899341, 37.795073127], [55.712904638, 37.795074225], [55.712907728, 37.795067267], [55.712905522, 37.79505921]]
```

```sql
SELECT SIZE(H3_CELL_TO_BOUNDARY(576636674163867647)),
       SIZE(H3_CELL_TO_BOUNDARY(581109487465660415));
```

```text
5  10
```

```sql
SELECT H3_CELL_TO_BOUNDARY(12345), H3_CELL_TO_BOUNDARY(NULL);
```

```text
NULL  NULL
```
