---
{
    "title": "MaxCompute Catalog",
    "language": "ru",
    "description": "MaxCompute Catalog в Apache Doris поддерживает федеративные запросы к данным Alibaba Cloud MaxCompute, интеграцию данных и обратную запись в MaxCompute. Это позволяет анализировать данные из разных источников без их миграции."
}
---

[MaxCompute](https://help.aliyun.com/zh/maxcompute/) — корпоративное облачное хранилище данных на платформе Alibaba Cloud, предоставляемое по модели SaaS (программное обеспечение как услуга). С помощью Open Storage SDK от MaxCompute Doris получает сведения о таблицах MaxCompute, выполняет запросы к ним и записывает в них данные.

## Сценарии использования {#applicable-scenarios}

| Сценарий | Описание |
| ---- | ---- |
| Интеграция данных | Чтение данных из MaxCompute и запись во внутренние таблицы Doris. |
| Обратная запись данных | Запись данных в таблицы MaxCompute с помощью оператора INSERT. Поддерживается с версии 4.1.0. |

## Особенности использования {#usage-notes}

1. Начиная с версии 2.1.7 MaxCompute Catalog использует [Open Storage SDK](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1). В более ранних версиях использовался Tunnel API.

2. При работе с Open Storage SDK действуют ограничения. См. раздел `Usage Limitations` в [документации](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1).

3. До версии Doris 3.1.3 проект MaxCompute соответствует базе данных Doris. В версии 3.1.3 можно добавить в иерархию уровень схем MaxCompute с помощью параметра `mc.enable.namespace.schema`.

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

    > Свойства `mc.auth.type`, `mc.ram_role_arn` и `mc.ecs_ram_role` поддерживаются с версии **4.0.4**.

    | Свойство | Значение по умолчанию | Описание | Обязательность | Версии Doris |
    | --- | --- | --- | --- | --- |
    | `mc.auth.type` | `ak_sk` | Тип аутентификации. Допустимые значения — `ak_sk`, `ram_role_arn` и `ecs_ram_role`. | Нет | С 4.0.4 |
    | `mc.access_key` | Нет | Ключ доступа AccessKey в Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ak_sk` (по умолчанию) или `ram_role_arn`. | |
    | `mc.secret_key` | Нет | Секретный ключ SecretKey в Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ak_sk` (по умолчанию) или `ram_role_arn`. | |
    | `mc.ram_role_arn` | Нет | ARN роли RAM в Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ram_role_arn`. | С 4.0.4 |
    | `mc.ecs_ram_role` | Нет | Имя роли RAM, назначенной экземпляру ECS в Alibaba Cloud. | Обязательно, если `mc.auth.type` имеет значение `ecs_ram_role`. | С 4.0.4 |

    Допустимые значения `mc.auth.type` приведены в таблице.

    | Значение | Описание |
    | --- | --- |
    | `ak_sk` | Doris обращается к MaxCompute напрямую с помощью AccessKey и SecretKey Alibaba Cloud. |
    | `ram_role_arn` | Doris использует `mc.access_key` и `mc.secret_key` как исходные учётные данные для вызова операции STS `AssumeRole`, а затем обращается к MaxCompute с полученными временными учётными данными. |
    | `ecs_ram_role` | Doris получает временные учётные данные из службы метаданных ECS. Убедитесь, что узлы FE и BE, обращающиеся к MaxCompute, могут использовать роль, заданную в `mc.ecs_ram_role`. |

    Правила проверки параметров

    1. Если `mc.auth.type` не задан, Doris использует `ak_sk`.
    2. Если `mc.auth.type` имеет значение `ram_role_arn`, необходимо задать `mc.access_key`, `mc.secret_key` и `mc.ram_role_arn`.
    3. Если `mc.auth.type` имеет значение `ecs_ram_role`, необходимо задать `mc.ecs_ram_role`.
    4. Свойства `mc.access_key` и `mc.secret_key` задаются только вместе.

    Примеры SQL для разных типов аутентификации приведены в разделе [Базовый пример](#basic-example).

* `{McRequiredProperties}`

    | Свойство | Описание | Версии Doris |
    | --- | --- | --- |
    | `mc.default.project` | Имя проекта MaxCompute, к которому нужен доступ. Создавать проекты и управлять ими можно в [списке проектов MaxCompute](https://maxcompute.console.aliyun.com/cn-beijing/project-list). | |
    | `mc.region` | Регион, в котором активирован MaxCompute. Регион можно определить по адресу подключения. | До 2.1.7 |
    | `mc.endpoint` | Адрес подключения в регионе, где активирован MaxCompute. См. раздел «Как узнать адрес подключения и квоту» ниже. | С 2.1.7 |

* `{McOptionalProperties}`

    | Свойство | Значение по умолчанию | Описание | Версии Doris |
    | --- | --- | --- | --- |
    | `mc.tunnel_endpoint` | Нет | См. раздел «Пользовательские адреса служб» в приложении. | До 2.1.7 |
    | `mc.odps_endpoint` | Нет | См. раздел «Пользовательские адреса служб» в приложении. | До 2.1.7 |
    | `mc.quota` | `pay-as-you-go` | Имя квоты. См. раздел «Как узнать адрес подключения и квоту» ниже. | С 2.1.7 |
    | `mc.split_strategy` | `byte_size` | Способ разбиения данных на сплиты. Данные можно разбивать по размеру в байтах (`byte_size`) или по числу строк (`row_count`). | С 2.1.7 |
    | `mc.split_byte_size` | `268435456` | Объём данных файла, считываемых в одном сплите, в байтах. По умолчанию 256 МБ. Действует только при `"mc.split_strategy" = "byte_size"`. | С 2.1.7 |
    | `mc.split_row_count` | `1048576` | Число строк, считываемых в одном сплите. Действует только при `"mc.split_strategy" = "row_count"`. | С 2.1.7 |
    | `mc.split_cross_partition` | `false` | Могут ли формируемые сплиты охватывать несколько партиций. | С 2.1.8 |
    | `mc.connect_timeout` | `10s` | Тайм-аут подключения к MaxCompute. | С 2.1.8 |
    | `mc.read_timeout` | `120s` | Тайм-аут чтения из MaxCompute. | С 2.1.8 |
    | `mc.retry_count` | `4` | Число повторных попыток после тайм-аута. | С 2.1.8 |
    | `mc.datetime_predicate_push_down` | `true` | Разрешает передачу предикатов в источник для типов `timestamp/timestamp_ntz`. При синхронизации данных этих типов Doris снижает точность (9 -> 6). Если точность исходных данных превышает 6 знаков, передача предикатов в источник может привести к неточным результатам. | С 2.1.9/3.0.5 |
    | `mc.account_format` | `name` | На международном и китайском сайтах Alibaba Cloud используются разные системы учётных записей. Если на международном сайте возникает ошибка вида `user 'RAM$xxxxxx:xxxxx' is not a valid aliyun account`, можно задать для этого параметра значение `id`. | С 3.0.9/3.1.1 |
    | `mc.enable.namespace.schema` | `false` | Включает поддержку уровня схем MaxCompute. Подробнее см. https://help.aliyun.com/zh/maxcompute/user-guide/schema-related-operations | С 3.1.3 |
    | `mc.max_field_size_bytes` | `8388608` (8 МБ) | Максимальный размер одного поля в байтах в сеансе записи. Если размер строкового или двоичного поля превышает это значение, запись может завершиться ошибкой. При необходимости увеличьте предел с учётом размера полей в ваших данных. | С 4.1.0 |
    | `test_connection` | `false` | Включает проверку подключения при создании Catalog. При значении `true` Doris проверяет доступ с указанными AK/SK по заданному адресу подключения к `mc.project`. Если включено свойство `mc.enable.namespace.schema`, список схем тоже должен быть доступен. Если проверка не пройдена, `CREATE CATALOG` сразу завершается ошибкой. | С 4.1.4 |

    > Базовый REST-клиент применяет свойства `mc.connect_timeout`, `mc.read_timeout` и `mc.retry_count` начиная с версии 4.1.4. В более ранних версиях эти свойства можно было задать, но они не влияли на работу клиента.

    - `mc.max_field_size_bytes`

        По умолчанию MaxCompute допускает не более 8 МБ на поле. При записи данных с большими строковыми или двоичными полями может возникнуть ошибка.

        Чтобы изменить предел, сначала выполните следующую команду в редакторе SQL консоли MaxCompute.

        `setproject odps.sql.cfile2.field.maxsize=262144;`

        Команда задаёт максимальный размер одного поля. Значение указывается в КБ и не может превышать 262144.

        Затем задайте для `mc.max_field_size_bytes` соответствующее значение в байтах в свойствах Catalog в Doris. Оно не должно превышать предел, заданный в MaxCompute.

* `{CommonProperties}`

    В блоке CommonProperties задаются общие свойства. См. раздел «Общие свойства» в [обзоре Catalog](../catalog-overview.md).

## Кеш метаданных {#meta-cache}

Чтобы ускорить доступ к внешним источникам данных, Apache Doris кеширует метаданные MaxCompute, включая схемы таблиц и списки партиций.

:::tip
В версиях Doris до 4.1.x кеширование метаданных в основном настраивается глобально через параметры FE. Подробнее см. в разделе [Кеш метаданных](../meta-cache.md).
Начиная с Doris 4.1.x кеш внешних метаданных MaxCompute Catalog настраивается с помощью унифицированных ключей `meta.cache.*`. Ниже описаны элементы кеша в текущей версии. В Doris 4.1.x и 4.2.x используется другой набор элементов, описанный в версии 4.x этой страницы.
:::

### Настройка свойств кеша {#meta-cache-unified-model}

Для каждого элемента кеша ключи имеют единый формат `meta.cache.<engine>.<entry>.{enable,ttl-second,capacity,max-weight}`. В MaxCompute параметр `<engine>` имеет значение `max_compute`.

| Свойство | Пример | Назначение |
|---|---|---|
| `enable` | `true/false` | Включает или отключает элемент кеша. |
| `ttl-second` | `600`, `0`, `-1` | Значение `0` сразу отключает элемент, позволяя получать актуальные данные. Значение `-1` снимает ограничение на срок хранения. Положительные целые числа задают TTL в секундах с момента последнего обращения. |
| `capacity` | `10000` | Максимальное число записей в кеше. Значение `0` отключает элемент. |
| `max-weight` | `1GB` | Поддерживается с Doris 4.1.4. Необязательный предел оценочного объёма памяти, занимаемого элементом кеша. Допустимы только положительные значения. Значение `0` отклоняется. Это свойство принимают только элементы, перечисленные ниже. |

**Условия работы.** Элемент кеша действует при `enable=true`, `ttl-second != 0` и `capacity > 0`. При наличии лимита памяти на уровне FE, Catalog или отдельного элемента кеша Doris также учитывает оценочный расход памяти при добавлении записей. Подробнее см. в разделе [Управление памятью кеша внешних метаданных](../external-meta-cache-memory-management).

### Модули кеша {#meta-cache-unified-modules}

В MaxCompute Catalog свойство `max-weight` поддерживает следующий элемент кеша.

| Элемент (`<entry>`) | Префикс ключа свойства | `ENTRY_NAME` | Содержимое кеша и его влияние | Значения enable / TTL / capacity по умолчанию |
|---|---|---|---|---|
| `partition` | `meta.cache.max_compute.partition.` | `max-compute-partition` | Списки партиций таблицы. Кеш влияет на перечисление и отсечение партиций. Если его отключить, новые партиции будут видны сразу. | `true` / 600 с / 10000 |

Схемы столбцов таблиц MaxCompute кешируются общим механизмом `default` (`meta.cache.default.schema.*`).

### Сопоставление и преобразование устаревших параметров {#meta-cache-mapping}

| Устаревший ключ свойства | Унифицированный ключ | Описание |
|---|---|---|
| `schema.cache.ttl-second` | `meta.cache.default.schema.ttl-second` | Срок действия записей в кеше схем таблиц |

### Рекомендации {#meta-cache-best-practices}

* **Доступ к актуальным данным в реальном времени.** Чтобы каждый запрос видел актуальный список партиций таблиц MaxCompute, установите TTL кеша партиций в `0`.
  ```sql
  -- Disable the partition listing cache to detect the latest partitions of MaxCompute tables
  ALTER CATALOG mc_ctl SET PROPERTIES ("meta.cache.max_compute.partition.ttl-second" = "0");
  ```
* **Примечание.** После успешного изменения свойств Catalog Doris сбрасывает затронутые кеши метаданных и при следующем обращении создаёт их заново с новой конфигурацией. Изменение `meta.cache.max-weight` или `schema.cache.ttl-second` сбрасывает все кеши Catalog. Изменение `meta.cache.<engine>.<entry>.*` сбрасывает кеши соответствующего механизма. Уже выполняющиеся запросы продолжают работу.

### Наблюдаемость {#meta-cache-unified-observability}

Метрики кеша доступны в системной таблице `information_schema.catalog_meta_cache_statistics`. В столбце `ENTRY_NAME` отображаются имена, перечисленные выше. Строка механизма `default` соответствует общему кешу схем таблиц.

```sql
SELECT engine_name, entry_name,
       effective_enabled, ttl_second, capacity,
       estimated_size, hit_rate, max_weight, estimated_weight
FROM information_schema.catalog_meta_cache_statistics
WHERE catalog_name = 'mc_ctl'
ORDER BY engine_name, entry_name;
```

Подробнее см. документацию системной таблицы [catalog_meta_cache_statistics](../../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics.md).

### Поддерживаемые версии MaxCompute {#supported-maxcompute-versions}

Поддерживается только версия MaxCompute для публичного облака. По вопросам поддержки версии для частного облака обращайтесь в сообщество Doris.

### Поддерживаемые таблицы MaxCompute {#supported-maxcompute-tables}

* Поддерживается чтение партиционированных и кластеризованных таблиц, а также материализованных представлений.

* Чтение внешних таблиц MaxCompute, логических представлений и Delta Tables не поддерживается.

## Сопоставление уровней иерархии {#hierarchy-mapping}

- Если `mc.enable.namespace.schema` имеет значение `false`

  | Doris | MaxCompute |
  | -------- | ---------- |
  | Catalog | Нет соответствия |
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
| datetime | datetime(3) | Точность всегда составляет 3 знака. Часовой пояс можно указать с помощью `SET [GLOBAL] time_zone = 'Asia/Shanghai'`. |
| timestamp_ntz | datetime(6) | Точность `timestamp_ntz` в MaxCompute составляет 9 знаков, а максимальная точность DATETIME в Doris — 6 знаков. При чтении данных лишние разряды отбрасываются. |
| timestamp | datetime(6) | Поддерживается с версии 2.1.9/3.0.5. Точность `timestamp` в MaxCompute составляет 9 знаков, а максимальная точность DATETIME в Doris — 6 знаков. При чтении данных лишние разряды отбрасываются. |
| array | array | |
| map | map | |
| struct | struct | |
| прочие | UNSUPPORTED | |

## Базовый пример {#basic-example}

Аутентификация по умолчанию с помощью `ak_sk`

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.access_key' = 'AKxxxxx',
    'mc.secret_key' = 'SKxxxxx',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

Аутентификация с помощью `ram_role_arn` (4.0.4+)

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

Аутентификация с помощью `ecs_ram_role` (4.0.4+)

```sql
CREATE CATALOG mc_catalog PROPERTIES (
    'type' = 'max_compute',
    'mc.default.project' = 'project',
    'mc.auth.type' = 'ecs_ram_role',
    'mc.ecs_ram_role' = '<your_ecs_ram_role_name>',
    'mc.endpoint' = 'http://service.cn-beijing-vpc.maxcompute.aliyun-inc.com/api'
);
```

Для версий до 2.1.7 используйте следующий оператор. Рекомендуется обновиться до версии 2.1.8 или новее.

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

Пример с поддержкой схем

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

### Простой запрос {#basic-query}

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

- Оптимизация запросов с LIMIT (с версии 4.1.0)

    Этот параметр предназначен только для сценариев, в которых `LIMIT 1` часто используется для проверки наличия данных.

    Если в запросе к таблице MaxCompute есть только предикаты равенства по столбцам партиционирования (`=` или `IN`) и предложение `LIMIT`, формирование сплитов можно оптимизировать с помощью переменной сеанса `enable_mc_limit_split_optimization`.

    Когда оптимизация включена, Doris использует стратегию `row_offset` и читает только нужное число строк. Вместо нескольких сплитов на весь объём данных Doris может создать один сплит, что значительно сокращает время выполнения запроса.

    Оптимизация применима к следующим запросам.

    ```sql
    SELECT * FROM mc_tbl WHERE pt = 'value' LIMIT 100;
    SELECT * FROM mc_tbl WHERE pt IN ('v1', 'v2') LIMIT 100;
    ```

    Чтобы включить оптимизацию, выполните следующий оператор.

    ```sql
    SET enable_mc_limit_split_optimization = true;
    ```

    > По умолчанию параметр отключён. Оптимизация не действует при наличии фильтров по столбцам вне ключа партиционирования, предикатов, отличных от равенства (например, `>`, `<`, `!=`), или при отсутствии предложения `LIMIT`.

## Запись данных {#write-operations}

Начиная с версии 4.1.0 Doris поддерживает запись в таблицы MaxCompute. С помощью стандартных операторов INSERT можно записывать данные из других источников через Doris непосредственно в таблицы MaxCompute.

:::note
- Это экспериментальная возможность, доступная с версии 4.1.0.
- Поддерживается запись в партиционированные и непартиционированные таблицы.
- Запись в кластеризованные, транзакционные и внешние таблицы, а также в Delta Tables не поддерживается.
:::

### INSERT INTO {#insert-into}

Оператор INSERT добавляет данные в целевую таблицу.

Пример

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

Оператор INSERT OVERWRITE полностью заменяет существующие данные в таблице новыми.

```sql
INSERT OVERWRITE TABLE mc_tbl VALUES(val1, val2, val3, val4);
INSERT OVERWRITE TABLE mc_tbl(col1, col2) SELECT col1, col2 FROM internal.db1.tbl1;

-- Write to specified partition
INSERT OVERWRITE TABLE mc_tbl PARTITION(ds='20250101') VALUES (10, 'new1');
```

### CTAS {#ctas}

Оператор `CTAS` позволяет создать таблицу MaxCompute и записать в неё данные.

```sql
CREATE TABLE mc_tbl AS SELECT * FROM other_table;
```

## Управление базами данных и таблицами {#database-and-table-management}

Начиная с версии 4.1.0 Doris поддерживает создание и удаление баз данных и таблиц MaxCompute.

:::note
- Это экспериментальная возможность, доступная с версии 4.1.0.
- Поддерживается создание и удаление партиционированных и непартиционированных таблиц.
- Создание кластеризованных, транзакционных и внешних таблиц, а также Delta Tables не поддерживается.
:::

При создании или удалении базы данных либо таблицы Doris вызывает соответствующий API MaxCompute. После завершения вызова проходит некоторое время, прежде чем изменения метаданных в MaxCompute становятся полностью доступны последующим операциям.

Эта возможность доступна только при значении свойства `mc.enable.namespace.schema`, равном `true`.

### Создание и удаление баз данных {#creating-and-dropping-databases}

Переключитесь на нужный Catalog с помощью оператора `SWITCH` и выполните `CREATE DATABASE`.

```sql
SWITCH mc;
CREATE DATABASE [IF NOT EXISTS] mc_schema;
```

Базу данных также можно создать, указав её полное имя.

```sql
CREATE DATABASE [IF NOT EXISTS] mc.mc_schema;
```

Удаление базы данных

```sql
DROP DATABASE [IF EXISTS] mc.mc_schema;
```

:::caution
При удалении базы данных MaxCompute удаляются все её таблицы.
:::

### Создание и удаление таблиц {#creating-and-dropping-tables}

* **Создание**

  В MaxCompute через Doris можно создавать партиционированные и непартиционированные таблицы.

  Пример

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

  Чтобы удалить таблицу MaxCompute, используйте оператор `DROP TABLE`. В текущей версии вместе с таблицей удаляются все её данные, включая данные партиций.

  Пример

  ```sql
  DROP TABLE [IF EXISTS] mc_tbl;
  ```

## Часто задаваемые вопросы {#faq}

### Как узнать адрес подключения и квоту (для Doris 2.1.7 и новее) {#how-to-obtain-endpoint-and-quota-applicable-for-doris-217-and-later}

1. При использовании выделенных групп ресурсов службы передачи данных

    Выдайте необходимые разрешения по инструкции из раздела «2. Авторизация» главы «Использование выделенных групп ресурсов службы передачи данных» в [документации](https://help.aliyun.com/zh/maxcompute/user-guide/purchase-and-use-exclusive-resource-groups-for-dts). В списке «Управление квотами» найдите и скопируйте нужное значение `QuotaName`, затем задайте `"mc.quota" = "QuotaName"`. Доступ к MaxCompute возможен через VPC или через публичную сеть. В VPC пропускная способность гарантируется, а в публичной сети она ограничена.

2. При оплате по фактическому использованию

    Включите Open Storage (Storage API) и выдайте разрешения пользователю, которому принадлежат AK и SK, по инструкции из раздела «Использование Open Storage с оплатой по фактическому использованию» в [документации](https://help.aliyun.com/zh/maxcompute/user-guide/overview-1). Для `mc.quota` используется значение по умолчанию `pay-as-you-go`. Указывать его явно не требуется. При оплате по фактическому использованию доступ к MaxCompute возможен только через VPC. Доступ через публичную сеть доступен только при предоплате.

3. Настройте `mc.endpoint` по таблице «Адреса подключения по регионам» в [документации Alibaba Cloud по адресам подключения](https://help.aliyun.com/zh/maxcompute/user-guide/endpoints)

    Для доступа через VPC укажите в `mc.endpoint` адрес из столбца «Адрес подключения через VPC» таблицы «Адреса подключения по регионам (через сеть Alibaba Cloud VPC)». Для доступа через публичную сеть выберите адрес из столбца «Адрес подключения через классическую сеть» таблицы «Адреса подключения по регионам (через классическую сеть Alibaba Cloud)» или из столбца «Адрес подключения через внешнюю сеть» таблицы «Адреса подключения по регионам (через внешнюю сеть)» и задайте его в `mc.endpoint`.

### Пользовательские адреса служб (для версий Doris до 2.1.7) {#custom-service-address-applicable-for-versions-before-doris-217}

В версиях Doris до 2.1.7 для работы с MaxCompute используется Tunnel SDK. Требуются два свойства с адресами подключения.

* `mc.odps_endpoint` задаёт адрес MaxCompute для получения метаданных (сведений о базах данных и таблицах).

* `mc.tunnel_endpoint` задаёт адрес службы Tunnel для чтения данных MaxCompute.

По умолчанию MaxCompute Catalog формирует адреса подключения на основе `mc.region` и `mc.public_access`.

Форматы адресов приведены в таблице.

| `mc.public_access` | `mc.odps_endpoint` | `mc.tunnel_endpoint` |
| --- | --- | --- |
| `false` | `http://service.{mc.region}.maxcompute.aliyun-inc.com/api` | `http://dt.{mc.region}.maxcompute.aliyun-inc.com` |
| `true` | `http://service.{mc.region}.maxcompute.aliyun.com/api` | `http://dt.{mc.region}.maxcompute.aliyun.com` |

Для частных развёртываний MaxCompute можно указать собственные адреса служб, задав `mc.odps_endpoint` и `mc.tunnel_endpoint` по отдельности.

Для настройки адресов MaxCompute и Tunnel см. [Адреса подключения для разных регионов и типов сетевого подключения](https://help.aliyun.com/zh/maxcompute/user-guide/endpoints).

### Управление использованием ресурсов {#resource-usage-control}

Переменная сеанса `parallel_pipeline_task_num` регулирует параллелизм выполнения запросов, а `max_file_scanners_concurrency` ограничивает число одновременных операций сканирования внешних таблиц. В ветке 4.x переменная сеанса `num_scanner_threads` недоступна. Фактическое [число одновременных запросов на уровне таблицы](https://help.aliyun.com/zh/maxcompute/user-guide/data-transfer-service-quota-manage?spm=a2c4g.11186623.help-menu-search-27797.d_2) также зависит от участвующих узлов BE, плана выполнения, доступных сплитов и планирования операций сканирования. Простое перемножение параметров не даёт строгой верхней границы для квоты на запросы к службе. Чтобы управлять общей нагрузкой от нескольких запросов, используйте также [очереди запросов в Workload Group](../../admin-manual/workload-management/concurrency-control-and-queuing).

Примечания

1. Этот способ регулирует число одновременных обращений к одной таблице в рамках одного запроса. Он не позволяет управлять общим расходом ресурсов при выполнении нескольких операторов SQL.

2. Снижение параллелизма увеличивает время выполнения запроса.

### Рекомендации по записи {#write-best-practices}

- По возможности указывайте целевые партиции явно, например `INSERT INTO mc_tbl PARTITION(ds='20250201')`. Если партиция не указана, из-за ограничений MaxCompute Storage API данные каждой партиции необходимо записывать последовательно. Поэтому план выполнения включает сортировку по столбцам партиционирования. При большом объёме данных сортировка может потребовать много памяти и привести к сбою записи.

- При записи без явного указания партиции не задавайте `SET enable_strict_consistency_dml = false`. Эта настройка принудительно удаляет узел сортировки, из-за чего данные партиций записываются с нарушением порядка и MaxCompute возвращает ошибку.

- Не добавляйте предложение `LIMIT`. Если указать `LIMIT`, Doris будет записывать данные в один поток, чтобы гарантировать заданное число строк. Это подходит для тестов на небольших объёмах данных. При большом значении `LIMIT` производительность записи снижается.

### Ошибка записи `Data invalid: ODPS-0020041:StringOutOfMaxLength` {#write-error-data-invalid-odps-0020041stringoutofmaxlength}

См. описание свойства `mc.max_field_size_bytes`.
