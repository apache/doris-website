---
{
    "title": "MySQL CDC 테이블 자동 생성 동기화",
    "language": "ko",
    "sidebar_label": "테이블 자동 생성 동기화",
    "description": "Doris Streaming Job으로 MySQL 테이블을 동기화하는 방법을 알아봅니다. 테이블 자동 생성, 필터링, 오프셋, 스냅샷, SSL, 데이터 품질 제어를 다룹니다.",
    "keywords": [
        "MySQL 테이블 자동 생성 동기화",
        "MySQL 데이터베이스 전체 동기화",
        "Doris Streaming Job",
        "Flink CDC",
        "MySQL CDC 실시간 동기화",
        "지속 데이터 적재",
        "전체 및 증분 동기화",
        "테이블 자동 생성"
    ]
}
---

:::caution 실험적 기능

Doris의 지속 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Procedure + Configuration parameters -->
<!-- Applicable scenario: Mirror sync of a whole MySQL database to Doris -->

테이블 자동 생성 동기화는 Doris의 기본 DDL 구문인 `FROM MYSQL (...) TO DATABASE (...)`로 구현됩니다. 동기화 대상은 Doris 데이터베이스이며, Doris는 업스트림 테이블 스키마를 바탕으로 대응하는 다운스트림 테이블을 자동으로 생성합니다. `include_tables`로 동기화 범위를 테이블 하나, 여러 테이블 또는 전체 테이블로 지정할 수 있습니다. 첫 동기화에서는 Doris가 다운스트림 기본 키 테이블을 자동으로 생성하고 기본 키를 업스트림과 동일하게 유지합니다. 이 방식은 SQL 처리가 필요 없고 다운스트림 테이블 스키마가 업스트림을 자동으로 따라야 하는 미러 복제에 적합합니다.

Doris는 [Flink CDC](https://github.com/apache/flink-cdc)를 통합해 MySQL의 변경 로그를 읽고, 테이블 그룹의 전체 데이터와 증분 데이터를 Stream Load로 Doris에 지속적으로 기록합니다. 테이블 자동 생성 동기화에서는 개별 소스 테이블에 대상 테이블 이름을 지정하거나 기본 키에 속하지 않는 열을 제외할 수 있습니다. SQL 식, 행 필터링 또는 데이터 변환이 필요하면 [SQL 매핑을 사용한 MySQL CDC](./continuous-load-mysql-table.md)를 참고하세요.

### 적용 시나리오 {#applicable-scenarios}

- MySQL의 테이블 그룹 또는 데이터베이스 전체를 Doris에 미러링해야 합니다.
- 테이블을 수동으로 생성할 필요 없이 업스트림을 바탕으로 다운스트림 테이블 스키마와 기본 키를 자동으로 생성하고 싶습니다.
- SQL 식, 행 필터링 또는 데이터 변환 없이 대상 테이블 이름을 변경하거나 일부 열을 제외하기만 하면 됩니다.
- 최초 전체 초기화와 이후 증분 변경 사항의 지속적인 수신을 모두 지원해야 합니다.

### 지원 기능 및 제한 사항 {#capabilities-and-limitations}

| 항목 | 설명 |
| --- | --- |
| 일관성 보장 수준 | 현재는 최소 한 번(at-least-once) 처리만 보장합니다. |
| 테이블 유형 | 기본 키가 있는 업스트림 테이블만 동기화할 수 있습니다. 자동으로 생성되는 다운스트림 테이블은 Unique Key 모델을 사용합니다. |
| 권한 | Load 권한이 필요합니다. 다운스트림 테이블이 없으면 Create 권한도 필요합니다. |
| 테이블 자동 생성 | 대상 테이블이 이미 있으면 생성을 건너뜁니다. 필요에 따라 테이블 스키마를 사용자 지정할 수 있습니다. |
| 데이터 처리 | 대상 테이블 이름 변경과 기본 키에 속하지 않는 열의 제외를 지원합니다. SQL 식, 행 필터링, 데이터 변환은 지원하지 않습니다. |

## 사전 요구 사항 {#prerequisites}

테이블 자동 생성 동기화 작업을 만들기 전에 다음 사항을 확인하세요.

1. Doris 클러스터가 배포되어 있고 Load 권한이 있어야 합니다. 테이블을 자동으로 생성하는 경우에는 Create 권한도 필요합니다.
2. MySQL 버전과 호환되는 JDBC 드라이버 JAR 파일이 업로드되어 있고, 파일 이름, 로컬 절대 경로 또는 HTTP 주소로 참조할 수 있어야 합니다. 자세한 내용은 [JDBC Catalog 개요](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)를 참고하세요.
3. MySQL에서 binlog가 활성화되어 있고, 계정에 binlog를 읽을 권한이 있어야 합니다.
4. 데이터베이스 전체를 동기화할지, `include_tables`에 지정한 테이블만 동기화할지 정해야 합니다.

## 빠른 시작 {#quick-start}

<!-- Knowledge type: Procedure -->

### 1단계. 데이터 적재 작업 생성 {#step-1-create-a-load-job}

`<sync-user>`와 `<sync-password>`를 소스 MySQL에 생성한 동기화 계정의 사용자 이름과 비밀번호로 각각 바꿉니다. 사용자 이름에서 `@host` 접미사는 생략합니다.

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)을 사용해 지속 데이터 적재 작업을 생성합니다.

```sql
CREATE JOB multi_table_sync
ON STREAMING
FROM MYSQL (
        "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
        "driver_url" = "mysql-connector-java-8.0.25.jar",
        "driver_class" = "com.mysql.cj.jdbc.Driver",
        "user" = "<sync-user>",
        "password" = "<sync-password>",
        "database" = "test",
        "include_tables" = "user_info,order_info",
        "offset" = "initial"
)
TO DATABASE target_test_db (
    "table.create.properties.replication_num" = "1"  -- Set to 1 for single-BE deployment
)
```

예제의 주요 설정은 다음과 같습니다.

- `database`는 업스트림 MySQL 데이터베이스를 지정합니다. `include_tables`에는 동기화할 테이블을 쉼표로 구분해 나열합니다. 데이터베이스 전체를 동기화하려면 작업을 생성할 때 이 속성을 생략합니다.
- `offset = "initial"`은 먼저 전체 초기화를 수행한 뒤 증분 동기화로 전환한다는 의미입니다. 증분 데이터만 동기화하려면 `latest`로 변경합니다.
- `TO DATABASE target_test_db`는 다운스트림 Doris 데이터베이스를 지정합니다. `table.create.properties.*`로 자동 생성되는 테이블의 복제본 수 등 테이블 속성을 설정합니다.

### 2단계. 데이터 적재 상태 확인 {#step-2-check-load-status}

Streaming Job의 실행 상태는 `jobs("type"="insert")` 테이블 함수로 쿼리합니다.

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING"
             Id: 1765332859199
             Name: multi_table_sync
          Definer: root
      ExecuteType: STREAMING
RecurringStrategy: \N
           Status: RUNNING
       ExecuteSql: FROM MYSQL('include_tables'='user_info,order_info','database'='test','driver_class'='com.mysql.cj.jdbc.Driver','driver_url'='mysql-connector-java-8.0.25.jar','offset'='initial','jdbc_url'='jdbc:mysql://127.0.0.1:3306','user'='<sync-user>' ) TO DATABASE target_test_db ('table.create.properties.replication_num'='1')
       CreateTime: 2025-12-10 10:19:35
 SucceedTaskCount: 1
  FailedTaskCount: 0
CanceledTaskCount: 0
          Comment: 
       Properties: \N
    CurrentOffset: {"ts_sec":"1765284495","file":"binlog.000002","pos":"9350","kind":"SPECIFIC","splitId":"binlog-split","row":"1","event":"2","server_id":"1"}
        EndOffset: \N
    LoadStatistic: {"scannedRows":24,"loadBytes":1146,"fileNumber":0,"fileSize":0}
         ErrorMsg: \N
```

다음 필드를 확인합니다.

- `Status`는 작업의 전반적인 상태를 나타냅니다. 예를 들어 실행 중이면 `RUNNING`으로 표시됩니다.
- `CurrentOffset`은 현재까지 읽은 binlog 위치입니다. 이 값으로 동기화 진행 상황을 추적할 수 있습니다.
- `LoadStatistic`은 스캔한 행 수와 기록한 바이트 수 등의 데이터 적재 통계를 보여 줍니다.
- `ErrorMsg`는 오류 메시지를 보여 줍니다. 작업에 문제가 생기면 이 메시지를 먼저 확인합니다.

### 3단계. 데이터 적재 작업 수정 {#step-3-modify-the-load-job}

인증 정보를 교체하는 등 데이터 소스 연결 설정을 변경하려면 작업을 일시 중지하고 상태가 `PAUSED`인지 확인한 뒤 `ALTER JOB`을 실행합니다.

```sql
ALTER JOB <job_name>
FROM MYSQL (
    "user" = "<sync-user>",
    "password" = "<sync-password>"
)
TO DATABASE target_test_db
```

작업 일시 중지, 재개, 삭제, 태스크 조회 등 일반적인 작업 관리 방법은 [지속 데이터 적재 개요](./continuous-load-overview.md)를 참고하세요.

### 동기화할 테이블 변경 {#change-the-tables-to-sync}

4.2.0부터는 작업이 증분 오프셋을 커밋한 뒤 작업을 일시 중지하면 `include_tables`를 변경할 수 있습니다. 위 작업에 `payment_info`를 추가하려면 새 목록에 `user_info`와 `order_info`를 그대로 둡니다. [CDC 동기화 테이블 변경 절차](./continuous-load-overview.md#change-include-tables)에 따라 오프셋을 확인하고 작업을 일시 중지한 다음 실행 중인 태스크가 끝날 때까지 기다립니다. 그런 다음 동기화할 전체 테이블 목록을 제출합니다.

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

작업이 재개되면 목록에 있는 테이블만 동기화합니다. 목록에 남아 있는 테이블은 커밋된 증분 오프셋부터 동기화를 이어갑니다. Doris는 새로 추가된 각 테이블의 스냅샷을 먼저 생성합니다.

## 데이터 소스 매개변수 {#data-source-parameters}

<!-- Knowledge type: Configuration parameters -->

MySQL 소스(`FROM MYSQL`)는 다음 매개변수를 지원합니다. 연결 정보, 데이터베이스 이름, 드라이버 정보는 필수입니다.

| 매개변수 | 필수 여부 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `jdbc_url` | 예 | - | MySQL JDBC 연결 문자열입니다. |
| `driver_url` | 예 | - | JDBC 드라이버 JAR 파일의 경로입니다. 파일 이름, 로컬 절대 경로 또는 HTTP URL을 지원합니다. 자세한 내용은 [JDBC Catalog 개요](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)를 참고하세요. 4.1.6 / 4.2.0부터 HTTP 및 HTTPS URL을 사용하려면 전역 `ADMIN` 권한이 필요합니다. 이 권한이 없으면 사전 설치된 드라이버를 사용하세요. |
| `driver_class` | 예 | - | JDBC 드라이버 클래스 이름입니다. 예를 들어 `com.mysql.cj.jdbc.Driver`를 지정할 수 있습니다. |
| `user` | 예 | - | 소스 데이터베이스에 있는 동기화 계정의 사용자 이름입니다. `@host` 접미사는 생략합니다. |
| `password` | 예 | - | 같은 동기화 계정의 비밀번호입니다. |
| `database` | 예 | - | MySQL 데이터베이스 이름입니다. |
| `include_tables` | 아니요 | - | 동기화할 테이블 이름을 쉼표로 구분해 지정합니다. 설정하지 않으면 데이터베이스의 모든 테이블을 동기화합니다. |
| `exclude_tables` | 아니요 | - | 동기화에서 제외할 테이블 이름을 쉼표로 구분해 지정합니다. 이 매개변수는 `include_tables`가 설정되지 않은 경우에만 적용됩니다. |
| `table.<table_name>.target_table` | 아니요 | 소스 테이블 이름 | 소스 테이블에 대응하는 Doris 대상 테이블의 이름을 설정합니다. `<table_name>`은 소스 테이블 이름입니다. |
| `table.<table_name>.exclude_columns` | 아니요 | - | 동기화에서 제외할 소스 테이블의 열을 쉼표로 구분해 지정합니다. 지정하는 열은 실제로 존재해야 하며, 기본 키 열은 지정할 수 없습니다. |
| `offset` | 아니요 | `latest` | 동기화 시작 오프셋입니다. `initial`은 전체 및 증분 동기화를 수행합니다. `earliest`는 사용 가능한 가장 이른 binlog 오프셋부터 시작합니다. `latest`는 작업이 시작된 뒤의 변경 사항만 동기화합니다. `{"file":"binlog.000001","pos":"154"}` 또는 `{"gtids":"<gtid_set>"}`처럼 정확한 오프셋을 JSON으로 지정할 수도 있습니다. 전체 동기화만 수행하는 `snapshot`도 지원합니다. |
| `snapshot_split_size` | 아니요 | `40960` | 분할 단위의 크기를 행 수로 지정합니다. 전체 동기화 중에는 테이블을 여러 분할 단위로 나눕니다. 양의 정수여야 합니다. |
| `snapshot_parallelism` | 아니요 | 자동(`1`은 4.1.5의 기본값) | 스냅샷 단계에서 테이블 자동 생성 동기화 태스크가 동시에 스케줄링할 수 있는 분할 단위의 최대 개수입니다. 양의 정수를 지정합니다. 4.1.6 / 4.2.0부터 Doris가 기본값을 자동으로 결정합니다. 개발 버전에서는 작업을 실행하는 BE의 CPU 코어 수를 넷으로 나눕니다. 4.1.6과 4.2.0에서는 둘로 나눕니다. 두 방식 모두 내림을 적용하며 최솟값은 하나입니다. FE 매개변수 [streaming_cdc_max_snapshot_parallelism](../../../../admin-manual/config/fe-config.md#streaming_cdc_max_snapshot_parallelism)은 명시적으로 지정한 값과 자동 계산값 모두에 기본 상한 16을 적용합니다. `server_id`를 설정하고 `snapshot_parallelism`을 생략하면 사용 가능한 ID 수도 자동 계산값의 상한으로 적용됩니다. |
| `server_id` | 아니요 | 자동 생성 | MySQL CDC 리더의 서버 ID입니다. `5400`과 같은 단일 값이나 `5400-5408`과 같은 폐구간을 지원합니다. 범위의 너비는 `snapshot_parallelism` 이상이어야 합니다. |
| `ssl_mode` | 아니요 | `disable` | SSL 모드입니다. 허용되는 값은 `disable`, `require`, `verify-ca`입니다. |
| `ssl_rootcert` | 조건부 필수 | - | `FILE:<file_name>` 형식의 CA 인증서 파일입니다. `ssl_mode`가 `verify-ca`이면 필수입니다. 먼저 [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md)로 파일을 업로드합니다. |

`include_tables`와 `exclude_tables`를 모두 설정하면 `include_tables`가 우선합니다. 다음 `FROM MYSQL` 매개변수 설정은 `orders`와 `customers`를 동기화합니다. `orders`는 `ods_orders`에 기록하고 기본 키에 속하지 않는 열인 `internal_note`는 동기화에서 제외하며, CA 검증을 활성화합니다.

```sql
"include_tables" = "orders,customers",
"table.orders.target_table" = "ods_orders",
"table.orders.exclude_columns" = "internal_note",
"server_id" = "5400-5403",
"ssl_mode" = "verify-ca",
"ssl_rootcert" = "FILE:ca.pem"
```

## 참조 매뉴얼 {#reference-manual}

### 데이터 적재 구문 {#load-statement}

<!-- Knowledge type: Syntax reference -->

테이블 자동 생성 동기화 작업을 생성하는 구문은 다음과 같습니다.

```sql
CREATE JOB <job_name>
[job_properties]
ON STREAMING
[ COMMENT <comment> ]
FROM MYSQL (
    [source_properties]
)
TO DATABASE <target_db> (
    [target_properties]
)
```

각 구성 요소는 다음과 같습니다.

| 구성 요소 | 설명 |
| --- | --- |
| job_name | 작업 이름입니다. |
| job_properties | 작업의 공통 데이터 적재 매개변수를 지정합니다. |
| comment | 작업에 대한 설명을 작성합니다. |
| source_properties | MySQL 소스의 매개변수입니다. |
| target_properties | Doris 대상 데이터베이스의 매개변수입니다. |

`job_properties`는 `max_interval`과 `compute_group`을 지원합니다. 자세한 내용은 [작업의 공통 데이터 적재 설정 매개변수](./continuous-load-overview.md#job-common-load-configuration-parameters)를 참고하세요. 테이블 자동 생성 모드에서는 `session.*`을 사용하지 않습니다.

### Doris 대상 데이터베이스 설정 매개변수 {#doris-target-database-configuration-parameters}

<!-- Knowledge type: Configuration parameters -->

`TO DATABASE`는 다음 선택 매개변수를 지원합니다.

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris가 테이블을 생성할 때 테이블 속성을 추가합니다. 예를 들어 `table.create.properties.replication_num`을 설정할 수 있습니다. |
| `load.strict_mode` | `false` | Stream Load로 데이터를 기록할 때 엄격 모드를 사용할지 지정합니다. 허용되는 값은 `true`와 `false`입니다. |
| `load.max_filter_ratio` | `0` | 샘플링 윈도우에서 허용하는 최대 필터링 비율이며, 범위는 `[0, 1]`입니다. `0`은 오류 행을 필터링할 수 없다는 의미입니다. 샘플링 윈도우의 길이는 `max_interval * 10`초입니다. 윈도우 내 전체 행에서 오류 행이 차지하는 비율이 설정된 최대 비율을 초과하면 작업이 일시 중지됩니다. |

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. 테이블 자동 생성 동기화는 기본 키가 없는 테이블도 지원하나요?**

아니요. 현재 테이블 자동 생성 동기화는 기본 키 테이블(Unique Key)만 지원합니다. 첫 동기화에서는 Doris가 업스트림의 기본 키를 바탕으로 다운스트림 기본 키 테이블을 자동으로 생성합니다.

**Q2. 대상 테이블이 이미 있으면 덮어쓰나요?**

아니요. 테이블 자동 생성 단계에서 대상 테이블이 이미 있으면 생성을 건너뜁니다. 상황에 맞게 테이블 스키마를 사용자 지정할 수 있습니다.

**Q3. 전체 초기화 없이 증분 데이터만 동기화하려면 어떻게 하나요?**

`offset` 매개변수를 `latest`로 설정합니다. 작업은 전체 동기화 단계를 건너뛰고 최신 binlog 위치부터 바로 데이터를 읽기 시작합니다.

**Q4. 테이블 자동 생성 동기화와 SQL 매핑 동기화 중 어떤 방식을 선택해야 하나요?**

- 미러 복제, 테이블 자동 생성, 업스트림과 동일한 테이블 스키마 유지가 필요하면 테이블 자동 생성 동기화를 사용합니다.
- 대상 테이블의 이름을 바꾸거나 기본 키에 속하지 않는 열을 제외하기만 하면 되는 경우에는 테이블 자동 생성 동기화를 사용합니다.
- SQL 식, 행 필터링 또는 데이터 변환이 필요하면 [SQL 매핑을 사용한 MySQL CDC](./continuous-load-mysql-table.md)를 사용합니다.

**Q5. 단일 BE 배포 환경에서 테이블 생성에 실패하면 어떻게 하나요?**

복제본 수를 1로 명시하려면 `TO DATABASE`에 `"table.create.properties.replication_num" = "1"`을 지정합니다.

## 관련 문서 {#related-documents}

- [지속 데이터 적재 개요](./continuous-load-overview.md)
- [SQL 매핑을 사용한 MySQL CDC](./continuous-load-mysql-table.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
- [JDBC Catalog 개요](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)
- [Flink CDC](https://github.com/apache/flink-cdc)
