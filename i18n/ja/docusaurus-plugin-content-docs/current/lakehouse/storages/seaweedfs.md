---
{
    "title": "SeaweedFS | ストレージ",
    "language": "ja",
    "description": "このドキュメントでは、SeaweedFS へのアクセスに必要なパラメーターと、その適用場面について説明します。",
    "sidebar_label": "SeaweedFS"
}
---

# SeaweedFS {#seaweedfs}

このドキュメントでは、[SeaweedFS](https://seaweedfs.com/) へのアクセスに必要なパラメーターについて説明します。これらのパラメーターは、以下の用途で使用します。

- カタログのプロパティ
- テーブル値関数のプロパティ
- Broker Load のプロパティ
- エクスポートのプロパティ
- Outfile のプロパティ

**Doris は S3 クライアントを使用し、S3 互換プロトコル経由で SeaweedFS にアクセスします。** このページでは、SeaweedFS の通常の S3 バケットを扱います。SeaweedFS の S3 Table Buckets（REST Catalog と S3 を同じ `weed` プロセスで提供）に格納された Iceberg テーブルについては、[SeaweedFS との連携](../best-practices/doris-seaweedfs.md)を参照してください。

## `weed mini` によるクイックスタート {#quick-start-with-weed-mini}

`weed mini` は単一のプロセスで SeaweedFS の S3 エンドポイントを起動します。環境変数に基づいて認証情報を設定し、バケットをあらかじめ作成します。

```bash
AWS_ACCESS_KEY_ID=admin \
AWS_SECRET_ACCESS_KEY=secret \
S3_BUCKET=my-bucket \
weed mini -dir=/data
```

起動後は `http://localhost:8333` で S3 エンドポイントにアクセスできます。`my-bucket` は作成済みで、`admin` / `secret` を認証情報として使用できます。Docker、カスタムポート、複数のバケット、リバースプロキシのオプションについては、[`weed mini` によるクイックスタート](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini)を参照してください。

## パラメーターの概要 {#parameter-overview}

SeaweedFS には S3 互換プロトコルでアクセスするため、AWS S3 と同じ `s3.*` プロパティを使用します。

| プロパティ名 | 説明 | デフォルト値 | 必須 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- | ------- | -------- |
| s3.endpoint                     | SeaweedFS S3 ゲートウェイのエンドポイント。例として `http://seaweedfs.example.com:8333` |         | はい |
| s3.access_key                   | SeaweedFS S3 の IAM 設定で指定したアクセスキー |         | はい |
| s3.secret_key                   | `s3.access_key` と対になるシークレットキー |         | はい |
| s3.region                       | リージョン。SeaweedFS は値を検証しません。AWS S3 SDK では `us-east-1` などの値の指定が必須です。 |         | はい |
| use_path_style                  | `true` に設定します。SeaweedFS は `http://<endpoint>/<bucket>/<key>` でオブジェクトを提供します。 | FALSE   | いいえ |
| s3.connection.maximum           | SeaweedFS S3 ゲートウェイへの最大接続数 | 50      | いいえ |
| s3.connection.request.timeout   | リクエストのタイムアウト（ミリ秒） | 3000    | いいえ |
| s3.connection.timeout           | 接続確立のタイムアウト（ミリ秒） | 1000    | いいえ |

### パススタイルでのアクセス {#using-path-style-access}

SeaweedFS はパススタイルのアドレス指定（`http://<endpoint>/<bucket>/<key>`）を使用し、バケットごとに DNS サブドメインを割り当てません。そのため、すべての接続で `use_path_style = true` を設定してください。

## 設定例 {#example-configuration}

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "http://seaweedfs.example.com:8333",
"s3.region" = "us-east-1",
"use_path_style" = "true"
```

## 使用上の推奨事項 {#usage-recommendations}

* `use_path_style = true` を設定してください。SeaweedFS はバケットごとの DNS サブドメインを使用しません。
* `s3.region` は AWS S3 SDK の必須項目です。SeaweedFS はこの値を無視するため、空でない任意の値を指定できます。
* HTTPS を使用する場合は、リバースプロキシで TLS を終端し、`weed` の起動時に `-s3.externalUrl=https://<proxy>` を指定してください。これにより、S3 の署名検証が正しく機能します。
* SeaweedFS の S3 Table Buckets に格納された Iceberg テーブルについては、[SeaweedFS との連携](../best-practices/doris-seaweedfs.md)を参照してください。
