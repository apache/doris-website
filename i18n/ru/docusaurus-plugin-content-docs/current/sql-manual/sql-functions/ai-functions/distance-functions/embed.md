---
{
    "title": "EMBED",
    "language": "ru",
    "description": "Строит эмбеддинг для текста, изображения, видео или аудио."
}
---

<!-- 
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
-->

## Описание {#description}

Строит эмбеддинг для текста или мультимодальных данных. Полученный вектор можно использовать для вычисления сходства, поиска и других задач.

:::note
Построение мультимодальных эмбеддингов поддерживается с версии Apache Doris 4.1.4. С версии Apache Doris 4.2.1 можно передавать текст непосредственно в поле `text` (`content_type = "text"`) мультимодального объекта JSON и объединять модальности при построении эмбеддинга через `ARRAY<JSON>`.
:::

Для построения мультимодального эмбеддинга передайте объект JSON, описывающий изображение, видео, аудиофайл или текст, заданный непосредственно в объекте. Чтобы объединить данные разных модальностей из одной строки SQL в один вектор, передайте `ARRAY<JSON>`. Перед использованием каждого типа медиа убедитесь, что его поддерживают настроенные провайдер ИИ и модель.

### Провайдеры с поддержкой мультимодальных эмбеддингов {#providers-that-support-multimodal-embedding}

| Провайдер | Поддерживаемые типы медиа | Объединение модальностей (`ARRAY<JSON>`) |
| --- | --- | --- |
| `voyageai` | Изображения (`image/`), видео (`video/`), текст (`text`) | Не поддерживается |
| `qwen` | Изображения (`image/`), видео (`video/`), текст (`text`) | Поддерживается |
| `jina` | Изображения (`image/`), видео (`video/`), текст (`text`) | Не поддерживается |
| `gemini` | Изображения (`image/`), видео (`video/`), аудио (`audio/`), текст (`text`) | Не поддерживается |

При попытке построить мультимодальный эмбеддинг через любого другого провайдера Doris выдаёт ошибку `<provider> does not support multimodal Embed feature.` Если провайдер не поддерживает переданный тип медиа, Doris выдаёт ошибку `<provider> only supports <types> multimodal embed, got <type>`. Если провайдер не поддерживает объединение модальностей, при вызове с `ARRAY<JSON>` Doris выдаёт ошибку `<provider> does not support fused multimodal Embed feature.`

При объединении модальностей через `ARRAY<JSON>` каждый массив соответствует одной строке SQL. Массив должен быть непустым и не может содержать `NULL` или элементы JSON, отличные от объектов.

## Синтаксис {#syntax}

С версии 4.1.5 в ресурсе ИИ можно настроить отдельные группы параметров модели `ai.embed.*` и `ai.embed.mm.*` для текстовых и мультимодальных эмбеддингов. Для текстового ввода Doris сначала проверяет группу для текстовых эмбеддингов, затем общую группу. Для мультимодальных данных в формате `JSON` и `ARRAY<JSON>` (с версии 4.2.1) Doris по порядку проверяет группу для мультимодальных эмбеддингов, группу для текстовых эмбеддингов и общую группу. Требования см. в разделе [«Настройка ресурса ИИ»](../overview.md#dedicated-embedding-model-configuration-since-415).

```sql
EMBED([<resource_name>], <input>)
```

## Параметры {#parameters}

| Параметр          | Описание |
| ----------------- | ----------- |
| `<resource_name>` | Необязательный параметр. Ресурс ИИ, с помощью которого строится эмбеддинг. Если параметр опущен, Doris использует ресурс, заданный переменной сеанса `default_ai_resource`. |
| `<input>`         | Данные для построения эмбеддинга. Для текстового эмбеддинга передайте строку, для мультимодального — объект JSON, для объединения модальностей — `ARRAY<JSON>`. |

Мультимодальный объект JSON содержит следующие поля.

| Поле | Обязательное | Описание |
| ----- | -------- | ----------- |
| `uri` | Если `content_type` имеет значение `image/`, `video/` или `audio/` | URL с протоколом `http://` или `https://` либо URI S3-совместимого хранилища вида `s3://<bucket>/<key>`. |
| `content_type` | Да | Тип MIME медиафайла. Распознаются значения с префиксом `image/`, `video/` или `audio/`, а также значение `"text"` без учёта регистра. Провайдер ИИ и модель должны поддерживать указанный тип медиа. |
| `text` | Если `content_type` имеет значение `"text"` | Текст для построения эмбеддинга, заданный непосредственно в объекте. Строка должна быть непустой. |
| `endpoint` | Для URI S3-совместимого хранилища | Конечная точка S3-совместимого хранилища. |
| `region` | Для URI S3-совместимого хранилища | Регион хранилища. |
| `ak` | Нет | Ключ доступа для аутентификации по AK/SK. |
| `sk` | Нет | Секретный ключ для аутентификации по AK/SK. |
| `role_arn` | Нет | ARN роли IAM для аутентификации с помощью роли. |
| `external_id` | Нет | Внешний идентификатор, используемый при принятии роли IAM. |

Для URL с протоколом HTTP или HTTPS достаточно указать `uri` и `content_type`. Для URI S3-совместимого хранилища Doris использует учётные данные хранилища, чтобы создать предварительно подписанный URL. Поддерживаются оба способа аутентификации — по AK/SK и с помощью роли IAM.

Срок действия предварительно подписанного URL задаётся переменной сеанса `file_presigned_url_ttl_seconds` в секундах. Значение по умолчанию — `3600` (1 час). Если медиафайлы велики и провайдеру нужно больше времени для их загрузки, увеличьте это значение.

```sql
SET file_presigned_url_ttl_seconds = 7200;
```

При текстовом вводе `EMBED` использует группу параметров подключения `ai.embed.*` ресурса, если она настроена полностью. В противном случае используется общая группа `ai.*`. Для мультимодальных данных в формате JSON функция проверяет по порядку группы `ai.embed.mm.*`, `ai.embed.*` и общую группу `ai.*`. В каждую группу входят `endpoint`, `provider_type`, `model_name` и `api_key` (необязателен для `LOCAL`). При выборе учитываются только полностью настроенные группы. Выбранные провайдер и модель должны поддерживать тип входных данных. Если у ресурса заданы только параметры эмбеддингов, его можно использовать для соответствующих вызовов `EMBED`. См. раздел [«Отдельные параметры для эмбеддингов»](../../../../ai/ai-function-overview.md#dedicated-embedding-properties).

## Возвращаемое значение {#return-value}

Функция возвращает сгенерированный вектор типа `ARRAY<FLOAT>`.

Если входное значение равно NULL, функция возвращает NULL.

Размерность и значения компонентов вектора зависят от провайдера ИИ и модели.

## Примеры для мультимодальных данных {#multimodal-examples}

В следующем примере строится эмбеддинг для изображения, доступного по URL с протоколом HTTPS.

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "uri": "https://example.com/images/product.png",
            "content_type": "image/png"
        }' AS JSON)
    )
) AS image_embedding_dimension;
```

```text
+---------------------------+
| image_embedding_dimension |
+---------------------------+
|                      2560 |
+---------------------------+
```

В следующем примере видео считывается из S3-совместимого хранилища с аутентификацией по AK/SK.

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "uri": "s3://example-bucket/videos/demo.mp4",
            "content_type": "video/mp4",
            "endpoint": "s3.us-east-1.amazonaws.com",
            "region": "us-east-1",
            "ak": "<access_key>",
            "sk": "<secret_key>"
        }' AS JSON)
    )
) AS video_embedding_dimension;
```

```text
+---------------------------+
| video_embedding_dimension |
+---------------------------+
|                      2560 |
+---------------------------+
```

Для аутентификации вместо AK/SK можно использовать роль IAM. В следующем примере строится эмбеддинг изображения.

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "uri": "s3://example-bucket/images/product.png",
            "content_type": "image/png",
            "endpoint": "s3.us-east-1.amazonaws.com",
            "region": "us-east-1",
            "role_arn": "arn:aws:iam::<account_id>:role/<role_name>",
            "external_id": "<external_id>"
        }' AS JSON)
    )
) AS image_embedding_dimension;
```

```text
+---------------------------+
| image_embedding_dimension |
+---------------------------+
|                      3072 |
+---------------------------+
```

Передайте текст непосредственно в мультимодальном объекте JSON (`content_type = "text"`).

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "content_type": "text",
            "text": "Multimodal vector search"
        }' AS JSON)
    )
) AS text_embedding_dimension;
```

```text
+--------------------------+
| text_embedding_dimension |
+--------------------------+
|                     2560 |
+--------------------------+
```

Передайте `ARRAY<JSON>`, чтобы объединить данные разных модальностей из одной строки в один вектор.

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST(
            json_array(
                CAST('{"content_type": "text", "text": "Multimodal vector search"}' AS JSON),
                CAST('{"content_type": "image/jpeg", "uri": "https://example.com/images/product.jpg"}' AS JSON)
            ) AS ARRAY<JSON>
        )
    )
) AS fused_embedding_dimension;
```

```text
+---------------------------+
| fused_embedding_dimension |
+---------------------------+
|                      2560 |
+---------------------------+
```

Выше показаны примеры результатов. Фактическая размерность эмбеддинга зависит от заданных в настройках провайдера и модели.

## Пример для текста {#text-example}

В следующей таблице приведён пример корпоративного кодекса поведения.

```sql
CREATE TABLE knowledge_base (
    id BIGINT,
    title STRING,
    content STRING,
    embedding ARRAY<FLOAT> COMMENT 'Generated embedding vectors by the EMBED function'
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 4
PROPERTIES (
    "replication_num" = "1"
);

SET default_ai_resource = 'embed_resource_name';

-- `embedding` is the embedding vector generated by the function EMBED according to the corresponding tag of the content.
INSERT INTO knowledge_base (id, title, content, embedding) VALUES
(1, "Travel Reimbursement Policy",
    "Employees must submit a reimbursement request within 7 days after the business trip, with invoices and travel approval attached.",
    EMBED("travel reimbursement policy")),
(2, "Leave Policy",
    "Employees must apply for leave in the system in advance. If the leave is longer than three days, approval from the direct manager is required.",
    EMBED("leave request policy")),
(3, "VPN User Guide",
    "To access the internal network, employees must use VPN. For the first login, download and install the client and configure the certificate.",
    EMBED("VPN guide intranet access")),
(4, "Meeting Room Reservation",
    "Meeting rooms can be reserved in advance through the OA system, with time and number of participants specified.",
    EMBED("meeting room booking reservation")),
(5, "Procurement Request Process",
    "Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required.",
    EMBED("procurement request process finance"));
```

Векторизация текста позволяет выполнять, например, следующие операции.

1. Поиск ответов на вопросы (с помощью `COSINE_DISTANCE`)
```sql
SELECT 
    id, title, content,
    COSINE_DISTANCE(embedding, EMBED("How to apply for travel reimbursement?")) AS score
FROM knowledge_base
ORDER BY score ASC
LIMIT 2;
```

```text
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+--------------------+
| id   | title                       | content                                                                                                                                 | score              |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+--------------------+
|    1 | Travel Reimbursement Policy | Employees must submit a reimbursement request within 7 days after the business trip, with invoices and travel approval attached.        | 0.4463210454563673 |
|    5 | Procurement Request Process | Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required. | 0.5726841578491431 |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+--------------------+
```

2. Поиск совпадений при анализе проблемы (с помощью `L2_DISTANCE`)
```sql
SELECT 
    id, title, content,
    L2_DISTANCE(embedding, EMBED("How to access the company intranet")) AS distance
FROM knowledge_base
ORDER BY distance ASC
LIMIT 2;
```

```text
+------+-----------------------------+---------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
| id   | title                       | content                                                                                                                                     | distance           |
+------+-----------------------------+---------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
|    3 | VPN User Guide              | To access the internal network, employees must use VPN. For the first login, download and install the client and configure the certificate. | 0.5838271122253775 |
|    1 | Travel Reimbursement Policy | Employees must submit a reimbursement request within 7 days after the business trip, with invoices and travel approval attached.            |  1.272394695975331 |
+------+-----------------------------+---------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
```

3. Поиск релевантных текстов и подбор рекомендаций по содержанию статей (с помощью `INNER PRODUCT`)
```sql
SELECT 
    id, title, content,
    INNER_PRODUCT(embedding, EMBED("Leave system request leader approval")) AS score
FROM knowledge_base
WHERE id != 2
ORDER BY score DESC
LIMIT 2;
```

```text
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+---------------------+
| id   | title                       | content                                                                                                                                 | score               |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+---------------------+
|    5 | Procurement Request Process | Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required. |    0.33268885332504 |
|    4 | Meeting Room Reservation    | Meeting rooms can be reserved in advance through the OA system, with time and number of participants specified.                         | 0.29224032230852487 |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+---------------------+
```

4. Поиск материалов с минимальными различиями (с помощью `L1_DISTANCE`)
```sql
SELECT 
    id, title, content,
    L1_DISTANCE(embedding, EMBED("Procurement application process")) AS distance
FROM knowledge_base
ORDER BY distance ASC
LIMIT 3;
```

```text
+------+-----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
| id   | title                       | content                                                                                                                                        | distance           |
+------+-----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
|    5 | Procurement Request Process | Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required.        |  18.66882028897362 |
|    4 | Meeting Room Reservation    | Meeting rooms can be reserved in advance through the OA system, with time and number of participants specified.                                |  30.90449328294426 |
|    2 | Leave Policy                | Employees must apply for leave in the system in advance. If the leave is longer than three days, approval from the direct manager is required. | 31.060405636536416 |
+------+-----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
```
