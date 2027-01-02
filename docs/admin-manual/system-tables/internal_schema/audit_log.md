---
{
    "title": "audit_log",
    "language": "en",
    "description": "Store audit logs"
}
---

## Overview

Store audit logs

## Database


`__internal_schema`


## Table Information

| Column Name       | Type         | Description                                                  |
| ----------------- | ------------ | ------------------------------------------------------------ |
| query_id          | varchar(48)  | ID of the Query                                              |
| time              | datetime(3)  | Time when the query was executed(in milliseconds)                           |
| client_ip         | varchar(128) | IP address of the client sending the query                   |
| user              | varchar(128) | User                                                         |
| catalog           | varchar(128) | Current Catalog during statement execution                   |
| db                | varchar(128) | Current Database during statement execution                  |
| state             | varchar(128) | Execution status of the statement                            |
| error_code        | int          | Error code                                                   |
| error_message     | text         | Error message                                                |
| query_time        | bigint       | Execution time of the statement                              |
| queue_time_ms     | bigint       | Time the statement spent waiting in the workload queue, in milliseconds. Supported since version 4.1.4. In the table schema, the column is positioned between `query_time` and `cpu_time_ms`. |
| scan_bytes        | bigint       | Amount of data scanned                                       |
| scan_rows         | bigint       | Number of rows scanned                                       |
| return_rows       | bigint       | Number of rows returned                                      |
| shuffle_send_rows             | bigint  | The number of rows transferred between nodes during statement execution. Supported since version 3.0. |
| shuffle_send_bytes            | bigint    | The amount of data transferred between nodes during statement execution. Supported since version 3.0. | 
| scan_bytes_from_local_storage   | bigint    | The amount of data read from the local disk. Supported since version 3.0. |
| scan_bytes_from_remote_storage  | bigint    | The amount of data read from the remote storage. Supported since version 3.0. |
| stmt_id           | bigint       | Statement ID                                                 |
| stmt_type                   | string    | Statement type. Supported since version 3.0. |
| is_query          | tinyint      | Whether it is a query                                        |
| is_nereids                  | boolean    | Is using Nereids Optimizer. |
| frontend_ip       | varchar(128) | IP address of the connected Frontend                         |
| cpu_time_ms       | bigint       | Cumulative CPU time (in milliseconds) consumed by the Backend for statement execution |
| sql_hash          | varchar(128) | Hash value of the statement                                  |
| sql_digest        | varchar(128) | Digest (signature) of the statement                          |
| peak_memory_bytes | bigint       | Maximum reported query memory tracker peak across participating Backends (in bytes); may include unused memory reservations |
| workload_group    | text         | Workload Group used for statement execution                  |
| compute_group                 | string    | In storage and computation decoupled mode, the compute group used by the execution statement. Supported since version 3.0.|
| stmt              | text         | Statement text                                               |


## Description

- `client_ip`: If a proxy service is used and the IP pass-through is not enabled, the proxy service IP may be recorded here instead of the real client IP.
- `state`: `EOF` indicates that the query is executed successfully. `OK` indicates that the DDL and DML statements are executed successfully. `ERR` indicates that the statement execution fails.
- `scan_bytes`: Indicates the size of data processed by the BE. It represents the uncompressed size of data read from disk, including data read from Doris' internal page cache, and truly reflects the amount of data that a query needs to process. And this value not equal to `scan_bytes_from_local_storage` + `scan_bytes_from_remote_storage`.
- `scan_rows`: Indicates the number of rows scanned during query execution. Since Doris is a columnar storage database, it first scans the columns with predicate filters, and then scans other columns based on the filtered results. Therefore, the number of rows scanned for different columns is actually different. In fact, the number of rows scanned for predicate columns is greater than that for non-predicate columns, and this value reflects the number of rows scanned for predicate columns during query execution.
- `scan_bytes_from_local_storage`: Indicates the size of data read from local disk, which is the size before compression. Data read from Doris' page cache is not counted, while data from the operating system's page cache is included in this statistic.
- `scan_bytes_from_remote_storage`: Indicates the size of data read from remote storage, which is the size before compression.
- `peak_memory_bytes`: Records the maximum query memory tracker peak reported across participating Backends (corresponding to `PeakMemoryBytes` in `fe/log/fe.audit.log`). Pipeline task memory reservations are counted in the same query memory tracker as allocations until unused reservations are released when the reservation scope exits; releasing them lowers current usage without lowering the historical peak. Therefore, this metric may include reserved memory that has not yet been allocated, and overlapping reservations from concurrent pipeline tasks can raise the reported peak even when the query plan, data, and actual allocated memory are unchanged.
  - For example, if two pipeline tasks each reserve `R` bytes and allocate little of it, sequential scopes hold one reservation at a time (about baseline plus `R`), whereas overlapping scopes hold both at once (up to baseline plus `2R`).
  - Do not interpret `peak_memory_bytes` as process RSS or as a precise allocation-only high-water mark. Because the query tracker peak and the reservation peak are recorded independently and may occur at different times, do not subtract one from the other to estimate actual peak allocations. For query memory analysis, see [Query Memory Analysis](../../trouble-shooting/memory-management/memory-analysis/query-memory-analysis.md).


