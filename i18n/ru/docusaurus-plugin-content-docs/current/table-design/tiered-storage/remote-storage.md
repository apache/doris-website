---
{
    "title": "Локальный и удалённый уровни хранения",
    "language": "ru",
    "description": "Удалённое хранилище Apache Doris позволяет автоматически переносить холодные данные в S3-совместимое объектное хранилище или HDFS, снижая затраты на локальное хранение. Этот механизм подходит для многоуровневого хранения горячих и холодных данных.",
    "keywords": [
        "удалённое хранилище Doris",
        "разделение горячих и холодных данных по уровням",
        "архивирование холодных данных",
        "объектное хранилище S3",
        "хранилище HDFS",
        "политика хранения",
        "cooldown_ttl"
    ]
}
---

<!-- Knowledge type: Feature overview + Operation steps + Configuration parameters -->
<!-- Applicable scenarios: Hot-cold data tiering / Reducing storage costs / Historical data archiving -->


В Apache Doris локальный и удалённый уровни хранения служат для разделения горячих и холодных данных. Doris автоматически переносит холодные данные во внешние системы хранения, например в S3-совместимое объектное хранилище или HDFS. Это освобождает место на локальных дисках и снижает общие затраты на хранение.

**Сценарии применения**

- При архивировании исторических данных редко запрашиваемые данные переносятся в недорогое объектное хранилище.
- При разделении данных по уровням горячие данные остаются на локальных SSD/HDD, а холодные переносятся в удалённое хранилище.
- Для снижения совокупной стоимости владения (TCO) локальное высокопроизводительное хранилище заменяют объектным.

:::warning Примечание
В удалённом хранилище есть **только одна реплика** данных. Надёжность данных определяется гарантиями самого удалённого хранилища. Убедитесь, что в нём включено EC (кодирование со стираниями) или хранение нескольких реплик.
:::

## Быстрая навигация {#quick-navigation}

| Раздел | Содержание |
| --- | --- |
| [Хранение холодных данных в S3-совместимом хранилище](#storing-cold-data-on-s3-compatible-storage) | Перенос холодных данных в S3-совместимое объектное хранилище |
| [Хранение холодных данных в HDFS](#storing-cold-data-on-hdfs) | Перенос холодных данных в HDFS |
| [Перенос холодных данных существующих таблиц в удалённое хранилище](#cooling-down-existing-tables-to-remote-storage) | Настройка удалённого хранилища для существующих таблиц или разделов |
| [Настройка компакции](#configuring-compaction) | Параметры компакции для удалённого хранилища |
| [Ограничения](#limitations) | Функциональные ограничения удалённого хранилища |
| [Управление пространством для холодных данных](#cold-data-space-management) | Просмотр объёма холодных данных и освобождение занятого ими пространства |
| [Оптимизация запросов и производительности](#query-and-performance-optimization) | Механизм локального кэширования |
| [Часто задаваемые вопросы](#faq) | Устранение ошибок и особенности настройки |

## Использование {#usage}

<!-- Knowledge type: Operation steps -->

Настройка удалённого хранилища состоит из трёх шагов. **Создайте ресурс, создайте политику хранения и назначьте эту политику при создании или изменении таблицы**.

### Хранение холодных данных в S3-совместимом хранилище {#storing-cold-data-on-s3-compatible-storage}

<!-- Applicable scenarios: Use AWS S3, MinIO, Alibaba Cloud OSS, Tencent Cloud COS, or other object storage -->

#### Шаг 1. Создайте ресурс S3 {#step-1-create-an-s3-resource}

```sql
CREATE RESOURCE "remote_s3"
PROPERTIES
(
    "type" = "s3",
    "s3.endpoint" = "bj.s3.com",
    "s3.region" = "bj",
    "s3.bucket" = "test-bucket",
    "s3.root.path" = "path/to/root",
    "s3.access_key" = "bbb",
    "s3.secret_key" = "aaaa",
    "s3.connection.maximum" = "50",
    "s3.connection.request.timeout" = "3000",
    "s3.connection.timeout" = "1000"
);
```

:::tip
При создании ресурса S3 Doris проверяет подключение к удалённому хранилищу, чтобы убедиться в правильности настроек ресурса.
:::

#### Шаг 2. Создайте политику хранения {#step-2-create-a-storage-policy}

Привяжите к политике ресурс, созданный на предыдущем шаге.

```sql
CREATE STORAGE POLICY test_policy
PROPERTIES(
    "storage_resource" = "remote_s3",
    "cooldown_ttl" = "1d"
);
```

#### Шаг 3. Используйте политику хранения при создании таблицы {#step-3-use-the-storage-policy-when-creating-a-table}

```sql
CREATE TABLE IF NOT EXISTS create_table_use_created_policy
(
    k1 BIGINT,
    k2 LARGEINT,
    v1 VARCHAR(2048)
)
UNIQUE KEY(k1)
DISTRIBUTED BY HASH (k1) BUCKETS 3
PROPERTIES(
    "enable_unique_key_merge_on_write" = "false",
    "storage_policy" = "test_policy"
);
```

:::warning Примечание
Таблица модели Unique с параметром `"enable_unique_key_merge_on_write" = "true"` не может использовать удалённое хранилище.
:::

### Хранение холодных данных в HDFS {#storing-cold-data-on-hdfs}

<!-- Applicable scenarios: An existing Hadoop/HDFS cluster is used as the cold data storage pool -->

#### Шаг 1. Создайте ресурс HDFS {#step-1-create-an-hdfs-resource}

```sql
CREATE RESOURCE "remote_hdfs" PROPERTIES (
    "type" = "hdfs",
    "fs.defaultFS" = "fs_host:default_fs_port",
    "hadoop.username" = "hive",
    "hadoop.password" = "hive",
    "root_path" = "/my/root/path",
    "dfs.nameservices" = "my_ha",
    "dfs.ha.namenodes.my_ha" = "my_namenode1, my_namenode2",
    "dfs.namenode.rpc-address.my_ha.my_namenode1" = "nn1_host:rpc_port",
    "dfs.namenode.rpc-address.my_ha.my_namenode2" = "nn2_host:rpc_port",
    "dfs.client.failover.proxy.provider.my_ha" = "org.apache.hadoop.hdfs.server.namenode.ha.ConfiguredFailoverProxyProvider"
);
```

#### Шаг 2. Создайте политику хранения {#step-2-create-a-storage-policy-1}

```sql
CREATE STORAGE POLICY test_policy PROPERTIES (
    "storage_resource" = "remote_hdfs",
    "cooldown_ttl" = "300"
);
```

#### Шаг 3. Создайте таблицу с политикой хранения {#step-3-create-a-table-that-uses-the-storage-policy}

```sql
CREATE TABLE IF NOT EXISTS create_table_use_created_policy (
    k1 BIGINT,
    k2 LARGEINT,
    v1 VARCHAR(2048)
)
UNIQUE KEY(k1)
DISTRIBUTED BY HASH (k1) BUCKETS 3
PROPERTIES(
    "enable_unique_key_merge_on_write" = "false",
    "storage_policy" = "test_policy"
);
```

:::warning Примечание
Таблица модели Unique с параметром `"enable_unique_key_merge_on_write" = "true"` не может использовать удалённое хранилище.
:::

### Перенос холодных данных существующих таблиц в удалённое хранилище {#cooling-down-existing-tables-to-remote-storage}

<!-- Applicable scenarios: Existing tables or partitions that need remote storage capability added -->

В Doris можно настроить удалённое хранилище при создании таблицы, а также для существующих таблиц или разделов (PARTITION).

**Настройка удалённого хранилища для всей таблицы**

```sql
ALTER TABLE create_table_not_have_policy SET ("storage_policy" = "test_policy");
```

**Настройка удалённого хранилища для отдельного раздела**

```sql
ALTER TABLE create_table_partition MODIFY PARTITION (*) SET("storage_policy" = "test_policy");
```

:::tip Приоритет политик хранения на уровне таблицы и разделов
Если при создании таблицы назначить **разные** политики хранения и всей таблице, и отдельным её разделам, политики разделов будут проигнорированы. Во всех разделах будет действовать политика таблицы.

Чтобы назначить отдельному разделу другую политику, воспользуйтесь приведённым выше оператором `ALTER TABLE ... MODIFY PARTITION`.

Синтаксис подробно описан в документации к следующим операторам.

- [CREATE RESOURCE](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-RESOURCE)
- [CREATE STORAGE POLICY](../../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-POLICY)
- [CREATE TABLE](../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE)
- [ALTER TABLE](../../sql-manual/sql-statements/table-and-view/table/ALTER-TABLE-COLUMN)
:::

### Настройка компакции {#configuring-compaction}

<!-- Knowledge type: Configuration parameters -->

Компакцию в удалённом хранилище регулируют следующие параметры BE.

| Параметр | Значение по умолчанию | Единица измерения | Описание |
| --- | --- | --- | --- |
| `cold_data_compaction_thread_num` | 2 | шт. | Число параллельных потоков компакции в удалённом хранилище |
| `cold_data_compaction_interval_sec` | 1800 | секунды | Интервал между запусками компакции в удалённом хранилище (по умолчанию 30 минут) |

## Ограничения {#limitations}

<!-- Knowledge type: Functional limitations -->

При использовании удалённого хранилища действуют следующие ограничения.

- Таблицы с удалённым хранилищем **не поддерживают резервное копирование**.
- Параметры расположения удалённого хранилища (например, endpoint, bucket и path) **нельзя изменить**.
- Таблицы модели Unique с включённым Merge-on-Write **не поддерживают** удалённое хранилище.
- Политики хранения можно создавать, изменять и удалять. **Перед удалением политики убедитесь, что на неё не ссылается ни одна таблица**.
- Если таблице назначена политика хранения, **отменить назначение нельзя**.

## Управление пространством для холодных данных {#cold-data-space-management}

### Просмотр объёма холодных данных {#viewing-cold-data-usage}

Узнать, сколько места занимают холодные данные, можно двумя способами.

| Способ | Команда | Поле | Примечания |
| --- | --- | --- | --- |
| Способ 1 | `SHOW PROC '/backends'` | `RemoteUsedCapacity` | Общий размер объектов, загруженных каждым BE. **Данные отображаются с небольшой задержкой** |
| Способ 2 | `SHOW TABLETS FROM tableName` | `RemoteDataSize` | Объём объектов для каждого Tablet |

### Сборка мусора {#garbage-collection}

Ненужные данные могут остаться в удалённом хранилище в следующих случаях.

1. Загрузка Rowset завершилась ошибкой, но некоторые сегменты успели загрузиться.
2. Загруженные Rowset не согласованы между несколькими репликами.
3. После завершения компакции в хранилище остаются старые Rowset, участвовавшие в компакции.

Согласно **политике освобождения пространства**, ненужные данные удаляются с задержкой. Интервал очистки задаёт параметр BE `remove_unused_remote_files_interval_sec`. По умолчанию он равен `21600` секунд (6 часов).

## Оптимизация запросов и производительности {#query-and-performance-optimization}

<!-- Knowledge type: Performance optimization -->

Чтобы ускорить запросы и снизить расходы на вызовы API объектного хранилища, Doris использует **локальный кэш**. При первом запросе к данным в удалённом хранилище Doris загружает эти данные в кэш на локальном диске BE.

**Характеристики кэша**

- Кэш хранится на локальном диске BE и **не занимает оперативную память**.
- Для управления кэшем применяется политика LRU (первыми вытесняются данные, к которым дольше всего не обращались). Кэш **не поддерживает TTL**.

Подробности настройки см. в разделе [Кэш данных](../../lakehouse/data-cache).

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->

### Вопрос 1. Что делать, если при создании ресурса S3 возникает ошибка `host must not be null`? {#q1-what-should-i-do-if-creating-an-s3-resource-reports-host-must-not-be-null}

**Сообщение об ошибке**

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = Failed to create repository:
connect to s3 failed: Unable to marshall request to JSON: host must not be null.
```

**Причина ошибки** — S3 SDK по умолчанию использует доступ в режиме virtual-hosted. В некоторых сервисах объектного хранения (например, MinIO) этот режим отключён или не поддерживается.

Чтобы принудительно включить доступ в режиме path-style, **добавьте** `"use_path_style" = "true"` в конфигурацию ресурса.

```sql
CREATE RESOURCE "remote_s3"
PROPERTIES
(
    "type" = "s3",
    "s3.endpoint" = "bj.s3.com",
    "s3.region" = "bj",
    "s3.bucket" = "test-bucket",
    "s3.root.path" = "path/to/root",
    "s3.access_key" = "bbb",
    "s3.secret_key" = "aaaa",
    "s3.connection.maximum" = "50",
    "s3.connection.request.timeout" = "3000",
    "s3.connection.timeout" = "1000",
    "use_path_style" = "true"
);
```

### Вопрос 2. Что происходит при изменении параметров переноса холодных данных, таких как `cooldown_ttl`? {#q2-how-does-modifying-cooldown-parameters-such-as-cooldown_ttl-behave}

Новые значения параметров переноса **применяются только к данным, которые ещё не перенесены в удалённое хранилище**. Данные, уже находящиеся в удалённом хранилище, изменения не затрагивают.

**Например**, если изменить `cooldown_ttl` с 21 дня на 7 дней, данные из удалённого хранилища **не вернутся в локальное хранилище**.

### Вопрос 3. Какие модели таблиц не поддерживают удалённое хранилище? {#q3-which-table-models-do-not-support-remote-storage}

Таблицы модели Unique с включённым Merge-on-Write не поддерживают удалённое хранилище. Это относится к таблицам с параметром `"enable_unique_key_merge_on_write" = "true"`. Все остальные модели (Duplicate, Aggregate и Unique с отключённым MoW) поддерживают удалённое хранилище.

### Вопрос 4. Как обеспечивается надёжность данных в удалённом хранилище? {#q4-how-is-the-data-reliability-of-remote-storage-guaranteed}

Doris хранит в удалённом хранилище **только одну реплику**, поэтому надёжность данных целиком зависит от самого удалённого хранилища. Для защиты данных рекомендуется включить в нём **EC (кодирование со стираниями)** или **хранение нескольких реплик**.
