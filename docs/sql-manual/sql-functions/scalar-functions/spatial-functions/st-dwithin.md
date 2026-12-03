---
{
    "title": "ST_DWITHIN",
    "language": "en",
    "description": "Tests whether the shortest spherical distance between two spatial values is less than or equal to the threshold, in metres."
}
---

## Description

Tests whether the shortest distance between two Geography shapes on the sphere is within a given number of metres.

:::tip[Supported since]
Doris 5.0.0
:::

## Syntax

```sql
ST_DWITHIN(<a>, <b>, <distance_meters>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<a>`, `<b>` | A point, line, or polygon of the default type `GEOGRAPHY('OGC:CRS84', 'spherical')`. Coordinates must contain only longitude and latitude (XY). An `EMPTY` shape raises an error. |
| `<distance_meters>` | A finite, nonnegative number in metres. Doris converts it to DOUBLE. |

## Return Value

Returns BOOLEAN. A distance less than or equal to the threshold returns `true`. A larger distance returns `false`. NULL inputs return NULL. Negative, NaN, or infinite thresholds raise an error for non-NULL rows.

If either shape is a line or polygon and the distance is close to zero, Doris raises a precision error when it cannot tell from the coordinates whether the shapes intersect.

## Example

The distance between (0, 0) and (1, 0) is greater than 100 km and within 200 km.

```sql
SELECT ST_DWithin(a, b, 100000) AS within_100_km,
       ST_DWithin(a, b, 200000) AS within_200_km
FROM (
    SELECT ST_GeogFromWKB('010100000000000000000000000000000000000000') AS a,
           ST_GeogFromWKB('0101000000000000000000f03f0000000000000000') AS b
) AS points;
```

```text
false  true
```

See also: [Iceberg spatial types](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types).
