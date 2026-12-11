---
{
    "title": "JDBC Catalog для PostgreSQL",
    "language": "ru",
    "description": "JDBC Catalog в Doris позволяет подключаться к базам данных PostgreSQL через стандартный интерфейс JDBC."
}
---

JDBC Catalog в Doris позволяет подключаться к базам данных PostgreSQL через стандартный интерфейс JDBC. В этом документе описано, как настроить такое подключение.

Общие сведения приведены в разделе [Обзор JDBC Catalog](./jdbc-catalog-overview.md).

## Требования к подключению {#usage-notes}

Для подключения к базе данных PostgreSQL нужны следующие компоненты и сетевой доступ.

* PostgreSQL версии 11.x или выше.

* JDBC-драйвер для PostgreSQL. Последнюю или нужную версию драйвера можно скачать из [репозитория Maven](https://mvnrepository.com/artifact/org.postgresql/postgresql). Рекомендуется использовать JDBC-драйвер PostgreSQL версии 42.5.x или выше.

* Доступ к серверу PostgreSQL по сети с каждого узла FE и BE в Doris. По умолчанию используется порт 5432.

## Подключение к PostgreSQL {#connecting-to-postgresql}

```sql
CREATE CATALOG postgresql_catalog PROPERTIES (
    'type' = 'jdbc',
    'user' = 'username',
    'password' = 'pwd',
    'jdbc_url' = 'jdbc:postgresql://host:5432/postgres',
    'driver_url' = 'postgresql-42.5.6.jar',
    'driver_class' = 'org.postgresql.Driver'
);
```

В `jdbc_url` задаются сведения о подключении и параметры, которые передаются JDBC-драйверу PostgreSQL. Поддерживаемые параметры URL перечислены в [документации JDBC-драйвера PostgreSQL](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database).

### Безопасность подключения {#connection-security}

Если на источнике данных настроен TLS и установлен сертификат, выданный общепризнанным доверенным центром сертификации, TLS между кластером и источником данных можно включить, добавив параметры к строке подключения JDBC в свойстве jdbc\_url.

Например, для JDBC-драйвера PostgreSQL версии 42 добавьте параметр ssl=true к строке подключения в свойстве jdbc\_url, чтобы включить TLS.

```sql
"jdbc_url"="jdbc:postgresql://example.net:5432/database?ssl=true"
```

Дополнительные сведения о параметрах TLS приведены в [документации JDBC-драйвера PostgreSQL](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database).

## Соответствие уровней иерархии {#hierarchical-mapping}

База данных в Doris соответствует схеме в указанной базе данных PostgreSQL. В примере параметр `jdbc_url` указывает на базу данных `postgres`. Таблица в базе данных Doris соответствует таблице в этой схеме PostgreSQL.

| Doris       | PostgreSQL  |
| ----------- | ----------- |
| Catalog     | База данных |
| База данных | Схема       |
| Таблица     | Таблица     |

## Сопоставление типов столбцов {#column-type-mapping}

| Тип PostgreSQL                          | Тип Doris              | |
| --------------------------------------- | ---------------------- | --- |
| boolean                                 | boolean                | |
| smallint/int2                           | smallint               | |
| integer/int4                            | int                    | |
| bigint/int8                             | bigint                 | |
| decimal/numeric                         | decimal(P, S) / string | Значения numeric без заданной точности сопоставляются с типом string. Для числовых вычислений их нужно преобразовать в тип decimal. Обратная запись не поддерживается. |
| real/float4                             | float                  | |
| double                                  | double                 | |
| smallserial                             | smallint               | |
| serial                                  | int                    | |
| bigserial                               | bigint                 | |
| char(N)                                 | char(N)                | |
| varchar/text                            | string                 | |
| timestamp(S)                            | datetime(S)            | |
| timestamptz(S)                           | TIMESTAMPTZ(S)         | Начиная с версии 4.1.5 этот тип всегда сопоставляется с `TIMESTAMPTZ(S)`. Свойство `enable.mapping.timestamp_tz` сохранено для совместимости. Значение `false` больше не восстанавливает сопоставление с `DATETIME`. Точность ограничена 6 знаками в дробной части секунды. При большей точности часть дробных разрядов теряется. В более ранних версиях это свойство позволяет выбрать прежнее сопоставление. |
| date                                    | date                   | |
| json/jsonb                              | string                 | Чтобы сбалансировать производительность чтения и вычислений, Doris сопоставляет тип JSON с типом STRING. |
| time                                    | string                 | Doris сопоставляет тип time с типом string, поскольку у Doris нет собственного типа time. |
| interval                                | string                 | |
| point/line/lseg/box/path/polygon/circle   | string                 | |
| cidr/inet/macaddr                       | string                 | |
| uuid                                    | UUID                   | В версии для разработки используется собственный тип UUID, в том числе для элементов массивов PostgreSQL. |
| bit                                     | boolean / string       | У Doris нет собственного типа bit. Тип bit(1) сопоставляется с boolean, а остальные варианты bit сопоставляются с string. |
| bytea                                   | VARBINARY              | Начиная с версии 4.1.5 этот тип всегда сопоставляется с `VARBINARY`. Свойство `enable.mapping.varbinary` сохранено для совместимости. Значение `false` больше не восстанавливает сопоставление с `STRING`. В более ранних версиях это свойство позволяет выбрать прежнее сопоставление. |
| array                                   | array                  | Правила сопоставления типов массивов описаны ниже. |
| Другие типы                             | UNSUPPORTED            | |

- Типы массивов

    В PostgreSQL типы массивов можно объявить так.

    ```
    col1 text[]
    col2 in4[][]
    ```

    По метаданным PostgreSQL нельзя напрямую определить число измерений массива. Например, `text[]` может обозначать как одномерный, так и двумерный массив. Число измерений можно определить только после записи данных.

    В Doris число измерений массива нужно указывать явно. Поэтому Doris может корректно сопоставить тип столбца только при наличии данных в соответствующем столбце PostgreSQL. Если данных нет, тип столбца сопоставляется с `UNSUPPORTED`.

## Приложение {#appendix}

### Особенности работы с часовыми поясами {#time-zone-issues}

Поскольку Doris не поддерживает типы меток времени с часовым поясом, при чтении значений типа timestampz из PostgreSQL Doris сопоставляет этот тип с DATETIME и преобразует значения в местное время.

При чтении данных через JDBC Catalog код BE на Java использует часовой пояс JVM. По умолчанию это часовой пояс машины, на которой развёрнут BE. Он влияет на преобразование времени при чтении данных через JDBC.

Чтобы часовые пояса совпадали, рекомендуется в `JAVA_OPTS` файла `be.conf` задать для JVM часовой пояс, соответствующий значению `time_zone` сеанса Doris.
