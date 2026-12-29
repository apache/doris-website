---
{
    "title": "모니터링 지표",
    "language": "ko",
    "description": "Doris FE 및 BE의 프로세스, JVM, 머신 모니터링 지표를 종합적으로 정리한 참조 문서입니다. 클러스터 상태 모니터링과 알림 설정에 활용할 수 있도록 P0 우선순위를 표시합니다."
}
---

# 모니터링 지표 {#monitoring-metrics}

<!-- Knowledge type: Configuration parameters / Parameter reference -->
<!-- Applicable scenarios: Cluster health monitoring / Alert configuration / Performance troubleshooting -->

Doris의 FE와 BE 프로세스에는 모두 모니터링 지표가 내장되어 있으며, 기본적으로 Prometheus 호환 형식으로 제공됩니다. 이 문서에서는 관측 가능한 모든 지표를 체계적으로 정리하고 우선순위(Priority)를 표시하여 Prometheus + Grafana 연동 후 모니터링 및 알림 시스템을 빠르게 구축할 수 있도록 합니다.

## 활용 시나리오 {#applicable-scenarios}

| 시나리오 | 목적 |
| --- | --- |
| 클러스터 상태 모니터링 | P0 지표를 통해 FE/BE 노드의 이상을 신속하게 감지 |
| 알림 설정 | QPS, 오류율, Compaction Score 등의 지표에 임계값 기반 알림 설정 |
| 성능 문제 해결 | 쿼리 지연 시간, 스레드 풀 대기열, 메모리 사용량 지표를 통해 병목 지점 파악 |
| 용량 계획 | 디스크 사용률, 태블릿 수, 연결 수를 통해 클러스터 부하 평가 |
| 장애 사후 분석 | 머신 지표(CPU, IO, 네트워크)와 프로세스 지표를 종합하여 장애의 근본 원인 분석 |

## 지표 분류 {#metric-categories}

Doris 모니터링 지표는 관측 대상에 따라 두 가지로 나뉩니다.

1. **프로세스 모니터링**: 쿼리 수, 트랜잭션 수, Compaction 상태 등 Doris 프로세스 자체의 런타임 지표를 표시합니다.
2. **노드 모니터링**: CPU, 메모리, IO, 네트워크 등 Doris 프로세스가 실행되는 머신의 리소스 지표를 표시합니다.

## 모니터링 지표 조회 {#retrieving-monitoring-metrics}

### Prometheus 호환 형식(기본값) {#prometheus-compatible-format-default}

FE 또는 BE 노드의 HTTP 포트에 직접 접속합니다.

```shell
curl http://fe_host:http_port/metrics
curl http://be_host:webserver_port/metrics
```

응답 예시:

```text
doris_fe_cache_added{type="partition"} 0
doris_fe_cache_added{type="sql"} 0
doris_fe_cache_hit{type="partition"} 0
doris_fe_cache_hit{type="sql"} 0
doris_fe_connection_total 2
```

### JSON 형식 {#json-format}

`type=json` 매개변수를 사용하여 JSON 형식으로 지표를 조회합니다.

```shell
curl http://fe_host:http_port/metrics?type=json
curl http://be_host:webserver_port/metrics?type=json
```

### bvar 지표 {#bvar-metrics}

BE 및 Meta Service / Recycler 프로세스는 brpc 서비스를 통해 bvar 지표도 내보냅니다. Prometheus 호환 형식으로 출력하려면 `/brpc_metrics`를 사용하고, 이름별로 진단 정보를 확인하려면 `/vars`를 사용합니다.

```shell
curl http://be_host:brpc_port/brpc_metrics
curl http://be_host:brpc_port/vars
curl http://cloud_host:brpc_listen_port/brpc_metrics
```

이 엔드포인트는 BE의 `brpc_port`(기본값 `8060`) 또는 Meta Service / Recycler의 `brpc_listen_port`(기본값 `5000`)를 사용합니다. 이 포트는 앞에서 설명한 FE / BE HTTP 모니터링 포트와 다릅니다. 아래의 bvar 이름은 등록된 이름을 그대로 사용하며, 모든 이름에 `doris_be_` 접두사가 붙는 것은 아닙니다.

#### 버전 식별 {#version-identification}

버전 4.1.5부터 BE 및 Meta Service / Recycler의 버전 지표에는 `/brpc_metrics`에서 다음 레이블이 포함됩니다.

| 지표 | 유형 | 레이블 | 의미 |
| --- | --- | --- | --- |
| `doris_be_version` | Gauge | `version`, `major`, `minor`, `patch`, `hotfix`, `short_hash` | BE 빌드 버전 및 커밋 식별자 |
| `doris_cloud_version` | Gauge | 위와 동일 | Meta Service / Recycler 빌드 버전 및 커밋 식별자 |

각 프로세스는 버전 샘플 하나를 내보냅니다. 지표 값은 기존 버전 인코딩을 유지합니다. 전체 버전은 `version` 레이블에서, 커밋 식별자는 `short_hash`에서 확인합니다. `doris_cloud_version`만으로는 프로세스가 Meta Service와 Recycler 중 어느 하나를 실행하는지, 둘 다 실행하는지 구분할 수 없습니다. 역할을 식별하려면 수집 대상 레이블을 추가하세요.

프로세스의 `bvar_max_dump_multi_dimension_metric_num` 설정은 다차원 bvar 샘플 수를 제한합니다. 기본값은 `5000`이며, `0`으로 설정하면 버전 지표와 같은 샘플을 내보내지 않습니다. BE는 버전 4.1.5부터 이 설정을 지원하며, 변경 후에는 재시작해야 합니다. [BE 설정](../config/be-config.md#bvar_max_dump_multi_dimension_metric_num)을 참조하세요.

## 모니터링 우선순위 및 권장 사항 {#monitoring-priority-and-best-practices}

<!-- Knowledge type: Best practices -->

- 각 지표 표의 마지막 열은 우선순위(Priority)입니다. **P0이 가장 중요하며**, 숫자가 클수록 중요도가 낮습니다. P0 지표부터 연동하세요.
- 대부분의 모니터링 지표는 Counter(누적값) 유형입니다. **유용한 정보를 얻으려면 일정한 간격(예: 15초마다)으로 샘플을 수집하고 단위 시간당 기울기를 계산해야 합니다**.

    예를 들어 `doris_fe_query_err`의 기울기를 계산하면 쿼리 오류율(초당 오류 수)을 구할 수 있습니다.

> 더욱 포괄적이고 유용한 모니터링 지표를 제공할 수 있도록 이 표를 보완하는 데 참여해 주세요.

## FE 모니터링 지표 {#fe-monitoring-metrics}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: FE node health monitoring / Metadata sync monitoring / Query performance monitoring -->

### 프로세스 모니터링 {#process-monitoring}

| 이름 | 레이블 | 단위 | 의미 | 설명 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| `doris_fe_cache_added` | {type="partition"} | 개수 | 새로 추가된 파티션 캐시의 누적 개수 |  |  |
|  | {type="sql"} | 개수 | 새로 추가된 SQL 캐시의 누적 개수 |  |  |
| `doris_fe_cache_hit` | {type="partition"} | 개수 | 파티션 캐시 적중 횟수 |  |  |
|  | {type="sql"} | 개수 | SQL 캐시 적중 횟수 |  |  |
| `doris_fe_connection_total` |  | 개수 | 현재 FE의 MySQL 포트 연결 수 | 쿼리 연결 수를 모니터링합니다. 연결 수가 한도를 초과하면 새 연결을 수락할 수 없습니다 | P0 |
| `doris_fe_counter_hit_sql_block_rule` |  | 개수 | SQL BLOCK RULE에 의해 차단된 쿼리 수 |  |  |
| `doris_fe_edit_log_clean` | {type="failed"} | 개수 | 이전 메타데이터 로그 정리 실패 횟수 | 정상적으로는 실패하지 않아야 합니다. 실패하면 관리자가 직접 조치해야 합니다 | P0 |
|  | {type="success"} | 개수 | 이전 메타데이터 로그 정리 성공 횟수 |  |  |
| `doris_fe_edit_log` | {type="accumulated_bytes"} | 바이트 | 메타데이터 로그 누적 쓰기량 | 기울기를 계산하여 쓰기 속도를 구하고 메타데이터 쓰기가 지연되는지 확인합니다 | P0 |
|  | {type="current_bytes"} | 바이트 | 현재 메타데이터 로그 크기 | editlog 크기를 모니터링합니다. 크기가 한도를 초과하면 관리자가 직접 조치해야 합니다 | P0 |
|  | {type="read"} | 개수 | 메타데이터 로그 읽기 횟수 | 기울기를 통해 메타데이터 읽기 빈도가 정상인지 확인합니다 | P0 |
|  | {type="write"} | 개수 | 메타데이터 로그 쓰기 횟수 | 기울기를 통해 메타데이터 쓰기 빈도가 정상인지 확인합니다 | P0 |
|  | {type="current"} | 개수 | 현재 메타데이터 로그 수 | editlog 수를 모니터링합니다. 개수가 한도를 초과하면 관리자가 직접 조치해야 합니다 | P0 |
| `doris_fe_editlog_write_latency_ms` |  | 밀리초 | 메타데이터 로그 쓰기 지연 시간의 백분위수 통계. 예를 들어 {quantile="0.75"}는 쓰기 지연 시간의 75번째 백분위수를 나타냅니다 |  |  |
| `doris_fe_image_clean` | {type="failed"} | 개수 | 이전 메타데이터 이미지 파일 정리 실패 횟수 | 정상적으로는 실패하지 않아야 합니다. 실패하면 관리자가 직접 조치해야 합니다 | P0 |
|  | {type="success"} | 개수 | 이전 메타데이터 이미지 파일 정리 성공 횟수 |  |  |
| `doris_fe_image_push` | {type="failed"} | 개수 | 다른 FE 노드로 메타데이터 이미지 파일 전송에 실패한 횟수 |  |  |
|  | {type="success"} | 개수 | 다른 FE 노드로 메타데이터 이미지 파일 전송에 성공한 횟수 |  |  |
| `doris_fe_image_write` | {type="failed"} | 개수 | 메타데이터 이미지 파일 생성 실패 횟수 | 정상적으로는 실패하지 않아야 합니다. 실패하면 관리자가 직접 조치해야 합니다 | P0 |
|  | {type="success"} | 개수 | 메타데이터 이미지 파일 생성 성공 횟수 |  |  |
| `doris_fe_job` |  | 개수 | 유형별 및 상태별 작업 수. 예를 들어 {job="load", type="INSERT", state="LOADING"}는 LOADING 상태인 INSERT 유형의 데이터 적재 작업 수를 나타냅니다 | 필요에 따라 클러스터의 유형별 작업 수를 확인합니다 | P0 |
| `doris_fe_max_journal_id` |  | 개수 | 현재 FE 노드의 최대 메타데이터 로그 ID. Master FE에서는 현재까지 기록한 최대 ID이며, Master가 아닌 FE에서는 현재까지 재생한 메타데이터 로그의 최대 ID입니다 | 여러 FE 간의 ID 차이가 지나치게 큰지 확인합니다. 차이가 크면 메타데이터 동기화에 문제가 있음을 의미합니다 | P0 |
| `doris_fe_max_tablet_compaction_score` |  | 개수 | 모든 BE 노드에서 가장 높은 Compaction Score | 현재 클러스터의 최대 Compaction Score가 지나치게 높은지 확인합니다. 값이 높으면 쿼리 또는 쓰기가 지연될 수 있습니다 | P0 |
| `doris_fe_qps` |  | 건/초 | 현재 FE의 초당 쿼리 수(쿼리 요청만 집계) | QPS | P0 |
| `doris_fe_query_err` |  | 개수 | 실패한 쿼리의 누적 수 |  |  |
| `doris_fe_query_err_rate` |  | 건/초 | 초당 실패한 쿼리 수 | 클러스터에서 쿼리 오류가 발생하는지 확인합니다 | P0 |
| `doris_fe_query_latency_ms` |  | 밀리초 | 쿼리 요청 지연 시간의 백분위수 통계. 예를 들어 {quantile="0.75"}는 쿼리 지연 시간의 75번째 백분위수를 나타냅니다 | 백분위수별 쿼리 지연 시간을 자세히 확인합니다 | P0 |
| `doris_fe_query_latency_ms_db` |  | 밀리초 | 데이터베이스별 쿼리 요청 지연 시간의 백분위수 통계. 예를 들어 {quantile="0.75",db="test"}는 test 데이터베이스의 쿼리 지연 시간 중 75번째 백분위수를 나타냅니다 | 각 데이터베이스의 백분위수별 쿼리 지연 시간을 자세히 확인합니다 | P0 |
| `doris_fe_query_olap_table` |  | 개수 | 내부 테이블(OlapTable)에 대한 쿼리 요청 수 |  |  |
| `doris_fe_query_total` |  | 개수 | 전체 쿼리 요청의 누적 수 |  |  |
| `doris_fe_report_queue_size` |  | 개수 | BE에서 주기적으로 보내는 각종 보고 작업을 처리하는 FE 측 대기열 길이 | Master FE 노드에서 보고 작업이 차단된 정도를 나타냅니다. 값이 클수록 FE의 처리 여력이 부족합니다 | P0 |
| `doris_fe_request_total` |  | 개수 | MySQL 포트를 통해 수신한 모든 작업 요청(쿼리 및 기타 구문 포함) |  |  |
| `doris_fe_routine_load_error_rows` |  | 개수 | 클러스터 내 모든 Routine Load 작업의 총 오류 행 수 |  |  |
| `doris_fe_routine_load_receive_bytes` |  | 바이트 | Routine Load 작업이 수신한 원본 메시지 페이로드의 누적 바이트 수입니다. WHERE 필터링 전에 측정하므로 WHERE 조건에 따라 제외된 데이터도 포함합니다. 테이블에 기록된 바이트 수는 측정하지 않습니다. |  |  |
| `doris_fe_routine_load_rows` |  | 개수 | 클러스터 내 모든 Routine Load 작업이 수신한 총 데이터 행 수 |  |  |
| `doris_fe_routine_load_get_meta_latency` |  | 밀리초 | 클러스터 내 모든 Routine Load 작업의 메타데이터 조회 지연 시간 |  |  |
| `doris_fe_routine_load_get_meta_count` |  | 개수 | 클러스터 내 모든 Routine Load 작업의 메타데이터 조회 횟수 |  |  |
| `doris_fe_routine_load_get_meta_fail_count` |  | 개수 | 클러스터 내 모든 Routine Load 작업의 메타데이터 조회 실패 횟수 |  |  |
| `doris_fe_routine_load_task_execute_time` |  | 밀리초 | 클러스터 내 모든 Routine Load 태스크의 실행 시간 |  |  |
| `doris_fe_routine_load_task_execute_count` |  | 개수 | 클러스터 내 모든 Routine Load 태스크의 실행 횟수 |  |  |
| `doris_fe_routine_load_lag` |  | 밀리초 | 클러스터 내 모든 Routine Load 작업의 소비 지연 시간 |  |  |
| `doris_fe_routine_load_progress` |  | 밀리초 | 클러스터 내 모든 Routine Load 작업의 소비 진행 상황 |  |  |
| `doris_fe_routine_load_abort_task_num` |  | 개수 | 클러스터 내 모든 Routine Load 작업에서 실패한 태스크 수 |  |  |
| `doris_fe_rps` |  | 개수 | 현재 FE의 초당 요청 수(쿼리 및 기타 유형의 구문 포함) | QPS와 함께 사용하여 클러스터가 처리하는 요청량을 확인합니다 | P0 |
| `doris_fe_scheduled_tablet_num` |  | 개수 | Master FE 노드가 현재 스케줄링 중인 태블릿 수. 복구 중인 복제본과 부하 분산을 위해 재배치 중인 복제본을 포함합니다 | 현재 클러스터에서 마이그레이션 중인 태블릿 수를 나타냅니다. 값이 오랫동안 영이 아닌 상태로 유지되면 클러스터가 불안정하다는 의미입니다 | P0 |
| `doris_fe_stats_cache_load_rejected` |  | 횟수 | 대기열이 가득 차서 이 FE가 통계 캐시 로드 요청을 거부한 누적 횟수입니다. 4.1.6 및 4.2.0부터 지원합니다. | 값이 계속 증가하면 로드 지연 시간, 요청량 및 [stats_fetch_queue_size](../config/fe-config.md#stats_fetch_queue_size)를 확인하세요. |  |
| `doris_fe_streaming_job_per_job_lag_messages` | `{job_id, job_name}` | 메시지 수 | [S3 알림 기반 데이터 적재](../../data-operate/import/import-way/streaming-job/continuous-load-s3-notification.md)에서 최근 관측한 수신 가능한 SQS 메시지 수의 근삿값입니다. 이미 수신하여 처리 중인 메시지는 제외합니다. 4.1.6 및 4.2.0부터 지원합니다. | Master FE만 이 지표를 보고합니다. 메시지 수를 확인할 수 없으면 지표를 출력하지 않습니다. |  |
| `doris_fe_tablet_max_compaction_score` |  | 개수 | 각 BE 노드가 보고한 Compaction Score. 예를 들어 {backend="172.21.0.1:9556"}는 "172.21.0.1:9556"에 있는 BE가 보고한 값을 나타냅니다 |  |  |
| `doris_fe_tablet_num` |  | 개수 | 각 BE 노드의 총 태블릿 수. 예를 들어 {backend="172.21.0.1:9556"}는 "172.21.0.1:9556"에 있는 BE의 현재 태블릿 수를 나타냅니다 | 태블릿이 균등하게 분포하는지, 절대값이 적절한지 확인합니다 | P0 |
| `doris_fe_tablet_status_count` |  | 개수 | Master FE 노드의 태블릿 스케줄러가 스케줄링한 태블릿의 누적 수 |  |  |
|  | {type="added"} | 개수 | Master FE 노드의 태블릿 스케줄러가 스케줄링한 태블릿의 누적 수. "added"는 스케줄링된 태블릿 수를 나타냅니다 |  |  |
|  | {type="in_sched"} | 개수 | 위와 동일합니다. 반복해서 스케줄링된 태블릿 수를 나타냅니다 | 값이 빠르게 증가하면 일부 태블릿이 오랫동안 비정상 상태에 있어 스케줄러가 해당 태블릿을 반복해서 스케줄링하고 있다는 의미입니다 |  |
|  | {type="not_ready"} | 개수 | 위와 동일합니다. 아직 스케줄링 시작 조건을 충족하지 못한 태블릿 수를 나타냅니다 | 값이 빠르게 증가하면 많은 태블릿이 비정상 상태이지만 스케줄링할 수 없다는 의미입니다 |  |
|  | {type="total"} | 개수 | 위와 동일합니다. 검사한 태블릿의 누적 수를 나타냅니다(스케줄링되지 않은 태블릿도 포함) |  |  |
|  | {type="unhealthy"} | 개수 | 위와 동일합니다. 검사한 비정상 태블릿의 누적 수를 나타냅니다 |  |  |
| `doris_fe_thread_pool` |  | 개수 | 각종 스레드 풀의 작업자 스레드 및 대기열 통계. `active_thread_num`은 현재 실행 중인 태스크 수, `pool_size`는 풀의 전체 스레드 수, `task_in_queue`는 현재 대기열에 있는 태스크 수를 나타냅니다 |  |  |
|  | {name="agent-task-pool"} | 개수 | Master FE가 BE에 Agent Task를 전송하는 데 사용하는 스레드 풀 |  |  |
|  | {name="connect-scheduler-check-timer"} | 개수 | MySQL 유휴 연결의 시간 초과 여부를 확인하는 스레드 풀 |  |  |
|  | {name="connect-scheduler-pool"} | 개수 | MySQL 연결 요청을 수신하는 스레드 풀 |  |  |
|  | {name="mysql-nio-pool"} | 개수 | NIO MySQL Server가 태스크를 처리하는 데 사용하는 스레드 풀 |  |  |
|  | {name="export-exporting-job-pool"} | 개수 | exporting 상태의 내보내기 작업을 스케줄링하는 스레드 풀 |  |  |
|  | {name="export-pending-job-pool"} | 개수 | pending 상태의 내보내기 작업을 스케줄링하는 스레드 풀 |  |  |
|  | {name="heartbeat-mgr-pool"} | 개수 | Master FE가 각 노드의 하트비트를 처리하는 데 사용하는 스레드 풀 |  |  |
|  | {name="loading-load-task-scheduler"} | 개수 | Master FE가 Broker Load 작업의 loading 태스크를 스케줄링하는 데 사용하는 스레드 풀 |  |  |
|  | {name="pending-load-task-scheduler"} | 개수 | Master FE가 Broker Load 작업의 pending 태스크를 스케줄링하는 데 사용하는 스레드 풀 |  |  |
|  | {name="schema-change-pool"} | 개수 | Master FE가 스키마 변경 작업을 스케줄링하는 데 사용하는 스레드 풀 |  |  |
|  | {name="thrift-server-pool"} | 개수 | FE 측 ThriftServer의 작업자 스레드 풀. fe.conf의 `rpc_port`에 해당하며 BE와 통신하는 데 사용됩니다 |  |  |
| `doris_fe_txn_counter` |  | 개수 | 상태별 데이터 적재 트랜잭션의 누적 수 | 데이터 적재 트랜잭션의 실행 상태를 확인합니다 | P0 |
|  | {type="begin"} | 개수 | 시작된 트랜잭션 수 |  |  |
|  | {type="failed"} | 개수 | 실패한 트랜잭션 수 |  |  |
|  | {type="reject"} | 개수 | 거부된 트랜잭션 수(예를 들어 현재 실행 중인 트랜잭션 수가 임계값을 초과하면 새 트랜잭션이 거부됨) |  |  |
|  | {type="success"} | 개수 | 성공한 트랜잭션 수 |  |  |
| `doris_fe_txn_status` |  | 개수 | 현재 상태별 데이터 적재 트랜잭션 수. 예를 들어 {type="committed"}는 committed 상태의 트랜잭션 수를 나타냅니다 | 상태별 데이터 적재 트랜잭션 수를 확인하여 적체 여부를 판단합니다 | P0 |
| `doris_fe_query_instance_num` |  | 개수 | 특정 사용자가 현재 요청 중인 프래그먼트 인스턴스 수. 예를 들어 {user="test_u"}는 사용자 test_u가 현재 요청 중인 인스턴스 수를 나타냅니다 | 특정 사용자가 쿼리 리소스를 과도하게 사용하는지 확인합니다 | P0 |
| `doris_fe_query_instance_begin` |  | 개수 | 특정 사용자가 요청을 시작한 프래그먼트 인스턴스 수. 예를 들어 {user="test_u"}는 사용자 test_u가 요청을 시작한 인스턴스 수를 나타냅니다 | 특정 사용자가 지나치게 많은 쿼리를 제출했는지 확인합니다 | P0 |
| `doris_fe_query_rpc_total` |  | 개수 | 특정 BE로 전송한 RPC 수. 예를 들어 {be="192.168.10.1"}는 IP 주소가 192.168.10.1인 BE로 전송한 RPC 수를 나타냅니다 | 특정 BE에 지나치게 많은 RPC를 보냈는지 확인합니다 |  |
| `doris_fe_query_rpc_failed` |  | 개수 | 특정 BE로 전송한 RPC의 실패 횟수. 예를 들어 {be="192.168.10.1"}는 IP 주소가 192.168.10.1인 BE로 전송한 RPC의 실패 횟수를 나타냅니다 | 특정 BE에 RPC 문제가 있는지 확인합니다 |  |
| `doris_fe_query_rpc_size` |  | 개수 | 특정 BE의 RPC 데이터 크기. 예를 들어 {be="192.168.10.1"}는 IP 주소가 192.168.10.1인 BE로 전송한 RPC 데이터의 바이트 수를 나타냅니다 | 특정 BE에 지나치게 큰 RPC를 보냈는지 확인합니다 |  |
| `doris_fe_txn_exec_latency_ms` |  | 밀리초 | 트랜잭션 실행 시간의 백분위수 통계. 예를 들어 {quantile="0.75"}는 트랜잭션 실행 시간의 75번째 백분위수를 나타냅니다 | 백분위수별 트랜잭션 실행 시간을 자세히 확인합니다 | P0 |
| `doris_fe_txn_publish_latency_ms` |  | 밀리초 | 트랜잭션 게시 시간의 백분위수 통계. 예를 들어 {quantile="0.75"}는 트랜잭션 게시 시간의 75번째 백분위수를 나타냅니다 | 백분위수별 트랜잭션 게시 시간을 자세히 확인합니다 | P0 |
| `doris_fe_txn_num` |  | 개수 | 특정 데이터베이스에서 현재 실행 중인 트랜잭션 수. 예를 들어 {db="test"}는 test 데이터베이스에서 현재 실행 중인 트랜잭션 수를 나타냅니다 | 특정 데이터베이스에 대량의 트랜잭션이 제출되었는지 확인합니다 | P0 |
| `doris_fe_publish_txn_num` |  | 개수 | 특정 데이터베이스에서 현재 게시 중인 트랜잭션 수. 예를 들어 {db="test"}는 test 데이터베이스에서 현재 게시 중인 트랜잭션 수를 나타냅니다 | 특정 데이터베이스에서 게시 중인 트랜잭션 수를 확인합니다 | P0 |
| `doris_fe_txn_replica_num` |  | 개수 | 특정 데이터베이스에서 현재 실행 중인 트랜잭션이 연 복제본 수. 예를 들어 {db="test"}는 test 데이터베이스에서 현재 실행 중인 트랜잭션이 연 복제본 수를 나타냅니다 | 특정 데이터베이스에서 다른 트랜잭션의 실행에 영향을 줄 정도로 많은 복제본을 열었는지 확인합니다 | P0 |
| `doris_fe_thrift_rpc_total` |  | 개수 | FE Thrift 인터페이스의 각 메서드가 수신한 RPC 요청 수. 예를 들어 {method="report"}는 report 메서드가 수신한 RPC 요청 수를 나타냅니다 | 특정 Thrift RPC 메서드의 부하를 확인합니다 |  |
| `doris_fe_thrift_rpc_latency_ms` |  | 밀리초 | FE Thrift 인터페이스의 메서드별 RPC 요청 처리 시간. 예를 들어 {method="report"}는 report 메서드의 RPC 요청 처리 시간을 나타냅니다 | 특정 Thrift RPC 메서드의 부하를 확인합니다 |  |
| `doris_fe_external_schema_cache` | {catalog="hive"} | 개수 | 특정 외부 Catalog의 스키마 캐시 항목 수 |  |  |
| `doris_fe_hive_meta_cache` | {catalog="hive"} | 개수 |  |  |  |
|  | `{type="partition_value"}` | 개수 | 특정 외부 Hive Metastore Catalog의 파티션 값 캐시 항목 수 |  |  |
|  | `{type="partition"}` | 개수 | 특정 외부 Hive Metastore Catalog의 파티션 캐시 항목 수 |  |  |
|  | `{type="file"}` | 개수 | 특정 외부 Hive Metastore Catalog의 파일 캐시 항목 수 |  |  |
| `doris_fe_virtual_compute_group_switch_total` | `{virtual_compute_group_id, virtual_compute_group_name, src_compute_group_id, src_compute_group_name, dst_compute_group_id, dst_compute_group_name}` | 개수 | 가상 컴퓨팅 그룹의 활성-대기 전환 누적 횟수. 버전 4.0.8부터 지원하며 컴퓨팅-스토리지 분리 모드에서만 생성됩니다 | 기울기를 통해 가상 컴퓨팅 그룹이 자주 전환되는지 확인할 수 있습니다. 전환이 잦으면 일반적으로 기본 컴퓨팅 그룹이 불안정하다는 의미입니다 |  |

### JVM 모니터링 {#jvm-monitoring}

| 이름 | 레이블 | 단위 | 의미 | 설명 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| `jvm_heap_size_bytes` |  | 바이트 | JVM 메모리 모니터링. max, used, committed 레이블은 각각 최대 메모리, 사용 중인 메모리, 커밋된 메모리를 나타냅니다 | JVM 메모리 사용량을 확인합니다 | P0 |
| `jvm_non_heap_size_bytes` |  | 바이트 | JVM 오프힙 메모리 통계 |  |  |
| `<GarbageCollector>` |  |  | GC 모니터링 | GarbageCollector는 특정 가비지 컬렉터를 가리킵니다 | P0 |
|  | {type="count"} | 개수 | 누적 GC 횟수 |  |  |
|  | {type="time"} | 밀리초 | 누적 GC 시간 |  |  |
| `jvm_old_size_bytes` |  | 바이트 | JVM Old 영역 메모리 통계 |  | P0 |
| `jvm_thread` |  | 개수 | JVM 스레드 수 통계 | JVM 스레드 수가 적절한지 확인합니다 | P0 |
| `jvm_young_size_bytes` |  | 바이트 | JVM Young 영역 메모리 통계 |  | P0 |

### 머신 모니터링 {#machine-monitoring}

| 이름 | 레이블 | 단위 | 의미 | 설명 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| `system_meminfo` |  | 바이트 | FE 노드가 실행되는 머신의 메모리 모니터링. `/proc/meminfo`에서 수집하며 `buffers`, `cached`, `memory_available`, `memory_free`, `memory_total`을 포함합니다 |  |  |
| `system_snmp` |  |  | FE 노드가 실행되는 머신의 네트워크 모니터링. `/proc/net/snmp`에서 수집합니다 |  |  |
|  | `{name="tcp_in_errs"}` | 개수 | TCP 패킷 수신 오류 횟수 |  |  |
|  | `{name="tcp_in_segs"}` | 개수 | 수신한 TCP 패킷 수 |  |  |
|  | `{name="tcp_out_segs"}` | 개수 | 전송한 TCP 패킷 수 |  |  |
|  | `{name="tcp_retrans_segs"}` | 개수 | TCP 패킷 재전송 횟수 |  |  |

## BE 모니터링 지표 {#be-monitoring-metrics}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: BE node health monitoring / Query and write performance monitoring / Compaction monitoring -->

### 프로세스 모니터링 {#process-monitoring-1}

| 이름 | 레이블 | 단위 | 의미 | 설명 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| `doris_be_active_scan_context_count` |  | 개수 | 현재 외부 시스템이 직접 열어 둔 스캐너 수 |  |  |
| `doris_be_ann_index_build_index_threads` |  | 스레드 수 | 이 BE에서 ANN 인덱스 빌드를 위해 현재 예약한 OpenMP 스레드 수입니다. 각 호출은 완료 시 예약한 스레드를 반환합니다. | 4.1.6 및 4.2.0부터 이 값을 [호출당 예약 수 및 전체 한도](../../table-design/index/vector-index/index-management.md#ann-build-threads)와 비교하여 새 호출이 대기해야 하는지 확인할 수 있습니다. |  |
| `doris_be_add_batch_task_queue_size` |  | 개수 | 데이터 적재 중 배치를 수신하는 스레드 풀의 대기열 크기 | 값이 0보다 크면 데이터 적재 태스크의 수신 측에 작업이 적체되어 있다는 의미입니다 | P0 |
| `agent_task_queue_size` |  | 개수 | 각 Agent Task 처리 대기열의 길이. 예를 들어 `{type="CREATE_TABLE"}`은 CREATE_TABLE 태스크 대기열의 길이를 나타냅니다 |  |  |
| `doris_be_brpc_endpoint_stub_count` |  | 개수 | BE 간 통신을 위해 생성된 brpc 스텁 수 |  |  |
| `doris_be_brpc_function_endpoint_stub_count` |  | 개수 | Remote RPC와 통신하기 위해 생성된 brpc 스텁 수 |  |  |
| `doris_be_cache_capacity` |  |  | 특정 LRU 캐시의 용량 |  |  |
| `doris_be_cache_usage` |  |  | 특정 LRU 캐시의 사용량 | 메모리 사용량을 확인합니다 | P0 |
| `doris_be_cache_usage_ratio` |  |  | 특정 LRU 캐시의 사용률 |  |  |
| `doris_be_cache_lookup_count` |  |  | 특정 LRU 캐시의 조회 횟수 |  |  |
| `doris_be_cache_hit_count` |  |  | 특정 LRU 캐시의 적중 횟수 |  |  |
| `doris_be_cache_hit_ratio` |  |  | 특정 LRU 캐시의 적중률 | 캐시가 효과적으로 작동하는지 확인합니다 | P0 |
|  | {name="DataPageCache"} | 개수 | DataPageCache는 데이터 페이지를 캐싱합니다 | 데이터 캐시로, 쿼리 효율에 직접 영향을 줍니다 | P0 |
|  | {name="IndexPageCache"} | 개수 | IndexPageCache는 데이터의 인덱스 페이지를 캐싱합니다 | 인덱스 캐시로, 쿼리 효율에 직접 영향을 줍니다 | P0 |
|  | {name="LastSuccessChannelCache"} | 개수 | LastSuccessChannelCache는 데이터 적재 수신 측의 LoadChannel을 캐싱합니다 |  |  |
|  | {name="SegmentCache"} | 개수 | SegmentCache는 인덱스 정보 등 이미 열린 세그먼트의 정보를 캐싱합니다 |  |  |
| `doris_be_chunk_pool_local_core_alloc_count` |  | 개수 | ChunkAllocator에서 바인딩된 코어의 메모리 큐로부터 메모리를 할당한 횟수 |  |  |
| `doris_be_chunk_pool_other_core_alloc_count` |  | 개수 | ChunkAllocator에서 다른 코어의 메모리 큐로부터 메모리를 할당한 횟수 |  |  |
| `doris_be_chunk_pool_reserved_bytes` |  | 바이트 | ChunkAllocator에 예약된 메모리 크기 |  |  |
| `doris_be_chunk_pool_system_alloc_cost_ns` |  | 나노초 | SystemAllocator가 메모리 할당에 사용한 누적 시간 | 기울기를 통해 메모리 할당에 소요되는 시간을 확인합니다 | P0 |
| `doris_be_chunk_pool_system_alloc_count` |  | 개수 | SystemAllocator의 메모리 할당 횟수 |  |  |
| `doris_be_chunk_pool_system_free_cost_ns` |  | 나노초 | SystemAllocator가 메모리 해제에 사용한 누적 시간 | 기울기를 통해 메모리 해제에 소요되는 시간을 확인합니다 | P0 |
| `doris_be_chunk_pool_system_free_count` |  | 개수 | SystemAllocator의 메모리 해제 횟수 |  |  |
| `doris_be_compaction_bytes_total` |  | 바이트 | Compaction으로 처리한 누적 데이터량 | Compaction 태스크의 입력 행 집합이 차지하는 디스크 공간을 기록합니다. 기울기를 통해 Compaction 처리 속도를 확인합니다 | P0 |
|  | {type="base"} | 바이트 | Base Compaction의 누적 데이터량 |  |  |
|  | {type="cumulative"} | 바이트 | Cumulative Compaction의 누적 데이터량 |  |  |
| `doris_be_compaction_deltas_total` |  | 개수 | Compaction으로 처리한 행 집합의 누적 수 | Compaction 태스크의 입력 행 집합 수를 기록합니다 |  |
|  | {type="base"} | 개수 | Base Compaction으로 처리한 행 집합의 누적 수 |  |  |
|  | {type="cumulative"} | 개수 | Cumulative Compaction으로 처리한 행 집합의 누적 수 |  |  |
| `doris_be_disks_compaction_num` |  | 개수 | 특정 데이터 디렉터리에서 현재 실행 중인 Compaction 태스크 수. 예를 들어 `{path="/path1/"}`은 `/path1` 디렉터리에서 현재 실행 중인 태스크 수를 나타냅니다 | 각 디스크의 Compaction 태스크 수가 적절한지 확인합니다 | P0 |
| `doris_be_disks_compaction_score` |  | 개수 | 특정 데이터 디렉터리에서 현재 사용 중인 Compaction 토큰 수. 예를 들어 `{path="/path1/"}`은 `/path1` 디렉터리에서 현재 사용 중인 토큰 수를 나타냅니다 |  |  |
| `doris_be_compaction_used_permits` |  | 개수 | Compaction 태스크가 이미 사용한 토큰 수 | Compaction의 리소스 소비량을 나타냅니다 |  |
| `doris_be_compaction_waitting_permits` |  | 개수 | Compaction 토큰을 기다리는 항목 수 |  |  |
| `doris_be_data_stream_receiver_count` |  | 개수 | 수신 측의 데이터 Receiver 수 | FIXME: 벡터화 엔진에는 이 지표가 없습니다 |  |
| `doris_be_disks_avail_capacity` |  | 바이트 | 특정 데이터 디렉터리가 있는 디스크의 남은 공간. 예를 들어 `{path="/path1/"}`은 `/path1` 디렉터리가 있는 디스크의 남은 공간을 나타냅니다 |  | P0 |
| `doris_be_disks_local_used_capacity` |  | 바이트 | 특정 데이터 디렉터리가 있는 디스크에서 사용 중인 로컬 공간 |  |  |
| `doris_be_disks_remote_used_capacity` |  | 바이트 | 특정 데이터 디렉터리가 있는 디스크에 대응하는 원격 디렉터리의 사용 공간 |  |  |
| `doris_be_disks_state` |  | 불리언 | 특정 데이터 디렉터리의 디스크 상태. 1은 정상, 0은 비정상을 나타냅니다 |  |  |
| `doris_be_disks_total_capacity` |  | 바이트 | 특정 데이터 디렉터리가 있는 디스크의 총용량 | `doris_be_disks_avail_capacity`와 함께 사용하여 디스크 사용률을 계산합니다 | P0 |
| `doris_be_engine_requests_total` |  | 개수 | BE의 각종 태스크 실행 상태별 누적 횟수 |  |  |
|  | {status="failed",type="xxx"} | 개수 | xxx 유형 태스크의 누적 실패 횟수 |  |  |
|  | {status="total",type="xxx"} | 개수 | xxx 유형 태스크의 누적 총 실행 횟수 | 필요에 따라 태스크 유형별 실패 횟수를 모니터링합니다 | P0 |
|  | `{status="skip",type="report_all_tablets"}` | 개수 | xxx 유형 태스크의 실행을 건너뛴 누적 횟수 |  |  |
| `doris_be_fragment_endpoint_count` |  | 개수 | `doris_be_data_stream_receiver_count`와 동일 | FIXME: `doris_be_data_stream_receiver_count`와 집계 값이 같습니다. 벡터화 엔진에는 이 지표도 없습니다 |  |
| `doris_be_fragment_request_duration_us` |  | 마이크로초 | 모든 프래그먼트 인스턴스의 누적 실행 시간 | 기울기를 통해 인스턴스 실행 시간을 확인합니다 | P0 |
| `doris_be_fragment_requests_total` |  | 개수 | 실행된 프래그먼트 인스턴스의 누적 수 |  |  |
| `doris_be_load_channel_count` |  | 개수 | 현재 열려 있는 데이터 적재 채널 수 | 값이 클수록 현재 실행 중인 데이터 적재 태스크가 많습니다 | P0 |
| `doris_be_local_bytes_read_total` |  | 바이트 | `LocalFileReader`가 읽은 바이트 수 |  | P0 |
| `doris_be_local_bytes_written_total` |  | 바이트 | `LocalFileWriter`가 기록한 바이트 수 |  | P0 |
| `doris_be_local_file_reader_total` |  | 개수 | 열린 `LocalFileReader` 인스턴스의 누적 수 |  |  |
| `doris_be_local_file_open_reading` |  | 개수 | 현재 열려 있는 `LocalFileReader` 인스턴스 수 |  |  |
| `doris_be_local_file_writer_total` |  | 개수 | 열린 `LocalFileWriter` 인스턴스의 누적 수 |  |  |
| `doris_be_mem_consumption` |  | 바이트 | 특정 모듈의 현재 메모리 사용량. 예를 들어 {type="compaction"}은 Compaction 모듈의 현재 총 메모리 사용량을 나타냅니다 | 동일한 유형의 MemTracker에서 값을 가져옵니다. FIXME |  |
| `doris_be_memory_allocated_bytes` |  | 바이트 | BE 프로세스의 물리 메모리 크기. `/proc/self/status/VmRSS`에서 가져옵니다 |  | P0 |
| `doris_be_memory_jemalloc` |  | 바이트 | Jemalloc 통계. `je_mallctl`에서 가져옵니다 | 각 값의 의미는 다음 문서를 참조하세요. https://jemalloc.net/jemalloc.3.html | P0 |
| `doris_be_memory_pool_bytes_total` |  | 바이트 | 모든 MemPool이 현재 점유하는 메모리 크기. 통계값이므로 실제 메모리 사용량을 나타내지는 않습니다 |  |  |
| `doris_be_memtable_flush_duration_us` |  | 마이크로초 | 멤테이블을 디스크에 기록하는 데 소요된 누적 시간 | 기울기를 통해 쓰기 지연 시간을 확인합니다 | P0 |
| `doris_be_memtable_flush_total` |  | 개수 | 디스크에 기록한 멤테이블의 누적 수 | 기울기를 통해 파일 쓰기 빈도를 계산합니다 | P0 |
| `doris_be_meta_request_duration` |  | 마이크로초 | RocksDB의 메타데이터에 접근하는 데 소요된 누적 시간 | 기울기를 통해 BE 메타데이터의 읽기 및 쓰기 지연 시간을 확인합니다 | P0 |
|  | {type="read"} | 마이크로초 | 읽기 시간 |  |  |
|  | {type="write"} | 마이크로초 | 쓰기 시간 |  |  |
| `doris_be_meta_request_total` |  | 개수 | RocksDB의 메타데이터에 접근한 누적 횟수 | 기울기를 통해 BE 메타데이터 접근 빈도를 확인합니다 | P0 |
|  | {type="read"} | 개수 | 읽기 횟수 |  |  |
|  | {type="write"} | 개수 | 쓰기 횟수 |  |  |
| `doris_be_fragment_instance_count` |  | 개수 | 현재 수신한 프래그먼트 인스턴스 수 | 인스턴스가 적체되는지 확인합니다 | P0 |
| `doris_be_process_fd_num_limit_hard` |  | 개수 | BE 프로세스의 파일 핸들 수에 대한 하드 한도. `/proc/pid/limits`에서 수집합니다 |  |  |
| `doris_be_process_fd_num_limit_soft` |  | 개수 | BE 프로세스의 파일 핸들 수에 대한 소프트 한도. `/proc/pid/limits`에서 수집합니다 |  |  |
| `doris_be_process_fd_num_used` |  | 개수 | BE 프로세스가 사용 중인 파일 핸들 수. `/proc/self/fd`의 항목 수를 집계하여 수집합니다 |  |  |
| `doris_be_process_thread_num` |  | 개수 | BE 프로세스의 스레드 수. `/proc/pid/task`에서 수집합니다 |  | P0 |
| `doris_be_query_cache_memory_total_byte` |  | 바이트 | 쿼리 캐시가 점유하는 바이트 수 |  |  |
| `doris_be_query_cache_partition_total_count` |  | 개수 | 현재 파티션 캐시의 항목 수 |  |  |
| `doris_be_query_cache_sql_total_count` |  | 개수 | 현재 SQL 캐시의 항목 수 |  |  |
| `doris_be_query_scan_bytes` |  | 바이트 | 읽은 데이터의 누적량. Olap 테이블에서 읽은 데이터만 집계합니다 |  |  |
| `doris_be_query_scan_bytes_per_second` |  | 바이트/초 | `doris_be_query_scan_bytes`를 기준으로 계산한 읽기 속도 | 쿼리 처리 속도를 확인합니다 | P0 |
| `doris_be_query_scan_rows` |  | 개수 | 읽은 행의 누적 수. Olap 테이블에서 읽은 데이터만 집계합니다. 이 값은 RawRowsRead입니다(인덱스에 의해 건너뛰어 실제로 읽지 않은 데이터 행도 집계에 포함됨) | 기울기를 통해 쿼리 처리 속도를 확인합니다 | P0 |
| `doris_be_result_block_queue_count` |  | 개수 | 현재 쿼리 결과 캐시에 있는 프래그먼트 인스턴스 수 | 이 대기열은 외부 시스템이 데이터를 직접 읽을 때만 사용됩니다. 예를 들어 Spark on Doris가 외부 스캔을 통해 데이터를 쿼리하는 경우입니다 |  |
| `doris_be_result_buffer_block_count` |  | 개수 | 현재 쿼리 결과 캐시에 있는 쿼리 수 | 현재 BE에서 FE가 소비하기를 기다리는 쿼리 결과가 얼마나 많은지 나타냅니다 | P0 |
| `doris_be_routine_load_task_count` |  | 개수 | 현재 실행 중인 Routine Load 태스크 수 |  |  |
| `doris_be_rowset_count_generated_and_in_use` |  | 개수 | 마지막 시작 이후 새로 추가되어 현재 사용 중인 행 집합 ID 수 |  |  |
| `doris_be_s3_bytes_read_total` |  | 개수 | `S3FileReader`를 연 누적 횟수 |  |  |
| `doris_be_s3_file_open_reading` |  | 개수 | 현재 열려 있는 `S3FileReader` 인스턴스 수 |  |  |
| `doris_be_s3_bytes_read_total` |  | 바이트 | `S3FileReader`가 읽은 누적 바이트 수 |  |  |
| `doris_be_scanner_thread_pool_queue_size` |  | 개수 | OlapScanner에 사용하는 스레드 풀의 현재 대기열 크기 | 값이 영보다 크면 스캐너가 적체되기 시작했다는 의미입니다 | P0 |
| `doris_be_segment_read` | `{type="segment_read_total"}` | 개수 | 읽은 세그먼트의 누적 수 |  |  |
| `doris_be_segment_read` | `{type="segment_row_total"}` | 개수 | 여러 세그먼트에서 읽은 행의 누적 수 | 인덱스로 필터링된 행도 포함합니다. 읽은 세그먼트 수에 세그먼트당 전체 행 수를 곱한 값과 같습니다 |  |
| `doris_be_send_batch_thread_pool_queue_size` |  | 개수 | 데이터 적재 중 데이터 패킷을 전송하는 스레드 풀의 대기열 크기 | 값이 0보다 크면 작업이 적체되어 있다는 의미입니다 | P0 |
| `doris_be_send_batch_thread_pool_thread_num` |  | 개수 | 데이터 적재 중 데이터 패킷을 전송하는 스레드 풀의 스레드 수 |  |  |
| `doris_be_small_file_cache_count` |  | 개수 | 현재 BE에 캐싱된 소형 파일 수 |  |  |
| `doris_be_streaming_load_current_processing` |  | 개수 | 현재 실행 중인 Stream Load 태스크 수 | curl 명령으로 전송한 태스크만 포함합니다 |  |
| `doris_be_streaming_load_duration_ms` |  | 밀리초 | 모든 Stream Load 태스크의 누적 실행 시간 |  |  |
| `doris_be_streaming_load_requests_total` |  | 개수 | Stream Load 태스크의 누적 수 | 기울기를 통해 태스크 제출 빈도를 확인합니다 | P0 |
| `doris_be_stream_load_pipe_count` |  | 개수 | 현재 Stream Load 데이터 파이프 수 | Stream Load와 Routine Load 태스크를 모두 포함합니다 |  |
| `doris_be_stream_load` | {type="load_rows"} | 개수 | Stream Load를 통해 최종적으로 적재된 행의 누적 수 | Stream Load와 Routine Load 태스크를 모두 포함합니다 | P0 |
| `doris_be_stream_load` | {type="receive_bytes"} | 바이트 | Stream Load가 수신한 누적 바이트 수 | Stream Load가 HTTP를 통해 수신한 데이터와 Routine Load가 Kafka에서 읽은 데이터를 포함합니다 | P0 |
| `doris_be_tablet_base_max_compaction_score` |  | 개수 | 현재 최대 Base Compaction Score | 이 값은 실시간으로 변하므로 최댓값을 놓칠 수 있습니다. 값이 높을수록 Compaction 적체가 심합니다 | P0 |
| `doris_be_tablet_cumulative_max_compaction_score` |  | 개수 | 모든 Cumulative Compaction 전략에서 현재 가장 높은 Compaction Score | 전체 전략을 통합한 최댓값으로 유지됩니다 |  |
| `doris_be_tablet_version_num_distribution` |  | 개수 | 태블릿 버전 수의 히스토그램 | 태블릿 버전 수의 분포를 나타냅니다 | P0 |
| `doris_be_thrift_connections_total` |  | 개수 | 생성된 Thrift 연결의 누적 수. 예를 들어 `{name="heartbeat"}`는 하트비트 서비스에 대한 누적 연결 수를 나타냅니다 | BE가 서버 역할을 하는 Thrift 서버의 연결을 집계합니다 |  |
| `doris_be_thrift_current_connections` |  | 개수 | 현재 Thrift 연결 수. 예를 들어 `{name="heartbeat"}`는 하트비트 서비스의 현재 연결 수를 나타냅니다 | 위와 동일 |  |
| `doris_be_thrift_opened_clients` |  | 개수 | 현재 열려 있는 Thrift 클라이언트 수. 예를 들어 `{name="frontend"}`는 FE 서비스에 접근하는 클라이언트 수를 나타냅니다 |  |  |
| `doris_be_thrift_used_clients` |  | 개수 | 현재 사용 중인 Thrift 클라이언트 수. 예를 들어 `{name="frontend"}`는 현재 FE 서비스에 접근하는 데 사용 중인 클라이언트 수를 나타냅니다 |  |  |
| `doris_be_timeout_canceled_fragment_count` |  | 개수 | 시간 초과로 취소된 프래그먼트 인스턴스의 누적 수 | 이 값은 중복 집계될 수 있습니다. 예를 들어 일부 프래그먼트 인스턴스가 여러 번 취소될 수 있습니다 | P0 |
| `doris_be_stream_load_txn_request` | {type="begin"} | 개수 | 시작된 Stream Load 트랜잭션의 누적 수 | Stream Load와 Routine Load 태스크를 모두 포함합니다 |  |
| `doris_be_stream_load_txn_request` | {type="commit"} | 개수 | 성공적으로 커밋된 Stream Load 트랜잭션의 누적 수 | 위와 동일 |  |
| `doris_be_stream_load_txn_request` | {type="rollback"} | 개수 | 실패한 Stream Load 트랜잭션의 누적 수 | 위와 동일 |  |
| `doris_be_unused_rowsets_count` |  | 개수 | 현재 폐기된 행 집합 수 | 정상적인 상황에서는 이러한 행 집합이 주기적으로 삭제됩니다 |  |
| `doris_be_upload_fail_count` |  | 개수 | 계층형 스토리지 기능에서 원격 스토리지로 행 집합 업로드에 실패한 누적 횟수 |  |  |
| `doris_be_upload_rowset_count` |  | 개수 | 계층형 스토리지 기능에서 원격 스토리지로 행 집합 업로드에 성공한 누적 횟수 |  |  |
| `doris_be_upload_total_byte` |  | 바이트 | 계층형 스토리지 기능에서 원격 스토리지로 성공적으로 업로드한 행 집합의 누적 데이터량 |  |  |
| `doris_be_load_bytes` |  | 바이트 | 태블릿 싱크를 통해 전송한 누적 바이트 수 | 데이터 적재량을 확인합니다 | P0 |
| `doris_be_load_rows` |  | 개수 | 태블릿 싱크를 통해 전송한 행의 누적 수 | 데이터 적재량을 확인합니다 | P0 |
| `fragment_thread_pool_queue_size` |  | 개수 | 쿼리 실행 스레드 풀의 현재 대기열 길이 | 값이 영보다 크면 쿼리 스레드가 모두 소진되어 쿼리가 적체되고 있다는 의미입니다 | P0 |
| `doris_be_all_rowsets_num` |  | 개수 | 현재 전체 행 집합 수 |  | P0 |
| `doris_be_all_segments_num` |  | 개수 | 현재 전체 세그먼트 수 |  | P0 |
| `doris_be_heavy_work_max_threads` |  | 개수 | brpc heavy 스레드 풀의 스레드 수 |  | P0 |
| `doris_be_light_work_max_threads` |  | 개수 | brpc light 스레드 풀의 스레드 수 |  | P0 |
| `doris_be_heavy_work_pool_queue_size` |  | 개수 | brpc heavy 스레드 풀의 최대 대기열 길이. 초과하면 작업 제출이 차단됩니다 |  | P0 |
| `doris_be_light_work_pool_queue_size` |  | 개수 | brpc light 스레드 풀의 최대 대기열 길이. 초과하면 작업 제출이 차단됩니다 |  | P0 |
| `doris_be_heavy_work_active_threads` |  | 개수 | brpc heavy 스레드 풀의 활성 스레드 수 |  | P0 |
| `doris_be_light_work_active_threads` |  | 개수 | brpc light 스레드 풀의 활성 스레드 수 |  | P0 |
| `routine_load_get_msg_latency` |  | 밀리초 | Routine Load가 Kafka 메시지를 가져올 때의 지연 시간 |  |  |
| `routine_load_get_msg_count` |  | 개수 | Routine Load가 Kafka 메시지를 가져온 횟수 |  |  |
| `routine_load_consume_bytes` |  | 바이트 | Routine Load가 Kafka에서 소비한 데이터량 |  |  |
| `routine_load_consume_rows` |  | 개수 | Routine Load가 Kafka에서 소비한 행 수 |  |  |
| `doris_be_tablet_size_based_max_compaction_score` |  | 개수 | 크기 기반(Size-based) 전략의 현재 최대 Cumulative Compaction Score | 4.1.5에서 추가된 Gauge입니다. 컴퓨팅-스토리지 통합 모드와 분리 모드를 지원합니다 |  |
| `doris_be_tablet_time_series_max_compaction_score` |  | 개수 | 시계열(Time-series) 전략의 현재 최대 Cumulative Compaction Score | 4.1.5에서 추가된 Gauge입니다. 컴퓨팅-스토리지 통합 모드와 분리 모드를 지원합니다 |  |
| `doris_be_hdfs_file_open_reading` |  | 개수 | 현재 실제로 열려 있는 HDFS 파일 핸들 수 | Gauge입니다. 버전 4.1.5부터 리더 객체 대신 공유 파일 핸들을 기준으로 집계합니다 |  |
| `doris_be_hdfs_file_reader_total` |  | 개수 | HDFS 파일 핸들을 성공적으로 연 누적 횟수 | Counter입니다. 버전 4.1.5부터 파일을 실제로 열지 않은 리더는 이 값을 증가시키지 않으며, 캐싱된 핸들을 재사용할 때도 중복 집계하지 않습니다 |  |

두 전략별 Compaction Score는 모두 최댓값입니다. 두 값을 더하거나 Counter처럼 변화율을 계산하지 마세요. 전체 검사를 완료한 후 조건에 맞는 태블릿이 없는 전략의 값은 영으로 초기화될 수 있습니다. 통합 모드에서 디스크 용량 제한 때문에 일부 디렉터리의 검사를 건너뛴 경우, 이를 근거로 이전 관측값을 낮추지는 않습니다.

### 머신 모니터링 {#machine-monitoring-1}

| 이름 | 레이블 | 단위 | 의미 | 설명 | 우선순위 |
| --- | --- | --- | --- | --- | --- |
| `doris_be_cpu` |  | 개수 | CPU 관련 모니터링 지표. `/proc/stat`에서 논리 코어별로 값을 수집합니다. 예를 들어 `{device="cpu0",mode="nice"}`는 cpu0의 nice 값을 나타냅니다 | 이 값으로 CPU 사용률을 계산할 수 있습니다 | P0 |
| `doris_be_disk_bytes_read` |  | 바이트 | 디스크 누적 읽기량. `/proc/diskstats`에서 디스크별로 값을 수집합니다. 예를 들어 `{device="vdd"}`는 vdd 디스크의 값을 나타냅니다 |  |  |
| `doris_be_disk_bytes_written` |  | 바이트 | 디스크 누적 쓰기량. 수집 방식은 위와 동일합니다 |  |  |
| `doris_be_disk_io_time_ms` |  | 밀리초 | 수집 방식은 위와 동일합니다 | 이 값으로 IO 사용률을 계산할 수 있습니다 | P0 |
| `doris_be_disk_io_time_weighted` |  | 밀리초 | 수집 방식은 위와 동일합니다 |  |  |
| `doris_be_disk_reads_completed` |  | 개수 | 수집 방식은 위와 동일합니다 |  |  |
| `doris_be_disk_read_time_ms` |  | 밀리초 | 수집 방식은 위와 동일합니다 |  |  |
| `doris_be_disk_writes_completed` |  | 개수 | 수집 방식은 위와 동일합니다 |  |  |
| `doris_be_disk_write_time_ms` |  | 밀리초 | 수집 방식은 위와 동일합니다 |  |  |
| `doris_be_fd_num_limit` |  | 개수 | 시스템 파일 핸들 수의 상한. `/proc/sys/fs/file-nr`에서 수집합니다 |  |  |
| `doris_be_fd_num_used` |  | 개수 | 시스템에서 사용 중인 파일 핸들 수. `/proc/sys/fs/file-nr`에서 수집합니다 |  |  |
| `doris_be_file_created_total` |  | 개수 | 로컬 파일 생성 누적 횟수 | `local_file_writer`를 호출하고 최종적으로 닫힌 모든 파일을 집계합니다 |  |
| `doris_be_load_average` |  | 개수 | 머신의 평균 부하(Load Avg) 모니터링 지표. 예를 들어 {mode="15_minutes"}는 15분 평균 부하를 나타냅니다 | 머신 전체의 부하를 확인합니다 | P0 |
| `doris_be_max_disk_io_util_percent` |  | 백분율 | 모든 디스크의 IO 사용률을 계산하여 구한 최댓값 |  | P0 |
| `doris_be_max_network_receive_bytes_rate` |  | 바이트/초 | 모든 네트워크 인터페이스의 수신 속도를 계산하여 구한 최댓값 |  | P0 |
| `doris_be_max_network_send_bytes_rate` |  | 바이트/초 | 모든 네트워크 인터페이스의 전송 속도를 계산하여 구한 최댓값 |  | P0 |
| `doris_be_memory_pgpgin` |  | 바이트 | 시스템이 디스크에서 메모리 페이지로 기록한 데이터량 |  |  |
| `doris_be_memory_pgpgout` |  | 바이트 | 시스템 메모리 페이지에서 디스크로 기록한 데이터량 |  |  |
| `doris_be_memory_pswpin` |  | 바이트 | 시스템이 디스크에서 메모리로 스왑 인한 데이터량 | 일반적으로 스왑을 비활성화해야 하므로 이 값은 0이어야 합니다 |  |
| `doris_be_memory_pswpout` |  | 바이트 | 시스템이 메모리에서 디스크로 스왑 아웃한 데이터량 | 일반적으로 스왑을 비활성화해야 하므로 이 값은 0이어야 합니다 |  |
| `doris_be_network_receive_bytes` |  | 바이트 | 네트워크 인터페이스별 누적 수신 바이트 수. `/proc/net/dev`에서 수집합니다 |  |  |
| `doris_be_network_receive_packets` |  | 개수 | 네트워크 인터페이스별 누적 수신 패킷 수. `/proc/net/dev`에서 수집합니다 |  |  |
| `doris_be_network_send_bytes` |  | 바이트 | 네트워크 인터페이스별 누적 전송 바이트 수. `/proc/net/dev`에서 수집합니다 |  |  |
| `doris_be_network_send_packets` |  | 개수 | 네트워크 인터페이스별 누적 전송 패킷 수. `/proc/net/dev`에서 수집합니다 |  |  |
| `doris_be_proc` | `{mode="ctxt_switch"}` | 개수 | CPU 컨텍스트 전환 누적 횟수. `/proc/stat`에서 수집합니다 | 비정상적인 컨텍스트 전환이 발생하는지 확인합니다 | P0 |
| `doris_be_proc` | `{mode="interrupt"}` | 개수 | CPU 인터럽트 누적 횟수. `/proc/stat`에서 수집합니다 |  |  |
| `doris_be_proc` | `{mode="procs_blocked"}` | 개수 | 시스템에서 현재 차단된 프로세스 수(예: IO 대기 중). `/proc/stat`에서 수집합니다 |  |  |
| `doris_be_proc` | `{mode="procs_running"}` | 개수 | 시스템에서 현재 실행 중인 프로세스 수. `/proc/stat`에서 수집합니다 |  |  |
| `doris_be_snmp_tcp_in_errs` |  | 개수 | TCP 패킷 수신 오류 횟수. `/proc/net/snmp`에서 수집합니다 | 재전송, 패킷 손실 등의 네트워크 오류를 확인합니다. 다른 SNMP 지표와 함께 사용하세요 | P0 |
| `doris_be_snmp_tcp_in_segs` |  | 개수 | 수신한 TCP 패킷 수. `/proc/net/snmp`에서 수집합니다 |  |  |
| `doris_be_snmp_tcp_out_segs` |  | 개수 | 전송한 TCP 패킷 수. `/proc/net/snmp`에서 수집합니다 |  |  |
| `doris_be_snmp_tcp_retrans_segs` |  | 개수 | TCP 패킷 재전송 횟수. `/proc/net/snmp`에서 수집합니다 |  |  |

## bvar 진단 지표 {#bvar-diagnostic-metrics}

다음 지표는 버전 4.1.5부터 지원하며 앞에서 설명한 brpc 포트를 사용합니다. Counter는 프로세스가 시작된 이후의 누적값을 나타내고, Gauge는 현재 값을 나타냅니다.

| 이름 또는 접두사 | 프로세스 | 유형 | 의미 |
| --- | --- | --- | --- |
| `sync_tablets_meta_num` | 컴퓨팅-스토리지 분리 모드의 BE | Counter | 백그라운드에서 태블릿 메타데이터 동기화를 시도한 누적 횟수입니다. 호출 전에 집계하므로 호출 성공 횟수를 나타내지는 않습니다 |
| `sync_tablets_rowsets_num` | 컴퓨팅-스토리지 분리 모드의 BE | Counter | 백그라운드에서 태블릿 행 집합 동기화를 시도한 누적 횟수입니다. 호출 전에 집계하므로 호출 성공 횟수를 나타내지는 않습니다 |
| `vertical_compaction_active_segment_contexts` | BE | Gauge | 수직 Compaction이 현재 보유한 활성 세그먼트 컨텍스트 수 |
| `hdfs_get_path_info` | BE | 지연 시간 통계, 마이크로초 | `hdfsGetPathInfo` 지연 시간 지표의 접두사로, HDFS 파일 메타데이터 접근 문제를 진단하는 데 사용됩니다 |
| `ms_repair_tablet_index` | Meta Service | Counter | 트랜잭션 커밋 중 누락된 `db_id`를 추가하여 복구한 기존 Tablet Index 레코드의 누적 수입니다. 커밋에 성공한 후에만 집계합니다 |
| `file_cache_ttl_mgr_ttl_info_map_size`(캐시 경로 접두사 포함) | BE | Gauge | 현재 메모리에서 추적하는 태블릿 TTL 정보 항목 수입니다. 캐시 블록 수와는 다릅니다 |

캐시 경로 접두사와 캐시 제거 지표는 [파일 캐시 모니터링](../../compute-storage-decoupled/file-cache/file-cache.md#cache-space-and-hit-rate-metrics)을 참조하세요. 수직 Compaction이 끝나면 BE INFO 로그의 `vertical_compaction_active_segment_contexts_peak` 필드에 해당 태스크의 최대 컨텍스트 수가 기록됩니다. 이 값은 로그 필드이며 별도의 프로세스 수준 Gauge로 제공되지 않습니다.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Monitoring metric integration and interpretation -->

### Q: 모니터링 엔드포인트가 404를 반환합니다. 어떻게 해야 하나요? {#q-the-monitoring-endpoint-returns-404-what-should-i-do}

FE의 `http_port` 또는 BE의 `webserver_port`에 접속하고 있는지 확인하고, `fe.conf` / `be.conf`에서 실제 포트 값을 확인하세요.

### Q: Counter 지표가 증가하기만 하고 감소하지 않습니다. 정상인가요? {#q-counter-metrics-only-increase-and-never-decrease-is-this-normal}

정상입니다. Counter는 누적값을 나타냅니다. 순간 변화율을 구하려면 일정한 간격으로 샘플을 수집하고 기울기를 계산해야 합니다(예: PromQL의 `rate()` 사용).

### Q: 여러 FE 간의 `doris_fe_max_journal_id` 차이가 너무 큽니다. 어떻게 해야 하나요? {#q-the-gap-of-doris_fe_max_journal_id-between-multiple-fes-is-too-large-what-should-i-do}

메타데이터 동기화가 지연되고 있다는 의미입니다. Follower / Observer FE와 Master FE 간의 네트워크 연결 상태를 확인하고, Master FE를 기준으로 Follower / Observer FE의 로그 재생 속도를 확인하세요.

### Q: Compaction Score가 계속 너무 높습니다. 어떻게 문제를 진단하나요? {#q-compaction-score-remains-too-high-how-do-i-troubleshoot}

`doris_be_tablet_base_max_compaction_score`와 `doris_be_tablet_cumulative_max_compaction_score`를 중점적으로 확인하고, 디스크 IO 및 Compaction 태스크 수와 함께 분석하여 병목 지점을 파악하세요.

### Q: 쿼리 또는 데이터 적재 작업이 적체됩니다. 어떻게 문제를 진단하나요? {#q-queries-or-loads-are-accumulating-how-do-i-troubleshoot}

`fragment_thread_pool_queue_size`, `doris_be_scanner_thread_pool_queue_size`, `doris_be_send_batch_thread_pool_queue_size` 등의 스레드 풀 대기열 지표를 확인하세요.
