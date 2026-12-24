---
{
    "title": "Insert Into Select",
    "language": "ko",
    "description": "INSERT INTO SELECT는 Doris의 동기식 데이터 적재 방식입니다. 테이블 간 ETL, Multi-Catalog를 통한 외부 테이블 데이터 적재, TVF를 통한 파일 데이터 적재를 지원하며 적재의 원자성을 보장합니다.",
    "keywords": [
        "INSERT INTO SELECT",
        "Doris 데이터 적재",
        "동기식 데이터 적재",
        "Multi-Catalog 데이터 적재",
        "TVF 데이터 적재",
        "ETL 변환",
        "트랜잭션 원자성",
        "insert_timeout",
        "enable_insert_strict"
    ]
}
---

<!-- Knowledge type: Operation steps + Configuration parameters -->
<!-- Applicable scenarios: Data import / ETL transformation / External data source integration -->

INSERT INTO를 사용하면 Doris 쿼리 결과를 다른 테이블에 적재할 수 있습니다. **동기식 데이터 적재** 방식이므로 실행이 끝나는 즉시 결과를 반환하며, 반환값으로 성공 여부를 확인할 수 있습니다. INSERT INTO는 적재 작업의 **원자성**을 보장합니다. 작업 전체가 성공하거나 전체가 실패합니다.

## 사용 사례 {#use-cases}

INSERT INTO SELECT는 주로 다음 세 가지 상황에서 사용합니다.

| 사용 사례 | 설명 |
| --- | --- |
| 테이블 간 ETL 변환 | Doris 테이블의 데이터에 ETL 변환을 적용하고 그 결과를 다른 Doris 테이블에 기록합니다. |
| 외부 테이블에서 데이터 적재 | MySQL이나 Hive 같은 외부 시스템의 테이블을 Multi-Catalog로 매핑한 뒤 INSERT INTO SELECT를 사용해 외부 데이터를 Doris 테이블에 적재합니다. |
| 파일에서 직접 데이터 적재 | 테이블 반환 함수(TVF)를 사용해 객체 스토리지나 HDFS에 있는 파일을 테이블처럼 쿼리한 뒤 결과를 Doris 테이블에 기록합니다. 이때 열 타입은 자동으로 추론됩니다. |

## 동작 원리 {#basic-principles}

INSERT INTO는 MySQL 프로토콜을 통해 FE 노드에 적재 작업을 제출합니다. 실행 흐름은 다음과 같습니다.

1. FE가 SQL을 받아 실행 계획을 생성합니다. 실행 계획의 앞부분은 쿼리 관련 연산자로 구성되며, 마지막 연산자인 `OlapTableSink`가 쿼리 결과를 대상 테이블에 기록합니다.
2. 실행 계획을 BE 노드로 보내 실행합니다.
3. Doris는 BE 노드 하나를 Coordinator 노드로 선택합니다. 이 노드는 데이터를 받아 다른 BE 노드에 분배합니다.

## 빠른 시작 {#quick-start}

INSERT INTO는 MySQL 프로토콜을 통해 제출하고 전송합니다. 다음 예제에서는 MySQL 명령줄을 사용해 전체 과정을 보여 줍니다.

자세한 구문은 [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT)를 참조하세요.

### 사전 요구 사항 {#prerequisites}

실행하려면 대상 테이블에 대한 `INSERT` 권한이 있어야 합니다. 권한이 없는 경우 [GRANT](../../../sql-manual/sql-statements/account-management/GRANT-TO) 명령으로 부여할 수 있습니다.

### 데이터 적재 작업 생성 {#create-an-import-job}

**1단계. 원본 테이블 생성**

```sql
CREATE TABLE testdb.test_table(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

**2단계. 원본 테이블에 데이터 적재(INSERT INTO VALUES 사용 예)**

```sql
INSERT INTO testdb.test_table (user_id, name, age)
VALUES (1, "Emily", 25),
       (2, "Benjamin", 35),
       (3, "Olivia", 28),
       (4, "Alexander", 60),
       (5, "Ava", 17);
```

**3단계. 원본 테이블과 스키마가 같은 대상 테이블 생성**

```sql
CREATE TABLE testdb.test_table2 LIKE testdb.test_table;
```

**4단계. INSERT INTO SELECT로 대상 테이블에 데이터 적재**

```sql
INSERT INTO testdb.test_table2
SELECT * FROM testdb.test_table WHERE age < 30;
Query OK, 3 rows affected (0.544 sec)
{'label':'label_9c2bae970023407d_b2c5b78b368e78a7', 'status':'VISIBLE', 'txnId':'9084'}
```

**5단계. 데이터 적재 결과 확인**

```sql
MySQL> SELECT * FROM testdb.test_table2 ORDER BY age;
+---------+--------+------+
| user_id | name   | age  |
+---------+--------+------+
|       5 | Ava    |   17 |
|       1 | Emily  |   25 |
|       3 | Olivia |   28 |
+---------+--------+------+
3 rows in set (0.02 sec)
```

**고급 사용법**

- [JOB](../../../admin-manual/workload-management/job-scheduler)을 사용하면 INSERT를 비동기식으로 실행할 수 있습니다.
- 데이터 원본으로 [TVF](../../../lakehouse/file-analysis.md) 또는 [Catalog](../../../lakehouse/catalog-overview)의 테이블을 사용할 수 있습니다.

### 데이터 적재 작업 조회 {#view-import-jobs}

`SHOW LOAD` 명령으로 완료된 INSERT INTO 작업을 조회할 수 있습니다.

```sql
MySQL> SHOW LOAD FROM testdb;
+--------+-----------------------------------------+----------+--------------------+--------+---------+----------------------------------------------------------------------+----------+---------------------+---------------------+---------------------+---------------------+---------------------+------+-----------------------------------------------------------------------------------------------------------------------+---------------+--------------+------+---------+
| JobId  | Label                                   | State    | Progress           | Type   | EtlInfo | TaskInfo                                                             | ErrorMsg | CreateTime          | EtlStartTime        | EtlFinishTime       | LoadStartTime       | LoadFinishTime      | URL  | JobDetails                                                                                                            | TransactionId | ErrorTablets | User | Comment |
+--------+-----------------------------------------+----------+--------------------+--------+---------+----------------------------------------------------------------------+----------+---------------------+---------------------+---------------------+---------------------+---------------------+------+-----------------------------------------------------------------------------------------------------------------------+---------------+--------------+------+---------+
| 376416 | label_3e52da787aab4222_9126d2fce8f6d1e5 | FINISHED | Unknown id: 376416 | INSERT | NULL    | cluster:N/A; timeout(s):26200; max_filter_ratio:0.0; priority:NORMAL | NULL     | 2024-02-27 01:22:17 | 2024-02-27 01:22:17 | 2024-02-27 01:22:17 | 2024-02-27 01:22:17 | 2024-02-27 01:22:18 |      | {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0} | 9081          | {}           | root |         |
| 376664 | label_9c2bae970023407d_b2c5b78b368e78a7 | FINISHED | Unknown id: 376664 | INSERT | NULL    | cluster:N/A; timeout(s):26200; max_filter_ratio:0.0; priority:NORMAL | NULL     | 2024-02-27 01:39:37 | 2024-02-27 01:39:37 | 2024-02-27 01:39:37 | 2024-02-27 01:39:37 | 2024-02-27 01:39:38 |      | {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0} | 9084          | {}           | root |         |
+--------+-----------------------------------------+----------+--------------------+--------+---------+----------------------------------------------------------------------+----------+---------------------+---------------------+---------------------+---------------------+---------------------+------+-----------------------------------------------------------------------------------------------------------------------+---------------+--------------+------+---------+
```

### 데이터 적재 작업 취소 {#cancel-an-import-job}

실행 중인 INSERT INTO 작업은 `Ctrl-C`로 취소할 수 있습니다.

## 참조 {#reference}

### 데이터 적재 명령 {#import-command}

INSERT INTO SELECT는 쿼리 결과를 대상 테이블에 저장합니다. 기본 구문은 다음과 같습니다.

```sql
INSERT INTO target_table SELECT ... FROM source_table;
```

SELECT 문은 일반 쿼리와 같으며 `WHERE`, `JOIN` 등의 연산을 포함할 수 있습니다.

### 데이터 적재 구성 매개변수 {#import-configuration-parameters}

<!-- Knowledge type: Configuration parameters -->

**FE 구성 매개변수**

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| insert_load_default_timeout_second | 14400 (4시간) | 데이터 적재 작업의 제한 시간입니다. 단위는 초입니다. 제한 시간 내에 작업이 완료되지 않으면 시스템이 작업을 취소하고 상태가 `CANCELLED`로 바뀝니다. |

**세션 변수**

| 매개변수 | 기본값 | 설명 |
| --- | --- | --- |
| insert_timeout | 14400 (4시간) | SQL 문인 INSERT INTO의 실행 제한 시간입니다. 단위는 초입니다. |
| enable_insert_strict | true | true로 설정하면 조건에 맞지 않는 데이터가 발견되는 경우 적재에 실패합니다. false로 설정하면 조건에 맞지 않는 행을 무시하며, 적어도 한 행이 정상적으로 적재되면 작업이 성공한 것으로 간주합니다. 버전 2.1.4 이하에서는 INSERT INTO의 오류 비율을 제어할 수 없으며, 이 매개변수로 엄격하게 검사하거나 오류 데이터를 모두 무시하도록 설정하는 것만 가능합니다. 대표적인 원인으로는 원본 열 길이의 대상 열 길이 초과, 열 타입 불일치, 파티션 불일치, 열 순서 불일치가 있습니다. |
| insert_max_filter_ratio | 1.0 | 버전 2.1.5부터 지원합니다. `enable_insert_strict = false`인 경우에만 적용됩니다. `INSERT INTO ... VALUES`와 `INSERT INTO ... SELECT`에서 필터링할 수 있는 최대 행 비율을 설정합니다. Doris 테이블, 외부 테이블, S3 및 HDFS와 같은 파일 TVF를 대상으로 하는 쿼리에도 적용됩니다. 범위는 0부터 1까지이며 기본값은 1.0입니다. `filtered_rows / (loaded_rows + filtered_rows)`가 이 값을 초과하면 INSERT가 실패합니다. 값이 1.0이면 모든 행이 필터링되어도 허용되며, 그 밖의 실행 오류는 그대로 보고됩니다. |

### 데이터 적재 반환값 {#import-return-values}

INSERT INTO는 SQL 문이며, 쿼리 결과에 따라 반환값은 다음 세 가지 경우 중 하나에 해당합니다.

#### 결과 집합이 비어 있는 경우 {#empty-result-set}

SELECT 절의 결과 집합이 비어 있으면 다음과 같이 반환됩니다.

```sql
mysql> INSERT INTO tbl1 SELECT * FROM empty_tbl;
Query OK, 0 rows affected (0.02 sec)
```

- `Query OK`는 실행이 성공했음을 나타냅니다.
- `0 rows affected`는 적재된 데이터가 없음을 나타냅니다.

#### 결과 집합이 비어 있지 않고 INSERT가 성공한 경우 {#non-empty-result-set-with-successful-insert}

```sql
mysql> INSERT INTO tbl1 SELECT * FROM tbl2;
Query OK, 4 rows affected (0.38 sec)
{'label':'INSERT_8510c568-9eda-4173-9e36-6adc7d35291c', 'status':'visible', 'txnId':'4005'}

mysql> INSERT INTO tbl1 WITH LABEL my_label1 SELECT * FROM tbl2;
Query OK, 4 rows affected (0.38 sec)
{'label':'my_label1', 'status':'visible', 'txnId':'4005'}

mysql> INSERT INTO tbl1 SELECT * FROM tbl2;
Query OK, 2 rows affected, 2 warnings (0.31 sec)
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'visible', 'txnId':'4005'}

mysql> INSERT INTO tbl1 SELECT * FROM tbl2;
Query OK, 2 rows affected, 2 warnings (0.31 sec)
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
```

각 필드의 의미는 다음과 같습니다.

- `Query OK`는 실행이 성공했음을 나타냅니다.
- `4 rows affected`는 총 4개의 행이 적재되었음을 나타냅니다.
- `2 warnings`는 필터링으로 제외된 행 수를 나타냅니다.

다음과 같은 JSON 문자열도 반환됩니다.

```Plain
{'label':'my_label1', 'status':'visible', 'txnId':'4005'}
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
{'label':'my_label1', 'status':'visible', 'txnId':'4005', 'err':'some other error'}
```

반환값에 포함된 필드는 다음과 같습니다.

| 매개변수 | 설명 |
| -------- | ---- |
| TxnId    | 데이터 적재 트랜잭션의 ID입니다. |
| Label    | 데이터 적재 작업의 레이블입니다. `INSERT INTO tbl WITH LABEL label ...`로 지정할 수 있습니다. |
| Status   | 적재된 데이터를 조회할 수 있는 상태인지 나타냅니다.<p>- `visible`은 적재가 성공했으며 데이터를 조회할 수 있음을 나타냅니다.</p><p>- `committed`는 적재가 완료되었으며 데이터를 조회할 수 있게 되기까지 시간이 걸릴 수 있음을 나타냅니다. 재시도할 필요는 없습니다.</p><p>- `Label Already Exists`는 레이블이 중복되었음을 나타냅니다. 다른 레이블을 사용해야 합니다.</p><p>- `Fail`은 적재가 실패했음을 나타냅니다.</p> |
| Err      | 데이터 적재 오류 메시지입니다. |

필터링으로 제외된 행을 확인하려면 [SHOW LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-LOAD) 문을 사용합니다.

```sql
SHOW LOAD WHERE label="xxx";
```

반환값의 `URL` 필드를 사용해 오류 데이터를 조회할 수 있습니다. 아래의 [View Error Rows](#view-error-rows)를 참조하세요.

`committed`는 일시적인 상태이며, 시간이 지나면 데이터를 조회할 수 있음이 보장됩니다. 데이터의 가시성 상태는 [SHOW TRANSACTION](../../../sql-manual/sql-statements/transaction/SHOW-TRANSACTION) 문으로 확인할 수 있습니다.

```sql
SHOW TRANSACTION WHERE id=4005;
```

반환값의 `TransactionStatus` 열 값이 `visible`이면 데이터를 조회할 수 있습니다.

```sql
{'label':'my_label1', 'status':'visible', 'txnId':'4005'}
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
{'label':'my_label1', 'status':'visible', 'txnId':'4005', 'err':'some other error'}
```

#### 결과 집합이 비어 있지 않고 INSERT가 실패한 경우 {#non-empty-result-set-with-failed-insert}

실패하면 적재에 성공한 데이터가 없습니다. 다음과 같이 반환됩니다.

```sql
mysql> INSERT INTO tbl1 SELECT * FROM tbl2 WHERE k1 = "a";
ERROR 1064 (HY000): all partitions have no load data. url: http://10.74.167.16:8042/api/_load_error_log?file=_shard_2/error_loginsert_stmt_ba8bb9e158e4879-ae8de8507c0bf8a2_ba8bb9e158e4879_ae8de8507c0bf8a2
```

- `ERROR 1064 (HY000): all partitions have no load data`는 실패 원인을 나타냅니다.
- 반환된 URL을 사용해 오류 데이터를 조회할 수 있습니다. 아래의 [View Error Rows](#view-error-rows)를 참조하세요.

## 모범 사례 {#best-practices}

### 대량 데이터 적재 {#importing-large-volumes-of-data}

INSERT INTO는 데이터량에 제한이 없어 대량의 데이터를 적재할 수 있습니다. 데이터량이 많을 때는 다음 조건을 충족하도록 제한 시간을 조정해야 합니다.

> 적재 제한 시간 >= 데이터량 / 예상 적재 속도

다음 두 매개변수를 조정할 수 있습니다.

1. FE 구성 매개변수 `insert_load_default_timeout_second`.
2. 세션 변수 `insert_timeout`.

### 오류 행 조회 {#view-error-rows}

<!-- Knowledge type: Troubleshooting -->

INSERT INTO의 반환값에 `url` 필드가 있으면 다음 명령으로 오류 행을 조회할 수 있습니다.

```sql
SHOW LOAD WARNINGS ON "url";
```

예시는 다음과 같습니다.

```sql
SHOW LOAD WARNINGS ON "http://ip:port/api/_load_error_log?file=_shard_13/error_loginsert_stmt_d2cac0a0a16d482d-9041c949a4b71605_d2cac0a0a16d482d_9041c949a4b71605";
```

**일반적인 오류 원인**

- 원본 열의 길이가 대상 열의 길이를 초과합니다.
- 열 타입이 일치하지 않습니다.
- 파티션이 일치하지 않습니다.
- 열 순서가 일치하지 않습니다.

세션 변수 `enable_insert_strict`를 사용하여 INSERT INTO가 오류 행을 무시할지 설정할 수 있습니다.

## Multi-Catalog를 통한 외부 테이블 데이터 적재 {#importing-external-table-data-via-multi-catalog}

<!-- Applicable scenarios: External data source integration -->

Doris는 Multi-Catalog 기능을 통해 Apache Hive, Apache Iceberg, Apache Hudi, Apache Paimon (Incubating), Elasticsearch, MySQL, Oracle, SQL Server와 같은 주요 데이터 레이크 및 데이터베이스에 연결할 수 있습니다. 외부 테이블을 생성한 뒤 `INSERT INTO SELECT`로 외부 테이블의 데이터를 적재하거나 `SELECT`로 직접 조회할 수 있습니다.

Multi-Catalog에 대한 자세한 내용은 레이크하우스 문서를 참조하세요. 다음 예제에서는 Hive 외부 테이블을 사용해 데이터 적재 과정을 보여 줍니다.

### 1단계. Hive Catalog 생성 {#step-1-create-a-hive-catalog}

```sql
CREATE CATALOG hive PROPERTIES (
    'type'='hms',
    'hive.metastore.uris' = 'thrift://172.0.0.1:9083',
    'hadoop.username' = 'hive',
    'dfs.nameservices'='your-nameservice',
    'dfs.ha.namenodes.your-nameservice'='nn1,nn2',
    'dfs.namenode.rpc-address.your-nameservice.nn1'='172.21.0.2:8088',
    'dfs.namenode.rpc-address.your-nameservice.nn2'='172.21.0.3:8088',
    'dfs.client.failover.proxy.provider.your-nameservice'='org.apache.hadoop.hdfs.server.namenode.ha.ConfiguredFailoverProxyProvider'
);
```

### 2단계. Doris 대상 테이블 생성 {#step-2-create-the-doris-target-table}

```sql
CREATE TABLE `target_tbl` (
  `k1` decimal(9, 3) NOT NULL COMMENT "",
  `k2` char(10) NOT NULL COMMENT "",
  `k3` datetime NOT NULL COMMENT "",
  `k5` varchar(20) NOT NULL COMMENT "",
  `k6` double NOT NULL COMMENT ""
)
COMMENT "Doris Table"
DISTRIBUTED BY HASH(k1) BUCKETS 2
PROPERTIES (
    "replication_num" = "1"
);
```

테이블 생성 방법에 대한 자세한 내용은 [CREATE-TABLE](../../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE) 구문 참조를 확인하세요.

### 3단계. 데이터 적재 실행 {#step-3-execute-the-import}

`hive.db1.source_tbl` 테이블의 데이터를 `target_tbl` 테이블에 적재합니다.

```sql
INSERT INTO target_tbl SELECT k1,k2,k3 FROM  hive.db1.source_tbl limit 100;
```

INSERT는 동기식 명령입니다. 성공 결과가 반환되면 데이터 적재가 완료된 것입니다.

### 참고 사항 {#notes}

- 외부 데이터 원본과 Doris 클러스터가 네트워크로 통신할 수 있어야 합니다. 특히 BE 노드와 외부 데이터 원본 간 연결이 필요합니다.

## TVF를 통한 파일 데이터 적재 {#importing-file-data-via-tvf}

<!-- Applicable scenarios: Direct import of files from object storage / HDFS -->

Doris는 테이블 반환 함수(TVF)를 통해 객체 스토리지나 HDFS의 파일을 테이블처럼 직접 쿼리하고 분석할 수 있습니다. 열 타입 자동 추론과 여러 파일의 데이터 적재도 지원합니다. 자세한 내용은 [Lakehouse / TVF documentation](../../../lakehouse/file-analysis)을 참조하세요.

TVF는 파일 경로에서 와일드카드(`*`, `?`, `[...]`)와 범위 패턴(`{1..10}`)을 지원합니다. 전체 구문은 [File path pattern](../../../sql-manual/basic-element/file-path-pattern)을 참조하세요.

Amazon S3에서는 액세스 키 또는 [an IAM role](#s3-iam-role)을 사용해 파일 스키마를 확인하고 데이터를 적재할 수 있습니다.

### 파일 열 타입 자동 추론 {#automatic-file-column-type-inference}

S3 TVF를 예로 들어, 먼저 `DESC FUNCTION`으로 파일 스키마를 확인합니다.

```Plain
DESC FUNCTION s3 (
    "URI" = "http://127.0.0.1:9312/test2/test.snappy.parquet",
    "s3.access_key"= "ak",
    "s3.secret_key" = "sk",
    "format" = "parquet",
    "use_path_style"="true"
);
+---------------+--------------+------+-------+---------+-------+
| Field         | Type         | Null | Key   | Default | Extra |
+---------------+--------------+------+-------+---------+-------+
| p_partkey     | INT          | Yes  | false | NULL    | NONE  |
| p_name        | TEXT         | Yes  | false | NULL    | NONE  |
| p_mfgr        | TEXT         | Yes  | false | NULL    | NONE  |
| p_brand       | TEXT         | Yes  | false | NULL    | NONE  |
| p_type        | TEXT         | Yes  | false | NULL    | NONE  |
| p_size        | INT          | Yes  | false | NULL    | NONE  |
| p_container   | TEXT         | Yes  | false | NULL    | NONE  |
| p_retailprice | DECIMAL(9,0) | Yes  | false | NULL    | NONE  |
| p_comment     | TEXT         | Yes  | false | NULL    | NONE  |
+---------------+--------------+------+-------+---------+-------+
```

참고 사항은 다음과 같습니다.

- 예제에서는 파일 경로, 연결 정보, 인증 정보를 지정합니다.
- `DESC FUNCTION`으로 파일 스키마를 확인할 수 있습니다.
- Parquet 파일의 경우 Doris는 파일 메타데이터에서 열 타입을 자동으로 추론합니다.
- Doris는 현재 Parquet, ORC, CSV, JSON 형식의 분석과 열 타입 추론을 지원합니다.

### INSERT INTO SELECT를 사용한 데이터 적재 {#importing-with-insert-into-select}

다음 예제에서는 다른 Parquet 파일인 `people.parquet`를 사용합니다. 이 파일에는 `id`, `name`, `age`라는 세 열이 있습니다. 대상 테이블을 생성하고 Doris 사용자에게 해당 테이블에 대한 `LOAD_PRIV` 권한이 있는지 확인하세요. 다음 인증 방식 중 하나를 선택해 파일 데이터를 적재합니다. 버킷, 객체 키, 리전, 엔드포인트, 인증 속성을 환경에 맞는 값으로 바꾸세요.

```sql
CREATE TABLE IF NOT EXISTS test_table (
    id INT,
    name VARCHAR(50),
    age INT
)
DISTRIBUTED BY HASH(id) BUCKETS 4
PROPERTIES("replication_num" = "1");
```

#### 액세스 키를 사용한 데이터 적재 {#import-with-access-keys}

```sql
INSERT INTO test_table (id, name, age)
SELECT CAST(id AS INT), name, CAST(age AS INT)
FROM S3(
    "uri" = "s3://<bucket>/people.parquet",
    "s3.region" = "us-west-2",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.access_key" = "<access-key>",
    "s3.secret_key" = "<secret-key>",
    "format" = "parquet"
);
```

#### IAM 역할을 사용한 Amazon S3 데이터 적재 {#s3-iam-role}

Doris는 임시 AWS STS 자격 증명으로 S3 파일을 읽을 수 있습니다. 예를 들어 Doris가 EC2에서 실행 중이면 FE 및 BE 노드에 연결된 인스턴스 역할이 원본 역할입니다. 데이터를 적재하기 전에 [configure AWS authentication and authorization](../../../admin-manual/auth/integrations/aws-authentication-and-authorization.md#assumed-role-authentication-and-authorization)에 따라 AWS 인증 및 권한 부여를 구성하세요.

1. 각 원본 역할이 대상 IAM 역할에 대해 `sts:AssumeRole`을 호출할 수 있도록 허용합니다. 대상 역할의 신뢰 정책에 각 원본 역할을 추가하세요.
2. 대상 역할에 원본 버킷의 목록을 조회하고 원본 객체를 읽을 수 있는 권한을 부여합니다.

`s3.role_arn`을 대상 역할의 ARN으로 설정하고 `s3.access_key`와 `s3.secret_key`는 생략합니다. 신뢰 정책에서 `sts:ExternalId`를 요구하는 경우, 일치하는 값을 사용해 `"s3.external_id" = "<external-id>"`를 `S3()`에 추가합니다.

액세스 권한을 확인하고 데이터를 미리 보려면 SQL 문의 `SELECT` 부분을 `LIMIT 10`과 함께 실행합니다. 전체 문을 실행하면 쿼리 결과가 `test_table`에 기록됩니다.

```sql
INSERT INTO test_table (id, name, age)
SELECT CAST(id AS INT), name, CAST(age AS INT)
FROM S3(
    "uri" = "s3://<bucket>/people.parquet",
    "format" = "parquet",
    "s3.region" = "us-west-2",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.role_arn" = "arn:aws:iam::<account-id>:role/<role-name>"
);
```

### 참고 사항 {#notes-1}

- `S3 / hdfs` TVF에 지정한 URI와 일치하는 파일이 없거나 일치하는 파일이 모두 비어 있으면 TVF는 빈 결과 집합을 반환합니다. 이 경우 `DESC FUNCTION`으로 스키마를 조회하면 `__dummy_col`이라는 더미 열 하나가 반환되며, 이 열은 무시해도 됩니다.
- TVF 형식을 CSV로 지정했을 때 `The first line is empty, can not parse column numbers` 오류가 발생하면 파일의 첫 줄에서 스키마를 파싱할 수 없다는 뜻입니다.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. INSERT INTO는 동기식인가요, 비동기식인가요?**

INSERT INTO는 기본적으로 **동기식**이며 실행이 끝나는 즉시 결과를 반환합니다. 비동기식으로 실행하려면 [JOB](../../../admin-manual/workload-management/job-scheduler)과 함께 사용하면 됩니다.

**Q2. INSERT INTO가 실패하면 일부 데이터가 기록되나요?**

아니요. INSERT INTO는 **원자성**을 보장하므로 작업 전체가 성공하거나 전체가 실패합니다.

**Q3. 데이터 적재 작업의 시간 초과는 어떻게 처리하나요?**

`Import timeout >= Data volume / Estimated import speed` 조건을 충족하도록 다음 두 매개변수를 조정하세요.

- FE 구성 매개변수 `insert_load_default_timeout_second`
- 세션 변수 `insert_timeout`

**Q4. 오류 데이터의 허용 범위는 어떻게 설정하나요?**

- `enable_insert_strict = true`로 설정하면 조건에 맞지 않는 데이터가 발견되는 즉시 실패합니다.
- `enable_insert_strict = false`로 설정하면 조건에 맞지 않는 행을 무시합니다(버전 2.1.4 이하).
- 버전 2.1.5부터는 `insert_max_filter_ratio`를 사용해 오류 허용 범위를 비율로 제어할 수 있습니다. 이 매개변수는 `enable_insert_strict = false`인 경우에만 적용됩니다. `INSERT INTO ... VALUES`와 `INSERT INTO ... SELECT` 모두에 적용되며 Doris 테이블, 외부 테이블, 파일 TVF를 포함합니다.

**Q5. 상태가 `committed`로 반환되고 `visible`은 아직 아니면 어떻게 해야 하나요?**

`committed`는 적재가 완료되었음을 뜻합니다. 시간이 지나면 데이터를 조회할 수 있음이 보장되므로 재시도할 필요가 없습니다. [SHOW TRANSACTION](../../../sql-manual/sql-statements/transaction/SHOW-TRANSACTION)으로 `TransactionStatus`가 `visible`로 바뀌었는지 확인할 수 있습니다.

## 추가 도움말 {#more-help}

INSERT INTO의 자세한 구문은 [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT) 명령 참조를 확인하세요. MySQL 클라이언트 명령줄에 `HELP INSERT`를 입력해 추가 도움말을 볼 수도 있습니다.
