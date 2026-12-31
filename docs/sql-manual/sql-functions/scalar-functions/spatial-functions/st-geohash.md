---
{
    "title": "ST_GEOHASH",
    "language": "en",
    "description": "Encodes longitude and latitude as a GeoHash string of the specified length."
}
---

## Description

Encodes longitude and latitude as a GeoHash string of the specified length. Pass longitude first, then latitude. A longer GeoHash identifies a smaller rectangular cell.

## Syntax

```sql
ST_GEOHASH(<longitude>, <latitude>, <precision>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<longitude>` | `DOUBLE`. Longitude in degrees, in the range `[-180, 180]`. |
| `<latitude>` | `DOUBLE`. Latitude in degrees, in the range `[-90, 90]`. |
| `<precision>` | `INT`. Number of characters in the result, from 1 to 12. |

## Return Value

Returns a lowercase GeoHash of type `STRING`.

Returns `NULL` if any argument is `NULL` or out of range, or if either coordinate is not finite.

## Example

Encode a point using five characters.

```sql
SELECT ST_GEOHASH(-5.6, 42.6, 5);
```

```text
ezs42
```

At lower precision, the result is a prefix of the longer GeoHash.

```sql
SELECT ST_GEOHASH(-5.6, 42.6, 3),
       ST_GEOHASH(-5.6, 42.6, 5),
       ST_GEOHASH(-5.6, 42.6, 12);
```

```text
ezs  ezs42  ezs42e44yx96
```

Encode coordinates at the limits of the valid ranges.

```sql
SELECT ST_GEOHASH(-180, -90, 1), ST_GEOHASH(180, 90, 12);
```

```text
0  zzzzzzzzzzzz
```

Out-of-range arguments and `NULL` inputs return `NULL`.

```sql
SELECT ST_GEOHASH(181, 0, 5),
       ST_GEOHASH(0, -91, 5),
       ST_GEOHASH(0, 0, 13),
       ST_GEOHASH(NULL, 0, 5);
```

```text
NULL  NULL  NULL  NULL
```
