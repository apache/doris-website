---
{
    "title": "변경 로그",
    "language": "ko",
    "description": "Doris 변경 로그는 행 단위의 삽입, 업데이트, 삭제를 기록합니다. 테이블 속성, TTL 보존 기간, 자동 정리, 지원하는 테이블 모델과 문제 해결 방법을 설명합니다.",
    "keywords": [
        "변경 로그",
        "Doris 변경 로그",
        "행 단위 변경 로그",
        "changelog.enable",
        "changelog.need_historical_value",
        "changelog.ttl_seconds",
        "변경 로그 TTL",
        "변경 전 이미지",
        "이전 값",
        "커밋 TSO",
        "__DORIS_CHANGELOG_OP__",
        "__DORIS_COMMIT_TSO_COL__",
        "changelog() 테이블 함수",
        "Merge-on-Write 변경 기록",
        "Duplicate Key 변경 기록",
        "경량 스키마 변경",
        "enable_mow_light_delete",
        "enable_feature_changelog",
        "변경 데이터 캡처",
        "Doris CDC",
        "뷰 증분 유지 관리",
        "IVM",
        "Not allowed to perform current operation on Table With changelog",
        "Only duplicate and mow table model support changelog"
    ]
}
---

<!-- Knowledge type: Feature description + Parameter reference -->
<!-- Use cases: Enabling row-level change recording on a table / Checking whether a table model is supported / Inspecting change records -->

변경 로그는 Doris 내부 테이블의 행 단위 변경 이력입니다. 변경 로그를 활성화하면 쓰기(삽입, 업데이트, 삭제)로 발생한 모든 행 단위 변경을 변경 전후의 값과 커밋 타임스탬프와 함께 영구 저장합니다. 변경 로그는 [테이블 스트림](table-stream), [증분 쿼리](incremental-query), [뷰 증분 유지 관리(IVM)](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view)의 데이터 소스입니다. [Flink Doris Connector](../../connection-integration/data-integration/flink-doris-connector/incremental-read)(커넥터 26.4.0 이상)를 통해 Flink에서도 변경 로그를 소비할 수 있습니다.

변경 기록은 기본적으로 하루 동안 보존됩니다. 예상되는 최대 소비 지연을 감당할 수 있도록 `changelog.ttl_seconds`를 설정합니다. 변경 기록이 만료되어도 기본 테이블의 데이터는 삭제되지 않습니다.

변경 로그는 클러스터 간 복제(CCR)에 쓰이는 binlog와 독립적으로 동작하며, 자체 `changelog.*` 속성과 활성화 설정을 사용합니다. 같은 테이블에서 두 기능을 동시에 활성화할 수 없습니다. [CCR binlog](#ccr-binlog)를 참조하세요.

:::caution 실험적 기능
이 기능은 5.0.0 버전부터 제공되는 실험적 기능입니다. FE 구성에 `enable_feature_changelog = true`를 설정해야 합니다.
:::

:::info row binlog에서 이름 변경
초기 개발 빌드에서는 이 기능을 "row binlog"라고 불렀으며, `"binlog.enable" = "true"`와 `"binlog.format" = "ROW"`를 설정해 활성화했습니다. 첫 릴리스 전에 이름이 변경 로그로 바뀌었습니다. 해당 빌드에서 이 방식으로 생성한 테이블은 더 이상 사용할 수 없습니다. 테이블을 삭제한 뒤 `"changelog.enable" = "true"`를 설정해 다시 생성하세요.
:::

## 사전 요구 사항 {#prerequisites}

<!-- Knowledge type: Environment requirements -->

- Doris 5.0.0 이상이 필요합니다.
- `enable_feature_changelog = true`를 FE의 `fe.conf`에 설정합니다. 동적 구성이 아니므로 FE를 재시작해야 합니다. 이 설정은 변경 로그가 활성화된 테이블, 커밋 타임스탬프(TSO) 할당, 테이블 스트림 소비를 제어합니다. `enable_feature_binlog`는 CCR binlog만 제어하므로 변경 로그에는 필요하지 않습니다.
- 자동 정리를 사용하려면 `enable_feature_changelog = true`를 BE의 `be.conf`에도 설정합니다. 동적 구성이 아니므로 BE를 재시작해야 합니다.
- Duplicate Key 테이블이나 클러스터 키가 없는 Unique Key Merge-on-Write(MoW) 테이블이 필요합니다. [지원 범위와 제한 사항](#supported-scope-and-limitations)을 참조하세요.
- 변경 로그는 테이블을 생성할 때만 활성화할 수 있으므로 생성 전에 사용 여부를 검토하세요.

## 기본 개념 {#basic-concepts}

<!-- Knowledge type: Concept description -->

| 개념 | 설명 |
|---|---|
| 변경 기록 | 기본 테이블에서 트랜잭션이 커밋될 때마다 변경된 행마다 기록이 하나 생성됩니다. 기록에는 작업 유형(삽입 / 업데이트 / 삭제)과 변경 후 값이 포함되며, 설정에 따라 변경 전 값(변경 전 이미지)도 포함됩니다. |
| 커밋 타임스탬프(TSO) | 쓰기 트랜잭션이 커밋될 때 FE에서 가져오는 전역 단조 증가 타임스탬프입니다. 물리적 시간 부분(밀리초)과 논리 카운터로 구성됩니다. 한 트랜잭션의 모든 변경은 동일한 TSO를 공유합니다. 테이블 스트림 오프셋과 `@incr` 시간 범위는 모두 TSO를 기준으로 합니다. |
| LSN | 트랜잭션 내에서 변경 기록의 시퀀스 번호입니다. TSO와 함께 변경 기록의 순서를 결정합니다. |

## 변경 로그 활성화 {#enabling-changelog}

<!-- Knowledge type: Operational steps + Configuration parameters -->

변경 로그는 `CREATE TABLE`의 테이블 속성으로만 활성화할 수 있습니다. 활성화한 뒤에는 비활성화할 수 없습니다.

```sql
CREATE TABLE orders (
    order_id BIGINT,
    status   VARCHAR(16),
    amount   DECIMAL(10, 2)
)
UNIQUE KEY(order_id)
DISTRIBUTED BY HASH(order_id) BUCKETS 8
PROPERTIES (
    "enable_unique_key_merge_on_write" = "true",
    "changelog.enable" = "true",
    "changelog.need_historical_value" = "true",
    "changelog.ttl_seconds" = "86400"
);
```

`binlog.*` 속성(`binlog.enable`, `binlog.ttl_seconds` 등)은 CCR binlog를 구성하는 데 사용됩니다. 자세한 내용은 [CCR binlog](#ccr-binlog)를 참조하세요.

### 속성 {#properties}

| 속성 | 값 | 기본값 | 생성 후 변경 가능 | 설명 |
|---|---|---|---|---|
| `changelog.enable` | `true` / `false` | `false` | 아니요 | 변경 로그를 활성화할지 지정합니다. `CREATE TABLE`에서만 설정하거나 데이터베이스의 기본값을 상속받을 수 있습니다. [데이터베이스 기본값](#database-default)을 참조하세요. |
| `changelog.need_historical_value` | `true` / `false` | `false` | 아니요 | 변경 전 값(변경 전 이미지)을 기록할지 지정합니다. 변경 로그가 활성화되어 있어야 합니다. Unique Key MoW 테이블에서만 `true`로 설정할 수 있습니다. `min_delta` / `detail` 테이블 스트림, `MIN_DELTA` 증분 쿼리, 업데이트나 삭제를 처리해야 하는 IVM에는 이 속성이 필요합니다. |
| `changelog.ttl_seconds` | 양의 정수(초) | `86400`(하루) | 예 | 변경 기록의 보존 기간입니다. 변경 로그가 활성화되어 있어야 합니다. 만료된 기록은 증분 읽기에서 제외되며 백그라운드 컴팩션으로 정리됩니다. `0`과 음수는 허용되지 않습니다. [보존과 정리](#retention-and-cleanup)를 참조하세요. |

### 변경할 수 없는 속성 {#changing-immutable-properties}

기존 테이블에서는 `changelog.enable`과 `changelog.need_historical_value`를 변경할 수 없습니다. 따라서 기존 테이블에서 변경 로그를 새로 활성화하거나 비활성화할 수 없습니다. 이러한 변경을 시도하면 즉시 실패합니다.

```sql
ALTER TABLE orders SET ("changelog.enable" = "false");
-- ERROR: not support change changelog.enable from true to false

ALTER TABLE orders SET ("changelog.need_historical_value" = "false");
-- ERROR: not support change changelog.need_historical_value from true to false

ALTER TABLE t_without_changelog SET ("changelog.enable" = "true");
-- ERROR: not support change changelog.enable from false to true
```

변경 로그가 없는 기존 테이블에 변경 로그를 적용하려면 변경 로그를 활성화한 새 테이블을 생성하고 데이터를 적재한 뒤, [`ALTER TABLE ... REPLACE WITH TABLE`](../../sql-manual/sql-statements/table-and-view/table/ALTER-TABLE-REPLACE)로 두 테이블을 원자적으로 교체합니다.

### 속성 확인 {#viewing-the-properties}

`SHOW CREATE TABLE`은 변경 로그가 활성화된 테이블의 `changelog.*` 속성을 표시합니다.

```sql
SHOW CREATE TABLE orders\G
```

```text
...
"changelog.enable" = "true",
"changelog.ttl_seconds" = "86400",
"changelog.need_historical_value" = "true",
...
```

### 데이터베이스 기본값 {#database-default}

데이터베이스에서 새로 생성하는 테이블에 변경 로그를 기본으로 활성화할 수 있습니다.

```sql
CREATE DATABASE changelog_db PROPERTIES ("changelog.enable" = "true");
```

이후 `changelog_db`에서 생성하는 테이블은 `"changelog.enable" = "false"`를 설정하지 않으면 변경 로그를 활성화합니다. 테이블에 자체 값이 없으면 데이터베이스의 `changelog.ttl_seconds`와 `changelog.need_historical_value`를 사용합니다. 이러한 데이터베이스에서 Aggregate Key 테이블처럼 변경 로그를 지원하지 않는 모델의 테이블을 생성할 때는 `"changelog.enable" = "false"`를 설정해야 합니다. `ALTER DATABASE ... SET PROPERTIES`로 바꾼 기본값은 이후에 생성하는 테이블에만 적용됩니다.

변경 로그를 기본으로 활성화하는 데이터베이스에서 변경 로그가 없는 테이블에 `SHOW CREATE TABLE`을 실행하면 `"changelog.enable" = "false"`가 표시됩니다. 따라서 `CREATE TABLE ... LIKE`를 사용하거나 해당 출력에서 복사한 구문을 실행해도 변경 로그가 없는 테이블이 생성됩니다.

## 지원 범위와 제한 사항 {#supported-scope-and-limitations}

<!-- Knowledge type: Support matrix -->
<!-- Use cases: Checking table model / column type support before creating the table -->

### 테이블 모델 {#table-models}

| 테이블 모델 | 지원 여부 | 참고 |
|---|---|---|
| Duplicate Key | 예 | 삽입된 행만 기록합니다. `changelog.need_historical_value = true`를 설정하면 `Duplicate table model don't support record historical value` 오류가 발생합니다. |
| Unique Key, Merge-on-Write | 예 | 삽입, 업데이트, 삭제를 기록하며 변경 전 이미지 기록을 활성화할 수 있습니다. **클러스터 키가 있는 테이블은 지원하지 않으며** `Unique merge-on-write tables with cluster keys do not support changelog` 오류가 발생합니다. |
| Unique Key, Merge-on-Read | 아니요 | `Only duplicate and mow table model support changelog` 오류가 발생합니다. |
| Aggregate Key | 아니요 | 위와 동일합니다. |

### 컬럼 유형 {#column-types}

| 제한 사항 | 참고 |
|---|---|
| 자동 증가 컬럼 | 지원하지 않습니다. `CREATE TABLE`과 `ADD COLUMN` 모두 자동 증가 컬럼을 거부합니다. |

VARIANT 컬럼은 지원합니다. VARIANT 컬럼이 있는 테이블의 변경 로그를 읽는 구문에서는 VARIANT 하위 경로에 `SEARCH` 또는 `MATCH`를 사용할 수 없습니다. 이 제한은 같은 구문에 있는 다른 테이블에도 적용됩니다.

### 배포 모드 {#deployment-modes}

스토리지·컴퓨팅 통합 모드와 컴퓨팅·스토리지 분리 모드 모두에서 변경 로그를 활성화할 수 있습니다.

### 쓰기 방식 {#write-methods}

모든 쓰기 방식(`INSERT`, `UPDATE`, `DELETE`, Stream Load, Broker Load, Routine Load, Flink / Spark 커넥터 등)으로 발생한 변경을 기록합니다. 부분 컬럼 업데이트와 유연한 부분 컬럼 업데이트도 포함됩니다.

### 임시 테이블 {#temporary-tables}

임시 테이블에는 변경 로그가 없습니다. 임시 테이블에 `"changelog.enable" = "true"`를 설정하면 `Cannot create temporary table with changelog enable` 오류가 발생합니다. 임시 테이블에는 데이터베이스의 변경 로그 기본값도 적용되지 않습니다.

### CCR binlog {#ccr-binlog}

변경 로그와 클러스터 간 복제(CCR)에 쓰이는 binlog는 함께 사용할 수 없습니다.

- 한 테이블에 `"binlog.enable" = "true"`와 `"changelog.enable" = "true"`를 동시에 설정할 수 없습니다. 변경 로그가 활성화된 테이블의 `binlog.*` 속성도 변경할 수 없습니다.
- CCR binlog가 활성화된 데이터베이스에는 변경 로그가 있는 테이블을 생성하거나 복구할 수 없습니다. 변경 로그가 있는 테이블을 포함하는 데이터베이스에서도 CCR binlog를 활성화할 수 없습니다.
- 한 데이터베이스에서 두 기능을 동시에 활성화할 수 없습니다.

변경 로그가 있는 테이블은 백업과 복원도 지원하지 않습니다.

## 변경 기록 모델 {#change-record-model}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Understanding which change records each write operation produces -->

### 작업 유형과 숨겨진 컬럼 {#operation-types-and-hidden-columns}

각 변경 기록에는 기본 테이블에서 보이는 모든 컬럼의 변경 후 값과 다음의 숨겨진 컬럼이 포함됩니다.

| 숨겨진 컬럼 | 유형 | 설명 |
|---|---|---|
| `__DORIS_CHANGELOG_OP__` | BIGINT | 작업 유형입니다. `changelog()` 테이블 함수가 반환하는 원시 기록에서 `0`은 삽입, `1`은 업데이트, `2`는 삭제입니다. `@incr` 증분 쿼리에서는 업데이트가 두 행으로 나뉘며, `0`은 삽입, `1`은 삭제, `2`는 업데이트 전, `3`은 업데이트 후를 나타냅니다. |
| `__DORIS_CHANGELOG_TSO__` | BIGINT | 커밋 타임스탬프 |
| `__DORIS_CHANGELOG_LSN__` | BIGINT | 트랜잭션 내 시퀀스 번호 |
| `__DORIS_CHANGELOG_BEFORE_<column>__` | 원래 컬럼과 동일 | 변경 전 값입니다. 키 컬럼이 아닌 컬럼마다 하나씩 있으며, `changelog.need_historical_value = true`인 경우에만 존재합니다. |

기본 테이블 자체에도 숨겨진 컬럼 `__DORIS_COMMIT_TSO_COL__`이 추가됩니다. 이 컬럼은 각 행의 가장 최근 쓰기에 대한 커밋 타임스탬프를 저장합니다. `SET show_hidden_columns = true`를 실행한 뒤 직접 조회할 수 있습니다.

```sql
SET show_hidden_columns = true;
SELECT order_id, status, __DORIS_COMMIT_TSO_COL__ FROM orders;
```

### Duplicate Key 테이블 {#duplicate-key-tables}

Duplicate Key 테이블에는 삽입 작업만 있습니다. 모든 쓰기의 각 행은 삽입 기록으로 남으며, 같은 키를 가진 행은 병합되지 않습니다.

Duplicate Key 테이블에서 `DELETE FROM ... WHERE ...`를 실행하면 삭제 조건식으로 행을 표시하며 **변경 기록을 생성하지 않습니다**. 테이블 스트림이나 `@incr`를 사용하는 다운스트림 소비자는 이러한 삭제를 확인할 수 없습니다. 삭제를 다운스트림으로 전달해야 한다면 Unique Key MoW 테이블을 사용하세요.

### Unique Key MoW 테이블 {#unique-key-mow-tables}

| 쓰기 작업 | 기록 방식 |
|---|---|
| 존재하지 않는 키 쓰기 | 삽입 기록 하나를 남깁니다. |
| 이미 존재하는 키 쓰기(같은 키로 `INSERT`, `UPDATE`, 부분 컬럼 업데이트) | 업데이트 후의 전체 행을 담은 업데이트 기록 하나를 남깁니다. 변경 전 이미지 기록을 활성화했다면 업데이트 전 값도 포함합니다. |
| 기존 키 삭제(`DELETE`, 삭제 표시를 지정한 데이터 적재) | 삭제 기록 하나를 남깁니다. 변경 전 이미지 기록을 활성화했다면 삭제 전 값을 담고, 그 외에는 키 컬럼에만 값이 있습니다. |
| 키를 삭제한 뒤 같은 키 다시 쓰기 | 삽입 기록 하나를 남깁니다. 이전 버전에는 유효한 행 대신 삭제 마커가 있습니다. |
| 현재 보이는 행의 시퀀스 컬럼 값보다 작은 값 쓰기 | 쓰기가 폐기되며 변경 기록이 생성되지 않습니다. |

MoW 테이블에서 `DELETE`는 기본적으로 삭제 마커를 쓰는 방식으로 동작하므로 삭제 기록을 생성합니다. 테이블 속성 `enable_mow_light_delete`가 `true`이면 `DELETE`는 삭제 조건식을 사용하며, Duplicate Key 테이블에서와 마찬가지로 변경 기록을 생성하지 않습니다. 변경 로그가 있는 테이블에서는 이 속성을 기본값 `false`로 유지하세요.

부분 컬럼 업데이트에서는 병합된 전체 행을 기록합니다. 유연한 부분 컬럼 업데이트(`unique_key_update_mode = UPDATE_FLEXIBLE_COLUMNS`)에서는 한 배치에서 키를 삭제한 뒤 같은 키를 쓰면 업데이트 기록 하나가 생성됩니다. 변경 전 이미지는 삭제되기 전의 행이고, 변경 후 이미지는 새로 쓴 행입니다. 새로 쓴 행에서 값을 제공하지 않은 컬럼에는 이전 값 대신 기본값이나 NULL이 들어갑니다.

다음 예시는 변경 전 이미지 기록을 활성화한 MoW 테이블의 원시 변경 기록을 보여 줍니다.

```sql
INSERT INTO orders VALUES (1, 'created', 100.00);
INSERT INTO orders VALUES (1, 'paid', 100.00);
DELETE FROM orders WHERE order_id = 1;
INSERT INTO orders VALUES (1, 'created', 150.00);

SELECT __DORIS_CHANGELOG_OP__ AS op, order_id, status, amount,
       __DORIS_CHANGELOG_BEFORE_status__ AS before_status,
       __DORIS_CHANGELOG_BEFORE_amount__ AS before_amount
FROM changelog("table" = "orders")
ORDER BY __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__;
```

```text
+------+----------+---------+--------+---------------+---------------+
| op   | order_id | status  | amount | before_status | before_amount |
+------+----------+---------+--------+---------------+---------------+
|    0 |        1 | created | 100.00 | NULL          |          NULL |
|    1 |        1 | paid    | 100.00 | created       |        100.00 |
|    2 |        1 | paid    | 100.00 | paid          |        100.00 |
|    0 |        1 | created | 150.00 | NULL          |          NULL |
+------+----------+---------+--------+---------------+---------------+
```

## DDL 제한 사항 {#ddl-restrictions}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Checking which ALTER TABLE operations remain available with changelog enabled -->

변경 로그가 활성화된 테이블에서는 다음 `ALTER TABLE` 작업만 허용됩니다.

| 허용되는 작업 | 참고 |
|---|---|
| `ADD COLUMN` / `DROP COLUMN` | 경량 스키마 변경으로만 허용됩니다. 테이블의 `light_schema_change`가 활성화되어 있어야 하며, 기본적으로 활성화되어 있습니다. 새 컬럼은 변경 기록에 자동으로 추가됩니다. |
| `CREATE INDEX` / `DROP INDEX` | 경량 인덱스 변경만 허용됩니다. |
| `ADD ROLLUP` / `DROP ROLLUP` / `RENAME ROLLUP` | |
| 파티션 작업 `ADD PARTITION`, `DROP PARTITION`, `MODIFY PARTITION`, `RENAME PARTITION`, `REPLACE PARTITION` | |
| 테이블 이름 변경(`RENAME`), `REPLACE WITH TABLE` | |
| 테이블 또는 컬럼 주석 변경 | |
| 버킷 구성 변경 | |
| 테이블 속성 변경 | `bloom_filter_columns` / `bloom_filter_fpp` 제외 |
| `ENABLE FEATURE`(`SEQUENCE_LOAD` 등) | 내부적으로 `ADD COLUMN`으로 변환됩니다. |

그 밖의 작업을 실행하면 `Not allowed to perform current operation on Table With changelog` 오류가 발생합니다. 대표적인 작업은 다음과 같습니다.

- `MODIFY COLUMN`(컬럼 유형이나 위치 변경 등)
- `RENAME COLUMN`
- `ORDER BY`(컬럼 순서 변경)
- `BUILD INDEX`
- 블룸 필터 속성 변경

변경 로그가 있는 테이블에서도 `TRUNCATE TABLE`은 평소와 같이 동작합니다. 이 테이블은 백업과 복원을 지원하지 않습니다. 기본 테이블의 스키마 및 파티션 변경이 기존 테이블 스트림에 미치는 영향은 [테이블 스트림 고급 사용법](table-stream-advanced#effect-of-base-table-changes)을 참조하세요.

## 보존과 정리 {#retention-and-cleanup}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Setting retention / Handling expired offsets / Capacity planning -->

Doris 5.0.0부터 `changelog.ttl_seconds`는 스토리지·컴퓨팅 통합 모드와 컴퓨팅·스토리지 분리 모드 모두에서 변경 로그의 보존 기간을 제어합니다. 현재 마스터 FE의 TSO를 기준으로 커밋 TSO의 물리적 시간을 비교합니다. 커밋 시각이 기준 시각에서 TTL을 뺀 시점과 같거나 그보다 이른 기록은 만료됩니다. 테이블에 새 쓰기가 없어도 보존 시간 범위는 계속 이동합니다.

### 보존 기간 설정 {#configuring-retention}

기본 TTL은 `86400`초(하루)입니다. 데이터베이스에 `changelog.ttl_seconds`가 설정되어 있으면, 변경 로그가 있는 새 테이블은 자체 속성으로 값을 재정의하지 않는 한 이 설정을 상속합니다. 데이터베이스 설정을 변경해도 기존 테이블에는 영향이 없습니다. `CREATE TABLE ... LIKE`는 원본 테이블의 TTL을 복사합니다.

위에서 생성한 `orders` 테이블의 변경을 일주일 동안 보존하려면 다음 구문을 실행합니다.

```sql
ALTER TABLE orders SET ("changelog.ttl_seconds" = "604800");
```

구문이 성공하면 `SHOW CREATE TABLE orders`의 출력에 다음 내용이 포함됩니다.

```text
"changelog.ttl_seconds" = "604800"
```

TTL은 `0`보다 커야 합니다. `0`과 `-1`로는 만료를 비활성화할 수 없습니다. TTL을 줄이면 기존 기록이 즉시 만료될 수 있습니다. TTL을 늘리면 물리적으로 남아 있는 기록을 다시 읽을 수 있지만, 이미 정리된 기록은 복구할 수 없습니다. `ALTER TABLE`이 파티션에 설정을 반영하는 도중 실패하면 더 짧은 TTL이 이미 적용되었을 수 있습니다. `SHOW CREATE TABLE`로 확인하고 같은 구문을 다시 실행해 변경을 완료하세요.

### 읽기에 미치는 영향 {#effect-on-reads}

증분 읽기는 물리적 정리가 끝나기 전이라도 구문의 실행 계획을 세울 때 보존 시간 범위를 적용합니다. 구문마다 기준 TSO 하나를 사용하며, 새 구문을 실행할 때마다 보존 시간 범위를 다시 계산합니다.

| 읽기 방식 | 요청한 시작 시점이 만료된 경우의 동작 |
|---|---|
| `@incr`에서 `startTimestamp`를 생략 | `MIN_DELTA` 모드에서도 보존된 변경만 읽습니다. |
| `@incr`에서 `incrementType = MIN_DELTA`와 `startTimestamp`를 명시 | 불완전한 순변경을 반환하지 않도록 `Changelog offset has expired according to changelog.ttl_seconds` 오류가 발생합니다. |
| `@incr`에서 `incrementType = DETAIL` 또는 `APPEND_ONLY`를 지정 | 실제 시작점을 보존된 첫 TSO로 이동하고 요청한 시간 범위에서 보존된 부분만 반환합니다. |
| `type = min_delta`인 테이블 스트림 | 파티션의 소비 오프셋이 만료되었으면 같은 오류가 발생합니다. |
| `type = detail` 또는 `append_only`인 테이블 스트림 | 만료된 변경을 건너뛰고 보존된 첫 TSO부터 읽습니다. |
| MoW 스냅샷 읽기(`FOR TIME AS OF`, `FOR VERSION AS OF` 또는 스트림의 `@snapshot()`) | 재구성에 변경 로그가 필요한 경우, 대상 스냅샷이 만료되었으면 같은 오류가 발생합니다. 해당 스냅샷의 변경 전 이미지를 보존 시간 범위에서 더 이상 가져올 수 없기 때문입니다. |
| `changelog()` 테이블 함수 | TTL 필터를 적용하지 않습니다. 물리적 정리로 제거되기 전까지는 만료된 원시 기록이 표시될 수 있습니다. |

만료 여부는 소비 진행 상황과 무관합니다. `IS_STALE` / `STALE_REASON`이 스트림을 여전히 사용할 수 있다고 표시하더라도 보존 시간 범위 내에 변경을 소비하세요. 현재 구현에서 이 필드들은 TTL 만료 여부를 표시하지 않습니다. 필요한 변경이 만료되면 전체 스냅샷에서 다운스트림 데이터를 다시 구성합니다. 테이블 스트림의 경우 [재설정 절차](table-stream-advanced#reset-reset)에 따라 다운스트림에 데이터를 다시 적재하고 오프셋을 이동하세요. IVM의 내부 스트림은 [구체화된 뷰 새로 고침 작업](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view#internal-table-streams)으로 관리합니다.

### 변경이 만료되어도 기본 데이터가 유지되는 예시 {#example-expired-changes-with-base-data-preserved}

`CREATE`와 `LOAD` 권한이 있고 쿼리에 필요한 `SELECT` 권한도 있는 기존 데이터베이스에서 이 예시를 실행합니다.

```sql
CREATE TABLE changelog_ttl_demo (id INT, value INT)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "changelog.enable" = "true",
    "changelog.ttl_seconds" = "30"
);

INSERT INTO changelog_ttl_demo VALUES (1, 10);

SELECT COUNT(*) AS change_count
FROM changelog_ttl_demo@incr("incrementType" = "DETAIL");
```

삽입 직후에는 쿼리가 다음 결과를 반환합니다.

```text
+--------------+
| change_count |
+--------------+
|            1 |
+--------------+
```

30초보다 오래 기다린 뒤 증분 쿼리를 다시 실행합니다.

```sql
SELECT COUNT(*) AS change_count
FROM changelog_ttl_demo@incr("incrementType" = "DETAIL");
```

```text
+--------------+
| change_count |
+--------------+
|            0 |
+--------------+
```

기본 테이블의 행은 그대로 남아 있습니다.

```sql
SELECT id, value FROM changelog_ttl_demo;
```

```text
+------+-------+
| id   | value |
+------+-------+
|    1 |    10 |
+------+-------+
```

### 물리적 정리와 용량 계획 {#physical-cleanup-and-capacity-planning}

백그라운드 컴팩션은 유휴 테이블에서도 모든 기록이 만료된 변경 로그 Rowset의 공간을 회수합니다. 만료되지 않은 기록이 들어 있는 Rowset은 모든 기록이 만료될 때까지 보존됩니다. 정리 과정에서도 기본 테이블 데이터와 버전의 연속성은 유지됩니다. 스토리지 공간은 비동기적으로 회수되므로 TTL은 파일 삭제 기한이나 엄격한 스토리지 용량 제한으로 작동하지 않습니다.

자동 정리를 사용하려면 BE에서 `enable_feature_changelog = true`를 설정하고 자동 컴팩션을 활성화해야 합니다. BE 구성이나 테이블 속성에 `disable_auto_compaction = true`를 설정하면 자동 정리가 일시 중지되지만 증분 읽기는 여전히 만료된 기록을 제외합니다. BE를 재시작하면 정리 작업은 마스터 FE의 하트비트에서 유효한 기준 TSO를 받을 때까지 대기합니다.

변경 로그 보존은 시간으로만 제한되며 용량이나 기록 수에는 제한이 없습니다. 쓰기량, TTL, 정리 지연을 고려해 스토리지 공간을 확보하세요. 변경 전 이미지 기록을 활성화한 MoW 테이블에서는 업데이트할 때마다 이전 값의 사본이 추가로 저장됩니다. 최대 소비 지연, 새로 고침 주기, 예상 중단 시간보다 TTL을 길게 설정하고 복구 시간도 확보하세요.

## 쓰기 오버헤드 {#write-overhead}

<!-- Knowledge type: Performance notes -->
<!-- Use cases: Evaluating load throughput before going to production -->

변경 로그를 활성화하면 쓰기 작업마다 변경 기록을 추가로 생성해 영구 저장합니다. MoW 테이블에서 업데이트나 삭제를 수행할 때는 변경 전 이미지를 만들기 위해 이전 값도 읽습니다. 데이터 적재 처리량이 눈에 띄게 감소하며, 감소 폭은 테이블 스키마와 업데이트 비율에 따라 달라집니다.

- 증분 소비가 필요한 테이블에서만 활성화하세요.
- 운영 환경에 적용하기 전에 실제와 비슷한 쓰기 워크로드로 처리량 변화를 평가하세요.
- `changelog.need_historical_value`는 변경 전 값이 필요할 때만 활성화하세요. 예를 들어 `append_only`로 소비하거나 최신 값만 중요하다면 이 속성을 활성화할 필요가 없습니다.

## changelog() 테이블 함수로 문제 해결 {#troubleshooting-with-the-changelog-table-function}

<!-- Knowledge type: Troubleshooting -->
<!-- Use cases: Confirming whether a write produced the expected changes / Inspecting the change history of a key -->

`changelog()` 테이블 함수는 테이블의 원시 변경 기록을 반환합니다. 쓰기 작업이 예상한 변경을 기록했는지 확인하거나 특정 키의 변경 이력을 살펴볼 때 사용할 수 있습니다.

:::caution
`changelog()`는 주로 내부 디버깅에 쓰이며 운영 데이터 파이프라인에서는 사용을 권장하지 않습니다. 출력 형식과 매개변수는 버전에 따라 변경될 수 있습니다. 실제 증분 소비에는 [테이블 스트림](table-stream)이나 [`@incr`](incremental-query)를 사용하세요.
:::

```sql
SELECT __DORIS_CHANGELOG_OP__, __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__,
       order_id, status, amount
FROM changelog(
    "db" = "demo",
    "table" = "orders",
    "partition" = "p20260914"
)
WHERE order_id = 1
ORDER BY __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__;
```

| 매개변수 | 필수 여부 | 설명 |
|---|---|---|
| `table` | 예 | 테이블 이름 |
| `db` | 아니요 | 데이터베이스 이름입니다. 기본값은 현재 데이터베이스입니다. |
| `partition` | 아니요 | 쉼표로 구분한 파티션 이름입니다. 기본값은 모든 파티션입니다. |
| `tablet` | 아니요 | 쉼표로 구분한 태블릿 ID입니다. 기본값은 모든 태블릿입니다. |

`changelog()`는 변경을 병합하거나 TTL로 필터링하지 않고 저장된 원시 기록을 읽습니다. `__DORIS_CHANGELOG_OP__`는 원시 인코딩을 사용하며 `0`은 삽입, `1`은 업데이트, `2`는 삭제입니다. 물리적 정리가 끝날 때까지는 만료된 기록도 이 함수로 볼 수 있습니다. `changelog.need_historical_value = true`인 테이블에서 `SELECT *`로 `changelog()`의 결과를 읽으면 변경 전 이미지 컬럼도 반환됩니다. 이러한 컬럼의 이름은 예약 접두사 `__DORIS_`로 시작합니다. `changelog()`를 기반으로 뷰, CTAS 테이블 또는 구체화된 뷰를 정의하려면 컬럼을 명시하고 숨겨진 컬럼과 변경 전 이미지 컬럼에 별칭을 지정하세요. 전체 구문은 [CHANGELOG 테이블 함수](../../sql-manual/sql-functions/table-valued-functions/changelog)를 참조하세요.

## 자주 발생하는 오류 {#common-errors}

<!-- Knowledge type: Troubleshooting -->

| 오류 메시지 | 원인 | 조치 |
|---|---|---|
| `Property binlog.format is no longer supported, use "changelog.enable" = "true" to enable changelog, or remove it for CCR binlog` | 구문이 초기 개발 빌드에서 변경 로그를 활성화하는 데 쓰였던 `binlog.format`을 사용합니다. | `"changelog.enable" = "true"`로 변경 로그를 활성화하세요. CCR binlog를 사용하려면 해당 속성을 제거하세요. |
| `Property binlog.need_historical_value is no longer supported, use changelog.need_historical_value instead` | 구문이 초기 개발 빌드의 속성 이름을 사용합니다. | `changelog.need_historical_value`를 사용하세요. |
| `Table <db>.<table> was created with "binlog.format" = "ROW", which is no longer supported; drop the table and create it again with "changelog.enable" = "true"` | 초기 개발 빌드에서 생성된 테이블입니다. | 테이블을 삭제한 뒤 `"changelog.enable" = "true"`를 설정해 다시 생성하세요. |
| `Cannot create table <table> with changelog when enable_feature_changelog=false` | FE에서 변경 로그가 활성화되어 있지 않습니다. | `enable_feature_changelog = true`를 `fe.conf`에 설정하고 FE를 재시작하세요. |
| `changelog.ttl_seconds must be greater than 0` | TTL이 `0`이거나 음수입니다. | 초 단위의 양의 정수를 설정하세요. 기본값은 `86400`입니다. |
| `Changelog offset has expired according to changelog.ttl_seconds` | `MIN_DELTA`의 시작 시점이나 MoW 스냅샷이 보존 시간 범위를 벗어났습니다. | 전체 스냅샷에서 다운스트림 데이터를 다시 구성하고 소비 위치를 다시 맞추세요. [읽기에 미치는 영향](#effect-on-reads)을 참조하세요. |
| `not support change changelog.enable from false to true` | `ALTER TABLE`로 기존 테이블에서 변경 로그를 활성화하려고 했습니다. | 변경 로그는 테이블을 생성할 때만 활성화할 수 있습니다. 변경 로그를 활성화한 새 테이블을 생성하고 데이터를 적재한 뒤 `ALTER TABLE ... REPLACE WITH TABLE`로 두 테이블을 교체하세요. |
| `not support change changelog.enable from true to false` | 변경 로그가 활성화된 테이블에 `changelog.enable = false`를 설정했습니다. | 변경 로그는 활성화한 뒤에는 비활성화할 수 없습니다. |
| `not support change changelog.need_historical_value from true to false` | `changelog.need_historical_value`를 변경했습니다. | 이 속성은 테이블을 생성한 뒤에는 변경할 수 없습니다. |
| `Property <property> requires "changelog.enable" = "true"` | 변경 로그를 활성화하지 않은 테이블에 `changelog.ttl_seconds` 또는 `changelog.need_historical_value`를 `CREATE TABLE`에서 설정했습니다. | 테이블에서 변경 로그를 활성화하거나 해당 속성을 제거하세요. |
| `changelog.ttl_seconds can not be set because changelog is not enabled for table: <table>` | `ALTER TABLE`로 변경 로그가 없는 테이블에 `changelog.ttl_seconds`를 설정했습니다. | 변경 로그가 있는 테이블에만 변경 로그 보존 기간을 설정할 수 있습니다. |
| `Duplicate table model don't support record historical value` | Duplicate Key 테이블에 `changelog.need_historical_value = true`를 설정했습니다. | Duplicate Key 테이블에는 변경 전 이미지가 없습니다. 해당 속성을 제거하세요. 변경 전 이미지가 필요하면 Unique Key MoW 테이블을 사용하세요. |
| `Unique merge-on-write tables with cluster keys do not support changelog` | MoW 테이블에 클러스터 키가 있습니다. | 클러스터 키 없이 테이블을 생성하세요. |
| `Only duplicate and mow table model support changelog` | 테이블 모델이 Aggregate Key 또는 Unique Key Merge-on-Read입니다. | Duplicate Key 또는 Unique Key MoW 테이블을 사용하세요. 변경 로그를 기본으로 활성화하는 데이터베이스에서 지원되지 않는 모델의 테이블을 생성하려면 `"changelog.enable" = "false"`를 설정하세요. |
| `Table <table> can not enable both binlog and changelog` | `CREATE TABLE`에서 `binlog.enable`과 `changelog.enable`을 모두 `true`로 설정했습니다. | 둘 중 하나를 선택하세요. [CCR binlog](#ccr-binlog)를 참조하세요. |
| `Can not create table <table> with changelog in database <db> because the database enables binlog` | 데이터베이스에서 CCR binlog가 활성화되어 있습니다. | CCR binlog가 비활성화된 데이터베이스에서 테이블을 생성하세요. |
| `Cannot create temporary table with changelog enable` | 임시 테이블에 `"changelog.enable" = "true"`를 설정했습니다. | 임시 테이블은 변경 로그를 사용할 수 없습니다. |
| `Not allowed to perform current operation on Table With changelog` | `MODIFY COLUMN`, `RENAME COLUMN`, `ORDER BY`, `BUILD INDEX`, 블룸 필터 속성 변경 등 허용되지 않는 DDL 작업을 실행했습니다. | [DDL 제한 사항](#ddl-restrictions)에서 허용되는 작업 목록을 확인하세요. |
