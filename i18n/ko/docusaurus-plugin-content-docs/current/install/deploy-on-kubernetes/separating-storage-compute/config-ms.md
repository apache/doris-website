---
{
    "title": "MetaService 구성",
    "language": "ko",
    "description": "메타데이터 관리 구성 요소인 MetaService를 구성하는 방법을 자세히 설명합니다. FoundationDB 접속, 이미지, 컴퓨팅 리소스, 시작 매개변수, 서비스 프로브 타임아웃을 구성하는 방법을 다룹니다.",
    "keywords": ["Doris", "스토리지·컴퓨팅 분리", "Kubernetes", "MetaService", "FoundationDB", "메타데이터", "구성"]
}
---

FDB 접속을 구성하기 전에 MetaService 빌드에 FDB 서버의 버전 계열과 호환되는 클라이언트가 포함되어 있는지 확인하세요. Operator 클라이언트를 설치해도 MetaService는 업데이트되지 않습니다. 버전을 고정해 설치하는 방법과 호환성 옵션은 [FoundationDB 배포](install-fdb.md)를 참고하세요. 개별 Doris 클러스터를 삭제할 때는 공유 FDB를 유지하세요.

## 이 장에서 다루는 내용 {#what-you-will-learn-in-this-chapter}

- MetaService가 FoundationDB에 접속하는 데 사용할 연결 정보 구성
- MetaService 이미지 버전 지정
- MetaService에 적절한 컴퓨팅 리소스 할당
- ConfigMap을 통한 MetaService 시작 매개변수 사용자 지정
- MetaService의 라이브니스 프로브 타임아웃 및 시작 타임아웃 설정

## 개요 {#overview}

MetaService는 Doris의 스토리지·컴퓨팅 분리형 클러스터에서 메타데이터를 관리하는 구성 요소입니다. 외부 노출 없이 클러스터 내부에서만 사용됩니다. 무상태 서비스이며 일반적으로 액티브-스탠바이 모드로 배포합니다. 이 장에서는 `DorisDisaggregatedCluster` 리소스에서 MetaService를 구성하는 방법을 설명합니다.

전체 구성 항목은 다음과 같습니다.

| 구성 항목 | 구성 필드 | 필수 여부 | 적용 상황 |
|----------|----------|----------|----------|
| FoundationDB 연결 | `fdb.configMapNamespaceName` 또는 `fdb.address` | 필수 | 모든 배포 환경 |
| 이미지 사용자 지정 | `image` | 선택 | 배포 예시의 이미지 버전이 요구 사항에 맞지 않을 때 |
| 컴퓨팅 리소스 할당 | `requests` / `limits` | 선택 | CPU 및 메모리 사용량을 제한해야 할 때 |
| 시작 매개변수 사용자 지정 | `configMaps` | 선택 | 기본 시작 매개변수를 수정해야 할 때 |
| 라이브니스 프로브 타임아웃 | `liveTimeout` | 선택 | 기본값인 180초가 요구 사항에 맞지 않을 때 |
| 시작 타임아웃 | `startTimeout` | 선택 | 기본값인 300초가 요구 사항에 맞지 않을 때 |

## 1. FoundationDB 연결 {#1-connect-to-foundationdb}

MetaService는 FoundationDB에 메타데이터를 저장하므로 FoundationDB 접속 정보를 구성해야 합니다. FoundationDB 배포 방식에 따라 두 가지 구성 방법이 있습니다.

| FoundationDB 배포 방식 | 권장 구성 방법 | 구성 필드 |
|----------------------|--------------|----------|
| `fdb-kubernetes-operator`를 통해 Kubernetes에 배포 | Operator가 자동으로 생성한 ConfigMap 참조 | `fdb.configMapNamespaceName` |
| 물리 머신에 직접 배포 | 접속 주소 직접 지정 | `fdb.address` |

### 방법 1. ConfigMap을 통해 접속 정보 구성 {#method-1-configure-access-information-through-a-configmap}

FoundationDB 클러스터를 `fdb-kubernetes-operator`로 배포한 경우 Operator가 자동으로 생성한 ConfigMap을 그대로 사용할 수 있습니다. 이 ConfigMap에는 FoundationDB 접속 주소가 들어 있습니다.

```yaml
spec:
  metaService:
    fdb:
      configMapNamespaceName:
        name: ${foundationdbConfigMapName}
        namespace: ${namespace}
```

매개변수 설명

- `${foundationdbConfigMapName}`에 ConfigMap 이름을 지정합니다.
- `${namespace}`에 FoundationDB가 배포된 네임스페이스를 지정합니다.

`fdb-kubernetes-operator`가 생성한 ConfigMap을 찾으려면 FoundationDB 배포 장의 [FoundationDB 접속 정보가 담긴 ConfigMap 가져오기](install-fdb.md#get-the-configmap-that-contains-foundationdb-access-information)를 참고하세요.

### 방법 2. 접속 주소 직접 구성 {#method-2-configure-the-access-address-directly}

FoundationDB를 물리 머신에 배포한 경우 MetaService 구성에 접속 주소를 직접 지정할 수 있습니다.

```yaml
spec:
  metaService:
    fdb:
      address: ${fdbEndpoint}
```

매개변수 설명

- `${fdbEndpoint}`에는 FoundationDB 연결 문자열을 지정합니다. 형식은 `<description>:<ID>@<IP>:<port>[,<IP>:<port>...]`입니다.

연결 문자열을 가져오는 방법과 네트워크 및 버전 요구 사항은 [기존 FoundationDB 사용](install-doris-cluster.md#use-existing-fdb)을 참고하세요. 물리 머신에 FoundationDB를 배포하는 절차는 [스토리지·컴퓨팅 분리형 클러스터 수동 배포](../../deploy-manually/separating-storage-compute-deploy-manually)를 참고하세요.

## 2. 이미지 사용자 지정 {#2-customize-the-image}

배포 예시에서 MetaService에 지정한 이미지가 최신 버전이 아닐 수 있습니다. 이미지 버전을 지정하려면 다음 형식을 사용하세요.

```yaml
spec:
  metaService:
    image: ${msImage}
```

매개변수 설명

- `${msImage}`에 배포할 MetaService 이미지를 지정합니다. Doris 공식 [MetaService 이미지](https://hub.docker.com/r/apache/doris)를 사용하세요. 이미지 태그에는 `ms` 접두사가 포함됩니다.

## 3. 컴퓨팅 리소스 할당 {#3-allocate-compute-resources}

Kubernetes의 리소스 제한을 사용해 MetaService에 적절한 CPU와 메모리를 할당하세요. 다음 예시는 MetaService의 리소스를 CPU 4코어와 메모리 4Gi로 제한합니다.

```yaml
spec:
  metaService:
    requests:
      cpu: 4
      memory: 4Gi
    limits:
      cpu: 4
      memory: 4Gi
```

[배포할 DorisDisaggregatedCluster 리소스](./install-doris-cluster.md#ddc-manifest)에 위 구성을 적용하세요.

## 4. 시작 구성 사용자 지정 {#4-customize-startup-configuration}

기본 시작 매개변수가 요구 사항에 맞지 않으면 ConfigMap을 통해 사용자 지정 시작 구성 파일을 마운트할 수 있습니다. Doris-Operator는 각 구성 요소의 시작 구성 파일을 ConfigMap으로 마운트하는 방식으로 사용자 지정을 지원합니다.

전체 흐름은 다음과 같습니다.

| 단계 | 설명 |
|------|------|
| 입력 | 사용자 지정 `doris_cloud.conf` 구성 파일 |
| 작업 | ConfigMap을 생성하고 `/etc/doris` 디렉터리에 마운트 |
| 결과 | MetaService가 사용자 지정 구성으로 시작 |

:::tip 팁
Doris-Operator가 MetaService 시작 구성의 FoundationDB 관련 설정을 자동으로 채웁니다. 시작 구성을 사용자 지정할 때 `fdb_cluster`는 설정하지 마세요.
:::

### 1단계. 사용자 지정 ConfigMap 생성 {#step-1-create-a-custom-configmap}

시작 구성 파일의 이름은 반드시 `doris_cloud.conf`여야 합니다. 다음은 구성 예시입니다.

```yaml
apiVersion: v1
data:
  doris_cloud.conf: |
    # // meta_service
    brpc_listen_port = 5000
    brpc_num_threads = -1
    brpc_idle_timeout_sec = 30
    http_token = <custom-http-token>

    # // doris txn config
    label_keep_max_second = 259200
    expired_txn_scan_key_nums = 1000

    # // logging
    log_dir = ./log/
    # info warn error
    log_level = info
    log_size_mb = 1024
    log_filenum_quota = 10
    log_immediate_flush = false
    # log_verbose_modules = *

    # //max stage num
    max_num_stages = 40
kind: ConfigMap
metadata:
  name: doris-metaservice
  namespace: default
```

### 2단계. 사용자 지정 시작 구성 마운트 {#step-2-mount-the-custom-startup-configuration}

`DorisDisaggregatedCluster` 리소스에서 `metaService.configMaps`를 통해 위 ConfigMap을 마운트하세요.

```yaml
spec:
  metaService:
    configMaps:
    - name: ${msConfigMapName}
      mountPath: /etc/doris
```

매개변수 설명

- `${msConfigMapName}`에 MetaService 시작 구성을 담은 ConfigMap의 이름을 지정합니다.
- `mountPath`에 지정할 마운트 지점은 반드시 `/etc/doris`여야 합니다.

배포할 [DorisDisaggregatedCluster 리소스](./install-doris-cluster.md#ddc-manifest)에 위 구성을 적용하세요.

### 관리 HTTP 토큰 사용자 지정 {#ms-http-token}

`http_token`은 MetaService 관리 HTTP API 요청을 인증하는 데 사용됩니다. 기본값은 `greedisgood9999`입니다. 예시의 `<custom-http-token>`을 원하는 값으로 바꾸고 `doris_cloud.conf`의 나머지 설정은 유지하세요. 파일을 ConfigMap의 `doris_cloud.conf` 키에 저장한 뒤 위와 같이 `spec.metaService.configMaps`를 통해 해당 ConfigMap을 참조하세요.

모든 MetaService 복제본에 같은 토큰을 적용하고 시작 구성을 로드하도록 각 복제본을 재시작하세요. API 클라이언트는 `token` 쿼리 매개변수로 해당 값을 전달해야 합니다. Doris Operator도 관리 HTTP 요청에 사용할 `http_token`을 참조된 MS ConfigMap에서 읽습니다. Pod 내부의 파일만 변경하면 Operator와 MetaService의 설정이 서로 어긋납니다.

FE와 BE의 메타데이터 RPC 구성에는 이 관리 HTTP 토큰이 필요하지 않습니다. `spec.authSecret`의 SQL 관리 인증 정보는 `http_token`과 별개입니다.

## 5. 서비스 프로브 타임아웃 구성 {#5-configure-service-probe-timeouts}

Doris Operator는 스토리지·컴퓨팅 분리형 클러스터의 서비스에 두 가지 타임아웃 매개변수를 제공합니다.

| 프로브 유형 | 구성 필드 | 기본값 | 적용 시점 | 작동 조건 |
|----------|----------|--------|----------|----------|
| 라이브니스 프로브 (LivenessProbe) | `liveTimeout` | 180초 | 서비스 실행 중 | 프로브 실패가 임곗값을 넘는 시간 동안 지속되면 서비스가 강제로 재시작됨 |
| 시작 타임아웃 | `startTimeout` | 300초 | 서비스 시작 중 | 시작에 걸린 시간이 임곗값을 넘으면 서비스가 강제로 재시작됨 |

### 라이브니스 프로브 타임아웃 설정 {#liveness-probe-timeout-configuration}

라이브니스 프로브는 서비스의 실행 상태를 모니터링합니다. 예를 들어 라이브니스 프로브 타임아웃을 30초로 설정하려면 다음과 같이 구성하세요.

```yaml
spec:
  metaService:
    liveTimeout: 30
```

### 시작 타임아웃 설정 {#startup-timeout-configuration}

시작 타임아웃은 서비스가 시작되는 데 너무 오래 걸리는 경우에 대비한 설정입니다. 예를 들어 시작 타임아웃을 120초로 설정하려면 다음과 같이 구성하세요.

```yaml
spec:
  metaService:
    startTimeout: 120
```
