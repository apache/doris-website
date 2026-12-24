---
{
    "title": "FILE",
    "language": "zh-CN",
    "description": "通过 FILE 表值函数访问 S3 和 HDFS 等存储系统中的文件。"
}
---

## 描述

File 表函数（table-valued-function,tvf）是对 [S3](./s3.md) 和 [HDFS](./hdfs.md) 等表函数的封装，提供了一个统一的接口来访问不同存储系统上的文件内容。

该函数自 3.1.0 版本支持。

## 语法

```sql
FILE(
    {StorageProperties},
    {FileFormatProperties}
)
```

- `{StorageProperties}`

    StorageProperties 部分用于填写存储系统相关的连接和认证信息。具体可参阅【支持的存储系统】部分。

- `{FileFormatProperties}`

    FileFormatProperties 部分用于填写文件格式相关的属性，如 CSV 的分割符等。具体可参阅【支持的文件格式】部分。

## 支持的存储系统

* [ hdfs](../../../lakehouse/storages/hdfs.md)

* [ aws s3](../../../lakehouse/storages/s3.md)

* [ google cloud storage](../../../lakehouse/storages/gcs.md)

* [ 阿里云 OSS](../../../lakehouse/storages/aliyun-oss.md)

* [ 腾讯云 COS](../../../lakehouse/storages/tencent-cos.md)

* [ 华为云 OBS](../../../lakehouse/storages/huawei-obs.md)

* [ MINIO](../../../lakehouse/storages/minio.md)

## 支持的文件格式

* [Parquet](../../../lakehouse/file-formats/parquet.md)

* [ORC](../../../lakehouse/file-formats/orc.md)

* [Text/CSV/JSON](../../../lakehouse/file-formats/text.md)

## 示例

### 访问 S3 存储

```sql
select * from file(
    "fs.s3.support" = "true",
    "uri" = "s3://bucket/file.csv",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "s3.endpoint" = "endpoint",
    "s3.region" = "region",
    "format" = "csv"
);
```

### 访问 HDFS 存储

```sql
select * from file(
    "fs.hdfs.support" = "true",
    "uri" = "hdfs://path/to/file.csv",
    "fs.defaultFS" = "hdfs://localhost:9000",
    "hadoop.username" = "doris",
    "format" = "csv"
);
```

### 访问本地存储

自 4.1.6 / 4.2.0 起，`"fs.local.support" = "true"` 选中的本地访问路径也会触发 `LOCAL TVF is disabled.`。请按上面的 S3 或 HDFS 示例迁移文件并替换连接参数。参见 [LOCAL 迁移说明](./local.md)。

### 使用 desc function 查看表结构

```sql
desc function file(
    "fs.s3.support" = "true",
    "uri" = "s3://bucket/file.csv",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "s3.endpoint" = "endpoint",
    "s3.region" = "region",
    "format" = "csv"
);
```
