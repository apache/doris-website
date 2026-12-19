---
{
    "title": "CREATE STREAMING JOB",
    "language": "ru",
    "description": "Используйте CREATE STREAMING JOB для непрерывной загрузки данных из TVF или синхронизации таблиц из MySQL и PostgreSQL в Doris."
}
---

## Описание {#description}

Doris Streaming Job — это задание непрерывной загрузки данных на базе механизма Job. После отправки задания Doris выполняет его непрерывно, в реальном времени запрашивая данные из TVF или систем-источников и записывая их в таблицы Doris.

Поддерживаются два режима.

- **Режим TVF**. Синтаксис `DO INSERT INTO ... SELECT FROM TVF()` позволяет непрерывно записывать данные из TVF в одну указанную таблицу Doris. Поддерживаются [S3 TVF](../../sql-functions/table-valued-functions/s3.md) и [CDC Stream TVF](../../sql-functions/table-valued-functions/cdc-stream.md).
- **Режим CDC для нескольких таблиц**. Синтаксис `FROM <sourceType> TO DATABASE` позволяет непрерывно синхронизировать с Doris данные из нескольких таблиц исходной базы данных, выполняя полную и инкрементальную загрузку. При первой синхронизации Doris автоматически создаёт целевые таблицы.

Подробнее см. в разделе [Непрерывная загрузка](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md).

## Синтаксис {#syntax}

### Режим TVF {#tvf-mode}

```SQL
CREATE JOB <job_name>
[ PROPERTIES (
    <job_property>
    [ , ... ]
    )
]
ON STREAMING
[ COMMENT <comment> ]
DO <Insert_Command> 
```

### Режим CDC для нескольких таблиц {#multi-table-cdc-mode}

```SQL
CREATE JOB <job_name>
[ PROPERTIES (
    <job_property>
    [ , ... ]
    )
]
ON STREAMING
[ COMMENT <comment> ]
FROM <sourceType> (
    <source_property>
    [ , ... ]
)
TO DATABASE <target_db> (
    <target_property>
    [ , ... ]
)
```

## Обязательные параметры {#required-parameters}

**1. `<job_name>`**
> Имя задания, которое однозначно идентифицирует событие в базе данных. Имя задания должно быть глобально уникальным. Если задание с таким именем уже существует, Doris сообщит об ошибке.

**2. `<Insert_Command>`** (режим TVF)
> Предложение DO задаёт операцию, выполняемую при запуске задания, — оператор INSERT INTO SELECT FROM TVF. Поддерживаются [S3 TVF](../../sql-functions/table-valued-functions/s3.md) и [CDC Stream TVF](../../sql-functions/table-valued-functions/cdc-stream.md).

**3. `<sourceType>`** (режим CDC для нескольких таблиц)
> В настоящее время поддерживаются источники данных типов `MYSQL` и `POSTGRES`.

**4. `<source_property>`** (режим CDC для нескольких таблиц)

| Параметр | Источники | Значение по умолчанию | Описание |
| --- | --- | --- | --- |
| `jdbc_url` | MySQL, PostgreSQL | - | Обязательный параметр. Строка подключения JDBC. |
| `driver_url` | MySQL, PostgreSQL | - | Обязательный параметр. Путь к JAR-файлу драйвера JDBC. |
| `driver_class` | MySQL, PostgreSQL | - | Обязательный параметр. Имя класса драйвера JDBC. |
| `user` | MySQL, PostgreSQL | - | Обязательный параметр. Имя пользователя учётной записи для синхронизации в исходной базе данных. Для MySQL укажите имя без суффикса `@host`. |
| `password` | MySQL, PostgreSQL | - | Обязательный параметр. Пароль той же учётной записи для синхронизации. |
| `database` | MySQL, PostgreSQL | - | Обязательный параметр. Имя исходной базы данных. Для PostgreSQL оно должно совпадать с именем базы данных в URL подключения JDBC. |
| `schema` | PostgreSQL | - | Обязательный параметр. Имя схемы PostgreSQL. |
| `include_tables` | MySQL, PostgreSQL | - | Имена таблиц для синхронизации через запятую. Если параметр не задан, синхронизируются все таблицы базы данных или схемы. |
| `exclude_tables` | MySQL, PostgreSQL | - | Имена таблиц, исключаемых из синхронизации, через запятую. Параметр действует, только если `include_tables` не задан. |
| `table.<table_name>.target_table` | MySQL, PostgreSQL | Имя исходной таблицы | Задаёт имя целевой таблицы Doris для указанной исходной таблицы. |
| `table.<table_name>.exclude_columns` | MySQL, PostgreSQL | - | Имена неключевых столбцов исходной таблицы, исключаемых из синхронизации, через запятую. |
| `offset` | MySQL, PostgreSQL | `latest` | Начальная позиция чтения. Поддерживаются `initial`, `snapshot`, `latest` и точные позиции в формате JSON. MySQL также поддерживает `earliest`. |
| `snapshot_split_size` | MySQL, PostgreSQL | `40960` (`8096` до версии 4.1.4) | Размер части полного снимка в строках. Значение должно быть положительным целым числом. |
| `snapshot_parallelism` | MySQL, PostgreSQL | `1` | Максимальное количество частей снимка, которые Task может запланировать за один раз на этапе полной синхронизации. Значение должно быть положительным целым числом. |
| `ssl_mode` | MySQL, PostgreSQL | `disable` | Режим SSL. Допустимые значения — `disable`, `require` и `verify-ca`. |
| `ssl_rootcert` | MySQL, PostgreSQL | - | Файл сертификата центра сертификации в формате `FILE:<file_name>`. Обязательный параметр при `ssl_mode=verify-ca`. |
| `server_id` | MySQL | Генерируется автоматически | Идентификатор сервера для компонента чтения MySQL CDC. Можно указать одно значение, например `5400`, или замкнутый диапазон, например `5400-5408`. Ширина диапазона должна быть не меньше `snapshot_parallelism`. |
| `slot_name` | PostgreSQL | `doris_cdc_<job_id>` | Имя слота логической репликации. Если используется собственный слот, пользователь должен заранее создать его и управлять им. |
| `publication_name` | PostgreSQL | `doris_pub_<job_id>` | Имя публикации. Если используется собственная публикация, пользователь должен заранее создать её, включить в неё все синхронизируемые таблицы и управлять ею. |

> Поддержка `table.<table_name>.target_table`, `table.<table_name>.exclude_columns`, `offset=snapshot`, `ssl_mode`, `ssl_rootcert`, `server_id`, `slot_name` и `publication_name` появилась в версии 4.1.0.

Если заданы оба параметра, `include_tables` и `exclude_tables`, приоритет имеет `include_tables`. В именах `slot_name` и `publication_name` допустимы только строчные буквы, цифры и знаки подчёркивания. Имена не могут начинаться с цифры, а их длина не должна превышать 63 символа. Подробные сведения о различиях между источниками, форматах позиций в JSON и настройке сертификатов SSL см. в разделах [CDC для MySQL с автоматическим созданием таблиц](../../../data-operate/import/import-way/streaming-job/continuous-load-mysql-database.md) и [CDC для PostgreSQL с автоматическим созданием таблиц](../../../data-operate/import/import-way/streaming-job/continuous-load-postgresql-database.md).

**5. `<target_db>`** (режим CDC для нескольких таблиц)
> Имя целевой базы данных Doris, в которую загружаются данные.

**6. `<target_property>`** (режим CDC для нескольких таблиц)

| Параметр | Значение по умолчанию | Описание |
| --- | --- | --- |
| `table.create.properties.*` | - | Добавляет свойства таблицы при её создании в Doris, например `table.create.properties.replication_num`. |
| `load.strict_mode` | `false` | Определяет, включён ли строгий режим при записи через Stream Load. Допустимые значения — `true` и `false`. |
| `load.max_filter_ratio` | `0` | Максимально допустимая доля отфильтрованных строк в окне выборки. Допустимый диапазон — `[0, 1]`. Длительность окна выборки составляет `max_interval * 10` секунд. Если доля строк с ошибками в этом окне превышает заданное значение, выполнение задания приостанавливается. |

## Необязательные параметры {#optional-parameters}

**1. `<job_property>`**

| Параметр | Значение по умолчанию | Описание |
| --- | --- | --- |
| `max_interval` | `10` | Интервал планирования в секундах, когда в источнике нет новых файлов или данных. Значение должно быть целым числом не меньше 1. |
| `compute_group` | Вычислительная группа текущего сеанса или вычислительная группа пользователя по умолчанию | Поддерживается только в режиме с раздельным хранением и вычислениями. Указывает вычислительную группу, в которой выполняется задание. У пользователя должна быть привилегия USAGE для этой группы. |
| `session.<variable_name>` | Значение по умолчанию для соответствующей переменной сеанса | Поддерживается только в режиме TVF. Задаёт допустимую переменную сеанса Doris для задачи INSERT. |
| `s3.max_batch_files` | `256` | Запускает загрузку, когда число накопившихся файлов достигает этого значения. Используется только S3 TVF. |
| `s3.max_batch_bytes` | `10737418240` | Запускает загрузку, когда объём накопившихся данных достигает этого значения. Используется только S3 TVF. Значение задаётся в байтах. Допустимый диапазон — от 104857600 до 10737418240. |
| `offset` | - | Задаёт начальную позицию чтения из источника при создании S3 Streaming Job. Начальную позицию для MySQL/PostgreSQL нужно указать в параметрах источника. Для сброса позиции CDC через `ALTER JOB` требуется точная позиция в формате JSON. |

Все параметры CDC Stream TVF, включая `type`, `table` и `include_delete_sign`, описаны в разделе [CDC Stream](../../sql-functions/table-valued-functions/cdc-stream.md).

## Управление привилегиями {#privilege-control}

Пользователю, выполняющему эту команду SQL, требуются как минимум следующие привилегии.

| Привилегия | Объект | Примечания |
|:------------|:------------|:--------------------------------------|
| LOAD_PRIV | База данных | В настоящее время для этой операции поддерживается только привилегия **LOAD** |

## Примечания {#notes}

- В TASK хранятся только последние 100 записей.

### Использование PROPERTIES {#properties-usage}

С помощью `PROPERTIES` можно настраивать параметры выполнения задания, например менять интервал планирования или задавать переменные сеанса.

```sql
CREATE JOB my_job
PROPERTIES (
    "max_interval" = "30",
    "session.insert_max_filter_ratio" = "0.5"
)
ON STREAMING
DO
INSERT INTO db1.tbl1
SELECT * FROM S3(
    "uri" = "s3://bucket/s3/demo/*.csv",
    "format" = "csv",
    "column_separator" = ",",
    "s3.endpoint" = "https://s3.ap-southeast-1.amazonaws.com",
    "s3.region" = "ap-southeast-1",
    "s3.access_key" = "",
    "s3.secret_key" = ""
);
```

## Примеры {#examples}

### Режим TVF {#tvf-mode-1}

- Создайте задание, которое непрерывно отслеживает файлы в указанном каталоге S3 и загружает данные из файлов CSV в db1.tbl1.

    ```sql
    CREATE JOB my_job
    ON STREAMING
    DO 
    INSERT INTO db1.`tbl1`
    SELECT * FROM S3
    (
        "uri" = "s3://bucket/s3/demo/*.csv",
        "format" = "csv",
        "column_separator" = ",",
        "s3.endpoint" = "https://s3.ap-southeast-1.amazonaws.com",
        "s3.region" = "ap-southeast-1",
        "s3.access_key" = "",
        "s3.secret_key" = ""
    );
    ```

- Создайте задание для непрерывной синхронизации одной таблицы MySQL с Doris через CDC Stream TVF.

    ```sql
    CREATE JOB mysql_cdc_job
    ON STREAMING
    DO
    INSERT INTO db1.target_table
    SELECT * FROM cdc_stream(
        "type" = "mysql",
        "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
        "driver_url" = "mysql-connector-java-8.0.25.jar",
        "driver_class" = "com.mysql.cj.jdbc.Driver",
        "user" = "<sync-user>",
        "password" = "<sync-password>",
        "database" = "source_db",
        "table" = "source_table",
        "offset" = "initial"
    );
    ```

- Создайте задание для непрерывной синхронизации одной таблицы PostgreSQL с Doris через CDC Stream TVF.

    ```sql
    CREATE JOB pg_cdc_job
    ON STREAMING
    DO
    INSERT INTO db1.target_table
    SELECT * FROM cdc_stream(
        "type" = "postgres",
        "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
        "driver_url" = "postgresql-42.5.1.jar",
        "driver_class" = "org.postgresql.Driver",
        "user" = "<sync-user>",
        "password" = "<sync-password>",
        "database" = "postgres",
        "schema" = "public",
        "table" = "source_table",
        "offset" = "initial"
    );
    ```

### Режим CDC для нескольких таблиц {#multi-table-cdc-mode-1}

- Создайте задание для синхронизации таблиц user_info и order_info из источника MySQL в целевую базу данных target_test_db с самого начала.

    ```sql
    CREATE JOB multi_table_sync
    ON STREAMING
    FROM MYSQL (
            "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
            "driver_url" = "mysql-connector-java-8.0.25.jar",
            "driver_class" = "com.mysql.cj.jdbc.Driver",
            "user" = "<sync-user>",
            "password" = "<sync-password>",
            "database" = "test",
            "include_tables" = "user_info,order_info",
            "offset" = "initial"
    )
    TO DATABASE target_test_db (
        "table.create.properties.replication_num" = "1"
    )
    ```

- Создайте задание для непрерывной синхронизации изменений из таблицы test_tbls в исходной базе данных PostgreSQL с целевой базой данных target_test_db.

    ```sql
    CREATE JOB test_postgres_job
    ON STREAMING
    FROM POSTGRES (
        "jdbc_url" = "jdbc:postgresql://127.0.0.1:5432/postgres",
        "driver_url" = "postgresql-42.5.1.jar",
        "driver_class" = "org.postgresql.Driver",
        "user" = "<sync-user>",
        "password" = "<sync-password>",
        "database" = "postgres",
        "schema" = "public",
        "include_tables" = "test_tbls", 
        "offset" = "latest"
    )
    TO DATABASE target_test_db (
        "table.create.properties.replication_num" = "1"
    )
    ```

## Конфигурация {#config}

**fe.conf**

| Параметр | Значение по умолчанию | Описание |
| -------------------------------------- | ------- | ------------------------------------------- |
| max_streaming_job_num | 1024 | Максимальное количество заданий потоковой загрузки |
| job_streaming_task_exec_thread_num | 10 | Количество потоков для выполнения StreamingTask |
| max_streaming_task_show_count | 100 | Максимальное количество записей StreamingTask в памяти |
