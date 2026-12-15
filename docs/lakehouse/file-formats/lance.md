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
Lance support is available starting from Apache Doris 4.2.
:::

[Lance](https://docs.lancedb.com/lance) is a columnar data format designed for analytics and AI workloads. Doris can read Lance datasets through a Lance Catalog or through the `s3()` and `local()` table-valued functions (TVFs).

For Lance type mappings, see [Doris Data Type Mapping](../catalogs/lance-catalog/doris-type-mapping.md).

## Supported Features

| Feature | Support |
|---|---|
| Lance Catalog | Supports Filesystem Catalog and REST Catalog |
| File TVFs | Supports `s3()` and `local()` |
| Schema inference and column pruning | Supported |
| Parallel Fragment scans | Supported by Catalog queries and S3 TVFs |
| Predicate pushdown | Supports compatible scalar predicates |
| Vector search | Supports Lance vector indexes and Flat Search through `vector_search()` |
| Writing to Lance | Not supported |
| Time Travel | Supported through Lance Catalog; file TVFs read the current version only |
| Full-Text Search | Supports existing Lance FTS indexes through `full_text_search()` |
| Hybrid Search | Not supported |

For Catalog configuration, predicate pushdown, vector search, and full-text search details, see [Lance Catalog](../catalogs/lance-catalog.mdx).

## Query a Lance Dataset with a File TVF

The `uri` or `file_path` must point directly to the **root directory of one Lance dataset**, rather than an internal file such as `data/*.lance`.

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

To read a local dataset, use `local()` and specify the dataset root with `file_path` and the target BE with `backend_id`. Doris passes `file_path` directly to the Lance Reader and does not prepend `user_files_secure_path` or expand the path as a Glob. An absolute path is recommended.

## Limitations

- Lance file TVFs are read-only. For dev-version Catalog UUID schema creation and its ALTER restrictions, see [Lance Catalog](../catalogs/lance-catalog.mdx#uuid-table-creation); this does not enable data writes through a file TVF.
- Only `s3()` and `local()` support the Lance format. Other file TVFs, such as HDFS and HTTP, are not supported.
- One TVF path can represent only one Lance dataset, and `path_partition_keys` is not supported.
- File TVF queries read the current dataset version. To select a historical version or perform Time Travel, use [Lance Catalog](../catalogs/lance-catalog.mdx#time-travel).
- Local TVF Schema discovery and execution open the latest dataset version independently. Avoid modifying the dataset while a Local TVF query is being analyzed and executed.

## References

- [Lance Catalog](../catalogs/lance-catalog.mdx)
- [Lance Format Documentation](https://docs.lancedb.com/lance)
