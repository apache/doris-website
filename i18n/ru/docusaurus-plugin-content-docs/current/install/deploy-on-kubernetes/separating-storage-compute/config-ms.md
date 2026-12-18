---
{
    "title": "Настройка MetaService",
    "language": "ru",
    "description": "Подробное руководство по настройке компонента управления метаданными MetaService. В нём описано, как настроить подключение к FoundationDB, выбрать образ, выделить ресурсы, задать параметры запуска и настроить тайм-ауты проверок сервиса.",
    "keywords": ["Doris", "Разделение хранения и вычислений", "Kubernetes", "MetaService", "FoundationDB", "Метаданные", "Настройка"]
}
---

Перед настройкой доступа к FDB убедитесь, что в сборку MetaService входит клиент, совместимый с серией версий сервера FDB. Установка клиента Operator не обновляет MetaService. Установка фиксированной версии и варианты обеспечения совместимости описаны в разделе [Развёртывание FoundationDB](install-fdb.md). При удалении отдельного кластера Doris сохраните общий кластер FDB.

## Чему вы научитесь в этой главе {#what-you-will-learn-in-this-chapter}

- Настраивать параметры подключения MetaService к FoundationDB
- Выбирать версию образа MetaService
- Выделять вычислительные ресурсы для MetaService
- Задавать параметры запуска MetaService через ConfigMap
- Настраивать тайм-аут проверки работоспособности и тайм-аут запуска MetaService

## Обзор {#overview}

MetaService управляет метаданными кластера Doris с разделением хранения и вычислений. Сервис доступен только внутри кластера. Он не хранит собственного состояния и обычно развёртывается по схеме «активный — резервный». В этой главе описано, как настроить MetaService в ресурсе `DorisDisaggregatedCluster`.

В таблице перечислены все параметры настройки.

| Задача | Поле конфигурации | Обязательность | Когда применяется |
|----------|----------|----------|----------|
| Подключение к FoundationDB | `fdb.configMapNamespaceName` или `fdb.address` | Обязательно | Во всех случаях |
| Выбор образа | `image` | Необязательно | Если версия образа в примере развёртывания не подходит |
| Выделение вычислительных ресурсов | `requests` / `limits` | Необязательно | Если нужно ограничить потребление ресурсов CPU и памяти |
| Настройка параметров запуска | `configMaps` | Необязательно | Если нужно изменить параметры запуска по умолчанию |
| Тайм-аут проверки работоспособности | `liveTimeout` | Необязательно | Если тайм-аут по умолчанию в 180 секунд не подходит |
| Тайм-аут запуска | `startTimeout` | Необязательно | Если тайм-аут по умолчанию в 300 секунд не подходит |

## 1. Подключение к FoundationDB {#1-connect-to-foundationdb}

MetaService хранит метаданные в FoundationDB, поэтому ему нужны параметры подключения к FoundationDB. Есть два способа настройки в зависимости от того, как развёрнута FoundationDB.

| Способ развёртывания FoundationDB | Рекомендуемый способ настройки | Поле конфигурации |
|----------------------|--------------|----------|
| В Kubernetes через `fdb-kubernetes-operator` | Указать ссылку на ConfigMap, который Operator создаёт автоматически | `fdb.configMapNamespaceName` |
| Напрямую на физических серверах | Указать адрес подключения напрямую | `fdb.address` |

### Способ 1. Настройка подключения через ConfigMap {#method-1-configure-access-information-through-a-configmap}

Если кластер FoundationDB развёрнут через `fdb-kubernetes-operator`, можно использовать ConfigMap, который Operator создаёт автоматически. В нём содержится адрес подключения к FoundationDB.

```yaml
spec:
  metaService:
    fdb:
      configMapNamespaceName:
        name: ${foundationdbConfigMapName}
        namespace: ${namespace}
```

Параметры

- `${foundationdbConfigMapName}` — имя ConfigMap
- `${namespace}` — пространство имён, в котором развёрнута FoundationDB

Как найти ConfigMap, созданный `fdb-kubernetes-operator`, описано в разделе [Получение ConfigMap с параметрами подключения к FoundationDB](install-fdb.md#get-the-configmap-that-contains-foundationdb-access-information) главы о развёртывании FoundationDB.

### Способ 2. Прямое указание адреса подключения {#method-2-configure-the-access-address-directly}

Если FoundationDB развёрнута на физических серверах, укажите адрес подключения непосредственно в конфигурации MetaService, как показано в примере ниже.

```yaml
spec:
  metaService:
    fdb:
      address: ${fdbEndpoint}
```

Параметры

- `${fdbEndpoint}` — строка подключения к FoundationDB в формате `<description>:<ID>@<IP>:<port>[,<IP>:<port>...]`

Как получить строку подключения и какие требования действуют для сети и версий, описано в разделе [Использование существующей FoundationDB](install-doris-cluster.md#use-existing-fdb). Порядок развёртывания FoundationDB на физических серверах приведён в разделе [Ручное развёртывание кластера с разделением хранения и вычислений](../../deploy-manually/separating-storage-compute-deploy-manually).

## 2. Выбор образа {#2-customize-the-image}

Версия образа MetaService в примере развёртывания может быть не самой новой. Чтобы указать нужную версию образа, используйте формат из примера ниже.

```yaml
spec:
  metaService:
    image: ${msImage}
```

Параметры

- `${msImage}` — образ MetaService для развёртывания. Используйте официальный [образ MetaService](https://hub.docker.com/r/apache/doris) от Doris с префиксом `ms` в теге.

## 3. Выделение вычислительных ресурсов {#3-allocate-compute-resources}

С помощью ограничений ресурсов Kubernetes выделите MetaService необходимый объём ресурсов CPU и памяти. В примере ниже для MetaService заданы ограничения в 4 ядра CPU и 4Gi памяти.

```yaml
spec:
  metaService:
    requests:
      cpu: 4
      memory: 4Gi
    limits:
      cpu: 4
      memory: 4Gi
```

Примените приведённую выше конфигурацию к [ресурсу DorisDisaggregatedCluster, который вы собираетесь развернуть](./install-doris-cluster.md#ddc-manifest).

## 4. Настройка конфигурации запуска {#4-customize-startup-configuration}

Если параметры запуска по умолчанию не подходят, можно смонтировать собственный файл конфигурации запуска через ConfigMap. Doris-Operator использует ConfigMap для монтирования файла конфигурации запуска каждого компонента.

Порядок настройки приведён в таблице.

| Этап | Описание |
|------|------|
| Исходные данные | Файл конфигурации `doris_cloud.conf` с вашими настройками |
| Действие | Создайте ConfigMap и смонтируйте его в каталог `/etc/doris` |
| Результат | MetaService запускается с заданной конфигурацией |

:::tip Совет
Doris-Operator автоматически заполняет параметры FoundationDB в конфигурации запуска MetaService. При настройке запуска оставьте `fdb_cluster` незаданным.
:::

### Шаг 1. Создание собственного ConfigMap {#step-1-create-a-custom-configmap}

Файл конфигурации запуска должен называться `doris_cloud.conf`, как в примере ниже.

```yaml
apiVersion: v1
data:
  doris_cloud.conf: |
    # // meta_service
    brpc_listen_port = 5000
    brpc_num_threads = -1
    brpc_idle_timeout_sec = 30
    http_token = <custom-http-token>

    # // doris txn config
    label_keep_max_second = 259200
    expired_txn_scan_key_nums = 1000

    # // logging
    log_dir = ./log/
    # info warn error
    log_level = info
    log_size_mb = 1024
    log_filenum_quota = 10
    log_immediate_flush = false
    # log_verbose_modules = *

    # //max stage num
    max_num_stages = 40
kind: ConfigMap
metadata:
  name: doris-metaservice
  namespace: default
```

### Шаг 2. Монтирование файла конфигурации запуска {#step-2-mount-the-custom-startup-configuration}

В ресурсе `DorisDisaggregatedCluster` смонтируйте созданный выше ConfigMap через `metaService.configMaps`, как показано в примере.

```yaml
spec:
  metaService:
    configMaps:
    - name: ${msConfigMapName}
      mountPath: /etc/doris
```

Параметры

- `${msConfigMapName}` — имя ConfigMap, содержащего конфигурацию запуска MetaService
- `mountPath` — точкой монтирования должен быть каталог `/etc/doris`

Примените приведённую выше конфигурацию к [ресурсу DorisDisaggregatedCluster](./install-doris-cluster.md#ddc-manifest), который вы собираетесь развернуть.

### Настройка токена HTTP API управления {#ms-http-token}

Параметр `http_token` служит для аутентификации запросов к HTTP API управления MetaService. Его значение по умолчанию — `greedisgood9999`. Замените `<custom-http-token>` в примере своим значением и сохраните остальные настройки в `doris_cloud.conf`. Сохраните файл в ConfigMap под ключом `doris_cloud.conf` и укажите этот ConfigMap в `spec.metaService.configMaps`, как показано выше.

Задайте одинаковый токен для всех реплик MetaService и перезапустите их, чтобы они загрузили конфигурацию запуска. Клиенты API должны передавать это значение в параметре строки запроса `token`. Doris Operator также считывает `http_token` из указанного ConfigMap для MS, чтобы использовать его в своих HTTP-запросах управления. Если изменить файл только внутри Pod, конфигурация Operator перестанет соответствовать конфигурации MetaService.

Для RPC-вызовов FE и BE, связанных с метаданными, указывать этот токен HTTP API управления в конфигурации не требуется. Учётные данные для управления по SQL в `spec.authSecret` используются независимо от `http_token`.

## 5. Настройка тайм-аутов проверок сервиса {#5-configure-service-probe-timeouts}

Doris Operator предоставляет два параметра тайм-аута для сервисов кластера с разделением хранения и вычислений.

| Тип проверки | Поле конфигурации | Значение по умолчанию | Этап | Условие срабатывания |
|----------|----------|--------|----------|----------|
| Проверка работоспособности (LivenessProbe) | `liveTimeout` | 180 секунд | Во время работы сервиса | Если проверка не проходит дольше заданного времени, сервис принудительно перезапускается |
| Тайм-аут запуска | `startTimeout` | 300 секунд | Во время запуска сервиса | Если время запуска превышает пороговое значение, сервис принудительно перезапускается |

### Настройка тайм-аута проверки работоспособности {#liveness-probe-timeout-configuration}

Проверка работоспособности отслеживает состояние работающего сервиса. В примере ниже для неё задан тайм-аут в 30 секунд.

```yaml
spec:
  metaService:
    liveTimeout: 30
```

### Настройка тайм-аута запуска {#startup-timeout-configuration}

Тайм-аут запуска срабатывает, если сервис запускается слишком долго. В примере ниже тайм-аут запуска составляет 120 секунд.

```yaml
spec:
  metaService:
    startTimeout: 120
```
