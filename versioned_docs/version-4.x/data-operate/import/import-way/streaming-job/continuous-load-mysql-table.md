---
{
    "title": "MySQL CDC with SQL Mapping",
    "language": "en",
    "sidebar_label": "SQL Mapping Sync",
    "description": "How to continuously sync a single MySQL table to Doris with SQL Mapping (Job + CDC Stream TVF), supporting column mapping and data transformation.",
    "keywords": [
        "MySQL sync to Doris",
        "SQL Mapping Sync",
        "CDC Stream TVF",
        "Streaming Job",
        "Binlog incremental sync",
        "at-least-once",
        "Flink CDC",
        "INSERT INTO SELECT"
    ]
}
---

:::caution Experimental feature

Doris continuous load is experimental and supported starting with Doris 4.1.5.

:::

<!-- Knowledge type: Operation steps / Configuration parameters -->
<!-- Applicable scenario: Real-time sync of a single MySQL table to Doris with column mapping or data transformation -->

SQL Mapping Sync is implemented through Job + [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md), targeting an **existing** Doris table (`INSERT INTO tbl SELECT * FROM cdc_stream(...)`). With the expressive power of Doris SQL, you can perform column mapping, filtering, and data transformation in the sync pipeline. This is suitable for real-time sync scenarios that require data processing.

By integrating the read capability of [Flink CDC](https://github.com/apache/flink-cdc), Doris reads the change log (Binlog) from MySQL and completes **full + incremental** sync from source table to target table. If you want Doris to automatically create downstream tables and sync a group of tables on a per-database basis, see [MySQL CDC with Auto Table Creation](./continuous-load-mysql-database.md).

### Applicable Scenarios

- Continuous sync of a single MySQL table to Doris, where the target table schema is already planned
- Column pruning, column mapping, field renaming, or data transformation is required during the sync

### Prerequisites

| Item | Description |
| ------ | ---- |
| Doris version | 4.1.5 and above |
| Table type | Currently only **primary key tables** are supported as the target table |
| User privileges | `Load` privilege is required |
| MySQL configuration | Binlog must be enabled on the MySQL side. See the [Configuration Guide](./continuous-load-overview.md) |
| Semantic guarantee | Starting with 4.2.1, the default is at-least-once. |

## Quick Start

The following minimal runnable example demonstrates the complete flow: create job, then check status.

### Step 1: Create the Import Job

Replace `<sync-user>` and `<sync-password>` with the credentials of the sync account you created on the MySQL source. Omit the `@host` suffix from the username.

Use [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) to create a continuous import job:

```sql
CREATE JOB mysql_single_sync
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM cdc_stream(
    "type" = "mysql",
    "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
    "driver_url" = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "source_db",
    "table" = "source_table",
    "offset" = "initial"
)
```

### Step 2: Check the Import Status

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

### Step 3: Job Operations

For more general operations (pause, resume, delete, view tasks, and so on), see the [Continuous Import Overview](./continuous-load-overview.md).

## Parameter Reference

### Data Source Parameters

The MySQL data source parameters supported by CDC Stream TVF are as follows:

| Parameter             | Default | Description                                                                                                                                     |
| --------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| type                  | -       | Data source type. Set to `mysql`                                                                                                                |
| jdbc_url              | -       | MySQL JDBC connection string                                                                                                                    |
| driver_url            | -       | Path to the JDBC driver jar. Supports file name, local absolute path, and HTTP URL. See [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md) for details. Since 4.1.6 / 4.2.0, HTTP and HTTPS URLs require the global `ADMIN` privilege. If you lack this privilege, use a preinstalled driver. |
| driver_class          | -       | JDBC driver class name                                                                                                                          |
| user                  | -       | Username of the sync account on the source database. Omit the `@host` suffix.                                                                   |
| password              | -       | Password for the same sync account.                                                                                                             |
| database              | -       | Database name                                                                                                                                   |
| table                 | -       | Name of the table to sync                                                                                                                       |
| offset                | latest  | `latest`: incremental sync only; `initial`: full + incremental sync                                                                             |
| snapshot_split_size   | 40960    | Size of a split (in rows). During full sync, the table is divided into multiple splits for syncing                                              |
| snapshot_parallelism  | 1       | Parallelism during the full sync stage, that is, the maximum number of splits scheduled per Task                                                |
| `skip_snapshot_backfill` | `true` (since 4.2.1) | Whether to skip Binlog backfill during the snapshot. Set to `false` to enable backfill for exactly-once delivery. In compute-storage decoupled mode, commits can fail if backfill is enabled for too many splits. |

### Import Configuration Parameters

| Parameter | Default | Description                                                                                                                                                                  |
| --------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| session.* | None    | All session variables can be configured under `job_properties`. For import variables, see [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md#import-configuration-parameters) |

For more general parameters (such as `max_interval`), see the [Continuous Import Overview](./continuous-load-overview.md#common-parameters).

## FAQ

**Q1: What is the difference between SQL Mapping Sync and Auto Table Creation Sync?**

- SQL Mapping Sync: The target Doris table must be **created in advance**. Supports column mapping and data transformation, suitable for fine-grained processing scenarios.
- Auto Table Creation Sync: Doris **automatically creates** downstream tables and syncs as a whole on a per-database basis. See [MySQL CDC with Auto Table Creation](./continuous-load-mysql-database.md) for details.

**Q2: Are non-primary-key tables supported as the target table?**

Currently, **only primary key tables** are supported as the target table.

**Q3: How do I sync only incremental data without the historical full data?**

Set the `offset` parameter to `latest`. The job will skip the full sync stage and only sync Binlog incremental data.

**Q4: How do I optimize when full sync is too slow?**

You can adjust the following two parameters to improve throughput during the full sync stage:

- `snapshot_split_size`: Increase the number of rows per split.
- `snapshot_parallelism`: Increase the parallelism of splits scheduled per Task.

## Related Documents

- [Continuous Import Overview](./continuous-load-overview.md)
- [MySQL CDC with Auto Table Creation](./continuous-load-mysql-database.md)
- [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
- [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md)
