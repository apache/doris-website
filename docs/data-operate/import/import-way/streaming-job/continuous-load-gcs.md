---
{
    "title": "Google Cloud Storage ingestion overview",
    "sidebar_label": "Overview",
    "pagination_next": "data-operate/import/import-way/streaming-job/continuous-load-gcs-ordered",
    "language": "en",
    "description": "Choose ordered or one-time ingestion from Google Cloud Storage into Doris. Set up GCP IAM and verify bucket access with the S3 table-valued function.",
    "keywords": [
        "Google Cloud Storage",
        "GCS",
        "Streaming Job",
        "Overview"
    ]
}
---

:::caution Experimental feature

Continuous load is experimental. The GCP IAM examples on this page require Doris 4.2.0 or later.

:::

Use a Streaming Job to load files from Google Cloud Storage (GCS) into an existing Doris table. The job reads `gs://` paths with the [S3 table-valued function](../../../../sql-manual/sql-functions/table-valued-functions/s3.md) and commits each batch separately.

## Choose an ingestion mode

| Use case | Mode | After the last batch |
| --- | --- | --- |
| Continuous ingestion in lexicographical object name order | [Ordered ingestion](./continuous-load-gcs-ordered.md) (`ORDERED_LIST`, default) | Waits for new files |
| Initial load or backfill of a fixed file set | [One-time ingestion](./continuous-load-gcs-one-time.md) (`ONE_TIME`) | Enters `FINISHED` |

GCS jobs do not support `NOTIFICATION`. If a file arrives behind the ordered job's cursor, copy it to a separate prefix and use a one-time job to load it.

## Prepare access

1. Configure [Application Default Credentials (ADC)](../../../../lakehouse/storages/gcs.md#gcp-iam) for every FE and BE that accesses GCS. On Compute Engine, ADC can use an attached service account. If you use a credential file, set `GOOGLE_APPLICATION_CREDENTIALS` to its local path in each process's startup environment. Keep credentials out of SQL.
2. Grant the identity `storage.objects.list` and `storage.objects.get` on the source bucket. The [Storage Object Viewer](https://cloud.google.com/storage/docs/access-control/iam-roles) role (`roles/storage.objectViewer`) includes both. Ensure the nodes can reach GCS and obtain credentials.
3. Select a Doris database. The job creator needs `LOAD` on the target table and `CREATE` to create it. Use `SELECT` to verify the results.

## Verify access

Replace `your-bucket` with your bucket name. Upload a non-empty, headerless CSV file to `events/001.csv` with these two rows.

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

With only `001.csv` under `events/`, the query returns the two rows above. The wildcard checks both listing and reading. For a 403 error, check the credentials of the FE and BE processes and their bucket permissions. If the query finds no files, check the prefix, suffix, and file size.

See [GCS import methods](../../data-source/google-cloud-storage.md) to compare Streaming Job, S3 Load, and direct TVF queries.
