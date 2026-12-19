---
{
    "title": "Doris のコンピュート・ストレージ分離クラスターを一式デプロイする",
    "language": "ja",
    "description": "Kubernetes 上に、読み書き可能な Doris のコンピュート・ストレージ分離テストクラスターをゼロから構築します。単一レプリカの FoundationDB と Doris Operator をデプロイし、FE が 1 つ、MS が 1 つ、計算グループが 1 つの DorisDisaggregatedCluster を作成します。さらに、既存のオブジェクトストレージに Storage Vault を作成し、読み書きを検証します。",
    "keywords": ["Doris", "コンピュート・ストレージ分離", "Kubernetes", "クラスターのデプロイ", "FoundationDB", "Doris Operator", "Storage Vault", "DorisDisaggregatedCluster"]
}
---

このドキュメントは、Kubernetes 上に Doris のコンピュート・ストレージ分離クラスターを初めてデプロイする方を対象としています。次の 5 つのステップを順に実行すると、読み書き可能なテストクラスターができあがります。

1. メタデータを保存するため、Kubernetes 上に単一レプリカの FoundationDB（FDB）をデプロイします。
2. Doris Operator をデプロイします。
3. FE 1 つ、MetaService（MS）1 つ、計算グループ 1 つ（BE 1 つ）で構成されるコンピュート・ストレージ分離クラスターをデプロイします。
4. 準備したオブジェクトストレージに Storage Vault を作成します。
5. テーブルを作成し、データの書き込みとクエリを実行して、クラスターをエンドツーエンドで検証します。

## デプロイ後の構成 {#deployment-outcome}

| コンポーネント | 名前空間 | 説明 |
| --- | --- | --- |
| FoundationDB | `fdb-system` | メタデータを保存する単一レプリカのクラスターが 1 つ（Pod は 4 つ）。開発とテスト専用 |
| Doris Operator | `doris` | Doris クラスターを管理する Pod が 1 つ |
| MetaService（MS） | `doris` | 1 つの Pod で動作し、FoundationDB を読み書きするメタデータサービス |
| FE | `doris` | SQL の解析とクエリの調整を行う Pod が 1 つ。メタデータは PVC に保存 |
| 計算グループ `cg1` | `doris` | クエリとデータロードを実行する BE が 1 つ。ローカルディスクはキャッシュ専用 |
| Storage Vault `s3_vault` | - | 用意したオブジェクトストレージを参照する。テーブルデータはそのストレージに書き込まれる |

## 事前準備 {#before-you-start}

1. [デプロイ前の確認項目](../doris-operator/preparation.mdx)の 1 から 5 までを完了してください。このチュートリアルで使用するすべての Pod のリソース要求量は、合計で約 11 CPU / 16.25Gi です。
2. [オブジェクトストレージの準備](../doris-operator/preparation.mdx#object-storage)に従って、エンドポイント、リージョン、バケット、データパスのプレフィックス、Access Key / Secret Key、プロバイダーを確認します。Kubernetes ノードからエンドポイントにアクセスできることも確認してください。**オブジェクトストレージは必須です**。Storage Vault がなくてもクラスターは起動できますが、テーブルの作成やデータの書き込みはできません。
3. FoundationDB で使用する StorageClass を決めます。`kubectl get storageclass` を実行すると、利用可能な StorageClass を一覧表示できます。本番環境では SSD を使用するストレージを選んでください。

このドキュメントでは、次のバージョンを例として使用します。

| コンポーネント | バージョン | 説明 |
| --- | --- | --- |
| Doris Operator | 26.0.1 | イメージ `apache/doris:operator-26.0.1` |
| Doris FE、MS、BE | 4.1.5 | 三者とも同じバージョンを使用する必要がある。MS イメージには FoundationDB 7.1 と 7.3 のクライアントが含まれる |
| FoundationDB Operator | v2.35.0 | イメージ `velodb/fdb-kubernetes-operator:v2.35.0` |
| FoundationDB | 7.3.69 | イメージ `velodb/fdb-kubernetes-monitor:7.3.69` |

:::info FoundationDB のデプロイ用ファイルの提供元
ステップ 1 で使用する FDB の CRD、FDB Operator のマニフェスト、クラスターのサンプル、イメージは VeloDB が公開しています。毎回同じ内容を取得できるよう、ダウンロード URL はコミット `d062b417991432f511bf907ba8649bf919ebc17d`（[velodb/fdb-kubernetes-operator](https://github.com/velodb/fdb-kubernetes-operator) リポジトリ）に固定されています。Apache Doris が公開した成果物のみを使用できる環境では、[既存の FoundationDB を使用](#use-existing-fdb)してください。
:::

## ステップ 1：FoundationDB をデプロイする {#step-1-deploy-foundationdb}

コンピュート・ストレージ分離クラスターはメタデータを FoundationDB に保存するため、Doris をデプロイする前に利用可能な FoundationDB が必要です。既存のインフラに応じてデプロイ方法を選んでください。

| デプロイ方法 | 適した状況 | 手順 |
| --- | --- | --- |
| Kubernetes 上にデプロイする | 開発やテストを行う場合、または FDB を Kubernetes 内で管理する場合 | このステップのセクション 1 から 5 までを実行する |
| 既存の FDB を使用するか、マシンに FDB をデプロイする | FDB クラスターがすでにある場合、または FDB を Kubernetes から独立して稼働させる場合 | [既存の FoundationDB を使用する](#use-existing-fdb)を参照し、ステップ 2 に進む |

このステップでは単一レプリカの FDB クラスターを例にします。リソース要求量はサイドカーを含めて合計 4.4 CPU / 5Gi で、10Gi の PVC が二つ必要です。**本番環境には適していません。** 二重レプリカ構成、リソース計画、FDB 7.1 を使用する方法、プライベートレジストリ、その他のトラブルシューティングについては、[FoundationDB のデプロイ](install-fdb.md)を参照してください。

### 1. デプロイ用ファイルをダウンロードする {#1-download-the-deployment-files}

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

想定される出力は次のとおりです。

```text
fdb-backups-crd.yaml
fdb-cluster.yaml
fdb-clusters-crd.yaml
fdb-monitor-rbac.yaml
fdb-operator.yaml
fdb-restores-crd.yaml
```

### 2. CRD、FDB Operator、Monitor RBAC をインストールする {#2-install-the-crds-fdb-operator-and-monitor-rbac}

クラスターに FDB の CRD または FDB Operator がすでに存在する場合は、[FoundationDB のデプロイ](install-fdb.md)に従って再利用できるかどうかを確認し、他のチームが使用している CRD は上書きしないでください。新規環境では、以下のコマンドを実行します。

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

想定される出力は次のとおりです。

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

FDB Operator が管理するのは、`fdb-system` 名前空間内の FDB クラスターだけです。これらのコマンドは繰り返し実行できます。再実行すると、出力の `created` は `unchanged` に変わります。

### 3. FoundationDB クラスターを作成する {#3-create-the-foundationdb-cluster}

`fdb-cluster.yaml` 内の StorageClass のプレースホルダーを、使用する StorageClass に置き換えます。次の例では `standard` を指定しています。実際に使用する StorageClass に置き換えてください。

```shell
STORAGE_CLASS=standard
sed -i.bak "s/REPLACE_WITH_SSD_STORAGE_CLASS/${STORAGE_CLASS}/g" fdb-cluster.yaml
grep -n "storageClassName" fdb-cluster.yaml
```

想定される出力では、該当箇所が両方とも置き換わります。

```text
103:          storageClassName: standard
156:          storageClassName: standard
```

FDB クラスターを作成します。

```shell
kubectl -n fdb-system apply -f fdb-cluster.yaml
```

想定される出力は次のとおりです。

```text
foundationdbcluster.apps.foundationdb.org/fdb-single created
```

### 4. FoundationDB が利用可能になるまで待つ {#4-wait-for-foundationdb-to-become-ready}

```shell
kubectl -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl -n fdb-system get fdb fdb-single
kubectl -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
```

想定される出力は次のとおりです。

```text
foundationdbcluster.apps.foundationdb.org/fdb-single condition met
NAME         GENERATION   RECONCILED   AVAILABLE   FULLREPLICATION   VERSION   AGE
fdb-single   1            1            true        true              7.3.69    2m28s
configured=true available=true fullReplication=true generation=1 reconciled=1
```

`configured`、`available`、`fullReplication` がすべて `true` で、`reconciled` が `generation` と一致すると、FDB の準備は完了です。Pod の稼働状況だけでは FDB が利用可能かどうかは判断できません。FDB イメージの取得後、通常は 3 分以内にクラスターの準備が完了します。

Pod と PVC を確認します。

```shell
kubectl -n fdb-system get pods,pvc
```

想定される出力は次のとおりです。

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

FDB の準備が長時間完了しない場合は、イベントと FDB Operator のログを確認します。

```shell
kubectl -n fdb-system get events --sort-by=.lastTimestamp
kubectl -n fdb-system logs deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

よくある原因は、StorageClass の指定が誤っていて PVC を作成できないこと、ノードのリソースが不足していること、ボリュームが `fsGroup: 4059` に書き込み権限を付与していないことです。その他のトラブルシューティングについては、[FoundationDB のデプロイ](install-fdb.md#private-registries-and-troubleshooting)を参照してください。

### 5. 接続情報を確認する {#5-check-the-connection-information}

FDB Operator は `fdb-single-config` という名前の ConfigMap を `fdb-system` に作成します。その `cluster-file` に FDB の接続文字列が入ります。

```shell
kubectl -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

出力は次のようになります。

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

接続文字列の形式は `<description>:<ID>@<address>:<port>` です。ステップ 3 の Doris クラスターは、この ConfigMap（名前空間 `fdb-system`、名前 `fdb-single-config`）を `spec.metaService.fdb.configMapNamespaceName` で参照します。Doris Operator は `cluster-file` を読み取り、MS の作成時に渡します。ConfigMap に `cluster-file` が作成されてから、Doris クラスターをデプロイしてください。

### 既存の FoundationDB を使用する {#use-existing-fdb}

FDB クラスターがすでにある場合や、[コンピュート・ストレージ分離クラスターの手動デプロイ](../../deploy-manually/separating-storage-compute-deploy-manually.md)に従ってマシンに FDB をデプロイした場合は、このステップのセクション 1 から 5 までをスキップします。

1. 任意の FDB ノードで接続文字列を取得します。公式の FDB パッケージを使用している場合、接続文字列は `/etc/foundationdb/fdb.cluster` にあります。Doris が提供する `fdb_ctl.sh` スクリプトを使用している場合は、FDB のインストールディレクトリ配下の `conf/fdb.cluster` にあります。

   ```shell
   cat /etc/foundationdb/fdb.cluster
   ```

   接続文字列の形式は `<description>:<ID>@<IP>:<port>[,<IP>:<port>...]` です。たとえば、`doris_fdb:ra7eOp7x@192.168.1.10:4500,192.168.1.11:4500,192.168.1.12:4500` のようになります。

2. ステップ 3 の YAML で、`configMapNamespaceName` セクション（`spec.metaService.fdb` 配下）を `address` に置き換えます。

   ```yaml
   spec:
     metaService:
       fdb:
         address: "doris_fdb:ra7eOp7x@192.168.1.10:4500,192.168.1.11:4500,192.168.1.12:4500"
   ```

3. MS を実行する Kubernetes ノードから接続文字列内のすべてのアドレスとポートにアクセスできること、および FDB サーバーのバージョンが 7.1 または 7.3 であることを確認してください（Doris 4.1.5 の MS イメージには両方のシリーズのクライアントが含まれます）。

## ステップ 2：Doris Operator をデプロイする {#step-2-deploy-doris-operator}

このステップでは、Doris Operator 26.0.1 を例にインストール手順を説明します。`fdb-system` は FDB リソース用、`doris` は Doris Operator と Doris クラスター用の名前空間です。Doris Operator の ClusterRole にはすべての名前空間の ConfigMap を読み取る権限があるため、Doris Operator は別の名前空間である `fdb-system` から FDB の接続情報を読み取れます。

### 1. CRD をインストールする {#1-install-the-crds}

```shell
DORIS_OPERATOR_VERSION=26.0.1
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

想定される出力は次のとおりです。

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

`crds.yaml` には、ストレージ・コンピュート統合モードとコンピュート・ストレージ分離モードの両方の CRD が含まれています。ストレージ・コンピュート統合クラスターをすでにデプロイしている場合も、このコマンドをエラーなく再実行できます。

### 2. Operator をデプロイする {#2-deploy-the-operator}

コンピュート・ストレージ分離モード用のデプロイマニフェストをダウンロードし、イメージを `apache/doris:operator-26.0.1` に固定します。

```shell
curl -fsSL -o doris-operator.yaml \
  https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/disaggregated-operator.yaml
sed -i.bak "s#apache/doris:operator-latest#apache/doris:operator-${DORIS_OPERATOR_VERSION}#" doris-operator.yaml
grep 'image:' doris-operator.yaml
kubectl apply -f doris-operator.yaml
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
```

想定される出力は次のとおりです。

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

ストレージ・コンピュート統合モードで使う `operator.yaml` に比べ、`disaggregated-operator.yaml` では、Pod に対する `update` と `delete` の権限、およびコンピュート・ストレージ分離コントローラーに必要な `pods/exec` の権限が追加されています。ストレージ・コンピュート統合モードのチュートリアルに従って Operator をすでにインストールしている場合は、これらのコマンドの出力に `configured` と `unchanged` が含まれます。同名の既存リソースはインプレースで更新され、Operator は再起動されません。デプロイ済みのストレージ・コンピュート統合クラスターにも影響はありません。詳しくは、[単一クラスターで両方のモードを実行する](../integrated-storage-compute/install-doris-operator.md#run-both-modes)を参照してください。

## ステップ 3：コンピュート・ストレージ分離クラスターをデプロイする {#step-3-deploy-the-compute-storage-decoupled-cluster}

### 1. DorisDisaggregatedCluster リソースを記述する {#ddc-manifest}

次の内容を `ddc-sample.yaml` として保存します。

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

主なフィールドは次のとおりです。

| フィールド | 設定例の値 | 説明 |
| --- | --- | --- |
| `metadata.namespace` | `doris` | Doris Operator と同じ名前空間。このチュートリアルの以降のコマンドではすべて `-n doris` を使用する |
| `metaService.image`、`feSpec.image`、`computeGroups[].image` | `apache/doris:ms-4.1.5`、`fe-4.1.5`、`be-4.1.5` | MS、FE、BE は同じバージョンを使用する必要がある |
| `metaService.fdb.configMapNamespaceName` | `fdb-system` / `fdb-single-config` | ステップ 1 で生成した FDB の接続情報。既存の FDB を使用する場合は `address` を指定する。[既存の FoundationDB を使用する](#use-existing-fdb)を参照 |
| `feSpec.replicas` | 1 | FE の Follower 数は `electionNumber` で設定する。デフォルトは 1 で、デプロイ後は変更できない。本番環境ではデプロイ前に必要な数を決める。[FE の設定](config-fe.md#configure-the-number-of-follower-nodes)を参照 |
| `feSpec.persistentVolumes` | 10Gi、`logNotStore: true` | FE のメタデータディレクトリ用の PVC を作成する。ログは PVC に書き込まれない。永続ストレージがなければ、FE の再作成時に FE のメタデータが失われる |
| `computeGroups[].uniqueId` | `cg1` | 計算グループの名前。デプロイ後は変更できず、`[a-zA-Z][0-9a-zA-Z_]+` に一致する必要がある |
| `computeGroups[].replicas` | 1 | 計算グループ内の BE の数。BE のローカルディスクはデータキャッシュ専用。この例ではキャッシュを永続化しないため、BE を再作成した後はキャッシュにデータを読み込み直す必要がある |
| `requests` / `limits` | FE は 2 CPU / 4Gi、最大 4 CPU / 10Gi<br />MS は 1 CPU / 1Gi、最大 2 CPU / 2Gi<br />BE は 2 CPU / 4Gi、最大 4 CPU / 8Gi | 動作確認用のリソース設定。FE イメージの JVM ヒープのデフォルトの上限は 8 GB のため、FE のメモリ上限は 10Gi に設定する |

### 2. デプロイし、クラスターが利用可能になるまで待つ {#2-deploy-and-wait-for-the-cluster-to-become-ready}

```shell
kubectl -n doris apply -f ddc-sample.yaml
kubectl -n doris wait --for=jsonpath='{.status.clusterHealth.health}'=green \
  ddc/test-disaggregated-cluster --timeout=900s
kubectl -n doris wait --for=jsonpath='{.status.clusterHealth.cgFullAvailableCount}'=1 \
  ddc/test-disaggregated-cluster --timeout=900s
kubectl -n doris get ddc test-disaggregated-cluster
```

想定される出力は次のとおりです。

```text
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster created
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster condition met
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster condition met
NAME                         CLUSTERHEALTH   MSPHASE   FEPHASE   CGCOUNT   CGAVAILABLECOUNT   CGFULLAVAILABLECOUNT
test-disaggregated-cluster   green           Ready     Ready     1         1                  1
```

Operator は MS、FE、計算グループの順に作成します。イメージの取得後、通常は 2 分以内にクラスターの準備が完了します。各列の意味は次のとおりです。

| 列 | 意味 |
| --- | --- |
| `CLUSTERHEALTH` | クラスター全体の状態。`green` になるのは、MS と FE が両方とも `Ready` で、すべての計算グループに利用可能な BE が少なくとも一つある場合。`red` になるのは、MS または FE が利用できない場合、または利用可能な計算グループが半数以下の場合。それ以外は `yellow` |
| `MSPHASE`、`FEPHASE` | MS と FE の状態。それぞれ準備が完了すると `Ready` になる |
| `CGCOUNT` | 計算グループの数 |
| `CGAVAILABLECOUNT` | 利用可能な BE が少なくとも一つある計算グループの数 |
| `CGFULLAVAILABLECOUNT` | すべての BE の準備が完了している計算グループの数 |

`CLUSTERHEALTH` が `green` で、`CGFULLAVAILABLECOUNT` が `CGCOUNT` と一致すると、クラスターの準備は完了です。`CGAVAILABLECOUNT` は利用可能な計算グループを数えるもので、グループ内のすべての BE の準備が完了していることまでは示しません。計算グループが複数ある場合は、`1` を計算グループの数に変更してください。変更箇所は二つ目の `wait` コマンドです。

Pod と PVC を確認します。

```shell
kubectl -n doris get pods,pvc -l app.doris.disaggregated.cluster=test-disaggregated-cluster
```

想定される出力は次のとおりです。

```text
NAME                                   READY   STATUS    RESTARTS      AGE
pod/test-disaggregated-cluster-cg1-0   1/1     Running   2 (36s ago)   41s
pod/test-disaggregated-cluster-fe-0    1/1     Running   0             90s
pod/test-disaggregated-cluster-ms-0    1/1     Running   0             96s

NAME                                                               STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/doris-meta-test-disaggregated-cluster-fe-0   Bound    pvc-e0cb2d96-2814-40cb-8e70-2277cd11a3e4   10Gi       RWO            standard       <unset>                 90s
```

初回デプロイ時は、BE が FE への登録を再試行するため、一度か二度再起動することがあります（`RESTARTS` が 0 以外になります）。最終的に `1/1 Running` になれば正常です。

MS が FDB に接続されていることを確認します。

```shell
kubectl -n doris logs test-disaggregated-cluster-ms-0 | grep -E "fdb txn kv is initialized|MetaService has been started"
```

想定される出力は次のとおりです。

```text
I20261128 09:55:46.269853   231 txn_kv.cpp:162] fdb txn kv is initialized
I20261128 09:55:46.276001   231 main.cpp:292] MetaService has been started successfully
```

MS の起動時に、`The protocol version of the cluster has changed` を含む警告がログに記録される場合があります。これは FDB のマルチバージョンクライアントが対応するバージョンを選ぶときに出る正常なログで、無視してかまいません。

待機がタイムアウトした場合は、以下の表に従って原因を調べてください。

| 症状 | 考えられる原因と対処方法 |
| --- | --- |
| MS が再起動を繰り返す、またはログに `fdb txn kv is initialized` がない | FDB の準備が完了していないか、ConfigMap の名前または名前空間が誤っているか、MS が FDB に接続できない。`kubectl -n doris describe ddc test-disaggregated-cluster` を実行する。イベントに `FDBAddressNotConfiged` が含まれる場合、Operator が ConfigMap から `cluster-file` を読み取れていないため、セクション 5（ステップ 1 内）に戻る |
| Pod が `Pending`、`ImagePullBackOff`、または `ErrImagePull` になっている | 対処方法はストレージ・コンピュート統合モードと同じ。[デプロイ時のトラブルシューティング](../integrated-storage-compute/install-doris-cluster.md#troubleshooting)を参照 |
| BE が `Init:CrashLoopBackOff` になっている | `kubectl -n doris logs test-disaggregated-cluster-cg1-0 -c default-init` を実行する。終了コードが 32 の場合、通常はノードでスワップが有効になっている。[ノードのスワップ設定を確認する](../doris-operator/preparation.mdx#node-swap)を参照 |
| BE が `CrashLoopBackOff` を繰り返す | `kubectl -n doris logs test-disaggregated-cluster-cg1-0 --previous` を実行して、前回の起動時のログを確認する |

## ステップ 4：Storage Vault を作成する {#create-storage-vault}

### 1. FE に接続する {#1-connect-to-fe}

FE イメージには MySQL クライアントが含まれているため、FE の Pod 内からクラスターに接続できます。

```shell
kubectl -n doris exec -it test-disaggregated-cluster-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

初回デプロイの直後は、`root` ユーザーにパスワードが設定されていません。手元のコンピューターに MySQL クライアントがインストールされている場合は、先に `kubectl -n doris port-forward svc/test-disaggregated-cluster-fe 9030:9030` を実行してから、別のターミナルで `mysql -h 127.0.0.1 -P 9030 -uroot` を実行することもできます。クラスター外から継続的にアクセスする場合は、[FE の設定](config-fe.md#access-configuration)を参照してください。

この時点では Storage Vault がまだないため、テーブルを作成しようとすると次のエラーが発生します。

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = No default storage vault. You can use `SHOW STORAGE VAULT` to get all available vaults, and pick one set default vault with `SET <vault_name> AS DEFAULT STORAGE VAULT`
```

### 2. Storage Vault を作成する {#2-create-the-storage-vault}

次の文のプレースホルダーを、[オブジェクトストレージの準備](../doris-operator/preparation.mdx#object-storage)で確認した情報に置き換えます。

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

たとえば、北京リージョンの Alibaba Cloud OSS を使用する場合は次のようになります。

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

Kubernetes クラスター内に自分でデプロイした S3 互換サービスを使う場合は、`s3.endpoint` にその Service のアドレス、`provider` に `S3`、`use_path_style` に `true` を設定します。たとえば、`"s3.endpoint" = "http://<service>.<namespace>.svc.cluster.local:9000"` のように指定します。

想定される出力は次のとおりです。

```text
Query OK, 0 rows affected (0.47 sec)
```

Storage Vault の作成時に、FE はオブジェクトストレージにアクセスし、エンドポイント、認証情報、および put、head、delete、list、multipartUpload の権限を確認します。確認に失敗すると、Storage Vault は作成されません。よくあるエラーは次のとおりです。

| エラーメッセージ | 原因 |
| --- | --- |
| `pingS3 failed(put)` と `Status Code: 403` | Access Key / Secret Key が誤っているか、認証情報にそのプレフィックスへの書き込み権限がない |
| `pingS3 failed(put)` と `UnknownHostException` | エンドポイントが誤っているか、Pod 内でエンドポイントのドメイン名を解決できない |

クラウドプロバイダーごとのプロパティと設定例については、[Storage Vault の管理](../../../compute-storage-decoupled/managing-storage-vault.md)を参照してください。Storage Vault は作成後に削除できないため、作成前にプロパティを確認してください。

### 3. デフォルトの Storage Vault を設定する {#3-set-the-default-storage-vault}

```sql
SET s3_vault AS DEFAULT STORAGE VAULT;
SHOW STORAGE VAULTS\G
```

出力は次のようになります。

```text
*************************** 1. row ***************************
     Name: s3_vault
       Id: 1
Propeties: ctime: 1795859872 mtime: 1795859872 ak: "<access_key>" sk: "xxxxxxx" bucket: "<bucket>" prefix: "<prefix>" endpoint: "http://<endpoint>" region: "<region>" provider: <provider> external_endpoint: "" encryption_info { encryption_method: "AES_256_ECB" key_id: 1 } sse_enabled: false use_path_style: <true_or_false>
IsDefault: true
```

`IsDefault` が `true` なので、Storage Vault を指定せずに作成したテーブルのデータは `s3_vault` に書き込まれます。Secret Key は `xxxxxxx` と表示されます。`s3.endpoint` にスキームがない場合、Doris は先頭に `http://` を付けます。

## ステップ 5：読み書きを検証する {#step-5-verify-reads-and-writes}

同じ MySQL 接続で以下の文を実行します。

### 1. FE と BE の状態を確認する {#1-check-the-fe-and-be-status}

```sql
SHOW FRONTENDS\G
SHOW BACKENDS\G
```

想定される出力の抜粋を以下に示します。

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

`SHOW FRONTENDS` は一行を返し、その行では `IsMaster` と `Alive` が両方とも `true` になります。`SHOW BACKENDS` が返す行数は、全計算グループの BE の合計数（このチュートリアルでは 1）と同じです。`Alive` は `true` で、`compute_group_name`（`Tag` 内）は `cg1` です。

### 2. テストデータを書き込み、クエリを実行する {#2-write-and-query-test-data}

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

`INSERT` の想定出力は次のとおりです。

```text
Query OK, 1 row affected (0.24 sec)
{'label':'label_7703464ad56a4432_afeb67948cec9a2c', 'status':'VISIBLE', 'txnId':'1425240708096'}
```

`SELECT` の想定出力は次のとおりです。

```text
+------+-------------+
| id   | msg         |
+------+-------------+
|    1 | hello doris |
+------+-------------+
1 row in set (0.04 sec)
```

`k8s_demo.hello` は検証専用です。これらの文は最初にテーブルを削除して作り直すため、繰り返し実行でき、毎回この行だけが返るはずです。コンピュート・ストレージ分離モードではデータをオブジェクトストレージに書き込むため、テーブルのレプリカ数を指定する必要はありません。クエリがこの行を返し、オブジェクトストレージ内の `s3.root.path` プレフィックス配下に新しいファイルが作成されていれば、FE、MetaService、FDB、計算グループ、Storage Vault を経由する読み書きが機能しています。

これでクラスターでデータを読み書きできるようになりました。FE または BE の Pod を削除しても、Pod は自動で再作成され、書き込み済みのデータを引き続きクエリできます。FE のメタデータは PVC に、テーブルデータはオブジェクトストレージに保存されています。

## 本番環境で使用する前に {#before-production-use}

このチュートリアルで作成するのは、データを読み書きできるテストクラスターです。本番環境向けのクラスターとは、次の点が異なります。

| 項目 | このチュートリアルの構成 | 本番環境での推奨構成 |
| --- | --- | --- |
| FoundationDB | メモリ設定を抑えた単一レプリカ構成 | 少なくとも三つの独立したホスト障害ドメインを確保した二重レプリケーション構成。[FoundationDB のデプロイ](install-fdb.md)を参照 |
| FE | Follower が 1 つ | デプロイ前に Follower の数を計画する。[FE の設定](config-fe.md)を参照 |
| 計算グループ | 永続キャッシュなしの BE が 1 つ | ワークロードに応じて計算グループと BE を計画し、キャッシュ用の永続ストレージを設定する。[計算グループの設定](config-cg.md)を参照 |
| リソース | `requests` は `limits` より小さい | ワークロードに応じてリソースを計画し、`requests` と `limits` に同じ値を設定する |
| 認証 | `root` ユーザーにパスワードが設定されていない | root のパスワードと管理ユーザーを設定する。[認証の設定](config-cluster.md)を参照 |

## テストクラスターをクリーンアップする {#clean-up-the-test-cluster}

次の順序でリソースを削除します。削除する前に、他の Doris クラスターがそれらのリソースを使用していないことを確認してください。

1. Doris クラスターを削除します。FE のメタデータを保存する PVC は残ります。

   ```shell
   kubectl -n doris delete ddc test-disaggregated-cluster
   kubectl -n doris delete pvc -l app.doris.disaggregated.cluster=test-disaggregated-cluster
   ```

2. FoundationDB クラスターを削除します。FDB Operator は FDB の PVC と ConfigMap も削除するため、**FDB 内のすべてのメタデータが失われ、復旧できません**。同じ FDB を複数の Doris クラスターで共有している場合は、このステップを実行しないでください。

   ```shell
   kubectl -n fdb-system delete foundationdbcluster fdb-single
   ```

3. オブジェクトストレージの `s3.root.path` プレフィックス配下のデータは自動では削除されません。不要になった場合は、オブジェクトストレージ内の該当プレフィックスを手動で削除してください。

## 詳細設定 {#advanced-configuration}

上記の 5 つのステップを完了したら、必要に応じてクラスターをさらにカスタマイズできます。

| トピック | 参照先 | 主な内容 |
|--------|----------|----------|
| FoundationDB のデプロイの詳細、二重レプリケーションと本番モード、FDB 7.1、プライベートイメージレジストリ | [FoundationDB のデプロイ](install-fdb.md) | FDB の仕組みの詳細とすべてのデプロイ形態 |
| MetaService イメージの切り替え、リソースの調整、起動パラメーターのカスタマイズ、liveness プローブのタイムアウトの調整 | [MetaService の設定](config-ms.md) | `spec.metaService.*` の全フィールド |
| FE のリソースの調整、Follower 数の変更、起動設定のカスタマイズ、アクセス方式（NodePort / LoadBalancer）の設定、永続ストレージ | [FE の設定](config-fe.md) | `spec.feSpec.*` の全フィールド |
| 単一または複数の計算グループ、リソース上限、アクセス方式、キャッシュとログの永続化 | [計算グループの設定](config-cg.md) | `spec.computeGroups[*]` の全フィールド |
| root / root 以外の管理ユーザーのパスワード設定、Secret の認証情報、Kerberos 認証ファイルのマウント | [認証の設定](config-cluster.md) | クラスターレベルの認証情報と Kerberos |
| BE のスケーリング、計算グループの追加と削除、スケールインと PVC のクリーンアップの確認 | [計算容量のスケーリング](config-cg.md#scaling-compute-groups) | 操作手順、廃止処理の挙動、結果の確認 |
