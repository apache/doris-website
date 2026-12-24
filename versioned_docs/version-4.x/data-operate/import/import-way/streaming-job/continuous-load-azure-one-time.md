---
{
    "title": "One-time ingestion from Azure Blob Storage",
    "sidebar_label": "One-time ingestion",
    "language": "en",
    "description": "Load a fixed set of Azure Blob Storage files into Doris with ONE_TIME, verify completion, and backfill missing files without reloading the original prefix.",
    "keywords": [
        "Azure Blob Storage",
        "Azure Blob",
        "Streaming Job",
        "One-time ingestion"
    ]
}
---

:::caution Experimental feature

Doris 4.2.0 and later support one-time ingestion from Azure Blob Storage with Streaming Job. This feature is experimental.

:::

Use `ONE_TIME` for a fixed set of files. Prepare all files before creating the job and keep them unchanged until it finishes. Doris lists files in batches and does not take a snapshot of the prefix at creation.

## Prepare the files and target table

Doris needs permission to list and read blobs in the source container. This example uses the storage account name and account key (Shared Key). See [Azure Blob connection settings](../../../../lakehouse/storages/azure-blob.md).

In `S3()`, `provider = AZURE` selects Azure Blob Storage. The name after `s3://` is the container. Replace `your-container`, `youraccount`, and `<account-key>` with the container name, storage account name, and account key. Use the same account name in `azure.endpoint` and `azure.account_name`.

Select the target database. Start with only these two headerless CSV files under `backfill/` and an empty target table.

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

## Create the job

The example uses one replica for a single-BE test cluster and one file per batch to make progress easy to check. Adjust replication for your cluster.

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

## Check the results

```sql
SELECT Name, Status, SucceedTaskCount, FailedTaskCount, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = 'azure_once_job';

SELECT * FROM azure_history ORDER BY event_id;
```

After two successful batches the job enters `FINISHED` and `CurrentOffset` points to `backfill/003.csv`. The table contains four rows with event IDs `11`, `12`, `31`, and `32`. Adding `004.csv` after completion leaves the table unchanged.

## Backfill without duplicating rows

Use a separate prefix containing only the missing files. Do not set `offset` for `ONE_TIME`. Starting another job on the same prefix can import the same rows again. To keep waiting for new files, use [ordered ingestion](./continuous-load-azure-ordered.md).

See [one-time ingestion parameters](./continuous-load-s3-one-time.md#parameters) for batch size limits. If a job does not finish, inspect `ErrorMsg` and check that all source files are readable and match the CSV schema.
