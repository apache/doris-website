---
{
    "title": "workload_groups",
    "language": "ru",
    "description": "Хранит сведения о конфигурации групп рабочих нагрузок."
}
---

## Обзор {#overview}

Хранит сведения о конфигурации групп рабочих нагрузок.

## База данных {#database}


`information_schema`


## Сведения о таблице {#table-information}

| Имя столбца | Тип | Описание |
| --- | --- | --- |
| ID | bigint | Идентификатор группы рабочих нагрузок |
| NAME | varchar(256) | Имя группы рабочих нагрузок |
| MIN_CPU_PERCENT | varchar(256) | Минимальная гарантированная доля ресурсов CPU в процентах |
| MAX_CPU_PERCENT | varchar(256) | Максимальная доля ресурсов CPU в процентах |
| MIN_MEMORY_PERCENT | varchar(256) | Минимальная гарантированная доля памяти в процентах |
| MAX_MEMORY_PERCENT | varchar(256) | Максимальная доля памяти в процентах |
| MAX_CONCURRENCY | bigint | Максимальное число одновременно выполняемых запросов на одном FE |
| MAX_QUEUE_SIZE | bigint | Максимальная длина очереди на одном FE |
| QUEUE_TIMEOUT | bigint | Предельное время ожидания в очереди в миллисекундах |
| SCAN_THREAD_NUM | bigint | Число потоков локального сканирования |
| MAX_REMOTE_SCAN_THREAD_NUM | bigint | Максимальное число потоков удалённого сканирования |
| MIN_REMOTE_SCAN_THREAD_NUM | bigint | Минимальное число потоков удалённого сканирования |
| MEMORY_LOW_WATERMARK | varchar(256) | Нижний порог использования памяти в процентах от лимита памяти группы |
| MEMORY_HIGH_WATERMARK | varchar(256) | Верхний порог использования памяти в процентах от лимита памяти группы |
| COMPUTE_GROUP | varchar(256) | Вычислительная группа. В режиме с совмещёнными хранением и вычислениями здесь указывается группа ресурсов (Tag) |
| READ_BYTES_PER_SECOND | bigint | Ограничение скорости локального чтения в байтах в секунду. Значение -1 означает отсутствие ограничения |
| REMOTE_READ_BYTES_PER_SECOND | bigint | Ограничение скорости удалённого чтения в байтах в секунду. Значение -1 означает отсутствие ограничения |

В этой таблице хранятся сведения о конфигурации. Поля `slot_memory_policy`, `running_query_num` и `waiting_query_num` в ней отсутствуют. Чтобы просмотреть эти поля, выполните [SHOW WORKLOAD GROUPS](../../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS).
