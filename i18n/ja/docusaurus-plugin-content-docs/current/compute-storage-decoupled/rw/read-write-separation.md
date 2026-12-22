---
{
    "title": "読み書き分離とプライマリ／スタンバイクラスターの File Cache ウォームアップ設定ガイド",
    "sidebar_label": "読み書き分離：File Cache ウォームアップ",
    "language": "ja",
    "description": "読み書き分離とプライマリ／スタンバイ構成における Doris File Cache のアクティブな増分ウォームアップの仕組みを説明します。コンピュートグループ単位とテーブル単位のイベント駆動ウォームアップ、ジョブの作成、状態の確認、メトリクス、トラブルシューティングを扱います。",
    "keywords": ["読み書き分離", "プライマリ／スタンバイクラスター", "File Cache ウォームアップ", "アクティブな増分ウォームアップ", "テーブル単位のウォームアップ", "ON TABLES", "コンピュートグループの同期", "高可用性"]
}
---

<!-- Knowledge type: Architecture decision -->
<!-- Applicable scenarios: Read/write separation deployment / Primary/standby cluster high availability / File Cache warm-up -->

## 背景と適用シナリオ {#background-and-applicable-scenarios}

Apache Doris のコンピュートとストレージを分離したアーキテクチャでは、複数のコンピュートグループがリモートストレージ上の同じデータを共有できます。書き込み用コンピュートグループはデータの取り込み、Compaction、Schema Change を処理し、クエリ用コンピュートグループはオンラインクエリを処理します。新しい Rowset の生成後、対応するファイルがクエリ用コンピュートグループのローカル File Cache に読み込まれていない場合、最初のクエリはオブジェクトストレージまたは HDFS にアクセスする必要があり、クエリのレイテンシが変動することがあります。

File Cache のアクティブな増分ウォームアップでは、書き込み側で新しいデータが生成された後、関連する Segment ファイルとインデックスファイルを対象コンピュートグループのローカルキャッシュに事前に読み込みます。主な適用シナリオは次のとおりです。

| シナリオ | 説明 | 利点 |
|------|------|----------|
| 読み書き分離 | 書き込み用コンピュートグループが継続的にデータを取り込み、クエリ用コンピュートグループはクエリの処理のみを担当する | クエリ用コンピュートグループが新しいデータを読み取る際のキャッシュミスを減らす |
| プライマリ／スタンバイクラスターの高可用性 | スタンバイ側のコンピュートグループがプライマリ側のコンピュートグループからホットデータを継続的に同期する | フェイルオーバー後にコールドキャッシュから復旧するまでの時間を短縮する |
| マルチテナントまたは階層型データウェアハウス | クエリ用コンピュートグループごとに、業務テーブルの一部だけにアクセスする | テーブル単位のフィルタリングで不要なウォームアップとキャッシュ使用量を減らす |
| コストの最適化 | ソースコンピュートグループには多数のテーブルがあるが、頻繁に実行されるクエリは少数のテーブルに集中する | リモートストレージからの読み取りとネットワーク転送を減らす |

:::tip バージョン情報
このドキュメントでは、File Cache のアクティブな増分ウォームアップと、テーブル単位でフィルタリングする `ON TABLES` 機能について説明します。`ON TABLES` 句は 4.0.7（4.0 系列）と 4.1.3（4.1 系列）から、それぞれの系列で利用できます。4.2.0 でもサポートされています。
:::

## 機能の概要 {#feature-overview}

File Cache のアクティブなウォームアップは、次の三つの同期モードをサポートします。

| 同期モード | プロパティ値 | 適用シナリオ |
|------|--------|----------|
| 一度限りの同期 | `once` | 新しいコンピュートグループの稼働開始時に初期ウォームアップを手動で実行する |
| 定期同期 | `periodic` | 一定の間隔でホットデータを同期し、ウォームアップされた状態を維持する |
| イベント駆動同期 | `event_driven` | データロード、Compaction、Schema Change の処理中に生成されたデータを自動的にウォームアップする |

イベント駆動同期は、次の二つの範囲に適用できます。

| 範囲 | 構文形式 | 説明 |
|------|----------|------|
| コンピュートグループ単位のイベント駆動ウォームアップ | `ON TABLES` なし | ソースコンピュートグループで対象イベントにより生成された新しいデータがウォームアップをトリガーする |
| テーブル単位のイベント駆動ウォームアップ | `ON TABLES (...)` あり | ルールに一致するテーブルで生成された新しいデータだけがウォームアップをトリガーする |

テーブル単位のイベント駆動ウォームアップは、クエリ用コンピュートグループが主要テーブルの一部だけを必要とする場合に適しています。コンピュートグループ単位のウォームアップに比べ、対象コンピュートグループでの不要なリモート読み取りやネットワーク転送、キャッシュ使用量を削減できます。

## ウォームアップジョブの作成 {#creating-warm-up-jobs}

### 一度限りの同期 {#one-time-sync}

一度限りの同期は、新しいコンピュートグループの稼働開始時に行う初期ウォームアップに適しています。

```sql
WARM UP COMPUTE GROUP <target_compute_group> WITH COMPUTE GROUP <source_compute_group>;
```

### 定期同期 {#periodic-sync}

定期同期は、ホットデータの同期を継続する場合に適しています。

```sql
WARM UP COMPUTE GROUP <target_compute_group> WITH COMPUTE GROUP <source_compute_group>
PROPERTIES (
    "sync_mode" = "periodic",
    "sync_interval_sec" = "600"
);
```

`sync_interval_sec` は同期間隔を秒単位で指定します。デフォルト値は `600` です。

### コンピュートグループ単位のイベント駆動ウォームアップ {#compute-group-level-event-driven-warm-up}

コンピュートグループ単位のイベント駆動ウォームアップは、読み書き分離のシナリオに適しています。ソースコンピュートグループの書き込みイベントを監視し、データロード、Compaction、Schema Change の処理中に生成されたデータを対象コンピュートグループに事前に読み込みます。

```sql
WARM UP COMPUTE GROUP <target_compute_group> WITH COMPUTE GROUP <source_compute_group>
PROPERTIES (
    "sync_mode" = "event_driven",
    "sync_event" = "load"
);
```

- `sync_event` は、イベント駆動ウォームアップジョブを作成するときに `load` に設定します。

### テーブル単位のイベント駆動ウォームアップ {#table-level-event-driven-warm-up}

テーブル単位のイベント駆動ウォームアップでは、コンピュートグループ単位のイベント駆動ウォームアップに `ON TABLES` 句を追加して、ウォームアップ対象のテーブル範囲を指定します。

```sql
WARM UP COMPUTE GROUP <target_compute_group> WITH COMPUTE GROUP <source_compute_group>
ON TABLES (
    INCLUDE '<database_pattern>.<table_pattern>'
    [, INCLUDE '<database_pattern>.<table_pattern>' ...]
    [, EXCLUDE '<database_pattern>.<table_pattern>' ...]
)
PROPERTIES (
    "sync_mode" = "event_driven",
    "sync_event" = "load"
);
```

各パラメータの意味は次のとおりです。

| パラメータ | 必須 | 説明 |
|------|----------|------|
| `<target_compute_group>` | はい | 対象コンピュートグループの名前。ルールに一致したテーブルの新しいデータは、このコンピュートグループのローカル File Cache に事前に読み込まれます |
| `<source_compute_group>` | はい | ソースコンピュートグループの名前。Doris はこのコンピュートグループで発生する書き込みイベントを監視します |
| `ON TABLES` | いいえ | テーブル単位のフィルタリングルール。省略すると、コンピュートグループ単位のイベント駆動ウォームアップジョブになります |
| `INCLUDE` | `ON TABLES` を使用する場合は必須 | ウォームアップ範囲に含めるテーブルのパターンを指定します。少なくとも一つの `INCLUDE` ルールが必要です |
| `EXCLUDE` | いいえ | `INCLUDE` の結果から除外するテーブルのパターンを指定します |
| `sync_mode` | はい | テーブル単位のイベント駆動ウォームアップでは `event_driven` を使用します |
| `sync_event` | はい | テーブル単位のイベント駆動ウォームアップでは、現在 `load` イベントを使用します |

:::caution 注意
ソースと対象のコンピュートグループの組み合わせが同じ場合、コンピュートグループ単位の `load` イベント駆動ウォームアップと、テーブル単位の `ON TABLES` イベント駆動ウォームアップを同時に設定しないでください。両者の動作が重複するため、Doris はジョブ作成時に競合する設定を拒否します。コンピュートグループ単位からテーブル単位のウォームアップに切り替えるには、既存のジョブを先にキャンセルしてから、新しい `ON TABLES` ジョブを作成します。
:::

## ON TABLES のマッチングルール {#on-tables-matching-rules}

### パターンの形式 {#pattern-format}

`ON TABLES` のパターンは `'database.table'` 形式で指定し、一重引用符で囲む必要があります。次のワイルドカードを使用できます。

| ワイルドカード | 意味 | 例 |
|--------|------|------|
| `*` | ゼロ文字を含む、任意の長さの文字列に一致する | `'ods.*'` は `ods` データベース内のすべてのテーブルに一致する |
| `?` | 任意の一文字だけに一致する | `'logs.access_202?'` は `logs.access_2020` から `logs.access_2029` までに一致する |

ワイルドカードを含まないパターンは完全一致で判定します。たとえば、`'sales.orders'` は `orders` という名前のテーブルのうち、`sales` データベース内のものだけに一致します。

よく使うパターンを次に示します。

| パターン | 意味 |
|------|------|
| `'mydb.*'` | `mydb` データベース内のすべてのテーブルに一致する |
| `'*.orders'` | すべてのデータベースにある `orders` という名前のテーブルに一致する |
| `'dw.fact_*'` | 名前が `fact_` で始まるテーブルのうち、`dw` データベースにあるものに一致する |
| `'*.*_bak'` | すべてのデータベースで、名前が `_bak` で終わるテーブルに一致する |
| `'sales.orders'` | `sales.orders` に完全一致する |

### INCLUDE と EXCLUDE {#include-and-exclude}

Doris は最終的なウォームアップ範囲を次のように求めます。

```text
Final warm-up scope = tables matched by all INCLUDE rules - tables matched by all EXCLUDE rules
```

次のルールが適用されます。

- `INCLUDE` と `EXCLUDE` のルールを記述する順序は、最終結果に影響しません。
- 少なくとも一つの `INCLUDE` ルールが必要です。`EXCLUDE` だけを指定することはできません。
- 複数の `INCLUDE` ルールに一致するテーブルは、和集合としてまとめられます。
- 複数の `EXCLUDE` ルールに一致するテーブルは、候補集合から除外されます。
- マッチングは Doris のデータベース名とテーブル名の命名規則に従います。大文字と小文字は、実際のデータベース名およびテーブル名と同じ表記にしてください。

次に設定例を示します。

```sql
WARM UP COMPUTE GROUP analytics_cg WITH COMPUTE GROUP write_cg
ON TABLES (
    INCLUDE 'ods.*',
    INCLUDE 'dw.fact_*',
    INCLUDE 'dw.dim_*',
    EXCLUDE 'ods.tmp_*',
    EXCLUDE '*.*_bak'
)
PROPERTIES (
    "sync_mode" = "event_driven",
    "sync_event" = "load"
);
```

この例のウォームアップ対象は次のとおりです。

- `ods` データベース内のテーブルのうち、名前が `tmp_` で始まるテーブルを除いたもの。
- `dw` データベース内のテーブルのうち、名前が `fact_` または `dim_` で始まるもの。
- どのデータベースでも、名前が `_bak` で終わるバックアップテーブルは対象外です。

### マテリアライズドビュー {#materialized-views}

`ON TABLES` ルールは、通常のテーブルと非同期マテリアライズドビューの両方に一致します。非同期マテリアライズドビューはデータベースの名前空間内に独立したテーブルとして存在し、`INCLUDE` と `EXCLUDE` のルールで名前に基づいて照合されます。

同期マテリアライズドビュー（Rollup）はベーステーブルの内部インデックスであり、独立したテーブルではありません。ベーステーブルのウォームアップ時に、関連する同期マテリアライズドビューのデータもベーステーブルと一緒に処理されるため、個別のルールは不要です。

## 使用例 {#examples}

### 特定のテーブルをウォームアップする {#warm-up-specific-tables}

```sql
WARM UP COMPUTE GROUP report_cg WITH COMPUTE GROUP business_cg
ON TABLES (
    INCLUDE 'sales.orders',
    INCLUDE 'sales.customers',
    INCLUDE 'inventory.stock_level'
)
PROPERTIES (
    "sync_mode" = "event_driven",
    "sync_event" = "load"
);
```

### データベース全体をウォームアップする {#warm-up-an-entire-database}

```sql
WARM UP COMPUTE GROUP analytics_cg WITH COMPUTE GROUP load_cg
ON TABLES (
    INCLUDE 'analytics_db.*'
)
PROPERTIES (
    "sync_mode" = "event_driven",
    "sync_event" = "load"
);
```

### 複数のデータベースをウォームアップし、一時テーブルを除外する {#warm-up-multiple-databases-and-exclude-temporary-tables}

```sql
WARM UP COMPUTE GROUP query_cg WITH COMPUTE GROUP etl_cg
ON TABLES (
    INCLUDE 'ods.*',
    INCLUDE 'dwd.*',
    INCLUDE 'dws.*',
    EXCLUDE '*.tmp_*',
    EXCLUDE '*.*_backup'
)
PROPERTIES (
    "sync_mode" = "event_driven",
    "sync_event" = "load"
);
```

### 同じテーブルを複数の対象コンピュートグループでウォームアップする {#warm-up-the-same-table-to-multiple-target-compute-groups}

同じテーブルを複数のクエリ用コンピュートグループから利用する場合は、対象コンピュートグループごとにジョブを一つ作成します。

```sql
WARM UP COMPUTE GROUP realtime_cg WITH COMPUTE GROUP write_cg
ON TABLES (INCLUDE 'sales.orders')
PROPERTIES ("sync_mode" = "event_driven", "sync_event" = "load");

WARM UP COMPUTE GROUP batch_cg WITH COMPUTE GROUP write_cg
ON TABLES (INCLUDE 'sales.orders')
PROPERTIES ("sync_mode" = "event_driven", "sync_event" = "load");
```

## ウォームアップジョブの管理 {#managing-warm-up-jobs}

### ジョブの表示 {#viewing-jobs}

すべてのウォームアップジョブを表示します。

```sql
SHOW WARM UP JOB;
```

特定のジョブを表示します。

```sql
SHOW WARM UP JOB WHERE id = <job_id>;
```

各フィールドの意味は次のとおりです。

| フィールド | 説明 |
|--------|------|
| `JobId` | ウォームアップジョブの一意の ID |
| `SrcComputeGroup` | ソースコンピュートグループの名前 |
| `DstComputeGroup` | 対象コンピュートグループの名前 |
| `Status` | ジョブの状態。`PENDING`、`RUNNING`、`FINISHED`、`CANCELLED` など |
| `Type` | ウォームアップ範囲。`CLUSTER` はコンピュートグループ単位、`TABLE` は明示的に指定したテーブル、`TABLES` は `ON TABLES` ルールに一致したテーブルを示します |
| `SyncMode` | 同期モード。`ONCE`、`PERIODIC(interval_sec)`、`EVENT_DRIVEN(event)` など |
| `CreateTime` | ジョブの作成時刻 |
| `StartTime` | 直近の開始時刻 |
| `FinishBatch` | 完了したバッチ数 |
| `AllBatch` | バッチの総数 |
| `FinishTime` | 直近の終了時刻。イベント駆動ジョブは通常、実行を継続します |
| `ErrMsg` | 直近のエラーメッセージ。エラーがなければ空です |
| `Tables` | 明示的に指定したテーブルの一覧。主に一度限りの同期や定期同期で、テーブル単位のウォームアップを行う場合に使います |
| `TableFilter` | `ON TABLES` ルールの正規化された表現。コンピュートグループ単位のジョブでは空です |
| `MatchedTables` | 現在ルールに一致するテーブル名の一覧。定期更新によってテーブルの作成、削除、名前変更が反映されます |
| `SyncStats` | イベント駆動ジョブの同期進捗。一覧クエリでは概要を表示し、ID を指定したクエリでは詳細な JSON を表示します |

`SHOW WARM UP JOB` は日常的な確認に適しています。一覧が横に広がりすぎないよう、`SyncStats` には直近 30 分間の概要が表示されます。

```json
{
  "window": "30m",
  "src_size": "58.2mb",
  "dst_size": "57.5mb",
  "gap_size": "716kb",
  "trigger_gap_ms": 1200
}
```

ジョブ ID を指定してクエリを実行すると、`SyncStats` に 5 分間、30 分間、1 時間のウィンドウごとの詳細なメトリクスが表示されます。

```sql
SHOW WARM UP JOB WHERE id = <job_id>;
```

`SyncStats` の出力例を次に示します。

```json
{
  "seg_num": {
    "requested_5m": 42,
    "finish_5m": 40,
    "gap_5m": 2,
    "fail_5m": 0,
    "requested_30m": 180,
    "finish_30m": 178,
    "gap_30m": 2,
    "fail_30m": 0,
    "requested_1h": 320,
    "finish_1h": 318,
    "gap_1h": 2,
    "fail_1h": 0
  },
  "seg_size": {
    "requested_5m": "12.5mb",
    "finish_5m": "11.8mb",
    "gap_5m": "716kb",
    "fail_5m": "0b",
    "requested_30m": "58.2mb",
    "finish_30m": "57.5mb",
    "gap_30m": "716kb",
    "fail_30m": "0b",
    "requested_1h": "102.3mb",
    "finish_1h": "101.6mb",
    "gap_1h": "716kb",
    "fail_1h": "0b"
  },
  "idx_num": {
    "requested_5m": 10,
    "finish_5m": 10,
    "gap_5m": 0,
    "fail_5m": 0
  },
  "idx_size": {
    "requested_5m": "2.1mb",
    "finish_5m": "2.1mb",
    "gap_5m": "0b",
    "fail_5m": "0b"
  },
  "last_trigger_ts": "2026-08-11 14:32:15",
  "last_finish_ts": "2026-08-11 14:32:18",
  "progress_trigger_ts": "2026-08-11 14:32:14",
  "trigger_gap_ms": 1000
}
```

次のフィールドを確認してください。

| フィールド | 説明 |
|------|------|
| `requested_*` | ソースコンピュートグループが要求したウォームアップ処理量 |
| `finish_*` | 対象コンピュートグループで完了したウォームアップ処理量 |
| `gap_*` | 未完了の処理量を示す差分 |
| `fail_*` | 対象コンピュートグループで失敗したウォームアップ処理量 |
| `last_trigger_ts` | ウォームアップが最後にトリガーされた時刻 |
| `progress_trigger_ts` | 対象コンピュートグループの現在の進捗に対応する上流側のトリガー時刻 |
| `last_finish_ts` | ウォームアップが最後に完了した時刻 |
| `trigger_gap_ms` | ソース側の最新トリガー時刻と対象側の進捗ウォーターマークとの差。単位はミリ秒 |

:::info バージョンに関する注意（4.0.8）

バージョン 4.0.8 以降、三つのタイムスタンプフィールド `last_trigger_ts`、`last_finish_ts`、`progress_trigger_ts` の形式が `HH:mm:ss` から `yyyy-MM-dd HH:mm:ss` に変わり、日付も含まれるようになりました。以前は時刻だけが表示されていたため、日付をまたぐと、どの日の時刻か判別できませんでした。

これらのフィールドを固定形式で解析するスクリプトがある場合は、4.0.8 にアップグレードする前に修正してください。

:::

### ジョブのキャンセル {#canceling-a-job}

```sql
CANCEL WARM UP JOB WHERE id = <job_id>;
```

キャンセルすると、Doris はそのジョブのイベント監視とウォームアップのトリガーを停止します。対象コンピュートグループの File Cache にすでに書き込まれたデータはその場で削除されず、通常のキャッシュ追い出しポリシーに従って解放されます。

現行バージョンでは、既存ジョブの `ON TABLES` ルールを直接変更できません。ウォームアップ範囲を調整するには、既存のジョブを先にキャンセルしてから、新しいジョブを作成します。

## マッチング結果の更新と動作上の注意 {#matching-refresh-and-behavior-notes}

### テーブルの作成、削除、名前変更 {#creating-dropping-and-renaming-tables}

`ON TABLES` ルールは、ジョブの作成時に評価され、ジョブの実行中にも定期的に再評価されます。デフォルトの更新間隔は 60 秒です。

テーブルへの操作は次のように反映されます。

- ジョブの作成後に追加したテーブルの名前がルールに一致する場合、後続の更新サイクルで自動的にウォームアップ範囲に含まれます。
- ルールに一致していたテーブルを削除すると、後続の更新サイクルで `MatchedTables` から削除されます。
- ルールに一致していたテーブルの名前を変更した場合は、変更後の名前がルールに引き続き一致するかどうかで、ウォームアップの継続が決まります。

新しいテーブルの作成から次のルール更新まで、最大 60 秒の遅延が生じることがあります。この間に新しいテーブルへ書き込んでも、このテーブル単位のジョブはトリガーされません。更新後の書き込みでは、通常どおりウォームアップがトリガーされます。

### ジョブの作成時に一致するテーブルがない場合 {#no-matched-table-at-creation}

テーブル単位のイベント駆動ウォームアップジョブを作成するには、`ON TABLES` ルールが既存のテーブルに少なくとも一つ一致する必要があります。一致するテーブルがない場合、ジョブの作成は失敗します。データベース名、テーブル名、ワイルドカードパターンを確認してください。

ウォームアップの同期関係を事前に設定する場合は、ルールに一致するテーブルを少なくとも一つ作成してから、ウォームアップジョブを作成します。

### スキーマ変更 {#schema-change}

`ON TABLES` は対象となるテーブルの集合だけを決定し、イベント種別ごとのトリガー条件は変えません。現在のジョブで設定され、現行バージョンでサポートされているイベント種別については、新たに生成されたデータがテーブルのマッチング結果に従って処理されます。ジョブに `sync_event = "load"` を設定した場合は、対応するデータロードイベントだけを監視します。

## 動作の仕組み {#how-it-works}

### 定期同期の実行フロー {#periodic-sync-execution-flow}

1. FE がジョブを登録し、同期間隔を記録します。
2. FE が実行予定時刻に達したかどうかを定期的に確認します。
3. 実行予定時刻に達すると、FE は対象のテーブルまたはパーティションを対応する Tablet に変換し、タスクを配布します。
4. BE はリモートストレージからファイルを読み取り、対象コンピュートグループの File Cache に書き込みます。

### イベント駆動同期の実行フロー {#event-driven-sync-execution-flow}

1. ユーザーがイベント駆動ジョブを作成し、FE が同期関係を永続化します。
2. FE がイベント駆動同期の設定をソースコンピュートグループの BE に送信します。
3. ソースコンピュートグループの BE が、書き込みイベントのコミット後にウォームアップをトリガーします。
4. テーブル単位のイベント駆動ジョブでは、ソース BE はその時点でルールに一致しているテーブルに属する Rowset だけを処理します。
5. 対象コンピュートグループの BE が、対応する Segment ファイルとインデックスファイルをダウンロードし、ローカルの File Cache に書き込みます。
6. FE は `SHOW WARM UP JOB` と FE のメトリクスを通じて、ジョブの状態と同期の進捗を公開します。

## メトリクスによる監視 {#metrics-monitoring}

### SQL による確認 {#sql-observation}

ウォームアップの進捗を確認する最も直接的な方法は、`SHOW WARM UP JOB` を使用することです。

```sql
SHOW WARM UP JOB;
SHOW WARM UP JOB WHERE id = <job_id>;
```

確認の目安は次のとおりです。

- `gap_size` または詳細メトリクスの `gap_*` が継続的に 0 に近づいている場合、対象コンピュートグループはソースコンピュートグループの書き込み速度におおむね追いついています。
- `trigger_gap_ms` が 0 に近づいている場合、対象コンピュートグループはソースコンピュートグループで最後に発生したトリガーイベントに追いついています。
- `fail_*` が 0 より大きい場合は、BE のログでディスク容量の問題、リモートストレージへのアクセス失敗、ネットワークエラーがないか確認してください。
- 5 分間のウィンドウはリアルタイムの変動を、30 分間と 1 時間のウィンドウは継続的な傾向を確認するのに適しています。

### BE の Bvar メトリクス {#be-bvar-metrics}

`SHOW WARM UP JOB` と FE の `/metrics` に加えて、BE の Bvar ページでも、単一の BE でのウォームアップ処理のメトリクスを確認できます。

```bash
curl http://<be_host>:<brpc_port>/vars
```

定期ジョブでは、BE 側で次のメトリクスを確認できます。

| メトリクス名 | 意味 |
|----------|------|
| `file_cache_once_or_periodic_warm_up_submitted_segment_size` | ウォームアップ処理に投入されたセグメントデータのサイズ |
| `file_cache_once_or_periodic_warm_up_finished_segment_size` | ウォームアップが完了したセグメントデータのサイズ |
| `file_cache_once_or_periodic_warm_up_submitted_index_num` | ウォームアップ処理に投入されたインデックスの数 |
| `file_cache_once_or_periodic_warm_up_finished_index_num` | ウォームアップが完了したインデックスの数 |

イベント駆動ジョブでは、ソース BE で次のメトリクスを確認できます。

| メトリクス名 | 意味 |
|----------|------|
| `file_cache_event_driven_warm_up_requested_segment_size` | 同期を要求したセグメントデータのサイズ |
| `file_cache_event_driven_warm_up_requested_index_num` | 同期を要求したインデックスの数 |
| `file_cache_warm_up_rowset_last_call_unix_ts` | 最後に同期を要求した時刻のタイムスタンプ |

イベント駆動ジョブでは、対象 BE で次のメトリクスを確認できます。

| メトリクス名 | 意味 |
|----------|------|
| `file_cache_event_driven_warm_up_submitted_segment_num` | 受信したセグメントの数 |
| `file_cache_event_driven_warm_up_finished_segment_num` | ウォームアップが完了したセグメントの数 |
| `file_cache_warm_up_rowset_last_handle_unix_ts` | 最後に同期リクエストを処理した時刻のタイムスタンプ |

これらのメトリクスは単一の BE の実行状況を示します。BE がウォームアップリクエストを受信したか、ダウンロードを完了したか、最近リクエストを送信または処理したかを確認できます。複数の BE にまたがるジョブ単位の集計には、`SHOW WARM UP JOB WHERE id = <job_id>` または FE の Prometheus メトリクスを使用してください。

### FE の Prometheus メトリクス {#fe-prometheus-metrics}

クラウドモードでは、FE が各 BE からイベント駆動ウォームアップの進捗を定期的に取得し、集計します。デフォルトの更新間隔は 15 秒です。この間隔は FE の設定項目 `cloud_warm_up_sync_stats_refresh_interval_ms` で指定し、デフォルト値は `15000` ミリ秒です。

FE の `/metrics` から次のメトリクスを収集できます。

| メトリクス名 | 説明 |
|--------|------|
| `doris_fe_file_cache_warm_up_sync_job_info` | ジョブのメタデータ。値は常に 1 です。ラベルには `job_id`、`job_type`、`sync_mode`、`sync_event`、`job_state`、ソースと対象のコンピュートグループが含まれます |
| `doris_fe_file_cache_warm_up_sync_job_size_bytes` | ソース側が要求したウォームアップと対象側で完了したウォームアップの、それぞれの合計サイズ。単位はバイトです。`side` と `window` のラベルが含まれます |
| `doris_fe_file_cache_warm_up_sync_job_trigger_gap_ms` | ソース側の最新トリガー時刻と対象側の進捗ウォーターマークとの差。単位はミリ秒です |

よく使う PromQL の例を次に示します。

```promql
# Total warm-up size submitted by the source side in the last 5 minutes for each job
doris_fe_file_cache_warm_up_sync_job_size_bytes{side="src",window="5m"}

# Total warm-up size completed by the target side in the last 5 minutes for each job
doris_fe_file_cache_warm_up_sync_job_size_bytes{side="dst",window="5m"}

# Sync size gap in the last 5 minutes for each job
doris_fe_file_cache_warm_up_sync_job_size_bytes{side="src",window="5m"}
  - ignoring(side)
doris_fe_file_cache_warm_up_sync_job_size_bytes{side="dst",window="5m"}

# Trigger progress time gap for each job
doris_fe_file_cache_warm_up_sync_job_trigger_gap_ms
```

`ignoring(side)` は、ソース側と対象側のサイズの時系列データを減算する際に、Prometheus が `side` ラベルを無視するように指定します。これにより、ジョブとウィンドウが同じ `src` と `dst` の時系列を対応付けられます。

## 一連の操作手順 {#end-to-end-procedure}

1. 現在のコンピュートグループを表示し、ソースと対象のコンピュートグループ名を確認します。

    ```sql
    SHOW COMPUTE GROUPS;
    ```

2. ウォームアップが必要なテーブルの範囲を確認します。

    ```sql
    SHOW TABLES FROM ods;
    SHOW TABLES FROM dw;
    ```

3. テーブル単位のイベント駆動ウォームアップジョブを作成します。

    ```sql
    WARM UP COMPUTE GROUP read_cg WITH COMPUTE GROUP write_cg
    ON TABLES (
        INCLUDE 'ods.*',
        INCLUDE 'dw.fact_*',
        EXCLUDE 'ods.tmp_*'
    )
    PROPERTIES (
        "sync_mode" = "event_driven",
        "sync_event" = "load"
    );
    ```

4. ジョブの状態と、ルールに一致したテーブルを確認します。

    ```sql
    SHOW WARM UP JOB;
    ```

5. データを書き込んだ後、同期の進捗を確認します。

    ```sql
    SHOW WARM UP JOB WHERE id = <job_id>;
    ```

6. ルールを調整するには、既存のジョブをキャンセルし、新しいジョブを作成します。

    ```sql
    CANCEL WARM UP JOB WHERE id = <job_id>;
    ```

## ベストプラクティス {#best-practices}

- クエリ用コンピュートグループが少数の主要テーブルだけにアクセスする場合は、コンピュートグループ単位のウォームアップによる過剰なキャッシュ使用を避けるため、テーブル単位のイベント駆動ウォームアップを選択してください。
- テーブルの命名規則が明確なデータウェアハウスでは、`INCLUDE 'dws.*'`、`INCLUDE 'ads.*'`、`EXCLUDE '*.tmp_*'` のようなルールを使うと管理しやすくなります。
- 複数のジョブで同じホットテーブルを対象にすることは避けてください。対象側で可能な限り重複ダウンロードを回避できても、ジョブの管理とメトリクスの解釈が複雑になります。
- ウォームアップ範囲を変更する場合は、ジョブをキャンセルして再作成してください。既存ジョブのルールは自動では変更されません。
- 単一ジョブの詳細は `SHOW WARM UP JOB` で確認し、長期的な傾向は Grafana で FE の Prometheus メトリクスを使って監視してください。

## よくある質問 {#faq}

**Q. 一回の同期に失敗すると、ジョブ全体がキャンセルされますか？**

いいえ。同期に失敗した場合は、その回の実行だけがスキップされます。ジョブの状態は変わらず、後続のサイクルで再試行されます。`SHOW WARM UP JOB WHERE id = <job_id>` を実行して `ErrMsg` と `SyncStats` の失敗件数を確認し、BE のログで原因を調べてください。

**Q. 定期ジョブの実行がタイムアウトするとどうなりますか？**

タイムアウトすると、その回の実行がスキップされます。ジョブ自体は削除されず、次のサイクルで通常どおり実行されます。`StartTime`、`FinishTime`、`FinishBatch`、`AllBatch` を `SHOW WARM UP JOB` で確認すると、直近の実行状況がわかります。

**Q. 複数のソースコンピュートグループから同じ対象コンピュートグループに同期できますか？**

はい。たとえば、コンピュートグループ A とコンピュートグループ C の両方からコンピュートグループ B に同期できます（A -> B と C -> B が共存します）。複数のジョブが同じテーブルを対象にすると、ジョブの管理とメトリクスの解釈が複雑になります。

**Q. テーブル単位のイベント駆動ウォームアップはどのような場合に使いますか？**

対象コンピュートグループが一部のテーブルだけにクエリを実行する場合や、ソースコンピュートグループに多数のテーブルがあっても頻繁にアクセスされるのはそのうちの少数だけである場合に使います。これにより、不要なウォームアップを減らし、不要なデータがキャッシュを占有するのを抑えられます。

**Q. `ON TABLES` を指定しないとどうなりますか？**

`ON TABLES` を指定しない場合は、コンピュートグループ単位のイベント駆動ウォームアップジョブになります。ソースコンピュートグループで対象イベントにより生成された新しいデータがウォームアップをトリガーします。

**Q. `INCLUDE` と `EXCLUDE` を記述する順序は結果に影響しますか？**

いいえ。Doris は最初に、すべての `INCLUDE` ルールに一致するテーブルの和集合を求め、次に `EXCLUDE` ルールに一致するテーブルをすべて除外します。

**Q. ジョブの作成後にルールに一致するテーブルを作成すると、自動的にウォームアップされますか？**

はい。Doris はルールを定期的に再評価します。新しいテーブルがルールに一致する場合は、後続の更新サイクルでウォームアップ範囲に含まれます。デフォルトの更新間隔は 60 秒です。

**Q. テーブルの名前を変更してもウォームアップは継続しますか？**

変更後のテーブル名が `ON TABLES` ルールに引き続き一致するかどうかで決まります。一致する場合はウォームアップが継続します。一致しない場合は、後続の更新サイクルでウォームアップが停止します。

**Q. テーブルのパーティションを一つだけウォームアップできますか？**

テーブル単位のイベント駆動ウォームアップはテーブル単位でフィルタリングするため、`ON TABLES` でパーティションを指定することはできません。ルールに一致したテーブルの新しいデータは、テーブル単位のルールに従って処理されます。

**Q. ウォームアップが機能していることを確認するにはどうすればよいですか？**

次の手順で確認できます。

1. `SHOW WARM UP JOB WHERE id = <job_id>` を実行し、`Status` が `RUNNING` または `FINISHED` になっているか確認します。
2. テーブル単位のイベント駆動ウォームアップでは、`MatchedTables` の内容が想定どおりか確認します。
3. `FinishBatch` と `AllBatch` を比較し、一度限りの同期ジョブまたは定期同期ジョブの進捗を確認します。
4. `SyncStats` を確認し、`gap_size` または詳細メトリクスの `gap_*` が 0 に近づき、`trigger_gap_ms` が増え続けていないことを確かめます。
5. 対象コンピュートグループの BE の Bvar メトリクスを確認し、`file_cache_event_driven_warm_up_finished_segment_num` などの完了カウンターが増え続けていることを確かめます。
6. 対象コンピュートグループで関連するテーブルにクエリを実行し、File Cache のヒット率、FE のメトリクス、BE のログから、リモート読み取りが依然として多いかどうかを確認します。

**Q. 同期間隔や `ON TABLES` ルールなど、同期ジョブの設定はどのように変更しますか？**

現行バージョンでは設定を直接変更できません。最初に `CANCEL WARM UP JOB WHERE id = <job_id>` を実行して既存のジョブをキャンセルしてから、新しいジョブを作成してください。
