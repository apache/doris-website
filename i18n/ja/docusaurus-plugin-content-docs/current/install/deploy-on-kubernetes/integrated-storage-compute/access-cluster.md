---
{
    "title": "04 Doris クラスターへのアクセス",
    "language": "ja",
    "description": "Kubernetes 上のストレージ・コンピュート統合型 Doris クラスターに ClusterIP、NodePort、LoadBalancer の各モードでアクセスする方法を説明します。FE Pod からの接続、kubectl port-forward の使い方、ノードポートとロードバランサーのポートの違い、StreamLoad のアクセス設定も扱います。",
    "keywords": ["Doris クラスターへのアクセス", "MySQL クライアント", "ClusterIP", "NodePort", "LoadBalancer", "port-forward", "StreamLoad", "Service", "K8s"]
}
---

Doris Operator は FE と BE のそれぞれに Kubernetes の Service を作成します。Service を公開する方式には `ClusterIP`、`NodePort`、`LoadBalancer` の三つがあります。ここでは、`doriscluster-sample` クラスターを例に、各方式でのアクセス方法を説明します。このクラスターは、`doris` 名前空間に [Doris クラスターのデプロイ](install-doris-cluster.md) の手順で作成したものです。

初回デプロイ直後は、`root` ユーザーにパスワードが設定されていません。Doris を Kubernetes クラスターの外部に公開する前に、[root ユーザーのパスワードを設定](install-config-cluster.md#set-the-root-user-password-after-cluster-deployment)してください。

## ClusterIP モード {#clusterip-mode}

Kubernetes 上の Doris は、デフォルトで [ClusterIP アクセスモード](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip)を使用します。このモードでは、Kubernetes クラスターの内部からのみアクセスできる内部アドレスが割り当てられます。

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

- 接尾辞が `-internal` の Service は、ハートビートやデータ交換など、Doris の内部通信に使用します。クライアントからのアクセスには使用しません。
- 接尾辞が `-service` の Service は、クラスターへのアクセスに使用します。`doris-operator-service` は Operator 自体の Service であり、Doris クラスターには含まれません。

### ステップ 2：Doris にアクセスする {#step-2-access-doris}

クライアントの実行場所に応じてアクセス方法を選びます。

| クライアントの実行場所 | アクセス方法 |
| --- | --- |
| 運用担当者がその場で SQL を実行する場合 | FE Pod 内で、FE イメージに含まれる MySQL クライアントを使用する |
| Kubernetes クラスター内のアプリケーション | FE Service の DNS 名を使用する |
| MySQL クライアントをインストールしたローカルマシン | `kubectl port-forward` で FE のポートをローカルマシンに転送する |

**FE Pod 内から接続する**

FE イメージには MySQL クライアントが含まれているため、クライアント用のイメージを別途用意する必要はありません。

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

**クラスター内のアプリケーションからアクセスする**

Kubernetes クラスター内のアプリケーションは、次のアドレスで Doris に接続できます。FE Service と同じ名前空間にあるアプリケーションは、`doriscluster-sample-fe-service:9030` を使用できます。

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

**port-forward を使ってローカルマシンからアクセスする**

ローカルマシンで次のコマンドを実行し、FE のポート 9030 をローカルマシンに転送します。コマンドは実行を続けるので、このターミナルを開いたままにしてください。

```shell
kubectl -n doris port-forward svc/doriscluster-sample-fe-service 9030:9030
```

別のターミナルを開き、ローカルの MySQL クライアントで接続します。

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

`EXTERNAL-IP` は、ロードバランサーによって割り当てられたアドレスです。`PORT(S)` の `9030:31545/TCP` は、ロードバランサーが Service のポート 9030 で待ち受け、同時にノードポート 31545 が割り当てられることを示します。

`EXTERNAL-IP` が `<pending>` のままの場合、ロードバランサーはまだ正常に作成されていません。次のコマンドでイベントを確認します。

```shell
kubectl -n doris describe svc doriscluster-sample-fe-service
```

クラスターにロードバランサーコントローラーがない場合（セルフマネージドクラスターやローカルの kind クラスターなど）、イベントは表示されず、`EXTERNAL-IP` は `<pending>` のままです。この場合は NodePort モードを使用してください。

### ステップ 2：Doris にアクセスする {#step-2-access-doris-2}

接続には `EXTERNAL-IP` と Service のポート 9030 を使用します。31545 はノードポートです。

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

## Kubernetes にデプロイした Doris に StreamLoad でアクセスする {#using-streamload-to-access-doris-deployed-on-kubernetes}

Doris は StreamLoad によるデータロードに対応しています。クライアントと Doris クラスターが同じ LAN 内にある場合、クライアントは FE のアドレスをリクエスト先として直接指定できます。FE サービスはリクエストを受け取ると、HTTP ステータスコード 307 とアクセス可能な BE のアドレスを返し、そのアドレスにデータロードのリクエストを送るようクライアントに指示します。Kubernetes にデプロイした Doris クラスターは、Kubernetes 内部からのみアクセスできるアドレスを使って通信します。StreamLoad のリクエスト先にアクセス可能な FE のアドレスを設定しても、FE がリダイレクトで返す BE のアドレスには Kubernetes 内部からしかアクセスできないため、Kubernetes 外部のクライアントからのデータロードは失敗します。

Kubernetes 外部のクライアントから StreamLoad を使って Kubernetes 上の Doris クラスターにデータをロードするには、外部からアクセス可能な BE のアドレスを StreamLoad のリクエスト先として設定する必要があります。

### BE の Service に外部からアクセスできるようにする {#configure-the-be-service-to-be-externally-accessible}

BE の `Service` に Kubernetes クラスターの外部からアクセスできるように、[NodePort](install-config-cluster.md#nodeport) または [LoadBalancer](install-config-cluster.md#loadbalancer) の手順に従って設定し、`DorisCluster` リソースを更新します。

### BE のプロキシアドレスを設定する {#configure-the-be-proxy-address}

[NodePort モード](#nodeport-mode)または [LoadBalancer モード](#loadbalancer-mode)の手順に従い、Kubernetes の外部からアクセスできる BE のアドレスと、BE の `webserver_port`（デフォルトは 8040）に対応するポートを取得します。NodePort モードではノードの IP アドレスとノードポートを使用し、LoadBalancer モードでは `EXTERNAL-IP` とポート 8040 を使用します。取得したアドレスとポートを、StreamLoad でデータロードを行う際のリクエスト先として設定します。
