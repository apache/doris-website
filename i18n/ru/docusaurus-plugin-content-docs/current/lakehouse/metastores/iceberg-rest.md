---
{
    "title": "API Iceberg REST Catalog",
    "language": "ru",
    "description": "Поддерживаемые параметры подключения к сервисам метаданных с интерфейсом Iceberg REST Catalog и доступа к ним"
}
---

В этом документе описаны параметры команды `CREATE CATALOG` для подключения к сервисам метаданных с интерфейсом Iceberg REST Catalog и доступа к ним.

## Обзор параметров {#parameter-overview}

| Имя свойства | Прежнее имя | Описание | Значение по умолчанию | Обязательно |
| --- | --- | --- | --- | --- |
| iceberg.rest.uri | uri | Адрес REST-сервиса | - | Да |
| warehouse | warehouse | Хранилище Iceberg | - | Да |
| iceberg.rest.security.type | | Способ аутентификации в REST-сервисе. Поддерживается `oauth2`. По умолчанию используется `none` (без аутентификации). | `none` | Нет |
| iceberg.rest.oauth2.token | | Токен Bearer для аутентификации через `oauth2` | - | Нет |
| iceberg.rest.oauth2.scope | | При аутентификации через `oauth2` определяет, к каким ресурсам пользователь получает доступ после авторизации и какие права ему предоставляются. | - | Нет |
| iceberg.rest.oauth2.credential | | Учётные данные `oauth2` для обращения к `server-uri` за токеном | - | Нет |
| iceberg.rest.oauth2.server-uri | | URI для получения токена `oauth2`. Используется вместе с `iceberg.rest.oauth2.credential`. | - | Нет |
| iceberg.rest.vended-credentials-enabled | | Включает функцию `vended-credentials`. При включении Doris автоматически получает от REST-сервера учётные данные для доступа к хранилищу, например `access-key` и `secret-key`, без ручной настройки. Для этого REST-сервер должен поддерживать выдачу учётных данных. | `false` | Нет |
| iceberg.rest.drop-with-purge-enabled | | Логический параметр. Определяет, отправляется ли при удалении таблицы запрос на удаление файлов данных и метаданных. При значении `false` запись о таблице удаляется из Catalog, а её файлы сохраняются. Поддерживается с версии 4.1.6 в ветке 4.1 и с версии 4.2.0. | `true` | Нет |
| iceberg.rest.nested-namespace-enabled | | Включает поддержку вложенных пространств имён (в версиях 3.1.2+). Некоторые сервисы REST Catalog, например AWS Glue, не поддерживают вложенные пространства имён. Для таких сервисов укажите `false`. При значении `true` вложенное пространство имён отображается как одно имя базы данных, например `parent_ns.child_ns`. | `false` | Нет |

> Примечание
>
> 1. Аутентификация OAuth2 и функция `vended-credentials` поддерживаются с версии 3.1.0.
>
> 2. В версиях до 3.1.0 используйте прежние имена свойств.
>
> 3. Подробнее о REST Catalog для AWS Glue см. в [документации AWS Glue](./aws-glue.md).

## Сохранение файлов при удалении таблиц {#retaining-files-when-dropping-tables}

Поддерживается с версии 4.1.6 в ветке 4.1 и с версии 4.2.0.

В Iceberg REST Catalog свойство `iceberg.rest.drop-with-purge-enabled` необязательно, принимает логическое значение и по умолчанию равно `true`.

- При значении `true` удаление таблицы сопровождается запросом на удаление файлов данных и метаданных.
- При значении `false` из REST Catalog удаляется запись о таблице, а файлы данных и метаданных сохраняются.

В примере ниже REST Catalog и таблица уже существуют, а у пользователя есть право `ALTER_PRIV` на Catalog и право `DROP_PRIV` на таблицу.

```sql
ALTER CATALOG iceberg_rest SET PROPERTIES (
    "iceberg.rest.drop-with-purge-enabled" = "false"
);
DROP TABLE iceberg_rest.example_db.example_table;
```

После успешного удаления таблицы её запись исчезает из Catalog, а файлы остаются в хранилище. Жизненным циклом этих файлов нужно управлять отдельно.

Это свойство также определяет, как `DROP DATABASE ... FORCE` удаляет отдельные таблицы. Оно действует только для Iceberg REST Catalog и не предоставляет дополнительных прав в Doris или REST-сервисе.

## Вложенные пространства имён {#nested-namespace}

Начиная с версии 3.1.2 для полноценного доступа к вложенным пространствам имён задайте для `iceberg.rest.nested-namespace-enabled` значение `true` в свойствах Catalog и включите указанный ниже глобальный параметр.

```
SET GLOBAL enable_nested_namespace=true;
```

В примерах ниже Catalog называется «ice», вложенное пространство имён — «ns1.ns2», а таблица — «tbl1».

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

## Примеры конфигурации {#example-configurations}

- Сервис REST Catalog без аутентификации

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

- Подключение к REST Catalog AWS Glue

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

- Подключение к Iceberg REST Catalog в Databricks Unity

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

- Подключение к REST Catalog Apache Polaris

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

- Подключение к Snowflake Open Catalog (с версии 3.1.2)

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

- Подключение к REST Catalog Apache Gravitino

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

- Подключение к REST Catalog SeaweedFS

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

    Бакеты таблиц SeaweedFS предоставляют метаданные таблиц через Iceberg REST Catalog и хранят данные таблиц в файлах Parquet. Обе функции доступны через один и тот же шлюз S3. Пошаговая настройка описана в руководстве [«Интеграция с SeaweedFS»](../best-practices/doris-seaweedfs.md).
