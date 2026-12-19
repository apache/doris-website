---
{
    "title": "MySQL 스키마 변경 동기화",
    "language": "ko",
    "sidebar_label": "스키마 변경 동기화",
    "description": "MySQL CDC 테이블 자동 생성 동기화에서 스키마 변경 동기화를 제어하는 설정과 지원되는 변경을 설명합니다. 설정값인 evolve와 ignore, 기본값과 설정 방법, 지원되지 않는 변경이 감지되었을 때 작업이 일시 중지되는 동작, 대상 테이블을 확인하고 작업을 수동으로 재개하는 절차와 제약 사항을 다룹니다.",
    "keywords": [
        "MySQL 스키마 변경",
        "MySQL CDC",
        "테이블 자동 생성 동기화",
        "지속적 데이터 적재",
        "스트리밍 작업",
        "ADD COLUMN",
        "DROP COLUMN"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능이며, Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Concept -->
<!-- Applicable scenario: Upstream schema changes during MySQL Auto Table Creation Sync -->

MySQL 스키마 변경 동기화는 지속적 데이터 적재 중에 업스트림 MySQL의 열 변경 사항을 Doris에 자동으로 적용합니다. 이 기능은 [테이블 자동 생성을 사용하는 MySQL CDC](./continuous-load-mysql-database.md)에만 적용됩니다. [SQL 매핑을 사용하는 MySQL CDC](./continuous-load-mysql-table.md)에서는 지원되지 않습니다.

## 지원되는 스키마 변경 {#supported-schema-changes}

자동 동기화는 기본적으로 활성화되어 있으며(`schema_change_behavior=evolve`), 다음 변경을 지원합니다.

| MySQL 변경 | Doris 동작 |
| --- | --- |
| 열 추가(`ADD COLUMN`) | 같은 이름의 열을 자동으로 추가합니다. 데이터 타입은 [MySQL 데이터 타입 매핑](./data-type-mapping-mysql.md)을 따르며, 열 주석도 복사합니다. |
| 열 삭제(`DROP COLUMN`) | 같은 이름의 열을 자동으로 삭제합니다. |
| `CHANGE COLUMN`, `MODIFY COLUMN`, `RENAME COLUMN` | 수동으로 처리할 수 있도록 작업을 일시 중지합니다. 이러한 작업으로 기본값, NULL 허용 여부 또는 주석을 변경하는 경우에도 작업을 일시 중지합니다. |
| 기본 키 변경 | 수동으로 처리할 수 있도록 작업을 일시 중지합니다. |
| 인덱스, 파티션, 테이블 이름 등 테이블 수준의 작업 | 동기화되지 않습니다. `TRUNCATE`와 `DROP TABLE`을 실행해도 Doris 테이블의 데이터가 비워지거나 테이블이 삭제되지 않습니다. |

열을 추가할 때 기본값과 `NOT NULL` 제약 조건은 복사되지 않으며, Doris의 기존 행에 새 열의 값을 채우지도 않습니다. `FIRST`와 `AFTER`로 지정한 열 위치는 동기화되지 않습니다. 새 열은 대상 테이블의 맨 끝에 추가됩니다.

4.1.6 / 4.2.0부터는 위 표에 나열된 변경 중 지원되지 않는 변경을 감지하면 작업이 일시 중지됩니다. Doris 4.1.5에서는 지원되지 않는 변경을 건너뜁니다. 작업은 계속 실행되고 Doris 테이블은 변경되지 않습니다. 4.1.5에서 이러한 변경을 적용하기 전에 먼저 작업을 일시 중지하고 Doris 테이블을 수동으로 변경하세요. 두 스키마가 서로 호환되는지 확인한 후 작업을 재개하세요.

## 스키마 변경 동작 설정 {#configure-schema-change-behavior}

4.1.6 / 4.2.0부터는 `schema_change_behavior`를 `FROM MYSQL (...)` 절에서 설정할 수 있습니다. 이 문자열 파라미터는 선택 사항이며, 값은 대소문자를 구분하지 않습니다. 기본값은 `evolve`입니다.

| 값 | 동작 및 사용 사례 |
| --- | --- |
| `evolve` | Doris가 지원되는 열 변경을 자동으로 동기화합니다. 지원되지 않는 열 변경이나 기본 키 변경이 감지되면 작업이 일시 중지됩니다. [복구 절차](#recovery-after-an-unsupported-change)에 따라 처리하세요. |
| `ignore` | Doris 테이블 스키마를 직접 관리할 때 사용합니다. 소스 스키마가 변경되어도 대상 테이블은 변경되지 않으며 데이터 동기화는 계속됩니다. 스키마가 호환되지 않아 쓰기 오류가 발생하면 작업이 실패하거나 일시 중지될 수 있습니다. |

작업을 생성할 때 스키마 동기화를 비활성화하려면 `"schema_change_behavior" = "ignore"`를 `FROM MYSQL (...)` 절에 추가하세요. 기존 작업의 경우 먼저 작업을 일시 중지한 다음 `ALTER JOB`으로 값을 변경하세요.

## 예시 {#example}

### 스키마 동기화 비활성화 {#disable-schema-synchronization}

다음 예시에서는 [테이블 자동 생성을 사용하는 MySQL CDC](./continuous-load-mysql-database.md)에서 생성한 작업과 대상 데이터베이스를 사용합니다. 실행하기 전에 대상 테이블이 이후 데이터를 받을 수 있는지 확인하세요. 자체 작업을 사용하는 경우 작업 이름과 대상 데이터베이스 이름을 바꾸세요.

```sql
PAUSE JOB WHERE jobname = 'multi_table_sync';
ALTER JOB multi_table_sync
FROM MYSQL (
    "schema_change_behavior" = "ignore"
)
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

작업이 재개되면 데이터 동기화는 계속되며, 이후 소스의 열 변경 사항은 Doris 테이블에 자동으로 적용되지 않습니다.

값을 `evolve`로 되돌리면 스키마 동기화가 다시 활성화됩니다. 다만 **작업이 `ignore`를 사용한 동안 건너뛴 변경은 이후에도 적용되지 않습니다.** 동기화를 다시 활성화하기 전에 대상 테이블을 수동으로 변경하여 현재 소스 테이블 스키마와 호환되도록 하세요.

## 지원되지 않는 변경 발생 후 복구 {#recovery-after-an-unsupported-change}

4.1.6 / 4.2.0부터는 지원되지 않는 변경으로 작업이 일시 중지되면 다음 절차에 따라 복구하세요.

1. Doris에서 작업 상태와 오류를 확인합니다.

   ```sql
   SELECT Name, Status, ErrorMsg
   FROM jobs("type" = "insert")
   WHERE Name = 'multi_table_sync';
   ```

   `Status`가 `PAUSED`이고 `ErrorMsg`에 `[SCHEMA_CHANGE_UNSUPPORTED]`가 포함되어 있으면 스키마 변경을 수동으로 처리해야 합니다. 이 오류는 자동 복구를 트리거하지 않습니다. 오류 메시지에는 지원되지 않는 작업과 영향을 받은 열이 표시됩니다. 예를 들어, 열 이름을 유지하는 `MODIFY COLUMN`은 `MODIFY COLUMN is not supported (amount)`로 표시되고, 열 이름을 바꾸는 `CHANGE COLUMN`은 `CHANGE COLUMN is not supported (amount -> total_amount)`로 표시됩니다. 4.2.0부터는 오류 메시지에 소스 테이블에 매핑된 Doris 대상 테이블(`Table: <source_db>.<source_table> -> <target_db>.<target_table>`)과 소스의 전체 DDL(`Source DDL: [...]`)도 포함됩니다. 변경 전후의 전체 테이블 스키마를 보려면 `[SCHEMA-CHANGE-DETAIL]`을 BE 로그 디렉터리의 `cdc-client.log`에서 검색하세요.

2. 해당 Doris 대상 테이블을 확인하고 호환되는 스키마로 수동 변경합니다. `SHOW CREATE TABLE`을 실행해 대상 테이블 정의를 확인하고 변경된 소스 테이블과 비교합니다. 열 이름, 데이터 타입의 값 범위, NULL 허용 여부를 비교하고, 대상 테이블의 키로 업데이트 및 삭제 대상 행을 계속 정확히 식별할 수 있는지 확인합니다. 변경된 소스 테이블에서 `exclude_columns`로 제외되지 않은 모든 열은 대상 테이블에 있어야 합니다. 대상 테이블에 추가 열이 있어도 됩니다. 복구 검사에서는 **열 이름만 확인하며 데이터 타입, NULL 허용 여부, 기본 키의 호환성은 검사하지 않습니다.** 이러한 항목은 직접 확인해야 합니다.

   예를 들어, 부호 있는 소스 열의 타입이 `SMALLINT`에서 `INT`로 바뀌고 미리 생성한 Doris 대상 열이 이미 `BIGINT`를 사용한다면, 대상 열은 변경된 값 범위를 수용할 수 있습니다. 다른 검사 항목에도 문제가 없다면 기존 정의를 유지할 수 있습니다.

   소스 열의 이름이 바뀌었다면 새 이름으로 열을 준비하세요. 작업이 마지막으로 커밋된 오프셋 이후의 데이터를 다시 처리할 수 있으므로, 변경 전 데이터를 받으려면 기존 열도 유지해야 할 수 있습니다. 대상 열의 이름만 바꾸는 것으로는 충분하지 않습니다.

3. 대상 테이블의 스키마 변경이 완료되고 호환성을 확인했으면 작업을 수동으로 재개합니다.

   ```sql
   RESUME JOB WHERE jobname = 'multi_table_sync';
   ```

   이 명령을 실행하면 이번에 감지된 미지원 변경을 수락합니다. Doris는 이러한 변경을 대상 테이블에 적용하지 않습니다. 대상 테이블이 이미 호환되더라도 이 명령을 실행해야 합니다. 필요한 열이 없으면 작업이 다시 일시 중지됩니다.

4. 상태와 오류를 다시 쿼리하고 동기화 오프셋(`CurrentOffset`)이 계속 앞으로 이동하는지 확인합니다. 대상 테이블에서 영향을 받은 데이터가 계속 갱신되는지도 확인합니다. 상태가 `RUNNING`이라는 사실만으로 이후 쓰기가 성공한다고 보장할 수는 없습니다.

이 확인은 다음 동기화 태스크가 성공적으로 커밋될 때까지 유효합니다. 커밋 전에 작업이 감지한 다른 미지원 변경도 함께 수락될 수 있으므로 해당 변경에 대해서도 대상 테이블의 호환성을 확인하세요. 커밋 전에 FE가 재시작되면 대상 테이블을 다시 확인하고 작업을 재개하세요. `ignore`로 전환하더라도 대상 테이블에 필요한 변경은 수행해야 합니다.

## 고려 사항 {#considerations}

- 추가할 열이 이미 있거나 삭제할 열이 없으면 Doris는 해당 작업을 건너뜁니다. 따라서 재시도 시 이로 인한 오류가 발생하지 않습니다.
- `evolve` 모드에서 하나의 변경 이벤트에 지원되는 작업과 지원되지 않는 작업이 모두 포함되면, 지원되는 부분만 적용하는 대신 작업을 먼저 일시 중지합니다. 작업을 재개하기 전에 변경 후의 전체 스키마와 대상 테이블을 비교하세요.
- `exclude_columns`로 제외된 열은 대상 열 DDL과 해당 열 수준의 미지원 변경 검사에서 제외됩니다. 기본 키 검사는 계속 적용됩니다. 제외되지 않은 열의 이름을 바꾸면 작업이 일시 중지될 수 있습니다.

## 관련 문서 {#related-docs}

- [테이블 자동 생성을 사용하는 MySQL CDC](./continuous-load-mysql-database.md)
- [MySQL 데이터 타입 매핑](./data-type-mapping-mysql.md)
- [지속적 데이터 적재 개요](./continuous-load-overview.md)
