---
{
    "title": "持续导入概览",
    "language": "zh-CN",
    "sidebar_label": "概览",
    "description": "了解 Doris Streaming Job 支持的 MySQL、PostgreSQL、OceanBase、S3、Google Cloud Storage 和 Azure Blob Storage 数据源，选择同步方式并查看作业状态和常用操作。",
    "keywords": [
        "Doris 持续导入",
        "Streaming Job",
        "MySQL 实时同步",
        "PostgreSQL 实时同步",
        "OceanBase 实时同步",
        "S3 持续导入",
        "Google Cloud Storage",
        "Azure Blob Storage",
        "SQL 映射同步",
        "自动建表同步",
        "exactly-once",
        "at-least-once",
        "autoResume"
    ]
}
---

:::caution 实验性功能

Doris 持续导入为实验性功能，自 Doris 4.1.5 版本起支持。

:::

<!-- 知识类型: Feature 概览 + 架构选型决策 -->
<!-- 适用场景: 实时数据接入选型 / 持续导入运维 -->

Doris 支持通过 **Streaming Job** 的方式，从多种数据源持续导入数据到 Doris 表中。提交 Job 后，Doris 会持续运行导入作业，实时读取数据源中的数据并写入到 Doris 表中。

本文将帮助你解决以下问题：

- 持续导入支持哪些数据源和同步模式？
- SQL 映射同步与自动建表同步该如何选择？
- 作业的运行状态如何流转、如何自动恢复？
- 日常如何查看、暂停、恢复、删除导入作业？
- 如何[监控作业状态和数据积压](#监控指标)？
- 有哪些通用的 FE 与 Job 配置参数？

## 支持的数据源与同步模式

下表列出了持续导入支持的数据源和同步模式。4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起支持 S3 通知导入和一次性导入。

| 数据源     | 支持版本          | SQL 映射同步                                                          | 自动建表同步                                                                | 配置指南                                                                                                                                  |
| :--------- | :---------------- | :-------------------------------------------------------------------- | :-------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| MySQL      | 5.6、5.7、8.0.x   | [MySQL CDC SQL 映射同步](./continuous-load-mysql-table.md)            | [MySQL CDC 自动建表同步](./continuous-load-mysql-database.md)               | [通用 MySQL](./prerequisites/generic-mysql.md) · [Amazon RDS MySQL](./prerequisites/amazon-rds-mysql.md) · [Amazon Aurora MySQL](./prerequisites/amazon-aurora-mysql.md) · [Azure MySQL](./prerequisites/azure-mysql.md) · [Google Cloud SQL for MySQL](./prerequisites/cloud-sql-mysql.md) |
| PostgreSQL | 14、15、16、17    | [PostgreSQL CDC SQL 映射同步](./continuous-load-postgresql-table.md)  | [PostgreSQL CDC 自动建表同步](./continuous-load-postgresql-database.md)     | [通用 PostgreSQL](./prerequisites/generic-postgresql.md) · [Amazon RDS PostgreSQL](./prerequisites/amazon-rds-postgresql.md) · [Amazon Aurora PostgreSQL](./prerequisites/amazon-aurora-postgresql.md) · [Azure PostgreSQL](./prerequisites/azure-postgresql.md) · [Google Cloud SQL for PostgreSQL](./prerequisites/cloud-sql-postgresql.md) |
| OceanBase  | MySQL 兼容模式    | -                                                                     | [OceanBase CDC 自动建表同步](./continuous-load-oceanbase-database.md) | -                                                                                                                                         |
| S3         | -                 | [S3 导入概览](./continuous-load-s3.md)                                | -                                                                           | -                                                                                                                                         |
| Google Cloud Storage | - | [有序导入](./continuous-load-gcs-ordered.md) · [一次性导入](./continuous-load-gcs-one-time.md) | - | [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) |
| Azure Blob Storage | Doris 4.2.0+ | [有序导入](./continuous-load-azure-ordered.md) · [一次性导入](./continuous-load-azure-one-time.md) | - | [Azure Blob 访问配置](../../../../lakehouse/storages/azure-blob.md) |

上游列类型如何映射为 Doris 类型，见 [MySQL](./data-type-mapping-mysql.md)、[PostgreSQL](./data-type-mapping-postgresql.md)和 [OceanBase](./data-type-mapping-oceanbase.md) 数据类型映射。

## 如何选择同步方式

<!-- 知识类型: 架构选型决策 -->

SQL 映射同步和自动建表同步是两种**实现机制完全不同**的持续导入方式，并非"表数量"的区别。**自动建表同步也支持通过 `include_tables` 只同步一张表**，因此选型应以能力需求为准。

### 能力对比

| 能力维度       | SQL 映射同步                                                   | 自动建表同步                                   |
| :------------- | :------------------------------------------------------------- | :--------------------------------------------- |
| 底层机制       | Job + TVF（`INSERT INTO tbl SELECT * FROM tvf()`）              | Job + 原生整库 DDL（`FROM src TO DATABASE db`） |
| 目标层级       | 一张已存在的 Doris 表                                          | 一个 Doris 数据库                              |
| 同步范围       | 单张表                                                         | 一张到多张到整库（由 `include_tables` 控制）    |
| 自动建表       | 需预建                                                         | 首次同步自动创建主键表                         |
| SQL 灵活表达   | 支持列映射、过滤、转换（SELECT 子句）                          | 支持目标表重命名和排除非主键列；不支持 SQL 表达式、行过滤或数据转换 |
| 语义保证       | CDC 与 S3 扫描模式为 exactly-once；S3 通知模式为 at-least-once | at-least-once                                  |
| 所需权限       | Load                                                           | Load + Create（自动建表时）                    |
| 典型适用场景   | 需要 SQL 表达式、类型转换或条件过滤的实时同步                   | 整库或一组表的镜像复制，允许简单的表重命名或列裁剪 |

### 选型建议

- **需要对数据做 SQL 加工，或 CDC 同步对精确一次语义有严格要求** → 选 **SQL 映射同步**
- **希望 Doris 自动建表、一次配置同步一组表** → 选 **自动建表同步**
- **数据源是 OceanBase** → 目前仅支持 MySQL 兼容模式下的自动建表同步
- **数据源是 S3 对象存储** → 只支持 SQL 映射同步（S3 TVF 方式）
- **数据源是 Google Cloud Storage 或 Azure Blob Storage** → 文件名按字典序递增时，使用有序导入持续接收新文件。导入固定文件集或回补历史数据时，使用一次性导入。这两种数据源均不支持通知导入。

S3 文件导入支持三种模式：默认的 `ORDERED_LIST` 按 key 字典序持续扫描；`NOTIFICATION` 通过 AWS S3 和独占 SQS 队列发现乱序到达的文件；`ONE_TIME` 分批导入文件后自动结束。通知模式端到端采用 at-least-once 语义，可能重复导入同一对象，不具备全部历史通知的持久化去重能力。选型、权限与使用限制见 [S3 导入](./continuous-load-s3.md)。

## 作业状态流转

<!-- 知识类型: 运行机制 -->

Streaming Job 在运行过程中会在以下状态之间迁移，**SQL 映射同步和自动建表同步遵循同一套状态机**：

![job-state-flow](/images/next/data-operate/streaming-job/job-state-flow.jpg)

### 状态说明

| 状态         | 含义                                                                                                                       |
| :----------- | :------------------------------------------------------------------------------------------------------------------------- |
| **PENDING**  | 作业已创建但尚未调度出子任务；等待下一次调度创建 `StreamingTask`                                                            |
| **RUNNING**  | 已派生子任务并在执行中，从源端读取增量数据并写入 Doris                                                                       |
| **FINISHED** | 源消费完成，作业终止。例如 S3 `ONE_TIME` 最后一批提交成功，或 CDC 仅全量同步完成；S3 `ORDERED_LIST` 和 `NOTIFICATION` 不会因暂时无数据而结束 |
| **PAUSED**   | 子任务执行失败，作业自动暂停并记录 `failReason`；可通过 `select * from jobs(...)` 的 `ErrorMsg` 字段查看原因                 |

### 自动恢复（autoResume）

作业进入 `PAUSED` 后，调度器会按**指数退避策略**定时尝试恢复，恢复时回到 `PENDING` 继续创建子任务。**无需人工介入临时故障（网络抖动、上游短暂不可用等）会被自动消化。**

自 4.1.6 / 4.2.0 版本起，检测到不支持的 Schema Change 时，作业以 `[SCHEMA_CHANGE_UNSUPPORTED]` 暂停，**不会自动恢复**。需先检查并准备兼容的目标表，再手动执行 `RESUME JOB` 确认接受本轮变更。

不同场景下应使用的命令：

- **立即恢复或排查故障后手动启动**：使用 [`RESUME JOB`](#恢复导入作业)
- **彻底停止不再调度**：使用 [`PAUSE JOB`](#暂停导入作业)（手动暂停不会被 autoResume 唤醒）或 [`DROP JOB`](#删除导入作业)

### CDC 任务身份与失败处理（4.1.5 起）

自 4.1.5 版本起，Streaming CDC 的数据写入、表结构查询和 Schema Change 使用作业创建者的 Doris 身份，不再使用固定管理员身份。创建者需要目标表的 `LOAD` 权限；自动建表还需要 `CREATE`，同步结构变化需要相应 `ALTER` 权限及可查看目标表的权限。运行期间撤销权限也会影响后续任务，应按作业记录的创建者检查授权。

基于 `cdc_stream()` 的 Streaming INSERT 任务失败后不会进入普通任务的自动重试流程。应先查看 `jobs()` / `tasks()` 的错误信息、修复数据源或权限问题，再按作业状态恢复，避免假定失败任务会自动重放。

## 通用操作

<!-- 知识类型: 操作步骤 -->

### 查看导入状态

查询所有 Streaming 类型的 Insert Job：

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

返回结果列说明：

| 结果列            | 说明                                                                  |
| ----------------- | --------------------------------------------------------------------- |
| ID                | Job ID                                                                |
| NAME              | Job 名称                                                              |
| Definer           | Job 定义者                                                            |
| ExecuteType       | Job 调度的类型：*ONE_TIME/RECURRING/STREAMING/MANUAL*                  |
| RecurringStrategy | 循环策略。普通的 Insert 会用到，ExecuteType=Streaming 时为空           |
| Status            | Job 状态                                                              |
| ExecuteSql        | Job 的 Insert SQL 语句                                                |
| CreateTime        | Job 创建时间                                                          |
| SucceedTaskCount  | 成功任务数量                                                          |
| FailedTaskCount   | 失败任务数量                                                          |
| CanceledTaskCount | 取消任务数量                                                          |
| Comment           | Job 注释                                                              |
| Properties        | Job 的属性                                                            |
| CurrentOffset     | Job 当前处理完成的 Offset。只有 ExecuteType=Streaming 才有值           |
| EndOffset         | 最近获取的源端位点，仅 `ExecuteType=STREAMING` 时有值。在 S3 通知模式下，`fileName` 表示批次位置，`lagMessages` 表示 SQS 可见消息的估计数量。 |
| LoadStatistic     | Job 的统计信息                                                        |
| ErrorMsg          | Job 执行的错误信息                                                    |
| JobRuntimeMsg     | Job 运行时的一些提示信息                                              |
| LagBytes          | 数据源端日志（MySQL / OceanBase Binlog、PostgreSQL WAL）的积压字节数，`-1` 表示当前不可用（例如 S3 数据源或全量快照阶段） |
| LastSourceEventTimestamp | 已提交 Offset 中记录的数据源端最新事件时间戳（Unix 秒），为空表示不可用 |
| LastTaskSuccessTime | 最近一次 Task 成功完成的时间                                        |

### 查看 Task 状态

按 Job ID 查询其下所有子任务：

```sql
select * from tasks("type"="insert") where jobId='<job_id>';
```

返回结果列说明：

| 结果列        | 说明                                                                |
| ------------- | ------------------------------------------------------------------- |
| TaskId        | 任务 ID                                                             |
| JobID         | JobID                                                               |
| JobName       | Job 名称                                                            |
| Label         | Task 导入的 Label                                                   |
| Status        | Task 的状态                                                         |
| ErrorMsg      | Task 失败信息                                                       |
| CreateTime    | Task 的创建时间                                                     |
| StartTime     | Task 的开始时间                                                     |
| FinishTime    | Task 的完成时间                                                     |
| LoadStatistic | Task 的统计信息                                                     |
| User          | Task 的执行者                                                       |
| RunningOffset | 当前 Task 同步的 Offset 信息。只有 Job.ExecuteType=Streaming 才有值  |

### 暂停导入作业

手动暂停指定作业（暂停后不会被 autoResume 自动唤醒）：

```sql
PAUSE JOB WHERE jobname = <job_name>;
```

### 恢复导入作业

恢复处于 `PAUSED` 状态的作业：

```sql
RESUME JOB WHERE jobName = <job_name>;
```

### 动态调整 CDC 同步表 {#change-include-tables}

自 4.2.0 起，MySQL、PostgreSQL 和 OceanBase 自动建表同步作业可以在暂停后用 [ALTER JOB](../../../../sql-manual/sql-statements/job/ALTER-JOB.md) 修改 `include_tables`，无需删除重建作业。该操作调整同步的源表范围。要处理列的新增或删除，请参阅各数据源的 Schema Change 说明。SQL 映射同步（CDC Stream TVF）不能用此方法换表。

:::caution 提交完整表名列表

`include_tables` 是逗号分隔的非空字符串。每次都要列出**变更后所有要同步的表**，包括需要保留的表。表名之间直接用逗号连接，不要在逗号后加空格。即使原作业同步整库，提交显式列表后也只会同步列表内的表。不能用空字符串恢复整库同步。

:::

#### 操作步骤

以下示例沿用 [MySQL 自动建表同步](./continuous-load-mysql-database.md#快速上手) 中的 `multi_table_sync`。它原本同步 `user_info` 和 `order_info`，现在要增加 `payment_info`。请先在同一源库准备好有主键的 `payment_info`，确保源端账号能读取该表及其变更。操作账号需有目标数据库的 `LOAD` 权限，自动创建新目标表时还要有建表权限。

1. **确认已提交增量位点。** 对初次全量同步的作业，等待快照完成并进入增量阶段。可以在源表写入一条测试记录，确认变更已同步且 `CurrentOffset` 已推进。对于 MySQL，可以核对 Binlog 文件和位置。只看到目标表出现数据还不能证明位点已经提交。

   ```sql
   SELECT Name, Status, CurrentOffset, ErrorMsg
   FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   ```

2. **暂停作业并等待在途任务结束。** 第一条查询应返回 `PAUSED`，第二条应返回 `0`。

   ```sql
   PAUSE JOB WHERE jobname = 'multi_table_sync';
   SELECT Status FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   SELECT COUNT(*) FROM tasks("type" = "insert")
   WHERE JobName = 'multi_table_sync' AND Status = 'RUNNING';
   ```

3. **提交新名单并恢复作业。** 数据源类型和目标数据库须与原作业相同。

   ```sql
   ALTER JOB multi_table_sync
   FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
   TO DATABASE target_test_db;

   RESUME JOB WHERE jobname = 'multi_table_sync';
   ```

4. **验证同步结果。** 重新查询步骤 1 中的作业状态与位点。新表先补全量快照，已有表不会重新做快照。增量同步恢复后，在新表和一张保留表分别写入测试数据，核对目标库中的对应记录。即使原作业以 `offset="latest"` 创建，新增表也会补历史数据。

#### 移除与重新加入

要停止同步 `order_info`，请在增量同步恢复后再次按步骤 2 暂停。确认作业已暂停后，执行以下语句。

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

`order_info` 的目标表和已有数据保留，之后的变更不再同步。重新加入时会向已有目标表补快照，不会先清空该表。若停止同步期间源表发生了删除，请核对目标表中可能残留的记录。

#### 限制与故障处理

- 提示 `Cannot alter include_tables before an incremental offset is committed` 时，先恢复原作业，等增量位点提交后再暂停修改。请确保源端日志保留时间能覆盖暂停和补快照的时长。
- 不能在同一次修改中同时变更表名单和重置 `offset`。`exclude_tables`、源数据库、Schema 和逐表映射仍不可修改。
- 恢复增量同步前，可以继续增加表，但不能移除本轮刚加入的表。重复提交相同表集合不会重置补快照进度。
- PostgreSQL 默认由 Doris 管理的 Publication 会补入缺失的源表。自建 Publication 必须预先覆盖新名单，Doris 只校验覆盖范围。移除同步表不会自动从 Publication 删除该表。

### 删除导入作业

彻底删除指定作业，删除后不再调度：

```sql
DROP JOB WHERE jobName = <job_name>;
```

## 监控指标

Master FE 通过 `/metrics` 接口提供作业状态、单个作业的指标和 FE 汇总指标。Prometheus 采集配置见[监控和报警](../../../../admin-manual/maint-monitor/monitor-alert.md)。

执行以下命令前，先将 `fe_host` 和 `8030` 替换为 Master FE 的地址和 HTTP 端口。

```shell
curl -fsS http://fe_host:8030/metrics | grep -E '^doris_fe_(streaming_job_|job\{.*type="STREAMING_JOB")'
```

在以下示例中，S3 通知导入作业 `s3_event_job` 已成功完成 8 个 Task，SQS 队列中约有 12 条可见消息。

```text
doris_fe_job{job="load", type="STREAMING_JOB", state="RUNNING"} 1
doris_fe_streaming_job_per_job_lag_messages{job_id="12345", job_name="s3_event_job"} 12
doris_fe_streaming_job_per_job_succeed_task_count{job_id="12345", job_name="s3_event_job"} 8
```

### 作业状态

`doris_fe_job{type="STREAMING_JOB"}` 按 `state` 统计各状态的作业数。`PAUSED` 包含手动暂停（`USER_PAUSED`）和异常暂停（`ABNORMAL_PAUSED`），请勿将这三项相加。

只对异常暂停告警时，可使用以下 PromQL 表达式。触发告警后，通过 [`jobs()`](#查看导入状态) 查看暂停作业的 `ErrorMsg`。

```text
doris_fe_job{type="STREAMING_JOB", state="ABNORMAL_PAUSED"} > 0
```

### 单个作业的指标

以下指标均为 Gauge，带有 `job_id` 和 `job_name` 标签。作业删除后用同名重建时，可通过 `job_id` 区分新旧作业。

| 指标 | 含义 |
| --- | --- |
| `doris_fe_streaming_job_per_job_scanned_rows` | 累计扫描行数。 |
| `doris_fe_streaming_job_per_job_filtered_rows` | 累计过滤行数。 |
| `doris_fe_streaming_job_per_job_load_bytes` | 累计导入字节数。 |
| `doris_fe_streaming_job_per_job_succeed_task_count` | 累计成功的 Task 数。 |
| `doris_fe_streaming_job_per_job_failed_task_count` | 累计失败的 Task 数。 |
| `doris_fe_streaming_job_per_job_lag_bytes` | 最近一次成功获取的 CDC 日志积压字节数，对应 `jobs()` 的 `LagBytes`。无有效值时为 `-1`，例如全量快照阶段或 S3 导入。 |
| `doris_fe_streaming_job_per_job_lag_messages` | 仅适用于 [S3 通知导入](./continuous-load-s3-notification.md)（4.1.6 / 4.2.0 起）。对应 `EndOffset.lagMessages`，无法获取 SQS 可见消息数时不输出该指标。 |
| `doris_fe_streaming_job_per_job_last_source_event_timestamp_seconds` | 最近已提交批次的源端事件时间（Unix 秒），不可用时为 `0`。 |
| `doris_fe_streaming_job_per_job_last_task_success_time_seconds` | 最近一次 Task 成功完成的时间（Unix 秒），尚无成功记录时为 `0`。 |

判断作业是否停滞时，先看积压是否持续增长，再检查最近成功时间和失败次数。上游没有新数据时，源端事件时间也可能长时间不变。

### FE 汇总指标

以下 Counter 汇总该 FE 上所有持续导入作业的统计值，不带作业标签。

| 指标 | 含义 |
| --- | --- |
| `doris_fe_streaming_job_total_rows` | 累计扫描行数。 |
| `doris_fe_streaming_job_filter_rows` | 累计过滤行数。 |
| `doris_fe_streaming_job_load_bytes` | 累计导入字节数。 |
| `doris_fe_streaming_job_task_execute_count` | 成功完成的 Task 总数。 |
| `doris_fe_streaming_job_task_execute_time` | 成功完成的 Task 累计执行时间（毫秒）。 |
| `doris_fe_streaming_job_task_failed_count` | 失败的 Task 总数。 |
| `doris_fe_streaming_job_get_meta_count` | 获取源端元数据的总次数，包含失败的尝试。 |
| `doris_fe_streaming_job_get_meta_latency` | 获取源端元数据的累计耗时（毫秒）。 |
| `doris_fe_streaming_job_get_meta_fail_count` | 获取源端元数据失败并导致作业暂停的次数。 |

## 配置 CDC 驱动和快照并行度

4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，指定 HTTP 或 HTTPS 地址下载 CDC JDBC 驱动需要全局 `ADMIN` 权限。没有该权限时，请使用集群预装的驱动。

在这些版本中，自动建表同步（`FROM ... TO ...`）会按执行 BE 的 CPU 核数自动选择快照并行度。4.1.6 和 4.2.0 将核数除以 2，开发版将核数除以 4，均向下取整且最少为 1。以 8 核 BE 为例，在默认上限下，4.1.6 和 4.2.0 可同时调度 4 个 split，开发版可同时调度 2 个。若希望保持原有的串行调度，在源端属性中设置 `"snapshot_parallelism" = "1"`。这一调整不改变 SQL 映射同步中 CDC Stream TVF 的默认值。

## 通用参数

<!-- 知识类型: 配置参数 -->

### FE 配置参数

| 参数                                 | 默认值 | 说明                                            |
| ------------------------------------ | ------ | ----------------------------------------------- |
| max_streaming_job_num                | 1024   | 最大的 Streaming 作业数量                        |
| job_streaming_task_exec_thread_num   | 10     | 用于执行 StreamingTask 的线程数                  |
| max_streaming_task_show_count        | 100    | StreamingTask 在内存中最多保留的 task 执行记录   |

### Job 通用导入配置参数

以下参数通过 `CREATE JOB ... PROPERTIES (...)` 配置。除特别说明外，MySQL、PostgreSQL 和 OceanBase 的持续导入作业均可使用。

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `max_interval` | `10` | 当上游没有新增数据时，空闲的调度间隔，单位为秒。只接受不小于 1 的整数，不支持 `10s` 等单位后缀。 |
| `compute_group` | 当前会话或用户默认计算组 | 仅存算分离模式支持，用于指定作业运行的计算组。显式设置时不能为空，用户必须具有该计算组的 USAGE 权限；未设置且当前会话、用户均没有可用的默认计算组时，创建作业失败。 |
| `session.<variable_name>` | 对应会话变量的默认值 | 仅 TVF 模式支持。为 Job 的 INSERT 任务设置会话变量，例如 `session.insert_max_filter_ratio`。变量名和值必须是 Doris 支持的有效会话变量。 |

`offset` 作为 Job Property 时不用于设置 CDC 作业的初始位点；创建作业时应在 `FROM MYSQL`、`FROM POSTGRES`、`FROM OCEANBASE` 或 `cdc_stream(...)` 的数据源参数中设置。暂停 CDC 作业后，可以通过 `ALTER JOB ... PROPERTIES ("offset" = '<json_offset>')` 重置位点；MySQL 和 OceanBase 使用 `{"file":"binlog.000001","pos":"154"}`，PostgreSQL 使用 `{"lsn":"12345678"}`。`ALTER JOB` 仅接受 JSON 形式的精确位点。

## 使用限制

<!-- 知识类型: 限制 / 不支持的边界 -->

同步范围、自动建表、一致性语义（exactly-once / at-least-once）已在[能力对比](#能力对比)中说明。本节只列出**不支持**的约束与行为。

### 主键表

仅支持同步**带主键**的上游表（两种同步方式均如此）。对应的 Doris 表为 **Unique Key 表**——自动建表同步下由 Doris 自动建成，SQL 映射同步下由你自己创建。无主键的表不支持。

### Schema Change（DDL）

DDL 同步仅适用于[自动建表方式同步](#能力对比)，SQL 映射方式不同步 DDL。默认自动同步支持的新增列、删除列操作。自 4.1.6 / 4.2.0 版本起，检测到不支持的列或主键变更时暂停作业，需手动处理后恢复；自行维护目标表结构时，可通过 `schema_change_behavior=ignore` 关闭结构同步。4.1.5 版本会跳过不支持的变更，且未提供关闭结构同步的参数。

支持范围、开关配置和恢复步骤见 [MySQL](./schema-change-mysql.md)、[PostgreSQL](./schema-change-postgresql.md) 和 [OceanBase](./schema-change-oceanbase.md) Schema Change 同步。

## FAQ

<!-- 知识类型: 常见问题 / 故障排查 -->

### 如何恢复因不支持的源端 Schema 变更而暂停的作业？ {#recover-from-an-unsupported-source-schema-change}

自 4.1.6 / 4.2.0 版本起，自动建表作业遇到 Doris 无法自动应用的源端 Schema 变更时，可能暂停并报告 `CANNOT_RESUME_ERR`，错误信息包含 `[SCHEMA_CHANGE_UNSUPPORTED]`。该错误不会触发自动恢复，需先检查并按需调整 Doris 目标表，再手动执行 [`RESUME JOB`](#恢复导入作业)。具体步骤见 [MySQL](./schema-change-mysql.md#不支持变更后的恢复)、[PostgreSQL](./schema-change-postgresql.md#不支持变更后的恢复) 和 [OceanBase](./schema-change-oceanbase.md#不支持变更后的恢复) Schema Change 同步中的恢复步骤。

### MySQL 连接报错 Public Key Retrieval is not allowed

**原因：** 配置的 MySQL 用户使用 SHA256 密码认证方式，需要通过 TLS 等协议传输密码。

**解决方案一：** 在 JDBC URL 中添加 `allowPublicKeyRetrieval=true` 参数：

```text
jdbc:mysql://127.0.0.1:3306?allowPublicKeyRetrieval=true
```

**解决方案二：** 将 MySQL 用户的认证方式改为 `mysql_native_password`：

```sql
ALTER USER 'username'@'%' IDENTIFIED WITH mysql_native_password BY 'password';
FLUSH PRIVILEGES;
```
