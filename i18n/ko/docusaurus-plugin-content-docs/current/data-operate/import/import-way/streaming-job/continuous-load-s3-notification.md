---
{
    "title": "S3 알림 기반 데이터 적재",
    "sidebar_label": "알림 기반 데이터 적재",
    "language": "ko",
    "description": "Doris Streaming Job에서 전용 SQS 큐를 통해 S3 파일을 적재하는 방법을 설명합니다. AWS 설정, IAM 정책, SQL, 모니터링 및 알림 전달의 제약을 다룹니다.",
    "keywords": [
        "Doris S3",
        "Streaming Job",
        "알림 기반 데이터 적재"
    ]
}
---

:::caution 실험적 기능

S3 알림 기반 데이터 적재는 실험적 기능으로, 4.1.6(4.1 계열)과 4.2.0(4.2 계열)부터 지원됩니다.

:::

알림 기반 데이터 적재는 `NOTIFICATION` 모드에서 SQS의 S3 객체 생성 이벤트를 수신해 새 파일을 Doris에 지속적으로 적재합니다. 파일 이름 순서에 의존하지 않으므로 파일 이름이 UUID이거나 파일이 순서와 관계없이 도착하는 경우에 적합합니다.

**같은 리전의 SQS 표준 큐로 직접 전송되는 AWS S3 알림**만 지원합니다. 작업마다 전용 큐가 필요합니다. 기존 객체는 스캔하거나 소급 적재하지 않습니다. 종단 간 전달은 최소 한 번 보장됩니다. 같은 객체가 한 번 적재된 뒤 다시 적재될 수 있으며, 파일 적재 순서는 보장되지 않습니다.

## 빠른 시작 {#quick-start}

이 예제에서는 `s3://example-bucket/data/*.csv`를 사용하며 리전은 `us-east-1`입니다. 버킷, 계정, 큐 및 자격 증명을 실제 값으로 바꿉니다.

### Doris 대상 테이블 준비 {#prepare-the-doris-target-table}

계정에는 대상 테이블에 대한 `LOAD` 권한과 해당 데이터베이스 및 테이블을 생성할 권한이 필요합니다. 다른 예제와 데이터가 겹치지 않도록 별도의 빈 테이블을 사용합니다.

```sql
CREATE DATABASE IF NOT EXISTS db1;
CREATE TABLE db1.tbl1 (
    id INT,
    name STRING
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

단일 BE를 사용하는 이 예제에서는 복제본 하나를 사용합니다. 프로덕션 환경에 맞게 복제본 수를 조정합니다.

### 1단계. SQS 표준 큐 생성 {#step-1-create-an-sqs-standard-queue}

S3 버킷과 **같은 리전**에 표준 큐를 만들고 해당 큐의 URL과 ARN을 기록합니다. 작업 일시 중지와 장애에 대비해 메시지 보존 기간을 14일로 설정하는 것을 권장합니다. 보존 기간이 지나면 SQS가 메시지를 삭제합니다.

### 2단계. S3의 알림 전송 허용 {#step-2-allow-s3-to-send-notifications}

계정, 버킷 및 큐 식별자를 실제 값으로 바꾼 뒤 다음 정책 구문을 큐 액세스 정책에 병합합니다.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowS3ToSendMessage",
      "Effect": "Allow",
      "Principal": {"Service": "s3.amazonaws.com"},
      "Action": "sqs:SendMessage",
      "Resource": "arn:aws:sqs:us-east-1:<account-id>:<queue-name>",
      "Condition": {
        "ArnEquals": {"aws:SourceArn": "arn:aws:s3:::example-bucket"},
        "StringEquals": {"aws:SourceAccount": "<account-id>"}
      }
    }
  ]
}
```

### 3단계. Doris에 액세스 권한 부여 {#step-3-grant-doris-access}

작업에 사용되는 IAM 사용자 또는 역할에 다음 권한을 부여합니다. FE에는 SQS 및 S3 액세스 권한이 필요하며, BE에는 S3 객체를 읽을 권한이 필요합니다. AssumeRole을 사용하려면 STS에도 연결할 수 있어야 합니다.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::example-bucket"
    },
    {
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::example-bucket/data/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage",
        "sqs:GetQueueAttributes",
        "sqs:ChangeMessageVisibility"
      ],
      "Resource": "arn:aws:sqs:us-east-1:<account-id>:<queue-name>"
    }
  ]
}
```

### 4단계. S3 이벤트 알림 구성 {#step-4-configure-s3-event-notifications}

버킷의 이벤트 알림에서 규칙을 만듭니다.

- **모든 객체 생성 이벤트**(`s3:ObjectCreated:*`)를 선택합니다.
- 접두사는 `data/`, 접미사는 `.csv`로 설정합니다. 와일드카드는 사용하지 않습니다. 규칙은 작업의 URI 패턴을 포함해야 합니다.
- 대상으로 SQS 큐를 선택합니다. S3 메시지는 SNS로 래핑하지 않고 직접 전송합니다.

적재할 파일을 업로드하기 전에 규칙을 활성화합니다. 알림 규칙을 새로 만들어도 기존 객체에 대한 이벤트는 생성되지 않습니다.

### 5단계. Streaming Job 생성 {#step-5-create-the-streaming-job}

작업을 생성할 때 S3 TVF가 스키마를 추론하려면 패턴과 일치하는 파일이 필요합니다. 알림을 활성화한 다음, 아래 내용이 담긴 비어 있지 않은 `data/001.csv`를 업로드합니다.

```text
1,Alice
2,Bob
```

그런 다음 작업을 생성합니다.

```sql
CREATE JOB s3_event_job
PROPERTIES (
    "s3.ingestion_mode" = "NOTIFICATION",
    "s3.event.source" = "SQS",
    "s3.sqs.queue_url" = "https://sqs.us-east-1.amazonaws.com/<account-id>/<queue-name>",
    "max_interval" = "10"
)
ON STREAMING DO
INSERT INTO db1.tbl1
SELECT * FROM S3(
    "uri" = "s3://example-bucket/data/*.csv",
    "format" = "csv",
    "column_separator" = ",",
    "provider" = "S3",
    "s3.region" = "us-east-1",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.access_key" = "<access-key>",
    "s3.secret_key" = "<secret-key>"
);
```

이 파일을 업로드하면 SQS 알림이 생성됩니다. 알림을 설정하기 전에 업로드한 객체도 스키마 추론에 사용할 수 있지만 자동으로 소급 적재되지는 않습니다. 작업을 생성할 때 패턴과 일치하는 파일을 최소 하나는 읽을 수 있는 상태로 유지해야 합니다.

IAM 역할을 사용하려면 액세스 키와 비밀 액세스 키 옵션을 다음 옵션으로 바꿉니다. 신뢰 정책에 따라 `s3.external_id`를 생략할 수 있습니다.

```sql
"s3.role_arn" = "arn:aws:iam::<account-id>:role/<role-name>",
"s3.external_id" = "<external-id>"
```

FE는 구성된 AWS 자격 증명으로 AssumeRole을 호출합니다. 역할에는 S3 및 SQS 권한이 필요하며, 호출자에게는 `sts:AssumeRole` 권한이 필요합니다. 역할의 신뢰 정책에서도 해당 호출자를 허용해야 합니다.

`data/001.csv`에 대한 알림을 처리하면 해당 파일의 두 행이 테이블에 적재됩니다. 이후에 도착한 파일은 키가 이전에 처리한 키보다 작아도 알림을 통해 적재됩니다. 알림이 반복해서 전달되면 대상 테이블 모델에 따라 행 수가 달라질 수 있습니다.

### 6단계. 큐에 쌓인 메시지 모니터링 {#step-6-monitor-the-queue-backlog}

```sql
SELECT Name, Status, CurrentOffset, EndOffset, LagBytes,
       LastSourceEventTimestamp, LastTaskSuccessTime
FROM jobs("type" = "insert")
WHERE Name = 's3_event_job';
```

`CurrentOffset`의 예는 `{"fileName":"data/a.csv"}`입니다. `EndOffset`의 예는 `{"fileName":"data/b.csv","lagMessages":12}`입니다. 이 키는 배치 위치를 나타냅니다. 사전식 순서의 워터마크로 사용할 수 없으며, 이 키로 밀린 적재 작업이 모두 처리되었는지 판단할 수 없습니다.

| 필드 | 알림 모드에서의 의미 |
| --- | --- |
| `LagBytes` | `-1`은 큐에서 대기 중인 객체의 크기를 바이트 단위로 확인할 수 없음을 뜻합니다. |
| `EndOffset.lagMessages` | 현재 수신할 수 있는 SQS 메시지의 추정 개수입니다. 처리 중이거나 전달이 지연된 메시지는 집계에서 제외됩니다. 데이터 적재 대상 파일 수는 이 값과 다를 수 있습니다. |
| `LastSourceEventTimestamp` | 가장 최근에 커밋된 배치에서 가장 큰 S3 이벤트 타임스탬프입니다. 단위는 Unix 초입니다. 이 값만으로 이전 이벤트가 모두 처리되었는지 확인할 수 없습니다. |
| `LastTaskSuccessTime` | 가장 최근에 성공한 태스크의 완료 시각입니다. |

FE는 `EndOffset.lagMessages`에 [`ApproximateNumberOfMessages`](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_GetQueueAttributes.html) 값을 설정합니다. 이 값은 SQS의 `GetQueueAttributes` 응답에서 가져옵니다. CloudWatch에서 같은 큐의 [`ApproximateNumberOfMessagesVisible`](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html) 지표를 확인합니다. 두 값은 추정치이며 샘플링 시점이 달라 서로 다를 수 있습니다.

FE는 `EndOffset.lagMessages`를 `doris_fe_streaming_job_per_job_lag_messages` 지표로 내보냅니다. FE가 큐 속성을 읽을 수 없으면 필드와 지표를 모두 생략합니다. 값이 `0`이어도 배치가 아직 처리 중일 수 있습니다.

FE는 `LastSourceEventTimestamp`도 `doris_fe_streaming_job_per_job_last_source_event_timestamp_seconds` 지표로 내보냅니다. 전체 목록은 [모니터링 지표](./continuous-load-overview.md#monitoring-metrics)를 참조합니다.

## 알림 수신 확인 및 제약 사항 {#acknowledgment-and-limitations}

- SQS에 보존된 알림만 처리합니다. 기존 객체는 스캔하지 않습니다.
- 작업을 생성하려면 S3 TVF의 스키마 추론에 사용할 파일이 필요합니다. 파일은 패턴과 일치하고 읽을 수 있어야 하며 비어 있으면 안 됩니다.
- 각 큐는 작업 하나에만 할당해야 합니다. Doris는 범위를 벗어난 레코드, 형식이 잘못되었거나 지원되지 않는 알림, S3 테스트 이벤트를 건너뛰고 수신 확인합니다. 서로 다른 URI 패턴을 사용하는 작업은 큐를 공유하면 안 됩니다.
- 유효한 파일에 대한 메시지는 INSERT 트랜잭션이 커밋된 뒤 삭제됩니다. 처리 중에는 메시지 가시성 제한 시간을 연장하며, 실패한 배치는 다시 처리할 수 있습니다. FE는 복구 시 가장 최근에 커밋된 배치에서 저장해 둔 키를 사용해 해당 배치의 재전달을 처리할 수 있습니다. Doris는 전체 이력에 걸친 중복 제거를 위해 과거 키를 모두 저장하지는 않습니다.
- S3와 SQS는 메시지를 중복 전달할 수 있습니다. 종단 간 전달은 최소 한 번 보장되며 파일 적재 순서는 보장되지 않습니다. 필요에 따라 비즈니스 데이터의 중복 제거에는 Unique Key 테이블을 사용하고, 순서가 중요한 업데이트에는 Sequence 열을 사용합니다.
- 객체 키는 고유해야 하며, 객체 내용은 변경되지 않고 계속 읽을 수 있어야 합니다. Doris는 처리 시점의 내용을 읽으므로 이벤트가 발생했을 때의 버전과 다를 수 있습니다. 객체를 너무 일찍 삭제하면 처리에 실패해 재시도가 발생합니다.

## 매개변수 {#parameters}

다음 매개변수는 작업의 `PROPERTIES`에 설정합니다. S3 연결, 자격 증명 및 파일 형식 옵션은 `S3(...)`에 설정합니다.

| 매개변수 | 유형 | 기본값 | 필수 여부 | 설명 |
| --- | --- | --- | --- | --- |
| `s3.ingestion_mode` | 문자열 | `ORDERED_LIST` | 예 | `NOTIFICATION`으로 설정합니다. 작업을 생성한 뒤에는 변경할 수 없습니다. |
| `s3.event.source` | 문자열 | 없음 | 예 | `SQS`로 설정해야 합니다. 작업을 생성한 뒤에는 변경할 수 없습니다. |
| `s3.sqs.queue_url` | 문자열 | 없음 | 예 | 전용 SQS 큐의 URL입니다. 작업을 생성한 뒤에는 변경할 수 없습니다. |
| `s3.max_batch_files` | 양의 정수 | `256` | 아니요 | 배치당 파일 수 임계값입니다. |
| `s3.max_batch_bytes` | 정수 | `10737418240` | 아니요 | 배치당 바이트 수 임계값으로, 범위는 `104857600`부터 `10737418240`까지입니다. 단위 접미사는 사용할 수 없습니다. |
| `max_interval` | 양의 정수 | `10` | 아니요 | 유휴 상태에서의 스케줄링 간격(초)입니다. `7200` 미만이어야 합니다. |

배치 임계값은 유연하게 적용되므로 배치가 가득 찰 때까지 기다릴 필요가 없습니다. 이미 수신한 메시지는 같은 배치에 남습니다. 임계값에 도달하면 추가 수신을 중단하므로 배치의 파일 수나 바이트 수가 해당 임계값을 초과할 수 있습니다. 작업 생성 시 `offset`을 지정할 수 없으며 `ALTER JOB`에서도 사용할 수 없습니다. S3 URI는 변경할 수 없습니다. 경로나 큐를 바꾸려면 새 작업을 생성합니다.

## 문제 해결 및 모범 사례 {#troubleshooting-and-best-practices}

| 증상 | 확인 및 조치 |
| --- | --- |
| 작업 생성 실패 | 패턴과 일치하는 비어 있지 않은 파일이 있는지 확인하고 S3 및 SQS 권한과 네트워크 연결을 점검합니다. |
| 작업이 실행되지만 파일이 적재되지 않음 | 업로드 전에 알림을 활성화했는지, `s3:ObjectCreated:*`를 선택했는지, 필터가 URI를 포함하는지, 다른 소비자가 큐를 읽고 있지 않은지 확인합니다. |
| 기존 파일 누락 | 알림 규칙은 과거 이벤트를 다시 전송하지 않습니다. 별도의 접두사를 사용해 [일회성 데이터 적재](./continuous-load-s3-one-time.md)를 실행합니다. |
| 일시 중지 후 파일 누락 | SQS 메시지 보존 기간을 확인하고, 필요한 경우 누락된 파일을 별도로 소급 적재합니다. |
| 읽기 실패 반복 | `ErrorMsg`와 태스크 오류를 확인합니다. 객체에 액세스할 수 있는지, 객체가 변경되지 않았는지, 형식이 호환되는지 확인합니다. |
| 중복 행 | 비즈니스 키와 대상 테이블 모델을 검토합니다. 전체 파일 이력에 걸친 중복 제거에 의존하지 않습니다. |

메시지 보존 기간을 충분히 길게 설정하고 객체가 변경되지 않으면서 계속 읽을 수 있도록 유지합니다. 대기 중인 메시지의 추정 개수, 최근 성공 시각 및 태스크 오류를 모니터링합니다. 작업 관리 방법은 [지속적 데이터 적재 개요](./continuous-load-overview.md) 및 [ALTER JOB](../../../../sql-manual/sql-statements/job/ALTER-JOB.md)을 참조합니다.
