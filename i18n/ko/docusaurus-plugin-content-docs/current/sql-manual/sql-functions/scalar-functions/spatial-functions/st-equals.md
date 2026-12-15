---
{
    "title": "ST_EQUALS",
    "language": "ko",
    "description": "두 점이 같은 위치에 있는지, 두 선이 같은 경로를 따르는지, 또는 두 다각형이 같은 영역을 덮는지 확인합니다."
}
---

## 설명 {#description}

두 점의 위치, 두 선의 경로 또는 두 다각형이 덮는 영역을 비교합니다. 선의 방향을 뒤집거나 기존 호 위에 꼭짓점을 추가해도 경로는 그대로 유지됩니다. 다각형 링의 시작 꼭짓점이나 진행 방향을 바꾸거나 WKB의 바이트 순서를 바꿔도 비교 결과는 같습니다.

:::tip[지원 시작 버전]
Doris 5.0.0
:::

## 구문 {#syntax}

```sql
ST_EQUALS(<a>, <b>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| --- | --- |
| `<a>`, `<b>` | 기본 타입인 `GEOGRAPHY('OGC:CRS84', 'spherical')`의 점, 선 또는 다각형입니다. 좌표는 경도와 위도(XY)만 포함해야 합니다. 빈 도형(`EMPTY`)을 전달하면 오류가 발생합니다. |

## 반환값 {#return-value}

두 도형이 같으면 `true`를 반환하고, 그 외에는 `false`를 반환합니다. 점과 선처럼 종류가 다른 도형을 비교하면 `false`를 반환합니다. 인수 중 하나라도 `NULL`이면 `NULL`을 반환합니다.

## 예제 {#example}

두 점 `(180, 0)`과 `(-180, 0)`은 본초 자오선의 반대편 자오선 위에서 같은 위치를 나타냅니다.

```sql
SELECT ST_Equals(
    ST_GeogFromWKB('010100000000000000008066400000000000000000'),
    ST_GeogFromWKB('010100000000000000008066c00000000000000000')
) AS same_point;
```

```text
true
```

관련 내용은 [Iceberg 공간 타입](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)을 참조하세요.
