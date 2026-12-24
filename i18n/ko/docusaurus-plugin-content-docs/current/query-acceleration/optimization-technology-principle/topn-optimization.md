---
{
    "title": "TOPN 쿼리 최적화: ORDER BY LIMIT 가속 원리와 설정",
    "language": "ko",
    "description": "Doris에서 ORDER BY LIMIT에 적용되는 동적 필터, 키 접두사 기반 읽기, 전역 지연 구체화를 조정합니다. EXPLAIN과 Query Profile로 각 최적화의 적용 여부를 확인합니다.",
    "keywords": ["Doris TOPN 최적화", "ORDER BY LIMIT 가속", "topn_opt_limit_threshold", "topn_lazy_materialization_threshold", "enable_topn_lazy_mat_phase2_no_write_file_cache", "두 단계 읽기", "File Cache", "RuntimePredicate", "Zonemap 필터링"]
}
---

<!-- Knowledge type: concept + configuration + troubleshooting -->
<!-- Applicable scenarios: log search, detail query, sorted pagination -->

## 한 문장 정의 {#one-sentence-definition}

TOPN 쿼리 최적화는 Doris에서 `ORDER BY ... LIMIT n` 쿼리를 자동으로 가속하는 기능입니다. 동적 필터링, 범위 가지치기, 지연 구체화를 통해 스캔과 정렬 비용을 크게 줄입니다.

## 읽기 전 체크리스트 {#pre-reading-checklist}

- [ ] 내 SQL은 `SELECT ... FROM t WHERE ... ORDER BY c1, c2 ... LIMIT n` 형태입니다.
- [ ] 테이블의 키 모델과 저장소의 정렬 순서를 알고 있습니다.
- [ ] 쿼리의 `LIMIT`, `OFFSET`, 그리고 출력에만 필요한 열을 알고 있습니다.
- [ ] `EXPLAIN VERBOSE`와 Query Profile을 확인할 수 있습니다.

## 일반적인 SQL 패턴 {#typical-sql-pattern}

TOPN 쿼리는 로그 검색과 같은 상세 데이터 조회에서 자주 사용됩니다. Doris는 이러한 쿼리를 자동으로 인식해 최적화합니다.

```sql
SELECT * FROM tablex WHERE xxx ORDER BY c1, c2 ... LIMIT n
```

<!-- Knowledge type: principle -->
<!-- Applicable scenarios: understanding how Doris internally accelerates ORDER BY LIMIT -->

## 세 가지 최적화 {#three-optimization-points}

| 번호 | 최적화 | 원리 | 주요 효과 |
| :--- | :--- | :--- | :--- |
| 최적화 1 | 동적 범위 필터링(RuntimePredicate) | 현재 TopN 경계값을 기준으로 결과에 포함될 수 없는 행을 제외합니다. | 필터를 저장소로 푸시다운하면 ZoneMaps를 사용해 블록을 건너뛸 수 있습니다. |
| 최적화 2 | 키 접두사 기반 읽기 조기 종료 | 저장 순서 또는 그 역순으로 읽고, 후보 행을 충분히 확보하면 스캔을 종료합니다. | 스캔하는 행 수를 줄입니다. |
| 최적화 3 | 전역 지연 구체화(두 단계 읽기) | 행 ID와 정렬, 필터링, 버전 병합에 필요한 열을 먼저 읽습니다. TopN 처리 후 행 ID로 나머지 열을 가져옵니다. | 처음에 읽는 열 수와 정렬 과정에서 처리하는 데이터양을 줄입니다. |

<!-- Knowledge type: limitation -->
<!-- Applicable scenarios: determining whether the current query can benefit from TOPN optimization -->

## 적용 조건과 제한 사항 {#applicable-limitations}

Doris는 내부 테이블에 대해 각 최적화의 적용 여부를 독립적으로 판단합니다. 한 쿼리에 여러 최적화가 적용될 수 있습니다.

1. **동적 범위 필터링**은 첫 번째 정렬 표현식, 예상 스캔 행 수, 실행 계획에 따라 적용 여부가 결정됩니다. merge-on-read(MoR) 방식의 Unique Key 테이블에도 동적 필터를 사용할 수 있습니다. 스캔 중에 버전을 병합하는 경우, 값 열에 대한 TopN 필터는 병합 후에 평가합니다.
2. **키 접두사 기반 읽기 조기 종료**를 적용하려면 정렬 열이 저장소 정렬 순서의 접두사와 일치하고 모든 정렬 열의 방향이 같아야 합니다. Duplicate Key 테이블과 merge-on-write(MoW) 방식의 Unique Key 테이블에서는 저장소가 읽기를 일찍 종료할 수 있습니다. MoR은 행을 선택하기 전에 버전을 병합해야 하므로 각 세그먼트의 처음이나 끝에서 몇 행만 바로 가져올 수는 없습니다.
3. **전역 지연 구체화**를 적용하려면 기본 인덱스를 스캔해야 하며, TopN 처리 후에 Doris가 가져올 수 있는 열이 적어도 하나 있어야 합니다. Aggregate Key 테이블은 적용 대상에서 제외됩니다. 4.1.5부터 Doris는 `light_schema_change`가 활성화되어 있는지 확인합니다. 개발 버전에서는 시퀀스 열 매핑이 있는 테이블도 제외됩니다. MoR은 병합에 필요한 키 열을 1단계에서 읽고, 출력에만 사용하는 값 열은 나중에 읽을 수 있습니다.

<!-- Knowledge type: configuration -->
<!-- Applicable scenarios: tuning or disabling TOPN optimization -->

## 설정 파라미터 {#configuration-parameters}

다음 세션 변수는 실행 계획의 서로 다른 부분을 제어합니다.

| 파라미터 | 기본값 | 효과 | 튜닝 방법 |
| :--- | :--- | :--- | :--- |
| `topn_filter_ratio` | 0.5 | 통계가 있으면 `LIMIT + OFFSET`이 예상 스캔 행 수(최소 1)에 이 비율을 곱한 값보다 작아야 동적 필터링을 적용할 수 있습니다. | 통계가 있을 때 동적 필터링을 비활성화하려면 `0`으로 설정합니다. |
| `topn_opt_limit_threshold` | 1024 | 키 접두사 푸시다운을 적용하려면 로컬 정렬 노드의 제한값이 양수이고 이 임계값 이하여야 합니다. | 이 푸시다운을 비활성화하려면 `0`으로 설정합니다. 전역 지연 구체화와 동적 필터링은 여전히 적용될 수 있습니다. |
| `topn_lazy_materialization_threshold` | 1024 | 전역 지연 구체화를 적용하려면 임계값이 양수이고 대상 물리 TopN 노드의 제한값이 이 임계값 이하여야 합니다. | 일반 내부 테이블 스캔에서 전역 지연 구체화를 비활성화하려면 `0` 또는 음수로 설정합니다. |
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | false | 스토리지와 컴퓨팅이 분리된 모드에서 Doris 내부 테이블의 지연 구체화 2단계가 File Cache 미스 시 캐시 쓰기를 생략할지 제어합니다. | 2단계에서 읽은 데이터의 재사용률이 낮고 캐시를 오염시킬 가능성이 큰 경우에만 활성화합니다. |

개발 버전에서 `enable_two_phase_read_opt`는 제거된 것으로 표시됩니다. 전역 지연 구체화는 `topn_lazy_materialization_threshold`로 제어합니다.

`LIMIT 4 OFFSET 2`에서 로컬 TopN은 6행을 요청할 수 있으며, 병합 노드는 4행을 반환합니다. 두 임계값이 모두 4이면 로컬 제한값이 키 접두사 푸시다운 임계값을 초과합니다. 이 경우에도 실행 계획은 병합 후에 읽기를 미룬 열을 가져올 수 있습니다.

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: verifying whether TOPN optimization is enabled -->

## TOPN 최적화 적용 여부 확인 {#check-whether-topn-optimization-is-enabled}

`EXPLAIN VERBOSE`로 FE가 생성한 실행 계획을 확인합니다. Query Profile로 BE가 읽은 데이터양을 확인합니다.

- `TOPN OPT`는 실행 계획에 동적 필터가 포함되어 있음을 나타냅니다. 필터링되는 행 수는 데이터 분포와 필터를 사용할 수 있게 되는 시점에 따라 달라집니다.
- `SORT LIMIT`가 `VOlapScanNode` 아래에 표시되면 FE가 키 순서로 스캔할 때 읽을 행 수를 제한하도록 요청했다는 뜻입니다. BE는 버전 병합이 필요한지 여부를 비롯한 조건을 추가로 확인합니다. 각 스캔 인스턴스의 `RowsRead`를 확인합니다.
- `VMaterializeNode`는 전역 지연 구체화를 나타냅니다. `column_descs_lists`에는 2단계에서 가져오는 열이 나열됩니다.

비어 있는 테스트 데이터베이스에서 MoR 테이블을 생성하고 열 행을 삽입합니다. 두 번째 삽입에서는 `s` 값이 100에서 0으로 바뀝니다. 변경 대상의 키는 `(1, 1)`입니다. `ANALYZE TABLE`을 실행해 옵티마이저에 예상 행 수를 제공합니다. 이제 `s`를 내림차순으로 정렬했을 때 상위 네 행의 ID는 2, 3, 4, 5 순이어야 합니다.

```sql
CREATE TABLE ver_mor (
    id INT NOT NULL,
    k2 INT NOT NULL,
    s INT,
    a VARCHAR(40),
    b VARCHAR(40)
)
UNIQUE KEY(id, k2)
DISTRIBUTED BY HASH(id) BUCKETS 3
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true",
    "enable_unique_key_merge_on_write" = "false"
);

INSERT INTO ver_mor VALUES
    (1, 1, 100, 'old', 'x'), (2, 1, 90, 'a', 'x'), (3, 1, 80, 'b', 'x'),
    (4, 1, 70, 'c', 'x'), (5, 1, 60, 'd', 'x'), (6, 1, 50, 'e', 'x'),
    (7, 1, 40, 'f', 'x'), (8, 1, 30, 'g', 'x'), (9, 1, 20, 'h', 'x'),
    (10, 1, 10, 'i', 'x');

INSERT INTO ver_mor VALUES (1, 1, 0, 'new', 'x');
ANALYZE TABLE ver_mor WITH SYNC;

EXPLAIN VERBOSE
SELECT id, k2, s, a, b
FROM ver_mor
ORDER BY s DESC NULLS LAST, id
LIMIT 4;
```

다음 실행 계획 예시는 각 단계에서 Doris가 읽는 열을 보여 줍니다. 노드 ID와 `TOPN OPT`의 표시 여부는 달라질 수 있습니다.

```text
3:VMaterializeNode
|  column_descs_lists[[`a` varchar(40) NULL, `b` varchar(40) NULL]]
2:VMERGING-EXCHANGE
1:VTOP-N(50)
0:VOlapScanNode(35)
   TOPN OPT:1
   final projections: id[#0], k2[#1], s[#2], __DORIS_GLOBAL_ROWID_COL__ver_mor[#7]
```

1단계에서는 `id`, `k2`, `s`와 행 ID를 읽습니다. `k2`는 쿼리의 정렬에 사용되지 않지만 스캔에서 버전을 병합할 때 필요합니다. 전역 TopN이 네 행을 선택하면 2단계에서는 그 행에 대해서만 `a`와 `b`를 가져옵니다. 스키마가 같은 MoW 테이블에서는 Doris가 `k2`도 2단계까지 읽기를 미룰 수 있습니다.

<!-- Knowledge type: configuration + operation + troubleshooting -->
<!-- Applicable scenarios: controlling File Cache writes during TOPN lazy materialization phase 2 in clusters with storage-compute separation -->

## 지연 구체화 2단계의 File Cache 쓰기 제어 {#control-file-cache-writes-during-lazy-materialization-phase-2}

스토리지와 컴퓨팅이 분리된 클러스터에서 TOPN 지연 구체화 2단계는 1단계에서 선택한 행 ID로 나머지 열을 읽습니다. 소수의 결과 행이 많은 세그먼트에 흩어져 있으면, 이렇게 드문드문 읽어서 채운 캐시 블록은 재사용 빈도가 낮으면서 자주 액세스하는 데이터를 캐시에서 밀어낼 수 있습니다. 이 경우 `enable_topn_lazy_mat_phase2_no_write_file_cache`를 활성화하면 2단계에서 캐시 미스가 발생할 때 원격 스토리지에서 직접 읽고 File Cache에는 쓰지 않습니다.

이 변수는 2단계에서 File Cache 미스를 처리하는 방식에만 영향을 주므로 쿼리 결과는 그대로 유지됩니다.

| 설정 | 2단계 읽기 동작 |
| :--- | :--- |
| `false`(기본값) | 일반적인 리드스루 및 캐시 쓰기 정책을 따릅니다. 캐시 미스가 발생하면 Doris는 원격 데이터를 읽어 File Cache에 씁니다. |
| `true` | `DOWNLOADED` 상태의 캐시 블록이 현재 읽기 범위 전체를 포함할 때만 로컬 캐시에서 읽습니다. 범위의 일부라도 캐시되지 않았거나 다운로드 중이면 Doris는 캐시 블록을 생성하거나 쓰지 않고 현재 범위 전체를 원격 스토리지에서 읽습니다. |

변수를 활성화하기 전에 다음 적용 조건을 확인합니다.

- 스토리지와 컴퓨팅이 분리된 모드에서만 효과가 있으며, Doris 내부 테이블의 TOPN 지연 구체화 2단계에만 적용됩니다. 외부 테이블의 2단계 읽기는 현재 적용 범위에서 제외됩니다.
- 행 저장소의 활성화 여부와 관계없이 Doris 내부 테이블을 지원합니다.
- 기존 캐시 항목은 그대로 유지되며, 1단계나 다른 쿼리 또는 다른 연산자의 캐시 쓰기에도 영향이 없습니다. 따라서 쿼리의 전체 File Cache 쓰기량은 여전히 영보다 클 수 있습니다.
- File Cache가 비활성화되어 있거나 실행 계획에 `MaterializeNode`가 없으면 이 변수의 추가 효과는 없습니다.

### 기본 사용법 {#basic-usage}

다음 예시를 실행하려면 스토리지와 컴퓨팅이 분리된 클러스터에서 BE의 File Cache가 활성화되어 있어야 합니다. 또한 대상 데이터베이스에서 테이블을 생성 및 삭제하고 데이터를 삽입 및 쿼리할 수 있는 사용자가 필요합니다. 먼저 Duplicate Key 내부 테이블을 생성합니다.

```sql
DROP TABLE IF EXISTS topn_file_cache_demo;

CREATE TABLE topn_file_cache_demo (
    id BIGINT NOT NULL,
    event_time DATETIME NOT NULL,
    payload VARCHAR(128) NOT NULL
)
ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true"
);

INSERT INTO topn_file_cache_demo VALUES
    (1, '2026-01-01 10:00:00', 'alpha'),
    (2, '2026-01-02 10:00:00', 'beta'),
    (3, '2026-01-03 10:00:00', 'gamma');
```

Profile과 2단계 캐시 쓰기 생략 정책을 활성화한 뒤 실행 계획을 확인하고 쿼리를 실행합니다.

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

EXPLAIN SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;

SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;
```

실행 계획에는 `MaterializeNode`가 포함되어야 합니다. 변수의 활성화 여부와 관계없이 쿼리는 다음 결과를 반환합니다.

```text
+----+---------+
| id | payload |
+----+---------+
|  3 | gamma   |
|  2 | beta    |
+----+---------+
2 rows in set
```

기본 캐시 쓰기 동작을 복원하려면 다음을 실행합니다.

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;
```

### Profile에서 캐시 정책 확인 {#verify-the-cache-policy-in-profile}

`profile_level`을 `2`로 설정한 뒤 Query Profile에서 `MaterializeNode`에 해당하는 실행 연산자의 다음 2단계 전용 지표를 확인합니다.

| 구분 | 집계 지표 | 의미 |
| :--- | :--- | :--- |
| 읽기 규모 | `TopNLazyMaterializationSecondPhaseRowsRead`, `TopNLazyMaterializationSecondPhaseSegmentsRead` | 2단계에서 읽은 행 수와 액세스한 세그먼트 수 |
| 로컬 캐시 읽기 | `TopNLazyMaterializationSecondPhaseLocalIOCount`, `TopNLazyMaterializationSecondPhaseLocalIOBytes`, `TopNLazyMaterializationSecondPhaseLocalIOTime` | File Cache에서 읽은 횟수, 바이트 수, 소요 시간 |
| 원격 읽기 | `TopNLazyMaterializationSecondPhaseRemoteIOCount`, `TopNLazyMaterializationSecondPhaseRemoteIOBytes`, `TopNLazyMaterializationSecondPhaseRemoteIOTime` | 원격 스토리지에서 읽은 횟수, 바이트 수, 소요 시간 |
| 캐시 우회 | `TopNLazyMaterializationSecondPhaseSkipCacheIOCount` | 원격에서 읽은 뒤 File Cache에 쓰지 않은 횟수 |
| 캐시 쓰기 | `TopNLazyMaterializationSecondPhaseWriteCacheBytes`, `TopNLazyMaterializationSecondPhaseWriteCacheIOTime` | File Cache에 쓴 바이트 수와 쓰기에 걸린 시간 |

캐시 쓰기 생략 정책을 활성화한 경우 다음 지표 패턴으로 동작을 확인합니다.

| 캐시 상태 | 예상 지표 패턴 |
| :--- | :--- |
| 현재 읽기 범위의 일부 또는 전체가 캐시되지 않음 | `RemoteIOCount`, `RemoteIOBytes`, `SkipCacheIOCount`는 0보다 크고 `WriteCacheBytes`는 0입니다. |
| 다운로드가 완료된 캐시 블록이 현재 읽기 범위 전체를 포함함 | `LocalIOCount`와 `LocalIOBytes`는 0보다 크고 `RemoteIOCount`, `RemoteIOBytes`, `WriteCacheBytes`는 0입니다. |

Profile은 BE별 지표도 제공합니다. `TopNLazyMaterializationSecondPhasePerBackend`에는 BE 목록이 표시됩니다. 다른 지표 이름에는 `PerBackend`가 `SecondPhase` 뒤에 붙습니다. 예를 들어 `TopNLazyMaterializationSecondPhasePerBackendRowsRead`와 `TopNLazyMaterializationSecondPhasePerBackendWriteCacheBytes`가 있습니다. 배열의 각 원소는 인덱스를 기준으로 BE 목록의 항목과 대응하며, 같은 쿼리에서 2단계 읽기가 여러 번 발생하면 해당 데이터를 누적합니다.

:::note
`TopNLazyMaterializationSecondPhaseWriteCacheBytes`는 지연 구체화 2단계의 쓰기만 집계합니다. 일반 File Cache 지표에 쓰기가 계속 표시되면 먼저 1단계 또는 다른 연산자에서 발생한 쓰기인지 확인합니다. Profile을 가져오는 방법은 [Query Profile 분석](../query-profile.md)을 참조하세요.
:::

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: evaluating the actual benefit of TOPN optimization -->

## TOPN 최적화의 실행 효과 확인 {#check-the-execution-effect-of-topn-optimization}

별도의 세션에서 위의 MoR 쿼리를 실행합니다. 전역 지연 구체화 임계값만 바꿉니다.

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;

SET topn_lazy_materialization_threshold = 0;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;

SET topn_lazy_materialization_threshold = 1024;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;
```

쿼리 결과, 소요 시간, 스캔한 바이트 수를 비교합니다. 임계값이 `0`이면 실행 계획에 `VMaterializeNode`가 없어야 합니다. `1024`로 복원한 뒤 해당 노드가 표시되는지 확인하고, 제공되는 경우 `TopNLazyMaterializationSecondPhaseRowsRead`를 확인합니다. 한 번의 실행에서 스캔 인스턴스 세 개의 `RowsRead` 값은 각각 3, 3, 4였습니다. 1단계에서 총 10행을 읽었고 2단계에서는 4행만 가져왔습니다. 스캔 행 수는 데이터 분포와 필터링에 따라 달라질 수 있습니다.

통계가 있는 상태에서 동적 필터링을 별도로 테스트하려면 다른 설정을 고정하고 `topn_filter_ratio`를 `0`과 `0.5`로 설정했을 때의 결과를 비교합니다. 실행 계획의 `TOPN OPT`와 다음 Profile 지표를 확인합니다.

| 지표 | 의미 | 예상 경향 |
| :--- | :--- | :--- |
| `RowsZonemapRuntimePredicateFiltered` | RuntimePredicate가 걸러낸 행 수 | 클수록 좋음 |
| `NumSegmentFiltered` | 필터링으로 제외된 데이터 파일(세그먼트) 수 | 클수록 좋음 |
| `BlockConditionsFilteredZonemapRuntimePredicateTime` | RuntimePredicate가 데이터를 필터링하는 데 걸린 시간 | 작을수록 좋음 |

> 참고로 2.0.3 이전 버전에서는 `RuntimePredicate` 지표를 별도로 집계하지 않습니다. 일반 Zonemap 지표를 통해 대략적인 효과를 확인할 수 있습니다.

**Profile 예시**

```text
    SegmentIterator:
          -  BitmapIndexFilterTimer:  46.54us
          -  BlockConditionsFilteredBloomFilterTime:  10.352us
          -  BlockConditionsFilteredDictTime:  7.299us
          -  BlockConditionsFilteredTime:  202.23ms
          -  BlockConditionsFilteredZonemapRuntimePredicateTime:  0ns
          -  BlockConditionsFilteredZonemapTime:  402.917ms
          -  BlockInitSeekCount:  399
          -  BlockInitSeekTime:  11.309ms
          -  BlockInitTime:  215.59ms
          -  BlockLoadTime:  7s567ms
          -  BlocksLoad:  392.97K  (392970)
          -  CachedPagesNum:  0
          -  CollectIteratorMergeTime:  0ns
          -  CollectIteratorNormalTime:  0ns
          -  CompressedBytesRead:  29.76  MB
          -  DecompressorTimer:  427.713ms
          -  ExprFilterEvalTime:  3s930ms
          -  FirstReadSeekCount:  392.921K  (392921)
          -  FirstReadSeekTime:  528.287ms
          -  FirstReadTime:  1s134ms
          -  IOTimer:  51.286ms
          -  InvertedIndexFilterTime:  49.457us
          -  InvertedIndexQueryBitmapCopyTime:  0ns
          -  InvertedIndexQueryBitmapOpTime:  0ns
          -  InvertedIndexQueryCacheHit:  0
          -  InvertedIndexQueryCacheMiss:  0
          -  InvertedIndexQueryTime:  0ns
          -  InvertedIndexSearcherOpenTime:  0ns
          -  InvertedIndexSearcherSearchTime:  0ns
          -  LazyReadSeekCount:  0
          -  LazyReadSeekTime:  0ns
          -  LazyReadTime:  106.952us
          -  NumSegmentFiltered:  0
          -  NumSegmentTotal:  50
          -  OutputColumnTime:  61.987ms
          -  OutputIndexResultColumnTimer:  12.345ms
          -  RawRowsRead:  3.929151M  (3929151)
          -  RowsBitmapIndexFiltered:  0
          -  RowsBloomFilterFiltered:  0
          -  RowsConditionsFiltered:  6.38976M  (6389760)
          -  RowsDictFiltered:  0
          -  RowsInvertedIndexFiltered:  0
          -  RowsKeyRangeFiltered:  0
          -  RowsShortCircuitPredFiltered:  0
          -  RowsShortCircuitPredInput:  0
          -  RowsStatsFiltered:  6.38976M  (6389760)
          -  RowsVectorPredFiltered:  0
          -  RowsVectorPredInput:  0
          -  RowsZonemapRuntimePredicateFiltered:  6.38976M  (6389760)
          -  SecondReadTime:  0ns
          -  ShortPredEvalTime:  0ns
          -  TotalPagesNum:  2.301K  (2301)
          -  UncompressedBytesRead:  137.99  MB
          -  VectorPredEvalTime:  0ns
```

<!-- Knowledge type: FAQ -->
<!-- Applicable scenarios: common questions and troubleshooting -->

## 자주 묻는 질문(FAQ / 문제 해결) {#frequently-asked-questions-faq--troubleshooting}

**Q1. EXPLAIN에 `TOPN OPT`가 표시되지 않는 이유는 무엇인가요?**

첫 번째 정렬 표현식이 동적 필터링을 지원하는지, 필터가 스캔 노드까지 전달될 수 있는지 확인합니다. 통계가 있는 경우 `LIMIT + OFFSET`이 예상 스캔 행 수에 `topn_filter_ratio`를 곱한 값 이상이면 Doris는 필터를 적용하지 않습니다.

**Q2. 쿼리가 느려진 이유는 무엇인가요?**

스캔한 행 수, 정렬 시간, 2단계 읽기 비용을 비교합니다. 선택된 행이 많은 세그먼트에 걸쳐 있으면 분산된 행을 읽는 비용이 1단계에서 적은 열을 읽어 절감한 비용보다 커질 수 있습니다.

**Q3. 일반 내부 테이블 스캔에서 전역 지연 구체화만 비활성화하려면 어떻게 하나요?**

`SET topn_lazy_materialization_threshold = 0;`을 실행하고 `topn_opt_limit_threshold`와 `topn_filter_ratio`는 기존 값을 유지합니다.

**Q4. 실행 계획에 `SORT LIMIT 4`가 표시되는데도 MoR 스캔이 네 행보다 많이 읽는 이유는 무엇인가요?**

MoR은 키별로 버전을 병합합니다. 각 스캔 인스턴스가 로컬 후보를 선택하므로, 전체 스캔 행 수는 전역 `LIMIT`를 초과할 수 있습니다. 1단계에서 테이블 전체를 스캔하더라도 2단계에서는 선택된 네 행의 열만 가져올 수 있습니다.

**Q5. 2단계 캐시 쓰기 생략 정책을 활성화한 후에도 쿼리가 File Cache에 쓰는 이유는 무엇인가요?**

이 정책은 Doris 내부 테이블의 TOPN 지연 구체화 2단계만 제어합니다. 1단계, 다른 연산자, 외부 테이블 읽기는 여전히 File Cache에 쓸 수 있습니다. 따라서 2단계에서 캐시 쓰기가 발생했는지는 쿼리의 전체 쓰기량과 별개로 `TopNLazyMaterializationSecondPhaseWriteCacheBytes`를 확인합니다.

### LIMIT가 더 큰 쿼리를 위해 임계값 1024를 높일 수 있나요? {#larger-topn-limits}

예. 두 임계값의 기본값은 모두 1024입니다. `LIMIT 5000`을 사용하는 쿼리에서 전역 지연 구체화를 테스트하려면 `topn_lazy_materialization_threshold`를 높입니다. 키 접두사 푸시다운을 테스트하려면 `topn_opt_limit_threshold`를 별도로 조정합니다. 이 예시에서는 전역 지연 구체화 임계값만 높입니다.

```sql
SET topn_lazy_materialization_threshold = 10000;
```

실제 사용 환경을 대표하는 동시성 조건에서 실행 계획, 지연 시간, 최대 메모리 사용량, 2단계 읽기를 비교합니다. 스토리지와 컴퓨팅이 분리된 클러스터에서는 더 많은 행을 가져오면 원격 I/O가 증가할 수 있습니다. 테스트 후 `SET topn_lazy_materialization_threshold = 1024;`를 실행해 기본값을 복원합니다.

## 관련 파라미터 빠른 참조 {#quick-reference-for-related-parameters}

| 원하는 효과 | 설정 |
| :--- | :--- |
| 키 접두사 기반 정렬 푸시다운 비활성화 | `SET topn_opt_limit_threshold = 0;` |
| 일반 내부 테이블 스캔에서 전역 지연 구체화 비활성화 | `SET topn_lazy_materialization_threshold = 0;` |
| 동적 필터 비율 조정 | `topn_filter_ratio` 변경 |
| 2단계 캐시 미스 시 File Cache 쓰기 생략 | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;` |
| 2단계의 기본 캐시 쓰기 동작 복원 | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;` |
