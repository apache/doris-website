---
{
    "title": "be_compaction_tasks",
    "language": "zh-CN",
    "description": "查看 BE 上正在调度、执行及最近结束的 Compaction 任务，排查失败、耗时和读写开销。"
}
---

## 概述

`information_schema.be_compaction_tasks` 汇总各 BE 的 Compaction 任务快照。4.0 系列自 4.0.6 起、4.1 系列自 4.1.1 起支持。可以通过 `BACKEND_ID` 和 `COMPACTION_ID` 定位一个任务，再根据 `TABLET_ID` 查找同一 Tablet 上的其他任务。

任务记录保存在 BE 内存中。每个 BE 默认保留最近结束的 10000 个任务，重启或超出保留上限后可能查不到旧记录。参见 [BE 跟踪配置](../../config/be-config.md#enable_compaction_task_tracker)。

## 表信息

以下列定义适用于 4.2.0。同一行中尚未产生的输出统计不能作为任务最终结果。

| 列名 | 类型 | 说明 |
| --- | --- | --- |
| `BACKEND_ID`、`COMPACTION_ID` | BIGINT | 执行任务的 BE 和该 BE 上的任务标识 |
| `TABLE_ID`、`PARTITION_ID`、`TABLET_ID` | BIGINT | 表、分区和 Tablet 标识 |
| `COMPACTION_TYPE` | VARCHAR(64) | `base`、`cumulative` 或 `full` |
| `STATUS` | VARCHAR(16) | `PENDING`、`RUNNING`、`FINISHED` 或 `FAILED` |
| `TRIGGER_METHOD` | VARCHAR(16) | `AUTO`、`MANUAL` 或 `LOAD_TRIGGERED` |
| `COMPACTION_SCORE` | BIGINT | 任务的 Compaction 分数 |
| `SCHEDULED_TIME`、`START_TIME`、`END_TIME` | DATETIME | 调度、开始执行及结束时间 |
| `ELAPSED_TIME_MS` | BIGINT | 从开始执行起计算的毫秒数。等待中为 0，运行中统计到当前，已结束的任务统计到结束时刻 |
| `INPUT_ROWSETS_COUNT`、`INPUT_ROW_NUM`、`INPUT_SEGMENTS_NUM` | BIGINT | 输入的 Rowset 数、行数和 Segment 数 |
| `INPUT_DATA_SIZE`、`INPUT_INDEX_SIZE`、`INPUT_TOTAL_SIZE` | BIGINT | 输入的数据、索引及总字节数 |
| `INPUT_VERSION_RANGE`、`OUTPUT_VERSION` | VARCHAR(64) | 输入版本范围和输出版本 |
| `MERGED_ROWS`、`FILTERED_ROWS` | BIGINT | 合并及过滤的行数 |
| `OUTPUT_ROWS`、`OUTPUT_ROW_NUM` | BIGINT | 前者来自合并器统计，有序合并路径可为 0。后者是输出 Rowset 的行数 |
| `OUTPUT_DATA_SIZE`、`OUTPUT_INDEX_SIZE`、`OUTPUT_TOTAL_SIZE` | BIGINT | 输出的数据、索引及总字节数 |
| `OUTPUT_SEGMENTS_NUM` | BIGINT | 输出 Segment 数 |
| `MERGE_LATENCY_MS` | BIGINT | 合并耗时，单位为毫秒 |
| `BYTES_READ_FROM_LOCAL`、`BYTES_READ_FROM_REMOTE` | BIGINT | 本地和远端读取的字节数 |
| `PEAK_MEMORY_BYTES`、`PERMITS` | BIGINT | 峰值内存字节数及任务使用的调度许可数 |
| `IS_VERTICAL` | BOOLEAN | 是否使用垂直合并 |
| `VERTICAL_TOTAL_GROUPS`、`VERTICAL_COMPLETED_GROUPS` | BIGINT | 垂直合并的总列组数和已完成列组数 |
| `STATUS_MSG` | VARCHAR(1024) | 任务状态说明，失败时用于排查原因 |

## 示例

```sql
SELECT BACKEND_ID, COMPACTION_ID, TABLET_ID, COMPACTION_TYPE,
       END_TIME, ELAPSED_TIME_MS, STATUS_MSG
FROM information_schema.be_compaction_tasks
WHERE STATUS = 'FAILED'
ORDER BY END_TIME DESC
LIMIT 10;
```

返回保留记录中最近失败的至多 10 个任务。结果为空表示当前快照中没有匹配记录。也可以在对应 BE 上通过 [HTTP API](../../open-api/be-http/compaction-status.md#查询已结束任务) 查询任务详情。
