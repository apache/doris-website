---
{
    "title": "MaxCompute カタログ",
    "language": "ja",
    "description": "Apache Doris の MaxCompute カタログは、Alibaba Cloud MaxCompute のデータに対するフェデレーションクエリをサポートします。データの移行なしで、複数のデータソースにまたがる分析に必要なデータの統合と書き戻しができます。"
}
---

[MaxCompute](https://help.aliyun.com/zh/maxcompute/) は、Alibaba Cloud が提供するエンタープライズ向け SaaS（Software as a Service）型クラウドデータウェアハウスです。Doris は MaxCompute が提供する Open Storage SDK を通じて、MaxCompute のテーブル情報を取得し、クエリと書き込みを実行できます。

## 適用シナリオ {#applicable-scenarios}

| シナリオ | 説明 |
| ---- | ---- |
| データ統合 | MaxCompute のデータを読み取り、Doris の内部テーブルに書き込みます。 |
| データの書き戻し | INSERT コマンドを使用して MaxCompute のテーブルにデータを書き込みます。（バージョン 4.1.0 以降でサポート） |

## 使用上の注意 {#usage-notes}

1. バージョン 2.1.7 以降、MaxCompute カタログの実装は [Open Storage SDK](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1) に基づいています。それ以前のバージョンでは Tunnel API に基づいていました。

2. Open Storage SDK の利用には制限があります。`Usage Limitations` セクションについては、[ドキュメント](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1)を参照してください。

3. Doris のバージョン 3.1.3 より前では、MaxCompute のプロジェクトが Doris のデータベースに対応します。バージョン 3.1.3 では、`mc.enable.namespace.schema` パラメータで MaxCompute のスキーマ階層を利用できます。

## カタログの設定 {#configuring-catalog}

### 構文 {#syntax}

```sql
CREATE CATALOG [IF NOT EXISTS] catalog_name PROPERTIES (
    'type' = 'max_compute',
    {McAuthProperties},
    {McRequiredProperties},
    {McOptionalProperties},
    {CommonProperties}
);
```

* `{McAuthProperties}`

    これらのプロパティは、クエリと書き込みの両方で Doris が MaxCompute に接続する際の認証方式を指定します。

    > `mc.auth.type`、`mc.ram_role_arn`、`mc.ecs_ram_role` は **4.0.4** 以降でサポートされます。

    | プロパティ名 | デフォルト値 | 説明 | 必須条件 | サポート対象の Doris バージョン |
    | --- | --- | --- | --- | --- |
    | `mc.auth.type` | `ak_sk` | 認証方式。指定可能な値は `ak_sk`、`ram_role_arn`、`ecs_ram_role` です。 | いいえ | 4.0.4 以降 |
    | `mc.access_key` | なし | Alibaba Cloud の AccessKey。 | `mc.auth.type` が `ak_sk`（デフォルト）または `ram_role_arn` の場合に必須。 | |
    | `mc.secret_key` | なし | Alibaba Cloud の SecretKey。 | `mc.auth.type` が `ak_sk`（デフォルト）または `ram_role_arn` の場合に必須。 | |
    | `mc.ram_role_arn` | なし | Alibaba Cloud の RAM Role ARN。 | `mc.auth.type` が `ram_role_arn` の場合に必須。 | 4.0.4 以降 |
    | `mc.ecs_ram_role` | なし | インスタンスにアタッチされた Alibaba Cloud の ECS RAM Role 名。 | `mc.auth.type` が `ecs_ram_role` の場合に必須。 | 4.0.4 以降 |

    `mc.auth.type` に指定できる値は次のとおりです。

    | 値 | 説明 |
    | --- | --- |
    | `ak_sk` | Alibaba Cloud の AccessKey と SecretKey を直接使用します。 |
    | `ram_role_arn` | `mc.access_key` と `mc.secret_key` を元の認証情報として使って STS の `AssumeRole` を呼び出し、返された一時的な認証情報で MaxCompute にアクセスします。 |
    | `ecs_ram_role` | ECS メタデータサービスから一時的な認証情報を取得します。MaxCompute にアクセスする Doris の FE ノードと BE ノードで、`mc.ecs_ram_role` に指定したロールを使えるようにしてください。 |

    検証ルール

    1. `mc.auth.type` を省略すると、Doris は `ak_sk` を使用します。
    2. `mc.auth.type` が `ram_role_arn` の場合は、`mc.access_key`、`mc.secret_key`、`mc.ram_role_arn` を設定する必要があります。
    3. `mc.auth.type` が `ecs_ram_role` の場合は、`mc.ecs_ram_role` を設定する必要があります。
    4. `mc.access_key` と `mc.secret_key` は、使用する場合は必ず組み合わせて設定します。

    認証方式ごとの SQL の例は、[基本例](#basic-example)を参照してください。

* `{McRequiredProperties}`

    | プロパティ名 | 説明 | サポート対象の Doris バージョン |
    | --- | --- | --- |
    | `mc.default.project` | アクセス先の MaxCompute プロジェクトの名前。[MaxCompute プロジェクト一覧](https://maxcompute.console.aliyun.com/cn-beijing/project-list)でプロジェクトを作成・管理できます。 | |
    | `mc.region` | MaxCompute を有効にしたリージョン。対応するリージョンはエンドポイントから確認できます。 | 2.1.7 より前 |
    | `mc.endpoint` | MaxCompute を有効にしたリージョン。設定方法は、後述の「エンドポイントとクォータの取得方法」を参照してください。 | 2.1.7 以降 |

* `{McOptionalProperties}`

    | プロパティ名 | デフォルト値 | 説明 | サポート対象の Doris バージョン |
    | --- | --- | --- | --- |
    | `mc.tunnel_endpoint` | なし | 付録の「カスタムサービスアドレス」を参照してください。 | 2.1.7 より前 |
    | `mc.odps_endpoint` | なし | 付録の「カスタムサービスアドレス」を参照してください。 | 2.1.7 より前 |
    | `mc.quota` | `pay-as-you-go` | クォータ名。設定方法は、後述の「エンドポイントとクォータの取得方法」を参照してください。 | 2.1.7 以降 |
    | `mc.split_strategy` | `byte_size` | スプリットの分割方式。バイト数による分割（`byte_size`）または行数による分割（`row_count`）を選べます。 | 2.1.7 以降 |
    | `mc.split_byte_size` | `268435456` | 各スプリットが読み取るファイルサイズ（バイト単位）。デフォルトは 256 MB です。`"mc.split_strategy" = "byte_size"` の場合にのみ有効です。 | 2.1.7 以降 |
    | `mc.split_row_count` | `1048576` | 各スプリットが読み取る行数。`"mc.split_strategy" = "row_count"` の場合にのみ有効です。 | 2.1.7 以降 |
    | `mc.split_cross_partition` | `false` | 生成されるスプリットがパーティションをまたぐかどうかを指定します。 | 2.1.8 以降 |
    | `mc.connect_timeout` | `10s` | MaxCompute への接続タイムアウト。 | 2.1.8 以降 |
    | `mc.read_timeout` | `120s` | MaxCompute の読み取りタイムアウト。 | 2.1.8 以降 |
    | `mc.retry_count` | `4` | タイムアウト後の再試行回数。 | 2.1.8 以降 |
    | `mc.datetime_predicate_push_down` | `true` | `timestamp/timestamp_ntz` 型の述語のプッシュダウンを許可するかどうかを指定します。これら二つの型を同期する際、Doris では精度が低下します（9 -> 6）。そのため、元のデータの精度が 6 桁を超える場合、述語のプッシュダウンによって結果が不正確になることがあります。 | 2.1.9/3.0.5 以降 |
    | `mc.account_format` | `name` | Alibaba Cloud の国際サイトと中国サイトではアカウント体系が異なります。国際サイトのユーザーが `user 'RAM$xxxxxx:xxxxx' is not a valid aliyun account` のようなエラーに遭遇した場合は、このパラメータを `id` に設定できます。 | 3.0.9/3.1.1 以降 |
    | `mc.enable.namespace.schema` | `false` | MaxCompute のスキーマ階層をサポートするかどうかを指定します。詳しくは https://help.aliyun.com/zh/maxcompute/user-guide/schema-related-operations を参照してください。 | 3.1.3 以降 |
    | `mc.max_field_size_bytes` | `8388608`（8 MB） | 書き込みセッションで単一のフィールドに許可される最大バイト数。大きな文字列またはバイナリのフィールドを含むデータを書き込む場合、この値を超えると書き込みが失敗することがあります。実際のデータに応じて値を増やせます。 | 4.1.0 以降 |
    | `test_connection` | `false` | カタログの作成時に接続を検証するかどうかを指定します。`true` に設定すると、Doris は AK/SK、エンドポイント、`mc.project` を使ってアクセスできることを確認します。`mc.enable.namespace.schema` が有効な場合は、スキーマ一覧にもアクセスできる必要があります。検証に失敗すると、`CREATE CATALOG` は直ちに失敗します。 | 4.1.4 以降 |

    > バージョン 4.1.4 以降、`mc.connect_timeout`、`mc.read_timeout`、`mc.retry_count` は基盤となる REST クライアントに実際に適用されます。それ以前のバージョンでは、これら三つのプロパティを設定できても効果はありませんでした。

    - `mc.max_field_size_bytes`

        MaxCompute では、デフォルトでフィールドあたり最大 8 MB が許可されます。書き込むデータにサイズの大きい文字列フィールドやバイナリフィールドが含まれると、書き込みが失敗することがあります。

        この上限を調整するには、まず MaxCompute コンソールの SQL エディターで次のコマンドを実行します。

        `setproject odps.sql.cfile2.field.maxsize=262144;`

        このコマンドで、単一のフィールドに許可される最大バイト数を変更します。設定値の単位は KB で、最大値は 262144 です。

        次に、Doris のカタログプロパティで `mc.max_field_size_bytes` に対応するバイト数を設定します。この値は MaxCompute 側の設定値を超えてはいけません。

* `{CommonProperties}`

    CommonProperties セクションには共通プロパティを指定します。[カタログの概要](../catalog-overview.md)の「共通プロパティ」セクションを参照してください。

## メタデータキャッシュ {#meta-cache}

外部データソースへのアクセス性能を向上させるため、Apache Doris は MaxCompute のメタデータをキャッシュします。メタデータには、テーブルスキーマとパーティション一覧が含まれます。

:::tip
Doris 4.1.x より前のバージョンでは、メタデータキャッシュは主に FE の設定項目によってグローバルに制御されます。詳しくは[メタデータキャッシュ](../meta-cache.md)を参照してください。
Doris 4.1.x 以降では、MaxCompute カタログの外部メタデータキャッシュを統一形式の `meta.cache.*` キーで設定します。以下では現行バージョンのエントリを説明します。Doris 4.1.x と 4.2.x では異なるエントリを使用します。詳しくは、このページの 4.x バージョンを参照してください。
:::

### キャッシュプロパティの設定 {#meta-cache-unified-model}

各キャッシュエントリには、統一された形式の設定キー `meta.cache.<engine>.<entry>.{enable,ttl-second,capacity,max-weight}` を使用します。MaxCompute の `<engine>` は `max_compute` です。

| プロパティ | 例 | 意味 |
|---|---|---|
| `enable` | `true/false` | このキャッシュエントリを有効にするかどうかを指定します。 |
| `ttl-second` | `600`、`0`、`-1` | `0` はエントリを無効にします（即時に反映され、最新データの確認に使用できます）。`-1` は期限切れにならないことを意味します。その他の正の整数は、アクセス時刻を基準とする TTL（秒単位）を意味します。 |
| `capacity` | `10000` | キャッシュエントリの最大件数。`0` はエントリを無効にします。 |
| `max-weight` | `1GB` | Doris 4.1.4 以降でサポートされます。エントリが保持する推定メモリ量の上限を指定するオプションです。正の値が必要で、`0` は拒否されます。以下で示すエントリでのみ使用できます。 |

**有効になる条件**　`enable=true`、`ttl-second != 0`、`capacity > 0` をすべて満たすと、エントリが有効になります。FE 全体、カタログ単位、エントリ単位のメモリ上限も、推定メモリ使用量に基づいてキャッシュに追加できるかどうかを制御します。詳しくは[外部メタデータキャッシュのメモリ管理](../external-meta-cache-memory-management)を参照してください。

### キャッシュモジュール {#meta-cache-unified-modules}

MaxCompute カタログには、`max-weight` を指定できる次のキャッシュエントリがあります。

| エントリ（`<entry>`） | プロパティキーのプレフィックス | `ENTRY_NAME` | キャッシュの内容と影響 | デフォルトの有効状態 / TTL / 容量 |
|---|---|---|---|---|
| `partition` | `meta.cache.max_compute.partition.` | `max-compute-partition` | テーブルのパーティション一覧。パーティションのプルーニングと列挙に影響します。無効にすると、新しいパーティションがすぐに参照可能になります。 | `true` / 600 s / 10000 |

MaxCompute テーブルの列スキーマは、共有の `default` エンジン（`meta.cache.default.schema.*`）でキャッシュされます。

### 旧パラメータとの対応と変換 {#meta-cache-mapping}

| 旧プロパティキー | 統一キー | 説明 |
|---|---|---|
| `schema.cache.ttl-second` | `meta.cache.default.schema.ttl-second` | テーブルスキーマキャッシュの有効期限 |

### ベストプラクティス {#meta-cache-best-practices}

* **最新データへのリアルタイムアクセス**　各クエリで MaxCompute テーブルの最新のパーティションを参照するには、パーティションキャッシュの TTL を `0` に設定します。
  ```sql
  -- Disable the partition listing cache to detect the latest partitions of MaxCompute tables
  ALTER CATALOG mc_ctl SET PROPERTIES ("meta.cache.max_compute.partition.ttl-second" = "0");
  ```
* **注意**　カタログプロパティの変更が成功すると、影響を受けるメタデータキャッシュは破棄され、次回のアクセス時に新しい設定で再構築されます。`meta.cache.max-weight` または `schema.cache.ttl-second` を変更すると、そのカタログのキャッシュがすべて破棄されます。`meta.cache.<engine>.<entry>.*` を変更すると、該当するエンジンのキャッシュが破棄されます。実行中のクエリには影響しません。

### 監視 {#meta-cache-unified-observability}

キャッシュのメトリクスは、`information_schema.catalog_meta_cache_statistics` システムテーブルで確認できます。`ENTRY_NAME` には上の表に記載した名前が表示され、`default` エンジンの行は共有のテーブルスキーマキャッシュを表します。

```sql
SELECT engine_name, entry_name,
       effective_enabled, ttl_second, capacity,
       estimated_size, hit_rate, max_weight, estimated_weight
FROM information_schema.catalog_meta_cache_statistics
WHERE catalog_name = 'mc_ctl'
ORDER BY engine_name, entry_name;
```

このシステムテーブルについては、[catalog_meta_cache_statistics](../../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics.md) のドキュメントを参照してください。

### サポートされる MaxCompute のバージョン {#supported-maxcompute-versions}

MaxCompute のパブリッククラウド版のみをサポートしています。プライベートクラウド版のサポートについては、Doris コミュニティのサポート窓口にお問い合わせください。

### サポートされる MaxCompute のテーブル {#supported-maxcompute-tables}

* パーティションテーブル、クラスタ化テーブル、マテリアライズドビューの読み取りをサポートします。

* MaxCompute の外部テーブル、論理ビュー、Delta Tables の読み取りはサポートしません。

## 階層の対応関係 {#hierarchy-mapping}

- `mc.enable.namespace.schema` が `false` の場合

  | Doris | MaxCompute |
  | -------- | ---------- |
  | カタログ | 該当なし |
  | データベース | プロジェクト |
  | テーブル | テーブル |

- `mc.enable.namespace.schema` が `true` の場合

  | Doris | MaxCompute |
  | -------- | ---------- |
  | カタログ | プロジェクト |
  | データベース | スキーマ |
  | テーブル | テーブル |

## 列の型の対応関係 {#column-type-mapping}

| MaxCompute の型 | Doris の型 | 備考 |
| ---------------- | ------------- | ---------------------------------------------------------------------------- |
| boolean | boolean | |
| tiny | tinyint | |
| tinyint | tinyint | |
| smallint | smallint | |
| int | int | |
| bigint | bigint | |
| float | float | |
| double | double | |
| decimal(P, S) | decimal(P, S) | 1 <= P <= 38, 0 <= S <= 18 |
| char(N) | char(N) | |
| varchar(N) | varchar(N) | |
| string | string | |
| date | date | |
| datetime | datetime(3) | 精度 3 に固定してマッピングされます。`SET [GLOBAL] time_zone = 'Asia/Shanghai'` でタイムゾーンを指定できます。 |
| timestamp_ntz | datetime(6) | MaxCompute の `timestamp_ntz` の精度は 9 桁ですが、Doris の DATETIME の最大精度は 6 桁のため、データ読み取り時に超過分が切り捨てられます。 |
| timestamp | datetime(6) | 2.1.9/3.0.5 以降でサポートされます。MaxCompute の `timestamp` の精度は 9 桁ですが、Doris の DATETIME の最大精度は 6 桁のため、データ読み取り時に超過分が切り捨てられます。 |
| array | array | |
| map | map | |
| struct | struct | |
| その他 | UNSUPPORTED | |

## 基本例 {#basic-example}

デフォルトの `ak_sk` 認証

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.access_key' = 'AKxxxxx',
    'mc.secret_key' = 'SKxxxxx',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

`ram_role_arn` 認証（4.0.4+）

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.auth.type' = 'ram_role_arn',
    'mc.access_key' = 'AKxxxxx',
    'mc.secret_key' = 'SKxxxxx',
    'mc.ram_role_arn' = 'acs:ram::<your_account_id>:role/<your_role_name>',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

`ecs_ram_role` 認証（4.0.4+）

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.auth.type' = 'ecs_ram_role',
    'mc.ecs_ram_role' = '<your_ecs_ram_role_name>',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

2.1.7 より前のバージョンを使用している場合は、次のステートメントを使用してください（2.1.8 以降へのアップグレードを推奨します）。

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.region' = 'cn-beijing',
    'mc.default.project' = 'project',
    'mc.access_key' = 'ak',
    'mc.secret_key' = 'sk',
    'mc.odps_endpoint' = 'http://service.cn-beijing.maxcompute.aliyun-inc.com/api',
    'mc.tunnel_endpoint' = 'http://dt.cn-beijing.maxcompute.aliyun-inc.com'
);
```

スキーマ階層を有効にする場合

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.region' = 'cn-beijing',
    'mc.default.project' = 'project',
    'mc.access_key' = 'ak',
    'mc.secret_key' = 'sk',
    'mc.odps_endpoint' = 'http://service.cn-beijing.maxcompute.aliyun-inc.com/api',
    'mc.tunnel_endpoint' = 'http://dt.cn-beijing.maxcompute.aliyun-inc.com',
    'mc.enable.namespace.schema' = 'true'
);
```

## クエリ操作 {#query-operations}

### 基本クエリ {#basic-query}

```sql
-- 1. Switch to Catalog, use database and query
SWITCH mc_ctl;
USE mc_db;
SELECT * FROM mc_tbl LIMIT 10;

-- 2. Use mc database directly
USE mc_ctl.mc_db;
SELECT * FROM mc_tbl LIMIT 10;

-- 3. Use full qualified name to query
SELECT * FROM mc_ctl.mc_db.mc_tbl LIMIT 10;
```

### クエリの最適化 {#query-optimization}

- LIMIT クエリの最適化（4.1.0 以降）

    このパラメータは、データの有無を確認するために `LIMIT 1` を頻繁に使用する場合にのみ適用されます。

    MaxCompute テーブルへのクエリで、絞り込み条件がパーティション列の等価述語（`=` または `IN`）だけで、`LIMIT` 句がある場合は、セッション変数 `enable_mc_limit_split_optimization` を有効にしてスプリットの生成方法を最適化できます。

    有効にすると、すべてのデータを対象にスプリットを生成する代わりに、`row_offset` 方式で必要な行数だけを読み取ります。これにより、スプリットの数を多数からちょうど一つに減らし、クエリのレイテンシーを大幅に短縮できます。

    この最適化は、次のようなクエリに適用されます。

    ```sql
    SELECT * FROM mc_tbl WHERE pt = 'value' LIMIT 100;
    SELECT * FROM mc_tbl WHERE pt IN ('v1', 'v2') LIMIT 100;
    ```

    有効にするには、次を実行します。

    ```sql
    SET enable_mc_limit_split_optimization = true;
    ```

    > このパラメータはデフォルトで無効です。クエリにパーティション列以外の列を対象とするフィルターや、等価以外の述語（`>`、`<`、`!=` など）が含まれる場合、または `LIMIT` 句がない場合、この最適化は適用されません。

## 書き込み操作 {#write-operations}

バージョン 4.1.0 以降、Doris は MaxCompute テーブルへの書き込み操作をサポートします。標準の INSERT ステートメントを使用して、Doris を通じて他のデータソースから MaxCompute テーブルに直接データを書き込めます。

:::note
- これはバージョン 4.1.0 以降でサポートされる実験的機能です。
- パーティションテーブルと非パーティションテーブルの両方への書き込みをサポートします。
- クラスタ化テーブル、トランザクションテーブル、Delta Tables、外部テーブルへの書き込みはサポートしません。
:::

### INSERT INTO {#insert-into}

INSERT 操作は、対象テーブルにデータを追加します。

実行例

```sql
INSERT INTO mc_tbl values (val1, val2, val3, val4);
INSERT INTO mc_tbl SELECT col1, col2 FROM internal.db1.tbl1;

INSERT INTO mc_tbl(col1, col2) values (val1, val2);
INSERT INTO mc_tbl(col1, col2, partition_col1, partition_col2) values (1, 2, "beijing", "2023-12-12");

-- Write to specified partition (you can specify only some partition columns, with remaining partitions written dynamically)
INSERT INTO mc_tbl PARTITION(ds='20250201') SELECT id, name FROM source_tbl;
INSERT INTO mc_tbl PARTITION(ds='20250101', region='bj') VALUES (1, 'v1'), (2, 'v2');
```

### INSERT OVERWRITE {#insert-overwrite}

INSERT OVERWRITE は、テーブル内の既存データを新しいデータで完全に上書きします。

```sql
INSERT OVERWRITE TABLE mc_tbl VALUES(val1, val2, val3, val4);
INSERT OVERWRITE TABLE mc_tbl(col1, col2) SELECT col1, col2 FROM internal.db1.tbl1;

-- Write to specified partition
INSERT OVERWRITE TABLE mc_tbl PARTITION(ds='20250101') VALUES (10, 'new1');
```

### CTAS {#ctas}

`CTAS` ステートメントを使用して MaxCompute テーブルを作成し、データを書き込めます。

```sql
CREATE TABLE mc_tbl AS SELECT * FROM other_table;
```

## データベースとテーブルの管理 {#database-and-table-management}

バージョン 4.1.0 以降、Doris は MaxCompute のデータベースとテーブルの作成・削除をサポートします。

:::note
- これはバージョン 4.1.0 以降でサポートされる実験的機能です。
- パーティションテーブルと非パーティションテーブルの作成・削除をサポートします。
- クラスタ化テーブル、トランザクションテーブル、Delta Tables、外部テーブルの作成はサポートしません。
:::

データベースやテーブルを作成・削除するとき、Doris は対応する MaxCompute API を呼び出します。操作の結果が返った後、MaxCompute 側のメタデータの変更が後続の操作に完全に反映されるまでには、少し時間がかかります。

この機能は、`mc.enable.namespace.schema` プロパティが `true` に設定されている場合にのみ使用できます。

### データベースの作成と削除 {#creating-and-dropping-databases}

`SWITCH` ステートメントで該当するカタログに切り替え、`CREATE DATABASE` ステートメントを実行できます。

```sql
SWITCH mc;
CREATE DATABASE [IF NOT EXISTS] mc_schema;
```

完全修飾名を使用して作成することもできます。

```sql
CREATE DATABASE [IF NOT EXISTS] mc.mc_schema;
```

データベースを削除する場合

```sql
DROP DATABASE [IF EXISTS] mc.mc_schema;
```

:::caution
MaxCompute のデータベースを削除すると、配下のテーブルもすべて削除されます。
:::

### テーブルの作成と削除 {#creating-and-dropping-tables}

* **作成**

  Doris は MaxCompute にパーティションテーブルまたは非パーティションテーブルを作成できます。

  実行例

  ```sql
  CREATE TABLE mc_schema.mc_tbl1 (
      bool_col BOOLEAN,
      int_col INT,
      bigint_col BIGINT,
      float_col FLOAT,
      double_col DOUBLE,
      decimal_col DECIMAL(18,6),
      string_col STRING,
      varchar_col VARCHAR(200),
      char_col CHAR(50),
      date_col DATE,
      datetime_col DATETIME,
      arr_col ARRAY<STRING>,
      map_col MAP<STRING, STRING>,
      struct_col STRUCT<f1:STRING, f2:INT>
  );

  CREATE TABLE mc_schema.mc_tbl2 (
    id INT,
    val STRING,
    ds STRING,
    region STRING
  )
  PARTITION BY (ds, region)();
  ```

* **削除**

  `DROP TABLE` ステートメントで MaxCompute のテーブルを削除できます。現在、テーブルを削除すると、パーティションデータを含むテーブル内のデータも削除されます。

  実行例

  ```sql
  DROP TABLE [IF EXISTS] mc_tbl;
  ```

## よくある質問 {#faq}

### エンドポイントとクォータの取得方法（Doris 2.1.7 以降） {#how-to-obtain-endpoint-and-quota-applicable-for-doris-217-and-later}

1. データ転送サービスの専用リソースグループを使用する場合

    [ドキュメント](https://help.aliyun.com/zh/maxcompute/user-guide/purchase-and-use-exclusive-resource-groups-for-dts)の「データ転送サービスの専用リソースグループの使用」章にある「2. 権限付与」セクションを参照し、該当する権限を有効にしてください。「クォータ管理」の一覧で該当する `QuotaName` を確認してコピーし、`"mc.quota" = "QuotaName"` と指定します。MaxCompute へのアクセスには VPC とパブリックネットワークのいずれかを選べます。VPC では帯域幅が保証され、パブリックネットワークでは利用できる帯域幅が限られます。

2. 従量課金制を使用する場合

    [ドキュメント](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1)の「Open Storage の使用（従量課金制）」セクションを参照し、Open Storage（Storage API）を有効にして、AK と SK に対応するユーザーに権限を付与してください。この場合、`mc.quota` のデフォルト値は `pay-as-you-go` なので、明示的に指定する必要はありません。従量課金制の場合、MaxCompute には VPC 経由でのみアクセスでき、パブリックネットワーク経由ではアクセスできません。パブリックネットワーク経由でアクセスできるのは、前払いユーザーのみです。

3. `mc.endpoint` は、[Alibaba Cloud のエンドポイントのドキュメント](https://help.aliyun.com/zh/maxcompute/user-guide/endpoints)にある「リージョン別エンドポイント一覧」に従って設定します。

    VPC 経由でアクセスする場合は、「リージョン別エンドポイント一覧（Alibaba Cloud VPC 接続方式）」の「VPC ネットワークエンドポイント」列を参照して `mc.endpoint` を設定する必要があります。パブリックネットワーク経由でアクセスする場合は、「リージョン別エンドポイント一覧（Alibaba Cloud クラシックネットワーク接続方式）」の「クラシックネットワークエンドポイント」列か、「リージョン別エンドポイント一覧（外部ネットワーク接続方式）」の「外部ネットワークエンドポイント」列から選んで `mc.endpoint` を設定できます。

### カスタムサービスアドレス（Doris 2.1.7 より前のバージョンに適用） {#custom-service-address-applicable-for-versions-before-doris-217}

Doris 2.1.7 より前のバージョンでは、MaxCompute との通信に Tunnel SDK を使用するため、次の二つのエンドポイントプロパティが必要です。

* `mc.odps_endpoint` は、MaxCompute のメタデータ（データベースとテーブルの情報）の取得に使用する MaxCompute エンドポイントです。

* `mc.tunnel_endpoint` は、MaxCompute のデータの読み取りに使用する Tunnel エンドポイントです。

デフォルトでは、MaxCompute カタログは `mc.region` と `mc.public_access` に基づいてエンドポイントを生成します。

生成される形式は次のとおりです。

| `mc.public_access` | `mc.odps_endpoint` | `mc.tunnel_endpoint` |
| --- | --- | --- |
| `false` | `http://service.{mc.region}.maxcompute.aliyun-inc.com/api` | `http://dt.{mc.region}.maxcompute.aliyun-inc.com` |
| `true` | `http://service.{mc.region}.maxcompute.aliyun.com/api` | `http://dt.{mc.region}.maxcompute.aliyun.com` |

`mc.odps_endpoint` と `mc.tunnel_endpoint` を個別に指定してサービスアドレスをカスタマイズすることもできます。これは、プライベート環境にデプロイされた MaxCompute に適しています。

MaxCompute エンドポイントと Tunnel エンドポイントの設定方法は、[リージョンとネットワーク接続方式ごとのエンドポイント](https://help.aliyun.com/zh/maxcompute/user-guide/endpoints)を参照してください。

### リソース使用量の制御 {#resource-usage-control}

セッション変数 `parallel_pipeline_task_num` でクエリの並列度を調整し、`max_file_scanners_concurrency` で外部テーブルのスキャンの同時実行数を制限します。`num_scanner_threads` は 4.x のセッション変数ではありません。[テーブル単位の実際のリクエスト同時実行数](https://help.aliyun.com/zh/maxcompute/user-guide/data-transfer-service-quota-manage?spm=a2c4g.11186623.help-menu-search-27797.d_2)は、処理に参加する BE、実行プラン、利用可能なスプリット、スキャンのスケジューリングにも左右されます。固定値の積でサービスのリクエストクォータの厳密な上限が決まるわけではありません。複数のクエリにまたがる負荷を制御するには、[Workload Group のクエリキューイング](../../admin-manual/workload-management/concurrency-control-and-queuing)も使用してください。

注意事項

1. この方法で制御できるのは、単一のクエリ内で単一のテーブルに対する同時リクエスト数だけです。複数の SQL ステートメントにまたがるリソース使用量は制御できません。

2. 同時実行数を減らすと、クエリの実行時間が長くなります。

### 書き込みのベストプラクティス {#write-best-practices}

- 可能な限り、`INSERT INTO mc_tbl PARTITION(ds='20250201')` のように書き込み先のパーティションを指定することを推奨します。パーティションを指定しない場合、MaxCompute Storage API の制約により、パーティションごとのデータを順番に書き込む必要があります。そのため、実行プランではパーティション列を基準にデータをソートします。データ量が多いと多くのメモリを消費し、書き込みが失敗することがあります。

- パーティションを指定せずに書き込む場合は、`SET enable_strict_consistency_dml = false` を設定しないでください。これによりソートノードが強制的に削除され、パーティションデータが順不同で書き込まれるため、最終的に MaxCompute からエラーが返されます。

- `LIMIT` 句を追加しないでください。`LIMIT` 句を追加すると、Doris は書き込む行数を保証するため、単一のスレッドだけで書き込みます。小規模なテストには使えますが、`LIMIT` の値が大きいと書き込み性能が低下します。

### 書き込みエラー（`Data invalid: ODPS-0020041:StringOutOfMaxLength`） {#write-error-data-invalid-odps-0020041stringoutofmaxlength}

`mc.max_field_size_bytes` の説明を参照してください。
