---
{
    "title": "ALTER JOB",
    "language": "en",
    "description": "Use ALTER JOB to modify a paused Streaming Job, update its properties or INSERT statement, change the CDC table list, or reset S3 and CDC offsets."
}
---

## Description

Modifies the runtime properties, INSERT statement, or Auto Table Creation Sync configuration of a Streaming Job. The job must be in the `PAUSED` state. Since 4.2.0, you can also add or remove tables in Auto Table Creation Sync jobs by changing `include_tables`.

## Syntax

```sql
ALTER JOB <job_name>
[
    PROPERTIES (<job_property>[, ...])
]
[
    <Insert_Command>
    | FROM <source_type> [(<source_property>[, ...])]
      TO DATABASE <target_db> [(<target_property>[, ...])]
]
```

## Required Parameters

Specify at least one of `PROPERTIES`, a new INSERT statement, or a `FROM ... TO DATABASE` clause.

**1. `<job_name>`**
> The name of the job to modify.

## Optional parameters

**1. `<job_property>`**
> Modifies job properties such as `max_interval`, `compute_group`, or `session.*`, or resets a CDC position through a JSON `offset`.

**2. `<Insert_Command>`**
> Supply the full INSERT statement to change TVF properties. Keep the SQL outside those properties and `session.sql_mode` unchanged. Do not use the `DO` keyword in `ALTER JOB`.

**3. `<source_property>` and `<target_property>`**
> Modify source or target properties for Auto Table Creation Sync. The source type and target database must stay the same.

:::note
Auto Table Creation Sync does not allow changes to `jdbc_url`, `database`, `schema`, `exclude_tables`, the source-side `offset`, per-table mappings, `slot_name`, or `publication_name`. To reset a CDC position, use the job property `offset`.

For the CDC Stream TVF, the target table, TVF type, `type`, `jdbc_url`, `database`, `schema`, `table`, `snapshot_split_key`, `slot_name`, and `publication_name` must stay the same. You can use the INSERT statement to rotate credentials or change drivers and other mutable properties.

Starting with 4.2.1, you cannot set `skip_snapshot_backfill` to `false` while a CDC Stream TVF job uses previously committed compact snapshot progress.
:::

You can modify the following source properties after pausing a job.

| Property | Applicable modes | Effect |
| --- | --- | --- |
| `schema_change_behavior` | Auto Table Creation Sync | `evolve` applies supported column changes and pauses on unsupported changes. `ignore` disables schema sync. Switching back to `evolve` does not replay skipped changes. |
| `snapshot_parallelism` | Auto Table Creation Sync and CDC Stream TVF | Sets how many splits subsequent snapshot tasks can schedule. For MySQL and OceanBase, the `server_id` range must cover the new parallelism. |
| `snapshot_split_size` | Auto Table Creation Sync and CDC Stream TVF | Affects newly generated splits only. Persisted split boundaries stay the same. |
| `include_tables` | Auto Table Creation Sync | Since 4.2.0, you can submit a complete list of tables after the job commits an incremental offset. See [Add a CDC table](#add-a-cdc-table). |

`include_tables` must be a nonempty, comma-separated string listing all tables to sync after the change. Omit it to keep the current set of tables. You cannot reset the offset in the same statement. Before 4.2.0, `ALTER JOB` cannot change the list of tables.

For S3 jobs, `s3.ingestion_mode`, `s3.event.source`, `s3.sqs.queue_url`, and the S3 URI cannot change after job creation. The `ONE_TIME` and `NOTIFICATION` modes also prohibit changing `offset`. See [S3 ingestion](../../../data-operate/import/import-way/streaming-job/continuous-load-s3.md).

## Access Control Requirements

The user executing this SQL command must have at least the following privileges:

| Privilege | Object | Job Type | Notes |
|:--------------|:-----------|:------------------------|:------------------------|
| LOAD_PRIV | Database (DB) | Streaming | Supports **LOAD** privileges to perform this operation |

## Examples

- Modify the session variable of my_job

   ```sql
    ALTER JOB my_job
    PROPERTIES(
    "session.insert_max_filter_ratio"="0.5" 
    );
    ```
- Modify the SQL statement for my_job

   ```sql
    ALTER JOB my_job
    INSERT INTO db1.tbl1 
    SELECT * FROM S3
    (
        "uri" = "s3://bucket/*.csv",
        "s3.access_key" = "<s3_access_key>",
        "s3.secret_key" = "<s3_secret_key>",
        "s3.region" = "<s3_region>",
        "s3.endpoint" = "<s3_endpoint>",
        "format" = "<format>"
    );
    ```  

- Simultaneously modify the Properties and SQL statements of my_job.

    ```sql
    ALTER JOB my_job
    PROPERTIES(
    "session.insert_max_filter_ratio"="0.5" 
    )
    INSERT INTO db1.tbl1 
    select * from S3(
        "uri" = "s3://bucket/*.csv",
        "s3.access_key" = "<s3_access_key>",
        "s3.secret_key" = "<s3_secret_key>",
        "s3.region" = "<s3_region>",
        "s3.endpoint" = "<s3_endpoint>",
        "format" = "<format>"
    );
    ``` 

- Modify the synchronization progress of the S3 job my_job

```sql
ALTER JOB my_job
PROPERTIES(
    'offset' = '{"fileName":"regression/load/data/example_0.csv"}'
);
```

- Reset a MySQL CDC job to an exact Binlog offset

```sql
ALTER JOB mysql_cdc_job
PROPERTIES (
    "offset" = '{"file":"binlog.000001","pos":"154"}'
);
```

- Reset a PostgreSQL CDC job to an exact LSN

```sql
ALTER JOB pg_cdc_job
PROPERTIES (
    "offset" = '{"lsn":"12345678"}'
);
```

A CDC position can be modified only while the job is in the `PAUSED` state. The `offset` property accepts only an exact JSON offset in the formats shown above; it does not accept `initial`, `snapshot`, `earliest`, or `latest`.

- Change how a MySQL Auto Table Creation Sync job handles schema changes and schedules subsequent snapshots

```sql
PAUSE JOB WHERE jobname = 'multi_table_sync';
ALTER JOB multi_table_sync
FROM MYSQL (
    "schema_change_behavior" = "ignore",
    "snapshot_parallelism" = "4",
    "snapshot_split_size" = "81920",
    "server_id" = "5400-5403"
)
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

Subsequent column changes no longer update the target schema automatically. Future snapshot tasks use the new parallelism, and newly generated splits use the new size. Existing splits stay the same. Maintain a compatible target schema manually. For PostgreSQL or OceanBase, use `FROM POSTGRES` or `FROM OCEANBASE` to change `schema_change_behavior`, `snapshot_parallelism`, and `snapshot_split_size`.

### Add a CDC table

The MySQL job `multi_table_sync` has committed an incremental offset and writes to `target_test_db`. Pause the job and confirm that its status is `PAUSED` and no tasks are running. Then add `payment_info` to the original list.

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

Doris takes a snapshot of the new table and continues syncing existing tables from the committed incremental offset. To remove a table, submit the complete list without that table. Doris keeps the target table. You cannot remove a newly added table until incremental sync resumes. See [Change the tables in a CDC job](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md#change-include-tables) for detailed steps and troubleshooting.
