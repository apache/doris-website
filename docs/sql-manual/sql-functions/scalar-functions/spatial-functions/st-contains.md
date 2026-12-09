---
{
    "title": "ST_CONTAINS",
    "language": "en",
    "description": "Determines whether one geometric shape (shape1) completely contains another geometric shape (shape2)."
}
---

## Description

The description and examples below use string-encoded values returned by spatial constructors. For native spatial types, see [Typed Geography](#typed-geography).

Determines whether one geometric shape (shape1) completely contains another geometric shape (shape2). Returns 1 if shape1 contains all points of shape2; otherwise, returns 0.

- A point inside the polygon returns `1`. In the boundary example below, the point `(0, 5)` returns `0`.
- For lines: All points of the line must lie inside or on the boundary of the polygon.
- For polygons: The contained polygon must be entirely inside the outer polygon (boundaries can overlap).
## Syntax

```sql
ST_CONTAINS( <shape1>, <shape2>)
```

## Parameters

| Parameters       | Description                     |
|----------|------------------------|
| `<shape1>` | The geometric shape used to check if it contains another shape, supporting the Polygon type. |
| `<shape2>` | The geometric shape used to check if it is contained, supporting types such as Point, Line, Polygon, etc. |

## Return Value

- 1: Indicates that shape1 completely contains shape2.
- 0: Indicates that shape1 does not contain shape2.

ST_CONTAINS has the following edge cases:

- Returns NULL if either input parameter is NULL.
- Returns NULL if the input geometric shape is invalid (e.g., a self-intersecting polygon).
- Returns 0 if the boundary of shape2 partially overlaps with the boundary of shape1, but part of shape2 lies outside  shape1.

## Example

Polygon contains a point (point inside)

```sql
SELECT ST_Contains(ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"), ST_Point(5, 5));
```

```text
+----------------------------------------------------------------------------------------+
| st_contains(st_polygon('POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))'), st_point(5.0, 5.0)) |
+----------------------------------------------------------------------------------------+
|                                                                                      1 |
+----------------------------------------------------------------------------------------+
```

Polygon does not contain a point (point outside)

```sql
SELECT ST_Contains(ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"), ST_Point(50, 50));
```

```text
+------------------------------------------------------------------------------------------+
| st_contains(st_polygon('POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))'), st_point(50.0, 50.0)) |
+------------------------------------------------------------------------------------------+
|                                                                                        0 |
+------------------------------------------------------------------------------------------+
```
Polygon contains a line (line entirely inside)

```sql
mysql> SELECT ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Linefromtext("LINESTRING (2 2, 8 8)"));
+-----------------------------------------------------------------------------------------------------------------+
| ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Linefromtext("LINESTRING (2 2, 8 8)")) |
+-----------------------------------------------------------------------------------------------------------------+
|                                                                                                               1 |
+-----------------------------------------------------------------------------------------------------------------+
```

Polygon does not contain a line (line partially outside)

```sql

mysql> SELECT ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Linefromtext("LINESTRING (5 5, 15 15)"));
+-------------------------------------------------------------------------------------------------------------------+
| ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Linefromtext("LINESTRING (5 5, 15 15)")) |
+-------------------------------------------------------------------------------------------------------------------+
|                                                                                                                 0 |
+-------------------------------------------------------------------------------------------------------------------+
```

Polygon contains a polygon (inner polygon entirely contained)

```sql
mysql> SELECT ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Polygon("POLYGON ((2 2, 8 2, 8 8, 2 8, 2 2))"));
+--------------------------------------------------------------------------------------------------------------------------+
| ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Polygon("POLYGON ((2 2, 8 2, 8 8, 2 8, 2 2))")) |
+--------------------------------------------------------------------------------------------------------------------------+
|                                                                                                                        1 |
+--------------------------------------------------------------------------------------------------------------------------+

```

Polygon does not contain a polygon (inner polygon partially outside)

```sql
mysql> SELECT ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Polygon("POLYGON ((5 5, 15 5, 15 15, 5 15, 5 5))"));
+------------------------------------------------------------------------------------------------------------------------------+
| ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Polygon("POLYGON ((5 5, 15 5, 15 15, 5 15, 5 5))")) |
+------------------------------------------------------------------------------------------------------------------------------+
|                                                                                                                            0 |
+------------------------------------------------------------------------------------------------------------------------------+
```

Point on the polygon boundary

```sql
mysql> SELECT ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Point(0, 5));
+---------------------------------------------------------------------------------------+
| ST_Contains(  ST_Polygon("POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))"),  ST_Point(0, 5)) |
+---------------------------------------------------------------------------------------+
|                                                                                     0 |
+---------------------------------------------------------------------------------------+
```

NULL parameter (returns NULL)

```sql
mysql> SELECT ST_Contains(NULL, ST_Point(5, 5));
+-----------------------------------+
| ST_Contains(NULL, ST_Point(5, 5)) |
+-----------------------------------+
|                              NULL |
+-----------------------------------+
```


Self-intersecting polygon as parameter

```sql

mysql> SELECT ST_Contains(  ST_Polygon("POLYGON ((0 0, 1 1, 0 1, 1 0, 0 0))"), ST_Point(0.5, 0.5));
+--------------------------------------------------------------------------------------+
| ST_Contains(  ST_Polygon("POLYGON ((0 0, 1 1, 0 1, 1 0, 0 0))"), ST_Point(0.5, 0.5)) |
+--------------------------------------------------------------------------------------+
|                                                                                 NULL |
+--------------------------------------------------------------------------------------+
```

## Typed Geography {#typed-geography}

:::tip[Supported since]
Doris 5.0.0 adds support for `GEOGRAPHY` arguments.
:::

The function accepts any combination of XY Point, LineString, and Polygon values with type `GEOGRAPHY('OGC:CRS84', 'spherical')`. `EMPTY` raises an error. If either argument is `NULL`, the result is `NULL`.

Returns `true` if the first shape covers every point of the second shape and their interiors intersect. A line that lies entirely on a polygon boundary returns `false`.

For the shared spherical calculation rules and precision limits, see [Spatial functions](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-functions).

### Line endpoint example {#geography-boundary-example}

The point `(0, 0)` is an endpoint of the line through `(0, 0)`, `(1, 0)`, and `(2, 0)`. The shapes touch, and both containment checks return `false`.

```sql
SELECT ST_Contains(l, p) AS contains_point,
       ST_Within(p, l) AS point_within,
       ST_Touches(p, l) AS touches
FROM (
    SELECT ST_GeogFromWKB('010100000000000000000000000000000000000000') AS p,
           ST_GeogFromWKB('01020000000300000000000000000000000000000000000000000000000000f03f000000000000000000000000000000400000000000000000') AS l
) AS shapes;
```

```text
false  false  true
```
