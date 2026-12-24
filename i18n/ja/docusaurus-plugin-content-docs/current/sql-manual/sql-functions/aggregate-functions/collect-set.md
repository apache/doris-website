---
{
    "title": "COLLECT_SET",
    "language": "ja",
    "description": "指定した列の値を集約して重複を取り除き、一意な値をすべて含む集合型の結果を返す集約関数です。"
}
---

## 説明 {#description}

指定した列の値を集約して重複を取り除き、一意な値をすべて含む集合型の結果を返す集約関数です。

## 別名 {#alias}

- GROUP_UNIQ_ARRAY

## 構文 {#syntax}

```sql
COLLECT_SET(<expr> [,<max_size>])
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| -- | -- |
| `<expr>` | 配列に格納する値を決める式です。対応する型は Bool、TinyInt、SmallInt、Integer、BigInt、LargeInt、Float、Double、Decimal、Date、Datetime、TimestampNs、Timestamptz、IPV4、IPV6、UUID、String、Array、Map、Struct です。 |
| `<max_size>` | 結果の配列の要素数を最大 max_size に制限するオプションのパラメータです。対応する型は Integer です。 |

## 戻り値 {#return-value}

NULL 以外のすべての値を重複なしで含む ARRAY 型の値を返します。グループ内に有効なデータがない場合は、空の配列を返します。

返される配列の要素の順序は保証されません。結果をソートするには `array_sort` を使用します。ただし、`max_size` を指定した場合、ソートしてもどの要素が残るかは保証されません。以下に出力の一例を示します。結果のソートによって、どの要素が残るかが決まるわけではありません。

## 使用例 {#example}

```sql
-- setup
CREATE TABLE collect_set_test (
	k1 INT,
	k2 INT,
	k3 STRING
) DISTRIBUTED BY HASH(k1) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO collect_set_test VALUES (1, 10, 'a'), (1, 20, 'b'), (1, 10, 'a'), (2, 100, 'x'), (2, 200, 'y'), (3, NULL, NULL);
```

```sql
select collect_set(k1),collect_set(k1,2) from collect_set_test;
```

```text
+-----------------+-------------------+
| collect_set(k1) | collect_set(k1,2) |
+-----------------+-------------------+
| [2, 1, 3]       | [2, 1]            |
+-----------------+-------------------+
```

```sql
select k1,collect_set(k2),collect_set(k3,1) from collect_set_test group by k1 order by k1;
```

```text
+------+-----------------+-------------------+
| k1   | collect_set(k2) | collect_set(k3,1) |
+------+-----------------+-------------------+
|    1 | [20, 10]        | ["a"]             |
|    2 | [200, 100]      | ["x"]             |
|    3 | []              | []                |
+------+-----------------+-------------------+
```

入力に NULL しか含まれない場合は、空の配列を返します。

```sql
SELECT COLLECT_SET(CAST(NULL AS INT)) AS result;
```

```text
+--------+
| result |
+--------+
| []     |
+--------+
```
