---
{
    "title": "Практическое руководство по векторным индексам",
    "sidebar_label": "Практическое руководство",
    "language": "ru",
    "description": "Полное руководство по работе с векторными индексами (ANN) в Apache Doris. Создание таблиц и индексов, загрузка данных, выполнение запросов, настройка и устранение неполадок.",
    "keywords": [
        "векторный индекс Doris",
        "индекс ANN",
        "HNSW",
        "IVF",
        "поиск по векторам",
        "векторный поиск",
        "семантический поиск",
        "RAG",
        "косинусное сходство",
        "полнота векторного поиска",
        "BUILD INDEX"
    ]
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

<!-- Knowledge type: Operational guide / End-to-end workflow -->
<!-- Applicable scenarios: Launching vector retrieval / Performance tuning / Troubleshooting -->

Это руководство предназначено для тех, кто развёртывает векторный поиск (ANN) в Apache Doris. Оно охватывает весь процесс от проектирования таблицы до настройки запросов и устранения неполадок. Если вы рассматриваете перенос семантического поиска, RAG или отбора кандидатов для рекомендательных систем в Doris, воспользуйтесь описанной здесь последовательностью действий.

## Быстрая навигация {#quick-navigation}

| Что вы хотите сделать | Раздел |
|---|---|
| Проверить, соответствуют ли версия Doris и модель таблицы требованиям | [Предварительные требования и ограничения](#prerequisites-and-limitations) |
| Выбрать между индексами HNSW и IVF | [Сценарии использования и выбор индекса](#applicable-scenarios-and-index-selection) |
| Пройти весь процесс от создания таблицы и загрузки данных до выполнения запросов | [Полный рабочий процесс](#end-to-end-operational-workflow) |
| Выполнить сортировку по косинусному сходству | [Использование косинусного сходства](#using-cosine-similarity) |
| Повысить полноту поиска / снизить задержку | [Настройка запросов и построения индекса](#query-and-build-tuning) |
| Устранить проблемы с использованием индекса, низкой полнотой поиска или сбоями загрузки данных | [Типичные неполадки и их устранение](#common-troubleshooting) |

---

## Сценарии использования и выбор индекса {#applicable-scenarios-and-index-selection}

<!-- Knowledge type: Architectural selection decision -->

Начиная с Apache Doris 4.x поддерживаются векторные индексы ANN для приближённого поиска ближайших соседей. Их часто используют в следующих задачах.

- Семантический поиск
- Поиск данных для дополнения контекста в RAG
- Отбор кандидатов в рекомендательных системах
- Поиск изображений или мультимодальный поиск
- Обнаружение аномалий

### Сравнение типов индексов {#index-type-comparison}

| Тип индекса | Полнота поиска | Производительность запросов в реальном времени | Скорость построения | Использование памяти | Сценарий использования |
|---|---|---|---|---|---|
| `hnsw` | Высокая | Хорошая | Низкая | Повышенное | Поиск в реальном времени с низкой задержкой |
| `ivf` | Средняя | Более высокая | Высокая | Более экономное | Большие наборы данных |
| `ivf_on_disk` | Средняя | Средняя | Высокая | Наиболее экономное | Очень большие объёмы данных при ограниченной памяти |

### Поддерживаемые функции расстояния {#supported-distance-functions}

| Функция | Направление сортировки | Описание |
|---|---|---|
| `l2_distance_approximate` | `ORDER BY ... ASC` | Евклидово расстояние. Чем оно меньше, тем выше сходство |
| `inner_product_approximate` | `ORDER BY ... DESC` | Скалярное произведение. Чем больше значение, тем выше сходство |

> Косинусное сходство нельзя настроить напрямую через `metric_type="cosine"`. Для его реализации нужно нормализовать векторы и использовать скалярное произведение. Подробнее см. в разделе [Использование косинусного сходства](#using-cosine-similarity).

---

## Предварительные требования и ограничения {#prerequisites-and-limitations}

<!-- Knowledge type: Environment requirements -->
<!-- Applicable scenarios: Pre-deployment check -->

Перед использованием индексов ANN проверьте требования к версии Doris, модели таблицы и векторам.

| Что проверить | Требование |
|---|---|
| Версия Doris | `>= 4.0.0` |
| Модель таблицы | `DUPLICATE KEY`. Модель `UNIQUE KEY` поддерживается с версии 4.1.4 при включённом режиме merge-on-write |
| Тип столбца с векторами | `ARRAY<FLOAT> NOT NULL` |
| Размерность векторов | Размерность загружаемых векторов должна совпадать со значением параметра `dim` индекса |

Минимальный пример создания таблицы

```sql
CREATE TABLE document_vectors (
    id BIGINT NOT NULL,
    embedding ARRAY<FLOAT> NOT NULL
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 8
PROPERTIES ("replication_num" = "1");
```

---

## Полный рабочий процесс {#end-to-end-operational-workflow}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: First-time deployment of vector retrieval -->

Рабочий процесс состоит из 4 шагов. Сначала создайте таблицу, затем настройте индекс и загрузите данные. После этого постройте индекс и отслеживайте его состояние.

### Шаг 1. Создание таблицы с векторами {#step-1-create-the-vector-table}

Таблицу можно создать двумя способами. Выбор зависит от объёма данных и режима загрузки.

| Способ | Преимущества | Недостатки | Рекомендуемый сценарий |
|---|---|---|---|
| Определить индекс ANN непосредственно при создании таблицы | Данные доступны для запросов сразу после записи | Более медленная загрузка данных | Небольшие объёмы, потоковая загрузка |
| Сначала создать таблицу и загрузить данные, затем выполнить `CREATE INDEX` + `BUILD INDEX` | Более быстрая загрузка данных, возможность выбрать время построения | Требуется дополнительный шаг построения | Пакетная загрузка больших объёмов данных |

В этом примере индекс ANN объявлен в команде создания таблицы.

```sql
CREATE TABLE document_vectors (
    id BIGINT NOT NULL,
    title VARCHAR(500),
    content TEXT,
    category VARCHAR(100),
    embedding ARRAY<FLOAT> NOT NULL,
    INDEX idx_embedding (embedding) USING ANN PROPERTIES (
        "index_type" = "hnsw",
        "metric_type" = "l2_distance",
        "dim" = "768"
    )
)
ENGINE = OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 8
PROPERTIES ("replication_num" = "1");
```

### Шаг 2. Настройка параметров векторного индекса {#step-2-configure-vector-index-parameters}

<!-- Knowledge type: Configuration parameters -->

Общие параметры

| Параметр | Значения | Описание |
|---|---|---|
| `index_type` | `hnsw` / `ivf` / `ivf_on_disk` | Тип индекса |
| `metric_type` | `l2_distance` / `inner_product` | Метрика расстояния |
| `dim` | Целое число | Размерность вектора |
| `quantizer` | `flat` / `sq8` / `sq4` / `pq` | Метод квантования (необязательно) |

Параметры HNSW

| Параметр | Значение по умолчанию | Описание |
|---|---|---|
| `max_degree` | `32` | Максимальное число соседей для каждого узла |
| `ef_construction` | `40` | Ширина поиска при построении |

Общие параметры для `ivf` и `ivf_on_disk`

| Параметр | Значение по умолчанию | Описание |
|---|---|---|
| `ivf_cluster_rows` | `384`, если `nlist` не задан | Целевое число непустых векторов на кластер в каждом сегменте (от 1 до 65536) |
| `nlist` | Не задаётся при адаптивном выборе числа кластеров | Необязательное фиксированное число кластеров. Несовместимо с `ivf_cluster_rows` |

Создать индекс для существующей таблицы можно следующей командой.

```sql
CREATE INDEX idx_embedding ON document_vectors (embedding) USING ANN PROPERTIES (
    "index_type" = "hnsw",
    "metric_type" = "l2_distance",
    "dim" = "768",
    "max_degree" = "64",
    "ef_construction" = "128"
);
```

### Шаг 3. Загрузка данных {#step-3-ingest-data}

При пакетной загрузке соблюдайте следующий порядок.

1. Создайте таблицу, **отложив построение индекса**
2. Загрузите данные пакетами (Stream Load / S3 TVF / SDK)
3. Постройте индекс для всех данных после завершения загрузки

В производственной среде предпочтительна пакетная загрузка по этой схеме. Она позволяет существенно сократить время загрузки данных.

### Шаг 4. Построение индекса и отслеживание его состояния {#step-4-build-the-index-and-monitor}

Если индекс создаётся после загрузки данных, его построение нужно запустить вручную.

```sql
BUILD INDEX idx_embedding ON document_vectors;

SHOW BUILD INDEX WHERE TableName = "document_vectors";
```

Задача построения индекса может иметь состояние `PENDING`, `RUNNING`, `FINISHED` или `CANCELLED`.

---

## Шаблоны запросов {#query-patterns}

<!-- Knowledge type: Operational examples -->

### Поиск ближайших соседей (TopN) {#topn-nearest-neighbor-search}

```sql
SELECT id, title,
       l2_distance_approximate(embedding, [0.1, 0.2, ...]) AS dist
FROM document_vectors
ORDER BY dist
LIMIT 10;
```

### Поиск в заданном диапазоне {#range-search}

```sql
SELECT id, title
FROM document_vectors
WHERE l2_distance_approximate(embedding, [0.1, 0.2, ...]) < 0.5;
```

### Гибридный поиск с условиями фильтрации {#hybrid-search-with-filter-conditions}

```sql
SELECT id, title,
       l2_distance_approximate(embedding, [0.1, 0.2, ...]) AS dist
FROM document_vectors
WHERE category = 'AI'
ORDER BY dist
LIMIT 10;
```

При гибридном поиске Doris использует **предварительную фильтрацию** для баланса между производительностью и полнотой поиска.

---

## Использование косинусного сходства {#using-cosine-similarity}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Business metric is cosine -->

Индексы ANN не поддерживают прямую настройку `metric_type="cosine"`. Для сортировки по косинусному сходству выполните следующие шаги.

1. Выполните L2-нормализацию векторов перед загрузкой данных (преобразуйте их в единичные векторы)
2. При создании индекса ANN используйте `metric_type="inner_product"`
3. В запросах используйте `inner_product_approximate(...)` и сортируйте с помощью `ORDER BY ... DESC`

**Принцип работы**

- `cos(x, y) = (x · y) / (||x|| · ||y||)`
- После нормализации `||x|| = ||y|| = 1`, поэтому `cos(x, y) = x · y`

В пространстве единичных векторов сортировка по косинусному сходству эквивалентна сортировке по скалярному произведению.

---

## Настройка запросов и построения индекса {#query-and-build-tuning}

<!-- Knowledge type: Performance tuning -->
<!-- Applicable scenarios: Recall not meeting requirements / Latency too high -->

### Параметры запросов {#query-parameters}

| Тип индекса | Параметр настройки | Влияние |
|---|---|---|
| HNSW | `hnsw_ef_search` | Чем больше значение, тем выше полнота поиска и задержка |
| IVF | По умолчанию используется `ivf_nprobe_ratio`. Положительное значение `ivf_nprobe` имеет приоритет | Поиск по большему числу списков может повысить полноту поиска ценой увеличения задержки |

```sql
SET hnsw_ef_search = 100;
SET ivf_nprobe_ratio = 0.1;
SET optimize_index_scan_parallelism = true;
```

### Рекомендации по построению {#build-recommendations}

1. Для больших объёмов данных сначала выполните компактацию, затем запустите окончательное построение индекса
2. При фиксированном `nlist` проверяйте полноту поиска после изменения размеров сегментов
3. Проведите A/B-тесты с несколькими наборами параметров на одном и том же наборе данных

### Оценка потребности в ресурсах {#capacity-estimation}

- Оцените объём памяти для векторов по формуле `dim * 4 bytes * row_count`
- Прибавьте объём памяти, необходимый для структуры индекса ANN
- Зарезервируйте память для невекторных столбцов и операторов выполнения запросов

Оценки для одноузловых и распределённых развёртываний при объёмах 10M / 100M приведены в разделе [Тесты производительности на больших объёмах данных](./performance-large-scale.md).

---

## Управление индексами {#index-management}

<!-- Knowledge type: Operational commands -->

Основные команды SQL для управления индексами

```sql
-- View the index list
SHOW INDEX FROM document_vectors;

-- View data scale
SHOW DATA ALL FROM document_vectors;

-- Drop the index
ALTER TABLE document_vectors DROP INDEX idx_embedding;
```

Для изменения параметров индекса рекомендуется **удалить старый индекс и построить его заново**.

---

## Типичные неполадки и их устранение {#common-troubleshooting}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Troubleshooting -->

### Индекс не используется {#index-not-taking-effect}

Выполните проверки в следующем порядке.

1. Проверьте наличие индекса командой `SHOW INDEX`
2. Убедитесь, что построение завершилось, с помощью `SHOW BUILD INDEX`
3. Проверьте, что в запросе используется функция расстояния с суффиксом `_approximate`

### Низкая полнота поиска {#low-recall}

| Что проверить | Рекомендация |
|---|---|
| Параметры HNSW | Увеличьте `max_degree`, `ef_construction`, `hnsw_ef_search` |
| Параметры поиска по спискам IVF | Увеличьте `ivf_nprobe_ratio` или задайте положительное значение `ivf_nprobe` |
| Размер сегментов | Перестройте индекс после компактации |

### Высокая задержка запросов {#high-query-latency}

| Что проверить | Рекомендация |
|---|---|
| Холодные и прогретые запросы | Время загрузки индекса различается. Индекс можно прогреть после запуска сервиса |
| Слишком большое значение `hnsw_ef_search` | Уменьшите его до подходящего уровня, чтобы снизить задержку |
| Параллельное сканирование не включено | Установите `optimize_index_scan_parallelism = true` |
| Высокая нагрузка на память BE | Проверьте использование памяти BE и работу GC |

### Сбой загрузки данных {#ingestion-failure}

| Типичная причина | Рекомендация |
|---|---|
| Несоответствие размерностей | Проверьте, совпадает ли размерность загружаемых векторов с параметром индекса `dim` |
| В векторном столбце встречается NULL | На стороне приложения замените NULL или отфильтруйте такие значения |
| Неверный формат массива, представляющего вектор | Проверьте формат JSON или данных, передаваемых через Stream Load |

---

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Frequently asked questions -->

**Вопрос 1. Можно ли использовать индексы ANN в таблицах UNIQUE KEY или AGGREGATE KEY?**

Начиная с версии 4.1.4 индексы ANN поддерживают модель **DUPLICATE KEY** и модель **UNIQUE KEY** с включённым **merge-on-write** (`enable_unique_key_merge_on_write = "true"`). Таблицы UNIQUE KEY с merge-on-read и таблицы AGGREGATE KEY по-прежнему не поддерживаются. Версии до 4.1.4 поддерживают только модель DUPLICATE KEY.

**Вопрос 2. Можно ли одновременно создавать индексы ANN и инвертированные индексы?**

Да. В одной таблице можно создать как индекс ANN, так и инвертированный индекс. Если совместить фильтрацию по тексту с сортировкой по близости векторов, получится **гибридный поиск**. Такой подход часто используют в RAG при обработке запросов в реальном времени.

**Вопрос 3. Что делать, если нужно использовать косинусное сходство?**

ANN не поддерживает `metric_type="cosine"`. Нормализуйте векторы и используйте `inner_product`, чтобы получить тот же порядок результатов. Подробнее см. в разделе [Использование косинусного сходства](#using-cosine-similarity).

**Вопрос 4. Что делать, если BUILD INDEX завис в состоянии RUNNING?**

Проверьте ход выполнения с помощью `SHOW BUILD INDEX`. Построение индекса для большой таблицы само по себе занимает много времени, поэтому сначала убедитесь, что процесс продолжается в штатном режиме. Если прогресса долго нет, проверьте использование памяти и состояние дисков BE.

**Вопрос 5. Как изменить параметры индекса ANN?**

Менять параметры уже созданного индекса ANN нельзя. Рекомендуется **сначала выполнить DROP INDEX, затем CREATE INDEX с новыми параметрами** и в конце запустить BUILD INDEX.
