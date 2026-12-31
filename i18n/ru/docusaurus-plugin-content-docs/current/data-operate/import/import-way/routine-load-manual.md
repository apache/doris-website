---
{
    "title": "Routine Load",
    "language": "ru",
    "description": "В Apache Doris задания Routine Load непрерывно читают данные из Kafka в форматах CSV и JSON. Поддерживаются семантика Exactly-Once, аутентификация по SSL и Kerberos и управление жизненным циклом заданий. В руководстве также описано устранение неполадок.",
    "keywords": [
        "Routine Load",
        "загрузка из Kafka в реальном времени",
        "потоковая загрузка данных в Doris",
        "непрерывная загрузка данных",
        "Exactly-Once",
        "Kafka SSL",
        "Kafka Kerberos",
        "Kafka SASL",
        "SASL_PLAINTEXT",
        "SASL_SSL",
        "загрузка JSON",
        "загрузка CSV",
        "загрузка в динамические таблицы",
        "загрузка из одного потока в несколько таблиц",
        "гибкое частичное обновление столбцов",
        "UPDATE_FLEXIBLE_COLUMNS",
        "PAUSED",
        "Routine Load PAUSED",
        "out of range",
        "kafka_broker_version_fallback",
        "property.broker.version.fallback",
        "desired_concurrent_number",
        "max_filter_ratio",
        "ErrorLogUrls",
        "ALTER ROUTINE LOAD",
        "PAUSE ROUTINE LOAD",
        "RESUME ROUTINE LOAD",
        "STOP ROUTINE LOAD"
    ]
}
---

<!-- Knowledge type: Procedures + Configuration parameters + Examples + FAQ -->
<!-- Applicable scenarios: Continuously consume data from Kafka into Doris / Real-time data ingestion / CDC streaming sync -->

Routine Load — это задание **потоковой загрузки данных** в Apache Doris, которое непрерывно читает данные из топика Kafka и записывает их в таблицу Doris. После запуска задания Doris поддерживает его непрерывную работу и в реальном времени создаёт подзадачи для чтения сообщений из указанного топика в кластере Kafka. Семантика **Exactly-Once** гарантирует отсутствие потерь и дублирования данных.

## Быстрая навигация {#quick-navigation}

Выберите раздел в зависимости от задачи.

| Задача | Раздел |
| ------- | ------- |
| Сразу запустить минимальный пример | [Быстрый старт](#quick-start) |
| Разобраться в принципах работы, переходах между состояниями и механизме автоматического восстановления | [Принципы работы](#basic-principles) |
| Найти все настраиваемые параметры FE, BE, задания и Kafka | [Справочник](#reference-manual) |
| Найти примеры для конкретного сценария, например по допустимым ошибкам, фильтрации, JSON или Kerberos | [Примеры загрузки](#import-examples) |
| Разобраться, почему задание переходит в состояние `PAUSED`, возникает ошибка `out of range` или появляются ошибки SSL | [Часто задаваемые вопросы (FAQ)](#frequently-asked-questions-faq) |

## Сценарии использования {#use-cases}

<!-- Knowledge type: Scenario description -->

Routine Load подходит для следующих сценариев.

- Непрерывная синхронизация данных из топика Kafka с Doris в реальном времени.
- Загрузка с семантикой **Exactly-Once** для предотвращения потерь и дублирования данных.
- Сопоставление столбцов, фильтрация, вычисление производных столбцов и другие преобразования загружаемых данных.
- Динамическое распределение данных из одного топика Kafka по нескольким таблицам Doris (один поток, несколько таблиц).

### Поддерживаемые источники и форматы данных {#supported-data-sources-and-formats}

Routine Load читает данные только из **кластера Kafka** и поддерживает два формата сообщений.

| Формат | Описание |
| ---- | ---- |
| CSV  | Каждое сообщение представляет собой одну строку **без символа перевода строки** в конце. |
| JSON | Один объект JSON или массив JSON из нескольких объектов. |

При загрузке CSV различайте отсутствующие значения и пустые строки.

- Отсутствующее значение обозначается как `\n`. Например, `a,\n,b` означает, что значение в среднем столбце отсутствует.
- Пустое поле задаёт пустую строку. Например, `a,,b` означает, что значение в среднем столбце — пустая строка (`''`).

### Ограничения {#limitations}

При чтении данных из Kafka с помощью Routine Load действуют следующие ограничения.

| Ограничение | Описание |
| ------ | ---- |
| Формат сообщений | Поддерживаются только текстовые форматы CSV и JSON. Каждое сообщение CSV представляет собой одну строку **без символа перевода строки** в конце. |
| Версия Kafka | По умолчанию поддерживаются Kafka 0.10.0.0 и более поздние версии. Для работы с версией Kafka ниже 0.10.0.0 (0.9.0, 0.8.2, 0.8.1, 0.8.0) укажите нужную версию в параметре конфигурации BE `kafka_broker_version_fallback` или задайте её непосредственно в `property.broker.version.fallback` при создании задания. При использовании более старой версии некоторые новые возможности Routine Load могут быть недоступны, например задание смещений в партициях Kafka по времени. |

## Принципы работы {#basic-principles}

Routine Load непрерывно читает данные из топика Kafka и записывает их в Doris. При создании задания Routine Load в Doris формируется долгоживущее задание загрузки, состоящее из нескольких подзадач.

- **Задание загрузки** — долгоживущее задание Routine Load, которое непрерывно читает данные из источника.
- **Подзадача загрузки** — часть задания, которая непосредственно читает данные. Каждая подзадача выполняется как отдельная транзакция.

На схеме показано, как работает Routine Load.

![Routine Load](/images/routine-load.png)

Загрузка выполняется в следующем порядке.

1. Клиент отправляет в FE запрос на создание задания Routine Load. FE создаёт долгоживущее задание загрузки (Routine Load Job) через Routine Load Manager.
2. FE с помощью Job Scheduler разбивает задание Routine Load на несколько подзадач. Затем Task Scheduler распределяет их по узлам BE.
3. Когда подзадача Routine Load на BE завершает загрузку, она фиксирует транзакцию в FE и обновляет метаданные задания.
4. После фиксации транзакции подзадачи Routine Load создаются новые подзадачи или повторно запускаются подзадачи, у которых истекло время ожидания.
5. Task Scheduler непрерывно планирует выполнение вновь создаваемых подзадач Routine Load.

### Механизм автоматического восстановления {#auto-recovery-mechanism}

<!-- Knowledge type: State machine / Operations rules -->

Для обеспечения высокой доступности заданий в Routine Load предусмотрен механизм автоматического восстановления. Если выполнение задания неожиданно приостанавливается, поток планировщика Routine Load Scheduler пытается автоматически его возобновить. После временного сбоя Kafka задание может возобновиться без вмешательства оператора.

В таблице указано, когда задание восстанавливается автоматически и когда требуется вмешательство оператора.

| Причина приостановки | Автоматическое восстановление | Рекомендуемое действие |
| -------------- | ------------ | -------- |
| Временная недоступность брокера Kafka, колебания сетевой задержки | Да | Планировщик повторяет попытки, увеличивая задержку между ними до 5 минут. |
| Пользователь вручную выполняет `PAUSE ROUTINE LOAD` | Нет | Выполните `RESUME ROUTINE LOAD` вручную. |
| Проблема с качеством данных (превышен порог `max_filter_ratio` или `max_error_number`) | Нет | Изучите журнал по ссылке из `ErrorLogUrls`, исправьте данные или скорректируйте параметры, затем выполните `RESUME`. |
| Смещение за пределами допустимого диапазона или некорректный путь JSON | Нет | Исправьте смещение или путь JSON, прежде чем возобновить задание. |

Чтобы определить, попытается ли планировщик возобновить приостановленное задание, проверьте код ошибки в поле `ReasonOfStateChanged`, например `ErrorReason{code=errCode = 105, msg='...'}`. Планировщик не повторяет попытки при кодах 100 (ручная приостановка), 102 (слишком много строк с ошибками) и 105 (ошибка, которую нужно сначала устранить, например выход смещения за допустимый диапазон или некорректный путь JSON). При всех остальных кодах планировщик повторяет попытку.

## Быстрый старт {#quick-start}

<!-- Knowledge type: Procedures -->

В этом разделе на минимальном рабочем примере показано, как создать задание Routine Load для загрузки из Kafka, посмотреть его состояние, приостановить, возобновить, изменить и остановить его.

### Создание задания загрузки {#create-an-import-job}

Команда [CREATE ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/CREATE-ROUTINE-LOAD) создаёт долгоживущее задание Routine Load. Routine Load поддерживает чтение данных в форматах CSV и JSON.

#### Загрузка данных CSV {#import-csv-data}

1. Подготовьте пример данных для Kafka.

    ```bash
    kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic test-routine-load-csv --from-beginning
    1,Emily,25
    2,Benjamin,35
    3,Olivia,28
    4,Alexander,60
    5,Ava,17
    6,William,69
    7,Sophia,32
    8,James,64
    9,Emma,37
    10,Liam,64
    ```

2. Создайте целевую таблицу.

    ```sql
    CREATE TABLE testdb.test_routineload_tbl(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. Создайте задание Routine Load.

    ```sql
    CREATE ROUTINE LOAD testdb.example_routine_load_csv ON test_routineload_tbl
    COLUMNS TERMINATED BY ",",
    COLUMNS(user_id, name, age)
    FROM KAFKA(
        "kafka_broker_list" = "192.168.88.62:9092",
        "kafka_topic" = "test-routine-load-csv",
        "property.kafka_default_offsets" = "OFFSET_BEGINNING"
    );
    ```

#### Загрузка данных JSON {#import-json-data}

1. Подготовьте пример данных для Kafka.

    ```bash
    kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic test-routine-load-json --from-beginning
    {"user_id":1,"name":"Emily","age":25}
    {"user_id":2,"name":"Benjamin","age":35}
    {"user_id":3,"name":"Olivia","age":28}
    {"user_id":4,"name":"Alexander","age":60}
    {"user_id":5,"name":"Ava","age":17}
    {"user_id":6,"name":"William","age":69}
    {"user_id":7,"name":"Sophia","age":32}
    {"user_id":8,"name":"James","age":64}
    {"user_id":9,"name":"Emma","age":37}
    {"user_id":10,"name":"Liam","age":64}
    ```

2. Создайте целевую таблицу.

    ```sql
    CREATE TABLE testdb.test_routineload_tbl(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. Создайте задание Routine Load.

    ```sql
    CREATE ROUTINE LOAD testdb.example_routine_load_json ON test_routineload_tbl
    COLUMNS(user_id,name,age)
    PROPERTIES(
        "format"="json",
        "jsonpaths"="[\"$.user_id\",\"$.name\",\"$.age\"]"
    )
    FROM KAFKA(
        "kafka_broker_list" = "192.168.88.62:9092",
        "kafka_topic" = "test-routine-load-json",
        "property.kafka_default_offsets" = "OFFSET_BEGINNING"
    );
    ```

:::info Примечание
Чтобы загрузить объект JSON, расположенный в корне файла JSON, задайте для `jsonpaths` значение `$.` с помощью `PROPERTIES("jsonpaths"="$.")`.
:::

### Просмотр состояния загрузки {#view-import-status}

Состояние Routine Load можно просматривать на двух уровнях.

- **Задание загрузки**. Доступны сведения о целевой таблице, количестве подзадач, задержке загрузки, конфигурации и результатах загрузки.
- **Подзадача загрузки**. Доступны состояние подзадачи, ход чтения данных и сведения об узле BE, на который направлена подзадача.

#### Просмотр задания загрузки {#view-the-load-job}

Для просмотра задания загрузки используйте команду [SHOW ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD). Она выводит основные сведения о текущем задании, включая целевую таблицу, задержку загрузки, конфигурацию и сведения об ошибках.

Следующая команда показывает состояние задания `testdb.example_routine_load_csv`.

```sql
mysql> SHOW ROUTINE LOAD FOR testdb.example_routine_load\G
*************************** 1. row ***************************
                  Id: 12025
                Name: example_routine_load
          CreateTime: 2024-01-15 08:12:42
           PauseTime: NULL
             EndTime: NULL
              DbName: default_cluster:testdb
           TableName: test_routineload_tbl
        IsMultiTable: false
               State: RUNNING
      DataSourceType: KAFKA
      CurrentTaskNum: 1
       JobProperties: {"max_batch_rows":"200000","timezone":"America/New_York","send_batch_parallelism":"1","load_to_single_tablet":"false","column_separator":"','","line_delimiter":"\n","current_concurrent_number":"1","delete":"*","partial_columns":"false","merge_type":"APPEND","exec_mem_limit":"2147483648","strict_mode":"false","jsonpaths":"","max_batch_interval":"10","max_batch_size":"104857600","fuzzy_parse":"false","partitions":"*","columnToColumnExpr":"user_id,name,age","whereExpr":"*","desired_concurrent_number":"5","precedingFilter":"*","format":"csv","max_error_number":"0","max_filter_ratio":"1.0","json_root":"","strip_outer_array":"false","num_as_string":"false"}
DataSourceProperties: {"topic":"test-topic","currentKafkaPartitions":"0","brokerList":"192.168.88.62:9092"}
    CustomProperties: {"kafka_default_offsets":"OFFSET_BEGINNING","group.id":"example_routine_load_73daf600-884e-46c0-a02b-4e49fdf3b4dc"}
           Statistic: {"receivedBytes":28,"runningTxns":[],"errorRows":0,"committedTaskNum":3,"loadedRows":3,"loadRowsRate":0,"abortedTaskNum":0,"errorRowsAfterResumed":0,"totalRows":3,"unselectedRows":0,"receivedBytesRate":0,"taskExecuteTimeMs":30069}
            Progress: {"0":"2"}
                 Lag: {"0":0}
ReasonOfStateChanged:
        ErrorLogUrls:
            OtherMsg:
                User: root
             Comment:
1 row in set (0.00 sec)
```

#### Просмотр подзадач загрузки {#view-the-load-subtasks}

Для просмотра подзадач загрузки используйте команду [SHOW ROUTINE LOAD TASK](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD-TASK). Укажите задание Routine Load с помощью `WHERE JobName = <job_name>` или `FOR [<db>.]<job_name>` (если опустить `<db>`, используется текущая база данных). Команда выводит сведения о подзадачах текущего задания, в том числе их состояние и идентификаторы узлов BE, на которые они направлены.

Следующая команда показывает подзадачи задания `testdb.example_routine_load_csv`.

```sql
mysql> SHOW ROUTINE LOAD TASK WHERE jobname = 'example_routine_load_csv';
+-----------------------------------+-------+-----------+-------+---------------------+---------------------+---------+-------+----------------------+
| TaskId                            | TxnId | TxnStatus | JobId | CreateTime          | ExecuteStartTime    | Timeout | BeId  | DataSourceProperties |
+-----------------------------------+-------+-----------+-------+---------------------+---------------------+---------+-------+----------------------+
| 8cf47e6a68ed4da3-8f45b431db50e466 | 195   | PREPARE   | 12177 | 2024-01-15 12:20:41 | 2024-01-15 12:21:01 | 20      | 10429 | {"4":1231,"9":2603}  |
| f2d4525c54074aa2-b6478cf8daaeb393 | 196   | PREPARE   | 12177 | 2024-01-15 12:20:41 | 2024-01-15 12:21:01 | 20      | 12109 | {"1":1225,"6":1216}  |
| cb870f1553864250-975279875a25fab6 | -1    | NULL      | 12177 | 2024-01-15 12:20:52 | NULL                | 20      | -1    | {"2":7234,"7":4865}  |
| 68771fd8a1824637-90a9dac2a7a0075e | -1    | NULL      | 12177 | 2024-01-15 12:20:52 | NULL                | 20      | -1    | {"3":1769,"8":2982}  |
| 77112dfea5e54b0a-a10eab3d5b19e565 | 197   | PREPARE   | 12177 | 2024-01-15 12:21:02 | 2024-01-15 12:21:02 | 20      | 12098 | {"0":3000,"5":2622}  |
+-----------------------------------+-------+-----------+-------+---------------------+---------------------+---------+-------+----------------------+
```

Можно также использовать следующий синтаксис.

```sql
mysql> SHOW ROUTINE LOAD TASK FOR testdb.example_routine_load_csv;
```

Если новые строки не появляются, [проверьте состояние и ход выполнения задания](#why-did-routine-load-stop-loading-data). Если строки загружаются, но отставание растёт, [проверьте, как изменение настройки влияет на пропускную способность](#how-do-i-test-a-throughput-change).

### Приостановка задания загрузки {#pause-an-import-job}

Чтобы приостановить задание загрузки, выполните [PAUSE ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/PAUSE-ROUTINE-LOAD). Задание перейдёт в состояние `PAUSED` и останется доступным для возобновления командой `RESUME ROUTINE LOAD`.

```sql
PAUSE ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

### Возобновление задания загрузки {#resume-an-import-job}

Для возобновления задания, загружающего данные в одну таблицу, требуется право `LOAD_PRIV` на целевую таблицу. Для задания, загружающего данные в несколько таблиц, требуется право `LOAD_PRIV` на базу данных.

Задание загрузки в состоянии `PAUSED` можно возобновить командой [RESUME ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/RESUME-ROUTINE-LOAD).

```sql
RESUME ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

Чтобы убедиться, что загрузка возобновилась, см. раздел [Как возобновить приостановленное задание?](#how-do-i-resume-a-paused-job).

### Изменение задания загрузки {#modify-an-import-job}

Существующее задание можно изменить командой [ALTER ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/ALTER-ROUTINE-LOAD). Перед изменением сначала приостановите задание командой `PAUSE ROUTINE LOAD`. После внесения изменений возобновите его командой `RESUME ROUTINE LOAD`.

В следующем примере меняются параметр требуемого параллелизма `desired_concurrent_number` и сведения о топике Kafka.

```sql
ALTER ROUTINE LOAD FOR testdb.example_routine_load_csv
PROPERTIES(
    "desired_concurrent_number" = "3"
)
FROM KAFKA(
    "kafka_broker_list" = "192.168.88.60:9092",
    "kafka_topic" = "test-topic"
);
```

### Отмена задания загрузки {#cancel-an-import-job}

Команда [STOP ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/STOP-ROUTINE-LOAD) останавливает и удаляет задание Routine Load. **Удалённое задание восстановить невозможно**. Команда `SHOW ROUTINE LOAD` больше не выводит его.

```sql
STOP ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

### Привязка вычислительной группы {#bind-a-compute-group}

В **режиме раздельного хранения и вычислений** Routine Load выбирает вычислительную группу в следующем порядке.

1. Группа, указанная в инструкции `use db@cluster`.
2. Группа, указанная в свойстве пользователя `default_compute_group`.
3. Одна из групп, доступных текущему пользователю.

В **режиме совмещённого хранения и вычислений** выбирается вычислительная группа, указанная в свойстве пользователя `resource_tags.location`. Если в свойствах пользователя группа не указана, используется группа с именем `default`.

:::caution Внимание
Вычислительную группу для задания Routine Load **можно указать только при создании**. После создания задания изменить привязанную группу невозможно.
:::

## Справочник {#reference-manual}

<!-- Knowledge type: Configuration parameters + Syntax reference -->

### Синтаксис команды загрузки {#import-command-syntax}

Для создания долгоживущего задания Routine Load используется следующий синтаксис.

```sql
CREATE ROUTINE LOAD [<db_name>.]<job_name> [ON <tbl_name>]
[merge_type]
[load_properties]
[job_properties]
FROM KAFKA [data_source_properties]
[COMMENT "<comment>"]
```

Команда состоит из следующих частей.

| Часть команды | Описание |
| ---------------------- | ------------------------------------------------------------ |
| db_name                | База данных, в которой создаётся задание загрузки. |
| job_name               | Имя создаваемого задания загрузки. В пределах одной базы данных имена заданий должны быть уникальными. |
| tbl_name               | Имя целевой таблицы. Необязательный параметр. Если он не задан, таблица выбирается динамически, а данные в Kafka должны содержать её имя. |
| merge_type             | Режим слияния данных. По умолчанию APPEND.<p>Доступны три варианта.</p><p>- APPEND — загрузка с добавлением данных.</p><p>- MERGE — загрузка со слиянием данных.</p><p>- DELETE — все загружаемые данные подлежат удалению.</p> |
| load_properties        | Описание загрузки, которое включает следующие предложения.<p>- Предложение column_separator</p><p>- Предложение columns_mapping</p><p>- Предложение preceding_filter</p><p>- Предложение where_predicates</p><p>- Предложение partitions</p><p>- Предложение delete_on</p><p>- Предложение order_by</p> |
| job_properties         | Общие параметры загрузки Routine Load. |
| data_source_properties | Свойства источника данных Kafka. |
| comment                | Комментарий к заданию загрузки. |

### Параметры загрузки {#import-parameter-description}

#### Параметры конфигурации FE {#fe-configuration-parameters}

| Параметр | По умолчанию | Динамический | Только ведущий FE | Описание |
| -------- | ------ | -------- | ------------------ | -------- |
| max_routine_load_task_concurrent_num | 256 | Да | Да | Ограничивает число подзадач задания Routine Load, которые могут выполняться одновременно. Рекомендуется сохранять значение по умолчанию. Слишком большое значение может привести к запуску чрезмерного числа параллельных подзадач и повышенному расходу ресурсов кластера. |
| max_routine_load_task_num_per_be | 1024 | Да | Да | Максимальное число параллельных подзадач Routine Load на узел BE. Значение `max_routine_load_task_num_per_be` не должно превышать значение параметра BE `max_routine_load_thread_pool_size` (по умолчанию 1024). |
| max_routine_load_job_num | 100 | Да | Да | Ограничивает максимальное число заданий Routine Load, включая задания в состояниях NEED_SCHEDULE, RUNNING и PAUSED. |
| period_of_auto_resume_min | 10 (минут) | Да | Да | Если с последней автоматической попытки прошло указанное время, со следующей попытки начинается новый цикл с увеличивающимися задержками. |
| routine_load_adaptive_min_batch_interval_sec | 360 (секунд) | Да | Да | Минимальный лимит времени на обработку пакета при [адаптивном формировании пакетов](../load-best-practices/routine-load-best-practices.md#213-adaptive-batching). Параметр влияет на все задания Routine Load. |

#### Параметры конфигурации BE {#be-configuration-parameters}

| Параметр | По умолчанию | Динамический | Описание |
| -------- | ------ | -------- | ---- |
| max_consumer_num_per_group | 3 | Да | Максимальное число потребителей, которых одна подзадача может создать для чтения данных. |

#### Параметры конфигурации загрузки {#import-configuration-parameters}

При создании задания Routine Load параметры загрузки можно задать в соответствующих частях команды `CREATE ROUTINE LOAD`.

##### Предложение tbl_name {#tbl_name-clause}

Задаёт имя целевой таблицы. Этот параметр необязателен.

Если параметр не задан, действует режим **динамического выбора таблицы**. Данные в Kafka при этом должны содержать имя таблицы. Извлечь динамическое имя таблицы можно только из значения сообщения Kafka (Value). Для JSON используется формат `table_name|{"col1": "val1", "col2": "val2"}`, где `tbl_name` — имя таблицы, а `|` отделяет его от данных. Для CSV применяется аналогичный формат, например `table_name|val1,val2,val3`.

:::caution Внимание
Загрузка выполняется, только если `table_name` точно совпадает с именем таблицы в Doris. Для динамических таблиц параметр `column_mapping` не поддерживается.
:::

##### Предложение merge_type {#merge_type-clause}

Предложение `merge_type` задаёт режим слияния данных. Доступны три варианта.

- **APPEND** — загрузка с добавлением данных.
- **MERGE** — загрузка со слиянием данных. Применяется только к модели Unique Key. Для установки признака удаления в столбце Delete Flag необходимо использовать предложение `[DELETE ON]`.
- **DELETE** — все загружаемые данные подлежат удалению.

##### Предложение load_properties {#load_properties-clause}

Предложение `load_properties` описывает свойства загружаемых данных. Ниже приведён его синтаксис.

```sql
[COLUMNS TERMINATED BY <column_separator>,]
[COLUMNS (<column1_name>[, <column2_name>, <column_mapping>, ...]),]
[WHERE <where_expr>,]
[PARTITION(<partition1_name>, [<partition2_name>, <partition3_name>, ...]),]
[DELETE ON <delete_expr>,]
[ORDER BY <order_by_column1>[, <order_by_column2>, <order_by_column3>, ...]]
```

В таблице перечислены параметры каждого предложения.

| Предложение | Параметр | Описание |
| --------------------- | ------------------ | ------------------------------------------------------------ |
| COLUMNS TERMINATED BY | `<column_separator>` | Задаёт разделитель столбцов. По умолчанию используется `\t`. Чтобы задать запятую в качестве разделителя, используйте `COLUMN TERMINATED BY ","`. Отсутствующие значения и пустые строки обрабатываются по следующим правилам.<p>- Отсутствующее значение обозначается как `\n`. Запись `a,\n,b` означает, что значение в среднем столбце отсутствует.</p><p>- Пустое поле задаёт пустую строку. Запись `a,,b` означает, что значение в среднем столбце — пустая строка (`''`).</p> |
| COLUMNS               | `<column_name>`    | Задаёт имя соответствующего столбца. Например, для загрузки в столбцы `(k1, k2, k3)` используйте `COLUMNS(k1, k2, k3)`. Предложение COLUMNS можно опустить в следующих случаях.<p>- Столбцы CSV соответствуют столбцам таблицы один к одному.</p><p>- Имена ключей в JSON совпадают с именами столбцов таблицы.</p> |
| &nbsp;                | `<column_mapping>` | Сопоставление столбцов позволяет фильтровать и преобразовывать столбцы при загрузке. Например, целевой столбец k4 вычисляется по столбцу k3 по формуле k3+1 с помощью `COLUMNS(k1, k2, k3, k4 = k3 + 1)`. Подробнее см. раздел [Преобразование данных](../../import/load-data-convert). |
| WHERE                 | `<where_expr>`     | Отбирает загружаемые данные по условию. Например, для загрузки только данных с age > 30 используйте `WHERE age > 30`. |
| PARTITION             | `<partition_name>` | Указывает, в какие партиции целевой таблицы загружать данные. Если параметр не задан, данные автоматически загружаются в соответствующие партиции. Например, для загрузки в партиции p1 и p2 используйте `PARTITION(p1, p2)`. |
| DELETE ON             | `<delete_expr>`    | В режиме загрузки MERGE выражение `delete_expr` отмечает столбцы, подлежащие удалению. Например, для удаления столбцов с age > 30 при MERGE используйте `DELETE ON age > 30`. |
| ORDER BY              | `<order_by_column>` | Действует только для модели Unique Key. Задаёт столбец последовательности в загружаемых данных для обеспечения их порядка. Чтобы выбрать `create_time` в качестве столбца последовательности, используйте `ORDER BY create_time`. Подробнее см. раздел [Обновление данных / Столбец последовательности](../../../data-operate/update/update-of-unique-model). |

##### Предложение job_properties {#job_properties-clause}

При создании задания Routine Load его свойства можно задать с помощью предложения `job_properties`. Ниже приведён его синтаксис.

```sql
PROPERTIES ("<key1>" = "<value1>"[, "<key2>" = "<value2>" ...])
```

В таблице перечислены параметры предложения `job_properties`.

**Изменения по версиям**

- Верхний предел `max_batch_size` увеличен с 1 GB до 10 GB в Doris 2.1.1.
- Значение этого параметра по умолчанию увеличено со 100 MB до 1 GB в Doris 2.1.5 и 3.0.0.
- Верхний предел 10 GB и значение по умолчанию 1 GB действуют во всех версиях веток 3.x, 4.x и dev.

| Параметр | Описание |
| ---- | ---- |
| desired_concurrent_number | <p>Значение по умолчанию — 256.</p><p>По умолчанию требуемый параллелизм задания задаётся параметром FE `max_routine_load_task_concurrent_num`. Планировщик рассчитывает число подзадач по формуле ниже.</p><p>`min(topic_partition_num, desired_concurrent_number, max_routine_load_task_concurrent_num)`, где используются следующие значения.</p><p>- `topic_partition_num` — количество партиций Kafka, на которые подписано задание.</p><p>- `desired_concurrent_number` — значение этого параметра.</p><p>- `max_routine_load_task_concurrent_num` — максимальное число параллельных подзадач Routine Load, заданное в FE.</p> |
| max_batch_interval | Максимальное время чтения данных каждой подзадачей в секундах. Значение должно быть больше 0. По умолчанию используется 60. Параметры `max_batch_interval`, `max_batch_rows` и `max_batch_size` задают пороги выполнения подзадачи. Достаточно достичь одного из этих порогов, чтобы текущая подзадача загрузки завершилась и была создана новая. |
| max_batch_rows | Максимальное число сообщений Kafka, которое может прочитать каждая подзадача. Значение должно быть не меньше 200000. По умолчанию используется 20000000. Параметры `max_batch_interval`, `max_batch_rows` и `max_batch_size` задают пороги выполнения подзадачи. Достаточно достичь одного из этих порогов, чтобы текущая подзадача загрузки завершилась и была создана новая. |
| max_batch_size | Максимальное число байтов, которое может прочитать каждая подзадача. Значение задаётся в байтах. Допустимый диапазон — от 100 MB до 10 GB (от 104857600 до 10737418240 байт включительно). По умолчанию используется 1 GB. Параметры `max_batch_interval`, `max_batch_rows` и `max_batch_size` задают пороги выполнения подзадачи. Достаточно достичь одного из этих порогов, чтобы текущая подзадача загрузки завершилась и была создана новая. |
| max_error_number | Максимальное допустимое число строк с ошибками в окне выборки. Значение должно быть не меньше 0. По умолчанию используется 0 (строки с ошибками не допускаются). Размер окна выборки равен `max_batch_rows * 10`. Если число строк с ошибками в окне выборки превышает `max_error_number`, задание Routine Load приостанавливается. Причину проблем с качеством данных нужно выяснить вручную. Сведения об ошибках доступны по ссылке из поля `ErrorLogUrls` в результате команды [SHOW ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD). Строки, отфильтрованные условием WHERE, не учитываются как строки с ошибками. |
| strict_mode | Определяет, включён ли строгий режим. По умолчанию он выключен. В строгом режиме при загрузке фильтруются результаты преобразования типов столбцов. Если исходное значение не было NULL и стало NULL после преобразования типа столбца, оно отфильтровывается.<p>Правила фильтрации</p><p>- Строгий режим не влияет на производные столбцы, значения которых вычисляются с помощью функций.</p><p>- Если требуется преобразование типа столбца, данные неподходящего типа отфильтровываются. Их можно посмотреть по ссылке из поля `ErrorLogUrls` в результате команды [SHOW ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD).</p><p>- Если у типа загружаемого столбца ограничен диапазон значений, строгий режим не влияет на обработку значений, которые успешно прошли преобразование типа и оказались за пределами этого диапазона. Например, для типа `decimal(1,0)` исходное значение 10 проходит преобразование типа и оказывается за пределами объявленного для столбца диапазона. Подробнее см. раздел [Строгий режим](../../../data-operate/import/handling-messy-data#strict-mode-strict_mode).</p> |
| timezone | Задаёт часовой пояс задания загрузки. По умолчанию используется значение параметра часового пояса сеанса. Этот параметр влияет на результаты всех функций, которые при загрузке используют часовой пояс. |
| format | Задаёт формат загружаемых данных. По умолчанию используется CSV. Поддерживается также JSON. |
| jsonpaths | При загрузке JSON параметр `jsonpaths` задаёт поля, которые нужно извлечь из данных JSON. Пример настройки — `"jsonpaths" = "[\"$.userid\",\"$.username\",\"$.age\",\"$.city\"]"` |
| json_root | При загрузке JSON параметр `json_root` задаёт корневой узел данных JSON. Doris извлекает и разбирает элементы из корневого узла, указанного в `json_root`. По умолчанию значение пустое. Пример настройки — `"json_root" = "$.RECORDS"` |
| strip_outer_array | При загрузке JSON параметр `strip_outer_array` со значением true указывает, что данные представлены в виде массива и каждый его элемент обрабатывается как отдельная строка. По умолчанию используется false. Данные JSON в Kafka часто представлены в виде массива и заключены во внешние квадратные скобки `[]`. В этом случае можно задать `"strip_outer_array" = "true"`. Например, следующие данные разбираются на две строки — `[{"user_id":1,"name":"Emily","age":25},{"user_id":2,"name":"Benjamin","age":35}]` |
| send_batch_parallelism | Задаёт степень параллелизма при отправке пакетов данных. Если заданное значение превышает значение параметра конфигурации BE `max_send_batch_parallelism_per_job`, узел BE, выполняющий роль координатора, использует значение `max_send_batch_parallelism_per_job`. |
| load_to_single_tablet | Позволяет загружать данные подзадачи только в один таблет соответствующей партиции. По умолчанию используется false. Параметр можно задать только при загрузке данных в таблицу OLAP со случайным распределением по бакетам. |
| partial_columns | Определяет, включено ли частичное обновление столбцов. По умолчанию используется false. Параметр можно задать только для таблицы модели Unique с Merge on Write. При загрузке из одного потока в несколько таблиц этот параметр не поддерживается. Подробнее см. раздел [Частичное обновление столбцов](../../../data-operate/update/partial-column-update.md). |
| unique_key_update_mode | Задаёт режим обновления таблицы Unique Key (поддерживается начиная с Doris 4.0.4 в ветке 4.0, а также в 4.1.0 и более поздних версиях). Доступные варианты<ul><li>`UPSERT` (по умолчанию) — стандартная вставка или обновление целой строки.</li><li>`UPDATE_FIXED_COLUMNS` — частичное обновление столбцов, при котором во всех строках обновляются одни и те же столбцы. Эквивалентно `partial_columns=true`.</li><li>`UPDATE_FLEXIBLE_COLUMNS` — гибкое частичное обновление столбцов, при котором в каждой строке могут обновляться разные столбцы. Требуется формат JSON, а для таблицы должно быть задано `enable_unique_key_skip_bitmap_column=true`. Режим несовместим с `jsonpaths`, `fuzzy_parse` и предложением `COLUMNS`.</li></ul>Подробнее см. раздел [Частичное обновление столбцов](../../../data-operate/update/partial-column-update#flexible-column-update). |
| partial_update_new_key_behavior | Определяет, как обрабатывать новые строки при частичном обновлении столбцов таблицы Unique с Merge on Write. Доступны два варианта — `APPEND` и `ERROR`.<br/>- `APPEND` разрешает вставку новых строк.<br/>- `ERROR` прерывает загрузку с ошибкой при попытке вставить новую строку. |
| max_filter_ratio | Максимальная допустимая доля отфильтрованных строк в окне выборки. Значение должно быть не меньше 0 и не больше 1. По умолчанию используется 1.0. Задание всё равно может быть приостановлено, если число строк с ошибками превышает `max_error_number` (по умолчанию `0`). Размер окна выборки равен `max_batch_rows * 10`. Если отношение числа строк с ошибками к общему числу строк в окне выборки превышает `max_filter_ratio`, задание Routine Load приостанавливается. Причину проблем с качеством данных нужно выяснить вручную. Строки, отфильтрованные условием WHERE, не учитываются как строки с ошибками. |
| enclose | Задаёт символ обрамления поля. Если поля CSV содержат разделители строк или столбцов, однобайтовый символ обрамления позволяет избежать непреднамеренного разбиения полей. Например, если разделитель столбцов — `,`, а символ обрамления — `'`, то в записи `a,'b,c'` значение `b,c` разбирается как одно поле. |
| escape | Задаёт символ экранирования. Он нужен, чтобы экранировать символы внутри поля, совпадающие с символом обрамления. Например, если в записи `a,'b,'c'` используется символ обрамления `'`, то для чтения `b,'c` как одного поля необходимо задать однобайтовый символ экранирования (например, `\`) и записать данные как `a,'b,\'c'`. |

#### Предложение data_source_properties {#data_source_properties-clause}

При создании задания Routine Load свойства источника данных Kafka можно задать с помощью предложения `data_source_properties`. Ниже приведён его синтаксис.

```sql
FROM KAFKA ("<key1>" = "<value1>"[, "<key2>" = "<value2>" ...])
```

В таблице перечислены параметры предложения `data_source_properties`.

| Параметр | Описание |
| ---- | ---- |
| kafka_broker_list | Задаёт данные для подключения к брокерам Kafka в формате `<kafka_broker_ip>:<kafka port>`. Адреса нескольких брокеров разделяются запятыми, например `"kafka_broker_list" = "<broker1_ip>:9092,<broker2_ip>:9092"` |
| kafka_topic | Задаёт топик Kafka для подписки. Одно задание загрузки может читать данные только из одного топика Kafka. |
| kafka_partitions | Задаёт партиции Kafka для подписки. Если параметр не задан, по умолчанию читаются все партиции. |
| kafka_offsets | Начальное смещение для чтения партиции Kafka. Если указано время, чтение начинается с самого позднего смещения, время которого не меньше указанного. Можно задать конкретное смещение не меньше 0 или использовать один из следующих форматов.<p>- `OFFSET_BEGINNING` — подписка с позиции, с которой доступны данные.</p><p>- `OFFSET_END` — подписка с конца.</p><p>- Время, например `"2021-05-22 11:00:00"`.</p><p>Если параметр не задан, подписка на все партиции топика по умолчанию начинается с `OFFSET_END`. Несколько начальных смещений можно перечислить через запятую, например `"kafka_offsets" = "101,0,OFFSET_BEGINNING,OFFSET_END"` или `"kafka_offsets" = "2021-05-22 11:00:00,2021-05-22 11:00:00"`.</p><p>Формат времени нельзя использовать вместе с форматом OFFSET.</p> |
| property | Задаёт пользовательские параметры Kafka и соответствует параметру `--property` командной оболочки Kafka. Если в качестве значения параметра используется файл, добавьте к значению префикс `FILE:`. Файл можно создать командой [CREATE FILE](../../../sql-manual/sql-statements/security/CREATE-FILE). Другие поддерживаемые параметры перечислены в настройках клиента в официальном документе librdkafka [CONFIGURATION](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md). Примеры настроек — `"property.client.id" = "12345"`, `"property.group.id" = "group_id_0"`, `"property.ssl.ca.location" = "FILE:ca.pem"`. |

В `data_source_properties` можно настроить безопасный доступ к Kafka с помощью параметров property. Doris поддерживает несколько протоколов безопасности Kafka, включая plaintext (по умолчанию), SSL, PLAIN и Kerberos.

### Состояние загрузки {#import-status}

Чтобы посмотреть состояние задания загрузки, выполните команду `SHOW ROUTINE LOAD`.

```sql
SHOW [ALL] ROUTINE LOAD [FOR jobName];
```

Пример результата

```sql
mysql> SHOW ROUTINE LOAD FOR testdb.example_routine_load\G
*************************** 1. row ***************************
                  Id: 12025
                Name: example_routine_load
          CreateTime: 2024-01-15 08:12:42
           PauseTime: NULL
             EndTime: NULL
              DbName: default_cluster:testdb
           TableName: test_routineload_tbl
        IsMultiTable: false
               State: RUNNING
      DataSourceType: KAFKA
      CurrentTaskNum: 1
       JobProperties: {"max_batch_rows":"200000","timezone":"America/New_York","send_batch_parallelism":"1","load_to_single_tablet":"false","column_separator":"','","line_delimiter":"\n","current_concurrent_number":"1","delete":"*","partial_columns":"false","merge_type":"APPEND","exec_mem_limit":"2147483648","strict_mode":"false","jsonpaths":"","max_batch_interval":"10","max_batch_size":"104857600","fuzzy_parse":"false","partitions":"*","columnToColumnExpr":"user_id,name,age","whereExpr":"*","desired_concurrent_number":"5","precedingFilter":"*","format":"csv","max_error_number":"0","max_filter_ratio":"1.0","json_root":"","strip_outer_array":"false","num_as_string":"false"}
DataSourceProperties: {"topic":"test-topic","currentKafkaPartitions":"0","brokerList":"192.168.88.62:9092"}
    CustomProperties: {"kafka_default_offsets":"OFFSET_BEGINNING","group.id":"example_routine_load_73daf600-884e-46c0-a02b-4e49fdf3b4dc"}
           Statistic: {"receivedBytes":28,"runningTxns":[],"errorRows":0,"committedTaskNum":3,"loadedRows":3,"loadRowsRate":0,"abortedTaskNum":0,"errorRowsAfterResumed":0,"totalRows":3,"unselectedRows":0,"receivedBytesRate":0,"taskExecuteTimeMs":30069}
            Progress: {"0":"2"}
                 Lag: {"0":0}
ReasonOfStateChanged:
        ErrorLogUrls:
            OtherMsg:
                User: root
             Comment:
1 row in set (0.00 sec)
```

В результате возвращаются следующие столбцы.

| Столбец результата | Описание |
| -------------------- | ------------------------------------------------------------ |
| Id                   | Идентификатор задания, который Doris назначает автоматически. |
| Name                 | Имя задания. |
| CreateTime           | Время создания задания. |
| PauseTime            | Время последней приостановки задания. |
| EndTime              | Время завершения задания. |
| DbName               | Имя соответствующей базы данных. |
| TableName            | Имя соответствующей таблицы. Для заданий с динамическим выбором нескольких таблиц выводится `multi-table`. |
| IsMultiTable         | Признак загрузки в несколько таблиц (один поток, несколько таблиц). |
| State                | Текущее состояние задания. Возможны 5 состояний. См. раздел [Состояния задания и переходы между ними](#job-state-machine) ниже. |
| DataSourceType       | Тип источника данных — KAFKA. |
| CurrentTaskNum       | Текущее количество подзадач. |
| JobProperties        | Параметры задания. |
| DataSourceProperties | Параметры источника данных. |
| CustomProperties     | Пользовательские параметры. |
| Statistic            | Статистика выполнения задания. |
| Progress             | Ход выполнения задания. Для источников Kafka показывает текущее смещение чтения по каждой партиции. Например, `{"0":"2"}` означает, что текущее смещение чтения партиции Kafka 0 равно 2. |
| Lag                  | Задержка задания. Для источников Kafka показывает отставание чтения по каждой партиции. Например, `{"0":10}` означает, что отставание чтения партиции Kafka 0 равно 10. |
| ReasonOfStateChanged | Причина изменения состояния задания. |
| ErrorLogUrls         | URL, по которому можно посмотреть отфильтрованные некорректные данные. |
| OtherMsg             | Прочие сведения об ошибках. |

### Состояния задания и переходы между ними {#job-state-machine}

<!-- Knowledge type: State machine -->

У задания Routine Load есть 5 состояний. В таблице указаны условия перехода между ними.

| Состояние | Значение | Условие перехода | Возможное следующее состояние |
| ---- | ---- | -------- | -------------- |
| `NEED_SCHEDULE` | Задание ожидает планирования. | Начальное состояние после `CREATE ROUTINE LOAD` или `RESUME ROUTINE LOAD`. | `RUNNING` / `PAUSED` / `STOPPED` / `CANCELLED` |
| `RUNNING` | Для задания созданы подзадачи. Проверьте ход выполнения, чтобы убедиться, что данные читаются. | Планировщик разбил задание на подзадачи. | `NEED_SCHEDULE` / `PAUSED` / `STOPPED` / `CANCELLED` |
| `PAUSED` | Задание временно приостановлено. | После выполнения `PAUSE ROUTINE LOAD` вручную или автоматической приостановки при исключении. | `NEED_SCHEDULE` (после выполнения `RESUME` вручную или автоматического восстановления) / `STOPPED` / `CANCELLED` |
| `STOPPED` | Задание остановлено, **перезапуск невозможен**. | Выполнение `STOP ROUTINE LOAD`. | Конечное состояние. |
| `CANCELLED` | Задание отменено. | Удаление базы данных или таблицы либо другое исключение. | Конечное состояние. |

### Шифрование данных при загрузке

Начиная с версии 4.1.3, на существующий ключ ENCRYPTKEY можно ссылаться в предложении `COLUMNS` задания Routine Load. Убедитесь, что у владельца задания есть право использовать этот ключ. В этом примере во временный столбец `tmp_data` попадает третье поле исходных данных. В целевом столбце `encrypted_data` хранится шифротекст в текстовом представлении Base64.

```sql
COLUMNS(id, name, tmp_data, encrypted_data=TO_BASE64(AES_ENCRYPT(tmp_data, KEY demo.load_key)))
```

То же выражение можно использовать при сопоставлении столбцов в Stream Load ([Stream Load column mapping](./stream-load-manual.md#reference-an-encryption-key-in-a-column-mapping)).

## Примеры загрузки {#import-examples}

<!-- Knowledge type: Procedures + Examples -->

В таблице собраны все примеры из этого раздела с указанием задач, которые они решают.

| Категория | Сценарий | Задача |
| ---- | ---- | -------- |
| Качество данных и фильтрация | [Настройка допустимого уровня ошибок при загрузке](#set-maximum-import-fault-tolerance) | Продолжать загрузку при наличии некорректных данных. |
| Качество данных и фильтрация | [Настройка условий фильтрации при загрузке](#set-import-filter-conditions) | Загружать только данные, соответствующие условиям. |
| Качество данных и фильтрация | [Загрузка в строгом режиме](#strict-mode-import) | Строго отфильтровывать данные с ошибками преобразования типов. |
| Управление чтением | [Чтение данных с указанного смещения](#consume-data-from-a-specified-offset) | Точно задать смещение в Kafka. |
| Управление чтением | [Настройка group.id и client.id для группы потребителей](#specify-the-groupid-and-clientid-of-the-consumer-group) | Задать собственные идентификаторы для чтения из Kafka. |
| Управление записью | [Загрузка данных в указанную партицию](#import-data-into-a-specified-partition) | Записывать данные только в указанные партиции целевой таблицы. |
| Управление записью | [Настройка часового пояса загрузки](#set-the-import-timezone) | Обрабатывать поля со временем в разных часовых поясах. |
| Управление записью | [Настройка merge_type](#set-merge_type) | Удалять или сливать данные при записи в таблицу Unique Key. |
| Преобразование данных | [Сопоставление столбцов и вычисление производных столбцов при загрузке](#column-mapping-and-derived-column-computation-in-import) | Вычислять значения полей во время загрузки. |
| Преобразование данных | [Загрузка данных с символами обрамления](#import-data-with-enclosing-characters) | Загружать поля CSV, содержащие разделители. |
| Сложные форматы | [Загрузка в формате JSON](#json-format-import) | Загружать данные Kafka в формате JSON. |
| Сложные форматы | [Загрузка данных сложных типов](#import-complex-types) | Обрабатывать типы Array, Map, Bitmap и HLL. |
| Безопасность и загрузка в несколько таблиц | [Аутентификация в Kafka](#kafka-security-authentication) | Использовать SSL, Kerberos, PLAIN и другие варианты аутентификации. |
| Безопасность и загрузка в несколько таблиц | [Загрузка из одного потока в несколько таблиц](#single-stream-multi-table-import) | Записывать данные из одного топика в несколько таблиц Doris. |

### Настройка допустимого уровня ошибок при загрузке {#set-maximum-import-fault-tolerance}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,dirty_data
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test01 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job01 ON routine_test01
            COLUMNS TERMINATED BY ","
            PROPERTIES
            (
                "max_filter_ratio"="0.5",
                "max_error_number" = "100",
                "strict_mode" = "true"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad01",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test01;
    +------+------------+------+
    | id   | name       | age  |
    +------+------------+------+
    |    1 | Benjamin   |   18 |
    |    2 | Emily      |   20 |
    +------+------------+------+
    2 rows in set (0.01 sec)
    ```

### Чтение данных с указанного смещения {#consume-data-from-a-specified-offset}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    4,Sophia,24
    5,William,26
    6,Charlotte,28
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test02 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job02 ON routine_test02
            COLUMNS TERMINATED BY ","
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad02",
                "kafka_partitions" = "0",
                "kafka_offsets" = "3"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test02;
    +------+--------------+------+
    | id   | name         | age  |
    +------+--------------+------+
    |    4 | Sophia       |   24 |
    |    5 | William      |   26 |
    |    6 | Charlotte    |   28 |
    +------+--------------+------+
    3 rows in set (0.01 sec)
    ```

### Настройка group.id и client.id для группы потребителей {#specify-the-groupid-and-clientid-of-the-consumer-group}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test03 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job03 ON routine_test03
            COLUMNS TERMINATED BY ","
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad01",
                "property.group.id" = "kafka_job03",
                "property.client.id" = "kafka_client_03",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test03;
    +------+------------+------+
    | id   | name       | age  |
    +------+------------+------+
    |    1 | Benjamin   |   18 |
    |    2 | Emily      |   20 |
    |    3 | Alexander  |   22 |
    +------+------------+------+
    3 rows in set (0.01 sec)
    ```

### Настройка условий фильтрации при загрузке {#set-import-filter-conditions}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    4,Sophia,24
    5,William,26
    6,Charlotte,28
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test04 (
        id       INT             NOT NULL   COMMENT "User ID",
        name     VARCHAR(30)     NOT NULL   COMMENT "Name",
        age      INT                        COMMENT "Age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job04 ON routine_test04
            COLUMNS TERMINATED BY ",",
            WHERE id >= 3
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad04",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test04;
    +------+--------------+------+
    | id   | name         | age  |
    +------+--------------+------+
    |    4 | Sophia       |   24 |
    |    5 | William      |   26 |
    |    6 | Charlotte    |   28 |
    +------+--------------+------+
    3 rows in set (0.01 sec)
    ```

### Загрузка данных в указанную партицию {#import-data-into-a-specified-partition}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18,2024-02-04 10:00:00
    2,Emily,20,2024-02-05 11:00:00
    3,Alexander,22,2024-02-06 12:00:00
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test05 (
        id      INT            NOT NULL  COMMENT "ID",
        name    VARCHAR(30)    NOT NULL  COMMENT "Name",
        age     INT                      COMMENT "Age",
        date    DATETIME                 COMMENT "Date"
    )
    DUPLICATE KEY(`id`)
    PARTITION BY RANGE(`id`)
    (PARTITION partition_a VALUES [("0"), ("1")),
    PARTITION partition_b VALUES [("1"), ("2")),
    PARTITION partition_c VALUES [("2"), ("3")))
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job05 ON routine_test05
            COLUMNS TERMINATED BY ",",
            PARTITION(partition_b)
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad05",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test05;
    +------+----------+------+---------------------+
    | id   | name     | age  | date                |
    +------+----------+------+---------------------+
    |    1 | Benjamin |   18 | 2024-02-04 10:00:00 |
    +------+----------+------+---------------------+
    1 rows in set (0.01 sec)
    ```

### Настройка часового пояса загрузки {#set-the-import-timezone}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18,2024-02-04 10:00:00
    2,Emily,20,2024-02-05 11:00:00
    3,Alexander,22,2024-02-06 12:00:00
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test06 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        date    DATETIME                 COMMENT "date"
    )
    DUPLICATE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job06 ON routine_test06
            COLUMNS TERMINATED BY ","
            PROPERTIES
            (
                "timezone" = "Asia/Shanghai"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad06",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test06;
    +------+-------------+------+---------------------+
    | id   | name        | age  | date                |
    +------+-------------+------+---------------------+
    |    1 | Benjamin    |   18 | 2024-02-04 10:00:00 |
    |    2 | Emily       |   20 | 2024-02-05 11:00:00 |
    |    3 | Alexander   |   22 | 2024-02-06 12:00:00 |
    +------+-------------+------+---------------------+
    3 rows in set (0.00 sec)
    ```

### Настройка merge_type {#set-merge_type}

#### Настройка merge_type для удаления {#specify-merge_type-to-perform-delete}

1. Пример данных для загрузки

    ```sql
    3,Alexander,22
    5,William,26
    ```

    Данные в таблице до загрузки

    ```sql
    mysql> SELECT * FROM routine_test07;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    |    4 | Sophia         |   24 |
    |    5 | William        |   26 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test07 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    UNIQUE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job07 ON routine_test07
            WITH DELETE
            COLUMNS TERMINATED BY ","
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad07",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> SELECT * FROM routine_test07;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    4 | Sophia         |   24 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    ```

#### Настройка merge_type для слияния {#specify-merge_type-to-perform-merge}

1. Пример данных для загрузки

    ```sql
    1,xiaoxiaoli,28
    2,xiaoxiaowang,30
    3,xiaoxiaoliu,32
    4,dadali,34
    5,dadawang,36
    6,dadaliu,38
    ```

    Данные в таблице до загрузки

    ```sql
    mysql> SELECT * FROM routine_test08;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    |    4 | Sophia         |   24 |
    |    5 | William        |   26 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    6 rows in set (0.01 sec)
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test08 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    UNIQUE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job08 ON routine_test08
            WITH MERGE
            COLUMNS TERMINATED BY ",",
            DELETE ON id = 2
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad08",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> SELECT * FROM routine_test08;
    +------+-------------+------+
    | id   | name        | age  |
    +------+-------------+------+
    |    1 | xiaoxiaoli  |   28 |
    |    3 | xiaoxiaoliu |   32 |
    |    4 | dadali      |   34 |
    |    5 | dadawang    |   36 |
    |    6 | dadaliu     |   38 |
    +------+-------------+------+
    5 rows in set (0.00 sec)
    ```

#### Настройка столбца последовательности для загрузки со слиянием {#specify-the-sequence-column-for-merge-imports}

1. Пример данных для загрузки

    ```sql
    1,xiaoxiaoli,28
    2,xiaoxiaowang,30
    3,xiaoxiaoliu,32
    4,dadali,34
    5,dadawang,36
    6,dadaliu,38
    ```

    Данные в таблице до загрузки

    ```sql
    mysql> SELECT * FROM routine_test09;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    |    4 | Sophia         |   24 |
    |    5 | William        |   26 |
    |    6 | Charlotte      |   28 |
    +------+----------------+------+
    6 rows in set (0.01 sec)
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test08 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    UNIQUE KEY(id)
    DISTRIBUTED BY HASH(id) BUCKETS 1
    PROPERTIES (
        "function_column.sequence_col" = "age"
    );
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job09 ON routine_test09
            WITH MERGE
            COLUMNS TERMINATED BY ",",
            COLUMNS(id, name, age),
            DELETE ON id = 2,
            ORDER BY age
            PROPERTIES
            (
                "desired_concurrent_number"="1",
                "strict_mode" = "false"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad09",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> SELECT * FROM routine_test09;
    +------+-------------+------+
    | id   | name        | age  |
    +------+-------------+------+
    |    1 | xiaoxiaoli  |   28 |
    |    3 | xiaoxiaoliu |   32 |
    |    4 | dadali      |   34 |
    |    5 | dadawang    |   36 |
    |    6 | dadaliu     |   38 |
    +------+-------------+------+
    5 rows in set (0.00 sec)
    ```

### Сопоставление столбцов и вычисление производных столбцов при загрузке {#column-mapping-and-derived-column-computation-in-import}

1. Пример данных для загрузки

    ```sql
    1,Benjamin,18
    2,Emily,20
    3,Alexander,22
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test10 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "number"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job10 ON routine_test10
            COLUMNS TERMINATED BY ",",
            COLUMNS(id, name, age, num=age*10)
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad10",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> SELECT * FROM routine_test10;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.01 sec)
    ```

### Загрузка данных с символами обрамления {#import-data-with-enclosing-characters}

1. Пример данных для загрузки

    ```sql
    1,"Benjamin",18
    2,"Emily",20
    3,"Alexander",22
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test11 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "number"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job11 ON routine_test11
            COLUMNS TERMINATED BY ","
            PROPERTIES
            (
                "desired_concurrent_number"="1",
                "enclose" = "\""
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad12",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> SELECT * FROM routine_test11;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.02 sec)
    ```

### Загрузка в формате JSON {#json-format-import}

#### Загрузка данных JSON в простом режиме {#import-json-data-in-simple-mode}

1. Пример данных для загрузки

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18 }
    { "id" : 2, "name" : "Emily", "age":20 }
    { "id" : 3, "name" : "Alexander", "age":22 }
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test12 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job12 ON routine_test12
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad12",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test12;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    +------+----------------+------+
    3 rows in set (0.02 sec)
    ```

#### Загрузка данных JSON сложной структуры в режиме сопоставления {#import-complex-json-data-in-match-mode}

1. Пример данных для загрузки

    ```sql
    { "name" : "Benjamin", "id" : 1, "num":180 , "age":18 }
    { "name" : "Emily", "id" : 2, "num":200 , "age":20 }
    { "name" : "Alexander", "id" : 3, "num":220 , "age":22 }
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test13 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "num"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job13 ON routine_test13
            COLUMNS(name, id, num, age)
            PROPERTIES
            (
                "format" = "json",
                "jsonpaths" = "[\"$.name\",\"$.id\",\"$.num\",\"$.age\"]"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad13",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test13;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.01 sec)
    ```

#### Загрузка данных из указанного корневого узла JSON {#import-data-with-a-specified-json-root-node}

1. Пример данных для загрузки

    ```sql
    {"id": 1231, "source" :{ "id" : 1, "name" : "Benjamin", "age":18 }}
    {"id": 1232, "source" :{ "id" : 2, "name" : "Emily", "age":20 }}
    {"id": 1233, "source" :{ "id" : 3, "name" : "Alexander", "age":22 }}
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test14 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job14 ON routine_test14
            PROPERTIES
            (
                "format" = "json",
                "json_root" = "$.source"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad14",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test14;
    +------+----------------+------+
    | id   | name           | age  |
    +------+----------------+------+
    |    1 | Benjamin       |   18 |
    |    2 | Emily          |   20 |
    |    3 | Alexander      |   22 |
    +------+----------------+------+
    3 rows in set (0.01 sec)
    ```

#### Сопоставление столбцов и вычисление производных столбцов при загрузке (JSON) {#column-mapping-and-derived-column-computation-in-import-json}

1. Пример данных для загрузки

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18 }
    { "id" : 2, "name" : "Emily", "age":20 }
    { "id" : 3, "name" : "Alexander", "age":22 }
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test15 (
        id      INT            NOT NULL  COMMENT "id",
        name    VARCHAR(30)    NOT NULL  COMMENT "name",
        age     INT                      COMMENT "age",
        num     INT                      COMMENT "num"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job15 ON routine_test15
            COLUMNS(id, name, age, num=age*10)
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad15",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test15;
    +------+----------------+------+------+
    | id   | name           | age  | num  |
    +------+----------------+------+------+
    |    1 | Benjamin       |   18 |  180 |
    |    2 | Emily          |   20 |  200 |
    |    3 | Alexander      |   22 |  220 |
    +------+----------------+------+------+
    3 rows in set (0.01 sec)
    ```

#### Гибкое частичное обновление столбцов {#flexible-partial-column-update}

:::info Поддержка по версиям Routine Load
Свойство `unique_key_update_mode` в Routine Load, включая гибкое частичное обновление столбцов через `UPDATE_FLEXIBLE_COLUMNS`, поддерживается начиная с Doris 4.0.4 в ветке 4.0 и с версии 4.1.0. В версиях 3.x и 4.0.0–4.0.3 свойство `unique_key_update_mode` для Routine Load недоступно (для частичного обновления фиксированного набора столбцов используйте `partial_columns=true`). В версии 3.1.0 гибкое обновление появилось в Stream Load. Это изменение не добавило поддержку в Routine Load в указанных более ранних версиях.
:::

В этом примере показано гибкое частичное обновление столбцов, при котором в каждой строке можно обновлять разные столбцы. Такой подход особенно полезен в **сценариях CDC**, где записи об изменениях могут содержать разные поля.

1. Пример данных для загрузки (каждая запись JSON обновляет свой набор столбцов)

    ```json
    {"id": 1, "balance": 150.00, "last_active": "2024-01-15 10:30:00"}
    {"id": 2, "city": "Shanghai", "age": 28}
    {"id": 3, "name": "Alice", "balance": 500.00, "city": "Beijing"}
    {"id": 1, "age": 30}
    {"id": 4, "__DORIS_DELETE_SIGN__": 1}
    ```

2. Создайте таблицу (необходимо включить Merge-on-Write и столбец с битовой картой пропуска).

    ```sql
    CREATE TABLE demo.routine_test_flexible (
        id           INT            NOT NULL  COMMENT "id",
        name         VARCHAR(30)              COMMENT "name",
        age          INT                      COMMENT "age",
        city         VARCHAR(50)              COMMENT "city",
        balance      DECIMAL(10,2)            COMMENT "balance",
        last_active  DATETIME                 COMMENT "last active time"
    )
    UNIQUE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1
    PROPERTIES (
        "replication_num" = "1",
        "enable_unique_key_merge_on_write" = "true",
        "enable_unique_key_skip_bitmap_column" = "true"
    );
    ```

3. Вставьте исходные данные.

    ```sql
    INSERT INTO demo.routine_test_flexible VALUES
    (1, 'John', 25, 'Shenzhen', 100.00, '2024-01-01 08:00:00'),
    (2, 'Jane', 30, 'Guangzhou', 200.00, '2024-01-02 09:00:00'),
    (3, 'Bob', 35, 'Hangzhou', 300.00, '2024-01-03 10:00:00'),
    (4, 'Tom', 40, 'Nanjing', 400.00, '2024-01-04 11:00:00');
    ```

4. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job_flexible ON routine_test_flexible
            PROPERTIES
            (
                "format" = "json",
                "unique_key_update_mode" = "UPDATE_FLEXIBLE_COLUMNS"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoadFlexible",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

5. Результат загрузки

    ```sql
    mysql> SELECT * FROM demo.routine_test_flexible ORDER BY id;
    +------+-------+------+-----------+---------+---------------------+
    | id   | name  | age  | city      | balance | last_active         |
    +------+-------+------+-----------+---------+---------------------+
    |    1 | John  |   30 | Shenzhen  |  150.00 | 2024-01-15 10:30:00 |
    |    2 | Jane  |   28 | Shanghai  |  200.00 | 2024-01-02 09:00:00 |
    |    3 | Alice |   35 | Beijing   |  500.00 | 2024-01-03 10:00:00 |
    +------+-------+------+-----------+---------+---------------------+
    3 rows in set (0.01 sec)
    ```

    :::info Примечание
    Строка с `id=4` удаляется из-за признака `__DORIS_DELETE_SIGN__`. В каждой строке обновляются только столбцы, включённые в соответствующую запись JSON.
    :::

### Загрузка данных сложных типов {#import-complex-types}

#### Загрузка данных типа Array {#import-array-data-type}

1. Пример данных для загрузки

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18, "array":[1,2,3,4,5]}
    { "id" : 2, "name" : "Emily", "age":20, "array":[6,7,8,9,10]}
    { "id" : 3, "name" : "Alexander", "age":22, "array":[11,12,13,14,15]}
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test16
    (
        id      INT             NOT NULL  COMMENT "id",
        name    VARCHAR(30)     NOT NULL  COMMENT "name",
        age     INT                       COMMENT "age",
        array   ARRAY<int(11)>  NULL      COMMENT "test array column"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job16 ON routine_test16
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad16",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test16;
    +------+----------------+------+----------------------+
    | id   | name           | age  | array                |
    +------+----------------+------+----------------------+
    |    1 | Benjamin       |   18 | [1, 2, 3, 4, 5]      |
    |    2 | Emily          |   20 | [6, 7, 8, 9, 10]     |
    |    3 | Alexander      |   22 | [11, 12, 13, 14, 15] |
    +------+----------------+------+----------------------+
    3 rows in set (0.00 sec)
    ```

#### Загрузка данных типа Map {#import-map-data-type}

1. Пример данных для загрузки

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18, "map":{"a": 100, "b": 200}}
    { "id" : 2, "name" : "Emily", "age":20, "map":{"c": 300, "d": 400}}
    { "id" : 3, "name" : "Alexander", "age":22, "map":{"e": 500, "f": 600}}
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test17 (
        id      INT                 NOT NULL  COMMENT "id",
        name    VARCHAR(30)         NOT NULL  COMMENT "name",
        age     INT                           COMMENT "age",
        map     Map<STRING, INT>    NULL      COMMENT "test column"
    )
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job17 ON routine_test17
        PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad17",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test17;
    +------+----------------+------+--------------------+
    | id   | name           | age  | map                |
    +------+----------------+------+--------------------+
    |    1 | Benjamin       |   18 | {"a":100, "b":200} |
    |    2 | Emily          |   20 | {"c":300, "d":400} |
    |    3 | Alexander      |   22 | {"e":500, "f":600} |
    +------+----------------+------+--------------------+
    3 rows in set (0.01 sec)
    ```

#### Загрузка данных типа Bitmap {#import-bitmap-data-type}

1. Пример данных для загрузки

    ```sql
    { "id" : 1, "name" : "Benjamin", "age":18, "bitmap_id":243}
    { "id" : 2, "name" : "Emily", "age":20, "bitmap_id":28574}
    { "id" : 3, "name" : "Alexander", "age":22, "bitmap_id":8573}
    ```

2. Схема таблицы

    ```sql
    CREATE TABLE demo.routine_test18 (
        id        INT            NOT NULL      COMMENT "id",
        name      VARCHAR(30)    NOT NULL      COMMENT "name",
        age       INT                          COMMENT "age",
        bitmap_id INT                          COMMENT "test",
        device_id BITMAP         BITMAP_UNION  COMMENT "test column"
    )
    AGGREGATE KEY (`id`,`name`,`age`,`bitmap_id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job18 ON routine_test18
            COLUMNS(id, name, age, bitmap_id, device_id=to_bitmap(bitmap_id))
            PROPERTIES
            (
                "format" = "json"
            )
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad18",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select id, BITMAP_UNION_COUNT(pv) over(order by id) uv from(
        ->    select id, BITMAP_UNION(device_id) as pv
        ->    from routine_test18
        -> group by id
        -> ) final;
    +------+------+
    | id   | uv   |
    +------+------+
    |    1 |    1 |
    |    2 |    2 |
    |    3 |    3 |
    +------+------+
    3 rows in set (0.00 sec)
    ```

#### Загрузка данных типа HLL {#import-hll-data-type}

1. Пример данных для загрузки

    ```sql
    2022-05-05,10001,Test01,Beijing,windows
    2022-05-05,10002,Test01,Beijing,linux
    2022-05-05,10003,Test01,Beijing,macos
    2022-05-05,10004,Test01,Hebei,windows
    2022-05-06,10001,Test01,Shanghai,windows
    2022-05-06,10002,Test01,Shanghai,linux
    2022-05-06,10003,Test01,Jiangsu,macos
    2022-05-06,10004,Test01,Shaanxi,windows
    ```

2. Схема таблицы

    ```sql
    create table demo.routine_test19 (
        dt        DATE,
        id        INT,
        name      VARCHAR(10),
        province  VARCHAR(10),
        os        VARCHAR(10),
        pv        hll hll_union
    )
    Aggregate KEY (dt,id,name,province,os)
    distributed by hash(id) buckets 10;
    ```

3. Команда загрузки

    ```sql
    CREATE ROUTINE LOAD demo.kafka_job19 ON routine_test19
            COLUMNS TERMINATED BY ",",
            COLUMNS(dt, id, name, province, os, pv=hll_hash(id))
            FROM KAFKA
            (
                "kafka_broker_list" = "10.16.10.6:9092",
                "kafka_topic" = "routineLoad19",
                "property.kafka_default_offsets" = "OFFSET_BEGINNING"
            );
    ```

4. Результат загрузки

    ```sql
    mysql> select * from routine_test19;
    +------------+-------+----------+----------+---------+------+
    | dt         | id    | name     | province | os      | pv   |
    +------------+-------+----------+----------+---------+------+
    | 2022-05-05 | 10001 | Test01   | Beijing     | windows | NULL |
    | 2022-05-06 | 10001 | Test01   | Shanghai    | windows | NULL |
    | 2022-05-05 | 10002 | Test01   | Beijing     | linux   | NULL |
    | 2022-05-06 | 10002 | Test01   | Shanghai    | linux   | NULL |
    | 2022-05-05 | 10004 | Test01   | Heibei      | windows | NULL |
    | 2022-05-06 | 10004 | Test01   | Shanxi      | windows | NULL |
    | 2022-05-05 | 10003 | Test01   | Beijing     | macos   | NULL |
    | 2022-05-06 | 10003 | Test01   | Jiangsu     | macos   | NULL |
    +------------+-------+----------+----------+---------+------+
    8 rows in set (0.01 sec)

    mysql> SELECT HLL_UNION_AGG(pv) FROM routine_test19;
    +-------------------+
    | hll_union_agg(pv) |
    +-------------------+
    |                 4 |
    +-------------------+
    1 row in set (0.01 sec)
    ```

### Аутентификация в Kafka {#kafka-security-authentication}

Doris поддерживает следующие способы безопасного подключения к Kafka. Ниже приведены примеры загрузки и описание параметров.

#### Загрузка данных из Kafka с аутентификацией по SSL {#import-kafka-data-with-ssl-authentication}

Пример команды загрузки

```sql
CREATE ROUTINE LOAD demo.kafka_job20 ON routine_test20
        PROPERTIES
        (
            "format" = "json"
        )
        FROM KAFKA
        (
            "kafka_broker_list" = "192.168.100.129:9092",
            "kafka_topic" = "routineLoad21",
            "property.security.protocol" = "ssl",
            "property.ssl.ca.location" = "FILE:ca.pem",
            "property.ssl.certificate.location" = "FILE:client.pem",
            "property.ssl.key.location" = "FILE:client.key",
            "property.ssl.key.password" = "ssl_passwd"
        );
```

Параметры

| Параметр | Описание |
| --------------------------------- | ------------------------------------------------------------ |
| property.security.protocol        | Используемый протокол безопасности. В примере выше используется SSL. |
| property.ssl.ca.location          | Путь к сертификату центра сертификации (CA). |
| property.ssl.certificate.location | Путь к открытому ключу клиента. Обязателен только при включённой аутентификации клиентов на сервере Kafka. |
| property.ssl.key.location         | Путь к закрытому ключу клиента. Обязателен только при включённой аутентификации клиентов на сервере Kafka. |
| property.ssl.key.password         | Пароль закрытого ключа клиента. Обязателен только при включённой аутентификации клиентов на сервере Kafka. |

#### Загрузка данных из Kafka с аутентификацией Kerberos {#import-kafka-data-with-kerberos-authentication}

Пример команды загрузки

```sql
CREATE ROUTINE LOAD demo.kafka_job21 ON routine_test21
        PROPERTIES
        (
            "format" = "json"
        )
        FROM KAFKA
        (
            "kafka_broker_list" = "192.168.100.129:9092",
            "kafka_topic" = "routineLoad21",
            "property.security.protocol" = "SASL_PLAINTEXT",
            "property.sasl.kerberos.service.name" = "kafka",
            "property.sasl.kerberos.keytab"="/opt/third/kafka/kerberos/kafka_client.keytab",
            "property.sasl.kerberos.principal" = "clients/stream.dt.local@EXAMPLE.COM"
        );
```

Параметры

| Параметр | Описание |
| ----------------------------------- | --------------------------------------------------- |
| property.security.protocol          | Используемый протокол безопасности. В примере выше используется SASL_PLAINTEXT. |
| property.sasl.kerberos.service.name | Имя службы брокера. По умолчанию используется Kafka. |
| property.sasl.kerberos.keytab       | Путь к файлу keytab. |
| property.sasl.kerberos.principal    | Имя принципала Kerberos. |

:::tip Совет
Рекомендуется задать `rdnbs=true` в `krb5.conf`, чтобы избежать ошибки `Server kafka/15.5.4.68@EXAMPLE.COM not found in Kerberos database`.
:::

#### Загрузка данных из кластера Kafka с аутентификацией PLAIN {#import-a-kafka-cluster-with-plain-authentication}

Пример команды загрузки

```sql
CREATE ROUTINE LOAD demo.kafka_job22 ON routine_test22
        PROPERTIES
        (
            "format" = "json"
        )
        FROM KAFKA
        (
            "kafka_broker_list" = "192.168.100.129:9092",
            "kafka_topic" = "routineLoad22",
            "property.security.protocol"="SASL_PLAINTEXT",
            "property.sasl.mechanism"="PLAIN",
            "property.sasl.username"="admin",
            "property.sasl.password"="admin"
        );
```

Параметры

| Параметр | Описание |
| -------------------------- | --------------------------------------------------- |
| property.security.protocol | Используемый протокол безопасности. В примере выше используется SASL_PLAINTEXT. |
| property.sasl.mechanism    | Задаёт PLAIN в качестве механизма аутентификации SASL. |
| property.sasl.username     | Имя пользователя SASL. |
| property.sasl.password     | Пароль SASL. |

#### Подключение к сервису Kafka с шифрованием при аутентификации (пример StreamNative) {#connect-to-a-kafka-service-with-encrypted-authentication-streamnative-example}

Ниже приведён пример подключения к сервису обмена сообщениями StreamNative.

```sql
CREATE ROUTINE LOAD example_db.test1 ON example_tbl
COLUMNS(user_id, name, age)
FROM KAFKA (
    "kafka_broker_list" = "pc-xxxx.aws-mec1-test-xwiqv.aws.snio.cloud:9093",
    "kafka_topic" = "my_topic",
    "property.security.protocol" = "SASL_SSL",
    "property.sasl.mechanism" = "PLAIN",
    "property.sasl.username" = "user",
    "property.sasl.password" = "token:eyJhbxxx",
    "property.group.id" = "my_group_id_1",
    "property.client.id" = "my_client_id_1",
    "property.enable.ssl.certificate.verification" = "false"
);
```

:::caution Внимание
- Если на стороне BE не задан путь к сертификату доверенного центра сертификации, установите `"property.enable.ssl.certificate.verification" = "false"`, чтобы пропустить проверку сертификата сервера.
- В остальных случаях укажите путь к сертификату доверенного центра сертификации с помощью `"property.ssl.ca.location" = "/path/to/ca-cert.pem"`.
:::

### Загрузка из одного потока в несколько таблиц {#single-stream-multi-table-import}

Создайте задание Routine Load с именем `test1` для базы данных `example_db`, которое читает данные из Kafka и динамически распределяет их по нескольким таблицам. Укажите `group.id` и `client.id`. По умолчанию задание автоматически читает все партиции и в этом примере подписывается с позиции, с которой доступны данные (`OFFSET_BEGINNING`).

Предположим, нужно загрузить данные из Kafka в таблицы `tbl1` и `tbl2` базы данных `example_db`. Создайте задание Routine Load с именем `test1`, чтобы загрузить данные из топика Kafka `my_topic` в обе таблицы, `tbl1` и `tbl2`.

```sql
CREATE ROUTINE LOAD example_db.test1
FROM KAFKA
(
    "kafka_broker_list" = "broker1:9092,broker2:9092,broker3:9092",
    "kafka_topic" = "my_topic",
    "property.kafka_default_offsets" = "OFFSET_BEGINNING"
);
```

В этом случае данные в Kafka должны содержать имя таблицы. Извлечь динамическое имя таблицы можно только из значения сообщения Kafka (Value). Для JSON используется формат `table_name|{"col1": "val1", "col2": "val2"}`, где `tbl_name` — имя таблицы, а `|` отделяет его от данных. Для CSV применяется аналогичный формат, например `table_name|val1,val2,val3`.

:::caution Внимание
Загрузка выполняется, только если `table_name` точно совпадает с именем таблицы в Doris. Для динамических таблиц параметр `column_mapping` не поддерживается.
:::

### Загрузка в строгом режиме {#strict-mode-import}

Создайте задание Routine Load с именем `test1` для загрузки из Kafka в таблицу `example_tbl` базы данных `example_db` и включите для него строгий режим.

```sql
CREATE ROUTINE LOAD example_db.test1 ON example_tbl
COLUMNS(k1, k2, k3, v1, v2, v3 = k1 * 100),
PRECEDING FILTER k1 = 1,
WHERE k1 < 100 and k2 like "%doris%"
PROPERTIES
(
    "strict_mode" = "true"
)
FROM KAFKA
(
    "kafka_broker_list" = "broker1:9092,broker2:9092,broker3:9092",
    "kafka_topic" = "my_topic"
);
```

## Часто задаваемые вопросы (FAQ) {#frequently-asked-questions-faq}

<!-- Knowledge type: FAQ / Troubleshooting -->
<!-- Applicable scenarios: Troubleshooting / Error diagnosis -->

### Почему прекратилась загрузка данных через Routine Load?

Укажите в примере имена своей базы данных и своего задания. Перед внесением изменений запишите идентификатор задания, время и значения полей `State`, `ReasonOfStateChanged` и `OtherMsg`. Проверьте также поле [`FirstErrorMsg`](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD.md#firsterrormsg-versus-othermsg).

```sql
SHOW ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

Если задание не отображается, выполните `SHOW ALL ROUTINE LOAD FOR testdb.example_routine_load_csv;`, чтобы включить в результат сохранённую историю.

| Состояние | Что проверить |
| --- | --- |
| `NEED_SCHEDULE` | Это нормальное состояние после создания или возобновления задания. Если оно сохраняется, проверьте, видит ли Doris партиции, на которые подписано задание, и изучите записи с идентификатором задания в журналах планирования FE. |
| `PAUSED` | Проверьте причину приостановки и просмотрите отклонённые строки, если они есть, по ссылке из `ErrorLogUrls`. После этого [возобновите задание](#how-do-i-resume-a-paused-job). |
| `RUNNING` | Сравните `Progress` и `Lag` для каждой партиции за несколько циклов выполнения подзадач. Значение отставания `-1` может означать, что последнее смещение в Kafka недоступно. |
| `STOPPED` | Задание остановлено и не может быть возобновлено. Поле `Progress` показывает последнее прочитанное смещение каждой партиции. Чтобы продолжить загрузку в новом задании, задайте для `kafka_offsets` эти значения, увеличенные на 1. |
| `CANCELLED` | Задание не может быть возобновлено. Проверьте, не удалена ли база данных или целевая таблица. Устраните причину перед созданием нового задания. |

Для задания в состоянии `RUNNING` проверьте отдельные подзадачи.

```sql
SHOW ROUTINE LOAD TASK FROM testdb WHERE JobName = 'example_routine_load_csv';
```

- **Смещения не меняются.** Если задание уже прочитало все доступные сообщения, проверьте, пишет ли продюсер в нужный топик. Если есть сообщения, доступные для чтения, проверьте время запуска подзадач (`ExecuteStartTime`), назначенные им узлы BE (`BeId`), а также продолжает ли расти `Statistic.abortedTaskNum`.
- **Смещения растут, а `Statistic.loadedRows` не меняется.** Проверьте `errorRows` и `unselectedRows` в `Statistic`. Проверьте сопоставление столбцов и условие фильтрации `WHERE`.
- **Строки загружаются, но отставание растёт.** Сравните скорость поступления и чтения данных по каждой партиции, прежде чем [проверять влияние настройки на пропускную способность](#how-do-i-test-a-throughput-change).

### Как возобновить приостановленное задание?

При временных сбоях планировщик может повторить попытку. Ручная приостановка, превышение порогов ошибок и такие ошибки, как выход смещения за допустимый диапазон или некорректный путь JSON, требуют вмешательства. Чтобы определить, к какому случаю относится приостановка, проверьте код ошибки, как описано в разделе [Механизм автоматического восстановления](#auto-recovery-mechanism). Необходимые права указаны в разделе [Возобновление задания загрузки](#resume-an-import-job).

Устраните причину приостановки, убедитесь, что задание всё ещё находится в состоянии `PAUSED`, и выполните следующую команду.

```sql
RESUME ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

При поступлении новых данных, подходящих для загрузки, убедитесь, что `Progress` и `Statistic.loadedRows` увеличиваются и что в таблице появляются ожидаемые записи. При возобновлении отклонённые строки из уже зафиксированных пакетов повторно не считываются. Если задание снова приостановится, сравните новую причину с предыдущей и проверьте, изменились ли содержимое сообщений, схема таблицы или доступ к Kafka.

### Как проверить влияние настройки на пропускную способность?

Допустим, задание читает данные из четырёх партиций Kafka с интенсивным потоком сообщений, а лимит FE `max_routine_load_task_concurrent_num` составляет не менее четырёх. Увеличение `desired_concurrent_number` с двух до четырёх может добавить подзадачи. При увеличении с четырёх до восьми дополнительные подзадачи не появятся.

Запишите исходное значение из `JobProperties`. Запланируйте короткую паузу и выполняйте команды по одной. Пропустите `PAUSE`, если задание уже приостановлено. Убедитесь, что задание находится в состоянии `PAUSED`, прежде чем выполнять `ALTER`. После успешного изменения возобновите задание.

```sql
PAUSE ROUTINE LOAD FOR testdb.example_routine_load_csv;
ALTER ROUTINE LOAD FOR testdb.example_routine_load_csv
PROPERTIES ("desired_concurrent_number" = "4");
RESUME ROUTINE LOAD FOR testdb.example_routine_load_csv;
```

Меняйте по одному параметру за раз. Сохраняйте неизменными скорость поступления данных, размер сообщений, их распределение по партициям и размер кластера. Сравните `CurrentTaskNum`, время запуска подзадач и `Lag` по каждой партиции за несколько пакетов до и после изменения.

Чтобы рассчитать пропускную способность, разделите прирост `Statistic.loadedRows` на число прошедших секунд. Например, прирост на 18,000,000 строк за 1,800 секунд соответствует пропускной способности 10,000 строк/с. Значение `loadedRows` растёт только при фиксации пакета. Обработка одного пакета может занять 6 минут при [адаптивном формировании пакетов](../load-best-practices/routine-load-best-practices.md#213-adaptive-batching), поэтому замер за короткий период может дать искажённый результат. Для этого сравнения не используйте `loadRowsRate` и `receivedBytesRate`. Эти показатели усредняются за всё время с момента создания задания, включая время приостановки.

Если подзадач стало больше, а пропускная способность осталась прежней, проверьте, нет ли перегруженной партиции, медленного чтения из Kafka, сетевых ограничений или высокой нагрузки на запись на узлах BE. Если дополнительные подзадачи лишь увеличивают расход ресурсов, восстановите исходное значение параметра. Проверьте результат при нагрузке, характерной для рабочей среды. Ограничения на пакеты и примеры записей в журналах BE приведены в разделе [Накопление данных](../load-best-practices/routine-load-best-practices.md#41-data-backlog).

### Что делать, если задание Routine Load автоматически переходит в состояние PAUSED? {#what-should-i-do-if-a-routine-load-job-automatically-enters-the-paused-state}

Обычно это происходит из-за проблем с качеством данных или исключений на стороне Kafka.

1. Выполните `SHOW ROUTINE LOAD FOR <job_name>`, чтобы просмотреть `ReasonOfStateChanged` и `ErrorLogUrls`.
2. Если проблема в некорректных данных, проверьте входные данные и сопоставление столбцов. Повышайте `max_filter_ratio` и `max_error_number`, только если отклонение строк допустимо.
3. При ошибках Kafka убедитесь, что брокер и топик доступны, затем выполните `RESUME ROUTINE LOAD` для возобновления задания.

Как возобновить задание и убедиться, что оно снова загружает данные, описано в разделе [Как возобновить приостановленное задание?](#how-do-i-resume-a-paused-job)

### Как устранить ошибку `Offset out of range` или `out of range`? {#how-to-handle-the-offset-out-of-range-or-out-of-range-error}

Обычно это означает, что Kafka уже удалила данные по сохранённому смещению в соответствии с политикой хранения.

1. Если задание выполняется, приостановите его командой `PAUSE ROUTINE LOAD FOR <job_name>`.
2. Выполните `ALTER ROUTINE LOAD`, чтобы установить `kafka_offsets` в допустимую позицию, например `OFFSET_BEGINNING` или конкретное смещение. Сопоставьте партиции из `kafka_partitions` со смещениями из `kafka_offsets`. При использовании `OFFSET_BEGINNING` ранее загруженные записи могут быть прочитаны повторно. При использовании `OFFSET_END` накопившиеся сообщения пропускаются.
3. Выполните `RESUME ROUTINE LOAD`, чтобы возобновить задание.

Если топик был создан заново, сохранённое смещение может превышать последнее смещение в Kafka. В этом случае в поле `ReasonOfStateChanged` отображается сообщение `offset set in job: ... is greater than kafka latest offset: ...`. Сбросьте смещения тем же способом. При этой ошибке планировщик автоматически повторяет попытки. Если смещения не сбросить, задание продолжит чтение со старого смещения, когда в новом топике появятся сообщения со смещением выше него. Все более ранние сообщения будут пропущены.

### Что делать при ошибке `Server kafka/xxx@EXAMPLE.COM not found in Kerberos database`? {#server-kafkaxxxexamplecom-not-found-in-kerberos-database}

При аутентификации Kerberos задайте `rdnbs=true` в `krb5.conf`.

### Что делать при ошибке `Server certificate verification failed` или других ошибках SSL? {#server-certificate-verification-failed-or-other-ssl-errors}

Если на стороне BE не настроен сертификат доверенного центра сертификации, задайте `"property.enable.ssl.certificate.verification" = "false"` или явно укажите путь к сертификату с помощью `"property.ssl.ca.location" = "/path/to/ca-cert.pem"`.

### Почему не применяется требуемый параллелизм (`desired_concurrent_number`)? {#the-desired-concurrency-desired_concurrent_number-does-not-take-effect}

Фактический параллелизм равен минимальному из трёх следующих значений.

```text
min(topic_partition_num, desired_concurrent_number, max_routine_load_task_concurrent_num)
```

Проверьте количество партиций Kafka, на которые подписано задание, и параметр конфигурации FE `max_routine_load_task_concurrent_num`.

### Как использовать более старую версию Kafka (< 0.10.0.0)? {#how-to-use-an-older-kafka-version--01000}

Задайте `kafka_broker_version_fallback` в конфигурации BE или укажите совместимую версию в `property.broker.version.fallback` при создании задания.

### Как указать целевую таблицу при загрузке из одного потока в несколько таблиц? {#how-to-specify-the-target-table-for-single-stream-multi-table-import}

Значение сообщения Kafka (Value) должно содержать имя таблицы в формате `table_name|<data>`. Имя должно точно совпадать с именем таблицы в Doris. Для динамических таблиц параметр `column_mapping` не поддерживается.

### Как посмотреть некорректные данные, которые не удалось загрузить? {#how-to-view-the-dirty-data-that-failed-to-import}

Выполните `SHOW ROUTINE LOAD FOR <job_name>` и проверьте поле `ErrorLogUrls` в результате. Откройте указанный URL в браузере или через `wget`, чтобы получить образец отфильтрованных данных и узнать причину ошибки.

### Нужно ли приостанавливать задание Routine Load перед изменением? {#must-i-pause-a-routine-load-job-before-modifying-it}

Да. Команда `ALTER ROUTINE LOAD` требует, чтобы задание находилось в состоянии `PAUSED`. Порядок изменения задания — `PAUSE ROUTINE LOAD` -> `ALTER ROUTINE LOAD` -> `RESUME ROUTINE LOAD`.

## Дополнительная справка {#more-help}

- Справочник SQL — [CREATE ROUTINE LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/CREATE-ROUTINE-LOAD)
- Чтобы получить дополнительную справку, выполните `HELP ROUTINE LOAD` в командной строке клиента.
