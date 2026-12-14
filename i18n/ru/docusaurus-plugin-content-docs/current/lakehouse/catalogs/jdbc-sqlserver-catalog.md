---
{
    "title": "JDBC Catalog для SQL Server",
    "language": "ru",
    "description": "JDBC Catalog в Doris поддерживает подключение к базам данных SQL Server через стандартный интерфейс JDBC."
}
---

JDBC Catalog в Doris поддерживает подключение к базам данных SQL Server через стандартный интерфейс JDBC. В этом документе описано, как настроить такое подключение.

Общие сведения приведены в разделе [«Обзор JDBC Catalog»](./jdbc-catalog-overview.md)

## Требования {#usage-notes}

Для подключения к базе данных SQL Server должны выполняться следующие требования.

* SQL Server 2012 или новее либо Azure SQL Database.

* Драйвер JDBC для SQL Server. Последнюю или другую нужную версию можно скачать из [репозитория Maven](https://mvnrepository.com/artifact/com.microsoft.sqlserver/mssql-jdbc). Рекомендуется использовать драйвер версии 11.2.x или новее.

* Сетевой доступ к серверу SQL Server с каждого узла FE и BE кластера Doris. По умолчанию используется порт 1433.

## Подключение к SQL Server {#connecting-to-sql-server}

```sql
CREATE CATALOG sqlserver_catalog PROPERTIES (
    'type' = 'jdbc',
    'user' = 'username',
    'password' = 'pwddd',
    'jdbc_url' = 'jdbc:sqlserver://<host>:<port>;databaseName=<databaseName>;encrypt=false',
    'driver_url' = 'mssql-jdbc-11.2.3.jre8.jar',
    'driver_class' = 'com.microsoft.sqlserver.jdbc.SQLServerDriver'
)
```

`jdbc_url` задаёт адрес подключения и параметры, которые передаются драйверу JDBC для SQL Server. Поддерживаемые параметры URL перечислены в [документации по драйверу JDBC для SQL Server](https://learn.microsoft.com/zh-cn/sql/connect/jdbc/building-the-connection-url?view=sql-server-ver16).

### Безопасность подключения {#connection-security}

Драйвер JDBC и коннектор автоматически шифруют соединение по протоколу TLS (Transport Layer Security) и проверяют сертификаты. Для этого на узле, где размещена база данных SQL Server, нужно настроить соответствующие сертификаты TLS.

Если сертификаты не настроены, шифрование можно отключить с помощью параметра encrypt в строке подключения.

```sql
'jdbc_url' = 'jdbc:sqlserver://<host>:<port>;databaseName=<databaseName>;encrypt=false'
```

В разделе о TLS в [документации по драйверу JDBC для SQL Server](https://learn.microsoft.com/zh-cn/sql/connect/jdbc/using-ssl-encryption?view=sql-server-ver16) описаны и другие параметры, например `trustServerCertificate`, `hostNameInCertificate`, `trustStore` и `trustStorePassword`.

## Сопоставление уровней иерархии {#hierarchical-mapping}

При подключении к SQL Server база данных в Doris соответствует схеме в указанной базе данных SQL Server (параметр `<databaseName>` в `jdbc_url`). Таблицы базы данных Doris соответствуют таблицам этой схемы SQL Server.

| Doris       | SQL Server  |
| ----------- | ----------- |
| Catalog     | База данных |
| База данных | Схема       |
| Таблица     | Таблица     |

## Сопоставление типов столбцов {#column-type-mapping}

| Тип SQL Server                         | Тип Doris     | Примечание                                       |
| -------------------------------------- | ------------- | ------------------------------------------------ |
| bit                                    | boolean       |                                                  |
| tinyint                                | smallint      | Тип tinyint в SQL Server беззнаковый, поэтому ему соответствует тип smallint в Doris. |
| smallint                               | smallint      |                                                  |
| int                                    | int           |                                                  |
| bigint                                 | bigint        |                                                  |
| real                                   | float         |                                                  |
| float                                  | double        |                                                  |
| money                                  | decimal(19,4) |                                                  |
| smallmoney                             | decimal(10,4) |                                                  |
| decimal(P, S)/numeric(P, S)            | decimal(P, S) |                                                  |
| date                                   | date          |                                                  |
| datetime/datetime2/smalldatetime       | datetime(S)   |                                                  |
| char/varchar/text/nchar/nvarchar/ntext | string        |                                                  |
| time | string | |
| datetimeoffset | TIMESTAMPTZ(S) | Начиная с версии 4.1.5, тип сохраняет конкретный момент времени с точностью до 6 знаков в дробной части секунды. |
| timestamp                              | string        | Двоичные данные отображаются в шестнадцатеричном виде. Само отображаемое значение практического смысла не имеет. |
| image/binary/varbinary | VARBINARY | Начиная с версии 4.1.5, эти типы всегда сопоставляются с `VARBINARY`. Параметр `enable.mapping.varbinary` сохранён для совместимости. Значение `false` больше не возвращает сопоставление с `STRING`. В более ранних версиях этот параметр позволяет выбрать прежнее сопоставление. |
| uniqueidentifier | UUID | В версии для разработки соответствует нативному типу UUID. Обычные двоичные столбцы сопоставляются по прежним правилам. |
| Прочие типы                            | UNSUPPORTED   |                                                  |

## Типичные проблемы {#common-issues}

1. Ошибка проверки сертификата при подключении к SQL Server

   ```text
   SQLServerException: The driver could not establish a secure connection to SQL Server by using Secure Sockets Layer (SSL) encryption.
   Error: "sun.security.validator.ValidatorException: PKIX path building failed: sun.security.provider.certpath.SunCertPathBuilderException:
   unable to find valid certification path to requested target". ClientConnectionId:a92f3817-e8e6-4311-bc21-7c66
   ```

   При создании Catalog можно добавить `encrypt=false` в конец строки подключения JDBC, например `"jdbc_url" = "jdbc:sqlserver://127.0.0.1:1433;DataBaseName=doris_test;encrypt=false"`.

2. Ошибка TLS при подключении к SQL Server

   ```text
   The server selected protocol version TLS10 is not accepted by client preferences [TLS13, TLS12]
   ```

   Ошибка возникает из-за несовместимости версий TLS на сервере SQL Server и в клиенте JDBC. Сервер поддерживает только TLS 1.0, а в среде Java, где работает клиент JDBC, TLS 1.0 по умолчанию отключён.

   Устранить проблему можно одним из следующих способов.

   1. Включите TLS 1.2 на SQL Server. См. [документацию по поддержке TLS 1.2 в SQL Server](https://learn.microsoft.com/zh-cn/troubleshoot/sql/database-engine/connect/tls-1-2-support-microsoft-sql-server)

   2. Включите TLS 1.0 в JDK.

   ```shell
   vim ${JAVA_HOME}/lib/security/java.security
   # Find this section
   jdk.tls.disabledAlgorithms=SSLv3, TLSv1, TLSv1.1, RC4, DES, MD5withRSA, \
   DH keySize < 1024, EC keySize < 224, 3DES_EDE_CBC, anon, NULL, \
   include jdk.disabled.namedCurves

   # Remove TLSv1, TLSv1.1, change it to the following
   jdk.tls.disabledAlgorithms=SSLv3, RC4, DES, MD5withRSA, \
   DH keySize < 1024, EC keySize < 224, anon, NULL, \
   include jdk.disabled.namedCurves
   ```
