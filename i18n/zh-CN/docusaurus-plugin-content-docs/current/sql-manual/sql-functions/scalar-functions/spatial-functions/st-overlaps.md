---
{
    "title": "ST_OVERLAPS",
    "language": "zh-CN",
    "description": "ST_Overlaps 判断两个 GEOGRAPHY 图形是否部分重叠。两条线有一段路径重合，或两个多边形有一片区域重合，且各自都有一部分在对方之外时返回 true。仅在边界接触或完全包含时返回 false。"
}
---

## 描述

两条线有一段重合，或两个多边形有一块区域重合，并且两个图形各自都有一部分在对方之外，就属于部分重叠。

:::tip[版本支持]
从 Doris 5.0.0 起支持。
:::

## 语法

```sql
ST_OVERLAPS(<a>, <b>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<a>`, `<b>` | 默认类型 `GEOGRAPHY('OGC:CRS84', 'spherical')` 的点、线或多边形。坐标只含经度和纬度（XY）。传入空图形（`EMPTY`）会报错。 |

## 返回值

部分重叠时返回 `true`，其余情况返回 `false`。例如，两条线只交于一点、两个多边形只共边或共顶点、一个图形完全包含另一个图形，都返回 `false`。两个单点或不同种类的图形也返回 `false`。任一参数为 `NULL` 时返回 `NULL`。

多边形边界非常接近时，如果无法可靠判断内部是否重叠，函数会报精度错误。

## 示例

线段 (0, 0)–(2, 0) 和 (1, 0)–(3, 0) 有一段重叠。

```sql
SELECT ST_Overlaps(
    ST_GeogFromWKB('0102000000020000000000000000000000000000000000000000000000000000400000000000000000'),
    ST_GeogFromWKB('010200000002000000000000000000f03f000000000000000000000000000008400000000000000000')
) AS overlaps;
```

```text
true
```

一个点与自身没有部分重叠。

```sql
SELECT ST_Overlaps(g, g) FROM (SELECT ST_GeogFromWKB('0101000000000000000000F03F0000000000000040') AS g) values_with_geography;
```

```text
false
```

相关说明：[Iceberg 空间类型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)。
