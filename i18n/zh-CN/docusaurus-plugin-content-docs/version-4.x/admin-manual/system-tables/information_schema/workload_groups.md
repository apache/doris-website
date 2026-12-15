---
{
    "title": "workload_groups",
    "language": "zh-CN",
    "description": "记录 Workload Group 的配置信息"
}
---

## 概述

记录 Workload Group 的配置信息

## 所属数据库


`information_schema`


## 表信息

| 列名 | 类型 | 说明 |
| --- | --- | --- |
| ID | bigint | Workload Group 的 ID |
| NAME | varchar(256) | Workload Group 的名称 |
| MIN_CPU_PERCENT | varchar(256) | CPU 最低保障百分比 |
| MAX_CPU_PERCENT | varchar(256) | CPU 使用上限百分比 |
| MIN_MEMORY_PERCENT | varchar(256) | 内存最低保障百分比 |
| MAX_MEMORY_PERCENT | varchar(256) | 内存使用上限百分比 |
| MAX_CONCURRENCY | bigint | 最大查询并发数（单 FE） |
| MAX_QUEUE_SIZE | bigint | 最大排队长度（单 FE） |
| QUEUE_TIMEOUT | bigint | 排队超时时间，单位毫秒 |
| SCAN_THREAD_NUM | bigint | 本地 Scan 的线程数 |
| MAX_REMOTE_SCAN_THREAD_NUM | bigint | 远程 Scan 线程池的最大线程数 |
| MIN_REMOTE_SCAN_THREAD_NUM | bigint | 远程 Scan 线程池的最小线程数 |
| MEMORY_LOW_WATERMARK | varchar(256) | 内存低水位，占分组内存上限的百分比 |
| MEMORY_HIGH_WATERMARK | varchar(256) | 内存高水位，占分组内存上限的百分比 |
| COMPUTE_GROUP | varchar(256) | 所属计算组；存算一体模式下为资源组（Tag） |
| READ_BYTES_PER_SECOND | bigint | 本地读取速率上限，单位字节/秒；-1 表示不限制 |
| REMOTE_READ_BYTES_PER_SECOND | bigint | 远程读取速率上限，单位字节/秒；-1 表示不限制 |

该表记录配置信息，不包含 `slot_memory_policy`、`running_query_num` 和 `waiting_query_num`。查看这些字段请使用 [SHOW WORKLOAD GROUPS](../../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS)。
