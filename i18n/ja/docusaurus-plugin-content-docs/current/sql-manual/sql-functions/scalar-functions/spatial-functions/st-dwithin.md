---
{
    "title": "ST_DWITHIN",
    "language": "ja",
    "description": "二つの地理図形の球面上の最短距離が、メートル単位で指定したしきい値以下か判定します。"
}
---

## 説明 {#description}

二つの地理図形の球面上の最短距離が、指定したメートル数以内に収まるか判定します。

:::tip[対応バージョン]
Doris 5.0.0
:::

## 構文 {#syntax}

```sql
ST_DWITHIN(<a>, <b>, <distance_meters>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<a>`, `<b>` | デフォルトの型 `GEOGRAPHY('OGC:CRS84', 'spherical')` の点、線、またはポリゴン。座標には経度と緯度（XY）のみを指定します。`EMPTY` の図形はエラーになります。 |
| `<distance_meters>` | メートル単位の有限の非負数。Doris はこの値を DOUBLE に変換します。 |

## 戻り値 {#return-value}

BOOLEAN を返します。距離がしきい値以下なら `true`、それより大きければ `false` を返します。入力が NULL の場合は NULL を返します。入力が非 NULL の行でしきい値に負の値、NaN、または無限大を指定するとエラーになります。

どちらかの図形が線またはポリゴンで距離がゼロに近い場合、座標から図形が交差するか判定できなければ、Doris は精度エラーを返します。

## 例 {#example}

(0, 0) と (1, 0) の間の距離は 100 km を超え、200 km 以内です。

```sql
SELECT ST_DWithin(a, b, 100000) AS within_100_km,
       ST_DWithin(a, b, 200000) AS within_200_km
FROM (
    SELECT ST_GeogFromWKB('010100000000000000000000000000000000000000') AS a,
           ST_GeogFromWKB('0101000000000000000000f03f0000000000000000') AS b
) AS points;
```

```text
false  true
```

関連項目：[Iceberg の空間型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)。
