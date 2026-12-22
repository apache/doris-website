---
{
    "title": "H3_LAT_LNG_TO_CELL",
    "language": "en",
    "description": "Experimental. Available only in versions later than Doris 4.2.0. Returns the ID of the H3 cell containing a point at the specified resolution."
}
---

:::caution Experimental feature

H3 functions are available only in Doris versions later than 4.2.0.

:::

## Description

Returns the ID of the H3 cell containing a point at the specified resolution. Pass latitude first, then longitude, both in degrees.

## Syntax

```sql
H3_LAT_LNG_TO_CELL(<latitude>, <longitude>, <resolution>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<latitude>` | `DOUBLE`. Latitude in `[-90, 90]`. |
| `<longitude>` | `DOUBLE`. Longitude in `[-180, 180]`. |
| `<resolution>` | `INT` from 0 to 15. Larger values give finer cells. |

## Return Value

Returns a `BIGINT`. Returns NULL if any argument is NULL or out of range, or if either coordinate is nonfinite.

## Example

```sql
SELECT H3_LAT_LNG_TO_CELL(55.71290588, 37.79506683, 15);
```

```text
644325524701193974
```

```sql
SELECT H3_LAT_LNG_TO_CELL(90, 180, 0), H3_LAT_LNG_TO_CELL(-90, -180, 15);
```

```text
576495936675512319  648282192095284420
```

```sql
SELECT H3_LAT_LNG_TO_CELL(91, 0, 9), H3_LAT_LNG_TO_CELL(0, 0, 16),
       H3_LAT_LNG_TO_CELL(NULL, 0, 9);
```

```text
NULL  NULL  NULL
```
