---
{
    "title": "BUILD INDEX",
    "language": "zh-CN",
    "description": "为 OLAP 表或指定分区补建历史数据的索引。存算一体模式必须指定索引名，存算分离模式必须省略索引名。"
}
---

## 描述

为 OLAP 表或指定分区补建历史数据的索引。存算一体模式必须指定索引名，存算分离模式必须省略索引名。

## 语法

```sql
-- 存算一体
BUILD INDEX <index_name> ON <table_name> [partition_list]

-- 存算分离
BUILD INDEX ON <table_name> [partition_list]
```

其中：

```sql
partition_list
  : PARTITION (<partition_name1>[ , partition_name2 ][ ... ])
```

## 必选参数

**1. `<index_name>`（仅存算一体）**

> 指定索引的标识符（即名称），在其所在的表（Table）中必须唯一。
>
> 标识符必须以字母字符（如果开启 unicode 名字支持，则可以是任意语言文字的字符）开头，并且不能包含空格或特殊字符，除非整个标识符字符串用反引号括起来（例如`My Object`）。
>
> 标识符不能使用保留关键字。
>
> 有关更多详细信息，请参阅标识符要求和保留关键字。

**2. `<table_name>`**

> 指定表的标识符（即名称），在其所在的数据库（Database）中必须唯一。
>
> 标识符必须以字母字符（如果开启 unicode 名字支持，则可以是任意语言文字的字符）开头，并且不能包含空格或特殊字符，除非整个标识符字符串用反引号括起来（例如`My Object`）。
>
> 标识符不能使用保留关键字。
>
> 有关更多详细信息，请参阅标识符要求和保留关键字。

## 可选参数

**1.`<partition_list>`**

> 指定分区的标识符（即名称）列表，以逗号分割，在其所在的表（Table）中必须唯一。
>
> 标识符必须以字母字符（如果开启 unicode 名字支持，则可以是任意语言文字的字符）开头，并且不能包含空格或特殊字符，除非整个标识符字符串用反引号括起来（例如`My Object`）。
>
> 标识符不能使用保留关键字。
>
> 有关更多详细信息，请参阅标识符要求和保留关键字。

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限（Privilege） | 对象（Object） | 说明（Notes）                 |
| :---------------- | :------------- | :---------------------------- |
| ALTER_PRIV        | 表（Table）    | BUILD INDEX 属于表 ALTER 操作 |

## 注意事项

- 存算分离模式按表补建，指定索引名会报 `Not support specify index name in cloud mode`。表中存在不支持轻量索引变更的索引时，操作会失败。
- 自 4.2.0 起，存算分离模式支持补建 [SNII 分词倒排索引](../../../../table-design/index/inverted-index/overview.md#使用-snii-存储倒排索引)。其他格式的分词倒排索引由 Schema Change 构建历史数据，无需执行本命令。不支持对 VARIANT 列补建索引。含 VARIANT 值索引的表不允许对任何列执行本命令。
- 普通 BloomFilter 索引不适用。

- BUILD INDEX 的进度可以通过 SHOW BUILD INDEX 查看

## 示例

在存算分离模式下，若表 `request_logs` 已有的 SNII 倒排索引需要补建历史数据，执行以下语句后检查任务是否达到 `FINISHED`。

```sql
BUILD INDEX ON request_logs;
SHOW BUILD INDEX;
```

以下示例适用于存算一体模式。

- 在 table1 整个表上构建索引 index1

    ```sql
    BUILD INDEX index1 ON table1
    ```

- 在 table1 的分区 p1 和 p2 上构建索引 index1

    ```sql
    BUILD INDEX index1 ON table1 PARTITION(p1, p2)
    ```

