---
{
    "title": "ST_LONGFROMGEOHASH",
    "language": "zh-CN",
    "description": "返回 GeoHash 网格左下角的经度。"
}
---

## 描述

返回 GeoHash 网格左下角的经度。该值是网格内的最小经度。同一网格内的多个点具有相同的 GeoHash，因此返回值可能与编码时的原始经度不同。

## 语法

```sql
ST_LONGFROMGEOHASH(<geohash>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<geohash>` | `VARCHAR` 或 `STRING` 类型。长度为 1 至 12 个字符的 GeoHash 字符串，字母不区分大小写。 |

GeoHash 使用的字符集为 `0123456789bcdefghjkmnpqrstuvwxyz`。

## 返回值

返回 `DOUBLE` 类型的经度值，单位为度。

如果输入为 `NULL`、空字符串、长度超过 12 个字符或包含非法 GeoHash 字符，则返回 `NULL`。

## 示例

获取 GeoHash 网格左下角的经度。

```sql
SELECT ST_LONGFROMGEOHASH('ezs42');
```

```text
-5.625
```

大小写不同的 GeoHash 字符串返回相同的结果。

```sql
SELECT ST_LONGFROMGEOHASH('ezs42'), ST_LONGFROMGEOHASH('EZS42');
```

```text
-5.625  -5.625
```

原始经度为 `-5.6`，编码后再解码得到网格的最小经度 `-5.625`。

```sql
SELECT ST_LONGFROMGEOHASH(ST_GEOHASH(-5.6, 42.6, 5));
```

```text
-5.625
```

空字符串、包含非法字符 `a` 的字符串、超长字符串及 `NULL` 均返回 `NULL`。

```sql
SELECT ST_LONGFROMGEOHASH(''),
       ST_LONGFROMGEOHASH('abc'),
       ST_LONGFROMGEOHASH('0000000000000'),
       ST_LONGFROMGEOHASH(NULL);
```

```text
NULL  NULL  NULL  NULL
```
