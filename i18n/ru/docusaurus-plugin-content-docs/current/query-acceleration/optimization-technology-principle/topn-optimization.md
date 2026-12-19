---
{
    "title": "Оптимизация запросов TOPN. Принципы ускорения ORDER BY LIMIT и настройка",
    "language": "ru",
    "description": "Настройте динамические фильтры, чтение по префиксу ключа и глобальную ленивую материализацию для ORDER BY LIMIT в Doris. Проверьте работу каждой оптимизации с помощью EXPLAIN и профиля запроса.",
    "keywords": ["оптимизация TOPN в Doris", "ускорение ORDER BY LIMIT", "topn_opt_limit_threshold", "topn_lazy_materialization_threshold", "enable_topn_lazy_mat_phase2_no_write_file_cache", "двухфазное чтение", "File Cache", "RuntimePredicate", "фильтрация по Zonemap"]
}
---

<!-- Knowledge type: concept + configuration + troubleshooting -->
<!-- Applicable scenarios: log search, detail query, sorted pagination -->

## Определение в одном предложении {#one-sentence-definition}

Оптимизация запросов TOPN — это механизм автоматического ускорения запросов `ORDER BY ... LIMIT n` в Doris. Динамическая фильтрация, отсечение диапазонов и ленивая материализация значительно сокращают затраты на сканирование и сортировку.

## Что проверить перед чтением {#pre-reading-checklist}

- [ ] Мой SQL-запрос имеет вид `SELECT ... FROM t WHERE ... ORDER BY c1, c2 ... LIMIT n`
- [ ] Я знаю модель ключей таблицы и порядок сортировки данных в хранилище
- [ ] Я знаю значения `LIMIT` и `OFFSET` в запросе и какие столбцы нужны только для вывода
- [ ] Я могу просмотреть вывод `EXPLAIN VERBOSE` и профиль запроса

## Типичная форма SQL-запроса {#typical-sql-pattern}

Запросы TOPN часто применяют для получения детальных данных, например при поиске по журналам. Doris автоматически распознаёт и оптимизирует такие запросы.

```sql
SELECT * FROM tablex WHERE xxx ORDER BY c1, c2 ... LIMIT n
```

<!-- Knowledge type: principle -->
<!-- Applicable scenarios: understanding how Doris internally accelerates ORDER BY LIMIT -->

## Три оптимизации {#three-optimization-points}

| № | Оптимизация | Принцип работы | Основное преимущество |
| :--- | :--- | :--- | :--- |
| Оптимизация 1 | Динамическая фильтрация по диапазону (RuntimePredicate) | По текущему граничному значению TopN отбрасываются строки, которые не могут попасть в результат | Переданный на уровень хранения фильтр позволяет пропускать блоки с помощью ZoneMaps |
| Оптимизация 2 | Чтение по префиксу ключа с ранней остановкой | Данные читаются в порядке хранения или в обратном порядке. Сканирование прекращается, как только набирается достаточно строк-кандидатов | Сканируется меньше строк |
| Оптимизация 3 | Глобальная ленивая материализация (чтение в два этапа) | Сначала считываются идентификаторы строк и столбцы, нужные для сортировки, фильтрации и слияния версий. После TopN остальные столбцы считываются по идентификаторам строк | Изначально считывается меньше столбцов, и на сортировку передаётся меньше данных |

<!-- Knowledge type: limitation -->
<!-- Applicable scenarios: determining whether the current query can benefit from TOPN optimization -->

## Условия применения и ограничения {#applicable-limitations}

Для внутренних таблиц Doris проверяет применимость каждой оптимизации независимо. Один запрос может задействовать несколько оптимизаций.

1. **Динамическая фильтрация по диапазону** зависит от первого выражения сортировки, оценки числа сканируемых строк и плана выполнения. Динамический фильтр можно применять и к таблицам Unique Key с merge-on-read (MoR). Если при сканировании требуется слияние версий, фильтр TopN по столбцу значений применяется после слияния.
2. **Чтение по префиксу ключа с ранней остановкой** требует, чтобы столбцы сортировки совпадали с префиксом порядка сортировки данных в хранилище и чтобы направление сортировки было одинаковым для всех этих столбцов. Для таблиц Duplicate Key и таблиц Unique Key с merge-on-write (MoW) чтение на уровне хранения может завершаться досрочно. В режиме MoR перед отбором строк требуется слияние версий, поэтому на уровне хранения нельзя просто взять несколько первых или последних строк каждого сегмента.
3. **Глобальная ленивая материализация** требует сканирования базового индекса и наличия хотя бы одного столбца, который Doris может считать после TopN. К таблицам Aggregate Key эта оптимизация неприменима. Начиная с версии 4.1.5, Doris проверяет, включён ли `light_schema_change`. В версии dev оптимизация также неприменима к таблицам с настроенным сопоставлением столбца последовательности. В режиме MoR ключевые столбцы, необходимые для слияния, читаются на этапе 1, а чтение столбцов значений, нужных только для вывода, можно отложить.

<!-- Knowledge type: configuration -->
<!-- Applicable scenarios: tuning or disabling TOPN optimization -->

## Параметры настройки {#configuration-parameters}

Следующие переменные сеанса управляют разными частями плана выполнения.

| Параметр | По умолчанию | Действие | Рекомендация по настройке |
| :--- | :--- | :--- | :--- |
| `topn_filter_ratio` | 0.5 | При наличии статистики динамическая фильтрация применяется, только если `LIMIT + OFFSET` меньше произведения этого коэффициента на оценку числа сканируемых строк (минимум 1) | Установите `0`, чтобы отключить динамическую фильтрацию при наличии статистики |
| `topn_opt_limit_threshold` | 1024 | Ограничение для чтения по префиксу ключа передаётся на уровень хранения, только если лимит узла локальной сортировки положителен и не превышает этот порог | Установите `0`, чтобы отключить передачу ограничения на уровень хранения. Глобальная ленивая материализация и динамическая фильтрация по-прежнему могут применяться |
| `topn_lazy_materialization_threshold` | 1024 | Для глобальной ленивой материализации порог должен быть положительным, а лимит целевого узла TopN в физическом плане не должен превышать этот порог | Установите `0` или отрицательное значение, чтобы отключить глобальную ленивую материализацию при обычном сканировании внутренних таблиц |
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | false | В режиме разделения хранения и вычислений определяет, пропускается ли запись в File Cache при промахе кэша на этапе 2 ленивой материализации для внутренних таблиц Doris | Включайте, только если данные, считанные на этапе 2, редко используются повторно и могут вытеснить из кэша востребованные данные |

В версии dev `enable_two_phase_read_opt` помечен как удалённый. Для управления глобальной ленивой материализацией используйте `topn_lazy_materialization_threshold`.

При `LIMIT 4 OFFSET 2` локальный узел TopN может запросить 6 строк, а узел слияния вернёт 4. Если оба порога равны 4, локальный лимит превышает порог для передачи ограничения по префиксу ключа на уровень хранения, но план по-прежнему может предусматривать чтение отложенных столбцов после слияния.

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: verifying whether TOPN optimization is enabled -->

## Как проверить, включена ли оптимизация TOPN {#check-whether-topn-optimization-is-enabled}

Выполните `EXPLAIN VERBOSE`, чтобы увидеть план, построенный FE. Объём данных, который фактически прочитали BE, можно проверить в профиле запроса.

- `TOPN OPT` означает, что в плане предусмотрен динамический фильтр. Число отфильтрованных строк зависит от распределения данных и от того, когда фильтр становится доступен.
- `SORT LIMIT` в узле `VOlapScanNode` означает, что FE запросил ограничение на число строк при сканировании в порядке ключей. BE дополнительно проверяет необходимость слияния версий и другие условия. Сверьте значения `RowsRead` по экземплярам оператора сканирования.
- `VMaterializeNode` указывает на глобальную ленивую материализацию. В `column_descs_lists` перечислены столбцы, которые считываются на этапе 2.

В пустой тестовой базе данных создайте таблицу MoR и вставьте десять строк. Вторая вставка меняет значение `s` со 100 на 0 для ключа `(1, 1)`. Выполните `ANALYZE TABLE`, чтобы оптимизатор получил оценку числа строк. После сортировки по убыванию `s` у первых четырёх строк должны быть идентификаторы 2, 3, 4 и 5 именно в этом порядке.

```sql
CREATE TABLE ver_mor (
    id INT NOT NULL,
    k2 INT NOT NULL,
    s INT,
    a VARCHAR(40),
    b VARCHAR(40)
)
UNIQUE KEY(id, k2)
DISTRIBUTED BY HASH(id) BUCKETS 3
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true",
    "enable_unique_key_merge_on_write" = "false"
);

INSERT INTO ver_mor VALUES
    (1, 1, 100, 'old', 'x'), (2, 1, 90, 'a', 'x'), (3, 1, 80, 'b', 'x'),
    (4, 1, 70, 'c', 'x'), (5, 1, 60, 'd', 'x'), (6, 1, 50, 'e', 'x'),
    (7, 1, 40, 'f', 'x'), (8, 1, 30, 'g', 'x'), (9, 1, 20, 'h', 'x'),
    (10, 1, 10, 'i', 'x');

INSERT INTO ver_mor VALUES (1, 1, 0, 'new', 'x');
ANALYZE TABLE ver_mor WITH SYNC;

EXPLAIN VERBOSE
SELECT id, k2, s, a, b
FROM ver_mor
ORDER BY s DESC NULLS LAST, id
LIMIT 4;
```

В этом примере план показывает, какие столбцы Doris читает на каждом этапе. Идентификаторы узлов могут отличаться, а `TOPN OPT` может отсутствовать.

```text
3:VMaterializeNode
|  column_descs_lists[[`a` varchar(40) NULL, `b` varchar(40) NULL]]
2:VMERGING-EXCHANGE
1:VTOP-N(50)
0:VOlapScanNode(35)
   TOPN OPT:1
   final projections: id[#0], k2[#1], s[#2], __DORIS_GLOBAL_ROWID_COL__ver_mor[#7]
```

На этапе 1 считываются `id`, `k2`, `s` и идентификатор строки. При сканировании `k2` нужен для слияния версий, хотя запрос не сортирует по этому столбцу. После того как глобальный TopN отберёт четыре строки, на этапе 2 считываются `a` и `b` только для этих строк. В таблице MoW с той же схемой Doris может отложить чтение `k2` до этапа 2.

<!-- Knowledge type: configuration + operation + troubleshooting -->
<!-- Applicable scenarios: controlling File Cache writes during TOPN lazy materialization phase 2 in clusters with storage-compute separation -->

## Управление записью в File Cache на этапе 2 ленивой материализации {#control-file-cache-writes-during-lazy-materialization-phase-2}

В кластере с разделением хранения и вычислений на этапе 2 ленивой материализации TOPN оставшиеся столбцы считываются по идентификаторам строк, выбранных на этапе 1. Если немногочисленные строки результата разбросаны по множеству сегментов, блоки кэша, заполненные при таком выборочном чтении, могут редко использоваться повторно и вытеснять востребованные данные. В этом случае включите `enable_topn_lazy_mat_phase2_no_write_file_cache`, чтобы при промахе кэша на этапе 2 данные считывались напрямую из удалённого хранилища без записи в File Cache.

Результаты запроса остаются прежними. Переменная меняет только обработку промахов File Cache на этапе 2.

| Значение | Чтение на этапе 2 |
| :--- | :--- |
| `false` (по умолчанию) | Действует обычная политика чтения с заполнением кэша. При промахе Doris считывает данные из удалённого хранилища и записывает их в File Cache |
| `true` | Doris читает из локального кэша, только если блоки в состоянии `DOWNLOADED` полностью покрывают текущий диапазон чтения. Если какая-либо часть диапазона отсутствует в кэше или ещё загружается, Doris считывает весь текущий диапазон из удалённого хранилища без создания и записи блоков кэша |

Перед включением переменной учтите следующие ограничения.

- Переменная действует только в режиме разделения хранения и вычислений и управляет только этапом 2 ленивой материализации TOPN для внутренних таблиц Doris. На чтение внешних таблиц на этапе 2 она пока не влияет.
- Переменная поддерживает оба варианта внутренних таблиц Doris — с построчным хранением и без него.
- Переменная не удаляет существующие записи кэша и не влияет на запись в кэш на этапе 1, в других запросах или в других операторах. Поэтому общий объём записи в File Cache для запроса всё равно может быть больше нуля.
- Переменная не даёт дополнительного эффекта, если File Cache отключён или в плане выполнения отсутствует `MaterializeNode`.

### Пример использования {#basic-usage}

Для этого примера нужен кластер с разделением хранения и вычислений, в котором на BE включён File Cache. У пользователя должны быть права на создание и удаление таблиц, вставку и запрос данных в целевой базе данных. Сначала создайте внутреннюю таблицу Duplicate Key.

```sql
DROP TABLE IF EXISTS topn_file_cache_demo;

CREATE TABLE topn_file_cache_demo (
    id BIGINT NOT NULL,
    event_time DATETIME NOT NULL,
    payload VARCHAR(128) NOT NULL
)
ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true"
);

INSERT INTO topn_file_cache_demo VALUES
    (1, '2026-01-01 10:00:00', 'alpha'),
    (2, '2026-01-02 10:00:00', 'beta'),
    (3, '2026-01-03 10:00:00', 'gamma');
```

Включите профилирование и политику чтения без записи в кэш на этапе 2, проверьте план выполнения и выполните запрос.

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

EXPLAIN SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;

SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;
```

В плане выполнения должен присутствовать `MaterializeNode`. Запрос возвращает следующий результат независимо от того, включена ли переменная.

```text
+----+---------+
| id | payload |
+----+---------+
|  3 | gamma   |
|  2 | beta    |
+----+---------+
2 rows in set
```

Чтобы восстановить стандартную политику записи в кэш, выполните следующую команду.

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;
```

### Проверка политики кэширования в профиле запроса {#verify-the-cache-policy-in-profile}

Установите `profile_level` в `2`. В профиле запроса найдите метрики этапа 2 у оператора выполнения, соответствующего `MaterializeNode`.

| Что измеряется | Агрегированные метрики | Значение |
| :--- | :--- | :--- |
| Объём чтения | `TopNLazyMaterializationSecondPhaseRowsRead`, `TopNLazyMaterializationSecondPhaseSegmentsRead` | Число строк, прочитанных на этапе 2, и число сегментов, к которым выполнялось обращение на этом этапе |
| Чтение из локального кэша | `TopNLazyMaterializationSecondPhaseLocalIOCount`, `TopNLazyMaterializationSecondPhaseLocalIOBytes`, `TopNLazyMaterializationSecondPhaseLocalIOTime` | Число операций чтения из File Cache, объём в байтах и время чтения |
| Чтение из удалённого хранилища | `TopNLazyMaterializationSecondPhaseRemoteIOCount`, `TopNLazyMaterializationSecondPhaseRemoteIOBytes`, `TopNLazyMaterializationSecondPhaseRemoteIOTime` | Число операций чтения из удалённого хранилища, объём в байтах и время чтения |
| Чтение в обход кэша | `TopNLazyMaterializationSecondPhaseSkipCacheIOCount` | Число операций чтения из удалённого хранилища, при которых данные не записывались в File Cache |
| Запись в кэш | `TopNLazyMaterializationSecondPhaseWriteCacheBytes`, `TopNLazyMaterializationSecondPhaseWriteCacheIOTime` | Объём данных, записанных в File Cache, в байтах и время записи |

После включения политики чтения без записи в кэш проверьте значения метрик.

| Состояние кэша | Ожидаемые значения метрик |
| :--- | :--- |
| Текущий диапазон чтения закэширован лишь частично или отсутствует в кэше | `RemoteIOCount`, `RemoteIOBytes` и `SkipCacheIOCount` больше 0, а `WriteCacheBytes` равен 0 |
| Текущий диапазон чтения полностью покрыт загруженными блоками кэша | `LocalIOCount` и `LocalIOBytes` больше 0, а `RemoteIOCount`, `RemoteIOBytes` и `WriteCacheBytes` равны 0 |

В профиле также доступны метрики по каждому BE. В `TopNLazyMaterializationSecondPhasePerBackend` перечислены BE. В названиях остальных метрик `PerBackend` добавляется после `SecondPhase`, как в `TopNLazyMaterializationSecondPhasePerBackendRowsRead` и `TopNLazyMaterializationSecondPhasePerBackendWriteCacheBytes`. Элементы массивов соответствуют позициям BE в списке и накапливают данные нескольких операций чтения на этапе 2 в рамках одного запроса.

:::note
`TopNLazyMaterializationSecondPhaseWriteCacheBytes` учитывает только этап 2 ленивой материализации. Если общие метрики File Cache по-прежнему показывают запись, сначала выясните, произошла ли она на этапе 1 или в другом операторе. О том, как получить профиль запроса, см. раздел [Анализ профиля запроса](../query-profile.md).
:::

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: evaluating the actual benefit of TOPN optimization -->

## Как оценить влияние оптимизации TOPN на выполнение запроса {#check-the-execution-effect-of-topn-optimization}

Выполните приведённый выше запрос к таблице MoR в отдельном сеансе. Меняйте только порог глобальной ленивой материализации.

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;

SET topn_lazy_materialization_threshold = 0;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;

SET topn_lazy_materialization_threshold = 1024;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;
```

Сравните результаты, время выполнения и объём просканированных данных в байтах. При пороге `0` в плане не должно быть узла `VMaterializeNode`. После восстановления значения `1024` найдите этот узел и проверьте `TopNLazyMaterializationSecondPhaseRowsRead`, если метрика доступна. В одном из запусков три экземпляра оператора сканирования показали значения `RowsRead` 3, 3 и 4. На этапе 1 было прочитано в общей сложности 10 строк, а на этапе 2 — только 4. Число просканированных строк может меняться в зависимости от распределения данных и фильтрации.

Чтобы отдельно проверить динамическую фильтрацию при наличии статистики, оставьте остальные настройки без изменений и сравните выполнение при значениях `topn_filter_ratio` `0` и `0.5`. Проверьте наличие `TOPN OPT` в плане и следующие метрики в профиле запроса.

| Метрика | Значение | Ожидаемая тенденция |
| :--- | :--- | :--- |
| `RowsZonemapRuntimePredicateFiltered` | Число строк, отфильтрованных RuntimePredicate | Чем больше, тем лучше |
| `NumSegmentFiltered` | Число файлов данных (сегментов), исключённых фильтрацией | Чем больше, тем лучше |
| `BlockConditionsFilteredZonemapRuntimePredicateTime` | Время, которое RuntimePredicate затратил на фильтрацию данных | Чем меньше, тем лучше |

> Примечание. В версиях до 2.0.3 метрики `RuntimePredicate` ещё не собираются отдельно. Их можно приблизительно оценить по общим метрикам Zonemap.

**Пример профиля запроса**

```text
    SegmentIterator:
          -  BitmapIndexFilterTimer:  46.54us
          -  BlockConditionsFilteredBloomFilterTime:  10.352us
          -  BlockConditionsFilteredDictTime:  7.299us
          -  BlockConditionsFilteredTime:  202.23ms
          -  BlockConditionsFilteredZonemapRuntimePredicateTime:  0ns
          -  BlockConditionsFilteredZonemapTime:  402.917ms
          -  BlockInitSeekCount:  399
          -  BlockInitSeekTime:  11.309ms
          -  BlockInitTime:  215.59ms
          -  BlockLoadTime:  7s567ms
          -  BlocksLoad:  392.97K  (392970)
          -  CachedPagesNum:  0
          -  CollectIteratorMergeTime:  0ns
          -  CollectIteratorNormalTime:  0ns
          -  CompressedBytesRead:  29.76  MB
          -  DecompressorTimer:  427.713ms
          -  ExprFilterEvalTime:  3s930ms
          -  FirstReadSeekCount:  392.921K  (392921)
          -  FirstReadSeekTime:  528.287ms
          -  FirstReadTime:  1s134ms
          -  IOTimer:  51.286ms
          -  InvertedIndexFilterTime:  49.457us
          -  InvertedIndexQueryBitmapCopyTime:  0ns
          -  InvertedIndexQueryBitmapOpTime:  0ns
          -  InvertedIndexQueryCacheHit:  0
          -  InvertedIndexQueryCacheMiss:  0
          -  InvertedIndexQueryTime:  0ns
          -  InvertedIndexSearcherOpenTime:  0ns
          -  InvertedIndexSearcherSearchTime:  0ns
          -  LazyReadSeekCount:  0
          -  LazyReadSeekTime:  0ns
          -  LazyReadTime:  106.952us
          -  NumSegmentFiltered:  0
          -  NumSegmentTotal:  50
          -  OutputColumnTime:  61.987ms
          -  OutputIndexResultColumnTimer:  12.345ms
          -  RawRowsRead:  3.929151M  (3929151)
          -  RowsBitmapIndexFiltered:  0
          -  RowsBloomFilterFiltered:  0
          -  RowsConditionsFiltered:  6.38976M  (6389760)
          -  RowsDictFiltered:  0
          -  RowsInvertedIndexFiltered:  0
          -  RowsKeyRangeFiltered:  0
          -  RowsShortCircuitPredFiltered:  0
          -  RowsShortCircuitPredInput:  0
          -  RowsStatsFiltered:  6.38976M  (6389760)
          -  RowsVectorPredFiltered:  0
          -  RowsVectorPredInput:  0
          -  RowsZonemapRuntimePredicateFiltered:  6.38976M  (6389760)
          -  SecondReadTime:  0ns
          -  ShortPredEvalTime:  0ns
          -  TotalPagesNum:  2.301K  (2301)
          -  UncompressedBytesRead:  137.99  MB
          -  VectorPredEvalTime:  0ns
```

<!-- Knowledge type: FAQ -->
<!-- Applicable scenarios: common questions and troubleshooting -->

## Частые вопросы (FAQ) и устранение неполадок {#frequently-asked-questions-faq--troubleshooting}

**Вопрос 1. Почему в выводе EXPLAIN может отсутствовать `TOPN OPT`?**

Проверьте, поддерживает ли первое выражение сортировки динамическую фильтрацию и можно ли передать фильтр оператору сканирования. Если статистика доступна, Doris пропускает фильтрацию, когда `LIMIT + OFFSET` равно произведению оценки числа сканируемых строк на `topn_filter_ratio` или превышает его.

**Вопрос 2. Почему запрос стал выполняться медленнее?**

Сравните число просканированных строк, время сортировки и затраты на чтение на этапе 2. Если выбранные строки разбросаны по множеству сегментов, затраты на выборочное чтение могут превысить выигрыш от чтения меньшего числа столбцов на этапе 1.

**Вопрос 3. Как отключить только глобальную ленивую материализацию при обычном сканировании внутренних таблиц?**

Выполните `SET topn_lazy_materialization_threshold = 0;`, оставив `topn_opt_limit_threshold` и `topn_filter_ratio` без изменений.

**Вопрос 4. Почему при сканировании в режиме MoR читается больше четырёх строк, хотя в плане указан `SORT LIMIT 4`?**

В режиме MoR версии сливаются для каждого ключа. Каждый экземпляр оператора сканирования отбирает локальных кандидатов, поэтому общее число прочитанных строк может превышать глобальный `LIMIT`. Даже если на этапе 1 сканируется вся таблица, на этапе 2 по-прежнему можно считать столбцы только для четырёх выбранных строк.

**Вопрос 5. Почему запрос всё ещё записывает данные в File Cache после включения политики чтения без записи в кэш на этапе 2?**

Политика управляет только этапом 2 ленивой материализации TOPN для внутренних таблиц Doris. На этапе 1, в других операторах и при чтении внешних таблиц запись в File Cache по-прежнему возможна. Чтобы выяснить, была ли запись в кэш на этапе 2, смотрите `TopNLazyMaterializationSecondPhaseWriteCacheBytes`. Суммарный объём записи относится ко всему запросу.

### Можно ли повысить порог 1024 для запросов с большим LIMIT? {#larger-topn-limits}

Да. По умолчанию оба порога равны 1024. Для запроса с `LIMIT 5000` повысьте `topn_lazy_materialization_threshold`, чтобы проверить глобальную ленивую материализацию. Чтобы проверить передачу ограничения по префиксу ключа на уровень хранения, настройте `topn_opt_limit_threshold` отдельно. В этом примере повышается только порог глобальной ленивой материализации.

```sql
SET topn_lazy_materialization_threshold = 10000;
```

Сравните планы, задержку, пиковое потребление памяти и чтение на этапе 2 при типичной параллельной нагрузке. Чтение большего числа строк может увеличить объём удалённого ввода-вывода в кластере с разделением вычислений и хранения. После проверки восстановите значение по умолчанию командой `SET topn_lazy_materialization_threshold = 1024;`.

## Краткий справочник по параметрам {#quick-reference-for-related-parameters}

| Что требуется | Настройка |
| :--- | :--- |
| Отключить передачу ограничения сортировки по префиксу ключа на уровень хранения | `SET topn_opt_limit_threshold = 0;` |
| Отключить глобальную ленивую материализацию при обычном сканировании внутренних таблиц | `SET topn_lazy_materialization_threshold = 0;` |
| Изменить коэффициент динамической фильтрации | Измените `topn_filter_ratio` |
| Не записывать в File Cache данные, считанные на этапе 2 при промахе кэша | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;` |
| Восстановить стандартную политику записи в кэш на этапе 2 | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;` |
