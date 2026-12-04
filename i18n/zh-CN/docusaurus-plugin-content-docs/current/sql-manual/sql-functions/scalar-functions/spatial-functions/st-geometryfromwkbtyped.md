---
{
    "title": "ST_GEOMETRYFROMWKBTYPED",
    "language": "zh-CN",
    "description": "ST_GeometryFromWKBTyped 将原始 ISO WKB 字节或十六进制文本转为 GEOMETRY，默认坐标参考系为 OGC:CRS84。结果保留原始字节，可写入 Iceberg 的 geometry 列。输入无效时返回 NULL。"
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

将 ISO WKB 转为 `GEOMETRY('OGC:CRS84')`。结果保留原始 WKB，可写入 Iceberg 的 geometry 列。输入为 NULL 时返回 NULL。

:::tip[版本支持]
从 Doris 5.0.0 起支持。
:::

## 语法

```sql
ST_GEOMETRYFROMWKBTYPED(<wkb>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<wkb>` | 原始 ISO WKB 字节用 `VARBINARY` 传入，十六进制文本用 `STRING` 或 `VARCHAR` 传入。支持 Point、LineString、Polygon、MultiPoint、MultiLineString、MultiPolygon 和 GeometryCollection，包括 EMPTY 及 Z/M 坐标。 |

## 返回值

返回可空的 `GEOMETRY`。非法十六进制、非法 WKB、PostGIS EWKB 维度标记或内嵌 SRID、无穷坐标和超出默认经纬度范围的坐标均返回 NULL。EMPTY 是有效的空间值。

## 示例

用十六进制文本构造点 (1, 2)。

```sql
SELECT ST_AsText(ST_GEOMETRYFROMWKBTYPED('0101000000000000000000F03F0000000000000040'));
```

```text
POINT (1 2)
```

用原始字节构造同一个点。`TO_BINARY` 将十六进制文本解码为 `VARBINARY`。

```sql
SELECT ST_AsText(ST_GEOMETRYFROMWKBTYPED(TO_BINARY('0101000000000000000000F03F0000000000000040')));
```

```text
POINT (1 2)
```

传入 NULL。

```sql
SELECT ST_AsText(ST_GEOMETRYFROMWKBTYPED(NULL));
```

```text
NULL
```

传入带内嵌 SRID 的 EWKB。

```sql
SELECT ST_AsText(ST_GEOMETRYFROMWKBTYPED('01010000208A11000068270210774C5D40B8DECA334C3B4240'));
```

```text
NULL
```

建表、参数保留及计算限制请参见 [Iceberg 空间类型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)。
