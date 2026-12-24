---
{
    "title": "PostgreSQL 스키마 변경 동기화",
    "language": "ko",
    "sidebar_label": "스키마 변경 동기화",
    "description": "PostgreSQL CDC 자동 테이블 생성 동기화에서 스키마 변경 동기화를 제어하는 설정과 지원되는 변경 유형을 설명합니다. evolve와 ignore의 동작, 기본값과 설정 방법, 지원되지 않는 변경이 감지됐을 때 작업이 일시 중지되는 방식, 대상 테이블을 확인하고 작업을 수동으로 재개하는 절차와 제약을 다룹니다.",
    "keywords": [
        "PostgreSQL 스키마 변경",
        "PostgreSQL CDC",
        "자동 테이블 생성 동기화",
        "연속 데이터 적재",
        "Streaming Job",
        "ADD COLUMN",
        "DROP COLUMN"
    ]
}
---

:::caution 실험적 기능

Doris 연속 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Concept -->
<!-- Applicable scenario: Upstream schema changes during PostgreSQL Auto Table Creation Sync -->

PostgreSQL 스키마 변경 동기화는 연속 데이터 적재 중 업스트림 PostgreSQL의 열 변경 사항을 Doris에 자동으로 적용합니다. 이 기능은 [PostgreSQL CDC 자동 테이블 생성 동기화](./continuous-load-postgresql-database.md)에만 적용됩니다. [PostgreSQL CDC SQL 매핑 동기화](./continuous-load-postgresql-table.md)에서는 이 기능을 지원하지 않습니다.

## 지원되는 스키마 변경 {#supported-schema-changes}

자동 동기화는 기본적으로 활성화되며(`schema_change_behavior=evolve`), 다음 변경을 지원합니다.

| PostgreSQL 변경 | Doris 동작 |
| --- | --- |
| 열 추가(`ADD COLUMN`) | [PostgreSQL 데이터 유형 매핑](./data-type-mapping-postgresql.md)에 정의된 유형으로 같은 이름의 열을 자동으로 추가합니다. |
| 열 삭제(`DROP COLUMN`) | 같은 이름의 열을 자동으로 삭제합니다. |
| 열 이름 변경 또는 동일한 변경에서 열 추가와 삭제가 함께 감지된 경우 | 열 이름 변경을 열 삭제로 잘못 판단하지 않도록 작업을 일시 중지하여 수동으로 처리할 수 있게 합니다. |
| 열 유형 변경 | 네이티브 유형의 OID가 바뀌면 작업을 일시 중지합니다. OID가 그대로인 길이 또는 정밀도 조정은 작업을 일시 중지하지 않으며 Doris의 열 유형도 바꾸지 않습니다. |
| 기본 키 변경 | 수동으로 처리할 수 있도록 작업을 일시 중지합니다. |
| DEFAULT, `NULL` / `NOT NULL` 및 기타 제약 조건 변경 | 동기화하지 않습니다. 대상 테이블의 호환성을 직접 확인하세요. |
| 인덱스 및 기타 테이블 수준 작업 | 동기화하지 않습니다. `TRUNCATE`와 `DROP TABLE`은 Doris 테이블을 비우거나 삭제하지 않습니다. |

Doris는 Relation 이벤트를 통해 스키마 변경을 감지합니다. DDL만 실행하면 변경 사항이 즉시 동기화되지 않습니다. 이후 해당 테이블에 INSERT, UPDATE 또는 DELETE가 발생하면 Doris가 변경 사항을 적용합니다. 전체 스냅샷이 완료되고 작업이 증분 동기화 단계에 들어간 뒤에만 소스 테이블 스키마를 변경하세요.

열을 추가할 때 기본값이나 `NOT NULL` 제약 조건은 복사되지 않으며, Doris의 기존 행은 백필되지 않습니다.

4.1.6 / 4.2.0부터는 위 표에서 지원하지 않는 변경을 감지하면 작업이 일시 중지됩니다. Doris 4.1.5는 지원되지 않는 변경을 건너뛰므로 작업이 계속 실행되고 Doris 테이블은 변경되지 않습니다. 4.1.5에서 이러한 변경을 수행하려면 먼저 작업을 일시 중지하고 Doris 테이블을 수동으로 변경한 뒤, 두 스키마가 서로 호환되는지 확인하고 작업을 재개하세요.

## 스키마 변경 동작 설정 {#configure-schema-change-behavior}

4.1.6 / 4.2.0부터는 `schema_change_behavior`를 `FROM POSTGRES (...)`에서 설정할 수 있습니다. 이 매개변수는 선택 사항인 문자열이며 대소문자를 구분하지 않습니다. 기본값은 `evolve`입니다.

| 값 | 동작 및 사용 사례 |
| --- | --- |
| `evolve` | Doris가 지원되는 열 변경을 자동으로 동기화합니다. 지원되지 않는 열 변경이나 기본 키 변경이 발생하면 작업이 일시 중지됩니다. [복구 절차](#recovery-after-an-unsupported-change)에 따라 처리하세요. |
| `ignore` | Doris 테이블 스키마를 직접 관리할 때 사용합니다. 소스 스키마가 변경되어도 대상 테이블은 바뀌지 않으며 데이터는 계속 동기화됩니다. 스키마가 호환되지 않아 쓰기 오류가 발생하면 작업이 실패하거나 일시 중지될 수 있습니다. |

작업을 생성할 때 스키마 동기화를 비활성화하려면 `"schema_change_behavior" = "ignore"`를 `FROM POSTGRES (...)`에 추가하세요. 기존 작업에서는 먼저 작업을 일시 중지한 뒤 `ALTER JOB`으로 값을 변경하세요.

## 예제 {#example}

### 스키마 동기화 비활성화 {#disable-schema-synchronization}

다음 예제는 [PostgreSQL CDC 자동 테이블 생성 동기화](./continuous-load-postgresql-database.md)에서 생성한 작업과 대상 데이터베이스를 사용합니다. 실행하기 전에 대상 테이블이 이후 데이터를 받을 수 있는지 확인하세요. 자체 작업을 사용하는 경우 작업 이름과 대상 데이터베이스 이름을 바꾸세요.

```sql
PAUSE JOB WHERE jobname = 'test_postgres_job';
ALTER JOB test_postgres_job
FROM POSTGRES (
    "schema_change_behavior" = "ignore"
)
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'test_postgres_job';
```

작업을 재개하면 데이터 동기화는 계속되며, 이후 소스 열이 변경되어도 Doris 테이블에 자동으로 반영되지 않습니다.

값을 `evolve`로 되돌리면 스키마 동기화가 다시 활성화되지만, **`ignore`를 사용하는 동안 건너뛴 변경은 이후에도 적용되지 않습니다**. 다시 활성화하기 전에 현재 소스 테이블 스키마와 호환되도록 대상 테이블을 수동으로 변경하세요.

## 지원되지 않는 변경 발생 후 복구 {#recovery-after-an-unsupported-change}

4.1.6 / 4.2.0부터는 지원되지 않는 변경으로 작업이 일시 중지되면 다음 절차에 따라 복구하세요.

1. Doris에서 작업 상태와 오류를 확인합니다.

   ```sql
   SELECT Name, Status, ErrorMsg
   FROM jobs("type" = "insert")
   WHERE Name = 'test_postgres_job';
   ```

   `Status`가 `PAUSED`이고 `ErrorMsg`에 `[SCHEMA_CHANGE_UNSUPPORTED]`가 포함되어 있으면 스키마 변경을 수동으로 처리해야 합니다. 이 오류로는 자동 복구가 시작되지 않습니다. Doris는 Relation 이벤트를 통해 PostgreSQL 스키마 변경을 감지하므로 오류 메시지에 원본 SQL이 포함되지 않습니다. 오류 메시지에는 열 유형의 OID 변경(`Column 'amount' changes its source type from int4 to int8 (OID 23 -> 20)`)이나 추가 및 삭제된 열(`columns added=[...]`, `removed=[...]`)처럼 감지된 변경만 표시됩니다. 4.2.0부터는 소스 테이블에 매핑된 Doris 대상 테이블(`Table: <source_schema>.<source_table> -> <target_db>.<target_table>`)도 오류 메시지에 표시됩니다. 변경 전후의 전체 테이블 스키마를 확인하려면 `[SCHEMA-CHANGE-DETAIL]`을 BE 로그 디렉터리의 `cdc-client.log`에서 검색하세요.

2. 해당 Doris 대상 테이블을 확인하고 호환되는 스키마로 수동 변경합니다. `SHOW CREATE TABLE`을 실행해 대상 테이블 정의를 확인하고, 변경된 소스 테이블과 비교하세요. 열 이름, 유형별 값 범위, NULL 허용 여부, 그리고 대상 테이블의 키로 업데이트 및 삭제할 행을 여전히 정확히 식별할 수 있는지 확인합니다. 변경된 소스 테이블에서 `exclude_columns`로 제외되지 않은 모든 열은 대상 테이블에 있어야 합니다. 대상 테이블에 다른 열을 더 두어도 됩니다. 복구 검사에서는 **열 이름만 확인하며 유형, NULL 허용 여부 및 기본 키의 호환성은 검사하지 않습니다**. 이러한 항목은 직접 확인해야 합니다.

   예를 들어 부호 있는 소스 열의 유형이 `SMALLINT`에서 `INT`로 바뀌고 미리 생성된 Doris 대상 열의 유형이 이미 `BIGINT`라면, 대상 열에 변경된 범위의 값을 저장할 수 있습니다. 나머지 검사도 통과하면 기존 정의를 유지해도 됩니다.

   오류 메시지에 추가된 열과 삭제된 열이 모두 표시되면 소스에서 열 이름을 바꿨거나, 열 하나를 삭제하고 다른 열을 추가했을 수 있습니다. 소스의 마이그레이션 스크립트나 DDL 이력에서 원본 SQL을 확인해 어떤 작업을 실행했는지 파악하세요. 열 하나를 삭제하고 다른 열을 추가했다면 새 소스 열에 대응하는 Doris 열을 준비하고, 업무 요구 사항에 따라 기존 열을 유지할지 결정하세요.

   소스 열의 이름이 바뀌었다면 새 이름의 열을 준비하세요. 작업이 마지막으로 커밋된 오프셋 이후의 데이터를 재처리할 수 있으므로 변경 전 데이터를 받으려면 기존 열을 유지해야 할 수도 있습니다. 대상 열의 이름만 바꾸는 방식으로 처리하지 마세요.

3. 대상 테이블의 스키마 변경을 마치고 호환성을 확인한 뒤 작업을 수동으로 재개합니다.

   ```sql
   RESUME JOB WHERE jobname = 'test_postgres_job';
   ```

   이 명령을 실행하면 이번에 발생한 지원되지 않는 변경을 수락합니다. Doris는 해당 변경을 대상 테이블에 적용하지 않습니다. 대상 테이블이 이미 호환되는 경우에도 이 명령을 실행해야 합니다. 필요한 열이 없으면 작업이 다시 일시 중지됩니다.

4. 쿼리를 다시 실행해 상태와 오류를 확인하고, 동기화 오프셋(`CurrentOffset`)이 계속 앞으로 이동하는지와 대상 테이블에서 영향을 받은 데이터가 계속 갱신되는지 확인합니다. `RUNNING` 상태만으로는 후속 쓰기의 성공이 보장되지 않습니다.

이 확인은 다음 동기화 태스크가 성공적으로 커밋될 때까지 유효합니다. 커밋 전에 감지된 지원되지 않는 다른 변경도 수락될 수 있으므로 해당 변경에 대해서도 대상 테이블의 호환성을 확인하세요. 커밋 전에 FE가 재시작되면 대상 테이블을 다시 확인하고 작업을 재개하세요. `ignore`로 전환하더라도 필요한 대상 테이블 변경은 수행해야 합니다.

## 고려 사항 {#considerations}

- 추가할 열이 이미 있거나 삭제할 열이 없으면, Doris는 재시도 시 오류가 발생하지 않도록 해당 연산을 건너뜁니다.
- `evolve` 모드에서 하나의 변경 이벤트에 지원되는 작업과 지원되지 않는 작업이 모두 포함되면, 동기화 작업을 먼저 일시 중지하며, 지원되는 작업만 따로 적용하지는 않습니다. 작업을 재개하기 전에 변경 후의 전체 스키마를 기준으로 대상 테이블을 확인하세요.
- `exclude_columns`로 제외된 열은 대상 열의 DDL이나 지원되지 않는 열 변경을 감지하는 검사에 포함되지 않습니다. 기본 키 검사는 계속 적용됩니다. 제외되지 않은 열의 이름을 바꾸면 작업이 일시 중지될 수 있습니다.

## 관련 문서 {#related-docs}

- [PostgreSQL CDC 자동 테이블 생성 동기화](./continuous-load-postgresql-database.md)
- [PostgreSQL 데이터 유형 매핑](./data-type-mapping-postgresql.md)
- [연속 데이터 적재 개요](./continuous-load-overview.md)
