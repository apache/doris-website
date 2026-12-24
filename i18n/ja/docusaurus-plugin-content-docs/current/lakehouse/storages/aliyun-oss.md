---
{
    "title": "Aliyun OSS",
    "language": "ja",
    "description": "このドキュメントでは、以下の用途で Alibaba Cloud OSS にアクセスするために必要なパラメーターを説明します。"
}
---

このドキュメントでは、以下の用途で Alibaba Cloud OSS にアクセスするために必要なパラメーターを説明します。

- カタログのプロパティ
- テーブル値関数のプロパティ
- Broker Load のプロパティ
- エクスポートのプロパティ
- Outfile のプロパティ

## OSS へのアクセスを設定する場面 {#when-to-configure-oss-access}

これらのプロパティは、OSS 上のファイルにアクセスするための設定です。対象のファイルを読み取る操作や書き込む操作で指定してください。

| 用途 | 設定箇所 | 例 |
| --- | --- | --- |
| CSV、Parquet、ORC のいずれかのファイルを直接クエリする | テーブル値関数 `S3(...)` 内 | 下記のクエリ例 |
| OSS のファイルを既存の Doris テーブルにインポートする | `S3(...)`（`INSERT INTO ... SELECT` で使用する場合）、または Broker Load の `WITH S3` 句 | [OSS data import](../../data-operate/import/data-source/aliyun-oss.md) |
| データが OSS に保存されている Hive テーブルをクエリする | `CREATE CATALOG` の実行時に指定するカタログプロパティ | [Hive Catalog](../catalogs/hive-catalog) |
| クエリ結果を OSS にエクスポートする | エクスポートコマンドのプロパティ | [SELECT INTO OUTFILE](../../data-operate/export/outfile.md) |

たとえば、ヘッダー行のない UTF-8 ファイル `users.csv` を OSS バケットにアップロードします。

```text
1,Alice
2,Bob
```

Doris の FE ノードと BE ノードから OSS エンドポイントにアクセスでき、指定した認証情報にオブジェクトの読み取り権限があることを確認してください。以下の例のバケット、オブジェクトパス、認証情報をご利用の環境に合わせて置き換えます。このクエリはファイルを直接読み取るため、Doris テーブルの作成は不要です。プロパティ名には S3 互換の `s3.*` を使用します。

```sql
SELECT id, name
FROM S3(
    "uri" = "s3://your-bucket/users.csv",
    "format" = "csv",
    "s3.endpoint" = "oss-cn-beijing.aliyuncs.com",
    "s3.region" = "cn-beijing",
    "s3.access_key" = "<your-access-key>",
    "s3.secret_key" = "<your-secret-key>",
    "column_separator" = ",",
    "csv_schema" = "id:int;name:string"
)
ORDER BY id;
```

上記のファイルに対するクエリの結果は、次のようになります。

```text
+------+-------+
| id   | name  |
+------+-------+
|    1 | Alice |
|    2 | Bob   |
+------+-------+
```

データを Doris に永続化するには、書き込み先のテーブルを作成し、上記の OSS データインポートガイドに従って `INSERT INTO ... SELECT` を使用します。その他の操作では、対応するカタログ、データロード、またはエクスポートのステートメントで接続プロパティを指定します。

## OSS {#oss}

Doris は S3 クライアントを使用し、S3 互換プロトコルで Alibaba Cloud OSS にアクセスします。

### パラメーターの概要 {#parameter-overview}

| プロパティ名 | 旧名 | 説明 | デフォルト値 |
| --- | --- | --- | --- |
| oss.endpoint | s3.endpoint | Alibaba Cloud OSS にアクセスするためのエンドポイントを指定します。OSS と OSS HDFS ではエンドポイントが異なります。 | なし |
| oss.access_key | s3.access_key | 認証に使用する OSS アクセスキーです。 | なし |
| oss.secret_key | s3.secret_key | アクセスキーと組み合わせて使用する OSS シークレットキーです。 | なし |
| oss.region | s3.region | Alibaba Cloud OSS のリージョンを指定します。 | なし |
| oss.use_path_style | use_path_style | パススタイルでアクセスするかどうかを指定します。MinIO などの AWS 以外の S3 サービスとの互換性を確保するには、true に設定することを推奨します。 | FALSE |
| oss.connection.maximum | s3.connection.maximum | OSS サービスとの最大接続数を指定します。 | 50 |
| oss.connection.request.timeout | s3.connection.request.timeout | OSS サービスへのリクエストのタイムアウトをミリ秒単位で指定します。 | 3000 |
| oss.connection.timeout | s3.connection.timeout | OSS サービスとの接続を確立するときのタイムアウトをミリ秒単位で指定します。 | 1000 |

> 3.1 より前のバージョンでは旧名を使用してください。

## 設定例 {#example-configuration}

```properties
"oss.access_key" = "your-access-key",
"oss.secret_key" = "your-secret-key",
"oss.endpoint" = "oss-cn-beijing.aliyuncs.com",
"oss.region" = "cn-beijing"
```

3.1 より前のバージョンでの設定例です。

```
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "oss-cn-beijing.aliyuncs.com",
"s3.region" = "cn-beijing"
```

### 推奨設定 {#usage-recommendations}

* Alibaba Cloud OSS の設定であることを明確にし、表記を統一するため、設定パラメーターには `oss.` プレフィックスの使用を推奨します。
* 3.1 より前のバージョンでは、従来のプレフィックス `s3.` を使用してください。
* `oss.region` を設定すると、アクセスの正確性とパフォーマンスの向上が見込めるため、設定を推奨します。
* 同時実行の要件に応じて接続プールのパラメーターを調整すると、接続のブロックを回避できます。

## OSS-HDFS {#oss-hdfs}

OSS-HDFS サービス（JindoFS サービス）は、Alibaba Cloud のネイティブなデータレイクストレージ機能です。統合メタデータ管理を基盤とし、HDFS ファイルシステムのインターフェースとの互換性を備え、ビッグデータや AI 分野のデータレイク処理に対応します。

OSS-HDFS に保存されたデータにアクセスする方法は、OSS サービスに直接アクセスする方法とは少し異なります。詳細は、このドキュメントを参照してください。

### パラメーターの概要 {#parameter-overview-1}

| プロパティ名 | 旧名 | 説明 | デフォルト値 | 必須 |
| --- | --- | --- | --- | --- |
| oss.hdfs.endpoint | oss.endpoint | Alibaba Cloud OSS-HDFS サービスのエンドポイントです。たとえば `cn-hangzhou.oss-dls.aliyuncs.com` を指定します。 | なし | はい |
| oss.hdfs.access_key | oss.access_key | 認証に使用する OSS アクセスキーです。 | なし | はい |
| oss.hdfs.secret_key | oss.secret_key | アクセスキーと組み合わせて使用する OSS シークレットキーです。 | なし | はい |
| oss.hdfs.region | oss.region | OSS バケットが配置されているリージョンの ID です。たとえば `cn-beijing` を指定します。 | なし | はい |
| oss.hdfs.fs.defaultFS | | バージョン 3.1 でサポートされています。OSS ファイルシステムへのアクセスパスを指定します。たとえば `oss://my-bucket/` を指定します。 | なし | いいえ |
| oss.hdfs.hadoop.config.resources | | バージョン 3.1 でサポートされています。OSS ファイルシステムの設定を含むパスを相対パスで指定します。デフォルトは FE/BE のデプロイディレクトリ配下の `/plugins/hadoop_conf/` です。変更するには、hadoop_config_dir を fe.conf/be.conf で書き換えます。すべての FE ノードと BE ノードで同じ相対パスを設定する必要があります。設定例は `hadoop/conf/core-site.xml,hadoop/conf/hdfs-site.xml` です。 | なし | いいえ |
| fs.oss-hdfs.support | oss.hdfs.enabled | バージョン 3.1 でサポートされています。OSS-HDFS 機能の有効化を明示するために使用します。有効にするには true に設定する必要があります。 | なし | いいえ |

> 3.1 より前のバージョンでは旧名を使用してください。

### エンドポイントの設定 {#endpoint-configuration}

`oss.hdfs.endpoint` で OSS-HDFS サービスのエンドポイントを指定します。

エンドポイントは、Alibaba Cloud OSS へのアクセスに使用するアドレスです。形式は `<region>.oss-dls.aliyuncs.com` で、たとえば `cn-hangzhou.oss-dls.aliyuncs.com` です。

エンドポイントが Alibaba Cloud OSS のエンドポイント形式に準拠していることを確認するため、形式を厳密に検証します。

後方互換性を保つため、エンドポイントの設定値には https:// または http:// のプレフィックスを付けることができます。形式の検証時に、システムはプロトコル部分を自動的に解析して無視します。

旧名を使用する場合、システムは `endpoint` に `oss-dls` が含まれているかどうかに基づいて、OSS-HDFS サービスを識別します。

4.1.5 以降、`oss.hdfs.hadoop.config.resources` に指定する XML パスには、親ディレクトリを表す `..` をパスの構成要素として含めることはできません。区切り文字はスラッシュとバックスラッシュの両方が検査対象です。通常のファイルパスを使用してください。

### 設定ファイル {#configuration-files}

> バージョン 3.1 でサポートされています。

OSS-HDFS では、`oss.hdfs.hadoop.config.resources` パラメーターで HDFS 関連の設定ファイルのディレクトリを指定できます。

設定ファイルのディレクトリには、`hdfs-site.xml` と `core-site.xml` の両方が含まれている必要があります。デフォルトのディレクトリは、FE/BE のデプロイディレクトリ配下の `/plugins/hadoop_conf/` です。すべての FE ノードと BE ノードで同じ相対パスを設定する必要があります。

設定ファイルに上記のパラメーターが含まれている場合は、ユーザーが明示的に設定した値が優先されます。複数の設定ファイルを指定する場合は、`hadoop/conf/core-site.xml,hadoop/conf/hdfs-site.xml` のようにカンマで区切ります。

### 設定例 {#example-configuration-1}

```properties
"fs.oss-hdfs.support" = "true",
"oss.hdfs.access_key" = "your-access-key",
"oss.hdfs.secret_key" = "your-secret-key",
"oss.hdfs.endpoint" = "cn-hangzhou.oss-dls.aliyuncs.com",
"oss.hdfs.region" = "cn-hangzhou"
```

3.1 より前のバージョンでの設定例です。

```
"oss.hdfs.enabled" = "true",
"oss.access_key" = "your-access-key",
"oss.secret_key" = "your-secret-key",
"oss.endpoint" = "cn-hangzhou.oss-dls.aliyuncs.com",
"oss.region" = "cn-hangzhou"
```
