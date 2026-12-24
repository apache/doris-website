---
{
    "title": "감사 로그",
    "language": "ko",
    "description": "Doris는 데이터베이스 작업 감사 기능을 제공하며, 사용자 로그인, 쿼리,"
}
---

Doris는 데이터베이스 작업 감사 기능을 제공하며, 사용자 로그인, 쿼리, 데이터베이스 변경 작업을 기록할 수 있습니다. Doris에서는 내장 시스템 테이블에서 감사 로그를 직접 쿼리하거나 감사 로그 파일을 열어 기록을 확인할 수 있습니다.

## 감사 로그 활성화 {#enabling-audit-logs}

Doris에는 2.1.0 버전부터 감사 로그 플러그인이 내장되어 있어 별도로 설치할 필요가 없습니다. 전역 변수 `enable_audit_plugin`은 감사 로그를 `__internal_schema.audit_log`에 기록할지 결정합니다. 기본값은 Doris 버전에 따라 다릅니다.

| Doris 버전 | `enable_audit_plugin` 기본값 |
| --- | --- |
| 2.1.x, 3.0.x, 3.1.0 및 3.1.1 | `false` (비활성화) |
| 3.1.2 및 이후 3.1.x 릴리스 | `true` (활성화) |
| 4.0.0 및 이후 릴리스 | `true` (활성화) |

3.1.2 및 이후 3.1.x 릴리스에서는 감사 로그 플러그인이 기본적으로 활성화됩니다. 4.0.0 및 이후 릴리스에서도 기본적으로 활성화됩니다. 이들 버전에서 `enable_audit_plugin`의 기본값은 `true`입니다.

클러스터의 현재 설정값을 확인합니다.

```sql
SHOW GLOBAL VARIABLES LIKE 'enable_audit_plugin';
```

현재 값이 `false`이면 언제든지 활성화할 수 있습니다.

```sql
SET GLOBAL enable_audit_plugin = true;
```

활성화하면 Doris는 이후에 생성되는 감사 로그를 `__internal_schema.audit_log`에 기록합니다.

Doris 4.2.0 이전 버전을 사용하거나 `query_audit_always_on`이 비활성화된 경우에는 감사 로그 테이블에 쓰기를 중지할 수 있습니다.

```sql
SET GLOBAL enable_audit_plugin = false;
```

플러그인을 비활성화하면 `__internal_schema.audit_log`에 새 기록이 추가되지 않으며 기존 기록은 보존됩니다. 이 변수는 아래에서 설명하는 `fe.audit.log` 파일에는 영향을 주지 않습니다.

### 쿼리 감사를 활성화된 상태로 유지 {#keeping-query-auditing-enabled}

Doris 4.2.0부터 MySQL 쿼리 감사를 활성화된 상태로 유지하려면 각 FE에서 `query_audit_always_on = true`를 `fe.conf`에 설정한 후 각 FE를 재시작합니다. 이 설정의 기본값은 `false`입니다. 설정을 활성화하면 실행 중에 쿼리 감사를 끌 수 없습니다.

## 감사 로그 테이블 조회 {#viewing-the-audit-log-table}

:::caution 참고

2.1.8 이전 버전에서는 시스템을 업그레이드할 때 감사 로그 테이블에 필드가 추가될 수 있었습니다. 업그레이드한 후에는 감사 로그 테이블의 필드를 기준으로 `audit_log` 테이블에 `ALTER TABLE` 명령을 사용해 필드를 추가해야 합니다.

:::

Doris 2.1 버전부터는 감사 로그 기능을 활성화하여 사용자 작업을 [`audit_log`](../admin-manual/system-tables/internal_schema/audit_log) 테이블에 기록할 수 있습니다. 이 테이블은 `__internal_schema` 데이터베이스에 있습니다.

감사 로그 테이블은 동적 파티션 테이블입니다. 기본적으로 일 단위로 파티션을 나누고 최근 30일간의 데이터를 보관합니다. 동적 파티션의 보존 기간을 조정하려면 `dynamic_partition.start` 속성을 `ALTER TABLE` 문으로 변경합니다.

## 감사 로그 파일 {#audit-log-files}

`fe.conf`의 `LOG_DIR`은 FE 로그의 저장 경로를 지정합니다. 해당 FE 노드에서 실행한 모든 데이터베이스 작업은 `${LOG_DIR}/fe.audit.log`에 기록됩니다. 클러스터의 모든 작업을 확인하려면 각 FE 노드의 감사 로그를 살펴봐야 합니다.

## 감사 로그 형식 {#audit-log-format}

3.0.7 이전 버전에서는 실행문의 `\n`, `\t`, `\r`을 각각 `\\n`, `\\t`, `\\r`로 바꿨습니다. 바뀐 실행문은 `fe.audit.log` 파일과 `audit_log` 테이블에 저장했습니다.

3.0.7 버전부터는 `fe.audit.log` 파일에 실행문을 저장할 때 `\n`만 `\\n`으로 바꿉니다. `audit_log` 테이블에는 실행문을 원래 형식 그대로 저장합니다.

## 감사 로그 설정 {#audit-log-configuration}

**전역 변수**

감사 로그 변수는 `set [global] <var_name> = <var_value>`를 사용하여 변경할 수 있습니다.

| 변수 | 기본값 | 설명 |
| --- | --- | --- |
| `audit_plugin_max_batch_interval_sec` | 60초 | 감사 로그 테이블에 쓰는 작업의 최대 간격입니다. |
| `audit_plugin_max_batch_bytes` | 50MB | 감사 로그 테이블에 배치당 기록할 수 있는 최대 데이터 크기입니다. |
| `audit_plugin_max_sql_length` | 4096 | 감사 로그 테이블에 기록하는 SQL 문의 최대 길이입니다. |
| `audit_plugin_load_timeout` | 600초 | 감사 로그 데이터 적재 작업의 기본 제한 시간입니다. |
| `audit_plugin_max_insert_stmt_length` | Int.MAX | `INSERT` 문의 최대 길이입니다. 이 값이 `audit_plugin_max_sql_length`보다 크면 `audit_plugin_max_sql_length`의 값을 사용합니다. 이 매개변수는 3.0.6부터 지원됩니다. |

일부 `INSERT INTO VALUES` 문이 지나치게 길고 자주 제출되면 감사 로그의 크기가 커질 수 있습니다. 이를 방지하기 위해 Doris는 3.0.6 버전에서 `audit_plugin_max_insert_stmt_length`를 추가해 감사 로그에 기록하는 `INSERT` 문의 길이를 별도로 제한합니다. 이렇게 하면 감사 로그가 과도하게 커지는 것을 막으면서 SQL 문 전체를 감사할 수 있습니다.

**FE 설정 항목**

FE 설정 항목을 변경하려면 `fe.conf` 디렉터리를 편집합니다.

| 설정 항목 | 설명 |
| --- | --- |
| `skip_audit_user_list` | 특정 사용자의 작업을 감사 로그에 기록하지 않으려면 이 설정을 변경합니다(3.0.01 버전부터 지원). 예를 들어 `user1`과 `user2`의 작업을 감사 로그에서 제외하려면 `skip_audit_user_list=user1,user2`로 설정합니다. |
