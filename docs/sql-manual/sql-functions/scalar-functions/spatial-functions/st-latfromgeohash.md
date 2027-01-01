---
{
    "title": "ST_LATFROMGEOHASH",
    "language": "en",
    "description": "Returns the latitude of the lower-left corner of the cell represented by a GeoHash."
}
---

## Description

Returns the latitude of the lower-left corner of the cell represented by a GeoHash. This is the minimum latitude in the cell. Since multiple points can share a GeoHash, the result may differ from the original latitude.

## Syntax

```sql
ST_LATFROMGEOHASH(<geohash>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<geohash>` | `VARCHAR` or `STRING`. A GeoHash of 1 to 12 characters. Letters are case-insensitive. |

The GeoHash alphabet is `0123456789bcdefghjkmnpqrstuvwxyz`.

## Return Value

Returns the latitude in degrees as a `DOUBLE`.

Returns `NULL` if the input is `NULL`, empty, longer than 12 characters, or contains a character outside the GeoHash alphabet.

## Example

Get the latitude of the lower-left corner of a GeoHash cell.

```sql
SELECT ST_LATFROMGEOHASH('ezs42');
```

```text
42.5830078125
```

Uppercase and lowercase letters give the same result.

```sql
SELECT ST_LATFROMGEOHASH('ezs42'), ST_LATFROMGEOHASH('EZS42');
```

```text
42.5830078125  42.5830078125
```

The original latitude is `42.6`. The cell's minimum latitude is `42.5830078125`.

```sql
SELECT ST_LATFROMGEOHASH(ST_GEOHASH(-5.6, 42.6, 5));
```

```text
42.5830078125
```

An empty string, an invalid character such as `a`, an overly long string, and `NULL` all yield `NULL`.

```sql
SELECT ST_LATFROMGEOHASH(''),
       ST_LATFROMGEOHASH('abc'),
       ST_LATFROMGEOHASH('0000000000000'),
       ST_LATFROMGEOHASH(NULL);
```

```text
NULL  NULL  NULL  NULL
```
