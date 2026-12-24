---
{
    "title": "One-time ingestion from Google Cloud Storage",
    "sidebar_label": "One-time ingestion",
    "language": "en",
    "description": "Load a fixed set of Google Cloud Storage files into Doris with ONE_TIME, verify completion, and backfill missing files without reloading the original prefix.",
    "keywords": [
        "Google Cloud Storage",
        "GCS",
        "Streaming Job",
        "One-time ingestion"
    ]
}
---

:::caution Experimental feature

Continuous load is experimental. The GCP IAM examples on this page require Doris 4.2.0 or later.

:::

Use `ONE_TIME` for a fixed set of files. Prepare all files before creating the job and keep them unchanged until it finishes. Doris lists files in batches and does not take a snapshot of the prefix at creation.

## Prepare the files and target table

Ensure Doris can list and read objects in the source bucket. This example uses [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) with Application Default Credentials (ADC). For HMAC keys, see [GCS connection settings](../../data-source/google-cloud-storage.md).

Select the target database. Replace `your-bucket` with your bucket name. Start with only these two headerless CSV files under `backfill/` and an empty target table.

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

## Create the job

The example uses one replica for a single-BE test cluster and one file per batch to make progress easy to check. Adjust replication for your cluster.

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

## Check the results

```sql
SELECT Name, Status, SucceedTaskCount, FailedTaskCount, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = 'gcs_once_job';

SELECT * FROM gcs_history ORDER BY event_id;
```

After two successful batches the job enters `FINISHED`. The table contains four rows with event IDs `11`, `12`, `31`, and `32`. Adding `004.csv` after completion leaves the table unchanged.

## Backfill without duplicating rows

Use a separate prefix containing only the missing files. Do not set `offset` for `ONE_TIME`. Starting another job on the same prefix can import the same rows again. To keep waiting for new files, use [ordered ingestion](./continuous-load-gcs-ordered.md).

See [one-time ingestion parameters](./continuous-load-s3-one-time.md#parameters) for batch size limits. If a job does not finish, inspect `ErrorMsg` and check that all source files are readable and match the CSV schema.
