---
{
    "title": "Overview | Sql Data Types",
    "language": "en",
    "description": "Overview of Apache Doris numeric, date/time, string, binary, semi-structured, aggregate, IP, and UUID types.",
    "sidebar_label": "Overview"
}
---

# Overview

## Numeric Types

Doris supports the following numeric data types:

### BOOLEAN

There are two possible values: 0 represents false, and 1 represents true.

For more info, please refer [BOOLEAN](../sql-data-types/numeric/BOOLEAN.md)。

### Integer

All are signed integers. The differences among the INT types are the number of bytes occupied and the range of values they can represent:

- **[TINYINT](../sql-data-types/numeric/TINYINT.md)**: 1 byte, [-128, 127]

- **[SMALLINT](../sql-data-types/numeric/SMALLINT.md)**: 2 bytes, [-32768, 32767]

- **[INT](../sql-data-types/numeric/INT.md)**: 4 bytes, [-2147483648, 2147483647]

- **[BIGINT](../sql-data-types/numeric/BIGINT.md)**: 8 bytes, [-9223372036854775808, 9223372036854775807]

- **[LARGEINT](../sql-data-types/numeric/LARGEINT.md)**: 16 bytes, [-2^127, 2^127 - 1]


### Floating-point


Including imprecise floating-point types [FLOAT](../sql-data-types/numeric/FLOATING-POINT.md) and [DOUBLE](../sql-data-types/numeric/FLOATING-POINT.md), corresponding to the `float` and `double` in common programming languages

### Fixed-point

The precise fixed-point type [DECIMAL](../sql-data-types/numeric/DECIMAL.md), used in financial and other cases that require strict accuracy.



## Date Types

Date types include DATE, TIME, DATETIME, TIMESTAMP_NS and TIMESTAMPTZ. DATE stores a date accurate to the day. DATETIME stores a time-zone-naive date and time with up to microsecond precision. Since version 4.2.0, TIMESTAMP_NS stores a time-zone-naive date and time with fixed nanosecond precision and a range from 1677 to 2262. TIME stores only the time and **does not currently support table storage; it can only be used during query processing**. TIMESTAMPTZ is a time zone-aware date-time type that stores values in UTC and automatically converts them based on the session time zone during queries.

To perform date and time calculations or convert temporal values to numbers, use functions such as [TIME_TO_SEC](../../sql-functions/scalar-functions/date-time-functions/time-to-sec), [DATE_DIFF](../../sql-functions/scalar-functions/date-time-functions/datediff), [UNIX_TIMESTAMP](../../sql-functions/scalar-functions/date-time-functions/unix-timestamp). Direct numeric casts can produce unexpected results.

For more information, see [DATE](../sql-data-types/date-time/DATE), [TIME](../sql-data-types/date-time/TIME), [DATETIME](../sql-data-types/date-time/DATETIME), [TIMESTAMP_NS](../sql-data-types/date-time/TIMESTAMP-NS), and [TIMESTAMPTZ](../sql-data-types/date-time/TIMESTAMPTZ).




## String Types

Doris supports both fixed-length and variable-length strings, including:

- **[CHAR(M)](./string-type/CHAR)**: A fixed-length string, where M is the byte length. The range for M is [1, 255].

- **[VARCHAR(M)](./string-type/VARCHAR)**: A variable-length string, where M is the maximum length. The range for M is [1, 65533].

- **[STRING](./string-type/STRING)**: A variable-length string with a default maximum length of 1,048,576 bytes (1 MB). This maximum length can be increased up to 2,147,483,643 bytes (2 GB) by configuring the `string_type_length_soft_limit_bytes`setting.

## Binary Types

- **[VARBINARY](./binary-type/VARBINARY)** represents variable-length binary data such as file fragments, encrypted data, or compressed data without applying a character set or collation. In `VARBINARY(M)`, `M` is the maximum length in bytes. Since Doris 4.0, you can query external binary columns through catalogs. Since Doris 5.0.0, you can define binary columns when creating Iceberg tables. Doris internal tables do not support `VARBINARY` columns.

## FILE type {#file-type}

Doris supports the `FILE` type starting in 4.2.1. A `FILE` value represents inline data or a file descriptor. You cannot declare a `FILE` column in an internal or external table, or construct a `FILE` with `CAST` or `TRY_CAST`. The [FILE table-valued function](../../sql-functions/table-valued-functions/file.md) reads external files and is a separate feature.

[Paimon BLOB columns](../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob) map to `FILE` starting in Doris 5.0.0. The current development build does not yet support reading Paimon BLOBs.

In the development version, `uri`, `content_type`, and `checksum` have type STRING. In 4.x, these fields have type VARCHAR.

| Field | Type | Meaning |
| --- | --- | --- |
| `uri` | STRING | File location |
| `offset` | BIGINT | Starting byte offset in the file |
| `size` | BIGINT | Length of the content in bytes |
| `content_type` | STRING | Content type |
| `checksum` | STRING | Checksum |
| `inline` | VARBINARY | Raw inline bytes |

All six fields are nullable. Use `ELEMENT_AT(image, 'size')` or a similar expression to read any of the first five fields. Use [FL_GET_BINARY](../../sql-functions/scalar-functions/binary-functions/fl-get-binary.md) to extract the inline bytes or [EXPLODE_FILE](../../sql-functions/table-functions/explode-file.md) to expand all six fields at once.

## Semi-Structured Types


Doris offers the following semi-structured data types for different use cases:

- **[ARRAY](../sql-data-types/semi-structured/ARRAY.md)** / **[MAP](../sql-data-types/semi-structured/MAP.md)** / **[STRUCT](./semi-structured/STRUCT)**: They support nested data and fixed schema, making them well-suited for analytical workloads such as user behavior and profile analysis, as well as querying data lake formats like Parquet. Due to the fixed schema, there is no overhead for dynamic schema inference, resulting in high write and analysis performance.

- **[VARIANT](../sql-data-types/semi-structured/VARIANT.md)**: It supports nested data and flexible schema. It is well-suited for analytical workloads such as log, trace, and IoT data analysis. It can accommodate any legal JSON data, which will be automatically expanded into sub-columns in a columnar storage format. This approach enables high compression rate in storage and high performance in data aggregation, filtering, and sorting.

- **[JSON](../sql-data-types/semi-structured/JSON.md)**: It supports nested data and flexible schema. It is optimized for high-concurrency point query use cases. The flexible schema allows for ingesting any legal JSON data, which will be stored in a binary format. Extracting fields from this binary JSON format is more than 2X faster than using regular JSON strings.

- **[FILE](semi-structured/FILE.md)** (since 4.1.6 / 4.2.1): Represents a file in a query. A FILE value can refer to a remote file by its location or hold its binary contents directly, together with information such as size and content type.

## Aggregation Types

The aggregation data types store aggregation results or intermediate results during aggregation. They are used for accelerating aggregation-heavy queries.

- **[BITMAP](../sql-data-types/aggregate/BITMAP.md)**: It is used for exact deduplication, such as in (UV) statistics and audience segmentation. It works in conjunction with BITMAP functions like `bitmap_union`, `bitmap_union_count`, `bitmap_hash`, and `bitmap_hash64`.

- **[HLL](../sql-data-types/aggregate/HLL.md)**: It is used for approximate deduplication and provides better performance than `COUNT DISTINCT`. It works in conjunction with HLL functions like `hll_union_agg`, `hll_raw_agg`, `hll_cardinality`, and `hll_hash`.

- **[QUANTILE_STATE](../sql-data-types/aggregate/QUANTILE-STATE.md)**: It is used for approximate percentile calculations and offers better performance than the `PERCENTILE` function. It works with functions like `QUANTILE_PERCENT`, `QUANTILE_UNION`, and `TO_QUANTILE_STATE`.

- **[AGG_STATE](../sql-data-types/aggregate/AGG-STATE.md)**: It is used to accelerate aggregations, utilized in combination with aggregation function combinators like state/merge/union.


## IP Types


IP data types store IP addresses in a binary format, which is faster and more space-efficient for querying compared to storing them as strings. There are two supported IP data types:

- **[IPv4](../sql-data-types/ip/IPV4.md)**: It stores IPv4 addresses as a 4-byte binary value. It is used in conjunction with the `ipv4_*` family of functions.
- **[IPv6](../sql-data-types/ip/IPV6.md)**: It stores IPv6 addresses as a 16-byte binary value. It is used in conjunction with the `ipv6_*` family of functions.

## UUID

[UUID](./uuid.md), available since 4.2.0, is a 128-bit identifier type with fixed 16-byte storage. It accepts canonical or compact hexadecimal text, produces lowercase canonical text, and supports comparison, sorting, grouping, and joins. `UUID_V4()` and `UUID_V7()` generate native UUIDs. `UUID()` returns a string.
