---
{
    "title": "HDFS | Табличные функции",
    "language": "ru",
    "description": "Табличная функция HDFS позволяет читать файлы в HDFS как реляционную таблицу.",
    "sidebar_label": "HDFS"
}
---

<a id="local"></a>

# HDFS {#hdfs}

## Описание {#description}

Табличная функция HDFS (TVF) читает файлы в HDFS как реляционную таблицу. Поддерживаются форматы `csv`, `csv_with_names`, `csv_with_names_and_types`, `json`, `parquet`, `orc` и `avro`.

Встроенная поддержка чтения Avro доступна в экспериментальном режиме начиная с Doris 5.0.0. Требования, поддерживаемые кодеки и типы данных, а также ограничения описаны в разделе [Avro](../../../lakehouse/file-formats/avro.md).

## Синтаксис {#syntax}

```sql
HDFS(
    "uri" = "<uri>",
    "fs.defaultFS" = "<fs_defaultFS>",
    "hadoop.username" = "<hadoop_username>",
    "format" = "<format>"
    [, "<optional_property_key>" = "<optional_property_value>" [, ...] ]
)
```

## Параметры {#parameters}

### Обязательные параметры {#required-parameters}

| Параметр | Описание |
| --- | --- |
| `uri` | URI файла в HDFS. Если путь не существует или файл пуст, TVF возвращает пустой результат. |
| `fs.defaultFS` | URI файловой системы HDFS по умолчанию. |
| `hadoop.username` | Имя пользователя HDFS. Укажите непустую строку. |
| `format` | Формат файла. Допустимые значения — `csv`, `csv_with_names`, `csv_with_names_and_types`, `json`, `parquet`, `orc` и `avro`. |

### Необязательные параметры {#optional-parameters}

Для `<optional_property_key>` выберите ключ из таблицы, а в `<optional_property_value>` укажите соответствующее значение.

| Параметр | Описание | Примечания |
| --- | --- | --- |
| `hadoop.security.authentication` | Тип аутентификации в HDFS. | |
| `hadoop.kerberos.principal` | Принципал Kerberos. | |
| `hadoop.kerberos.keytab` | Файл таблицы ключей Kerberos (keytab). | |
| `dfs.client.read.shortcircuit` | Включает прямое чтение локальных блоков HDFS (short-circuit reads). | |
| `dfs.domain.socket.path` | Путь к доменному сокету. | |
| `dfs.nameservices` | Служба имён, используемая в режиме высокой доступности (HA). | |
| `dfs.ha.namenodes.<nameservice>` | Идентификаторы NameNode для указанной службы имён в режиме HA. | |
| `dfs.namenode.rpc-address.<nameservice>.<namenode>` | RPC-адрес указанного NameNode. | |
| `dfs.client.failover.proxy.provider.<nameservice>` | Класс поставщика прокси для переключения на резервный NameNode в указанной службе имён. | |
| `column_separator` | Разделитель столбцов. По умолчанию — `\t`. | |
| `line_delimiter` | Разделитель строк. По умолчанию — `\n`. | |
| `compress_type` | Тип сжатия. Допустимые значения — `UNKNOWN`, `PLAIN`, `GZ`, `LZO`, `BZ2`, `LZ4FRAME`, `DEFLATE` и `SNAPPYBLOCK`. По умолчанию используется `UNKNOWN`, при котором тип сжатия определяется по суффиксу URI. | |
| `read_json_by_line` | Читает JSON построчно. По умолчанию — `true`. | [Загрузка данных из JSON](../../../data-operate/import/file-format/json) |
| `strip_outer_array` | Удаляет внешний массив JSON. По умолчанию — `false`. | [Загрузка данных из JSON](../../../data-operate/import/file-format/json) |
| `json_root` | Путь к корневому элементу JSON. По умолчанию не задан. | [Загрузка данных из JSON](../../../data-operate/import/file-format/json) |
| `json_paths` | Пути к полям JSON. По умолчанию не заданы. | [Загрузка данных из JSON](../../../data-operate/import/file-format/json) |
| `num_as_string` | Читает числа из JSON как строки. По умолчанию — `false`. | [Загрузка данных из JSON](../../../data-operate/import/file-format/json) |
| `fuzzy_parse` | Включает нечёткий разбор JSON. По умолчанию — `false`. | [Загрузка данных из JSON](../../../data-operate/import/file-format/json) |
| `trim_double_quotes` | Логический параметр для CSV. По умолчанию — `false`. Если параметр включён, внешние двойные кавычки удаляются из каждого поля. | |
| `skip_lines` | Целочисленный параметр для CSV. По умолчанию — `0`. Задаёт количество строк, пропускаемых в начале файла. Для `csv_with_names` и `csv_with_names_and_types` параметр игнорируется. | |
| `path_partition_keys` | Имена столбцов секционирования, указанные в пути, через запятую. Чтобы извлечь значения из пути `/path/to/city=beijing/date=2023-07-09`, укажите `city,date`. | |
| `resource` | Существующий ресурс HDFS, через который выполняется доступ к HDFS. См. [CREATE RESOURCE](../../sql-statements/cluster-management/compute-management/CREATE-RESOURCE). | Начиная с 2.1.4 |
| `enable_mapping_varbinary` | В версии для разработки параметр принимается только для совместимости, а его значение игнорируется. Внешние двоичные данные всегда сопоставляются с типом `VARBINARY`. В Doris 4.1.5 этот параметр TVF по-прежнему можно настроить. Значение по умолчанию — `false`. | Начиная с 4.0.3 |
| `enable_mapping_timestamp_tz` | Начиная с 4.1.5 параметр принимается только для совместимости, а его значение игнорируется. Значения типа Timestamp в Parquet с `isAdjustedToUTC=true` и значения типа `TIMESTAMP_INSTANT` в ORC всегда сопоставляются с типом `TIMESTAMPTZ`, даже если для этого параметра задано `false`. | Начиная с 4.0.3 |
| `hive.parquet.time-zone` | Необязательная строка, по умолчанию пустая. Задаёт часовой пояс, использованный при записи значений INT96 в Parquet. Допускается идентификатор часового пояса IANA или смещение относительно UTC от `-12:00` до `+14:00`. Короткие обозначения, такие как `CST` и `PRC`, отклоняются. См. [Parquet](../../../lakehouse/file-formats/parquet.md#timestamp-and-date-compatibility). | Начиная с 4.1.5 |

### Требования к правам доступа {#access-control-requirements}

При использовании параметра `resource` у пользователя, выполняющего запрос, должно быть право `USAGE` на указанный ресурс. Doris также необходимы сетевой доступ к HDFS и действительные учётные данные HDFS или Kerberos для доступа к файлам.

## Возвращаемое значение {#return-value}

Функция возвращает таблицу, имена и типы столбцов которой определяются по содержимому файлов. Поля со значением NULL возвращаются как SQL NULL. Если путь не существует или файл пуст, функция возвращает пустой результат. Недопустимые параметры, недоступное хранилище или файлы с некорректной структурой могут привести к ошибке при анализе или выполнении запроса.

## Примеры {#examples}

Во всех примерах используется файл `student.csv` в HDFS с приведёнными ниже данными.

```text
1,alice,18
2,bob,20
3,jack,24
4,jackson,19
5,liming,18
```

### Чтение файла CSV {#read-a-csv-file}

```sql
SELECT * FROM HDFS(
    "uri" = "hdfs://127.0.0.1:8424/user/doris/csv_format_test/student.csv",
    "fs.defaultFS" = "hdfs://127.0.0.1:8424",
    "hadoop.username" = "doris",
    "format" = "csv",
    "column_separator" = ","
);
```

```text
+------+---------+------+
| c1   | c2      | c3   |
+------+---------+------+
| 1    | alice   | 18   |
| 2    | bob     | 20   |
| 3    | jack    | 24   |
| 4    | jackson | 19   |
| 5    | liming  | 18   |
+------+---------+------+
```

### Чтение файла CSV из HDFS в режиме HA {#read-a-csv-file-from-ha-hdfs}

Для кластера в режиме HA задайте службу имён и адреса обоих NameNode. В URI и `fs.defaultFS` используется логическое имя службы.

```sql
SELECT * FROM HDFS(
    "uri" = "hdfs://my_hdfs/user/doris/csv_format_test/student.csv",
    "fs.defaultFS" = "hdfs://my_hdfs",
    "hadoop.username" = "doris",
    "format" = "csv",
    "column_separator" = ",",
    "dfs.nameservices" = "my_hdfs",
    "dfs.ha.namenodes.my_hdfs" = "nn1,nn2",
    "dfs.namenode.rpc-address.my_hdfs.nn1" = "namenode01:8020",
    "dfs.namenode.rpc-address.my_hdfs.nn2" = "namenode02:8020",
    "dfs.client.failover.proxy.provider.my_hdfs" = "org.apache.hadoop.hdfs.server.namenode.ha.ConfiguredFailoverProxyProvider"
);
```

```text
+------+---------+------+
| c1   | c2      | c3   |
+------+---------+------+
| 1    | alice   | 18   |
| 2    | bob     | 20   |
| 3    | jack    | 24   |
| 4    | jackson | 19   |
| 5    | liming  | 18   |
+------+---------+------+
```

### Просмотр автоматически определённой схемы {#inspect-the-inferred-schema}

```sql
DESC FUNCTION HDFS(
    "uri" = "hdfs://127.0.0.1:8424/user/doris/csv_format_test/student.csv",
    "fs.defaultFS" = "hdfs://127.0.0.1:8424",
    "hadoop.username" = "doris",
    "format" = "csv",
    "column_separator" = ","
);
```

```text
+-------+------+------+-------+---------+-------+
| Field | Type | Null | Key   | Default | Extra |
+-------+------+------+-------+---------+-------+
| c1    | TEXT | Yes  | false | NULL    | NONE  |
| c2    | TEXT | Yes  | false | NULL    | NONE  |
| c3    | TEXT | Yes  | false | NULL    | NONE  |
+-------+------+------+-------+---------+-------+
```

## Примечания по использованию {#usage-notes}

Другие общие параметры работы с файлами описаны в документации [табличной функции S3](./s3.md). Сведения об аутентификации и настройке режима HA в HDFS приведены в разделе [Хранилище HDFS](../../../lakehouse/storages/hdfs.md).
