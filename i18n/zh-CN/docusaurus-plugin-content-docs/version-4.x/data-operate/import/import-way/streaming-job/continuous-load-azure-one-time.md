---
{
    "title": "Azure Blob Storage 一次性导入",
    "sidebar_label": "一次性导入",
    "language": "zh-CN",
    "description": "使用 Doris Streaming Job 的 ONE_TIME 模式分批导入 Azure Blob Storage 中已准备好的文件，检查作业结束状态并避免回补时重复导入。",
    "keywords": [
        "Azure Blob Storage",
        "Azure Blob",
        "Streaming Job",
        "一次性导入"
    ]
}
---

:::caution 实验性功能

Doris 从 4.2.0 开始支持 Azure Blob Storage 一次性导入。该功能为实验性功能。

:::

使用 `ONE_TIME` 导入一批固定文件。创建作业前准备好所有文件，直到作业结束都不要增删或覆盖文件。Doris 分批列举对象，创建作业时不会对整个前缀生成快照。

## 准备文件和目标表

确保 Doris 能列举并读取源容器中的 Blob。示例使用存储账户名称和账户密钥（Shared Key），配置方法见 [Azure Blob 访问配置](../../../../lakehouse/storages/azure-blob.md)。

在 `S3()` 中，`provider = AZURE` 指定使用 Azure Blob Storage，`s3://` 后接容器名。将 `your-container`、`youraccount` 和 `<account-key>` 分别替换为容器名、存储账户名称和账户密钥。`azure.endpoint` 中的账户名称必须与 `azure.account_name` 一致。

选择目标数据库。开始时，`backfill/` 下只放以下两个无表头的 CSV 文件，目标表应为空。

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
CREATE TABLE azure_history (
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
CREATE JOB azure_once_job
PROPERTIES (
    "s3.ingestion_mode" = "ONE_TIME",
    "s3.max_batch_files" = "1",
    "max_interval" = "3"
)
ON STREAMING DO
INSERT INTO azure_history
SELECT * FROM S3(
    "uri" = "s3://your-container/backfill/*.csv",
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
WHERE Name = 'azure_once_job';

SELECT * FROM azure_history ORDER BY event_id;
```

两批均成功后，作业进入 `FINISHED`，`CurrentOffset` 指向 `backfill/003.csv`。目标表共有 4 行，事件 ID 为 `11`、`12`、`31`、`32`。此时再上传 `004.csv`，表中数据保持不变。

## 避免重复回补

使用独立前缀，只放入需要回补的文件。`ONE_TIME` 不支持设置 `offset`。对同一前缀重新创建作业，可能重复导入已经写入的数据。如果需要持续等待新文件，请使用[有序导入](./continuous-load-azure-ordered.md)。

批次大小限制见[一次性导入参数](./continuous-load-s3-one-time.md#参数说明)。如果作业未能结束，请查看 `ErrorMsg`，检查所有源文件是否可读，以及数据是否符合 CSV 列定义。
