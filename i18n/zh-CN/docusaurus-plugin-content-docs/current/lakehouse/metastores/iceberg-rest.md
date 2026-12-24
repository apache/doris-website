---
{
    "title": "Iceberg Rest Catalog API",
    "language": "zh-CN",
    "description": "本文档用于介绍通过 CREATE CATALOG 语句连接并访问支持 Iceberg Rest Catalog 接口的元数据服务时所支持的参数。"
}
---

本文档用于介绍通过 `CREATE CATALOG` 语句连接并访问支持 Iceberg Rest Catalog 接口的元数据服务时所支持的参数。

## 参数总览

|属性名称 | 曾用名 | 描述 | 默认值 | 是否必须 |
| --- | --- | --- | --- | --- | 
| iceberg.rest.uri | uri | 指定 Rest 服务地址 | - | 是 |
| warehouse | warehouse | 指定 iceberg warehouse | - | 是 |
| iceberg.rest.security.type | | 指定 REST 服务认证方式，支持 `none`（无认证）、`oauth2`，自 4.1.6 / 4.2.0 起还支持 `google` | `none` | 否 |
| iceberg.rest.oauth2.token | | 当使用 `oauth2` 认证方式时，指定 bearer token | - | 否 |
| iceberg.rest.oauth2.scope | | 当使用 `oauth2` 认证方式时，指定用户授权后能够访问的资源范围和权限级别。| - | 否 |
| iceberg.rest.oauth2.credential | | `oauth2` 凭证，用于访问 `server-uri` 获取 token | - | 否 |
| iceberg.rest.oauth2.server-uri | | 用于获取 `oauth2` token 的 uri 地址，配合 `iceberg.rest.oauth2.credential` 使用 | - | 否 |
| iceberg.rest.vended-credentials-enabled | | 是否启用 `vended-credentials` 功能。启用后，会同 rest 服务端获取访问存储系统的凭证信息，如 `access-key` 和 `secret-key`，不再需要手动指定。需要 rest 服务端本身支持该能力。| `false` | 否 |
| iceberg.rest.drop-with-purge-enabled | | 布尔类型。删除表时是否同时请求删除数据和元数据文件。设置为 `false` 时，仅从 Catalog 中移除表，保留文件。从 4.1 系列的 4.1.6 版本和 4.2.0 版本起支持。 | `true` | 否 |
| iceberg.rest.nested-namespace-enabled | | （自 3.1.2+ 版本支持）是否启用对 Nested Namespace 的支持。默认为 `false`。如果为 `true`，则 Nested Namespace 会被打平作为 Database 名称显示，如 `parent_ns.child_ns`。某些 Rest Catalog 服务不支持 Nested Namespace，如 AWS Glue，此时该参数需设置为 `false` | `false` | 否 |
| `iceberg.rest.io-impl` | | 4.1.6 / 4.2.0 起支持。指定 Iceberg FileIO 实现类的完整类名。未指定时由 Catalog 选择实现 | 不设置 | 否 |
| `iceberg.rest.google.user-project` | | 自 4.1.6 / 4.2.0 起支持。Google REST 服务的计费项目 ID，通过 `x-goog-user-project` 请求头传递 | 不设置 | 否 |

> 注：
>
> 1. oauth2 认证和 `vended-credentials` 功能自 3.1.0 版本开始支持。
>
> 2. 3.1.0 之前的版本，请使用曾用名。
>
> 3. AWS Glue Rest Catalog 请参阅 [AWS Glue 文档](./aws-glue.md)

### Google 认证

4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，可设置 `"iceberg.rest.security.type" = "google"` 启用 Google REST 服务认证。`iceberg.rest.google.user-project` 仅指定计费项目，不授予对象访问权限。

在 4.1.6 中，使用服务端的应用默认凭据（ADC）。不能通过 Catalog 属性 `gcp.auth.credentials-path` 指定本地文件。若显式提供 `gcp.auth.credentials-json`，只接受 `service_account` 类型的凭据。请分别确认 REST 服务和数据文件的访问权限。4.2.0 的 GCS 存储访问配置见 [GCP IAM](../storages/gcs.md#gcp-iam)。

### 排查 HTTP 401

自 4.1.6 / 4.2.0 起，使用 Catalog 自身身份发起的 REST 请求收到 HTTP 401 时，Doris 会重建客户端并重试一次。若重试仍失败，请检查 Catalog 的认证配置和凭据有效期。使用用户委托凭据的请求不会通过重建 Catalog 客户端重试，请检查对应用户的凭据。

## 删除表时保留文件

从 4.1 系列的 4.1.6 版本和 4.2.0 版本起支持。

对于 Iceberg REST Catalog，`iceberg.rest.drop-with-purge-enabled` 是可选的布尔类型属性，默认值为 `true`：

- `true`：删除表时，请求同时删除数据和元数据文件。
- `false`：删除表时，仅从 REST Catalog 中移除表，保留数据和元数据文件。

以下示例假定 REST Catalog 和表已存在，且执行用户具有 Catalog 的 `ALTER_PRIV` 权限和表的 `DROP_PRIV` 权限：

```sql
ALTER CATALOG iceberg_rest SET PROPERTIES (
    "iceberg.rest.drop-with-purge-enabled" = "false"
);
DROP TABLE iceberg_rest.example_db.example_table;
```

删除成功后，Catalog 中不再注册该表，但存储中的文件仍然保留。保留文件的生命周期需要另行管理。

该属性也控制 `DROP DATABASE ... FORCE` 执行的逐表删除操作。它仅适用于 Iceberg REST Catalog，不会授予额外的 Doris 或 REST 服务权限。

## Nested Namespace

在 3.1.2 及后续版本中，如需完整访问 Nested Namespace，除了在 Catalog 属性中将 `iceberg.rest.nested-namespace-enabled` 设置为 `true` 外，还需开启如下全局参数：

```
SET GLOBAL enable_nested_namespace=true;
```

假设 Catalog 为 "ice"，Namespace 为 "ns1.ns2"，Table 为 "tbl1"，可参考如下方式访问 Nested Namespace：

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

## 示例配置

- 无认证的 Rest Catalog 服务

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

- 连接 AWS Glue Rest Catalog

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

- 连接 Databricks Unity Iceberg Rest Catalog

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

- 连接 Apache Polaris Rest Catalog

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

- 连接 Snowflake Open Catalog (自 3.1.2 版本支持)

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

- 连接 Apache Gravitino Rest Catalog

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

- 连接 SeaweedFS Rest Catalog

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

    SeaweedFS 的 Table Bucket 同时提供两部分能力：内置的 Iceberg REST Catalog 提供表元数据，Table Bucket 本身以 Parquet 文件存储表数据，二者共用同一个 S3 网关。完整教程见[与 SeaweedFS 集成](../best-practices/doris-seaweedfs.md)。
