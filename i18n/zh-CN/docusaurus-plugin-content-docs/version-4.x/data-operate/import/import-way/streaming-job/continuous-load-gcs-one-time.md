---
{
    "title": "Google Cloud Storage 一次性导入",
    "sidebar_label": "一次性导入",
    "language": "zh-CN",
    "description": "使用 Doris Streaming Job 的 ONE_TIME 模式分批导入 Google Cloud Storage 中已准备好的文件，检查作业结束状态并避免回补时重复导入。",
    "keywords": [
        "Google Cloud Storage",
        "GCS",
        "Streaming Job",
        "一次性导入"
    ]
}
---

:::caution 实验性功能

持续导入为实验性功能。本文使用的 GCP IAM 认证方式需要 Doris 4.2.0 或更高版本。

:::

使用 `ONE_TIME` 导入一批固定文件。创建作业前准备好所有文件，直到作业结束都不要增删或覆盖文件。Doris 分批列举对象，创建作业时不会对整个前缀生成快照。

## 准备文件和目标表

确保 Doris 能列举并读取源存储桶中的对象。示例使用 [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) 的应用默认凭据（ADC）。如需使用 HMAC 密钥，请参阅 [GCS 访问配置](../../data-source/google-cloud-storage.md)。

选择目标数据库，将 `your-bucket` 替换为实际存储桶名称。开始时，`backfill/` 下只放以下两个无表头的 CSV 文件，目标表应为空。

`backfill/001.csv`

```text
11,login,101
12,logout,101
```

`backfill/003.csv`

```text
31,login,102
32,logout,102
```

```sql
CREATE TABLE gcs_history (
    event_id INT,
    event_name STRING,
    user_id INT
)
DUPLICATE KEY(event_id)
DISTRIBUTED BY HASH(event_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

## 创建作业

示例采用适用于单 BE 测试环境的单副本表，每批只导入一个文件，便于观察进度。请根据实际集群调整副本数。

```sql
CREATE JOB gcs_once_job
PROPERTIES (
    "s3.ingestion_mode" = "ONE_TIME",
    "s3.max_batch_files" = "1",
    "max_interval" = "3"
)
ON STREAMING DO
INSERT INTO gcs_history
SELECT * FROM S3(
    "uri" = "gs://your-bucket/backfill/*.csv",
    "provider" = "GCP",
    "gs.credential_provider_type" = "DEFAULT",
    "format" = "csv",
    "column_separator" = ","
);
```

## 检查导入结果

```sql
SELECT Name, Status, SucceedTaskCount, FailedTaskCount, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = 'gcs_once_job';

SELECT * FROM gcs_history ORDER BY event_id;
```

两批均成功后，作业进入 `FINISHED`，目标表共有 4 行，事件 ID 为 `11`、`12`、`31`、`32`。此时再上传 `004.csv`，表中数据保持不变。

## 避免重复回补

使用独立前缀，只放入需要回补的文件。`ONE_TIME` 不支持设置 `offset`。对同一前缀重新创建作业，可能重复导入已经写入的数据。如果需要持续等待新文件，请使用[有序导入](./continuous-load-gcs-ordered.md)。

批次大小限制见[一次性导入参数](./continuous-load-s3-one-time.md#参数说明)。如果作业未能结束，请查看 `ErrorMsg`，检查所有源文件是否可读，以及数据是否符合 CSV 列定义。
