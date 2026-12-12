---
{
    "title": "동시성 제어 및 큐잉: 높은 동시성 환경에서 OOM과 시스템 멈춤 방지",
    "sidebar_label": "동시성 제어 및 큐잉",
    "language": "ko",
    "description": "Doris 워크로드 그룹의 동시 실행 한도와 큐잉 정책을 설정해 높은 동시성 환경에서 OOM이나 시스템 멈춤을 방지합니다.",
    "keywords": ["동시성 제어", "큐잉", "워크로드 그룹", "max_concurrency", "max_queue_size", "queue_timeout", "높은 동시성", "OOM", "리소스 관리", "쿼리 실행 제한"]
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: High-concurrency query throttling / OOM prevention / System resource management -->

동시성 제어 및 큐잉은 Doris 워크로드 관리의 핵심 기능입니다. 동시에 실행 중인 쿼리 수가 시스템 한도에 도달하면 Doris는 새 쿼리를 대기 큐에 넣어 나중에 실행할 수 있게 합니다. 이렇게 하면 과부하로 인한 OOM이나 시스템 멈춤을 방지할 수 있습니다.

이 기능은 **워크로드 그룹** 단위로 동작합니다. 각 워크로드 그룹에서 최대 동시 실행 수, 큐 길이, 큐 대기 시간 제한을 독립적으로 설정할 수 있습니다.

## 동시성 제어 및 큐잉 설정 {#configure-concurrency-control-and-queuing}

<!-- Knowledge type: Procedure -->

**목적**

워크로드 그룹을 생성하거나 수정해 동시에 실행할 수 있는 쿼리 수를 제한하고 큐잉을 활성화합니다.

**명령**

```sql
CREATE WORKLOAD GROUP IF NOT EXISTS queue_group
PROPERTIES (
    "max_concurrency" = "10",
    "max_queue_size" = "20",
    "queue_timeout" = "3000"
);
```

이 CREATE 예제는 비클라우드 모드에 적용됩니다. 클라우드 모드에서는 그룹 이름 뒤에 `FOR <compute_group>`를 추가합니다. 자세한 내용은 [Workload Group을 Compute Group에 바인딩](./workload-group-bind-compute-group) 문서를 참고하세요.

**매개변수 설명**

| 매개변수 | 유형 | 기본값 | 범위 | 설명 |
|---|---|---|---|---|
| `max_concurrency` | 정수 | 2147483647 | [0, 2147483647] | 동시에 실행할 수 있는 최대 쿼리 수입니다. 기본값은 정수의 최댓값이며, 이 경우 동시 실행 수에 제한이 없습니다. 실행 중인 쿼리 수가 한도에 도달하면 새 쿼리에 큐잉 정책을 적용합니다. |
| `max_queue_size` | 정수 | 0 | [0, 2147483647] | 대기 큐의 최대 길이입니다. 큐가 가득 차면 새 쿼리를 즉시 거부합니다. 기본값은 0이며, 이 경우 새 쿼리를 큐에 넣지 않습니다. |
| `queue_timeout` | 정수 | 0 | [0, 2147483647] | 쿼리가 큐에서 대기할 수 있는 최대 시간(밀리초)입니다. 기본값 0을 사용하면 쿼리 시간 제한을 적용합니다. 양수로 설정하면 설정값과 쿼리 시간 제한 중 더 짧은 값을 적용합니다. 기본값에서도 대기 큐를 사용할 수 있으며, 사용 여부는 `max_queue_size`로 결정합니다. |

**예제 설명**

FE가 하나인 환경에서는 위 설정이 다음과 같이 동작합니다.

- 각 쿼리가 기본값인 슬롯 1개를 사용하면 이 워크로드 그룹은 해당 FE에서 최대 10개의 쿼리를 동시에 실행합니다.
- 동시 실행 수가 한도에 도달하면 새 쿼리는 대기 큐에 들어갑니다. 큐의 최대 길이는 20입니다.
- 큐에 들어간 쿼리는 최대 3초(3000밀리초) 동안 대기합니다. 이 시간이 지나면 쿼리는 실패를 반환합니다.

:::tip 여러 FE가 있는 환경에서의 참고 사항
큐잉 매개변수는 클러스터의 전체 FE 수와 관계없이 **개별 FE 단위**로 적용됩니다.

- `max_concurrency = 1`이고 클러스터에 FE가 1개 있으면 SQL 문을 최대 1개까지 동시에 실행할 수 있습니다.
- `max_concurrency = 1`이고 클러스터에 FE가 3개 있으면 SQL 문을 최대 3개까지 동시에 실행할 수 있습니다(FE당 1개).

FE가 여러 개인 클러스터에서는 원하는 클러스터 전체 동시 실행 수를 FE 수로 나눈 값을 `max_concurrency`로 설정하세요.
:::

## 현재 큐잉 상태 확인 {#view-the-current-queuing-status}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Monitor queuing / Diagnose concurrency issues -->

**목적**

각 워크로드 그룹에서 현재 실행 중인 쿼리 수와 큐에서 대기 중인 쿼리 수를 확인합니다.

**명령**

```sql
SHOW WORKLOAD GROUPS;
```

**출력 예시**

```text
mysql [(none)]> SHOW WORKLOAD GROUPS\G;
*************************** 1. row ***************************
                          Id: 1
                        Name: normal
             min_cpu_percent: 0%
             max_cpu_percent: 100%
          min_memory_percent: 0%
          max_memory_percent: 100%
             max_concurrency: 2147483647
              max_queue_size: 0
               queue_timeout: 0
             scan_thread_num: 16
  max_remote_scan_thread_num: -1
  min_remote_scan_thread_num: -1
        memory_low_watermark: 75%
       memory_high_watermark: 85%
               compute_group: default
       read_bytes_per_second: -1
remote_read_bytes_per_second: -1
          slot_memory_policy: none
           running_query_num: 0
           waiting_query_num: 0
```

주요 필드

- `running_query_num`은 현재 실행 중인 쿼리 수입니다.
- `waiting_query_num`은 현재 큐에서 대기 중인 쿼리 수입니다.

## 큐잉 제한 우회(관리자 작업) {#bypass-the-queuing-limit-administrator-operation}

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: Operations / Emergency administration -->

**목적**

운영 작업 중 관리자 계정으로 큐잉을 건너뛰고 관리용 SQL을 바로 실행해야 할 때 사용합니다.

**명령**

```sql
SET bypass_workload_group = true;
```

**설명**

이 변수는 세션 수준 설정이며 현재 세션에만 적용됩니다. 운영 작업 중에만 일시적으로 활성화하고, 작업을 마치면 비활성화하거나 연결을 다시 맺으세요.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Troubleshooting -->

### 새 쿼리가 큐에 들어가지 않고 즉시 실패하는 이유는 무엇인가요? {#q-a-new-query-fails-immediately-and-does-not-enter-the-queue}
동시 실행 한도나 리소스 조건 때문에 쿼리를 바로 실행할 수 없을 때 `max_queue_size = 0`이거나 대기 큐가 가득 차 있으면 새 쿼리를 즉시 거부합니다. 큐잉을 허용하려면 `max_queue_size > 0`으로 설정하세요. `queue_timeout`이 0이면 쿼리 시간 제한이 적용됩니다. 큐 대기 시간을 더 짧게 제한하려면 양수로 설정하세요.

### 큐가 가득 찬 뒤 쿼리가 거부되면 어떻게 하나요? {#q-queries-are-rejected-after-the-queue-is-full}
`max_queue_size`가 너무 작게 설정되어 있습니다. `max_queue_size`를 늘리거나 `max_concurrency`를 높이세요.

### 여러 FE가 있는 클러스터에서 동시 실행 한도가 예상과 다른 이유는 무엇인가요? {#q-the-concurrency-limit-in-a-multi-fe-cluster-does-not-match-expectations}
큐잉 매개변수는 개별 FE 단위로 적용됩니다. 클러스터 전체의 목표 동시 실행 수를 FE 수로 나눈 값을 `max_concurrency`로 설정하세요.

### 관리자 작업도 큐에서 대기하면 어떻게 하나요? {#q-administrator-operations-are-also-blocked-by-the-queue}
큐잉 우회 변수가 비활성화되어 있습니다. `SET bypass_workload_group = true`를 실행하세요.
