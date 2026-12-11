---
{
    "title": "MAP_APPLY",
    "language": "ja",
    "description": "マップのキーと値を変換します。"
}
---

<version since="dev">

</version>

## 説明 {#description}

マップの各要素にラムダ式を適用し、変換後のキーと値から新しいマップを作成します。ラムダ式は各要素のキーと値を受け取り、二つの式をペアで返します。最初の式が新しいキー、二番目の式が新しい値になります。

## 構文 {#syntax}

```sql
MAP_APPLY((<key>, <value>) -> (<new_key>, <new_value>), <map>)
MAP_APPLY((<key>, <value>) -> STRUCT(<new_key>, <new_value>), <map>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| --- | --- |
| `<key>` | マップの要素のキーを表すラムダ引数。 |
| `<value>` | マップの要素の値を表すラムダ引数。 |
| `<new_key>` | 結果のマップのキーを生成する式。MAP のキーに使用できる型である必要があります。 |
| `<new_value>` | 結果のマップの値を生成する式。 |
| `<map>` | `MAP<K, V>` 型の式。 |

## 戻り値 {#return-value}

`MAP<K2, V2>` を返します。`K2` と `V2` は、それぞれラムダ式が返す第一フィールドと第二フィールドの型です。

- `<map>` が空の場合は、空のマップを返します。
- `<map>` が `NULL` の場合は、`NULL` を返します。
- ラムダ式が返す `NULL` フィールドは、`NULL` のキーまたは値として保持されます。
- 複数の要素が同じキーに変換された場合は、最後の要素の値が保持されます。
- ラムダ式は、フィールドがちょうど二つの非 NULL 許容 `STRUCT` を返す必要があります。タプル構文 `(<new_key>, <new_value>)` は `STRUCT(<new_key>, <new_value>)` と同じ意味です。構造体自体が NULL 許容の場合、またはフィールド数が異なる場合は、解析エラーになります。

## 例 {#examples}

```sql
SELECT map_apply((k, v) -> (k + 10, v * 2), map(1, 10, 2, 20)) AS result;
```

```text
+------------------+
| result           |
+------------------+
| {11:20, 12:40}   |
+------------------+
```

```sql
SELECT map_apply((k, v) -> (1, v), map(1, 10, 2, 20)) AS result;
```

```text
+--------+
| result |
+--------+
| {1:20} |
+--------+
```

```sql
SELECT map_apply((k, v) -> (k, v), CAST(NULL AS MAP<INT, INT>)) AS result;
```

```text
+--------+
| result |
+--------+
| NULL   |
+--------+
```
