---
{
    "title": "Google Cloud Storage 有序导入",
    "sidebar_label": "有序导入",
    "language": "zh-CN",
    "description": "使用 Doris Streaming Job 按对象名字典序持续导入 Google Cloud Storage 文件，查看批次和消费位点，了解如何处理迟到文件。",
    "keywords": [
        "Google Cloud Storage",
        "GCS",
        "Streaming Job",
        "有序导入"
    ]
}
---

:::caution 实验性功能

持续导入为实验性功能。本文使用的 GCP IAM 认证方式需要 Doris 4.2.0 或更高版本。

:::

使用 `ORDERED_LIST` 持续导入新文件。Doris 按完整对象名（含前缀）的字典序发现文件。建议使用补零序号或固定宽度的时间戳命名。文件发现顺序不保证表中数据行的顺序。

## 准备文件和目标表

确保 Doris 能列举并读取源存储桶中的对象。示例使用 [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) 的应用默认凭据（ADC）。如需使用 HMAC 密钥，请参阅 [GCS 访问配置](../../data-source/google-cloud-storage.md)。

选择目标数据库，将 `your-bucket` 替换为实际存储桶名称。开始时，`events/` 下只放以下两个无表头的 CSV 文件，目标表应为空。

`events/001.csv`

```text
11,login,101
12,logout,101
```

`events/003.csv`

```text
31,login,102
32,logout,102
```

```sql
CREATE TABLE gcs_events (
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
CREATE JOB gcs_ordered_job
PROPERTIES (
    "s3.ingestion_mode" = "ORDERED_LIST",
    "s3.max_batch_files" = "1",
    "max_interval" = "3"
)
ON STREAMING DO
INSERT INTO gcs_events
SELECT * FROM S3(
    "uri" = "gs://your-bucket/events/*.csv",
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
WHERE Name = 'gcs_ordered_job';

SELECT * FROM gcs_events ORDER BY event_id;
```

即使先上传 `003.csv`，作业也会先导入 `001.csv`，再导入 `003.csv`。两批均成功后，`CurrentOffset` 指向 `events/003.csv`，表中共有 4 行，事件 ID 为 `11`、`12`、`31`、`32`。作业保持 `RUNNING` 状态。

## 验证增量导入

等位点到达 `events/003.csv` 后，再上传 `events/002.csv` 和 `events/004.csv`，每个文件各写入两行新的事件数据。只有 `004.csv` 的对象名大于当前位点。即使 `002.csv` 上传得更晚，作业也会跳过它。再次查询，预期共成功执行 3 批，表中共有 6 行，位点推进至 `events/004.csv`。

如需回补 `002.csv`，请将其复制到独立前缀下，运行[一次性导入作业](./continuous-load-gcs-one-time.md)。起始位点 `offset` 和批次大小配置见[有序导入参数](./continuous-load-s3-ordered.md#参数说明)。

验证结束后，可以暂停示例作业。

```sql
PAUSE JOB WHERE jobname = 'gcs_ordered_job';
```
