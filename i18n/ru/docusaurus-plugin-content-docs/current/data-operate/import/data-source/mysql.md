---
{
    "title": "MySQL",
    "language": "ru",
    "description": "Doris поддерживает несколько способов загрузки данных из MySQL, включая загрузку по запросу через JDBC Catalog, непрерывную синхронизацию с полной и инкрементальной загрузкой через Streaming Job и CDC-синхронизацию через Flink Doris Connector."
}
---

В Doris доступны следующие способы загрузки данных из MySQL.

- **Загрузка данных MySQL через JDBC Catalog**

Doris подключает MySQL как внешний Catalog через JDBC Catalog. Это позволяет выполнять SQL-запросы напрямую к данным MySQL. В сочетании с `INSERT INTO` или `CREATE TABLE AS SELECT` этот способ подходит для разовой миграции или периодической пакетной загрузки.

- **Непрерывная синхронизация данных MySQL через Streaming Job**

Streaming Job обеспечивает непрерывную полную и инкрементальную синхронизацию данных из MySQL в Doris. Благодаря встроенному механизму чтения [Flink CDC](https://github.com/apache/flink-cdc) Doris поддерживает непрерывную работу задания, читает Binlog из MySQL и записывает данные в таблицы Doris с семантикой exactly-once. Поддерживаются два режима — синхронизация с сопоставлением через SQL и синхронизация с автоматическим созданием таблиц. Эта возможность доступна начиная с Doris 4.1.0.

- **Загрузка данных MySQL через Flink Doris Connector**

Используйте Flink Doris Connector вместе с Flink MySQL CDC для синхронизации в реальном времени. Этот способ подходит, если во Flink нужна дополнительная логика потоковой обработки. Коннектор также предоставляет инструмент для синхронизации всей базы данных в один клик. Подробнее см. в разделе [Flink Doris Connector](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md).

- **Загрузка данных MySQL с помощью сторонних инструментов**

Инструменты интеграции данных, такие как [DataX](../../../connection-integration/data-integration/datax.md), [SeaTunnel](../../../connection-integration/data-integration/seatunnel.md) и [CloudCanal](../../../connection-integration/data-integration/cloudcanal.md), также поддерживают синхронизацию данных из MySQL в Doris.

В большинстве случаев для разовой миграции данных можно использовать JDBC Catalog напрямую. Если требуется непрерывная синхронизация с полной и инкрементальной загрузкой, рекомендуется использовать Streaming Job.

## Загрузка данных MySQL через JDBC Catalog {#loading-mysql-data-via-jdbc-catalog}

Подключите MySQL как внешний Catalog через JDBC Catalog, затем используйте `INSERT INTO` или `CREATE TABLE AS SELECT` для загрузки данных. Подробное описание синтаксиса см. в разделе [JDBC MySQL Catalog](../../../lakehouse/catalogs/jdbc-mysql-catalog.md).

### Шаг 1. Подготовьте данные в MySQL {#step-1-prepare-data-in-mysql}

```sql
CREATE TABLE test.students (
    id     INT PRIMARY KEY,
    name   VARCHAR(64),
    age    INT
);

INSERT INTO test.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

### Шаг 2. Создайте Catalog в Doris {#step-2-create-a-catalog-in-doris}

```sql
CREATE CATALOG mysql_catalog PROPERTIES (
    "type"         = "jdbc",
    "user"         = "root",
    "password"     = "123456",
    "jdbc_url"     = "jdbc:mysql://127.0.0.1:3306/test",
    "driver_url"   = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver"
);
```

### Шаг 3. Создайте целевую таблицу в Doris {#step-3-create-the-target-table-in-doris}

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id     INT,
    name   VARCHAR(64),
    age    INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### Шаг 4. Загрузите данные с помощью INSERT INTO {#step-4-load-data-with-insert-into}

```sql
INSERT INTO doris_db.students
SELECT id, name, age FROM mysql_catalog.test.students;
```

Если целевая таблица ещё не создана, можно использовать `CREATE TABLE AS SELECT`, чтобы создать её и загрузить данные за один шаг.

```sql
CREATE TABLE doris_db.students
PROPERTIES ("replication_num" = "1")
AS
SELECT * FROM mysql_catalog.test.students;
```

### Шаг 5. Проверьте загруженные данные {#step-5-verify-loaded-data}

```sql
SELECT * FROM doris_db.students;
+----+-------+------+
| id | name  | age  |
+----+-------+------+
|  1 | Emily |   25 |
|  2 | Bob   |   30 |
+----+-------+------+
```

## Непрерывная синхронизация данных MySQL через Streaming Job {#continuously-syncing-mysql-data-via-streaming-job}

Streaming Job непрерывно читает Binlog MySQL через Flink CDC и записывает данные в Doris. Поддерживаются два режима.

- [MySQL CDC с автоматическим созданием таблиц](../import-way/streaming-job/continuous-load-mysql-database.md) — Doris автоматически создаёт целевые таблицы при первой синхронизации. Используйте `include_tables`, чтобы синхронизировать одну, несколько или все таблицы. Этот режим обеспечивает семантику at-least-once.
- [MySQL CDC с сопоставлением через SQL](../import-way/streaming-job/continuous-load-mysql-table.md) — целевую таблицу нужно заранее создать в Doris. Этот режим поддерживает гибкое сопоставление столбцов, преобразование данных и семантику exactly-once.

### Ограничения {#limitations}

1. Поддерживаются только таблицы с первичным ключом (Unique Key).
2. Требуется право Load. При первом запуске в режиме синхронизации с автоматическим созданием таблиц также требуется право Create для создания целевых таблиц.
3. Эта возможность доступна начиная с Doris 4.1.0.

### Предварительные требования {#prerequisites}

Перед отправкой задания Streaming Job включите Binlog в MySQL и предоставьте пользователю соответствующие права REPLICATION. Действия по настройке для разных сред описаны в руководствах ниже.

- [Руководство по настройке Amazon RDS MySQL](../import-way/streaming-job/prerequisites/amazon-rds-mysql.md)
- [Руководство по настройке Amazon Aurora MySQL](../import-way/streaming-job/prerequisites/amazon-aurora-mysql.md)
- Примечания и список необходимых прав для каждого режима см. в разделе [Обзор непрерывной загрузки](../import-way/streaming-job/continuous-load-overview.md).

Подставьте вместо `<sync-user>` и `<sync-password>` имя пользователя и пароль учётной записи, которую вы создали для синхронизации на стороне источника MySQL. Укажите имя пользователя без суффикса `@host`.

### Пример синхронизации с автоматическим созданием таблиц {#operation-example-auto-table-creation-sync}

В режиме синхронизации с автоматическим созданием таблиц используется синтаксис `FROM MYSQL ... TO DATABASE ...`. В качестве цели указывается база данных Doris, а целевые таблицы создаются автоматически при первой синхронизации.

#### Шаг 1. Подготовьте данные в MySQL {#step-1-prepare-data-in-mysql-1}

```sql
CREATE TABLE test.students (
    id     INT PRIMARY KEY,
    name   VARCHAR(64),
    age    INT
);

INSERT INTO test.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### Шаг 2. Создайте целевую базу данных в Doris {#step-2-create-the-target-database-in-doris}

Целевая база данных должна уже существовать. В режиме синхронизации с автоматическим созданием таблиц **заранее создавать таблицы не требуется**.

```sql
CREATE DATABASE IF NOT EXISTS doris_db;
```

#### Шаг 3. Создайте задание Streaming Job {#step-3-create-a-streaming-job}

В примере ниже параметр `include_tables` задан так, чтобы синхронизировать только таблицу `students`. Чтобы синхронизировать несколько таблиц, перечислите их через запятую. Для синхронизации всей базы данных оставьте параметр пустым.

```sql
CREATE JOB mysql_db_sync
ON STREAMING
FROM MYSQL (
    "jdbc_url"       = "jdbc:mysql://127.0.0.1:3306",
    "driver_url"     = "mysql-connector-java-8.0.25.jar",
    "driver_class"   = "com.mysql.cj.jdbc.Driver",
    "user"           = "<sync-user>",
    "password"       = "<sync-password>",
    "database"       = "test",
    "include_tables" = "students",
    "offset"         = "initial"
)
TO DATABASE doris_db (
    "table.create.properties.replication_num" = "1"  -- set to 1 in single-BE deployments
);
```

#### Шаг 4. Проверьте состояние задания {#step-4-check-job-status}

```sql
SELECT * FROM jobs("type"="insert") WHERE ExecuteType = "STREAMING";
```

#### Шаг 5. Просмотрите автоматически созданные таблицы Doris и загруженные данные {#step-5-inspect-auto-created-doris-tables-and-loaded-data}

```sql
SHOW TABLES FROM doris_db;
SELECT * FROM doris_db.students;
```

Описание других распространённых операций и полный справочник по параметрам см. в разделе [MySQL CDC с автоматическим созданием таблиц](../import-way/streaming-job/continuous-load-mysql-database.md).

### Пример синхронизации с сопоставлением через SQL {#operation-example-sql-mapping-sync}

#### Шаг 1. Подготовьте данные в MySQL {#step-1-prepare-data-in-mysql-2}

```sql
CREATE TABLE test.students (
    id     INT PRIMARY KEY,
    name   VARCHAR(64),
    age    INT
);

INSERT INTO test.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### Шаг 2. Создайте целевую таблицу в Doris {#step-2-create-the-target-table-in-doris}

Для синхронизации с сопоставлением через SQL целевую таблицу нужно создать заранее.

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id     INT,
    name   VARCHAR(64),
    age    INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

#### Шаг 3. Создайте задание Streaming Job {#step-3-create-a-streaming-job-1}

Используйте [CREATE STREAMING JOB](../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) с синтаксисом `INSERT INTO ... SELECT * FROM cdc_stream(...)`.

```sql
CREATE JOB mysql_students_sync
ON STREAMING
DO
INSERT INTO doris_db.students
SELECT * FROM cdc_stream(
    "type"         = "mysql",
    "jdbc_url"     = "jdbc:mysql://127.0.0.1:3306",
    "driver_url"   = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user"         = "<sync-user>",
    "password"     = "<sync-password>",
    "database"     = "test",
    "table"        = "students",
    "offset"       = "initial"
);
```

#### Шаг 4. Проверьте состояние задания {#step-4-check-job-status-1}

```sql
SELECT * FROM jobs("type"="insert") WHERE ExecuteType = "STREAMING";
```

#### Шаг 5. Проверьте загруженные данные {#step-5-verify-loaded-data-1}

```sql
SELECT * FROM doris_db.students;
```

Описание других распространённых операций (приостановка, возобновление, удаление, проверка задачи и т. д.) и полный справочник по параметрам см. в разделе [MySQL CDC с сопоставлением через SQL](../import-way/streaming-job/continuous-load-mysql-table.md).
