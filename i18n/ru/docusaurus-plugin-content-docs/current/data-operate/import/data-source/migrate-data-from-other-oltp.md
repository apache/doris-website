---
{
    "title": "Миграция данных из других TP-систем",
    "language": "ru",
    "description": "Как перенести данные из OLTP-систем, таких как MySQL, SQL Server, Oracle и PostgreSQL, в Apache Doris. Описаны оба варианта синхронизации — офлайн и в реальном времени.",
    "keywords": [
        "миграция из MySQL в Doris",
        "миграция из Oracle в Doris",
        "миграция из SQL Server в Doris",
        "синхронизация из PostgreSQL в Doris",
        "миграция данных из OLTP-систем",
        "Flink CDC Doris",
        "JDBC Catalog",
        "синхронизация всей базы данных"
    ]
}
---

<!-- Knowledge type: Architecture selection decision / Operational steps -->
<!-- Applicable scenario: Migrating or synchronizing data from OLTP databases (MySQL / SQL Server / Oracle / PostgreSQL) to Apache Doris -->

В этом документе описано, как перенести данные из традиционных транзакционных баз данных (OLTP / TP), таких как MySQL, SQL Server, Oracle и PostgreSQL, в Apache Doris. В Doris есть несколько способов загрузки данных для разовой миграции, пакетной синхронизации офлайн и инкрементальной синхронизации в реальном времени.

## Обзор вариантов миграции {#overview-of-migration-options}

В таблице приведены основные варианты миграции, которые поддерживает Doris. Можно выбрать один из них с учётом объёма данных, допустимой задержки синхронизации и необходимости захвата изменений данных (CDC).

| Вариант | Когда использовать | Режим синхронизации | Поддержка синхронизации всей базы данных | Поддержка инкрементальной синхронизации / CDC |
|------|----------|----------|--------------|--------------------|
| Multi-Catalog | Разовая миграция, произвольные запросы, создание таблиц с помощью CTAS | Офлайн / по запросу | Реализуется с помощью SQL | Нет |
| Flink Doris Connector (JDBC) | Пакетная синхронизация офлайн в среде Flink | Офлайн | Нет | Нет |
| Flink Doris Connector (CDC) | Полная и инкрементальная синхронизация в реальном времени | В реальном времени | Да | Да (INSERT / UPDATE / DELETE) |
| Spark Connector | Пакетная запись данных в среде Spark | Офлайн | Нет | Нет |
| Streaming Job | Встроенная в Doris непрерывная синхронизация из MySQL / PostgreSQL | Потоковый (непрерывный) | Да | Да |
| Сторонние инструменты (NineData / DataX / SeaTunnel / CloudCanal) | Использование имеющейся платформы синхронизации, управление через визуальный интерфейс | Офлайн / в реальном времени | Да | Да |

> Примечание — если нужно выполнить миграцию без внешнего вычислительного движка, используйте **Multi-Catalog** или **Streaming Job**. Если нужна инкрементальная синхронизация в реальном времени, используйте **Flink Doris Connector + CDC**, **Streaming Job** или **NineData** (для синхронизации из MySQL-совместимых источников в Doris).

---

## Вариант 1. Multi-Catalog (рекомендуется для разовой миграции) {#option-1-multi-catalog-recommended-for-one-time-migration}

С помощью JDBC Catalog подключите таблицы базы данных TP-системы к Doris как внешние таблицы. Затем загрузите данные с помощью `INSERT INTO` или `CREATE TABLE AS SELECT (CTAS)`.

### Порядок действий {#steps}

1. Создайте JDBC Catalog с подключением к исходной базе данных TP-системы.
2. Используйте `INSERT INTO` для записи в существующую таблицу Doris или `CTAS`, чтобы создать таблицу и загрузить в неё данные за один шаг.
3. Сверьте число строк и проверьте соответствие полей.

### Пример миграции данных из MySQL {#example-migrating-data-from-mysql}

```sql
CREATE CATALOG mysql_catalog properties(
    'type' = 'jdbc',
    'user' = 'root',
    'password' = '123456',
    'jdbc_url' = 'jdbc:mysql://host:3306/mysql_db',
    'driver_url' = 'mysql-connector-java-8.0.25.jar',
    'driver_class' = 'com.mysql.cj.jdbc.Driver'
);

-- Load into an existing table with INSERT INTO
INSERT INTO internal.doris_db.tbl1
SELECT * FROM mysql_catalog.mysql_db.table1;

-- Create the table and load data in one step with CTAS
CREATE TABLE internal.doris_db.tbl1
PROPERTIES('replication_num' = '1')
AS
SELECT * FROM mysql_catalog.mysql_db.table1;
```

Подробности см. в разделе [Загрузка данных через Catalog](../../../lakehouse/catalog-overview.md#data-ingestion).

---

## Вариант 2. Flink Doris Connector {#option-2-flink-doris-connector}

С помощью Flink можно синхронизировать данные TP-систем либо пакетно в режиме офлайн, либо инкрементально в реальном времени.

### 2.1 Синхронизация офлайн с Flink JDBC Source + Doris Sink {#21-offline-synchronization-flink-jdbc-source--doris-sink}

Этот вариант подходит для переноса данных офлайн в среде Flink. Общая схема показана в примере на Flink SQL.

```sql
CREATE TABLE student_source (
    id INT,
    name STRING,
    age INT,
  PRIMARY KEY (id) NOT ENFORCED
) WITH (
  'connector' = 'jdbc',
  'url' = 'jdbc:mysql://localhost:3306/mydatabase',
  'table-name' = 'students',
  'username' = 'username',
  'password' = 'password'
);

CREATE TABLE student_sink (
    id INT,
    name STRING,
    age INT
    )
    WITH (
      'connector' = 'doris',
      'fenodes' = '127.0.0.1:8030',
      'table.identifier' = 'test.students',
      'username' = 'root',
      'password' = 'password',
      'sink.label-prefix' = 'doris_label'
);

INSERT into student_sink select * from student_source;
```

Подробности см. в документации [Flink JDBC](https://nightlies.apache.org/flink/flink-docs-master/zh/docs/connectors/table/jdbc/#%e5%a6%82%e4%bd%95%e5%88%9b%e5%bb%ba-jdbc-%e8%a1%a8).

### 2.2 Синхронизация в реальном времени с Flink CDC {#22-real-time-synchronization-flink-cdc}

В одном задании Flink CDC можно выполнить полное чтение данных и инкрементальный захват изменений, а также синхронизировать события INSERT / UPDATE / DELETE.

#### Пример синхронизации одной таблицы в реальном времени {#single-table-real-time-synchronization-example}

```sql
SET 'execution.checkpointing.interval' = '10s';

CREATE TABLE cdc_mysql_source (
  id int
  ,name VARCHAR
  ,PRIMARY KEY (id) NOT ENFORCED
) WITH (
'connector' = 'mysql-cdc',
'hostname' = '127.0.0.1',
'port' = '3306',
'username' = 'root',
'password' = 'password',
'database-name' = 'database',
'table-name' = 'table'
);

-- Supports synchronization of INSERT / UPDATE / DELETE events
CREATE TABLE doris_sink (
id INT,
name STRING
)
WITH (
  'connector' = 'doris',
  'fenodes' = '127.0.0.1:8030',
  'table.identifier' = 'database.table',
  'username' = 'root',
  'password' = '',
  'sink.properties.format' = 'json',
  'sink.properties.read_json_by_line' = 'true',
  'sink.enable-delete' = 'true',  -- Synchronize delete events
  'sink.label-prefix' = 'doris_label'
);

insert into doris_sink select id,name from cdc_mysql_source;
```

#### Синхронизация всей базы данных или нескольких таблиц {#whole-database--multi-table-synchronization}

В Flink Doris Connector предусмотрена готовая функция синхронизации всей базы данных TP-системы или нескольких её таблиц. Она синхронизирует схему и записывает данные за один шаг.

```shell
<FLINK_HOME>bin/flink run \
    -Dexecution.checkpointing.interval=10s \
    -Dparallelism.default=1 \
    -c org.apache.doris.flink.tools.cdc.CdcTools \
    lib/flink-doris-connector-1.16-24.0.1.jar \
    mysql-sync-database \
    --database test_db \
    --mysql-conf hostname=127.0.0.1 \
    --mysql-conf port=3306 \
    --mysql-conf username=root \
    --mysql-conf password=123456 \
    --mysql-conf database-name=mysql_db \
    --including-tables "tbl1|test.*" \
    --sink-conf fenodes=127.0.0.1:8030 \
    --sink-conf username=root \
    --sink-conf password=123456 \
    --sink-conf jdbc-url=jdbc:mysql://127.0.0.1:9030 \
    --sink-conf sink.label-prefix=label \
    --table-conf replication_num=1
```

Подробности см. в разделе [Синхронизация всей базы данных](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md).

---

## Вариант 3. Spark Connector {#option-3-spark-connector}

Этот вариант подходит, если вы уже используете Spark для пакетной обработки. JDBC Source из Spark Connector позволяет читать данные из базы данных TP-системы, а Doris Sink — записывать их в Doris.

```java
val jdbcDF = spark.read
  .format("jdbc")
  .option("url", "jdbc:postgresql:dbserver")
  .option("dbtable", "schema.tablename")
  .option("user", "username")
  .option("password", "password")
  .load()

 jdbcDF.write.format("doris")
  .option("doris.table.identifier", "db.table")
  .option("doris.fenodes", "127.0.0.1:8030")
  .option("user", "root")
  .option("password", "")
  .save()
```

См. также

- [Подключение к другим базам данных через JDBC](https://spark.apache.org/docs/latest/sql-data-sources-jdbc.html)
- [Пакетная запись через Spark Doris Connector](../../../connection-integration/data-integration/spark-doris-connector.md#scenario-2-batch-write-doris-data)

---

## Вариант 4. Streaming Job (встроенная непрерывная синхронизация в Doris) {#option-4-streaming-job-built-in-continuous-synchronization-in-doris}

Встроенный механизм Streaming Job непрерывно синхронизирует данные из MySQL или PostgreSQL без внешнего вычислительного движка.

### Пример синхронизации нескольких таблиц {#multi-table-synchronization-example}

Укажите вместо `<sync-user>` и `<sync-password>` соответственно имя пользователя и пароль учётной записи для синхронизации, которую вы создали на исходном сервере MySQL. В имени пользователя опустите суффикс `@host`.

```sql
CREATE JOB multi_table_sync
ON STREAMING
FROM MYSQL (
        "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
        "driver_url" = "mysql-connector-j-8.0.31.jar",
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

Подробности см. в разделе [Непрерывная загрузка из Postgres / MySQL](../import-way/streaming-job/continuous-load-overview.md).

---

## Вариант 5. Сторонние инструменты синхронизации {#option-5-third-party-synchronization-tools}

Помимо встроенных средств, для миграции данных можно использовать сторонние инструменты синхронизации от сообщества или поставщиков. Это удобно, если вы уже пользуетесь платформой синхронизации или хотите управлять заданиями через визуальный интерфейс.

- [NineData](https://docs.ninedata.cloud/en/replication/mysql_to_others/mysql_to_doris/)
- [DataX](../../../connection-integration/data-integration/datax.md)
- [SeaTunnel](../../../connection-integration/data-integration/seatunnel.md)
- [CloudCanal](../../../connection-integration/data-integration/cloudcanal.md)

---

## Часто задаваемые вопросы {#faq}

**Вопрос 1. Какой вариант выбрать, чтобы разово перенести несколько таблиц из MySQL в Doris?**

Используйте **Multi-Catalog**. Создайте JDBC Catalog, затем выполните `INSERT INTO` или `CTAS`, чтобы завершить миграцию без дополнительных компонентов.

**Вопрос 2. Как инкрементально синхронизировать данные (включая UPDATE / DELETE) из MySQL в Doris в реальном времени?**

Используйте **Flink Doris Connector + Flink CDC** и задайте `sink.enable-delete = true` в Doris Sink либо воспользуйтесь встроенным в Doris механизмом **Streaming Job** для непрерывной синхронизации.

**Вопрос 3. Как за один шаг синхронизировать всю базу данных MySQL с Doris?**

Воспользуйтесь функцией синхронизации всей базы данных `mysql-sync-database` в Flink Doris Connector или синхронизацией нескольких таблиц в Streaming Job. Любой из этих вариантов позволяет за один шаг синхронизировать как схему, так и данные.

**Вопрос 4. Поддерживаются ли также Oracle, SQL Server и PostgreSQL в качестве исходных баз данных?**

Да. Multi-Catalog и коннекторы Flink и Spark поддерживают TP-базы данных, такие как Oracle, SQL Server и PostgreSQL, через соответствующие драйверы JDBC. В настоящее время Streaming Job поддерживает MySQL и PostgreSQL.

**Вопрос 5. Как задать число реплик таблицы Doris при миграции?**

Укажите `PROPERTIES('replication_num' = 'N')` в операторе `CTAS` или передайте `--table-conf replication_num=N` в команде Flink для синхронизации всей базы данных.
