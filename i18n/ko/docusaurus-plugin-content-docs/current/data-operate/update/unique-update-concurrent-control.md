---
{
    "title": "Unique Key 모델의 동시 업데이트 제어",
    "language": "ko",
    "description": "Apache Doris가 MVCC와 Sequence 열을 사용해 Unique Key 테이블의 쓰기 순서를 정하는 방식과 UPDATE 문을 동시에 실행할 때 업데이트 손실을 방지하는 방법을 설명합니다."
}
---

<!-- Knowledge type: Feature description + Procedure -->
<!-- Applicable scenarios: High-concurrency data ingestion / Out-of-order updates on the Unique Key model / UPDATE transaction control -->

Doris는 Unique Key 모델에서 포괄적인 동시 업데이트 제어 기능을 제공합니다. 주로 다음 세 가지 상황에 대응합니다.

| 사용자 시나리오 | 문제 | Doris의 해결 방법 |
| --- | --- | --- |
| 같은 기본 키를 가진 데이터를 여러 번 적재 | 동시 적재 시 최종적으로 반영될 레코드를 결정해야 함 | MVCC(다중 버전 동시성 제어)로 버전 번호에 따라 덮어쓰기 순서를 결정함 |
| 멀티스레드 동기화 중 데이터가 순서와 다르게 도착 | 이전 데이터가 늦게 도착해 최신 데이터를 잘못 덮어씀 | Sequence 열을 사용해 사용자가 교체 순서를 지정하며, Sequence 값이 더 큰 행이 반영됨 |
| 같은 테이블에서 UPDATE 문을 동시에 실행 | 두 문이 서로의 변경 사항을 덮어쓸 수 있음 | 같은 키를 업데이트할 수 있는 문을 하나씩 실행함 |

다음 절에서는 각 기능의 동작 원리와 사용 방법을 설명합니다.

## MVCC 다중 버전 동시성 제어 {#mvcc-multi-version-concurrency-control}

<!-- Knowledge type: Concept description -->

Doris는 다중 버전 동시성 제어(MVCC)로 동시 업데이트를 관리합니다.

- 각 데이터 쓰기 작업에는 쓰기 트랜잭션이 할당됩니다. 트랜잭션은 쓰기 작업 전체가 성공하거나 전체가 실패하도록 원자성을 보장합니다.
- 쓰기 트랜잭션이 커밋되면 시스템이 해당 트랜잭션에 버전 번호를 할당합니다.
- Unique Key 테이블에 데이터를 여러 번 적재할 때 중복된 기본 키가 있으면 Doris는 버전 번호에 따라 덮어쓰기 순서를 결정합니다. **버전 번호가 높은 데이터가 버전 번호가 낮은 데이터를 덮어씁니다**.

## UPDATE 동시성 제어 {#update-concurrency-control}

같은 테이블에서 여러 `UPDATE` 문을 동시에 실행할 수 있습니다. 각 문은 업데이트할 행을 읽고 새 값을 씁니다.

두 문이 `v`의 같은 값을 읽고 모두 `SET v = v + 1`을 적용하면 결과값이 하나만큼 증가하는 데 그칠 수 있습니다. 같은 기본 키를 업데이트할 수 있는 문이라면 첫 번째 업데이트 결과를 조회할 수 있을 때까지 기다린 뒤 다음 문을 실행하세요.

## Sequence 열 {#sequence-column}

<!-- Knowledge type: Feature description -->
<!-- Applicable scenarios: Multi-threaded concurrent synchronization / Out-of-order data ingestion -->

### Sequence 열이 필요한 이유 {#why-you-need-a-sequence-column}

Unique 모델은 주로 기본 키의 유일성이 필요한 상황을 위해 설계되었으며, 기본 키의 유일성을 보장할 수 있습니다. 다만 다음과 같은 경우에는 적재 버전 번호만으로는 충분하지 않습니다.

- 여러 스레드에서 Doris로 데이터를 동시에 동기화하면 스레드별 데이터가 순서대로 도착하지 않을 수 있습니다.
- 이전 데이터가 더 늦게 도착해 최신 데이터를 잘못 덮어쓸 수 있습니다.
- 같은 기본 키를 가진 데이터를 같은 배치나 서로 다른 배치에서 적재하면 교체 순서가 보장되지 않아 최종 결과가 비결정적입니다.

이를 해결하기 위해 Doris에서는 데이터를 적재할 때 **Sequence 열**을 지정할 수 있습니다. Key 열의 값이 같은 행은 Sequence 열의 값에 따라 교체됩니다. **값이 더 큰 행이 값이 더 작은 행을 교체**하며, 반대의 경우에는 교체가 일어나지 않습니다. 이렇게 사용자가 교체 순서를 정할 수 있습니다.

Doris는 내부적으로 `__DORIS_SEQUENCE_COL__`이라는 숨겨진 열을 추가합니다. 사용자가 테이블을 생성할 때 이 열의 데이터 타입을 지정하며, 열의 값은 데이터 적재 시 결정됩니다. Doris는 이 값을 기준으로 Key 열의 값이 같은 행 중 어느 행을 반영할지 결정합니다.

:::caution 참고
Sequence 열은 현재 Unique 모델에서만 지원됩니다.
:::

### Sequence 열 활성화 {#enabling-the-sequence-column}

다음과 같은 방법으로 Sequence 열을 활성화하거나 활성화 여부를 확인할 수 있습니다.

| 상황 | 작업 |
| --- | --- |
| 새 테이블에서 활성화 | `function_column.sequence_col` 또는 `function_column.sequence_type`을 `PROPERTIES`에 설정합니다. 이 절은 `CREATE TABLE` 문에 포함됩니다. |
| 기존 테이블에서 활성화 | `ALTER TABLE example_db.my_table ENABLE FEATURE "SEQUENCE_LOAD" WITH PROPERTIES ("function_column.sequence_type" = "Date")`를 실행합니다. |
| 활성화 여부 확인 | `SET show_hidden_columns=true`를 실행한 다음 `desc tablename`을 실행합니다. 출력에 `__DORIS_SEQUENCE_COL__`이 있으면 활성화된 상태입니다. |

두 속성의 차이는 다음과 같습니다.

| 속성 | 의미 | 스키마에 해당 열이 있어야 하는지 여부 |
| --- | --- | --- |
| `function_column.sequence_col` | Sequence 열을 테이블의 기존 열에 매핑합니다. | 예 |
| `function_column.sequence_type` | Sequence 열의 데이터 타입만 지정합니다. 값은 숨겨진 열에 저장됩니다. | 아니요 |

정수 타입과 `DATE`, `DATETIME`, `TIMESTAMP_NS` 타입을 지원합니다. **테이블을 생성한 후에는 열의 데이터 타입을 변경할 수 없습니다.**

### 사용 예제 {#usage-example}

다음 예제에서는 Stream Load를 사용해 전체 작업 흐름을 보여 줍니다.

#### 1. Sequence 열을 지원하는 테이블 생성 {#1-create-a-table-that-supports-the-sequence-column}

Unique 모델 테이블인 `test_table`을 생성하고 Sequence 열을 테이블의 `modify_date` 열에 매핑합니다.

```sql
CREATE TABLE test.test_table
(
    user_id bigint,
    date date,
    group_id bigint,
    modify_date date,
    keyword VARCHAR(128)
)
UNIQUE KEY(user_id, date, group_id)
DISTRIBUTED BY HASH (user_id) BUCKETS 32
PROPERTIES(
    "function_column.sequence_col" = 'modify_date',
    "replication_num" = "1",
    "in_memory" = "false"
);
```

생성된 테이블의 스키마는 다음과 같습니다.

```sql
MySQL>  desc test_table;
+-------------+--------------+------+-------+---------+---------+
| Field       | Type         | Null | Key   | Default | Extra   |
+-------------+--------------+------+-------+---------+---------+
| user_id     | BIGINT       | No   | true  | NULL    |         |
| date        | DATE         | No   | true  | NULL    |         |
| group_id    | BIGINT       | No   | true  | NULL    |         |
| modify_date | DATE         | No   | false | NULL    | REPLACE |
| keyword     | VARCHAR(128) | No   | false | NULL    | REPLACE |
+-------------+--------------+------+-------+---------+---------+
```

이 열을 테이블 스키마에 표시하지 않으려면 `function_column.sequence_type`으로 데이터 타입을 지정합니다.

```sql
PROPERTIES (
    "function_column.sequence_type" = 'Date'
);
```

#### 2. 데이터 적재 및 Sequence 동작 확인 {#2-import-data-and-verify-the-sequence-behavior}

열 매핑 방식(`function_column.sequence_col`)을 사용하면 데이터 적재 명령에 추가 매개변수를 지정할 필요가 없습니다. Stream Load로 다음 데이터를 적재합니다.

```Plain
1	2020-02-22	1	2020-02-21	a
1	2020-02-22	1	2020-02-22	b
1	2020-02-22	1	2020-03-05	c
1	2020-02-22	1	2020-02-26	d
1	2020-02-22	1	2020-02-23	e
1	2020-02-22	1	2020-02-24	b
```

Stream Load 명령은 다음과 같습니다.

```shell
curl --location-trusted -u root: -T testData http://host:port/api/test/test_table/_stream_load
```

쿼리 결과는 다음과 같습니다.

```sql
MySQL> select * from test_table;
+---------+------------+----------+-------------+---------+
| user_id | date       | group_id | modify_date | keyword |
+---------+------------+----------+-------------+---------+
|       1 | 2020-02-22 |        1 | 2020-03-05  | c       |
+---------+------------+----------+-------------+---------+
```

`2020-03-05`가 Sequence 열(`modify_date`)에서 가장 큰 값이므로 `keyword` 열에는 최종적으로 `c`가 남습니다.

#### 3. 데이터 적재 방식별 Sequence 열 지정 {#3-specifying-the-sequence-column-in-different-import-methods}

`function_column.sequence_type`을 사용하는 테이블에서는 Sequence 열이 숨겨져 있으므로 데이터 적재 시 입력 필드를 이 열에 매핑해야 합니다. 다음 예제에서는 **별도의 테이블**을 사용합니다. 앞서 사용한 `test_table`은 Sequence 열을 `modify_date`에 매핑한 테이블입니다.

```sql
CREATE DATABASE IF NOT EXISTS test;
CREATE TABLE test.test_sequence_hidden
(
    k1 BIGINT NOT NULL,
    k2 DATE NOT NULL,
    v1 BIGINT,
    v2 VARCHAR(128)
)
UNIQUE KEY(k1, k2)
DISTRIBUTED BY HASH(k1) BUCKETS 1
PROPERTIES (
    "function_column.sequence_type" = "DATE",
    "replication_num" = "1"
);
```

`sequence_data.tsv` 파일에 다음과 같이 탭으로 구분된 행을 준비합니다. 네 번째 입력 필드인 `source_sequence`는 숨겨진 Sequence 열에 값을 제공하며 테이블에 열로 표시되지 않습니다.

```text
1	2020-02-22	1	2020-02-22	a
1	2020-02-22	1	2020-03-23	w
```

**Stream Load**

파일에 나오는 순서대로 입력 필드를 매핑하고 요청 헤더에 Sequence 필드 이름을 지정합니다.

```shell
curl --location-trusted -u root: \
    -H "columns: k1,k2,v1,source_sequence,v2" \
    -H "function_column.sequence_col: source_sequence" \
    -T sequence_data.tsv http://host:port/api/test/test_sequence_hidden/_stream_load
```

**Broker Load**

같은 파일을 HDFS에 업로드하고 아래의 경로와 Broker 인증 정보를 실제 값으로 바꿉니다. 탭을 구분자로 사용하고 필드 순서를 그대로 유지한 다음, 네 번째 입력 필드를 `ORDER BY source_sequence`로 지정합니다.

```sql
LOAD LABEL test.sequence_hidden_broker
(
    DATA INFILE("hdfs://host:port/user/data/sequence_data.tsv")
    INTO TABLE `test_sequence_hidden`
    COLUMNS TERMINATED BY "\t"
    (k1,k2,v1,source_sequence,v2)
    ORDER BY source_sequence
)
WITH BROKER 'broker'
(
    "username" = "user",
    "password" = "pass"
)
PROPERTIES ("timeout" = "3600");
```

**Routine Load**

사용할 Kafka 브로커와 토픽을 지정해 작업을 생성한 뒤, 위의 각 행을 필드가 탭으로 구분된 별도의 Kafka 메시지로 전송합니다.

```sql
CREATE ROUTINE LOAD test.sequence_hidden_routine ON test_sequence_hidden
    COLUMNS TERMINATED BY "\t",
    COLUMNS(k1,k2,v1,source_sequence,v2),
    ORDER BY source_sequence
    PROPERTIES
    (
        "desired_concurrent_number" = "1",
        "format" = "csv"
    )
    FROM KAFKA
    (
        "kafka_broker_list" = "broker1:9092",
        "kafka_topic" = "my_topic"
    );
```

데이터 적재가 성공하고 적재된 데이터를 조회할 수 있게 되면 Sequence 값이 더 큰 쪽(`2020-03-23`)에 해당하는 행이 남습니다. 이 행의 `v2`는 `w`입니다. 아래의 `modify_date` 예제에서는 기존 `test_table`과 해당 열 매핑을 계속 사용합니다.

#### 4. 교체 순서 보장 확인 {#4-verify-the-replacement-order-guarantee}

앞의 예제에 이어 다음 데이터를 적재합니다. Sequence 값은 모두 기존 최댓값인 `2020-03-05`보다 작습니다.

```Plain
1	2020-02-22	1	2020-02-22	a
1	2020-02-22	1	2020-02-23	b
```

쿼리 결과는 다음과 같습니다.

```sql
MySQL [test]> select * from test_table;
+---------+------------+----------+-------------+---------+
| user_id | date       | group_id | modify_date | keyword |
+---------+------------+----------+-------------+---------+
|       1 | 2020-02-22 |        1 | 2020-03-05  | c       |
+---------+------------+----------+-------------+---------+
```

이번에 적재한 데이터의 Sequence 값이 모두 기존 최댓값인 `2020-03-05`보다 작으므로 쿼리 결과는 그대로입니다.

이제 Sequence 값이 더 큰 데이터를 적재합니다.

```Plain
1	2020-02-22	1	2020-02-22	a
1	2020-02-22	1	2020-03-23	w
```

쿼리 결과는 다음과 같습니다.

```sql
MySQL [test]> select * from test_table;
+---------+------------+----------+-------------+---------+
| user_id | date       | group_id | modify_date | keyword |
+---------+------------+----------+-------------+---------+
|       1 | 2020-02-22 |        1 | 2020-03-23  | w       |
+---------+------------+----------+-------------+---------+
```

새로 적재한 데이터의 Sequence 값인 `2020-03-23`이 기존 최댓값인 `2020-03-05`보다 크므로 기존 데이터가 교체됩니다.

**결론적으로** Doris는 데이터를 적재할 때 모든 배치의 Sequence 열 값을 비교해 **값이 가장 큰 레코드를 테이블에 씁니다**.

### 사용 시 주의 사항 {#usage-notes}

<!-- Knowledge type: Caveats -->

1. **Sequence 열의 입력 요건은 테이블 정의에 따라 달라집니다.** `function_column.sequence_col`을 사용하는 경우 일반 열 규칙에 따라 매핑된 일반 열에 데이터를 적재하면 됩니다. 적재 시 별도의 Sequence 매핑 매개변수가 필요하지 않습니다. `function_column.sequence_type`을 사용하는 경우 위의 예제와 같이 Stream Load 또는 Broker Load의 원본 열 매핑을 설정합니다. 행 전체를 삽입하는 `INSERT`에서 대상 열 목록을 명시하면 매핑된 일반 열을 목록에 포함해야 합니다. 이 열의 기본값이 `CURRENT_TIMESTAMP`이면 생략할 수 있습니다. 매핑된 열이 없는 경우에는 숨겨진 열인 `__DORIS_SEQUENCE_COL__`을 포함합니다. 대상 열 목록을 생략한 `INSERT`에는 매핑된 일반 열이 이미 포함됩니다. 부분 열 업데이트는 아래 3번 항목을 참고하세요. 필수 Sequence 입력이 누락되면 다음 오류가 발생합니다.

    ```Plain
    Table test_tbl has sequence column, need to specify the sequence column
    ```

2. 테이블 복제나 내부 데이터 마이그레이션 같은 상황에서는 세션 변수를 사용해 `INSERT` 문에 적용되는 **Sequence 열 제약 검사**를 비활성화할 수 있습니다.

    ```sql
    set require_sequence_in_insert = false;
    ```

3. **부분 열 업데이트**는 2.0 버전부터 Doris Unique Key 테이블의 Merge-on-Write 구현에서 지원됩니다. 부분 열 업데이트 방식으로 데이터를 적재할 때는 매번 일부 열만 업데이트할 수 있으므로 **Sequence 열은 필수가 아닙니다**.

    - 데이터 적재 작업에 Sequence 열이 포함되어 있으면 기존과 동일하게 동작합니다.
    - 데이터 적재 작업에 Sequence 열이 포함되어 있지 않으면 Doris는 일치하는 기존 데이터의 Sequence 열 값을 업데이트된 행의 Sequence 열 값으로 사용합니다.
    - 기존 데이터에 같은 Key를 가진 레코드가 없으면 Doris가 자동으로 `null` 또는 기본값을 채웁니다.

4. 데이터를 동시에 적재할 때 Doris는 MVCC를 사용해 **데이터의 정확성을 보장**합니다. 두 배치가 모두 같은 Key의 서로 다른 열을 업데이트하는 경우, 버전 번호가 낮은 적재 작업이 성공한 뒤에 버전 번호가 높은 적재 작업이 누락된 값을 채웁니다. 이때 낮은 버전의 작업이 같은 Key에 대해 기록한 행을 사용합니다.
