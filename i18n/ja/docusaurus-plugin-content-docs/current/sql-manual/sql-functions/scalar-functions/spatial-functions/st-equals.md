---
{
    "title": "ST_EQUALS",
    "language": "ja",
    "description": "二つの点の位置、二本の線の経路、または二つのポリゴンが覆う領域が一致するかを判定します。"
}
---

## 説明 {#description}

点どうしは位置、線どうしは経路、ポリゴンどうしは覆う領域を比較します。線の向きを反転したり、既存の弧上に頂点を追加したりしても経路は変わりません。ポリゴンのリングの始点や向き、または WKB のバイト順を変更しても、等しいと判定されます。

:::tip[対応バージョン]
Doris 5.0.0
:::

## 構文 {#syntax}

```sql
ST_EQUALS(<a>, <b>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<a>`, `<b>` | デフォルトの型 `GEOGRAPHY('OGC:CRS84', 'spherical')` の点、線、またはポリゴン。座標には経度と緯度（XY）のみを指定します。`EMPTY` の図形はエラーになります。 |

## 戻り値 {#return-value}

図形が等しければ `true`、それ以外は `false` を返します。点と線のように種類が異なる図形では `false` を返します。どちらかの引数が `NULL` の場合、結果は `NULL` です。

## 例 {#example}

点 `(180, 0)` と `(-180, 0)` は、反子午線上の同じ位置を表します。

```sql
SELECT ST_Equals(
    ST_GeogFromWKB('010100000000000000008066400000000000000000'),
    ST_GeogFromWKB('010100000000000000008066c00000000000000000')
) AS same_point;
```

```text
true
```

関連項目：[Iceberg の空間型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-spatial-types)。
