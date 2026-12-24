---
{
    "title": "Журнал изменений (Changelog)",
    "language": "ru",
    "description": "Журнал изменений Doris фиксирует вставки, обновления и удаления на уровне строк. Свойства таблиц, срок хранения по TTL, автоматическая очистка, поддерживаемые модели таблиц и диагностика ошибок.",
    "keywords": [
        "Changelog",
        "журнал изменений Doris",
        "журнал изменений на уровне строк",
        "changelog.enable",
        "changelog.need_historical_value",
        "changelog.ttl_seconds",
        "TTL журнала изменений",
        "образ строки до изменения",
        "значение до изменения",
        "TSO фиксации транзакции",
        "__DORIS_CHANGELOG_OP__",
        "__DORIS_COMMIT_TSO_COL__",
        "табличная функция changelog()",
        "записи об изменениях Merge-on-Write",
        "записи об изменениях Duplicate Key",
        "облегчённое изменение схемы",
        "enable_mow_light_delete",
        "enable_feature_changelog",
        "захват изменений данных",
        "Doris CDC",
        "инкрементальное сопровождение представлений",
        "IVM",
        "Not allowed to perform current operation on Table With changelog",
        "Only duplicate and mow table model support changelog"
    ]
}
---

<!-- Knowledge type: Feature description + Parameter reference -->
<!-- Use cases: Enabling row-level change recording on a table / Checking whether a table model is supported / Inspecting change records -->

Changelog — журнал изменений на уровне строк во внутренних таблицах Doris. Когда журнал включён, каждое изменение строки при записи (вставка, обновление или удаление) сохраняется вместе со значениями до и после изменения и временной меткой фиксации транзакции. Журнал служит источником данных для [Table Stream](table-stream), [инкрементальных запросов](incremental-query) и [инкрементального сопровождения представлений (IVM)](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view). Читать журнал из Flink также можно через [Flink Doris Connector](../../connection-integration/data-integration/flink-doris-connector/incremental-read) (версия коннектора 26.4.0 или новее).

По умолчанию записи об изменениях хранятся один день. Задайте `changelog.ttl_seconds` так, чтобы срок хранения покрывал максимальную ожидаемую задержку потребления. Истечение срока хранения записей об изменениях не удаляет данные из базовой таблицы.

Changelog работает независимо от binlog, который используется для межкластерной репликации (CCR). У changelog есть собственные свойства `changelog.*` и отдельный параметр включения. Одновременно включить оба механизма для одной таблицы нельзя. См. [Binlog для CCR](#ccr-binlog).

:::caution Экспериментальная функция
Эта экспериментальная функция доступна начиная с версии 5.0.0. Для её работы в конфигурации FE требуется задать `enable_feature_changelog = true`.
:::

:::info Прежнее название — row binlog
В ранних сборках для разработки эта функция называлась «row binlog» и включалась с помощью `"binlog.enable" = "true"` и `"binlog.format" = "ROW"`. До первого выпуска её переименовали в changelog. Таблицы, созданные таким способом в тех сборках, больше использовать нельзя. Удалите их и создайте заново с `"changelog.enable" = "true"`.
:::

## Предварительные требования {#prerequisites}

<!-- Knowledge type: Environment requirements -->

- Doris 5.0.0 или новее.
- Задайте `enable_feature_changelog = true` в `fe.conf` на FE. Параметр статический, поэтому требуется перезапуск FE. Он управляет поддержкой таблиц с changelog, выделением временных меток фиксации транзакций (TSO) и чтением через Table Stream. Параметр `enable_feature_binlog` управляет только binlog для CCR и для changelog не требуется.
- Для автоматической очистки также задайте `enable_feature_changelog = true` в `be.conf` на узлах BE. Параметр статический, поэтому узлы BE необходимо перезапустить.
- Нужна таблица Duplicate Key или таблица Unique Key Merge-on-Write (MoW) без кластерных ключей. См. [Область поддержки и ограничения](#supported-scope-and-limitations).
- Changelog можно включить только при создании таблицы. Оцените необходимость журнала до создания таблицы.

## Основные понятия {#basic-concepts}

<!-- Knowledge type: Concept description -->

| Понятие | Описание |
|---|---|
| Запись об изменении | При каждой фиксации транзакции в базовой таблице для каждой изменённой строки создаётся одна запись. Она содержит тип операции (вставка / обновление / удаление), значения после изменения и, при необходимости, значения до изменения (образ строки до изменения) |
| Временная метка фиксации транзакции (TSO) | Глобально монотонная временная метка, которую FE выдаёт при фиксации транзакции записи. Состоит из физической части (миллисекунды) и логического счётчика. У всех изменений одной транзакции общий TSO. И смещения Table Stream, и временные окна `@incr` измеряются в TSO |
| LSN | Порядковый номер записи об изменении в пределах транзакции. Вместе с TSO определяет порядок записей об изменениях |

## Включение changelog {#enabling-changelog}

<!-- Knowledge type: Operational steps + Configuration parameters -->

Changelog можно включить только через свойства таблицы в `CREATE TABLE`. После этого отключить его нельзя.

```sql
CREATE TABLE orders (
    order_id BIGINT,
    status   VARCHAR(16),
    amount   DECIMAL(10, 2)
)
UNIQUE KEY(order_id)
DISTRIBUTED BY HASH(order_id) BUCKETS 8
PROPERTIES (
    "enable_unique_key_merge_on_write" = "true",
    "changelog.enable" = "true",
    "changelog.need_historical_value" = "true",
    "changelog.ttl_seconds" = "86400"
);
```

Свойства `binlog.*` (`binlog.enable`, `binlog.ttl_seconds` и другие) относятся исключительно к настройкам binlog для CCR. См. [Binlog для CCR](#ccr-binlog).

### Свойства {#properties}

| Свойство | Значения | По умолчанию | Можно изменить после создания | Описание |
|---|---|---|---|---|
| `changelog.enable` | `true` / `false` | `false` | Нет | Включает changelog. Значение можно задать только в `CREATE TABLE` или унаследовать из настроек базы данных по умолчанию. См. [Настройки базы данных по умолчанию](#database-default) |
| `changelog.need_historical_value` | `true` / `false` | `false` | Нет | Определяет, записываются ли значения до изменения (образ строки до изменения). Требует включённого changelog. Значение `true` доступно только для таблиц Unique Key MoW. Свойство необходимо для Table Stream в режимах `min_delta` / `detail`, инкрементальных запросов в режиме `MIN_DELTA` и для IVM, если требуется обрабатывать обновления или удаления |
| `changelog.ttl_seconds` | Положительное целое число (секунды) | `86400` (один день) | Да | Срок хранения записей об изменениях. Требует включённого changelog. При инкрементальном чтении просроченные записи отфильтровываются, а занятое ими место освобождается при фоновой компакции. Значение `0` и отрицательные значения недопустимы. См. [Хранение и очистка](#retention-and-cleanup) |

### Попытка изменить неизменяемые свойства {#changing-immutable-properties}

Свойства `changelog.enable` и `changelog.need_historical_value` существующей таблицы изменить нельзя. Поэтому после создания таблицы changelog нельзя ни включить, ни отключить. Попытка изменить эти свойства сразу приводит к ошибке.

```sql
ALTER TABLE orders SET ("changelog.enable" = "false");
-- ERROR: not support change changelog.enable from true to false

ALTER TABLE orders SET ("changelog.need_historical_value" = "false");
-- ERROR: not support change changelog.need_historical_value from true to false

ALTER TABLE t_without_changelog SET ("changelog.enable" = "true");
-- ERROR: not support change changelog.enable from false to true
```

Если у существующей таблицы нет changelog, создайте новую таблицу с включённым changelog, загрузите в неё данные и атомарно поменяйте местами эти две таблицы с помощью [`ALTER TABLE ... REPLACE WITH TABLE`](../../sql-manual/sql-statements/table-and-view/table/ALTER-TABLE-REPLACE).

### Просмотр свойств {#viewing-the-properties}

Команда `SHOW CREATE TABLE` выводит свойства `changelog.*` таблицы с включённым changelog.

```sql
SHOW CREATE TABLE orders\G
```

```text
...
"changelog.enable" = "true",
"changelog.ttl_seconds" = "86400",
"changelog.need_historical_value" = "true",
...
```

### Настройки базы данных по умолчанию {#database-default}

На уровне базы данных можно настроить включение changelog по умолчанию для создаваемых в ней таблиц.

```sql
CREATE DATABASE changelog_db PROPERTIES ("changelog.enable" = "true");
```

В таблицах, созданных после этого в `changelog_db`, changelog включается, если для них не задано `"changelog.enable" = "false"`. Они наследуют значения `changelog.ttl_seconds` и `changelog.need_historical_value` из базы данных, если для этих свойств не заданы значения на уровне таблицы. Если модель таблицы не поддерживает changelog, как в случае Aggregate Key, то при создании такой таблицы в этой базе данных необходимо явно задать `"changelog.enable" = "false"`. Команда `ALTER DATABASE ... SET PROPERTIES` меняет настройки по умолчанию только для таблиц, созданных после её выполнения.

Если в базе данных changelog включён по умолчанию, для таблицы без changelog команда `SHOW CREATE TABLE` выводит `"changelog.enable" = "false"`. Благодаря этому и `CREATE TABLE ... LIKE`, и оператор, скопированный из вывода, также создают таблицу без changelog.

## Область поддержки и ограничения {#supported-scope-and-limitations}

<!-- Knowledge type: Support matrix -->
<!-- Use cases: Checking table model / column type support before creating the table -->

### Модели таблиц {#table-models}

| Модель таблицы | Поддерживается | Примечания |
|---|---|---|
| Duplicate Key | Да | Записываются только вставленные строки. При задании `changelog.need_historical_value = true` возникает ошибка `Duplicate table model don't support record historical value` |
| Unique Key, Merge-on-Write | Да | Записываются вставки, обновления и удаления. Можно включить запись образа строки до изменения. **Таблицы с кластерными ключами не поддерживаются**. Для них возникает ошибка `Unique merge-on-write tables with cluster keys do not support changelog` |
| Unique Key, Merge-on-Read | Нет | Возникает ошибка `Only duplicate and mow table model support changelog` |
| Aggregate Key | Нет | Та же ошибка |

### Типы столбцов {#column-types}

| Ограничение | Примечания |
|---|---|
| Столбцы с автоинкрементом | Не поддерживаются. Обе команды, `CREATE TABLE` и `ADD COLUMN`, отклоняют такие столбцы |

Столбцы VARIANT поддерживаются. Если оператор читает changelog таблицы со столбцом VARIANT, в этом операторе нельзя применять `SEARCH` или `MATCH` к вложенному пути VARIANT, в том числе в других таблицах, к которым обращается оператор.

### Режимы развёртывания {#deployment-modes}

Changelog можно включить в обоих режимах развёртывания: с совмещёнными вычислениями и хранением и с разделением вычислений и хранения.

### Способы записи {#write-methods}

Журнал фиксирует изменения при любом способе записи (`INSERT`, `UPDATE`, `DELETE`, Stream Load, Broker Load, Routine Load, коннекторы Flink / Spark и другие), включая частичные и гибкие частичные обновления столбцов.

### Временные таблицы {#temporary-tables}

Для временных таблиц changelog недоступен. При задании `"changelog.enable" = "true"` для временной таблицы возникает ошибка `Cannot create temporary table with changelog enable`. Временная таблица игнорирует настройку changelog по умолчанию в своей базе данных.

### Binlog для CCR {#ccr-binlog}

Changelog и binlog для межкластерной репликации (CCR) нельзя использовать совместно.

- В таблице нельзя одновременно задать оба свойства `"binlog.enable" = "true"` и `"changelog.enable" = "true"`. Свойства `binlog.*` таблицы с changelog изменить нельзя.
- Таблицу с changelog нельзя создать или восстановить в базе данных, в которой включён binlog для CCR. В базе данных, содержащей таблицу с changelog, нельзя включить binlog для CCR.
- В базе данных нельзя включить оба механизма одновременно.

Резервное копирование и восстановление таблиц с changelog также не поддерживаются.

## Модель записей об изменениях {#change-record-model}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Understanding which change records each write operation produces -->

### Типы операций и скрытые столбцы {#operation-types-and-hidden-columns}

В каждой записи об изменении есть все видимые столбцы базовой таблицы со значениями после изменения и перечисленные ниже скрытые столбцы.

| Скрытый столбец | Тип | Описание |
|---|---|---|
| `__DORIS_CHANGELOG_OP__` | BIGINT | Тип операции. В исходных записях, которые возвращает табличная функция `changelog()`, `0` означает вставку, `1` — обновление, `2` — удаление. В инкрементальных запросах `@incr` обновление представлено двумя строками, до и после обновления. В этих запросах `0` означает вставку, `1` — удаление, `2` — состояние до обновления, `3` — состояние после обновления |
| `__DORIS_CHANGELOG_TSO__` | BIGINT | Временная метка фиксации транзакции |
| `__DORIS_CHANGELOG_LSN__` | BIGINT | Порядковый номер в пределах транзакции |
| `__DORIS_CHANGELOG_BEFORE_<column>__` | Такой же, как у исходного столбца | Значение до изменения. На каждый неключевой столбец приходится один такой столбец. Присутствует только при `changelog.need_historical_value = true` |

В базовой таблице появляется дополнительный скрытый столбец `__DORIS_COMMIT_TSO_COL__`, который хранит временную метку фиксации последней записи каждой строки. Обращаться к этому столбцу напрямую можно после `SET show_hidden_columns = true`.

```sql
SET show_hidden_columns = true;
SELECT order_id, status, __DORIS_COMMIT_TSO_COL__ FROM orders;
```

### Таблицы Duplicate Key {#duplicate-key-tables}

В таблицах Duplicate Key регистрируются только вставки. Для каждой строки при каждой записи создаётся запись о вставке. Строки с одинаковым ключом никогда не объединяются.

Команда `DELETE FROM ... WHERE ...` в таблице Duplicate Key помечает строки предикатом удаления и **не создаёт записей об изменениях**. Потребители, использующие Table Stream или `@incr`, не видят таких удалений. Если сведения об удалениях должны поступать потребителям, используйте таблицу Unique Key MoW.

### Таблицы Unique Key MoW {#unique-key-mow-tables}

| Операция записи | Что фиксируется в журнале |
|---|---|
| Запись отсутствующего ключа | Одна запись о вставке |
| Запись уже существующего ключа (`INSERT` с тем же ключом, `UPDATE`, частичное обновление столбцов) | Одна запись об обновлении, содержащая всю строку после обновления. Если включена запись образа строки до изменения, сохраняются и значения до обновления |
| Удаление существующего ключа (`DELETE`, загрузка данных с признаком удаления) | Одна запись об удалении. Если включена запись образа строки до изменения, в ней хранятся значения до удаления. Иначе значения есть только в ключевых столбцах |
| Повторная запись того же ключа после его удаления | Одна запись о вставке, поскольку предыдущая версия содержит метку удаления и строка уже удалена |
| Запись значения столбца последовательности, меньшего, чем у видимой строки | Операция записи отбрасывается, запись об изменении не создаётся |

По умолчанию `DELETE` в таблице MoW записывает метки удаления, поэтому в журнал попадают записи об удалении. Если свойство таблицы `enable_mow_light_delete` имеет значение `true`, команда `DELETE` использует предикат удаления и, как в таблицах Duplicate Key, не создаёт записей об изменениях. Для таблиц с changelog оставьте у этого свойства значение по умолчанию `false`.

При частичном обновлении столбцов сохраняется полная строка со значениями после объединения, включая столбцы без изменений. При гибком частичном обновлении столбцов (`unique_key_update_mode = UPDATE_FLEXIBLE_COLUMNS`) удаление и последующая запись того же ключа в одном пакете фиксируются как одна запись об обновлении. Образ до изменения содержит строку, существовавшую до удаления, а образ после изменения — вновь записанную строку. Столбцы, для которых не передали значения, получают значения по умолчанию или NULL. Их прежние значения отбрасываются.

В примере ниже показаны исходные записи об изменениях для таблицы MoW, в которой включена запись образа строки до изменения.

```sql
INSERT INTO orders VALUES (1, 'created', 100.00);
INSERT INTO orders VALUES (1, 'paid', 100.00);
DELETE FROM orders WHERE order_id = 1;
INSERT INTO orders VALUES (1, 'created', 150.00);

SELECT __DORIS_CHANGELOG_OP__ AS op, order_id, status, amount,
       __DORIS_CHANGELOG_BEFORE_status__ AS before_status,
       __DORIS_CHANGELOG_BEFORE_amount__ AS before_amount
FROM changelog("table" = "orders")
ORDER BY __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__;
```

```text
+------+----------+---------+--------+---------------+---------------+
| op   | order_id | status  | amount | before_status | before_amount |
+------+----------+---------+--------+---------------+---------------+
|    0 |        1 | created | 100.00 | NULL          |          NULL |
|    1 |        1 | paid    | 100.00 | created       |        100.00 |
|    2 |        1 | paid    | 100.00 | paid          |        100.00 |
|    0 |        1 | created | 150.00 | NULL          |          NULL |
+------+----------+---------+--------+---------------+---------------+
```

## Ограничения DDL {#ddl-restrictions}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Checking which ALTER TABLE operations remain available with changelog enabled -->

Для таблицы с включённым changelog разрешены только перечисленные ниже операции `ALTER TABLE`.

| Разрешённые операции | Примечания |
|---|---|
| `ADD COLUMN` / `DROP COLUMN` | Только в режиме облегчённого изменения схемы. Для таблицы должно быть включено свойство `light_schema_change`, которое включено по умолчанию. Новые столбцы добавляются в записи об изменениях автоматически |
| `CREATE INDEX` / `DROP INDEX` | Только облегчённые изменения индексов |
| `ADD ROLLUP` / `DROP ROLLUP` / `RENAME ROLLUP` | |
| Операции с партициями `ADD PARTITION`, `DROP PARTITION`, `MODIFY PARTITION`, `RENAME PARTITION`, `REPLACE PARTITION` | |
| Переименование таблицы через `RENAME`, замена через `REPLACE WITH TABLE` | |
| Изменение комментария к таблице или комментариев к столбцам | |
| Изменение разбиения на бакеты | |
| Изменение свойств таблицы | Кроме `bloom_filter_columns` / `bloom_filter_fpp` |
| `ENABLE FEATURE` (например, `SEQUENCE_LOAD`) | Внутренне преобразуется в `ADD COLUMN` |

Остальные операции отклоняются с ошибкой `Not allowed to perform current operation on Table With changelog`. Обычно эта ошибка возникает при выполнении следующих операций.

- `MODIFY COLUMN` (изменение типа, позиции столбца и других характеристик)
- `RENAME COLUMN`
- `ORDER BY` (изменение порядка столбцов)
- `BUILD INDEX`
- Изменение свойств фильтра Блума

Команда `TRUNCATE TABLE` работает с таблицами с changelog как обычно. Резервное копирование и восстановление таких таблиц не поддерживаются. См. [Расширенные возможности Table Stream](table-stream-advanced#effect-of-base-table-changes), чтобы узнать, как изменения схемы и партиций базовой таблицы влияют на существующие Table Stream.

## Хранение и очистка {#retention-and-cleanup}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Setting retention / Handling expired offsets / Capacity planning -->

Начиная с Doris 5.0.0, свойство `changelog.ttl_seconds` задаёт срок хранения записей changelog в обоих режимах развёртывания: с совмещёнными вычислениями и хранением и с разделением вычислений и хранения. Срок хранения рассчитывается по физической части TSO фиксации. За точку отсчёта берётся текущий TSO узла Master FE. Срок хранения записи считается истёкшим, если время её фиксации меньше или равно опорному времени за вычетом TTL. Окно хранения сдвигается, даже если в таблицу больше ничего не записывается.

### Настройка срока хранения {#configuring-retention}

TTL по умолчанию составляет `86400` секунд (один день). Если в базе данных задано свойство `changelog.ttl_seconds`, новые таблицы с changelog наследуют его значение, если только оно не переопределено в свойствах таблицы. Изменение настройки базы данных не влияет на существующие таблицы. Команда `CREATE TABLE ... LIKE` копирует TTL исходной таблицы.

Чтобы хранить изменения в созданной выше таблице `orders` семь дней, выполните следующую команду.

```sql
ALTER TABLE orders SET ("changelog.ttl_seconds" = "604800");
```

После успешного выполнения команды в выводе `SHOW CREATE TABLE orders` появится следующее свойство.

```text
"changelog.ttl_seconds" = "604800"
```

TTL должен быть больше `0`. Ни `0`, ни `-1` не отключают истечение срока хранения. При сокращении TTL срок хранения существующих записей может истечь сразу. При увеличении TTL записи, которые ещё присутствуют в хранилище, могут снова стать доступны для чтения. Уже очищенные записи восстановить нельзя. Если при выполнении `ALTER TABLE` произошла ошибка применения настройки к партициям, сокращённый TTL уже мог вступить в силу. Проверьте вывод `SHOW CREATE TABLE` и повторите тот же оператор, чтобы завершить обновление настройки.

### Влияние на чтение {#effect-on-reads}

При инкрементальном чтении окно хранения учитывается на этапе планирования выполнения оператора, ещё до завершения физической очистки. Для одного оператора используется один опорный TSO. Для каждого нового оператора окно рассчитывается заново.

| Способ чтения | Поведение, если запрошенная начальная позиция вышла за пределы окна хранения |
|---|---|
| `@incr` без `startTimestamp` | Читает только изменения в окне хранения, в том числе в режиме `MIN_DELTA` |
| `@incr` с `incrementType = MIN_DELTA` и явно заданным `startTimestamp` | Завершается ошибкой `Changelog offset has expired according to changelog.ttl_seconds`, чтобы избежать возврата неполного набора результирующих изменений |
| `@incr` с `incrementType = DETAIL` или `APPEND_ONLY` | Сдвигает фактическую начальную позицию к первому TSO, для которого ещё хранятся записи, и возвращает только сохранившуюся часть запрошенного окна |
| Table Stream с `type = min_delta` | Завершается той же ошибкой, если смещение потребления партиции вышло за пределы окна хранения |
| Table Stream с `type = detail` или `append_only` | Пропускает просроченные изменения и начинает чтение с первого TSO, для которого ещё хранятся записи |
| Чтение снимков MoW (`FOR TIME AS OF`, `FOR VERSION AS OF` или `@snapshot()` для Stream) | Если для воссоздания целевого снимка нужен changelog, а срок хранения необходимых образов строк до изменения истёк, чтение завершается той же ошибкой |
| Табличная функция `changelog()` | Читает без фильтрации по TTL и может показывать просроченные исходные записи вплоть до их физического удаления |

Срок хранения истекает независимо от того, успели ли потребители прочитать изменения. Читайте изменения в пределах окна хранения, даже если `IS_STALE` / `STALE_REASON` по-прежнему показывают, что Stream доступен для использования. В текущей реализации эти поля не сообщают об истечении TTL. Если срок хранения нужных изменений истёк, заново сформируйте данные у потребителей из полного снимка. Для Table Stream используйте [процедуру сброса](table-stream-advanced#reset-reset), чтобы перезагрузить данные у потребителей и продвинуть смещения. Управляйте внутренними Stream механизма IVM через [задачи обновления материализованных представлений](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view#internal-table-streams).

### Пример с просроченными изменениями и сохранением данных базовой таблицы {#example-expired-changes-with-base-data-preserved}

Выполните пример в существующей базе данных, в которой у вас есть права `CREATE` и `LOAD`, а также право `SELECT` для выполнения запросов.

```sql
CREATE TABLE changelog_ttl_demo (id INT, value INT)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "changelog.enable" = "true",
    "changelog.ttl_seconds" = "30"
);

INSERT INTO changelog_ttl_demo VALUES (1, 10);

SELECT COUNT(*) AS change_count
FROM changelog_ttl_demo@incr("incrementType" = "DETAIL");
```

Сразу после вставки запрос возвращает следующий результат.

```text
+--------------+
| change_count |
+--------------+
|            1 |
+--------------+
```

Подождите более 30 секунд и снова выполните инкрементальный запрос.

```sql
SELECT COUNT(*) AS change_count
FROM changelog_ttl_demo@incr("incrementType" = "DETAIL");
```

```text
+--------------+
| change_count |
+--------------+
|            0 |
+--------------+
```

Строка в базовой таблице по-прежнему доступна.

```sql
SELECT id, value FROM changelog_ttl_demo;
```

```text
+------+-------+
| id   | value |
+------+-------+
|    1 |    10 |
+------+-------+
```

### Физическая очистка и планирование ёмкости хранилища {#physical-cleanup-and-capacity-planning}

Фоновая компакция освобождает место, занятое наборами строк (Rowset) журнала changelog, в которых истёк срок хранения всех записей. Это происходит и для таблиц, в которые сейчас ничего не записывается. Если в наборе строк остаются записи с неистёкшим сроком хранения, набор сохраняется до истечения срока хранения всех его записей. Очистка сохраняет данные базовой таблицы и непрерывность версий. Место освобождается асинхронно. TTL не определяет крайний срок удаления файлов и не задаёт жёсткий предел объёма хранилища.

Для автоматической очистки необходимо задать `enable_feature_changelog = true` на узлах BE и включить автоматическую компакцию. Если в конфигурации BE или в свойствах таблицы задать `disable_auto_compaction = true`, автоматическая очистка приостанавливается. Инкрементальное чтение при этом по-прежнему отфильтровывает просроченные записи. После перезапуска BE очистка возобновляется после получения действительного опорного TSO в сообщении heartbeat от Master FE.

Хранение changelog ограничено только по времени. Ограничений на объём или количество записей нет. Резервируйте место с учётом объёма записи, TTL и задержки очистки. Для таблиц MoW, где включены образы строк до изменения, при каждом обновлении сохраняется дополнительная копия прежних значений. Задайте TTL так, чтобы он превышал максимальную задержку потребления, интервал обновления и ожидаемую продолжительность простоя, с запасом времени на восстановление.

## Накладные расходы при записи {#write-overhead}

<!-- Knowledge type: Performance notes -->
<!-- Use cases: Evaluating load throughput before going to production -->

При включённом changelog каждая операция записи дополнительно формирует и сохраняет записи об изменениях. При обновлении и удалении в таблицах MoW также считываются прежние значения, чтобы сформировать образ строки до изменения. Пропускная способность загрузки данных заметно снижается. Величина снижения зависит от схемы таблицы и доли обновлений.

- Включайте changelog только для таблиц, данные из которых действительно нужно потреблять инкрементально.
- Перед вводом в эксплуатацию оцените изменение пропускной способности на реалистичной нагрузке записи.
- Не включайте `changelog.need_historical_value`, если значения до изменения не нужны, например при чтении в режиме `append_only` или когда важны только последние значения.

## Диагностика с помощью табличной функции changelog() {#troubleshooting-with-the-changelog-table-function}

<!-- Knowledge type: Troubleshooting -->
<!-- Use cases: Confirming whether a write produced the expected changes / Inspecting the change history of a key -->

Табличная функция `changelog()` возвращает исходные записи об изменениях в таблице. С её помощью можно, например, проверить, вызвала ли операция записи ожидаемые изменения, или просмотреть историю изменений по ключу.

:::caution
Функция `changelog()` предназначена прежде всего для внутренней отладки. Использовать её в рабочих конвейерах обработки данных не рекомендуется. Формат вывода и параметры могут меняться между версиями. Для инкрементального потребления данных используйте [Table Stream](table-stream) или [`@incr`](incremental-query).
:::

```sql
SELECT __DORIS_CHANGELOG_OP__, __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__,
       order_id, status, amount
FROM changelog(
    "db" = "demo",
    "table" = "orders",
    "partition" = "p20260914"
)
WHERE order_id = 1
ORDER BY __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__;
```

| Параметр | Обязательный | Описание |
|---|---|---|
| `table` | Да | Имя таблицы |
| `db` | Нет | Имя базы данных. По умолчанию используется текущая база данных |
| `partition` | Нет | Имена партиций через запятую. По умолчанию используются все партиции |
| `tablet` | Нет | Идентификаторы таблетов через запятую. По умолчанию используются все таблеты |

Функция `changelog()` читает сохранённые исходные записи без свёртки изменений и фильтрации по TTL. Столбец `__DORIS_CHANGELOG_OP__` использует кодировку исходных записей (`0` — вставка, `1` — обновление, `2` — удаление). Просроченные записи могут оставаться видимыми до завершения физической очистки. Для таблицы с `changelog.need_historical_value = true` запрос `SELECT *` к `changelog()` также возвращает столбцы со значениями до изменения. Их имена начинаются с зарезервированного префикса `__DORIS_`. При создании представления, таблицы через CTAS или материализованного представления на основе `changelog()` явно перечислите столбцы и задайте псевдонимы для скрытых столбцов и столбцов со значениями до изменения. Полный синтаксис приведён в разделе [Табличная функция CHANGELOG](../../sql-manual/sql-functions/table-valued-functions/changelog).

## Распространённые ошибки {#common-errors}

<!-- Knowledge type: Troubleshooting -->

| Сообщение об ошибке | Причина | Действие |
|---|---|---|
| `Property binlog.format is no longer supported, use "changelog.enable" = "true" to enable changelog, or remove it for CCR binlog` | В операторе используется свойство `binlog.format`, которое в ранних сборках для разработки включало changelog | Включите changelog с помощью `"changelog.enable" = "true"`. Если вам нужен binlog для CCR, удалите это свойство |
| `Property binlog.need_historical_value is no longer supported, use changelog.need_historical_value instead` | В операторе используется имя свойства из ранних сборок для разработки | Используйте `changelog.need_historical_value` |
| `Table <db>.<table> was created with "binlog.format" = "ROW", which is no longer supported; drop the table and create it again with "changelog.enable" = "true"` | Таблица создана в ранней сборке для разработки | Удалите таблицу и создайте её заново с `"changelog.enable" = "true"` |
| `Cannot create table <table> with changelog when enable_feature_changelog=false` | Changelog не включён на FE | Задайте `enable_feature_changelog = true` в `fe.conf` и перезапустите FE |
| `changelog.ttl_seconds must be greater than 0` | TTL равен `0` или имеет отрицательное значение | Задайте положительное целое число в секундах. Значение по умолчанию — `86400` |
| `Changelog offset has expired according to changelog.ttl_seconds` | Начальная позиция `MIN_DELTA` или снимок MoW находится за пределами окна хранения | Заново сформируйте данные у потребителей из полного снимка и согласуйте позиции потребления с ним. См. [Влияние на чтение](#effect-on-reads) |
| `not support change changelog.enable from false to true` | Для включения changelog в существующей таблице использовалась команда `ALTER TABLE` | Changelog можно включить только при создании таблицы. Создайте новую таблицу с включённым changelog, загрузите данные и поменяйте местами эти две таблицы с помощью `ALTER TABLE ... REPLACE WITH TABLE` |
| `not support change changelog.enable from true to false` | В таблице с включённым changelog задано `changelog.enable = false` | После включения changelog отключить его нельзя |
| `not support change changelog.need_historical_value from true to false` | Была предпринята попытка изменить `changelog.need_historical_value` | Свойство нельзя изменить после создания таблицы |
| `Property <property> requires "changelog.enable" = "true"` | Свойство `changelog.ttl_seconds` или `changelog.need_historical_value` задано в `CREATE TABLE` для таблицы, в которой changelog не включён | Включите changelog для таблицы или удалите свойство |
| `changelog.ttl_seconds can not be set because changelog is not enabled for table: <table>` | Команда `ALTER TABLE` задала `changelog.ttl_seconds` для таблицы без changelog | Срок хранения журнала можно задать только для таблицы с changelog |
| `Duplicate table model don't support record historical value` | Для таблицы Duplicate Key задано `changelog.need_historical_value = true` | Таблицы Duplicate Key не поддерживают образы строк до изменения. Удалите свойство или используйте таблицу Unique Key MoW, если эти образы нужны |
| `Unique merge-on-write tables with cluster keys do not support changelog` | У таблицы MoW есть кластерные ключи | Создайте таблицу без кластерных ключей |
| `Only duplicate and mow table model support changelog` | Используется модель таблицы Aggregate Key или Unique Key Merge-on-Read | Используйте таблицу Duplicate Key или Unique Key MoW. Если в базе данных changelog включён по умолчанию, задайте для таблицы неподдерживаемой модели `"changelog.enable" = "false"` |
| `Table <table> can not enable both binlog and changelog` | Команда `CREATE TABLE` присваивает обоим свойствам, `binlog.enable` и `changelog.enable`, значение `true` | Включите один из механизмов. См. [Binlog для CCR](#ccr-binlog) |
| `Can not create table <table> with changelog in database <db> because the database enables binlog` | В базе данных включён binlog для CCR | Создайте таблицу в базе данных без binlog для CCR |
| `Cannot create temporary table with changelog enable` | Для временной таблицы задано `"changelog.enable" = "true"` | Временные таблицы не поддерживают changelog |
| `Not allowed to perform current operation on Table With changelog` | Выполнена запрещённая операция DDL, например `MODIFY COLUMN`, `RENAME COLUMN`, `ORDER BY`, `BUILD INDEX` или изменение свойств фильтра Блума | См. список разрешённых операций в разделе [Ограничения DDL](#ddl-restrictions) |
