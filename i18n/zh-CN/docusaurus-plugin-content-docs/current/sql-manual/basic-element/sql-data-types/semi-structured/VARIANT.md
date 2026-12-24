---
{
    "title": "VARIANT",
    "language": "zh-CN",
    "description": "VARIANT 用于存储半结构化 JSON 数据。本页是 VARIANT 的参考文档，涵盖写入与解析、CAST、NULL 语义、比较与排序、Schema Template、ALTER TABLE、属性、索引和限制。"
}
---

## 描述 {#overview}

VARIANT 类型用于存储半结构化 JSON 数据，可以包含对象、数组、字符串、数值、布尔值和 `null`。写入时，Doris 会推断每个 JSON 路径的类型，并对高频路径执行子列列式提取（Subcolumnization），把它们存成独立的列式子列。查询这些路径时只读取所需的子列。

:::tip 为什么使用 VARIANT
如果文档结构会持续变化，但查询仍集中在少数热点路径上，`VARIANT` 的优势主要体现在三点：

- 热点路径会参与子列列式提取（Subcolumnization），因此能直接受益于列存性能、文件裁剪和向量化计算。
- 关键路径可以建立路径级索引，支持全文检索，同时继续受益于 Doris 的稀疏索引裁剪能力。
- 面向宽列场景的存储优化，让万级子列规模的自动子列列式提取（Subcolumnization）保持可用。若参与子列列式提取（Subcolumnization）的路径接近 10000，对硬件要求会明显提高，通常应优先评估 DOC mode。

如果你还在决定默认模式、Sparse、DOC mode 还是 Schema Template，建议先阅读 [VARIANT 使用与配置指南](./variant-workload-guide.md)。本页提供写入与解析、类型规则、CAST、NULL 与比较语义、ALTER、索引、限制和配置的参考。
:::

:::info 版本说明
本页描述 Doris 5.0.0 及之后版本中的 VARIANT。与 Doris 4.x 相比，最容易影响已有 SQL 的差异有：

- `INSERT` 会把字符串作为 VARIANT 字符串写入，不再按 JSON 解析，从 `s3()`、`hdfs()` 等表函数执行 `INSERT INTO ... SELECT` 也是如此。用 `INSERT` 写入 JSON 文本时请使用 `PARSE_TO_VARIANT`；Stream Load 等导入作业仍会解析 JSON。
- 整个 VARIANT 值支持 `GROUP BY`、`DISTINCT` 和集合运算；两个 VARIANT 值之间可以用 `=`、`!=`、`<=>` 比较，也可以作为 Join 键、`ORDER BY` 键和窗口键。4.2.0 已在 Variant V2 执行路径上支持这些操作，开发版无需额外启用 V2。
- `VARIANT_TYPE` 返回单个类型名称（如 `object`），不再返回从路径到类型的映射。
- VARIANT 数组可以用整数下标访问，下标从 1 开始。

Doris 4.x 的行为请参阅本页的 4.x 版本。
:::

## 快速上手 {#quick-start}

```sql
CREATE TABLE events (
    id BIGINT,
    v  VARIANT
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

-- INSERT 会把字符串字面量保留为 VARIANT 字符串，因此 JSON 文本需要显式解析。
INSERT INTO events VALUES
    (1, PARSE_TO_VARIANT('{"user": {"id": 42, "name": "alice"}, "tags": ["doris", "sql"], "score": 9.5}')),
    (2, PARSE_TO_VARIANT('{"user": {"id": 7, "name": "bob"}, "score": 3}'));

SELECT id,
       CAST(v['user']['name'] AS STRING) AS name,
       v['tags'][1] AS first_tag
FROM events
WHERE CAST(v['score'] AS DOUBLE) > 5;
```

```text
+------+-------+-----------+
| id   | name  | first_tag |
+------+-------+-----------+
|    1 | alice | doris     |
+------+-------+-----------+
```

- `v['user']['name']` 和 `v['tags'][1]` 返回 `VARIANT` 值。数组下标从 1 开始。
- 对路径做比较或计算之前，先把它 CAST 为具体类型。
- Stream Load 等导入作业会自动解析 JSON 文本。参见[写入数据](#write-data)。

## 定义 VARIANT 列 {#define-a-variant-column}

```sql
column_name VARIANT
column_name VARIANT< field_definition [, field_definition ...] >
column_name VARIANT< properties('key' = 'value' [, ...]) >
column_name VARIANT< field_definition [, ...], properties('key' = 'value' [, ...]) >

field_definition:
    [MATCH_NAME | MATCH_NAME_GLOB] 'path_or_pattern' : data_type [COMMENT 'comment']
```

- `field_definition` 列表就是 [Schema Template](#schema-template)，用于固定部分路径的存储类型。
- `properties(...)` 用于设置列级存储属性，参见[列属性](#column-properties)。
- VARIANT 列可以是 `NULL` 或 `NOT NULL`，默认值只能是 `NULL`。
- VARIANT 顶层列名不能包含点号（`.`），使用反引号引用也不允许，例如 `` `v.x` VARIANT `` 是非法列定义。此限制只针对列名，VARIANT 值中的 JSON 字段名可以包含点号。参见[保留 key 中的点号](#keep-dotted-keys-distinct)。

```sql
CREATE TABLE IF NOT EXISTS example_tbl (
    k BIGINT,
    v VARIANT<
        'id' : INT,             -- 路径 id 以 INT 存储
        'message*' : STRING,    -- 匹配 message* 的路径以 STRING 存储
        'tags*' : ARRAY<TEXT>,  -- 匹配 tags* 的路径以 ARRAY<TEXT> 存储
        properties('variant_max_subcolumns_count' = '2048')
    > NULL
)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

VARIANT 列在表中的使用范围：

| 用法 | 是否支持 | 说明 |
| --- | --- | --- |
| Duplicate Key、Unique Key、Aggregate Key 表的 Value 列 | 支持 | 在 Aggregate Key 表中，聚合类型必须是 `REPLACE` 或 `REPLACE_IF_NOT_NULL`。 |
| Key 列、分区列、分桶列 | 不支持 | |
| 在表结构中嵌套在其他类型内（`ARRAY<VARIANT>`、`MAP`、`STRUCT`） | 不支持 | 查询结果仍可以是 `ARRAY<VARIANT>`，例如 `COLLECT_LIST(v)` 的结果。 |
| 默认值 | 只能是 `NULL` | `DEFAULT '{}'` 等非 NULL 默认值会被拒绝。 |

## 写入数据 {#write-data}

`INSERT` 和 `CAST` 会把字符串保留为 VARIANT 字符串；`PARSE_TO_VARIANT`、`TRY_PARSE_TO_VARIANT` 以及 Stream Load 等导入作业会解析 JSON 文本。导入示例请参阅[导入 VARIANT 数据](../../../../data-operate/import/complex-types/variant.md)。

### 解析错误 {#parse-errors}

[PARSE_TO_VARIANT](../../../sql-functions/scalar-functions/variant-functions/parse-to-variant.md) 遇到解析错误会使查询失败。[TRY_PARSE_TO_VARIANT](../../../sql-functions/scalar-functions/variant-functions/try-parse-to-variant.md) 对解析失败的行返回 SQL `NULL`。Stream Load 等导入作业使用同一个 JSON 解析器，处理解析错误的方式与 `TRY_PARSE_TO_VARIANT` 相同：该值导入为 SQL `NULL`。`NOT NULL` 列如何处理这类行，参见[导入 VARIANT 数据](../../../../data-operate/import/complex-types/variant.md)。

| 输入 | `PARSE_TO_VARIANT` | `TRY_PARSE_TO_VARIANT` 与导入作业 |
| --- | --- | --- |
| 合法 JSON | 解析后的值 | 解析后的值 |
| SQL `NULL` | SQL `NULL` | SQL `NULL` |
| 空输入 `''` 或格式错误的 JSON，如 `'{"id":'` | 报错 | SQL `NULL` |
| 数值超出解析器支持范围的 JSON，如 `{"a": 1, "n": 100000000000000000000}` | 报错 | SQL `NULL` |
| 嵌套超过 128 层 | 报错 | SQL `NULL` |
| 对象 key 超过 `variant_max_json_key_length` 字节（BE 配置，默认 255） | 报错 | SQL `NULL` |
| 同一对象中有重复 key | 报错 | SQL `NULL` |
| 不是合法 UTF-8 的字符串 | 报错 | SQL `NULL` |

:::info 版本说明
上述规则自 Doris 4.2.0 版本起适用。在 4.2.x 中，只有 FE 配置 `enable_variant_v2` 为 `true` 时才完整适用。4.2.0 之前，非法 JSON 文本（包括含超范围数值的 JSON）保留为 VARIANT 字符串，空字符串变为空对象 `{}`。BE 配置 `variant_throw_exeception_on_invalid_json` 和 `variant_enable_duplicate_json_path_check` 可以改变这些规则，二者均已在 4.2.0 中移除。
:::

如需让含超范围整数的文档保持结构，可以先转换为 JSON：`CAST(CAST(text AS JSON) AS VARIANT)`。不超过 38 位的整数保持为精确的数值，更大但仍在 `LARGEINT` 范围内的整数变为字符串，再大的整数变为 `DOUBLE`。`PARSE_TO_VARIANT(CAST(text AS JSON))` 无法解决这个问题，因为它会重新解析 JSON 文本。

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{"id": 1}')) AS valid_json,    -- object
       TRY_PARSE_TO_VARIANT('{"id":') IS NULL     AS invalid_json,  -- 1
       VARIANT_TYPE(CAST('{"id": 1}' AS VARIANT))  AS string_cast;   -- string
```

### 写入后值的规范化 {#what-storage-keeps}

值写入表时会被规范化，读回的值可能与写入前计算出的值不同：

| 写入前 | 从表中读回 |
| --- | --- |
| 值为 JSON `null` 的对象成员，如 `{"a": null, "b": 1}` | 该成员被移除：`{"b":1}`；`v['a']` 返回 SQL `NULL`。 |
| 值为空对象或空数组的对象成员，以及按这些规则变空的对象，如 `{"a": {}, "b": [], "c": {"d": null}}` | 被移除：`{}` |
| 值为只含 `null` 元素的数组的对象成员，如 `{"p": [null, null], "q": 1}` | 可能被移除：`{"q":1}` |
| 数组内的值，如 `{"arr": [{"a": null}, {}, [], null]}` | 原样保留；`v['arr'][1]['a']` 是 VARIANT `null`。 |
| 根值为 JSON `null`，如 `PARSE_TO_VARIANT('null')` | 空对象 `{}` |
| 根值为空数组 `[]` 或空对象 `{}` | 保留 |
| 根值中的 `DATE`、`DATETIME` 值（如 `CAST(date_col AS VARIANT)`），以及所在路径上还有其他类型值的日期 | 以文本形式存储，读回时是字符串。只存日期的对象路径会保留日期类型。 |
| 同一路径上混有布尔值和数值 | 布尔值可能读回为 `1` 或 `0`，取决于同一次写入中值的先后顺序以及 Compaction |
| 含 `.` 的 key，如 `{"a.b": 1}` | 默认把点号当作路径分隔符，读回 `{"a":{"b":1}}`，`v['a.b']` 和 `v['a']['b']` 都返回 `1`。如果一个文档同时包含 key `a.b` 和 `a` 下的 key `b`，整条 INSERT 或整个导入作业都会失败。如需保留 key 中的点号，建表时设置表属性 `"variant_escape_dots_in_keys" = "true"`，参见[保留 key 中的点号](#keep-dotted-keys-distinct)。 |
| 对象 key | 按字节序返回 |

这些规则会受同一次写入的其他行以及 DOC mode 影响，因此不要依赖 `null` 值或空容器在写入后仍然保留。在 Schema Template 中声明过的路径会转换为声明的类型，参见 [Schema Template](#schema-template)。

### 保留 key 中的点号 {#keep-dotted-keys-distinct}

自 4.2.0 版本起，表属性 `variant_escape_dots_in_keys`（默认 `false`）会把含 `.` 的 key 作为一个完整的 key 存储，而不是拆成嵌套路径，作用于表中所有 VARIANT 列。这样，一个文档可以同时包含 key `a.b` 和 `a` 下的 key `b`：

```sql
CREATE TABLE dotted_keys (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1", "variant_escape_dots_in_keys" = "true");

INSERT INTO dotted_keys VALUES (1, PARSE_TO_VARIANT('{"a.b": 1, "a": {"b": 2}}'));

SELECT v,                         -- {"a":{"b":2},"a.b":1}
       v['a.b']    AS dotted,     -- 1
       v['a']['b'] AS nested      -- 2
FROM dotted_keys;
```

- 该属性只能在建表时设置：`CREATE TABLE`、CTAS，或创建异步物化视图时。`ALTER TABLE ... SET` 会拒绝该属性，在 VARIANT 列的 `properties(...)` 中设置也会被拒绝。
- CTAS 没有设置该属性时，只要查询用到的某张 OLAP 表启用了该属性，新表也会启用。异步物化视图沿用其含 VARIANT 列的 OLAP 基表的取值；这些基表的取值不一致，或显式指定的值与基表不同时，无法创建。
- 启用该属性的表，其 VARIANT 列不能开启 NestedGroup（`variant_enable_nested_group`）。
- Schema Template 路径、索引的 `field_pattern`，以及开启 `describe_extend_variant_column` 后 `DESC` 显示的路径，都使用 key 的存储形式：`%` 写作 `%25`，key 中的点号写作 `%2E`。例如，路径 `'a%2Eb'` 匹配 key `a.b`，路径 `'a.b'` 匹配 `a` 下的 `b`。
- 4.2.0 之前的版本无法读取这类表。请在所有 FE 和 BE 节点都升级后再创建，创建后不要降级到更早的版本。
- 在 4.2.x 中，只有 FE 配置 `enable_variant_v2` 和 `enable_variant_escape_dots_in_keys` 都为 `true` 时才能设置该属性。`enable_variant_escape_dots_in_keys` 为 `true` 期间，`CREATE TABLE` 和 CTAS 会为含 VARIANT 列的表启用该属性，除非语句中显式设置为 `false`。

当前开发版在普通建表时默认保留旧路径编码。需要区分键名时，显式设置 `variant_escape_dots_in_keys=true`，无需设置 4.2.x 的两项 FE 开关。存算分离部署还应先确认 Meta Service 支持该编码。已有表需要迁移时，请新建表并从保留原始键名的数据源重新导入。

方括号使用原始键名，`SEARCH` 的字段路径与 `field_pattern` 使用存储编码。例如，`v['a%2Eb']` 读取字面键 `a%2Eb`，对应的存储路径是 `a%252Eb`。

## 类型推断与类型冲突 {#type-inference-and-type-conflicts}

没有 Schema Template 时，Doris 在解析 JSON 时推断每个值的类型，`VARIANT_TYPE` 返回的就是这个类型：

| JSON 值 | 类型 |
| --- | --- |
| `BIGINT` 范围内的整数 | `tinyint`、`smallint`、`int` 或 `bigint` 中能容纳该值的最小类型 |
| 超出 `BIGINT` 范围、不超过 18446744073709551615 的整数 | `decimal` |
| 带小数部分或指数的数值 | `double` |
| 超出 [-2^63, 2^64 - 1] 的整数，或超出 `DOUBLE` 范围的数值 | 按解析错误处理，参见[解析错误](#parse-errors) |
| 字符串 | `string` |
| `true`、`false` | `bool` |
| `null` | `null` |
| 数组、对象 | `array`、`object` |

数据存储时，每个路径只有一种存储类型：

- 整数存为 `BIGINT`，需要时存为 `LARGEINT`；浮点数存为 `DOUBLE`，定点数存为 `DECIMAL`，字符串存为 `STRING`，布尔值存为 `BOOLEAN`，由标量组成的数组存为 `ARRAY<T>`。
- 对象数组、嵌套数组，以及值的类型不一致的路径（例如整数与浮点数、数值与字符串、标量与数组），存为 `JSONB`（`DESC` 中显示为 `json`）。元素类型冲突的数组存为 `ARRAY<JSONB>`。

```sql
{"a" : 12345678}
{"a" : "HelloWorld"}
-- a 存为 JSONB
```

`JSONB` 路径保留所有值，但失去类型化存储的能力：索引和基于类型的裁剪都不再作用于该路径。布尔值是一个特例：如果路径上的第一个值是布尔值、后续的值是数值，该路径可能按数值存储，布尔值读回为 `1` 或 `0`。需要稳定类型的路径，请在 Schema Template 中声明。

`VARIANT_TYPE` 报告的是每个值的类型，因此从 `BIGINT` 路径读出的整数仍可能是 `tinyint`。要查看每个路径的存储类型，请执行 `SET describe_extend_variant_column = true;` 后再执行 `DESC table_name;`，参见[查看子列与类型](#inspect-subcolumns-and-types)。

## 访问路径与输出 {#access-paths-and-output}

- `v['key']` 和 `v['a']['b']` 读取对象成员；`v['arr'][1]` 读取数组元素，下标从 1 开始，`-1` 表示最后一个元素。[ELEMENT_AT](../../../sql-functions/scalar-functions/variant-functions/element-at.md) 与之等价。
- 结果是 `VARIANT` 值。key 不存在、下标为 `0` 或越界、对数组使用字符串 key、对对象使用整数下标、对标量值使用 key，都返回 SQL `NULL`。
- 对于计算出的值或启用了 `variant_escape_dots_in_keys` 的表，`v['a.b']` 读取 key `a.b`，`v['a']['b']` 读取 `a` 下的 `b`。默认存储行为参见[写入后值的规范化](#what-storage-keeps)。
- 路径不会自动展开数组。对于 `{"a": [{"b": 1}]}`，`v['a']['b']` 返回 `NULL`，应写作 `v['a'][1]['b']`。

```sql
SELECT v['user']['id']      AS id,       -- 42
       v['tags'][-1]        AS last_tag, -- sql
       v['user']['missing'] AS missing   -- NULL
FROM events
WHERE id = 1;
```

常见写法是把路径 CAST 为查询需要的类型：

```sql
SELECT * FROM tbl WHERE ARRAY_CONTAINS(CAST(v['tags'] AS ARRAY<TEXT>), 'Doris');
SELECT * FROM tbl WHERE CAST(v['date'] AS DATE) = '2021-01-02';
SELECT * FROM tbl WHERE v['bool'];                -- 隐式 CAST 为 BOOLEAN
SELECT * FROM tbl WHERE v['str'] MATCH 'Doris';   -- 使用该路径上的倒排索引
```

读取整个 VARIANT 值会返回 JSON 文本。对象 key 按字节序输出，且不含空白，因此与输入文本并非按字节完全一致。字符串根值输出时不带引号。

```sql
CREATE TABLE variant_tbl (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO variant_tbl VALUES (1, PARSE_TO_VARIANT('{ "b": 2, "a": 1, "c": { "y": 20, "x": 10 } }'));

SELECT v FROM variant_tbl WHERE k = 1;
-- {"a":1,"b":2,"c":{"x":10,"y":20}}
```

## CAST {#cast}

### 其他类型 CAST 为 VARIANT {#cast-to-variant}

| 源类型 | 结果 |
| --- | --- |
| `CHAR`、`VARCHAR`、`STRING` | VARIANT 字符串，不解析 JSON 文本。字符串必须是合法的 UTF-8，否则 CAST 报错。 |
| `BOOLEAN` | 布尔值。 |
| `TINYINT`、`SMALLINT`、`INT`、`BIGINT` | 整数。 |
| `LARGEINT` | 定点数。绝对值超过 10^38 - 1 的值会变成字符串。 |
| `FLOAT`、`DOUBLE` | 浮点数。 |
| `DECIMALV2`、`DECIMAL(p, s)`（`p <= 38`） | 定点数。 |
| `DATE`、`DATETIME(p)`、`TIMESTAMP_NS` | 日期，或不带时区的时间戳。 |
| `IPV4`、`IPV6` | 字符串，内容为该值的文本形式。 |
| `JSON` / `JSONB` | 保持原结构。包含 VARIANT 无法表示的值（如 `DECIMAL256` 数值），或对象中有重复 key 时，CAST 报错。 |
| `ARRAY<T>` | 数组，逐个转换元素。`T` 必须是 `VARIANT` 或本表中的类型。 |
| `MAP`、`STRUCT`、`TIME`、`TIMESTAMPTZ`、`VARBINARY` 等其他类型 | 不支持，语句报错。 |

源值还必须是其类型的合法值，非法值会被拒绝，不会被自动修复。CAST 不会解析字符串：`CAST('{"id": 1}' AS VARIANT)` 得到字符串 `{"id": 1}`。需要解析 JSON 文本时请使用 `PARSE_TO_VARIANT`。

### VARIANT CAST 为其他类型 {#cast-from-variant}

| 目标类型 | 结果 |
| --- | --- |
| `BOOLEAN` | 布尔值保持不变；数值非零即为 `true`；字符串按 `CAST(string AS BOOLEAN)` 的规则转换。 |
| `TINYINT`、`SMALLINT`、`INT`、`BIGINT`、`LARGEINT` | 整数。定点数和浮点数的小数部分被截断（`1.5` 变为 `1`）；布尔值变为 `1` 或 `0`；`"123"` 这样的数字字符串会被转换。 |
| `FLOAT`、`DOUBLE`、`DECIMAL(p, s)` | 数值和数字字符串。`DECIMAL` 按 scale `s` 舍入。超出 `FLOAT` 范围的值变为 `Infinity`。 |
| `DATE`、`DATETIME(p)`、`TIMESTAMP_NS` | 日期时间值、日期时间格式的字符串，以及 `20240102` 这样的数值。 |
| `TIMESTAMPTZ(p)` | 日期时间值，以及日期时间格式的字符串。 |
| `IPV4`、`IPV6` | IP 地址格式的字符串。 |
| `CHAR`、`VARCHAR`、`STRING` | 字符串根值原样返回，不带引号；对象和数组返回 JSON 文本；其他标量按对应 SQL 类型的格式输出：布尔根值为 `1` 或 `0`，`DATETIME` 值带 6 位小数，`TIMESTAMP_NS` 值带 9 位小数。VARIANT `null` 返回字符串 `null`。 |
| `JSON` / `JSONB` | 保持原结构。没有 JSON 对应类型的值（如日期、时间戳）会变成 JSON 字符串；带时区的时间戳按会话时区格式化。 |
| `ARRAY<T>` | 按元素转换的数组，无法转换的元素变为 `NULL`。内容为 JSON 数组的字符串（如 `"[1, 2]"`）也会被转换。其他值返回 `NULL`。 |
| `MAP`、`STRUCT`、`TIME` 等其他类型 | 不支持，语句报错。 |

值无法转换为目标类型时返回 SQL `NULL`，开启 `enable_strict_cast` 时也是如此。例外是值的类型与目标类型之间根本没有转换，例如把数值 CAST 为 `TIMESTAMPTZ`、`IPV4`、`IPV6`，或把日期、时间戳 CAST 为 `BOOLEAN`：这时语句会报错。

```sql
SELECT CAST(PARSE_TO_VARIANT('"123"') AS INT)      AS from_string,   -- 123
       CAST(PARSE_TO_VARIANT('"abc"') AS INT)      AS not_a_number,  -- NULL
       CAST(PARSE_TO_VARIANT('1.5') AS INT)        AS truncated,     -- 1
       CAST(PARSE_TO_VARIANT('300') AS TINYINT)    AS overflow,      -- NULL
       CAST(PARSE_TO_VARIANT('{"a": 1}') AS INT)   AS from_object,   -- NULL
       CAST(PARSE_TO_VARIANT('[1, "2", null, "x"]') AS ARRAY<INT>) AS arr;  -- [1, 2, null, null]

SELECT CAST(PARSE_TO_VARIANT('true') AS STRING)        AS bool_root,     -- 1
       CAST(PARSE_TO_VARIANT('{"b": true}') AS STRING) AS object_text,   -- {"b":true}
       CAST(PARSE_TO_VARIANT('"abc"') AS STRING)       AS string_root,   -- abc
       CAST(PARSE_TO_VARIANT('null') AS STRING)        AS variant_null;  -- null
```

### Decimal 与日期时间值 {#decimal-and-datetime-values}

把以下类型转换为 VARIANT 时：

| Doris 类型 | 行为 |
| --- | --- |
| 旧版 `DECIMALV2` | 精确保留 precision 不超过 27、scale 不超过 9 的值。 |
| `DECIMAL(p, s)` | 精确保留 `1 <= p <= 38` 且 `0 <= s <= p` 的值；不支持 precision 超过 38 的 Decimal。 |
| `DATE` | 不含时间和时区的日历日期。 |
| `DATETIME(p)` | `0 <= p <= 6`，不做时区调整。 |
| `TIMESTAMP_NS` | 纳秒精度，不做时区调整；值必须在 TIMESTAMP_NS 取值范围内。 |
| `TIMESTAMPTZ(p)` | 不支持：既不能 CAST 为 VARIANT，也不能在 Schema Template 中声明。 |
| `TIME` | 不支持。 |

## NULL 语义 {#null-semantics}

VARIANT 中有两种 null：

- **SQL `NULL`** 表示没有值，它来自值为 `NULL` 的列、不存在的路径（如 `v['no_such_key']`）或失败的 CAST。
- **VARIANT `null`** 是一个值，即 JSON 字面量 `null`，例如 `PARSE_TO_VARIANT('null')` 或数组中的 `null` 元素。`VARIANT_TYPE` 对它返回 `null`。

| 操作 | SQL `NULL` | VARIANT `null` |
| --- | --- | --- |
| `v IS NULL` | `true` | `false` |
| `COALESCE(v, x)`、`IFNULL(v, x)`，`x` 为 VARIANT | 返回 `x` | 返回该 VARIANT `null` |
| `COUNT(v)` | 不计入 | 计入 |
| `GROUP BY v`、`DISTINCT` | 所有 SQL `NULL` 归为一组 | 所有 VARIANT `null` 归为另一组 |
| `v = x`、等值 Join | 不会匹配 | 与另一个 VARIANT `null` 匹配 |
| `ORDER BY v` | 由 `NULLS FIRST` 或 `NULLS LAST` 决定位置 | 升序时排在其他所有非 NULL 值之前 |
| `CAST(v AS STRING)` | SQL `NULL` | 字符串 `null` |

值写入表后，数组之外、值为 `null` 的对象成员会被移除，读取时返回 SQL `NULL`；根值 `null` 读回为 `{}`（参见[写入后值的规范化](#what-storage-keeps)）。因此对于已存储的数据，`v['a'] IS NULL` 无法区分成员不存在和成员为 `null`。

### 空对象与空字符串 {#empty-objects-and-empty-strings}

用 `PARSE_TO_VARIANT('{}')` 写入空对象后，`CAST(v AS STRING)` 返回长度为 2 的字符串 `'{}'`。直接写入字符串字面量 `'{}'` 的转换结果相同，可以用 `VARIANT_TYPE(v)` 区分 `object` 和 `string`。用 `INSERT` 写入 SQL 字符串 `''` 时，存储的是长度为 0 的空 VARIANT 字符串；SQL `NULL` 转换后仍是 `NULL`。

空字符串不是合法的 JSON，因此解析时的处理不同：`PARSE_TO_VARIANT('')` 报错，`TRY_PARSE_TO_VARIANT('')` 返回 SQL `NULL`，导入作业把空字段导入为 SQL `NULL`。如需解析出空字符串值，请使用 `PARSE_TO_VARIANT('""')`。

```sql
CREATE TABLE variant_empty (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO variant_empty VALUES
    (1, PARSE_TO_VARIANT('{}')),
    (2, '{}'),
    (3, ''),
    (4, NULL);

SELECT k, CAST(v AS STRING) AS text, LENGTH(CAST(v AS STRING)) AS len, VARIANT_TYPE(v) AS type
FROM variant_empty
ORDER BY k;
```

```text
+------+------+------+--------+
| k    | text | len  | type   |
+------+------+------+--------+
|    1 | {}   |    2 | object |
|    2 | {}   |    2 | string |
|    3 |      |    0 | string |
|    4 | NULL | NULL | NULL   |
+------+------+------+--------+
```

## 比较、分组与排序 {#comparison-grouping-and-ordering}

VARIANT 值按逻辑值比较，而不是按文本或物理编码比较。相等判断、Hash（`GROUP BY`、`DISTINCT`、Join）和排序（`ORDER BY`、窗口键）使用同一套规则，因此相等的值一定落在同一分组，排序时也处于同一位次。

### 支持的操作 {#supported-operations}

| 对 VARIANT 值的操作 | 支持情况 | 说明 |
| --- | --- | --- |
| 两个 VARIANT 值之间，或与 `NULL` 字面量之间的 `=`、`!=`、`<=>` | 支持 | 也包括子路径，如 `v['a'] = w['a']`。 |
| 等值 Join、Semi/Anti Join、`IN`/`NOT IN` 子查询 | 支持 | VARIANT Join 键不会生成 Runtime Filter。 |
| `GROUP BY`、`DISTINCT`、`COUNT(DISTINCT ...)`、`UNION`、`INTERSECT`、`EXCEPT` | 支持 | |
| `ORDER BY`、`ORDER BY ... LIMIT` | 支持 | |
| 窗口函数的 `PARTITION BY` 与 `ORDER BY` | 支持 | |
| `COUNT(v)`、`COLLECT_LIST(v)`、`ARRAY_AGG(v)` | 支持 | |
| `IF`、`CASE`、`IFNULL`、`COALESCE` | 支持 | 把 VARIANT 与其他类型混用时，VARIANT 值会被转换为另一侧的类型（另一侧为整数时是 `DECIMAL(38, 9)`），无法转换的值变为 `NULL`。 |
| `CAST(v AS ARRAY<VARIANT>)`、`EXPLODE_VARIANT_ARRAY`，以及对 `ARRAY<VARIANT>` 使用 `EXPLODE`、`EXPLODE_OUTER` | 支持 | |
| VARIANT 值之间的 `<`、`<=`、`>`、`>=`、`BETWEEN` | 不支持 | 请先 CAST 为具体类型。 |
| 整个 VARIANT 值与非 VARIANT 值比较，如 `v = 1` | 不支持 | 子路径会被隐式转换：`v['a'] = 1` 可以执行。 |
| 包含 VARIANT 值的 `IN` 列表，如 `v IN (PARSE_TO_VARIANT('1'))` | 不支持 | 由非 VARIANT 值组成的 `v IN ('a', 'b')` 可以通过隐式转换执行。 |
| `MIN`、`MAX` | 不支持 | 请先 CAST 子路径。 |
| 以 VARIANT 作为参数的 `ARRAY(...)`、`MAP(...)`、`NAMED_STRUCT(...)` | 不支持 | |

### 相等规则 {#equality}

- **数值。** 整数、小数部分为零的定点数、值为整数的浮点数相等：`1`、`1.0`、`1.00` 是同一个值。定点数末尾的零不影响取值，`-0.0` 等于 `0`。带小数部分的定点数和浮点数永不相等：`DECIMAL 1.5` 不等于 `DOUBLE 1.5`。带小数部分的 JSON 数值解析为 `DOUBLE`；定点数来自 CAST、Schema Template 路径，以及超出 `BIGINT` 范围的整数。
- **不同种类的值永不相等。** 数值 `1`、字符串 `"1"` 和 `true` 是三个不同的值。`DATE` 不等于字符串 `"2024-01-01"`，不带时区的时间戳也不等于带时区的时间戳。
- **字符串** 只有字节完全相同时才相等，区分大小写。
- **对象** 在 key 集合相同且对应的值都相等时相等，与 key 的顺序无关。
- **数组** 在长度相同且对应位置的元素都相等时相等，元素顺序有影响。
- VARIANT `null` 等于另一个 VARIANT `null`；SQL `NULL` 遵循 SQL 规则。

```sql
SELECT PARSE_TO_VARIANT('1') = PARSE_TO_VARIANT('1.0')                             AS int_double,  -- 1
       PARSE_TO_VARIANT('1.5') = CAST(CAST(1.5 AS DECIMAL(10, 2)) AS VARIANT)       AS dbl_dec,     -- 0
       PARSE_TO_VARIANT('1') = PARSE_TO_VARIANT('"1"')                             AS num_str,     -- 0
       PARSE_TO_VARIANT('{"a": 1, "b": 2}') = PARSE_TO_VARIANT('{"b": 2, "a": 1}') AS obj,         -- 1
       PARSE_TO_VARIANT('[1, 2]') = PARSE_TO_VARIANT('[2, 1]')                     AS arr;         -- 0
```

### 排序规则 {#ordering}

对 VARIANT 值执行 `ORDER BY` 时使用统一的全序。不同种类的值先按种类排序：

```text
null < boolean < number < string < binary < date < timestamp with time zone
     < timestamp without time zone < time < UUID < object < array
```

binary、time 和 UUID 值无法通过 Doris 的 JSON 解析或 CAST 产生，只可能来自其他系统写入的 VARIANT 数据，例如带 VARIANT 列的 Parquet 文件。

同一种类内：

- **布尔值：** `false` 在 `true` 之前。
- **数值：** 整数（`INT`、`BIGINT` 等）、定点数（`DECIMAL`）和浮点数（`FLOAT`、`DOUBLE`）统一按数值大小排序。`INT 1`、`FLOAT/DOUBLE 1.0` 和 `DECIMAL 1.00` 相等，排序位置相同；定点数末尾的零不影响比较。数值相同且带非零小数部分时，定点数在前：`DECIMAL 1.5` 排在 `FLOAT/DOUBLE 1.5` 前面，两者作为 VARIANT 值不相等。浮点精度也会影响排序，例如 `DOUBLE 0.1` 略大于 `DECIMAL 0.1`。负无穷最小；正无穷和 NaN 最大，NaN 在正无穷之后。
- **字符串：** 按 UTF-8 字节排序。大写字母排在小写字母之前，`"10"` 排在 `"9"` 之前。
- **日期与时间戳：** 按时间先后。所有日期都排在所有时间戳之前。
- **对象：** 按 key 的顺序逐项比较：先比较最小的 key，再比较它的值，然后比较下一个 key，依此类推。一个对象的所有项是另一个对象的前缀时，前者排在前面，因此 `{"a":1}` < `{"a":1,"b":2}` < `{"b":0}`。
- **数组：** 逐个元素比较；前缀排在前面，因此 `[]` < `[null]` < `[1]` < `[1,2]`。

SQL `NULL` 的位置由 `NULLS FIRST` 或 `NULLS LAST` 决定。

```sql
SELECT v, VARIANT_TYPE(v) AS type
FROM (
    SELECT PARSE_TO_VARIANT('[1, 2]') AS v UNION ALL
    SELECT PARSE_TO_VARIANT('{"a": 1}')    UNION ALL
    SELECT PARSE_TO_VARIANT('"9"')         UNION ALL
    SELECT PARSE_TO_VARIANT('"10"')        UNION ALL
    SELECT PARSE_TO_VARIANT('10')          UNION ALL
    SELECT PARSE_TO_VARIANT('9.5')         UNION ALL
    SELECT PARSE_TO_VARIANT('true')        UNION ALL
    SELECT PARSE_TO_VARIANT('null')        UNION ALL
    SELECT NULL
) t
ORDER BY v;
```

```text
+---------+---------+
| v       | type    |
+---------+---------+
| NULL    | NULL    |
| null    | null    |
| true    | bool    |
| 9.5     | double  |
| 10      | tinyint |
| 10      | string  |
| 9       | string  |
| {"a":1} | object  |
| [1,2]   | array   |
+---------+---------+
```

### 按具体类型比较与按 VARIANT 比较 {#typed-comparison-and-variant-comparison}

比较采用 VARIANT 规则还是具体类型的规则，由操作数决定。假设路径 `a` 上有 `1`、`1.0`、`"1"` 三个值：

| 表达式 | 比较方式 | 结果 |
| --- | --- | --- |
| `v['a'] = 1` | 对 `v['a']` 隐式 CAST 后按 `DECIMAL(38, 9)` 比较 | 三个值都匹配 |
| `v['a'] = CAST(1 AS VARIANT)`、`v['a'] = w['a']` | VARIANT | 匹配 `1` 和 `1.0`，不匹配 `"1"` |
| `GROUP BY v['a']` | VARIANT | `1` 和 `1.0` 同组，`"1"` 另成一组 |
| `GROUP BY CAST(v['a'] AS STRING)` | `STRING` | 只有一组 `1` |
| `ORDER BY v['a']` | VARIANT | 先数值，后字符串 |
| `ORDER BY CAST(v['a'] AS INT)` | `INT` | 按数值排序；无法转换的值变为 `NULL` |

### 注意事项 {#notes}

- **代价。** VARIANT 键按逻辑值做 Hash 和比较。在一个 4400 万行的测试中，以 VARIANT 为键的 `GROUP BY`、排序和 Join，耗时是对 `CAST(v['path'] AS <type>)` 执行相同操作的 1.2 到 3.7 倍。路径类型确定时，请先 CAST。
- **结果以存储后的值为准。** [写入后值的规范化](#what-storage-keeps)发生在比较之前：原本为 `null` 的成员已经不存在；根值中的 `DATE` 按字符串比较；同一路径上与数值混在一起的布尔值可能读回为 `1` 或 `0`。类型重要的路径请在 Schema Template 中声明。
- **混合类型按种类排序，而不是按值排序。** 如果一个路径上既有数值又有数字字符串，`ORDER BY v['a']` 会把所有数值排在所有字符串之前，字符串之间再按字节排序。需要数值序或字典序时，请先 CAST 为同一类型。
- **看起来相同的值可能不同。** 在 `GROUP BY` 结果中，数值 `1` 与字符串 `"1"` 显示得完全一样，却是两个分组。可以用 `VARIANT_TYPE` 区分。
- 跨种类的排序由 Doris 定义，目的是保证结果确定。它不属于 JSON 标准，也可能与其他系统不同。
- VARIANT 值的内部 Hash 只用于执行，不是稳定的用户侧校验值。

## Schema Template {#schema-template}

Schema Template 用于声明部分路径的存储类型。只需声明需要稳定类型或路径级索引的关键路径，文档的其余部分仍保持动态。

```sql
CREATE TABLE test_var_schema (
    id BIGINT NOT NULL,
    v1 VARIANT<
        'large_int_val': LARGEINT,
        'string_val': STRING,
        'decimal_val': DECIMAL(38, 9),
        'datetime_val': DATETIME,
        'ip_val': IPV4
    > NULL
)
PROPERTIES ("replication_num" = "1");
```

模板字段可以使用以下类型：

- 数值：`TINYINT`、`SMALLINT`、`INT`、`BIGINT`、`LARGEINT`、`FLOAT`、`DOUBLE`，以及 `p <= 38` 的 `DECIMAL(p, s)`
- `STRING`（或 `TEXT`）
- `BOOLEAN`
- `DATE`、`DATETIME(p)`、`TIMESTAMP_NS`
- `IPV4`、`IPV6`
- `ARRAY<T>`，`T` 为以上类型之一（仅支持一维）

当前开发版本在建表时会检查模板字段和数组元素中的 `DECIMAL` 精度。超过 38 时，即使开启 `enable_decimal256` 也会报错 `Decimal256 is not supported in VARIANT templates`。例如，`DECIMAL(38, 2)` 可用，`DECIMAL(39, 2)` 和 `ARRAY<DECIMAL(76, 2)>` 会被拒绝。需要更高精度时，请将该字段单独存为 Decimal256 列。4.1.6 / 4.2.0 起，使用 VARIANT V2 的表也会执行这项检查。

### 写入模板路径 {#writing-to-template-paths}

在声明过的路径上，每个值都按非严格模式的 CAST 规则转换为声明类型。无法转换的值存为 `NULL`，读回时该路径不存在；这一行的其余部分照常写入。转换可能会改变值：

```sql
CREATE TABLE tpl_demo (
    k INT,
    v VARIANT<'id': INT, 'price': DECIMAL(10, 2), 'ts': DATETIME(3)>
)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO tpl_demo VALUES
    (1, PARSE_TO_VARIANT('{"id": "123", "price": 9.999, "ts": "2024-01-01 10:00:00.123456"}')),
    (2, PARSE_TO_VARIANT('{"id": "abc", "price": "x", "ts": "not a time"}')),
    (3, PARSE_TO_VARIANT('{"id": 1.7}'));

SELECT k, v FROM tpl_demo ORDER BY k;
```

```text
+------+------------------------------------------------------------+
| k    | v                                                          |
+------+------------------------------------------------------------+
|    1 | {"id":123,"price":10.00,"ts":"2024-01-01 10:00:00.123000"} |
|    2 | {}                                                         |
|    3 | {"id":1}                                                   |
+------+------------------------------------------------------------+
```

- `"123"` 变为 `123`，`1.7` 被截断为 `1`，`9.999` 被舍入为 `10.00`，时间戳保留声明的精度（毫秒）；其文本形式总是显示 6 位小数。
- `"abc"`、`"x"`、`"not a time"` 无法转换，因此被丢弃。
- 带小数部分的 JSON 数值在转换前会先解析为 `DOUBLE`，因此 `DECIMAL` 路径可能丢失精度。如需保留全部位数，请把这类值写成 JSON 字符串（参见 [FAQ](#faq)）。
- 日期和 IP 值必须写成 JSON 字符串：`{"date": 2020-01-01}` 与 `{"ip": 127.0.0.1}` 都不是合法 JSON，应写作 `{"date": "2020-01-01"}` 与 `{"ip": "127.0.0.1"}`。

:::caution
只有当值的 JSON 类型能够转换为声明类型时，才会进行转换。`IPV4` 或 `IPV6` 路径上出现 JSON 数值时，整次写入会失败。如果同一次写入在 `DATE`、`DATETIME`、`IPV4` 或 `IPV6` 路径上混有 JSON 字符串和数值，该路径上合法的值也可能被丢弃。这类路径的值请写成 JSON 字符串。
:::

### 读取模板路径 {#reading-template-paths}

即使路径已声明类型，`v['path']` 仍是 `VARIANT`，Doris 不会自动把它 CAST 为声明类型。需要声明类型时请显式 CAST；在过滤条件中也请 CAST 为声明类型，这样查询才能利用该路径上的 zone map 和索引：

```sql
SELECT CAST(v['ts'] AS DATETIME(3)) AS ts,       -- 2024-01-01 10:00:00.123
       CAST(v['ts'] AS STRING)      AS ts_text,  -- 2024-01-01 10:00:00.123000
       VARIANT_TYPE(v['price'])     AS type      -- decimal
FROM tpl_demo
WHERE CAST(v['id'] AS INT) = 123;
```

Schema Template 只决定值如何存储。同样的 JSON 在查询中计算时保留解析得到的类型：

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{"price": 9.999}')['price']);  -- double
```

### 通配符匹配 {#pattern-matching}

字段名默认是 glob 模式（`MATCH_NAME_GLOB`）：`*` 匹配任意字符序列，包括嵌套 key 之间的 `.`；`?` 匹配单个字符。例如 `'m*'` 既匹配 `m1`，也匹配 `m2.x`。一个路径匹配多个字段时，使用定义顺序中的第一个：

```sql
CREATE TABLE test_var_pattern (
    id BIGINT NOT NULL,
    v1 VARIANT<
        'enumString*' : STRING,
        'enum*' : ARRAY<TEXT>,
        'ip*' : IPV6
    > NULL
)
PROPERTIES ("replication_num" = "1");

-- enumString1 同时匹配 enumString* 和 enum*，使用第一个（STRING）。
```

如需按字面值匹配包含 `*` 的名称，请使用 `MATCH_NAME`：

```sql
v1 VARIANT<
    MATCH_NAME 'enumString*' : STRING
> NULL
```

匹配成功的路径始终参与子列列式提取（Subcolumnization），且不计入 `variant_max_subcolumns_count`，因此请避免使用会匹配大量路径的过宽通配符。

列创建后不能修改 Schema Template，参见 [ALTER TABLE](#alter-table)。

## ALTER TABLE {#alter-table}

除 `CREATE TABLE` 外，自 4.1.6 / 4.2.0 起，`ALTER TABLE` 的 `ADD COLUMN`（含批量添加）、`MODIFY COLUMN` 和 `RENAME COLUMN` 也会检查 VARIANT 顶层列名。例如，以下语句会被拒绝：

```sql
ALTER TABLE example_tbl ADD COLUMN `v.x` VARIANT;
-- ERROR: Cannot use `VARIANT` type column named with a `.` character: v.x
```

`ALTER TABLE` 支持：

- `ADD COLUMN` 新增可为 NULL 的 VARIANT 列，可以带 Schema Template 和属性。
- `DROP COLUMN`、`RENAME COLUMN` 和 `MODIFY COLUMN ... COMMENT '...'`。
- `ADD INDEX` 和 `DROP INDEX`。带 `field_pattern` 的索引只能在 `CREATE TABLE` 中定义。
- 对没有 Schema Template 的列：把 `NOT NULL` 改为 `NULL`，以及修改 `variant_doc_materialization_min_rows`（4.2 版本之前创建、没有开启 DOC mode 且 `variant_max_subcolumns_count = 0` 的列只能保持 `0`）。`MODIFY COLUMN` 需要给出完整的列定义，未写出的属性取默认值（参见[列属性](#column-properties)），因此取值与默认值不同的属性都要写出。

不支持：

- `ADD COLUMN ... VARIANT NOT NULL`：通过 `ALTER` 新增的 `NOT NULL` 列需要默认值，而 VARIANT 只允许 `DEFAULT NULL`。`NOT NULL` 的 VARIANT 列请在 `CREATE TABLE` 中定义。
- 为已有的列添加 Schema Template。带 Schema Template 的列，`MODIFY COLUMN` 只能修改注释，其他修改都会失败，原样重写同一个模板也不行。
- 修改 `variant_doc_materialization_min_rows` 以外的属性、把 `NULL` 改为 `NOT NULL`，以及在 VARIANT 与其他类型之间转换。
- 在 VARIANT 列上执行 `BUILD INDEX`。

需要这些修改时，请按新定义建表，再用 `INSERT INTO ... SELECT` 复制数据；源列为 `STRING` 时用 `PARSE_TO_VARIANT` 包裹。

```sql
ALTER TABLE t ADD COLUMN v2 VARIANT NOT NULL;
-- ERROR: Field 'v2' doesn't have a default value

-- v 是没有 Schema Template 的 VARIANT 列。
ALTER TABLE t MODIFY COLUMN v VARIANT<'id': INT>;
-- ERROR: Can not change variant schema templates
```

## 列属性 {#column-properties}

列属性写在 VARIANT 类型内的 `properties(...)` 中：

```sql
CREATE TABLE example_table (
  id INT,
  data_variant VARIANT<
      'path_1' : INT,
      'path_2' : STRING,
      properties(
          'variant_max_subcolumns_count' = '2048',
          'variant_doc_hash_shard_count' = '64'
      )
  >
);
```

| 属性 | 默认值 | ALTER | 描述 |
| --- | --- | --- | --- |
| `variant_max_subcolumns_count` | `2048` | 否 | 单个数据文件中参与子列列式提取（Subcolumnization）的动态路径数上限；非空值多的路径优先入选，其余路径存入稀疏列。`0` 表示动态路径都不参与子列列式提取（Subcolumnization），全部存入稀疏列；4.2 版本之前创建的列中 `0` 仍表示不限制，参见[稀疏列机制](#sparse-columns)。取值范围 0 到 100000，建议不超过 10000。默认值已足够覆盖大多数 workload；如果确实需要大规模子列，优先考虑 [DOC mode](./variant-workload-guide.md#doc-mode-template)。 |
| `variant_enable_typed_paths_to_sparse` | `false` | 否 | 自 4.2.1 版本起已废弃并忽略（仅校验取值为 `true` 或 `false`，以兼容 4.2.1 之前 `SHOW CREATE TABLE` 及存量视图 SQL 的解析回放；输出中的 `variant_sparse_hash_shard_count` 同样会被忽略，需要保留分片数时请改为 `variant_doc_hash_shard_count`）。4.2.1 起新建列的 Schema Template 路径一定参与子列列式提取，且不计入 `variant_max_subcolumns_count`；4.2.1 版本之前设置为 `true` 的存量列保持原样（这些路径计入上限，并可能存入稀疏列）。 |
| `variant_doc_hash_shard_count` | `1` | 否 | 稀疏路径按 Hash 分散到的物理稀疏列数量；开启 DOC mode 时，为存储的文档被拆分到的列数。取值范围 0 到 1024，`0` 按 `1` 处理。4.2 版本之前只在开启 DOC mode 时生效。 |
| `variant_max_sparse_column_statistics_size` | `10000` | 否 | 单个数据文件中记录统计信息的稀疏路径数上限。超过后，查询没有统计信息的路径时无法跳过稀疏列。取值范围 1 到 50000。 |
| `variant_enable_doc_mode` | `false` | 否 | 开启 DOC mode，额外保存完整文档。可以与 `variant_max_subcolumns_count`、`variant_doc_materialization_min_rows`、`variant_doc_hash_shard_count` 同时设置，不能与 `variant_max_sparse_column_statistics_size` 同时设置。 |
| `variant_doc_materialization_min_rows` | `0` | 仅限没有 Schema Template 的列 | 行数少于该值的数据文件不执行子列列式提取，动态路径存入稀疏列（开启 DOC mode 时只存储文档），待 Compaction 写出的数据文件达到该阈值后再执行。`0` 表示写入时即执行子列列式提取。取值范围 0 到 1000000000。4.2 版本之前只在开启 DOC mode 时生效。 |

表中 **ALTER** 列表示 `ALTER TABLE ... MODIFY COLUMN` 能否修改该属性，参见 [ALTER TABLE](#alter-table)。稀疏列和 DOC mode 相关属性的用法参见[宽列](#wide-columns)。

### BE 配置 {#be-configuration}

| 配置项 | 默认值 | 描述 |
| --- | --- | --- |
| `variant_max_json_key_length` | `255` | `PARSE_TO_VARIANT`、`TRY_PARSE_TO_VARIANT` 或导入作业解析 JSON 时允许的对象 key 最大字节数。超过该限制会触发解析错误，取值范围为 1 到 65535。 |

该配置支持运行时修改。解析错误的处理方式参见[解析错误](#parse-errors)。

## Variant 索引 {#variant-indexes}

### 索引选择 {#choosing-indexes}

VARIANT 支持对子列建立 BloomFilter 与 Inverted Index 两类索引。
- 高基数等值/IN 过滤：优先使用 BloomFilter（更省存储、写入更高效）。
- 需要分词、短语、范围检索：使用 Inverted Index，并根据需求设置 `parser`/`analyzer` 等属性。
- 需要在整列中搜索关键词：Doris 4.2 起支持 [VARIANT 值索引](../../../../table-design/index/inverted-index/variant-values-index.md)。

只有当过滤条件按路径的存储类型比较时，才能使用索引或 BloomFilter。数值路径需要显式 CAST；字符串路径与字符串字面量比较则不需要 CAST。

```sql
...  
PROPERTIES("replication_num" = "1", "bloom_filter_columns" = "v");

-- 利用 BloomFilter 做等值/IN 过滤
SELECT * FROM tbl WHERE CAST(v['id'] AS BIGINT) = 12345678;
SELECT * FROM tbl WHERE CAST(v['id'] AS BIGINT) IN (1, 2, 3);
```

给 VARIANT 列创建普通倒排索引后，所有子列将继承相同的索引属性（如分词方式）。

```sql
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT,
    INDEX idx_v(v) USING INVERTED PROPERTIES("parser" = "english")
);

-- 全部子列继承 english 分词属性
SELECT * FROM tbl WHERE v['id_1'] MATCH 'Doris';
SELECT * FROM tbl WHERE v['id_2'] MATCH 'Apache';
```

### 根据子路径指定索引 {#index-by-subpath}

可为 VARIANT 的部分子列单独指定索引属性，甚至在同一路径上同时配置“分词与不分词”的两种倒排索引。指定路径索引需要在 Schema Template 中声明该路径的类型。

```sql
-- 常用属性：field_pattern（目标子路径）、analyzer、parser、support_phrase、norms 等
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT<'content' : STRING>,
    INDEX idx_tokenized(v) USING INVERTED PROPERTIES("parser" = "english", "field_pattern" = "content"),
    INDEX idx_v(v) USING INVERTED PROPERTIES("field_pattern" = "content")
);

-- v.content 同时具备分词与不分词的倒排索引
SELECT * FROM tbl WHERE v['content'] MATCH 'Doris';
SELECT * FROM tbl WHERE v['content'] = 'Doris';
```

支持通配符的路径索引：

```sql
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT<'pattern_*' : STRING>,
    INDEX idx_tokenized(v) USING INVERTED PROPERTIES("parser" = "english", "field_pattern" = "pattern_*"),
    INDEX idx_v(v) USING INVERTED -- 全局指定非分词索引
);

SELECT * FROM tbl WHERE v['pattern_1'] MATCH 'Doris';
SELECT * FROM tbl WHERE v['pattern_1'] = 'Doris';
```

自 Doris 4.1.5 起，可通过以下索引属性或 BE 配置项关闭 norms。

VARIANT 路径上的分词索引默认写入 BM25 norms，每行每路径占 1 字节，包括该路径没有值的行。仅用于过滤的路径可通过 `"norms" = "false"` 关闭；不带 `field_pattern` 时，该属性作用于索引覆盖的所有子路径：

```sql
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT<'body_*' : STRING>,
    INDEX idx_body(v) USING INVERTED PROPERTIES("parser" = "english", "field_pattern" = "body_*", "norms" = "false")
);
```

关闭 norms 不影响 `MATCH` 过滤，但对分词索引执行 BM25 打分时，读取缺少 norms 的段会报错。4.1.5 中，BE 的 `inverted_index_skip_norms_for_variant=true` 会覆盖显式设置的 `"norms" = "true"`。自 4.1.6 / 4.2.0 起，显式索引属性优先。可以在 BE 上默认跳过 norms，再仅为需要打分的路径设置 `"norms" = "true"`。已有段不会自动补齐 norms。详见[记录长度与 norms 属性](../../../../table-design/index/inverted-index/scoring.md#记录长度与-norms-属性)。

### 索引失效问题 {#when-indexes-dont-work}

1. 类型变更导致索引丢失：子列类型发生不兼容变更（如 INT→JSONB）会丢失索引。可通过 Schema Template 固定类型与索引。
2. 过滤条件没有按路径的存储类型比较：
   ```sql
   -- 隐式数值比较逐行求值，不使用索引
   SELECT * FROM tbl WHERE v['id'] = 123456;

   -- 应 CAST 为存储类型
   SELECT * FROM tbl WHERE CAST(v['id'] AS BIGINT) = 123456;
   ```
   如果 `v['id']` 以字符串存储，请与字符串比较：`v['id'] = '123456'`。
3. 索引配置错误：索引作用于“子列”，对 VARIANT 整体无效。
   ```sql
   -- v 本身不具备索引能力
   SELECT * FROM tbl WHERE v MATCH 'Doris';

   -- 若需对整体 JSON 文本建索引，可额外存字符串列并建索引
   CREATE TABLE IF NOT EXISTS tbl (
       k BIGINT,
       v VARIANT,
       v_str STRING,
       INDEX idx_v_str(v_str) USING INVERTED PROPERTIES("parser" = "english")
   );
   SELECT * FROM tbl WHERE v_str MATCH 'Doris';
   ```
4. 路径存储在稀疏列中：子路径索引依赖子列。超出 `variant_max_subcolumns_count` 的路径没有子列；`variant_max_subcolumns_count = 0` 时，所有动态路径都没有子列；行数少于 `variant_doc_materialization_min_rows` 的数据文件也没有动态子列，直到 Compaction 写出的数据文件达到该阈值。路径没有子列时，`SEARCH()` 会报错 “SEARCH index unavailable for Variant field”，`MATCH` 默认回退为读取值逐行匹配（`enable_match_without_inverted_index = false` 时报错）。可以用 Schema Template 固定路径，或参见[稀疏列机制](#sparse-columns)。

## 宽列 {#wide-columns}

当导入数据包含大量不同的 JSON key 时，通过子列列式提取（Subcolumnization）生成的子列会迅速增多；当规模达到一定程度，可能出现元数据膨胀、写入/合并开销增大、查询性能下降等问题。为应对“宽列”（子列过多），VARIANT 提供两种机制：**稀疏列** 与 **DOC 编码**。

如果你要决定什么时候选 Sparse、什么时候选 DOC mode，请先看 [VARIANT 使用与配置指南](./variant-workload-guide.md)。本节只说明机制本身及其相关属性。

开启 DOC 编码时，`variant_max_subcolumns_count`、`variant_doc_materialization_min_rows` 和 `variant_doc_hash_shard_count` 同样生效：最多提取 `variant_max_subcolumns_count` 个路径，其余路径从文档中读取；`variant_max_sparse_column_statistics_size` 不能与 DOC 编码同时设置。各参数在不同场景下的取值参见 [VARIANT 存储原理与场景调优](./variant-storage-tuning.md)。

### 稀疏列机制 {#sparse-columns}

**机制说明**

- 系统会按“非空比例/稀疏度”对路径排序：高频（不稀疏）路径优先执行子列列式提取（Subcolumnization），并存为独立子列；可执行 Subcolumnization 的最大子列数量由 `variant_max_subcolumns_count` 指定，其余低频（稀疏）路径会被合并存放到稀疏列中。
- 在 Schema Template 中声明过的路径不会被放入稀疏列（4.2 版本之前设置了 `variant_enable_typed_paths_to_sparse = true` 的列除外）。
- 设置 `variant_max_subcolumns_count = 0` 时，所有动态路径都存入稀疏列；Schema Template 路径仍参与子列列式提取（Subcolumnization）。适合值主要被整体读取的场景。如果希望所有动态路径都参与子列列式提取（Subcolumnization），比如要保留它们的子路径索引，请把该值设置得比不同路径的数量更大：
  ```sql
  -- 所有动态路径都在稀疏列中
  v VARIANT<properties('variant_max_subcolumns_count' = '0')>

  -- 所有动态路径都成为子列（路径数量不超过该值时）
  v VARIANT<properties('variant_max_subcolumns_count' = '2048')>
  ```

  从 4.2 版本起，任何建表语句中的 `0` 都是这个语义，包括 `CREATE TABLE`、`CREATE TABLE LIKE` 和 `CREATE TABLE AS SELECT`。4.2 版本之前创建的列保持原有行为：`0` 表示所有动态路径都参与子列列式提取（Subcolumnization），不限制数量。`SHOW CREATE TABLE` 在 VARIANT 列的类型后面用注释标出列的行为：`/* variant_serialize_type = v1 */` 表示 4.2 版本之前创建的列，`/* variant_serialize_type = v2 */` 表示 4.2 版本起创建的列。注释只用于查看，执行这段输出时会被忽略，建出的总是新列。

  ```sql
  -- 4.1 版本
  CREATE TABLE old_t (
      k INT,
      v VARIANT<properties('variant_max_subcolumns_count' = '0')>
  )
  DUPLICATE KEY(k) DISTRIBUTED BY HASH(k) BUCKETS 1;
  INSERT INTO old_t VALUES (1, PARSE_TO_VARIANT('{"a": 1, "b": "x"}'));

  -- 升级到 4.2 版本后：new_t 的定义与 old_t 相同，count 也是 0
  CREATE TABLE new_t LIKE old_t;
  INSERT INTO new_t SELECT * FROM old_t;

  SET describe_extend_variant_column = true;
  DESC old_t;  -- 列出子列 v.a 和 v.b，因为 old_t 保持原有语义
  DESC new_t;  -- 不列出子列，因为 new_t 把 a 和 b 存入稀疏列
  SHOW CREATE TABLE old_t;  -- v 的类型后面是 /* variant_serialize_type = v1 */
  SHOW CREATE TABLE new_t;  -- v 的类型后面是 /* variant_serialize_type = v2 */
  ```

  `CREATE TABLE AS SELECT` 把查询计算出的 VARIANT（如 `PARSE_TO_VARIANT(...)`、`TRY_PARSE_TO_VARIANT(...)`、子路径 `v['a']`）存为新列时，`variant_max_subcolumns_count` 取表达式类型的值：`PARSE_TO_VARIANT` 和 `TRY_PARSE_TO_VARIANT` 为 `0`，动态路径都存入稀疏列；子路径取源列的值。需要默认上限时，把表达式 CAST 为 VARIANT，例如 `CAST(PARSE_TO_VARIANT(s) AS VARIANT)` 的上限为 `2048`。
- 稀疏列支持 sharding：通过将稀疏子路径分散到多个稀疏列中，降低单列读取负担、提升读取效率；可通过 `variant_doc_hash_shard_count` 指定稀疏列的实际存储个数。4.0、4.1 版本用 `variant_sparse_hash_shard_count` 设置这个分片数；4.2 版本起它仍可写出，但值会被忽略。

:::caution 回滚
升级到 4.2 版本后，一旦创建了新的 VARIANT 列，就不能再回滚到 4.2 之前的版本。新列按本页描述的 4.2 语义存储：例如 `variant_max_subcolumns_count` 为 `0` 的新列，旧版本会把 `0` 当作不限制，它的 Compaction 会丢掉只保存在稀疏列中的路径。以下方式都会创建新的 VARIANT 列：

- `CREATE TABLE` 定义 VARIANT 列。
- `CREATE TABLE LIKE`，或重新执行 `SHOW CREATE TABLE` 的输出，表中有 VARIANT 列，包括复制 4.2 版本之前创建的表。
- `CREATE TABLE AS SELECT` 的结果中有 VARIANT 列。
- `ALTER TABLE ... ADD COLUMN` 新增 VARIANT 列，在 4.2 版本之前创建的表上新增也一样。
- 新建的异步物化视图中有 VARIANT 列。

`SHOW CREATE TABLE` 中标有 `/* variant_serialize_type = v2 */` 的列就是新列。
:::

**参考说明**

- JSON key 总量大，但各个 JSON key 的“非空比例/稀疏度”都比较接近、缺乏区分度：这种情况下很难区分哪些列是真正稀疏的，稀疏列机制的效果会被降低。
- `variant_max_subcolumns_count` 默认就是 `2048`，已经足够覆盖大多数 workload。不要为了预留更多自动提取子列而激进调大；如果场景确实需要大规模子列列式提取（Subcolumnization），优先参考 [DOC mode](./variant-workload-guide.md#doc-mode-template)。实践上仍建议不超过 **10000**。
- `variant_doc_hash_shard_count` 的设置可按“进入稀疏列的总列数 / 128”粗略估算。例如：VARIANT 中所有 JSON key 为 1 万，设置 `variant_max_subcolumns_count = 2000`，进入稀疏列的总列数约为 8000，则 `variant_doc_hash_shard_count` 可参考 `8000/128`。

### DOC 编码机制 {#doc-encoding-doc-mode}

**机制说明**

- 子路径仍可执行子列列式提取（Subcolumnization）用于按路径查询，最多提取 `variant_max_subcolumns_count` 个路径，同时会额外保存一份“原始 JSON”作为存储字段，以便更快返回整条 JSON 文档。
- DOC 编码支持 sharding：原始 JSON 会被拆分到多个列中存储，读取整条 JSON 时再组装这些分片；可通过 `variant_doc_hash_shard_count` 指定 DOC 编码的实际分片数。
- 小批量写入时可以暂不执行子列列式提取（Subcolumnization），后续合并时再触发：该行为由 `variant_doc_materialization_min_rows` 决定。例如 `variant_doc_materialization_min_rows = 10000`，当写入行数低于 1 万时，该批次只写入原始 JSON，不会触发 Subcolumnization。
- 对超宽列 workload，DOC mode 也是更稳定的选择，尤其是在 Subcolumnization 规模接近万列时。相比默认的即时 Subcolumnization，compaction 内存可下降约 2/3，在稀疏宽列导入场景下导入性能可提升约 5~10 倍。
- 当 `VARIANT` 列非常宽、查询又经常读取整条文档时，DOC mode 相比从大量子列重组文档，`SELECT variant_col` 的效率可获得数量级提升。

```sql
CREATE TABLE example_table (
  id INT,
  data_variant VARIANT<
      'path_1' : INT,
      'path_2' : STRING,
      properties(
          'variant_enable_doc_mode' = 'true',
          'variant_doc_materialization_min_rows' = '10000',
          'variant_doc_hash_shard_count' = '64'
      )
  >
);
```

**参考说明**

- 需开启 `variant_enable_doc_mode`。
- DOC mode 下，Schema Template 字段只能是字符串、整数、`FLOAT`、`DOUBLE`、`BOOLEAN` 以及由这些类型组成的数组。
- 开启 DOC mode 时，`variant_doc_hash_shard_count` 的设置可按 “JSON key 的总个数 / 128” 粗略估算。
- 新建的 DOC mode 列默认分片数为 `1`（4.2 版本之前为 64）。
- 4.2 版本起，`variant_doc_hash_shard_count` 在开启和不开启 DOC mode 时都生效。4.2 版本之前创建的 DOC mode 表，其 `SHOW CREATE TABLE` 输出可以直接执行，分片数保持原值；这样的输出没有写出 `variant_max_subcolumns_count`，因此建出的新列最多提取 `2048` 个路径，需要其他取值时请写出 `variant_max_subcolumns_count`。
- 4.2 版本之前创建的 DOC mode 列保持原有行为：数据文件达到行数阈值后提取所有路径，分片数保持建表时的值。

### 达到上限后的行为与调优建议 {#behavior-at-limits-and-tuning-suggestions}

1. 超过上限后，新路径写入稀疏列；Rowset 合并后也可能把部分路径转入稀疏列。
2. 系统会优先让非空比例高、访问频率高的路径保留在子列列式提取（Subcolumnization）中。
3. 若参与子列列式提取（Subcolumnization）的路径接近 10000，对硬件要求较高（建议单机 ≥128G 内存、≥32C）。如果 workload 已经接近这个规模，建议优先评估 DOC mode。
4. 写入侧调优：适度增大客户端 batch_size，或使用 Group Commit（按需增大 `group_commit_interval_ms`/`group_commit_data_bytes`）。
5. 若无分桶裁剪需求，建议采用 RANDOM 分桶，并开启 single tablet 导入以降低 compaction 写放大。
6. BE 配置可按导入压力调整 `max_cumu_compaction_threads`（建议 ≥8）、`vertical_compaction_num_columns_per_group=500`（提升纵向合并效率，增加内存占用）、`segment_cache_memory_percentage=20`（提升元数据缓存命中）。
7. 关注 Compaction Score；若持续上升说明 Compaction 跟不动，需要降低导入压力。
8. 避免大范围 `SELECT *`；尽量使用具体路径投影 `SELECT v['path']`。

## 查看子列与类型 {#inspect-subcolumns-and-types}

方案一：使用 [VARIANT_TYPE](../../../sql-functions/scalar-functions/variant-functions/variant-type.md) 逐行查看某个值或某个路径的类型。它会读取检查的每一行：

```sql
SELECT VARIANT_TYPE(v), VARIANT_TYPE(v['a']) FROM variant_tbl LIMIT 10;
```

方案二：扩展 `DESC`，展示已完成子列列式提取（Subcolumnization）的子路径及其存储类型：

```sql
SET describe_extend_variant_column = true;
DESC variant_tbl;
```

```sql
DESCRIBE ${table_name} PARTITION ($partition_name);
```

方案一查看的是每个值的类型，方案二查看的是每个路径的存储方式。

## 限制 {#limitations}

- **大宽表优化**：对于会通过子列列式提取（Subcolumnization）生成大量独立子列的宽表场景（例如超过 2000 列），强烈建议开启 **V3 存储格式**。通过在建表 `PROPERTIES` 中指定 `"storage_format" = "V3"`，可以将列元数据与 Segment Footer 解耦，加快文件打开速度并降低内存占用。
- JSON key 默认最长 255 字节（`variant_max_json_key_length`）。
- VARIANT 列不能作为 Key 列、分区列或分桶列，也不能在表结构中嵌套在其他类型内（参见[定义 VARIANT 列](#define-a-variant-column)）。
- 在未启用 DOC mode 时，读取整个 VARIANT 列会扫描所有子字段。对于超宽列，一般不建议直接 `SELECT variant_col`；如果整列读取是主要查询模式，建议优先使用 DOC mode。若列包含大量子字段，也可额外存储原始 JSON 的 STRING/JSONB 列，以优化如 `LIKE` 等整体匹配：

```sql
CREATE TABLE example_table (
  id INT,
  data_variant VARIANT
);
SELECT * FROM example_table WHERE data_variant LIKE '%doris%';

-- 更优做法：额外保留原始 JSON 字符串列用于整体检索
CREATE TABLE example_table (
  id INT,
  data_string STRING,
  data_variant VARIANT
);
SELECT * FROM example_table WHERE data_string LIKE '%doris%';
```

## 对比 JSON 类型 {#compared-with-json-type}

- 存储：JSON 类型以 JSONB（行存）写入；VARIANT 写入时执行子列列式提取（Subcolumnization），压缩率更高、存储更小。
- 查询：JSON 需解析；VARIANT 直接列式扫描，通常显著更快。

改造的 ClickBench 测试结果（43 条查询）：
- 存储：VARIANT 相比 JSON 约节省 65% 存储空间。
- 查询：VARIANT 较 JSON 提速 8 倍以上，性能接近静态列。

**存储空间**

| 类型           | 存储空间   |
| -------------- | ---------- |
| 预定义静态列   | 12.618 GB  |
| VARIANT 类型   | 12.718 GB  |
| JSON 类型      | 35.711 GB  |

**节省约 65% 存储容量**

| 查询次数       | 预定义静态列 | VARIANT 类型 | JSON 类型     |
| -------------- | ------------ | ------------ | -------------- |
| 第一次查询 (cold) | 233.79s     | 248.66s      | 大部分查询超时 |
| 第二次查询 (hot)  | 86.02s      | 94.82s       | 789.24s        |
| 第三次查询 (hot)  | 83.03s      | 92.29s       | 743.69s        |

## FAQ {#faq}

1. VARIANT 中的 `null` 与 SQL `NULL` 相同吗？
   - 不相同。查询中计算出的 JSON `null` 是 VARIANT `null` 值，而不存在的路径是 SQL `NULL`。值写入表后，数组之外、值为 `null` 的对象成员会被移除，读取时返回 SQL `NULL`。参见 [NULL 语义](#null-semantics)。
2. 为什么执行 `INSERT INTO t VALUES (1, '{"a": 1}')` 后，`v['a']` 返回 `NULL`？
   - `INSERT` 会把字符串作为 VARIANT 字符串写入，不做解析；从 `s3()`、`hdfs()` 或其他字符串列执行 `INSERT INTO ... SELECT` 也是如此。请使用 `PARSE_TO_VARIANT('{"a": 1}')`，或通过 Stream Load 等导入作业导入数据。参见[写入数据](#write-data)。
3. 为什么 `PARSE_TO_VARIANT` 拒绝语法合法的 JSON 文档？
   - 检查数值是否超出支持范围、对象中是否有重复 key，或 key 是否超过配置的字节上限。参见[解析错误](#parse-errors)。
4. 为什么我的查询/索引没有生效？
   - 请检查是否把路径 CAST 为其存储类型（隐式的数值比较无法使用索引）、是否因为类型冲突被提升为 JSONB、或是否误以为给 VARIANT“整体”建的索引可用于子列。
5. 为什么 `ORDER BY v['a']` 把 `"10"` 排在 `9` 之后，或者 `GROUP BY v['a']` 把 `1` 和 `"1"` 分成两组？
   - VARIANT 的排序和相等判断首先看值的种类：数值排在字符串之前，数值永远不等于字符串。需要数值语义或字典序时，请把路径 CAST 为同一类型。参见[比较、分组与排序](#comparison-grouping-and-ordering)。
6. 为什么 `v['a']` 是字符串时，`COALESCE(v['a'], 0)` 返回 `0.000000000`，而 `IF(..., v['a'], 1)` 返回 `NULL`？
   - 把 VARIANT 与其他类型混用时，VARIANT 值会被转换为另一侧的类型，另一侧是整数时为 `DECIMAL(38, 9)`。`"abc"` 这样的字符串无法转换，变为 `NULL`，所以 `COALESCE` 返回的 `0` 显示为 `0.000000000`。请写成 `COALESCE(v['a'], CAST(0 AS VARIANT))` 以保持 VARIANT 结果，或把 `v['a']` CAST 为所需类型。
7. 为什么 DECIMAL 写入 VARIANT 列时出现小数位/精度丢失？
   - JSON 中带小数部分的数值会推断为 `DOUBLE` 而不是 `DECIMAL`，因此可能丢失末位小数。即使在 Schema Template 中把路径声明为 `DECIMAL`（例如 `v VARIANT<'num': DECIMAL(9, 3)>`），写入时也会先解析为 `DOUBLE` 再转换，仍不能完全保证精度。应在 JSON 文档中把该值写成字符串，例如 `PARSE_TO_VARIANT('{"num": "12.345"}')`，写入时会直接由字符串转换为 `DECIMAL(9, 3)`，不丢精度。
