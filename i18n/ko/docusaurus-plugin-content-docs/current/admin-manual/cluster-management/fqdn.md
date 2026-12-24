---
{
    "title": "FQDN",
    "language": "ko",
    "description": "Apache Doris에서 FQDN(정규화된 도메인 이름) 모드를 활성화하는 방법을 설명합니다. 새 클러스터 구성, 기존 클러스터 마이그레이션, Kubernetes 배포, 서버 IP 변경을 다룹니다."
}
---

<!-- Knowledge type: Operational steps / Configuration parameters -->
<!-- Applicable scenarios: Cluster deployment / Node changes / Kubernetes deployment -->

이 문서에서는 Apache Doris 클러스터에서 FQDN(정규화된 도메인 이름)을 활성화하는 방법을 설명합니다. FQDN은 인터넷에 있는 특정 컴퓨터나 호스트의 전체 도메인 이름입니다.

FQDN을 활성화하면 Doris 노드 간 통신은 모두 FQDN을 기반으로 이루어집니다. 노드를 추가할 때는 FQDN을 직접 지정합니다. 예를 들어 BE 노드를 추가할 때는 다음 명령을 실행합니다.

```sql
ALTER SYSTEM ADD BACKEND "be_host:heartbeat_service_port";
```

FQDN 모드에서 `be_host`에는 BE 노드의 FQDN을 지정해야 합니다. IP 주소는 사용할 수 없습니다.

## 적용 시나리오 {#applicable-scenarios}

<!-- Knowledge type: Architecture decision -->

| 시나리오 | 설명 | 작업 절차 |
| --- | --- | --- |
| 새 클러스터 배포 | 새 클러스터를 구성할 때 바로 FQDN을 활성화하면 나중에 마이그레이션할 필요가 없습니다. | [새 클러스터에서 FQDN 활성화](#enable-fqdn-on-a-new-cluster) |
| Kubernetes 배포 | Pod가 재시작되면 IP가 바뀔 수 있습니다. 도메인 이름은 그대로 유지되므로 FQDN을 사용하면 서비스에 계속 접속할 수 있습니다. | [K8s에 Doris 배포](#deploy-doris-on-k8s) |
| 서버 IP 변경 | 네트워크 인터페이스를 전환하거나 머신을 교체할 때 Doris 메타데이터를 수정할 필요가 없습니다. | [서버 IP 변경](#server-ip-change) |
| 기존 클러스터 마이그레이션 | 이미 IP 모드로 운영 중인 클러스터를 FQDN 모드로 전환합니다. | [기존 클러스터에서 FQDN 활성화](#enable-fqdn-on-an-existing-cluster) |

## 사전 요구 사항 {#prerequisites}

<!-- Knowledge type: Pre-deployment checks -->

FQDN을 활성화하기 전에 다음 조건을 충족해야 합니다.

- `enable_fqdn_mode = true`를 `fe.conf`에 설정합니다.
- 클러스터의 모든 머신에 호스트 이름이 설정되어 있어야 합니다.
- 클러스터의 각 머신에 있는 `/etc/hosts` 파일에는 나머지 모든 머신의 IP 주소와 FQDN 간 매핑이 있어야 합니다.
- `/etc/hosts` 파일에는 중복된 IP 주소가 없어야 합니다.

## 새 클러스터에서 FQDN 활성화 {#enable-fqdn-on-a-new-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: New cluster deployment -->

3 FE + 3 BE 구성의 클러스터를 예로 들어 배포 절차를 설명합니다.

1. **머신 준비** — 클러스터 규모에 맞춰 머신을 준비합니다(이 예에서는 6대).

2. **호스트 이름 중복 여부 확인** — 각 머신에서 `host` 명령을 실행하고 반환된 호스트 이름이 서로 다른지 확인합니다. 이 예에서는 6대의 머신에 `fe1`, `fe2`, `fe3`, `be1`, `be2`, `be3`이라는 호스트 이름이 설정되어 있다고 가정합니다.

3. **`/etc/hosts` 설정** — 6대의 머신 모두에서 6개 FQDN에 각각 대응하는 실제 IP 주소를 `/etc/hosts`에 설정합니다.

    ```text
    172.22.0.1 fe1
    172.22.0.2 fe2
    172.22.0.3 fe3
    172.22.0.4 be1
    172.22.0.5 be2
    172.22.0.6 be3
    ```

4. **네트워크 확인** — 임의의 노드(예를 들어 `fe1`)에서 `ping fe2`를 실행합니다. 호스트 이름이 올바른 IP 주소로 해석되고 해당 노드에 연결할 수 있으면 네트워크가 준비된 것입니다.

5. **FQDN 활성화 설정** — 각 FE 노드의 `fe.conf`에 다음과 같이 설정합니다.

    ```text
    enable_fqdn_mode = true
    ```

6. **클러스터 배포** — [수동 배포](../../install/deploy-manually/integrated-storage-compute-deploy-manually) 절차에 따라 FE / BE 배포를 완료합니다.

7. **필요에 따라 Broker 추가** — 선택한 머신에 Broker를 배포한 뒤 다음 명령을 실행합니다.

    ```sql
    ALTER SYSTEM ADD BROKER broker_name "fe1:8000","be1:8000",...;
    ```

## K8s에 Doris 배포 {#deploy-doris-on-k8s}

<!-- Knowledge type: Architecture decision -->
<!-- Applicable scenarios: Kubernetes deployment -->

Kubernetes 환경에서는 Pod가 예기치 않게 재시작되면 IP 주소가 그대로 유지된다는 보장이 없습니다. 도메인 이름은 재시작 후에도 유지됩니다. Doris에서 FQDN을 활성화하면 이 특성을 이용해 Pod가 재시작된 후에도 서비스에 계속 접속할 수 있습니다.

Kubernetes 배포에서는 FQDN 모드만 지원합니다. ConfigMap으로 `fe.conf`를 제공할 때는 `enable_fqdn_mode = true`를 설정해야 합니다. BE, CN, Broker에는 환경 변수 `HOST_TYPE=IP`를 설정하면 안 됩니다. Kubernetes에서 IP 모드로 실행 중인 클러스터를 FQDN 모드로 전환하려면 [FQDN 모드로 마이그레이션](../../install/deploy-on-kubernetes/integrated-storage-compute/migrate-to-fqdn.md)을 참조하세요.

K8s에 Doris를 배포하는 전체 절차는 [K8s에 Doris 배포](../../install/deploy-on-kubernetes/integrated-storage-compute/install-doris-cluster.md)를 참조하세요.

## 서버 IP 변경 {#server-ip-change}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Node IP change / Network interface switch / Machine replacement -->

"새 클러스터에서 FQDN 활성화"의 절차에 따라 배포를 완료한 후, 네트워크 인터페이스를 전환하거나 머신을 교체하는 등의 이유로 머신의 IP 주소를 변경해야 한다면 모든 머신의 `/etc/hosts` 파일만 업데이트하면 됩니다. Doris 클러스터 메타데이터는 수정할 필요가 없습니다.

## 기존 클러스터에서 FQDN 활성화 {#enable-fqdn-on-an-existing-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Migration of existing cluster -->

**버전 요구 사항** — 현재 Doris 버전이 다음 구문을 지원해야 합니다.

```sql
ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
```

현재 버전에서 이 구문을 지원하지 않으면 먼저 이 구문을 지원하는 버전으로 업그레이드합니다.

:::caution
다음 작업을 수행하려면 클러스터에 Follower 노드가 3개 이상 있어야 합니다. 이 조건을 충족하지 않으면 클러스터가 정상적으로 시작되지 않습니다.
:::

### FE 노드에서 FQDN 활성화 {#enable-fqdn-on-fe-nodes}

Follower 노드와 Observer 노드에서 다음 작업을 노드별로 하나씩 수행한 뒤, **Master 노드에서 마지막으로 작업합니다**.

1. **노드 중지** — 해당 노드의 FE 프로세스를 중지합니다.

2. **노드 상태 확인** — MySQL 클라이언트에서 `SHOW FRONTENDS`를 실행하고 해당 FE 노드의 `Alive` 상태가 `false`로 바뀌었는지 확인합니다.

3. **FQDN 설정** — 다음 SQL 문을 실행합니다. Master 노드를 중지하면 새 Master가 자동으로 선출됩니다. 이 경우 새 Master에서 이 SQL 문을 실행합니다.

    ```sql
    ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
    ```

4. **노드 설정 수정** — 중지한 노드의 FE 루트 디렉터리에서 `conf/fe.conf`를 편집해 다음 설정을 추가합니다.

    ```text
    enable_fqdn_mode = true
    ```

    이 설정을 추가한 후에도 노드가 정상적으로 시작되지 않으면 `enable_fqdn_mode = true`를 **모든** FE의 `fe.conf`에 추가한 다음, 방금 중지한 FE 노드를 시작합니다.

5. **노드 시작** — 노드가 클러스터에 다시 합류하도록 FE 프로세스를 시작합니다.

### BE 노드에서 FQDN 활성화 {#enable-fqdn-on-be-nodes}

BE 노드에서 FQDN을 활성화할 때는 재시작할 필요가 없습니다. MySQL을 통해 다음 명령을 실행합니다.

```sql
ALTER SYSTEM MODIFY BACKEND "<backend_ip>:<HeartbeatPort>" HOSTNAME "<be_hostname>";
```

`HeartbeatPort`의 포트 번호를 모르면 `SHOW BACKENDS` 명령으로 확인합니다.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Troubleshooting -->

### 질문: `enable_fqdn_mode` 설정 항목을 임의로 변경할 수 있나요? {#q-can-the-enable_fqdn_mode-configuration-item-be-changed-at-will}

아니요. 임의로 변경할 수 없습니다. 이미 IP 모드로 운영 중인 클러스터를 FQDN 모드로 전환하려면 [기존 클러스터에서 FQDN 활성화](#enable-fqdn-on-an-existing-cluster)의 절차를 따르세요.

### 질문: Follower 노드가 3개 미만일 때도 FQDN을 활성화할 수 있나요? {#q-can-fqdn-be-enabled-when-there-are-fewer-than-3-follower-nodes}

아니요. 기존 클러스터의 마이그레이션 절차를 수행하려면 클러스터에 Follower 노드가 3개 이상 있어야 합니다. 이 조건을 충족하지 않으면 클러스터가 정상적으로 시작되지 않습니다.

### 질문: 서버 IP가 변경되면 Doris 메타데이터를 수정해야 하나요? {#q-does-doris-metadata-need-to-be-modified-after-a-server-ip-change}

아니요. 모든 머신의 `/etc/hosts`에 있는 IP 주소와 FQDN 간 매핑만 업데이트하면 됩니다.

### 질문: 노드를 추가할 때 `be_host`에 어떤 값을 지정해야 하나요? {#q-what-should-be_host-be-set-to-when-adding-a-node}

FQDN을 활성화한 후에는 `be_host`에 BE 노드의 FQDN을 지정해야 합니다. IP 주소는 사용할 수 없습니다.
