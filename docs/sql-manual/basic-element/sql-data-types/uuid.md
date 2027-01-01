---
{
    "title": "UUID Data Type",
    "sidebar_label": "UUID",
    "language": "en",
    "description": "Native 128-bit UUID type: input formats, generation, conversion, table design, and file compatibility."
}
---

## Description

Supported since version 4.2.0. `UUID` stores a 128-bit universally unique identifier in 16 bytes. Use it for identifiers that need compact storage, equality filtering, joins, or sorting. Text output always uses lowercase canonical form: `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`.

## Syntax and input format

```sql
UUID
```

| Property | Behavior |
| --- | --- |
| Storage | Fixed 16-byte value; canonical text has 36 characters |
| Canonical input | 32 hexadecimal digits with hyphens in the `8-4-4-4-12` positions |
| Compact input | 32 hexadecimal digits without hyphens |
| Letter case | Uppercase and lowercase hexadecimal digits are accepted; output is lowercase |
| Value range | `00000000-0000-0000-0000-000000000000` through `ffffffff-ffff-ffff-ffff-ffffffffffff` |
| Validation | Checks text format, without requiring a particular UUID version or variant |
| NULL | Supported for nullable columns; the all-zero UUID is a valid value distinct from `NULL` |
| Ordering | Unsigned 128-bit order in canonical byte order, equivalent to lexicographic order of normalized canonical text |

## Basic usage

```sql
CREATE DATABASE IF NOT EXISTS uuid_demo;
USE uuid_demo;

CREATE TABLE uuid_events (
    id INT NOT NULL,
    event_id UUID NULL,
    generated_id UUID NOT NULL DEFAULT UUID_V7()
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ('replication_num' = '1');

INSERT INTO uuid_events (id, event_id) VALUES
    (1, '550E8400E29B41D4A716446655440000'),
    (2, '00000000-0000-0000-0000-000000000000'),
    (3, NULL);

SELECT id, event_id, UUID_VERSION(generated_id) AS generated_version
FROM uuid_events ORDER BY id;
```

```text
+----+--------------------------------------+-------------------+
| id | event_id                             | generated_version |
+----+--------------------------------------+-------------------+
| 1  | 550e8400-e29b-41d4-a716-446655440000 | 7                 |
| 2  | 00000000-0000-0000-0000-000000000000 | 7                 |
| 3  | NULL                                 | 7                 |
+----+--------------------------------------+-------------------+
```

Each omitted `generated_id` receives a generated value. Its exact text varies between executions.

```sql
SELECT id FROM uuid_events
WHERE event_id = CAST('550e8400-e29b-41d4-a716-446655440000' AS UUID);
```

```text
+----+
| id |
+----+
| 1  |
+----+
```

## Functions and conversion

| Function | Result and purpose |
| --- | --- |
| [UUID_V4](../../sql-functions/scalar-functions/uuid-functions/uuid-v4.md) | Native random UUID v4; aliases `GENERATE_UUID_V4()` and `GENERATEUUIDV4()` |
| [UUID_V7](../../sql-functions/scalar-functions/uuid-functions/uuid-v7.md) | Native UUID v7 containing a millisecond timestamp; aliases `GENERATE_UUID_V7()` and `GENERATEUUIDV7()` |
| [UUID_VERSION](../../sql-functions/scalar-functions/uuid-functions/uuid-version.md) | `TINYINT` version field (0–15), without validating the variant |
| [TO_UUID_OR_NULL](../../sql-functions/scalar-functions/uuid-functions/to-uuid-or-null.md) | Parse text; invalid text and `NULL` return `NULL` |
| [TO_UUID_OR_ZERO](../../sql-functions/scalar-functions/uuid-functions/to-uuid-or-zero.md) | Parse text; invalid text returns the all-zero UUID, while `NULL` stays `NULL` |
| [TO_UUID_OR_DEFAULT](../../sql-functions/scalar-functions/uuid-functions/to-uuid-or-default.md) | Parse text; invalid text or `NULL` uses the supplied UUID fallback, defaulting to the all-zero UUID |
| [UUID_V7_TO_DATETIME](../../sql-functions/scalar-functions/uuid-functions/uuid-v7-to-datetime.md) | Extract the timestamp as `DATETIME(3)` in a selected time zone |
| [DATETIME_TO_UUID_V7](../../sql-functions/scalar-functions/uuid-functions/datetime-to-uuid-v7.md) | Generate a UUID v7 from a date and time interpreted in the session time zone |
| [UUID](../../sql-functions/scalar-functions/string-functions/uuid.md) | Existing function returning `VARCHAR`, rather than the native UUID type |

Use `CAST(text AS UUID)` to parse text and `CAST(uuid AS STRING)` for canonical output. With `enable_strict_cast = true`, invalid text raises an error; with it disabled, invalid text returns `NULL`. `TRY_CAST(text AS UUID)` returns `NULL` for invalid text in either mode. UUID and integer, floating-point, date/time, or IP types cannot be directly cast to each other. See [UUID conversion](conversion/uuid-conversion.md) for implicit conversion, VARIANT, and migration rules.

The existing [IS_UUID()](../../sql-functions/scalar-functions/string-functions/is-uuid.md) accepts some text, such as canonical UUIDs enclosed in braces, that the native parser rejects. Use `TO_UUID_OR_NULL()` or `TRY_CAST` to validate text for a UUID column.

## Table design and restrictions

- UUID columns can be keys in Duplicate, Unique, and Aggregate tables and hash distribution columns. Merge-on-Write Unique Key tables can also use UUID as a cluster key.
- UUID columns cannot be RANGE or LIST partition columns, including in multi-column partitions or `AUTO PARTITION BY LIST`. Dynamic partitioning on UUID columns is also unsupported.
- UUID values support comparison, `IN`, sorting, grouping, joins, `MIN`, `MAX`, and `COUNT(DISTINCT ...)`. UUID is not a numeric type: arithmetic and numeric aggregates such as `SUM` and `AVG` are not supported.
- Aggregate-table UUID value columns support `MIN`, `MAX`, `REPLACE`, and `REPLACE_IF_NOT_NULL`.
- UUID can be an ARRAY element, a MAP key or value, or a STRUCT field. The existing constraints on the outer complex type still apply.
- UUID supports prefix, ZoneMap, BloomFilter, and inverted indexes. For an inverted index, use equality/range lookup without a text parser. UUID does not support NGRAM_BF or vector indexes.
- UUID cannot be an `AUTO_INCREMENT` column or a Sequence column.
- At table creation, UUID columns support literal defaults and dynamic defaults `UUID_V4()` / `UUID_V7()`, including their aliases. Dynamic UUID defaults are only valid for UUID columns. 
- `ALTER TABLE ADD COLUMN` accepts a UUID literal default, but rejects UUID generator defaults because existing rows cannot be backfilled with independent persistent generated values. Directly changing another column type to UUID, or UUID to another type, is not supported by schema change. Create a new column/table and convert during insertion instead.

## Loading, export, and clients

For CSV input, provide UUID text as a field; for JSON input, provide it as a JSON string or `null`. Both canonical and compact text are accepted. To choose a fallback explicitly, load the source as text and use one of the `TO_UUID_OR_*` functions in the column mapping.

Structured interfaces carry the 16-byte value rather than its text form: Arrow IPC and Arrow Flight SQL use the standard `arrow.uuid` extension over `fixed_size_binary(16)`, and Parquet and ORC exports write the binary value together with type metadata. `STRING` columns are unaffected: a string that happens to contain UUID text is still transferred and exported as text.

| Interface or format | UUID representation |
| --- | --- |
| MySQL protocol | Canonical text; a client may report a string type even when the Doris column is UUID |
| Arrow Flight SQL | Native UUID as the standard `arrow.uuid` extension over a 16-byte big-endian `fixed_size_binary(16)` value, including UUID elements nested in ARRAY, MAP, or STRUCT. With the Arrow Flight SQL JDBC driver, the column type is `Types.OTHER`, `getObject()` returns `java.util.UUID`, `getString()` returns canonical text, and `getBytes()` returns the 16 bytes |
| CSV, JSON, and Hive Text output | Canonical text; JSON represents UUID values as strings |
| `OUTFILE` / `EXPORT` to Parquet | `FIXED_LEN_BYTE_ARRAY(16)` with the Parquet UUID logical annotation, in canonical big-endian byte order, including nested UUID elements. The dev version also restores native UUID during TVF schema inference |
| `OUTFILE` / `EXPORT` to ORC | `BINARY` with the Doris-specific `doris.logical_type=uuid` attribute, including nested UUID elements. ORC has no standard UUID type, so other tools see plain binary |
| Native Parquet UUID input | Supports UUID-annotated `FIXED_LEN_BYTE_ARRAY(16)` in canonical big-endian byte order, including nested elements. The dev version infers native `UUID`, independently of `enable_mapping_varbinary`; 4.1.5 TVFs use STRING / VARBINARY according to that option |
| ORC input | A `BINARY` column that carries the `doris.logical_type=uuid` attribute is read back as native UUID, including nested elements and in both ORC readers; the TVF reports `uuid`, `array<uuid>`, and `struct<k:uuid>` for such columns. In the dev version, unmarked `BINARY` maps to `VARBINARY`, while `STRING` remains `STRING` |
| Iceberg | The dev version maps Iceberg UUID directly to native Doris UUID, independently of `enable.mapping.varbinary`. Doris 4.1.5 maps it to `VARBINARY(16)`. Parquet writes retain the UUID logical annotation |
| ClickHouse JDBC Catalog | ClickHouse UUID maps to native Doris UUID; earlier documented releases map it to STRING |
| [Hudi Catalog](../../../lakehouse/catalogs/hudi-catalog.md) | Logical UUID on Avro STRING or 16-byte FIXED maps to UUID in the dev version, including supported nested values and NULLs; native base-file and JNI merged/log reads retain UUID semantics |
| [ADBC Catalog](../../../lakehouse/catalogs/adbc-catalog.md) | Canonical `arrow.uuid` on `fixed_size_binary(16)` maps to UUID, including supported ARRAY/MAP/STRUCT children and list views; unannotated binary keeps its existing mapping |
| [Lance Catalog and file TVFs](../../../lakehouse/catalogs/lance-catalog/doris-type-mapping.md) | Canonical `arrow.uuid` maps to UUID; bare fixed16 remains VARBINARY. Catalog UUID CREATE preserves the annotation; ADD UUID and cross-type MODIFY of a UUID column are unsupported |
| [MySQL-protocol JDBC Catalog](../../../lakehouse/catalogs/jdbc-mysql-catalog.md#uuid-sources) | MariaDB native UUID and remote Doris UUID map to UUID; remote Doris UUID ARRAY reads are recursive. Scalar writes bind canonical text and SQL NULL; generic JDBC ARRAY writes are not added |
| [PostgreSQL JDBC Catalog](../../../lakehouse/catalogs/jdbc-pg-catalog.md) | The dev version maps native `uuid`, including array elements, to UUID |
| [SQL Server JDBC Catalog](../../../lakehouse/catalogs/jdbc-sqlserver-catalog.md) | The dev version maps native `uniqueidentifier` to UUID |
| [MongoDB Catalog](../../../lakehouse/catalogs/mongodb-catalog.md#uuid-fields) | Explicit UUID schema accepts exactly 16 bytes of standard BSON subtype 4. Automatic `binData` inference does not establish UUID identity; legacy subtype 3 requires an explicit VARBINARY mapping |
| Python UDF | SQL UUID maps to `uuid.UUID`, and `NULL` maps to `None`, in scalar, vectorized (`list` and `pandas.Series`), aggregate, and table functions, including UUID elements nested in ARRAY, MAP, or STRUCT. A function that returns UUID must return a `uuid.UUID` object or `None` |
| Java UDF | SQL UUID maps to `java.util.UUID`, including within supported complex types |

### External catalogs and upgrades {#external-catalogs-and-upgrades}

The added external UUID mappings describe the dev version containing [apache/doris#71627](https://github.com/apache/doris/pull/71627). Use matching reader versions: upgrade BE binaries and Java scanner jars before the FE exposes the new types, and complete the upgrade before relying on these reads. Hudi rejects candidate BEs without confirmed UUID reader support and candidate BEs that are smooth-upgrade sources; arbitrary other mixed-version execution is not qualified.

If a cached external schema still exposes the old type, run `REFRESH TABLE catalog.db.table` and verify `DESC` before querying. ADBC rejects UUID annotation changes in the current batch rather than treating same-width ordinary binary as UUID. A physical NULL in a referenced nonnullable table column raises a validation error, even when a filter references another column; the all-zero UUID remains a valid value distinct from NULL.

UUID comparisons are evaluated in Doris when the connector cannot preserve their meaning remotely, including non-identity scalar or supported container UUID casts, incompatible MariaDB comparisons and MongoDB UUID predicates. A remaining local filter prevents source LIMIT pushdown, so these queries may transfer more rows. A successful read mapping does not imply support for writes; check each connector's write restrictions.

## Migrating string identifiers

Upgrading Doris leaves existing string columns unchanged. Before loading a new UUID column, find non-null strings that the native parser cannot convert. The query below returns only `invalid`. Checking `IS NOT NULL` separately prevents missing values from being counted as malformed identifiers.

```sql
WITH input AS (
    SELECT 'invalid' AS raw_id
    UNION ALL SELECT '550e8400e29b41d4a716446655440000'
    UNION ALL SELECT NULL
)
SELECT raw_id FROM input
WHERE raw_id IS NOT NULL AND TO_UUID_OR_NULL(raw_id) IS NULL;
```

## Best practices

Use the native type when identifiers are UUIDs and 16-byte storage or UUID comparisons are useful. Normalize and validate existing string data before migration; keep text storage if original spelling or non-UUID identifiers must be preserved. Use `UUID_V4()` for random identifiers and `UUID_V7()` for identifiers with approximate time locality. Keep a separate date/time column for event-time filtering: distributed UUID v7 generation does not provide a global sequence or an exact event timestamp.
