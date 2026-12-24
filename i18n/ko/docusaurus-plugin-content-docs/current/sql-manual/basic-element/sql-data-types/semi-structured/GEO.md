---
{
    "title": "GEO",
    "language": "ko",
    "description": "지리 공간 타입은 데이터베이스에서 지리 공간 데이터를 저장하고 처리하는 데 사용하는 특수 데이터 타입입니다."
}
---

:::info
이 페이지에서는 도형을 `STRING` 또는 `VARCHAR` 값으로 저장하는 공간 함수를 설명합니다. Doris 5.0.0부터는 Iceberg v3 Parquet 테이블에서 네이티브 `GEOMETRY` 및 `GEOGRAPHY` 열도 사용할 수 있습니다. 자세한 내용은 [Iceberg v3 공간 타입](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)을 참조하세요.
:::

지리 공간 타입은 데이터베이스에서 지리 공간 데이터를 저장하고 처리하는 데 사용하는 특수 데이터 타입입니다. 점, 선, 다각형과 같은 기하 객체를 표현할 수 있으며, 주요 용도는 다음과 같습니다.
- 경도와 위도 등의 지리적 위치 정보를 저장합니다.
- 거리 계산, 영역 포함 여부와 교차 여부 판정 등 공간 쿼리를 지원합니다.
- 버퍼 분석, 경로 계획 등 지리 공간 분석을 수행합니다.

지리 정보 시스템은 지도 서비스, 물류 배차, 위치 기반 소셜 네트워킹, 기상 모니터링 등에서 널리 사용됩니다. 대량의 공간 데이터를 효율적으로 저장하고 지연 시간이 짧은 공간 연산을 지원하는 것이 핵심 요구 사항입니다.


## 핵심 인코딩 기술 {#core-encoding-technologies}
### S2 Geometry 라이브러리 {#s2-geometry-library}
S2 Geometry는 Google에서 개발한 구면 기하 인코딩 시스템입니다. 구면을 평면에 투영하여 전 지구의 지리 공간 데이터를 효율적으로 인덱싱합니다.

#### 핵심 원리 {#core-principles}
- 구면 투영은 지구의 구면을 정육면체의 6개 면에 투영하여 3차원 구면 데이터를 2차원 평면 데이터로 변환합니다.
- 계층형 격자에서는 각 면을 사각형 셀로 재귀적으로 나눕니다. 각 셀을 다시 4개의 더 작은 하위 셀로 나눌 수 있으며, 정밀도가 서로 다른 30개 레벨의 계층을 이룹니다. 레벨이 높을수록 셀 면적이 작아지고 정밀도가 높아집니다.
- 64비트 인코딩은 각 셀에 고유한 64비트 ID를 할당합니다. 이 ID로 공간상의 위치를 빠르게 찾고 공간 관계를 판정할 수 있습니다.
- 힐베르트 공간 채움 곡선으로 셀을 인코딩하면 공간적으로 인접한 셀에 연속된 ID가 할당되어 범위 쿼리 성능이 향상됩니다.

#### 장점 {#advantages}
- 30개 레벨에 걸쳐 전 지구 범위(레벨 0)에서 센티미터 단위(레벨 30)까지 정밀도가 단계적으로 높아져 다양한 용도의 요구 사항을 충족합니다.
- 대륙이나 국가를 아우르는 지역 분석 등 대규모 공간 쿼리에서도 성능 저하가 크지 않아 전 지구 범위 쿼리에 적합합니다.
- 복잡한 기하 연산을 수행하지 않고도 셀 ID로 포함 및 교차 등의 공간 관계를 빠르게 판정할 수 있습니다.


### GeoHash 인코딩 {#geohash-encoding}
GeoHash는 등거리 원통 도법을 기반으로 하는 지오코딩 방식입니다. 경도와 위도를 문자열로 변환하여 공간 인덱싱을 구현합니다.

#### 핵심 원리 {#core-principles-1}
- 평면 투영은 지구의 구면을 평면으로 근사하고 경도와 위도를 각각 이등분하여 영역을 재귀적으로 나눕니다.
- 사각형 격자는 지표면을 정밀도가 서로 다른 직사각형 셀로 나눕니다. 문자열 길이(최대 12자)가 정밀도를 결정하며, 문자가 하나 늘어날 때마다 정밀도가 약 10배 높아집니다.
- Z 순서 곡선 인코딩은 경도와 위도의 이진 비트를 번갈아 취해 Z 순서 곡선을 구성하고 2차원 좌표를 1차원 문자열로 변환합니다.

#### 특징 {#features}
- 문자열 접두사가 일치하는지 확인하여 인접 영역을 빠르게 쿼리할 수 있습니다. 예를 들어 접두사가 같은 GeoHash 코드는 공간적으로 인접한 영역에 해당합니다.
- 제약 사항
  - 정밀도 레벨이 최대 12개로 제한되고 레벨 사이의 정밀도 차이가 커서 높은 정밀도로 세밀하게 나누기 어렵습니다.
  - Z 순서 곡선의 불연속 구간에서는 공간적으로 인접한 영역의 코드가 이어지지 않을 수 있어 범위 쿼리의 정확도에 영향을 줍니다.
  - 전 지구 범위를 쿼리할 때 흩어진 셀을 많이 스캔해야 하므로 대규모 쿼리의 성능이 떨어집니다.


### 종합 비교 및 선택 {#comprehensive-comparison-and-selection}
Doris는 S2 Geometry 라이브러리와 GeoHash의 특성을 비교한 결과, 지리 공간 처리를 위한 서드파티 라이브러리로 S2 Geometry를 선택했습니다. 주요 이유는 다음과 같습니다.
- S2의 계층형 격자 설계는 전 지구 범위의 대규모 공간 분석에 더 적합합니다. GeoHash는 여러 지역을 아우르는 쿼리에서 성능 병목이 발생합니다.
- S2는 30개 레벨에 걸쳐 전 지구 범위에서 센티미터 단위까지 정밀도를 단계적으로 높일 수 있어 GeoHash의 12개 레벨보다 다양한 정밀도 요구 사항을 충족합니다.
- 힐베르트 곡선은 Z 순서 곡선보다 공간 연속성이 높아 범위 쿼리에서 중복 연산을 줄일 수 있습니다.


## WKT 소개 {#introduction-to-wkt}
WKT(Well-Known Text)는 지리 공간 데이터를 표현하는 표준 텍스트 형식입니다.

### 정의 {#definition}
- 텍스트 문자열로 기하 객체의 구조와 좌표를 표현합니다.
- 사람이 읽고 편집하기 쉬워 수동 입력이나 간단한 데이터 교환에 적합합니다.

### 구문 구조 {#syntax-structure}
- 기본 형식은 GeometryType(CoordinateValues)입니다.
- 대표적인 기하 타입은 다음과 같습니다.
  - 점(Point)은 POINT(longitude, latitude) 형식입니다.  
    예를 들어 POINT(112.46, 45.23)는 한 점의 경도와 위도를 나타냅니다.
  - 선(LineString)은 LINESTRING(point1, point2) 형식입니다.
    예를 들어 LINESTRING(0 0, 1 1)은 두 점을 잇는 선분을 나타냅니다.
  - 다각형(Polygon)의 예는 POLYGON ((0 0, 10 0, 10 10, 0 10, 0 0))입니다.


## WKB 소개 {#introduction-to-wkb}
WKB(Well-Known Binary)는 지리 공간 데이터를 표현하는 표준 바이너리 형식입니다.

### 정의 {#definition-1}
- 기하 객체를 바이너리로 인코딩하므로 WKT보다 크기가 작고 효율적입니다.
- 컴퓨터 내부 저장과 전송에 최적화되어 있어 공간을 절약하고 빠르게 파싱할 수 있습니다.

### 인코딩 구조 {#encoding-structure}
WKB는 다음 요소로 구성됩니다.
- 바이트 순서(1바이트)
  - 0x00은 빅 엔디언(네트워크 바이트 순서)입니다.
  - 0x01은 리틀 엔디언(Intel/AMD 아키텍처에서 일반적으로 사용)입니다.
- 기하 타입(4바이트 정수)
  - 1은 점(Point)입니다.
  - 2는 선(LineString)입니다.
  - 3은 다각형(Polygon)입니다.
  - ... (기타 타입)
- 좌표 값
  - 점(Point)은 x, y(또는 x, y, z)로 구성됩니다.
  - 선(LineString)은 point1의 좌표, point2의 좌표로 구성됩니다.
  - 다각형(Polygon)은 point1의 좌표, point2의 좌표 등으로 구성됩니다.

#### 예제 {#example}
```sql
    01 01 00 00 00 00 00 00 00 00 F0 3F 00 00 00 00 00 00 00 40
    └─┘ └─┘ └───────────────┘ └───────────────┘
    │   │         │               │
    Little Endian Point type     x=1.0           y=2.0
```

## GeoPoint 타입 {#geopoint-type}
1. STRING 또는 VARCHAR로 WKT 형식 저장

```sql
CREATE TABLE simple_point (  id INT,  wkt STRING) ;
INSERT INTO simple_point VALUES(1,'POINT(121.4737 31.2304)');

create table simple_point(id int, wkt VARCHAR(255));
INSERT INTO simple_point VALUES(1,'POINT(121.4737 31.2304)');
```


WKT 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_geometryfromtext(wkt)) from simple_point;
+-------------------------------------+
| st_astext(st_geometryfromtext(wkt)) |
+-------------------------------------+
| POINT (121.4737 31.2304)            |
+-------------------------------------+
```

2. WKB 형식으로 저장

```sql
CREATE TABLE simple_point (  id INT,  wkb STRING) ;
INSERT INTO simple_point VALUES(1,'\x01010000005f07ce19515e5e4097ff907efb3a3f40');

create table simple_point(id int, wkb VARCHAR(255));
INSERT INTO simple_point VALUES(1,'\x01010000005f07ce19515e5e4097ff907efb3a3f40');

```

WKB 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_geometryfromwkb(wkb)) from simple_point;
+------------------------------------+
| st_astext(st_geometryfromwkb(wkb)) |
+------------------------------------+
| POINT (121.4737 31.2304)           |
+------------------------------------+
```

3. 부동 소수점 수로 좌표 저장(x는 위도, y는 경도)

```sql
CREATE TABLE simple_point_double (id INT,x DOUBLE,y DOUBLE) 
INSERT INTO simple_point_double VALUES(0,1,2);
```


부동 소수점 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_point(x,y)) from simple_point_double;
+--------------------------+
| st_astext(st_point(x,y)) |
+--------------------------+
| POINT (1 2)              |
+--------------------------+
```


## GeoLine 타입 {#geoline-type}

1. STRING 또는 VARCHAR로 WKT 형식 저장

```sql
CREATE TABLE simple_line (  id INT,  wkt STRING)
INSERT INTO simple_line VALUES(1,'LINESTRING(116.4074 39.9042, 121.4737 31.2304)');

CREATE TABLE simple_line (  id INT,  wkt VARCHAR(255))
INSERT INTO simple_line VALUES(1,'LINESTRING(116.4074 39.9042, 121.4737 31.2304)');
```


WKT 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_linefromtext(wkt)) from simple_line;
+-------------------------------------------------+
| st_astext(st_linefromtext(wkt))                 |
+-------------------------------------------------+
| LINESTRING (116.4074 39.9042, 121.4737 31.2304) |
+-------------------------------------------------+
```

2. WKB 형식으로 저장

```sql
CREATE TABLE simple_line (  id INT,  wkb STRING)
INSERT INTO simple_line VALUES(1,'\x010200000002000000fc1873d7121a5d4088855ad3bcf343405f07ce19515e5e4097ff907efb3a3f40');

CREATE TABLE simple_line (  id INT,  wkb VARCHAR(255))
INSERT INTO simple_line VALUES(1,'\x010200000002000000fc1873d7121a5d4088855ad3bcf343405f07ce19515e5e4097ff907efb3a3f40');
```

WKB 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_geometryfromwkb(wkb)) from simple_line;
+-------------------------------------------------+
| st_astext(st_geometryfromwkb(wkb))              |
+-------------------------------------------------+
| LINESTRING (116.4074 39.9042, 121.4737 31.2304) |
+-------------------------------------------------+
```

## GeoPolygon 타입 {#geopolygon-type}

1. STRING 또는 VARCHAR로 WKT 형식 저장

```sql
CREATE TABLE simple_polygon (  id INT,  wkt STRING)
INSERT INTO simple_polygon VALUES(1,'POLYGON((0 0, 0 10, 10 10, 10 0, 0 0))');

CREATE TABLE simple_polygon (  id INT,  wkt VARCHAR(255))
INSERT INTO simple_polygon VALUES(1,'POLYGON((0 0, 0 10, 10 10, 10 0, 0 0))');
```

WKT 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_polygon(wkt)) from simple_polygon;
+------------------------------------------+
| st_astext(st_polygon(wkt))               |
+------------------------------------------+
| POLYGON ((10 0, 10 10, 0 10, 0 0, 10 0)) |
+------------------------------------------+
```

2. WKB 형식으로 저장

```sql
CREATE TABLE simple_polygon_wkb (  id INT,  wkb STRING)
INSERT INTO simple_polygon_wkb VALUES(1,'\x010300000001000000050000000000000000002440000000000000000000000000000024400000000000002440000000000000000000000000000024400000000000000000000000000000000000000000000024400000000000000000');

CREATE TABLE simple_polygon_wkb (  id INT,  wkb VARCHAR(255))
INSERT INTO simple_polygon_wkb VALUES(1,'\x010300000001000000050000000000000000002440000000000000000000000000000024400000000000002440000000000000000000000000000024400000000000000000000000000000000000000000000024400000000000000000');
```
WKB 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_geometryfromwkb(wkb)) from simple_polygon_wkb;
+------------------------------------------+
| st_astext(st_geometryfromwkb(wkb))       |
+------------------------------------------+
| POLYGON ((10 0, 10 10, 0 10, 0 0, 10 0)) |
+------------------------------------------+
```

## GeoMultiPolygon 타입 {#geomultipolygon-type}


1. STRING 또는 VARCHAR로 WKT 형식 저장

```sql
CREATE TABLE simple_multipolygon (  id INT,  wkt STRING)
INSERT INTO simple_multipolygon VALUES(1,'MULTIPOLYGON(((0 0, 0 10, 10 10, 10 0, 0 0)),((20 20, 20 30, 30 30, 30 20, 20 20)))');

CREATE TABLE simple_multipolygon (  id INT,  wkt VARCHAR(255))
INSERT INTO simple_multipolygon VALUES(1,'MULTIPOLYGON(((0 0, 0 10, 10 10, 10 0, 0 0)),  -- 第一个多边形((20 20, 20 30, 30 30, 30 20, 20 20))  -- 第二个多边形)');

```


WKT 형식으로 저장한 데이터 쿼리

```sql
select st_astext(st_geometryfromtext(wkt)) from simple_multipolygon;
+----------------------------------------------------------------------------------------+
| st_astext(st_geometryfromtext(wkt))                                                    |
+----------------------------------------------------------------------------------------+
| MULTIPOLYGON (((10 0, 10 10, 0 10, 0 0, 10 0)), ((30 20, 30 30, 20 30, 20 20, 30 20))) |
+----------------------------------------------------------------------------------------+
```
GeoMultiPolygon의 WKB 형식 변환은 아직 지원되지 않습니다.

## GeoCircle 타입 {#geocircle-type}

부동 소수점 수로 중심 좌표와 반지름 저장
원은 WKB와 WKT 형식으로 표현할 수 없으므로 중심 좌표(x, y)와 반지름(R)을 각각 저장하려면 부동 소수점 수가 세 개 필요합니다.

```sql
create table simple_circle(id int, X double,Y double, R double)
INSERT INTO simple_circle VALUES(1,1.0,1.0,2);
```
원 데이터 쿼리

```sql
select st_astext(st_circle(X,Y,R)) from simple_circle;
+-----------------------------+
| st_astext(st_circle(X,Y,R)) |
+-----------------------------+
| CIRCLE ((1 1), 2)           |
+-----------------------------+
```

## 제약 사항 {#constraints}
### 인덱스 {#index}
Doris는 이 페이지의 예제처럼 문자열 열에 저장한 WKT 또는 WKB 값에 대한 공간 인덱스를 지원하지 않습니다.

WKT를 GEO 출력으로 변환할 때는 13자리 정밀도까지만 보장됩니다.

```sql
mysql> SELECT ST_AsText(ST_GeometryFromText("POINT (1 3.1415926535897223)"));
+----------------------------------------------------------------+
| ST_AsText(ST_GeometryFromText("POINT (1 3.1415926535897223)")) |
+----------------------------------------------------------------+
| POINT (1 3.14159265358972)                                     |
+----------------------------------------------------------------+
```


바이너리 데이터를 GEO 출력으로 변환할 때는 13자리 정밀도까지만 보장됩니다.

```sql
mysql> select ST_AsText(ST_GeomFromWKB(ST_AsBinary(ST_Point(24.7,3.141592653589793))));
+--------------------------------------------------------------------------+
| ST_AsText(ST_GeomFromWKB(ST_AsBinary(ST_Point(24.7,3.141592653589793)))) |
+--------------------------------------------------------------------------+
| POINT (24.7 3.1415926535898)                                             |
+--------------------------------------------------------------------------+
```



## Doris의 GEO 타입 활용 예 {#common-uses-and-methods-of-geo-types-in-doris}
### 지구상 두 점 사이의 거리 계산 {#calculating-distance-between-two-points-on-earth}

베이징에서 상하이까지의 거리
베이징의 좌표는 (116.4074, 39.9042)이고 상하이의 좌표는 (121.4737, 31.2304)입니다.

```sql
select ST_DISTANCE_SPHERE(116.4074, 39.9042, 121.4737, 31.2304);
+----------------------------------------------------------+
| ST_DISTANCE_SPHERE(116.4074, 39.9042, 121.4737, 31.2304) |
+----------------------------------------------------------+
|                                       1067311.8461903075 |
+----------------------------------------------------------+
```


![베이징에서 상하이까지의 거리](/images/BeijingToShanghai.png)


베이징에서 뉴욕까지의 거리
베이징의 좌표는 (116.4074, 39.9042)이고 뉴욕의 좌표는 (-74.0060, 40.7128)입니다.

```sql
select ST_DISTANCE_SPHERE(116.4074, 39.9042, -74.0060, 40.7128);
+----------------------------------------------------------+
| ST_DISTANCE_SPHERE(116.4074, 39.9042, -74.0060, 40.7128) |
+----------------------------------------------------------+
|                                       10989107.361809434 |
+----------------------------------------------------------+
```

![베이징에서 뉴욕까지의 거리](/images/BeijingToNewyork.png)


### 지구 구면에 있는 영역의 면적 계산 {#calculating-area-of-a-region-on-the-earths-sphere}

뉴욕의 면적 추정
뉴욕의 경계를 다각형으로 근사한 뒤 면적을 계산합니다.

```sql
SELECT ST_AREA_SQUARE_KM(
  ST_GeomFromText('POLYGON((
      -74.2591 40.9155, 
      -73.8726 40.9147, 
      -73.7004 40.7506, 
      -73.9442 40.5840, 
      -74.0817 40.6437, 
      -74.1502 40.6110, 
      -74.0984 40.6550, 
      -74.0431 40.7290, 
      -74.0136 40.7903, 
      -73.9352 40.8448, 
      -74.2591 40.9155
    ))'));
    
+-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| ST_AREA_SQUARE_KM(  ST_GeomFromText('POLYGON((-74.2591 40.9155, -73.8726 40.9147, -73.7004 40.7506, -73.9442 40.5840, -74.0817 40.6437,-74.1502 40.6110,-74.0984 40.6550,-74.0431 40.7290,-74.0136 40.7903,  -73.9352 40.8448, -74.2591 40.9155))'  )) |
+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
|                                                                                                                                                                                                                                      744.3806189617659 |
+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

![다각형으로 근사한 뉴욕의 경계](/images/Newyork.png)
