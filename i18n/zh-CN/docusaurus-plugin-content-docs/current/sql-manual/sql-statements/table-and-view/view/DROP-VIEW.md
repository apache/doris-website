---
{
    "title": "DROP VIEW",
    "language": "zh-CN",
    "description": "在当前或指定的数据库中删除一个视图。"
}
---

## 描述

在当前或指定的数据库中删除一个视图。

在外部 Catalog 中执行删除操作前，请先核对对象类型。Doris 4.1.6 和 4.2.0 会拒绝用 `DROP VIEW` 删除表，即使指定了 `IF EXISTS`。当前开发版本的插件式外部 Catalog 可能按实际对象类型执行删除。请勿依赖语句类型或 `IF EXISTS` 防止误删表。要删除表，请使用 `DROP TABLE`。

## 语法

```sql
DROP VIEW [ IF EXISTS ] <name>
```

## 必选参数

`<name>`  : 要删除的视图名称。

## 可选参数

`[IF EXISTS]`

如果指定此参数，当视图不存在时不会抛出错误，而是直接跳过删除操作。

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限（Privilege） | 对象（Object） | 说明（Notes） |
| :---------------- | :------------- | :------------ |
| DROP_PRIV         | 表（Table）    |               |

## 注意事项

已删除的视图无法恢复，必须重新创建。

## 示例

```sql
CREATE VIEW vtest AS SELECT 1, 'test';
DROP VIEW IF EXISTS vtest;
```


