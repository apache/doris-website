---
{
    "title": "Iceberg Catalog",
    "language": "zh-CN",
    "description": "Apache Doris Iceberg Catalog 完整指南：支持 HMS、Glue、REST 等多种元数据服务，实现数据湖查询加速、数据读写、分区管理、Schema 变更等功能，提供 HDFS、S3、OSS 等存储系统集成方案。"
}
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

Doris 支持通过多种元数据服务访问 Iceberg 表数据。除支持数据读取外，Doris 也支持对 Iceberg 表进行写入操作，包括 INSERT、INSERT OVERWRITE、UPDATE、DELETE 和 MERGE INTO。

Iceberg PME 加密读取计划自 Doris 5.0.0 起通过 HMS 和 REST Catalog 支持。该能力仅支持读取，需要单独满足 KMS、私有双向 TLS 和部署前提；下文通用的写入及元数据表能力不代表支持加密表。详见 [Iceberg 加密读取（PME）](iceberg-catalog/iceberg-encryption.md)。

[使用 Docker 快速体验 Apache Doris & Iceberg](../best-practices/doris-iceberg.md)

:::tip
用户可以通过 Hive Catalog 访问使用 Hive Metastore 作为元数据的 Iceberg 表。但依然推荐直接使用 Iceberg Catalog 以避免一些兼容性问题。
:::

## 适用场景

| 场景 | 说明                 |
| ---- | ------------------------------------------------------- |
| 查询加速 | 利用 Doris 分布式计算引擎，直接访问 Iceberg 数据进行查询加速。                 |
| 数据集成 | 读取 Iceberg 数据并写入到 Doris 内表。或通过 Doris 计算引擎进行 ZeroETL 操作。 |
| 数据写回 | 将任意 Doris 支持读取的数据源数据进行加工后，写回到 Iceberg 表存储。              |

:::tip
如果要将业务数据库中的数据持续同步到供 Doris 查询的 Iceberg 表，可以使用支持 CDC 的开源数据抽取与加载工具 OLake Go。请参阅 [OLake 集成指南](../../connection-integration/data-integration/olake.md)。
:::

## 配置 Catalog

### 语法

```sql
CREATE CATALOG [IF NOT EXISTS] catalog_name PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = '<iceberg_catalog_type>',
    'warehouse' = '<warehouse>', --optional
    {MetaStoreProperties},
    {StorageProperties},
    {IcebergProperties},
    {CommonProperties}
);
```

* `<iceberg_catalog_type>`

  Iceberg Catalog 的类型，支持以下几种：

  * `hms`：使用 Hive Metastore 作为元数据服务。

  * `rest`：兼容 Iceberg Rest Catalog 接口的元数据服务。

  * `hadoop`：直接访问文件系统上存储的元数据。

  * `glue`：使用 AWS Glue 作为元数据服务。

  * `dlf`：使用阿里云 DLF 作为元数据服务。

  * `s3tables`：使用 AWS S3 Tables Catalog 访问 [S3 Table Bucket](https://aws.amazon.com/s3/features/tables/)。

* `<warehouse>`

    Iceberg 的仓库路径。当 `<iceberg_catalog_type>` 为 `hadoop` 时，需指定该参数。

    `warehouse` 的路径必须指向 `Database` 路径的上一级。如您的表路径是 `s3://bucket/path/to/db1/table1`，那么 `warehouse` 应该是 `s3://bucket/path/to/`。

* `{MetaStoreProperties}`

    MetaStoreProperties 部分用于填写 Metastore 元数据服务连接和认证信息。具体可参阅【支持的元数据服务】部分。

* `{StorageProperties}`

    StorageProperties 部分用于填写存储系统相关的连接和认证信息。具体可参阅【支持的存储系统】部分。

* `{IcebergProperties}`

    IcebergProperties 部分用于填写一些 Iceberg Catalog 特有的参数。

    - `list-all-tables`

        自 3.1.2 版本支持。

        针对以 Hive Metastore 作为元数据服务的 Iceberg Catalog。默认为 `true`。在默认情况下，`SHOW TABLES` 操作会罗列出当前 Database 下的所有类型的 Table（Hive Metastore 中可能存储了非 Iceberg 类型的表）。

        这种方式性能最好。如果设置为 `false`，则 Doris 会逐一检查每个 Table 的类型，并只返回 Iceberg 类型的 Table。该模式在表很多的情况下，性能会比较差。

    - `iceberg.rest.view-enabled`

        自 4.0.6 版本支持。

        仅对 Iceberg REST Catalog 生效。是否启用 View 相关操作（包括 `listViews`、`loadView`、`viewExists`、`dropView` 等）。默认为 `true`。

        部分 Iceberg REST Catalog 实现虽然暴露了 Table 相关 API，但 View 相关 API 不可用或会返回错误。由于 Doris 在执行 `SHOW TABLES` 时会调用 `ViewCatalog.listViews()` 以将 View 从 Table 列表中过滤掉，因此此类 REST 服务可能导致 `SHOW TABLES` 及表元数据加载失败。

        遇到上述情况时，可将该参数设置为 `false`，Doris 将跳过所有 View 相关操作，使 `SHOW TABLES` 等元数据操作可以正常工作。

    - `iceberg.view.dialect-mode`

        自 5.0.0 版本支持。

        仅支持 `rest` 和 `hms` 类型的 Iceberg Catalog，在其他类型上设为 `true` 会报错。是否开启 Iceberg 视图的方言模式，默认为 `false`。开启后，Doris 执行视图中保存的 Doris SQL，并按 Iceberg 视图规范解析表名、检查结果列和权限。详见 [Iceberg 视图的方言模式](#view-dialect-mode)。

    - `iceberg.view.catalog-mapping.<name>`

        自 5.0.0 版本支持。

        仅在方言模式下生效。将视图 SQL 中使用的 Catalog 名或视图记录的默认 Catalog 名 `<name>` 映射为 Doris 中的 Catalog 名，默认不映射。详见[表名解析与 Catalog 映射](#view-dialect-mode-name-resolution)。

    - `iceberg.view.compatible-dialects`

        自 5.0.0 版本支持。

        预留参数，目前没有作用。默认值为 `spark`。用逗号分隔时，每个非空项只能是 `spark`，不区分大小写。

    - `iceberg.hms.hive-view.enabled`

        自 5.0.0 版本支持。

        仅支持 `hms` 类型的 Iceberg Catalog，在其他类型上设为 `true` 会报错。是否列出并查询 Hive Metastore 中的传统 Hive 视图，默认为 `false`。详见[读取 Hive Metastore 中的 Hive 视图](#iceberg-hms-hive-views)。

* `{CommonProperties}`

    CommonProperties 部分用于填写通用属性。请参阅[数据目录概述](../catalog-overview.md)中【通用属性】部分。

## 元数据缓存 {#meta-cache}

为了提升访问外部数据源的性能，Apache Doris 会缓存 Iceberg 的元数据，包括已加载的表元数据、分区数据、Manifest、派生的分区投影、最新 Snapshot ID 以及推断出的文件格式。

:::tip
Doris 4.1.x 之前的版本，元数据缓存主要由 FE 配置项全局控制，详见[元数据缓存](../meta-cache)。
自 Doris 4.1.x 起，Iceberg Catalog 的外表元数据缓存使用统一的 `meta.cache.*` 键配置。下文的模块描述当前版本；Doris 4.1.x 和 4.2.x 的模块集合与此不同，见本页的 4.x 版本。
:::

### 缓存属性配置 {#meta-cache-unified-model}

每个缓存模块使用统一的配置键格式：`meta.cache.<engine>.<entry>.{enable,ttl-second,capacity,max-weight}`。Iceberg 的 `<engine>` 为 `iceberg`。`meta.cache.iceberg.table.ttl-second` 是共享的 TTL 开关：它既是 `table` 和 `partition` 模块的默认 TTL，也是没有独立 `<entry>` 名的各缓存的 TTL。设为 `0` 时这些缓存全部关闭，每次查询实时读取最新 Snapshot。

| 属性 | 示例 | 含义 |
|---|---|---|
| `enable` | `true/false` | 是否开启该缓存模块。 |
| `ttl-second` | `600`、`0`、`-1` | `0` 表示关闭该模块（立即生效，可用于查看最新数据）；`-1` 表示永不过期；其他正整数表示按访问时间计算的 TTL 秒数。 |
| `capacity` | `10000` | 缓存条目数上限。`0` 表示关闭该模块。 |
| `max-weight` | `1GB` | 自 Doris 4.1.4 起支持。可选的模块估算保留内存上限。必须为正数，`0` 会被拒绝。只有下表标注的模块接受该属性。 |

**生效逻辑：** 模块在 `enable=true`、`ttl-second != 0` 且 `capacity > 0` 时生效。FE 总上限、Catalog 上限或模块上限存在时，还会按估算内存控制准入，详见 [外表元数据缓存内存管理](../external-meta-cache-memory-management)。

### 缓存模块 {#meta-cache-unified-modules}

以下模块拥有独立配置键并接受 `max-weight`：

| 模块（`<entry>`） | 属性键前缀 | `ENTRY_NAME` | 缓存内容与影响 | 默认 enable / TTL / capacity |
|---|---|---|---|---|
| `table` | `meta.cache.iceberg.table.` | `iceberg-table` | 已加载的 Iceberg 表元数据。影响：减少访问 Catalog 和读取元数据文件的次数。 | `true` / 86400 秒 / 1000 |
| `partition` | `meta.cache.iceberg.partition.` | `iceberg-partition` | 表快照的原始分区数据。 | `true` / 与 `table` 相同 / 1000 |
| `manifest` | `meta.cache.iceberg.manifest.` | `iceberg-manifest` | 解析后的 Manifest 内容。只有 `enable` 为 `true` 时扫描规划才会使用，默认 `false`。 | 缓存本身 `true`，是否使用默认 `false` / 不过期 / 100000 |
| `partition_view` | `meta.cache.iceberg.partition_view.` | `iceberg.mvcc-partition-view`、`iceberg.list-partitions-view` | 两种派生分区投影，共用一个模块上限。 | `true` / 86400 秒 / 1000 |

以下缓存没有 `<entry>` 名，只受 Catalog 和 FE 总内存上限约束，TTL 取自 `meta.cache.iceberg.table.ttl-second`：`iceberg-latest-snapshot`（最新 Snapshot ID）、`iceberg-format`（推断出的文件格式）、`iceberg-comment`（表注释，仅为使用 vended credentials 的 REST Catalog 创建）和 `iceberg-equality-delete-field-ids`。

Iceberg 表的列结构由共享的 `default` 引擎缓存（`meta.cache.default.schema.*`）。

:::note
`iceberg.rest.session` 为 `user` 时，不会创建 `table`、`partition`、`partition_view`、latest-snapshot 和 format 缓存，因为共享缓存会绕过按用户的鉴权。使用 vended credentials 的 REST Catalog 也不会创建 `table` 缓存。
:::

### 旧参数映射与转换 {#meta-cache-mapping}

| 旧属性键 | 统一键 | 说明 |
|---|---|---|
| `schema.cache.ttl-second` | `meta.cache.default.schema.ttl-second` | 表结构缓存的过期时间 |

### 最佳实践 {#meta-cache-best-practices}

* **实时访问最新数据**：希望每次查询都看到 Iceberg 表的最新 Snapshot 时，将 `meta.cache.iceberg.table.ttl-second` 设为 `0`。
  ```sql
  -- 关闭 table、partition、latest-snapshot 和 format 缓存，实时读取最新 Snapshot
  ALTER CATALOG iceberg_ctl SET PROPERTIES ("meta.cache.iceberg.table.ttl-second" = "0");
  ```
* **性能优化**：
    * 开启 Manifest 缓存可以显著加速大表的查询规划。Manifest 很大时用 `max-weight` 限制其内存：
      ```sql
      ALTER CATALOG iceberg_ctl SET PROPERTIES (
        "meta.cache.iceberg.manifest.enable" = "true",
        "meta.cache.iceberg.manifest.max-weight" = "1GB"
      );
      ```
    * Catalog 属性修改成功后，受影响的元数据缓存会被丢弃，并在下一次访问时按新配置重建。修改 `meta.cache.max-weight` 或 `schema.cache.ttl-second` 会丢弃该 Catalog 的全部缓存；修改 `meta.cache.<engine>.<entry>.*` 只丢弃对应引擎的缓存。正在执行的查询不受影响。

### 可观测性 {#meta-cache-unified-observability}

可以通过 `information_schema.catalog_meta_cache_statistics` 系统表观察缓存指标。`ENTRY_NAME` 显示上表中列出的名称，`default` 引擎的行是所有 Catalog 共享的表结构缓存：

```sql
SELECT engine_name, entry_name,
       effective_enabled, ttl_second, capacity,
       estimated_size, hit_rate, max_weight, estimated_weight
FROM information_schema.catalog_meta_cache_statistics
WHERE catalog_name = 'iceberg_ctl'
ORDER BY engine_name, entry_name;
```

系统表说明请参阅 [catalog_meta_cache_statistics](../../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics)。

## 支持的 Iceberg 版本

| Doris 版本 | Iceberg SDK 版本 |
| --- | --- |
| 2.1 | 1.6.1 |
| 3.0 | 1.6.1 |
| 3.1 | 1.9.1 |
| 4.0 | 1.9.1 |
| 4.1.4 / 4.1.4.1 | 1.10.1 |
| 4.1.5+ | 1.11.0 |
| dev（master） | 1.12.0 |

## 元数据与读取异常（4.1.5 起）

- `DESCRIBE`、`SHOW COLUMNS` 和 `SHOW CREATE TABLE` 保留 Iceberg 当前 Schema 声明的 required / optional 属性；扫描时仍需处理演化造成的缺失字段，不能将展示的非空声明当作所有历史文件都存在该字段的保证。
- dev 版本逐行修改使用的数据文件分区信息不再依赖旧 Row ID 中的分区字段类型，因此 4.1.5 的 `Cannot produce Iceberg row IDs with unsupported partition types in spec ...` 限制不适用于当前实现。
- 已提交快照的数据文件或删除文件缺失时，查询报错，不会受 `ignore_not_found_file_in_external_table=true` 影响而跳过。应恢复缺失对象，或选择文件完整的有效快照。
- 表属性 `schema.name-mapping.default` 必须是合法的 Iceberg Name Mapping JSON 数组。无效时数据扫描会报错，不再按当前列名容错读成 NULL。应在 Spark 等写入端修复或删除该属性，再刷新 Doris 表；元数据系统表查询不执行这项数据扫描校验。

## 支持的 Iceberg 格式

* 支持 Iceberg V1/V2 格式。

* 支持 Position Delete 和 Equality Delete。

* 支持读取 Deletion Vector（自 4.1.0 版本支持）。

## 支持的元数据服务

* [Hive Metastore](../metastores/hive-metastore.md)

* [AWS Glue](../metastores/aws-glue.md)

* [Aliyun DLF](../metastores/aliyun-dlf.md)

* [Iceberg Rest Catalog](../metastores/iceberg-rest.md)

* [Iceberg JDBC Catalog](../metastores/iceberg-jdbc.md) (自 4.1.0 版本支持)

* [FileSystem](../metastores/filesystem.md)

> 注意：不同 Doris 版本所支持的服务类型和参数略有区别，请参阅【基础示例】章节。

## Iceberg Catalog 功能支持矩阵

| 元数据服务           | 表查询 | 视图查询 | DDL 操作       | 数据写回       | 系统表 (3.1+ 支持) |
| -------------------- | ------ | -------- | -------------- | -------------- | ------------------ |
| Hive MetaStore       | ✅     | ✅       | ✅             | ✅             | ✅                 |
| AWS Glue             | ✅     | ✅       | ❌             | ❌             | ✅                 |
| Aliyun DLF           | ✅     | ✅       | ❌             | ❌             | ❌                 |
| Iceberg Rest Catalog | ✅     | ✅       | 取决于服务提供方 | 取决于服务提供方 | 取决于服务提供方   |
| FileSystem           | ✅     | ✅       | ✅             | ✅             | ✅                 |

`labels` 系统表自 5.0.0 版本起支持，且仅适用于 Iceberg REST Catalog，详见下文 [labels](#labels)。

## 支持的存储系统

* [HDFS](../storages/hdfs.md)

* [AWS S3](../storages/s3.md)

* [Google Cloud Storage](../storages/gcs.md)

* [Azure Blob](../storages/azure-blob.md)

* [Apache Ozone](../storages/ozone.md)（自 4.0.4 起支持）

* [阿里云 OSS](../storages/aliyun-oss.md)

* [腾讯云 COS](../storages/tencent-cos.md)

* [华为云 OBS](../storages/huawei-obs.md)

* [MINIO](../storages/minio.md)
* [SeaweedFS](../storages/seaweedfs.md)

> 注意：不同 Doris 版本所支持的服务类型和参数略有区别，请参阅【基础示例】章节。

## 支持的数据格式

* [Parquet](../file-formats/parquet.md)

* [ORC](../file-formats/orc.md)

* [Avro](../file-formats/avro.md)（Doris 5.0.0 起，实验性功能，仅支持读取）

自 4.1.4 版本起，文件格式按每个数据文件（Split）单独判定，因此**同一张 Iceberg 表中同时存在 Parquet 和 ORC 数据文件时也可以正常查询**。

自 4.1.4 版本起，Iceberg 的 Identity 分区元数据会随每个 Split 下发，路径分区键覆盖表所有 Partition Spec 中的 Identity 列。因此经历过 **Partition Evolution** 的表，其分区列取值在查询中也能正确返回。

Doris 5.0.0 起，实验性 Avro 功能支持读取数据文件、Equality Delete 和 Position Delete 文件，以及混合 Parquet、ORC、Avro 的快照。Avro 须满足[实验性功能前置条件](../file-formats/avro.md)，不支持写出 Avro。

## 列类型映射

请参阅 [Iceberg 与 Doris 数据类型映射](iceberg-catalog/doris-type-mapping.md)，了解读取时的类型映射、精度和不支持的类型。

### Iceberg V3 的纳秒时间戳和 Variant

自 4.2.0 起，不带时区的 `timestamp_ns` 与 [TIMESTAMP_NS](../../sql-manual/basic-element/sql-data-types/date-time/TIMESTAMP-NS.md) 双向映射，嵌套字段也保留 9 位小数秒。使用格式版本 3。在 4.2.0 中，请保持 `enable_file_scanner_v2=true`。当前开发版始终使用 File Scanner V2。带时区的 `timestamptz_ns` 暂不支持。普通 `timestamp` 仍为微秒精度。

读取 Iceberg Parquet 的 Variant 列时，Doris 使用 Variant V2 执行格式，可以直接[分组、去重和等值关联](../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#comparison-grouping-and-ordering)。读写限制如下。

- 向含 Variant 的表写入时，要求 `format-version=3`、文件格式为 Parquet，且 `write.parquet.shred-variants` 为 `false`。写入只支持未拆分的编码。
- 已有表的顶层和嵌套 Variant 字段均可写入。通过 Doris 建表或新增 Variant 列时只支持顶层列，默认值只能是 `NULL`。
- 源列为 VARIANT 时须使用 V2 执行格式。在 4.2.0 中，若源列来自 Doris 内表，请先检查 FE 的 `enable_variant_v2`。当前开发版始终使用 V2 执行格式。

### 创建二进制列 {#iceberg-binary-columns}

自 Doris 5.0.0 版本起，在 Iceberg Catalog 中执行 `CREATE TABLE` 或 `CREATE TABLE AS SELECT`（CTAS）时，可以使用 `VARBINARY` 和 `VARBINARY(n)`。Iceberg 的 `STRING` 要求数据符合 UTF-8 编码。如果原始字节中可能包含无效的 UTF-8 序列，请使用这两种二进制类型。

无论是顶层列、`ARRAY` 元素、`MAP` 的键和值，还是 `STRUCT` 字段，Doris 都将这两种类型映射为 Iceberg 的 `BINARY`。

`VARBINARY(n)` 中的 `n` 表示最大字节数，而 Iceberg 的 `FIXED(n)` 要求每个值恰好为 `n` 字节。因此，Doris 会创建变长的 `BINARY` 列，不保留声明的长度。例如，建表时声明为 `VARBINARY(16)` 的列，在 `DESCRIBE` 中显示为 `varbinary(2147483647)`。

将 `iceberg_catalog` 和 `iceberg_db` 替换为已有的 Iceberg Catalog 和数据库名，并确保有建表、写入和查询权限。下面的示例写入非 UTF-8 字节和一个长度为 2 字节的数组元素，再用 `HEX` 验证 CTAS 后的字节内容。

```sql
SWITCH iceberg_catalog;
USE iceberg_db;

CREATE TABLE binary_columns (
    id INT,
    payload VARBINARY,
    arr ARRAY<VARBINARY(4)>
);

INSERT INTO binary_columns VALUES (1, X'FFFEF8', [X'FFFE']);

CREATE TABLE binary_ctas AS SELECT id, payload, arr FROM binary_columns;

SELECT id, HEX(payload), HEX(arr[1]) FROM binary_ctas;
```

```text
1  FFFEF8  FFFE
```

`ALTER TABLE ... ADD COLUMN` 不支持添加 `VARBINARY` 列。用 `MODIFY COLUMN` 修改已有列的注释等属性时，`BINARY` 列应指定为 `VARBINARY`，`FIXED(n)` 列应指定为 `VARBINARY(n)`。这样会保留原有的 Iceberg 类型，不能将其他类型转换为 `BINARY`。

### 空间类型（Iceberg V3） {#iceberg-spatial-types}

:::tip[版本支持]
从 Doris 5.0.0 起支持 Iceberg V3 Parquet 表的空间列。使用前，请将参与查询的 FE 和 BE 都升级到 5.0.0 或更高版本。
:::

Doris 将 Iceberg 的 `geometry` 和 `geography` 分别映射为 `GEOMETRY` 和 `GEOGRAPHY`。除了单独作为一列，空间值也可以作为数组元素、MAP 的值或 STRUCT 的字段。这些类型可以嵌套，MAP 的键须使用普通类型。

[查询已有表](#iceberg-spatial-read) · [写入并读取一个点](#iceberg-spatial-example) · [空间函数](#iceberg-spatial-functions) · [SQL 和存储限制](#iceberg-spatial-limits)

#### 类型和默认值

| 类型声明 | 默认参数 | 保存的信息 |
| --- | --- | --- |
| `GEOMETRY('<crs>')` | `OGC:CRS84` | 坐标及其坐标参考系统（CRS）。 |
| `GEOGRAPHY('<crs>', '<algorithm>')` | `OGC:CRS84`、`spherical` | 经纬度及定义边的算法。 |

GEOGRAPHY 支持保存 `spherical`、`vincenty`、`thomas`、`andoyer` 和 `karney`。Doris 保留表定义中的 CRS 和算法。更换类型参数不会转换坐标。

#### 查询已有表 {#iceberg-spatial-read}

在 MySQL 客户端直接查询空间列即可显示 WKT 文本，包括 Z、M 坐标和 EMPTY 图形。把示例中的 Catalog、数据库、表名和列名换成实际名称。

```sql
SELECT id, geom
FROM iceberg_catalog.spatial_db.spatial_values
ORDER BY id
LIMIT 10;
```

对下方示例表执行这条查询，`id` 为 1 的行显示 `POINT (1 2)`，`id` 为 2 的行显示 `NULL`。

#### 写入并读取一个点 {#iceberg-spatial-example}

准备一个 Iceberg Catalog 和数据库，并确保有建表、写入和查询权限。若还没有 Catalog，参见 [Iceberg REST 元数据服务](../metastores/iceberg-rest.md)。把示例中的 `iceberg_catalog` 和 `spatial_db` 换成实际名称。

下面用两个 WKB 构造函数写入点 `(1, 2)`，再用 `ST_AsText` 查看坐标。第二行演示 SQL NULL 的读写结果。

```sql
SWITCH iceberg_catalog;
USE spatial_db;
CREATE TABLE spatial_values (id INT, geom GEOMETRY, geog GEOGRAPHY)
ENGINE=ICEBERG PROPERTIES ('format-version'='3', 'write.format.default'='parquet');
INSERT INTO spatial_values VALUES
(1, ST_GeometryFromWKBTyped('0101000000000000000000F03F0000000000000040'),
    ST_GeogFromWKB('0101000000000000000000F03F0000000000000040')),
(2, NULL, NULL);
SELECT id, ST_AsText(geom), ST_AsText(geog) FROM spatial_values ORDER BY id;
```

```text
1  POINT (1 2)  POINT (1 2)
2  NULL         NULL
```

#### 写入嵌套的空间值

在同一个 Catalog 和数据库中，将上例中的空间值分别放入数组、字符串键的 MAP 和 STRUCT。

```sql
CREATE TABLE spatial_nested (
    id INT, shapes ARRAY<GEOMETRY>, locations MAP<STRING, GEOGRAPHY>,
    detail STRUCT<shape:GEOMETRY>)
ENGINE=ICEBERG PROPERTIES ('format-version'='3', 'write.format.default'='parquet');
INSERT INTO spatial_nested
SELECT id, array(geom), map('home', geog), named_struct('shape', geom)
FROM spatial_values;
SELECT id, size(shapes), ST_AsText(shapes[1]), ST_AsText(locations['home']),
       ST_AsText(struct_element(detail, 'shape'))
FROM spatial_nested ORDER BY id;
```

```text
1  1  POINT (1 2)  POINT (1 2)  POINT (1 2)
2  1  NULL         NULL         NULL
```

Doris 保留嵌套空间值的类型参数和原始 WKB。例如，值为 `NULL` 的数组、空数组、含有 `NULL` 的数组和含有空图形（`EMPTY`）的数组，写入后仍能区分。

#### 写入时的类型要求

**建表或添加空间列。** 用 `CREATE TABLE` 或 `ALTER TABLE` 定义空间列时，表必须使用 Iceberg V3 和 Parquet。需要分区时，请用 `id` 等普通列作为分区键。如果某个空间列的坐标参考系统（CRS）通过 `projjson:` 引用表属性，Doris 可以读取该列，暂不支持写入。

**写入已有的空间值。** 检查目标列的类型（`GEOMETRY` 或 `GEOGRAPHY`）和 CRS，两者都要与源值一致。写入 `GEOGRAPHY` 时，连接顶点所用的算法也要一致。数组、MAP 和 STRUCT 里的空间值也遵守这些规则。

**用 WKB 构造空间值。** 使用 [ST_GEOMETRYFROMWKBTYPED](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-geometryfromwkbtyped.md) 构造默认参数的 GEOMETRY，使用 [ST_GEOGFROMWKB](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-geogfromwkb.md) 构造默认参数的 GEOGRAPHY。原始 ISO WKB 字节用 `VARBINARY` 传入，十六进制 WKB 用字符串传入。WKB 无效或输入为 SQL `NULL` 时，两个函数都返回 `NULL`。直接用 `CAST` 把 `STRING` 或 `VARBINARY` 转成空间类型会报错。

**在数组、MAP 或 STRUCT 中写入缺失的空间值。** 如果数组元素、MAP 值或 STRUCT 字段允许为空，可以写入 Doris 在写入前就能确定为 `NULL` 的表达式。例如，`named_struct('id', id, 'shape', NULL)` 可以保留每一行的 `id`，同时将允许为空的 `shape` 字段写为 `NULL`。其他字段和 MAP 键也可以逐行计算。向必填元素、值或字段写入 `NULL` 会报错。

这条规则适用于 `INSERT ... VALUES`、`INSERT ... SELECT`、`UPDATE` 和 `MERGE`。如果在构造好的数组、MAP 或 STRUCT 外面加一层 `CAST`，转换后的嵌套结构要与目标一致。

#### 查看数据与空间计算 {#iceberg-spatial-functions}

`ST_AsBinary` 以 `VARBINARY` 返回原始 ISO WKB。读写保留七种基础 WKB 形状、XY/XYZ/XYM/XYZM、子几何各自的字节序和 EMPTY。PostGIS EWKB 的维度标记及内嵌 SRID 会被拒绝。对于 GEOGRAPHY，以及 CRS 为 `OGC:CRS84` 或 `EPSG:4326` 的 GEOMETRY，经度范围为 `[-180, 180]`，纬度范围为 `[-90, 90]`。GEOMETRY 的其他 CRS 字符串按原样保留。

对于二维 XY 值，`ST_AsText` 和 `ST_AsWKT` 返回 WKT，`ST_GeometryType` 返回形状名称，`ST_X` 和 `ST_Y` 返回非空点的坐标。这些函数遇到带 Z 或 M 坐标的原生空间值会报错。通过 Arrow Flight SQL 查询时，请用 `ST_AsBinary(geom)` 返回 WKB；对于二维值，也可用 `ST_AsText(geom)` 返回文本。

下列距离和关系函数支持默认 `GEOGRAPHY('OGC:CRS84', 'spherical')` 的二维点、线和多边形，图形不能为空（`EMPTY`）。

- [ST_CONTAINS](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-contains.md#typed-geography)、[ST_WITHIN](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-within.md#typed-geography) 和 [ST_TOUCHES](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-touches.md#typed-geography) 判断包含或边界接触。
- [ST_EQUALS](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-equals.md) 判断两个形状是否覆盖同一组点。[ST_OVERLAPS](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-overlaps.md) 判断同维度形状是否部分重叠。
- [ST_INTERSECTS](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-intersects.md) 判断两个形状是否有公共点。没有公共点时，[ST_DISJOINT](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-disjoint.md) 返回 `true`。
- [ST_DISTANCE](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-distance.md#typed-geography) 返回最短球面距离，单位为米。[ST_DWITHIN](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-dwithin.md) 判断该距离是否在指定米数以内。

[ST_AZIMUTH](../../sql-manual/sql-functions/scalar-functions/spatial-functions/st-azimuth.md) 根据两个点计算方位角。两个输入都满足上述类型和形状要求时，只要其中一个是线或多边形，就返回 `NULL`。

球面多边形的每个环都取较小的区域，最多半个球面，环方向不影响选择。坐标非常接近时，舍入可能让边界或距离难以判断。函数无法可靠确定结果时会报错。读写和 WKB 查看仍保留原始字节。

#### SQL 和存储限制 {#iceberg-spatial-limits}

- 等值连接、分组、排序和窗口分区请使用普通键。Doris 会拒绝空间键，也会拒绝含空间值的嵌套键。这同样适用于有序聚合和带 `LIMIT` 的排序。例如，`ORDER BY id` 可以返回空间列，`FIRST_VALUE(geom) OVER (ORDER BY id)` 可以返回空间值。
- 普通 SQL 比较、数组比较和 `NULLIF(a, b)` 都不支持比较空间值。`element_at(m, key)` 也不能用空间值作为 MAP 的查找键。对于满足条件的 GEOGRAPHY，可以用空间关系函数比较。要按原始 WKB 字节分组或去重，可用 `hex(ST_AsBinary(geom))`。
- `DISTINCT`、需要比较行的集合运算（如 `UNION DISTINCT`、`INTERSECT`、`EXCEPT`）以及比较或去重空间值的聚合会拒绝空间输入。聚合规则见下表。`UNION ALL` 可以返回空间值。
- 文本和 JSON 不能 CAST 为包含空间值的类型。普通 Variant 列可以与空间列共存。Variant 对象和数组不能装入原生空间值。
- Doris 内部表暂不支持存储原生空间列。空间列暂不支持空间索引、范围裁剪和空间谓词下推。`ANALYZE TABLE` 收集普通列的统计信息时会跳过空间列。暂不支持 GeoArrow。
- 用 `S3` 文件表值函数直接读取 Parquet 时，带空间注解的列以 `VARBINARY` 返回原始 WKB。外表中声明为 BINARY（Doris 中为 `VARBINARY`）的列也可以读取这些 Parquet 列中的合法 WKB，包括嵌套列。无空间注解的 `BYTE_ARRAY` 沿用普通二进制映射。

| 聚合用法 | 规则 |
| --- | --- |
| `COUNT`、`ANY_VALUE` | 支持空间值。 |
| 非 DISTINCT 的 `ARRAY_AGG`、`COLLECT_LIST` | 支持标量 `GEOMETRY` 或 `GEOGRAPHY`。含空间值的容器（如 `ARRAY<GEOMETRY>`）会报错。 |
| `COUNT(DISTINCT ...)`、DISTINCT 的集合和 MAP 聚合、`COLLECT_SET`、`MULTI_DISTINCT_COUNT`、`GROUP_ARRAY_UNION`、`GROUP_ARRAY_INTERSECT` | 拒绝空间输入，包括嵌套空间值。 |
| `MIN`、`MAX`、`LEAST`、`GREATEST`、`COUNT_AT_MIN`、`COUNT_AT_MAX`、`TOPN_ARRAY` | 拒绝参与比较的空间输入。`TOPN_ARRAY` 也拒绝嵌套空间值。 |
| `MIN_BY`、`MAX_BY` | 使用 `id` 等普通列作为排序键。`geom` 是空间列，`MIN_BY(geom, id)` 会报错。`shapes` 是数组列，`MIN_BY(shapes, id)` 返回 `id` 最小那一行的空间数组。结果也可以是含空间值的 MAP 或 STRUCT。`MAX_BY` 的类型要求相同，取排序键最大的行。 |
| `MAP_AGG`、`MAP_AGG_V2`、`COUNT_MAP` | 非 DISTINCT 用法支持普通键与空间值。`MIN_MAP`、`MAX_MAP` 拒绝空间值，包括嵌套值。 |

支持聚合状态的函数也遵循对应限制。

### 列名大小写

Doris 保留 Iceberg 表中列名的原始大小写，并在读取时按不区分大小写的方式匹配列。含大写字母或大小写混合的列名（如 `UserId`、`ORDER_ID`）可以正常查询。

:::info 版本说明

4.0.8 之前的 4.0.x 版本在读取时按精确匹配定位列，含大小写混合列名的 Iceberg / Paimon 表可能读到错误的列或查询失败。该问题已在 4.0.8 中修复。

:::

## Namespace 映射

Iceberg 的元数据层级关系是 Catalog -> Namespace -> Table。其中 Namespace 可以有多级（Nested Namespace）。

```
      ┌─────────┐             
      │ Catalog │             
      └────┬────┘             
           │                  
     ┌─────┴─────┐            
  ┌──▼──┐     ┌──▼──┐         
  │ NS1 │     │ NS2 │         
  └──┬──┘     └──┬──┘         
     │           │            
┌────▼───┐    ┌──▼──┐         
│ Table1 │    │ NS3 │         
└────────┘    └──┬──┘         
                 │            
          ┌──────┴───────┐    
     ┌────▼───┐     ┌────▼───┐
     │ Table2 │     │ Table3 │
     └────────┘     └────────┘
```

自 3.1.2 版本开始，对于 Iceberg Rest Catalog，Doris 支持对 Nested Namespace 的映射。

在上述示例中，会按照如下逻辑映射为 Doris 的元数据：

| Catalog | Database | Table |
| --- | --- | --- |
| Catalog | NS1 | Table1 |
| Catalog | NS2.NS3 | Table2 |
| Catalog | NS1.NS3 | Table3 |

对 Nested Namespace 的支持需要显式开启，具体请参阅 [Iceberg Rest Catalog](../metastores/iceberg-rest.md)

## 基础示例

### Hive Metastore
<details>
    <summary>3.1+ 版本</summary>
    <Tabs>
        <TabItem value='HDFS' label='HDFS' default>
            访问未开启 Kerberos 认证的 HMS 和 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_hms_on_hdfs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'hdfs://127.0.0.1:8320/user/iceberg/warehouse/iceberg-hms-hdfs-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8320',
                'hadoop.username' = 'doris'
            );
            ```
            访问开启 Kerberos 认证的 HMS 和 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_hms_on_hdfs_kerberos_hdfs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'hdfs://127.0.0.1:8520/iceberg-hms-hdfs-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9583',
                'hive.metastore.client.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hive.metastore.client.keytab' = '/keytabs/hive-presto-master.keytab',
                'hive.metastore.service.principal' = 'hive/hadoop-master@LABS.TERADATA.COM',
                'hive.metastore.sasl.enabled' = 'true',
                'hive.metastore.authentication.type' = 'kerberos',
                'hadoop.security.auth_to_local' = 'RULE:[2:\$1@\$0](.*@LABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERLABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERREALM.COM)s/@.*//
                DEFAULT',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8520',
                'hadoop.security.authentication' = 'kerberos',
                'hadoop.kerberos.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hadoop.kerberos.keytab' = '/keytabs/hive-presto-master.keytab'
            );
            ```
        </TabItem>
        <TabItem value='S3' label='S3'>
            访问未开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG iceberg_hms_on_s3_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'warehouse' = 's3://selectdb-qa-datalake-test-hk/refactor-test/iceberg-hms-s3-warehouse',
                's3.region' = 'ap-east-1',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
            使用 IAM Assumed Role 的方式获取 S3 访问凭证 (3.1.2+)
            ```sql
            CREATE CATALOG iceberg_hms_on_s3_iamrole PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'warehouse' = 's3://bucket/warehouse',
                's3.region' = 'us-east-1',
                's3.role_arn' = 'arn:aws:iam::543815668950:role/role'
            );
            ```
        </TabItem>
        <TabItem value='OSS' label='OSS'>
            访问未开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG iceberg_hms_on_oss_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'oss://bucket/iceberg/iceberg-hms-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9083',
                'oss.region' = 'cn-beijing',
                'oss.endpoint' = 'oss-cn-beijing.aliyuncs.com',
                'oss.access_key' = '<ak>',
                'oss.secret_key' = '<sk>'
            );
            ```
            访问开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG iceberg_hms_on_oss_kerberos_new_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'oss://bucket/iceberg/iceberg-hms-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9583',
                'hive.metastore.client.principal' = 'presto-server/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hive.metastore.client.keytab' = '/keytabs/presto-server.keytab',
                'hive.metastore.authentication.type' = 'kerberos',
                'hive.metastore.service.principal' = 'hive/hadoop-master@LABS.TERADATA.COM',
                'hive.metastore.sasl.enabled' = 'true',
                'hadoop.security.auth_to_local' = 'RULE:[2:\$1@\$0](.*@LABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERLABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERREALM.COM)s/@.*//
                DEFAULT',
                'oss.region' = 'cn-beijing',
                'oss.endpoint' = 'oss-cn-beijing.aliyuncs.com',
                'oss.access_key' = '<ak>',
                'oss.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='COS' label='COS'>
            访问未开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG `iceberg_hms_on_cos_catalog` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'cos://bucket/iceberg-hms-cos-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'cos.region' = 'ap-beijing',
                'cos.endpoint' = 'cos.ap-beijing.myqcloud.com',
                'cos.secret_key' = '<sk>',
                'cos.access_key' = '<ak>'
            );
            ```
            访问开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG `iceberg_hms_on_cos_kerberos_new_catalog` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'cos://bucket/iceberg-hms-cos-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9583',
                'hive.metastore.service.principal' = 'hive/hadoop-master@LABS.TERADATA.COM',
                'hive.metastore.sasl.enabled' = 'true',
                'hive.metastore.client.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hive.metastore.client.keytab' = '/keytabs/hive-presto-master.keytab',
                'hadoop.security.auth_to_local' = 'RULE:[2:$1@$0](.*@LABS.TERADATA.COM)s/@.*//
                RULE:[2:$1@$0](.*@OTHERLABS.TERADATA.COM)s/@.*//
                RULE:[2:$1@$0](.*@OTHERREALM.COM)s/@.*//
                DEFAULT',
                'cos.region' = 'ap-beijing',
                'cos.endpoint' = 'cos.ap-beijing.myqcloud.com',
                'cos.secret_key' = '<sk>',
                'cos.access_key' = '<ak>'
            );
            ```
        </TabItem>
        <TabItem value='OBS' label='OBS'>
            访问未开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG test_iceberg_on_hms_obs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'obs://bucket/regression/iceberg',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'obs.region' = 'cn-north-4',
                'obs.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                'obs.access_key' = '<ak>',
                'obs.secret_key' = '<sk>'
            );
            ```
            访问开启 Kerberos 认证的 HMS
            ```sql
            CREATE CATALOG obs PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'obs://bucket/regression/iceberg1',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9583',
                'hive.metastore.service.principal' = 'hive/hadoop-master@LABS.TERADATA.COM',
                'hive.metastore.sasl.enabled' = 'true',
                'hive.metastore.client.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hive.metastore.client.keytab' = '/keytabs/hive-presto-master.keytab',
                'hive.metastore.authentication.type' = 'kerberos',
                'hadoop.security.auth_to_local' = 'RULE:[2:\$1@\$0](.*@LABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERLABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERREALM.COM)s/@.*//
                DEFAULT',
                'obs.region' = 'cn-north-4',
                'obs.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                'obs.access_key' = '<ak>',
                'obs.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='GCS' label='GCS'>
            ```sql
            CREATE CATALOG `iceberg_hms_on_gcs_kerberos_new_catalog` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'warehouse' = 'gs://bucket/iceberg_warehouse',
                'gs.access_key' = '<ak>',
                'gs.secret_key' = '<sk>',
                'fs.gcs.support' = 'true'
            );
            ```
        </TabItem>
        <TabItem value='MinIO' label='MinIO'>
            ```sql
            CREATE CATALOG test_iceberg_on_hms_minio_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 's3://warehouse/wh',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'fs.minio.support' = 'true',
                'minio.use_path_style' = 'true',
                'minio.endpoint' = 'http://127.0.0.1:19001',
                'minio.access_key' = '<ak>',
                'minio.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

<details>
    <summary>2.1 & 3.0 版本</summary>
    <Tabs>
        <TabItem value='HDFS' label='HDFS' default>
            访问未开启 Kerberos 认证的 HMS 和 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_hms_on_hdfs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'warehouse' = 'hdfs://127.0.0.1:8320/user/iceberg/warehouse/iceberg-hms-hdfs-warehouse',
                'hadoop.username' = 'doris',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8320'
            );
            ```
            访问开启 Kerberos 认证的 HMS 和 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_hms_on_hdfs_kerberos_hdfs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'hdfs://127.0.0.1:8520/iceberg-hms-hdfs-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9583',
                'hive.metastore.kerberos.principal' = 'hive/hadoop-master@LABS.TERADATA.COM',
                'hive.metastore.sasl.enabled' = 'true',
                'hive.metastore.authentication.type' = 'kerberos',
                'hadoop.security.auth_to_local' = 'RULE:[2:\$1@\$0](.*@LABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERLABS.TERADATA.COM)s/@.*//
                RULE:[2:\$1@\$0](.*@OTHERREALM.COM)s/@.*//
                DEFAULT',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8520',
                'hadoop.security.authentication' = 'kerberos',
                'hadoop.kerberos.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hadoop.kerberos.keytab' = '/keytabs/hive-presto-master.keytab'
            );
            ```
        </TabItem>
        <TabItem value='S3' label='S3'>
            ```sql
            CREATE CATALOG iceberg_hms_on_s3_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'warehouse' = 's3://selectdb-qa-datalake-test-hk/refactor-test/iceberg-hms-s3-warehouse',
                's3.region' = 'ap-east-1',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='OSS' label='OSS'>
            ```sql
            CREATE CATALOG iceberg_hms_on_oss_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9083',
                'warehouse' = 'oss://bucket/iceberg/iceberg-hms-warehouse',
                'oss.region' = 'cn-beijing',
                'oss.endpoint' = 'oss-cn-beijing.aliyuncs.com',
                'oss.access_key' = '<ak>',
                'oss.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='COS' label='COS'>
            ```sql
            CREATE CATALOG `iceberg_hms_on_cos_catalog` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 'cos://bucket/iceberg-hms-cos-warehouse',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'cos.region' = 'ap-beijing',
                'cos.endpoint' = 'cos.ap-beijing.myqcloud.com',
                'cos.secret_key' = '<sk>',
                'cos.access_key' = '<ak>'
            );
            ```
        </TabItem>
        <TabItem value='OBS' label='OBS'>
            ```sql
            CREATE CATALOG test_iceberg_on_hms_obs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                'warehouse' = 'obs://bucket/regression/iceberg',
                'obs.region' = 'cn-north-4',
                'obs.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                'obs.access_key' = '<ak>',
                'obs.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='MinIO' label='MinIO'>
            ```sql
            CREATE CATALOG test_iceberg_on_hms_minio_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hms',
                'warehouse' = 's3://warehouse/iceberg',
                'hive.metastore.uris' = 'thrift://127.0.0.1:9383',
                's3.endpoint' = 'http://127.0.0.1:19001',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

### AWS Glue
<details>
    <summary>3.1+ 版本</summary>
    <Tabs>
        <TabItem value='S3' label='S3' default>
            AWS Glue 和 S3 存储服务共用一套认证信息。
            ```sql
            CREATE CATALOG `iceberg_glue_on_s3_catalog_` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'glue',
                'warehouse' = 's3://bucket/iceberg-glue-s3-warehouse',
                'glue.region' = 'ap-northeast-1',
                'glue.endpoint' = 'https://glue.ap-northeast-1.amazonaws.com',
                'glue.access_key' = '<ak>',
                'glue.secret_key' = '<sk>'
            );
            ```

            Glue 服务的认证信息和 S3 的认证信息不一致时，可以通过以下方式单独指定 S3 的认证信息。
            ```sql
            CREATE CATALOG `iceberg_glue_on_s3_catalog_` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'glue',
                'warehouse' = 's3://selectdb-qa-datalake-test/iceberg-glue-s3-warehouse',
                'glue.region' = 'ap-northeast-1',
                'glue.endpoint' = 'https://glue.ap-northeast-1.amazonaws.com',
                'glue.access_key' = '<ak>',
                'glue.secret_key' = '<sk>',
                's3.endpoint' = 'https://s3.ap-northeast-1.amazonaws.com',
                's3.region' = 'ap-northeast-1',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```

            使用 IAM Assumed Role 的方式获取 S3 访问凭证 (3.1.2+ 支持)
            ```sql
            CREATE CATALOG `glue_iceberg_iamrole` PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'glue',
                'warehouse' = 's3://bucket/warehouse',
                'glue.region' = 'us-east-1',
                'glue.endpoint' = 'https://glue.us-east-1.amazonaws.com',
                'glue.role_arn' = '<role_arn>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

<details>
    <summary>2.1 & 3.0 版本</summary>
    <Tabs>
        <TabItem value='S3' label='S3' default>
            AWS Glue 和 S3 存储服务共用一套认证信息。

            非 EC2 环境下，需要使用 [aws configure](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-files.html) 配置 Credentials 信息，同时在 ~/.aws 目录下生成 credentials 文件。
            ```sql
            CREATE CATALOG glue PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'glue',
                'glue.endpoint' = 'https://glue.us-east-1.amazonaws.com',
                'glue.access_key' = '<ak>',
                'glue.secret_key' = '<sk>'
            );
            ```
        </TabItem>

    </Tabs>
</details>

### Aliyun DLF
<details>
    <summary>4.1+ 版本</summary>
    <Tabs>
        <TabItem value='DLF 2.5+' label='DLF 2.5+' default>
            ```sql
            CREATE CATALOG iceberg_dlf2_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'rest',
                'iceberg.rest.uri' = 'http://<region>-vpc.dlf.aliyuncs.com/iceberg',
                'warehouse' = '<your-catalog-name>',
                'iceberg.rest.sigv4-enabled' = 'true',
                'iceberg.rest.signing-name' = 'DlfNext',
                'iceberg.rest.access-key-id' = '<ak>',
                'iceberg.rest.secret-access-key' = '<sk>',
                'iceberg.rest.signing-region' = '<region>',
                'iceberg.rest.vended-credentials-enabled' = 'true',
                'io-impl' = 'org.apache.iceberg.rest.DlfFileIO',
                'fs.oss.support' = 'true'
            );
            ```
        </TabItem>
    </Tabs>
</details>

<details>
    <summary>3.1+ 版本</summary>
    <Tabs>
        <TabItem value='DLF 1.0' label='DLF 1.0' default>
            ```sql
            CREATE CATALOG iceberg_dlf_catalog_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'dlf',
                'warehouse' = 'oss://bucket/iceberg-dlf-oss-warehouse',
                'dlf.uid' = '203225413946383283',
                'dlf.catalog_id' = 'p2_regression_case',
                'dlf.region' = 'cn-beijing',
                'dlf.endpoint' = 'datalake.cn-beijing.aliyuncs.com',
                'dlf.access_key' = '<ak>',
                'dlf.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

<details>
    <summary>2.1 & 3.0 版本</summary>
    <Tabs>
        <TabItem value='DLF 1.0' label='DLF 1.0' default>
            ```sql
            CREATE CATALOG iceberg_dlf_catalog_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'dlf',
                'warehouse' = 'oss://bucket/iceberg-dlf-oss-warehouse',
                'dlf.uid' = '203225413946383283',
                'dlf.catalog.id' = 'catalog_id',
                'dlf.region' = 'cn-beijing',
                'dlf.access_key' = '<ak>',
                'dlf.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

### Iceberg Rest Catalog

:::note
自 4.0.6 版本起，Iceberg REST Catalog 与 AWS S3 Tables 支持通过 IAM Assumed Role 获取访问凭证：
- REST Catalog：使用 `iceberg.rest.role_arn` 指定要扮演的 Role ARN，并可选地通过 `iceberg.rest.external-id` 指定 External ID。
- AWS S3 Tables：使用 `s3.role_arn` 与 `s3.external_id`（参见下文 AWS S3 Tables 章节）。
:::

:::caution 版本行为变更（4.1.4）

自 4.1.4 版本起，当 `iceberg.rest.signing-name` 取值为 `glue`、`s3tables` 或 `osstables` 这类托管签名服务时，**必须**同时设置 `'iceberg.rest.sigv4-enabled' = 'true'`，否则建 Catalog 会报错：

```text
Rest Catalog requires sigv4-enabled set to true when signing-name is <name>
```

升级前如果已有 Catalog 只设置了 `signing-name` 而没有开启 `sigv4-enabled`，升级后会校验失败，需要补齐该属性。

使用 `osstables` 时，`iceberg.rest.signing-region` 与 `iceberg.rest.sigv4-enabled = 'true'` 都是必填项，否则会报错：

```text
Rest Catalog requires signing-region and sigv4-enabled set to true when signing-name is osstables
```

:::

<details>
    <summary>3.1+ 版本</summary>

    <Tabs>
        <TabItem value='s3' label='S3' default>
            <Tabs>
                <TabItem value='s3-noauth' label='无认证' default>
                    ```sql
                    CREATE CATALOG iceberg_static_s3 PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 's3://warehouse',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181',
                        's3.endpoint' = 'https://s3.ap-east-1.amazonaws.com',
                        's3.access_key' = '<ak>',
                        's3.secret_key' = '<sk>',
                        's3.region' = 'ap-east-1'
                    );
                    ```
                </TabItem>
                <TabItem value='s3-oauth2' label='OAuth2 认证'>
                    ```sql
                    CREATE CATALOG polaris_oauth2_credential_static_s3 PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'doris_test',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181/api/catalog',
                        'iceberg.rest.security.type' = 'oauth2',
                        'iceberg.rest.oauth2.credential' = 'root:secret123',
                        'iceberg.rest.oauth2.server-uri' = 'http://127.0.0.1:8181/api/catalog/v1/oauth/tokens',
                        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:ALL',
                        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
                        's3.access_key' = '<ak>',
                        's3.secret_key' = '<sk>',
                        's3.region' = 'us-west-2'
                    );
                    ```
                </TabItem>
                <TabItem value='s3-vended' label='Vended Credentials'>
                    ```sql
                    CREATE CATALOG gravitino_vended_s3 PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'warehouse',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:9001/iceberg/',
                        'iceberg.rest.vended-credentials-enabled' = 'true'
                    );
                    ```
                </TabItem>
            </Tabs>
        </TabItem>

        <TabItem value='oss' label='OSS'>
            <Tabs>
                <TabItem value='oss-noauth' label='无认证' default>
                    ```sql
                    CREATE CATALOG iceberg_static_oss PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 's3://warehouse',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181',
                        'oss.endpoint' = 'https://oss-cn-beijing.aliyuncs.com',
                        'oss.access_key' = '<ak>',
                        'oss.secret_key' = '<sk>',
                        'oss.region' = 'cn-beijing'
                    );
                    ```
                </TabItem>
                <TabItem value='oss-oauth2' label='OAuth2 认证'>
                    ```sql
                    CREATE CATALOG polaris_oauth2_credential_static_oss PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'doris_test',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181/api/catalog',
                        'iceberg.rest.security.type' = 'oauth2',
                        'iceberg.rest.oauth2.credential' = 'root:secret123',
                        'iceberg.rest.oauth2.server-uri' = 'http://127.0.0.1:8181/api/catalog/v1/oauth/tokens',
                        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:ALL',
                        'oss.endpoint' = 'https://oss-cn-beijing.aliyuncs.com',
                        'oss.access_key' = '<ak>',
                        'oss.secret_key' = '<sk>',
                        'oss.region' = 'cn-beijing'
                    );
                    ```
                </TabItem>
            </Tabs>
        </TabItem>

        <TabItem value='cos' label='COS'>
            <Tabs>
                <TabItem value='cos-noauth' label='无认证' default>
                    ```sql
                    CREATE CATALOG iceberg_static_cos PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 's3://warehouse',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181',
                        'cos.endpoint' = 'https://cos.ap-beijing.myqcloud.com',
                        'cos.access_key' = '<ak>',
                        'cos.secret_key' = '<sk>',
                        'cos.region' = 'ap-beijing'
                    );
                    ```
                </TabItem>
                <TabItem value='cos-oauth2' label='OAuth2 认证'>
                    ```sql
                    CREATE CATALOG polaris_oauth2_credential_static_cos PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'doris_test',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181/api/catalog',
                        'iceberg.rest.security.type' = 'oauth2',
                        'iceberg.rest.oauth2.credential' = 'root:secret123',
                        'iceberg.rest.oauth2.server-uri' = 'http://127.0.0.1:8181/api/catalog/v1/oauth/tokens',
                        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:ALL',
                        'cos.endpoint' = 'https://cos.ap-beijing.myqcloud.com',
                        'cos.access_key' = '<ak>',
                        'cos.secret_key' = '<sk>',
                        'cos.region' = 'ap-beijing'
                    );
                    ```
                </TabItem>
            </Tabs>
        </TabItem>

        <TabItem value='obs' label='OBS'>
            <Tabs>
                <TabItem value='obs-noauth' label='无认证' default>
                    ```sql
                    CREATE CATALOG iceberg_static_obs PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 's3://warehouse',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181',
                        'obs.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                        'obs.access_key' = '<ak>',
                        'obs.secret_key' = '<sk>',
                        'obs.region' = 'cn-north-4'
                    );
                    ```
                </TabItem>
                <TabItem value='obs-oauth2' label='OAuth2 认证'>
                    ```sql
                    CREATE CATALOG polaris_oauth2_credential_static_obs PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'doris_test',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181/api/catalog',
                        'iceberg.rest.security.type' = 'oauth2',
                        'iceberg.rest.oauth2.credential' = 'root:secret123',
                        'iceberg.rest.oauth2.server-uri' = 'http://127.0.0.1:8181/api/catalog/v1/oauth/tokens',
                        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:ALL',
                        'obs.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                        'obs.access_key' = '<ak>',
                        'obs.secret_key' = '<sk>',
                        'obs.region' = 'cn-north-4'
                    );
                    ```
                </TabItem>
            </Tabs>
        </TabItem>

        <TabItem value='gcs' label='GCS'>
            <Tabs>
                <TabItem value='gcs-noauth' label='无认证' default>
                    ```sql
                    CREATE CATALOG iceberg_static_gcs PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'gs://warehouse',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181',
                        'gs.endpoint' = 'https://storage.googleapis.com',
                        'gs.access_key' = '<ak>',
                        'gs.secret_key' = '<sk>'
                    );
                    ```
                </TabItem>
                <TabItem value='gcs-oauth2' label='OAuth2 认证'>
                    ```sql
                    CREATE CATALOG polaris_oauth2_credential_static_gcs PROPERTIES (
                        'type' = 'iceberg',
                        'warehouse' = 'doris_test',
                        'iceberg.catalog.type' = 'rest',
                        'iceberg.rest.uri' = 'http://127.0.0.1:8181/api/catalog',
                        'iceberg.rest.security.type' = 'oauth2',
                        'iceberg.rest.oauth2.credential' = 'root:secret123',
                        'iceberg.rest.oauth2.server-uri' = 'http://127.0.0.1:8181/api/catalog/v1/oauth/tokens',
                        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:ALL',
                        'gs.endpoint' = 'https://storage.googleapis.com',
                        'gs.access_key' = '<ak>',
                        'gs.secret_key' = '<sk>'
                    );
                    ```
                </TabItem>
            </Tabs>
        </TabItem>

        <TabItem value='hdfs' label='HDFS'>
            ```sql
            CREATE CATALOG iceberg_static_hdfs PROPERTIES (
                'type' = 'iceberg',
                'warehouse' = 'hdfs://127.0.0.1:8020/user/iceberg/warehouse',
                'iceberg.catalog.type' = 'rest',
                'iceberg.rest.uri' = 'http://127.0.0.1:8181',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8020'
            );
            ```
        </TabItem>
    </Tabs>

</details>

<details>
    <summary>2.1 & 3.0 版本</summary>
    <Tabs>
        <TabItem value='S3' label='S3' default>
            ```sql
            CREATE CATALOG iceberg_static_s3 PROPERTIES (
                'type' = 'iceberg',
                'warehouse' = 's3://warehouse',
                'iceberg.catalog.type' = 'rest',
                'uri' = 'http://127.0.0.1:8181',
                's3.endpoint' = 'https://s3.ap-east-1.amazonaws.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.region' = 'ap-east-1'
            );
            ```
        </TabItem>
        <TabItem value='OSS' label='OSS'>
            ```sql
            CREATE CATALOG iceberg_static_oss PROPERTIES (
                'type' = 'iceberg',
                'warehouse' = 's3://warehouse',
                'iceberg.catalog.type' = 'rest',
                'uri' = 'http://127.0.0.1:8181',
                's3.endpoint' = 'https://oss-cn-beijing.aliyuncs.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.region' = 'cn-beijing'
            );
            ```
        </TabItem>
        <TabItem value='COS' label='COS'>
            ```sql
            CREATE CATALOG iceberg_static_cos PROPERTIES (
                'type' = 'iceberg',
                'warehouse' = 's3://warehouse',
                'iceberg.catalog.type' = 'rest',
                'uri' = 'http://127.0.0.1:8181',
                's3.endpoint' = 'https://cos.ap-beijing.myqcloud.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.region' = 'ap-beijing'
            );
            ```
        </TabItem>
        <TabItem value='OBS' label='OBS'>
            ```sql
            CREATE CATALOG iceberg_static_obs PROPERTIES (
                'type' = 'iceberg',
                'warehouse' = 's3://warehouse',
                'iceberg.catalog.type' = 'rest',
                'uri' = 'http://127.0.0.1:8181',
                's3.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.region' = 'cn-north-4'
            );
            ```
        </TabItem>
        <TabItem value='HDFS' label='HDFS'>
            ```sql
            CREATE CATALOG iceberg_static_hdfs PROPERTIES (
                'type' = 'iceberg',
                'warehouse' = 'hdfs://127.0.0.1:8020/user/iceberg/warehouse',
                'iceberg.catalog.type' = 'rest',
                'uri' = 'http://127.0.0.1:8181',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8020'
            );
            ```
        </TabItem>

    </Tabs>

</details>

### Iceberg JDBC Catalog
:::tip 提示
该功能为试验功能，自 4.1.0 版本支持。
:::

<details>
    <summary>4.1+ 版本</summary>
    <Tabs>
        <TabItem value='PostgreSQL' label='PostgreSQL' default>
            使用 PostgreSQL 作为元数据存储，配合 S3 存储
            ```sql
            CREATE CATALOG iceberg_jdbc_postgresql PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'jdbc',
                'iceberg.jdbc.uri' = 'jdbc:postgresql://127.0.0.1:5432/iceberg_db',
                'iceberg.jdbc.user' = 'iceberg_user',
                'iceberg.jdbc.password' = 'password',
                'iceberg.jdbc.init-catalog-tables' = 'true',
                'iceberg.jdbc.schema-version' = 'V1',
                'iceberg.jdbc.driver_class' = 'org.postgresql.Driver',
                'iceberg.jdbc.driver_url' = '<jdbc_driver_jar>',
                'warehouse' = 's3://bucket/warehouse',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
                's3.region' = 'us-east-1'
            );
            ```
        </TabItem>
        <TabItem value='MySQL' label='MySQL'>
            使用 MySQL 作为元数据存储，配合 S3 存储
            ```sql
            CREATE CATALOG iceberg_jdbc_mysql PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'jdbc',
                'iceberg.jdbc.uri' = 'jdbc:mysql://127.0.0.1:3306/iceberg_db',
                'iceberg.jdbc.user' = 'iceberg_user',
                'iceberg.jdbc.password' = 'password',
                'iceberg.jdbc.init-catalog-tables' = 'true',
                'iceberg.jdbc.schema-version' = 'V1',
                'iceberg.jdbc.driver_class' = 'com.mysql.cj.jdbc.Driver',
                'iceberg.jdbc.driver_url' = '<jdbc_driver_jar>',
                'warehouse' = 's3://bucket/warehouse',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
                's3.region' = 'us-east-1'
            );
            ```
        </TabItem>
        <TabItem value='SQLite' label='SQLite'>
            使用 SQLite 作为元数据存储（适用于测试环境）
            ```sql
            CREATE CATALOG iceberg_jdbc_sqlite PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'jdbc',
                'iceberg.jdbc.uri' = 'jdbc:sqlite:/tmp/iceberg_catalog.db',
                'iceberg.jdbc.init-catalog-tables' = 'true',
                'iceberg.jdbc.schema-version' = 'V1',
                'iceberg.jdbc.driver_class' = 'org.sqlite.JDBC',
                'iceberg.jdbc.driver_url' = '<jdbc_driver_jar>',
                'warehouse' = 's3://bucket/warehouse',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>',
                's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
                's3.region' = 'us-east-1'
            );
            ```
        </TabItem>
    </Tabs>
</details>

### FileSystem
<details>
    <summary>3.1+ 版本</summary>
    <Tabs>
        <TabItem value='HDFS' label='HDFS' default>
            访问未开启 Kerberos 认证的 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_fs_on_hdfs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'hdfs://127.0.0.1:8320/user/iceberg/warehouse/iceberg-fs-hdfs-warehouse',
                'hadoop.username' = 'doris',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8320'
            );
            ```
            访问开启了 Kerberos 认证的 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_fs_on_hdfs_kerberos_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'hdfs://127.0.0.1:8520/iceberg-fs-hdfs-warehouse',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8520',
                'hadoop.security.authentication' = 'kerberos',
                'hadoop.kerberos.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hadoop.kerberos.keytab' = '/keytabs/hive-presto-master.keytab'
            );
            ```
        </TabItem>
        <TabItem value='S3' label='S3'>
            ```sql
            CREATE CATALOG iceberg_fs_on_glue_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3://selectdb-qa-datalake-test-hk/refactor-test/iceberg-fs-s3-warehouse',
                's3.region' = 'ap-east-1',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
            使用 IAM Assumed Role 的方式获取 S3 访问凭证 (3.1.2+)
            ```sql
            CREATE CATALOG iceberg_fs_on_s3_iamrole PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3://bucket/warehouse',
                's3.region' = 'us-east-1',
                's3.role_arn' = 'arn:aws:iam::543815668950:role/role'
            );
            ```
        </TabItem>
        <TabItem value='COS' label='COS'>
            ```sql
            CREATE CATALOG iceberg_fs_on_cos_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'cos://doris-build-1308700295/iceberg-fs-cos-warehouse',
                'cos.region' = 'ap-beijing',
                'cos.endpoint' = 'cos.ap-beijing.myqcloud.com',
                'cos.access_key' = '<ak>',
                'cos.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='OSS' label='OSS'>
            ```sql
            CREATE CATALOG iceberg_fs_on_oss_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'oss://doris-regression-bj/refactor-test/iceberg-fs-oss-warehouse',
                'oss.region' = 'cn-beijing',
                'oss.endpoint' = 'oss-cn-beijing.aliyuncs.com',
                'oss.access_key' = '<ak>',
                'oss.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='OBS' label='OBS'>
            ```sql
            CREATE CATALOG test_fs_on_obs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'obs://bucket/regression/iceberg',
                'obs.region' = 'cn-north-4',
                'obs.endpoint' = 'obs.cn-north-4.myhuaweicloud.com',
                'obs.access_key' = '<ak>',
                'obs.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='GCS' label='GCS'>
            ```sql
            CREATE CATALOG iceberg_fs_on_gcs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'gs://bucket/iceberg_warehouse',
                'fs.gcs.support' = 'true',
                'gs.access_key' = '<ak>',
                'gs.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='Azure Blob' label='Azure Blob'>
            自 3.1.3 起支持
            ```sql
            CREATE CATALOG iceberg_fs_on_azure_blob_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'abfs://<container>@<account_name>.dfs.core.windows.net/iceberg-warehouse',
                'azure.account_name' = '<account_name>',
                'azure.account_key' = '<account_key>',
                'azure.endpoint' = 'https://<account_name>.blob.core.windows.net',
                'fs.azure.support' = 'true'
            );
            ```
        </TabItem>
        <TabItem value='Ozone' label='Ozone'>
            自 4.0.4 起支持
            ```sql
            CREATE CATALOG iceberg_fs_on_ozone_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3a://bucket/iceberg_warehouse',
                'fs.ozone.support' = 'true',
                'ozone.endpoint' = 'http://ozone-s3g:9878',
                'ozone.access_key' = '<ak>',
                'ozone.secret_key' = '<sk>',
                'ozone.region' = 'us-east-1',
                'ozone.use_path_style' = 'true'
            );
            ```
        </TabItem>
        <TabItem value='MinIO' label='MinIO'>
            ```sql
            CREATE CATALOG test_iceberg_fs_on_minio PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3://warehouse/wh',
                'fs.minio.support' = 'true',
                'minio.endpoint' = 'http://127.0.0.1:19001',
                'minio.access_key' = 'admin',
                'minio.secret_key' = 'password',
                'minio.use_path_style' = 'true'
            );
            ```
        </TabItem>
    </Tabs>
</details>

<details>
    <summary>2.1 & 3.0 版本</summary>
    <Tabs>
        <TabItem value='HDFS' label='HDFS' default>
            访问未开启 Kerberos 认证的 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_fs_on_hdfs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'hdfs://127.0.0.1:8320/user/iceberg/warehouse/iceberg-fs-hdfs-warehouse',
                'hadoop.username' = 'doris',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8320'
            );
            ```
            访问开启了 Kerberos 认证的 HDFS 服务
            ```sql
            CREATE CATALOG iceberg_fs_on_hdfs_kerberos_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'hdfs://127.0.0.1:8520/iceberg-fs-hdfs-warehouse',
                'fs.defaultFS' = 'hdfs://127.0.0.1:8520',
                'hadoop.security.authentication' = 'kerberos',
                'hadoop.kerberos.principal' = 'hive/presto-master.docker.cluster@LABS.TERADATA.COM',
                'hadoop.kerberos.keytab' = '/keytabs/hive-presto-master.keytab'
            );
            ```
        </TabItem>
        <TabItem value='S3' label='S3'>
            ```sql
            CREATE CATALOG iceberg_fs_on_s3_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3://selectdb-qa-datalake-test-hk/refactor-test/iceberg-fs-s3-warehouse',
                's3.region' = 'ap-east-1',
                's3.endpoint' = 'https://s3.ap-east-1.amazonaws.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='COS' label='COS'>
            ```sql
            CREATE CATALOG iceberg_fs_on_cos_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'cos://doris-build-1308700295/iceberg-fs-cos-warehouse',
                'cos.region' = 'ap-beijing',
                'cos.endpoint' = 'cos.ap-beijing.myqcloud.com',
                'cos.access_key' = '<ak>',
                'cos.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='OSS' label='OSS'>
            ```sql
            CREATE CATALOG iceberg_fs_on_oss_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 'oss://bucket/refactor-test/iceberg-fs-oss-warehouse',
                'oss.region' = 'cn-beijing',
                'oss.endpoint' = 'oss-cn-beijing.aliyuncs.com',
                'oss.access_key' = '<ak>',
                'oss.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='GCS' label='GCS'>
            ```sql
            CREATE CATALOG iceberg_fs_on_gcs_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3://bucket/iceberg_warehouse',
                'gs.endpoint' = 'storage.googleapis.com',
                'gs.access_key' = '<ak>',
                'gs.secret_key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='MinIO' label='MinIO'>
            ```sql
            CREATE CATALOG test_iceberg_fs_on_minio PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'hadoop',
                'warehouse' = 's3://warehouse/wh',
                's3.region' = 'ap-east-1',
                's3.endpoint' = 'http://minio:9000',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

### AWS S3 Tables
<details>
    <summary>3.1+ 版本</summary>
    <Tabs>
        <TabItem value='S3 Tables Rest Catalog' label='S3 Tables Rest Catalog' default>
            可参阅 [集成 S3 Tables](../best-practices/doris-aws-s3tables.md) 文档。
            ```sql
            CREATE CATALOG aws_s3_tables PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'rest',
                'warehouse' = 'arn:aws:s3tables:us-east-1:<account_id>:bucket/<s3_table_bucket_name>',
                'iceberg.rest.uri' = 'https://s3tables.us-east-1.amazonaws.com/iceberg',
                'iceberg.rest.sigv4-enabled' = 'true',
                'iceberg.rest.signing-name' = 's3tables',
                'iceberg.rest.signing-region' = 'us-east-1',
                'iceberg.rest.access-key-id' = '<ak>',
                'iceberg.rest.secret-access-key' = '<sk>'
            );
            ```
        </TabItem>
        <TabItem value='AWS Glue Rest Catalog' label='AWS Glue Rest Catalog' default>
            可参阅 [集成 S3 Tables](../best-practices/doris-aws-s3tables.md) 文档。
            ```sql
            CREATE CATALOG glue_s3 PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'rest',
                'iceberg.rest.uri' = 'https://glue.ap-east-1.amazonaws.com/iceberg',
                'warehouse' = '<acount_id>:s3tablescatalog/<s3_table_bucket_name>',
                'iceberg.rest.sigv4-enabled' = 'true',
                'iceberg.rest.signing-name' = 'glue',
                'iceberg.rest.access-key-id' = '<ak>',
                'iceberg.rest.secret-access-key' = '<sk>',
                'iceberg.rest.signing-region' = 'ap-east-1'
            );
            ```
        </TabItem>
        <TabItem value='FileSystem Catalog' label='FileSystem Catalog' default>
            可参阅 [集成 S3 Tables](../best-practices/doris-aws-s3tables.md) 文档。
            ```sql
            CREATE CATALOG test_s3tables_write_insert PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 's3tables',
                'warehouse' = 'arn:aws:s3tables:ap-east-1:12345:bucket/doris-s3-table-bucket',
                's3.region' = 'ap-east-1',
                's3.endpoint' = 'https://s3.ap-east-1.amazonaws.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>

</details>

<details>
    <summary>3.0.6+ 版本</summary>
    <Tabs>
        <TabItem value='FileSystem Catalog' label='FileSystem Catalog' default>
            可参阅 [集成 S3 Tables](../best-practices/doris-aws-s3tables.md) 文档。
            ```sql
            CREATE CATALOG test_s3tables_catalog PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 's3tables',
                'warehouse' = 'arn:aws:s3tables:ap-east-1:9527:bucket/doris-s3-table-bucket',
                's3.region' = 'ap-east-1',
                's3.endpoint' = 'https://s3.ap-east-1.amazonaws.com',
                's3.access_key' = '<ak>',
                's3.secret_key' = '<sk>'
            );
            ```
        </TabItem>
    </Tabs>
</details>

### 阿里云 OSS Tables

<details>
    <summary>4.1.4+ 版本</summary>
    <Tabs>
        <TabItem value='OSS Tables REST Catalog' label='OSS Tables REST Catalog' default>
            完整配置和使用说明请参阅[集成阿里云 OSS Tables](../best-practices/doris-aliyun-oss-tables)。
            ```sql
            CREATE CATALOG oss_tables PROPERTIES (
                'type' = 'iceberg',
                'iceberg.catalog.type' = 'rest',
                'iceberg.rest.uri' = 'https://<region>.oss-tables.aliyuncs.com/iceberg',
                'warehouse' = 'acs:osstables:<region>:<account_id>:bucket/<table_bucket_name>',
                'iceberg.rest.sigv4-enabled' = 'true',
                'iceberg.rest.signing-name' = 'osstables',
                'iceberg.rest.signing-region' = '<region>',
                'iceberg.rest.view-enabled' = 'false',
                'io-impl' = 'org.apache.iceberg.aws.s3.S3FileIO',
                'oss.endpoint' = 'https://oss-<region>.aliyuncs.com',
                'oss.region' = '<region>',
                'oss.access_key' = '<access_key_id>',
                'oss.secret_key' = '<access_key_secret>',
                'oss.use_path_style' = 'false',
                'test_connection' = 'true'
            );
            ```
        </TabItem>
    </Tabs>
</details>

## 查询操作

### 基础查询

```sql
-- 1. switch to catalog, use database and query
SWITCH iceberg;
USE iceberg_db;
SELECT * FROM iceberg_tbl LIMIT 10;

-- 2. use iceberg database directly
USE iceberg.iceberg_db;
SELECT * FROM iceberg_tbl LIMIT 10;

-- 3. use full qualified name to query
SELECT * FROM iceberg.iceberg_db.iceberg_tbl LIMIT 10;
```

### 文件元数据列

> 该功能自 4.2.0 版本起支持。

Doris 为 Iceberg 数据表提供两个隐藏元数据列，可用于定位每条查询结果对应的物理数据文件和文件内行位置。

| 列名 | 类型 | 说明 |
| --- | --- | --- |
| `_file` | `STRING NOT NULL` | Iceberg 数据文件元数据中记录的原始路径。 |
| `_pos` | `BIGINT NOT NULL` | 该行在完整数据文件中的物理位置，从 0 开始。 |

前置条件：按照前文示例配置 Iceberg Catalog，并创建一个包含 `id` 列、使用 Parquet、ORC 或 Avro 文件的 Iceberg 数据表。以下查询假设 `iceberg_tbl` 中已包含 `id` 为 `1` 和 `2` 的记录：

```sql
SELECT id, `_file`, `_pos`
FROM iceberg.iceberg_db.iceberg_tbl
ORDER BY `_file`, `_pos`;
```

示例结果（文件路径由实际表位置决定）：

```text
+----+---------------------------------------+------+
| id | _file                                 | _pos |
+----+---------------------------------------+------+
|  1 | s3://bucket/warehouse/db/table/a.orc |    0 |
|  2 | s3://bucket/warehouse/db/table/a.orc |    1 |
+----+---------------------------------------+------+
```

默认情况下，这些列不会出现在 `SELECT *` 或 `DESC` 的结果中。

如需在 `SELECT *` 和 `DESC` 中显示隐藏列，可以在当前会话开启 `show_hidden_columns`：

```sql
SET show_hidden_columns = true;
```

相关会话变量：

| 变量 | 类型 | 默认值 | 是否必需 | 作用 |
| --- | --- | --- | --- | --- |
| `show_hidden_columns` | `BOOLEAN` | `false` | 否 | 在 `SELECT *` 和 `DESC` 中显示隐藏列。显式引用列名时无需开启。 |
| `enable_file_scanner_v2` | `BOOLEAN` | `true` | 否 | 查询引用这些元数据列时必须保持开启。 |
| `force_jni_scanner` | `BOOLEAN` | `false` | 否 | 必须保持关闭，因为 JNI Reader 无法生成这些元数据列。 |

行位置以完整物理文件为基准。谓词过滤、Delete 处理及扫描切分不会对保留行重新编号。因此，`_file` 和 `_pos` 的组合可以定位当前表快照中的一条物理记录。数据文件重写或 Compaction 后，两列的值可能变化，不能将其作为稳定的逻辑行 ID。

:::caution 注意
仅当 Iceberg 数据表通过 FileScannerV2 原生 Parquet、ORC 或 Avro Reader 读取时，才能使用这些列。Avro 还须满足[实验性功能前置条件](../file-formats/avro.md)。如果关闭 `enable_file_scanner_v2`、开启 `force_jni_scanner`，或者所选数据文件无法使用原生 Parquet/ORC/Avro Reader，引用这些列的查询会失败。

`_file` 和 `_pos` 是保留列名，名称比较不区分大小写。请勿在 Iceberg 表中使用它们作为物理列名。
:::

### 时间旅行

支持读取 Iceberg 表指定的 Snapshot。

默认情况下，读取请求只会读取最新版本的快照。

可以通过 `$snapshots` 系统表查询指定 Iceberg 表的 Snapshot：

:::caution 版本行为变更（4.1.4）

自 4.1.4 版本起，`iceberg_meta()` 表函数已被移除，请统一改用 Iceberg 系统表（如 `iceberg_tbl$snapshots`）查询元数据，详见下文【系统表】章节。

:::

```sql
SELECT * FROM iceberg_ctl.iceberg_db.iceberg_tbl$snapshots\G

*************************** 1. row ***************************
 committed_at: 2024-11-28 11:07:29
  snapshot_id: 8903826400153112036
    parent_id: -1
    operation: append
manifest_list: oss://path/to/metadata/snap-8903826400153112036-1-3835e66d-9a18-4cb0-b9b0-9ec80527ad8d.avro
      summary: {"added-data-files":"2","added-records":"3","added-files-size":"2742","changed-partition-count":"2","total-records":"3","total-files-size":"2742","total-data-files":"2","total-delete-files":"0","total-position-deletes":"0","total-equality-deletes":"0"}
*************************** 2. row ***************************
 committed_at: 2024-11-28 11:10:11
  snapshot_id: 6099853805930794326
    parent_id: 8903826400153112036
    operation: append
manifest_list: oss://path/to/metadata/snap-6099853805930794326-1-dd46a1bd-219b-4fb0-bb46-ac441d8b3105.avro
      summary: {"added-data-files":"1","added-records":"1","added-files-size":"1367","changed-partition-count":"1","total-records":"4","total-files-size":"4109","total-data-files":"3","total-delete-files":"0","total-position-deletes":"0","total-equality-deletes":"0"}
```

可以使用 `FOR TIME AS OF` 和 `FOR VERSION AS OF` 语句，根据快照 ID 或者快照产生的时间读取历史版本的数据。示例如下：

```sql
SELECT * FROM iceberg_tbl FOR TIME AS OF "2022-10-07 17:20:37";

SELECT * FROM iceberg_tbl FOR VERSION AS OF 868895038966572;
```

自 4.1.5 版本起，`FOR TIME AS OF` 支持 `yyyy-MM-dd HH:mm:ss` 后带 1 到 9 位小数秒，按会话时区解释，并转换为毫秒选择快照，例如 `FOR TIME AS OF '2024-01-01 12:00:00.123456'`。快照时间选择精度为毫秒，不代表保留纳秒级快照时间。

4.1.5 同时修复历史快照在列重命名、删除、类型提升和分区演化后的读取；文件按其写入时的分区 Spec 解释，不能只用当前 Spec。历史查询不应通过当前物化视图改写读取。

### Branch 和 Tag

> 该功能自 3.1.0 版本支持。
>
> 关于 Branch、Tag 的创建、删除和维护操作，请参阅【管理 Branch & Tag】章节。

支持读取指定 Iceberg 表的分支（Branch）和标签（Tag）。

支持多种不同的语法形式，以兼容 Spark/Trino 等系统的语法。

```sql
-- BRANCH
SELECT * FROM iceberg_tbl@branch(branch1);
SELECT * FROM iceberg_tbl@branch("name" = "branch1");
SELECT * FROM iceberg_tbl FOR VERSION AS OF 'branch1';

-- TAG
SELECT * FROM iceberg_tbl@tag(tag1);
SELECT * FROM iceberg_tbl@tag("name" = "tag1");
SELECT * FROM iceberg_tbl FOR VERSION AS OF 'tag1';
```

对于 `FOR VERSION AS OF` 语法，Doris 会根据后面的参数，自动判断是时间戳还是 Branch/Tag 名称。

### 视图查询

> 该功能自 3.1.0 版本支持

可以像查询普通表一样查询 Iceberg 视图。

- 需要元数据服务支持 Iceberg 视图，例如 Hive Metastore（`hms`）和 Iceberg REST Catalog（`rest`）。通过 REST 查询视图还需要启用 `iceberg.rest.view-enabled`（默认为 `true`）。
- 默认情况下，Doris 执行视图中与写入引擎对应的 SQL，例如 Spark 创建的视图执行其中的 Spark SQL。这段 SQL 需要与 Doris SQL 方言兼容，否则会出现解析错误。
- 自 5.0.0 版本起，如果视图中还保存了 Doris 方言的 SQL，可以开启 Catalog 属性 `iceberg.view.dialect-mode`，让 Doris 执行这段 SQL。详见 [Iceberg 视图的方言模式](#view-dialect-mode)。

### Iceberg V3 隐藏列（Row Lineage）

:::tip 提示
该功能为实验功能，自 4.1.0 版本支持。
:::

Doris 支持查询 Iceberg V3 表的行血缘（Row Lineage）隐藏列。Iceberg V3 引入了包含行血缘数据的系统隐藏列，用于追踪数据的变更记录，非常适合用于增量同步或数据审查：

- `_row_id`：唯一标识数据行的数值（基于数据写入时所在文件和位置生成）。
- `_last_updated_sequence_number`：最后一次修改此行的 Sequence Number。当执行 `UPDATE` 或 `MERGE INTO` 操作更新数据时，该数值会随着版本号自动递增。

**如何查询隐藏列：**

默认情况下，使用 `DESC` 或 `SELECT *` 时隐藏列不可见。你可以通过直接指定列名来显式查询它们：

```sql
SELECT id, _row_id, _last_updated_sequence_number FROM iceberg_tbl;
```

你也可以通过开启会话变量 `show_hidden_columns` 来使隐藏列在常规展示（如 `DESC` 和 `SELECT *` 中）可见：

```sql
SET show_hidden_columns = true;
DESC iceberg_tbl;
```

**注意事项：**

1. 必须确保 Iceberg 表的格式版本（`format-version`）配置为 `3` 时，才会生成上述行级别参数。对于 V1 和 V2 格式表查询行血缘列可能报错。
2. 隐藏列由系统进行维护，不允许用户在使用 `INSERT` 等写入语句时显式指定写入 `_row_id` 或 `_last_updated_sequence_number` 列。自 4.1.4 版本起，对 `format-version >= 3` 的表，在 `INSERT` 的列清单中指定行血缘列会直接报错：`Cannot specify invisible column '<name>' in INSERT statement`。

### Iceberg V3 默认值

> 自 4.1.4 版本开始支持。

Iceberg V3 为列定义了两类默认值，Doris 均已支持：

- `initial-default`：新增列时为**已有历史数据**指定的默认值。读取旧数据文件（写入时该列还不存在）时，Doris 会返回该默认值而不是 NULL。Parquet、ORC 均支持，覆盖顶层列、`STRUCT` 内的嵌套子列，以及整体缺失的复杂类型父列，并且在谓词计算中同样生效。
- `write-default`：写入时为**未指定的列**填充的默认值。`INSERT INTO t (部分列) VALUES (...)` 时，未列出的列会写入当前的 `write-default`（旧版本写入 NULL）。

**通过 DDL 指定默认值：**

```sql
ALTER TABLE iceberg_tbl ADD COLUMN c1 INT DEFAULT 10;
```

该语句会同时设置 Iceberg 的 `write-default` 与 `initial-default`。**要求表的 `format-version` 为 `3`**，V1 / V2 表不支持带非空默认值的列。

**`DEFAULT()` 表达式：**

自 4.1.4 版本起，新增 `DEFAULT(<column>)` 表达式，用于在 DML 中显式引用某列的默认值，可用于 `INSERT`、`UPDATE ... SET` 以及 `MERGE INTO` 的各个分支：

```sql
INSERT INTO iceberg_tbl VALUES (1, DEFAULT(c1));

UPDATE iceberg_tbl SET c1 = DEFAULT(c1) WHERE id = 1;

MERGE INTO iceberg_tbl t USING src s ON t.id = s.id
WHEN NOT MATCHED THEN INSERT VALUES (s.id, DEFAULT(c1));
```

语义说明：

- 对 Iceberg 目标表，`DEFAULT()` 会基于本次写入固定（Pin）的 Iceberg Schema 解析；引用不在写入目标中的列会报错 `DEFAULT requires a target column reference` 或 `Cannot find column information for DEFAULT(<col>)`。
- 对非 Iceberg 的列，取该列的默认值；若列没有默认值且为 NOT NULL 或自增列，报错 `Column '<name>' has no default value and does not allow NULL or column is auto-increment`；若列可空且没有默认值，取 NULL。
- 其他报错：`DEFAULT requires a column reference, but got: <expr>`、`DEFAULT cannot be used on generated column '<name>'`。

:::info 说明

Iceberg 的 `write-default` 属于写入侧的连接器概念，**不会**通过 `DESCRIBE`、`SHOW CREATE TABLE` 或 `information_schema.columns.COLUMN_DEFAULT` 暴露。

:::

## Iceberg 视图的方言模式 {#view-dialect-mode}

> 该功能自 5.0.0 版本支持

一个 Iceberg 视图可以保存多段 SQL，每段 SQL 对应一种 SQL 方言（[Iceberg 视图规范](https://iceberg.apache.org/view-spec/)中称为 representation），供不同的计算引擎各自执行。例如 Spark 创建的视图只有一段 `spark` 方言的 SQL，之后可以再为它添加一段 `doris` 方言的 SQL。

在 Iceberg Catalog 中，Doris 默认执行视图当前版本中与写入引擎对应的 SQL。如果视图的当前版本由 Spark 写入，即使其中已经有 Doris SQL，Doris 执行的仍是 Spark SQL：Spark SQL 中有 Doris 不支持的语法或函数时，查询报错；同名函数在两个引擎中语义不同时，结果也可能与 Spark 中的不一致。

将 Catalog 属性 `iceberg.view.dialect-mode` 设为 `true`，即开启方言模式后，Doris 只执行视图中的 Doris SQL，并按 Iceberg 视图规范读取视图：

- SQL 中的表名在视图记录的命名空间中解析。
- 查询结果的列名和类型以视图声明的列为准。
- 查询者需要有视图所读取的表的权限。

方言模式默认关闭。通过 Hive Catalog 读取 Iceberg 视图时，默认执行 Hive Metastore 中的 SQL 副本。详见[通过 Hive Catalog 读取 Iceberg 视图](#view-dialect-mode-hive-catalog)。

:::caution 注意
开启方言模式后，没有 Doris SQL 的 Iceberg 视图无法查询。对于 Hive Metastore 中的 Iceberg 视图，可以在开启方言模式的 Iceberg Catalog 中使用 `ALTER VIEW` [添加或修改 Doris SQL](#add-doris-sql-to-view)。
:::

### 支持的 Catalog {#view-dialect-mode-catalogs}

| Catalog | 作用范围 |
| --- | --- |
| Iceberg Catalog，`iceberg.catalog.type` 为 `rest` | REST Catalog 中的 Iceberg 视图。 |
| Iceberg Catalog，`iceberg.catalog.type` 为 `hms` | Hive Metastore 中的 Iceberg 视图。 |
| Hive Catalog，使用 Hive Metastore 作为元数据服务 | Hive Metastore 中的 Iceberg 视图。传统 Hive 视图沿用现有的查询和权限规则，见[通过 Hive Catalog 读取 Iceberg 视图](#view-dialect-mode-hive-catalog)。 |

在其他 Catalog 上将 `iceberg.view.dialect-mode` 设为 `true`，`CREATE CATALOG` 和 `ALTER CATALOG` 会报错，例如 `iceberg.catalog.type` 为 `hadoop`、`glue`、`dlf`、`jdbc`、`s3tables` 的 Iceberg Catalog，以及使用阿里云 DLF 的 Hive Catalog：

```text
iceberg.view.dialect-mode=true is supported only by Iceberg REST and HMS catalogs and by Hive catalogs on a Hive Metastore
```

### Catalog 属性 {#view-dialect-mode-properties}

| 属性 | 默认值 | 适用 Catalog | 说明 |
| --- | --- | --- | --- |
| `iceberg.view.dialect-mode` | `false` | 见[支持的 Catalog](#view-dialect-mode-catalogs) | 是否开启方言模式。取值为 `true` 或 `false`（不区分大小写），其他取值报错 `The parameter iceberg.view.dialect-mode is wrong, value is ...`。 |
| `iceberg.view.catalog-mapping.<name>` | 不设置 | 同上 | 仅在方言模式下生效。将视图 SQL 中使用的 Catalog 名 `<name>`，或视图记录的默认 Catalog 名 `<name>`，映射为 Doris 中的 Catalog 名。每个 `<name>` 配置一项，可以配置多项。`<name>` 区分大小写，需要与视图中的写法一致。映射名和值都不能为空或只包含空白字符。Doris 在查询时查找目标 Catalog，因此可以先配置映射，再创建目标 Catalog。详见[表名解析与 Catalog 映射](#view-dialect-mode-name-resolution)。 |
| `iceberg.view.compatible-dialects` | `spark` | 同上 | 预留属性，目前没有作用。用逗号分隔。Doris 忽略空项和每项前后的空白，唯一接受的非空项为 `spark`（不区分大小写），其他取值报错 `iceberg.view.compatible-dialects currently accepts only spark`。 |
| `iceberg.hms.hive-view.enabled` | `false` | 仅 `iceberg.catalog.type` 为 `hms` 的 Iceberg Catalog | 是否列出并查询 Hive Metastore 中的传统 Hive 视图。取值为 `true` 或 `false`（不区分大小写）。与方言模式相互独立，可以单独开启。在其他 Catalog 上设为 `true` 会报错 `iceberg.hms.hive-view.enabled=true is supported only by Iceberg HMS catalogs`。详见[读取 Hive Metastore 中的 Hive 视图](#iceberg-hms-hive-views)。 |

`CREATE CATALOG` 和 `ALTER CATALOG` 都会校验这些可选属性。修改后会立即对后续查询生效。映射名或值为空时，错误信息包含 `needs a catalog name after the prefix and a Doris catalog name as its value`。

### 使用示例 {#view-dialect-mode-example}

以下示例使用支持视图的 Iceberg REST Catalog。请使用有权在 REST Catalog 中创建命名空间和视图的身份准备数据，并在 Doris 中使用有权创建、修改 Catalog 和查询视图的账号执行 SQL。示例中的两个视图都声明了一列不可为空的 `int` 列 `declared_col`。

- `v_demo`：当前版本号为 2，版本摘要中的 `engine-name` 为 `Spark`，保存了 `spark` 和 `doris` 两段 SQL。
- `v_spark_only`：当前版本号为 1，只保存了一段 `spark` 方言的 SQL。

为了便于看出 Doris 执行的是哪一段 SQL，示例中的 SQL 返回不同的常量：

| 视图 | 方言 | SQL |
| --- | --- | --- |
| `v_demo` | `spark` | `SELECT CAST(7 AS INT) AS spark_value` |
| `v_demo` | `doris` | `SELECT CAST(42 AS INT) AS doris_value` |
| `v_spark_only` | `spark` | `SELECT CAST(7 AS INT) AS spark_value` |

在尚无 `demo_db` 的测试 REST Catalog 上运行以下 Python 3 脚本。示例使用无需认证且没有路径前缀的 REST 接口。请按实际环境调整 `rest_api` 和请求凭证。脚本先创建两个视图，再为 `v_demo` 提交第二个版本，增加 Doris SQL 并将写入引擎记为 Spark。

```python
import json
import time
from urllib.request import Request, urlopen

rest_api = "http://127.0.0.1:8181/v1"
namespace = "demo_db"
views_path = f"/namespaces/{namespace}/views"


def post(path, body):
    request = Request(rest_api + path, json.dumps(body).encode(),
                      {"Content-Type": "application/json"}, method="POST")
    with urlopen(request) as response:
        return json.load(response)


def version(version_id, representations):
    return {"version-id": version_id, "schema-id": 0,
            "timestamp-ms": int(time.time() * 1000),
            "summary": {"engine-name": "Spark"}, "default-namespace": [namespace],
            "representations": representations}


post("/namespaces", {"namespace": [namespace], "properties": {}})
schema = {"type": "struct", "schema-id": 0, "fields": [
    {"id": 1, "name": "declared_col", "type": "int", "required": True}
]}
spark = {"type": "sql", "dialect": "spark", "sql": "SELECT CAST(7 AS INT) AS spark_value"}
doris = {"type": "sql", "dialect": "doris", "sql": "SELECT CAST(42 AS INT) AS doris_value"}
demo = post(views_path, {"name": "v_demo", "schema": schema, "view-version": version(1, [spark])})
post(views_path, {"name": "v_spark_only", "schema": schema, "view-version": version(1, [spark])})
post(f"{views_path}/v_demo", {
    "requirements": [{"type": "assert-view-uuid", "uuid": demo["metadata"]["view-uuid"]}],
    "updates": [
        {"action": "add-view-version", "view-version": version(2, [spark, doris])},
        {"action": "set-current-view-version", "view-version-id": -1},
    ],
})
```

在 Doris 中创建两个连接同一 REST Catalog 的 Catalog。`iceberg_ctl` 使用默认设置，`iceberg_view_ctl` 开启方言模式。请将 `uri` 替换为 FE 可访问的 REST Catalog 地址，并按实际环境配置仓库、认证和[存储系统](#支持的存储系统)。

```sql
CREATE CATALOG iceberg_ctl PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = 'rest',
    'uri' = 'http://127.0.0.1:8181'
);

CREATE CATALOG iceberg_view_ctl PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = 'rest',
    'uri' = 'http://127.0.0.1:8181',
    'iceberg.view.dialect-mode' = 'true'
);
```

通过 `iceberg_ctl` 查询 `v_demo`。Doris 按写入引擎 `spark` 选择 Spark SQL，结果列名使用视图声明的 `declared_col`。

```sql
SELECT * FROM iceberg_ctl.demo_db.v_demo;
```

```text
+--------------+
| declared_col |
+--------------+
|            7 |
+--------------+
```

通过 `iceberg_view_ctl` 查询 `v_demo`。Doris 执行 Doris SQL，结果列名使用视图声明的列名：

```sql
SELECT * FROM iceberg_view_ctl.demo_db.v_demo;
```

```text
+--------------+
| declared_col |
+--------------+
|           42 |
+--------------+
```

两个 Catalog 中，`DESC` 显示的都是视图声明的列：

```sql
DESC iceberg_view_ctl.demo_db.v_demo;
```

```text
+--------------+------+------+------+---------+-------+
| Field        | Type | Null | Key  | Default | Extra |
+--------------+------+------+------+---------+-------+
| declared_col | int  | No   | true | NULL    |       |
+--------------+------+------+------+---------+-------+
```

虽然两段 SQL 使用了不同的别名，两个 Catalog 中都可以用 `declared_col` 查询这一列。使用 `ALTER VIEW` [写入 Doris SQL](#add-doris-sql-to-view) 时，查询输出的列名必须与视图声明一致。

查询只有 Spark SQL 的 `v_spark_only` 时，`iceberg_ctl` 返回 `7`。

```sql
SELECT * FROM iceberg_view_ctl.demo_db.v_spark_only;
```

```text
View v_spark_only: no executable SQL representation. Stored dialects: [spark], enabled converters: []
```

也可以通过 `ALTER CATALOG` 开启或关闭方言模式，修改后立即生效：

```sql
ALTER CATALOG iceberg_ctl SET PROPERTIES ('iceberg.view.dialect-mode' = 'true');
SELECT * FROM iceberg_ctl.demo_db.v_demo;  -- 返回 42

ALTER CATALOG iceberg_ctl SET PROPERTIES ('iceberg.view.dialect-mode' = 'false');
SELECT * FROM iceberg_ctl.demo_db.v_demo;  -- 返回 7
```

### 开启前后的行为对比 {#view-dialect-mode-behavior}

| 项目 | 未开启（默认） | 开启方言模式 |
| --- | --- | --- |
| 执行的 SQL | 与写入引擎对应的 SQL，见 [SQL 选择规则](#view-dialect-mode-sql-selection) | 视图中的 Doris SQL；没有 Doris SQL 时报错 |
| SQL 中的表名 | 不使用 Catalog 映射，未指定库名时见[表名解析规则](#view-dialect-mode-name-resolution) | 在视图记录的命名空间中解析，其他 Catalog 需要配置映射，见[表名解析与 Catalog 映射](#view-dialect-mode-name-resolution) |
| 查询结果的列 | 按视图声明的列名绑定，不检查类型 | 列名和类型以视图声明为准，见[视图声明的列](#view-dialect-mode-columns) |
| 权限检查 | 只检查视图本身的权限 | 还检查视图所读取的表的权限，见[权限检查](#view-dialect-mode-privileges) |
| `SHOW CREATE VIEW` | 报错，提示改用 `SHOW CREATE TABLE` | 返回包含声明列和 Doris SQL 的 `CREATE VIEW` 语句 |
| `SHOW CREATE TABLE` | 返回 `CREATE VIEW` 语句，其中的 SQL 为默认规则选中的 SQL | 与 `SHOW CREATE VIEW` 返回的语句相同 |

开启方言模式后，视图中的 Doris SQL 还需要注意：

- SQL 中没有写库名的自定义函数，只在全局函数（`CREATE GLOBAL FUNCTION` 创建的函数）中查找，不会到查询者当前所在的数据库中查找。使用某个数据库中的自定义函数时，需要写成 `db.func(...)`。内置函数不受影响。
- SQL 按默认的 SQL 模式解析，不受查询者会话中 `sql_mode`（如 `PIPES_AS_CONCAT`、`NO_BACKSLASH_ESCAPES`）的影响。因此 `||` 表示逻辑或，拼接字符串请使用 `concat()`；字符串中的反斜杠是转义符。
- SQL 必须是查询语句。`INSERT`、`SELECT ... INTO OUTFILE` 等语句会报错 `View ... must contain a query`。
- 方言模式视图直接或间接读取自身时，报错 `Circular external view reference`。即使循环经过未开启方言模式的 Catalog，Doris 也会检测。通过不同 Catalog 读取同一个后端视图时，各 Catalog 可采用不同的映射，Doris 按 Catalog 分别判断是否构成循环。

### SQL 选择规则 {#view-dialect-mode-sql-selection}

**未开启方言模式（默认）**

- Iceberg Catalog：执行视图当前版本中与写入引擎对应的 SQL。写入引擎取自版本摘要中的 `engine-name`，与方言名比较时不区分大小写。当前版本的 `engine-name` 缺失或为空时，优先执行 `doris` 方言的 SQL。没有匹配的方言时，执行第一段 SQL。
- Hive Catalog：执行 Hive Metastore 中保存的 SQL 副本。Iceberg 写入视图时，副本为 `hive` 方言的 SQL，没有 `hive` 方言时为第一段 SQL。

**开启方言模式**

Doris 只考虑类型为 `sql` 的 representation：

1. 选择方言名为 `doris` 的 SQL。方言名不区分大小写，`doris`、`Doris`、`DORIS` 都可以。
2. 视图没有 Doris SQL 时，Doris 不会改为执行其他方言的 SQL，`iceberg.view.compatible-dialects` 也不改变这一点。此时视图不可用，报错 `View <视图名>: no executable SQL representation. Stored dialects: [...], enabled converters: []`。
3. 视图中有多段 SQL 的方言名相同（不区分大小写），或者某段 SQL 的方言名或 SQL 文本为空或只包含空白字符时，视图同样不可用，报错信息分别为 `duplicate SQL dialect ...` 和 `invalid SQL representation with an empty dialect or SQL`。

视图不可用时：

- `SELECT`、`SHOW CREATE VIEW`、`SHOW CREATE TABLE` 报错，报错信息说明原因。
- `DESC` 不受影响，仍显示视图声明的列。
- 可以用 `SHOW VIEW DIALECTS` 查看视图中保存的全部 SQL 和报错原因，见[查看视图中的 SQL](#view-dialect-mode-show)。

### 表名解析与 Catalog 映射 {#view-dialect-mode-name-resolution}

Iceberg 视图的每个版本都记录了创建时的命名空间（`default-namespace`），还可以记录创建时所在的 Catalog 名（`default-catalog`）。例如 Spark 创建视图时，会记录当时所在的 Spark Catalog 名和命名空间。

开启方言模式后，Doris SQL 中的表名按下表解析：

| SQL 中的表名 | Catalog | 命名空间（Doris 中的 Database） |
| --- | --- | --- |
| `tbl` | 视图记录的 `default-catalog`；没有记录时为视图所在的 Catalog | 视图记录的 `default-namespace` |
| `db.tbl` | 同上 | `db` |
| `ctl.db.tbl` | `ctl` | `db` |
| `ctl.ns1.ns2.tbl` | `ctl` | 多级命名空间 `ns1.ns2` |

上表中的 Catalog 名按以下规则对应到 Doris 中的 Catalog：

1. 优先使用 `iceberg.view.catalog-mapping.<name>` 中配置的映射，即使该名称与当前 Doris Catalog 或它连接的 Iceberg Catalog 同名。目标可以是当前 Catalog、其他 Catalog 或 `internal`。
2. 没有配置映射时，如果该名称与当前 Doris Catalog 名或它连接的 Iceberg Catalog 名相同，则使用当前 Doris Catalog。
3. 其余名称必须配置映射。即使 Doris 中有另一个同名 Catalog，也需要显式配置。例如，缺少 `lakehouse` 的映射时会报错。

```text
Missing catalog mapping for lakehouse in view `iceberg_view_ctl`.`sales`.`v_orders`
```

如果表名只包含 `tbl`，且视图未记录默认命名空间，查询会报错 `No default namespace in external view ...`。

未开启方言模式时，Iceberg Catalog 不使用 Catalog 映射。对于只写了表名的引用，如果视图没有记录 `default-catalog`，或记录的名称与当前 Doris Catalog 名相同，Doris 使用视图记录的默认命名空间，无法解析时会报错。如果记录的名称不同，则使用视图所在的数据库。显式指定 Catalog 名时，Doris 直接使用同名的 Catalog。

**示例**

Spark 中配置的 Iceberg Catalog 名为 `lakehouse`。在 Spark 中执行 `USE lakehouse.sales` 后创建视图 `v_orders`，视图记录的 `default-catalog` 为 `lakehouse`，`default-namespace` 为 `sales`。为该视图添加的 Doris SQL 如下，其中 `doris_dim.dim_db.user_level` 指 Doris 内表 `dim_db.user_level`：

```sql
SELECT o.order_id, o.amount, u.level
FROM orders o
JOIN doris_dim.dim_db.user_level u ON o.user_id = u.user_id
```

通过 `iceberg_view_ctl` 查询该视图前，需要配置两项映射：

```sql
ALTER CATALOG iceberg_view_ctl SET PROPERTIES (
    'iceberg.view.catalog-mapping.lakehouse' = 'iceberg_view_ctl',
    'iceberg.view.catalog-mapping.doris_dim' = 'internal'
);
```

配置后，`orders` 解析为 `iceberg_view_ctl.sales.orders`，`doris_dim.dim_db.user_level` 解析为 `internal.dim_db.user_level`。`lakehouse` 和 `doris_dim` 只是视图中使用的名称，Doris 中不需要存在同名的 Catalog。

### 视图声明的列 {#view-dialect-mode-columns}

Iceberg 视图的每个版本都声明了查询结果的列名和类型。开启方言模式后：

- 查询结果的列名使用视图声明的列名，不使用 SQL 中的别名。
- Doris SQL 返回的列数必须与声明的列数相同，否则报错 `View <视图名> returns <n> columns, but declares <m>`。
- 每一列的类型必须与声明的类型相同，或者可以放宽为声明的类型。可以放宽的列会被转换为声明的类型；不能放宽时报错。

例如视图 `sales.v_order_count` 声明了一列 `cnt`，类型为 `int`，Doris SQL 为 `SELECT COUNT(*) AS cnt FROM orders`。`COUNT(*)` 返回 `BIGINT`，不能放宽为 `INT`，查询报错：

```text
View `iceberg_view_ctl`.`sales`.`v_order_count`: column cnt returns BIGINT, which does not widen to its declared type INT
```

声明的 Iceberg 类型按[Iceberg 与 Doris 数据类型映射](iceberg-catalog/doris-type-mapping.md)转换为 Doris 类型后，再与 SQL 返回的类型比较。可以放宽的类型如下：

| SQL 返回的类型 | 可以放宽为 |
| --- | --- |
| 任意类型 | 相同的类型 |
| `NULL` | 任意类型 |
| `CHAR`、`VARCHAR` | `STRING`，或长度不小于原长度的 `VARCHAR` |
| `TINYINT`、`SMALLINT`、`INT`、`BIGINT`、`LARGEINT` | 取值范围更大的整数类型，或整数部分位数足够的 `DECIMAL`。例如 `INT` 可以放宽为 `DECIMAL(10, 0)`、`DECIMAL(12, 2)` 等整数部分至少 10 位的类型 |
| `DECIMAL(p1, s1)` | `DECIMAL(p2, s2)`，要求 `s2 >= s1` 且 `p2 - s2 >= p1 - s1` |
| `FLOAT` | `DOUBLE` |
| `DATE` | `DATETIME` |
| `DATETIME(s1)` | `DATETIME(s2)`，要求 `s2 >= s1` |
| `TIMESTAMPTZ(s1)` | `TIMESTAMPTZ(s2)`，要求 `s2 >= s1` |
| `ARRAY`、`MAP` | 元素、键、值的类型分别按本表放宽 |
| `STRUCT` | 字段数相同、字段名相同（不区分大小写），字段类型按本表放宽；可为空的字段不能变为不可为空 |

常见情况：

- 字符串常量（如 `'web'`）或内表中的 `VARCHAR` 列，可以放宽为声明的 `string`。
- 整数常量（如 `42`）可以放宽为声明的 `int`。
- `DATETIME` 值（如 `CAST('2024-01-02 03:04:05' AS DATETIME)`）可以放宽为声明的 `timestamp`。
- `COUNT(*)` 返回 `BIGINT`，不能放宽为声明的 `int`（见上例），应将该列声明为 `long`，或在 SQL 中写成 `CAST(COUNT(*) AS INT)`。
- 在 Doris 中对 `DECIMAL(10, 2)` 列求 `SUM`，结果类型为 `DECIMAL(38, 2)`，不能放宽为声明的 `decimal(20, 2)`，需要在 SQL 中显式转换，例如 `CAST(SUM(amount) AS DECIMAL(20, 2)) AS total`。

### 权限检查 {#view-dialect-mode-privileges}

未开启方言模式时，查询者只要有视图的查询权限即可，Doris 不检查视图 SQL 所读取的表。

开启方言模式后，Doris 按查询者的身份检查权限。查询者需要有视图的查询权限，以及视图 SQL 所读取的每张表、每个视图的查询权限，包括在 CTE 和子查询中读取的表。Doris 按查询实际读取的列检查权限，缺少权限时会报错。

以[表名解析](#view-dialect-mode-name-resolution)中的视图 `v_orders` 为例，用户 `user1` 只有视图的查询权限时，查询会因缺少 `orders` 和 `user_level` 的权限而报错：

```sql
GRANT SELECT_PRIV ON iceberg_view_ctl.sales.v_orders TO user1;
```

还需要授予视图所读取的表的权限：

```sql
GRANT SELECT_PRIV ON iceberg_view_ctl.sales.orders TO user1;
GRANT SELECT_PRIV ON internal.dim_db.user_level TO user1;
```

其他说明：

- 视图 SQL 读取 Doris 内部视图，或读取未开启方言模式的 Catalog 中的视图时，Doris 只检查对该视图的权限，不再检查它内部读取的表。
- 视图属性 `security` 为 `definer` 的视图要求按视图定义者的权限执行，Doris 目前不支持。开启方言模式后，查询这类视图会报错 `External view <视图名> requires definer rights`。
- 传统 Hive 视图不受方言模式影响，仍只检查视图本身的权限。

### 查看视图中的 SQL {#view-dialect-mode-show}

**SHOW VIEW DIALECTS**

`SHOW VIEW DIALECTS` 列出视图中保存的 SQL，并标出 Doris 执行的是哪一段；Doris 选不出可执行的 SQL 时，`Diagnostic` 列给出原因。语法、返回列和所需权限见 [SHOW VIEW DIALECTS](../../sql-manual/sql-statements/table-and-view/view/SHOW-VIEW-DIALECTS.md)。

开启方言模式时，视图当前版本中保存的每个 representation 返回一行。未开启方言模式时只返回一行，即 Doris 按默认规则执行的那段 SQL，看不到视图中的其他 SQL。

以[使用示例](#view-dialect-mode-example)中的视图为例。未开启方言模式时：

```sql
SHOW VIEW DIALECTS FROM iceberg_ctl.demo_db.v_demo;
```

```text
+--------+--------+---------+---------+----------+--------------------------------------+------------+
| View   | Kind   | Version | Dialect | Selected | Sql                                  | Diagnostic |
+--------+--------+---------+---------+----------+--------------------------------------+------------+
| v_demo | LEGACY |         | spark   | true     | SELECT CAST(7 AS INT) AS spark_value |            |
+--------+--------+---------+---------+----------+--------------------------------------+------------+
```

开启方言模式时，`Selected` 为 `true` 的一行就是 Doris 执行的 SQL：

```sql
SHOW VIEW DIALECTS FROM iceberg_view_ctl.demo_db.v_demo;
```

```text
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
| View   | Kind         | Version | Dialect | Selected | Sql                                   | Diagnostic |
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
| v_demo | ICEBERG_VIEW | 2       | spark   | false    | SELECT CAST(7 AS INT) AS spark_value  |            |
| v_demo | ICEBERG_VIEW | 2       | doris   | true     | SELECT CAST(42 AS INT) AS doris_value |            |
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
```

视图没有 Doris SQL 时，没有一行的 `Selected` 为 `true`，`Diagnostic` 显示原因：

```sql
SHOW VIEW DIALECTS FROM iceberg_view_ctl.demo_db.v_spark_only\G
```

```text
*************************** 1. row ***************************
      View: v_spark_only
      Kind: ICEBERG_VIEW
   Version: 1
   Dialect: spark
  Selected: false
       Sql: SELECT CAST(7 AS INT) AS spark_value
Diagnostic: View v_spark_only: no executable SQL representation. Stored dialects: [spark], enabled converters: []
```

**SHOW CREATE VIEW 和 SHOW CREATE TABLE**

开启方言模式后，可以对外部视图执行 `SHOW CREATE VIEW`。返回的 `CREATE VIEW` 语句中，列名为视图声明的列，SQL 为 Doris 执行的 Doris SQL：

```sql
SHOW CREATE VIEW iceberg_view_ctl.demo_db.v_demo;
```

```text
+--------+--------------------------------------------------------------------------------+----------------------+----------------------+
| View   | Create View                                                                    | character_set_client | collation_connection |
+--------+--------------------------------------------------------------------------------+----------------------+----------------------+
| v_demo | CREATE VIEW `v_demo` (`declared_col`) AS SELECT CAST(42 AS INT) AS doris_value | utf8mb4              | utf8mb4_0900_bin     |
+--------+--------------------------------------------------------------------------------+----------------------+----------------------+
```

`SHOW CREATE TABLE` 返回相同的语句。未开启方言模式时，`SHOW CREATE VIEW` 报错并提示改用 `SHOW CREATE TABLE`，`SHOW CREATE TABLE` 返回 Doris 按默认规则执行的 SQL：

```sql
SHOW CREATE TABLE iceberg_ctl.demo_db.v_demo;
```

```text
+--------+--------------------------------------------------------------+
| Table  | Create Table                                                 |
+--------+--------------------------------------------------------------+
| v_demo | CREATE VIEW `v_demo` AS SELECT CAST(7 AS INT) AS spark_value |
+--------+--------------------------------------------------------------+
```

开启方言模式后，对没有 Doris SQL 的视图（如 `v_spark_only`）执行 `SHOW CREATE VIEW` 或 `SHOW CREATE TABLE`，会报与查询时相同的错误。此时可以用 `SHOW VIEW DIALECTS` 查看视图中保存的 SQL。

### 为视图添加或修改 Doris SQL {#add-doris-sql-to-view}

自 5.0.0 版本起，可以直接在 Doris 中用 [ALTER VIEW](../../sql-manual/sql-statements/table-and-view/view/ALTER-VIEW.md) 为已有的 Iceberg 视图添加或修改 Doris SQL。视图当前版本没有 Doris SQL 时用 `ADD DIALECT`，已有时用 `MODIFY DIALECT`。两者都会保留其他方言的 SQL、视图声明的列、默认 Catalog、默认命名空间和视图属性。

#### 使用 ALTER VIEW 的条件

- 仅支持使用 Hive Metastore（HMS）的 Iceberg Catalog，要求 `iceberg.catalog.type = hms` 且 `iceberg.view.dialect-mode = true`。Hive Catalog 和 Iceberg REST Catalog 支持方言模式下的读取，但不支持这两个子句。通过 Hive Catalog 访问的 Iceberg 视图，可以改用连接同一 HMS 的 Iceberg Catalog 修改。
- 必须启用 Iceberg 的 Metastore 锁。Catalog 使用的 Hive 配置（例如 `hive.conf.resources` 指定的 `hive-site.xml`）中，`iceberg.engine.hive.lock-enabled` 默认为 `true`。设为 `false` 时，Doris 拒绝写入。
- 不支持传统 Hive 视图和视图属性 `security = definer` 的 Iceberg 视图。
- 执行者需要目标视图的 `ALTER_PRIV` 和查询所读取的表、视图的 `SELECT_PRIV`。Catalog 使用的凭证需要能更新 HMS 中的视图并写入存储系统中的元数据文件。

#### 在 Spark 和 Doris 中共享订单汇总视图

本例先在 Spark 中创建按客户汇总订单金额的 Iceberg 视图，再为它添加 Doris SQL。请在测试环境中操作。

**1. 在 Spark 中创建表和视图**

假设 Spark 已启用 Iceberg SQL 扩展，并配置了支持 Iceberg 视图的 `SparkCatalog`（名为 `spark_cat`，类型为 `hive`）。使用有权建库、建表、写入数据和创建视图的账号执行以下 Spark SQL。

```sql
CREATE NAMESPACE IF NOT EXISTS spark_cat.demo_db;
USE spark_cat.demo_db;

CREATE TABLE orders (customer_id BIGINT, amount DECIMAL(10, 2)) USING iceberg;
INSERT INTO orders VALUES (1, 10.50), (1, 4.50), (2, 3.00);

CREATE VIEW v_order_totals AS
SELECT customer_id, SUM(amount) AS total_amount
FROM orders
GROUP BY customer_id;
```

**2. 在 Doris 中创建连接同一 HMS 的 Iceberg Catalog**

以下示例使用未开启 Kerberos 的 HDFS。请替换 HMS 地址和 HDFS 用户名，并按实际环境配置[存储系统](#支持的存储系统)。创建 Catalog 需要 `CREATE_PRIV`。要验证查询结果，还需对目标视图有 `SELECT_PRIV`。

```sql
CREATE CATALOG iceberg_hms PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = 'hms',
    'hive.metastore.uris' = 'thrift://hms.example.com:9083',
    'hadoop.username' = 'doris',
    'iceberg.view.dialect-mode' = 'true',
    'iceberg.view.catalog-mapping.spark_cat' = 'iceberg_hms'
);
```

**3. 检查视图中保存的 SQL 和声明的列**

```sql
SHOW VIEW DIALECTS FROM iceberg_hms.demo_db.v_order_totals;
DESC iceberg_hms.demo_db.v_order_totals;
```

`SHOW VIEW DIALECTS` 只返回一行，`Kind` 为 `ICEBERG_VIEW`，`Dialect` 为 `spark`，`Selected` 为 `false`，`Diagnostic` 提示 `no executable SQL representation`。`DESC` 显示视图声明了 `customer_id BIGINT` 和 `total_amount DECIMAL(20, 2)` 两列。

**4. 添加 Doris SQL 并验证查询结果**

在 Doris 中，对 `DECIMAL(10, 2)` 求 `SUM` 默认返回 `DECIMAL(38, 2)`，超出了 `total_amount` 声明的精度。确认金额不会超出声明的范围后，用 `CAST` 转换类型，并用 `AS` 指定声明的列名。

```sql
ALTER VIEW iceberg_hms.demo_db.v_order_totals
ADD DIALECT AS
SELECT customer_id, CAST(SUM(amount) AS DECIMAL(20, 2)) AS total_amount
FROM orders
GROUP BY customer_id;

SHOW VIEW DIALECTS FROM iceberg_hms.demo_db.v_order_totals;
SELECT * FROM iceberg_hms.demo_db.v_order_totals ORDER BY customer_id;
```

写入和查询时，Doris 都使用视图记录的命名空间 `demo_db` 解析 `orders`。如果视图记录的默认 Catalog 是 `spark_cat`，上面的 [Catalog 映射](#view-dialect-mode-name-resolution)将它映射到 `iceberg_hms`。如果视图没有记录默认 Catalog，Doris 直接使用视图所在的 `iceberg_hms`。两种情况下，查询读取的都是 `iceberg_hms.demo_db.orders`。

此时 `SHOW VIEW DIALECTS` 返回 `spark` 和 `doris` 两行，只有 `doris` 行的 `Selected` 为 `true`。查询结果如下。

```text
+-------------+--------------+
| customer_id | total_amount |
+-------------+--------------+
|           1 |        15.00 |
|           2 |         3.00 |
+-------------+--------------+
```

**5. 修改 Doris SQL**

如果希望在 SQL 中明确指定库名，可以用 `MODIFY DIALECT` 替换刚才的 Doris SQL。修改后，Spark SQL 保持不变，查询结果与上面相同。

```sql
ALTER VIEW iceberg_hms.demo_db.v_order_totals
MODIFY DIALECT AS
SELECT customer_id, CAST(SUM(amount) AS DECIMAL(20, 2)) AS total_amount
FROM demo_db.orders
GROUP BY customer_id;

SELECT * FROM iceberg_hms.demo_db.v_order_totals ORDER BY customer_id;
```

#### 写入校验与版本变化

- 写入前，Doris 按默认 SQL 模式解析查询，检查引用的对象、权限和[结果列](#view-dialect-mode-columns)。读取已有 SQL 时，Doris 按视图声明给结果列命名。写入时还要求查询返回的列名按位置与声明一致（不区分大小写）。校验不会执行查询，也不会比较不同方言的结果，写入后建议实际查询并核对结果。
- Doris 按原文保存查询。提交更改后，视图的当前版本随之更新。`MODIFY DIALECT` 提交的 SQL 与已有文本完全相同时不写入。恢复到历史定义时，Iceberg 可能重新使用已有的版本号。
- 如果视图在校验后、提交前发生变化，Doris 会拒绝本次提交。请核对最新定义后重试。如果报错 `Cannot tell whether the new version of view ... was committed`，请先用 `SHOW VIEW DIALECTS` 检查 `Version` 和 `Sql`，确认更改是否已生效，再决定是否重试。

:::caution 对其他 Catalog 的影响
Doris 写入的视图版本记录 `engine-name = doris`。即使另一个 Iceberg Catalog 没有开启方言模式，按[默认规则](#view-dialect-mode-sql-selection)读取这个版本时，也会改用 Doris SQL，但不会应用 Catalog 映射。未开启方言模式的 Hive Catalog 仍读取 HMS 中的 SQL 副本。上例没有 `hive` 方言，且第一段 SQL 仍是 Spark SQL，因此该副本仍为 Spark SQL。
:::

#### 使用外部工具添加 Doris SQL

对于 Iceberg REST Catalog，可以直接调用 REST 接口提交新版本（`add-view-version`），也可以使用 Iceberg Java API。下面用 Java API 为 [REST 示例](#view-dialect-mode-example)中的 `v_spark_only` 添加 Doris SQL，并保留原来的 Spark SQL。

```java
import org.apache.iceberg.catalog.TableIdentifier;
import org.apache.iceberg.catalog.ViewCatalog;
import org.apache.iceberg.view.ReplaceViewVersion;
import org.apache.iceberg.view.SQLViewRepresentation;
import org.apache.iceberg.view.View;
import org.apache.iceberg.view.ViewRepresentation;
import org.apache.iceberg.view.ViewVersion;

// catalog 为已初始化的 ViewCatalog，例如 RESTCatalog 或 HiveCatalog
static void addDorisSql(ViewCatalog catalog) {
    View view = catalog.loadView(TableIdentifier.of("demo_db", "v_spark_only"));
    ViewVersion current = view.currentVersion();

    ReplaceViewVersion replace = view.replaceVersion()
            .withSchema(view.schema())
            .withDefaultNamespace(current.defaultNamespace())
            .withDefaultCatalog(current.defaultCatalog());
    // 保留已有方言的 SQL
    for (ViewRepresentation representation : current.representations()) {
        if (representation instanceof SQLViewRepresentation) {
            SQLViewRepresentation sql = (SQLViewRepresentation) representation;
            replace = replace.withQuery(sql.dialect(), sql.sql());
        }
    }
    // 添加 Doris SQL
    replace.withQuery("doris", "SELECT CAST(42 AS INT) AS declared_col").commit();
}
```

编写 Doris SQL 时注意：

- 方言名使用 `doris`，不区分大小写。一个版本中只能有一段 Doris SQL。
- SQL 必须是查询语句，返回的列数与视图声明的列数相同，各列类型与声明的类型相同或可以放宽，见[视图声明的列](#view-dialect-mode-columns)。
- 表名按[表名解析与 Catalog 映射](#view-dialect-mode-name-resolution)的规则书写，函数和 SQL 模式的要求见[开启前后的行为对比](#view-dialect-mode-behavior)。

维护视图时注意：

- Iceberg 默认不允许视图的新版本丢弃已有方言的 SQL（视图属性 `replace.drop-dialect.allowed` 默认为 `false`）。因此添加 Doris SQL 时，新版本需要保留原有的 SQL，如上例所示。
- 同理，视图有了 Doris SQL 之后，其他引擎只用自己方言的 SQL 替换视图定义时（例如在 Spark 中执行 `CREATE OR REPLACE VIEW`），会被 Iceberg 拒绝。允许丢弃方言时，只提交 Spark SQL 会移除已有的 Doris SQL。开启方言模式的 Catalog 要等到重新添加 Doris SQL 后才能查询该视图。视图定义变化时，请同步更新其中的 Doris SQL。
- 新版本没有记录 `engine-name` 时（例如在未设置引擎名的 Java 程序中提交，如上例），按[默认规则](#view-dialect-mode-sql-selection)，未开启方言模式的 Catalog 也会执行其中的 Doris SQL，但表名解析、查询结果的列和权限检查仍按默认方式处理。

### 通过 Hive Catalog 读取 Iceberg 视图 {#view-dialect-mode-hive-catalog}

Hive Metastore 中的 Iceberg 视图也可以通过 Hive Catalog 读取。Hive Catalog 同样支持 `iceberg.view.dialect-mode`、`iceberg.view.catalog-mapping.<name>` 和 `iceberg.view.compatible-dialects`，开启方言模式后的变化如下，其他规则与 Iceberg Catalog 相同：

| 项目 | 未开启（默认） | 开启方言模式 |
| --- | --- | --- |
| 执行的 SQL | Iceberg 写入 Hive Metastore 的 SQL 副本（`hive` 方言的 SQL，没有时为第一段 SQL） | 视图中的 Doris SQL |
| 查询结果的列 | Hive Metastore 中记录的列 | 视图声明的列 |
| `DROP VIEW` | 只删除 Hive Metastore 中的视图条目，视图的元数据文件保留在存储中 | 通过 Iceberg 删除视图，同时删除视图当前的元数据文件 |

传统 Hive 视图仍按所在 Catalog 和数据库解析 HiveQL，权限检查以 Hive 视图本身为准。如果 Hive 视图读取了 Iceberg 视图，后者按其所在 Catalog 的方言模式执行。开启方言模式后，`SHOW CREATE VIEW` 也可以用于传统 Hive 视图。

Hive Catalog 本身就能读取传统 Hive 视图，因此不支持 `iceberg.hms.hive-view.enabled`，设为 `true` 时报错。

### 读取 Hive Metastore 中的 Hive 视图 {#iceberg-hms-hive-views}

`iceberg.catalog.type` 为 `hms` 的 Iceberg Catalog 默认只处理 Iceberg 表和 Iceberg 视图。Hive Metastore 中的传统 Hive 视图（由 Hive 等引擎创建的视图）不会出现在 `SHOW TABLES` 的结果中，也无法查询。

将 `iceberg.hms.hive-view.enabled` 设为 `true` 后：

- `SHOW TABLES` 会列出传统 Hive 视图。
- 可以查询传统 Hive 视图。Doris 执行其中的 HiveQL，并在当前 Iceberg Catalog 中解析表名，因此只能查询读取 Iceberg 表或 Iceberg 视图的 Hive 视图。读取 Hive 表的 Hive 视图会报错 `Table [...] does not exist`，请通过 Hive Catalog 查询这类视图。
- 不能通过 Iceberg Catalog 删除传统 Hive 视图，`DROP VIEW` 会报错 `DROP VIEW from an Iceberg catalog requires a standard Iceberg view. Use a Hive catalog for traditional Hive views.`。
- 权限检查与 Hive Catalog 相同，只检查 Hive 视图本身的权限。

该属性与方言模式相互独立。只开启方言模式时，查询传统 Hive 视图会报错 `Traditional Hive view <db>.<view> requires iceberg.hms.hive-view.enabled=true or a Hive catalog`。

### 使用限制 {#view-dialect-mode-limitations}

- 列或 `*` 的限定名无法使用 Catalog 映射，也不支持超过三段的列名（如 `ctl.db.tbl.col`）。建议在 `FROM` 或 `JOIN` 中指定表的完整名称和别名，再用 `别名.列名` 或 `别名.*` 引用列。
- 如果配置了 `external_catalog.name`，且视图保存的默认命名空间以该远端 Catalog 层级结尾，则不支持使用这段命名空间解析不带库名的表。请在视图 SQL 中显式写出 Doris 可见的库名，例如 `db.tbl`。
- 未开启方言模式的 Catalog 中的视图，如果读取了开启方言模式的视图，而后者又读取了 Doris 内表，查询会报错 `Cannot read table ... from an external view: it was not collected before the statement took its read locks. ...`，目前不支持这种嵌套。当 `SET_VAR(sql_mode=...)` 改变了外部视图定义的解析结果，或行策略中的子查询读取此前未收集的内表时，也可能出现该错误。
- 使用默认的 `enable_strict_cast=false` 时，如果 SQL 返回的 `STRUCT` 字段是 `DATETIME(0)`，而视图声明该字段为必填的 Iceberg `timestamp`，放宽精度时可能报转换错误。使用不可为空的 `DATETIME(6)` 源列时，字段的精度与声明一致。
- 读取了方言模式视图的查询不使用 SQL Cache。
- 5.0.0 之前版本的 FE 会忽略这些属性，按默认方式读取视图。滚动升级或降级期间，同一个查询在不同 FE 上的结果可能不同，建议所有 FE 都升级到 5.0.0 之后再开启方言模式。

### 使用建议 {#view-dialect-mode-best-practices}

- 适合开启方言模式的情况：视图由 Spark 等其他引擎创建，其中的 SQL 在 Doris 中无法解析或结果不符合预期，并且可以为这些视图维护 Doris SQL。如果视图中的 SQL 在 Doris 中可以正常执行，或者无法为视图添加 Doris SQL，保持默认设置即可。
- 开启方言模式后，没有 Doris SQL 的视图无法查询。可以像[使用示例](#view-dialect-mode-example)那样，另建一个连接同一元数据服务、开启方言模式的 Catalog，用于查询已有 Doris SQL 的视图，原 Catalog 保持默认设置。在开启方言模式的 Catalog 中，可以用 `SHOW VIEW DIALECTS` 检查视图是否已有 Doris SQL。
- 如果查询报错 `Missing catalog mapping for ...`，请按错误信息中的名称补充 `iceberg.view.catalog-mapping.<name>`，并确认目标 Catalog 可用。
- 开启前，确认查询视图的用户有视图所读取的表的查询权限。
- 视图定义在其他引擎中修改后，同步更新其中的 Doris SQL。

## 系统表

> 该功能自 3.1.0 版本支持

Doris 支持查询 Iceberg 系统表，用于查询表的相关元信息。支持使用系统表查看快照历史、清单文件、数据文件、分区等信息。

要访问 Iceberg 表的元数据，可以在表名后添加 `$` 符号，后跟系统表名称：

```sql
SELECT * FROM iceberg_table$system_table_name;
```

例如，要查看表的历史记录，可以执行：

```sql
SELECT * FROM iceberg_table$history;
```

> `all_manifests` 系统表从 4.0.4 版本开始支持。
>
> `position_deletes` 系统表从 4.1.4 版本开始支持。
>
> `labels` 系统表从 5.0.0 版本开始支持，仅适用于 Iceberg REST Catalog。

:::caution 版本行为变更（4.1.4）

自 4.1.4 版本起，Iceberg 系统表改为通过原生执行路径查询，同时**移除了 `iceberg_meta()` 表函数**。请统一使用 `<table>$<system_table_name>` 的系统表语法，详见 [ICEBERG_META](../../sql-manual/sql-functions/table-valued-functions/iceberg-meta.md)。

系统表本身的访问语法和返回结果不变。此外，系统表也支持 `SHOW CREATE TABLE`。

:::

### entries

显示表当前快照的所有清单条目：

`all_entries` 和 `entries` 类似，区别在于 `all_entries` 包含了所有快照的条目，而 `entries` 只包含当前快照的条目。

```sql
SELECT * FROM iceberg_table$entries;
```

结果：

```text
+--------+---------------------+-----------------+----------------------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| status | snapshot_id         | sequence_number | file_sequence_number | data_file                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | readable_metrics                                                                                                                                                                                                                                                   |
+--------+---------------------+-----------------+----------------------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
|      2 | 4890031351138056789 |               1 |                    1 | {"content":0, "file_path":"s3://.../iceberg_table/data/id=1/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00001.parquet", "file_format":"PARQUET", "spec_id":0, "partition":{"id":1}, "record_count":1, "file_size_in_bytes":625, "column_sizes":{1:36, 2:41}, "value_counts":{1:1, 2:1}, "null_value_counts":{1:0, 2:0}, "nan_value_counts":{}, "lower_bounds":{1:"   ", 2:"Alice"}, "upper_bounds":{1:"   ", 2:"Alice"}, "key_metadata":null, "split_offsets":[4], "equality_ids":null, "sort_order_id":0, "first_row_id":null, "referenced_data_file":null, "content_offset":null, "content_size_in_bytes":null} | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":1, "upper_bound":1}, "name":{"column_size":41, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Alice", "upper_bound":"Alice"}} |
|      0 | 1851184769713369003 |               1 |                    1 | {"content":0, "file_path":"s3://.../iceberg_table/data/id=2/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00002.parquet", "file_format":"PARQUET", "spec_id":0, "partition":{"id":2}, "record_count":1, "file_size_in_bytes":611, "column_sizes":{1:36, 2:39}, "value_counts":{1:1, 2:1}, "null_value_counts":{1:0, 2:0}, "nan_value_counts":{}, "lower_bounds":{1:"   ", 2:"Bob"}, "upper_bounds":{1:"   ", 2:"Bob"}, "key_metadata":null, "split_offsets":[4], "equality_ids":null, "sort_order_id":0, "first_row_id":null, "referenced_data_file":null, "content_offset":null, "content_size_in_bytes":null}     | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":2, "upper_bound":2}, "name":{"column_size":39, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Bob", "upper_bound":"Bob"}}     |
+--------+---------------------+-----------------+----------------------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

### files

显示当前快照的文件信息：

```sql
SELECT * FROM iceberg_table$files;
```

结果：
```text
+---------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------+-------------+---------+-----------+--------------+--------------------+--------------+--------------+-------------------+------------------+-----------------------+-----------------------+--------------+---------------+--------------+---------------+--------------+----------------------+----------------+-----------------------+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| content | file_path                                                                                       | file_format | spec_id | partition | record_count | file_size_in_bytes | column_sizes | value_counts | null_value_counts | nan_value_counts | lower_bounds          | upper_bounds          | key_metadata | split_offsets | equality_ids | sort_order_id | first_row_id | referenced_data_file | content_offset | content_size_in_bytes | readable_metrics                                                                                                                                                                                                                                                   |
+---------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------+-------------+---------+-----------+--------------+--------------------+--------------+--------------+-------------------+------------------+-----------------------+-----------------------+--------------+---------------+--------------+---------------+--------------+----------------------+----------------+-----------------------+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
|       0 | s3://.../iceberg_table/data/id=2/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00002.parquet  | PARQUET     |       0 | {"id":2}  |            1 |                611 | {1:36, 2:39} | {1:1, 2:1}   | {1:0, 2:0}        | {}               | {1:"   ", 2:"Bob"}   | {1:"   ", 2:"Bob"}   | NULL         | [4]           | NULL         |             0 |         NULL | NULL                 |           NULL |                  NULL | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":2, "upper_bound":2}, "name":{"column_size":39, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Bob", "upper_bound":"Bob"}}     |
|       0 | s3://.../iceberg_table/data/id=4/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00004.parquet  | PARQUET     |       0 | {"id":4}  |            1 |                618 | {1:36, 2:40} | {1:1, 2:1}   | {1:0, 2:0}        | {}               | {1:"   ", 2:"Dave"}  | {1:"   ", 2:"Dave"}  | NULL         | [4]           | NULL         |             0 |         NULL | NULL                 |           NULL |                  NULL | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":4, "upper_bound":4}, "name":{"column_size":40, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Dave", "upper_bound":"Dave"}}   |
|       0 | s3://.../iceberg_table/data/id=6/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00006.parquet  | PARQUET     |       0 | {"id":6}  |            1 |                625 | {1:36, 2:41} | {1:1, 2:1}   | {1:0, 2:0}        | {}               | {1:"   ", 2:"Frank"} | {1:"   ", 2:"Frank"} | NULL         | [4]           | NULL         |             0 |         NULL | NULL                 |           NULL |                  NULL | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":6, "upper_bound":6}, "name":{"column_size":41, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Frank", "upper_bound":"Frank"}} |
|       0 | s3://.../iceberg_table/data/id=8/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00008.parquet  | PARQUET     |       0 | {"id":8}  |            1 |                625 | {1:36, 2:41} | {1:1, 2:1}   | {1:0, 2:0}        | {}               | {1:"   ", 2:"Heidi"} | {1:"   ", 2:"Heidi"} | NULL         | [4]           | NULL         |             0 |         NULL | NULL                 |           NULL |                  NULL | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":8, "upper_bound":8}, "name":{"column_size":41, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Heidi", "upper_bound":"Heidi"}} |
|       0 | s3://.../iceberg_table/data/id=10/00000-16-79ef2fd7-9997-47eb-a91a-9f7af8201315-0-00010.parquet | PARQUET     |       0 | {"id":10} |            1 |                618 | {1:36, 2:40} | {1:1, 2:1}   | {1:0, 2:0}        | {}               | {1:"   ", 2:"Judy"}  | {1:"   ", 2:"Judy"}  | NULL         | [4]           | NULL         |             0 |         NULL | NULL                 |           NULL |                  NULL | {"id":{"column_size":36, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":10, "upper_bound":10}, "name":{"column_size":40, "value_count":1, "null_value_count":0, "nan_value_count":null, "lower_bound":"Judy", "upper_bound":"Judy"}} |
+---------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------+-------------+---------+-----------+--------------+--------------------+--------------+--------------+-------------------+------------------+-----------------------+-----------------------+--------------+---------------+--------------+---------------+--------------+----------------------+----------------+-----------------------+--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

类似于 `files` 系统表，还可以通过以下系统表查询特定类型的文件信息：

```sql
-- 查询当前快照的数据文件
SELECT * FROM iceberg_table$data_files;

-- 查询当前快照的删除文件
SELECT * FROM iceberg_table$delete_files;

-- 查询所有快照的所有文件（包括数据和删除文件）
SELECT * FROM iceberg_table$all_files;

-- 查询所有快照的数据文件
SELECT * FROM iceberg_table$all_data_files;

-- 查询所有快照的删除文件
SELECT * FROM iceberg_table$all_delete_files;
```

这些表的结果格式与 `files` 系统表相似，但分别专注于数据文件或删除文件。`all_` 前缀的系统表包含了所有快照中的文件，而不仅仅是当前快照的文件。

注意：当表中不存在特定类型的文件时（例如，表中没有删除文件时查询 `delete_files`），查询结果可能为空。

### history

显示表的所有历史记录：

```sql
SELECT * FROM iceberg_table$history;
```

结果：

```text
+----------------------------+---------------------+---------------------+---------------------+
| made_current_at            | snapshot_id         | parent_id           | is_current_ancestor |
+----------------------------+---------------------+---------------------+---------------------+
| 2025-06-12 22:29:16.357000 | 1851184769713369003 |                NULL |                   1 |
| 2025-06-12 22:29:39.922000 | 4890031351138056789 | 1851184769713369003 |                   1 |
+----------------------------+---------------------+---------------------+---------------------+
```

### labels

> 该功能自 5.0.0 版本支持

显示 REST Catalog 为 Iceberg 表提供的表级（`object`）和字段级（`field`）标签，每个标签键值对占一行。可用于查看表的负责人、字段的数据分类等信息。

仅当 Catalog 的 `iceberg.catalog.type` 为 `rest` 时支持该系统表，无需额外开启 Doris 配置。标签由 REST Catalog 服务在加载表时返回，标签的创建和修改需通过服务提供方完成。这里的标签是描述表或字段的键值对，与 [refs](#refs) 中引用快照的 Tag 不同。

**字段说明：**

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `scope` | `TEXT` | 标签作用范围：`object` 表示表级标签，`field` 表示字段级标签。 |
| `field_id` | `INT` | Iceberg 字段 ID。表级标签为 `NULL`。 |
| `field_name` | `TEXT` | 根据当前表结构解析的字段名，嵌套字段使用完整路径，例如 `address.city`。表级标签为 `NULL`；字段 ID 在当前表结构中不存在时也为 `NULL`。 |
| `key` | `TEXT` | 标签键。`key` 是 Doris 保留字，在 SQL 中显式引用该列时需使用反引号。 |
| `value` | `TEXT` | 标签值。 |

**查询示例：**

以下示例假设已按照 [Iceberg REST Catalog](#iceberg-rest-catalog) 章节配置 Catalog `iceberg_ctl`，其中存在表 `iceberg_db.iceberg_tbl`，且当前用户具有该表的查询权限。REST Catalog 服务已为该表设置并返回以下标签：

- 表级标签：`owner=team-a`。
- 字段 `email`（字段 ID 为 `2`）的标签：`classification=pii`。
- 嵌套字段 `address.city`（字段 ID 为 `5`）的标签：`classification=location`。

查询全部标签，并按作用范围、字段 ID 和标签键排序：

```sql
SELECT * FROM iceberg_ctl.iceberg_db.iceberg_tbl$labels
ORDER BY scope, field_id, `key`;
```

结果：

```text
+--------+----------+--------------+----------------+----------+
| scope  | field_id | field_name   | key            | value    |
+--------+----------+--------------+----------------+----------+
| field  |        2 | email        | classification | pii      |
| field  |        5 | address.city | classification | location |
| object |     NULL | NULL         | owner          | team-a   |
+--------+----------+--------------+----------------+----------+
```

筛选标记为 `pii` 的字段：

```sql
SELECT field_name, `key`, value
FROM iceberg_ctl.iceberg_db.iceberg_tbl$labels
WHERE scope = 'field' AND `key` = 'classification' AND value = 'pii';
```

结果：

```text
+------------+----------------+-------+
| field_name | key            | value |
+------------+----------------+-------+
| email      | classification | pii   |
+------------+----------------+-------+
```

**缓存与刷新：**

标签随表元数据一起缓存，遵循 `meta.cache.iceberg.table.ttl-second` 的设置。服务端修改标签后，建议刷新原始表，再查询 `$labels` 以获取更新后的标签：

```sql
REFRESH TABLE iceberg_ctl.iceberg_db.iceberg_tbl;
```

刷新后，下一次 `$labels` 查询会重新加载表并读取服务端返回的标签。将 `meta.cache.iceberg.table.ttl-second` 设为 `0` 可关闭表元数据缓存，使每次查询重新加载标签；缓存配置详见[元数据缓存](#meta-cache)。

**注意事项：**

- REST Catalog 服务未返回标签时，查询结果为空。即使表尚未产生任何快照，只要服务端返回标签，仍可查询到这些标签。`COUNT(*)` 统计的是标签键值对数量，而不是原始表的数据行数。
- 标签不随快照进行版本管理。对 `$labels` 使用 `FOR VERSION AS OF` 不会读取历史标签，仍返回本次加载的标签，字段名也按当前表结构解析。
- 字段标签按字段 ID 关联。字段重命名后，`field_name` 显示新名称；字段删除后，如果服务端仍返回该字段的标签，则保留 `field_id`，`field_name` 为 `NULL`。
- 非 REST Catalog 不支持 `$labels`，查询会报 `Unknown sys table` 错误。要求服务端扫描规划（server-side scan planning）的 REST Catalog 也不支持查询该系统表。

### manifests

显示表的当前 manifest 文件信息：

```sql
SELECT * FROM iceberg_table$manifests;
```

结果：

```text
+---------+------------------------------------------------------------------------------------------------------------------------------------------------+--------+-------------------+---------------------+------------------------+---------------------------+--------------------------+--------------------------+-----------------------------+----------------------------+--------------------------------------------------------------------------------+
| content | path                                                                         | length | partition_spec_id | added_snapshot_id   | added_data_files_count | existing_data_files_count | deleted_data_files_count | added_delete_files_count | existing_delete_files_count | deleted_delete_files_count | partition_summaries                                                            |
+---------+------------------------------------------------------------------------------------------------------------------------------------------------+--------+-------------------+---------------------+------------------------+---------------------------+--------------------------+--------------------------+-----------------------------+----------------------------+--------------------------------------------------------------------------------+
|       0 | s3://.../iceberg_table/metadata/3194eb8b-5ea4-4cbe-95ba-073229458e7b-m0.avro |   7138 |                 0 | 4890031351138056789 |                      0 |                         5 |                        5 |                        0 |                           0 |                          0 | [{"contains_null":0, "contains_nan":0, "lower_bound":"1", "upper_bound":"10"}] |
+---------+------------------------------------------------------------------------------------------------------------------------------------------------+--------+-------------------+---------------------+------------------------+---------------------------+--------------------------+--------------------------+-----------------------------+----------------------------+--------------------------------------------------------------------------------+
```

### all_manifests

> 该功能自 4.0.4 版本支持

显示表的所有有效快照的 manifest 文件信息：

`all_manifests` 和 `manifests` 的结构相同，区别在于 `all_manifests` 包含了所有有效快照的 manifest 文件，而 `manifests` 只包含当前快照的 manifest 文件。

```sql
SELECT * FROM iceberg_table$all_manifests;
```

结果格式与 `manifests` 系统表相同。

### metadata_log_entries

显示表的元数据日志条目：

```sql
SELECT * FROM iceberg_table$metadata_log_entries;
```

结果：

```text
+----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------------+---------------------+------------------+------------------------+
| timestamp                  | file                                                                                     | latest_snapshot_id  | latest_schema_id | latest_sequence_number |
+----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------------+---------------------+------------------+------------------------+
| 2025-06-12 22:29:06.948000 | s3://.../iceberg_table/metadata/00000-e373aa16-15f1-4e69-ae7d-5ed64199cf9a.metadata.json |                NULL |             NULL |                   NULL |
| 2025-06-12 22:29:16.357000 | s3://.../iceberg_table/metadata/00001-bbc8e244-e41c-4958-92f4-63b8c3ee1196.metadata.json | 1851184769713369003 |                0 |                      1 |
| 2025-06-12 22:29:39.922000 | s3://.../iceberg_table/metadata/00002-7dc00d6a-6269-4200-9d28-5f8c1c6b9f99.metadata.json | 4890031351138056789 |                0 |                      2 |
+----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------------+---------------------+------------------+------------------------+
```

### partitions

显示表的当前分区信息：

```sql
SELECT * FROM iceberg_table$partitions;
```

结果：

```text
+-----------+---------+--------------+------------+-------------------------------+------------------------------+----------------------------+------------------------------+----------------------------+----------------------------+--------------------------+
| partition | spec_id | record_count | file_count | total_data_file_size_in_bytes | position_delete_record_count | position_delete_file_count | equality_delete_record_count | equality_delete_file_count | last_updated_at            | last_updated_snapshot_id |
+-----------+---------+--------------+------------+-------------------------------+------------------------------+----------------------------+------------------------------+----------------------------+----------------------------+--------------------------+
| {"id":8}  |       0 |            1 |          1 |                           625 |                            0 |                          0 |                            0 |                          0 | 2025-06-12 22:29:16.357000 |      1851184769713369003 |
| {"id":6}  |       0 |            1 |          1 |                           625 |                            0 |                          0 |                            0 |                          0 | 2025-06-12 22:29:16.357000 |      1851184769713369003 |
| {"id":10} |       0 |            1 |          1 |                           618 |                            0 |                          0 |                            0 |                          0 | 2025-06-12 22:29:16.357000 |      1851184769713369003 |
| {"id":4}  |       0 |            1 |          1 |                           618 |                            0 |                          0 |                            0 |                          0 | 2025-06-12 22:29:16.357000 |      1851184769713369003 |
| {"id":2}  |       0 |            1 |          1 |                           611 |                            0 |                          0 |                            0 |                          0 | 2025-06-12 22:29:16.357000 |      1851184769713369003 |
+-----------+---------+--------------+------------+-------------------------------+------------------------------+----------------------------+------------------------------+----------------------------+----------------------------+--------------------------+
```

注意：

1. 对于非分区表，`partitions` 表将不包含 `partition` 和 `spec_id` 字段。
2. `partitions` 表显示当前快照中包含数据文件或删除文件的分区。但是，删除文件未应用，因此在某些情况下，即使分区的所有数据行都已被删除文件标记为已删除，分区仍可能显示。

### refs

显示表的所有已知快照引用（分支和标签）：

```sql
SELECT * FROM iceberg_table$refs;
```

结果：

```text
+------+--------+---------------------+-------------------------+-----------------------+------------------------+
| name | type   | snapshot_id         | max_reference_age_in_ms | min_snapshots_to_keep | max_snapshot_age_in_ms |
+------+--------+---------------------+-------------------------+-----------------------+------------------------+
| main | BRANCH | 4890031351138056789 |                    NULL |                  NULL |                   NULL |
+------+--------+---------------------+-------------------------+-----------------------+------------------------+
```

### snapshots

显示表的所有有效快照：

```sql
SELECT * FROM iceberg_table$snapshots;
```

结果：

```text
+----------------------------+---------------------+---------------------+-----------+------------------------------------------------------------------------------------------------------------------------------------------------------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| committed_at               | snapshot_id         | parent_id           | operation | manifest_list                                                                                        | summary                                                                                                                                                                                                                                                                                                                      |
+----------------------------+---------------------+---------------------+-----------+------------------------------------------------------------------------------------------------------------------------------------------------------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| 2025-06-12 22:29:16.357000 | 1851184769713369003 |                NULL | append    | s3://.../iceberg_table/metadata/snap-1851184769713369003-1-82059f57-821a-4983-b083-002cc2cde313.avro | {"spark.app.id":"application_1738810850199_0472", "added-data-files":"10", "added-records":"10", "added-files-size":"6200", "changed-partition-count":"10", "total-records":"10", "total-files-size":"6200", "total-data-files":"10", "total-delete-files":"0", "total-position-deletes":"0", "total-equality-deletes":"0"}  |
| 2025-06-12 22:29:39.922000 | 4890031351138056789 | 1851184769713369003 | overwrite | s3://.../iceberg_table/metadata/snap-4890031351138056789-1-3194eb8b-5ea4-4cbe-95ba-073229458e7b.avro | {"spark.app.id":"application_1738810850199_0472", "deleted-data-files":"5", "deleted-records":"5", "removed-files-size":"3103", "changed-partition-count":"5", "total-records":"5", "total-files-size":"3097", "total-data-files":"5", "total-delete-files":"0", "total-position-deletes":"0", "total-equality-deletes":"0"} |
+----------------------------+---------------------+---------------------+-----------+------------------------------------------------------------------------------------------------------------------------------------------------------------------------+------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

## 写入操作

### INSERT INTO

INSERT 操作会将数据以追加的方式写入到目标表中。

例如：

```sql
INSERT INTO iceberg_tbl values (val1, val2, val3, val4);
INSERT INTO iceberg.iceberg_db.iceberg_tbl SELECT col1, col2 FROM internal.db1.tbl1;

INSERT INTO iceberg_tbl(col1, col2) values (val1, val2);
INSERT INTO iceberg_tbl(col1, col2, partition_col1, partition_col2) values (1, 2, "beijing", "2023-12-12");
```

自 3.1.0 版本，支持写入数据到指定分支：

```sql
INSERT INTO iceberg_tbl@branch(b1) values (val1, val2, val3, val4);
INSERT INTO iceberg_tbl@branch(b1) (col3, col4) values (val3, val4);
```

### INSERT OVERWRITE

:::caution 4.2.0 起默认覆盖整张表

对分区表执行 `INSERT OVERWRITE` 且省略 `PARTITION` 时，4.2.0 之前只替换本次写入的分区。自 4.2.0 起，[会话变量](../../sql-manual/basic-element/session-variables.md#iceberg_partition_overwrite_mode) `iceberg_partition_overwrite_mode` 默认为 `static`，会替换整张表。升级前请检查只写部分分区的定时任务，尤其是可能返回空结果的任务。

:::

| 写法 | 替换范围 | 输入为空时 |
| --- | --- | --- |
| 分区表，无 `PARTITION`，`static` | 全表，包括旧分区规范下的数据 | 清空整张表 |
| 分区表，无 `PARTITION`，`dynamic` | 本次写入涉及的分区 | 原分区不变 |
| 显式指定静态分区值 | 按给定分区条件覆盖，不受该变量影响 | 删除条件匹配的数据 |
| 非分区表 | 全表 | 清空整张表 |

例如，分区表 `daily_sales` 按 `dt` 分区，只想替换暂存表 `sales_delta` 中出现的日期时，在执行写入的同一会话中设置：

```sql
SET iceberg_partition_overwrite_mode = 'dynamic';
INSERT OVERWRITE TABLE daily_sales SELECT * FROM sales_delta;
SET iceberg_partition_overwrite_mode = 'static';
```

两张表的列顺序和类型须匹配。如果暂存表只有一天的数据，其他日期的数据会保留。以下为省略 `PARTITION` 的常见写法。

```sql
INSERT OVERWRITE TABLE iceberg_tbl VALUES(val1, val2, val3, val4)
INSERT OVERWRITE TABLE iceberg.iceberg_db.iceberg_tbl(col1, col2) SELECT col1, col2 FROM internal.db1.tbl1;
```

自 3.1.0 版本，支持写入数据到指定分支：

```sql
INSERT OVERWRITE TABLE iceberg_tbl@branch(b1) values (val1, val2, val3, val4);
INSERT OVERWRITE TABLE iceberg_tbl@branch(b1) (col3, col4) values (val3, val4);
```

自 4.1.0 版本，支持写入数据到静态分区，或者静态分区和动态分区混合使用：

```sql
-- Full Static Partition
INSERT OVERWRITE TABLE iceberg_tbl PARTITION (dt='2025-01-25', region='bj')
SELECT id, name FROM source_table;

-- Hybrid Partition Mode: "dt" is static, "region" comes from SELECT dynamically
INSERT OVERWRITE TABLE iceberg_tbl PARTITION (dt='2025-01-25')
SELECT id, name, region FROM source_table;
```

### CTAS

可以通过 `CTAS` 语句创建 Iceberg 表并写入数据：

```sql
CREATE TABLE iceberg_ctas AS SELECT * FROM other_table;
```

自 Doris 5.0.0 版本起，CTAS 将查询结果中的 `VARBINARY` 映射为 Iceberg 的 `BINARY`。示例见[创建二进制列](#iceberg-binary-columns)。

CTAS 支持指定文件格式、分区方式等信息。

```sql
CREATE TABLE iceberg_ctas
PARTITION BY LIST (pt1, pt2) ()
AS SELECT col1,pt1,pt2 FROM part_ctas_src WHERE col1>0;

CREATE TABLE iceberg.iceberg_db.iceberg_ctas (col1,col2,pt1)
PARTITION BY LIST (pt1) ()
PROPERTIES (
    'write-format'='parquet',
    'compression-codec'='zstd'
)
AS SELECT col1,pt1 as col2,pt2 as pt1 FROM test_ctas.part_ctas_src WHERE col1>0;
```

### 写入数据到 Branch

> 该功能自 3.1.0 版本支持

```sql
INSERT INTO iceberg_table@branch(b1) SELECT * FROM other_table;
INSERT OVERWRITE TABLE iceberg_table@branch(b1) SELECT * FROM other_table;
```

### DELETE

:::tip 提示
该功能为实验功能，自 4.1.0 版本支持。
:::

DELETE 操作用于删除 Iceberg 表中满足指定条件的数据行。主要基于以下底层机制实现：对于 V2 格式表，系统将写入 Position Delete 文件；对于 V3 格式表，系统将写入 Puffin 格式的 Deletion Vectors 文件。

**前提条件：**

- Iceberg 表的格式版本（format-version）必须为 2 或更高版本。V1 格式的表不支持 DELETE 操作。

**语法：**

```sql
DELETE FROM iceberg_tbl WHERE <condition>;
```

**示例：**

```sql
-- 删除单行
DELETE FROM iceberg_tbl WHERE id = 1;

-- 使用复合条件删除
DELETE FROM iceberg_tbl WHERE age > 30 AND name = 'Bob';

-- 使用子查询删除
DELETE FROM iceberg_tbl WHERE id IN (SELECT id FROM other_table WHERE status = 'inactive');
```

分区表的 DELETE 操作用法一致：

```sql
DELETE FROM iceberg_partition_tbl WHERE id = 10;
```

### UPDATE

:::tip 提示
该功能为实验功能，自 4.1.0 版本支持。
:::

UPDATE 操作用于修改 Iceberg 表中满足指定条件的数据行。内部实现为先写入删除标记信息（V2 使用 Position Delete 文件，V3 使用 Puffin 格式的 Deletion Vectors 文件）标记旧数据行失效，然后追加写入更新后的新数据文件（如果开启的是 V3 格式选项，新插入行的提取追踪值 `_last_updated_sequence_number` 将会自动推进）。

**前提条件：**

- Iceberg 表的格式版本（format-version）必须为 2 或更高版本。V1 格式的表不支持 UPDATE 操作。

**语法：**

```sql
UPDATE iceberg_tbl SET <column1> = <value1> [, <column2> = <value2>, ...] WHERE <condition>;
```

**示例：**

```sql
-- 更新单列
UPDATE iceberg_tbl SET name = 'Alice_new' WHERE id = 1;

-- 更新多列
UPDATE iceberg_tbl SET name = 'Updated', age = 28 WHERE id = 2;

-- 使用表达式更新
UPDATE iceberg_tbl SET age = age * 2 + 1, name = concat(name, '-modified') WHERE id = 3;

-- 使用子查询作为条件
UPDATE iceberg_tbl SET name = 'UpdatedViaSubquery' WHERE id IN (SELECT id FROM other_table);
```

分区表的 UPDATE 操作用法一致：

```sql
UPDATE iceberg_partition_tbl SET name = 'Updated' WHERE id = 10;
```

### MERGE INTO

:::tip 提示
该功能为实验功能，自 4.1.0 版本支持。
:::

MERGE INTO 操作用于将源数据与目标 Iceberg 表进行匹配，并根据匹配结果执行插入、更新或删除操作。适合用于数据同步、增量更新等场景。

**前提条件：**

- Iceberg 表的格式版本（format-version）必须为 2 或更高版本。V1 格式的表不支持 MERGE INTO 操作。

**语法：**

```sql
MERGE INTO target_table t
USING <source> s
ON <merge_condition>
[WHEN MATCHED [AND <condition>] THEN DELETE]
[WHEN MATCHED [AND <condition>] THEN UPDATE SET <column1> = <value1> [, ...]]
[WHEN NOT MATCHED [AND <condition>] THEN INSERT (<columns>) VALUES (<values>)]
```

其中 `<source>` 可以是子查询或另一张表。

**示例：**

- 完整匹配操作（包含更新、删除和插入）：

    ```sql
    MERGE INTO iceberg_tbl t
    USING (
        SELECT 1 AS id, 'Alice_new' AS name, 26 AS age, 'U' AS flag
        UNION ALL
        SELECT 2, 'Bob', 30, 'D'
        UNION ALL
        SELECT 4, 'Dora', 28, 'I'
    ) s
    ON t.id = s.id
    WHEN MATCHED AND s.flag = 'D' THEN DELETE
    WHEN MATCHED THEN UPDATE SET
        name = s.name,
        age = s.age
    WHEN NOT MATCHED THEN INSERT (id, name, age)
    VALUES (s.id, s.name, s.age);
    ```

    上述示例中：

    * `id = 2` 的行因 `flag = 'D'` 被删除。
    * `id = 1` 的行被更新为新的 `name` 和 `age`。
    * `id = 4` 的行因在目标表中不存在而被插入。

- 仅执行匹配更新：

    ```sql
    MERGE INTO iceberg_tbl t
    USING (SELECT 1 AS id, 'Alice_matched' AS name, 26 AS age) s
    ON t.id = s.id
    WHEN MATCHED THEN UPDATE SET name = s.name, age = s.age;
    ```

- 仅执行不匹配时的插入：

    ```sql
    MERGE INTO iceberg_tbl t
    USING (SELECT 4 AS id, 'Dora' AS name, 40 AS age) s
    ON t.id = s.id
    WHEN NOT MATCHED THEN INSERT (id, name, age) VALUES (s.id, s.name, s.age);
    ```

- 使用子查询作为数据源：

    ```sql
    MERGE INTO iceberg_tbl t
    USING (SELECT id FROM other_table WHERE id = 2) s
    ON t.id = s.id
    WHEN MATCHED THEN UPDATE SET name = 'UpdatedViaSubquery';
    ```

- 分区表的 MERGE INTO 操作：

    ```sql
    MERGE INTO iceberg_partition_tbl t
    USING (
        SELECT 1 AS id, 'Alice_new' AS name, 26 AS age, DATE '2024-01-01' AS dt, 'U' AS flag
        UNION ALL
        SELECT 2, 'Bob', 30, DATE '2024-01-02', 'D'
        UNION ALL
        SELECT 4, 'Dora', 28, DATE '2024-01-04', 'I'
    ) s
    ON t.id = s.id
    WHEN MATCHED AND s.flag = 'D' THEN DELETE
    WHEN MATCHED THEN UPDATE SET
        name = s.name,
        age = s.age
    WHEN NOT MATCHED THEN INSERT (id, name, age, dt)
    VALUES (s.id, s.name, s.age, s.dt);
    ```

**注意事项：**

1. 以上三种操作（DELETE、UPDATE、MERGE INTO）均要求 Iceberg 表的格式版本（`format-version`）为 2 或更高版本。如果对 V1 格式的表执行这些操作，会报错：`must have format version 2 or higher for position deletes`。当执行于 V3 格式表时，系统不仅会使用 Puffin 格式存储 Deletion Vectors 代替原有的 Position Delete 数据，如果涉及内容更新，还会自动调整写入记录的血缘生命周期属性（`_last_updated_sequence_number`）。
2. 这些操作支持 Parquet 和 ORC 两种文件格式。
3. 并发写入场景下，Iceberg 提供了乐观并发控制机制。当发生写入冲突时，操作可能会抛出事务冲突异常。
4. UPDATE 和 MERGE INTO 中的 UPDATE 操作支持使用表达式和函数，例如 `age = age * 2 + 1` 或 `name = concat(name, '-modified')`。
5. 这些操作同时适用于分区表和非分区表。
6. **自 4.1.4 版本起**，`MERGE INTO` 会校验源表与目标表的匹配关系：当同一行目标数据被多行源数据匹配时，语句会报错 `multiple source rows matched the same target row`，而不是产生不确定的结果。如果确实存在一对多匹配，请先在源侧去重。

### 相关参数

* BE

  | 参数名称                                                                          | 描述                                                                                                                                                                                                                                                                                                                                                      | 默认值 |
  | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
  | `iceberg_sink_max_file_size`                                                  | 最大的数据文件大小。当写入数据量超过该大小后会关闭当前文件，滚动产生一个新文件继续写入                                                                                                                                                                                                                                                                                                            | 1GB  |
  | `table_sink_partition_write_max_partition_nums_per_writer`                    | BE 节点上每个 Instance 最大写入的分区数目                                                                                                                                                                                                                                                                                                                                 | 128  |
  | `table_sink_non_partition_write_scaling_data_processed_threshold`             | 非分区表开始 scaling-write 的数据量阈值。每增加 `table_sink_non_partition_write_scaling_data_processed_threshold` 数据就会发送给一个新的 writer（instance）进行写入。scaling-write 机制主要是为了根据数据量来使用不同数目的 writer（instance）来进行写入，会随着数据量的增加而增大写入的 writer（instance）数目，从而提高并发写入的吞吐。当数据量比较少的时候也会节省资源，并且尽可能地减少产生的文件数目 | 25MB |
  | `table_sink_partition_write_min_data_processed_rebalance_threshold`           | 分区表开始触发重平衡的最少数据量阈值。如果 `当前累积的数据量` - `自从上次触发重平衡或者最开始累积的数据量` >= `table_sink_partition_write_min_data_processed_rebalance_threshold`，就开始触发重平衡机制。如果发现最终生成的文件大小差异过大，可以调小该阈值来增加均衡度。当然过小的阈值会导致重平衡的成本增加，可能会影响性能                                                                                   | 25MB |
  | `table_sink_partition_write_min_partition_data_processed_rebalance_threshold` | 分区表开始进行重平衡时的最少的分区数据量阈值。如果 `当前分区的数据量` >= `阈值` * `当前分区已经分配的 task 数目`，就开始对该分区进行重平衡。如果发现最终生成的文件大小差异过大，可以调小该阈值来增加均衡度。当然过小的阈值会导致重平衡的成本增加，可能会影响性能                                                                                                                                        |      |

## 库表管理

### 创建和删除库

可以通过 `SWITCH` 语句切换到对应的 Catalog 下，执行 `CREATE DATABASE` 语句：

```sql
SWITCH iceberg;
CREATE DATABASE [IF NOT EXISTS] iceberg_db;
```

也可以使用全限定名创建，或指定 location（目前只有 `hms` 类型的 Catalog 支持指定 location），如：

```sql
CREATE DATABASE [IF NOT EXISTS] iceberg.iceberg_db;

CREATE DATABASE [IF NOT EXISTS] iceberg.iceberg_db
PROPERTIES ('location'='hdfs://172.21.16.47:4007/path/to/db/');
```

之后可以通过 `SHOW CREATE DATABASE` 命令查看 Database 的 Location 信息：

```sql
mysql> SHOW CREATE DATABASE iceberg_db;
+-------------+-------------------------------------------------------------------------------------------------+
| Database    | Create Database                                                                                 |
+-------------+-------------------------------------------------------------------------------------------------+
| iceberg_db  | CREATE DATABASE iceberg_db LOCATION 'hdfs://172.21.16.47:4007/usr/hive/warehouse/iceberg_db.db' |
+----------+----------------------------------------------------------------------------------------------------+
```

删除库：

```sql
DROP DATABASE [IF EXISTS] iceberg.iceberg_db;
```

:::caution
对于 Iceberg Database，必须先删除该 Database 下的所有表后，才能删除 Database，否则会报错。
:::

### 创建和删除表

* **创建**

  Doris 支持在 Iceberg 中创建分区或非分区表。

  例如：

  ```sql
  -- 创建未分区的 Iceberg 表
  CREATE TABLE unpartitioned_table (
    `col1` BOOLEAN COMMENT 'col1',
    `col2` INT COMMENT 'col2',
    `col3` BIGINT COMMENT 'col3',
    `col4` FLOAT COMMENT 'col4',
    `col5` DOUBLE COMMENT 'col5',
    `col6` DECIMAL(9,4) COMMENT 'col6',
    `col7` STRING COMMENT 'col7',
    `col8` DATE COMMENT 'col8',
    `col9` DATETIME COMMENT 'col9'
  )
  PROPERTIES (
    'write-format'='parquet'
  );

  -- 创建分区的 Iceberg 表
  -- 分区列必须在表的列定义列表中
  CREATE TABLE partition_table (
    `ts` DATETIME COMMENT 'ts',
    `col1` BOOLEAN COMMENT 'col1',
    `col2` INT COMMENT 'col2',
    `col3` BIGINT COMMENT 'col3',
    `col4` FLOAT COMMENT 'col4',
    `col5` DOUBLE COMMENT 'col5',
    `col6` DECIMAL(9,4) COMMENT 'col6',
    `col7` STRING COMMENT 'col7',
    `col8` DATE COMMENT 'col8',
    `col9` DATETIME COMMENT 'col9',
    `pt1` STRING COMMENT 'pt1',
    `pt2` STRING COMMENT 'pt2'
  )
  PARTITION BY LIST (day(ts), pt1, pt2) ()
  PROPERTIES (
    'write-format'='orc',
    'compression-codec'='zlib'
  );
  ```

  自 4.1.0 版本开始，Doris 支持创建 Iceberg 表时，指定排序列。并且在写入数据时，会根据指定的排序列进行数据排序，以获得更好的数据查询性能。

  ```sql
  CREATE TABLE ordered_table (
    `id` int NULL,
    `name` text NULL,
    `score` double NULL,
    `create_time` datetimev2(6) NULL
  )
  ORDER BY  (`id` ASC NULLS FIRST, `score` DESC NULLS LAST)
  PROPERTIES (
    "write-format" = "parquet",
    "write.parquet.compression-codec" = "zstd"
  );
  ```

  - 如不指定排序列，则写入时不做任何排序。
  - 排序的默认规则是 `ASC NULLS FIRST`。

  创建后，可以通过 `SHOW CREATE TABLE` 命令查看 Iceberg 的建表语句。关于分区表的分区函数，可以参阅后面的【分区】小节。

* **删除**

  可以通过 `DROP TABLE` 语句删除一个 Iceberg 表。默认情况下，删除表时会同时请求删除数据，包括分区数据。对于 Iceberg REST Catalog，从 4.1 系列的 4.1.6 版本和 4.2.0 版本起，可将 `iceberg.rest.drop-with-purge-enabled` 设置为 `false`，仅移除表而保留数据和元数据文件。详见 [Iceberg REST Catalog 参数说明](../metastores/iceberg-rest.md)。

  例如：

  ```sql
  DROP TABLE [IF EXISTS] iceberg_tbl;
  ```

* **列类型映射**

    参阅 [Iceberg 与 Doris 数据类型映射](iceberg-catalog/doris-type-mapping.md)和[创建二进制列](#iceberg-binary-columns)。

* **分区**

    Iceberg 中的分区类型对应 Doris 中的 List 分区。因此，在 Doris 中创建 Iceberg 分区表，需使用 List 分区的建表语句，但无需显式地枚举各个分区。在写入数据时，Doris 会根据数据的值，自动创建对应的 Iceberg 分区。

    * 支持创建单列或多列分区表。

    * 支持分区转换函数来支持 Iceberg 隐式分区以及分区演进的功能。具体 Iceberg 分区转换函数可以查看 [Iceberg partition transforms](https://iceberg.apache.org/spec/#partition-transforms)。

        * `year(ts)` 或者 `years(ts)`

        * `month(ts)` 或者 `months(ts)`

        * `day(ts)` 或者 `days(ts)` 或者 `date(ts)`

        * `hour(ts)` 或者 `hours(ts)` 或者 `date_hour(ts)`

        * `bucket(N, col)`

        * `truncate(L, col)`

* **文件格式**

    * Parquet（默认）

        注意，由 Doris 创建的 Iceberg 表，Datetime 对应的是 `timestamp_ntz` 类型。

        3.1.0 之后的版本中，Datetime 类型写入到 Parquet 文件时，物理类型使用的是 INT64 而非 INT96。

        此外，如果是其他系统创建的 Iceberg 表，虽然 `timestamp` 和 `timestamp_ntz` 类型都映射为 Doris 的 Datetime 类型。但在写入时，会根据实际类型判断是否需要处理时区。

    * ORC

* **压缩格式**

  下表适用于通过 Doris 建表和写入数据时选择的压缩格式，`plain` 表示不压缩。

  | Doris 版本 | Parquet | ORC |
  | --- | --- | --- |
  | 4.0.x、4.1.0–4.1.2 | `snappy`、`zstd`（默认）、`plain` | `snappy`、`zlib`（默认）、`zstd`、`plain` |
  | 4.1.3 及后续 4.1 版本 | `snappy`、`zstd`（默认）、`plain`、`lz4` | `snappy`、`zlib`（默认）、`zstd`、`plain`、`lz4` |
  | 4.2.0 起（含 dev 版本） | `snappy`、`zstd`（默认）、`plain`、`lz4`、`gzip` | `snappy`、`zlib`（默认）、`zstd`、`plain`、`lz4` |

  通过 Iceberg 表属性 `write.parquet.compression-codec` 或 `write.orc.compression-codec` 选择对应文件格式的压缩方式，建表时也可以在 `PROPERTIES` 中设置。Doris 还识别旧属性 `compression-codec`，其优先级高于这两个按文件格式指定的属性。

* **存储介质**

    * HDFS

    * 对象存储

### Schema 变更

自 3.1.0 版本开始，Doris 支持 Iceberg 表的 Schema 变更（Schema Change），可以通过 `ALTER TABLE` 语句来修改表的 Schema。

支持的 Schema 变更操作包括：

* **修改列名称**

    通过 `RENAME COLUMN` 子句修改列名称。自 4.1.4 版本起支持修改嵌套类型中的列名称，且 `TO` 关键字变为可选。

  ```sql
  ALTER TABLE iceberg_table RENAME COLUMN old_col_name TO new_col_name;

  -- 4.1.4 起支持：TO 可省略
  ALTER TABLE iceberg_table RENAME COLUMN old_col_name new_col_name;

  -- 4.1.4 起支持：重命名嵌套字段
  ALTER TABLE iceberg_table RENAME COLUMN s.old_field TO new_field;
  ```

* **添加一列**

    通过 `ADD COLUMN` 添加新列。自 4.1.4 版本起，支持通过点号路径（如 `s.new_field`）为嵌套类型（STRUCT）添加新列，新增的嵌套字段必须是 nullable。

    在添加新列时，可以指定 nullable 属性、默认值、注释和列位置。

  ```sql
  ALTER TABLE iceberg_table ADD COLUMN col_name col_type [NULL|NOT NULL, [DEFAULT default_value, [COMMENT 'comment', [FIRST|AFTER col_name]]]];
  ```

  示例：

  ```sql
  ALTER TABLE iceberg_table ADD COLUMN new_col STRING NOT NULL DEFAULT 'default_value' COMMENT 'This is a new col' AFTER old_col;
  ```

* **添加多列**

    可以通过 `ADD COLUMN` 添加多列，新列会被添加到表的末尾，不支持指定列位置，不支持为嵌套类型添加新列。

    每一列的语法和添加单列时一样。

  ```sql
  ALTER TABLE iceberg_table ADD COLUMN (col_name1 col_type1 [NULL|NOT NULL, [DEFAULT default_value, [COMMENT 'comment']]], col_name2 col_type2 [NULL|NOT NULL, [DEFAULT default_value, [COMMENT 'comment']]] ...);
  ```

* **删除列**

    通过 `DROP COLUMN` 删除列。自 4.1.4 版本起，支持通过点号路径删除嵌套类型中的列。

  ```sql
  ALTER TABLE iceberg_table DROP COLUMN col_name;

  -- 4.1.4 起支持：删除嵌套字段
  ALTER TABLE iceberg_table DROP COLUMN s.field_name;
  ```

* **修改列**

    通过 `MODIFY COLUMN` 语句修改列的属性，包括类型、nullable、默认值、注释和列位置。

    自 4.0.4 版本起，Doris 支持修改复杂类型（STRUCT、ARRAY、MAP），包括安全的类型推导和追加 Struct 字段。
    
    嵌套类型中支持的安全类型推导：
    - INT -> BIGINT, LARGEINT
    - TINYINT -> SMALLINT, INT, BIGINT, LARGEINT
    - SMALLINT -> INT, BIGINT, LARGEINT
    - BIGINT -> LARGEINT
    - FLOAT -> DOUBLE
    - VARCHAR(n) -> VARCHAR(m) 其中 m > n
    
    修改复杂类型的限制：
    - 所有新的嵌套字段必须为 nullable。
    - 不能将可选（optional）改为必填（required）。
    - 复杂类型的默认值仅支持 NULL。

    注意：修改列的属性时，所有没有被修改的属性也应该显式地指定为原来的值。

  ```sql
  ALTER TABLE iceberg_table MODIFY COLUMN col_name col_type [NULL|NOT NULL, [DEFAULT default_value, [COMMENT 'comment', [FIRST|AFTER col_name]]]];
  ```

  示例：

  ```sql
  CREATE TABLE iceberg_table (
      id INT,
      name STRING
  );
  -- 修改 id 列的类型为 BIGINT，设置为 NOT NULL，默认值为 0，并添加注释
  ALTER TABLE iceberg_table MODIFY COLUMN id BIGINT NOT NULL DEFAULT 0 COMMENT 'This is a modified id column' FIRST;
  ```

  修改复杂类型的示例：

  ```sql
  -- 创建包含复杂类型的 Iceberg 表
  CREATE TABLE iceberg_tbl (
      id BIGINT,
      user_info STRUCT<name:STRING, scores:ARRAY<INT>, age:INT>,
      dt STRING
  );

  -- 为 STRUCT 类型的列追加新字段 (email)
  ALTER TABLE iceberg_tbl MODIFY COLUMN user_info STRUCT<name:STRING, scores:ARRAY<INT>, age:INT, email:STRING>;

  -- 将嵌套 ARRAY 元素类型从 INT 提升为 BIGINT
  ALTER TABLE iceberg_tbl MODIFY COLUMN user_info STRUCT<name:STRING, scores:ARRAY<BIGINT>, age:INT, email:STRING>;
  ```

* **重新排序**

    通过 `ORDER BY` 重新排序列，指定新的列顺序。

  ```sql
  ALTER TABLE iceberg_table ORDER BY (col_name1, col_name2, ...);
  ```

#### 嵌套列 Schema 变更（4.1.4+）

自 4.1.4 版本起，`ADD COLUMN`、`DROP COLUMN`、`MODIFY COLUMN`、`RENAME COLUMN` 均支持使用点号路径（如 `a.b.c`）直接操作嵌套字段。该能力**仅对 Iceberg 表生效**，对其他类型的表使用会报错：`Nested column path is only supported for Iceberg tables: ...`。

常见限制与报错：

| 报错信息 | 说明 |
| --- | --- |
| `New nested field '<path>' must be nullable` | 新增的嵌套字段必须可为 NULL |
| `Rollup is not supported for Iceberg column operations` | 不支持 Rollup 子句 |
| `PROPERTIES are not supported for Iceberg column operations` | 不支持 PROPERTIES 子句 |
| `KEY is not supported for Iceberg ADD/MODIFY COLUMN` | 不支持 KEY 关键字 |
| `Generated columns are not supported for Iceberg ADD/MODIFY COLUMN` | 不支持生成列 |
| `Modifying default values is not supported for Iceberg columns` | 不支持修改已有列的默认值 |
| `ON UPDATE is not supported for Iceberg ADD COLUMN` | 不支持 ON UPDATE 子句 |
| `Modify column type from complex to primitive is not supported` | 不支持把复杂类型改成基础类型 |
| `Cannot change MAP key type from ...` / `Cannot <op> MAP key nested column` | 不支持修改 MAP 的 Key 类型或对 MAP Key 做嵌套列操作 |
| `Iceberg does not support comments on collection element or value fields` | 不支持给集合元素 / MAP Value 字段加注释 |
| `Multiple Iceberg ALTER clauses are not supported when a statement ...` | 涉及嵌套列时，一条语句只能包含一个 ALTER 子句 |

### Partition Evolution

自 4.0.2 版本开始，Doris 支持通过 `ALTER` 语句对 Iceberg 表进行 Partition Evolution。

支持的分区变换包括：

| 变换 | 语法 | 示例 |
|-----------|--------|---------|
| bucket | `bucket(N, column)` | `bucket(16, id)` |
| truncate | `truncate(N, column)` | `truncate(10, name)` |
| year | `year(column)` | `year(ts)` |
| month | `month(column)` | `month(ts)` |
| day | `day(column)` | `day(ts)` |
| hour | `hour(column)` | `hour(ts)` |
| identity | `column` | `category` |

支持的操作包括：

- **增加分区键**

    ```sql
    -- 使用可选的 AS 关键字为分区字段指定自定义名称
    ALTER TABLE table_name ADD PARTITION KEY partition_transform [AS key_name];

    -- 示例
    ALTER TABLE prod.db.sample ADD PARTITION KEY bucket(16, id);
    ALTER TABLE prod.db.sample ADD PARTITION KEY truncate(4, data);
    ALTER TABLE prod.db.sample ADD PARTITION KEY year(ts);
    -- 使用可选的 AS 关键字为分区字段指定自定义名称
    ALTER TABLE prod.db.sample ADD PARTITION KEY bucket(16, id) AS shard;
    ```

- **删除分区键**

    ```sql
    ALTER TABLE table_name DROP PARTITION KEY partition_transform|key_name;

    -- 示例
    ALTER TABLE prod.db.sample DROP PARTITION KEY catalog;
    ALTER TABLE prod.db.sample DROP PARTITION KEY bucket(16, id);
    ALTER TABLE prod.db.sample DROP PARTITION KEY truncate(4, data);
    ALTER TABLE prod.db.sample DROP PARTITION KEY year(ts);
    ALTER TABLE prod.db.sample DROP PARTITION KEY shard;
    ```

- **替换分区键**

    ```sql
    -- 使用可选的 AS 关键字为分区字段指定自定义名称
    ALTER TABLE table_name REPLACE PARTITION KEY key_name WITH partition_transform [AS key_name];

    -- 示例
    ALTER TABLE prod.db.sample REPLACE PARTITION KEY ts_day WITH day(ts);
    -- 使用可选的 AS 关键字为新分区字段指定自定义名称
    ALTER TABLE prod.db.sample REPLACE PARTITION KEY ts_day WITH day(ts) AS day_of_ts;
    ```

### 管理 Branch & Tag

> 该功能自 3.1.0 版本支持

* **创建 Branch**

  语法：

  ```sql
  ALTER TABLE [catalog.][database.]table_name
  CREATE [OR REPLACE] BRANCH [IF NOT EXISTS] <branch_name>
  [AS OF VERSION <snapshot_id>]
  [RETAIN <num> { DAYS | HOURS | MINUTES }]
  [WITH SNAPSHOT RETENTION { snapshotKeep | timeKeep }]

  snapshotKeep:
    <num> SNAPSHOTS [<num> { DAYS | HOURS | MINUTES }]

  timeKeep:
    <num> { DAYS | HOURS | MINUTES }
  ```

  示例：

  ```sql
  -- 创建分支 "b1"。
  ALTER TABLE tbl CREATE BRANCH b1;
  ALTER TABLE tb1 CREATE BRANCH IF NOT EXISTS b1;
  -- 创建或替换分支 "b1"。
  ALTER TABLE tb1 CREATE OR REPLACE BRANCH b1;
  -- 基于快照 "123456" 创建或替换分支 "b1"。
  ALTER TABLE tb1 CREATE OR REPLACE BRANCH b1 AS OF VERSION 123456;
  -- 基于快照 "123456" 创建或替换分支 "b1"，分支保留 1 天。
  ALTER TABLE tb1 CREATE OR REPLACE BRANCH b1 AS OF VERSION 123456 RETAIN 1 DAYS;
  -- 基于快照 "123456" 创建分支 "b1"，分支保留 30 天。分支中的保留最近的 3 个快照。
  ALTER TABLE tb1 CREATE BRANCH b1 AS OF VERSION 123456 RETAIN 30 DAYS WITH SNAPSHOT RETENTION 3 SNAPSHOTS;
  -- 基于快照 "123456" 创建分支 "b1"，分支保留 30 天。分支中的快照最多保留 2 天。
  ALTER TABLE tb1 CREATE BRANCH b1 AS OF VERSION 123456 RETAIN 30 DAYS WITH SNAPSHOT RETENTION 2 DAYS;
  -- 基于快照 "123456" 创建分支 "b1"，分支保留 30 天。分支中的保留最近的 3 个快照，分支中的快照最多保留 2 天。
  ALTER TABLE tb1 CREATE BRANCH b1 AS OF VERSION 123456 RETAIN 30 DAYS WITH SNAPSHOT RETENTION 3 SNAPSHOTS 2 DAYS;
  ```

* **删除 Branch**

  语法：

  ```sql
  ALTER TABLE [catalog.][database.]table_name
  DROP BRANCH [IF EXISTS] <branch_name>;
  ```

  示例：

  ```sql
  ALTER TABLE tbl DROP BRANCH b1;
  ```

* **创建 Tag**

  语法：

  ```sql
  ALTER TABLE [catalog.][database.]table_name
  CREATE [OR REPLACE] TAG [IF NOT EXISTS] <tag_name>
  [AS OF VERSION <snapshot_id>]
  [RETAIN <num> { DAYS | HOURS | MINUTES }]
  ```

  示例：

  ```sql
  -- 创建标记 "t1"。
  ALTER TABLE tbl CREATE TAG t1;
  ALTER TABLE tb1 CREATE TAG IF NOT EXISTS t1;
  -- 创建或替换标记 "t1"。
  ALTER TABLE tb1 CREATE OR REPLACE TAG t1;
  -- 基于快照 "123456" 创建或替换标记 "t1"。
  ALTER TABLE tb1 CREATE OR REPLACE TAG b1 AS OF VERSION 123456;
  -- 基于快照 "123456" 创建或替换标记 "b1"，标记保留 1 天。
  ALTER TABLE tb1 CREATE OR REPLACE TAG b1 AS OF VERSION 123456 RETAIN 1 DAYS;
  ```

* **删除 Tag**

  语法：

  ```sql
  ALTER TABLE [catalog.][database.]table_name
  DROP TAG [IF EXISTS] <tag_name>;
  ```

  示例：

  ```sql
  ALTER TABLE tbl DROP TAG t1;
  ```

## Iceberg 表操作

> 该功能自 4.0.2 版本开始支持。具体支持版本参见各个操作的说明。
>
> 该功能为实验性功能。

Doris 支持通过 `ALTER TABLE EXECUTE` 语法来执行 Iceberg 表的特定操作（Actions）。该语法提供了统一的接口来执行表优化和快照管理等各种操作。

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE <action_name> ("key1" = "value1", "key2" = "value2", ...)
[WHERE <condition>]
```

* `action_name`：要执行的操作名称。
* `("key1" = "value1", ...)`：操作相关的参数，以键值对形式提供。参数名称需要使用双引号包裹。
* `[WHERE <condition>]`：可选的 WHERE 条件，用于指定操作的分区或数据范围（仅部分操作支持）。

### cherrypick_snapshot

`cherrypick_snapshot` 操作用于将指定快照的变更合并到当前表状态，创建一个新的快照而不修改或删除原始快照。

> 支持版本：4.0.2+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE cherrypick_snapshot ("snapshot_id" = "<snapshot_id>")
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `snapshot_id` | Long | 是 | 要合并的快照 ID |

**返回值：**

执行 `cherrypick_snapshot` 操作会返回一个结果集，包含以下 2 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `source_snapshot_id` | BIGINT | 被合并的快照 ID |
| `current_snapshot_id` | BIGINT | 合并操作后新创建并设置为当前快照的快照 ID |

**示例：**

```sql
-- 将快照 123456789 的变更合并到当前表状态
ALTER TABLE iceberg_db.iceberg_table
EXECUTE cherrypick_snapshot ("snapshot_id" = "123456789");
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. 如果指定的快照不存在，操作会失败。
3. 合并操作会创建一个新的快照，不会删除原始快照。

### expire_snapshots

`expire_snapshots` 操作用于删除 Iceberg 表的旧快照，以释放存储空间并提高元数据性能。该操作遵循 Apache Iceberg Spark 过程规范。

> 支持版本：4.1.0+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE expire_snapshots ("key1" = "value1", "key2" = "value2", ...)
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `older_than` | String | 否 | 快照过期的时间阈值，早于该时间的快照将被删除。支持 ISO 日期时间格式（如 `2024-01-01T00:00:00`）或毫秒时间戳格式 |
| `retain_last` | Integer | 否 | 保留的祖先快照数量。当单独指定时，自动将 `older_than` 设置为当前时间 |
| `snapshot_ids` | String | 否 | 要过期的特定快照 ID 列表，以逗号分隔 |
| `max_concurrent_deletes` | Integer | 否 | 执行删除操作的线程池大小 |
| `clean_expired_metadata` | Boolean | 否 | 设置为 `true` 时，清理未使用的分区规格和 Schema |

**返回值：**

执行 `expire_snapshots` 操作会返回一个结果集，包含以下 6 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `deleted_data_files_count` | BIGINT | 已删除的数据文件数量 |
| `deleted_position_delete_files_count` | BIGINT | 已删除的 Position Delete 文件数量 |
| `deleted_equality_delete_files_count` | BIGINT | 已删除的 Equality Delete 文件数量 |
| `deleted_manifest_files_count` | BIGINT | 已删除的 Manifest 文件数量 |
| `deleted_manifest_lists_count` | BIGINT | 已删除的 Manifest List 文件数量 |
| `deleted_statistics_files_count` | BIGINT | 已删除的统计文件数量 |

**示例：**

```sql
-- 过期快照，只保留最近的 2 个
ALTER TABLE iceberg_db.iceberg_table
EXECUTE expire_snapshots ("retain_last" = "2");

-- 过期指定时间之前的快照
ALTER TABLE iceberg_db.iceberg_table
EXECUTE expire_snapshots ("older_than" = "2024-01-01T00:00:00");

-- 过期指定 ID 的快照
ALTER TABLE iceberg_db.iceberg_table
EXECUTE expire_snapshots ("snapshot_ids" = "123456789,987654321");

-- 组合参数：过期 2024-06-01 之前的快照，但至少保留最近的 5 个
ALTER TABLE iceberg_db.iceberg_table
EXECUTE expire_snapshots ("older_than" = "2024-06-01T00:00:00", "retain_last" = "5");
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. 如果同时指定 `older_than` 和 `retain_last`，则两个条件都会生效：只有早于 `older_than` 且不在最近 `retain_last` 个快照中的快照才会被删除。
3. `snapshot_ids` 可以单独使用，用于删除特定的快照。
4. 该操作会永久删除快照及其关联的数据文件，请谨慎使用。
5. 建议在执行前先查询 `$snapshots` 系统表了解表的快照信息。

### fast_forward

`fast_forward` 操作用于将一个分支的当前快照快速推进到另一个分支的最新快照。

> 支持版本：4.0.2+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE fast_forward ("branch" = "<branch_name>", "to" = "<target_branch>")
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `branch` | String | 是 | 要推进的分支名称 |
| `to` | String | 是 | 目标分支名称，会将 `branch` 推进到该分支的最新快照 |

**返回值：**

执行 `fast_forward` 操作会返回一个结果集，包含以下 3 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `branch_updated` | STRING | 被推进的分支名称 |
| `previous_ref` | BIGINT | 推进操作前分支指向的快照 ID（可为 NULL） |
| `updated_ref` | BIGINT | 推进操作后分支指向的快照 ID |

**示例：**

```sql
-- 将 feature 分支推进到 main 分支的最新快照
ALTER TABLE iceberg_db.iceberg_table
EXECUTE fast_forward ("branch" = "feature", "to" = "main");
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. 如果指定的分支不存在，操作会失败。
3. 只能推进分支，不能推进标签（Tag）。

### publish_changes

`publish_changes` 操作是“写入 - 审核 - 发布” (Write-Audit-Publish) 模式中的“发布”步骤。该过程会查找带有特定 `wap.id` 属性的快照，并将其添加到当前表状态中。这样，用户就可以在验证后原子性地使“暂存”数据可见。

> 支持版本：4.1.0+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE publish_changes ("wap_id" = "<wap-id>")
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `wap_id` | String | 是 | 要进行发布的快照的 `wap.id` |

**返回值：**

执行 `publish_changes` 操作会返回一个结果集，包含以下 2 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `previous_snapshot_id` | BIGINT | 发布之前的快照 ID |
| `current_snapshot_id` | BIGINT | 发布之后的新的快照 ID |

**示例：**

```sql
ALTER TABLE iceberg_db.iceberg_table
EXECUTE publish_changes ("wap_id" = "branch-123")
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. 如果指定的 `wap.id` 不存在，操作会失败。

### rewrite_data_files

`rewrite_data_files` 操作用于对 Iceberg 表进行数据文件重写，实现小文件合并（Compaction）功能，以优化查询性能和存储效率。该操作是一个同步操作。

> 支持版本：4.0.2+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE rewrite_data_files ("key1" = "value1", "key2" = "value2", ...) [WHERE <condition>]
```

**参数说明：**

| 参数名称 | 类型 | 默认值 | 描述 |
| -------- | ---- | ------ | ---- |
| `target-file-size-bytes` | Long | 536870912 (512MB) | 目标文件大小（字节）。输出文件的目标大小 |
| `min-file-size-bytes` | Long | target-file-size-bytes * 0.75 | 最小文件大小（字节）。小于此大小的文件会被重写。如果未指定，默认为目标文件大小的 75% |
| `max-file-size-bytes` | Long | target-file-size-bytes * 1.8 | 最大文件大小（字节）。大于此大小的文件会被拆分。如果未指定，默认为目标文件大小的 180% |
| `min-input-files` | Integer | 5 | 触发重写的最小输入文件数。只有当需要重写的文件数达到此阈值时才会执行重写 |
| `rewrite-all` | Boolean | false | 是否重写所有文件，无论文件大小 |
| `max-file-group-size-bytes` | Long | 107374182400 (100GB) | 单个文件组的最大大小（字节），用于限制单个重写任务处理的数据量 |
| `delete-file-threshold` | Integer | Integer.MAX_VALUE | 触发重写所需的最小删除文件数 |
| `delete-ratio-threshold` | Double | 0.3 | 触发重写所需的最小删除记录比例（删除记录数 / 总记录数），范围：0.0 - 1.0 |
| `output-spec-id` | Long | 2 | 输出文件的分区规范 ID |

**返回值：**

执行 `rewrite_data_files` 操作会返回一个结果集，包含以下 4 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `rewritten_data_files_count` | INT | 被重写的数据文件数量 |
| `added_data_files_count` | INT | 新增的数据文件数量 |
| `rewritten_bytes_count` | INT | 重写的数据字节数 |
| `removed_delete_files_count` | BIGINT | 被移除的删除文件数量 |

**示例：**

```sql
-- 使用默认参数进行数据文件重写
ALTER TABLE iceberg_db.iceberg_table EXECUTE rewrite_data_files();

-- 指定目标文件大小和最小输入文件数
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rewrite_data_files (
  "target-file-size-bytes" = "134217728",
  "min-input-files" = "10"
);

-- 使用 WHERE 条件重写特定分区的数据
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rewrite_data_files (
  "target-file-size-bytes" = "268435456"
)
WHERE date_col = '2024-01-01';

-- 重写所有文件
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rewrite_data_files (
  "rewrite-all" = "true",
  "target-file-size-bytes" = "536870912"
);
```

**注意事项：**

1. `rewrite_data_files` 操作会读取数据文件并重新写入，会产生额外的 I/O 和计算开销，请合理分配集群资源。
2. 执行前可以通过[查看数据文件分布](#查看数据文件分布)章节中的 SQL 来评估是否需要执行重写操作。
3. WHERE 条件可用于限制重写的分区或数据范围，这个条件会过滤掉那些不包含符合 WHERE 条件的数据的文件，从而减少重写的文件数量和数据量。
4. 执行前可以通过[重写文件选择逻辑](#rewrite_data_files-文件选择策略)章节中的 SQL 来计算哪些文件会被重写。

### rewrite_manifests

`rewrite_manifests` 操作允许用户通过重写清单文件（Manifest File）来优化 Iceberg 表元数据，从而提高查询性能并减少元数据开销。

这解决了大型 Iceberg 表中清单文件优化的问题，因为大量小型清单文件可能会影响查询计划性能。

> 支持版本：4.1.0+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE rewrite_manifests();
```

**参数说明：**

无参数

**返回值：**

执行 `rewrite_manifests` 操作会返回一个结果集，包含以下 2 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `rewritten_manifests_count` | BIGINT | 被重写的文件数量 |
| `total_data_manifests_count` | BIGINT | 被重写的数据清单文件数量 |

**示例：**

```sql
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rewrite_manifests();
```

### rollback_to_snapshot

`rollback_to_snapshot` 操作用于将 Iceberg 表回滚到指定的快照。

> 支持版本：4.0.2+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE rollback_to_snapshot ("snapshot_id" = "<snapshot_id>")
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `snapshot_id` | Long | 是 | 要回滚到的快照 ID |

**返回值：**

执行 `rollback_to_snapshot` 操作会返回一个结果集，包含以下 2 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `previous_snapshot_id` | BIGINT | 回滚操作前当前快照的 ID |
| `current_snapshot_id` | BIGINT | 回滚操作后设置为当前快照的快照 ID |

**示例：**

```sql
-- 回滚到快照 987654321
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rollback_to_snapshot ("snapshot_id" = "987654321");
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. 如果指定的快照不存在，操作会失败。
3. 如果当前快照已经是目标快照，操作会直接返回，不会创建新快照。

### rollback_to_timestamp

`rollback_to_timestamp` 操作用于将 Iceberg 表回滚到指定时间点的快照。

> 支持版本：4.0.2+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE rollback_to_timestamp ("timestamp" = "<timestamp>")
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `timestamp` | String | 是 | 要回滚到的时间点。支持两种格式：<br />1. ISO 日期时间格式：`yyyy-MM-dd HH:mm:ss.SSS`（如 `2024-01-01 10:30:00.000`）<br/>2. 毫秒时间戳（如 `1704067200000`） |

**返回值：**

执行 `rollback_to_timestamp` 操作会返回一个结果集，包含以下 2 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `previous_snapshot_id` | BIGINT | 回滚操作前当前快照的 ID |
| `current_snapshot_id` | BIGINT | 指定时间点时的快照 ID，现在设置为当前快照 |

**示例：**

```sql
-- 回滚到指定时间点（ISO 格式）
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rollback_to_timestamp ("timestamp" = "2024-01-01 10:30:00.000");

-- 回滚到指定时间点（时间戳格式）
ALTER TABLE iceberg_db.iceberg_table
EXECUTE rollback_to_timestamp ("timestamp" = "1704067200000");
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. `timestamp` 参数支持 ISO 日期时间格式（`yyyy-MM-dd HH:mm:ss.SSS`）或毫秒时间戳格式。
3. 如果指定的时间点没有对应的快照，操作会失败。

### set_current_snapshot

`set_current_snapshot` 操作用于将 Iceberg 表的当前快照设置为指定的快照 ID 或引用（分支或标签）。

> 支持版本：4.0.2+

**语法：**

```sql
ALTER TABLE [catalog.][database.]table_name
EXECUTE set_current_snapshot ("snapshot_id" = "<snapshot_id>" | "ref" = "<ref_name>")
```

**参数说明：**

| 参数名称 | 类型 | 必填 | 描述 |
| -------- | ---- | ---- | ---- |
| `snapshot_id` | Long | 二选一 | 要设置为当前快照的快照 ID |
| `ref` | String | 二选一 | 要设置为当前快照的引用名称（分支或标签） |

**返回值：**

执行 `set_current_snapshot` 操作会返回一个结果集，包含以下 2 列：

| 列名 | 类型 | 描述 |
| ---- | ---- | ---- |
| `previous_snapshot_id` | BIGINT | 设置操作前当前快照的 ID |
| `current_snapshot_id` | BIGINT | 设置操作后当前快照的 ID（来自 `snapshot_id` 参数或从 `ref` 参数解析得到） |

**示例：**

```sql
-- 通过快照 ID 设置当前快照
ALTER TABLE iceberg_db.iceberg_table
EXECUTE set_current_snapshot ("snapshot_id" = "123456789");

-- 通过分支名称设置当前快照
ALTER TABLE iceberg_db.iceberg_table
EXECUTE set_current_snapshot ("ref" = "feature_branch");

-- 通过标签名称设置当前快照
ALTER TABLE iceberg_db.iceberg_table
EXECUTE set_current_snapshot ("ref" = "v1.0");
```

**注意事项：**

1. 该操作不支持 WHERE 条件。
2. `snapshot_id` 和 `ref` 参数互斥，只能指定其中一个。
3. 如果指定的快照 ID 或引用不存在，操作会失败。
4. 如果当前快照已经是目标快照，操作会直接返回，不会创建新快照。

## Iceberg 表优化

### 查看数据文件分布

通过以下 SQL 可以分析 Iceberg 表的数据分布和 delete 文件数量等，从而判断是否需要进行优化，如 `rewrite_data_files`。

- 显示数据文件大小分布。可以判断是否有过多的小文件。

  ```sql
  SELECT
    CASE
      WHEN file_size_in_bytes BETWEEN 0 AND 8 * 1024 * 1024 THEN '0-8M'
      WHEN file_size_in_bytes BETWEEN 8 * 1024 * 1024 + 1 AND 32 * 1024 * 1024 THEN '8-32M'
      WHEN file_size_in_bytes BETWEEN 32 * 1024 * 1024 + 1 AND 128 * 1024 * 1024 THEN '32-128M'
      WHEN file_size_in_bytes BETWEEN 128 * 1024 * 1024 + 1 AND 512 * 1024 * 1024 THEN '128-512M'
      WHEN file_size_in_bytes > 512 * 1024 * 1024 THEN '> 512M'
      ELSE 'Unknown'
    END AS SizeRange,
    COUNT(*) AS FileNum
  FROM store_sales$data_files
  GROUP BY
    SizeRange;

  +-----------+---------+
  | SizeRange | FileNum |
  +-----------+---------+
  | 0-8M      |       8 |
  | 8-32M     |       6 |
  +-----------+---------+
  ```

- 显示数据文件、Delete 文件的数量

  ```sql
  SELECT
    CASE
      WHEN content = 0 THEN 'DataFile'
      WHEN content = 1 THEN 'PositionDeleteFile'
      WHEN content = 2 THEN 'EqualityDeleteFile'
      ELSE 'Unknown'
    END AS ContentType,
    COUNT(*) AS FileNum,
    SUM(file_size_in_bytes) AS SizeInBytes,
    SUM(record_count) AS Records
  FROM
    iceberg_table$files
  GROUP BY
    ContentType;

  +--------------------+---------+-------------+---------+
  | ContentType        | FileNum | SizeInBytes | Records |
  +--------------------+---------+-------------+---------+
  | EqualityDeleteFile |    2787 |     1432518 |   27870 |
  | DataFile           |    2787 |     4062416 |   38760 |
  | PositionDeleteFile |      11 |       36608 |   10890 |
  +--------------------+---------+-------------+---------+
  ```

### Dangling Delete

某些情况下，在执行完 `rewrite_data_files` 方法后，某些 Position Delete 的引用可能没有从 Snapshot 元数据中删除（Dangling Delete）。此时如果直接使用元数据中的行数信息，结果可能是[错误](https://iceberg.apache.org/docs/nightly/spark-procedures/#rewrite_position_delete_files)的。

因此，在默认情况下，对于 `COUNT(*)` 查询，如果发现存在 Position Delete 文件，则不启用 COUNT 下推优化，而是直接读取文件获取真实的 `COUNT(*)` 结果。但这种方式耗时较长。

如果用户能确保没有 Dangling Delete 问题，则可以通过 Doris 会话变量 `ignore_iceberg_dangling_delete` 来跳过这个检查。该变量默认为 `false`。当设置为 `true` 时，则会直接通过元数据中的行数信息，返回 `COUNT(*)` 的结果，提升查询效率。

该功能自 3.1.4 和 4.0.3 版本支持。

## 附录

### `rewrite_data_files` 文件选择策略

你可以查看此章节来了解被重写文件的选择逻辑。也可以使用以下 SQL 查询来基于系统表信息分析哪些文件会被重写。这有助于你在执行实际重写操作之前进行调试和理解重写行为。

重写操作采用两阶段过滤和分组策略：

1. 阶段 1：文件级别过滤

    首先基于文件级别条件过滤文件。只有满足以下至少一个条件的文件才会被考虑重写：

    1. **文件大小超出范围**：文件小于 `min-file-size-bytes` 或大于 `max-file-size-bytes`
    2. **删除文件过多**：关联的删除文件数量 >= `delete-file-threshold`
    3. **删除比例过高**：删除记录比例 >= `delete-ratio-threshold`

    **关于删除文件条件的说明：** 与删除文件相关的条件（`delete-file-threshold` 和 `delete-ratio-threshold`）会影响文件重写选择，但无法通过系统表 SQL 查询准确计算。这是因为当前系统表信息不足以准确判断哪些数据文件受到删除文件的影响。删除文件可能只影响特定的数据文件（特别是 Position Delete 文件），删除文件与数据文件的关联需要更详细的元数据，这些信息在当前系统表中不可用。实际的重写操作将基于系统表中未暴露的更详细元数据来评估这些条件。

2. 阶段 2：BinPack 分组和组级别过滤

    文件级别过滤后，文件按分区分组，然后在每个分区内使用 **BinPack 算法**基于文件大小和 `max-file-group-size-bytes` 对文件进行分组。BinPack 算法会智能地将文件打包成组以优化重写操作。

    分组后，文件组会根据组级别条件进行过滤。文件组满足以下至少一个条件时会被重写：

    1. **足够的输入文件**：组内文件数 > 1 且文件数 >= `min-input-files`
    2. **足够的内容**：组内文件数 > 1 且总大小 > `target-file-size-bytes`
    3. **内容过多**：组总大小 > `max-file-group-size-bytes`
    4. **包含有删除文件问题的文件**：组内至少有一个文件有太多删除文件或删除比例过高。

    **关于 BinPack 分组的说明：** 用于在每个分区内对文件进行分组的 BinPack 算法是一个复杂的优化算法，无法通过系统表 SQL 查询准确模拟。该算法会考虑文件大小和 `max-file-group-size-bytes` 来智能地将文件打包成组，这可能导致与简单的按分区分组不同的分组结果。因此，下面提供的 SQL 查询只能识别满足文件级别条件的文件，但无法准确计算最终会被重写的文件组。

下面给出一些查询策略示例：

- 查询 1：识别满足文件级别条件的文件

    该查询识别满足文件级别条件（文件大小）并将被考虑重写的文件：

    ```sql
    -- 设置参数（根据实际的重写参数调整）
    SET @min_file_size_bytes = 16 * 1024 * 1024;   -- 16 MB（默认：target-file-size-bytes * 0.75）
    SET @max_file_size_bytes = 768 * 1024 * 1024;  -- 768 MB（默认：target-file-size-bytes * 1.8）

    SELECT
        file_path,
        `partition`,
        file_size_in_bytes / 1024.0 / 1024.0 AS file_size_mb,
        record_count,
        CASE
            WHEN file_size_in_bytes < @min_file_size_bytes THEN 'Too small'
            WHEN file_size_in_bytes > @max_file_size_bytes THEN 'Too large'
        END AS size_issue
    FROM iceberg_table$data_files
    WHERE file_size_in_bytes < @min_file_size_bytes
    OR file_size_in_bytes > @max_file_size_bytes
    ORDER BY `partition`, file_size_in_bytes DESC;
    ```

    **示例输出：**

    ```
    +----------------------------------------------------------------------------------------+---------------------------+-------------+--------------+------------+
    | file_path                                                                             | partition                 | file_size_mb | record_count | size_issue |
    +----------------------------------------------------------------------------------------+---------------------------+-------------+--------------+------------+
    | s3a://bucket/path/to/table/data/date_col=2024-01-01/00000-0-00000-00000-0.parquet   | {"date_col":"2024-01-01"} |     0.00215  |            5 | Too small  |
    | s3a://bucket/path/to/table/data/date_col=2024-01-01/00001-0-00001-00001-0.parquet     | {"date_col":"2024-01-01"} |     0.00198  |            5 | Too small  |
    | s3a://bucket/path/to/table/data/date_col=2024-01-02/00002-0-00002-00002-0.parquet     | {"date_col":"2024-01-02"} |     0.00231  |            5 | Too small  |
    | s3a://bucket/path/to/table/data/date_col=2024-01-02/00003-0-00003-00003-0.parquet     | {"date_col":"2024-01-02"} |   850.23456  |      1250000 | Too large  |
    | s3a://bucket/path/to/table/data/date_col=2024-01-03/00004-0-00004-00004-0.parquet     | {"date_col":"2024-01-03"} |     0.00245  |            5 | Too small  |
    +----------------------------------------------------------------------------------------+---------------------------+-------------+--------------+------------+
    5 rows in set
    ```

    **注意：** 此查询只能识别满足文件级别条件（文件大小）的文件。实际会被重写的文件组取决于 BinPack 分组算法，该算法无法通过 SQL 查询准确模拟。此查询识别的文件可能会被 BinPack 算法以不同方式分组，并且某些组可能会根据组级别条件被过滤掉。

- 查询 2：总体统计摘要

    该查询提供关于满足文件级别条件文件的总体统计信息：

    ```sql
    -- 设置参数（根据你的重写参数调整）
    SET @min_file_size_bytes = 16 * 1024 * 1024;
    SET @max_file_size_bytes = 768 * 1024 * 1024;

    WITH file_analysis AS (
        SELECT
            `partition`,
            file_path,
            file_size_in_bytes,
            record_count,
            (file_size_in_bytes < @min_file_size_bytes OR file_size_in_bytes > @max_file_size_bytes) AS meets_file_level_conditions
        FROM iceberg_table$data_files
    )
    SELECT
        'Total files' AS metric,
        COUNT(*) AS value
    FROM file_analysis
    UNION ALL
    SELECT
        'Files meeting file-level conditions',
        SUM(CASE WHEN meets_file_level_conditions THEN 1 ELSE 0 END)
    FROM file_analysis
    UNION ALL
    SELECT
        'Total size (GB)',
        ROUND(SUM(file_size_in_bytes) / 1024.0 / 1024.0 / 1024.0, 2)
    FROM file_analysis
    UNION ALL
    SELECT
        'Size meeting file-level conditions (GB)',
        ROUND(SUM(CASE WHEN meets_file_level_conditions THEN file_size_in_bytes ELSE 0 END) / 1024.0 / 1024.0 / 1024.0, 2)
    FROM file_analysis
    UNION ALL
    SELECT
        'Percentage meeting file-level conditions (%)',
        ROUND(SUM(CASE WHEN meets_file_level_conditions THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 2)
    FROM file_analysis;
    ```

    **示例输出：**

    ```
    +----------------------------------------------+--------+
    | metric                                       | value  |
    +----------------------------------------------+--------+
    | Total files                                  |  15.00 |
    | Total size (GB)                              |   2.45 |
    | Files meeting file-level conditions          |  12.00 |
    | Size meeting file-level conditions (GB)      |   1.85 |
    | Percentage meeting file-level conditions (%) |  80.00 |
    +----------------------------------------------+--------+
    5 rows in set
    ```

    **注意事项：**

    - 替换示例中的 `iceberg_table` 为实际的表名。
    - 根据实际的重写参数调整参数值（`@min_file_size_bytes`、`@max_file_size_bytes`）。
    - 上面显示的默认值对应于默认重写参数（min-file-size-bytes = target-file-size-bytes * 0.75，max-file-size-bytes = target-file-size-bytes * 1.8）。

- 查看快照和分支对应情况

    ```sql
    SELECT
    refs_data.snapshot_id,
    snapshots.committed_at,
    snapshots.operation,
    ARRAY_SORT(refs_data.refs)
    FROM (
    SELECT
        snapshot_id,
        ARRAY_AGG(CONCAT(type, ':', name)) AS refs
    FROM
        iceberg_table$refs
    GROUP BY
        snapshot_id
    ) AS refs_data
    JOIN (
    SELECT
        snapshot_id,
        committed_at,
        operation
    FROM
        iceberg_table$snapshots
    ) AS snapshots
    ON refs_data.snapshot_id = snapshots.snapshot_id
    ORDER BY
    snapshots.committed_at;

    +---------------------+----------------------------+-----------+-------------------------------------+
    | snapshot_id         | committed_at               | operation | ARRAY_SORT(refs_data.refs)          |
    +---------------------+----------------------------+-----------+-------------------------------------+
    | 8272911997874079853 | 2025-07-10 15:27:07.177000 | append    | ["BRANCH:b1", "TAG:t1"]             |
    | 1325777059626757917 | 2025-07-10 15:27:07.530000 | append    | ["BRANCH:b2", "TAG:t2"]             |
    |   76492482642020578 | 2025-07-10 15:27:07.865000 | append    | ["BRANCH:b3", "TAG:t3"]             |
    | 1788715857849070138 | 2025-07-12 04:15:19.626000 | append    | ["BRANCH:main", "TAG:t4", "TAG:t5"] |
    +---------------------+----------------------------+-----------+-------------------------------------+
    ```
