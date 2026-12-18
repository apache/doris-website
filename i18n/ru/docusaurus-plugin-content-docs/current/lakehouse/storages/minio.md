---
{
    "title": "MinIO | Хранилища",
    "language": "ru",
    "description": "В этом документе описаны параметры доступа к MinIO для следующих сценариев:",
    "sidebar_label": "MinIO"
}
---

# MinIO {#minio}

В этом документе описаны параметры доступа к MinIO для следующих сценариев:

- Настройка Catalog
- Настройка табличных функций
- Настройка Broker Load
- Настройка экспорта
- Настройка Outfile

**Doris обращается к MinIO через клиент S3 по протоколу, совместимому с S3.**

## Обзор параметров {#parameter-overview}

| Имя параметра | Прежнее имя | Описание | Значение по умолчанию | Обязательный |
| ------------- | ----------- | -------- | --------------------- | ------------ |
| minio.endpoint | s3.endpoint | Конечная точка для доступа к MinIO | | Да |
| minio.access_key | s3.access_key | Ключ доступа MinIO для аутентификации | | Да |
| minio.secret_key | s3.secret_key | Секретный ключ MinIO, используемый вместе с ключом доступа | | Да |
| minio.connection.maximum | s3.connection.maximum | Максимальное число соединений клиента S3 со службой MinIO | 50 | Нет |
| minio.connection.request.timeout | s3.connection.request.timeout | Тайм-аут запроса S3 при обращении к службе MinIO, в миллисекундах | 3000 | Нет |
| minio.connection.timeout | s3.connection.timeout | Тайм-аут установления соединения S3 со службой MinIO, в миллисекундах | 1000 | Нет |
| minio.use_path_style | use_path_style | Определяет, указывается ли имя бакета в пути. Для совместимости с MinIO и другими S3-совместимыми сервисами вне AWS рекомендуется установить значение true | FALSE | Нет |

### Доступ с указанием бакета в пути {#using-path-style-access}

По умолчанию MinIO включает имя бакета в имя хоста. MinIO также поддерживает указание имени бакета в пути. Режим доступа можно переключить с помощью параметра `minio.use_path_style`.

- Имя бакета в имени хоста (по умолчанию) — `https://bucket.minio.example.com`
- Имя бакета в пути (если этот режим включён) — `https://minio.example.com/bucket`

## Пример конфигурации {#example-configuration}

```properties
"minio.access_key" = "your-access-key",
"minio.secret_key" = "your-secret-key",
"minio.endpoint" = "http://minio.example.com:9000"
```

Пример для версий до 3.1

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "http://minio.example.com:9000"
```

## Рекомендации по использованию {#usage-recommendations}

* Для единообразия и ясности в именах параметров MinIO рекомендуется использовать префикс `minio.`.
* В версиях до 3.1 используйте прежний префикс `s3.`.
* Параметры пула соединений можно настроить с учётом требований к параллелизму, чтобы избежать проблем с подключением.
