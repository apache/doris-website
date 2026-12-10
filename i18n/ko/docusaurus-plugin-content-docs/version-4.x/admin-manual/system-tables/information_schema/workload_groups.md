---
{
    "title": "workload_groups",
    "language": "ko",
    "description": "Workload Group의 구성 정보를 기록합니다."
}
---

## 개요 {#overview}

Workload Group의 구성 정보를 기록합니다.

## 데이터베이스 {#database}


`information_schema`


## 테이블 정보 {#table-information}

| 열 이름 | 유형 | 설명 |
| --- | --- | --- |
| ID | bigint | Workload Group의 ID |
| NAME | varchar(256) | Workload Group의 이름 |
| MIN_CPU_PERCENT | varchar(256) | 최소 보장 CPU 비율(%) |
| MAX_CPU_PERCENT | varchar(256) | CPU 사용률 상한(%) |
| MIN_MEMORY_PERCENT | varchar(256) | 최소 보장 메모리 비율(%) |
| MAX_MEMORY_PERCENT | varchar(256) | 메모리 사용률 상한(%) |
| MAX_CONCURRENCY | bigint | FE당 동시에 실행할 수 있는 최대 쿼리 수 |
| MAX_QUEUE_SIZE | bigint | FE당 대기열에 넣을 수 있는 최대 쿼리 수 |
| QUEUE_TIMEOUT | bigint | 대기열 제한 시간(밀리초) |
| SCAN_THREAD_NUM | bigint | 로컬 스캔에 사용하는 스레드 수 |
| MAX_REMOTE_SCAN_THREAD_NUM | bigint | 원격 스캔 스레드 풀의 최대 스레드 수 |
| MIN_REMOTE_SCAN_THREAD_NUM | bigint | 원격 스캔 스레드 풀의 최소 스레드 수 |
| MEMORY_LOW_WATERMARK | varchar(256) | 그룹 메모리 한도를 기준으로 한 메모리 하한 임계값(%) |
| MEMORY_HIGH_WATERMARK | varchar(256) | 그룹 메모리 한도를 기준으로 한 메모리 상한 임계값(%) |
| COMPUTE_GROUP | varchar(256) | 소속 컴퓨트 그룹. 스토리지·컴퓨팅 통합 모드에서는 리소스 그룹(Tag)을 나타냅니다. |
| READ_BYTES_PER_SECOND | bigint | 로컬 읽기 속도 상한(바이트/초). -1은 제한이 없음을 의미합니다. |
| REMOTE_READ_BYTES_PER_SECOND | bigint | 원격 읽기 속도 상한(바이트/초). -1은 제한이 없음을 의미합니다. |

이 테이블은 구성 정보를 기록하며 `slot_memory_policy`, `running_query_num`, `waiting_query_num` 필드는 포함하지 않습니다. 이 필드를 확인하려면 [SHOW WORKLOAD GROUPS](../../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS)를 사용하세요.
