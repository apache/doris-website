---
{
    "title": "TRANSFORM_KEYS",
    "language": "ja",
    "description": "マップのすべてのキーを変換します。"
}
---

<version since="dev">

</version>

## 説明 {#description}

マップの各要素のキーと値をラムダ式に渡し、変換したキーと元の値から新しいマップを作成します。

## 構文 {#syntax}

```sql
TRANSFORM_KEYS((<key>, <value>) -> <new_key>, <map>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<key>` | マップの要素のキーを表すラムダ引数。 |
| `<value>` | マップの要素の値を表すラムダ引数。 |
| `<new_key>` | 結果のマップのキーを生成する式。MAP のキーに使用できる型である必要があります。 |
| `<map>` | `MAP<K, V>` 型の式。 |

## 戻り値 {#return-value}

`MAP<K2, V>` を返します。`K2` はラムダ式の戻り値の型です。

- 入力マップの値はそのまま保持されます。
- `<map>` が空の場合は、空のマップを返します。
- `<map>` が `NULL` の場合は、`NULL` を返します。
- ラムダ式が返した `NULL` キーも保持されます。
- 複数の要素が同じキーに変換された場合は、最後の要素の値が保持されます。

## 例 {#examples}

```sql
SELECT transform_keys((k, v) -> k + 10, map(1, 10, 2, 20)) AS result;
```

```text
+----------------+
| result         |
+----------------+
| {11:10, 12:20} |
+----------------+
```

```sql
SELECT transform_keys((k, v) -> 1, map(1, 10, 2, 20)) AS result;
```

```text
+--------+
| result |
+--------+
| {1:20} |
+--------+
```

```sql
SELECT transform_keys((k, v) -> k, CAST(NULL AS MAP<INT, INT>)) AS result;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```
