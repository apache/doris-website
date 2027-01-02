---
{
    "title": "CREATE TABLE",
    "language": "en",
    "toc_min_heading_level": 2,
    "toc_max_heading_level": 4,
    "description": "Create a new table in the current or specified database. A table can have multiple columns, and each column definition includes the name, data type,"
}
---

## Description

Create a new table in the current or specified database. A table can have multiple columns, and each column definition includes the name, data type, and optionally the following attributes:

- Whether it is a key
- Whether it has aggregation semantics
- Whether it is a generated column
- Whether it requires a value (NOT NULL)
- Whether it is an auto-increment column
- Whether there is a default value upon insertion
- Whether there is a default value upon update

Furthermore, this command also supports the following variations:

- CREATE TABLE … AS SELECT (to create a table pre-populated with data; also known as CTAS)
- CREATE TABLE … LIKE (to create an empty copy of an existing table)

## Syntax

```sql
CREATE [ TEMPORARY | EXTERNAL ] TABLE [ IF NOT EXISTS ] <table_name>
    (<columns_definition> [ <indexes_definition> ])
    [ ENGINE = <table_engine_type> ]
    [ <key_type> KEY (<key_cols>)
        [ ORDER BY (<cluster_cols>) ]
    ]
    [ COMMENT '<table_comment>' ]
    [ <partitions_definition> ]
    [ DISTRIBUTED BY { HASH (<distribute_cols>) | RANDOM }
        [ BUCKETS { <bucket_count> | AUTO } ]
    ]
    [ <roll_up_definition> ]
    [ PROPERTIES (
          -- Table property
          <table_property>
          -- Additional table properties
          [ , ... ]) 
    ]
```

> Note: `ORDER BY` is supported since 4.1.0

Where:

```sql
columns_definition
  : -- Column definition
    <col_name> <col_type>
      [ KEY ]
      [ <col_aggregate_type> ]
      [ [ GENERATED ALWAYS ] AS (<col_generate_expression>) ]
      [ [NOT] NULL ]
      [ AUTO_INCREMENT(<col_auto_increment_start_value>) ]
      [ DEFAULT <col_default_value> ]
      [ ON UPDATE CURRENT_TIMESTAMP (<col_on_update_precision>) ]
      [ COMMENT '<col_comment>' ]
    -- Additional column definitions
    [ , <col_name> <col_type> [ ... ] ]
```

```sql
indexes_definition
  : -- Index definition
    INDEX [ IF NOT EXISTS ]
      <index_name> (<index_cols>)
      [ USING <index_type> ]
      [ PROPERTIES (
            -- Table property
            <index_property>
            -- Additional table properties
            [ , ... ]) 
      ]
      [ COMMENT '<index_comment>' ]
    -- Additional index definitions
    [ , <index_name> (<index_cols>) [ ... ] ]
```

```sql
partitions_definition
  : AUTO PARTITION BY RANGE(<auto_partition_function>(<auto_partition_arguments>))
    <origin_partitions_definition>
  | AUTO PARTITION BY LIST(<partition_cols>)
    <origin_partitions_definition>
  | PARTITION BY <partition_type> (<partition_cols>)
    <origin_partitions_definition>
```

- Where:

    ```sql
    <origin_partitions_definition>
    : (
        -- Partition definition
        <one_partition_definition>
        -- Additional partition definition
        [ , ... ]
      )

    <one_partition_definition>
    : PARTITION [ IF NOT EXISTS ] <partition_name>
        VALUES LESS THAN <partition_value_list>
    | PARTITION [ IF NOT EXISTS ] <partition_name>
        VALUES [ <partition_lower_bound>, <partition_upper_bound>)
    | FROM <partition_lower_bound> TO <partition_upper_bound>
        INTERVAL <n> [ <datetime_unit> ]
    | PARTITION [ IF NOT EXISTS ] <partition_name>
        VALUES IN {
            (<partition_value> [, <partition_value> [ ... ] ])
            | <partition_value>
        }
    ```

```sql
roll_up_definition
  : ROLLUP (
        -- Rollup definition
        <rollup_name> (<rollup_cols>)
        [ DUPLICATE KEY (<duplicate_cols>) ]
        -- Additional rollup definition
        [ , <rollup_name> (<rollup_cols>) [ ... ] ]
    )
```

## Varaint Syntax

### CREATE TABLE ... AS SELECT (Also Referred to as CTAS)

Generates a table and populates it with data returned from the `query`:

```sql
CREATE
    [ EXTERNAL ]
    TABLE [ IF NOT EXISTS ] <table_name>
    [ ( <column_definitions> ) ]
    [ <index_definitions> ]
    [ ENGINE = <storage_engine_type> ]
    [ <partitioning_key_type> KEY ( <key_columns> )
        [ ORDER BY ( <clustering_columns> ) ]
    ]
    [ COMMENT '<table_description>' ]
    [ <partition_definitions> ]
    [ DISTRIBUTED BY { HASH ( <distribution_columns> ) | RANDOM }
        [ BUCKETS { <number_of_buckets> | AUTO } ]
    ]
    [ <rollup_definitions> ]
    [ PROPERTIES (
          "<table_properties>"
          [ , ... ] 
    ) ]
[ AS ] <query>;
```

> Note: `ORDER BY` is supported since 4.1.0

### CREATE TABLE ... LIKE

Creates a new table with the same column definitions as an existing table, without copying data from the existing table. All properties of the columns will be replicated in the new table. If a list of `rollup` names is specified, the corresponding `rollup` from the original table will also be replicated:

```sql
CREATE TABLE <new_table_name> LIKE <existing_table_name>
[ WITH ROLLUP ( <rollup_list> ) ];
```

## Required Parameters

**<name>**

> Specifies the identifier (i.e., name) of the table; it must be unique within the database where the table is created.
>
> The identifier must start with a letter (any language character if Unicode name support is enabled) and cannot contain spaces or special characters unless the entire identifier string is enclosed in backticks (e.g., ``My Object``).
>
> Identifiers cannot use reserved keywords.
>
> For more details, see [Identifier Requirements](../../../basic-element/object-identifiers.md) and [Reserved Keywords](../../../basic-element/reserved-keywords.md).

**<col_name>**

> Specifies the column identifier (i.e., name). It must be unique within the created table.
>
> The identifier must start with a letter (any language character if Unicode name support is enabled), a digit, or the symbol `@`, and cannot contain spaces or special characters unless the entire identifier string is enclosed in backticks (e.g., ``My Object``).
>
> For more details, see [Identifier Requirements](../../../basic-element/object-identifiers.md) and [Reserved Keywords](../../../basic-element/reserved-keywords.md).

**<col_type>**

> Specifies the data type of the column.
>
> For details on the data types that can be specified for table columns, see the [Data Types](../../../basic-element/sql-data-types/data-type-overview.md) section.

**<query>**

> A required parameter in CTAS. Specifies the SELECT statement that populates the data.

**<source_table>**

> A required parameter in CREATE TABLE ... LIKE. Specifies the original table to be copied.

## Optional Parameters

### Data Model Related Parameters

**<key_type>**

> The data model of the table. Optional values are DUPLICATE (detail model), UNIQUE (primary key model), AGGREGATE (aggregation model). For details on data models, see the [Data Model](../../../../table-design/data-model/intro.mdx) section.

**<key_cols>**

> The key columns of the table. In Doris, Key columns must be the first K columns of the table. Data in a single tablet will be kept in order by these columns. For restrictions on Keys and how to choose Key columns, see the various subsections in the [Data Model](../../../../table-design/data-model/intro.mdx) section.

**<cluster_cols>**

> Data local sort columns, can only be used when the data model is UNIQUE (primary key model). When `<cluster_cols>` is specified, data is sorted by `<cluster_cols>` instead of using `<key_cols>`.

**<col_aggregate_type>**

> The aggregation method of the column. Can only be used when the table is an aggregation model. For details on aggregation methods, see the [Aggregation Model](../../../../table-design/data-model/aggregate.md) section.

### Bucketing Related Parameters

**<distribute_cols> and <bucket_count>**

> Bucketing columns and bucket counts. Detail model bucket columns can be any columns, aggregation model and primary key model bucket columns must be consistent with key columns. Bucket count is any positive integer. For details on bucketing, see the [Manual Bucketing](../../../../table-design/data-partitioning/data-bucketing#1-manually-set-the-number-of-buckets) and [Automatic Bucketing](../../../../table-design/data-partitioning/data-bucketing#2-automatically-set-the-number-of-buckets) sections.

**<distribution_hash_type>**

> Optional Hash bucketing algorithm. Valid values are `crc32` and `identity`; the default is `crc32`. The algorithm is fixed after table creation, inherited by new partitions, and must be identical for all tables in the same Colocation Group. For the complete mapping rules, compatibility requirements, and selection guidance, see [Select the Hash Algorithm](../../../../table-design/data-partitioning/data-bucketing#select-the-hash-algorithm).

### Column Default Value Related Parameters

**[ GENERATED ALWAYS ] AS (<col_generate_expression>)**

> Generated column. Uses the columns before the current column to generate data for the current column through the expression `<col_generate_expression>`. A generated column is a special type of database table column whose value is calculated from the values of other columns, rather than being directly inserted or updated by the user. This feature supports pre-calculating the results of expressions and storing them in the database, suitable for scenarios that require frequent querying or complex calculations.

**AUTO_INCREMENT(<col_auto_increment_start_value>)**

> When importing data, Doris will assign a unique value within the table to rows of data in the auto-increment column that do not specify a value. `<col_auto_increment_start_value>` specifies the starting value for the auto-increment column. For more details on auto-increment columns, see the [Auto-Increment Columns](../../../../table-design/auto-increment.md) section.

**DEFAULT <col_default_value>**

> The default value for the column. When writing without including this column, this default value is used. If the default value is not explicitly set, NULL is used. Available default values include:
>
> - NULL: Available for all types, using NULL as the default value.
> - Numeric literals: Can only be used for numeric types.
> - String literals: Used for string columns; UUID columns also accept valid UUID text defaults.
> - UUID_V4() / UUID_V7(): Dynamic defaults for UUID columns, including their aliases. Values are generated per row when the column is omitted. See the [UUID type](../../../basic-element/sql-data-types/uuid.md).
> - CURRENT_DATE: Can only be used for date types. Uses the current date as the default value.
> - CURRENT_TIMESTAMP [ <defaultValuePrecision> ]: Can only be used for `DATETIME`, `TIMESTAMP_NS`, and `TIMESTAMPTZ` types. Uses the current timestamp as the default value. `<defaultValuePrecision>` can specify the time precision; `TIMESTAMP_NS` supports up to 9 digits.
> - PI: Can only be used for double types. Uses pi as the default value.
> - E: Can only be used for double types. Uses the mathematical constant e as the default value.
> - BITMAP_EMPTY: Can only be used when the column is of bitmap type. Fills an empty bitmap.

**ON UPDATE CURRENT_TIMESTAMP (<col_on_update_precision>)**

> When data is updated, if no value is specified for this column, the current timestamp is used to update the data in this column. Can only be used on tables with a UNIQUE (primary key model).

### Index Related Parameters

**<index_name>**

> Specifies the index identifier (i.e., name). It must be unique within the created table. For more details on identifiers, see [Identifier Requirements](../../../basic-element/object-identifiers.md) and [Reserved Keywords](../../../basic-element/reserved-keywords.md).

**<index_cols>**

> A list of columns to add an index to. Must be existing columns in the table.

**<index_type>**

> The type of index. Currently, only INVERTED is supported.

**<index_property>**

> The properties of the index. For detailed explanations, refer to the [Inverted Index](../../../../table-design/index/inverted-index/overview.md) section.

### Auto Partition Related Parameters

For a detailed introduction to partitioning, see the [Automatic Partitioning](../../../../table-design/data-partitioning/auto-partitioning.md) section.

### Manual Partitioning Related Parameters

For a detailed introduction to partitioning, see the "Manual Partitioning" section.

**<partition_type>**

> Doris supports RANGE partitioning and LIST partitioning. For details, see the [Manual Partitioning](../../../../table-design/data-partitioning/manual-partitioning.md) section.

**<partition_name>**

> The partition identifier (i.e., name). It must be unique within the created table. For more details on identifiers, see [Identifier Requirements](../../../basic-element/object-identifiers.md) and [Reserved Keywords](../../../basic-element/reserved-keywords.md).

**VALUES LESS THAN <partition_value_list>**

> RANGE partitioning. The partition data range is from the lower bound to `<partition_value_list>`.
>
> If it represents the upper bound, `<partition_value_list>` can be simplified to `MAX_VALUE`.
>
> The format of `<partition_value_list>` is as follows: `((col_1_value, ...), (col_1_value, ...), ...)`

**VALUES [ <partition_lower_bound>, <partition_upper_bound>)**

> RANGE partitioning. The partition data range is from `<partition_lower_bound>` to `<partition_upper_bound>`. Only one partition is created.
>
> The format of `<partition_lower_bound>` and `<partition_upper_bound>` is as follows: `(col_1_value, ...)`

**FROM <partition_lower_bound> TO <partition_upper_bound>**

**INTERVAL <n> [ <datetime_unit> ]**

> RANGE partitioning. The partition data range is from `<partition_lower_bound>` to `<partition_value_list>`. A partition is created every `<n>`.
>
> The format of `<partition_lower_bound>` and `<partition_upper_bound>` is as follows: `(col_1_value, ...)`

**VALUES IN {**

​          **(<partition_value> [, <partition_value> [ ... ] ])**

​          **| <partition_value>**

​      **}**

> LIST partitioning. Rows where the partition column equals `<partition_value>` belong to this partition.
>
> The format of `<partition_value>` is as follows: `(col_1_value, ...)`


### Synchronized Materialized View Related

:::caution Note
The functionality of creating synchronized materialized views with rollup is limited and no longer recommended. It is advised to use separate statements to create synchronized materialized views. For details, please refer to the [CREATE MATERIALIZED VIEW](../sync-materialized-view/CREATE-MATERIALIZED-VIEW.md) statement and the [Synchronized Materialized View](../../../../query-acceleration/materialized-view/sync-materialized-view.md) section.
:::

**<rollup_name>**

> The identifier (i.e., name) of the synchronized materialized view. It must be unique within the created table. For more details on identifiers, see [Identifier Requirements](../../../basic-element/object-identifiers.md) and [Reserved Keywords](../../../basic-element/reserved-keywords.md).

**<rollup_cols>**

> The columns included in the synchronized materialized view.

### Table Property Related Parameters

The following references apply to OLAP tables. Set property values as quoted strings in `PROPERTIES ("name" = "value", ...)`. Properties are optional unless a feature requires them; deployment-specific restrictions are stated in the descriptions.

**<table_property>**

| Property Name | Function |
| :------------ | :-------- |
| replication_num | The number of replicas. The default number of replicas is 3. If the number of BE nodes is less than 3, you must specify a number of replicas less than or equal to the number of BE nodes. After version 0.15, this property will automatically convert to the `replication_allocation` property, e.g., `"replication_num" = "3"` will automatically convert to `"replication_allocation" = "tag.location.default:3"`. |
| replication_allocation | Sets the distribution of replicas based on Tags. This property can completely override the functionality of the `replication_num` property. |
| min_load_replica_num | Sets the minimum number of replicas required for a successful data import, with a default value of -1. When this property is less than or equal to 0, it indicates that the majority of replicas must still succeed for the data import. |
| storage_medium | Declares the initial storage medium for table data. |
| storage_cooldown_time | Sets the expiration time for the initial storage medium of the table data. After this time, it will automatically downgrade to the first-level storage medium. |
| colocate_with | When the Colocation Join feature is needed, use this parameter to set the Colocation Group. |
| distribution_hash_type | Hash bucketing algorithm. Valid values are `crc32` (default) and `identity`. This property is valid only with `DISTRIBUTED BY HASH` and cannot be changed after table creation. |
| bloom_filter_columns | A list of column names specified by the user that require the addition of a Bloom Filter index. Each column's Bloom Filter index is independent and not a composite index. For example: `"bloom_filter_columns" = "k1, k2, k3"` |
| compression | Starting from version 4.0.3, the default compression method for Doris tables is ZSTD. Before version 4.0.3, the default compression method was LZ4F. |
| function_column.sequence_col | When using the Unique Key model, you can specify a Sequence column. When Key columns are the same, REPLACE will be performed according to the Sequence column (the larger value replaces the smaller value; otherwise, it cannot be replaced). `function_column.sequence_col` is used to map the sequence column to a specific column in the table, which can be of integer or date/time types (`DATE`, `DATETIME`, `TIMESTAMP_NS`). The type of this column cannot be changed after creation. If `function_column.sequence_col` is set, `function_column.sequence_type` will be ignored. |
| function_column.sequence_type | When using the Unique Key model, you can specify a Sequence column. When Key columns are the same, REPLACE will be performed according to the Sequence column (the larger value replaces the smaller value; otherwise, it cannot be replaced). Here, you only need to specify the type of the sequence column, which supports date/time types (`DATE`, `DATETIME`, `TIMESTAMP_NS`) or integers. Doris will create a hidden sequence column. |
| enable_unique_key_merge_on_write | Whether the Unique table uses the Merge-on-Write implementation. This property was default disabled before version 2.1 and default enabled from version 2.1 onwards. |
| light_schema_change | Whether to use the Light Schema Change optimization. If set to `true`, addition and subtraction operations on value columns can be completed faster and synchronously. This feature is enabled by default in versions 2.0.0 and later. |
| disable_auto_compaction | Whether to disable automatic compaction for this table. If this property is set to `true`, the background automatic compaction process will skip all tablets of this table. |
| enable_duplicate_without_keys_by_default | When set to `true`, if no Unique, Aggregate, or Duplicate is specified when creating a table, a Duplicate model table without sort columns and prefix indexes will be created by default. |
| skip_write_index_on_load | Whether to enable not writing indexes during data import for this table. If this property is set to `true`, indexes will not be written during data import (currently only effective for inverted indexes), but will be delayed until compaction. This can avoid the CPU and IO resource consumption of writing indexes repeatedly during the first write and compaction, improving the performance of high-throughput imports. |
| compaction_policy | Configures the compaction merge policy for this table, supporting only time_series or size_basedtime_series: When the disk volume of rowsets accumulates to a certain size, version merging is performed. The merged rowset is directly promoted to the base compaction phase. This effectively reduces the write amplification of compact in scenarios with continuous imports. This policy will use parameters prefixed with time_series_compaction to adjust the execution of compaction. |
| time_series_compaction_goal_size_mbytes | When the compaction merge policy is time_series, this parameter is used to adjust the size of the input files for each compaction, with the output file size being comparable to the input. |
| time_series_compaction_file_count_threshold | When the compaction merge policy is time_series, this parameter is used to adjust the minimum number of input files for each compaction. If the number of files in a tablet exceeds this configuration, compaction will be triggered. |
| time_series_compaction_time_threshold_seconds | When the compaction merge policy is time_series, this parameter is used to adjust the longest interval between compactions, i.e., a compaction will be triggered if it has not been executed for a long time, in seconds. |
| time_series_compaction_level_threshold | When the compaction merge policy is time_series, this parameter defaults to 1. When set to 2, it is used to control that segments merged once are merged again to ensure that the segment size reaches time_series_compaction_goal_size_mbytes, achieving the effect of reducing the number of segments. |
| group_commit_interval_ms | Configures the Group Commit batch interval for this table. The unit is ms, with a default value of 10000ms, i.e., 10s. The timing of Group Commit depends on which of `group_commit_interval_ms` and `group_commit_data_bytes` reaches the set value first. |
| group_commit_data_bytes | Configures the Group Commit batch data size for this table. The unit is bytes, with a default value of 134217728, i.e., 128MB. The timing of Group Commit depends on which of `group_commit_interval_ms` and `group_commit_data_bytes` reaches the set value first. |
| enable_mow_light_delete | Whether to enable writing Delete predicate with Delete statements on Unique tables with Mow. If enabled, it will improve the performance of Delete statements, but partial column updates after Delete may result in some data errors. If disabled, it will reduce the performance of Delete statements to ensure correctness. The default value of this property is `false`. This property can only be enabled on Unique Merge-on-Write tables. |
| Dynamic Partitioning Related Properties | For dynamic partitioning, refer to [Data Partitioning - Dynamic Partitioning](../../../../table-design/data-partitioning/dynamic-partitioning) |
| enable_unique_key_skip_bitmap_column | Whether to enable the [Flexible Column Update feature](../../../../data-operate/update/partial-column-update.md#flexible-column-update) on Unique Merge-on-Write tables. This property can only be enabled on Unique Merge-on-Write tables. |
| changelog.enable | Enables [changelog](../../../../data-operate/incremental/changelog) on the table to record row-level changes for Table Stream consumption and `@incr` incremental queries. Only Duplicate Key tables and Unique Key Merge-on-Write tables (without cluster keys) are supported. Can only be enabled at table creation and cannot be disabled afterwards; cannot be combined with `binlog.enable` (CCR). Requires `enable_feature_changelog = true` on the FE. Available since 5.0.0. |
| changelog.need_historical_value | Whether the changelog records the values before a change (the before image), default `false`. Only Unique Key Merge-on-Write tables can set it to `true`; `min_delta` / `detail` Table Streams depend on it. Cannot be changed after creation. |
| changelog.ttl_seconds | Retention period of the change records in seconds, default `86400` (one day); must be greater than `0`. Can be changed with `ALTER TABLE`. |

#### Additional OLAP Table Properties

| Property | Value type | Default | Description |
| --- | --- | --- | --- |
| `short_key` | Integer | Automatically calculated | Number of leading sort columns used by the prefix index. Must be positive and no larger than the number of sort columns; a VARCHAR column can only be the last selected column. |
| `bloom_filter_fpp` | Double | `0.05` | False-positive probability for `bloom_filter_columns`, in `[0.0001, 0.05]`. Effective only when Bloom Filter columns are configured. See [Bloom Filter](../../../../table-design/index/bloomfilter.md). |
| `storage_type` | String | `COLUMN` | Storage organization. Only `COLUMN` is accepted. Enable an additional row-format copy with the row-store properties below. |
| `storage_format` | String | `V2` | Segment storage format: `V2`, `V3`, or `default` (`V2`). `V3` is available since 4.1.0 and stores column metadata externally. See [Storage Format](../../../../table-design/storage-format.md). |
| `inverted_index_storage_format` | String | FE configuration | Inverted index format: `V2`, `V3`, or `default`; `SNII` is also supported since 4.2.0. Omitted or `default` uses FE configuration `inverted_index_storage_format`. New V1 indexes are rejected since 4.1.5. See [Inverted Index](../../../../table-design/index/inverted-index/overview.md). |
| `store_row_column` | Boolean | `false` | Stores an additional row-format copy of all columns. Requires `light_schema_change = true`; Aggregate Key tables are unsupported. See [Row Store](../../../../table-design/row-store.md). |
| `row_store_columns` | String | Unset | Comma-separated existing column names, for example `k,v1,v2`, to store in row format. Setting this list enables row store for those columns; Aggregate Key tables are unsupported. See [Row Store](../../../../table-design/row-store.md). |
| `row_store_page_size` | Long | `16384` | Row-store page size in bytes. Must be positive; rounded up to a multiple of 4096 bytes. |
| `storage_page_size` | Long | `65536` | Column data page size in bytes, from `4096` to `10485760`; rounded up to a multiple of 4096 bytes. |
| `storage_dict_page_size` | Long | `262144` | Dictionary page size in bytes, from `0` to `104857600`; rounded up to a multiple of 4096 bytes. |
| `storage_policy` | String | Unset | Existing remote-storage policy for a compute-storage coupled table. Unsupported for Unique Key Merge-on-Write tables; ignored in compute-storage decoupled mode. See [Remote Storage](../../../../table-design/tiered-storage/remote-storage.md). |
| `storage_vault_name` | String | Database vault, then default vault | Storage Vault name in compute-storage decoupled mode. The vault must exist, and the user needs `USAGE` on it. Table configuration overrides the database and default vault. See [Managing Storage Vault](../../../../compute-storage-decoupled/managing-storage-vault.md). |
| `file_cache_ttl_seconds` | Long | `0` | TTL cache protection duration in seconds in compute-storage decoupled mode. `0` uses ordinary caching. Since 4.1.4, the validated range is `0` to `4611686018427387903`. This is not a data expiration setting. See [File Cache](../../../../compute-storage-decoupled/file-cache/file-cache.md). |
| `estimate_partition_size` | String | Unset | Estimated uncompressed size of one partition, for example `10G`, used with `BUCKETS AUTO` to choose the initial bucket count. See [Bucketing](../../../../table-design/data-partitioning/data-bucketing.md). |
| `mutable` | Boolean | `true` | Whether a partition accepts data loading. `false` makes it immutable. A table-level setting supplies the default for its partitions. |
| `partition.retention_count` | Integer | Unset | Positive number of historical partitions to retain in an AUTO RANGE PARTITION table. Current and future partitions are retained. Cannot be combined with enabled dynamic partitioning since 4.1.4. See [Auto Partitioning](../../../../table-design/data-partitioning/auto-partitioning.md). |
| `vertical_compaction_num_columns_per_group` | Integer | `5` | Number of columns per group during vertical compaction. Must be at least `1`. |
| `time_series_compaction_empty_rowsets_threshold` | Long | `5` | Minimum number of consecutive empty rowsets for prioritized compaction. Must be at least `2`, and requires `compaction_policy = time_series`. |
| `group_commit_mode` | String | `off_mode` | Default Group Commit mode for this table: `off_mode`, `sync_mode`, or `async_mode`. Supported since 4.1.0. A request or session setting takes precedence. See [Group Commit](../../../../data-operate/import/load-best-practices/group-commit-manual.md). |
| `binlog.enable` | Boolean | `false` | Enables CCR binlog for this table. The FE must also enable `enable_feature_binlog`. |
| `binlog.ttl_seconds` | Long | `86400` | CCR binlog retention threshold in seconds. |
| `binlog.max_bytes` | Long | `9223372036854775807` | CCR binlog size threshold for garbage collection, in bytes. |
| `binlog.max_history_nums` | Long | `9223372036854775807` | CCR binlog history-count threshold for garbage collection. |
| `is_being_synced` | Boolean | `false` | Marks a CCR destination table as being synchronized. When `true`, Doris skips its dynamic partition scheduling and ignores colocate/storage-policy settings. Leave this to the CCR workflow. |
| `partition.inverted_index_storage_format` | String | Unset | Since 4.2.0: format for newly created partitions in compute-storage decoupled mode: `V2`, `V3`, or `SNII`. Requires FE configuration `enable_partition_inverted_index_storage_format_rollout = true`; ignored when the switch is off. Does not convert existing partitions. |
| `variant_escape_dots_in_keys` | Boolean | `false` | Supported since 4.2.0. Preserves literal dots in JSON keys across all VARIANT columns of an OLAP table. Set only at table creation. In 4.2.x, both FE settings `enable_variant_v2` and `enable_variant_escape_dots_in_keys` must be enabled. The current development version requires neither setting and defaults to `false` for a regular `CREATE TABLE`. If omitted in CTAS, the new table inherits `true` if any OLAP source table has it enabled. See [examples and restrictions](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#keep-dotted-keys-distinct). |
| `sequence_mapping.<sequence_col>` | String | Unset | Dev: comma-separated Value columns controlled by the named Sequence column. Requires a Unique Key Merge-on-Read table and `light_schema_change = true`. See [Multi-stream Update](../../../../data-operate/update/multi-stream-update-for-unique-model.md). |
| `function_column.enable_row_ttl` | Boolean | `false` | Experimental, since 5.0.0: enables row-level TTL at table creation. Aggregate Key tables and Sequence-column combinations are unsupported. See [Row-level TTL](../../../../data-operate/delete/row-ttl.md). |
| `function_column.ttl_col` | String | Unset | Source Value column for row-level TTL. Must be set together with `function_column.ttl`, and row-level TTL must be enabled. See the source-column constraints in [Row-level TTL](../../../../data-operate/delete/row-ttl.md). |
| `function_column.ttl` | String | Unset | Nonnegative retention duration for source-column TTL, for example `86400` or `1 day`. A value without a unit is in seconds. `0` means expiration at the source timestamp. |
| `function_column.ttl_time_zone` | String | Depends on source type | Time zone for the TTL source column: `UTC`, `Z`, or a fixed offset from `-12:00` to `+14:00`. Required for DATE/DATETIME-family source columns; TIMESTAMPTZ defaults to `+00:00` and accepts only zero offset. |

For feature-specific properties, also see [Dynamic Partitioning](../../../../table-design/data-partitioning/dynamic-partitioning.md). Index `PROPERTIES`, VARIANT column `PROPERTIES`, and asynchronous materialized view properties are separate from these table properties. For automatic statistics collection, set `auto_analyze_policy` with `ALTER TABLE` as described in [Statistics](../../../../query-acceleration/optimization-technology-principle/statistics.md).

## Access Control Requirements

The [user](../../../../admin-manual/auth/authentication-and-authorization.md) executing this SQL command must have at least the following [privileges](../../../../admin-manual/auth/authentication-and-authorization.md):

| Privilege | Object | Description |
| :---------------- | :------------------------ | :----------------------------------------------------------- |
| CREATE_PRIV | Database | |
| SELECT_PRIV | Table, View | Required when executing CTAS to have SELECT_PRIV on the queried table, view, or materialized view |

## Usage Notes

- Since 4.2.0, you can use [UUID](../../../basic-element/sql-data-types/uuid.md) and [TIMESTAMP_NS](../../../basic-element/sql-data-types/date-time/TIMESTAMP-NS.md) as column types. UUID columns cannot be used as RANGE or LIST partition columns.
- Since 4.2.0, Doris validates default values for `CHAR(n)` and `VARCHAR(n)` by their length in UTF-8 bytes. Allow enough bytes for multibyte characters. For example, `VARCHAR(3)` can hold one three-byte Chinese character but cannot hold two.

- The database (Database) must not contain tables (Table) or views (View) with the same name.
- Table names, column names, and rollup names must not use [Reserved Keywords](../../../basic-element/reserved-keywords.md).
- CREATE TABLE ... LIKE:
  - This command can only be used on internal Doris tables.
  - Only explicitly specified rollups will be copied.
  - All synchronized materialized views will not be replicated.
- CREATE TABLE ... AS SELECT (CTAS):
  - Starting with 4.1.6 / 4.2.0, when concurrent requests create an internal table with the same name, only the request that creates the table writes its query results. If another request has already created the table, CTAS with `IF NOT EXISTS` skips both creation and insertion. To append rows to an existing table, use `INSERT INTO ... SELECT`.
  - If the alias of the column name in the SELECT list is a valid column, then column definitions are not required in the CTAS statement; if omitted, column names and data types will be inferred from the base query:
      
    ```sql
    CREATE TABLE <table_name> AS SELECT ...
    ```
  - Alternatively, you can explicitly specify names using the following syntax:
    
    ```sql
    CREATE TABLE <table_name> ( <col1_name>, <col2_name>, ... ) AS SELECT ...
    ```

- Partitioning and Bucketing
  - A table must specify bucketing columns but can opt out of specifying partitions. For detailed information on partitioning and bucketing, refer to the [Data Partitioning](../../../../table-design/data-partitioning/data-bucketing.md) documentation.
  - Tables in Doris can be either partitioned or non-partitioned. This attribute is determined at table creation and cannot be changed afterward. That is, for partitioned tables, partitions can be added or removed in subsequent use, while non-partitioned tables cannot have partitions added later.
  - Partition and bucket columns cannot be altered after table creation; neither the types of partition and bucket columns can be changed nor can these columns be added or removed.
  - The Hash bucketing algorithm cannot be altered after table creation. New partitions inherit the table-level `distribution_hash_type`.
- Dynamic Partitioning
  - The dynamic partitioning feature is primarily used to help users manage partitions automatically. By setting certain rules, the Doris system periodically adds new partitions or removes old ones. For more assistance, refer to the [Dynamic Partitioning](../../../../table-design/data-partitioning/dynamic-partitioning.md) documentation.
- Automatic Partitioning
  - Documentation for automatic partitioning can be found in [Automatic Partitioning](../../../../table-design/data-partitioning/auto-partitioning.md).
- Synchronized Materialized Views
  - Users can create multiple synchronized materialized views (ROLLUP) while creating a table. Synchronized materialized views can also be added after the table is created. Including them in the table creation statement facilitates the one-time creation of all synchronized materialized views.
  - If synchronized materialized views are created at the time of table creation, all subsequent data import operations will synchronously generate data for the materialized views. The number of materialized views may affect the efficiency of data import.
  - For an introduction to materialized views, please refer to the documentation on [Synchronized Materialized Views](../../../../query-acceleration/materialized-view/sync-materialized-view.md).
- Indexes
  - Users can create multiple column indexes while creating a table. Indexes can also be added after the table is created.
  - If indexes are added during subsequent use and there is existing data in the table, all data will need to be rewritten; hence, the time to create an index depends on the current volume of data.


## Examples

### Basic Examples

**Detail Model**

```sql
CREATE TABLE t1
(
  c1 INT,
  c2 STRING
)
DUPLICATE KEY(c1)
DISTRIBUTED BY HASH(c1)
PROPERTIES (
  'replication_num' = '1'
);
```

**Aggregation Model**

```sql
CREATE TABLE t2
(
  c1 INT,
  c2 INT MAX
)
AGGREGATE KEY(c1)
DISTRIBUTED BY HASH(c1)
PROPERTIES (
  'replication_num' = '1'
);
```

**Primary Key Model**

```sql
CREATE TABLE t3
(
  c1 INT,
  c2 INT
)
UNIQUE KEY(c1)
DISTRIBUTED BY HASH(c1)
PROPERTIES (
  'replication_num' = '1'
);
```

**Using Generated Columns**

```sql
CREATE TABLE t4
(
  c1 INT,
  c2 INT GENERATED ALWAYS AS (c1 + 1)
)
DUPLICATE KEY(c1)
DISTRIBUTED BY HASH(c1)
PROPERTIES (
  'replication_num' = '1'
);
```

**Specifying Column Default Values**

```sql
CREATE TABLE t5
(
  c1 INT,
  c2 INT DEFAULT 10
)
DUPLICATE KEY(c1)
DISTRIBUTED BY HASH(c1)
PROPERTIES (
  'replication_num' = '1'
);
```

**Bucketing Method**

```sql
CREATE TABLE t6
(
  c1 INT,
  c2 INT
)
DUPLICATE KEY(c1)
DISTRIBUTED BY RANDOM
PROPERTIES (
  'replication_num' = '1'
);
```

**Automatic Partitioning**

```sql
CREATE TABLE t7
(
  c1 INT,
  c2 DATETIME NOT NULL
)
DUPLICATE KEY(c1)
AUTO PARTITION BY RANGE(date_trunc(c2, 'day')) ()
DISTRIBUTED BY RANDOM
PROPERTIES (
  'replication_num' = '1'
);
```

**Range Partitioning**

```sql
CREATE TABLE t8
(
  c1 INT,
  c2 DATETIME NOT NULL
)
DUPLICATE KEY(c1)
PARTITION BY RANGE(c2) (
  FROM ('2020-01-01') TO ('2020-01-10') INTERVAL 1 DAY
)
DISTRIBUTED BY RANDOM
PROPERTIES (
  'replication_num' = '1'
);
```

**List Partitioning**

```sql
CREATE TABLE t9
(
  c1 INT,
  c2 DATE NOT NULL
)
DUPLICATE KEY(c1)
PARTITION BY LIST(c2) (
  PARTITION p1 VALUES IN (('2020-01-01'),('2020-01-02'))
)
DISTRIBUTED BY RANDOM
PROPERTIES (
  'replication_num' = '1'
);
```

**Storage Medium and Cooldown Time**

```sql
CREATE TABLE example_db.table_hash
(
    k1 BIGINT,
    k2 LARGEINT,
    v1 VARCHAR(2048),
    v2 SMALLINT DEFAULT "10"
)
UNIQUE KEY(k1, k2)
DISTRIBUTED BY HASH (k1, k2) BUCKETS 32
PROPERTIES(
    "storage_medium" = "SSD",
    "storage_cooldown_time" = "2015-06-04 00:00:00"
);
```

**Setting Table's Cold-Hot Tiered Data Migration Strategy with `storage_policy` Property**

1. You need to create an s3 resource and storage policy first for the table to successfully associate with the migration strategy.

    ```sql
    -- Non-partitioned table
    CREATE TABLE IF NOT EXISTS create_table_use_created_policy 
    (
        k1 BIGINT,
        k2 LARGEINT,
        v1 VARCHAR(2048)
    )
    UNIQUE KEY(k1)
    DISTRIBUTED BY HASH (k1) BUCKETS 3
    PROPERTIES(
        "storage_policy" = "test_create_table_use_policy",
        "replication_num" = "1"
    );

    -- Partitioned table
    CREATE TABLE create_table_partion_use_created_policy
    (
        k1 DATE,
        k2 INT,
        V1 VARCHAR(2048) REPLACE
    ) PARTITION BY RANGE (k1) (
        PARTITION p1 VALUES LESS THAN ("2022-01-01") ("storage_policy" = "test_create_table_partition_use_policy_1" ,"replication_num"="1"),
        PARTITION p2 VALUES LESS THAN ("2022-02-01") ("storage_policy" = "test_create_table_partition_use_policy_2" ,"replication_num"="1")
    ) DISTRIBUTED BY HASH(k2) BUCKETS 1;
    ```

**Colocation Group**

```sql
CREATE TABLE t1 (
    id int(11) COMMENT "",
    value varchar(8) COMMENT ""
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 10
PROPERTIES (
    "colocate_with" = "group1"
);

CREATE TABLE t2 (
    id int(11) COMMENT "",
    value1 varchar(8) COMMENT "",
    value2 varchar(8) COMMENT ""
)
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 10
PROPERTIES (
    "colocate_with" = "group1"
);
```

**Index**

```sql
CREATE TABLE example_db.table_hash
(
    k1 TINYINT,
    k2 DECIMAL(10, 2) DEFAULT "10.5",
    v1 CHAR(10) REPLACE,
    v2 INT SUM,
    INDEX k1_idx (k1) USING INVERTED COMMENT 'my first index'
)
AGGREGATE KEY(k1, k2)
DISTRIBUTED BY HASH(k1) BUCKETS 32
PROPERTIES (
    "bloom_filter_columns" = "k2"
);
```

**Setting Table's Replication Properties**

```sql
CREATE TABLE example_db.table_hash
(
    k1 TINYINT,
    k2 DECIMAL(10, 2) DEFAULT "10.5"
)
DISTRIBUTED BY HASH(k1) BUCKETS 32
PROPERTIES (
    "replication_allocation"="tag.location.group_a:1, tag.location.group_b:2"
);
```

**Dynamic Partitioning**

This table creates partitions 3 days in advance and deletes partitions from 3 days ago. For example, if today is `2020-01-08`, it will create partitions named `p20200108`, `p20200109`, `p20200110`, `p20200111`. The partition ranges are as follows:

```Plain
[types: [DATE]; keys: [2020-01-08]; ‥types: [DATE]; keys: [2020-01-09]; )
[types: [DATE]; keys: [2020-01-09]; ‥types: [DATE]; keys: [2020-01-10]; )
[types: [DATE]; keys: [2020-01-10]; ‥types: [DATE]; keys: [2020-01-11]; )
[types: [DATE]; keys: [2020-01-11]; ‥types: [DATE]; keys: [2020-01-12]; )
```

```sql
CREATE TABLE example_db.dynamic_partition
(
    k1 DATE,
    k2 INT,
    k3 SMALLINT,
    v1 VARCHAR(2048),
    v2 DATETIME DEFAULT "2014-02-04 15:36:00"
)
DUPLICATE KEY(k1, k2, k3)
PARTITION BY RANGE (k1) ()
DISTRIBUTED BY HASH(k2) BUCKETS 32
PROPERTIES(
    "dynamic_partition.time_unit" = "DAY",
    "dynamic_partition.start" = "-3",
    "dynamic_partition.end" = "3",
    "dynamic_partition.prefix" = "p",
    "dynamic_partition.buckets" = "32" 
);
```

**Setting Dynamic Partition's Replication Properties**

```sql
CREATE TABLE example_db.dynamic_partition
(
    k1 DATE,
    k2 INT,
    k3 SMALLINT,
    v1 VARCHAR(2048),
    v2 DATETIME DEFAULT "2014-02-04 15:36:00"
)
PARTITION BY RANGE (k1) ()
DISTRIBUTED BY HASH(k2) BUCKETS 32
PROPERTIES(
    "dynamic_partition.time_unit" = "DAY",
    "dynamic_partition.start" = "-3",
    "dynamic_partition.end" = "3",
    "dynamic_partition.prefix" = "p",
    "dynamic_partition.buckets" = "32",
    "dynamic_partition.replication_allocation" = "tag.location.group_a:3"
 );
```

### CTAS Example

```sql
CREATE TABLE t10
PROPERTIES (
  'replication_num' = '1'
)
AS SELECT * FROM t1;
```

### CREATE TABLE ... LIKE Example

```sql
CREATE TABLE t11 LIKE t10;
```
