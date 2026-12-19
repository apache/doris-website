---
{
    "title": "Huawei OBS",
    "language": "ru",
    "description": "В этом документе описаны параметры доступа к Huawei Cloud OBS для следующих сценариев:"
}
---

В этом документе описаны параметры доступа к Huawei Cloud OBS для следующих сценариев:

- Свойства Catalog
- Свойства табличных функций
- Свойства Broker Load
- Свойства Export
- Свойства Outfile

**Doris обращается к Huawei Cloud OBS через клиент S3 по протоколу, совместимому с S3.**

## Обзор параметров {#parameter-overview}

| Имя параметра | Прежнее имя | Описание | Значение по умолчанию | Обязательный |
| ---------------------------- | ------------------------ | ------------------------------------------------------------ | ------------- | -------- |
| obs.endpoint | s3.endpoint | Конечная точка OBS для доступа к Huawei Cloud OBS | | Да |
| obs.access_key | s3.access_key | Ключ доступа OBS для аутентификации | | Да |
| obs.secret_key | s3.secret_key | Секретный ключ OBS, используемый вместе с ключом доступа для аутентификации | | Да |
| obs.region | s3.region | Регион Huawei Cloud OBS | | Нет |
| obs.use_path_style | use_path_style | Определяет, используется ли адресация в стиле пути. Для совместимости с сервисами S3 вне AWS, такими как MinIO/Ceph, рекомендуется установить значение true | FALSE | Нет |
| obs.connection.maximum | s3.connection.maximum | Максимальное число соединений с сервисом OBS | 50 | Нет |
| obs.connection.request.timeout | s3.connection.request.timeout | Тайм-аут запроса при подключении к сервису OBS, в миллисекундах | 3000 | Нет |
| obs.connection.timeout | s3.connection.timeout | Тайм-аут установления соединения с сервисом OBS, в миллисекундах | 1000 | Нет |

> В версиях до 3.1 используйте прежние имена параметров.

## Пример конфигурации {#example-configuration}

```properties
"obs.access_key" = "your-access-key",
"obs.secret_key" = "your-secret-key",
"obs.endpoint" = "obs.cn-north-4.myhuaweicloud.com",
"obs.region" = "cn-north-4"
```

Для версий до 3.1:

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "obs.cn-north-4.myhuaweicloud.com",
"s3.region" = "cn-north-4",
```

## Рекомендации по использованию {#usage-recommendations}

* Для параметров конфигурации рекомендуется использовать префикс `obs.`, чтобы настройки Huawei Cloud OBS обозначались единообразно и их назначение было понятно.
* В версиях до 3.1 используйте прежние имена параметров с префиксом `s3.`.
* Рекомендуется задать `obs.region`. Это помогает обращаться к нужному региону и может повысить производительность.
* Чтобы избежать блокировки соединений, параметры пула соединений можно настроить с учётом требуемого уровня параллелизма.
