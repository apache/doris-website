---
{
    "title": "Lance | File Formats",
    "language": "en",
    "description": "This document introduces Apache Doris support for reading the Lance file format.",
    "sidebar_label": "Lance"
}
---

# Lance

:::note
Lance Catalog has been available since 4.1.4. File TVFs and Catalogs support different query operations.
:::

[Lance](https://docs.lancedb.com/lance) is a columnar data format designed for analytics and AI workloads. Doris can read Lance datasets through a Lance Catalog or through the `s3()` table-valued function (TVF).

For Lance type mappings, see [Doris Data Type Mapping](../catalogs/lance-catalog/doris-type-mapping.md).

## Supported Features

| Feature | Support |
|---|---|
| Lance Catalog | Supports Filesystem Catalog and REST Catalog |
| File TVFs | Supports `s3()` |
| Schema inference and column pruning | Supported |
| Parallel Fragment scans | Supported by Catalog queries and S3 TVFs |
| Predicate pushdown | Supports compatible scalar predicates |
| Vector search | Supports Lance vector indexes and Flat Search through `vector_search()` |
| Writing to Lance | Not supported |
| Time Travel | Lance Catalog supports reads by version, time, tag, or branch. `s3()` reads only the current version. |
| Full-Text Search | `full_text_search()` queries existing Lance FTS indexes on Catalog tables and returns `_score`. |
| Historical snapshot search | Since 4.1.5, `vector_search()` and `full_text_search()` can both search historical snapshots. |
| Hybrid Search | Not supported |

For Catalog configuration, predicate pushdown, vector search, and full-text search details, see [Lance Catalog](../catalogs/lance-catalog.mdx).

## Query a Lance Dataset with a File TVF

Set `uri` to the **root directory of one Lance dataset**. Paths to individual files such as `data/*.lance` are invalid.

The following example reads a Lance dataset from S3-compatible object storage:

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

Doris disables the [LOCAL TVF](../../sql-manual/sql-functions/table-valued-functions/local.md) starting in 4.1.6 and 4.2.0. To keep querying a dataset stored on a BE through a file TVF, upload the entire dataset to object storage.

## Limitations

- Lance file TVFs are read-only. For dev-version Catalog UUID schema creation and its ALTER restrictions, see [Lance Catalog](../catalogs/lance-catalog.mdx#uuid-table-creation); this does not enable data writes through a file TVF.
- Only `s3()` supports the Lance format. HDFS, HTTP, and other file TVFs do not support it.
- One TVF path can represent only one Lance dataset, and `path_partition_keys` is not supported.
- `s3()` reads the current version of the dataset. To reproduce earlier search results, [select a historical snapshot through Lance Catalog](../catalogs/lance-catalog.mdx#search-a-historical-version-or-branch).

## References

- [Lance Catalog](../catalogs/lance-catalog.mdx)
- [Lance Format Documentation](https://docs.lancedb.com/lance)
