---
{
    "title": "04 Doris 클러스터에 접속하기",
    "language": "ko",
    "description": "Kubernetes에 배포된 Doris 스토리지·컴퓨팅 통합형 클러스터에 ClusterIP, NodePort, LoadBalancer 모드로 접속하는 방법을 설명합니다. FE Pod 내부에서 접속하는 방법, kubectl port-forward 사용법, 노드 포트와 로드 밸런서 포트의 차이, StreamLoad 접속 설정을 다룹니다.",
    "keywords": ["Doris 클러스터 접속", "MySQL 클라이언트", "ClusterIP", "NodePort", "LoadBalancer", "port-forward", "StreamLoad", "Service", "K8s"]
}
---

Doris Operator는 FE와 BE용 Kubernetes Service를 각각 생성합니다. Service를 노출하는 방식은 `ClusterIP`, `NodePort`, `LoadBalancer` 세 가지입니다. 이 문서에서는 `doriscluster-sample` 클러스터를 예로 들어 각 방식으로 접속하는 방법을 설명합니다. 이 클러스터는 `doris` 네임스페이스에 있으며 [Doris 클러스터 배포](install-doris-cluster.md) 절차에 따라 생성한 것입니다.

최초 배포 직후에는 `root` 사용자의 비밀번호가 설정되어 있지 않습니다. Doris를 Kubernetes 클러스터 외부에 노출하기 전에 [root 사용자 비밀번호를 설정합니다](install-config-cluster.md#set-the-root-user-password-after-cluster-deployment).

## ClusterIP 모드 {#clusterip-mode}

Kubernetes에 배포된 Doris는 기본적으로 [ClusterIP 접속 모드](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip)를 사용합니다. 이 모드에서 제공하는 내부 주소에는 Kubernetes 클러스터 내에서만 접속할 수 있습니다.

### 1단계: Service 확인 {#step-1-get-the-service}

클러스터를 배포한 후 다음 명령을 실행해 Doris Operator가 생성한 Service를 확인합니다.

```shell
kubectl -n doris get svc
```

결과는 다음과 같습니다.

```text
NAME                              TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                               AGE
doris-operator-service            ClusterIP   10.96.125.220   <none>        443/TCP                               37m
doriscluster-sample-be-internal   ClusterIP   None            <none>        9050/TCP                              116s
doriscluster-sample-be-service    ClusterIP   10.96.154.191   <none>        9060/TCP,8040/TCP,9050/TCP,8060/TCP   116s
doriscluster-sample-fe-internal   ClusterIP   None            <none>        9030/TCP                              3m9s
doriscluster-sample-fe-service    ClusterIP   10.96.181.183   <none>        8030/TCP,9020/TCP,9030/TCP,9010/TCP   3m9s
```

FE와 BE에는 각각 두 종류의 Service가 있습니다.

- `-internal` 접미사가 붙은 Service는 하트비트와 데이터 교환 등 Doris 내부 통신 전용입니다.
- `-service` 접미사가 붙은 Service는 클러스터 접속에 사용합니다. `doris-operator-service`는 Doris Operator 자체의 Service입니다.

### 2단계: Doris에 접속 {#step-2-access-doris}

클라이언트가 실행되는 위치에 따라 접속 방법을 선택합니다.

| 클라이언트 위치 | 접속 방법 |
| --- | --- |
| SQL을 일회성으로 실행하는 운영자 | FE Pod 안에서 FE 이미지에 포함된 MySQL 클라이언트를 사용합니다. |
| Kubernetes 클러스터 내부의 애플리케이션 | FE Service의 DNS 이름을 사용합니다. |
| MySQL 클라이언트가 설치된 로컬 컴퓨터 | `kubectl port-forward`로 FE 포트를 로컬 컴퓨터에 포워딩합니다. |

**FE Pod에서 접속하기**

FE 이미지에 MySQL 클라이언트가 포함되어 있으므로 별도의 클라이언트 이미지 없이 다음 명령으로 접속할 수 있습니다.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

**클러스터 내부 애플리케이션에서 접속하기**

Kubernetes 클러스터 내부의 애플리케이션은 아래 주소로 Doris에 접속합니다. 같은 네임스페이스에 있는 애플리케이션은 `doriscluster-sample-fe-service:9030`으로 접속할 수 있습니다.

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

**port-forward로 로컬 컴퓨터에서 접속하기**

로컬 컴퓨터에서 다음 명령을 실행해 FE의 9030 포트를 로컬로 포워딩합니다. 명령이 계속 실행되므로 이 터미널을 열어 둡니다.

```shell
kubectl -n doris port-forward svc/doriscluster-sample-fe-service 9030:9030
```

다른 터미널에서 로컬 MySQL 클라이언트로 접속합니다.

```shell
mysql -h 127.0.0.1 -P 9030 -uroot
```

`port-forward`는 임시 디버깅에 적합합니다. 연결이 Kubernetes API 서버를 경유하므로 애플리케이션의 장기 접속에는 적합하지 않습니다.

## NodePort 모드 {#nodeport-mode}

[NodePort 접속 모드 설정](install-config-cluster.md#nodeport) 안내에 따라 `DorisCluster` 리소스를 구성한 뒤, 아래 단계에 따라 MySQL 프로토콜로 FE에 접속합니다.

### 1단계: Service 확인 {#step-1-get-the-service-1}

```shell
kubectl -n doris get svc
```

결과는 다음과 같습니다.

```text
NAME                              TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP   None             <none>        9030/TCP                                                      2d
doriscluster-sample-fe-service    NodePort    10.152.183.58    <none>        8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP   None             <none>        9050/TCP                                                      2d
doriscluster-sample-be-service    NodePort    10.152.183.244   <none>        9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`PORT(S)`의 `9030:31545/TCP`는 Service 포트 9030이 노드 포트 31545에 매핑된다는 뜻입니다.

### 2단계: Doris에 접속 {#step-2-access-doris-1}

Doris 클러스터에 접속하려면 클러스터 노드의 IP 주소도 필요합니다. 다음 명령으로 확인합니다.

```shell
kubectl get nodes -o wide
```

결과는 다음과 같습니다.

```text
NAME   STATUS   ROLES           AGE   VERSION   INTERNAL-IP     EXTERNAL-IP   OS-IMAGE          KERNEL-VERSION          CONTAINER-RUNTIME
r60    Ready    control-plane   14d   v1.28.2   192.168.88.60   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r61    Ready    <none>          14d   v1.28.2   192.168.88.61   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r62    Ready    <none>          14d   v1.28.2   192.168.88.62   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r63    Ready    <none>          14d   v1.28.2   192.168.88.63   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
```

NodePort 모드에서는 임의의 노드 IP 주소와 노드 포트로 Doris에 접속할 수 있습니다. 다음 예에서는 노드 IP 주소 192.168.88.62와 쿼리 포트에 대응하는 노드 포트 31545를 사용합니다.

```shell
mysql -h 192.168.88.62 -P 31545 -uroot
```

클라이언트에서 노드 IP에 접속할 수 있어야 합니다. Docker Desktop과 같은 데스크톱 환경에서 kind 클러스터를 실행하면 일반적으로 호스트에서 노드 IP에 접속할 수 없으므로 `port-forward`를 사용합니다.

## LoadBalancer 모드 {#loadbalancer-mode}

퍼블릭 클라우드에서는 [LoadBalancer 접속 모드 설정](install-config-cluster.md#loadbalancer) 안내에 따라 `DorisCluster` 리소스를 구성한 뒤, 아래 단계에 따라 MySQL 프로토콜로 FE에 접속합니다.

### 1단계: Service 확인 {#step-1-get-the-service-2}

```shell
kubectl -n doris get svc
```

결과는 다음과 같습니다.

```text
NAME                              TYPE           CLUSTER-IP       EXTERNAL-IP                                                                     PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP      None             <none>                                                                          9030/TCP                                                      2d
doriscluster-sample-fe-service    LoadBalancer   10.152.183.58    ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com         8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP      None             <none>                                                                          9050/TCP                                                      2d
doriscluster-sample-be-service    LoadBalancer   10.152.183.244   ac4828493dgrftb884g67wg4tb68gyut-1137823345.us-east-1.elb.amazonaws.com         9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`EXTERNAL-IP`는 로드 밸런서가 할당한 주소입니다. `PORT(S)`의 `9030:31545/TCP`는 로드 밸런서가 Service 포트 9030에서 연결을 수신하며 노드 포트 31545가 함께 할당되었음을 나타냅니다.

`EXTERNAL-IP`가 계속 `<pending>` 상태라면 로드 밸런서가 아직 생성되지 않은 것입니다. 다음 명령으로 Events 항목을 확인합니다.

```shell
kubectl -n doris describe svc doriscluster-sample-fe-service
```

직접 관리하는 클러스터나 로컬 kind 클러스터처럼 로드 밸런서 컨트롤러가 없는 경우, Events 항목은 비어 있고 `EXTERNAL-IP`는 `<pending>` 상태로 남습니다. 이 경우 NodePort 모드를 사용합니다.

### 2단계: Doris에 접속 {#step-2-access-doris-2}

접속에는 `EXTERNAL-IP`와 Service 포트 9030을 사용합니다. 31545는 노드에 할당된 포트입니다.

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

## StreamLoad로 Kubernetes에 배포된 Doris에 접속하기 {#using-streamload-to-access-doris-deployed-on-kubernetes}

Doris는 StreamLoad 방식의 데이터 적재를 지원합니다. 클라이언트와 Doris 클러스터가 같은 LAN에 있으면 FE 주소를 요청 주소로 직접 사용할 수 있습니다. FE 서비스는 요청을 받으면 접근 가능한 BE 주소와 함께 HTTP 307 상태 코드를 반환해 클라이언트가 해당 BE 주소로 데이터 적재 요청을 보내도록 안내합니다. Kubernetes에 배포된 Doris 클러스터는 Kubernetes 내부에서만 접근할 수 있는 주소로 통신합니다. StreamLoad 요청 주소에 접근 가능한 FE 주소를 설정하더라도, FE가 리디렉션 응답으로 반환하는 BE 주소에는 Kubernetes 내부에서만 접근할 수 있습니다. 이 때문에 Kubernetes 외부의 클라이언트는 데이터를 적재할 수 없습니다.

Kubernetes 외부의 클라이언트가 StreamLoad로 Kubernetes에 배포된 Doris 클러스터에 데이터를 적재하려면, 외부에서 접근 가능한 BE 주소를 StreamLoad 데이터 적재 요청 주소로 설정해야 합니다.

### BE Service의 외부 접속 설정 {#configure-the-be-service-to-be-externally-accessible}

BE `Service`에 Kubernetes 클러스터 외부에서 접근할 수 있도록 [NodePort](install-config-cluster.md#nodeport) 또는 [LoadBalancer](install-config-cluster.md#loadbalancer) 설정 방법을 따릅니다. 그런 다음 `DorisCluster` 리소스를 업데이트합니다.

### BE 프록시 주소 설정 {#configure-the-be-proxy-address}

[NodePort 모드](#nodeport-mode) 또는 [LoadBalancer 모드](#loadbalancer-mode)에서 설명한 방법으로 Kubernetes 외부에서 접근 가능한 BE 주소와 BE의 `webserver_port`(기본값 8040)에 해당하는 포트를 확인합니다. NodePort 모드에서는 노드 IP와 노드 포트를 사용하고, LoadBalancer 모드에서는 `EXTERNAL-IP`와 8040을 사용합니다. 확인한 주소와 포트를 StreamLoad 데이터 적재 요청에 사용하도록 설정합니다.
