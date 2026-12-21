---
{
    "title": "Iceberg to Doris Data Type Mapping",
    "sidebar_label": "Doris Data Type Mapping",
    "description": "Doris 4.2 Iceberg type mappings, including precision, nested types, and unsupported types. Doris 5.0.0 adds spatial mappings for Iceberg v3 Parquet tables."
}
---

The following table is based on how Doris 4.2 (`branch-4.2`) maps Iceberg external-table schemas when reading. The Comment column shows the first Doris version to support each spatial type. For writes, the mapping depends on the target schema and supported write operations.

| Iceberg Type                           | Doris Type           | Comment                                 |
| -------------------------------------- | -------------------- | --------------------------------------- |
| boolean                                | boolean              |                                         |
| integer                                | int                  |                                         |
| long                                   | bigint               |                                         |
| float                                  | float                |                                         |
| double                                 | double               |                                         |
| decimal(P, S)                          | decimal(P, S)        |                                         |
| date                                   | date                 |                                         |
| timestamp (Timestamp without timezone) | datetime(6)          | Mapped to datetime with precision 6     |
| timestamptz (Timestamp with timezone) | TIMESTAMPTZ(6) | Since 4.1.5, this type always maps to `TIMESTAMPTZ(6)`. Precision is capped at 6, so higher precision is lost. |
| fixed(N) | VARBINARY(N) | Since 4.1.5, the fixed binary width is preserved. |
| string                                 | string               |                                         |
| binary | VARBINARY | Since 4.1.5, this type always maps to `VARBINARY`. |
| uuid | UUID | Since 4.2.0, maps to native [UUID](../../../sql-manual/basic-element/sql-data-types/uuid.md). In 4.1.5, maps to `VARBINARY(16)`. |
| struct                                 | struct (supported from version 2.1.3) |                                         |
| map                                    | map (supported from version 2.1.3)    |                                         |
| list                                   | array                |                                         |
| timestamp_ns (without timezone) | TIMESTAMP_NS | Supported since 4.2.0. Preserves nanosecond precision without session time-zone conversion. |
| timestamptz_ns (with timezone) | UNSUPPORTED | Timezone-aware nanosecond timestamps are unsupported. |
| time | UNSUPPORTED | Does not map to Doris `TIME`. |
| variant | VARIANT | Iceberg V3 Parquet columns use the Variant V2 execution format. See [read and write restrictions](../iceberg-catalog.mdx#nanosecond-timestamps-and-variant-in-iceberg-v3). |
| geometry | GEOMETRY | Supported in Iceberg v3 Parquet tables starting with Doris 5.0.0. |
| geography | GEOGRAPHY | Supported in Iceberg v3 Parquet tables starting with Doris 5.0.0. |
| other                                  | UNSUPPORTED          |                                         |

For read and write examples, see [Iceberg v3 spatial types](../iceberg-catalog.mdx#iceberg-spatial-types).

## Usage Notes

Since Doris 5.0.0, `CREATE TABLE` and `CREATE TABLE AS SELECT` map both `VARBINARY` and `VARBINARY(n)` to Iceberg `BINARY`. Only reads of existing `FIXED(n)` columns preserve the width as `VARBINARY(n)`. See [Creating binary columns](../iceberg-catalog.mdx#iceberg-binary-columns).

Child fields of complex types use the same mappings recursively. `TIMESTAMPTZ` represents an instant displayed in the session `time_zone`.

`timestamp` and `timestamptz` use microsecond precision. Only timezone-naive `timestamp_ns` maps to `TIMESTAMP_NS`. Its range is `1677-09-21 00:12:43.145224192` through `2262-04-11 23:47:16.854775807`; values outside this range cannot be represented.

In `DESCRIBE table_name`, `WITH_TIMEZONE` in the Extra column identifies a timezone-aware source field.

Parquet writes to Iceberg UUID fields retain the UUID logical annotation, including nested fields.

Implementation reference: [IcebergUtils.java](https://github.com/apache/doris/blob/bcaaa5f293674f1adba0dfa52c8f8f57fb5e9549/fe/fe-core/src/main/java/org/apache/doris/datasource/iceberg/IcebergUtils.java) (`branch-4.2`).
