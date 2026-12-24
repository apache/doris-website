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
| `<key_or_index>` | ARRAY 使用整数下标。MAP 使用与键类型匹配的表达式。STRUCT 使用常量整数位置或常量字段名。VARIANT 使用字段名或数组下标。FILE 使用常量字段名。 |

## 返回值

- ARRAY 和 MAP 返回对应元素或值，越界或键不存在时返回 NULL。MAP 可以包含 NULL 键，此时传入 NULL 键可取到对应的值。
- STRUCT 返回字段的原始类型。位置从 1 开始，字段名不区分大小写。位置越界或字段名不存在时会报错。
- VARIANT 返回选中的 VARIANT 子值，路径不存在时返回 NULL。
- 自 Doris 4.2.1 起，`ELEMENT_AT` 支持读取 [FILE](../../../basic-element/sql-data-types/data-type-overview.md#file-type) 类型的元数据。`uri`、`content_type` 和 `checksum` 返回 VARCHAR，`offset` 和 `size` 返回 BIGINT。字段值缺失时返回 NULL。指定不存在的字段或 `inline` 会报错，读取内联内容请用 [FL_GET_BINARY](../binary-functions/fl-get-binary.md)。

## 使用说明

对于 ARRAY，`ELEMENT_AT(arr, i)` 等价于 `arr[i]`。下标从 1 开始，也可以用负数从末尾取值。`-1` 表示最后一个元素，`-2` 表示倒数第二个。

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
SELECT ELEMENT_AT(CAST('{"a": 1, "b": 2}' AS VARIANT), 'a');
```

```text
1
```

4.1.6 / 4.2.0 起，容器为未指定类型的 NULL 时也会返回 NULL。

```sql
SELECT ELEMENT_AT(NULL, 1), ELEMENT_AT(NULL, 'k');
```

```text
NULL  NULL
```

以下示例需要 Doris 5.0.0 或更高版本。读取 [Paimon BLOB 示例](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) 中 `blob_demo` 表的描述符，获取每行内容的字节数。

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
