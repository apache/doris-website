---
{
    "title": "Защищённые подключения MySQL",
    "language": "ru",
    "description": "Руководство по настройке шифрования SSL/TLS в Apache Doris. Защищённые подключения клиентов MySQL, односторонняя и взаимная аутентификация (mTLS), создание и настройка сертификатов."
}
---

<!-- Knowledge type: Operation steps / Configuration parameters -->
<!-- Applicable scenarios: Data transport encryption / Client identity authentication / Security compliance -->

В этом руководстве описано, как включить шифрование SSL/TLS для обмена данными между Apache Doris и клиентами MySQL. В нём рассматриваются быстрая настройка шифрования, способы подключения клиентов, взаимная аутентификация (mTLS), настройка и создание собственных сертификатов.

## Сценарии использования {#applicable-scenarios}

| Сценарий | Рекомендуемый подход |
|------|----------|
| Шифрование передаваемых данных для типовых бизнес-задач | Включить одностороннюю аутентификацию (по умолчанию) |
| Соблюдение нормативных требований в финансовых, государственных и корпоративных организациях | Включить взаимную аутентификацию (mTLS) |
| Использование сертификатов, выданных внутренним центром сертификации (CA) организации | Настроить собственные сертификаты |
| Быстрая проверка только в рамках PoC или в среде разработки | Использовать встроенные сертификаты Doris, предусмотренные по умолчанию |

## Предварительные требования {#prerequisites}

- Кластер Apache Doris развёрнут и работает в штатном режиме
- Версия клиента MySQL >= 5.7.11 (в более ранних версиях клиента используется другой синтаксис параметров SSL)
- В настоящее время поддерживаются версии протокола TLS 1.2 и TLS 1.3
- У вас есть права на изменение файла `conf/fe.conf` на узлах FE и на перезапуск FE

## Порядок действий {#process-overview}

1. Включите SSL в конфигурации FE (если требуется повышенный уровень безопасности, включите также mTLS)
2. Перезапустите FE, чтобы применить настройки
3. Установите зашифрованное соединение с помощью клиента MySQL, указав значение параметра `--ssl-mode`
4. При необходимости замените сертификаты по умолчанию собственными

## Сравнение режимов аутентификации SSL {#ssl-authentication-mode-comparison}

<!-- Knowledge type: Architecture selection decision -->

Doris поддерживает два режима аутентификации SSL. Выберите режим с учётом требований к безопасности.

| Режим аутентификации | Описание | Сценарий использования |
|----------|------|----------|
| Односторонняя аутентификация (по умолчанию) | Проверяется только сертификат сервера | Стандартные требования к безопасности |
| Взаимная аутентификация (mTLS) | Проверяются оба сертификата — сервера и клиента | Повышенные требования к безопасности |

## Быстрая настройка шифрования SSL {#quick-start-enable-ssl-encrypted-connection}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: First-time SSL enablement / Quick verification with default certificates -->

В комплект Doris входят файлы ключей и сертификатов по умолчанию, поэтому SSL можно включить без создания дополнительных сертификатов. Для этого достаточно выполнить два шага.

### Шаг 1. Включите SSL на FE {#step-1-enable-ssl-on-fe}

Добавьте следующие настройки в файл конфигурации FE `conf/fe.conf` и перезапустите FE.

```properties
enable_ssl = true
```

### Шаг 2. Подключитесь с помощью клиента MySQL {#step-2-connect-using-the-mysql-client}

```shell
mysql --ssl-mode=REQUIRED -uroot -P9030 -h127.0.0.1
```

## Режимы подключения клиента по SSL {#client-ssl-connection-modes}

<!-- Knowledge type: Configuration parameters -->

Режим подключения клиента MySQL задаётся параметром `--ssl-mode`. Доступные режимы приведены в таблице.

| Режим SSL | Описание | Пример команды |
|----------|------|----------|
| PREFERRED (по умолчанию) | Сначала пытается установить SSL-соединение. Если это не удаётся, подключается без шифрования | `mysql -uroot -P9030 -h127.0.0.1` |
| DISABLE | Отключает SSL и устанавливает соединение без шифрования | `mysql --ssl-mode=DISABLE -uroot -P9030 -h127.0.0.1` |
| REQUIRED | Требует подключения по SSL | `mysql --ssl-mode=REQUIRED -uroot -P9030 -h127.0.0.1` |
| VERIFY_CA | Требует подключения по SSL и проверяет сертификат сервера по сертификату CA (используется в сценариях с mTLS) | См. [Настройка взаимной аутентификации (mTLS)](#configure-mutual-authentication-mtls) |

:::note Примечание
Параметр `--ssl-mode` появился в MySQL 5.7.11. Если вы используете более раннюю версию клиента MySQL, обратитесь к [официальной документации MySQL](https://dev.mysql.com/doc/connector-j/en/connector-j-connp-props-security.html).
:::

## Настройка взаимной аутентификации (mTLS) {#configure-mutual-authentication-mtls}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: High security requirements / Strong client identity verification -->

При использовании mTLS сервер проверяет подлинность клиента, а клиент, в свою очередь, проверяет сертификат сервера. Этот режим подходит для сценариев со строгими требованиями к подтверждению подлинности подключающейся стороны.

### Шаг 1. Включите mTLS {#step-1-enable-mtls}

Добавьте следующие настройки в файл конфигурации FE `conf/fe.conf` и перезапустите FE.

```properties
enable_ssl = true
ssl_force_client_auth = true
```

### Шаг 2. Подключитесь с клиента с помощью сертификатов {#step-2-connect-from-the-client-using-certificates}

При подключении по mTLS клиент должен указать сертификат CA, сертификат клиента и закрытый ключ.

```shell
mysql --ssl-mode=VERIFY_CA -uroot -P9030 -h127.0.0.1 \
    --tls-version=TLSv1.2 \
    --ssl-ca=/path/to/your/ca.pem \
    --ssl-cert=/path/to/your/client-cert.pem \
    --ssl-key=/path/to/your/client-key.pem
```

### Сертификаты клиента по умолчанию {#default-client-certificates}

Файлы сертификатов клиента, поставляемые с Doris по умолчанию, находятся в каталоге `Doris/conf/mysql_ssl_default_certificate/client_certificate/`.

| Имя файла | Описание |
|--------|------|
| `ca.pem` | Сертификат CA |
| `client-cert.pem` | Сертификат клиента |
| `client-key.pem` | Закрытый ключ клиента |

## Настройка сертификатов {#certificate-configuration-details}

<!-- Knowledge type: Configuration parameters -->

Чтобы включить SSL в Doris, необходимо настроить ключ и сертификат CA, а также ключ и сертификат сервера. Для взаимной аутентификации необходимо также настроить ключ и сертификат клиента.

### Сертификаты по умолчанию {#default-certificates}

Файлы сертификатов, входящие в комплект Doris, готовы к использованию.

| Тип сертификата | Путь по умолчанию | Пароль по умолчанию |
|----------|----------|----------|
| Сертификат CA | `Doris/fe/mysql_ssl_default_certificate/ca_certificate.p12` | `doris` |
| Сертификат сервера | `Doris/fe/mysql_ssl_default_certificate/server_certificate.p12` | `doris` |
| Сертификат клиента | `Doris/fe/mysql_ssl_default_certificate/client_certificate/` | - |

### Собственные сертификаты {#custom-certificates}

Чтобы использовать собственные сертификаты, добавьте следующие настройки в файл конфигурации FE `conf/fe.conf`.

**Настройка сертификата CA**

```properties
mysql_ssl_default_ca_certificate = /path/to/your/ca_certificate.p12
mysql_ssl_default_ca_certificate_password = your_password
```

**Настройка сертификата сервера**

```properties
mysql_ssl_default_server_certificate = /path/to/your/server_certificate.p12
mysql_ssl_default_server_certificate_password = your_password
```

:::tip Совет
Чтобы указать другой формат сертификатов, измените значение параметра `ssl_trust_store_type` в `conf/fe.conf`. По умолчанию используется `PKCS12`.
:::

## Создание собственных сертификатов {#generate-custom-certificates}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: Use enterprise CA / Replace default certificates with self-signed certificates -->

Собственные сертификаты можно создать с помощью OpenSSL. Полный набор команд приведён в [разделе о создании SSL-сертификатов официальной документации MySQL](https://dev.mysql.com/doc/refman/8.0/en/creating-ssl-files-using-openssl.html).

### Шаг 1. Создайте ключи и сертификаты для CA, сервера и клиента {#step-1-generate-keys-and-certificates-for-ca-server-and-client}

```shell
# Generate the CA certificate
openssl genrsa 2048 > ca-key.pem
openssl req -new -x509 -nodes -days 3600 \
    -key ca-key.pem -out ca.pem

# Generate the server-side certificate and sign it with the CA above
# server-cert.pem = public key, server-key.pem = private key
openssl req -newkey rsa:2048 -days 3600 \
    -nodes -keyout server-key.pem -out server-req.pem
openssl rsa -in server-key.pem -out server-key.pem
openssl x509 -req -in server-req.pem -days 3600 \
    -CA ca.pem -CAkey ca-key.pem -set_serial 01 -out server-cert.pem

# Generate the client-side certificate and sign it with the CA above
# client-cert.pem = public key, client-key.pem = private key
openssl req -newkey rsa:2048 -days 3600 \
    -nodes -keyout client-key.pem -out client-req.pem
openssl rsa -in client-key.pem -out client-key.pem
openssl x509 -req -in client-req.pem -days 3600 \
    -CA ca.pem -CAkey ca-key.pem -set_serial 01 -out client-cert.pem
```

### Шаг 2. Проверьте сертификаты {#step-2-verify-the-certificates}

```shell
openssl verify -CAfile ca.pem server-cert.pem client-cert.pem
```

### Шаг 3. Упаковка в формат PKCS#12 {#step-3-package-as-pkcs12-format}

Чтобы Doris мог использовать эти данные, упакуйте ключ и сертификат CA, а также ключ и сертификат сервера в отдельные файлы формата PKCS#12 (P12).

```shell
# Package the CA key and certificate
openssl pkcs12 -inkey ca-key.pem -in ca.pem -export -out ca_certificate.p12

# Package the server-side key and certificate
openssl pkcs12 -inkey server-key.pem -in server-cert.pem -export -out server_certificate.p12
```

:::info Дополнительная информация
Подробнее о создании самоподписанных сертификатов с помощью OpenSSL см. в [официальной документации IBM](https://www.ibm.com/docs/en/api-connect/2018.x?topic=overview-generating-self-signed-certificate-using-openssl).
:::

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: SSL connection failure / Certificate configuration errors -->

### Вопрос: почему клиент сообщает, что параметр `--ssl-mode` не распознан? {#q-the-client-reports-that-the---ssl-mode-parameter-is-not-recognized}

Используется версия клиента MySQL ниже 5.7.11. Обновите клиент MySQL или найдите соответствующие параметры подключения в документации MySQL Connector/J.

### Вопрос: почему после включения `enable_ssl=true` клиент по-прежнему подключается без шифрования? {#q-after-enabling-enable_ssltrue-the-client-still-connects-with-a-plain-connection}

По умолчанию клиент использует режим `PREFERRED`, в котором SSL необязателен. На стороне клиента используйте `--ssl-mode=REQUIRED` или `VERIFY_CA`.

### Вопрос: почему не удаётся подключиться в режиме mTLS? {#q-connection-fails-in-mtls-mode}

Не указан сертификат клиента, сертификат CA или закрытый ключ либо указан неверный путь. Убедитесь, что параметры `--ssl-ca`, `--ssl-cert` и `--ssl-key` указывают на нужные файлы.

### Вопрос: почему не удаётся загрузить собственный сертификат? {#q-custom-certificate-fails-to-load}

Формат сертификата не соответствует значению `ssl_trust_store_type` или указан неверный пароль. Проверьте, используется ли формат PKCS12, либо явно задайте `ssl_trust_store_type` и проверьте пароль.
