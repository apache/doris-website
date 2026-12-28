---
{
    "title": "파일 캐시 구성 및 사용 가이드(컴퓨팅-스토리지 분리)",
    "sidebar_label": "파일 캐시 구성",
    "language": "ko",
    "description": "컴퓨팅-스토리지 분리 모드에서 Doris의 쿼리 성능을 개선하고 객체 스토리지 비용을 절감하기 위한 파일 캐시 구성, 인덱스 전용 캐시 쓰기, 쿼리별 캐시 제어, 캐시 워밍업 및 퇴출, 적중률 모니터링, TTL 정책을 설명합니다.",
    "keywords": ["Doris 파일 캐시", "컴퓨팅-스토리지 분리 캐시", "파일 캐시", "인덱스 전용 캐시 쓰기", "캐시 워밍업", "피어 캐시 읽기", "캐시 할당량", "file_cache_query_limit_bytes", "TTL 캐시", "LRU", "캐시 적중률", "객체 스토리지 가속"]
}
---

<!-- Knowledge type: Architecture and design decisions -->
<!-- Applicable scenarios: Compute-storage decoupled deployment / Query performance optimization / Object storage cost optimization -->

컴퓨팅-스토리지 분리 모드에서는 데이터를 원격 객체 스토리지(예: S3 또는 HDFS)에 저장합니다. Doris는 BE 노드의 로컬 디스크를 파일 캐시 계층으로 사용하고 다중 큐 LRU(Least Recently Used) 전략으로 캐시 공간을 효율적으로 관리합니다. 특히 인덱스와 메타데이터의 접근 경로를 최적화하여 핫 데이터의 캐시 적중률을 극대화합니다.

여러 컴퓨팅 그룹을 사용하는 환경을 위해 Doris는 **캐시 워밍업** 기능을 제공합니다. 새 컴퓨팅 그룹이 시작될 때 지정된 테이블이나 파티션의 데이터를 미리 가져와 로컬 캐시를 빠르게 구축하고 첫 번째 쿼리의 성능을 개선합니다. [피어 캐시 읽기](./file-cache-peer-read)를 활성화하면 로컬 캐시에 없는 블록을 다른 BE(다른 컴퓨팅 그룹의 BE 포함)의 캐시에서 먼저 읽고, 해당 블록이 없을 때 원격 스토리지에서 읽습니다.

## 파일 캐시의 역할 {#the-role-of-file-cache}

<!-- Knowledge type: Architecture and design decisions -->

컴퓨팅-스토리지 분리 모드에서 원격 스토리지에 접근할 때는 일반적으로 다음 두 가지 유형의 문제가 발생합니다.

| 문제 | 설명 |
|---|---|
| 높은 접근 지연 시간 | 객체 스토리지의 지연 시간은 로컬 디스크보다 훨씬 길며, 특히 동시성이 높을 때 차이가 두드러집니다. |
| QPS 및 대역폭 제한 | 객체 스토리지에는 일반적으로 QPS 상한과 대역폭 제한이 있어 쿼리 동시성이 높을 때 병목 현상이 발생합니다. |
| 사용량 기반 과금 비용 | 객체 스토리지는 요청 횟수와 데이터 전송량에 따라 요금이 부과되므로 자주 접근하면 운영 비용이 증가합니다. |

Doris는 핫 데이터를 로컬 디스크에 캐시하여 쿼리 지연 시간을 크게 단축하는 동시에 객체 스토리지에 대한 직접 요청을 줄여 비용을 절감할 수 있습니다.

### 캐시되는 파일 유형 {#cached-file-types}

Doris 파일 캐시는 주로 다음 두 가지 유형의 파일을 캐시합니다.

- **세그먼트 데이터 파일**: Doris 내부 테이블 데이터의 기본 저장 단위입니다. 이 파일을 캐시하면 데이터 읽기 속도가 빨라지고 쿼리 성능이 향상됩니다.
- **역색인 파일**: 쿼리의 필터링 작업을 가속하는 데 사용됩니다. 이 파일을 캐시하면 조건을 충족하는 데이터를 더 빠르게 찾을 수 있으며 복잡한 쿼리도 처리할 수 있습니다.

## 캐시 구성 {#cache-configuration}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Pre-deployment configuration for compute-storage decoupled mode / BE parameter tuning -->

Doris는 BE 구성 파일의 다음 매개변수를 통해 파일 캐시 동작을 제어합니다.

### 파일 캐시 활성화 {#enabling-file-cache}

| 매개변수 | 기본값 | 설명 |
|---|---|---|
| `enable_file_cache` | `true` | 파일 캐시 기능의 활성화 여부를 지정합니다. 버전 4.1.5부터 기본적으로 활성화됩니다(이전 기본값은 `false`). 컴퓨팅-스토리지 분리 모드에서는 BE가 항상 이 기능을 강제로 활성화합니다. |

:::caution

`file_cache_path`의 기본값은 BE 배포 경로 아래의 storage 디렉터리입니다. `total_size`를 설정하지 않으면 디스크 사용률이 85%–88%에 도달할 때까지 캐시가 커질 수 있으므로 `total_size`를 설정하여 크기를 제한하세요.

:::

같은 이름의 세션 변수도 활성화해야 합니다. 설정 가능한 값과 업그레이드 시 적용되는 기본값은 [세션 변수](../../sql-manual/basic-element/session-variables.md#enable_file_cache) 참조 문서를 확인하세요.

### 비동기 캐시 쓰기 및 재시작 후 퇴출 순서 {#asynchronous-cache-writes-and-eviction-order-after-a-restart}

4.1.4부터 BE에서 `enable_async_file_cache_write=true`를 설정하면 일반적인 원격 읽기 작업에서 백그라운드 스레드가 파일 캐시에 데이터를 쓸 수 있습니다. 이 옵션은 기본적으로 비활성화되어 있습니다. 명시적인 워밍업 및 다운로드 작업은 여전히 동기 방식으로 완료됩니다. 쿼리가 로컬 디스크 쓰기를 기다리는 시간이 길다면 이 옵션을 활성화하는 것이 좋습니다. 동시성을 높이기 전에 디스크 부하와 [BE의 쓰기 대기 바이트 제한](../../admin-manual/config/be-config.md#async_file_cache_write_max_pending_bytes)을 확인하세요.

4.2.0에서 `file_cache_background_lru_dump_tail_record_num`의 기본값이 `5000000`에서 `0`으로 변경되었습니다. 이제 기본 설정에서는 BE가 재시작 후 퇴출 순서를 복원하기 위해 LRU 큐의 끝부분을 백그라운드에서 저장하지 않습니다. 파일 캐시는 계속 활성화된 상태로 유지됩니다. 이전 동작을 복원하려면 양수로 설정하세요.

### 인덱스 전용 캐시 쓰기 구성 {#configuring-index-only-cache-writes}

로컬 캐시 공간이 제한적이고 쿼리 성능이 인덱스와 세그먼트 메타데이터에 크게 의존하는 경우 인덱스 전용 쓰기 정책을 활성화할 수 있습니다. 이 정책은 데이터 적재, 스키마 변경, 컴팩션 등의 쓰기 경로에서 파일 캐시에 **선제적으로 쓰는** 내용을 제한합니다. 쿼리 실행 중 캐시 미스가 발생한 후 캐시를 채우는 동작이나 캐시 워밍업에는 영향을 주지 않습니다.

Doris는 전역 정책 한 가지와 컴팩션 전용 정책 두 가지를 제공합니다.

| 매개변수 | 유형 | 기본값 | 적용 범위 | 설명 |
|---|---|---|---|---|
| `enable_file_cache_write_index_file_only` | Boolean | `false` | 데이터 적재, 스키마 변경, 누적 컴팩션(Cumulative Compaction), 기본 컴팩션(Base Compaction)을 포함한 컴퓨팅-스토리지 분리 모드의 모든 Rowset 쓰기 | **Doris 4.0.8부터 4.0 계열에서 지원하며, Doris 4.1.4부터 4.1 계열에서 지원합니다.** `true`로 설정하면 세그먼트 데이터를 선제적으로 캐시하지 않습니다. 세그먼트가 닫히면 해당 푸터와 내부 인덱스 범위를 동기 방식으로 미리 읽어 캐시에 저장하며, 별도 역색인 파일은 계속 파일 캐시에 씁니다. 이 매개변수는 두 컴팩션 전용 매개변수보다 우선합니다. |
| `enable_file_cache_write_base_compaction_index_only` | Boolean | `false` | 기본 컴팩션 | 기존 기본 컴팩션 정책에 따라 출력을 파일 캐시에 쓰기로 이미 결정한 경우에만 세그먼트 파일을 선제적으로 캐시하지 않고 별도 역색인 파일은 계속 캐시합니다. 이 매개변수를 설정해도 원래 캐시를 우회하는 기본 컴팩션 출력이 캐시되지는 않습니다. |
| `enable_file_cache_write_cumu_compaction_index_only` | Boolean | `false` | 누적 컴팩션 | 누적 컴팩션 출력을 파일 캐시에 쓸 때 세그먼트 파일을 선제적으로 캐시하지 않고 별도 역색인 파일은 계속 캐시합니다. |

쓰기 경로는 다음 우선순위에 따라 캐시 동작을 결정합니다.

1. `enable_file_cache=false`의 우선순위가 가장 높으며, 세그먼트 푸터 및 내부 인덱스 미리 읽기와 별도 역색인 쓰기를 포함한 모든 파일 캐시 쓰기를 비활성화합니다.
2. `enable_file_cache=true`이고 `enable_file_cache_write_index_file_only=true`이면 전역 인덱스 전용 정책이 활성화됩니다. 이때 두 컴팩션 전용 매개변수는 최종 동작에 더 이상 영향을 주지 않습니다. 적응형 쓰기, 컴팩션 결과 보존 정책, 캐시 적중률 임계값, 요청별 `write_file_cache` 설정에 관계없이 세그먼트 데이터는 선제적으로 캐시되지 않습니다. 인덱스 관련 내용은 위에서 설명한 전역 정책에 따라 계속 기록됩니다.
3. 전역 인덱스 전용 정책이 비활성화된 경우 기본 컴팩션 및 누적 컴팩션 전용 매개변수는 해당 유형의 출력 중 **이미 캐시 대상으로 선택된** 출력만 추가로 제한합니다. 다른 쓰기 작업이나 쿼리 읽기 경로에는 영향을 주지 않습니다.
4. 세 가지 인덱스 전용 매개변수가 모두 `false`이면 기존의 선제적 캐시 쓰기, 적응형 쓰기 및 컴팩션 결과 보존 동작이 그대로 유지됩니다.

:::caution

두 컴팩션 전용 매개변수는 별도 역색인 파일과 세그먼트 파일만 구분합니다. 전역 인덱스 전용 정책에서 사용하는 세그먼트 푸터 및 내부 인덱스 범위 미리 읽기는 실행하지 않습니다. 별도 역색인과 세그먼트 내부 인덱스 및 메타데이터를 모두 선제적으로 보존하려면 `enable_file_cache_write_index_file_only`를 사용하세요.

:::

#### 전역 인덱스 전용 정책 활성화 {#enabling-the-global-index-only-policy}

모든 BE 노드의 `be.conf`에 다음 설정을 적용하세요.

```properties
enable_file_cache=true
enable_file_cache_write_index_file_only=true
enable_file_cache_write_base_compaction_index_only=false
enable_file_cache_write_cumu_compaction_index_only=false
```

예상 동작은 다음과 같습니다.

| 시나리오 | 파일 캐시에 선제적으로 쓰는 내용 |
|---|---|
| 데이터 적재, 스키마 변경, 누적 컴팩션 및 기본 컴팩션 | 세그먼트 데이터를 선제적으로 쓰지 않습니다. 세그먼트 푸터 및 내부 인덱스 범위를 동기 방식으로 미리 읽어 캐시에 저장하고 별도 역색인 파일을 씁니다. |
| 쿼리의 데이터 페이지 읽기 | 동작이 변경되지 않습니다. 캐시 미스가 발생하면 기존 읽기 경로 규칙에 따라 세그먼트 데이터를 계속 캐시에 채울 수 있습니다. |
| 캐시 워밍업 | 동작이 변경되지 않습니다. |
| 패킹된 파일(Packed File) | 패킹된 소형 세그먼트 파일은 파일 전체를 캐시하지 않습니다. 패킹된 소형 별도 인덱스 파일은 파일 전체를 계속 캐시할 수 있습니다. |

전역 인덱스 전용 정책에서는 세그먼트 푸터 및 내부 인덱스 범위를 동기 방식으로 읽어 캐시에 쓰며, 이 동작은 `enable_flush_file_cache_async`의 영향을 받지 않습니다. 별도 역색인 파일에는 기존의 직접 쓰기 및 비동기 플러시 동작이 계속 적용됩니다.

#### 컴팩션 출력만 제한하기 {#restricting-only-compaction-output}

데이터 적재 및 스키마 변경 시 선제적 캐시 쓰기 동작을 유지하면서 컴팩션 출력으로 인한 캐시 부담을 줄이려면 다음과 같이 설정하세요.

```properties
enable_file_cache=true
enable_file_cache_write_index_file_only=false
enable_file_cache_write_base_compaction_index_only=true
enable_file_cache_write_cumu_compaction_index_only=true
```

누적 컴팩션은 기본적으로 출력을 캐시에 쓰므로 해당 매개변수를 활성화하면 세그먼트 파일을 건너뛰고 별도 역색인 파일만 보존합니다. 기본 컴팩션은 여전히 `enable_file_cache_keep_base_compaction_output`과 입력 Rowset의 캐시 적중률을 기준으로 출력의 캐시 여부를 먼저 결정합니다. 기본 컴팩션 전용 인덱스 쓰기 매개변수는 이 결정이 내려진 후에만 쓰기 내용을 제한합니다.

#### 권장 사항 {#recommendations}

- 세 매개변수는 모두 BE 매개변수입니다. 노드마다 서로 다른 캐시 쓰기 정책이 적용되지 않도록 같은 컴퓨팅 그룹의 모든 BE 노드에서 설정을 일치시키세요.
- 인덱스 전용 정책을 사용해도 파일 캐시에 세그먼트 데이터가 포함될 수 있습니다. 쿼리에서 캐시 미스가 발생한 데이터 페이지를 읽을 때 세그먼트 데이터를 계속 캐시에 채울 수 있습니다.
- 이 정책은 데이터 적재와 컴팩션으로 인한 캐시 오염을 줄일 수 있지만, 쓰기 직후 대량의 데이터를 스캔하면 원격 스토리지 읽기가 증가할 수 있습니다. 운영 환경의 쿼리 워크로드로 벤치마크를 수행하고 Index 큐의 퇴출량과 SQL 프로파일의 인덱스 읽기 지표를 모니터링하세요.

### 캐시 경로 및 크기 구성 {#configuring-cache-paths-and-size}

```plaintext
file_cache_path  Default: the storage directory under the BE deployment path
```

이 매개변수는 JSON 배열입니다. 각 요소는 캐시 경로와 해당 경로의 속성을 지정합니다. 지원되는 필드는 다음과 같습니다.

| 필드 | 설명 |
|---|---|
| `path` | 캐시 파일을 저장하는 경로 |
| `total_size` | 해당 경로의 총 캐시 크기(바이트 단위) |
| `ttl_percent` | TTL 큐에 할당되는 공간의 백분율 |
| `normal_percent` | Normal 큐에 할당되는 공간의 백분율 |
| `disposable_percent` | Disposable 큐에 할당되는 공간의 백분율 |
| `index_percent` | Index 큐에 할당되는 공간의 백분율 |
| `storage` | 캐시 스토리지 유형. `disk`(기본값) 또는 `memory` |

**구성 예시:**

- 단일 경로 구성:

    ```json
    [{"path":"/path/to/file_cache","total_size":21474836480}]
    ```

- 다중 경로 구성:

    ```json
    [{"path":"/path/to/file_cache","total_size":21474836480},{"path":"/path/to/file_cache2","total_size":21474836480}]
    ```

- 메모리 스토리지 구성:

    ```json
    [{"path": "xxx", "total_size":53687091200, "storage": "memory"}]
    ```

### 캐시 자동 삭제 {#automatic-cache-clearing}

| 매개변수 | 기본값 | 설명 |
|---|---|---|
| `clear_file_cache` | `false` | BE 재시작 시 캐시된 데이터를 자동으로 삭제할지 지정합니다. `true`로 설정하면 재시작할 때마다 캐시를 비웁니다. |

### 선제적 퇴출 {#proactive-eviction}

선제적 퇴출은 캐시 사용률이 임계값에 도달하면 미리 공간을 확보하여 쿼리 실행 중 수동적 퇴출이 발생해 성능이 불안정해지는 것을 방지합니다.

| 매개변수 | 기본값 | 설명 |
|---|---|---|
| `enable_evict_file_cache_in_advance` | `true` | 선제적 퇴출의 활성화 여부 |
| `file_cache_enter_need_evict_cache_in_advance_percent` | `88` | 선제적 퇴출을 시작하는 사용률 임계값(%). 캐시 공간 사용률 또는 inode 사용률이 이 백분율에 도달하면 선제적 퇴출을 시작합니다. |
| `file_cache_exit_need_evict_cache_in_advance_percent` | `85` | 선제적 퇴출을 중지하는 사용률 임계값(%). 캐시 공간 사용률이 이 백분율까지 떨어지면 퇴출을 중지합니다. |

## 캐시 할당량 {#cache-quota}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Multi-user shared cache / Preventing large-query cache thrashing -->

Doris는 서로 독립적인 두 가지 쿼리별 파일 캐시 제어 기능을 제공합니다. 쿼리가 이미 점유한 캐시 공간을 제어할지, 이후 캐시 채우기를 중지할지에 따라 매개변수를 선택하세요.

| 제어 방식 | 주요 매개변수 | 제한 도달 후 동작 | 사용 사례 |
|---|---|---|---|
| 캐시 점유율로 제한 | `file_cache_query_limit_percent` | 새 캐시 블록을 계속 쓸 수 있습니다. BE는 현재 쿼리에 기록된 블록 중 해제 가능한 블록을 먼저 퇴출하고 필요한 경우 다른 캐시 큐에서도 퇴출합니다. | 이후 캐시 채우기를 허용하면서 쿼리의 캐시 점유량 제한 |
| 바이트 임계값에 따라 원격 스캔의 캐시 쓰기 중지 | `file_cache_query_limit_bytes` | 다음 캐시 블록을 허용하면 누적 허용 바이트 수가 임계값을 초과하는 경우 해당 BE에서 쿼리가 캐시 미스 시 원격 전용 모드로 전환됩니다. 이후 캐시 미스가 발생하면 파일 캐시에 추가로 쓰지 않고 원격 스토리지에서 읽습니다. | 대규모 원격 스캔으로 인한 캐시 쓰기 및 빈번한 캐시 교체 제한 |
| TopN 지연 구체화 2단계에서 캐시 쓰기 중지 | `enable_topn_lazy_mat_phase2_no_write_file_cache` | TopN 지연 구체화의 2단계 조회에서 캐시 미스가 발생하면 원격 스토리지에서만 읽고 파일 캐시를 채우지 않습니다. | 재사용률이 낮은 TopN 조회 데이터로 인한 캐시 오염 방지 |

### 캐시 점유율로 제한 {#limit-by-cache-footprint-percentage}

> 이 기능은 버전 4.0.3부터 지원됩니다.

캐시 점유율 제한은 단일 쿼리가 각 파일 캐시 인스턴스에서 사용할 수 있는 최대 캐시 비율을 제어합니다. 여러 사용자나 복잡한 쿼리가 캐시 리소스를 공유할 때 대규모 쿼리 하나가 캐시를 과도하게 점유하여 다른 핫 데이터를 퇴출할 위험을 줄여 줍니다.

이 기능은 BE 구성, FE 구성, 세션 변수의 세 가지 수준에서 설정합니다.

**BE 구성**

| 매개변수 | 유형 | 기본값 | 설명 |
|---|---|---|---|
| `enable_file_cache_query_limit` | Boolean | `false` | BE에서 쿼리별 캐시 제한을 제어하는 기본 스위치입니다. 이 옵션을 활성화해야 BE가 FE에서 전달한 쿼리 제한 매개변수를 처리합니다. |

**FE 구성**

| 매개변수 | 유형 | 기본값 | 설명 |
|---|---|---|---|
| `file_cache_query_limit_max_percent` | Integer | `100` | 쿼리 할당량의 최대 제한값으로, 세션 변수의 상한을 검증하는 데 사용됩니다. |

**세션 변수**

| 변수 | 유형 | 기본값 | 설명 |
|---|---|---|---|
| `file_cache_query_limit_percent` | Integer | `-1` | 명시적으로 설정하는 경우 값은 `[1, file_cache_query_limit_max_percent]` 범위에 있어야 합니다. 단일 쿼리가 사용할 수 있는 최대 캐시 비율을 지정합니다. 계산된 할당량은 256 MB 이상이어야 하며, 이보다 작으면 BE가 로그에 경고를 기록합니다. |

이 제어 기능을 사용하기 전에 BE에서 `enable_file_cache`와 `enable_file_cache_query_limit`를 모두 활성화하고 쿼리 세션에서 `enable_file_cache`가 `true`인지 확인하세요.

**사용 예시**

```sql
-- Limit a single query to using at most 50% of the cache
SET file_cache_query_limit_percent = 50;

-- Execute the query
SELECT * FROM large_table;
```

이후 캐시 미스가 발생해도 파일 캐시에 계속 쓸 수 있습니다. 쿼리의 캐시 점유량이 할당량을 초과하면 BE는 쿼리별 LRU 기록과 다른 캐시 큐를 통해 공간을 확보합니다. 이 제어 기능은 쿼리를 추가 캐시 쓰기 금지 모드로 전환하지 않습니다.

### 바이트 임계값에 따라 원격 스캔의 캐시 쓰기 중지 {#stop-remote-scan-cache-writes-by-byte-threshold}

> 이 기능은 4.1 계열에서는 4.1.4부터 지원되며, 4.2.0에서도 지원됩니다. 4.0 계열에서는 사용할 수 없습니다.

`file_cache_query_limit_bytes`는 단일 SELECT 쿼리가 원격 스캔 중 캐시 미스로 읽은 데이터를 파일 캐시에 채울 때 **각 BE**에서 쓰기가 허용되는 누적 바이트 수를 제한합니다. 컴퓨팅-스토리지 분리 모드에서 BE의 `enable_file_cache=true`인 경우에만 적용됩니다. `enable_file_cache_query_limit` 또는 `file_cache_query_limit_max_percent`에 의존하지 않습니다.

동일한 쿼리의 병렬 스캐너는 한 BE에서 하나의 임계값을 공유합니다. 이 임계값은 쿼리 전체나 클러스터 전체의 합계에는 적용되지 않습니다. 예를 들어 임계값을 1 GiB로 설정한 쿼리가 10개의 BE에서 실행되면 각 BE가 독립적으로 약 1 GiB까지 허용할 수 있습니다. 모든 BE의 합계가 1 GiB로 제한되는 것은 아닙니다.

**매개변수**

| 매개변수 | 설정 위치 | 유형 | 기본값 | 필수 여부 | 설명 |
|---|---|---|---|---|---|
| `file_cache_query_limit_bytes` | 세션 변수 | BigInt | `-1` | 예 | 각 BE에서 쿼리 하나에 적용되는 원격 스캔 캐시 채우기 임계값으로, 단위는 바이트입니다. `0`보다 작으면 제한을 비활성화하고, `0`이면 쿼리 시작 시점부터 캐시 채우기를 비활성화합니다. 양수이면 캐시 블록 단위로 허용된 바이트 수를 누적합니다. |
| `enable_file_cache_query_limit_segment_meta` | BE 구성 | Boolean | `false` | 아니요 | 세그먼트 푸터 및 세그먼트 메타데이터의 캐시 쓰기를 동일한 바이트 임계값에 포함할지 지정합니다. 이 매개변수는 동적으로 구성할 수 있습니다. 이 제어 기능이 활성화되어 있으면 데이터 페이지 및 역색인 쓰기에는 항상 바이트 임계값이 적용됩니다. |

`file_cache_query_limit_bytes`의 값에 따른 동작은 다음과 같습니다.

| 값 | 동작 |
|---|---|
| `< 0` | 이 제어 기능을 비활성화하고 기존의 캐시 미스 시 캐시 채우기 동작을 유지합니다. |
| `= 0` | 쿼리 시작 시점부터 모든 BE에서 캐시 미스 시 원격 전용 모드를 적용합니다. 요청 범위 전체가 로컬 캐시에 있으면 계속 로컬에서 읽을 수 있습니다. 범위 전체가 캐시되어 있지 않으면 캐시를 채우지 않고 원격 스토리지에서 직접 읽습니다. |
| `> 0` | 누적 허용 바이트 수가 임계값을 초과하지 않는 동안 캐시 블록을 허용합니다. 다음 블록을 허용하면 임계값을 초과하는 경우 해당 블록을 거부하며, 이후 해당 BE에서 이 쿼리의 캐시 미스가 발생해도 캐시를 채우지 않습니다. |

캐시 블록 단위로 쓰기 허용 여부를 판단하므로 실제 쓰기 양이 임계값과 정확히 일치한다고 보장할 수 없습니다. 남은 허용량이 다음 캐시 블록보다 작으면 해당 블록 전체를 건너뛰며, 이후 더 작은 블록이 들어와도 남은 허용량을 사용하지 않습니다. 쿼리가 특정 BE에서 캐시 미스 시 원격 전용 모드로 전환되면 해당 BE에서는 캐시 채우기를 재개하지 않습니다.

**원격 스캔의 캐시 채우기 제한**

다음 예시에서는 `large_table`이 컴퓨팅-스토리지 분리 클러스터에 있고 모든 BE에서 파일 캐시가 활성화되어 있다고 가정합니다. 각 BE에서 원격 스캔 캐시 블록을 최대 1 GiB까지 허용합니다.

```sql
SET enable_profile = true;
SET profile_level = 2;
SET file_cache_query_limit_bytes = 1073741824;

SELECT COUNT(*) FROM large_table;
```

쿼리 결과는 변경되지 않습니다. 특정 BE에서 다음 캐시 블록을 허용하면 누적 허용 바이트 수가 1 GiB를 초과하는 경우, 이후 같은 BE에서 해당 쿼리의 캐시 미스가 발생하면 로컬 캐시에 추가로 쓰지 않고 원격 데이터를 읽습니다.

일회성 스캔이 처음부터 파일 캐시를 채우지 않도록 하려면 임계값을 `0`으로 설정하고 쿼리가 끝난 후 기본값으로 복원하세요.

```sql
SET file_cache_query_limit_bytes = 0;
SELECT COUNT(*) FROM large_table;

SET file_cache_query_limit_bytes = -1;
```

**세그먼트 메타데이터의 집계 여부**

기본적으로 데이터 페이지 및 역색인 캐시 쓰기는 임계값 계산에 포함되지만 세그먼트 푸터 및 세그먼트 메타데이터 쓰기는 제외됩니다. 따라서 쿼리가 캐시 미스 시 원격 전용 모드로 전환된 후에도 세그먼트 푸터와 메타데이터가 계속 기록될 수 있으며, 프로파일에 표시되는 총 쓰기 양이 `file_cache_query_limit_bytes`를 초과할 수 있습니다.

세그먼트 푸터와 메타데이터의 캐시 채우기도 중지하려면 같은 컴퓨팅 그룹의 모든 BE에 다음 설정을 적용하세요.

```properties
enable_file_cache_query_limit_segment_meta=true
```

이 매개변수는 BE 동적 구성 API를 통해 즉시 변경할 수 있습니다. 재시작 후에도 설정을 유지하려면 `be.conf`에 추가하거나 영구 동적 구성을 사용하세요. 자세한 내용은 [BE 구성](../../admin-manual/config/be-config.md)을 참조하세요.

**쿼리 프로파일로 확인**

쿼리 프로파일을 활성화한 후 Scanner 아래의 `FileCache` 지표 그룹을 확인하세요.

| 지표 | 설명 |
|---|---|
| `RemoteOnlyOnMissTriggered` | 값이 `1`이면 Scanner가 쿼리의 캐시 미스 시 원격 전용 모드 전환을 감지했음을 의미합니다. |
| `RemoteOnlyOnMissThresholdBytes` | 쿼리에 설정된 바이트 임계값 |
| `BytesWriteIntoCache` | 파일 캐시에 실제로 기록된 총 바이트 수 |
| `InvertedIndexBytesWriteIntoCache` | 파일 캐시에 실제로 기록된 역색인 바이트 수 |
| `SegmentFooterIndexBytesWriteIntoCache` | 파일 캐시에 실제로 기록된 세그먼트 푸터 및 메타데이터 바이트 수 |
| `NumSkipCacheIOTotal` | 캐시를 건너뛴 I/O 작업 횟수입니다. 다른 캐시 정책에 따라 캐시를 건너뛴 I/O도 포함될 수 있으므로 `RemoteOnlyOnMissTriggered`와 함께 평가하세요. |

누적 허용 바이트 수가 임계값과 정확히 일치하고 쿼리가 끝날 때까지 임계값을 초과하는 후속 캐시 블록의 쓰기 시도가 없으면 `RemoteOnlyOnMissTriggered`가 `0`으로 유지될 수 있습니다. 후속 블록을 허용할 경우 임계값을 초과할 때만 상태가 변경됩니다.

**권장 사항 및 주의 사항**

- 일회성 전체 스캔, 재사용률이 낮은 ETL 또는 임시 쿼리에는 작은 양수의 임계값을 사용하거나 `0`으로 설정하여 처음부터 캐시 채우기를 비활성화하세요. 이렇게 하면 콜드 데이터가 핫 데이터를 대체하는 것을 방지할 수 있습니다.
- 이 매개변수는 쿼리 읽기 중 캐시 미스가 발생한 후 파일 캐시를 채우는 양을 제한합니다. 원격 읽기 바이트 수를 제한하거나 쿼리를 종료하지 않으며, 데이터 적재, 컴팩션, 스키마 변경 또는 명시적인 캐시 워밍업으로 발생하는 캐시 쓰기에도 영향을 주지 않습니다.
- 캐시 미스 시 원격 전용 모드에서도 요청 범위 전체가 로컬 캐시에 있으면 계속 로컬에서 읽을 수 있습니다. 범위 전체가 캐시되어 있지 않으면 원격 스토리지에 직접 접근하므로 객체 스토리지 I/O와 쿼리 지연 시간이 증가할 수 있습니다.
- 쿼리가 점유하는 캐시 공간을 제한하면서 이후 캐시 미스가 발생해도 캐시를 채울 수 있도록 하려면 `file_cache_query_limit_percent`를 사용하세요. 지정된 양만큼 쓰기를 허용한 후 추가 캐시 채우기를 중지하려면 `file_cache_query_limit_bytes`를 사용하세요.
- 세그먼트 푸터와 메타데이터를 기본적으로 집계에서 제외하면 재사용률이 높은 메타데이터의 캐시 효과를 유지할 수 있습니다. 임계값에 도달한 후 이러한 쓰기도 중지해야 하는 경우에만 `enable_file_cache_query_limit_segment_meta`를 활성화하고 쿼리 프로파일로 결과를 확인하세요.

### TopN 지연 구체화 2단계에서 캐시 쓰기 중지 {#stop-cache-writes-in-topn-lazy-materialization-phase-2}

> 이 기능은 버전 4.0.8부터 지원됩니다.

`ORDER BY ... LIMIT`가 포함된 쿼리는 TopN 지연 구체화를 사용합니다. 1단계에서는 정렬 열만 읽어 후보 행을 선택하고, 2단계에서는 행 ID로 나머지 열을 조회합니다. 2단계에서 읽는 데이터는 산발적으로 분포하며 재사용되는 경우가 드물어, 컴퓨팅-스토리지 분리 모드에서 이 데이터로 파일 캐시를 채우면 핫 데이터가 쉽게 밀려납니다.

| 변수 | 유형 | 기본값 | 설명 |
|---|---|---|---|
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | Boolean | `false` | 활성화하면 TopN 지연 구체화의 2단계 읽기에서 파일 캐시 미스가 발생할 때 원격 스토리지에서 직접 읽고 해당 범위를 파일 캐시에 채우지 않습니다. |

**사용 예시**

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

SELECT * FROM large_table ORDER BY create_time DESC LIMIT 100;
```

**참고 사항**

- 이 변수는 컴퓨팅-스토리지 분리 모드에서만 적용됩니다. 컴퓨팅-스토리지 통합 모드에서는 설정해도 효과가 없습니다.
- TopN 지연 구체화의 2단계 조회에만 영향을 줍니다. 1단계 정렬 열 읽기, 다른 쿼리의 캐시 채우기, 데이터 적재, 컴팩션 및 캐시 워밍업으로 인한 캐시 쓰기에는 영향을 주지 않습니다.
- 2단계에서 파일 캐시에 있는 범위는 계속 로컬에서 읽습니다. 캐시 미스가 발생한 범위는 원격 스토리지에 직접 접근하므로 객체 스토리지 I/O가 증가할 수 있습니다.
- TopN 쿼리가 동일한 핫 데이터 행에 반복적으로 접근하는 경우 캐시 채우기를 비활성화하면 원격 읽기가 증가할 수 있습니다. 실제 쿼리 패턴을 기준으로 평가하세요.

## 캐시 워밍업 {#cache-warmup}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: New compute group going online / Fast loading of hot data -->

Doris는 원격 스토리지에서 로컬 캐시로 데이터를 미리 가져올 수 있는 캐시 워밍업 기능을 제공합니다. 다음 세 가지 워밍업 모드를 지원합니다.

| 모드 | 설명 |
|---|---|
| 컴퓨팅 그룹 간 워밍업 | 컴퓨팅 그룹 A의 핫 데이터를 기준으로 컴퓨팅 그룹 B의 캐시를 워밍업합니다. Doris는 각 컴퓨팅 그룹에서 자주 접근하는 테이블 및 파티션 정보를 주기적으로 수집하고 이 정보를 바탕으로 선택적으로 워밍업합니다. |
| 테이블 데이터 워밍업 | 지정된 테이블의 전체 데이터를 대상 컴퓨팅 그룹으로 가져옵니다. |
| 파티션 데이터 워밍업 | 지정된 테이블의 특정 파티션 데이터를 대상 컴퓨팅 그룹으로 가져옵니다. |

자세한 사용법은 [WARM-UP SQL 문서](../../sql-manual/sql-statements/cluster-management/storage-management/WARM-UP.md)를 참조하세요.

캐시 워밍업은 원격 스토리지에서 데이터를 미리 가져옵니다. [피어 캐시 읽기](./file-cache-peer-read)는 쿼리 실행 시 워밍업을 보완합니다. 로컬 캐시 미스가 발생하면 다른 BE에서 블록을 먼저 읽고, 어느 BE에도 해당 블록이 없을 때만 원격 스토리지에서 읽어 워밍업으로 처리하지 못한 콜드 데이터 읽기에 대응합니다.

## 캐시 삭제 {#cache-clearing}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Insufficient cache space / Test environment reset / Troubleshooting -->

Doris는 동기 및 비동기 캐시 삭제 방식을 모두 제공합니다.

| 방식 | 명령 | 설명 |
|---|---|---|
| 동기 삭제 | `curl 'http://BE_IP:WEB_PORT/api/file_cache?op=clear&sync=true'` | 삭제가 완료된 후에만 명령이 반환됩니다. Doris는 로컬 파일 시스템의 캐시 파일을 동기 방식으로 삭제하고 메모리의 메타데이터를 지웁니다. 공간을 빠르게 확보할 수 있지만 현재 실행 중인 쿼리에 영향을 줄 수 있습니다. 일반적으로 빠른 테스트에 사용합니다. |
| 비동기 삭제 | `curl 'http://BE_IP:WEB_PORT/api/file_cache?op=clear&sync=false'` | 명령이 즉시 반환되고 삭제 절차가 비동기 방식으로 실행되므로 캐시 사용 공간이 점차 줄어드는 것을 확인할 수 있습니다. Doris는 메모리의 메타데이터를 순회하면서 캐시 파일을 하나씩 삭제하며, 현재 사용 중인 파일의 삭제는 연기합니다. 실행 중인 쿼리에 미치는 영향은 적지만 완전히 삭제하는 데 더 오래 걸립니다. |

## 캐시 모니터링 {#cache-monitoring}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Cache hit rate analysis / Troubleshooting / Performance tuning -->

### 캐시 블록 세부 정보 {#cache-block-details}

Doris 4.1부터 [`information_schema.file_cache_info`](../../admin-manual/system-tables/information_schema/file_cache_info.md)를 쿼리하여 블록 단위의 캐시 항목을 확인하고 태블릿, BE, 캐시 경로 또는 캐시 유형별로 캐시 공간을 집계할 수 있습니다. Doris 4.0.x에서는 이 시스템 테이블을 지원하지 않습니다.

### 핫스팟 정보 {#hotspot-information}

Doris는 10분마다 각 컴퓨팅 그룹의 캐시 핫스팟 정보를 수집하여 내부 시스템 테이블 `__internal_schema.cloud_cache_hotspot`에 기록합니다. 다음 쿼리로 핫 데이터를 분석하여 캐시 계획을 수립할 수 있습니다.

:::info 참고
버전 3.0.4 이전에는 `SHOW CACHE HOTSPOT` 문으로 캐시 핫스팟 정보를 조회할 수 있었습니다. 버전 3.0.4부터는 이 문을 더 이상 지원하지 않습니다. 시스템 테이블 `__internal_schema.cloud_cache_hotspot`을 직접 쿼리하세요.
:::

#### 모든 컴퓨팅 그룹에서 가장 자주 접근하는 테이블 확인 {#view-the-most-frequently-accessed-tables-across-all-compute-groups}

```sql
-- Equivalent to SHOW CACHE HOTSPOT "/" before version 3.0.4
WITH t1 AS (
    SELECT
        cluster_id,
        cluster_name,
        table_id,
        table_name,
        insert_day,
        SUM(query_per_day) AS query_per_day_total,
        SUM(query_per_week) AS query_per_week_total
    FROM __internal_schema.cloud_cache_hotspot
    GROUP BY cluster_id, cluster_name, table_id, table_name, insert_day
)
SELECT
    cluster_id AS ComputeGroupId,
    cluster_name AS ComputeGroupName,
    table_id AS TableId,
    table_name AS TableName
FROM (
    SELECT
        ROW_NUMBER() OVER (
            PARTITION BY cluster_id
            ORDER BY insert_day DESC, query_per_day_total DESC, query_per_week_total DESC
        ) AS dr2,
        *
    FROM t1
) t2
WHERE dr2 = 1;
```

#### 특정 컴퓨팅 그룹에서 가장 자주 접근하는 테이블 확인 {#view-the-most-frequently-accessed-tables-in-a-specific-compute-group}

`cluster_name = "compute_group_name0"`에 실제 컴퓨팅 그룹 이름을 지정하세요.

```sql
-- Equivalent to SHOW CACHE HOTSPOT '/compute_group_name0' before version 3.0.4
WITH t1 AS (
    SELECT
        cluster_id,
        cluster_name,
        table_id,
        table_name,
        insert_day,
        SUM(query_per_day) AS query_per_day_total,
        SUM(query_per_week) AS query_per_week_total
    FROM __internal_schema.cloud_cache_hotspot
    WHERE cluster_name = "compute_group_name0" -- Replace with the actual compute group name, e.g. "default_compute_group"
    GROUP BY cluster_id, cluster_name, table_id, table_name, insert_day
)
SELECT
    cluster_id AS ComputeGroupId,
    cluster_name AS ComputeGroupName,
    table_id AS TableId,
    table_name AS TableName
FROM (
    SELECT
        ROW_NUMBER() OVER (
            PARTITION BY cluster_id
            ORDER BY insert_day DESC, query_per_day_total DESC, query_per_week_total DESC
        ) AS dr2,
        *
    FROM t1
) t2
WHERE dr2 = 1;
```

### 캐시 공간 및 적중률 지표 {#cache-space-and-hit-rate-metrics}

<!-- Knowledge type: Configuration parameters -->

다음 엔드포인트를 사용하여 BE 노드의 캐시 통계를 가져올 수 있습니다(`brpc_port`의 기본값은 8060).

```bash
curl {be_ip}:{brpc_port}/vars
```

반환되는 지표 이름에는 디스크 경로가 접두사로 붙습니다. 예를 들어 접두사 `_mnt_disk1_gavinchou_debug_doris_cloud_be0_storage_file_cache_`는 경로 `/mnt/disk1/gavinchou/debug/doris-cloud/be0_storage_file_cache/`에 해당합니다. 경로 접두사를 제외한 각 지표의 의미는 다음과 같습니다(모든 크기의 단위는 바이트).

| 지표 이름(경로 접두사 제외) | 설명 |
|---|---|
| `file_cache_cache_size` | 현재 파일 캐시의 총크기 |
| `file_cache_disposable_queue_cache_size` | 현재 Disposable 큐의 크기 |
| `file_cache_disposable_queue_element_count` | 현재 Disposable 큐의 요소 수 |
| `file_cache_disposable_queue_evict_size` | 시작 이후 Disposable 큐에서 퇴출된 누적 데이터양 |
| `file_cache_index_queue_cache_size` | 현재 Index 큐의 크기 |
| `file_cache_index_queue_element_count` | 현재 Index 큐의 요소 수 |
| `file_cache_index_queue_evict_size` | 시작 이후 Index 큐에서 퇴출된 누적 데이터양 |
| `file_cache_normal_queue_cache_size` | 현재 Normal 큐의 크기 |
| `file_cache_normal_queue_element_count` | 현재 Normal 큐의 요소 수 |
| `file_cache_normal_queue_evict_size` | 시작 이후 Normal 큐에서 퇴출된 누적 데이터양 |
| `file_cache_total_evict_size` | 시작 이후 전체 파일 캐시에서 퇴출된 누적 데이터양 |
| `file_cache_ttl_cache_evict_size` | 시작 이후 TTL 큐에서 퇴출된 누적 데이터양 |
| `file_cache_ttl_cache_lru_queue_element_count` | 현재 TTL 큐의 요소 수 |
| `file_cache_ttl_cache_size` | 현재 TTL 큐의 크기 |
| `file_cache_evict_by_heat_[A]_to_[B]` | B 유형 캐시 데이터의 공간을 확보하기 위해 퇴출한 A 유형 캐시 데이터양(만료 시간 기반 퇴출) |
| `file_cache_evict_by_size_[A]_to_[B]` | B 유형 캐시 데이터의 공간을 확보하기 위해 퇴출한 A 유형 캐시 데이터양(공간 기반 퇴출) |
| `file_cache_evict_by_self_lru_[A]` | A 유형 큐가 새 데이터를 쓰기 위해 자체적으로 퇴출한 A 유형 캐시 데이터양(LRU 기반 퇴출) |
| `file_cache_evict_not_downloaded_size` | 4.1.5에서 추가되었습니다. 현재 다운로드 중인 블록을 제외하고 다운로드가 완료되기 전에 제거된 블록의 논리적 범위 크기를 바이트 단위로 누적한 값입니다. 다운로드된 데이터의 물리적 퇴출량을 나타내지 않습니다. |
| `file_cache_evict_not_downloaded_num` | 4.1.5에서 추가되었습니다. 위와 같이 제거된 블록의 누적 개수입니다. |
| `file_cache_ttl_mgr_ttl_info_map_size` | 4.1.5에서 추가되었습니다. 현재 추적 중인 태블릿 TTL 정보 항목 수를 나타내며 블록 수와는 다릅니다. |

버전 4.1.5부터 전체 및 큐별 퇴출 바이트 카운터에는 다운로드가 완료된 블록만 집계됩니다. 다운로드 완료 전에 제거된 블록은 새 카운터로 별도 집계하며, 다운로드 중 삭제 대상으로 표시된 블록은 이 제거 카운터에 포함되지 않습니다. SQL 시스템 테이블의 해당 지표 이름은 `evict_not_downloaded_size`와 `evict_not_downloaded_num`입니다. [file_cache_statistics](../../admin-manual/system-tables/information_schema/file_cache_statistics.md)를 참조하세요.

### SQL 프로파일의 캐시 지표 {#sql-profile-cache-metrics}

4.1.6 및 4.2.0부터 Doris 내부 테이블을 스캔할 때 `BytesScannedFromCache`, `BytesScannedFromRemote`, `BytesWriteIntoCache`가 스캔 도중 증분 방식으로 업데이트됩니다. 각 스캐너는 실행을 마칠 때 나머지 캐시 세부 정보를 보고합니다. 캐시 적중률과 I/O 횟수를 분석할 때는 최종 쿼리 프로파일을 사용하세요.

SQL 프로파일의 캐시 관련 지표는 `SegmentIterator` 노드 아래에 있습니다.

| 지표 이름 | 설명 |
|---|---|
| `BytesScannedFromCache` | 파일 캐시에서 읽은 데이터양 |
| `BytesScannedFromRemote` | 원격 스토리지에서 읽은 데이터양 |
| `BytesWriteIntoCache` | 파일 캐시에 쓴 데이터양 |
| `LocalIOUseTimer` | 파일 캐시에서 읽는 데 걸린 시간 |
| `NumLocalIOTotal` | 파일 캐시 읽기 횟수 |
| `NumRemoteIOTotal` | 원격 스토리지 읽기 횟수 |
| `NumSkipCacheIOTotal` | 원격 스토리지에서 읽었지만 파일 캐시에 쓰지 않은 횟수 |
| `RemoteIOUseTimer` | 원격 스토리지에서 읽는 데 걸린 시간 |
| `WriteCacheIOUseTimer` | 파일 캐시에 쓰는 데 걸린 시간 |

인덱스 전용 캐시 쓰기를 활성화한 후에는 다음 유형별 지표를 모니터링하여 별도 역색인과 세그먼트 푸터 및 내부 인덱스 데이터의 캐시 적중 여부를 확인하세요.

| 지표 | 설명 |
|---|---|
| `InvertedIndexBytesScannedFromCache` / `InvertedIndexBytesScannedFromRemote` | 파일 캐시 / 원격 스토리지에서 읽은 별도 역색인 데이터양 |
| `InvertedIndexNumLocalIOTotal` / `InvertedIndexNumRemoteIOTotal` | 별도 역색인의 로컬 / 원격 읽기 횟수 |
| `InvertedIndexLocalIOUseTimer` / `InvertedIndexRemoteIOUseTimer` | 별도 역색인의 로컬 / 원격 읽기에 걸린 시간 |
| `SegmentFooterIndexBytesScannedFromCache` / `SegmentFooterIndexBytesScannedFromRemote` | 파일 캐시 / 원격 스토리지에서 읽은 세그먼트 푸터 및 내부 인덱스 데이터양 |
| `SegmentFooterIndexNumLocalIOTotal` / `SegmentFooterIndexNumRemoteIOTotal` | 세그먼트 푸터 및 내부 인덱스 데이터의 로컬 / 원격 읽기 횟수 |
| `SegmentFooterIndexLocalIOUseTimer` / `SegmentFooterIndexRemoteIOUseTimer` | 세그먼트 푸터 및 내부 인덱스 데이터의 로컬 / 원격 읽기에 걸린 시간 |

전체 쿼리 성능 보고서를 확인하는 방법은 [쿼리 성능 분석](../../query-acceleration/performance-tuning-overview/analysis-tools.md#doris-profile-analyzing-execution-layer-bottlenecks)을 참조하세요.

`NumPeerIOTotal`, `PeerIOUseTimer`, `SameCGPeerIOTotal`, `CrossCGPeerIOTotal` 등의 카운터를 통해 다른 BE의 캐시에서 데이터를 읽었는지(피어 캐시 읽기) 확인할 수 있습니다. [피어 캐시 읽기: 쿼리 프로파일 카운터](./file-cache-peer-read#query-profile-counters)를 참조하세요.

## TTL 캐시 정책 {#ttl-cache-policy}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Keeping hot tables resident in cache / Preventing large queries from evicting hot data -->

TTL(Time-To-Live) 캐시 정책을 사용하면 특정 테이블의 데이터에 대해 캐시 보존 기간을 설정할 수 있습니다. 이를 통해 자주 접근하는 소규모 테이블이나 최근에 적재된 데이터를 캐시에 충분히 오래 유지하여 대규모 쿼리로 인해 실행되는 LRU 퇴출 로직에 따라 교체되는 것을 방지할 수 있습니다.

### 테이블 생성 시 TTL 설정 {#setting-ttl-at-table-creation}

`file_cache_ttl_seconds`를 초 단위로 설정합니다. 이 속성은 `PROPERTIES` 절에 지정하며, `CREATE TABLE` 문을 다음과 같이 작성합니다.

```sql
CREATE TABLE IF NOT EXISTS customer (
    C_CUSTKEY     INTEGER NOT NULL,
    C_NAME        VARCHAR(25) NOT NULL,
    C_ADDRESS     VARCHAR(40) NOT NULL,
    C_NATIONKEY   INTEGER NOT NULL,
    C_PHONE       CHAR(15) NOT NULL,
    C_ACCTBAL     DECIMAL(15,2) NOT NULL,
    C_MKTSEGMENT  CHAR(10) NOT NULL,
    C_COMMENT     VARCHAR(117) NOT NULL
)
DUPLICATE KEY(C_CUSTKEY, C_NAME)
DISTRIBUTED BY HASH(C_CUSTKEY) BUCKETS 32
PROPERTIES (
    "file_cache_ttl_seconds" = "300"
);
```

버전 4.1.5부터 모든 쓰기 및 읽기 경로에서 절대 보호 만료 시점을 `tablet creation time + file_cache_ttl_seconds`로 계산합니다. 위 예시에서 각 태블릿은 생성 후 300초까지 보호됩니다. 이후 데이터 적재, 읽기, 컴팩션, 스키마 변경 및 워밍업이 수행되어도 타이머는 다시 시작되지 않습니다. 보호 기간이 지난 데이터에는 일반 캐시 정책이 적용되며, 데이터를 새로 적재할 때마다 300초의 보호 기간이 추가로 보장되지는 않습니다.

`file_cache_ttl_seconds`의 유효 범위는 `0 <= value <= 4611686018427387903`(즉, `Long.MAX_VALUE / 2`)입니다. 버전 4.1.4부터 `CREATE TABLE`과 `ALTER TABLE ... SET` 모두 이 값을 검증하며, 범위를 벗어나거나 형식이 잘못된 값은 다음 오류와 함께 거부됩니다.

```text
The value <v> formats error or is out of range (0 <= integer <= 4611686018427387903). Larger values may overflow in BE and change TTL cache to normal cache; please use 4611686018427387903 or a smaller value.
```

4.1.4 이전에는 상한을 검증하지 않아 지나치게 큰 값을 설정하면 BE에서 오버플로가 발생하여 TTL 캐시가 일반 캐시로 전환되었습니다.

### 테이블의 TTL 설정 변경 {#modifying-the-ttl-setting-for-a-table}

```sql
ALTER TABLE customer SET ("file_cache_ttl_seconds" = "3000");
```

:::info 참고
TTL 변경 사항은 메타데이터 동기화에 따른 지연 후에 적용됩니다. 테이블 생성 시 TTL을 설정하지 않았다면 `ALTER TABLE`로 추가할 수 있습니다. 새 만료 시점도 태블릿 생성 시간을 기준으로 계산합니다. 버전 4.1.5부터 이미 만료된 TTL을 연장하여 만료 시점을 미래로 변경하면 캐시된 일반 블록도 TTL 큐로 다시 이동합니다. TTL을 `0`으로 설정하면 해당 블록에 일반 캐시 정책이 다시 적용됩니다.
:::

## 실전 예시 {#practical-example}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Mixed large-and-small table scenarios / TTL policy tuning -->

**시나리오 설명:**

사용자가 보유한 여러 데이터 테이블의 총 데이터 크기는 3 TB를 초과하지만 사용 가능한 캐시 용량은 1.2 TB에 불과합니다. 이 중 자주 접근하는 테이블은 두 개입니다.

| 테이블 | 크기 | 접근 패턴 |
|---|---|---|
| `dimension_table` | 200 MB | 접근 빈도가 높으며 데이터 변경은 드뭅니다. |
| `fact_table` | 100 GB | 매일 새 데이터가 적재되며 T+1 기준으로 쿼리할 수 있어야 합니다. |

나머지 대규모 테이블은 접근 빈도가 낮습니다.

**문제:** 기본 LRU 정책에서는 대규모 테이블에 대한 쿼리로 인해 `dimension_table` 데이터가 캐시에서 퇴출되어 차원 테이블의 쿼리 성능이 불안정해질 수 있습니다.

**해결 방법:** 자주 접근하는 두 테이블 모두에 TTL을 설정하여 데이터가 캐시에 충분한 기간 동안 보존되도록 합니다.

```sql
-- Dimension table: protect each tablet until 1 year after creation; use a longer TTL if it is already older than 1 year
ALTER TABLE dimension_table SET ("file_cache_ttl_seconds" = "31536000");

-- Fact table with new daily partitions: protect each new partition's tablets until 1 day after creation
ALTER TABLE fact_table SET ("file_cache_ttl_seconds" = "86400");
```

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Low cache hit rate / Cache configuration troubleshooting -->

**Q: 캐시 적중률이 낮고 쿼리가 여전히 느립니다. 어떻게 문제를 진단하나요?**

1. `curl {be_ip}:{brpc_port}/vars`를 사용하여 각 큐의 `evict_size` 지표를 확인하고 퇴출이 빈번하게 발생하는지 판단하세요.
2. SQL 프로파일에서 `BytesScannedFromRemote`와 `BytesScannedFromCache`의 비율을 확인하여 실제 적중률을 파악하세요.
3. 대규모 쿼리가 핫 데이터를 자주 퇴출한다면 **쿼리별 캐시 제한** 기능(`enable_file_cache_query_limit`)을 활성화하거나 자주 접근하는 테이블에 **TTL 정책**을 설정하는 것이 좋습니다.

**Q: BE를 재시작하면 캐시 데이터가 사라집니다.**

`clear_file_cache`가 `true`로 설정되어 있는지 확인하세요. 재시작 시 캐시를 비우지 않으려면 `false`(기본값)로 설정하세요.

**Q: 새 컴퓨팅 그룹이 가동된 후 첫 번째 쿼리가 매우 느립니다.**

**캐시 워밍업** 기능을 사용하여 쿼리가 들어오기 전에 자주 접근하는 테이블이나 파티션의 데이터를 원격 스토리지에서 새 컴퓨팅 그룹의 로컬 캐시로 미리 가져오세요. 자세한 사용법은 [WARM-UP SQL 문서](../../sql-manual/sql-statements/cluster-management/storage-management/WARM-UP.md)를 참조하세요. 다른 컴퓨팅 그룹이 이미 해당 데이터를 캐시하고 있다면 [피어 캐시 읽기](./file-cache-peer-read)를 활성화하여 새 컴퓨팅 그룹에서 캐시 미스가 발생할 때 해당 그룹의 BE로부터 데이터를 읽을 수 있습니다.

**Q: 현재 캐시 공간이 가득 찼는지 어떻게 확인하나요?**

`file_cache_cache_size` 지표를 `total_size`에 설정된 값과 비교하세요. 이 값은 `file_cache_path`에서 구성합니다. 캐시 크기가 상한에 가까워지면 용량을 확장하거나 각 큐의 할당 비율을 조정해야 하는지 확인하세요.
