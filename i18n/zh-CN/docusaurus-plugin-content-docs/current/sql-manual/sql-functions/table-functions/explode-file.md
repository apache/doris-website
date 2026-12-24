---
{
    "title": "EXPLODE_FILE / EXPLODE_FILE_OUTER",
    "language": "zh-CN",
    "description": "自 Doris 4.2.1 起，使用 EXPLODE_FILE 和 EXPLODE_FILE_OUTER 展开 FILE 的六个字段，了解两者处理 NULL 输入的区别。Paimon BLOB 示例需要 Doris 5.0.0 或更高版本。"
}
---

## 描述

自 Doris 4.2.1 起，`EXPLODE_FILE` 和 `EXPLODE_FILE_OUTER` 可配合 [LATERAL VIEW](../../../query-data/lateral-view.md) 将 `FILE` 值展开为六列。若要保留输入为 NULL 的行，请使用 `EXPLODE_FILE_OUTER`。

## 语法

```sql
EXPLODE_FILE(<file>)
EXPLODE_FILE_OUTER(<file>)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<file>` | [FILE](../../basic-element/sql-data-types/data-type-overview.md#file-type) 类型的表达式。 |

## 返回值

非 NULL 输入返回一行，六列依次为 `uri`（STRING）、`offset`（BIGINT）、`size`（BIGINT）、`content_type`（STRING）、`checksum`（STRING）和 `inline`（VARBINARY）。按此顺序提供六个列别名。输入为 NULL 时，`EXPLODE_FILE` 不返回行，`EXPLODE_FILE_OUTER` 返回一行，六列均为 NULL。

## 示例

以下示例使用 [Paimon BLOB 列](../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob)，需要 Doris 5.0.0 或更高版本。当前开发版尚不支持读取 Paimon BLOB。请确保 Spark 和 Doris 能访问同一个 Paimon Catalog。

先在 Spark SQL 中切换到有建表和写入权限的 Paimon 数据库，创建示例表。Spark 通过 `blob-field` 把 `image` 声明为 Paimon BLOB。

```sql
CREATE TABLE blob_demo (id INT, image BINARY)
USING paimon TBLPROPERTIES (
    'file.format' = 'parquet',
    'row-tracking.enabled' = 'true',
    'data-evolution.enabled' = 'true',
    'blob-field' = 'image',
    'write-only' = 'true'
);

INSERT INTO blob_demo
SELECT 1, CAST(NULL AS BINARY)
UNION ALL SELECT 2, UNHEX('')
UNION ALL SELECT 3, UNHEX('004100FF');

SELECT COUNT(*) AS rows_loaded FROM blob_demo;
```

```text
rows_loaded
3
```

以下 SQL 在 Doris 中执行。请切换到指向同一数据源的 Paimon Catalog，选中刚才建表的数据库，并确认有该表的 `SELECT_PRIV` 权限。

示例表默认以内联模式读取。空内容仍会产生一行。

```sql
SELECT id, LENGTH(payload) AS bytes
FROM blob_demo
LATERAL VIEW EXPLODE_FILE(image) f AS file_uri, pos_bytes, size_bytes, mime_type, digest_value, payload
ORDER BY id;
```

```text
id  bytes
2   0
3   4
```

改用 `EXPLODE_FILE_OUTER` 可保留第一行。

```sql
SELECT id, LENGTH(payload) AS bytes
FROM blob_demo
LATERAL VIEW EXPLODE_FILE_OUTER(image) f AS file_uri, pos_bytes, size_bytes, mime_type, digest_value, payload
ORDER BY id;
```

```text
id  bytes
1   NULL
2   0
3   4
```
