---
{
    "title": "Metabase",
    "language": "ja",
    "description": "Doris ドライバーを使って Metabase を Apache Doris に接続し、データソースの設定、ダッシュボードの作成、カタログとパラメーター化 SQL の利用を行う方法を説明します。",
    "keywords": [
        "Metabase と Doris の接続",
        "Apache Doris 用 Metabase ドライバー",
        "Doris の可視化ダッシュボード",
        "Metabase の Doris データソース"
    ]
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Connect to Apache Doris in Metabase and build visualization dashboards -->

Metabase は、データ分析、データの可視化、インタラクティブなダッシュボード、データのドリルダウン、SQL クエリの編集、データのエクスポートに対応するオープンソースの BI ツールです。Metabase Apache Doris Driver を使うと、Apache Doris のデータベースやテーブルを Metabase のデータソースとして接続し、Doris の内部データや外部データに対してクエリを実行したり、可視化ダッシュボードを作成したりできます。

このドライバーは Metabase 向けの独立したコミュニティドライバーで、Metabase には組み込まれていません。

この記事では、利用シナリオごとに以下の操作を説明します。

| シナリオ | 目的 | 主な操作 |
|----------|----------|----------|
| Metabase 環境を準備する | Metabase で Apache Doris をデータソースとして認識できるようにする | Metabase をインストールした後、Doris ドライバーをダウンロードしてインストールする |
| Doris データソースを設定する | Metabase から Doris の `tpch` データベースに接続する | FE ノード、クエリポート、カタログ、データベース、ユーザー名、パスワードを入力する |
| データを可視化して分析する | 配送方法ごとの注文金額の推移を分析する | 質問を作成し、SQL を記述して折れ線グラフを設定し、ダッシュボードに保存する |
| 高度な機能を使う | 外部データソースにアクセスし、クエリの使い勝手を向上させる | カタログ、パラメーター化クエリ、パーティションプルーニング、マテリアライズドビュー、キャッシュを利用する |

## Metabase 環境を準備する {#prepare-the-metabase-environment}

### 前提条件 {#prerequisites}

設定を始める前に、以下の環境を準備してください。

| 項目 | 要件 |
|------|------|
| Metabase | Metabase `0.59.6.3` 以降をダウンロードしてインストールします。手順については、[Metabase のインストールドキュメント](https://www.metabase.com/docs/latest/installation-and-operation/installing-metabase)を参照してください |
| Java | Metabase の実行には Java 21 が必要です |
| Apache Doris | アクセス可能な Apache Doris クラスターを用意します |
| Doris ドライバー | [Metabase Doris Driver](https://github.com/velodb-dev/metabase-doris-driver/releases/tag/v1.0.0) をダウンロードします |

### ドライバーのダウンロードと検証 {#download-and-verify-the-driver}

:::caution
Metabase Doris Driver はサードパーティが提供、保守しています。Apache Doris プロジェクトの一部ではなく、Apache Doris コミュニティによるリリースや推奨も行われていません。本番環境で使用する前に、ドライバーを自分で評価し、ダウンロードしたファイルのチェックサムを検証したうえで、サードパーティプロジェクトのライセンスに従ってください。ドライバーに関する問題は、提供元のプロジェクトに報告してください。
:::

リリースの JAR ファイルと、そのチェックサムファイルをダウンロードします。

```bash
curl -LO https://github.com/velodb-dev/metabase-doris-driver/releases/download/v1.0.0/doris.metabase-driver-v1.0.0.jar
curl -LO https://github.com/velodb-dev/metabase-doris-driver/releases/download/v1.0.0/doris.metabase-driver-v1.0.0.jar.sha256
sha256sum -c doris.metabase-driver-v1.0.0.jar.sha256
```

想定される SHA-256 ダイジェストは以下のとおりです。

```text
b23e82f19a7f9226343e42566e1e192b6df7a0dfc48a73d2101fc74bfec243f3
```

### 通常のデプロイ環境にドライバーをインストールする {#install-the-driver-for-a-regular-deployment}

Metabase を通常の方法でデプロイした場合は、以下の手順で Doris ドライバーをインストールします。

1. 上記の手順に従い、ドライバーのリリースファイルをダウンロードして検証します。

2. Metabase のプラグインディレクトリがなければ、作成します。

    ```bash
    mkdir -p /path/to/metabase/plugins
    ```

3. リリースの JAR ファイルをプラグインディレクトリにコピーします。

    ```bash
    cp doris.metabase-driver-v1.0.0.jar /path/to/metabase/plugins/doris.metabase-driver.jar
    ```

4. Metabase サービスを再起動します。

5. Metabase の起動ログで `doris` ドライバーが登録されていることを確認します。**管理者設定** > **データベース** > **データベースを追加**で、データベースの種類として **Apache Doris** が表示されることを確認します。

### Docker のデプロイ環境にドライバーをインストールする {#install-the-driver-for-a-docker-deployment}

Docker で Metabase を起動する場合は、`doris.metabase-driver.jar` をマウントして起動することを推奨します。Docker コンテナ内のプラグインディレクトリは `/plugins/` です。

1. ドライバーのリリースファイルをダウンロードして検証します。

2. 前提条件を満たす Metabase イメージを使ってコンテナを起動します。

    ```bash
    docker run -d \
      -p 3000:3000 \
      --name metabase \
      -v "$(pwd)/doris.metabase-driver-v1.0.0.jar:/plugins/doris.metabase-driver.jar:ro" \
      metabase/metabase
    ```

## Doris データソースを設定する {#configure-the-doris-data-source}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenario: Add an Apache Doris database connection on the Metabase admin page -->

Metabase と `metabase-doris-driver` をインストールしたら、Metabase で Doris の `tpch` データベースに接続するデータソースを追加できます。

### 接続パラメーター {#connection-parameters}

Apache Doris に接続するには、以下の項目を設定します。

| パラメーター | 説明 | 例 |
|------|------|------|
| **表示名** | データソースの表示名 | Doris-TPCH |
| **ホスト** | Doris の FE ノードのアドレス | 127.0.0.1 |
| **ポート** | Doris のクエリポート（MySQL プロトコルのポート）。デフォルトは `9030` | 9030 |
| **カタログ** | カタログ名。任意で、デフォルトは `internal` | internal |
| **データベース（オプション）** | 選択したカタログ内のデータベース。任意で、空欄にすると、カタログ内で参照可能なすべてのデータベースが検出されます | tpch |
| **ユーザー名** | ユーザー名 | root |
| **パスワード** | パスワード | your_password |
| **SSL** | JDBC の TLS を有効にします。ドライバーは MariaDB の `sslMode=trust` を使用し、サーバー証明書やホスト名を検証しません | false |
| **同期対象に含めるスキーマ** | 任意。**データベース（オプション）**が空欄の場合に使用する、同期対象に含めるデータベースのカンマ区切りリスト | tpch |
| **同期対象から除外するスキーマ** | 任意。**データベース（オプション）**が空欄の場合に使用する、同期対象から除外するデータベースのカンマ区切りリスト。除外ルールは包含ルールより優先されます | information_schema |
| **JDBC 接続文字列の追加オプション** | その他の MariaDB JDBC URL パラメーター | connectTimeout=10000 |

利用するテーブルに応じて、カタログとデータベースの範囲を以下のように設定します。

- **内部テーブル**の場合は、**カタログ**を `internal` のままにし、`tpch` などのデータベースを入力します。
- **外部テーブル**の場合は、外部カタログと、そのカタログ内で参照可能なデータベースを入力します。
- **複数のデータベース**を対象にする場合は、**データベース（オプション）**を空欄にします。ドライバーは設定したアカウントで参照可能なデータベースを検出し、同期対象に含めるリストと除外するリストを適用してから、対象のテーブルを一覧表示します。

**データベース（オプション）**が空欄の場合、ドライバーはデフォルトで `information_schema`、`__internal_schema`、`mysql` を除外します。包含ルールと除外ルールは大文字と小文字を区別せずに照合します。同じデータベースが両方のリストにある場合は、除外ルールが優先されます。**データベース（オプション）**を明示的に指定すると、同期対象はそのデータベースに限定され、包含と除外の設定は同期範囲に影響しません。

### 設定手順 {#configuration-steps}

1. Metabase を起動し、ログインします。

2. 右上の歯車アイコンをクリックし、**管理者設定**を選択します。

![Metabase の管理者設定](/images/next/connection-integration/data-integration/metabase/metabase-01.png)

3. 左側のメニューから**データベース**を選択し、右上の**データベースを追加**ボタンをクリックします。

![データベースを追加](/images/next/connection-integration/data-integration/metabase/metabase-02.png)

4. **データベースの種類**のドロップダウンで **Apache Doris** を選択します。

![Apache Doris を選択](/images/next/connection-integration/data-integration/metabase/metabase-03.png)

5. 接続情報を入力します。

    | パラメーター | 設定例 |
    |------|--------|
    | **表示名** | Doris-TPCH |
    | **ホスト** | 127.0.0.1 |
    | **ポート** | 9030 |
    | **カタログ** | internal |
    | **データベース（オプション）** | tpch |
    | **ユーザー名** | admin |
    | **パスワード** | ****** |

![接続情報を入力](/images/next/connection-integration/data-integration/metabase/metabase-04.png)

6. **保存**をクリックして設定を保存します。

7. Metabase は接続をテストし、データベースのメタデータの同期を開始します。接続に成功すると、その旨のメッセージが表示されます。

![接続成功](/images/next/connection-integration/data-integration/metabase/metabase-05.png)

データソースの設定が完了したら、Metabase でデータを可視化できます。

## 可視化ダッシュボードを作成する {#build-a-visualization-dashboard}

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Use Doris TPC-H data to create a Question and a Dashboard in Metabase -->

この例では、TPC-H データをデータソースとして使用します。Doris で TPC-H データソースを構築する方法については、[Doris の TPC-H ベンチマークドキュメント](../../lakehouse/best-practices/tpch.md)を参照してください。

コスト分析のために、配送方法ごとの注文金額が時間とともにどのように増加するかを調べるとします。以下の手順で可視化を設定できます。

### 質問を作成する {#create-a-question}

1. ホームページの右上にある**新規 +** ボタンをクリックし、**質問**を選択します。

![新しい質問を作成](/images/next/connection-integration/data-integration/metabase/metabase-06.png)

2. データソースを選択します。

    | パラメーター | 設定例 |
    |------|--------|
    | **データベース** | Doris TPCH |
    | **テーブル** | lineitem |

![テーブルを選択](/images/next/connection-integration/data-integration/metabase/metabase-07.png)

### SQL でカスタム指標を作成する {#build-a-custom-metric-with-sql}

売上を計算するには、カスタム SQL 式を使用します。

1. 右上の **SQL を表示**をクリックし、続いて**この質問を SQL に変換**をクリックして SQL を編集します。

![SQL モードに切り替え](/images/next/connection-integration/data-integration/metabase/metabase-08.png)

2. 以下の SQL クエリを入力します。

    ```sql
    SELECT
      DATE_FORMAT(l_shipdate, '%Y-%m') AS ship_month,
      l_shipmode,
      SUM(l_extendedprice * (1 - l_discount)) AS revenue
    FROM lineitem
    WHERE l_shipdate >= '1995-01-01'
      AND l_shipdate < '1997-01-01'
    GROUP BY
      DATE_FORMAT(l_shipdate, '%Y-%m'),
      l_shipmode
    ORDER BY ship_month, l_shipmode
    ```

3. 右下の**可視化**ボタンをクリックして結果を確認します。

![結果を確認](/images/next/connection-integration/data-integration/metabase/metabase-09.png)

### グラフを設定する {#configure-the-visualization-chart}

1. デフォルトでは、結果が表形式で表示されます。左下の**可視化**ボタンをクリックし、グラフの種類として**折れ線**を選択します。

![折れ線グラフを選択](/images/next/connection-integration/data-integration/metabase/metabase-10.png)

2. 必要に応じてグラフのパラメーターを設定します。Metabase は以下の設定を自動生成します。

    | 設定項目 | 設定例 | 説明 |
    |--------|--------|------|
    | **X 軸** | ship_month | 出荷月 |
    | **Y 軸** | revenue | 売上 |
    | **系列** | l_shipmode | 配送方法 |

3. グラフの外観を調整します。

    - **設定**アイコンをクリックして、色、ラベル、凡例の位置などを調整します。
    - **表示**タブでは、軸のタイトルや数値の表示形式などを設定できます。

4. グラフの設定が完了したら、右上の**保存**をクリックします。

5. 質問の名前に **my-tpch** を入力し、保存先のコレクションを選択します。

![質問に名前を付ける](/images/next/connection-integration/data-integration/metabase/metabase-11.png)

### ダッシュボードを作成する {#create-a-dashboard}

1. **+ 新規** > **ダッシュボード**をクリックして新しいダッシュボードを作成し、名前に **my-tpch** を入力します。

![ダッシュボードを作成](/images/next/connection-integration/data-integration/metabase/metabase-12.png)

2. **グラフを追加**をクリックして、保存した質問をダッシュボードに追加します。

![質問を追加](/images/next/connection-integration/data-integration/metabase/metabase-13.png)

3. グラフの位置とサイズを調整し、右上の**保存**をクリックしてダッシュボードを保存します。

![ダッシュボードを保存](/images/next/connection-integration/data-integration/metabase/metabase-14.png)

これで、Metabase と Apache Doris の接続、データ分析、可視化ダッシュボードの作成が完了しました。

## ドライバーの機能と制限事項 {#driver-capabilities-and-limitations}

以下の表に、ドライバーの機能と現在の対応範囲を示します。

| 機能 | サポート状況と対応範囲 |
|------|------|
| 内部カタログ | Doris の内部テーブルの同期とクエリに対応します |
| ネイティブ SQL | 対応しています。SQL は、設定した Doris アカウントの権限で実行されます。ドライバーは SQL 文を読み取り専用に制限しません |
| クエリビルダー | グループ単位の集計と日単位のバケット化に対応します |
| 外部カタログ | Doris の外部カタログ内のデータの同期とクエリに対応します。利用できる範囲と取得できるメタデータの網羅性は、コネクターによって異なります |
| ネイティブ SQL のテンプレートパラメーター | 数値変数、テキスト変数、オプションブロックに対応します |
| 複合型 | 最上位の `ARRAY`、`MAP`、`JSON` および不透明な複合型のフィールドは表示されます。ネストされたサブフィールドは展開されません |
| キーとインデックスのメタデータ | 主キー、外部キー、インデックス、テーブルのアクセス権限は同期されません |
| Metabase の書き込み機能 | データのアップロード、書き戻し、アクション、データの編集、モデルの永続化には対応していません |

## 高度な利用シナリオ {#advanced-scenarios}

<!-- Knowledge type: Feature description -->
<!-- Applicable scenario: Access external data sources, create interactive dashboards, and optimize query performance -->

### カタログを使って外部データにアクセスする {#use-catalog-to-access-external-data}

Doris の外部カタログ内のテーブルを同期するには、接続設定ページで**カタログ**と**データベース（オプション）**を設定します。

| 設定項目 | 設定例 | 説明 |
|--------|--------|------|
| `Catalog` | `hive_catalog` | `hive_catalog` という名前の Doris カタログを選択します |
| `Database (optional)` | `warehouse` | カタログ内の `warehouse` データベースを選択します |

![カタログを設定](/images/next/connection-integration/data-integration/metabase/metabase-15.png)

SQL クエリでカタログを明示的に指定します。

```sql
SELECT * FROM hive.warehouse.orders LIMIT 100;
```

### パラメーター化クエリを使う {#use-parameterized-queries}

ドライバーは、ネイティブ SQL の基本的なテンプレートパラメーターに対応しています。以下の例では、数値パラメーター、テキストパラメーター、オプションブロックを使用します。

```sql
SELECT
  category,
  COUNT(*) AS row_count,
  SUM(amount) AS total_amount
FROM orders
WHERE amount > {{min_amount}}
[[AND category = {{category}}]]
GROUP BY category
```

`category` に値が指定されていない場合、Metabase はオプションブロック全体を取り除きます。

| テンプレート機能 | サポート状況 |
|----------|----------|
| 数値変数 | 対応 |
| テキスト変数 | 対応 |
| オプションブロック `[[ ... ]]` | 対応 |
| フィールドフィルター | 非対応 |
| `{{#card-id}}` などのカード参照 | 非対応 |
| 動的なテーブル参照 | 非対応 |

### データ型 {#data-types}

メタデータの同期時に、ドライバーは以下の表に従って Doris の型を Metabase の基本型にマッピングします。

| Doris の型 | Metabase の基本型 |
|------------|-------------------|
| `BOOLEAN` | `type/Boolean` |
| `TINYINT`、`SMALLINT`、`INT`、`INTEGER`（`INT(11)` など、表示幅付きの型を含む） | `type/Integer` |
| `BIGINT`、`LARGEINT`（`BIGINT(20)` など、表示幅付きの型を含む） | `type/BigInteger` |
| `FLOAT`、`DOUBLE` | `type/Float` |
| `DECIMAL` | `type/Decimal` |
| `DATE`、`DATEV2` | `type/Date` |
| `TIME`（小数秒精度を含む） | `type/Time` |
| `DATETIME`、`DATETIMEV2`、`TIMESTAMP` | `type/DateTime` |
| `TIMESTAMPTZ` | `type/DateTimeWithTZ` |
| `CHAR`、`VARCHAR`、`STRING`、`TEXT` | `type/Text` |
| `JSON`、`JSONB` | `type/JSON` |
| `ARRAY` | `type/Array` |
| `MAP` | `type/Dictionary` |
| `STRUCT`、`VARIANT`、`HLL`、`BITMAP` | `type/*` |

`ARRAY`、`MAP`、`JSON`、`STRUCT`、`VARIANT` の値に含まれるネストされたフィールドは、Metabase のサブフィールドに展開されません。`LARGEINT` は `type/BigInteger` にマッピングされるため、文字列に変換する必要はありません。

### パフォーマンスチューニングの推奨事項 {#performance-tuning-recommendations}

| 推奨事項 | 説明 |
|------|------|
| パーティションプルーニングを使う | `WHERE` 句にパーティション列の絞り込み条件を追加します。例として `WHERE date >= '2024-01-01' AND date < '2024-02-01'` が挙げられます |
| マテリアライズドビューを活用する | 複雑な集計クエリを高速化するには、Doris でマテリアライズドビューを作成します |
| 結果セットのサイズを制限する | `LIMIT` で返される行数を制限し、一度に大量のデータを読み込まないようにします |
| クエリキャッシュを使う | Metabase はクエリ結果を自動でキャッシュします。適切なキャッシュ保持時間を設定すると、パフォーマンスを向上させることができます |

### 接続と利用のヒント {#connection-and-usage-tips}

| シナリオ | 推奨事項 |
|------|------|
| ドライバーのインストール | `doris.metabase-driver.jar` が Metabase の `plugins` ディレクトリに配置されていることを確認し、Metabase を再起動します |
| タイムゾーンの設定 | タイムゾーンに関する問題が発生した場合は、`serverTimezone=Asia/Shanghai` を JDBC 接続文字列に追加します |
| パーティションテーブルの最適化 | Doris のパーティションテーブルで時刻を基準にパーティション分割とバケット分割を適切に設定し、クエリがスキャンするデータ量を減らします |
| ネットワーク接続 | パブリックネットワーク経由のアクセスに伴うセキュリティリスクを回避するため、VPC のプライベート接続を使用します |
| 権限管理 | Doris のユーザーアカウントのロールとアクセス権限を細かく設定し、最小権限の原則に従います |
| メタデータの同期 | Doris のテーブル構造が変わった場合は、Metabase の管理ページで**データベーススキーマを今すぐ同期**をクリックして手動で同期します |
| パフォーマンスの監視 | 遅いクエリについては、`SHOW QUERY PROFILE` を Doris で実行し、パフォーマンスのボトルネックを分析します |

### データ型が正しく表示されない場合 {#abnormal-data-type-display}

Metabase でデータ型が正しく表示されない場合は、まず Doris ドライバーの最新バージョンを使用していることを確認します。Doris の `largeint` 型は、SQL で明示的に変換する必要があります。

```sql
SELECT CAST(large_int_col AS STRING) FROM table
```
