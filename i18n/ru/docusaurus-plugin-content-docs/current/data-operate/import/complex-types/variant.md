---
{
    "title": "VARIANT",
    "language": "ru",
    "description": "Как загрузить данные CSV и JSON в столбец VARIANT в Doris? Описаны все шаги, включая создание таблицы, выполнение команд Stream Load и проверку вывода типов.",
    "keywords": [
        "загрузка данных в VARIANT в Doris",
        "загрузка CSV в VARIANT",
        "загрузка JSON в VARIANT",
        "полуструктурированные данные",
        "загрузка JSON через Stream Load",
        "формат хранения V3",
        "describe_extend_variant_column",
        "вывод типов VARIANT"
    ]
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Semi-structured data load / VARIANT table initialization -->

В этом документе описано, как загрузить данные CSV или JSON в столбец `VARIANT` в Doris, от создания таблицы до загрузки данных и проверки результата.

## Для кого этот документ и что прочитать перед началом {#target-audience-and-prerequisite-reading}

Выберите материал, который лучше всего подходит для вашей задачи.

| Задача | Что прочитать |
| --- | --- |
| Быстро загрузить CSV или JSON | Продолжайте читать этот документ |
| Выбрать режим по умолчанию, режим Sparse, режим DOC или шаблон схемы | [Руководство по использованию и настройке VARIANT](../../../sql-manual/basic-element/sql-data-types/semi-structured/variant-workload-guide.md) |
| Уточнить синтаксис запросов к VARIANT, узнать об индексах и ограничениях или найти справку по настройкам | [VARIANT](../../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md) |

## Ограничения {#limitations}

- В примерах ниже загружаются файлы **CSV** и **JSON**. При загрузке любое строковое поле, записываемое в столбец `VARIANT`, разбирается как JSON. Поэтому при использовании других форматов загрузка работает так же, если исходный столбец имеет строковый тип, например `STRING` в Parquet. Формат Arrow не поддерживает загрузку данных в столбцы `VARIANT`.

## Как обрабатываются загружаемые значения {#how-loaded-values-are-handled}

- **Столбцы `NOT NULL`.** Строка отфильтровывается, если её значение VARIANT равно SQL `NULL`, в том числе если оно стало SQL `NULL` из-за ошибки разбора. Отфильтрованные строки учитываются при проверке порога `max_filter_ratio` (по умолчанию `0`), поэтому при настройках по умолчанию задание загрузки завершается ошибкой.
- **Поведение INSERT.** При выполнении `INSERT` строки сохраняются без разбора. `INSERT INTO t VALUES (1, '{"a": 1}')` сохраняет в VARIANT строку `{"a": 1}`. То же происходит при выполнении `INSERT INTO ... SELECT` с чтением из `s3()` или `hdfs()`. Чтобы сохранить объект, используйте `PARSE_TO_VARIANT`.

При записи значения нормализуются. Вне массивов из объектов удаляются поля со значениями `null`, `{}` или `[]`. Если вычислить то же значение в запросе, в нём сохранятся все поля.

```sql
CREATE TABLE variant_norm (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO variant_norm VALUES (1, PARSE_TO_VARIANT('{"a": null, "b": {}, "c": [], "d": 1}'));

SELECT PARSE_TO_VARIANT('{"a": null, "b": {}, "c": [], "d": 1}') AS computed;
SELECT v AS stored, v['a'] IS NULL AS a_is_null FROM variant_norm;
```

```text
+--------------------------------+
| computed                       |
+--------------------------------+
| {"a":null,"b":{},"c":[],"d":1} |
+--------------------------------+

+---------+-----------+
| stored  | a_is_null |
+---------+-----------+
| {"d":1} |         1 |
+---------+-----------+
```

Ошибки разбора и другие правила нормализации описаны в разделах [Ошибки разбора](../../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#parse-errors) и [Что сохраняется при записи](../../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#what-storage-keeps).

## Рекомендуемый формат хранения (V3) {#storage-format-recommendation-v3}

<!-- Knowledge type: Architecture selection decision -->

Для новых таблиц со столбцами `VARIANT` сразу используйте **формат хранения V3**, особенно при работе с широкими объектами JSON, если у вас нет конкретной причины выбрать другой формат. Обоснование проектных решений приведено в разделе [Формат хранения V3](../../../table-design/storage-format.md).

При создании таблицы явно укажите этот формат в `PROPERTIES`.

```sql
CREATE TABLE table_v3 (
    id BIGINT,
    data VARIANT
)
DISTRIBUTED BY HASH(id) BUCKETS 32
PROPERTIES (
    "storage_format" = "V3"
);
```

## Загрузка данных в формате CSV {#loading-csv-format}

### Шаг 1. Подготовьте данные {#step-1-prepare-the-data}

Создайте файл CSV с именем `test_variant.csv` и следующим содержимым.

```SQL
14186154924|PushEvent|{"avatar_url":"https://avatars.githubusercontent.com/u/282080?","display_login":"brianchandotcom","gravatar_id":"","id":282080,"login":"brianchandotcom","url":"https://api.github.com/users/brianchandotcom"}|{"id":1920851,"name":"brianchandotcom/liferay-portal","url":"https://api.github.com/repos/brianchandotcom/liferay-portal"}|{"before":"abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits":[""],"distinct_size":4,"head":"91edd3c8c98c214155191feb852831ec535580ba","push_id":6027092734,"ref":"refs/heads/master","size":4}|1|2020-11-14 02:00:00
```

### Шаг 2. Создайте таблицу в базе данных {#step-2-create-the-table-in-the-database}

Выполните следующую инструкцию SQL, чтобы создать таблицу.

```SQL
CREATE TABLE IF NOT EXISTS testdb.test_variant (
    id BIGINT NOT NULL,
    type VARCHAR(30) NULL,
    actor VARIANT NULL,
    repo VARIANT NULL,
    payload VARIANT NULL,
    public BOOLEAN NULL,
    created_at DATETIME NULL,
    INDEX idx_payload (`payload`) USING INVERTED PROPERTIES("parser" = "english") COMMENT 'inverted index for payload'
)
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(id) BUCKETS 10
properties("replication_num" = "1");
```

### Шаг 3. Загрузите данные {#step-3-load-the-data}

В этом примере используется Stream Load. Загрузите данные следующей командой.

```SQL
curl --location-trusted -u root:  -T test_variant.csv -H "column_separator:|" http://127.0.0.1:8030/api/testdb/test_variant/_stream_load
```

При успешной загрузке возвращается ответ, подобный приведённому ниже.

```SQL
{
    "TxnId": 12,
    "Label": "96cd6250-9c78-4a9f-b8b3-2b7cef0dd606",
    "Comment": "",
    "TwoPhaseCommit": "false",
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 1,
    "NumberLoadedRows": 1,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 660,
    "LoadTimeMs": 213,
    "BeginTxnTimeMs": 0,
    "StreamLoadPutTimeMs": 6,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 183,
    "ReceiveDataTimeMs": 14,
    "CommitAndPublishTimeMs": 20
}
```

### Шаг 4. Проверьте загруженные данные {#step-4-verify-the-loaded-data}

Выполните следующий запрос SQL, чтобы убедиться, что данные записаны.

```SQL
mysql> select * from testdb.test_variant\G
*************************** 1. row ***************************
        id: 14186154924
      type: PushEvent
     actor: {"avatar_url":"https://avatars.githubusercontent.com/u/282080?","display_login":"brianchandotcom","gravatar_id":"","id":282080,"login":"brianchandotcom","url":"https://api.github.com/users/brianchandotcom"}
      repo: {"id":1920851,"name":"brianchandotcom/liferay-portal","url":"https://api.github.com/repos/brianchandotcom/liferay-portal"}
   payload: {"before":"abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits":[""],"distinct_size":4,"head":"91edd3c8c98c214155191feb852831ec535580ba","push_id":6027092734,"ref":"refs/heads/master","size":4}
    public: 1
created_at: 2020-11-14 02:00:00
```

## Загрузка данных в формате JSON {#loading-json-format}

### Шаг 1. Подготовьте данные {#step-1-prepare-the-data-1}

Создайте файл JSON с именем `test_variant.json` и следующим содержимым.

```SQL
{"id": "14186154924","type": "PushEvent","actor": {"id": 282080,"login":"brianchandotcom","display_login": "brianchandotcom","gravatar_id": "","url": "https://api.github.com/users/brianchandotcom","avatar_url": "https://avatars.githubusercontent.com/u/282080?"},"repo": {"id": 1920851,"name": "brianchandotcom/liferay-portal","url": "https://api.github.com/repos/brianchandotcom/liferay-portal"},"payload": {"push_id": 6027092734,"size": 4,"distinct_size": 4,"ref": "refs/heads/master","head": "91edd3c8c98c214155191feb852831ec535580ba","before": "abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits": [""]},"public": true,"created_at": "2020-11-13T18:00:00Z"}
```

### Шаг 2. Создайте таблицу в базе данных {#step-2-create-the-table-in-the-database-1}

Выполните следующую инструкцию SQL, чтобы создать таблицу.

```SQL
CREATE TABLE IF NOT EXISTS testdb.test_variant (
    id BIGINT NOT NULL,
    type VARCHAR(30) NULL,
    actor VARIANT NULL,
    repo VARIANT NULL,
    payload VARIANT NULL,
    public BOOLEAN NULL,
    created_at DATETIME NULL,
    INDEX idx_payload (`payload`) USING INVERTED PROPERTIES("parser" = "english") COMMENT 'inverted index for payload'
)
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(id) BUCKETS 10;
```

### Шаг 3. Загрузите данные {#step-3-load-the-data-1}

В этом примере используется Stream Load. Загрузите данные следующей командой.

```SQL
curl --location-trusted -u root:  -T test_variant.json -H "format:json"  http://127.0.0.1:8030/api/testdb/test_variant/_stream_load
```

При успешной загрузке возвращается ответ, подобный приведённому ниже.

```SQL
{
    "TxnId": 12,
    "Label": "96cd6250-9c78-4a9f-b8b3-2b7cef0dd606",
    "Comment": "",
    "TwoPhaseCommit": "false",
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 1,
    "NumberLoadedRows": 1,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 660,
    "LoadTimeMs": 213,
    "BeginTxnTimeMs": 0,
    "StreamLoadPutTimeMs": 6,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 183,
    "ReceiveDataTimeMs": 14,
    "CommitAndPublishTimeMs": 20
}
```

### Шаг 4. Проверьте загруженные данные {#step-4-verify-the-loaded-data-1}

Выполните следующий запрос SQL, чтобы убедиться, что данные записаны.

```SQL
mysql> select * from testdb.test_variant\G
*************************** 1. row ***************************
        id: 14186154924
      type: PushEvent
     actor: {"avatar_url":"https://avatars.githubusercontent.com/u/282080?","display_login":"brianchandotcom","gravatar_id":"","id":282080,"login":"brianchandotcom","url":"https://api.github.com/users/brianchandotcom"}
      repo: {"id":1920851,"name":"brianchandotcom/liferay-portal","url":"https://api.github.com/repos/brianchandotcom/liferay-portal"}
   payload: {"before":"abb58cc0db673a0bd5190000d2ff9c53bb51d04d","commits":[""],"distinct_size":4,"head":"91edd3c8c98c214155191feb852831ec535580ba","push_id":6027092734,"ref":"refs/heads/master","size":4}
    public: 1
created_at: 2020-11-14 02:00:00
```

### Шаг 5. Проверьте вывод типов {#step-5-verify-type-inference}

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: VARIANT subcolumn type confirmation / schema exploration -->

По умолчанию `DESC` показывает только столбец VARIANT верхнего уровня, без вложенных подстолбцов.

```sql
mysql> desc test_variant;
+------------+---------------------------+------+-------+---------+-------+
| Field      | Type                      | Null | Key   | Default | Extra |
+------------+---------------------------+------+-------+---------+-------+
| id         | bigint                    | No   | true  | NULL    |       |
| type       | varchar(30)               | Yes  | false | NULL    | NONE  |
| actor      | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| repo       | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| payload    | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| public     | boolean                   | Yes  | false | NULL    | NONE  |
| created_at | datetime                  | Yes  | false | NULL    | NONE  |
+------------+---------------------------+------+-------+---------+-------+
7 rows in set
```

Строка описания типа VARIANT содержит свойства столбца. Здесь она сокращена до `variant<PROPERTIES (...)>`.

После включения `describe_extend_variant_column` можно просмотреть типы подстолбцов, выведенные на основе данных в столбце VARIANT.

```sql
mysql> set describe_extend_variant_column = true;
Query OK, 0 rows affected (0.00 sec)

mysql> desc test_variant;
+-----------------------+---------------------------+------+-------+---------+-------+
| Field                 | Type                      | Null | Key   | Default | Extra |
+-----------------------+---------------------------+------+-------+---------+-------+
| id                    | bigint                    | No   | true  | NULL    |       |
| type                  | varchar(30)               | Yes  | false | NULL    | NONE  |
| actor                 | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| repo                  | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| payload               | variant<PROPERTIES (...)> | Yes  | false | NULL    | NONE  |
| public                | boolean                   | Yes  | false | NULL    | NONE  |
| created_at            | datetime                  | Yes  | false | NULL    | NONE  |
| actor.avatar_url      | text                      | Yes  | false | NULL    | NONE  |
| actor.display_login   | text                      | Yes  | false | NULL    | NONE  |
| actor.gravatar_id     | text                      | Yes  | false | NULL    | NONE  |
| actor.id              | bigint                    | Yes  | false | NULL    | NONE  |
| actor.login           | text                      | Yes  | false | NULL    | NONE  |
| actor.url             | text                      | Yes  | false | NULL    | NONE  |
| payload.before        | text                      | Yes  | false | NULL    | NONE  |
| payload.commits       | array<text>               | Yes  | false | NULL    | NONE  |
| payload.distinct_size | bigint                    | Yes  | false | NULL    | NONE  |
| payload.head          | text                      | Yes  | false | NULL    | NONE  |
| payload.push_id       | bigint                    | Yes  | false | NULL    | NONE  |
| payload.ref           | text                      | Yes  | false | NULL    | NONE  |
| payload.size          | bigint                    | Yes  | false | NULL    | NONE  |
| repo.id               | bigint                    | Yes  | false | NULL    | NONE  |
| repo.name             | text                      | Yes  | false | NULL    | NONE  |
| repo.url              | text                      | Yes  | false | NULL    | NONE  |
+-----------------------+---------------------------+------+-------+---------+-------+
23 rows in set
```

Результаты вывода типов можно также просматривать по секциям.

```sql
DESCRIBE ${table_name} PARTITION ($partition_name);
```

## Часто задаваемые вопросы {#faq}

### Вопрос 1. Из каких форматов можно загружать данные в VARIANT? {#q1-which-data-formats-does-variant-support-for-loading}

При загрузке любое строковое поле, записываемое в столбец `VARIANT`, разбирается как JSON независимо от формата файла. В примерах этого документа используются **CSV** и **JSON**. При выполнении `INSERT`, в том числе `INSERT INTO ... SELECT` с чтением из табличных функций, передавайте строковые значения в функцию `PARSE_TO_VARIANT`.

### Вопрос 2. Когда нужен формат хранения V3? {#q2-when-is-storage-format-v3-required}

Для новых таблиц со столбцами `VARIANT` сразу используйте формат хранения V3, особенно если объекты JSON содержат много полей. Более ранние форматы хранения стоит использовать только при наличии конкретной причины.

### Вопрос 3. Почему `DESC` не показывает подстолбцы, выведенные из VARIANT? {#q3-why-does-desc-not-show-the-subcolumns-inferred-from-variant}

По умолчанию `DESC` показывает только столбец VARIANT верхнего уровня. Сначала выполните следующую команду.

```sql
SET describe_extend_variant_column = true;
```

После этого повторный вызов `DESC` покажет все выведенные подстолбцы и их типы. Их также можно просматривать по секциям с помощью `DESCRIBE ${table_name} PARTITION ($partition_name)`.

### Вопрос 4. Чем отличаются инструкции создания таблицы для загрузки CSV и JSON? {#q4-how-do-the-table-creation-statements-differ-between-the-csv-and-json-loading-methods}

Инструкции создания таблицы практически одинаковы. Единственное отличие в том, что в примере с CSV явно указано `"replication_num" = "1"`. При загрузке различие заключается в том, какой заголовок передаётся в команде Stream Load.

| Формат | Ключевой заголовок |
| --- | --- |
| CSV | `-H "column_separator:\|"` |
| JSON | `-H "format:json"` |

### Вопрос 5. Как проверить, успешно ли завершилась загрузка через Stream Load? {#q5-how-do-you-confirm-whether-a-stream-load-succeeded}

Проверьте поле `Status` в ответе JSON.

- Значение `Status`, равное `Success`, означает, что загрузка прошла успешно.
- Значения `NumberLoadedRows` и `NumberTotalRows` должны совпадать, а `NumberFilteredRows` должно быть равно `0`.

### Вопрос 6. Почему `INSERT` сохраняет текст JSON как строку? {#q6-why-does-insert-store-my-json-text-as-a-string}

При выполнении `INSERT` строка преобразуется в VARIANT с помощью `CAST(string AS VARIANT)` и сохраняется без разбора. Задания загрузки, такие как Stream Load, разбирают текст JSON. При использовании `INSERT` передайте текст в функцию `PARSE_TO_VARIANT`.

```sql
INSERT INTO testdb.test_variant (id, actor)
VALUES (1, PARSE_TO_VARIANT('{"id": 282080, "login": "brianchandotcom"}'));
```
