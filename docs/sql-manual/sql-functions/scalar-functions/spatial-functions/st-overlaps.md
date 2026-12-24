---
{
    "title": "ST_OVERLAPS",
    "language": "en",
    "description": "Tests whether two lines share a segment or two polygons share an area, with part of each shape outside the other."
}
---

## Description

Two lines overlap if they share a segment and each extends beyond the other. Two polygons overlap if they share an area and each also covers some area outside the other.

:::tip[Supported since]
Doris 5.0.0
:::

## Syntax

```sql
ST_OVERLAPS(<a>, <b>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<a>`, `<b>` | A point, line, or polygon of the default type `GEOGRAPHY('OGC:CRS84', 'spherical')`. Coordinates must contain only longitude and latitude (XY). An `EMPTY` shape raises an error. |

## Return Value

Returns `true` for a partial overlap. Lines that only cross at a point, polygons that only share a boundary, and shapes where one fully covers the other all return `false`. Two single points or shapes of different kinds also return `false`. If either argument is `NULL`, the result is `NULL`.

For polygons with very close boundaries, the function raises a precision error if it cannot determine whether their interiors overlap.

## Example

The lines (0, 0)–(2, 0) and (1, 0)–(3, 0) overlap along part of their length.

```sql
SELECT ST_Overlaps(
    ST_GeogFromWKB('0102000000020000000000000000000000000000000000000000000000000000400000000000000000'),
    ST_GeogFromWKB('010200000002000000000000000000f03f000000000000000000000000000008400000000000000000')
) AS overlaps;
```

```text
true
```

One point has no partial overlap with itself.

```sql
SELECT ST_Overlaps(g, g) FROM (SELECT ST_GeogFromWKB('0101000000000000000000F03F0000000000000040') AS g) values_with_geography;
```

```text
false
```

See also: [Iceberg spatial types](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types).
