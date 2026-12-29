---
{
    "title": "数据类型映射",
    "language": "zh-CN",
    "description": "Doris Streaming Job CDC 的数据类型映射：自动建表时上游 MySQL 类型如何映射为 Doris 列类型，以及写入 Doris 时值如何转换。"
}
---

:::caution 实验性功能

Doris 持续导入为实验性功能，自 Doris 4.1.5 版本起支持。

:::

<!-- 知识类型: 参考 / 数据类型映射 -->

下表展示上游 MySQL 的每个列类型如何映射为 Doris 列类型。**只有一套映射**，两种同步方式共用，区别只在于由谁创建目标表：

- **自动建表同步**：Doris 读取上游表结构，自动按这些 Doris 列类型创建目标表。
- **SQL 映射同步**：你自己创建目标表，每列使用兼容的 Doris 类型。

两种方式下，写入的值都遵循同一套映射。不支持的类型请参见[使用限制](./continuous-load-overview.md#使用限制)。

## JDBC URL 参数归一化

创建 MySQL 数据源的 Streaming Job（以及使用 `cdc_stream()` 表函数）时，如果用户没有显式指定，Doris 会自动在 `jdbc_url` 上追加以下参数：

| 参数 | 注入值 | 影响 |
| --- | --- | --- |
| `tinyInt1isBit` | `false` | `TINYINT(1)` 按 `TINYINT` 读取（`1` / `0`），不再按 `BOOLEAN` 读取（`true` / `false`） |
| `yearIsDateType` | `false` | `YEAR` 按整数年份读取，不再按日期读取 |
| `useUnicode` | `true` | 使用 Unicode 编码 |
| `characterEncoding` | `utf-8` | 字符集统一为 UTF-8 |

如果在 `jdbc_url` 中显式设置了上述参数，Doris 会保留用户的取值，不做覆盖。PostgreSQL 的 `jdbc_url` 不做归一化。

:::caution 升级影响

如需将 `TINYINT(1)` 按 `BOOLEAN` 读取，或将 `YEAR` 按日期读取，可在 `jdbc_url` 中分别显式设置 `tinyInt1isBit=true` 和 `yearIsDateType=true`。

:::

## MySQL 到 Doris

| MySQL 类型 | Doris 类型 | 备注 |
| --- | --- | --- |
| `BOOLEAN` / `TINYINT(1)` | `TINYINT` | 映射为 `TINYINT`（取值 `1` / `0`）。原因见 [JDBC URL 参数归一化](#jdbc-url-参数归一化) |
| `TINYINT` | `TINYINT` | `UNSIGNED` → `SMALLINT` |
| `SMALLINT` | `SMALLINT` | `UNSIGNED` → `INT` |
| `MEDIUMINT` | `INT` | `UNSIGNED` → `INT` |
| `INT` | `INT` | `UNSIGNED` → `BIGINT` |
| `BIGINT` | `BIGINT` | `UNSIGNED` → `LARGEINT` |
| `YEAR` | `SMALLINT` | 按整数年份读取，而不是按日期读取；MySQL 的零年（`0000`）保留为 `0` |
| `FLOAT` / `FLOAT UNSIGNED` | `FLOAT` | |
| `DOUBLE` / `DOUBLE UNSIGNED` | `DOUBLE` | |
| `DECIMAL(p,s)` | `DECIMAL(p,s)` / `STRING` | 精度超过 38 时转为 `STRING` |
| `DECIMAL(p,s) UNSIGNED` | `DECIMAL(p+1,s)` / `STRING` | 精度扩展 1 位；超过 38 时转为 `STRING` |
| `DATE` | `DATE` | |
| `DATETIME` | `DATETIME(s)` | 保留微秒精度（0–6） |
| `TIMESTAMP` | `DATETIME(s)` | 按 server 时区归一 |
| `TIME` | `STRING` | 以字符串存储，如 `12:34:56.000000` |
| `CHAR(n)` | `CHAR` / `VARCHAR` | 长度 ×3 以兼容 UTF-8；`> 255` 转为 `VARCHAR` |
| `VARCHAR(n)` | `VARCHAR` / `STRING` | 长度 ×3 以兼容 UTF-8；`> 65533` 转为 `STRING` |
| `TINYTEXT` / `TEXT` / `MEDIUMTEXT` / `LONGTEXT` | `STRING` | |
| `BINARY` / `VARBINARY` / `TINYBLOB` / `BLOB` / `MEDIUMBLOB` / `LONGBLOB` | `STRING` | Base64 编码字符串 |
| `BIT(1)` | `BOOLEAN` | |
| `BIT(n>1)` | `STRING` | Base64 编码字符串 |
| `JSON` | `STRING` | 以 JSON 文本存储 |
| `VECTOR` | `ARRAY<FLOAT>` | 自 Doris 4.2.0 起支持普通列及 `VIRTUAL`、`STORED` 生成列。 |
| `ENUM` | `STRING` | 解析为标签值 |
| `SET` | `STRING` | 解析为逗号分隔的标签 |
| 空间类型（`GEOMETRY`、`POINT` 等）及其他类型 | 不支持 | |
