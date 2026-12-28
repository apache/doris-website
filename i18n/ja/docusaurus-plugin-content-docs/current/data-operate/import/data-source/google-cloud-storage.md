---
{
    "title": "Google Cloud Storage (GCS) からのデータインポート",
    "language": "ja",
    "description": "Google Cloud Storage から Doris にデータを順序どおりに取り込む場合や一度だけ取り込む場合について、S3 Load、S3 テーブル値関数、Streaming Job を比較します。",
    "keywords": [
        "Google Cloud Storage からのインポート",
        "GCS から Doris へのインポート",
        "S3 Load GCP",
        "S3 TVF GCS",
        "Doris オブジェクトストレージからのインポート",
        "GCP プロバイダー"
    ],
    "sidebar_label": "Google Cloud Storage"
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Importing data from Google Cloud Storage into Apache Doris -->

Apache Doris は、S3 互換プロトコルで GCS バケットにアクセスし、Google Cloud Storage (GCS) からファイルをインポートできます。

## インポート方式の選択 {#choosing-an-approach}

ファイルの到着パターン、データ量、レイテンシー要件に応じて、インポート方式を選択します。

| インポート方式 | 実行モード | 適した用途 | 参照先 |
|---------|---------|---------|---------|
| S3 Load | 非同期 | 大規模なバッチインポート、長時間実行されるジョブ | [Broker Load マニュアル](../import-way/broker-load-manual.md) |
| S3 TVF（テーブル関数） | 同期 | 小規模なバッチインポート、アドホッククエリ、迅速な検証 | このドキュメント |
| Streaming Job | 非同期バッチ処理 | オブジェクトの辞書順での継続的なデータロード、または対象ファイルを固定したバックフィル | [順序どおりの取り込み](../import-way/streaming-job/continuous-load-gcs-ordered.md) · [一度限りの取り込み](../import-way/streaming-job/continuous-load-gcs-one-time.md) |

方式を選ぶ際の目安は以下のとおりです。

- データ量が多い場合や、ジョブをバックグラウンドで実行する必要がある場合は、**S3 Load** を使用します。
- すぐに結果が必要な場合や、`INSERT INTO ... SELECT` と組み合わせる場合は、**S3 TVF** を使用します。
- データを継続的に取り込む場合や、バッチ単位でバックフィルを行う場合は、**Streaming Job** を使用します。以下の S3 Load と TVF の例では HMAC キーを使用します。Streaming Job のガイドでは GCP IAM を使用します。

## 前提条件 {#prerequisites}

インポートの前に、以下を準備します。

- Google Cloud Storage のバケット名（`your_bucket_name`）。
- 以下の例では、対になっている HMAC アクセスキーとシークレットキーを使用します。4.2.0 以降では、[GCP IAM](../../../lakehouse/storages/gcs.md#gcp-iam) も利用できます。認証には、アプリケーションのデフォルト認証情報（ADC）、Compute Engine インスタンスのサービス アカウント、またはサービス アカウントの権限借用を使用します。
- HMAC を使用する例で指定する GCS のエンドポイントとリージョン（例：`storage.us-west2.rep.googleapis.com` と `US-WEST2`）。
- デプロイ済みでアクセス可能な Apache Doris クラスター。

以下の例で GCP IAM を使用する場合は、`"provider" = "GCP"` を維持し、`gs://` パスを使用して、`s3.access_key` と `s3.secret_key` を削除します。`gs.credential_provider_type` には `DEFAULT` または `COMPUTE_ENGINE` を設定します。[TVF and load examples](../../../lakehouse/storages/gcs.md#quick-start) を参照してください。

## 方法 1：S3 Load によるインポート（非同期） {#method-1-import-with-s3-load-asynchronous}

S3 Load は、大量のデータを非同期でインポートする場合に適しています。パラメータの詳細と高度な使い方については、[Broker Load Manual](../import-way/broker-load-manual.md) を参照してください。

### 手順 1：データを準備する {#step-1-prepare-the-data}

CSV ファイル `s3load_example.csv` を作成し、Google Cloud Storage にアップロードします。ファイルの内容は以下のとおりです。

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

### 手順 2：Doris にテーブルを作成する {#step-2-create-a-table-in-doris}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### 手順 3：S3 Load でデータをインポートする {#step-3-import-the-data-with-s3-load}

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
    "provider" = "GCP",
    "s3.endpoint" = "storage.us-west2.rep.googleapis.com",
    "s3.region" = "US-WEST2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>"
)
PROPERTIES
(
    "timeout" = "3600"
);
```

主なパラメータは以下のとおりです。

| パラメータ | 説明 |
|------|------|
| `provider` | オブジェクトストレージのプロバイダー。この例では `GCP` を明示的に設定します |
| `s3.endpoint` | GCS に S3 互換プロトコルでアクセスするためのエンドポイント |
| `s3.region` | GCS バケットがあるリージョン |
| `s3.access_key` | GCS のアクセスキー ID |
| `s3.secret_key` | GCS のシークレットアクセスキー |
| `timeout` | インポートのタイムアウト時間（秒） |

### 手順 4：インポートしたデータを確認する {#step-4-verify-the-imported-data}

```sql
SELECT * FROM test_s3load;
```

想定される結果は以下のとおりです。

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

## 方法 2：TVF によるインポート（同期） {#method-2-import-with-tvf-synchronous}

S3 テーブル関数（TVF）は、同期インポートやアドホッククエリに適しており、`INSERT INTO ... SELECT` で直接使用できます。

### 手順 1：データを準備する {#step-1-prepare-the-data-1}

CSV ファイル `s3load_example.csv` を作成し、Google Cloud Storage にアップロードします。ファイルの内容は以下のとおりです。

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

### 手順 2：Doris にテーブルを作成する {#step-2-create-a-table-in-doris-1}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### 手順 3：TVF でデータをインポートする {#step-3-import-the-data-with-tvf}

```sql
INSERT INTO test_s3load
SELECT * FROM S3
(
    "uri" = "s3://your_bucket_name/s3load_example.csv",
    "format" = "csv",
    "provider" = "GCP",
    "s3.endpoint" = "storage.us-west2.rep.googleapis.com",
    "s3.region" = "US-WEST2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>",
    "column_separator" = ",",
    "csv_schema" = "user_id:int;name:string;age:int"
);
```

主なパラメータは以下のとおりです。

| パラメータ | 説明 |
|------|------|
| `uri` | オブジェクトストレージ上のファイルの S3 URI |
| `format` | ファイル形式。たとえば `csv`、`parquet`、`orc` など |
| `provider` | オブジェクトストレージのプロバイダー。この例では `GCP` を明示的に設定します |
| `s3.endpoint` | GCS に S3 互換プロトコルでアクセスするためのエンドポイント |
| `s3.region` | GCS バケットがあるリージョン |
| `s3.access_key` | GCS のアクセスキー ID |
| `s3.secret_key` | GCS のシークレットアクセスキー |
| `column_separator` | 列の区切り文字 |
| `csv_schema` | CSV の列定義。形式は `column_name:type;column_name:type` |

### 手順 4：インポートしたデータを確認する {#step-4-verify-the-imported-data-1}

```sql
SELECT * FROM test_s3load;
```

想定される結果は以下のとおりです。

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

<!-- Knowledge type: Troubleshooting -->

**Q1：`provider` パラメータにはどの値を指定すればよいですか？**

GCS からのデータロードでは、`"provider" = "GCP"` を明示的に指定することを推奨します。GCP ネイティブの認証プロパティを使う場合、`"provider" = "S3"` は指定できません。

**Q2：S3 Load と S3 TVF はどう使い分けますか？**

- 大量のデータをバックグラウンドで非同期にインポートする必要がある場合は、**S3 Load** を選びます。
- 少量のデータを扱い、すぐに結果が必要な場合や SQL クエリと組み合わせる場合は、**S3 TVF** を選びます。

**Q3：GCS のアクセスキーとシークレットキーはどうやって取得しますか？**

S3 互換アクセス用の HMAC キー（アクセスキー／シークレットキー）は、Google Cloud Console の **Cloud Storage > 設定 > 相互運用性** ページで作成・管理できます。

**Q4：エンドポイントとリージョンはどうやって特定しますか？**

指定するエンドポイントとリージョンは、バケットがあるリージョンによって決まります。たとえば、`US-WEST2` リージョンに対応するエンドポイントは `storage.us-west2.rep.googleapis.com` です。バケットの実際のロケーションに合わせて、これらの値を置き換えてください。

**Q5：インポートがタイムアウトで失敗した場合はどうすればよいですか？**

`timeout` パラメータの値を `PROPERTIES` で大きくしてください。単位は秒で、デフォルト値は `3600` です。ファイルが非常に大きい場合やネットワークが遅い場合は、必要に応じてタイムアウト時間を延ばしてください。
