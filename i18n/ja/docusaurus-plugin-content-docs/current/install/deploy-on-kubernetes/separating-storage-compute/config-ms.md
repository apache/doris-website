---
{
    "title": "MetaService の設定",
    "language": "ja",
    "description": "メタデータ管理コンポーネントである MetaService の設定方法を詳しく説明します。FoundationDB へのアクセス、イメージ、リソース、起動パラメーター、サービスプローブのタイムアウトの設定を取り上げます。",
    "keywords": ["Doris", "ストレージとコンピューティングの分離", "Kubernetes", "MetaService", "FoundationDB", "メタデータ", "設定"]
}
---

FDB へのアクセスを設定する前に、FDB サーバーのバージョン系列と互換性のあるクライアントが MetaService のビルドに含まれていることを確認してください。Operator のクライアントをインストールしても、MetaService は更新されません。バージョンを固定したインストール手順と、互換性に応じた選択肢については、[FoundationDB のデプロイ](install-fdb.md)を参照してください。個別の Doris クラスターを削除する際は、共有 FDB を残してください。

## この章で学ぶこと {#what-you-will-learn-in-this-chapter}

- MetaService が FoundationDB にアクセスするための接続情報を設定する
- MetaService のイメージバージョンをカスタマイズする
- MetaService に適切なコンピューティングリソースを割り当てる
- ConfigMap を使用して MetaService の起動パラメーターをカスタマイズする
- MetaService のライブネスプローブのタイムアウトと起動タイムアウトを設定する

## 概要 {#overview}

MetaService は、Doris のストレージ・コンピューティング分離型クラスターでメタデータを管理するコンポーネントです。クラスター内部でのみ使用され、外部には公開されません。ステートレスなサービスで、通常はアクティブ・スタンバイ構成でデプロイされます。この章では、`DorisDisaggregatedCluster` リソースで MetaService を設定する方法を説明します。

設定項目の一覧を以下に示します。

| 設定内容 | 設定フィールド | 必須かどうか | 適用条件 |
|----------|----------|----------|----------|
| FoundationDB への接続 | `fdb.configMapNamespaceName` または `fdb.address` | 必須 | すべてのケース |
| イメージのカスタマイズ | `image` | 任意 | デプロイ例のイメージバージョンが要件を満たさない場合 |
| コンピューティングリソースの割り当て | `requests` / `limits` | 任意 | CPU とメモリの使用量を制限する必要がある場合 |
| 起動パラメーターのカスタマイズ | `configMaps` | 任意 | デフォルトの起動パラメーターを変更する必要がある場合 |
| ライブネスプローブのタイムアウト | `liveTimeout` | 任意 | デフォルトの 180 秒が要件を満たさない場合 |
| 起動タイムアウト | `startTimeout` | 任意 | デフォルトの 300 秒が要件を満たさない場合 |

## 1. FoundationDB に接続する {#1-connect-to-foundationdb}

MetaService はメタデータの保存に FoundationDB を使用するため、FoundationDB へのアクセス情報を設定する必要があります。FoundationDB のデプロイ方式に応じて、設定方法は二通りあります。

| FoundationDB のデプロイ方式 | 推奨される設定方法 | 設定フィールド |
|----------------------|--------------|----------|
| `fdb-kubernetes-operator` を使用して Kubernetes 上にデプロイ | Operator が自動生成する ConfigMap を参照する | `fdb.configMapNamespaceName` |
| 物理マシンに直接デプロイ | アクセスアドレスを直接指定する | `fdb.address` |

### 方法 1. ConfigMap でアクセス情報を設定する {#method-1-configure-access-information-through-a-configmap}

FoundationDB クラスターが `fdb-kubernetes-operator` を使用してデプロイされている場合は、Operator が自動生成する ConfigMap をそのまま使用できます。この ConfigMap には FoundationDB のアクセスアドレスが含まれています。

```yaml
spec:
  metaService:
    fdb:
      configMapNamespaceName:
        name: ${foundationdbConfigMapName}
        namespace: ${namespace}
```

各パラメーターの意味は次のとおりです。

- `${foundationdbConfigMapName}` は ConfigMap の名前です。
- `${namespace}` は FoundationDB がデプロイされている名前空間です。

`fdb-kubernetes-operator` が生成した ConfigMap を確認する方法については、FoundationDB のデプロイを扱う章の「[FoundationDB へのアクセス情報を含む ConfigMap を取得する](install-fdb.md#get-the-configmap-that-contains-foundationdb-access-information)」を参照してください。

### 方法 2. アクセスアドレスを直接設定する {#method-2-configure-the-access-address-directly}

FoundationDB が物理マシンにデプロイされている場合は、MetaService の設定でアクセスアドレスを直接指定できます。

```yaml
spec:
  metaService:
    fdb:
      address: ${fdbEndpoint}
```

パラメーターの意味は次のとおりです。

- `${fdbEndpoint}` は FoundationDB の接続文字列です。形式は `<description>:<ID>@<IP>:<port>[,<IP>:<port>...]` です。

接続文字列の取得方法と、ネットワークおよびバージョンの要件については、[既存の FoundationDB を使用する](install-doris-cluster.md#use-existing-fdb)を参照してください。物理マシンに FoundationDB をデプロイする手順については、[ストレージ・コンピューティング分離型クラスターを手動でデプロイする](../../deploy-manually/separating-storage-compute-deploy-manually)を参照してください。

## 2. イメージをカスタマイズする {#2-customize-the-image}

デプロイ例で MetaService に設定されているイメージは、最新バージョンとは限りません。イメージのバージョンを指定するには、次の形式を使用します。

```yaml
spec:
  metaService:
    image: ${msImage}
```

パラメーターの意味は次のとおりです。

- `${msImage}` には、デプロイする MetaService のイメージを指定します。Doris 公式の [MetaService イメージ](https://hub.docker.com/r/apache/doris)を使用してください。イメージタグには `ms` プレフィックスが付きます。

## 3. コンピューティングリソースを割り当てる {#3-allocate-compute-resources}

Kubernetes のリソース制限を使用して、MetaService に適切な CPU とメモリを割り当てます。次の例では、MetaService の CPU を 4 コアに、メモリを 4Gi に制限します。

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

上記の設定を[デプロイ対象の DorisDisaggregatedCluster リソース](./install-doris-cluster.md#ddc-manifest)に適用します。

## 4. 起動設定をカスタマイズする {#4-customize-startup-configuration}

デフォルトの起動パラメーターが要件を満たさない場合は、ConfigMap を使用してカスタムの起動設定ファイルをマウントできます。Doris-Operator では、各コンポーネントの起動設定ファイルを ConfigMap 経由でマウントすることで、起動設定をカスタマイズできます。

設定の流れは次のとおりです。

| 段階 | 説明 |
|------|------|
| 入力 | カスタムの `doris_cloud.conf` 設定ファイル |
| 操作 | ConfigMap を作成し、`/etc/doris` ディレクトリにマウントする |
| 出力 | MetaService がカスタム設定で起動する |

:::tip ヒント
Doris-Operator が MetaService の起動設定に FoundationDB 関連の項目を自動で設定するため、起動設定をカスタマイズする際は `fdb_cluster` を設定しないでください。
:::

### 手順 1. カスタム ConfigMap を作成する {#step-1-create-a-custom-configmap}

起動設定ファイルの名前は `doris_cloud.conf` にする必要があります。以下に例を示します。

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

### 手順 2. カスタムの起動設定をマウントする {#step-2-mount-the-custom-startup-configuration}

`DorisDisaggregatedCluster` リソースで、`metaService.configMaps` を使用して上記の ConfigMap をマウントします。

```yaml
spec:
  metaService:
    configMaps:
    - name: ${msConfigMapName}
      mountPath: /etc/doris
```

各パラメーターの意味は次のとおりです。

- `${msConfigMapName}` は MetaService の起動設定を含む ConfigMap の名前です。
- `mountPath` に指定するマウント先は `/etc/doris` である必要があります。

上記の設定を、デプロイする [DorisDisaggregatedCluster リソース](./install-doris-cluster.md#ddc-manifest)に適用します。

### 管理用 HTTP トークンをカスタマイズする {#ms-http-token}

`http_token` は、MetaService の管理用 HTTP API へのリクエストの認証に使用します。デフォルト値は `greedisgood9999` です。例の `<custom-http-token>` を独自の値に置き換え、`doris_cloud.conf` のほかの設定は保持してください。ファイルを ConfigMap の `doris_cloud.conf` キーに格納し、上記の手順に従って `spec.metaService.configMaps` でその ConfigMap を参照します。

すべての MetaService レプリカに同じトークンを適用し、各レプリカを再起動して起動設定を読み込ませます。API クライアントは、`token` クエリパラメーターでその値を渡す必要があります。Doris Operator も、管理用 HTTP リクエストに使用する `http_token` を参照先の MS ConfigMap から読み取ります。Pod 内のファイルだけを変更すると、Operator 側と MetaService 側の設定が一致しなくなります。

FE と BE のメタデータ RPC の設定には、この管理用 HTTP トークンは不要です。`spec.authSecret` に含まれる SQL 管理用の認証情報は、`http_token` とは別です。

## 5. サービスプローブのタイムアウトを設定する {#5-configure-service-probe-timeouts}

Doris Operator には、ストレージ・コンピューティング分離型クラスターのサービス向けに二つのタイムアウトパラメーターがあります。

| プローブの種類 | 設定フィールド | デフォルト値 | 適用段階 | 発動条件 |
|----------|----------|--------|----------|----------|
| ライブネスプローブ（LivenessProbe） | `liveTimeout` | 180 秒 | サービスの稼働中 | プローブの失敗がしきい値を超えて続くと、サービスが強制的に再起動される |
| 起動タイムアウト | `startTimeout` | 300 秒 | サービスの起動中 | 起動時間がしきい値を超えると、サービスが強制的に再起動される |

### ライブネスプローブのタイムアウト設定 {#liveness-probe-timeout-configuration}

ライブネスプローブは、サービスの稼働状態を監視します。以下は、ライブネスプローブのタイムアウトを 30 秒に設定する例です。

```yaml
spec:
  metaService:
    liveTimeout: 30
```

### 起動タイムアウトの設定 {#startup-timeout-configuration}

起動タイムアウトは、サービスの起動に時間がかかりすぎる場合に対処するための設定です。以下は、起動タイムアウトを 120 秒に設定する例です。

```yaml
spec:
  metaService:
    startTimeout: 120
```
