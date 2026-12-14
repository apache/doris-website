---
{
    "title": "03 Doris 클러스터 배포",
    "language": "ko",
    "description": "Doris Operator를 사용해 Kubernetes에 FE 1개와 BE 1개로 구성된 Apache Doris 스토리지·컴퓨팅 통합 클러스터를 배포합니다. 영구 스토리지를 사용하는 DorisCluster 리소스 작성, 클러스터 준비 대기, 일반적인 문제 해결을 다룹니다. FE Pod에서 클러스터에 접속해 테이블을 만들고 데이터를 쓴 뒤 쿼리로 조회하는 절차도 안내합니다.",
    "keywords": ["Doris 클러스터 배포", "Kubernetes", "K8s", "DorisCluster", "스토리지와 컴퓨팅 통합", "빠른 배포", "PVC", "읽기 및 쓰기 검증"]
}
---

이 문서에서는 FE 1개와 BE 1개로 구성된 Doris 4.1.5 스토리지·컴퓨팅 통합 클러스터를 예로 들어 `doris` 네임스페이스에 Doris 클러스터를 배포하는 방법을 설명합니다. 배포가 끝나면 FE Pod에서 클러스터에 접속해 테이블을 만들고, 데이터를 쓰고, 쿼리로 조회합니다.

시작하기 전에 다음 사항을 확인합니다.

- [배포 전 준비 사항](../doris-operator/preparation.mdx)을 모두 점검합니다. 클러스터에 기본 StorageClass가 있어야 하고, 노드에 할당 가능한 리소스가 최소 4 CPU / 8Gi 남아 있어야 합니다. Pod 보안 정책은 BE의 특권 초기화 컨테이너 실행을 허용해야 합니다.
- [Doris Operator 배포](install-doris-operator.md)에 따라 CRD와 Operator를 설치했으며 Operator Pod가 `Running` 상태여야 합니다.

## 1단계: DorisCluster 리소스 준비 {#prepare-doriscluster}

다음 내용을 `doriscluster-sample.yaml`로 저장합니다.

```yaml
apiVersion: doris.selectdb.com/v1
kind: DorisCluster
metadata:
  name: doriscluster-sample
  namespace: doris
spec:
  feSpec:
    replicas: 1
    image: apache/doris:fe-4.1.5
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 10Gi
    persistentVolumes:
    - name: fe-meta
      mountPath: /opt/apache-doris/fe/doris-meta
      persistentVolumeClaimSpec:
        # Without storageClassName, the default StorageClass of the cluster is used
        # storageClassName: <your-storageclass>
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 10Gi
  beSpec:
    replicas: 1
    image: apache/doris:be-4.1.5
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 8Gi
    persistentVolumes:
    - name: be-storage
      mountPath: /opt/apache-doris/be/storage
      persistentVolumeClaimSpec:
        # storageClassName: <your-storageclass>
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 20Gi
```

주요 필드는 다음과 같습니다.

| 필드 | 예제 값 | 설명 |
| --- | --- | --- |
| `metadata.namespace` | `doris` | Operator와 동일한 네임스페이스를 사용합니다. 이 문서에서 이후에 실행하는 모든 명령에는 `-n doris`가 포함됩니다. |
| `feSpec.image`, `beSpec.image` | `apache/doris:fe-4.1.5`, `apache/doris:be-4.1.5` | FE와 BE는 같은 버전을 사용해야 합니다. 이미지는 amd64와 arm64 모두에서 사용할 수 있습니다. |
| `replicas` | FE 1개, BE 1개 | 기능 테스트용 구성입니다. BE가 하나뿐이면 테이블을 생성할 때 `"replication_num" = "1"`을 지정해야 합니다. |
| `requests` / `limits` | FE: 2 CPU / 4Gi, 최대 4 CPU / 10Gi<br />BE: 2 CPU / 4Gi, 최대 4 CPU / 8Gi | `requests`는 스케줄링에 사용되고 `limits`는 컨테이너가 사용할 수 있는 리소스의 상한을 정합니다. FE 이미지의 기본 JVM 최대 힙 크기는 8 GB(`-Xmx8192m`)이므로, 힙 외 메모리 공간을 확보하기 위해 FE 메모리 한도를 10Gi로 설정합니다. |
| `persistentVolumes` | FE 메타데이터용 10Gi, BE 데이터용 20Gi | Operator는 FE 메타데이터 디렉터리와 BE 데이터 디렉터리의 PVC를 생성합니다. `storageClassName`을 지정하지 않으면 기본 StorageClass를 사용합니다. |

:::caution 데이터 수명 주기
- FE 메타데이터와 BE 데이터는 PVC에 저장됩니다. Pod를 재시작하거나 삭제하거나 다시 스케줄링해도 데이터는 유지됩니다.
- `DorisCluster` 리소스를 삭제하면 Operator는 FE와 BE의 StatefulSet을 삭제하고 PVC는 보존합니다. PVC를 수동으로 삭제해야 데이터가 삭제됩니다. StorageClass의 회수 정책이 `Delete`이면 PVC에 연결된 볼륨도 삭제됩니다.
- 예제에서 `persistentVolumes` 섹션을 제거하면 FE와 BE는 임시 스토리지를 사용합니다. Pod를 삭제하거나 다시 생성하면 메타데이터와 데이터가 모두 손실됩니다. 이 구성은 짧은 테스트에만 적합합니다. 최초 배포 전에 영구 스토리지 사용 여부를 결정합니다.
:::

이미지, 복제본 수, 리소스, 시작 매개변수, 접속 방식 또는 관리자 비밀번호를 변경하려면 [Doris 클러스터 구성](install-config-cluster.md)에 따라 이 파일을 수정합니다. 운영 환경에서는 워크로드에 맞춰 리소스와 복제본 수를 계획합니다.

## 2단계: 클러스터 배포 {#step-2-deploy-the-cluster}

```shell
kubectl -n doris apply -f doriscluster-sample.yaml
```

예상 출력은 다음과 같습니다.

```text
doriscluster.doris.selectdb.com/doriscluster-sample created
```

Operator는 먼저 FE를 생성하고 시작합니다. FE를 사용할 수 있게 되면 BE를 생성합니다.

## 3단계: 클러스터가 준비될 때까지 대기 {#step-3-wait-for-the-cluster-to-become-ready}

다음 명령을 실행해 FE와 BE가 모두 `available` 상태가 될 때까지 기다립니다.

```shell
kubectl -n doris wait --for=jsonpath='{.status.feStatus.componentCondition.phase}'=available \
  dcr/doriscluster-sample --timeout=900s
kubectl -n doris wait --for=jsonpath='{.status.beStatus.componentCondition.phase}'=available \
  dcr/doriscluster-sample --timeout=900s
```

예상 출력은 다음과 같습니다.

```text
doriscluster.doris.selectdb.com/doriscluster-sample condition met
doriscluster.doris.selectdb.com/doriscluster-sample condition met
```

최초 배포 시에는 Docker Hub에서 FE와 BE 이미지를 가져옵니다. 소요 시간은 네트워크 상태에 따라 달라집니다. 이미지를 가져온 뒤에는 보통 2분 이내에 FE와 BE가 준비됩니다.

대기가 끝나면 클러스터, Pod, PVC의 상태를 확인합니다.

```shell
kubectl -n doris get dcr,pods,pvc
```

예상 출력은 다음과 같습니다.

```text
NAME                                                  FESTATUS    BESTATUS    CNSTATUS   BROKERSTATUS
doriscluster.doris.selectdb.com/doriscluster-sample   available   available

NAME                                  READY   STATUS    RESTARTS   AGE
pod/doris-operator-5665bb679c-ttdh5   1/1     Running   0          36m
pod/doriscluster-sample-be-0          1/1     Running   0          10s
pod/doriscluster-sample-fe-0          1/1     Running   0          83s

NAME                                                        STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/be-storage-doriscluster-sample-be-0   Bound    pvc-427f9e99-b89b-4ced-b247-805f0fa351c7   20Gi       RWO            standard       <unset>                 10s
persistentvolumeclaim/fe-meta-doriscluster-sample-fe-0      Bound    pvc-2548f70d-2407-4eb9-9986-fa5bc94f5952   10Gi       RWO            standard       <unset>                 83s
```

`FESTATUS`와 `BESTATUS`가 모두 `available`이고 FE 및 BE Pod가 모두 `1/1 Running`이며 두 PVC가 모두 `Bound`이면 클러스터가 준비된 것입니다. 배포 중에는 `FESTATUS`와 `BESTATUS`가 처음에 `initializing`으로 표시됩니다.

### 배포 문제 해결 {#troubleshooting}

대기 시간이 초과되면 먼저 Pod 상태와 이벤트를 확인합니다.

```shell
kubectl -n doris get pods
kubectl -n doris describe pod <pod-name>
kubectl -n doris get events --sort-by=.lastTimestamp
```

| 증상 | 가능한 원인과 해결 방법 |
| --- | --- |
| Pod가 `Pending` 상태임 | `describe` 출력의 Events 항목을 확인합니다. `Insufficient cpu` 또는 `Insufficient memory`는 노드 리소스가 부족하다는 뜻입니다. `unbound immediate PersistentVolumeClaims`는 PVC를 프로비저닝할 수 없다는 뜻이므로 StorageClass를 확인합니다. |
| PVC가 `Pending` 상태임 | StorageClass가 `WaitForFirstConsumer`를 사용하면 Pod가 스케줄링될 때까지 PVC가 `Pending` 상태인 것이 정상입니다. Pod가 스케줄링된 후에도 PVC가 `Pending` 상태라면 `kubectl -n doris describe pvc <pvc-name>`을 실행해 StorageClass와 스토리지 프로비저너를 확인합니다. |
| `ImagePullBackOff` 또는 `ErrImagePull` | 노드에서 이미지를 가져올 수 없습니다. 이미지 이름, 노드에서 Docker Hub 또는 비공개 레지스트리로 연결되는 네트워크, `imagePullSecrets`를 확인합니다. |
| FE는 준비되었지만 BE Pod가 나타나지 않음 | 먼저 `kubectl -n doris get statefulset`을 실행합니다.<br />- `doriscluster-sample-be`가 없으면 Operator가 아직 BE를 생성하지 않은 것입니다. `kubectl -n doris annotate dcr doriscluster-sample reconcile-at="$(date +%s)" --overwrite`를 실행해 Operator가 클러스터 상태를 다시 조정하도록 합니다.<br />- `doriscluster-sample-be`가 있으면 `kubectl -n doris describe statefulset doriscluster-sample-be`를 실행합니다. `FailedCreate` 이벤트에 `violates PodSecurity`가 표시되면 어드미션 정책이 Pod 생성을 거부한 것입니다. [Pod 보안 정책](../doris-operator/preparation.mdx#pod-security)을 참조합니다. |
| BE가 `Init:Error` 또는 `Init:CrashLoopBackOff` 상태임 | BE의 특권 초기화 컨테이너 `default-init` 실행에 실패했습니다. `kubectl -n doris logs doriscluster-sample-be-0 -c default-init`을 실행해 원인을 확인합니다. 종료 코드가 32이면 대개 노드에 스왑이 활성화된 경우입니다. 아래 팁을 참조합니다. |
| `CrashLoopBackOff` | `kubectl -n doris logs <pod-name> --previous`를 실행해 직전 실행의 로그를 확인합니다. 컨테이너가 메모리 한도를 초과해 종료된 경우 `describe` 출력에 `OOMKilled`가 표시됩니다. 메모리 `limits`를 높입니다. |

:::tip 노드에서 스왑이 활성화된 경우
`default-init`은 `swapoff -a`를 실행합니다. 노드에서 스왑이 활성화되어 있고 컨테이너 내부에서 스왑 파일을 볼 수 없는 경우(예를 들어 Docker Desktop에서 kind를 실행하는 경우), `swapoff`가 종료 코드 32로 실패합니다. 이 단계를 건너뛰더라도 BE 시작 스크립트가 스왑을 감지하면 BE가 시작되지 않습니다. 다음 방법 중 하나를 사용합니다.

- 노드에서 스왑을 비활성화합니다. kubelet이 초기화 컨테이너를 자동으로 다시 실행합니다. 즉시 재시도하려면 BE Pod를 삭제합니다.
- 노드 관리자가 `vm.max_map_count`를 `2000000` 이상으로 설정한 다음, `skipDefaultSystemInit: true` 설정을 `spec.beSpec`에 추가합니다. 그러면 Operator는 `default-init`을 추가하지 않고 BE가 시작 시 시스템 매개변수 검사를 건너뛰도록 합니다. 이 설정은 BE를 처음 생성할 때만 적용됩니다. 이미 배포된 클러스터에서 이 값을 바꿔도 `default-init`은 제거되지 않습니다. 이 경우 PVC는 보존되므로 `DorisCluster` 리소스를 삭제하고 YAML에 설정을 추가한 뒤 클러스터를 다시 배포합니다.
:::

## 4단계: 클러스터에 접속해 읽기 및 쓰기 검증 {#step-4-connect-to-the-cluster-and-verify-reads-and-writes}

FE 이미지에 MySQL 클라이언트가 포함되어 있으므로 FE Pod 내부에서 클러스터에 접속할 수 있습니다.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

최초 배포 직후에는 `root` 사용자에 비밀번호가 설정되어 있지 않습니다. 비밀번호를 설정하려면 [관리자 사용자 이름 및 비밀번호 구성](install-config-cluster.md#configure-admin-username-and-password)을 참조합니다.

### 1. FE 및 BE 상태 확인 {#1-check-the-fe-and-be-status}

```sql
SHOW FRONTENDS\G
SHOW BACKENDS\G
```

예상 출력의 일부는 다음과 같습니다.

```text
*************************** 1. row ***************************
              Name: fe_77e335e4_78ea_490d_81dd_7bc94ba0379d
              Host: doriscluster-sample-fe-0.doriscluster-sample-fe-internal.doris.svc.cluster.local
              ...
              Role: FOLLOWER
          IsMaster: true
              ...
             Alive: true
              ...
           Version: doris-4.1.5-release-917b20be838
1 row in set (0.01 sec)

*************************** 1. row ***************************
              BackendId: 1795859523402
                   Host: doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local
                   ...
                  Alive: true
                   ...
                Version: doris-4.1.5-release-917b20be838
                   ...
1 row in set (0.00 sec)
```

`SHOW FRONTENDS`는 행 하나를 반환하며, 이 행의 `IsMaster`와 `Alive`는 모두 `true`입니다. `SHOW BACKENDS`도 행 하나를 반환하며, 이 행의 `Alive`는 `true`입니다.

### 2. 테스트 데이터 쓰기 및 쿼리 {#2-write-and-query-test-data}

```sql
CREATE DATABASE IF NOT EXISTS k8s_demo;
DROP TABLE IF EXISTS k8s_demo.hello;
CREATE TABLE k8s_demo.hello (
    id INT,
    msg VARCHAR(64)
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO k8s_demo.hello VALUES (1, 'hello doris');
SELECT * FROM k8s_demo.hello;
```

`INSERT`의 예상 출력은 다음과 같습니다.

```text
Query OK, 1 row affected (0.08 sec)
{'label':'label_bcd4ca04f4c64f68_83f746e7aabb2b6e', 'status':'VISIBLE', 'txnId':'2'}
```

`SELECT`의 예상 출력은 다음과 같습니다.

```text
+------+-------------+
| id   | msg         |
+------+-------------+
|    1 | hello doris |
+------+-------------+
1 row in set (0.03 sec)
```

`k8s_demo.hello`는 검증에만 사용합니다. 이 SQL 문은 먼저 테이블을 삭제한 다음 다시 생성하므로 여러 번 실행할 수 있습니다. 실행할 때마다 위와 같은 행 하나만 반환되어야 합니다. 이 행이 반환되면 FE, BE, 데이터 디렉터리가 모두 정상적으로 작동하는 것입니다. MySQL 클라이언트를 종료하려면 `exit`를 실행합니다.

### 3. (선택 사항) 데이터 영구 저장 확인 {#3-optional-verify-data-persistence}

FE와 BE의 Pod를 삭제하고 StatefulSet이 Pod를 다시 생성할 때까지 기다린 다음 쿼리를 다시 실행합니다.

```shell
kubectl -n doris delete pod doriscluster-sample-fe-0 doriscluster-sample-be-0
kubectl -n doris rollout status statefulset/doriscluster-sample-fe --timeout=600s
kubectl -n doris rollout status statefulset/doriscluster-sample-be --timeout=600s
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot -e "SELECT * FROM k8s_demo.hello"
```

쿼리가 여전히 `1 | hello doris`를 반환하면 FE 메타데이터와 BE 데이터가 PVC에 저장된 것입니다. Pod가 준비된 뒤 FE가 BE의 하트비트를 다시 받기까지 몇 초가 걸립니다. 그동안 쿼리가 `has no queryable replicas`를 반환할 수 있습니다. 약 10초 후 다시 시도합니다.

## 클러스터 정리 {#clean-up-the-cluster}

데이터를 보존하면서 클러스터를 삭제합니다.

```shell
kubectl -n doris delete dcr doriscluster-sample
```

PVC는 보존됩니다. 같은 `doriscluster-sample.yaml`로 클러스터를 다시 배포하면 이 PVC에 저장된 메타데이터와 데이터를 재사용합니다.

데이터가 더 이상 필요하지 않다면 PVC도 삭제합니다. PVC를 삭제한 후에는 데이터를 복구할 수 없습니다.

```shell
kubectl -n doris delete pvc -l 'app.doris.ownerreference/name in (doriscluster-sample-fe,doriscluster-sample-be)'
```

## 다음 단계 {#next-steps}

- Kubernetes 클러스터 외부 또는 다른 네임스페이스에서 Doris에 접속하려면 [Doris 클러스터에 접속하기](access-cluster.md)를 참조합니다.
- 복제본 수, 리소스, 시작 매개변수, 인증을 조정하려면 [Doris 클러스터 구성](install-config-cluster.md)을 참조합니다.
- 규모 조정, 업그레이드, 문제 해결은 [클러스터 운영](cluster-operation.md)을 참조합니다.
