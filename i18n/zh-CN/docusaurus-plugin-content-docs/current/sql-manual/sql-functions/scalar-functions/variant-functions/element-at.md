---
{
    "title": "ELEMENT_AT",
    "language": "zh-CN",
    "description": "按下标、键或字段名读取 ARRAY、MAP、STRUCT、VARIANT 或 FILE 中的值。"
}
---

## 描述 {#功能}

`ELEMENT_AT` 按下标、键或字段名提取值。容器为 NULL 时返回 NULL。

## 语法

```sql
ELEMENT_AT(<container>, <key_or_index>)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<container>` | ARRAY、MAP、STRUCT、VARIANT 或 FILE 类型的表达式。 |
| `<key_or_index>` | ARRAY 使用整数下标。MAP 使用与键类型匹配的表达式。STRUCT 使用常量整数位置或常量字段名。VARIANT 对象使用字符串键，VARIANT 数组自 5.0.0 起支持整数下标。FILE 使用常量字段名。 |

## 返回值

- ARRAY 和 MAP 返回对应元素或值，越界或键不存在时返回 NULL。MAP 可以包含 NULL 键，此时传入 NULL 键可取到对应的值。
- STRUCT 返回字段的原始类型。位置从 1 开始，字段名不区分大小写。位置越界或字段名不存在时会报错。
- VARIANT 返回选中的 VARIANT 子值。键不存在、下标为 0 或越界、用字符串键访问数组、用整数下标访问对象或用键访问标量值时，均返回 NULL。
- 自 Doris 4.2.1 起，`ELEMENT_AT` 支持读取 [FILE](../../../basic-element/sql-data-types/data-type-overview.md#file-type) 类型的元数据。`uri`、`content_type` 和 `checksum` 返回 STRING，`offset` 和 `size` 返回 BIGINT。字段值缺失时返回 NULL。指定不存在的字段或 `inline` 会报错，读取内联内容请用 [FL_GET_BINARY](../binary-functions/fl-get-binary.md)。

## 使用说明

对于 ARRAY，`ELEMENT_AT(arr, i)` 等价于 `arr[i]`。下标从 1 开始，也可以用负数从末尾取值。`-1` 表示最后一个元素，`-2` 表示倒数第二个。

对于 `VARIANT`，在查询中计算出的值里，值为 JSON `null` 的成员会返回 VARIANT `null`，它不是 SQL `NULL`；表中不会存储数组之外、值为 `null` 的对象成员，因此对从表中读取的数据做同样的访问会返回 SQL `NULL`。参见 [NULL 语义](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#null-semantics)。

## 示例

数组下标与方括号写法等价。越界时返回 NULL。

```sql
SELECT ELEMENT_AT(arr, 2), arr[-1], ELEMENT_AT(arr, 0)
FROM (SELECT [1, 2, 3] AS arr) AS t;
```

```text
2  3  NULL
```

读取 MAP 中存在和不存在的键。

```sql
SELECT ELEMENT_AT(MAP('a', 1, 'b', 2), 'a'), ELEMENT_AT(MAP('a', 1), 'c');
```

```text
1  NULL
```

按位置和字段名读取 STRUCT，等价于 `STRUCT_ELEMENT`。

```sql
SELECT ELEMENT_AT(NAMED_STRUCT('name', 'Jack', 'id', 1728923), 1),
       ELEMENT_AT(NAMED_STRUCT('name', 'Jack', 'id', 1728923), 'id');
```

```text
Jack  1728923
```

按字段名读取 VARIANT。

```sql
SELECT ELEMENT_AT(PARSE_TO_VARIANT('{"a": 1, "b": 2}'), 'a');
```

```text
1
```

自 5.0.0 起，VARIANT 数组也支持从 1 开始的正数下标和从末尾倒数的负数下标。

```sql
SELECT ELEMENT_AT(v, 1), ELEMENT_AT(v, 2), ELEMENT_AT(v, -1)
FROM (SELECT PARSE_TO_VARIANT('[10, 20, 30]') AS v) AS t;
```

```text
10  20  30
```

4.1.6 / 4.2.0 起，容器为未指定类型的 NULL 时也会返回 NULL。

```sql
SELECT ELEMENT_AT(NULL, 1), ELEMENT_AT(NULL, 'k');
```

```text
NULL  NULL
```

以下示例需要 Doris 5.0.0 或更高版本。当前开发版尚不支持读取 Paimon BLOB。

读取 [Paimon BLOB 示例](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) 中 `blob_demo` 表的描述符，获取每行内容的字节数。

```sql
SELECT id, ELEMENT_AT(image, 'size') AS bytes
FROM blob_demo@options('blob-as-descriptor'='true')
ORDER BY id;
```

```text
id  bytes
1   NULL
2   0
3   4
```
