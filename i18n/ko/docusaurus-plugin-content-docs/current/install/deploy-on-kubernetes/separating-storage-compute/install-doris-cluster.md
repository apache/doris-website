---
{
    "title": "완전한 Doris 컴퓨팅·스토리지 분리형 클러스터 배포",
    "language": "ko",
    "description": "Kubernetes에서 데이터를 읽고 쓸 수 있는 Doris 컴퓨팅·스토리지 분리형 테스트 클러스터를 처음부터 배포합니다. 단일 복제본 FoundationDB와 Doris Operator를 배포하고, FE 1개, MS 1개, 컴퓨팅 그룹 1개로 구성된 DorisDisaggregatedCluster를 생성합니다. 기존 객체 스토리지에 Storage Vault를 생성한 다음 읽기와 쓰기를 검증합니다.",
    "keywords": ["Doris", "컴퓨팅·스토리지 분리", "Kubernetes", "클러스터 배포", "FoundationDB", "Doris Operator", "Storage Vault", "DorisDisaggregatedCluster"]
}
---

이 문서는 Kubernetes에서 Doris 컴퓨팅·스토리지 분리형 클러스터를 처음 배포하는 사용자를 대상으로 합니다. 다음 5단계를 순서대로 완료하면 데이터를 읽고 쓸 수 있는 테스트 클러스터를 사용할 수 있습니다.

1. 메타데이터를 저장할 단일 복제본 FoundationDB(FDB)를 Kubernetes에 배포합니다.
2. Doris Operator를 배포합니다.
3. FE 1개, MetaService(MS) 1개, 컴퓨팅 그룹 1개(BE 1개)로 구성된 컴퓨팅·스토리지 분리형 클러스터를 배포합니다.
4. 준비한 객체 스토리지에 Storage Vault를 생성합니다.
5. 테이블을 생성하고 데이터를 쓴 뒤 쿼리하여 클러스터의 전체 읽기 및 쓰기 경로를 검증합니다.

## 배포 결과 {#deployment-outcome}

| 구성 요소 | 네임스페이스 | 설명 |
| --- | --- | --- |
| FoundationDB | `fdb-system` | 메타데이터를 저장하는 단일 복제본 클러스터 1개(Pod 4개). 개발 및 테스트 전용 |
| Doris Operator | `doris` | Doris 클러스터를 관리하는 Pod 1개 |
| MetaService (MS) | `doris` | FoundationDB에서 메타데이터를 읽고 쓰는 서비스 Pod 1개 |
| FE | `doris` | SQL 구문 분석과 쿼리 조정을 담당하는 Pod 1개. 메타데이터는 PVC에 저장 |
| 컴퓨팅 그룹 `cg1` | `doris` | 쿼리와 데이터 적재를 실행하는 BE 1개. 로컬 디스크는 캐시로만 사용 |
| Storage Vault `s3_vault` | - | 사용자가 제공한 객체 스토리지를 가리키며, 테이블 데이터는 해당 스토리지에 기록됨 |

## 시작하기 전에 {#before-you-start}

1. 1~5번 [배포 전 점검 항목](../doris-operator/preparation.mdx)을 완료하세요. 이 튜토리얼에 나오는 모든 Pod의 리소스 요청량을 합하면 약 11 CPU / 16.25Gi입니다.
2. [객체 스토리지 준비](../doris-operator/preparation.mdx#object-storage)에 따라 엔드포인트, 리전, 버킷, 데이터 경로 접두사, Access Key / Secret Key, 공급자 정보를 수집하고, Kubernetes 노드에서 엔드포인트에 접속할 수 있는지 확인하세요. **객체 스토리지는 필수입니다.** Storage Vault가 없어도 클러스터를 시작할 수 있지만, 테이블을 생성하거나 데이터를 쓸 수는 없습니다.
3. FoundationDB에서 사용할 StorageClass를 정하세요. `kubectl get storageclass`를 실행하면 사용 가능한 StorageClass 목록을 확인할 수 있습니다. 프로덕션 환경에서는 SSD 기반 스토리지를 사용하세요.

이 문서에서는 다음 버전을 예로 사용합니다.

| 구성 요소 | 버전 | 설명 |
| --- | --- | --- |
| Doris Operator | 26.0.1 | 이미지 `apache/doris:operator-26.0.1` |
| Doris FE, MS, BE | 4.1.5 | 세 구성 요소 모두 같은 버전을 사용해야 합니다. MS 이미지에는 FoundationDB 7.1 및 7.3 클라이언트가 포함되어 있습니다. |
| FoundationDB Operator | v2.35.0 | 이미지 `velodb/fdb-kubernetes-operator:v2.35.0` |
| FoundationDB | 7.3.69 | 이미지 `velodb/fdb-kubernetes-monitor:7.3.69` |

:::info FoundationDB 배포 파일의 출처
1단계에서 사용하는 FDB CRD, FDB Operator 매니페스트, 클러스터 예제, 이미지는 VeloDB에서 게시합니다. 다운로드할 때마다 같은 파일을 받도록 다운로드 URL은 커밋 `d062b417991432f511bf907ba8649bf919ebc17d`로 고정되어 있습니다. 이 커밋은 [velodb/fdb-kubernetes-operator](https://github.com/velodb/fdb-kubernetes-operator) 저장소에 있습니다. Apache Doris에서 게시한 아티팩트만 사용할 수 있다면 [기존 FoundationDB 사용](#use-existing-fdb) 절차를 따르세요.
:::

## 1단계: FoundationDB 배포 {#step-1-deploy-foundationdb}

컴퓨팅·스토리지 분리형 클러스터는 메타데이터를 FoundationDB에 저장하므로, Doris를 배포하기 전에 사용 가능한 FoundationDB가 필요합니다. 기존 인프라에 맞는 배포 방식을 선택하세요.

| 배포 방식 | 적용 상황 | 작업 |
| --- | --- | --- |
| Kubernetes에 배포 | 개발 및 테스트 환경이거나 Kubernetes에서 FDB를 관리하려는 경우 | 이 단계의 1~5번 절차를 따릅니다. |
| 기존 FDB 사용 또는 머신에 FDB 배포 | 이미 FDB 클러스터가 있거나 FDB를 Kubernetes와 독립적으로 실행해야 하는 경우 | [기존 FoundationDB 사용](#use-existing-fdb)을 참고한 뒤 2단계로 이동합니다. |

이 단계에서는 단일 복제본 FDB 클러스터를 예로 사용합니다. 사이드카를 포함한 총 리소스 요청량은 4.4 CPU / 5Gi이며, 10Gi PVC 두 개가 필요합니다. **프로덕션 환경에는 적합하지 않습니다.** 이중 복제 구성, 리소스 계획, FDB 7.1 옵션, 프라이빗 레지스트리 및 추가 문제 해결 방법은 [FoundationDB 배포](install-fdb.md)를 참고하세요.

### 1. 배포 파일 다운로드 {#1-download-the-deployment-files}

```shell
FDB_REF=d062b417991432f511bf907ba8649bf919ebc17d
FDB_CRDS=https://raw.githubusercontent.com/velodb/fdb-kubernetes-operator/${FDB_REF}/config/crd/bases
FDB_ASSETS=https://raw.githubusercontent.com/velodb/fdb-kubernetes-operator/${FDB_REF}/config/samples/velodb
mkdir -p fdb-install && cd fdb-install
for resource in clusters backups restores; do
  curl -fsSL "${FDB_CRDS}/apps.foundationdb.org_foundationdb${resource}.yaml" -o "fdb-${resource}-crd.yaml"
done
curl -fsSL "${FDB_ASSETS}/operator.yaml" -o fdb-operator.yaml
curl -fsSL "${FDB_ASSETS}/monitor-rbac.yaml" -o fdb-monitor-rbac.yaml
curl -fsSL "${FDB_ASSETS}/cluster-single.yaml" -o fdb-cluster.yaml
ls
```

예상 출력:

```text
fdb-backups-crd.yaml
fdb-cluster.yaml
fdb-clusters-crd.yaml
fdb-monitor-rbac.yaml
fdb-operator.yaml
fdb-restores-crd.yaml
```

### 2. CRD, FDB Operator 및 Monitor RBAC 설치 {#2-install-the-crds-fdb-operator-and-monitor-rbac}

클러스터에 FDB CRD 또는 FDB Operator가 이미 있다면 [FoundationDB 배포](install-fdb.md)에 따라 재사용할 수 있는지 확인하세요. 다른 팀이 사용 중인 CRD를 덮어쓰지 마세요. 새 환경에서는 다음 명령을 실행하세요.

```shell
kubectl create namespace fdb-system --dry-run=client -o yaml | kubectl apply -f -
kubectl apply --server-side -f fdb-clusters-crd.yaml -f fdb-backups-crd.yaml -f fdb-restores-crd.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/foundationdbclusters.apps.foundationdb.org \
  crd/foundationdbbackups.apps.foundationdb.org \
  crd/foundationdbrestores.apps.foundationdb.org
kubectl -n fdb-system apply -f fdb-operator.yaml
kubectl -n fdb-system rollout status deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
kubectl -n fdb-system apply -f fdb-monitor-rbac.yaml
```

예상 출력:

```text
namespace/fdb-system created
customresourcedefinition.apiextensions.k8s.io/foundationdbclusters.apps.foundationdb.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/foundationdbbackups.apps.foundationdb.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/foundationdbrestores.apps.foundationdb.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/foundationdbclusters.apps.foundationdb.org condition met
customresourcedefinition.apiextensions.k8s.io/foundationdbbackups.apps.foundationdb.org condition met
customresourcedefinition.apiextensions.k8s.io/foundationdbrestores.apps.foundationdb.org condition met
serviceaccount/fdb-kubernetes-operator-controller-manager created
clusterrole.rbac.authorization.k8s.io/fdb-kubernetes-operator-manager-role created
rolebinding.rbac.authorization.k8s.io/fdb-kubernetes-operator-manager-rolebinding created
deployment.apps/fdb-kubernetes-operator-controller-manager created
deployment "fdb-kubernetes-operator-controller-manager" successfully rolled out
serviceaccount/fdb-monitor created
role.rbac.authorization.k8s.io/fdb-monitor created
rolebinding.rbac.authorization.k8s.io/fdb-monitor created
```

FDB Operator는 `fdb-system` 네임스페이스의 FDB 클러스터만 관리합니다. 이 명령은 반복해서 실행할 수 있습니다. 다시 실행하면 출력의 `created`가 `unchanged`로 바뀝니다.

### 3. FoundationDB 클러스터 생성 {#3-create-the-foundationdb-cluster}

`fdb-cluster.yaml`의 StorageClass 자리 표시자를 실제로 사용하는 StorageClass로 바꾸세요. 다음 예제에서는 `standard`를 사용하므로, 환경에 맞는 StorageClass로 바꾸세요.

```shell
STORAGE_CLASS=standard
sed -i.bak "s/REPLACE_WITH_SSD_STORAGE_CLASS/${STORAGE_CLASS}/g" fdb-cluster.yaml
grep -n "storageClassName" fdb-cluster.yaml
```

예상 출력(두 곳 모두 바뀜):

```text
103:          storageClassName: standard
156:          storageClassName: standard
```

FDB 클러스터를 생성합니다.

```shell
kubectl -n fdb-system apply -f fdb-cluster.yaml
```

예상 출력:

```text
foundationdbcluster.apps.foundationdb.org/fdb-single created
```

### 4. FoundationDB가 준비될 때까지 대기 {#4-wait-for-foundationdb-to-become-ready}

```shell
kubectl -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl -n fdb-system get fdb fdb-single
kubectl -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
```

예상 출력:

```text
foundationdbcluster.apps.foundationdb.org/fdb-single condition met
NAME         GENERATION   RECONCILED   AVAILABLE   FULLREPLICATION   VERSION   AGE
fdb-single   1            1            true        true              7.3.69    2m28s
configured=true available=true fullReplication=true generation=1 reconciled=1
```

`configured`, `available`, `fullReplication`이 모두 `true`이고 `reconciled`가 `generation`과 같으면 FDB가 준비된 상태입니다. Pod가 실행 중이라는 사실만으로는 FDB의 가용성을 판단할 수 없습니다. FDB 이미지 가져오기가 끝나면 일반적으로 3분 이내에 클러스터가 준비됩니다.

Pod와 PVC를 확인합니다.

```shell
kubectl -n fdb-system get pods,pvc
```

예상 출력:

```text
NAME                                                              READY   STATUS    RESTARTS   AGE
pod/fdb-kubernetes-operator-controller-manager-658c6b44d5-ckcdd   1/1     Running   0          3m3s
pod/fdb-single-log-57659                                          2/2     Running   0          2m29s
pod/fdb-single-stateless-17701                                    2/2     Running   0          2m29s
pod/fdb-single-stateless-42431                                    2/2     Running   0          2m29s
pod/fdb-single-storage-92513                                      2/2     Running   0          2m29s

NAME                                                  STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/fdb-single-log-57659-data       Bound    pvc-cac044d8-9dce-421e-8c8f-a24f7d4981b5   10Gi       RWO            standard       <unset>                 2m29s
persistentvolumeclaim/fdb-single-storage-92513-data   Bound    pvc-6b13224b-1ea5-43e3-91ce-40cad1c9530a   10Gi       RWO            standard       <unset>                 2m29s
```

FDB가 오랫동안 준비되지 않으면 이벤트와 FDB Operator 로그를 확인하세요.

```shell
kubectl -n fdb-system get events --sort-by=.lastTimestamp
kubectl -n fdb-system logs deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

일반적인 원인으로는 잘못된 StorageClass로 인한 PVC 생성 실패, 노드 리소스 부족, `fsGroup: 4059`에 쓰기 권한이 없는 볼륨이 있습니다. 추가 문제 해결 방법은 [FoundationDB 배포](install-fdb.md#private-registries-and-troubleshooting)를 참고하세요.

### 5. 연결 정보 확인 {#5-check-the-connection-information}

FDB Operator는 `fdb-single-config`라는 ConfigMap을 `fdb-system`에 생성합니다. 이 ConfigMap의 `cluster-file` 값이 FDB 연결 문자열입니다.

```shell
kubectl -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

출력은 다음과 비슷합니다.

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

연결 문자열 형식은 `<description>:<ID>@<address>:<port>`입니다. 3단계의 Doris 클러스터는 이 ConfigMap(네임스페이스 `fdb-system`, 이름 `fdb-single-config`)을 `spec.metaService.fdb.configMapNamespaceName`을 통해 참조합니다. Doris Operator는 `cluster-file`을 읽어 MS를 생성할 때 전달하므로, ConfigMap에 `cluster-file`이 표시된 후에 Doris 클러스터를 배포하세요.

### 기존 FoundationDB 사용 {#use-existing-fdb}

FDB 클러스터가 이미 있거나 [컴퓨팅·스토리지 분리형 클러스터 수동 배포](../../deploy-manually/separating-storage-compute-deploy-manually.md)에 따라 머신에 FDB를 배포했다면, 이 단계의 1~5번 절차를 건너뛰세요.

1. 아무 FDB 노드에서나 연결 문자열을 확인하세요. 공식 FDB 패키지를 사용했다면 연결 문자열은 `/etc/foundationdb/fdb.cluster`에 있습니다. Doris에서 제공하는 `fdb_ctl.sh` 스크립트를 사용했다면 FDB 설치 디렉터리의 `conf/fdb.cluster`에 있습니다.

   ```shell
   cat /etc/foundationdb/fdb.cluster
   ```

   연결 문자열 형식은 `<description>:<ID>@<IP>:<port>[,<IP>:<port>...]`입니다. 예를 들면 `doris_fdb:ra7eOp7x@192.168.1.10:4500,192.168.1.11:4500,192.168.1.12:4500`과 같습니다.

2. 3단계의 YAML에서 `configMapNamespaceName` 섹션(상위 필드는 `spec.metaService.fdb`)을 `address`로 바꾸세요.

   ```yaml
   spec:
     metaService:
       fdb:
         address: "doris_fdb:ra7eOp7x@192.168.1.10:4500,192.168.1.11:4500,192.168.1.12:4500"
   ```

3. MS를 실행하는 Kubernetes 노드에서 연결 문자열의 모든 주소와 포트에 접속할 수 있는지, FDB 서버 버전이 7.1 또는 7.3인지 확인하세요. Doris 4.1.5의 MS 이미지에는 두 계열의 클라이언트가 모두 포함되어 있습니다.

## 2단계: Doris Operator 배포 {#step-2-deploy-doris-operator}

이 단계에서는 Doris Operator 26.0.1을 예로 들어 설치 방법을 설명합니다. `fdb-system`에는 FDB 리소스가 있고, `doris`에는 Doris Operator와 Doris 클러스터가 있습니다. Doris Operator의 ClusterRole에는 모든 네임스페이스에서 ConfigMap을 읽을 수 있는 권한이 있으므로, Operator는 다른 네임스페이스인 `fdb-system`에 있는 FDB 연결 정보를 읽을 수 있습니다.

### 1. CRD 설치 {#1-install-the-crds}

```shell
DORIS_OPERATOR_VERSION=26.0.1
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

예상 출력:

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

`crds.yaml`에는 컴퓨팅·스토리지 통합형과 컴퓨팅·스토리지 분리형의 CRD가 모두 포함되어 있습니다. 이미 컴퓨팅·스토리지 통합형 클러스터를 배포한 경우에도 이 명령을 오류 없이 다시 실행할 수 있습니다.

### 2. Operator 배포 {#2-deploy-the-operator}

컴퓨팅·스토리지 분리형 배포 매니페스트를 다운로드하고 이미지를 `apache/doris:operator-26.0.1`로 고정합니다.

```shell
curl -fsSL -o doris-operator.yaml \
  https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/disaggregated-operator.yaml
sed -i.bak "s#apache/doris:operator-latest#apache/doris:operator-${DORIS_OPERATOR_VERSION}#" doris-operator.yaml
grep 'image:' doris-operator.yaml
kubectl apply -f doris-operator.yaml
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
```

예상 출력:

```text
          image: apache/doris:operator-26.0.1
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
validatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-validate-webhook created
mutatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-mutate-webhook created
secret/doris-operator-secret-cert created
service/doris-operator-service created
deployment.apps/doris-operator created
deployment "doris-operator" successfully rolled out
```

컴퓨팅·스토리지 통합형에서 사용하는 `operator.yaml`의 권한에 더해, `disaggregated-operator.yaml`은 컴퓨팅·스토리지 분리형 컨트롤러에 필요한 Pod `update` 및 `delete` 권한과 `pods/exec` 권한을 부여합니다. 이미 컴퓨팅·스토리지 통합형 튜토리얼에 따라 Operator를 설치했다면 이 명령의 출력에 `configured`와 `unchanged`가 표시됩니다. 이름이 같은 기존 리소스는 그 자리에서 업데이트되며, Operator는 재시작되지 않고 이미 배포된 컴퓨팅·스토리지 통합형 클러스터에도 영향이 없습니다. 자세한 내용은 [한 클러스터에서 두 모드 모두 실행](../integrated-storage-compute/install-doris-operator.md#run-both-modes)을 참고하세요.

## 3단계: 컴퓨팅·스토리지 분리형 클러스터 배포 {#step-3-deploy-the-compute-storage-decoupled-cluster}

### 1. DorisDisaggregatedCluster 리소스 작성 {#ddc-manifest}

다음 내용을 `ddc-sample.yaml`로 저장하세요.

```yaml
apiVersion: disaggregated.cluster.doris.com/v1
kind: DorisDisaggregatedCluster
metadata:
  name: test-disaggregated-cluster
  namespace: doris
spec:
  metaService:
    image: apache/doris:ms-4.1.5
    replicas: 1
    requests:
      cpu: 1
      memory: 1Gi
    limits:
      cpu: 2
      memory: 2Gi
    fdb:
      configMapNamespaceName:
        name: fdb-single-config
        namespace: fdb-system
  feSpec:
    image: apache/doris:fe-4.1.5
    replicas: 1
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 10Gi
    persistentVolumes:
    - logNotStore: true
      persistentVolumeClaimSpec:
        # Without storageClassName, the default StorageClass of the cluster is used
        # storageClassName: <your-storageclass>
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 10Gi
  computeGroups:
  - uniqueId: cg1
    image: apache/doris:be-4.1.5
    replicas: 1
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 8Gi
```

주요 필드는 다음과 같습니다.

| 필드 | 예제 값 | 설명 |
| --- | --- | --- |
| `metadata.namespace` | `doris` | Doris Operator와 같은 네임스페이스입니다. 이 튜토리얼의 이후 모든 명령에는 `-n doris`를 사용합니다. |
| `metaService.image`, `feSpec.image`, `computeGroups[].image` | `apache/doris:ms-4.1.5`, `fe-4.1.5`, `be-4.1.5` | MS, FE, BE는 같은 버전을 사용해야 합니다. |
| `metaService.fdb.configMapNamespaceName` | `fdb-system` / `fdb-single-config` | 1단계에서 생성한 FDB 연결 정보입니다. 기존 FDB를 사용하려면 대신 `address`를 사용하세요. [기존 FoundationDB 사용](#use-existing-fdb)을 참고하세요. |
| `feSpec.replicas` | 1 | FE Follower 수는 `electionNumber`로 설정하며, 기본값은 1입니다. 배포 후에는 이 값을 변경할 수 없습니다. 프로덕션 환경에서는 배포 전에 Follower 수를 계획하세요. [FE 구성](config-fe.md#configure-the-number-of-follower-nodes)을 참고하세요. |
| `feSpec.persistentVolumes` | 10Gi, `logNotStore: true` | FE 메타데이터 디렉터리용 PVC를 생성합니다. 로그는 PVC에 기록되지 않습니다. 영구 스토리지를 사용하지 않으면 FE가 다시 생성될 때 메타데이터가 손실됩니다. |
| `computeGroups[].uniqueId` | `cg1` | 컴퓨팅 그룹 이름입니다. 배포 후 변경할 수 없으며 `[a-zA-Z][0-9a-zA-Z_]+` 패턴과 일치해야 합니다. |
| `computeGroups[].replicas` | 1 | 컴퓨팅 그룹에 속한 BE 수입니다. BE의 로컬 디스크는 데이터 캐시로만 사용됩니다. 이 예제에서는 캐시를 영구 저장하지 않으므로 BE가 다시 생성되면 캐시를 다시 채워야 합니다. |
| `requests` / `limits` | FE: 2 CPU / 4Gi, 최대 4 CPU / 10Gi<br />MS: 1 CPU / 1Gi, 최대 2 CPU / 2Gi<br />BE: 2 CPU / 4Gi, 최대 4 CPU / 8Gi | 기능 테스트용 리소스 설정입니다. FE 이미지의 JVM 최대 힙 크기 기본값이 8 GB이므로 FE 메모리 한도를 10Gi로 설정합니다. |

### 2. 클러스터를 배포하고 준비될 때까지 대기 {#2-deploy-and-wait-for-the-cluster-to-become-ready}

```shell
kubectl -n doris apply -f ddc-sample.yaml
kubectl -n doris wait --for=jsonpath='{.status.clusterHealth.health}'=green \
  ddc/test-disaggregated-cluster --timeout=900s
kubectl -n doris wait --for=jsonpath='{.status.clusterHealth.cgFullAvailableCount}'=1 \
  ddc/test-disaggregated-cluster --timeout=900s
kubectl -n doris get ddc test-disaggregated-cluster
```

예상 출력:

```text
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster created
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster condition met
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster condition met
NAME                         CLUSTERHEALTH   MSPHASE   FEPHASE   CGCOUNT   CGAVAILABLECOUNT   CGFULLAVAILABLECOUNT
test-disaggregated-cluster   green           Ready     Ready     1         1                  1
```

Operator는 MS, FE, 컴퓨팅 그룹 순서로 생성합니다. 이미지 가져오기가 끝나면 일반적으로 2분 이내에 클러스터가 준비됩니다. 각 열의 의미는 다음과 같습니다.

| 열 | 의미 |
| --- | --- |
| `CLUSTERHEALTH` | 클러스터의 전체 상태입니다. 상태가 `green`이 되려면 MS와 FE가 모두 `Ready`이고 모든 컴퓨팅 그룹에 사용 가능한 BE가 하나 이상 있어야 합니다. `red`는 MS 또는 FE를 사용할 수 없거나 사용 가능한 컴퓨팅 그룹이 절반 이하일 때 표시됩니다. 그 외에는 `yellow`가 표시됩니다. |
| `MSPHASE`, `FEPHASE` | MS와 FE의 상태를 나타냅니다. 준비되면 `Ready`로 표시됩니다. |
| `CGCOUNT` | 컴퓨팅 그룹 수 |
| `CGAVAILABLECOUNT` | 사용 가능한 BE가 하나 이상 있는 컴퓨팅 그룹 수 |
| `CGFULLAVAILABLECOUNT` | 모든 BE가 준비된 컴퓨팅 그룹 수 |

`CLUSTERHEALTH`가 `green`이고 `CGFULLAVAILABLECOUNT`가 `CGCOUNT`와 같으면 클러스터가 준비된 상태입니다. `CGAVAILABLECOUNT`는 사용 가능한 컴퓨팅 그룹 수를 나타내며, 그룹 내 모든 BE의 준비 여부까지는 나타내지 않습니다. 컴퓨팅 그룹이 여러 개라면 `1`을 컴퓨팅 그룹 수로 바꾸세요. 수정할 값은 두 번째 `wait` 명령에 있습니다.

Pod와 PVC를 확인합니다.

```shell
kubectl -n doris get pods,pvc -l app.doris.disaggregated.cluster=test-disaggregated-cluster
```

예상 출력:

```text
NAME                                   READY   STATUS    RESTARTS      AGE
pod/test-disaggregated-cluster-cg1-0   1/1     Running   2 (36s ago)   41s
pod/test-disaggregated-cluster-fe-0    1/1     Running   0             90s
pod/test-disaggregated-cluster-ms-0    1/1     Running   0             96s

NAME                                                               STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/doris-meta-test-disaggregated-cluster-fe-0   Bound    pvc-e0cb2d96-2814-40cb-8e70-2277cd11a3e4   10Gi       RWO            standard       <unset>                 90s
```

첫 배포에서는 BE가 FE에 등록을 재시도하면서 한 번 또는 두 번 재시작될 수 있습니다(`RESTARTS`가 0이 아님). 최종 상태가 `1/1 Running`이면 정상입니다.

MS가 FDB에 연결되었는지 확인합니다.

```shell
kubectl -n doris logs test-disaggregated-cluster-ms-0 | grep -E "fdb txn kv is initialized|MetaService has been started"
```

예상 출력:

```text
I20261128 09:55:46.269853   231 txn_kv.cpp:162] fdb txn kv is initialized
I20261128 09:55:46.276001   231 main.cpp:292] MetaService has been started successfully
```

MS가 시작될 때 `The protocol version of the cluster has changed`가 포함된 경고를 기록할 수 있습니다. FDB 다중 버전 클라이언트가 일치하는 버전을 선택하는 동안 남기는 정상 로그이므로 무시해도 됩니다.

대기 시간이 초과되면 다음 방법으로 문제를 해결하세요.

| 증상 | 가능한 원인 및 해결 방법 |
| --- | --- |
| MS가 계속 재시작되거나 로그에 `fdb txn kv is initialized`가 없음 | FDB가 준비되지 않았거나 ConfigMap 이름 또는 네임스페이스가 잘못되었거나 MS에서 FDB에 접속할 수 없는 경우입니다. `kubectl -n doris describe ddc test-disaggregated-cluster`를 실행하세요. Events에 `FDBAddressNotConfiged`가 있으면 Operator가 ConfigMap에서 `cluster-file`을 읽지 못한 것이므로 5번 절차(1단계)로 돌아가 확인하세요. |
| Pod 상태가 `Pending`, `ImagePullBackOff` 또는 `ErrImagePull`임 | 해결 방법은 컴퓨팅·스토리지 통합형과 같습니다. [배포 문제 해결](../integrated-storage-compute/install-doris-cluster.md#troubleshooting)을 참고하세요. |
| BE 상태가 `Init:CrashLoopBackOff`임 | `kubectl -n doris logs test-disaggregated-cluster-cg1-0 -c default-init`을 실행하세요. 종료 코드가 32이면 대개 노드에 스왑이 활성화되어 있습니다. [노드 스왑 확인](../doris-operator/preparation.mdx#node-swap)을 참고하세요. |
| BE가 계속 `CrashLoopBackOff` 상태임 | `kubectl -n doris logs test-disaggregated-cluster-cg1-0 --previous`를 실행하여 이전 시작 시의 로그를 확인하세요. |

## 4단계: Storage Vault 생성 {#create-storage-vault}

### 1. FE에 연결 {#1-connect-to-fe}

FE 이미지에는 MySQL 클라이언트가 포함되어 있으므로 FE Pod 내부에서 클러스터에 연결할 수 있습니다.

```shell
kubectl -n doris exec -it test-disaggregated-cluster-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

첫 배포 직후에는 `root` 사용자에 비밀번호가 설정되어 있지 않습니다. 로컬 컴퓨터에 MySQL 클라이언트가 설치되어 있다면 먼저 `kubectl -n doris port-forward svc/test-disaggregated-cluster-fe 9030:9030`을 실행한 뒤 다른 터미널에서 `mysql -h 127.0.0.1 -P 9030 -uroot`를 실행해도 됩니다. 클러스터 외부에서 장기간 접속하려면 [FE 구성](config-fe.md#access-configuration)을 참고하세요.

이 시점에는 Storage Vault가 없으므로 테이블을 생성하면 다음 오류가 발생합니다.

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = No default storage vault. You can use `SHOW STORAGE VAULT` to get all available vaults, and pick one set default vault with `SET <vault_name> AS DEFAULT STORAGE VAULT`
```

### 2. Storage Vault 생성 {#2-create-the-storage-vault}

다음 SQL 문의 자리 표시자를 [객체 스토리지 준비](../doris-operator/preparation.mdx#object-storage)에서 수집한 정보로 바꾸세요.

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault
PROPERTIES (
    "type" = "S3",
    "s3.endpoint" = "<endpoint>",
    "s3.region" = "<region>",
    "s3.bucket" = "<bucket>",
    "s3.root.path" = "<prefix>",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>",
    "provider" = "<provider>",
    "use_path_style" = "<true_or_false>"
);
```

예를 들어 베이징 리전의 Alibaba Cloud OSS를 사용하는 경우는 다음과 같습니다.

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault
PROPERTIES (
    "type" = "S3",
    "s3.endpoint" = "oss-cn-beijing.aliyuncs.com",
    "s3.region" = "cn-beijing",
    "s3.bucket" = "doris-data",
    "s3.root.path" = "doris/test-disaggregated-cluster",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>",
    "provider" = "OSS",
    "use_path_style" = "false"
);
```

Kubernetes 클러스터에 직접 배포한 S3 호환 서비스의 경우 `s3.endpoint`를 해당 Service 주소로, `provider`를 `S3`로, `use_path_style`을 `true`로 설정하세요. 엔드포인트 설정의 예는 `"s3.endpoint" = "http://<service>.<namespace>.svc.cluster.local:9000"`입니다.

예상 출력:

```text
Query OK, 0 rows affected (0.47 sec)
```

Storage Vault를 생성하면 FE가 객체 스토리지에 접속해 엔드포인트, 자격 증명, put, head, delete, list 및 multipartUpload 권한을 확인합니다. 확인에 실패하면 Storage Vault가 생성되지 않습니다. 자주 발생하는 오류는 다음과 같습니다.

| 오류 메시지 | 원인 |
| --- | --- |
| `pingS3 failed(put)`와 함께 `Status Code: 403`이 표시됨 | Access Key / Secret Key가 잘못되었거나 자격 증명에 해당 접두사 경로의 쓰기 권한이 없습니다. |
| `pingS3 failed(put)`와 함께 `UnknownHostException`이 표시됨 | 엔드포인트가 잘못되었거나 Pod 내부에서 엔드포인트의 도메인 이름을 해석할 수 없습니다. |

클라우드 공급자별 속성과 예제는 [Storage Vault 관리](../../../compute-storage-decoupled/managing-storage-vault.md)를 참고하세요. Storage Vault는 생성 후 삭제할 수 없으므로 생성 전에 속성을 확인하세요.

### 3. 기본 Storage Vault 설정 {#3-set-the-default-storage-vault}

```sql
SET s3_vault AS DEFAULT STORAGE VAULT;
SHOW STORAGE VAULTS\G
```

출력은 다음과 비슷합니다.

```text
*************************** 1. row ***************************
     Name: s3_vault
       Id: 1
Propeties: ctime: 1795859872 mtime: 1795859872 ak: "<access_key>" sk: "xxxxxxx" bucket: "<bucket>" prefix: "<prefix>" endpoint: "http://<endpoint>" region: "<region>" provider: <provider> external_endpoint: "" encryption_info { encryption_method: "AES_256_ECB" key_id: 1 } sse_enabled: false use_path_style: <true_or_false>
IsDefault: true
```

`IsDefault`가 `true`이므로 Storage Vault를 지정하지 않고 생성한 테이블의 데이터는 `s3_vault`에 기록됩니다. Secret Key는 `xxxxxxx`로 표시됩니다. `s3.endpoint`에 스킴이 없으면 Doris가 앞에 `http://`를 붙입니다.

## 5단계: 읽기 및 쓰기 검증 {#step-5-verify-reads-and-writes}

같은 MySQL 연결에서 다음 SQL 문을 실행하세요.

### 1. FE 및 BE 상태 확인 {#1-check-the-fe-and-be-status}

```sql
SHOW FRONTENDS\G
SHOW BACKENDS\G
```

예상 출력(일부):

```text
*************************** 1. row ***************************
              Name: fe_bb3b1189_fe1c_4b2a_888f_e626ee55a63a
              Host: test-disaggregated-cluster-fe-0.test-disaggregated-cluster-fe-internal.doris.svc.cluster.local
              ...
              Role: FOLLOWER
          IsMaster: true
              ...
             Alive: true
              ...
1 row in set (0.00 sec)

*************************** 1. row ***************************
              BackendId: 1795859798462
                   Host: test-disaggregated-cluster-cg1-0.test-disaggregated-cluster-cg1.doris.svc.cluster.local
                   ...
                  Alive: true
                   ...
                    Tag: {"cloud_unique_id" : "1:1814801713:OU2S2nox", "compute_group_status" : "NORMAL", "private_endpoint" : "", "compute_group_name" : "cg1", "location" : "default", "public_endpoint" : "", "compute_group_id" : "AoxMKnwT"}
                   ...
1 row in set (0.00 sec)
```

`SHOW FRONTENDS`는 행 하나를 반환하며, 해당 행에서 `IsMaster`와 `Alive`가 모두 `true`입니다. `SHOW BACKENDS`는 모든 컴퓨팅 그룹의 BE 수만큼 행을 반환합니다(이 튜토리얼에서는 1개). `Alive`는 `true`이고, `compute_group_name`은 `Tag` 내에서 `cg1`로 표시됩니다.

### 2. 테스트 데이터 쓰기 및 쿼리 {#2-write-and-query-test-data}

```sql
CREATE DATABASE IF NOT EXISTS k8s_demo;
DROP TABLE IF EXISTS k8s_demo.hello;
CREATE TABLE k8s_demo.hello (
    id INT,
    msg VARCHAR(64)
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1;
INSERT INTO k8s_demo.hello VALUES (1, 'hello doris');
SELECT * FROM k8s_demo.hello;
```

`INSERT`의 예상 출력:

```text
Query OK, 1 row affected (0.24 sec)
{'label':'label_7703464ad56a4432_afeb67948cec9a2c', 'status':'VISIBLE', 'txnId':'1425240708096'}
```

`SELECT`의 예상 출력:

```text
+------+-------------+
| id   | msg         |
+------+-------------+
|    1 | hello doris |
+------+-------------+
1 row in set (0.04 sec)
```

`k8s_demo.hello`는 검증에만 사용합니다. 이 SQL 문은 먼저 테이블을 삭제하고 다시 생성하므로 반복해서 실행할 수 있으며, 실행할 때마다 위에 표시된 행만 반환되어야 합니다. 컴퓨팅·스토리지 분리형 모드에서는 데이터가 객체 스토리지에 기록되므로 테이블의 복제본 수를 지정할 필요가 없습니다. 쿼리가 해당 행을 반환하고 객체 스토리지의 `s3.root.path` 접두사 아래에 새 파일이 나타나면 FE, MetaService, FDB, 컴퓨팅 그룹, Storage Vault로 이어지는 읽기 및 쓰기 경로가 정상적으로 작동하는 것입니다.

이제 클러스터에서 데이터를 읽고 쓸 수 있습니다. FE 또는 BE Pod를 삭제해도 Pod가 자동으로 다시 생성되며, 이미 기록한 데이터를 계속 쿼리할 수 있습니다. FE 메타데이터는 PVC에, 테이블 데이터는 객체 스토리지에 저장됩니다.

## 프로덕션 사용 전 확인 사항 {#before-production-use}

이 튜토리얼에서는 데이터를 읽고 쓸 수 있는 테스트 클러스터를 구성합니다. 프로덕션용 클러스터와의 차이는 다음과 같습니다.

| 항목 | 이 튜토리얼의 구성 | 프로덕션 권장 사항 |
| --- | --- | --- |
| FoundationDB | 메모리 설정을 낮춘 단일 복제본 | 독립된 호스트 장애 도메인을 최소 세 개 확보하고 이중 복제를 사용합니다. [FoundationDB 배포](install-fdb.md)를 참고하세요. |
| FE | Follower 1개 | 배포 전에 Follower 수를 계획합니다. [FE 구성](config-fe.md)을 참고하세요. |
| 컴퓨팅 그룹 | 영구 캐시가 없는 BE 1개 | 워크로드에 맞춰 컴퓨팅 그룹과 BE 구성을 계획하고, 캐시용 영구 스토리지를 구성합니다. [컴퓨팅 그룹 구성](config-cg.md)을 참고하세요. |
| 리소스 | `requests`가 `limits`보다 작음 | 워크로드에 맞춰 리소스를 계획하고 `requests`와 `limits`를 같은 값으로 설정합니다. |
| 인증 | `root` 사용자에 비밀번호가 설정되어 있지 않음 | root 비밀번호와 관리자 계정을 설정합니다. [인증 구성](config-cluster.md)을 참고하세요. |

## 테스트 클러스터 정리 {#clean-up-the-test-cluster}

다음 순서로 리소스를 삭제하세요. 삭제 전에 해당 리소스를 다른 Doris 클러스터에서 사용하고 있지 않은지 확인하세요.

1. Doris 클러스터를 삭제합니다. FE 메타데이터가 담긴 PVC는 유지됩니다.

   ```shell
   kubectl -n doris delete ddc test-disaggregated-cluster
   kubectl -n doris delete pvc -l app.doris.disaggregated.cluster=test-disaggregated-cluster
   ```

2. FoundationDB 클러스터를 삭제합니다. FDB Operator는 FDB의 PVC와 ConfigMap도 삭제하며, **FDB의 모든 메타데이터가 손실되어 복구할 수 없습니다**. 여러 Doris 클러스터가 같은 FDB를 공유한다면 이 단계를 실행하지 마세요.

   ```shell
   kubectl -n fdb-system delete foundationdbcluster fdb-single
   ```

3. 객체 스토리지의 `s3.root.path` 접두사 아래에 있는 데이터는 자동으로 삭제되지 않습니다. 해당 데이터가 더 이상 필요하지 않다면 객체 스토리지에서 접두사 경로를 직접 삭제하세요.

## 고급 구성 {#advanced-configuration}

위의 5단계를 완료한 후 필요에 따라 클러스터를 추가로 구성할 수 있습니다.

| 주제 | 참고 문서 | 주요 내용 |
|--------|----------|----------|
| FoundationDB 배포 세부 사항, 이중 복제/프로덕션 모드, FDB 7.1, 프라이빗 이미지 레지스트리 | [FoundationDB 배포](install-fdb.md) | FDB 배포 원리 전반과 모든 배포 방식 |
| MetaService 이미지 변경, 리소스 조정, 시작 매개변수 사용자 지정, liveness probe 타임아웃 조정 | [MetaService 구성](config-ms.md) | `spec.metaService.*`의 모든 필드 |
| FE 리소스 조정, Follower 수 변경, 시작 구성 사용자 지정, 접속 모드(NodePort / LoadBalancer) 구성, 영구 스토리지 | [FE 구성](config-fe.md) | `spec.feSpec.*`의 모든 필드 |
| 단일 또는 다중 컴퓨팅 그룹, 리소스 한도, 접속 모드, 캐시 및 로그 영구 저장 | [컴퓨팅 그룹 구성](config-cg.md) | `spec.computeGroups[*]`의 모든 필드 |
| root 계정과 그 외 관리자 계정의 비밀번호 설정, Secret 자격 증명, Kerberos 인증 파일 마운트 | [인증 구성](config-cluster.md) | 클러스터 수준 자격 증명 및 Kerberos |
| BE 확장 및 축소, 컴퓨팅 그룹 추가 또는 제거, 축소 및 PVC 정리 확인 | [컴퓨팅 용량 조정](config-cg.md#scaling-compute-groups) | 작업 절차, 사용 중지 동작 및 결과 검증 |
