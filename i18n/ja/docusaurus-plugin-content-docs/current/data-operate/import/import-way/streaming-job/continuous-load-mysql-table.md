---
{
    "title": "SQL マッピングによる MySQL CDC 同期",
    "language": "ja",
    "sidebar_label": "SQL マッピング同期",
    "description": "Doris Streaming Jobs と CDC Stream TVF を使い、SQL マッピングで MySQL テーブルを同期する方法を説明します。全量同期と増分同期のオフセット、SSL、削除操作の扱いも取り上げます。",
    "keywords": [
        "MySQL から Doris への同期",
        "SQL マッピング同期",
        "CDC Stream TVF",
        "Streaming Job",
        "Binlog 増分同期",
        "at-least-once",
        "Flink CDC",
        "INSERT INTO SELECT"
    ]
}
---

:::caution 実験的な機能

Doris の継続データロードは実験的な機能で、Doris 4.1.5 からサポートされています。

:::

<!-- Knowledge type: Operation steps / Configuration parameters -->
<!-- Applicable scenario: Real-time sync of a single MySQL table to Doris with column mapping or data transformation -->

SQL マッピング同期では、ジョブと [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md) を組み合わせ、**既存の** Doris テーブルを同期先に指定します（`INSERT INTO tbl SELECT * FROM cdc_stream(...)`）。Doris SQL を使うと、同期処理の中で列のマッピング、フィルタリング、データ変換を行えます。データ加工が必要なリアルタイム同期に適しています。

Doris は [Flink CDC](https://github.com/apache/flink-cdc) の読み取り機能を利用して、MySQL から変更ログ（Binlog）を読み取り、同期元テーブルから同期先テーブルへ **全量同期と増分同期** を行います。Doris で下流のテーブルを自動作成し、データベース単位でテーブル群を同期する場合は、[テーブル自動作成による MySQL CDC 同期](./continuous-load-mysql-database.md)を参照してください。

### 適用シナリオ {#applicable-scenarios}

- MySQL の単一テーブルを、スキーマが設計済みの Doris テーブルへ継続的に同期する場合
- 同期中に列の絞り込み、列のマッピング、フィールド名の変更、データ変換が必要な場合

### 前提条件 {#prerequisites}

| 項目 | 説明 |
| ------ | ---- |
| Doris のバージョン | 4.1.5 以降 |
| テーブルの種類 | 上流の同期元テーブルには主キーが必要です。Doris の同期先テーブルには Unique Key モデルを使用する必要があります。 |
| ユーザー権限 | `Load` 権限が必要です。 |
| MySQL の設定 | MySQL 側で Binlog を有効にする必要があります。[Configuration Guide](./continuous-load-overview.md#supported-data-sources-and-sync-modes) を参照してください。 |
| セマンティクスの保証 | 4.2.1 以降のデフォルトは at-least-once です。 |

## クイックスタート {#quick-start}

以下の最小構成の実行例では、ジョブを作成してからステータスを確認するまでの流れを示します。

### ステップ 1：データロードジョブの作成 {#step-1-create-the-import-job}

同期元の MySQL に作成した同期用アカウントのユーザー名とパスワードで、`<sync-user>` と `<sync-password>` をそれぞれ置き換えます。ユーザー名の末尾の `@host` は省略します。

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) を使って、継続データロードジョブを作成します。

```sql
CREATE JOB mysql_single_sync
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM cdc_stream(
    "type" = "mysql",
    "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
    "driver_url" = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "source_db",
    "table" = "source_table",
    "offset" = "initial"
)
```

### ステップ 2：データロードのステータス確認 {#step-2-check-the-import-status}

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

### ステップ 3：ジョブの操作 {#step-3-job-operations}

一時停止、再開、削除、タスクの表示など、一般的な操作については、[継続データロードの概要](./continuous-load-overview.md)を参照してください。

## パラメーターリファレンス {#parameter-reference}

### データソースパラメーター {#data-source-parameters}

CDC Stream TVF は、以下の MySQL データソースパラメーターをサポートします。

| パラメーター | 必須 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `type` | はい | - | データソースの種類です。`mysql` を指定します。 |
| `jdbc_url` | はい | - | MySQL の JDBC 接続文字列です。 |
| `driver_url` | はい | - | JDBC ドライバーの JAR ファイルへのパスです。ファイル名、ローカルの絶対パス、または HTTP URL を指定できます。詳細は [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md) を参照してください。4.1.6 / 4.2.0 以降、HTTP および HTTPS の URL を指定するにはグローバル `ADMIN` 権限が必要です。この権限がない場合は、事前にインストールされているドライバーを使用してください。 |
| `driver_class` | はい | - | JDBC ドライバーのクラス名です。例えば `com.mysql.cj.jdbc.Driver` を指定します。 |
| `user` | はい | - | 同期元データベースの同期用アカウントのユーザー名です。末尾の `@host` は省略します。 |
| `password` | はい | - | 同じ同期用アカウントのパスワードです。 |
| `database` | はい | - | MySQL データベース名です。 |
| `table` | はい | - | 同期するテーブルの名前です。各 SQL マッピングジョブで指定できる同期元テーブルは一つです。 |
| `offset` | はい | - | 開始オフセットです。`initial` は全量同期と増分同期を行い、`snapshot` は全量同期のみを行います。`earliest` は利用可能な最も古い Binlog オフセットから開始し、`latest` はジョブの起動後に発生した変更のみを同期します。`{"file":"binlog.000001","pos":"154"}` や `{"gtids":"<gtid_set>"}` のように、JSON 形式で正確なオフセットを指定することもできます。 |
| `snapshot_split_size` | いいえ | `40960` | スプリットのサイズを行数で指定します。全量同期時はテーブルを複数のスプリットに分割します。正の整数を指定してください。 |
| `snapshot_parallelism` | いいえ | `1` | 全量同期フェーズの並列度です。タスクが一度にスケジュールするスプリット数の上限を指定します。正の整数を指定してください。 |
| `skip_snapshot_backfill` | いいえ | `true`（4.2.1 以降） | スナップショット取得時に Binlog のバックフィルをスキップするかどうかを指定します。exactly-once 配信を行うには、`false` に設定してバックフィルを有効にします。コンピュートとストレージを分離したモードでは、バックフィルを有効にしたスプリットが多すぎると、コミットに失敗することがあります。 |
| `server_id` | いいえ | 自動生成 | MySQL CDC リーダーのサーバー ID です。`5400` のような単一の値、または `5400-5408` のような閉区間を指定できます。範囲の幅は `snapshot_parallelism` 以上である必要があります。 |
| `ssl_mode` | いいえ | `disable` | SSL モードです。指定できる値は `disable`、`require`、`verify-ca` です。 |
| `ssl_rootcert` | 条件付きで必須 | - | CA 証明書ファイルを `FILE:<file_name>` 形式で指定します。`ssl_mode` が `verify-ca` の場合に必須です。先に [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md) でファイルをアップロードしてください。 |
| `include_delete_sign` | いいえ | `false` | TVF が `__DORIS_DELETE_SIGN__` 列を追加で出力するかどうかを指定します。上流の DELETE 操作を同期し、Doris の主キー付きテーブルに削除を反映するには、`true` に設定します。 |

`include_delete_sign` を有効にする場合、同期先には Merge-on-Write の Unique Key テーブルを使用し、`__DORIS_DELETE_SIGN__` 列を INSERT の対象列リストと SELECT リストの両方で明示的にマッピングする必要があります。

```sql
CREATE JOB mysql_cdc_with_delete
ON STREAMING
DO
INSERT INTO db1.target_table (id, value, __DORIS_DELETE_SIGN__)
SELECT id, value, __DORIS_DELETE_SIGN__
FROM cdc_stream(
    "type" = "mysql",
    "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
    "driver_url" = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "source_db",
    "table" = "source_table",
    "offset" = "initial",
    "include_delete_sign" = "true"
);
```

### ジョブ設定パラメーター {#job-configuration-parameters}

以下のパラメーターは `CREATE JOB ... PROPERTIES (...)` で設定します。

| パラメーター | デフォルト値 | 説明 |
| --- | --- | --- |
| `max_interval` | `10` | 上流に新しいデータがないときのスケジューリング間隔を秒単位で指定します。1 以上の整数を指定してください。 |
| `compute_group` | 現在のセッションのコンピュートグループ、またはユーザーのデフォルトのコンピュートグループ | コンピュートとストレージを分離したモードでのみサポートされます。ジョブを実行するコンピュートグループを指定します。ユーザーには、そのコンピュートグループに対する USAGE 権限が必要です。 |
| `session.<variable_name>` | 対応するセッション変数のデフォルト値 | INSERT タスクのセッション変数を設定します。データロード用の変数については、[Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md#import-configuration-parameters) を参照してください。 |

ジョブプロパティの `offset` は、`ALTER JOB` で CDC の読み取り位置をリセットするときに使用します。このプロパティの詳細と適用される制約の一覧については、[ジョブ共通のデータロード設定パラメーター](./continuous-load-overview.md#job-common-load-configuration-parameters)を参照してください。新しいジョブの初期位置は `cdc_stream(...)` で設定する必要があります。

## よくある質問 {#faq}

**Q1：SQL マッピング同期とテーブル自動作成による同期の違いは何ですか？**

- SQL マッピング同期では、同期先の Doris テーブルを**事前に作成**する必要があります。列のマッピングやデータ変換に対応しており、きめ細かなデータ加工が必要な場合に適しています。
- テーブル自動作成による同期では、Doris が下流のテーブルを**自動作成**し、データベース単位でまとめて同期します。詳細は [テーブル自動作成による MySQL CDC 同期](./continuous-load-mysql-database.md)を参照してください。

**Q2：主キーのないテーブルを同期先にできますか？**

上流の同期元テーブルには主キーが必要です。現時点では、Doris の同期先テーブルには Unique Key モデルを使用する必要があります。

**Q3：過去のデータの全量同期を省き、増分データだけを同期するにはどうすればよいですか？**

`offset` パラメーターを `latest` に設定します。ジョブは全量同期フェーズをスキップし、Binlog の増分データのみを同期します。

**Q4：全量同期に時間がかかりすぎる場合は、どうすれば改善できますか？**

以下の二つのパラメーターを調整すると、全量同期フェーズのスループットを高められます。

- `snapshot_split_size` を調整し、スプリットあたりの行数を増やします。
- `snapshot_parallelism` を調整し、各タスクがスプリットをスケジュールする際の並列度を上げます。

`snapshot_parallelism` を調整する際に `server_id` の範囲も設定している場合は、範囲内の ID の数が並列度以上になるようにしてください。

## 関連ドキュメント {#related-documents}

- [継続データロードの概要](./continuous-load-overview.md)
- [テーブル自動作成による MySQL CDC 同期](./continuous-load-mysql-database.md)
- [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md)
- [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
- [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md)
