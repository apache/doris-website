---
{
    "title": "ALTER VIEW",
    "language": "zh-CN",
    "description": "修改 Doris 内部视图的定义，或在使用 Hive Metastore 的 Iceberg Catalog 中为已有的 Iceberg 视图添加或修改 Doris SQL。"
}
---

## 描述

`ALTER VIEW ... AS` 用于修改 Doris 内部视图的定义。

自 5.0.0 版本起，Doris 支持用 `ADD DIALECT` 和 `MODIFY DIALECT` 为已有的 Iceberg 视图添加或修改 Doris SQL。这两个子句仅适用于开启方言模式的 Iceberg HMS Catalog，不改变其他方言的 SQL、视图声明的列或视图属性。

## 语法

修改 Doris 内部视图时，使用以下语法。

```sql
ALTER VIEW [<db_name>.]<view_name>
 [(<column_definition>)]
AS <query_stmt>
```

`<column_definition>` 的语法如下。

```sql
column_definition:
    <column_name> [COMMENT '<comment>'] [,...]
```

添加或修改 Iceberg 视图中的 Doris SQL 时，使用以下两种语法之一。

```sql
ALTER VIEW [[<catalog_name>.]<db_name>.]<view_name> ADD DIALECT AS <query_stmt>
ALTER VIEW [[<catalog_name>.]<db_name>.]<view_name> MODIFY DIALECT AS <query_stmt>
```

先用 [SHOW VIEW DIALECTS](./SHOW-VIEW-DIALECTS.md) 查看视图当前版本中的 SQL。方言名不区分大小写，`DIALECT` 后直接写 `AS` 和查询语句。

| 视图当前版本 | 使用的子句 | 效果 |
| --- | --- | --- |
| 没有 Doris SQL | `ADD DIALECT` | 在已有的 SQL 之后追加一段 `doris` 方言的 SQL。已有 Doris SQL 时执行会报错。 |
| 已有 Doris SQL | `MODIFY DIALECT` | 替换 Doris SQL，保留其位置和方言名的原始大小写。SQL 文本与原文完全相同时不写入。没有 Doris SQL 时执行会报错。 |

## 必选参数

**1. `<view_name>`**
> 要修改的视图的标识符（即名称）。

**2. `<query_stmt>`**
> 定义视图的 SELECT 查询语句。添加或修改 Iceberg 视图中的 Doris SQL 时，查询结果必须符合视图已有的列定义，见[注意事项](#注意事项)。

## 可选参数

**1. `<db_name>`**
> 视图所在的数据库名称。如果未指定，则默认为当前数据库。

**2. `<column_definition>`**
> 仅用于 Doris 内部视图。`<column_name>` 为列名，`<comment>` 为列的注释。

**3. `<catalog_name>`**
> Iceberg 视图所在的 Catalog 名称，默认为当前 Catalog。指定 Catalog 名时也需要指定数据库名。

## 权限控制

| 权限 | 对象 | 说明 |
| --- | --- | --- |
| ALTER_PRIV | 目标视图 | 修改视图需要该权限。 |
| SELECT_PRIV | 查询读取的表、视图、物化视图 | 需要对查询读取的列有查询权限，包括子查询读取的列。 |

执行 `ADD DIALECT` 或 `MODIFY DIALECT` 时，无需目标视图本身的 `SELECT_PRIV`。如果要查询该视图来验证结果，还需获得这项权限。

## 注意事项

以下说明仅适用于 `ADD DIALECT` 和 `MODIFY DIALECT`。

- 仅支持开启方言模式的 Iceberg HMS Catalog（`type = iceberg`、`iceberg.catalog.type = hms`、`iceberg.view.dialect-mode = true`）。Catalog 使用的 Hive 配置必须启用 Iceberg 的 Metastore 锁（`iceberg.engine.hive.lock-enabled`，默认为 `true`）。配置和示例见[为 Iceberg 视图添加或修改 Doris SQL](../../../../lakehouse/catalogs/iceberg-catalog.mdx#add-doris-sql-to-view)。
- 不支持 Iceberg REST Catalog 或 Hive Catalog。目标必须是已有的 Iceberg 视图，不支持表、传统 Hive 视图或要求以定义者权限执行的视图（`security = definer`）。
- Doris 按默认 SQL 模式解析查询，使用视图记录的命名空间和 [Catalog 映射](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-name-resolution)解析表名。查询不能包含 `INTO OUTFILE`，也不能直接或间接引用目标视图自身。
- 查询返回的列数、顺序和列名必须与视图声明一致，列名不区分大小写。每列的类型必须与声明的类型相同，或可[放宽为声明的类型](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-columns)。例如 `INT` 可以放宽为 `BIGINT`，反向转换需要显式使用 `CAST`。写入时不检查顶层列是否允许为 `NULL`。
- Doris 写入的视图版本将写入引擎记为 `doris`。其他未开启方言模式的 Iceberg Catalog 读取该版本时也会选择 Doris SQL。

## 示例

### 修改 Doris 内部视图

```sql
ALTER VIEW example_db.example_view
(
  c1 COMMENT "column 1",
  c2 COMMENT "column 2",
  c3 COMMENT "column 3"
)
AS SELECT k1, k2, SUM(v1) FROM example_table
GROUP BY k1, k2;
```

### 添加和修改 Iceberg 视图中的 Doris SQL

假设 `iceberg_hms` 是已开启方言模式的 Iceberg HMS Catalog，视图 `demo_db.v_demo` 只保存了 Spark SQL，声明了一列 `declared_col INT`。以下示例用不同的常量演示 Doris 执行的是哪段 SQL。

```sql
ALTER VIEW iceberg_hms.demo_db.v_demo
ADD DIALECT AS SELECT CAST(42 AS INT) AS declared_col;

SELECT * FROM iceberg_hms.demo_db.v_demo;
```

```text
+--------------+
| declared_col |
+--------------+
|           42 |
+--------------+
```

此时视图已经有了 Doris SQL。用 `MODIFY DIALECT` 替换它，再查询视图。

```sql
ALTER VIEW iceberg_hms.demo_db.v_demo
MODIFY DIALECT AS SELECT CAST(43 AS INT) AS declared_col;

SELECT * FROM iceberg_hms.demo_db.v_demo;
```

```text
+--------------+
| declared_col |
+--------------+
|           43 |
+--------------+
```

如果将查询中的别名写成 `AS other_col`，Doris 会提示使用 `AS declared_col`。可以用 `DESC iceberg_hms.demo_db.v_demo` 查看视图声明的列。
