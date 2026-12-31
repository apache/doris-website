---
{
    "title": "Routine Load",
    "language": "ja",
    "description": "Apache Doris の Routine Load は Kafka から継続的にデータをコンシュームします。CSV/JSON 形式、Exactly-Once セマンティクス、SSL/Kerberos 認証、ジョブのライフサイクル管理、トラブルシューティングについて説明します。",
    "keywords": [
        "Routine Load",
        "Kafka のリアルタイムデータロード",
        "Doris のストリーミングデータロード",
        "継続的なデータロード",
        "Exactly-Once",
        "Kafka SSL",
        "Kafka Kerberos",
        "Kafka SASL",
        "SASL_PLAINTEXT",
        "SASL_SSL",
        "JSON のデータロード",
        "CSV のデータロード",
        "動的テーブルへのデータロード",
        "単一ストリームから複数テーブルへのデータロード",
        "柔軟な部分列更新",
        "UPDATE_FLEXIBLE_COLUMNS",
        "PAUSED",
        "Routine Load PAUSED",
        "out of range",
        "kafka_broker_version_fallback",
        "property.broker.version.fallback",
        "desired_concurrent_number",
        "max_filter_ratio",
        "ErrorLogUrls",
        "ALTER ROUTINE LOAD",
        "PAUSE ROUTINE LOAD",
        "RESUME ROUTINE LOAD",
        "STOP ROUTINE LOAD"
    ]
}
---

<!-- Knowledge type: Procedures + Configuration parameters + Examples + FAQ -->
<!-- Applicable scenarios: Continuously consume data from Kafka into Doris / Real-time data ingestion / CDC streaming sync -->

Routine Load は、Kafka トピックから継続的にデータをコンシュームし、Doris のテーブルに書き込む、Apache Doris の**ストリーミングデータロード**ジョブです。Routine Load ジョブを送信すると、Doris はジョブを継続して実行し、Kafka クラスター内の指定したトピックからメッセージをコンシュームするタスクをリアルタイムに生成します。**Exactly-Once** セマンティクスにより、データの欠損や重複を防ぎます。

## 目的別ナビゲーション {#quick-navigation}

目的に応じて、該当するセクションを参照してください。

| 目的 | セクション |
| ------- | ------- |
| 最小構成の例をすぐに実行する | [Quick Start](#quick-start) |
| 動作原理、状態遷移、自動復旧の仕組みを理解する | [Basic Principles](#basic-principles) |
| 設定可能なパラメーター（FE/BE/ジョブ/Kafka）をすべて調べる | [Reference Manual](#reference-manual) |
| 用途別の例を探す（エラー許容、フィルタリング、JSON、Kerberos など） | [Import Examples](#import-examples) |
| ジョブが `PAUSED` 状態になった、`out of range` が報告された、または SSL エラーが発生した | [Frequently Asked Questions (FAQ)](#frequently-asked-questions-faq) |

## ユースケース {#use-cases}

<!-- Knowledge type: Scenario description -->

Routine Load は、次のような用途に適しています。

- Kafka トピックのリアルタイムデータを Doris に継続的に同期する。
- **Exactly-Once** セマンティクスでデータの欠損や重複を防ぐ。
- データロード時に列マッピング、フィルタリング、派生列の計算などの変換を行う。
- 単一の Kafka トピックから取得したデータを複数の Doris テーブルに動的に振り分ける（単一ストリーム、複数テーブル）。

### サポートされるデータソースと形式 {#supported-data-sources-and-formats}

Routine Load がデータをコンシュームできるのは **Kafka クラスター**のみです。対応するメッセージ形式は次の二つです。

| 形式 | 説明 |
| ---- | ---- |
| CSV  | 各メッセージは一行で構成され、行末に改行文字を**含みません**。 |
| JSON | 単一の JSON オブジェクト、または複数のオブジェクトを含む JSON 配列です。 |

CSV 形式のデータをロードする際は、NULL 値と空文字列を区別してください。

- NULL 値は `\n` で表します。たとえば `a,\n,b` は、中央の列が NULL 値であることを示します。
- 空文字列を指定するには、値を空のままにします。たとえば `a,,b` は、中央の列が空文字列（`''`）であることを示します。

### 制限事項 {#limitations}

Routine Load で Kafka からデータをコンシュームする場合は、次の制限が適用されます。

| 制限項目 | 説明 |
| ------ | ---- |
| メッセージ形式 | CSV と JSON のテキスト形式のみをサポートします。CSV の各メッセージは一行で構成され、行末に改行文字を**含みません**。 |
| Kafka のバージョン | デフォルトで Kafka 0.10.0.0 以降をサポートします。0.10.0.0 より前の Kafka バージョン（0.9.0、0.8.2、0.8.1、0.8.0）を使用するには、BE 設定の `kafka_broker_version_fallback` を互換性を確保したいバージョンに変更するか、ジョブの作成時に `property.broker.version.fallback` を直接設定します。古いバージョンでは、Kafka パーティションのオフセットを時刻で指定する機能など、Routine Load の新しい機能の一部を利用できない場合があります。 |

## 基本原理 {#basic-principles}

Routine Load は、Kafka トピックから継続的にデータをコンシュームし、Doris に書き込みます。Doris で Routine Load ジョブを作成すると、複数のデータロードタスクを含む長時間実行ジョブが生成されます。

- **データロードジョブ**。Routine Load ジョブは、データソースから継続的にデータをコンシュームする長時間実行ジョブです。
- **データロードタスク**。データロードジョブは、実際にデータをコンシュームする複数のタスクに分割されます。各タスクは独立したトランザクションです。

次の図は、Routine Load の処理の流れを示しています。

![Routine Load](/images/routine-load.png)

処理全体の流れは次のとおりです。

1. クライアントは、Routine Load ジョブの作成リクエストを FE に送信します。FE は Routine Load Manager を通じて、長時間実行するデータロードジョブ（Routine Load Job）を生成します。
2. FE は Job Scheduler を通じて Routine Load Job を複数の Routine Load タスクに分割します。その後、Task Scheduler がタスクを BE ノードに割り当てます。
3. BE で Routine Load タスクのデータロードが完了すると、タスクは FE にトランザクションをコミットし、ジョブのメタデータを更新します。
4. Routine Load タスクがコミットされると、新しいタスクが生成されるか、タイムアウトしたタスクが再試行されます。
5. Task Scheduler は、新しく生成される Routine Load タスクを繰り返しスケジュールします。

### 自動復旧の仕組み {#auto-recovery-mechanism}

<!-- Knowledge type: State machine / Operations rules -->

Routine Load には、ジョブの高可用性を確保するための自動復旧機能があります。ジョブが予期せず一時停止すると、Routine Load Scheduler スレッドがジョブの自動復旧を試みます。Kafka で一時的な障害が発生した場合、障害の解消後に手動介入なしでジョブが再開することがあります。

次の表に、自動復旧するケースと手動での対応が必要なケースを示します。

| 一時停止の原因 | 自動復旧 | 推奨される対応 |
| -------------- | ------------ | -------- |
| Kafka ブローカーに一時的に接続できない、またはネットワークにジッターが発生している | はい | スケジューラーは、待機時間を最長 5 分まで段階的に延ばしながら再試行します。 |
| ユーザーが `PAUSE ROUTINE LOAD` を手動で実行した | いいえ | `RESUME ROUTINE LOAD` を手動で実行してください。 |
| データ品質の問題（`max_filter_ratio` または `max_error_number` を超過） | いいえ | `ErrorLogUrls` でエラーの内容を調べ、データまたはパラメーターを調整してから `RESUME` を実行してください。 |
| オフセットが範囲外、または JSON パスが無効 | いいえ | オフセットまたは JSON パスを修正してから再開してください。 |

スケジューラーが一時停止中のジョブを再試行するかどうかは、`ReasonOfStateChanged` に表示されるエラーコードで判断できます。表示例は `ErrorReason{code=errCode = 105, msg='...'}` です。スケジューラーは、コード 100（手動で一時停止）、102（エラー行が多すぎる）、105（オフセットが範囲外、JSON パスが無効など、先に修正が必要なエラー）では再試行しません。それ以外のコードではすべて再試行します。

## クイックスタート {#quick-start}

<!-- Knowledge type: Procedures -->

実行可能な最小構成の例を使って、Kafka をデータソースとする Routine Load ジョブの作成方法と、状態確認、一時停止、再開、変更、停止の基本操作を説明します。

### データロードジョブの作成 {#create-an-import-job}

[CREATE ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/CREATE-ROUTINE-LOAD) コマンドで、長時間実行する Routine Load のデータロードタスクを作成できます。Routine Load は CSV と JSON のデータをコンシュームできます。

#### CSV データのロード {#import-csv-data}

1. Kafka のサンプルデータを用意します。

    ```bash
    kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic test-routine-load-csv --from-beginning
    1,Emily,25
    2,Benjamin,35
    3,Olivia,28
    4,Alexander,60
    5,Ava,17
    6,William,69
    7,Sophia,32
    8,James,64
    9,Emma,37
    10,Liam,64
    ```

2. ロード先のテーブルを作成します。

    ```sql
    CREATE TABLE testdb.test_routineload_tbl(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. Routine Load のデータロードジョブを作成します。

    ```sql
    CREATE ROUTINE LOAD testdb.example_routine_load_csv ON test_routineload_tbl
    COLUMNS TERMINATED BY ",",
    COLUMNS(user_id, name, age)
    FROM KAFKA(
        "kafka_broker_list" = "192.168.88.62:9092",
        "kafka_topic" = "test-routine-load-csv",
        "property.kafka_default_offsets" = "OFFSET_BEGINNING"
    );
    ```

#### JSON データのロード {#import-json-data}

1. Kafka のサンプルデータを用意します。

    ```bash
    kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic test-routine-load-json --from-beginning
    {"user_id":1,"name":"Emily","age":25}
    {"user_id":2,"name":"Benjamin","age":35}
    {"user_id":3,"name":"Olivia","age":28}
    {"user_id":4,"name":"Alexander","age":60}
    {"user_id":5,"name":"Ava","age":17}
    {"user_id":6,"name":"William","age":69}
    {"user_id":7,"name":"Sophia","age":32}
    {"user_id":8,"name":"James","age":64}
    {"user_id":9,"name":"Emma","age":37}
    {"user_id":10,"name":"Liam","age":64}
    ```

2. ロード先のテーブルを作成します。

    ```sql
    CREATE TABLE testdb.test_routineload_tbl(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. Routine Load のデータロードジョブを作成します。

    ```sql
    CREATE ROUTINE LOAD testdb.example_routine_load_json ON test_routineload_tbl
    COLUMNS(user_id,name,age)
    PROPERTIES(
        "format"="json",
        "jsonpaths"="[\"$.user_id\",\"$.name\",\"$.age\"]"
    )
    FROM KAFKA(
        "kafka_broker_list" = "192.168.88.62:9092",
        "kafka_topic" = "test-routine-load-json",
        "property.kafka_default_offsets" = "OFFSET_BEGINNING"
    );
    ```

:::info 補足
JSON ファイルのルートにある JSON オブジェクトをロードするには、`jsonpaths` に `$.` を設定します。設定例は `PROPERTIES("jsonpaths"="$.")` です。
:::

### データロードの状態確認 {#view-import-status}

Routine Load の状態は、次の二つの観点から確認できます。

- **データロードジョブ**。ロード先のテーブル、サブタスク数、データロードの遅延状況、設定、結果を確認できます。
- **データロードタスク**。サブタスクの状態、コンシュームの進捗、タスクの割り当て先の BE ノードを確認できます。

#### データロードジョブの確認 {#view-the-load-job}

データロードジョブを確認するには、[SHOW ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD) コマンドを使用します。ロード先のテーブル、遅延状況、データロードの設定、エラー情報など、ジョブの基本的な状態を確認できます。

次のコマンドは、`testdb.example_routine_load_csv` のジョブの状態を表示します。

```sql
mysql> SHOW ROUTINE LOAD FOR testdb.example_routine_load\G
*************************** 1. row ***************************
                  Id: 12025
                Name: example_routine_load
          CreateTime: 2024-01-15 08:12:42
           PauseTime: NULL
             EndTime: NULL
              DbName: default_cluster:testdb
           TableName: test_routineload_tbl
        IsMultiTable: false
               State: RUNNING
      DataSourceType: KAFKA
      CurrentTaskNum: 1
       JobProperties: {"max_batch_rows":"200000","timezone":"America/New_York","send_batch_parallelism":"1","load_to_single_tablet":"false","column_separator":"','","line_delimiter":"\n","current_concurrent_number":"1","delete":"*","partial_columns":"false","merge_type":"APPEND","exec_mem_limit":"2147483648","strict_mode":"false","jsonpaths":"","max_batch_interval":"10","max_batch_size":"104857600","fuzzy_parse":"false","partitions":"*","columnToColumnExpr":"user_id,name,age","whereExpr":"*","desired_concurrent_number":"5","precedingFilter":"*","format":"csv","max_error_number":"0","max_filter_ratio":"1.0","json_root":"","strip_outer_array":"false","num_as_string":"false"}
DataSourceProperties: {"topic":"test-topic","currentKafkaPartitions":"0","brokerList":"192.168.88.62:9092"}
    CustomProperties: {"kafka_default_offsets":"OFFSET_BEGINNING","group.id":"example_routine_load_73daf600-884e-46c0-a02b-4e49fdf3b4dc"}
           Statistic: {"receivedBytes":28,"runningTxns":[],"errorRows":0,"committedTaskNum":3,"loadedRows":3,"loadRowsRate":0,"abortedTaskNum":0,"errorRowsAfterResumed":0,"totalRows":3,"unselectedRows":0,"receivedBytesRate":0,"taskExecuteTimeMs":30069}
            Progress: {"0":"2"}
                 Lag: {"0":0}
ReasonOfStateChanged:
        ErrorLogUrls:
            OtherMsg:
                User: root
             Comment:
1 row in set (0.00 sec)
```

#### データロードのサブタスクの確認 {#view-the-load-subtasks}

データロードのサブタスクを確認するには、[SHOW ROUTINE LOAD TASK](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD-TASK) コマンドを使用します。Routine Load ジョブは `WHERE JobName = <job_name>` または `FOR [<db>.]<job_name>` で指定できます（`<db>` を省略すると、現在のデータベースが使用されます）。このコマンドは、ジョブに含まれるサブタスクの状態や、割り当て先の BE の ID などを表示します。

次のコマンドは、`testdb.example_routine_load_csv` のサブタスク情報を表示します。

```sql
mysql> SHOW ROUTINE LOAD TASK WHERE jobname = 'example_routine_load_csv';
+-----------------------------------+-------+-----------+-------+---------------------+---------------------+---------+-------+----------------------+
| TaskId                            | TxnId | TxnStatus | JobId | CreateTime          | ExecuteStartTime    | Timeout | BeId  | DataSourceProperties |
+-----------------------------------+-------+-----------+-------+---------------------+---------------------+---------+-------+----------------------+
| 8cf47e6a68ed4da3-8f45b431db50e466 | 195   | PREPARE   | 12177 | 2024-01-15 12:20:41 | 2024-01-15 12:21:01 | 20      | 10429 | {"4":1231,"9":2603}  |
| f2d4525c54074aa2-b6478cf8daaeb393 | 196   | PREPARE   | 12177 | 2024-01-15 12:20:41 | 2024-01-15 12:21:01 | 20      | 12109 | {"1":1225,"6":1216}  |
| cb870f1553864250-975279875a25fab6 | -1    | NULL      | 12177 | 2024-01-15 12:20:52 | NULL                | 20      | -1    | {"2":7234,"7":4865}  |
| 68771fd8a1824637-90a9dac2a7a0075e | -1    | NULL      | 12177 | 2024-01-15 12:20:52 | NULL                | 20      | -1    | {"3":1769,"8":2982}  |
| 77112dfea5e54b0a-a10eab3d5b19e565 | 197   | PREPARE   | 12177 | 2024-01-15 12:21:02 | 2024-01-15 12:21:02 | 20      | 12098 | {"0":3000,"5":2622}  |
+-----------------------------------+-------+-----------+-------+---------------------+---------------------+---------+-------+----------------------+
```

次の構文も使用できます。

```sql
mysql> SHOW ROUTINE LOAD TASK FOR testdb.example_routine_load_csv;
```

新しい行が追加されない場合は、[check the job state and progress](#why-did-routine-load-stop-loading-data) の手順でジョブの状態と進捗を確認してください。行がロードされても遅延が拡大する場合は、[test a throughput change](#how-do-i-test-a-throughput-change) の手順で設定変更がスループットに与える影響を検証してください。

### データロードジョブの一時停止 {#pause-an-import-job}

[PAUSE ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/PAUSE-ROUTINE-LOAD) コマンドでデータロードジョブを一時停止できます。一時停止したジョブは `PAUSED` 状態に移行し、終了せずに保持されます。`RESUME ROUTINE LOAD` コマンドで再開できます。

```sql
PAUSE ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

### データロードジョブの再開 {#resume-an-import-job}

単一テーブルのジョブを再開するには、対象テーブルに対する `LOAD_PRIV` 権限が必要です。複数テーブルのジョブでは、データベースに対する `LOAD_PRIV` 権限が必要です。

`PAUSED` 状態のデータロードジョブは、[RESUME ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/RESUME-ROUTINE-LOAD) コマンドで再開できます。

```sql
RESUME ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

データロードが再開したことを確認するには、[How do I resume a paused job?](#how-do-i-resume-a-paused-job) を参照してください。

### データロードジョブの変更 {#modify-an-import-job}

作成済みのデータロードジョブは、[ALTER ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/ALTER-ROUTINE-LOAD) コマンドで変更できます。変更する前に、まず `PAUSE ROUTINE LOAD` でジョブを一時停止します。変更が完了したら、`RESUME ROUTINE LOAD` でジョブを再開します。

たとえば、希望する同時実行数を指定するパラメーター `desired_concurrent_number` と Kafka トピックの情報を変更するには、次のようにします。

```sql
ALTER ROUTINE LOAD FOR testdb.example_routine_load_csv
PROPERTIES(
    "desired_concurrent_number" = "3"
)
FROM KAFKA(
    "kafka_broker_list" = "192.168.88.60:9092",
    "kafka_topic" = "test-topic"
);
```

### データロードジョブの取り消し {#cancel-an-import-job}

[STOP ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/STOP-ROUTINE-LOAD) コマンドで、Routine Load のデータロードジョブを停止して削除できます。**削除したデータロードジョブは復元できません**。`SHOW ROUTINE LOAD` コマンドでも表示できなくなります。

```sql
STOP ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

### コンピュートグループの割り当て {#bind-a-compute-group}

**ストレージとコンピュートの分離モード**では、Routine Load のコンピュートグループは次の優先順位で選択されます。

1. `use db@cluster` ステートメントで指定されたコンピュートグループを選択します。
2. ユーザープロパティ `default_compute_group` で指定されたコンピュートグループを選択します。
3. 現在のユーザーがアクセスできるコンピュートグループの中から一つを選択します。

**ストレージとコンピュートの統合モード**では、ユーザープロパティ `resource_tags.location` で指定されたコンピュートグループが選択されます。ユーザープロパティでコンピュートグループが指定されていない場合は、`default` という名前のコンピュートグループが使用されます。

:::caution 注意
Routine Load ジョブのコンピュートグループは**作成時にのみ指定できます**。ジョブを作成した後で、割り当てられたコンピュートグループを変更することはできません。
:::

## リファレンスマニュアル {#reference-manual}

<!-- Knowledge type: Configuration parameters + Syntax reference -->

### データロードコマンドの構文 {#import-command-syntax}

長時間実行する Routine Load のデータロードジョブを作成する構文は、次のとおりです。

```sql
CREATE ROUTINE LOAD [<db_name>.]<job_name> [ON <tbl_name>]
[merge_type]
[load_properties]
[job_properties]
FROM KAFKA [data_source_properties]
[COMMENT "<comment>"]
```

構文の各要素を次の表に示します。

| 要素                    | 説明                                                         |
| ---------------------- | ------------------------------------------------------------ |
| db_name                | データロードタスクを作成するデータベースを指定します。 |
| job_name               | 作成するデータロードタスクの名前を指定します。同じデータベース内に同名のタスクは作成できません。 |
| tbl_name               | ロード先のテーブル名を指定します。省略可能です。省略すると動的テーブル方式が使用されます。この場合、Kafka のデータにテーブル名を含める必要があります。 |
| merge_type             | データのマージ方式です。デフォルト値は APPEND です。<p>次の三つから選択できます。</p><p>- APPEND はデータを追記します。</p><p>- MERGE はデータをマージします。</p><p>- DELETE はロード対象のデータをすべて削除します。</p> |
| load_properties        | データロードの内容を指定します。次の句が含まれます。<p>- column_separator 句</p><p>- columns_mapping 句</p><p>- preceding_filter 句</p><p>- where_predicates 句</p><p>- partitions 句</p><p>- delete_on 句</p><p>- order_by 句</p> |
| job_properties         | Routine Load の共通データロードパラメーターを指定します。 |
| data_source_properties | Kafka データソースのプロパティを指定します。 |
| comment                | データロードジョブのコメントを指定します。 |

### データロードパラメーター {#import-parameter-description}

#### FE の設定パラメーター {#fe-configuration-parameters}

| パラメーター | デフォルト値 | 動的変更 | FE Master のみ | 説明 |
| -------- | ------ | -------- | ------------------ | -------- |
| max_routine_load_task_concurrent_num | 256 | はい | はい | Routine Load のデータロードジョブで同時に実行できるサブタスク数の上限です。デフォルト値の使用を推奨します。設定値が大きすぎると、同時実行されるタスクが増えすぎてクラスターのリソースを消費するおそれがあります。 |
| max_routine_load_task_num_per_be | 1024 | はい | はい | 各 BE で同時に実行できる Routine Load タスク数の上限です。`max_routine_load_task_num_per_be` は、BE 設定の `max_routine_load_thread_pool_size`（デフォルト値は 1024）以下にしてください。 |
| max_routine_load_job_num | 100 | はい | はい | Routine Load ジョブ数の上限です。NEED_SCHEDULE、RUNNING、PAUSED 状態のジョブが含まれます。 |
| period_of_auto_resume_min | 10 (分) | はい | はい | 前回の自動再試行からこの時間が経過すると、次の再試行ではバックオフを最初からやり直します。 |
| routine_load_adaptive_min_batch_interval_sec | 360 (秒) | はい | はい | [adaptive batching](../load-best-practices/routine-load-best-practices.md#213-adaptive-batching) が適用される場合のバッチ処理時間の下限です。すべての Routine Load ジョブに適用されます。 |

#### BE の設定パラメーター {#be-configuration-parameters}

| パラメーター | デフォルト値 | 動的変更 | 説明 |
| -------- | ------ | -------- | ---- |
| max_consumer_num_per_group | 3 | はい | 単一のサブタスクがデータをコンシュームするために生成できるコンシューマー数の上限です。 |

#### データロードの設定パラメーター {#import-configuration-parameters}

Routine Load ジョブを作成する際、`CREATE ROUTINE LOAD` コマンドで各要素のデータロード設定を指定できます。

##### tbl_name 句 {#tbl_name-clause}

ロード先のテーブル名を指定します。省略可能です。

省略すると**動的テーブル**方式が使用されます。この場合、Kafka のデータにテーブル名を含める必要があります。現在は Kafka の Value からテーブル名を抽出する方式のみをサポートしており、データは所定の形式に従う必要があります。JSON の場合は `table_name|{"col1": "val1", "col2": "val2"}` です。ここで、`tbl_name` はテーブル名、`|` はテーブル名とテーブルデータの区切り文字です。CSV 形式のデータも同様で、たとえば `table_name|val1,val2,val3` となります。

:::caution 注意
ここでの `table_name` は Doris のテーブル名と完全に一致する必要があります。一致しない場合、データロードは失敗します。動的テーブルでは `column_mapping` をサポートしていません。
:::

##### merge_type 句 {#merge_type-clause}

`merge_type` でデータのマージ方式を指定できます。次の三つから選択します。

- **APPEND** はデータを追記します。
- **MERGE** はデータをマージします。Unique Key モデルでのみ使用できます。削除フラグ列を設定するには、`[DELETE ON]` と組み合わせて使用する必要があります。
- **DELETE** はロード対象のデータをすべて削除します。

##### load_properties 句 {#load_properties-clause}

`load_properties` でロードするデータのプロパティを指定できます。構文は次のとおりです。

```sql
[COLUMNS TERMINATED BY <column_separator>,]
[COLUMNS (<column1_name>[, <column2_name>, <column_mapping>, ...]),]
[WHERE <where_expr>,]
[PARTITION(<partition1_name>, [<partition2_name>, <partition3_name>, ...]),]
[DELETE ON <delete_expr>,]
[ORDER BY <order_by_column1>[, <order_by_column2>, <order_by_column3>, ...]]
```

各句のパラメーターは次のとおりです。

| 句                    | パラメーター        | 説明                                                         |
| --------------------- | ------------------ | ------------------------------------------------------------ |
| COLUMNS TERMINATED BY | `<column_separator>` | 列の区切り文字を指定します。デフォルトは `\t` です。たとえば、カンマを区切り文字に指定するには、`COLUMN TERMINATED BY ","` と記述します。NULL 値と空文字列は次のように扱います。<p>- NULL 値は `\n` で表します。`a,\n,b` は中央の列が NULL 値であることを示します。</p><p>- 空文字列を指定するには、値を空のままにします。`a,,b` は中央の列が空文字列（`''`）であることを示します。</p> |
| COLUMNS               | `<column_name>`    | 対応する列名を指定します。たとえば、データロードの対象列 `(k1, k2, k3)` を指定するには、`COLUMNS(k1, k2, k3)` と記述します。次の場合は COLUMNS 句を省略できます。<p>- CSV の列とテーブルの列が一対一で対応する場合。</p><p>- JSON のキー名がテーブルの列名と同じ場合。</p> |
| &nbsp;                | `<column_mapping>` | データロード時に、列マッピングを使って列をフィルタリングしたり変換したりできます。たとえば、ロード先の列 k4 を列 k3 から式 k3+1 で計算するには、`COLUMNS(k1, k2, k3, k4 = k3 + 1)` と記述します。詳細は [Data Transformation](../../import/load-data-convert) を参照してください。 |
| WHERE                 | `<where_expr>`     | データソースを条件でフィルタリングします。たとえば、age > 30 を満たすデータのみをロードするには、`WHERE age > 30` と記述します。 |
| PARTITION             | `<partition_name>` | ロード先テーブルのどのパーティションに書き込むかを指定します。省略すると、対応するパーティションに自動的にロードされます。たとえば、パーティション p1 と p2 にロードするには、`PARTITION(p1, p2)` と記述します。 |
| DELETE ON             | `<delete_expr>`    | MERGE でのデータロード時に、`delete_expr` で削除対象の列を指定します。たとえば、MERGE 時に age > 30 を満たす列を削除するには、`DELETE ON age > 30` と記述します。 |
| ORDER BY              | `<order_by_column>` | Unique Key モデルでのみ有効です。ロードするデータのシーケンス列を指定し、データの順序を維持します。たとえば、`create_time` をシーケンス列に指定するには、`ORDER BY create_time` と記述します。詳細は [Data Update / Sequence Column](../../../data-operate/update/update-of-unique-model) を参照してください。 |

##### job_properties 句 {#job_properties-clause}

Routine Load のデータロードジョブを作成する際、`job_properties` 句でジョブのプロパティを指定できます。構文は次のとおりです。

```sql
PROPERTIES ("<key1>" = "<value1>"[, "<key2>" = "<value2>" ...])
```

`job_properties` 句で指定できるパラメーターは次のとおりです。

**バージョン履歴**

- `max_batch_size` の上限は 1 GB から 10 GB に引き上げられました。この変更は Doris 2.1.1 で適用されました。
- デフォルト値は 100 MB から 1 GB に引き上げられました。この変更は Doris 2.1.5 と 3.0.0 で適用されました。
- 上限 10 GB とデフォルト値 1 GB は、3.x、4.x、dev の全体に適用されます。

| パラメーター | 説明 |
| ---- | ---- |
| desired_concurrent_number | <p>デフォルト値は 256 です。</p><p>ジョブの希望同時実行数のデフォルト値は、FE の設定 `max_routine_load_task_concurrent_num` の値です。スケジューラーは次の式でタスク数を求めます。</p><p>`min(topic_partition_num, desired_concurrent_number, max_routine_load_task_concurrent_num)`</p><p>- `topic_partition_num` は、ジョブがサブスクライブしている Kafka パーティションの数です。</p><p>- `desired_concurrent_number` は、このパラメーターの値です。</p><p>- `max_routine_load_task_concurrent_num` は、FE で設定された Routine Load タスクの最大並列数です。</p> |
| max_batch_interval | 各サブタスクがデータをコンシュームする時間の上限を秒単位で指定します。0 より大きい値を指定する必要があります。デフォルト値は 60 です。`max_batch_interval`、`max_batch_rows`、`max_batch_size` がサブタスクの実行上限を定めます。いずれか一つの上限に達すると、データロードのサブタスクが終了し、新しいサブタスクが生成されます。 |
| max_batch_rows | 各サブタスクが読み取れる Kafka メッセージ数の上限です。200000 以上である必要があります。デフォルト値は 20000000 です。`max_batch_interval`、`max_batch_rows`、`max_batch_size` がサブタスクの実行上限を定めます。いずれか一つの上限に達すると、データロードのサブタスクが終了し、新しいサブタスクが生成されます。 |
| max_batch_size | 各サブタスクが読み取れる最大バイト数です。単位はバイトで、範囲は 100 MB から 10 GB（104857600 から 10737418240 バイト、両端を含む）、デフォルト値は 1 GB です。`max_batch_interval`、`max_batch_rows`、`max_batch_size` がサブタスクの実行上限を定めます。いずれか一つの上限に達すると、データロードのサブタスクが終了し、新しいサブタスクが生成されます。 |
| max_error_number | サンプリングウィンドウ内で許容されるエラー行数の上限です。0 以上である必要があります。デフォルト値は 0 で、エラー行を許容しません。サンプリングウィンドウは `max_batch_rows * 10` です。ウィンドウ内のエラー行数が `max_error_number` を超えると、Routine Load ジョブは一時停止します。データ品質の問題は手動で調査する必要があります。調査には `ErrorLogUrls` フィールドを使用します。このフィールドは [SHOW ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD) コマンドの結果に含まれます。WHERE 条件で除外された行は、エラー行としてカウントされません。 |
| strict_mode | 厳格モードを有効にするかどうかを指定します。デフォルトでは無効です。厳格モードでは、データロード時の列の型変換に対して厳密なフィルタリングを行います。有効にすると、変換前に NULL でなかった値が列の型変換後に NULL になった場合、その値はフィルタリングで除外されます。<p>フィルタリングの規則は次のとおりです。</p><p>- 厳格モードは派生列（関数で変換して生成する列）には影響しません。</p><p>- 列の型変換が必要な場合、型が正しくないデータは除外されます。除外されたデータは `ErrorLogUrls` から確認できます。このフィールドは [SHOW ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD) の結果に含まれます。</p><p>- ロード先の列の型に値の範囲制限があり、元のデータが型変換に成功しても範囲制限を満たさない場合、厳格モードは影響しません。たとえば、型が `decimal(1,0)` で元のデータが 10 の場合、型変換には成功しますが、列で宣言された範囲には収まりません。詳細は [Strict Mode](../../../data-operate/import/handling-messy-data#strict-mode-strict_mode) を参照してください。</p> |
| timezone | データロードジョブで使用するタイムゾーンを指定します。デフォルトはセッションのタイムゾーンパラメーターの値です。このパラメーターは、データロードに関わるすべてのタイムゾーン関連関数の結果に影響します。 |
| format | ロードするデータの形式を指定します。デフォルトは CSV です。JSON 形式もサポートされています。 |
| jsonpaths | ロードするデータが JSON 形式の場合、`jsonpaths` で JSON データから抽出するフィールドを指定できます。設定例は `"jsonpaths" = "[\"$.userid\",\"$.username\",\"$.age\",\"$.city\"]"` です。 |
| json_root | ロードするデータが JSON 形式の場合、`json_root` で JSON データのルートノードを指定できます。Doris は `json_root` で指定したルートノードから要素を抽出し、解析します。デフォルトは空です。設定例は `"json_root" = "$.RECORDS"` です。 |
| strip_outer_array | ロードするデータが JSON 形式の場合に `strip_outer_array` を true に設定すると、JSON データを配列として扱い、各要素を一行として処理します。デフォルトは false です。Kafka の JSON データは配列になっていることが多く、その場合、最外層は角括弧 `[]` で囲まれています。この場合は `"strip_outer_array" = "true"` を指定できます。たとえば、次のデータは二行として解析されます。`[{"user_id":1,"name":"Emily","age":25},{"user_id":2,"name":"Benjamin","age":35}]` |
| send_batch_parallelism | バッチデータ送信時の並列度を指定します。指定した並列度が BE 設定の `max_send_batch_parallelism_per_job` を超える場合、コーディネーターを担当する BE は `max_send_batch_parallelism_per_job` の値を使用します。 |
| load_to_single_tablet | タスクのデータを、対応するパーティション内の単一のタブレットにのみロードできます。デフォルトは false です。このパラメーターは、ランダムバケット方式の OLAP テーブルにデータをロードする場合にのみ設定できます。 |
| partial_columns | 部分列更新を有効にするかどうかを指定します。デフォルトは false です。このパラメーターを設定できるのは、テーブルが Unique モデルで Merge on Write を使用している場合に限られます。単一ストリームから複数テーブルへのデータロードでは、このパラメーターはサポートされていません。詳細は [Partial Column Update](../../../data-operate/update/partial-column-update.md) を参照してください。 |
| unique_key_update_mode | Unique Key テーブルの更新モードを指定します（Doris 4.0.4 以降の 4.0 系列、および 4.1.0 以降でサポートされます）。次のオプションを指定できます。<ul><li>`UPSERT`（デフォルト）は、行全体の標準的な挿入または更新を行います。</li><li>`UPDATE_FIXED_COLUMNS` は、すべての行で同じ列を更新する部分列更新です。`partial_columns=true` と同じです。</li><li>`UPDATE_FLEXIBLE_COLUMNS` は、行ごとに異なる列を更新できる柔軟な部分列更新です。JSON 形式を使用し、テーブルに `enable_unique_key_skip_bitmap_column=true` を設定する必要があります。`jsonpaths`、`fuzzy_parse`、`COLUMNS` 句とは併用できません。</li></ul>詳細は [Partial Column Update](../../../data-operate/update/partial-column-update#flexible-column-update) を参照してください。 |
| partial_update_new_key_behavior | Unique モデルの Merge on Write テーブルで部分列更新を行う際に、新規行の挿入をどう扱うかを指定します。`APPEND` と `ERROR` の二種類があります。<br/>- `APPEND` は新規行の挿入を許可します。<br/>- `ERROR` では、新規行を挿入しようとするとデータロードが失敗し、エラーが報告されます。 |
| max_filter_ratio | サンプリングウィンドウ内で許容されるフィルタリング率の上限です。0 以上 1 以下である必要があります。デフォルト値は 1.0 です。エラー行数が `max_error_number`（デフォルト値は `0`）を超えると、ジョブが一時停止することがあります。サンプリングウィンドウは `max_batch_rows * 10` です。ウィンドウ内のエラー行数を総行数で割った値が `max_filter_ratio` を超えると、Routine Load ジョブは一時停止します。データ品質の問題は手動で調査する必要があります。WHERE 条件で除外された行は、エラー行としてカウントされません。 |
| enclose | 囲み文字を指定します。CSV データのフィールドに行や列の区切り文字が含まれる場合、単一バイトの囲み文字を指定すると、フィールドが意図せず分割されるのを防げます。たとえば、列の区切り文字が `,` で囲み文字が `'` の場合、データ `a,'b,c'` のうち `b,c` は単一のフィールドとして解析されます。 |
| escape | エスケープ文字を指定します。フィールド内で囲み文字と同じ文字をエスケープするために使います。たとえば、データ `a,'b,'c'` の囲み文字が `'` のとき、`b,'c` を単一のフィールドとして解析するには、単一バイトのエスケープ文字（`\` など）を指定し、データを `a,'b,\'c'` に変更する必要があります。 |

#### data_source_properties 句 {#data_source_properties-clause}

Routine Load のデータロードジョブを作成する際、`data_source_properties` 句で Kafka データソースのプロパティを指定できます。構文は次のとおりです。

```sql
FROM KAFKA ("<key1>" = "<value1>"[, "<key2>" = "<value2>" ...])
```

`data_source_properties` 句で指定できるパラメーターは次のとおりです。

| パラメーター | 説明 |
| ---- | ---- |
| kafka_broker_list | Kafka ブローカーの接続情報を指定します。形式は `<kafka_broker_ip>:<kafka port>` です。複数のブローカーを指定するときはカンマで区切ります。設定例は `"kafka_broker_list" = "<broker1_ip>:9092,<broker2_ip>:9092"` です。 |
| kafka_topic | サブスクライブする Kafka トピックを指定します。単一のデータロードジョブでコンシュームできる Kafka トピックは一つだけです。 |
| kafka_partitions | サブスクライブする Kafka パーティションを指定します。省略した場合は、デフォルトで全パーティションからコンシュームします。 |
| kafka_offsets | Kafka パーティションからデータをコンシュームし始めるオフセットです。時刻を指定した場合は、指定時刻以降のオフセットのうち、最も新しいオフセットからコンシュームを開始します。0 以上の具体的なオフセット値、または次のいずれかの形式を指定できます。<p>- `OFFSET_BEGINNING` は、データが取得可能な位置からサブスクライブします。</p><p>- `OFFSET_END` は、末尾からサブスクライブします。</p><p>- `"2021-05-22 11:00:00"` のような時刻形式。</p><p>省略すると、デフォルトでトピックの全パーティションを `OFFSET_END` からサブスクライブします。複数の開始オフセットを指定する場合は、`"kafka_offsets" = "101,0,OFFSET_BEGINNING,OFFSET_END"` または `"kafka_offsets" = "2021-05-22 11:00:00,2021-05-22 11:00:00"` のようにカンマで区切ります。</p><p>時刻形式と OFFSET 形式は混在できません。</p> |
| property | Kafka のカスタムパラメーターを指定します。Kafka シェルの `--property` パラメーターに相当します。パラメーターの値がファイルの場合は、値の先頭にキーワード `FILE:` を付けます。ファイルを作成するには、[CREATE FILE](../../../sql-manual/sql-statements/security/CREATE-FILE) コマンドを参照してください。指定できるその他のカスタムパラメーターについては、librdkafka の公式ドキュメント [CONFIGURATION](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md) にあるクライアント側の設定を参照してください。設定例は `"property.client.id" = "12345"`、`"property.group.id" = "group_id_0"`、`"property.ssl.ca.location" = "FILE:ca.pem"` です。 |

`data_source_properties` で Kafka のプロパティ用パラメーターを設定することで、安全な接続に必要なオプションを指定できます。Doris は現在、プレーンテキスト（デフォルト）、SSL、PLAIN、Kerberos など、複数の Kafka セキュリティプロトコルをサポートしています。

### データロードの状態 {#import-status}

`SHOW ROUTINE LOAD` コマンドでデータロードジョブの状態を確認できます。

```sql
SHOW [ALL] ROUTINE LOAD [FOR jobName];
```

出力例は次のとおりです。

```sql
mysql> SHOW ROUTINE LOAD FOR testdb.example_routine_load\G
*************************** 1. row ***************************
                  Id: 12025
                Name: example_routine_load
          CreateTime: 2024-01-15 08:12:42
           PauseTime: NULL
             EndTime: NULL
              DbName: default_cluster:testdb
           TableName: test_routineload_tbl
        IsMultiTable: false
               State: RUNNING
      DataSourceType: KAFKA
      CurrentTaskNum: 1
       JobProperties: {"max_batch_rows":"200000","timezone":"America/New_York","send_batch_parallelism":"1","load_to_single_tablet":"false","column_separator":"','","line_delimiter":"\n","current_concurrent_number":"1","delete":"*","partial_columns":"false","merge_type":"APPEND","exec_mem_limit":"2147483648","strict_mode":"false","jsonpaths":"","max_batch_interval":"10","max_batch_size":"104857600","fuzzy_parse":"false","partitions":"*","columnToColumnExpr":"user_id,name,age","whereExpr":"*","desired_concurrent_number":"5","precedingFilter":"*","format":"csv","max_error_number":"0","max_filter_ratio":"1.0","json_root":"","strip_outer_array":"false","num_as_string":"false"}
DataSourceProperties: {"topic":"test-topic","currentKafkaPartitions":"0","brokerList":"192.168.88.62:9092"}
    CustomProperties: {"kafka_default_offsets":"OFFSET_BEGINNING","group.id":"example_routine_load_73daf600-884e-46c0-a02b-4e49fdf3b4dc"}
           Statistic: {"receivedBytes":28,"runningTxns":[],"errorRows":0,"committedTaskNum":3,"loadedRows":3,"loadRowsRate":0,"abortedTaskNum":0,"errorRowsAfterResumed":0,"totalRows":3,"unselectedRows":0,"receivedBytesRate":0,"taskExecuteTimeMs":30069}
            Progress: {"0":"2"}
                 Lag: {"0":0}
ReasonOfStateChanged:
        ErrorLogUrls:
            OtherMsg:
                User: root
             Comment:
1 row in set (0.00 sec)
```

出力の各列の意味は次のとおりです。

| 出力列               | 説明                                                         |
| -------------------- | ------------------------------------------------------------ |
| Id                   | Doris が自動生成するジョブ ID です。 |
| Name                 | ジョブ名です。 |
| CreateTime           | ジョブが作成された時刻です。 |
| PauseTime            | ジョブが最後に一時停止した時刻です。 |
| EndTime              | ジョブが終了した時刻です。 |
| DbName               | 対応するデータベース名です。 |
| TableName            | 対応するテーブル名です。複数テーブルへのデータロードジョブ（動的テーブル）では、個別のテーブル名に代わり `multi-table` が表示されます。 |
| IsMultiTable         | 単一ストリームから複数のテーブルにデータをロードするジョブかどうかを示します。 |
| State                | ジョブの実行状態です。状態は 5 種類あります。後述の [Job State Machine](#job-state-machine) を参照してください。 |
| DataSourceType       | データソースの種類です。値は KAFKA です。 |
| CurrentTaskNum       | 現在のサブタスク数です。 |
| JobProperties        | ジョブ設定の詳細です。 |
| DataSourceProperties | データソース設定の詳細です。 |
| CustomProperties     | カスタム設定です。 |
| Statistic            | ジョブの実行状況に関する統計情報です。 |
| Progress             | ジョブの進捗です。Kafka データソースの場合は、各パーティションでコンシューム済みのオフセットを表示します。たとえば `{"0":"2"}` は、Kafka パーティション 0 のコンシュームの進捗が 2 であることを示します。 |
| Lag                  | ジョブの遅延状況です。Kafka データソースの場合は、各パーティションのコンシュームの遅延を表示します。たとえば `{"0":10}` は、Kafka パーティション 0 のコンシュームの遅延が 10 であることを示します。 |
| ReasonOfStateChanged | ジョブの状態が変化した理由です。 |
| ErrorLogUrls         | フィルタリングで除外された品質の低いデータを確認できる URL です。 |
| OtherMsg             | その他のエラー情報です。 |

### ジョブの状態遷移 {#job-state-machine}

<!-- Knowledge type: State machine -->

Routine Load ジョブには 5 種類の状態があります。各状態の遷移は次のとおりです。

| 状態 | 意味 | 遷移のきっかけ | 遷移先の候補 |
| ---- | ---- | -------- | -------------- |
| `NEED_SCHEDULE` | ジョブはスケジュール待ちです。 | `CREATE ROUTINE LOAD` または `RESUME ROUTINE LOAD` 実行後の初期状態です。 | `RUNNING` / `PAUSED` / `STOPPED` / `CANCELLED` |
| `RUNNING` | ジョブのタスクが作成されています。データをコンシュームしているかどうかは進捗で確認してください。 | スケジューラーがジョブをタスクに分割すると、この状態になります。 | `NEED_SCHEDULE` / `PAUSED` / `STOPPED` / `CANCELLED` |
| `PAUSED` | ジョブは一時停止中で、終了せずに保持されています。 | 手動で `PAUSE ROUTINE LOAD` を実行するか、例外発生時に自動で一時停止します。 | `NEED_SCHEDULE`（手動での `RESUME` または自動復旧） / `STOPPED` / `CANCELLED` |
| `STOPPED` | ジョブは停止済みで、**再開できません**。 | `STOP ROUTINE LOAD` の実行。 | 終了状態です。 |
| `CANCELLED` | ジョブはキャンセル済みです。 | データベースやテーブルの削除、またはその他の例外。 | 終了状態です。 |

### インポート時にデータを暗号化する

4.1.3 以降、Routine Load ジョブの `COLUMNS` 句で既存の ENCRYPTKEY を参照できます。ジョブの所有者がその鍵を使用できることを確認してください。この例では、一時列 `tmp_data` がソースデータの三番目のフィールドを受け取ります。ターゲット列 `encrypted_data` には、暗号文が Base64 形式のテキストとして格納されます。

```sql
COLUMNS(id, name, tmp_data, encrypted_data=TO_BASE64(AES_ENCRYPT(tmp_data, KEY demo.load_key)))
```

同じ式を [Stream Load の列マッピング](./stream-load-manual.md#reference-an-encryption-key-in-a-column-mapping)でも使用できます。

## データロードの例 {#import-examples}

<!-- Knowledge type: Procedures + Examples -->

このセクションで紹介する代表的な例を、用途別にまとめます。

| 分類 | シナリオ | 用途 |
| ---- | ---- | -------- |
| データ品質とフィルタリング | [Set Maximum Import Fault Tolerance](#set-maximum-import-fault-tolerance) | データ品質が安定せず、不正なデータを一定の範囲で許容する。 |
| データ品質とフィルタリング | [Set Import Filter Conditions](#set-import-filter-conditions) | 条件を満たすデータのみをロードする。 |
| データ品質とフィルタリング | [Strict Mode Import](#strict-mode-import) | 型変換エラーのあるデータを厳密に除外する。 |
| コンシュームの制御 | [Consume Data from a Specified Offset](#consume-data-from-a-specified-offset) | Kafka のオフセットを厳密に指定する。 |
| コンシュームの制御 | [Specify the group.id and client.id of the Consumer Group](#specify-the-groupid-and-clientid-of-the-consumer-group) | Kafka コンシューマーの識別子をカスタマイズする。 |
| データ書き込みの制御 | [Import Data into a Specified Partition](#import-data-into-a-specified-partition) | ロード先テーブルの指定したパーティションにのみ書き込む。 |
| データ書き込みの制御 | [Set the Import Timezone](#set-the-import-timezone) | 異なるタイムゾーンの時刻フィールドを扱う。 |
| データ書き込みの制御 | [Set merge_type](#set-merge_type) | Unique Key テーブルへの書き込み時に、データを削除またはマージする。 |
| データ変換 | [Column Mapping and Derived Column Computation in Import](#column-mapping-and-derived-column-computation-in-import) | データロード中にフィールドの値を計算する。 |
| データ変換 | [Import Data with Enclosing Characters](#import-data-with-enclosing-characters) | 区切り文字を含む CSV フィールドを扱う。 |
| 複雑な形式 | [JSON Format Import](#json-format-import) | JSON 形式の Kafka データをロードする。 |
| 複雑な形式 | [Import Complex Types](#import-complex-types) | Array、Map、Bitmap、HLL などの型を扱う。 |
| セキュリティと複数テーブル | [Kafka Security Authentication](#kafka-security-authentication) | SSL/Kerberos/PLAIN などの認証を使用する。 |
| セキュリティと複数テーブル | [Single-Stream Multi-Table Import](#single-stream-multi-table-import) | 一つのトピックのデータを複数の Doris テーブルに書き込む。 |

### データロード時のエラー許容上限の設定 {#set-maximum-import-fault-tolerance}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,dirty_data
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test01 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job01 ON routine_test01
            COLUMNS TERMINATED BY ","
            PROPERTIES
            (
                "max_filter_ratio"="0.5",
                "max_error_number" = "100",
                "strict_mode" = "true"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad01",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test01;
    +------+------------+------+
    | id   | name       | age  |
    +------+------------+------+
    |    1 | Benjamin   |   18 |
    |    2 | Emily      |   20 |
    +------+------------+------+
    2 rows in set (0.01 sec)
    ```

### 指定したオフセットからのコンシューム {#consume-data-from-a-specified-offset}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    4,Sophia,24
    5,William,26
    6,Charlotte,28
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test02 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job02 ON routine_test02
            COLUMNS TERMINATED BY ","
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad02",
                "kafka_partitions" = "0",
                "kafka_offsets" = "3"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test02;
    +------+--------------+------+
    | id   | name         | age  |
    +------+--------------+------+
    |    4 | Sophia       |   24 |
    |    5 | William      |   26 |
    |    6 | Charlotte    |   28 |
    +------+--------------+------+
    3 rows in set (0.01 sec)
    ```

### コンシューマーグループの group.id と client.id の指定 {#specify-the-groupid-and-clientid-of-the-consumer-group}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test03 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job03 ON routine_test03
            COLUMNS TERMINATED BY ","
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad01",
                "property.group.id" = "kafka_job03",
                "property.client.id" = "kafka_client_03",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test03;
    +------+------------+------+
    | id   | name       | age  |
    +------+------------+------+
    |    1 | Benjamin   |   18 |
    |    2 | Emily      |   20 |
    |    3 | Alexander  |   22 |
    +------+------------+------+
    3 rows in set (0.01 sec)
    ```

### データロード時のフィルタリング条件の設定 {#set-import-filter-conditions}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    4,Sophia,24
    5,William,26
    6,Charlotte,28
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test04 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job04 ON routine_test04
            COLUMNS TERMINATED BY ",",
            WHERE id >= 3
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad04",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test04;
    +------+--------------+------+
    | id   | name         | age  |
    +------+--------------+------+
    |    4 | Sophia       |   24 |
    |    5 | William      |   26 |
    |    6 | Charlotte    |   28 |
    +------+--------------+------+
    3 rows in set (0.01 sec)
    ```

### 指定したパーティションへのデータロード {#import-data-into-a-specified-partition}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18,2024-02-04 10:00:00
    2,Emily,20,2024-02-05 11:00:00
    3,Alexander,22,2024-02-06 12:00:00
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test05 (
        id      INT            NOT NULL  COMMENT "ID",
        name    VARCHAR(30)    NOT NULL  COMMENT "Name",
        age     INT                      COMMENT "Age",
        date    DATETIME                 COMMENT "Date"
    )
    DUPLICATE KEY(`id`)
    PARTITION BY RANGE(`id`)
    (PARTITION partition_a VALUES [("0"), ("1")),
    PARTITION partition_b VALUES [("1"), ("2")),
    PARTITION partition_c VALUES [("2"), ("3")))
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job05 ON routine_test05
            COLUMNS TERMINATED BY ",",
            PARTITION(partition_b)
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad05",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test05;
    +------+----------+------+---------------------+
    | id   | name     | age  | date                |
    +------+----------+------+---------------------+
    |    1 | Benjamin |   18 | 2024-02-04 10:00:00 |
    +------+----------+------+---------------------+
    1 rows in set (0.01 sec)
    ```

### データロードのタイムゾーンの設定 {#set-the-import-timezone}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18,2024-02-04 10:00:00
    2,Emily,20,2024-02-05 11:00:00
    3,Alexander,22,2024-02-06 12:00:00
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test06 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        date    DATETIME                 COMMENT "date"
    )
    DUPLICATE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job06 ON routine_test06
            COLUMNS TERMINATED BY ","
            PROPERTIES
            (
                "timezone" = "Asia/Shanghai"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad06",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test06;
    +------+-------------+------+---------------------+
    | id   | name        | age  | date                |
    +------+-------------+------+---------------------+
    |    1 | Benjamin    |   18 | 2024-02-04 10:00:00 |
    |    2 | Emily       |   20 | 2024-02-05 11:00:00 |
    |    3 | Alexander   |   22 | 2024-02-06 12:00:00 |
    +------+-------------+------+---------------------+
    3 rows in set (0.00 sec)
    ```

### merge_type の設定 {#set-merge_type}

#### merge_type を指定した削除 {#specify-merge_type-to-perform-delete}

1. ロードするサンプルデータ

    ```sql
    3,Alexander,22
    5,William,26
    ```

    ロード前のテーブルデータ

    ```sql
    mysql> SELECT * FROM routine_test07;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    |    4 | Sophia         |   24 |
    |    5 | William        |   26 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test07 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    UNIQUE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job07 ON routine_test07
            WITH DELETE
            COLUMNS TERMINATED BY ","
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad07",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> SELECT * FROM routine_test07;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    4 | Sophia         |   24 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    ```

#### merge_type を指定したマージ {#specify-merge_type-to-perform-merge}

1. ロードするサンプルデータ

    ```sql
    1,xiaoxiaoli,28
    2,xiaoxiaowang,30
    3,xiaoxiaoliu,32
    4,dadali,34
    5,dadawang,36
    6,dadaliu,38
    ```

    ロード前のテーブルデータ

    ```sql
    mysql> SELECT * FROM routine_test08;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    |    4 | Sophia         |   24 |
    |    5 | William        |   26 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    6 rows in set (0.01 sec)
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test08 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    UNIQUE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job08 ON routine_test08
            WITH MERGE
            COLUMNS TERMINATED BY ",",
            DELETE ON id = 2
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad08",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> SELECT * FROM routine_test08;
    +------+-------------+------+
    | id   | name        | age  |
    +------+-------------+------+
    |    1 | xiaoxiaoli  |   28 |
    |    3 | xiaoxiaoliu |   32 |
    |    4 | dadali      |   34 |
    |    5 | dadawang    |   36 |
    |    6 | dadaliu     |   38 |
    +------+-------------+------+
    5 rows in set (0.00 sec)
    ```

#### マージ方式のデータロードでのシーケンス列の指定 {#specify-the-sequence-column-for-merge-imports}

1. ロードするサンプルデータ

    ```sql
    1,xiaoxiaoli,28
    2,xiaoxiaowang,30
    3,xiaoxiaoliu,32
    4,dadali,34
    5,dadawang,36
    6,dadaliu,38
    ```

    ロード前のテーブルデータ

    ```sql
    mysql> SELECT * FROM routine_test09;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    |    4 | Sophia         |   24 |
    |    5 | William        |   26 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    6 rows in set (0.01 sec)
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test08 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    UNIQUE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1
    PROPERTIES (
        "function_column.sequence_col" = "age"
    );
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job09 ON routine_test09
            WITH MERGE
            COLUMNS TERMINATED BY ",",
            COLUMNS(id, name, age),
            DELETE ON id = 2,
            ORDER BY age
            PROPERTIES
            (
                "desired_concurrent_number"="1",
                "strict_mode" = "false"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad09",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> SELECT * FROM routine_test09;
    +------+-------------+------+
    | id   | name        | age  |
    +------+-------------+------+
    |    1 | xiaoxiaoli  |   28 |
    |    3 | xiaoxiaoliu |   32 |
    |    4 | dadali      |   34 |
    |    5 | dadawang    |   36 |
    |    6 | dadaliu     |   38 |
    +------+-------------+------+
    5 rows in set (0.00 sec)
    ```

### データロード時の列マッピングと派生列の計算 {#column-mapping-and-derived-column-computation-in-import}

1. ロードするサンプルデータ

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test10 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "number"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job10 ON routine_test10
            COLUMNS TERMINATED BY ",",
            COLUMNS(id, name, age, num=age*10)
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad10",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> SELECT * FROM routine_test10;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.01 sec)
    ```

### 囲み文字を使ったデータロード {#import-data-with-enclosing-characters}

1. ロードするサンプルデータ

    ```sql
    1,"Benjamin",18
    2,"Emily",20
    3,"Alexander",22
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test11 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "number"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job11 ON routine_test11
            COLUMNS TERMINATED BY ","
            PROPERTIES
            (
                "desired_concurrent_number"="1",
                "enclose" = "\""
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad12",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> SELECT * FROM routine_test11;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.02 sec)
    ```

### JSON 形式のデータロード {#json-format-import}

#### シンプルモードでの JSON データロード {#import-json-data-in-simple-mode}

1. ロードするサンプルデータ

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18 }
    { "id" : 2, "name" : "Emily", "age":20 }
    { "id" : 3, "name" : "Alexander", "age":22 }
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test12 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job12 ON routine_test12
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad12",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test12;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    +------+----------------+------+
    3 rows in set (0.02 sec)
    ```

#### マッチモードでの複雑な JSON データのロード {#import-complex-json-data-in-match-mode}

1. ロードするサンプルデータ

    ```sql
    { "name" : "Benjamin", "id" : 1, "num":180 , "age":18 }
    { "name" : "Emily", "id" : 2, "num":200 , "age":20 }
    { "name" : "Alexander", "id" : 3, "num":220 , "age":22 }
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test13 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "num"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job13 ON routine_test13
            COLUMNS(name, id, num, age)
            PROPERTIES
            (
                "format" = "json",
                "jsonpaths" = "[\"$.name\",\"$.id\",\"$.num\",\"$.age\"]"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad13",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test13;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.01 sec)
    ```

#### JSON のルートノードを指定したデータロード {#import-data-with-a-specified-json-root-node}

1. ロードするサンプルデータ

    ```sql
    {"id": 1231, "source" :{ "id" : 1, "name" : "Benjamin", "age":18 }}
    {"id": 1232, "source" :{ "id" : 2, "name" : "Emily", "age":20 }}
    {"id": 1233, "source" :{ "id" : 3, "name" : "Alexander", "age":22 }}
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test14 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job14 ON routine_test14
            PROPERTIES
            (
                "format" = "json",
                "json_root" = "$.source"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad14",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test14;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    +------+----------------+------+
    3 rows in set (0.01 sec)
    ```

#### データロード時の列マッピングと派生列の計算（JSON） {#column-mapping-and-derived-column-computation-in-import-json}

1. ロードするサンプルデータ

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18 }
    { "id" : 2, "name" : "Emily", "age":20 }
    { "id" : 3, "name" : "Alexander", "age":22 }
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test15 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "num"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job15 ON routine_test15
            COLUMNS(id, name, age, num=age*10)
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad15",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test15;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.01 sec)
    ```

#### 柔軟な部分列更新 {#flexible-partial-column-update}

:::info Routine Load の対応バージョン
Routine Load の `unique_key_update_mode` プロパティ（`UPDATE_FLEXIBLE_COLUMNS` による柔軟な部分列更新を含む）は、Doris 4.0.4 から 4.0 系列でサポートされ、4.1.0 以降でもサポートされます。3.x および 4.0.0–4.0.3 の Routine Load は `unique_key_update_mode` をサポートしていません（更新対象の列を固定した部分列更新には `partial_columns=true` を使用します）。Stream Load では 3.1.0 で柔軟な部分列更新に対応しましたが、これらの旧バージョンの Routine Load では利用できません。
:::

この例では、行ごとに異なる列を更新できる、柔軟な部分列更新の使い方を示します。変更レコードに含まれるフィールドがレコードごとに異なることがあるため、**CDC のシナリオ**で役立ちます。

1. ロードするサンプルデータ（JSON レコードごとに異なる列を更新します）

    ```json
    {"id": 1, "balance": 150.00, "last_active": "2024-01-15 10:30:00"}
    {"id": 2, "city": "Shanghai", "age": 28}
    {"id": 3, "name": "Alice", "balance": 500.00, "city": "Beijing"}
    {"id": 1, "age": 30}
    {"id": 4, "__DORIS_DELETE_SIGN__": 1}
    ```

2. テーブルを作成します（Merge-on-Write とスキップビットマップ列を有効にする必要があります）。

    ```sql
    CREATE TABLE demo.routine_test_flexible (
        id           INT            NOT NULL  COMMENT "id",
        name         VARCHAR(30)              COMMENT "name",
        age          INT                      COMMENT "age",
        city         VARCHAR(50)              COMMENT "city",
        balance      DECIMAL(10,2)            COMMENT "balance",
        last_active  DATETIME                 COMMENT "last active time"
    )
    UNIQUE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1
    PROPERTIES (
        "replication_num" = "1",
        "enable_unique_key_merge_on_write" = "true",
        "enable_unique_key_skip_bitmap_column" = "true"
    );
    ```

3. 初期データを挿入します。

    ```sql
    INSERT INTO demo.routine_test_flexible VALUES
    (1, 'John', 25, 'Shenzhen', 100.00, '2024-01-01 08:00:00'),
    (2, 'Jane', 30, 'Guangzhou', 200.00, '2024-01-02 09:00:00'),
    (3, 'Bob', 35, 'Hangzhou', 300.00, '2024-01-03 10:00:00'),
    (4, 'Tom', 40, 'Nanjing', 400.00, '2024-01-04 11:00:00');
    ```

4. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job_flexible ON routine_test_flexible
            PROPERTIES
            (
                "format" = "json",
                "unique_key_update_mode" = "UPDATE_FLEXIBLE_COLUMNS"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoadFlexible",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

5. データロード結果

    ```sql
    mysql> SELECT * FROM demo.routine_test_flexible ORDER BY id;
    +------+-------+------+-----------+---------+---------------------+
    | id   | name  | age  | city      | balance | last_active         |
    +------+-------+------+-----------+---------+---------------------+
    |    1 | John  |   30 | Shenzhen  |  150.00 | 2024-01-15 10:30:00 |
    |    2 | Jane  |   28 | Shanghai  |  200.00 | 2024-01-02 09:00:00 |
    |    3 | Alice |   35 | Beijing   |  500.00 | 2024-01-03 10:00:00 |
    +------+-------+------+-----------+---------+---------------------+
    3 rows in set (0.01 sec)
    ```

    :::info 補足
    `id=4` の行は `__DORIS_DELETE_SIGN__` により削除されます。各行では、対応する JSON レコードに含まれる列のみが更新されます。
    :::

### 複合型のデータロード {#import-complex-types}

#### Array 型のデータロード {#import-array-data-type}

1. ロードするサンプルデータ

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18, "array":[1,2,3,4,5]}
    { "id" : 2, "name" : "Emily", "age":20, "array":[6,7,8,9,10]}
    { "id" : 3, "name" : "Alexander", "age":22, "array":[11,12,13,14,15]}
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test16
    (
        id      INT             NOT NULL  COMMENT "id",
        name    VARCHAR(30)     NOT NULL  COMMENT "name",
        age     INT                       COMMENT "age",
        array   ARRAY<int(11)>  NULL      COMMENT "test array column"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job16 ON routine_test16
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad16",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test16;
    +------+----------------+------+----------------------+
    | id   | name           | age  | array                |
    +------+----------------+------+----------------------+
    |    1 | Benjamin       |   18 | [1, 2, 3, 4, 5]      |
    |    2 | Emily          |   20 | [6, 7, 8, 9, 10]     |
    |    3 | Alexander      |   22 | [11, 12, 13, 14, 15] |
    +------+----------------+------+----------------------+
    3 rows in set (0.00 sec)
    ```

#### Map 型のデータロード {#import-map-data-type}

1. ロードするサンプルデータ

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18, "map":{"a": 100, "b": 200}}
    { "id" : 2, "name" : "Emily", "age":20, "map":{"c": 300, "d": 400}}
    { "id" : 3, "name" : "Alexander", "age":22, "map":{"e": 500, "f": 600}}
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test17 (
        id      INT                 NOT NULL  COMMENT "id",
        name    VARCHAR(30)         NOT NULL  COMMENT "name",
        age     INT                           COMMENT "age",
        map     Map<STRING, INT>    NULL      COMMENT "test column"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job17 ON routine_test17
        PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad17",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test17;
    +------+----------------+------+--------------------+
    | id   | name           | age  | map                |
    +------+----------------+------+--------------------+
    |    1 | Benjamin       |   18 | {"a":100, "b":200} |
    |    2 | Emily          |   20 | {"c":300, "d":400} |
    |    3 | Alexander      |   22 | {"e":500, "f":600} |
    +------+----------------+------+--------------------+
    3 rows in set (0.01 sec)
    ```

#### Bitmap 型のデータロード {#import-bitmap-data-type}

1. ロードするサンプルデータ

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18, "bitmap_id":243}
    { "id" : 2, "name" : "Emily", "age":20, "bitmap_id":28574}
    { "id" : 3, "name" : "Alexander", "age":22, "bitmap_id":8573}
    ```

2. テーブルスキーマ

    ```sql
    CREATE TABLE demo.routine_test18 (
        id        INT            NOT NULL      COMMENT "id",
        name      VARCHAR(30)    NOT NULL      COMMENT "name",
        age       INT                          COMMENT "age",
        bitmap_id INT                          COMMENT "test",
        device_id BITMAP         BITMAP_UNION  COMMENT "test column"
    )
    AGGREGATE KEY (`id`,`name`,`age`,`bitmap_id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job18 ON routine_test18
            COLUMNS(id, name, age, bitmap_id, device_id=to_bitmap(bitmap_id))
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad18",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select id, BITMAP_UNION_COUNT(pv) over(order by id) uv from(
        ->    select id, BITMAP_UNION(device_id) as pv
        ->    from routine_test18
        -> group by id
        -> ) final;
    +------+------+
    | id   | uv   |
    +------+------+
    |    1 |    1 |
    |    2 |    2 |
    |    3 |    3 |
    +------+------+
    3 rows in set (0.00 sec)
    ```

#### HLL 型のデータロード {#import-hll-data-type}

1. ロードするサンプルデータ

    ```sql
    2022-05-05,10001,Test01,Beijing,windows
    2022-05-05,10002,Test01,Beijing,linux
    2022-05-05,10003,Test01,Beijing,macos
    2022-05-05,10004,Test01,Hebei,windows
    2022-05-06,10001,Test01,Shanghai,windows
    2022-05-06,10002,Test01,Shanghai,linux
    2022-05-06,10003,Test01,Jiangsu,macos
    2022-05-06,10004,Test01,Shaanxi,windows
    ```

2. テーブルスキーマ

    ```sql
    create table demo.routine_test19 (
        dt        DATE,
        id        INT,
        name      VARCHAR(10),
        province  VARCHAR(10),
        os        VARCHAR(10),
        pv        hll hll_union
    )
    Aggregate KEY (dt,id,name,province,os)
    distributed by hash(id) buckets 10;
    ```

3. データロードコマンド

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job19 ON routine_test19
            COLUMNS TERMINATED BY ",",
            COLUMNS(dt, id, name, province, os, pv=hll_hash(id))
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad19",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. データロード結果

    ```sql
    mysql> select * from routine_test19;
    +------------+-------+----------+----------+---------+------+
    | dt         | id    | name     | province | os      | pv   |
    +------------+-------+----------+----------+---------+------+
    | 2022-05-05 | 10001 | Test01   | Beijing     | windows | NULL |
    | 2022-05-06 | 10001 | Test01   | Shanghai    | windows | NULL |
    | 2022-05-05 | 10002 | Test01   | Beijing     | linux   | NULL |
    | 2022-05-06 | 10002 | Test01   | Shanghai    | linux   | NULL |
    | 2022-05-05 | 10004 | Test01   | Heibei      | windows | NULL |
    | 2022-05-06 | 10004 | Test01   | Shanxi      | windows | NULL |
    | 2022-05-05 | 10003 | Test01   | Beijing     | macos   | NULL |
    | 2022-05-06 | 10003 | Test01   | Jiangsu     | macos   | NULL |
    +------------+-------+----------+----------+---------+------+
    8 rows in set (0.01 sec)

    mysql> SELECT HLL_UNION_AGG(pv) FROM routine_test19;
    +-------------------+
    | hll_union_agg(pv) |
    +-------------------+
    |                 4 |
    +-------------------+
    1 row in set (0.01 sec)
    ```

### Kafka のセキュリティ認証 {#kafka-security-authentication}

Doris は、次のセキュリティプロトコルを使った Kafka への接続をサポートしています。以下にデータロードの例とパラメーターの説明を示します。

#### SSL 認証を使った Kafka データのロード {#import-kafka-data-with-ssl-authentication}

データロードコマンドの例を示します。

```sql
CREATE ROUTINE LOAD demo.kafka_job20 ON routine_test20
        PROPERTIES
        (
            "format" = "json"
        )
        FROM KAFKA
        (
            "kafka_broker_list" = "192.168.100.129:9092",
            "kafka_topic" = "routineLoad21",
            "property.security.protocol" = "ssl",
            "property.ssl.ca.location" = "FILE:ca.pem",
            "property.ssl.certificate.location" = "FILE:client.pem",
            "property.ssl.key.location" = "FILE:client.key",
            "property.ssl.key.password" = "ssl_passwd"
        );
```

各パラメーターの意味は次のとおりです。

| パラメーター                      | 説明                                                         |
| --------------------------------- | ------------------------------------------------------------ |
| property.security.protocol        | 使用するセキュリティプロトコルです。上の例では SSL を使用しています。 |
| property.ssl.ca.location          | CA（認証局）証明書の場所です。 |
| property.ssl.certificate.location | クライアントの公開鍵の場所です。Kafka サーバーでクライアント認証が有効な場合にのみ必須です。 |
| property.ssl.key.location         | クライアントの秘密鍵の場所です。Kafka サーバーでクライアント認証が有効な場合にのみ必須です。 |
| property.ssl.key.password         | クライアントの秘密鍵のパスワードです。Kafka サーバーでクライアント認証が有効な場合にのみ必須です。 |

#### Kerberos 認証を使った Kafka データのロード {#import-kafka-data-with-kerberos-authentication}

データロードコマンドの例を示します。

```sql
CREATE ROUTINE LOAD demo.kafka_job21 ON routine_test21
        PROPERTIES
        (
            "format" = "json"
        )
        FROM KAFKA
        (
            "kafka_broker_list" = "192.168.100.129:9092",
            "kafka_topic" = "routineLoad21",
            "property.security.protocol" = "SASL_PLAINTEXT",
            "property.sasl.kerberos.service.name" = "kafka",
            "property.sasl.kerberos.keytab"="/opt/third/kafka/kerberos/kafka_client.keytab",
            "property.sasl.kerberos.principal" = "clients/stream.dt.local@EXAMPLE.COM"
        );
```

各パラメーターの意味は次のとおりです。

| パラメーター                         | 説明                                                |
| ----------------------------------- | --------------------------------------------------- |
| property.security.protocol          | 使用するセキュリティプロトコルです。上の例では SASL_PLAINTEXT を使用しています。 |
| property.sasl.kerberos.service.name | ブローカーのサービス名を指定します。デフォルトは Kafka です。 |
| property.sasl.kerberos.keytab       | keytab ファイルの場所です。 |
| property.sasl.kerberos.principal    | Kerberos プリンシパルを指定します。 |

:::tip ヒント
`rdnbs=true` を `krb5.conf` に設定することを推奨します。設定しない場合、`Server kafka/15.5.4.68@EXAMPLE.COM not found in Kerberos database` というエラーが発生することがあります。
:::

#### PLAIN 認証を使った Kafka クラスターからのデータロード {#import-a-kafka-cluster-with-plain-authentication}

データロードコマンドの例を示します。

```sql
CREATE ROUTINE LOAD demo.kafka_job22 ON routine_test22
        PROPERTIES
        (
            "format" = "json"
        )
        FROM KAFKA
        (
            "kafka_broker_list" = "192.168.100.129:9092",
            "kafka_topic" = "routineLoad22",
            "property.security.protocol"="SASL_PLAINTEXT",
            "property.sasl.mechanism"="PLAIN",
            "property.sasl.username"="admin",
            "property.sasl.password"="admin"
        );
```

各パラメーターの意味は次のとおりです。

| パラメーター               | 説明                                                |
| -------------------------- | --------------------------------------------------- |
| property.security.protocol | 使用するセキュリティプロトコルです。上の例では SASL_PLAINTEXT を使用しています。 |
| property.sasl.mechanism    | SASL 認証メカニズムとして PLAIN を指定します。 |
| property.sasl.username     | SASL ユーザー名です。 |
| property.sasl.password     | SASL パスワードです。 |

#### 暗号化された認証を使った Kafka サービスへの接続（StreamNative の例） {#connect-to-a-kafka-service-with-encrypted-authentication-streamnative-example}

以下は、StreamNative のメッセージングサービスに接続する例です。

```sql
CREATE ROUTINE LOAD example_db.test1 ON example_tbl
COLUMNS(user_id, name, age)
FROM KAFKA (
    "kafka_broker_list" = "pc-xxxx.aws-mec1-test-xwiqv.aws.snio.cloud:9093",
    "kafka_topic" = "my_topic",
    "property.security.protocol" = "SASL_SSL",
    "property.sasl.mechanism" = "PLAIN",
    "property.sasl.username" = "user",
    "property.sasl.password" = "token:eyJhbxxx",
    "property.group.id" = "my_group_id_1",
    "property.client.id" = "my_client_id_1",
    "property.enable.ssl.certificate.verification" = "false"
);
```

:::caution 注意
- BE 側で信頼済み CA 証明書のパスが設定されていない場合は、`"property.enable.ssl.certificate.verification" = "false"` を設定して、サーバー証明書の検証をスキップします。
- それ以外の場合は、信頼済み CA 証明書のパスを `"property.ssl.ca.location" = "/path/to/ca-cert.pem"` のように設定します。
:::

### 単一ストリームから複数テーブルへのデータロード {#single-stream-multi-table-import}

Kafka から複数のテーブルに動的にデータをロードする Routine Load タスク `test1` を `example_db` に作成します。`group.id` と `client.id` を指定します。デフォルトで全パーティションを自動的にコンシュームし、データが取得可能な位置（`OFFSET_BEGINNING`）からサブスクライブします。

Kafka から `tbl1` と `tbl2` にデータをロードするとします。これらのテーブルは `example_db` にあります。Routine Load タスク `test1` を作成すると、Kafka トピック `my_topic` のデータを `tbl1` と `tbl2` の両方にロードできます。

```sql
CREATE ROUTINE LOAD example_db.test1
FROM KAFKA
(
    "kafka_broker_list" = "broker1:9092,broker2:9092,broker3:9092",
    "kafka_topic" = "my_topic",
    "property.kafka_default_offsets" = "OFFSET_BEGINNING"
);
```

この場合、Kafka のデータにテーブル名を含める必要があります。現在は Kafka の Value からテーブル名を抽出する方式のみをサポートしており、データは所定の形式に従う必要があります。JSON の場合は `table_name|{"col1": "val1", "col2": "val2"}` です。ここで、`tbl_name` はテーブル名、`|` はテーブル名とテーブルデータの区切り文字です。CSV 形式のデータも同様で、たとえば `table_name|val1,val2,val3` となります。

:::caution 注意
ここでの `table_name` は Doris のテーブル名と完全に一致する必要があります。一致しない場合、データロードは失敗します。動的テーブルでは `column_mapping` をサポートしていません。
:::

### 厳格モードでのデータロード {#strict-mode-import}

厳格モードを有効にし、Kafka からデータをロードする Routine Load タスク `test1` を、`example_tbl` をロード先として `example_db` に作成します。

```sql
CREATE ROUTINE LOAD example_db.test1 ON example_tbl
COLUMNS(k1, k2, k3, v1, v2, v3 = k1 * 100),
PRECEDING FILTER k1 = 1,
WHERE k1 < 100 and k2 like "%doris%"
PROPERTIES
(
    "strict_mode" = "true"
)
FROM KAFKA
(
    "kafka_broker_list" = "broker1:9092,broker2:9092,broker3:9092",
    "kafka_topic" = "my_topic"
);
```

## よくある質問（FAQ） {#frequently-asked-questions-faq}

<!-- Knowledge type: FAQ / Troubleshooting -->
<!-- Applicable scenarios: Troubleshooting / Error diagnosis -->

### Routine Load のデータロードが止まったのはなぜですか？

この例のデータベース名とジョブ名は、実際の名前に置き換えてください。変更を加える前に、ジョブ ID、時刻、`State`、`ReasonOfStateChanged`、`OtherMsg` を記録してください。[`FirstErrorMsg`](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD.md#firsterrormsg-versus-othermsg) も確認してください。

```sql
SHOW ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

ジョブが表示されない場合は、`SHOW ALL ROUTINE LOAD FOR testdb.example_routine_load_csv;` を実行し、保持されている履歴も含めて確認してください。

| 状態 | 確認事項 |
| --- | --- |
| `NEED_SCHEDULE` | ジョブの作成直後や再開直後であれば正常です。この状態が続く場合は、Doris がサブスクライブ対象のパーティションを検出できるか確認し、FE のスケジューリングログで該当するジョブ ID の記録を調べてください。 |
| `PAUSED` | ジョブを再開する前に、一時停止の理由を確認し、`ErrorLogUrls` で拒否された行がないか調べてください。再開手順は [resume the job](#how-do-i-resume-a-paused-job) を参照してください。 |
| `RUNNING` | パーティションごとに `Progress` と `Lag` を複数のタスクサイクルにわたって比較してください。遅延が `-1` の場合は、Kafka の最新オフセットを取得できていない可能性があります。 |
| `STOPPED` | 停止済みのジョブは再開できません。`Progress` には、各パーティションで最後にコンシュームしたオフセットが表示されます。新しいジョブで処理を続けるには、`kafka_offsets` に各オフセットに 1 を加えた値を指定してください。 |
| `CANCELLED` | このジョブは再開できません。データベースまたは対象テーブルが削除されていないか確認してください。原因を解消してから新しいジョブを作成してください。 |

`RUNNING` 状態のジョブでは、個々のタスクを調べてください。

```sql
SHOW ROUTINE LOAD TASK FROM testdb WHERE JobName = 'example_routine_load_csv';
```

- **オフセットが進まない場合。** ジョブが最新のオフセットまで追いついている場合は、プロデューサーが想定どおりのトピックに書き込んでいるか確認してください。読み取り可能なメッセージが残っている場合は、タスクの開始時刻（`ExecuteStartTime`）と割り当て先の BE（`BeId`）を確認し、`Statistic.abortedTaskNum` が増え続けていないか調べてください。
- **オフセットは進むものの、`Statistic.loadedRows` が増えない場合。** `errorRows` と `unselectedRows` の値を `Statistic` で確認してください。列マッピングと `WHERE` フィルターも見直してください。
- **行がロードされても遅延が拡大する場合。** パーティションごとに入力レートとコンシュームレートを比較してから、[testing a throughput change](#how-do-i-test-a-throughput-change) の手順で設定変更の影響を検証してください。

### 一時停止したジョブを再開するにはどうすればよいですか？

一時的な障害であれば、スケジューラーが再試行できます。手動で一時停止した場合、エラーのしきい値を超えた場合、オフセットが範囲外にある場合や JSON パスが無効な場合などは、手動での対応が必要です。再試行の対象かどうかは、[Auto-Recovery Mechanism](#auto-recovery-mechanism) の説明に従ってエラーコードを確認してください。必要な権限については、[Resume an Import Job](#resume-an-import-job) を参照してください。

一時停止の原因を解消し、ジョブが引き続き `PAUSED` 状態にあることを確認してから、次のステートメントを実行してください。

```sql
RESUME ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

条件に合う新しい入力データを使い、`Progress` が進み、`Statistic.loadedRows` が増え、想定どおりのレコードがテーブルに追加されることを確認してください。ジョブを再開しても、コミット済みのバッチで拒否された行は再処理されません。ジョブが再び一時停止した場合は、今回と前回の停止理由を比較し、ペイロード、テーブルスキーマ、Kafka へのアクセスに変化がないか確認してください。

### 設定変更がスループットに与える影響をどう検証しますか？

ジョブが負荷の高い Kafka パーティションを四つコンシュームしており、FE の上限 `max_routine_load_task_concurrent_num` が四以上だとします。`desired_concurrent_number` を二から四に引き上げると、タスクが増えることがあります。四から八に引き上げても、タスクは増えません。

変更前の値を `JobProperties` で確認し、控えておいてください。短時間の一時停止を計画し、ステートメントを一つずつ実行してください。すでに一時停止中であれば `PAUSE` は省略します。`PAUSED` 状態であることを確認してから `ALTER` を実行し、変更が成功したらジョブを再開してください。

```sql
PAUSE ROUTINE LOAD FOR testdb.example_routine_load_csv;
ALTER ROUTINE LOAD FOR testdb.example_routine_load_csv
PROPERTIES ("desired_concurrent_number" = "4");
RESUME ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

設定は一つずつ変更してください。入力レート、メッセージサイズ、パーティション間のデータ分布、クラスターの規模は固定してください。変更前後で、`CurrentTaskNum`、タスクの開始時刻、パーティションごとの `Lag` を複数のバッチにわたって比較してください。

スループットは、`Statistic.loadedRows` の増加分を経過秒数で割って求めます。たとえば、18,000,000 行の増加に 1,800 秒かかった場合、スループットは 10,000 rows/s です。`loadedRows` が増えるのは、バッチがコミットされたときだけです。一つのバッチに 6 分かかることもある [adaptive batching](../load-best-practices/routine-load-best-practices.md#213-adaptive-batching) の適用時は、短時間の測定結果だけでは判断を誤るおそれがあります。この比較には `loadRowsRate` や `receivedBytesRate` を使わないでください。これらは、一時停止していた時間も含めたジョブ作成時からの平均値です。

タスクが増えてもスループットが変わらない場合は、特定のパーティションへの負荷集中、Kafka からの読み取りの遅延、ネットワークの制約、BE の書き込み負荷を確認してください。タスクを増やした結果、リソース使用量だけが増えた場合は、元の設定に戻してください。本番環境と同じ規模で結果を確認してください。バッチの上限と BE ログの例については、[Data Backlog](../load-best-practices/routine-load-best-practices.md#41-data-backlog) を参照してください。

### Routine Load ジョブが自動的に PAUSED 状態になった場合はどうすればよいですか？ {#what-should-i-do-if-a-routine-load-job-automatically-enters-the-paused-state}

主な原因は、データ品質の問題か Kafka 側の異常です。

1. `SHOW ROUTINE LOAD FOR <job_name>` を実行し、`ReasonOfStateChanged` と `ErrorLogUrls` を確認してください。
2. データ品質に問題がある場合は、入力データと列マッピングを確認してください。拒否される行があっても差し支えない場合に限り、`max_filter_ratio` と `max_error_number` を引き上げてください。
3. Kafka 側で例外が発生した場合は、ブローカーとトピックにアクセスできることを確認してから `RESUME ROUTINE LOAD` を実行し、ジョブを復旧してください。

ジョブを再開し、データロードが再開したことを確認するには、[How do I resume a paused job?](#how-do-i-resume-a-paused-job) を参照してください。

### `Offset out of range` または `out of range` エラーにはどう対処しますか？ {#how-to-handle-the-offset-out-of-range-or-out-of-range-error}

通常は、記録済みのオフセットが保持ポリシーによって Kafka からすでに削除されていることを示します。

1. ジョブが実行中の場合は、`PAUSE ROUTINE LOAD FOR <job_name>` で一時停止してください。
2. `ALTER ROUTINE LOAD` を使って、`kafka_offsets` を有効な位置（`OFFSET_BEGINNING` や具体的なオフセットなど）にリセットしてください。`kafka_partitions` の指定を `kafka_offsets` の指定に対応させてください。`OFFSET_BEGINNING` ではロード済みのレコードを再び読み込むことがあります。`OFFSET_END` では未処理のデータをスキップします。
3. `RESUME ROUTINE LOAD` を実行してジョブを復旧してください。

トピックを作り直した場合、記録されているオフセットが Kafka の最新オフセットを上回ることがあります。その場合、`ReasonOfStateChanged` に `offset set in job: ... is greater than kafka latest offset: ...` と表示されます。同じ手順でオフセットをリセットしてください。スケジューラーはこのエラーに対して自動的に再試行します。オフセットをリセットしない場合、新しいトピックの最新オフセットが記録されていたオフセットを超えた時点で、ジョブは以前のオフセットから処理を再開し、それより前のメッセージをすべてスキップします。

### `Server kafka/xxx@EXAMPLE.COM not found in Kerberos database` が表示された場合はどうすればよいですか？ {#server-kafkaxxxexamplecom-not-found-in-kerberos-database}

Kerberos 認証を使用する場合は、`rdnbs=true` を `krb5.conf` に設定します。

### `Server certificate verification failed` などの SSL エラーにはどう対処しますか？ {#server-certificate-verification-failed-or-other-ssl-errors}

BE 側で信頼済み CA 証明書が設定されていない場合は、`"property.enable.ssl.certificate.verification" = "false"` を設定するか、`"property.ssl.ca.location" = "/path/to/ca-cert.pem"` を明示的に指定します。

### 希望同時実行数（`desired_concurrent_number`）が反映されないのはなぜですか？ {#the-desired-concurrency-desired_concurrent_number-does-not-take-effect}

実際の同時実行数は、次の三つの値のうち最小の値になります。

```text
min(topic_partition_num, desired_concurrent_number, max_routine_load_task_concurrent_num)
```

ジョブがサブスクライブしている Kafka パーティションの数と、FE 設定の `max_routine_load_task_concurrent_num` を確認してください。

### 古い Kafka バージョン（< 0.10.0.0）を使用するにはどうすればよいですか？ {#how-to-use-an-older-kafka-version--01000}

BE 設定で `kafka_broker_version_fallback` を設定するか、ジョブの作成時に `property.broker.version.fallback` で互換性を確保したいバージョンを指定します。

### 単一ストリームから複数テーブルにデータをロードする場合、ロード先をどのように指定しますか？ {#how-to-specify-the-target-table-for-single-stream-multi-table-import}

Kafka メッセージの Value に `table_name|<data>` の形式でテーブル名を含める必要があります。テーブル名は Doris のテーブル名と完全に一致する必要があります。動的テーブルでは `column_mapping` をサポートしていません。

### ロードできなかった不正なデータを確認するにはどうすればよいですか？ {#how-to-view-the-dirty-data-that-failed-to-import}

`SHOW ROUTINE LOAD FOR <job_name>` を実行し、結果の `ErrorLogUrls` フィールドを確認します。ブラウザーや `wget` でその URL にアクセスすると、フィルタリングで除外されたエラーデータのサンプルとエラーの原因を確認できます。

### Routine Load ジョブを変更する前に一時停止する必要がありますか？ {#must-i-pause-a-routine-load-job-before-modifying-it}

はい。`ALTER ROUTINE LOAD` コマンドを実行するには、ジョブが `PAUSED` 状態である必要があります。変更時のコマンドの実行順は `PAUSE ROUTINE LOAD` -> `ALTER ROUTINE LOAD` -> `RESUME ROUTINE LOAD` です。

## 関連情報 {#more-help}

- SQL マニュアルの [CREATE ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/CREATE-ROUTINE-LOAD) を参照してください。
- 詳細なヘルプを表示するには、クライアントのコマンドラインで `HELP ROUTINE LOAD` を実行してください。
