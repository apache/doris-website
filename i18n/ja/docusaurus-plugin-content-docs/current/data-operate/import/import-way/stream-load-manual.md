---
{
    "title": "Stream Load",
    "language": "ja",
    "description": "Stream Load は、HTTP 経由でローカルファイルやデータストリームを Doris に同期的にインポートします。CSV/JSON/Parquet/ORC 形式をサポートし、データロードの原子性を保証します。",
    "keywords": [
        "Stream Load",
        "Doris データインポート",
        "HTTP インポート",
        "CSV インポート",
        "JSON インポート",
        "同期インポート",
        "Doris Streamloader",
        "curl インポート",
        "原子性を保証するインポート"
    ]
}
---

<!-- Knowledge type: Operation guide + Configuration parameter reference -->
<!-- Applicable scenario: Data import / Local file import / Streaming data write -->

Stream Load を使用すると、HTTP 経由でローカルファイルやデータストリームを Doris にインポートできます。Stream Load は同期インポート方式で、実行後にインポート結果を返すため、レスポンスからインポートの成否を判断できます。通常、Stream Load では 10 GB 未満のファイルをインポートできます。それより大きなファイルは、まず分割してから、各部分を Stream Load でインポートしてください。Stream Load は、バッチ単位でインポートタスクの原子性を保証します。すべての行が正常にインポートされるか、どの行もインポートされないかのいずれかです。

:::tip

`curl` を直接使用して単一の接続でインポートするよりも、専用のインポートツール Doris Streamloader の使用をお勧めします。Doris Streamloader は、Doris にデータをインポートするための専用クライアントツールです。**複数の接続による並行インポート**をサポートし、大量のデータのインポートにかかる時間を短縮できます。使用方法や実践的な情報については、[Doris Streamloader のドキュメント](../../../connection-integration/data-integration/doris-streamloader)を参照してください。

:::

## ユースケース {#use-cases}

Stream Load は、次のような典型的なシナリオに適しています。

- ローカルまたはリモートの CSV、JSON、Parquet、ORC ファイルを Doris にインポートする場合。
- プログラム（Java、Go、Python など）から HTTP ストリーム経由で継続的にデータを書き込む場合。
- 単一のインポートジョブの原子性（すべての行が成功するか、すべての行が失敗するか）を保証する必要がある場合。
- 通常、個々のファイルのサイズが 10 GB 未満の場合。それより大きなファイルは、分割してからインポートするか、Doris Streamloader を使用してください。

CSV ファイルをインポートする際は、NULL 値と空文字列を明確に区別してください。

- NULL 値（null）は `\N` で表します。たとえば、`a,\N,b` は中央の列の値が null であることを示します。
- 空文字列は、二つの区切り文字の間に文字がない場合の値です。たとえば、`a,,b` では二つのカンマの間に文字がないため、中央の列の値は空文字列になります。

## 基本原理 {#basic-principles}

<!-- Knowledge type: Architecture principles -->

Stream Load を使用する場合は、HTTP 経由で FE ノードにインポートジョブの開始を要求します。FE は負荷を分散するため、ラウンドロビン方式で BE ノードを選択し、リクエストをリダイレクトします。特定の BE ノードに HTTP リクエストを直接送信することもできます。Stream Load では、Doris が一つのノードを Coordinator に指定します。Coordinator ノードは、データを受信して他のノードに分配します。

次の図は、Stream Load の主な処理の流れを示しています。

![Stream Load の基本原理](/images/stream-load.png)

実行の流れは次のとおりです。

1. クライアントが FE に Stream Load のインポートジョブのリクエストを送信します。
2. FE はラウンドロビン方式で BE を選択し、インポートジョブのスケジューリングを担当する Coordinator ノードに指定して、クライアントに HTTP リダイレクトを返します。
3. クライアントは Coordinator を務める BE ノードに接続し、インポートリクエストを送信します。
4. Coordinator を務める BE が、対応する BE ノードにデータを分配します。インポートが完了すると、クライアントにインポート結果を返します。
5. クライアントが BE ノードを直接 Coordinator に指定し、そのノードにインポートジョブを分配させることもできます。

## クイックスタート {#quick-start}

<!-- Knowledge type: Operational steps -->

Stream Load では、ジョブの送信とデータの転送に HTTP を使用します。以下の例では、curl ツールを使用して Stream Load でインポートジョブを送信する方法を説明します。

### 前提条件 {#prerequisites}

Stream Load には、対象テーブルに対する INSERT 権限が必要です。ユーザーに INSERT 権限がない場合は、[GRANT](../../../sql-manual/sql-statements/account-management/GRANT-TO) コマンドで権限を付与してください。

### インポートジョブの作成 {#create-an-import-job}

#### CSV データのインポート {#import-csv-data}

1. インポートするデータの作成

    次の内容で CSV ファイル `streamload_example.csv` を作成します。

    ```sql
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

2. Doris にインポート先のテーブルを作成

    次のステートメントを使用して、Doris にインポート先のテーブルを作成します。

    ```sql
    CREATE TABLE testdb.test_streamload(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. インポートジョブの開始

    `curl` コマンドで Stream Load のインポートジョブを送信できます。

    ```shell
    curl --location-trusted -u <doris_user>:<doris_password> \
        -H "Expect:100-continue" \
        -H "column_separator:," \
        -H "columns:user_id,name,age" \
        -T streamload_example.csv \
        -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
    ```

    Stream Load は同期インポート方式のため、インポート結果がユーザーに直接返されます。

    ```sql
    {
        "TxnId": 3,
        "Label": "123",
        "Comment": "",
        "TwoPhaseCommit": "false",
        "Status": "Success",
        "Message": "OK",
        "NumberTotalRows": 10,
        "NumberLoadedRows": 10,
        "NumberFilteredRows": 0,
        "NumberUnselectedRows": 0,
        "LoadBytes": 118,
        "LoadTimeMs": 173,
        "BeginTxnTimeMs": 1,
        "StreamLoadPutTimeMs": 70,
        "ReadDataTimeMs": 2,
        "WriteDataTimeMs": 48,
        "CommitAndPublishTimeMs": 52
    }
    ```

4. インポートしたデータの確認

    ```sql
    mysql> select count(*) from testdb.test_streamload;
    +----------+
    | count(*) |
    +----------+
    |       10 |
    +----------+
    ```

#### JSON データのインポート {#import-json-data}

1. インポートするデータの作成

    次の内容で JSON ファイル `streamload_example.json` を作成します。

    ```sql
    [
    {"userid":1,"username":"Emily","userage":25},
    {"userid":2,"username":"Benjamin","userage":35},
    {"userid":3,"username":"Olivia","userage":28},
    {"userid":4,"username":"Alexander","userage":60},
    {"userid":5,"username":"Ava","userage":17},
    {"userid":6,"username":"William","userage":69},
    {"userid":7,"username":"Sophia","userage":32},
    {"userid":8,"username":"James","userage":64},
    {"userid":9,"username":"Emma","userage":37},
    {"userid":10,"username":"Liam","userage":64}
    ]
    ```

2. Doris にインポート先のテーブルを作成

    次のステートメントを使用して、Doris にインポート先のテーブルを作成します。

    ```sql
    CREATE TABLE testdb.test_streamload(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. インポートジョブの開始

    `curl` コマンドで Stream Load のインポートジョブを送信できます。

    ```shell
    curl --location-trusted -u <doris_user>:<doris_password> \
        -H "label:124" \
        -H "Expect:100-continue" \
        -H "format:json" -H "strip_outer_array:true" \
        -H "jsonpaths:[\"$.userid\", \"$.username\", \"$.userage\"]" \
        -H "columns:user_id,name,age" \
        -T streamload_example.json \
        -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
    ```

    :::info 注記

    JSON ファイルの内容が JSON 配列ではなく、各行に一つの JSON オブジェクトがある形式の場合は、ヘッダー `-H "strip_outer_array:false"` と `-H "read_json_by_line:true"` を追加してください。
    JSON ファイルのルートノードにある JSON オブジェクトをインポートするには、`jsonpaths` を `$.` に設定します。たとえば、`-H "jsonpaths:[\"$.\"]"` と指定します。

    :::

    Stream Load は同期インポート方式のため、インポート結果がユーザーに直接返されます。

    ```sql
    {
        "TxnId": 7,
        "Label": "125",
        "Comment": "",
        "TwoPhaseCommit": "false",
        "Status": "Success",
        "Message": "OK",
        "NumberTotalRows": 10,
        "NumberLoadedRows": 10,
        "NumberFilteredRows": 0,
        "NumberUnselectedRows": 0,
        "LoadBytes": 471,
        "LoadTimeMs": 52,
        "BeginTxnTimeMs": 0,
        "StreamLoadPutTimeMs": 11,
        "ReadDataTimeMs": 0,
        "WriteDataTimeMs": 23,
        "CommitAndPublishTimeMs": 16
    }
    ```

### インポートジョブの確認 {#view-import-jobs}

デフォルトでは、Stream Load はクライアントに同期的に結果を返すため、システムは Stream Load のジョブ履歴を記録しません。履歴の記録を有効にするには、設定 `enable_stream_load_record=true` を `be.conf` に追加します。詳細は、[BE の設定](../../../admin-manual/config/be-config)を参照してください。

設定後、`show stream load` コマンドで完了した Stream Load タスクを確認できます。

```sql
mysql> show stream load from testdb;
+-------+--------+-----------------+---------------+---------+---------+------+-----------+------------+--------------+----------------+-----------+-------------------------+-------------------------+------+---------+
| Label | Db     | Table           | ClientIp      | Status  | Message | Url  | TotalRows | LoadedRows | FilteredRows | UnselectedRows | LoadBytes | StartTime               | FinishTime              | User | Comment |
+-------+--------+-----------------+---------------+---------+---------+------+-----------+------------+--------------+----------------+-----------+-------------------------+-------------------------+------+---------+
| 12356 | testdb | test_streamload | 192.168.88.31 | Success | OK      | N/A  | 10        | 10         | 0            | 0              | 118       | 2023-11-29 08:53:00.594 | 2023-11-29 08:53:00.650 | root |         |
+-------+--------+-----------------+---------------+---------+---------+------+-----------+------------+--------------+----------------+-----------+-------------------------+-------------------------+------+---------+
1 row in set (0.00 sec)
```

### インポートジョブのキャンセル {#cancel-an-import-job}

ユーザーが Stream Load を手動でキャンセルすることはできません。タイムアウトまたはインポートエラーが発生すると、システムが Stream Load を自動的にキャンセルします。

### Compute Group の関連付け {#bind-a-compute-group}

Stream Load を実行する Compute Group を指定できます。

**ストレージとコンピューティングの分離モード**

ストレージとコンピューティングの分離モードでは、次の方法で Compute Group を指定できます。

1. HTTP ヘッダーパラメーターで指定します。

    ```text
    -H "cloud_cluster:cluster1"
    ```

    Doris 4.0.0 以降では、`compute_group` パラメーターも使用できます。

    ```text
    -H "compute_group:cluster1"
    ```

    `compute_group` と `cloud_cluster` の両方を設定した場合は、`compute_group` が優先されます。

2. Stream Load に関連付けられたユーザーのプロパティで Compute Group を指定します。ユーザープロパティと HTTP ヘッダーの両方で Compute Group を指定した場合は、ヘッダーでの指定が優先されます。

    ```text
    set property for user1 'default_compute_group'='cluster1';
    ```

3. ユーザープロパティと HTTP ヘッダーのどちらにも Compute Group が指定されていない場合は、Stream Load に関連付けられたユーザーがアクセスできる Compute Group の中から一つが選択されます。ユーザーがアクセスできる Compute Group がない場合、インポートは失敗します。

:::info バージョンに関する注記（4.0.8 / 4.1.4）

Doris 4.0 系列の 4.0.8 以降および Doris 4.1 系列の 4.1.4 以降では、ストレージとコンピューティングの分離モードで Stream Load の Compute Group へのルーティングと実行計画が一致しない問題が修正されています。

- `compute_group` ヘッダーが `cloud_cluster` よりも優先されます。以前の FE は `cloud_cluster` のみを認識していました。
- 実行計画の作成時に、**実際にリクエストを受信した BE** が属する Compute Group を使用します。これにより、実行先と異なる Compute Group に計画が割り当てられることがなくなります。
- この処理では、データロード用アカウントが対象の Compute Group へのアクセス権を持っているかどうか、Compute Group が存在するかどうか、およびそのステータスも確認します。そのため、実際にリクエストを処理する Compute Group へのアクセス権がデータロード用アカウントにない場合、アップグレード後は権限エラーでデータロードが失敗します。この場合、アカウントに該当する権限を付与する必要があります。

:::

:::info バージョンに関する注記（4.1.4）

バージョン 4.1.4 以降では、BE 上の Stream Load エンドポイント（`PUT /api/{db}/{table}/_stream_load`、`PUT /api/_http_stream`、`PUT /api/{db}/_stream_load_2pc`）でグローバルな `LOAD` 権限の事前チェックを行わなくなりました。実際に書き込むデータベースとテーブルに対する権限の確認は、FE で一元的に行います。

これにより、データベースレベルまたはテーブルレベルの `LOAD_PRIV` のみを持つアカウント（グローバルな `LOAD` 権限を持たないアカウント）でも、Stream Load と 2PC のコミット / 中止を実行できるようになりました。

:::

**ストレージとコンピューティングの統合モード**

ストレージとコンピューティングの統合モードでは、Stream Load に関連付けられたユーザーのプロパティでのみ Compute Group を指定できます。ユーザープロパティに Compute Group が指定されていない場合は、`default` という名前の Compute Group が選択されます。

```text
set property for user1 'resource_tags.location'='group_1';
```

### Group Commit の権限チェック {#group-commit-privilege-checks}

4.1.6 / 4.2.0 以降では、標準の Stream Load リクエストで Group Commit を明示的に有効にすると、FE がデータロードの実行計画を作成する前にリクエストを検証します。Group Commit でも認証は必要です。ユーザー名とパスワードを使用する場合は、対象テーブルに対する `LOAD` 権限が必要です。

## リファレンス {#reference}

<!-- Knowledge type: Configuration parameter reference -->

### インポートコマンド {#import-command}

Stream Load のインポート構文は次のとおりです。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
  -H "Expect:100-continue" [-H ""...] \
  -T <file_path> \
  -XPUT http://fe_host:http_port/api/{db}/{table}/_stream_load
```

Stream Load は、HTTP のチャンク転送を使用するインポートと使用しないインポートの両方をサポートします。チャンク転送を使用しない場合は、データの完全性を保証するために、`Content-Length` でアップロードするコンテンツの長さを指定する必要があります。

### インポート設定パラメーター {#import-configuration-parameters}

#### FE の設定 {#fe-configuration}

**1. stream_load_default_timeout_second**

| 項目                       | 説明                         |
| -------------------------- | ----------------------------------- |
| デフォルト値              | 259200 (s)                          |
| 動的設定      | 可                                 |
| FE Master 専用の設定 | はい                               |

説明：Stream Load のデフォルトのタイムアウト時間です。インポートタスクのタイムアウト時間を秒単位で指定します。設定した `timeout` の時間内にインポートタスクが完了しない場合、システムがタスクをキャンセルし、ステータスが CANCELLED になります。指定した時間内にソースファイルをインポートできない場合は、Stream Load リクエストで個別にタイムアウト時間を設定するか、FE パラメーター `stream_load_default_timeout_second` を調整してグローバルなデフォルトのタイムアウト時間を設定できます。

#### BE の設定 {#be-configuration}

**1. streaming_load_max_mb**

| 項目                  | 説明    |
| --------------------- | -------------- |
| デフォルト値         | 102400 (MB)    |
| 動的設定 | 可            |

説明：Stream Load のリクエストボディの最大サイズです。ソースコード上のデフォルト値は 102400 MB（100 GB）です。実際の上限は、デプロイ環境の BE 設定によって決まります。`read_json_by_line=true` を使用しない JSON データロードには、`streaming_load_json_max_mb` の制限も適用されます。

リクエストが実際の上限を超える場合は、データを小さなバッチに分割するか、管理者に設定の調整を依頼してください。

マネージドクラウドサービスの場合は、サービスが提供する設定機能を使用するか、サービスの管理者に問い合わせてください。BE ホストに直接アクセスする必要はありません。

**バージョン履歴**

- 3.x 系列では、`streaming_load_max_mb` のデフォルト値が Doris 3.0.2 で 10240 MB（10 GB）から 102400 MB（100 GB）に引き上げられました。Doris 3.0.0 と 3.0.1 のデフォルト値は 10 GB です。
- 2.1 系列では、2.1.7 から同じ変更が適用されました。
- Doris 4.x と dev では、デフォルト値が 100 GB のまま維持されています。実際に適用される値はデプロイ環境の設定によって決まります。

#### ヘッダーパラメーター {#header-parameters}

インポートパラメーターは HTTP ヘッダーで渡すことができます。各パラメーターの説明は次のとおりです。

| タグ                             | パラメーターの説明                                        |
| ------------------------------- | ------------------------------------------------------------ |
| label                           | 今回のインポートのラベルを指定します。同じラベルのデータは複数回インポートできません。ラベルを指定しない場合、Doris が自動的に生成します。ラベルを指定することで、同じデータの重複インポートを防止できます。デフォルトでは、Doris はインポートジョブのラベルを三日間保持します。保持期間は `label_keep_max_second` で調整できます。たとえば、今回のインポートにラベル `123` を指定するには、コマンド `-H "label:123"` を使用します。ラベルを使用すると、同じデータの重複インポートを防止できます。同じバッチのデータには同じラベルを使用することを強くお勧めします。これにより、同じバッチに対する重複リクエストは一度だけ受け付けられ、At-Most-Once セマンティクスが保証されます。ラベルに対応するインポートジョブのステータスが CANCELLED の場合、そのラベルを再利用できます。 |
| column_separator                | インポートファイルの列区切り文字を指定します。デフォルトは `\t` です。不可視文字の場合は、`\x` を接頭辞として付け、区切り文字を十六進数で表します。複数の文字を組み合わせて列区切り文字として使用することもできます。たとえば、Hive ファイルの区切り文字 `\x01` は、コマンド `-H "column_separator:\x01"` で指定します。 |
| line_delimiter                  | インポートファイルの行区切り文字を指定します。デフォルトは `\n` です。複数の文字を組み合わせて行区切り文字として使用することもできます。たとえば、行区切り文字に `\n` を指定するには、コマンド `-H "line_delimiter:\n"` を使用します。 |
| columns                         | インポートファイルの列とテーブルの列のマッピングを指定します。ソースファイルの列がテーブルの列と完全に対応している場合は、このフィールドを指定する必要はありません。ソースファイルがテーブルのスキーマと一致しない場合は、データ変換のためにこのフィールドが必要です。列の指定方法は二つあります。インポートファイルのフィールドに直接対応する列にはフィールド名をそのまま使用し、派生列には `column_name = expression` という構文を使用します。詳しい例は、[インポート時のデータ変換](../../../data-operate/import/load-data-convert)を参照してください。 |
| where                           | データの一部を抽出するために使用します。不要なデータを除外する場合は、このオプションを使用します。たとえば、k1 列の値が 20180601 のデータのみをインポートするには、インポート時に `-H "where: k1 = 20180601"` を指定します。 |
| max_filter_ratio                | 形式の不備などにより除外されるデータの割合について、許容する上限を指定します。デフォルトでは一切許容しません。値の範囲は 0 から 1 です。インポート時のエラー率がこの値を超えると、インポートは失敗します。`where` 条件で除外された行は、不正な形式のデータとしてカウントされません。たとえば、正しいデータを可能な限りすべてインポートするには（許容率 100%）、コマンド `-H "max_filter_ratio:1"` を指定します。 |
| partitions                      | 今回のインポートの対象となるパーティションを指定します。データに対応するパーティションがわかっている場合は、このオプションを指定することをお勧めします。指定したパーティションに該当しないデータは除外されます。たとえば、パーティション p1 と p2 にインポートするには、コマンド `-H "partitions: p1, p2"` を指定します。 |
| timeout                         | インポートのタイムアウト時間を秒単位で指定します。デフォルトは 600 秒です。有効範囲は 1 秒から 259200 秒です。たとえば、インポートのタイムアウト時間を 1200 s に設定するには、コマンド `-H "timeout:1200"` を指定します。 |
| strict_mode                     | 今回のインポートで厳密モードを有効にするかどうかを指定します。デフォルトでは無効です。たとえば、厳密モードを有効にするには、コマンド `-H "strict_mode:true"` を指定します。 |
| timezone                        | 今回のインポートで使用するタイムゾーンを指定します。デフォルトはクラスターの現在のタイムゾーンです。このパラメーターは、インポートで使用するタイムゾーン関連のすべての関数の結果に影響します。たとえば、インポートのタイムゾーンを Africa/Abidjan に設定するには、コマンド `-H "timezone:Africa/Abidjan"` を指定します。 |
| exec_mem_limit                  | インポート時のメモリ使用量の上限です。デフォルトは 2 GB です。単位はバイトです。 |
| format                          | 今回のインポートのデータ形式を指定します。デフォルトは CSV です。現在サポートされている形式は、CSV、JSON、arrow、csv_with_names（CSV ファイルの先頭行を除外可能）、csv_with_names_and_types（CSV ファイルの先頭二行を除外可能）、Parquet、ORC です。たとえば、インポートするデータの形式に JSON を指定するには、コマンド `-H "format:json"` を使用します。 |
| jsonpaths                       | JSON データのインポートには二つの方式があります。シンプルモードは `jsonpaths` を指定しない場合に使用され、JSON データはオブジェクト型である必要があります。マッチングモードは、JSON データが比較的複雑で、`jsonpaths` パラメーターを使用して対応する値を照合する必要がある場合に使用します。シンプルモードでは、JSON のキーとテーブルの列名が一対一で対応している必要があります。たとえば、JSON データ `{"k1":1, "k2":2, "k3":"hello"}` では、k1、k2、k3 がそれぞれテーブルの列に対応している必要があります。 |
| strip_outer_array               | `strip_outer_array` を true に設定すると、JSON データの先頭にある配列オブジェクトがフラット化されます。デフォルトは false です。JSON データの最外層が `[]` で表される配列の場合は、`strip_outer_array` を true に設定してください。たとえば、データ `[{"k1" : 1, "v1" : 2},{"k1" : 3, "v1" : 4}]` に対して `strip_outer_array` を true に設定すると、Doris へのインポート時に二行のデータが生成されます。 |
| json_root                       | `json_root` は、JSON ドキュメントのルートノードを指定する有効な `jsonpath` 文字列です。デフォルト値は "" です。 |
| merge_type                      | データのマージタイプを指定します。次の三種類をサポートします。<br/>- APPEND（デフォルト）：このバッチのすべてのデータを既存のデータに追加します。<br/>- DELETE：このバッチのデータとキーが一致するすべての行を削除します。<br/>- MERGE：`delete` 条件と組み合わせて使用する必要があります。`delete` 条件に一致するデータは DELETE セマンティクスで処理し、残りのデータは APPEND セマンティクスで処理します。<br/>たとえば、MERGE モードを指定するには、`-H "merge_type: MERGE" -H "delete: flag=1"` を使用します。 |
| delete                          | MERGE の場合にのみ有効で、データの削除条件を指定します。 |
| function_column.sequence_col    | UNIQUE KEYS モデルにのみ適用されます。キー列の値が同じ行について、`source_sequence` 列の順序に従って値列が REPLACE されることを保証します。`source_sequence` には、データソースの列またはテーブルスキーマの列を指定できます。 |
| fuzzy_parse                     | ブール型です。true に設定すると、先頭行をスキーマとして JSON を解析します。このオプションを有効にすると JSON のインポート効率が向上する可能性がありますが、すべての JSON オブジェクトのキーの順序が先頭行と同じである必要があります。デフォルトは false です。JSON 形式でのみ使用します。 |
| num_as_string                   | ブール型です。true に設定すると、JSON データの解析時に数値型を文字列に変換し、精度を損なわずにインポートできるようにします。 |
| read_json_by_line               | ブール型です。true に設定すると、行ごとに一つの JSON オブジェクトを読み取ることができます。デフォルト値は false です。 |
| send_batch_parallelism          | 整数型です。バッチデータを送信する際の並列度を設定します。並列度が BE の設定 `max_send_batch_parallelism_per_job` を超える場合、Coordinator を務める BE は `max_send_batch_parallelism_per_job` の値を使用します。 |
| hidden_columns                  | インポートデータに含まれる隠し列を指定します。ヘッダーに `Columns` が含まれていない場合に有効です。複数の隠し列はカンマで区切ります。システムはユーザーが指定したデータを使用してインポートを実行します。次の例では、インポートデータの最後の列は `__DORIS_SEQUENCE_COL__` です。`hidden_columns: __DORIS_DELETE_SIGN__,__DORIS_SEQUENCE_COL__` |
| load_to_single_tablet           | ブール型です。true に設定すると、単一のタスクのデータを、対応するパーティション内の一つのタブレットにのみロードできます。デフォルト値は false です。このパラメーターは、ランダムバケット分割を使用する OLAP テーブルにデータをロードする場合にのみ設定できます。 |
| compress_type                   | 入力ファイルの圧縮形式を指定します。CSV は gz、lzo、bz2、lz4、lzop、deflate などの形式をサポートします。4.1.3 以降では、ZSTD で圧縮された CSV と改行区切りの JSON に `compress_type: zstd` を使用できます。 |
| trim_double_quotes              | ブール型です。デフォルト値は false です。true に設定すると、CSV ファイルの各フィールドを囲む最も外側の二重引用符を取り除きます。 |
| skip_lines                      | 整数型です。デフォルト値は 0 です。CSV ファイルの先頭から指定した行数をスキップします。`format` が `csv_with_names` または `csv_with_names_and_types` に設定されている場合、このパラメーターは無効です。 |
| comment                         | 文字列型です。デフォルト値は空です。タスクに補足情報を追加します。 |
| enclose                         | 囲み文字を指定します。CSV データのフィールドに行区切り文字や列区切り文字が含まれている場合は、シングルバイト文字を囲み文字に指定することで、意図しない切り捨てを防止できます。たとえば、列区切り文字が `,`、囲み文字が `'` で、データが `"a,'b,c'"` の場合、`b,c` は一つのフィールドとして解析されます。なお、`enclose` を `"` に設定する場合は、`trim_double_quotes` を必ず true に設定してください。 |
| escape                          | エスケープ文字を指定します。フィールド内に囲み文字と同じ文字が含まれる場合に、その文字をエスケープするために使用します。たとえば、データが `"a,'b,'c'"`、囲み文字が `'` の場合、`b,'c` を一つのフィールドとして解析するには、`\\` などのシングルバイトのエスケープ文字を指定し、データを `"a,'b,\\'c'"` に変更します。 |
| memtable_on_sink_node           | データのインポート時に MemTable の前段処理を有効にするかどうかを指定します。デフォルトは false です。 |
| unique_key_update_mode          | Unique テーブルの更新モードです。現在は Merge-On-Write の Unique テーブルでのみ有効です。`UPSERT`、`UPDATE_FIXED_COLUMNS`、`UPDATE_FLEXIBLE_COLUMNS` の三種類をサポートします。`UPSERT` では、upsert セマンティクスでデータをインポートします。`UPDATE_FIXED_COLUMNS` では、[部分列更新](../../../data-operate/update/partial-column-update.md#column-update-on-the-unique-key-model)を使用してデータをインポートします。`UPDATE_FLEXIBLE_COLUMNS` では、[柔軟な部分列更新](../../../data-operate/update/partial-column-update.md#flexible-column-update)を使用してデータをインポートします。 |
| partial_update_new_key_behavior | Unique テーブルで部分列更新または柔軟な列更新を実行する際に、新たに挿入される行をどのように処理するかを指定します。`APPEND` と `ERROR` の二種類があります。<br/>- `APPEND`：新しい行の挿入を許可します。<br/>- `ERROR`：新しい行を挿入しようとすると、インポートが失敗し、エラーが報告されます。 |

### インポートの戻り値 {#import-return-value}

Stream Load は同期インポート方式です。次のように、インポートリクエストへのレスポンスを通じて、インポート結果がユーザーに返されます。

```sql
{
    "TxnId": 1003,
    "Label": "b6f3bc78-0d2c-45d9-9e4c-faa0a0149bee",
    "Status": "Success",
    "ExistingJobStatus": "FINISHED", // optional
    "Message": "OK",
    "NumberTotalRows": 1000000,
    "NumberLoadedRows": 1000000,
    "NumberFilteredRows": 1,
    "NumberUnselectedRows": 0,
    "LoadBytes": 40888898,
    "LoadTimeMs": 2144,
    "BeginTxnTimeMs": 1,
    "StreamLoadPutTimeMs": 2,
    "ReadDataTimeMs": 325,
    "WriteDataTimeMs": 1933,
    "CommitAndPublishTimeMs": 106,
    "ErrorURL": "http://192.168.1.1:8042/api/_load_error_log?file=__shard_0/error_log_insert_stmt_db18266d4d9b4ee5-abb00ddd64bdf005_db18266d4d9b4ee5_abb00ddd64bdf005"
}
```

戻り値の各パラメーターについて、次の表で説明します。

| パラメーター名         | 説明                                                  |
| ---------------------- | ------------------------------------------------------------ |
| TxnId                  | インポートトランザクションの ID です。 |
| Label                  | インポートジョブのラベルです。`-H "label:<label_id>"` で指定します。 |
| Status                 | インポートの最終ステータスです。<br/>- Success：インポートが成功しました。<br/>- Publish Timeout：インポートは完了しましたが、データが参照可能になるまでに時間がかかる場合があります。再試行は不要です。<br/>- Label Already Exists：ラベルが重複しています。新しいラベルが必要です。<br/>- Fail：インポートが失敗しました。 |
| ExistingJobStatus      | ラベルに対応する既存のインポートジョブのステータスです。このフィールドは `Status` が `Label Already Exists` の場合にのみ表示されます。この値から、既存のラベルに対応するインポートジョブのステータスを確認できます。`RUNNING` はジョブがまだ実行中であることを示し、`FINISHED` はジョブが成功したことを示します。 |
| Message                | インポートのエラーメッセージです。 |
| NumberTotalRows        | インポートで処理した行の総数です。 |
| NumberLoadedRows       | 正常にインポートされた行数です。 |
| NumberFilteredRows     | データ品質チェックに合格しなかった行数です。 |
| NumberUnselectedRows   | `where` 条件で除外された行数です。 |
| LoadBytes              | インポートされたデータのバイト数です。 |
| LoadTimeMs             | インポートの完了にかかった時間（ミリ秒）です。 |
| BeginTxnTimeMs         | FE にトランザクションの開始を要求するのにかかった時間（ミリ秒）です。 |
| StreamLoadPutTimeMs    | FE にインポートデータの実行計画の取得を要求するのにかかった時間（ミリ秒）です。 |
| ReadDataTimeMs         | データの読み取りにかかった時間（ミリ秒）です。 |
| WriteDataTimeMs        | データの書き込みにかかった時間（ミリ秒）です。 |
| CommitAndPublishTimeMs | FE にトランザクションのコミットと公開を要求するのにかかった時間（ミリ秒）です。 |
| ErrorURL               | データ品質に問題がある場合、この URL にアクセスすると、エラーが発生した行を確認できます。 |

`ErrorURL` を使用すると、データ品質の問題でインポートに失敗したデータを確認できます。コマンド `curl "<ErrorURL>"` を使用すると、エラーデータの情報を直接確認できます。

### ZSTD 圧縮ファイルのデータロード {#load-zstd-compressed-files}

4.1.3 以降では、ZSTD で圧縮されたデータを直接送信できます。クイックスタートの説明に従って、テーブルとデータロード用アカウントを用意してください。この例では、`events.csv.zst` を展開すると、対象テーブルと同じ列順のカンマ区切りデータが得られるものとします。以下で使用する環境変数に、FE ホスト、HTTP ポート、認証情報、データベース、テーブルを設定してください。

```bash
curl --location-trusted -u "$DORIS_USER:$DORIS_PASSWORD" \
  -H "Expect: 100-continue" -H "format: csv" -H "column_separator: ," \
  -H "compress_type: zstd" -T events.csv.zst \
  "http://$FE_HOST:$FE_HTTP_PORT/api/$DB/$TABLE/_stream_load"
```

データロードが成功すると、`Success` が `Status` フィールドに返されます。`NumberLoadedRows` とファイルの行数を比較してください。入力が各行に一つの JSON オブジェクトを含む形式の場合は、CSV 形式と区切り文字を指定するヘッダーを `format: json` と `read_json_by_line: true` に置き換えます。圧縮設定のヘッダーはそのまま残してください。

### 列マッピングでの暗号化キーの参照 {#reference-an-encryption-key-in-a-column-mapping}

4.1.3 以降では、Stream Load と Routine Load の両方で、`KEY db_name.key_name` を `AES_ENCRYPT` 内に指定して既存の ENCRYPTKEY を参照できます。ソースのフィールドが ID、名前、暗号化するデータの順に並んでいるとします。対象列 `encrypted_data` が文字列型で、アカウントが `demo.load_key` を使用できる場合は、次の Stream Load ヘッダーを使用します。

```text
columns: id, name, tmp_data, encrypted_data=TO_BASE64(AES_ENCRYPT(tmp_data, KEY demo.load_key))
```

一時列 `tmp_data` にソースフィールドの値が格納されます。対象列には、暗号文が Base64 テキストとして保存されます。

## インポートの例 {#import-examples}

<!-- Knowledge type: Operation examples -->
<!-- Applicable scenario: Multi-scenario import practices -->

### インポートのタイムアウト時間と最大サイズの設定 {#set-the-import-timeout-and-maximum-import-size}

インポートタスクのタイムアウト時間は秒単位で指定します。設定した `timeout` の時間内にインポートタスクが完了しない場合、システムがタスクをキャンセルし、ステータスが CANCELLED になります。Stream Load のインポートのタイムアウト時間は、`timeout` パラメーターを指定するか、パラメーター `stream_load_default_timeout_second` を `fe.conf` に追加することで調整できます。

インポート前に、ファイルサイズに基づいてインポートのタイムアウト時間を計算してください。たとえば、ファイルサイズが 100 GB、推定インポート速度が 50 MB/s の場合は、次のように計算します。

```sql
Import time ~= 100GB / 50MB/s ~= 2048s
```

次のコマンドは、`timeout` を 3000 s に設定した Stream Load のインポートタスクを作成します。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "timeout:3000" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 最大許容エラー率の設定 {#set-the-maximum-tolerated-error-ratio}

Doris のインポートタスクでは、形式が不正なデータを一定の割合まで許容できます。許容率は `max_filter_ratio` で設定します。デフォルトは 0 で、不正なデータが一行でもあると、インポートタスク全体が失敗します。問題のあるデータ行を一部無視する場合は、このパラメーターを 0 から 1 の範囲で設定してください。Doris はデータ形式が不正な行を自動的にスキップします。許容率の計算方法については、[データ変換](../../../data-operate/import/load-data-convert)のドキュメントを参照してください。

次のコマンドは、`max_filter_ratio` を 0.4 に設定した Stream Load のインポートタスクを作成します。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "max_filter_ratio:0.4" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### インポートのフィルター条件の設定 {#set-import-filter-conditions}

インポート時に `WHERE` パラメーターを使用して、条件に基づいてインポート対象のデータを絞り込むことができます。除外されたデータはフィルター率の計算に含まれず、`max_filter_ratio` の設定にも影響しません。インポートが完了すると、`num_rows_unselected` で除外された行数を確認できます。

次のコマンドは、`WHERE` フィルター条件を指定した Stream Load のインポートタスクを作成します。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "where:age>=35" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 指定したパーティションへのデータのインポート {#import-data-into-specified-partitions}

ローカルファイルのデータをテーブルのパーティション p1 と p2 にインポートし、20% のエラー率を許容します。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "label:123" \
    -H "Expect:100-continue" \
    -H "max_filter_ratio:0.2" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -H "partitions: p1, p2" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### インポート時のタイムゾーンの指定 {#specify-the-import-time-zone}

`DATETIME` や `TIMESTAMP_NS` などのタイムゾーンを持たない型には、タイムゾーン情報が含まれません。保存された値は、Doris のシステムタイムゾーンが変わっても変化しません。そのため、タイムゾーン情報を持つ入力データは、インポート時に指定したターゲットタイムゾーンに変換された後、タイムゾーン情報を除いて保存されます。Doris では、ターゲットタイムゾーンはセッション変数 `time_zone` で表されます。

インポート時には、`timezone` パラメーターでターゲットタイムゾーンを指定します。タイムゾーンの変換時やタイムゾーンに依存する関数の評価時には、この変数がセッション変数 `time_zone` の代わりに使用されます。そのため、特別な事情がない限り、インポートトランザクションの `timezone` の設定は、現在の Doris クラスターの `time_zone` と一致させてください。これにより、タイムゾーン情報を持つすべての時刻データがそのタイムゾーンに変換されます。

たとえば、Doris のシステムタイムゾーンが `+08:00` で、インポートデータの時刻列に `2012-01-01 01:00:00+00:00` と `2015-12-12 12:12:12-08:00` の二行が含まれているとします。インポートトランザクションで `-H "timezone: +08:00"` を指定すると、両方の行がそのタイムゾーンに変換され、それぞれ `2012-01-01 09:00:00` と `2015-12-13 04:12:12` になります。

タイムゾーンの詳細は、[タイムゾーン](../../../admin-manual/cluster-management/time-zone)のドキュメントを参照してください。

### ストリーミングによるインポート {#import-using-streaming}

Stream Load は HTTP プロトコルに基づいているため、Java、Go、Python などのプログラムからストリーム形式でデータを書き込むことができます。これが Stream Load という名前の由来です。

次の例では、`bash` のパイプラインコマンドを使用してこの方法を説明します。インポートするデータはローカルファイルから取得せず、プログラムで生成します。

```shell
seq 1 10 | awk '{OFS="\t"}{print $1, $1 * 10}' | curl --location-trusted -u root -T - http://host:port/api/testDb/testTbl/_stream_load
```

### インポート時に CSV の先頭行をスキップする {#skip-the-first-line-of-a-csv-during-import}

ファイルのデータは次のとおりです。

```Plain
 id,name,age
 1,doris,20
 2,flink,10
```

`format=csv_with_names` を指定して、インポート時に先頭行をスキップします。

```Plain
curl --location-trusted -u root -T test.csv  -H "label:1" -H "format:csv_with_names" -H "column_separator:," http://host:port/api/testDb/testTbl/_stream_load
```

### merge_type を使用した Delete 操作 {#use-merge_type-to-perform-a-delete-operation}

Stream Load には、APPEND、DELETE、MERGE の三種類のインポートタイプがあります。`merge_type` パラメーターを指定して切り替えることができます。インポートデータとキーが一致するすべての行を削除するには、次のコマンドを使用します。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "merge_type: DELETE" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

インポート前のテーブルのデータが次のとおりであるとします。

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      3 |        2 | tom      |    2 |
|      4 |        3 | bush     |    3 |
|      5 |        3 | helen    |    3 |
+--------+----------+----------+------+
```

インポートするデータは次のとおりです。

```sql
3,2,tom,0
```

インポート後、一致する行がテーブルから削除され、結果セットは次のようになります。

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      4 |        3 | bush     |    3 |
|      5 |        3 | helen    |    3 |
+--------+----------+----------+------+
```

### merge_type を使用した Merge 操作 {#use-merge_type-to-perform-a-merge-operation}

`merge_type` を MERGE に設定すると、インポートしたデータがテーブルにマージされます。MERGE セマンティクスは、`DELETE` 条件と組み合わせて使用する必要があります。`DELETE` 条件に一致する行は DELETE セマンティクスで処理され、残りの行は APPEND セマンティクスでテーブルに追加されます。たとえば、次の操作では `siteid` が 1 の行を削除し、残りのデータをテーブルに追加します。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "merge_type: MERGE" \
    -H "delete: siteid=1" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

インポート前のデータが次のとおりであるとします。

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      4 |        3 | bush     |    3 |
|      5 |        3 | helen    |    3 |
|      1 |        1 | jim      |    2 |
+--------+----------+----------+------+
```

インポートするデータは次のとおりです。

```sql
2,1,grace,2
3,2,tom,2
1,1,jim,2
```

インポート後、`siteid = 1` の行が削除され、`siteid` が 2 と 3 の行がテーブルに追加されます。

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      4 |        3 | bush     |    3 |
|      2 |        1 | grace    |    2 |
|      3 |        2 | tom      |    2 |
|      5 |        3 | helen    |    3 |
+--------+----------+----------+------+
```

### インポート時にマージに使用する Sequence 列の指定 {#specify-the-sequence-column-for-merge-during-import}

Unique Key テーブルに Sequence 列が設定されている場合、キー列の値が同じ行については、Sequence 列の値に基づいて REPLACE 集約関数による置換順序が決まります。大きな値で小さな値を置き換えることができます。このようなテーブルで `DORIS_DELETE_SIGN` に基づいて削除マークを付ける場合は、キーが同じであり、かつ Sequence 列の値が現在の値以上であることを確認する必要があります。`function_column.sequence_col` パラメーターと `merge_type: DELETE` を併せて指定すると、削除操作を実行できます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "merge_type: DELETE" \
    -H "function_column.sequence_col: age" \
    -H "column_separator:," \
    -H "columns: name, gender, age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

テーブルの構造が次のとおりであるとします。

```sql
mysql> SET show_hidden_columns=true;
Query OK, 0 rows affected (0.00 sec)

mysql> DESC table1;
+------------------------+--------------+------+-------+---------+---------+
| Field                  | Type         | Null | Key   | Default | Extra   |
+------------------------+--------------+------+-------+---------+---------+
| name                   | VARCHAR(100) | No   | true  | NULL    |         |
| gender                 | VARCHAR(10)  | Yes  | false | NULL    | REPLACE |
| age                    | INT          | Yes  | false | NULL    | REPLACE |
| __DORIS_DELETE_SIGN__  | TINYINT      | No   | false | 0       | REPLACE |
| __DORIS_SEQUENCE_COL__ | INT          | Yes  | false | NULL    | REPLACE |
+------------------------+--------------+------+-------+---------+---------+
4 rows in set (0.00 sec)
```

元のテーブルのデータが次のとおりであるとします。

```sql
+-------+--------+------+
| name  | gender | age  |
+-------+--------+------+
| li    | male   |   10 |
| wang  | male   |   14 |
| zhang | male   |   12 |
+-------+--------+------+
```

**1. Sequence パラメーターが有効になる場合：インポートする Sequence 列の値がテーブルの既存の値以上**

インポートするデータは次のとおりです。

```sql
li,male,10
```

`function_column.sequence_col: age` が指定され、`age` がテーブルの既存の列の値以上であるため、元の行が削除され、テーブルのデータは次のようになります。

```sql
+-------+--------+------+
| name  | gender | age  |
+-------+--------+------+
| wang  | male   |   14 |
| zhang | male   |   12 |
+-------+--------+------+
```

**2. Sequence パラメーターが有効にならない場合：インポートする Sequence 列の値がテーブルの既存の値以下**

インポートするデータは次のとおりです。

```sql
li,male,9
```

`function_column.sequence_col: age` が指定されていますが、`age` がテーブルの既存の列の値より小さいため、DELETE 操作は反映されません。テーブルのデータは変化せず、主キーが `li` の行は引き続き参照できます。

```sql
+-------+--------+------+
| name  | gender | age  |
+-------+--------+------+
| li    | male   |   10 |
| wang  | male   |   14 |
| zhang | male   |   12 |
+-------+--------+------+
```

この行が削除されないのは、システム内部での判定順序によるものです。システムはまず同じキーを持つ行を調べ、Sequence 列の値が大きい行を外部に公開する対象として選択します。その後、その行の `DORIS_DELETE_SIGN` の値が 1 かどうかを確認します。値が 1 の場合は外部から参照できないようにし、0 の場合は引き続き読み取りを許可します。

### 囲み文字を含むデータのインポート {#import-data-containing-enclosing-characters}

CSV データに区切り文字や列区切り文字が含まれている場合は、シングルバイト文字を囲み文字に指定することで、データの切り捨てを防止できます。

次のデータでは、列に区切り文字 `,` が含まれています。

```sql
Zhang San,30,'Shanghai City, Huangpu District, Dagu Road'
```

囲み文字に `'` を指定すると、"Shanghai City, Huangpu District, Dagu Road" を単一のフィールドとして扱うことができます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "column_separator:," \
    -H "enclose:'" \
    -H "columns:username,age,address" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

囲み文字がフィールド内にも含まれている場合、たとえば "Shanghai City, Huangpu District, 'Dagu Road" を一つのフィールドとして扱うには、まず列内の該当文字をエスケープします。

```sql
Zhang San,30,'Shanghai City, Huangpu District, \'Dagu Road'
```

`escape` パラメーターを使用して、次の例の `\` のようなシングルバイトのエスケープ文字を指定できます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "column_separator:," \
    -H "enclose:'" \
    -H "escape:\\" \
    -H "columns:username,age,address" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### DEFAULT CURRENT_TIMESTAMP フィールドを持つテーブルへのデータのインポート {#import-data-into-a-table-with-default-current_timestamp-fields}

次の例では、`DEFAULT CURRENT_TIMESTAMP` が指定されたフィールドを持つテーブルにデータをインポートします。

テーブルスキーマは次のとおりです。

```sql
CREATE TABLE testDb.testTbl (
    `id` BIGINT(30) NOT NULL,
    `order_code` VARCHAR(30) DEFAULT NULL COMMENT '',
    `create_time` DATETIMEv2(3) DEFAULT CURRENT_TIMESTAMP
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 10;
```

JSON データの形式は次のとおりです。

```Plain
{"id":1,"order_Code":"avc"}
```

インポートコマンドは次のとおりです。

```shell
curl --location-trusted -u root -T test.json -H "label:1" -H "format:json" -H 'columns: id, order_code, create_time=CURRENT_TIMESTAMP()' http://host:port/api/testDb/testTbl/_stream_load
```

### シンプルモードでの JSON データのインポート {#import-json-data-in-simple-mode}

JSON のフィールドとテーブルの列名が一対一で対応している場合は、`"strip_outer_array:true"` と `"format:json"` を指定して JSON データをテーブルにインポートできます。

たとえば、テーブルが次のように定義されているとします。

```sql
CREATE TABLE testdb.test_streamload(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

インポートデータのフィールド名とテーブルのフィールド名は一対一で対応しています。

```sql
[
{"user_id":1,"name":"Emily","age":25},
{"user_id":2,"name":"Benjamin","age":35},
{"user_id":3,"name":"Olivia","age":28},
{"user_id":4,"name":"Alexander","age":60},
{"user_id":5,"name":"Ava","age":17},
{"user_id":6,"name":"William","age":69},
{"user_id":7,"name":"Sophia","age":32},
{"user_id":8,"name":"James","age":64},
{"user_id":9,"name":"Emma","age":37},
{"user_id":10,"name":"Liam","age":64}
]
```

次のコマンドで JSON データをテーブルにインポートできます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format:json" \
    -H "strip_outer_array:true" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### マッチングモードでの複雑な JSON データのインポート {#import-complex-json-data-in-matching-mode}

JSON データが複雑でテーブルの列名と一対一で対応しない場合や、余分な列がある場合は、`jsonpaths` パラメーターを指定して列名をマッピングし、対応するデータをインポートできます。たとえば、次のデータを使用します。

```sql
[
{"userid":1,"hudi":"lala","username":"Emily","userage":25,"userhp":101},
{"userid":2,"hudi":"kpkp","username":"Benjamin","userage":35,"userhp":102},
{"userid":3,"hudi":"ji","username":"Olivia","userage":28,"userhp":103},
{"userid":4,"hudi":"popo","username":"Alexander","userage":60,"userhp":103},
{"userid":5,"hudi":"uio","username":"Ava","userage":17,"userhp":104},
{"userid":6,"hudi":"lkj","username":"William","userage":69,"userhp":105},
{"userid":7,"hudi":"komf","username":"Sophia","userage":32,"userhp":106},
{"userid":8,"hudi":"mki","username":"James","userage":64,"userhp":107},
{"userid":9,"hudi":"hjk","username":"Emma","userage":37,"userhp":108},
{"userid":10,"hudi":"hua","username":"Liam","userage":64,"userhp":109}
]
```

`jsonpaths` パラメーターを指定すると、指定した列に対応するデータを照合できます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format:json" \
    -H "strip_outer_array:true" \
    -H "jsonpaths:[\"$.userid\", \"$.username\", \"$.userage\"]" \
    -H "columns:user_id,name,age" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### インポートする JSON のルートノードの指定 {#specify-the-json-root-node-for-import}

JSON データにネストされた JSON フィールドが含まれている場合は、インポートする JSON のルートノードを指定する必要があります。デフォルト値は "" です。

次のデータのうち、`comment` 列内のデータをテーブルにインポートする場合を考えます。

```sql
[
    {"user":1,"comment":{"userid":101,"username":"Emily","userage":25}},
    {"user":2,"comment":{"userid":102,"username":"Benjamin","userage":35}},
    {"user":3,"comment":{"userid":103,"username":"Olivia","userage":28}},
    {"user":4,"comment":{"userid":104,"username":"Alexander","userage":60}},
    {"user":5,"comment":{"userid":105,"username":"Ava","userage":17}},
    {"user":6,"comment":{"userid":106,"username":"William","userage":69}},
    {"user":7,"comment":{"userid":107,"username":"Sophia","userage":32}},
    {"user":8,"comment":{"userid":108,"username":"James","userage":64}},
    {"user":9,"comment":{"userid":109,"username":"Emma","userage":37}},
    {"user":10,"comment":{"userid":110,"username":"Liam","userage":64}}
    ]
```

まず、`json_root` パラメーターでルートノードを `comment` に設定し、次に `jsonpaths` パラメーターで列名のマッピングを行います。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format:json" \
    -H "strip_outer_array:true" \
    -H "json_root: $.comment" \
    -H "jsonpaths:[\"$.userid\", \"$.username\", \"$.userage\"]" \
    -H "columns:user_id,name,age" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### Array 型データのインポート {#import-array-data-type}

次のデータには配列型が含まれています。

```sql
1|Emily|[1,2,3,4]
2|Benjamin|[22,45,90,12]
3|Olivia|[23,16,19,16]
4|Alexander|[123,234,456]
5|Ava|[12,15,789]
6|William|[57,68,97]
7|Sophia|[46,47,49]
8|James|[110,127,128]
9|Emma|[19,18,123,446]
10|Liam|[89,87,96,12]
```

このデータを次のスキーマを持つテーブルにインポートします。

```sql
CREATE TABLE testdb.test_streamload(
    typ_id     BIGINT          NOT NULL COMMENT "ID",
    name       VARCHAR(20)     NULL     COMMENT "name",
    arr        ARRAY<int(10)>  NULL     COMMENT "array"
)
DUPLICATE KEY(typ_id)
DISTRIBUTED BY HASH(typ_id) BUCKETS 10;
```

Stream Load タスクを使用すると、テキストファイル内の ARRAY 型データをテーブルに直接インポートできます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "column_separator:|" \
    -H "columns:typ_id,name,arr" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### Map 型データのインポート {#import-map-data-type}

次の例のように、インポートデータに Map 型が含まれている場合を考えます。

```sql
[
{"user_id":1,"namemap":{"Emily":101,"age":25}},
{"user_id":2,"namemap":{"Benjamin":102,"age":35}},
{"user_id":3,"namemap":{"Olivia":103,"age":28}},
{"user_id":4,"namemap":{"Alexander":104,"age":60}},
{"user_id":5,"namemap":{"Ava":105,"age":17}},
{"user_id":6,"namemap":{"William":106,"age":69}},
{"user_id":7,"namemap":{"Sophia":107,"age":32}},
{"user_id":8,"namemap":{"James":108,"age":64}},
{"user_id":9,"namemap":{"Emma":109,"age":37}},
{"user_id":10,"namemap":{"Liam":110,"age":64}}
]
```

このデータを次のスキーマを持つテーブルにインポートします。

```sql
CREATE TABLE testdb.test_streamload(
    user_id            BIGINT       NOT NULL COMMENT "ID",
    namemap            Map<STRING, INT>  NULL     COMMENT "namemap"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

Stream Load タスクを使用すると、テキストファイル内の Map 型データをテーブルに直接インポートできます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format: json" \
    -H "strip_outer_array:true" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### Bitmap 型データのインポート {#import-bitmap-data-type}

インポート時に Bitmap 型のデータを扱う場合は、`to_bitmap` を使用してデータを Bitmap に変換するか、`bitmap_empty` 関数を使用して Bitmap に値を設定できます。

たとえば、インポートするデータが次のとおりであるとします。

```sql
1|koga|17723
2|nijg|146285
3|lojn|347890
4|lofn|489871
5|jfin|545679
6|kon|676724
7|nhga|767689
8|nfubg|879878
9|huang|969798
10|buag|97997
```

このデータを、Bitmap 型の列を含む次のテーブルにインポートします。

```sql
CREATE TABLE testdb.test_streamload(
    typ_id     BIGINT                NULL   COMMENT "ID",
    hou        VARCHAR(10)           NULL   COMMENT "one",
    arr        BITMAP  BITMAP_UNION  NOT NULL   COMMENT "two"
)
AGGREGATE KEY(typ_id,hou)
DISTRIBUTED BY HASH(typ_id,hou) BUCKETS 10;
```

`to_bitmap` を使用してデータを Bitmap 型に変換できます。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "columns:typ_id,hou,arr,arr=to_bitmap(arr)" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### HLL 型データのインポート {#import-hll-data-type}

`hll_hash` 関数を使用してデータを HLL 型に変換できます。次のデータを例に説明します。

```sql
1001|koga
1002|nijg
1003|lojn
1004|lofn
1005|jfin
1006|kon
1007|nhga
1008|nfubg
1009|huang
1010|buag
```

このデータを次のテーブルにインポートします。

```sql
CREATE TABLE testdb.test_streamload(
    typ_id           BIGINT          NULL   COMMENT "ID",
    typ_name         VARCHAR(10)     NULL   COMMENT "NAME",
    pv               hll hll_union   NOT NULL   COMMENT "hll"
)
AGGREGATE KEY(typ_id,typ_name)
DISTRIBUTED BY HASH(typ_id) BUCKETS 10;
```

`hll_hash` 関数を使用してインポートします。

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "column_separator:|" \
    -H "columns:typ_id,typ_name,pv=hll_hash(typ_id)" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 列マッピング、派生列、フィルタリング {#column-mapping-derived-columns-and-filtering}

Doris は、インポートステートメントで多様な列変換とフィルタリング操作をサポートしており、ほとんどの組み込み関数を使用できます。この機能の使用方法については、[データ変換](../../../data-operate/import/load-data-convert)のドキュメントを参照してください。

### インポート時の厳密モードの有効化 {#enable-strict-mode-for-import}

`strict_mode` プロパティは、インポートタスクを厳密モードで実行するかどうかを設定するために使用します。このプロパティは、列マッピング、変換、フィルタリングの結果に影響します。厳密モードの詳細は、[厳密モード](../handling-messy-data#strict-mode-strict_mode)のドキュメントを参照してください。

### インポート時の部分列更新または柔軟な部分列更新の実行 {#perform-partial-column-update-or-flexible-partial-column-update-during-import}

インポート時に部分列更新を指定する方法については、[列更新](../../../data-operate/update/partial-column-update.md)のドキュメントを参照してください。

## よくある質問 {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenario: Troubleshooting / FAQ -->

### Stream Load は手動でキャンセルできますか？ {#does-stream-load-support-manual-cancellation}

いいえ。タイムアウトまたはインポートエラーが発生すると、システムが Stream Load を自動的にキャンセルします。ユーザーが実行中の Stream Load ジョブを手動でキャンセルすることはできません。

### Stream Load でインポートする単一ファイルにサイズ制限はありますか？ {#is-there-a-size-limit-for-a-single-stream-load-file}

単一のインポートファイルのサイズは 10 GB 以下にすることをお勧めします。それより大きなファイルは、分割してからインポートしてください。BE の設定パラメーター `streaming_load_max_mb` を調整して一回のインポートの上限を引き上げることも、[Doris Streamloader](../../../connection-integration/data-integration/doris-streamloader) を使用して複数の接続で並行インポートを行い、パフォーマンスを向上させることもできます。

### 過去の Stream Load ジョブをクエリするにはどうすればよいですか？ {#how-do-i-query-historical-stream-load-jobs}

デフォルトでは、システムは Stream Load のジョブ履歴を記録しません。`enable_stream_load_record=true` を `be.conf` に設定して再起動すると、`show stream load from <db>` で履歴を確認できます。

### 「Label Already Exists」エラーにはどう対処すればよいですか？ {#how-do-i-handle-the-label-already-exists-error}

このエラーは、同じラベルがすでに使用されていることを示します。レスポンスの `ExistingJobStatus` フィールドで既存のジョブのステータスを確認できます。

- `RUNNING`：ジョブはまだ実行中です。完了するまで待ってください。
- `FINISHED`：ジョブは正常に完了しています。再試行は不要です。
- CANCELLED の場合は、同じラベルを使用して新しいインポートを開始できます。

At-Most-Once セマンティクスを保証し、重複インポートを防ぐため、同じバッチのデータには常に同じラベルを使用することをお勧めします。

### データ形式のエラーでインポートが失敗した場合はどうすればよいですか？ {#what-if-an-import-fails-because-of-data-format-errors}

次の手順で問題を特定し、対処できます。

1. レスポンスの `ErrorURL` フィールドを使用して、エラーが発生した行を `curl "<ErrorURL>"` で確認します。
2. `max_filter_ratio`（範囲は 0 から 1）を適切に引き上げ、形式が不正なデータを一部許容します。
3. CSV 内の NULL 値（`\N`）と空文字列（二つの区切り文字の間に文字がない状態）が正しく使い分けられているか確認します。
4. 列区切り文字、行区切り文字、囲み文字（`enclose`）、エスケープ文字（`escape`）の設定がファイルの実際の内容と一致しているか確認します。

### インポートのタイムアウト（CANCELLED）にはどう対処すればよいですか？ {#how-do-i-handle-import-timeouts-cancelled}

データ量に基づいて適切なタイムアウト時間を見積もります。

```text
Import time ~= File size / Estimated import speed (for example, 50MB/s)
```

タイムアウト時間は次の二つの方法で調整できます。

- 単一のインポートに適用する場合は、ヘッダーパラメーター `-H "timeout:3000"` を使用します。
- グローバルに適用する場合は、FE パラメーター `stream_load_default_timeout_second` を調整します。

### CSV で NULL 値と空文字列を区別するにはどうすればよいですか？ {#how-do-i-distinguish-null-values-from-empty-strings-in-csv}

| 種類          | 表現方法                            | 例  | 中央の列の意味 |
| ------------- | ----------------------------------------- | -------- | ---------------------------- |
| NULL 値    | `\N` を使用                                  | `a,\N,b` | 中央の列の値は null        |
| 空文字列  | 二つの区切り文字の間に文字がない      | `a,,b`   | 中央の列の値は空文字列 |
