---
{
    "title": "Импорт данных из Google Cloud Storage (GCS)",
    "language": "ru",
    "description": "Сравнение S3 Load, табличной функции S3 и Streaming Job для упорядоченной или разовой загрузки данных из Google Cloud Storage в Doris.",
    "keywords": [
        "импорт из Google Cloud Storage",
        "импорт из GCS в Doris",
        "S3 Load GCP",
        "S3 TVF GCS",
        "импорт из объектного хранилища в Doris",
        "провайдер GCP"
    ],
    "sidebar_label": "Google Cloud Storage"
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Importing data from Google Cloud Storage into Apache Doris -->

Apache Doris поддерживает импорт файлов из Google Cloud Storage (GCS), обращаясь к бакетам GCS по протоколу, совместимому с S3.

## Выбор способа импорта {#choosing-an-approach}

При выборе способа импорта учитывайте, как поступают файлы, какой объём данных нужно загрузить и какая задержка допустима.

| Способ импорта | Режим выполнения | Сценарии применения | Документация |
|---------|---------|---------|---------|
| S3 Load | Асинхронный | Импорт данных крупными пакетами, длительные задания | [Broker Load Manual](../import-way/broker-load-manual.md) |
| S3 TVF (табличная функция) | Синхронный | Импорт данных небольшими пакетами, разовые запросы, быстрая проверка | Этот документ |
| Streaming Job | Асинхронная обработка пакетами | Непрерывная загрузка объектов в лексикографическом порядке или дозагрузка фиксированного набора файлов | [Ordered ingestion](../import-way/streaming-job/continuous-load-gcs-ordered.md) · [One-time ingestion](../import-way/streaming-job/continuous-load-gcs-one-time.md) |

Рекомендации по выбору способа импорта

- При больших объёмах данных или если задание нужно выполнить в фоновом режиме, используйте **S3 Load**.
- Если результат нужен сразу или требуется использовать `INSERT INTO ... SELECT`, выберите **S3 TVF**.
- Используйте **Streaming Job** для непрерывной загрузки или дозагрузки данных пакетами. В примерах S3 Load и TVF ниже используются ключи HMAC. В руководствах по Streaming Job используется GCP IAM.

## Предварительные требования {#prerequisites}

Перед импортом подготовьте перечисленное ниже.

- Имя бакета Google Cloud Storage (`your_bucket_name`).
- В примерах ниже используются ключ доступа HMAC и соответствующий ему секретный ключ. Начиная с версии 4.2.0 можно также использовать [GCP IAM](../../../lakehouse/storages/gcs.md#gcp-iam) с учётными данными Application Default Credentials (ADC), с сервисным аккаунтом экземпляра Compute Engine или с имперсонацией сервисного аккаунта.
- Конечная точка GCS и регион для примеров с HMAC (например, `storage.us-west2.rep.googleapis.com` и `US-WEST2`).
- Развёрнутый и доступный кластер Apache Doris.

Чтобы использовать GCP IAM в приведённых ниже примерах, оставьте `"provider" = "GCP"`, используйте путь с префиксом `gs://` и удалите параметры `s3.access_key` и `s3.secret_key`. Задайте для `gs.credential_provider_type` значение `DEFAULT` или `COMPUTE_ENGINE`. См. [примеры использования TVF и загрузки данных](../../../lakehouse/storages/gcs.md#quick-start).

## Способ 1. Асинхронный импорт с помощью S3 Load {#method-1-import-with-s3-load-asynchronous}

S3 Load подходит для асинхронного импорта больших объёмов данных. Подробное описание параметров и расширенных сценариев использования приведено в [руководстве по Broker Load](../import-way/broker-load-manual.md).

### Шаг 1. Подготовьте данные {#step-1-prepare-the-data}

Создайте файл CSV `s3load_example.csv` и загрузите его в Google Cloud Storage. Содержимое файла приведено ниже.

```text
1,Emily,25
2,Benjamin,35
3,Olivia,28
4,Alexander,60
5,Ava,17
6,William,69
7,Sophia,32
8,James,64
9,Emma,37
10,Liam,64
```

### Шаг 2. Создайте таблицу в Doris {#step-2-create-a-table-in-doris}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### Шаг 3. Импортируйте данные с помощью S3 Load {#step-3-import-the-data-with-s3-load}

```sql
LOAD LABEL s3_load_2022_04_01
(
    DATA INFILE("s3://your_bucket_name/s3load_example.csv")
    INTO TABLE test_s3load
    COLUMNS TERMINATED BY ","
    FORMAT AS "CSV"
    (user_id, name, age)
)
WITH S3
(
    "provider" = "GCP",
    "s3.endpoint" = "storage.us-west2.rep.googleapis.com",
    "s3.region" = "US-WEST2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>"
)
PROPERTIES
(
    "timeout" = "3600"
);
```

Основные параметры

| Параметр | Описание |
|------|------|
| `provider` | Провайдер объектного хранилища. В этом примере явно задано значение `GCP` |
| `s3.endpoint` | Конечная точка GCS для доступа по протоколу, совместимому с S3 |
| `s3.region` | Регион, в котором расположен бакет GCS |
| `s3.access_key` | Идентификатор ключа доступа GCS |
| `s3.secret_key` | Секретный ключ доступа GCS |
| `timeout` | Тайм-аут импорта в секундах |

### Шаг 4. Проверьте импортированные данные {#step-4-verify-the-imported-data}

```sql
SELECT * FROM test_s3load;
```

Ожидаемый результат

```text
mysql> select * from test_s3load;
+---------+-----------+------+
| user_id | name      | age  |
+---------+-----------+------+
|       5 | Ava       |   17 |
|      10 | Liam      |   64 |
|       7 | Sophia    |   32 |
|       9 | Emma      |   37 |
|       1 | Emily     |   25 |
|       4 | Alexander |   60 |
|       2 | Benjamin  |   35 |
|       3 | Olivia    |   28 |
|       6 | William   |   69 |
|       8 | James     |   64 |
+---------+-----------+------+
10 rows in set (0.04 sec)
```

## Способ 2. Синхронный импорт с помощью TVF {#method-2-import-with-tvf-synchronous}

Табличная функция S3 (TVF) подходит для синхронного импорта и разовых запросов. Её можно использовать непосредственно в `INSERT INTO ... SELECT`.

### Шаг 1. Подготовьте данные {#step-1-prepare-the-data-1}

Создайте файл CSV `s3load_example.csv` и загрузите его в Google Cloud Storage. Содержимое файла приведено ниже.

```text
1,Emily,25
2,Benjamin,35
3,Olivia,28
4,Alexander,60
5,Ava,17
6,William,69
7,Sophia,32
8,James,64
9,Emma,37
10,Liam,64
```

### Шаг 2. Создайте таблицу в Doris {#step-2-create-a-table-in-doris-1}

```sql
CREATE TABLE test_s3load(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

### Шаг 3. Импортируйте данные с помощью TVF {#step-3-import-the-data-with-tvf}

```sql
INSERT INTO test_s3load
SELECT * FROM S3
(
    "uri" = "s3://your_bucket_name/s3load_example.csv",
    "format" = "csv",
    "provider" = "GCP",
    "s3.endpoint" = "storage.us-west2.rep.googleapis.com",
    "s3.region" = "US-WEST2",
    "s3.access_key" = "<your-ak>",
    "s3.secret_key" = "<your-sk>",
    "column_separator" = ",",
    "csv_schema" = "user_id:int;name:string;age:int"
);
```

Основные параметры

| Параметр | Описание |
|------|------|
| `uri` | URI файла в объектном хранилище по схеме S3 |
| `format` | Формат файла, например `csv`, `parquet` или `orc` |
| `provider` | Провайдер объектного хранилища. В этом примере явно задано значение `GCP` |
| `s3.endpoint` | Конечная точка GCS для доступа по протоколу, совместимому с S3 |
| `s3.region` | Регион, в котором расположен бакет GCS |
| `s3.access_key` | Идентификатор ключа доступа GCS |
| `s3.secret_key` | Секретный ключ доступа GCS |
| `column_separator` | Разделитель столбцов |
| `csv_schema` | Описание столбцов CSV в формате `column_name:type;column_name:type` |

### Шаг 4. Проверьте импортированные данные {#step-4-verify-the-imported-data-1}

```sql
SELECT * FROM test_s3load;
```

Ожидаемый результат

```text
mysql> select * from test_s3load;
+---------+-----------+------+
| user_id | name      | age  |
+---------+-----------+------+
|       5 | Ava       |   17 |
|      10 | Liam      |   64 |
|       7 | Sophia    |   32 |
|       9 | Emma      |   37 |
|       1 | Emily     |   25 |
|       4 | Alexander |   60 |
|       2 | Benjamin  |   35 |
|       3 | Olivia    |   28 |
|       6 | William   |   69 |
|       8 | James     |   64 |
+---------+-----------+------+
10 rows in set (0.04 sec)
```

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->

**Вопрос 1. Какое значение указать для параметра `provider`?**

При загрузке данных из GCS рекомендуется явно указать `"provider" = "GCP"`. Значение `"provider" = "S3"` несовместимо с параметрами нативной аутентификации GCP.

**Вопрос 2. Как выбрать между S3 Load и S3 TVF?**

- Для больших объёмов данных, которые нужно импортировать асинхронно в фоновом режиме, выберите **S3 Load**.
- Для небольших объёмов данных, когда результат нужен сразу или импорт выполняется вместе с SQL-запросами, выберите **S3 TVF**.

**Вопрос 3. Как получить ключ доступа и секретный ключ GCS?**

Создавать ключи HMAC (ключ доступа и секретный ключ) для доступа по протоколу, совместимому с S3, и управлять ими можно на странице **Cloud Storage > Настройки > Совместимость** в Google Cloud Console.

**Вопрос 4. Как определить конечную точку и регион?**

Конечная точка и регион зависят от расположения бакета. Например, региону `US-WEST2` соответствует конечная точка `storage.us-west2.rep.googleapis.com`. Замените эти значения на те, которые соответствуют расположению вашего бакета.

**Вопрос 5. Что делать, если импорт не удался из-за тайм-аута?**

Увеличьте значение параметра `timeout` в `PROPERTIES`. Оно задаётся в секундах и по умолчанию равно `3600`. При импорте очень больших файлов или при медленном сетевом соединении увеличьте тайм-аут по мере необходимости.
