---
{
    "title": "Google Cloud Storage 导入概览",
    "sidebar_label": "概览",
    "pagination_next": "data-operate/import/import-way/streaming-job/continuous-load-gcs-ordered",
    "language": "zh-CN",
    "description": "使用 Doris Streaming Job 从 Google Cloud Storage 导入文件，选择有序导入或一次性导入，配置 GCP IAM 并通过 S3 表函数验证文件访问权限。",
    "keywords": [
        "Google Cloud Storage",
        "GCS",
        "Streaming Job",
        "概览"
    ]
}
---

:::caution 实验性功能

持续导入为实验性功能。本文使用的 GCP IAM 认证方式需要 Doris 4.2.0 或更高版本。

:::

使用 Streaming Job 将 Google Cloud Storage（GCS）中的文件分批导入已有的 Doris 表。作业通过 [S3 表函数](../../../../sql-manual/sql-functions/table-valued-functions/s3.md) 读取 `gs://` 路径，每批数据独立提交。

## 选择导入模式

| 需求 | 导入模式 | 最后一批提交后 |
| --- | --- | --- |
| 持续接收对象名按字典序递增的文件 | [有序导入](./continuous-load-gcs-ordered.md)（`ORDERED_LIST`，默认） | 等待新文件 |
| 初始化历史数据，或回补一批已经准备好的文件 | [一次性导入](./continuous-load-gcs-one-time.md)（`ONE_TIME`） | 进入 `FINISHED` 状态 |

GCS 作业不支持通知导入（`NOTIFICATION`）。如果迟到文件的对象名小于有序作业的当前位点，可以将它复制到独立前缀下，用一次性作业回补。

## 准备访问权限

1. 为所有需要访问 GCS 的 FE 和 BE 配置[应用默认凭据（ADC）](../../../../lakehouse/storages/gcs.md#gcp-iam)。在 Compute Engine 上，ADC 可以使用实例绑定的服务账号。使用凭据文件时，在各进程的启动环境中将 `GOOGLE_APPLICATION_CREDENTIALS` 设为该文件的本地路径。不要将凭据写入 SQL。
2. 在源存储桶上为访问身份授予 `storage.objects.list` 和 `storage.objects.get` 权限。[Storage Object Viewer](https://cloud.google.com/storage/docs/access-control/iam-roles) 角色（`roles/storage.objectViewer`）包含这两项权限。确保节点可以访问 GCS 并获取凭据。
3. 选择 Doris 数据库。作业创建者需要目标表的 `LOAD` 权限，建表需要 `CREATE` 权限，查询导入结果需要 `SELECT` 权限。

## 验证访问

将 `your-bucket` 替换为实际存储桶名称。将以下两行保存为不含表头的 CSV 文件，上传到 `events/001.csv`。

```text
11,login,101
12,logout,101
```

```sql
SELECT * FROM S3(
    "uri" = "gs://your-bucket/events/*.csv",
    "provider" = "GCP",
    "gs.credential_provider_type" = "DEFAULT",
    "format" = "csv",
    "column_separator" = ","
) ORDER BY 1;
```

当 `events/` 下只有 `001.csv` 时，查询应返回上述两行。通配符查询同时验证列举和读取对象的权限。遇到 403 时，检查 FE 和 BE 进程实际使用的身份及其存储桶权限。未匹配到文件时，检查前缀、后缀以及文件是否为空。

如需比较 Streaming Job、S3 Load 和直接查询表函数的适用场景，请参阅 [GCS 数据导入方式](../../data-source/google-cloud-storage.md)。
