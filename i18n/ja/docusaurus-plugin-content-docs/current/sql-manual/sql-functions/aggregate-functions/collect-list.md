---
{
    "title": "COLLECT_LIST",
    "language": "ja",
    "description": "列のすべての値を配列にまとめる集約関数です。"
}
---

## 説明 {#description}

列のすべての値を配列にまとめる集約関数です。

## 別名 {#alias}

- GROUP_ARRAY

## 構文 {#syntax}

```sql
COLLECT_LIST(<expr> [,<max_size>])
```

## パラメータ {#parameters}

| パラメータ | 説明 |
| -- | -- |
| `<expr>` | 配列に格納する値を決める式です。対応する型は Bool、TinyInt、SmallInt、Integer、BigInt、LargeInt、Float、Double、Decimal、Date、Datetime、TimestampNs、Timestamptz、IPV4、IPV6、UUID、String、Array、Map、Struct です。 |
| `<max_size>` | 結果の配列の要素数を最大 max_size 個に制限するオプションのパラメータです。対応する型は Integer です。 |

## 戻り値 {#return-value}

NULL 以外のすべての値を含む ARRAY 型の値を返します。グループ内に有効なデータがない場合は、空の配列を返します。

返される配列の要素の順序は保証されません。結果を並べ替えるには `array_sort` を使用します。ただし、`max_size` を指定した場合は、並べ替えてもどの要素が残るかは保証されません。以下は考えられる出力の一例です。結果を並べ替えても、どの要素が残るかは決まりません。

## 例 {#example}

```sql
-- setup
CREATE TABLE collect_list_test (
	k1 INT,
	k2 INT,
	k3 STRING
) DISTRIBUTED BY HASH(k1) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO collect_list_test VALUES (1, 10, 'a'), (1, 20, 'b'), (1, 30, 'c'), (2, 100, 'x'), (2, 200, 'y'), (3, NULL, NULL);
```

```sql
select collect_list(k1),collect_list(k1,3) from collect_list_test;
```

```text
+--------------------+--------------------+
| collect_list(k1)   | collect_list(k1,3) |
+--------------------+--------------------+
| [1, 1, 1, 2, 2, 3] | [1, 1, 1]          |
+--------------------+--------------------+
```

```sql
select k1,collect_list(k2),collect_list(k3,1) from collect_list_test group by k1 order by k1;
```

```text
+------+------------------+--------------------+
| k1   | collect_list(k2) | collect_list(k3,1) |
+------+------------------+--------------------+
|    1 | [10, 20, 30]     | ["a"]              |
|    2 | [100, 200]       | ["x"]              |
|    3 | []               | []                 |
+------+------------------+--------------------+
```

入力に NULL しか含まれない場合は、空の配列を返します。

```sql
SELECT COLLECT_LIST(CAST(NULL AS INT)) AS result;
```

```text
+--------+
| result |
+--------+
| []     |
+--------+
```
