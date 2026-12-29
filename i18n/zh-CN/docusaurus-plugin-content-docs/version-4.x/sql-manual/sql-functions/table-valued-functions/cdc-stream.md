---
{
    "title": "CDC_STREAM | Table Valued Functions",
    "language": "zh-CN",
    "description": "CDC Stream 表函数（table-valued-function, tvf）可以让用户通过 CDC 方式读取关系型数据库（如 MySQL、PostgreSQL）的变更数据。单独使用时支持增量同步，配合 Job 使用时支持全量 + 增量同步。",
    "sidebar_label": "CDC_STREAM"
}
---

# CDC_STREAM

## 描述

CDC Stream 表函数（table-valued-function, tvf）可以让用户通过 CDC 方式读取关系型数据库（如 MySQL、PostgreSQL）的增量变更数据。通过集成 [Flink CDC](https://github.com/apache/flink-cdc) 的读取能力，持续读取数据库的变更日志（Binlog/WAL）并写入 Doris。

通常与 `CREATE JOB ON STREAMING` 配合使用，实现持续的单表 SQL 映射增量同步。详细使用方式请参考 [MySQL CDC SQL 映射同步](../../../data-operate/import/import-way/streaming-job/continuous-load-mysql-table.md) 和 [PostgreSQL CDC SQL 映射同步](../../../data-operate/import/import-way/streaming-job/continuous-load-postgresql-table.md)。

:::note
CDC Stream TVF 单独使用时仅支持增量数据同步，不支持全量快照读取。配合 [CREATE STREAMING JOB](../../sql-statements/job/CREATE-STREAMING-JOB.md) 使用时支持全量 + 增量同步。
:::

## 语法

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

## 必选参数

| 参数           | 描述                                                         |
|----------------|--------------------------------------------------------------|
| `type`         | 数据源类型，目前支持 `mysql` 和 `postgres`                    |
| `jdbc_url`     | JDBC 连接串，如 `jdbc:mysql://127.0.0.1:3306` 或 `jdbc:postgresql://127.0.0.1:5432/postgres` |
| `driver_url`   | JDBC 驱动 jar 包路径                                          |
| `driver_class` | JDBC 驱动类名，MySQL 为 `com.mysql.cj.jdbc.Driver`，PostgreSQL 为 `org.postgresql.Driver` |
| `user`         | 源端同步账号的用户名。MySQL 用户名不包含 `@主机` 部分。       |
| `password`     | 该同步账号的密码。                                            |
| `database`     | 数据库名                                                      |
| `table`        | 需要同步的表名                                                |

## 可选参数

| 参数                 | 默认值  | 描述                                                         |
|----------------------|---------|--------------------------------------------------------------|
| `schema`             | -       | Schema 名称，PostgreSQL 必填                                  |
| `offset`             | latest  | `latest`：仅增量；`initial`：全量 + 增量；另支持 `snapshot`、`earliest`（仅 MySQL）、或一个 JSON 形式的 binlog/LSN 位点 |
| `snapshot_split_size`  | 40960（4.1.4 之前为 8096）    | split 的大小（行数），全量同步时表会被切分成多个 split |
| `snapshot_parallelism` | 1       | 全量阶段的并行度，即单次 Task 最多调度的 split 数量 |
| `skip_snapshot_backfill` | `true`（4.2.1 前为 `false`） | 是否跳过快照期间的增量回填。设为 `false` 可开启回填，实现 exactly-once 语义。 |

## 注意事项

1. CDC Stream TVF 单独使用时仅支持增量数据同步；配合 `CREATE JOB ON STREAMING` 使用时支持全量 + 增量同步。
2. 通常需要配合 `CREATE JOB ON STREAMING` 使用，不建议直接在普通查询中使用。
3. 使用 MySQL 类型时，需要在 MySQL 端开启 Binlog（`binlog_format=ROW`）。
4. 使用 PostgreSQL 类型时，需要开启逻辑复制（`wal_level=logical`）。
5. 自 4.2.1 起，SQL 映射同步默认跳过快照回填，采用 at-least-once 语义。从全量切换到增量同步时，可能重复处理快照期间的变更。存算分离模式下，开启回填后若快照分片过多，累计位点信息可能超出元数据大小限制，导致提交失败。

自 4.1.5 版本起，配合 Streaming Job 使用时，CDC 操作以作业创建者身份检查 Doris 权限，且失败任务不会走普通任务的自动重试流程。详见[持续导入的身份与失败处理](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md#cdc-任务身份与失败处理415-起)。

## 示例

- 从 MySQL 持续同步单表数据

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

- 从 PostgreSQL 持续同步单表数据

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

- 指定列映射和数据转换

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
