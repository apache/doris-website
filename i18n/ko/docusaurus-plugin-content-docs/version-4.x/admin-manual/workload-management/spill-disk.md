---
{
    "title": "쿼리 중간 결과를 디스크로 스필하기",
    "sidebar_label": "중간 결과를 디스크로 스필하기",
    "language": "ko",
    "description": "대규모 쿼리나 ETL 작업 실행 중 메모리가 부족해지면 Doris는 중간 결과를 디스크로 스필하여 OOM 오류 없이 실행을 계속할 수 있습니다. 이 문서에서는 스필의 작동 방식과 설정 및 모니터링 방법을 설명합니다.",
    "keywords": ["스필", "디스크 스필", "대규모 쿼리 메모리 부족", "OOM", "메모리 관리", "Workload Group", "쿼리 안정성"]
}
---

<!-- Knowledge type: concept introduction + procedure -->

## 스필이 필요한 이유 {#why-spilling-is-needed}

Doris의 컴퓨팅 계층은 MPP 아키텍처를 기반으로 합니다. 모든 컴퓨팅 작업은 BE 메모리에서 실행되며, 노드 간 데이터 교환에도 메모리를 사용합니다. 따라서 메모리 관리는 쿼리 안정성에 직접적인 영향을 줍니다. **ETL 데이터 처리, 여러 테이블을 사용하는 구체화된 뷰 처리, 복잡한 비정형 쿼리**를 Doris로 이전하는 사용자가 늘어나면서 단일 노드의 메모리에 모든 중간 상태를 담기 어려운 경우가 많아지고 있습니다.

**스필**(spill to disk)은 집계 상태나 정렬 중 생성되는 임시 데이터와 같은 중간 상태를 디스크에 기록하여, 메모리가 부족한 쿼리도 계속 실행할 수 있게 합니다. 스필은 다음과 같은 세 가지 이점을 제공합니다.

| 이점 | 설명 |
|------|------|
| 확장성 | 단일 노드의 메모리 한도를 초과하는 데이터 세트 처리 |
| 안정성 | 메모리 부족으로 인한 쿼리 오류나 프로세스 비정상 종료 감소 |
| 유연성 | 하드웨어를 추가하지 않고도 더 복잡한 쿼리 실행 |

현재 스필을 지원하는 연산자는 Hash Join, 집계(Aggregation), 정렬(Sort), CTE입니다.

:::caution 참고
스필은 디스크 I/O를 추가로 발생시키므로 쿼리 지연 시간이 크게 늘어날 수 있습니다. 세션 변수 `query_timeout`을 그에 맞게 늘리세요. 일반적인 데이터 적재 및 쿼리 워크로드에 미치는 영향을 줄이려면 스필 디렉터리에 전용 디스크를 마운트하거나 SSD를 사용하세요.

**쿼리 스필은 기본적으로 비활성화되어 있습니다.**
:::

## 스필이 시작되는 과정 {#how-spilling-is-triggered}

Doris는 **메모리 예약(reserve memory)** 메커니즘으로 스필 발생 시점을 제어합니다.

1. 실행 중에 Doris는 각 Block을 처리하는 데 필요한 메모리를 추정하고 통합 메모리 관리자에 요청합니다.
2. 전역 메모리 할당기는 이 요청이 쿼리, Workload Group 또는 프로세스의 메모리 한도를 초과하는지 확인합니다.
3. 한도를 초과하면 요청이 실패합니다. Doris는 현재 쿼리를 일시 중단하고 메모리를 가장 많이 사용하는 연산자에서 스필을 시작합니다.
4. 스필이 완료되면 쿼리 실행이 재개됩니다.

## 메모리 관리 계층 {#memory-management-hierarchy}

Doris의 메모리 관리는 **프로세스 수준 -> Workload Group 수준 -> 쿼리 수준**의 세 단계로 구성됩니다. 스필 동작은 이 세 수준의 제약을 모두 받습니다.

### 프로세스 수준 메모리 (BE) {#process-level-memory-be}

`mem_limit` 매개변수는 `be.conf`에서 설정하며, 전체 BE 프로세스의 메모리 상한을 결정합니다. 메모리 사용량이 이 임계값을 초과하면 Doris는 메모리를 요청 중인 쿼리를 취소하고, 비동기 백그라운드 작업이 일부 쿼리를 종료하거나 캐시를 해제합니다.

**문제가 자주 발생하는 두 가지 상황**

- **혼합 배포**에서는 BE가 FE, Kafka, HDFS 또는 다른 프로세스와 호스트를 공유하므로 실제 사용 가능한 메모리가 `mem_limit`보다 훨씬 적을 수 있습니다. 이 경우 메모리 해제 메커니즘이 제대로 작동하지 않아 운영체제의 OOM Killer가 실행됩니다.
- **컨테이너 배포**에서는 Doris가 K8s 또는 Cgroup 환경의 컨테이너 메모리 설정을 자동으로 감지하므로 별도로 조정할 필요가 없습니다.

### Workload Group 메모리 {#workload-group-memory}

<!-- Knowledge type: parameter reference -->

| 매개변수 | 설명 |
|------|------|
| `max_memory_percent` | 이 Workload Group이 사용할 수 있는 프로세스 메모리의 최대 비율입니다. 이 비율을 초과하면 스필이 시작되거나 쿼리가 종료됩니다. |
| `min_memory_percent` | 이 Workload Group에 보장되는 최소 메모리 비율입니다. 메모리가 부족하면 시스템은 이 값을 기준으로 메모리를 할당하여 다른 그룹에도 충분한 메모리가 확보되도록 합니다. |
| `memory_low_watermark` | 메모리 하한 워터마크입니다. 기본값은 그룹 메모리 한도의 75%입니다. 메모리 사용량이 이 기준을 넘으면 쿼리가 저메모리 모드로 전환됩니다. |
| `memory_high_watermark` | 메모리 상한 워터마크입니다. 기본값은 그룹 메모리 한도의 85%이며, 메모리 압박을 제어하고 슬롯 메모리 예산을 산정하는 데 사용합니다. |

같은 컴퓨팅 그룹(비클라우드 모드에서는 리소스 그룹)에 속한 Workload Group의 `min_memory_percent` 합계는 100% 이하여야 합니다. 각 그룹의 `min_memory_percent`는 해당 그룹의 `max_memory_percent` 이하여야 합니다.

### 쿼리 수준 메모리 {#query-level-memory}

#### 정적 메모리 할당 {#static-memory-allocation}

`exec_mem_limit` 값은 쿼리 실행 전에 세션 변수로 설정합니다. 실행 중에는 동적으로 변경할 수 없습니다.

:::warning 업그레이드 참고 사항
`exec_mem_limit`의 기본값은 **버전 3.1** 이전에는 2 GB였으며, 버전 3.1부터는 100 GB로 바뀌어 BE에서 실제로 적용됩니다. 버전 3.1 이상으로 업그레이드하기 전에 이 매개변수를 `100g`로 명시적으로 설정하세요. 기존 쿼리가 한도 초과로 취소되거나 예기치 않게 스필이 발생하는 것을 방지할 수 있습니다.
:::

#### 슬롯 기반 동적 메모리 할당 {#slot-based-dynamic-memory-allocation}

정적 할당 방식에서는 사용자가 단일 쿼리에 필요한 메모리를 정확히 추정하기 어려워 값을 지나치게 높게 설정하는 경우가 많습니다. 예를 들어 프로세스 메모리의 절반으로 설정하면 메모리를 세밀하게 제어하기 어려워집니다. Workload Group의 슬롯 메커니즘은 이 문제를 해결합니다.

**작동 방식**

- Workload Group의 메모리 한도(이하 `group_memory_limit`)는 `max_memory_percent / 100 x BE process memory limit`로 계산합니다. BE 프로세스의 메모리 한도를 결정하는 매개변수는 `mem_limit`이며, `be.conf`에서 설정합니다. 여기서 `group_memory_limit` 값은 설명에만 사용합니다. 슬롯 할당에는 상한 워터마크를 기준으로 산정한 메모리 예산 `slot_memory_budget = group_memory_limit x memory_high_watermark / 100`을 사용합니다. `max_concurrency` 값이 양수이면 고정 정책에서 슬롯당 예산은 `slot_memory_budget / max_concurrency`입니다.
- 기본적으로 각 쿼리는 슬롯 1개를 사용합니다. 더 많은 메모리를 사용하려면 세션 변수 `query_slot_count`를 변경하세요.
- 쿼리가 더 많은 슬롯을 차지하면 Workload Group에서 동시에 실행할 수 있는 쿼리 수가 자동으로 줄어들고, 새 쿼리는 대기열에 들어갑니다.

**`slot_memory_policy`에 설정할 수 있는 값**

| 값 | 설명 |
|----|------|
| `none` | 기본값입니다. 슬롯과 무관하게 쿼리 메모리를 할당합니다. `exec_mem_limit` 및 그룹 메모리 한도는 계속 적용됩니다. |
| `fixed` | 쿼리당 슬롯 메모리 예산은 `slot_memory_budget x query_slot_count / max_concurrency`이며, 동시 실행 한도에 따라 고정 할당합니다. |
| `dynamic` | 메모리 압박이 발생하면 각 쿼리에 `slot_memory_budget x query_slot_count / sum(running query slots)`에 비례하는 예산을 할당합니다(바이트 단위 반올림은 무시). 메모리 사용량이 하한 워터마크보다 낮고 예산에 강제 제한이 적용되지 않은 경우에는 더 큰 공유 예산을 사용할 수 있습니다. |

슬롯 정책으로 산정한 메모리 예산에도 `exec_mem_limit`가 상한으로 적용됩니다. 유효 예산을 초과하면 스필이 지원되고 활성화된 경우 스필이 발생할 수 있으며, 쿼리가 취소될 수도 있습니다. `max_concurrency`에 적절한 양수를 함께 지정해 `slot_memory_policy`를 구성하세요.

## 쿼리 스필 활성화 {#enable-query-spilling}

<!-- Knowledge type: procedure -->

### 1단계. BE 스필 경로 설정 {#step-1-configure-be-spill-paths}

다음 설정을 `be.conf`에 추가하세요. 설정을 적용하려면 **변경 후 BE를 재시작해야 합니다**.

```properties
spill_storage_root_path=/mnt/disk1/spilltest/doris/be/storage;/mnt/disk2/doris-spill;/mnt/disk3/doris-spill
spill_storage_limit=100%
```

| 매개변수 | 설명 |
|------|------|
| `spill_storage_root_path` | 스필 파일의 저장 경로입니다. 기본값은 `storage_root_path`와 같습니다. 전용 디스크 경로를 사용하는 것이 좋습니다. |
| `spill_storage_limit` | 스필 파일이 사용할 수 있는 최대 디스크 용량입니다. 절댓값(`100G`, `1T` 등) 또는 백분율(기본값 `20%`)을 지원합니다. 전용 디스크를 사용한다면 `100%`로 설정할 수 있습니다. |

### 2단계. FE 세션 변수 설정 {#step-2-configure-fe-session-variables}

```sql
SET enable_spill = true;
SET exec_mem_limit = 10g;
SET query_timeout = 3600;
```

| 변수 | 설명 |
|------|------|
| `enable_spill` | 스필 활성화 여부입니다. 기본값은 `false`입니다. 활성화하면 메모리가 부족할 때 스필이 자동으로 시작됩니다. |
| `exec_mem_limit` | 단일 쿼리가 사용할 수 있는 최대 메모리입니다. |
| `query_timeout` | 스필로 쿼리 지연 시간이 늘어나므로 그에 맞게 제한 시간을 늘리세요. 단위는 초입니다. |

### 3단계. Workload Group 설정 (선택 사항) {#step-3-configure-workload-group-optional}

단일 Workload Group이 프로세스 메모리를 모두 소모하지 않도록 `max_memory_percent`를 조정하세요.

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('max_memory_percent'='90%');
```

대규모 쿼리에서 먼저 스필이 발생하도록 슬롯 기반 동적 메모리 할당을 활성화하세요.

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('slot_memory_policy'='dynamic');
```

## 스필 상태 모니터링 {#monitor-spilling-status}

<!-- Knowledge type: monitoring and operations -->

### 감사 로그 {#audit-log}

FE 감사 로그에는 스필 중 읽고 쓴 데이터량을 기록하는 다음 필드가 추가됩니다.

```
SpillWriteBytesToLocalStorage=503412182|SpillReadBytesFromLocalStorage=503412182
```

| 필드 | 설명 |
|------|------|
| `SpillWriteBytesToLocalStorage` | 스필 중 디스크에 기록한 총 데이터량(바이트)입니다. |
| `SpillReadBytesFromLocalStorage` | 스필 중 디스크에서 읽은 총 데이터량(바이트)입니다. |

### 쿼리 프로파일 {#query-profile}

쿼리에서 스필이 시작되면 프로파일에 `Spill` 접두사가 붙은 카운터가 표시됩니다. 다음은 HashJoin의 해시 테이블 빌드 단계 예시입니다.

```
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

`Spilled: true`는 해당 연산자에서 스필이 발생했음을 나타냅니다.

### 시스템 테이블 `backend_active_tasks` {#system-table-backend_active_tasks}

`information_schema.backend_active_tasks`에 추가된 두 열에서 실행 중인 쿼리의 스필 데이터량을 실시간으로 확인할 수 있습니다.

| 열 | 설명 |
|------|------|
| `SPILL_WRITE_BYTES_TO_LOCAL_STORAGE` | 현재 쿼리가 디스크에 기록한 스필 데이터량(바이트)입니다. |
| `SPILL_READ_BYTES_FROM_LOCAL_STORAGE` | 현재 쿼리가 디스크에서 읽은 스필 데이터량(바이트)입니다. |

```sql
SELECT * FROM information_schema.backend_active_tasks;
```

출력 예시

```
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| BE_ID | FE_HOST    | WORKLOAD_GROUP_ID | QUERY_ID                          | TASK_TIME_MS | TASK_CPU_TIME_MS | SCAN_ROWS | SCAN_BYTES | BE_PEAK_MEMORY_BYTES | CURRENT_USED_MEMORY_BYTES | SHUFFLE_SEND_BYTES | SHUFFLE_SEND_ROWS | QUERY_TYPE | SPILL_WRITE_BYTES_TO_LOCAL_STORAGE | SPILL_READ_BYTES_FROM_LOCAL_STORAGE |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| 10009 | 10.16.10.8 |                 1 | 6f08c74afbd44fff-9af951270933842d |        13612 |            11025 |  12002430 | 1960955904 |            733243057 |                  70113260 |                  0 |                 0 | SELECT     |                          508110119 |                            26383070 |
| 10009 | 10.16.10.8 |                 1 | 871d643b87bf447b-865eb799403bec96 |            0 |                0 |         0 |          0 |                    0 |                         0 |                  0 |                 0 | SELECT     |                                  0 |                                   0 |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
```

## 성능 참고 자료 (TPC-DS 10TB) {#performance-reference-tpc-ds-10tb}

<!-- Knowledge type: test data -->

다음은 Alibaba Cloud 서버에서 쿼리를 한 번에 하나씩 실행한 테스트 결과입니다. 메모리와 데이터 용량의 비율이 약 **1:52**인 극단적인 상황에서도 스필을 사용하면 TPC-DS 쿼리 99개를 모두 완료할 수 있음을 확인했습니다.

**테스트 환경**

- FE 1개, vCPU 코어 16개, 메모리 32 GiB (ecs.c6.4xlarge)
- BE 3개, vCPU 코어 16개, 메모리 64 GiB (ecs.g6.4xlarge)
- 테스트 데이터는 TPC-DS 10TB이며 Alibaba Cloud DLF Catalog를 통해 마운트했습니다.

**총 28,102.386초 소요**

| 쿼리 | 소요 시간 (ms) | 쿼리 | 소요 시간 (ms) | 쿼리 | 소요 시간 (ms) |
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

향후 윈도우 함수(Window Function), Intersect 등 더 많은 연산자로 스필 지원을 확대하고, 스필 성능도 지속적으로 최적화할 예정입니다.
