---
{
    "title": "SHOW CREATE VIEW",
    "language": "zh-CN",
    "description": "显示指定视图创建时的 CREATE VIEW 语句。"
}
---

## 描述

显示指定视图创建时的 CREATE VIEW 语句。

## 语法

```sql
SHOW CREATE VIEW [[<catalog_name>.]<db_name>.]<name>
```

## 必选参数

`<name>` 为视图名称。可用 `<db_name>` 或 `<catalog_name>.<db_name>` 限定名称。省略的 Catalog 和数据库分别使用当前值。

## 返回结果

- View: 查询的视图名称。
- Create View: 数据库中持久化的 SQL 语句。
- character_set_client: 表示创建视图时会话中 character_set_client 系统变量的值。
- collation_connection: 表示创建视图时会话中 collation_connection 系统变量的值。

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限（Privilege） | 对象（Object） | 说明（Notes） |
| :---------------- | :------------- | :------------ |
| SHOW_VIEW_PRIV    | 表（Table）    |               |

对外部 Catalog 中的视图执行此命令时，需要具有该视图的 SELECT_PRIV、LOAD_PRIV、ALTER_PRIV、CREATE_PRIV、DROP_PRIV、SHOW_VIEW_PRIV 中的任一权限。

视图信息还可以通过 INFORMATION_SCHEMA.VIEWS 表查询。

## 注意事项

- 未开启方言模式时，请使用 `SHOW CREATE TABLE` 查看外部视图的创建语句。
- 自 5.0.0 版本起，在 Iceberg Catalog（`iceberg.catalog.type` 为 `rest` 或 `hms`）或支持方言模式的 Hive Catalog 上开启 `iceberg.view.dialect-mode` 后，可以对其中的视图执行此命令。对于 Iceberg 视图，返回的 `CREATE VIEW` 语句包含视图声明的列名和选中的 Doris SQL。视图没有 Doris SQL 时报错。如需查看视图中保存的各段 SQL，以及 Doris 执行的是哪一段，可以使用 [SHOW VIEW DIALECTS](./SHOW-VIEW-DIALECTS.md)。详见 [Iceberg 视图的方言模式](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-show)。

## 示例

```sql
CREATE VIEW vtest AS SELECT 1, 'test';
SHOW CREATE VIEW vtest;
```

查询结果：

```sql
+-------+------------------------------------------+----------------------+----------------------+
| View  | Create View                              | character_set_client | collation_connection |
+-------+------------------------------------------+----------------------+----------------------+
| vtest | CREATE VIEW `vtest` AS SELECT 1, 'test'; | utf8mb4              | utf8mb4_0900_bin     |
+-------+------------------------------------------+----------------------+----------------------+

```


