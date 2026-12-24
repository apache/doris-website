---
{
    "title": "INDEX_DISK_USAGE",
    "language": "zh-CN",
    "description": "统计 Doris 内表的倒排索引和 ANN 索引占用的磁盘空间，按分区、索引、Tablet、Rowset 或 Segment 定位存储开销。"
}
---

## 描述

自 4.2.0 起，`INDEX_DISK_USAGE` 表值函数读取 internal Catalog 中 OLAP 表的索引文件元数据，按指定粒度返回倒排索引和 ANN 索引的磁盘占用。需要对目标表具有 `SHOW` 权限。每个 Tablet 选取一个 BE 读取，结果不累加所有副本的磁盘用量。

:::caution 大表请谨慎使用

查询会访问所选分区内的索引文件，在大表或对象存储上可能产生大量 I/O。建议先在低峰期通过 `partitions` 限定一个分区，保留默认的 `level="tablet"` 和 `position_detail="false"`，确认开销后再分批扩大范围。

FE 按所选分区的基表和全部可见 Rollup 的 Tablet 总数检查上限。`indexes` 可缩小索引明细范围，但不会减少这个计数。外层 `WHERE` 或 `LIMIT` 也不能替代 `partitions`。SNII 位置明细需要额外读取词典，只有排查位置数据开销时才建议开启。

:::

## 语法

```sql
INDEX_DISK_USAGE(
    "database" = "<database>",
    "table" = "<table>"
    [, "partitions" = "<partition_list>"]
    [, "indexes" = "<index_list>"]
    [, "level" = "<level>"]
    [, "position_detail" = "<position_detail>"]
)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `database` | 必填，非空字符串，internal Catalog 中的数据库名 |
| `table` | 必填，非空字符串，数据库中的 OLAP 表名。不支持视图和外表 |
| `partitions` | 可选，逗号分隔的正式分区名列表。默认选取全部正式分区，不包含临时分区 |
| `indexes` | 可选，逗号分隔的倒排或 ANN 索引名列表。默认统计全部索引并包含共享容器开销。指定后只返回匹配的索引记录 |
| `level` | 可选字符串，默认 `tablet`。设为 `rowset` 或 `segment` 可查看更细粒度的记录 |
| `position_detail` | 可选布尔字符串，默认 `false`。设为 `true` 时，对保存位置信息的 SNII 词项索引从倒排列表字节数中拆出位置字节数，不改变总量 |

所有参数均按字符串传入。没有过滤条件时，省略相应的可选参数，不要传入字符串 `"NULL"`。

[会话变量](../../basic-element/session-variables.md#index_disk_usage_max_tablets) `index_disk_usage_max_tablets` 默认限制为 20000 个 Tablet。启用 `position_detail` 时还需满足 `index_disk_usage_position_detail_max_tablets`，默认 10000。超过任一适用上限时，查询会报错。请先减少分区数，避免直接提高上限。

## 返回值

返回一张表。每个统计单元可能包含多个索引、子路径或结构的记录。名称无法从当前表结构解析时，相应字段为 `NULL`。不适用或无法拆分的组件也可能为 `NULL`，不能一概当成零。

| 列名 | 类型 | 说明 |
| --- | --- | --- |
| `PARTITION_NAME`、`MATERIALIZED_INDEX_NAME` | VARCHAR | 分区名、基表或 Rollup 名 |
| `TABLET_ID`、`BACKEND_ID` | BIGINT | Tablet 和本次读取它的 BE |
| `ROWSET_ID` | VARCHAR | Rowset 标识，`tablet` 粒度为 `NULL` |
| `SEGMENT_ID` | INT | Segment 标识，仅 `segment` 粒度返回 |
| `INDEX_ID` | BIGINT | 索引 ID。对于共享容器记录，此列为 `NULL` |
| `INDEX_NAME`、`INDEX_TYPE`、`COLUMN_NAME`、`INDEX_SUFFIX` | VARCHAR | 索引名、类型（`INVERTED` 或 `ANN`）、列名及索引后缀。共享容器行没有对应的单个索引 |
| `STRUCTURE`、`STORAGE_FORMAT` | VARCHAR | 结构为 `TERM`、`BKD`、`ANN` 或 `CONTAINER`。存储格式例如 `V3`、`SNII` |
| `SEGMENT_COUNT`、`ROW_COUNT` | BIGINT | 该记录覆盖的 Segment 数和行数。多个索引可覆盖同一批行，不能跨索引相加推算表行数 |
| `TOTAL_BYTES` | BIGINT | 该记录的总字节数。统计索引文件总大小时不指定 `indexes`，并保留 `CONTAINER` 行 |
| `DICT_BYTES`、`POSTING_BYTES` | BIGINT | 词典、倒排列表的字节数 |
| `POSITION_BYTES` | BIGINT | 位置数据字节数。保存位置的 SNII 词项索引默认将这部分计入 `POSTING_BYTES`，本列为 `NULL`。不保存位置的 SNII 词项索引返回 0 |
| `STATS_BYTES`、`OTHER_BYTES` | BIGINT | 统计元数据和其他字节数。共享容器的开销计入 `OTHER_BYTES` |
| `STATS_SOURCE` | VARCHAR | 4.2.0 中为 `FILE`，数据来自索引文件 |

## 示例

### 从一个分区开始

以下示例需要建库、建表、导入和查询权限。单副本配置仅用于演示。

```sql
CREATE DATABASE IF NOT EXISTS index_usage_demo;
USE index_usage_demo;

CREATE TABLE request_events (
    day_id INT,
    id BIGINT,
    message STRING,
    INDEX idx_message (message) USING INVERTED
        PROPERTIES ("parser" = "english", "support_phrase" = "true")
)
DUPLICATE KEY(day_id, id)
PARTITION BY RANGE(day_id) (
    PARTITION p1 VALUES LESS THAN (2),
    PARTITION p2 VALUES LESS THAN (3)
)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1", "inverted_index_storage_format" = "SNII");

INSERT INTO request_events VALUES
    (1, 1, 'network timeout'), (1, 2, 'network available'), (2, 3, 'timeout');

SELECT PARTITION_NAME, INDEX_NAME, STRUCTURE, SUM(TOTAL_BYTES) > 0 AS has_bytes
FROM INDEX_DISK_USAGE(
    "database" = "index_usage_demo", "table" = "request_events",
    "partitions" = "p1", "indexes" = "idx_message"
)
GROUP BY PARTITION_NAME, INDEX_NAME, STRUCTURE;
```

```text
+----------------+-------------+-----------+-----------+
| PARTITION_NAME | INDEX_NAME  | STRUCTURE | has_bytes |
+----------------+-------------+-----------+-----------+
| p1             | idx_message | TERM      |         1 |
+----------------+-------------+-----------+-----------+
```

查看实际字节数时，将 `SUM(TOTAL_BYTES) > 0` 换成 `SUM(TOTAL_BYTES)`。结果取决于文件布局和 Compaction 进度。

### 检查 Segment 和共享开销

```sql
SELECT STRUCTURE, INDEX_NAME, COUNT(SEGMENT_ID) > 0 AS has_segment
FROM INDEX_DISK_USAGE(
    "database" = "index_usage_demo", "table" = "request_events",
    "partitions" = "p1", "level" = "segment", "position_detail" = "true"
)
GROUP BY STRUCTURE, INDEX_NAME
ORDER BY STRUCTURE;
```

```text
+-----------+-------------+-------------+
| STRUCTURE | INDEX_NAME  | has_segment |
+-----------+-------------+-------------+
| CONTAINER | NULL        |           1 |
| TERM      | idx_message |           1 |
+-----------+-------------+-------------+
```

本例没有指定 `indexes`，因此还会返回共享容器的开销。若只需比较各索引的大小，可指定 `indexes` 并省略位置明细。
