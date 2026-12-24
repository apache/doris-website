---
{
    "title": "VARIANT",
    "language": "ja",
    "description": "Doris の VARIANT 列に CSV と JSON のデータをロードする方法を説明します。テーブルの作成、Stream Load コマンドの実行、型推論結果の確認まで、手順を順に紹介します。",
    "keywords": [
        "Doris VARIANT のデータロード",
        "CSV を VARIANT にロード",
        "JSON を VARIANT にロード",
        "半構造化データ",
        "Stream Load JSON",
        "ストレージ形式 V3",
        "describe_extend_variant_column",
        "VARIANT の型推論"
    ]
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Semi-structured data load / VARIANT table initialization -->

このドキュメントでは、CSV または JSON のデータを Doris の `VARIANT` 列にロードする方法を説明します。テーブルの作成からデータロード、結果の確認までの一連の手順を扱います。

## 対象読者と事前に参照するドキュメント {#target-audience-and-prerequisite-reading}

目的に応じて、次のドキュメントを参照してください。

| 目的 | 推奨ドキュメント |
| --- | --- |
| CSV / JSON のデータをすぐにロードしたい | このドキュメントの続きを読む |
| デフォルトモード、Sparse、DOC モード、スキーマテンプレートから選びたい | [VARIANT の使用方法と設定ガイド](../../../sql-manual/basic-element/sql-data-types/semi-structured/variant-workload-guide.md) |
| VARIANT のクエリ構文、インデックス、制限事項、設定の詳細を確認したい | [VARIANT](../../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md) |

## 制限事項 {#limitations}

- 以下の例では、**CSV** ファイルと **JSON** ファイルをロードします。データロードジョブでは、`VARIANT` 列にロードする文字列フィールドはすべて JSON として解析されます。そのため、Parquet の `STRING` 列のようにソース列が文字列型であれば、ほかの形式でも同様にロードできます。Arrow 形式では `VARIANT` 列にデータをロードできません。

## ロード時の値の扱い {#how-loaded-values-are-handled}

- **`NOT NULL` 列**では、VARIANT の値が SQL `NULL` の行は除外されます。解析に失敗して値が SQL `NULL` になった行も除外の対象です。除外された行は `max_filter_ratio`（デフォルト値は `0`）の判定に含まれるため、デフォルト設定では行が除外されるとデータロードジョブが失敗します。
- **INSERT の場合**、`INSERT` は文字列を解析しません。`INSERT INTO t VALUES (1, '{"a": 1}')` は、VARIANT 型の文字列 `{"a": 1}` を格納します。`INSERT INTO ... SELECT` で `s3()` や `hdfs()` から読み込む場合も同様です。オブジェクトとして格納するには、`PARSE_TO_VARIANT` を使用してください。

値は格納時に正規化されます。配列の外にあるオブジェクトのメンバーのうち、値が `null`、`{}`、`[]` のいずれかであるものは削除されます。同じ値をクエリで計算した場合は、すべてのメンバーが保持されます。

```sql
CREATE TABLE variant_norm (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO variant_norm VALUES (1, PARSE_TO_VARIANT('{"a": null, "b": {}, "c": [], "d": 1}'));

SELECT PARSE_TO_VARIANT('{"a": null, "b": {}, "c": [], "d": 1}') AS computed;
SELECT v AS stored, v['a'] IS NULL AS a_is_null FROM variant_norm;
```

```text
+--------------------------------+
| computed                       |
+--------------------------------+
| {"a":null,"b":{},"c":[],"d":1} |
+--------------------------------+

+---------+-----------+
| stored  | a_is_null |
+---------+-----------+
| {"d":1} |         1 |
+---------+-----------+
```

解析エラーやその他の正規化ルールについては、[解析エラー](../../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#parse-errors)と[格納時に保持される値](../../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#what-storage-keeps)を参照してください。

## 推奨ストレージ形式（V3） {#storage-format-recommendation-v3}

<!-- Knowledge type: Architecture selection decision -->

新規に作成する `VARIANT` テーブルでは、特にフィールド数の多い JSON を扱う場合、別の形式を選ぶ明確な理由がない限り、**ストレージ形式 V3** を使用してください。設計の背景については、[ストレージ形式 V3](../../../table-design/storage-format.md)を参照してください。

テーブルの作成時に、`PROPERTIES` で明示的に有効にします。

```sql
CREATE TABLE table_v3 (
    id BIGINT,
    data VARIANT
)
DISTRIBUTED BY HASH(id) BUCKETS 32
PROPERTIES (
    "storage_format" = "V3"
);
```

## CSV 形式のデータロード {#loading-csv-format}

### 手順 1. データの準備 {#step-1-prepare-the-data}

次の内容で、`test_variant.csv` という名前の CSV ファイルを作成します。

```SQL
14186154924|PushEvent|{"avatar_url":"https://avatars.githubusercontent.com/u/282080?","display_login":"brianchandotcom","gravatar_id":"","id":282080,"login":"brianchandotcom","url":"https://api.github.com/users/brianchandotcom"}|{"id":1920851,"name":"brianchandotcom/liferay-portal","url":"https://api.github.com/repos/brianchandotcom/liferay-portal"}|{"before":"abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits":[""],"distinct_size":4,"head":"91edd3c8c98c214155191feb852831ec535580ba","push_id":6027092734,"ref":"refs/heads/master","size":4}|1|2020-11-14 02:00:00
```

### 手順 2. データベースでのテーブル作成 {#step-2-create-the-table-in-the-database}

次の SQL 文を実行してテーブルを作成します。

```SQL
CREATE TABLE IF NOT EXISTS testdb.test_variant (
    id BIGINT NOT NULL,
    type VARCHAR(30) NULL,
    actor VARIANT NULL,
    repo VARIANT NULL,
    payload VARIANT NULL,
    public BOOLEAN NULL,
    created_at DATETIME NULL,
    INDEX idx_payload (`payload`) USING INVERTED PROPERTIES("parser" = "english") COMMENT 'inverted index for payload'
)
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(id) BUCKETS 10
properties("replication_num" = "1");
```

### 手順 3. データロード {#step-3-load-the-data}

ここでは Stream Load を例に、次のコマンドでデータをロードします。

```SQL
curl --location-trusted -u root:  -T test_variant.csv -H "column_separator:|" http://127.0.0.1:8030/api/testdb/test_variant/_stream_load
```

次は、データロードが成功したときのレスポンス例です。

```SQL
{
    "TxnId": 12,
    "Label": "96cd6250-9c78-4a9f-b8b3-2b7cef0dd606",
    "Comment": "",
    "TwoPhaseCommit": "false",
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 1,
    "NumberLoadedRows": 1,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 660,
    "LoadTimeMs": 213,
    "BeginTxnTimeMs": 0,
    "StreamLoadPutTimeMs": 6,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 183,
    "ReceiveDataTimeMs": 14,
    "CommitAndPublishTimeMs": 20
}
```

### 手順 4. ロードしたデータの確認 {#step-4-verify-the-loaded-data}

次の SQL クエリを実行し、データが書き込まれたことを確認します。

```SQL
mysql> select * from testdb.test_variant\G
*************************** 1. row ***************************
        id: 14186154924
      type: PushEvent
     actor: {"avatar_url":"https://avatars.githubusercontent.com/u/282080?","display_login":"brianchandotcom","gravatar_id":"","id":282080,"login":"brianchandotcom","url":"https://api.github.com/users/brianchandotcom"}
      repo: {"id":1920851,"name":"brianchandotcom/liferay-portal","url":"https://api.github.com/repos/brianchandotcom/liferay-portal"}
   payload: {"before":"abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits":[""],"distinct_size":4,"head":"91edd3c8c98c214155191feb852831ec535580ba","push_id":6027092734,"ref":"refs/heads/master","size":4}
    public: 1
created_at: 2020-11-14 02:00:00
```

## JSON 形式のデータロード {#loading-json-format}

### 手順 1. データの準備 {#step-1-prepare-the-data-1}

次の内容で、`test_variant.json` という名前の JSON ファイルを作成します。

```SQL
{"id": "14186154924","type": "PushEvent","actor": {"id": 282080,"login":"brianchandotcom","display_login": "brianchandotcom","gravatar_id": "","url": "https://api.github.com/users/brianchandotcom","avatar_url": "https://avatars.githubusercontent.com/u/282080?"},"repo": {"id": 1920851,"name": "brianchandotcom/liferay-portal","url": "https://api.github.com/repos/brianchandotcom/liferay-portal"},"payload": {"push_id": 6027092734,"size": 4,"distinct_size": 4,"ref": "refs/heads/master","head": "91edd3c8c98c214155191feb852831ec535580ba","before": "abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits": [""]},"public": true,"created_at": "2020-11-13T18:00:00Z"}
```

### 手順 2. データベースでのテーブル作成 {#step-2-create-the-table-in-the-database-1}

次の SQL 文を実行してテーブルを作成します。

```SQL
CREATE TABLE IF NOT EXISTS testdb.test_variant (
    id BIGINT NOT NULL,
    type VARCHAR(30) NULL,
    actor VARIANT NULL,
    repo VARIANT NULL,
    payload VARIANT NULL,
    public BOOLEAN NULL,
    created_at DATETIME NULL,
    INDEX idx_payload (`payload`) USING INVERTED PROPERTIES("parser" = "english") COMMENT 'inverted index for payload'
)
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(id) BUCKETS 10;
```

### 手順 3. データロード {#step-3-load-the-data-1}

ここでは Stream Load を例に、次のコマンドでデータをロードします。

```SQL
curl --location-trusted -u root:  -T test_variant.json -H "format:json"  http://127.0.0.1:8030/api/testdb/test_variant/_stream_load
```

次は、データロードが成功したときのレスポンス例です。

```SQL
{
    "TxnId": 12,
    "Label": "96cd6250-9c78-4a9f-b8b3-2b7cef0dd606",
    "Comment": "",
    "TwoPhaseCommit": "false",
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 1,
    "NumberLoadedRows": 1,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 660,
    "LoadTimeMs": 213,
    "BeginTxnTimeMs": 0,
    "StreamLoadPutTimeMs": 6,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 183,
    "ReceiveDataTimeMs": 14,
    "CommitAndPublishTimeMs": 20
}
```

### 手順 4. ロードしたデータの確認 {#step-4-verify-the-loaded-data-1}

次の SQL クエリを実行し、データが書き込まれたことを確認します。

```SQL
mysql> select * from testdb.test_variant\G
*************************** 1. row ***************************
        id: 14186154924
      type: PushEvent
     actor: {"avatar_url":"https://avatars.githubusercontent.com/u/282080?","display_login":"brianchandotcom","gravatar_id":"","id":282080,"login":"brianchandotcom","url":"https://api.github.com/users/brianchandotcom"}
      repo: {"id":1920851,"name":"brianchandotcom/liferay-portal","url":"https://api.github.com/repos/brianchandotcom/liferay-portal"}
   payload: {"before":"abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits":[""],"distinct_size":4,"head":"91edd3c8c98c214155191feb852831ec535580ba","push_id":6027092734,"ref":"refs/heads/master","size":4}
    public: 1
created_at: 2020-11-14 02:00:00
```

### 手順 5. 型推論結果の確認 {#step-5-verify-type-inference}

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: VARIANT subcolumn type confirmation / schema exploration -->

デフォルトでは、`DESC` に表示されるのは最上位の VARIANT 列のみで、内部のサブ列は展開されません。

```sql
mysql> desc test_variant;
+------------+---------------------------+------+-------+---------+-------+
| Field      | Type                      | Null | Key   | Default | Extra |
+------------+---------------------------+------+-------+---------+-------+
| id         | bigint                    | No   | true  | NULL    |       |
| type       | varchar(30)               | Yes  | false | NULL    | NONE  |
| actor      | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| repo       | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| payload    | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| public     | boolean                   | Yes  | false | NULL    | NONE  |
| created_at | datetime                  | Yes  | false | NULL    | NONE  |
+------------+---------------------------+------+-------+---------+-------+
7 rows in set
```

VARIANT 型の表記には列のプロパティが列挙されますが、ここでは `variant<PROPERTIES (...)>` と略記しています。

`describe_extend_variant_column` を有効にすると、VARIANT 列から推論されたサブ列の型を確認できます。

```sql
mysql> set describe_extend_variant_column = true;
Query OK, 0 rows affected (0.00 sec)

mysql> desc test_variant;
+-----------------------+---------------------------+------+-------+---------+-------+
| Field                 | Type                      | Null | Key   | Default | Extra |
+-----------------------+---------------------------+------+-------+---------+-------+
| id                    | bigint                    | No   | true  | NULL    |       |
| type                  | varchar(30)               | Yes  | false | NULL    | NONE  |
| actor                 | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| repo                  | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| payload               | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| public                | boolean                   | Yes  | false | NULL    | NONE  |
| created_at            | datetime                  | Yes  | false | NULL    | NONE  |
| actor.avatar_url      | text                      | Yes  | false | NULL    | NONE  |
| actor.display_login   | text                      | Yes  | false | NULL    | NONE  |
| actor.gravatar_id     | text                      | Yes  | false | NULL    | NONE  |
| actor.id              | bigint                    | Yes  | false | NULL    | NONE  |
| actor.login           | text                      | Yes  | false | NULL    | NONE  |
| actor.url             | text                      | Yes  | false | NULL    | NONE  |
| payload.before        | text                      | Yes  | false | NULL    | NONE  |
| payload.commits       | array<text>               | Yes  | false | NULL    | NONE  |
| payload.distinct_size | bigint                    | Yes  | false | NULL    | NONE  |
| payload.head          | text                      | Yes  | false | NULL    | NONE  |
| payload.push_id       | bigint                    | Yes  | false | NULL    | NONE  |
| payload.ref           | text                      | Yes  | false | NULL    | NONE  |
| payload.size          | bigint                    | Yes  | false | NULL    | NONE  |
| repo.id               | bigint                    | Yes  | false | NULL    | NONE  |
| repo.name             | text                      | Yes  | false | NULL    | NONE  |
| repo.url              | text                      | Yes  | false | NULL    | NONE  |
+-----------------------+---------------------------+------+-------+---------+-------+
23 rows in set
```

推論結果はパーティションごとに表示することもできます。

```sql
DESCRIBE ${table_name} PARTITION ($partition_name);
```

## よくある質問 {#faq}

### Q1. VARIANT 列へのデータロードはどのデータ形式に対応していますか？ {#q1-which-data-formats-does-variant-support-for-loading}

ファイル形式を問わず、データロードジョブで `VARIANT` 列にロードする文字列フィールドはすべて JSON として解析されます。このドキュメントの例では **CSV** と **JSON** を使用しています。`INSERT` を使う場合は、テーブル関数から読み込む `INSERT INTO ... SELECT` も含め、文字列の値を `PARSE_TO_VARIANT` の引数として渡してください。

### Q2. ストレージ形式 V3 が必要なのはどのような場合ですか？ {#q2-when-is-storage-format-v3-required}

新規に作成する `VARIANT` テーブルでは、特に多数のフィールドを持つ JSON を扱う場合、ストレージ形式 V3 を使用してください。以前のストレージ形式は、使用する明確な理由がある場合を除き、推奨されません。

### Q3. VARIANT から推論されたサブ列が `DESC` に表示されないのはなぜですか？ {#q3-why-does-desc-not-show-the-subcolumns-inferred-from-variant}

デフォルトでは、`DESC` は最上位の VARIANT 列だけを表示します。まず、次のコマンドを実行します。

```sql
SET describe_extend_variant_column = true;
```

その後、`DESC` を再度実行すると、推論されたすべてのサブ列とその型が表示されます。`DESCRIBE ${table_name} PARTITION ($partition_name)` を使うと、パーティションごとに確認することもできます。

### Q4. CSV と JSON のデータロードで、テーブル作成文はどう異なりますか？ {#q4-how-do-the-table-creation-statements-differ-between-the-csv-and-json-loading-methods}

テーブル作成文は基本的に同じです。唯一の違いは、CSV の例で `"replication_num" = "1"` を明示していることです。データロード時の違いは、Stream Load コマンドのヘッダーにあります。

| 形式 | 指定するヘッダー |
| --- | --- |
| CSV | `-H "column_separator:\|"` |
| JSON | `-H "format:json"` |

### Q5. Stream Load が成功したかどうかは、どう確認しますか？ {#q5-how-do-you-confirm-whether-a-stream-load-succeeded}

レスポンスの JSON に含まれる `Status` フィールドを確認します。

- `Status` が `Success` なら、データロードは成功です。
- `NumberLoadedRows` と `NumberTotalRows` は同じ値で、`NumberFilteredRows` は `0` である必要があります。

### Q6. `INSERT` で JSON テキストが文字列として格納されるのはなぜですか？ {#q6-why-does-insert-store-my-json-text-as-a-string}

`INSERT` は `CAST(string AS VARIANT)` で文字列を VARIANT に変換します。この変換では、文字列は解析されず、そのまま保持されます。Stream Load などのデータロードジョブでは JSON テキストが解析されます。`INSERT` で解析するには、テキストを `PARSE_TO_VARIANT` の引数として渡してください。

```sql
INSERT INTO testdb.test_variant (id, actor)
VALUES (1, PARSE_TO_VARIANT('{"id": 282080, "login": "brianchandotcom"}'));
```
