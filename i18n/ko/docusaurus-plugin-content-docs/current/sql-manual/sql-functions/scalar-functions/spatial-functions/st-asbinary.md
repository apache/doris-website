---
{
    "title": "ST_ASBINARY",
    "language": "ko",
    "description": "기하 객체를 표준 WKB(Well-Known Binary) 표현으로 변환합니다. WKB는 지리 공간 데이터를 표현하는 바이너리 형식입니다."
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

##  설명 {#description}

기하 객체를 표준 WKB(Well-Known Binary) 표현으로 변환합니다. WKB는 지리 공간 데이터를 표현하는 바이너리 형식으로, 지리 정보 시스템(GIS)에서 널리 사용됩니다.

아래 설명과 예제에서는 문자열로 인코딩한 Point, LineString, Polygon 값을 사용합니다. 네이티브 공간 타입에 대한 자세한 내용은 [공간 타입 GEOMETRY 및 GEOGRAPHY](#typed-spatial)를 참조하세요.

## 구문 {#syntax}

```sql
ST_ASBINARY( <geo>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명       |
| -- |----------|
| `<geo>` | 	WKB 형식으로 변환할 기하 객체입니다. Point, LineString, Polygon을 지정할 수 있습니다. |

## 반환값 {#return-value}

기존 STRING 입력에 대해서는 WKB를 `VARCHAR` 형식으로 반환합니다. 반환값의 예로는 `\x01010000...`가 있습니다.

ST_ASBINARY는 다음과 같은 경우에 NULL을 반환합니다.

- 입력 매개변수가 NULL인 경우
- 입력 기하 객체의 타입이 지원되지 않는 경우

## 예제 {#example}


Point 객체 변환

```sql
select ST_AsBinary(st_point(24.7, 56.7));
```

```text
+----------------------------------------------+
| st_asbinary(st_point(24.7, 56.7))            |
+----------------------------------------------+
| \x01010000003333333333b338409a99999999594c40 |
+----------------------------------------------+
```

LineString 객체 변환

```sql
select ST_AsBinary(ST_GeometryFromText("LINESTRING (1 1, 2 2)"));
```

```text
+--------------------------------------------------------------------------------------+
| st_asbinary(st_geometryfromtext('LINESTRING (1 1, 2 2)'))                            |
+--------------------------------------------------------------------------------------+
| \x010200000002000000000000000000f03f000000000000f03f00000000000000400000000000000040 |
+--------------------------------------------------------------------------------------+
```

Polygon 객체 변환

```sql
select ST_AsBinary(ST_Polygon("POLYGON ((114.104486 22.547119,114.093758 22.547753,114.096504 22.532057,114.104229 22.539826,114.106203 22.542680,114.104486 22.547119))"));
```

```text
+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| st_asbinary(st_polygon('POLYGON ((114.104486 22.547119,114.093758 22.547753,114.096504 22.532057,114.104229 22.539826,114.106203 22.542680,114.104486 22.547119))'))                                                         |
+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| \x01030000000100000006000000f3380ce6af865c402d05a4fd0f8c364041ef8d2100865c403049658a398c3640b9fb1c1f2d865c409d9b36e334883640de921cb0ab865c40cf876709328a36402cefaa07cc865c407b319413ed8a3640f3380ce6af865c402d05a4fd0f8c3640 |
+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

지원하지 않는 타입인 MultiPolygon을 입력하면 NULL 반환

```sql
mysql> SELECT ST_AsBinary(ST_GeometryFromText("MULTIPOLYGON (((0 0, 1 0, 1 1, 0 1, 0 0)), ((2 2, 3 2, 3 3, 2 3, 2 2)))"));
+-------------------------------------------------------------------------------------------------------------+
| ST_AsBinary(ST_GeometryFromText("MULTIPOLYGON (((0 0, 1 0, 1 1, 0 1, 0 0)), ((2 2, 3 2, 3 3, 2 3, 2 2)))")) |
+-------------------------------------------------------------------------------------------------------------+
| NULL                                                                                                        |
+-------------------------------------------------------------------------------------------------------------+
```

NULL 입력


```sql
mysql> SELECT ST_AsBinary(NULL);
+-------------------+
| ST_AsBinary(NULL) |
+-------------------+
| NULL              |
+-------------------+
```

## 공간 타입 GEOMETRY 및 GEOGRAPHY {#typed-spatial}

:::tip[지원 시작 버전]
Doris 5.0.0부터 `GEOMETRY` 및 `GEOGRAPHY` 인수를 지원합니다.
:::

이 함수는 원본 ISO WKB를 `VARBINARY`로 반환합니다. 기본 WKB 도형 일곱 가지를 지원하며, Z 또는 M 좌표가 있는 값과 `EMPTY`도 입력할 수 있습니다. 입력이 `NULL`이면 `NULL`을 반환합니다. 자세한 내용은 [Iceberg 공간 타입](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)을 참조하세요.

반환된 바이트를 표시하려면 `HEX`를 사용하세요. 다음 예제에서는 WKB로 점 `(1, 2)`를 생성한 후 동일한 바이트를 다시 읽습니다.

```sql
SELECT HEX(ST_AsBinary(ST_GeometryFromWKBTyped(
    '0101000000000000000000F03F0000000000000040'
))) AS wkb_hex;
```

```text
0101000000000000000000F03F0000000000000040
```
