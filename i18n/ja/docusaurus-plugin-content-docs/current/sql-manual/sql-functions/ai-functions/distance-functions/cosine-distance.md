---
{
    "title": "COSINE_DISTANCE",
    "language": "ja",
    "description": "二つのベクトル間のコサイン距離を計算します（ベクトルの値は座標を表します）。"
}
---

## 説明 {#description}

二つのベクトル間のコサイン距離を計算します（ベクトルの値は座標を表します）。

## 構文 {#syntax}

```sql
COSINE_DISTANCE(<array1>, <array2>)
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| -- | -- |
| `<array1>` | 一つ目のベクトルです。配列の要素型として、TINYINT、SMALLINT、INT、BIGINT、LARGEINT、FLOAT、DOUBLE がサポートされています。空でない配列に `NULL` 要素を含めることはできません。4.2.1 以降では、配列自体が `NULL` または空配列（`[]`）でもかまいません。 |
| `<array2>` | 二つ目のベクトルです。配列の要素型として、TINYINT、SMALLINT、INT、BIGINT、LARGEINT、FLOAT、DOUBLE がサポートされています。空でない配列に `NULL` 要素を含めることはできません。4.2.1 以降では、配列自体が `NULL` または空配列（`[]`）でもかまいません。 |

両方の配列が空でない場合は、要素数が同じでなければなりません。

## 戻り値 {#return-value}

二つのベクトル間のコサイン距離を NULL 許容の `FLOAT` として返します。入力配列には以下の規則が適用されます。

- いずれかの配列自体が `NULL` または空配列（`[]`）の場合、結果は `NULL` になります。`NULL`/`NULL` と `[]`/`[]` の場合も同様です。
- 空でない配列に `NULL` 要素が含まれている場合は、エラーが発生します。もう一方の引数に `NULL` または `[]` を渡しても、その配列は無効のままです。
- 空でない二つの配列の要素数が異なる場合は、エラーが発生します。

4.2.1 以降では、戻り値は NULL を許容し、入力配列が `NULL` または空の場合は `NULL` を返します。4.2.1 より前のバージョンでは、戻り値の型は NULL を許容しない `FLOAT` です。入力配列が `NULL` の場合は、`First argument for function cosine_distance cannot be null` などのエラーが発生します。入力配列が空の場合は、もう一方の配列も空でなければ、要素数の不一致を示すエラーが発生します。

## 例 {#example}

```sql
SELECT COSINE_DISTANCE([1, 2], [2, 3]),COSINE_DISTANCE([3, 6], [4, 7]);
```

```text
+---------------------------------+---------------------------------+
| cosine_distance([1, 2], [2, 3]) | cosine_distance([3, 6], [4, 7]) |
+---------------------------------+---------------------------------+
|                     0.007722139 |                     0.001539648 |
+---------------------------------+---------------------------------+
```

入力配列に `NULL` 要素が含まれている場合、関数はエラーを返します。

```sql
SELECT COSINE_DISTANCE([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function cosine_distance cannot have null
```

4.2.1 以降では、空配列または `NULL` を入力すると `NULL` が返ります。

```sql
SELECT COSINE_DISTANCE(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       COSINE_DISTANCE(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
