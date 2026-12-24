---
title: Управление порядком соединений с помощью Leading Hint
language: ru
description: Как с помощью Leading Hint в Doris вручную задавать порядок соединения нескольких таблиц при оптимизации сложных запросов.
keywords:
    - Doris Leading Hint
    - Управление порядком соединений
    - Ordered Hint
    - Левоглубокое дерево, правоглубокое дерево, кустистое дерево
    - Настройка порядка соединений
    - SyntaxError UnUsed
---

<!-- Knowledge type: Feature description / Operation steps -->
<!-- Applicable scenario: Complex query performance tuning / Manual intervention in Join order -->

## Определение в одном предложении {#one-sentence-definition}

Leading Hint — это подсказка оптимизатору Doris, которая позволяет вручную задать порядок соединения нескольких таблиц. Комментарий `/*+ LEADING(...) */` после ключевого слова `SELECT` указывает оптимизатору, в каком порядке строить план соединений. Это помогает повысить производительность сложных запросов.

## Когда применять подсказки {#quick-look-at-applicable-scenarios}

<!-- Knowledge type: Scenario guide -->
<!-- Applicable scenario: Choosing the appropriate Hint type -->

Leading Hint или Ordered Hint стоит использовать в следующих случаях.

- Оптимизатор выбрал неоптимальный порядок соединений, и его нужно скорректировать вручную.
- В сложном запросе с несколькими таблицами нужно явно задать форму дерева соединений: левоглубокую, правоглубокую, кустистую или зигзагообразную.
- Представление или подзапрос участвует в переупорядочении соединений под псевдонимом, и нужно задать положение всего поддерева целиком.
- Нужно соединить таблицы строго в том порядке, в котором они записаны в тексте SQL. Для этого используйте Ordered Hint.

## Что проверить перед применением подсказки {#pre-use-checklist}

<!-- Knowledge type: Operation checklist -->

Перед добавлением подсказки убедитесь, что выполнены следующие условия.

- [ ] В SQL есть как минимум две таблицы, участвующие в соединении.
- [ ] Имена или псевдонимы таблиц в подсказке совпадают с указанными в предложении `FROM`.
- [ ] Вы сравнили исходный план с целевым с помощью `EXPLAIN SHAPE PLAN`.
- [ ] Вы оценили, сохраняет ли целевой порядок соединений семантику исходного SQL. Это особенно важно для внешних соединений, полусоединений и антисоединений.

## Быстрая навигация {#quick-navigation}

- [Обычная подсказка Leading Hint](#regular-leading-hint) — базовый синтаксис, состояния применения и типичные способы использования.
- [Примеры типовых сценариев](#typical-scenario-examples) — базовый пример, левоглубокое, правоглубокое, кустистое и зигзагообразное деревья, соединения, отличные от внутренних, и представления.
- [Подсказка Ordered Hint](#ordered-hint) — частный случай, в котором порядок соединений фиксируется по тексту запроса.
- [Часто задаваемые вопросы (FAQ)](#frequently-asked-questions-faq) — почему подсказка не применяется, как она взаимодействует с другими подсказками и другие вопросы.

## Обычная подсказка Leading Hint {#regular-leading-hint}

<!-- Knowledge type: Syntax description -->

### Синтаксис {#syntax}

Leading Hint задаёт порядок соединения таблиц, которому должен следовать оптимизатор. Ниже приведён базовый синтаксис Doris.

```sql
SELECT /*+ LEADING(tablespec [tablespec]...) */ ...
```

Особенности синтаксиса

- Подсказку Leading Hint заключают между `/*+` и `*/` и размещают после ключевого слова `SELECT` в операторе SQL.
- В `tablespec` указывают имя таблицы или её псевдоним. Нужно указать как минимум две таблицы.
- Таблицы в списке разделяют пробелами или запятыми (`,`).
- Фигурные скобки `{}` позволяют явно задать форму дерева соединений.

Ниже приведён минимальный пример.

```sql
mysql> explain shape plan select /*+ leading(t2 t1) */ * from t1 join t2 on c1 = c2;
+------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                              |
+------------------------------------------------------------------------------+
| PhysicalResultSink                                                           |
| --PhysicalDistribute[DistributionSpecGather]                                 |
| ----PhysicalProject                                                          |
| ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| --------PhysicalOlapScan[t2]                                                 |
| --------PhysicalDistribute[DistributionSpecHash]                             |
| ----------PhysicalOlapScan[t1]                                               |
|                                                                              |
| Hint log:                                                                    |
| Used: leading(t2 t1)                                                         |
| UnUsed:                                                                      |
| SyntaxError:                                                                 |
+------------------------------------------------------------------------------+
```

### Состояния применения подсказки {#hint-effective-states}

Если Leading Hint не срабатывает, Doris строит план в обычном режиме. `EXPLAIN` показывает, применилась ли подсказка. Есть три основных состояния.

| Состояние | Описание |
| --- | --- |
| `Used` | Подсказка Leading Hint успешно применилась. |
| `UnUsed` | Подсказка Leading Hint не применяется, например, если заданный ею порядок соединений нарушает семантику исходного SQL или эта возможность пока не поддерживается в текущей версии. Подробности см. в описании ограничений. |
| `SyntaxError` | В подсказке Leading Hint обнаружена синтаксическая ошибка. Например, не удалось найти указанную таблицу. |

### Основные правила {#core-rules}

1. **По умолчанию строится левоглубокое дерево.** Если группировка скобками не задана, Leading Hint строит левоглубокое дерево.

    ```sql
    mysql> explain shape plan select /*+ leading(t1 t2 t3) */ * from t1 join t2 on c1 = c2 join t3 on c2=c3;
    +--------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                |
    +--------------------------------------------------------------------------------+
    | PhysicalResultSink                                                             |
    | --PhysicalDistribute[DistributionSpecGather]                                   |
    | ----PhysicalProject                                                            |
    | ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
    | --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
    | ----------PhysicalOlapScan[t1]                                                 |
    | ----------PhysicalDistribute[DistributionSpecHash]                             |
    | ------------PhysicalOlapScan[t2]                                               |
    | --------PhysicalDistribute[DistributionSpecHash]                               |
    | ----------PhysicalOlapScan[t3]                                                 |
    |                                                                                |
    | Hint log:                                                                      |
    | Used: leading(t1 t2 t3)                                                        |
    | UnUsed:                                                                        |
    | SyntaxError:                                                                   |
    +--------------------------------------------------------------------------------+
    ```

2. **Форму дерева соединений можно задать фигурными скобками.** Скобки `{}` позволяют явно указать форму дерева.

    ```sql
    mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 join t2 on c1 = c2 join t3 on c2=c3;
    +----------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                  |
    +----------------------------------------------------------------------------------+
    | PhysicalResultSink                                                               |
    | --PhysicalDistribute[DistributionSpecGather]                                     |
    | ----PhysicalProject                                                              |
    | ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=()     |
    | --------PhysicalOlapScan[t1]                                                     |
    | --------PhysicalDistribute[DistributionSpecHash]                                 |
    | ----------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
    | ------------PhysicalOlapScan[t2]                                                 |
    | ------------PhysicalDistribute[DistributionSpecHash]                             |
    | --------------PhysicalOlapScan[t3]                                               |
    |                                                                                  |
    | Hint log:                                                                        |
    | Used: leading(t1 { t2 t3 })                                                      |
    | UnUsed:                                                                          |
    | SyntaxError:                                                                     |
    +----------------------------------------------------------------------------------+
    ```

3. **В качестве параметров можно использовать представления и псевдонимы.** Если представление участвует в переупорядочении соединений под псевдонимом, это представление можно указать в качестве параметра Leading Hint.

    ```sql
    mysql> explain shape plan select /*+ leading(alias t1) */ count(*) from t1 join (select c2 from t2 join t3 on t2.c2 = t3.c3) as alias on t1.c1 = alias.c2;
    +--------------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                      |
    +--------------------------------------------------------------------------------------+
    | PhysicalResultSink                                                                   |
    | --hashAgg[GLOBAL]                                                                    |
    | ----PhysicalDistribute[DistributionSpecGather]                                       |
    | ------hashAgg[LOCAL]                                                                 |
    | --------PhysicalProject                                                              |
    | ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = alias.c2)) otherCondition=()  |
    | ------------PhysicalProject                                                          |
    | --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
    | ----------------PhysicalProject                                                      |
    | ------------------PhysicalOlapScan[t2]                                               |
    | ----------------PhysicalDistribute[DistributionSpecHash]                             |
    | ------------------PhysicalProject                                                    |
    | --------------------PhysicalOlapScan[t3]                                             |
    | ------------PhysicalDistribute[DistributionSpecHash]                                 |
    | --------------PhysicalProject                                                        |
    | ----------------PhysicalOlapScan[t1]                                                 |
    |                                                                                      |
    | Hint log:                                                                            |
    | Used: leading(alias t1)                                                              |
    | UnUsed:                                                                              |
    | SyntaxError:                                                                         |
    +--------------------------------------------------------------------------------------+
    ```

## Примеры типовых сценариев {#typical-scenario-examples}

<!-- Knowledge type: Operation example -->
<!-- Applicable scenario: Learning Leading Hint usage / Copying examples for verification -->

### Подготовка тестовых таблиц {#preparation-table-creation-statements}

Во всех примерах ниже используется этот набор тестовых таблиц.

```sql
CREATE DATABASE testleading;
USE testleading;

create table t1 (c1 int, c11 int) distributed by hash(c1) buckets 3 properties('replication_num' = '1');
create table t2 (c2 int, c22 int) distributed by hash(c2) buckets 3 properties('replication_num' = '1');
create table t3 (c3 int, c33 int) distributed by hash(c3) buckets 3 properties('replication_num' = '1');
create table t4 (c4 int, c44 int) distributed by hash(c4) buckets 3 properties('replication_num' = '1');
```

### Как поменять порядок соединения двух таблиц {#basic-scenario-swapping-the-join-order-of-two-tables}

1. Исходный план.

    ```sql
    mysql> explain shape plan select * from t1 join t2 on t1.c1 = c2;
    +-------------------------------------------+
    | Explain String                            |
    +-------------------------------------------+
    | PhysicalResultSink                        |
    | --PhysicalDistribute                      |
    | ----PhysicalProject                       |
    | ------hashJoin[INNER_JOIN](t1.c1 = t2.c2) |
    | --------PhysicalOlapScan[t2]              |
    | --------PhysicalDistribute                |
    | ----------PhysicalOlapScan[t1]            |
    +-------------------------------------------+
    ```

2. Чтобы поменять местами t1 и t2 в порядке соединения, достаточно добавить в начало запроса `leading(t2 t1)`. При выполнении `EXPLAIN` состояние `Used` означает, что подсказка применилась.

    ```sql
    mysql> explain shape plan select /*+ leading(t2 t1) */ * from t1 join t2 on c1 = c2;
    +------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                              |
    +------------------------------------------------------------------------------+
    | PhysicalResultSink                                                           |
    | --PhysicalDistribute[DistributionSpecGather]                                 |
    | ----PhysicalProject                                                          |
    | ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
    | --------PhysicalOlapScan[t2]                                                 |
    | --------PhysicalDistribute[DistributionSpecHash]                             |
    | ----------PhysicalOlapScan[t1]                                               |
    |                                                                              |
    | Hint log:                                                                    |
    | Used: leading(t2 t1)                                                         |
    | UnUsed:                                                                      |
    | SyntaxError:                                                                 |
    +------------------------------------------------------------------------------+
    ```

3. Если в Leading Hint есть синтаксическая ошибка, сведения о ней появятся в разделе `SyntaxError` вывода `EXPLAIN`. Doris построит план в обычном режиме без этой подсказки.

    ```sql
    mysql> explain shape plan select /*+ leading(t2 t3) */ * from t1 join t2 on t1.c1 = c2;
    +--------------------------------------------------------+
    | Explain String                                         |
    +--------------------------------------------------------+
    | PhysicalResultSink                                     |
    | --PhysicalDistribute                                   |
    | ----PhysicalProject                                    |
    | ------hashJoin[INNER_JOIN](t1.c1 = t2.c2)              |
    | --------PhysicalOlapScan[t1]                           |
    | --------PhysicalDistribute                             |
    | ----------PhysicalOlapScan[t2]                         |
    |                                                        |
    | Used:                                                  |
    | UnUsed:                                                |
    | SyntaxError: leading(t2 t3) Msg:can not find table: t3 |
    +--------------------------------------------------------+
    ```

### Как построить деревья соединений разной формы {#extended-scenario-constructing-different-join-tree-shapes}

В таблице приведён синтаксис для четырёх распространённых форм дерева соединений.

| Форма | Синтаксис Leading Hint | Описание |
| --- | --- | --- |
| Левоглубокое дерево | `leading(t1 t2 t3)` | Строится по умолчанию без фигурных скобок. |
| Правоглубокое дерево | `leading(t1 {t2 t3})` | Заключите правое поддерево в `{}`. |
| Кустистое дерево | `leading({t1 t2} {t3 t4})` | Заключите в `{}` оба поддерева, левое и правое. |
| Зигзагообразное дерево | `leading(t1 {t2 t3} t4)` | Вложите поддерево в середину списка, чтобы получить зигзагообразную форму. |

#### Левоглубокое дерево {#left-deep-tree}

Как указано выше, если группировка скобками не задана, Leading Hint по умолчанию строит левоглубокое дерево.

```sql
mysql> explain shape plan select /*+ leading(t1 t2 t3) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalOlapScan[t1]                                                 |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalOlapScan[t2]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalOlapScan[t3]                                                 |
|                                                                                |
| Hint log:                                                                      |
| Used: leading(t1 t2 t3)                                                        |
| UnUsed:                                                                        |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

#### Правоглубокое дерево {#right-deep-tree}

Чтобы план принял форму правоглубокого, кустистого или зигзагообразного дерева, достаточно задать его форму фигурными скобками. Поэтапно менять порядок соединений, начиная с левоглубокого дерева, как в Oracle, не требуется.

```sql
mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3;
+-----------------------------------------------+
| Explain String                                |
+-----------------------------------------------+
| PhysicalResultSink                            |
| --PhysicalDistribute                          |
| ----PhysicalProject                           |
| ------hashJoin[INNER_JOIN](t1.c1 = t2.c2)     |
| --------PhysicalOlapScan[t1]                  |
| --------PhysicalDistribute                    |
| ----------hashJoin[INNER_JOIN](t2.c2 = t3.c3) |
| ------------PhysicalOlapScan[t2]              |
| ------------PhysicalDistribute                |
| --------------PhysicalOlapScan[t3]            |
|                                               |
| Used: leading(t1 { t2 t3 })                   |
| UnUsed:                                       |
| SyntaxError:                                  |
+-----------------------------------------------+
```

#### Кустистое дерево {#bushy-tree}

```sql
mysql> explain shape plan select /*+ leading({t1 t2} {t3 t4}) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3 join t4 on c3 = c4;
+-----------------------------------------------+
| Explain String                                |
+-----------------------------------------------+
| PhysicalResultSink                            |
| --PhysicalDistribute                          |
| ----PhysicalProject                           |
| ------hashJoin[INNER_JOIN](t2.c2 = t3.c3)     |
| --------hashJoin[INNER_JOIN](t1.c1 = t2.c2)   |
| ----------PhysicalOlapScan[t1]                |
| ----------PhysicalDistribute                  |
| ------------PhysicalOlapScan[t2]              |
| --------PhysicalDistribute                    |
| ----------hashJoin[INNER_JOIN](t3.c3 = t4.c4) |
| ------------PhysicalOlapScan[t3]              |
| ------------PhysicalDistribute                |
| --------------PhysicalOlapScan[t4]            |
|                                               |
| Used: leading({ t1 t2 } { t3 t4 })            |
| UnUsed:                                       |
| SyntaxError:                                  |
+-----------------------------------------------+
```

#### Зигзагообразное дерево {#zig-zag-tree}

```sql
mysql> explain shape plan select /*+ leading(t1 {t2 t3} t4) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3 join t4 on c3 = c4;
+--------------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                      |
+--------------------------------------------------------------------------------------+
| PhysicalResultSink                                                                   |
| --PhysicalDistribute[DistributionSpecGather]                                         |
| ----PhysicalProject                                                                  |
| ------hashJoin[INNER_JOIN] hashCondition=((t3.c3 = t4.c4)) otherCondition=()         |
| --------PhysicalDistribute[DistributionSpecHash]                                     |
| ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=()     |
| ------------PhysicalOlapScan[t1]                                                     |
| ------------PhysicalDistribute[DistributionSpecHash]                                 |
| --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
| ----------------PhysicalOlapScan[t2]                                                 |
| ----------------PhysicalDistribute[DistributionSpecHash]                             |
| ------------------PhysicalOlapScan[t3]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                                     |
| ----------PhysicalOlapScan[t4]                                                       |
|                                                                                      |
| Hint log:                                                                            |
| Used: leading(t1 { t2 t3 } t4)                                                       |
| UnUsed:                                                                              |
| SyntaxError:                                                                         |
+--------------------------------------------------------------------------------------+
```

### Соединения, отличные от внутренних {#non-inner-join-scenarios}

Для соединений, отличных от внутренних, например для внешних соединений, полусоединений и антисоединений, Leading Hint автоматически определяет тип каждого соединения по семантике исходного SQL. Если заданный подсказкой порядок меняет эту семантику или построить такой план невозможно, подсказка попадает в `UnUsed`. Doris по-прежнему строит план в обычном режиме.

В следующем примере изменить порядок соединения нельзя.

```sql
-------- test outer join which can not swap
-- t1 leftjoin (t2 join t3 on (P23)) on (P12) != (t1 leftjoin t2 on (P12)) join t3 on (P23)
mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalOlapScan[t1]                                                 |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalOlapScan[t2]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalOlapScan[t3]                                                 |
|                                                                                |
| Hint log:                                                                      |
| Used:                                                                          |
| UnUsed: leading(t1 { t2 t3 })                                                  |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

Ниже приведены примеры, на которых можно самостоятельно проверить, когда порядок соединений можно изменить, а когда нельзя.

```sql
-------- test outer join which can swap
-- (t1 leftjoin t2  on (P12)) innerjoin t3 on (P13) = (t1 innerjoin t3 on (P13)) leftjoin t2  on (P12)
explain shape plan select * from t1 left join t2 on c1 = c2 join t3 on c1 = c3;
explain shape plan select /*+ leading(t1 t3 t2) */ * from t1 left join t2 on c1 = c2 join t3 on c1 = c3;

-- (t1 leftjoin t2  on (P12)) leftjoin t3 on (P13) = (t1 leftjoin t3 on (P13)) leftjoin t2  on (P12)
explain shape plan select * from t1 left join t2 on c1 = c2 left join t3 on c1 = c3;
explain shape plan select /*+ leading(t1 t3 t2) */ * from t1 left join t2 on c1 = c2 left join t3 on c1 = c3;

-- (t1 leftjoin t2  on (P12)) leftjoin t3 on (P23) = t1 leftjoin (t2  leftjoin t3 on (P23)) on (P12)
select /*+ leading(t2 t3 t1) SWAP_INPUT(t1) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;

-------- test outer join which can not swap
--  t1 leftjoin (t2  join t3 on (P23)) on (P12) != (t1 leftjoin t2  on (P12)) join t3 on (P23)
-- eliminated to inner join
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 join t3 on c2 = c3;
explain graph select /*+ leading(t1 t2 t3) */ * from t1 left join (select * from t2 join t3 on c2 = c3) on c1 = c2;

-- test semi join
explain shape plan select * from t1 where c1 in (select c2 from t2);
explain shape plan select /*+ leading(t2 t1) */ * from t1 where c1 in (select c2 from t2);

-- test anti join
explain shape plan select * from t1 where exists (select c2 from t2);
```

### Представления и псевдонимы {#view--alias-scenarios}

Псевдоним можно указать как самостоятельное поддерево целиком. Внутри таких поддеревьев порядок соединений определяется порядком таблиц в тексте запроса.

```sql
mysql> explain shape plan select /*+ leading(alias t1) */ count(*) from t1 join (select c2 from t2 join t3 on t2.c2 = t3.c3) as alias on t1.c1 = alias.c2;
+--------------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                      |
+--------------------------------------------------------------------------------------+
| PhysicalResultSink                                                                   |
| --hashAgg[GLOBAL]                                                                    |
| ----PhysicalDistribute[DistributionSpecGather]                                       |
| ------hashAgg[LOCAL]                                                                 |
| --------PhysicalProject                                                              |
| ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = alias.c2)) otherCondition=()  |
| ------------PhysicalProject                                                          |
| --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
| ----------------PhysicalProject                                                      |
| ------------------PhysicalOlapScan[t2]                                               |
| ----------------PhysicalDistribute[DistributionSpecHash]                             |
| ------------------PhysicalProject                                                    |
| --------------------PhysicalOlapScan[t3]                                             |
| ------------PhysicalDistribute[DistributionSpecHash]                                 |
| --------------PhysicalProject                                                        |
| ----------------PhysicalOlapScan[t1]                                                 |
|                                                                                      |
| Hint log:                                                                            |
| Used: leading(alias t1)                                                              |
| UnUsed:                                                                              |
| SyntaxError:                                                                         |
+--------------------------------------------------------------------------------------+
```

## Подсказка Ordered Hint {#ordered-hint}

<!-- Knowledge type: Feature description -->
<!-- Applicable scenario: Forcing the Join order to follow the SQL textual order -->

Ordered Hint можно рассматривать как частный случай Leading Hint. Она фиксирует порядок соединений в соответствии с порядком таблиц в тексте SQL.

### Синтаксис {#syntax-1}

Подсказка Ordered Hint записывается как `/*+ ORDERED */`. Её размещают после ключевого слова `SELECT` в операторе `SELECT`. Сразу за ней следует остальная часть запроса.

### Пример {#example}

Ниже показано, как использовать Ordered Hint.

```sql
mysql> explain shape plan select /*+ ORDERED */ t1.c1 from t2 join t1 on t1.c1 = t2.c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t2]                                               |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalProject                                                    |
| --------------PhysicalOlapScan[t1]                                             |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t3]                                               |
|                                                                                |
| Hint log:                                                                      |
| Used: ORDERED                                                                  |
| UnUsed:                                                                        |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

### Приоритет относительно Leading Hint {#priority-relationship-with-leading-hint}

При одновременном использовании Ordered Hint и Leading Hint приоритет имеет Ordered Hint. План запроса выполняется по правилам Ordered Hint, а Leading Hint игнорируется.

В следующем примере обе подсказки указаны одновременно.

```sql
mysql> explain shape plan select /*+ ORDERED LEADING(t1 t2 t3) */ t1.c1 from t2 join t1 on t1.c1 = t2.c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t2]                                               |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalProject                                                    |
| --------------PhysicalOlapScan[t1]                                             |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t3]                                               |
|                                                                                |
| Hint log:                                                                      |
| Used: ORDERED                                                                  |
| UnUsed: leading(t1 t2 t3)                                                      |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

## Сравнение Leading Hint и Ordered Hint {#leading-hint-vs-ordered-hint-comparison}

<!-- Knowledge type: Comparison table -->
<!-- Applicable scenario: Choosing the appropriate Hint -->

| Критерий | Leading Hint | Ordered Hint |
| --- | --- | --- |
| Синтаксис | `/*+ LEADING(t1 t2 ...) */` | `/*+ ORDERED */` |
| Порядок соединений | Определяется порядком таблиц в подсказке | Определяется порядком таблиц в предложении `FROM` оператора SQL |
| Управление формой дерева соединений | Форму можно явно задать с помощью `{}` | Всегда строится левоглубокое дерево |
| Гибкость | Высокая. Можно задать любую форму дерева соединений | Низкая. Порядок определяется только текстом запроса |
| При одновременном использовании | Попадает в `UnUsed` | Имеет приоритет |

## Часто задаваемые вопросы (FAQ) {#frequently-asked-questions-faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenario: Hint not taking effect / Error troubleshooting -->

### Вопрос 1. Почему Leading Hint отображается в `UnUsed`, а не в `Used` в выводе `EXPLAIN`? {#q1-why-does-the-leading-hint-appear-in-unused-instead-of-used-in-explain}

Обычно это происходит по причинам двух типов.

- Порядок соединений, заданный Leading Hint, меняет семантику исходного SQL. Например, порядок нельзя изменить в некоторых запросах с внешним соединением.
- Текущая версия пока не поддерживает эту возможность.

В таком случае Doris строит план в обычном режиме, и запрос по-прежнему может выполниться штатно.

### Вопрос 2. Что делать, если `SyntaxError` сообщает, что таблица не найдена? {#q2-what-should-i-do-if-syntaxerror-reports-that-a-table-cannot-be-found}

`SyntaxError` указывает на синтаксическую ошибку в самой подсказке. Например, в `leading(t2 t3)` указана таблица `t3`, которой нет в предложении `FROM` запроса SQL. Проверьте, совпадают ли имена или псевдонимы таблиц в подсказке с теми, что фактически используются в SQL.

### Вопрос 3. Какая подсказка срабатывает при одновременном использовании Ordered Hint и Leading Hint? {#q3-which-one-takes-effect-when-ordered-hint-and-leading-hint-are-used-at-the-same-time}

У Ordered Hint выше приоритет. Если указаны обе подсказки, запрос выполняется по правилам Ordered Hint, то есть порядок соединений соответствует порядку таблиц в тексте SQL. Leading Hint попадает в `UnUsed`.

### Вопрос 4. Какую форму дерева соединений Doris строит по умолчанию? Как её изменить? {#q4-what-shape-of-join-tree-is-generated-by-default-how-do-i-adjust-it}

Без фигурных скобок по умолчанию строится левоглубокое дерево. Чтобы получить правоглубокое, кустистое или зигзагообразное дерево, явно задайте форму с помощью фигурных скобок `{}`. Поэтапно перестраивать левоглубокое дерево, как в Oracle, не требуется.

### Вопрос 5. Нужно ли указывать полные имена таблиц в подсказке? {#q5-do-the-table-names-in-a-hint-need-to-be-fully-qualified}

Нет. Достаточно, чтобы имена или псевдонимы таблиц в подсказке совпадали с указанными в предложении `FROM` текущего запроса. Префикс с именем базы данных не требуется.

## Итоги {#summary}

Leading Hint позволяет вручную управлять порядком соединений и широко применяется при оптимизации рабочих систем. При грамотном применении она помогает подобрать порядок соединений для конкретных условий и гибче управлять системой. Ordered Hint — частный случай Leading Hint, который фиксирует порядок соединений для текущей рабочей нагрузки в соответствии с текстом SQL. При использовании Ordered Hint учитывайте её приоритет относительно других подсказок.
