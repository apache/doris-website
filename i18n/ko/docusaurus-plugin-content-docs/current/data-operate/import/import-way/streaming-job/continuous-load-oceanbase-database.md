---
{
    "title": "OceanBase CDC 자동 테이블 생성 동기화",
    "language": "ko",
    "sidebar_label": "자동 테이블 생성 동기화",
    "description": "Streaming Job을 사용해 OceanBase MySQL 호환 모드에서 기본 키가 있는 테이블의 전체 데이터와 증분 데이터를 Doris로 지속적으로 동기화하는 방법을 설명합니다.",
    "keywords": [
        "OceanBase 자동 테이블 생성 동기화",
        "OceanBase CDC",
        "OBBinlog",
        "Doris Streaming Job",
        "지속적 데이터 적재",
        "전체 및 증분 동기화",
        "자동 테이블 생성"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Procedure + Configuration parameters -->
<!-- Applicable scenario: Mirror an OceanBase database in MySQL compatibility mode to Doris -->

OceanBase CDC 자동 테이블 생성 동기화에는 `FROM OCEANBASE (...) TO DATABASE (...)` 구문을 사용합니다. Doris는 OBBinlog 서비스를 통해 전체 데이터와 증분 데이터를 읽고, 업스트림 스키마를 바탕으로 Doris에 Unique Key 테이블을 자동으로 생성합니다. `include_tables`를 사용하면 데이터베이스에서 단일 테이블, 여러 테이블 또는 모든 테이블을 동기화할 수 있습니다.

OceanBase CDC의 지속적 데이터 적재는 현재 OceanBase MySQL 호환 모드와 자동 테이블 생성 동기화만 지원합니다. Oracle 호환 모드와 SQL 매핑 동기화는 지원하지 않습니다.

### 적용 시나리오 {#applicable-scenarios}

- OceanBase의 테이블 그룹이나 데이터베이스 전체를 Doris에 미러링합니다.
- Doris가 업스트림 스키마를 바탕으로 대상 테이블과 기본 키를 생성하도록 합니다.
- 초기 전체 데이터 적재를 수행한 뒤 증분 변경 사항을 지속적으로 동기화합니다.
- SQL 표현식, 행 필터, 데이터 변환 없이 대상 테이블 이름을 바꾸거나 열을 제외합니다.

### 기능 및 제한 사항 {#capabilities-and-limitations}

| 항목 | 설명 |
| --- | --- |
| 호환 모드 | OceanBase MySQL 호환 모드만 지원 |
| 동기화 방식 | 자동 테이블 생성 동기화만 지원. SQL 매핑 동기화는 지원하지 않음 |
| 일관성 보장 방식 | 최소 한 번 처리 |
| 테이블 유형 | 업스트림 테이블에는 기본 키가 있어야 하며, 자동으로 생성되는 Doris 테이블은 Unique Key 모델을 사용 |
| 권한 | Load 권한이 필요하며, 대상 테이블이 없으면 Create 권한도 필요 |
| 스키마 변경 | `ADD COLUMN`과 `DROP COLUMN`을 동기화합니다. 자세한 내용은 [스키마 변경 동기화](./schema-change-oceanbase.md)를 참조하세요. |
| 데이터 유형 | MySQL 호환 유형 변환을 사용합니다. 자세한 내용은 [데이터 유형 매핑](./data-type-mapping-oceanbase.md)을 참조하세요. |

## 사전 요구 사항 {#prerequisites}

작업을 생성하기 전에 다음 사항을 확인하세요.

1. OceanBase가 MySQL 호환 모드로 실행되어야 합니다. Doris는 작업을 생성할 때 `SHOW VARIABLES LIKE 'ob_compatibility_mode'`를 실행해 모드를 확인합니다.
2. OBBinlog 서비스가 배포되어 있고 사용할 수 있어야 합니다. 서비스의 MySQL 프로토콜 엔드포인트에서 `SHOW MASTER STATUS`를 실행하면 유효한 binlog 파일과 위치가 반환되어야 합니다.
3. Doris FE, BE, CDC Client에서 OBBinlog 서비스에 접속할 수 있어야 합니다.
4. 호환되는 MySQL Connector/J 드라이버를 사용할 수 있어야 하며, `jdbc_url`은 `jdbc:mysql://`로 시작해야 합니다.
5. 소스 계정은 동기화 범위에 속하는 테이블, 스키마, binlog를 읽을 수 있어야 합니다.
6. 동기화할 모든 업스트림 테이블에는 기본 키가 있어야 합니다.

## 빠른 시작 {#quick-start}

### 1단계: 데이터 적재 작업 생성 {#step-1-create-a-load-job}

다음 예제는 `users`와 `orders` 테이블을 동기화합니다. 소스 데이터베이스는 `source_db`입니다.

```sql
CREATE JOB oceanbase_db_sync
ON STREAMING
FROM OCEANBASE (
    "jdbc_url" = "jdbc:mysql://127.0.0.1:2883",
    "driver_url" = "mysql-connector-j-8.4.0.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "root@test",
    "password" = "123456",
    "database" = "source_db",
    "include_tables" = "users,orders",
    "offset" = "initial"
)
TO DATABASE target_db (
    "table.create.properties.replication_num" = "1"
);
```

- `jdbc_url`은 OBBinlog 서비스의 MySQL 프로토콜 포트를 가리킵니다. 배포 환경에 설정된 포트를 사용하세요.
- `offset = "initial"`로 설정하면 기존 행을 먼저 적재한 뒤 binlog 변경 사항을 지속적으로 동기화합니다.
- `include_tables`를 생략하면 `database`에서 동기화 요건을 충족하는 모든 테이블을 동기화합니다.
- 단일 BE 배포에서는 `replication_num`을 `1`로 설정하세요. 운영 환경에서는 클러스터 규모에 맞게 복제본 수를 설정하세요.

### 2단계: 데이터 적재 상태 확인 {#step-2-check-load-status}

```sql
SELECT Name, Status, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = "oceanbase_db_sync";
```

작업이 정상적으로 실행 중이면 `Status`는 `RUNNING`입니다.

```text
+-------------------+---------+-----------------------------------------------+----------+
| Name              | Status  | CurrentOffset                                 | ErrorMsg |
+-------------------+---------+-----------------------------------------------+----------+
| oceanbase_db_sync | RUNNING | {"file":"binlog.000001","pos":"154", ...} | NULL     |
+-------------------+---------+-----------------------------------------------+----------+
```

### 3단계: 증분 동기화 확인 {#step-3-verify-incremental-sync}

OceanBase 소스 테이블에서 `INSERT`, `UPDATE` 또는 `DELETE`를 실행한 뒤, 해당 Doris 테이블에 쿼리를 실행해 변경 사항이 동기화되었는지 확인하세요.

```sql
SELECT * FROM target_db.users ORDER BY id;
```

일시 중지, 재개, 삭제 및 Task 쿼리 방법은 [지속적 데이터 적재 개요](./continuous-load-overview.md#common-operations)를 참조하세요.

### 동기화할 테이블 변경 {#change-the-tables-to-sync}

4.2.0부터는 작업이 증분 오프셋을 커밋한 뒤 작업을 일시 중지하면 `include_tables`를 변경할 수 있습니다. `orders`의 동기화를 중단하고 `users`의 동기화를 계속하려면 `users`만 지정하세요. `orders`에 대응하는 대상 테이블의 기존 데이터는 유지됩니다. [CDC 동기화 테이블 변경 절차](./continuous-load-overview.md#change-include-tables)에 따라 오프셋을 확인하고 작업을 일시 중지한 뒤 실행 중인 태스크가 모두 끝날 때까지 기다리세요. 그런 다음 동기화할 테이블의 전체 목록을 제출하세요.

```sql
ALTER JOB oceanbase_db_sync
FROM OCEANBASE ("include_tables" = "users")
TO DATABASE target_db;
RESUME JOB WHERE jobname = 'oceanbase_db_sync';
```

작업이 재개되면 목록에 있는 테이블만 동기화합니다. 목록에 남아 있는 테이블은 커밋된 증분 오프셋부터 동기화를 이어갑니다. Doris는 새로 추가된 각 테이블의 스냅샷을 먼저 생성합니다.

## 데이터 소스 매개변수 {#data-source-parameters}

| 매개변수 | 필수 여부 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `jdbc_url` | 예 | - | OBBinlog 서비스의 JDBC 연결 문자열입니다. `jdbc:mysql://`로 시작해야 합니다. |
| `driver_url` | 예 | - | MySQL Connector/J 드라이버 JAR 파일의 경로입니다. 파일 이름, 로컬 절대 경로 또는 HTTP URL을 사용할 수 있습니다. 4.1.6 / 4.2.0부터는 HTTP 및 HTTPS URL을 사용하려면 전역 `ADMIN` 권한이 필요합니다. 이 권한이 없으면 사전 설치된 드라이버를 사용하세요. |
| `driver_class` | 예 | - | MySQL JDBC 드라이버 클래스입니다. 예를 들어 `com.mysql.cj.jdbc.Driver`를 사용할 수 있습니다. |
| `user` | 예 | - | OceanBase 사용자 이름입니다. OceanBase에서 요구하는 사용자 이름 형식에 따라 테넌트 정보를 포함하세요. |
| `password` | 예 | - | OceanBase 사용자의 비밀번호입니다. |
| `database` | 예 | - | OceanBase 데이터베이스 이름입니다. |
| `include_tables` | 아니요 | - | 동기화할 테이블 이름을 쉼표로 구분해 지정합니다. 생략하면 데이터베이스의 모든 테이블을 동기화합니다. |
| `exclude_tables` | 아니요 | - | 동기화에서 제외할 테이블 이름을 쉼표로 구분해 지정합니다. 이 매개변수는 `include_tables`가 설정되지 않은 경우에만 적용됩니다. |
| `table.<table_name>.target_table` | 아니요 | 소스 테이블 이름 | 소스 테이블에 대응하는 Doris 대상 테이블의 이름을 지정합니다. |
| `table.<table_name>.exclude_columns` | 아니요 | - | 소스 테이블에서 제외할 비키 열의 이름을 쉼표로 구분해 지정합니다. 지정한 열은 모두 실제로 존재해야 하며, 기본 키 열은 제외할 수 없습니다. |
| `offset` | 아니요 | `latest` | 동기화 시작 위치입니다. `initial`은 전체 및 증분 데이터를 동기화합니다. `snapshot`은 전체 데이터만 동기화합니다. `earliest`는 사용 가능한 가장 이른 binlog 위치에서 시작합니다. `latest`는 작업이 시작된 후 발생한 변경 사항만 동기화합니다. `{"file":"binlog.000001","pos":"154"}`와 같이 정확한 위치를 지정할 수도 있습니다. |
| `snapshot_split_size` | 아니요 | `40960` | 전체 동기화 단계에서 각 분할에 포함할 행 수입니다. 양의 정수여야 합니다. |
| `snapshot_parallelism` | 아니요 | 자동 (`1`은 4.1.6 이전 버전의 기본값) | 스냅샷 단계에서 자동 테이블 생성 동기화 태스크가 동시에 예약할 수 있는 최대 분할 수입니다. 양의 정수를 지정하세요. 4.2.1부터 기본값은 태스크를 실행하는 BE의 CPU 코어 수의 사분의 일을 내림한 값이며, 최솟값은 1입니다. FE 매개변수 [streaming_cdc_max_snapshot_parallelism](../../../../admin-manual/config/fe-config.md#streaming_cdc_max_snapshot_parallelism)은 명시적으로 설정한 값과 자동으로 계산된 값 모두에 상한을 적용합니다. 기본 상한은 16입니다. `server_id`를 설정하고 `snapshot_parallelism`을 생략하면 사용 가능한 ID 수도 자동으로 계산되는 값의 상한이 됩니다. |
| `skip_snapshot_backfill` | 아니요 | `true` | 스냅샷 단계에서 binlog 백필을 건너뛸지 여부입니다. 자동 테이블 생성 동기화는 최소 한 번 처리를 보장합니다. |
| `server_id` | 아니요 | 자동 생성 | CDC 리더의 서버 ID입니다. `5400`과 같은 단일 값이나 `5400-5408`과 같은 닫힌 구간을 지정할 수 있습니다. 이 구간에는 ID가 최소 `snapshot_parallelism`개 포함되어야 합니다. |
| `ssl_mode` | 아니요 | `disable` | SSL 모드입니다. `disable`, `require`, `verify-ca` 중에서 지정할 수 있습니다. |
| `ssl_rootcert` | 조건부 필수 | - | `ssl_mode`가 `verify-ca`이면 필수입니다. `FILE:<file_name>` 형식을 사용하고 [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md)로 파일을 먼저 업로드하세요. |

`schema`, `slot_name`, `publication_name` 매개변수는 지원하지 않습니다. 이 중 하나라도 지정하면 작업 생성이 실패합니다.

## 참조 매뉴얼 {#reference-manual}

### 데이터 적재 구문 {#load-statement}

```sql
CREATE JOB <job_name>
[job_properties]
ON STREAMING
[COMMENT <comment>]
FROM OCEANBASE (
    [source_properties]
)
TO DATABASE <target_db> (
    [target_properties]
);
```

| 구성 요소 | 설명 |
| --- | --- |
| `job_name` | 작업 이름입니다. |
| `job_properties` | `max_interval`, `compute_group` 등 공통 작업 매개변수입니다. |
| `comment` | 작업에 대한 주석입니다. |
| `source_properties` | OceanBase 데이터 소스 매개변수입니다. |
| `target_properties` | Doris 대상 데이터베이스 매개변수입니다. |

### Doris 대상 데이터베이스 매개변수 {#doris-target-database-parameters}

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris가 테이블을 생성할 때 테이블 속성을 추가합니다. 예를 들어 `table.create.properties.replication_num`을 지정할 수 있습니다. |
| `load.strict_mode` | `false` | Stream Load의 엄격 모드를 활성화할지 여부입니다. |
| `load.max_filter_ratio` | `0` | 샘플링 구간에서 허용되는 최대 필터링 비율입니다. 설정 범위는 `[0, 1]`입니다. 비율이 설정값을 초과하면 작업이 일시 중지됩니다. |

## 고려 사항 및 모범 사례 {#considerations-and-best-practices}

- 운영 환경에서 동기화 범위를 넓히기 전에 소수의 테이블로 OBBinlog 연결 상태, 데이터 유형 매핑, 증분 동기화 지연 시간을 확인하세요.
- `include_tables`로 동기화 범위를 명시하면 나중에 추가되는 관련 없는 테이블이 자동으로 포함되는 것을 방지할 수 있습니다.
- 지원하지 않는 비키 열은 `table.<table_name>.exclude_columns`로 제외하세요. 기본 키 열은 제외할 수 없습니다.
- 지원하지 않는 스키마 변경을 적용하기 전에 작업을 일시 중지하세요. Doris 테이블에 호환되는 변경을 적용한 뒤 작업을 재개하세요.
- `CurrentOffset`, `LagBytes`, `ErrorMsg`를 모니터링해 작업이 계속 진행 중이며 자동으로 일시 중지되지 않았는지 확인하세요.

## 자주 묻는 질문 {#faq}

**Q1: OceanBase Oracle 호환 모드를 지원하나요?**

지원하지 않습니다. Doris는 작업을 생성할 때 `ob_compatibility_mode`를 확인하며, MySQL 호환 모드에서만 작업 생성을 허용합니다.

**Q2: SQL 매핑 동기화를 지원하나요?**

지원하지 않습니다. 현재 OceanBase는 `FROM OCEANBASE (...) TO DATABASE (...)`를 사용하는 자동 테이블 생성 동기화만 지원합니다.

**Q3: 작업이 시작된 후 발생한 변경 사항만 동기화하려면 어떻게 해야 하나요?**

`offset`을 `latest`로 설정하세요. 작업이 `RUNNING` 상태에 도달하기 전에 이미 존재하던 행은 스냅샷을 통해 적재되지 않습니다.

**Q4: 대상 테이블이 이미 있으면 덮어쓰나요?**

덮어쓰지 않습니다. 자동 테이블 생성 과정에서 이미 존재하는 대상 테이블은 건너뜁니다. 대상 테이블의 기본 키와 열 유형이 소스 테이블과 호환되는지 확인하세요.

## 관련 문서 {#related-documents}

- [지속적 데이터 적재 개요](./continuous-load-overview.md)
- [OceanBase 스키마 변경 동기화](./schema-change-oceanbase.md)
- [OceanBase 데이터 유형 매핑](./data-type-mapping-oceanbase.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
