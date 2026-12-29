---
{
    "title": "Arrow Flight SQL 기반 고속 데이터 전송 경로",
    "sidebar_label": "Arrow Flight SQL",
    "language": "ko",
    "description": "Doris에서 대량의 데이터를 고속으로 읽는 방법을 알아봅니다. Python/Java 클라이언트는 Arrow Flight SQL 프로토콜을 통해 Arrow 컬럼 형식의 데이터를 직접 가져올 수 있으며, MySQL/JDBC 대비 성능이 수십 배에서 수백 배까지 향상됩니다. BI 도구 연동 방법과 자주 발생하는 오류의 해결 방법도 다룹니다.",
    "keywords": [
        "Arrow Flight SQL",
        "ADBC Driver",
        "Doris 컬럼 형식 데이터 읽기",
        "pydoris",
        "jdbc:arrow-flight-sql",
        "flight-sql-jdbc-core",
        "Doris 고속 데이터 전송",
        "i/o timeout",
        "invalid bearer token",
        "parameter ordinal 1 out of range"
    ]
}
---

<!-- Knowledge type: Capability definition + Operation steps + Troubleshooting -->
<!-- Applicable scenarios: High-speed read of Doris data / Python/Java integration / BI tool integration / Troubleshooting -->

:::caution 실험적 기능
이 문서에서 설명하는 Arrow Flight SQL 고속 데이터 전송은 현재 **실험적 기능**입니다. 프로덕션 환경에서는 사용을 권장하지 않습니다. 사용 중 문제가 발생하면 메일링 리스트나 [GitHub Issue](https://github.com/apache/doris/issues/65615)를 통해 알려 주세요.
:::

Doris 2.1부터 Arrow Flight SQL 프로토콜 기반의 고속 데이터 전송 경로를 제공합니다. 여러 언어에서 SQL로 Doris의 대량 데이터를 고속으로 읽을 수 있습니다. 일부 시나리오에서는 MySQL 클라이언트나 JDBC/ODBC 드라이버를 사용하는 방식보다 성능이 수십 배에서 수백 배까지 향상됩니다. Arrow Flight SQL은 동일한 프로토콜을 따르는 데이터베이스와 원활하게 연동할 수 있는 범용 JDBC 드라이버도 제공합니다.

## 적용 시나리오 {#applicable-scenarios}

- 분석을 위해 Doris에서 대량의 데이터를 일괄 내보냅니다. MySQL/JDBC 프로토콜 대비 성능이 수십 배에서 수백 배까지 향상됩니다.
- 후속 데이터 분석에서 Apache Arrow나 Pandas 같은 컬럼 형식을 사용하며, 행 형식을 컬럼 형식으로 변환하는 오버헤드를 줄여야 합니다.
- DBeaver 같은 BI 도구에서 Arrow Flight SQL 프로토콜로 Doris에 접속합니다.
- Spark, Flink 같은 빅데이터 구성 요소에서 Doris 데이터를 Arrow 형식으로 고속으로 읽습니다.

## 동작 원리 {#implementation-principle}

<!-- Knowledge type: Architecture principle -->

Doris는 쿼리 결과를 컬럼 형식의 Block으로 구성합니다. 2.1 이전 버전에서는 MySQL 클라이언트나 JDBC/ODBC 드라이버로 쿼리 결과를 전송할 때 컬럼 형식의 Block을 행 기반 바이트로 직렬화해야 합니다. 클라이언트는 이를 다시 컬럼 형식으로 역직렬화합니다.

Arrow Flight SQL 기반의 고속 데이터 전송 경로에서는 클라이언트도 Arrow 컬럼 형식을 지원할 경우 전송 과정 전체에서 직렬화와 역직렬화를 생략합니다. 이로써 해당 작업에 드는 시간과 성능 오버헤드를 없앱니다.

![Arrow_Flight_SQL](/images/next/connection-integration/arrow-flight.jpg)

추가 참고 자료

- Apache Arrow 공식 설치 가이드인 [Apache Arrow](https://arrow.apache.org/install/)
- Doris의 Arrow Flight 프로토콜 구현을 설명하는 [Doris support Arrow Flight SQL protocol](https://github.com/apache/doris/issues/25514)

## 서버 측 설정 {#server-side-configuration}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Pre-deployment preparation -->

Arrow Flight SQL을 사용하려면 Doris FE와 BE에서 Arrow Flight SQL 서비스를 활성화해야 합니다.

1. `arrow_flight_sql_port` 설정을 `fe/conf/fe.conf`에서 사용 가능한 포트(예: `8070`)로 변경합니다.
2. `arrow_flight_sql_port` 설정을 `be/conf/be.conf`에서 사용 가능한 포트(예: `8050`)로 변경합니다.
3. 클러스터를 재시작합니다.

:::caution
`arrow_flight_sql_port`는 `fe.conf`와 `be.conf`에서 서로 다른 값으로 설정해야 합니다.
:::

서비스가 정상적으로 시작되었는지 확인하려면 다음 로그에서 해당 키워드를 찾습니다.

| 역할 | 로그 파일 | 키워드 |
| ---- | --------- | ------ |
| FE | `fe/log/fe.log` | `Arrow Flight SQL service is started` |
| BE | `be/log/be.INFO` | `Arrow Flight Service bind to host` |

## 인증 및 메타데이터 가시성

4.1 시리즈에서는 4.1.6부터, 4.2 시리즈에서는 4.2.0부터 [인증 통합에 연결된](../sql-manual/sql-statements/account-management/CREATE-USER.md) 계정은 Flight SQL을 통해 로컬 비밀번호 인증을 사용할 수 없습니다. 계정의 인증 방식을 변경하기 전에 클라이언트의 로그인 방식을 확인하세요.

4.1.6과 현재 개발 버전에서 `GetCatalogs`는 현재 계정으로 볼 수 있는 Catalog만 이름순으로 정렬하여 반환합니다. `internal`이 첫 번째 항목이라고 가정하지 말고 이름으로 Catalog를 선택하세요. 4.2.0에서는 여전히 `internal`이 첫 번째로 표시됩니다. 이 목록만으로는 Catalog 내 데이터를 읽을 권한이 있는지 확인할 수 없습니다.

## 준비된 쿼리에 파라미터 바인딩 {#binding-parameters-to-prepared-queries}

4.1.5부터 Arrow Flight SQL은 준비된 쿼리에 스칼라 파라미터 한 행을 바인딩할 수 있습니다. 4.2.0에서도 지원됩니다. 실행하기 전에 모든 `?` 자리 표시자에 값을 지정합니다. `NULL`도 바인딩할 수 있으며, 실행할 때마다 새 값으로 구성된 행을 바인딩해 같은 준비된 쿼리를 여러 번 실행할 수 있습니다.

다음 예제는 이미 열린 JDBC 연결인 `Connection conn`을 사용합니다. 첫 번째 실행에서는 `42`를 반환하고, 두 번째 실행에서는 SQL `NULL`을 반환합니다.

```java
try (PreparedStatement stmt = conn.prepareStatement("SELECT CAST(? AS INT) AS value_int")) {
    stmt.setInt(1, 42);
    try (ResultSet rows = stmt.executeQuery()) {
        if (rows.next()) System.out.println(rows.getInt(1));
    }
    stmt.setNull(1, java.sql.Types.INTEGER);
    try (ResultSet rows = stmt.executeQuery()) {
        if (rows.next()) System.out.println(rows.getObject(1));
    }
}
```

지원되는 스칼라 타입에는 불리언, 부호 있는 정수, 유한한 부동소수점 값, 십진수, 문자열, 날짜, 타임스탬프가 포함됩니다. 한 번의 바인딩에는 여러 행, 사전 인코딩된 파라미터 또는 복합 타입을 포함할 수 없습니다. 현재 개발 버전에서는 Arrow Flight SQL 연결을 통해 쿼리를 마스터 FE로 전달할 수 없습니다. 전달이 필요한 쿼리는 마스터 FE에 직접 연결해 실행하세요.

## 4.1.5부터 적용되는 타입 매핑과 리소스 해제 {#type-mapping-and-resource-release-since-415}

4.1.5부터 Arrow 스키마는 중첩된 ARRAY / MAP / STRUCT 값의 하위 필드에 대해 논리 타입 메타데이터와 NULL 허용 여부를 보존합니다. `DATETIME`은 시간대가 없는 타임스탬프를 사용합니다. `TIMESTAMPTZ`는 세션 시간대가 표시된 타임스탬프를 사용하며, `Z`는 `UTC`로 정규화됩니다. 두 타입은 각각의 시간대 의미에 맞게 파싱하세요. 지원 범위를 벗어난 타임스탬프는 잘리거나 범위 안으로 순환하는 대신 오류를 일으킵니다.

읽기를 마치기 전에 결과 스트림을 닫으면 해당 쿼리가 취소되고 리소스가 해제됩니다. 클라이언트는 Reader와 Statement를 올바르게 닫아야 합니다. Coordinator를 유지해야 하는 외부 테이블 배치 스캔에 적용되는 FE 설정 [`arrow_flight_deferred_query_idle_timeout_second`](../admin-manual/config/fe-config.md#arrow_flight_deferred_query_idle_timeout_second)의 기본값은 `3600`초입니다. 만료 기한은 쿼리 실행 제한 시간보다 짧아지지 않으며, Coordinator를 해제해도 세션은 열린 상태로 유지됩니다.

4.1.5부터 Arrow Flight 쿼리는 MySQL 프로토콜의 SQL 결과 캐시와 MySQL 단건 쿼리의 단축 실행 경로를 명시적으로 우회합니다. 쿼리는 정상적으로 실행됩니다.

## Python 사용 방법 {#python-usage}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: Python application integration with Doris -->

Python ADBC Driver로 Doris에 연결하면 데이터를 매우 빠르게 읽을 수 있습니다. 필요한 Python 버전은 >= 3.9입니다. 다음은 ADBC Driver로 DDL, DML, 세션 변수 설정, Show 문 등 일반적인 데이터베이스 작업을 수행하는 예입니다.

### 1. 종속성 설치 {#1-install-dependencies}

ADBC Driver는 PyPI에 배포되며 `pip`로 설치할 수 있습니다.

```bash
pip install adbc_driver_manager
pip install adbc_driver_flightsql
```

코드에서 다음 모듈을 가져옵니다.

```Python
import adbc_driver_manager
import adbc_driver_flightsql.dbapi as flight_sql

>>> print(adbc_driver_manager.__version__)
1.1.0
>>> print(adbc_driver_flightsql.__version__)
1.1.0
```

### 2. 연결 설정 {#2-establish-a-connection}

Doris의 Arrow Flight SQL 서비스와 통신하는 클라이언트를 만들려면 FE 호스트, Arrow Flight 포트, 사용자 이름과 비밀번호를 지정해야 합니다.

FE와 BE의 Arrow Flight SQL 서비스가 각각 `8070`과 `8050` 포트에서 실행되고, 사용자 이름과 비밀번호가 각각 `user`와 `pass`라고 가정합니다. 연결 방법은 다음과 같습니다.

```Python
conn = flight_sql.connect(uri="grpc://{FE_HOST}:{fe.conf:arrow_flight_sql_port}", db_kwargs={
            adbc_driver_manager.DatabaseOptions.USERNAME.value: "user",
            adbc_driver_manager.DatabaseOptions.PASSWORD.value: "pass",
        })
cursor = conn.cursor()
```

연결이 설정되면 반환된 커서에서 SQL을 사용해 테이블 생성, 메타데이터 조회, 데이터 적재, 쿼리 실행 등의 작업을 수행할 수 있습니다.

### 3. DDL 실행 및 메타데이터 조회 {#3-execute-ddl-and-query-metadata}

SQL을 `cursor.execute()` 함수에 전달해 테이블을 생성하고 메타데이터를 조회합니다.

```Python
cursor.execute("DROP DATABASE IF EXISTS arrow_flight_sql FORCE;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("create database arrow_flight_sql;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show databases;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("use arrow_flight_sql;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("""CREATE TABLE arrow_flight_sql_test
    (
         k0 INT,
         k1 DOUBLE,
         K2 varchar(32) NULL DEFAULT "" COMMENT "",
         k3 DECIMAL(27,9) DEFAULT "0",
         k4 BIGINT NULL DEFAULT '10',
         k5 DATE,
    )
    DISTRIBUTED BY HASH(k5) BUCKETS 5
    PROPERTIES("replication_num" = "1");""")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show create table arrow_flight_sql_test;")
print(cursor.fetchallarrow().to_pandas())
```

`StatusResult`가 `0`을 반환하면 쿼리가 성공적으로 실행된 것입니다. 이 반환 방식은 JDBC 호환성을 위한 것입니다.

```text
  StatusResult
0            0

  StatusResult
0            0

                   Database
0         __internal_schema
1          arrow_flight_sql
..                      ...
507             udf_auth_db

[508 rows x 1 columns]

  StatusResult
0            0

  StatusResult
0            0
                   Table                                       Create Table
0  arrow_flight_sql_test  CREATE TABLE `arrow_flight_sql_test` (\n  `k0`...
```

### 4. 데이터 적재 {#4-ingest-data}

`INSERT INTO`를 실행해 생성한 테이블에 소량의 테스트 데이터를 적재합니다.

```Python
cursor.execute("""INSERT INTO arrow_flight_sql_test VALUES
        ('0', 0.1, "ID", 0.0001, 9999999999, '2023-10-21'),
        ('1', 0.20, "ID_1", 1.00000001, 0, '2023-10-21'),
        ('2', 3.4, "ID_1", 3.1, 123456, '2023-10-22'),
        ('3', 4, "ID", 4, 4, '2023-10-22'),
        ('4', 122345.54321, "ID", 122345.54321, 5, '2023-10-22');""")
print(cursor.fetchallarrow().to_pandas())
```

다음 출력은 데이터 적재에 성공했음을 나타냅니다.

```text
  StatusResult
0            0
```

:::tip
Doris에 대량의 데이터를 적재할 때는 `pydoris`로 Stream Load를 실행하는 것을 권장합니다.
:::

### 5. 쿼리 실행 {#5-execute-queries}

방금 데이터를 적재한 테이블을 대상으로 집계, 정렬, 세션 변수 설정 등을 실습합니다.

```Python
cursor.execute("select * from arrow_flight_sql_test order by k0;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("set exec_mem_limit=2000;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show variables like \"%exec_mem_limit%\";")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("select k5, sum(k1), count(1), avg(k3) from arrow_flight_sql_test group by k5;")
print(cursor.fetch_df())
```

출력 결과

```text
   k0            k1    K2                k3          k4          k5
0   0       0.10000    ID       0.000100000  9999999999  2023-10-21
1   1       0.20000  ID_1       1.000000010           0  2023-10-21
2   2       3.40000  ID_1       3.100000000      123456  2023-10-22
3   3       4.00000    ID       4.000000000           4  2023-10-22
4   4  122345.54321    ID  122345.543210000           5  2023-10-22

[5 rows x 6 columns]

  StatusResult
0            0

    Variable_name Value Default_Value Changed
0  exec_mem_limit  2000    2147483648       1

           k5  Nullable(Float64)_1  Int64_2 Nullable(Decimal(38, 9))_3
0  2023-10-22         122352.94321        3            40784.214403333
1  2023-10-21              0.30000        2                0.500050005

[2 rows x 5 columns]
```

:::caution
쿼리 결과를 컬럼 형식으로 유지하려면 다음 두 가지 방법 중 하나로 결과를 가져옵니다.

- `cursor.fetchallarrow()`는 Arrow 형식을 반환합니다.
- `cursor.fetch_df()`는 Pandas DataFrame을 직접 반환합니다.

`cursor.fetchall()`은 사용하지 마세요. 컬럼 형식의 데이터를 다시 행 기반 형식으로 변환하므로 사실상 mysql-client를 사용하는 것과 같습니다. 클라이언트 측에서 컬럼을 행으로 변환하는 작업이 추가되어 mysql-client보다 느릴 수도 있습니다.
:::

### 6. 전체 예제 {#6-complete-example}

```Python
# Doris Arrow Flight SQL Test

# step 1, library is released on PyPI and can be easily installed.
# pip install adbc_driver_manager
# pip install adbc_driver_flightsql
import adbc_driver_manager
import adbc_driver_flightsql.dbapi as flight_sql

# step 2, create a client that interacts with the Doris Arrow Flight SQL service.
# Modify arrow_flight_sql_port in fe/conf/fe.conf to an available port, such as 8070.
# Modify arrow_flight_sql_port in be/conf/be.conf to an available port, such as 8050.
conn = flight_sql.connect(uri="grpc://{FE_HOST}:{fe.conf:arrow_flight_sql_port}", db_kwargs={
            adbc_driver_manager.DatabaseOptions.USERNAME.value: "root",
            adbc_driver_manager.DatabaseOptions.PASSWORD.value: "",
        })
cursor = conn.cursor()

# interacting with Doris via SQL using Cursor
def execute(sql):
    print("\n### execute query: ###\n " + sql)
    cursor.execute(sql)
    print("### result: ###")
    print(cursor.fetchallarrow().to_pandas())

# step3, execute DDL statements, create database/table, show stmt.
execute("DROP DATABASE IF EXISTS arrow_flight_sql FORCE;")
execute("show databases;")
execute("create database arrow_flight_sql;")
execute("show databases;")
execute("use arrow_flight_sql;")
execute("""CREATE TABLE arrow_flight_sql_test
    (
         k0 INT,
         k1 DOUBLE,
         K2 varchar(32) NULL DEFAULT "" COMMENT "",
         k3 DECIMAL(27,9) DEFAULT "0",
         k4 BIGINT NULL DEFAULT '10',
         k5 DATE,
    )
    DISTRIBUTED BY HASH(k5) BUCKETS 5
    PROPERTIES("replication_num" = "1");""")
execute("show create table arrow_flight_sql_test;")


# step4, insert into
execute("""INSERT INTO arrow_flight_sql_test VALUES
        ('0', 0.1, "ID", 0.0001, 9999999999, '2023-10-21'),
        ('1', 0.20, "ID_1", 1.00000001, 0, '2023-10-21'),
        ('2', 3.4, "ID_1", 3.1, 123456, '2023-10-22'),
        ('3', 4, "ID", 4, 4, '2023-10-22'),
        ('4', 122345.54321, "ID", 122345.54321, 5, '2023-10-22');""")


# step5, execute queries, aggregation, sort, set session variable
execute("select * from arrow_flight_sql_test order by k0;")
execute("set exec_mem_limit=2000;")
execute("show variables like \"%exec_mem_limit%\";")
execute("select k5, sum(k1), count(1), avg(k3) from arrow_flight_sql_test group by k5;")

# step6, close cursor 
cursor.close()
```

## Java 사용 방법 {#java-usage}

<!-- Knowledge type: Operation steps + Architecture selection decision -->
<!-- Applicable scenarios: Java application integration with Doris -->

Java에서는 세 가지 방식으로 연결할 수 있습니다. 각 방식의 특징과 권장 사용 상황은 다음과 같습니다.

| 연결 방식 | URL 형식 | 반환 형식 | 권장 사용 상황 |
| --------- | -------- | --------- | -------------- |
| **JDBC (`jdbc:arrow-flight-sql`)** | `jdbc:arrow-flight-sql://...` | JDBC ResultSet(행 기반) | 후속 분석에 **행 기반 형식**을 사용하거나 BI 도구 또는 기존 JDBC 코드와의 호환성이 필요한 경우 |
| **Flight ADBC Driver** | `grpc://...` | Arrow(컬럼 형식) | 후속 분석에 **Arrow / 컬럼 형식**을 사용하며 최적의 성능이 중요한 경우 |
| **Flight JDBC Driver(ADBC 래퍼)** | `jdbc:arrow-flight-sql://...` | Arrow(컬럼 형식) | Flight ADBC Driver와 사용 상황이 같으면서 프로젝트에서 `jdbc:arrow-flight-sql` URL 형식을 유지해야 하는 경우 |

[JDBC/Java Arrow Flight SQL Sample](https://github.com/apache/doris/blob/master/samples/arrow-flight-sql/java/README.md)의 예제로 연결 방식별 성능을 테스트할 수 있습니다. 예상 결과는 [Add Arrow Flight Sql demo for Java](https://github.com/apache/doris/pull/45306)에 설명되어 있습니다. Java의 Arrow Flight SQL 연결 방식과 기존 `jdbc:mysql`의 성능을 비교하려면 [GitHub Issue 25514 (Section 6.2)](https://github.com/apache/doris/issues/25514)를 참고하세요.

**추가 권장 사항**

- JDBC `ResultSet`이든 Arrow 데이터든, 파싱에는 데이터를 읽는 데 걸리는 시간보다 더 많은 시간이 듭니다. Arrow Flight SQL의 성능이 `jdbc:mysql://`보다 크게 개선되지 않으면 데이터 파싱에 시간이 너무 오래 걸리는지 먼저 확인하세요.
- 모든 연결 방식에서 JDK 17이 JDK 1.8보다 데이터를 더 빠르게 읽습니다.
- 데이터양이 매우 많을 때 Arrow Flight SQL은 `jdbc:mysql://`보다 메모리를 적게 사용합니다. 메모리가 제한된 환경에서는 Arrow Flight SQL을 먼저 사용해 보세요.
- 위의 세 가지 방식 외에도 네이티브 `FlightClient`로 Arrow Flight Server에 직접 연결할 수 있습니다. 이 방식은 더 유연하며 여러 엔드포인트에서 병렬로 읽을 수 있습니다. Flight ADBC Driver도 `FlightClient`를 기반으로 연결을 생성하며, `FlightClient`를 직접 사용하는 것보다 간편합니다.

:::caution
Java 9 이상을 사용할 때는 일부 JDK 내부 API에 접근할 수 있도록 Java 명령에 `--add-opens=java.base/java.nio=ALL-UNNAMED`를 추가해야 합니다. 이 인수가 없으면 다음 오류 중 하나가 발생합니다.

- `module java.base does not "opens java.nio" to unnamed module`
- `module java.base does not "opens java.nio" to org.apache.arrow.memory.core`
- `java.lang.NoClassDefFoundError: Could not initialize class org.apache.arrow.memory.util.MemoryUtil (Internal; Prepare)`

이 인수를 추가하는 방법은 두 가지입니다.

```shell
# Option 1: Add via command-line argument directly
$ java --add-opens=java.base/java.nio=ALL-UNNAMED -jar ...

# Option 2: Add via environment variable
$ env _JAVA_OPTIONS="--add-opens=java.base/java.nio=ALL-UNNAMED" java -jar ...
```

IntelliJ IDEA에서 디버깅할 때는 이 인수를 `Build and run` 항목에 추가합니다. 이 항목은 `Run/Debug Configurations`에 있습니다. 아래 그림을 참고하세요.

![arrow-flight-sql-IntelliJ](/images/db-connect/arrow-flight-sql/arrow-flight-sql-IntelliJ.png)
:::

### 옵션 1: `jdbc:arrow-flight-sql` {#option-1-jdbcarrow-flight-sql}

Arrow Flight SQL 프로토콜용 오픈 소스 JDBC 드라이버는 표준 JDBC API와 호환됩니다. 대부분의 BI 도구에서 JDBC로 Doris에 접속할 수 있으며 Apache Arrow 데이터를 고속으로 전송할 수 있습니다. 사용법은 MySQL JDBC 드라이버와 비슷합니다. 연결 URL에서 `jdbc:mysql` 프로토콜을 `jdbc:arrow-flight-sql` 프로토콜로 바꾸면 됩니다. 쿼리 결과는 기존과 마찬가지로 JDBC `ResultSet` 데이터 구조로 반환됩니다.

POM 종속성

```xml
<properties>
    <arrow.version>17.0.0</arrow.version>
</properties>
<dependencies>
    <dependency>
        <groupId>org.apache.arrow</groupId>
        <artifactId>flight-sql-jdbc-core</artifactId>
        <version>${arrow.version}</version>
    </dependency>
</dependencies>
```

연결 코드 예제

```Java
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

Class.forName("org.apache.arrow.driver.jdbc.ArrowFlightJdbcDriver");
String DB_URL = "jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}?useServerPrepStmts=false"
        + "&cachePrepStmts=true&useSSL=false&useEncryption=false";
String USER = "root";
String PASS = "";

Connection conn = DriverManager.getConnection(DB_URL, USER, PASS);
Statement stmt = conn.createStatement();
ResultSet resultSet = stmt.executeQuery("select * from information_schema.tables;");
while (resultSet.next()) {
    System.out.println(resultSet.toString());
}

resultSet.close();
stmt.close();
conn.close();
```

### 옵션 2: Flight ADBC Driver / Flight JDBC Driver {#option-2-flight-adbc-driver--flight-jdbc-driver}

Java에서는 JDBC를 사용하는 방식 외에도 드라이버를 생성해 Doris에서 직접 데이터를 읽고 Arrow 형식으로 반환할 수 있습니다. 다음 예제는 ADBC Driver와 JDBC Driver(ADBC 래퍼)로 Doris의 Arrow Flight Server에 연결하는 방법을 보여 줍니다.

POM 종속성

```xml
<properties>
    <adbc.version>0.15.0</adbc.version>
</properties>

<dependencies>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-jdbc</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-core</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-manager</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-sql</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-flight-sql</artifactId>
        <version>${adbc.version}</version>
    </dependency>
</dependencies>
```

#### Flight ADBC Driver {#flight-adbc-driver}

연결 코드 예제

```Java
// 1. new driver
final BufferAllocator allocator = new RootAllocator();
FlightSqlDriver driver = new FlightSqlDriver(allocator);
Map<String, Object> parameters = new HashMap<>();
AdbcDriver.PARAM_URI.set(parameters, Location.forGrpcInsecure("{FE_HOST}", {fe.conf:arrow_flight_sql_port}).getUri().toString());
AdbcDriver.PARAM_USERNAME.set(parameters, "root");
AdbcDriver.PARAM_PASSWORD.set(parameters, "");
AdbcDatabase adbcDatabase = driver.open(parameters);

// 2. new connection
AdbcConnection connection = adbcDatabase.connect();
AdbcStatement stmt = connection.createStatement();

// 3. execute query
stmt.setSqlQuery("select * from information_schema.tables;");
QueryResult queryResult = stmt.executeQuery();
ArrowReader reader = queryResult.getReader();

// 4. load result
List<String> result = new ArrayList<>();
while (reader.loadNextBatch()) {
    VectorSchemaRoot root = reader.getVectorSchemaRoot();
    String tsvString = root.contentToTSVString();
    result.add(tsvString);
}
System.out.printf("batchs %d\n", result.size());

// 5. close
reader.close();
queryResult.close();
stmt.close();
connection.close();
```

#### Flight JDBC Driver(ADBC 래퍼) {#flight-jdbc-driver-adbc-wrapper}

연결 코드 예제

```Java
final Map<String, Object> parameters = new HashMap<>();
AdbcDriver.PARAM_URI.set(
        parameters,"jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}?useServerPrepStmts=false&cachePrepStmts=true&useSSL=false&useEncryption=false");
AdbcDriver.PARAM_USERNAME.set(parameters, "root");
AdbcDriver.PARAM_PASSWORD.set(parameters, "");
try (
        BufferAllocator allocator = new RootAllocator();
        AdbcDatabase db = new JdbcDriver(allocator).open(parameters);
        AdbcConnection connection = db.connect();
        AdbcStatement stmt = connection.createStatement()
) {
    stmt.setSqlQuery("select * from information_schema.tables;");
    AdbcStatement.QueryResult queryResult = stmt.executeQuery();
    ArrowReader reader = queryResult.getReader();
    List<String> result = new ArrayList<>();
    while (reader.loadNextBatch()) {
        VectorSchemaRoot root = reader.getVectorSchemaRoot();
        String tsvString = root.contentToTSVString();
        result.add(tsvString);
    }
    long etime = System.currentTimeMillis();
    System.out.printf("batchs %d\n", result.size());

    reader.close();
    queryResult.close();
    stmt.close();
}  catch (Exception e) {
    e.printStackTrace();
}
```

## 타입 매핑 {#type-mapping}

<!-- Knowledge type: Behavior description -->
<!-- Applicable scenarios: Parsing Arrow results on the client -->

:::caution 동작 변경 사항(4.1.4)

4.1.4부터 Arrow Flight SQL은 `DATETIME` / `DATETIMEV2` 값을 **시간대 정보가 없는** Arrow 타임스탬프로 반환합니다. `TIMESTAMPTZ`는 계속 시간대 정보가 있는 타임스탬프로 반환합니다.

4.1.4 이전에는 `DATETIME`에 시간대 정보가 있는 것으로 표시되어, 클라이언트가 로컬 시간대로 파싱할 때 시간대 오프셋을 추가로 적용했습니다. 업그레이드 후에는 `DATETIME` 컬럼을 시간대 정보가 없는 현지 시각 값으로 파싱하세요.

이 버전에서는 다음 타입 메타데이터도 수정되었습니다.

- `GetTables` 메타데이터 엔드포인트에서 `DATEV2`의 Arrow 타입이 `Date(MILLISECOND)`에서 `Date(DAY)`로 수정되었습니다.
- `ARRAY` / `MAP` / `STRUCT`의 메타데이터에는 이제 임시 타입 대신 실제 하위 필드 타입이 표시됩니다.

:::

## 서드파티 구성 요소와 연동 {#integration-with-third-party-components}

<!-- Knowledge type: Integration solution -->
<!-- Applicable scenarios: BI tool / Spark / Flink integration -->

### BI 도구(DBeaver 등) {#bi-tools-dbeaver-and-others}

Doris v2.1.8부터 DBeaver 같은 BI 도구에서 `arrow-flight-sql` 프로토콜로 Doris에 연결할 수 있습니다. 설정 방법은 다음 문서를 참고하세요.

- [How to use JDBC driver with DBeaver client](https://www.dremio.com/blog/jdbc-driver-for-arrow-flight-sql/#h-how-to-use-jdbc-driver-with-dbeaver-client)
- [Dremio Sonar - Client Applications: DBeaver](https://docs.dremio.com/current/sonar/client-applications/clients/dbeaver/?_gl=1*1epgwh0*_gcl_au*MjUyNjE1ODM0LjE3MzQwMDExNDg)

### Spark와 Flink {#spark-and-flink}

Arrow Flight는 공식적으로 Spark와 Flink를 지원할 계획이 없습니다([GitHub Issue](https://github.com/apache/arrow-adbc/issues/1490) 참고). 아래 커넥터는 24.0.0부터 Arrow Flight SQL을 통한 Doris 접속을 지원하며, 읽기 성능이 몇 배 향상될 것으로 예상됩니다.

- [Doris Spark Connector](https://github.com/apache/doris-spark-connector)
- [Doris Flink Connector](https://github.com/apache/doris-flink-connector)

앞서 커뮤니티는 [Spark-Flight-Connector](https://github.com/qwshen/spark-flight-connector)를 참고해 Spark에서 `FlightClient`로 Doris에 연결하는 방식을 테스트했습니다. 결과는 다음과 같습니다.

- Arrow와 Doris Block 간 변환은 CSV와 Doris Block 간 변환보다 10배 빠릅니다.
- Arrow는 Map과 Array 같은 복합 타입을 더 잘 지원합니다.
- Arrow 데이터는 압축 효율이 높아 전송 시 네트워크 오버헤드가 더 적습니다.

다만 Doris의 Arrow Flight는 아직 여러 노드에서 병렬로 읽는 기능을 구현하지 않았습니다. 쿼리 결과는 여전히 단일 BE 노드에 모인 후 반환됩니다. 단순히 대량의 데이터를 일괄 내보내는 경우에는 Tablet 단위의 병렬 읽기를 지원하는 Doris Spark Connector보다 성능이 낮을 수 있습니다.

Spark에서 Arrow Flight SQL로 Doris에 연결하는 기능을 직접 구현하려면 다음 오픈 소스 프로젝트를 참고하세요.

- [Spark-Flight-Connector](https://github.com/qwshen/spark-flight-connector)
- [Dremio-Flight-Connector](https://github.com/dremio-hub/dremio-flight-connector)

## 고급 설정 {#advanced-configuration}

<!-- Knowledge type: Configuration parameters + Deployment solution -->
<!-- Applicable scenarios: Performance tuning / Complex deployment topologies -->

### 여러 BE에서 결과를 병렬로 반환 {#multi-be-parallel-result-return}

기본적으로 Doris는 모든 BE 노드의 쿼리 결과를 단일 BE 노드에 모읍니다. 프로토콜별 동작은 다음과 같습니다.

- **MySQL/JDBC 쿼리**의 경우, FE가 결과를 모은 BE 노드에 쿼리 결과를 요청합니다.
- **Arrow Flight SQL 쿼리**의 경우, FE가 해당 BE 노드의 IP와 포트를 엔드포인트로 구성해 ADBC 클라이언트에 반환합니다. ADBC 클라이언트는 이 엔드포인트에 데이터를 요청합니다.

#### 시나리오 1: 단순 SELECT로 데이터 가져오기(Join/Sort/윈도우 함수 없음) {#scenario-1-pure-select-pull-no-joinsortwindow-functions}

Doris에서 데이터를 가져오는 단순 SELECT 쿼리에 Join, Sort, 윈도우 함수처럼 데이터 셔플을 일으키는 연산자가 없다면 쿼리를 Tablet 단위로 나눌 수 있습니다. Doris Spark/Flink Connector는 이 방식을 사용해 두 단계로 병렬 읽기를 수행합니다.

1. `EXPLAIN SQL`을 실행합니다. FE가 반환하는 쿼리 계획의 ScanOperator에는 전체 Tablet ID 목록이 포함됩니다.
2. 이 Tablet ID 목록을 기준으로 원래 SQL을 여러 SQL 문으로 나눕니다. 각 SQL 문은 전체 Tablet 중 일부만 읽습니다. 예시는 다음과 같습니다.

    ```sql
    SELECT * FROM t1 TABLET(10001,10002) limit 1000;
    ```

    분할된 SQL 문은 병렬로 실행할 수 있습니다. 자세한 내용은 [Support select table sample](https://github.com/apache/doris/pull/10170)을 참고하세요.

#### 시나리오 2: 최상위 연산이 집계인 쿼리 {#scenario-2-queries-with-aggregation-at-the-outermost-layer}

`select k1, sum(k2) from xxx group by k1` 형태의 쿼리는 Doris v3.0.4부터 다음 설정을 사용해 각 BE 노드가 결과를 개별적으로 반환하도록 할 수 있습니다.

```sql
set enable_parallel_result_sink=true;
```

ADBC 클라이언트는 FE가 반환한 엔드포인트 목록을 받은 후 여러 BE 노드에서 결과를 병렬로 가져옵니다. 구현 세부 사항은 [support parallel result sink](https://github.com/apache/doris/pull/36053)를 참고하세요.

:::caution
집계 결과가 작을 때 여러 BE에서 결과를 반환하면 RPC 부하가 증가합니다.
:::

이론적으로는 최상위 연산이 정렬인 쿼리를 제외한 모든 쿼리에서 BE 노드별로 결과를 병렬 반환할 수 있습니다. 이 기능은 아직 구현되지 않았습니다.

### 여러 BE가 동일한 외부 접속 IP를 공유하는 구성 {#multiple-bes-sharing-the-same-external-access-ip}

FE 노드는 클러스터 외부에서 접속할 수 있고, 모든 BE 노드는 클러스터 내부에서만 접속할 수 있는 배포 구성이 있습니다.

- MySQL 클라이언트나 JDBC로 Doris에 연결하면 FE가 결과를 반환하므로 쿼리를 실행할 수 있습니다.
- Arrow Flight SQL로 Doris에 연결하면 쿼리 실행이 실패합니다. ADBC 클라이언트가 쿼리 결과를 가져오려면 BE 노드에 직접 연결해야 하기 때문입니다.

프로덕션 환경에서는 일반적으로 BE 노드를 클러스터 외부에 노출하기 어렵습니다. 모든 BE 노드 앞에 Nginx 같은 리버스 프록시를 두면 Nginx에 접속하는 외부 클라이언트를 임의의 BE 노드로 라우팅할 수 있습니다. 기본적으로 Arrow Flight SQL 쿼리 결과도 임의로 선택된 특정 BE 노드에 저장됩니다. 결과가 저장된 BE 노드와 Nginx가 라우팅한 BE 노드가 다르면 BE 내부에서 데이터를 전달합니다.

Doris v2.1.8부터 여러 BE 노드가 공유하는 외부 접속 IP와 포트를 각각 `public_host`와 `arrow_flight_sql_proxy_port`에 지정할 수 있습니다. 이 설정을 모든 BE 노드의 `be.conf`에 적용하면 쿼리 결과가 올바르게 전달되어 ADBC 클라이언트에 반환됩니다.

```conf
public_host={nginx ip}
arrow_flight_sql_proxy_port={nginx port}
```

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Error diagnosis / Compatibility issues -->

### 1. `i/o timeout` 오류 {#1-error-io-timeout}

**질문:** 전체 오류 메시지는 `connection error: desc = "transport: Error while dialing: dial tcp <ip:arrow_flight_port>: i/o timeout"`입니다.

**답변:** 오류 메시지의 `<ip:arrow_flight_port>`가 어느 역할의 노드에 해당하는지에 따라 두 가지 경우로 나누어 확인합니다.

**사례 1: `<ip:arrow_flight_port>`가 FE 노드의 IP와 `arrow_flight_port`인 경우**

1. FE 노드에서 Arrow Flight Server가 정상적으로 시작되었는지 확인합니다. `Arrow Flight SQL service is started`가 `fe/log/fe.log`에 있으면 정상적으로 시작된 것입니다.
2. FE의 Arrow Flight Server가 정상적으로 시작되었다면 클라이언트 머신에서 해당 IP로 `ping`을 보낼 수 있는지 확인합니다. 연결할 수 없다면 FE 노드에 외부에서 접속할 수 있는 IP를 활성화하고 클러스터를 다시 배포해야 합니다.

**사례 2: `<ip:arrow_flight_port>`가 BE 노드의 IP와 `arrow_flight_port`인 경우**

1. BE 노드에서 Arrow Flight Server가 정상적으로 시작되었는지 확인합니다. `Arrow Flight Service bind to host`가 `be/log/be.INFO`에 있으면 정상적으로 시작된 것입니다.
2. BE의 Arrow Flight Server가 정상적으로 시작되었다면 클라이언트 머신에서 해당 IP로 `ping`을 보낼 수 있는지 확인합니다.

BE 노드가 클러스터 내부 네트워크에 있다는 사실을 알고 있다면 다음 두 가지 방법 중 하나를 사용하세요.

- 각 BE 노드에 외부에서 접속할 수 있는 IP를 활성화합니다. Doris v2.1.8부터는 `public_host`를 해당 BE 노드의 `be.conf`에서 이 IP로 설정합니다. 같은 방법으로 모든 BE 노드의 `public_host`를 클라이언트가 접속할 수 있는 해당 IP로 설정합니다.
- [Multiple BEs sharing the same external access IP](#multiple-bes-sharing-the-same-external-access-ip) 섹션을 참고해 모든 BE 노드 앞에 리버스 프록시를 추가합니다.

BE가 내부 네트워크에만 연결되어 있는지 확실하지 않다면 다음 단계로 확인합니다.

1. BE 노드의 머신에서 `ifconfig`를 실행해 모든 IP를 확인합니다. 그중 하나는 `<ip:arrow_flight_port>`의 IP와 일치하고 `show backends`에 표시된 IP와도 일치해야 합니다.
2. 나머지 IP 각각에 대해 `ping`을 실행합니다. 대상은 `ifconfig`에서 확인한 IP입니다.
3. 클라이언트가 접속할 수 있는 IP가 있다면 해당 IP를 `public_host`로 설정합니다. 클라이언트에서 접속할 수 있는 IP가 하나도 없다면 BE 노드는 내부 네트워크에만 연결되어 있습니다.

### 2. JDBC 또는 Java로 Arrow Flight SQL에 연결할 때 발생하는 `module java.base does not "opens java.nio"...` 오류 {#2-error-module-javabase-does-not-opens-javanio-when-connecting-to-arrow-flight-sql-with-jdbc-or-java}

**질문:** 전체 오류 메시지는 다음 중 하나입니다.

- `module java.base does not "opens java.nio" to unnamed module`
- `module java.base does not "opens java.nio" to org.apache.arrow.memory.core`
- `java.lang.NoClassDefFoundError: Could not initialize class org.apache.arrow.memory.util.MemoryUtil (Internal; Prepare)`

**답변:** 다음 단계에 따라 해결합니다.

1. `JAVA_OPTS_FOR_JDK_17` 설정을 `fe/conf/fe.conf`에서 확인합니다. `--add-opens=java.base/java.nio=ALL-UNNAMED`가 없으면 추가합니다.
2. [Java usage](#java-usage)의 주의 사항을 참고해 Java 명령에 `--add-opens=java.base/java.nio=ALL-UNNAMED`를 추가합니다.
3. IntelliJ IDEA에서 디버깅할 때는 `--add-opens=java.base/java.nio=ALL-UNNAMED`를 `Build and run` 항목에 추가합니다. 이 항목은 `Run/Debug Configurations`에 있습니다.

### 3. ARM 환경에서 발생하는 `arrow flight schema timeout` 오류 {#3-error-arrow-flight-schema-timeout-in-arm-environments}

**질문:** 전체 오류 메시지는 `get flight info statement failed, arrow flight schema timeout, TimeoutException: Waited 5000 milliseconds for io.grpc.stub.Client`입니다.

**답변:** Linux 커널 버전이 <= 4.19.90이면 4.19.279 이상으로 업그레이드하거나, 해당 하위 버전의 Linux 커널 환경에서 Doris BE를 다시 컴파일해야 합니다. 자세한 컴파일 방법은 `docs/dev/install/source-install/compilation-arm` 문서를 참고하세요.

**원인:** 이전 Linux 커널에는 Arrow와의 호환성 문제가 있습니다. Arrow Record Batch를 생성하는 중에 `cpp: arrow::RecordBatch::MakeEmpty()`가 멈춥니다. 이로 인해 BE의 Arrow Flight Server가 FE의 RPC 요청에 5000ms 이내에 응답하지 못하고, FE는 클라이언트에 RPC 시간 초과 오류를 반환합니다. Spark와 Flink도 Doris에서 읽을 때 반환 전에 쿼리 결과를 Arrow Record Batch로 변환하므로 같은 문제가 발생합니다.

KylinV10 SP2 및 SP3에서 사용할 수 있는 Linux 커널의 최신 버전은 `4.19.90-24.4.v2101.ky10.aarch64`이며, 그보다 높은 버전으로 업그레이드할 수 없습니다. 유일한 방법은 KylinV10에서 Doris BE를 다시 컴파일하는 것입니다. 새 `ldb_toolchain`으로 컴파일한 뒤에도 문제가 계속되면 이전 버전인 `ldb_toolchain v0.17`로 컴파일해 보세요. ARM 환경에서 인터넷에 연결할 수 없다면 Huawei Cloud는 ARM + KylinV10 환경을, Alibaba Cloud는 x86 + KylinV10 환경을 제공합니다.

<a id="5-how-to-change-the-per-batch-read-size-for-jdbcarrow-flight-sql"></a>

### 4. `jdbc:arrow-flight-sql`의 배치당 읽기 크기 변경 {#4-how-to-change-the-per-batch-read-size-for-jdbcarrow-flight-sql}

**질문:** 일부 시나리오에서는 성능을 높이기 위해 배치 크기를 변경해야 합니다.

**답변:** `setTargetBatchSize`를 수정합니다. 이 설정은 `makeJdbcConfig` 메서드에 있으며, 해당 메서드는 `org.apache.arrow.adbc.driver.jdbc.JdbcArrowReader`에 있습니다. 기본값은 `1024`입니다. 수정한 파일을 로컬 디렉터리에서 원본과 동일한 경로에 저장하면 원본 파일을 재정의하고 변경 사항을 적용할 수 있습니다.

<a id="6-adbc-v010-does-not-support-parallel-reads"></a>

### 5. ADBC v0.10의 병렬 읽기 미지원 {#5-adbc-v010-does-not-support-parallel-reads}

**질문:** ADBC v0.10에서 JDBC와 Java ADBC/JDBC Driver는 병렬 읽기를 지원하나요?

**답변:** `stmt.executePartitioned()` 메서드가 구현되어 있지 않아 지원하지 않습니다. 병렬 읽기를 구현하는 유일한 방법은 네이티브 FlightClient를 사용해 여러 엔드포인트에서 읽는 것입니다. 호출 흐름은 다음과 같습니다.

```text
sqlClient = new FlightSqlClient
execute   = sqlClient.execute(sql)
endpoints = execute.getEndpoints()
for (FlightEndpoint endpoint : endpoints) { ... }
```

또한 ADBC v0.10에서 기본 `AdbcStatement`는 실제로 `JdbcStatement`입니다. `executeQuery`를 실행한 후 행 기반 JDBC `ResultSet`이 다시 Arrow 컬럼 형식으로 변환됩니다. ADBC 1.0.0에서는 Java ADBC 기능이 더 충실해질 것으로 예상됩니다. 자세한 내용은 [GitHub Issue](https://github.com/apache/arrow-adbc/issues/1490)를 참고하세요.

<a id="7-specifying-database-name-in-the-url"></a>

### 6. URL에서 데이터베이스 이름 지정 {#6-specifying-database-name-in-the-url}

**질문:** URL에서 데이터베이스 이름을 지정할 수 있나요?

**답변:** Arrow v15.0 기준으로 Arrow JDBC Connector는 URL에서 데이터베이스 이름을 지정하는 기능을 지원하지 않습니다. 예를 들어 `test` 데이터베이스를 `jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}/test?useServerPrepStmts=false`에 지정해도 적용되지 않습니다. SQL `use database`를 직접 실행해야 합니다. Arrow v18.0에서는 URL에서 데이터베이스 이름을 지정할 수 있지만, 실제 사용 시 여전히 버그가 발생합니다.

<a id="8-python-adbc-prints-a-cannot-disable-autocommit-warning"></a>

### 7. Python ADBC에서 출력되는 `Cannot disable autocommit` 경고 {#7-python-adbc-prints-a-cannot-disable-autocommit-warning}

**질문:** 전체 경고 메시지는 `Warning: Cannot disable autocommit; conn will not be DB-API 2.0 compliant`입니다.

**답변:** Python을 사용 중이라면 이 경고를 무시해도 됩니다. Python ADBC 클라이언트의 문제이며 쿼리에는 영향을 주지 않습니다.

<a id="9-python-error-grpc-received-message-larger-than-max"></a>

### 8. Python에서 발생하는 `grpc: received message larger than max` 오류 {#8-python-error-grpc-received-message-larger-than-max}

**질문:** 전체 오류 메시지는 `grpc: received message larger than max (20748753 vs. 16777216)`입니다.

**답변:** [Python: grpc: received message larger than max #2078](https://github.com/apache/arrow-adbc/issues/2078)을 참고해 데이터베이스 옵션에 `adbc_driver_flightsql.DatabaseOptions.WITH_MAX_MSG_SIZE.value`를 추가합니다.

<a id="10-error-invalid-bearer-token"></a>

### 9. `invalid bearer token` 오류 {#9-error-invalid-bearer-token}

**질문:** 클라이언트에서 `invalid bearer token` 오류가 발생합니다.

**답변:** 다음 조치를 취할 수 있습니다.

1. 현재 사용자의 최대 연결 수를 변경합니다.

    ```sql
    SET PROPERTY FOR 'root' 'max_user_connections' = '10000';
    ```

2. `fe.conf`에 다음 두 가지 항목을 추가하고 FE를 재시작합니다.

    ```conf
    qe_max_connection=30000
    arrow_flight_token_cache_size=8000
    ```

**원인: 장기 연결 유지 방식**

ADBC 클라이언트와 Arrow Flight Server 사이의 연결은 기본적으로 장기 연결입니다. 인증 토큰, 연결, 세션은 서버에 캐시해야 합니다. 연결이 생성되면 쿼리 하나가 끝나도 즉시 닫히지 않습니다. 연결을 정리하려면 클라이언트가 `close()` 요청을 보내야 합니다. 실제로는 클라이언트가 `close()`를 보내지 않는 경우가 많아 인증 토큰, 연결, 세션이 서버에 오래 남아 있습니다. 기본적으로 3일이 지나면 만료되며, 연결 수가 `arrow_flight_token_cache_size` 한도를 넘으면 LRU 방식으로 제거됩니다.

**원인: 기본 연결 한도가 너무 낮음**

Doris v2.1.8 기준으로 Arrow Flight 연결과 MySQL/JDBC 연결은 다음 연결 한도를 공유합니다.

- FE의 전체 사용자 연결 수는 `qe_max_connection`으로 제한되며, 기본값은 `1024`입니다.
- 사용자별 연결 수는 `max_user_connections`로 제한됩니다. 이 설정은 `UserProperty`에 있으며, 기본값은 `100`입니다.

기존에 JDBC를 사용하던 곳에서 Arrow Flight SQL로 전환하는 경우가 많습니다. JDBC 연결은 쿼리가 끝나면 즉시 해제됩니다. Arrow Flight SQL을 사용할 때는 Doris의 기본 연결 한도가 너무 낮아서 연결 수가 `arrow_flight_token_cache_size`를 초과하고, 아직 사용 중인 연결이 제거되는 경우가 많습니다.

<a id="11-reading-datetime-type-via-jdbc-or-java-returns-a-timestamp"></a>

### 10. JDBC 또는 Java로 Datetime 타입을 읽으면 타임스탬프가 반환됨 {#10-reading-datetime-type-via-jdbc-or-java-returns-a-timestamp}

**질문:** JDBC 또는 Java로 Arrow Flight SQL에 연결해 Datetime 타입을 읽으면 타임스탬프(예: `1740993808`)가 반환됩니다. 형식이 적용된 시각(예: `2025-03-03 17:23:28Z`)으로 표시하려면 어떻게 해야 하나요?

**답변:** JDBC 또는 Java로 Arrow Flight SQL에 연결해 Datetime 타입을 읽을 때는 타임스탬프를 직접 변환해야 합니다. [Add java parsing datetime type in arrow flight sql sample #48578](https://github.com/apache/doris/pull/48578)을 참고하세요. Python에서 Arrow Flight SQL을 사용하면 Datetime 타입에 대해 `2025-03-03 17:23:28Z`를 반환하며, JDBC 또는 Java에서는 `1740993808`을 반환합니다.

<a id="12-jdbc-or-java-jdbc-client-error-when-reading-array-nested-types"></a>

### 11. JDBC 또는 Java JDBC 클라이언트로 중첩 Array 타입을 읽을 때 발생하는 오류 {#11-jdbc-or-java-jdbc-client-error-when-reading-array-nested-types}

**질문:** 전체 오류 메시지는 `Configuration does not provide a mapping for array column 2`입니다.

**답변:** [`sample/arrow-flight-sql`](https://github.com/apache/doris/blob/master/samples/arrow-flight-sql/java/src/main/java/doris/arrowflight/demo/FlightAdbcDriver.java)을 참고해 Java ADBC 클라이언트로 전환하는 것을 권장합니다.

Python ADBC 클라이언트, Java ADBC 클라이언트, Java JDBC DriverManager는 모두 중첩 Array 타입을 문제없이 읽습니다. 이 문제는 JDBC 또는 Java JDBC 클라이언트로 Arrow Flight SQL에 연결할 때만 발생합니다. Arrow Flight JDBC는 Arrow의 공식 개발물이 아니며, 서드파티 데이터베이스 업체인 Dremio에서 개발해 호환성이 떨어집니다. 이전에도 다른 호환성 문제가 확인되었으므로 Java ADBC 클라이언트 사용을 우선 권장합니다.
