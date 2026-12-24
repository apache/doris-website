---
{
    "title": "Workload Group：Doris のプロセス内リソース分離ガイド",
    "sidebar_label": "Workload Group",
    "language": "ja",
    "description": "Workload Group を使って Doris の BE プロセス内の CPU、メモリ、IO リソースを細かく分離し、高負荷のクエリがオンライン業務に影響するのを防ぐ方法を説明します。",
    "keywords": ["Workload Group", "リソース分離", "CPU 制限", "メモリ制限", "IO 制限", "CGroup", "クエリのキューイング", "ワークロード管理", "Workload Group の設定", "Doris のリソース管理"]
}
---

<!-- Knowledge type: Architecture decision -->

Workload Group は、Doris プロセス内の論理的なリソース分離機構です。BE プロセス内の CPU、メモリ、IO リソースを細かく分割し、業務ごとのワークロードが互いに干渉しないようにします。

![Workload Group の構成](/images/workload_group_arch.png)

現在、次の三種類のリソースを分離できます。

- **CPU リソース**のソフト制限（最低保証）とハード制限（上限）を設定できます。
- **メモリリソース**のソフト制限とハード制限を設定できます。
- **IO リソース**では、ローカルファイルとリモートファイルの読み取りに使う IO 帯域幅を制限できます。

:::tip プロセス内分離とプロセス間分離

Workload Group はプロセス内でリソースを分離します。Resource Group や Compute Group が提供するプロセス間分離とは、分離の単位が根本的に異なります。

1. **プロセス内分離**では、共有キャッシュや RPC スレッドプールなどの共有コンポーネントを分離できません。リソース制御によって影響は大幅に軽減されますが、高負荷のタスクが低負荷のタスクのレイテンシーに影響することがあります。
2. **選択の目安**として、ある程度のレイテンシーを許容でき、コストを抑えたい場合は Workload Group を選びます。完全な分離が必要で、より高いコストを許容できる場合は、Resource Group または Compute Group を選び、優先度の高いワークロードを専用の BE ノードに割り当てます。

:::

## バージョン別の注意事項 {#version-notes}

<!-- Knowledge type: Configuration parameters -->

| バージョン | 説明 |
|---------|-------------|
| Doris 2.0 | Workload Group 機能を導入しました。CGroup には依存しません。 |
| Doris 2.1 | Workload Group に CGroup が必要になりました。システムは削除できない `normal` グループを自動作成します。 |
| Doris 4.0 | CPU のソフト制限とハード制限を `min_cpu_percent` / `max_cpu_percent` に、メモリのソフト制限とハード制限を `min_memory_percent` / `max_memory_percent` に統一しました。 |

**アップグレード時の注意事項**

- **1.2 → 2.0** では、クラスター全体のアップグレードが完了してから Workload Group を有効にすることを推奨します。一部のフォロワー FE ノードだけをアップグレードすると、未更新のノードにメタデータがなく、クエリが失敗することがあります。
- **2.0 → 2.1** では、先に CGroup 環境を設定してから、バージョン 2.1 にアップグレードします。

**2.x / 3.x の Workload Group プロパティを 4.x に移行する**

次の旧プロパティは `CREATE WORKLOAD GROUP` と `ALTER WORKLOAD GROUP` で使用できなくなりました。アップグレード時にスクリプトとサンプルを更新してください。

| 旧プロパティ | 4.x での設定 |
| --- | --- |
| `cpu_share` | CPU の最低保証には `min_cpu_percent` を使用します。旧設定は相対的な重みなので、その値を流用せず、ワークロードに応じた割合を指定します。 |
| `cpu_hard_limit` | CPU の上限には `max_cpu_percent` を使用します。 |
| `memory_limit`, `enable_memory_overcommit` | メモリの最低保証と上限には `min_memory_percent` と `max_memory_percent` を使用します。メモリのオーバーコミットを切り替える独立した設定は廃止されました。 |
| `spill_threshold_low_watermark`, `spill_threshold_high_watermark` | `memory_low_watermark` と `memory_high_watermark` を使用します。 |
| `tag` | `FOR <compute_group>` でグループの関連付け先を指定します。非クラウドモードでは、この句がリソースグループを指定します。`tag` プロパティは使用しません。 |

旧バージョンのメタデータは読み込み時に変換されます。メモリのオーバーコミットが有効だったグループは `max_memory_percent = 100%` に変換され、`min_memory_percent` にはデフォルト値の `0%` が設定されます。旧設定のメモリ割合は最低保証に引き継がれません。アップグレード後は `SHOW WORKLOAD GROUPS` で設定を確認し、ワークロードに合わせて最低保証、上限、ウォーターマークを明示的に設定してください。

BE の設定項目 `mem_limit` とクエリのセッション変数 `exec_mem_limit` は引き続き使用でき、それぞれプロセスとクエリのメモリを制御します。廃止されたのは Workload Group のプロパティ `memory_limit` です。

## 主なプロパティ {#core-properties}

<!-- Knowledge type: Configuration parameters -->

### CPU リソースのパラメータ {#cpu-resource-parameters}

| パラメータ | 値の範囲 | 説明 |
|-----------|-------------|-------------|
| `min_cpu_percent` | [0%, 100%] | この Workload Group に確保する CPU 帯域幅の最小値です。CPU の競合時に他のグループがこの帯域幅を奪うことはありません。リソースに余裕があるときは、この値を超えて使用できます。 |
| `max_cpu_percent` | [1%, 100%] | この Workload Group の CPU 帯域幅の上限です。現在の CPU 使用率にかかわらず、このグループの CPU 使用量はこの値を超えません。 |

同じコンピュートグループ（非クラウドモードではリソースグループ）内の Workload Group の `min_cpu_percent` の合計は 100% 以下にしてください。`min_cpu_percent` は `max_cpu_percent` 以下である必要があります。

`min_cpu_percent` のデフォルト値は `0%`、`max_cpu_percent` のデフォルト値は `100%` です。

たとえば、CPU を多用する営業部門（優先度が高い）とマーケティング部門（優先度が低い）が、同じ Doris インスタンスを共有しているとします。営業部門の Workload Group の `min_cpu_percent` を 40%、マーケティング部門の Workload Group の `max_cpu_percent` を 30% に設定すると、営業部門の業務に安定して CPU リソースを割り当てられます。

### メモリリソースのパラメータ {#memory-resource-parameters}

| パラメータ | 値の範囲 | 説明 |
|-----------|-------------|-------------|
| `min_memory_percent` | [0%, 100%] | この Workload Group に確保するメモリの最小量です。メモリ不足時はこの値に基づいてメモリを割り当てます。他のグループが十分なメモリを利用できるよう、必要に応じて一部のクエリを強制終了してメモリを解放します。 |
| `max_memory_percent` | [1%, 100%] | この Workload Group のメモリ使用量の上限です。クエリが使用するメモリがこの値を超えると、ディスクへのスピルが発生するか、クエリが強制終了されます。 |

同じコンピュートグループ（非クラウドモードではリソースグループ）内の Workload Group の `min_memory_percent` の合計は 100% 以下にしてください。`min_memory_percent` は `max_memory_percent` 以下である必要があります。

`min_memory_percent` のデフォルト値は `0%`、`max_memory_percent` のデフォルト値は `100%` です。どちらの割合も、BE プロセスのメモリ上限（`mem_limit` で指定し、設定先は `be.conf`）を基準とします。グループ間の `max_memory_percent` の合計は 100% を超えてもかまいません。物理メモリの容量は変わりません。

### その他のプロパティ {#other-properties}

| プロパティ名 | データ型 | デフォルト値 | 値の範囲 | 説明 |
|---------------|-----------|---------------|-------------|-------------|
| `max_concurrency` | 整数 | 2147483647 | [0, 2147483647] | クエリの最大同時実行数です。デフォルトでは無制限です。実行中のクエリ数が上限に達すると、新しいクエリはキューイング処理に進みます。 |
| `max_queue_size` | 整数 | 0 | [0, 2147483647] | クエリの待機キューの長さです。デフォルトの 0 ではクエリは待機しません。キューが満杯の場合、新しいクエリは直ちに失敗します。 |
| `queue_timeout` | 整数 | 0 | [0, 2147483647] | キューでの待機タイムアウト（ミリ秒）です。デフォルトの 0 ではクエリのタイムアウトを使用します。正の値を指定すると、その値とクエリのタイムアウトのうち短い方を使用します。待機キューの有無は `max_queue_size` で決まるため、この値がゼロでもキューイングは無効になりません。 |
| `scan_thread_num` | 整数 | -1 | -1 / [1, 2147483647] | この Workload Group がスキャンに使用するスレッド数です。-1 の場合、`doris_scanner_thread_pool_thread_num` が正の値なら BE はその値を使用し、それ以外の場合は CPU コア数に基づいてデフォルト値を決めます。 |
| `max_remote_scan_thread_num` | 整数 | -1 | -1 / [1, 2147483647] | 外部データソースの読み取りに使うスキャンスレッドプールの最大スレッド数です。-1 の場合、BE が自動で決めます（通常はコア数に応じます）。 |
| `min_remote_scan_thread_num` | 整数 | -1 | -1 / [1, 2147483647] | 外部データソースの読み取りに使うスキャンスレッドプールの最小スレッド数です。-1 の場合、BE が自動で決めます（通常はコア数に応じます）。 |
| `read_bytes_per_second` | 整数 | -1 | -1 / [1, 9223372036854775807] | Doris の内部テーブルを読み取る際の最大 IO スループット（バイト/秒）です。デフォルトの -1 は無制限です。この制限はフォルダー単位で適用され、スピルファイルの保存先ディレクトリも対象です。 |
| `remote_read_bytes_per_second` | 整数 | -1 | -1 / [1, 9223372036854775807] | Doris の外部テーブルを読み取る際の最大 IO スループット（バイト/秒）です。デフォルトの -1 は無制限です。 |
| `memory_low_watermark` | 整数の割合 | 75% | [1%, 100%] | `max_memory_percent` から求めたグループのメモリ上限に対する低ウォーターマークです。このしきい値を超えると、クエリは低メモリモードに移行します。 |
| `memory_high_watermark` | 整数の割合 | 85% | [1%, 100%] | グループのメモリ上限に対する高ウォーターマークです。メモリ逼迫時の制御とクエリへのメモリ割り当てに使用します。 |
| `slot_memory_policy` | 文字列 | none | none / fixed / dynamic | スロットに基づいてクエリにメモリを割り当てるポリシーです。[ディスクへのスピル](./spill-disk)を参照してください。 |

`memory_low_watermark` は `memory_high_watermark` 以下である必要があります。リモートスキャンの最小スレッド数と最大スレッド数は、両方を -1 にするか、両方を正の値にします。最小値は最大値以下にしてください。

## Workload Group の設定 {#configure-workload-group}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Pre-deployment check / Environment acceptance -->

### 手順 1：CGroup 環境を設定する {#step-1-configure-the-cgroup-environment}

Workload Group は CPU の管理に CGroup を使用します。メモリと IO リソースだけを管理する場合は、この手順を省略できます。

**1. CGroup のバージョンを確認する**

```shell
cat /proc/filesystems | grep cgroup
nodev	cgroup
nodev	cgroup2
nodev	cgroupfs
```

出力に `cgroup` があれば CGroup V1、`cgroup2` があれば CGroup V2 がインストールされています。

**2. 現在有効なバージョンを確認する**

```shell
# If this path exists, the currently effective version is CGroup V1
/sys/fs/cgroup/cpu/

# If this path exists, the currently effective version is CGroup V2
/sys/fs/cgroup/cgroup.controllers
```

**3. CGroup パスの下に doris ディレクトリを作成する**

```shell
# CGroup V1: create under the cpu directory
mkdir /sys/fs/cgroup/cpu/doris

# CGroup V2: create under the cgroup directory
mkdir /sys/fs/cgroup/doris
```

**4. BE プロセスに読み取り、書き込み、実行の権限を付与する**

```shell
# CGroup V1
chmod 770 /sys/fs/cgroup/cpu/doris
chown -R doris:doris /sys/fs/cgroup/cpu/doris

# CGroup V2
chmod 770 /sys/fs/cgroup/doris
chown -R doris:doris /sys/fs/cgroup/doris
```

**5. CGroup V2 で追加の設定を行う（V1 では省略）**

プロセスを CGroup ディレクトリ間で移動できるように、ルートディレクトリの `cgroup.procs` ファイルの権限を変更します。

```shell
chmod a+w /sys/fs/cgroup/cgroup.procs
```

 d oris ディレクトリで cpu コントローラーが有効になっていることを確認します。`doris/cgroup.controllers` に `cpu` が含まれていない場合は、次のコマンドで有効にします。

```shell
# After successful execution, a cpu.max file appears under the doris directory, and the output of cgroup.controllers includes cpu
# If it fails, the parent directory has not enabled the cpu controller either; enable it for the parent directory first
echo +cpu > ../cgroup.subtree_control
```

**6. BE の設定を変更して CGroup パスを指定する**

```shell
# CGroup V1
doris_cgroup_cpu_path = /sys/fs/cgroup/cpu/doris

# CGroup V2
doris_cgroup_cpu_path = /sys/fs/cgroup/doris
```

**7. BE を再起動する**

再起動後、`add thread xxx to group` が `be.INFO` ログに記録されていれば、設定は成功です。

:::tip CGroup を使用する際の注意事項

1. 各マシンに配置する BE インスタンスは一つにすることを推奨します。現在の Workload Group 機能は、同じマシンに複数の BE を配置する構成をサポートしていません。
2. マシンを再起動すると、CGroup パス配下の設定が消去されます。設定を永続化するには、ディレクトリの作成と権限付与を systemd のシステムサービスに登録し、再起動のたびに自動実行します。
3. コンテナ内で CGroup を使用する場合は、コンテナにホストを操作する権限が必要です。

:::

#### コンテナで Workload Group を使用する {#using-workload-group-in-containers}

<!-- Knowledge type: Operational steps -->

Workload Group は CGroup を利用して CPU を管理します。コンテナで使用する場合は、Doris プロセスがホストの CGroup ファイルを読み書きできるように、コンテナを特権モードで起動します。

コンテナでは、割り当てられた CPU リソースを Workload Group がさらに分割します。たとえば、ホストに 64 コアあり、コンテナに 8 コアを割り当て、Workload Group の CPU ハード制限を 50% に設定した場合、実際に利用できるのは 4 コア（8 コア × 50%）です。

メモリと IO は Doris が内部で管理し、外部コンポーネントには依存しません。コンテナでも物理マシンでも、使い方は同じです。Kubernetes 上で Doris を使用する場合は、基盤の権限設定を抽象化する Doris Operator でのデプロイを推奨します。

### 手順 2：Workload Group を作成する {#step-2-create-a-workload-group}

<!-- Knowledge type: Operational steps -->

```sql
CREATE WORKLOAD GROUP IF NOT EXISTS g1
PROPERTIES (
    "min_cpu_percent" = "10%"
);
```

この例では CPU リソースの最低保証を 10% に設定します。バージョン 2.1 以降、システムは `normal` という名前のグループを自動作成します。このグループは削除できません。

:::caution クラウドモードでは Compute Group の明示的な指定が必要
このドキュメントにある CREATE / ALTER / DROP WORKLOAD GROUP の例では、すべて `FOR <compute_group>` 句を省略しています。そのまま実行できるのは **非クラウドモード（ストレージとコンピューティングが一体の構成）**のみで、デフォルトのリソースグループに適用されます。

**クラウドモード（ストレージとコンピューティングが分離された構成）では、`FOR <compute_group>` 句を明示的に指定してください**。省略すると、`Must specify compute group via 'FOR <compute_group>' in cloud mode.` エラーが発生し、ステートメントの実行に失敗します。詳細は [Workload Group を Compute Group に関連付ける](./workload-group-bind-compute-group)を参照してください。
:::

構文の詳細は [CREATE-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-GROUP) を参照してください。

### 手順 3：ユーザーに権限を付与し、Workload Group を関連付ける {#step-3-grant-permissions-to-a-user-and-bind-the-workload-group}

<!-- Knowledge type: Operational steps -->

**ユーザー権限を確認する**

`information_schema.workload_groups` システムテーブルをクエリすると、現在のユーザーが利用できる Workload Group を取得できます。

```sql
SELECT name FROM information_schema.workload_groups;
+--------+
| name   |
+--------+
| normal |
| g1     |
+--------+
```

**権限を付与する**

対象の Workload Group がユーザーに表示されない場合は、管理者アカウントで次の GRANT ステートメントを実行します。

```sql
GRANT USAGE_PRIV ON WORKLOAD GROUP 'g1' TO 'user_1'@'%';
```

その他の権限付与操作については [GRANT-TO](../../sql-manual/sql-statements/account-management/GRANT-TO) を参照してください。

**関連付け方法**

関連付けには次の方法があります。セッション変数はユーザープロパティより優先されます。

| 関連付け方法 | コマンド | 説明 |
|----------------|---------|-------------|
| ユーザープロパティ（永続） | `SET PROPERTY 'default_workload_group' = 'g1';` | ユーザーが使用するデフォルトの Workload Group です。空にはできません。 |
| セッション変数（一時的） | `SET workload_group = 'g1';` | 現在のセッションでのみ有効です。デフォルトでは空です。 |

## Workload Group の管理 {#manage-workload-group}

<!-- Knowledge type: Operational steps -->

### Workload Group を表示する {#view-workload-group}

**方法 1：SHOW ステートメント**

```sql
SHOW WORKLOAD GROUPS;
```

[SHOW-WORKLOAD-GROUPS](../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS) を参照してください。

**方法 2：システムテーブルへのクエリ**

```sql
SELECT name, min_cpu_percent FROM information_schema.workload_groups WHERE name = 'g1';
+------+-----------------+
| name | min_cpu_percent |
+------+-----------------+
| g1   | 10%             |
+------+-----------------+
```

### Workload Group を変更する {#modify-workload-group}

```sql
ALTER WORKLOAD GROUP g1 PROPERTIES('min_cpu_percent' = '20%');

SELECT min_cpu_percent FROM information_schema.workload_groups WHERE name = 'g1';
+-----------------+
| min_cpu_percent |
+-----------------+
| 20%             |
+-----------------+
```

[ALTER-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-GROUP) を参照してください。

### Workload Group を削除する {#drop-workload-group}

```sql
DROP WORKLOAD GROUP g1;
```

[DROP-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/DROP-WORKLOAD-GROUP) を参照してください。

## 制限の効果を検証する {#effect-verification}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

以下では、ClickBench を使って検証する方法を説明します。CPU と IO の数値は過去の測定例です。実際の結果はテスト環境によって異なります。

### メモリのハード制限の効果を検証する {#verify-the-memory-hard-limit-effect}

アドホッククエリのメモリ使用量は予測が難しいことがあります。`max_memory_percent` を設定すると、各 BE で Workload Group に計上されるメモリ使用量に上限を設けられます。メモリが逼迫すると、スピルが有効で、かつオペレーターが対応していれば、ディスクへのスピルが発生することがあります。メモリを回収できない場合は、クエリがキャンセルされることがあります。

**メモリのハード制限を引き下げる前**

ここではデフォルトの `max_memory_percent = 100%` を使い、グループ固有の上限を引き下げません。BE プロセスとクエリのメモリ上限は引き続き適用されます。

1. テスト環境でグループを作成し、負荷テストの各接続をそのグループに関連付けます。次の例は、非クラウドモードで管理者アカウントを使用します。クラウドモードでは、CREATE / ALTER の各ステートメントに `FOR <compute_group>` を追加し、テスト接続でそのコンピュートグループを使用してください。

    ```sql
    CREATE WORKLOAD GROUP g2 PROPERTIES (
        'min_memory_percent' = '0%',
        'max_memory_percent' = '100%'
    );
    SET workload_group = 'g2';
    ```

2. `g2` を使用する 3 つの接続で ClickBench の q29 を同時に実行し、各 BE でのグループのメモリ使用量を記録します。

    ```sql
    SELECT u.BE_ID, u.WORKLOAD_GROUP_ID,
           u.MEMORY_USAGE_BYTES / 1024 / 1024 AS wg_mem_used_mb
    FROM information_schema.workload_group_resource_usage u
    JOIN information_schema.workload_groups g ON u.WORKLOAD_GROUP_ID = g.ID
    WHERE g.NAME = 'g2' AND g.COMPUTE_GROUP = 'default';
    ```

    クラウドモードでは、`default` をコンピュートグループ名に置き換えます。プロセスの RSS には共有キャッシュやメタデータなども含まれるため、通常は個別グループのメモリ使用量を上回ります。

**メモリのハード制限を引き下げた後**

1. グループの上限を BE プロセスのメモリ上限の 1% に設定します。最低保証が新しい上限を超えないよう、最低保証も 0% に設定します。

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES (
        'min_memory_percent' = '0%',
        'max_memory_percent' = '1%'
    );
    SHOW WORKLOAD GROUPS LIKE 'g2';
    ```

2. 同じワークロードと監視クエリを再実行します。バイト単位の上限は `1% x BE process memory limit` です。プロセスの上限は `mem_limit` で指定し、設定先は `be.conf` です。たとえば、プロセスの上限が 100 GiB なら、その BE でのグループの上限は 1 GiB です。メモリのウォーターマークに達すると、上限に達する前にメモリ制御が働くことがあります。また、サンプリングとメモリ回収には時間がかかります。

3. メモリ使用量、クエリ結果、`be.INFO` を確認します。クエリやスピルの設定に応じて、スピルが発生したり、メモリ上限エラーでクエリが失敗したりします。使用量が 1.5 GB になるとは限らず、エラーメッセージも一定ではありません。結果は BE のメモリ上限、クエリ、同時実行数、バージョンによって異なります。

:::tip 本番環境での運用

メモリ上限を低く設定すると、多くのクエリが失敗することがあります。本番環境では、適切な `max_memory_percent` をクエリのキューイングやスピルと組み合わせて、クエリの成功率を保ちながらメモリの逼迫を抑えます。

:::

### CPU のハード制限の効果を検証する {#verify-the-cpu-hard-limit-effect}

Doris の代表的なワークロードは次の三種類です。それぞれに適した設定を以下に示します。

| ワークロードの種類 | 特徴 | 推奨設定 |
|---------------|-----------------|---------------------------|
| 主要なレポート用クエリ | CPU を多用し、高い可用性が求められる | CPU ソフト制限を使用し、優先度を高めに設定する |
| アドホッククエリ | SQL が不定で、リソース使用量が予測できない | CPU ハード制限を低めに設定する |
| ETL クエリ | SQL は固定されているが、リソース使用量が一時的に急増することがある | CPU ハード制限を設定し、オンライン業務への影響を防ぐ |

BE の CPU が飽和すると、RPC などの内部コンポーネントが使用できる CPU リソースも減り、クラスター全体の可用性が大きく低下します。そのため、**本番環境では、CPU 使用量に上限を設けるハード制限を推奨します**。

**テスト環境**は FE 1 台、BE 1 台、96 コアのマシンです。データセットは ClickBench、テスト SQL は q29 です。

メモリテストの `g2` を再利用する場合は、1% のメモリ上限が CPU のテストに影響しないよう、メモリ上限を元に戻し、CPU の設定をリセットします。

```sql
ALTER WORKLOAD GROUP g2 PROPERTIES (
    'max_memory_percent' = '100%',
    'min_cpu_percent' = '0%',
    'max_cpu_percent' = '100%'
);
```

1. jmeter で 3 件のクエリを同時に実行し、BE プロセスの CPU 使用率を高めます。top コマンドの表示では CPU 使用率は 7600% で、約 76 コアに相当します。

    ![CPU のハード制限を設定する前の使用率](/images/workload-management/use_wg_cpu_1.png)

2. Workload Group の CPU ハード制限を 10% に変更します。

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES('max_cpu_percent' = '10%');
    ```

3. 負荷テストを再実行します。プロセスが使用できるのは約 9～10 コアで、総コア数の 10% に相当します。

    ![CPU のハード制限を設定した後の使用率](/images/workload-management/use_wg_cpu_2.png)

4. システムテーブルで、CPU 使用率が約 10% に抑えられていることを確認します。

    ```sql
    SELECT CPU_USAGE_PERCENT FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +-------------------+
    | CPU_USAGE_PERCENT |
    +-------------------+
    |              9.57 |
    +-------------------+
    1 row in set (0.02 sec)
    ```

:::tip CPU リソースの設定時の注意事項

1. 低レイテンシーが求められる環境で可用性を確保するには、同じコンピュートグループ（非クラウドモードではリソースグループ）内の Workload Group の CPU 設定値の合計を 100% 未満に抑え、他のコンポーネントが使える余裕を残すことを推奨します。レイテンシーが問題にならず、リソース使用率を最大化したい場合は、合計を 100% に設定できます。
2. FE は Workload Group のメタデータを 30 秒間隔で BE に同期します。変更の反映には最大 30 秒かかることがあります。

:::

:::tip 高スループットのデータロードに関する注意事項

CPU ハード制限のテストにはクエリのワークロードを使うと、より正確な結果が得られます。高スループットのデータロードでは Compaction が発生することがあります。現在、Compaction は Workload Group の管理対象外であるため、測定値が Workload Group の設定値を上回ることがあります。

:::

### ローカル IO のハード制限の効果を検証する {#verify-the-local-io-hard-limit-effect}

OLAP システムで ETL や大規模なアドホッククエリを実行すると、複数のスレッドが複数のディスクファイルを並列にスキャンし、大量のディスク IO が発生します。これにより、ほかのオンラインクエリが影響を受けます。オフラインの ETL タスクに IO 帯域幅の上限を設定すると、オンラインのレポート作成や分析への影響を抑えられます。

**テスト環境**は FE 1 台、BE 1 台、96 コアのマシンです。データセットは ClickBench です。

**IO のハード制限を設定する前**

1. キャッシュを無効にします。

    ```sql
    -- Clear the operating system cache
    sync; echo 3 > /proc/sys/vm/drop_caches

    -- Disable the BE page cache
    disable_storage_page_cache = true
    ```

2. ClickBench テーブルを同時実行なしで全件スキャンします。

    ```sql
    SET dry_run_query = true;
    SELECT * FROM hits.hits;
    ```

3. システムテーブルに表示される最大スループットは約 3 GB/s です。

    ```sql
    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 1146.6208400726318 |
    +--------------------+
    1 row in set (0.03 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 3496.2762966156006 |
    +--------------------+
    1 row in set (0.04 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 2192.7690029144287 |
    +--------------------+
    1 row in set (0.02 sec)
    ```

4. pidstat コマンドでプロセスの IO を確認します。最初の列はプロセス ID、次の列は読み取り IO スループット（KB/s）です。制限がない場合の最大スループットは約 2 GB/s です。

    ![ローカル IO の制限前の読み取りスループット](/images/workload-management/use_wg_io_1.png)

**IO のハード制限を設定した後**

1. キャッシュを無効にします。

    ```sql
    -- Clear the operating system cache
    sync; echo 3 > /proc/sys/vm/drop_caches

    -- Disable the BE page cache
    disable_storage_page_cache = true
    ```

2. 最大読み取りスループットを 100 MB/s に制限します。

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES('read_bytes_per_second' = '104857600');
    ```

3. システムテーブルから、最大 IO スループットが約 98 MB/s に抑えられていることを確認できます。

    ```sql
    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 97.94296646118164  |
    +--------------------+
    1 row in set (0.03 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 98.37584781646729  |
    +--------------------+
    1 row in set (0.04 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 98.06641292572021  |
    +--------------------+
    1 row in set (0.02 sec)
    ```

4. pidstat で確認すると、プロセスの最大 IO スループットは約 131 MB/s です。

    ![ローカル IO の制限後の読み取りスループット](/images/workload-management/use_wg_io_2.png)

:::tip IO の測定時の注意事項

1. システムテーブルの `LOCAL_SCAN_BYTES_PER_SECOND` は、プロセス単位で集計した値です。ファイルパスを 12 個設定している場合は、12 個のパスの IO のうち最大の値が表示されます。ファイルパスごとの IO スループットは Grafana の監視画面で確認できます。
2. OS と Doris のページキャッシュがあるため、Linux の IO 監視スクリプトで観測される値は、通常、システムテーブルの値よりも小さくなります。

:::

### リモート IO のハード制限の効果を検証する {#verify-the-remote-io-hard-limit-effect}

BrokerLoad と S3Load は、大量のデータをまとめてロードする際によく使われます。Doris が複数のスレッドで HDFS/S3 から並列にデータを読み取ると、外部ストレージに大きな負荷がかかり、ほかのジョブの安定性に影響します。リモート IO 帯域幅に上限を設けることで、データロードがほかの業務に与える影響を抑えられます。

**テスト環境**では、16 コア、メモリ 64 GB の同一マシンに FE 1 インスタンスと BE 1 インスタンスを配置します。ClickBench データセットのうち 10百万行を S3 にアップロードし、テストに使用します。

スキーマ情報を確認します。

```sql
DESC FUNCTION s3 (
    "URI" = "https://bucketname/1kw.tsv",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "format" = "csv",
    "use_path_style" = "true"
);
```

**リモート読み取り IO を制限する前**

1. 同時実行なしでテーブル全体をスキャンします。

    ```sql
    -- Set to scan data only, do not return results
    SET dry_run_query = true;

    SELECT * FROM s3(
        "URI" = "https://bucketname/1kw.tsv",
        "s3.access_key" = "ak",
        "s3.secret_key" = "sk",
        "format" = "csv",
        "use_path_style" = "true"
    );
    ```

2. システムテーブルに表示されるリモート IO スループットは約 837 MB/s です。実際のスループットは BE と外部ストレージ間の帯域幅に左右されます。

    ```sql
    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     837 |
    +---------+
    1 row in set (0.104 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     867 |
    +---------+
    1 row in set (0.070 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     867 |
    +---------+
    1 row in set (0.186 sec)
    ```

3. `sar -n DEV 1 3600` でマシンのネットワーク帯域幅を確認します。先頭列は毎秒の受信量（KB/s）です。マシン全体の最大ネットワーク帯域幅は約 1033 MB/s です。

    ![リモート IO の制限前のネットワーク受信量](/images/workload-management/use_wg_rio_1.png)

**リモート読み取り IO を制限した後**

1. リモート読み取り IO のスループットを 100 MB/s に制限します。

    ```sql
    ALTER WORKLOAD GROUP normal PROPERTIES('remote_read_bytes_per_second' = '104857600');
    ```

2. 同時実行なしでテーブル全体をスキャンします。

    ```sql
    SET dry_run_query = true;

    SELECT * FROM s3(
        "URI" = "https://bucketname/1kw.tsv",
        "s3.access_key" = "ak",
        "s3.secret_key" = "sk",
        "format" = "csv",
        "use_path_style" = "true"
    );
    ```

3. システムテーブルから、リモート読み取り IO のスループットが約 100 MB/s に抑えられていることを確認できます。アルゴリズムの特性上、値は変動し、短時間のピークが発生することがあります。

    ```sql
    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |      56 |
    +---------+
    1 row in set (0.010 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     131 |
    +---------+
    1 row in set (0.009 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     111 |
    +---------+
    1 row in set (0.009 sec)
    ```

4. `sar -n DEV 1 3600` で NIC の受信トラフィックを確認します。先頭列は毎秒の受信データ量です。最大値は約 207 MB/s まで下がり、IO 制限が効いていることを確認できます。sar コマンドが表示するのはマシン全体のトラフィックで、通常は Doris の統計値よりも大きくなります。

    ![リモート IO の制限後のネットワーク受信量](/images/workload-management/use_wg_rio_2.png)

## よくある質問 {#faq}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

### Q：CPU のハード制限を設定しても有効にならない {#q-the-cpu-hard-limit-is-configured-but-does-not-take-effect}
1. **環境の初期化に失敗している場合**は、`SHOW WORKLOAD GROUPS` で対象グループの ID を取得します。CGroup V1 のパスにある `/sys/fs/cgroup/cpu/doris/query/<workload_group_id>/tasks` に、対象の Workload Group のスレッド ID が含まれているかを確認します。スレッド ID は `top -H -b -n 1 -p pid` で取得できます。あわせて、`cpu.cfs_quota_us` の値が -1 かどうかを確認します。-1 の場合、ハード制限は有効になっていません。
2. **BE プロセスの CPU 使用率が設定値を超える場合**は、Workload Group 自体の CPU 使用率を確認します。Workload Group が管理するのは、クエリスレッドとデータロード用の memtable フラッシュスレッドです。Compaction など、BE 内のほかのコンポーネントも CPU を使用するため、プロセス全体の CPU 使用率は通常、Workload Group の設定値よりも高くなります。検証用の Workload Group を作成すると、`information_schema.workload_group_resource_usage` でそのグループ自体の CPU 使用率を確認できます（バージョン 2.1.6 以降）。

### Q：Workload Group の数がデフォルトで 15 に制限されている {#q-the-default-workload-group-count-is-limited-to-15}
Workload Group はマシン単位でリソースを分割します。グループを増やしすぎると、各グループに割り当てられるリソースが少なくなります。業務上さらに多くのグループが必要な場合は、クラスターを複数の BE の集合に分け、それぞれに異なる Workload Group を作成することを検討してください。FE の設定項目 `workload_group_max_num` を変更して、一時的にこの上限を引き上げることもできます。

### Q：多数の Workload Group を設定すると「Resource temporarily unavailable」エラーが発生する {#q-after-configuring-many-workload-groups-the-error-resource-temporarily-unavailable-appears}
各 Workload Group は独立した一連のスレッドプールを持ちます。グループを作成しすぎると、BE プロセスが起動しようとするスレッドの数が OS の上限を超えることがあります。OS の設定を変更し、BE プロセスが作成できるスレッド数の上限を引き上げてください。
