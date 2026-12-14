---
{
    "title": "MAP_FILTER",
    "language": "ja",
    "description": "ラムダ式またはブール値の配列でマップの要素を絞り込みます。"
}
---

<version since="dev">

</version>

## 説明 {#description}

マップの要素を絞り込み、選択した要素だけを含むマップを返します。

ラムダ式を使う形式では、各要素のキーと値をラムダ式に渡し、要素ごとにブール式を評価します。ブール値の配列を使う形式では、配列内の位置に対応する要素を選択します。

## 構文 {#syntax}

```sql
MAP_FILTER((<key>, <value>) -> <predicate>, <map>)
MAP_FILTER(<map>, <filter_array>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<key>` | マップの要素のキーを表すラムダ引数。 |
| `<value>` | マップの要素の値を表すラムダ引数。 |
| `<predicate>` | 各要素に対して評価するブール式。結果が `TRUE` の要素を保持します。 |
| `<map>` | `MAP<K, V>` 型の式。 |
| `<filter_array>` | `ARRAY<BOOLEAN>` 型の式。各要素でマップの同じ位置の要素を選択します。配列の長さはマップの要素数と一致する必要があります。 |

## 戻り値 {#return-value}

選択した要素を含む `MAP<K, V>` を返します。

- ラムダ式を使う形式では、述語が `FALSE` または `NULL` を返した要素を取り除きます。
- ブール値の配列を使う形式では、`FALSE` または `NULL` に対応する要素を取り除きます。
- `<map>` が空の場合は、空のマップを返します。
- `<map>` が `NULL` の場合は、`NULL` を返します。
- ブール値の配列を使う形式で `<filter_array>` が `NULL` の場合は、`NULL` を返します。

## 例 {#examples}

```sql
SELECT map_filter((k, v) -> v >= 20, map(1, 10, 2, 20, 3, 30)) AS result;
```

```text
+--------------+
| result       |
+--------------+
| {2:20, 3:30} |
+--------------+
```

```sql
SELECT map_filter(
    (k, v) -> if(k = 1, CAST(NULL AS BOOLEAN), TRUE),
    map(1, 10, 2, 20)) AS result;
```

```text
+--------+
| result |
+--------+
| {2:20} |
+--------+
```

```sql
SELECT map_filter(map(1, 10, 2, 20), [TRUE, FALSE]) AS result;
```

```text
+--------+
| result |
+--------+
| {1:10} |
+--------+
```

```sql
SELECT map_filter((k, v) -> TRUE, CAST(NULL AS MAP<INT, INT>)) AS result;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```
