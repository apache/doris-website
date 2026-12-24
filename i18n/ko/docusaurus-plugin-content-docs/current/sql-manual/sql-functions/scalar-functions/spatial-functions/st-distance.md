---
{
    "title": "ST_DISTANCE",
    "language": "ko",
    "description": "두 기하 객체 사이의 구면상 최단 거리를 미터 단위로 계산합니다."
}
---

## 설명 {#description}

아래 설명과 예제에서는 공간 생성자 함수가 문자열로 인코딩해 반환하는 값을 사용합니다. 네이티브 공간 타입의 사용법은 [네이티브 GEOGRAPHY](#typed-geography)를 참조하세요.

두 기하 객체 사이의 구면상 최단 거리를 미터 단위로 계산합니다. 이 함수는 지구를 구로 모델링하여 거리를 계산합니다.

`ST_DISTANCE_SPHERE`는 경도와 위도 좌표를 받습니다. `ST_DISTANCE`는 점, 선, 다각형, 원 등의 기하 객체를 매개변수로 받아 두 객체의 경계 사이의 최단 거리를 계산합니다. 두 도형이 교차하면 0을 반환합니다. 서로 접하거나 한 도형이 다른 도형을 포함하는 경우도 교차로 봅니다.

## 구문 {#syntax}

```sql
ST_DISTANCE( <shape1>, <shape2> )
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| :--- | :--- |
| `<shape1>` | 첫 번째 기하 객체입니다. Point, Line, Polygon, Circle, MultiPolygon을 지원합니다. |
| `<shape2>` | 두 번째 기하 객체입니다. Point, Line, Polygon, Circle, MultiPolygon을 지원합니다. |

## 반환값 {#return-value}

두 기하 객체의 경계 사이의 구면상 최단 거리를 미터 단위로 반환합니다. 반환 타입은 DOUBLE입니다.

`ST_DISTANCE`는 다음과 같은 특수한 경우를 처리합니다.

- 입력 매개변수 중 하나라도 `NULL`이면 `NULL`을 반환합니다.
- 입력 매개변수 중 하나라도 유효한 기하 객체로 파싱할 수 없으면 `NULL`을 반환합니다.
- 두 기하 객체가 교차하거나 한 객체가 다른 객체를 포함하면 `0.0`을 반환합니다.
- 지원하는 기하 타입은 `POINT`, `LINESTRING`, `POLYGON`, `CIRCLE`, `MULTIPOLYGON`입니다.

## 예제 {#example}

**두 점 사이의 거리**
```sql
-- Calculate the distance between two points with a 1-degree longitude difference on the equator
SELECT ST_DISTANCE(ST_GeometryFromText('POINT(0 0)'), ST_GeometryFromText('POINT(1 0)'));
```
```text
+------------------------------------------------------------------------------------+
| ST_DISTANCE(ST_GeometryFromText('POINT(0 0)'), ST_GeometryFromText('POINT(1 0)')) |
+------------------------------------------------------------------------------------+
|                                                                  111195.1011774839 |
+------------------------------------------------------------------------------------+
```

**점과 선 사이의 거리**
```sql
-- Calculate the shortest distance from a point to a line
SELECT ST_DISTANCE(ST_GeometryFromText('POINT(2 2)'), ST_GeometryFromText('LINESTRING(0 0, 10 0)'));
```
```text
+----------------------------------------------------------------------------------------------+
| ST_DISTANCE(ST_GeometryFromText('POINT(2 2)'), ST_GeometryFromText('LINESTRING(0 0, 10 0)')) |
+----------------------------------------------------------------------------------------------+
|                                                                            222390.2023549678 |
+----------------------------------------------------------------------------------------------+
```

**다각형과 원이 교차하는 경우(거리 0)**
```sql
-- Circle intersects polygon; the center is outside but the circle covers part of the polygon's boundary
SELECT ST_DISTANCE(
    ST_GeometryFromText('POLYGON ((-0.00045 -0.00045, 0.00045 -0.00045, 0.00045 0.00045, -0.00045 0.00045, -0.00045 -0.00045))'),
    ST_Circle(0.0006, 0, 50)
);
```
```text
+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| ST_DISTANCE(
    ST_GeometryFromText('POLYGON ((-0.00045 -0.00045, 0.00045 -0.00045, 0.00045 0.00045, -0.00045 0.00045, -0.00045 -0.00045))'),
    ST_Circle(0.0006, 0, 50)
) |
+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
|                                                                                                                                                                             0 |
+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

**유효하지 않은 매개변수(NULL 반환)**
```sql
-- Invalid WKT string
SELECT ST_DISTANCE(ST_GeometryFromText('NOT_A_GEOMETRY'), ST_GeometryFromText('POINT(1 1)'));
```
```text
+---------------------------------------------------------------------------------------+
| ST_DISTANCE(ST_GeometryFromText('NOT_A_GEOMETRY'), ST_GeometryFromText('POINT(1 1)')) |
+---------------------------------------------------------------------------------------+
|                                                                                  NULL |
+---------------------------------------------------------------------------------------+
```

**NULL 매개변수**
```sql
SELECT ST_DISTANCE(NULL, ST_GeometryFromText('POINT(1 1)'));
```
```text
+------------------------------------------------------+
| ST_DISTANCE(NULL, ST_GeometryFromText('POINT(1 1)')) |
+------------------------------------------------------+
|                                                 NULL |
+------------------------------------------------------+
```

## 네이티브 GEOGRAPHY {#typed-geography}

:::tip[지원 버전]
Doris 5.0.0부터 `GEOGRAPHY` 인수를 지원합니다.
:::

이 함수는 `GEOGRAPHY('OGC:CRS84', 'spherical')` 타입의 XY 점(Point), 선(LineString), 다각형(Polygon) 값을 받습니다. 구면상 최단 거리를 미터 단위의 `DOUBLE` 값으로 반환합니다. `EMPTY`를 전달하면 오류가 발생합니다. 두 인수 중 하나라도 `NULL`이면 결과는 `NULL`입니다.

입력이 선이나 다각형인 경우, 거리가 영에 가깝고 원래 좌표만으로 두 도형의 교차 여부를 확실히 판단할 수 없으면 정밀도 오류가 발생할 수 있습니다. 거리를 영으로 반환하려면 두 도형이 교차한다는 사실이 확인되어야 합니다. 자세한 내용은 [공간 계산 규칙](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-functions)을 참조하세요.

이 예제는 적도에서 경도가 한 도 차이 나는 두 점 사이의 거리를 계산하고 미터 단위로 반올림합니다.

```sql
SELECT CAST(ROUND(ST_Distance(
    ST_GeogFromWKB('010100000000000000000000000000000000000000'),
    ST_GeogFromWKB('0101000000000000000000f03f0000000000000000')
)) AS BIGINT) AS distance_m;
```

```text
111195
```
