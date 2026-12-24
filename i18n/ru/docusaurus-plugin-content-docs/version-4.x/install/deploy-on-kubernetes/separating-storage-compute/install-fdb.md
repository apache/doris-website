---
{
    "title": "Развёртывание FoundationDB",
    "language": "ru",
    "description": "Установка фиксированных версий FoundationDB Operator и базы данных в Kubernetes. Зеркала образов, планирование ресурсов, совместимость клиентов и проверка готовности.",
    "keywords": [
        "Doris",
        "Kubernetes",
        "FoundationDB",
        "fdb-kubernetes-operator",
        "ресурсы",
        "VeloDB"
    ]
}
---

[FoundationDB](https://apple.github.io/foundationdb/#overview) (FDB) — распределённая база данных со строгой согласованностью. Doris использует FoundationDB для хранения метаданных в режиме разделения вычислений и хранения.

Перед развёртыванием Doris подготовьте сервис FoundationDB. Выберите способ развёртывания, подходящий для вашей среды.

- Разверните FoundationDB непосредственно на машинах по [руководству по ручному развёртыванию](../../deploy-manually/separating-storage-compute-deploy-manually.md). После развёртывания убедитесь, что MetaService может обращаться к FoundationDB.
- Разверните FoundationDB в Kubernetes с помощью fdb-kubernetes-operator, выполнив приведённые ниже шаги.

## Перед началом работы {#before-you-start}

Для развёртывания FoundationDB в Kubernetes понадобятся следующие ресурсы и доступы.

- Учётная запись Kubernetes с правами на создание CRD, ресурсов RBAC и рабочих нагрузок.
- StorageClass, который выделяет тома на SSD с доступом на запись, и узлы, на которых достаточно ресурсов для описанной ниже конфигурации.
- Рабочий DNS кластера и сетевая доступность подов FDB из MetaService.

В примерах используется FDB 7.3.69. Для этой версии в MetaService нужна совместимая клиентская библиотека версии 7.3. Если ваша версия Doris использует клиент версии 7.1, следуйте [инструкциям для FDB 7.1](#fdb-71). Клиент оператора используется контроллером и не обновляет клиентскую библиотеку MetaService.

:::tip
В этом руководстве описана установка FDB с нуля. Если FDB Operator уже установлен, проверьте, можно ли использовать его повторно, чтобы избежать ситуации, когда одним пространством имён управляют несколько контроллеров. CRD действуют на уровне всего кластера Kubernetes, поэтому перед их обновлением проверьте совместимость с существующими кластерами FDB. Обновление существующих кластеров планируйте отдельно.
:::

## Версии и источники образов {#versions-and-image-sources}

В этом руководстве используются [примеры развёртывания из репозитория VeloDB FDB Operator](https://github.com/velodb/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb). CRD взяты из каталога [config/crd/bases](https://github.com/velodb/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/crd/bases) того же репозитория и соответствуют версии v2.35.0 оператора. Ссылки для скачивания в этом руководстве указывают на коммит `d062b417991432f511bf907ba8649bf919ebc17d` в ветке `branch-2.35.0`, поэтому содержимое файлов остаётся одинаковым при каждом скачивании. Совместимость версий и варианты настройки развёртывания описаны в [руководстве к примерам](https://github.com/velodb/fdb-kubernetes-operator/blob/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb/README.md). В примерах используются следующие образы.

| Компонент | Версия | Образ VeloDB |
| --- | --- | --- |
| FDB Operator / соответствующие CRD | v2.35.0 | `velodb/fdb-kubernetes-operator:v2.35.0` |
| Инициализатор клиента контроллера / база данных FDB | 7.3.69 | `velodb/fdb-kubernetes-monitor:7.3.69` |

Эти образы поддерживают linux/amd64 и linux/arm64. В примерах задано `imageType: unified`, поэтому основной контейнер FDB и вспомогательный контейнер (sidecar) используют один образ Monitor. Контроллер также использует этот образ для инициализации своего клиента.

Используйте CRD, оператор и примеры конфигурации кластера из этого руководства вместе. Универсальные примеры непосредственно в `config/samples/` и чарт Helm предназначены для отдельных способов установки. Используйте приведённые здесь конфигурации с фиксированными версиями без подстановки настроек контроллера, клиента или базы данных из других вариантов установки.

## Планирование ресурсов {#resource-planning}

Запланируйте ресурсы для FDB Operator и кластера FDB. Запросы и лимиты ресурсов оператора одинаковы и составляют **500m CPU / 256Mi**. Для инициализатора его клиента запросы и лимиты составляют **10m CPU / 50Mi**.

В репозитории VeloDB FDB Operator есть примеры конфигураций кластера с одной и двумя репликами. Выберите конфигурацию по своему сценарию использования.

| Параметр | Одна реплика (разработка) | Две реплики |
| --- | --- | --- |
| Число подов storage / log / stateless | 1 / 1 / 2 | 3 / 4 / 9 |
| Запросы ресурсов основного контейнера на под | 1 CPU / 1Gi | 1 CPU / 8Gi |
| Лимиты ресурсов основного контейнера на под | 1 CPU / 2Gi | 2 CPU / 8Gi |
| Запросы = лимиты ресурсов sidecar на под | 100m CPU / 256Mi | 100m CPU / 256Mi |
| Ёмкость PVC на под storage / log | 10Gi / 10Gi | 200Gi / 100Gi |
| Общее число подов / PVC | 4 / 2 | 16 / 7 |
| Суммарные запросы ресурсов с учётом sidecar | **4.4 CPU / 5Gi** | **17.6 CPU / 132Gi** |
| Суммарная запрошенная ёмкость PVC | 20Gi | 1000Gi |

Итоговые значения учитывают вспомогательные контейнеры. Ресурсы для оператора, MS/FE/BE и самого Kubernetes учитывайте отдельно. Подам stateless не нужны PVC для постоянного хранения данных. Зарезервируйте дополнительные ресурсы для подов и томов на время поэтапной замены подов.

Пример с одной репликой предназначен для небольших функциональных тестов. В нём уменьшен объём памяти, поэтому проверьте настройки памяти и кеша и следите за ошибками OOM при вашей нагрузке. В исходном проекте для каждого основного контейнера по умолчанию заданы одинаковые запросы и лимиты ресурсов в размере 1 CPU / 8Gi. Подробности см. в разделе [Требования к ресурсам](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/warnings.md#resource-requirements).

Кластеру с двумя репликами нужны как минимум три независимых домена отказа на уровне хостов. После развёртывания проверьте, как процессы storage, log и координаторы распределены по узлам. В примерах правила anti-affinity заданы как предпочтительные, поэтому на одном узле могут работать несколько подов одной роли. Если на каждом узле допускается только один под каждой роли, для девяти подов stateless потребуется как минимум девять узлов, доступных для их размещения. Подробности см. в разделе [Настройка доменов отказа](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/fault_domains.md).

В производственной среде используйте SSD и подбирайте ресурсы с учётом объёма метаданных, нагрузки на запись и места, необходимого для восстановления. В примере выделено 200Gi на под storage и 100Gi на под log. При необходимости измените эти значения. Если несколько кластеров Doris используют общий FDB, учитывайте их суммарную нагрузку и проверяйте, достаточно ли выделенных ресурсов, до ввода в эксплуатацию. В каждом поде storage/log работает один серверный процесс. Если увеличите число процессов, скорректируйте ресурсы CPU и памяти.

## Развёртывание FoundationDB в Kubernetes {#deploy-foundationdb-on-kubernetes}

Развёртывание FoundationDB в Kubernetes состоит из четырёх шагов.

1. Скачайте файлы развёртывания.
2. Разверните CRD, FDB Operator и ресурсы RBAC для Monitor.
3. Разверните кластер FoundationDB.
4. Проверьте состояние кластера.

В следующих шагах используется пространство имён `fdb-system`. Оператор управляет кластерами FDB только в этом пространстве имён. Чтобы использовать другое пространство имён, одновременно измените пространства имён объектов и субъектов RBAC в файлах развёртывания.

### Шаг 1. Скачивание файлов для установки {#step-1-download-the-installation-assets}

Замените `/path/to/kubeconfig` на путь к файлу конфигурации вашего кластера Kubernetes. Затем проверьте, какие ресурсы FDB, контроллеры и объекты StorageClass уже существуют.

```shell
export KUBECONFIG=/path/to/kubeconfig
kubectl --kubeconfig "$KUBECONFIG" get crd foundationdbclusters.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" get deployments -A
kubectl --kubeconfig "$KUBECONFIG" get storageclass
```

Если CRD или контроллер FDB уже существуют, сначала проверьте, можно ли их использовать повторно. Для новой среды скачайте файлы развёртывания следующими командами.

```shell
FDB_REF=d062b417991432f511bf907ba8649bf919ebc17d
FDB_CRDS=https://raw.githubusercontent.com/velodb/fdb-kubernetes-operator/${FDB_REF}/config/crd/bases
FDB_ASSETS=https://raw.githubusercontent.com/velodb/fdb-kubernetes-operator/${FDB_REF}/config/samples/velodb
mkdir -p fdb-install && cd fdb-install
for resource in clusters backups restores; do
  curl -fSL "$FDB_CRDS/apps.foundationdb.org_foundationdb${resource}.yaml" -o "fdb-${resource}-crd.yaml"
done
curl -fSL "$FDB_ASSETS/operator.yaml" -o fdb-operator.yaml
curl -fSL "$FDB_ASSETS/monitor-rbac.yaml" -o fdb-monitor-rbac.yaml
# Development profile. Use cluster-double.yaml instead for the double profile.
curl -fSL "$FDB_ASSETS/cluster-single.yaml" -o fdb-cluster.yaml
```

### Шаг 2. Установка CRD, контроллера и ресурсов RBAC для Monitor {#step-2-install-crds-the-controller-and-monitor-rbac}

В скачанных конфигурациях оператора, инициализатора и базы данных уже указаны перечисленные выше образы VeloDB.

Разверните CRD, оператор и ресурсы RBAC для Monitor следующими командами.

```shell
kubectl --kubeconfig "$KUBECONFIG" create namespace fdb-system --dry-run=client -o yaml | \
  kubectl --kubeconfig "$KUBECONFIG" apply -f -
kubectl --kubeconfig "$KUBECONFIG" apply --server-side \
  -f fdb-clusters-crd.yaml -f fdb-backups-crd.yaml -f fdb-restores-crd.yaml
kubectl --kubeconfig "$KUBECONFIG" wait --for=condition=Established --timeout=60s \
  crd/foundationdbclusters.apps.foundationdb.org \
  crd/foundationdbbackups.apps.foundationdb.org \
  crd/foundationdbrestores.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-operator.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-monitor-rbac.yaml
```

Когда все три CRD перейдут в состояние Established и Deployment оператора успешно завершит развёртывание, переходите к созданию кластера FDB. Эти команды можно выполнять повторно. Для CRD используется `--server-side`, поскольку файлы слишком велики для аннотации last-applied, которую добавляет клиент при применении манифеста. При конфликте с существующим ресурсом проверьте его версию и владельца, прежде чем продолжить. Избегайте принудительной перезаписи с помощью `--force-conflicts`.

Манифест `fdb-monitor-rbac.yaml` создаёт для подов FDB отдельную учётную запись ServiceAccount `fdb-monitor` с правами get/list/watch/patch на поды в этом пространстве имён.

### Шаг 3. Настройка и создание базы данных {#step-3-configure-and-create-the-database}

Откройте `fdb-cluster.yaml` и замените оба значения `REPLACE_WITH_SSD_STORAGE_CLASS` именем вашего StorageClass. Скорректируйте ресурсы CPU, объём памяти и ёмкость PVC по рекомендациям раздела о планировании ресурсов выше. Пример с одной репликой предназначен для разработки. Для производственной среды выберите конфигурацию с двумя репликами и подберите ресурсы под свою нагрузку.

В примере уже настроены ServiceAccount для Monitor, домен отказа на уровне хоста, маршрутизация по FQDN и запуск одного серверного процесса на под. При изменении конфигурации соблюдайте следующие требования.

- Значения `spec.version`, `mainContainer.imageConfigs[].version` и `tag` должны соответствовать версии FDB в образе. Для версии 7.1 сначала выполните [настройку FDB 7.1](#fdb-71).
- Контейнеры запускаются с UID/GID 4059 и используют `fsGroup: 4059` для доступа к томам. Убедитесь, что ваш драйвер CSI разрешает запись для этой группы. Если используете собственный образ, подберите идентификаторы пользователя и группы в соответствии с образом.

После изменения конфигурации разверните кластер.

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-cluster.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb
```

Пример с одной репликой создаёт `fdb-single`, а пример с двумя репликами — `fdb-double`. В следующих командах используется `fdb-single`. Если вы выбрали две реплики, подставьте `fdb-double`.

### Шаг 4. Проверка доступности и согласования состояния {#step-4-verify-availability-and-reconciliation}

Дождитесь, пока кластер станет доступен, затем проверьте его состояние, поды и PVC.

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get pods,pvc
```

Когда кластер из примера с одной репликой будет готов, вторая команда должна вывести следующую строку.

```text
configured=true available=true fullReplication=true generation=1 reconciled=1
```

После развёртывания проверьте следующее.

- Тома привязаны, а контейнеры базы данных успешно запускаются. Одного состояния Running у пода недостаточно.
- Значения `status.configured`, `status.health.available` и `status.health.fullReplication` равны `true`.
- Значение `status.generations.reconciled` достигло значения `metadata.generation`. База данных может быть доступна, пока контроллер ещё согласовывает состояние кластера при замене подов или уменьшении их числа.

Когда все проверки пройдены, настройте MetaService с помощью созданного ConfigMap и убедитесь, что он подключается к FDB. После этого можно создавать таблицы. Перед вводом в эксплуатацию также проверьте работоспособность кластера, размещение координаторов и доступность при отказах хостов.

## Получение ConfigMap с данными для доступа к FoundationDB {#get-the-configmap-that-contains-foundationdb-access-information}

Оператор создаёт `<FoundationDBCluster name>-config` в пространстве имён базы данных. Поле `cluster-file` в этом ConfigMap содержит строку подключения к FDB.

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

Команда должна вывести строку следующего вида.

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

Если команда ничего не выводит, настройка кластера FDB ещё не завершена. Сначала выполните проверки из шага 4. Doris Operator считывает `cluster-file` при создании MetaService. Без этого поля в ConfigMap MetaService не сможет подключиться к FDB.

Настройте ресурс Doris по примеру ниже. Для конфигурации с двумя репликами используйте `fdb-double-config`.

```yaml
spec:
  metaService:
    fdb:
      configMapNamespaceName:
        namespace: fdb-system
        name: fdb-single-config
```

Добавьте эту конфигурацию в ресурс `DorisDisaggregatedCluster`. Подробности см. в разделе [Настройка MetaService](config-ms.md).

:::tip
Несколько кластеров Doris могут совместно использовать один кластер FDB. При удалении отдельного кластера Doris сохраните общий кластер FDB. При удалении ресурса `FoundationDBCluster` FDB Operator также удаляет его PVC и ConfigMap с данными для подключения. Содержащиеся в них метаданные восстановить невозможно. Заранее подготовьте план резервного копирования и восстановления.
:::

## Вариант для сборок MetaService, которым требуется FDB 7.1 {#fdb-71}

Если MetaService использует клиент версии 7.1, можно создать кластер FDB 7.1.67 на узлах amd64. Перед развёртыванием кластера FDB добавьте в оператор клиент версии 7.1 следующими командами.

```shell
curl -fSL "$FDB_ASSETS/operator-client-7.1.patch.yaml" -o fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system patch \
  deployment fdb-kubernetes-operator-controller-manager --type=strategic \
  --patch-file fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
```

В скопированном YAML-файле кластера измените `spec.version`, а также `version` и `tag` в конфигурации основного образа на `7.1.67`. Образ 7.1.67 поддерживает только amd64. В кластерах с узлами разных архитектур задайте `nodeSelector: {kubernetes.io/arch: amd64}` для контроллера и в каждом шаблоне пода базы данных. Используйте эту конфигурацию, чтобы создать новый кластер, совместимый с вашим MetaService. Не применяйте её для понижения версии существующего кластера FDB.

## Частные реестры и устранение неполадок {#private-registries-and-troubleshooting}

Если Docker Hub недоступен из вашей среды, скопируйте необходимые образы в частный реестр и обновите файлы развёртывания.

- Для оператора и инициализатора измените `image`.
- Для кластера FDB измените `mainContainer.imageConfigs[].baseImage`, сохранив соответствие версии FDB в образе значению `spec.version`. В режиме unified основной контейнер и sidecar используют один образ.
- Если реестр требует аутентификации, настройте `imagePullSecrets` в шаблонах подов оператора и FDB.

Скопируйте образы всех включённых инициализаторов клиентов и выберите платформы, которые соответствуют вашим узлам. В таблице приведены распространённые проблемы при развёртывании и способы их диагностики.

| Симптом | Что проверить |
| --- | --- |
| Сбой инициализации контроллера / образ не запускается | Доступ к зеркалу, тег образа и архитектуру узла. Необязательный инициализатор версии 7.1 поддерживает только amd64 |
| PVC или под в состоянии Pending | StorageClass, выделение томов драйвером CSI, доступную ёмкость, запросы ресурсов, селекторы узлов и правила anti-affinity |
| `File could not be written` | Владельца тома, UID/GID/fsGroup и обработку прав доступа драйвером CSI |
| Согласование состояния FDB не завершилось | Пространство имён, за которым следит контроллер, права RBAC, события (Events), журналы контроллера, доступность ресурсов для замены подов и ход восстановления |
| FDB доступна, но MS не может подключиться | Совместимость клиента MetaService, сгенерированные параметры подключения, DNS и сетевую связность подов |

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get events --sort-by=.metadata.creationTimestamp
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system logs \
  deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

При устранении неполадок сохраняйте общие CRD, кластеры FDB и PVC, чтобы защитить данные, используемые существующими кластерами.
