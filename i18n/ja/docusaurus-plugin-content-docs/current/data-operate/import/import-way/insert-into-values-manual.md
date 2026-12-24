---
{
    "title": "INSERT INTO VALUES によるデータロード",
    "language": "ja",
    "description": "INSERT INTO VALUES 文を使って、SQL にインラインで指定したデータを Doris のテーブルに同期的かつ原子的にロードします。機能検証、デモ、小規模バッチでのデータ取り込みに適しています。",
    "keywords": [
        "INSERT INTO VALUES",
        "Doris の同期データロード",
        "SQL による Doris への書き込み",
        "原子的なデータロード",
        "group commit",
        "insert_max_filter_ratio",
        "enable_insert_strict",
        "insert_load_default_timeout_second"
    ]
}
---

<!-- Knowledge type: Procedure / Configuration parameters -->
<!-- Applicable scenarios: Feature validation / Demo / Small-batch data ingestion -->

INSERT INTO VALUES 文は、SQL にインラインで指定した値を Doris のテーブルにロードします。これは**同期データロード方式**で、文の実行直後にデータロードの結果が返るため、応答から成否を判断できます。この方式ではデータロードタスクの**原子性**が保証されます。すべてのデータが正常にロードされるか、データがまったくロードされないかのいずれかです。

## ユースケース {#use-cases}

INSERT INTO VALUES は、次の二つの用途を想定しています。

| 用途 | 説明 |
| --- | --- |
| 機能検証 / デモ | 少量のダミーデータをロードして、Doris の機能を検証します。構文は MySQL と同じです。 |
| 小規模バッチでのデータ取り込み | 同時実行数が少なく、データ量が小さい場合に使用します。 |

:::tip パフォーマンス向上のヒント
INSERT INTO VALUES を並行して実行すると、コミット処理がボトルネックになります。データ量が多い場合は、[Group Commit](../load-best-practices/group-commit-manual.md) を有効にするとスループットが向上します。
:::

## 処理の仕組み {#how-it-works}

INSERT INTO VALUES のジョブは、MySQL プロトコルを介して FE ノードに送信され、実行されます。処理の流れは次のとおりです。

1. クライアントは MySQL プロトコルを介して INSERT INTO VALUES 文を FE に送信します。
2. FE は実行計画を生成します。計画の前段にはクエリ関連の演算子が含まれ、最後の演算子である `OlapTableSink` がクエリ結果を対象テーブルに書き込みます。
3. FE は実行計画を BE ノードに配布して実行させ、BE ノードのうち一つを **Coordinator** ノードとして選びます。
4. Coordinator ノードはデータを受け取り、他の BE ノードに分配して書き込みを完了します。

## クイックスタート {#quick-start}

INSERT INTO VALUES の送信と転送には MySQL プロトコルを使用します。以下の例では、MySQL のコマンドラインを使って一連の送信手順を示します。構文の詳細は [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT) を参照してください。

### 前提条件 {#prerequisites}

INSERT INTO VALUES を実行するには、対象テーブルに対する **INSERT 権限**が必要です。現在のユーザーがこの権限を持っていない場合は、[GRANT](../../../sql-manual/sql-statements/account-management/GRANT-TO) コマンドで付与してください。

### データロードジョブの作成 {#create-a-load-job}

#### 手順 1. 対象テーブルを作成する {#step-1-create-the-target-table}

```sql
CREATE TABLE testdb.test_table(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

#### 手順 2. INSERT INTO VALUES を実行してデータを書き込む {#step-2-run-insert-into-values-to-write-data}

:::caution 本番環境での使用は非推奨
INSERT INTO VALUES は通常、デモやテストに限って使用します。本番環境でのデータ取り込みには推奨されません。
:::

```sql
INSERT INTO testdb.test_table (user_id, name, age)
VALUES (1, "Emily", 25),
       (2, "Benjamin", 35),
       (3, "Olivia", 28),
       (4, "Alexander", 60),
       (5, "Ava", 17);
```

同期データロード方式のため、結果はクライアントに直接返されます。

```JSON
Query OK, 5 rows affected (0.308 sec)
{'label':'label_26eebc33411f441c_b2b286730d495e2c', 'status':'VISIBLE', 'txnId':'61071'}
```

#### 手順 3. ロードしたデータを確認する {#step-3-verify-the-loaded-data}

```sql
MySQL> SELECT COUNT(*) FROM testdb.test_table;
+----------+
| count(*) |
+----------+
|        5 |
+----------+
1 row in set (0.179 sec)
```

### データロードジョブの確認 {#view-the-load-job}

完了した INSERT INTO VALUES ジョブは、`SHOW LOAD` コマンドで確認できます。

```sql
mysql> SHOW LOAD FROM testdb\G
*************************** 1. row ***************************
         JobId: 77172
         Label: label_26eebc33411f441c_b2b286730d495e2c
         State: FINISHED
      Progress: Unknown id: 77172
          Type: INSERT
       EtlInfo: NULL
      TaskInfo: cluster:N/A; timeout(s):14400; max_filter_ratio:0.0
      ErrorMsg: NULL
    CreateTime: 2024-11-20 16:44:08
  EtlStartTime: 2024-11-20 16:44:08
 EtlFinishTime: 2024-11-20 16:44:08
 LoadStartTime: 2024-11-20 16:44:08
LoadFinishTime: 2024-11-20 16:44:08
           URL: 
    JobDetails: {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0}
 TransactionId: 61071
  ErrorTablets: {}
          User: root
       Comment: 
1 row in set (0.00 sec)
```

### データロードジョブのキャンセル {#cancel-the-load-job}

実行中の INSERT INTO VALUES ジョブをキャンセルするには、MySQL クライアントで `Ctrl-C` を押します。

## リファレンス {#reference}

### データロードコマンドの構文 {#load-command-syntax}

```sql
INSERT INTO target_table (col1, col2, ...)
VALUES (val1, val2, ...), (val3, val4, ...), ...;
```

:::note
INSERT INTO VALUES は通常、デモに限って使用します。本番環境での使用は推奨されません。
:::

### データロードの設定パラメータ {#load-configuration-parameters}

#### FE の設定 {#fe-configuration}

| パラメータ | デフォルト値 | 説明 |
| --- | --- | --- |
| `insert_load_default_timeout_second` | 14400 (4 時間) | データロードタスクのタイムアウト（秒単位）です。この時間内にタスクが完了しない場合、システムがタスクをキャンセルし、ステータスが `CANCELLED` に変わります。 |

#### セッション変数 {#session-variables}

| パラメータ | デフォルト値 | 説明 |
| --- | --- | --- |
| `insert_timeout` | 14400 (4 時間) | INSERT INTO を SQL 文として実行する場合のタイムアウト（秒単位）です。 |
| `enable_insert_strict` | true | `true` に設定すると、不適合なデータがある場合にデータロードが失敗します。`false` に設定すると、不適合な行を無視し、少なくとも一行が正常にロードされれば成功とみなします。バージョン 2.1.4 以前では、INSERT INTO のエラー率を制御できません。このパラメータで選べるのは、データ品質を厳密にチェックするか、エラーのあるデータをすべて無視するかのいずれかです。 |
| `insert_max_filter_ratio` | 1.0 | バージョン 2.1.5 以降でサポートされています。`enable_insert_strict = false` の場合にのみ有効です。`INSERT INTO ... VALUES` および `INSERT INTO ... SELECT` でフィルタリングによって除外できる行の割合の上限を設定します。Doris のテーブル、外部テーブル、S3 や HDFS などのファイル TVF を参照するクエリも対象です。設定範囲は 0 から 1 までで、デフォルト値は 1.0 です。`filtered_rows / (loaded_rows + filtered_rows)` がこの値を超えると、INSERT は失敗します。1.0 を指定すると、すべての行の除外が許容されます。他の実行エラーはそのまま報告されます。 |

:::info データが不適合と判定される主な原因
ソース列の長さが対象列の長さを超えている、列の型が一致しない、パーティションが一致しない、列の順序が一致しないなどの原因があります。
:::

### データロードの戻り値 {#load-return-values}

INSERT INTO VALUES は SQL 文です。実行結果には、次のフィールドを持つ JSON 文字列が含まれます。

| パラメータ | 説明 |
| -------- | ------------------------------------------------------------ |
| `Label`  | データロードジョブのラベルです。`INSERT INTO tbl WITH LABEL label ...` で指定できます。 |
| `Status` | ロードしたデータの可視性を示すステータスです。<br />- `visible` は、データロードが成功し、データを参照できる状態です。<br />- `committed` は、データロードが完了した状態です。データを参照できるようになるまでに時間がかかる場合があります。再試行は不要です。<br />- `Label Already Exists` は、ラベルが重複している状態です。別のラベルに変更する必要があります。<br />- `Fail` は、データロードが失敗した状態です。 |
| `Err`    | データロード時のエラーメッセージです。 |
| `TxnId`  | データロードトランザクションの ID です。 |

以下に、典型的な四つの実行結果を示します。

#### ケース 1. INSERT の実行に成功した場合 {#scenario-1-insert-executed-successfully}

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (NULL, "Alexander", 60), (5, "Ava", 17);
Query OK, 5 rows affected (0.05 sec)
{'label':'label_26eebc33411f441c_b2b286730d495e2c', 'status':'VISIBLE', 'txnId':'61071'}
```

- `Query OK` は、文の実行が成功したことを示します。
- `5 rows affected` は、合計 5 行がロードされたことを示します。

#### ケース 2. INSERT の実行に成功し、警告が出た場合 {#scenario-2-insert-executed-successfully-with-warnings}

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (NULL, "Alexander", 60), (5, "Ava", 17);
Query OK, 4 rows affected, 1 warning (0.04 sec)
{'label':'label_a8d99ae931194d2b_93357aac59981a18', 'status':'VISIBLE', 'txnId':'61068'}
```

- `Query OK` は、文の実行が成功したことを示します。
- `4 rows affected` は、合計 4 行がロードされたことを示します。
- `1 warnings` は、フィルタリングによって 1 行が除外されたことを示します。

除外された行は、[SHOW LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-LOAD.md) 文で確認できます。実行結果の `URL` を使ってエラーデータをクエリできます。後述の[エラー行の確認](#view-error-rows)を参照してください。

```sql
mysql> SHOW LOAD WHERE label="label_a8d99ae931194d2b_93357aac59981a18"\G
*************************** 1. row ***************************
         JobId: 77158
         Label: label_a8d99ae931194d2b_93357aac59981a18
         State: FINISHED
      Progress: Unknown id: 77158
          Type: INSERT
       EtlInfo: NULL
      TaskInfo: cluster:N/A; timeout(s):14400; max_filter_ratio:0.0
      ErrorMsg: NULL
    CreateTime: 2024-11-20 16:35:40
  EtlStartTime: 2024-11-20 16:35:40
 EtlFinishTime: 2024-11-20 16:35:40
 LoadStartTime: 2024-11-20 16:35:40
LoadFinishTime: 2024-11-20 16:35:40
           URL: http://10.16.10.7:8743/api/_load_error_log?file=__shard_18/error_log_insert_stmt_a8d99ae931194d2b-93357aac59981a19_a8d99ae931194d2b_93357aac59981a19
    JobDetails: {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0}
 TransactionId: 61068
  ErrorTablets: {}
          User: root
       Comment: 
1 row in set (0.00 sec)
```

#### ケース 3. INSERT の実行に成功し、ステータスが committed の場合 {#scenario-3-insert-executed-successfully-but-status-is-committed}

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (4, "Alexander", 60), (5, "Ava", 17);
Query OK, 5 rows affected (0.04 sec)
{'label':'label_78bf5396d9594d4d_a8d9a914af40f73d', 'status':'COMMITTED', 'txnId':'61074'}
```

このバッチのデータを参照できないのは一時的な状態で、時間が経過すれば参照できるようになります。[SHOW TRANSACTION](../../../sql-manual/sql-statements/transaction/SHOW-TRANSACTION.md) 文で可視性を確認できます。`TransactionStatus` 列の値が `VISIBLE` になれば、データを参照できます。

```sql
mysql> SHOW TRANSACTION WHERE id=61074\G
*************************** 1. row ***************************
     TransactionId: 61074
             Label: label_78bf5396d9594d4d_a8d9a914af40f73d
       Coordinator: FE: 10.16.10.7
 TransactionStatus: VISIBLE
 LoadJobSourceType: INSERT_STREAMING
       PrepareTime: 2024-11-20 16:51:54
     PreCommitTime: NULL
        CommitTime: 2024-11-20 16:51:54
       PublishTime: 2024-11-20 16:51:54
        FinishTime: 2024-11-20 16:51:54
            Reason: 
ErrorReplicasCount: 0
        ListenerId: -1
         TimeoutMs: 14400000
            ErrMsg: 
1 row in set (0.00 sec)
```

#### ケース 4. INSERT の実行に失敗した場合 {#scenario-4-insert-execution-failed}

実行に失敗した場合、データはまったくロードされません。

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (NULL, "Alexander", 60), (5, "Ava", 17);
ERROR 1105 (HY000): errCode = 2, detailMessage = Insert has too many filtered data 1/5 insert_max_filter_ratio is 0.100000. url: http://10.16.10.7:8747/api/_load_error_log?file=__shard_22/error_log_insert_stmt_5fafe6663e1a45e0-a666c1722ffc8c55_5fafe6663e1a45e0_a666c1722ffc8c55
```

- `ERROR 1105 (HY000): errCode = 2, detailMessage = Insert has too many filtered data 1/5 insert_max_filter_ratio is 0.100000.` は、失敗の理由を示します。
- 末尾の URL を使ってエラーデータをクエリできます。後述の[エラー行の確認](#view-error-rows)を参照してください。

## ベストプラクティス {#best-practices}

### データ量 {#data-volume}

INSERT INTO VALUES は通常、テストやデモに使用します。大量のデータをロードする用途には**推奨されません**。大規模なバッチ書き込みには、[Group Commit](../load-best-practices/group-commit-manual.md) または他のバッチデータロード方式を使用してください。

### エラー行の確認 {#view-error-rows}

INSERT INTO の戻り値に `url` フィールドが含まれる場合は、次のコマンドでエラー行を確認できます。

```sql
SHOW LOAD WARNINGS ON "url";
```

実行例

```sql
mysql> SHOW LOAD WARNINGS ON "http://10.16.10.7:8743/api/_load_error_log?file=__shard_18/error_log_insert_stmt_a8d99ae931194d2b-93357aac59981a19_a8d99ae931194d2b_93357aac59981a19"\G
*************************** 1. row ***************************
         JobId: -1
         Label: NULL
ErrorMsgDetail: Reason: column_name[user_id], null value for not null column, type=BIGINT. src line []; 
1 row in set (0.00 sec)
```

エラーの主な原因は次のとおりです。

- ソース列の長さが対象列の長さを超えている。
- 列の型が一致しない。
- パーティションが一致しない。
- 列の順序が一致しない。

INSERT INTO がエラー行を無視するかどうかは、セッション変数 `enable_insert_strict` で制御します。

## よくある質問 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. INSERT INTO VALUES は同期方式ですか、非同期方式ですか？**

A. 同期方式です。文の実行直後にデータロードの結果が返るため、追加のポーリングは不要です。

**Q2. INSERT INTO VALUES は原子性を保証しますか？**

A. はい。一つの INSERT INTO VALUES 文に含まれるデータは、すべて正常にロードされるか、すべて失敗するかのいずれかです。部分的な書き込みは発生しません。

**Q3. 戻り値のステータスが `COMMITTED` の場合、データロードは失敗したのですか？**

A. いいえ。`COMMITTED` は、データロードが完了し、まもなくデータを参照できるようになることを示します。再試行は不要です。`SHOW TRANSACTION` を使い、`TransactionStatus` が `VISIBLE` になるまでステータスを確認してください。

**Q4. データロード時に `Insert has too many filtered data` が表示されるのはなぜですか？**

A. `enable_insert_strict=false` のとき、フィルタリングによって除外されたデータの割合が `insert_max_filter_ratio` で設定したしきい値を超えたためです。`insert_max_filter_ratio` の値を引き上げるか、ソースデータがテーブルスキーマ（列の型、NULL の許容設定など）に適合しているか確認してください。

**Q5. 大規模なバッチでデータをロードするには、どの方式を使えばよいですか？**

A. INSERT INTO VALUES は、同時実行数が多い場合やデータ量が大きい場合に、コミット処理がボトルネックになります。[Group Commit](../load-best-practices/group-commit-manual.md) を有効にするか、Stream Load や Broker Load などの専用のデータロード方式を使用してください。

## トラブルシューティング {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->

| 症状 | 考えられる原因 | 対処方法 |
| --- | --- | --- |
| エラー `null value for not null column` | NOT NULL 列に NULL 値を挿入した。 | ソースデータを修正するか、対象列で NULL を許容するように変更する。 |
| エラー `Insert has too many filtered data` | フィルタリングによって除外された行の割合が `insert_max_filter_ratio` を超えている。 | `insert_max_filter_ratio` のしきい値を引き上げるか、ソースデータを修正する。 |
| エラー `Label Already Exists` | 指定したラベルがすでに使われている。 | 別のラベルを使うか、ラベルの指定を省略してシステムにラベルを一つ自動生成させる。 |
| タスクが長時間実行されても完了せず、キャンセルされる。 | `insert_load_default_timeout_second` または `insert_timeout` の設定値を超えている。 | 該当するタイムアウトの設定値を増やすか、データロードを複数のバッチに分割する。 |
| 同時実行数が多いとスループットが低下する。 | コミット処理がボトルネックになっている。 | [Group Commit](../load-best-practices/group-commit-manual.md) を有効にする。 |

## 関連情報 {#more-help}

INSERT INTO の構文の詳細は、[INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT.md) のコマンドリファレンスを参照してください。MySQL クライアントのコマンドラインで `HELP INSERT` を入力して、ヘルプを表示することもできます。
