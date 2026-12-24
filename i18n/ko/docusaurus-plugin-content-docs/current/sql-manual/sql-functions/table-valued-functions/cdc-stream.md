---
{
    "title": "CDC_STREAM | 테이블 반환 함수",
    "language": "ko",
    "description": "CDC Stream TVF로 MySQL과 PostgreSQL의 변경 데이터를 읽어 증분 쿼리를 실행하거나 Streaming Job에서 전체 및 증분 동기화를 수행합니다.",
    "sidebar_label": "CDC_STREAM"
}
---

# CDC_STREAM {#cdc_stream}

## 설명 {#description}

CDC Stream 테이블 반환 함수(TVF)는 CDC를 통해 MySQL과 PostgreSQL 같은 관계형 데이터베이스에서 변경 데이터를 읽습니다. [Flink CDC](https://github.com/apache/flink-cdc)의 읽기 기능을 통합해 데이터베이스 변경 로그(Binlog/WAL)를 지속적으로 읽고, Streaming Job의 INSERT 문에 결과를 전달해 Doris에 기록합니다.

> 이 함수는 4.1.0 버전부터 지원됩니다.

일반적으로 `CREATE JOB ON STREAMING`과 함께 사용하여 SQL 매핑으로 단일 테이블의 전체 및 증분 동기화를 지속적으로 수행합니다. 자세한 사용 방법은 [SQL 매핑을 사용한 MySQL CDC](../../../data-operate/import/import-way/streaming-job/continuous-load-mysql-table.md) 및 [SQL 매핑을 사용한 PostgreSQL CDC](../../../data-operate/import/import-way/streaming-job/continuous-load-postgresql-table.md)를 참조하세요.

:::note
CDC Stream TVF를 단독으로 사용하면 증분 데이터 동기화만 지원하며 전체 스냅샷은 읽을 수 없습니다. [CREATE STREAMING JOB](../../sql-statements/job/CREATE-STREAMING-JOB.md)과 함께 사용하면 전체 및 증분 동기화를 지원합니다.
:::

## 사용 시 유의 사항 {#usage-notes}

1. CDC Stream TVF를 단독으로 사용하면 증분 동기화만 지원합니다. `CREATE JOB ON STREAMING`과 함께 사용하면 전체 및 증분 동기화를 지원합니다.
2. 일반적으로 `CREATE JOB ON STREAMING`과 함께 사용하며, 일반 쿼리에서 사용하는 것은 권장하지 않습니다.
3. `skip_snapshot_backfill`을 `true`로 설정하면 최소 한 번 처리 시맨틱이 적용됩니다.
4. MySQL을 사용하려면 Binlog를 활성화해야 합니다(`binlog_format=ROW`). `server_id` 범위를 명시적으로 설정하는 경우 범위 내 ID 수는 `snapshot_parallelism` 이상이어야 합니다.
5. PostgreSQL을 사용하려면 논리 복제를 활성화해야 합니다(`wal_level=logical`). 사용자가 지정한 복제 슬롯과 퍼블리케이션은 사용자가 미리 생성하고 정리해야 합니다.
6. `ssl_mode=verify-ca`인 경우 `ssl_rootcert`도 설정해야 합니다.
7. `include_delete_sign=true`인 경우 대상 테이블은 Merge-on-Write Unique Key 테이블이어야 하며, `__DORIS_DELETE_SIGN__` 열은 INSERT 대상 열 목록과 SELECT 목록 모두에 명시적으로 매핑해야 합니다.

## 구문 {#syntax}

```sql
cdc_stream(
    "type" = "<source_type>",
    "jdbc_url" = "<jdbc_url>",
    "driver_url" = "<driver_url>",
    "driver_class" = "<driver_class>",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "table" = "<table>",
    "offset" = "<offset>"
    [, "database" = "<database>"]
    [, "schema" = "<schema>"]
    [, "<optional_property_key>" = "<optional_property_value>" [, ...] ]
)
```

## 매개변수 {#parameters}

| 매개변수 | 적용 대상 데이터 소스 | 필수 여부 | 기본값 | 설명 |
| --- | --- | --- | --- | --- |
| `type` | MySQL, PostgreSQL | 예 | - | 데이터 소스 유형입니다. MySQL은 `mysql`, PostgreSQL은 `postgres`로 설정합니다. |
| `jdbc_url` | MySQL, PostgreSQL | 예 | - | JDBC 연결 문자열입니다. 예를 들어 `jdbc:mysql://127.0.0.1:3306` 또는 `jdbc:postgresql://127.0.0.1:5432/postgres`를 사용합니다. |
| `driver_url` | MySQL, PostgreSQL | 예 | - | JDBC 드라이버 JAR 파일의 경로입니다. 파일 이름, 로컬 절대 경로 또는 HTTP URL을 사용할 수 있습니다. |
| `driver_class` | MySQL, PostgreSQL | 예 | - | JDBC 드라이버 클래스 이름입니다. MySQL은 `com.mysql.cj.jdbc.Driver`, PostgreSQL은 `org.postgresql.Driver`를 사용합니다. |
| `user` | MySQL, PostgreSQL | 예 | - | 소스 데이터베이스의 동기화 계정 사용자 이름입니다. MySQL의 경우 `@host` 접미사를 생략합니다. |
| `password` | MySQL, PostgreSQL | 예 | - | 같은 동기화 계정의 비밀번호입니다. |
| `database` | MySQL, PostgreSQL | MySQL에서 필수 | PostgreSQL JDBC URL에 지정된 데이터베이스 이름 | 데이터베이스 이름입니다. PostgreSQL에서 값을 명시적으로 설정하면 JDBC URL의 데이터베이스 이름을 덮어씁니다. 길이 제한은 63바이트이며 UTF-8로 인코딩한 값을 기준으로 합니다. |
| `schema` | PostgreSQL | 예 | - | PostgreSQL 스키마 이름입니다. |
| `table` | MySQL, PostgreSQL | 예 | - | 동기화할 테이블의 이름입니다. 각 CDC Stream TVF는 소스 테이블 하나만 지원합니다. |
| `offset` | MySQL, PostgreSQL | 예 | - | 시작 오프셋입니다. `initial`은 전체 및 증분 동기화를 수행하고, `snapshot`은 전체 동기화만 수행하며, `latest`는 시작 이후의 변경 사항만 동기화합니다. MySQL은 `earliest`도 지원합니다. 정확한 오프셋을 지정하는 JSON 예로, MySQL에서는 `{"file":"binlog.000001","pos":"154"}` 또는 `{"gtids":"<gtid_set>"}`를 사용하고 PostgreSQL에서는 `{"lsn":"12345678"}`을 사용합니다. |
| `snapshot_split_size` | MySQL, PostgreSQL | 아니요 | `40960` | 분할 단위의 크기를 행 수로 지정합니다. 전체 동기화 단계에서는 테이블을 여러 분할 단위로 나눕니다. 값은 양의 정수여야 합니다. `8096`은 4.1.4 이전의 기본값입니다. |
| `snapshot_parallelism` | MySQL, PostgreSQL | 아니요 | `1` | 전체 동기화 단계의 병렬 처리 수준입니다. 태스크가 한 번에 스케줄링할 수 있는 최대 분할 단위 수를 뜻합니다. 값은 양의 정수여야 합니다. |
| `skip_snapshot_backfill` | MySQL, PostgreSQL | 아니요 | `false` | 스냅샷을 읽는 동안 증분 백필을 건너뛸지 지정합니다. `true`로 설정하면 최소 한 번 처리 시맨틱이 적용됩니다. |
| `ssl_mode` | MySQL, PostgreSQL | 아니요 | `disable` | SSL 모드입니다. `disable`, `require`, `verify-ca`를 사용할 수 있습니다. |
| `ssl_rootcert` | MySQL, PostgreSQL | 조건부 필수 | - | 형식이 `FILE:<file_name>`인 CA 인증서 파일입니다. `ssl_mode`가 `verify-ca`이면 필수입니다. [CREATE FILE](../../sql-statements/security/CREATE-FILE.md)을 사용해 파일을 먼저 업로드합니다. |
| `server_id` | MySQL | 아니요 | 자동 생성 | MySQL CDC 리더의 서버 ID입니다. `5400`과 같은 단일 값이나 `5400-5408`과 같은 닫힌 범위를 지정할 수 있습니다. 범위의 폭은 `snapshot_parallelism` 이상이어야 합니다. |
| `slot_name` | PostgreSQL | 아니요 | `doris_cdc_<job_id>` | 논리 복제 슬롯 이름입니다. 이름에는 소문자, 숫자, 밑줄만 사용할 수 있고 숫자로 시작할 수 없으며 최대 63자까지 허용됩니다. 사용자 지정 슬롯은 미리 생성해야 하며 Doris는 이 슬롯을 삭제하지 않습니다. |
| `publication_name` | PostgreSQL | 아니요 | `doris_pub_<job_id>` | 퍼블리케이션 이름입니다. 이름 지정 규칙은 `slot_name`과 같습니다. 사용자 지정 퍼블리케이션은 미리 생성해야 하며 소스 테이블을 포함해야 합니다. Doris는 이 퍼블리케이션을 삭제하지 않습니다. |
| `include_delete_sign` | MySQL, PostgreSQL | 아니요 | `false` | `__DORIS_DELETE_SIGN__` 열을 추가로 출력할지 지정합니다. 소스에서 실행된 DELETE 작업을 Doris 기본 키 테이블에도 삭제로 반영하려면 `true`로 설정합니다. |

## 반환값 {#return-value}

소스 테이블의 열을 반환합니다. 열 이름과 타입은 소스 테이블의 스키마를 따르며, 소스의 NULL 값은 해당 열의 타입으로 반환됩니다. `include_delete_sign=true`이면 결과에 `TINYINT` 타입의 `__DORIS_DELETE_SIGN__` 열이 추가됩니다. 일반 레코드의 값은 `0`이고 삭제 레코드의 값은 `1`입니다. 데이터 소스에 연결할 수 없거나 소스 테이블을 찾을 수 없거나 매개변수가 유효하지 않으면 함수 분석 또는 실행이 실패하고 데이터가 반환되지 않습니다.

4.1.5부터 Streaming Job과 함께 사용하면 CDC 작업의 Doris 권한 검사는 해당 Job을 생성한 사용자의 자격으로 수행됩니다. 실패한 태스크는 일반 태스크의 자동 재시도 경로를 거치지 않습니다. 자세한 내용은 [지속적 데이터 적재의 실행 주체와 실패 처리](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md#cdc-task-identity-and-failure-handling)를 참조하세요.

## 예제 {#examples}

- 단일 MySQL 테이블 지속 동기화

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

  ```text
  The Job is created successfully; the source table's initial data and subsequent Binlog changes are continuously written to db1.target_table.
  ```

- 단일 PostgreSQL 테이블 지속 동기화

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

  ```text
  The Job is created successfully; the source table's initial data and subsequent WAL changes are continuously written to db1.target_table.
  ```

- 열 매핑 및 데이터 변환

  ```sql
  CREATE JOB mysql_cdc_transform_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table (id, name, age)
  SELECT id, name, cast(age as INT) as age
  FROM cdc_stream(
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

  ```text
  The Job is created successfully; after age is converted to INT, the selected columns are continuously written to db1.target_table.
  ```

- 소스의 DELETE 작업 동기화

  ```sql
  CREATE JOB mysql_cdc_delete_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table (id, name, __DORIS_DELETE_SIGN__)
  SELECT id, name, __DORIS_DELETE_SIGN__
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

  ```text
  The Job is created successfully; regular records carry delete sign 0, and DELETE records carry delete sign 1.
  ```
