---
{
    "title": "Meta Service 구성",
    "language": "ko",
    "description": "컴퓨팅과 스토리지가 분리된 모드에서 사용하는 Meta Service 구성 옵션의 유형, 기본값, 런타임 변경 가능 여부, 동작에 미치는 영향을 설명합니다."
}
---

이 페이지에서는 Meta Service의 일부 구성 옵션을 설명합니다. 이 옵션은 `doris_cloud.conf`에서 설정합니다. FE의 `fe.conf`나 BE의 `be.conf`에는 설정하지 않습니다.

## 트랜잭션 관리 {#transaction-management}

### `enable_get_prepare_txn_by_coordinator_by_running_key` {#enable_get_prepare_txn_by_coordinator_by_running_key}

| 항목 | 값 |
| --- | --- |
| 유형 | 불리언 |
| 기본값 | `true` |
| 런타임 변경 가능 여부 | 가능 |
| 버전 | 4.1.5에서 추가 |

Meta Service가 특정 코디네이터에 속한 준비 상태의 트랜잭션을 찾는 방식을 제어합니다. 기본적으로 실행 중인 트랜잭션의 인덱스를 먼저 스캔한 뒤 해당 트랜잭션 정보를 조회하므로 전체 트랜잭션 레코드를 스캔할 필요가 없습니다. 트랜잭션 정보 레코드를 직접 스캔하려면 `false`로 설정합니다. 두 방식 모두 동일한 트랜잭션 선택 기준을 적용하며 동일한 결과를 반환합니다. 스캔 방식을 변경해야 하는 경우가 아니라면 기본값을 유지합니다.

이 옵션을 명시적으로 설정하려면 Meta Service의 `doris_cloud.conf`에 다음 내용을 추가합니다.

```properties
enable_get_prepare_txn_by_coordinator_by_running_key = true
```

## 객체 스토리지 {#object-storage}

### `s3_client_http_scheme` {#s3_client_http_scheme}

| 항목 | 값 |
| --- | --- |
| 유형 | 문자열 |
| 기본값 | `https` (`http`는 4.2.0 이전 버전의 기본값) |
| 런타임 변경 가능 여부 | 불가능 |
| 버전 | 4.2.0에서 기본값 변경 |

S3 엔드포인트에 스킴이 지정되어 있지 않을 때 Meta Service가 사용할 스킴을 설정합니다. 유효한 값은 `http`와 `https`입니다. 엔드포인트에 스킴이 명시되어 있으면 해당 스킴이 우선합니다. 업그레이드하기 전에 [FE](./fe-config.md#s3_client_http_scheme)와 [BE](./be-config.md#s3_client_http_scheme)의 해당 설정을 확인합니다.
