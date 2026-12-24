---
{
    "title": "be_compaction_tasks",
    "language": "en",
    "description": "Inspect active and recent BE compaction tasks, including failures, execution time, and I/O."
}
---

## Overview

`information_schema.be_compaction_tasks` combines snapshots of compaction tasks from the BEs. Doris added this table in 4.0.6 in the 4.0 series and 4.1.1 in the 4.1 series. Use `BACKEND_ID` and `COMPACTION_ID` together to identify a task. To find other tasks for the same tablet, filter on `TABLET_ID`.

Each BE keeps the most recent 10,000 completed tasks in memory by default. A restart or eviction can remove older records. See the [BE tracking settings](../../config/be-config.md#enable_compaction_task_tracker).

## Columns

The following columns are available in 4.2.0. Output statistics can be incomplete while the task is still running.

| Column | Type | Description |
| --- | --- | --- |
| `BACKEND_ID`, `COMPACTION_ID` | BIGINT | BE running the task and the task ID on that BE. |
| `TABLE_ID`, `PARTITION_ID`, `TABLET_ID` | BIGINT | Table, partition, and tablet IDs. |
| `COMPACTION_TYPE` | VARCHAR(64) | `base`, `cumulative`, or `full`. |
| `STATUS` | VARCHAR(16) | `PENDING`, `RUNNING`, `FINISHED`, or `FAILED`. |
| `TRIGGER_METHOD` | VARCHAR(16) | `AUTO`, `MANUAL`, or `LOAD_TRIGGERED`. |
| `COMPACTION_SCORE` | BIGINT | Compaction score for the task. |
| `SCHEDULED_TIME`, `START_TIME`, `END_TIME` | DATETIME | When the task was scheduled, started, and completed. |
| `ELAPSED_TIME_MS` | BIGINT | Milliseconds since execution started. Pending tasks report 0. Completed tasks report the interval from start to end. |
| `INPUT_ROWSETS_COUNT`, `INPUT_ROW_NUM`, `INPUT_SEGMENTS_NUM` | BIGINT | Number of input rowsets, rows, and segments. |
| `INPUT_DATA_SIZE`, `INPUT_INDEX_SIZE`, `INPUT_TOTAL_SIZE` | BIGINT | Input data size, index size, and total size in bytes. |
| `INPUT_VERSION_RANGE`, `OUTPUT_VERSION` | VARCHAR(64) | Input version range and output version. |
| `MERGED_ROWS`, `FILTERED_ROWS` | BIGINT | Number of rows merged and filtered out. |
| `OUTPUT_ROWS`, `OUTPUT_ROW_NUM` | BIGINT | The first value comes from the merger and can be 0 for ordered compaction. The second is the row count of the output rowset. |
| `OUTPUT_DATA_SIZE`, `OUTPUT_INDEX_SIZE`, `OUTPUT_TOTAL_SIZE` | BIGINT | Output data size, index size, and total size in bytes. |
| `OUTPUT_SEGMENTS_NUM` | BIGINT | Number of output segments. |
| `MERGE_LATENCY_MS` | BIGINT | Merge duration in milliseconds. |
| `BYTES_READ_FROM_LOCAL`, `BYTES_READ_FROM_REMOTE` | BIGINT | Bytes read from local and remote storage. |
| `PEAK_MEMORY_BYTES`, `PERMITS` | BIGINT | Peak memory usage in bytes and the number of scheduling permits used by the task. |
| `IS_VERTICAL` | BOOLEAN | Whether the task uses vertical compaction. |
| `VERTICAL_TOTAL_GROUPS`, `VERTICAL_COMPLETED_GROUPS` | BIGINT | Total and completed column groups in vertical compaction. |
| `STATUS_MSG` | VARCHAR(1024) | Task status details, including the cause of a failure when available. |

## Example

```sql
SELECT BACKEND_ID, COMPACTION_ID, TABLET_ID, COMPACTION_TYPE,
       END_TIME, ELAPSED_TIME_MS, STATUS_MSG
FROM information_schema.be_compaction_tasks
WHERE STATUS = 'FAILED'
ORDER BY END_TIME DESC
LIMIT 10;
```

This query returns up to 10 of the most recent failures still in memory. An empty result means the current snapshot has no matching tasks. You can also inspect completed tasks through the [HTTP API](../../open-api/be-http/compaction-status.md#query-completed-tasks) on the relevant BE.
