---
{
    "title": "Azure Storage",
    "language": "ja",
    "description": "Azure Blob Storage から Apache Doris にデータを一括で、順序どおりに、または一度だけ取り込むための S3 Load、S3 TVF、Streaming Job を比較します。",
    "keywords": [
        "Azure Storage インポート",
        "Doris Azure Blob",
        "S3 Load Azure",
        "TVF Azure",
        "Doris データインポート",
        "s3_client_http_scheme",
        "Azure Blob インポート Doris"
    ]
}
---

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenario: Importing data from Azure Storage into Apache Doris -->

Apache Doris は、Azure Blob Storage 上のファイルからデータロードを実行できます。ファイルの到着パターン、データ量、レイテンシーの要件に応じて方式を選択してください。

## 方式の選択 {#method-selection}

| インポート方式 | 実行モード | 適用シナリオ | 参考ドキュメント |
|----------|----------|----------|----------|
| S3 Load | 非同期 | 大量のデータをインポートする場合、バックグラウンドでのスケジューリングが必要な場合 | [Broker Load マニュアル](../import-way/broker-load-manual.md) |
| TVF（テーブル値関数） | 同期 | アドホッククエリ、小規模なバッチでのデータインポート、簡易検証 |  |
| Streaming Job | 非同期バッチ | 新しい Blob を名前順に取り込む場合、またはあらかじめ指定したファイル群をバックフィルする場合（Doris 4.2.0+） | [順序指定による取り込み](../import-way/streaming-job/continuous-load-azure-ordered.md) · [一度限りの取り込み](../import-way/streaming-job/continuous-load-azure-one-time.md) |

## 前提条件 {#prerequisites}

以下の S3 Load と TVF の例では、次の設定を使用します。

- **HTTPS 通信**：Azure Storage では、デフォルトで HTTPS 通信が必須です（ストレージアカウントの設定 `Secure transfer required: Enabled` に対応）。`s3_client_http_scheme = https` を Doris の `be.conf` に設定する必要があります。設定しないと正常にアクセスできません。
- **リージョンは省略可能**：Azure 互換の S3 プロトコルのプロパティでは、`s3.region` パラメーターを省略できます。
- `s3.access_key` にストレージアカウント名を、`s3.secret_key` にアカウントキーを設定します。[Azure Blob の接続設定](../../../lakehouse/storages/azure-blob.md)を参照してください。
- **エンドポイントの形式**：エンドポイントのアドレスには `<StorageAccount>.blob.core.windows.net` 形式を使用します。

:::caution 注意
BE の設定で HTTPS が有効になっていない場合、プロトコルの不一致によりインポートが失敗します。インポートを実行する前に、上記の設定を完了してください。
:::

## 方式 1：S3 Load を使用したインポート（非同期） {#method-1-import-using-s3-load-asynchronous}

S3 Load は非同期のバッチインポート方式で、Azure Storage から Doris に大量のデータをインポートするのに適しています。以下に一連の手順を示します。

### ステップ 1：データの準備 {#step-1-prepare-data}

Azure Storage 上に、以下の内容の CSV ファイル `s3load_example.csv` を作成します。

```text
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

### ステップ 2：Doris でのテーブルの作成 {#step-2-create-a-table-in-doris}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### ステップ 3：S3 Load を使用したデータのインポート {#step-3-import-data-using-s3-load}

以下の SQL を実行して S3 Load タスクを送信します。

```sql
LOAD LABEL s3_load_2022_04_01
(
    DATA INFILE("s3://your_bucket_name/s3load_example.csv")
    INTO TABLE test_s3load
    COLUMNS TERMINATED BY ","
    FORMAT AS "CSV"
    (user_id, name, age)
)
WITH S3
(
    "provider" = "AZURE",
    "s3.endpoint" = "StorageAccountA.blob.core.windows.net",
    "s3.region" = "westus3",
    "s3.access_key" = "<account-name>",
    "s3.secret_key" = "<account-key>"
)
PROPERTIES
(
    "timeout" = "3600"
);
```

主なパラメーターの説明は以下のとおりです。

| パラメーター | 説明 |
|------|------|
| `provider` | オブジェクトストレージプロバイダーを識別するため、`AZURE` に設定する必要があります |
| `s3.endpoint` | Azure Blob サービスのアドレス。形式は `<StorageAccount>.blob.core.windows.net` |
| `s3.region` | Azure では省略可能 |
| `s3.access_key` | Azure ストレージアカウント名 |
| `s3.secret_key` | Azure ストレージアカウントキー |
| `timeout` | インポートタスクのタイムアウト時間（秒） |

### ステップ 4：インポートしたデータの確認 {#step-4-verify-the-imported-data}

```sql
SELECT * FROM test_s3load;
```

期待される結果は以下のとおりです。

```text
mysql> select * from test_s3load;
+---------+-----------+------+
| user_id | name      | age  |
+---------+-----------+------+
|       5 | Ava       |   17 |
|      10 | Liam      |   64 |
|       7 | Sophia    |   32 |
|       9 | Emma      |   37 |
|       1 | Emily     |   25 |
|       4 | Alexander |   60 |
|       2 | Benjamin  |   35 |
|       3 | Olivia    |   28 |
|       6 | William   |   69 |
|       8 | James     |   64 |
+---------+-----------+------+
10 rows in set (0.04 sec)
```

## 方式 2：TVF を使用したインポート（同期） {#method-2-import-using-tvf-synchronous}

TVF（テーブル値関数）は、単一の SQL 文でデータの読み取りと書き込みを実行できる同期インポート方式です。小規模なバッチでのデータ処理やアドホックな処理に適しています。

### ステップ 1：データの準備 {#step-1-prepare-data-1}

Azure Storage 上に、以下の内容の CSV ファイル `s3load_example.csv` を作成します。

```text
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

### ステップ 2：Doris でのテーブルの作成 {#step-2-create-a-table-in-doris-1}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### ステップ 3：TVF を使用したデータのインポート {#step-3-import-data-using-tvf}

`INSERT INTO ... SELECT FROM S3(...)` を使用してデータを直接インポートします。

```sql
INSERT INTO test_s3load
SELECT * FROM S3
(
    "uri" = "s3://your_bucket_name/s3load_example.csv",
    "format" = "csv",
    "provider" = "AZURE",
    "s3.endpoint" = "StorageAccountA.blob.core.windows.net",
    "s3.region" = "westus3",
    "s3.access_key" = "<account-name>",
    "s3.secret_key" = "<account-key>",
    "column_separator" = ",",
    "csv_schema" = "user_id:int;name:string;age:int"
);
```

主なパラメーターの説明は以下のとおりです。

| パラメーター | 説明 |
|------|------|
| `uri` | Azure Storage 上のオブジェクトパス。形式は `s3://<bucket>/<object>` |
| `format` | ファイル形式。`csv`、`parquet`、`orc` など |
| `provider` | `AZURE` に設定する必要があります |
| `s3.endpoint` | Azure Blob サービスのアドレス |
| `s3.region` | Azure では省略可能 |
| `s3.access_key` / `s3.secret_key` | Azure Storage へのアクセスに使用する認証情報 |
| `column_separator` | 列の区切り文字（CSV に適用） |
| `csv_schema` | CSV の列定義。形式は `column_name:type;column_name:type` |

### ステップ 4：インポートしたデータの確認 {#step-4-verify-the-imported-data-1}

```sql
SELECT * FROM test_s3load;
```

期待される結果は以下のとおりです。

```text
mysql> select * from test_s3load;
+---------+-----------+------+
| user_id | name      | age  |
+---------+-----------+------+
|       5 | Ava       |   17 |
|      10 | Liam      |   64 |
|       7 | Sophia    |   32 |
|       9 | Emma      |   37 |
|       1 | Emily     |   25 |
|       4 | Alexander |   60 |
|       2 | Benjamin  |   35 |
|       3 | Olivia    |   28 |
|       6 | William   |   69 |
|       8 | James     |   64 |
+---------+-----------+------+
10 rows in set (0.04 sec)
```

## よくある質問 {#faq}

### Q1：S3 Load と TVF はどのように使い分ければよいですか？ {#q1-how-should-you-choose-between-s3-load-and-tvf}

- **S3 Load**：非同期で実行されます。大規模なバッチでデータを処理する場合、Label でインポートのステータスを追跡する必要がある場合、または定期タスクとしてスケジュールする場合に適しています。
- **TVF**：同期で実行されます。小規模なバッチでのデータ処理、アドホッククエリ、ファイル内容の簡易検証、または書き込み前に SELECT でデータを変換する必要がある場合に適しています。

### Q2：Azure Storage へのアクセス時にエラーが発生したり、接続に失敗したりするのはなぜですか？ {#q2-why-does-an-error-or-connection-failure-occur-when-accessing-azure-storage}

以下の点を確認してください。

1. `s3_client_http_scheme = https` が BE ノードの `be.conf` に設定されており、BE を再起動して設定を反映していること。
2. Azure Storage アカウントで `Secure transfer required` が有効になっている場合は、必ず HTTPS を使用していること。
3. `s3.endpoint` が正しい形式（`<StorageAccount>.blob.core.windows.net`）で、プロトコルのプレフィックスが付いていないこと。
4. ストレージアカウント名とアカウントキーが有効で、対象のコンテナーに対する読み取り権限があること。

### Q3：`s3.region` は必須ですか？ {#q3-is-s3region-required}

いいえ。Azure では `s3.region` を省略できます。指定してもインポート処理に影響はありません。

### Q4：URI にはどの形式を使用すればよいですか？ {#q4-what-format-should-the-uri-use}

S3 Load の `DATA INFILE` と TVF の `uri` のどちらでも、Azure Storage 上のオブジェクトにアクセスするには `s3://<bucket_name>/<object_path>` 形式を使用します。

## トラブルシューティング {#troubleshooting}

| 症状 | 考えられる原因 | 解決方法 |
|------|----------|----------|
| インポートタスクで接続エラーが発生する | BE で HTTPS が有効になっていない | `s3_client_http_scheme = https` を `be.conf` に設定し、BE を再起動します |
| 権限エラーまたは認証エラーが発生する | アカウント名やキーが誤っている、または権限が不足している | ストレージアカウント名、アカウントキー、対象のコンテナーに対する読み取り権限を確認します |
| エンドポイントの名前を解決できない | エンドポイントにプロトコルのプレフィックスが含まれている、またはスペルが誤っている | `<StorageAccount>.blob.core.windows.net` 形式を使用し、`https://` などのプレフィックスは付けないでください |
| インポートタスクがタイムアウトする | データ量が多い、またはネットワークが遅い | `timeout` の値を `PROPERTIES` で大きくします |

## 関連ドキュメント {#related-documents}

- [Broker Load マニュアル](../import-way/broker-load-manual.md)
