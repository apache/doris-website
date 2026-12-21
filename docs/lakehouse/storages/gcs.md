---
{
    "title": "Google Cloud Storage | Storages",
    "language": "en",
    "description": "Configure GCP IAM, service account impersonation, or HMAC keys to access Google Cloud Storage from the S3 TVF, S3 Load, and Storage Vaults in Doris.",
    "sidebar_label": "Google Cloud Storage"
}
---

# Google Cloud Storage

Since 4.2.0, Doris can use GCP IAM to access Google Cloud Storage (GCS). With Application Default Credentials (ADC) or the service account attached to a Compute Engine instance, you can omit keys from your SQL statements. Existing HMAC key configurations continue to work.

## Choose credentials {#gcp-iam}

| Access method | `gs.credential_provider_type` | Requirements |
| --- | --- | --- |
| Application Default Credentials | `DEFAULT` | The Doris process must have access to ADC. On a Google Cloud VM, ADC can use the attached service account. |
| Instance service account | `COMPUTE_ENGINE` | Each node that accesses GCS must be able to reach the Compute Engine metadata service to obtain credentials. |
| Service account impersonation | `DEFAULT` or `COMPUTE_ENGINE` | Also set `gs.impersonation_service_account`. The source identity must be allowed to obtain access tokens for the target service account, and the target account must have permission to access the objects. |
| Public objects | `ANONYMOUS` | The objects must allow anonymous access. You cannot use this mode with impersonation or Storage Vaults. |
| HMAC keys | Omit this property | Supply a matching access key and secret key. See [Loading data from GCS](../../data-operate/import/data-source/google-cloud-storage.md). |

## Quick start

Save the following two lines in a file named `events.csv` without a header. Upload it to `demo/events.csv` in an existing bucket. Replace `your-bucket` in the examples with your bucket name. Make sure that all participating FEs and BEs can obtain ADC and that their identities can read the object. Wildcard paths also require permission to list objects.

```text
1,login
2,logout
```

Use the [S3 table-valued function](../../sql-manual/sql-functions/table-valued-functions/s3.md) to verify the credentials and path.

```sql
SELECT id, event_name
FROM S3(
    "uri" = "gs://your-bucket/demo/events.csv",
    "provider" = "GCP",
    "gs.credential_provider_type" = "DEFAULT",
    "format" = "csv",
    "column_separator" = ",",
    "csv_schema" = "id:int;event_name:string"
)
ORDER BY id;
```

```text
+----+------------+
| id | event_name |
+----+------------+
|  1 | login      |
|  2 | logout     |
+----+------------+
```

## Authentication properties

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `provider` | String | Inferred from the URI or other settings | We recommend specifying `GCP` explicitly. The development version also accepts `GCS` as an alias. Other providers cannot use native GCP authentication. |
| `gs.credential_provider_type` | String | `DEFAULT` if no keys or other authentication method are specified | Optional. See [Choose credentials](#gcp-iam) for allowed values. If you set this property, omit HMAC keys, session tokens, AWS roles, external IDs, and AWS credential provider settings. |
| `gs.impersonation_service_account` | String | Empty | Optional. Specify the full email address of the service account to impersonate. If omitted, Doris uses the source identity directly. |
| `gs.endpoint` | String | `https://storage.googleapis.com` | Optional GCS endpoint. For native GCP OAuth, use a trusted GCS HTTPS endpoint on port 443 without a bucket name, path, or query string. For Storage Vaults, use `s3.endpoint`. |

## Load data by impersonating a service account

This example creates a table in the current Doris database and uses S3 Load to load the same file asynchronously. You need permission to create tables in the database and load data into the target table. Replace the bucket name and service account email address with your own values.

```sql
CREATE TABLE gcs_events (
    id INT,
    event_name STRING
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

LOAD LABEL gcs_events_demo
(
    DATA INFILE("gs://your-bucket/demo/events.csv")
    INTO TABLE gcs_events
    COLUMNS TERMINATED BY ","
    FORMAT AS "CSV"
    (id, event_name)
)
WITH S3
(
    "provider" = "GCP",
    "gs.endpoint" = "https://storage.googleapis.com",
    "gs.credential_provider_type" = "COMPUTE_ENGINE",
    "gs.impersonation_service_account" = "reader@your-project.iam.gserviceaccount.com"
);

SHOW LOAD WHERE LABEL = 'gcs_events_demo';
```

Wait for the load status to change to `FINISHED`, then run `SELECT * FROM gcs_events ORDER BY id;`. The query should return the same two rows as in the quick start. To impersonate the service account using ADC, change `gs.credential_provider_type` to `DEFAULT` and make sure the ADC identity can impersonate the target account.

## Limitations and troubleshooting

- Omitting access keys does not select anonymous access. To read public objects anonymously, set `gs.credential_provider_type` to `ANONYMOUS` and omit the impersonation account.
- If only some queries fail, check the credentials and network connectivity on the FEs and BEs that access GCS. For impersonation, check the source identity's permission to obtain tokens and the target identity's storage permissions separately.
- [Storage Vaults](../../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT.md) require permission to read, write, and delete objects. They do not support anonymous access. In compute-storage decoupled mode, make sure Meta Service and Recycler can also obtain the selected credentials when accessing storage.
- For an [Iceberg REST Catalog](../metastores/iceberg-rest.md), `iceberg.rest.security.type` controls authentication to the REST service and `gs.*` controls GCS file access. Check both sets of permissions.
