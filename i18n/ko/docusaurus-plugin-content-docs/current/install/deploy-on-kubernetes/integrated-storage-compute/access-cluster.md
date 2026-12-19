---
{
    "title": "04 Doris 클러스터에 접속하기",
    "language": "ko",
    "description": "Kubernetes에서 ClusterIP, NodePort, LoadBalancer 모드로 Doris 스토리지·컴퓨팅 통합형 클러스터에 접속하는 방법을 설명합니다. FE Pod에서 접속하는 방법, kubectl port-forward 사용법, 노드 포트와 로드 밸런서 포트의 차이, StreamLoad 접속 설정을 다룹니다.",
    "keywords": ["Doris 클러스터 접속", "MySQL 클라이언트", "ClusterIP", "NodePort", "LoadBalancer", "port-forward", "StreamLoad", "Service", "K8s"]
}
---

Doris Operator는 FE와 BE용 Kubernetes Service를 생성합니다. Service를 노출하는 방식은 `ClusterIP`, `NodePort`, `LoadBalancer`의 세 가지입니다. 이 문서에서는 `doriscluster-sample` 클러스터를 예로 들어 각 방식의 접속 방법을 설명합니다. 이 클러스터는 `doris` 네임스페이스에 있으며 [Doris 클러스터 배포](install-doris-cluster.md) 절차에 따라 생성한 것입니다.

최초 배포 직후에는 `root` 사용자의 비밀번호가 설정되어 있지 않습니다. Doris를 Kubernetes 클러스터 외부에 노출하기 전에 [root 사용자의 비밀번호를 설정합니다](install-config-cluster.md#set-the-root-user-password-after-cluster-deployment).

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
- `-service` 접미사가 붙은 Service는 클러스터 접속에 사용합니다. `doris-operator-service`는 Operator 자체의 Service로, Doris 클러스터와는 별개입니다.

### 2단계: Doris에 접속 {#step-2-access-doris}

클라이언트가 실행되는 위치에 따라 접속 방법을 선택합니다.

| 클라이언트 위치 | 접속 방법 |
| --- | --- |
| 필요에 따라 SQL을 실행하는 운영자 | FE Pod 안에서 FE 이미지에 포함된 MySQL 클라이언트를 사용합니다. |
| Kubernetes 클러스터 내부의 애플리케이션 | FE Service의 DNS 이름을 사용합니다. |
| MySQL 클라이언트가 설치된 로컬 컴퓨터 | `kubectl port-forward`로 FE 포트를 로컬 컴퓨터에 포워딩합니다. |

**FE Pod에서 접속하기**

FE 이미지에 MySQL 클라이언트가 포함되어 있으므로 별도의 클라이언트 이미지 없이 접속할 수 있습니다.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

**클러스터 내부 애플리케이션에서 접속하기**

Kubernetes 클러스터 내부의 애플리케이션은 아래 주소로 Doris에 접속합니다. 같은 네임스페이스에 있는 애플리케이션은 `doriscluster-sample-fe-service:9030`으로 접속할 수 있습니다.

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

**port-forward로 로컬 컴퓨터에서 접속하기**

로컬 컴퓨터에서 다음 명령을 실행해 FE의 9030 포트를 로컬 컴퓨터에 포워딩합니다. 명령이 계속 실행되므로 이 터미널을 열어 둡니다.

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

Doris 클러스터에 접속하려면 클러스터 노드의 IP 주소도 필요합니다.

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

NodePort 모드에서는 어느 노드의 IP 주소로든 노드 포트를 통해 Doris에 접속할 수 있습니다. 다음 예제에서는 노드 192.168.88.62와 쿼리 포트에 해당하는 노드 포트 31545를 사용해 Doris에 접속합니다.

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

`EXTERNAL-IP`는 로드 밸런서가 할당한 주소입니다. `PORT(S)`의 `9030:31545/TCP`는 로드 밸런서가 Service 포트 9030에서 연결을 수신한다는 뜻이며, 31545는 이때 함께 할당되는 노드 포트입니다.

`EXTERNAL-IP`가 계속 `<pending>` 상태라면 로드 밸런서가 아직 정상적으로 생성되지 않은 것입니다. 다음 명령으로 Events 항목을 확인합니다.

```shell
kubectl -n doris describe svc doriscluster-sample-fe-service
```

직접 관리하는 클러스터나 로컬 kind 클러스터처럼 로드 밸런서 컨트롤러가 없는 경우, Events 항목은 비어 있고 `EXTERNAL-IP`는 `<pending>` 상태로 남습니다. 이 경우 NodePort 모드를 사용합니다.

### 2단계: Doris에 접속 {#step-2-access-doris-2}

`EXTERNAL-IP`와 Service 포트 9030으로 접속합니다. 노드 포트 31545는 이 접속에 사용하지 않습니다.

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

## Kubernetes 외부에서 BE에 접속하기 {#access-be-from-outside-kubernetes}

일부 클라이언트는 먼저 FE에 접속한 뒤 FE의 안내에 따라 BE에 접속합니다. Stream Load는 HTTP 307 리디렉션을 따라 BE에 접속하고, Arrow Flight SQL 클라이언트는 BE에서 쿼리 결과를 가져옵니다. FE는 이들 클라이언트에 Kubernetes 내부의 BE 주소인 BE Pod의 호스트 이름을 알려 줍니다. Kubernetes 외부의 클라이언트는 이 주소에 접속할 수 없으므로 다음과 같이 구성합니다.

1. [NodePort 모드](#nodeport-mode) 또는 [LoadBalancer 모드](#loadbalancer-mode)에 설명된 대로 FE를 노출합니다.
2. BE Service를 통해 BE를 노출합니다. Service는 각 요청을 BE Pod 중 하나로 전달하는 프록시 역할을 합니다.
3. 아래의 Stream Load 및 Arrow Flight SQL 설명에 따라 Kubernetes 외부의 클라이언트가 BE에 접속할 때 사용할 주소를 Doris에 설정합니다.

아래 예제는 고정 노드 포트로 구성한 NodePort 모드를 사용합니다. 모든 노드가 해당 포트에서 연결을 수신하며, `192.168.88.62`는 그중 한 노드의 IP입니다. LoadBalancer 모드에서는 `EXTERNAL-IP`와 Service 포트를 사용합니다.

### BE Service 노출하기 {#expose-the-be-service}

BE Service를 [NodePort](install-config-cluster.md#nodeport) 또는 [LoadBalancer](install-config-cluster.md#loadbalancer)로 구성합니다. 예를 들어 Stream Load에 사용하는 `webserver_port`(8040)와 Arrow Flight SQL에 사용하는 `arrow_flight_sql_port`(8050)를 고정 노드 포트에 매핑합니다.

```yaml
spec:
  beSpec:
    service:
      type: NodePort
      servicePorts:
      - nodePort: 30040
        targetPort: 8040
      - nodePort: 30050
        targetPort: 8050
```

FE와 BE의 각 ConfigMap에 있는 `fe.conf`와 `be.conf`에 `arrow_flight_sql_port`가 설정된 경우에만 해당 Service에 Arrow Flight SQL 포트가 포함됩니다.

### Stream Load {#stream-load}

Doris 3.1.0부터 BE에 공개 엔드포인트를 설정할 수 있습니다. 공개 엔드포인트는 Kubernetes 외부의 클라이언트가 BE의 `webserver_port`에 접속할 때 사용하는 주소입니다. 모든 BE에서 공개 엔드포인트를 동일한 BE Service 주소로 설정합니다.

```sql
ALTER SYSTEM MODIFY BACKEND "doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local:9050"
    SET ("tag.location" = "default", "tag.public_endpoint" = "192.168.88.62:30040");
```

이 명령문은 BE의 모든 태그를 교체하므로 현재 `tag.location` 값을 함께 지정합니다. 이 값은 `Tag` 열에 표시되며 `SHOW BACKENDS`로 확인할 수 있습니다. `tag.location`을 생략하면 `Backend must have location type tag` 오류가 발생합니다.

그런 다음 `redirect-policy: public` 헤더를 포함한 Stream Load 요청을 FE에 보냅니다. FE는 요청을 공개 엔드포인트로 리디렉션하고, BE Service는 해당 요청을 BE에 전달합니다.

```shell
curl --location-trusted -u root:${password} \
    -H "Expect:100-continue" -H "redirect-policy: public" -H "column_separator:," \
    -T data.csv http://192.168.88.62:30080/api/${db}/${table}/_stream_load
```

- `redirect-policy`가 없으면 클라이언트가 FE에 접속할 때 사용한 IP가 공개 엔드포인트의 IP와 같은 경우에만 FE가 공개 엔드포인트로 리디렉션합니다. 예제에서는 FE 접속과 공개 엔드포인트 접속에 모두 같은 노드를 사용합니다. IP가 다르면 FE가 Kubernetes 내부의 BE 호스트 이름으로 리디렉션하므로 Kubernetes 외부에서는 데이터 적재가 실패합니다.
- BE를 스케일 아웃할 때처럼 나중에 추가된 BE에는 직접 설정하기 전까지 공개 엔드포인트가 없습니다. FE가 이런 BE에 데이터 적재 요청을 보내면 `public endpoint is null, please check be public endpoint config` 오류가 발생하며 데이터 적재가 실패합니다.
- 다른 리디렉션 정책과 각 정책에서 사용하는 BE 주소는 [복잡한 네트워크 환경에서 Stream Load 사용하기](../../../data-operate/import/load-best-practices/stream-load-in-complex-network.md)를 참조합니다.

Doris 3.1.0 이전 버전에서는 FE를 거치지 않고 BE Service의 `webserver_port`에 해당하는 주소와 포트로 Stream Load 요청을 직접 보냅니다.

### Arrow Flight SQL {#arrow-flight-sql}

Doris 2.1.8부터 BE는 모든 BE 앞단에 있는 프록시 주소를 Arrow Flight SQL 클라이언트에 반환할 수 있습니다. 쿼리 결과가 다른 BE에 있으면 요청을 받은 BE가 해당 결과를 가져옵니다. BE Service에서 `arrow_flight_sql_port`에 해당하는 주소와 포트를 `be.conf`에 추가합니다. 이 파일은 [BE ConfigMap](install-config-cluster.md#be-customized-startup-configuration)에 있습니다. 그런 다음 BE를 재시작합니다.

```text
arrow_flight_sql_port = 8050
public_host = 192.168.88.62
arrow_flight_sql_proxy_port = 30050
```

그런 다음 Arrow Flight SQL 클라이언트를 FE의 Arrow Flight SQL 포트에 연결합니다. 예를 들어 `grpc://192.168.88.62:30070`은 FE Service가 8070을 노드 포트 30070에 매핑한 경우의 접속 주소입니다. 자세한 내용은 [여러 BE가 동일한 외부 접속 IP를 공유하는 구성](../../../connection-integration/arrow-flight-sql.md#multiple-bes-sharing-the-same-external-access-ip)을 참조합니다.

### 제한 사항 {#limitations}

Thrift 포트(`be_port`, 9060)를 통해 BE에서 데이터를 직접 읽는 클라이언트는 프록시를 경유할 수 없습니다. Spark Doris Connector와 Flink Doris Connector가 Thrift로 데이터를 읽는 경우가 이에 해당합니다. 각 요청이 데이터를 보유한 BE에 도달해야 하기 때문입니다. 이러한 클라이언트는 Kubernetes 내부에서 실행하거나 클라이언트에서 모든 BE에 접속할 수 있도록 구성합니다.
