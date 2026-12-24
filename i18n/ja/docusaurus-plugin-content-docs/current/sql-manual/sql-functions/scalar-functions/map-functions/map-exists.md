---
{
    "title": "MAP_EXISTS",
    "language": "ja",
    "description": "マップに条件を満たす要素があるか判定します。"
}
---

<version since="dev">

</version>

## 説明 {#description}

マップの各要素のキーと値をラムダ式に渡し、指定した条件を満たす要素が少なくとも一つあるかを判定します。

## 構文 {#syntax}

```sql
MAP_EXISTS((<key>, <value>) -> <predicate>, <map>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<key>` | マップの要素のキーを表すラムダ引数。 |
| `<value>` | マップの要素の値を表すラムダ引数。 |
| `<predicate>` | マップの要素ごとに評価するブール式。 |
| `<map>` | `MAP<K, V>` 型の式。 |

## 戻り値 {#return-value}

`BOOLEAN` 値を返します。

- いずれかの要素で述語が `TRUE` を返すと、結果は `TRUE` になります。
- すべての要素で述語が `FALSE` を返す場合（空のマップを含む）、結果は `FALSE` になります。
- 結果が `NULL` になるのは、述語が `TRUE` を返す要素がなく、少なくとも一つの要素で `NULL` を返す場合です。
- `<map>` が `NULL` の場合は、`NULL` を返します。

## 例 {#examples}

```sql
SELECT map_exists((k, v) -> v = 20, map(1, 10, 2, 20)) AS result;
```

```text
+--------+
| result |
+--------+
|      1 |
+--------+
```

```sql
SELECT map_exists((k, v) -> v > 20, map(1, 10, 2, 20)) AS result;
```

```text
+--------+
| result |
+--------+
|      0 |
+--------+
```

```sql
SELECT map_exists((k, v) -> CAST(NULL AS BOOLEAN), map(1, 10)) AS result;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```

```sql
SELECT map_exists((k, v) -> v > 0, CAST(NULL AS MAP<INT, INT>)) AS result;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```
