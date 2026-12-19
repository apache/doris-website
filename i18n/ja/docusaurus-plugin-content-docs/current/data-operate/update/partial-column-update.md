---
{
    "title": "列更新",
    "language": "ja",
    "description": "Apache Doris の部分列更新ガイド。Unique Key モデルと Aggregate Key モデルで指定した列を効率よく更新する方法を、Stream Load、INSERT INTO、Flink Connector、柔軟な列更新の利用例とともに解説します。"
}
---

<!-- Knowledge type: Operations guide + Feature description -->
<!-- Use cases: Real-time field updates / Multi-source wide-table joining / Data correction -->

業務でデータを更新するときは、次のように、行の一部のフィールドだけを変更したい場合があります。

- **フィールドをリアルタイムに高頻度で更新する場合**、ユーザータグテーブルでは、広告システムやレコメンドシステムがリアルタイムで分析や判断を行えるよう、ユーザーの最新の行動を表すフィールドをリアルタイムに更新する必要があります。
- **複数のソースからワイドテーブルを作成する場合**、複数のソーステーブルのデータを主キーで結合し、一つのワイドテーブルにまとめます。各ソーステーブルが提供するのは、そのうちの一部の列だけです。
- **データを修正する場合**、バッチ処理で一部のレコードの特定のフィールド値を修正し、その他のフィールドは変更しません。

従来の `UPDATE` 文では、通常、最初に行全体を読み取ってから、行全体を書き戻します。この「読み取り・変更・書き戻し」のトランザクションは、大量の書き込みが発生すると性能が低下し、高いスループットが求められる処理には対応できません。

**Doris の部分列更新機能**を使うと、事前に行全体を読み取ることなく、データロード時に更新対象の列だけを書き込めるため、更新効率が大幅に向上します。ここでは、**Unique Key モデル**と**Aggregate Key モデル**で部分列更新を行う方法を説明します。

## 機能の概要 {#capability-overview}

<!-- Knowledge type: Capability definition -->

| データモデル | 実装方式 | 書き込み性能 | クエリ性能 | ユースケース |
| --- | --- | --- | --- | --- |
| Unique Key（Merge-on-Write） | 書き込み時に行全体を補完 | 中（IO の影響を受ける） | 高 | リアルタイム更新や、クエリ性能を重視する用途 |
| Aggregate Key（`REPLACE_IF_NOT_NULL`） | クエリ時に集約 | 高（通常のデータロードと同等） | やや低い（集約クエリの処理時間は MoW の 5～10 倍） | 書き込みスループットを重視し、クエリ性能の低下を許容できる用途 |

## Unique Key モデルでの列更新 {#column-update-on-the-unique-key-model}

<!-- Knowledge type: Operating procedure -->

Unique Key モデルへのデータロードでは、Doris は事前に行全体を読み取ることなく、一部の列のデータを直接挿入または更新できます。これにより、更新効率が大幅に向上します。

:::caution 注意

1. バージョン 2.0 では、Unique Key の Merge-on-Write 実装でのみ部分列更新がサポートされます。
2. バージョン 2.0.2 以降では、`INSERT INTO` を使って部分列更新を行えます。
3. 同期マテリアライズドビューを持つテーブルでは、部分列更新はサポートされません。
4. Schema Change を実行中のテーブルでは、部分列更新はサポートされません。

:::

### 例 {#example}

Doris に注文テーブル `order_tbl` があり、注文 ID が Key 列、注文ステータスと注文金額が Value 列であるとします。現在のデータを以下に示します。

| 注文 ID | 注文金額 | 注文ステータス |
| --- | --- | --- |
| 1 | 100 | 支払い待ち |

```sql
+----------+--------------+------------------+
| order_id | order_amount | order_status     |
+----------+--------------+------------------+
| 1        |          100 | Pending payment  |
+----------+--------------+------------------+
1 row in set (0.01 sec)
```

ユーザーが支払いボタンをクリックしたら、注文 ID が `1` の注文のステータスを `Pending shipment` に変更します。注文金額フィールドはそのままにします。

### データロードによる部分列更新 {#partial-column-updates-through-loading}

#### Stream Load / Broker Load / Routine Load {#stream-load--broker-load--routine-load}

以下の CSV ファイルを用意します。

```text
1,Pending shipment
```

データロード時に以下のヘッダーを追加します。

```text
partial_columns:true
```

`columns` パラメーターで、ロードする列を指定します（**すべての Key 列を含める必要があります**。含まれていない場合は更新できません）。以下は Stream Load の例です。

```shell
curl --location-trusted -u root: \
    -H "partial_columns:true" \
    -H "column_separator:," \
    -H "columns:order_id,order_status" \
    -T /tmp/update.csv \
    http://127.0.0.1:8030/api/db1/order_tbl/_stream_load
```

#### INSERT INTO {#insert-into}

どのデータモデルでも、`INSERT INTO` で一部の列だけを指定した場合、デフォルトでは行全体が書き込まれます。誤用を防ぐため、Merge-on-Write 実装でも `INSERT INTO` はデフォルトで行全体を UPSERT します。部分列更新を有効にするには、最初に以下のセッション変数を設定します。

```sql
SET enable_unique_key_partial_update=true;
INSERT INTO order_tbl (order_id, order_status) VALUES (1, 'Pending shipment');
```

#### Flink Connector {#flink-connector}

Flink Connector を使う場合は、以下の設定を追加します。

```text
'sink.properties.partial_columns' = 'true'
```

`sink.properties.column` で、ロードする列を指定します（**すべての Key 列を含める必要があります**。含まれていない場合は更新できません）。

### 更新結果 {#update-result}

更新後の結果を以下に示します。

```sql
+----------+--------------+-------------------+
| order_id | order_amount | order_status      |
+----------+--------------+-------------------+
| 1        |          100 | Pending shipment  |
+----------+--------------+-------------------+
1 row in set (0.01 sec)
```

### 注意事項 {#notes}

<!-- Knowledge type: Performance tuning -->

Merge-on-Write 実装では、最適なクエリ性能を確保するため、書き込み時に行全体を補完する必要があります。そのため、Merge-on-Write で部分列更新を行うと、データロードの性能がある程度低下します。

**書き込み性能を最適化するための推奨事項**

- **高性能な SSD を使用する**。NVMe SSD または高速なクラウド SSD を推奨します。行の補完では過去のデータを大量に読み取るため、読み取り IOPS と読み取りスループットが高くなります。
- **行ストアを有効にする**。行の補完時に発生する IOPS を大幅に削減でき、データロードの性能が向上します。テーブルの作成時に、以下のプロパティで有効にします。

    ```text
    "store_row_column" = "true"
    ```

**バッチ書き込みの制約**として、同じバッチの書き込みタスク（データロードタスクまたは `INSERT INTO`）では、すべての行で同じ列の組み合わせしか更新できません。異なる列を更新するには、データを複数のバッチに分割します。以下で説明する柔軟な列更新機能を使うと、この制約を解消できます。

### 柔軟な列更新 {#flexible-column-update}

<!-- Knowledge type: Feature description -->
<!-- Use cases: Real-time CDC sync / Scenarios where the updated columns differ row by row -->

従来の Doris の部分列更新では、一度のデータロードで、すべての行が同じ列の組み合わせを更新する必要がありました。**バージョン 3.1.0 以降**、Doris では**一度のデータロードで、行ごとに異なる列の組み合わせを更新**できます。

:::info Routine Load の対応バージョン
Routine Load の `unique_key_update_mode` プロパティ（`UPDATE_FLEXIBLE_COLUMNS` による柔軟な部分列更新を含む）は、Doris 4.0.4 以降の 4.0 系列と、4.1.0 以降のバージョンでサポートされます。3.x および 4.0.0–4.0.3 の Routine Load では、`unique_key_update_mode` はサポートされません（更新対象の列が固定の部分列更新には `partial_columns=true` を使用してください）。Stream Load では 3.1.0 で柔軟な列更新が導入されました。この対応は、これらの旧バージョンの Routine Load には適用されません。
:::

:::caution 注意

1. 柔軟な列更新は、Stream Load、Routine Load、および内部で Stream Load を使ってデータロードを行うツール（Doris Flink Connector など）で利用できます。
2. 柔軟な列更新を使う場合、ロードするファイルは JSON 形式でなければなりません。

:::

#### ユースケース {#use-cases}

CDC を使って別のシステムから Doris にデータをリアルタイムで同期する場合、ソースシステムが出力するレコードには、行全体のデータに代わって、主キーと更新された列だけが含まれることがあります。この場合、ある時間枠内のバッチで、行ごとに更新対象の列が異なることがあります。このようなデータを Doris にロードするには、柔軟な列更新を利用できます。

#### 使用方法 {#usage}

##### 1. 柔軟な列更新を有効にする {#1-enable-flexible-column-update}

**新規テーブル**を作成するときは、以下のプロパティを指定して Merge-on-Write を有効にし、柔軟な列更新に必要な `bitmap` 隠し列を追加します。

```text
"enable_unique_key_merge_on_write" = "true"
"enable_unique_key_skip_bitmap_column" = "true"
```

**既存テーブル**が旧バージョンの Doris で作成された Merge-on-Write テーブルである場合は、Doris をアップグレードした後、以下の文で柔軟な列更新を有効にできます。

```sql
ALTER TABLE db1.tbl1 ENABLE FEATURE "UPDATE_FLEXIBLE_COLUMNS";
```

実行後に `SHOW CREATE TABLE db1.tbl1` を実行します。結果に `"enable_unique_key_skip_bitmap_column" = "true"` が含まれていれば、機能は有効になっています。

:::tip
既存テーブルでこの方法を使う前に、対象テーブルで light-schema-change が有効になっていることを確認してください。
:::

##### 2. データロードタスクで有効にする {#2-enable-in-load-tasks}

データロード方式ごとの設定を以下に示します。

| データロード方式 | 設定項目 | 値 |
| --- | --- | --- |
| Stream Load | ヘッダー | `unique_key_update_mode:UPDATE_FLEXIBLE_COLUMNS` |
| Flink Doris Connector | シンクプロパティ | `'sink.properties.unique_key_update_mode' = 'UPDATE_FLEXIBLE_COLUMNS'` |
| Routine Load | `PROPERTIES` | `"unique_key_update_mode" = "UPDATE_FLEXIBLE_COLUMNS"` |

**Routine Load の設定例（全体）**

```sql
CREATE ROUTINE LOAD db1.job1 ON tbl1
PROPERTIES (
    "format" = "json",
    "unique_key_update_mode" = "UPDATE_FLEXIBLE_COLUMNS"
)
FROM KAFKA (
    "kafka_broker_list" = "localhost:9092",
    "kafka_topic" = "my_topic",
    "property.kafka_default_offsets" = "OFFSET_BEGINNING"
);
```

既存の Routine Load ジョブの更新モードは、`ALTER ROUTINE LOAD` でも変更できます。

```sql
-- 1. Pause the job
PAUSE ROUTINE LOAD FOR db1.job1;

-- 2. Change the update mode
ALTER ROUTINE LOAD FOR db1.job1
PROPERTIES (
    "unique_key_update_mode" = "UPDATE_FLEXIBLE_COLUMNS"
);

-- 3. Resume the job
RESUME ROUTINE LOAD FOR db1.job1;
```

:::caution Routine Load の制約

Routine Load で `UPDATE_FLEXIBLE_COLUMNS` モードを使用する場合は、以下の制約があります。

- データ形式は JSON（`"format" = "json"`）でなければなりません。
- `jsonpaths` プロパティは指定できません。
- `fuzzy_parse` オプションは有効にできません。
- `COLUMNS` 句は使用できません。

:::

#### 一連の操作例 {#full-example}

**ステップ 1　テストテーブルを作成する**

```sql
CREATE TABLE t1 (
    `k`  INT NULL,
    `v1` BIGINT NULL,
    `v2` BIGINT NULL DEFAULT "9876",
    `v3` BIGINT NOT NULL,
    `v4` BIGINT NOT NULL DEFAULT "1234",
    `v5` BIGINT NULL
) UNIQUE KEY(`k`)
DISTRIBUTED BY HASH(`k`) BUCKETS 1
PROPERTIES (
    "replication_num" = "3",
    "enable_unique_key_merge_on_write" = "true",
    "enable_unique_key_skip_bitmap_column" = "true"
);
```

**ステップ 2　テーブルの既存データを確認する**

```sql
MySQL root@127.1:d1> select * from t1;
+---+----+----+----+----+----+
| k | v1 | v2 | v3 | v4 | v5 |
+---+----+----+----+----+----+
| 0 | 0  | 0  | 0  | 0  | 0  |
| 1 | 1  | 1  | 1  | 1  | 1  |
| 2 | 2  | 2  | 2  | 2  | 2  |
| 3 | 3  | 3  | 3  | 3  | 3  |
| 4 | 4  | 4  | 4  | 4  | 4  |
| 5 | 5  | 5  | 5  | 5  | 5  |
+---+----+----+----+----+----+
```

**ステップ 3　柔軟な列更新用のデータを用意する**

行ごとに異なる列の組み合わせを更新できます。

```json
{"k": 0, "__DORIS_DELETE_SIGN__": 1}
{"k": 1, "v1": 10}
{"k": 2, "v2": 20, "v5": 25}
{"k": 3, "v3": 30}
{"k": 4, "v4": 20, "v1": 43, "v3": 99}
{"k": 5, "v5": null}
{"k": 6, "v1": 999, "v3": 777}
{"k": 2, "v4": 222}
{"k": 1, "v2": 111, "v3": 111}
```

**ステップ 4　Stream Load でデータをロードする**

```shell
curl --location-trusted -u root: \
    -H "Expect:100-continue" \
    -H "strict_mode:false" \
    -H "format:json" \
    -H "read_json_by_line:true" \
    -H "unique_key_update_mode:UPDATE_FLEXIBLE_COLUMNS" \
    -T test1.json \
    -XPUT http://<host>:<http_port>/api/d1/t1/_stream_load
```

**ステップ 5　更新結果を確認する**

```sql
MySQL root@127.1:d1> select * from t1;
+---+-----+------+-----+------+--------+
| k | v1  | v2   | v3  | v4   | v5     |
+---+-----+------+-----+------+--------+
| 1 | 10  | 111  | 111 | 1    | 1      |
| 2 | 2   | 20   | 2   | 222  | 25     |
| 3 | 3   | 3    | 30  | 3    | 3      |
| 4 | 43  | 4    | 99  | 20   | 4      |
| 5 | 5   | 5    | 5   | 5    | <null> |
| 6 | 999 | 9876 | 777 | 1234 | <null> |
+---+-----+------+-----+------+--------+
```

#### 制約と注意事項 {#restrictions-and-notes}

1. 通常の部分列更新と同様に、柔軟な列更新でも、各行に**すべての Key 列**が含まれている必要があります。この要件を満たさない行は除外され、`filter rows` にカウントされます。`filtered rows` がデータロードの `max_filter_ratio` で許容される上限を超えると、データロード全体が失敗します。除外された行はそれぞれエラーログに記録されます。
2. JSON オブジェクト内のキーと値のペアのうち、キーが対象テーブルの列名と一致するペアだけが有効です。それ以外のペアは無視されます。また、キーが `__DORIS_VERSION_COL__`、`__DORIS_ROW_STORE_COL__`、`__DORIS_SKIP_BITMAP_COL__` のペアも無視されます。
3. Variant 列を含むテーブルでは、柔軟な列更新はサポートされません。
4. 同期マテリアライズドビューを持つテーブルでは、柔軟な列更新はサポートされません。
5. 柔軟な列更新を使う場合、以下のデータロードパラメーターは**指定も有効化もできません**。
    - `merge_type`
    - `delete`
    - `fuzzy_parse`
    - `columns`
    - `jsonpaths`
    - `hidden_columns`
    - `function_column.sequence_col`
    - `sql`
    - `memtable_on_sink_node` の前倒し
    - `group_commit`
    - `where`（Stream Load ではサポートされません。Routine Load では `WHERE` 句を使用できます）

### 新規行の挿入時の動作を制御する {#behavior-control-for-newly-inserted-rows}

<!-- Knowledge type: Configuration parameter -->

セッション変数またはデータロードプロパティの `partial_update_new_key_behavior` は、部分列更新や柔軟な列更新で**新規行を挿入するときの動作**を制御します。

| 値 | 動作 |
| --- | --- |
| `ERROR` | 各行のキーがテーブルに存在する必要があります。存在しない場合、データロードは失敗します。 |
| `APPEND` | 既存行の更新と、テーブルに存在しないキーを持つ新規行の挿入の両方が可能です。 |

#### テーブルスキーマの例 {#example-table-schema}

```sql
CREATE TABLE user_profile (
    id               INT,
    name             VARCHAR(10),
    age              INT,
    city             VARCHAR(10),
    balance          DECIMAL(9, 0),
    last_access_time DATETIME
) ENGINE=OLAP
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "enable_unique_key_merge_on_write" = "true"
);
```

テーブルの既存データを以下に示します。

```sql
mysql> select * from user_profile;
+----+-------+-----+----------+---------+---------------------+
| id | name  | age | city     | balance | last_access_time    |
+----+-------+-----+----------+---------+---------------------+
|  1 | kevin |  18 | shenzhen |     400 | 2023-07-01 12:00:00 |
+----+-------+-----+----------+---------+---------------------+
```

#### シナリオ 1　`ERROR` モード（新規行を拒否） {#scenario-1-error-mode-reject-new-rows}

二行目と三行目のキー（`3` と `18`）が元のテーブルに存在しないため、この挿入は失敗します。

```sql
SET enable_unique_key_partial_update=true;
SET partial_update_new_key_behavior=ERROR;

INSERT INTO user_profile (id, balance, last_access_time) VALUES
    (1, 500, '2023-07-03 12:00:01'),
    (3, 23, '2023-07-03 12:00:02'),
    (18, 9999999, '2023-07-03 12:00:03');

-- Error:
-- (1105, "errCode = 2, detailMessage = (127.0.0.1)[INTERNAL_ERROR]tablet error:
-- [E-7003]Can't append new rows in partial update when partial_update_new_key_behavior is ERROR.
-- Row with key=[3] is not in table., host: 127.0.0.1")
```

#### シナリオ 2　`APPEND` モード（新規行を許可） {#scenario-2-append-mode-allow-new-rows}

```sql
SET enable_unique_key_partial_update=true;
SET partial_update_new_key_behavior=APPEND;

INSERT INTO user_profile (id, balance, last_access_time) VALUES
    (1, 500, '2023-07-03 12:00:01'),
    (3, 23, '2023-07-03 12:00:02'),
    (18, 9999999, '2023-07-03 12:00:03');
```

実行すると、既存の行が更新され、新たに二行が追加されます。ユーザーが指定しなかった列は、以下のように処理されます。

1. 列に**デフォルト値がある**場合は、その値が使われます。
2. デフォルト値がなく、列が **NULL を許容する**場合は、NULL が使われます。
3. いずれにも該当しない場合、挿入は失敗します。

クエリ結果を以下に示します。

```sql
mysql> select * from user_profile;
+----+-------+------+----------+---------+---------------------+
| id | name  | age  | city     | balance | last_access_time    |
+----+-------+------+----------+---------+---------------------+
|  1 | kevin |   18 | shenzhen |     500 | 2023-07-03 12:00:01 |
|  3 | NULL  | NULL | NULL     |      23 | 2023-07-03 12:00:02 |
| 18 | NULL  | NULL | NULL     | 9999999 | 2023-07-03 12:00:03 |
+----+-------+------+----------+---------+---------------------+
```

## Aggregate Key モデルでの列更新 {#column-update-on-the-aggregate-key-model}

<!-- Knowledge type: Operating procedure -->
<!-- Use cases: Sensitive to write throughput, lower query performance is acceptable -->

Aggregate テーブルは主に事前集約に使われます。集約関数を `REPLACE_IF_NOT_NULL` に設定すると、部分列更新と同等の動作も実現できます。

### テーブルを作成する {#create-the-table}

列更新が必要な各フィールドの集約関数を `REPLACE_IF_NOT_NULL` に設定します。

```sql
CREATE TABLE order_tbl (
    order_id     INT(11) NULL,
    order_amount INT(11) REPLACE_IF_NOT_NULL NULL,
    order_status VARCHAR(100) REPLACE_IF_NOT_NULL NULL
) ENGINE=OLAP
AGGREGATE KEY(order_id)
COMMENT 'OLAP'
DISTRIBUTED BY HASH(order_id) BUCKETS 1
PROPERTIES (
    "replication_allocation" = "tag.location.default: 1"
);
```

### データを書き込む {#write-data}

Stream Load、Broker Load、Routine Load、`INSERT INTO` のいずれを使う場合でも、更新対象のフィールドのデータを書き込むだけです。**追加のパラメーターは不要です。**

### 例 {#example-1}

先ほどと同じ例に対応する Stream Load コマンドを以下に示します。追加のヘッダーは不要です。

```shell
$ cat update.csv
1,Pending shipment

curl --location-trusted -u root: \
    -H "column_separator:," \
    -H "columns:order_id,order_status" \
    -T ./update.csv \
    http://127.0.0.1:8030/api/db1/order_tbl/_stream_load
```

対応する `INSERT INTO` 文を以下に示します。追加のセッション変数は不要です。

```sql
INSERT INTO order_tbl (order_id, order_status) VALUES (1, 'Pending shipment');
```

### 注意事項 {#notes-1}

- **書き込み性能**は、通常のデータロードと同等です。Aggregate Key モデルでは、書き込み時に追加処理が発生しません。
- **クエリ性能**は、クエリ時に集約を行うため低下します。一般的な集約クエリの処理時間は、Unique Key モデルの Merge-on-Write 実装に比べて **5～10 倍**になります。
- **NULL 値の制約**があります。`REPLACE_IF_NOT_NULL` 集約関数が適用されるのは NULL 以外の値だけなので、**フィールドの値を NULL に変更することはできません**。
