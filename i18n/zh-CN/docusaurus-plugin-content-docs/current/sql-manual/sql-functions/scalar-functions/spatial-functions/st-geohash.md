---
{
    "title": "ST_GEOHASH",
    "language": "zh-CN",
    "description": "将经度和纬度编码为指定长度的 GeoHash 字符串。"
}
---

## 描述

将经度和纬度编码为指定长度的 GeoHash 字符串。第一个参数为经度，第二个参数为纬度。GeoHash 字符串越长，对应的矩形网格越小。

## 语法

```sql
ST_GEOHASH(<longitude>, <latitude>, <precision>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<longitude>` | `DOUBLE` 类型。经度，单位为度，取值范围为 `[-180, 180]`。 |
| `<latitude>` | `DOUBLE` 类型。纬度，单位为度，取值范围为 `[-90, 90]`。 |
| `<precision>` | `INT` 类型。返回的 GeoHash 字符串长度，取值范围为 1 至 12。 |

## 返回值

返回 `STRING` 类型的小写 GeoHash 字符串。

如果任一参数为 `NULL` 或超出取值范围，或者经度、纬度为非有限数值，则返回 `NULL`。

## 示例

将经纬度编码为 5 个字符的 GeoHash。

```sql
SELECT ST_GEOHASH(-5.6, 42.6, 5);
```

```text
ezs42
```

对同一个点编码时，较短的 GeoHash 是较长 GeoHash 的前缀。

```sql
SELECT ST_GEOHASH(-5.6, 42.6, 3),
       ST_GEOHASH(-5.6, 42.6, 5),
       ST_GEOHASH(-5.6, 42.6, 12);
```

```text
ezs  ezs42  ezs42e44yx96
```

对取值范围边界上的经纬度进行编码。

```sql
SELECT ST_GEOHASH(-180, -90, 1), ST_GEOHASH(180, 90, 12);
```

```text
0  zzzzzzzzzzzz
```

参数越界或输入为 `NULL` 时返回 `NULL`。

```sql
SELECT ST_GEOHASH(181, 0, 5),
       ST_GEOHASH(0, -91, 5),
       ST_GEOHASH(0, 0, 13),
       ST_GEOHASH(NULL, 0, 5);
```

```text
NULL  NULL  NULL  NULL
```
