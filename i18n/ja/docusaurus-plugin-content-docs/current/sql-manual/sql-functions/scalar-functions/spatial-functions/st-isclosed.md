---
{
    "title": "ST_ISCLOSED",
    "language": "ja",
    "description": "LineString の始点と終点を比較し、閉じているかを判定します。"
}
---

<version since="dev">

</version>

## 説明 {#description}

`LINESTRING` が閉じているかを判定します。始点と終点が完全に一致する `LINESTRING` を閉じているとみなします。この関数は距離の許容誤差を使用しません。

## 構文 {#syntax}

```sql
ST_ISCLOSED( <shape> )
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| :--- | :--- |
| `<shape>` | エンコードされたジオメトリ値（`VARCHAR`）。`ST_GeometryFromText` や `ST_LineFromText` などの空間コンストラクタの戻り値を指定します。WKT テキストは事前にコンストラクタで変換してください。 |

## 戻り値 {#return-value}

次の BOOLEAN 値を返します。

- `true`：入力が有効な `LINESTRING` で、始点と終点が完全に一致する場合。
- `false`：入力が有効な `LINESTRING` で、始点と終点が異なる場合。
- `NULL`：入力が `NULL`、`LINESTRING` 以外、または有効なジオメトリとしてデコードできない場合。

SQL の出力では、`true` は `1`、`false` は `0` と表示されます。

## 例 {#example}

**閉じた LineString**

```sql
SELECT ST_IsClosed(
    ST_GeometryFromText('LINESTRING(0 0, 1 1, 0 0)')
) AS is_closed;
```

```text
+-----------+
| is_closed |
+-----------+
|         1 |
+-----------+
```

**開いた LineString**

```sql
SELECT ST_IsClosed(
    ST_GeometryFromText('LINESTRING(0 0, 1 1)')
) AS is_closed;
```

```text
+-----------+
| is_closed |
+-----------+
|         0 |
+-----------+
```

**NULL 入力**

```sql
SELECT ST_IsClosed(NULL) AS is_closed;
```

```text
+-----------+
| is_closed |
+-----------+
|      NULL |
+-----------+
```

**LineString 以外の入力**

```sql
SELECT ST_IsClosed(ST_Point(0, 0)) AS is_closed;
```

```text
+-----------+
| is_closed |
+-----------+
|      NULL |
+-----------+
```
