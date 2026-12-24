---
{
    "title": "Вставка значений с помощью INSERT INTO VALUES",
    "language": "ru",
    "description": "Оператор INSERT INTO VALUES синхронно и атомарно загружает в таблицы Doris данные, заданные непосредственно в SQL. Этот способ подходит для проверки функциональности, демонстраций и загрузки небольших партий данных.",
    "keywords": [
        "INSERT INTO VALUES",
        "синхронная загрузка в Doris",
        "запись в Doris через SQL",
        "атомарная загрузка",
        "group commit",
        "insert_max_filter_ratio",
        "enable_insert_strict",
        "insert_load_default_timeout_second"
    ]
}
---

<!-- Knowledge type: Procedure / Configuration parameters -->
<!-- Applicable scenarios: Feature validation / Demo / Small-batch data ingestion -->

Оператор INSERT INTO VALUES загружает в таблицу Doris значения, заданные непосредственно в SQL. Это **синхронный способ загрузки**. Результат возвращается сразу после выполнения оператора, поэтому по ответу можно определить, прошла ли загрузка успешно. Этот способ гарантирует **атомарность** загрузки. Либо все данные загружаются успешно, либо данные не загружаются вовсе.

## Сценарии использования {#use-cases}

INSERT INTO VALUES предназначен для следующих двух сценариев.

| Сценарий | Описание |
| --- | --- |
| Проверка функциональности / демонстрация | Загрузите небольшой объём тестовых данных, чтобы проверить функции Doris. Синтаксис соответствует синтаксису MySQL. |
| Загрузка небольших партий данных | Используйте этот способ при низком уровне параллелизма и небольшом объёме данных. |

:::tip Как повысить производительность
Этап фиксации транзакций ограничивает производительность при одновременном выполнении INSERT INTO VALUES. При большом объёме данных включите [Group Commit](../load-best-practices/group-commit-manual.md), чтобы повысить пропускную способность.
:::

## Принцип работы {#how-it-works}

INSERT INTO VALUES передаёт задания на выполнение узлу FE по протоколу MySQL. Загрузка выполняется следующим образом.

1. Клиент отправляет оператор INSERT INTO VALUES узлу FE по протоколу MySQL.
2. FE формирует план выполнения. В начале плана идут операторы, связанные с запросом. Последний оператор, `OlapTableSink`, записывает результат запроса в целевую таблицу.
3. FE передаёт план на выполнение узлам BE и назначает один из них узлом **Coordinator**.
4. Узел Coordinator получает данные и распределяет их по остальным узлам BE для завершения записи.

## Быстрый старт {#quick-start}

Оператор INSERT INTO VALUES отправляется и передаётся по протоколу MySQL. В примере ниже показан весь процесс отправки оператора из командной строки MySQL. Подробный синтаксис приведён в описании [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT).

### Предварительные требования {#prerequisites}

Для выполнения INSERT INTO VALUES требуется **право INSERT** на целевую таблицу. Если у текущего пользователя нет этого права, предоставьте его с помощью команды [GRANT](../../../sql-manual/sql-statements/account-management/GRANT-TO).

### Создание задания загрузки {#create-a-load-job}

#### Шаг 1. Создайте целевую таблицу {#step-1-create-the-target-table}

```sql
CREATE TABLE testdb.test_table(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

#### Шаг 2. Выполните INSERT INTO VALUES, чтобы записать данные {#step-2-run-insert-into-values-to-write-data}

:::caution Не рекомендуется для промышленной эксплуатации
INSERT INTO VALUES обычно используют только для демонстраций или тестирования. Этот способ не рекомендуется для загрузки данных в промышленной среде.
:::

```sql
INSERT INTO testdb.test_table (user_id, name, age)
VALUES (1, "Emily", 25),
       (2, "Benjamin", 35),
       (3, "Olivia", 28),
       (4, "Alexander", 60),
       (5, "Ava", 17);
```

Поскольку загрузка выполняется синхронно, результат возвращается непосредственно клиенту.

```JSON
Query OK, 5 rows affected (0.308 sec)
{'label':'label_26eebc33411f441c_b2b286730d495e2c', 'status':'VISIBLE', 'txnId':'61071'}
```

#### Шаг 3. Проверьте загруженные данные {#step-3-verify-the-loaded-data}

```sql
MySQL> SELECT COUNT(*) FROM testdb.test_table;
+----------+
| count(*) |
+----------+
|        5 |
+----------+
1 row in set (0.179 sec)
```

### Просмотр задания загрузки {#view-the-load-job}

Для просмотра завершённых заданий INSERT INTO VALUES используйте команду `SHOW LOAD`.

```sql
mysql> SHOW LOAD FROM testdb\G
*************************** 1. row ***************************
         JobId: 77172
         Label: label_26eebc33411f441c_b2b286730d495e2c
         State: FINISHED
      Progress: Unknown id: 77172
          Type: INSERT
       EtlInfo: NULL
      TaskInfo: cluster:N/A; timeout(s):14400; max_filter_ratio:0.0
      ErrorMsg: NULL
    CreateTime: 2024-11-20 16:44:08
  EtlStartTime: 2024-11-20 16:44:08
 EtlFinishTime: 2024-11-20 16:44:08
 LoadStartTime: 2024-11-20 16:44:08
LoadFinishTime: 2024-11-20 16:44:08
           URL: 
    JobDetails: {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0}
 TransactionId: 61071
  ErrorTablets: {}
          User: root
       Comment: 
1 row in set (0.00 sec)
```

### Отмена задания загрузки {#cancel-the-load-job}

В клиенте MySQL нажмите `Ctrl-C`, чтобы отменить выполняющееся задание INSERT INTO VALUES.

## Справочник {#reference}

### Синтаксис команды загрузки {#load-command-syntax}

```sql
INSERT INTO target_table (col1, col2, ...)
VALUES (val1, val2, ...), (val3, val4, ...), ...;
```

:::note
INSERT INTO VALUES обычно используют только для демонстраций. Этот способ не рекомендуется для промышленной среды.
:::

### Параметры конфигурации загрузки {#load-configuration-parameters}

#### Конфигурация FE {#fe-configuration}

| Параметр | Значение по умолчанию | Описание |
| --- | --- | --- |
| `insert_load_default_timeout_second` | 14400 (4 часа) | Время ожидания завершения задачи загрузки в секундах. Если задача не завершится за это время, система её отменит, и статус изменится на `CANCELLED`. |

#### Переменные сеанса {#session-variables}

| Параметр | Значение по умолчанию | Описание |
| --- | --- | --- |
| `insert_timeout` | 14400 (4 часа) | Тайм-аут выполнения INSERT INTO как оператора SQL в секундах. |
| `enable_insert_strict` | true | При значении `true` загрузка завершается ошибкой при обнаружении любых данных, не соответствующих требованиям. При значении `false` такие строки игнорируются, и загрузка считается успешной, если удалось загрузить хотя бы одну строку. В версиях 2.1.4 и более ранних INSERT INTO не позволяет задавать допустимую долю ошибок. Этот параметр позволяет либо строго проверять качество данных, либо полностью игнорировать ошибочные данные. |
| `insert_max_filter_ratio` | 1.0 | Поддерживается начиная с версии 2.1.5. Действует только при `enable_insert_strict = false`. Задаёт максимально допустимую долю отфильтрованных строк для `INSERT INTO ... VALUES` и `INSERT INTO ... SELECT`, включая запросы к таблицам Doris, внешним таблицам и файловым TVF, таким как S3 и HDFS. Диапазон значений — от 0 до 1. Значение по умолчанию — 1.0. Если `filtered_rows / (loaded_rows + filtered_rows)` превышает заданное значение, INSERT завершается ошибкой. Значение 1.0 позволяет отфильтровать все строки. Другие ошибки выполнения при этом не подавляются. |

:::info Распространённые причины несоответствия данных требованиям
Длина значения в исходном столбце превышает допустимую длину целевого столбца. Среди других причин — несовпадение типов столбцов, партиций или порядка столбцов.
:::

### Результат загрузки {#load-return-values}

INSERT INTO VALUES — оператор SQL. Результат содержит строку JSON со следующими полями.

| Параметр | Описание |
| -------- | ------------------------------------------------------------ |
| `Label`  | Метка задания загрузки. Её можно указать с помощью `INSERT INTO tbl WITH LABEL label ...`. |
| `Status` | Статус видимости загруженных данных.<br />- `visible` — загрузка прошла успешно, данные видны.<br />- `committed` — загрузка завершена. Данные могут стать видимыми с задержкой. Повторять загрузку не нужно.<br />- `Label Already Exists` — метка уже существует, её нужно заменить.<br />- `Fail` — загрузка завершилась ошибкой. |
| `Err`    | Сообщение об ошибке загрузки. |
| `TxnId`  | Идентификатор транзакции загрузки. |

Ниже приведены четыре типичных варианта результата.

#### Сценарий 1. INSERT выполнен успешно {#scenario-1-insert-executed-successfully}

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (NULL, "Alexander", 60), (5, "Ava", 17);
Query OK, 5 rows affected (0.05 sec)
{'label':'label_26eebc33411f441c_b2b286730d495e2c', 'status':'VISIBLE', 'txnId':'61071'}
```

- `Query OK` — оператор выполнен успешно.
- `5 rows affected` — всего загружено 5 строк.

#### Сценарий 2. INSERT выполнен успешно с предупреждениями {#scenario-2-insert-executed-successfully-with-warnings}

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (NULL, "Alexander", 60), (5, "Ava", 17);
Query OK, 4 rows affected, 1 warning (0.04 sec)
{'label':'label_a8d99ae931194d2b_93357aac59981a18', 'status':'VISIBLE', 'txnId':'61068'}
```

- `Query OK` — оператор выполнен успешно.
- `4 rows affected` — всего загружено 4 строки.
- `1 warnings` — отфильтрована 1 строка.

Чтобы просмотреть отфильтрованные строки, используйте оператор [SHOW LOAD](../../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-LOAD.md). По адресу из поля `URL` в результате можно запросить строки с ошибками. См. раздел [Просмотр строк с ошибками](#view-error-rows) ниже.

```sql
mysql> SHOW LOAD WHERE label="label_a8d99ae931194d2b_93357aac59981a18"\G
*************************** 1. row ***************************
         JobId: 77158
         Label: label_a8d99ae931194d2b_93357aac59981a18
         State: FINISHED
      Progress: Unknown id: 77158
          Type: INSERT
       EtlInfo: NULL
      TaskInfo: cluster:N/A; timeout(s):14400; max_filter_ratio:0.0
      ErrorMsg: NULL
    CreateTime: 2024-11-20 16:35:40
  EtlStartTime: 2024-11-20 16:35:40
 EtlFinishTime: 2024-11-20 16:35:40
 LoadStartTime: 2024-11-20 16:35:40
LoadFinishTime: 2024-11-20 16:35:40
           URL: http://10.16.10.7:8743/api/_load_error_log?file=__shard_18/error_log_insert_stmt_a8d99ae931194d2b-93357aac59981a19_a8d99ae931194d2b_93357aac59981a19
    JobDetails: {"Unfinished backends":{},"ScannedRows":0,"TaskNumber":0,"LoadBytes":0,"All backends":{},"FileNumber":0,"FileSize":0}
 TransactionId: 61068
  ErrorTablets: {}
          User: root
       Comment: 
1 row in set (0.00 sec)
```

#### Сценарий 3. INSERT выполнен успешно, статус — committed {#scenario-3-insert-executed-successfully-but-status-is-committed}

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (4, "Alexander", 60), (5, "Ava", 17);
Query OK, 5 rows affected (0.04 sec)
{'label':'label_78bf5396d9594d4d_a8d9a914af40f73d', 'status':'COMMITTED', 'txnId':'61074'}
```

Данные временно недоступны для просмотра. Со временем эта партия данных станет видимой. Чтобы проверить статус видимости, используйте оператор [SHOW TRANSACTION](../../../sql-manual/sql-statements/transaction/SHOW-TRANSACTION.md). Когда столбец `TransactionStatus` примет значение `VISIBLE`, данные будут видны.

```sql
mysql> SHOW TRANSACTION WHERE id=61074\G
*************************** 1. row ***************************
     TransactionId: 61074
             Label: label_78bf5396d9594d4d_a8d9a914af40f73d
       Coordinator: FE: 10.16.10.7
 TransactionStatus: VISIBLE
 LoadJobSourceType: INSERT_STREAMING
       PrepareTime: 2024-11-20 16:51:54
     PreCommitTime: NULL
        CommitTime: 2024-11-20 16:51:54
       PublishTime: 2024-11-20 16:51:54
        FinishTime: 2024-11-20 16:51:54
            Reason: 
ErrorReplicasCount: 0
        ListenerId: -1
         TimeoutMs: 14400000
            ErrMsg: 
1 row in set (0.00 sec)
```

#### Сценарий 4. INSERT завершился ошибкой {#scenario-4-insert-execution-failed}

Если выполнение завершилось ошибкой, данные не загружены.

```sql
mysql> INSERT INTO test_table (user_id, name, age) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (NULL, "Alexander", 60), (5, "Ava", 17);
ERROR 1105 (HY000): errCode = 2, detailMessage = Insert has too many filtered data 1/5 insert_max_filter_ratio is 0.100000. url: http://10.16.10.7:8747/api/_load_error_log?file=__shard_22/error_log_insert_stmt_5fafe6663e1a45e0-a666c1722ffc8c55_5fafe6663e1a45e0_a666c1722ffc8c55
```

- `ERROR 1105 (HY000): errCode = 2, detailMessage = Insert has too many filtered data 1/5 insert_max_filter_ratio is 0.100000.` указывает причину ошибки.
- По адресу, указанному после url в конце сообщения, можно запросить строки с ошибками. См. раздел [Просмотр строк с ошибками](#view-error-rows) ниже.

## Рекомендации {#best-practices}

### Объём данных {#data-volume}

INSERT INTO VALUES обычно используют для тестирования и демонстраций. Этот способ **не рекомендуется** для загрузки больших объёмов данных. Для записи больших партий используйте [Group Commit](../load-best-practices/group-commit-manual.md) или другие способы пакетной загрузки.

### Просмотр строк с ошибками {#view-error-rows}

Если результат INSERT INTO содержит поле `url`, используйте следующую команду для просмотра строк с ошибками.

```sql
SHOW LOAD WARNINGS ON "url";
```

Пример

```sql
mysql> SHOW LOAD WARNINGS ON "http://10.16.10.7:8743/api/_load_error_log?file=__shard_18/error_log_insert_stmt_a8d99ae931194d2b-93357aac59981a19_a8d99ae931194d2b_93357aac59981a19"\G
*************************** 1. row ***************************
         JobId: -1
         Label: NULL
ErrorMsgDetail: Reason: column_name[user_id], null value for not null column, type=BIGINT. src line []; 
1 row in set (0.00 sec)
```

Чаще всего ошибки возникают по следующим причинам.

- Длина значения в исходном столбце превышает допустимую длину целевого столбца.
- Типы столбцов не совпадают.
- Партиции не совпадают.
- Порядок столбцов не совпадает.

Переменная сеанса `enable_insert_strict` определяет, будет ли INSERT INTO игнорировать строки с ошибками.

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: FAQ -->

**Вопрос 1. INSERT INTO VALUES выполняется синхронно или асинхронно?**

Ответ — синхронно. Результат загрузки возвращается сразу после выполнения оператора. Дополнительный опрос состояния не требуется.

**Вопрос 2. Гарантирует ли INSERT INTO VALUES атомарность?**

Ответ — да. В рамках одного оператора INSERT INTO VALUES либо все данные успешно загружаются, либо вся операция завершается ошибкой. Частичная запись исключена.

**Вопрос 3. Означает ли возвращённый статус `COMMITTED`, что загрузка завершилась ошибкой?**

Ответ — нет. Статус `COMMITTED` означает, что загрузка завершена и данные вскоре станут видимыми. Повторять загрузку не нужно. Используйте `SHOW TRANSACTION` для проверки `TransactionStatus`, пока он не примет значение `VISIBLE`.

**Вопрос 4. Почему при загрузке появляется ошибка `Insert has too many filtered data`?**

Ответ — при `enable_insert_strict=false` доля отфильтрованных данных превысила порог, заданный параметром `insert_max_filter_ratio`. Увеличьте порог `insert_max_filter_ratio` или проверьте, соответствуют ли исходные данные схеме таблицы, в том числе типам столбцов и ограничениям на NULL.

**Вопрос 5. Какой способ использовать для загрузки больших партий данных?**

Ответ — при высоком уровне параллелизма или большом объёме данных производительность INSERT INTO VALUES ограничена этапом фиксации транзакций. Включите [Group Commit](../load-best-practices/group-commit-manual.md) или выберите специализированный способ загрузки, например Stream Load или Broker Load.

## Устранение неполадок {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->

| Симптом | Возможная причина | Решение |
| --- | --- | --- |
| Ошибка `null value for not null column` | Значение NULL вставлено в столбец с ограничением NOT NULL. | Исправьте исходные данные или измените целевой столбец, чтобы разрешить NULL. |
| Ошибка `Insert has too many filtered data` | Доля отфильтрованных строк превышает порог `insert_max_filter_ratio`. | Увеличьте порог `insert_max_filter_ratio` или исправьте исходные данные. |
| Ошибка `Label Already Exists` | Указанная метка уже используется. | Укажите другую метку или опустите её, чтобы система сгенерировала метку автоматически. |
| Задание долго выполняется и отменяется, так и не завершившись. | Превышен тайм-аут `insert_load_default_timeout_second` или `insert_timeout`. | Увеличьте соответствующие значения тайм-аутов или разбейте загрузку на несколько партий. |
| При высоком уровне параллелизма пропускная способность низкая. | Пропускную способность ограничивает этап фиксации транзакций. | Включите [Group Commit](../load-best-practices/group-commit-manual.md). |

## Дополнительная справка {#more-help}

Подробный синтаксис INSERT INTO приведён в справочнике команды [INSERT INTO](../../../sql-manual/sql-statements/data-modification/DML/INSERT.md). Дополнительную справку можно получить, введя `HELP INSERT` в командной строке клиента MySQL.
