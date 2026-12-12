---
{
    "title": "Привязка Workload Group к Compute Group для изоляции ресурсов рабочих нагрузок",
    "sidebar_label": "Привязка Workload Group к Compute Group",
    "language": "ru",
    "description": "Как привязать Workload Group к определённой Compute Group в Apache Doris, чтобы независимо управлять квотами ресурсов для разных рабочих нагрузок в архитектурах с разделением и с совмещением хранения и вычислений.",
    "keywords": ["Workload Group", "Compute Group", "Resource Group", "изоляция ресурсов", "мультитенантность", "управление ресурсами", "разделение хранения и вычислений"]
}
---

<!-- Knowledge type: Concept + Procedure -->

## Зачем привязывать Workload Group к Compute Group {#why-bind-workload-group-to-compute-group}

В Doris можно логически объединять узлы BE кластера в **Compute Group**. Такие группы образуют независимые подкластеры и позволяют изолировать вычислительные ресурсы разных рабочих нагрузок.

В ранних версиях **Workload Group действовала во всех Compute Group**, поэтому разные рабочие нагрузки использовали общий набор настроек квот. Это видно на примере двух рабочих нагрузок.

- Для рабочих нагрузок A и B создали по одной Workload Group. Сумма их квот достигла 100%.
- Для рабочей нагрузки A больше нельзя было создать ни одной Workload Group.
- Требования к настройкам Workload Group для этих нагрузок существенно различались, а прежняя архитектура не позволяла управлять настройками каждой нагрузки отдельно.

В текущей версии появилась **привязка Workload Group к Compute Group**. Благодаря ей у каждой Compute Group может быть свой набор настроек Workload Group.

## Связь между Compute Group и Resource Group {#relationship-between-compute-group-and-resource-group}

<!-- Knowledge type: Concept definition -->

| Тип архитектуры | Соответствующее понятие | Описание |
|---------|---------|------|
| С разделением хранения и вычислений | Compute Group | Логическая единица разбиения кластера на независимые подкластеры |
| С совмещением хранения и вычислений | Resource Group | Функциональный эквивалент Compute Group |

С точки зрения управления ресурсами эти понятия эквивалентны. **Всё, что сказано в этом документе о привязке Workload Group к Compute Group, применимо к архитектурам как с разделением, так и с совмещением хранения и вычислений.**

## Как это работает {#how-it-works}

<!-- Knowledge type: Concept -->

### Как это работало в ранних версиях {#design-in-earlier-versions}

Допустим, в кластере есть Compute Group A, обслуживающая рабочую нагрузку A, и Compute Group B, обслуживающая рабочую нагрузку B. Также есть две Workload Group, `group_a` и `group_b`, сумма квот которых составляет 100%.

В ранних версиях `group_a` и `group_b` действовали на **всех узлах BE** независимо от того, к какой Compute Group относился узел.

![В ранних версиях Workload Group действует во всём кластере](/images/wg_bind_cg1.png)

У этого были следующие последствия.

- После создания `group_a` для рабочей нагрузки A общий лимит квот был исчерпан и создать дополнительные Workload Group было невозможно.
- Настройки Workload Group двух рабочих нагрузок влияли друг на друга, что затрудняло раздельное управление.

### Как это работает в текущей версии {#design-in-the-current-version}

В текущей версии Workload Group можно привязать к конкретной Compute Group. **У каждой Compute Group свой независимый набор настроек Workload Group.**

![В текущей версии Workload Group изолированы по Compute Group](/images/wg_bind_cg2.png)

## Использование {#usage}

<!-- Knowledge type: Procedure -->

:::tip Compute Group по умолчанию
Если при добавлении нового узла BE не указать его группу, Doris автоматически включит узел в Compute Group по умолчанию.

| Тип архитектуры | Имя Compute Group по умолчанию |
|---------|----------------------|
| С разделением хранения и вычислений | `default_compute_group` |
| С совмещением хранения и вычислений | `default` |
:::

:::caution Поведение предложения `FOR` зависит от архитектуры
- **Облачный режим (с разделением хранения и вычислений).** В операторах CREATE / ALTER / DROP WORKLOAD GROUP **обязательно** указывайте предложение `FOR <compute_group>`. Если его опустить, Doris выдаст ошибку `Must specify compute group via 'FOR <compute_group>' in cloud mode.`
- **Необлачный режим (с совмещением хранения и вычислений).** Предложение `FOR <compute_group>` необязательно. В обоих режимах используется одинаковый синтаксис. В необлачном режиме значение в этом предложении указывает группу ресурсов (Tag). Если предложение опущено, используется группа ресурсов по умолчанию (`default`).
:::

### Создание Workload Group {#create-a-workload-group}

**Создание с привязкой к конкретной Compute Group**

```sql
CREATE WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='10%');
```

**Создание без указания Compute Group (только в необлачном режиме, с привязкой к группе ресурсов по умолчанию)**

```sql
CREATE WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='10%');
```

### Удаление Workload Group {#drop-a-workload-group}

**Удаление из конкретной Compute Group**

```sql
DROP WORKLOAD GROUP group_a FOR compute_group_a;
```

**Удаление без указания Compute Group (только в необлачном режиме, из группы ресурсов по умолчанию)**

```sql
DROP WORKLOAD GROUP group_a;
```

### Изменение свойств Workload Group {#alter-workload-group-properties}

**Изменение свойств Workload Group в конкретной Compute Group**

```sql
ALTER WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='20%');
```

**Изменение свойств без указания Compute Group (только в необлачном режиме, в группе ресурсов по умолчанию)**

```sql
ALTER WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='20%');
```

:::note
Оператор `ALTER` изменяет только свойства Workload Group. **Изменить привязку Workload Group к Compute Group этим оператором нельзя.**
:::

### Ссылка на Workload Group в Workload Policy {#referencing-a-workload-group-from-a-workload-policy}

Свойство `workload_group` в операторах [CREATE WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY) / [ALTER WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-POLICY) указывает на Workload Group, которая входит в Compute Group. Допустимый формат значения зависит от режима.

- **Облачный режим (с разделением хранения и вычислений).** Требуется полное имя в формате `<compute_group>.<workload_group>`.

    ```sql
    CREATE WORKLOAD POLICY p1 CONDITIONS(query_time > 3000) ACTIONS(cancel_query)
    PROPERTIES('workload_group'='compute_group_a.wg1');
    ```

- **Необлачный режим (с совмещением хранения и вычислений).** Допустимы форматы `<workload_group>` для группы ресурсов по умолчанию и `<resource_group>.<workload_group>` для явно указанной группы ресурсов.

## Примечания {#notes}

<!-- Knowledge type: Constraints and limitations -->

1. **Фиксированная привязка.** При создании Workload Group закрепляется за конкретной Compute Group. Перенести её в другую Compute Group нельзя.

2. **Обновление версии.** При обновлении с ранней версии до текущей система на основе существующих Workload Group автоматически создаёт для каждой Compute Group группы с теми же именами и новыми идентификаторами. Например, если в ранней версии были две Compute Group и группа `group_a`, то после обновления у каждой Compute Group появится своя группа `group_a`. Исходная группа `group_a`, которая не была привязана ни к одной Compute Group, удаляется автоматически.

3. **Управление правами доступа.** Как и в ранних версиях, права доступа к Workload Group проверяются по её имени и настраиваются прежним способом.

4. **Жизненный цикл Workload Group `normal`.** В Doris есть Workload Group по умолчанию с именем `normal`. При создании Compute Group система автоматически создаёт для неё Workload Group `normal`, а при удалении Compute Group удаляет связанную с ней Workload Group `normal`. Система полностью управляет жизненным циклом группы `normal`.
