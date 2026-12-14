---
{
    "title": "Сопоставление типов данных",
    "language": "ru",
    "description": "Сопоставление типов столбцов PostgreSQL с типами столбцов Doris при автоматическом создании таблиц и преобразование значений при записи в Doris в режиме CDC в Streaming Job."
}
---

:::caution Экспериментальная функция

Непрерывная загрузка — экспериментальная функция, которая поддерживается начиная с Doris 4.1.5.

:::

<!-- Knowledge type: Reference / data type mapping -->

В таблице ниже показано, как типы столбцов в исходной базе данных PostgreSQL сопоставляются с типами столбцов Doris. Оба способа синхронизации используют одно и то же сопоставление. Единственное различие между ними — кто создаёт целевую таблицу.

- **Синхронизация с автоматическим созданием таблицы**. Doris считывает схему источника и автоматически создаёт целевую таблицу с указанными типами столбцов.
- **Синхронизация с сопоставлением через SQL**. Вы сами создаёте целевую таблицу, выбирая для каждого столбца совместимый тип Doris.

В обоих случаях значения записываются по одним и тем же правилам сопоставления. О неподдерживаемых типах см. в разделе [Ограничения](./continuous-load-overview.md#limitations).

## Из PostgreSQL в Doris {#postgresql-to-doris}

| Тип PostgreSQL | Тип Doris | Примечания |
| --- | --- | --- |
| `bool` / `boolean` | `BOOLEAN` | |
| `bit(1)` | `BOOLEAN` | |
| `bit(n>1)` / `varbit` / `bit varying` | `STRING` | Строка в кодировке Base64 |
| `int2` / `smallint` / `smallserial` | `SMALLINT` | |
| `int4` / `integer` / `serial` | `INT` | |
| `int8` / `bigint` / `bigserial` | `BIGINT` | |
| `float4` / `real` | `FLOAT` | |
| `float8` / `double precision` | `DOUBLE` | |
| `numeric(p,s)` / `decimal(p,s)` | `DECIMAL(p,s)` / `STRING` | Если точность превышает 38, используется `STRING` |
| `bpchar(n)` (то есть `CHAR(n)`) | `CHAR` / `VARCHAR` | Для UTF-8 длина умножается на 3. Если полученная длина превышает 255, используется `VARCHAR` |
| `varchar` / `text` | `STRING` | Тип `varchar` в PostgreSQL сопоставляется с `STRING` без указания длины |
| `date` | `DATE` | |
| `timestamp` / `timestamp without time zone` / `timestamptz` / `timestamp with time zone` | `DATETIME(s)` | От 0 до 6 цифр в дробной части секунды. Значения `timestamptz` приводятся к часовому поясу сервера |
| `time` / `time without time zone` / `timetz` / `time with time zone` / `interval` | `STRING` | Для `timetz` сохраняется смещение, нормализованное относительно UTC |
| `uuid` | `UUID` | |
| `inet` / `cidr` / `macaddr` / `macaddr8` | `STRING` | |
| `bytea` | `STRING` | Строка в кодировке Base64 |
| `xml` / `hstore` | `STRING` | |
| `json` / `jsonb` | `STRING` | Хранится в виде текста JSON |
| `point` | `STRING` | Сериализуется в строку GeoJSON (`type` / `coordinates` / `srid`) |
| Типы массивов | `ARRAY<T>` | Поддерживаются только одномерные массивы с элементами следующих типов: `int2`, `int4`, `int8`, `float4`, `float8`, `numeric(p,s)`, `bool`, `bpchar`, `varchar`, `text`, `date`, `timestamp`, `timestamptz`, `json`, `jsonb`, `uuid`. Для определения размерности нужно прочитать хотя бы один непустой массив из источника. Тип `bpchar[]` сопоставляется с `ARRAY<STRING>` |
| Другие типы | Не поддерживаются | |
