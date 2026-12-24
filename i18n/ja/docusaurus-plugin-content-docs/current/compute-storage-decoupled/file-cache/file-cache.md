---
{
    "title": "ファイルキャッシュの設定と使い方（コンピュート・ストレージ分離構成）",
    "sidebar_label": "ファイルキャッシュの設定",
    "language": "ja",
    "description": "コンピュート・ストレージ分離モードの Doris でクエリ性能を向上させ、オブジェクトストレージのコストを削減するために、ファイルキャッシュの設定、インデックスのみのキャッシュ書き込み、クエリ単位のキャッシュ制御、キャッシュのウォームアップと追い出し、ヒット率の監視、TTL ポリシーを解説します。",
    "keywords": ["Doris ファイルキャッシュ", "コンピュート・ストレージ分離構成のキャッシュ", "ファイルキャッシュ", "インデックスのみのキャッシュ書き込み", "キャッシュのウォームアップ", "ピアキャッシュからの読み取り", "キャッシュクォータ", "file_cache_query_limit_bytes", "TTL キャッシュ", "LRU", "キャッシュヒット率", "オブジェクトストレージのアクセス高速化"]
}
---

<!-- Knowledge type: Architecture and design decisions -->
<!-- Applicable scenarios: Compute-storage decoupled deployment / Query performance optimization / Object storage cost optimization -->

コンピュート・ストレージ分離モードでは、データを S3 や HDFS などのリモートオブジェクトストレージに保存します。Doris は BE ノードのローカルディスクをファイルキャッシュ層として使い、複数のキューを用いる LRU（Least Recently Used）方式でキャッシュ領域を効率的に管理します。インデックスとメタデータのアクセス経路は、ホットデータのキャッシュヒット率を最大化するように最適化されています。

複数のコンピュートグループを使う構成では、Doris の**キャッシュのウォームアップ**機能を利用できます。新しいコンピュートグループの起動時に、指定したテーブルやパーティションのデータを先回りして取得し、ローカルキャッシュを速やかに構築することで、初回クエリの性能を向上させます。[ピアキャッシュからの読み取り](./file-cache-peer-read)を有効にすると、ローカルキャッシュにないブロックは、リモートストレージにフォールバックする前に、別の BE のキャッシュから取得します。他のコンピュートグループの BE も取得先になります。

## ファイルキャッシュの役割 {#the-role-of-file-cache}

<!-- Knowledge type: Architecture and design decisions -->

コンピュート・ストレージ分離モードでは、リモートストレージへのアクセスに伴い、通常は次の二種類の問題が生じます。

| 問題 | 説明 |
|---|---|
| アクセスレイテンシが高い | オブジェクトストレージはローカルディスクよりもレイテンシがはるかに高く、同時アクセスが多いときにその差が特に顕著になる |
| QPS / 帯域幅の制限 | オブジェクトストレージには通常、QPS の上限や帯域幅の制約があり、クエリの同時実行数が多いとボトルネックになる |
| 従量課金によるコスト | オブジェクトストレージはリクエスト数とデータ転送量に応じて課金されるため、アクセス頻度が高いほど運用コストが増える |

Doris はホットデータをローカルディスクにキャッシュすることで、クエリのレイテンシを大幅に短縮するとともに、オブジェクトストレージへの直接リクエストを減らしてコストを抑えます。

### キャッシュするファイルの種類 {#cached-file-types}

Doris のファイルキャッシュは、主に次の二種類のファイルをキャッシュします。

- **Segment データファイル**。Doris の内部テーブルデータを格納する基本単位です。キャッシュするとデータの読み取りが速くなり、クエリ性能が向上します。
- **転置インデックスファイル**。クエリのフィルター処理を高速化します。キャッシュすると条件を満たすデータをより速く特定でき、複雑なクエリにも対応できます。

## キャッシュの設定 {#cache-configuration}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Pre-deployment configuration for compute-storage decoupled mode / BE parameter tuning -->

Doris は、BE 設定ファイルにある以下のパラメーターでファイルキャッシュの動作を制御します。

### ファイルキャッシュを有効にする {#enabling-file-cache}

| パラメーター | デフォルト値 | 説明 |
|---|---|---|
| `enable_file_cache` | `true` | ファイルキャッシュ機能を有効にするかどうかを指定します。バージョン 4.1.5 からデフォルトで有効です（以前は `false`）。コンピュート・ストレージ分離モードでは、BE が常に強制的に有効にします。 |

:::caution

`file_cache_path` のデフォルトは、BE のデプロイ先ディレクトリ配下にあるストレージディレクトリです。`total_size` を指定しない場合、ディスク使用率が 85%–88% に達するまでキャッシュが増えることがあります。キャッシュサイズに上限を設けるには、`total_size` を設定してください。

:::

同名のセッション変数も有効にする必要があります。設定値とアップグレード時のデフォルト値については、[セッション変数](../../sql-manual/basic-element/session-variables.md#enable_file_cache)を参照してください。

### 非同期キャッシュ書き込みと再起動後の追い出し順序 {#asynchronous-cache-writes-and-eviction-order-after-a-restart}

4.1.4 以降では、BE で `enable_async_file_cache_write=true` を設定すると、通常のリモート読み取りで取得したデータをバックグラウンドスレッドでファイルキャッシュに書き込めます。この設定はデフォルトで無効です。明示的なウォームアップとダウンロードは引き続き同期的に完了します。クエリがローカルディスクへの書き込みを長時間待つ場合は、この設定を有効にすることを検討してください。同時実行数を増やす前に、ディスク負荷と [BE の書き込み待ちバイト数の上限](../../admin-manual/config/be-config.md#async_file_cache_write_max_pending_bytes)を確認してください。

4.2.0 では、`file_cache_background_lru_dump_tail_record_num` のデフォルト値が `5000000` から `0` に変わりました。再起動後に追い出し順序を復元するために LRU キューの末尾をバックグラウンドで保存する処理は、デフォルトで行われなくなりました。ファイルキャッシュは引き続き有効です。以前の動作に戻すには、正の値を設定してください。

### インデックスのみをキャッシュに書き込む設定 {#configuring-index-only-cache-writes}

ローカルキャッシュの容量が限られ、クエリ性能がインデックスと Segment メタデータに大きく依存する場合は、インデックスのみを書き込むポリシーを有効にできます。このポリシーは、データ取り込み、Schema Change、Compaction などの書き込み経路がファイルキャッシュに**能動的に書き込む**内容を制限します。クエリの読み取りがキャッシュミスした後の補充や、キャッシュのウォームアップには影響しません。

Doris は、グローバルポリシーを一つ、Compaction 専用のポリシーを二つ提供します。

| パラメーター | 型 | デフォルト値 | 適用範囲 | 説明 |
|---|---|---|---|---|
| `enable_file_cache_write_index_file_only` | Boolean | `false` | コンピュート・ストレージ分離モードでのすべての rowset 書き込み。データ取り込み、Schema Change、Cumulative Compaction、Base Compaction を含む | **Doris 4.0.8 以降の 4.0 系、および Doris 4.1.4 以降の 4.1 系でサポートされます。** `true` に設定すると、Segment データを能動的にキャッシュしません。Segment がクローズされた後、そのフッターと内部インデックスの範囲を同期的にプリロードします。独立した転置インデックスファイルは引き続きファイルキャッシュに書き込みます。このパラメーターは、二つの Compaction 専用パラメーターよりも優先されます |
| `enable_file_cache_write_base_compaction_index_only` | Boolean | `false` | Base Compaction | 既存の Base Compaction ポリシーが出力をファイルキャッシュに書き込むと判断した場合に限り、Segment ファイルの能動的なキャッシュを抑止し、独立した転置インデックスファイルのキャッシュを継続します。本来キャッシュを経由しない Base Compaction の出力が、このパラメーターによってキャッシュされることはありません |
| `enable_file_cache_write_cumu_compaction_index_only` | Boolean | `false` | Cumulative Compaction | Cumulative Compaction の出力をファイルキャッシュに書き込む際に、Segment ファイルの能動的なキャッシュを抑止し、独立した転置インデックスファイルのキャッシュを継続します |

書き込み経路では、以下の優先順位でキャッシュの動作を決定します。

1. `enable_file_cache=false` が最優先です。Segment のフッターと内部インデックスのプリロード、独立した転置インデックスの書き込みを含む、ファイルキャッシュへのすべての書き込みを無効にします。
2. `enable_file_cache=true` かつ `enable_file_cache_write_index_file_only=true` の場合、グローバルなインデックス限定ポリシーが有効になります。二つの Compaction 専用パラメーターは最終的な動作に影響しません。適応型書き込み、Compaction の出力保持ポリシー、キャッシュヒット率のしきい値、リクエスト単位の `write_file_cache` 設定によって Segment データが能動的にキャッシュされることはありません。インデックス関連のデータは、引き続き前述のグローバルポリシーに従って書き込まれます。
3. グローバルなインデックス限定ポリシーが無効な場合、Base Compaction と Cumulative Compaction の専用パラメーターは、それぞれに対応する出力のうち、**すでにキャッシュ対象と判定された**出力にだけ追加の制限を適用します。他の書き込みや、クエリの読み取り経路には影響しません。
4. インデックス限定の三つのパラメーターがすべて `false` の場合、能動的なキャッシュ書き込み、適応型書き込み、Compaction の出力保持には既存の動作が適用されます。

:::caution

二つの Compaction 専用パラメーターは、独立した転置インデックスファイルと Segment ファイルの区別にのみ使われます。グローバルなインデックス限定ポリシーで行われる、Segment のフッターと内部インデックスの範囲のプリロードは実行しません。独立した転置インデックスと、Segment の内部インデックスおよびメタデータの両方を能動的にキャッシュに保持するには、`enable_file_cache_write_index_file_only` を使用してください。

:::

#### グローバルなインデックス限定ポリシーを有効にする {#enabling-the-global-index-only-policy}

すべての BE ノードの `be.conf` に以下を設定します。

```properties
enable_file_cache=true
enable_file_cache_write_index_file_only=true
enable_file_cache_write_base_compaction_index_only=false
enable_file_cache_write_cumu_compaction_index_only=false
```

この設定での動作は以下のとおりです。

| シナリオ | ファイルキャッシュへの能動的な書き込み |
|---|---|
| データ取り込み、Schema Change、Cumulative Compaction、Base Compaction | Segment データは能動的に書き込みません。Segment のフッターと内部インデックスの範囲は同期的にプリロードし、独立した転置インデックスファイルはキャッシュに書き込みます |
| クエリによるデータページの読み取り | 従来どおりに動作します。キャッシュミス後も、既存の読み取り経路のルールに従って Segment データをキャッシュに補充できます |
| キャッシュのウォームアップ | 従来どおりに動作します |
| Packed File | パックされた小さな Segment ファイルは、ファイル全体のキャッシュ対象から外れます。パックされた小さな独立インデックスファイルは、引き続きファイル全体をキャッシュできます |

グローバルなインデックス限定ポリシーでは、Segment のフッターと内部インデックスの範囲を同期読み取りによってキャッシュに書き込みます。この処理は `enable_flush_file_cache_async` の影響を受けません。独立した転置インデックスファイルでは、既存の直接書き込みと非同期フラッシュが引き続き使われます。

#### Compaction の出力だけを制限する {#restricting-only-compaction-output}

データ取り込みや Schema Change の能動的なキャッシュ書き込みに影響を与えずに、Compaction の出力がキャッシュ領域を圧迫するのを抑えるには、以下のように設定します。

```properties
enable_file_cache=true
enable_file_cache_write_index_file_only=false
enable_file_cache_write_base_compaction_index_only=true
enable_file_cache_write_cumu_compaction_index_only=true
```

Cumulative Compaction はデフォルトで出力をキャッシュに書き込むため、対応するパラメーターを有効にすると、Segment ファイルをスキップし、独立した転置インデックスファイルだけを保持します。Base Compaction は引き続き、まず `enable_file_cache_keep_base_compaction_output` と入力 rowset のキャッシュヒット率を用いて、出力をキャッシュするかどうかを判断します。Base Compaction のインデックス限定パラメーターが書き込み内容を制限するのは、その判断の後です。

#### 推奨事項 {#recommendations}

- これら三つは BE パラメーターです。ノードごとに異なるキャッシュ書き込みポリシーが適用されないように、同じコンピュートグループ内のすべての BE ノードで設定を揃えてください。
- 「インデックスのみ」の設定でも、ファイルキャッシュに Segment データが入る場合があります。クエリがキャッシュミスしたデータページを読み取ると、Segment データをキャッシュに補充できるためです。
- このポリシーは、データ取り込みや Compaction によってキャッシュ内の有用なデータが押し出されるのを抑えます。ただし、書き込み直後に大規模なデータスキャンを行うと、リモートストレージからの読み取りが増えることがあります。本番のクエリワークロードでベンチマークを行い、Index キューの追い出しと SQL プロファイルのインデックス読み取りメトリクスを監視してください。

### キャッシュパスとサイズを設定する {#configuring-cache-paths-and-size}

```plaintext
file_cache_path  Default: the storage directory under the BE deployment path
```

このパラメーターは JSON 配列です。各要素でキャッシュパスとその属性を指定します。使用できるフィールドは以下のとおりです。

| フィールド | 説明 |
|---|---|
| `path` | キャッシュファイルの保存先パス |
| `total_size` | このパスのキャッシュ総容量（バイト単位） |
| `ttl_percent` | TTL キューに割り当てる領域の割合 |
| `normal_percent` | Normal キューに割り当てる領域の割合 |
| `disposable_percent` | Disposable キューに割り当てる領域の割合 |
| `index_percent` | Index キューに割り当てる領域の割合 |
| `storage` | キャッシュの保存先の種類。`disk`（デフォルト）または `memory` |

**設定例**

- 単一パスの設定

    ```json
    [{"path":"/path/to/file_cache","total_size":21474836480}]
    ```

- 複数パスの設定

    ```json
    [{"path":"/path/to/file_cache","total_size":21474836480},{"path":"/path/to/file_cache2","total_size":21474836480}]
    ```

- メモリを保存先にする設定

    ```json
    [{"path": "xxx", "total_size":53687091200, "storage": "memory"}]
    ```

### キャッシュの自動消去 {#automatic-cache-clearing}

| パラメーター | デフォルト値 | 説明 |
|---|---|---|
| `clear_file_cache` | `false` | BE の再起動時に、キャッシュ済みのデータを自動で消去するかどうかを指定します。`true` に設定すると、再起動のたびにキャッシュを消去します。 |

### キャッシュの事前追い出し {#proactive-eviction}

事前追い出しは、キャッシュ使用率がしきい値に達した時点で先回りして領域を解放します。これにより、クエリ実行中に空き領域が不足して追い出しが発生し、性能が変動するのを防ぎます。

| パラメーター | デフォルト値 | 説明 |
|---|---|---|
| `enable_evict_file_cache_in_advance` | `true` | 事前追い出しを有効にするかどうか |
| `file_cache_enter_need_evict_cache_in_advance_percent` | `88` | 事前追い出しを開始する使用率のしきい値（%）。使用中のキャッシュ領域または inode 数の割合がこの値に達すると、事前追い出しを開始します |
| `file_cache_exit_need_evict_cache_in_advance_percent` | `85` | 事前追い出しを停止する使用率のしきい値（%）。使用中のキャッシュ領域の割合がこの値まで下がると、追い出しを停止します |

## キャッシュクォータ {#cache-quota}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Multi-user shared cache / Preventing large-query cache thrashing -->

Doris は、クエリ単位のファイルキャッシュ制御を独立した仕組みとして二つ提供します。クエリがすでに占有しているキャッシュ領域を制限するか、以降のキャッシュ補充を停止するかに応じて、パラメーターを選択してください。

| 制御方式 | 主なパラメーター | 上限到達後の動作 | 用途 |
|---|---|---|---|
| キャッシュ占有率で制限する | `file_cache_query_limit_percent` | 新しいキャッシュブロックも書き込めます。BE はまず、現在のクエリ用に記録されたブロックのうち解放可能なものを追い出し、必要に応じて他のキャッシュキューからも追い出します | 以降のキャッシュ補充を許可しつつ、クエリのキャッシュ占有量を制限する |
| リモートスキャンのキャッシュ書き込みをバイト数のしきい値で停止する | `file_cache_query_limit_bytes` | 次のキャッシュブロックを追加すると、書き込みを許可した累計バイト数がしきい値を超える場合、その BE でクエリはキャッシュミス時にリモートからのみ読み取るモード（remote-only-on-miss）に移行します。以降のミスではリモートストレージから読み取り、ファイルキャッシュへの追加書き込みを行いません | 大規模なリモートスキャンによるキャッシュ書き込みと、キャッシュ内容の入れ替わりを抑える |
| TopN の遅延マテリアライゼーションのフェーズ 2 でキャッシュ書き込みを停止する | `enable_topn_lazy_mat_phase2_no_write_file_cache` | TopN の遅延マテリアライゼーションのフェーズ 2 で行う行の参照は、キャッシュミス時にリモートストレージから直接読み取り、ファイルキャッシュを補充しません | TopN が参照する再利用頻度の低いデータによって、キャッシュ内の有用なデータが押し出されるのを防ぐ |

### キャッシュ占有率で制限する {#limit-by-cache-footprint-percentage}

> この機能はバージョン 4.0.3 以降でサポートされます。

キャッシュ占有率の上限を設定すると、単一のクエリがファイルキャッシュの各インスタンスで占有できる最大割合を制限できます。複数のユーザーや複雑なクエリがキャッシュを共有する場合に、一つの大規模クエリが過剰なキャッシュ領域を占有し、他のホットデータを追い出すリスクを抑えます。

この機能には、BE 設定、FE 設定、セッション変数の三つのレベルの設定があります。

**BE 設定**

| パラメーター | 型 | デフォルト値 | 説明 |
|---|---|---|---|
| `enable_file_cache_query_limit` | Boolean | `false` | BE 側でクエリのキャッシュ使用量制限を有効にするためのスイッチです。有効な場合に限り、BE は FE から渡されたクエリの制限パラメーターを処理します |

**FE 設定**

| パラメーター | 型 | デフォルト値 | 説明 |
|---|---|---|---|
| `file_cache_query_limit_max_percent` | Integer | `100` | クエリのキャッシュクォータに設定できる最大値。セッション変数が上限を超えていないかの検証に使います |

**セッション変数**

| 変数 | 型 | デフォルト値 | 説明 |
|---|---|---|---|
| `file_cache_query_limit_percent` | Integer | `-1` | 明示的に設定する場合、値は `[1, file_cache_query_limit_max_percent]` の範囲内である必要があります。単一のクエリが使用できるキャッシュの最大割合を指定します。算出されるクォータは 256 MB 以上にしてください。これを下回ると、BE がログに警告を出力します |

この制御を使用する前に、BE で `enable_file_cache` と `enable_file_cache_query_limit` の両方を有効にし、クエリのセッションで `enable_file_cache` が `true` になっていることを確認してください。

**使用例**

```sql
-- Limit a single query to using at most 50% of the cache
SET file_cache_query_limit_percent = 50;

-- Execute the query
SELECT * FROM large_table;
```

以降のキャッシュミスでも、ファイルキャッシュへの書き込みは可能です。クエリのキャッシュ占有量がクォータを超えると、BE はクエリ単位の LRU 記録と他のキャッシュキューを使って領域を解放します。この制御によって、クエリが以降の書き込みを停止するモードに移行することはありません。

### リモートスキャンのキャッシュ書き込みをバイト数のしきい値で停止する {#stop-remote-scan-cache-writes-by-byte-threshold}

> この機能は、4.1 系の 4.1.4 以降と 4.2.0 でサポートされます。4.0 系では利用できません。

`file_cache_query_limit_bytes` は、単一の SELECT クエリについて、リモートスキャンがキャッシュミスした際の読み取りでファイルキャッシュへの書き込みを許可する累計バイト数を、**BE ごとに**制限します。コンピュート・ストレージ分離モードで、BE に `enable_file_cache=true` が設定されている場合に限り有効です。`enable_file_cache_query_limit` や `file_cache_query_limit_max_percent` には依存しません。

同じクエリを並列処理するスキャナーは、同じ BE 上で一つのしきい値を共有します。このしきい値は、クエリ全体やクラスター全体の合計には適用されません。たとえば、しきい値を 1 GiB に設定したクエリを 10 台の BE で実行すると、各 BE が個別に約 1 GiB の書き込みを許可できます。すべての BE を合わせた上限が 1 GiB になるわけではありません。

**パラメーター**

| パラメーター | 設定箇所 | 型 | デフォルト値 | 必須 | 説明 |
|---|---|---|---|---|---|
| `file_cache_query_limit_bytes` | セッション変数 | BigInt | `-1` | はい | リモートスキャンによるキャッシュ補充のしきい値です。単一のクエリについて、BE ごとにバイト単位で指定します。`0` 未満の値を指定すると、この制御が無効になります。`0` を指定すると、クエリの開始時からキャッシュを補充しません。正の値を指定すると、書き込みを許可したバイト数をキャッシュブロック単位で積算します |
| `enable_file_cache_query_limit_segment_meta` | BE 設定 | Boolean | `false` | いいえ | Segment のフッターとメタデータのキャッシュ書き込みを、同じバイト数のしきい値の集計対象に含めるかどうかを指定します。このパラメーターは動的に変更できます。この制御が有効な間、データページと転置インデックスの書き込みには常にバイト数のしきい値が適用されます |

`file_cache_query_limit_bytes` の値に応じた動作は以下のとおりです。

| 値 | 動作 |
|---|---|
| `< 0` | この制御を無効にし、キャッシュミス時は従来どおりに補充します |
| `= 0` | クエリは開始時から、すべての BE で remote-only-on-miss モードになります。要求範囲の全体がローカルキャッシュにあれば、引き続きローカルから読み取れます。全体が揃っていない範囲は、リモートストレージから直接読み取り、キャッシュを補充しません |
| `> 0` | 書き込みを許可した累計バイト数がしきい値を超えない範囲で、キャッシュブロックの書き込みを許可します。次のブロックを追加するとしきい値を超える場合、そのブロックは書き込みを拒否され、以降その BE 上で同じクエリがキャッシュミスしても補充しません |

書き込みの可否はキャッシュブロック単位で判定するため、実際の書き込み量がしきい値と一致するとは限りません。残りの枠が次のキャッシュブロックよりも小さい場合は、ブロック全体をスキップします。残りの枠を後続の小さなブロックに使うこともありません。クエリがある BE で remote-only-on-miss モードに移行した後は、その BE でキャッシュ補充を再開しません。

**リモートスキャンによるキャッシュ補充を制限する**

以下の例では、`large_table` がコンピュート・ストレージ分離構成のクラスターにあり、すべての BE でファイルキャッシュが有効であることを前提とします。各 BE で、リモートスキャンによるキャッシュブロックの書き込みを最大 1 GiB まで許可します。

```sql
SET enable_profile = true;
SET profile_level = 2;
SET file_cache_query_limit_bytes = 1073741824;

SELECT COUNT(*) FROM large_table;
```

この設定はクエリ結果に影響しません。ある BE で次のキャッシュブロックを追加すると書き込み許可済みの累計が 1 GiB を超える場合、以降その BE 上で同じクエリがキャッシュミスすると、リモートからデータを読み取り、ローカルキャッシュへの追加書き込みは行いません。

一度限りのスキャンでファイルキャッシュを開始時から補充しないようにするには、しきい値を `0` に設定し、クエリの実行後にデフォルト値へ戻します。

```sql
SET file_cache_query_limit_bytes = 0;
SELECT COUNT(*) FROM large_table;

SET file_cache_query_limit_bytes = -1;
```

**Segment メタデータを集計対象に含めるかどうか**

デフォルトでは、データページと転置インデックスのキャッシュ書き込みがしきい値の集計対象です。Segment のフッターとメタデータの書き込みは集計対象外です。そのため、クエリが remote-only-on-miss モードに移行した後も Segment のフッターとメタデータが書き込まれる場合があり、プロファイルに表示される総書き込み量が `file_cache_query_limit_bytes` を超えることがあります。

Segment のフッターとメタデータの補充も停止するには、同じコンピュートグループ内のすべての BE に以下を設定します。

```properties
enable_file_cache_query_limit_segment_meta=true
```

このパラメーターは BE の動的設定 API で即時に変更できます。再起動後も設定を保持するには、`be.conf` に追加するか、動的設定の永続化を利用してください。詳細は [BE の設定](../../admin-manual/config/be-config.md)を参照してください。

**クエリプロファイルで確認する**

クエリプロファイルを有効にした後、Scanner 配下にある `FileCache` メトリクスグループを確認します。

| メトリクス | 説明 |
|---|---|
| `RemoteOnlyOnMissTriggered` | 値が `1` の場合、クエリが remote-only-on-miss モードに移行したことを Scanner が検知したことを示します |
| `RemoteOnlyOnMissThresholdBytes` | クエリに設定されたバイト数のしきい値 |
| `BytesWriteIntoCache` | ファイルキャッシュに実際に書き込まれた総バイト数 |
| `InvertedIndexBytesWriteIntoCache` | ファイルキャッシュに実際に書き込まれた転置インデックスのバイト数 |
| `SegmentFooterIndexBytesWriteIntoCache` | ファイルキャッシュに実際に書き込まれた Segment のフッターとメタデータのバイト数 |
| `NumSkipCacheIOTotal` | キャッシュをスキップした I/O 操作の回数。他のキャッシュポリシーによってスキップされた I/O も含まれる場合があるため、`RemoteOnlyOnMissTriggered` と併せて評価してください |

書き込み許可済みのバイト数がしきい値と一致し、その値を超えるキャッシュブロックの書き込みが試行されないままクエリが終了した場合、`RemoteOnlyOnMissTriggered` は `0` のままになることがあります。状態が変わるのは、後続のブロックを追加するとしきい値を超える場合だけです。

**推奨事項と注意点**

- 一度限りのフルスキャン、データの再利用頻度が低い ETL、アドホッククエリでは、小さな正のしきい値で補充を抑えるか、`0` に設定して開始時から補充を無効にし、ホットデータがコールドデータに置き換わるのを防ぎます。
- このパラメーターは、クエリの読み取りでキャッシュミスした後のファイルキャッシュ補充を制限します。リモートストレージからの読み取りバイト数は制限せず、クエリも終了させません。データ取り込み、Compaction、Schema Change、明示的なキャッシュのウォームアップによるキャッシュ書き込みにも影響しません。
- remote-only-on-miss モードでも、要求範囲の全体がローカルキャッシュにあれば、引き続きローカルから読み取れます。全体が揃っていない範囲はリモートストレージに直接アクセスするため、オブジェクトストレージの I/O とクエリのレイテンシが増えることがあります。
- 以降のキャッシュミス時にも補充を許可しながら、クエリが占有するキャッシュ領域を制限するには、`file_cache_query_limit_percent` を使用します。所定の書き込み量を許可した後で補充を停止するには、`file_cache_query_limit_bytes` を使用します。
- 再利用頻度が高いメタデータを引き続きキャッシュの恩恵にあずからせるため、Segment のフッターとメタデータはデフォルトで集計対象外です。しきい値に達した際にこれらの書き込みも停止する必要がある場合に限り、`enable_file_cache_query_limit_segment_meta` を有効にし、クエリプロファイルで結果を確認してください。

### TopN の遅延マテリアライゼーションのフェーズ 2 でキャッシュ書き込みを停止する {#stop-cache-writes-in-topn-lazy-materialization-phase-2}

> この機能はバージョン 4.0.8 以降でサポートされます。

`ORDER BY ... LIMIT` を含むクエリは、TopN の遅延マテリアライゼーションを使用します。フェーズ 1 ではソート列だけを読み取って候補行を絞り込み、フェーズ 2 では行 ID を使って残りの列を読み取ります。フェーズ 2 ではデータをまばらに読み取り、そのデータが再利用されることはほとんどありません。このため、コンピュート・ストレージ分離モードでこうしたデータをファイルキャッシュに補充すると、ホットデータが追い出されやすくなります。

| 変数 | 型 | デフォルト値 | 説明 |
|---|---|---|---|
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | Boolean | `false` | 有効にすると、TopN の遅延マテリアライゼーションのフェーズ 2 でファイルキャッシュにミスした範囲はリモートストレージから直接読み取り、その範囲をファイルキャッシュに補充しません |

**使用例**

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

SELECT * FROM large_table ORDER BY create_time DESC LIMIT 100;
```

**注意点**

- この変数はコンピュート・ストレージ分離モードでのみ有効です。コンピュート・ストレージ統合モードで設定しても効果はありません。
- 影響するのは、TopN の遅延マテリアライゼーションのフェーズ 2 で行う行の参照だけです。フェーズ 1 でのソート列の読み取り、他のクエリによるキャッシュ補充、データ取り込み、Compaction、キャッシュのウォームアップによるキャッシュ書き込みには影響しません。
- フェーズ 2 でファイルキャッシュにヒットした範囲は、引き続きローカルから読み取ります。ミスした範囲はリモートストレージに直接アクセスするため、オブジェクトストレージの I/O が増えることがあります。
- TopN クエリが同じホットな行に繰り返しアクセスする場合は、キャッシュ補充を無効にすると、リモートからの読み取りが増えることがあります。実際のクエリパターンで評価してください。

## キャッシュのウォームアップ {#cache-warmup}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: New compute group going online / Fast loading of hot data -->

Doris のキャッシュのウォームアップ機能を使うと、リモートストレージのデータをあらかじめローカルキャッシュに取り込めます。以下の三つのウォームアップモードをサポートしています。

| モード | 説明 |
|---|---|
| コンピュートグループ間のウォームアップ | コンピュートグループ A で頻繁にアクセスされるデータを、コンピュートグループ B のキャッシュに取り込みます。Doris は、各コンピュートグループでアクセスが集中するテーブルやパーティションの情報を定期的に収集し、その情報に基づいてウォームアップの対象を選びます |
| テーブルデータのウォームアップ | 指定したテーブルの全データを対象のコンピュートグループに取り込みます |
| パーティションデータのウォームアップ | 指定したテーブルの特定のパーティションのデータを、対象のコンピュートグループに取り込みます |

詳しい使い方は、[WARM-UP SQL のドキュメント](../../sql-manual/sql-statements/cluster-management/storage-management/WARM-UP.md)を参照してください。

キャッシュのウォームアップは、リモートストレージから事前にデータを取得します。[ピアキャッシュからの読み取り](./file-cache-peer-read)は、ウォームアップの対象外だったコールドデータの読み取りをクエリ実行時に補います。ローカルキャッシュでミスした場合はまず別の BE からブロックを読み取り、どの BE にもそのブロックがない場合に限り、リモートストレージから読み取ります。

## キャッシュの消去 {#cache-clearing}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Insufficient cache space / Test environment reset / Troubleshooting -->

Doris では、同期方式と非同期方式の両方でキャッシュを消去できます。

| 方式 | コマンド | 説明 |
|---|---|---|
| 同期消去 | `curl 'http://BE_IP:WEB_PORT/api/file_cache?op=clear&sync=true'` | 消去が完了してからコマンドが戻ります。Doris は、ローカルファイルシステムのキャッシュファイルの削除と、メモリ上のメタデータの消去を同期的に行います。領域をすばやく解放できますが、実行中のクエリに影響する場合があります。通常は手早くテストするときに使います |
| 非同期消去 | `curl 'http://BE_IP:WEB_PORT/api/file_cache?op=clear&sync=false'` | コマンドは直ちに戻ります。消去処理は非同期で実行され、キャッシュの使用量が徐々に減ることを確認できます。Doris はメモリ上のメタデータを走査してキャッシュファイルを一つずつ削除し、使用中のファイルの削除は後回しにします。実行中のクエリへの影響は小さくなりますが、消去が完了するまでの時間は長くなります |

## キャッシュの監視 {#cache-monitoring}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Cache hit rate analysis / Troubleshooting / Performance tuning -->

### キャッシュブロックの詳細 {#cache-block-details}

Doris 4.1 以降では、[`information_schema.file_cache_info`](../../admin-manual/system-tables/information_schema/file_cache_info.md) をクエリして、ブロック単位のキャッシュエントリを確認し、タブレット、BE、キャッシュパス、キャッシュタイプごとにキャッシュ領域を集計できます。Doris 4.0.x では、このシステムテーブルはサポートされていません。

### ホットスポット情報 {#hotspot-information}

Doris はコンピュートグループごとのキャッシュのホットスポット情報を 10 分おきに収集し、内部システムテーブル `__internal_schema.cloud_cache_hotspot` に書き込みます。以下のクエリでホットデータを分析し、キャッシュの計画に役立てることができます。

:::info 注記
バージョン 3.0.4 より前は、`SHOW CACHE HOTSPOT` ステートメントでキャッシュのホットスポット情報を取得できました。バージョン 3.0.4 以降ではこのステートメントはサポートされていません。システムテーブル `__internal_schema.cloud_cache_hotspot` を直接クエリしてください。
:::

#### すべてのコンピュートグループでアクセス頻度が最も高いテーブルを確認する {#view-the-most-frequently-accessed-tables-across-all-compute-groups}

```sql
-- Equivalent to SHOW CACHE HOTSPOT "/" before version 3.0.4
WITH t1 AS (
    SELECT
        cluster_id,
        cluster_name,
        table_id,
        table_name,
        insert_day,
        SUM(query_per_day) AS query_per_day_total,
        SUM(query_per_week) AS query_per_week_total
    FROM __internal_schema.cloud_cache_hotspot
    GROUP BY cluster_id, cluster_name, table_id, table_name, insert_day
)
SELECT
    cluster_id AS ComputeGroupId,
    cluster_name AS ComputeGroupName,
    table_id AS TableId,
    table_name AS TableName
FROM (
    SELECT
        ROW_NUMBER() OVER (
            PARTITION BY cluster_id
            ORDER BY insert_day DESC, query_per_day_total DESC, query_per_week_total DESC
        ) AS dr2,
        *
    FROM t1
) t2
WHERE dr2 = 1;
```

#### 特定のコンピュートグループでアクセス頻度が最も高いテーブルを確認する {#view-the-most-frequently-accessed-tables-in-a-specific-compute-group}

`cluster_name = "compute_group_name0"` のグループ名を、実際のコンピュートグループ名に置き換えてください。

```sql
-- Equivalent to SHOW CACHE HOTSPOT '/compute_group_name0' before version 3.0.4
WITH t1 AS (
    SELECT
        cluster_id,
        cluster_name,
        table_id,
        table_name,
        insert_day,
        SUM(query_per_day) AS query_per_day_total,
        SUM(query_per_week) AS query_per_week_total
    FROM __internal_schema.cloud_cache_hotspot
    WHERE cluster_name = "compute_group_name0" -- Replace with the actual compute group name, e.g. "default_compute_group"
    GROUP BY cluster_id, cluster_name, table_id, table_name, insert_day
)
SELECT
    cluster_id AS ComputeGroupId,
    cluster_name AS ComputeGroupName,
    table_id AS TableId,
    table_name AS TableName
FROM (
    SELECT
        ROW_NUMBER() OVER (
            PARTITION BY cluster_id
            ORDER BY insert_day DESC, query_per_day_total DESC, query_per_week_total DESC
        ) AS dr2,
        *
    FROM t1
) t2
WHERE dr2 = 1;
```

### キャッシュ領域とヒット率のメトリクス {#cache-space-and-hit-rate-metrics}

<!-- Knowledge type: Configuration parameters -->

BE ノードのキャッシュ統計を取得するには、以下のエンドポイントを使用します（`brpc_port` のデフォルトは 8060）。

```bash
curl {be_ip}:{brpc_port}/vars
```

返されるメトリクス名には、ディスクパスに対応する接頭辞が付きます。たとえば、接頭辞 `_mnt_disk1_gavinchou_debug_doris_cloud_be0_storage_file_cache_` は、パス `/mnt/disk1/gavinchou/debug/doris-cloud/be0_storage_file_cache/` に対応します。パスの接頭辞を除いたメトリクス名とその意味は以下のとおりです。サイズはすべてバイト単位です。

| メトリクス名（パスの接頭辞を除く） | 説明 |
|---|---|
| `file_cache_cache_size` | ファイルキャッシュの現在の総サイズ |
| `file_cache_disposable_queue_cache_size` | Disposable キューの現在のサイズ |
| `file_cache_disposable_queue_element_count` | Disposable キューの現在の要素数 |
| `file_cache_disposable_queue_evict_size` | 起動後に Disposable キューから追い出された累計データ量 |
| `file_cache_index_queue_cache_size` | Index キューの現在のサイズ |
| `file_cache_index_queue_element_count` | Index キューの現在の要素数 |
| `file_cache_index_queue_evict_size` | 起動後に Index キューから追い出された累計データ量 |
| `file_cache_normal_queue_cache_size` | Normal キューの現在のサイズ |
| `file_cache_normal_queue_element_count` | Normal キューの現在の要素数 |
| `file_cache_normal_queue_evict_size` | 起動後に Normal キューから追い出された累計データ量 |
| `file_cache_total_evict_size` | 起動後にファイルキャッシュ全体から追い出された累計データ量 |
| `file_cache_ttl_cache_evict_size` | 起動後に TTL キューから追い出された累計データ量 |
| `file_cache_ttl_cache_lru_queue_element_count` | TTL キューの現在の要素数 |
| `file_cache_ttl_cache_size` | TTL キューの現在のサイズ |
| `file_cache_evict_by_heat_[A]_to_[B]` | タイプ B のデータをキャッシュする領域を確保するために追い出された、タイプ A のキャッシュデータ量（有効期限に基づく追い出し） |
| `file_cache_evict_by_size_[A]_to_[B]` | タイプ B のデータをキャッシュする領域を確保するために追い出された、タイプ A のキャッシュデータ量（空き領域に基づく追い出し） |
| `file_cache_evict_by_self_lru_[A]` | 新しいデータを書き込むために、タイプ A のキューが自身のキューから追い出したタイプ A のキャッシュデータ量（LRU に基づく追い出し） |
| `file_cache_evict_not_downloaded_size` | 4.1.5 で追加。ダウンロード完了前に削除されたブロックの論理範囲の累計サイズ（バイト単位）。ダウンロード中のブロックは集計対象外です。ダウンロード済みデータを物理的に追い出した量はこの値に含まれません |
| `file_cache_evict_not_downloaded_num` | 4.1.5 で追加。上記の削除対象となったブロックの累計数 |
| `file_cache_ttl_mgr_ttl_info_map_size` | 4.1.5 で追加。現在追跡しているタブレットの TTL 情報エントリ数。集計単位は TTL 情報エントリです |

バージョン 4.1.5 以降、キャッシュ全体およびキューごとの追い出しバイト数のカウンターは、ダウンロードが完了したブロックのみを集計します。ダウンロード完了前に削除されたブロックは、新しいカウンターで別に集計します。ダウンロード中に削除対象としてマークされたブロックは、これらの削除カウンターに加算されません。対応する SQL システムテーブルのメトリクス名は `evict_not_downloaded_size` と `evict_not_downloaded_num` です。[file_cache_statistics](../../admin-manual/system-tables/information_schema/file_cache_statistics.md) を参照してください。

### SQL プロファイルのキャッシュメトリクス {#sql-profile-cache-metrics}

4.1.6 および 4.2.0 以降、Doris の内部テーブルのスキャンでは、スキャン中に `BytesScannedFromCache`、`BytesScannedFromRemote`、`BytesWriteIntoCache` が逐次更新されます。各スキャナーは、処理の完了時に残りのキャッシュ情報を報告します。キャッシュヒット率と I/O 回数の分析には、クエリ完了後のプロファイルを使用してください。

SQL プロファイルのキャッシュ関連メトリクスは、`SegmentIterator` ノードの配下にあります。

| メトリクス名 | 説明 |
|---|---|
| `BytesScannedFromCache` | ファイルキャッシュから読み取ったデータ量 |
| `BytesScannedFromRemote` | リモートストレージから読み取ったデータ量 |
| `BytesWriteIntoCache` | ファイルキャッシュに書き込んだデータ量 |
| `LocalIOUseTimer` | ファイルキャッシュからの読み取りにかかった時間 |
| `NumLocalIOTotal` | ファイルキャッシュからの読み取り回数 |
| `NumRemoteIOTotal` | リモートストレージからの読み取り回数 |
| `NumSkipCacheIOTotal` | リモートストレージから読み取り、ファイルキャッシュに書き込まなかった回数 |
| `RemoteIOUseTimer` | リモートストレージからの読み取りにかかった時間 |
| `WriteCacheIOUseTimer` | ファイルキャッシュへの書き込みにかかった時間 |

インデックスのみをキャッシュに書き込む設定を有効にした後は、以下のメトリクスを監視し、独立した転置インデックスと Segment のフッターや内部インデックスがキャッシュにヒットしているかを確認します。

| メトリクス | 説明 |
|---|---|
| `InvertedIndexBytesScannedFromCache` / `InvertedIndexBytesScannedFromRemote` | ファイルキャッシュ / リモートストレージから読み取った独立した転置インデックスのデータ量 |
| `InvertedIndexNumLocalIOTotal` / `InvertedIndexNumRemoteIOTotal` | 独立した転置インデックスのローカル / リモート読み取り回数 |
| `InvertedIndexLocalIOUseTimer` / `InvertedIndexRemoteIOUseTimer` | 独立した転置インデックスのローカル / リモート読み取りにかかった時間 |
| `SegmentFooterIndexBytesScannedFromCache` / `SegmentFooterIndexBytesScannedFromRemote` | ファイルキャッシュ / リモートストレージから読み取った Segment のフッターと内部インデックスのデータ量 |
| `SegmentFooterIndexNumLocalIOTotal` / `SegmentFooterIndexNumRemoteIOTotal` | Segment のフッターと内部インデックスのローカル / リモート読み取り回数 |
| `SegmentFooterIndexLocalIOUseTimer` / `SegmentFooterIndexRemoteIOUseTimer` | Segment のフッターと内部インデックスのローカル / リモート読み取りにかかった時間 |

クエリ性能レポート全体を確認する方法は、[クエリ性能の分析](../../query-acceleration/performance-tuning-overview/analysis-tools.md#doris-profile-analyzing-execution-layer-bottlenecks)を参照してください。

`NumPeerIOTotal`、`PeerIOUseTimer`、`SameCGPeerIOTotal`、`CrossCGPeerIOTotal` などのカウンターを使うと、データが別の BE のキャッシュから取得されたかどうかを確認できます。[ピアキャッシュからの読み取りのクエリプロファイルカウンター](./file-cache-peer-read#query-profile-counters)を参照してください。

## TTL キャッシュポリシー {#ttl-cache-policy}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Keeping hot tables resident in cache / Preventing large queries from evicting hot data -->

TTL（Time-To-Live）キャッシュポリシーを使うと、特定のテーブルのデータをキャッシュに保持する期間を設定できます。これにより、小規模でアクセス頻度の高いテーブルや、取り込み直後のデータを十分な期間キャッシュに保持し、大規模クエリに伴う LRU の追い出しで置き換えられるのを防ぎます。

### テーブル作成時に TTL を設定する {#setting-ttl-at-table-creation}

`file_cache_ttl_seconds` を秒単位で指定します。設定箇所は `PROPERTIES` 句で、テーブルの作成には `CREATE TABLE` を使います。

```sql
CREATE TABLE IF NOT EXISTS customer (
    C_CUSTKEY     INTEGER NOT NULL,
    C_NAME        VARCHAR(25) NOT NULL,
    C_ADDRESS     VARCHAR(40) NOT NULL,
    C_NATIONKEY   INTEGER NOT NULL,
    C_PHONE       CHAR(15) NOT NULL,
    C_ACCTBAL     DECIMAL(15,2) NOT NULL,
    C_MKTSEGMENT  CHAR(10) NOT NULL,
    C_COMMENT     VARCHAR(117) NOT NULL
)
DUPLICATE KEY(C_CUSTKEY, C_NAME)
DISTRIBUTED BY HASH(C_CUSTKEY) BUCKETS 32
PROPERTIES (
    "file_cache_ttl_seconds" = "300"
);
```

バージョン 4.1.5 以降、すべての書き込み経路と読み取り経路で、保護が終了する時刻を `tablet creation time + file_cache_ttl_seconds` として計算します。上の例では、各タブレットは作成から 300 秒後まで保護されます。その後にデータ取り込み、読み取り、Compaction、Schema Change、ウォームアップが行われても、タイマーはリセットされません。期限を過ぎたデータは通常のキャッシュとして扱われ、新たに取り込まれたデータがそのたびにさらに 300 秒間保護される保証はありません。

`file_cache_ttl_seconds` の有効範囲は `0 <= value <= 4611686018427387903`（つまり `Long.MAX_VALUE / 2`）です。バージョン 4.1.4 以降では、`CREATE TABLE` と `ALTER TABLE ... SET` の両方がこの値を検証し、範囲外の値や形式が不正な値は以下のエラーで拒否されます。

```text
The value <v> formats error or is out of range (0 <= integer <= 4611686018427387903). Larger values may overflow in BE and change TTL cache to normal cache; please use 4611686018427387903 or a smaller value.
```

4.1.4 より前は上限が検証されず、値が大きすぎると BE 側でオーバーフローが発生し、TTL キャッシュが通常のキャッシュに切り替わっていました。

### テーブルの TTL 設定を変更する {#modifying-the-ttl-setting-for-a-table}

```sql
ALTER TABLE customer SET ("file_cache_ttl_seconds" = "3000");
```

:::info 注記
TTL の変更は、メタデータの同期に必要な時間が経過してから反映されます。テーブルの作成時に TTL を指定しなかった場合は、`ALTER TABLE` で追加できます。新しい期限もタブレットの作成時刻を基準に計算されます。バージョン 4.1.5 以降では、期限切れの TTL を将来の時刻まで延長すると、通常のキャッシュに残っているブロックも TTL キューに戻ります。TTL を `0` に設定すると、それらのブロックは通常のキャッシュとして扱われます。
:::

## 活用例 {#practical-example}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Mixed large-and-small table scenarios / TTL policy tuning -->

**シナリオ**

あるユーザーが持つテーブルの総データ量は 3 TB を超えていますが、使用できるキャッシュ容量は 1.2 TB です。このうち、アクセス頻度が高いテーブルは二つあります。

| テーブル | サイズ | アクセスパターン |
|---|---|---|
| `dimension_table` | 200 MB | アクセス頻度は高く、データの変更頻度は低い |
| `fact_table` | 100 GB | 毎日新しいデータを取り込み、T+1 でクエリできる必要がある |

その他の大規模テーブルへのアクセス頻度は低い状態です。

**問題**。デフォルトの LRU ポリシーでは、大規模テーブルに対するクエリによって `dimension_table` のデータがキャッシュから追い出され、ディメンションテーブルのクエリ性能が変動することがあります。

**解決策**。アクセス頻度が高い両方のテーブルに TTL を設定し、データを十分な期間キャッシュに保持できるようにします。

```sql
-- Dimension table: protect each tablet until 1 year after creation; use a longer TTL if it is already older than 1 year
ALTER TABLE dimension_table SET ("file_cache_ttl_seconds" = "31536000");

-- Fact table with new daily partitions: protect each new partition's tablets until 1 day after creation
ALTER TABLE fact_table SET ("file_cache_ttl_seconds" = "86400");
```

## よくある質問 {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Low cache hit rate / Cache configuration troubleshooting -->

**Q. キャッシュヒット率が低く、クエリが依然として遅い場合は、何を確認すればよいですか？**

1. `curl {be_ip}:{brpc_port}/vars` を使って各キューの `evict_size` メトリクスを確認し、追い出しが頻発しているかを調べます。
2. SQL プロファイルで `BytesScannedFromRemote` の `BytesScannedFromCache` に対する比率を確認し、実際のヒット率を把握します。
3. 大規模クエリによってホットデータが頻繁に追い出されている場合は、**クエリ単位のキャッシュ使用量制限**（`enable_file_cache_query_limit`）を有効にするか、アクセス頻度の高いテーブルに**TTL ポリシー**を設定することを検討してください。

**Q. BE を再起動するとキャッシュデータが消えます。**

`clear_file_cache` が `true` に設定されていないか確認してください。再起動時にキャッシュを消去しないようにするには、`false`（デフォルト値）に設定します。

**Q. 新しいコンピュートグループがオンラインになった後、初回クエリが非常に遅いのはどうすれば改善できますか？**

**キャッシュのウォームアップ**機能を使って、クエリが到着する前に、アクセス頻度の高いテーブルやパーティションのデータをリモートストレージから新しいコンピュートグループのローカルキャッシュに取り込んでください。詳しい使い方は、[WARM-UP SQL のドキュメント](../../sql-manual/sql-statements/cluster-management/storage-management/WARM-UP.md)を参照してください。別のコンピュートグループがすでにデータをキャッシュしている場合、[ピアキャッシュからの読み取り](./file-cache-peer-read)を有効にすると、新しいコンピュートグループでキャッシュミスした際に、そのグループの BE からデータを読み取れます。

**Q. キャッシュ領域に空きがあるかどうかは、どう確認すればよいですか？**

`file_cache_cache_size` メトリクスの値を、上限値の `total_size` と比較します。この上限値は `file_cache_path` で設定します。現在の使用量が上限に近づいている場合は、キャッシュ容量を増やす必要があるか、各キューへの割り当て割合を調整する必要があるかを確認してください。
