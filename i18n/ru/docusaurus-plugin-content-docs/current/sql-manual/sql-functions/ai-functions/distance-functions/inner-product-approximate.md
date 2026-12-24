---
{
    "title": "INNER_PRODUCT_APPROXIMATE",
    "language": "ru",
    "description": "Приближённое вычисление скалярного произведения. Если для соответствующего столбца с массивами построен ANN-индекс, результат функции можно получить из индекса."
}
---

## Описание {#description}

Приближённый вариант функции `inner_product`. Если для соответствующего столбца с массивами построен ANN-индекс, результат функции можно получить из индекса.

## Синтаксис {#syntax}

```sql
INNER_PRODUCT_APPROXIMATE(<array1>, <array2>)
```

## Параметры {#parameters}

| Параметр | Описание |
| -- | -- |
| `<array1>` | Первый вектор. Поддерживаемые типы элементов массива — TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT и DOUBLE. Непустой массив не должен содержать элементы со значением `NULL`. С версии 4.2.1 в качестве аргумента можно передать `NULL` вместо массива или пустой массив (`[]`). |
| `<array2>` | Второй вектор. Поддерживаемые типы элементов массива — TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT и DOUBLE. Непустой массив не должен содержать элементы со значением `NULL`. С версии 4.2.1 в качестве аргумента можно передать `NULL` вместо массива или пустой массив (`[]`). |

Если оба массива непустые, число элементов в них должно совпадать.

## Возвращаемое значение {#return-value}

Функция возвращает скалярное произведение двух векторов в виде значения типа `FLOAT`, допускающего NULL. При обработке входных массивов действуют следующие правила.

- Если в качестве любого из аргументов передан `NULL` или пустой массив (`[]`), функция возвращает `NULL`. Это относится и к парам `NULL`/`NULL` и `[]`/`[]`.
- Непустой массив с элементом `NULL` вызывает ошибку. Ошибка возникает и в том случае, если другой аргумент — `NULL` или `[]`.
- Два непустых массива с разным числом элементов вызывают ошибку.

С версии 4.2.1 результат может принимать значение NULL. Если вместо массива передан `NULL` или массив пуст, функция возвращает `NULL`. В версиях до 4.2.1 тип результата — `FLOAT` без поддержки NULL. При передаче `NULL` вместо массива возникает ошибка, например `First argument for function inner_product_approximate cannot be null`. При передаче пустого массива возникает ошибка из-за несовпадения числа элементов, если другой массив непуст.

Условия использования ANN-индекса и особенности выполнения запросов описаны в [обзоре векторного поиска](../../../../table-design/index/vector-index/overview.md#empty-vectors-and-null-distances).

## Примеры {#examples}

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT "",
  INDEX ann_index (embedding) USING ANN PROPERTIES(
      "index_type"="hnsw",
      "metric_type"="inner_product",
      "dim"="128",
      "quantizer"="flat"
  )
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);
```

```sql
INSERT INTO sift_1M
SELECT *
FROM S3(
  "uri" = "https://selectdb-customers-tools-bj.oss-cn-beijing.aliyuncs.com/sift_database.tsv",
  "format" = "csv");
```

Следующий запрос выполняет поиск top-N методом ANN. ANN-индекс может ускорить такой поиск.

```sql
SELECT id,
       inner_product_approximate(embedding,
[0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2]
) AS distance
FROM   sift_1M
ORDER  BY distance DESC
LIMIT  10 
```
Результат

```text
+--------+----------+
| id     | distance |
+--------+----------+
| 178811 |   236430 |
| 177646 |   234617 |
| 181997 |   234301 |
| 821938 |   234211 |
| 181605 |   234026 |
| 716433 |   232980 |
| 807785 |   232551 |
| 358802 |   232390 |
| 279356 |   232177 |
| 153488 |   231871 |
+--------+----------+
10 rows in set (0.04 sec)
```

Если входной массив содержит элемент `NULL`, функция возвращает ошибку.

```sql
SELECT INNER_PRODUCT_APPROXIMATE([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function inner_product_approximate cannot have null
```

С версии 4.2.1 при передаче пустого массива или `NULL` функция возвращает `NULL`.

```sql
SELECT INNER_PRODUCT_APPROXIMATE(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       INNER_PRODUCT_APPROXIMATE(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
