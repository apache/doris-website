---
{
    "title": "MinIO | ストレージ",
    "language": "ja",
    "description": "このドキュメントでは、以下の用途で MinIO にアクセスするために必要なパラメータについて説明します。",
    "sidebar_label": "MinIO"
}
---

# MinIO {#minio}

このドキュメントでは、以下の用途で MinIO にアクセスするために必要なパラメータについて説明します。

- カタログのプロパティ
- テーブル値関数のプロパティ
- Broker Load のプロパティ
- エクスポートのプロパティ
- Outfile のプロパティ

**Doris は S3 クライアントを使用し、S3 互換プロトコルで MinIO にアクセスします。**

## パラメータの概要 {#parameter-overview}

| プロパティ名 | 従来の名前 | 説明 | デフォルト値 | 必須 |
| ------------------------------ | ------------------------ | ------------------------------------------------------------ | ------------- | -------- |
| minio.endpoint | s3.endpoint | MinIO へのアクセスに使用するエンドポイント | | はい |
| minio.access_key | s3.access_key | 認証に使用する MinIO のアクセスキー | | はい |
| minio.secret_key | s3.secret_key | アクセスキーと組み合わせて使用する MinIO のシークレットキー | | はい |
| minio.connection.maximum | s3.connection.maximum | S3 の最大接続数。MinIO サービスとの間で確立する接続の最大数を指定します。 | 50 | いいえ |
| minio.connection.request.timeout | s3.connection.request.timeout | S3 のリクエストタイムアウト。MinIO サービスへの接続時のリクエストタイムアウトをミリ秒単位で指定します。 | 3000 | いいえ |
| minio.connection.timeout | s3.connection.timeout | S3 の接続タイムアウト。MinIO サービスとの接続を確立する際のタイムアウトをミリ秒単位で指定します。 | 1000 | いいえ |
| minio.use_path_style | use_path_style | パススタイルでアクセスするかどうかを指定します。MinIO やその他の AWS 以外の S3 サービスとの互換性を確保するため、true に設定することを推奨します。 | FALSE | いいえ |

### パススタイルでのアクセス {#using-path-style-access}

MinIO はデフォルトでホストスタイルを使用しますが、パススタイルにも対応しています。`minio.use_path_style` パラメータを設定すると切り替えられます。

- ホストスタイルでのアクセス（デフォルト） `https://bucket.minio.example.com`
- パススタイルでのアクセス（有効時） `https://minio.example.com/bucket`

## 設定例 {#example-configuration}

```properties
"minio.access_key" = "your-access-key",
"minio.secret_key" = "your-secret-key",
"minio.endpoint" = "http://minio.example.com:9000"
```

3.1 より前のバージョンでは、以下の設定を使用します。

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "http://minio.example.com:9000"
```

## 使用時の推奨事項 {#usage-recommendations}

* 設定の一貫性を保ち、MinIO 向けの設定であることを明確にするため、設定パラメータには `minio.` プレフィックスの使用を推奨します。
* 3.1 より前のバージョンでは、従来の名前のプレフィックスである `s3.` を使用してください。
* 接続に関する問題を回避するため、同時実行の要件に応じて接続プールのパラメータを調整できます。
