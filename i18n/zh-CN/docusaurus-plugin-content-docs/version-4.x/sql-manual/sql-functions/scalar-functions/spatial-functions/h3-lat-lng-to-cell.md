---
{
    "title": "H3_LAT_LNG_TO_CELL",
    "language": "zh-CN",
    "description": "返回指定分辨率下包含给定坐标的 H3 网格单元编号。"
}
---

## 描述

返回指定分辨率下包含给定坐标的 H3 网格单元编号。请先传纬度，再传经度，两个值都使用度。4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起支持。

## 语法

```sql
H3_LAT_LNG_TO_CELL(<latitude>, <longitude>, <resolution>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<latitude>` | `DOUBLE`，纬度，范围为 `[-90, 90]`。 |
| `<longitude>` | `DOUBLE`，经度，范围为 `[-180, 180]`。 |
| `<resolution>` | `INT`，取值为 0 到 15。数值越大，网格越细。 |

## 返回值

返回 `BIGINT`。任一参数为 NULL、超出取值范围或坐标不是有限数时，返回 NULL。

## 示例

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
