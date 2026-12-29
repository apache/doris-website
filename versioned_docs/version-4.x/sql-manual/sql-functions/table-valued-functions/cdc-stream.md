---
{
    "title": "CDC_STREAM | Table Valued Functions",
    "language": "en",
    "description": "The CDC Stream table-valued-function (TVF) enables users to read change data from relational databases (such as MySQL, PostgreSQL) via CDC, supporting full and incremental synchronization.",
    "sidebar_label": "CDC_STREAM"
}
---

# CDC_STREAM

## Description

The CDC Stream table-valued-function (TVF) enables users to read change data from relational databases (such as MySQL, PostgreSQL) via CDC. By integrating [Flink CDC](https://github.com/apache/flink-cdc) reading capabilities, it supports full and incremental data synchronization.

It is typically used with `CREATE JOB ON STREAMING` to achieve continuous single-table data synchronization with SQL mapping. For detailed usage, see [MySQL CDC with SQL Mapping](../../../data-operate/import/import-way/streaming-job/continuous-load-mysql-table.md) and [PostgreSQL CDC with SQL Mapping](../../../data-operate/import/import-way/streaming-job/continuous-load-postgresql-table.md).

## Syntax

```sql
cdc_stream(
    "type" = "<source_type>",
    "jdbc_url" = "<jdbc_url>",
    "driver_url" = "<driver_url>",
    "driver_class" = "<driver_class>",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "<database>",
    "table" = "<table>"
    [, "<optional_property_key>" = "<optional_property_value>" [, ...] ]
)
```

## Required Parameters

| Parameter      | Description                                                  |
|----------------|--------------------------------------------------------------|
| `type`         | Data source type, currently supports `mysql` and `postgres`  |
| `jdbc_url`     | JDBC connection string, e.g. `jdbc:mysql://127.0.0.1:3306` or `jdbc:postgresql://127.0.0.1:5432/postgres` |
| `driver_url`   | JDBC driver jar path                                         |
| `driver_class` | JDBC driver class name. `com.mysql.cj.jdbc.Driver` for MySQL, `org.postgresql.Driver` for PostgreSQL |
| `user`         | Username of the sync account on the source database. For MySQL, omit the `@host` suffix. |
| `password`     | Password for the same sync account.                          |
| `database`     | Database name                                                |
| `table`        | Table name to synchronize                                    |

## Optional Parameters

| Parameter              | Default | Description                                                  |
|------------------------|---------|--------------------------------------------------------------|
| `schema`               | -       | Schema name, required for PostgreSQL                         |
| `offset`               | latest  | `latest`: incremental only; `initial`: full + incremental; also supports `snapshot`, `earliest` (MySQL only), or a JSON binlog/LSN position |
| `snapshot_split_size`  | 40960 (8096 before 4.1.4)    | Split size (in rows). During full sync, the table is divided into multiple splits |
| `snapshot_parallelism` | 1       | Parallelism during full sync phase, i.e., max splits per task |
| `skip_snapshot_backfill` | `true` (`false` before 4.2.1) | Whether to skip change log backfill during the snapshot. Set to `false` to enable backfill for exactly-once delivery. |

## Notes

1. CDC Stream TVF is typically used with `CREATE JOB ON STREAMING` and is not recommended for use in regular queries.
2. When using the MySQL type, Binlog must be enabled on MySQL (`binlog_format=ROW`).
3. When using the PostgreSQL type, logical replication must be enabled (`wal_level=logical`).
4. Starting with 4.2.1, SQL Mapping Sync skips snapshot backfill by default and provides at-least-once delivery. The job may replay changes made during the snapshot when it switches to incremental sync. In compute-storage decoupled mode, enabling backfill for a large number of splits can cause commits to fail if the combined offsets exceed the metadata size limit.

Since 4.1.5, when used with a Streaming Job, CDC operations check Doris privileges as the job creator, and failed tasks do not use the ordinary automatic task retry path. See [Continuous Load Identity and Failure Handling](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md#cdc-task-identity-and-failure-handling).

## Examples

- Continuously synchronize a single table from MySQL

  ```sql
  CREATE JOB mysql_cdc_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table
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

- Continuously synchronize a single table from PostgreSQL

  ```sql
  CREATE JOB pg_cdc_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table
  SELECT * FROM cdc_stream(
      "type" = "postgres",
      "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
      "driver_url" = "postgresql-42.5.1.jar",
      "driver_class" = "org.postgresql.Driver",
      "user" = "<sync-user>",
      "password" = "<sync-password>",
      "database" = "postgres",
      "schema" = "public",
      "table" = "source_table",
      "offset" = "initial"
  )
  ```

- Incremental sync only (skip full snapshot)

  ```sql
  CREATE JOB mysql_incremental_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table
  SELECT * FROM cdc_stream(
      "type" = "mysql",
      "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
      "driver_url" = "mysql-connector-java-8.0.25.jar",
      "driver_class" = "com.mysql.cj.jdbc.Driver",
      "user" = "<sync-user>",
      "password" = "<sync-password>",
      "database" = "source_db",
      "table" = "source_table",
      "offset" = "latest"
  )
  ```

- Column mapping and data transformation

  ```sql
  CREATE JOB mysql_cdc_transform_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table (id, name, age)
  SELECT id, name, cast(age as INT) as age
  FROM cdc_stream(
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
