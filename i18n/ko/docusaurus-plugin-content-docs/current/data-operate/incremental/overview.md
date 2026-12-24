---
{
    "title": "변경 데이터 및 증분 소비 개요",
    "language": "ko",
    "description": "Doris 5.0의 행 단위 변경 데이터. Changelog는 삽입, 업데이트, 삭제를 기록합니다. Table Stream은 오프셋을 기준으로 변경을 소비하고, @incr는 시간 범위를 지정해 변경을 조회합니다. IVM은 비동기 구체화된 뷰를 행 단위로 유지 관리합니다.",
    "keywords": [
        "Doris 증분 소비",
        "Doris 변경 데이터",
        "Changelog",
        "행 단위 변경 로그",
        "Table Stream",
        "뷰 증분 유지 관리",
        "IVM",
        "@incr 증분 쿼리",
        "증분 ETL",
        "다운스트림 테이블 동기화",
        "변경 감사",
        "CDC",
        "변경 데이터 캡처",
        "UPDATE_BEFORE UPDATE_AFTER",
        "append_only min_delta detail",
        "enable_feature_changelog",
        "enable_table_stream",
        "Merge-on-Write"
    ]
}
---

<!-- Knowledge type: Concept description + Selection guide -->
<!-- Use cases: Incremental ETL / Downstream sync / Change auditing / Incremental reads by time window -->

Doris는 버전 5.0부터 내부 테이블의 행 단위 변경을 Changelog에 기록할 수 있으며, 이러한 변경을 읽는 두 가지 방법을 제공합니다.

- **Table Stream**은 소비한 위치를 기억하는 이름이 있는 소비 객체입니다. 읽을 때마다 마지막 소비 이후에 발생한 변경만 반환합니다. 변경을 읽는 작업과 대상 테이블에 쓰는 작업은 하나의 트랜잭션에서 수행됩니다.
- **증분 쿼리(`@incr`)**는 별도의 객체를 생성할 필요 없이, 지정한 시간 범위에 발생한 테이블의 변경을 읽습니다.

비동기 구체화된 뷰에는 상위 기능인 [뷰 증분 유지 관리(IVM)](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view)도 사용할 수 있습니다. IVM을 사용하면 Doris가 내부 Table Stream을 자동으로 관리하고 행 단위 변경을 바탕으로 구체화된 뷰를 유지 관리합니다. 구체화된 뷰를 유지 관리할 때는 Stream을 직접 생성하고 소비할 필요 없이 IVM을 사용하면 됩니다.

:::caution 실험적 기능
이 기능은 버전 5.0.0부터 제공됩니다. 실험적 기능이며 기본적으로 비활성화되어 있습니다. 활성화 방법은 [사전 요구 사항](#prerequisites)을 참조하세요.
:::

## 해결하는 문제 {#what-problems-it-solves}

<!-- Knowledge type: Problem background -->

Doris에서 증분 처리를 할 때는 대개 다음과 같은 문제가 발생합니다.

| 문제 | 변경 기록이 없는 경우 | Changelog를 사용하는 경우 |
|---|---|---|
| 다운스트림에서 필요한 증분 데이터를 가져올 수 없음 | 업스트림 테이블에서 매일 많은 업데이트와 삭제가 발생하므로 다운스트림 보고서, 와이드 테이블, 집계 테이블을 전체 재계산하거나 애플리케이션이 관리하는 `update_time` 열에 의존해야 함 | Table Stream은 두 소비 시점 사이의 변경만 반환하므로 다운스트림에서 증분 데이터만 처리할 수 있음 |
| 업데이트와 삭제 내역을 확인할 수 없음 | Unique Key 테이블에서 업데이트하면 기존 값이 덮어써지고 삭제한 행은 사라지므로 나중에 무엇이 변경되거나 삭제되었는지 확인할 수 없음 | 각 행의 모든 삽입, 업데이트(업데이트 전후 값 포함), 삭제가 기록됨 |
| 여러 테이블의 증분 데이터가 동일한 시점을 기준으로 하지 않음 | 증분 데이터를 차원 테이블과 조인할 때 차원 테이블은 현재 상태를 반영하고 증분 데이터는 과거의 특정 기간에 발생한 변경을 담고 있음 | `<stream>@snapshot()`은 소비 오프셋과 일치하는 차원 테이블 스냅샷을 읽음 |

Changelog는 각 행의 모든 삽입, 업데이트(업데이트 전후 값 포함), 삭제를 전역에서 단조 증가하는 커밋 타임스탬프와 함께 기록합니다. Table Stream과 증분 쿼리는 이 기록을 서로 다른 방식으로 읽습니다.

## 두 계층 {#two-layers}

<!-- Knowledge type: Architecture description -->

![증분 소비의 두 계층. Changelog가 Table Stream과 증분 쿼리에 변경 기록을 제공](/images/next/data-operate/incremental/two-layers.png)

| 기능 | 필요한 객체 | 읽기 위치 관리 방식 | 적합한 용도 |
|---|---|---|---|
| Table Stream | `CREATE STREAM` 필요 | Doris가 파티션별로 소비 오프셋을 관리 | 지속적인 증분 ETL, 다운스트림 동기화, 정확히 한 번 소비 |
| 증분 쿼리 `@incr` | 생성할 객체 없음 | 사용자가 시간 범위를 지정 | 비정기 분석, 읽기 위치를 자체적으로 관리하는 외부 스케줄러 |

IVM은 이 두 계층 위에서 동작합니다. Changelog에 기록된 변경과 Doris가 자동으로 생성하는 내부 Table Stream을 사용합니다. 사용자는 `CREATE MATERIALIZED VIEW`와 `REFRESH MATERIALIZED VIEW`를 그대로 사용합니다.

## 대표 시나리오 {#typical-scenarios}

<!-- Knowledge type: Scenario description -->
<!-- Use cases: Incremental sync to a downstream table / Append-only logs / Change auditing and replay / Joining dimension tables -->

![대표적인 네 가지 시나리오에 권장되는 증분 소비 방식](/images/next/data-operate/incremental/typical-scenarios.png)

| 시나리오 | 권장 방식 | 동작 방식 | 관련 문서 |
|---|---|---|---|
| 다운스트림 테이블로 증분 동기화 | Table Stream의 `min_delta` 유형 | 주문 테이블에서 매일 많은 상태 업데이트가 발생합니다. `min_delta` 유형의 Table Stream을 생성하고 `INSERT INTO downstream SELECT ... FROM the orders stream`을 주기적으로 실행합니다. 실행할 때마다 두 실행 시점 사이의 순변경분만 처리합니다. 여기에는 신규 주문, 상태가 바뀐 주문(변경 전후 값 포함), 삭제된 주문이 포함됩니다. 변경 읽기와 다운스트림 테이블 쓰기는 하나의 트랜잭션에서 수행됩니다. 실패하면 자동으로 롤백되므로 변경이 누락되거나 두 번 소비되지 않습니다. | [Table Stream 기본](table-stream) |
| 추가 전용 로그 및 이벤트 테이블 | Table Stream의 `append_only` 유형 | 삽입만 발생하는 상세 테이블에서 새로 기록된 행만 최소한의 비용으로 가져옵니다. | [소비 유형](table-stream#consumption-types) |
| 변경 감사 및 재생 | Table Stream의 `detail` 유형 또는 `DETAIL` 모드(`@incr`에서 사용) | 모든 수정 이력이 필요하면 소비 오프셋이나 시간 범위를 기준으로 변경을 행 단위로 내보내 감사 테이블에 저장합니다. | [증분 쿼리](incremental-query) |
| 증분 데이터와 차원 테이블의 일관된 조인 | `<stream>@snapshot()` | 주문 변경을 소비할 때는 사용자 테이블과 조인해야 합니다. `users_stream@snapshot()`은 소비 오프셋과 일치하는 사용자 테이블 스냅샷을 읽으므로 신규 주문이 오래된 사용자 정보와 조인되거나, 반대로 오래된 주문이 최신 사용자 정보와 조인되는 일을 방지합니다. | [스냅샷 읽기](table-stream-advanced#snapshot-reads-snapshot) |

## 기능 지원표 {#capability-matrix}

### 테이블 모델 {#table-models}

<!-- Knowledge type: Support matrix -->

| 테이블 모델 | Changelog | 변경 전 이미지 | 사용 가능한 변경 유형 |
|---|---|---|---|
| Duplicate Key | 지원 | 지원 안 함 | APPEND만 지원 |
| Unique Key (Merge-on-Write, 클러스터 키 없음) | 지원 | 지원 (`changelog.need_historical_value = true`) | APPEND / UPDATE_BEFORE / UPDATE_AFTER / DELETE |
| Unique Key (Merge-on-Read) | 지원 안 함 | - | - |
| Aggregate Key | 지원 안 함 | - | - |

자동 증가 열과 스키마 변경 범위 등 그 밖의 제한 사항은 [Changelog](changelog#supported-scope-and-limitations)를 참조하세요.

### 소비 유형 선택 {#choosing-a-consumption-type}

<!-- Knowledge type: Selection guide -->

| 필요한 데이터 | 소비 유형 | 참고 |
|---|---|---|
| 새로 삽입된 행만 | `append_only` | 업데이트와 삭제는 반환하지 않으며 오버헤드가 가장 작음 |
| 두 소비 시점 사이의 키별 순변경분 | `min_delta` (기본값) | 같은 키가 여러 번 수정되면 하나의 UPDATE_BEFORE + UPDATE_AFTER 쌍으로 합쳐짐. 삽입된 뒤 삭제된 키는 반환하지 않음 |
| 모든 수정의 전체 기록 | `detail` | 변경을 합치지 않고 행 단위로 반환 |

UPDATE_BEFORE와 DELETE 행을 `min_delta` 및 `detail`에서 반환하려면 변경 전 이미지가 필요합니다. 따라서 기반 테이블은 `changelog.need_historical_value`가 활성화된 MoW 테이블이어야 합니다.

## 사전 요구 사항 {#prerequisites}

<!-- Knowledge type: Environment requirements -->
<!-- Use cases: Pre-deployment check / Enabling the feature -->

1. **버전**은 Doris 5.0.0 이상이어야 합니다.
2. **FE 설정**을 변경하려면 `fe.conf`에서 다음 두 항목을 활성화한 후 FE를 재시작합니다. 어느 항목도 동적으로 변경할 수 없습니다.

    ```text
    enable_feature_changelog = true
    enable_table_stream = true
    ```

    `enable_feature_changelog`는 Changelog와 커밋 타임스탬프(TSO) 할당을 제어합니다. `enable_feature_binlog`는 CCR binlog만 제어하므로 여기서는 활성화할 필요가 없습니다. `enable_table_stream`은 Table Stream DDL을 제어합니다. 이 설정이 꺼져 있으면 Stream 생성이 실패하고 `Table Stream is experimental. Please set enable_table_stream=true to enable it.` 오류가 발생합니다.

3. **테이블을 생성할 때 Changelog 활성화**. Changelog는 테이블을 생성할 때만 활성화할 수 있습니다. 기존 테이블에서는 `ALTER TABLE`로 활성화할 수 없으므로 테이블을 다시 생성하고 데이터를 다시 적재하세요.
4. **배포 모드**. Changelog와 Table Stream은 스토리지와 컴퓨팅이 통합된 모드와 분리된 모드에서 모두 작동합니다. 현재 `@incr` 증분 쿼리는 통합 모드에서 사용하세요. 분리 모드 지원은 아직 개발 중입니다.

:::tip 쓰기 오버헤드
Changelog를 활성화하면 쓰기 작업마다 변경 기록을 추가로 생성해 영구 저장합니다. MoW 테이블은 기존 값도 읽어야 합니다. 그 결과 데이터 적재 처리량이 눈에 띄게 감소합니다. 증분 소비가 꼭 필요한 테이블에서만 활성화하고, 프로덕션에 적용하기 전에 실제 사용 환경을 반영한 워크로드로 평가하세요.
:::

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ -->

| 질문 | 답변 |
|---|---|
| 기존 테이블에서 Changelog를 활성화할 수 있나요? | Changelog는 테이블을 생성할 때만 활성화할 수 있습니다. Changelog가 활성화된 새 테이블을 생성하고 데이터를 다시 적재하세요. 자세한 내용은 [Changelog](changelog#enabling-changelog)를 참조하세요. |
| Table Stream과 `@incr` 중 어떤 것을 사용해야 하나요? | 정확히 한 번 소비해야 하는 지속적인 증분 ETL에는 Table Stream을 사용하세요. 비정기 분석, 특정 기간의 변경 이력 조회, 또는 읽기 위치를 이미 자체 관리하는 외부 시스템에는 `@incr`를 사용하세요. 자세한 내용은 [Table Stream과의 차이점](incremental-query#differences-from-table-stream)을 참조하세요. |
| Stream을 생성할 때 `Table Stream is experimental. Please set enable_table_stream=true to enable it.` 오류가 발생합니다. | FE에서 `enable_table_stream`이 활성화되어 있지 않습니다. `fe.conf`를 수정하고 FE를 재시작하세요. |
| 컴퓨팅과 스토리지가 분리된 모드에서도 작동하나요? | Changelog와 Table Stream은 분리 모드에서도 작동합니다. 현재 `@incr`는 스토리지와 컴퓨팅이 통합된 모드에서 사용하세요. |
| Changelog가 쓰기 성능에 어떤 영향을 주나요? | 쓰기 작업마다 변경 기록을 추가로 생성해 영구 저장하며, MoW 테이블은 기존 값도 읽습니다. 그 결과 데이터 적재 처리량이 눈에 띄게 감소합니다. 증분 소비가 필요한 테이블에서만 활성화하고 실제 사용 환경을 반영한 워크로드로 평가하세요. |
| 변경 기록은 자동으로 정리되나요? | 예. `changelog.ttl_seconds`로 보존 기간을 설정하며 기본값은 하루입니다. 증분 읽기에서는 보존 기간이 지난 기록을 제외하고, 백그라운드 컴팩션이 해당 기록의 저장 공간을 회수합니다. 보존 기간 내에 변경을 소비하세요. 자세한 내용은 [보존 및 정리](changelog#retention-and-cleanup)를 참조하세요. |

## 관련 문서 {#reading-guide}

<!-- Knowledge type: Navigation -->

| 문서 | 내용 |
|---|---|
| [빠른 시작](quick-start) | 테이블 생성, Stream 생성, 데이터 쓰기, 변경 확인, 소비까지 10분 동안 따라 하는 실습 |
| [Changelog](changelog) | 활성화 방법, 속성, 지원 범위, 변경 기록 모델, DDL 제한, 오버헤드 및 문제 해결 |
| [증분 쿼리](incremental-query) | `@incr`를 사용한 시간 범위 쿼리와 세 가지 증분 모드 |
| [Table Stream 기본](table-stream) | Stream 생성 및 관리, 세 가지 소비 유형, 초기 행, 읽기와 소비의 차이, 가상 열 |
| [Table Stream 고급](table-stream-advanced) | 파티션별 오프셋, 스냅샷 및 재설정, 일관된 조인, 동시 소비, 기반 테이블 변경의 영향, 모니터링 및 복구 |
| [뷰 증분 유지 관리(IVM)](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view) | Changelog와 내부 Table Stream을 사용해 비동기 구체화된 뷰를 행 단위로 유지 관리하는 방법 |
