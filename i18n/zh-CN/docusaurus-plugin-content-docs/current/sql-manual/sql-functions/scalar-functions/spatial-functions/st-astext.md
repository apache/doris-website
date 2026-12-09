---
{
    "title": "ST_ASTEXT",
    "language": "zh-CN",
    "description": "将一个几何图形转换为 WKT (Well-Known Text) 文本表示形式。WKT 是一种用于表示地理空间数据的文本格式，广泛应用于地理信息系统 (GIS) 中。"
}
---

<!-- 
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
-->


## 描述

将一个几何图形转换为 WKT (Well-Known Text) 文本表示形式。WKT 是一种用于表示地理空间数据的文本格式，广泛应用于地理信息系统 (GIS) 中。

字符串编码的几何图形支持 Point（点）、LineString（线）、Polygon（多边形）、MultiPolygon（多多边形）和 Circle（圆）。

:::tip[版本支持]
从 Doris 5.0.0 起支持 `GEOMETRY` 和 `GEOGRAPHY` 参数。
:::

对于原生 `GEOMETRY` 和 `GEOGRAPHY`，此函数接受二维（XY）空间值，包括集合和 `EMPTY`。带 Z 或 M 坐标的值会报错。要取回原始 WKB 字节，可使用 [ST_AsBinary](st-asbinary.md#typed-spatial)。

## 别名

- ST_ASWKT

## 语法

```sql
ST_ASTEXT(<geo>)
```

## 参数

| 参数 | 说明       |
| -- |----------|
| `<geo>` | 字符串编码的几何图形，或原生 `GEOMETRY`、`GEOGRAPHY` 值。 |

## 返回值

以 `VARCHAR` 返回几何图形的 WKT 表示。

ST_ASTEXT 存在以下边缘情况：

- 若输入参数为 NULL，返回 NULL。

## 举例


点对象转换
```sql
SELECT ST_AsText(ST_Point(24.7, 56.7));
```

```text
+---------------------------------+
| st_astext(st_point(24.7, 56.7)) |
+---------------------------------+
| POINT (24.7 56.7)               |
+---------------------------------+
```

线对象转换

```sql
mysql> SELECT ST_AsText(ST_GeometryFromText("LINESTRING (1 1, 2 2)"));
+---------------------------------------------------------+
| ST_AsText(ST_GeometryFromText("LINESTRING (1 1, 2 2)")) |
+---------------------------------------------------------+
| LINESTRING (1 1, 2 2)                                   |
+---------------------------------------------------------+
```

多边形对象转换

```sql
mysql> SELECT ST_AsText(ST_Polygon("POLYGON ((114.104486 22.547119,114.093758 22.547753,114.096504 22.532057,114.104229 22.539826,114.106203 22.542680,114.104486 22.547119))"));
+--------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| ST_AsText(ST_Polygon("POLYGON ((114.104486 22.547119,114.093758 22.547753,114.096504 22.532057,114.104229 22.539826,114.106203 22.542680,114.104486 22.547119))")) |
+--------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| POLYGON ((114.104486 22.547119, 114.093758 22.547753, 114.096504 22.532057, 114.104229 22.539826, 114.106203 22.54268, 114.104486 22.547119))                      |
+--------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

多多边形对象转换

```sql
mysql> SELECT ST_AsText(ST_GeometryFromText("MULTIPOLYGON (((0 0, 1 0, 1 1, 0 1, 0 0)), ((2 2, 3 2, 3 3, 2 3, 2 2)))"));
+-----------------------------------------------------------------------------------------------------------+
| ST_AsText(ST_GeometryFromText("MULTIPOLYGON (((0 0, 1 0, 1 1, 0 1, 0 0)), ((2 2, 3 2, 3 3, 2 3, 2 2)))")) |
+-----------------------------------------------------------------------------------------------------------+
| MULTIPOLYGON (((0 0, 1 0, 1 1, 0 1, 0 0)), ((2 2, 3 2, 3 3, 2 3, 2 2)))                                   |
+-----------------------------------------------------------------------------------------------------------+
```

圆的对象转换

```sql
mysql> SELECT ST_AsText(ST_Circle(116.39748, 39.90882, 0.5));
+------------------------------------------------+
| ST_AsText(ST_Circle(116.39748, 39.90882, 0.5)) |
+------------------------------------------------+
| CIRCLE ((116.39748 39.90882), 0.5)             |
+------------------------------------------------+
```


NULL 输入

```sql
mysql> SELECT ST_AsText(NULL);
+-----------------+
| ST_AsText(NULL) |
+-----------------+
| NULL            |
+-----------------+
```

用别名 `ST_AsWKT` 将原生空间类型的空集合转换为 WKT。

```sql
SELECT ST_AsWKT(ST_GeometryFromWKBTyped('010700000000000000'));
```

```text
GEOMETRYCOLLECTION EMPTY
```
