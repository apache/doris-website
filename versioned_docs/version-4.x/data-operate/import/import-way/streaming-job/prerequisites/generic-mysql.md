---
{
    "title": "Generic MySQL",
    "language": "en",
    "description": "Prepare a self-managed MySQL source for Doris continuous load.",
    "keywords": [
        "MySQL",
        "Doris continuous load",
        "binlog",
        "binlog_row_image",
        "CDC"
    ]
}
---

:::caution Experimental feature

Doris continuous load is experimental and supported starting with Doris 4.1.5.

:::

Use this guide to prepare a self-managed MySQL source for Doris continuous load. For a managed MySQL service, see its setup guide in the [supported data sources](../continuous-load-overview.md#supported-data-sources-and-sync-modes).

## Prerequisite Checklist

| Check | Requirement |
| --- | --- |
| Binary logging | `log_bin = ON`, `binlog_format = ROW`, and `binlog_row_image = FULL` |
| Partial JSON updates (MySQL 8.0.3 and later) | `binlog_row_value_options = ''` (empty string, default) |
| Binlog transaction compression (MySQL 8.0.20 and later) | `binlog_transaction_compression = OFF` (default) |
| Binlog retention | Covers the longest expected interruption and replication lag |
| Sync user | `SELECT` on the source database and global `REPLICATION SLAVE` and `REPLICATION CLIENT` privileges |
| Source tables | Each table to sync has a primary key |
| Network | The Doris FE and the CDC Client on the BE can reach the source on its configured port, usually `3306` |

## Step 1: Check the Current Binlog Configuration

Run the following queries on the MySQL source.

```sql
SHOW GLOBAL VARIABLES WHERE Variable_name IN (
    'server_id', 'log_bin', 'binlog_format', 'binlog_row_image',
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

Check that `server_id` is nonzero and unique in the replication topology. Both the global and session values should show `ROW` for `binlog_format` and `FULL` for `binlog_row_image`.

## Step 2: Configure and Verify Binlog

If any setting needs to change, edit the `[mysqld]` section of the server option file, commonly `my.cnf`. The following example uses a server ID of `101`. Choose an unused ID for your topology. If binary logging is already enabled, keep its existing file path and prefix.

```ini
[mysqld]
server-id = 101
log-bin = mysql-bin
binlog_format = ROW
binlog_row_image = FULL
```

If the option file enables `PARTIAL_JSON` or transaction compression, remove those overrides to restore the defaults.

Set the retention period in the same section. For example, to retain logs for three days, use `binlog_expire_logs_seconds = 259200` on MySQL 8.0 and later or `expire_logs_days = 3` on MySQL 5.6 and 5.7. Choose a period that covers the longest expected interruption and replication lag. If MySQL purges a file that contains the saved offset, Doris cannot resume from that offset. See the [MySQL binary log options](https://dev.mysql.com/doc/refman/8.4/en/replication-options-binary-log.html).

Restart MySQL during a maintenance window to apply the option file, then rerun the checks from Step 1. If you change global settings at runtime, reconnect existing writers and verify their session values.

## Step 3: Create a Sync User

Replace `<sync-user>` and `<sync-password>` with a username and password of your choice for the sync account. When you create the Doris streaming job, use the same values for the source parameters `user` and `password`. Enter only the username in `user`, without the `@host` suffix.

Run the following statements as a MySQL administrator. Replace `source_db` with the database to sync and `192.0.2.10` with the client IP that MySQL sees. If Doris connects from multiple client IPs, allow each required client address.

```sql
CREATE USER '<sync-user>'@'192.0.2.10' IDENTIFIED BY '<sync-password>';
GRANT SELECT ON source_db.* TO '<sync-user>'@'192.0.2.10';
GRANT REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO '<sync-user>'@'192.0.2.10';
```

Connect as the sync user and run `SHOW BINARY LOG STATUS;` on MySQL 8.4 or later, or `SHOW MASTER STATUS;` on earlier versions. The result should contain a binary log file and position. To verify snapshot access, run a `SELECT` against a source table as the same user.

After preparing the source, follow [MySQL CDC with Auto Table Creation](../continuous-load-mysql-database.md) or [MySQL CDC with SQL Mapping](../continuous-load-mysql-table.md) to create the job.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The connector reports an invalid binlog format or row image | Check the global settings and the effective settings in writer sessions. |
| The sync user cannot read the binlog | Check the account's host restriction and global replication privileges. |
| The job cannot resume from its saved offset | Check whether the required binary log file is still listed by `SHOW BINARY LOGS;` and review retention. |
