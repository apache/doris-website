---
{
    "title": "通用 MySQL",
    "language": "zh-CN",
    "description": "为 Doris 持续导入配置自建 MySQL 数据源。",
    "keywords": [
        "MySQL",
        "Doris 持续导入",
        "binlog",
        "binlog_row_image",
        "CDC"
    ]
}
---

:::caution 实验性功能

Doris 持续导入为实验性功能，自 Doris 4.1.5 版本起支持。

:::

本文介绍如何将自建 MySQL 配置为 Doris 持续导入的数据源。使用托管 MySQL 时，请在[支持的数据源](../continuous-load-overview.md#支持的数据源与同步模式)中查找对应服务的准备文档。

## 前置检查清单

| 检查项 | 要求 |
| --- | --- |
| Binlog | `log_bin = ON`、`binlog_format = ROW`、`binlog_row_image = FULL` |
| JSON 部分更新（MySQL 8.0.3 及以上） | `binlog_row_value_options = ''`（空字符串，默认值） |
| Binlog 事务压缩（MySQL 8.0.20 及以上） | `binlog_transaction_compression = OFF`（默认值） |
| Binlog 保留时间 | 覆盖预期的最长中断时间和同步延迟 |
| 同步用户 | 有源库的 `SELECT` 权限以及全局 `REPLICATION SLAVE`、`REPLICATION CLIENT` 权限 |
| 源表 | 每张待同步的表都有主键 |
| 网络 | Doris FE 和部署在 BE 上的 CDC Client 可访问源库的配置端口，通常为 `3306` |

## 步骤一：检查当前 Binlog 配置

在 MySQL 源库执行以下 SQL。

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

Doris 持续导入不支持 Binlog 中的压缩事务和 JSON 部分更新，可能跳过这些变更而不报错。启用 `PARTIAL_JSON` 后，即使 `binlog_row_image = FULL`，MySQL 也可能只记录 JSON 值中发生变化的部分。

这两个参数的全局值和各写入会话的值都应保持 MySQL 默认值。`SHOW SESSION VARIABLES` 只显示当前连接的设置，请在写入源表的会话中执行。旧版 MySQL 不会返回尚未引入的参数。

确认 `server_id` 非零，且在复制拓扑中唯一。`binlog_format` 的全局值和会话值均应为 `ROW`，`binlog_row_image` 的全局值和会话值均应为 `FULL`。

## 步骤二：配置并验证 Binlog

需要修改参数时，编辑 MySQL 服务端配置文件的 `[mysqld]` 段，文件通常为 `my.cnf`。以下示例使用 `101` 作为服务器 ID，请选用复制拓扑中未使用的值。已启用 Binlog 的实例应沿用现有日志路径和文件名前缀。

```ini
[mysqld]
server-id = 101
log-bin = mysql-bin
binlog_format = ROW
binlog_row_image = FULL
```

如果配置文件启用了 `PARTIAL_JSON` 或事务压缩，请移除相应配置以恢复默认值。

在同一段配置 Binlog 保留时间。以保留 3 天为例，MySQL 8.0 及以上使用 `binlog_expire_logs_seconds = 259200`，MySQL 5.6 和 5.7 使用 `expire_logs_days = 3`。实际保留时间应覆盖预期的最长中断时间和同步延迟。如果已保存的位点所在文件被清理，Doris 将无法从该位点恢复。参见 [MySQL Binlog 参数](https://dev.mysql.com/doc/refman/8.4/en/replication-options-binary-log.html)。

在维护窗口重启 MySQL 以应用配置文件，再执行步骤一的查询。如果在运行期间修改全局设置，请重新建立已有的写入连接并核对会话值。

## 步骤三：创建同步用户

请将 `<sync-user>` 和 `<sync-password>` 替换为自定义的同步用户名和密码。创建 Doris 持续导入作业时，数据源参数 `user` 和 `password` 必须与此处的用户名和密码一致。填写 `user` 时，省略 `@主机` 部分。

使用 MySQL 管理员执行以下 SQL。将 `source_db` 替换为待同步的源库，`192.0.2.10` 替换为 MySQL 看到的客户端 IP。如果 Doris 从多个客户端 IP 连接，请放行所需的每个地址。

```sql
CREATE USER '<sync-user>'@'192.0.2.10' IDENTIFIED BY '<sync-password>';
GRANT SELECT ON source_db.* TO '<sync-user>'@'192.0.2.10';
GRANT REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO '<sync-user>'@'192.0.2.10';
```

以同步用户连接 MySQL。MySQL 8.4 及以上执行 `SHOW BINARY LOG STATUS;`，较早版本执行 `SHOW MASTER STATUS;`，预期返回 Binlog 文件名和位点。再用同一账号对源表执行 `SELECT`，确认具备全量读取权限。

完成源库准备后，参照 [MySQL CDC 自动建表同步](../continuous-load-mysql-database.md)或 [MySQL CDC SQL 映射同步](../continuous-load-mysql-table.md)创建作业。

## 故障排查

| 现象 | 检查项 |
| --- | --- |
| 连接器报告 Binlog 格式或行镜像不符合要求 | 检查全局参数和写入会话中实际生效的值。 |
| 同步用户无法读取 Binlog | 检查账号的主机限制和全局复制权限。 |
| 作业无法从已保存的位点恢复 | 用 `SHOW BINARY LOGS;` 检查所需日志文件是否仍存在，并核对保留时间。 |
