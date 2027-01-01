---
{
    "title": "Google Cloud SQL for MySQL",
    "language": "en",
    "description": "Prepare Google Cloud SQL for MySQL for Doris continuous load.",
    "keywords": [
        "Google Cloud SQL for MySQL",
        "Doris continuous load",
        "binlog_row_image",
        "CDC"
    ]
}
---

:::caution Experimental feature

Doris continuous load is experimental and supported starting with Doris 4.1.5.

:::

<!-- Knowledge type: Procedure / Configuration parameters -->
<!-- Applicable scenario: Pre-deployment check / Environment configuration -->

Prepare a Google Cloud SQL for MySQL primary instance for Doris continuous load. Doris can read a snapshot and then stream changes from the binary log (binlog), or stream changes only.

## Prerequisite Checklist

| Check | Requirement |
| --- | --- |
| Binlog | `log_bin = ON`, `binlog_format = ROW`, and `binlog_row_image = FULL` |
| Partial JSON updates (MySQL 8.0.3 and later) | `binlog_row_value_options = ''` (empty string, default) |
| Binlog transaction compression (MySQL 8.0.20 and later) | `binlog_transaction_compression = OFF` (default) |
| Binlog retention | We recommend at least 72 hours (3 days). Allow enough time to cover the longest expected outage plus replication lag. |
| Sync user | `SELECT` on the source database and global `REPLICATION SLAVE` and `REPLICATION CLIENT` privileges |
| Source tables | Each table to sync has a primary key |
| Network | Both the Doris FE and the CDC Client on the BE can reach the instance. The default port is `3306`. |

For private IP, check routing to the instance. For direct public IP connections, allow only the required outbound IPs under **Connections > Networking > Authorized networks**. Configure clients to meet the instance’s encryption requirements.

## Step 1: Check the Binlog Settings

Check the binlog settings on the primary. If all applicable binlog settings match the checklist, go to Step 3 to check retention.

```sql
SHOW GLOBAL VARIABLES WHERE Variable_name IN (
    'log_bin', 'binlog_format', 'binlog_row_image',
    'binlog_row_value_options', 'binlog_transaction_compression',
    'binlog_expire_logs_seconds', 'expire_logs_days'
);
SHOW SESSION VARIABLES WHERE Variable_name IN (
    'binlog_format', 'binlog_row_image',
    'binlog_row_value_options', 'binlog_transaction_compression'
);
```

Doris continuous load may silently skip unsupported binlog events such as compressed transactions and partial JSON updates. With `PARTIAL_JSON` enabled, MySQL can log just the changes to a JSON value even when `binlog_row_image = FULL`.

Keep both options at their MySQL defaults globally and in all writer sessions. Run `SHOW SESSION VARIABLES` on each writer connection to check its settings. Older MySQL versions omit variables they do not support.

## Step 2: Enable Binary Logging

On a Cloud SQL for MySQL primary, point-in-time recovery (PITR) controls binary logging. Disabling PITR prevents Doris from streaming further changes from the binlog. If `log_bin = ON`, skip the PITR setup.

If `log_bin = OFF`, schedule a maintenance window. Enabling PITR on an existing instance restarts it.

1. In the Google Cloud console, open **Cloud SQL > Instances**, select the primary, and click **Edit**.
2. Expand **Data Protection** and enable automated backups. Expand **Advanced options** if shown.
3. Select **Enable point-in-time recovery**, set **Days of logs**, and save.

![Cloud SQL PITR and row image settings with expected MySQL binlog values](/images/next/data-operate/streaming-job/cloud-sql-mysql.svg)

Once the instance is running, reconnect and repeat the queries in Step 1. If `binlog_row_image` differs from `FULL`, set it to `full` under **Flags** and save. Reconnect writers and verify that the session value is `FULL`.

## Step 3: Configure Binlog Retention

With PITR enabled, Cloud SQL keeps binlogs on the instance disk for the shorter of the **PITR log retention period** and the **binlog expiration period**. For example, if PITR retains logs for seven days but `binlog_expire_logs_seconds` uses its default of `86400` (one day), Doris typically has access to only one day of binlogs.

We recommend retaining binlogs for at least 72 hours. If the longest expected outage plus replication lag exceeds 72 hours, increase both settings accordingly.

1. Under **Data Protection**, set **Days of logs** to at least `3` days.
2. Under **Flags**, set `binlog_expire_logs_seconds` to at least `259200` seconds for MySQL 8.0 and later. For MySQL 5.7, set `expire_logs_days` to at least `3` days.

After saving, repeat the queries in Step 1 to verify the expiration setting for your MySQL version. Before resuming a job, run `SHOW BINARY LOGS;` to confirm that the file containing the saved position still exists. Increasing retention cannot recover files that Cloud SQL has already purged. See [Configure PITR](https://docs.cloud.google.com/sql/docs/mysql/backup-recovery/configure-pitr) and [Cloud SQL flags](https://docs.cloud.google.com/sql/docs/mysql/flags).

## Step 4: Create the Sync User

As a database administrator, replace `source_db`, the client IP `192.0.2.10` as seen by MySQL, and the password. Grant access for each required client address.

```sql
CREATE USER 'doris_sync'@'192.0.2.10' IDENTIFIED BY 'REPLACE_WITH_A_STRONG_PASSWORD';
GRANT SELECT ON source_db.* TO 'doris_sync'@'192.0.2.10';
GRANT REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO 'doris_sync'@'192.0.2.10';
```

Connect as the sync user and run `SELECT * FROM source_db.orders LIMIT 1;` against an actual source table. Run `SHOW BINARY LOG STATUS;` on MySQL 8.4 or later, or `SHOW MASTER STATUS;` on earlier versions. Verify that the result includes a log file and position.

## Create the Sync Job

Follow [MySQL CDC with Auto Table Creation](../continuous-load-mysql-database.md) or [MySQL CDC with SQL Mapping](../continuous-load-mysql-table.md).

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Cannot read the binlog | Check the sync account’s host restrictions and global replication privileges. |
| Row image remains `MINIMAL` or `NOBLOB` | Check the effective setting in the writer session and reconnect existing writers. |
| Cannot resume from a saved position | Check that the required file still appears in `SHOW BINARY LOGS;`. |
