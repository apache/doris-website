---
{
    "title": "외부 메타데이터 캐시 메모리 관리",
    "language": "ko",
    "description": "FE, Catalog, 캐시 항목별 메모리 할당량을 설정해 Hive, Iceberg, Paimon의 외부 메타데이터 캐시가 사용하는 FE 힙을 제한합니다.",
    "keywords": ["외부 메타데이터 캐시", "meta.cache.max-weight", "external_meta_cache_max_weight", "FE 메모리", "catalog_meta_cache_statistics", "Hive Iceberg Paimon 메타데이터 캐시"]
}
---

Doris 4.1.4부터 관리 대상 외부 메타데이터 캐시에 객체를 보관할 때 필요한 메모리를 추정해 사용량을 제한할 수 있습니다. 이렇게 하면 대형 테이블, 단일 Catalog 또는 여러 Catalog의 메타데이터가 FE 힙을 계속 차지하는 것을 막을 수 있습니다.

다음과 같은 경우에 이 기능을 사용하세요.

- Hive 테이블에 파티션이나 파일이 많아 파티션 데이터 구조와 파일 목록 데이터 구조가 커지는 경우
- Iceberg 테이블의 메타데이터, 파티션 프로젝션 또는 매니페스트가 큰 경우
- Paimon 파티션 프로젝션이 큰 경우
- FE가 여러 Catalog를 처리하며 특정 Catalog 하나가 메타데이터 캐시 메모리의 대부분을 차지하지 않도록 해야 하는 경우

:::tip
Doris 4.1.x/4.2.x와 현재 버전은 관리 대상 캐시 항목의 구성과 이름이 다릅니다. 4.1.x 또는 4.2.x 클러스터를 사용한다면 이 페이지의 4.x 버전으로 전환하세요.
:::

:::caution
이 한도는 이 문서에 나열된 관리 대상 메타데이터 캐시에만 적용됩니다. FE 힙 전체에 강제되는 한도는 아닙니다. 적재 중에 사용하는 임시 메모리, 실행 중인 쿼리가 계속 참조하는 메타데이터 객체, 커넥터 SDK 캐시, Catalog 클라이언트와 스레드 풀 같은 공유 런타임 인프라는 할당량의 적용 범위에서 제외됩니다.
:::

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Configuring FE, Catalog, and entry memory limits -->
## 빠른 시작 {#quick-start}

사전 요구 사항은 다음과 같습니다.

- Hive, Iceberg, Paimon 등의 기존 외부 Catalog
- FE 설정 및 대상 Catalog를 변경할 수 있는 권한
- 모든 FE에서 Doris 4.1.4 이상 실행

### 1. FE 전체 한도 설정 {#1-configure-the-fe-wide-limit}

각 FE의 `fe.conf`에 다음과 같이 설정합니다.

```properties
external_meta_cache_max_weight = 10%
```

이렇게 하면 해당 FE의 모든 관리 대상 외부 메타데이터 캐시가 합계 기준으로 JVM 최대 힙의 10%까지 사용할 수 있습니다. 설정을 변경한 후 FE를 재시작하세요.

고정 크기를 사용할 수도 있습니다.

```properties
external_meta_cache_max_weight = 8GB
```

### 2. 개별 Catalog에 한도 설정 {#2-limit-one-catalog}

다음 예에서는 `hive_ctl`의 관리 대상 메타데이터 캐시 전체를 4 GB로 제한합니다.

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB"
);
```

변경 후 Doris는 이 Catalog에서 초기화된 캐시를 비우고, 다음 접근 시 새 설정으로 캐시를 다시 생성합니다.

:::tip
`meta.cache.max-weight`는 FE 전체 한도를 설정하지 않아도 적용됩니다. 이 경우 해당 Catalog만 제한되며, FE의 모든 Catalog를 합한 사용량에는 한도가 적용되지 않습니다.
:::

### 3. 개별 캐시 항목에 한도 설정 {#3-limit-individual-cache-entries}

다음 예에서는 Catalog 한도와 개별 Hive 캐시 항목의 한도를 설정합니다.

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB",
    "meta.cache.hive.file.max-weight" = "2GB",
    "meta.cache.hive.partition_view.max-weight" = "1GB"
);
```

`file`과 `partition_view` 항목의 한도는 각각 2 GB와 1 GB입니다. 두 항목의 사용량 합계는 Catalog 한도인 4 GB를 초과할 수 없으며, 해당 Catalog에는 FE 전체 한도도 적용됩니다.

<!-- Knowledge Type: Configuration Parameters -->
<!-- Applicable Scenarios: Understanding how FE, Catalog, and entry limits combine -->
## 할당량 계층 {#quota-hierarchy}

메모리 한도는 세 수준에서 설정할 수 있습니다.

| 수준 | 위치 | 설정 | 형식 | 기본값 | 범위 |
|---|---|---|---|---|---|
| FE | `fe.conf` | `external_meta_cache_max_weight` | 고정 크기 또는 JVM 최대 힙의 백분율 | `0`, FE 전체 할당량 없음 | 현재 FE의 모든 관리 대상 외부 메타데이터 캐시 |
| Catalog | Catalog 속성 | `meta.cache.max-weight` | 양수인 고정 크기 | 미설정, Catalog 할당량 없음 | 현재 Catalog의 모든 관리 대상 항목 |
| 캐시 항목 | Catalog 속성 | `meta.cache.<engine>.<entry>.max-weight` | 양수인 고정 크기 | 미설정, 상위 한도만 적용 | 캐시 항목 하나 또는 해당 항목을 공유하는 캐시 그룹 |

캐시 항목의 유효 한도는 해당 항목에 적용되는 설정 한도 중 가장 작은 값입니다.

| FE 한도 | Catalog 한도 | 항목 한도 | 동작 |
|---|---|---|---|
| 미설정 | 미설정 | 미설정 | 메모리 사용량을 집계하지 않으며 개수와 TTL 정책만 적용 |
| 설정 | 미설정 | 미설정 | FE의 모든 관리 대상 항목이 FE 할당량을 공유 |
| 미설정 | 설정 | 미설정 | Catalog의 모든 관리 대상 항목이 Catalog 할당량을 공유 |
| 미설정 | 미설정 | 설정 | 해당 항목만 제한되며, FE 또는 Catalog 전체에 대한 합산 한도는 없음 |
| 설정 | 설정 | 설정 | 세 수준의 한도가 모두 적용되며 가장 낮은 한도가 유효 한도가 됨 |

설정 검증 규칙은 다음과 같습니다.

- 항목 한도는 같은 Catalog의 한도를 초과할 수 없습니다. 초과하면 `CREATE CATALOG` 또는 `ALTER CATALOG`가 `meta.cache.<engine>.<entry>.max-weight can not exceed meta.cache.max-weight` 오류와 함께 실패합니다.
- 각 FE는 자체 JVM 힙을 기준으로 `external_meta_cache_max_weight`를 계산합니다. FE마다 힙 크기가 다르면 같은 백분율을 설정해도 바이트 단위 한도가 달라집니다.

<!-- Knowledge Type: Configuration Parameters -->
<!-- Applicable Scenarios: Writing size and percentage values -->
## 값 형식 {#value-format}

고정 크기에는 다음 이진 단위를 사용할 수 있으며, 대소문자를 구분하지 않습니다.

```text
B, KB, MB, GB, TB, PB
```

예를 들어 `512MB`와 `4GB`를 사용할 수 있습니다. 고정 크기는 정수로 지정해야 하며 음수는 허용되지 않습니다.

`external_meta_cache_max_weight`에서만 `10%` 또는 `12.5%`와 같은 백분율을 사용할 수 있습니다. 백분율은 각 FE의 JVM 최대 힙을 기준으로 계산합니다.

값이 영일 때의 의미는 설정 수준에 따라 다릅니다.

| 설정 | `0`의 의미 |
|---|---|
| `external_meta_cache_max_weight` | 캐시는 활성 상태로 유지하고 FE 전체 할당량을 비활성화 |
| `meta.cache.max-weight` | 유효하지 않음. Catalog 한도는 양수여야 함 |
| `meta.cache.<engine>.<entry>.max-weight` | 유효하지 않음. 항목 한도는 양수여야 함 |

`0%`는 유효하지 않습니다. FE 전체 할당량을 비활성화하려면 단위나 기호 없이 `0`을 지정하세요. 캐시 항목을 비활성화하려면 해당 항목의 `enable`을 `false`로 설정하거나 `ttl-second`를 `0`으로 설정하세요. `max-weight`로는 캐시 항목을 비활성화할 수 없습니다.

<!-- Knowledge Type: Capability Matrix -->
<!-- Applicable Scenarios: Choosing which cache entries to limit -->
## 관리 대상 캐시 항목 {#managed-cache-entries}

모든 관리 대상 메타데이터 캐시에는 크기를 추정하는 기능이 있습니다. FE 전체 한도, Catalog 한도 또는 항목 한도가 적용되는 즉시 해당 항목은 메모리 사용량을 기준으로 관리됩니다. 개수만으로 관리하는 별도의 항목 그룹은 없습니다. 적용되는 한도가 없으면 모든 항목은 `enable`, `ttl-second`, `capacity` 설정만 사용합니다.

캐시 항목은 `meta.cache.<engine>.<entry>.{enable,ttl-second,capacity,max-weight}`로 설정합니다. 아래 표에는 `<engine>` 및 `<entry>` 토큰, `ENTRY_NAME` 값이 표시되는 `information_schema.catalog_meta_cache_statistics`의 해당 값, 그리고 기본값이 나와 있습니다. 표에 나열된 `<entry>` 토큰에만 `max-weight`를 지정할 수 있습니다. 인식되는 엔진에서 그 밖의 `max-weight` 키를 사용하면 `CREATE CATALOG` 또는 `ALTER CATALOG`가 `Unknown metadata cache weight property` 오류와 함께 실패합니다.

### 모든 외부 Catalog의 테이블 스키마 {#table-schema-of-every-external-catalog}

| `<engine>` | `<entry>` | `ENTRY_NAME` | 캐시 데이터 | 기본 활성화 값 / TTL / 최대 개수 |
|---|---|---|---|---|
| `default` | `schema` | `schema` | 모든 Catalog 유형에 해당하는 외부 테이블의 컬럼 스키마 | `true` / `external_cache_expire_time_seconds_after_access` (86400 s) / `max_external_schema_cache_num` (10000) |

기존 Catalog 속성 `schema.cache.ttl-second`는 `meta.cache.default.schema.ttl-second`에 매핑됩니다.

### Hive {#hive}

`hive` 엔진은 Hive Catalog와 Hudi Catalog의 Hive Metastore 캐시에서 사용합니다.

| `<entry>` | `ENTRY_NAME` | 캐시 데이터 | 기본 활성화 값 / TTL / 최대 개수 |
|---|---|---|---|
| `table` | `hive-table` | Hive Metastore의 테이블 객체 | `true` / 86400 s / 10000 |
| `partition_names` | `hive-partition-names` | 테이블의 파티션 이름 목록 | `true` / 86400 s / 10000 |
| `partition` | `hive-partition` | 위치와 입력 형식이 포함된 파티션 객체 | `true` / 86400 s / 100000 |
| `column_stats` | `hive-column-stats` | Hive Metastore의 컬럼 통계 | `true` / 86400 s / 10000 |
| `file` | `hive-file` | 테이블 또는 파티션의 파일 목록 | `true` / 86400 s / 10000 |
| `partition_view` | `hive-partition-view` | 파티션 이름에서 파생된 파티션 프루닝 데이터 구조 | `true` / 86400 s / 1000 |

기존 속성은 통합 키에 다음과 같이 매핑됩니다. `schema.cache.ttl-second`는 `meta.cache.hive.table.ttl-second`에, `partition.cache.ttl-second`는 `meta.cache.hive.partition_names.ttl-second`에, `file.meta.cache.ttl-second`는 `meta.cache.hive.file.ttl-second`에 매핑됩니다.

Iceberg 테이블을 포함한 Hive Metastore Catalog는 아래의 `iceberg` 항목도 사용합니다. 5.0.0부터 Paimon 테이블을 포함한 Hive Metastore Catalog는 아래의 `paimon` 항목도 사용합니다.

### Iceberg {#iceberg}

| `<entry>` | `ENTRY_NAME` | 캐시 데이터 | 기본 활성화 값 / TTL / 최대 개수 |
|---|---|---|---|
| `table` | `iceberg-table` | 적재된 Iceberg 테이블 메타데이터 | `true` / `meta.cache.iceberg.table.ttl-second` (86400 s) / 1000 |
| `partition` | `iceberg-partition` | 테이블 스냅샷의 원시 파티션 데이터 | `true` / `table`과 동일 / 1000 |
| `manifest` | `iceberg-manifest` | 파싱된 매니페스트 내용. `meta.cache.iceberg.manifest.enable`이 `true`(기본값은 `false`)일 때만 스캔 계획에 사용 | `true` / 만료 없음 / 100000 |
| `partition_view` | `iceberg.mvcc-partition-view`, `iceberg.list-partitions-view` | 하나의 할당량을 공유하는 두 파생 파티션 프로젝션 | `true` / 86400 s / 1000 |

다음 Iceberg 캐시에는 `<entry>` 토큰이 없습니다. 이 캐시에는 Catalog 및 FE 전체 한도가 적용되며 TTL은 `meta.cache.iceberg.table.ttl-second` 설정을 따릅니다.

| `ENTRY_NAME` | 캐시 데이터 |
|---|---|
| `iceberg-latest-snapshot` | 테이블의 최신 스냅샷 ID |
| `iceberg-format` | 추론된 테이블 파일 형식 |
| `iceberg-comment` | 테이블 주석. 자격 증명을 발급받는 REST Catalog에서만 생성됨 |
| `iceberg-equality-delete-field-ids` | 스냅샷의 동등 삭제 필드 ID |

:::note
`iceberg.rest.session`이 `user`이면 `table`, `partition`, `partition_view`, latest-snapshot 및 format 캐시를 생성하지 않습니다. 공유 캐시를 사용하면 사용자별 권한 검사를 우회할 수 있기 때문입니다. 자격 증명을 발급받는 REST Catalog에서도 `table` 캐시를 생성하지 않습니다.
:::

### Paimon {#paimon}

| `<entry>` | `ENTRY_NAME` | 캐시 데이터 | 기본 활성화 값 / TTL / 최대 개수 |
|---|---|---|---|
| `partition_view` | `paimon.partition-view` | 테이블 스냅샷에서 파생된 파티션 프로젝션 | `true` / 86400 s / 1000 |

다음 Paimon 캐시에는 `<entry>` 토큰이 없으며, Catalog 및 FE 전체 한도만 적용됩니다.

| `ENTRY_NAME` | 캐시 데이터 | TTL |
|---|---|---|
| `paimon-schema-at` | 특정 스냅샷 시점의 테이블 스키마 | 만료 없음, 최대 개수 10000 |
| `paimon-latest-snapshot` | 테이블의 최신 스냅샷 ID | `meta.cache.paimon.table.ttl-second` (86400 s), 최대 개수 1000 |

`meta.cache.paimon.table.ttl-second`는 Paimon 테이블 스키마 캐시의 TTL도 제어합니다.

### Hudi {#hudi}

Hudi Catalog는 캐시를 `hudi` 엔진 아래에 보고합니다. 이 캐시는 Hive Metastore 캐시이므로 `meta.cache.hive.<entry>.*` 키로 설정합니다. 해당 항목은 `table`, `partition_names`, `partition`, `column_stats`입니다.

### MaxCompute {#maxcompute}

| `<engine>` | `<entry>` | `ENTRY_NAME` | 캐시 데이터 | 기본 활성화 값 / TTL / 최대 개수 |
|---|---|---|---|---|
| `max_compute` | `partition` | `max-compute-partition` | 테이블의 파티션 목록 | `true` / 600 s / 10000 |

### ADBC {#adbc}

| `<engine>` | `<entry>` | `ENTRY_NAME` | 캐시 데이터 | 기본 활성화 값 / TTL / 최대 개수 |
|---|---|---|---|---|
| `adbc` | `metadata` | `adbc-namespaces`, `adbc-table-names`, `adbc-table-schema` | 네임스페이스, 테이블 이름, 테이블 스키마. 세 캐시가 하나의 할당량을 공유 | `true` / 600 s / 1000 |

### Doris {#doris}

Doris Catalog는 `schema` 및 `backends` 항목을 `doris` 엔진 아래에 보고합니다. 이 항목은 `meta.cache.doris.<entry>.*` 키로 설정합니다.

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Typical Hive, Iceberg, and Paimon limit configurations -->
## 예제 {#examples}

### Catalog 한도만 사용 {#use-only-catalog-limits}

FE 전체 한도가 없으면 Catalog별로 사용량을 제한할 수 있습니다.

```sql
ALTER CATALOG hive_prod SET PROPERTIES (
    "meta.cache.max-weight" = "6GB"
);

ALTER CATALOG iceberg_ad_hoc SET PROPERTIES (
    "meta.cache.max-weight" = "2GB"
);
```

각 Catalog의 한도는 각각 6 GB와 2 GB입니다. FE에서 두 Catalog의 사용량 합계에 적용되는 공통 한도는 없습니다.

### Hive 파일 목록과 파티션 데이터 구조 제한 {#limit-hive-file-listings-and-partition-structures}

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB",
    "meta.cache.hive.file.max-weight" = "2GB",
    "meta.cache.hive.partition_view.max-weight" = "1GB"
);
```

일반적으로 Hive에서 가장 큰 항목은 파일이 많은 테이블의 파일 목록과 파티션이 많은 테이블의 파티션 프루닝 데이터 구조입니다.

### Iceberg 메타데이터 제한 및 매니페스트 캐시 활성화 {#limit-iceberg-metadata-and-enable-the-manifest-cache}

```sql
ALTER CATALOG iceberg_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB",
    "meta.cache.iceberg.table.max-weight" = "1GB",
    "meta.cache.iceberg.partition.max-weight" = "1GB",
    "meta.cache.iceberg.manifest.enable" = "true",
    "meta.cache.iceberg.manifest.max-weight" = "1GB"
);
```

### Paimon 파티션 프로젝션 제한 {#limit-paimon-partition-projections}

```sql
ALTER CATALOG paimon_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "2GB",
    "meta.cache.paimon.partition_view.max-weight" = "1GB"
);
```

나머지 Paimon 캐시에는 Catalog 한도인 2 GB가 적용됩니다.

### 메모리 정책과 TTL 정책 함께 사용 {#combine-memory-and-ttl-policies}

메모리 한도는 `enable`, `ttl-second`, `capacity`와 함께 사용할 수 있습니다.

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.hive.file.enable" = "true",
    "meta.cache.hive.file.ttl-second" = "1800",
    "meta.cache.hive.file.capacity" = "20000",
    "meta.cache.hive.file.max-weight" = "2GB"
);
```

`capacity`는 계속 개수 한도로 작동하며, `max-weight`는 메모리 한도를 추가합니다. 어느 쪽이든 먼저 한도에 도달하면 캐시에서 데이터를 제거합니다. `capacity=0` 또는 `ttl-second=0`으로 설정하면 기존과 같이 항목이 비활성화됩니다.

<!-- Knowledge Type: Behavior Description -->
<!-- Applicable Scenarios: Understanding admission rejection and its effect on queries -->
## 한도에 도달했을 때의 동작 {#behavior-when-a-limit-is-reached}

캐시 미스가 발생하면 Doris는 다음과 같이 처리합니다.

1. 외부 소스에서 메타데이터를 적재합니다.
2. 적재한 객체를 보관하는 데 필요한 메모리를 추정하고, 메모리 집계에 드는 고정 오버헤드인 512 bytes를 더합니다.
3. FE, Catalog, 항목 할당량을 원자적으로 확인합니다.
4. 캐시 저장이 거부되면 적재한 객체를 캐시에 넣지 않고 현재 요청에 반환하며, 다른 항목에는 사용 빈도가 낮은 데이터를 비동기적으로 해제하도록 요청합니다. 같은 Catalog의 항목에 먼저 요청하고, FE 전체 할당량이 부족하면 다른 Catalog에도 요청합니다.

객체의 캐시 저장이 거부되어도 쿼리는 실패하지 않습니다. 객체가 캐시에 남지 않기 때문에 이후 접근 시 다시 적재해야 합니다. 비동기 회수로 충분한 여유가 생길 때까지 쿼리 계획 수립 지연 시간이 늘어납니다.

캐시 적중 시에는 크기 추정을 건너뜁니다. 크기 추정기는 두 유형으로 나뉩니다.

- 유형별 추정기는 Hive Metastore 객체, Hive 파일 목록, Iceberg 테이블 메타데이터와 매니페스트, 그리고 Hive, Iceberg, Paimon의 파생 파티션 프로젝션 크기를 추정합니다.
- 범용 추정기는 고정된 방문 한도 내에서 나머지 캐시의 객체 그래프 전체를 순회합니다. 방문 한도를 소진하거나 그래프에 검사할 수 없는 클래스가 있으면 추정이 불완전해집니다.

추정이 불완전하면 객체의 메모리 사용량을 실제보다 적게 집계하지 않도록 캐시 저장을 거부합니다. 거부 이유는 `LAST_WEIGHT_REJECT_REASON`에 기록됩니다.

| 이유 | 의미 |
|---|---|
| `budget_exceeded` | FE, Catalog 또는 항목 할당량에 객체를 저장할 여유가 없음 |
| `entry_too_large` | 객체 하나의 크기가 항목의 유효 한도를 초과함 |
| `incomplete_estimate:<detail>` | 추정기가 객체 크기를 신뢰할 수 있게 추정하지 못함 |
| `invalid_zero_estimate` | 추정기가 영을 반환함 |

:::caution
할당량은 객체 적재가 끝난 뒤 캐시에 저장할 때 확인합니다. Doris는 외부 소스에 접근하기 전에 힙을 예약하지 않습니다. 따라서 원격 적재가 실패하거나 유난히 큰 객체 하나가 생성되기 전에 FE 힙을 고갈시키면 현재 요청이 실패할 수 있습니다. 이 기능은 적재에 성공한 뒤 객체를 보관하는 데 쓰이는 메모리를 제한합니다. 단일 메타데이터 적재 중 발생하는 OOM은 방지하지 못합니다.
:::

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Applying limit changes without restarting queries -->
## 설정 적용 및 캐시 갱신 {#applying-configuration-and-refreshing-caches}

- `external_meta_cache_max_weight`를 변경한 후 FE를 재시작하세요. Catalog가 초기화된 상태에서는 이 값을 변경할 수 없습니다.
- `meta.cache.max-weight` 또는 `schema.cache.ttl-second`를 변경하면 해당 Catalog의 모든 메타데이터 캐시를 제거합니다. `meta.cache.<engine>.<entry>.*`를 변경하면 해당 엔진의 캐시를 제거합니다. 캐시는 다음 접근 시 새 설정으로 다시 생성됩니다.
- 이미 실행 중인 쿼리는 적재한 객체를 계속 사용합니다.
- Paimon Catalog에 FE 전체 한도 또는 Catalog 한도가 적용되면, 메모리 사용량이 집계되지 않는 두 번째 메타데이터 캐시가 생기는 것을 방지하기 위해 Paimon SDK 자체의 `CachingCatalog`가 기본적으로 비활성화됩니다. `paimon.cache-enabled` 속성을 명시적으로 설정하면 해당 설정이 우선합니다.

메모리 한도는 객체를 캐시에 보관할지 결정합니다. 외부 메타데이터를 변경하지 않으며 `REFRESH CATALOG`, TTL 또는 메타데이터 이벤트 동기화를 대체하지 않습니다.

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Troubleshooting / Performance tuning of FE heap usage -->
## 메모리 압박 모니터링 및 문제 해결 {#monitoring-and-troubleshooting-memory-pressure}

시스템 테이블 [`catalog_meta_cache_statistics`](../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics)은 FE, Catalog, 메타데이터 캐시 엔진, 캐시 항목의 조합마다 행 하나를 반환합니다. 메모리 관리 상태는 다음 컬럼에서 확인할 수 있습니다.

| 컬럼 | 의미 | 시간 기준 |
|---|---|---|
| `MAX_WEIGHT` | 캐시 항목의 바이트 단위 유효 메모리 한도입니다. `-1`은 해당 항목에 FE, Catalog, 항목 한도가 모두 적용되지 않음을 의미합니다. | 설정값 |
| `ESTIMATED_WEIGHT` | 해당 항목이 현재 예약한 바이트 수의 추정치입니다. | 쿼리 시점의 측정값 |
| `WEIGHT_REJECT_COUNT` | 앞서 설명한 이유로 캐시 저장이 거부된 횟수입니다. | 현재 캐시 인스턴스의 누적값 |
| `LAST_WEIGHT_REJECT_REASON` | 가장 최근의 캐시 저장 거부 이유입니다. | 최신 값 |

Catalog 속성을 변경하거나 FE를 재시작해 캐시가 다시 생성되면 누적 카운터는 영부터 다시 집계됩니다. 테이블에는 이력이 저장되지 않으므로 추세를 확인하려면 주기적으로 조회하세요. `max_weight >= 0`인 행은 메모리 한도가 적용되는 항목입니다. 한도 자체는 `fe.conf`와 Catalog 속성에서 가져옵니다.

캐시 저장이 거부되면 Doris는 항목당 분당 최대 한 번 경고를 로그에 기록합니다.

```text
Metadata cache entry 'hive-file' rejected a value by weight: reason=budget_exceeded, used=..., max=...
```

FE 힙 사용량이 높고 외부 메타데이터 캐시가 원인으로 의심되면 다음 단계를 따르세요.

### 1. 관리 대상 캐시가 메모리 압박에 영향을 주는지 확인 {#1-check-whether-managed-caches-contribute-to-the-pressure}

```sql
SELECT fe_host,
       SUM(estimated_weight) AS estimated_weight,
       SUM(weight_reject_count) AS weight_reject_count
FROM information_schema.catalog_meta_cache_statistics
WHERE max_weight >= 0
GROUP BY fe_host
ORDER BY fe_host;
```

예약량의 합계를 설정된 `external_meta_cache_max_weight` 및 FE 힙과 비교합니다. 이 값은 캐시에 보관된 객체가 차지하는 메모리의 추정치입니다. 전체 FE 힙 사용량은 이 값으로 파악할 수 없습니다. 적재 중에 사용하는 임시 메모리, 실행 중인 쿼리가 참조하는 객체, 커넥터 SDK 캐시는 집계 대상에서 제외됩니다. 예약량이 낮은데도 FE 힙 사용량이 계속 높으면 6단계로 이동하세요.

### 2. 원인이 되는 Catalog 찾기 {#2-locate-the-responsible-catalogs}

```sql
SELECT fe_host, catalog_name,
       SUM(estimated_weight) AS estimated_weight,
       SUM(weight_reject_count) AS weight_reject_count
FROM information_schema.catalog_meta_cache_statistics
WHERE max_weight >= 0
GROUP BY fe_host, catalog_name
ORDER BY estimated_weight DESC;
```

각 Catalog의 예약량을 해당 Catalog의 `meta.cache.max-weight`와 비교합니다. 예약량이 한도에 가깝거나 단일 FE에서의 예약량이 다른 FE보다 훨씬 큰 Catalog를 찾으세요.

### 3. 캐시 항목의 사용량 확인 {#3-drill-down-to-cache-entries}

```sql
SELECT engine_name, entry_name,
       estimated_weight, max_weight,
       weight_reject_count, last_weight_reject_reason
FROM information_schema.catalog_meta_cache_statistics
WHERE fe_host = '<fe_host>'
  AND catalog_name = '<catalog_name>'
  AND max_weight >= 0
ORDER BY estimated_weight DESC;
```

`estimated_weight`가 `max_weight`에 가까운 항목은 Catalog 메모리 사용량의 큰 비중을 차지합니다. `weight_reject_count`가 증가하고 거부 이유가 `budget_exceeded`이면 할당량이 부족하다는 뜻입니다. 이 경우 객체를 적재해 반환하지만 캐시에 보관하지 않으므로, 이후 접근 시 다시 적재합니다. `entry_too_large`는 단일 객체가 항목 한도를 초과한다는 뜻입니다. `incomplete_estimate`는 추정 문제로, 객체는 캐시에 저장하지 않고 반환합니다.

### 4. 적용할 설정 선택 {#4-choose-a-control}

| 목표 | 설정 | 적용 시점 |
|---|---|---|
| 한 FE의 총사용량 제한 | `external_meta_cache_max_weight`를 `fe.conf`에 설정 | FE 재시작 후 |
| Catalog 하나의 사용량을 별도로 제한 | `meta.cache.max-weight` | `ALTER CATALOG` 이후 다음 접근 시 |
| 항목 하나가 메모리 대부분을 차지하지 않도록 제한 | `meta.cache.<engine>.<entry>.max-weight` | `ALTER CATALOG` 이후 다음 접근 시 |
| 캐시 활용보다 메타데이터 최신성 우선 | `meta.cache.<engine>.<entry>.ttl-second`를 줄이거나 `meta.cache.<engine>.<entry>.enable`을 `false`로 설정 | `ALTER CATALOG` 이후 다음 접근 시 |

### 5. 설정 변경 후의 동작 {#5-what-happens-after-the-change}

- Catalog 속성을 변경하면 영향을 받는 캐시를 제거하고 이후 접근 시 다시 생성합니다. 시스템 테이블의 카운터는 영부터 다시 집계됩니다.
- 이미 실행 중인 쿼리는 적재한 객체를 계속 사용합니다.
- 할당량을 낮추면 캐시 미스가 늘어납니다. 작업 집합이 다시 할당량 안에 들어올 때까지 외부 메타데이터를 더 자주 적재하게 되고 쿼리 계획 수립 지연 시간이 늘어납니다.

### 6. 메모리 한도로 해결할 수 없는 문제 {#6-what-this-mechanism-cannot-solve}

집계된 메모리 사용량이 낮아도 FE 힙 사용량이 계속 높다면, 할당량 적용 범위 밖에서 메모리 압박이 발생하고 있는 것입니다. `max-weight`를 더 낮춰도 해결되지 않습니다. 다음 항목을 확인하세요.

- 실행 중인 쿼리가 계속 참조하는 메타데이터 객체
- 커넥터 SDK 캐시. 예를 들어 Paimon에서 `CachingCatalog`는 `paimon.cache-enabled`를 명시적으로 설정했을 때 확인할 대상입니다.
- 단일 대규모 메타데이터 적재에서 적재 및 객체 구체화 중 발생하는 메모리 사용량 피크. 이 피크는 캐시 저장 여부를 확인하기 전에 발생합니다.
- 관리 대상 Catalog 소유자 외부에서 생성되어 시스템 테이블에 표시되지 않는 FE 내부 캐시

### 증상별 대응 {#symptom-reference}

| 증상 | 확인 단계 | 해석 | 조치 |
|---|---|---|---|
| FE 힙 사용량이 높고 예약량의 합계가 `external_meta_cache_max_weight`에 가까움 | 1단계 | 관리 대상 캐시의 사용량이 FE 전체 한도에 도달함 | FE 한도나 가장 큰 Catalog 한도를 낮추거나 FE 힙을 늘림 |
| FE 힙 사용량이 높지만 예약량의 합계는 낮음 | 1단계 | 할당량 적용 범위 밖에서 메모리 압박이 발생함 | 6단계를 따름 |
| Catalog 하나의 예약량이 해당 `meta.cache.max-weight`에 가깝거나 한 FE에서 훨씬 큼 | 2단계 | 해당 Catalog의 작업 집합이 배정된 몫을 초과함 | 힙에 여유가 있으면 Catalog 한도를 높이거나 해당 Catalog에 항목별 한도를 추가함 |
| `weight_reject_count`가 계속 증가하며 거부 이유가 `budget_exceeded`임 | 3단계 | 적재된 객체가 캐시에 남지 않아 이후 다시 적재됨 | 할당량을 늘리거나 할당량을 두고 경쟁하는 항목의 한도를 낮춤 |
| `weight_reject_count`가 계속 증가하며 거부 이유가 `entry_too_large`임 | 3단계 | 개별 객체가 항목 한도를 초과함 | 항목 한도를 높이거나 해당 객체를 캐시 없이 반환하도록 둠 |
| `weight_reject_count`가 계속 증가하며 거부 이유가 `incomplete_estimate`임 | 3단계 | 객체 크기를 신뢰할 수 있게 추정할 수 없어 항상 캐시 저장이 거부됨 | 할당량을 변경해도 해결되지 않으며, 캐시 없이도 쿼리는 성공함 |
| `estimated_weight`가 `max_weight`에 머물고 캐시 적중률이 낮음 | 3단계 | 항목이 할당량 안에서 캐시 데이터를 계속 교체함 | 항목 한도를 높이거나 TTL을 줄여 작업 집합을 축소함 |

<!-- Knowledge Type: Behavior Description -->
<!-- Applicable Scenarios: Limits of estimated memory accounting -->
## 유의 사항 {#caveats}

- `max-weight`는 캐시에 보관할 객체의 메모리 추정치를 기준으로 저장 여부를 결정하는 데 쓰이는 할당량입니다. 추정에는 데이터 구조별 상수와 페이로드 카운터를 사용하며 실행 중인 JVM의 정확한 메모리 배치를 모델링하지 않습니다. 따라서 추정치는 운영 체제에서 측정하는 RSS와 다르며 FE 힙 및 GC 모니터링을 대체할 수 없습니다.
- 캐시된 값은 캐시에서 제거되거나 만료되거나 무효화될 때까지 강한 참조로 유지됩니다. 작업 집합이 커질 때 메타데이터 캐시의 크기도 함께 커지는 것을 막으려면 할당량을 설정하세요.
- Catalog 클라이언트, FileIO 인스턴스, 스레드 풀과 같은 공유 런타임 인프라의 메모리는 어떤 항목에도 집계하지 않습니다.
- 여러 물리적 캐시가 하나의 `<entry>` 토큰을 공유하면 하나의 항목 한도도 공유합니다. 예를 들어 Iceberg의 `partition_view` 캐시 두 개와 ADBC의 `metadata` 캐시 세 개는 각각 하나의 한도를 공유합니다.
- 크기 추정이 불완전한 객체는 캐시에 저장되지 않습니다. 캐시 항목의 적중률이 낮고 `incomplete_estimate`로 인한 거부도 발생한다면 해당 객체 유형에는 캐싱 효과가 없습니다.
- 새로 제출하는 DDL에서는 인식되는 엔진에 대해 알 수 없는 `max-weight` 키를 지정한 속성을 엄격하게 거부합니다. 이전 버전이나 이후 버전에서 이미 저장한 알 수 없는 키는 허용하므로 업그레이드된 Catalog도 초기화할 수 있습니다.

<!-- Knowledge Type: Architecture Decision -->
<!-- Applicable Scenarios: Planning metadata-cache memory across Catalogs -->
## 권장 사항 {#best-practices}

1. 먼저 FE 전체 한도를 설정해 여러 Catalog의 사용량 합계가 무한정 늘어나지 않도록 하세요.
2. 하나의 FE를 공유하는 대규모 운영 Catalog에 Catalog별 한도를 추가하세요.
3. 사용량의 대부분을 차지하는 캐시 항목에만 항목별 한도를 설정하세요. 모든 항목에 개별 설정을 둘 필요는 없습니다.
4. 외부 메타데이터 캐시에 JVM 힙 대부분을 할당하는 대신, 쿼리 계획 수립과 다른 FE 캐시를 위한 힙 공간을 충분히 확보하세요.
5. `budget_exceeded`로 인해 캐시 저장이 거부된 뒤 동일한 객체가 반복해서 다시 적재되면 할당량을 늘리거나 할당량을 두고 경쟁하는 항목의 한도를 낮추세요.
6. FE마다 힙 크기가 다르면 백분율을 사용하고, 모든 FE에 같은 바이트 단위 한도가 필요하면 고정 크기를 사용하세요.
