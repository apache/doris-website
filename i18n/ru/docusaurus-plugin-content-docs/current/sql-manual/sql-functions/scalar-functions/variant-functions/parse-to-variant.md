---
{
    "title": "PARSE_TO_VARIANT",
    "language": "ru",
    "description": "Разбирает одно полное значение JSON из текста или выражения JSON/JSONB и преобразует его в типизированное значение VARIANT."
}
---

## Описание {#description}

`PARSE_TO_VARIANT` разбирает одно полное значение JSON и преобразует его в `VARIANT`. Функция принимает объекты JSON, массивы, строки, числа, логические значения и литерал JSON `null`. Функция доступна начиная с Doris 4.1.4. На этой странице описано её поведение в Doris 5.0.0 и более поздних версиях. Ошибки разбора, перечисленные в разделе [Возвращаемое значение](#return-value), возникают начиная с Doris 4.2.0.

## Синтаксис {#syntax}

```sql
PARSE_TO_VARIANT(<json_value>)
```

## Параметры {#parameters}

| Параметр | Описание |
| --- | --- |
| `<json_value>` | Выражение типа `CHAR`, `VARCHAR` или `STRING`, содержащее одно полное значение JSON, либо выражение типа `JSON`/`JSONB`. Входное значение JSON/JSONB сначала преобразуется в текст JSON, а затем разбирается с получением значения типа VARIANT. |

## Возвращаемое значение {#return-value}

Возвращает значение типа `VARIANT`.

- Если на вход передать SQL `NULL`, функция вернёт SQL `NULL`.
- Для литерала JSON `null` функция возвращает значение `null` типа VARIANT. Оно отличается от SQL `NULL`.
- Запрос завершается с ошибкой при разборе некорректного JSON (в том числе пустой строки SQL `''`) или если число выходит за пределы диапазона, поддерживаемого парсером.
- Запрос также завершается с ошибкой, если в объекте есть повторяющиеся ключи, длина ключа превышает `variant_max_json_key_length` байт (параметр конфигурации BE, по умолчанию 255), глубина вложенности превышает 128 уровней или входные данные содержат некорректные последовательности UTF-8.
- Чтобы получить пустой объект, используйте `PARSE_TO_VARIANT('{}')`, а чтобы получить пустое строковое значение — `PARSE_TO_VARIANT('""')`.

:::info Версия
Эти ошибки разбора возникают начиная с Doris 4.2.0. В ветке 4.2.x все перечисленные ошибки возникают только тогда, когда параметр конфигурации FE `enable_variant_v2` имеет значение `true`. До версии 4.2.0 некорректный текст JSON, в том числе JSON с числом вне допустимого диапазона, возвращается в виде строки типа VARIANT. Такой текст приводит к ошибке запроса, только если параметр конфигурации BE `variant_throw_exeception_on_invalid_json` (удалён в версии 4.2.0) имеет значение `true`. Для пустой строки возвращается пустой объект `{}`.
:::

## Пример {#example}

Разберите текст JSON.

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"id": 42, "tags": ["doris", "sql"]}')
           AS STRING
       ) AS value;
```

```text
+----------------------------------+
| value                            |
+----------------------------------+
| {"id":42,"tags":["doris","sql"]} |
+----------------------------------+
```

Разберите выражение JSON/JSONB.

```sql
SELECT CAST(
           PARSE_TO_VARIANT(CAST('{"id": 42}' AS JSON))
           AS STRING
       ) AS value;
```

```text
+-----------+
| value     |
+-----------+
| {"id":42} |
+-----------+
```

Извлеките значение и приведите его к конкретному типу SQL с помощью CAST.

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"user": {"id": 42}}')['user']['id']
           AS BIGINT
       ) AS user_id;
```

```text
+---------+
| user_id |
+---------+
|      42 |
+---------+
```

При передаче SQL `NULL` функция возвращает SQL `NULL`.

```sql
SELECT PARSE_TO_VARIANT(NULL) IS NULL AS is_sql_null;
```

```text
+-------------+
| is_sql_null |
+-------------+
|           1 |
+-------------+
```

Разберите пустой объект JSON и строку JSON без символов.

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{}')) AS object_type,
       LENGTH(CAST(PARSE_TO_VARIANT('""') AS STRING)) AS string_length;
```

```text
+-------------+---------------+
| object_type | string_length |
+-------------+---------------+
| object      |             0 |
+-------------+---------------+
```

Повторяющиеся ключи приводят к ошибке.

```sql
SELECT PARSE_TO_VARIANT('{"id": 1, "id": 2}');
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = [INVALID_ARGUMENT]Parse json document failed at row 0, error: [INVALID_ARGUMENT]Duplicate Variant object key
```

## Примечания по использованию {#usage-notes}

- Используйте [TRY_PARSE_TO_VARIANT](./try-parse-to-variant.md), чтобы при ошибке разбора получить SQL `NULL` и продолжить выполнение запроса.
- `PARSE_TO_VARIANT` явно разбирает JSON. Операции `CAST(string AS VARIANT)` и `INSERT` строки в столбец типа VARIANT сохраняют исходное значение в виде строки типа VARIANT без разбора JSON. Чтобы записать текст JSON с помощью `INSERT`, передайте этот текст в `PARSE_TO_VARIANT`. См. разделы [Запись данных](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#write-data) и [Приведение к типу VARIANT](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#cast-to-variant).
