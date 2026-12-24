---
{
    "title": "SHOW VIEW DIALECTS",
    "language": "zh-CN",
    "description": "列出 Iceberg Catalog 或 Hive Catalog 中视图保存的 SQL，并标出 Doris 查询该视图时执行的是哪一段。"
}
---

## 描述

列出外部视图中保存的 representation，并标出 Doris 选中的 SQL。开启 [Iceberg 视图的方言模式](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode)后，可以用该语句确认视图的当前版本是否有可执行的 Doris SQL。Doris 选不出可执行的 SQL 时，结果中会给出原因。

该语句自 5.0.0 版本开始支持。

## 语法

```sql
SHOW VIEW DIALECTS FROM [[<catalog_name>.]<db_name>.]<view_name>
```

## 必选参数

**1. `<view_name>`**
> 视图名称。

## 可选参数

**1. `<catalog_name>`**
> 视图所在的 Catalog，未指定时为当前 Catalog。

**2. `<db_name>`**
> 视图所在的数据库，未指定时为当前数据库。指定 Catalog 名时也需要指定数据库名。

## 返回值

| 列 | 说明 |
|---|---|
| `View` | 视图名称。 |
| `Kind` | Doris 读取该视图的方式，决定返回哪些行，见下表。 |
| `Version` | 视图的当前版本号。仅 `Kind` 为 `ICEBERG_VIEW` 时有值，其他情况下为空。 |
| `Dialect` | SQL 的方言名。`Kind` 为 `ICEBERG_VIEW` 时保留视图中记录的原始拼写。没有方言名的 representation 会以尖括号显示类型，例如 `<type>`。 |
| `Selected` | 为 `true` 的一行就是 Doris 查询该视图时执行的 SQL。 |
| `Sql` | SQL 文本。 |
| `Diagnostic` | Doris 选不出可执行的 SQL 时显示原因，每一行都相同；能选出时为空。 |

`Kind` 的取值：

| `Kind` | 适用情况 | 返回的行 |
|---|---|---|
| `LEGACY` | Catalog 未开启方言模式。 | 只返回一行，即 Doris 按默认规则执行的 SQL，视图中的其他 SQL 不显示。对于 Hive Catalog 中的视图和 Iceberg Catalog 中的传统 Hive 视图，`Dialect` 为 `hive`，`Sql` 为 Hive Metastore 中保存的 SQL。默认规则见 [SQL 选择规则](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-sql-selection)。 |
| `ICEBERG_VIEW` | Catalog 开启了方言模式，视图为 Iceberg 视图。 | 视图当前版本中的每个 representation 各返回一行，按保存顺序排列。没有 representation 时，返回一行诊断信息，`Dialect` 和 `Sql` 为空。 |
| `HIVE_VIEW` | Catalog 开启了方言模式，视图为传统 Hive 视图。 | 只返回一行，即视图中的 HiveQL，`Dialect` 为 `hive`。 |

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限（Privilege） | 对象（Object） | 说明（Notes） |
| :---------------- | :------------- | :------------ |
| SELECT_PRIV、LOAD_PRIV、ALTER_PRIV、CREATE_PRIV、DROP_PRIV、SHOW_VIEW_PRIV 中的任一权限 | 视图（View） | 不需要视图所读取的表的权限 |

## 注意事项

- 用于 Iceberg 视图和 Hive 视图等外部视图。对 Doris 内部视图或表执行时，通过权限检查后会报错 `SHOW VIEW DIALECTS requires an external view`。对异步物化视图执行时，错误信息提示改用 `SHOW CREATE MATERIALIZED VIEW`。
- 未开启方言模式时只返回一行，看不到视图中保存的其他 SQL。要查看 Iceberg 视图中的全部 SQL，例如确认视图是否已有 Doris SQL，需要在开启方言模式的 Catalog 中执行。如果不想改变现有 Catalog 的行为，可以另建一个连接同一元数据服务、开启方言模式的 Catalog，见[使用示例](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-example)。
- Doris 在选择 representation 时不分析其 SQL。`Selected = true` 表示已选中该条记录。实际查询仍可能在分析或执行时失败，例如缺少 Catalog 映射或所引用表的权限不足。
- `Diagnostic` 只在 `Kind` 为 `ICEBERG_VIEW` 时可能有值，内容与查询该视图时的报错相同：

| `Diagnostic` | 原因 |
|---|---|
| `View <视图名>: no executable SQL representation. Stored dialects: [<方言列表>], enabled converters: []` | 视图中没有 Doris SQL。`Stored dialects` 列出视图中保存的方言名（转为小写）。`enabled converters` 为预留信息，目前总是为空。 |
| `View <视图名>: duplicate SQL dialect <方言名>` | 视图中有多段 SQL 的方言名相同（不区分大小写），例如同时有 `doris` 和 `DORIS`。 |
| `View <视图名>: invalid SQL representation with an empty dialect or SQL` | 视图中某段 SQL 的方言名或 SQL 文本为空。 |

自 5.0.0 版本起，在开启方言模式的 Iceberg HMS Catalog 中，如果视图缺少 Doris SQL，可以用 [ALTER VIEW ... ADD DIALECT](./ALTER-VIEW.md) 添加。要修改已有的 Doris SQL，请使用 `MODIFY DIALECT`。

## 示例

以下示例沿用 Iceberg Catalog 文档中[使用示例](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-example)的 Catalog 和视图：`iceberg_ctl` 使用默认设置，`iceberg_view_ctl` 开启了方言模式，两者连接同一个 Iceberg REST Catalog；视图 `v_demo` 保存了 `spark` 和 `doris` 两段 SQL，当前版本记录的写入引擎为 Spark；视图 `v_spark_only` 只保存了一段 `spark` 方言的 SQL。

开启方言模式时，命令会显示每个已保存的 representation。`doris` 一行的 `Selected` 为 `true`，表示 Doris 选中了这段 SQL。

```sql
SHOW VIEW DIALECTS FROM iceberg_view_ctl.demo_db.v_demo;
```

```text
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
| View   | Kind         | Version | Dialect | Selected | Sql                                   | Diagnostic |
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
| v_demo | ICEBERG_VIEW | 2       | spark   | false    | SELECT CAST(7 AS INT) AS spark_value  |            |
| v_demo | ICEBERG_VIEW | 2       | doris   | true     | SELECT CAST(42 AS INT) AS doris_value |            |
+--------+--------------+---------+---------+----------+---------------------------------------+------------+
```

视图没有 Doris SQL 时，所有行的 `Selected` 都为 `false`，`Diagnostic` 显示原因。查询该视图时报同样的错误：

```sql
SHOW VIEW DIALECTS FROM iceberg_view_ctl.demo_db.v_spark_only\G
```

```text
*************************** 1. row ***************************
      View: v_spark_only
      Kind: ICEBERG_VIEW
   Version: 1
   Dialect: spark
  Selected: false
       Sql: SELECT CAST(7 AS INT) AS spark_value
Diagnostic: View v_spark_only: no executable SQL representation. Stored dialects: [spark], enabled converters: []
```

在未开启方言模式的 Catalog 中，只返回 Doris 按默认规则执行的 SQL。`v_demo` 的当前版本由 Spark 写入，所以返回的是 Spark SQL，看不到其中的 Doris SQL：

```sql
SHOW VIEW DIALECTS FROM iceberg_ctl.demo_db.v_demo;
```

```text
+--------+--------+---------+---------+----------+--------------------------------------+------------+
| View   | Kind   | Version | Dialect | Selected | Sql                                  | Diagnostic |
+--------+--------+---------+---------+----------+--------------------------------------+------------+
| v_demo | LEGACY |         | spark   | true     | SELECT CAST(7 AS INT) AS spark_value |            |
+--------+--------+---------+---------+----------+--------------------------------------+------------+
```
