---
{
    "title": "Insert Into Select",
    "language": "ru",
    "description": "INSERT INTO SELECT — способ синхронного импорта данных в Doris. Он поддерживает ETL между таблицами, импорт из внешних таблиц через Multi-Catalog и импорт файлов через TVF, гарантируя атомарность импорта.",
    "keywords": [
        "INSERT INTO SELECT",
        "импорт данных в Doris",
        "синхронный импорт",
        "импорт через Multi-Catalog",
        "импорт через TVF",
        "ETL-преобразование",
        "атомарность транзакций",
        "insert_timeout",
        "enable_insert_strict"
    ]
}
---

<!-- Knowledge type: Operation steps + Configuration parameters -->
<!-- Applicable scenarios: Data import / ETL transformation / External data source integration -->

INSERT INTO позволяет импортировать результат запроса в Doris в другую таблицу. Это способ **синхронного импорта**. Оператор возвращает результат сразу после выполнения, и по возвращённому значению можно определить, прошёл ли импорт успешно. INSERT INTO гарантирует **атомарность** импорта. Операция либо выполняется целиком, либо завершается ошибкой без записи данных.

## Сценарии использования {#use-cases}

INSERT INTO SELECT применяется главным образом в следующих трёх сценариях.

| Сценарий | Описание |
| --- | --- |
| ETL-преобразование между таблицами | Преобразуйте данные в таблице Doris с помощью ETL и запишите их в другую таблицу Doris. |
| Импорт данных из внешних таблиц | Подключите таблицы внешних систем, таких как MySQL или Hive, через Multi-Catalog. Затем импортируйте внешние данные в таблицу Doris с помощью INSERT INTO SELECT. |
| Прямой импорт из файлов | Используйте табличную функцию (TVF), чтобы выполнять запросы к файлам в объектном хранилище или HDFS как к таблице. Типы столбцов определяются автоматически. Затем запишите результат в таблицу Doris. |

## Принцип работы {#basic-principles}

INSERT INTO отправляет задание импорта на узел FE по протоколу MySQL. Задание выполняется в следующем порядке.

1. FE получает SQL-оператор и строит план выполнения. В начале плана идут операторы запроса, а последним идёт `OlapTableSink`, который записывает результат запроса в целевую таблицу.
2. План передаётся на узлы BE для выполнения.
3. Doris выбирает один узел BE в качестве координатора. Он принимает данные и распределяет их между другими узлами BE.

## Быстрый старт {#quick-start}

Команда INSERT INTO передаётся по протоколу MySQL. В следующих примерах весь процесс показан в клиенте командной строки MySQL.

Подробный синтаксис приведён в разделе [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT).

### Предварительные требования {#prerequisites}

Перед выполнением команды убедитесь, что у вас есть привилегия `INSERT` для целевой таблицы. Если её нет, её можно выдать командой [GRANT](../../../sql-manual/sql-statements/account-management/GRANT-TO).

### Создание задания импорта {#create-an-import-job}

**Шаг 1. Создайте исходную таблицу**

```sql
CREATE TABLE testdb.test_table(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

**Шаг 2. Импортируйте данные в исходную таблицу (на примере INSERT INTO VALUES)**

```sql
INSERT INTO testdb.test_table (user_id, name, age)
VALUES (1, "Emily", 25),
       (2, "Benjamin", 35),
       (3, "Olivia", 28),
       (4, "Alexander", 60),
       (5, "Ava", 17);
```

**Шаг 3. Создайте целевую таблицу (с той же схемой, что у исходной таблицы)**

```sql
CREATE TABLE testdb.test_table2 LIKE testdb.test_table;
```

**Шаг 4. Импортируйте данные в целевую таблицу с помощью INSERT INTO SELECT**

```sql
INSERT INTO testdb.test_table2
SELECT * FROM testdb.test_table WHERE age < 30;
Query OK, 3 rows affected (0.544 sec)
{'label':'label_9c2bae970023407d_b2c5b78b368e78a7', 'status':'VISIBLE', 'txnId':'9084'}
```

**Шаг 5. Просмотрите результат импорта**

```sql
MySQL> SELECT * FROM testdb.test_table2 ORDER BY age;
+---------+--------+------+
| user_id | name   | age  |
+---------+--------+------+
|       5 | Ava    |   17 |
|       1 | Emily  |   25 |
|       3 | Olivia |   28 |
+---------+--------+------+
3 rows in set (0.02 sec)
```

**Дополнительные возможности**

- С помощью [JOB](../../../admin-manual/workload-management/job-scheduler) можно выполнять INSERT асинхронно.
- Источником данных может служить [TVF](../../../lakehouse/file-analysis.md) или таблица в [Catalog](../../../lakehouse/catalog-overview).

### Просмотр заданий импорта {#view-import-jobs}

Чтобы просмотреть завершённые задания INSERT INTO, выполните команду `SHOW LOAD`.

```sql
MySQL> SHOW LOAD FROM testdb;
+--------+-----------------------------------------+----------+--------------------+--------+---------+----------------------------------------------------------------------+----------+---------------------+---------------------+---------------------+---------------------+---------------------+------+-----------------------------------------------------------------------------------------------------------------------+---------------+--------------+------+---------+
| JobId  | Label                                   | State    | Progress           | Type   | EtlInfo | TaskInfo                                                             | ErrorMsg | CreateTime          | EtlStartTime        | EtlFinishTime       | LoadStartTime       | LoadFinishTime      | URL  | JobDetails                                                                                                            | TransactionId | ErrorTablets | User | Comment |
+--------+-----------------------------------------+----------+--------------------+--------+---------+----------------------------------------------------------------------+----------+---------------------+---------------------+---------------------+---------------------+---------------------+------+-----------------------------------------------------------------------------------------------------------------------+---------------+--------------+------+---------+
| 376416 | label_3e52da787aab4222_9126d2fce8f6d1e5 | FINISHED | Unknown id: 376416 | INSERT | NULL    | cluster:N/A; timeout(s):26200; max_filter_ratio:0.0; priority:NORMAL | NULL     | 2024-02-27 01:22:17 | 2024-02-27 01:22:17 | 2024-02-27 01:22:17 | 2024-02-27 01:22:17 | 2024-02-27 01:22:18 |      | {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0} | 9081          | {}           | root |         |
| 376664 | label_9c2bae970023407d_b2c5b78b368e78a7 | FINISHED | Unknown id: 376664 | INSERT | NULL    | cluster:N/A; timeout(s):26200; max_filter_ratio:0.0; priority:NORMAL | NULL     | 2024-02-27 01:39:37 | 2024-02-27 01:39:37 | 2024-02-27 01:39:37 | 2024-02-27 01:39:37 | 2024-02-27 01:39:38 |      | {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0} | 9084          | {}           | root |         |
+--------+-----------------------------------------+----------+--------------------+--------+---------+----------------------------------------------------------------------+----------+---------------------+---------------------+---------------------+---------------------+---------------------+------+-----------------------------------------------------------------------------------------------------------------------+---------------+--------------+------+---------+
```

### Отмена задания импорта {#cancel-an-import-job}

Выполняющееся задание INSERT INTO можно отменить сочетанием клавиш `Ctrl-C`.

## Справочник {#reference}

### Команда импорта {#import-command}

INSERT INTO SELECT сохраняет результат запроса в целевую таблицу. Ниже приведён базовый синтаксис.

```sql
INSERT INTO target_table SELECT ... FROM source_table;
```

Оператор SELECT имеет тот же синтаксис, что и обычный запрос, и может включать `WHERE`, `JOIN` и другие операции.

### Параметры настройки импорта {#import-configuration-parameters}

<!-- Knowledge type: Configuration parameters -->

**Параметры конфигурации FE**

| Параметр | Значение по умолчанию | Описание |
| --- | --- | --- |
| insert_load_default_timeout_second | 14400 (4 часа) | Тайм-аут задания импорта в секундах. Если задание не завершается за это время, система отменяет его, и статус меняется на `CANCELLED`. |

**Переменные сеанса**

| Параметр | Значение по умолчанию | Описание |
| --- | --- | --- |
| insert_timeout | 14400 (4 часа) | Тайм-аут выполнения SQL-оператора INSERT INTO в секундах. |
| enable_insert_strict | true | При значении true импорт завершается ошибкой, если встречаются данные, не соответствующие требованиям. При значении false такие строки игнорируются, и импорт считается успешным, если удалось корректно импортировать хотя бы одну строку. В версии 2.1.4 и более ранних версиях INSERT INTO не позволяет задать допустимую долю ошибок. С помощью этого параметра можно включить строгую проверку или полностью игнорировать данные с ошибками. Распространённые причины ошибок включают превышение длины целевого столбца исходным столбцом, несовпадение типов столбцов, несовпадение секций и несовпадение порядка столбцов. |
| insert_max_filter_ratio | 1.0 | Поддерживается начиная с версии 2.1.5. Действует только при `enable_insert_strict = false`. Задаёт максимально допустимую долю отфильтрованных строк для `INSERT INTO ... VALUES` и `INSERT INTO ... SELECT`, в том числе для запросов к таблицам Doris, внешним таблицам и файловым TVF, таким как S3 и HDFS. Допустимый диапазон — от 0 до 1. Значение по умолчанию — 1.0. INSERT завершается ошибкой, если `filtered_rows / (loaded_rows + filtered_rows)` превышает заданное значение. Значение 1.0 позволяет отфильтровать все строки. Другие ошибки выполнения при этом не подавляются. |

### Возвращаемые значения импорта {#import-return-values}

INSERT INTO — это SQL-оператор. Его возвращаемое значение соответствует одному из трёх описанных ниже случаев в зависимости от результата запроса.

#### Пустой набор результатов {#empty-result-set}

Если SELECT возвращает пустой набор результатов, ответ выглядит так.

```sql
mysql> INSERT INTO tbl1 SELECT * FROM empty_tbl;
Query OK, 0 rows affected (0.02 sec)
```

- `Query OK` означает, что выполнение прошло успешно.
- `0 rows affected` означает, что данные не были импортированы.

#### Непустой набор результатов при успешном INSERT {#non-empty-result-set-with-successful-insert}

```sql
mysql> INSERT INTO tbl1 SELECT * FROM tbl2;
Query OK, 4 rows affected (0.38 sec)
{'label':'INSERT_8510c568-9eda-4173-9e36-6adc7d35291c', 'status':'visible', 'txnId':'4005'}

mysql> INSERT INTO tbl1 WITH LABEL my_label1 SELECT * FROM tbl2;
Query OK, 4 rows affected (0.38 sec)
{'label':'my_label1', 'status':'visible', 'txnId':'4005'}

mysql> INSERT INTO tbl1 SELECT * FROM tbl2;
Query OK, 2 rows affected, 2 warnings (0.31 sec)
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'visible', 'txnId':'4005'}

mysql> INSERT INTO tbl1 SELECT * FROM tbl2;
Query OK, 2 rows affected, 2 warnings (0.31 sec)
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
```

Поля ответа имеют следующие значения.

- `Query OK` — выполнение прошло успешно.
- `4 rows affected` — всего импортировано 4 строки.
- `2 warnings` — количество отфильтрованных строк.

Кроме того, возвращается строка JSON.

```Plain
{'label':'my_label1', 'status':'visible', 'txnId':'4005'}
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
{'label':'my_label1', 'status':'visible', 'txnId':'4005', 'err':'some other error'}
```

В таблице описаны поля возвращаемого значения.

| Параметр | Описание |
| -------- | ---- |
| TxnId    | Идентификатор транзакции импорта. |
| Label    | Метка задания импорта. Её можно указать с помощью `INSERT INTO tbl WITH LABEL label ...`. |
| Status   | Показывает, доступны ли импортированные данные для чтения.<p>- `visible` — импорт прошёл успешно, данные доступны для чтения.</p><p>- `committed` — импорт завершён. Данные могут стать доступны с задержкой. Повторять импорт не требуется.</p><p>- `Label Already Exists` — такая метка уже существует. Используйте другую метку.</p><p>- `Fail` — импорт завершился ошибкой.</p> |
| Err      | Сообщение об ошибке импорта. |

Чтобы просмотреть отфильтрованные строки, выполните оператор [SHOW LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-LOAD).

```sql
SHOW LOAD WHERE label="xxx";
```

По значению поля `URL` в ответе можно запросить данные с ошибками. См. раздел [View Error Rows](#view-error-rows) ниже.

Статус `committed` является временным. Данные гарантированно станут доступны для чтения. Проверить их видимость можно с помощью оператора [SHOW TRANSACTION](../../../sql-manual/sql-statements/transaction/SHOW-TRANSACTION).

```sql
SHOW TRANSACTION WHERE id=4005;
```

Если столбец `TransactionStatus` в ответе имеет значение `visible`, данные доступны для чтения.

```sql
{'label':'my_label1', 'status':'visible', 'txnId':'4005'}
{'label':'INSERT_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
{'label':'my_label1', 'status':'visible', 'txnId':'4005', 'err':'some other error'}
```

#### Непустой набор результатов при ошибке INSERT {#non-empty-result-set-with-failed-insert}

Если оператор завершился ошибкой, данные не были импортированы. Ответ выглядит так.

```sql
mysql> INSERT INTO tbl1 SELECT * FROM tbl2 WHERE k1 = "a";
ERROR 1064 (HY000): all partitions have no load data. url: http://10.74.167.16:8042/api/_load_error_log?file=_shard_2/error_loginsert_stmt_ba8bb9e158e4879-ae8de8507c0bf8a2_ba8bb9e158e4879_ae8de8507c0bf8a2
```

- `ERROR 1064 (HY000): all partitions have no load data` — причина сбоя.
- По возвращённому URL можно запросить данные с ошибками. См. раздел [View Error Rows](#view-error-rows) ниже.

## Рекомендации {#best-practices}

### Импорт больших объёмов данных {#importing-large-volumes-of-data}

INSERT INTO поддерживает импорт больших объёмов данных без ограничения по объёму. При импорте большого объёма данных настройте тайм-аут с учётом следующего условия.

> Тайм-аут импорта >= Объём данных / Расчётная скорость импорта

Для этого можно настроить следующие два параметра.

1. Параметр конфигурации FE `insert_load_default_timeout_second`.
2. Переменную сеанса `insert_timeout`.

### Просмотр строк с ошибками {#view-error-rows}

<!-- Knowledge type: Troubleshooting -->

Если в ответе INSERT INTO есть поле `url`, просмотрите строки с ошибками с помощью следующей команды.

```sql
SHOW LOAD WARNINGS ON "url";
```

Ниже приведён пример.

```sql
SHOW LOAD WARNINGS ON "http://ip:port/api/_load_error_log?file=_shard_13/error_loginsert_stmt_d2cac0a0a16d482d-9041c949a4b71605_d2cac0a0a16d482d_9041c949a4b71605";
```

**Распространённые причины ошибок**

- Длина исходного столбца превышает длину целевого столбца.
- Типы столбцов не совпадают.
- Секции не совпадают.
- Порядок столбцов не совпадает.

Переменная сеанса `enable_insert_strict` определяет, будет ли INSERT INTO игнорировать строки с ошибками.

## Импорт данных из внешних таблиц через Multi-Catalog {#importing-external-table-data-via-multi-catalog}

<!-- Applicable scenarios: External data source integration -->

С помощью Multi-Catalog Doris может подключаться к распространённым озёрам данных и базам данных, таким как Apache Hive, Apache Iceberg, Apache Hudi, Apache Paimon (Incubating), Elasticsearch, MySQL, Oracle и SQL Server. После создания внешней таблицы её данные можно импортировать с помощью `INSERT INTO SELECT` или запросить напрямую с помощью `SELECT`.

Подробности о Multi-Catalog см. в документации по lakehouse. В следующем примере показан импорт из внешней таблицы Hive.

### Шаг 1. Создайте Catalog для Hive {#step-1-create-a-hive-catalog}

```sql
CREATE CATALOG hive PROPERTIES (
    'type'='hms',
    'hive.metastore.uris' = 'thrift://172.0.0.1:9083',
    'hadoop.username' = 'hive',
    'dfs.nameservices'='your-nameservice',
    'dfs.ha.namenodes.your-nameservice'='nn1,nn2',
    'dfs.namenode.rpc-address.your-nameservice.nn1'='172.21.0.2:8088',
    'dfs.namenode.rpc-address.your-nameservice.nn2'='172.21.0.3:8088',
    'dfs.client.failover.proxy.provider.your-nameservice'='org.apache.hadoop.hdfs.server.namenode.ha.ConfiguredFailoverProxyProvider'
);
```

### Шаг 2. Создайте целевую таблицу Doris {#step-2-create-the-doris-target-table}

```sql
CREATE TABLE `target_tbl` (
  `k1` decimal(9, 3) NOT NULL COMMENT "",
  `k2` char(10) NOT NULL COMMENT "",
  `k3` datetime NOT NULL COMMENT "",
  `k5` varchar(20) NOT NULL COMMENT "",
  `k6` double NOT NULL COMMENT ""
)
COMMENT "Doris Table"
DISTRIBUTED BY HASH(k1) BUCKETS 2
PROPERTIES (
    "replication_num" = "1"
);
```

Подробные инструкции по созданию таблиц приведены в справочнике по синтаксису [CREATE-TABLE](../../../sql-manual/sql-statements/table-and-view/table/CREATE-TABLE).

### Шаг 3. Выполните импорт {#step-3-execute-the-import}

Импортируйте данные из таблицы `hive.db1.source_tbl` в таблицу `target_tbl`.

```sql
INSERT INTO target_tbl SELECT k1,k2,k3 FROM  hive.db1.source_tbl limit 100;
```

INSERT выполняется синхронно. Успешный ответ означает, что импорт завершён.

### Примечания {#notes}

- Убедитесь, что между кластером Doris и внешним источником данных есть сетевое соединение. Особенно важно, чтобы источник был доступен с узлов BE.

## Импорт данных из файлов через TVF {#importing-file-data-via-tvf}

<!-- Applicable scenarios: Direct import of files from object storage / HDFS -->

С помощью табличной функции (TVF) Doris может выполнять запросы к файлам в объектном хранилище или HDFS и анализировать их как таблицу. При этом Doris автоматически определяет типы столбцов и поддерживает импорт нескольких файлов. Подробности см. в разделе [Lakehouse / TVF documentation](../../../lakehouse/file-analysis).

TVF поддерживает подстановочные символы (`*`, `?`, `[...]`) и шаблоны диапазонов (`{1..10}`) в путях к файлам. Полный синтаксис приведён в разделе [File path pattern](../../../sql-manual/basic-element/file-path-pattern).

В Amazon S3 для просмотра схемы файла и импорта данных можно использовать ключи доступа или роль IAM (см. [an IAM role](#s3-iam-role)).

### Автоматическое определение типов столбцов в файле {#automatic-file-column-type-inference}

В примере с S3 TVF сначала просмотрите схему файла с помощью `DESC FUNCTION`.

```Plain
DESC FUNCTION s3 (
    "URI" = "http://127.0.0.1:9312/test2/test.snappy.parquet",
    "s3.access_key"= "ak",
    "s3.secret_key" = "sk",
    "format" = "parquet",
    "use_path_style"="true"
);
+---------------+--------------+------+-------+---------+-------+
| Field         | Type         | Null | Key   | Default | Extra |
+---------------+--------------+------+-------+---------+-------+
| p_partkey     | INT          | Yes  | false | NULL    | NONE  |
| p_name        | TEXT         | Yes  | false | NULL    | NONE  |
| p_mfgr        | TEXT         | Yes  | false | NULL    | NONE  |
| p_brand       | TEXT         | Yes  | false | NULL    | NONE  |
| p_type        | TEXT         | Yes  | false | NULL    | NONE  |
| p_size        | INT          | Yes  | false | NULL    | NONE  |
| p_container   | TEXT         | Yes  | false | NULL    | NONE  |
| p_retailprice | DECIMAL(9,0) | Yes  | false | NULL    | NONE  |
| p_comment     | TEXT         | Yes  | false | NULL    | NONE  |
+---------------+--------------+------+-------+---------+-------+
```

Обратите внимание на следующее.

- В примере указаны путь к файлу, параметры подключения и данные для аутентификации.
- Схему файла можно просмотреть с помощью `DESC FUNCTION`.
- Для файлов Parquet Doris автоматически определяет типы столбцов по метаданным файла.
- Сейчас Doris поддерживает анализ файлов и определение типов столбцов для форматов Parquet, ORC, CSV и JSON.

### Импорт с помощью INSERT INTO SELECT {#importing-with-insert-into-select}

В следующих примерах используется другой файл Parquet, `people.parquet`, с тремя столбцами `id`, `name` и `age`. Создайте целевую таблицу и убедитесь, что у вашего пользователя Doris есть привилегия `LOAD_PRIV` для этой таблицы. Выберите один из следующих способов аутентификации для загрузки файла. Укажите свои значения для бакета, ключа объекта, региона, конечной точки и параметров аутентификации.

```sql
CREATE TABLE IF NOT EXISTS test_table (
    id INT,
    name VARCHAR(50),
    age INT
)
DISTRIBUTED BY HASH(id) BUCKETS 4
PROPERTIES("replication_num" = "1");
```

#### Импорт с ключами доступа {#import-with-access-keys}

```sql
INSERT INTO test_table (id, name, age)
SELECT CAST(id AS INT), name, CAST(age AS INT)
FROM S3(
    "uri" = "s3://<bucket>/people.parquet",
    "s3.region" = "us-west-2",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.access_key" = "<access-key>",
    "s3.secret_key" = "<secret-key>",
    "format" = "parquet"
);
```

#### Импорт из Amazon S3 с ролью IAM {#s3-iam-role}

Doris может использовать временные учётные данные AWS STS для чтения файлов в S3. Например, если Doris работает на EC2, исходными ролями служат роли экземпляров, назначенные узлам FE и BE. Перед импортом выполните настройку по инструкции [configure AWS authentication and authorization](../../../admin-manual/auth/integrations/aws-authentication-and-authorization.md#assumed-role-authentication-and-authorization).

1. Разрешите каждой исходной роли вызывать `sts:AssumeRole` для целевой роли IAM. Добавьте каждую исходную роль в политику доверия целевой роли.
2. Предоставьте целевой роли разрешения на получение списка объектов исходного бакета и чтение исходных объектов.

Укажите ARN целевой роли в `s3.role_arn` и не задавайте `s3.access_key` и `s3.secret_key`. Если политика доверия требует `sts:ExternalId`, добавьте параметр `"s3.external_id" = "<external-id>"` в `S3()`, указав соответствующее значение.

Чтобы проверить доступ и предварительно просмотреть данные, выполните часть оператора `SELECT` с `LIMIT 10`. Полный оператор записывает результаты запроса в `test_table`.

```sql
INSERT INTO test_table (id, name, age)
SELECT CAST(id AS INT), name, CAST(age AS INT)
FROM S3(
    "uri" = "s3://<bucket>/people.parquet",
    "format" = "parquet",
    "s3.region" = "us-west-2",
    "s3.endpoint" = "https://s3.us-west-2.amazonaws.com",
    "s3.role_arn" = "arn:aws:iam::<account-id>:role/<role-name>"
);
```

### Примечания {#notes-1}

- Если URI, указанный для TVF `S3 / hdfs`, не соответствует ни одному файлу или все найденные файлы пусты, TVF возвращает пустой набор результатов. В этом случае при просмотре схемы `DESC FUNCTION` возвращает один фиктивный столбец с именем `__dummy_col`. Его можно игнорировать.
- Если для TVF указан формат CSV и возвращается ошибка `The first line is empty, can not parse column numbers`, значит, схему невозможно определить по первой строке файла.

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: FAQ -->

**Вопрос 1. INSERT INTO выполняется синхронно или асинхронно?**

По умолчанию INSERT INTO выполняется **синхронно** и возвращает результат сразу после выполнения. Для асинхронного выполнения используйте его вместе с [JOB](../../../admin-manual/workload-management/job-scheduler).

**Вопрос 2. Будет ли записана часть данных, если INSERT INTO завершится ошибкой?**

Нет. INSERT INTO гарантирует **атомарность**. Операция либо выполняется целиком, либо завершается ошибкой без записи данных.

**Вопрос 3. Что делать при превышении тайм-аута импорта?**

Настройте следующие два параметра так, чтобы выполнялось условие `Import timeout >= Data volume / Estimated import speed`.

- Параметр конфигурации FE `insert_load_default_timeout_second`
- Переменная сеанса `insert_timeout`

**Вопрос 4. Как настроить допустимый уровень ошибок в данных?**

- При `enable_insert_strict = true` импорт сразу завершается ошибкой при обнаружении данных, не соответствующих требованиям.
- При `enable_insert_strict = false` строки, не соответствующие требованиям, игнорируются (в версии 2.1.4 и более ранних версиях).
- Начиная с версии 2.1.5 допустимую долю ошибок можно задать параметром `insert_max_filter_ratio`, который действует только при `enable_insert_strict = false`. Параметр применяется к обеим формам `INSERT INTO ... VALUES` и `INSERT INTO ... SELECT`, в том числе при работе с таблицами Doris, внешними таблицами и файловыми TVF.

**Вопрос 5. Что делать, если возвращается статус `committed` вместо `visible`?**

`committed` означает, что импорт завершился и данные гарантированно станут доступны для чтения. Повторять импорт не нужно. С помощью [SHOW TRANSACTION](../../../sql-manual/sql-statements/transaction/SHOW-TRANSACTION) можно проверить, изменилось ли значение `TransactionStatus` на `visible`.

## Дополнительная справка {#more-help}

Подробный синтаксис INSERT INTO приведён в справочнике по команде [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT). Дополнительную справку можно получить, введя `HELP INSERT` в клиенте командной строки MySQL.
