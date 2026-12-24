---
{
    "title": "Ordered ingestion from Azure Blob Storage",
    "sidebar_label": "Ordered ingestion",
    "language": "en",
    "description": "Continuously load Azure Blob Storage blobs in lexicographical order with Doris Streaming Job. Track the cursor and recover late files.",
    "keywords": [
        "Azure Blob Storage",
        "Azure Blob",
        "Streaming Job",
        "Ordered ingestion"
    ]
}
---

:::caution Experimental feature

Doris 4.2.0 and later support ordered ingestion from Azure Blob Storage with Streaming Job. This feature is experimental.

:::

Use `ORDERED_LIST` to load new files as they arrive. Doris compares the full blob name, including the prefix, in lexicographical order. Use zero-padded sequence numbers or fixed-width timestamps. This order governs file discovery and does not guarantee row order in the table.

## Prepare the files and target table

Doris needs permission to list and read blobs in the source container. This example uses the storage account name and account key (Shared Key). See [Azure Blob connection settings](../../../../lakehouse/storages/azure-blob.md).

In `S3()`, `provider = AZURE` selects Azure Blob Storage. The name after `s3://` is the container. Replace `your-container`, `youraccount`, and `<account-key>` with the container name, storage account name, and account key. Use the same account name in `azure.endpoint` and `azure.account_name`.

Select the target database. Start with only these two headerless CSV files under `events/` and an empty target table.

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

## Create the job

The example uses one replica for a single-BE test cluster and one file per batch to make progress easy to check. Adjust replication for your cluster.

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

## Check the results

```sql
SELECT Name, Status, SucceedTaskCount, FailedTaskCount, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = 'azure_ordered_job';

SELECT * FROM azure_events ORDER BY event_id;
```

The job processes `001.csv` and then `003.csv`, even if you uploaded `003.csv` first. After two successful batches, `CurrentOffset` points to `events/003.csv`. The table contains four rows with event IDs `11`, `12`, `31`, and `32`. The job remains `RUNNING`.

## Verify the next batch

After `CurrentOffset` reaches `events/003.csv`, upload the following two files.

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

Run the verification queries again. Doris skips `002.csv` because its name sorts before the cursor, even though it arrived later. Only `004.csv` is loaded. Expect three successful batches, a cursor at `events/004.csv`, and six rows in total, including the new event IDs `41` and `42`.

To recover `002.csv`, copy it to an isolated prefix and run a [one-time job](./continuous-load-azure-one-time.md) against that prefix. For a starting `offset` or larger batches, see [ordered ingestion parameters](./continuous-load-s3-ordered.md#parameters).

Pause the example job when you finish testing.

```sql
PAUSE JOB WHERE jobname = 'azure_ordered_job';
```
