---
{
    "title": "FQDN",
    "language": "ja",
    "description": "Apache Doris で FQDN（完全修飾ドメイン名）モードを有効にする方法を説明します。新規クラスタの構築、既存クラスタの移行、Kubernetes へのデプロイ、サーバーの IP アドレス変更を扱います。"
}
---

<!-- Knowledge type: Operational steps / Configuration parameters -->
<!-- Applicable scenarios: Cluster deployment / Node changes / Kubernetes deployment -->

この記事では、Apache Doris クラスタで FQDN（Fully Qualified Domain Name、完全修飾ドメイン名）を有効にする方法を説明します。FQDN とは、インターネット上の特定のコンピューターやホストを示す完全なドメイン名です。

FQDN を有効にすると、Doris のノード間通信はすべて FQDN に基づいて行われます。ノードを追加するときは、FQDN を直接指定します。たとえば、BE ノードを追加するには、次のコマンドを実行します。

```sql
ALTER SYSTEM ADD BACKEND "be_host:heartbeat_service_port";
```

FQDN モードでは、`be_host` に BE ノードの FQDN を設定する必要があります。IP アドレスは指定しないでください。

## 適用シナリオ {#applicable-scenarios}

<!-- Knowledge type: Architecture decision -->

| シナリオ | 説明 | 対応するセクション |
| --- | --- | --- |
| 新規クラスタのデプロイ | クラスタの新規構築時に FQDN を有効にしておくと、後から移行する必要がありません。 | [新規クラスタで FQDN を有効にする](#enable-fqdn-on-a-new-cluster) |
| Kubernetes へのデプロイ | Pod の再起動後に IP アドレスが変わる場合でも、ドメイン名は維持されます。FQDN を使うことで、サービスを継続できます。 | [K8s に Doris をデプロイする](#deploy-doris-on-k8s) |
| サーバーの IP アドレス変更 | ネットワークインターフェースの切り替えやマシンの交換時に、Doris のメタデータを変更する必要がありません。 | [サーバーの IP アドレス変更](#server-ip-change) |
| 既存クラスタの移行 | IP アドレスを使って稼働しているクラスタを FQDN モードに切り替えます。 | [既存クラスタで FQDN を有効にする](#enable-fqdn-on-an-existing-cluster) |

## 前提条件 {#prerequisites}

<!-- Knowledge type: Pre-deployment checks -->

FQDN を有効にする前に、次の条件を満たす必要があります。

- `enable_fqdn_mode = true` を `fe.conf` に設定します。
- クラスタ内のすべてのマシンにホスト名を設定します。
- クラスタ内の各マシンの `/etc/hosts` ファイルに、他のすべてのマシンの IP アドレスと FQDN の対応を記載します。
- `/etc/hosts` ファイルに同じ IP アドレスを重複して記載しないでください。

## 新規クラスタで FQDN を有効にする {#enable-fqdn-on-a-new-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: New cluster deployment -->

3 FE + 3 BE 構成のクラスタを例に、デプロイ手順を示します。

1. **マシンを準備します。** クラスタの規模に合わせて必要な台数を用意します（この例では 6 台）。

2. **ホスト名が一意であることを確認します。** 各マシンで `host` コマンドを実行し、結果がマシンごとに異なることを確認します。6 台のマシンのホスト名を `fe1`、`fe2`、`fe3`、`be1`、`be2`、`be3` とします。

3. **`/etc/hosts` を設定します。** 6 台すべてのマシンで、6 つすべての FQDN に対応する実際の IP アドレスを `/etc/hosts` に設定します。

    ```text
    172.22.0.1 fe1
    172.22.0.2 fe2
    172.22.0.3 fe3
    172.22.0.4 be1
    172.22.0.5 be2
    172.22.0.6 be3
    ```

4. **ネットワークの疎通を確認します。** 任意のノード（たとえば `fe1`）で `ping fe2` を実行します。名前解決で正しい IP アドレスが得られ、対象ノードと通信できれば、ネットワークの準備は完了です。

5. **FQDN を有効にします。** 各 FE ノードの `fe.conf` を次のように設定します。

    ```text
    enable_fqdn_mode = true
    ```

6. **クラスタをデプロイします。** [手動デプロイ](../../install/deploy-manually/integrated-storage-compute-deploy-manually)の手順に従って、FE / BE のデプロイを完了します。

7. **必要に応じて Broker を追加します。** 選択したマシンに Broker をデプロイし、次のコマンドを実行します。

    ```sql
    ALTER SYSTEM ADD BROKER broker_name "fe1:8000","be1:8000",...;
    ```

## K8s に Doris をデプロイする {#deploy-doris-on-k8s}

<!-- Knowledge type: Architecture decision -->
<!-- Applicable scenarios: Kubernetes deployment -->

Kubernetes 環境では、Pod が予期せず再起動すると IP アドレスが変わる場合があります。ドメイン名は再起動後も維持されます。Doris で FQDN を有効にすると、この性質を利用して、Pod の再起動後もサービスにアクセスできます。

Kubernetes へのデプロイでサポートされるのは FQDN モードのみです。ConfigMap で `fe.conf` を提供する場合は、`enable_fqdn_mode = true` を設定する必要があります。また、BE、CN、Broker では環境変数 `HOST_TYPE=IP` を設定しないでください。Kubernetes 上で IP モードで稼働しているクラスタを FQDN モードに移行するには、[FQDN モードへの移行](../../install/deploy-on-kubernetes/integrated-storage-compute/migrate-to-fqdn.md)を参照してください。

K8s に Doris をデプロイする詳しい手順については、[K8s に Doris をデプロイする](../../install/deploy-on-kubernetes/integrated-storage-compute/install-doris-cluster.md)を参照してください。

## サーバーの IP アドレス変更 {#server-ip-change}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Node IP change / Network interface switch / Machine replacement -->

「新規クラスタで FQDN を有効にする」の手順に従ってデプロイした後、ネットワークインターフェースの切り替えやマシンの交換などでマシンの IP アドレスを変更する場合は、すべてのマシンの `/etc/hosts` ファイルを更新するだけで対応できます。Doris クラスタのメタデータを変更する必要はありません。

## 既存クラスタで FQDN を有効にする {#enable-fqdn-on-an-existing-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Migration of existing cluster -->

**バージョンの前提条件**として、現在の Doris バージョンが次の構文をサポートしている必要があります。

```sql
ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
```

現在のバージョンでこの構文を使えない場合は、先にこの構文をサポートするバージョンにアップグレードしてください。

:::caution
次の操作を実行するには、クラスタに少なくとも 3 台の Follower ノードが必要です。この条件を満たさない場合、クラスタは正常に起動しません。
:::

### FE ノードで FQDN を有効にする {#enable-fqdn-on-fe-nodes}

Follower ノードと Observer ノードに対して、次の操作を一台ずつ実行します。**Master ノードは最後に操作してください。**

1. **ノードを停止します。** 対象ノードの FE プロセスを停止します。

2. **ノードの状態を確認します。** MySQL クライアントで `SHOW FRONTENDS` を実行し、対象の FE ノードの `Alive` が `false` に変わったことを確認します。

3. **FQDN を設定します。** 次の SQL を実行します（Master ノードを停止すると、新しい Master が自動的に選出されます。その場合は、新しい Master でこの文を実行します）。

    ```sql
    ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
    ```

4. **ノードの設定を変更します。** 停止したノードの FE ルートディレクトリにある `conf/fe.conf` を編集し、次の設定を追加します。

    ```text
    enable_fqdn_mode = true
    ```

    この設定を追加してもノードが正常に起動しない場合は、`enable_fqdn_mode = true` を**すべて**の FE の `fe.conf` に追加してから、先ほど停止した FE ノードを起動します。

5. **ノードを起動します。** FE プロセスを起動し、ノードをクラスタに再参加させます。

### BE ノードで FQDN を有効にする {#enable-fqdn-on-be-nodes}

BE ノードで FQDN を有効にする際に、ノードを再起動する必要はありません。MySQL クライアントから次のコマンドを実行します。

```sql
ALTER SYSTEM MODIFY BACKEND "<backend_ip>:<HeartbeatPort>" HOSTNAME "<be_hostname>";
```

`HeartbeatPort` のポート番号がわからない場合は、`SHOW BACKENDS` コマンドで確認できます。

## よくある質問 {#faq}

<!-- Knowledge type: Troubleshooting -->

### Q: 設定項目 `enable_fqdn_mode` は自由に変更できますか？ {#q-can-the-enable_fqdn_mode-configuration-item-be-changed-at-will}

いいえ、自由に変更することはできません。IP アドレスを使って稼働しているクラスタを FQDN モードに切り替えるには、[既存クラスタで FQDN を有効にする](#enable-fqdn-on-an-existing-cluster)の手順に従ってください。

### Q: Follower ノードが 3 台未満でも FQDN を有効にできますか？ {#q-can-fqdn-be-enabled-when-there-are-fewer-than-3-follower-nodes}

いいえ。既存クラスタの移行手順を実行するには、クラスタに少なくとも 3 台の Follower ノードが必要です。この条件を満たさない場合、クラスタは正常に起動しません。

### Q: サーバーの IP アドレスを変更した後、Doris のメタデータを変更する必要はありますか？ {#q-does-doris-metadata-need-to-be-modified-after-a-server-ip-change}

いいえ。すべてのマシンの `/etc/hosts` で、IP アドレスと FQDN の対応を更新するだけで済みます。

### Q: ノードを追加するとき、`be_host` には何を設定すればよいですか？ {#q-what-should-be_host-be-set-to-when-adding-a-node}

FQDN を有効にした後は、`be_host` に BE ノードの FQDN を設定する必要があります。IP アドレスは指定しないでください。
