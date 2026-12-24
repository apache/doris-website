---
{
    "title": "外部メタデータキャッシュのメモリ管理",
    "language": "ja",
    "description": "FE、Catalog、エントリの各メモリクォータを使って、Hive、Iceberg、Paimon の外部メタデータキャッシュが使用する FE ヒープを制限します。",
    "keywords": ["外部メタデータキャッシュ", "meta.cache.max-weight", "external_meta_cache_max_weight", "FE メモリ", "catalog_meta_cache_statistics", "Hive Iceberg Paimon メタデータキャッシュ"]
}
---

Doris 4.1.4 以降では、管理対象の外部メタデータキャッシュに、保持されるメモリ量の見積もりに基づいて上限を設定できます。これにより、大規模なテーブル、単一の Catalog、または複数の Catalog のメタデータが FE ヒープを消費し続けるのを防げます。

この機能は、次のような場合に使用します。

- Hive テーブルのパーティションやファイルが多く、パーティションやファイル一覧のデータ構造が大きい場合。
- Iceberg テーブルのメタデータ、パーティション投影、またはマニフェストが大きい場合。
- Paimon のパーティション投影が大きい場合。
- FE が複数の Catalog を扱っており、一つの Catalog がメタデータキャッシュ用のメモリを占有するのを防ぐ必要がある場合。

:::tip
管理対象のキャッシュエントリとその名前は、Doris 4.1.x/4.2.x と現行バージョンで異なります。4.1.x または 4.2.x のクラスターを使用している場合は、このページを 4.x 版に切り替えてください。
:::

:::caution
これらの上限は、このドキュメントに記載されている管理対象のメタデータキャッシュにのみ適用されます。FE ヒープ全体に対する厳密な上限ではありません。読み込み時の一時メモリ、実行中のクエリが引き続き参照するメタデータオブジェクト、コネクタ SDK のキャッシュ、Catalog クライアントやスレッドプールなどの共有ランタイム基盤はクォータの対象外です。
:::

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Configuring FE, Catalog, and entry memory limits -->
## クイックスタート {#quick-start}

前提条件

- Hive、Iceberg、Paimon などの外部 Catalog が作成済みであること。
- FE の設定と対象の Catalog を更新する権限があること。
- すべての FE で Doris 4.1.4 以降を使用していること。

### 1. FE 全体の上限を設定する {#1-configure-the-fe-wide-limit}

すべての FE の `fe.conf` に以下を設定します。

```properties
external_meta_cache_max_weight = 10%
```

この設定により、その FE 上の管理対象の外部メタデータキャッシュが使用できるメモリの合計は、JVM の最大ヒープサイズの 10% までになります。この設定を変更した後は、FE を再起動してください。

固定サイズでも指定できます。

```properties
external_meta_cache_max_weight = 8GB
```

### 2. 一つの Catalog に上限を設定する {#2-limit-one-catalog}

次の例では、`hive_ctl` の管理対象メタデータキャッシュに合計 4 GB の上限を設定します。

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB"
);
```

設定を変更すると、Doris はこの Catalog で初期化済みのキャッシュをクリアし、次回アクセス時に新しい設定で作り直します。

:::tip
`meta.cache.max-weight` は、FE 全体の上限が設定されていない場合でも有効です。その場合、上限はこの Catalog にのみ適用され、FE 上の全 Catalog の使用量の合計には適用されません。
:::

### 3. 個々のキャッシュエントリに上限を設定する {#3-limit-individual-cache-entries}

次の例では、Catalog 全体の上限と、個々の Hive エントリの上限を設定します。

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB",
    "meta.cache.hive.file.max-weight" = "2GB",
    "meta.cache.hive.partition_view.max-weight" = "1GB"
);
```

`file` と `partition_view` の上限は、それぞれ 2 GB と 1 GB です。両エントリの使用量の合計は Catalog の上限である 4 GB を超えることができず、Catalog には引き続き FE 全体の上限も適用されます。

<!-- Knowledge Type: Configuration Parameters -->
<!-- Applicable Scenarios: Understanding how FE, Catalog, and entry limits combine -->
## クォータの階層 {#quota-hierarchy}

メモリ上限は三つの階層で設定できます。

| 階層 | 設定場所 | 設定項目 | 形式 | デフォルト | 適用範囲 |
|---|---|---|---|---|---|
| FE | `fe.conf` | `external_meta_cache_max_weight` | 固定サイズ、または JVM の最大ヒープサイズに対する割合 | `0`（FE 全体のクォータなし） | 対象の FE 上にある管理対象の外部メタデータキャッシュすべて |
| Catalog | Catalog プロパティ | `meta.cache.max-weight` | 固定サイズ。正の値を指定 | 未設定（Catalog のクォータなし） | 対象の Catalog にある管理対象エントリすべて |
| キャッシュエントリ | Catalog プロパティ | `meta.cache.<engine>.<entry>.max-weight` | 固定サイズ。正の値を指定 | 未設定（上位の上限のみが適用される） | 一つのキャッシュエントリ、または同じエントリを共有するキャッシュ群 |

エントリの実効上限は、上記の階層で設定されている上限のうち、そのエントリに適用される最小の値です。

| FE の上限 | Catalog の上限 | エントリの上限 | 動作 |
|---|---|---|---|
| 未設定 | 未設定 | 未設定 | メモリ使用量の計上は無効。件数と TTL のポリシーのみが適用される |
| 設定済み | 未設定 | 未設定 | FE 上の管理対象エントリすべてが FE のクォータを共有する |
| 未設定 | 設定済み | 未設定 | Catalog 内の管理対象エントリすべてが Catalog のクォータを共有する |
| 未設定 | 未設定 | 設定済み | 対象のエントリだけに上限が適用される。FE や Catalog 全体の上限はない |
| 設定済み | 設定済み | 設定済み | 三つの階層すべての上限が適用され、最も厳しい上限が優先される |

検証ルール

- エントリの上限は、そのエントリが属する Catalog の上限を超えることはできません。超えた場合、`CREATE CATALOG` または `ALTER CATALOG` は `meta.cache.<engine>.<entry>.max-weight can not exceed meta.cache.max-weight` エラーで失敗します。
- 各 FE は、自身の JVM ヒープを基準に `external_meta_cache_max_weight` の上限を計算します。ヒープサイズの異なる FE 間では、同じ割合を指定してもバイト単位の上限は異なります。

<!-- Knowledge Type: Configuration Parameters -->
<!-- Applicable Scenarios: Writing size and percentage values -->
## 値の形式 {#value-format}

固定サイズでは、以下のバイナリ単位を使用できます。大文字と小文字は区別されません。

```text
B, KB, MB, GB, TB, PB
```

指定例は `512MB` や `4GB` です。固定サイズには非負の整数を指定してください。

割合を指定できるのは `external_meta_cache_max_weight` のみです。たとえば `10%` や `12.5%` を指定できます。各 FE の JVM の最大ヒープサイズを基準に上限が計算されます。

ゼロの意味は階層によって異なります。

| 設定項目 | `0` の意味 |
|---|---|
| `external_meta_cache_max_weight` | キャッシュを有効にしたまま、FE 全体のクォータを無効にする |
| `meta.cache.max-weight` | 無効な値。Catalog の上限には正の値が必要 |
| `meta.cache.<engine>.<entry>.max-weight` | 無効な値。エントリの上限には正の値が必要 |

`0%` は無効な値です。FE 全体のクォータを無効にするには、単位を付けずに `0` を指定します。キャッシュエントリを無効にするには、そのエントリの `enable` を `false` に設定するか、`ttl-second` を `0` に設定します。`max-weight` でエントリを無効にすることはできません。

<!-- Knowledge Type: Capability Matrix -->
<!-- Applicable Scenarios: Choosing which cache entries to limit -->
## 管理対象のキャッシュエントリ {#managed-cache-entries}

管理対象のすべてのメタデータキャッシュには、メモリ使用量の見積もり機能があります。FE 全体、Catalog、またはエントリのいずれかの上限がエントリに適用されると、そのエントリはメモリ使用量に基づく制限の対象になります。件数だけで管理するエントリが別に存在するわけではありません。適用される上限がない場合、各エントリには `enable`、`ttl-second`、`capacity` の設定だけが適用されます。

キャッシュエントリは `meta.cache.<engine>.<entry>.{enable,ttl-second,capacity,max-weight}` で設定します。以下の表には、`<engine>` と `<entry>` のトークン、`ENTRY_NAME` に表示される名前（`information_schema.catalog_meta_cache_statistics`）、およびデフォルト値を示します。`<entry>` のうち、`max-weight` を指定できるのは表に記載されているものだけです。既知のエンジンに対してそれ以外の `max-weight` キーを指定すると、`CREATE CATALOG` または `ALTER CATALOG` は `Unknown metadata cache weight property` エラーで失敗します。

### すべての外部 Catalog のテーブルスキーマ {#table-schema-of-every-external-catalog}

| `<engine>` | `<entry>` | `ENTRY_NAME` | キャッシュされるデータ | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|---|
| `default` | `schema` | `schema` | すべての種類の Catalog における外部テーブルのカラムスキーマ | `true` / `external_cache_expire_time_seconds_after_access` (86400 s) / `max_external_schema_cache_num` (10000) |

従来の Catalog プロパティ `schema.cache.ttl-second` は、`meta.cache.default.schema.ttl-second` に対応します。

### Hive {#hive}

`hive` エンジンは、Hive Catalog と、Hudi Catalog の Hive Metastore キャッシュで使用されます。

| `<entry>` | `ENTRY_NAME` | キャッシュされるデータ | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|
| `table` | `hive-table` | Hive Metastore のテーブルオブジェクト | `true` / 86400 s / 10000 |
| `partition_names` | `hive-partition-names` | テーブルのパーティション名一覧 | `true` / 86400 s / 10000 |
| `partition` | `hive-partition` | ロケーションと入力形式を含むパーティションオブジェクト | `true` / 86400 s / 100000 |
| `column_stats` | `hive-column-stats` | Hive Metastore のカラム統計情報 | `true` / 86400 s / 10000 |
| `file` | `hive-file` | テーブルまたはパーティションのファイル一覧 | `true` / 86400 s / 10000 |
| `partition_view` | `hive-partition-view` | パーティション名から生成されるパーティションプルーニング用のデータ構造 | `true` / 86400 s / 1000 |

従来のプロパティと統一キーの対応は次のとおりです。`schema.cache.ttl-second` は `meta.cache.hive.table.ttl-second` に、`partition.cache.ttl-second` は `meta.cache.hive.partition_names.ttl-second` に、`file.meta.cache.ttl-second` は `meta.cache.hive.file.ttl-second` に対応します。

Iceberg テーブルを含む Hive Metastore Catalog は、後述の `iceberg` エントリも使用します。5.0.0 以降では、Paimon テーブルを含む Hive Metastore Catalog は後述の `paimon` エントリも使用します。

### Iceberg {#iceberg}

| `<entry>` | `ENTRY_NAME` | キャッシュされるデータ | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|
| `table` | `iceberg-table` | 読み込まれた Iceberg テーブルのメタデータ | `true` / `meta.cache.iceberg.table.ttl-second` (86400 s) / 1000 |
| `partition` | `iceberg-partition` | テーブルのスナップショットに含まれる未加工のパーティションデータ | `true` / `table` と同じ / 1000 |
| `manifest` | `iceberg-manifest` | 解析済みのマニフェストの内容。`meta.cache.iceberg.manifest.enable` が `true`（デフォルトは `false`）の場合にのみ、スキャン計画の作成に使用される | `true` / 有効期限なし / 100000 |
| `partition_view` | `iceberg.mvcc-partition-view`, `iceberg.list-partitions-view` | 派生した二つのパーティション投影。一つのメモリ枠を共有する | `true` / 86400 s / 1000 |

以下の Iceberg キャッシュには `<entry>` トークンがありません。Catalog と FE 全体の上限が適用され、TTL には `meta.cache.iceberg.table.ttl-second` の値が使われます。

| `ENTRY_NAME` | キャッシュされるデータ |
|---|---|
| `iceberg-latest-snapshot` | テーブルの最新スナップショットの ID |
| `iceberg-format` | テーブルの推定ファイル形式 |
| `iceberg-comment` | テーブルのコメント。認証情報の払い出しを利用する REST Catalog でのみ作成される |
| `iceberg-equality-delete-field-ids` | スナップショットの Equality Delete フィールド ID |

:::note
`iceberg.rest.session` が `user` の場合、`table`、`partition`、`partition_view`、latest-snapshot、format の各キャッシュは作成されません。キャッシュを共有すると、ユーザーごとの認可がバイパスされるためです。認証情報の払い出しを利用する REST Catalog でも、`table` キャッシュは作成されません。
:::

### Paimon {#paimon}

| `<entry>` | `ENTRY_NAME` | キャッシュされるデータ | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|
| `partition_view` | `paimon.partition-view` | テーブルのスナップショットから派生したパーティション投影 | `true` / 86400 s / 1000 |

以下の Paimon キャッシュには `<entry>` トークンがなく、Catalog と FE 全体の上限のみが適用されます。

| `ENTRY_NAME` | キャッシュされるデータ | TTL |
|---|---|---|
| `paimon-schema-at` | 特定のスナップショット時点のテーブルスキーマ | 有効期限なし、容量 10000 |
| `paimon-latest-snapshot` | テーブルの最新スナップショットの ID | `meta.cache.paimon.table.ttl-second` (86400 s)、容量 1000 |

`meta.cache.paimon.table.ttl-second` は、Paimon テーブルのスキーマキャッシュの TTL にも適用されます。

### Hudi {#hudi}

Hudi Catalog のキャッシュは `hudi` エンジンの下に表示されます。実体は Hive Metastore のキャッシュであり、設定には `meta.cache.hive.<entry>.*` キーを使用します。対象エントリは `table`、`partition_names`、`partition`、`column_stats` です。

### MaxCompute {#maxcompute}

| `<engine>` | `<entry>` | `ENTRY_NAME` | キャッシュされるデータ | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|---|
| `max_compute` | `partition` | `max-compute-partition` | テーブルのパーティション一覧 | `true` / 600 s / 10000 |

### ADBC {#adbc}

| `<engine>` | `<entry>` | `ENTRY_NAME` | キャッシュされるデータ | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|---|
| `adbc` | `metadata` | `adbc-namespaces`, `adbc-table-names`, `adbc-table-schema` | 名前空間、テーブル名、テーブルスキーマ。三つのキャッシュで一つのメモリ枠を共有する | `true` / 600 s / 1000 |

### Doris {#doris}

Doris Catalog は、`schema` と `backends` のエントリを `doris` エンジンの下に表示します。設定には `meta.cache.doris.<entry>.*` キーを使用します。

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Typical Hive, Iceberg, and Paimon limit configurations -->
## 設定例 {#examples}

### Catalog の上限だけを使用する {#use-only-catalog-limits}

FE 全体の上限がない場合は、Catalog ごとに独立した上限を設定できます。

```sql
ALTER CATALOG hive_prod SET PROPERTIES (
    "meta.cache.max-weight" = "6GB"
);

ALTER CATALOG iceberg_ad_hoc SET PROPERTIES (
    "meta.cache.max-weight" = "2GB"
);
```

各 Catalog の上限はそれぞれ 6 GB と 2 GB です。FE 上での使用量の合計には共通の上限がありません。

### Hive のファイル一覧とパーティション構造に上限を設定する {#limit-hive-file-listings-and-partition-structures}

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB",
    "meta.cache.hive.file.max-weight" = "2GB",
    "meta.cache.hive.partition_view.max-weight" = "1GB"
);
```

Hive のエントリの中では、一般に、ファイルが多いテーブルのファイル一覧や、パーティションが多いテーブルのパーティションプルーニング用データ構造が最も多くのメモリを使用します。

### Iceberg のメタデータに上限を設定し、マニフェストキャッシュを有効にする {#limit-iceberg-metadata-and-enable-the-manifest-cache}

```sql
ALTER CATALOG iceberg_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "4GB",
    "meta.cache.iceberg.table.max-weight" = "1GB",
    "meta.cache.iceberg.partition.max-weight" = "1GB",
    "meta.cache.iceberg.manifest.enable" = "true",
    "meta.cache.iceberg.manifest.max-weight" = "1GB"
);
```

### Paimon のパーティション投影に上限を設定する {#limit-paimon-partition-projections}

```sql
ALTER CATALOG paimon_ctl SET PROPERTIES (
    "meta.cache.max-weight" = "2GB",
    "meta.cache.paimon.partition_view.max-weight" = "1GB"
);
```

残りの Paimon キャッシュには、Catalog の上限である 2 GB が適用されます。

### メモリ上限と TTL ポリシーを併用する {#combine-memory-and-ttl-policies}

メモリ上限は `enable`、`ttl-second`、`capacity` と併用できます。

```sql
ALTER CATALOG hive_ctl SET PROPERTIES (
    "meta.cache.hive.file.enable" = "true",
    "meta.cache.hive.file.ttl-second" = "1800",
    "meta.cache.hive.file.capacity" = "20000",
    "meta.cache.hive.file.max-weight" = "2GB"
);
```

`capacity` は引き続き件数の上限として機能し、`max-weight` によってメモリの上限が追加されます。先に達した上限に従って、キャッシュからエントリが削除されます。`capacity=0` または `ttl-second=0` に設定すると、従来どおりエントリが無効になります。

<!-- Knowledge Type: Behavior Description -->
<!-- Applicable Scenarios: Understanding admission rejection and its effect on queries -->
## 上限に達した場合の動作 {#behavior-when-a-limit-is-reached}

キャッシュミスが発生すると、Doris は次の処理を行います。

1. 外部ソースからメタデータを読み込みます。
2. 読み込んだオブジェクトの保持に必要なメモリを見積もり、使用量の計上にかかる固定オーバーヘッドとして 512 バイトを加算します。
3. FE、Catalog、エントリの各クォータをアトミックに確認します。
4. キャッシュへの格納が拒否された場合は、読み込んだオブジェクトをキャッシュせずに現在のリクエストに返し、他のエントリに、アクセス頻度の低いデータの非同期解放を要求します。最初に同じ Catalog 内のエントリに要求します。FE 全体で空きが不足している場合は、続いて他の Catalog にも要求します。

オブジェクトの格納が拒否されても、クエリは失敗しません。オブジェクトはキャッシュに保持されないため、非同期のメモリ回収で十分な空きが確保されるまで、後続のアクセスのたびに読み込みが発生し、クエリ計画の作成にかかる時間が長くなります。

キャッシュヒット時は、メモリ使用量の見積もりを行いません。見積もり方式は二種類あります。

- 型ごとの見積もりでは、Hive Metastore のオブジェクト、Hive のファイル一覧、Iceberg テーブルのメタデータ、マニフェスト、および Hive、Iceberg、Paimon の派生パーティション投影のサイズを算出します。
- 汎用の見積もりでは、固定の訪問回数上限の範囲内で、残りのキャッシュのオブジェクトグラフ全体を走査します。上限に達して走査を完了できない場合や、検査できないクラスがグラフに含まれる場合、見積もりは不完全になります。

見積もりが不完全な場合、オブジェクトのサイズを過小に計上しないよう、キャッシュへの格納を拒否します。拒否理由は `LAST_WEIGHT_REJECT_REASON` に記録されます。

| 理由 | 意味 |
|---|---|
| `budget_exceeded` | FE、Catalog、エントリのいずれかのクォータに、オブジェクトを格納するための空きがない |
| `entry_too_large` | オブジェクト単体でエントリの実効上限を超えている |
| `incomplete_estimate:<detail>` | オブジェクトのサイズを信頼できる精度で見積もれなかった |
| `invalid_zero_estimate` | 見積もり結果がゼロだった |

:::caution
クォータを確認するのは、オブジェクトの読み込みが完了し、キャッシュに格納できるかを判定する段階です。Doris は外部ソースにアクセスする前にヒープを確保しません。そのため、外部ソースからの読み込みに失敗したり、極端に大きな単一のオブジェクトが構築完了前に FE ヒープを使い切ったりすると、現在のリクエストが失敗することがあります。この機能が制限するのは、読み込みに成功した後に保持されるメモリです。一回のメタデータ読み込みで発生する OOM は防げません。
:::

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Applying limit changes without restarting queries -->
## 設定の適用とキャッシュの更新 {#applying-configuration-and-refreshing-caches}

- `external_meta_cache_max_weight` を変更した後は、FE を再起動してください。Catalog が初期化済みの状態では、値を変更できません。
- `meta.cache.max-weight` または `schema.cache.ttl-second` を変更すると、対象の Catalog のすべてのメタデータキャッシュが破棄されます。`meta.cache.<engine>.<entry>.*` を変更すると、対象エンジンのキャッシュが破棄されます。次回アクセス時に、新しい設定で再構築されます。
- 実行中のクエリは、読み込み済みのオブジェクトを保持します。
- FE 全体または Catalog の上限が Paimon Catalog に適用される場合、メモリ使用量に計上されない二つ目のメタデータキャッシュが作成されるのを防ぐため、Paimon SDK の `CachingCatalog` はデフォルトで無効になります。`paimon.cache-enabled` プロパティを明示的に設定した場合は、その設定が優先されます。

メモリ上限は、オブジェクトをキャッシュに保持するかどうかを制御します。外部メタデータそのものは変更されず、`REFRESH CATALOG`、TTL、メタデータイベントの同期は引き続き必要に応じて利用します。

<!-- Knowledge Type: Operational Steps -->
<!-- Applicable Scenarios: Troubleshooting / Performance tuning of FE heap usage -->
## メモリ逼迫の監視とトラブルシューティング {#monitoring-and-troubleshooting-memory-pressure}

システムテーブル [`catalog_meta_cache_statistics`](../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics) は、FE、Catalog、メタデータキャッシュのエンジン、キャッシュエントリの組み合わせごとに一行を返します。次のカラムでメモリ管理の状態を確認できます。

| カラム | 意味 | 値の基準時点・期間 |
|---|---|---|
| `MAX_WEIGHT` | エントリの実効メモリ上限（バイト単位）。`-1` は、FE、Catalog、エントリのいずれの上限も適用されていないことを示す | 設定値 |
| `ESTIMATED_WEIGHT` | エントリが現在予約しているメモリの推定バイト数 | クエリ実行時点の値 |
| `WEIGHT_REJECT_COUNT` | 前述のいずれかの理由でキャッシュへの格納が拒否された回数 | 現在のキャッシュインスタンスでの累計 |
| `LAST_WEIGHT_REJECT_REASON` | 直近の拒否理由 | 最新値 |

Catalog プロパティの変更や FE の再起動後にキャッシュが再構築されると、累積カウンターはゼロから再開します。このテーブルは履歴を保持しないため、推移を把握するには定期的に値を取得してください。`max_weight >= 0` の行はメモリ使用量に基づく制限の対象です。上限自体は `fe.conf` と Catalog プロパティで設定します。

キャッシュへの格納が拒否されると、Doris は警告をログに出力します。警告の出力頻度は、エントリごとに一分あたり最大一回です。

```text
Metadata cache entry 'hive-file' rejected a value by weight: reason=budget_exceeded, used=..., max=...
```

FE ヒープの使用量が多く、外部メタデータキャッシュが原因と考えられる場合は、次の手順で確認します。

### 1. 管理対象のキャッシュがメモリ逼迫に関与しているか確認する {#1-check-whether-managed-caches-contribute-to-the-pressure}

```sql
SELECT fe_host,
       SUM(estimated_weight) AS estimated_weight,
       SUM(weight_reject_count) AS weight_reject_count
FROM information_schema.catalog_meta_cache_statistics
WHERE max_weight >= 0
GROUP BY fe_host
ORDER BY fe_host;
```

予約量の合計を、`external_meta_cache_max_weight` の設定値および FE ヒープの使用量と比較します。この合計が示すのは、キャッシュに保持されるメモリの推定量です。読み込み時の一時メモリ、実行中のクエリが参照するオブジェクト、コネクタ SDK のキャッシュは含まれません。予約量が少ない状態で FE ヒープの使用量が高止まりしている場合は、手順 6 に進みます。

### 2. 原因となっている Catalog を特定する {#2-locate-the-responsible-catalogs}

```sql
SELECT fe_host, catalog_name,
       SUM(estimated_weight) AS estimated_weight,
       SUM(weight_reject_count) AS weight_reject_count
FROM information_schema.catalog_meta_cache_statistics
WHERE max_weight >= 0
GROUP BY fe_host, catalog_name
ORDER BY estimated_weight DESC;
```

各 Catalog の予約量を、その Catalog の `meta.cache.max-weight` と比較します。予約量が上限に近い Catalog や、単一の FE での予約量が他の FE よりも大幅に多い Catalog を探します。

### 3. キャッシュエントリを詳しく調べる {#3-drill-down-to-cache-entries}

```sql
SELECT engine_name, entry_name,
       estimated_weight, max_weight,
       weight_reject_count, last_weight_reject_reason
FROM information_schema.catalog_meta_cache_statistics
WHERE fe_host = '<fe_host>'
  AND catalog_name = '<catalog_name>'
  AND max_weight >= 0
ORDER BY estimated_weight DESC;
```

`estimated_weight` が `max_weight` に近いエントリは、Catalog 内のメモリを多く占有しています。`weight_reject_count` が増加し、理由が `budget_exceeded` である場合は、クォータに空きが不足しています。読み込まれたオブジェクトはリクエストに返されますがキャッシュに保持されないため、後続のアクセス時に再読み込みされます。`entry_too_large` は、単一のオブジェクトがエントリの上限を超えていることを示します。`incomplete_estimate` はクォータの問題ではなく、オブジェクトはキャッシュせずに返されます。

### 4. 目的に合った設定を選ぶ {#4-choose-a-control}

| 目的 | 設定項目 | 反映時期 |
|---|---|---|
| 一つの FE の使用量の合計を制限する | `external_meta_cache_max_weight`（`fe.conf` で設定） | FE の再起動後 |
| 一つの Catalog に独立した上限を設ける | `meta.cache.max-weight` | `ALTER CATALOG` 後の次回アクセス時 |
| 一つのエントリによるメモリの占有を防ぐ | `meta.cache.<engine>.<entry>.max-weight` | `ALTER CATALOG` 後の次回アクセス時 |
| メタデータが新しいことをキャッシュ利用よりも優先する | `meta.cache.<engine>.<entry>.ttl-second` を短くするか、`meta.cache.<engine>.<entry>.enable` を `false` に設定する | `ALTER CATALOG` 後の次回アクセス時 |

### 5. 設定変更後の動作を確認する {#5-what-happens-after-the-change}

- Catalog プロパティを変更すると、影響を受けるキャッシュが破棄され、次回アクセス時に再構築されます。システムテーブルのカウンターはゼロから再開します。
- 実行中のクエリは、読み込み済みのオブジェクトを保持します。
- クォータを引き下げると、キャッシュミスが増えます。ワーキングセットが再びクォータ内に収まるまでは、外部メタデータの読み込みが増え、クエリ計画の作成にかかる時間が長くなります。

### 6. この仕組みで解消できないメモリ逼迫を調べる {#6-what-this-mechanism-cannot-solve}

計上されたメモリ量が少ないにもかかわらず、FE ヒープの使用量が高止まりしている場合、原因はクォータの対象外にあります。この場合、`max-weight` をさらに引き下げても解消できません。次の項目を調べてください。

- 実行中のクエリが引き続き参照しているメタデータオブジェクト。
- コネクタ SDK のキャッシュ。たとえば、Paimon の `CachingCatalog` は、`paimon.cache-enabled` の明示設定によって有効になる場合があります。
- 大量のメタデータを一度に読み込む際、キャッシュへの格納判定より前に発生する、読み込み時やオブジェクトの実体化時のメモリ使用量のピーク。
- 管理対象の Catalog が所有しない形で作成され、システムテーブルに表示されない FE 内部キャッシュ。

### 症状別の対処 {#symptom-reference}

| 症状 | クエリ | 判断 | 対処 |
|---|---|---|---|
| FE ヒープの使用量が多く、予約量の合計が `external_meta_cache_max_weight` に近い | 手順 1 | 管理対象のキャッシュが FE 全体の上限に達している | FE の上限か、最も上限が大きい Catalog の上限を引き下げる。または FE に割り当てるヒープを増やす |
| FE ヒープの使用量が多いが、予約量の合計は少ない | 手順 1 | メモリ逼迫の原因はクォータの対象外にある | 手順 6 に進む |
| 一つの Catalog の予約量が、その Catalog の `meta.cache.max-weight` に近いか、一つの FE で他より大幅に多い | 手順 2 | その Catalog のワーキングセットが割り当てられたメモリ枠に収まっていない | ヒープに余裕があれば Catalog の上限を引き上げるか、Catalog 内のエントリに上限を設定する |
| `weight_reject_count` が増え続け、理由が `budget_exceeded` である | 手順 3 | オブジェクトは読み込まれるが保持されず、後で再読み込みされる | クォータを引き上げるか、メモリを取り合っている他のエントリの上限を引き下げる |
| `weight_reject_count` が増え続け、理由が `entry_too_large` である | 手順 3 | 個々のオブジェクトがエントリの上限を超えている | エントリの上限を引き上げるか、該当のオブジェクトがキャッシュされずに返される運用を受け入れる |
| `weight_reject_count` が増え続け、理由が `incomplete_estimate` である | 手順 3 | オブジェクトのサイズを信頼できる精度で見積もれず、キャッシュには格納されない | クォータを変更しても解消しない。クエリはキャッシュを使わずに引き続き正常に実行される |
| `estimated_weight` が `max_weight` に達したままで、ヒット率が低い | 手順 3 | エントリのクォータ内でキャッシュ内容の入れ替わりが頻発している | エントリの上限を引き上げるか、TTL を短くしてワーキングセットを縮小する |

<!-- Knowledge Type: Behavior Description -->
<!-- Applicable Scenarios: Limits of estimated memory accounting -->
## 注意事項 {#caveats}

- `max-weight` は、キャッシュに保持されるメモリの推定量に基づき、オブジェクトを格納できるかを判定するための上限です。見積もりには、データ構造の定数とペイロードの計数値を使用します。稼働中の JVM における正確なメモリレイアウトは再現しません。見積もり結果はオペレーティングシステムの RSS とは異なり、FE ヒープと GC の監視は別途必要です。
- キャッシュされた値は、キャッシュから削除されるか、有効期限が切れるか、無効化されるまで、強参照で保持されます。ワーキングセットの拡大に伴ってメタデータキャッシュが増大するのを防ぐ必要がある場合は、クォータを設定してください。
- Catalog クライアント、FileIO インスタンス、スレッドプールなどの共有ランタイム基盤は、どのエントリのメモリ使用量にも計上されません。
- 複数の物理キャッシュが一つの `<entry>` トークンを共有し、一つのエントリ上限が適用されることがあります。たとえば、Iceberg の二つの `partition_view` キャッシュや、ADBC の三つの `metadata` キャッシュが該当します。
- 見積もりが不完全なオブジェクトはキャッシュされません。あるエントリのヒット率が低く、同時に `incomplete_estimate` による拒否が発生している場合、その型のオブジェクトにはキャッシュが有効に機能していません。
- 新たに指定する DDL プロパティでは、既知のエンジンに対する未知の `max-weight` キーはエラーになります。以前または以降のバージョンで保存された未知のキーは、アップグレード後も Catalog を初期化できるように許容されます。

<!-- Knowledge Type: Architecture Decision -->
<!-- Applicable Scenarios: Planning metadata-cache memory across Catalogs -->
## ベストプラクティス {#best-practices}

1. まず FE 全体の上限を設定し、Catalog 全体の使用量の合計が際限なく増えないようにします。
2. 同じ FE を共有する本番環境の大規模な Catalog に、Catalog 単位の上限を追加します。
3. エントリ単位の上限は、使用量が突出しているエントリにだけ追加します。すべてのエントリに個別の設定を設ける必要はありません。
4. 外部メタデータキャッシュに JVM ヒープの大部分を割り当てず、クエリ計画の作成や他の FE キャッシュに十分なヒープを確保します。
5. `budget_exceeded` による拒否後に同じオブジェクトが繰り返し読み込まれる場合は、クォータを引き上げるか、メモリを取り合っている他のエントリの上限を引き下げます。
6. FE ごとにヒープサイズが異なる場合は割合を指定し、すべての FE で同じバイト数を上限とする必要がある場合は固定サイズを指定します。
