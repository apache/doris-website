---
{
    "title": "Iceberg Rest Catalog API",
    "language": "ja",
    "description": "Iceberg Rest Catalog インターフェースに対応するメタデータサービスへの接続とアクセスに使用できるパラメーターについて説明します。"
}
---

このドキュメントでは、`CREATE CATALOG` 文を使って Iceberg Rest Catalog インターフェースに対応するメタデータサービスに接続し、アクセスする際に使用できるパラメーターについて説明します。

## パラメーターの概要 {#parameter-overview}

| プロパティ名 | 旧名称 | 説明 | デフォルト値 | 必須 |
| --- | --- | --- | --- | --- |
| iceberg.rest.uri | uri | REST サービスのアドレスを指定します。 | - | はい |
| warehouse | warehouse | Iceberg のウェアハウスを指定します。 | - | はい |
| iceberg.rest.security.type | | REST サービスの認証方式を指定します。`oauth2` に対応し、デフォルトは `none`（認証なし）です。 | `none` | いいえ |
| iceberg.rest.oauth2.token | | `oauth2` 認証で使用する Bearer トークンです。 | - | いいえ |
| iceberg.rest.oauth2.scope | | `oauth2` 認証を使用する場合に、認可後にユーザーがアクセスできるリソースの範囲と権限レベルを指定します。 | - | いいえ |
| iceberg.rest.oauth2.credential | | `oauth2` の認証情報です。トークンを取得するために `server-uri` にアクセスする際に使用します。 | - | いいえ |
| iceberg.rest.oauth2.server-uri | | `oauth2` トークンを取得するための URI です。`iceberg.rest.oauth2.credential` と併せて使用します。 | - | いいえ |
| iceberg.rest.vended-credentials-enabled | | `vended-credentials` 機能を有効にするかどうかを指定します。有効にすると、`access-key` や `secret-key` など、ストレージシステムへのアクセスに必要な認証情報を REST サーバーから取得するため、手動で指定する必要がなくなります。REST サーバーがこの機能に対応している必要があります。 | `false` | いいえ |
| iceberg.rest.drop-with-purge-enabled | | ブール値です。テーブルの削除時に、データファイルとメタデータファイルの削除も要求するかどうかを指定します。`false` に設定すると、ファイルを保持したままテーブルの登録を解除します。4.1.6（4.1 系列）および 4.2.0 からサポートされます。 | `true` | いいえ |
| iceberg.rest.nested-namespace-enabled | | （バージョン 3.1.2+ でサポート）ネストされた名前空間のサポートを有効にするかどうかを指定します。デフォルトは `false` です。`true` に設定すると、ネストされた名前空間がフラット化され、`parent_ns.child_ns` のようなデータベース名として表示されます。AWS Glue など、一部の Rest Catalog サービスはネストされた名前空間に対応していないため、その場合はこのパラメーターを `false` に設定してください。 | いいえ |

> 注記
>
> 1. OAuth2 認証と `vended-credentials` 機能は、バージョン 3.1.0 からサポートされます。
>
> 2. 3.1.0 より前のバージョンでは、旧名称を使用してください。
>
> 3. AWS Glue Rest Catalog については、[AWS Glue のドキュメント](./aws-glue.md)を参照してください。

## テーブル削除時にファイルを保持する {#retaining-files-when-dropping-tables}

4.1.6（4.1 系列）および 4.2.0 からサポートされます。

Iceberg REST カタログでは、`iceberg.rest.drop-with-purge-enabled` は省略可能なブール型のプロパティで、デフォルト値は `true` です。

- `true` の場合、テーブルの削除時にデータファイルとメタデータファイルの削除を要求します。
- `false` の場合、テーブルの削除時にデータファイルとメタデータファイルを保持したまま、REST カタログからテーブルの登録を解除します。

次の例では、REST カタログとテーブルがすでに存在し、実行ユーザーがカタログに対する `ALTER_PRIV` とテーブルに対する `DROP_PRIV` を持つことを前提とします。

```sql
ALTER CATALOG iceberg_rest SET PROPERTIES (
    "iceberg.rest.drop-with-purge-enabled" = "false"
);
DROP TABLE iceberg_rest.example_db.example_table;
```

削除が成功すると、テーブルの登録がカタログから解除され、ファイルはストレージに残ります。保持されたファイルのライフサイクルは別途管理する必要があります。

このプロパティは、`DROP DATABASE ... FORCE` がテーブルごとに行う削除処理にも適用されます。適用対象は Iceberg REST カタログに限られ、このプロパティによって Doris や REST サービスの権限が追加で付与されることはありません。

## ネストされた名前空間 {#nested-namespace}

3.1.2 以降では、ネストされた名前空間に完全にアクセスできるようにするには、カタログのプロパティで `iceberg.rest.nested-namespace-enabled` を `true` に設定したうえで、次のグローバルパラメーターも有効にする必要があります。

```
SET GLOBAL enable_nested_namespace=true;
```

カタログが "ice"、名前空間が "ns1.ns2"、テーブルが "tbl1" の場合、次のようにネストされた名前空間にアクセスできます。

```sql
mysql> USE ice.ns1.ns2;
mysql> SELECT k1 FROM ice.`ns1.ns2`.tbl1;
mysql> SELECT tbl1.k1 FROM `ns1.ns2`.tbl1;
mysql> SELECT `ns1.ns2`.tbl1.k1 FROM ice.`ns1.ns2`.tbl1;
mysql> SELECT ice.`ns1.ns2`.tbl1.k1 FROM tbl1;
mysql> REFRESH CATALOG ice;
mysql> REFRESH DATABASE ice.`ns1.ns2`;
mysql> REFRESH TABLE ice.`ns1.ns2`.tbl1;
```

## 設定例 {#example-configurations}

- 認証なしの Rest Catalog サービス

    ```sql
    CREATE CATALOG minio_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'uri' = 'http://172.21.0.1:8181',
        's3.access_key' = '<ak>',
        's3.secret_key' = '<sk>',
        's3.endpoint' = 'http://10.0.0.1:9000',
        's3.region' = 'us-east-1'
    );
    ```

- AWS Glue Rest Catalog への接続

    ```sql
    CREATE CATALOG glue_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'https://glue.<region>.amazonaws.com/iceberg',
        'warehouse' = '<acount_id>:s3tablescatalog/<s3_table_bucket_name>',
        'iceberg.rest.sigv4-enabled' = 'true',
        'iceberg.rest.signing-name' = 'glue',
        'iceberg.rest.access-key-id' = '<ak>',
        'iceberg.rest.secret-access-key' = '<sk>',
        'iceberg.rest.signing-region' = '<region>'
    );
    ```

- Databricks Unity Iceberg Rest Catalog への接続

    ```sql
    CREATE CATALOG unity_iceberg properties(
        "uri" = "https://dbc-59918a85-6c3a.cloud.databricks.com/api/2.1/unity-catalog/iceberg-rest/",
        "type" = "iceberg",
        "warehouse" = "<catalog_name>",
        "iceberg.catalog.type" = "rest",
        "iceberg.rest.security.type" = "oauth2",
        "iceberg.rest.oauth2.token" = "<token>",
        "iceberg.rest.vended-credentials-enabled" = "true",
        's3.endpoint' = 'https://s3.us-east-2.amazonaws.com',
        's3.region' = 'us-east-2'
    );
    ```

- Apache Polaris Rest Catalog への接続

    ```sql
    -- Enable vended-credentials
    CREATE CATALOG polaris_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'http://YOUR_POLARIS_HOST:8181/api/catalog',
        'warehouse' = '<catalog_name>',
        'iceberg.rest.security.type' = 'oauth2',
        'iceberg.rest.oauth2.credential' = 'client_id:client_secret',
        'iceberg.rest.oauth2.server-uri' = 'http://YOUR_POLARIS_HOST:8181/api/catalog/v1/oauth/tokens',
        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:doris_pr_role',
        'iceberg.rest.vended-credentials-enabled' = 'true',
        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
        's3.region' = 'us-west-2'
    );

    -- Disable vended-credentials
    CREATE CATALOG polaris_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'http://YOUR_POLARIS_HOST:8181/api/catalog',
        'warehouse' = '<catalog_name>',
        'iceberg.rest.security.type' = 'oauth2',
        'iceberg.rest.oauth2.credential' = '6e155b128dc06c13:ce9fbb4cc91c43ff2955f2c6545239d7',
        'iceberg.rest.oauth2.server-uri' = 'http://YOUR_POLARIS_HOST:8181/api/catalog/v1/oauth/tokens',
        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:doris_pr_role',
        's3.access_key' = '<ak>',
        's3.secret_key' = '<sk>',
        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
        's3.region' = 'us-west-2'
    );
    ```

- Snowflake Open Catalog への接続（3.1.2 以降）

    ```sql
    -- Enable vended-credentials
    CREATE CATALOG snowflake_open_catalog PROPERTIES (
        'type' = 'iceberg',
        'warehouse' = '<catalog_name>',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'https://<open_catalog_account>.snowflakecomputing.com/polaris/api/catalog',
        'iceberg.rest.security.type' = 'oauth2',
        'iceberg.rest.oauth2.credential' = '<client_id>:<client_secret>',
        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:<principal_role>',
        'iceberg.rest.vended-credentials-enabled' = 'true',
        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
        's3.region' = 'us-west-2',
        'iceberg.rest.nested-namespace-enabled' = 'true'
    );
    ```

    ```sql
    -- Disable vended-credentials
    CREATE CATALOG snowflake_open_catalog PROPERTIES (
        'type' = 'iceberg',
        'warehouse' = '<catalog_name>',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'https://<open_catalog_account>.snowflakecomputing.com/polaris/api/catalog',
        'iceberg.rest.security.type' = 'oauth2',
        'iceberg.rest.oauth2.credential' = '<client_id>:<client_secret>',
        'iceberg.rest.oauth2.scope' = 'PRINCIPAL_ROLE:<principal_role>',
        's3.access_key' = '<ak>',
        's3.secret_key' = '<sk>',
        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
        's3.region' = 'us-west-2',
        'iceberg.rest.nested-namespace-enabled' = 'true'
    );
    ```

- Apache Gravitino Rest Catalog への接続

    ```sql
    -- Enable vended-credentials
    CREATE CATALOG gravitino_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'http://127.0.0.1:9001/iceberg/',
        'warehouse' = 's3://gravitino-iceberg-demo/warehouse',
        'iceberg.rest.vended-credentials-enabled' = 'true',
        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
        's3.region' = 'us-west-2'
    );

    -- Disable vended-credentials
    CREATE CATALOG gravitino_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'iceberg.rest.uri' = 'http://127.0.0.1:9001/iceberg/',
        'warehouse' = 's3://gravitino-iceberg-demo/warehouse',
        'iceberg.rest.vended-credentials-enabled' = 'false',
        's3.access_key' = '<ak>',
        's3.secret_key' = '<sk>',
        's3.endpoint' = 'https://s3.us-west-2.amazonaws.com',
        's3.region' = 'us-west-2'
    );
    ```

- SeaweedFS Rest Catalog への接続

    ```sql
    CREATE CATALOG seaweedfs_iceberg PROPERTIES (
        'type' = 'iceberg',
        'iceberg.catalog.type' = 'rest',
        'uri' = 'http://<seaweedfs_host>:8181',
        'warehouse' = 's3://<table_bucket_name>',
        'credential' = '<ak>:<sk>',
        's3.access_key' = '<ak>',
        's3.secret_key' = '<sk>',
        's3.endpoint' = 'http://<seaweedfs_host>:8333',
        's3.region' = 'us-west-2',
        'use_path_style' = 'true'
    );
    ```

    SeaweedFS のテーブルバケットは、テーブルのメタデータを提供する Iceberg REST カタログを公開し、テーブルデータを Parquet ファイルとして保存します。カタログとデータには同じ S3 ゲートウェイを介してアクセスできます。詳しい手順については、[SeaweedFS との統合](../best-practices/doris-seaweedfs.md)を参照してください。
