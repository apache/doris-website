---
{
    "title": "查询中间结果落盘（Spill to Disk）",
    "sidebar_label": "查询中间结果落盘",
    "language": "zh-CN",
    "description": "介绍 Apache Doris 查询落盘的触发条件、BE 和会话配置，以及自 4.2.1 起如何在存算分离模式下将中间结果写入对象存储，并区分查询累计读写量与当前空间占用。",
    "keywords": ["落盘", "spill disk", "远端落盘", "大查询内存不足", "OOM", "内存管理", "workload group", "查询稳定性"]
}
---

<!-- 知识类型: 概念介绍 + 操作步骤 -->

## 为什么需要落盘

Doris 的计算层基于 MPP 架构，所有计算任务在 BE 节点内存中完成，节点间数据交换也依赖内存，因此内存管理直接影响查询稳定性。随着越来越多的用户将 **ETL 数据加工、多表物化视图处理、复杂 AdHoc 查询** 迁移到 Doris，单节点内存往往无法容纳全部中间状态。

**落盘**是指将聚合中间态、排序临时数据等写入存储，释放内存让查询继续执行。默认的落盘位置是 BE 本地磁盘。自 4.2.1 起，存算分离模式还支持[远端落盘](#remote-spill)，将中间结果写入对象存储。落盘有三方面收益：

| 收益 | 说明 |
|------|------|
| 扩展性 | 可处理远超单节点内存上限的大数据集 |
| 稳定性 | 减少因内存不足导致的查询报错或进程崩溃 |
| 灵活性 | 无需增加硬件即可执行更复杂的查询 |

目前支持落盘的算子：Hash Join、聚合（Aggregation）、排序（Sort）、CTE。

:::caution 注意
落盘会增加 I/O，查询耗时可能显著增加。请按需调大 `query_timeout`。本地落盘建议使用独立磁盘或 SSD；本地空间不足时可考虑远端落盘，但需评估网络延迟、带宽和对象存储费用。

**查询落盘功能默认关闭。**
:::

## 落盘触发原理

Doris 使用 **reserve memory** 机制控制落盘时机，流程如下：

1. 执行期间预估处理每个 Block 所需内存，向统一内存管理器申请；
2. 全局内存分配器判断本次申请是否超过 Query、Workload Group 或进程的内存限制；
3. 超限时返回失败，Doris 挂起当前 Query，对最大算子执行落盘；
4. 落盘完成后 Query 继续执行。

## 内存管理层级

Doris 内存管理分为三个层级：**进程级别 → Workload Group 级别 → Query 级别**，落盘行为受三者共同约束。

### 进程级内存（BE）

`be.conf` 中的 `mem_limit` 参数控制整个 BE 进程可用内存上限。当内存使用超过此阈值时，Doris 会取消正在申请内存的 Query，并通过后台异步任务 Kill 部分 Query 或释放 Cache。

**两种常见问题场景：**

- **混部场景**：BE 与 FE、Kafka、HDFS 等进程共用宿主机时，实际可用内存可能远小于 `mem_limit`，导致内存释放机制失效，进而触发操作系统 OOM Killer。
- **容器化部署**：在 K8S 或 Cgroup 环境下，Doris 会自动感知容器的内存配置，无需手动调整。

### Workload Group 内存

<!-- 知识类型: 参数说明 -->

| 参数 | 说明 |
|------|------|
| `max_memory_percent` | 该 Workload Group 最多可占用进程内存的百分比；超过后触发落盘或 Kill Query |
| `min_memory_percent` | 该 Workload Group 保证可用的最低内存百分比；内存不足时系统按此分配，确保其他组有足够内存 |
| `memory_low_watermark` | 分组内存低水位，默认 75%，相对于分组内存上限；超过后查询进入低内存模式 |
| `memory_high_watermark` | 分组内存高水位，默认 85%，相对于分组内存上限，用于内存压力控制及 Slot 内存预算 |

约束：同一计算组（存算一体模式下为同一资源组）内所有 Workload Group 的 `min_memory_percent` 之和不能超过 100%，且单个组的 `min_memory_percent` 不能大于 `max_memory_percent`。

### Query 级内存

#### 静态内存分配

`exec_mem_limit` 在 Query 运行前通过 Session Variable 设置，运行期间不可动态修改。

:::warning 升级注意
`exec_mem_limit` 默认值在 **3.1 版本**前为 2 GB，3.1 版本后改为 100 GB，并在 BE 端真正生效。升级到 3.1 及以上版本前，请将此参数显式设置为 `100g`，避免现有查询因超限被 Cancel 或触发意外落盘。
:::

#### 基于 Slot 的动态内存分配

静态分配方式下，用户往往无法准确估算单条 Query 所需内存，容易设置过大（如进程内存的一半），导致精细控制失效。基于 Workload Group 的 Slot 机制解决了这一问题：

**原理：**

- Workload Group 的内存上限（下文记为 `group_memory_limit`）= `max_memory_percent / 100 × BE 进程内存上限`。BE 进程内存上限由 `be.conf` 中的 `mem_limit` 决定；`group_memory_limit` 是这里用于说明的计算结果，不是 Workload Group 属性。Slot 分配使用高水位内存预算 `slot_memory_budget = group_memory_limit × memory_high_watermark / 100`。设置正数 `max_concurrency` 后，固定分配策略下每个 Slot 的预算 = `slot_memory_budget / max_concurrency`。
- 默认每条 Query 占用 1 个 Slot；若需更多内存，可修改 Session Variable `query_slot_count`。
- 当某条 Query 占用更多 Slot 时，Workload Group 可并发运行的 Query 数量自动减少，新 Query 进入排队。

**`slot_memory_policy` 可选值：**

| 值 | 说明 |
|----|------|
| `none` | 默认，不按 Slot 划分查询内存；仍受 `exec_mem_limit` 和分组内存上限约束 |
| `fixed` | 每条 Query 的 Slot 内存预算 = `slot_memory_budget × query_slot_count / max_concurrency`；按并发数固定分配 |
| `dynamic` | 出现内存压力时，每条 Query 按 `slot_memory_budget × query_slot_count / sum(running query slots)` 分配预算（忽略字节取整）；未超过低水位且未强制收紧时，查询可使用更大的共享预算 |

Slot 策略计算的内存预算还会受到 `exec_mem_limit` 限制，不能通过 Slot 策略突破该查询上限。超出有效预算后，支持落盘且已开启落盘的查询可触发落盘，否则可能被取消。配置 `slot_memory_policy` 时应设置合适的正数 `max_concurrency`。

## 开启查询落盘

<!-- 知识类型: 操作步骤 -->

### 第一步：配置 BE 落盘路径

在各 BE 的 `be.conf` 中选择落盘位置，修改后重启 BE。选择存储位置不会自动开启查询落盘，还需执行第二步。

#### 本地磁盘（默认）

```properties
spill_storage_root_path=/mnt/disk1/spilltest/doris/be/storage;/mnt/disk2/doris-spill;/mnt/disk3/doris-spill
spill_storage_limit=100%
```

| 参数 | 说明 |
|------|------|
| `spill_storage_root_path` | 落盘文件存储路径，默认与 `storage_root_path` 相同；建议配置独立磁盘路径 |
| `spill_storage_limit` | 每个本地路径的落盘空间上限，支持绝对值（如 `100G`）或百分比（默认 `20%`）。不限制对象存储用量。 |

#### 远端落盘（自 4.2.1 起） {#remote-spill}

远端落盘仅适用于存算分离（Cloud）模式，目标必须是对象存储，不支持 HDFS。存算一体模式下设置 `spill_storage_type=remote` 会导致 BE 启动失败。

1. 确保各 BE 都能在目标对象存储上读、写、列举和删除落盘对象。已启用 [Storage Vault](../../compute-storage-decoupled/managing-storage-vault.md) 的实例可执行 `SHOW STORAGE VAULTS;`，从有 `USAGE` 权限的 Vault 中选择对象存储类型，记下第二列的数字 ID。
2. 在目标桶上为 `<Vault 前缀>/spill/` 配置生命周期规则，清理过期对象并中止未完成的分段上传。保留时间应长于最长查询的运行时间，以免误删仍在使用的数据。BE 重启后不会清理崩溃前遗留的远端对象。
3. 在各 BE 的 `be.conf` 中添加以下配置并重启。将 `123` 替换为实际的 Vault ID，不能使用名称。若需自动选择，请省略 `spill_remote_storage_vault_id` 这一行。以下示例为每个 BE 设置 100 GiB 的远端落盘上限：

```properties
spill_storage_type=remote
spill_remote_storage_vault_id=123
spill_storage_limit_bytes=107374182400
```

**Vault 选择规则**：未指定 ID 时，BE 为新文件选择数字 ID 最大的对象存储 Vault，选择结果不受默认 Vault 设置影响。未启用 Storage Vault 的实例应省略该项，BE 使用实例最新的对象存储。已有文件仍从原位置读取和删除。

**失败处理**：目标不可用或落盘空间不足时，查询可能失败，不会自动回退到本地磁盘。需要本地文件路径的外部写入器仍使用本地目录。

**可选限制与调优**：

| BE 参数 | 默认值 | 作用 |
|---|---|---|
| [`spill_storage_limit_bytes`](../config/be-config.md#spill_storage_limit_bytes) | `0` | 不额外限制字节数。正值分别限制每个本地路径和远端落盘存储。本地仍受 `spill_storage_limit` 约束。 |
| [`spill_remote_max_inflight_upload_bytes`](../config/be-config.md#spill_remote_max_inflight_upload_bytes) | 256 MiB | 共享上传队列达到此阈值时，落盘写入器等待。这不是内存硬上限。 |
| [`spill_remote_read_coalesce_bytes`](../config/be-config.md#spill_remote_read_coalesce_bytes) | 8 MiB | 合并读取相邻数据块以减少请求次数。设为 `0` 可关闭合并读取。 |

重启后，管理员可执行 `SHOW BACKEND CONFIG LIKE 'spill_storage_type';`，确认各 BE 的 `Value` 均为 `remote`。如需恢复本地落盘，将 `spill_storage_type` 改为 `local` 并重启 BE。

### 第二步：配置 FE Session Variable

```sql
SET enable_spill = true;
SET exec_mem_limit = '10g';
SET query_timeout = 3600;
```

| 变量 | 说明 |
|------|------|
| `enable_spill` | 是否开启落盘，默认 `false`；开启后，内存紧张时自动触发 |
| `exec_mem_limit` | 单条 Query 最大可用内存 |
| `query_timeout` | 落盘会增加查询耗时，需相应调大超时时间（单位：秒） |

在同一测试会话中执行以下查询验证落盘，无需建表。`SET_VAR` 只对该语句尝试强制落盘，不建议在生产查询中使用。

```sql
SET enable_profile = true;
SELECT /*+ SET_VAR(enable_force_spill=true, spill_min_revocable_mem=1048576) */
       number % 1000000 AS k, COUNT(*) AS n
FROM numbers("number" = "2000000")
GROUP BY k
ORDER BY k
LIMIT 3;
```

```text
k  n
0  2
1  2
2  2
```

结果行本身不能证明发生了落盘。请在 [Query Profile](../../query-acceleration/query-profile.md) 中检查 `Spilled: true`；远端落盘成功上传数据后，`SpillRemoteUploadBytes` 大于零。

### 第三步：配置 Workload Group（可选）

调整 `max_memory_percent`，防止单个 Workload Group 耗尽进程内存：

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('max_memory_percent'='90%');
```

启用基于 Slot 的动态内存分配，让大查询优先落盘：

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('slot_memory_policy'='dynamic');
```

### 聚合落盘后的内存阈值

4.1.6 / 4.2.0 将 [spill_aggregation_sink_mem_limit_bytes](../../sql-manual/basic-element/session-variables.md#spill_aggregation_sink_mem_limit_bytes) 的默认值从 64 GiB 调整为 64 MiB。该阈值仅在聚合已经开始落盘后生效。升级后如发现写盘次数变化，请检查会话是否沿用旧设置，超过 4 GiB 的值会按 4 GiB 处理。

从 4.1.6 / 4.2.0 起，FE 也会校正落盘分区数、递归深度、缓冲区大小和排序归并预算的越界值。当前开发版拒绝新设置的负数，对超出范围的非负值取最近的边界值。调优后请用 `SHOW VARIABLES LIKE 'spill_%';` 检查当前会话的生效值。各项的默认值和范围见[查询落盘变量](../../sql-manual/basic-element/session-variables.md#spill-settings)。

## 监控落盘状态

<!-- 知识类型: 监控运维 -->

### 远端落盘的读写量与空间占用 {#remote-spill-monitoring}

自 4.2.1 起，可按以下方式区分查询的累计读写量和对象存储的当前占用：

```sql
SHOW PROC "/current_queries";
SHOW DATA PROPERTIES ("entire_warehouse" = "true");
```

- **单条查询累计读写量**：在查询执行期间，用具有 `ADMIN_PRIV` 或 `NODE_PRIV` 权限的另一会话连接到执行查询的 FE。在[运行中查询](./query-progress-monitor.md)里按 `QueryId` 查找对应行，查看 `SpillWriteBytesToRemoteStorage` 和 `SpillReadBytesFromRemoteStorage`。`backend_active_tasks` 中的落盘列只统计本地磁盘。
- **当前空间占用**：[SHOW DATA](../../sql-manual/sql-statements/table-and-view/data-and-status-management/SHOW-DATA.md) 的 `__remote_spill__` 行中，`DataSize` 是各存活 BE 最近上报的远端落盘对象字节数之和。它不是累计写入量，也不是云厂商的计费用量。

自 4.2.1 起，本地和远端落盘文件都由后台异步删除，删除失败会重试。关闭写入器仍可能等待上传完成。查询结束后，空间占用可能要等到删除成功并再次上报才会下降。

### 审计日志

FE 审计日志按查询分别记录本地和远端落盘读写量。FE 等待 BE 最终上报的时间有限，超时后统计可能不完整。以下是远端落盘示例：

```text
SpillWriteBytesToLocalStorage=0|SpillReadBytesFromLocalStorage=0|SpillWriteBytesToRemoteStorage=503412182|SpillReadBytesFromRemoteStorage=503412182
```

| 字段 | 说明 |
|------|------|
| `SpillWriteBytesToLocalStorage` | 落盘期间写入磁盘的数据总量（字节） |
| `SpillReadBytesFromLocalStorage` | 落盘期间从磁盘读取的数据总量（字节） |
| `SpillWriteBytesToRemoteStorage` | 查询累计写入远端落盘文件的字节数（自 4.2.1 起） |
| `SpillReadBytesFromRemoteStorage` | 查询累计从远端落盘文件读取的字节数（自 4.2.1 起） |

启用审计日志入表后，对应列见 [audit_log](../system-tables/internal_schema/audit_log.md)。

### Query Profile

查询触发落盘后，Profile 中会出现带 `Spill` 前缀的 Counter。以 HashJoin Build HashTable 为例：

```text
PARTITIONED_HASH_JOIN_SINK_OPERATOR  (id=4  ,  nereids_id=179):(ExecTime:  6sec351ms)
      -  Spilled:  true
      -  CloseTime:  528ns
      -  ExecTime:  6sec351ms
      -  InitTime:  5.751us
      -  InputRows:  6.001215M  (6001215)
      -  MemoryUsage:  0.00  
      -  MemoryUsagePeak:  554.42  MB
      -  MemoryUsageReserved:  1024.00  KB
      -  OpenTime:  2.267ms
      -  PendingFinishDependency:  0ns
      -  SpillBuildTime:  2sec437ms
      -  SpillInMemRow:  0
      -  SpillMaxRowsOfPartition:  68.569K  (68569)
      -  SpillMinRowsOfPartition:  67.455K  (67455)
      -  SpillPartitionShuffleTime:  836.302ms
      -  SpillPartitionTime:  131.839ms
      -  SpillTotalTime:  5sec563ms
      -  SpillWriteBlockBytes:  714.13  MB
      -  SpillWriteBlockCount:  1.344K  (1344)
      -  SpillWriteFileBytes:  244.40  MB
      -  SpillWriteFileTime:  350.754ms
      -  SpillWriteFileTotalCount:  32
      -  SpillWriteRows:  6.001215M  (6001215)
      -  SpillWriteSerializeBlockTime:  4sec378ms
      -  SpillWriteTaskCount:  417
      -  SpillWriteTaskWaitInQueueCount:  0
      -  SpillWriteTaskWaitInQueueTime:  8.731ms
      -  SpillWriteTime:  5sec549ms
```

`Spilled: true` 表示该算子已触发落盘。远端落盘还可查看以下算子指标：

| 指标 | 说明 |
|---|---|
| `SpillRemoteUploadBytes` | 成功关闭的远端落盘分片文件的总字节数。写入量在上传完成前就可能计入查询统计，因此上传失败时两者可能不同。 |
| `SpillRemoteUploadTime` | 追加数据和关闭远端文件所用的时间。 |
| `SpillRemoteUploadWaitTime` | 等待共享上传队列腾出空间的时间。 |
| `SpillRemoteReadRequests` | 成功的逻辑读取次数，不含存储客户端内部重试。 |

### 系统表 `backend_active_tasks`

使用 `information_schema.backend_active_tasks` 中的以下两列查看运行中查询在各 BE 上的本地落盘读写量：

| 列名 | 说明 |
|------|------|
| `SPILL_WRITE_BYTES_TO_LOCAL_STORAGE` | 当前查询已写入磁盘的落盘数据量（字节） |
| `SPILL_READ_BYTES_FROM_LOCAL_STORAGE` | 当前查询已从磁盘读取的落盘数据量（字节） |

```sql
SELECT * FROM information_schema.backend_active_tasks;
```

示例输出：

```text
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| BE_ID | FE_HOST    | WORKLOAD_GROUP_ID | QUERY_ID                          | TASK_TIME_MS | TASK_CPU_TIME_MS | SCAN_ROWS | SCAN_BYTES | BE_PEAK_MEMORY_BYTES | CURRENT_USED_MEMORY_BYTES | SHUFFLE_SEND_BYTES | SHUFFLE_SEND_ROWS | QUERY_TYPE | SPILL_WRITE_BYTES_TO_LOCAL_STORAGE | SPILL_READ_BYTES_FROM_LOCAL_STORAGE |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| 10009 | 10.16.10.8 |                 1 | 6f08c74afbd44fff-9af951270933842d |        13612 |            11025 |  12002430 | 1960955904 |            733243057 |                  70113260 |                  0 |                 0 | SELECT     |                          508110119 |                            26383070 |
| 10009 | 10.16.10.8 |                 1 | 871d643b87bf447b-865eb799403bec96 |            0 |                0 |         0 |          0 |                    0 |                         0 |                  0 |                 0 | SELECT     |                                  0 |                                   0 |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
```

## 性能参考（TPC-DS 10TB）

<!-- 知识类型: 测试数据 -->

以下数据来自使用阿里云服务器的单并发测试，验证落盘功能可在内存与数据量比例约为 **1:52** 的极端场景下跑完全部 99 条 TPC-DS 查询。

**测试环境：**

- 1 FE：16 核 vCPU，32 GiB 内存（ecs.c6.4xlarge）
- 3 BE：16 核 vCPU，64 GiB 内存（ecs.g6.4xlarge）
- 测试数据：TPC-DS 10TB，通过阿里云 DLF Catalog 挂载

**总耗时：28,102.386 秒**

| Query | 耗时(ms) | Query | 耗时(ms) | Query | 耗时(ms) |
|-------|---------|-------|---------|-------|---------|
| query1 | 29092 | query34 | 84055 | query67 | 3939554 |
| query2 | 130003 | query35 | 69885 | query68 | 183648 |
| query3 | 96119 | query36 | 148662 | query69 | 11031 |
| query4 | 1199097 | query37 | 21598 | query70 | 137901 |
| query5 | 212719 | query38 | 164746 | query71 | 166454 |
| query6 | 62259 | query39 | 5874 | query72 | 2859001 |
| query7 | 209154 | query40 | 51602 | query73 | 92015 |
| query8 | 62433 | query41 | 563 | query74 | 336694 |
| query9 | 579371 | query42 | 93005 | query75 | 838989 |
| query10 | 54260 | query43 | 67769 | query76 | 174235 |
| query11 | 560169 | query44 | 79527 | query77 | 174525 |
| query12 | 26084 | query45 | 26575 | query78 | 1956786 |
| query13 | 228756 | query46 | 134991 | query79 | 162259 |
| query14 | 1137097 | query47 | 161873 | query80 | 602088 |
| query15 | 27509 | query48 | 153657 | query81 | 16184 |
| query16 | 84806 | query49 | 259387 | query82 | 56292 |
| query17 | 288164 | query50 | 141421 | query83 | 26211 |
| query18 | 94770 | query51 | 158056 | query84 | 11906 |
| query19 | 124955 | query52 | 91392 | query85 | 57739 |
| query20 | 30970 | query53 | 89497 | query86 | 34350 |
| query21 | 4333 | query54 | 124118 | query87 | 173631 |
| query22 | 9890 | query55 | 82584 | query88 | 449003 |
| query23 | 1757755 | query56 | 152110 | query89 | 113799 |
| query24 | 399553 | query57 | 83417 | query90 | 30825 |
| query25 | 291474 | query58 | 259580 | query91 | 12239 |
| query26 | 79832 | query59 | 177125 | query92 | 26695 |
| query27 | 175894 | query60 | 161729 | query93 | 275828 |
| query28 | 647497 | query61 | 258058 | query94 | 56464 |
| query29 | 1299597 | query62 | 39619 | query95 | 64932 |
| query30 | 11434 | query63 | 91258 | query96 | 48102 |
| query31 | 106665 | query64 | 234882 | query97 | 597371 |
| query32 | 33481 | query65 | 278610 | query98 | 112399 |
| query33 | 146101 | query66 | 90246 | query99 | 64472 |

未来将对更多算子（如 Window Function、Intersect 等）提供落盘能力，并持续优化落盘场景下的性能。
