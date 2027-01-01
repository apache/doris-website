---
{
    "title": "FoundationDB のデプロイ",
    "language": "ja",
    "description": "Kubernetes 上に、バージョンを固定した FoundationDB Operator とデータベースをインストールします。イメージのミラーリング、リソース計画、クライアントの互換性、デプロイ後の準備状況の確認についても説明します。",
    "keywords": [
        "Doris",
        "Kubernetes",
        "FoundationDB",
        "fdb-kubernetes-operator",
        "リソース",
        "VeloDB"
    ]
}
---

[FoundationDB](https://apple.github.io/foundationdb/#overview)（FDB）は、強い一貫性を提供する分散データベースです。Doris は、コンピュートとストレージを分離した構成で、メタデータの保存に FoundationDB を使用します。

Doris をデプロイする前に、FoundationDB サービスを用意してください。環境に応じて、次のデプロイ方法から選択します。

- マシンに直接デプロイする場合は、[手動デプロイガイド](../../deploy-manually/separating-storage-compute-deploy-manually.md)に従ってください。デプロイ後、MetaService から FoundationDB にアクセスできることを確認してください。
- Kubernetes 上に fdb-kubernetes-operator でデプロイする場合は、以下の手順に従ってください。

## 始める前に {#before-you-start}

Kubernetes 上に FoundationDB をデプロイするには、次のものを用意してください。

- CRD、RBAC リソース、ワークロードを作成する権限を持つ Kubernetes アカウント。
- 書き込み可能な SSD ストレージを提供する StorageClass と、以下のリソース要件を満たすノード。
- 正常に機能するクラスタ DNS と、MetaService から FDB Pod へのネットワーク接続。

このガイドの例では FDB 7.3.69 を使用します。MetaService には互換性のある 7.3 クライアントライブラリが必要です。使用している Doris のバージョンが 7.1 クライアントを使用する場合は、[FDB 7.1 の手順](#fdb-71)に従ってください。Operator のクライアントはコントローラー用です。これによって MetaService のクライアントライブラリが更新されることはありません。

:::tip
このガイドでは、FDB を新規にインストールする手順を説明します。FDB Operator がすでにインストールされている場合は、同じ名前空間を複数のコントローラーが管理しないよう、既存の Operator を再利用できるか確認してください。CRD はクラスタ全体に適用されるため、更新前に既存の FDB クラスタとの互換性を確認してください。既存クラスタのアップグレードは別途計画してください。
:::

## バージョンとイメージの入手元 {#versions-and-image-sources}

このガイドでは、[deployment examples provided by VeloDB FDB Operator](https://github.com/velodb-dev/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb) を使用します。CRD は同じリポジトリの [config/crd/bases](https://github.com/velodb-dev/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/crd/bases) ディレクトリにあり、Operator v2.35.0 に対応しています。毎回同じ内容を取得できるよう、このガイドのダウンロード URL はコミット `d062b417991432f511bf907ba8649bf919ebc17d`（`branch-2.35.0` ブランチ）に固定しています。互換性やデプロイ設定のカスタマイズについては、[sample guide](https://github.com/velodb-dev/fdb-kubernetes-operator/blob/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb/README.md) を参照してください。デプロイ例では、以下のイメージを使用します。

| コンポーネント | バージョン | VeloDB イメージ |
| --- | --- | --- |
| FDB Operator / 対応する CRD | v2.35.0 | `velodb/fdb-kubernetes-operator:v2.35.0` |
| コントローラーのクライアント初期化コンテナー / FDB データベース | 7.3.69 | `velodb/fdb-kubernetes-monitor:7.3.69` |

これらのイメージは linux/amd64 と linux/arm64 に対応しています。デプロイ例では `imageType: unified` を使用するため、FDB のメインコンテナーとサイドカーは Monitor イメージを共有します。コントローラーも、このイメージを使用してクライアントを初期化します。

このガイドで提供する CRD、Operator、クラスタのデプロイ例を組み合わせて使用してください。`config/samples/` 直下の汎用サンプルと Helm チャートは、それぞれ別のインストール方法です。そちらのコントローラー、クライアント、データベースの設定を、このガイドのバージョン固定の構成と混在させないでください。

## リソース計画 {#resource-planning}

FDB Operator と FDB クラスタの両方についてリソースを計画してください。Operator の requests と limits はどちらも **500m CPU / 256Mi**、クライアント初期化コンテナーの requests と limits はどちらも **10m CPU / 50Mi** です。

VeloDB FDB Operator のリポジトリには、単一レプリカ構成と二重レプリカ構成のクラスタ例があります。用途に応じて選択してください。

| 設定項目 | 単一レプリカ（開発用） | 二重レプリカ |
| --- | --- | --- |
| storage / log / stateless Pod の数 | 1 / 1 / 2 | 3 / 4 / 9 |
| Pod あたりのメインコンテナーの requests | 1 CPU / 1Gi | 1 CPU / 8Gi |
| Pod あたりのメインコンテナーの limits | 1 CPU / 2Gi | 2 CPU / 8Gi |
| Pod あたりのサイドカーの requests = limits | 100m CPU / 256Mi | 100m CPU / 256Mi |
| storage / log Pod あたりの PVC 容量 | 10Gi / 10Gi | 200Gi / 100Gi |
| Pod / PVC の総数 | 4 / 2 | 16 / 7 |
| サイドカーを含む requests の合計 | **4.4 CPU / 5Gi** | **17.6 CPU / 132Gi** |
| PVC の要求容量の合計 | 20Gi | 1000Gi |

表の合計にはサイドカーが含まれます。Operator、MS/FE/BE、Kubernetes のオーバーヘッドは集計対象外です。stateless Pod には、データを永続化するための PVC は不要です。ローリング置換に備えて、Pod とストレージの容量に余裕を持たせてください。

単一レプリカ構成の例は、小規模な機能テスト向けです。メモリの割り当てを抑えているため、メモリとキャッシュの設定を確認し、実際のワークロードで OOM エラーが発生しないか監視してください。アップストリームのデフォルトでは、メインコンテナーごとに requests と limits の両方に 1 CPU / 8Gi が設定されます。詳細は[リソース要件](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/warnings.md#resource-requirements)を参照してください。

二重レプリカ構成のクラスタには、独立したホスト障害ドメインが少なくとも三つ必要です。デプロイ後、storage、log、coordinator の各プロセスがノード間に適切に分散していることを確認してください。例ではアンチアフィニティを優先ルールとして設定しているため、同じロールの複数の Pod を同じノードに配置できます。ノードごとに各ロールの Pod を一つずつ配置する必要がある場合、九つの stateless Pod を配置するにはスケジューリング可能なノードが少なくとも九つ必要です。詳細は[障害ドメインの設定](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/fault_domains.md)を参照してください。

本番環境では SSD ストレージを使用し、メタデータのサイズ、書き込み負荷、復旧に必要な空き容量に応じてリソースを調整してください。デプロイ例では storage Pod あたり 200Gi、log Pod あたり 100Gi を割り当てています。必要に応じてこれらの値を変更してください。複数の Doris クラスタで FDB を共有する場合は、合計負荷を見込んで容量を計画し、本番利用前に十分な容量があることを検証してください。各 storage/log Pod ではサーバープロセスが一つ動作します。プロセス数を増やす場合は、CPU とメモリを調整してください。

## Kubernetes 上に FoundationDB をデプロイする {#deploy-foundationdb-on-kubernetes}

Kubernetes 上への FoundationDB のデプロイは、次の四つの手順で行います。

1. デプロイファイルをダウンロードします。
2. CRD、FDB Operator、Monitor RBAC をデプロイします。
3. FoundationDB クラスタをデプロイします。
4. クラスタの状態を確認します。

以下の手順では `fdb-system` 名前空間を使用します。Operator が管理する FDB クラスタは、この名前空間内に限られます。別の名前空間を使用する場合は、デプロイファイル内のオブジェクトの名前空間と RBAC のサブジェクトの名前空間を併せて更新してください。

### 手順 1. インストール用ファイルをダウンロードする {#step-1-download-the-installation-assets}

`/path/to/kubeconfig` を Kubernetes クラスタの設定ファイルのパスに置き換え、既存の FDB リソース、コントローラー、StorageClass を確認します。

```shell
export KUBECONFIG=/path/to/kubeconfig
kubectl --kubeconfig "$KUBECONFIG" get crd foundationdbclusters.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" get deployments -A
kubectl --kubeconfig "$KUBECONFIG" get storageclass
```

FDB の CRD やコントローラーがすでに存在する場合は、まず再利用できるか確認してください。新しい環境では、次のコマンドでデプロイファイルをダウンロードします。

```shell
FDB_REF=d062b417991432f511bf907ba8649bf919ebc17d
FDB_CRDS=https://raw.githubusercontent.com/velodb-dev/fdb-kubernetes-operator/${FDB_REF}/config/crd/bases
FDB_ASSETS=https://raw.githubusercontent.com/velodb-dev/fdb-kubernetes-operator/${FDB_REF}/config/samples/velodb
mkdir -p fdb-install && cd fdb-install
for resource in clusters backups restores; do
  curl -fSL "$FDB_CRDS/apps.foundationdb.org_foundationdb${resource}.yaml" -o "fdb-${resource}-crd.yaml"
done
curl -fSL "$FDB_ASSETS/operator.yaml" -o fdb-operator.yaml
curl -fSL "$FDB_ASSETS/monitor-rbac.yaml" -o fdb-monitor-rbac.yaml
# Development profile. Use cluster-double.yaml instead for the double profile.
curl -fSL "$FDB_ASSETS/cluster-single.yaml" -o fdb-cluster.yaml
```

### 手順 2. CRD、コントローラー、Monitor RBAC をインストールする {#step-2-install-crds-the-controller-and-monitor-rbac}

ダウンロードした Operator、初期化コンテナー、データベースの構成には、上記の VeloDB イメージがすでに設定されています。

次のコマンドで CRD、Operator、Monitor RBAC をデプロイします。

```shell
kubectl --kubeconfig "$KUBECONFIG" create namespace fdb-system --dry-run=client -o yaml | \
  kubectl --kubeconfig "$KUBECONFIG" apply -f -
kubectl --kubeconfig "$KUBECONFIG" apply --server-side \
  -f fdb-clusters-crd.yaml -f fdb-backups-crd.yaml -f fdb-restores-crd.yaml
kubectl --kubeconfig "$KUBECONFIG" wait --for=condition=Established --timeout=60s \
  crd/foundationdbclusters.apps.foundationdb.org \
  crd/foundationdbbackups.apps.foundationdb.org \
  crd/foundationdbrestores.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-operator.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-monitor-rbac.yaml
```

三つの CRD がすべて Established になり、Operator の Deployment のロールアウトが完了したら、FDB クラスタのデプロイに進みます。これらのコマンドは繰り返し実行できます。CRD ファイルはクライアント側の last-applied アノテーションのサイズ上限を超えるため、`--server-side` を指定して適用します。既存のリソースと競合した場合は、作業を進める前にリソースのバージョンと管理主体を確認し、`--force-conflicts` による上書きは避けてください。

`fdb-monitor-rbac.yaml` は FDB Pod 専用の `fdb-monitor` ServiceAccount を作成し、この名前空間内の Pod に対する get/list/watch/patch 権限を付与します。

### 手順 3. データベースを設定して作成する {#step-3-configure-and-create-the-database}

`fdb-cluster.yaml` を開き、二か所の `REPLACE_WITH_SSD_STORAGE_CLASS` を使用する StorageClass に置き換えてください。上記のリソース計画を参考に、CPU、メモリ、PVC 容量を調整してください。単一レプリカ構成の例は開発用です。本番環境では二重レプリカ構成を選び、ワークロードに合わせてリソースを設定してください。

デプロイ例では、Monitor の ServiceAccount、ホスト障害ドメイン、FQDN ルーティングが設定済みで、Pod ごとにサーバープロセスが一つ動作します。設定を変更する際は、次の点に注意してください。

- `spec.version`、`mainContainer.imageConfigs[].version`、`tag` を、イメージ内の FDB バージョンと一致させてください。7.1 を使用する場合は、先に [FDB 7.1 の設定](#fdb-71)を完了してください。
- コンテナーは UID/GID 4059 で動作し、ボリュームのアクセス権限には `fsGroup: 4059` を使用します。CSI ドライバーがこのグループによる書き込みをサポートしていることを確認してください。カスタムイメージを使用する場合は、そのイメージに合わせて実行時のユーザーとグループを調整してください。

設定を更新したら、クラスタをデプロイします。

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-cluster.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb
```

単一レプリカ構成の例では `fdb-single`、二重レプリカ構成の例では `fdb-double` が作成されます。以下のコマンドでは `fdb-single` を使用します。二重レプリカ構成では `fdb-double` に置き換えてください。

### 手順 4. 可用性とリコンシリエーションの状態を確認する {#step-4-verify-availability-and-reconciliation}

クラスタが利用可能になるまで待ってから、クラスタの状態、Pod、PVC を確認します。

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get pods,pvc
```

単一レプリカ構成の準備が整うと、二番目のコマンドは次のように出力します。

```text
configured=true available=true fullReplication=true generation=1 reconciled=1
```

デプロイ後、次の点を確認してください。

- ボリュームがバインドされ、データベースコンテナーが正常に起動していること。Pod が Running であるだけでは十分ではありません。
- `status.configured`、`status.health.available`、`status.health.fullReplication` がすべて `true` であること。
- `status.generations.reconciled` が `metadata.generation` に追いついていること。データベースが利用可能でも、置換や縮小に伴うリコンシリエーションが続いている場合があります。

これらの確認がすべて完了したら、生成された ConfigMap を使って MetaService を設定し、テーブルを作成する前に FDB に接続できることを確認してください。本番利用前には、クラスタの健全性、coordinator の配置、ホスト障害時の可用性も検証してください。

## FoundationDB の接続情報を含む ConfigMap を取得する {#get-the-configmap-that-contains-foundationdb-access-information}

Operator はデータベースの名前空間に `<FoundationDBCluster name>-config` を作成します。その `cluster-file` フィールドに FDB の接続文字列が格納されます。

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

出力は次のようになります。

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

出力が空の場合、FDB クラスタの設定はまだ完了していません。先に手順 4 の確認を済ませてください。Doris Operator は MetaService を作成するときに `cluster-file` を読み取ります。ConfigMap にこのフィールドがないと、MetaService は FDB に接続できません。

Doris リソースを次のように設定します。二重レプリカ構成の場合は `fdb-double-config` を使用してください。

```yaml
spec:
  metaService:
    fdb:
      configMapNamespaceName:
        namespace: fdb-system
        name: fdb-single-config
```

この設定を `DorisDisaggregatedCluster` リソースに追加してください。詳細は [MetaService の設定](config-ms.md)を参照してください。

:::tip
複数の Doris クラスタで同じ FDB を共有できます。個別の Doris クラスタを削除する際は、共有 FDB を残してください。`FoundationDBCluster` リソースを削除すると、FDB Operator はそのクラスタの PVC と接続情報を含む ConfigMap も削除します。それらに保存されているメタデータは復旧できないため、事前にバックアップと復旧の計画を立ててください。
:::

## MetaService のビルドで FDB 7.1 が必要な場合 {#fdb-71}

MetaService が 7.1 クライアントを使用する場合は、amd64 ノード上に FDB 7.1.67 のクラスタを作成できます。FDB クラスタをデプロイする前に、次のコマンドで Operator に 7.1 クライアントを追加してください。

```shell
curl -fSL "$FDB_ASSETS/operator-client-7.1.patch.yaml" -o fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system patch \
  deployment fdb-kubernetes-operator-controller-manager --type=strategic \
  --patch-file fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
```

コピーしたクラスタの YAML ファイルで、`spec.version` とメインイメージ設定の `version` および `tag` を `7.1.67` に変更します。7.1.67 のイメージは amd64 のみに対応しています。異なるアーキテクチャのノードが混在するクラスタでは、コントローラーとすべてのデータベース Pod テンプレートに `nodeSelector: {kubernetes.io/arch: amd64}` を設定してください。この構成は、使用中の MetaService と互換性のあるクラスタを新規作成する場合にのみ使用してください。既存の FDB クラスタのダウングレードには別の手順が必要です。

## プライベートレジストリとトラブルシューティング {#private-registries-and-troubleshooting}

環境から Docker Hub にアクセスできない場合は、必要なイメージをプライベートレジストリにコピーし、デプロイファイルを更新してください。

- Operator と初期化コンテナーでは `image` を変更します。
- FDB クラスタでは `mainContainer.imageConfigs[].baseImage` を変更し、イメージ内の FDB バージョンを `spec.version` と一致させます。unified モードでは、メインコンテナーとサイドカーがこのイメージを共有します。
- レジストリに認証が必要な場合は、Operator と FDB の両方の Pod テンプレートに `imagePullSecrets` を設定します。

有効にしているすべてのクライアント初期化コンテナーのイメージをコピー対象に含め、ノードに合ったプラットフォームを選択してください。よくあるデプロイ時の問題と確認項目を以下に示します。

| 症状 | 確認項目 |
| --- | --- |
| コントローラーの初期化が失敗する / イメージを実行できない | ミラーへのアクセス、タグ、ノードのアーキテクチャ。オプションの 7.1 クライアント初期化コンテナーは amd64 のみに対応 |
| PVC または Pod が Pending のままになる | StorageClass、CSI によるプロビジョニング、容量、リソースの requests、ノードセレクター、アンチアフィニティ |
| `File could not be written` | ボリュームの所有権、UID/GID/fsGroup、CSI による権限の処理 |
| FDB のリコンシリエーションが完了しない | コントローラーの監視対象の名前空間と RBAC 設定、イベント、コントローラーのログ、置換に必要な空き容量、復旧の進捗 |
| FDB は利用可能だが MS が接続できない | MetaService クライアントの互換性、生成された接続情報、DNS、Pod ネットワーク |

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get events --sort-by=.metadata.creationTimestamp
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system logs \
  deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

トラブルシューティング中は、既存のクラスタが使用するデータを保護するため、共有 CRD、FDB クラスタ、PVC を保持してください。
