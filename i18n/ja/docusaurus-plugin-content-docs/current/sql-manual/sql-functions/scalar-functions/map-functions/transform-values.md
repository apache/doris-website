---
{
    "title": "TRANSFORM_VALUES",
    "language": "ja",
    "description": "マップのすべての値を変換します。"
}
---

<version since="dev">

</version>

## 説明 {#description}

マップの各要素のキーと値をラムダ式に渡し、元のキーと変換した値から新しいマップを作成します。

## 構文 {#syntax}

```sql
TRANSFORM_VALUES((<key>, <value>) -> <new_value>, <map>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<key>` | マップの要素のキーを表すラムダ引数。 |
| `<value>` | マップの要素の値を表すラムダ引数。 |
| `<new_value>` | 結果のマップの値を生成する式。 |
| `<map>` | `MAP<K, V>` 型の式。 |

## 戻り値 {#return-value}

`MAP<K, V2>` を返します。`V2` はラムダ式の戻り値の型です。

- 入力マップのキーはそのまま保持されます。
- `<map>` が空の場合は、空のマップを返します。
- `<map>` が `NULL` の場合は、`NULL` を返します。
- ラムダ式が返した `NULL` 値も保持されます。

## 例 {#examples}

```sql
SELECT transform_values((k, v) -> v + k, map(1, 10, 2, 20)) AS result;
```

```text
+--------------+
| result       |
+--------------+
| {1:11, 2:22} |
+--------------+
```

```sql
SELECT transform_values(
    (k, v) -> if(k = 1, CAST(NULL AS INT), v),
    map(1, 10, 2, 20)) AS result;
```

```text
+----------------+
| result         |
+----------------+
| {1:null, 2:20} |
+----------------+
```

```sql
SELECT transform_values((k, v) -> v, CAST(NULL AS MAP<INT, INT>)) AS result;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```
