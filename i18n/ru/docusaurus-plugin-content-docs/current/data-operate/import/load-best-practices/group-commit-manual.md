---
{
    "title": "Оптимизация загрузки при высокой параллельности (Group Commit)",
    "language": "ru",
    "description": "Механизм Group Commit в Doris объединяет частые транзакции записи небольших пакетов, снижая нагрузку на FE при разборе SQL и замедляя рост числа версий. Это повышает производительность INSERT и Stream Load при высокой параллельности.",
    "keywords": [
        "Group Commit",
        "Загрузка при высокой параллельности",
        "Частая запись небольших пакетов",
        "Оптимизация INSERT INTO",
        "Оптимизация Stream Load",
        "Производительность загрузки в Doris",
        "PreparedStatement",
        "WAL"
    ]
}
---

<!-- Knowledge type: Feature capability + Operational steps + Configuration parameters -->
<!-- Applicable scenarios: High-concurrency small-batch writes / Real-time load / Performance tuning -->

При частой записи небольших пакетов у стандартных методов загрузки возникают следующие проблемы.

- Каждая загрузка создаёт отдельную транзакцию. Для каждой транзакции FE разбирает SQL и строит план выполнения, что снижает общую производительность.
- Каждая загрузка создаёт новую версию, поэтому число версий быстро растёт, увеличивая нагрузку на фоновую компакцию.

Для решения этих проблем в Doris предусмотрен механизм Group Commit. Он оптимизирует существующие методы загрузки и предназначен прежде всего для следующих операций.

- Выполнение инструкции `INSERT INTO tbl VALUES(...)`
- Загрузка через Stream Load

Group Commit объединяет в фоновом режиме несколько загрузок небольшими пакетами и фиксирует их в одной крупной транзакции. Это заметно повышает производительность параллельной записи небольших пакетов. Использование Group Commit вместе с PreparedStatement даёт ещё больший прирост производительности.

## Сценарии применения и выбор режима {#applicable-scenarios-and-selection}

| Сценарий | Рекомендуемый режим | Описание |
| --- | --- | --- |
| Запись с высокой параллельностью, при которой данные должны быть видны сразу | `sync_mode` | Несколько загрузок объединяются в одну транзакцию. Вызов возвращает результат после её фиксации. |
| Частая запись с жёсткими требованиями к задержке | `async_mode` | Данные сначала записываются в WAL, после чего вызов сразу возвращает результат. Фиксация выполняется асинхронно в фоновом режиме. |
| Group Commit не требуется | `off_mode` | Group Commit отключается, загрузка выполняется стандартным способом. |

## Режимы Group Commit {#group-commit-modes}

Для записи с Group Commit предусмотрено три режима.

- **Режим с отключённым Group Commit (`off_mode`)**

    Отключает Group Commit.

- **Синхронный режим (`sync_mode`)**

    Doris объединяет несколько загрузок в одну транзакцию и фиксирует её с учётом текущей нагрузки и значения свойства таблицы `group_commit_interval`. Каждая операция загрузки возвращает результат после фиксации транзакции. Этот режим подходит для записи с высокой параллельностью, когда данные должны быть видны сразу после завершения загрузки.

- **Асинхронный режим (`async_mode`)**

    Doris сначала записывает данные в WAL (`Write Ahead Log`), после чего операция загрузки сразу возвращает результат. Затем Doris асинхронно фиксирует данные с учётом текущей нагрузки и значения свойства таблицы `group_commit_interval`. Данные становятся видны после фиксации. Чтобы WAL не занимал слишком много места на диске, Doris автоматически переключается на `sync_mode`, если за одну операцию загружается большой объём данных. Этот режим подходит для частой записи с жёсткими требованиями к задержке.

    Число файлов WAL можно проверить через HTTP-интерфейс FE. Подробности см. [здесь](../../../admin-manual/open-api/fe-http/get-wal-size-action). В метриках BE также можно выполнить поиск по ключевому слову `wal`.

## Быстрый старт {#quick-start}

Во всех приведённых ниже примерах используется следующая схема таблицы.

```sql
CREATE TABLE `dt` (
    `id` int(11) NOT NULL,
    `name` varchar(50) NULL,
    `score` int(11) NULL
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "replication_num" = "1"
);
```

### Настройка свойства таблицы {#table-property-configuration}

:::info
Свойство таблицы `group_commit_mode` поддерживается начиная с версии **4.1.0**.
:::

Режим Group Commit по умолчанию можно задать на уровне таблицы. Если в запросе Stream Load отсутствует HTTP-заголовок `group_commit`, используется режим, заданный в свойстве таблицы.

**1. Задание свойства при создании таблицы**

```sql
CREATE TABLE `dt` (
    `id` int(11) NOT NULL,
    `name` varchar(50) NULL,
    `score` int(11) NULL
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "group_commit_mode" = "async_mode"
);
```

**2. Изменение свойства таблицы**

```sql
# Change to sync mode
ALTER TABLE dt SET ("group_commit_mode" = "sync_mode");

# Disable Group Commit
ALTER TABLE dt SET ("group_commit_mode" = "off_mode");
```

**3. Просмотр свойства таблицы**

Команда `SHOW CREATE TABLE` выводит свойство `group_commit_mode`, если оно имеет значение, отличное от `off_mode`.

```sql
mysql> SHOW CREATE TABLE dt;
+-------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| Table | Create Table                                                                                                                                                                                                       |
+-------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| dt    | CREATE TABLE `dt` (
  `id` int(11) NOT NULL,
  `name` varchar(50) NULL,
  `score` int(11) NULL
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "group_commit_mode" = "async_mode"
) |
+-------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
1 row in set (0.00 sec)
```

**4. Приоритет настроек**

| Метод загрузки | Приоритет (от высшего к низшему) |
| --- | --- |
| Stream Load | HTTP-заголовок `group_commit` > свойство таблицы `group_commit_mode` |
| INSERT INTO VALUES | переменная сеанса `group_commit` > свойство таблицы `group_commit_mode` |

## Использование {#usage}

### INSERT INTO VALUES {#insert-into-values}

Чтобы включить Group Commit, задайте переменную сеанса `group_commit`. Переменная сеанса имеет приоритет над свойством таблицы.

**Асинхронный режим**

```sql
# Set the session variable to enable group commit (default is off_mode), using async mode
mysql> set group_commit = async_mode;

# The returned label starts with group_commit, which tells you that group commit is in use
mysql> insert into dt values(1, 'Bob', 90), (2, 'Alice', 99);
Query OK, 2 rows affected (0.05 sec)
{'label':'group_commit_a145ce07f1c972fc-bd2c54597052a9ad', 'status':'PREPARE', 'txnId':'181508'}

# This label and txn_id match the previous one, indicating that the inserts are batched into the same load task
mysql> insert into dt(id, name) values(3, 'John');
Query OK, 1 row affected (0.01 sec)
{'label':'group_commit_a145ce07f1c972fc-bd2c54597052a9ad', 'status':'PREPARE', 'txnId':'181508'}

# The data is not immediately queryable
mysql> select * from dt;
Empty set (0.01 sec)

# After 10 seconds, the data is queryable. The data visibility delay is controlled by the table property group_commit_interval.
mysql> select * from dt;
+------+-------+-------+
| id   | name  | score |
+------+-------+-------+
|    1 | Bob   |    90 |
|    2 | Alice |    99 |
|    3 | John  |  NULL |
+------+-------+-------+
3 rows in set (0.02 sec)
```

**Синхронный режим**

```sql
# Set the session variable to enable group commit (default is off_mode), using sync mode
mysql> set group_commit = sync_mode;

# The returned label starts with group_commit, which tells you that group commit is in use. The load takes at least the value of the table property group_commit_interval.
mysql> insert into dt values(4, 'Bob', 90), (5, 'Alice', 99);
Query OK, 2 rows affected (10.06 sec)
{'label':'group_commit_d84ab96c09b60587_ec455a33cb0e9e87', 'status':'PREPARE', 'txnId':'3007', 'query_id':'fc6b94085d704a94-a69bfc9a202e66e2'}

# The data is queryable immediately
mysql> select * from dt;
+------+-------+-------+
| id   | name  | score |
+------+-------+-------+
|    1 | Bob   |    90 |
|    2 | Alice |    99 |
|    3 | John  |  NULL |
|    4 | Bob   |    90 |
|    5 | Alice |    99 |
+------+-------+-------+
5 rows in set (0.03 sec)
```

**Режим с отключённым Group Commit**

```sql
mysql> set group_commit = off_mode;
```

### Использование JDBC (PreparedStatement) {#using-jdbc-preparedstatement}

При записи данных через JDBC с помощью `insert into values` Doris поддерживает на стороне FE механизм `PreparedStatement` протокола MySQL, чтобы сократить затраты на разбор SQL и построение плана. При использовании `PreparedStatement` инструкция SQL и её план загрузки кэшируются в памяти в пределах сеанса. Последующие загрузки используют объект из кэша напрямую, что снижает нагрузку на процессор FE.

**1. Задайте URL для JDBC и включите PreparedStatement на стороне сервера**

```text
url = jdbc:mysql://127.0.0.1:9030/db?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=500
```

**2. Задайте переменную сеанса `group_commit` одним из двух способов**

- Задайте её через URL для JDBC, добавив `sessionVariables=group_commit=async_mode`.

    ```text
    url = jdbc:mysql://127.0.0.1:9030/db?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=500&sessionVariables=group_commit=async_mode,enable_nereids_planner=false
    ```

- Задайте её с помощью инструкции SQL.

    ```java
    try (Statement statement = conn.createStatement()) {
        statement.execute("SET group_commit = async_mode;");
    }
    ```

**3. Используйте `PreparedStatement` для пакетной записи**

```java
private static final String JDBC_DRIVER = "com.mysql.jdbc.Driver";
private static final String URL_PATTERN = "jdbc:mysql://%s:%d/%s?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=50&sessionVariables=group_commit=async_mode";
private static final String HOST = "127.0.0.1";
private static final int PORT = 9030;
private static final String DB = "db";
private static final String TBL = "dt";
private static final String USER = "root";
private static final String PASSWD = "";
private static final int INSERT_BATCH_SIZE = 10;

private static void groupCommitInsertBatch() throws Exception {
    Class.forName(JDBC_DRIVER);
    // add rewriteBatchedStatements=true and cachePrepStmts=true in JDBC url
    // set session variables by sessionVariables=group_commit=async_mode in JDBC url
    try (Connection conn = DriverManager.getConnection(
            String.format(URL_PATTERN, HOST, PORT, DB), USER, PASSWD)) {

        String query = "insert into " + TBL + " values(?, ?, ?)";
        try (PreparedStatement stmt = conn.prepareStatement(query)) {
            for (int j = 0; j < 5; j++) {
                // 10 rows per insert
                for (int i = 0; i < INSERT_BATCH_SIZE; i++) {
                    stmt.setInt(1, i);
                    stmt.setString(2, "name" + i);
                    stmt.setInt(3, i + 10);
                    stmt.addBatch();
                }
                int[] result = stmt.executeBatch();
            }
        }
    } catch (Exception e) {
        e.printStackTrace();
    }
}
```

:::tip
При частом выполнении инструкций `INSERT INTO` в журнал аудита попадает много записей, что сказывается на производительности. Поэтому по умолчанию аудит подготовленных инструкций отключён. Запись сведений о подготовленных инструкциях в журнал аудита можно включить или отключить с помощью переменной сеанса.

```sql
# Set the session variable to enable audit logging for prepared statements. The default value is false, which disables audit logging for prepared statements.
set enable_prepared_stmt_audit_log=true;
```
:::

Подробнее об использовании JDBC см. в разделе [Синхронизация данных с помощью INSERT](../import-way/insert-into-manual.md).

### Формирование пакетов на стороне клиента Golang {#batching-with-the-golang-client}

Golang поддерживает подготовленные инструкции с ограничениями. Чтобы повысить производительность Group Commit, можно формировать пакеты вручную на стороне клиента, как в следующем примере.

```Golang
package main

import (
	"database/sql"
	"fmt"
	"math/rand"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

const (
	host     = "127.0.0.1"
	port     = 9030
	db       = "test"
	user     = "root"
	password = ""
	table    = "async_lineitem"
)

var (
	threadCount = 20
	batchSize   = 100
)

var totalInsertedRows int64
var rowsInsertedLastSecond int64

func main() {
	dbDSN := fmt.Sprintf("%s:%s@tcp(%s:%d)/%s?parseTime=true", user, password, host, port, db)
	db, err := sql.Open("mysql", dbDSN)
	if err != nil {
		fmt.Printf("Error opening database: %s\n", err)
		return
	}
	defer db.Close()

	var wg sync.WaitGroup
	for i := 0; i < threadCount; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			groupCommitInsertBatch(db)
		}()
	}

	go logInsertStatistics()

	wg.Wait()
}

func groupCommitInsertBatch(db *sql.DB) {
	for {
		valueStrings := make([]string, 0, batchSize)
		valueArgs := make([]interface{}, 0, batchSize*16)
		for i := 0; i < batchSize; i++ {
		    valueStrings = append(valueStrings, "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, "N")
			valueArgs = append(valueArgs, "O")
			valueArgs = append(valueArgs, time.Now())
			valueArgs = append(valueArgs, time.Now())
			valueArgs = append(valueArgs, time.Now())
			valueArgs = append(valueArgs, "DELIVER IN PERSON")
			valueArgs = append(valueArgs, "SHIP")
			valueArgs = append(valueArgs, "N/A")
		}
		stmt := fmt.Sprintf("INSERT INTO %s VALUES %s",
			table, strings.Join(valueStrings, ","))
		_, err := db.Exec(stmt, valueArgs...)
		if err != nil {
			fmt.Printf("Error executing batch: %s\n", err)
			return
		}
		atomic.AddInt64(&rowsInsertedLastSecond, int64(batchSize))
		atomic.AddInt64(&totalInsertedRows, int64(batchSize))
	}
}

func logInsertStatistics() {
	for {
		time.Sleep(1 * time.Second)
		fmt.Printf("Total inserted rows: %d\n", totalInsertedRows)
		fmt.Printf("Rows inserted in the last second: %d\n", rowsInsertedLastSecond)
		rowsInsertedLastSecond = 0
	}
}

```

### Stream Load {#stream-load}

При загрузке данных через Stream Load можно включить Group Commit, задав параметр `group_commit` в HTTP-заголовке.

:::note
Если заголовок `group_commit` отсутствует, а в свойствах таблицы задано `group_commit_mode`, автоматически используется режим из свойства таблицы.
:::

Предположим, что файл `data.csv` имеет следующее содержимое.

```text
6,Amy,60
7,Ross,98
```

**Асинхронный режим**

```shell
# Add the "group_commit:async_mode" header during load

curl --location-trusted -u {user}:{passwd} -T data.csv -H "group_commit:async_mode"  -H "column_separator:,"  http://{fe_host}:{http_port}/api/db/dt/_stream_load
{
    "TxnId": 7009,
    "Label": "group_commit_c84d2099208436ab_96e33fda01eddba8",
    "Comment": "",
    "GroupCommit": true,
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 2,
    "NumberLoadedRows": 2,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 19,
    "LoadTimeMs": 35,
    "StreamLoadPutTimeMs": 5,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 26
}

# The returned GroupCommit is true, which means the load entered the group commit path
# The returned Label starts with group_commit and is the label associated with the load that actually consumes the data
```

**Синхронный режим**

```shell
# Add the "group_commit:sync_mode" header during load

curl --location-trusted -u {user}:{passwd} -T data.csv -H "group_commit:sync_mode"  -H "column_separator:,"  http://{fe_host}:{http_port}/api/db/dt/_stream_load
{
    "TxnId": 3009,
    "Label": "group_commit_d941bf17f6efcc80_ccf4afdde9881293",
    "Comment": "",
    "GroupCommit": true,
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 2,
    "NumberLoadedRows": 2,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 19,
    "LoadTimeMs": 10044,
    "StreamLoadPutTimeMs": 4,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 10038
}

# The returned GroupCommit is true, which means the load entered the group commit path
# The returned Label starts with group_commit and is the label associated with the load that actually consumes the data
```

Синтаксис и рекомендации по загрузке описаны в разделе [Stream Load](../import-way/stream-load-manual).

## Условия автоматической фиксации {#auto-commit-conditions}

<!-- Knowledge type: Configuration parameters -->

Фиксация запускается по истечении интервала фиксации (по умолчанию 10 секунд) или когда объём накопленных данных достигает порога (по умолчанию 128 MB). Настройте два порога для каждой таблицы с учётом рабочей нагрузки.

### Настройка интервала фиксации {#adjusting-the-commit-interval}

Интервал фиксации по умолчанию составляет 10 секунд. Его можно изменить в настройках таблицы.

```sql
# Change the commit interval to 2 seconds
ALTER TABLE dt SET ("group_commit_interval_ms" = "2000");
```

**Рекомендации по настройке**

| Пример значения | Преимущества | Недостатки |
| --- | --- | --- |
| Меньший интервал (например, 2 секунды) | Данные быстрее становятся видны, что подходит для сценариев с более жёсткими требованиями к доступности данных в реальном времени | Фиксация выполняется чаще, число версий растёт быстрее, нагрузка на фоновую компакцию выше |
| Больший интервал (например, 30 секунд) | За одну транзакцию фиксируются более крупные пакеты, число версий растёт медленнее, накладные расходы системы ниже | Данные становятся видны с большей задержкой |

Выберите интервал с учётом того, какая задержка до появления данных в запросах допустима для вашей задачи. При высокой нагрузке на систему интервал можно увеличить.

### Настройка порога объёма данных для фиксации {#adjusting-the-commit-data-size}

**История версий**

- Свойство таблицы `group_commit_data_bytes` появилось в Doris 2.1.0 со значением по умолчанию 134217728 байт (128 MB).
- Это значение по умолчанию сохраняется в версиях 3.x, 4.x и dev.
- Параметр BE `group_commit_queue_mem_limit` по умолчанию равен 64 MB и управляет ограничением приёма данных в зависимости от объёма памяти, занятого очередью. Он задаётся независимо от порога срабатывания фиксации.

Порог объёма данных, при котором Group Commit запускает фиксацию, по умолчанию составляет 128 MB. Его можно изменить в настройках таблицы.

```sql
# Set the commit data-size trigger threshold to 256 MB
ALTER TABLE dt SET ("group_commit_data_bytes" = "268435456");
```

**Рекомендации по настройке**

| Пример значения | Преимущества | Недостатки |
| --- | --- | --- |
| Меньший порог (например, 32 MB) | Расход памяти ниже, что подходит для сред с ограниченными ресурсами | За одну транзакцию фиксируются меньшие пакеты, что может снизить пропускную способность |
| Больший порог (например, 256 MB) | Выше эффективность пакетной фиксации и пропускная способность системы | Расход памяти выше |

Выберите значение с учётом доступной памяти и требований к надёжности данных. Если памяти достаточно и нужна более высокая пропускная способность, можно увеличить порог до 256 MB или выше.

## Связанные системные настройки {#related-system-configuration}

### Настройки BE {#be-configuration}

**`group_commit_wal_path`**

- Каталог, в котором Group Commit хранит файлы WAL.
- По умолчанию каталог `wal` создаётся внутри каждого каталога, заданного в `storage_root_path`. Ниже приведён пример настройки.

    ```text
    group_commit_wal_path=/data1/storage/wal;/data2/storage/wal;/data3/storage/wal
    ```

### Перенаправление запросов Stream Load в режиме разделения вычислений и хранения {#stream-load-forwarding-in-compute-storage-decoupled-mode}

В режиме разделения вычислений и хранения балансировщик может случайным образом распределять запросы Stream Load. Тогда запросы к одной таблице попадают на разные узлы BE, и Group Commit не может эффективно объединять их в пакеты. Если перенаправление на уровне BE включено, узел BE, получивший запрос, перенаправляет его на целевой узел BE для этой таблицы. Так все запросы к одной и той же таблице сходятся на одном узле BE.

| Параметр | Компонент | Значение по умолчанию | Описание |
| --- | --- | --- | --- |
| `enable_group_commit_streamload_be_forward` | FE | `false` | Включает перенаправление запросов Stream Load на уровне BE. Действует только в режиме разделения вычислений и хранения и только для запросов, использующих Group Commit |
| `enable_group_commit_streamload_be_forward` | BE | `false` | Разрешает запросы к эндпоинту BE `/api/{db}/{table}/_stream_load_forward`. **Параметр добавлен в Doris 4.0.8 в ветке 4.0 и в Doris 4.1.4 в ветке 4.1** |

Для параметра необходимо установить значение `true` на **обоих** компонентах, FE и BE.

:::caution Изменение поведения (4.0.8 / 4.1.4)

Начиная с Doris 4.0.8 в ветке 4.0 и Doris 4.1.4 в ветке 4.1, для эндпоинта BE `_stream_load_forward` действуют два ограничения.

- Доступ к эндпоинту регулируется параметром BE `enable_group_commit_streamload_be_forward`. При значении `false` (по умолчанию) в ответ на запрос возвращается `403 Forbidden` с сообщением `Stream load forward is disabled`.
- Если настройка включена, для запроса к эндпоинту также требуется пройти аутентификацию и иметь глобальную привилегию `LOAD`.

Если до обновления функция была включена только на FE, после обновления перенаправление завершится ошибкой. Добавьте `enable_group_commit_streamload_be_forward=true` в каждый файл `be.conf` и убедитесь, что у учётной записи, выполняющей загрузку, есть привилегия `LOAD`.

:::

### Перенаправление на FE с ролью Follower {#forwarding-to-a-follower-fe}

> Поддерживается начиная с версии 4.1.4.

Помимо описанного выше перенаправления на уровне BE, FE может циклически перенаправлять запросы Stream Load, использующие Group Commit, на узлы FE с ролью Follower. Это распределяет нагрузку по формированию пакетов между несколькими узлами FE.

| Параметр | Компонент | Значение по умолчанию | Описание |
| --- | --- | --- | --- |
| `enable_forward_group_commit_stream_load_to_follower` | FE | `false` | Включает циклическое перенаправление запросов Stream Load с Group Commit на узлы FE с ролью Follower |

Если в целевой таблице для `light_schema_change` задано значение `false`, такое перенаправление не поддерживается и запросы завершаются ошибкой.

### Ограничение числа файлов WAL {#wal-count-limit}

> Поддерживается начиная с версии 4.1.4.

Group Commit в режиме `async_mode` сначала записывает данные в WAL, а затем асинхронно воспроизводит их. Если воспроизведение WAL снова и снова завершается ошибкой, файлы WAL накапливаются и могут заполнить диск. Начиная с версии 4.1.4 параметр BE `group_commit_max_wal_num_per_table` ограничивает число файлов WAL для каждой таблицы.

| Параметр | Компонент | Значение по умолчанию | Описание |
| --- | --- | --- | --- |
| `group_commit_max_wal_num_per_table` | BE | `10` | Максимальное число файлов WAL Group Commit для одной таблицы. Значение `0` снимает ограничение. Параметр можно менять динамически |

При превышении лимита загрузки Group Commit в режиме `async_mode` для этой таблицы отклоняются с ошибкой `EXCEEDED_LIMIT`, как в следующем примере.

```text
Too many group commit async WALs for table <table_name>
```

Эта ошибка указывает на проблему с воспроизведением WAL, например из-за изменения схемы или сбоя диска. Найдите причину сбоя и восстановите воспроизведение WAL. Простое повышение лимита оставляет причину сбоя в силе.

## Ограничения {#limitations}

### Сценарии перехода на загрузку без Group Commit {#group-commit-fallback-scenarios}

| Метод загрузки | Условия перехода на загрузку без Group Commit |
| --- | --- |
| `INSERT INTO VALUES` | Транзакционная запись (`Begin; INSERT INTO VALUES; COMMIT`)<br/>Задана метка (`INSERT INTO dt WITH LABEL {label} VALUES`)<br/>Предложение VALUES содержит выражение (`INSERT INTO dt VALUES (1 + 100)`)<br/>Запись с обновлением отдельных столбцов<br/>Таблица не поддерживает облегчённое изменение схемы |
| `Stream Load` | Используется двухфазная фиксация<br/>Задана метка (`-H "label:my_label"`)<br/>Запись с обновлением отдельных столбцов<br/>Таблица не поддерживает облегчённое изменение схемы |

### Модель Unique {#unique-model}

- Group Commit не гарантирует порядок фиксации. Чтобы обеспечить согласованность данных, используйте столбец Sequence.

### Изменение типов выполнения {#changes-to-execution-types}

Начиная с версии 4.1.6 в ветке 4.1, запросы загрузки с разными типами выполнения используют отдельные очереди Group Commit. Если FE переключает представление типов при построении плана, загрузка может завершиться ошибкой `Group Commit execution types changed while creating the plan`. Повторите запрос после стабилизации конфигурации.

### Ограничения WAL {#wal-limitations}

Начиная с версии 4.1.5, если в конце файла поле длины или полезная нагрузка записаны не полностью, воспроизведение WAL считает это концом файла. Полностью записанный блок данных по-прежнему можно воспроизвести, даже если следующее за ним поле контрольной суммы записано не полностью. Незавершённая запись в конце файла не восстанавливается как полная. При отсутствии или повреждении файлов WAL целостность данных по-прежнему не гарантируется.

- В режиме `async_mode` данные записываются в WAL. При успешной фиксации файл WAL удаляется, а при сбое данные восстанавливаются из WAL.
- Файлы WAL хранятся в виде одной реплики. При повреждении соответствующего диска или случайном удалении файла данные могут быть потеряны.
- При выводе узла BE из эксплуатации используйте команду `DECOMMISSION`, чтобы предотвратить потерю данных.
- Режим `async_mode` автоматически переключается на `sync_mode` в следующих случаях.
    - Одна загрузка содержит слишком большой объём данных (более 80% пространства одного каталога WAL).
    - Используется Stream Load с передачей данных по частям, и объём данных неизвестен.
    - На диске недостаточно свободного места.
- Во время тяжеловесного изменения схемы запись через Group Commit отклоняется, и клиенту нужно повторить запрос.

## Производительность {#performance}

Производительность записи в режиме `group commit` (с `async_mode`) при высокой параллельности и небольших объёмах данных проверялась с помощью `Stream Load` и `JDBC`.

### Тест загрузки журналов через Stream Load {#stream-load-log-scenario-test}

**Конфигурация машин**

- 1 FE — Alibaba Cloud, 8-ядерный процессор, 16 GB оперативной памяти, облачный диск 1 x 100 GB ESSD PL1
- 3 узла BE — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 1 TB ESSD PL1
- 1 тестовый клиент — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 100 GB ESSD PL1
- Версия для тестирования — Doris-3.0.1

**Набор данных**

- Набор данных `httplogs`, всего 31 GB и 247 миллионов строк

**Инструмент тестирования**

- [doris-streamloader](../../../connection-integration/data-integration/doris-streamloader.md)

**Методика тестирования**

- Сравниваются режим `non-group_commit` и режим `group_commit` `async_mode` при разном объёме данных на параллельную загрузку и разном числе параллельных загрузок. Загружается `247249096` строк.

**Результаты тестирования**

| Метод загрузки | Объём данных на параллельную загрузку | Число параллельных загрузок | Время (секунды) | Скорость загрузки (строк/с) | Пропускная способность загрузки (MB/с) |
| --- | --- | --- | --- | --- | --- |
| `group_commit` | 10 KB | 10 | 2204 | 112,181 | 14.8 |
| `group_commit` | 10 KB | 30 | 2176 | 113,625 | 15.0 |
| `group_commit` | 100 KB | 10 | 283 | 873,671 | 115.1 |
| `group_commit` | 100 KB | 30 | 244 | 1,013,315 | 133.5 |
| `group_commit` | 500 KB | 10 | 125 | 1,977,992 | 260.6 |
| `group_commit` | 500 KB | 30 | 122 | 2,026,631 | 267.1 |
| `group_commit` | 1 MB | 10 | 119 | 2,077,723 | 273.8 |
| `group_commit` | 1 MB | 30 | 119 | 2,077,723 | 273.8 |
| `group_commit` | 10 MB | 10 | 118 | 2,095,331 | 276.1 |
| `non-group_commit` | 1 MB | 10 | 1883 | 131,305 | 17.3 |
| `non-group_commit` | 10 MB | 10 | 294 | 840,983 | 105.4 |
| `non-group_commit` | 10 MB | 30 | 118 | 2,095,331 | 276.1 |

В приведённых выше тестах `group_commit` загрузка процессора BE держалась в пределах от 10% до 40%.

Результаты показывают, что режим `group_commit` повышает производительность параллельной загрузки небольших объёмов данных, одновременно уменьшая число версий и нагрузку на фоновое слияние данных.

### JDBC {#jdbc}

**Конфигурация машин**

- 1 FE — Alibaba Cloud, 8-ядерный процессор, 16 GB оперативной памяти, облачный диск 1 x 100 GB ESSD PL1
- 1 BE — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 500 GB ESSD PL1
- 1 тестовый клиент — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 100 GB ESSD PL1
- Версия для тестирования — Doris-3.0.1
- Для повышения производительности аудит подготовленных инструкций отключён

**Набор данных**

- Набор данных таблицы `lineitem` из TPC-H sf10, 30 файлов, всего около 22 GB и 180 миллионов строк

**Инструмент тестирования**

- [DataX](https://github.com/alibaba/DataX)

**Методика тестирования**

- Данные передаются из `txtfilereader` в `mysqlwriter`. В тестах меняются уровень параллельности и число строк на один `INSERT`.

**Результаты тестирования**

| Число строк на операцию вставки | Уровень параллельности | Скорость загрузки (строк/с) | Пропускная способность загрузки (MB/с) |
| --- | --- | --- | --- |
| 100 | 10 | 160,758 | 17.21 |
| 100 | 20 | 210,476 | 22.19 |
| 100 | 30 | 214,323 | 22.92 |

В приведённых выше тестах загрузка процессора FE составляла около 60-70%, а процессора BE — около 10-20%.

### INSERT INTO в синхронном режиме, небольшие пакеты {#insert-into-sync-mode-small-batches}

**Конфигурация машин**

- 1 FE — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 500 GB ESSD PL1
- 5 узлов BE — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 1 TB ESSD PL1
- 1 тестовый клиент — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 100 GB ESSD PL1
- Версия для тестирования — Doris-3.0.1

**Набор данных**

- Набор данных таблицы `lineitem` из TPC-H sf10.
- Инструкция CREATE TABLE приведена ниже.

    ```sql
    CREATE TABLE IF NOT EXISTS lineitem (
      L_ORDERKEY    INTEGER NOT NULL,
      L_PARTKEY     INTEGER NOT NULL,
      L_SUPPKEY     INTEGER NOT NULL,
      L_LINENUMBER  INTEGER NOT NULL,
      L_QUANTITY    DECIMAL(15,2) NOT NULL,
      L_EXTENDEDPRICE  DECIMAL(15,2) NOT NULL,
      L_DISCOUNT    DECIMAL(15,2) NOT NULL,
      L_TAX         DECIMAL(15,2) NOT NULL,
      L_RETURNFLAG  CHAR(1) NOT NULL,
      L_LINESTATUS  CHAR(1) NOT NULL,
      L_SHIPDATE    DATE NOT NULL,
      L_COMMITDATE  DATE NOT NULL,
      L_RECEIPTDATE DATE NOT NULL,
      L_SHIPINSTRUCT CHAR(25) NOT NULL,
      L_SHIPMODE     CHAR(10) NOT NULL,
      L_COMMENT      VARCHAR(44) NOT NULL
    )
    DUPLICATE KEY(L_ORDERKEY, L_PARTKEY, L_SUPPKEY, L_LINENUMBER)
    DISTRIBUTED BY HASH(L_ORDERKEY) BUCKETS 32
    PROPERTIES (
      "replication_num" = "3"
    );
    ```

**Инструмент тестирования**

- [Jmeter](https://jmeter.apache.org/)

Ниже показано, какие параметры нужно задать в Jmeter.

![jmeter1](/images/group-commit/jmeter1.jpg)
![jmeter2](/images/group-commit/jmeter2.jpg)

1. Перед тестом задайте инструкции инициализации `set group_commit=async_mode` и `set enable_nereids_planner=false`.
2. Включите JDBC PreparedStatement. Полный URL приведён ниже.

    ```text
    jdbc:mysql://127.0.0.1:9030?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=50&sessionVariables=group_commit=async_mode,enable_nereids_planner=false`.
    ```

3. Выберите подготовленную инструкцию обновления в качестве типа операции загрузки.
4. Задайте инструкцию загрузки.
5. Задайте значения для каждой загрузки. Убедитесь, что каждое значение соответствует типу данных в той же позиции.

**Методика тестирования**

- Записывайте данные в `Doris` через `Jmeter`. Каждый параллельный поток записывает 1 строку за один `INSERT INTO`.

**Результаты тестирования (строк/с)**

В приведённых ниже тестах использовалось 30, 100 и 500 параллельных потоков.

**30 параллельных потоков, синхронный режим, 5 узлов BE с 3 репликами**

| Интервал фиксации Group Commit | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 891.8 | 701.1 | 400.0 | 237.5 |
| `enable_nereids_planner=false` | 885.8 | 688.1 | 398.7 | 232.9 |

**100 параллельных потоков, синхронный режим, 5 узлов BE с 3 репликами**

| Интервал фиксации Group Commit | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 2427.8 | 2068.9 | 1259.4 | 764.9 |
| `enable_nereids_planner=false` | 2320.4 | 1899.3 | 1206.2 | 749.7 |

**500 параллельных потоков, синхронный режим, 5 узлов BE с 3 репликами**

| Интервал фиксации Group Commit | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 5567.5 | 5713.2 | 4681.0 | 3131.2 |
| `enable_nereids_planner=false` | 4471.6 | 5042.5 | 4932.2 | 3641.1 |

### INSERT INTO в синхронном режиме, крупные пакеты {#insert-into-sync-mode-large-batches}

**Конфигурация машин**

- 1 FE — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 500 GB ESSD PL1
- 5 узлов BE — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 1 TB ESSD PL1. В отдельных тестах использовались соответственно 1, 3 и 5 узлов BE.
- 1 тестовый клиент — Alibaba Cloud, 16-ядерный процессор, 64 GB оперативной памяти, облачный диск 1 x 100 GB ESSD PL1
- Версия для тестирования — Doris-3.0.1

**Набор данных**

- Набор данных таблицы `lineitem` из TPC-H sf10.
- Инструкция CREATE TABLE приведена ниже.

    ```sql
    CREATE TABLE IF NOT EXISTS lineitem (
      L_ORDERKEY    INTEGER NOT NULL,
      L_PARTKEY     INTEGER NOT NULL,
      L_SUPPKEY     INTEGER NOT NULL,
      L_LINENUMBER  INTEGER NOT NULL,
      L_QUANTITY    DECIMAL(15,2) NOT NULL,
      L_EXTENDEDPRICE  DECIMAL(15,2) NOT NULL,
      L_DISCOUNT    DECIMAL(15,2) NOT NULL,
      L_TAX         DECIMAL(15,2) NOT NULL,
      L_RETURNFLAG  CHAR(1) NOT NULL,
      L_LINESTATUS  CHAR(1) NOT NULL,
      L_SHIPDATE    DATE NOT NULL,
      L_COMMITDATE  DATE NOT NULL,
      L_RECEIPTDATE DATE NOT NULL,
      L_SHIPINSTRUCT CHAR(25) NOT NULL,
      L_SHIPMODE     CHAR(10) NOT NULL,
      L_COMMENT      VARCHAR(44) NOT NULL
    )
    DUPLICATE KEY(L_ORDERKEY, L_PARTKEY, L_SUPPKEY, L_LINENUMBER)
    DISTRIBUTED BY HASH(L_ORDERKEY) BUCKETS 32
    PROPERTIES (
      "replication_num" = "3"
    );
    ```

**Инструмент тестирования**

- [Jmeter](https://jmeter.apache.org/)

**Методика тестирования**

- Записывайте данные в `Doris` через `Jmeter`. Каждый параллельный поток записывает 1000 строк за один `INSERT INTO`.

**Результаты тестирования (строк/с)**

В приведённых ниже тестах использовалось 30, 100 и 500 параллельных потоков.

**30 параллельных потоков, синхронный режим, 5 узлов BE с 3 репликами**

| Интервал фиксации Group Commit | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 9.1K | 11.1K | 11.4K | 11.1K |
| `enable_nereids_planner=false` | 157.8K | 159.9K | 154.1K | 120.4K |

**100 параллельных потоков, синхронный режим, 5 узлов BE с 3 репликами**

| Интервал фиксации Group Commit | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 10.0K | 9.2K | 8.9K | 8.9K |
| `enable_nereids_planner=false` | 130.4K | 131.0K | 130.4K | 124.1K |

**500 параллельных потоков, синхронный режим, 5 узлов BE с 3 репликами**

| Интервал фиксации Group Commit | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 2.5K | 2.5K | 2.3K | 2.1K |
| `enable_nereids_planner=false` | 94.2K | 95.1K | 94.4K | 94.8K |

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: FAQ / Troubleshooting -->

**Q1: Как проверить, использует ли моя загрузка Group Commit?**

- Для INSERT INTO VALUES значение `label` в результате начинается с `group_commit_`. У нескольких загрузок могут совпадать `label` и `txnId`.
- Для Stream Load в ответе JSON поле `GroupCommit` имеет значение `true`, а значение `Label` начинается с `group_commit_`.

**Q2: Как скоро данные станут доступны для запросов после включения `async_mode`?**

- Задержка до появления данных в запросах зависит от свойств таблицы `group_commit_interval_ms` (по умолчанию 10 секунд) и `group_commit_data_bytes` (порог срабатывания по умолчанию 128 MB). Фиксация запускается, как только достигнут любой из этих порогов.

**Q3: Когда `async_mode` автоматически переключается на `sync_mode`?**

- Объём данных одной загрузки превышает 80% пространства одного каталога WAL.
- Используется Stream Load с передачей данных по частям, и объём данных неизвестен.
- На диске недостаточно свободного места.

**Q4: Почему моя инструкция `INSERT INTO VALUES` выполняется без Group Commit?**

- Проверьте, выполняется ли инструкция внутри явной транзакции, задана ли метка, есть ли в предложении VALUES выражение, обновляются ли при записи отдельные столбцы и поддерживает ли таблица облегчённое изменение схемы. Подробности см. в разделе [Сценарии перехода на загрузку без Group Commit](#group-commit-fallback-scenarios).

**Q5: Есть ли риск потери данных при использовании `async_mode`?**

- Файлы WAL хранятся в виде одной реплики. При повреждении соответствующего диска или случайном удалении файла данные могут быть потеряны. При выводе узла BE из эксплуатации всегда используйте команду `DECOMMISSION`, чтобы предотвратить потерю данных.

**Q6: Что следует учитывать при использовании Group Commit с моделью Unique?**

- Group Commit не гарантирует порядок фиксации. Чтобы обеспечить согласованность данных, используйте столбец Sequence.
