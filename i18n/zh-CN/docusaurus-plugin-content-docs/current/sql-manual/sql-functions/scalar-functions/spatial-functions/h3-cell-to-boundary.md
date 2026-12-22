---
{
    "title": "H3_CELL_TO_BOUNDARY",
    "language": "zh-CN",
    "description": "H3_CELL_TO_BOUNDARY 是实验性函数，仅在 Doris 4.2.0 之后的版本中支持。按边界顺序返回 H3 单元顶点的纬度和经度，并说明顶点数量、无效编号和 NULL 输入的处理方式。"
}
---

:::caution 实验性功能（Experimental）

H3 函数仅在 Doris 4.2.0 之后的版本中支持。

:::

## 描述

按边界顺序返回 H3 网格单元的顶点坐标。

## 语法

```sql
H3_CELL_TO_BOUNDARY(<cell>)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<cell>` | `BIGINT`，有效的 H3 单元编号，可由 [H3_LAT_LNG_TO_CELL](./h3-lat-lng-to-cell.md) 生成。 |

## 返回值

返回 `ARRAY<ARRAY<DOUBLE>>`。每个顶点为 `[纬度, 经度]`，单位为度。顶点数因单元而异，末尾不重复首个顶点。输入为 NULL 或编号不代表有效的 H3 单元时，返回 NULL。

## 示例

```sql
SELECT ARRAY_MAP(p -> ARRAY_MAP(x -> ROUND(x, 9), p),
                 H3_CELL_TO_BOUNDARY(644325524701193974));
```

```text
[[55.712900225, 37.795058112], [55.712897135, 37.79506507], [55.712899341, 37.795073127], [55.712904638, 37.795074225], [55.712907728, 37.795067267], [55.712905522, 37.79505921]]
```

```sql
SELECT SIZE(H3_CELL_TO_BOUNDARY(576636674163867647)),
       SIZE(H3_CELL_TO_BOUNDARY(581109487465660415));
```

```text
5  10
```

```sql
SELECT H3_CELL_TO_BOUNDARY(12345), H3_CELL_TO_BOUNDARY(NULL);
```

```text
NULL  NULL
```
