---
{
    "title": "Google Cloud SQL for PostgreSQL",
    "language": "zh-CN",
    "description": "为 Doris 持续导入配置 Google Cloud SQL for PostgreSQL 数据源。",
    "keywords": [
        "Google Cloud SQL for PostgreSQL",
        "Doris 持续导入",
        "wal_level",
        "CDC"
    ]
}
---

:::caution 实验性功能

Doris 持续导入为实验性功能，自 Doris 4.1.5 版本起支持。

:::

<!-- 知识类型: 操作步骤 / 配置参数 -->
<!-- 适用场景: 部署前检查 / 环境配置 -->

本文介绍如何将 Google Cloud SQL for PostgreSQL 主实例配置为 Doris 持续导入的数据源。Doris 先读取源表快照，再通过逻辑复制读取 WAL，也可以只同步增量数据。

## 前置检查清单

| 检查项 | 要求 |
| --- | --- |
| 逻辑复制 | `wal_level = logical`，有可用的复制槽和 WAL 发送进程 |
| 同步用户 | 有 `LOGIN`、`REPLICATION` 属性和源表读取权限 |
| 源表 | 每张待同步表都有主键 |
| 网络 | Doris FE 和 BE 上的 CDC Client 均可连接源实例，默认端口为 `5432` |

使用私有 IP 时，检查到实例的路由。通过公网 IP 直连时，在 **连接 > 网络** 的授权网络中仅放行所需的出口 IP。按实例的加密要求配置客户端。

## 步骤一：启用逻辑解码

Doris 通过逻辑解码读取 WAL。无需为此启用时间点恢复（PITR）。在主实例执行以下查询。如果 `wal_level` 已为 `logical`，跳过标志修改。

```sql
SHOW wal_level;
SHOW max_replication_slots;
SHOW max_wal_senders;
SHOW max_connections;
```

在 Google Cloud 控制台打开 **Cloud SQL > 实例**，选择主实例并点击**修改**。在**标志**中添加或修改 `cloudsql.logical_decoding`，将值设为 **On**，点击 **Done** 并保存。此操作会重启主实例，也可能重启只读副本，请安排维护窗口。重连后再次执行查询，确认 `wal_level = logical`。

![Cloud SQL 逻辑解码标志与 PostgreSQL WAL 级别的对应关系](/images/next/data-operate/streaming-job/cloud-sql-postgresql.svg)

Doris 自动使用 PostgreSQL 内置的 `pgoutput`，无需手动配置该插件，也无需安装 `pglogical` 扩展。参见 [Cloud SQL 逻辑复制配置](https://docs.cloud.google.com/sql/docs/postgres/replication/configure-logical-replication)。

## 步骤二：创建同步用户

使用有授权能力的管理员账号执行以下 SQL。将 `source_db`、Schema 和表名替换为实际值，并为同步账号设置强密码。

```sql
CREATE USER doris_sync WITH LOGIN REPLICATION PASSWORD 'REPLACE_WITH_A_STRONG_PASSWORD';
GRANT CONNECT ON DATABASE source_db TO doris_sync;
```

切换到 `source_db` 后执行以下 SQL。预期查询结果中 `rolcanlogin` 和 `rolreplication` 均为 `true`。

```sql
GRANT USAGE ON SCHEMA public TO doris_sync;
GRANT SELECT ON TABLE public.orders, public.customers TO doris_sync;
SELECT rolcanlogin, rolreplication FROM pg_roles WHERE rolname = 'doris_sync';
```

## 步骤三：选择发布管理方式

如果同步用户只有上面的权限，请由拥有源表且具有源库 `CREATE` 权限的角色在 `source_db` 中创建发布。

```sql
CREATE PUBLICATION doris_pub_custom FOR TABLE public.orders, public.customers;
```

创建作业时将 `publication_name` 设为 `doris_pub_custom`。后续增表时也要将新表加入该发布。省略 `slot_name` 时，Doris 管理复制槽。

如果同步用户本身拥有所有待发布表，可执行以下授权并省略 `publication_name`，由 Doris 自动管理发布。

```sql
GRANT CREATE ON DATABASE source_db TO doris_sync;
```

## 创建同步作业

参照 [PostgreSQL CDC 自动建表同步](../continuous-load-postgresql-database.md)或 [PostgreSQL CDC SQL 映射同步](../continuous-load-postgresql-table.md)创建作业。

## 故障排查

| 现象 | 检查项 |
| --- | --- |
| 创建发布失败 | 核对表所有权和数据库的 `CREATE` 权限，或使用预先创建的发布。 |
| 报错 `remaining connection slots are reserved` | 对照 `max_connections` 检查 `pg_stat_activity`，减少同时运行的快照任务或提高实例容量。 |
| WAL 持续增长 | 从 `pg_replication_slots` 查看 `active` 和 `restart_lsn`，排查停滞的复制槽。 |
