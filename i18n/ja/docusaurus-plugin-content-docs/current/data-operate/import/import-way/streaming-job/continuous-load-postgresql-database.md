---
{
    "title": "PostgreSQL CDC によるテーブル自動作成同期",
    "language": "ja",
    "sidebar_label": "テーブル自動作成同期",
    "description": "Doris の Streaming Job で PostgreSQL のテーブルを同期する方法を説明します。テーブルの自動作成、フィルタリング、レプリケーションリソース、SSL、データ品質の管理を扱います。",
    "keywords": [
        "PostgreSQL 同期",
        "PostgreSQL CDC",
        "テーブル自動作成同期",
        "データベース全体の同期",
        "Streaming Job",
        "Flink CDC",
        "Doris データ取り込み",
        "PostgreSQL から Doris へ",
        "全量同期と増分同期",
        "テーブルの自動作成"
    ]
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Operating procedure -->
<!-- Applicable scenario: Continuously sync an entire PostgreSQL database to Doris -->

テーブル自動作成同期は、ネイティブの `FROM POSTGRES (...) TO DATABASE (...)` DDL で実装されています。同期先は Doris データベースです。Doris は、上流のテーブルスキーマに基づいて、対応する下流のテーブルを自動で作成します。`include_tables` を使って、単一のテーブル、複数のテーブル、またはすべてのテーブルを同期するかを指定できます。初回の同期時に、Doris は下流に主キー付きのテーブルを自動で作成し、上流と同じ主キーを設定します。この方式は、データを SQL で加工する必要がなく、下流のテーブルスキーマを上流に自動で追従させたいミラー複製に適しています。

Doris は [Flink CDC](https://github.com/apache/flink-cdc) の機能を利用して PostgreSQL から変更ログを読み取り、対象テーブル群の全量データと増分データを Stream Load 経由で Doris に継続的に書き込みます。テーブル自動作成同期では、ソーステーブルごとに同期先のテーブル名を指定したり、キー以外の列を除外したりできます。SQL 式、行のフィルタリング、データ変換が必要な場合は、[PostgreSQL CDC の SQL マッピング同期](./continuous-load-postgresql-table.md)を参照してください。

### ユースケース {#use-cases}

-   PostgreSQL のデータベース全体または複数のテーブルを Doris にミラー複製する場合
-   テーブルを手動で作成せずに、下流のテーブルスキーマを上流と一致させたい場合
-   同期先のテーブル名の変更や列の除外だけで足り、SQL 式、行のフィルタリング、データ変換が不要な場合
-   全量データによる初期化と増分変更の継続的な取得の両方が必要な場合

### 注意事項 {#notes}

1.  現時点で保証されるのは、at-least-once セマンティクスのみです。
2.  同期できるのは、主キーを持つ上流のテーブルのみです。自動作成される下流のテーブルには Unique Key モデルが使われます。
3.  Load 権限が必要です。下流のテーブルが存在しない場合は、Create 権限も必要です。
4.  テーブルの自動作成時に、すでに存在する同期先テーブルはスキップされます。用途に応じてテーブルをカスタマイズできます。

## クイックスタート {#quick-start}

<!-- Knowledge type: Operating procedure -->

以下の手順で、PostgreSQL のテーブル自動作成同期ジョブを作成し、状態を確認します。

### 手順 1：データロードジョブを作成する {#step-1-create-a-load-job}

`<sync-user>` と `<sync-password>` を、同期元の PostgreSQL で作成した同期アカウントの認証情報に置き換えます。

[CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) を使って、次のように継続データロードジョブを作成します。

```sql
CREATE JOB test_postgres_job
ON STREAMING
FROM POSTGRES (
    "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url" = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "database" = "postgres",
    "schema" = "public",
    "include_tables" = "test_tbls",
    "offset" = "latest"
)
TO DATABASE target_test_db (
  "table.create.properties.replication_num" = "1"  -- Set to 1 for single-BE deployments
)
```

### 手順 2：データロードの状態を確認する {#step-2-check-load-status}

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

一時停止、再開、削除、タスクの表示など、その他の一般的な操作については、[継続データロードの概要](./continuous-load-overview.md)を参照してください。

### 同期対象テーブルの変更

4.2.0 以降では、ジョブが増分オフセットをコミットした後にジョブを一時停止すると、`include_tables` を変更できます。`payments` を、上記で使用した `public` スキーマに作成します。パブリケーションを自分で管理している場合は、まずそのパブリケーションに `payments` を追加します。[steps for changing CDC tables](./continuous-load-overview.md#change-include-tables) に従って、オフセットを確認し、ジョブを一時停止して、実行中のタスクが完了するまで待ちます。その後、同期対象となるすべてのテーブルの一覧を送信します。

```sql
ALTER JOB test_postgres_job
FROM POSTGRES ("include_tables" = "test_tbls,payments")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'test_postgres_job';
```

ジョブを再開すると、一覧に含まれるテーブルだけが同期されます。引き続き同期対象となるテーブルは、コミット済みの増分オフセットから同期を再開します。Doris は、新たに追加された各テーブルについて、まずスナップショットを取得します。

## パラメーターリファレンス {#parameter-reference}

<!-- Knowledge type: Configuration parameters -->

### 同期元のパラメーター（PostgreSQL 側） {#source-parameters-postgresql-side}

PostgreSQL 側のパラメーターでは、JDBC 接続、同期範囲、全量スナップショットの分割方法を設定します。接続情報、ドライバー情報、`database`、`schema` はすべて必須です。

| パラメーター | 必須 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `jdbc_url` | はい | - | PostgreSQL の JDBC 接続文字列です。 |
| `driver_url` | はい | - | JDBC ドライバーの JAR ファイルへのパスです。ファイル名、ローカルの絶対パス、または HTTP URL を指定できます。詳細は [JDBC Catalog Overview](../../../../lakehouse/catalogs/jdbc-catalog-overview.md) を参照してください。4.1.6 / 4.2.0 以降、HTTP および HTTPS の URL を指定するにはグローバルの `ADMIN` 権限が必要です。この権限がない場合は、事前にインストールされたドライバーを使用してください。 |
| `driver_class` | はい | - | JDBC ドライバーのクラス名です。たとえば、`org.postgresql.Driver` を指定できます。 |
| `user` | はい | - | 同期元のデータベースにある同期アカウントのユーザー名です。 |
| `password` | はい | - | 同じ同期アカウントのパスワードです。 |
| `database` | はい | - | PostgreSQL のデータベース名です。JDBC URL 内のデータベース名と一致している必要があります。長さの上限は 63 バイト（UTF-8 エンコード後）です。 |
| `schema` | はい | - | スキーマ名です。 |
| `include_tables` | いいえ | - | 同期するテーブル名をカンマ区切りで指定します。未設定の場合は、スキーマ内のすべてのテーブルを同期します。 |
| `exclude_tables` | いいえ | - | 同期対象から外すテーブル名をカンマ区切りで指定します。`include_tables` が未設定の場合にのみ有効です。 |
| `table.<table_name>.target_table` | いいえ | ソーステーブル名 | ソーステーブルに対応する Doris 側の同期先テーブル名を指定します。`<table_name>` はソーステーブル名です。 |
| `table.<table_name>.exclude_columns` | いいえ | - | 同期対象から外すソーステーブルの列をカンマ区切りで指定します。指定できるのは実在する列だけで、主キー列は除外できません。 |
| `offset` | いいえ | `latest` | 同期開始時のオフセットです。`initial` は全量同期と増分同期を行い、`latest` はジョブの開始後に発生した変更のみを同期します。`{"lsn":"12345678"}` のように、JSON でオフセットを正確に指定することもできます。`snapshot` を指定すると全量同期のみを実行します。PostgreSQL は `earliest` に対応していません。 |
| `snapshot_split_size` | いいえ | `40960` | 分割ごとの行数です。全量同期時に、テーブルを複数に分割します。正の整数を指定してください。 |
| `snapshot_parallelism` | いいえ | 自動（`1` は 4.1.6 より前のデフォルト値） | スナップショットフェーズで、テーブルの自動作成を伴う同期タスクが同時にスケジュールできる分割の最大数です。正の整数を指定してください。4.2.1 以降のデフォルト値は、タスクを実行する BE の CPU コア数の四分の一を小数点以下切り捨てした値で、最小値は 1 です。FE パラメーター [streaming_cdc_max_snapshot_parallelism](../../../../admin-manual/config/fe-config.md#streaming_cdc_max_snapshot_parallelism) は、明示的に指定した値と自動で決まる値の両方に適用される上限を設定します。デフォルトの上限は 16 です。 |
| `slot_name` | いいえ | `doris_cdc_<job_id>` | 論理レプリケーションスロット名です。使用できるのは小文字、数字、アンダースコアのみで、先頭に数字は使用できません。最大 63 文字です。カスタムスロットは事前に作成する必要があり、Doris による削除の対象外です。 |
| `publication_name` | いいえ | `doris_pub_<job_id>` | パブリケーション名です。命名規則は `slot_name` と同じです。カスタムパブリケーションは事前に作成し、同期対象のテーブルをすべて含める必要があります。Doris による削除の対象外です。 |
| `ssl_mode` | いいえ | `disable` | SSL モードです。指定できる値は `disable`、`require`、`verify-ca` です。 |
| `ssl_rootcert` | 条件付きで必須 | - | `FILE:<file_name>` 形式の CA 証明書ファイルです。`ssl_mode` が `verify-ca` の場合は必須です。あらかじめ [CREATE FILE](../../../../sql-manual/sql-statements/security/CREATE-FILE.md) でファイルをアップロードしてください。 |

`include_tables` と `exclude_tables` の両方が設定されている場合は、`include_tables` が優先されます。以下の `FROM POSTGRES` のパラメーター設定例では、`orders` と `customers` を同期し、`orders` のデータを `ods_orders` に書き込み、キー以外の列 `internal_note` を同期対象から外します。また、事前に作成した論理レプリケーションリソースを使用し、CA 検証を行います。

```sql
"include_tables" = "orders,customers",
"table.orders.target_table" = "ods_orders",
"table.orders.exclude_columns" = "internal_note",
"slot_name" = "orders_slot",
"publication_name" = "orders_publication",
"ssl_mode" = "verify-ca",
"ssl_rootcert" = "FILE:ca.pem"
```

カスタムのレプリケーションスロットとパブリケーションはユーザーが管理し、Streaming Job を削除しても保持されます。`slot_name` または `publication_name` を省略すると、Doris は対応するリソースをジョブ用に作成します。ジョブの削除時には、Doris が作成したリソースを削除します。

### 同期先のパラメーター（Doris データベース） {#doris-target-database-parameters}

同期先のパラメーターでは、自動作成されるテーブルのプロパティと、Stream Load の書き込み方式を設定します。以下のパラメーターはすべて任意です。

| パラメーター | デフォルト値 | 説明 |
| --- | --- | --- |
| `table.create.properties.*` | - | Doris がテーブルを作成する際に、`table.create.properties.replication_num` などのテーブルプロパティを追加します。 |
| `load.strict_mode` | `false` | Stream Load の書き込み時に厳格モードを有効にするかどうかを指定します。指定できる値は `true` と `false` です。 |
| `load.max_filter_ratio` | `0` | サンプリングウィンドウ内で許容されるフィルタリング率の上限です。指定範囲は `[0, 1]` です。`0` は、エラー行の除外を許可しないことを示します。サンプリングウィンドウの長さは `max_interval * 10` 秒です。ウィンドウ内の全行に占めるエラー行の割合がこの値を超えると、ジョブは一時停止します。 |

## リファレンス {#reference}

<!-- Knowledge type: Syntax reference -->

### データロードコマンドの構文 {#load-command-syntax}

テーブル自動作成同期ジョブを作成する構文は次のとおりです。

```sql
CREATE JOB <job_name>
[job_properties]
ON STREAMING
[ COMMENT <comment> ]
FROM POSTGRES (
    [source_properties]
)
TO DATABASE <target_db> (
    [target_properties]
)
```

構文の各要素を以下に示します。

| 要素              | 説明                                              |
| ----------------- | ------------------------------------------------- |
| job_name          | ジョブ名                                          |
| job_properties    | ジョブ共通のデータロードパラメーターを指定します。 |
| comment           | ジョブの説明をコメントとして指定します。          |
| source_properties | PostgreSQL 側の同期元パラメーター                 |
| target_properties | Doris 側の同期先データベースのパラメーター        |

`job_properties` では `max_interval` と `compute_group` を指定できます。詳細は [ジョブ共通のデータロード設定パラメーター](./continuous-load-overview.md#job-common-load-configuration-parameters)を参照してください。テーブル自動作成モードでは `session.*` を使用しません。

## よくある質問 {#faq}

<!-- Knowledge type: Frequently asked questions -->

**Q1：テーブル自動作成同期と SQL マッピング同期はどう使い分けますか？**

-   ミラー複製やテーブルの自動作成が必要な場合、または同期先のテーブル名の変更やキー以外の列の除外だけが必要な場合は、テーブル自動作成同期を使用します。
-   同期パイプラインで SQL 式、行のフィルタリング、データ変換が必要な場合は、[PostgreSQL CDC の SQL マッピング同期](./continuous-load-postgresql-table.md)を使用します。

**Q2：主キーのないテーブルはサポートされていますか？**

現時点で同期できるのは、主キーを持つテーブルのみです。主キーのないテーブルには現在対応していません。

**Q3：単一の BE でデプロイした環境でテーブルの作成に失敗した場合は、どうすればよいですか？**

`"table.create.properties.replication_num" = "1"` を `TO DATABASE` 句で明示的に設定してください。これにより、デフォルトのレプリカ数と利用可能な BE の台数の不一致を防げます。

**Q4：同期先のテーブルがすでに存在する場合、上書きされますか？**

いいえ。テーブルの自動作成時に、すでに存在する同期先テーブルはスキップされます。必要に応じて、テーブルスキーマを事前にカスタマイズできます。

**Q5：全量同期フェーズをスキップして、増分データだけを同期するにはどうすればよいですか？**

`offset` を `latest` に設定してジョブを作成すると、作成時に指定したテーブルについては増分変更のみが同期されます。4.2.0 以降、Doris は後から `ALTER JOB` で追加した各テーブルのフルスナップショットを取得します。

## 関連ドキュメント {#related-docs}

-   [PostgreSQL CDC の SQL マッピング同期](./continuous-load-postgresql-table.md)
-   [継続データロードの概要](./continuous-load-overview.md)
-   [CREATE STREAMING JOB](../../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md)
-   [JDBC カタログの概要](../../../../lakehouse/catalogs/jdbc-catalog-overview.md)
