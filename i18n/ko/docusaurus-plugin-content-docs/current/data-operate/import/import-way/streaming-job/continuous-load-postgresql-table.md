---
{
    "title": "SQL 매핑을 사용한 PostgreSQL CDC",
    "language": "ko",
    "sidebar_label": "SQL 매핑 동기화",
    "description": "Doris 작업과 CDC Stream TVF를 사용해 PostgreSQL 테이블을 Doris로 지속적으로 동기화합니다. 열 매핑과 데이터 변환을 지원합니다.",
    "keywords": [
        "PostgreSQL CDC",
        "PostgreSQL 실시간 동기화",
        "Doris CDC Stream",
        "WAL 증분 동기화",
        "Flink CDC",
        "최소 한 번 처리",
        "스트리밍 작업",
        "SQL 매핑 동기화"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: PostgreSQL real-time data sync / single-table CDC ingestion with SQL mapping -->

SQL 매핑 동기화는 작업과 [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md)를 결합해 구현합니다. 대상은 이미 생성된 Doris 테이블입니다(`INSERT INTO tbl SELECT * FROM cdc_stream(...)`). Doris SQL을 사용하면 열 매핑, 필터링, 데이터 변환을 표현할 수 있습니다. 이 방식은 데이터를 쓰기 전에 가공해야 하는 실시간 동기화에 적합합니다.

Doris는 [Flink CDC](https://github.com/apache/flink-cdc)의 읽기 기능을 통합해 PostgreSQL에서 변경 로그(WAL)를 읽고, 원본 테이블에서 대상 테이블로 전체 동기화와 증분 동기화를 수행합니다. Doris에서 다운스트림 테이블을 자동으로 생성하고 여러 테이블을 데이터베이스 단위로 동기화하려면 [자동 테이블 생성을 사용한 PostgreSQL CDC](./continuous-load-postgresql-database.md)를 참조하세요.

### 사용 사례 {#use-cases}

-   단일 테이블을 데이터 웨어하우스에 실시간으로 적재하면서, 쓰기 전에 필요한 열만 선택하거나 데이터를 필터링하거나 표현식으로 변환해야 하는 경우.
-   다운스트림 Doris 테이블이 이미 존재하며, SQL로 필드 매핑을 명시적으로 제어하려는 경우.

### 사전 요구 사항 {#prerequisites}

작업을 생성하기 전에 다음 사항을 확인하세요.

1. PostgreSQL에서 논리 복제가 활성화되어 있어야 합니다. 자세한 내용은 [설정 가이드](./continuous-load-overview.md#supported-data-sources-and-sync-modes)를 참조하세요.
2. 현재 사용자에게 `Load` 권한이 있어야 합니다.
3. 원본 테이블은 기본 키 테이블이어야 합니다. 현재는 기본 키 테이블만 동기화할 수 있습니다.
4. 대상 Unique Key 테이블이 Doris에 미리 생성되어 있어야 하며, 테이블 스키마는 매핑 SQL과 호환되어야 합니다.

### 참고 사항 {#notes}

-   4.2.1부터 기본 동작은 최소 한 번 처리입니다.
-   현재 기본 키 테이블만 동기화할 수 있습니다.
-   `Load` 권한이 필요합니다.
-   PostgreSQL에서 논리 복제를 활성화해야 합니다. 자세한 내용은 [Configuration Guide](./continuous-load-overview.md#supported-data-sources-and-sync-modes)를 참조하세요.

## 빠른 시작 {#quick-start}

전체 절차는 두 단계입니다. 지속적 데이터 적재 작업을 생성한 다음 작업 상태를 확인합니다.

### 1단계. 데이터 적재 작업 생성 {#step-1-create-the-load-job}

`<sync-user>`와 `<sync-password>`를 원본 PostgreSQL에서 생성한 동기화 계정의 사용자 이름과 비밀번호로 각각 바꾸세요.

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)을 사용해 PostgreSQL의 `public.source_table`을 Doris의 `db1.tbl1`로 동기화하는 지속적 데이터 적재 작업을 생성합니다.

```sql
CREATE JOB pg_single_sync
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM cdc_stream(
    "type" = "postgres",
    "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url" = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "postgres",
    "schema" = "public",
    "table" = "source_table",
    "offset" = "initial"
)
```

### 2단계. 데이터 적재 상태 확인 {#step-2-check-the-load-status}

다음 SQL은 `jobs` 테이블 함수로 Streaming 유형 작업의 실행 상태를 조회합니다.

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

일시 중지, 재개, 삭제, 태스크 조회 등 그 밖의 일반 작업은 [지속적 데이터 적재 개요](./continuous-load-overview.md)를 참조하세요.

## 매개변수 참조 {#parameter-reference}

<!-- Knowledge type: Configuration parameters -->

### 데이터 소스 매개변수 {#data-source-parameters}

데이터 소스 매개변수는 `cdc_stream(...)` TVF에서 설정합니다. 이 매개변수로 동기화할 PostgreSQL 테이블과 데이터를 읽는 방식을 지정합니다.

| 매개변수 | 필수 여부 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `type` | 예 | - | 데이터 소스 유형입니다. `postgres`로 설정합니다. |
| `jdbc_url` | 예 | - | PostgreSQL JDBC 연결 문자열입니다. |
| `driver_url` | 예 | - | JDBC 드라이버 JAR 파일의 경로입니다. 파일 이름, 로컬 절대 경로 또는 HTTP URL을 사용할 수 있습니다. 자세한 내용은 [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)를 참조하세요. 4.1.6 / 4.2.0부터 HTTP 및 HTTPS URL을 사용하려면 전역 `ADMIN` 권한이 필요합니다. 이 권한이 없으면 미리 설치된 드라이버를 사용하세요. |
| `driver_class` | 예 | - | JDBC 드라이버 클래스 이름입니다. 예를 들어 `org.postgresql.Driver`를 사용할 수 있습니다. |
| `user` | 예 | - | 원본 데이터베이스에 있는 동기화 계정의 사용자 이름입니다. |
| `password` | 예 | - | 같은 동기화 계정의 비밀번호입니다. |
| `database` | 아니요 | JDBC URL에 지정된 데이터베이스 이름 | PostgreSQL 데이터베이스 이름입니다. 명시적으로 설정하면 JDBC URL에 지정된 데이터베이스 이름을 덮어씁니다. 길이는 63바이트를 초과할 수 없으며, UTF-8 인코딩 결과를 기준으로 합니다. |
| `schema` | 예 | - | 스키마 이름입니다. |
| `table` | 예 | - | 동기화할 테이블의 이름입니다. SQL 매핑 작업마다 원본 테이블 하나를 지원합니다. |
| `offset` | 예 | - | 시작 오프셋입니다. `initial`은 전체 동기화와 증분 동기화를 수행하고, `snapshot`은 전체 동기화만 수행하며, `latest`는 작업 시작 이후의 변경 사항만 동기화합니다. `{"lsn":"12345678"}`과 같이 JSON으로 정확한 오프셋을 지정할 수도 있습니다. PostgreSQL에서는 `earliest`를 지원하지 않습니다. |
| `snapshot_split_size` | 아니요 | `40960` | 분할 단위의 크기이며, 행 수로 지정합니다. 전체 동기화 중에는 테이블을 여러 분할 단위로 나눕니다. 양의 정수여야 합니다. |
| `snapshot_parallelism` | 아니요 | `1` | 전체 동기화 단계의 병렬 처리 수준입니다. 태스크가 한 번에 스케줄링할 수 있는 분할 단위의 최대 개수를 나타냅니다. 양의 정수여야 합니다. |
| `skip_snapshot_backfill` | 아니요 | `true` (4.2.1부터) | 스냅샷 중 WAL 백필을 건너뛸지 지정합니다. 데이터를 정확히 한 번 전달하려면 `false`로 설정해 백필을 활성화합니다. 컴퓨팅과 스토리지가 분리된 모드에서는 너무 많은 분할 단위에 백필을 활성화하면 커밋이 실패할 수 있습니다. |
| `slot_name` | 아니요 | `doris_cdc_<job_id>` | 논리 복제 슬롯 이름입니다. 소문자, 숫자, 밑줄만 사용할 수 있으며, 숫자로 시작할 수 없고 최대 63자까지 허용됩니다. 사용자 지정 슬롯은 미리 생성해야 하며 Doris는 이 슬롯을 삭제하지 않습니다. |
| `publication_name` | 아니요 | `doris_pub_<job_id>` | 논리 복제 발행(publication) 이름입니다. 이름 지정 규칙은 `slot_name`과 같습니다. 사용자 지정 발행은 미리 생성해야 하며 현재 원본 테이블을 포함해야 합니다. Doris는 이 발행을 삭제하지 않습니다. |
| `ssl_mode` | 아니요 | `disable` | SSL 모드입니다. 허용되는 값은 `disable`, `require`, `verify-ca`입니다. |
| `ssl_rootcert` | 조건부 필수 | - | `FILE:<file_name>` 형식의 CA 인증서 파일입니다. `ssl_mode`가 `verify-ca`일 때 필수입니다. 먼저 [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md)을 사용해 파일을 업로드하세요. |
| `include_delete_sign` | 아니요 | `false` | TVF에서 `__DORIS_DELETE_SIGN__` 열을 추가로 출력할지 지정합니다. 업스트림의 DELETE 작업을 Doris 기본 키 테이블에 삭제로 반영하려면 `true`로 설정합니다. |

`include_delete_sign`을 활성화하려면 대상 테이블이 Merge-on-Write Unique Key 테이블이어야 합니다. 다음 예와 같이 `__DORIS_DELETE_SIGN__` 열을 INSERT 대상 열 목록과 SELECT 목록에 모두 명시적으로 매핑해야 합니다.

```sql
CREATE JOB pg_cdc_with_delete
ON STREAMING
DO
INSERT INTO db1.target_table (id, value, __DORIS_DELETE_SIGN__)
SELECT id, value, __DORIS_DELETE_SIGN__
FROM cdc_stream(
    "type" = "postgres",
    "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url" = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "schema" = "public",
    "table" = "source_table",
    "offset" = "initial",
    "include_delete_sign" = "true"
);
```

`slot_name` 또는 `publication_name`을 사용자 지정하려면 작업을 생성하기 전에 해당 리소스를 준비하세요. Doris는 작업을 삭제할 때 사용자가 제공한 리소스를 유지합니다.

### 작업 설정 매개변수 {#job-configuration-parameters}

다음 매개변수는 `CREATE JOB ... PROPERTIES (...)`에서 설정합니다.

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| `max_interval` | `10` | 업스트림에 새 데이터가 없을 때 적용하는 유휴 스케줄링 간격입니다. 단위는 초이며, 값은 1 이상의 정수여야 합니다. |
| `compute_group` | 현재 세션의 컴퓨팅 그룹 또는 사용자의 기본 컴퓨팅 그룹 | 컴퓨팅과 스토리지가 분리된 모드에서만 지원됩니다. 작업을 실행할 컴퓨팅 그룹을 지정합니다. 사용자에게 해당 컴퓨팅 그룹에 대한 USAGE 권한이 있어야 합니다. |
| `session.<variable_name>` | 해당 세션 변수의 기본값 | INSERT 태스크의 세션 변수를 설정합니다. 데이터 적재 관련 변수는 [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md#import-configuration-parameters)를 참조하세요. |

작업 속성 `offset`은 `ALTER JOB`으로 CDC 위치를 재설정할 때 사용합니다. 이 속성의 사용 방법과 모든 제약 사항은 [작업 공통 데이터 적재 설정 매개변수](./continuous-load-overview.md#job-common-load-configuration-parameters)를 참조하세요. 새 작업의 초기 위치는 `cdc_stream(...)`에서 설정해야 합니다.
