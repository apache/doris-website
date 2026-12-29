---
{
    "title": "ALTER JOB",
    "language": "zh-CN",
    "description": "介绍 ALTER JOB 语句的语法、权限和示例，用于在 PAUSED 状态下修改 Streaming Job 的运行属性、INSERT SQL、S3 读取进度和 CDC 同步表名单，或重置 MySQL 和 PostgreSQL CDC 同步位点。"
}
---

## 描述

修改 Streaming Job 的运行属性、执行 SQL 或自动建表同步配置。只能修改 `PAUSED` 状态下的 Streaming Job。自 4.2.0 起，自动建表同步作业还可以通过 `include_tables` 增加或移除同步表。

## 语法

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

## 必选参数

至少指定 `PROPERTIES`、新的 INSERT 语句或 `FROM ... TO DATABASE` 子句之一。

**1. `<job_name>`**
> 修改任务的作业名称。

## 可选参数

**1. `<job_property>`**
> 修改 Job 属性，例如 `max_interval`、`compute_group`、`session.*`，或使用 JSON `offset` 重置 CDC 位点。

**2. `<Insert_Command>`**
> 通过完整的 INSERT 语句修改 TVF 属性。TVF 属性之外的 SQL 和 `session.sql_mode` 须保持不变。`ALTER JOB` 中不使用 `DO` 关键字。

**3. `<source_property>` 和 `<target_property>`**
> 修改自动建表同步的数据源或目标端属性。数据源类型和目标数据库不能修改。

:::note
自动建表同步不能修改 `jdbc_url`、`database`、`schema`、`exclude_tables`、源端 `offset`、逐表映射参数、`slot_name` 或 `publication_name`。如需重置 CDC 位点，请使用 Job Property `offset`。

CDC Stream TVF 模式不能修改目标表、TVF 类型、`type`、`jdbc_url`、`database`、`schema`、`table`、`snapshot_split_key`、`slot_name` 或 `publication_name`；可通过修改 INSERT SQL 轮换账号密码、驱动或其他可修改参数。

自 4.2.1 起，如果 CDC Stream TVF 作业仍在使用已提交的压缩快照进度，不能将 `skip_snapshot_backfill` 改为 `false`。
:::

暂停作业后可修改以下数据源参数：

| 参数 | 适用模式 | 生效范围 |
| --- | --- | --- |
| `schema_change_behavior` | 自动建表同步 | `evolve` 自动应用支持的列 DDL，检测到不支持变更时暂停；`ignore` 关闭结构同步。切回 `evolve` 不会补做之前跳过的变更。 |
| `snapshot_parallelism` | 自动建表同步、CDC Stream TVF | 影响后续全量 Task 的 split 调度数量。MySQL/OceanBase 保留的 `server_id` 范围必须覆盖修改后的并行度。 |
| `snapshot_split_size` | 自动建表同步、CDC Stream TVF | 只影响之后新生成的 split，已持久化的切片边界不变。 |
| `include_tables` | 自动建表同步 | 自 4.2.0 起可修改。已提交增量位点的作业可提交完整表名列表，详见[增加 CDC 同步表](#增加-cdc-同步表)。 |

`include_tables` 为逗号分隔的非空字符串，表示变更后完整的表集合。省略时保持原同步范围。不得在同一次修改中重置位点。4.2.0 之前不能用 `ALTER JOB` 修改表集合。

S3 作业的 `s3.ingestion_mode`、`s3.event.source`、`s3.sqs.queue_url` 创建后不可修改。`ONE_TIME` 和 `NOTIFICATION` 模式禁止修改 `offset`，所有 S3 模式均不能修改 S3 URI。详见 [S3 导入](../../../data-operate/import/import-way/streaming-job/continuous-load-s3.md)。

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限（Privilege） | 对象（Object） | Job 类型（ExecuteType）| 说明（Notes）   |
|:--------------|:-----------|:------------------------|:------------------------|
| LOAD_PRIV    | 数据库（DB）  |  Streaming  | 支持 **LOAD** 权限执行此操作 |

## 示例

- 修改 my_job 的 session 变量

   ```sql
    ALTER JOB my_job
    PROPERTIES(
    "session.insert_max_filter_ratio"="0.5" 
    );
    ```
- 修改 my_job 的 SQL 语句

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

- 同时修改 my_job 的 Properties 和 SQL 语句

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

- 修改 S3 作业 my_job 同步的进度

```sql
    ALTER JOB my_job
    PROPERTIES(
        'offset' = '{"fileName":"regression/load/data/example_0.csv"}'
    );
```

- 将 MySQL CDC 作业重置到指定 Binlog 位点

```sql
ALTER JOB mysql_cdc_job
PROPERTIES (
    "offset" = '{"file":"binlog.000001","pos":"154"}'
);
```

- 将 PostgreSQL CDC 作业重置到指定 LSN

```sql
ALTER JOB pg_cdc_job
PROPERTIES (
    "offset" = '{"lsn":"12345678"}'
);
```

CDC 作业只能在 `PAUSED` 状态下修改位点，且 `offset` 仅接受上述 JSON 精确位点，不接受 `initial`、`snapshot`、`earliest` 或 `latest`。

- 暂停后切换 MySQL 自动建表同步的 Schema Change 行为，并调整后续快照调度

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

预期结果：后续列变更不再自动修改目标表，新的快照调度使用修改后的并行度，新生成的 split 使用新的大小。该设置不会改变既有切片，也不能代替手动准备兼容的目标表结构。PostgreSQL 和 OceanBase 自动建表同步可使用对应的 `FROM POSTGRES`、`FROM OCEANBASE` 修改这三个参数。

### 增加 CDC 同步表

原 MySQL 作业 `multi_table_sync` 已进入增量阶段并提交位点，目标库为 `target_test_db`。暂停作业后，确认状态为 `PAUSED` 且没有运行中的 Task，再执行以下语句将 `payment_info` 加入原名单。

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

新增表先补快照，原表沿用已提交的增量位点。移除表时需提交去掉该表后的完整名单。目标表不会被删除。恢复增量同步前，不能移除本轮新加入的表。详见[操作步骤和故障处理](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md#change-include-tables)。
