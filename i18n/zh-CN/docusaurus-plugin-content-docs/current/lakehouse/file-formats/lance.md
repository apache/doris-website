---
{
    "title": "Lance | File Formats",
    "language": "zh-CN",
    "description": "本文档介绍 Apache Doris 对 Lance 文件格式的读取支持。",
    "sidebar_label": "Lance"
}
---

# Lance

:::note
Lance Catalog 自 4.1.4 起提供。文件 TVF 和 Catalog 的查询能力有所不同。
:::

[Lance](https://docs.lancedb.com/lance) 是面向分析和 AI 场景的列式数据格式。Doris 可以通过 Lance Catalog，或通过 `s3()` 表值函数（TVF）读取 Lance 数据集。

Lance 的类型映射请参阅 [Doris 数据类型映射](../catalogs/lance-catalog/doris-type-mapping.md)。

## 支持的功能

| 功能 | 支持情况 |
|---|---|
| Lance Catalog | 支持 Filesystem Catalog 和 REST Catalog |
| 文件 TVF | 支持 `s3()` |
| Schema 推断和列裁剪 | 支持 |
| 并行扫描 Fragment | Catalog 查询和 S3 TVF 支持 |
| 谓词下推 | 支持兼容的标量谓词 |
| 向量检索 | 支持通过 `vector_search()` 使用 Lance 向量索引或执行 Flat Search |
| 写入 Lance | 暂不支持 |
| Time Travel | 通过 Catalog 按版本、时间、标签或分支读取。`s3()` 只读取当前版本 |
| 全文检索 | 使用 `full_text_search()` 查询 Catalog 表上已有的 Lance FTS 索引，返回 `_score` |
| 历史快照检索 | 自 4.1.5 起，`vector_search()` 和 `full_text_search()` 均可指定历史快照 |
| Hybrid Search | 暂不支持 |

Catalog 配置、谓词下推、向量检索和全文检索的详细说明请参见 [Lance Catalog](../catalogs/lance-catalog.mdx)。

## 通过文件 TVF 查询 Lance 数据集

`uri` 必须直接指向**单个 Lance 数据集的根目录**，不能指向 `data/*.lance` 等内部数据文件。

下面的示例从 S3 兼容对象存储读取 Lance 数据集：

```sql
SELECT user_id, name
FROM s3(
    "uri" = "s3://my-bucket/lance/user_profiles.lance",
    "s3.endpoint" = "http://127.0.0.1:9000",
    "s3.access_key" = "admin",
    "s3.secret_key" = "password",
    "s3.region" = "us-east-1",
    "use_path_style" = "true",
    "format" = "lance"
)
WHERE user_id > 100;
```

自 4.1.6 / 4.2.0 起，[LOCAL 表值函数](../../sql-manual/sql-functions/table-valued-functions/local.md) 已禁用。原先存放在 BE 本地的 Lance 数据集需整体迁移到对象存储。

## 使用限制

- Lance 文件 TVF 为只读。dev 版本 Catalog 的 UUID Schema 创建及 ALTER 限制请参阅 [Lance Catalog](../catalogs/lance-catalog.mdx#uuid-table-creation)，文件 TVF 不因此获得写入能力。
- Lance 格式仅支持 `s3()`，暂不支持 HDFS、HTTP 等其他文件 TVF。
- 一个 TVF 路径只能表示一个 Lance 数据集，且不支持 `path_partition_keys`。
- `s3()` 读取数据集的当前版本。需要复现之前的检索结果时，通过 [Lance Catalog 指定历史快照](../catalogs/lance-catalog.mdx#search-a-historical-version-or-branch)。

## 参考资料

- [Lance Catalog](../catalogs/lance-catalog.mdx)
- [Lance 格式官方文档](https://docs.lancedb.com/lance)
