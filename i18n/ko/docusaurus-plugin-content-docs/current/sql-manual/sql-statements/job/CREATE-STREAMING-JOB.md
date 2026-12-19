---
{
    "title": "CREATE STREAMING JOB",
    "language": "ko",
    "description": "CREATE STREAMING JOB을 사용하면 TVF에서 데이터를 지속적으로 적재하거나 MySQL 및 PostgreSQL 테이블을 Doris로 동기화할 수 있습니다."
}
---

## 설명 {#description}

Doris Streaming Job은 Job 방식을 기반으로 데이터를 지속적으로 적재하는 작업입니다. Job이 제출되면 Doris는 적재 작업을 계속 실행하면서 TVF 또는 업스트림 데이터 소스에 실시간으로 쿼리하고, 가져온 데이터를 Doris 테이블에 기록합니다.

두 가지 모드를 지원합니다.

- **TVF 모드**: `DO INSERT INTO ... SELECT FROM TVF()` 구문을 사용하여 지정된 Doris 테이블 하나에 TVF 데이터를 지속적으로 기록합니다. [S3 TVF](../../sql-functions/table-valued-functions/s3.md)와 [CDC Stream TVF](../../sql-functions/table-valued-functions/cdc-stream.md)를 지원합니다.
- **다중 테이블 CDC 모드**: `FROM <sourceType> TO DATABASE` 구문을 사용하여 업스트림 데이터베이스의 여러 테이블에서 전체 데이터와 증분 데이터를 Doris로 지속적으로 동기화합니다. 첫 동기화 시 다운스트림 테이블을 자동으로 생성합니다.

자세한 사용법은 [Continuous Load](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md)를 참고하세요.

## 구문 {#syntax}

### TVF 모드 {#tvf-mode}

```SQL
CREATE JOB <job_name>
[ PROPERTIES (
    <job_property>
    [ , ... ]
    )
]
ON STREAMING
[ COMMENT <comment> ]
DO <Insert_Command> 
```

### 다중 테이블 CDC 모드 {#multi-table-cdc-mode}

```SQL
CREATE JOB <job_name>
[ PROPERTIES (
    <job_property>
    [ , ... ]
    )
]
ON STREAMING
[ COMMENT <comment> ]
FROM <sourceType> (
    <source_property>
    [ , ... ]
)
TO DATABASE <target_db> (
    <target_property>
    [ , ... ]
)
```

## 필수 파라미터 {#required-parameters}

**1. `<job_name>`**
> 데이터베이스에서 이벤트를 고유하게 식별하는 작업 이름입니다. 작업 이름은 전역에서 고유해야 하며, 같은 이름의 작업이 이미 있으면 오류가 발생합니다.

**2. `<Insert_Command>`** (TVF 모드)
> DO 절은 작업이 트리거될 때 실행할 INSERT INTO SELECT FROM TVF 문을 지정합니다. [S3 TVF](../../sql-functions/table-valued-functions/s3.md)와 [CDC Stream TVF](../../sql-functions/table-valued-functions/cdc-stream.md)를 지원합니다.

**3. `<sourceType>`** (다중 테이블 CDC 모드)
> 현재 지원하는 데이터 소스 유형은 `MYSQL`과 `POSTGRES`입니다.

**4. `<source_property>`** (다중 테이블 CDC 모드)

| 파라미터 | 적용되는 소스 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `jdbc_url` | MySQL, PostgreSQL | - | 필수. JDBC 연결 문자열입니다. |
| `driver_url` | MySQL, PostgreSQL | - | 필수. JDBC 드라이버 JAR 파일의 경로입니다. |
| `driver_class` | MySQL, PostgreSQL | - | 필수. JDBC 드라이버의 클래스 이름입니다. |
| `user` | MySQL, PostgreSQL | - | 필수. 소스 데이터베이스에서 동기화에 사용하는 계정의 사용자 이름입니다. MySQL에서는 `@host` 접미사를 생략합니다. |
| `password` | MySQL, PostgreSQL | - | 필수. 같은 동기화 계정의 비밀번호입니다. |
| `database` | MySQL, PostgreSQL | - | 필수. 업스트림 데이터베이스의 이름입니다. PostgreSQL에서는 JDBC URL의 데이터베이스 이름과 일치해야 합니다. |
| `schema` | PostgreSQL | - | 필수. PostgreSQL 스키마의 이름입니다. |
| `include_tables` | MySQL, PostgreSQL | - | 동기화할 테이블 이름을 쉼표로 구분해 지정합니다. 설정하지 않으면 데이터베이스 또는 스키마의 모든 테이블을 동기화합니다. |
| `exclude_tables` | MySQL, PostgreSQL | - | 동기화에서 제외할 테이블 이름을 쉼표로 구분해 지정합니다. 이 파라미터는 `include_tables`가 설정되지 않은 경우에만 적용됩니다. |
| `table.<table_name>.target_table` | MySQL, PostgreSQL | 소스 테이블 이름 | 소스 테이블에 대응하는 Doris 대상 테이블의 이름을 설정합니다. |
| `table.<table_name>.exclude_columns` | MySQL, PostgreSQL | - | 소스 테이블에서 제외할 비키 열의 이름을 쉼표로 구분해 지정합니다. |
| `offset` | MySQL, PostgreSQL | `latest` | 시작 오프셋입니다. `initial`, `snapshot`, `latest` 및 정확한 JSON 오프셋을 지원합니다. MySQL은 `earliest`도 지원합니다. |
| `snapshot_split_size` | MySQL, PostgreSQL | `40960` (4.1.4 이전에는 `8096`) | 전체 스냅샷의 분할 크기입니다. 행 수를 양의 정수로 지정해야 합니다. |
| `snapshot_parallelism` | MySQL, PostgreSQL | `1` | 전체 동기화 단계에서 Task가 한 번에 스케줄링할 수 있는 최대 분할 수입니다. 양의 정수여야 합니다. |
| `ssl_mode` | MySQL, PostgreSQL | `disable` | SSL 모드입니다. 유효한 값은 `disable`, `require`, `verify-ca`입니다. |
| `ssl_rootcert` | MySQL, PostgreSQL | - | `FILE:<file_name>` 형식의 CA 인증서 파일입니다. `ssl_mode=verify-ca`일 때 필수입니다. |
| `server_id` | MySQL | 자동 생성 | MySQL CDC 리더의 서버 ID입니다. `5400`과 같은 단일 값이나 `5400-5408`과 같이 양 끝값을 포함하는 범위를 지원합니다. 범위의 너비는 `snapshot_parallelism` 이상이어야 합니다. |
| `slot_name` | PostgreSQL | `doris_cdc_<job_id>` | 논리 복제 슬롯의 이름입니다. 사용자 지정 슬롯은 사용자가 미리 생성하고 관리해야 합니다. |
| `publication_name` | PostgreSQL | `doris_pub_<job_id>` | 퍼블리케이션의 이름입니다. 사용자 지정 퍼블리케이션은 사용자가 미리 생성하고 관리해야 하며, 동기화할 모든 테이블을 포함해야 합니다. |

> `table.<table_name>.target_table`, `table.<table_name>.exclude_columns`, `offset=snapshot`, `ssl_mode`, `ssl_rootcert`, `server_id`, `slot_name`, `publication_name`은 버전 4.1.0부터 지원됩니다.

`include_tables`와 `exclude_tables`를 모두 설정하면 `include_tables`가 우선합니다. `slot_name`과 `publication_name`에는 소문자, 숫자, 밑줄만 사용할 수 있습니다. 숫자로 시작할 수 없으며 최대 63자까지 허용됩니다. 소스별 차이점, JSON 오프셋 형식, SSL 인증서 설정에 대한 자세한 내용은 [MySQL CDC with Auto Table Creation](../../../data-operate/import/import-way/streaming-job/continuous-load-mysql-database.md)과 [PostgreSQL CDC with Auto Table Creation](../../../data-operate/import/import-way/streaming-job/continuous-load-postgresql-database.md)을 참고하세요.

**5. `<target_db>`** (다중 테이블 CDC 모드)
> 데이터를 적재할 Doris 대상 데이터베이스의 이름입니다.

**6. `<target_property>`** (다중 테이블 CDC 모드)

| 파라미터 | 기본값 | 설명 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris가 테이블을 생성할 때 `table.create.properties.replication_num`과 같은 테이블 속성을 추가합니다. |
| `load.strict_mode` | `false` | Stream Load 쓰기에 엄격 모드를 적용할지 지정합니다. 유효한 값은 `true`와 `false`입니다. |
| `load.max_filter_ratio` | `0` | 샘플링 구간에서 허용되는 최대 필터링 비율입니다. 값의 범위는 `[0, 1]`입니다. 샘플링 구간의 길이는 `max_interval * 10`초입니다. 해당 구간의 오류 행 비율이 이 값을 초과하면 작업이 일시 중지됩니다. |

## 선택 파라미터 {#optional-parameters}

**1. `<job_property>`**

| 파라미터 | 기본값 | 설명 |
| --- | --- | --- |
| `max_interval` | `10` | 업스트림에 새 파일이나 데이터가 없을 때 적용되는 유휴 스케줄링 간격입니다. 단위는 초이며 1 이상의 정수여야 합니다. |
| `compute_group` | 현재 세션의 컴퓨팅 그룹 또는 사용자의 기본 컴퓨팅 그룹 | 컴퓨팅과 스토리지가 분리된 모드에서만 지원됩니다. 작업을 실행할 컴퓨팅 그룹을 지정합니다. 사용자에게 해당 컴퓨팅 그룹의 USAGE 권한이 있어야 합니다. |
| `session.<variable_name>` | 해당 세션 변수의 기본값 | TVF 모드에서만 지원됩니다. INSERT 태스크에 유효한 Doris 세션 변수를 설정합니다. |
| `s3.max_batch_files` | `256` | 누적 파일 수가 이 값에 도달하면 데이터 적재를 시작합니다. S3 TVF에서만 사용합니다. |
| `s3.max_batch_bytes` | `10737418240` | 누적 데이터 크기가 이 값에 도달하면 데이터 적재를 시작합니다. S3 TVF에서만 사용합니다. 단위는 바이트이며, 유효 범위는 104857600부터 10737418240까지입니다. |
| `offset` | - | S3 Streaming Job을 생성할 때 소스의 시작 위치를 설정합니다. MySQL/PostgreSQL의 초기 위치는 소스 파라미터에서 설정해야 합니다. 정확한 JSON 오프셋을 사용할 때만 `ALTER JOB`으로 CDC 진행 위치를 재설정할 수 있습니다. |

`type`, `table`, `include_delete_sign`을 비롯한 모든 CDC Stream TVF 파라미터는 [CDC Stream](../../sql-functions/table-valued-functions/cdc-stream.md)을 참고하세요.

## 권한 제어 {#privilege-control}

이 SQL 명령을 실행하려면 사용자에게 최소한 다음 권한이 있어야 합니다.

| 권한 | 객체 | 참고 |
|:------------|:------------|:--------------------------------------|
| LOAD_PRIV | 데이터베이스 | 현재 이 작업에서 지원되는 권한은 **LOAD**뿐입니다. |

## 참고 사항 {#notes}

- TASK는 가장 최근 레코드 100개만 보관합니다.

### PROPERTIES 사용법 {#properties-usage}

`PROPERTIES`를 사용하여 Job의 런타임 파라미터를 설정할 수 있습니다. 스케줄링 간격을 변경하거나 세션 변수를 설정하는 데 사용합니다.

```sql
CREATE JOB my_job
PROPERTIES (
    "max_interval" = "30",
    "session.insert_max_filter_ratio" = "0.5"
)
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM S3(
    "uri" = "s3://bucket/s3/demo/*.csv",
    "format" = "csv",
    "column_separator" = ",",
    "s3.endpoint" = "https://s3.ap-southeast-1.amazonaws.com",
    "s3.region" = "ap-southeast-1",
    "s3.access_key" = "",
    "s3.secret_key" = ""
);
```

## 예제 {#examples}

### TVF 모드 {#tvf-mode-1}

- S3의 지정된 디렉터리에서 파일을 지속적으로 모니터링하고 CSV 파일의 데이터를 db1.tbl1에 적재하는 작업을 생성합니다.

    ```sql
    CREATE JOB my_job
    ON STREAMING
    DO 
    INSERT INTO db1.`tbl1`
    SELECT * FROM S3
    (
        "uri" = "s3://bucket/s3/demo/*.csv",
        "format" = "csv",
        "column_separator" = ",",
        "s3.endpoint" = "https://s3.ap-southeast-1.amazonaws.com",
        "s3.region" = "ap-southeast-1",
        "s3.access_key" = "",
        "s3.secret_key" = ""
    );
    ```

- CDC Stream TVF를 사용하여 MySQL 테이블 하나를 Doris로 지속적으로 동기화하는 작업을 생성합니다.

    ```sql
    CREATE JOB mysql_cdc_job
    ON STREAMING
    DO
    INSERT INTO db1.target_table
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
    );
    ```

- CDC Stream TVF를 사용하여 PostgreSQL 테이블 하나를 Doris로 지속적으로 동기화하는 작업을 생성합니다.

    ```sql
    CREATE JOB pg_cdc_job
    ON STREAMING
    DO
    INSERT INTO db1.target_table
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
    );
    ```

### 다중 테이블 CDC 모드 {#multi-table-cdc-mode-1}

- 업스트림 MySQL의 user_info 및 order_info 테이블을 target_test_db 데이터베이스로 처음부터 동기화하는 작업을 생성합니다.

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
        "table.create.properties.replication_num" = "1"
    )
    ```

- 업스트림 PostgreSQL의 test_tbls 테이블에서 증분 데이터를 target_test_db 데이터베이스로 지속적으로 동기화하는 작업을 생성합니다.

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
        "table.create.properties.replication_num" = "1"
    )
    ```

## 설정 {#config}

**fe.conf**

| 파라미터 | 기본값 | 설명 |
| -------------------------------------- | ------- | ------------------------------------------- |
| max_streaming_job_num | 1024 | Streaming Job의 최대 개수 |
| job_streaming_task_exec_thread_num | 10 | StreamingTask의 스레드 수 |
| max_streaming_task_show_count | 100 | 메모리에 보관하는 StreamingTask 레코드의 최대 개수 |
