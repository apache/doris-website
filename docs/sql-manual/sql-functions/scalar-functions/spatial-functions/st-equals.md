---
{
    "title": "ST_EQUALS",
    "language": "en",
    "description": "Tests whether two points are at the same location, two lines follow the same path, or two polygons cover the same area."
}
---

## Description

Compares the locations of two points, the paths of two lines, or the areas covered by two polygons. Reversing a line or adding a vertex along an existing arc preserves its path. Changing the starting vertex or direction of a polygon ring, or changing the WKB byte order, also preserves equality.

:::tip[Supported since]
Doris 5.0.0
:::

## Syntax

```sql
ST_EQUALS(<a>, <b>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<a>`, `<b>` | A point, line, or polygon of the default type `GEOGRAPHY('OGC:CRS84', 'spherical')`. Coordinates must contain only longitude and latitude (XY). An `EMPTY` shape raises an error. |

## Return Value

Returns `true` for equal shapes and `false` otherwise. Shapes of different kinds, such as a point and a line, return `false`. If either argument is `NULL`, the result is `NULL`.

## Example

The points `(180, 0)` and `(-180, 0)` represent the same location on the antimeridian.

```sql
SELECT ST_Equals(
    ST_GeogFromWKB('010100000000000000008066400000000000000000'),
    ST_GeogFromWKB('010100000000000000008066c00000000000000000')
) AS same_point;
```

```text
true
```

See also: [Iceberg spatial types](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types).
