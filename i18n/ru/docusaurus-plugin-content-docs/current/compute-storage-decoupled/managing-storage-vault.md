---
{
    "title": "Управление хранилищами: создание, настройка и контроль доступа",
    "sidebar_label": "Управление хранилищами",
    "language": "ru",
    "description": "Как создавать, просматривать и изменять хранилища в режиме разделения вычислений и хранения, указывать место хранения для таблиц или баз данных и управлять правами доступа пользователей.",
    "keywords": ["хранилище", "разделение вычислений и хранения", "объектное хранилище", "HDFS", "S3", "управление хранилищами", "Doris"]
}
---

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Storage configuration and management for compute-storage decoupled clusters -->

В режиме разделения вычислений и хранения Doris использует хранилища как абстракцию над общим удалённым хранилищем. Для гибкого управления хранением данных можно настроить одно или несколько хранилищ и размещать разные таблицы в разных хранилищах.

## Создание хранилища {#create-a-storage-vault}

<!-- Knowledge type: Operational steps -->

**Синтаксис**

```sql
CREATE STORAGE VAULT [IF NOT EXISTS] <vault_name>
PROPERTIES
("key" = "value", ...)
```

`<vault_name>` — имя хранилища, которое задаёт пользователь. Оно служит уникальным идентификатором хранилища в последующих операциях.

### Создание хранилища HDFS {#create-an-hdfs-storage-vault}

<!-- Applicable scenarios: Using HDFS as shared storage -->

Прежде чем создавать хранилище на базе HDFS, завершите настройку авторизации Kerberos и проверьте подключение к целевой HDFS. Убедитесь, что к ней имеют доступ все узлы, включая FE, BE и Meta Service. Проверить подключение на каждом узле можно с помощью Hadoop Client.

```sql
CREATE STORAGE VAULT IF NOT EXISTS hdfs_vault_demo
PROPERTIES (
    "type"                          = "hdfs",                      -- required
    "fs.defaultFS"                  = "hdfs://127.0.0.1:8020",     -- required
    "path_prefix"                   = "big/data",                  -- optional, typically filled with the business name
    "hadoop.username"               = "user",                      -- optional
    "hadoop.security.authentication" = "kerberos",                 -- optional
    "hadoop.kerberos.principal"     = "hadoop/127.0.0.1@XXX",     -- optional
    "hadoop.kerberos.keytab"        = "/etc/emr.keytab"            -- optional
);
```

### Создание хранилища S3 {#create-an-s3-storage-vault}

<!-- Applicable scenarios: Using object storage (OSS/S3/COS, etc.) as shared storage -->

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault_demo
PROPERTIES (
    "type"           = "S3",                                -- required
    "s3.endpoint"    = "oss-cn-beijing.aliyuncs.com",       -- required
    "s3.region"      = "cn-beijing",                        -- required
    "s3.bucket"      = "bucket",                            -- required
    "s3.root.path"   = "big/data/prefix",                   -- required
    "s3.access_key"  = "ak",                                -- required
    "s3.secret_key"  = "sk",                                -- required
    "provider"       = "OSS",                               -- required
    "use_path_style" = "false"                              -- optional
);
```

:::caution Требования к правам доступа
Для указанного пути в объектном хранилище нужны права на выполнение операций `head`, `get`, `list`, `put`, `multipartUpload`, `delete`.
:::

Другие примеры для облачных провайдеров и описания параметров приведены в разделе [CREATE-STORAGE-VAULT](../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT).

Начиная с версии 4.2.0 для Google Cloud Storage можно использовать [GCP IAM](../lakehouse/storages/gcs.md#gcp-iam). Задайте для `provider` значение `GCP`, а для `gs.credential_provider_type` — значение `DEFAULT` или `COMPUTE_ENGINE`. Не указывайте ключ доступа и секретный ключ. Хранилища не поддерживают анонимный доступ. См. [GCP example](../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT.md).

## Просмотр хранилищ {#view-storage-vaults}

<!-- Knowledge type: Operational steps -->

**Синтаксис**

```sql
SHOW STORAGE VAULTS
```

Результат содержит 4 столбца.

| Столбец | Описание |
|--------|-------------|
| Storage Vault Name | Идентификатор хранилища, заданный пользователем |
| Storage Vault ID | Уникальный идентификатор, присвоенный системой |
| Properties | Параметры конфигурации хранилища |
| IsDefault | Признак хранилища по умолчанию |

## Назначение хранилища по умолчанию {#set-the-default-storage-vault}

<!-- Knowledge type: Operational steps -->

**Синтаксис**

```sql
SET <vault_name> AS DEFAULT STORAGE VAULT
```

После настройки хранилище по умолчанию используется автоматически, если при создании таблицы хранилище не задано явно.

## Выбор хранилища при создании таблицы {#specify-a-storage-vault-when-creating-a-table}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Binding a storage location to a specific table -->

Задайте `storage_vault_name` в секции `PROPERTIES` команды `CREATE TABLE`. Данные таблицы будут храниться в указанном хранилище.

:::warning Примечание
После успешного создания таблицы её свойство `storage_vault` **нельзя изменить**. Смена хранилища после создания таблицы не поддерживается.
:::

**Пример**

```sql
CREATE TABLE IF NOT EXISTS supplier (
    s_suppkey int(11)      NOT NULL COMMENT "",
    s_name    varchar(26)  NOT NULL COMMENT "",
    s_address varchar(26)  NOT NULL COMMENT "",
    s_city    varchar(11)  NOT NULL COMMENT "",
    s_nation  varchar(16)  NOT NULL COMMENT "",
    s_region  varchar(13)  NOT NULL COMMENT "",
    s_phone   varchar(16)  NOT NULL COMMENT ""
)
UNIQUE KEY (s_suppkey)
DISTRIBUTED BY HASH(s_suppkey) BUCKETS 1
PROPERTIES (
    "replication_num"    = "1",
    "storage_vault_name" = "hdfs_demo_vault"
);
```

## Выбор хранилища при создании базы данных {#specify-a-storage-vault-when-creating-a-database}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Setting a default storage location for a database -->

Задайте `storage_vault_name` в секции `PROPERTIES` команды `CREATE DATABASE`. При создании таблицы в этой базе данных она наследует настройку хранилища базы данных, если для самой таблицы хранилище не указано.

**Пример**

```sql
CREATE DATABASE IF NOT EXISTS `db_test`
PROPERTIES (
    "storage_vault_name" = "hdfs_demo_vault"
);
```

Изменить `storage_vault_name` базы данных можно с помощью [ALTER-DATABASE](../sql-manual/sql-statements/database/ALTER-DATABASE.md). **Изменение применяется только к вновь создаваемым таблицам и не затрагивает существующие.**

:::info Поддержка по версиям и порядок выбора хранилища

- Указать хранилище при создании базы данных можно начиная с **версии 3.0.5**.
- При создании таблицы хранилище выбирается в порядке убывания приоритета: **Таблица** > **База данных** > **Хранилище по умолчанию**.
- При изменении `VAULT_NAME` хранилища ссылка на него в настройках базы данных может стать недействительной и вызвать ошибки. В этом случае для базы данных нужно заново задать действительное значение `storage_vault_name`.

:::

## Изменение хранилища {#modify-a-storage-vault}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Updating storage credentials or renaming a Vault -->

Команда `ALTER STORAGE VAULT` обновляет свойства хранилища, доступные для изменения.

### Изменяемые свойства {#modifiable-properties}

Следующие свойства **хранилища S3** можно изменить.

| Свойство | Описание |
|----------|-------------|
| `VAULT_NAME` | Имя хранилища. Изменение свойства переименовывает хранилище. |
| `s3.access_key` | Идентификатор ключа доступа |
| `s3.secret_key` | Секретный ключ доступа |
| `use_path_style` | Использовать ли адресацию с именем бакета в пути |
| `gs.credential_provider_type` | Начиная с версии 4.2.0 для хранилища GCP можно выбрать `DEFAULT` или `COMPUTE_ENGINE`. |
| `gs.impersonation_service_account` | Начиная с версии 4.2.0 для хранилища GCP можно указать адрес электронной почты сервисного аккаунта, от имени которого будут выполняться операции. Чтобы отключить выполнение операций от имени этого аккаунта, задайте пустую строку. |

Следующие свойства **хранилища HDFS** **нельзя** изменить.

| Свойство | Причина |
|----------|--------|
| `path_prefix` | Изменение нарушает согласованность путей к ранее записанным данным |
| `fs.defaultFS` | Изменение делает ранее записанные данные недоступными |

Дополнительные описания свойств приведены в разделе [CREATE-STORAGE-VAULT](../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT).

### Примеры {#examples}

Изменение хранилища S3

```sql
ALTER STORAGE VAULT old_s3_vault
PROPERTIES (
    "type"           = "S3",
    "VAULT_NAME"     = "new_s3_vault",
    "s3.access_key"  = "new_ak",
    "s3.secret_key"  = "new_sk"
);
```

Изменение хранилища HDFS

```sql
ALTER STORAGE VAULT old_hdfs_vault
PROPERTIES (
    "type"             = "hdfs",
    "VAULT_NAME"       = "new_hdfs_vault",
    "hadoop.username"  = "hdfs"
);
```

## Удаление хранилища {#delete-a-storage-vault}

Удаление хранилищ пока не поддерживается.

## Управление доступом к хранилищам {#storage-vault-access-control}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Storage access control in multi-user environments -->

Администраторы могут предоставлять право на использование хранилища указанным пользователям или ролям MySQL. Так они определяют, кто может указать хранилище при создании таблицы или просмотреть сведения о нём.

Пользователь или роль с привилегией `USAGE_PRIV` для хранилища может выполнять следующие операции.

- Просматривать сведения о хранилище с помощью `SHOW STORAGE VAULTS`
- Указывать хранилище в секции `PROPERTIES` при создании таблицы

### Предоставление прав {#grant-permissions}

**Синтаксис**

```sql
GRANT
    USAGE_PRIV
    ON STORAGE VAULT <vault_name>
    TO { ROLE | USER } {<role> | <user>}
```

**Пример**

```sql
GRANT USAGE_PRIV ON STORAGE VAULT my_storage_vault TO USER user1;
```

### Отзыв прав {#revoke-permissions}

**Синтаксис**

```sql
REVOKE
    USAGE_PRIV
    ON STORAGE VAULT <vault_name>
    FROM { ROLE | USER } {<role> | <user>}
```

**Пример**

```sql
REVOKE USAGE_PRIV ON STORAGE VAULT my_storage_vault FROM USER user1;
```

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Routine operations and troubleshooting -->

### Вопрос 1. Как узнать, какие таблицы ссылаются на конкретное хранилище? {#q1-how-do-i-find-out-which-tables-reference-a-specific-storage-vault}

**Шаг 1**. Выполните `SHOW STORAGE VAULTS`, чтобы узнать `storage_vault_id` нужного хранилища.

**Шаг 2**. Выполните приведённый ниже SQL-запрос, чтобы найти таблицы, которые ссылаются на это хранилище. В условии `PROPERTY_VALUE=3` подставьте фактическое значение `storage_vault_id`.

```sql
SELECT *
FROM information_schema.table_properties
WHERE PROPERTY_NAME = "storage_vault_id"
  AND PROPERTY_VALUE = 3;
```

Пример результата запроса

```
+---------------+---------------------------------+-------------------------------------+------------------+----------------+
| TABLE_CATALOG | TABLE_SCHEMA                    | TABLE_NAME                          | PROPERTY_NAME    | PROPERTY_VALUE |
+---------------+---------------------------------+-------------------------------------+------------------+----------------+
| internal      | regression_test_vault_p0_create | s3_92ba28c209154d968e680e58dd54d0cc | storage_vault_id | 3              |
+---------------+---------------------------------+-------------------------------------+------------------+----------------+
1 row in set (0.04 sec)
```

### Вопрос 2. Можно ли сменить хранилище после создания таблицы? {#q2-can-i-change-the-storage-vault-after-a-table-is-created}

Нет. После успешного создания таблицы её свойство `storage_vault` нельзя изменить. Чтобы использовать другое хранилище, нужно создать таблицу заново и повторно загрузить данные.

### Вопрос 3. Влияет ли переименование хранилища на базы данных, которые ранее на него ссылались? {#q3-after-renaming-a-storage-vault-are-databases-that-previously-referenced-that-vault-affected}

Да. При изменении `VAULT_NAME` хранилища значение `storage_vault_name` в настройках базы данных может стать недействительным, что приведёт к ошибкам при создании новых таблиц в этой базе. С помощью [ALTER-DATABASE](../sql-manual/sql-statements/database/ALTER-DATABASE.md) нужно заново задать действительное значение `storage_vault_name` для базы данных.
