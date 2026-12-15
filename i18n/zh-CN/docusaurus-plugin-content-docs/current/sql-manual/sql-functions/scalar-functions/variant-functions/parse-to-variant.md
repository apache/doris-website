---
{
    "title": "PARSE_TO_VARIANT",
    "language": "zh-CN",
    "description": "PARSE_TO_VARIANT 将 JSON 文本或 JSON/JSONB 表达式中的完整 JSON 值解析为带类型信息的 VARIANT，并说明输入、返回值、错误行为与示例。"
}
---

## 功能

`PARSE_TO_VARIANT` 将一个完整 JSON 值解析为 `VARIANT`，支持 JSON 对象、数组、字符串、数字、布尔值和 JSON 字面量 `null`。该函数自 Doris 4.1.4 起支持。本页描述的是 Doris 5.0.0 及之后版本中的行为；[返回值](#返回值)中的解析错误自 Doris 4.2.0 版本起适用。

## 语法

```sql
PARSE_TO_VARIANT(<json_value>)
```

## 参数

| 参数 | 说明 |
| --- | --- |
| `<json_value>` | 包含一个完整 JSON 值的 `CHAR`、`VARCHAR` 或 `STRING` 表达式，也可以是 `JSON`/`JSONB` 表达式。JSON/JSONB 输入会先转换为 JSON 文本，再解析为 VARIANT。 |

## 返回值

返回 `VARIANT` 值。

- 输入为 SQL `NULL` 时返回 SQL `NULL`。
- 输入为 JSON 字面量 `null` 时返回 VARIANT `null`，它与 SQL `NULL` 不同。
- JSON 格式错误、输入为空 SQL 字符串 `''`，或数值超出解析器支持范围时，查询失败。
- 同一对象中有重复 key、key 超过 `variant_max_json_key_length` 字节（BE 配置，默认 255）、嵌套超过 128 层或 UTF-8 无效时，查询也会失败。
- 用 `PARSE_TO_VARIANT('{}')` 得到空对象，用 `PARSE_TO_VARIANT('""')` 得到空字符串值。

:::info 版本说明
上述解析错误自 Doris 4.2.0 版本起适用。在 4.2.x 中，只有 FE 配置 `enable_variant_v2` 为 `true` 时才完整适用。4.2.0 之前，非法 JSON 文本（包括含超范围数值的 JSON）会作为 VARIANT 字符串返回，只有 BE 配置 `variant_throw_exeception_on_invalid_json`（已在 4.2.0 中移除）为 `true` 时才会使查询失败。输入为空字符串时返回空对象 `{}`。
:::

## 示例

解析 JSON 文本：

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"id": 42, "tags": ["doris", "sql"]}')
           AS STRING
       ) AS value;
```

```text
+----------------------------------+
| value                            |
+----------------------------------+
| {"id":42,"tags":["doris","sql"]} |
+----------------------------------+
```

解析 JSON/JSONB 表达式：

```sql
SELECT CAST(
           PARSE_TO_VARIANT(CAST('{"id": 42}' AS JSON))
           AS STRING
       ) AS value;
```

```text
+-----------+
| value     |
+-----------+
| {"id":42} |
+-----------+
```

提取值并 CAST 为具体 SQL 类型：

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"user": {"id": 42}}')['user']['id']
           AS BIGINT
       ) AS user_id;
```

```text
+---------+
| user_id |
+---------+
|      42 |
+---------+
```

SQL `NULL` 仍返回 SQL `NULL`：

```sql
SELECT PARSE_TO_VARIANT(NULL) IS NULL AS is_sql_null;
```

```text
+-------------+
| is_sql_null |
+-------------+
|           1 |
+-------------+
```

下面分别解析空 JSON 对象和内容为空的 JSON 字符串。

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{}')) AS object_type,
       LENGTH(CAST(PARSE_TO_VARIANT('""') AS STRING)) AS string_length;
```

```text
+-------------+---------------+
| object_type | string_length |
+-------------+---------------+
| object      |             0 |
+-------------+---------------+
```

重复 key 会报错：

```sql
SELECT PARSE_TO_VARIANT('{"id": 1, "id": 2}');
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = [INVALID_ARGUMENT]Parse json document failed at row 0, error: [INVALID_ARGUMENT]Duplicate Variant object key
```

## 使用说明

- 如果希望解析错误返回 SQL `NULL` 而不是使查询失败，请使用 [TRY_PARSE_TO_VARIANT](./try-parse-to-variant.md)。
- `PARSE_TO_VARIANT` 会显式解析 JSON。相比之下，`CAST(string AS VARIANT)` 以及通过 `INSERT` 把字符串写入 VARIANT 列，都会把输入保留为 VARIANT 字符串，不解析 JSON。用 `INSERT` 写入 JSON 文本时，请用 `PARSE_TO_VARIANT` 包裹。详见[写入数据](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#write-data)与[其他类型 CAST 为 VARIANT](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#cast-to-variant)。
