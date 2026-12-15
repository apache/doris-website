---
{
    "title": "Привязка Workload Group к Compute Group для изоляции ресурсов разных рабочих нагрузок",
    "sidebar_label": "Привязка Workload Group к Compute Group",
    "language": "ru",
    "description": "Как привязать Workload Group к конкретной Compute Group в Apache Doris и управлять квотами ресурсов отдельно для каждой рабочей нагрузки. Привязка доступна в архитектурах с разделением и с совмещением хранения и вычислений.",
    "keywords": ["Workload Group", "Compute Group", "Resource Group", "изоляция ресурсов", "мультитенантность", "управление ресурсами", "разделение хранения и вычислений"]
}
---

<!-- Knowledge type: Concept + Procedure -->

## Зачем привязывать Workload Group к Compute Group {#why-bind-workload-group-to-compute-group}

С помощью **Compute Group** Doris логически объединяет узлы BE кластера в независимые подкластеры, изолируя вычислительные ресурсы разных рабочих нагрузок.

В ранних версиях **каждая Workload Group действовала во всех Compute Group**, поэтому разные рабочие нагрузки использовали общий набор настроек квот ресурсов. Рассмотрим пример с двумя рабочими нагрузками.

- Для рабочих нагрузок A и B создали по одной Workload Group. Сумма их квот достигла 100%.
- Для рабочей нагрузки A уже нельзя было создать дополнительную Workload Group.
- Требования к настройкам Workload Group для этих нагрузок существенно различались. Прежняя архитектура не позволяла настраивать группы отдельно для каждой нагрузки.

В текущей версии механизм **привязки Workload Group к Compute Group** позволяет каждой Compute Group использовать собственный набор настроек Workload Group.

## Связь между Compute Group и Resource Group {#relationship-between-compute-group-and-resource-group}

<!-- Knowledge type: Concept definition -->

| Тип архитектуры | Соответствующее понятие | Описание |
|---------|---------|------|
| С разделением хранения и вычислений | Compute Group | Единица логического разделения на независимые подкластеры |
| С совмещением хранения и вычислений | Resource Group | Функциональный эквивалент Compute Group |

С точки зрения управления ресурсами эти понятия эквивалентны. **Всё, что в этом документе сказано о привязке Workload Group к Compute Group, применимо к архитектурам как с разделением, так и с совмещением хранения и вычислений.**

## Как это работает {#how-it-works}

<!-- Knowledge type: Concept -->

### Распределение ресурсов в ранних версиях {#design-in-earlier-versions}

Предположим, что в кластере Compute Group A обслуживает рабочую нагрузку A, а Compute Group B обслуживает нагрузку B. В кластере есть две Workload Group, `group_a` и `group_b`, с суммарной квотой ресурсов 100%.

На схеме показано, как в ранних версиях `group_a` и `group_b` действовали на **всех узлах BE**, независимо от их принадлежности к Compute Group.

![Workload Group действуют во всём кластере (ранние версии)](/images/wg_bind_cg1.png)

Из-за общей квоты возникали ограничения при работе с группами.

- После создания `group_a` для рабочей нагрузки A квота ресурсов была исчерпана, поэтому создать ещё одну Workload Group было невозможно.
- Настройки Workload Group для этих двух рабочих нагрузок влияли друг на друга, затрудняя раздельное управление.

### Распределение ресурсов в текущей версии {#design-in-the-current-version}

В текущей версии Workload Group можно привязать к конкретной Compute Group. Как показано на схеме, **каждая Compute Group использует собственные настройки Workload Group**.

![Workload Group изолированы по Compute Group (текущая версия)](/images/wg_bind_cg2.png)

## Использование {#usage}

<!-- Knowledge type: Procedure -->

:::tip Compute Group по умолчанию
Если при добавлении узла BE не указать его группу, Doris автоматически включит его в Compute Group по умолчанию.

| Тип архитектуры | Имя Compute Group по умолчанию |
|---------|----------------------|
| С разделением хранения и вычислений | `default_compute_group` |
| С совмещением хранения и вычислений | `default` |
:::

:::caution Правила использования `FOR` зависят от архитектуры
- **Облачный режим (с разделением хранения и вычислений)**. В операторах CREATE / ALTER / DROP WORKLOAD GROUP **обязательно** явно указывать конструкцию `FOR <compute_group>`. Если её опустить, Doris выдаст ошибку `Must specify compute group via 'FOR <compute_group>' in cloud mode.`
- **Необлачный режим (с совмещением хранения и вычислений)**. Конструкция `FOR <compute_group>` необязательна. В этом режиме её значение указывает на группу ресурсов (Tag). Синтаксис совпадает с облачным режимом для единообразия. Если опустить эту конструкцию, используется группа ресурсов по умолчанию (`default`).
:::

### Создание Workload Group {#create-a-workload-group}

**С привязкой к конкретной Compute Group**

```sql
CREATE WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='10%');
```

**Без указания Compute Group (только в необлачном режиме, с привязкой к группе ресурсов по умолчанию)**

```sql
CREATE WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='10%');
```

### Удаление Workload Group {#drop-a-workload-group}

**Удаление из конкретной Compute Group**

```sql
DROP WORKLOAD GROUP group_a FOR compute_group_a;
```

**Без указания Compute Group (только в необлачном режиме, удаление из группы ресурсов по умолчанию)**

```sql
DROP WORKLOAD GROUP group_a;
```

### Изменение свойств Workload Group {#alter-workload-group-properties}

**Изменение свойств Workload Group в конкретной Compute Group**

```sql
ALTER WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='20%');
```

**Без указания Compute Group (только в необлачном режиме, изменение Workload Group в группе ресурсов по умолчанию)**

```sql
ALTER WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='20%');
```

:::note
Оператор `ALTER` используется только для изменения свойств Workload Group. **С его помощью нельзя изменить привязку Workload Group к Compute Group.**
:::

### Ссылка на Workload Group в Workload Policy {#referencing-a-workload-group-from-a-workload-policy}

Поскольку Workload Group входит в Compute Group, формат значения свойства `workload_group` в операторах [CREATE WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY) / [ALTER WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-POLICY) зависит от режима.

- **Облачный режим (с разделением хранения и вычислений)**. Используйте полное имя в формате `<compute_group>.<workload_group>`, как в примере ниже.

    ```sql
    CREATE WORKLOAD POLICY p1 CONDITIONS(query_time > 3000) ACTIONS(cancel_query)
    PROPERTIES('workload_group'='compute_group_a.wg1');
    ```

- **Необлачный режим (с совмещением хранения и вычислений)**. Допустимы форматы `<workload_group>` (для группы ресурсов по умолчанию) и `<resource_group>.<workload_group>`.

## Примечания {#notes}

<!-- Knowledge type: Constraints and limitations -->

1. **Привязка задаётся при создании**. Workload Group закрепляется за конкретной Compute Group, и перенести её в другую Compute Group нельзя.

2. **Обновление версии**. При переходе с ранней версии на текущую система автоматически создаёт для каждой Compute Group новые Workload Group на основе существующих, сохраняя их имена и назначая новые идентификаторы. Например, если в ранней версии были две Compute Group и Workload Group `group_a`, после обновления каждая Compute Group получит свою Workload Group с именем `group_a`. Система автоматически удалит исходную `group_a`, у которой не было привязки к Compute Group.

3. **Управление правами доступа**. Как и в ранних версиях, права доступа к Workload Group проверяются по имени группы. Порядок управления правами остаётся прежним.

4. **Жизненный цикл Workload Group `normal`**. В Doris есть Workload Group по умолчанию с именем `normal`. При создании Compute Group система автоматически создаёт для неё Workload Group `normal`. При удалении Compute Group система автоматически удаляет связанную с ней Workload Group `normal`. Система полностью управляет жизненным циклом Workload Group `normal` без участия администратора.
