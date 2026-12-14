---
{
    "title": "MaxCompute Catalog",
    "language": "ru",
    "description": "MaxCompute Catalog в Apache Doris поддерживает федеративные запросы к данным Alibaba Cloud MaxCompute, интеграцию и обратную запись данных. Это позволяет анализировать данные из нескольких источников без их переноса."
}
---

[MaxCompute](https://help.aliyun.com/zh/maxcompute/) — корпоративное облачное хранилище данных в Alibaba Cloud, предоставляемое по модели SaaS (Software as a Service). С помощью предоставляемого MaxCompute SDK для работы с открытым хранилищем Doris может получать сведения о таблицах MaxCompute, выполнять запросы и записывать данные.

## Сценарии использования {#applicable-scenarios}

| Сценарий | Описание |
| ---- | ---- |
| Интеграция данных | Чтение данных MaxCompute и запись во внутренние таблицы Doris. |
| Обратная запись данных | Запись данных в таблицы MaxCompute командой INSERT. Поддерживается с версии 4.1.0. |

## Примечания по использованию {#usage-notes}

1. Начиная с версии 2.1.7, MaxCompute Catalog разработан на основе [Open Storage SDK](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1). В более ранних версиях он был разработан на основе Tunnel API.

2. При использовании Open Storage SDK действуют определённые ограничения. См. раздел `Usage Limitations` в этом [документе](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1).

3. В версиях Doris до 3.1.3 проект MaxCompute соответствует базе данных Doris. В версии 3.1.3 можно добавить уровень схем MaxCompute с помощью параметра `mc.enable.namespace.schema`.

## Настройка Catalog {#configuring-catalog}

### Синтаксис {#syntax}

```sql
CREATE CATALOG [IF NOT EXISTS] catalog_name PROPERTIES (
    'type' = 'max_compute',
    {McAuthProperties},
    {McRequiredProperties},
    {McOptionalProperties},
    {CommonProperties}
);
```

* `{McAuthProperties}`

    Эти свойства определяют, как Doris проходит аутентификацию в MaxCompute при выполнении запросов и записи данных.

    > Поддержка `mc.auth.type`, `mc.ram_role_arn` и `mc.ecs_ram_role` появилась в версии **4.0.4**.

    | Имя свойства | Значение по умолчанию | Описание | Обязательность | Поддерживаемые версии Doris |
    | --- | --- | --- | --- | --- |
    | `mc.auth.type` | `ak_sk` | Тип аутентификации. Допустимые значения — `ak_sk`, `ram_role_arn` и `ecs_ram_role`. | Нет | 4.0.4 и более поздние |
    | `mc.access_key` | Не задано | AccessKey Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ak_sk` (по умолчанию) или `ram_role_arn`. | |
    | `mc.secret_key` | Не задано | SecretKey Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ak_sk` (по умолчанию) или `ram_role_arn`. | |
    | `mc.ram_role_arn` | Не задано | ARN роли RAM в Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ram_role_arn`. | 4.0.4 и более поздние |
    | `mc.ecs_ram_role` | Не задано | Имя роли RAM, привязанной к экземпляру ECS в Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ecs_ram_role`. | 4.0.4 и более поздние |

    Допустимые значения `mc.auth.type` приведены в таблице.

    | Значение | Описание |
    | --- | --- |
    | `ak_sk` | Использовать AccessKey и SecretKey Alibaba Cloud напрямую. |
    | `ram_role_arn` | Использовать `mc.access_key` и `mc.secret_key` в качестве исходных учётных данных для вызова STS `AssumeRole`, затем обращаться к MaxCompute с полученными временными учётными данными. |
    | `ecs_ram_role` | Получать временные учётные данные из службы метаданных ECS. Убедитесь, что узлы FE и BE в Doris, обращающиеся к MaxCompute, могут использовать роль, указанную в `mc.ecs_ram_role`. |

    Правила проверки параметров

    1. Если `mc.auth.type` не указан, Doris использует `ak_sk`.
    2. Если `mc.auth.type` имеет значение `ram_role_arn`, необходимо настроить `mc.access_key`, `mc.secret_key` и `mc.ram_role_arn`.
    3. Если `mc.auth.type` имеет значение `ecs_ram_role`, необходимо настроить `mc.ecs_ram_role`.
    4. При использовании `mc.access_key` и `mc.secret_key` их необходимо задавать вместе.

    Примеры SQL для разных типов аутентификации см. в разделе [Базовый пример](#basic-example).

* `{McRequiredProperties}`

    | Имя свойства | Описание | Поддерживаемые версии Doris |
    | --- | --- | --- |
    | `mc.default.project` | Имя проекта MaxCompute, к которому требуется доступ. Создавать проекты и управлять ими можно в [списке проектов MaxCompute](https://maxcompute.console.aliyun.com/cn-beijing/project-list). | |
    | `mc.region` | Регион, в котором активирован MaxCompute. Регион можно определить по адресу подключения. | До 2.1.7 |
    | `mc.endpoint` | Адрес подключения для региона, в котором активирован MaxCompute. Инструкции см. ниже в разделе «Как получить адрес подключения и квоту». | 2.1.7 и более поздние |

* `{McOptionalProperties}`

    | Имя свойства | Значение по умолчанию | Описание | Поддерживаемые версии Doris |
    | --- | --- | --- | --- |
    | `mc.tunnel_endpoint` | Не задано | См. раздел «Пользовательские адреса сервисов» в приложении. | До 2.1.7 |
    | `mc.odps_endpoint` | Не задано | См. раздел «Пользовательские адреса сервисов» в приложении. | До 2.1.7 |
    | `mc.quota` | `pay-as-you-go` | Имя квоты. Инструкции по настройке см. ниже в разделе «Как получить адрес подключения и квоту». | 2.1.7 и более поздние |
    | `mc.split_strategy` | `byte_size` | Определяет способ разбиения данных на фрагменты для чтения. Данные можно разбивать по размеру в байтах (`byte_size`) или по числу строк (`row_count`). | 2.1.7 и более поздние |
    | `mc.split_byte_size` | `268435456` | Объём данных файла, считываемых в одном фрагменте, в байтах. Значение по умолчанию — 256 МБ. Действует только при `"mc.split_strategy" = "byte_size"`. | 2.1.7 и более поздние |
    | `mc.split_row_count` | `1048576` | Число строк, считываемых в одном фрагменте. Действует только при `"mc.split_strategy" = "row_count"`. | 2.1.7 и более поздние |
    | `mc.split_cross_partition` | `false` | Могут ли создаваемые фрагменты охватывать несколько разделов. | 2.1.8 и более поздние |
    | `mc.connect_timeout` | `10s` | Тайм-аут подключения к MaxCompute. | 2.1.8 и более поздние |
    | `mc.read_timeout` | `120s` | Тайм-аут чтения из MaxCompute. | 2.1.8 и более поздние |
    | `mc.retry_count` | `4` | Число повторных попыток после тайм-аута. | 2.1.8 и более поздние |
    | `mc.datetime_predicate_push_down` | `true` | Разрешать ли проталкивание предикатов для типов `timestamp/timestamp_ntz`. При синхронизации этих двух типов Doris теряет точность (9 -> 6). Поэтому, если точность исходных данных превышает 6 знаков, проталкивание предикатов может привести к неточным результатам. | 2.1.9/3.0.5 и более поздние |
    | `mc.account_format` | `name` | Системы учётных записей международного и китайского сайтов Alibaba Cloud различаются. Если вы используете международный сайт и сталкиваетесь с ошибками вида `user 'RAM$xxxxxx:xxxxx' is not a valid aliyun account`, можно установить для этого параметра значение `id`. | 3.0.9/3.1.1 и более поздние |
    | `mc.enable.namespace.schema` | `false` | Включает поддержку уровня схем в иерархии MaxCompute. Подробнее на странице https://help.aliyun.com/zh/maxcompute/user-guide/schema-related-operations | 3.1.3 и более поздние |
    | `mc.max_field_size_bytes` | `8388608` (8 МБ) | Максимально допустимое количество байтов для одного поля в сеансе записи. Если записываемые данные содержат большие строковые или двоичные поля, запись может завершиться ошибкой при превышении этого значения. Значение можно увеличить с учётом фактических данных. | 4.1.0 и более поздние |
    | `test_connection` | `false` | Проверять ли подключение при создании Catalog. При значении `true` Doris проверяет, доступен ли проект `mc.project` по указанному адресу подключения с учётными данными AK/SK. При включённом `mc.enable.namespace.schema` проверяется также доступность списка схем. Если проверка завершается неудачно, `CREATE CATALOG` сразу возвращает ошибку. | 4.1.4 и более поздние |

    > Параметры `mc.connect_timeout`, `mc.read_timeout` и `mc.retry_count` применяются к используемому REST-клиенту с версии 4.1.4. В более ранних версиях их можно было задать, однако они не влияли на работу клиента.

    - `mc.max_field_size_bytes`

        По умолчанию MaxCompute допускает не более 8 МБ на поле. Если записываемые данные содержат большие строковые или двоичные поля, запись может завершиться ошибкой.

        Чтобы изменить ограничение, сначала выполните эту команду в SQL-редакторе консоли MaxCompute.

        `setproject odps.sql.cfile2.field.maxsize=262144;`

        Команда задаёт максимальный размер одного поля. Значение указывается в КБ и может достигать 262144.

        Затем задайте соответствующее значение в байтах для `mc.max_field_size_bytes` в свойствах Catalog. Оно должно укладываться в ограничение MaxCompute.

* `{CommonProperties}`

    В разделе CommonProperties задаются общие свойства. См. раздел «Общие свойства» в документе [Обзор Catalog](../catalog-overview.md).

## Кэш метаданных {#meta-cache}

Чтобы ускорить доступ к внешним источникам данных, Apache Doris кэширует метаданные MaxCompute. К ним относятся структура таблиц и списки разделов.

:::tip
В версиях Doris до 4.1.x кэширование метаданных в основном регулируется глобальными настройками FE. Подробности приведены в разделе [Кэш метаданных](../meta-cache.md).
Начиная с Doris 4.1.x, для настройки кэша внешних метаданных MaxCompute Catalog используются унифицированные ключи `meta.cache.*`.
:::

### Настройка свойств кэша (4.1.x+) {#meta-cache-unified-model}

Для записей кэша MaxCompute используются ключи конфигурации в формате `meta.cache.maxcompute.<entry>.{enable,ttl-second,capacity}`. Сейчас объём кэша MaxCompute ограничивается числом записей. Параметр `max-weight` для отдельных модулей кэша недоступен. См. раздел [Управление памятью кэша внешних метаданных](../external-meta-cache-memory-management).

| Свойство | Пример | Значение |
|---|---|---|
| `enable` | `true/false` | Включать ли этот модуль кэша. |
| `ttl-second` | `600`, `0`, `-1` | Значение `0` немедленно отключает кэш, чтобы запросы получали актуальные данные. Значение `-1` отключает истечение срока действия записей. Положительное целое число задаёт TTL в секундах с момента обращения к записи. |
| `capacity` | `10000` | Максимальное количество записей в кэше. `0` отключает кэш. |

**Условия работы.** Кэш модуля активен только при `enable=true`, `ttl-second != 0` и `capacity > 0`.

### Модули кэша {#meta-cache-unified-modules}

В MaxCompute Catalog есть следующие модули кэша.

| Модуль (`<entry>`) | Префикс ключей свойств | Кэшируемое содержимое и влияние |
|---|---|---|
| `schema` | `meta.cache.maxcompute.schema.` | Кэширует структуру таблиц. Определяет, какие сведения о столбцах доступны запросам. Если кэш отключён, каждый запрос получает актуальную схему. |
| `partition_values` | `meta.cache.maxcompute.partition_values.` | Кэширует списки значений разделов. Влияет на отсечение и перечисление разделов. Если кэш отключён, новые разделы внешних таблиц видны сразу. |

### Сопоставление и преобразование устаревших параметров {#meta-cache-mapping}

Начиная с версии 4.1.x, рекомендуется использовать унифицированные ключи. В таблице указано, каким унифицированным ключам 4.1.x+ соответствуют прежние свойства Catalog.

| Ключ устаревшего свойства | Унифицированный ключ 4.1.x+ | Описание |
|---|---|---|
| `schema.cache.ttl-second` | `meta.cache.maxcompute.schema.ttl-second` | Срок действия кэша структуры таблиц |

### Рекомендации {#meta-cache-best-practices}

* **Доступ к актуальным данным в реальном времени.** Чтобы каждый запрос учитывал последние изменения разделов или схем таблиц MaxCompute, задайте для `ttl-second` в модуле `schema` или `partition_values` значение `0`.
  ```sql
  -- Disable partition value cache to detect the latest partitions in MaxCompute tables
  ALTER CATALOG mc_ctl SET PROPERTIES ("meta.cache.maxcompute.partition_values.ttl-second" = "0");
  ```
* **Примечание.** Начиная с Doris 4.1.4, после успешного изменения свойств Catalog Doris сбрасывает его контекст выполнения и очищает инициализированные записи во всех обслуживающих его механизмах кэширования метаданных. При следующем обращении Doris создаёт их заново с новым контекстом и конфигурацией. Уже запущенные запросы продолжают выполняться с прежним контекстом.

### Наблюдаемость {#meta-cache-unified-observability}

Метрики кэша доступны в системной таблице `information_schema.catalog_meta_cache_statistics`.

```sql
SELECT catalog_name, engine_name, entry_name,
       effective_enabled, ttl_second, capacity,
       estimated_size, hit_rate, load_failure_count, last_error
FROM information_schema.catalog_meta_cache_statistics
WHERE catalog_name = 'mc_ctl' AND engine_name = 'maxcompute'
ORDER BY entry_name;
```

Описание системной таблицы приведено в разделе [catalog_meta_cache_statistics](../../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics.md).

### Поддерживаемые версии MaxCompute {#supported-maxcompute-versions}

Поддерживается только версия MaxCompute для публичного облака. По вопросам поддержки версии для частного облака обратитесь за помощью к сообществу Doris.

### Поддерживаемые таблицы MaxCompute {#supported-maxcompute-tables}

* Поддерживается чтение секционированных таблиц, кластеризованных таблиц и материализованных представлений.

* Чтение внешних таблиц MaxCompute, логических представлений и Delta Tables не поддерживается.

## Сопоставление уровней иерархии {#hierarchy-mapping}

- Если `mc.enable.namespace.schema` имеет значение `false`

  | Doris | MaxCompute |
  | -------- | ---------- |
  | Catalog | Не применяется |
  | База данных | Проект |
  | Таблица | Таблица |

- Если `mc.enable.namespace.schema` имеет значение `true`

  | Doris | MaxCompute |
  | -------- | ---------- |
  | Catalog | Проект |
  | База данных | Схема |
  | Таблица | Таблица |

## Сопоставление типов столбцов {#column-type-mapping}

| Тип MaxCompute | Тип Doris | Примечание |
| ---------------- | ------------- | ---------------------------------------------------------------------------- |
| boolean | boolean | |
| tiny | tinyint | |
| tinyint | tinyint | |
| smallint | smallint | |
| int | int | |
| bigint | bigint | |
| float | float | |
| double | double | |
| decimal(P, S) | decimal(P, S) | 1 <= P <= 38, 0 <= S <= 18 |
| char(N) | char(N) | |
| varchar(N) | varchar(N) | |
| string | string | |
| date | date | |
| datetime | datetime(3) | В Doris всегда используется точность 3. Часовой пояс можно задать оператором `SET [GLOBAL] time_zone = 'Asia/Shanghai'`. |
| timestamp_ntz | datetime(6) | В MaxCompute точность `timestamp_ntz` составляет 9 знаков дробной части секунды, а DATETIME в Doris поддерживает максимум 6. При чтении лишние знаки отбрасываются. |
| timestamp | datetime(6) | Поддерживается с версий 2.1.9/3.0.5. В MaxCompute точность `timestamp` составляет 9 знаков дробной части секунды, а DATETIME в Doris поддерживает максимум 6. При чтении лишние знаки отбрасываются. |
| array | array | |
| map | map | |
| struct | struct | |
| прочие типы | UNSUPPORTED | |

## Базовый пример {#basic-example}

Аутентификация `ak_sk` по умолчанию.

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.access_key' = 'AKxxxxx',
    'mc.secret_key' = 'SKxxxxx',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

Аутентификация `ram_role_arn` (4.0.4+).

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.auth.type' = 'ram_role_arn',
    'mc.access_key' = 'AKxxxxx',
    'mc.secret_key' = 'SKxxxxx',
    'mc.ram_role_arn' = 'acs:ram::<your_account_id>:role/<your_role_name>',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

Аутентификация `ecs_ram_role` (4.0.4+).

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.auth.type' = 'ecs_ram_role',
    'mc.ecs_ram_role' = '<your_ecs_ram_role_name>',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

Для версий до 2.1.7 используйте следующий оператор. Рекомендуется обновиться до версии 2.1.8 или более поздней.

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.region' = 'cn-beijing',
    'mc.default.project' = 'project',
    'mc.access_key' = 'ak',
    'mc.secret_key' = 'sk',
    'mc.odps_endpoint' = 'http://service.cn-beijing.maxcompute.aliyun-inc.com/api',
    'mc.tunnel_endpoint' = 'http://dt.cn-beijing.maxcompute.aliyun-inc.com'
);
```

Пример конфигурации с поддержкой схем.

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.region' = 'cn-beijing',
    'mc.default.project' = 'project',
    'mc.access_key' = 'ak',
    'mc.secret_key' = 'sk',
    'mc.odps_endpoint' = 'http://service.cn-beijing.maxcompute.aliyun-inc.com/api',
    'mc.tunnel_endpoint' = 'http://dt.cn-beijing.maxcompute.aliyun-inc.com',
    'mc.enable.namespace.schema' = 'true'
);
```

## Выполнение запросов {#query-operations}

### Базовый запрос {#basic-query}

```sql
-- 1. Switch to Catalog, use database and query
SWITCH mc_ctl;
USE mc_db;
SELECT * FROM mc_tbl LIMIT 10;

-- 2. Use mc database directly
USE mc_ctl.mc_db;
SELECT * FROM mc_tbl LIMIT 10;

-- 3. Use full qualified name to query
SELECT * FROM mc_ctl.mc_db.mc_tbl LIMIT 10;
```

### Оптимизация запросов {#query-optimization}

- Оптимизация запросов с LIMIT (начиная с 4.1.0)

    Этот параметр применим только к сценариям, в которых `LIMIT 1` часто используется для проверки наличия данных.

    Если запрос к таблице MaxCompute содержит только предикаты равенства по столбцам секционирования (`=` или `IN`) и предложение `LIMIT`, можно включить переменную сеанса `enable_mc_limit_split_optimization`, чтобы оптимизировать разбиение данных на фрагменты для чтения.

    Если оптимизация включена, система использует стратегию `row_offset` и считывает только нужное число строк. Достаточно сформировать один фрагмент, что заметно сокращает задержку выполнения запроса.

    Примеры запросов, к которым применяется оптимизация.

    ```sql
    SELECT * FROM mc_tbl WHERE pt = 'value' LIMIT 100;
    SELECT * FROM mc_tbl WHERE pt IN ('v1', 'v2') LIMIT 100;
    ```

    Включите оптимизацию следующей командой.

    ```sql
    SET enable_mc_limit_split_optimization = true;
    ```

    > По умолчанию параметр отключён. Оптимизация не применяется к запросам с фильтрами по столбцам вне ключа секционирования, с предикатами, отличными от равенства (например, `>`, `<`, `!=`), или без предложения `LIMIT`.

## Операции записи {#write-operations}

Начиная с версии 4.1.0, Doris поддерживает запись в таблицы MaxCompute. С помощью стандартных операторов INSERT можно записывать данные из других источников непосредственно в таблицы MaxCompute через Doris.

:::note
- Это экспериментальная функция, поддерживаемая начиная с версии 4.1.0.
- Поддерживается запись как в секционированные, так и в несекционированные таблицы.
- Запись в кластеризованные таблицы, транзакционные таблицы, Delta Tables и внешние таблицы не поддерживается.
:::

### INSERT INTO {#insert-into}

Операция INSERT добавляет данные в целевую таблицу.

Примеры вставки данных.

```sql
INSERT INTO mc_tbl values (val1, val2, val3, val4);
INSERT INTO mc_tbl SELECT col1, col2 FROM internal.db1.tbl1;

INSERT INTO mc_tbl(col1, col2) values (val1, val2);
INSERT INTO mc_tbl(col1, col2, partition_col1, partition_col2) values (1, 2, "beijing", "2023-12-12");

-- Write to specified partition (you can specify only some partition columns, with remaining partitions written dynamically)
INSERT INTO mc_tbl PARTITION(ds='20250201') SELECT id, name FROM source_tbl;
INSERT INTO mc_tbl PARTITION(ds='20250101', region='bj') VALUES (1, 'v1'), (2, 'v2');
```

### INSERT OVERWRITE {#insert-overwrite}

INSERT OVERWRITE полностью заменяет существующие данные в таблице новыми.

```sql
INSERT OVERWRITE TABLE mc_tbl VALUES(val1, val2, val3, val4);
INSERT OVERWRITE TABLE mc_tbl(col1, col2) SELECT col1, col2 FROM internal.db1.tbl1;

-- Write to specified partition
INSERT OVERWRITE TABLE mc_tbl PARTITION(ds='20250101') VALUES (10, 'new1');
```

### CTAS {#ctas}

Оператор `CTAS` создаёт таблицу MaxCompute и записывает в неё данные.

```sql
CREATE TABLE mc_tbl AS SELECT * FROM other_table;
```

## Управление базами данных и таблицами {#database-and-table-management}

Начиная с версии 4.1.0, Doris поддерживает создание и удаление баз данных и таблиц MaxCompute.

:::note
- Это экспериментальная функция, поддерживаемая начиная с версии 4.1.0.
- Поддерживается создание и удаление секционированных и несекционированных таблиц.
- Создание кластеризованных таблиц, транзакционных таблиц, Delta Tables и внешних таблиц не поддерживается.
:::

Для создания или удаления базы данных либо таблицы Doris вызывает соответствующий API MaxCompute. После возврата из вызова требуется некоторое время, чтобы изменения метаданных в MaxCompute стали видны всем последующим операциям.

Эта функция доступна только в том случае, если свойство `mc.enable.namespace.schema` имеет значение `true`.

### Создание и удаление баз данных {#creating-and-dropping-databases}

Переключитесь на нужный Catalog оператором `SWITCH` и выполните `CREATE DATABASE`.

```sql
SWITCH mc;
CREATE DATABASE [IF NOT EXISTS] mc_schema;
```

Базу данных также можно создать по полному имени.

```sql
CREATE DATABASE [IF NOT EXISTS] mc.mc_schema;
```

Для удаления базы данных выполните следующую команду.

```sql
DROP DATABASE [IF EXISTS] mc.mc_schema;
```

:::caution
При удалении базы данных MaxCompute также удаляются все входящие в неё таблицы.
:::

### Создание и удаление таблиц {#creating-and-dropping-tables}

* **Создание**

  Doris поддерживает создание секционированных и несекционированных таблиц в MaxCompute.

  Примеры создания таблиц.

  ```sql
  CREATE TABLE mc_schema.mc_tbl1 (
      bool_col BOOLEAN,
      int_col INT,
      bigint_col BIGINT,
      float_col FLOAT,
      double_col DOUBLE,
      decimal_col DECIMAL(18,6),
      string_col STRING,
      varchar_col VARCHAR(200),
      char_col CHAR(50),
      date_col DATE,
      datetime_col DATETIME,
      arr_col ARRAY<STRING>,
      map_col MAP<STRING, STRING>,
      struct_col STRUCT<f1:STRING, f2:INT>
  );

  CREATE TABLE mc_schema.mc_tbl2 (
    id INT,
    val STRING,
    ds STRING,
    region STRING
  )
  PARTITION BY (ds, region)();
  ```

* **Удаление**

  Таблицу MaxCompute можно удалить с помощью оператора `DROP TABLE`. В настоящее время при удалении таблицы также удаляются её данные, включая данные разделов.

  Пример удаления таблицы.

  ```sql
  DROP TABLE [IF EXISTS] mc_tbl;
  ```

## Часто задаваемые вопросы {#faq}

### Как получить адрес подключения и квоту (для Doris 2.1.7 и более поздних версий) {#how-to-obtain-endpoint-and-quota-applicable-for-doris-217-and-later}

1. Если используются выделенные группы ресурсов сервиса передачи данных

    Выдайте необходимые разрешения по инструкциям из раздела «2. Авторизация» главы «Использование выделенных групп ресурсов сервиса данных» в [документации MaxCompute](https://help.aliyun.com/zh/maxcompute/user-guide/purchase-and-use-exclusive-resource-groups-for-dts). В списке «Управление квотами» найдите и скопируйте нужное значение `QuotaName`, затем укажите `"mc.quota" = "QuotaName"`. Подключиться к MaxCompute можно через VPC или публичную сеть. VPC обеспечивает гарантированную пропускную способность, а пропускная способность публичной сети ограничена.

2. Если используется оплата по факту потребления

    Следуйте инструкциям раздела «Использование Open Storage (оплата по факту потребления)» в [документации MaxCompute](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1), чтобы включить Open Storage (Storage API) и выдать разрешения пользователю, которому принадлежат AK и SK. Параметр `mc.quota` можно опустить, так как `pay-as-you-go` используется по умолчанию. При оплате по факту потребления доступ к MaxCompute возможен только через VPC. Подключение через публичную сеть возможно только при предоплате.

3. Настройте `mc.endpoint` по «Справочной таблице адресов подключения по регионам» в [документации Alibaba Cloud по адресам подключения](https://help.aliyun.com/zh/maxcompute/user-guide/endpoints)

    Для доступа через VPC укажите в `mc.endpoint` значение из столбца «Адрес подключения через VPC» таблицы «Адреса подключения по регионам (сеть VPC Alibaba Cloud)». Для доступа через публичную сеть укажите в `mc.endpoint` значение из столбца «Адрес подключения через классическую сеть» таблицы «Адреса подключения по регионам (классическая сеть Alibaba Cloud)» или столбца «Адрес подключения через внешнюю сеть» таблицы «Адреса подключения по регионам (внешняя сеть)».

### Пользовательские адреса сервисов (для версий Doris до 2.1.7) {#custom-service-address-applicable-for-versions-before-doris-217}

В версиях Doris до 2.1.7 подключение к MaxCompute выполняется через Tunnel SDK. Для этого требуются два параметра.

* `mc.odps_endpoint` — адрес MaxCompute для получения метаданных (сведений о базах данных и таблицах).

* `mc.tunnel_endpoint` — адрес сервиса Tunnel для чтения данных MaxCompute.

По умолчанию MaxCompute Catalog формирует адреса на основе `mc.region` и `mc.public_access`.

Формат адресов приведён в таблице.

| `mc.public_access` | `mc.odps_endpoint` | `mc.tunnel_endpoint` |
| --- | --- | --- |
| `false` | `http://service.{mc.region}.maxcompute.aliyun-inc.com/api` | `http://dt.{mc.region}.maxcompute.aliyun-inc.com` |
| `true` | `http://service.{mc.region}.maxcompute.aliyun.com/api` | `http://dt.{mc.region}.maxcompute.aliyun.com` |

Также можно отдельно задать `mc.odps_endpoint` и `mc.tunnel_endpoint`, чтобы использовать собственные адреса сервиса. Это подходит для частных развёртываний MaxCompute.

Инструкции по настройке адресов MaxCompute и Tunnel приведены в разделе [Адреса подключения для разных регионов и типов сети](https://help.aliyun.com/zh/maxcompute/user-guide/endpoints).

### Контроль использования ресурсов {#resource-usage-control}

Переменная сеанса `parallel_pipeline_task_num` регулирует параллелизм запросов, а `max_file_scanners_concurrency` ограничивает число одновременных операций сканирования внешних таблиц. В версиях 4.x переменная `num_scanner_threads` недоступна на уровне сеанса. Фактическое [число одновременных запросов на уровне таблицы](https://help.aliyun.com/zh/maxcompute/user-guide/data-transfer-service-quota-manage?spm=a2c4g.11186623.help-menu-search-27797.d_2) зависит также от задействованных узлов BE, плана выполнения, доступных фрагментов и расписания сканирования. Расчёт по фиксированному произведению не задаёт строгой верхней границы для квоты запросов к сервису. Для управления общей нагрузкой от нескольких запросов используйте также [очередь запросов в Workload Group](../../admin-manual/workload-management/concurrency-control-and-queuing).

При настройке учитывайте область действия параметров и их влияние на время выполнения.

1. Этот способ регулирует число одновременных обращений только к одной таблице в рамках одного запроса. Для управления ресурсами нескольких операторов SQL нужны другие настройки.

2. Уменьшение параллелизма увеличивает время выполнения запроса.

### Рекомендации по записи {#write-best-practices}

- По возможности явно указывайте разделы для записи, например `INSERT INTO mc_tbl PARTITION(ds='20250201')`. Если раздел не указан, MaxCompute Storage API требует записывать данные каждого раздела последовательно. Поэтому план выполнения включает сортировку по столбцам секционирования. При большом объёме данных сортировка может потребовать много памяти и привести к сбою записи.

- При записи без указания раздела не выполняйте `SET enable_strict_consistency_dml = false`. Эта настройка принудительно удаляет узел сортировки. Данные разделов записываются с нарушением порядка, и MaxCompute возвращает ошибку.

- Не добавляйте предложение `LIMIT`. Если в запросе есть `LIMIT`, Doris записывает данные в один поток, чтобы соблюсти заданное ограничение на число строк. Это подходит для небольших тестов. При большом значении `LIMIT` запись будет медленной.

### Ошибка записи — `Data invalid: ODPS-0020041:StringOutOfMaxLength` {#write-error-data-invalid-odps-0020041stringoutofmaxlength}

См. описание `mc.max_field_size_bytes`.
