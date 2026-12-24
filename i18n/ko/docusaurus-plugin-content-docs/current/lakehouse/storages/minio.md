---
{
    "title": "MinIO | 스토리지",
    "language": "ko",
    "description": "이 문서에서는 다음 시나리오에서 MinIO에 액세스하는 데 필요한 매개변수를 설명합니다.",
    "sidebar_label": "MinIO"
}
---

# MinIO {#minio}

이 문서에서는 다음 시나리오에서 MinIO에 액세스하는 데 필요한 매개변수를 설명합니다.

- Catalog 속성
- 테이블 반환 함수 속성
- Broker Load 속성
- Export 속성
- Outfile 속성

**Doris는 S3 클라이언트를 사용해 S3 호환 프로토콜로 MinIO에 액세스합니다.**

## 매개변수 개요 {#parameter-overview}

| 속성 이름 | 이전 이름 | 설명 | 기본값 | 필수 여부 |
| --- | --- | --- | --- | --- |
| minio.endpoint | s3.endpoint | MinIO에 액세스하는 데 사용하는 엔드포인트입니다. | | 예 |
| minio.access_key | s3.access_key | 인증에 사용하는 MinIO 액세스 키입니다. | | 예 |
| minio.secret_key | s3.secret_key | MinIO 액세스 키와 함께 사용하는 시크릿 키입니다. | | 예 |
| minio.connection.maximum | s3.connection.maximum | MinIO 서비스에 설정할 수 있는 S3 연결의 최대 개수입니다. | 50 | 아니요 |
| minio.connection.request.timeout | s3.connection.request.timeout | MinIO 서비스에 연결할 때 적용되는 S3 요청 제한 시간입니다. 단위는 밀리초입니다. | 3000 | 아니요 |
| minio.connection.timeout | s3.connection.timeout | MinIO 서비스와의 연결을 설정할 때 적용되는 S3 연결 제한 시간입니다. 단위는 밀리초입니다. | 1000 | 아니요 |
| minio.use_path_style | use_path_style | 경로 스타일 액세스를 사용할지 여부를 지정합니다. MinIO를 비롯한 AWS 이외의 S3 서비스와의 호환성을 위해 true로 설정하는 것이 좋습니다. | FALSE | 아니요 |

### 경로 스타일 액세스 사용 {#using-path-style-access}

MinIO는 기본적으로 호스트 스타일 액세스를 사용하며 경로 스타일 액세스도 지원합니다. `minio.use_path_style` 매개변수를 설정하여 액세스 방식을 전환할 수 있습니다.

- 호스트 스타일 액세스(기본값)는 `https://bucket.minio.example.com` 형식입니다.
- 경로 스타일 액세스(활성화 시)는 `https://minio.example.com/bucket` 형식입니다.

## 구성 예시 {#example-configuration}

```properties
"minio.access_key" = "your-access-key",
"minio.secret_key" = "your-secret-key",
"minio.endpoint" = "http://minio.example.com:9000"
```

3.1 이전 버전에서는 다음과 같이 구성합니다.

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "http://minio.example.com:9000"
```

## 권장 사항 {#usage-recommendations}

* MinIO 구성의 일관성과 명확성을 위해 구성 매개변수에 `minio.` 접두사를 사용하는 것이 좋습니다.
* 3.1 이전 버전에서는 이전 이름인 `s3.`를 접두사로 사용하세요.
* 동시성 요구 사항에 따라 연결 풀 매개변수를 조정하여 연결 …을 방지할 수 있습니다.
