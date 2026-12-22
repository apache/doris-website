---
{
    "title": "DROP VIEW",
    "language": "zh-CN",
    "description": "在当前或指定的数据库中删除一个视图。"
}
---

## 描述

在当前或指定的数据库中删除一个视图。

自 4.1.6 / 4.2.0 起，在外部 Catalog 中删除对象时会校验对象类型。目标是表时，即使指定 `IF EXISTS`，`DROP VIEW` 也会报错。请核实对象类型后再使用 `DROP TABLE`。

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


