---
{
    "title": "Azure Blob Storage 有序导入",
    "sidebar_label": "有序导入",
    "language": "zh-CN",
    "description": "使用 Doris Streaming Job 按 Blob 名称字典序持续导入 Azure Blob Storage 文件，查看批次和消费位点，了解如何处理迟到文件。",
    "keywords": [
        "Azure Blob Storage",
        "Azure Blob",
        "Streaming Job",
        "有序导入"
    ]
}
---

:::caution 实验性功能

Doris 从 4.2.0 开始支持 Azure Blob Storage 有序导入。该功能为实验性功能。

:::

使用 `ORDERED_LIST` 持续导入新文件。Doris 按完整 Blob 名称（含前缀）的字典序发现文件。建议使用补零序号或固定宽度的时间戳命名。文件发现顺序不保证表中数据行的顺序。

## 准备文件和目标表

确保 Doris 能列举并读取源容器中的 Blob。示例使用存储账户名称和账户密钥（Shared Key），配置方法见 [Azure Blob 访问配置](../../../../lakehouse/storages/azure-blob.md)。

在 `S3()` 中，`provider = AZURE` 指定使用 Azure Blob Storage，`s3://` 后接容器名。将 `your-container`、`youraccount` 和 `<account-key>` 分别替换为容器名、存储账户名称和账户密钥。`azure.endpoint` 中的账户名称必须与 `azure.account_name` 一致。

选择目标数据库。开始时，`events/` 下只放以下两个无表头的 CSV 文件，目标表应为空。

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
CREATE TABLE azure_events (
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
CREATE JOB azure_ordered_job
PROPERTIES (
    "s3.ingestion_mode" = "ORDERED_LIST",
    "s3.max_batch_files" = "1",
    "max_interval" = "3"
)
ON STREAMING DO
INSERT INTO azure_events
SELECT * FROM S3(
    "uri" = "s3://your-container/events/*.csv",
    "provider" = "AZURE",
    "azure.endpoint" = "https://youraccount.blob.core.windows.net",
    "azure.account_name" = "youraccount",
    "azure.account_key" = "<account-key>",
    "format" = "csv",
    "column_separator" = ","
);
```

## 检查导入结果

```sql
SELECT Name, Status, SucceedTaskCount, FailedTaskCount, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = 'azure_ordered_job';

SELECT * FROM azure_events ORDER BY event_id;
```

即使先上传 `003.csv`，作业也会先导入 `001.csv`，再导入 `003.csv`。两批均成功后，`CurrentOffset` 指向 `events/003.csv`，表中共有 4 行，事件 ID 为 `11`、`12`、`31`、`32`。作业保持 `RUNNING` 状态。

## 验证增量导入

等 `CurrentOffset` 指向 `events/003.csv` 后，上传以下两个文件。

`events/002.csv`

```text
21,login,103
22,logout,103
```

`events/004.csv`

```text
41,login,104
42,logout,104
```

再次查询作业和目标表。`002.csv` 的名称排在当前位点之前，即使上传得更晚也会被跳过。作业只导入 `004.csv`，累计成功 3 批，位点推进至 `events/004.csv`。目标表共有 6 行，新增的事件 ID 为 `41` 和 `42`。

如需回补 `002.csv`，请将其复制到独立前缀下，运行[一次性导入作业](./continuous-load-azure-one-time.md)。起始位点 `offset` 和批次大小配置见[有序导入参数](./continuous-load-s3-ordered.md#参数说明)。

验证结束后，可以暂停示例作业。

```sql
PAUSE JOB WHERE jobname = 'azure_ordered_job';
```
