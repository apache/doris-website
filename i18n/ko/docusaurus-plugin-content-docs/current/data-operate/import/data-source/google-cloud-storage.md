---
{
    "title": "Google Cloud Storage (GCS)에서 데이터 가져오기",
    "language": "ko",
    "description": "S3 Load, S3 테이블 반환 함수, Streaming Job을 비교해 Google Cloud Storage에서 Doris로 데이터를 순서대로 적재하거나 한 번만 적재할 때 어떤 방식이 적합한지 살펴봅니다.",
    "keywords": [
        "Google Cloud Storage 데이터 가져오기",
        "GCS에서 Doris로 데이터 가져오기",
        "S3 Load GCP",
        "S3 TVF GCS",
        "Doris 객체 스토리지 데이터 가져오기",
        "GCP 공급자"
    ],
    "sidebar_label": "Google Cloud Storage"
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Importing data from Google Cloud Storage into Apache Doris -->

Apache Doris는 Google Cloud Storage (GCS)에서 파일을 가져올 수 있습니다. 이때 GCS 버킷에 S3 호환 프로토콜로 액세스합니다.

## 가져오기 방식 선택 {#choosing-an-approach}

파일이 도착하는 방식, 데이터 양, 지연 시간 요구 사항을 고려해 가져오기 방식을 선택하세요.

| 가져오기 방식 | 실행 모드 | 적합한 상황 | 참고 문서 |
|---------|---------|---------|---------|
| S3 Load | 비동기 | 대규모 배치 데이터 가져오기, 장시간 실행되는 작업 | [Broker Load Manual](../import-way/broker-load-manual.md) |
| S3 TVF(테이블 함수) | 동기 | 소규모 배치 데이터 가져오기, 즉석 쿼리, 빠른 검증 | 이 문서 |
| Streaming Job | 비동기 배치 | 객체를 사전식 순서로 지속적으로 적재하거나 정해진 파일 집합을 백필하는 작업 | [Ordered ingestion](../import-way/streaming-job/continuous-load-gcs-ordered.md) · [One-time ingestion](../import-way/streaming-job/continuous-load-gcs-one-time.md) |

권장 사항

- 데이터 양이 많거나 작업을 백그라운드에서 실행해야 하는 경우 **S3 Load**를 사용하세요.
- 결과가 즉시 필요하거나 `INSERT INTO ... SELECT`와 함께 사용하려는 경우 **S3 TVF**를 사용하세요.
- 데이터가 계속 들어오거나 배치 단위로 백필해야 하는 경우 **Streaming Job**을 사용하세요. 아래의 S3 Load 및 TVF 예제에서는 HMAC 키를 사용합니다. Streaming Job 가이드에서는 GCP IAM을 사용합니다.

## 사전 준비 {#prerequisites}

데이터를 가져오기 전에 다음 항목을 준비하세요.

- Google Cloud Storage 버킷 이름(`your_bucket_name`).
- 아래 예제에서는 서로 짝을 이루는 HMAC 액세스 키와 비밀 키를 사용합니다. 4.2.0부터는 [GCP IAM](../../../lakehouse/storages/gcs.md#gcp-iam)도 사용할 수 있습니다. 이 경우 애플리케이션 기본 사용자 인증 정보(ADC), Compute Engine 인스턴스의 서비스 계정 또는 서비스 계정 가장을 사용합니다.
- HMAC 예제에 사용할 GCS 엔드포인트와 리전(예: `storage.us-west2.rep.googleapis.com`, `US-WEST2`).
- 배포가 완료되어 액세스할 수 있는 Apache Doris 클러스터.

아래 예제에서 GCP IAM을 사용하려면 `"provider" = "GCP"` 설정을 유지하고 `gs://` 경로를 사용한 뒤 `s3.access_key`와 `s3.secret_key`를 제거하세요. `gs.credential_provider_type`을 `DEFAULT` 또는 `COMPUTE_ENGINE`으로 설정하세요. [TVF and load examples](../../../lakehouse/storages/gcs.md#quick-start)를 참조하세요.

## 방법 1. S3 Load로 데이터 가져오기(비동기) {#method-1-import-with-s3-load-asynchronous}

S3 Load는 대량의 데이터를 비동기로 가져오는 데 적합합니다. 매개변수의 세부 정보와 고급 사용법은 [Broker Load Manual](../import-way/broker-load-manual.md)을 참조하세요.

### 1단계. 데이터 준비 {#step-1-prepare-the-data}

CSV 파일 `s3load_example.csv`를 만들어 Google Cloud Storage에 업로드하세요. 파일 내용은 다음과 같습니다.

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

### 2단계. Doris에서 테이블 만들기 {#step-2-create-a-table-in-doris}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### 3단계. S3 Load로 데이터 가져오기 {#step-3-import-the-data-with-s3-load}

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
    "provider" = "GCP",
    "s3.endpoint" = "storage.us-west2.rep.googleapis.com",
    "s3.region" = "US-WEST2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>"
)
PROPERTIES
(
    "timeout" = "3600"
);
```

주요 매개변수

| 매개변수 | 설명 |
|------|------|
| `provider` | 객체 스토리지 공급자. 이 예제에서는 `GCP`로 명시적으로 설정합니다. |
| `s3.endpoint` | GCS의 S3 호환 액세스 엔드포인트 |
| `s3.region` | GCS 버킷이 있는 리전 |
| `s3.access_key` | GCS 액세스 키 ID |
| `s3.secret_key` | GCS 비밀 액세스 키 |
| `timeout` | 가져오기 제한 시간(초) |

### 4단계. 가져온 데이터 확인 {#step-4-verify-the-imported-data}

```sql
SELECT * FROM test_s3load;
```

예상 결과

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

## 방법 2. TVF로 데이터 가져오기(동기) {#method-2-import-with-tvf-synchronous}

S3 테이블 함수(TVF)는 동기 방식으로 데이터를 가져오거나 즉석 쿼리를 실행하는 데 적합하며 `INSERT INTO ... SELECT`와 직접 함께 사용할 수 있습니다.

### 1단계. 데이터 준비 {#step-1-prepare-the-data-1}

CSV 파일 `s3load_example.csv`를 만들어 Google Cloud Storage에 업로드하세요. 파일 내용은 다음과 같습니다.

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

### 2단계. Doris에서 테이블 만들기 {#step-2-create-a-table-in-doris-1}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### 3단계. TVF로 데이터 가져오기 {#step-3-import-the-data-with-tvf}

```sql
INSERT INTO test_s3load
SELECT * FROM S3
(
    "uri" = "s3://your_bucket_name/s3load_example.csv",
    "format" = "csv",
    "provider" = "GCP",
    "s3.endpoint" = "storage.us-west2.rep.googleapis.com",
    "s3.region" = "US-WEST2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>",
    "column_separator" = ",",
    "csv_schema" = "user_id:int;name:string;age:int"
);
```

주요 매개변수

| 매개변수 | 설명 |
|------|------|
| `uri` | 객체 스토리지에 있는 파일의 S3 URI |
| `format` | 파일 형식. `csv`, `parquet`, `orc` 등이 있습니다. |
| `provider` | 객체 스토리지 공급자. 이 예제에서는 `GCP`로 명시적으로 설정합니다. |
| `s3.endpoint` | GCS의 S3 호환 액세스 엔드포인트 |
| `s3.region` | GCS 버킷이 있는 리전 |
| `s3.access_key` | GCS 액세스 키 ID |
| `s3.secret_key` | GCS 비밀 액세스 키 |
| `column_separator` | 열 구분자 |
| `csv_schema` | CSV 열 정의. `column_name:type;column_name:type` 형식으로 지정합니다. |

### 4단계. 가져온 데이터 확인 {#step-4-verify-the-imported-data-1}

```sql
SELECT * FROM test_s3load;
```

예상 결과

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

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Troubleshooting -->

**Q1. `provider` 매개변수에는 어떤 값을 지정해야 하나요?**

GCS에서 데이터를 적재할 때는 `"provider" = "GCP"`를 명시적으로 설정하는 것이 좋습니다. GCP 자체 인증 속성을 사용할 때는 `"provider" = "S3"`를 사용할 수 없습니다.

**Q2. S3 Load와 S3 TVF 중 어떤 방식을 선택해야 하나요?**

- 대량의 데이터를 백그라운드에서 비동기로 처리해야 하는 경우 **S3 Load**를 선택하세요.
- 데이터 양이 적고 결과가 즉시 필요하거나 SQL 쿼리와 함께 사용해야 하는 경우 **S3 TVF**를 선택하세요.

**Q3. GCS의 액세스 키와 비밀 키는 어떻게 발급받나요?**

Google Cloud Console의 **Cloud Storage > 설정 > 상호 운용성** 페이지에서 S3 호환 액세스에 사용할 HMAC 키(액세스 키와 비밀 키)를 만들고 관리할 수 있습니다.

**Q4. 엔드포인트와 리전은 어떻게 확인하나요?**

엔드포인트와 리전은 버킷이 위치한 리전에 따라 달라집니다. 예를 들어 `US-WEST2` 리전에 해당하는 엔드포인트는 `storage.us-west2.rep.googleapis.com`입니다. 버킷의 실제 위치에 맞게 이 값들을 바꾸세요.

**Q5. 시간 초과로 데이터 가져오기에 실패하면 어떻게 해야 하나요?**

`timeout` 매개변수 값을 늘리세요. 이 매개변수는 `PROPERTIES`에서 초 단위로 설정합니다. 기본값은 `3600`입니다. 파일이 매우 크거나 네트워크가 느리면 필요에 따라 제한 시간을 늘리세요.
