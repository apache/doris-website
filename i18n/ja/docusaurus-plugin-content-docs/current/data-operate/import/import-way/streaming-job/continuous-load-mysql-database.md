---
{
    "title": "テーブル自動作成による MySQL CDC 同期",
    "language": "ja",
    "sidebar_label": "テーブル自動作成による同期",
    "description": "Doris Streaming Job で MySQL テーブルを同期する方法を、テーブルの自動作成、フィルタリング、オフセット、スナップショット、SSL、データ品質管理の設定とともに説明します。",
    "keywords": [
        "テーブル自動作成による MySQL 同期",
        "MySQL データベース全体の同期",
        "Doris Streaming Job",
        "Flink CDC",
        "MySQL CDC リアルタイム同期",
        "継続データロード",
        "全量同期と増分同期",
        "テーブルの自動作成"
    ]
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能であり、Doris 4.1.5 以降でサポートされます。

:::

<!-- Knowledge type: Procedure + Configuration parameters -->
<!-- Applicable scenario: Mirror sync of a whole MySQL database to Doris -->

テーブル自動作成による同期には、Doris ネイティブの `FROM MYSQL (...) TO DATABASE (...)` DDL を使用します。同期先は Doris データベースです。Doris は同期元のテーブルスキーマをもとに、対応する同期先テーブルを自動作成します。`include_tables` を使って、一つのテーブル、複数のテーブル、すべてのテーブルのいずれを同期するか指定できます。初回の同期では、Doris が同期元と同じ主キーを持つ同期先テーブルを自動作成します。SQL による処理が不要で、同期先のテーブルスキーマを同期元に自動で追従させたいミラーリング用途に適しています。

[Flink CDC](https://github.com/apache/flink-cdc) の機能を組み込むことで、Doris は MySQL から変更ログを読み取り、テーブル群の全量データと増分データを Stream Load で Doris に継続的に書き込みます。テーブル自動作成による同期では、同期元テーブルごとに同期先テーブル名を指定したり、主キー以外の列を除外したりできます。SQL 式、行のフィルタリング、データ変換が必要な場合は、[SQL マッピングによる MySQL CDC 同期](./continuous-load-mysql-table.md)を参照してください。

### 適用シナリオ {#applicable-scenarios}

- MySQL から Doris へ、テーブル群またはデータベース全体をミラーリングする必要がある。
- 手動でテーブルを作成せずに、同期元をもとに同期先のテーブルスキーマと主キーを自動で作成したい。
- SQL 式、行のフィルタリング、データ変換は不要で、同期先テーブルの名前変更や列の除外だけで足りる。
- 初回の全量データによる初期化と、増分変更の継続的な受信の両方に対応する必要がある。

### 機能と制約 {#capabilities-and-limitations}

| 項目 | 説明 |
| --- | --- |
| 整合性のセマンティクス | 現時点で保証されるのは at-least-once セマンティクスのみです。 |
| テーブルの種類 | 同期できるのは主キーを持つ同期元テーブルのみです。自動作成される同期先テーブルには Unique Key モデルが使用されます。 |
| 権限 | Load 権限が必要です。同期先テーブルが存在しない場合は、Create 権限も必要です。 |
| テーブルの自動作成 | 同期先テーブルがすでに存在する場合は、作成をスキップします。必要に応じてテーブルスキーマをカスタマイズできます。 |
| データ処理 | 同期先テーブルの名前変更と、主キー以外の列の除外に対応しています。SQL 式、行のフィルタリング、データ変換には対応していません。 |

## 前提条件 {#prerequisites}

テーブル自動作成による同期ジョブを作成する前に、以下を確認してください。

1. Doris クラスターがデプロイされており、Load 権限があること。テーブルを自動作成する場合は、Create 権限も必要です。
2. MySQL のバージョンと互換性のある JDBC ドライバーの JAR ファイルがアップロードされており、ファイル名、ローカルの絶対パス、HTTP アドレスのいずれかで参照できること。詳しくは [JDBC Catalog の概要](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)を参照してください。
3. MySQL で binlog が有効になっており、アカウントに binlog の読み取り権限があること。
4. データベース全体を同期するか、`include_tables` で指定したテーブルだけを同期するかが決まっていること。

## クイックスタート {#quick-start}

<!-- Knowledge type: Procedure -->

### ステップ 1　データロードジョブを作成する {#step-1-create-a-load-job}

`<sync-user>` と `<sync-password>` を、同期元の MySQL で作成した同期アカウントのユーザー名とパスワードに置き換えます。ユーザー名の末尾の `@host` は省略してください。

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) を使って、継続データロードジョブを作成します。

```sql
CREATE JOB multi_table_sync
ON STREAMING
FROM MYSQL (
        "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
        "driver_url" = "mysql-connector-java-8.0.25.jar",
        "driver_class" = "com.mysql.cj.jdbc.Driver",
        "user" = "<sync-user>",
        "password" = "<sync-password>",
        "database" = "test",
        "include_tables" = "user_info,order_info",
        "offset" = "initial"
)
TO DATABASE target_test_db (
    "table.create.properties.replication_num" = "1"  -- Set to 1 for single-BE deployment
)
```

上の例で指定した項目の意味は以下のとおりです。

- `database` は同期元の MySQL データベースを指定します。`include_tables` には、同期対象のテーブル名をカンマ区切りで指定します。データベース全体を同期する場合は、ジョブ作成時にこのプロパティを省略します。
- `offset = "initial"` を指定すると、最初に全量データで初期化してから増分同期に切り替わります。増分データだけを同期する場合は `latest` に変更します。
- `TO DATABASE target_test_db` は同期先の Doris データベースを指定します。`table.create.properties.*` を使って、自動作成されるテーブルのプロパティ（レプリカ数など）を設定します。

### ステップ 2　データロードの状態を確認する {#step-2-check-load-status}

Streaming Job の実行状態は、`jobs("type"="insert")` テーブル関数を使ったクエリで確認できます。

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING"
             Id: 1765332859199
             Name: multi_table_sync
          Definer: root
      ExecuteType: STREAMING
RecurringStrategy: \N
           Status: RUNNING
       ExecuteSql: FROM MYSQL('include_tables'='user_info,order_info','database'='test','driver_class'='com.mysql.cj.jdbc.Driver','driver_url'='mysql-connector-java-8.0.25.jar','offset'='initial','jdbc_url'='jdbc:mysql://127.0.0.1:3306','user'='<sync-user>' ) TO DATABASE target_test_db ('table.create.properties.replication_num'='1')
       CreateTime: 2025-12-10 10:19:35
 SucceedTaskCount: 1
  FailedTaskCount: 0
CanceledTaskCount: 0
          Comment: 
       Properties: \N
    CurrentOffset: {"ts_sec":"1765284495","file":"binlog.000002","pos":"9350","kind":"SPECIFIC","splitId":"binlog-split","row":"1","event":"2","server_id":"1"}
        EndOffset: \N
    LoadStatistic: {"scannedRows":24,"loadBytes":1146,"fileNumber":0,"fileSize":0}
         ErrorMsg: \N
```

確認する主なフィールドは以下のとおりです。

- `Status` はジョブ全体の状態を示します（例 `RUNNING`）。
- `CurrentOffset` は現在の binlog 読み取り位置を示します。同期の進捗を追跡する際に確認します。
- `LoadStatistic` は、スキャンした行数や書き込んだバイト数などのデータロード統計を示します。
- `ErrorMsg` はエラーメッセージを示します。ジョブに問題が発生したときにまず確認するフィールドです。

### ステップ 3　データロードジョブを変更する {#step-3-modify-the-load-job}

認証情報をローテーションする場合など、データソースの接続設定を更新するには、ジョブを一時停止し、ステータスが `PAUSED` であることを確認してから `ALTER JOB` を実行します。

```sql
ALTER JOB <job_name>
FROM MYSQL (
    "user" = "<sync-user>",
    "password" = "<sync-password>"
)
TO DATABASE target_test_db
```

一時停止、再開、削除、タスクの表示など、ジョブの一般的な操作については、[継続データロードの概要](./continuous-load-overview.md)を参照してください。

### 同期対象のテーブルを変更する

4.2.0 以降は、ジョブが増分オフセットをコミットした後にジョブを一時停止すると、`include_tables` を変更できます。上記のジョブに `payment_info` を追加する場合は、新しい一覧にも `user_info` と `order_info` を含めます。[steps for changing CDC tables](./continuous-load-overview.md#change-include-tables) に従って、オフセットを確認し、ジョブを一時停止して、実行中のタスクが完了するまで待ちます。その後、同期対象のテーブルをすべて含む一覧を送信します。

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

ジョブを再開すると、一覧にあるテーブルのみが同期されます。一覧に残したテーブルは、コミット済みの増分オフセットから同期を続けます。新たに追加したテーブルについては、Doris がそれぞれ最初にスナップショットを取得します。

## データソースのパラメータ {#data-source-parameters}

<!-- Knowledge type: Configuration parameters -->

MySQL の同期元（`FROM MYSQL`）では、以下のパラメータを使用できます。接続情報、データベース名、ドライバー情報は必須です。

| パラメータ | 必須 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `jdbc_url` | はい | - | MySQL の JDBC 接続文字列。 |
| `driver_url` | はい | - | JDBC ドライバーの JAR ファイルへのパス。ファイル名、ローカルの絶対パス、HTTP URL を指定できます。詳しくは [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md) を参照してください。4.1.6 / 4.2.0 以降、HTTP および HTTPS の URL を指定するにはグローバルな `ADMIN` 権限が必要です。この権限がない場合は、事前にインストールされたドライバーを使用してください。 |
| `driver_class` | はい | - | JDBC ドライバーのクラス名。たとえば `com.mysql.cj.jdbc.Driver` を指定します。 |
| `user` | はい | - | 同期元データベースの同期アカウントのユーザー名。末尾の `@host` は省略します。 |
| `password` | はい | - | 同じ同期アカウントのパスワード。 |
| `database` | はい | - | MySQL データベース名。 |
| `include_tables` | いいえ | - | 同期するテーブルの名前をカンマ区切りで指定します。未設定の場合は、データベース内のすべてのテーブルを同期します。 |
| `exclude_tables` | いいえ | - | 同期しないテーブルの名前をカンマ区切りで指定します。このパラメータは `include_tables` が未設定の場合にのみ有効です。 |
| `table.<table_name>.target_table` | いいえ | 同期元テーブル名 | 同期元テーブルに対応する Doris の同期先テーブル名を指定します。`<table_name>` は同期元テーブル名です。 |
| `table.<table_name>.exclude_columns` | いいえ | - | 同期しない同期元の列をカンマ区切りで指定します。指定する列は実在する必要があり、主キー列は指定できません。 |
| `offset` | いいえ | `latest` | 開始オフセット。`initial` は全量同期と増分同期を行います。`earliest` は利用可能な最も古い Binlog オフセットから開始します。`latest` はジョブ開始後の変更のみを同期します。`{"file":"binlog.000001","pos":"154"}` や `{"gtids":"<gtid_set>"}` のように、JSON で正確なオフセットを指定することもできます。全量同期のみを行う `snapshot` も使用できます。 |
| `snapshot_split_size` | いいえ | `40960` | スプリットのサイズ（行数）。全量同期時に、テーブルは複数のスプリットに分割されます。正の整数を指定してください。 |
| `snapshot_parallelism` | いいえ | 自動（4.1.6 より前は `1`） | スナップショットフェーズで、テーブル自動作成同期のタスクが同時にスケジュールできるスプリット数の上限。正の整数を指定してください。4.2.1 以降は、タスクを実行する BE の CPU コア数の四分の一を求め、小数点以下を切り捨てた値がデフォルトです。最小値は 1 です。FE パラメータ [streaming_cdc_max_snapshot_parallelism](../../../../admin-manual/config/fe-config.md#streaming_cdc_max_snapshot_parallelism) により、明示的に指定した値と自動で決まる値の両方に、デフォルトで 16 の上限が適用されます。`server_id` を指定して `snapshot_parallelism` を省略した場合、自動で決まる値には、利用可能な ID の数による上限も適用されます。 |
| `server_id` | いいえ | 自動生成 | MySQL CDC リーダーのサーバー ID。`5400` のような単一の値、または `5400-5408` のような閉区間を指定できます。範囲の幅は `snapshot_parallelism` 以上である必要があります。 |
| `ssl_mode` | いいえ | `disable` | SSL モード。指定できる値は `disable`、`require`、`verify-ca` です。 |
| `ssl_rootcert` | 条件付きで必須 | - | `FILE:<file_name>` 形式の CA 証明書ファイル。`ssl_mode` が `verify-ca` の場合に必須です。あらかじめ [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md) を使ってファイルをアップロードしてください。 |

`include_tables` と `exclude_tables` の両方を設定すると、`include_tables` が優先されます。以下の `FROM MYSQL` のパラメータ設定では、`orders` と `customers` を同期し、`orders` を `ods_orders` に書き込みます。主キー以外の列 `internal_note` を除外し、CA 検証を有効にします。

```sql
"include_tables" = "orders,customers",
"table.orders.target_table" = "ods_orders",
"table.orders.exclude_columns" = "internal_note",
"server_id" = "5400-5403",
"ssl_mode" = "verify-ca",
"ssl_rootcert" = "FILE:ca.pem"
```

## リファレンスマニュアル {#reference-manual}

### データロード文 {#load-statement}

<!-- Knowledge type: Syntax reference -->

テーブル自動作成による同期ジョブを作成する構文は以下のとおりです。

```sql
CREATE JOB <job_name>
[job_properties]
ON STREAMING
[ COMMENT <comment> ]
FROM MYSQL (
    [source_properties]
)
TO DATABASE <target_db> (
    [target_properties]
)
```

各構成要素の説明は以下のとおりです。

| 構成要素 | 説明 |
| --- | --- |
| job_name | ジョブ名 |
| job_properties | ジョブの共通データロードパラメータを指定します。 |
| comment | ジョブの説明や備考を記述します。 |
| source_properties | MySQL の同期元に関するパラメータです。 |
| target_properties | Doris の同期先データベースに関するパラメータです。 |

`job_properties` では `max_interval` と `compute_group` を指定できます。詳しくは[ジョブ共通のデータロード設定パラメータ](./continuous-load-overview.md#job-common-load-configuration-parameters)を参照してください。テーブル自動作成モードでは `session.*` を使用しません。

### Doris の同期先データベースの設定パラメータ {#doris-target-database-configuration-parameters}

<!-- Knowledge type: Configuration parameters -->

`TO DATABASE` では、以下のオプションパラメータを使用できます。

| パラメータ | デフォルト値 | 説明 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris がテーブルを作成する際にテーブルプロパティを追加します。たとえば `table.create.properties.replication_num` を指定できます。 |
| `load.strict_mode` | `false` | Stream Load による書き込みで厳格モードを有効にするかどうかを指定します。指定できる値は `true` と `false` です。 |
| `load.max_filter_ratio` | `0` | サンプリングウィンドウ内で許容される最大フィルタ比率。値の範囲は `[0, 1]` です。`0` はエラー行のフィルタリングを許可しないことを意味します。サンプリングウィンドウは `max_interval * 10` 秒です。ウィンドウ内の全行に占めるエラー行の割合がこの値を超えると、ジョブが一時停止します。 |

## よくある質問 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. テーブル自動作成による同期では、主キーのないテーブルも同期できますか？**

いいえ。現時点では、主キーを持つテーブル（Unique Key）のみをサポートしています。初回の同期では、Doris が同期元の主キーをもとに、主キーを持つ同期先テーブルを自動作成します。

**Q2. 同期先テーブルがすでに存在する場合、上書きされますか？**

いいえ。同期先テーブルがすでに存在する場合、自動作成フェーズではテーブルの作成をスキップします。用途に応じてテーブルスキーマをカスタマイズできます。

**Q3. 全量データによる初期化をせずに、増分データだけを同期するにはどうすればよいですか？**

`offset` パラメータを `latest` に設定します。ジョブは全量同期フェーズをスキップし、最新の binlog 位置から直接読み取りを開始します。

**Q4. テーブル自動作成による同期と SQL マッピングによる同期は、どう使い分けますか？**

- ミラーリングやテーブルの自動作成が必要な場合、または同期先のテーブルスキーマを同期元と一致させたい場合は、テーブル自動作成による同期を使用します。
- 同期先テーブルの名前変更や、主キー以外の列の除外だけが必要な場合は、テーブル自動作成による同期を使用します。
- SQL 式、行のフィルタリング、データ変換が必要な場合は、[SQL マッピングによる MySQL CDC 同期](./continuous-load-mysql-table.md)を使用します。

**Q5. 単一の BE でのデプロイでテーブルの作成に失敗した場合は、どうすればよいですか？**

レプリカ数を 1 に設定するには、`TO DATABASE` で `"table.create.properties.replication_num" = "1"` を明示的に指定します。

## 関連ドキュメント {#related-documents}

- [継続データロードの概要](./continuous-load-overview.md)
- [SQL マッピングによる MySQL CDC 同期](./continuous-load-mysql-table.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
- [JDBC Catalog の概要](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)
- [Flink CDC](https://github.com/apache/flink-cdc)
