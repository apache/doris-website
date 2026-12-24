---
{
    "title": "다른 TP 시스템에서 데이터 마이그레이션",
    "language": "ko",
    "description": "MySQL, SQL Server, Oracle, PostgreSQL 등의 OLTP 시스템에서 Apache Doris로 데이터를 마이그레이션하는 방법을 설명합니다. 오프라인과 실시간 두 동기화 방식을 모두 다룹니다.",
    "keywords": [
        "MySQL에서 Doris로 마이그레이션",
        "Oracle에서 Doris로 마이그레이션",
        "SQL Server에서 Doris로 마이그레이션",
        "PostgreSQL에서 Doris로 동기화",
        "OLTP 데이터 마이그레이션",
        "Flink CDC Doris",
        "JDBC Catalog",
        "데이터베이스 전체 동기화"
    ]
}
---

<!-- Knowledge type: Architecture selection decision / Operational steps -->
<!-- Applicable scenario: Migrating or synchronizing data from OLTP databases (MySQL / SQL Server / Oracle / PostgreSQL) to Apache Doris -->

이 문서에서는 MySQL, SQL Server, Oracle, PostgreSQL 등의 기존 트랜잭션 처리용(OLTP / TP) 데이터베이스에서 Apache Doris로 데이터를 마이그레이션하는 방법을 설명합니다. Doris는 일회성 마이그레이션, 오프라인 일괄 동기화, 실시간 증분 동기화 등 여러 데이터 수집 방식을 제공합니다.

## 마이그레이션 옵션 개요 {#overview-of-migration-options}

다음 표는 Doris가 지원하는 주요 마이그레이션 옵션을 정리한 것입니다. 데이터 규모, 동기화 지연 시간 요구 사항, CDC(변경 데이터 캡처) 필요 여부에 따라 옵션을 하나 선택할 수 있습니다.

| 옵션 | 적용 시나리오 | 동기화 모드 | 데이터베이스 전체 동기화 지원 | 증분 동기화 / CDC 지원 |
|------|----------|----------|--------------|--------------------|
| Multi-Catalog | 일회성 마이그레이션, 애드혹 쿼리, CTAS를 통한 테이블 생성 | 오프라인 / 필요에 따라 실행 | SQL로 구현 | 미지원 |
| Flink Doris Connector (JDBC) | Flink 환경에서의 오프라인 일괄 동기화 | 오프라인 | 미지원 | 미지원 |
| Flink Doris Connector (CDC) | 실시간 전체 + 증분 동기화 | 실시간 | 지원 | 지원(INSERT / UPDATE / DELETE) |
| Spark Connector | Spark 환경에서의 일괄 데이터 쓰기 | 오프라인 | 미지원 | 미지원 |
| Streaming Job | Doris에 내장된 MySQL / PostgreSQL 지속 동기화 | 스트리밍(지속 실행) | 지원 | 지원 |
| 서드파티 도구(NineData / DataX / SeaTunnel / CloudCanal) | 기존 동기화 플랫폼 활용, 시각적 인터페이스를 통한 운영 | 오프라인 / 실시간 | 지원 | 지원 |

> 참고로 외부 컴퓨팅 엔진을 도입하지 않고 마이그레이션을 완료해야 한다면 **Multi-Catalog** 또는 **Streaming Job**을 사용합니다. 실시간 증분 동기화가 필요하면 **Flink Doris Connector + CDC** 또는 **Streaming Job**을 사용합니다. MySQL 호환 소스에서 Doris로 동기화하는 경우에는 **NineData**도 사용할 수 있습니다.

---

## 옵션 1. Multi-Catalog (일회성 마이그레이션에 권장) {#option-1-multi-catalog-recommended-for-one-time-migration}

JDBC Catalog를 사용해 TP 데이터베이스의 테이블을 Doris의 외부 테이블로 매핑한 다음, `INSERT INTO` 또는 `CREATE TABLE AS SELECT (CTAS)`로 데이터를 적재합니다.

### 절차 {#steps}

1. 소스 TP 데이터베이스를 가리키는 JDBC Catalog를 생성합니다.
2. `INSERT INTO`로 기존 Doris 테이블에 데이터를 쓰거나, `CTAS`로 테이블 생성과 데이터 적재를 한 단계에서 수행합니다.
3. 행 수와 필드가 일치하는지 확인합니다.

### MySQL에서 데이터를 마이그레이션하는 예시 {#example-migrating-data-from-mysql}

```sql
CREATE CATALOG mysql_catalog properties(
    'type' = 'jdbc',
    'user' = 'root',
    'password' = '123456',
    'jdbc_url' = 'jdbc:mysql://host:3306/mysql_db',
    'driver_url' = 'mysql-connector-java-8.0.25.jar',
    'driver_class' = 'com.mysql.cj.jdbc.Driver'
);

-- Load into an existing table with INSERT INTO
INSERT INTO internal.doris_db.tbl1
SELECT * FROM mysql_catalog.mysql_db.table1;

-- Create the table and load data in one step with CTAS
CREATE TABLE internal.doris_db.tbl1
PROPERTIES('replication_num' = '1')
AS
SELECT * FROM mysql_catalog.mysql_db.table1;
```

자세한 내용은 [Catalog를 통한 데이터 가져오기](../../../lakehouse/catalog-overview.md#data-ingestion)를 참조하세요.

---

## 옵션 2. Flink Doris Connector {#option-2-flink-doris-connector}

Flink를 사용하면 TP 시스템을 오프라인 일괄 모드 또는 실시간 증분 모드로 동기화할 수 있습니다.

### 2.1 오프라인 동기화 (Flink JDBC Source + Doris Sink) {#21-offline-synchronization-flink-jdbc-source--doris-sink}

이 옵션은 Flink 환경에서 오프라인으로 데이터를 이동하는 데 적합합니다. 다음은 Flink SQL을 사용한 예시입니다.

```sql
CREATE TABLE student_source (
    id INT,
    name STRING,
    age INT,
  PRIMARY KEY (id) NOT ENFORCED
) WITH (
  'connector' = 'jdbc',
  'url' = 'jdbc:mysql://localhost:3306/mydatabase',
  'table-name' = 'students',
  'username' = 'username',
  'password' = 'password'
);

CREATE TABLE student_sink (
    id INT,
    name STRING,
    age INT
    )
    WITH (
      'connector' = 'doris',
      'fenodes' = '127.0.0.1:8030',
      'table.identifier' = 'test.students',
      'username' = 'root',
      'password' = 'password',
      'sink.label-prefix' = 'doris_label'
);

INSERT into student_sink select * from student_source;
```

자세한 내용은 [Flink JDBC](https://nightlies.apache.org/flink/flink-docs-master/zh/docs/connectors/table/jdbc/#%e5%a6%82%e4%bd%95%e5%88%9b%e5%bb%ba-jdbc-%e8%a1%a8)를 참조하세요.

### 2.2 실시간 동기화 (Flink CDC) {#22-real-time-synchronization-flink-cdc}

Flink CDC를 사용하면 하나의 작업에서 전체 데이터를 읽고 증분 변경 사항을 캡처할 수 있으며, INSERT / UPDATE / DELETE 이벤트도 동기화할 수 있습니다.

#### 단일 테이블 실시간 동기화 예시 {#single-table-real-time-synchronization-example}

```sql
SET 'execution.checkpointing.interval' = '10s';

CREATE TABLE cdc_mysql_source (
  id int
  ,name VARCHAR
  ,PRIMARY KEY (id) NOT ENFORCED
) WITH (
'connector' = 'mysql-cdc',
'hostname' = '127.0.0.1',
'port' = '3306',
'username' = 'root',
'password' = 'password',
'database-name' = 'database',
'table-name' = 'table'
);

-- Supports synchronization of INSERT / UPDATE / DELETE events
CREATE TABLE doris_sink (
id INT,
name STRING
)
WITH (
  'connector' = 'doris',
  'fenodes' = '127.0.0.1:8030',
  'table.identifier' = 'database.table',
  'username' = 'root',
  'password' = '',
  'sink.properties.format' = 'json',
  'sink.properties.read_json_by_line' = 'true',
  'sink.enable-delete' = 'true',  -- Synchronize delete events
  'sink.label-prefix' = 'doris_label'
);

insert into doris_sink select id,name from cdc_mysql_source;
```

#### 데이터베이스 전체 또는 여러 테이블 동기화 {#whole-database--multi-table-synchronization}

TP 데이터베이스 전체 또는 여러 테이블을 동기화할 때는 Flink Doris Connector가 기본 제공하는 데이터베이스 전체 동기화 기능을 사용할 수 있습니다. 이 기능은 스키마 동기화와 데이터 쓰기를 한 단계에서 수행합니다.

```shell
<FLINK_HOME>bin/flink run \
    -Dexecution.checkpointing.interval=10s \
    -Dparallelism.default=1 \
    -c org.apache.doris.flink.tools.cdc.CdcTools \
    lib/flink-doris-connector-1.16-24.0.1.jar \
    mysql-sync-database \
    --database test_db \
    --mysql-conf hostname=127.0.0.1 \
    --mysql-conf port=3306 \
    --mysql-conf username=root \
    --mysql-conf password=123456 \
    --mysql-conf database-name=mysql_db \
    --including-tables "tbl1|test.*" \
    --sink-conf fenodes=127.0.0.1:8030 \
    --sink-conf username=root \
    --sink-conf password=123456 \
    --sink-conf jdbc-url=jdbc:mysql://127.0.0.1:9030 \
    --sink-conf sink.label-prefix=label \
    --table-conf replication_num=1
```

자세한 내용은 [데이터베이스 전체 동기화](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md)를 참조하세요.

---

## 옵션 3. Spark Connector {#option-3-spark-connector}

이 옵션은 이미 Spark로 일괄 처리를 수행하는 환경에 적합합니다. Spark Connector의 JDBC Source로 TP 데이터베이스에서 데이터를 읽고, Doris Sink로 Doris에 쓸 수 있습니다.

```java
val jdbcDF = spark.read
  .format("jdbc")
  .option("url", "jdbc:postgresql:dbserver")
  .option("dbtable", "schema.tablename")
  .option("user", "username")
  .option("password", "password")
  .load()

 jdbcDF.write.format("doris")
  .option("doris.table.identifier", "db.table")
  .option("doris.fenodes", "127.0.0.1:8030")
  .option("user", "root")
  .option("password", "")
  .save()
```

관련 문서

- [JDBC로 다른 데이터베이스에 연결하기](https://spark.apache.org/docs/latest/sql-data-sources-jdbc.html)
- [Spark Doris Connector로 일괄 쓰기](../../../connection-integration/data-integration/spark-doris-connector.md#scenario-2-batch-write-doris-data)

---

## 옵션 4. Streaming Job (Doris에 내장된 지속 동기화 기능) {#option-4-streaming-job-built-in-continuous-synchronization-in-doris}

Doris에 내장된 Streaming Job은 외부 컴퓨팅 엔진 없이 MySQL 또는 PostgreSQL의 데이터를 지속적으로 동기화합니다.

### 여러 테이블 동기화 예시 {#multi-table-synchronization-example}

`<sync-user>`와 `<sync-password>`를 MySQL 소스에서 생성한 동기화 계정의 사용자 이름과 비밀번호로 각각 바꿉니다. 사용자 이름에서 `@host` 접미사를 제외합니다.

```sql
CREATE JOB multi_table_sync
ON STREAMING
FROM MYSQL (
        "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
        "driver_url" = "mysql-connector-j-8.0.31.jar",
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

자세한 내용은 [Postgres / MySQL 지속적 데이터 적재](../import-way/streaming-job/continuous-load-overview.md)를 참조하세요.

---

## 옵션 5. 서드파티 동기화 도구 {#option-5-third-party-synchronization-tools}

앞서 소개한 기본 제공 옵션 외에도 커뮤니티 프로젝트나 공급업체에서 제공하는 서드파티 동기화 도구로 데이터를 마이그레이션할 수 있습니다. 이미 동기화 플랫폼을 사용 중이거나 시각적 인터페이스로 작업을 관리하려는 경우에 특히 적합합니다.

- [NineData](https://docs.ninedata.cloud/en/replication/mysql_to_others/mysql_to_doris/)
- [DataX](../../../connection-integration/data-integration/datax.md)
- [SeaTunnel](../../../connection-integration/data-integration/seatunnel.md)
- [CloudCanal](../../../connection-integration/data-integration/cloudcanal.md)

---

## 자주 묻는 질문 {#faq}

**Q1. MySQL 테이블 몇 개를 Doris로 한 번만 마이그레이션하려면 어떤 옵션을 선택해야 하나요?**

**Multi-Catalog**를 사용하세요. JDBC Catalog를 생성한 후 `INSERT INTO` 또는 `CTAS`를 실행하면 추가 구성 요소 없이 마이그레이션을 완료할 수 있습니다.

**Q2. UPDATE / DELETE를 포함한 증분 데이터를 MySQL에서 Doris로 실시간 동기화하려면 어떻게 해야 하나요?**

**Flink Doris Connector + Flink CDC**를 사용하고 Doris Sink에서 `sink.enable-delete = true`를 설정하세요. Doris에 내장된 **Streaming Job**으로 지속적으로 동기화할 수도 있습니다.

**Q3. MySQL 데이터베이스 전체를 Doris로 한 단계에서 동기화하려면 어떻게 해야 하나요?**

Flink Doris Connector의 `mysql-sync-database` 데이터베이스 전체 동기화 기능이나 Streaming Job의 여러 테이블 동기화 기능을 사용하세요. 어느 방식을 사용하든 스키마와 데이터를 모두 한 단계에서 동기화합니다.

**Q4. Oracle, SQL Server, PostgreSQL도 소스 데이터베이스로 지원하나요?**

네. Multi-Catalog와 Flink / Spark 커넥터는 각 데이터베이스의 JDBC 드라이버를 통해 Oracle, SQL Server, PostgreSQL 등의 TP 데이터베이스를 지원합니다. Streaming Job은 현재 MySQL과 PostgreSQL을 지원합니다.

**Q5. 마이그레이션 중에 Doris 테이블의 복제본 수를 어떻게 지정하나요?**

`PROPERTIES('replication_num' = 'N')`으로 복제본 수를 지정하려면 해당 구문을 `CTAS` 문에 넣습니다. Flink의 데이터베이스 전체 동기화 명령을 사용하는 경우에는 `--table-conf replication_num=N`을 전달합니다.
