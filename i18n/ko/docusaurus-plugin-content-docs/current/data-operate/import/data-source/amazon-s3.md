---
{
    "title": "Amazon S3",
    "language": "ko",
    "description": "Amazon S3에서 Doris로 데이터를 적재하는 방법을 안내합니다. S3 Load를 사용한 비동기 적재와 TVF를 사용한 동기 적재의 전체 절차, 파라미터, 예제를 제공합니다.",
    "keywords": [
        "Amazon S3 데이터 적재",
        "Doris S3 Load",
        "S3 TVF",
        "AWS S3 데이터 적재",
        "Broker Load S3",
        "AWS Assume Role"
    ]
}
---

<!-- Knowledge type: Procedure / Data loading -->
<!-- Use case: Load files from AWS S3 into Doris -->

Doris는 AWS S3의 파일을 적재하는 두 가지 방식을 제공하며, 각각 비동기 작업과 동기 작업에 적합합니다.

| 방식 | 유형 | 사용 사례 |
| --- | --- | --- |
| **S3 Load** | 비동기 | 대규모 배치 데이터 적재, 예약 작업, 높은 처리량과 안정성이 필요한 오프라인 데이터 적재 |
| **TVF (테이블 값 함수)** | 동기 | 즉석 쿼리, ETL 처리, `INSERT INTO ... SELECT`를 사용한 동기 쓰기 |

> S3 Load는 Broker Load를 기반으로 구현되었습니다. 자세한 동작 방식은 [Broker Load 매뉴얼](../import-way/broker-load-manual.md)을 참조하세요.

## 방법 1: S3 Load로 데이터 적재(비동기) {#method-1-load-with-s3-load-asynchronous}

<!-- Knowledge type: Procedure -->

S3 Load는 비동기 데이터 적재 방식입니다. 작업을 제출하면 즉시 반환되고, 적재 작업은 백그라운드에서 실행됩니다. 데이터 양이 많거나 백그라운드 배치 처리가 필요한 경우에 적합합니다.

### 1단계: 데이터 준비 {#step-1-prepare-the-data}

S3에 다음 내용으로 CSV 파일 `s3load_example.csv`를 생성하세요.

```text
1,Emily,25
2,Benjamin,35
3,Olivia,28
4,Alexander,60
5,Ava,17
6,William,69
7,Sophia,32
8,James,64
9,Emma,37
10,Liam,64
```

### 2단계: Doris에서 테이블 생성 {#step-2-create-a-table-in-doris}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### 3단계: S3 Load로 데이터 적재 {#step-3-load-the-data-with-s3-load}

```sql
LOAD LABEL s3_load_2022_04_01
(
    DATA INFILE("s3://your_bucket_name/s3load_example.csv")
    INTO TABLE test_s3load
    COLUMNS TERMINATED BY ","
    FORMAT AS "CSV"
    (user_id, name, age)
)
WITH S3
(
    "provider" = "S3",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.region" = "us-west-2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>"
)
PROPERTIES
(
    "timeout" = "3600"
);
```

주요 파라미터는 다음과 같습니다.

| 파라미터 | 설명 |
| --- | --- |
| `DATA INFILE` | 적재할 S3 파일의 URI입니다. 형식은 `s3://bucket/path`입니다. |
| `COLUMNS TERMINATED BY` | CSV 열 구분자 |
| `FORMAT AS` | 파일 형식입니다. 예를 들어 `CSV`를 지정할 수 있습니다. |
| `provider` | 객체 스토리지 공급자입니다. AWS S3에는 `S3`를 사용합니다. |
| `s3.endpoint` | S3 서비스의 엔드포인트입니다. 예를 들어 `s3.us-west-2.amazonaws.com`을 사용할 수 있습니다. |
| `s3.region` | S3 버킷이 위치한 리전 |
| `s3.access_key` | AWS 액세스 키 |
| `s3.secret_key` | AWS 비밀 액세스 키 |
| `timeout` | 데이터 적재 작업의 제한 시간(초) |

### 4단계: 적재된 데이터 확인 {#step-4-check-the-loaded-data}

```sql
SELECT * FROM test_s3load;
```

예상 결과는 다음과 같습니다.

```text
mysql> select * from test_s3load;
+---------+-----------+------+
| user_id | name      | age  |
+---------+-----------+------+
|       5 | Ava       |   17 |
|      10 | Liam      |   64 |
|       7 | Sophia    |   32 |
|       9 | Emma      |   37 |
|       1 | Emily     |   25 |
|       4 | Alexander |   60 |
|       2 | Benjamin  |   35 |
|       3 | Olivia    |   28 |
|       6 | William   |   69 |
|       8 | James     |   64 |
+---------+-----------+------+
10 rows in set (0.04 sec)
```

## 방법 2: TVF로 데이터 적재(동기) {#method-2-load-with-tvf-synchronous}

<!-- Knowledge type: Procedure -->

TVF(테이블 값 함수)는 S3의 파일을 테이블로 취급합니다. `SELECT`로 파일을 직접 쿼리하고 `INSERT INTO`와 함께 사용해 결과를 Doris 테이블에 동기식으로 쓸 수 있습니다. 데이터 규모가 중간 정도이고 결과를 쉽게 확인할 수 있어야 하는 경우에 적합합니다.

### 1단계: 데이터 준비 {#step-1-prepare-the-data-1}

S3에 다음 내용으로 CSV 파일 `s3load_example.csv`를 생성하세요.

```text
1,Emily,25
2,Benjamin,35
3,Olivia,28
4,Alexander,60
5,Ava,17
6,William,69
7,Sophia,32
8,James,64
9,Emma,37
10,Liam,64
```

### 2단계: Doris에서 테이블 생성 {#step-2-create-a-table-in-doris-1}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### 3단계: TVF로 데이터 적재 {#step-3-load-the-data-with-tvf}

이 예제에서는 액세스 키를 사용합니다. [IAM 역할로 데이터를 적재](../import-way/insert-into-manual.md#s3-iam-role)하려면 `s3.access_key`와 `s3.secret_key` 대신 `S3()`에 `s3.role_arn`을 지정하세요. 신뢰 정책에서 외부 ID를 요구하는 경우 `s3.external_id`도 설정하세요.

```sql
INSERT INTO test_s3load
SELECT * FROM S3
(
    "uri" = "s3://your_bucket_name/s3load_example.csv",
    "format" = "csv",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.region" = "us-west-2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>",
    "column_separator" = ",",
    "csv_schema" = "user_id:int;name:string;age:int"
);
```

주요 파라미터는 다음과 같습니다.

| 파라미터 | 설명 |
| --- | --- |
| `uri` | 읽을 S3 파일의 URI |
| `format` | 파일 형식입니다. 예를 들어 `csv`를 지정할 수 있습니다. |
| `s3.endpoint` | S3 서비스의 엔드포인트 |
| `s3.region` | S3 버킷이 위치한 리전 |
| `s3.access_key` | AWS 액세스 키 |
| `s3.secret_key` | AWS 비밀 액세스 키 |
| `column_separator` | 열 구분자 |
| `csv_schema` | CSV 파일의 스키마 정의입니다. 형식은 `column_name:type;...`입니다. |

### 4단계: 적재된 데이터 확인 {#step-4-check-the-loaded-data-1}

```sql
SELECT * FROM test_s3load;
```

예상 결과는 다음과 같습니다.

```text
mysql> select * from test_s3load;
+---------+-----------+------+
| user_id | name      | age  |
+---------+-----------+------+
|       5 | Ava       |   17 |
|      10 | Liam      |   64 |
|       7 | Sophia    |   32 |
|       9 | Emma      |   37 |
|       1 | Emily     |   25 |
|       4 | Alexander |   60 |
|       2 | Benjamin  |   35 |
|       3 | Olivia    |   28 |
|       6 | William   |   69 |
|       8 | James     |   64 |
+---------+-----------+------+
10 rows in set (0.04 sec)
```

## AWS Assume Role을 사용한 인증 {#authentication-with-aws-assume-role}

<!-- Knowledge type: Configuration / Authentication -->

Doris는 S3 Load와 TVF에서 액세스 키와 비밀 액세스 키를 사용하는 인증 방식에 더해 `AWS Assume Role`을 통한 인증도 지원합니다. 이 방식은 자격 증명 배포에 제한이 있는 기업에 적합합니다. 자세한 설정 방법은 [AWS 통합 - 역할 수임 인증](../../../admin-manual/auth/integrations/aws-authentication-and-authorization.md#assumed-role-authentication-and-authorization)을 참조하세요.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ -->

**Q1: S3 Load와 TVF 중 어떤 방식을 선택해야 하나요?**

- 대규모 배치 작업, 오프라인 작업, 예약 작업에는 **S3 Load**를 사용하세요. 비동기 방식으로 백그라운드에서 실행되며 제한 시간을 설정할 수 있습니다.
- 즉석 쿼리를 실행하거나 데이터를 쓰기 전에 SQL로 처리해야 한다면 **TVF**를 사용하세요. 동기 방식이며 `SELECT` / `INSERT`와 함께 사용할 수 있습니다.

**Q2: S3 파일의 리전과 엔드포인트는 어떻게 지정하나요?**

- `s3.region`으로 버킷이 위치한 리전을 지정하세요. 예를 들어 `us-west-2`를 지정할 수 있습니다.
- `s3.endpoint`로 서비스 주소를 지정하세요. 예를 들어 `s3.us-west-2.amazonaws.com`을 지정할 수 있습니다.
- 두 설정은 서로 일치해야 합니다. 일치하지 않으면 연결 실패나 리디렉션 오류가 발생할 수 있습니다.

**Q3: TVF로 데이터를 적재할 때 `csv_schema`는 필수인가요?**

원본 파일이 CSV라면 `csv_schema`를 명시해 각 열의 이름과 타입을 지정하는 것이 좋습니다. 이렇게 하면 타입 추론으로 인한 불확실성을 피할 수 있습니다.

**Q4: S3 Load 작업이 너무 오래 걸리면 어떻게 하나요?**

`timeout` 값(초)을 `PROPERTIES`에서 적절히 늘리세요. 예제에서는 `3600`을 사용하며, 데이터 규모에 따라 조정할 수 있습니다.

## 문제 해결 {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->

| 증상 | 가능한 원인 | 권장 조치 |
| --- | --- | --- |
| S3 연결 실패 또는 시간 초과 | `s3.endpoint`가 `s3.region`과 일치하지 않거나 네트워크에 연결할 수 없음 | 엔드포인트와 리전이 올바른지, Doris BE 노드에서 S3에 접근할 수 있는지 확인하세요. |
| 인증 실패(403) | 자격 증명이 유효하지 않거나 권한이 부족함 | IAM 역할을 사용하는 경우 역할 ARN, 신뢰 정책, 필요한 외부 ID를 확인하세요. 액세스 키를 사용하는 경우 키 쌍을 확인하세요. 두 경우 모두 버킷과 객체의 권한을 확인하세요. |
| 파일을 찾을 수 없음 | `DATA INFILE` / `uri` 경로가 잘못됨 | 버킷 이름과 키 경로가 정확한지, 대소문자가 일치하는지 확인하세요. |
| CSV 파싱 오류 | 구분자 또는 스키마가 일치하지 않음 | `COLUMNS TERMINATED BY` / `column_separator`와 `csv_schema`를 확인하세요. |
| 작업 시간 초과 | 데이터 양이 많거나 네트워크가 느림 | `timeout`을 늘리거나 파일을 분할해 병렬로 적재하세요. |

## 관련 문서 {#related-documents}

- [Broker Load 매뉴얼](../import-way/broker-load-manual.md)
- [AWS 통합 - 역할 수임 인증](../../../admin-manual/auth/integrations/aws-authentication-and-authorization.md#assumed-role-authentication-and-authorization)
