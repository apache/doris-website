---
{
    "title": "SeaweedFS | Хранилища",
    "language": "ru",
    "description": "В этом документе описаны параметры доступа к SeaweedFS для перечисленных ниже сценариев.",
    "sidebar_label": "SeaweedFS"
}
---

# SeaweedFS {#seaweedfs}

В этом документе описаны параметры доступа к [SeaweedFS](https://seaweedfs.com/) для перечисленных ниже сценариев.

- Свойства объекта Catalog
- Свойства табличных функций
- Свойства Broker Load
- Свойства Export
- Свойства Outfile

**Doris обращается к SeaweedFS через клиент S3 по протоколу, совместимому с S3.** На этой странице рассматриваются обычные бакеты S3 в SeaweedFS. Если таблицы Iceberg хранятся в бакетах типа S3 Table Buckets в SeaweedFS (REST Catalog и S3 обслуживаются одним и тем же процессом `weed`), см. раздел [Интеграция с SeaweedFS](../best-practices/doris-seaweedfs.md).

## Быстрый старт с `weed mini` {#quick-start-with-weed-mini}

Команда `weed mini` запускает конечную точку S3 SeaweedFS в одном процессе. При запуске команда берёт учётные данные из переменных окружения и создаёт указанный в них бакет.

```bash
AWS_ACCESS_KEY_ID=admin \
AWS_SECRET_ACCESS_KEY=secret \
S3_BUCKET=my-bucket \
weed mini -dir=/data
```

После запуска конечная точка S3 доступна по адресу `http://localhost:8333`. Бакет `my-bucket` уже создан, и для доступа можно использовать учётные данные `admin` / `secret`. В разделе [Быстрый старт с `weed mini`](https://github.com/seaweedfs/seaweedfs/wiki/Quick-Start-with-weed-mini) описано, как использовать Docker, задавать свои порты, создавать несколько бакетов и настраивать обратный прокси-сервер.

## Обзор параметров {#parameter-overview}

Доступ к SeaweedFS осуществляется по протоколу, совместимому с S3, поэтому используются те же свойства `s3.*`, что и для AWS S3.

| Имя свойства | Описание | По умолчанию | Обязательное |
| --- | --- | --- | --- |
| s3.endpoint | Адрес конечной точки шлюза S3 в SeaweedFS, например `http://seaweedfs.example.com:8333` | | Да |
| s3.access_key | Ключ доступа, заданный в конфигурации IAM для S3 в SeaweedFS | | Да |
| s3.secret_key | Секретный ключ, соответствующий `s3.access_key` | | Да |
| s3.region | Регион. SeaweedFS принимает значение без проверки. AWS S3 SDK требует указать значение, например `us-east-1` | | Да |
| use_path_style | Установите значение `true`. SeaweedFS предоставляет доступ к объектам по адресу `http://<endpoint>/<bucket>/<key>` | FALSE | Нет |
| s3.connection.maximum | Максимальное число подключений к шлюзу S3 в SeaweedFS | 50 | Нет |
| s3.connection.request.timeout | Тайм-аут запроса в миллисекундах | 3000 | Нет |
| s3.connection.timeout | Тайм-аут установления подключения в миллисекундах | 1000 | Нет |

### Доступ с указанием бакета в пути {#using-path-style-access}

SeaweedFS использует адресацию с именем бакета в пути (`http://<endpoint>/<bucket>/<key>`) и обходится без отдельных поддоменов DNS для бакетов. Поэтому для каждого подключения задавайте `use_path_style = true`.

## Пример конфигурации {#example-configuration}

```properties
"s3.access_key" = "your-access-key",
"s3.secret_key" = "your-secret-key",
"s3.endpoint" = "http://seaweedfs.example.com:8333",
"s3.region" = "us-east-1",
"use_path_style" = "true"
```

## Рекомендации по использованию {#usage-recommendations}

* Задайте `use_path_style = true`. SeaweedFS обходится без отдельных поддоменов DNS для бакетов.
* `s3.region` — обязательное свойство для AWS S3 SDK. SeaweedFS игнорирует его, поэтому подойдёт любое непустое значение.
* Если вы используете HTTPS, настройте терминацию TLS на обратном прокси-сервере и запустите `weed` с параметром `-s3.externalUrl=https://<proxy>`, чтобы работала проверка подписей S3.
* Если таблицы Iceberg хранятся в бакетах типа S3 Table Buckets в SeaweedFS, см. раздел [Интеграция с SeaweedFS](../best-practices/doris-seaweedfs.md).
