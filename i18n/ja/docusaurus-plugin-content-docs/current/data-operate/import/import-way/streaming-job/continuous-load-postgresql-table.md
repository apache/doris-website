---
{
    "title": "SQL マッピングによる PostgreSQL CDC",
    "language": "ja",
    "sidebar_label": "SQL マッピング同期",
    "description": "Doris のジョブと CDC Stream TVF を使用して、PostgreSQL のテーブルを Doris に継続的に同期します。列マッピングとデータ変換に対応しています。",
    "keywords": [
        "PostgreSQL CDC",
        "PostgreSQL リアルタイム同期",
        "Doris CDC Stream",
        "WAL 増分同期",
        "Flink CDC",
        "at-least-once",
        "ストリーミングジョブ",
        "SQL マッピング同期"
    ]
}
---

:::caution 実験的な機能

Doris の継続データロードは実験的な機能で、Doris 4.1.5 からサポートされています。

:::

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: PostgreSQL real-time data sync / single-table CDC ingestion with SQL mapping -->

SQL マッピング同期は、ジョブと [CDC Stream TVF](../../../../sql-manual/sql-functions/table-valued-functions/cdc-stream.md) を組み合わせて実現します。同期先は既存の Doris テーブルです（`INSERT INTO tbl SELECT * FROM cdc_stream(...)`）。Doris SQL を使って、列マッピング、フィルタリング、データ変換を記述できます。この方式は、書き込み前にデータを加工する必要があるリアルタイム同期に適しています。

Doris は [Flink CDC](https://github.com/apache/flink-cdc) の読み取り機能を利用して PostgreSQL から変更ログ（WAL）を読み取り、ソーステーブルからターゲットテーブルへの全量同期と増分同期を行います。Doris で同期先テーブルを自動作成し、テーブル群をデータベース単位で同期する場合は、[テーブルの自動作成による PostgreSQL CDC](./continuous-load-postgresql-database.md) を参照してください。

### ユースケース {#use-cases}

-   単一のテーブルをデータウェアハウスにリアルタイムで取り込む際に、書き込み前に列の絞り込み、フィルタリング、または式による変換が必要な場合。
-   同期先の Doris テーブルがすでに存在し、SQL でフィールドのマッピングを明示的に制御したい場合。

### 前提条件 {#prerequisites}

ジョブを作成する前に、以下を確認してください。

1. PostgreSQL 側で論理レプリケーションが有効になっていること。詳細は[設定ガイド](./continuous-load-overview.md#supported-data-sources-and-sync-modes)を参照してください。
2. 現在のユーザーに `Load` 権限があること。
3. ソーステーブルが主キーテーブルであること（現在、同期をサポートしているのは主キーテーブルのみです）。
4. 同期先の Unique Key テーブルが Doris に作成済みで、そのスキーマがマッピング用の SQL と互換性があること。

### 注意事項 {#notes}

-   4.2.1 以降のデフォルトは at-least-once です。
-   現在、同期をサポートしているのは主キーテーブルのみです。
-   `Load` 権限が必要です。
-   PostgreSQL 側で論理レプリケーションを有効にする必要があります。[Configuration Guide](./continuous-load-overview.md#supported-data-sources-and-sync-modes)を参照してください。

## クイックスタート {#quick-start}

手順は二つのステップに分かれます。継続データロードジョブを作成し、その後でジョブのステータスを確認します。

### ステップ 1 データロードジョブを作成する {#step-1-create-the-load-job}

`<sync-user>` と `<sync-password>` を、同期元の PostgreSQL で作成した同期アカウントのユーザー名とパスワードにそれぞれ置き換えてください。

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) を使用して、PostgreSQL の `public.source_table` を Doris の `db1.tbl1` に同期する継続データロードジョブを作成します。

```sql
CREATE JOB pg_single_sync
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM cdc_stream(
    "type" = "postgres",
    "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url" = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "postgres",
    "schema" = "public",
    "table" = "source_table",
    "offset" = "initial"
)
```

### ステップ 2 データロードのステータスを確認する {#step-2-check-the-load-status}

`jobs` テーブル関数を使用して、Streaming タイプのジョブの実行状態を確認します。

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

一時停止、再開、削除、タスクの表示といったその他の共通操作については、[継続データロードの概要](./continuous-load-overview.md)を参照してください。

## パラメーターリファレンス {#parameter-reference}

<!-- Knowledge type: Configuration parameters -->

### データソースパラメーター {#data-source-parameters}

データソースパラメーターは `cdc_stream(...)` TVF で設定します。同期対象の PostgreSQL テーブルと読み取り時の動作を指定します。

| パラメーター | 必須 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `type` | はい | - | データソースのタイプです。`postgres` を指定します。 |
| `jdbc_url` | はい | - | PostgreSQL の JDBC 接続文字列です。 |
| `driver_url` | はい | - | JDBC ドライバーの JAR ファイルへのパスです。ファイル名、ローカルの絶対パス、HTTP URL を指定できます。詳細は [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)を参照してください。4.1.6 / 4.2.0 以降、HTTP および HTTPS の URL を指定するにはグローバルな `ADMIN` 権限が必要です。この権限がない場合は、事前にインストールされたドライバーを使用してください。 |
| `driver_class` | はい | - | JDBC ドライバーのクラス名です。たとえば `org.postgresql.Driver` を指定します。 |
| `user` | はい | - | ソースデータベースの同期アカウントのユーザー名です。 |
| `password` | はい | - | 同じ同期アカウントのパスワードです。 |
| `database` | いいえ | JDBC URL に含まれるデータベース名 | PostgreSQL のデータベース名です。明示的に設定すると、JDBC URL 内のデータベース名を上書きします。長さの上限は 63 バイトです（UTF-8 エンコード後）。 |
| `schema` | はい | - | スキーマ名です。 |
| `table` | はい | - | 同期対象のテーブル名です。各 SQL マッピングジョブが同期できるソーステーブルは一つです。 |
| `offset` | はい | - | 起動時のオフセットです。`initial` では全量同期と増分同期を行い、`snapshot` では全量同期のみを行います。`latest` ではジョブの開始後に発生した変更のみを同期します。JSON で `{"lsn":"12345678"}` のようにオフセットを明示することもできます。PostgreSQL は `earliest` をサポートしていません。 |
| `snapshot_split_size` | いいえ | `40960` | スプリットのサイズを行数で指定します。全量同期時には、テーブルが複数のスプリットに分割されます。正の整数を指定してください。 |
| `snapshot_parallelism` | いいえ | `1` | 全量同期フェーズの並列度です。タスクが一度にスケジュールするスプリット数の上限を指定します。正の整数を指定してください。 |
| `skip_snapshot_backfill` | いいえ | `true`（4.2.1 以降） | スナップショット中の WAL のバックフィルをスキップするかどうかを指定します。exactly-once 配信を行うには、`false` に設定してバックフィルを有効にします。コンピュートとストレージを分離した構成では、バックフィルを有効にするスプリットが多すぎると、コミットに失敗することがあります。 |
| `slot_name` | いいえ | `doris_cdc_<job_id>` | 論理レプリケーションスロット名です。名前に使用できるのは小文字の英字、数字、アンダースコアのみです。先頭に数字は使用できず、長さは 63 文字までです。カスタムスロットは事前に作成する必要があり、Doris による削除の対象外です。 |
| `publication_name` | いいえ | `doris_pub_<job_id>` | パブリケーション名です。命名規則は `slot_name` と同じです。カスタムパブリケーションは事前に作成し、現在のソーステーブルを含める必要があります。Doris による削除の対象外です。 |
| `ssl_mode` | いいえ | `disable` | SSL モードです。有効な値は `disable`、`require`、`verify-ca` です。 |
| `ssl_rootcert` | 条件付き必須 | - | CA 証明書ファイルを `FILE:<file_name>` 形式で指定します。`ssl_mode` が `verify-ca` の場合は必須です。ファイルは先に [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md) でアップロードしてください。 |
| `include_delete_sign` | いいえ | `false` | TVF が `__DORIS_DELETE_SIGN__` 列を追加で出力するかどうかを指定します。上流の DELETE 操作を Doris の主キーテーブルでの削除として反映するには、`true` に設定します。 |

`include_delete_sign` を有効にする場合、ターゲットテーブルは Merge-on-Write の Unique Key テーブルである必要があります。また、`__DORIS_DELETE_SIGN__` は INSERT の挿入先列リストと SELECT リストの両方で明示的にマッピングする必要があります。

```sql
CREATE JOB pg_cdc_with_delete
ON STREAMING
DO
INSERT INTO db1.target_table (id, value, __DORIS_DELETE_SIGN__)
SELECT id, value, __DORIS_DELETE_SIGN__
FROM cdc_stream(
    "type" = "postgres",
    "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url" = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "schema" = "public",
    "table" = "source_table",
    "offset" = "initial",
    "include_delete_sign" = "true"
);
```

`slot_name` または `publication_name` をカスタマイズする場合は、ジョブを作成する前に対応するリソースを用意してください。ジョブを削除しても、Doris はユーザーが用意したリソースを保持します。

### ジョブ設定パラメーター {#job-configuration-parameters}

以下のパラメーターは `CREATE JOB ... PROPERTIES (...)` で設定します。

| パラメーター | デフォルト値 | 説明 |
| --- | --- | --- |
| `max_interval` | `10` | 上流に新しいデータがないアイドル時のスケジューリング間隔を秒単位で指定します。1 以上の整数を指定してください。 |
| `compute_group` | 現在のセッションのコンピュートグループ、またはユーザーのデフォルトのコンピュートグループ | コンピュートとストレージを分離したモードでのみサポートされます。ジョブを実行するコンピュートグループを指定します。ユーザーにはそのコンピュートグループに対する USAGE 権限が必要です。 |
| `session.<variable_name>` | 対応するセッション変数のデフォルト値 | INSERT タスクのセッション変数を設定します。データロード用の変数については [Insert Into Select](../../../../data-operate/import/import-way/insert-into-manual.md#import-configuration-parameters) を参照してください。 |

ジョブプロパティの `offset` は、`ALTER JOB` で CDC の読み取り位置をリセットするために使用します。このプロパティの詳細とすべての制約については、[ジョブの共通データロード設定パラメーター](./continuous-load-overview.md#job-common-load-configuration-parameters)を参照してください。新しいジョブの初期位置は `cdc_stream(...)` で設定する必要があります。
