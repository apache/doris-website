---
{
    "title": "Unique Key モデルの並行更新制御",
    "language": "ja",
    "description": "Apache Doris が MVCC と Sequence 列を使って Unique Key テーブルへの書き込み順序を制御する仕組みと、UPDATE 文の並行実行で更新が失われるのを防ぐ方法を説明します。"
}
---

<!-- Knowledge type: Feature description + Procedure -->
<!-- Applicable scenarios: High-concurrency data ingestion / Out-of-order updates on the Unique Key model / UPDATE transaction control -->

Doris の Unique Key モデルには、並行更新を制御する仕組みが備わっています。主に次の三つの典型的なケースに対応します。

| 利用シナリオ | 課題 | Doris での対処方法 |
| --- | --- | --- |
| 同じ主キーを持つデータを複数回インポートする | 並行インポート時に、最終的にどのレコードが有効になるかを判断する必要がある | MVCC（マルチバージョン同時実行制御）で、バージョン番号に基づいて上書き順序を決める |
| マルチスレッド同期でデータが順不同に到着する | 古いデータが後から到着し、新しいデータを誤って上書きする | Sequence 列を使ってユーザーが置換順序を指定する。Sequence 値が大きい行が優先される |
| 同じテーブルで UPDATE を並行実行する | 二つの文が互いの更新結果を上書きする可能性がある | 同じキーを更新する可能性がある文は一つずつ実行する |

以降のセクションでは、これらの仕組みの動作原理と使い方を説明します。

## MVCC によるマルチバージョン同時実行制御 {#mvcc-multi-version-concurrency-control}

<!-- Knowledge type: Concept description -->

Doris はマルチバージョン同時実行制御（MVCC）を使って並行更新を管理します。

- データの書き込み操作ごとに書き込みトランザクションが割り当てられます。このトランザクションによって書き込みの原子性が保証され、書き込みは全体として成功するか、全体として失敗します。
- 書き込みトランザクションがコミットされると、システムがバージョン番号を割り当てます。
- Unique Key テーブルにデータを複数回インポートする際、主キーが重複していれば、Doris はバージョン番号に基づいて上書き順序を決めます。**バージョン番号が高いデータが、バージョン番号が低いデータを上書きします**。

## UPDATE の並行実行制御 {#update-concurrency-control}

同じテーブルに対して複数の `UPDATE` 文を並行実行できます。各文は更新対象の行を読み取り、新しい値を書き込みます。

二つの文が `v` の同じ値を読み取り、どちらも `SET v = v + 1` を適用すると、最終的な増加量が一にとどまる場合があります。同じ主キーを更新する可能性がある場合は、最初の更新結果が参照可能になってから次の文を実行してください。

## Sequence 列 {#sequence-column}

<!-- Knowledge type: Feature description -->
<!-- Applicable scenarios: Multi-threaded concurrent synchronization / Out-of-order data ingestion -->

### Sequence 列が必要な理由 {#why-you-need-a-sequence-column}

Unique モデルは主に、主キーの一意性が必要なケース向けに設計されており、主キーの一意性を保証できます。ただし、次のような場合は、インポート時のバージョン番号だけでは不十分です。

- 複数のスレッドで並行して Doris にデータを同期すると、異なるスレッドからのデータが順不同に到着することがあります。
- 古いデータが後から到着し、新しいデータを誤って上書きすることがあります。
- 同じ主キーを持つデータを同じバッチ内、または別々のバッチでインポートすると、置換順序が保証されず、最終結果が不定になります。

この問題に対処するため、Doris ではインポート時に **Sequence 列**を指定できます。キー列の値が同じ行は、Sequence 列の値に基づいて置換されます。**値が大きい行が値の小さい行を置き換えます**。逆の場合は既存の行が保持されます。これにより、ユーザーが置換順序を指定できます。

実装上、Doris は隠し列 `__DORIS_SEQUENCE_COL__` を追加します。この列の型はテーブル作成時にユーザーが指定し、値はインポート時に決まります。Doris はこの値を使って、キー列の値が同じ行のうちどの行を採用するかを決めます。

:::caution 注意
現在、Sequence 列に対応しているのは Unique モデルだけです。
:::

### Sequence 列を有効にする {#enabling-the-sequence-column}

次の方法で有効化や確認ができます。

| シナリオ | 操作 |
| --- | --- |
| 新規テーブルで有効にする | `function_column.sequence_col` または `function_column.sequence_type` を `PROPERTIES` に指定して `CREATE TABLE` 文を実行する |
| 既存のテーブルで有効にする | `ALTER TABLE example_db.my_table ENABLE FEATURE "SEQUENCE_LOAD" WITH PROPERTIES ("function_column.sequence_type" = "Date")` を実行する |
| 有効かどうかを確認する | `SET show_hidden_columns=true` を実行し、続けて `desc tablename` を実行する。出力に `__DORIS_SEQUENCE_COL__` が含まれていれば有効になっている |

二つのプロパティには、次の違いがあります。

| プロパティ | 意味 | 対応する列がスキーマに必要か |
| --- | --- | --- |
| `function_column.sequence_col` | Sequence 列をテーブル内の既存の列にマッピングする | 必要 |
| `function_column.sequence_type` | Sequence 列の型だけを指定し、値は隠し列に格納する | 不要 |

サポートされる列の型は、整数型、`DATE`、`DATETIME`、`TIMESTAMP_NS` です。**テーブルの作成後は列の型を変更できません。**

### 使用例 {#usage-example}

次の例では、Stream Load を使って一連の手順を示します。

#### 1. Sequence 列に対応するテーブルを作成する {#1-create-a-table-that-supports-the-sequence-column}

Unique モデルのテーブル `test_table` を作成し、Sequence 列をテーブル内の `modify_date` 列にマッピングします。

```sql
CREATE TABLE test.test_table
(
    user_id bigint,
    date date,
    group_id bigint,
    modify_date date,
    keyword VARCHAR(128)
)
UNIQUE KEY(user_id, date, group_id)
DISTRIBUTED BY HASH (user_id) BUCKETS 32
PROPERTIES(
    "function_column.sequence_col" = 'modify_date',
    "replication_num" = "1",
    "in_memory" = "false"
);
```

作成されたテーブルのスキーマは次のとおりです。

```sql
MySQL>  desc test_table;
+-------------+--------------+------+-------+---------+---------+
| Field       | Type         | Null | Key   | Default | Extra   |
+-------------+--------------+------+-------+---------+---------+
| user_id     | BIGINT       | No   | true  | NULL    |         |
| date        | DATE         | No   | true  | NULL    |         |
| group_id    | BIGINT       | No   | true  | NULL    |         |
| modify_date | DATE         | No   | false | NULL    | REPLACE |
| keyword     | VARCHAR(128) | No   | false | NULL    | REPLACE |
+-------------+--------------+------+-------+---------+---------+
```

この列をテーブルのスキーマに表示させたくない場合は、`function_column.sequence_type` で型を指定します。

```sql
PROPERTIES (
    "function_column.sequence_type" = 'Date'
);
```

#### 2. データをインポートして Sequence 列の動作を確認する {#2-import-data-and-verify-the-sequence-behavior}

列をマッピングする方式（`function_column.sequence_col`）では、インポートコマンドに追加のパラメーターは不要です。Stream Load で次のデータをインポートします。

```Plain
1	2020-02-22	1	2020-02-21	a
1	2020-02-22	1	2020-02-22	b
1	2020-02-22	1	2020-03-05	c
1	2020-02-22	1	2020-02-26	d
1	2020-02-22	1	2020-02-23	e
1	2020-02-22	1	2020-02-24	b
```

Stream Load のコマンドは次のとおりです。

```shell
curl --location-trusted -u root: -T testData http://host:port/api/test/test_table/_stream_load
```

クエリ結果は次のとおりです。

```sql
MySQL> select * from test_table;
+---------+------------+----------+-------------+---------+
| user_id | date       | group_id | modify_date | keyword |
+---------+------------+----------+-------------+---------+
|       1 | 2020-02-22 |        1 | 2020-03-05  | c       |
+---------+------------+----------+-------------+---------+
```

`2020-03-05` が Sequence 列（`modify_date`）の最大値なので、最終的に `keyword` 列には `c` が残ります。

#### 3. インポート方式ごとに Sequence 列を指定する {#3-specifying-the-sequence-column-in-different-import-methods}

テーブルで `function_column.sequence_type` を使用する場合、Sequence 列は隠し列です。データロード時に入力フィールドをこの列にマッピングする必要があります。以下の例では、上で作成した `test_table`（Sequence 列のマッピング先は `modify_date`）とは**別のテーブル**を使います。

```sql
CREATE DATABASE IF NOT EXISTS test;
CREATE TABLE test.test_sequence_hidden
(
    k1 BIGINT NOT NULL,
    k2 DATE NOT NULL,
    v1 BIGINT,
    v2 VARCHAR(128)
)
UNIQUE KEY(k1, k2)
DISTRIBUTED BY HASH(k1) BUCKETS 1
PROPERTIES (
    "function_column.sequence_type" = "DATE",
    "replication_num" = "1"
);
```

次のタブ区切りの行を含む `sequence_data.tsv` を用意します。四番目の入力フィールド `source_sequence` は隠し Sequence 列に値を渡すためのもので、テーブル上に表示される列には含まれません。

```text
1	2020-02-22	1	2020-02-22	a
1	2020-02-22	1	2020-03-23	w
```

**Stream Load**

ファイル内の順序に従って入力フィールドをマッピングし、リクエストヘッダーで Sequence フィールドを指定します。

```shell
curl --location-trusted -u root: \
    -H "columns: k1,k2,v1,source_sequence,v2" \
    -H "function_column.sequence_col: source_sequence" \
    -T sequence_data.tsv http://host:port/api/test/test_sequence_hidden/_stream_load
```

**Broker Load**

同じファイルを HDFS にアップロードし、以下のパスと Broker の認証情報を実際の値に置き換えます。タブを区切り文字として使い、フィールドの順序をそろえたうえで、四番目の入力フィールドを `ORDER BY source_sequence` で指定します。

```sql
LOAD LABEL test.sequence_hidden_broker
(
    DATA INFILE("hdfs://host:port/user/data/sequence_data.tsv")
    INTO TABLE `test_sequence_hidden`
    COLUMNS TERMINATED BY "\t"
    (k1,k2,v1,source_sequence,v2)
    ORDER BY source_sequence
)
WITH BROKER 'broker'
(
    "username" = "user",
    "password" = "pass"
)
PROPERTIES ("timeout" = "3600");
```

**Routine Load**

使用する Kafka ブローカーとトピックを指定してジョブを作成し、上の各行をタブ区切りの Kafka メッセージとして個別に送信します。

```sql
CREATE ROUTINE LOAD test.sequence_hidden_routine ON test_sequence_hidden
    COLUMNS TERMINATED BY "\t",
    COLUMNS(k1,k2,v1,source_sequence,v2),
    ORDER BY source_sequence
    PROPERTIES
    (
        "desired_concurrent_number" = "1",
        "format" = "csv"
    )
    FROM KAFKA
    (
        "kafka_broker_list" = "broker1:9092",
        "kafka_topic" = "my_topic"
    );
```

データロードが成功してデータが参照可能になると、Sequence 値が大きい方（`2020-03-23`）の行が残ります。この行の `v2` は `w` です。以降の `modify_date` の例では、引き続き元の `test_table` とその列マッピングを使用します。

#### 4. 置換順序が保証されることを確認する {#4-verify-the-replacement-order-guarantee}

前の例に続けて、次のデータをインポートします。Sequence 値はいずれも既存の最大値 `2020-03-05` より小さくなっています。

```Plain
1	2020-02-22	1	2020-02-22	a
1	2020-02-22	1	2020-02-23	b
```

クエリ結果は次のとおりです。

```sql
MySQL [test]> select * from test_table;
+---------+------------+----------+-------------+---------+
| user_id | date       | group_id | modify_date | keyword |
+---------+------------+----------+-------------+---------+
|       1 | 2020-02-22 |        1 | 2020-03-05  | c       |
+---------+------------+----------+-------------+---------+
```

今回インポートしたデータの Sequence 値はすべて既存の最大値 `2020-03-05` より小さいため、結果は同じです。

次に、Sequence 値がより大きいデータをインポートします。

```Plain
1	2020-02-22	1	2020-02-22	a
1	2020-02-22	1	2020-03-23	w
```

クエリ結果は次のとおりです。

```sql
MySQL [test]> select * from test_table;
+---------+------------+----------+-------------+---------+
| user_id | date       | group_id | modify_date | keyword |
+---------+------------+----------+-------------+---------+
|       1 | 2020-02-22 |        1 | 2020-03-23  | w       |
+---------+------------+----------+-------------+---------+
```

新たにインポートしたデータの Sequence 値 `2020-03-23` は既存の最大値 `2020-03-05` より大きいため、元のデータが置き換えられます。

**結論**　Doris はインポート時にすべてのバッチの Sequence 列の値を比較し、**値が最も大きいレコードをテーブルに書き込みます**。

### 使用上の注意 {#usage-notes}

<!-- Knowledge type: Caveats -->

1. **Sequence の要件はテーブル定義によって異なります**。`function_column.sequence_col` を使用する場合は、通常の列と同じ規則で、マッピング先の通常列にデータをロードします。データロード時に Sequence のマッピング用パラメーターを追加する必要はありません。`function_column.sequence_type` を使用する場合は、上の例に従って Stream Load または Broker Load の入力列のマッピングを設定します。対象列リストを明示して行全体を挿入する `INSERT` では、マッピング先の通常列を含めます。ただし、その列のデフォルト値が `CURRENT_TIMESTAMP` の場合は省略できます。マッピング先の通常列がない場合は、隠し列 `__DORIS_SEQUENCE_COL__` を含めます。対象列リストを省略した `INSERT` には、マッピング先の通常列がすでに含まれています。部分列更新については、後述の項目 3 を参照してください。必須の Sequence 入力がない場合は、次のエラーが発生します。

    ```Plain
    Table test_tbl has sequence column, need to specify the sequence column
    ```

2. **Sequence 列の制約チェックを無効にする**。テーブルのレプリケーションや内部データ移行などでは、セッション変数を使って `INSERT` 文で Sequence 列を必須とするチェックを無効にできます。

    ```sql
    set require_sequence_in_insert = false;
    ```

3. **部分列更新との互換性**。バージョン 2.0 以降、Doris の Unique Key テーブルの Merge-on-Write 実装は部分列更新をサポートしています。部分列更新でデータをインポートする場合、更新のたびに一部の列だけを更新できるため、**Sequence 列は必須ではありません**。

    - インポートジョブに Sequence 列が含まれている場合は、従来どおりに処理されます。
    - インポートジョブに Sequence 列が含まれていない場合、Doris は対応する既存データの Sequence 列の値を、更新後の行の Sequence 列の値として使います。
    - 既存データに同じキーを持つレコードがない場合、Doris は自動的に `null` またはデフォルト値を補います。

4. **並行インポート時のデータ整合性の保証**。インポートが並行して行われる場合、Doris は MVCC を使ってデータの整合性を保証します。二つのインポートバッチがどちらも同じキーを対象とし、それぞれ異なる列を更新する場合、バージョン番号の低いインポートジョブが成功した後に、バージョン番号の高いインポートジョブが不足している値を補います。その際、先に成功したジョブが同じキーに対して書き込んだ行を使います。
