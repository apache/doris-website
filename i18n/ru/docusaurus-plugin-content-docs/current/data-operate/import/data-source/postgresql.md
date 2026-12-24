---
{
    "title": "PostgreSQL",
    "language": "ru",
    "description": "Doris поддерживает несколько способов загрузки данных из PostgreSQL, включая загрузку по запросу через JDBC Catalog, непрерывную полную и инкрементальную синхронизацию через Streaming Job и синхронизацию по CDC через Flink Doris Connector."
}
---

В Doris доступны следующие способы загрузки данных из PostgreSQL.

- **Загрузка данных из PostgreSQL через JDBC Catalog**

Doris использует JDBC Catalog для подключения PostgreSQL в качестве внешнего каталога. Это позволяет выполнять SQL-запросы непосредственно к данным в PostgreSQL. В сочетании с `INSERT INTO` или `CREATE TABLE AS SELECT` этот способ подходит для разовой миграции или периодической пакетной загрузки.

- **Непрерывная синхронизация данных из PostgreSQL через Streaming Job**

С помощью Streaming Job Doris непрерывно синхронизирует полный набор данных и последующие изменения из PostgreSQL. Благодаря интеграции с [Flink CDC](https://github.com/apache/flink-cdc) Doris поддерживает непрерывную работу задания, читает журнал WAL из PostgreSQL и записывает данные в таблицы Doris с семантикой «ровно один раз». Поддерживаются два режима — синхронизация с сопоставлением через SQL и синхронизация с автоматическим созданием таблиц. Эта возможность доступна начиная с версии Doris 4.1.0.

- **Загрузка данных из PostgreSQL через Flink Doris Connector**

Используйте Flink Doris Connector вместе с Flink Postgres CDC для синхронизации в реальном времени. Этот способ подходит, если данные нужно дополнительно обрабатывать в потоке средствами Flink. Коннектор также предоставляет инструмент для синхронизации всей базы данных в один клик. Подробнее см. в разделе [Flink Doris Connector](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md).

- **Загрузка данных из PostgreSQL сторонними инструментами**

Инструменты интеграции данных, такие как [DataX](../../../connection-integration/data-integration/datax.md), [SeaTunnel](../../../connection-integration/data-integration/seatunnel.md) и [CloudCanal](../../../connection-integration/data-integration/cloudcanal.md), также поддерживают синхронизацию данных из PostgreSQL в Doris.

В большинстве случаев для разовой миграции данных достаточно использовать JDBC Catalog напрямую. Если нужна непрерывная полная и инкрементальная синхронизация, рекомендуется Streaming Job.

## Загрузка данных из PostgreSQL через JDBC Catalog {#loading-postgresql-data-via-jdbc-catalog}

Подключите PostgreSQL в качестве внешнего каталога через JDBC Catalog, затем загрузите данные с помощью `INSERT INTO` или `CREATE TABLE AS SELECT`. Подробный синтаксис приведён в разделе [JDBC PostgreSQL Catalog](../../../lakehouse/catalogs/jdbc-pg-catalog.md).

### Шаг 1. Подготовьте данные в PostgreSQL {#step-1-prepare-data-in-postgresql}

```sql
CREATE TABLE public.students (
    id    INT PRIMARY KEY,
    name  VARCHAR(64),
    age   INT
);

INSERT INTO public.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

### Шаг 2. Создайте объект Catalog в Doris {#step-2-create-a-catalog-in-doris}

```sql
CREATE CATALOG pg_catalog PROPERTIES (
    "type"         = "jdbc",
    "user"         = "postgres",
    "password"     = "postgres",
    "jdbc_url"     = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url"   = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver"
);
```

### Шаг 3. Создайте целевую таблицу в Doris {#step-3-create-the-target-table-in-doris}

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id    INT,
    name  VARCHAR(64),
    age   INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### Шаг 4. Загрузите данные с помощью INSERT INTO {#step-4-load-data-with-insert-into}

```sql
INSERT INTO doris_db.students
SELECT id, name, age FROM pg_catalog.postgres.public.students;
```

Если целевую таблицу ещё предстоит создать, можно использовать `CREATE TABLE AS SELECT`, чтобы создать её и загрузить данные за один шаг.

```sql
CREATE TABLE doris_db.students
PROPERTIES ("replication_num" = "1")
AS
SELECT * FROM pg_catalog.postgres.public.students;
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

## Непрерывная синхронизация данных из PostgreSQL через Streaming Job {#continuously-syncing-postgresql-data-via-streaming-job}

Streaming Job непрерывно читает журнал WAL PostgreSQL через Flink CDC и записывает данные в Doris. Поддерживаются два режима.

- [PostgreSQL CDC с автоматическим созданием таблиц](../import-way/streaming-job/continuous-load-postgresql-database.md). Doris автоматически создаёт целевые таблицы при первой синхронизации. Параметр `include_tables` позволяет синхронизировать одну, несколько или все таблицы. Режим обеспечивает семантику «как минимум один раз».
- [PostgreSQL CDC с сопоставлением через SQL](../import-way/streaming-job/continuous-load-postgresql-table.md). Целевую таблицу нужно заранее создать в Doris. Режим поддерживает гибкое сопоставление столбцов и преобразование данных, а также обеспечивает семантику «ровно один раз».

### Ограничения {#limitations}

1. Поддерживаются только таблицы с первичным ключом (Unique Key).
2. Требуется привилегия Load. Для автоматического создания целевых таблиц при первом запуске также нужна привилегия Create.
3. Возможность доступна начиная с версии Doris 4.1.0.

### Предварительные требования {#prerequisites}

Перед отправкой задания Streaming Job включите логическую репликацию (`wal_level=logical`) на стороне PostgreSQL и предоставьте пользователю соответствующие права REPLICATION. Подробности настройки для разных сред приведены в руководствах ниже.

- [Руководство по настройке Amazon RDS PostgreSQL](../import-way/streaming-job/prerequisites/amazon-rds-postgresql.md)
- [Руководство по настройке Amazon Aurora PostgreSQL](../import-way/streaming-job/prerequisites/amazon-aurora-postgresql.md)
- Особенности и необходимые права для каждого режима описаны в разделе [Обзор непрерывной загрузки данных](../import-way/streaming-job/continuous-load-overview.md).

Вместо `<sync-user>` и `<sync-password>` укажите соответственно имя пользователя и пароль учётной записи, которую вы создали для синхронизации на стороне PostgreSQL.

### Пример синхронизации с автоматическим созданием таблиц {#operation-example-auto-table-creation-sync}

В режиме синхронизации с автоматическим созданием таблиц используется синтаксис `FROM POSTGRES ... TO DATABASE ...`. В качестве цели указывается база данных Doris. Целевые таблицы создаются автоматически при первой синхронизации.

#### Шаг 1. Подготовьте данные в PostgreSQL {#step-1-prepare-data-in-postgresql-1}

```sql
CREATE TABLE public.students (
    id    INT PRIMARY KEY,
    name  VARCHAR(64),
    age   INT
);

INSERT INTO public.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### Шаг 2. Создайте целевую базу данных в Doris {#step-2-create-the-target-database-in-doris}

В этом режиме **таблицы создаются автоматически**. Целевая база данных, в которой они будут размещаться, должна уже существовать.

```sql
CREATE DATABASE IF NOT EXISTS doris_db;
```

#### Шаг 3. Создайте задание Streaming Job {#step-3-create-a-streaming-job}

В примере ниже параметр `include_tables` используется для синхронизации только таблицы `students`. Если таблиц несколько, перечислите их через запятую. Чтобы синхронизировать всю базу данных, оставьте параметр пустым.

```sql
CREATE JOB pg_db_sync
ON STREAMING
FROM POSTGRES (
    "jdbc_url"       = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url"     = "postgresql-42.5.1.jar",
    "driver_class"   = "org.postgresql.Driver",
    "user"           = "<sync-user>",
    "password"       = "<sync-password>",
    "database"       = "postgres",
    "schema"         = "public",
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

#### Шаг 5. Проверьте автоматически созданные таблицы Doris и загруженные данные {#step-5-inspect-auto-created-doris-tables-and-loaded-data}

```sql
SHOW TABLES FROM doris_db;
SELECT * FROM doris_db.students;
```

Другие типовые операции и полное описание параметров приведены в разделе [PostgreSQL CDC с автоматическим созданием таблиц](../import-way/streaming-job/continuous-load-postgresql-database.md).

### Пример синхронизации с сопоставлением через SQL {#operation-example-sql-mapping-sync}

#### Шаг 1. Подготовьте данные в PostgreSQL {#step-1-prepare-data-in-postgresql-2}

```sql
CREATE TABLE public.students (
    id    INT PRIMARY KEY,
    name  VARCHAR(64),
    age   INT
);

INSERT INTO public.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### Шаг 2. Создайте целевую таблицу в Doris {#step-2-create-the-target-table-in-doris}

Для синхронизации с сопоставлением через SQL целевую таблицу нужно создать заранее.

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id    INT,
    name  VARCHAR(64),
    age   INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

#### Шаг 3. Создайте задание Streaming Job {#step-3-create-a-streaming-job-1}

В команде [CREATE STREAMING JOB](../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) используйте синтаксис `INSERT INTO ... SELECT * FROM cdc_stream(...)`.

```sql
CREATE JOB pg_students_sync
ON STREAMING
DO
INSERT INTO doris_db.students
SELECT * FROM cdc_stream(
    "type"         = "postgres",
    "jdbc_url"     = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url"   = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user"         = "<sync-user>",
    "password"     = "<sync-password>",
    "database"     = "postgres",
    "schema"       = "public",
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

Другие типовые операции (приостановка, возобновление, удаление, проверка состояния задачи и т. д.) и полное описание параметров приведены в разделе [PostgreSQL CDC с сопоставлением через SQL](../import-way/streaming-job/continuous-load-postgresql-table.md).
