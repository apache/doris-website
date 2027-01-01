---
{
    "title": "Google Cloud SQL for MySQL",
    "language": "zh-CN",
    "description": "为 Doris 持续导入配置 Google Cloud SQL for MySQL 数据源。",
    "keywords": [
        "Google Cloud SQL for MySQL",
        "Doris 持续导入",
        "binlog_row_image",
        "CDC"
    ]
}
---

:::caution 实验性功能

Doris 持续导入为实验性功能，自 Doris 4.1.5 版本起支持。

:::

<!-- 知识类型: 操作步骤 / 配置参数 -->
<!-- 适用场景: 部署前检查 / 环境配置 -->

本文介绍如何将 Google Cloud SQL for MySQL 主实例配置为 Doris 持续导入的数据源。Doris 先读取源表快照，再通过 Binlog 读取行变更，也可以只同步增量数据。

## 前置检查清单

| 检查项 | 要求 |
| --- | --- |
| Binlog | `log_bin = ON`、`binlog_format = ROW`、`binlog_row_image = FULL` |
| JSON 部分更新（MySQL 8.0.3 及以上） | `binlog_row_value_options = ''`（空字符串，默认值） |
| Binlog 事务压缩（MySQL 8.0.20 及以上） | `binlog_transaction_compression = OFF`（默认值） |
| Binlog 保留时间 | 建议至少 72 小时（3 天），并覆盖预期的最长中断时间和同步延迟 |
| 同步用户 | 源库的 `SELECT` 权限和全局 `REPLICATION SLAVE`、`REPLICATION CLIENT` 权限 |
| 源表 | 每张待同步表都有主键 |
| 网络 | Doris FE 和 BE 上的 CDC Client 均可连接源实例，默认端口为 `3306` |

使用私有 IP 时，检查到实例的路由。通过公网 IP 直连时，在 **连接 > 网络** 的授权网络中仅放行所需的出口 IP。按实例的加密要求配置客户端。

## 步骤一：检查 Binlog 配置

在主实例上检查 Binlog 配置。若当前版本适用的 Binlog 参数均符合清单要求，直接前往步骤三检查保留时间。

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

Doris 持续导入不支持 Binlog 中的压缩事务和 JSON 部分更新，可能跳过这些变更而不报错。启用 `PARTIAL_JSON` 后，即使 `binlog_row_image = FULL`，MySQL 也可能只记录 JSON 值中发生变化的部分。

这两个参数的全局值和各写入会话的值都应保持 MySQL 默认值。`SHOW SESSION VARIABLES` 只显示当前连接的设置，请在写入源表的会话中执行。旧版 MySQL 不会返回尚未引入的参数。

## 步骤二：启用 Binlog

在 Cloud SQL for MySQL 主实例上，时间点恢复（PITR）控制 Binlog 的开关。关闭 PITR 后，Doris 无法通过 Binlog 同步后续变更。如果 `log_bin = ON`，无需重复启用 PITR。

如果 `log_bin = OFF`，请在维护窗口执行以下操作。为现有实例启用 PITR 会重启实例。

1. 在 Google Cloud 控制台打开 **Cloud SQL > 实例**，选择主实例，点击 **修改（Edit）**。
2. 展开 **数据保护（Data Protection）**，启用自动备份。如果页面显示 **高级选项（Advanced options）**，展开该选项。
3. 勾选 **启用时间点恢复（Enable point-in-time recovery）**，设置日志保留天数并保存。

![Cloud SQL 时间点恢复和行镜像配置对应的 MySQL Binlog 检查值](/images/next/data-operate/streaming-job/cloud-sql-mysql.svg)

实例恢复运行后，重新连接并执行步骤一的查询。如果 `binlog_row_image` 不是 `FULL`，在 **标志（Flags）** 中将其设为 `full` 并保存。重新建立写入连接，再次确认会话值为 `FULL`。

## 步骤三：配置 Binlog 保留时间

启用 PITR 后，Cloud SQL 在实例磁盘上保留 Binlog 的时间取 **PITR 日志保留时间**和 **Binlog 过期时间**中的较小值。例如，如果 PITR 保留 7 天，但 `binlog_expire_logs_seconds` 使用默认值 `86400`（1 天），Doris 能读取的 Binlog 通常只覆盖最近 1 天。

建议至少保留 72 小时。若预期的最长中断时间加上同步延迟超过 72 小时，请相应延长以下两项配置。

1. 在 **数据保护（Data Protection）** 中，将 **日志保留天数（Days of logs）** 设为至少 `3` 天。
2. 在 **标志（Flags）** 中，MySQL 8.0 及以上将 `binlog_expire_logs_seconds` 设为至少 `259200` 秒，MySQL 5.7 将 `expire_logs_days` 设为至少 `3` 天。

保存后，重新执行步骤一的查询，核对当前版本对应的过期参数。恢复作业前，执行 `SHOW BINARY LOGS;`，确认已保存位点对应的文件仍然存在。延长保留时间无法恢复已清理的文件。参见 [Cloud SQL 时间点恢复](https://docs.cloud.google.com/sql/docs/mysql/backup-recovery/configure-pitr)和[数据库标志](https://docs.cloud.google.com/sql/docs/mysql/flags)。

## 步骤四：创建同步用户

使用数据库管理员执行以下 SQL。替换源库 `source_db`、MySQL 看到的客户端地址 `192.0.2.10` 和密码。多个出口地址需分别授权。

```sql
CREATE USER 'doris_sync'@'192.0.2.10' IDENTIFIED BY 'REPLACE_WITH_A_STRONG_PASSWORD';
GRANT SELECT ON source_db.* TO 'doris_sync'@'192.0.2.10';
GRANT REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO 'doris_sync'@'192.0.2.10';
```

使用同步用户连接主实例，执行 `SELECT * FROM source_db.orders LIMIT 1;`（替换为实际源表）验证读取权限。MySQL 8.4 及以上执行 `SHOW BINARY LOG STATUS;`，较早版本执行 `SHOW MASTER STATUS;`，应返回日志文件名和位点。

## 创建同步作业

参照 [MySQL CDC 自动建表同步](../continuous-load-mysql-database.md)或 [MySQL CDC SQL 映射同步](../continuous-load-mysql-table.md)创建作业。

## 故障排查

| 现象 | 检查项 |
| --- | --- |
| 无法读取 Binlog | 核对同步用户的主机限制和全局复制权限。 |
| 行镜像仍为 `MINIMAL` 或 `NOBLOB` | 检查写入会话的有效值，重新建立旧连接。 |
| 无法从已保存的位点恢复 | 用 `SHOW BINARY LOGS;` 确认对应文件仍在实例上。 |
