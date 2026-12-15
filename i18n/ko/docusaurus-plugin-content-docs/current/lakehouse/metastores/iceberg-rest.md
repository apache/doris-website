---
{
    "title": "Iceberg Rest Catalog API",
    "language": "ko",
    "description": "이 문서는 Iceberg Rest Catalog 인터페이스를 지원하는 메타데이터 서비스에 연결하고 접근할 때 사용할 수 있는 매개변수를 설명합니다."
}
---

이 문서는 `CREATE CATALOG` 문을 사용해 Iceberg Rest Catalog 인터페이스를 지원하는 메타데이터 서비스에 연결하고 접근할 때 사용할 수 있는 매개변수를 설명합니다.

## 매개변수 개요 {#parameter-overview}

| 속성 이름 | 이전 이름 | 설명 | 기본값 | 필수 여부 |
| --- | --- | --- | --- | --- |
| iceberg.rest.uri | uri | REST 서비스의 주소를 지정합니다. | - | 예 |
| warehouse | warehouse | Iceberg 웨어하우스를 지정합니다. | - | 예 |
| iceberg.rest.security.type | | REST 서비스의 인증 방식을 지정합니다. `oauth2`를 지원하며 기본값은 `none`(인증 없음)입니다. | `none` | 아니요 |
| iceberg.rest.oauth2.token | | `oauth2` 인증에 사용할 Bearer 토큰입니다. | - | 아니요 |
| iceberg.rest.oauth2.scope | | `oauth2` 인증에서 인가를 받은 사용자가 접근할 수 있는 리소스 범위와 권한 수준을 지정합니다. | - | 아니요 |
| iceberg.rest.oauth2.credential | | `oauth2` 자격 증명입니다. `server-uri`에 접근해 토큰을 발급받는 데 사용합니다. | - | 아니요 |
| iceberg.rest.oauth2.server-uri | | `oauth2` 토큰을 발급받는 데 사용하는 URI입니다. `iceberg.rest.oauth2.credential`과 함께 사용합니다. | - | 아니요 |
| iceberg.rest.vended-credentials-enabled | | `vended-credentials` 기능을 활성화할지 지정합니다. 활성화하면 REST 서버에서 `access-key`, `secret-key` 등 스토리지 시스템에 접근하는 데 필요한 자격 증명을 받아오므로 직접 지정할 필요가 없습니다. REST 서버가 이 기능을 지원해야 합니다. | `false` | 아니요 |
| iceberg.rest.drop-with-purge-enabled | | 불리언 속성입니다. 테이블을 삭제할 때 데이터 파일과 메타데이터 파일의 삭제도 요청할지 지정합니다. `false`로 설정하면 파일을 보존하면서 테이블 등록을 해제합니다. 4.1 계열에서는 4.1.6부터, 그 이후에는 4.2.0부터 지원합니다. | `true` | 아니요 |
| iceberg.rest.nested-namespace-enabled | | 중첩 네임스페이스 지원을 활성화할지 지정합니다(3.1.2+에서 지원). 기본값은 `false`입니다. `true`로 설정하면 중첩 네임스페이스를 평탄화해 `parent_ns.child_ns`와 같은 데이터베이스 이름으로 표시합니다. AWS Glue처럼 중첩 네임스페이스를 지원하지 않는 Rest Catalog 서비스에서는 이 속성을 `false`로 설정해야 합니다. | false | 아니요 |

> 참고
>
> 1. OAuth2 인증과 `vended-credentials` 기능은 3.1.0부터 지원합니다.
>
> 2. 3.1.0 이전 버전에서는 이전 속성 이름을 사용하세요.
>
> 3. AWS Glue Rest Catalog에 대한 자세한 내용은 [AWS Glue 문서](./aws-glue.md)를 참조하세요.

## 테이블 삭제 시 파일 보존 {#retaining-files-when-dropping-tables}

4.1 계열에서는 4.1.6부터, 그 이후에는 4.2.0부터 지원합니다.

Iceberg REST Catalog에서 `iceberg.rest.drop-with-purge-enabled`는 선택적 불리언 속성이며 기본값은 `true`입니다.

- `true`로 설정하면 테이블을 삭제할 때 데이터 파일과 메타데이터 파일의 삭제를 요청합니다.
- `false`로 설정하면 테이블을 삭제할 때 REST Catalog에서 테이블 등록을 해제하고 데이터 파일과 메타데이터 파일을 보존합니다.

다음 예제는 REST Catalog와 테이블이 이미 존재하고, 실행하는 사용자에게 Catalog의 `ALTER_PRIV` 권한과 테이블의 `DROP_PRIV` 권한이 있다고 가정합니다.

```sql
ALTER CATALOG iceberg_rest SET PROPERTIES (
    "iceberg.rest.drop-with-purge-enabled" = "false"
);
DROP TABLE iceberg_rest.example_db.example_table;
```

테이블 삭제가 완료되면 Catalog에서 테이블 등록이 해제되며, 파일은 스토리지에 남습니다. 보존한 파일의 수명 주기는 별도로 관리해야 합니다.

이 속성은 `DROP DATABASE ... FORCE`가 각 테이블을 삭제할 때도 적용됩니다. Iceberg REST Catalog에만 적용되며 Doris 또는 REST 서비스의 추가 권한을 부여하지 않습니다.

## 중첩 네임스페이스 {#nested-namespace}

3.1.2부터 중첩 네임스페이스의 모든 접근 기능을 사용하려면 Catalog 속성에서 `iceberg.rest.nested-namespace-enabled`를 `true`로 설정하고 다음 전역 매개변수도 활성화해야 합니다.

```
SET GLOBAL enable_nested_namespace=true;
```

Catalog가 "ice", 네임스페이스가 "ns1.ns2", 테이블이 "tbl1"인 경우 다음과 같이 중첩 네임스페이스에 접근할 수 있습니다.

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

## 구성 예제 {#example-configurations}

- 인증을 사용하지 않는 Rest Catalog 서비스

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

- AWS Glue Rest Catalog에 연결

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

- Databricks Unity Iceberg Rest Catalog에 연결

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

- Apache Polaris Rest Catalog에 연결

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

- Snowflake Open Catalog에 연결(3.1.2부터 지원)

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

- Apache Gravitino Rest Catalog에 연결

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

- SeaweedFS Rest Catalog에 연결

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

    SeaweedFS 테이블 버킷은 Iceberg REST Catalog를 통해 테이블 메타데이터를 제공하고 테이블 데이터를 Parquet 파일로 저장합니다. 두 기능은 동일한 S3 게이트웨이를 사용합니다. 전체 절차는 [SeaweedFS 연동](../best-practices/doris-seaweedfs.md)을 참조하세요.
