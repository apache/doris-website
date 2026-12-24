---
{
    "title": "Continuous Load Overview",
    "language": "en",
    "sidebar_label": "Overview",
    "description": "Compare Doris Streaming Job modes for MySQL, PostgreSQL, OceanBase, S3, Google Cloud Storage, and Azure Blob Storage. Learn how to monitor and manage jobs.",
    "keywords": [
        "Doris continuous load",
        "Streaming Job",
        "MySQL real-time sync",
        "PostgreSQL real-time sync",
        "OceanBase real-time sync",
        "S3 continuous load",
        "Google Cloud Storage",
        "Azure Blob Storage",
        "SQL Mapping Sync",
        "Auto Table Creation Sync",
        "exactly-once",
        "at-least-once",
        "autoResume"
    ]
}
---

:::caution Experimental feature

Doris continuous load is experimental and supported starting with Doris 4.1.5.

:::

<!-- Knowledge type: Feature overview + architecture selection decision -->
<!-- Applicable scenarios: Real-time data ingestion selection / continuous load operations -->

Doris supports continuously loading data from multiple data sources into Doris tables through **Streaming Job**. After a Job is submitted, Doris keeps the load job running, reading data from the source in real time and writing it into the Doris table.

This document helps you answer the following questions:

- Which data sources and sync modes does continuous load support?
- How do you choose between SQL Mapping Sync and Auto Table Creation Sync?
- How do job states transition, and how does automatic recovery work?
- How do you view, pause, resume, and delete load jobs in daily operations?
- How do you [monitor job status and backlog](#monitoring-metrics)?
- What are the common FE and Job configuration parameters?

## Supported Data Sources and Sync Modes

Continuous load supports the following data sources and sync modes. S3 notification and one-time ingestion are supported starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series.

| Data Source | Supported Versions | SQL Mapping Sync                                                  | Auto Table Creation Sync                                                | Configuration Guide                                                                                                                       |
| :---------- | :----------------- | :---------------------------------------------------------------- | :---------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| MySQL       | 5.6, 5.7, 8.0.x    | [MySQL CDC with SQL Mapping](./continuous-load-mysql-table.md)    | [MySQL CDC with Auto Table Creation](./continuous-load-mysql-database.md) | [Generic MySQL](./prerequisites/generic-mysql.md) · [Amazon RDS MySQL](./prerequisites/amazon-rds-mysql.md) · [Amazon Aurora MySQL](./prerequisites/amazon-aurora-mysql.md) · [Azure MySQL](./prerequisites/azure-mysql.md) · [Google Cloud SQL for MySQL](./prerequisites/cloud-sql-mysql.md) |
| PostgreSQL  | 14, 15, 16, 17     | [PostgreSQL CDC with SQL Mapping](./continuous-load-postgresql-table.md) | [PostgreSQL CDC with Auto Table Creation](./continuous-load-postgresql-database.md) | [Generic PostgreSQL](./prerequisites/generic-postgresql.md) · [Amazon RDS PostgreSQL](./prerequisites/amazon-rds-postgresql.md) · [Amazon Aurora PostgreSQL](./prerequisites/amazon-aurora-postgresql.md) · [Azure PostgreSQL](./prerequisites/azure-postgresql.md) · [Google Cloud SQL for PostgreSQL](./prerequisites/cloud-sql-postgresql.md) |
| OceanBase   | MySQL compatibility mode | -                                                           | [OceanBase CDC with Auto Table Creation](./continuous-load-oceanbase-database.md) | -                                                                                                                                         |
| S3          | -                  | [S3 Continuous Load](./continuous-load-s3.md)                     | -                                                                       | -                                                                                                                                         |
| Google Cloud Storage | - | [Ordered ingestion](./continuous-load-gcs-ordered.md) · [One-time ingestion](./continuous-load-gcs-one-time.md) | - | [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) |
| Azure Blob Storage | Doris 4.2.0+ | [Ordered ingestion](./continuous-load-azure-ordered.md) · [One-time ingestion](./continuous-load-azure-one-time.md) | - | [Azure Blob connection settings](../../../../lakehouse/storages/azure-blob.md) |

For how upstream column types map to Doris types, see Data Type Mapping for [MySQL](./data-type-mapping-mysql.md), [PostgreSQL](./data-type-mapping-postgresql.md), and [OceanBase](./data-type-mapping-oceanbase.md).

## How to Choose a Sync Method

<!-- Knowledge type: Architecture selection decision -->

SQL Mapping Sync and Auto Table Creation Sync are two continuous load methods with **completely different underlying mechanisms**, not a difference in "number of tables." **Auto Table Creation Sync also supports syncing only a single table through `include_tables`**, so the choice should be based on capability requirements.

### Capability Comparison

| Capability         | SQL Mapping Sync                                                | Auto Table Creation Sync                           |
| :----------------- | :-------------------------------------------------------------- | :------------------------------------------------- |
| Underlying mechanism | Job + TVF (`INSERT INTO tbl SELECT * FROM tvf()`)             | Job + native whole-database DDL (`FROM src TO DATABASE db`) |
| Target level       | An existing Doris table                                         | A Doris database container                         |
| Sync scope         | A single table                                                  | One to multiple tables to the entire database (controlled by `include_tables`) |
| Automatic table creation | Tables must be pre-created                                | Primary key tables are created automatically on first sync |
| SQL flexibility    | Supports column mapping, filtering, and transformation (SELECT clause) | Supports target table renaming and exclusion of non-key columns; does not support SQL expressions, row filtering, or data transformation |
| Semantic guarantee | exactly-once                                                    | at-least-once                                      |
| Required privileges | Load                                                           | Load + Create (when creating tables automatically) |
| Typical scenarios  | Real-time sync that requires SQL expressions, type conversion, or conditional filtering | Mirror replication of an entire database or a group of tables, allowing simple target table renaming or column pruning |

### Selection Recommendations

- **You need to apply SQL processing to the data, or you have strict requirements for exactly-once semantics** -> choose **SQL Mapping Sync**
- **You want Doris to create tables automatically and sync a group of tables with one configuration** -> choose **Auto Table Creation Sync**
- **The data source is OceanBase** -> currently, only Auto Table Creation Sync in MySQL compatibility mode is supported
- **The data source is S3 object storage** -> only SQL Mapping Sync is supported (using the S3 TVF)
- **Google Cloud Storage and Azure Blob Storage** support ordered ingestion when object names increase in lexicographical order. Use one-time ingestion for a fixed set of files or a backfill. Neither source supports notification ingestion.

## Job State Transitions

<!-- Knowledge type: Runtime mechanism -->

A Streaming Job transitions between the following states during execution. **SQL Mapping Sync and Auto Table Creation Sync follow the same state machine**:

![job-state-flow](/images/next/data-operate/streaming-job/job-state-flow.jpg)

### State Descriptions

| State        | Meaning                                                                                                                  |
| :----------- | :----------------------------------------------------------------------------------------------------------------------- |
| **PENDING**  | The job has been created but has not yet scheduled any subtasks; it is waiting for the next scheduling round to create a `StreamingTask`. |
| **RUNNING**  | A subtask has been spawned and is executing, reading incremental data from the source and writing it into Doris.         |
| **FINISHED** | The source has been fully consumed and the job is terminated. A `ONE_TIME` job finishes after the last batch commits. `ORDERED_LIST` and `NOTIFICATION` jobs keep running when no new files are available. |
| **PAUSED**   | A subtask failed, the job is automatically paused, and `failReason` is recorded. You can check the cause through the `ErrorMsg` field of `select * from jobs(...)`. |

### Automatic Recovery (autoResume)

After a job enters `PAUSED`, the scheduler periodically tries to recover it using an **exponential backoff strategy**. On recovery, the job returns to `PENDING` and continues to create subtasks. **No manual intervention is required: transient failures (network jitter, brief upstream unavailability, and so on) are absorbed automatically.**

Since 4.1.6 / 4.2.0, when Doris detects an unsupported schema change, the job pauses with `[SCHEMA_CHANGE_UNSUPPORTED]` and **is not resumed automatically**. Check and prepare a compatible target table first, and then run `RESUME JOB` manually to accept the changes of this round.

Use the appropriate command for each scenario:

- **Resume immediately, or start manually after troubleshooting**: use [`RESUME JOB`](#resume-a-load-job)
- **Stop completely and no longer schedule**: use [`PAUSE JOB`](#pause-a-load-job) (a manually paused job is not woken up by autoResume) or [`DROP JOB`](#delete-a-load-job)

### CDC task identity and failure handling {#cdc-task-identity-and-failure-handling}

Since 4.1.5, Streaming CDC uses the job creator's Doris identity for writes, table metadata queries, and schema changes, instead of a fixed administrator identity. The creator needs `LOAD` on the target tables, `CREATE` for automatic table creation, and the corresponding `ALTER` and table visibility privileges for schema synchronization. Revoking privileges during execution also affects subsequent tasks. Check grants for the creator recorded in the job.

Failed Streaming INSERT tasks based on `cdc_stream()` do not enter the ordinary task retry flow. Inspect the errors in `jobs()` and `tasks()`, fix source or privilege problems, and resume according to the job state. Do not assume that a failed task is automatically replayed.

## Common Operations

<!-- Knowledge type: Operational steps -->

### View Load Status

Query all Streaming-type Insert Jobs:

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

Result columns:

| Column            | Description                                                              |
| ----------------- | ------------------------------------------------------------------------ |
| ID                | Job ID                                                                   |
| NAME              | Job name                                                                 |
| Definer           | Job definer                                                              |
| ExecuteType       | Job scheduling type: *ONE_TIME/RECURRING/STREAMING/MANUAL*               |
| RecurringStrategy | Recurring strategy. Used by regular Insert. Empty when ExecuteType=Streaming |
| Status            | Job status                                                               |
| ExecuteSql        | The Insert SQL statement of the Job                                      |
| CreateTime        | Job creation time                                                        |
| SucceedTaskCount  | Number of successful tasks                                               |
| FailedTaskCount   | Number of failed tasks                                                   |
| CanceledTaskCount | Number of canceled tasks                                                 |
| Comment           | Job comment                                                              |
| Properties        | Job properties                                                           |
| CurrentOffset     | The offset that the Job has finished processing. Only set when ExecuteType=Streaming |
| EndOffset         | The latest observed source position. Only set when `ExecuteType=STREAMING`. In S3 notification mode, `fileName` identifies a batch position and `lagMessages` estimates the visible SQS backlog. |
| LoadStatistic     | Job statistics                                                           |
| ErrorMsg          | Error message of the Job                                                 |
| JobRuntimeMsg     | Runtime hints of the Job                                                 |
| LagBytes          | Number of backlog bytes in the source log (MySQL / OceanBase binlog or PostgreSQL WAL). `-1` means the value is currently unavailable, for example for an S3 data source or during the full snapshot phase. |
| LastSourceEventTimestamp | Timestamp (in Unix seconds) of the latest source event recorded in the committed offset. Empty when unavailable. |
| LastTaskSuccessTime | Time when the most recent Task completed successfully                  |

### View Task Status

Query all subtasks under a Job by Job ID:

```sql
select * from tasks("type"="insert") where jobId='<job_id>';
```

Result columns:

| Column        | Description                                                          |
| ------------- | -------------------------------------------------------------------- |
| TaskId        | Task ID                                                              |
| JobID         | JobID                                                                |
| JobName       | Job name                                                             |
| Label         | The label used by the Task for loading                               |
| Status        | Task status                                                          |
| ErrorMsg      | Task failure message                                                 |
| CreateTime    | Task creation time                                                   |
| StartTime     | Task start time                                                      |
| FinishTime    | Task finish time                                                     |
| LoadStatistic | Task statistics                                                      |
| User          | Task executor                                                        |
| RunningOffset | Offset information currently being synced by the task. Only set when Job.ExecuteType=Streaming |

### Pause a Load Job

Manually pause the specified job (a paused job is not woken up by autoResume):

```sql
PAUSE JOB WHERE jobname = <job_name>;
```

### Resume a Load Job

Resume a job that is in the `PAUSED` state:

```sql
RESUME JOB WHERE jobName = <job_name>;
```

### Change the tables in a CDC job {#change-include-tables}

Since 4.2.0, you can pause a MySQL, PostgreSQL, or OceanBase Auto Table Creation Sync job and use [ALTER JOB](../../../../sql-manual/sql-statements/job/ALTER-JOB.md) to change `include_tables` without recreating the job. This changes which source tables the job syncs. For column additions or drops, see the Schema Change guide for your data source. SQL Mapping Sync jobs that use the CDC Stream TVF cannot switch tables this way.

:::caution Specify the complete list of tables

`include_tables` must be a nonempty, comma-separated string. List **every table to sync after the change**, including the tables you want to keep. Do not insert spaces after commas. Even if the job originally synced the entire database, it syncs only the listed tables once you supply an explicit list. An empty string cannot restore whole-database sync.

:::

#### Add a table

This example uses `multi_table_sync` from the [MySQL quick start](./continuous-load-mysql-database.md#quick-start). The job already syncs `user_info` and `order_info`. To add `payment_info`, first create it with a primary key in the same source database. Make sure the source account can read the table and its changes. You need the `LOAD` privilege on the target database and permission to create tables if Doris needs to create a target table.

1. **Confirm that the job has committed an incremental offset.** If the job starts with a full snapshot, wait for it to finish and for incremental sync to start. Insert a test row in a source table and verify that the change reaches Doris and `CurrentOffset` advances. For MySQL, check the binlog file and position. Rows in the target table alone do not prove that the offset has been committed.

   ```sql
   SELECT Name, Status, CurrentOffset, ErrorMsg
   FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   ```

2. **Pause the job and wait for running tasks to finish.** The first query should return `PAUSED` and the second should return `0`.

   ```sql
   PAUSE JOB WHERE jobname = 'multi_table_sync';
   SELECT Status FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   SELECT COUNT(*) FROM tasks("type" = "insert")
   WHERE JobName = 'multi_table_sync' AND Status = 'RUNNING';
   ```

3. **Submit the new list and resume the job.** Use the same source type and target database as the original job.

   ```sql
   ALTER JOB multi_table_sync
   FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
   TO DATABASE target_test_db;

   RESUME JOB WHERE jobname = 'multi_table_sync';
   ```

4. **Verify the result.** Run the query from step 1 again to check the job status and offset. Doris takes a full snapshot of the new table only. Even if you created the job with `offset="latest"`, the snapshot includes existing rows in the new table. When incremental sync resumes, insert test rows in the new table and a retained table, then check the corresponding rows in Doris.

#### Remove and re-add a table

To stop syncing `order_info`, wait for incremental sync to resume, then repeat step 2. After confirming that the job is paused, run the following statements.

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

Doris keeps the target table and its existing data but stops syncing changes to `order_info`. If you re-add the table, Doris loads a new snapshot into the existing target table without clearing it first. Check for stale rows if any source rows were deleted while the table was excluded.

#### Restrictions and troubleshooting

- If you see `Cannot alter include_tables before an incremental offset is committed`, resume the original job. Wait for it to commit an incremental offset, then pause it again before changing the list. Retain the source logs long enough to cover the pause and the additional snapshot.
- You cannot change the table list and reset `offset` in the same statement. The job's `exclude_tables`, source database, schema, and per-table mappings remain fixed.
- Before incremental sync resumes, you can add more tables but cannot remove any tables added in the current round. Resubmitting the same set of tables preserves snapshot progress.
- For PostgreSQL, Doris adds any missing source tables to the default publication it manages. If you manage the publication yourself, add the new tables first. Doris only checks its coverage. Removing a table from the sync list does not remove it from the publication.

### Delete a Load Job

Permanently delete the specified job. After deletion, the job is no longer scheduled:

```sql
DROP JOB WHERE jobName = <job_name>;
```

## Monitoring Metrics

The master FE exposes job counts by state, per-job metrics, and FE-wide metrics at `/metrics`. For Prometheus scrape configuration, see [Monitoring and Alerting](../../../../admin-manual/maint-monitor/monitor-alert.md).

Before running this command, replace `fe_host` and `8030` with the host and HTTP port of the master FE.

```shell
curl -fsS http://fe_host:8030/metrics | grep -E '^doris_fe_(streaming_job_|job\{.*type="STREAMING_JOB")'
```

In this example, the S3 notification job `s3_event_job` has completed 8 tasks successfully and its SQS queue has approximately 12 visible messages.

```text
doris_fe_job{job="load", type="STREAMING_JOB", state="RUNNING"} 1
doris_fe_streaming_job_per_job_lag_messages{job_id="12345", job_name="s3_event_job"} 12
doris_fe_streaming_job_per_job_succeed_task_count{job_id="12345", job_name="s3_event_job"} 8
```

### Job States

`doris_fe_job{type="STREAMING_JOB"}` counts jobs by `state`. The `PAUSED` count includes jobs paused manually (`USER_PAUSED`) and jobs paused due to errors (`ABNORMAL_PAUSED`). Adding all three counts would double-count paused jobs.

Use the following PromQL expression to alert only on jobs paused due to errors. When the alert fires, check `ErrorMsg` for paused jobs in [`jobs()`](#view-load-status).

```text
doris_fe_job{type="STREAMING_JOB", state="ABNORMAL_PAUSED"} > 0
```

### Per-Job Metrics

Each gauge has `job_id` and `job_name` labels. If you drop a job and create another with the same name, use `job_id` to distinguish them.

| Metric | Description |
| --- | --- |
| `doris_fe_streaming_job_per_job_scanned_rows` | Total rows scanned. |
| `doris_fe_streaming_job_per_job_filtered_rows` | Total rows filtered out. |
| `doris_fe_streaming_job_per_job_load_bytes` | Total bytes loaded. |
| `doris_fe_streaming_job_per_job_succeed_task_count` | Total successful tasks. |
| `doris_fe_streaming_job_per_job_failed_task_count` | Total failed tasks. |
| `doris_fe_streaming_job_per_job_lag_bytes` | Last successfully observed CDC log backlog in bytes, corresponding to `LagBytes` in `jobs()`. A value of `-1` means no valid measurement is available, for example during a full snapshot or for S3 ingestion. |
| `doris_fe_streaming_job_per_job_lag_messages` | Only for [S3 notification ingestion](./continuous-load-s3-notification.md) starting with 4.1.6 / 4.2.0. Corresponds to `EndOffset.lagMessages`. The FE omits this metric when the visible SQS message count is unavailable. |
| `doris_fe_streaming_job_per_job_last_source_event_timestamp_seconds` | Source event time of the latest committed batch in Unix seconds. A value of `0` means unavailable. |
| `doris_fe_streaming_job_per_job_last_task_success_time_seconds` | Completion time of the last successful task in Unix seconds. A value of `0` means no successful task is recorded. |

To check whether a job has stalled, look for a growing backlog, then check the last successful task time and the failure count. The source event time can remain unchanged when the source is idle.

### FE-Wide Metrics

These counters aggregate all continuous load jobs on the FE and have no per-job labels.

| Metric | Description |
| --- | --- |
| `doris_fe_streaming_job_total_rows` | Total rows scanned. |
| `doris_fe_streaming_job_filter_rows` | Total rows filtered out. |
| `doris_fe_streaming_job_load_bytes` | Total bytes loaded. |
| `doris_fe_streaming_job_task_execute_count` | Total successful tasks. |
| `doris_fe_streaming_job_task_execute_time` | Total execution time of successful tasks in milliseconds. |
| `doris_fe_streaming_job_task_failed_count` | Total failed tasks. |
| `doris_fe_streaming_job_get_meta_count` | Total attempts to fetch source metadata, including failed attempts. |
| `doris_fe_streaming_job_get_meta_latency` | Total time spent fetching source metadata in milliseconds. |
| `doris_fe_streaming_job_get_meta_fail_count` | Number of source metadata fetch failures that paused a job. |

## Configure CDC drivers and snapshot parallelism

Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, you need the global `ADMIN` privilege to download a CDC JDBC driver from an HTTP or HTTPS URL. If you lack this privilege, use a driver preinstalled on the cluster.

In these versions, Auto Table Creation Sync (`FROM ... TO ...`) sets snapshot parallelism automatically based on the CPU core count of the BE running the task. Versions 4.1.6 and 4.2.0 divide the core count by two. The development version divides it by four. Both round down to a minimum of one. With the default limit, an 8-core BE can schedule four splits at once in 4.1.6 and 4.2.0, or two in the development version. To keep scheduling one split at a time, set `"snapshot_parallelism" = "1"` in the source properties. This change does not affect the CDC Stream TVF default for SQL Mapping Sync.

## Common Parameters

<!-- Knowledge type: Configuration parameters -->

### FE Configuration Parameters

| Parameter                            | Default | Description                                       |
| ------------------------------------ | ------- | ------------------------------------------------- |
| max_streaming_job_num                | 1024    | Maximum number of Streaming jobs                  |
| job_streaming_task_exec_thread_num   | 10      | Number of threads used to execute StreamingTask   |
| max_streaming_task_show_count        | 100    | Maximum number of StreamingTask execution records kept in memory |

### Job Common Load Configuration Parameters

Configure the following parameters through `CREATE JOB ... PROPERTIES (...)`. Unless otherwise specified, MySQL, PostgreSQL, and OceanBase continuous load jobs can use them.

| Parameter | Default | Description |
| --- | --- | --- |
| `max_interval` | `10` | Idle scheduling interval in seconds when no new upstream data is available. Only integers greater than or equal to 1 are accepted; unit suffixes such as `10s` are not supported. |
| `compute_group` | Current session or user default compute group | Supported only in compute-storage decoupled mode. Specifies the compute group in which the job runs. An explicitly configured value cannot be empty, and the user must have the USAGE privilege on the compute group. Job creation fails if this parameter is not set and neither the current session nor the user has an available default compute group. |
| `session.<variable_name>` | Default value of the corresponding session variable | Supported only in TVF mode. Sets a session variable for the Job's INSERT task, for example, `session.insert_max_filter_ratio`. The variable name and value must be valid Doris session variables. |

When used as a Job Property, `offset` does not set the initial position of a CDC job. When creating a job, set the initial position in the source parameters of `FROM MYSQL`, `FROM POSTGRES`, `FROM OCEANBASE`, or `cdc_stream(...)`. After pausing a CDC job, you can reset its position through `ALTER JOB ... PROPERTIES ("offset" = '<json_offset>')`. MySQL and OceanBase use `{"file":"binlog.000001","pos":"154"}`, and PostgreSQL uses `{"lsn":"12345678"}`. `ALTER JOB` accepts only exact JSON offsets.

## Limitations

<!-- Knowledge type: Limitations / unsupported boundaries -->

Sync scope, automatic table creation, and semantic guarantees (exactly-once / at-least-once) are described in [Capability Comparison](#capability-comparison). This section only lists the constraints and behaviors that are **not supported**.

### Primary Key Tables

Only upstream tables **with a primary key** can be synchronized (both sync methods). The corresponding Doris table is a **Unique Key** table — auto-created as such in Auto Table Creation Sync, or created by you in SQL Mapping Sync. Tables without a primary key are not supported.

### Schema Change (DDL)

DDL sync applies only to [Auto Table Creation Sync](#capability-comparison); SQL Mapping Sync does not sync DDL. By default, supported column additions and drops are synchronized automatically. Since 4.1.6 / 4.2.0, the job pauses when Doris detects an unsupported column or primary key change, and you must handle the change manually before resuming the job. If you maintain the target table schema yourself, you can disable schema synchronization with `schema_change_behavior=ignore`. Doris 4.1.5 skips unsupported changes and does not provide a parameter to disable schema synchronization.

For supported changes, configuration, and recovery steps, see Schema Change Sync for [MySQL](./schema-change-mysql.md), [PostgreSQL](./schema-change-postgresql.md), and [OceanBase](./schema-change-oceanbase.md).

## FAQ

<!-- Knowledge type: FAQ / troubleshooting -->

### How do I recover from an unsupported source schema change? {#recover-from-an-unsupported-source-schema-change}

Since 4.1.6 / 4.2.0, an auto table creation job can pause with `[SCHEMA_CHANGE_UNSUPPORTED]` and report `CANNOT_RESUME_ERR` when Doris cannot apply a source schema change automatically. This error does not trigger automatic recovery. Check the Doris target table and adjust it if needed, and then run [`RESUME JOB`](#resume-a-load-job) manually. For the detailed steps, see the recovery steps in Schema Change Sync for [MySQL](./schema-change-mysql.md#recovery-after-an-unsupported-change), [PostgreSQL](./schema-change-postgresql.md#recovery-after-an-unsupported-change), and [OceanBase](./schema-change-oceanbase.md#recovery-after-an-unsupported-change).

### MySQL Connection Error: Public Key Retrieval is not allowed

**Cause:** The configured MySQL user uses SHA256 password authentication, which requires the password to be transmitted over a protocol such as TLS.

**Solution 1:** Add the `allowPublicKeyRetrieval=true` parameter to the JDBC URL:

```text
jdbc:mysql://127.0.0.1:3306?allowPublicKeyRetrieval=true
```

**Solution 2:** Change the MySQL user's authentication method to `mysql_native_password`:

```sql
ALTER USER 'username'@'%' IDENTIFIED WITH mysql_native_password BY 'password';
FLUSH PRIVILEGES;
```
