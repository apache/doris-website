---
{
    "title": "Huawei OBS",
    "language": "ja",
    "description": "このドキュメントでは、Huawei Cloud OBS へのアクセスに必要なパラメーターについて説明します。これらのパラメーターは、以下の用途で使用します。"
}
---

このドキュメントでは、Huawei Cloud OBS へのアクセスに必要なパラメーターについて説明します。これらのパラメーターは、以下の用途で使用します。

- カタログのプロパティ
- テーブル値関数のプロパティ
- Broker Load のプロパティ
- エクスポートのプロパティ
- Outfile のプロパティ

**Doris は S3 クライアントを使用し、S3 互換プロトコルで Huawei Cloud OBS にアクセスします。**

## パラメーター一覧 {#parameter-overview}

| プロパティ名 | 旧プロパティ名 | 説明 | デフォルト値 | 必須 |
| --- | --- | --- | --- | --- |
| obs.endpoint | s3.endpoint | Huawei Cloud OBS へのアクセスに使用するエンドポイントを指定します。 | | はい |
| obs.access_key | s3.access_key | 認証に使用する OBS のアクセスキーです。 | | はい |
| obs.secret_key | s3.secret_key | 認証時にアクセスキーと組み合わせて使用する OBS のシークレットキーです。 | | はい |
| obs.region | s3.region | Huawei Cloud OBS のリージョンを指定します。 | | いいえ |
| obs.use_path_style | use_path_style | パススタイルでアクセスするかどうかを指定します。MinIO/Ceph など、AWS 以外の S3 互換サービスとの互換性を確保するには、true に設定することを推奨します。 | FALSE | いいえ |
| obs.connection.maximum | s3.connection.maximum | OBS サービスへの最大接続数です。 | 50 | いいえ |
| obs.connection.request.timeout | s3.connection.request.timeout | OBS サービスへの接続時のリクエストタイムアウト（ミリ秒）です。 | 3000 | いいえ |
| obs.connection.timeout | s3.connection.timeout | OBS サービスとの接続を確立する際のタイムアウト（ミリ秒）です。 | 1000 | いいえ |

> 3.1 より前のバージョンでは、旧プロパティ名を使用してください。

## 設定例 {#example-configuration}

```properties
"obs.access_key" = "your-access-key",
"obs.secret_key" = "your-secret-key",
"obs.endpoint" = "obs.cn-north-4.myhuaweicloud.com",
"obs.region" = "cn-north-4"
```

3.1 より前のバージョンの設定例

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "obs.cn-north-4.myhuaweicloud.com",
"s3.region" = "cn-north-4",
```

## 推奨事項 {#usage-recommendations}

* Huawei Cloud OBS 向けの設定であることを明確にし、表記を統一するため、設定パラメーターには `obs.` プレフィックスを使用することを推奨します。
* 3.1 より前のバージョンでは、`s3.` プレフィックスが付いた旧プロパティ名を使用してください。
* `obs.region` を設定すると、アクセスの精度やパフォーマンスの向上が見込めるため、設定を推奨します。
* 接続のブロックを防ぐため、同時実行の要件に応じて接続プールのパラメーターを調整できます。
