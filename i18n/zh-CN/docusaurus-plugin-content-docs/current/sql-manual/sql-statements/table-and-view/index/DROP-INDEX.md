---
{
    "title": "DROP INDEX",
    "language": "zh-CN",
    "description": "删除表上的索引，或仅删除指定分区的倒排索引文件并保留表级索引定义。"
}
---

## 描述

删除表上的索引，或仅删除指定分区的倒排索引文件并保留表级索引定义。

## 语法

```sql
DROP INDEX [ IF EXISTS ] <index_name> ON [ <db_name> . ] <table_name>
    [ PARTITION ( <partition_name> [, ...] ) ];

ALTER TABLE [ <db_name> . ] <table_name> DROP INDEX [ IF EXISTS ] <index_name>
    [ PARTITION ( <partition_name> [, ...] ) ];
```

## 必选参数

**1. `<index_name>`**：索引名称。

**2. `<table_name>`**：索引归属的表名。

## 可选参数

**1. `<db_name>`**：库名，选填，不填默认当前库。

**2. `IF EXISTS`**：索引不存在时跳过。索引存在但分区名有误时仍报错。

**3. `PARTITION`**：指定一个或多个分区名，也可写作 `PARTITIONS`。省略此子句会删除整张表上的索引定义，适用于倒排索引和 ANN 索引。当前开发版本不允许使用 `DROP INDEX` 删除 VARIANT 值索引。

### 按分区删除的限制

当前开发版本和 4.1 系列（自 4.1.6 起）支持按分区删除倒排索引文件。4.2.0 不支持此语法。

- 仅支持存算一体模式的分区表，FE 配置 [enable_light_index_change](../../../../admin-manual/config/fe-config.md#enable_light_index_change) 必须为 `true`（默认值）。
- 当前开发版本要求目标分区仅包含本地数据。如果表或目标分区配置了存储策略，或分区中已有远端数据，操作会失败。启用 Changelog 的表也不支持按分区删除索引。
- 只支持非 VARIANT 列的倒排索引。请显式列出已有的正式分区，不能使用临时分区或 `PARTITIONS (*)`。
- 一条 `ALTER TABLE` 中不能同时执行此操作和其他变更。同一索引在目标分区有未结束的构建或删除任务时，请等任务结束后重试。分区改名不会消除冲突。

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限         | 对象       | 说明                      |
|:-----------|:---------|:------------------------|
| ALTER_PRIV | 表（Table） | DROP INDEX 属于表 ALTER 操作 |

## 示例

### 删除整张表上的索引

```sql
DROP INDEX IF EXISTS index_name ON table1;
```

### 仅清理历史分区的索引文件

以下示例在当前数据库中创建一张测试表，需要建表、写入、查询和修改表的权限。

```sql
CREATE TABLE index_demo (
    id INT NOT NULL,
    tag VARCHAR(50),
    INDEX idx_tag (tag) USING INVERTED
)
DUPLICATE KEY(id)
PARTITION BY RANGE(id) (
    PARTITION p1 VALUES LESS THAN (100),
    PARTITION p2 VALUES LESS THAN (200)
)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO index_demo VALUES (10, 'old'), (110, 'new');
DROP INDEX idx_tag ON index_demo PARTITION (p1);
SHOW BUILD INDEX WHERE TableName = 'index_demo';
```

删除任务异步执行。等待对应任务的状态变为 `FINISHED`，再检查表定义和数据。

```sql
SHOW INDEX FROM index_demo;
SELECT id, tag FROM index_demo ORDER BY id;
```

`SHOW INDEX` 仍列出 `idx_tag`。只有 `p1` 中已有的索引文件被删除，`p2` 的索引不变。两行数据都保留。

```text
10   old
110  new
```

删除文件不会禁止后续写入生成索引。需要为 `p1` 的历史数据恢复索引时，可执行 [BUILD INDEX](./BUILD-INDEX.md)，再用 [SHOW BUILD INDEX](./SHOW-BUILD-INDEX.md) 确认任务完成。

```sql
BUILD INDEX idx_tag ON index_demo PARTITION (p1);
SHOW BUILD INDEX WHERE TableName = 'index_demo';
```
