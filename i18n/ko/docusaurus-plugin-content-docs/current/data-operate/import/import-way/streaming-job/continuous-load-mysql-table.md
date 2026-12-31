---
{
    "title": "SQL 매핑을 사용한 MySQL CDC",
    "language": "ko",
    "sidebar_label": "SQL 매핑 동기화",
    "description": "Doris 스트리밍 작업과 CDC Stream TVF를 사용해 MySQL 테이블을 동기화하는 방법을 설명합니다. SQL 매핑, 전체 및 증분 동기화 오프셋, SSL, 삭제 처리를 다룹니다.",
    "keywords": [
        "MySQL에서 Doris로 동기화",
        "SQL 매핑 동기화",
        "CDC Stream TVF",
        "스트리밍 작업",
        "Binlog 증분 동기화",
        "at-least-once",
        "Flink CDC",
        "INSERT INTO SELECT"
    ]
}
---

:::caution 실험적 기능

Doris의 연속 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Operation steps / Configuration parameters -->
<!-- Applicable scenario: Real-time sync of a single MySQL table to Doris with column mapping or data transformation -->

SQL 매핑 동기화는 작업과 [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md)를 조합해 구현합니다. 동기화 대상은 **이미 존재하는** Doris 테이블입니다(`INSERT INTO tbl SELECT * FROM cdc_stream(...)`). Doris SQL의 표현력을 활용해 동기화 파이프라인에서 열 매핑, 필터링, 데이터 변환을 수행할 수 있습니다. 데이터 가공이 필요한 실시간 동기화에 적합합니다.

Doris는 [Flink CDC](https://github.com/apache/flink-cdc)의 읽기 기능을 통합해 MySQL의 변경 로그(Binlog)를 읽고 소스 테이블에서 대상 테이블로 **전체 + 증분** 동기화를 수행합니다. Doris가 다운스트림 테이블을 자동으로 생성하고 여러 테이블을 데이터베이스 단위로 동기화하도록 하려면 [테이블 자동 생성을 사용한 MySQL CDC](./continuous-load-mysql-database.md)를 참고하세요.

### 적용 사례 {#applicable-scenarios}

- 대상 테이블의 스키마를 미리 설계한 상태에서 단일 MySQL 테이블을 Doris에 지속적으로 동기화하는 경우
- 동기화 중에 불필요한 열 제외, 열 매핑, 필드 이름 변경 또는 데이터 변환이 필요한 경우

### 사전 요구 사항 {#prerequisites}

| 항목 | 설명 |
| ------ | ---- |
| Doris 버전 | 4.1.5 이상 |
| 테이블 유형 | 업스트림 소스 테이블에는 기본 키가 있어야 합니다. Doris 대상 테이블은 Unique Key 모델을 사용해야 합니다. |
| 사용자 권한 | `Load` 권한이 필요합니다. |
| MySQL 설정 | MySQL에서 Binlog를 활성화해야 합니다. [Configuration Guide](./continuous-load-overview.md#supported-data-sources-and-sync-modes)를 참고하세요. |
| 처리 보장 | 4.2.1부터는 at-least-once가 기본입니다. |

## 빠른 시작 {#quick-start}

다음은 작업을 생성한 뒤 상태를 확인하는 전체 흐름을 보여 주는 최소 실행 예제입니다.

### 1단계. 데이터 적재 작업 생성 {#step-1-create-the-import-job}

`<sync-user>`와 `<sync-password>`를 MySQL 소스에 생성한 동기화 계정의 사용자 이름과 비밀번호로 바꾸세요. 사용자 이름에서 `@host` 접미사는 생략하세요.

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)으로 연속 데이터 적재 작업을 생성합니다.

```sql
CREATE JOB mysql_single_sync
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM cdc_stream(
    "type" = "mysql",
    "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
    "driver_url" = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "source_db",
    "table" = "source_table",
    "offset" = "initial"
)
```

### 2단계. 데이터 적재 상태 확인 {#step-2-check-the-import-status}

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

### 3단계. 작업 관리 {#step-3-job-operations}

일시 중지, 재개, 삭제, Task 조회 등의 일반적인 작업 관리 방법은 [연속 데이터 적재 개요](./continuous-load-overview.md)를 참고하세요.

## 매개변수 참조 {#parameter-reference}

### 데이터 소스 매개변수 {#data-source-parameters}

CDC Stream TVF는 다음 MySQL 데이터 소스 매개변수를 지원합니다.

| 매개변수 | 필수 여부 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `type` | 필수 | - | 데이터 소스 유형입니다. `mysql`로 설정합니다. |
| `jdbc_url` | 필수 | - | MySQL JDBC 연결 문자열입니다. |
| `driver_url` | 필수 | - | JDBC 드라이버 JAR 파일의 경로입니다. 파일 이름, 로컬 절대 경로 또는 HTTP URL을 지원합니다. 자세한 내용은 [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)를 참고하세요. 4.1.6 / 4.2.0부터는 HTTP 및 HTTPS URL을 사용하려면 전역 `ADMIN` 권한이 필요합니다. 이 권한이 없으면 미리 설치된 드라이버를 사용하세요. |
| `driver_class` | 필수 | - | JDBC 드라이버 클래스 이름입니다. 예를 들어 `com.mysql.cj.jdbc.Driver`를 사용할 수 있습니다. |
| `user` | 필수 | - | 소스 데이터베이스의 동기화 계정 사용자 이름입니다. `@host` 접미사는 생략하세요. |
| `password` | 필수 | - | 같은 동기화 계정의 비밀번호입니다. |
| `database` | 필수 | - | MySQL 데이터베이스 이름입니다. |
| `table` | 필수 | - | 동기화할 테이블의 이름입니다. 각 SQL 매핑 작업은 소스 테이블을 하나만 지원합니다. |
| `offset` | 필수 | - | 시작 오프셋입니다. `initial`은 전체 및 증분 동기화를 수행합니다. `snapshot`은 전체 동기화만 수행합니다. `earliest`는 사용 가능한 가장 이른 Binlog 오프셋에서 시작합니다. `latest`는 작업 시작 이후의 변경 사항만 동기화합니다. `{"file":"binlog.000001","pos":"154"}` 또는 `{"gtids":"<gtid_set>"}`처럼 JSON으로 정확한 오프셋을 지정할 수도 있습니다. |
| `snapshot_split_size` | 선택 | `40960` | 분할당 행 수입니다. 전체 동기화 중에는 테이블을 여러 분할로 나눕니다. 양의 정수여야 합니다. |
| `snapshot_parallelism` | 선택 | `1` | 전체 동기화 단계의 병렬도입니다. Task가 한 번에 스케줄링할 수 있는 최대 분할 수를 뜻합니다. 양의 정수여야 합니다. |
| `skip_snapshot_backfill` | 선택 | `true` (4.2.1부터) | 스냅샷을 생성하는 동안 Binlog 백필을 건너뛸지 지정합니다. `false`로 설정하면 백필을 활성화해 exactly-once 전달을 보장할 수 있습니다. 컴퓨팅과 스토리지가 분리된 모드에서는 너무 많은 분할에 백필을 활성화하면 커밋이 실패할 수 있습니다. |
| `server_id` | 선택 | 자동 생성 | MySQL CDC 리더의 서버 ID입니다. `5400`과 같은 단일 값이나 `5400-5408`과 같이 양 끝값을 포함하는 범위를 지원합니다. 범위의 너비는 `snapshot_parallelism` 이상이어야 합니다. |
| `ssl_mode` | 선택 | `disable` | SSL 모드입니다. `disable`, `require`, `verify-ca`를 사용할 수 있습니다. |
| `ssl_rootcert` | 조건부 필수 | - | `FILE:<file_name>` 형식의 CA 인증서 파일입니다. `ssl_mode`가 `verify-ca`이면 필수입니다. 먼저 [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md)로 파일을 업로드하세요. |
| `include_delete_sign` | 선택 | `false` | TVF에서 `__DORIS_DELETE_SIGN__` 열도 출력할지 지정합니다. `true`로 설정하면 업스트림의 DELETE 작업이 Doris 기본 키 테이블의 삭제 작업으로 반영됩니다. |

`include_delete_sign`을 활성화하는 경우 대상 테이블은 Merge-on-Write Unique Key 테이블이어야 합니다. `__DORIS_DELETE_SIGN__`을 INSERT 대상 열 목록과 SELECT 목록 양쪽에 명시적으로 매핑해야 합니다.

```sql
CREATE JOB mysql_cdc_with_delete
ON STREAMING
DO
INSERT INTO db1.target_table (id, value, __DORIS_DELETE_SIGN__)
SELECT id, value, __DORIS_DELETE_SIGN__
FROM cdc_stream(
    "type" = "mysql",
    "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
    "driver_url" = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "source_db",
    "table" = "source_table",
    "offset" = "initial",
    "include_delete_sign" = "true"
);
```

### 작업 설정 매개변수 {#job-configuration-parameters}

다음 매개변수는 `CREATE JOB ... PROPERTIES (...)`에서 설정합니다.

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| `max_interval` | `10` | 업스트림에 새 데이터가 없을 때의 스케줄링 간격입니다. 단위는 초이며 값은 1 이상의 정수여야 합니다. |
| `compute_group` | 현재 세션의 컴퓨팅 그룹 또는 사용자의 기본 컴퓨팅 그룹 | 컴퓨팅과 스토리지가 분리된 모드에서만 지원합니다. 작업을 실행할 컴퓨팅 그룹을 지정합니다. 사용자에게 해당 컴퓨팅 그룹의 USAGE 권한이 있어야 합니다. |
| `session.<variable_name>` | 해당 세션 변수의 기본값 | INSERT 작업의 세션 변수를 설정합니다. 데이터 적재 관련 변수는 [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md#import-configuration-parameters)를 참고하세요. |

작업 속성 `offset`은 `ALTER JOB`으로 CDC 위치를 재설정할 때 사용합니다. 이 속성의 사용 방법과 전체 제한 사항은 [공통 작업 데이터 적재 설정 매개변수](./continuous-load-overview.md#job-common-load-configuration-parameters)를 참고하세요. 새 작업의 시작 위치는 `cdc_stream(...)`에서 설정해야 합니다.

## 자주 묻는 질문 {#faq}

**Q1. SQL 매핑 동기화와 테이블 자동 생성 동기화의 차이는 무엇인가요?**

- SQL 매핑 동기화에서는 대상 Doris 테이블을 **미리 생성**해야 합니다. 열 매핑과 데이터 변환을 지원하므로 데이터를 세밀하게 가공해야 하는 경우에 적합합니다.
- 테이블 자동 생성 동기화에서는 Doris가 다운스트림 테이블을 **자동으로 생성**하고 테이블을 데이터베이스 단위로 묶어 동기화합니다. 자세한 내용은 [테이블 자동 생성을 사용한 MySQL CDC](./continuous-load-mysql-database.md)를 참고하세요.

**Q2. 기본 키가 없는 테이블도 대상 테이블로 사용할 수 있나요?**

업스트림 소스 테이블에는 기본 키가 있어야 하며, Doris 대상 테이블은 현재 Unique Key 모델을 사용해야 합니다.

**Q3. 기존 데이터의 전체 동기화를 건너뛰고 증분 데이터만 동기화하려면 어떻게 하나요?**

`offset` 매개변수를 `latest`로 설정하세요. 작업이 전체 동기화 단계를 건너뛰고 Binlog 증분 데이터만 동기화합니다.

**Q4. 전체 동기화가 너무 느릴 때 어떻게 최적화하나요?**

다음 두 매개변수를 조정하면 전체 동기화 단계의 처리량을 높일 수 있습니다.

- `snapshot_split_size`를 조정해 분할당 행 수를 늘립니다.
- `snapshot_parallelism`을 조정해 Task가 스케줄링하는 분할의 병렬도를 높입니다.

`snapshot_parallelism`을 조정할 때 `server_id` 범위도 설정되어 있다면 범위 내 ID 수가 병렬도 이상인지 확인하세요.

## 관련 문서 {#related-documents}

- [연속 데이터 적재 개요](./continuous-load-overview.md)
- [테이블 자동 생성을 사용한 MySQL CDC](./continuous-load-mysql-database.md)
- [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
- [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md)
