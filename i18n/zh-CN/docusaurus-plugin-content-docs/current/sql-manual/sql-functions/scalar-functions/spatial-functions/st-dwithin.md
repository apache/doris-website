---
{
    "title": "ST_DWITHIN",
    "language": "zh-CN",
    "description": "ST_DWithin 判断两个 GEOGRAPHY 图形之间的最短球面距离是否在指定范围内。可比较二维点、线或多边形。距离以米为单位，等于阈值时也返回 true，任一参数为 NULL 时返回 NULL。"
}
---

## 描述

判断两个 GEOGRAPHY 图形之间的最短球面距离是否在指定的米数以内。

:::tip[版本支持]
从 Doris 5.0.0 起支持。
:::

## 语法

```sql
ST_DWITHIN(<a>, <b>, <distance_meters>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<a>`, `<b>` | 默认类型 `GEOGRAPHY('OGC:CRS84', 'spherical')` 的点、线或多边形。坐标只含经度和纬度（XY）。传入空图形（`EMPTY`）会报错。 |
| `<distance_meters>` | 以米为单位的有限非负数。Doris 将其转换为 DOUBLE。 |

## 返回值

返回 BOOLEAN。距离小于或等于阈值时返回 `true`，超过阈值时返回 `false`。有 NULL 参数时返回 NULL。参数均非 NULL 时，负数、NaN 或无穷大的阈值会报错。

如果输入包含线或多边形，且两者的距离接近零，Doris 在无法根据坐标判定它们是否相交时会报精度错误。

## 示例

点 (0, 0) 到点 (1, 0) 的距离超过 100 千米，在 200 千米以内。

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

相关说明：[Iceberg 空间类型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)。
