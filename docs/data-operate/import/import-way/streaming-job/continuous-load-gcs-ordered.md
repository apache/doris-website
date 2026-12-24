---
{
    "title": "Ordered ingestion from Google Cloud Storage",
    "sidebar_label": "Ordered ingestion",
    "language": "en",
    "description": "Continuously load Google Cloud Storage objects in lexicographical order with Doris Streaming Job. Track the cursor and recover late files.",
    "keywords": [
        "Google Cloud Storage",
        "GCS",
        "Streaming Job",
        "Ordered ingestion"
    ]
}
---

:::caution Experimental feature

Continuous load is experimental. The GCP IAM examples on this page require Doris 4.2.0 or later.

:::

Use `ORDERED_LIST` to load new files as they arrive. Doris compares the full object name, including the prefix, in lexicographical order. Use zero-padded sequence numbers or fixed-width timestamps. This order governs file discovery and does not guarantee row order in the table.

## Prepare the files and target table

Ensure Doris can list and read objects in the source bucket. This example uses [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) with Application Default Credentials (ADC). For HMAC keys, see [GCS connection settings](../../data-source/google-cloud-storage.md).

Select the target database. Replace `your-bucket` with your bucket name. Start with only these two headerless CSV files under `events/` and an empty target table.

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

## Create the job

The example uses one replica for a single-BE test cluster and one file per batch to make progress easy to check. Adjust replication for your cluster.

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

## Check the results

```sql
SELECT Name, Status, SucceedTaskCount, FailedTaskCount, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = 'gcs_ordered_job';

SELECT * FROM gcs_events ORDER BY event_id;
```

The job processes `001.csv` and then `003.csv`, even if you uploaded `003.csv` first. After two successful batches, `CurrentOffset` points to `events/003.csv`. The table contains four rows with event IDs `11`, `12`, `31`, and `32`. The job remains `RUNNING`.

## Verify the next batch

After the cursor reaches `events/003.csv`, upload `events/002.csv` and `events/004.csv` with distinct event IDs. Only `004.csv` sorts after the cursor. Doris skips `002.csv` even though it was uploaded later. For two rows in each new file, expect three successful batches, six rows in total, and a cursor at `events/004.csv`.

To recover `002.csv`, copy it to an isolated prefix and run a [one-time job](./continuous-load-gcs-one-time.md) against that prefix. For a starting `offset` or larger batches, see [ordered ingestion parameters](./continuous-load-s3-ordered.md#parameters).

Pause the example job when you finish testing.

```sql
PAUSE JOB WHERE jobname = 'gcs_ordered_job';
```
