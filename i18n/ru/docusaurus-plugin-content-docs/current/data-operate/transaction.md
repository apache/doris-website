---
{
    "title": "Транзакции",
    "language": "ru",
    "description": "Транзакция — это операция, которая включает один или несколько операторов SQL. Эти операторы образуют неделимую единицу работы, которая либо целиком выполняется успешно, либо целиком завершается неудачей."
}
---

Транзакция — это операция, которая включает один или несколько операторов SQL. Эти операторы образуют неделимую единицу работы, которая либо целиком выполняется успешно, либо целиком завершается неудачей.

## Обзор {#overview}

Один запрос или оператор DDL образует неявную транзакцию. Транзакции из нескольких операторов, в которые входят запросы или операторы DDL, не поддерживаются. По умолчанию каждая отдельная операция записи выполняется как неявная транзакция. Несколько операций записи можно объединить в явную транзакцию. Doris пока не поддерживает вложенные транзакции.

### Явная транзакция {#explicit-transaction}

При работе с явной транзакцией пользователь сам начинает, фиксирует или откатывает её. Операторы DDL и запросы внутри явной транзакции пока не поддерживаются.

```sql
BEGIN; 
[INSERT, UPDATE, DELETE statement]
COMMIT; / ROLLBACK;
```

### Неявная транзакция {#implicit-transaction}

При неявной транзакции пользователь не добавляет явный оператор начала транзакции перед выполняемым оператором или группой операторов SQL и оператор фиксации после их выполнения.

В Doris, за исключением [Group Commit](./import/load-best-practices/group-commit-manual.md), каждый оператор загрузки открывает транзакцию в начале выполнения. Транзакция автоматически фиксируется при успешном завершении оператора и автоматически откатывается при сбое. Каждый запрос или оператор DDL также образует неявную транзакцию.

### Уровень изоляции {#isolation-level}
Единственный уровень изоляции, который сейчас поддерживает Doris, — READ COMMITTED. На этом уровне оператор видит только данные, зафиксированные до начала его выполнения. Незафиксированные данные ему недоступны.

При выполнении одного оператора в начале его выполнения создаётся снимок таблиц, к которым он обращается. Иными словами, один оператор видит только изменения, которые другие транзакции зафиксировали до начала его выполнения. Изменения, зафиксированные другими транзакциями во время его выполнения, ему недоступны.

При выполнении оператора в транзакции из нескольких операторов действуют следующие правила.

* Оператор видит только данные, зафиксированные до начала его выполнения. Если в промежутке между выполнением первого и второго операторов фиксируется другая транзакция, два последовательных оператора в одной и той же транзакции могут увидеть разные данные.
* Оператор пока не видит изменений, внесённых предыдущими операторами в той же транзакции.

### Запись без потерь и дублирования {#no-loss-no-duplication}

Doris предоставляет два механизма записи без потерь и дублирования. Механизм меток (Label) гарантирует отсутствие дубликатов в пределах одной транзакции, а двухфазная фиксация позволяет согласовать несколько транзакций, чтобы избежать дублирования.

#### Механизм меток {#label-mechanism}

Транзакции или задаче загрузки в Doris можно присвоить метку. Обычно пользователь задаёт для неё строку, значимую для бизнес-логики. Если метка не задана, Doris генерирует строку с внутренним UUID. Метка служит для однозначной идентификации транзакции или задачи загрузки и гарантирует, что транзакции или задачи загрузки с одинаковой меткой могут успешно выполниться только один раз. Механизм меток гарантирует загрузку данных без потерь и дублирования. Если источник данных гарантирует семантику «как минимум один раз» (At-Least-Once), то в сочетании с механизмом меток Doris можно обеспечить семантику «ровно один раз» (Exactly-Once). Метка уникальна в пределах базы данных.

Doris удаляет метки с учётом их возраста и количества. По умолчанию очистка запускается, когда число меток превышает 2000. Кроме того, по умолчанию удаляются метки старше 3 дней. После удаления метки операцию с меткой того же имени снова можно успешно выполнить. Гарантия дедупликации при этом больше не действует.

Обычно метку задают в формате `business logic + time`, например `my_business1_20220330_125000`. Такая метка обычно обозначает пакет данных, сформированный бизнес-процессом `my_business1` в `2022-03-30 12:50:00`. При такой схеме приложение может по метке запросить состояние задачи загрузки и точно определить, был ли пакет за указанное время уже успешно загружен. Если пакет ещё не удалось загрузить, загрузку можно повторить с той же меткой.

#### StreamLoad 2PC {#streamload-2pc}

[StreamLoad 2PC](#stream-load-2pc) используется главным образом для поддержки семантики EOS при записи данных из Flink в Doris.

## Операции с явными транзакциями {#explicit-transaction-operations}

### Начало транзакции {#begin-a-transaction}

```sql
BEGIN;

BEGIN WITH LABEL {user_label}; 
```

Если при выполнении этого оператора в текущем сеансе уже открыта транзакция, Doris игнорирует оператор. Иными словами, транзакции нельзя вкладывать друг в друга.

### Фиксация транзакции {#commit-a-transaction}

```sql 
COMMIT;
```

Этот оператор фиксирует все изменения, внесённые в текущей транзакции.

### Откат транзакции {#roll-back-a-transaction}

```sql
ROLLBACK;
```

Этот оператор отменяет все изменения, внесённые в текущей транзакции.

Транзакция действует в рамках сеанса. При прерывании или закрытии сеанса транзакция также автоматически откатывается.

## Запись с помощью нескольких операторов SQL {#writing-multiple-sql-statements}

Сейчас Doris поддерживает два способа записи в рамках транзакции.

### Несколько операций `INSERT INTO VALUES` с записью в одну таблицу {#multiple-insert-into-values-writes-to-a-single-table}

В примере используется таблица со следующей структурой.

```sql
CREATE TABLE `dt` (
    `id` INT(11) NOT NULL,
    `name` VARCHAR(50) NULL,
    `score` INT(11) NULL
) ENGINE=OLAP
UNIQUE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "replication_num" = "1"
);
```

Запишем данные.

```sql
mysql> BEGIN;
Query OK, 0 rows affected (0.01 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'PREPARE', 'txnId':''}

mysql> INSERT INTO dt (id, name, score) VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (4, "Alexander", 60), (5, "Ava", 17);
Query OK, 5 rows affected (0.08 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'PREPARE', 'txnId':'10013'}

mysql> INSERT INTO dt VALUES (6, "William", 69), (7, "Sophia", 32), (8, "James", 64), (9, "Emma", 37), (10, "Liam", 64);
Query OK, 5 rows affected (0.00 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'PREPARE', 'txnId':'10013'}

mysql> COMMIT;
Query OK, 0 rows affected (1.02 sec)
{'label':'txn_insert_b55db21aad7451b-b5b6c339704920c5', 'status':'VISIBLE', 'txnId':'10013'}
```

Этот способ обеспечивает атомарность записи и повышает производительность `INSERT INTO VALUES` в Doris.

Если пользователь включает оба режима, `Group Commit` и транзакционную запись, применяется транзакционная запись.

### Несколько операций `INSERT INTO SELECT`, `UPDATE` и `DELETE` с записью в разные таблицы {#multiple-insert-into-select-update-and-delete-writes-across-tables}

Пусть есть три таблицы `dt1`, `dt2` и `dt3` с той же схемой, что и в предыдущем примере. Ниже приведены данные этих таблиц.

```sql
mysql> SELECT * FROM dt1;
+------+-----------+-------+
| id   | name      | score |
+------+-----------+-------+
|    1 | Emily     |    25 |
|    2 | Benjamin  |    35 |
|    3 | Olivia    |    28 |
|    4 | Alexander |    60 |
|    5 | Ava       |    17 |
+------+-----------+-------+
5 rows in set (0.04 sec)

mysql> SELECT * FROM dt2;
+------+---------+-------+
| id   | name    | score |
+------+---------+-------+
|    6 | William |    69 |
|    7 | Sophia  |    32 |
|    8 | James   |    64 |
|    9 | Emma    |    37 |
|   10 | Liam    |    64 |
+------+---------+-------+
5 rows in set (0.03 sec)

mysql> SELECT * FROM dt3;
Empty set (0.03 sec)
```

В рамках транзакции загрузим данные из `dt1` и `dt2` в `dt3`, обновим баллы в таблице `dt1` и удалим данные из таблицы `dt2`.

```sql
mysql> BEGIN;
Query OK, 0 rows affected (0.00 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':''}

# The status of the load task is PREPARE
mysql> INSERT INTO dt3 SELECT * FROM dt1;
Query OK, 5 rows affected (0.07 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11024'}

mysql> INSERT INTO dt3 SELECT * FROM dt2;
Query OK, 5 rows affected (0.08 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11025'}

mysql> UPDATE dt1 SET score = score + 10 WHERE id >= 4;
Query OK, 2 rows affected (0.07 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11026'}

mysql> DELETE FROM dt2 WHERE id >= 9;
Query OK, 0 rows affected (0.01 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'PREPARE', 'txnId':'11027'}

mysql> COMMIT;
Query OK, 0 rows affected (0.03 sec)
{'label':'txn_insert_442a6311f6c541ae-b57d7f00fa5db028', 'status':'VISIBLE', 'txnId':'11024'}
```

Запросим данные.

```sql
# Scores for rows with id >= 4 are increased by 10
mysql> SELECT * FROM dt1;
+------+-----------+-------+
| id   | name      | score |
+------+-----------+-------+
|    1 | Emily     |    25 |
|    2 | Benjamin  |    35 |
|    3 | Olivia    |    28 |
|    4 | Alexander |    70 |
|    5 | Ava       |    27 |
+------+-----------+-------+
5 rows in set (0.01 sec)

# Rows with id >= 9 are deleted
mysql> SELECT * FROM dt2;
+------+---------+-------+
| id   | name    | score |
+------+---------+-------+
|    6 | William |    69 |
|    7 | Sophia  |    32 |
|    8 | James   |    64 |
+------+---------+-------+
3 rows in set (0.02 sec)

# The committed data from dt1 and dt2 is written into dt3
mysql> SELECT * FROM dt3;
+------+-----------+-------+
| id   | name      | score |
+------+-----------+-------+
|    1 | Emily     |    25 |
|    2 | Benjamin  |    35 |
|    3 | Olivia    |    28 |
|    4 | Alexander |    60 |
|    5 | Ava       |    17 |
|    6 | William   |    69 |
|    7 | Sophia    |    32 |
|    8 | James     |    64 |
|    9 | Emma      |    37 |
|   10 | Liam      |    64 |
+------+-----------+-------+
10 rows in set (0.01 sec)
```

#### Уровень изоляции {#isolation-level-1}

Транзакционная запись в Doris использует уровень изоляции `READ COMMITTED`. При этом действуют два правила.

* Если в транзакции несколько операторов, каждый из них читает данные, зафиксированные к началу его выполнения. Это показано в следующем примере.

    ```sql
     timestamp | ------------ Session 1 ------------  |  ------------ Session 2 ------------
       t1      | BEGIN;                               | 
       t2      | # read n rows from dt1 table         |
               | INSERT INTO dt3 SELECT * FROM dt1;   |
       t3      |                                      | # write 2 rows to dt1 table
               |                                      | INSERT INTO dt1 VALUES(...), (...);
       t4      | # read n + 2 rows from dt1 table     |
               | INSERT INTO dt3 SELECT * FROM dt1;   |
       t5      | COMMIT;                              |
    ```

* Если в транзакции несколько операторов, выполняемому оператору недоступны изменения, внесённые другими операторами в той же транзакции. Рассмотрим пример.

    Пусть перед началом транзакции в таблице `dt1` есть 5 строк, в таблице `dt2` есть 5 строк, а таблица `dt3` пуста. Затем выполняются следующие операторы.

    ```sql
    BEGIN;
    # 5 rows are written into dt2; after the transaction commits, dt2 has 10 rows in total
    INSERT INTO dt2 SELECT * FROM dt1;
    # 5 rows are written into dt3; the rows newly written to dt2 in the previous step cannot be read here
    INSERT INTO dt3 SELECT * FROM dt2;
    COMMIT;
    ```

    Конкретный пример выполнения.

    ```sql
    # Create tables and write data
    CREATE TABLE `dt1` (
        `id` INT(11) NOT NULL,
        `name` VARCHAR(50) NULL,
        `score` INT(11) NULL
    ) ENGINE=OLAP
    DUPLICATE KEY(`id`)
    DISTRIBUTED BY HASH(`id`) BUCKETS 1
    PROPERTIES (
        "replication_num" = "1"
    );
    CREATE TABLE dt2 LIKE dt1;
    CREATE TABLE dt3 LIKE dt1;
    INSERT INTO dt1 VALUES (1, "Emily", 25), (2, "Benjamin", 35), (3, "Olivia", 28), (4, "Alexander", 60), (5, "Ava", 17);
    INSERT INTO dt2 VALUES (6, "William", 69), (7, "Sophia", 32), (8, "James", 64), (9, "Emma", 37), (10, "Liam", 64);

    # Transactional writes
    BEGIN;
    INSERT INTO dt2 SELECT * FROM dt1;
    INSERT INTO dt3 SELECT * FROM dt2;
    COMMIT;

    # Query
    mysql> SELECT * FROM dt2;
    +------+-----------+-------+
    | id   | name      | score |
    +------+-----------+-------+
    |    6 | William   |    69 |
    |    7 | Sophia    |    32 |
    |    8 | James     |    64 |
    |    9 | Emma      |    37 |
    |   10 | Liam      |    64 |
    |    1 | Emily     |    25 |
    |    2 | Benjamin  |    35 |
    |    3 | Olivia    |    28 |
    |    4 | Alexander |    60 |
    |    5 | Ava       |    17 |
    +------+-----------+-------+
    10 rows in set (0.01 sec)

    mysql> SELECT * FROM dt3;
    +------+---------+-------+
    | id   | name    | score |
    +------+---------+-------+
    |    6 | William |    69 |
    |    7 | Sophia  |    32 |
    |    8 | James   |    64 |
    |    9 | Emma    |    37 |
    |   10 | Liam    |    64 |
    +------+---------+-------+
    5 rows in set (0.01 sec)
    ```

#### Ошибки выполнения операторов в транзакции {#failed-statements-in-a-transaction}

К моменту, когда оператор в транзакции завершается ошибкой, соответствующая операция уже отменена автоматическим откатом. При этом результаты других операторов той же транзакции, которые выполнились успешно, по-прежнему можно зафиксировать или откатить. После успешной фиксации транзакции изменения, внесённые этими операторами, вступают в силу.

Рассмотрим пример.

```sql
mysql> BEGIN;
Query OK, 0 rows affected (0.00 sec)
{'label':'txn_insert_c5940d31bf364f57-a48b628886415442', 'status':'PREPARE', 'txnId':''}

mysql> INSERT INTO dt3 SELECT * FROM dt1;
Query OK, 5 rows affected (0.07 sec)
{'label':'txn_insert_c5940d31bf364f57-a48b628886415442', 'status':'PREPARE', 'txnId':'11058'}

# A failed write is automatically rolled back
mysql> INSERT INTO dt3 SELECT * FROM dt2;
ERROR 5025 (HY000): Insert has filtered data in strict mode, tracking_url=http://172.21.16.12:9082/api/_load_error_log?file=__shard_3/error_log_insert_stmt_3d1fed266ce443f2-b54d2609c2ea6b11_3d1fed266ce443f2_b54d2609c2ea6b11

mysql> INSERT INTO dt3 SELECT * FROM dt2 WHERE id = 7;
Query OK, 1 row affected (0.07 sec)

mysql> COMMIT;
Query OK, 0 rows affected (0.02 sec)
{'label':'txn_insert_c5940d31bf364f57-a48b628886415442', 'status':'VISIBLE', 'txnId':'11058'}
```

Запросим данные.

```sql
# The data from dt1 is written into dt3, the row with id = 7 from dt2 is written successfully, and the other writes failed
mysql> SELECT * FROM dt3;
+------+----------+-------+
| id   | name     | score |
+------+----------+-------+
|    1 | Emily    |    25 |
|    2 | Benjamin |    35 |
|    3 | Olivia   |    28 |
|    4 | Alexander |    60 |
|    5 | Ava      |    17 |
|    7 | Sophia   |    32 |
+------+----------+-------+
6 rows in set (0.01 sec)
```

#### Типичные проблемы {#common-issues}

* При записи в несколько таблиц все эти таблицы должны принадлежать одной и той же базе данных. Иначе возникнет ошибка `Transaction insert must be in the same database`.

* Два режима транзакционной записи, `INSERT INTO SELECT` / `UPDATE` / `DELETE` и `INSERT INTO VALUES`, нельзя использовать вместе. Иначе возникнет ошибка `Transaction insert can not insert into values and insert into select at the same time`.

* Операция удаления ([Delete operation](delete/delete-manual.md)) поддерживает два способа удаления данных. Можно использовать предикат или предложение Using. Для соблюдения уровня изоляции в рамках транзакции удаление из таблицы должно предшествовать записи в ту же таблицу. Иначе возникнет ошибка `Can not delete because there is a insert operation for the same table`.

* Если загрузка, начатая с `BEGIN`, длится дольше заданного в Doris тайм-аута, транзакция откатывается, а загрузка завершается ошибкой. В качестве тайм-аута сейчас используется наибольшее из значений переменных сеанса `insert_timeout` и `query_timeout`.

* При подключении к Doris через JDBC для выполнения транзакционных операций добавьте `useLocalSessionState=true` в URL JDBC. Иначе может возникнуть ошибка `This is in a transaction, only insert, update, delete, commit, rollback is acceptable.`

## Stream Load 2PC {#stream-load-2pc}

**1. Укажите `two_phase_commit:true` в заголовке HTTP, чтобы включить двухфазную фиксацию.**

```shell
curl  --location-trusted -u user:passwd -H "two_phase_commit:true" -T test.txt http://fe_host:http_port/api/{db}/{table}/_stream_load
{
    "TxnId": 18036,
    "Label": "55c8ffc9-1c40-4d51-b75e-f2265b3602ef",
    "TwoPhaseCommit": "true",
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 100,
    "NumberLoadedRows": 100,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 1031,
    "LoadTimeMs": 77,
    "BeginTxnTimeMs": 1,
    "StreamLoadPutTimeMs": 1,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 58,
    "CommitAndPublishTimeMs": 0
}
```

**2. Запустите фиксацию транзакции (запрос можно отправить на FE или BE).**

- Транзакцию можно указать по идентификатору.

  ```shell
  curl -X PUT --location-trusted -u user:passwd -H "txn_id:18036" -H "txn_operation:commit" http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "transaction [18036] commit successfully."
  }
  ```

- Транзакцию также можно указать по метке.

  ```shell
  curl -X PUT --location-trusted -u user:passwd  -H "label:55c8ffc9-1c40-4d51-b75e-f2265b3602ef" -H "txn_operation:commit"  http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "label [55c8ffc9-1c40-4d51-b75e-f2265b3602ef] commit successfully."
  }
  ```

**3. Запустите отмену транзакции (запрос можно отправить на FE или BE).**

- Транзакцию можно указать по идентификатору.

  ```shell
  curl -X PUT --location-trusted -u user:passwd  -H "txn_id:18037" -H "txn_operation:abort"  http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "transaction [18037] abort successfully."
  }
  ```

- Транзакцию также можно указать по метке.

  ```shell
  curl -X PUT --location-trusted -u user:passwd  -H "label:55c8ffc9-1c40-4d51-b75e-f2265b3602ef" -H "txn_operation:abort"  http://fe_host:http_port/api/{db}/{table}/_stream_load_2pc
  {
      "status": "Success",
      "msg": "label [55c8ffc9-1c40-4d51-b75e-f2265b3602ef] abort successfully."
  }
  ```

## Транзакции с несколькими таблицами в Broker Load {#broker-load-multi-table-transactions}

Результаты всех задач загрузки Broker Load применяются атомарно. Атомарность гарантируется и при загрузке в несколько таблиц в рамках одной задачи. Механизм меток также позволяет загружать данные без потерь и дублирования.

В следующем примере данные загружаются из HDFS. Шаблоны с подстановочными знаками позволяют выбрать два набора файлов и загрузить их в две таблицы.

```sql
LOAD LABEL example_db.label2
(
    DATA INFILE("hdfs://hdfs_host:hdfs_port/input/file-10*")
    INTO TABLE `my_table1`
    PARTITION (p1)
    COLUMNS TERMINATED BY ","
    (k1, tmp_k2, tmp_k3)
    SET (
        k2 = tmp_k2 + 1,
        k3 = tmp_k3 + 1
    )
    DATA INFILE("hdfs://hdfs_host:hdfs_port/input/file-20*")
    INTO TABLE `my_table2`
    COLUMNS TERMINATED BY ","
    (k1, k2, k3)
)
WITH BROKER hdfs
(
    "username"="hdfs_user",
    "password"="hdfs_password"
);
```

Шаблоны `file-10*` и `file-20*` позволяют выбрать два набора файлов и загрузить их в две таблицы, `my_table1` и `my_table2` соответственно. Данные для `my_table1` загружаются в раздел `p1`. Перед загрузкой значения во втором и третьем столбцах исходного файла увеличиваются на 1.
