---
{
    "title": "PostgreSQL CDC 자동 테이블 생성 동기화",
    "language": "ko",
    "sidebar_label": "자동 테이블 생성 동기화",
    "description": "Doris Streaming Job으로 PostgreSQL 테이블을 동기화하는 방법을 알아봅니다. 자동 테이블 생성, 필터링, 복제 리소스, SSL, 데이터 품질 제어를 다룹니다.",
    "keywords": [
        "PostgreSQL 동기화",
        "PostgreSQL CDC",
        "자동 테이블 생성 동기화",
        "데이터베이스 전체 동기화",
        "Streaming Job",
        "Flink CDC",
        "Doris 데이터 수집",
        "PostgreSQL에서 Doris로",
        "전체 및 증분 동기화",
        "자동 테이블 생성"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Operating procedure -->
<!-- Applicable scenario: Continuously sync an entire PostgreSQL database to Doris -->

자동 테이블 생성 동기화는 기본 제공 DDL 구문인 `FROM POSTGRES (...) TO DATABASE (...)`로 구현됩니다. 대상은 Doris 데이터베이스이며, Doris는 업스트림 테이블의 스키마에 따라 해당 다운스트림 테이블을 자동으로 생성합니다. `include_tables`로 동기화 범위를 테이블 하나, 여러 테이블 또는 전체 테이블로 지정할 수 있습니다. 첫 동기화에서 Doris는 다운스트림에 기본 키가 있는 테이블을 자동으로 생성하고 기본 키를 업스트림과 일치시킵니다. 이 방식은 데이터를 SQL로 처리할 필요가 없고 다운스트림 테이블 스키마가 업스트림을 자동으로 따라야 하는 미러 복제에 적합합니다.

Doris는 [Flink CDC](https://github.com/apache/flink-cdc) 기능을 통합해 PostgreSQL에서 변경 로그를 읽고, 테이블 그룹의 전체 데이터와 증분 데이터를 Stream Load로 Doris에 지속적으로 기록합니다. 자동 테이블 생성 동기화에서는 개별 소스 테이블에 대상 테이블 이름을 지정하거나 기본 키 외의 열을 제외할 수 있습니다. SQL 표현식, 행 필터링 또는 데이터 변환이 필요하면 [PostgreSQL CDC SQL 매핑 동기화](./continuous-load-postgresql-table.md)를 참고하세요.

### 사용 사례 {#use-cases}

-   PostgreSQL 데이터베이스 전체 또는 여러 테이블을 Doris에 미러 복제하는 경우
-   테이블을 수동으로 생성하지 않고 다운스트림 테이블 스키마를 업스트림과 일치시키는 경우
-   SQL 표현식, 행 필터링 또는 데이터 변환 없이 간단한 대상 테이블 이름 변경이나 열 제외만 필요한 경우
-   전체 초기화와 지속적인 증분 변경 캡처가 모두 필요한 경우

### 유의 사항 {#notes}

1.  현재는 최소 한 번(at-least-once) 처리만 보장합니다.
2.  업스트림에서 기본 키가 있는 테이블만 동기화할 수 있습니다. 자동으로 생성되는 다운스트림 테이블은 Unique Key 모델을 사용합니다.
3.  Load 권한이 필요합니다. 다운스트림 테이블이 없으면 Create 권한도 필요합니다.
4.  자동 생성 단계에서 이미 존재하는 대상 테이블은 건너뛰므로, 사용자는 용도에 맞게 테이블을 구성할 수 있습니다.

## 빠른 시작 {#quick-start}

<!-- Knowledge type: Operating procedure -->

다음 단계에 따라 PostgreSQL 자동 테이블 생성 동기화 작업을 생성하고 상태를 확인합니다.

### 1단계. 데이터 적재 작업 생성 {#step-1-create-a-load-job}

`<sync-user>`와 `<sync-password>`를 PostgreSQL 소스에 생성한 동기화 계정의 사용자 이름과 비밀번호로 각각 바꿉니다.

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)으로 지속적 데이터 적재 작업을 생성합니다.

```sql
CREATE JOB test_postgres_job
ON STREAMING
FROM POSTGRES (
    "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url" = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "postgres",
    "schema" = "public",
    "include_tables" = "test_tbls",
    "offset" = "latest"
)
TO DATABASE target_test_db (
  "table.create.properties.replication_num" = "1"  -- Set to 1 for single-BE deployments
)
```

### 2단계. 데이터 적재 상태 확인 {#step-2-check-load-status}

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

일시 중지, 재개, 삭제, 태스크 조회 등 일반적인 작업은 [지속적 데이터 적재 개요](./continuous-load-overview.md)를 참고하세요.

### 동기화 대상 테이블 변경

4.2.0부터는 작업이 증분 오프셋을 커밋한 뒤 작업을 일시 중지하면 `include_tables`를 변경할 수 있습니다. `payments` 테이블을 위에서 사용한 `public` 스키마에 생성합니다. 퍼블리케이션을 직접 관리하는 경우 먼저 `payments`를 해당 퍼블리케이션에 추가합니다. [steps for changing CDC tables](./continuous-load-overview.md#change-include-tables)에 따라 오프셋을 확인하고 작업을 일시 중지한 뒤, 실행 중인 태스크가 끝날 때까지 기다립니다. 그런 다음 동기화할 테이블의 전체 목록을 제출합니다.

```sql
ALTER JOB test_postgres_job
FROM POSTGRES ("include_tables" = "test_tbls,payments")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'test_postgres_job';
```

작업을 재개하면 목록에 있는 테이블만 동기화합니다. 목록에 남아 있는 기존 테이블은 커밋된 증분 오프셋부터 동기화를 이어갑니다. Doris는 새로 추가된 테이블마다 먼저 스냅샷을 생성합니다.

## 매개변수 참조 {#parameter-reference}

<!-- Knowledge type: Configuration parameters -->

### 소스 매개변수(PostgreSQL 측) {#source-parameters-postgresql-side}

PostgreSQL 소스 매개변수는 JDBC 연결, 동기화 범위, 전체 스냅샷 분할 방식을 설정합니다. 연결 정보, 드라이버 정보, `database`, `schema`는 필수입니다.

| 매개변수 | 필수 여부 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `jdbc_url` | 예 | - | PostgreSQL JDBC 연결 문자열입니다. |
| `driver_url` | 예 | - | JDBC 드라이버 JAR 파일의 경로입니다. 파일 이름, 로컬 절대 경로 또는 HTTP URL을 사용할 수 있습니다. 자세한 내용은 [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)를 참고하세요. 4.1.6 / 4.2.0부터 HTTP 및 HTTPS URL을 사용하려면 전역 `ADMIN` 권한이 필요합니다. 이 권한이 없으면 사전 설치된 드라이버를 사용하세요. |
| `driver_class` | 예 | - | JDBC 드라이버 클래스 이름입니다. 예를 들어 `org.postgresql.Driver`를 사용할 수 있습니다. |
| `user` | 예 | - | 소스 데이터베이스에 있는 동기화 계정의 사용자 이름입니다. |
| `password` | 예 | - | 같은 동기화 계정의 비밀번호입니다. |
| `database` | 예 | - | PostgreSQL 데이터베이스 이름입니다. JDBC URL에 지정한 데이터베이스 이름과 일치해야 하며, UTF-8로 인코딩했을 때 63바이트를 초과할 수 없습니다. |
| `schema` | 예 | - | 스키마 이름입니다. |
| `include_tables` | 아니요 | - | 동기화할 테이블의 이름을 쉼표로 구분해 지정합니다. 설정하지 않으면 스키마의 모든 테이블을 동기화합니다. |
| `exclude_tables` | 아니요 | - | 동기화에서 제외할 테이블의 이름을 쉼표로 구분해 지정합니다. 이 매개변수는 `include_tables`를 설정하지 않은 경우에만 적용됩니다. |
| `table.<table_name>.target_table` | 아니요 | 소스 테이블 이름 | 소스 테이블에 대응하는 Doris 대상 테이블 이름을 설정합니다. `<table_name>`은 소스 테이블 이름입니다. |
| `table.<table_name>.exclude_columns` | 아니요 | - | 동기화에서 제외할 소스 열을 쉼표로 구분해 지정합니다. 소스 테이블에 존재하는 열만 지정할 수 있으며, 기본 키 열은 제외할 수 없습니다. |
| `offset` | 아니요 | `latest` | 시작 오프셋입니다. `initial`은 전체 및 증분 동기화를 수행하고, `latest`는 작업 시작 이후의 변경 사항만 동기화합니다. `{"lsn":"12345678"}`처럼 정확한 JSON 오프셋을 지정할 수도 있습니다. 전체 동기화만 수행하려면 `snapshot`을 사용할 수 있습니다. PostgreSQL에서는 `earliest`를 지원하지 않습니다. |
| `snapshot_split_size` | 아니요 | `40960` | 분할 단위당 행 수입니다. 전체 동기화 시 테이블을 여러 단위로 나눕니다. 양의 정수여야 합니다. |
| `snapshot_parallelism` | 아니요 | 자동 (`1`은 4.1.6 이전 버전의 기본값) | 스냅샷 단계에서 자동 테이블 생성 동기화 태스크가 동시에 스케줄링할 수 있는 분할 단위의 최대 개수입니다. 양의 정수를 지정합니다. 4.2.1부터는 태스크를 실행하는 BE의 CPU 코어 수의 사분의 일을 내림한 값이 기본값이며, 최솟값은 1입니다. FE 매개변수 [streaming_cdc_max_snapshot_parallelism](../../../../admin-manual/config/fe-config.md#streaming_cdc_max_snapshot_parallelism)은 명시적으로 지정한 값과 자동으로 결정된 값 모두의 상한을 기본적으로 16으로 제한합니다. |
| `slot_name` | 아니요 | `doris_cdc_<job_id>` | 논리 복제 슬롯 이름입니다. 소문자, 숫자, 밑줄만 사용할 수 있고, 첫 문자는 숫자일 수 없으며, 최대 길이는 63자입니다. 사용자 지정 슬롯은 미리 생성해야 하며 Doris가 삭제하지 않습니다. |
| `publication_name` | 아니요 | `doris_pub_<job_id>` | 퍼블리케이션 이름입니다. 이름 지정 규칙은 `slot_name`과 같습니다. 사용자 지정 퍼블리케이션은 미리 생성해야 하고 동기화 대상 테이블을 모두 포함해야 하며, Doris가 삭제하지 않습니다. |
| `ssl_mode` | 아니요 | `disable` | SSL 모드입니다. `disable`, `require`, `verify-ca`를 사용할 수 있습니다. |
| `ssl_rootcert` | 조건부 필수 | - | `FILE:<file_name>` 형식의 CA 인증서 파일입니다. `ssl_mode`가 `verify-ca`이면 필수입니다. 먼저 [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md)로 파일을 업로드합니다. |

`include_tables`와 `exclude_tables`를 모두 설정하면 `include_tables`가 우선 적용됩니다. 다음 `FROM POSTGRES` 매개변수 예시는 `orders`와 `customers`를 동기화합니다. `orders`는 `ods_orders`에 기록하고, 기본 키에 속하지 않는 열인 `internal_note`는 제외합니다. 미리 생성한 논리 복제 리소스를 사용하고 CA 검증을 적용합니다.

```sql
"include_tables" = "orders,customers",
"table.orders.target_table" = "ods_orders",
"table.orders.exclude_columns" = "internal_note",
"slot_name" = "orders_slot",
"publication_name" = "orders_publication",
"ssl_mode" = "verify-ca",
"ssl_rootcert" = "FILE:ca.pem"
```

사용자 지정 복제 슬롯과 퍼블리케이션은 사용자가 관리하며 Streaming Job을 삭제해도 유지됩니다. `slot_name` 또는 `publication_name`을 생략하면 Doris가 해당 리소스를 작업용으로 생성하고, 작업이 삭제될 때 자신이 생성한 리소스를 정리합니다.

### Doris 대상 데이터베이스 매개변수 {#doris-target-database-parameters}

대상 측 매개변수는 자동으로 생성되는 테이블의 속성과 Stream Load의 쓰기 방식을 제어합니다. 다음 매개변수는 모두 선택 사항입니다.

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris가 테이블을 생성할 때 `table.create.properties.replication_num`과 같은 테이블 속성을 추가합니다. |
| `load.strict_mode` | `false` | Stream Load로 데이터를 쓸 때 엄격 모드를 사용할지 지정합니다. `true` 또는 `false`를 사용할 수 있습니다. |
| `load.max_filter_ratio` | `0` | 샘플링 구간에서 허용하는 최대 필터링 비율입니다. 범위는 `[0, 1]`입니다. `0`이면 오류가 있는 행을 필터링할 수 없습니다. 샘플링 구간은 `max_interval * 10`초입니다. 이 구간에서 전체 행 중 오류가 있는 행의 비율이 설정값을 초과하면 작업이 일시 중지됩니다. |

## 참조 {#reference}

<!-- Knowledge type: Syntax reference -->

### 데이터 적재 명령 구문 {#load-command-syntax}

자동 테이블 생성 동기화 작업을 생성하는 구문은 다음과 같습니다.

```sql
CREATE JOB <job_name>
[job_properties]
ON STREAMING
[ COMMENT <comment> ]
FROM POSTGRES (
    [source_properties]
)
TO DATABASE <target_db> (
    [target_properties]
)
```

구문의 각 구성 요소는 다음과 같습니다.

| 구성 요소 | 설명 |
| ----------------- | ------------------------------------------------- |
| job_name          | 작업 이름 |
| job_properties    | 작업의 공통 데이터 적재 매개변수를 지정합니다. |
| comment           | 작업에 대한 설명을 지정합니다. |
| source_properties | PostgreSQL 소스 관련 매개변수입니다. |
| target_properties | Doris 대상 데이터베이스 관련 매개변수입니다. |

`job_properties`에서는 `max_interval`과 `compute_group`을 지원합니다. 자세한 내용은 [작업 공통 데이터 적재 구성 매개변수](./continuous-load-overview.md#job-common-load-configuration-parameters)를 참고하세요. 자동 테이블 생성 모드에서는 `session.*`를 사용하지 않습니다.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Frequently asked questions -->

**Q1: 자동 테이블 생성 동기화와 SQL 매핑 동기화 중 어느 것을 선택해야 하나요?**

-   미러 복제나 자동 테이블 생성이 필요하거나 대상 테이블 이름 변경과 기본 키 외의 열 제외만 필요하면 자동 테이블 생성 동기화를 사용하세요.
-   동기화 파이프라인에서 SQL 표현식, 행 필터링 또는 데이터 변환이 필요하면 [PostgreSQL CDC SQL 매핑 동기화](./continuous-load-postgresql-table.md)를 사용하세요.

**Q2: 기본 키가 없는 테이블도 동기화할 수 있나요?**

현재는 기본 키가 있는 테이블만 동기화할 수 있습니다. 기본 키가 없는 테이블은 아직 지원하지 않습니다.

**Q3: BE 한 대로 배포한 환경에서 테이블 생성에 실패하면 어떻게 해야 하나요?**

기본 복제본 수와 사용 가능한 BE 수가 일치하지 않는 문제를 방지하려면 `"table.create.properties.replication_num" = "1"`을 명시적으로 설정해야 합니다. 이 설정은 `TO DATABASE` 절에 지정합니다.

**Q4: 대상 테이블이 이미 있으면 덮어쓰나요?**

아니요. 자동 테이블 생성 단계에서는 이미 존재하는 대상 테이블을 건너뜁니다. 필요에 따라 테이블 스키마를 미리 구성할 수 있습니다.

**Q5: 전체 동기화 단계를 건너뛰고 증분 데이터만 동기화하려면 어떻게 해야 하나요?**

작업을 생성할 때 `offset`을 `latest`로 설정하면 처음에 지정한 테이블의 증분 변경 사항만 동기화합니다. 4.2.0부터는 이 설정을 사용하더라도 이후 `ALTER JOB`으로 추가하는 모든 테이블에 대해 Doris가 전체 스냅샷을 생성합니다.

## 관련 문서 {#related-docs}

-   [PostgreSQL CDC SQL 매핑 동기화](./continuous-load-postgresql-table.md)
-   [지속적 데이터 적재 개요](./continuous-load-overview.md)
-   [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
-   [JDBC Catalog 개요](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)
