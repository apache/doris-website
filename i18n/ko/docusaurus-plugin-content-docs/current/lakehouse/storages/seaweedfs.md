---
{
    "title": "SeaweedFS | 스토리지",
    "language": "ko",
    "description": "이 문서에서는 다음 시나리오에서 SeaweedFS에 액세스하는 데 필요한 매개변수를 설명합니다.",
    "sidebar_label": "SeaweedFS"
}
---

# SeaweedFS {#seaweedfs}

이 문서에서는 [SeaweedFS](https://seaweedfs.com/)에 액세스하는 데 필요한 매개변수를 설명합니다. 이 매개변수는 다음 속성에 적용됩니다.

- Catalog 속성
- 테이블 반환 함수 속성
- Broker Load 속성
- 내보내기 속성
- Outfile 속성

**Doris는 S3 클라이언트를 사용해 S3 호환 프로토콜로 SeaweedFS에 액세스합니다.** 이 문서에서는 SeaweedFS의 일반 S3 버킷을 다룹니다. SeaweedFS의 S3 테이블 버킷에 저장된 Iceberg 테이블을 사용하는 경우(동일한 `weed` 프로세스에서 REST Catalog와 S3를 제공), [SeaweedFS 연동](../best-practices/doris-seaweedfs.md)을 참조하세요.

## `weed mini`로 빠르게 시작하기 {#quick-start-with-weed-mini}

`weed mini`는 단일 프로세스에서 SeaweedFS S3 엔드포인트를 실행하고, 환경 변수를 바탕으로 인증 정보를 설정하고 버킷을 미리 생성합니다.

```bash
AWS_ACCESS_KEY_ID=admin \
AWS_SECRET_ACCESS_KEY=secret \
S3_BUCKET=my-bucket \
weed mini -dir=/data
```

실행 후에는 `http://localhost:8333`에서 S3 엔드포인트에 접속할 수 있습니다. `my-bucket`은 이미 생성되어 있으며, `admin` / `secret`을 인증 정보로 사용할 수 있습니다. Docker, 사용자 지정 포트, 여러 버킷 및 리버스 프록시 옵션은 [`weed mini`로 빠르게 시작하기](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini)를 참조하세요.

## 매개변수 개요 {#parameter-overview}

SeaweedFS에는 S3 호환 프로토콜로 액세스하므로 AWS S3와 동일한 `s3.*` 속성을 사용합니다.

| 속성 이름 | 설명 | 기본값 | 필수 여부 |
| --- | --- | --- | --- |
| s3.endpoint | SeaweedFS S3 게이트웨이 엔드포인트입니다. 예를 들어 `http://seaweedfs.example.com:8333`을 사용할 수 있습니다. | | 예 |
| s3.access_key | SeaweedFS S3 IAM 구성에 설정된 액세스 키입니다. | | 예 |
| s3.secret_key | `s3.access_key`와 함께 사용하는 시크릿 키입니다. | | 예 |
| s3.region | 리전입니다. SeaweedFS는 이 값을 검증하지 않습니다. AWS S3 SDK에서는 `us-east-1`과 같은 값을 지정해야 합니다. | | 예 |
| use_path_style | `true`로 설정하세요. SeaweedFS는 `http://<endpoint>/<bucket>/<key>` 형식의 주소로 객체를 제공합니다. | FALSE | 아니요 |
| s3.connection.maximum | SeaweedFS S3 게이트웨이에 대한 최대 연결 수입니다. | 50 | 아니요 |
| s3.connection.request.timeout | 요청 타임아웃(밀리초)입니다. | 3000 | 아니요 |
| s3.connection.timeout | 연결 설정 타임아웃(밀리초)입니다. | 1000 | 아니요 |

### 경로 스타일로 액세스하기 {#using-path-style-access}

SeaweedFS는 경로 스타일 주소(`http://<endpoint>/<bucket>/<key>`)를 사용하며 버킷별 DNS 하위 도메인을 할당하지 않습니다. 따라서 모든 연결에 `use_path_style = true`를 설정하세요.

## 구성 예시 {#example-configuration}

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "http://seaweedfs.example.com:8333",
"s3.region" = "us-east-1",
"use_path_style" = "true"
```

## 사용 권장 사항 {#usage-recommendations}

* `use_path_style = true`를 설정하세요. SeaweedFS는 버킷별 DNS 하위 도메인을 사용하지 않습니다.
* `s3.region`은 AWS S3 SDK의 필수 항목입니다. SeaweedFS는 이 값을 사용하지 않으므로 비어 있지 않은 값이면 무엇이든 지정할 수 있습니다.
* HTTPS를 사용하려면 리버스 프록시에서 TLS를 종료하고, S3 서명 검증이 정상적으로 이루어지도록 `weed`를 `-s3.externalUrl=https://<proxy>` 옵션과 함께 시작하세요.
* SeaweedFS의 S3 테이블 버킷에 있는 Iceberg 테이블에 대해서는 [SeaweedFS 연동](../best-practices/doris-seaweedfs.md)을 참조하세요.
