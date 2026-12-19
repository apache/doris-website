---
{
    "title": "CDC_STREAM | Табличные функции",
    "language": "ru",
    "description": "Табличная функция CDC Stream (TVF) читает изменения в MySQL и PostgreSQL для инкрементальных запросов или для полной и инкрементальной синхронизации с помощью Streaming Job.",
    "sidebar_label": "CDC_STREAM"
}
---

# CDC_STREAM {#cdc_stream}

## Описание {#description}

Табличная функция CDC Stream (TVF) использует CDC для чтения изменений данных из реляционных баз данных, таких как MySQL и PostgreSQL. Благодаря интеграции с [Flink CDC](https://github.com/apache/flink-cdc) функция непрерывно читает журналы изменений базы данных (Binlog/WAL) и передаёт результаты оператору INSERT задания Streaming Job для записи в Doris.

> Функция поддерживается начиная с версии 4.1.0.

Функцию обычно используют вместе с `CREATE JOB ON STREAMING` для непрерывной полной и инкрементальной синхронизации одной таблицы с сопоставлением данных средствами SQL. Подробнее см. [Синхронизация из MySQL через CDC с сопоставлением данных средствами SQL](../../../data-operate/import/import-way/streaming-job/continuous-load-mysql-table.md) и [Синхронизация из PostgreSQL через CDC с сопоставлением данных средствами SQL](../../../data-operate/import/import-way/streaming-job/continuous-load-postgresql-table.md).

:::note
При самостоятельном использовании табличная функция CDC Stream поддерживает только инкрементальную синхронизацию данных. Чтение полного снимка недоступно. В сочетании с [CREATE STREAMING JOB](../../sql-statements/job/CREATE-STREAMING-JOB.md) функция поддерживает полную и инкрементальную синхронизацию.
:::

## Особенности использования {#usage-notes}

1. При самостоятельном использовании табличная функция CDC Stream поддерживает только инкрементальную синхронизацию. В сочетании с `CREATE JOB ON STREAMING` она поддерживает полную и инкрементальную синхронизацию.
2. Обычно функцию используют вместе с `CREATE JOB ON STREAMING`. Использовать её в обычных запросах не рекомендуется.
3. Если для `skip_snapshot_backfill` задано значение `true`, применяется семантика «как минимум один раз».
4. В MySQL необходимо включить Binlog (`binlog_format=ROW`). Если диапазон `server_id` задан явно, число идентификаторов в нём должно быть не меньше `snapshot_parallelism`.
5. В PostgreSQL необходимо включить логическую репликацию (`wal_level=logical`). Пользователь должен заранее создать указанные им слоты репликации и публикации и самостоятельно удалить их после использования.
6. При `ssl_mode=verify-ca` необходимо также задать `ssl_rootcert`.
7. При `include_delete_sign=true` целевая таблица должна быть таблицей модели Unique Key в режиме Merge-on-Write. Столбец `__DORIS_DELETE_SIGN__` необходимо явно сопоставить в обоих списках — в списке целевых столбцов INSERT и в списке SELECT.

## Синтаксис {#syntax}

```sql
cdc_stream(
    "type" = "<source_type>",
    "jdbc_url" = "<jdbc_url>",
    "driver_url" = "<driver_url>",
    "driver_class" = "<driver_class>",
    "user" = "<sync-user>",
    "password" = "<sync-password>",
    "table" = "<table>",
    "offset" = "<offset>"
    [, "database" = "<database>"]
    [, "schema" = "<schema>"]
    [, "<optional_property_key>" = "<optional_property_value>" [, ...] ]
)
```

## Параметры {#parameters}

| Параметр | Поддерживаемые источники | Обязательный | Значение по умолчанию | Описание |
| --- | --- | --- | --- | --- |
| `type` | MySQL, PostgreSQL | Да | - | Тип источника данных. Укажите `mysql` для MySQL или `postgres` для PostgreSQL. |
| `jdbc_url` | MySQL, PostgreSQL | Да | - | Строка подключения JDBC, например `jdbc:mysql://127.0.0.1:3306` или `jdbc:postgresql://127.0.0.1:5432/postgres`. |
| `driver_url` | MySQL, PostgreSQL | Да | - | Путь к JAR-файлу драйвера JDBC. Можно указать имя файла, абсолютный путь к локальному файлу или URL с протоколом HTTP. |
| `driver_class` | MySQL, PostgreSQL | Да | - | Имя класса драйвера JDBC. Используйте `com.mysql.cj.jdbc.Driver` для MySQL или `org.postgresql.Driver` для PostgreSQL. |
| `user` | MySQL, PostgreSQL | Да | - | Имя пользователя учётной записи для синхронизации в исходной базе данных. Для MySQL укажите имя без суффикса `@host`. |
| `password` | MySQL, PostgreSQL | Да | - | Пароль той же учётной записи для синхронизации. |
| `database` | MySQL, PostgreSQL | Обязателен для MySQL | Имя базы данных из URL подключения JDBC к PostgreSQL | Имя базы данных. Для PostgreSQL явно заданное значение переопределяет имя базы данных из URL подключения JDBC и не должно превышать 63 байта после кодирования в UTF-8. |
| `schema` | PostgreSQL | Да | - | Имя схемы PostgreSQL. |
| `table` | MySQL, PostgreSQL | Да | - | Имя таблицы для синхронизации. Каждый вызов табличной функции CDC Stream поддерживает одну исходную таблицу. |
| `offset` | MySQL, PostgreSQL | Да | - | Начальная позиция чтения. Значение `initial` включает полную и инкрементальную синхронизацию, `snapshot` — только полную, а `latest` — синхронизацию только тех изменений, которые произошли после запуска. MySQL также поддерживает `earliest`. Точную позицию для MySQL можно задать в формате JSON, например `{"file":"binlog.000001","pos":"154"}` или `{"gtids":"<gtid_set>"}`. Для PostgreSQL пример выглядит так — `{"lsn":"12345678"}`. |
| `snapshot_split_size` | MySQL, PostgreSQL | Нет | `40960` | Размер фрагмента в строках. При полной синхронизации таблица делится на несколько фрагментов. Значение должно быть положительным целым числом. Значение по умолчанию было `8096` в версиях до 4.1.4. |
| `snapshot_parallelism` | MySQL, PostgreSQL | Нет | `1` | Степень параллелизма на этапе полной синхронизации, то есть максимальное число фрагментов, которое задача может запланировать за один раз. Значение должно быть положительным целым числом. |
| `skip_snapshot_backfill` | MySQL, PostgreSQL | Нет | `false` | Определяет, пропускать ли применение инкрементальных изменений во время создания снимка. Если задано значение `true`, применяется семантика «как минимум один раз». |
| `ssl_mode` | MySQL, PostgreSQL | Нет | `disable` | Режим SSL. Допустимые значения — `disable`, `require` и `verify-ca`. |
| `ssl_rootcert` | MySQL, PostgreSQL | Обязателен при выполнении условия | - | Файл сертификата центра сертификации (CA) в формате `FILE:<file_name>`. Обязателен, если для `ssl_mode` задано значение `verify-ca`. Сначала загрузите файл с помощью [CREATE FILE](../../sql-statements/security/CREATE-FILE.md). |
| `server_id` | MySQL | Нет | Генерируется автоматически | Идентификатор сервера для компонента чтения MySQL CDC. Можно указать одно значение, например `5400`, или замкнутый диапазон, например `5400-5408`. Ширина диапазона должна быть не меньше `snapshot_parallelism`. |
| `slot_name` | PostgreSQL | Нет | `doris_cdc_<job_id>` | Имя слота логической репликации. Имя может содержать только строчные буквы, цифры и знаки подчёркивания. Оно не может начинаться с цифры и должно содержать не более 63 символов. Пользовательский слот необходимо создать заранее. Doris его не удаляет. |
| `publication_name` | PostgreSQL | Нет | `doris_pub_<job_id>` | Имя публикации. Действуют те же правила именования, что и для `slot_name`. Пользовательскую публикацию необходимо создать заранее и включить в неё исходную таблицу. Doris такую публикацию не удаляет. |
| `include_delete_sign` | MySQL, PostgreSQL | Нет | `false` | Определяет, выводить ли дополнительный столбец `__DORIS_DELETE_SIGN__`. Задайте `true`, чтобы операции DELETE в источнике приводили к удалению записей в таблице Doris с первичным ключом. |

## Возвращаемое значение {#return-value}

Функция возвращает столбцы исходной таблицы. Имена и типы столбцов определяются схемой исходной таблицы, а значения NULL из источника возвращаются с типами соответствующих столбцов. Если задано `include_delete_sign=true`, результат содержит дополнительный столбец типа `TINYINT` с именем `__DORIS_DELETE_SIGN__`. Для обычных записей его значение равно `0`, для записей об удалении — `1`. Если источник данных недоступен, исходную таблицу не удаётся найти или указан недопустимый параметр, возникает ошибка на этапе анализа или выполнения функции. Данные при этом не возвращаются.

Начиная с версии 4.1.5, при использовании функции в задании Streaming Job для операций CDC проверяются права доступа в Doris от имени создателя задания. Для задач, завершившихся сбоем, стандартный механизм автоматического повторного запуска не применяется. Подробнее см. [Учётная запись и обработка сбоев при непрерывной загрузке](../../../data-operate/import/import-way/streaming-job/continuous-load-overview.md#cdc-task-identity-and-failure-handling).

## Примеры {#examples}

- Непрерывная синхронизация одной таблицы из MySQL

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

  ```text
  The Job is created successfully; the source table's initial data and subsequent Binlog changes are continuously written to db1.target_table.
  ```

- Непрерывная синхронизация одной таблицы из PostgreSQL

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

  ```text
  The Job is created successfully; the source table's initial data and subsequent WAL changes are continuously written to db1.target_table.
  ```

- Сопоставление столбцов и преобразование данных

  ```sql
  CREATE JOB mysql_cdc_transform_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table (id, name, age)
  SELECT id, name, cast(age as INT) as age
  FROM cdc_stream(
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

  ```text
  The Job is created successfully; after age is converted to INT, the selected columns are continuously written to db1.target_table.
  ```

- Синхронизация операций DELETE из источника

  ```sql
  CREATE JOB mysql_cdc_delete_job
  ON STREAMING
  DO
  INSERT INTO db1.target_table (id, name, __DORIS_DELETE_SIGN__)
  SELECT id, name, __DORIS_DELETE_SIGN__
  FROM cdc_stream(
      "type" = "mysql",
      "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
      "driver_url" = "mysql-connector-java-8.0.25.jar",
      "driver_class" = "com.mysql.cj.jdbc.Driver",
      "user" = "<sync-user>",
      "password" = "<sync-password>",
      "database" = "source_db",
      "table" = "source_table",
      "offset" = "initial",
      "include_delete_sign" = "true"
  );
  ```

  ```text
  The Job is created successfully; regular records carry delete sign 0, and DELETE records carry delete sign 1.
  ```
