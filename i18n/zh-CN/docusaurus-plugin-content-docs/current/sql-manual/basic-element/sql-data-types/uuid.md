---
{
    "title": "UUID 数据类型",
    "sidebar_label": "UUID",
    "language": "zh-CN",
    "description": "原生 128 位 UUID 类型：输入格式、生成、类型转换、表设计与文件兼容性。"
}
---

## 描述

自 4.2.0 版本起支持。`UUID` 使用 16 字节存储 128 位通用唯一标识符，适用于需要紧凑存储、等值过滤、关联或排序的标识符。文本输出始终采用小写标准格式：`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`。

## 语法和输入格式

```sql
UUID
```

| 属性 | 行为 |
| --- | --- |
| 存储 | 固定 16 字节；标准文本长度为 36 字符 |
| 标准格式输入 | 32 位十六进制数字，连字符位于 `8-4-4-4-12` 分组位置 |
| 紧凑格式输入 | 不带连字符的 32 位十六进制数字 |
| 大小写 | 接受大小写十六进制字母，输出统一为小写 |
| 取值范围 | `00000000-0000-0000-0000-000000000000` 至 `ffffffff-ffff-ffff-ffff-ffffffffffff` |
| 校验 | 检查文本格式，不要求特定的 UUID 版本或变体 |
| NULL | 可空列支持 NULL；全零 UUID 是有效值，与 `NULL` 不同 |
| 排序 | 按标准字节顺序进行无符号 128 位比较，等价于规范化后标准文本的字典序 |

## 基本用法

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

每个被省略的 `generated_id` 都会获得一个生成值，其具体文本随执行而变化。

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

## 函数和类型转换

| 函数 | 结果及用途 |
| --- | --- |
| [UUID_V4](../../sql-functions/scalar-functions/uuid-functions/uuid-v4.md) | 原生随机 UUID v4；别名为 `GENERATE_UUID_V4()` 和 `GENERATEUUIDV4()` |
| [UUID_V7](../../sql-functions/scalar-functions/uuid-functions/uuid-v7.md) | 包含毫秒时间戳的原生 UUID v7；别名为 `GENERATE_UUID_V7()` 和 `GENERATEUUIDV7()` |
| [UUID_VERSION](../../sql-functions/scalar-functions/uuid-functions/uuid-version.md) | 返回 `TINYINT` 类型的版本字段（0–15），不验证变体 |
| [TO_UUID_OR_NULL](../../sql-functions/scalar-functions/uuid-functions/to-uuid-or-null.md) | 解析文本；无效文本及 `NULL` 均返回 `NULL` |
| [TO_UUID_OR_ZERO](../../sql-functions/scalar-functions/uuid-functions/to-uuid-or-zero.md) | 解析文本；无效文本返回全零 UUID，`NULL` 仍返回 `NULL` |
| [TO_UUID_OR_DEFAULT](../../sql-functions/scalar-functions/uuid-functions/to-uuid-or-default.md) | 解析文本；无效文本或 `NULL` 使用指定的默认 UUID，未指定时使用全零 UUID |
| [UUID_V7_TO_DATETIME](../../sql-functions/scalar-functions/uuid-functions/uuid-v7-to-datetime.md) | 提取时间戳，返回所选时区的 `DATETIME(3)` |
| [DATETIME_TO_UUID_V7](../../sql-functions/scalar-functions/uuid-functions/datetime-to-uuid-v7.md) | 根据按会话时区解释的日期时间生成 UUID v7 |
| [UUID](../../sql-functions/scalar-functions/string-functions/uuid.md) | 现有函数，返回 `VARCHAR`，而非原生 UUID 类型 |

使用 `CAST(text AS UUID)` 解析文本，使用 `CAST(uuid AS STRING)` 获取标准文本。`enable_strict_cast = true` 时，无效文本报错；关闭时，无效文本返回 `NULL`。`TRY_CAST(text AS UUID)` 在两种模式下均对无效文本返回 `NULL`。UUID 与整数、浮点数、日期时间或 IP 类型之间不支持直接 CAST。隐式转换、VARIANT 和迁移规则详见 [UUID 类型转换](conversion/uuid-conversion.md)。

现有 [IS_UUID()](../../sql-functions/scalar-functions/string-functions/is-uuid.md) 接受一些原生解析器拒绝的文本，例如带花括号的标准 UUID。校验 UUID 列的输入时，请使用 `TO_UUID_OR_NULL()` 或 `TRY_CAST`。

## 表设计和限制

- UUID 列可作为 Duplicate、Unique 和 Aggregate 表的 Key 列以及 Hash 分桶列。Unique Key Merge-on-Write 表也可将 UUID 用作 Cluster Key。
- UUID 列不能作为 RANGE 或 LIST 分区列，包括多列分区和 `AUTO PARTITION BY LIST`，也不支持基于 UUID 列进行动态分区。
- UUID 值支持比较、`IN`、排序、分组、关联、`MIN`、`MAX` 和 `COUNT(DISTINCT ...)`。UUID 不是数值类型，不支持算术运算以及 `SUM`、`AVG` 等数值聚合。
- Aggregate 表的 UUID Value 列支持 `MIN`、`MAX`、`REPLACE` 和 `REPLACE_IF_NOT_NULL`。
- UUID 可用作 ARRAY 元素、MAP 的键或值以及 STRUCT 字段；外层复杂类型的原有限制仍然适用。
- UUID 支持前缀索引、ZoneMap、BloomFilter 和倒排索引。倒排索引使用不带文本分词器的等值或范围检索。UUID 不支持 NGRAM_BF 或向量索引。
- UUID 不能作为 `AUTO_INCREMENT` 列或 Sequence 列。
- 建表时，UUID 列支持字面量默认值以及 `UUID_V4()` / `UUID_V7()` 动态默认值（包括别名）。
- `ALTER TABLE ADD COLUMN` 支持 UUID 字面量默认值，但拒绝 UUID 生成函数默认值，因为无法为已有行回填独立且持久的生成值。Schema Change 不支持将其他类型的列直接修改为 UUID，也不支持将 UUID 修改为其他类型。应新建列或表，在写入时转换。

## 导入、导出和客户端

CSV 输入使用 UUID 文本字段；JSON 输入使用 JSON 字符串或 `null`。标准格式和紧凑格式均可接受。需要显式选择默认值时，可将源字段按文本读取，在列映射中使用 `TO_UUID_OR_*` 函数。

结构化接口传输的是 16 字节的值，而不是文本形式：Arrow IPC 与 Arrow Flight SQL 使用标准的 `arrow.uuid` 扩展，底层为 `fixed_size_binary(16)`；Parquet 和 ORC 导出则写入二进制值并附带类型元数据。`STRING` 列不受影响：恰好包含 UUID 文本的字符串列仍按文本传输和导出。

| 接口或格式 | UUID 表示方式 |
| --- | --- |
| MySQL 协议 | 标准文本；即使 Doris 列为 UUID，客户端也可能将结果类型显示为字符串 |
| Arrow Flight SQL | 原生 UUID，即基于 16 字节大端序 `fixed_size_binary(16)` 的标准 `arrow.uuid` 扩展，ARRAY、MAP 或 STRUCT 中嵌套的 UUID 元素同样如此。使用 Arrow Flight SQL JDBC 驱动时，列类型为 `Types.OTHER`，`getObject()` 返回 `java.util.UUID`，`getString()` 返回标准文本，`getBytes()` 返回 16 字节 |
| CSV、JSON 和 Hive Text 输出 | 标准文本；JSON 将 UUID 表示为字符串 |
| `OUTFILE` / `EXPORT` 导出 Parquet | 写入带 Parquet UUID 逻辑标记的 `FIXED_LEN_BYTE_ARRAY(16)`，使用标准大端字节序，嵌套的 UUID 元素同样如此。dev 版本的 TVF Schema 推导也会还原原生 UUID |
| `OUTFILE` / `EXPORT` 导出 ORC | 写入 `BINARY`，并附带 Doris 专有的 `doris.logical_type=uuid` 属性，嵌套的 UUID 元素同样如此。ORC 没有标准 UUID 类型，其他工具会将其视为普通二进制 |
| 原生 Parquet UUID 输入 | 支持标准大端字节序、带 UUID 逻辑标记的 `FIXED_LEN_BYTE_ARRAY(16)`，包括嵌套元素。dev 版本推导为原生 `UUID`，不受 `enable_mapping_varbinary` 影响；4.1.5 的 TVF 仍按该选项映射为 STRING / VARBINARY |
| ORC 输入 | 带 `doris.logical_type=uuid` 属性的 `BINARY` 列会还原为原生 UUID，嵌套元素同样如此，新旧两套 ORC Reader 均支持；此时 TVF 报告的列为 `uuid`、`array<uuid>`、`struct<k:uuid>`。dev 版本中，不带该属性的 `BINARY` 映射为 `VARBINARY`，`STRING` 仍映射为 `STRING` |
| Iceberg | dev 版本的 Iceberg UUID 直接映射到 Doris 原生 UUID，不受 `enable.mapping.varbinary` 影响。4.1.5 映射为 `VARBINARY(16)`。写入 Iceberg UUID 字段时，Parquet 保留 UUID 逻辑标记 |
| ClickHouse JDBC Catalog | 将 ClickHouse UUID 映射为 Doris 原生 UUID；此前文档中的发布版本映射为 STRING |
| [Hudi Catalog](../../../lakehouse/catalogs/hudi-catalog.md) | dev 版本将 Avro STRING 或 16 字节 FIXED 上的逻辑 UUID 映射为 UUID，包括受支持的嵌套值和 NULL；原生 Base File 读取及 JNI 合并/日志读取均保留 UUID 语义 |
| [ADBC Catalog](../../../lakehouse/catalogs/adbc-catalog.md) | `fixed_size_binary(16)` 上的标准 `arrow.uuid` 映射为 UUID，包括受支持的 ARRAY/MAP/STRUCT 子字段和 List View；无注解二进制保持原映射 |
| [Lance Catalog 和文件 TVF](../../../lakehouse/catalogs/lance-catalog/doris-type-mapping.md) | 标准 `arrow.uuid` 映射为 UUID，无注解 fixed16 仍为 VARBINARY。Catalog 创建 UUID 列时保留注解；不支持 ADD UUID 或将 UUID 列 MODIFY 为其他类型 |
| [MySQL 协议 JDBC Catalog](../../../lakehouse/catalogs/jdbc-mysql-catalog.md#uuid-sources) | MariaDB 原生 UUID 和远端 Doris UUID 映射为 UUID；递归支持远端 Doris UUID ARRAY 读取。标量写入绑定标准文本和 SQL NULL；未增加通用 JDBC ARRAY 写入 |
| [PostgreSQL JDBC Catalog](../../../lakehouse/catalogs/jdbc-pg-catalog.md) | dev 版本将原生 `uuid` 及其数组元素映射为 UUID |
| [SQL Server JDBC Catalog](../../../lakehouse/catalogs/jdbc-sqlserver-catalog.md) | dev 版本将原生 `uniqueidentifier` 映射为 UUID |
| [MongoDB Catalog](../../../lakehouse/catalogs/mongodb-catalog.md#uuid-fields) | 显式 UUID Schema 接受恰好 16 字节的标准 BSON subtype 4；自动推导 `binData` 不会确定 UUID 身份，legacy subtype 3 需要显式 VARBINARY 映射 |
| Python UDF | SQL UUID 映射为 `uuid.UUID`，`NULL` 映射为 `None`，适用于标量、向量化（`list` 和 `pandas.Series`）、聚合和表函数，也适用于 ARRAY、MAP 或 STRUCT 中嵌套的 UUID 元素。返回类型为 UUID 的函数必须返回 `uuid.UUID` 对象或 `None` |
| Java UDF | SQL UUID 映射为 `java.util.UUID`，也支持出现在受支持的复杂类型内部 |

### 外部 Catalog 与升级 {#external-catalogs-and-upgrades}

新增的外部 UUID 映射适用于包含 [apache/doris#71627](https://github.com/apache/doris/pull/71627) 的 dev 版本。应先升级 BE 二进制和 Java Scanner JAR，再由 FE 暴露新类型，并在完成升级后使用这些读取能力；Hudi 会拒绝尚未确认 UUID 读取能力的候选 BE，以及处于平滑升级源节点状态的候选 BE；任意其他新旧版本混用尚未验证。

如果外表 Schema 缓存仍显示旧类型，请执行 `REFRESH TABLE catalog.db.table`，并用 `DESC` 确认后再查询。ADBC 会拒绝当前批次中发生变化的 UUID 注解，避免将同宽度的普通二进制误读为 UUID。被查询引用的非空表列如果包含物理 NULL，会触发校验错误，即使过滤条件只引用另一列；全零 UUID 仍是与 NULL 不同的合法值。

连接器无法在远端保持 UUID 比较语义时，会在 Doris 内执行，包括非恒等标量或受支持容器内的 UUID CAST、不兼容的 MariaDB 比较和 MongoDB UUID 谓词。存在本地过滤条件时不会下推源端 LIMIT，因此这些查询可能传输更多行。支持读取映射不代表支持写入，具体写入限制请参阅各连接器文档。

## 升级与迁移

升级不会自动改变已有字符串列的类型。迁移前先找出不符合原生格式的值，再写入新表。例如，以下查询只返回 `invalid`。对输入中的 SQL `NULL` 单独判断，避免把缺失值当作格式错误。

```sql
WITH input AS (
    SELECT 'invalid' AS raw_id
    UNION ALL SELECT '550e8400e29b41d4a716446655440000'
    UNION ALL SELECT NULL
)
SELECT raw_id FROM input
WHERE raw_id IS NOT NULL AND TO_UUID_OR_NULL(raw_id) IS NULL;
```

## 最佳实践

当标识符为 UUID，且需要 16 字节存储或 UUID 比较时，可使用原生类型。迁移前先规范化并校验现有字符串数据；如果需要保留原始文本拼写或存储非 UUID 标识符，应继续使用文本类型。随机标识符使用 `UUID_V4()`，需要近似时间局部性的标识符使用 `UUID_V7()`。事件时间过滤应使用独立的日期时间列：分布式 UUID v7 生成不提供全局序列或精确的事件时间戳。
