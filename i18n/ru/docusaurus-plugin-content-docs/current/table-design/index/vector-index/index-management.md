---
{
    "title": "Управление индексами ANN",
    "language": "ru",
    "description": "Полное руководство по созданию, построению, просмотру и удалению векторных индексов ANN в Apache Doris с помощью SQL. Включает описание параметров HNSW, IVF и квантования.",
    "keywords": [
        "индекс ANN",
        "управление векторными индексами",
        "HNSW",
        "IVF",
        "поиск по сходству векторов",
        "векторный поиск в Doris",
        "BUILD INDEX",
        "скалярное квантование SQ",
        "квантование произведением PQ"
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

<!-- Knowledge type: Operation steps + Configuration parameters -->
<!-- Applicable scenarios: Vector retrieval table creation / Index operations / Performance tuning -->

# Управление индексами ANN {#ann-index-management}

Индекс приближённого поиска ближайших соседей (ANN) в Apache Doris позволяет эффективно искать похожие векторы в столбцах с векторами высокой размерности. Начиная с Doris 4.x общий синтаксис операций с индексами поддерживает индексы ANN. В этом документе описаны синтаксис SQL для работы с индексами ANN и параметры этих индексов.

## Быстрая навигация {#quick-navigation}

Выберите раздел в зависимости от задачи.

| Задача | Раздел |
| --- | --- |
| Впервые создать индекс для векторного столбца | [Создание индекса ANN](#create-an-ann-index) |
| Построить индекс офлайн по существующим данным | [Построение индекса ANN](#build-an-ann-index) |
| Просмотреть существующие индексы и значения их параметров | [Просмотр индекса ANN](#view-an-ann-index) |
| Удалить индексы, которые больше не нужны | [Удаление индекса ANN](#drop-an-ann-index) |
| Выбрать алгоритм, например HNSW или IVF, либо квантователь | [Параметры индекса](#index-parameters) |

## Предварительные условия {#prerequisites}

Перед созданием индекса ANN проверьте следующее.

-   Векторный столбец имеет тип `ARRAY<FLOAT> NOT NULL`.
-   Выбрана подходящая метрика — `l2_distance` (евклидово расстояние) или `inner_product`.
-   Алгоритм индексирования (HNSW, IVF или IVF On-Disk) выбран с учётом объёма данных и требований к полноте поиска и производительности.

## Пустые векторы и индексы сегментов {#empty-vectors-and-segment-indexes}

Начиная с 4.2.1 запись пустых массивов можно разрешить в конфигурации BE. Используйте одинаковые значения параметров на всех BE. Порядок настройки описан в разделе [Конфигурация BE](../../../admin-manual/config/be-config.md).

| Параметр BE | Тип | Значение по умолчанию | Изменяется динамически | Действие |
| --- | --- | --- | --- | --- |
| `enable_ann_index_empty_array` | bool | `false` | Да | Поддерживается с 4.2.1. Разрешает `[]` в столбцах с индексом ANN. Пустые массивы сохраняются в строках данных. Записи индекса для них не создаются. |
| `ann_index_build_min_segment_rows` | int64 | `0` | Да | Минимальное число непустых векторов, необходимое для построения индекса ANN сегмента. Значение должно быть неотрицательным. При `0` дополнительный порог не применяется. Требования алгоритма к обучению сохраняются. |

Размерность непустых векторов должна соответствовать `dim`. Такие векторы не должны содержать элементы со значением `NULL`. Для столбца по-прежнему обязателен тип `ARRAY<FLOAT> NOT NULL`. Поддержка пустых массивов не позволяет создавать индексы ANN для столбцов, допускающих NULL.

Решение о сохранении физического индекса принимается отдельно для каждого сегмента.

- Если в сегменте есть непустые векторы, их количество должно достигать большего из двух значений — `ann_index_build_min_segment_rows` и минимального числа образцов для обучения алгоритма. Иначе построение индекса для этого сегмента пропускается. Пустые массивы при проверке порога не учитываются.
- Начиная с 4.2.1, если в сегменте есть строки данных, но все массивы пусты, сегмент сохраняет пустой индекс без обучения. Поиск ANN возвращает ноль кандидатов и не переключается на полный перебор только из-за того, что индекс пуст. Для ANN TopN это справедливо только тогда, когда `LIMIT + OFFSET` меньше числа строк-кандидатов в сегменте.
- Если в сегменте нет строк данных, индекс не сохраняется.

При пропуске построения сохраняются определение индекса в схеме и все строки данных. Команды `SHOW INDEX` / `SHOW CREATE TABLE` показывают определение индекса на уровне таблицы. По этому выводу нельзя подтвердить наличие физического индекса в каждом сегменте. Если при чтении физический индекс ANN отсутствует, поиск в этом сегменте выполняется полным перебором. Другие ошибки чтения индекса не всегда обрабатываются как ошибка «индекс не найден».

Прежде чем разрешить запись пустых массивов, обновите все FE и BE до 4.2.1 или более поздней версии. После записи таких данных оставьте эту настройку включённой для компакции, перестроения индексов и повторного применения записей WAL механизма Group Commit. Откат к более ранним версиям без поддержки разреженных идентификаторов строк в ANN не поддерживается. Поведение запросов и ограничения сортировки значений NULL описаны в разделе [Пустые векторы и расстояния со значением NULL](./overview.md#empty-vectors-and-null-distances).

## Создание индекса ANN {#create-an-ann-index}

Doris поддерживает два способа создания индекса ANN. Выберите один из них в зависимости от того, загружены ли данные.

| Способ | Когда применяется | Когда строится индекс |
| --- | --- | --- |
| Определить индекс при создании таблицы | Таблица ещё не создана или индекс нужно непрерывно строить по мере записи данных | Синхронно при загрузке данных |
| Создать и построить индекс отдельно | Таблица уже содержит данные, а индекс нужно добавить позже | Асинхронно с помощью `BUILD INDEX` |

### Способ 1. Определение индекса при создании таблицы {#method-1-define-the-index-when-creating-the-table}

Объявите индекс ANN с помощью `INDEX ... USING ANN` после определений столбцов в инструкции `CREATE TABLE`. Индекс строится синхронно по мере загрузки данных.

```sql
CREATE TABLE [IF NOT EXISTS] <table_name> (
    <columns_definition>
    INDEX <index_name> (<vector_column>) USING ANN PROPERTIES (
        "<key>" = "<value>" [, ...]
    )
)
...
```

### Способ 2. Отдельное создание индекса {#method-2-create-the-index-separately}

Чтобы добавить индекс ANN в существующую таблицу, используйте `CREATE INDEX` или `ALTER TABLE ADD INDEX`. Затем постройте индекс по существующим данным с помощью [BUILD INDEX](#build-an-ann-index).

```sql
CREATE INDEX [IF NOT EXISTS] <index_name>
             ON <table_name> (<column_name>)
             USING ANN
             PROPERTIES ("<key>" = "<value>" [, ...])
             [COMMENT '<index_comment>']

-- Or

ALTER TABLE <table_name> ADD INDEX <index_name>(<column_name>)
             USING ANN
             [PROPERTIES ("<key>" = "<value>" [, ...])]
             [COMMENT '<index_comment>']
```

## Параметры индекса {#index-parameters}

Поведение индекса ANN определяется атрибутами в `PROPERTIES`. Они делятся на три категории — общие атрибуты, атрибуты алгоритма индексирования и атрибуты квантователя.

### Общие атрибуты {#general-attributes}

Для всех индексов ANN настраиваются следующие базовые атрибуты.

| Атрибут | Описание | Значение по умолчанию |
| --- | --- | --- |
| `index_type` | Тип индекса ANN. Допустимы `ivf`, `ivf_on_disk`, `hnsw`. | - |
| `metric_type` | Тип метрики. Допустимы `l2_distance` (евклидово расстояние), `inner_product`. | - |
| `dim` | Размерность векторов в столбце | - |
| `quantizer` | Тип квантователя. Допустимы `flat`, `sq4`, `sq8`, `pq`. | `flat` |

### Атрибуты алгоритма индексирования {#index-algorithm-specific-attributes}

#### IVF / IVF On-Disk {#ivf--ivf-on-disk}

| Атрибут | Описание | Значение по умолчанию |
| --- | --- | --- |
| `ivf_cluster_rows` | Целевое число непустых векторов на список в каждом сегменте для `ivf` и `ivf_on_disk` (от 1 до 65536). Задавать вместе с `nlist` нельзя. | `384`, если `nlist` не задан |
| `nlist` | Необязательный параметр, задающий фиксированное число списков для каждого сегмента. Задавать вместе с `ivf_cluster_rows` нельзя. | При адаптивном выборе числа списков не задаётся |

#### HNSW {#hnsw}

| Атрибут | Описание | Значение по умолчанию |
| --- | --- | --- |
| `max_degree` | Максимальное число связей у каждого узла. Влияет на полноту поиска и производительность запросов. | `32` |
| `ef_construction` | Размер очереди кандидатов при построении индекса. Увеличение значения повышает качество графа и увеличивает время построения. | `40` |

### Атрибуты квантователя {#quantizer-specific-attributes}

Параметр `quantizer` задаёт способ сжатия векторов при хранении. В таблице приведены различия между квантователями.

| Квантователь | Описание | Дополнительные параметры |
| --- | --- | --- |
| `flat` | Без квантования. Векторы хранятся в виде исходных 32-битных чисел с плавающей точкой. | Нет |
| `sq4` | Скалярное квантование. Каждая координата хранится в виде 4-битного целого числа, полученного из исходного 32-битного числа с плавающей точкой. | Нет |
| `sq8` | Скалярное квантование. Каждая координата хранится в виде 8-битного целого числа, полученного из исходного 32-битного числа с плавающей точкой. | Нет |
| `pq` | Квантование произведением. Вектор делится на несколько подвекторов, каждый из которых квантуется отдельно. | Обязательны `pq_m` и `pq_nbits` |

#### Дополнительные параметры квантования произведением (PQ) {#extra-parameters-for-product-quantization-pq}

| Атрибут | Описание |
| --- | --- |
| `pq_m` | Число подвекторов. Размерность вектора `dim` должна делиться на `pq_m` без остатка. |
| `pq_nbits` | Число битов на подвектор. В faiss значение `pq_nbits` обычно не должно превышать 24. |

## Примеры создания индексов {#index-creation-examples}

Следующие примеры SQL охватывают распространённые сочетания параметров и могут служить шаблонами.

### Объявление индекса HNSW при создании таблицы {#declare-an-hnsw-index-when-creating-the-table}

```sql
CREATE TABLE tbl_ann (
    id int NOT NULL,
    embedding array<float> NOT NULL,
    INDEX ann_index (embedding) USING ANN PROPERTIES(
        "index_type"="hnsw",
        "metric_type"="l2_distance",
        "dim"="128"
    )
) ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### Индекс IVF {#ivf-index}

```sql
CREATE INDEX ann_ivf_index ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024"
);
```

### Индекс HNSW {#hnsw-index}

```sql
CREATE INDEX ann_hnsw_index ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40"
);
```

### HNSW + SQ {#hnsw--sq}

```sql
CREATE INDEX ann_hnsw_sq ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40",
    "quantizer"="sq8"
);
```

### HNSW + PQ {#hnsw--pq}

```sql
CREATE INDEX ann_hnsw_pq ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40",
    "quantizer"="pq",
    "pq_m"="8",
    "pq_nbits"="8"
);
```

### IVF + SQ {#ivf--sq}

```sql
CREATE INDEX ann_ivf_sq ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024",
    "quantizer"="sq8"
);
```

### IVF + PQ {#ivf--pq}

```sql
CREATE INDEX ann_ivf_pq ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024",
    "quantizer"="pq",
    "pq_m"="8",
    "pq_nbits"="8"
);
```

## Построение индекса ANN {#build-an-ann-index}

Если индекс создан отдельно с помощью `CREATE INDEX` или `ALTER TABLE ADD INDEX`, используйте `BUILD INDEX`, чтобы построить его по существующим данным. Эта операция выполняется **асинхронно**.

### Запуск построения {#trigger-a-build}

```sql
BUILD INDEX <index_name> ON <table_name> [PARTITION (<partition_name> [, ...])]
```

### Отслеживание хода построения {#monitor-build-progress}

Команда `SHOW BUILD INDEX` показывает ход выполнения и состояние задач построения индексов.

```sql
-- View the progress of all BUILD INDEX tasks (a database can be specified)
SHOW BUILD INDEX [FROM db_name];

-- View the progress of BUILD INDEX tasks for a specific table
SHOW BUILD INDEX WHERE TableName = "<table_name>";
```

В примере вывода ниже показаны такие столбцы, как `JobId`, `TableName`, `State` (например, `FINISHED` или `RUNNING`) и `Progress`.

```sql
mysql> show build index where TableName = "sift_1M";
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| JobId         | TableName | PartitionName | AlterInvertedIndexes                                                                                                                                | CreateTime              | FinishTime              | TransactionId | State    | Msg  | Progress |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| 1764579876673 | sift_1M   | sift_1M       | [ADD INDEX idx_test_ann (`embedding`) USING ANN PROPERTIES("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024")],  | 2025-12-01 17:59:54.277 | 2025-12-01 17:59:56.987 | 82            | FINISHED |      | NULL     |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
1 row in set (0.00 sec)
```

### Отмена построения {#cancel-a-build}

Чтобы отменить выполняемую задачу построения индекса, используйте следующую команду.

```sql
CANCEL BUILD INDEX ON <table_name> [(<job_id> [, ...])]
```

## Просмотр индекса ANN {#view-an-ann-index}

Сведения об индексе можно просмотреть с помощью `SHOW INDEX` или `SHOW CREATE TABLE`.

```sql
SHOW INDEX[ES] FROM [<db_name>.]<table_name> [FROM <db_name>]

-- Or

SHOW CREATE TABLE [<db_name>.]<table_name>
```

В примере вывода `SHOW INDEX` показаны такие столбцы, как `Table`, `Key_name`, `Index_type` (для индексов ANN имеет значение `ANN`) и `Properties` (содержит полную конфигурацию индекса).

```sql
mysql> SHOW INDEX FROM sift_1M;
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
| Table   | Non_unique | Key_name     | Seq_in_index | Column_name | Collation | Cardinality | Sub_part | Packed | Null | Index_type | Comment | Properties                                                                             |
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
| sift_1M |            | idx_test_ann |              | embedding   |           |             |          |        |      | ANN        |         | ("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024") |
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
1 row in set (0.01 sec)
```

## Удаление индекса ANN {#drop-an-ann-index}

Чтобы удалить существующий индекс ANN, используйте `DROP INDEX` или `ALTER TABLE DROP INDEX`.

```sql
DROP INDEX [IF EXISTS] <index_name> ON [<db_name>.]<table_name>

-- Or

ALTER TABLE [<db_name>.]<table_name> DROP INDEX <index_name>
```
