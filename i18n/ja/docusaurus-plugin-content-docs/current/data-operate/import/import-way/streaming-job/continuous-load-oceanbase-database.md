---
{
    "title": "テーブル自動作成を利用した OceanBase CDC",
    "language": "ja",
    "sidebar_label": "テーブル自動作成による同期",
    "description": "Streaming Job を使って、OceanBase の MySQL 互換モードで稼働する主キー付きテーブルの全量データと増分データを Doris に継続的に同期する方法を説明します。",
    "keywords": [
        "OceanBase テーブル自動作成による同期",
        "OceanBase CDC",
        "OBBinlog",
        "Doris Streaming Job",
        "継続的データロード",
        "全量同期と増分同期",
        "テーブル自動作成"
    ]
}
---

:::caution 実験的機能

Doris の継続的データロードは実験的機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Procedure + Configuration parameters -->
<!-- Applicable scenario: Mirror an OceanBase database in MySQL compatibility mode to Doris -->

OceanBase CDC でテーブル自動作成による同期を行うには、`FROM OCEANBASE (...) TO DATABASE (...)` を使用します。Doris は OBBinlog サービスを通じて全量データと増分データを読み取り、上流のスキーマに基づいて Doris に Unique Key テーブルを自動作成します。`include_tables` を使って、一つのテーブル、複数のテーブル、またはデータベース内のすべてのテーブルを同期できます。

OceanBase CDC の継続的データロードが現在サポートしているのは、OceanBase の MySQL 互換モードとテーブル自動作成による同期のみです。Oracle 互換モードと SQL マッピング同期はサポートされていません。

### 利用シナリオ {#applicable-scenarios}

- OceanBase のテーブル群やデータベース全体を Doris にミラーリングする。
- 上流のスキーマに基づいて、Doris にターゲットテーブルと主キーを作成させる。
- 初回に全量データロードを行い、その後は増分変更を継続的に同期する。
- SQL 式、行フィルター、データ変換を使わずに、ターゲットテーブルの名前を変更したり、列を除外したりする。

### 機能と制限 {#capabilities-and-limitations}

| 項目 | 説明 |
| --- | --- |
| 互換モード | OceanBase の MySQL 互換モードのみ |
| 同期方式 | テーブル自動作成による同期のみ。SQL マッピング同期はサポートされていません |
| 一貫性セマンティクス | 少なくとも一度（at-least-once） |
| テーブルの種類 | 上流テーブルには主キーが必要です。自動作成される Doris テーブルには Unique Key モデルが使われます |
| 権限 | Load 権限が必要です。ターゲットテーブルが存在しない場合は Create 権限も必要です |
| スキーマ変更 | `ADD COLUMN` と `DROP COLUMN` を同期します。[スキーマ変更の同期](./schema-change-oceanbase.md)を参照してください |
| データ型 | MySQL 互換の型変換を使用します。[データ型マッピング](./data-type-mapping-oceanbase.md)を参照してください |

## 前提条件 {#prerequisites}

ジョブを作成する前に、以下の条件を満たしていることを確認してください。

1. OceanBase が MySQL 互換モードで稼働していること。Doris はジョブの作成時に `SHOW VARIABLES LIKE 'ob_compatibility_mode'` を実行して互換モードを確認します。
2. OBBinlog サービスがデプロイ済みで利用できること。サービスの MySQL プロトコルのエンドポイントで `SHOW MASTER STATUS` を実行すると、有効な binlog ファイルと位置が返ります。
3. Doris の FE、BE、CDC Client から OBBinlog サービスにアクセスできること。
4. 互換性のある MySQL Connector/J ドライバーが利用でき、`jdbc_url` が `jdbc:mysql://` で始まっていること。
5. ソース側のアカウントで、同期範囲内のテーブル、スキーマ、binlog を読み取れること。
6. 同期対象となるすべての上流テーブルに主キーがあること。

## クイックスタート {#quick-start}

### 手順 1: データロードジョブを作成する {#step-1-create-a-load-job}

次の例では、`users` テーブルと `orders` テーブルを `source_db` から同期します。

```sql
CREATE JOB oceanbase_db_sync
ON STREAMING
FROM OCEANBASE (
    "jdbc_url" = "jdbc:mysql://127.0.0.1:2883",
    "driver_url" = "mysql-connector-j-8.4.0.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "root@test",
    "password" = "123456",
    "database" = "source_db",
    "include_tables" = "users,orders",
    "offset" = "initial"
)
TO DATABASE target_db (
    "table.create.properties.replication_num" = "1"
);
```

- `jdbc_url` には OBBinlog サービスの MySQL プロトコル用ポートを指定します。デプロイ環境で設定されているポートを使用してください。
- `offset = "initial"` を指定すると、まず既存の行をデータロードし、その後は binlog の変更を継続的に同期します。
- `include_tables` を省略すると、`database` 内で条件を満たすすべてのテーブルが同期されます。
- 単一 BE 構成では、`replication_num` を `1` に設定します。本番環境では、クラスターの規模に応じてレプリカ数を設定してください。

### 手順 2: データロードの状態を確認する {#step-2-check-load-status}

```sql
SELECT Name, Status, CurrentOffset, ErrorMsg
FROM jobs("type" = "insert")
WHERE Name = "oceanbase_db_sync";
```

ジョブが正常に稼働している場合、`Status` は `RUNNING` になります。

```text
+-------------------+---------+-----------------------------------------------+----------+
| Name              | Status  | CurrentOffset                                 | ErrorMsg |
+-------------------+---------+-----------------------------------------------+----------+
| oceanbase_db_sync | RUNNING | {"file":"binlog.000001","pos":"154", ...} | NULL     |
+-------------------+---------+-----------------------------------------------+----------+
```

### 手順 3: 増分同期を確認する {#step-3-verify-incremental-sync}

OceanBase のソーステーブルに対して `INSERT`、`UPDATE`、または `DELETE` を実行します。その後、対応する Doris テーブルにクエリを実行し、変更が同期されたことを確認します。

```sql
SELECT * FROM target_db.users ORDER BY id;
```

ジョブの一時停止、再開、削除、およびタスクのクエリについては、[継続的データロードの概要](./continuous-load-overview.md#common-operations)を参照してください。

### 同期対象テーブルを変更する {#change-the-tables-to-sync}

4.2.0 以降では、ジョブが増分オフセットをコミットし、そのジョブを一時停止した後で `include_tables` を変更できます。`orders` の同期を停止して `users` の同期を続けるには、一覧に `users` だけを指定します。`orders` のターゲットテーブルにある既存データは保持されます。[CDC の同期対象テーブルを変更する手順](./continuous-load-overview.md#change-include-tables)に従って、オフセットを確認し、ジョブを一時停止して、実行中のタスクが完了するまで待ちます。その後、同期対象のテーブルをすべて指定して変更を送信します。

```sql
ALTER JOB oceanbase_db_sync
FROM OCEANBASE ("include_tables" = "users")
TO DATABASE target_db;
RESUME JOB WHERE jobname = 'oceanbase_db_sync';
```

ジョブを再開すると、一覧に指定されたテーブルのみが同期されます。引き続き同期対象となるテーブルは、コミット済みの増分オフセットから同期を続けます。新たに追加されたテーブルについては、Doris がまずテーブルごとにスナップショットを取得します。

## データソースのパラメータ {#data-source-parameters}

| パラメータ | 必須 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `jdbc_url` | はい | - | OBBinlog サービスへの JDBC 接続文字列。`jdbc:mysql://` で始まる必要があります。 |
| `driver_url` | はい | - | MySQL Connector/J ドライバーの JAR ファイルへのパス。ファイル名、ローカルの絶対パス、HTTP URL を指定できます。4.1.6 / 4.2.0 以降、HTTP および HTTPS の URL を指定するにはグローバルな `ADMIN` 権限が必要です。この権限がない場合は、事前にインストールされたドライバーを使用してください。 |
| `driver_class` | はい | - | MySQL JDBC ドライバークラス。たとえば `com.mysql.cj.jdbc.Driver` を指定します。 |
| `user` | はい | - | OceanBase のユーザー名。OceanBase が定めるユーザー名の形式に従って、テナント情報を含めてください。 |
| `password` | はい | - | OceanBase ユーザーのパスワード。 |
| `database` | はい | - | OceanBase のデータベース名。 |
| `include_tables` | いいえ | - | 同期対象のテーブル名をカンマ区切りで指定します。省略すると、データベース内のすべてのテーブルが同期されます。 |
| `exclude_tables` | いいえ | - | 同期対象から除外するテーブル名をカンマ区切りで指定します。このパラメータは `include_tables` が設定されていない場合にのみ有効です。 |
| `table.<table_name>.target_table` | いいえ | ソーステーブル名 | 指定したソーステーブルに対応する Doris のターゲットテーブル名を設定します。 |
| `table.<table_name>.exclude_columns` | いいえ | - | ソーステーブルから除外する非キー列をカンマ区切りで指定します。指定する列はソーステーブルに存在する必要があり、主キー列は指定できません。 |
| `offset` | いいえ | `latest` | 同期の開始位置。`initial` は全量同期と増分同期、`snapshot` は全量同期のみ、`earliest` は利用可能な最も古い binlog 位置からの同期、`latest` はジョブ起動後の変更のみの同期です。`{"file":"binlog.000001","pos":"154"}` のように位置を正確に指定することもできます。 |
| `snapshot_split_size` | いいえ | `40960` | 全量同期フェーズで各スプリットに含める行数。正の整数を指定してください。 |
| `snapshot_parallelism` | いいえ | 自動（`1` は 4.1.6 より前のデフォルト値） | スナップショットフェーズで、テーブル自動作成による同期のタスクが同時にスケジュールできるスプリットの最大数。正の整数を指定してください。4.2.1 以降のデフォルト値は、タスクを実行する BE の CPU コア数の四分の一を小数点以下で切り捨てた値で、最小値は 1 です。FE パラメータ [streaming_cdc_max_snapshot_parallelism](../../../../admin-manual/config/fe-config.md#streaming_cdc_max_snapshot_parallelism) により、明示的に指定した値と自動で算出した値の両方に上限が適用されます。デフォルトの上限は 16 です。`server_id` を設定し、`snapshot_parallelism` を省略すると、自動で算出される値は利用可能な ID の数によっても制限されます。 |
| `skip_snapshot_backfill` | いいえ | `true` | スナップショットフェーズで binlog のバックフィルをスキップするかどうかを指定します。テーブル自動作成による同期では、少なくとも一度（at-least-once）のセマンティクスが適用されます。 |
| `server_id` | いいえ | 自動生成 | CDC リーダーのサーバー ID。`5400` のような単一の値、または `5400-5408` のような閉区間を指定できます。区間内には少なくとも `snapshot_parallelism` 個の ID が必要です。 |
| `ssl_mode` | いいえ | `disable` | SSL モード。有効な値は `disable`、`require`、`verify-ca` です。 |
| `ssl_rootcert` | 条件付きで必須 | - | `ssl_mode` が `verify-ca` の場合に必須です。`FILE:<file_name>` 形式で指定し、ファイルはあらかじめ [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md) でアップロードしてください。 |

`schema`、`slot_name`、`publication_name` パラメータはサポートされていません。いずれかを指定すると、ジョブの作成に失敗します。

## リファレンスマニュアル {#reference-manual}

### データロード文 {#load-statement}

```sql
CREATE JOB <job_name>
[job_properties]
ON STREAMING
[COMMENT <comment>]
FROM OCEANBASE (
    [source_properties]
)
TO DATABASE <target_db> (
    [target_properties]
);
```

| モジュール | 説明 |
| --- | --- |
| `job_name` | ジョブ名。 |
| `job_properties` | `max_interval` や `compute_group` などの共通ジョブパラメータ。 |
| `comment` | ジョブのコメント。 |
| `source_properties` | OceanBase のデータソースパラメータ。 |
| `target_properties` | Doris のターゲットデータベースのパラメータ。 |

### Doris のターゲットデータベースのパラメータ {#doris-target-database-parameters}

| パラメータ | デフォルト値 | 説明 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris がテーブルを作成する際にテーブルプロパティを追加します。たとえば `table.create.properties.replication_num` を指定できます。 |
| `load.strict_mode` | `false` | Stream Load の厳格モードを有効にするかどうかを指定します。 |
| `load.max_filter_ratio` | `0` | サンプリングウィンドウ内で許容される最大フィルター率。指定できる範囲は `[0, 1]` です。フィルター率が設定値を超えると、ジョブは一時停止します。 |

## 注意事項とベストプラクティス {#considerations-and-best-practices}

- 本番環境で同期範囲を広げる前に、少数のテーブルを使って OBBinlog への接続、データ型のマッピング、増分同期の遅延を確認してください。
- 後から追加された無関係なテーブルが自動的に同期されないように、`include_tables` で同期範囲を明示してください。
- サポート対象外の非キー列は `table.<table_name>.exclude_columns` で除外してください。主キー列は除外できません。
- サポートされていないスキーマ変更を行う場合は、事前にジョブを一時停止し、Doris テーブルに互換性のある変更を適用してからジョブを再開してください。
- `CurrentOffset`、`LagBytes`、`ErrorMsg` を監視し、ジョブの処理が進み続けていることと、自動で一時停止されていないことを確認してください。

## よくある質問 {#faq}

**Q1: OceanBase の Oracle 互換モードはサポートされていますか？**

いいえ。Doris はジョブの作成時に `ob_compatibility_mode` を確認し、MySQL 互換モード以外ではジョブの作成を拒否します。

**Q2: SQL マッピング同期はサポートされていますか？**

いいえ。OceanBase で現在サポートされているのは、`FROM OCEANBASE (...) TO DATABASE (...)` を使用したテーブル自動作成による同期のみです。

**Q3: ジョブ開始後に発生した変更のみを同期するにはどうすればよいですか？**

`offset` を `latest` に設定します。ジョブが `RUNNING` になる前から存在する行は、スナップショットによるデータロードの対象外です。

**Q4: 既存のターゲットテーブルは上書きされますか？**

いいえ。テーブル自動作成では、すでに存在するターゲットテーブルの作成をスキップします。そのテーブルの主キーと列の型がソーステーブルと互換性を持つことを確認してください。

## 関連ドキュメント {#related-documents}

- [継続的データロードの概要](./continuous-load-overview.md)
- [OceanBase のスキーマ変更の同期](./schema-change-oceanbase.md)
- [OceanBase のデータ型マッピング](./data-type-mapping-oceanbase.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
