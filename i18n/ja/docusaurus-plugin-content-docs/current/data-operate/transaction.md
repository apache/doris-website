---
{
    "title": "トランザクション",
    "language": "ja",
    "description": "トランザクションは、一つ以上の SQL ステートメントを含む操作です。これらのステートメントはすべて成功するか、すべて失敗するかのいずれかであり、分割できない一つの処理単位を構成します。"
}
---

トランザクションは、一つ以上の SQL ステートメントを含む操作です。これらのステートメントはすべて成功するか、すべて失敗するかのいずれかであり、分割できない一つの処理単位を構成します。

## 概要 {#overview}

単一のクエリまたは DDL ステートメントは、暗黙的なトランザクションとして扱われます。クエリや DDL を含む複数ステートメントのトランザクションはサポートされていません。デフォルトでは、個々の書き込みはそれぞれ暗黙的なトランザクションとして扱われます。複数の書き込みをまとめて明示的なトランザクションにすることもできます。現在、Doris はトランザクションのネストをサポートしていません。

### 明示的なトランザクション {#explicit-transaction}

明示的なトランザクションでは、ユーザー自身がトランザクションを開始し、コミットまたはロールバックします。現在、明示的なトランザクション内では DDL やクエリを実行できません。

```sql
BEGIN; 
[INSERT, UPDATE, DELETE statement]
COMMIT; / ROLLBACK;
```

### 暗黙的なトランザクション {#implicit-transaction}

暗黙的なトランザクションでは、実行する一つ以上の SQL ステートメントの前後に、ユーザーが開始とコミットのステートメントを明示的に追加することはありません。

Doris では、[Group Commit](./import/load-best-practices/group-commit-manual.md) を除き、データロードの各ステートメントは実行開始時にトランザクションを開きます。ステートメントが正常に完了するとトランザクションは自動的にコミットされ、失敗すると自動的にロールバックされます。クエリや DDL も、それぞれ暗黙的なトランザクションとして扱われます。

### 分離レベル {#isolation-level}
現在 Doris がサポートしている分離レベルは READ COMMITTED のみです。READ COMMITTED では、ステートメントから参照できるのは、その実行開始前にコミットされたデータだけです。未コミットのデータは参照できません。

単一のステートメントを実行すると、その実行開始時に対象テーブルのスナップショットを取得します。つまり、単一のステートメントから参照できるのは、実行開始前に他のトランザクションがコミットした内容だけです。ステートメントの実行中に他のトランザクションがコミットした内容は参照できません。

複数のステートメントを含むトランザクション内でステートメントを実行する場合は、次のように動作します。

* ステートメントから参照できるのは、その実行開始前にコミットされたデータだけです。最初のステートメントと二番目のステートメントの間に別のトランザクションがコミットされると、同じトランザクション内で連続する二つのステートメントが異なるデータを参照することがあります。
* 現在、同じトランザクション内で先に実行したステートメントによる変更は参照できません。

### データの消失と重複の防止 {#no-loss-no-duplication}

Doris には、データの消失や重複を防いで書き込むための仕組みが二つあります。Label の仕組みは単一のトランザクションの重複実行を防ぎます。二相コミットを使うと、複数のトランザクションを調整して重複を防ぐことができます。

#### Label の仕組み {#label-mechanism}

Doris のトランザクションやデータロードには Label を設定できます。Label は通常、業務ロジック上の意味を持つ、ユーザーが定義した文字列です。Label が設定されていない場合は、内部で UUID 文字列が生成されます。Label の主な目的は、トランザクションやデータロードタスクを一意に識別し、同じ Label のトランザクションやデータロードが正常に実行されるのは一度だけであることを保証することです。Label の仕組みにより、データロード時のデータの消失や重複を防げます。上流のデータソースが At-Least-Once セマンティクスを保証できる場合は、Doris の Label の仕組みと組み合わせることで Exactly-Once セマンティクスを実現できます。Label はデータベース内で一意です。

Doris は、Label の経過時間と件数に基づいて Label を削除します。デフォルトでは、Label の件数が 2000 を超えると削除処理が始まります。また、作成から 3 日を超えた Label もデフォルトで削除されます。Label が削除されると、重複排除が適用されなくなり、同じ名前の Label を使った処理が再び正常に実行されるようになります。

Label は通常、`business logic + time` の形式で設定します。たとえば、`my_business1_20220330_125000` です。この Label は通常、業務 `my_business1` が `2022-03-30 12:50:00` に生成したデータのバッチを表します。このように Label を設定すると、業務側で Label を使ってデータロードタスクのステータスを照会し、その時刻のバッチがすでに正常にロードされたかどうかを確認できます。まだ正常にロードされていなければ、同じ Label を使ってデータロードを再試行できます。

#### StreamLoad 2PC {#streamload-2pc}

[StreamLoad 2PC](#stream-load-2pc) は主に、Flink が Doris に書き込む際に EOS セマンティクスを実現するために使われます。

## 明示的なトランザクションの操作 {#explicit-transaction-operations}

### トランザクションを開始する {#begin-a-transaction}

```sql
BEGIN;

BEGIN WITH LABEL {user_label}; 
```

このステートメントを実行した時点で、現在のセッションですでにトランザクションが進行中であれば、Doris はそのステートメントを無視します。つまり、トランザクションをネストすることはできません。

### トランザクションをコミットする {#commit-a-transaction}

```sql 
COMMIT;
```

このステートメントは、現在のトランザクションで行ったすべての変更をコミットします。

### トランザクションをロールバックする {#roll-back-a-transaction}

```sql
ROLLBACK;
```

このステートメントは、現在のトランザクションで行ったすべての変更を取り消します。

トランザクションはセッション単位で管理されます。セッションが中断されたり閉じられたりすると、トランザクションも自動的にロールバックされます。

## 複数の SQL ステートメントによる書き込み {#writing-multiple-sql-statements}

現在、Doris では、トランザクション内で書き込む方法が二つあります。

### 単一のテーブルへの `INSERT INTO VALUES` による複数回の書き込み {#multiple-insert-into-values-writes-to-a-single-table}

テーブルの構造は次のとおりとします。

```sql
CREATE TABLE `dt` (
    `id` INT(11) NOT NULL,
    `name` VARCHAR(50) NULL,
    `score` INT(11) NULL
) ENGINE=OLAP
UNIQUE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "replication_num" = "1"
);
```

データを書き込みます。

```sql
mysql> BEGIN;
Query OK, 0 rows affected (0.01 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'PREPARE', 'txnId':''}

mysql> INSERT INTO dt (id, name, score) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (4, "Alexander", 60), (5, "Ava", 17);
Query OK, 5 rows affected (0.08 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'PREPARE', 'txnId':'10013'}

mysql> INSERT INTO dt VALUES (6, "William", 69), (7, "Sophia", 32), (8, "James", 64), (9, "Emma", 37), (10, "Liam", 64);
Query OK, 5 rows affected (0.00 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'PREPARE', 'txnId':'10013'}

mysql> COMMIT;
Query OK, 0 rows affected (1.02 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'VISIBLE', 'txnId':'10013'}
```

この書き込み方法では、書き込みの原子性を確保でき、Doris の `INSERT INTO VALUES` の書き込み性能も向上します。

ユーザーが `Group Commit` とトランザクション内の書き込みを両方有効にした場合は、トランザクション内の書き込みが適用されます。

### 複数のテーブルへの `INSERT INTO SELECT`、`UPDATE`、`DELETE` による複数回の書き込み {#multiple-insert-into-select-update-and-delete-writes-across-tables}

上記と同じスキーマを持つ三つのテーブル `dt1`、`dt2`、`dt3` があるとします。それぞれのデータは次のとおりです。

```sql
mysql> SELECT * FROM dt1;
+------+-----------+-------+
| id   | name      | score |
+------+-----------+-------+
|    1 | Emily     |    25 |
|    2 | Benjamin  |    35 |
|    3 | Olivia    |    28 |
|    4 | Alexander |    60 |
|    5 | Ava       |    17 |
+------+-----------+-------+
5 rows in set (0.04 sec)

mysql> SELECT * FROM dt2;
+------+---------+-------+
| id   | name    | score |
+------+---------+-------+
|    6 | William |    69 |
|    7 | Sophia  |    32 |
|    8 | James   |    64 |
|    9 | Emma    |    37 |
|   10 | Liam    |    64 |
+------+---------+-------+
5 rows in set (0.03 sec)

mysql> SELECT * FROM dt3;
Empty set (0.03 sec)
```

トランザクション内で `dt1` と `dt2` のデータを `dt3` にロードします。同じトランザクションで、テーブル `dt1` のスコアを更新し、テーブル `dt2` のデータを削除します。

```sql
mysql> BEGIN;
Query OK, 0 rows affected (0.00 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':''}

# The status of the load task is PREPARE
mysql> INSERT INTO dt3 SELECT * FROM dt1;
Query OK, 5 rows affected (0.07 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11024'}

mysql> INSERT INTO dt3 SELECT * FROM dt2;
Query OK, 5 rows affected (0.08 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11025'}

mysql> UPDATE dt1 SET score = score + 10 WHERE id >= 4;
Query OK, 2 rows affected (0.07 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11026'}

mysql> DELETE FROM dt2 WHERE id >= 9;
Query OK, 0 rows affected (0.01 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11027'}

mysql> COMMIT;
Query OK, 0 rows affected (0.03 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'VISIBLE', 'txnId':'11024'}
```

クエリでデータを確認します。

```sql
# Scores for rows with id >= 4 are increased by 10
mysql> SELECT * FROM dt1;
+------+-----------+-------+
| id   | name      | score |
+------+-----------+-------+
|    1 | Emily     |    25 |
|    2 | Benjamin  |    35 |
|    3 | Olivia    |    28 |
|    4 | Alexander |    70 |
|    5 | Ava       |    27 |
+------+-----------+-------+
5 rows in set (0.01 sec)

# Rows with id >= 9 are deleted
mysql> SELECT * FROM dt2;
+------+---------+-------+
| id   | name    | score |
+------+---------+-------+
|    6 | William |    69 |
|    7 | Sophia  |    32 |
|    8 | James   |    64 |
+------+---------+-------+
3 rows in set (0.02 sec)

# The committed data from dt1 and dt2 is written into dt3
mysql> SELECT * FROM dt3;
+------+-----------+-------+
| id   | name      | score |
+------+-----------+-------+
|    1 | Emily     |    25 |
|    2 | Benjamin  |    35 |
|    3 | Olivia    |    28 |
|    4 | Alexander |    60 |
|    5 | Ava       |    17 |
|    6 | William   |    69 |
|    7 | Sophia    |    32 |
|    8 | James     |    64 |
|    9 | Emma      |    37 |
|   10 | Liam      |    64 |
+------+-----------+-------+
10 rows in set (0.01 sec)
```

#### 分離レベル {#isolation-level-1}

Doris のトランザクション内の書き込みでは、分離レベルは `READ COMMITTED` です。次の二つの点に注意してください。

* トランザクションに複数のステートメントがある場合、各ステートメントは、自身の実行開始時点ですでにコミットされているデータを読み取ります。以下はその例です。

    ```sql
     timestamp | ------------ Session 1 ------------  |  ------------ Session 2 ------------
       t1      | BEGIN;                               | 
       t2      | # read n rows from dt1 table         |
               | INSERT INTO dt3 SELECT * FROM dt1;   |
       t3      |                                      | # write 2 rows to dt1 table
               |                                      | INSERT INTO dt1 VALUES(...), (...);
       t4      | # read n + 2 rows from dt1 table     |
               | INSERT INTO dt3 SELECT * FROM dt1;   |
       t5      | COMMIT;                              |
    ```

* トランザクションに複数のステートメントがある場合、各ステートメントは、同じトランザクション内の他のステートメントによる変更を読み取れません。以下はその例です。

    トランザクションの開始前に、テーブル `dt1` には 5 行、テーブル `dt2` には 5 行のデータがあり、テーブル `dt3` は空だとします。次のステートメントを実行します。

    ```sql
    BEGIN;
    # 5 rows are written into dt2; after the transaction commits, dt2 has 10 rows in total
    INSERT INTO dt2 SELECT * FROM dt1;
    # 5 rows are written into dt3; the rows newly written to dt2 in the previous step cannot be read here
    INSERT INTO dt3 SELECT * FROM dt2;
    COMMIT;
    ```

    具体例は次のとおりです。

    ```sql
    # Create tables and write data
    CREATE TABLE `dt1` (
        `id` INT(11) NOT NULL,
        `name` VARCHAR(50) NULL,
        `score` INT(11) NULL
    ) ENGINE=OLAP
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1
    PROPERTIES (
        "replication_num" = "1"
    );
    CREATE TABLE dt2 LIKE dt1;
    CREATE TABLE dt3 LIKE dt1;
    INSERT INTO dt1 VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (4, "Alexander", 60), (5, "Ava", 17);
    INSERT INTO dt2 VALUES (6, "William", 69), (7, "Sophia", 32), (8, "James", 64), (9, "Emma", 37), (10, "Liam", 64);

    # Transactional writes
    BEGIN;
    INSERT INTO dt2 SELECT * FROM dt1;
    INSERT INTO dt3 SELECT * FROM dt2;
    COMMIT;

    # Query
    mysql> SELECT * FROM dt2;
    +------+-----------+-------+
    | id   | name      | score |
    +------+-----------+-------+
    |    6 | William   |    69 |
    |    7 | Sophia    |    32 |
    |    8 | James     |    64 |
    |    9 | Emma      |    37 |
    |   10 | Liam      |    64 |
    |    1 | Emily     |    25 |
    |    2 | Benjamin  |    35 |
    |    3 | Olivia    |    28 |
    |    4 | Alexander |    60 |
    |    5 | Ava       |    17 |
    +------+-----------+-------+
    10 rows in set (0.01 sec)

    mysql> SELECT * FROM dt3;
    +------+---------+-------+
    | id   | name    | score |
    +------+---------+-------+
    |    6 | William |    69 |
    |    7 | Sophia  |    32 |
    |    8 | James   |    64 |
    |    9 | Emma    |    37 |
    |   10 | Liam    |    64 |
    +------+---------+-------+
    5 rows in set (0.01 sec)
    ```

#### トランザクション内で失敗したステートメント {#failed-statements-in-a-transaction}

トランザクション内でステートメントの実行に失敗すると、その操作は自動的にロールバックされます。同じトランザクション内で正常に実行された他のステートメントによる変更は、引き続きコミットまたはロールバックできます。トランザクションが正常にコミットされると、正常に実行されたステートメントによる変更が反映されます。

以下はその例です。

```sql
mysql> BEGIN;
Query OK, 0 rows affected (0.00 sec)
{'label':'txn_insert_c5940d31bf364f57-a48b628886415442', 'status':'PREPARE', 'txnId':''}

mysql> INSERT INTO dt3 SELECT * FROM dt1;
Query OK, 5 rows affected (0.07 sec)
{'label':'txn_insert_c5940d31bf364f57-a48b628886415442', 'status':'PREPARE', 'txnId':'11058'}

# A failed write is automatically rolled back
mysql> INSERT INTO dt3 SELECT * FROM dt2;
ERROR 5025 (HY000): Insert has filtered data in strict mode, tracking_url=http://172.21.16.12:9082/api/_load_error_log?file=__shard_3/error_log_insert_stmt_3d1fed266ce443f2-b54d2609c2ea6b11_3d1fed266ce443f2_b54d2609c2ea6b11

mysql> INSERT INTO dt3 SELECT * FROM dt2 WHERE id = 7;
Query OK, 1 row affected (0.07 sec)

mysql> COMMIT;
Query OK, 0 rows affected (0.02 sec)
{'label':'txn_insert_c5940d31bf364f57-a48b628886415442', 'status':'VISIBLE', 'txnId':'11058'}
```

クエリを実行します。

```sql
# The data from dt1 is written into dt3, the row with id = 7 from dt2 is written successfully, and the other writes failed
mysql> SELECT * FROM dt3;
+------+----------+-------+
| id   | name     | score |
+------+----------+-------+
|    1 | Emily    |    25 |
|    2 | Benjamin |    35 |
|    3 | Olivia   |    28 |
|    4 | Alexander |    60 |
|    5 | Ava      |    17 |
|    7 | Sophia   |    32 |
+------+----------+-------+
6 rows in set (0.01 sec)
```

#### よくある問題 {#common-issues}

* 書き込み先の複数のテーブルは、同じデータベースに属している必要があります。異なるデータベースに属している場合は、`Transaction insert must be in the same database` エラーが発生します。

* トランザクション内の書き込みには、`INSERT INTO SELECT` / `UPDATE` / `DELETE` と `INSERT INTO VALUES` の二つの方式があります。これらを混在させると、`Transaction insert can not insert into values and insert into select at the same time` エラーが発生します。

* [Delete operation](delete/delete-manual.md) には、述語で削除する方法と、Using 句を使って削除する方法の二つがあります。分離レベルを維持するため、トランザクション内で同じテーブルに対して削除と書き込みを行う場合は、削除を先に実行する必要があります。書き込みを先に行うと、`Can not delete because there is a insert operation for the same table` エラーが発生します。

* `BEGIN` から開始したデータロードが Doris で設定されたタイムアウトを超えると、トランザクションはロールバックされ、データロードは失敗します。現在、タイムアウトにはセッション変数 `insert_timeout` と `query_timeout` のうち、大きい方の値が使われます。

* JDBC で Doris に接続してトランザクションを操作する場合は、JDBC URL に `useLocalSessionState=true` を追加してください。この設定がなければ、`This is in a transaction, only insert, update, delete, commit, rollback is acceptable.` エラーが発生することがあります。

## Stream Load 2PC {#stream-load-2pc}

**1. HTTP ヘッダーに `two_phase_commit:true` を設定して、二相コミットを有効にします。**

```shell
curl  --location-trusted -u user:passwd -H "two_phase_commit:true" -T test.txt http://fe_host:http_port/api/{db}/{table}/_stream_load
{
    "TxnId": 18036,
    "Label": "55c8ffc9-1c40-4d51-b75e-f2265b3602ef",
    "TwoPhaseCommit": "true",
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 100,
    "NumberLoadedRows": 100,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 1031,
    "LoadTimeMs": 77,
    "BeginTxnTimeMs": 1,
    "StreamLoadPutTimeMs": 1,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 58,
    "CommitAndPublishTimeMs": 0
}
```

**2. トランザクションをコミットします（リクエストは FE と BE のどちらに送信してもかまいません）。**

- トランザクション ID でトランザクションを指定できます。

  ```shell
  curl -X PUT --location-trusted -u user:passwd -H "txn_id:18036" -H "txn_operation:commit" http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "transaction [18036] commit successfully."
  }
  ```

- Label でもトランザクションを指定できます。

  ```shell
  curl -X PUT --location-trusted -u user:passwd  -H "label:55c8ffc9-1c40-4d51-b75e-f2265b3602ef" -H "txn_operation:commit"  http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "label [55c8ffc9-1c40-4d51-b75e-f2265b3602ef] commit successfully."
  }
  ```

**3. トランザクションを中止します（リクエストは FE と BE のどちらに送信してもかまいません）。**

- トランザクション ID でトランザクションを指定できます。

  ```shell
  curl -X PUT --location-trusted -u user:passwd  -H "txn_id:18037" -H "txn_operation:abort"  http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "transaction [18037] abort successfully."
  }
  ```

- Label でもトランザクションを指定できます。

  ```shell
  curl -X PUT --location-trusted -u user:passwd  -H "label:55c8ffc9-1c40-4d51-b75e-f2265b3602ef" -H "txn_operation:abort"  http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "label [55c8ffc9-1c40-4d51-b75e-f2265b3602ef] abort successfully."
  }
  ```

## Broker Load のマルチテーブルトランザクション {#broker-load-multi-table-transactions}

Broker Load のデータロードタスクは、すべてアトミックに反映されます。同じデータロードタスクで複数のテーブルにロードする場合も、原子性が保証されます。Label の仕組みを使えば、データの消失や重複を防いでデータロードを行うこともできます。

次の例では、HDFS からデータをロードします。ワイルドカードに一致する二組のファイルを選び、二つのテーブルに分けてロードします。

```sql
LOAD LABEL example_db.label2
(
    DATA INFILE("hdfs://hdfs_host:hdfs_port/input/file-10*")
    INTO TABLE `my_table1`
    PARTITION (p1)
    COLUMNS TERMINATED BY ","
    (k1, tmp_k2, tmp_k3)
    SET (
        k2 = tmp_k2 + 1,
        k3 = tmp_k3 + 1
    )
    DATA INFILE("hdfs://hdfs_host:hdfs_port/input/file-20*")
    INTO TABLE `my_table2`
    COLUMNS TERMINATED BY ","
    (k1, k2, k3)
)
WITH BROKER hdfs
(
    "username"="hdfs_user",
    "password"="hdfs_password"
);
```

ワイルドカードで指定した二組のファイル `file-10*` と `file-20*` を、二つのテーブル `my_table1` と `my_table2` にそれぞれロードします。`my_table1` ではパーティション `p1` がロード先となり、ソースファイルの二列目と三列目の値を 1 ずつ増やしてからロードします。
