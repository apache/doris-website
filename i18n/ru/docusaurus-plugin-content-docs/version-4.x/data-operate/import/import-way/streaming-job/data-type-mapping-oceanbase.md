---
{
    "title": "Сопоставление типов данных OceanBase",
    "language": "ru",
    "sidebar_label": "Сопоставление типов данных",
    "description": "Как типы столбцов OceanBase в режиме совместимости с MySQL сопоставляются с типами столбцов Doris при синхронизации через CDC с автоматическим созданием таблиц."
}
---

:::caution Экспериментальная функция

Непрерывная загрузка данных поддерживается с версии Doris 4.1.5 как экспериментальная функция.

:::

<!-- Knowledge type: Reference / data type mapping -->

Непрерывная загрузка через CDC из OceanBase работает только в режиме совместимости с MySQL и использует ту же логику преобразования типов, что и загрузка из MySQL. В таблице ниже показано, как типы столбцов OceanBase сопоставляются с типами столбцов Doris при автоматическом создании таблиц.

## Нормализация параметров JDBC URL {#jdbc-url-parameter-normalization}

При создании задания Streaming Job для OceanBase Doris автоматически добавляет в `jdbc_url` параметры из таблицы, если они не заданы явно.

| Параметр | Добавляемое значение | Действие |
| --- | --- | --- |
| `tinyInt1isBit` | `false` | `TINYINT(1)` считывается как `TINYINT` (`1` / `0`). Интерпретация как `BOOLEAN` (`true` / `false`) отключена. |
| `yearIsDateType` | `false` | `YEAR` считывается как целое число. Интерпретация как даты отключена. |
| `useUnicode` | `true` | Используется кодировка Unicode. |
| `characterEncoding` | `utf-8` | Используется набор символов UTF-8. |

Для каждого параметра, явно заданного в `jdbc_url`, Doris сохраняет указанное значение.

## Из OceanBase в Doris {#oceanbase-to-doris}

| Тип OceanBase (режим совместимости с MySQL) | Тип Doris | Примечания |
| --- | --- | --- |
| `BOOLEAN` / `TINYINT(1)` | `TINYINT` | По умолчанию используются значения `1` / `0`. Чтобы изменить поведение JDBC при чтении, задайте `tinyInt1isBit=true`. |
| `TINYINT` | `TINYINT` | `UNSIGNED` → `SMALLINT` |
| `SMALLINT` | `SMALLINT` | `UNSIGNED` → `INT` |
| `MEDIUMINT` | `INT` | `UNSIGNED` → `INT` |
| `INT` | `INT` | `UNSIGNED` → `BIGINT` |
| `BIGINT` | `BIGINT` | `UNSIGNED` → `LARGEINT` |
| `YEAR` | `SMALLINT` | Год считывается как целое число. Нулевой год (`0000`) сохраняется как `0`. |
| `FLOAT` | `FLOAT` | |
| `DOUBLE` | `DOUBLE` | |
| `DECIMAL(p,s)` | `DECIMAL(p,s)` / `STRING` | Если точность превышает 38, используется `STRING`. |
| `DECIMAL(p,s) UNSIGNED` | `DECIMAL(p+1,s)` / `STRING` | Точность увеличивается на 1 разряд. Если полученная точность превышает 38, используется `STRING`. |
| `DATE` | `DATE` | |
| `DATETIME` | `DATETIME(s)` | Сохраняется исходное число знаков в дробной части секунды (от 0 до 6). |
| `TIMESTAMP` | `DATETIME(s)` | Значение приводится к часовому поясу сервера. |
| `TIME` | `STRING` | Хранится как строка, например `12:34:56.000000`. |
| `CHAR(n)` | `CHAR` / `VARCHAR` | Для UTF-8 длина умножается на 3. Если результат превышает 255, используется `VARCHAR`. |
| `VARCHAR(n)` | `VARCHAR` / `STRING` | Для UTF-8 длина умножается на 3. Если результат превышает 65533, используется `STRING`. |
| `TINYTEXT` / `TEXT` / `MEDIUMTEXT` / `LONGTEXT` | `STRING` | |
| `BINARY` / `VARBINARY` / `TINYBLOB` / `BLOB` / `MEDIUMBLOB` / `LONGBLOB` | `STRING` | Строка в кодировке Base64. |
| `BIT(1)` | `BOOLEAN` | |
| `BIT(n>1)` | `STRING` | Строка в кодировке Base64. |
| `JSON` | `STRING` | Хранится как текст JSON. |
| `ENUM` | `STRING` | Преобразуется в метку элемента перечисления. |
| `SET` | `STRING` | Преобразуется в строку с метками, разделёнными запятыми. |
| Пространственные типы (`GEOMETRY`, `POINT` и другие) и прочие типы | Не поддерживаются | Если в таблице есть столбец такого типа, её автоматическое создание завершается ошибкой. Если этот столбец не входит в ключ, его можно исключить с помощью `table.<table_name>.exclude_columns`. |

## Примечания {#considerations}

- Типы сопоставляются на основе метаданных, которые OceanBase возвращает через MySQL Connector/J.
- Неподдерживаемые типы не заменяются автоматически произвольным типом Doris. Перед созданием задания в рабочей среде проверьте схему целевой таблицы.
- На `TIMESTAMP` влияют часовой пояс источника и параметр `serverTimezone` в JDBC URL. При развёртывании в разных часовых поясах явно задайте и проверьте часовой пояс.
- Столбцы первичного ключа нельзя исключить с помощью `table.<table_name>.exclude_columns`.

## Связанные документы {#related-documents}

- [CDC OceanBase с автоматическим созданием таблиц](./continuous-load-oceanbase-database.md)
- [Синхронизация изменений схемы OceanBase](./schema-change-oceanbase.md)
- [Обзор непрерывной загрузки](./continuous-load-overview.md)
