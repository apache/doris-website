---
{
    "title": "Amazon S3",
    "language": "ja",
    "description": "Amazon S3 から Doris へのデータロードについて、S3 Load による非同期方式と TVF による同期方式の全手順、パラメータ、使用例を説明します。",
    "keywords": [
        "Amazon S3 データロード",
        "Doris S3 Load",
        "S3 TVF",
        "AWS S3 データロード",
        "Broker Load S3",
        "AWS Assume Role"
    ]
}
---

<!-- Knowledge type: Procedure / Data loading -->
<!-- Use case: Load files from AWS S3 into Doris -->

Doris には、AWS S3 上のファイルをロードする方式が二つあります。非同期と同期の用途にそれぞれ適しています。

| 方式 | 種別 | 用途 |
| --- | --- | --- |
| **S3 Load** | 非同期 | 大規模なバッチでのデータロード、スケジュール実行ジョブ、高いスループットと安定性が求められるオフラインでのデータロード |
| **TVF（テーブル値関数）** | 同期 | アドホッククエリ、ETL 処理、`INSERT INTO ... SELECT` を使った同期書き込み |

> 補足として、S3 Load は Broker Load をベースに実装されています。詳しい動作については、[Broker Load マニュアル](../import-way/broker-load-manual.md)を参照してください。

## 方法 1：S3 Load を使ったデータロード（非同期） {#method-1-load-with-s3-load-asynchronous}

<!-- Knowledge type: Procedure -->

S3 Load は非同期のデータロード方式です。ジョブを送信するとすぐに応答が返り、処理はバックグラウンドで実行されます。データ量が多い場合や、バックグラウンドでのバッチ処理が必要な場合に適しています。

### 手順 1：データを準備する {#step-1-prepare-the-data}

S3 上に、以下の内容で CSV ファイル `s3load_example.csv` を作成します。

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

### 手順 3：S3 Load でデータをロードする {#step-3-load-the-data-with-s3-load}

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
    "provider" = "S3",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.region" = "us-west-2",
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
| --- | --- |
| `DATA INFILE` | ロード対象の S3 ファイルの URI。形式は `s3://bucket/path` |
| `COLUMNS TERMINATED BY` | CSV の列区切り文字 |
| `FORMAT AS` | ファイル形式。例は `CSV` |
| `provider` | オブジェクトストレージのプロバイダー。AWS S3 の場合は `S3` を指定 |
| `s3.endpoint` | S3 サービスのエンドポイント。例は `s3.us-west-2.amazonaws.com` |
| `s3.region` | S3 バケットがあるリージョン |
| `s3.access_key` | AWS アクセスキー |
| `s3.secret_key` | AWS シークレットキー |
| `timeout` | データロードジョブのタイムアウト（秒） |

### 手順 4：ロードしたデータを確認する {#step-4-check-the-loaded-data}

```sql
SELECT * FROM test_s3load;
```

以下の結果が得られます。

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

## 方法 2：TVF を使ったデータロード（同期） {#method-2-load-with-tvf-synchronous}

<!-- Knowledge type: Procedure -->

TVF（テーブル値関数）は、S3 上のファイルをテーブルとして扱います。`SELECT` で直接クエリを実行し、`INSERT INTO` と組み合わせて結果を Doris のテーブルに同期的に書き込めます。データ量が中程度で、結果の確認しやすさが重視される場合に適しています。

### 手順 1：データを準備する {#step-1-prepare-the-data-1}

S3 上に、以下の内容で CSV ファイル `s3load_example.csv` を作成します。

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

### 手順 3：TVF でデータをロードする {#step-3-load-the-data-with-tvf}

この例ではアクセスキーを使います。[IAM ロールでデータをロードする](../import-way/insert-into-manual.md#s3-iam-role)には、`s3.access_key` と `s3.secret_key` の代わりに、`S3()` で `s3.role_arn` を指定します。信頼ポリシーで外部 ID が必須の場合は、`s3.external_id` も設定します。

```sql
INSERT INTO test_s3load
SELECT * FROM S3
(
    "uri" = "s3://your_bucket_name/s3load_example.csv",
    "format" = "csv",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.region" = "us-west-2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>",
    "column_separator" = ",",
    "csv_schema" = "user_id:int;name:string;age:int"
);
```

主なパラメータは以下のとおりです。

| パラメータ | 説明 |
| --- | --- |
| `uri` | 読み取り対象の S3 ファイルの URI |
| `format` | ファイル形式。例は `csv` |
| `s3.endpoint` | S3 サービスのエンドポイント |
| `s3.region` | S3 バケットがあるリージョン |
| `s3.access_key` | AWS アクセスキー |
| `s3.secret_key` | AWS シークレットキー |
| `column_separator` | 列区切り文字 |
| `csv_schema` | CSV ファイルのスキーマ定義。形式は `column_name:type;...` |

### 手順 4：ロードしたデータを確認する {#step-4-check-the-loaded-data-1}

```sql
SELECT * FROM test_s3load;
```

以下の結果が得られます。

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

## AWS Assume Role による認証 {#authentication-with-aws-assume-role}

<!-- Knowledge type: Configuration / Authentication -->

Doris は、アクセスキーとシークレットキーによる認証に加え、`AWS Assume Role` を使った S3 Load と TVF の認証にも対応しています。この方式は、認証情報の配布に制限がある企業に適しています。設定の詳細は、[AWS 連携 - 引き受けたロールによる認証](../../../admin-manual/auth/integrations/aws-authentication-and-authorization.md#assumed-role-authentication-and-authorization)を参照してください。

## よくある質問 {#faq}

<!-- Knowledge type: FAQ -->

**Q1：S3 Load と TVF はどう使い分けますか？**

- 大規模なバッチ処理、オフライン処理、スケジュール実行ジョブには、**S3 Load** が適しています（非同期でバックグラウンド実行され、タイムアウトを設定できます）。
- アドホッククエリや、書き込み前に SQL でデータを加工する必要がある場合は、**TVF** が適しています（同期方式で、`SELECT` / `INSERT` と組み合わせられます）。

**Q2：S3 上のファイルのリージョンとエンドポイントはどう指定しますか？**

- `s3.region` には、バケットがあるリージョンを指定します。たとえば `us-west-2` です。
- `s3.endpoint` には、サービスのアドレスを指定します。たとえば `s3.us-west-2.amazonaws.com` です。
- 両者の設定は整合している必要があります。整合していないと、接続に失敗したり、リダイレクトエラーが発生したりすることがあります。

**Q3：TVF でデータをロードする際、`csv_schema` は必須ですか？**

ソースファイルが CSV の場合は、`csv_schema` を明示して各列の名前と型を指定することを推奨します。これにより、型推論による不確実性を避けられます。

**Q4：S3 Load ジョブの実行に時間がかかりすぎる場合はどうすればよいですか？**

秒単位で指定する `timeout` の値を `PROPERTIES` で適宜増やします。例では `3600` を指定していますが、データ量に応じて調整できます。

## トラブルシューティング {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->

| 症状 | 考えられる原因 | 推奨される対処方法 |
| --- | --- | --- |
| S3 への接続に失敗する、またはタイムアウトする | `s3.endpoint` と `s3.region` の指定が整合していないか、ネットワーク経由で接続できない | エンドポイントとリージョンを確認し、Doris の BE ノードから S3 にアクセスできることを確かめる |
| 認証に失敗する（403） | 認証情報が無効か、権限が不足している | IAM ロールを使う場合は、ロールの ARN、信頼ポリシー、必要に応じて外部 ID を確認する。アクセスキーを使う場合は、キーの組み合わせを確認する。どちらの場合も、バケットとオブジェクトの権限を確認する |
| ファイルが見つからない | `DATA INFILE` または `uri` に指定したパスが正しくない | バケット名とキーのパスを確認する。大文字と小文字の違いにも注意する |
| CSV の解析エラー | 区切り文字またはスキーマが一致していない | `COLUMNS TERMINATED BY` または `column_separator` で指定した区切り文字と、`csv_schema` を確認する |
| ジョブがタイムアウトする | データ量が多いか、ネットワークが遅い | `timeout` の値を増やすか、ファイルを分割して並列でロードする |

## 関連ドキュメント {#related-documents}

- [Broker Load マニュアル](../import-way/broker-load-manual.md)
- [AWS 連携 - 引き受けたロールによる認証](../../../admin-manual/auth/integrations/aws-authentication-and-authorization.md#assumed-role-authentication-and-authorization)
