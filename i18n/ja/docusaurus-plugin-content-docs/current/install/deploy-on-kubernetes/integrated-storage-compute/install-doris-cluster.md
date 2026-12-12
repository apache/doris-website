---
{
    "title": "03 Doris クラスターのデプロイ",
    "language": "ja",
    "description": "Doris Operator を使用して、FE 1 台と BE 1 台で構成する Apache Doris のストレージ・コンピューティング一体型クラスターを Kubernetes にデプロイします。永続ストレージを指定した DorisCluster リソースを定義し、クラスターが利用可能になるまで待機します。よくある問題の対処方法と、FE Pod からクラスターに接続してテーブルを作成し、データの書き込みとクエリを確認する手順も説明します。",
    "keywords": ["Doris クラスターのデプロイ", "Kubernetes", "K8s", "DorisCluster", "ストレージ・コンピューティング一体型", "クイックデプロイ", "PVC", "読み書きの確認"]
}
---

ここでは、Doris 4.1.5 を使用し、FE 1 台と BE 1 台で構成したストレージ・コンピューティング一体型クラスターを例に、`doris` 名前空間に Doris クラスターをデプロイする手順を説明します。デプロイ後は FE Pod からクラスターに接続し、テーブルを作成して、データの書き込みとクエリを実行します。

作業を始める前に、以下を確認してください。

- [事前準備のチェック](../doris-operator/preparation.mdx)が済んでいることを確認します。クラスターにデフォルトの StorageClass があり、ノードに割り当て可能なリソースが少なくとも 4 CPU / 8Gi 残っている必要があります。また、Pod セキュリティポリシーで BE の特権 init コンテナが許可されている必要があります。
- [Doris Operator のデプロイ](install-doris-operator.md)の手順に従って CRD と Operator をインストールし、Operator Pod が `Running` になっていることを確認します。

## ステップ 1. DorisCluster リソースを用意する {#prepare-doriscluster}

以下の内容を `doriscluster-sample.yaml` として保存します。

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

主なフィールド

| フィールド | 設定例 | 説明 |
| --- | --- | --- |
| `metadata.namespace` | `doris` | Operator と同じ名前空間を指定します。以降、このページのコマンドではすべて `-n doris` を使用します |
| `feSpec.image`、`beSpec.image` | `apache/doris:fe-4.1.5`、`apache/doris:be-4.1.5` | FE と BE は同じバージョンを使用する必要があります。イメージは amd64 と arm64 の両方に対応しています |
| `replicas` | FE 1 台、BE 1 台 | 動作確認用の構成です。BE が単一の構成では、テーブルの作成時に `"replication_num" = "1"` を指定する必要があります |
| `requests` / `limits` | FE は 2 CPU / 4Gi、上限は 4 CPU / 10Gi<br />BE は 2 CPU / 4Gi、上限は 4 CPU / 8Gi | `requests` はスケジューリングに使われ、`limits` はコンテナが使用できるリソースの上限を定めます。FE イメージの JVM の最大ヒープサイズはデフォルトで 8 GB（`-Xmx8192m`）です。ヒープ外メモリの余裕を確保するため、FE のメモリ上限は 10Gi に設定しています |
| `persistentVolumes` | FE のメタデータ用に 10Gi、BE のデータ用に 20Gi | Operator は FE のメタデータディレクトリと BE のデータディレクトリ用に PVC を作成します。`storageClassName` を省略すると、デフォルトの StorageClass が使われます |

:::caution データのライフサイクル
- FE のメタデータと BE のデータは PVC に保存されます。Pod が再起動、削除、再スケジュールされてもデータは保持されます。
- `DorisCluster` リソースを削除すると、Operator は FE と BE の StatefulSet を削除します。PVC は保持され、データが削除されるのは PVC を手動で削除したときだけです。StorageClass の回収ポリシーが `Delete` の場合は、基盤となるボリュームも削除されます。
- 設定例から `persistentVolumes` セクションを削除すると、FE と BE は一時ストレージを使用し、Pod の削除や再作成ですべてのメタデータとデータが失われます。この構成は短時間の試用に限って使用してください。永続ストレージの設定は初回デプロイ前に決めてください。
:::

イメージ、レプリカ数、リソース、起動パラメーター、アクセス方法、管理ユーザーのパスワードを変更する場合は、[Doris クラスターの設定](install-config-cluster.md)に従ってこのファイルを編集します。本番環境では、ワークロードに応じて必要なリソースとレプリカ数を決めてください。

## ステップ 2. クラスターをデプロイする {#step-2-deploy-the-cluster}

```shell
kubectl -n doris apply -f doriscluster-sample.yaml
```

想定される出力

```text
doriscluster.doris.selectdb.com/doriscluster-sample created
```

Operator はまず FE を作成して起動します。FE が利用可能になると、BE を作成します。

## ステップ 3. クラスターが利用可能になるまで待つ {#step-3-wait-for-the-cluster-to-become-ready}

次のコマンドを実行し、FE と BE がどちらも `available` になるまで待ちます。

```shell
kubectl -n doris wait --for=jsonpath='{.status.feStatus.componentCondition.phase}'=available \
  dcr/doriscluster-sample --timeout=900s
kubectl -n doris wait --for=jsonpath='{.status.beStatus.componentCondition.phase}'=available \
  dcr/doriscluster-sample --timeout=900s
```

想定される出力

```text
doriscluster.doris.selectdb.com/doriscluster-sample condition met
doriscluster.doris.selectdb.com/doriscluster-sample condition met
```

初回デプロイでは Docker Hub から FE と BE のイメージを取得します。取得にかかる時間はネットワークの状態によって異なります。取得が完了してから、通常は 2 分以内に FE と BE が利用可能になります。

待機が完了したら、クラスター、Pod、PVC の状態を確認します。

```shell
kubectl -n doris get dcr,pods,pvc
```

想定される出力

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

`FESTATUS` と `BESTATUS` がともに `available`、FE と BE の Pod がともに `1/1 Running`、PVC がどちらも `Bound` であれば、クラスターを利用できます。デプロイの途中では、`FESTATUS` と `BESTATUS` は最初に `initializing` と表示されます。

### デプロイ時のトラブルシューティング {#troubleshooting}

待機がタイムアウトした場合は、まず Pod の状態とイベントを確認します。

```shell
kubectl -n doris get pods
kubectl -n doris describe pod <pod-name>
kubectl -n doris get events --sort-by=.lastTimestamp
```

| 症状 | 考えられる原因と対処方法 |
| --- | --- |
| Pod が `Pending` のままになる | `describe` の出力にある Events 欄を確認します。`Insufficient cpu` や `Insufficient memory` はノードのリソース不足を示します。`unbound immediate PersistentVolumeClaims` が表示された場合は PVC をプロビジョニングできていないため、StorageClass を確認してください |
| PVC が `Pending` のままになる | StorageClass が `WaitForFirstConsumer` を使用している場合、対応する Pod がスケジュールされるまで PVC は `Pending` のままです。これは正常な動作です。Pod のスケジューリング後も PVC が `Pending` のままなら、`kubectl -n doris describe pvc <pvc-name>` を実行し、StorageClass とストレージプロビジョナーを確認します |
| `ImagePullBackOff` または `ErrImagePull` | ノードがイメージを取得できません。イメージ名、ノードから Docker Hub またはプライベートレジストリへのネットワーク接続、`imagePullSecrets` を確認します |
| FE は利用可能だが、BE Pod が作成されない | まず `kubectl -n doris get statefulset` を実行します。<br />- `doriscluster-sample-be` が存在しない場合、Operator はまだ BE を作成していません。`kubectl -n doris annotate dcr doriscluster-sample reconcile-at="$(date +%s)" --overwrite` を実行し、Operator に状態の調整（reconcile）を実行させます。<br />- `doriscluster-sample-be` が存在する場合は、`kubectl -n doris describe statefulset doriscluster-sample-be` を実行します。`FailedCreate` イベントに `violates PodSecurity` が含まれる場合、アドミッションポリシーによって Pod の作成が拒否されています。[Pod セキュリティポリシー](../doris-operator/preparation.mdx#pod-security)を参照してください |
| BE が `Init:Error` または `Init:CrashLoopBackOff` になる | BE の特権 init コンテナ `default-init` の実行に失敗しています。`kubectl -n doris logs doriscluster-sample-be-0 -c default-init` を実行して原因を確認します。終了コードが 32 の場合は、通常、ノードでスワップが有効になっています。以下のヒントを参照してください |
| `CrashLoopBackOff` | `kubectl -n doris logs <pod-name> --previous` を実行して、前回起動時のログを確認します。メモリ上限を超えてコンテナが強制終了された場合は、`describe` の出力に `OOMKilled` が表示されます。メモリの `limits` を引き上げてください |

:::tip ノードでスワップが有効な場合
`default-init` は `swapoff -a` を実行します。ノードでスワップが有効で、コンテナ内からスワップファイルが見えない場合（Docker Desktop 上で kind を実行している場合など）、`swapoff` は終了コード 32 で失敗します。この処理をスキップしても、BE の起動スクリプトはスワップを検出すると起動を中止します。次のいずれかの方法で対処してください。

- ノードのスワップを無効にします。kubelet が init コンテナの実行を自動で再試行します。すぐに再試行するには、BE Pod を削除します。
- ノード管理者に `vm.max_map_count` を `2000000` 以上に設定してもらい、`skipDefaultSystemInit: true` を `spec.beSpec` に設定します。これにより、Operator は `default-init` を追加せず、BE は起動時のシステムパラメーターのチェックをスキップします。この設定が有効になるのは、BE の初回作成時だけです。デプロイ済みのクラスターで設定を変更しても `default-init` は削除されません。その場合は、`DorisCluster` リソースを削除し（PVC は保持されます）、YAML に設定を追加してから、クラスターを再デプロイします。
:::

## ステップ 4. クラスターに接続して読み書きを確認する {#step-4-connect-to-the-cluster-and-verify-reads-and-writes}

FE イメージには MySQL クライアントが含まれているため、FE Pod 内からクラスターに接続できます。

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

初回デプロイ直後の `root` ユーザーにはパスワードが設定されていません。設定方法は、[管理ユーザー名とパスワードの設定](install-config-cluster.md#configure-admin-username-and-password)を参照してください。

### 1. FE と BE の状態を確認する {#1-check-the-fe-and-be-status}

```sql
SHOW FRONTENDS\G
SHOW BACKENDS\G
```

想定される出力（抜粋）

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

`SHOW FRONTENDS` は一行を返し、その行の `IsMaster` と `Alive` はともに `true` です。`SHOW BACKENDS` も一行を返し、その行の `Alive` は `true` です。

### 2. テストデータを書き込み、クエリを実行する {#2-write-and-query-test-data}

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

`INSERT` の想定出力

```text
Query OK, 1 row affected (0.08 sec)
{'label':'label_bcd4ca04f4c64f68_83f746e7aabb2b6e', 'status':'VISIBLE', 'txnId':'2'}
```

`SELECT` の想定出力

```text
+------+-------------+
| id   | msg         |
+------+-------------+
|    1 | hello doris |
+------+-------------+
1 row in set (0.03 sec)
```

`k8s_demo.hello` は動作確認専用のテーブルです。これらの SQL 文は、まずテーブルを削除してから再作成するため、繰り返し実行できます。毎回、上記の行だけが返ります。この行が返れば、FE、BE、データディレクトリはすべて正常に機能しています。MySQL クライアントを終了するには `exit` を実行します。

### 3. データの永続化を確認する（オプション） {#3-optional-verify-data-persistence}

FE と BE の Pod を削除し、StatefulSet が Pod を再作成するまで待ってから、クエリを再実行します。

```shell
kubectl -n doris delete pod doriscluster-sample-fe-0 doriscluster-sample-be-0
kubectl -n doris rollout status statefulset/doriscluster-sample-fe --timeout=600s
kubectl -n doris rollout status statefulset/doriscluster-sample-be --timeout=600s
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot -e "SELECT * FROM k8s_demo.hello"
```

クエリの結果が引き続き `1 | hello doris` であれば、FE のメタデータと BE のデータは PVC に保存されています。Pod が利用可能になってから、FE が BE のハートビートを再び受信するまでに数秒かかります。その間、クエリで `has no queryable replicas` が返ることがあります。約 10 秒待ってから再試行してください。

## クラスターをクリーンアップする {#clean-up-the-cluster}

データを保持したままクラスターを削除するには、以下を実行します。

```shell
kubectl -n doris delete dcr doriscluster-sample
```

この操作では PVC が保持されます。同じ `doriscluster-sample.yaml` でクラスターを再デプロイすると、これらの PVC に保存されているメタデータとデータが再利用されます。

データが不要になった場合は、PVC も削除します。PVC を削除すると、データは復元できません。

```shell
kubectl -n doris delete pvc -l 'app.doris.ownerreference/name in (doriscluster-sample-fe,doriscluster-sample-be)'
```

## 次のステップ {#next-steps}

- Kubernetes クラスターの外部や別の名前空間から Doris にアクセスするには、[Doris クラスターへのアクセス](access-cluster.md)を参照してください。
- レプリカ数、リソース、起動パラメーター、認証方法を変更するには、[Doris クラスターの設定](install-config-cluster.md)を参照してください。
- スケーリング、アップグレード、トラブルシューティングについては、[クラスターの運用](cluster-operation.md)を参照してください。
