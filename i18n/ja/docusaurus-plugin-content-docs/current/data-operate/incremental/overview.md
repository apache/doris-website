---
{
    "title": "変更データと増分消費の概要",
    "language": "ja",
    "description": "Doris 5.0 の行レベルの変更データ。Changelog は挿入、更新、削除を記録し、Table Stream はオフセットに基づいて変更を消費します。@incr では時間ウィンドウを指定したクエリで変更を読み取れます。IVM は非同期マテリアライズドビューを行単位で維持します。",
    "keywords": [
        "Doris の増分消費",
        "Doris の変更データ",
        "Changelog",
        "行レベルの変更ログ",
        "Table Stream",
        "マテリアライズドビューの増分メンテナンス",
        "IVM",
        "@incr 増分クエリ",
        "増分 ETL",
        "下流テーブルへの同期",
        "変更の監査",
        "CDC",
        "変更データキャプチャ",
        "UPDATE_BEFORE UPDATE_AFTER",
        "append_only min_delta detail",
        "enable_feature_changelog",
        "enable_table_stream",
        "Merge-on-Write"
    ]
}
---

<!-- Knowledge type: Concept description + Selection guide -->
<!-- Use cases: Incremental ETL / Downstream sync / Change auditing / Incremental reads by time window -->

Doris では、バージョン 5.0 以降、内部テーブルの行レベルの変更を Changelog に記録できます。記録した変更を読み取る方法は二通りあります。

- **Table Stream** は、消費済みの位置を保持する名前付きの消費用オブジェクトです。読み取りのたびに、前回の消費以降の変更だけを返します。変更の読み取りとターゲットテーブルへの書き込みは、単一のトランザクションで行われます。
- **増分クエリ（`@incr`）** では、オブジェクトを作成せずに、指定した時間ウィンドウ内のテーブルの変更を読み取れます。

非同期マテリアライズドビューには、上位機能の [マテリアライズドビューの増分メンテナンス（IVM）](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view) も利用できます。IVM では、Doris が内部の Table Stream を自動で管理し、行レベルの変更に基づいてマテリアライズドビューを維持します。マテリアライズドビューを維持する場合は IVM を直接使用してください。Stream を自分で作成して消費する必要はありません。

:::caution 実験的な機能
この機能はバージョン 5.0.0 以降で利用できます。現在は実験段階で、デフォルトでは無効です。有効にする手順は [前提条件](#prerequisites) を参照してください。
:::

## 解決できる課題 {#what-problems-it-solves}

<!-- Knowledge type: Problem background -->

Doris 内で増分処理を行う場合、一般に次のような課題があります。

| 課題 | 変更レコードがない場合 | Changelog を利用する場合 |
|---|---|---|
| 下流で必要な増分を取得できない | 上流テーブルでは毎日多くの更新や削除が発生します。下流では、レポート、ワイドテーブル、集計テーブルを全件再計算するか、アプリケーションが管理する `update_time` カラムに頼るしかありません | Table Stream は二回の消費の間に発生した変更だけを返すため、下流では増分だけを処理できます |
| 更新や削除を後から確認できない | Unique Key テーブルでは、更新で古い値が上書きされ、削除された行は消えるため、どの値が変わり、どの行が削除されたかを後から確認できません | 各行の挿入、更新（更新前後の値を含む）、削除がすべて記録されます |
| 複数のテーブルの増分で時点がそろわない | 増分データをディメンションテーブルと結合すると、ディメンションテーブルは「現在」の状態ですが、増分データは「過去のある期間」の変更を表します | `<stream>@snapshot()` で、消費オフセットに対応する時点のディメンションテーブルのイメージを読み取れます |

Changelog は、各行の挿入、更新（更新前後の値を含む）、削除をすべて、グローバルに単調増加するコミットタイムスタンプとともに記録します。Table Stream と増分クエリは、これらのレコードをそれぞれ異なる方法で読み取ります。

## 二層構成 {#two-layers}

<!-- Knowledge type: Architecture description -->

![増分消費の二層構成。Changelog が Table Stream と増分クエリに変更レコードを提供する](/images/next/data-operate/incremental/two-layers.png)

| 機能 | オブジェクトの作成 | 読み取り位置の管理 | 適した用途 |
|---|---|---|---|
| Table Stream | `CREATE STREAM` が必要 | Doris がパーティションごとに消費オフセットを保持します | 継続的な増分 ETL、下流への同期、変更を厳密に一度だけ消費する処理 |
| 増分クエリ `@incr` | 不要 | ユーザーが時間ウィンドウを指定します | アドホック分析、読み取り位置を独自に管理する外部スケジューラー |

IVM はこの二層の上に位置します。Changelog に記録された変更と、Doris が自動作成する内部の Table Stream を利用します。ユーザーが実行する操作は引き続き `CREATE MATERIALIZED VIEW` と `REFRESH MATERIALIZED VIEW` です。

## 代表的な利用シナリオ {#typical-scenarios}

<!-- Knowledge type: Scenario description -->
<!-- Use cases: Incremental sync to a downstream table / Append-only logs / Change auditing and replay / Joining dimension tables -->

![四つの代表的な利用シナリオに適した増分消費の方式](/images/next/data-operate/incremental/typical-scenarios.png)

| シナリオ | 推奨方式 | 処理の流れ | 参照先 |
|---|---|---|---|
| 下流テーブルへの増分同期 | Table Stream の `min_delta` タイプ | 注文テーブルでは毎日多くのステータス更新が発生します。`min_delta` タイプの Table Stream を作成し、`INSERT INTO downstream SELECT ... FROM the orders stream` を定期的に実行します。各実行で処理するのは、二回の実行の間の正味の変更だけです。対象は、新規注文、ステータスが変わった注文（変更前後の値を含む）、削除された注文です。変更の読み取りと下流テーブルへの書き込みは単一のトランザクションで行われます。失敗すると自動でロールバックされるため、変更の取りこぼしや二重消費は発生しません | [Table Stream の基本](table-stream) |
| 追記専用のログとイベントテーブル | Table Stream の `append_only` タイプ | 挿入のみが行われる明細テーブルから、新しく書き込まれた行だけを最小限のオーバーヘッドで取得します | [消費タイプ](table-stream#consumption-types) |
| 変更の監査とリプレイ | Table Stream の `detail` タイプ、または `DETAIL` モードの増分クエリ（`@incr`） | すべての変更の履歴が必要な場合は、消費オフセットまたは時間ウィンドウに基づいて変更を行単位でエクスポートし、監査テーブルに書き込みます | [増分クエリ](incremental-query) |
| 増分データとディメンションテーブルの整合性を保った結合 | `<stream>@snapshot()` | 注文の変更を消費する際に、users テーブルとの結合が必要になります。`users_stream@snapshot()` で消費オフセットに対応する時点の users テーブルのイメージを読み取ることで、新しい注文が古いユーザー情報と結合されたり、古い注文が新しいユーザー情報と結合されたりすることを防ぎます | [スナップショット読み取り](table-stream-advanced#snapshot-reads-snapshot) |

## 機能の対応状況 {#capability-matrix}

### テーブルモデル {#table-models}

<!-- Knowledge type: Support matrix -->

| テーブルモデル | Changelog | 変更前イメージ | 利用できる変更タイプ |
|---|---|---|---|
| Duplicate Key | 対応 | 非対応 | APPEND のみ |
| Unique Key（Merge-on-Write、クラスタキーなし） | 対応 | 対応（`changelog.need_historical_value = true`） | APPEND / UPDATE_BEFORE / UPDATE_AFTER / DELETE |
| Unique Key（Merge-on-Read） | 非対応 | - | - |
| Aggregate Key | 非対応 | - | - |

自動インクリメントカラムやスキーマ変更の範囲など、その他の制限事項は [Changelog](changelog#supported-scope-and-limitations) を参照してください。

### 消費タイプの選び方 {#choosing-a-consumption-type}

<!-- Knowledge type: Selection guide -->

| 必要なデータ | 選択するタイプ | 補足 |
|---|---|---|
| 新しく挿入された行のみ | `append_only` | 更新と削除は出力されません。オーバーヘッドが最も小さいタイプです |
| 二回の消費の間に生じたキーごとの正味の変更 | `min_delta`（デフォルト） | 同じキーに対する複数の変更は UPDATE_BEFORE + UPDATE_AFTER の一組にまとめられます。挿入後に削除されたキーは出力されません |
| すべての変更の完全な記録 | `detail` | 変更をまとめず、行単位で出力します |

`min_delta` と `detail` の UPDATE_BEFORE 行と DELETE 行には変更前イメージが必要です。そのため、ベーステーブルは `changelog.need_historical_value` が有効な MoW テーブルでなければなりません。

## 前提条件 {#prerequisites}

<!-- Knowledge type: Environment requirements -->
<!-- Use cases: Pre-deployment check / Enabling the feature -->

1. **必要なバージョン**は Doris 5.0.0 以降です。
2. **FE の設定**では、`fe.conf` で次の二項目を有効にし、FE を再起動します。どちらの設定も動的には変更できません。

    ```text
    enable_feature_changelog = true
    enable_table_stream = true
    ```

    `enable_feature_changelog` は Changelog の有効化とコミットタイムスタンプ（TSO）の割り当てを制御します。`enable_feature_binlog` が制御するのは CCR の binlog のみで、この機能には不要です。`enable_table_stream` は Table Stream の DDL を制御します。この設定が無効な場合、Stream の作成は `Table Stream is experimental. Please set enable_table_stream=true to enable it.` というエラーで失敗します。

3. **テーブル作成時に Changelog を有効にする**必要があります。Changelog を有効にできるのはテーブルの作成時だけです。既存のテーブルでは `ALTER TABLE` で有効にできないため、テーブルを作り直し、データロードをやり直してください。
4. **デプロイモード**は、Changelog と Table Stream がストレージとコンピュートの統合モードと分離モードの両方に対応しています。現時点では `@incr` 増分クエリを統合モードで使用してください。分離モードへの対応は現在進められています。

:::tip 書き込みのオーバーヘッド
Changelog を有効にすると、書き込みのたびに変更レコードの生成と永続化が追加で行われます。MoW テーブルでは変更前の値の読み取りも必要です。そのため、データロードのスループットが目に見えて低下します。増分消費が必要なテーブルに限って有効にし、本番導入前に実運用に近いワークロードで影響を評価してください。
:::

## よくある質問 {#faq}

<!-- Knowledge type: FAQ -->

| 質問 | 回答 |
|---|---|
| 既存のテーブルで Changelog を有効にできますか？ | できません。Changelog を有効にできるのはテーブル作成時だけです。Changelog を有効にしたテーブルを新規作成し、データロードをやり直してください。詳細は [Changelog](changelog#enabling-changelog) を参照してください |
| Table Stream と `@incr` はどのように使い分けますか？ | 継続的な増分 ETL で変更を厳密に一度だけ消費する必要がある場合は Table Stream を使用します。アドホック分析、過去のある期間の変更の確認、外部システムがすでに読み取り位置を独自に管理している場合には `@incr` を使用します。詳細は [Table Stream との違い](incremental-query#differences-from-table-stream) を参照してください |
| Stream の作成が `Table Stream is experimental. Please set enable_table_stream=true to enable it.` というエラーで失敗するのはなぜですか？ | FE で `enable_table_stream` が有効になっていません。`fe.conf` を更新し、FE を再起動してください |
| コンピュートとストレージの分離モードで利用できますか？ | Changelog と Table Stream は利用できます。現時点で `@incr` を使う場合は、ストレージとコンピュートの統合モードを使用してください |
| Changelog は書き込みにどのような影響を与えますか？ | 書き込みのたびに変更レコードを生成して永続化し、MoW テーブルでは変更前の値も読み取るため、データロードのスループットが目に見えて低下します。増分消費が必要なテーブルに限って有効にし、実運用に近いワークロードで影響を評価してください |
| 変更レコードは自動的にクリーンアップされますか？ | はい。`changelog.ttl_seconds` で保持期間を制御します（デフォルトは一日）。増分読み取りでは期限切れのレコードが除外され、バックグラウンドのコンパクションでストレージ領域が解放されます。保持期間内に変更を消費してください。詳細は [保持とクリーンアップ](changelog#retention-and-cleanup) を参照してください |

## 関連ドキュメント {#reading-guide}

<!-- Knowledge type: Navigation -->

| ページ | 内容 |
|---|---|
| [クイックスタート](quick-start) | 10 分でテーブルの作成、Stream の作成、データの書き込み、変更の確認と消費を試す手順 |
| [Changelog](changelog) | 有効化の手順、プロパティ、サポート範囲、変更レコードのモデル、DDL の制限、オーバーヘッド、トラブルシューティング |
| [増分クエリ](incremental-query) | `@incr` による時間ウィンドウを指定したクエリと、三つの増分モード |
| [Table Stream の基本](table-stream) | Stream の作成と管理、三つの消費タイプ、初期行、読み取りと消費の違い、仮想カラム |
| [Table Stream の応用](table-stream-advanced) | パーティション単位のオフセット、スナップショットとリセット、整合性を保った結合、同時消費、ベーステーブルの変更による影響、監視と復旧 |
| [マテリアライズドビューの増分メンテナンス（IVM）](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view) | Changelog と内部の Table Stream を利用して、非同期マテリアライズドビューを行単位で維持する仕組み |
