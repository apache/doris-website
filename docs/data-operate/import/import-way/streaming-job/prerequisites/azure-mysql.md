---
{
    "title": "Azure MySQL",
    "language": "en",
    "description": "Prepare Azure Database for MySQL Flexible Server for Doris continuous load.",
    "keywords": [
        "Azure Database for MySQL",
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

This guide prepares Azure Database for MySQL Flexible Server as a source for Doris continuous load.

## Prerequisite Checklist

| Check | Expected value |
| --- | --- |
| `log_bin` | `ON` |
| `binlog_format` | `ROW` |
| `binlog_row_image` | `FULL` |
| `binlog_row_value_options` (MySQL 8.0.3 and later) | `''` (empty string, default) |
| `binlog_transaction_compression` (MySQL 8.0.20 and later) | `OFF` (default) |
| Sync user | `SELECT` on the source database and global `REPLICATION SLAVE` and `REPLICATION CLIENT` privileges |
| Binlog retention | Covers the longest expected interruption and replication lag |
| Network and TLS | The Doris FE and the CDC Client on the BE can reach the source on port `3306` over TLS. For public access, allow their outbound IP addresses in the [Azure firewall](https://learn.microsoft.com/en-us/azure/mysql/security/security-how-to-manage-firewall-portal). For private access, verify routing and DNS. |

## Step 1: Check the Current Binlog Configuration

Open a new MySQL connection and check the effective values.

```sql
SHOW GLOBAL VARIABLES WHERE Variable_name IN (
    'log_bin', 'binlog_format', 'binlog_row_image',
    'binlog_row_value_options', 'binlog_transaction_compression',
    'binlog_expire_logs_seconds'
);
SHOW SESSION VARIABLES WHERE Variable_name IN (
    'binlog_format', 'binlog_row_image',
    'binlog_row_value_options', 'binlog_transaction_compression'
);
```

Doris continuous load may silently skip unsupported binlog events such as compressed transactions and partial JSON updates. With `PARTIAL_JSON` enabled, MySQL can log just the changes to a JSON value even when `binlog_row_image = FULL`.

Keep both options at their MySQL defaults globally and in all writer sessions. Run `SHOW SESSION VARIABLES` on each writer connection to check its settings. Older MySQL versions omit variables they do not support.

Expect `log_bin = ON` and `binlog_format = ROW`. The global and session `binlog_row_image` values should both be `FULL`.

## Step 2: Configure Server Parameters

1. In the Azure portal, open the MySQL Flexible Server and go to **Settings → Server parameters**.
2. Set `binlog_row_image` to `FULL` and save. Azure enables binary logging and uses row-based logging.

    ![Azure MySQL Server parameters showing binlog_row_image set to full and the Save button](/images/next/data-operate/streaming-job/azure-mysql-binlog-settings.png)

3. Reconnect and repeat the checks in Step 1.

For details, see [Configure server parameters](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/how-to-configure-server-parameters-portal).

## Step 3: Create a Sync User

Replace `<sync-user>` and `<sync-password>` with a username and password of your choice for the sync account. When you create the Doris streaming job, use the same values for the source parameters `user` and `password`. Enter only the username in `user`, without the `@host` suffix.

Connect as the server administrator. Replace `source_db` with your source database name.

```sql
CREATE USER '<sync-user>'@'%' IDENTIFIED BY '<sync-password>' REQUIRE SSL;
GRANT SELECT ON source_db.* TO '<sync-user>'@'%';
GRANT REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO '<sync-user>'@'%';
```

`SELECT` lets Doris read snapshot data. `REPLICATION SLAVE` lets it read binary log events, and `REPLICATION CLIENT` lets it query binary log status.

On MySQL 8.4, connect as the sync user and run `SHOW BINARY LOG STATUS;`. The result should include a binary log file and position. On earlier MySQL versions, use `SHOW MASTER STATUS;`. [MySQL 8.4 binary log status reference](https://dev.mysql.com/doc/refman/8.4/en/show-binary-log-status.html)

## Step 4: Configure Binlog Retention

In the Azure portal, set `binlog_expire_logs_seconds` under **Server parameters**. Azure uses seconds for this parameter. The screenshot in Step 2 uses `864000` seconds (10 days) as an example. Choose a value that covers the longest expected interruption and replication lag so Doris can resume from its saved position. [Azure MySQL binlog retention](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/concepts-server-parameters#binlog_expire_logs_seconds)

After completing the prerequisites, follow [MySQL CDC with Auto Table Creation](../continuous-load-mysql-database.md) to create the job and configure TLS.

## Frequently Asked Questions (FAQ)

**Q1: Does changing `binlog_row_image` require a server restart?**

`binlog_row_image` is dynamic. After saving the change, open a new connection to check the effective value. Restart if the Azure portal prompts you to do so.

**Q2: Why does `binlog_row_image` need to be `FULL`?**

Doris continuous load needs complete row images to process updates and deletes. `MINIMAL` can omit unchanged columns.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| The connector rejects `MINIMAL` or `NOBLOB` | Confirm that the global value and a new session both report `binlog_row_image = FULL`. |
| Binary log status is denied | Verify that the sync user has `REPLICATION CLIENT`. MySQL 8.4 uses `SHOW BINARY LOG STATUS`. |
| Doris cannot resume from the stored position | Check whether Azure has purged the required binary log and review the configured retention period. |
