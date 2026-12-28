---
{
    "title": "Высокоскоростная передача данных по протоколу Arrow Flight SQL",
    "sidebar_label": "Arrow Flight SQL",
    "language": "ru",
    "description": "Как быстро считывать большие объёмы данных из Doris? Протокол Arrow Flight SQL позволяет клиентам на Python и Java получать данные напрямую в колоночном формате Arrow. Скорость чтения может быть в десятки или сотни раз выше, чем при использовании MySQL/JDBC. В документе описаны интеграция с BI-инструментами и устранение распространённых ошибок.",
    "keywords": [
        "Arrow Flight SQL",
        "ADBC Driver",
        "чтение данных Doris в колоночном формате",
        "pydoris",
        "jdbc:arrow-flight-sql",
        "flight-sql-jdbc-core",
        "высокоскоростная передача данных Doris",
        "i/o timeout",
        "invalid bearer token",
        "parameter ordinal 1 out of range"
    ]
}
---

<!-- Knowledge type: Capability definition + Operation steps + Troubleshooting -->
<!-- Applicable scenarios: High-speed read of Doris data / Python/Java integration / BI tool integration / Troubleshooting -->

:::caution Экспериментальная возможность
Описанная в этом документе высокоскоростная передача данных по протоколу Arrow Flight SQL пока остаётся **экспериментальной возможностью**. Использовать её в производственной среде не рекомендуется. Если возникнут проблемы, сообщите о них в список рассылки или через [GitHub Issue](https://github.com/apache/doris/issues/65615).
:::

Начиная с Doris 2.1 доступен высокоскоростной канал передачи данных по протоколу Arrow Flight SQL. Он позволяет приложениям на разных языках быстро читать большие объёмы данных из Doris с помощью SQL. В некоторых сценариях производительность возрастает в десятки или сотни раз по сравнению с MySQL Client или драйверами JDBC/ODBC. Для Arrow Flight SQL также доступен универсальный драйвер JDBC, который работает с базами данных, поддерживающими этот протокол.

## Сценарии применения {#applicable-scenarios}

- Массовый экспорт больших объёмов данных из Doris для анализа с ускорением в десятки или сотни раз по сравнению с MySQL/JDBC.
- Последующий анализ данных в колоночных форматах, например Apache Arrow или Pandas, когда важно избежать затрат на преобразование строк в столбцы.
- Доступ к Doris из BI-инструментов, например DBeaver, по протоколу Arrow Flight SQL.
- Высокоскоростное чтение данных Doris в формате Arrow из систем обработки больших данных, например Spark и Flink.

## Принцип работы {#implementation-principle}

<!-- Knowledge type: Architecture principle -->

В Doris результаты запросов хранятся в колоночных блоках. В версиях до 2.1 при передаче результатов через MySQL Client или драйвер JDBC/ODBC колоночные блоки нужно было сериализовать в байтовый поток с построчным представлением. Затем клиент десериализовал данные обратно в колоночный формат.

Если клиент тоже поддерживает колоночный формат Arrow, при передаче по высокоскоростному каналу Arrow Flight SQL сериализация и десериализация полностью исключаются. Это устраняет связанные с ними затраты времени и ресурсов.

![Arrow_Flight_SQL](/images/next/connection-integration/arrow-flight.jpg)

Дополнительные материалы

- Официальное руководство по установке Apache Arrow — [Apache Arrow](https://arrow.apache.org/install/)
- Реализация протокола Arrow Flight в Doris — [Doris support Arrow Flight SQL protocol](https://github.com/apache/doris/issues/25514)

## Настройка сервера {#server-side-configuration}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Pre-deployment preparation -->

Перед использованием Arrow Flight SQL включите эту службу на узлах FE и BE Doris.

1. Укажите свободный порт для параметра `arrow_flight_sql_port` в `fe/conf/fe.conf`, например `8070`.
2. Укажите свободный порт для параметра `arrow_flight_sql_port` в `be/conf/be.conf`, например `8050`.
3. Перезапустите кластер.

:::caution
Для параметра `arrow_flight_sql_port` в `fe.conf` и `be.conf` укажите разные значения.
:::

Чтобы убедиться, что служба запустилась, найдите соответствующую строку в журнале.

| Роль | Файл журнала | Строка для поиска |
| ---- | ------------ | ----------------- |
| FE | `fe/log/fe.log` | `Arrow Flight SQL service is started` |
| BE | `be/log/be.INFO` | `Arrow Flight Service bind to host` |

## Аутентификация и видимость метаданных

Начиная с версии 4.1.6 в ветке 4.1 и версии 4.2.0 в ветке 4.2, для учётных записей, [привязанных к интеграции аутентификации](../sql-manual/sql-statements/account-management/CREATE-USER.md), недоступна локальная аутентификация по паролю через Flight SQL. Прежде чем менять способ аутентификации учётной записи, проверьте, какой способ входа использует клиент.

В версии 4.1.6 и текущей версии в разработке `GetCatalogs` возвращает только те объекты Catalog, которые видны текущей учётной записи, и сортирует их по имени. Выбирайте Catalog по имени, не полагаясь на то, что `internal` будет первым в списке. В версии 4.2.0 `internal` по-прежнему отображается первым. Само по себе наличие Catalog в списке не подтверждает право на чтение его данных.

## Привязка параметров к подготовленным запросам {#binding-parameters-to-prepared-queries}

Начиная с версии 4.1.5 Arrow Flight SQL позволяет привязать к подготовленному запросу одну строку скалярных параметров. Эта возможность также поддерживается в 4.2.0. Перед выполнением задайте значение для каждого заполнителя `?`. Можно привязать `NULL` и многократно выполнять один и тот же подготовленный запрос, каждый раз передавая новую строку значений.

В примере используется открытое JDBC-соединение `Connection conn`. При первом выполнении запрос возвращает `42`, а при втором — SQL `NULL`.

```java
try (PreparedStatement stmt = conn.prepareStatement("SELECT CAST(? AS INT) AS value_int")) {
    stmt.setInt(1, 42);
    try (ResultSet rows = stmt.executeQuery()) {
        if (rows.next()) System.out.println(rows.getInt(1));
    }
    stmt.setNull(1, java.sql.Types.INTEGER);
    try (ResultSet rows = stmt.executeQuery()) {
        if (rows.next()) System.out.println(rows.getObject(1));
    }
}
```

Поддерживаются скалярные типы, в том числе логические значения, целые числа со знаком, конечные числа с плавающей точкой, десятичные числа, строки, даты и временные метки. В рамках одной привязки нельзя передавать несколько строк, параметры со словарным кодированием или значения сложных типов. В текущей версии для разработки соединения Arrow Flight SQL не поддерживают перенаправление запросов на ведущий узел FE. Если запрос требует перенаправления, подключитесь напрямую к ведущему узлу FE.

## Сопоставление типов и освобождение ресурсов начиная с 4.1.5 {#type-mapping-and-resource-release-since-415}

Начиная с версии 4.1.5 схемы Arrow сохраняют метаданные логических типов и допустимость NULL для дочерних полей во вложенных значениях ARRAY / MAP / STRUCT. Тип `DATETIME` представлен временной меткой без часового пояса. Тип `TIMESTAMPTZ` представлен временной меткой с указанием часового пояса сеанса (`Z` нормализуется до `UTC`). При разборе этих двух типов учитывайте различия в трактовке часового пояса. Временные метки за пределами поддерживаемого диапазона вызывают ошибку. Усечения или циклического перехода значений при этом не происходит.

Если закрыть поток результатов до окончания чтения, соответствующий запрос отменяется, а его ресурсы освобождаются. Клиенты должны корректно закрывать объекты Reader и Statement. Для пакетного сканирования внешних таблиц, при котором требуется сохранить Coordinator, значение параметра FE [`arrow_flight_deferred_query_idle_timeout_second`](../admin-manual/config/fe-config.md#arrow_flight_deferred_query_idle_timeout_second) по умолчанию составляет `3600` секунд. Срок ожидания всегда не меньше тайм-аута выполнения запроса. При освобождении Coordinator сеанс остаётся открытым.

Начиная с версии 4.1.5 запросы Arrow Flight явно обходят кэш результатов SQL протокола MySQL и механизм ускоренного выполнения точечных запросов MySQL. Запросы выполняются в обычном режиме.

## Использование Python {#python-usage}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: Python application integration with Doris -->

Драйвер ADBC для Python позволяет читать данные из Doris на высокой скорости. Требуется Python версии >= 3.9. Ниже показано, как выполнять типовые операции с базой данных через драйвер ADBC, включая DDL, DML, установку переменных сеанса и выполнение команд SHOW.

### 1. Установка зависимостей {#1-install-dependencies}

Драйвер ADBC опубликован в PyPI. Установите его через `pip`.

```bash
pip install adbc_driver_manager
pip install adbc_driver_flightsql
```

Импортируйте в коде следующие модули.

```Python
import adbc_driver_manager
import adbc_driver_flightsql.dbapi as flight_sql

>>> print(adbc_driver_manager.__version__)
1.1.0
>>> print(adbc_driver_flightsql.__version__)
1.1.0
```

### 2. Установка соединения {#2-establish-a-connection}

При создании клиента для службы Arrow Flight SQL в Doris укажите адрес узла FE, порт Arrow Flight, имя пользователя и пароль.

Предположим, что служба Arrow Flight SQL на узлах FE и BE работает на портах `8070` и `8050` соответственно, а имя пользователя и пароль — `user`/`pass`. Подключение выглядит следующим образом.

```Python
conn = flight_sql.connect(uri="grpc://{FE_HOST}:{fe.conf:arrow_flight_sql_port}", db_kwargs={
            adbc_driver_manager.DatabaseOptions.USERNAME.value: "user",
            adbc_driver_manager.DatabaseOptions.PASSWORD.value: "pass",
        })
cursor = conn.cursor()
```

После установки соединения возвращённый объект Cursor позволяет работать с Doris через SQL, в том числе создавать таблицы, получать метаданные, загружать данные и выполнять запросы.

### 3. Выполнение DDL и получение метаданных {#3-execute-ddl-and-query-metadata}

Чтобы создать таблицу и получить метаданные, передайте SQL в функцию `cursor.execute()`.

```Python
cursor.execute("DROP DATABASE IF EXISTS arrow_flight_sql FORCE;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("create database arrow_flight_sql;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show databases;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("use arrow_flight_sql;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("""CREATE TABLE arrow_flight_sql_test
    (
         k0 INT,
         k1 DOUBLE,
         K2 varchar(32) NULL DEFAULT "" COMMENT "",
         k3 DECIMAL(27,9) DEFAULT "0",
         k4 BIGINT NULL DEFAULT '10',
         k5 DATE,
    )
    DISTRIBUTED BY HASH(k5) BUCKETS 5
    PROPERTIES("replication_num" = "1");""")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show create table arrow_flight_sql_test;")
print(cursor.fetchallarrow().to_pandas())
```

Если `StatusResult` возвращает `0`, запрос выполнен успешно. Такой способ сообщать об успехе используется для совместимости с JDBC.

```text
  StatusResult
0            0

  StatusResult
0            0

                   Database
0         __internal_schema
1          arrow_flight_sql
..                      ...
507             udf_auth_db

[508 rows x 1 columns]

  StatusResult
0            0

  StatusResult
0            0
                   Table                                       Create Table
0  arrow_flight_sql_test  CREATE TABLE `arrow_flight_sql_test` (\n  `k0`...
```

### 4. Загрузка данных {#4-ingest-data}

Выполните `INSERT INTO`, чтобы загрузить небольшой объём тестовых данных в созданную таблицу.

```Python
cursor.execute("""INSERT INTO arrow_flight_sql_test VALUES
        ('0', 0.1, "ID", 0.0001, 9999999999, '2023-10-21'),
        ('1', 0.20, "ID_1", 1.00000001, 0, '2023-10-21'),
        ('2', 3.4, "ID_1", 3.1, 123456, '2023-10-22'),
        ('3', 4, "ID", 4, 4, '2023-10-22'),
        ('4', 122345.54321, "ID", 122345.54321, 5, '2023-10-22');""")
print(cursor.fetchallarrow().to_pandas())
```

Следующий вывод означает, что данные успешно загружены.

```text
  StatusResult
0            0
```

:::tip
Для загрузки больших объёмов данных в Doris рекомендуется выполнять Stream Load с помощью `pydoris`.
:::

### 5. Выполнение запросов {#5-execute-queries}

Выполните запросы к только что загруженной таблице. В примере показаны агрегация, сортировка и установка переменных сеанса.

```Python
cursor.execute("select * from arrow_flight_sql_test order by k0;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("set exec_mem_limit=2000;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show variables like \"%exec_mem_limit%\";")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("select k5, sum(k1), count(1), avg(k3) from arrow_flight_sql_test group by k5;")
print(cursor.fetch_df())
```

Результат

```text
   k0            k1    K2                k3          k4          k5
0   0       0.10000    ID       0.000100000  9999999999  2023-10-21
1   1       0.20000  ID_1       1.000000010           0  2023-10-21
2   2       3.40000  ID_1       3.100000000      123456  2023-10-22
3   3       4.00000    ID       4.000000000           4  2023-10-22
4   4  122345.54321    ID  122345.543210000           5  2023-10-22

[5 rows x 6 columns]

  StatusResult
0            0

    Variable_name Value Default_Value Changed
0  exec_mem_limit  2000    2147483648       1

           k5  Nullable(Float64)_1  Int64_2 Nullable(Decimal(38, 9))_3
0  2023-10-22         122352.94321        3            40784.214403333
1  2023-10-21              0.30000        2                0.500050005

[2 rows x 5 columns]
```

:::caution
Чтобы результаты запроса оставались в колоночном формате, получайте их одним из двух способов.

- `cursor.fetchallarrow()` возвращает данные в формате Arrow.
- `cursor.fetch_df()` сразу возвращает Pandas DataFrame.

Не используйте `cursor.fetchall()`. Этот метод преобразует колоночные данные обратно в построчный формат, как при использовании mysql-client. Из-за дополнительного преобразования столбцов в строки на стороне клиента чтение может оказаться даже медленнее, чем через mysql-client.
:::

### 6. Полный пример {#6-complete-example}

```Python
# Doris Arrow Flight SQL Test

# step 1, library is released on PyPI and can be easily installed.
# pip install adbc_driver_manager
# pip install adbc_driver_flightsql
import adbc_driver_manager
import adbc_driver_flightsql.dbapi as flight_sql

# step 2, create a client that interacts with the Doris Arrow Flight SQL service.
# Modify arrow_flight_sql_port in fe/conf/fe.conf to an available port, such as 8070.
# Modify arrow_flight_sql_port in be/conf/be.conf to an available port, such as 8050.
conn = flight_sql.connect(uri="grpc://{FE_HOST}:{fe.conf:arrow_flight_sql_port}", db_kwargs={
            adbc_driver_manager.DatabaseOptions.USERNAME.value: "root",
            adbc_driver_manager.DatabaseOptions.PASSWORD.value: "",
        })
cursor = conn.cursor()

# interacting with Doris via SQL using Cursor
def execute(sql):
    print("\n### execute query: ###\n " + sql)
    cursor.execute(sql)
    print("### result: ###")
    print(cursor.fetchallarrow().to_pandas())

# step3, execute DDL statements, create database/table, show stmt.
execute("DROP DATABASE IF EXISTS arrow_flight_sql FORCE;")
execute("show databases;")
execute("create database arrow_flight_sql;")
execute("show databases;")
execute("use arrow_flight_sql;")
execute("""CREATE TABLE arrow_flight_sql_test
    (
         k0 INT,
         k1 DOUBLE,
         K2 varchar(32) NULL DEFAULT "" COMMENT "",
         k3 DECIMAL(27,9) DEFAULT "0",
         k4 BIGINT NULL DEFAULT '10',
         k5 DATE,
    )
    DISTRIBUTED BY HASH(k5) BUCKETS 5
    PROPERTIES("replication_num" = "1");""")
execute("show create table arrow_flight_sql_test;")


# step4, insert into
execute("""INSERT INTO arrow_flight_sql_test VALUES
        ('0', 0.1, "ID", 0.0001, 9999999999, '2023-10-21'),
        ('1', 0.20, "ID_1", 1.00000001, 0, '2023-10-21'),
        ('2', 3.4, "ID_1", 3.1, 123456, '2023-10-22'),
        ('3', 4, "ID", 4, 4, '2023-10-22'),
        ('4', 122345.54321, "ID", 122345.54321, 5, '2023-10-22');""")


# step5, execute queries, aggregation, sort, set session variable
execute("select * from arrow_flight_sql_test order by k0;")
execute("set exec_mem_limit=2000;")
execute("show variables like \"%exec_mem_limit%\";")
execute("select k5, sum(k1), count(1), avg(k3) from arrow_flight_sql_test group by k5;")

# step6, close cursor 
cursor.close()
```

## Использование Java {#java-usage}

<!-- Knowledge type: Operation steps + Architecture selection decision -->
<!-- Applicable scenarios: Java application integration with Doris -->

В Java доступны три способа подключения. Выбор зависит от нужного формата результатов и требований к совместимости.

| Способ подключения | Формат URL | Формат результата | Когда использовать |
| ------------------ | ---------- | ----------------- | ------------------ |
| **JDBC (`jdbc:arrow-flight-sql`)** | `jdbc:arrow-flight-sql://...` | JDBC ResultSet (строки) | Последующий анализ использует **построчный формат** или нужна совместимость с BI-инструментами либо существующим кодом JDBC |
| **Flight ADBC Driver** | `grpc://...` | Arrow (колоночный формат) | Для последующего анализа нужен **Arrow / колоночный формат** и важна максимальная производительность |
| **Flight JDBC Driver (обёртка над ADBC)** | `jdbc:arrow-flight-sql://...` | Arrow (колоночный формат) | Те же требования, что и для Flight ADBC Driver, при этом в проекте нужно сохранить формат URL `jdbc:arrow-flight-sql` |

Чтобы протестировать производительность разных способов подключения, воспользуйтесь примером из [JDBC/Java Arrow Flight SQL Sample](https://github.com/apache/doris/blob/master/samples/arrow-flight-sql/java/README.md). Ожидаемые результаты описаны в [Add Arrow Flight Sql demo for Java](https://github.com/apache/doris/pull/45306). Сравнение производительности способов подключения через Arrow Flight SQL в Java и традиционного `jdbc:mysql` приведено в [GitHub Issue 25514 (Section 6.2)](https://github.com/apache/doris/issues/25514).

**Дополнительные рекомендации**

- Разбор JDBC `ResultSet` или данных Arrow занимает больше времени, чем само чтение данных. Если прирост производительности Arrow Flight SQL по сравнению с `jdbc:mysql://` невелик, сначала проверьте, не занимает ли разбор данных слишком много времени.
- При любом способе подключения JDK 17 читает данные быстрее, чем JDK 1.8.
- При очень больших объёмах данных Arrow Flight SQL использует меньше памяти, чем `jdbc:mysql://`. Если доступной памяти мало, сначала попробуйте Arrow Flight SQL.
- Помимо трёх описанных способов можно напрямую подключиться к серверу Arrow Flight с помощью `FlightClient`. Этот способ гибче и поддерживает параллельное чтение из нескольких конечных точек. Flight ADBC Driver сам создаёт подключения через `FlightClient` и проще в использовании, чем прямое обращение к `FlightClient`.

:::caution
В Java 9 и более поздних версиях добавьте в команду запуска Java аргумент `--add-opens=java.base/java.nio=ALL-UNNAMED`, чтобы открыть доступ к некоторым внутренним компонентам JDK. При отсутствии аргумента возникает одна из следующих ошибок.

- `module java.base does not "opens java.nio" to unnamed module`
- `module java.base does not "opens java.nio" to org.apache.arrow.memory.core`
- `java.lang.NoClassDefFoundError: Could not initialize class org.apache.arrow.memory.util.MemoryUtil (Internal; Prepare)`

Аргумент можно добавить двумя способами.

```shell
# Option 1: Add via command-line argument directly
$ java --add-opens=java.base/java.nio=ALL-UNNAMED -jar ...

# Option 2: Add via environment variable
$ env _JAVA_OPTIONS="--add-opens=java.base/java.nio=ALL-UNNAMED" java -jar ...
```

При отладке в IntelliJ IDEA добавьте этот аргумент в раздел `Build and run` окна `Run/Debug Configurations`, как показано на рисунке.

![arrow-flight-sql-IntelliJ](/images/db-connect/arrow-flight-sql/arrow-flight-sql-IntelliJ.png)
:::

### Вариант 1. `jdbc:arrow-flight-sql` {#option-1-jdbcarrow-flight-sql}

Драйвер JDBC с открытым исходным кодом для протокола Arrow Flight SQL совместим со стандартным API JDBC. Он позволяет большинству BI-инструментов подключаться к Doris через JDBC и поддерживает высокоскоростную передачу данных Apache Arrow. Драйвер используется так же, как JDBC-драйвер MySQL. Достаточно заменить протокол `jdbc:mysql` в URL подключения на `jdbc:arrow-flight-sql`. Результаты запросов по-прежнему возвращаются в структуре JDBC `ResultSet`.

Зависимости в POM

```xml
<properties>
    <arrow.version>17.0.0</arrow.version>
</properties>
<dependencies>
    <dependency>
        <groupId>org.apache.arrow</groupId>
        <artifactId>flight-sql-jdbc-core</artifactId>
        <version>${arrow.version}</version>
    </dependency>
</dependencies>
```

Пример кода подключения

```Java
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

Class.forName("org.apache.arrow.driver.jdbc.ArrowFlightJdbcDriver");
String DB_URL = "jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}?useServerPrepStmts=false"
        + "&cachePrepStmts=true&useSSL=false&useEncryption=false";
String USER = "root";
String PASS = "";

Connection conn = DriverManager.getConnection(DB_URL, USER, PASS);
Statement stmt = conn.createStatement();
ResultSet resultSet = stmt.executeQuery("select * from information_schema.tables;");
while (resultSet.next()) {
    System.out.println(resultSet.toString());
}

resultSet.close();
stmt.close();
conn.close();
```

### Вариант 2. Flight ADBC Driver / Flight JDBC Driver {#option-2-flight-adbc-driver--flight-jdbc-driver}

В Java также можно создать драйвер, который читает данные напрямую из Doris и возвращает их в формате Arrow. Следующие примеры показывают, как подключиться к серверу Arrow Flight в Doris через драйвер ADBC и драйвер JDBC с обёрткой над ADBC.

Зависимости в POM

```xml
<properties>
    <adbc.version>0.15.0</adbc.version>
</properties>

<dependencies>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-jdbc</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-core</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-manager</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-sql</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-flight-sql</artifactId>
        <version>${adbc.version}</version>
    </dependency>
</dependencies>
```

#### Flight ADBC Driver {#flight-adbc-driver}

Пример кода подключения

```Java
// 1. new driver
final BufferAllocator allocator = new RootAllocator();
FlightSqlDriver driver = new FlightSqlDriver(allocator);
Map<String, Object> parameters = new HashMap<>();
AdbcDriver.PARAM_URI.set(parameters, Location.forGrpcInsecure("{FE_HOST}", {fe.conf:arrow_flight_sql_port}).getUri().toString());
AdbcDriver.PARAM_USERNAME.set(parameters, "root");
AdbcDriver.PARAM_PASSWORD.set(parameters, "");
AdbcDatabase adbcDatabase = driver.open(parameters);

// 2. new connection
AdbcConnection connection = adbcDatabase.connect();
AdbcStatement stmt = connection.createStatement();

// 3. execute query
stmt.setSqlQuery("select * from information_schema.tables;");
QueryResult queryResult = stmt.executeQuery();
ArrowReader reader = queryResult.getReader();

// 4. load result
List<String> result = new ArrayList<>();
while (reader.loadNextBatch()) {
    VectorSchemaRoot root = reader.getVectorSchemaRoot();
    String tsvString = root.contentToTSVString();
    result.add(tsvString);
}
System.out.printf("batchs %d\n", result.size());

// 5. close
reader.close();
queryResult.close();
stmt.close();
connection.close();
```

#### Flight JDBC Driver (обёртка над ADBC) {#flight-jdbc-driver-adbc-wrapper}

Пример кода подключения

```Java
final Map<String, Object> parameters = new HashMap<>();
AdbcDriver.PARAM_URI.set(
        parameters,"jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}?useServerPrepStmts=false&cachePrepStmts=true&useSSL=false&useEncryption=false");
AdbcDriver.PARAM_USERNAME.set(parameters, "root");
AdbcDriver.PARAM_PASSWORD.set(parameters, "");
try (
        BufferAllocator allocator = new RootAllocator();
        AdbcDatabase db = new JdbcDriver(allocator).open(parameters);
        AdbcConnection connection = db.connect();
        AdbcStatement stmt = connection.createStatement()
) {
    stmt.setSqlQuery("select * from information_schema.tables;");
    AdbcStatement.QueryResult queryResult = stmt.executeQuery();
    ArrowReader reader = queryResult.getReader();
    List<String> result = new ArrayList<>();
    while (reader.loadNextBatch()) {
        VectorSchemaRoot root = reader.getVectorSchemaRoot();
        String tsvString = root.contentToTSVString();
        result.add(tsvString);
    }
    long etime = System.currentTimeMillis();
    System.out.printf("batchs %d\n", result.size());

    reader.close();
    queryResult.close();
    stmt.close();
}  catch (Exception e) {
    e.printStackTrace();
}
```

## Сопоставление типов {#type-mapping}

<!-- Knowledge type: Behavior description -->
<!-- Applicable scenarios: Parsing Arrow results on the client -->

:::caution Изменение поведения (4.1.4)

Начиная с версии 4.1.4 Arrow Flight SQL возвращает значения `DATETIME` / `DATETIMEV2` в виде **временных меток Arrow без часового пояса**. Для `TIMESTAMPTZ` по-прежнему возвращаются временные метки с часовым поясом.

До версии 4.1.4 для `DATETIME` указывалось наличие часового пояса, поэтому при разборе значения в своём локальном часовом поясе клиент применял дополнительное смещение. После обновления интерпретируйте значения столбцов `DATETIME` как локальное время без привязки к часовому поясу.

В этой же версии исправлены метаданные типов.

- В метаданных, которые возвращает `GetTables`, тип Arrow для `DATEV2` изменён с `Date(MILLISECOND)` на `Date(DAY)`.
- Для `ARRAY` / `MAP` / `STRUCT` метаданные теперь содержат фактические типы дочерних полей вместо типов-заполнителей.

:::

## Интеграция со сторонними компонентами {#integration-with-third-party-components}

<!-- Knowledge type: Integration solution -->
<!-- Applicable scenarios: BI tool / Spark / Flink integration -->

### BI-инструменты (DBeaver и другие) {#bi-tools-dbeaver-and-others}

Начиная с Doris v2.1.8 BI-инструменты, например DBeaver, могут подключаться к Doris по протоколу `arrow-flight-sql`. Настройка описана в следующих руководствах.

- [How to use JDBC driver with DBeaver client](https://www.dremio.com/blog/jdbc-driver-for-arrow-flight-sql/#h-how-to-use-jdbc-driver-with-dbeaver-client)
- [Dremio Sonar - Client Applications: DBeaver](https://docs.dremio.com/current/sonar/client-applications/clients/dbeaver/?_gl=1*1epgwh0*_gcl_au*MjUyNjE1ODM0LjE3MzQwMDExNDg)

### Spark и Flink {#spark-and-flink}

Проект Arrow Flight официально не планирует поддерживать Spark и Flink (см. [GitHub Issue](https://github.com/apache/arrow-adbc/issues/1490)). При этом начиная с версии 24.0.0 следующие коннекторы поддерживают доступ к Doris через Arrow Flight SQL. Ожидается, что скорость чтения вырастет в несколько раз.

- [Doris Spark Connector](https://github.com/apache/doris-spark-connector)
- [Doris Flink Connector](https://github.com/apache/doris-flink-connector)

Сообщество ранее использовало [Spark-Flight-Connector](https://github.com/qwshen/spark-flight-connector) как ориентир при тестировании подключения к Doris из Spark через `FlightClient`. Тестирование дало следующие результаты.

- Преобразование между Arrow и блоками Doris выполняется в 10 раз быстрее, чем преобразование между CSV и блоками Doris.
- Arrow лучше поддерживает сложные типы, такие как Map и Array.
- Данные Arrow хорошо сжимаются, что сокращает объём сетевого трафика при передаче.

В реализации Arrow Flight в Doris пока нет параллельного чтения с нескольких узлов. Перед отправкой результаты запроса по-прежнему собираются на одном узле BE. При простом массовом экспорте данных производительность может быть ниже, чем у Doris Spark Connector, который поддерживает параллельное чтение на уровне таблетов.

Если вы хотите самостоятельно реализовать подключение к Doris из Spark через Arrow Flight SQL, воспользуйтесь следующими проектами с открытым исходным кодом.

- [Spark-Flight-Connector](https://github.com/qwshen/spark-flight-connector)
- [Dremio-Flight-Connector](https://github.com/dremio-hub/dremio-flight-connector)

## Расширенная настройка {#advanced-configuration}

<!-- Knowledge type: Configuration parameters + Deployment solution -->
<!-- Applicable scenarios: Performance tuning / Complex deployment topologies -->

### Параллельный возврат результатов с нескольких узлов BE {#multi-be-parallel-result-return}

По умолчанию Doris собирает результаты запроса со всех узлов BE на одном узле BE. Способ получения результата зависит от протокола.

- Для **запроса по MySQL/JDBC** FE запрашивает результат на узле BE, который его собрал.
- Для **запроса по Arrow Flight SQL** FE формирует конечную точку из IP-адреса и порта этого узла BE и передаёт её клиенту ADBC. Затем клиент ADBC запрашивает данные по этой конечной точке.

#### Сценарий 1. Простой SELECT для чтения данных (без Join, Sort и оконных функций) {#scenario-1-pure-select-pull-no-joinsortwindow-functions}

Если запрос представляет собой простой SELECT, который читает данные из Doris без операций, вызывающих перераспределение данных, таких как Join, Sort или оконные функции, запрос можно разбить на уровне таблетов. Коннектор Doris для Spark/Flink использует этот подход для параллельного чтения в два этапа.

1. Выполните `EXPLAIN SQL`. План запроса, который возвращает FE, содержит в ScanOperator полный список идентификаторов таблетов.
2. По этому списку идентификаторов разбейте исходный SQL на несколько операторов SQL. Каждый оператор считывает только часть таблетов, как в следующем примере.

    ```sql
    SELECT * FROM t1 TABLET(10001,10002) limit 1000;
    ```

    Полученные операторы SQL можно выполнять параллельно. Подробности см. в [Support select table sample](https://github.com/apache/doris/pull/10170).

#### Сценарий 2. Запросы с агрегацией на внешнем уровне {#scenario-2-queries-with-aggregation-at-the-outermost-layer}

Для запроса вида `select k1, sum(k2) from xxx group by k1` начиная с Doris v3.0.4 можно применить следующую настройку, чтобы каждый узел BE возвращал свой результат независимо.

```sql
set enable_parallel_result_sink=true;
```

Получив от FE список конечных точек, клиент ADBC параллельно считывает результаты с нескольких узлов BE. Подробности реализации см. в [support parallel result sink](https://github.com/apache/doris/pull/36053).

:::caution
Если результат агрегации невелик, его возврат с нескольких узлов BE увеличивает нагрузку на RPC.
:::

Теоретически параллельный возврат результатов с отдельных узлов BE возможен для всех запросов, кроме запросов с сортировкой на внешнем уровне. Такая возможность пока не реализована.

### Общий внешний IP-адрес для нескольких узлов BE {#multiple-bes-sharing-the-same-external-access-ip}

В одной из схем развёртывания узел FE доступен извне, а все узлы BE доступны только внутри кластера.

- При подключении к Doris через MySQL Client или JDBC запросы выполняются, поскольку результаты возвращает FE.
- При подключении к Doris через Arrow Flight SQL выполнить запрос не удаётся, поскольку клиенту ADBC для чтения результатов нужен прямой доступ к узлам BE.

В производственной среде открывать доступ к узлам BE извне кластера обычно неудобно. Перед всеми узлами BE можно разместить обратный прокси-сервер, например Nginx. Тогда Nginx будет направлять внешние подключения на случайно выбранный узел BE. По умолчанию результаты запроса Arrow Flight SQL также хранятся на случайно выбранном узле BE. Если Nginx направит подключение на другой узел, данные будут дополнительно перенаправлены между узлами BE.

Начиная с Doris v2.1.8 в параметрах `public_host` и `arrow_flight_sql_proxy_port` файла `be.conf` на всех узлах BE можно указать общий внешний IP-адрес и порт. При такой настройке результаты запроса корректно перенаправляются и возвращаются клиенту ADBC.

```conf
public_host={nginx ip}
arrow_flight_sql_proxy_port={nginx port}
```

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Error diagnosis / Compatibility issues -->

### 1. Ошибка `i/o timeout` {#1-error-io-timeout}

**Вопрос.** Полное сообщение об ошибке — `connection error: desc = "transport: Error while dialing: dial tcp <ip:arrow_flight_port>: i/o timeout"`.

**Ответ.** Есть два варианта диагностики. Выберите подходящий в зависимости от того, какому узлу соответствует `<ip:arrow_flight_port>` в сообщении об ошибке.

**Случай 1. `<ip:arrow_flight_port>` — IP-адрес и `arrow_flight_port` узла FE**

1. Проверьте, успешно ли запустился сервер Arrow Flight на узле FE. Строка `Arrow Flight SQL service is started` в журнале `fe/log/fe.log` подтверждает успешный запуск.
2. Если сервер Arrow Flight на FE запустился, проверьте, доступен ли этот IP-адрес с клиентской машины с помощью `ping`. Если адрес недоступен, настройте для узла FE IP-адрес, доступный извне, и повторно разверните кластер.

**Случай 2. `<ip:arrow_flight_port>` — IP-адрес и `arrow_flight_port` узла BE**

1. Проверьте, успешно ли запустился сервер Arrow Flight на узле BE. Строка `Arrow Flight Service bind to host` в журнале `be/log/be.INFO` подтверждает успешный запуск.
2. Если сервер Arrow Flight на BE запустился, проверьте, доступен ли этот IP-адрес с клиентской машины с помощью `ping`.

Если известно, что узел BE находится во внутренней сети кластера, воспользуйтесь одним из двух способов.

- Настройте доступный извне IP-адрес для каждого узла BE. Начиная с Doris v2.1.8 укажите этот IP-адрес в параметре `public_host` файла `be.conf` на соответствующем узле BE. Аналогично задайте `public_host` для всех узлов BE, указав для каждого адрес, доступный клиенту.
- Чтобы разместить обратный прокси-сервер перед всеми узлами BE, следуйте разделу [Multiple BEs sharing the same external access IP](#multiple-bes-sharing-the-same-external-access-ip).

Если вы не уверены, что узел BE доступен только во внутренней сети, выполните следующие проверки.

1. На машине узла BE выполните `ifconfig`, чтобы получить все IP-адреса. Один из них должен совпадать с IP-адресом в `<ip:arrow_flight_port>` и с IP-адресом в выводе `show backends`.
2. С помощью `ping` по очереди проверьте все остальные IP-адреса, которые вернула команда `ifconfig`.
3. Если клиенту доступен какой-либо из адресов, укажите этот адрес в `public_host`. Если клиенту недоступны все адреса, узел BE доступен только во внутренней сети.

### 2. Ошибка `module java.base does not "opens java.nio"...` при подключении к Arrow Flight SQL через JDBC или Java {#2-error-module-javabase-does-not-opens-javanio-when-connecting-to-arrow-flight-sql-with-jdbc-or-java}

**Вопрос.** Полное сообщение может быть одним из следующих.

- `module java.base does not "opens java.nio" to unnamed module`
- `module java.base does not "opens java.nio" to org.apache.arrow.memory.core`
- `java.lang.NoClassDefFoundError: Could not initialize class org.apache.arrow.memory.util.MemoryUtil (Internal; Prepare)`

**Ответ.** Выполните следующие действия.

1. Проверьте, содержит ли `JAVA_OPTS_FOR_JDK_17` в `fe/conf/fe.conf` аргумент `--add-opens=java.base/java.nio=ALL-UNNAMED`. Если аргумента нет, добавьте его.
2. Следуя указаниям в разделе [Java usage](#java-usage), добавьте `--add-opens=java.base/java.nio=ALL-UNNAMED` в команду запуска Java.
3. При отладке в IntelliJ IDEA добавьте `--add-opens=java.base/java.nio=ALL-UNNAMED` в раздел `Build and run` окна `Run/Debug Configurations`.

### 3. Ошибка `arrow flight schema timeout` в средах ARM {#3-error-arrow-flight-schema-timeout-in-arm-environments}

**Вопрос.** Полное сообщение об ошибке — `get flight info statement failed, arrow flight schema timeout, TimeoutException: Waited 5000 milliseconds for io.grpc.stub.Client`.

**Ответ.** Если версия ядра Linux <= 4.19.90, обновите ядро до версии 4.19.279 или новее либо пересоберите Doris BE в среде со старой версией ядра Linux. Порядок сборки описан в документе `docs/dev/install/source-install/compilation-arm`.

**Причина.** У старых ядер Linux есть проблемы совместимости с Arrow. Вызов `cpp: arrow::RecordBatch::MakeEmpty()` зависает при создании Arrow Record Batch. Из-за этого сервер Arrow Flight на BE не отвечает на RPC-запрос от FE в течение 5000ms, и FE возвращает клиенту ошибку тайм-аута RPC. При чтении данных из Doris Spark и Flink также преобразуют результаты запросов в Arrow Record Batch перед возвратом, поэтому в них возникает та же проблема.

В KylinV10 SP2 и SP3 максимальная доступная версия ядра Linux — `4.19.90-24.4.v2101.ky10.aarch64`. Единственный вариант — пересобрать Doris BE на KylinV10. Если после сборки с новым `ldb_toolchain` проблема сохраняется, попробуйте собрать Doris BE с более старым `ldb_toolchain v0.17`. Если в вашей среде ARM нет доступа к интернету, у Huawei Cloud доступна среда ARM + KylinV10, а у Alibaba Cloud — x86 + KylinV10.

<a id="5-how-to-change-the-per-batch-read-size-for-jdbcarrow-flight-sql"></a>

### 4. Как изменить размер пакета при чтении через `jdbc:arrow-flight-sql` {#4-how-to-change-the-per-batch-read-size-for-jdbcarrow-flight-sql}

**Вопрос.** В некоторых сценариях для повышения производительности требуется изменить размер пакета.

**Ответ.** Измените `setTargetBatchSize` в методе `makeJdbcConfig` класса `org.apache.arrow.adbc.driver.jdbc.JdbcArrowReader` (значение по умолчанию — `1024`). Затем сохраните изменённый файл в локальном каталоге по тому же пути, чтобы он использовался вместо исходного и изменение вступило в силу.

<a id="6-adbc-v010-does-not-support-parallel-reads"></a>

### 5. Отсутствие поддержки параллельного чтения в ADBC v0.10 {#5-adbc-v010-does-not-support-parallel-reads}

**Вопрос.** Поддерживают ли JDBC и драйвер ADBC/JDBC для Java в ADBC v0.10 параллельное чтение?

**Ответ.** Нет, метод `stmt.executePartitioned()` не реализован. Единственный вариант — использовать FlightClient напрямую и реализовать параллельное чтение из нескольких конечных точек. Последовательность вызовов показана ниже.

```text
sqlClient = new FlightSqlClient
execute   = sqlClient.execute(sql)
endpoints = execute.getEndpoints()
for (FlightEndpoint endpoint : endpoints) { ... }
```

Кроме того, в ADBC v0.10 в качестве `AdbcStatement` по умолчанию фактически используется `JdbcStatement`. После `executeQuery` построчный JDBC `ResultSet` преобразуется обратно в колоночный формат Arrow. Ожидается, что в ADBC 1.0.0 функциональность ADBC для Java будет полнее. Подробности см. в [GitHub Issue](https://github.com/apache/arrow-adbc/issues/1490).

<a id="7-specifying-database-name-in-the-url"></a>

### 6. Указание имени базы данных в URL {#6-specifying-database-name-in-the-url}

**Вопрос.** Можно ли указать имя базы данных в URL?

**Ответ.** В Arrow v15.0 коннектор Arrow JDBC не поддерживает указание имени базы данных в URL. Например, указание базы данных `test` в `jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}/test?useServerPrepStmts=false` не даёт эффекта. Выполните SQL-команду `use database` вручную. Arrow v18.0 поддерживает указание имени базы данных в URL, но на практике всё ещё встречаются ошибки.

<a id="8-python-adbc-prints-a-cannot-disable-autocommit-warning"></a>

### 7. ADBC для Python выводит предупреждение `Cannot disable autocommit` {#7-python-adbc-prints-a-cannot-disable-autocommit-warning}

**Вопрос.** Полный текст предупреждения — `Warning: Cannot disable autocommit; conn will not be DB-API 2.0 compliant`.

**Ответ.** При работе с Python это предупреждение можно игнорировать. Оно связано с проблемой в клиенте ADBC для Python и не влияет на выполнение запросов.

<a id="9-python-error-grpc-received-message-larger-than-max"></a>

### 8. Ошибка `grpc: received message larger than max` в Python {#8-python-error-grpc-received-message-larger-than-max}

**Вопрос.** Полное сообщение об ошибке — `grpc: received message larger than max (20748753 vs. 16777216)`.

**Ответ.** Следуя указаниям в [Python: grpc: received message larger than max #2078](https://github.com/apache/arrow-adbc/issues/2078), добавьте `adbc_driver_flightsql.DatabaseOptions.WITH_MAX_MSG_SIZE.value` в параметры базы данных.

<a id="10-error-invalid-bearer-token"></a>

### 9. Ошибка `invalid bearer token` {#9-error-invalid-bearer-token}

**Вопрос.** Клиент сообщает об ошибке `invalid bearer token`.

**Ответ.** Можно выполнить следующие действия.

1. Измените максимальное число подключений для текущего пользователя.

    ```sql
    SET PROPERTY FOR 'root' 'max_user_connections' = '10000';
    ```

2. Добавьте следующие два параметра в `fe.conf` и перезапустите FE.

    ```conf
    qe_max_connection=30000
    arrow_flight_token_cache_size=8000
    ```

**Причина — хранение долгоживущих соединений**

Соединение между клиентом ADBC и сервером Arrow Flight является долгоживущим. Серверу нужно хранить в кэше токен аутентификации, соединение и сеанс. После завершения отдельного запроса созданное соединение остаётся открытым. Чтобы ресурсы освободились, клиент должен отправить запрос `close()`. На практике клиент часто не отправляет `close()`, поэтому токен аутентификации, соединение и сеанс долго остаются на сервере. По умолчанию их срок действия истекает через 3 дня. Если число подключений превышает предел `arrow_flight_token_cache_size`, записи вытесняются по алгоритму LRU.

**Причина — слишком низкий лимит подключений по умолчанию**

Начиная с Doris v2.1.8 для подключений Arrow Flight и MySQL/JDBC действуют общие лимиты.

- Общее число подключений всех пользователей к FE задаёт `qe_max_connection`. Значение по умолчанию — `1024`.
- Число подключений на пользователя задаёт `max_user_connections` в `UserProperty`. Значение по умолчанию — `100`.

Arrow Flight SQL часто заменяет JDBC в существующих сценариях, где соединения JDBC освобождаются сразу после завершения запроса. Для Arrow Flight SQL лимиты подключений Doris по умолчанию слишком низкие. Число подключений часто превышает `arrow_flight_token_cache_size`, и из кэша вытесняются соединения, которые ещё используются.

<a id="11-reading-datetime-type-via-jdbc-or-java-returns-a-timestamp"></a>

### 10. При чтении Datetime через JDBC или Java возвращается временная метка {#10-reading-datetime-type-via-jdbc-or-java-returns-a-timestamp}

**Вопрос.** При чтении значения типа Datetime через JDBC или Java с подключением к Arrow Flight SQL возвращается временная метка, например `1740993808`, вместо форматированного времени, например `2025-03-03 17:23:28Z`.

**Ответ.** При чтении Datetime через JDBC или Java с подключением к Arrow Flight SQL преобразуйте временную метку самостоятельно. См. [Add java parsing datetime type in arrow flight sql sample #48578](https://github.com/apache/doris/pull/48578). При чтении Datetime через Arrow Flight SQL в Python возвращается `2025-03-03 17:23:28Z`, а через JDBC или Java — `1740993808`.

<a id="12-jdbc-or-java-jdbc-client-error-when-reading-array-nested-types"></a>

### 11. Ошибка JDBC или клиента JDBC для Java при чтении вложенных типов Array {#11-jdbc-or-java-jdbc-client-error-when-reading-array-nested-types}

**Вопрос.** Полное сообщение об ошибке — `Configuration does not provide a mapping for array column 2`.

**Ответ.** Рекомендуется перейти на клиент ADBC для Java, воспользовавшись примером [`sample/arrow-flight-sql`](https://github.com/apache/doris/blob/master/samples/arrow-flight-sql/java/src/main/java/doris/arrowflight/demo/FlightAdbcDriver.java).

Клиенты ADBC для Python и Java, а также JDBC DriverManager в Java читают вложенные типы Array без ошибок. Проблема возникает только при подключении к Arrow Flight SQL через JDBC или клиент JDBC для Java. Arrow Flight JDBC разрабатывает сторонний поставщик баз данных Dremio. У этого драйвера более ограниченная совместимость. С ним и раньше обнаруживались проблемы совместимости, поэтому предпочтителен клиент ADBC для Java.
