---
{
    "title": "Aliyun OSS",
    "language": "ru",
    "description": "В этом документе описаны параметры доступа к Alibaba Cloud OSS, применимые в следующих сценариях:"
}
---

В этом документе описаны параметры доступа к Alibaba Cloud OSS, применимые в следующих сценариях:

- Свойства объекта Catalog
- Свойства табличной функции
- Свойства Broker Load
- Свойства экспорта
- Свойства Outfile

## Когда настраивать доступ к OSS {#when-to-configure-oss-access}

Эти параметры обеспечивают доступ к файлам в OSS. Задавайте их в операции, которая читает или записывает эти файлы.

| Сценарий | Где настроить доступ | Пример |
| --- | --- | --- |
| Выполнить запрос непосредственно к файлу CSV, Parquet или ORC | В табличной функции `S3(...)` | Пример запроса ниже |
| Импортировать файлы из OSS в существующую таблицу Doris | В `S3(...)` для `INSERT INTO ... SELECT` или в секции `WITH S3` команды Broker Load | [OSS data import](../../data-operate/import/data-source/aliyun-oss.md) |
| Выполнить запрос к таблицам Hive, данные которых хранятся в OSS | В свойствах объекта Catalog при выполнении `CREATE CATALOG` | [Hive Catalog](../catalogs/hive-catalog) |
| Экспортировать результаты запроса в OSS | В свойствах команды экспорта | [SELECT INTO OUTFILE](../../data-operate/export/outfile.md) |

Для примера загрузите в свой бакет OSS файл `users.csv` в кодировке UTF-8 без строки заголовка.

```text
1,Alice
2,Bob
```

Убедитесь, что узлы FE и BE в Doris могут подключиться к точке доступа OSS, а указанные учётные данные позволяют прочитать объект. В примере ниже замените имя бакета, путь к объекту и учётные данные. Запрос читает файл напрямую, без создания таблицы Doris. В запросе используются совместимые с S3 имена параметров с префиксом `s3.*`.

```sql
SELECT id, name
FROM S3(
    "uri" = "s3://your-bucket/users.csv",
    "format" = "csv",
    "s3.endpoint" = "oss-cn-beijing.aliyuncs.com",
    "s3.region" = "cn-beijing",
    "s3.access_key" = "<your-access-key>",
    "s3.secret_key" = "<your-secret-key>",
    "column_separator" = ",",
    "csv_schema" = "id:int;name:string"
)
ORDER BY id;
```

Для приведённого выше файла ожидается следующий результат.

```text
+------+-------+
| id   | name  |
+------+-------+
|    1 | Alice |
|    2 | Bob   |
+------+-------+
```

Чтобы сохранить данные в Doris, создайте целевую таблицу и выполните `INSERT INTO ... SELECT`, как показано в руководстве по импорту данных из OSS по ссылке выше. Для остальных операций указывайте параметры подключения в соответствующей команде создания объекта Catalog, загрузки данных или экспорта.

## OSS {#oss}

Doris обращается к Alibaba Cloud OSS через клиент S3 по протоколу, совместимому с S3.

### Обзор параметров {#parameter-overview}

| Имя параметра | Прежнее имя | Описание | Значение по умолчанию |
| --- | --- | --- | --- |
| oss.endpoint | s3.endpoint | Адрес точки доступа к Alibaba Cloud OSS. Для OSS и OSS HDFS используются разные адреса. | Не задано |
| oss.access_key | s3.access_key | Ключ доступа OSS для аутентификации | Не задано |
| oss.secret_key | s3.secret_key | Секретный ключ OSS, используемый вместе с ключом доступа | Не задано |
| oss.region | s3.region | Регион Alibaba Cloud OSS | Не задано |
| oss.use_path_style | use_path_style | Определяет, указывается ли имя бакета в пути запроса. Для совместимости с MinIO и другими сервисами S3 вне AWS рекомендуется установить значение true. | FALSE |
| oss.connection.maximum | s3.connection.maximum | Максимальное количество соединений с сервисом OSS | 50 |
| oss.connection.request.timeout | s3.connection.request.timeout | Тайм-аут запроса при подключении к сервису OSS в миллисекундах | 3000 |
| oss.connection.timeout | s3.connection.timeout | Тайм-аут установления соединения с сервисом OSS в миллисекундах | 1000 |

> В версиях до 3.1 используйте прежние имена параметров.

## Пример конфигурации {#example-configuration}

```properties
"oss.access_key" = "your-access-key",
"oss.secret_key" = "your-secret-key",
"oss.endpoint" = "oss-cn-beijing.aliyuncs.com",
"oss.region" = "cn-beijing"
```

Для версий до 3.1 используется следующая конфигурация.

```
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "oss-cn-beijing.aliyuncs.com",
"s3.region" = "cn-beijing"
```

### Рекомендации по использованию {#usage-recommendations}

* Для согласованности с именами параметров Alibaba Cloud OSS и ясности конфигурации рекомендуется использовать префикс `oss.`.
* В версиях до 3.1 используйте прежний префикс `s3.`.
* Рекомендуется задать `oss.region`. Это может повысить точность выбора региона и производительность при обращении к OSS.
* Чтобы избежать блокировки соединений, параметры пула можно настроить с учётом требуемой степени параллелизма.

## OSS-HDFS {#oss-hdfs}

Сервис OSS-HDFS (сервис JindoFS) — встроенное хранилище Alibaba Cloud для озёр данных. Сервис использует единый механизм управления метаданными, совместим с интерфейсами файловой системы HDFS и поддерживает вычисления в озёрах данных для задач обработки больших данных и искусственного интеллекта.

Доступ к данным в OSS-HDFS немного отличается от прямого доступа к сервисам OSS. Подробности приведены в этом документе.

### Обзор параметров {#parameter-overview-1}

| Имя параметра | Прежнее имя | Описание | Значение по умолчанию | Обязательный |
| --- | --- | --- | --- | --- |
| oss.hdfs.endpoint | oss.endpoint | Адрес точки доступа к сервису OSS-HDFS в Alibaba Cloud, например `cn-hangzhou.oss-dls.aliyuncs.com`. | Не задано | Да |
| oss.hdfs.access_key | oss.access_key | Ключ доступа OSS для аутентификации | Не задано | Да |
| oss.hdfs.secret_key | oss.secret_key | Секретный ключ OSS, используемый вместе с ключом доступа | Не задано | Да |
| oss.hdfs.region | oss.region | Идентификатор региона, в котором расположен бакет OSS, например `cn-beijing`. | Не задано | Да |
| oss.hdfs.fs.defaultFS | | Поддерживается в версии 3.1. Задаёт путь для доступа к файловой системе OSS, например `oss://my-bucket/`. | Не задано | Нет |
| oss.hdfs.hadoop.config.resources | | Поддерживается в версии 3.1. Задаёт путь к конфигурации файловой системы OSS. Требуется относительный путь. По умолчанию используется каталог `/plugins/hadoop_conf/` в каталоге развёртывания (FE/BE). Чтобы изменить каталог, задайте другое значение hadoop_config_dir в fe.conf/be.conf. На всех узлах FE и BE необходимо указать одинаковый относительный путь. Пример — `hadoop/conf/core-site.xml,hadoop/conf/hdfs-site.xml`. | Не задано | Нет |
| fs.oss-hdfs.support | oss.hdfs.enabled | Поддерживается в версии 3.1. Явно включает поддержку OSS-HDFS. Необходимо установить значение true. | Не задано | Нет |

> В версиях до 3.1 используйте прежние имена параметров.

### Настройка точки доступа {#endpoint-configuration}

Параметр `oss.hdfs.endpoint` задаёт адрес точки доступа к сервису OSS-HDFS.

Точка доступа к Alibaba Cloud OSS задаётся адресом в формате `<region>.oss-dls.aliyuncs.com`, например `cn-hangzhou.oss-dls.aliyuncs.com`.

Система строго проверяет, соответствует ли адрес формату точек доступа Alibaba Cloud OSS.

Для обратной совместимости в адресе точки доступа допускаются префиксы https:// или http://. При проверке формата система автоматически выделяет и игнорирует часть адреса, указывающую протокол.

При использовании прежних имён параметров система определяет, относится ли адрес к сервису OSS-HDFS, проверяя, содержит ли `endpoint` строку `oss-dls`.

Начиная с версии 4.1.5, пути к XML-файлам в `oss.hdfs.hadoop.config.resources` не должны содержать сегмент `..`, обозначающий родительский каталог. Проверка учитывает оба вида разделителей (прямую и обратную косую черту). Используйте обычные пути к файлам.

### Файлы конфигурации {#configuration-files}

> Поддерживается в версии 3.1

В OSS-HDFS каталоги с файлами конфигурации HDFS можно указать в параметре `oss.hdfs.hadoop.config.resources`.

В каталоге конфигурации должны находиться файлы `hdfs-site.xml` и `core-site.xml`. По умолчанию используется каталог `/plugins/hadoop_conf/` в каталоге развёртывания (FE/BE). На всех узлах FE и BE необходимо указать одинаковый относительный путь.

Если в файлах конфигурации указаны параметры, описанные выше, приоритет имеют значения, явно заданные пользователем. Можно указать несколько файлов конфигурации через запятую, например `hadoop/conf/core-site.xml,hadoop/conf/hdfs-site.xml`.

### Пример конфигурации {#example-configuration-1}

```properties
"fs.oss-hdfs.support" = "true",
"oss.hdfs.access_key" = "your-access-key",
"oss.hdfs.secret_key" = "your-secret-key",
"oss.hdfs.endpoint" = "cn-hangzhou.oss-dls.aliyuncs.com",
"oss.hdfs.region" = "cn-hangzhou"
```

Для версий до 3.1 используется следующая конфигурация.

```
"oss.hdfs.enabled" = "true",
"oss.access_key" = "your-access-key",
"oss.secret_key" = "your-secret-key",
"oss.endpoint" = "cn-hangzhou.oss-dls.aliyuncs.com",
"oss.region" = "cn-hangzhou"
```
