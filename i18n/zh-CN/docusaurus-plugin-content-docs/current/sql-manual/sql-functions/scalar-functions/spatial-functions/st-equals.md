---
{
    "title": "ST_EQUALS",
    "language": "zh-CN",
    "description": "ST_Equals 判断两个 GEOGRAPHY 图形是否表示同一个点、同一条线或同一片区域。即使两条线的顶点顺序相反，只要经过的路径相同，仍返回 true。点和线等不同类型的图形返回 false。"
}
---

## 描述

比较两个点的位置、两条线经过的路径，或两个多边形覆盖的区域。把一条线反向记录，或在原来的弧段上多记一个点，仍是同一条线。改变多边形边界的起点或走向，或改变 WKB 的字节序，也不影响结果。

:::tip[版本支持]
从 Doris 5.0.0 起支持。
:::

## 语法

```sql
ST_EQUALS(<a>, <b>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<a>`, `<b>` | 默认类型 `GEOGRAPHY('OGC:CRS84', 'spherical')` 的点、线或多边形。坐标只含经度和纬度（XY）。传入空图形（`EMPTY`）会报错。 |

## 返回值

两个图形相等时返回 `true`，否则返回 `false`。比较不同种类的图形（例如点和线）返回 `false`。任一参数为 `NULL` 时返回 `NULL`。

## 示例

点 `(180, 0)` 和 `(-180, 0)` 都位于 180° 经线上，且表示同一位置。

```sql
SELECT ST_Equals(
    ST_GeogFromWKB('010100000000000000008066400000000000000000'),
    ST_GeogFromWKB('010100000000000000008066c00000000000000000')
) AS same_point;
```

```text
true
```

相关说明：[Iceberg 空间类型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)。
