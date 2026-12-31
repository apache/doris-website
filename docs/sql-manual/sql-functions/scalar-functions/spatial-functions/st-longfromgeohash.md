---
{
    "title": "ST_LONGFROMGEOHASH",
    "language": "en",
    "description": "Returns the longitude of the lower-left corner of the cell represented by a GeoHash."
}
---

## Description

Returns the longitude of the lower-left corner of the cell represented by a GeoHash. This is the minimum longitude in the cell. Since multiple points can share a GeoHash, the result may differ from the original longitude.

## Syntax

```sql
ST_LONGFROMGEOHASH(<geohash>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<geohash>` | `VARCHAR` or `STRING`. A GeoHash of 1 to 12 characters. Letters are case-insensitive. |

The GeoHash alphabet is `0123456789bcdefghjkmnpqrstuvwxyz`.

## Return Value

Returns the longitude in degrees as a `DOUBLE`.

Returns `NULL` if the input is `NULL`, empty, longer than 12 characters, or contains a character outside the GeoHash alphabet.

## Example

Get the longitude of the lower-left corner of a GeoHash cell.

```sql
SELECT ST_LONGFROMGEOHASH('ezs42');
```

```text
-5.625
```

Uppercase and lowercase letters give the same result.

```sql
SELECT ST_LONGFROMGEOHASH('ezs42'), ST_LONGFROMGEOHASH('EZS42');
```

```text
-5.625  -5.625
```

The original longitude is `-5.6`. The cell's minimum longitude is `-5.625`.

```sql
SELECT ST_LONGFROMGEOHASH(ST_GEOHASH(-5.6, 42.6, 5));
```

```text
-5.625
```

An empty string, an invalid character such as `a`, an overly long string, and `NULL` all yield `NULL`.

```sql
SELECT ST_LONGFROMGEOHASH(''),
       ST_LONGFROMGEOHASH('abc'),
       ST_LONGFROMGEOHASH('0000000000000'),
       ST_LONGFROMGEOHASH(NULL);
```

```text
NULL  NULL  NULL  NULL
```
