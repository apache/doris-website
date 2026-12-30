---
{
    "title": "継続データロードの概要",
    "language": "ja",
    "sidebar_label": "概要",
    "description": "MySQL、PostgreSQL、OceanBase、S3、Google Cloud Storage、Azure Blob Storage で利用できる Doris の Streaming Job のモードを比較し、ジョブの監視方法と管理方法を説明します。",
    "keywords": [
        "Doris 継続データロード",
        "Streaming Job",
        "MySQL リアルタイム同期",
        "PostgreSQL リアルタイム同期",
        "OceanBase リアルタイム同期",
        "S3 継続データロード",
        "Google Cloud Storage",
        "Azure Blob Storage",
        "SQL マッピング同期",
        "テーブル自動作成同期",
        "exactly-once",
        "at-least-once",
        "autoResume"
    ]
}
---

:::caution 実験的な機能

Doris の継続データロードは実験的な機能で、Doris 4.1.5 以降でサポートされます。

:::

<!-- Knowledge type: Feature overview + architecture selection decision -->
<!-- Applicable scenarios: Real-time data ingestion selection / continuous load operations -->

Doris では、**Streaming Job** を使って複数のデータソースから Doris テーブルに継続的にデータをロードできます。ジョブを送信すると、Doris はデータロードジョブを実行し続け、ソースからリアルタイムでデータを読み取って Doris テーブルに書き込みます。

このドキュメントでは、以下の疑問に答えます。

- 継続データロードでは、どのデータソースと同期モードをサポートしていますか？
- SQL マッピング同期とテーブル自動作成同期は、どのように選び分けますか？
- ジョブの状態はどのように遷移し、自動復旧はどのように動作しますか？
- 日常の運用で、データロードジョブをどのように確認、一時停止、再開、削除しますか？
- [ジョブの状態や処理待ちデータを監視する](#monitoring-metrics)にはどうすればよいですか？
- FE とジョブには、どのような共通設定パラメータがありますか？

## サポートするデータソースと同期モード {#supported-data-sources-and-sync-modes}

継続データロードでは、以下のデータソースと同期モードをサポートします。S3 の通知による取り込みと一回限りの取り込みは、4.1.6（4.1 系）および 4.2.0（4.2 系）からサポートされます。

| データソース | 対応バージョン | SQL マッピング同期 | テーブル自動作成同期 | 設定ガイド |
| :---------- | :----------------- | :---------------------------------------------------------------- | :---------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| MySQL | 5.6, 5.7, 8.0.x | [MySQL CDC の SQL マッピング同期](./continuous-load-mysql-table.md) | [MySQL CDC のテーブル自動作成同期](./continuous-load-mysql-database.md) | [汎用 MySQL](./prerequisites/generic-mysql.md) · [Amazon RDS MySQL](./prerequisites/amazon-rds-mysql.md) · [Amazon Aurora MySQL](./prerequisites/amazon-aurora-mysql.md) · [Azure MySQL](./prerequisites/azure-mysql.md) · [Google Cloud SQL for MySQL](./prerequisites/cloud-sql-mysql.md) |
| PostgreSQL | 14, 15, 16, 17 | [PostgreSQL CDC の SQL マッピング同期](./continuous-load-postgresql-table.md) | [PostgreSQL CDC のテーブル自動作成同期](./continuous-load-postgresql-database.md) | [汎用 PostgreSQL](./prerequisites/generic-postgresql.md) · [Amazon RDS PostgreSQL](./prerequisites/amazon-rds-postgresql.md) · [Amazon Aurora PostgreSQL](./prerequisites/amazon-aurora-postgresql.md) · [Azure PostgreSQL](./prerequisites/azure-postgresql.md) · [Google Cloud SQL for PostgreSQL](./prerequisites/cloud-sql-postgresql.md) |
| OceanBase | MySQL 互換モード | - | [OceanBase CDC のテーブル自動作成同期](./continuous-load-oceanbase-database.md) | - |
| S3 | - | [S3 の継続データロード](./continuous-load-s3.md) | - | - |
| Google Cloud Storage | - | [順序付き取り込み](./continuous-load-gcs-ordered.md) · [一回限りの取り込み](./continuous-load-gcs-one-time.md) | - | [GCP IAM](../../../../lakehouse/storages/gcs.md#gcp-iam) |
| Azure Blob Storage | Doris 4.2.0+ | [順序付き取り込み](./continuous-load-azure-ordered.md) · [一回限りの取り込み](./continuous-load-azure-one-time.md) | - | [Azure Blob の接続設定](../../../../lakehouse/storages/azure-blob.md) |

ソース側の列のデータ型と Doris のデータ型の対応については、[MySQL](./data-type-mapping-mysql.md)、[PostgreSQL](./data-type-mapping-postgresql.md)、[OceanBase](./data-type-mapping-oceanbase.md) のデータ型マッピングを参照してください。

## 同期方式の選び方 {#how-to-choose-a-sync-method}

<!-- Knowledge type: Architecture selection decision -->

SQL マッピング同期とテーブル自動作成同期は、**内部の仕組みがまったく異なる**二つの継続データロード方式です。**テーブル自動作成同期でも、`include_tables` を使って単一のテーブルだけを同期できます**。同期対象のテーブル数にかかわらず、必要な機能に応じて方式を選んでください。

### 機能比較 {#capability-comparison}

| 機能 | SQL マッピング同期 | テーブル自動作成同期 |
| :----------------- | :-------------------------------------------------------------- | :------------------------------------------------- |
| 内部の仕組み | ジョブ + TVF（`INSERT INTO tbl SELECT * FROM tvf()`） | ジョブ + データベース全体を対象とするネイティブ DDL（`FROM src TO DATABASE db`） |
| 同期先の単位 | 既存の Doris テーブル | テーブルを格納する Doris データベース |
| 同期範囲 | 単一のテーブル | 単一のテーブルから複数のテーブル、データベース全体まで（`include_tables` で制御） |
| テーブルの自動作成 | テーブルの事前作成が必要 | 初回の同期時に主キーテーブルを自動作成 |
| SQL の柔軟性 | 列のマッピング、フィルタリング、変換に対応（SELECT 句） | 同期先テーブルの名前変更や非キー列の除外に対応。SQL 式、行のフィルタリング、データ変換には非対応 |
| 保証されるセマンティクス | CDC のデフォルトは 4.2.1 以降 at-least-once。S3 スキャンでは exactly-once、S3 通知では at-least-once が適用される。 | at-least-once |
| 必要な権限 | Load | Load + Create（テーブルを自動作成する場合） |
| 主な用途 | SQL 式、型変換、条件によるフィルタリングが必要なリアルタイム同期 | データベース全体やテーブル群のミラー複製。同期先テーブルの単純な名前変更や列の絞り込みが可能 |

### 選定の目安 {#selection-recommendations}

- **SQL でデータを変換する必要がある場合** → **SQL マッピング同期**を選択します。
- **Doris にテーブルを自動作成させ、一つの設定でテーブル群を同期したい場合** → **テーブル自動作成同期**を選択します。
- **データソースが OceanBase の場合** → 現時点では、MySQL 互換モードでのテーブル自動作成同期のみをサポートします。
- **データソースが S3 オブジェクトストレージの場合** → S3 TVF を使用する SQL マッピング同期のみをサポートします。
- **Google Cloud Storage と Azure Blob Storage** は、オブジェクト名が辞書順で昇順になる場合に順序付き取り込みをサポートします。対象ファイルが決まっている場合やバックフィルを行う場合は、一回限りの取り込みを使用します。どちらのデータソースも通知による取り込みには対応していません。

## ジョブの状態遷移 {#job-state-transitions}

<!-- Knowledge type: Runtime mechanism -->

Streaming Job は、実行中に以下の状態の間を遷移します。**SQL マッピング同期とテーブル自動作成同期は、同じ状態遷移モデルに従います**。

![ジョブの状態遷移図](/images/next/data-operate/streaming-job/job-state-flow.jpg)

### 各状態の説明 {#state-descriptions}

| 状態 | 説明 |
| :----------- | :----------------------------------------------------------------------------------------------------------------------- |
| **PENDING** | ジョブは作成済みで、サブタスクはまだスケジュールされていません。次のスケジューリングで `StreamingTask` が作成されるのを待っています。 |
| **RUNNING** | サブタスクが作成され、実行中です。ソースから増分データを読み取り、Doris に書き込んでいます。 |
| **FINISHED** | ソースのデータをすべて読み取り、ジョブが終了した状態です。`ONE_TIME` ジョブは最後のバッチがコミットされると終了します。`ORDERED_LIST` ジョブと `NOTIFICATION` ジョブは、新しいファイルがなくても実行を続けます。 |
| **PAUSED** | サブタスクが失敗し、ジョブが自動で一時停止されて `failReason` が記録されます。原因は `ErrorMsg` フィールドに表示されます。このフィールドは `select * from jobs(...)` で確認できます。 |

### 自動復旧（autoResume） {#automatic-recovery-autoresume}

ジョブが `PAUSED` になると、スケジューラは**指数バックオフ**を使って定期的に復旧を試みます。復旧すると、ジョブは `PENDING` に戻り、サブタスクの作成を続けます。**ネットワークの揺らぎやソース側の短時間の停止など、一時的な障害からは自動で復旧するため、手動操作は不要です。**

4.1.6 / 4.2.0 以降では、Doris がサポート対象外のスキーマ変更を検出すると、ジョブは `[SCHEMA_CHANGE_UNSUPPORTED]` で一時停止し、**自動では再開されません**。最初に同期先テーブルを確認し、変更と互換性のあるテーブルを用意してください。その後、`RESUME JOB` を手動で実行して今回の変更を受け入れます。

状況に応じてコマンドを使い分けてください。

- **すぐに再開する場合や、問題を解消して手動で再開する場合**は、[`RESUME JOB`](#resume-a-load-job) を使用します。
- **ジョブを完全に停止し、以降のスケジューリングを止める場合**は、[`PAUSE JOB`](#pause-a-load-job)（手動で一時停止したジョブは autoResume では再開されません）または [`DROP JOB`](#delete-a-load-job) を使用します。

### CDC タスクの実行主体と失敗時の処理 {#cdc-task-identity-and-failure-handling}

4.1.5 以降、Streaming CDC の書き込み、テーブルメタデータのクエリ、スキーマ変更に使う Doris のユーザー ID は、固定の管理者 ID からジョブ作成者の ID に変わりました。作成者には、同期先テーブルに対する `LOAD` 権限、テーブルの自動作成に必要な `CREATE` 権限、スキーマの同期に必要な `ALTER` 権限とテーブルを表示できる権限が必要です。実行中に権限を取り消すと、後続のタスクにも影響します。ジョブに記録されている作成者の権限を確認してください。

`cdc_stream()` を使用する Streaming INSERT タスクが失敗しても、通常のタスクの再試行フローには入りません。`jobs()` と `tasks()` のエラーを調べ、データソースや権限の問題を解消してから、ジョブの状態に応じて再開してください。失敗したタスクが自動で再実行されることを前提にしないでください。

## よく使う操作 {#common-operations}

<!-- Knowledge type: Operational steps -->

### データロードの状態を確認する {#view-load-status}

次のクエリで、Streaming タイプの Insert ジョブをすべて取得します。

```sql
select * from jobs("type"="insert") where ExecuteType = "STREAMING";
```

クエリ結果には以下の列が含まれます。

| 列 | 説明 |
| ----------------- | ------------------------------------------------------------------------ |
| ID | ジョブ ID |
| NAME | ジョブ名 |
| Definer | ジョブの定義者 |
| ExecuteType | ジョブのスケジューリング種別（*ONE_TIME/RECURRING/STREAMING/MANUAL*） |
| RecurringStrategy | 繰り返し実行の設定。通常の Insert で使用し、ExecuteType=Streaming の場合は空になります。 |
| Status | ジョブの状態 |
| ExecuteSql | ジョブの Insert SQL 文 |
| CreateTime | ジョブの作成時刻 |
| SucceedTaskCount | 成功したタスク数 |
| FailedTaskCount | 失敗したタスク数 |
| CanceledTaskCount | キャンセルされたタスク数 |
| Comment | ジョブのコメント |
| Properties | ジョブのプロパティ |
| CurrentOffset | ジョブが処理を完了した位置を示すオフセット。ExecuteType=Streaming の場合にのみ設定されます。 |
| EndOffset | ソース側で最後に確認された位置。`ExecuteType=STREAMING` の場合にのみ設定されます。S3 通知モードでは、`fileName` はバッチの位置を示し、`lagMessages` は SQS の可視メッセージの滞留数の推定値を示します。 |
| LoadStatistic | ジョブの統計情報 |
| ErrorMsg | ジョブのエラーメッセージ |
| JobRuntimeMsg | ジョブの実行時の補足情報 |
| LagBytes | ソースログ（MySQL / OceanBase の binlog または PostgreSQL の WAL）で処理待ちのデータのバイト数。S3 データソースやフルスナップショットの段階など、現在値を取得できない場合は `-1` になります。 |
| LastSourceEventTimestamp | コミット済みのオフセットに記録された最新のソースイベントのタイムスタンプ（Unix 秒）。取得できない場合は空になります。 |
| LastTaskSuccessTime | 最後に成功したタスクの完了時刻 |

### タスクの状態を確認する {#view-task-status}

次のクエリで、ジョブ ID を指定して、そのジョブのサブタスクをすべて取得します。

```sql
select * from tasks("type"="insert") where jobId='<job_id>';
```

クエリ結果には以下の列が含まれます。

| 列 | 説明 |
| ------------- | -------------------------------------------------------------------- |
| TaskId | タスク ID |
| JobID | JobID |
| JobName | ジョブ名 |
| Label | タスクがデータロードに使用するラベル |
| Status | タスクの状態 |
| ErrorMsg | タスクの失敗時のメッセージ |
| CreateTime | タスクの作成時刻 |
| StartTime | タスクの開始時刻 |
| FinishTime | タスクの終了時刻 |
| LoadStatistic | タスクの統計情報 |
| User | タスクの実行ユーザー |
| RunningOffset | タスクが現在同期している位置のオフセット情報。Job.ExecuteType=Streaming の場合にのみ設定されます。 |

### データロードジョブを一時停止する {#pause-a-load-job}

次のコマンドで、指定したジョブを手動で一時停止します。一時停止したジョブは autoResume では再開されません。

```sql
PAUSE JOB WHERE jobname = <job_name>;
```

### データロードジョブを再開する {#resume-a-load-job}

次のコマンドで、`PAUSED` 状態のジョブを再開します。

```sql
RESUME JOB WHERE jobName = <job_name>;
```

### CDC ジョブの同期対象テーブルを変更する {#change-include-tables}

4.2.0 以降は、MySQL、PostgreSQL、または OceanBase のテーブル自動作成同期ジョブを一時停止して [ALTER JOB](../../../../sql-manual/sql-statements/job/ALTER-JOB.md) を実行し、ジョブを再作成せずに `include_tables` を変更できます。これにより、ジョブが同期するソーステーブルが変わります。列の追加や削除については、対象データソースのスキーマ変更ガイドを参照してください。CDC Stream TVF を使用する SQL マッピング同期ジョブでは、この方法で同期対象のテーブルを変更できません。

:::caution 同期するテーブルをすべて指定してください

`include_tables` には、空でないカンマ区切りの文字列を指定する必要があります。引き続き同期するテーブルも含め、**変更後に同期するすべてのテーブル**を列挙してください。カンマの後に空白を入れないでください。ジョブがもともとデータベース全体を同期していた場合でも、リストを明示すると、同期対象はリストに記載したテーブルに限られます。空文字列を指定しても、データベース全体の同期には戻せません。

:::

#### テーブルを追加する

この例で使用する `multi_table_sync` は、[MySQL クイックスタート](./continuous-load-mysql-database.md#quick-start)のジョブです。このジョブは、すでに `user_info` と `order_info` を同期しています。`payment_info` を追加するには、まず同じソースデータベースに主キー付きで作成します。ソース側のアカウントがこのテーブルとその変更を読み取れることを確認してください。同期先データベースに対する `LOAD` 権限が必要です。Doris が同期先テーブルを作成する場合は、テーブルの作成権限も必要です。

1. **ジョブが増分オフセットをコミット済みであることを確認します。** ジョブがフルスナップショットから始まる場合は、フルスナップショットが完了し、増分同期が始まるまで待ちます。ソーステーブルにテスト行を挿入し、変更が Doris に反映され、`CurrentOffset` が進むことを確認します。MySQL の場合は、binlog ファイルと位置を確認します。同期先テーブルに行が存在するだけでは、オフセットがコミット済みかどうかは判断できません。

   ```sql
   SELECT Name, Status, CurrentOffset, ErrorMsg
   FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   ```

2. **ジョブを一時停止し、実行中のタスクが完了するまで待ちます。** 最初のクエリで `PAUSED` が、二番目のクエリで `0` が返ることを確認します。

   ```sql
   PAUSE JOB WHERE jobname = 'multi_table_sync';
   SELECT Status FROM jobs("type" = "insert") WHERE Name = 'multi_table_sync';
   SELECT COUNT(*) FROM tasks("type" = "insert")
   WHERE JobName = 'multi_table_sync' AND Status = 'RUNNING';
   ```

3. **新しいリストを指定してジョブを再開します。** 元のジョブと同じソースの種類と同期先データベースを指定します。

   ```sql
   ALTER JOB multi_table_sync
   FROM MYSQL ("include_tables" = "user_info,order_info,payment_info")
   TO DATABASE target_test_db;

   RESUME JOB WHERE jobname = 'multi_table_sync';
   ```

4. **結果を確認します。** 手順 1 のクエリを再実行し、ジョブの状態とオフセットを確認します。Doris がフルスナップショットを取得するのは、新しいテーブルだけです。ジョブの作成時に `offset="latest"` を指定していても、スナップショットには新しいテーブルの既存の行が含まれます。増分同期が再開したら、新しいテーブルと引き続き同期するテーブルにテスト行を挿入し、Doris 側で対応する行を確認します。

#### テーブルを同期対象から外して再追加する

`order_info` の同期を停止するには、増分同期が再開するまで待ってから、手順 2 を繰り返します。ジョブが一時停止していることを確認したら、次のステートメントを実行します。

```sql
ALTER JOB multi_table_sync
FROM MYSQL ("include_tables" = "user_info,payment_info")
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'multi_table_sync';
```

Doris は同期先テーブルと既存のデータを保持したまま、`order_info` への変更の同期を停止します。テーブルを再追加すると、Doris は既存の同期先テーブルを事前に空にせず、新しいスナップショットからそのテーブルにデータロードします。同期対象から外している間にソースで行が削除された場合は、その行が同期先に残っていないか確認してください。

#### 制約とトラブルシューティング

- `Cannot alter include_tables before an incremental offset is committed` と表示された場合は、元のジョブを再開します。増分オフセットがコミットされるまで待ち、再度一時停止してからリストを変更します。一時停止と追加のスナップショットの取得に必要な期間、ソースログを保持してください。
- 同じステートメントでテーブルリストの変更と `offset` のリセットを行うことはできません。ジョブの `exclude_tables`、ソースデータベース、スキーマ、テーブルごとのマッピングは固定です。
- 増分同期が再開するまでは、テーブルを追加できますが、今回追加したテーブルを同期対象から外すことはできません。同じテーブルの組み合わせを再度指定すると、スナップショット取得の進捗が保持されます。
- PostgreSQL の場合、Doris は、自身が管理するデフォルトのパブリケーションに含まれていないソーステーブルを追加します。パブリケーションを自分で管理している場合は、先に新しいテーブルを追加してください。この場合、Doris は同期対象のテーブルがパブリケーションに含まれているかどうかだけを確認します。同期リストからテーブルを外しても、パブリケーションからは削除されません。

### データロードジョブを削除する {#delete-a-load-job}

次のコマンドで、指定したジョブを完全に削除します。削除後、そのジョブはスケジューリングされなくなります。

```sql
DROP JOB WHERE jobName = <job_name>;
```

## 監視メトリクス {#monitoring-metrics}

マスター FE は、状態別のジョブ数、ジョブごとのメトリクス、FE 全体のメトリクスを `/metrics` で公開します。Prometheus のスクレイプ設定については、[監視とアラート](../../../../admin-manual/maint-monitor/monitor-alert.md)を参照してください。

次のコマンドを実行する前に、`fe_host` と `8030` をマスター FE のホストと HTTP ポートに置き換えてください。

```shell
curl -fsS http://fe_host:8030/metrics | grep -E '^doris_fe_(streaming_job_|job\{.*type="STREAMING_JOB")'
```

この例では、S3 通知ジョブ `s3_event_job` で 8 件のタスクが正常に完了しており、SQS キューには可視メッセージが約 12 件あります。

```text
doris_fe_job{job="load", type="STREAMING_JOB", state="RUNNING"} 1
doris_fe_streaming_job_per_job_lag_messages{job_id="12345", job_name="s3_event_job"} 12
doris_fe_streaming_job_per_job_succeed_task_count{job_id="12345", job_name="s3_event_job"} 8
```

### ジョブの状態 {#job-states}

`doris_fe_job{type="STREAMING_JOB"}` は、`state` ごとのジョブ数を示します。`PAUSED` の件数には、手動で一時停止されたジョブ（`USER_PAUSED`）と、エラーにより一時停止されたジョブ（`ABNORMAL_PAUSED`）が含まれます。三つの件数をすべて足し合わせると、一時停止中のジョブが二重に計上されます。

エラーにより一時停止されたジョブだけを対象にアラートを出すには、以下の PromQL 式を使います。アラートが発生したら、一時停止されたジョブの `ErrorMsg` を確認してください。確認には [`jobs()`](#view-load-status) を使います。

```text
doris_fe_job{type="STREAMING_JOB", state="ABNORMAL_PAUSED"} > 0
```

### ジョブごとのメトリクス {#per-job-metrics}

各ゲージには `job_id` と `job_name` のラベルがあります。ジョブを削除して同じ名前で別のジョブを作成した場合は、`job_id` で区別します。

| メトリクス | 説明 |
| --- | --- |
| `doris_fe_streaming_job_per_job_scanned_rows` | スキャンした行の総数。 |
| `doris_fe_streaming_job_per_job_filtered_rows` | フィルタリングで除外された行の総数。 |
| `doris_fe_streaming_job_per_job_load_bytes` | データロードの総バイト数。 |
| `doris_fe_streaming_job_per_job_succeed_task_count` | 成功したタスクの総数。 |
| `doris_fe_streaming_job_per_job_failed_task_count` | 失敗したタスクの総数。 |
| `doris_fe_streaming_job_per_job_lag_bytes` | 最後に正常に計測できた CDC ログの処理待ちバイト数。`LagBytes` に対応します。この値は `jobs()` で確認できます。`-1` は、フルスナップショットの取得中や S3 からの取り込みなどで有効な計測値が得られていないことを示します。 |
| `doris_fe_streaming_job_per_job_lag_messages` | [S3 通知による取り込み](./continuous-load-s3-notification.md)でのみ利用できます（4.1.6 / 4.2.0 以降）。`EndOffset.lagMessages` に対応します。SQS の可視メッセージ数を取得できない場合、FE はこのメトリクスを出力しません。 |
| `doris_fe_streaming_job_per_job_last_source_event_timestamp_seconds` | 最後にコミットされたバッチのソースイベント時刻（Unix 秒）。取得できない場合は `0` になります。 |
| `doris_fe_streaming_job_per_job_last_task_success_time_seconds` | 最後に成功したタスクの完了時刻（Unix 秒）。成功したタスクが記録されていない場合は `0` になります。 |

ジョブの処理が止まっているかを判断するには、まず処理待ちデータが増え続けているかを確認し、次に最後に成功したタスクの完了時刻と失敗したタスク数を確認します。ソース側に動きがない間は、ソースイベント時刻が変わらないことがあります。

### FE 全体のメトリクス {#fe-wide-metrics}

これらのカウンターは、FE 上のすべての継続データロードジョブを集計したもので、ジョブごとのラベルは付きません。

| メトリクス | 説明 |
| --- | --- |
| `doris_fe_streaming_job_total_rows` | スキャンした行の総数。 |
| `doris_fe_streaming_job_filter_rows` | フィルタリングで除外された行の総数。 |
| `doris_fe_streaming_job_load_bytes` | ロードしたデータの総バイト数。 |
| `doris_fe_streaming_job_task_execute_count` | 成功したタスクの総数。 |
| `doris_fe_streaming_job_task_execute_time` | 成功したタスクの合計実行時間（ミリ秒）。 |
| `doris_fe_streaming_job_task_failed_count` | 失敗したタスクの総数。 |
| `doris_fe_streaming_job_get_meta_count` | ソースのメタデータ取得の試行総数。失敗した試行も含みます。 |
| `doris_fe_streaming_job_get_meta_latency` | ソースのメタデータ取得にかかった合計時間（ミリ秒）。 |
| `doris_fe_streaming_job_get_meta_fail_count` | ジョブの一時停止につながったソースメタデータの取得失敗回数。 |

## CDC ドライバーとスナップショットの並列度を設定する

4.1.6（4.1 系）および 4.2.0（4.2 系）以降では、HTTP または HTTPS の URL から CDC JDBC ドライバーをダウンロードするには、グローバルな `ADMIN` 権限が必要です。この権限がない場合は、クラスターにあらかじめインストールされているドライバーを使用してください。

4.2.1 以降、テーブル自動作成同期（`FROM ... TO ...`）のデフォルトのスナップショット並列度は、スナップショットタスクを実行する BE の CPU コア数の四分の一です。小数点以下は切り捨て、最小値は 1 です。スプリットを一つずつスケジュールするには、`"snapshot_parallelism" = "1"` を設定します。SQL マッピング同期のデフォルト値は引き続き `1` です。

## 共通パラメータ {#common-parameters}

<!-- Knowledge type: Configuration parameters -->

### FE の設定パラメータ {#fe-configuration-parameters}

| パラメータ | デフォルト値 | 説明 |
| ------------------------------------ | ------- | ------------------------------------------------- |
| max_streaming_job_num | 1024 | Streaming ジョブの最大数 |
| job_streaming_task_exec_thread_num | 100 | データ取り込みタスクを実行するスレッド数。 |
| job_streaming_task_consumer_thread_num | 10 | 制御タスク専用プールのスレッド数（4.2.1 以降）。 |
| streaming_task_queue_size | 1024 | 制御タスク用キューの容量（4.2.1 以降）。 |
| max_streaming_task_show_count | 100 | メモリに保持する StreamingTask の実行記録の最大件数 |

### ジョブ共通のデータロード設定パラメータ {#job-common-load-configuration-parameters}

以下のパラメータは `CREATE JOB ... PROPERTIES (...)` で設定します。特に指定のない限り、MySQL、PostgreSQL、OceanBase の継続データロードジョブで使用できます。

| パラメータ | デフォルト値 | 説明 |
| --- | --- | --- |
| `max_interval` | `10` | ソース側に新しいデータがないときのスケジューリング間隔（秒）。1 以上の整数のみ指定でき、`10s` のような単位の接尾辞はサポートされません。 |
| `compute_group` | 現在のセッションまたはユーザーのデフォルトのコンピュートグループ | コンピュートとストレージを分離したモードでのみサポートされます。ジョブを実行するコンピュートグループを指定します。明示的に設定する場合は、空でない値を指定し、ユーザーにそのコンピュートグループの USAGE 権限が必要です。このパラメータが未設定で、現在のセッションにもユーザーにも利用可能なデフォルトのコンピュートグループがない場合、ジョブの作成は失敗します。 |
| `session.<variable_name>` | 対応するセッション変数のデフォルト値 | TVF モードでのみサポートされます。ジョブの INSERT タスク用のセッション変数を設定します。例えば `session.insert_max_filter_ratio` を指定できます。変数名と値には、Doris のセッション変数として有効なものを指定してください。 |

ジョブのプロパティとして指定する `offset` では、CDC ジョブの開始位置は設定されません。ジョブを作成するときは、`FROM MYSQL`、`FROM POSTGRES`、`FROM OCEANBASE`、または `cdc_stream(...)` のソースパラメータで開始位置を設定してください。CDC ジョブを一時停止した後は、`ALTER JOB ... PROPERTIES ("offset" = '<json_offset>')` で位置をリセットできます。MySQL と OceanBase では `{"file":"binlog.000001","pos":"154"}` を、PostgreSQL では `{"lsn":"12345678"}` を使用します。`ALTER JOB` では、位置を厳密に指定する JSON オフセットのみ使用できます。

## 制限事項 {#limitations}

<!-- Knowledge type: Limitations / unsupported boundaries -->

同期範囲、テーブルの自動作成、セマンティクスの保証（exactly-once / at-least-once）については、[機能比較](#capability-comparison)を参照してください。このセクションでは、制約と**サポート対象外**の動作のみを説明します。

### 主キーテーブル {#primary-key-tables}

両方の同期方式で、同期できるのは**主キーを持つ**ソース側のテーブルのみです。対応する Doris テーブルは **Unique Key** テーブルです。テーブル自動作成同期では自動で作成され、SQL マッピング同期ではユーザーが作成します。主キーのないテーブルはサポートされません。

### スキーマ変更（DDL） {#schema-change-ddl}

DDL の同期は [テーブル自動作成同期](#capability-comparison)でのみ適用されます。SQL マッピング同期では DDL は同期されません。デフォルトでは、サポート対象の列の追加や削除が自動で同期されます。4.1.6 / 4.2.0 以降では、Doris がサポート対象外の列変更や主キー変更を検出するとジョブが一時停止するため、変更に手動で対処してからジョブを再開する必要があります。同期先テーブルのスキーマを自分で管理する場合は、`schema_change_behavior=ignore` を指定してスキーマの同期を無効にできます。Doris 4.1.5 ではサポート対象外の変更がスキップされ、スキーマの同期を無効にするパラメータはありません。

サポートされる変更、設定、復旧手順については、[MySQL](./schema-change-mysql.md)、[PostgreSQL](./schema-change-postgresql.md)、[OceanBase](./schema-change-oceanbase.md) のスキーマ変更の同期に関するドキュメントを参照してください。

## よくある質問 {#faq}

<!-- Knowledge type: FAQ / troubleshooting -->

### ソース側でサポート対象外のスキーマ変更が発生したときは、どう復旧すればよいですか？ {#recover-from-an-unsupported-source-schema-change}

4.1.6 / 4.2.0 以降では、Doris がソース側のスキーマ変更を自動で適用できない場合、テーブル自動作成同期のジョブは `[SCHEMA_CHANGE_UNSUPPORTED]` で一時停止し、`CANNOT_RESUME_ERR` を報告することがあります。このエラーでは自動復旧は行われません。Doris の同期先テーブルを確認し、必要に応じて調整してから、[`RESUME JOB`](#resume-a-load-job) を手動で実行してください。詳しくは、[MySQL](./schema-change-mysql.md#recovery-after-an-unsupported-change)、[PostgreSQL](./schema-change-postgresql.md#recovery-after-an-unsupported-change)、[OceanBase](./schema-change-oceanbase.md#recovery-after-an-unsupported-change) のスキーマ変更の同期に関する復旧手順を参照してください。

### MySQL 接続エラー：Public Key Retrieval is not allowed {#mysql-connection-error-public-key-retrieval-is-not-allowed}

**原因** 設定した MySQL ユーザーは SHA256 パスワード認証を使っています。この認証方式では、TLS などのプロトコルを通じてパスワードを送信する必要があります。

**解決策 1** JDBC URL に `allowPublicKeyRetrieval=true` パラメータを追加します。

```text
jdbc:mysql://127.0.0.1:3306?allowPublicKeyRetrieval=true
```

**解決策 2** MySQL ユーザーの認証方式を `mysql_native_password` に変更します。

```sql
ALTER USER 'username'@'%' IDENTIFIED WITH mysql_native_password BY 'password';
FLUSH PRIVILEGES;
```
