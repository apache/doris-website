---
{
    "title": "JDBC Catalog для MySQL",
    "language": "ru",
    "description": "JDBC Catalog в Doris позволяет подключаться к базам данных MySQL через стандартный интерфейс JDBC."
}
---

JDBC Catalog в Doris позволяет подключаться к базам данных MySQL через стандартный интерфейс JDBC. В этом документе описано, как настроить такие подключения.

Общие сведения см. в разделе [Обзор JDBC Catalog](./jdbc-catalog-overview.md).

## Требования {#usage-notes}

Для подключения к базе данных MySQL действуют следующие требования.

* MySQL версии 5.7, 8.0 или новее.

* Драйвер JDBC для MySQL из [репозитория Maven](https://mvnrepository.com/artifact/com.mysql/mysql-connector-j). Рекомендуется использовать MySQL Connector/J версии 8.0.31 или новее.

* Сетевой доступ к серверу MySQL с каждого узла FE и BE кластера Doris. По умолчанию используется порт 3306.

## Подключение к MySQL {#connecting-to-mysql}

```sql
CREATE CATALOG mysql_catalog PROPERTIES (
    'type' = 'jdbc',
    'user' = 'username',
    'password' = 'pwd',
    'jdbc_url' = 'jdbc:mysql://host:3306',
    'driver_url' = 'mysql-connector-j-8.3.0.jar',
    'driver_class' = 'com.mysql.cj.jdbc.Driver'
);
```

В `jdbc_url` задаются адрес подключения и параметры, которые передаются драйверу JDBC для MySQL. Список поддерживаемых параметров URL приведён в [руководстве разработчика MySQL](https://dev.mysql.com/doc/connector-j/en/connector-j-reference-configuration-properties.html).

### Безопасность подключения {#connection-security}

Если на источнике данных настроен TLS и установлен сертификат от общедоверенного центра сертификации, TLS между кластером и источником данных можно включить, добавив параметры к строке подключения JDBC в свойстве `jdbc_url`.

Например, в `MySQL Connector/J 8.0` режим TLS задаётся параметром `sslMode`. При значении PREFERRED, заданном по умолчанию, драйвер использует TLS, если он включён на сервере. При значении REQUIRED подключение завершится ошибкой, если установить защищённое соединение не удастся.

Пример настройки параметра sslMode в `jdbc_url`.

```sql
'jdbc_url' = 'jdbc:mysql://host:3306/?sslMode=REQUIRED'
```

Подробнее о параметрах TLS см. в [документации MySQL JDBC по безопасности](https://dev.mysql.com/doc/connector-j/en/connector-j-connp-props-security.html#cj-conn-prop_sslMode).

## Сопоставление иерархий {#hierarchical-mapping}

Каждой базе данных MySQL соответствует база данных в Doris. Таблицы в базе данных Doris соответствуют таблицам в той же базе данных MySQL.

| Doris | MySQL |
| ----- | ----- |
| Catalog | Сервер MySQL |
| База данных | База данных |
| Таблица | Таблица |

## Сопоставление типов столбцов {#column-type-mapping}

| Тип MySQL | Тип Doris | Примечание |
| --------- | --------- | ---------- |
| boolean | tinyint | |
| tinyint | tinyint | |
| smallint | smallint | |
| mediumint | int | |
| int | int | |
| bigint | bigint | |
| unsigned tinyint | smallint | Doris не поддерживает беззнаковые типы данных, поэтому сопоставляет их с типами с более широким диапазоном значений. |
| unsigned mediumint | int | То же правило. |
| unsigned int | bigint | То же правило. |
| unsigned bigint | largeint | То же правило. |
| float | float | |
| double | double | |
| decimal(P, S) | decimal(P, S) | |
| unsigned decimal(P, S) | decimal(P + 1, S) / string | Если точность превышает предел, поддерживаемый Doris, используется String. При таком сопоставлении поддерживаются только запросы на чтение из MySQL. |
| date | date | |
| timestamp(S) | TIMESTAMPTZ(S) | Начиная с версии 4.1.5 этот тип всегда сопоставляется с `TIMESTAMPTZ(S)`. Свойство `enable.mapping.timestamp_tz` сохранено для совместимости. Значение `false` больше не восстанавливает сопоставление с `DATETIME`. Точность ограничена 6 знаками, остальные знаки отбрасываются. В более ранних версиях это свойство позволяет выбрать прежнее сопоставление. |
| datetime(S) | datetime(S) | |
| year | smallint | Doris не поддерживает тип year и сопоставляет его с smallint. |
| time | string | Doris не поддерживает тип time и сопоставляет его со string. |
| char | char | |
| varchar | varchar | |
| json | string | Для баланса между скоростью чтения и скоростью вычислений Doris сопоставляет тип json с типом string. |
| set | string | |
| enum | string | |
| bit | boolean / string | Doris не поддерживает тип bit. Тип bit(1) сопоставляется с boolean, а во всех остальных случаях используется string. |
| tinytext, text, mediumtext, longtext | string | |
| blob, mediumblob, longblob, tinyblob, binary, varbinary | VARBINARY | Начиная с версии 4.1.5 эти типы всегда сопоставляются с `VARBINARY`. Свойство `enable.mapping.varbinary` сохранено для совместимости. Значение `false` больше не восстанавливает сопоставление с `STRING`. В более ранних версиях это свойство позволяет выбрать прежнее сопоставление. |
| Собственный тип `UUID` MariaDB, тип `UUID` удалённого Doris | UUID | Поддерживается в версии для разработки. Doris распознаёт UUID по имени собственного типа, без анализа значений CHAR/BINARY. Элементы UUID в массивах ARRAY удалённого Doris сопоставляются рекурсивно. |
| Прочие типы | UNSUPPORTED | |

### Источники UUID {#uuid-sources}

В MySQL отсутствует собственный тип столбцов UUID. Для столбцов CHAR с текстовым представлением UUID и столбцов BINARY(16) действуют прежние правила сопоставления. Версия Doris для разработки также распознаёт метаданные собственного типа UUID в MariaDB и в удалённом Doris, к которому этот Catalog подключается по протоколу MySQL.

Для работы с собственным типом UUID в MariaDB (версия сервера 10.7 или новее) используйте MariaDB Connector/J с параметром `uuidAsString=false`. Сочетание MariaDB 10.11 и Connector/J 3.5.8 (`org.mariadb.jdbc.Driver`) прошло регрессионное тестирование. В MariaDB 10.4 собственного типа UUID ещё нет. Установите драйвер в каталог драйверов JDBC Doris, которым управляет администратор, и создайте Catalog, указав адрес сервера и учётные данные.

```sql
CREATE CATALOG mariadb_uuid PROPERTIES (
    'type' = 'jdbc',
    'jdbc_url' = 'jdbc:mariadb://mariadb.example.com:3306/uuid_demo?uuidAsString=false',
    'user' = '<user>',
    'password' = '<password>',
    'driver_url' = 'mariadb-java-client-3.5.8.jar',
    'driver_class' = 'org.mariadb.jdbc.Driver'
);
```

Команда `DESC` для существующего столбца собственного типа UUID в источнике показывает тип Doris `uuid`. При чтении возвращается каноническое строковое представление UUID или SQL NULL. При записи скалярных значений UUID драйвер привязывает к параметрам каноническое строковое представление или SQL NULL. При чтении ARRAY из удалённого Doris элементы UUID сохраняются рекурсивно, в том числе во вложенных массивах. Значения NULL также сохраняются. Это сопоставление не добавляет универсальной поддержки записи массивов через JDBC.

Правила сортировки UUID и набор допустимых значений в MariaDB отличаются от Doris. Поэтому условия по диапазонам UUID и сравнения с литералами, которые MariaDB не может представить, вычисляются в Doris. Приведения скалярного UUID к другому типу, например `CAST(u AS STRING)`, также выполняются локально, чтобы операция приведения сохранялась при фильтрации. Эти ограничения применяются ко всем подключениям по протоколу MySQL, в том числе к удалённому Doris. Если часть фильтров выполняется локально, LIMIT не передаётся источнику, поэтому число передаваемых строк может вырасти. См. [рекомендации по обновлению при использовании UUID во внешних Catalog](../../sql-manual/basic-element/sql-data-types/uuid.md#external-catalogs-and-upgrades).

## Приложение {#appendix}

### Часовые пояса {#time-zone-issues}

При доступе к данным через JDBC Catalog компонент JNI на узле BE использует часовой пояс JVM. По умолчанию JVM использует часовой пояс машины, на которой развёрнут BE. От этого зависит преобразование часовых поясов при чтении данных через JDBC. Для согласованности настроек рекомендуется в файле `be.conf` задать в `JAVA_OPTS` часовой пояс JVM, совпадающий со значением переменной сеанса Doris `time_zone`.

При чтении из MySQL данных типа timestamp добавьте в URL JDBC параметры `connectionTimeZone=LOCAL` и `forceConnectionTimeZoneToSession=true`. Эти параметры поддерживаются в MySQL Connector/J версии 8 и новее. С ними данные читаются в часовом поясе JVM узла BE Doris независимо от часового пояса сервера MySQL.

## Распространённые проблемы {#common-issues}

### Устранение ошибок подключения {#connection-exception-troubleshooting}

* Communications link failure The last packet successfully received from the server was 7 milliseconds ago.

  * Возможные причины

      * Проблемы с сетью

          * Нестабильное сетевое соединение или его разрыв.

          * Высокая задержка сети между клиентом и сервером.

      * Настройки сервера MySQL

          * Сервер MySQL может закрывать соединение по истечении времени ожидания, заданного параметром `wait_timeout` или `interactive_timeout`.

      * Настройки межсетевого экрана

          * Правила межсетевого экрана могут блокировать обмен данными между клиентом и сервером.

      * Настройки пула соединений

          * Из-за значения `connection_pool_max_life_time` пул может закрыть или заменить соединение либо не успеть поддержать его активность.

      * Нехватка ресурсов сервера

          * Серверу MySQL может не хватать ресурсов для обработки запросов на новые соединения.

      * Настройки клиента

          * Драйвер JDBC на клиенте может быть настроен неверно. Например, параметр `autoReconnect` отсутствует или задан неверно.

  * Устранение проблемы

      * Проверьте сетевое соединение

          * Убедитесь, что соединение между клиентом и сервером стабильно и задержка сети невелика.

      * Проверьте настройки сервера MySQL

          * Проверьте значения параметров `wait_timeout` и `interactive_timeout` на сервере MySQL и при необходимости скорректируйте их.

      * Проверьте настройки межсетевого экрана

          * Убедитесь, что правила межсетевого экрана разрешают обмен данными между клиентом и сервером.

      * Скорректируйте настройки пула соединений

          * Задайте параметр `connection_pool_max_life_time` так, чтобы он был меньше каждого из значений `wait_timeout` и `interactive_timeout` в MySQL, но больше максимального времени выполнения SQL-запроса.

      * Следите за ресурсами сервера

          * Следите за использованием ресурсов сервера MySQL, чтобы их хватало для обработки запросов на подключение.

      * Проверьте настройки клиента

          * Убедитесь, что параметры драйвера JDBC заданы правильно. Например, `autoReconnect=true` позволяет автоматически восстановить соединение после разрыва.

* java.io.EOFException MESSAGE: Can not read response from server. Expected to read 819 bytes, read 686 bytes before connection was unexpectedly lost.

  * Причина. MySQL принудительно закрыл соединение или аварийно завершил работу.

  * Проверьте, настроено ли в MySQL принудительное закрытие соединений и не вызвал ли ресурсоёмкий запрос сбой MySQL.

### Другие проблемы {#other-issues}

1. Искажение эмодзи при чтении из MySQL и записи в MySQL

   Когда Doris выполняет запросы к MySQL, кодировке utf8 по умолчанию в MySQL соответствует utf8mb3. Эта кодировка не позволяет представить эмодзи, для которых требуется 4-байтовая кодировка. Чтобы включить поддержку 4-байтовых символов, измените кодировку MySQL на utf8mb4.

   Ниже приведён пример изменения глобальных настроек.

   ```text
   Modify the my.ini file in the mysql directory (for Linux systems, it is the my.cnf file in the etc directory)
   [client]
   default-character-set=utf8mb4

   [mysql]
   Set mysql default character set
   default-character-set=utf8mb4

   [mysqld]
   Set mysql character set server
   character-set-server=utf8mb4
   collation-server=utf8mb4_unicode_ci
   init_connect='SET NAMES utf8mb4

   Modify the type of the corresponding table and column
   ALTER TABLE table_name MODIFY colum_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ALTER TABLE table_name CHARSET=utf8mb4;
   SET NAMES utf8mb4
   ```

2. Исключение при чтении значений DATE/DATETIME из MySQL

   ```text
   ERROR 1105 (HY000): errCode = 2, detailMessage = (10.16.10.6)[INTERNAL_ERROR]UdfRuntimeException: get next block failed: 
   CAUSED BY: SQLException: Zero date value prohibited
   CAUSED BY: DataReadException: Zero date value prohibited
   ```

   По умолчанию драйвер JDBC выдаёт исключение при недопустимом значении DATE/DATETIME. Это поведение задаётся параметром URL `zeroDateTimeBehavior`. Поддерживаются значения `exception`, `convertToNull` и `round`. В первом случае драйвер выдаёт исключение, во втором возвращает `NULL`, а в третьем возвращает `"0001-01-01 00:00:00"`.

   При создании Catalog добавьте `zeroDateTimeBehavior=convertToNull` в конец строки подключения JDBC, заданной в `jdbc_url`. Пример настройки — `"jdbc_url" = "jdbc:mysql://127.0.0.1:3306/test?zeroDateTimeBehavior=convertToNull"`. В этом случае драйвер JDBC преобразует 0000-00-00 или 0000-00-00 00:00:00 в NULL. Doris будет считать все столбцы типа Date/DateTime в этом Catalog допускающими NULL, поэтому их можно будет прочитать.

3. Ошибка загрузки класса при чтении через MySQL Catalog или другой JDBC Catalog. Пример сообщения — `failed to load driver class com.mysql.cj.jdbc.driver in either of hikariconfig class loader`

   При создании Catalog было указано неверное значение `driver_class`. В приведённом сообщении проблема связана с регистром символов в имени класса. Правильное значение — `'driver_class' = 'com.mysql.cj.jdbc.Driver'`.

4. Ошибка связи при чтении из MySQL

  ```text
  ERROR 1105 (HY000): errCode = 2, detailMessage = PoolInitializationException: Failed to initialize pool: Communications link failure

  The last packet successfully received from the server was 7 milliseconds ago.  The last packet sent successfully to the server was 4 milliseconds ago.
  CAUSED BY: CommunicationsException: Communications link failure
      
  The last packet successfully received from the server was 7 milliseconds ago.  The last packet sent successfully to the server was 4 milliseconds ago.
  CAUSED BY: SSLHandshakeException
  ```

  Проверьте, есть ли в журнале be.out узла BE следующее предупреждение.

  ```
  WARN: Establishing SSL connection without server's identity verification is not recommended. 
  According to MySQL 5.5.45+, 5.6.26+ and 5.7.6+ requirements SSL connection must be established by default if explicit option isn't set. 
  For compliance with existing applications not using SSL the verifyServerCertificate property is set to 'false'. 
  You need either to explicitly disable SSL by setting useSSL=false, or set useSSL=true and provide truststore for server certificate verification.
  ```

  Можно добавить `useSSL=false` в `jdbc_url`, например `'jdbc_url' = 'jdbc:mysql://127.0.0.1:3306/test?useSSL=false'`.

* При чтении большого объёма данных из MySQL запросы могут то выполняться успешно, то завершаться ошибкой, приведённой ниже. При этой ошибке все соединения с MySQL разрываются, а новые подключения не удаётся установить. Через некоторое время сервер MySQL снова начинает принимать подключения, но прежние соединения уже потеряны.

  ```text
  ERROR 1105 (HY000): errCode = 2, detailMessage = [INTERNAL_ERROR]UdfRuntimeException: JDBC executor sql has error:
  CAUSED BY: CommunicationsException: Communications link failure
  The last packet successfully received from the server was 4,446 milliseconds ago. The last packet sent successfully to the server was 4,446 milliseconds ago.
  ```

  Служба MySQL может стать недоступной из-за нехватки памяти или процессорных ресурсов на сервере. Попробуйте увеличить объём памяти или выделить серверу больше процессорных ресурсов.

* Результаты запроса через Doris отличаются от результатов того же запроса непосредственно в базе данных MySQL.

  Сначала проверьте, учитывается ли регистр при сравнении значений в столбцах запроса. Например, в столбце `c_1` таблицы есть значения `"aaa"` и `"AAA"`. Если при инициализации базы данных MySQL не задано сравнение с учётом регистра, MySQL по умолчанию считает такие строки равными. Doris учитывает регистр, поэтому результаты различаются.

  ```text
  MySQL behavior:
  select count(c_1) from table where c_1 = "aaa"; Does not distinguish case, so the result is: 2

  Doris behavior:
  select count(c_1) from table where c_1 = "aaa"; Strictly distinguishes case, so the result is: 1
  ```

  Выберите способ настройки с учётом требований к сравнению строк.

  * Добавьте ключевое слово "BINARY" в запрос MySQL, чтобы принудительно учитывать регистр. Пример запроса — `select count(c_1) from table where BINARY c_1 = "aaa";`

  * Либо задайте двоичный набор символов при создании таблицы в MySQL. Пример команды — `CREATE TABLE table (c_1 VARCHAR(255) CHARACTER SET binary);`

  * Либо при инициализации базы данных MySQL задайте правила сравнения строк с учётом регистра.

		```text
		[mysqld]
		character-set-server=utf8
		collation-server=utf8_bin
		[client]
		default-character-set=utf8
		[mysql]
		default-character-set=utf8
		```

* Запрос к MySQL долго не возвращает результат. При этом в журнале fe.warn.log может появиться много записей о блокировках записи.

  Попробуйте задать socketTimeout в URL, например `jdbc:mysql://host:port/database?socketTimeout=30000`. Это ограничит время ожидания на стороне клиента JDBC после того, как MySQL закроет соединение.

* При использовании MySQL Catalog объём памяти, потребляемой JVM узла FE, или количество потоков FE постоянно растут. Одновременно может появляться ошибка Forward to master connection timed out.

  Получите дамп потоков FE командой `jstack fe_pid > fe.js`. Большое число потоков `mysql-cj-abandoned-connection-cleanup` указывает на проблему в драйвере JDBC для MySQL.

  Выполните следующие действия.

  * Обновите драйвер JDBC для MySQL до версии 8.0.31 или новее.

  * Добавьте параметр `-Dcom.mysql.cj.disableAbandonedConnectionCleanup=true` в `JAVA_OPTS` файлов конфигурации FE и BE, чтобы отключить очистку соединений в драйвере JDBC для MySQL. Затем перезапустите кластер.

	Примечание. Начиная с Doris 2.0.13 в ветке 2.0 и с Doris 2.1.5 в ветке 2.1 Doris по умолчанию отключает очистку соединений в драйвере JDBC для MySQL. В этих версиях достаточно обновить драйвер без добавления параметра. Чтобы завершить потоки, оставшиеся из-за утечки, перезапустите кластер Doris.
