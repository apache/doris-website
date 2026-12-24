---
{
    "title": "数据类型概览",
    "language": "zh-CN",
    "description": "Apache Doris 数据类型概览：数值、日期时间、字符串、二进制、半结构化、聚合、IP 及 UUID 类型。"
}
---

## 数值类型

包括以下 4 种：

**1. BOOLEAN 类型：** 

两种取值，0 代表 false，1 代表 true。更多信息参考 [BOOLEAN 文档](../../basic-element/sql-data-types/numeric/BOOLEAN.md)。

**2. 整数类型：** 

都是有符号整数，xxINT 的差异是占用字节数和表示范围

- TINYINT 占 1 字节，范围 [-128, 127], 更多信息参考 [TINYINT 文档](../../basic-element/sql-data-types/numeric/TINYINT.md)。

- SMALLINT 占 2 字节，范围 [-32768, 32767], 更多信息参考 [SMALLINT 文档](../../basic-element/sql-data-types/numeric/SMALLINT.md)。

- INT 占 4 字节，范围 [-2147483648, 2147483647], 更多信息参考 [INT 文档](../../basic-element/sql-data-types/numeric/INT.md)。

- BIGINT 占 8 字节，范围 [-9223372036854775808, 9223372036854775807], 更多信息参考 [BIGINT 文档](../../basic-element/sql-data-types/numeric/BIGINT.md)。

- LARGEINT 占 16 字节，范围 [-2^127, 2^127 - 1], 更多信息参考 [LARGEINT 文档](../../basic-element/sql-data-types/numeric/LARGEINT.md)。

**3. 浮点数类型：** 

不精确的浮点数类型 FLOAT 和 DOUBLE，和常见编程语言中的 float 和 double 对应。更多信息参考 [FLOAT](../../basic-element/sql-data-types/numeric/FLOATING-POINT.md)、[DOUBLE](../../basic-element/sql-data-types/numeric/FLOATING-POINT.md) 文档。

**4. 定点数类型：** 

精确的定点数类型 DECIMAL，用于金融等精度要求严格准确的场景。更多信息参考 [DECIMAL](../../basic-element/sql-data-types/numeric/DECIMAL.md) 文档。


## 日期类型

日期类型包括 DATE、TIME、DATETIME、TIMESTAMP_NS 和 TIMESTAMPTZ。DATE 只存储精确到天的日期；DATETIME 存储不带时区、最高微秒精度的日期时间；自 4.2.0 起，TIMESTAMP_NS 存储不带时区、固定纳秒精度的日期时间，年份范围为 1677 到 2262；TIME 只存储时间，且**暂时不支持建表存储，只能在查询过程中使用**；TIMESTAMPTZ 是带时区信息的日期时间类型，存储时转换为 UTC 时间，查询时根据会话时区自动转换显示。

对日期类型进行计算，或将其转换为数字，请使用类似 [TIME_TO_SEC](../../sql-functions/scalar-functions/date-time-functions/time-to-sec), [DATE_DIFF](../../sql-functions/scalar-functions/date-time-functions/datediff), [UNIX_TIMESTAMP](../../sql-functions/scalar-functions/date-time-functions/unix-timestamp) 等函数，直接将其 CAST 为数字类型的结果不受保证。在未来的版本中，此类 CAST 行为将会被禁止。

更多信息参考 [DATE](../../basic-element/sql-data-types/date-time/DATE)、[TIME](../../basic-element/sql-data-types/date-time/TIME)、[DATETIME](../../basic-element/sql-data-types/date-time/DATETIME)、[TIMESTAMP_NS](../../basic-element/sql-data-types/date-time/TIMESTAMP-NS) 和 [TIMESTAMPTZ](../../basic-element/sql-data-types/date-time/TIMESTAMPTZ) 文档。


## 字符串类型

字符串类型支持定长和不定长，总共有以下 3 种：

1. [CHAR(M)](./string-type/CHAR)：定长字符串，固定长度 M 字节，M 的范围是 [1, 255]。

2. [VARCHAR(M)](./string-type/VARCHAR)：不定长字符串，M 是最大长度，M 的范围是 [1, 65533]。

3. [STRING](./string-type/STRING)：不定长字符串，默认最长 1048576 字节（1MB），可调大到 2147483643 字节（2GB），BE 配置 string_type_length_soft_limit_bytes。


## 二进制类型

1. [VARBINARY](./binary-type/VARBINARY) 表示文件片段、加密数据、压缩数据等变长二进制数据，不涉及字符集或排序规则。`VARBINARY(M)` 中的 `M` 表示最大字节数。自 Doris 4.0 版本起，支持通过 Catalog 查询外部二进制列。自 Doris 5.0.0 版本起，支持在创建 Iceberg 表时定义二进制列。Doris 内表不支持 `VARBINARY` 列。

## FILE 类型 {#file-type}

自 Doris 4.2.1 起支持 `FILE` 类型，用于表示内联内容或文件描述符。`FILE` 不能在内表或外表的建表语句中显式声明，也不能通过 `CAST` 或 `TRY_CAST` 构造。它与读取外部文件的 [FILE 表值函数](../../sql-functions/table-valued-functions/file.md) 用途不同。

自 Doris 5.0.0 起，[Paimon BLOB 列](../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) 映射为 `FILE` 类型。当前开发版尚不支持读取 Paimon BLOB。

开发版中，`uri`、`content_type` 和 `checksum` 为 STRING 类型，4.x 中为 VARCHAR 类型。

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `uri` | STRING | 文件位置 |
| `offset` | BIGINT | 内容在文件内的起始字节偏移量 |
| `size` | BIGINT | 内容的字节数 |
| `content_type` | STRING | 内容类型 |
| `checksum` | STRING | 校验值 |
| `inline` | VARBINARY | 内联的原始字节 |

所有字段都可为空。用 `ELEMENT_AT(image, 'size')` 等表达式读取前五个字段，用 [FL_GET_BINARY](../../sql-functions/scalar-functions/binary-functions/fl-get-binary.md) 提取内联内容。要一次展开六个字段，可使用 [EXPLODE_FILE](../../sql-functions/table-functions/explode-file.md)。

## 半结构化类型

Doris 提供以下半结构化数据类型，适用于不同场景：

1. 支持嵌套的固定 schema，适合分析的数据类型 **[ARRAY](../../basic-element/sql-data-types/semi-structured/ARRAY.md)、 [MAP](../../basic-element/sql-data-types/semi-structured/MAP.md) [STRUCT](../../basic-element/sql-data-types/semi-structured/STRUCT.md)**：常用于用户行为和画像分析，湖仓一体查询数据湖中 Parquet 等格式的数据等场景。由于 schema 相对固定，没有动态 schema 推断的开销，写入和分析性能很高。

2. 支持嵌套的不固定 schema，适合分析的数据类型 **[VARIANT](../../basic-element/sql-data-types/semi-structured/VARIANT.md)**：常用于 Log, Trace, IoT 等分析场景，schema 灵活可以写入任何合法的 JSON 数据，并自动展开成子列采用列式存储，存储压缩率高，聚合 过滤 排序等分析性能很好。

3. 支持嵌套的不固定 schema，适合点查的数据类型 **[JSON](../../basic-element/sql-data-types/semi-structured/JSON.md)**：常用于高并发点查场景，schema 灵活可以写入任何合法的 JSON 数据，采用二进制格式存储，提取字段的性能比普通 JSON String 快 2 倍以上。

4. **[FILE](semi-structured/FILE.md)**（自 4.1.6 / 4.2.1 版本起）：在查询中表示一个文件，可以用地址指向远端文件，也可以直接保存文件的二进制内容，同时携带大小、内容类型等信息。

## 聚合类型

聚合类型存储聚合的结果或者中间状态，用于加速聚合查询，包括下面几种：

1. [BITMAP](../../basic-element/sql-data-types/aggregate/BITMAP.md)：用于精确去重，如 UV 统计，人群圈选等场景。配合 bitmap_union、bitmap_union_count、bitmap_hash、bitmap_hash64 等 BITMAP 函数使用。

2. [HLL](../../basic-element/sql-data-types/aggregate/HLL.md)：用于近似去重，性能优于 COUNT DISTINCT。配合  hll_union_agg、hll_raw_agg、hll_cardinality、hll_hash 等 HLL 函数使用。

3. [QUANTILE_STATE](../../basic-element/sql-data-types/aggregate/QUANTILE-STATE.md)：用于分位数近似计算，性能优于 PERCENTILE。配合 QUANTILE_PERCENT、QUANTILE_UNION、TO_QUANTILE_STATE 等函数使用。

4. [AGG_STATE](../../basic-element/sql-data-types/aggregate/AGG-STATE.md)：用于聚合计算加速，配合 state/merge/union 聚合函数组合器使用。


## IP 类型

IP 类型以二进制形式存储 IP 地址，比用字符串存储更省空间查询速度更快，支持 2 种类型：

1. [IPv4](../../basic-element/sql-data-types/ip/IPV4.md)：以 4 字节二进制存储 IPv4 地址，配合 ipv4_* 系列函数使用。

2. [IPv6](../../basic-element/sql-data-types/ip/IPV6.md)：以 16 字节二进制存储 IPv6 地址，配合 ipv6_* 系列函数使用。

## UUID

自 4.2.0 起，[UUID](./uuid.md) 用 16 字节存储 128 位标识符。接受标准或紧凑十六进制文本，输出小写标准文本，支持比较、排序、分组和关联。使用 `UUID_V4()` 或 `UUID_V7()` 生成原生 UUID 值，`UUID()` 仍返回字符串。
