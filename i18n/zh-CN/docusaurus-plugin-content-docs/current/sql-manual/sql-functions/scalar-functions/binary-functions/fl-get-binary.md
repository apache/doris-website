---
{
    "title": "FL_GET_BINARY",
    "language": "zh-CN",
    "description": "自 Doris 4.2.1 起，使用 FL_GET_BINARY 提取 FILE 值中的内联字节，区分 NULL 和空内容。Paimon BLOB 示例需要 Doris 5.0.0 或更高版本。"
}
---

## 描述

提取 `FILE` 值中的内联二进制内容。自 Doris 4.2.1 起支持。

## 语法

```sql
FL_GET_BINARY(<file>)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<file>` | [FILE](../../../basic-element/sql-data-types/data-type-overview.md#file-type) 类型的表达式。不能直接传入路径字符串。 |

## 返回值

返回类型为 `VARBINARY`。输入为 NULL 或仅含文件描述符时返回 NULL，函数不会根据 URI 下载文件。空的内联内容返回长度为 0 的二进制值。

## 示例

输入为 NULL 时，函数返回 NULL。

```sql
SELECT FL_GET_BINARY(NULL);
```

```text
NULL
```

以下示例使用 [Paimon BLOB 列](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob)，需要 Doris 5.0.0 或更高版本。当前开发版尚不支持读取 Paimon BLOB。请确保 Spark 和 Doris 能访问同一个 Paimon Catalog。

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

```sql
SELECT id, LENGTH(FL_GET_BINARY(image)) AS bytes
FROM blob_demo@options('blob-as-descriptor'='false')
ORDER BY id;
```

```text
id  bytes
1   NULL
2   0
3   4
```

以下查询将包含零字节的内容转换为十六进制文本，便于检查。

```sql
SELECT HEX(CAST(FL_GET_BINARY(image) AS STRING))
FROM blob_demo@options('blob-as-descriptor'='false')
WHERE id = 3;
```

```text
004100FF
```

切换到[描述符模式](../../../../lakehouse/catalogs/paimon-catalog.mdx#read-blob)后，即使 BLOB 非空，也没有可提取的内联内容。

```sql
SELECT FL_GET_BINARY(image)
FROM blob_demo@options('blob-as-descriptor'='true')
WHERE id = 3;
```

```text
NULL
```
