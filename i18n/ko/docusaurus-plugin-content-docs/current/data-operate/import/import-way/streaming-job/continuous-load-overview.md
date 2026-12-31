---
{
    "title": "지속적 데이터 적재 개요",
    "language": "ko",
    "sidebar_label": "개요",
    "description": "MySQL, PostgreSQL, OceanBase, S3, Google Cloud Storage, Azure Blob Storage에서 사용할 수 있는 Doris Streaming Job 모드를 비교하고 작업을 모니터링하고 관리하는 방법을 알아봅니다.",
    "keywords": [
        "Doris 지속적 데이터 적재",
        "Streaming Job",
        "MySQL 실시간 동기화",
        "PostgreSQL 실시간 동기화",
        "OceanBase 실시간 동기화",
        "S3 지속적 데이터 적재",
        "Google Cloud Storage",
        "Azure Blob Storage",
        "SQL 매핑 동기화",
        "자동 테이블 생성 동기화",
        "exactly-once",
        "at-least-once",
        "autoResume"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능으로, Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Feature overview + architecture selection decision -->
<!-- Applicable scenarios: Real-time data ingestion selection / continuous load operations -->

Doris는 **Streaming Job**을 통해 여러 데이터 소스의 데이터를 Doris 테이블에 지속적으로 적재할 수 있습니다. 작업을 제출하면 Doris가 데이터 적재 작업을 계속 실행하여 소스에서 데이터를 실시간으로 읽고 Doris 테이블에 씁니다.

이 문서는 다음 질문에 답합니다.

- 지속적 데이터 적재는 어떤 데이터 소스와 동기화 모드를 지원하나요?
- SQL 매핑 동기화와 자동 테이블 생성 동기화 중 어떤 방식을 선택해야 하나요?
- 작업 상태는 어떻게 전환되며 자동 복구는 어떻게 이루어지나요?
- 일상적인 운영에서 데이터 적재 작업을 어떻게 조회하고 일시 중지하고 재개하고 삭제하나요?
- [작업 상태와 적체량을 모니터링](#monitoring-metrics)하려면 어떻게 해야 하나요?
- FE와 작업의 공통 구성 매개변수에는 무엇이 있나요?

## 지원되는 데이터 소스와 동기화 모드 {#supported-data-sources-and-sync-modes}

지속적 데이터 적재는 다음 데이터 소스와 동기화 모드를 지원합니다. S3 알림 기반 적재와 일회성 적재는 4.1.6(4.1 계열) 및 4.2.0(4.2 계열)부터 지원됩니다.

| 데이터 소스 | 지원 버전 | SQL 매핑 동기화 | 자동 테이블 생성 동기화 | 구성 가이드 |
| :--- | :--- | :--- | :--- | :--- |
| MySQL | 5.6, 5.7, 8.0.x | [MySQL CDC with SQL Mapping](./continuous-load-mysql-table.md) | [MySQL CDC with Auto Table Creation](./continuous-load-mysql-database.md) | [Generic MySQL](./prerequisites/generic-mysql.md) · [Amazon RDS MySQL](./prerequisites/amazon-rds-mysql.md) · [Amazon Aurora MySQL](./prerequisites/amazon-aurora-mysql.md) · [Azure MySQL](./prerequisites/azure-mysql.md) · [Google Cloud SQL for MySQL](./prerequisites/cloud-sql-mysql.md) |
| PostgreSQL | 14, 15, 16, 17 | [PostgreSQL CDC with SQL Mapping](./continuous-load-postgresql-table.md) | [PostgreSQL CDC with Auto Table Creation](./continuous-load-postgresql-database.md) | [Generic PostgreSQL](./prerequisites/generic-postgresql.md) · [Amazon RDS PostgreSQL](./prerequisites/amazon-rds-postgresql.md) · [Amazon Aurora PostgreSQL](./prerequisites/amazon-aurora-postgresql.md) · [Azure PostgreSQL](./prerequisites/azure-postgresql.md) · [Google Cloud SQL for PostgreSQL](./prerequisites/cloud-sql-postgresql.md) |
| OceanBase | MySQL 호환 모드 | - | [OceanBase CDC with Auto Table Creation](./continuous-load-oceanbase-database.md) | - |
| S3 | - | [S3 Continuous Load](./continuous-load-s3.md) | - | - |
| Google Cloud Storage | - | [Ordered ingestion](./continuous-load-gcs-ordered.md) · [One-time ingestion](./continuous-load-gcs-one-time.md) | - | [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) |
| Azure Blob Storage | Doris 4.2.0+ | [Ordered ingestion](./continuous-load-azure-ordered.md) · [One-time ingestion](./continuous-load-azure-one-time.md) | - | [Azure Blob connection settings](../../../../lakehouse/storages/azure-blob.md) |

업스트림의 열 데이터 타입이 Doris 데이터 타입에 어떻게 매핑되는지는 [MySQL](./data-type-mapping-mysql.md), [PostgreSQL](./data-type-mapping-postgresql.md), [OceanBase](./data-type-mapping-oceanbase.md)의 데이터 타입 매핑 문서를 참조하세요.

## 동기화 방식 선택 {#how-to-choose-a-sync-method}

<!-- Knowledge type: Architecture selection decision -->

SQL 매핑 동기화와 자동 테이블 생성 동기화는 **내부 동작 방식이 완전히 다른** 두 가지 지속적 데이터 적재 방식입니다. 동기화할 테이블 수만으로는 방식을 결정할 수 없습니다. **자동 테이블 생성 동기화에서도 `include_tables`를 사용해 단일 테이블만 동기화할 수 있으므로**, 필요한 기능에 따라 방식을 선택하세요.

### 기능 비교 {#capability-comparison}

| 기능 | SQL 매핑 동기화 | 자동 테이블 생성 동기화 |
| :--- | :--- | :--- |
| 내부 동작 방식 | 작업 + TVF (`INSERT INTO tbl SELECT * FROM tvf()`) | 작업 + 데이터베이스 전체를 대상으로 하는 네이티브 DDL (`FROM src TO DATABASE db`) |
| 대상 단위 | 기존 Doris 테이블 | Doris 데이터베이스 컨테이너 |
| 동기화 범위 | 단일 테이블 | 테이블 하나, 여러 테이블 또는 데이터베이스 전체(`include_tables`로 제어) |
| 자동 테이블 생성 | 테이블을 미리 생성해야 함 | 첫 동기화 시 기본 키 테이블을 자동으로 생성 |
| SQL 활용 범위 | 열 매핑, 필터링, 변환 지원(SELECT 절) | 대상 테이블 이름 변경과 키에 포함되지 않는 열 제외를 지원합니다. SQL 표현식, 행 필터링, 데이터 변환은 지원하지 않습니다. |
| 보장하는 처리 의미론 | CDC는 4.2.1부터 기본적으로 at-least-once를 보장합니다. S3 스캔은 exactly-once를 보장하고 S3 알림은 at-least-once를 보장합니다. | at-least-once |
| 필요 권한 | Load | Load + Create(테이블을 자동으로 생성하는 경우) |
| 대표 사용 사례 | SQL 표현식, 타입 변환 또는 조건부 필터링이 필요한 실시간 동기화 | 데이터베이스 전체 또는 테이블 그룹의 미러 복제. 대상 테이블 이름 변경이나 열 제외와 같은 간단한 조정이 가능합니다. |

### 방식 선택 기준 {#selection-recommendations}

- **SQL로 데이터를 변환해야 하는 경우** -> **SQL 매핑 동기화**를 선택합니다.
- **Doris가 테이블을 자동으로 생성하고 하나의 구성으로 테이블 그룹을 동기화하도록 하려는 경우** -> **자동 테이블 생성 동기화**를 선택합니다.
- **데이터 소스가 OceanBase인 경우** -> 현재 MySQL 호환 모드에서 자동 테이블 생성 동기화만 지원됩니다.
- **데이터 소스가 S3 객체 스토리지인 경우** -> S3 TVF를 사용하는 SQL 매핑 동기화만 지원됩니다.
- **Google Cloud Storage 및 Azure Blob Storage**는 객체 이름이 사전식 순서에 따라 증가하는 경우 순서 기반 적재를 지원합니다. 적재할 파일 집합이 정해져 있거나 백필이 필요한 경우에는 일회성 적재를 사용합니다. 어느 소스도 알림 기반 적재를 지원하지 않습니다.

## 작업 상태 전환 {#job-state-transitions}

<!-- Knowledge type: Runtime mechanism -->

Streaming Job은 실행 중 아래 상태를 오갑니다. **SQL 매핑 동기화와 자동 테이블 생성 동기화는 동일한 상태 머신을 따릅니다.**

![작업 상태 전환 흐름](/images/next/data-operate/streaming-job/job-state-flow.jpg)

### 상태 설명 {#state-descriptions}

| 상태 | 의미 |
| :--- | :--- |
| **PENDING** | 작업은 생성되었으며, 아직 하위 작업이 스케줄링되지 않은 상태입니다. 다음 스케줄링 주기에 `StreamingTask`를 생성합니다. |
| **RUNNING** | 하위 작업이 생성되어 실행 중입니다. 소스에서 증분 데이터를 읽어 Doris에 씁니다. |
| **FINISHED** | 소스 데이터를 모두 처리하여 작업이 종료된 상태입니다. `ONE_TIME` 작업은 마지막 배치가 커밋된 후 종료됩니다. `ORDERED_LIST` 및 `NOTIFICATION` 작업은 새 파일이 없어도 계속 실행됩니다. |
| **PAUSED** | 하위 작업이 실패하여 작업이 자동으로 일시 중지되고 `failReason`이 기록됩니다. `ErrorMsg` 필드에서 원인을 확인할 수 있습니다. 이 필드는 `select * from jobs(...)`의 결과에 포함됩니다. |

### 자동 복구(autoResume) {#automatic-recovery-autoresume}

작업이 `PAUSED` 상태로 전환되면 스케줄러가 **지수 백오프 전략**에 따라 주기적으로 복구를 시도합니다. 복구된 작업은 `PENDING` 상태로 돌아가 하위 작업을 계속 생성합니다. **네트워크 지터나 업스트림의 일시적인 서비스 중단 등 일시적 장애는 수동 개입 없이 자동으로 처리됩니다.**

4.1.6 / 4.2.0부터 Doris가 지원하지 않는 스키마 변경을 감지하면 작업이 `[SCHEMA_CHANGE_UNSUPPORTED]`와 함께 일시 중지되며 **자동으로 재개되지 않습니다**. 먼저 호환되는 대상 테이블을 확인하고 준비한 다음, `RESUME JOB`을 수동으로 실행하여 이번 변경 사항을 수락합니다.

상황에 맞는 명령을 사용하세요.

- **즉시 재개하거나 문제 해결 후 수동으로 시작**하려면 [`RESUME JOB`](#resume-a-load-job)을 사용합니다.
- **완전히 중지하고 스케줄링을 중단**하려면 [`PAUSE JOB`](#pause-a-load-job)(수동으로 일시 중지한 작업은 autoResume으로 재개되지 않음) 또는 [`DROP JOB`](#delete-a-load-job)을 사용합니다.

### CDC 작업의 실행 계정과 실패 처리 {#cdc-task-identity-and-failure-handling}

4.1.5부터 Streaming CDC는 데이터 쓰기, 테이블 메타데이터 쿼리, 스키마 변경을 작업을 생성한 Doris 계정으로 수행합니다. 기존의 고정 관리자 계정은 사용하지 않습니다. 생성자에게는 대상 테이블에 대한 `LOAD` 권한, 자동 테이블 생성에 필요한 `CREATE` 권한, 스키마 동기화에 필요한 `ALTER` 권한과 해당 테이블을 볼 수 있는 권한이 필요합니다. 실행 중 권한을 회수하면 이후 하위 작업에도 영향을 미칩니다. 작업에 기록된 생성자에게 부여된 권한을 확인하세요.

`cdc_stream()`을 사용하는 Streaming INSERT 하위 작업이 실패하면 일반적인 작업 재시도 절차를 거치지 않습니다. `jobs()`와 `tasks()`에서 오류를 확인하고, 소스나 권한 문제를 해결한 다음 작업 상태에 따라 재개하세요. 실패한 작업이 자동으로 다시 실행된다고 가정하지 마세요.

## 일반 운영 작업 {#common-operations}

<!-- Knowledge type: Operational steps -->

### 데이터 적재 상태 조회 {#view-load-status}

Streaming 유형의 모든 Insert 작업을 조회합니다.

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

결과 열은 다음과 같습니다.

| 열 | 설명 |
| --- | --- |
| ID | 작업 ID |
| NAME | 작업 이름 |
| Definer | 작업 정의자 |
| ExecuteType | 작업 스케줄링 유형(*ONE_TIME/RECURRING/STREAMING/MANUAL*) |
| RecurringStrategy | 일반 Insert에서 사용하는 반복 실행 전략입니다. ExecuteType=Streaming이면 비어 있습니다. |
| Status | 작업 상태 |
| ExecuteSql | 작업의 Insert SQL 문 |
| CreateTime | 작업 생성 시각 |
| SucceedTaskCount | 성공한 하위 작업 수 |
| FailedTaskCount | 실패한 하위 작업 수 |
| CanceledTaskCount | 취소된 하위 작업 수 |
| Comment | 작업 설명 |
| Properties | 작업 속성 |
| CurrentOffset | 작업이 처리를 완료한 오프셋입니다. ExecuteType=Streaming일 때만 설정됩니다. |
| EndOffset | 소스에서 가장 최근에 관측한 위치입니다. `ExecuteType=STREAMING`일 때만 설정됩니다. S3 알림 모드에서 `fileName`은 배치 위치를 나타내고, `lagMessages`는 SQS에 쌓인 가시 메시지 수의 추정치를 나타냅니다. |
| LoadStatistic | 작업 통계 |
| ErrorMsg | 작업 오류 메시지 |
| JobRuntimeMsg | 작업 실행 시 참고 정보 |
| LagBytes | 소스 로그(MySQL / OceanBase binlog 또는 PostgreSQL WAL)에 쌓인 데이터의 바이트 수입니다. `-1`은 현재 값을 확인할 수 없음을 나타냅니다. 예를 들어 소스가 S3이거나 전체 스냅샷을 처리하는 단계가 이에 해당합니다. |
| LastSourceEventTimestamp | 커밋된 오프셋에 기록된 최신 소스 이벤트의 타임스탬프(Unix 시간, 초 단위)입니다. 값을 확인할 수 없으면 비어 있습니다. |
| LastTaskSuccessTime | 가장 최근에 성공한 하위 작업의 완료 시각 |

### 하위 작업 상태 조회 {#view-task-status}

작업 ID로 해당 작업의 모든 하위 작업을 조회합니다.

```sql
select * from tasks("type"="insert") where jobId='<job_id>';
```

결과 열은 다음과 같습니다.

| 열 | 설명 |
| --- | --- |
| TaskId | 하위 작업 ID |
| JobID | 작업 ID |
| JobName | 작업 이름 |
| Label | 하위 작업이 데이터 적재에 사용하는 레이블 |
| Status | 하위 작업 상태 |
| ErrorMsg | 하위 작업 실패 메시지 |
| CreateTime | 하위 작업 생성 시각 |
| StartTime | 하위 작업 시작 시각 |
| FinishTime | 하위 작업 종료 시각 |
| LoadStatistic | 하위 작업 통계 |
| User | 하위 작업을 실행한 사용자 |
| RunningOffset | 하위 작업이 현재 동기화 중인 오프셋 정보입니다. Job.ExecuteType=Streaming일 때만 설정됩니다. |

### 데이터 적재 작업 일시 중지 {#pause-a-load-job}

지정한 작업을 수동으로 일시 중지합니다. 이렇게 일시 중지된 작업은 autoResume으로 재개되지 않습니다.

```sql
PAUSE JOB WHERE jobname = <job_name>;
```

### 데이터 적재 작업 재개 {#resume-a-load-job}

`PAUSED` 상태의 작업을 재개합니다.

```sql
RESUME JOB WHERE jobName = <job_name>;
```

### CDC 작업에서 동기화할 테이블 변경 {#change-include-tables}

4.2.0부터는 MySQL, PostgreSQL 또는 OceanBase의 자동 테이블 생성 동기화 작업을 일시 중지한 뒤 [ALTER JOB](../../../../sql-manual/sql-statements/job/ALTER-JOB.md)으로 `include_tables`를 변경할 수 있습니다. 이렇게 하면 작업을 다시 생성하지 않고도 동기화할 소스 테이블을 바꿀 수 있습니다. 열 추가나 삭제에 대해서는 해당 데이터 소스의 스키마 변경 가이드를 참조하세요. CDC Stream TVF를 사용하는 SQL 매핑 동기화 작업에서는 이 방식으로 테이블을 변경할 수 없습니다.

:::caution 전체 테이블 목록을 지정하세요

`include_tables`는 쉼표로 구분된 비어 있지 않은 문자열이어야 합니다. 계속 동기화할 테이블을 포함하여 **변경 후 동기화할 모든 테이블**을 나열하세요. 쉼표 뒤에는 공백을 넣지 마세요. 기존 작업이 데이터베이스 전체를 동기화했더라도 목록을 명시하면 목록에 있는 테이블만 동기화합니다. 빈 문자열로는 데이터베이스 전체 동기화를 복원할 수 없습니다.

:::

#### 테이블 추가

이 예제에서 사용하는 `multi_table_sync`는 [MySQL quick start](./continuous-load-mysql-database.md#quick-start)에서 구성한 작업입니다. 이 작업은 이미 `user_info`와 `order_info`를 동기화하고 있습니다. `payment_info`를 추가하려면 먼저 같은 소스 데이터베이스에 기본 키가 있는 이 테이블을 생성하세요. 소스 계정이 해당 테이블과 변경 내역을 읽을 수 있는지 확인하세요. 대상 데이터베이스에 대한 `LOAD` 권한이 필요하며, Doris가 대상 테이블을 생성해야 하는 경우에는 테이블 생성 권한도 필요합니다.

1. **작업이 증분 오프셋을 커밋했는지 확인하세요.** 작업이 전체 스냅샷으로 시작하는 경우, 스냅샷이 끝나고 증분 동기화가 시작될 때까지 기다리세요. 소스 테이블에 테스트 행을 삽입한 뒤 변경 사항이 Doris에 반영되고 `CurrentOffset`이 앞으로 이동했는지 확인하세요. MySQL의 경우 binlog 파일과 위치를 확인하세요. 대상 테이블에 행이 있다는 사실만으로는 오프셋이 커밋되었는지 확인할 수 없습니다.

   ```sql
   SELECT Name, Status, CurrentOffset, ErrorMsg
   FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   ```

2. **작업을 일시 중지하고 실행 중인 하위 작업이 완료될 때까지 기다리세요.** 첫 번째 쿼리는 `PAUSED`를, 두 번째 쿼리는 `0`을 반환해야 합니다.

   ```sql
   PAUSE JOB WHERE jobname = 'multi_table_sync';
   SELECT Status FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   SELECT COUNT(*) FROM tasks("type" = "insert")
   WHERE JobName = 'multi_table_sync' AND Status = 'RUNNING';
   ```

3. **새 목록을 제출하고 작업을 재개하세요.** 기존 작업과 동일한 소스 유형과 대상 데이터베이스를 사용하세요.

   ```sql
   ALTER JOB multi_table_sync
   FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
   TO DATABASE target_test_db;

   RESUME JOB WHERE jobname = 'multi_table_sync';
   ```

4. **결과를 확인하세요.** 1단계의 쿼리를 다시 실행하여 작업 상태와 오프셋을 확인하세요. Doris는 새 테이블에 대해서만 전체 스냅샷을 생성합니다. 작업을 `offset="latest"`로 생성했더라도 스냅샷에는 새 테이블의 기존 행이 포함됩니다. 증분 동기화가 재개되면 새 테이블과 동기화를 유지한 테이블에 테스트 행을 삽입한 뒤 Doris에서 해당 행을 확인하세요.

#### 테이블 제거 및 다시 추가

`order_info`의 동기화를 중단하려면 증분 동기화가 재개될 때까지 기다린 뒤 2단계를 반복하세요. 작업이 일시 중지되었는지 확인한 뒤 아래 명령문을 실행하세요.

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

Doris는 대상 테이블과 기존 데이터를 유지한 채 `order_info`의 변경 사항 동기화를 중단합니다. 테이블을 다시 추가하면 Doris는 기존 대상 테이블의 데이터를 먼저 지우지 않고 새 스냅샷 데이터를 해당 테이블에 적재합니다. 테이블이 동기화에서 제외된 동안 소스에서 삭제된 행이 있다면 대상 테이블에 해당 행이 남아 있는지 확인하세요.

#### 제한 사항 및 문제 해결

- `Cannot alter include_tables before an incremental offset is committed`가 표시되면 기존 작업을 재개하세요. 작업이 증분 오프셋을 커밋할 때까지 기다린 뒤 목록을 변경하기 전에 작업을 다시 일시 중지하세요. 일시 중지 기간과 추가 스냅샷에 걸리는 시간을 감안해 소스 로그를 충분히 오래 보존하세요.
- 같은 문에서 테이블 목록을 변경하면서 `offset`을 재설정할 수 없습니다. 작업의 `exclude_tables`, 소스 데이터베이스, 스키마, 테이블별 매핑은 그대로 유지됩니다.
- 증분 동기화가 재개되기 전에는 테이블을 더 추가할 수 있지만, 이번 변경에서 추가한 테이블은 제거할 수 없습니다. 같은 테이블 집합을 다시 제출하면 스냅샷 진행 상태가 유지됩니다.
- PostgreSQL의 경우 Doris는 자신이 관리하는 기본 publication에 누락된 소스 테이블을 추가합니다. publication을 직접 관리하는 경우 새 테이블을 먼저 추가하세요. Doris는 publication에 필요한 테이블이 포함되어 있는지만 확인합니다. 동기화 목록에서 테이블을 제거해도 publication에서는 제거되지 않습니다.

### 데이터 적재 작업 삭제 {#delete-a-load-job}

지정한 작업을 영구적으로 삭제합니다. 삭제된 작업은 더 이상 스케줄링되지 않습니다.

```sql
DROP JOB WHERE jobName = <job_name>;
```

## 모니터링 지표 {#monitoring-metrics}

마스터 FE는 `/metrics`에서 상태별 작업 수, 작업별 지표, FE 전체 지표를 제공합니다. Prometheus 지표 수집 구성은 [모니터링 및 알림](../../../../admin-manual/maint-monitor/monitor-alert.md)을 참조하세요.

아래 명령을 실행하기 전에 `fe_host`와 `8030`을 마스터 FE의 호스트와 HTTP 포트로 바꾸세요.

```shell
curl -fsS http://fe_host:8030/metrics | grep -E '^doris_fe_(streaming_job_|job\{.*type="STREAMING_JOB")'
```

이 예에서 S3 알림 기반 적재 작업 `s3_event_job`은 하위 작업 8개를 성공적으로 완료했으며, 해당 SQS 큐에는 가시 메시지가 약 12개 있습니다.

```text
doris_fe_job{job="load", type="STREAMING_JOB", state="RUNNING"} 1
doris_fe_streaming_job_per_job_lag_messages{job_id="12345", job_name="s3_event_job"} 12
doris_fe_streaming_job_per_job_succeed_task_count{job_id="12345", job_name="s3_event_job"} 8
```

### 작업 상태 {#job-states}

`doris_fe_job{type="STREAMING_JOB"}`은 `state`별로 작업 수를 집계합니다. `PAUSED` 집계에는 수동으로 일시 중지된 작업(`USER_PAUSED`)과 오류로 일시 중지된 작업(`ABNORMAL_PAUSED`)이 포함됩니다. 세 집계값을 모두 더하면 일시 중지된 작업이 두 번 집계됩니다.

오류로 일시 중지된 작업에 대해서만 알림을 받으려면 아래 PromQL 표현식을 사용하세요. 알림이 발생하면 일시 중지된 작업의 `ErrorMsg`를 [`jobs()`](#view-load-status)에서 확인하세요.

```text
doris_fe_job{type="STREAMING_JOB", state="ABNORMAL_PAUSED"} > 0
```

### 작업별 지표 {#per-job-metrics}

각 게이지에는 `job_id`와 `job_name` 레이블이 있습니다. 작업을 삭제하고 이름이 같은 작업을 새로 만들면 `job_id`로 기존 작업과 새 작업을 구분하세요.

| 지표 | 설명 |
| --- | --- |
| `doris_fe_streaming_job_per_job_scanned_rows` | 스캔한 총 행 수입니다. |
| `doris_fe_streaming_job_per_job_filtered_rows` | 필터링으로 제외한 총 행 수입니다. |
| `doris_fe_streaming_job_per_job_load_bytes` | 적재한 데이터의 총 바이트 수입니다. |
| `doris_fe_streaming_job_per_job_succeed_task_count` | 성공한 하위 작업의 총수입니다. |
| `doris_fe_streaming_job_per_job_failed_task_count` | 실패한 하위 작업의 총수입니다. |
| `doris_fe_streaming_job_per_job_lag_bytes` | 마지막으로 정상 측정한 CDC 로그 적체량을 바이트 단위로 나타냅니다. 이 지표에 해당하는 `LagBytes` 열은 `jobs()`에서 확인할 수 있습니다. 값이 `-1`이면 전체 스냅샷을 처리 중이거나 S3에서 데이터를 적재하는 경우처럼 유효한 측정값이 없음을 뜻합니다. |
| `doris_fe_streaming_job_per_job_lag_messages` | [S3 notification ingestion](./continuous-load-s3-notification.md)에만 적용되며, 4.1.6 / 4.2.0부터 지원됩니다. `EndOffset.lagMessages`에 해당합니다. SQS에서 가시 상태인 메시지 수를 확인할 수 없으면 FE는 이 지표를 내보내지 않습니다. |
| `doris_fe_streaming_job_per_job_last_source_event_timestamp_seconds` | 가장 최근에 커밋한 배치의 소스 이벤트 시각을 Unix 시간(초 단위)으로 나타냅니다. 값이 `0`이면 이 시각을 확인할 수 없음을 뜻합니다. |
| `doris_fe_streaming_job_per_job_last_task_success_time_seconds` | 마지막으로 성공한 하위 작업의 완료 시각을 Unix 시간(초 단위)으로 나타냅니다. 값이 `0`이면 성공한 하위 작업이 기록되지 않았음을 뜻합니다. |

작업이 정체되었는지 확인하려면 적체량이 늘어나는지 살펴본 다음, 마지막으로 성공한 하위 작업의 시각과 실패 횟수를 확인하세요. 소스에 새 데이터가 유입되지 않으면 소스 이벤트 시각이 그대로일 수 있습니다.

### FE 전체 지표 {#fe-wide-metrics}

이 카운터는 해당 FE의 모든 지속적 데이터 적재 작업을 집계하며 작업별 레이블을 포함하지 않습니다.

| 지표 | 설명 |
| --- | --- |
| `doris_fe_streaming_job_total_rows` | 스캔한 총 행 수입니다. |
| `doris_fe_streaming_job_filter_rows` | 필터링으로 제외한 총 행 수입니다. |
| `doris_fe_streaming_job_load_bytes` | 적재한 데이터의 총 바이트 수입니다. |
| `doris_fe_streaming_job_task_execute_count` | 성공한 하위 작업의 총수입니다. |
| `doris_fe_streaming_job_task_execute_time` | 성공한 하위 작업의 총 실행 시간(밀리초)입니다. |
| `doris_fe_streaming_job_task_failed_count` | 실패한 하위 작업의 총수입니다. |
| `doris_fe_streaming_job_get_meta_count` | 소스 메타데이터를 가져오려고 시도한 총횟수이며, 실패한 시도도 포함됩니다. |
| `doris_fe_streaming_job_get_meta_latency` | 소스 메타데이터를 가져오는 데 걸린 총시간(밀리초)입니다. |
| `doris_fe_streaming_job_get_meta_fail_count` | 소스 메타데이터를 가져오지 못해 작업이 일시 중지된 횟수입니다. |

## CDC 드라이버 및 스냅샷 병렬도 구성

4.1.6(4.1 계열) 및 4.2.0(4.2 계열)부터는 HTTP 또는 HTTPS URL에서 CDC JDBC 드라이버를 다운로드하려면 전역 `ADMIN` 권한이 필요합니다. 이 권한이 없으면 클러스터에 미리 설치된 드라이버를 사용하세요.

4.2.1부터 자동 테이블 생성 동기화(`FROM ... TO ...`)의 기본 스냅샷 병렬도는 스냅샷 작업을 실행하는 BE의 CPU 코어 수의 사분의 일을 내림한 값이며, 최솟값은 1입니다. 한 번에 스플릿 하나만 스케줄링하려면 `"snapshot_parallelism" = "1"`로 설정하세요. SQL 매핑 동기화의 기본값은 여전히 `1`입니다.

## 공통 매개변수 {#common-parameters}

<!-- Knowledge type: Configuration parameters -->

### FE 구성 매개변수 {#fe-configuration-parameters}

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| max_streaming_job_num | 1024 | Streaming Job의 최대 개수 |
| job_streaming_task_exec_thread_num | 100 | 데이터 적재 작업을 실행하는 스레드 수 |
| job_streaming_task_consumer_thread_num | 10 | 전용 제어 작업 풀의 스레드 수(4.2.1부터) |
| streaming_task_queue_size | 1024 | 제어 작업 큐의 용량(4.2.1부터) |
| max_streaming_task_show_count | 100 | 메모리에 보관하는 StreamingTask 실행 기록의 최대 개수 |

### 데이터 적재 작업의 공통 구성 매개변수 {#job-common-load-configuration-parameters}

아래 매개변수는 `CREATE JOB ... PROPERTIES (...)`로 구성합니다. 별도로 명시하지 않는 한 MySQL, PostgreSQL, OceanBase의 지속적 데이터 적재 작업에서 사용할 수 있습니다.

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| `max_interval` | `10` | 업스트림에 새 데이터가 없을 때의 스케줄링 간격(초)입니다. 1 이상의 정수만 허용되며 `10s`와 같은 단위 접미사는 지원하지 않습니다. |
| `compute_group` | 현재 세션이나 사용자의 기본 컴퓨트 그룹 | 컴퓨팅과 스토리지가 분리된 모드에서만 지원됩니다. 작업을 실행할 컴퓨트 그룹을 지정합니다. 값을 명시적으로 설정할 때는 비워 둘 수 없으며, 사용자에게 해당 컴퓨트 그룹의 USAGE 권한이 있어야 합니다. 이 매개변수를 설정하지 않았고 현재 세션과 사용자 모두 사용할 수 있는 기본 컴퓨트 그룹이 없으면 작업 생성에 실패합니다. |
| `session.<variable_name>` | 해당 세션 변수의 기본값 | TVF 모드에서만 지원됩니다. 작업의 INSERT 하위 작업에 사용할 세션 변수(예: `session.insert_max_filter_ratio`)를 설정합니다. 변수 이름과 값은 Doris에서 유효한 세션 변수 이름과 값이어야 합니다. |

`offset`을 작업 속성으로 설정해도 CDC 작업의 시작 위치는 지정되지 않습니다. 작업을 생성할 때 `FROM MYSQL`, `FROM POSTGRES`, `FROM OCEANBASE` 또는 `cdc_stream(...)`의 소스 매개변수에서 시작 위치를 지정하세요. CDC 작업을 일시 중지한 후에는 `ALTER JOB ... PROPERTIES ("offset" = '<json_offset>')`로 위치를 다시 설정할 수 있습니다. MySQL과 OceanBase에는 `{"file":"binlog.000001","pos":"154"}`를, PostgreSQL에는 `{"lsn":"12345678"}`를 사용합니다. `ALTER JOB`은 정확한 JSON 오프셋만 허용합니다.

## 제한 사항 {#limitations}

<!-- Knowledge type: Limitations / unsupported boundaries -->

동기화 범위, 자동 테이블 생성, 처리 보장(exactly-once / at-least-once)은 [기능 비교](#capability-comparison)에서 설명합니다. 이 섹션에서는 제약 사항과 **지원하지 않는** 동작을 다룹니다.

### 기본 키 테이블 {#primary-key-tables}

두 동기화 방식 모두 업스트림에서 **기본 키가 있는** 테이블만 동기화할 수 있습니다. 대응하는 Doris 테이블은 **Unique Key** 테이블입니다. 자동 테이블 생성 동기화에서는 이 테이블이 자동으로 생성되며, SQL 매핑 동기화에서는 사용자가 직접 생성합니다. 기본 키가 없는 테이블은 지원하지 않습니다.

### 스키마 변경(DDL) {#schema-change-ddl}

DDL 동기화는 [자동 테이블 생성 동기화](#capability-comparison)에서만 지원됩니다. SQL 매핑 동기화는 DDL을 동기화하지 않습니다. 기본적으로 지원되는 열 추가 및 삭제는 자동으로 동기화됩니다. 4.1.6 / 4.2.0부터 Doris가 지원하지 않는 열 변경이나 기본 키 변경을 감지하면 작업이 일시 중지됩니다. 작업을 재개하기 전에 해당 변경을 수동으로 처리해야 합니다. 대상 테이블의 스키마를 직접 관리하는 경우, `schema_change_behavior=ignore`로 스키마 동기화를 비활성화할 수 있습니다. Doris 4.1.5는 지원하지 않는 변경을 건너뛰며, 스키마 동기화를 비활성화하는 매개변수를 제공하지 않습니다.

지원되는 변경, 구성 방법, 복구 절차는 [MySQL](./schema-change-mysql.md), [PostgreSQL](./schema-change-postgresql.md), [OceanBase](./schema-change-oceanbase.md)의 스키마 변경 동기화 문서를 참조하세요.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ / troubleshooting -->

### 지원되지 않는 소스 스키마 변경이 발생하면 어떻게 복구하나요? {#recover-from-an-unsupported-source-schema-change}

4.1.6 / 4.2.0부터 Doris가 소스 스키마 변경을 자동으로 적용할 수 없으면 자동 테이블 생성 작업이 `[SCHEMA_CHANGE_UNSUPPORTED]`와 함께 일시 중지되고 `CANNOT_RESUME_ERR` 오류를 보고할 수 있습니다. 이 오류가 발생해도 자동 복구가 시작되지 않습니다. Doris 대상 테이블을 확인하고 필요한 경우 조정한 다음 [`RESUME JOB`](#resume-a-load-job)을 수동으로 실행하세요. 자세한 절차는 [MySQL](./schema-change-mysql.md#recovery-after-an-unsupported-change), [PostgreSQL](./schema-change-postgresql.md#recovery-after-an-unsupported-change), [OceanBase](./schema-change-oceanbase.md#recovery-after-an-unsupported-change)의 스키마 변경 동기화 문서에서 복구 절차를 참조하세요.

### MySQL 연결 오류: Public Key Retrieval is not allowed {#mysql-connection-error-public-key-retrieval-is-not-allowed}

**원인**은 설정된 MySQL 사용자가 SHA256 비밀번호 인증을 사용한다는 점입니다. 이 인증 방식에서는 TLS와 같은 프로토콜을 통해 비밀번호를 전송해야 합니다.

**해결 방법 1**은 JDBC URL에 `allowPublicKeyRetrieval=true` 매개변수를 추가하는 것입니다.

```text
jdbc:mysql://127.0.0.1:3306?allowPublicKeyRetrieval=true
```

**해결 방법 2**는 MySQL 사용자의 인증 방식을 `mysql_native_password`로 바꾸는 것입니다.

```sql
ALTER USER 'username'@'%' IDENTIFIED WITH mysql_native_password BY 'password';
FLUSH PRIVILEGES;
```
