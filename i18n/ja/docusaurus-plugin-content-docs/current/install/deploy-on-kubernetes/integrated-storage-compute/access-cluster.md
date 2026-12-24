---
{
    "title": "04 Doris クラスターへのアクセス",
    "language": "ja",
    "description": "Kubernetes 上のストレージ・コンピュート統合型 Doris クラスターに ClusterIP、NodePort、LoadBalancer の各モードでアクセスする方法を説明します。FE Pod からの接続、kubectl port-forward の使い方、ノードポートとロードバランサーのポートの違い、StreamLoad のアクセス設定も扱います。",
    "keywords": ["Doris クラスターへのアクセス", "MySQL クライアント", "ClusterIP", "NodePort", "LoadBalancer", "port-forward", "StreamLoad", "Service", "K8s"]
}
---

Doris Operator は FE と BE のそれぞれに Kubernetes の Service を作成します。Service を公開する方式には `ClusterIP`、`NodePort`、`LoadBalancer` の三つがあります。ここでは、`doriscluster-sample` クラスターを例に、各方式でのアクセス方法を説明します。このクラスターは、`doris` 名前空間に [Doris クラスターのデプロイ](install-doris-cluster.md) の手順で作成したものです。

初回のデプロイ後は、`root` ユーザーにパスワードが設定されていません。Doris を Kubernetes クラスターの外部に公開する前に、[root ユーザーのパスワードを設定](install-config-cluster.md#set-the-root-user-password-after-cluster-deployment)してください。

## ClusterIP モード {#clusterip-mode}

Kubernetes 上の Doris は、デフォルトで [ClusterIP アクセスモード](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip)を使用します。ClusterIP アクセスモードでは、Kubernetes クラスターの内部からのみアクセスできる内部アドレスが割り当てられます。

### ステップ 1：Service を確認する {#step-1-get-the-service}

クラスターのデプロイ後、次のコマンドを実行して、Doris Operator が作成した Service を確認します。

```shell
kubectl -n doris get svc
```

結果は次のとおりです。

```text
NAME                              TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                               AGE
doris-operator-service            ClusterIP   10.96.125.220   <none>        443/TCP                               37m
doriscluster-sample-be-internal   ClusterIP   None            <none>        9050/TCP                              116s
doriscluster-sample-be-service    ClusterIP   10.96.154.191   <none>        9060/TCP,8040/TCP,9050/TCP,8060/TCP   116s
doriscluster-sample-fe-internal   ClusterIP   None            <none>        9030/TCP                              3m9s
doriscluster-sample-fe-service    ClusterIP   10.96.181.183   <none>        8030/TCP,9020/TCP,9030/TCP,9010/TCP   3m9s
```

FE と BE には、それぞれ二種類の Service があります。

- 接尾辞が `-internal` の Service は、ハートビートやデータ交換などの Doris の内部通信に使用します。クライアントからのアクセスには使用しません。
- 接尾辞が `-service` の Service は、クラスターへのアクセスに使用します。`doris-operator-service` は Operator の Service であり、Doris クラスターには含まれません。

### ステップ 2：Doris にアクセスする {#step-2-access-doris}

クライアントの実行場所に応じてアクセス方法を選びます。

| クライアントの実行場所 | アクセス方法 |
| --- | --- |
| 運用担当者がアドホックに SQL を実行する場合 | FE Pod 内で、FE イメージに含まれる MySQL クライアントを使用する |
| Kubernetes クラスター内のアプリケーション | FE Service の DNS 名を使用する |
| MySQL クライアントをインストールしたローカルマシン | `kubectl port-forward` で FE のポートをローカルマシンに転送する |

**FE Pod 内から接続する**

FE イメージには MySQL クライアントが含まれているため、クライアント用のイメージを別途用意する必要はありません。

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

**クラスター内のアプリケーションからアクセスする**

Kubernetes クラスター内のアプリケーションは、次のアドレスで Doris に接続します。FE Service と同じ名前空間にあるアプリケーションは、`doriscluster-sample-fe-service:9030` を使用できます。

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

**port-forward を使ってローカルマシンからアクセスする**

ローカルマシンで次のコマンドを実行し、FE のポート 9030 をローカルマシンに転送します。コマンドは実行を続けるため、このターミナルを開いたままにしてください。

```shell
kubectl -n doris port-forward svc/doriscluster-sample-fe-service 9030:9030
```

別のターミナルで、ローカルの MySQL クライアントを使って接続します。

```shell
mysql -h 127.0.0.1 -P 9030 -uroot
```

`port-forward` は一時的なデバッグに適しています。接続は Kubernetes API サーバーを経由するため、アプリケーションからの長期的なアクセスには適していません。

## NodePort モード {#nodeport-mode}

[NodePort アクセスモードの設定](install-config-cluster.md#nodeport)に従って `DorisCluster` リソースを設定した後、次の手順で MySQL プロトコルを使って FE にアクセスします。

### ステップ 1：Service を確認する {#step-1-get-the-service-1}

```shell
kubectl -n doris get svc
```

結果は次のとおりです。

```text
NAME                              TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP   None             <none>        9030/TCP                                                      2d
doriscluster-sample-fe-service    NodePort    10.152.183.58    <none>        8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP   None             <none>        9050/TCP                                                      2d
doriscluster-sample-be-service    NodePort    10.152.183.244   <none>        9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`PORT(S)` の `9030:31545/TCP` は、Service のポート 9030 がノードポート 31545 にマッピングされていることを示します。

### ステップ 2：Doris にアクセスする {#step-2-access-doris-1}

Doris クラスターにアクセスするには、クラスター内のノードの IP アドレスも必要です。

```shell
kubectl get nodes -o wide
```

結果は次のとおりです。

```text
NAME   STATUS   ROLES           AGE   VERSION   INTERNAL-IP     EXTERNAL-IP   OS-IMAGE          KERNEL-VERSION          CONTAINER-RUNTIME
r60    Ready    control-plane   14d   v1.28.2   192.168.88.60   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r61    Ready    <none>          14d   v1.28.2   192.168.88.61   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r62    Ready    <none>          14d   v1.28.2   192.168.88.62   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r63    Ready    <none>          14d   v1.28.2   192.168.88.63   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
```

NodePort モードでは、任意のノードの IP アドレスとノードポートを使って Doris にアクセスできます。次の例では、ノードの IP アドレス 192.168.88.62 と、クエリポートに対応するノードポート 31545 を使用して Doris に接続します。

```shell
mysql -h 192.168.88.62 -P 31545 -uroot
```

クライアントからノードの IP アドレスに到達できる必要があります。Docker Desktop などのデスクトップ環境で動作する kind クラスターでは、通常、ホストからノードの IP アドレスに到達できないため、`port-forward` を使用してください。

## LoadBalancer モード {#loadbalancer-mode}

パブリッククラウドでは、[LoadBalancer アクセスモードの設定](install-config-cluster.md#loadbalancer)に従って `DorisCluster` リソースを設定した後、次の手順で MySQL プロトコルを使って FE にアクセスします。

### ステップ 1：Service を確認する {#step-1-get-the-service-2}

```shell
kubectl -n doris get svc
```

結果は次のとおりです。

```text
NAME                              TYPE           CLUSTER-IP       EXTERNAL-IP                                                                     PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP      None             <none>                                                                          9030/TCP                                                      2d
doriscluster-sample-fe-service    LoadBalancer   10.152.183.58    ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com         8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP      None             <none>                                                                          9050/TCP                                                      2d
doriscluster-sample-be-service    LoadBalancer   10.152.183.244   ac4828493dgrftb884g67wg4tb68gyut-1137823345.us-east-1.elb.amazonaws.com         9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`EXTERNAL-IP` は、ロードバランサーによって割り当てられたアドレスです。`PORT(S)` の `9030:31545/TCP` は、ロードバランサーが Service のポート 9030 で待ち受けることを示します。31545 は同時に割り当てられるノードポートです。

`EXTERNAL-IP` が `<pending>` のままの場合、ロードバランサーはまだ正常に作成されていません。次のコマンドを実行して、Events を確認します。

```shell
kubectl -n doris describe svc doriscluster-sample-fe-service
```

自己管理型クラスターやローカルの kind クラスターなど、ロードバランサーコントローラーがないクラスターでは、Events は空で、`EXTERNAL-IP` は `<pending>` のままになります。この場合は NodePort モードを使用してください。

### ステップ 2：Doris にアクセスする {#step-2-access-doris-2}

接続には `EXTERNAL-IP` と Service のポート 9030 を使用します。ノードポート 31545 は接続先に指定しません。

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

## Kubernetes の外部から BE にアクセスする {#access-be-from-outside-kubernetes}

まず FE に接続し、その後 BE に誘導されるクライアントもあります。Stream Load は HTTP 307 リダイレクトに従って BE に接続し、Arrow Flight SQL クライアントは BE からクエリ結果を取得します。FE がこれらのクライアントに返すアドレスは Kubernetes 内部の BE Pod のホスト名であり、Kubernetes 外部のクライアントはこのアドレスに到達できません。このようなクライアントからアクセスできるようにするには、次の手順に従ってください。

1. [NodePort モード](#nodeport-mode)または [LoadBalancer モード](#loadbalancer-mode)の手順に従って、FE を外部に公開します。
2. BE をその Service 経由で公開します。Service はプロキシとして機能し、各リクエストをいずれか一つの BE Pod に転送します。
3. Kubernetes 外部のクライアントが BE にアクセスする際のアドレスを Doris に設定します。Stream Load と Arrow Flight SQL の設定方法は後述します。

以下の例では、固定のノードポートを使う NodePort モードを使用します。各ノードがこれらのポートで待ち受け、`192.168.88.62` はそのうち一つのノードの IP アドレスです。LoadBalancer モードでは、`EXTERNAL-IP` と Service のポートを使用してください。

### BE の Service を公開する {#expose-the-be-service}

BE の Service を [NodePort](install-config-cluster.md#nodeport) または [LoadBalancer](install-config-cluster.md#loadbalancer) として設定します。たとえば、Stream Load が使用する `webserver_port`（8040）と、Arrow Flight SQL が使用する `arrow_flight_sql_port`（8050）を、それぞれ固定のノードポートにマッピングします。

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

FE と BE の Service に Arrow Flight SQL ポートが含まれるのは、それぞれの ConfigMap 内の `fe.conf` と `be.conf` に `arrow_flight_sql_port` が設定されている場合に限られます。

### Stream Load {#stream-load}

Doris 3.1.0 以降では、Kubernetes 外部のクライアントが BE の `webserver_port` にアクセスするための公開エンドポイントを BE に設定できます。すべての BE に、BE Service のアドレスを共通の公開エンドポイントとして設定します。

```sql
ALTER SYSTEM MODIFY BACKEND "doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local:9050"
    SET ("tag.location" = "default", "tag.public_endpoint" = "192.168.88.62:30040");
```

この SQL 文は BE のすべてのタグを置き換えるため、現在の `tag.location` も指定してください。値は `Tag` 列に表示されるので、`SHOW BACKENDS` を実行して確認してください。`tag.location` を指定しないと、`Backend must have location type tag` エラーが発生します。

続いて、`redirect-policy: public` ヘッダーを付けて Stream Load リクエストを FE に送信します。FE はリクエストを公開エンドポイントにリダイレクトし、BE の Service がそのリクエストを BE に転送します。

```shell
curl --location-trusted -u root:${password} \
    -H "Expect:100-continue" -H "redirect-policy: public" -H "column_separator:," \
    -T data.csv http://192.168.88.62:30080/api/${db}/${table}/_stream_load
```

- `redirect-policy` を指定しない場合、FE が公開エンドポイントにリダイレクトするのは、クライアントが FE への接続に使った IP アドレスが公開エンドポイントの IP アドレスと一致するときだけです。この例では、FE への接続先と公開エンドポイントの両方に同じノードを使用しています。それ以外の場合、FE は Kubernetes 内部の BE のホスト名にリダイレクトするため、Kubernetes 外部からのデータロードは失敗します。
- BE のスケールアウトなどで後から追加した BE には、設定するまで公開エンドポイントがありません。FE がそのような BE にデータロードのリクエストを転送すると、`public endpoint is null, please check be public endpoint config` エラーが発生し、データロードが失敗します。
- その他のリダイレクトポリシーと、各ポリシーが使用する BE のアドレスについては、[複雑なネットワーク環境での Stream Load](../../../data-operate/import/load-best-practices/stream-load-in-complex-network.md)を参照してください。

Doris 3.1.0 より前のバージョンでは、Stream Load リクエストを FE 経由ではなく、BE Service の `webserver_port` に対応するアドレスとポートに直接送信します。

### Arrow Flight SQL {#arrow-flight-sql}

Doris 2.1.8 以降では、BE はすべての BE へのアクセスを中継するプロキシのアドレスを Arrow Flight SQL クライアントに返せます。クエリ結果が別の BE にある場合は、リクエストを受け取った BE がその結果を取得します。BE Service で `arrow_flight_sql_port` に対応するアドレスとポートを `be.conf` に追加します。このファイルは [BE の ConfigMap](install-config-cluster.md#be-customized-startup-configuration) にあります。設定後、BE を再起動します。

```text
arrow_flight_sql_port = 8050
public_host = 192.168.88.62
arrow_flight_sql_proxy_port = 30050
```

続いて、Arrow Flight SQL クライアントを FE の Arrow Flight SQL ポートに接続します。たとえば、`grpc://192.168.88.62:30070` は、FE Service で 8070 をノードポート 30070 にマッピングしている場合の接続先です。詳細は、[複数の BE で同じ外部アクセス用 IP アドレスを共有する](../../../connection-integration/arrow-flight-sql.md#multiple-bes-sharing-the-same-external-access-ip)を参照してください。

### 制限事項 {#limitations}

Thrift ポート（`be_port`、9060）を使って BE から直接データを読み取るクライアントは、プロキシ経由では利用できません。Spark Doris Connector や Flink Doris Connector が Thrift 経由で読み取る場合も同様です。各リクエストが、データを保持する BE に届く必要があるためです。このようなクライアントは Kubernetes 内で実行するか、クライアントからすべての BE に到達できるようにしてください。
