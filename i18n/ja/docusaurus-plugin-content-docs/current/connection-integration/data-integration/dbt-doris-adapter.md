---
{
    "title": "dbt アダプター",
    "sidebar_label": "dbt アダプター",
    "language": "ja",
    "description": "dbt-for-apache-doris 1.1.1 をインストールし、モデル、External Catalog のソース、Iceberg のターゲット、非同期マテリアライズドビューを設定します。",
    "keywords": [
        "Apache Doris dbt",
        "dbt Doris アダプター",
        "dbt-for-apache-doris",
        "dbt Doris プロファイル",
        "Doris データ変換",
        "Doris インクリメンタルモデル",
        "Doris insert_overwrite",
        "Doris microbatch",
        "Doris ソースの鮮度",
        "Doris 非同期マテリアライズドビュー",
        "dbt External Catalog",
        "dbt debug 接続エラー"
    ]
}
---

<!-- Knowledge Type: Integration Guide / Capability Definition -->
<!-- Use Case: Apache Doris data transformation with dbt / ELT modeling -->

[dbt](https://docs.getdbt.com/docs/introduction) は、ELT（抽出、データロード、変換）ワークフローの変換工程を管理します。`dbt-for-apache-doris` アダプターは dbt モデルを Doris SQL にコンパイルし、Doris Frontend（FE）の MySQL クエリポートを通じて、テーブルの作成、変換、テスト、ドキュメント生成を実行します。

ソースデータには、Internal Catalog のテーブルまたは設定済みの External Catalog を通じて、あらかじめ Doris からクエリを実行できる必要があります。アダプターはデータを変換します。ソースデータの取り込みや同期は行いません。

:::caution

`dbt-for-apache-doris` は VeloDB が提供・保守しています。Apache Doris プロジェクトには含まれず、Apache Doris コミュニティによるリリースや推奨もありません。本番環境で使用する前に、アダプターを評価し、パッケージとリリース情報の完全性を確認したうえで、サードパーティープロジェクトのライセンスに従ってください。アダプターの問題は、[`dbt-for-apache-doris` プロジェクト](https://github.com/velodb-dev/dbt-for-apache-doris/issues)に報告してください。

:::

<!-- Knowledge Type: Version Requirements / Environment Requirements / Released Versions -->
<!-- Use Case: Pre-installation version check / Environment preparation / Release lookup -->

## 環境要件 {#environment-requirements}

| コンポーネント | 要件 |
| --- | --- |
| Python | 3.10 以降 |
| dbt Core | 1.12.x（アダプターとともにインストール） |

## リリース済みバージョン {#released-versions}

| バージョン |
| --- |
| [1.1.1](https://github.com/velodb-dev/dbt-for-apache-doris/releases/tag/v1.1.1) |
| [1.1.0](https://github.com/velodb-dev/dbt-for-apache-doris/releases/tag/v1.1.0) |

<!-- Knowledge Type: Operational Steps -->
<!-- Use Case: Adapter installation / Installation verification -->

## インストール {#installation}

以下のコマンドでは、公開済みの [`v1.1.1` リリース](https://github.com/velodb-dev/dbt-for-apache-doris/releases/tag/v1.1.1)をインストール例として使用します。別のリリースをインストールする場合は、`pip` の要件指定に含まれるバージョンを置き換えてください。

分離された Python 環境で、PyPI からアダプターをインストールします。

```shell
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install "dbt-for-apache-doris==1.1.1"
dbt --version
```

Windows PowerShell では、以下のコマンドを実行します。

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install "dbt-for-apache-doris==1.1.1"
dbt --version
```

この例では、`Plugins` セクション（`dbt --version` の出力）に `doris: 1.1.1` が表示されます。dbt Core と MySQL Connector/Python は依存パッケージとしてインストールされます。

<!-- Knowledge Type: Operational Steps / Minimal Example -->
<!-- Use Case: Connect dbt to Doris / Validate an end-to-end model build -->

## 接続の設定 {#configure-the-connection}

dbt プロジェクトを作成します。

```shell
dbt init doris_demo
cd doris_demo
```

`~/.dbt/profiles.yml` に Doris の出力設定を追加します。認証情報はバージョン管理の対象外にしてください。この例では、環境変数からパスワードを読み取ります。

```yaml
doris_demo:
  target: dev
  outputs:
    dev:
      type: doris
      host: 127.0.0.1
      port: 9030
      username: dbt_user
      password: "{{ env_var('DORIS_PASSWORD') }}"
      schema: analytics
      threads: 4
```

| 設定 | 推奨値 | 動作 |
| --- | --- | --- |
| `type` | `doris` を指定する必要があります | Doris アダプターを選択します |
| `host` | Doris FE のアドレスを明示的に指定 | 省略すると、内部の認証情報設定では `127.0.0.1` が使われます。`dbt init` の入力にデフォルト値はありません |
| `port` | 通常は `9030` | 省略すると `9030` が使われます。ここには FE のクエリポートを指定します。HTTP ポートは使用しません |
| `username` | 専用の Doris ユーザーを明示的に指定 | 省略すると、内部の認証情報設定では `root` が使われます。`dbt init` の入力にデフォルト値はありません |
| `password` | 環境変数から読み取る | デフォルトは空文字列です |
| `schema` | ターゲットの Doris データベースを指定 | `dbt init` のプロンプトのデフォルト値は `dbt` です。内部の認証情報設定のデフォルト値は `None` です |
| `threads` | FE の処理能力とワークロードに応じて設定 | `dbt init` のプロンプトのデフォルト値は `1` です |
| `database` | Internal Catalog では省略し、外部ターゲットでは既存の Doris Catalog を指定 | v1.1.1 では Doris Catalog に対応します |

v1.1.1 では、dbt の `database.schema.identifier` は Doris の `catalog.database.table` に対応します。Internal Catalog の場合は `database` を省略し、`schema` に Doris データベースを指定します。外部ターゲットの場合は、`database` に既存の Doris Catalog を、`schema` にその Catalog 内のデータベースを指定します。ターゲットのデータベースが存在せず、Catalog がデータベースの作成に対応している場合、アダプターは作成を試みることができます。dbt の実行アカウントには、ソースの読み取りと、ターゲットオブジェクトの作成、変更、削除、書き込みの権限が必要です。External Catalog への書き込み可否は、Doris コネクターにも依存します。

`dbt_project.yml` が同じプロファイルを参照していることを確認します。

```yaml
name: doris_demo
version: "1.0.0"
config-version: 2
profile: doris_demo

model-paths: ["models"]

models:
  doris_demo:
    +materialized: view
```

macOS または Linux では、以下のコマンドで接続を検証します。

```shell
export DORIS_PASSWORD='your_password'
dbt debug
```

Windows PowerShell では、以下のコマンドを実行します。

```powershell
$env:DORIS_PASSWORD = 'your_password'
dbt debug
```

<!-- Knowledge Type: Operational Steps / Minimal Example -->
<!-- Use Case: Validate an end-to-end model build -->

## 最初のモデルの構築 {#build-the-first-model}

以下の SQL で、この例に使うソーステーブルを作成します。レプリカ数に `1` が適しているのは、BE が一台の開発用クラスターに限ります。

```sql
CREATE DATABASE IF NOT EXISTS raw;

CREATE TABLE IF NOT EXISTS raw.orders (
    order_id BIGINT,
    customer_id BIGINT,
    order_time DATETIME,
    amount DECIMAL(18, 2),
    status VARCHAR(20),
    updated_at DATETIME,
    is_valid BOOLEAN
)
DUPLICATE KEY(order_id)
DISTRIBUTED BY HASH(order_id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO raw.orders VALUES
    (1, 101, '2026-08-01 10:00:00', 20.00, 'PAID', '2026-08-01 10:05:00', true),
    (2, 102, '2026-08-01 11:00:00', 35.00, 'PAID', '2026-08-01 11:05:00', true);
```

`models/sources.yml` にソースを宣言します。

```yaml
version: 2

sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
```

`models/fct_daily_sales.sql` を作成します。

```sql
{{
  config(
    materialized='table',
    duplicate_key=['order_date'],
    distributed_by=['order_date'],
    buckets=1,
    properties={'replication_num': '1'}
  )
}}

select
    cast(order_time as date) as order_date,
    sum(amount) as sales_amount
from {{ source('raw', 'orders') }}
group by cast(order_time as date)
```

`models/schema.yml` にデータテストを追加します。

```yaml
version: 2

models:
  - name: fct_daily_sales
    description: Daily sales summary
    columns:
      - name: order_date
        description: Order date
        data_tests:
          - not_null
          - unique
      - name: sales_amount
        description: Daily sales amount
        data_tests:
          - not_null
```

モデルとテストを実行します。

```shell
dbt build --select fct_daily_sales
```

ビルドが成功すると、`analytics.fct_daily_sales` が作成されます。本番環境のレプリカ数とバケット数は、クラスターの構成に合わせて設定してください。

ソースが別の Doris データベースにある場合は、`schema` を直接指定することを推奨します。

```yaml
sources:
  - name: finance
    schema: finance_raw
    tables:
      - name: payments
```

v1.1.1 では、ソースの `database` は Doris Catalog の名前を指定します。Internal Catalog 内の別のデータベースから読み取るには、上記のように `schema` のみを設定します。v1.1.0 で別のデータベースにあるソースを参照するために `database: finance_raw` を使っていたプロジェクトでは、アップグレード前にその値を `schema` に移す必要があります。

## v1.1.1 での External Catalog {#external-catalogs-in-v111}

アダプターは、External Catalog にあるソースを読み取り、`dbt docs generate` 用にテーブルと列を検出できます。まず Doris で Catalog を作成し、その名前をソースの `database` フィールドに指定します。

```yaml
sources:
  - name: lakehouse
    database: hive_catalog
    schema: ods
    tables:
      - name: orders
```

`{{ source('lakehouse', 'orders') }}` は `hive_catalog.ods.orders` に解決されます。`schema` フィールドには、その Catalog 内のデータベース名を指定します。アダプターは Catalog 名で修飾したリレーション名に対応しています。Doris が実行できる DDL や書き込み操作は、各 Catalog コネクターによって決まります。

Iceberg のターゲットを作成するには、まず[書き込み可能な Iceberg Catalog を設定](../../lakehouse/catalogs/iceberg-catalog)します。既存のプロファイルの出力設定に、以下のフィールドを設定します。

```yaml
database: iceberg_catalog
schema: analytics
```

`models/iceberg_sample.sql` を作成します。

```sql
{{ config(materialized='table', engine='iceberg') }}

select cast(1 as int) as id
```

明示的に `INT` にキャストすることで、Iceberg の列型として使えない `TINYINT` に推論されるのを防ぎます。

`dbt run --select iceberg_sample` を実行すると、`iceberg_catalog.analytics.iceberg_sample` が作成されます。Catalog は作成済みでなければなりません。そのデータベースは作成済みか dbt で作成可能である必要があり、ターゲットは書き込み可能でなければなりません。`engine='iceberg'` を指定すると、エンジン句が明示的に出力されます。`engine` を省略すると、Doris がターゲットの Catalog からエンジンを推論します。Catalog に基づく推論は Doris 4.1.3 で検証済みです。それ以前の Doris リリースでは、エンジンの明示指定が必要な場合があります。

| Iceberg のターゲット | v1.1.1 での動作 |
| --- | --- |
| `table` | Iceberg テーブルを作成します。再実行時はバックアップと名前変更でテーブルを置き換えます |
| `incremental` | 後述の `append`、`merge`、`insert_overwrite`、`microbatch` に対応します |
| シードとスナップショット | 両方に対応します。スナップショットの公開とシードの全件更新には、バックアップと名前変更を使います。通常の再ロードでは、パーティションのないテーブルには INSERT OVERWRITE を、パーティションのあるテーブルにはネイティブの MERGE を使います。ネイティブの MERGE には V2+ が必要です。V1 のパーティション付きシードには `dbt seed --full-refresh` を使用してください |
| `view` と `materialized_view` | ターゲットは Internal Catalog に置く必要があります。Internal Catalog のビューとマテリアライズドビューから、External Catalog のソースに対してクエリを実行できます |

Iceberg の `merge`、`microbatch`、パーティション付きシードの再ロードには、Iceberg のネイティブ `MERGE INTO` に対応する Doris リリースと、Iceberg V2 以降のテーブルが必要です。これらの処理は Doris 4.1.3 で検証済みです。[Doris のドキュメントでは、Iceberg MERGE は 4.1.0 から実験的機能とされています](../../lakehouse/catalogs/iceberg-catalog#merge-into)。外部テーブルの置き換えはアトミックではありません。名前変更の間は対象のテーブル名を一時的に利用できず、失敗すると古いテーブルがバックアップ名で残ることがあります。本番環境で使用する前に、分離されたテストプロジェクトで Doris リリース、Catalog コネクター、復旧手順を検証してください。

アダプターは、テーブル、ビュー、インクリメンタルモデル、マテリアライズドビューのターゲットへの書き込み前に、モデルまたは列の `constraints` 宣言を拒否します。モデルコントラクトでは引き続き列名と型を検査します。書き込み後にデータを検証するには、`data_tests` の `not_null` などを使用してください。これらのテストで、データベースが強制する制約は作成されません。

[実行可能な五つの Doris デモ](https://github.com/velodb-dev/dbt-for-apache-doris/tree/3fb9cc75f9dcdd756b472847728bbdf42fb3b128/examples/doris-demos)では、モデル、テスト、別のデータベースにあるソース、インクリメンタル処理、スナップショット、非同期マテリアライズドビューを扱います。デモのセットアップでは、デフォルトで `dbt-for-apache-doris==1.1.1` を使用します。

<!-- Knowledge Type: Capability Reference / Configuration Parameters / Architecture Decision -->
<!-- Use Case: Materialization selection / Incremental processing / Materialized views -->

## マテリアライゼーション {#materializations}

`dbt-for-apache-doris` は、主に以下のマテリアライゼーションに対応しています。

| マテリアライゼーション | Doris のオブジェクトまたは動作 | 用途 |
| --- | --- | --- |
| `view` | Internal Catalog の Doris ビュー | 常に最新のソースデータを読み取る軽量な変換 |
| `table` | 全体を再構築する Internal Catalog の Duplicate Key テーブル、または書き込み可能な Iceberg テーブル | 結果の規模が限られており、安定したクエリ性能が必要な処理 |
| `incremental` | 戦略に応じてデータを追加、アップサート、または上書き | 大規模テーブルのインクリメンタル処理 |
| `materialized_view` | Internal Catalog の Doris 非同期マテリアライズドビュー | Doris が管理する更新と、透過的なクエリ書き換え |
| `ephemeral` | 下流モデル内の CTE にコンパイル | Doris オブジェクトを作成せずに SQL を再利用 |

シードとスナップショットでも Doris テーブルを作成できます。現時点でアダプターにはカスタムの `partition` マテリアライゼーションが含まれていません。パーティションを置き換えるには、インクリメンタルモデルで `insert_overwrite` を使用します。以下の例では、BE が一台の開発用クラスターでも実行できるように `replication_num=1` を指定しています。実際の本番環境では、構成に適したレプリカ数を設定してください。

### ビュー {#view}

```sql
{{ config(materialized='view') }}

select order_id, customer_id, amount
from {{ source('raw', 'orders') }}
where status = 'PAID'
```

実行のたびにビューの定義が更新されます。ビュー自体にデータは格納されません。クエリのコストは、ビューの SQL と下流のクエリによって決まります。

### テーブル {#table}

```sql
{{
  config(
    materialized='table',
    duplicate_key=['event_date', 'event_id'],
    partition_by=['event_date'],
    partition_type='RANGE',
    partition_by_init=[
      "PARTITION p_before_202608 VALUES LESS THAN ('2026-08-01')",
      "PARTITION p202608 VALUES LESS THAN ('2026-09-01')",
      "PARTITION pmax VALUES LESS THAN (MAXVALUE)"
    ],
    distributed_by=['event_id'],
    buckets=16,
    properties={'replication_num': '1'}
  )
}}

select
    cast(order_time as date) as event_date,
    order_id as event_id,
    status as event_type
from {{ source('raw', 'orders') }}
```

Internal Catalog のターゲットでは、`table` マテリアライゼーションで Duplicate Key テーブルを作成し、以降の実行ではテーブル全体を置き換えます。Iceberg のターゲットでは、Doris の OLAP キーやデフォルトの分散設定は使いません。テーブルモデルでは、テーブル作成時に以下の設定を指定できます。

| 設定 | 型とデフォルト値 | 説明 |
| --- | --- | --- |
| `duplicate_key` | 文字列またはリスト。省略可能 | Duplicate Key の列 |
| `partition_by` | 文字列またはリスト。省略可能 | パーティション列 |
| `partition_type` | `RANGE` または `LIST`。デフォルトは `RANGE` | `partition_by` とともに使うパーティション方式 |
| `partition_by_init` | 文字列のリスト。省略可能 | テーブル作成時に `partition_by` とともに使う Doris のパーティション定義 |
| `distributed_by` | 文字列またはリスト。省略可能 | ハッシュ分散に使う列 |
| `buckets` | 正の整数。ハッシュ分散の句が出力される場合のデフォルトは `10` | ハッシュバケット数。`distributed_by` を指定した場合にのみ使用 |
| `replication_num` | 正の整数または数値を表す文字列。省略可能 | レプリカ数。最上位の設定が `properties` 内の同じキーより優先されます |
| `properties` | 辞書。省略可能 | Doris の `PROPERTIES` に出力するキーと値の組 |

Duplicate Key の列、パーティション列、分散列は、モデルの出力に含まれ、Doris のテーブル作成ルールに従っている必要があります。アダプターは `partition_by_init` と `properties` を `CREATE TABLE` 文に出力します。パーティション定義、プロパティ名、値は Doris が検証します。`duplicate_key` や `distributed_by` などの OLAP 固有のオプションは、Iceberg のターゲットには適しません。通常の `table` モデルでは、現時点で Aggregate Key や単独の Unique Key は設定できません。Unique Key でアップサートするには、インクリメンタルモデルで `merge` を使います。

### インクリメンタル {#incremental}

`append`、`merge`、`insert_overwrite` を使うインクリメンタルモデルは、以下の二つの要素で構成されます。

- モデルの SQL は、通常 `is_incremental()` を使って、今回の実行で返すソース行を決定します。
- `incremental_strategy` は、アダプターがそのバッチをターゲットに書き込む方法を決定します。

マイクロバッチでは、このフィルタリング方式は使いません。dbt Core がバッチのコンテキストと上流リソースに設定された `event_time` に基づいて、時刻フィルターを挿入します。

| 戦略 | Doris のターゲットと動作 | 主な要件 |
| --- | --- | --- |
| `append` | OLAP の Duplicate Key テーブル、または書き込み可能な Iceberg テーブルに `INSERT INTO` を実行 | `unique_key` を設定しないでください |
| `merge` | OLAP の Unique Key テーブルには、行全体を `INSERT INTO` でアップサート。Iceberg にはネイティブの `MERGE INTO` を実行 | `unique_key` が必要です。Iceberg にはネイティブの MERGE への対応と V2+ のテーブルも必要です |
| `insert_overwrite` | OLAP ではテーブル全体、名前を指定したパーティション、または動的に選ばれたパーティションを上書き。Iceberg ではテーブル全体、または動的もしくは静的に指定したパーティションを上書き | `unique_key` は指定できません。Iceberg の静的な対象範囲には列と値のマッピングを使用します |
| `microbatch` | OLAP では厳密に該当する RANGE パーティションを上書き。Iceberg ではネイティブの MERGE で一つの UTC ウィンドウを置き換え | `event_time`、`batch_size`、`begin` を設定します。Iceberg にはネイティブの MERGE への対応と V2+ が必要です |

戦略を指定しない場合、`unique_key` が設定されていれば `merge` が、設定されていなければ `append` が使われます。アダプターは `on_schema_change` の四つのモードすべてに対応しています。対応するモードは `ignore`、`fail`、`append_new_columns`、`sync_all_columns` です。

`delete+insert` と `delete_insert` は拒否されます。Doris の Unique Key によるアップサートには `merge` を使ってください。OLAP ターゲットでは、`merge` は Doris の Unique Key の動作に従い、行全体を `INSERT INTO` で書き込みます。Iceberg ターゲットでは、ネイティブの `MERGE INTO` を生成し、ソースキーの重複を検出すると書き込み前に拒否します。各バッチで、同じ `unique_key` の値に対応する行は最大一行です。Sequence Column を使うには、`function_column.sequence_col` で指定する可視列を `properties` に設定し、引き続き `merge` を使います。単独の `sequence_col` 設定と、`function_column.sequence_type` を隠し列 `__DORIS_SEQUENCE_COL__` と組み合わせる方法には、現時点で対応していません。

以下の例では、`order_id` をキーとして行全体をアップサートします。

```sql
{{
  config(
    materialized='incremental',
    incremental_strategy='merge',
    unique_key=['order_id'],
    distributed_by=['order_id'],
    buckets=16,
    properties={'replication_num': '1'},
    on_schema_change='append_new_columns'
  )
}}

select
    order_id,
    customer_id,
    amount,
    updated_at
from {{ source('raw', 'orders') }}

{% if is_incremental() %}
where updated_at >= (
    select coalesce(max(updated_at), '1970-01-01 00:00:00')
    from {{ this }}
)
{% endif %}
```

Internal Catalog にある Doris のパーティションを名前で指定して上書きするには、以下のように設定します。

```sql
{{
  config(
    materialized='incremental',
    incremental_strategy='insert_overwrite',
    duplicate_key=['event_date', 'event_id'],
    partition_by=['event_date'],
    partition_type='RANGE',
    partition_by_init=[
      "PARTITION p_before_202607 VALUES LESS THAN ('2026-07-01')",
      "PARTITION p202607 VALUES LESS THAN ('2026-08-01')",
      "PARTITION p202608 VALUES LESS THAN ('2026-09-01')",
      "PARTITION pmax VALUES LESS THAN (MAXVALUE)"
    ],
    overwrite_partitions=['p202607', 'p202608'],
    distributed_by=['event_id'],
    buckets=16,
    properties={'replication_num': '1'}
  )
}}

select event_date, event_id, event_type
from (
    select
        cast(order_time as date) as event_date,
        order_id as event_id,
        status as event_type,
        order_time
    from {{ source('raw', 'orders') }}
) events

{% if is_incremental() %}
where order_time >= '2026-07-01'
  and order_time < '2026-09-01'
{% endif %}
```

初回の実行では CTAS でターゲットを作成します。`INSERT OVERWRITE` は実行されません。このため、この例では `partition_by_init` を使って必要なターゲットパーティションをすべて作成します。ターゲットの作成後は、`overwrite_partitions` で上書き範囲を制御します。

- 省略すると、テーブル全体を上書きします。
- パーティション名のリストを指定すると、指定したパーティションのみを上書きします。
- `'*'` を指定すると、バッチのデータが含まれるパーティションを Doris が動的に上書きします。

OLAP の動的な上書きでは、空のバッチから消去対象のパーティションを特定できません。ソースバッチが空の場合にもターゲットデータを消去するには、パーティション名を指定してください。

Iceberg ターゲットでは、`overwrite_partitions` を省略すると、パーティション付きテーブルにネイティブの動的上書きが適用されます。一つの静的な範囲を置き換えるには、`overwrite_partitions={'dt': '2025-01-25'}` のように、空でない列と値のマッピングを指定します。モデルは、その範囲のすべての行を返す必要があります。パーティションのないターゲットでは、モデルは置き換え後の全データを返す必要があります。結果が空の場合はテーブルが空になります。静的な範囲についても、結果が空の場合はその範囲のデータが消去されます。`NULL` を含むマッピングではネイティブの MERGE を使うため、Iceberg V2+ が必要です。

### マイクロバッチ {#microbatch}

`microbatch` は dbt Core のバッチコンテキストを使います。以下の例では、Internal Catalog の OLAP テーブルをターゲットとし、各 UTC ウィンドウに厳密に対応する一つの RANGE パーティションを上書きします。直接参照する各上流リソースとターゲットモデルに `event_time` フィールドを設定します。先ほど最初のモデルの例で作成した `raw.orders` ソースについては、既存のテーブル宣言に以下の設定を追加します。

```yaml
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
        config:
          event_time: order_time
```

```sql
{{
  config(
    materialized='incremental',
    incremental_strategy='microbatch',
    event_time='event_time',
    batch_size='day',
    begin=modules.datetime.datetime(2026, 8, 1, 0, 0, 0),
    duplicate_key=['event_id', 'event_time'],
    partition_by=['event_time'],
    partition_type='RANGE',
    distributed_by=['event_id'],
    buckets=16,
    properties={'replication_num': '1'}
  )
}}

select
    order_id as event_id,
    order_time as event_time,
    status as event_type
from {{ source('raw', 'orders') }}
```

Internal Catalog の OLAP ターゲットでは、`event_time` は引用符で囲まない列名であり、`partition_by` と同じ単一の列を参照する必要があります。`batch_size` は `hour`、`day`、`month`、`year` に対応しています。ターゲットは Duplicate Key テーブルです。`duplicate_key` は Doris のテーブルキーを設定します。dbt の `unique_key` とは別の設定です。`unique_key`、`overwrite_partitions`、`partition_by_init` は設定しないでください。アダプターが現在のバッチからパーティション境界と上書き対象を決定します。上流の `ref()` または `source()` にも `event_time` が設定されていれば、dbt Core はその入力を現在のウィンドウに絞り込みます。マイクロバッチは順次実行され、空のバッチでも該当するパーティションを上書きするため、そのウィンドウから除かれた行は消去されます。

以下のプロパティを設定し、アダプターの検証に合格すれば、Internal Catalog のマイクロバッチで Doris の Dynamic Partition も使用できます。

- `dynamic_partition.enable='true'` を設定します。
- `dynamic_partition.time_unit` は `batch_size` と一致させ、`dynamic_partition.time_zone` は `UTC`、`Etc/UTC`、`+00:00` のいずれかに設定します。
- `dynamic_partition.create_history_partition='true'` を設定し、`dynamic_partition.start` または `dynamic_partition.history_partition_num` のいずれかを指定します。
- `dynamic_partition.prefix` には有効な識別子を、`dynamic_partition.end` には正の整数を指定します。
- 月単位のバッチで `dynamic_partition.start_day_of_month` を指定する場合は、`1` に設定します。

Doris では、Dynamic Partition テーブルの作成時に `dynamic_partition.buckets` にも正の値が必要です。このプロパティの検証は Doris が行います。保持期間は、`begin`、`lookback`、手動バックフィルの範囲をすべてカバーする必要があります。既存のターゲットでは、アダプターが検証する物理プロパティがモデルの設定と一致している必要があります。一致しない場合は設定を合わせるか、`--full-refresh` を実行してください。

:::caution

`append`、`merge`、パーティションを対象とする `insert_overwrite` では、アダプターはソースの新規行や変更行を自動検出しません。モデルの SQL は、処理対象のバッチを返す必要があります。テーブル全体を対象とする `insert_overwrite` では、ターゲットの全データを返す必要があります。各 `merge` バッチ内で `unique_key` の値は一意でなければなりません。マイクロバッチでは、`event_time` を設定した上流リソースに対して dbt Core がフィルターを適用するため、モデルで `is_incremental()` を使う必要はありません。キー、パーティション、物理レイアウトに互換性のない変更を加えた場合は、`dbt run --full-refresh` を実行してください。Iceberg のマイクロバッチでは、`unique_key`、`overwrite_partitions`（列と値のマッピングを含む）、`partition_by_init`、OLAP の Dynamic Partition プロパティを省略します。`partition_by` を指定する場合は、`partition_type='LIST'` を設定します。空の場合も含め、各 UTC ウィンドウはネイティブの MERGE で置き換えられます。

:::

### 非同期マテリアライズドビュー {#asynchronous-materialized-views}

dbt では標準の `materialized='materialized_view'` を設定します。アダプターはこれを、Doris の[非同期マテリアライズドビュー](../../query-acceleration/materialized-view/async-materialized-view/overview)で実装します。

:::note

このマテリアライゼーションの FE バージョン判定では、Doris 2.x のうち 2.1.5 以降、Doris 3.x のうち 3.0.0 を除くバージョン、Doris 4.x 以降、および `doris-0.0.0-<git-sha>` と報告される識別可能なソースビルドが許可されます。ソースビルドは開発時のテスト専用です。これらはコード上の受け入れ条件です。受け入れ対象のすべてのバージョンが互換性テストに合格したことを示すものではありません。

:::

```sql
{{
  config(
    materialized='materialized_view',
    build_mode='immediate',
    refresh_method='auto',
    refresh_trigger='manual',
    duplicate_key=['order_date'],
    distribution_type='hash',
    distributed_by=['order_date'],
    buckets=8,
    wait_for_refresh=true,
    properties={'replication_num': '1'}
  )
}}

select order_date, sales_amount
from {{ ref('fct_daily_sales') }}
```

| 設定 | デフォルト値 | 対応する値または形式 |
| --- | --- | --- |
| `build_mode` | `immediate` | `immediate`、`deferred` |
| `refresh_method` | `auto` | `auto` では Doris が更新範囲を決定し、`complete` ではすべてのパーティションを更新します |
| `refresh_trigger` | `manual` | `manual`、`schedule`、`commit` |
| `refresh_schedule` | - | `schedule` の場合は必須。正の `interval`、`minute/hour/day/week` のいずれかの単位、省略可能な `start_time` を含みます |
| `wait_for_refresh` | `true` | `BUILD IMMEDIATE` による初回ビルド、またはアダプターが送信した手動更新の完了を待つかどうか |
| `refresh_wait_timeout` | `300` | 更新タスクのタイムアウト（秒）。正の整数 |
| `refresh_poll_interval` | `1` | 更新タスクのポーリング間隔（秒）。タイムアウト以下の正の整数 |
| `duplicate_key` | - | 非同期マテリアライズドビューの Duplicate Key の列。文字列またはリスト |
| `partition_by` | - | Doris のパーティション列またはパーティション関数式を一つ指定。文字列または要素が一つのリスト |
| `distribution_type` | 自動選択 | `hash`（`distributed_by` を設定した場合）、それ以外は `random` |
| `distributed_by` | - | ハッシュ分散に使う列 |
| `buckets` | `auto` | 正の整数または `auto` |
| `replication_num` | - | レプリカ数を直接指定するための設定。`properties` 内の同じキーより優先されます |
| `properties` | `{}` | Doris の非同期マテリアライズドビューのプロパティ |
| `on_configuration_change` | `apply` | `apply`、`continue`、`fail` |

`BUILD IMMEDIATE` は、定義の作成時または置き換え時に初回ビルドを開始します。アダプターは一時的な名前で新しい定義を作成し、デフォルトでは初回ビルドの完了を待ってからターゲット名で公開します。追加の `REFRESH MATERIALIZED VIEW` は送信しません。`BUILD DEFERRED` は初回ビルドを行わずに定義を作成します。

定義に変更がない場合、更新の動作は `refresh_trigger` のみで決まります。現時点で `refresh_on_run` という設定はありません。

- `manual` の場合、`REFRESH MATERIALIZED VIEW ... AUTO|COMPLETE` は、後続の `dbt run` でそのモデルが選択されたときに送信されます。デフォルトでは更新が成功するまで待機します。
- `schedule` と `commit` の場合、後続の dbt 実行からは更新リクエストを送信しません。Doris がスケジュールまたはベーステーブルへのコミットに応じて更新を開始します。

たとえば、日次スケジュールは以下のように設定します。

```sql
{{
  config(
    materialized='materialized_view',
    build_mode='deferred',
    refresh_method='auto',
    refresh_trigger='schedule',
    refresh_schedule={
      'interval': 1,
      'unit': 'day'
    },
    properties={'replication_num': '1'}
  )
}}

select order_date, sales_amount
from {{ ref('fct_daily_sales') }}
```

`wait_for_refresh=false` を設定すると、タスクのポーリングが無効になります。更新リクエストは送信されます。dbt の待機がタイムアウトしても、送信済みの Doris タスクはキャンセルされません。アダプターは、送信前後の Doris マテリアライズドビューのタスク ID を比較して、新しく送信されたタスクを特定します。そのため、同じターゲットに対する手動更新を並行して実行しないでください。

モデルの SQL または DDL 設定が変更された場合、デフォルトの `on_configuration_change=apply` では一時的な非同期マテリアライズドビューを構築し、既存の定義をアトミックに置き換えます。`continue` は手動更新を送信せずに既存の定義を使い続けます。`fail` は実行を停止します。`--full-refresh` を指定すると、定義が強制的に再デプロイされます。

<!-- Knowledge Type: Capability Reference / Configuration Parameters -->
<!-- Use Case: Seeds / Snapshots / Source freshness / Grants -->

## その他の dbt 機能 {#other-dbt-capabilities}

| 機能 | 対応内容 |
| --- | --- |
| シード | バージョン管理された小規模な CSV ファイルを `seeds/` に配置し、`dbt seed` を実行します。型推論、`column_types`、`ref` に対応しています |
| スナップショット | `check` または `timestamp` の戦略を `snapshots/` で定義し、`dbt snapshot` を実行します。ハードデリートとスキーマの変更に対応しています。Internal Catalog ではアトミックに置き換えます。Iceberg ではバックアップと名前変更を使います |
| データテスト | YAML で汎用テストを設定するか、`tests/` に単独テストを記述します。ephemeral と `store_failures` の処理に対応しています |
| ユニットテスト | モデルの YAML に行を直接記述するか CSV のフィクスチャを用意し、`dbt test --select test_type:unit` を実行します |
| モデルコントラクト | `contract.enforced: true` を設定し、テーブル、ビュー、インクリメンタルモデルの列名と型を宣言します。`constraints` の宣言は拒否されます。データテストでデータベースの制約は作成されません |
| ドキュメントの永続化 | `persist_docs` を有効にすると、主要なリレーション型でリレーションと列のコメントを保存できます |
| ソースの鮮度 | `loaded_at_field` または `loaded_at_query` を `freshness` とともに設定し、`dbt source freshness` を実行します |
| 権限付与 | 標準の `grants` 設定を使って、Doris の `user` と `user@host` にテーブル権限を付与します。現時点でロールはプリンシパルとして指定できません |
| フック | `pre_hook` と `post_hook` でマテリアライゼーションの前後に Doris SQL を実行します。フックによる変更はトランザクションでロールバックできません |
| ドキュメントとリネージ | 説明を記述し、`dbt docs generate` を実行すると、Internal Catalog と External Catalog のリレーションおよび列のメタデータが生成されます。Internal Catalog の非同期マテリアライズドビューも対象です |

シードは、国コードやステータスの対応表など、バージョン管理する小規模なデータに適しています。大量の業務データの取り込みには適しません。大きなファイルには Doris Stream Load、Broker Load、または Doris Connector を使用してください。

スナップショットのソースでは、`unique_key` の値は `NULL` 以外で、各バッチ内で一意である必要があります。`timestamp` 戦略の場合、`updated_at` は `NULL` 以外で、そのキーの履歴上の現行バージョンより前の時刻は指定できません。

テーブルと列の説明を永続化するには、以下のように設定します。

```yaml
models:
  - name: fct_daily_sales
    description: Daily sales summary
    config:
      persist_docs:
        relation: true
        columns: true
    columns:
      - name: order_date
        description: Order date
      - name: sales_amount
        description: Daily sales amount
```

### ソースの鮮度 {#source-freshness}

ソースの鮮度評価では、タイムスタンプを明示的に指定する二つの方法が使えます。一般的なタイムスタンプ列を使う場合は、`loaded_at_field` を設定します。

```yaml
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
        config:
          loaded_at_field: updated_at
          freshness:
            warn_after: {count: 1, period: hour}
            error_after: {count: 2, period: hour}
```

鮮度判定用のタイムスタンプを求めるのにカスタム SQL や集約が必要な場合は、`loaded_at_query` を使用します。

```yaml
sources:
  - name: raw
    schema: raw
    tables:
      - name: orders
        config:
          loaded_at_query: |
            select max(updated_at)
            from {{ this }}
            where is_valid = 1
          freshness:
            warn_after: {count: 1, period: hour}
            error_after: {count: 2, period: hour}
```

`loaded_at_field` を使う場合は、`filter` を `freshness` の下に設定して、鮮度評価の対象行を絞り込めます。たとえば `filter: is_valid = 1` と指定します。`loaded_at_field` と `loaded_at_query` を同時に設定しないでください。現時点でアダプターは Doris のテーブルメタデータからデータロード時刻を推論しません。フィールドまたはクエリを明示的に指定してください。

アダプターは現在時刻として `utc_timestamp()` を使います。これは、タイムゾーン情報のない鮮度判定用のタイムスタンプを UTC として評価する dbt Core の慣例に沿っています。

### 権限付与 {#grants}

権限を宣言的に付与する場合は、Doris ユーザーをプリンシパルに指定します。

```yaml
models:
  doris_demo:
    +grants:
      select:
        - analyst
        - reporter@10.0.0.%
```

`@host` を含まない名前は `username@%` として扱われます。権限の対応は、`select` が `SELECT_PRIV`、`insert` が `LOAD_PRIV`、`alter` が `ALTER_PRIV`、`create` が `CREATE_PRIV`、`drop` が `DROP_PRIV`、`show_view` が `SHOW_VIEW_PRIV` です。現時点では Doris のロールを `grants` に指定できないため、個々のユーザーを指定してください。dbt の実行アカウントには、プリンシパルを確認し、ターゲットオブジェクトの権限を変更できる権限が必要です。

<!-- Knowledge Type: Command Reference -->
<!-- Use Case: dbt project development / Execution / Testing / Documentation generation -->

## よく使うコマンド {#common-commands}

| コマンド | 用途 |
| --- | --- |
| `dbt debug` | プロジェクト設定と Doris への接続を検証 |
| `dbt parse` | SQL を実行せずにプロジェクトを解析 |
| `dbt compile` | モデルをコンパイルし、生成された Doris SQL を確認 |
| `dbt run` | 選択したモデルを構築 |
| `dbt test` | データテストとユニットテストを実行 |
| `dbt build` | シード、モデル、スナップショット、テストを依存関係に従って実行 |
| `dbt seed` | シードの CSV ファイルからデータをロード |
| `dbt snapshot` | スナップショットを更新 |
| `dbt source freshness` | ソースの鮮度を評価 |
| `dbt docs generate` | カタログ、ドキュメント、リネージのメタデータを生成 |

以下は、よく使うセレクターの例です。

```shell
# Run one model
dbt run --select fct_daily_sales

# Run the model and all upstream dependencies
dbt build --select +fct_daily_sales

# Run the model and all downstream dependencies
dbt build --select fct_daily_sales+

# Fully rebuild an incremental model
dbt run --select fct_orders --full-refresh
```

<!-- Knowledge Type: Limitations / Architecture Decision -->
<!-- Use Case: Version evaluation / Production readiness review -->

## 現在の制限事項 {#current-limitations}

- 現時点でアダプターは、Aggregate Key テーブルのモデリングとセカンダリインデックスの設定に対応していません。
- External Catalog への書き込み動作は Doris コネクターに依存します。Catalogs V2 とコネクター固有の書き込み保証には対応していません。
- 現時点でアダプターは、SSL 設定、タイムアウトとリトライ、複数の FE 間のフェイルオーバー、サーバー側でのキャンセル、完全なクエリテレメトリーを実装していません。
- テーブル、ビュー、マテリアライズドビュー間で型を変更する場合、一部の切り替えでは正規の名前を短時間利用できなくなります。

<!-- Knowledge Type: Troubleshooting -->
<!-- Use Case: Connection errors / Catalog and database lookup -->

## トラブルシューティング {#troubleshooting}

### `dbt debug` で接続できない {#dbt-debug-cannot-connect}

`host` と `port` が接続可能な FE の MySQL クエリポートを指していることを確認し、ユーザー名、パスワード、ネットワークポリシーも確認してください。クエリポートのデフォルトは `9030` です。`8030` は通常、FE の HTTP ポートです。

### カタログまたはデータベースが見つからない {#catalog-or-database-cannot-be-found}

v1.1.1 では、プロファイルとソースの `database` の値は Doris Catalog を指定し、`schema` はその中のデータベースを指定します。Internal Catalog の場合は `database` を省略します。以前のプロジェクトでソースの `database` に Doris データベースを指定していた場合は、その値を `schema` に移してください。External Catalog が作成済みで、dbt の実行アカウントから参照できることを確認してください。
