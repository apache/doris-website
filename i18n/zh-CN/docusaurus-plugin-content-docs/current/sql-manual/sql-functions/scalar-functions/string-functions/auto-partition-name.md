---
{
    "title": "AUTO_PARTITION_NAME",
    "language": "zh-CN",
    "description": "AUTOPARTITIONNAME 函数用于生成自动分区的分区名称。支持两种模式：RANGE 模式按时间单位生成分区名，LIST 模式根据字符串生成分区名。"
}
---

## 描述

AUTO_PARTITION_NAME 函数用于生成自动分区的分区名称。支持两种模式：RANGE 模式按时间单位生成分区名，LIST 模式根据字符串生成分区名。

自 Apache Doris 2.1.6 版本开始支持。

## 语法

```sql
AUTO_PARTITION_NAME('RANGE', <unit>, <datetime>)
AUTO_PARTITION_NAME('LIST', <value>[, <value> ...])
```

## 参数

| 参数 | 说明 |
| ----------- | ----------------------------------------- |
| `'RANGE'` | RANGE 分区模式，根据时间生成分区名 |
| `'LIST'` | LIST 分区模式，根据字符串值生成分区名 |
| `<unit>` | RANGE 模式的时间单位：`year`、`month`、`day`、`hour`、`minute`、`second`。类型：VARCHAR |
| `<datetime>` | RANGE 模式的日期时间值。类型：DATETIME |
| `<value>` | LIST 模式的分区值（可多个）。类型：VARCHAR |

## 返回值

返回 VARCHAR 类型，为生成的分区名称。

特殊情况：
- RANGE 模式：分区名格式为 `pYYYYMMDDHHMMSS`，根据 unit 截断到对应精度
- LIST 模式：分区名格式为 `p<value><length>`，多个值用长度分隔
- 如果参数无效，返回错误

## 示例

1. 基本用法：RANGE 按天分区
```sql
SELECT auto_partition_name('range', 'day', '2022-12-12 19:20:30');
```
```text
+------------------------------------------------------------+
| auto_partition_name('range', 'day', '2022-12-12 19:20:30') |
+------------------------------------------------------------+
| p20221212000000                                            |
+------------------------------------------------------------+
```

2. RANGE 按月分区
```sql
SELECT auto_partition_name('range', 'month', '2022-12-12 19:20:30');
```
```text
+--------------------------------------------------------------+
| auto_partition_name('range', 'month', '2022-12-12 19:20:30') |
+--------------------------------------------------------------+
| p20221201000000                                              |
+--------------------------------------------------------------+
```

3. LIST 单个值
```sql
SELECT auto_partition_name('list', 'helloworld');
```
```text
+-------------------------------------------+
| auto_partition_name('list', 'helloworld') |
+-------------------------------------------+
| phelloworld10                             |
+-------------------------------------------+
```

4. LIST 多个值
```sql
SELECT auto_partition_name('list', 'hello', 'world');
```
```text
+-----------------------------------------------+
| auto_partition_name('list', 'hello', 'world') |
+-----------------------------------------------+
| phello5world5                                 |
+-----------------------------------------------+
```

5. UTF-8 特殊字符支持：LIST 模式
```sql
SELECT auto_partition_name('list', 'ṭṛì', 'ḍḍumai');
```
```text
+-------------------------------------------------------+
| auto_partition_name('list', 'ṭṛì', 'ḍḍumai')          |
+-------------------------------------------------------+
| p1e6d1e5bec31e0d1e0dumai6                             |
+-------------------------------------------------------+
```

6. 无效的 unit 参数
```sql
SELECT auto_partition_name('range', 'years', '2022-12-12');
```
```text
ERROR 1105 (HY000): errCode = 2, detailMessage = range auto_partition_name must accept year|month|day|hour|minute|second for 2nd argument
```

### TIMESTAMPTZ LIST 分区名称查询 {#timestamptz-list-names}

对于采用 Doris 4.2.x 计划提供的 [UTC 自动分区规则](../../../../table-design/data-partitioning/auto-partitioning.md#timestamptz-partitions) 的 TIMESTAMPTZ AUTO LIST 分区，新分区名称使用 UTC 文本。这不改变标量函数的行为：`AUTO_PARTITION_NAME('list', ...)` 仅编码其字符串参数，不读取表元数据，也不转换时区。`CAST(ts AS STRING)` 使用会话时区。

要生成标准名称，请使用与分区列精度一致的 UTC 文本。在具有建表权限的数据库中运行：

```sql
CREATE TABLE tz_name_example (ts TIMESTAMPTZ(6) NOT NULL)
DUPLICATE KEY(ts)
AUTO PARTITION BY LIST(ts) ()
DISTRIBUTED BY HASH(ts) BUCKETS 1
PROPERTIES ("replication_num" = "1");

SET time_zone = '+08:00';
INSERT INTO tz_name_example VALUES ('2024-06-17 08:00:00+08:00');

SET time_zone = '+00:00';
SELECT CAST(ts AS STRING) AS utc_text,
       AUTO_PARTITION_NAME('list', CAST(ts AS STRING)) AS candidate_name
FROM tz_name_example;
```

```text
utc_text                          candidate_name
2024-06-17 00:00:00.000000+00:00    p20242d062d1720003a003a002e0000002b003a0032
```

在此示例中，生成的名称与实际分区一致：

```sql
SELECT partition_name
FROM information_schema.partitions
WHERE table_schema = DATABASE() AND table_name = 'tz_name_example'
  AND partition_name IN (
      SELECT AUTO_PARTITION_NAME('list', CAST(ts AS STRING)) FROM tz_name_example
  );
```

```text
partition_name
p20242d062d1720003a003a002e0000002b003a0032
```

如果后续语句需要原会话时区，请恢复该时区。也可以直接传入精度一致的 UTC 字符串，无须修改会话时区。对于 `TIMESTAMPTZ(0)`，使用 `2024-06-17 00:00:00+00:00`；对于 `TIMESTAMPTZ(6)`，需要包含 `.000000`。

对于复合 LIST 键，请按分区列顺序传入值。仅将 TIMESTAMPTZ 值转换为 UTC。VARCHAR 和 CHAR 值必须保持原样，即使其文本类似带时区偏移的时间戳。

#### 名称查询限制

函数返回候选名称，不保证与元数据中的名称一致：

- 如果后续字符串参数以 `-` 开头，即使表最初为空，复合名称也可能不同。例如，对于 `LIST(ts, v)`，TIMESTAMPTZ(0) 值为 `2024-06-17 00:00:00+00:00`，VARCHAR 值为 `-a` 时，实际名称是 `p20242d062d1720003a003a002b003a00252da2`，函数返回 `p20242d062d1720003a003a002b003a0025_2da2`。创建分区时会整体编码组合键；函数会分别编码各参数，并插入额外的下划线。转换为 UTC 不会消除该差异。
- 分区可能使用手动指定的名称。仅凭值，函数无法推导出该名称。
- 不同键可能生成相同的编码名称。转换为 UTC 使相同 TIMESTAMPTZ 时间点的名称保持一致，但不会为不同键新增冲突检测或自动后缀机制。仅名称匹配不能证明分区包含预期的键。

不要为匹配名称而修改字符串值。请使用 `SHOW PARTITIONS FROM table_name` 并检查分区值。函数保留现有字符串编码行为。升级已有 TIMESTAMPTZ AUTO PARTITION 表之前，请阅读[兼容性规则](../../../../table-design/data-partitioning/auto-partitioning.md#timestamptz-auto-partition-upgrade)。

### Keywords

    AUTO_PARTITION_NAME,AUTO,PARTITION,NAME
