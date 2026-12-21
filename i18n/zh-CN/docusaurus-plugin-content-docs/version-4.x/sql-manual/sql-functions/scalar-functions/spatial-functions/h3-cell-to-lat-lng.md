---
{
    "title": "H3_CELL_TO_LAT_LNG",
    "language": "zh-CN",
    "description": "返回 H3 网格单元的中心坐标。"
}
---

## 描述

返回 H3 网格单元的中心坐标。同一单元内的不同位置会得到相同的中心坐标。4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起支持。

## 语法

```sql
H3_CELL_TO_LAT_LNG(<cell>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<cell>` | `BIGINT`，有效的 H3 单元编号，可由 [H3_LAT_LNG_TO_CELL](./h3-lat-lng-to-cell.md) 生成。 |

## 返回值

返回 `ARRAY<DOUBLE>`，依次为纬度和经度，单位为度。输入为 NULL 或编号不代表有效的 H3 单元时，返回 NULL。

## 示例

```sql
SELECT ARRAY_MAP(x -> ROUND(x, 9), H3_CELL_TO_LAT_LNG(644325524701193974));
```

```text
[55.712902431, 37.795066168]
```

```sql
SELECT H3_CELL_TO_LAT_LNG(0), H3_CELL_TO_LAT_LNG(NULL);
```

```text
NULL  NULL
```
