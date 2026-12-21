---
{
    "title": "Huawei OBS",
    "language": "ko",
    "description": "이 문서에서는 다음 시나리오에서 Huawei Cloud OBS에 액세스하는 데 필요한 매개변수를 설명합니다."
}
---

이 문서에서는 다음 시나리오에서 Huawei Cloud OBS에 액세스하는 데 필요한 매개변수를 설명합니다.

- Catalog 속성
- 테이블 반환 함수 속성
- Broker Load 속성
- Export 속성
- Outfile 속성

**Doris는 S3 클라이언트를 사용해 S3 호환 프로토콜로 Huawei Cloud OBS에 액세스합니다.**

## 매개변수 개요 {#parameter-overview}

| 속성 이름 | 이전 이름 | 설명 | 기본값 | 필수 여부 |
| ---------------------------- | ------------------------ | ------------------------------------------------------------ | ------------- | -------- |
| obs.endpoint | s3.endpoint | Huawei Cloud OBS에 액세스할 때 사용할 OBS 엔드포인트를 지정합니다. | | 예 |
| obs.access_key | s3.access_key | 인증에 사용하는 OBS 액세스 키입니다. | | 예 |
| obs.secret_key | s3.secret_key | 인증 시 액세스 키와 함께 사용하는 OBS 비밀 키입니다. | | 예 |
| obs.region | s3.region | Huawei Cloud OBS의 리전을 지정합니다. | | 아니요 |
| obs.use_path_style | use_path_style | 경로 스타일 액세스를 사용할지 지정합니다. MinIO/Ceph와 같이 AWS 외의 S3 서비스와 호환되도록 true로 설정하는 것을 권장합니다. | FALSE | 아니요 |
| obs.connection.maximum | s3.connection.maximum | OBS 서비스에 대한 최대 연결 수입니다. | 50 | 아니요 |
| obs.connection.request.timeout | s3.connection.request.timeout | OBS 서비스에 연결할 때 적용되는 요청 제한 시간(밀리초)입니다. | 3000 | 아니요 |
| obs.connection.timeout | s3.connection.timeout | OBS 서비스와의 연결을 설정할 때 적용되는 연결 제한 시간(밀리초)입니다. | 1000 | 아니요 |

> 3.1 이전 버전에서는 이전 이름을 사용하세요.

## 구성 예시 {#example-configuration}

```properties
"obs.access_key" = "your-access-key",
"obs.secret_key" = "your-secret-key",
"obs.endpoint" = "obs.cn-north-4.myhuaweicloud.com",
"obs.region" = "cn-north-4"
```

3.1 이전 버전의 구성 예시는 다음과 같습니다.

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "obs.cn-north-4.myhuaweicloud.com",
"s3.region" = "cn-north-4",
```

## 사용 권장 사항 {#usage-recommendations}

* Huawei Cloud OBS와의 일관성을 유지하고 구성을 명확히 하려면 구성 매개변수에 `obs.` 접두사를 사용하는 것이 좋습니다.
* 3.1 이전 버전에서는 `s3.` 접두사가 붙은 이전 이름을 사용하세요.
* 액세스 정확도와 성능을 높이려면 `obs.region`을 설정하는 것이 좋습니다.
* 연결이 차단되지 않도록 동시 처리 요구 사항에 맞춰 연결 풀 매개변수를 조정할 수 있습니다.
