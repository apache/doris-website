---
{
    "title": "Развёртывание FoundationDB",
    "language": "ru",
    "description": "Установка FoundationDB Operator и базы данных фиксированных версий в Kubernetes. Руководство охватывает зеркалирование образов, планирование ресурсов, совместимость клиентов и проверку готовности.",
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

[FoundationDB](https://apple.github.io/foundationdb/#overview) (FDB) — распределённая база данных со строгой согласованностью. Doris использует FoundationDB для хранения метаданных в режиме с разделением хранения и вычислений.

Перед развёртыванием Doris подготовьте службу FoundationDB. Выберите способ развёртывания с учётом вашей инфраструктуры.

- Разверните FoundationDB непосредственно на машинах по [руководству по ручному развёртыванию](../../deploy-manually/separating-storage-compute-deploy-manually.md). После развёртывания убедитесь, что MetaService может подключиться к FoundationDB.
- Для развёртывания в Kubernetes с помощью fdb-kubernetes-operator выполните приведённые ниже шаги.

## Перед началом работы {#before-you-start}

Для развёртывания FoundationDB в Kubernetes подготовьте следующее.

- Учётную запись Kubernetes с правами на создание CRD, ресурсов RBAC и рабочих нагрузок.
- StorageClass на базе SSD с поддержкой записи и узлы, на которых хватит ресурсов для приведённой ниже конфигурации.
- Работающий DNS кластера и сетевой доступ от MetaService к подам FDB.

В примерах используется FDB 7.3.69. Для неё в MetaService нужна совместимая клиентская библиотека версии 7.3. Если ваша версия Doris использует клиент версии 7.1, следуйте [инструкциям для FDB 7.1](#fdb-71). Клиент оператора используется контроллером и не обновляет клиентскую библиотеку в MetaService.

:::tip
В этом руководстве описана новая установка FDB. Если FDB Operator уже установлен, проверьте, можно ли использовать его для нового кластера, чтобы одним пространством имён управлял только один контроллер. CRD действуют на уровне всего кластера Kubernetes. Перед их обновлением проверьте совместимость с существующими кластерами FDB. Обновление действующих кластеров планируйте отдельно.
:::

## Версии и источники образов {#versions-and-image-sources}

В этом руководстве используются [примеры развёртывания из репозитория VeloDB FDB Operator](https://github.com/velodb-dev/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb). CRD находятся в каталоге [config/crd/bases](https://github.com/velodb-dev/fdb-kubernetes-operator/tree/d062b417991432f511bf907ba8649bf919ebc17d/config/crd/bases) того же репозитория и соответствуют версии оператора v2.35.0. Чтобы при каждой загрузке получать одни и те же файлы, в этом руководстве URL для загрузки привязаны к коммиту `d062b417991432f511bf907ba8649bf919ebc17d` в ветке `branch-2.35.0`. Совместимость и параметры настройки развёртывания описаны в [руководстве к примерам](https://github.com/velodb-dev/fdb-kubernetes-operator/blob/d062b417991432f511bf907ba8649bf919ebc17d/config/samples/velodb/README.md). В таблице приведены образы, которые используются в примерах.

| Компонент | Версия | Образ VeloDB |
| --- | --- | --- |
| FDB Operator и соответствующие CRD | v2.35.0 | `velodb/fdb-kubernetes-operator:v2.35.0` |
| Инициализатор клиента контроллера и база данных FDB | 7.3.69 | `velodb/fdb-kubernetes-monitor:7.3.69` |

Эти образы поддерживают linux/amd64 и linux/arm64. В примерах задано `imageType: unified`, поэтому основной и вспомогательный (sidecar) контейнеры FDB используют один образ Monitor. Контроллер также использует этот образ для инициализации своего клиента.

Используйте CRD, оператор и примеры конфигурации кластера из этого руководства вместе. Общие примеры из каталога `config/samples/` и чарт Helm предназначены для отдельных способов установки. Для каждого способа используйте соответствующие настройки контроллера, клиента и базы данных.

## Планирование ресурсов {#resource-planning}

Планируйте ресурсы как для FDB Operator, так и для кластера FDB. Запросы и лимиты ресурсов оператора составляют **500m CPU / 256Mi**, а инициализатора его клиента — **10m CPU / 50Mi**.

В репозитории VeloDB FDB Operator есть примеры кластеров с одной и двумя репликами. Выберите вариант, подходящий для вашей задачи.

| Параметр | Одна реплика (для разработки) | Две реплики |
| --- | --- | --- |
| Число подов с ролями storage / log / stateless | 1 / 1 / 2 | 3 / 4 / 9 |
| Запросы ресурсов основного контейнера на под | 1 CPU / 1Gi | 1 CPU / 8Gi |
| Лимиты ресурсов основного контейнера на под | 1 CPU / 2Gi | 2 CPU / 8Gi |
| Запросы = лимиты ресурсов sidecar-контейнера на под | 100m CPU / 256Mi | 100m CPU / 256Mi |
| Объём PVC на под storage / log | 10Gi / 10Gi | 200Gi / 100Gi |
| Всего подов / PVC | 4 / 2 | 16 / 7 |
| Суммарные запросы ресурсов с учётом sidecar-контейнеров | **4.4 CPU / 5Gi** | **17.6 CPU / 132Gi** |
| Суммарный запрошенный объём PVC | 20Gi | 1000Gi |

Итоговые значения включают ресурсы sidecar-контейнеров. Ресурсы оператора и компонентов MS/FE/BE, а также накладные расходы Kubernetes учитывайте отдельно. Подам без состояния (stateless) PVC для постоянного хранения данных не нужны. Зарезервируйте дополнительные ресурсы для подов и хранилища на время поэтапной замены подов.

Пример с одной репликой предназначен для небольших функциональных тестов. В нём уменьшен объём памяти, поэтому проверьте настройки памяти и кеша и отслеживайте ошибки OOM при своей нагрузке. В исходном проекте на основной контейнер по умолчанию выделяется 1 CPU / 8Gi. Запросы равны лимитам. Подробнее см. [требования к ресурсам](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/warnings.md#resource-requirements).

Кластеру с двумя репликами нужны как минимум три независимых домена отказа на уровне хостов. После развёртывания проверьте, что процессы storage, log и coordinator корректно распределены по узлам. В примерах действуют мягкие правила антисвязанности, которые позволяют размещать на одном узле несколько подов одной роли. Если на узле допускается только один под каждой роли, для девяти подов stateless понадобится не менее девяти узлов, доступных для планирования. Подробнее см. [настройку доменов отказа](https://github.com/FoundationDB/fdb-kubernetes-operator/blob/v2.35.0/docs/manual/fault_domains.md).

В рабочей среде используйте хранилище на SSD. Подбирайте ресурсы с учётом объёма метаданных, нагрузки на запись и места, необходимого для восстановления. В примере на каждый под storage выделено 200Gi, а на каждый под log — 100Gi. При необходимости измените эти значения. Если несколько кластеров Doris используют общую FDB, учитывайте их суммарную нагрузку и проверьте достаточность ресурсов перед вводом в эксплуатацию. В каждом поде storage или log работает один серверный процесс. Если вы увеличите число процессов, скорректируйте объём CPU и памяти.

## Развёртывание FoundationDB в Kubernetes {#deploy-foundationdb-on-kubernetes}

Развёртывание FoundationDB в Kubernetes состоит из четырёх шагов.

1. Скачайте файлы развёртывания.
2. Разверните CRD, FDB Operator и настройки RBAC для Monitor.
3. Разверните кластер FoundationDB.
4. Проверьте состояние кластера.

В следующих шагах используется пространство имён `fdb-system`. Оператор управляет кластерами FDB только в этом пространстве имён. Чтобы использовать другое пространство имён, измените его в файлах развёртывания и для объектов, и для субъектов RBAC.

### Шаг 1. Скачивание установочных файлов {#step-1-download-the-installation-assets}

Замените `/path/to/kubeconfig` путём к файлу конфигурации вашего кластера Kubernetes. Затем проверьте существующие ресурсы FDB, контроллеры и StorageClass.

```shell
export KUBECONFIG=/path/to/kubeconfig
kubectl --kubeconfig "$KUBECONFIG" get crd foundationdbclusters.apps.foundationdb.org
kubectl --kubeconfig "$KUBECONFIG" get deployments -A
kubectl --kubeconfig "$KUBECONFIG" get storageclass
```

Если CRD FDB или контроллер уже существуют, сначала проверьте, можно ли их использовать повторно. Если вы развёртываете FDB в новой среде, скачайте файлы следующими командами.

```shell
FDB_REF=d062b417991432f511bf907ba8649bf919ebc17d
FDB_CRDS=https://raw.githubusercontent.com/velodb-dev/fdb-kubernetes-operator/${FDB_REF}/config/crd/bases
FDB_ASSETS=https://raw.githubusercontent.com/velodb-dev/fdb-kubernetes-operator/${FDB_REF}/config/samples/velodb
mkdir -p fdb-install && cd fdb-install
for resource in clusters backups restores; do
  curl -fSL "$FDB_CRDS/apps.foundationdb.org_foundationdb${resource}.yaml" -o "fdb-${resource}-crd.yaml"
done
curl -fSL "$FDB_ASSETS/operator.yaml" -o fdb-operator.yaml
curl -fSL "$FDB_ASSETS/monitor-rbac.yaml" -o fdb-monitor-rbac.yaml
# Development profile. Use cluster-double.yaml instead for the double profile.
curl -fSL "$FDB_ASSETS/cluster-single.yaml" -o fdb-cluster.yaml
```

### Шаг 2. Установка CRD, контроллера и настроек RBAC для Monitor {#step-2-install-crds-the-controller-and-monitor-rbac}

В скачанных конфигурациях оператора, инициализатора и базы данных уже указаны перечисленные выше образы VeloDB.

Выполните следующие команды, чтобы развернуть CRD, оператор и настройки RBAC для Monitor.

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

Когда все три CRD перейдут в состояние Established и Deployment оператора успешно развернётся, переходите к развёртыванию кластера FDB. Эти команды можно выполнять повторно. Для CRD используется `--server-side`, поскольку при применении на стороне клиента содержимое файлов превышает допустимый размер аннотации last-applied. При конфликте с существующим ресурсом, прежде чем продолжить, проверьте его версию и выясните, кто им управляет. Не перезаписывайте ресурс принудительно через `--force-conflicts`.

Файл `fdb-monitor-rbac.yaml` создаёт для подов FDB отдельную учётную запись ServiceAccount `fdb-monitor` с правами get/list/watch/patch для подов в этом пространстве имён.

### Шаг 3. Настройка и создание базы данных {#step-3-configure-and-create-the-database}

Откройте `fdb-cluster.yaml` и замените оба значения `REPLACE_WITH_SSD_STORAGE_CLASS` именем своего StorageClass. Скорректируйте CPU, память и объём PVC по рекомендациям из раздела о планировании ресурсов выше. Пример с одной репликой предназначен для разработки. Для рабочей среды выберите вариант с двумя репликами и подберите ресурсы под свою нагрузку.

В примере уже настроены учётная запись ServiceAccount для Monitor, домен отказа на уровне хостов, маршрутизация по FQDN и запуск одного сервера на под. При изменении конфигурации учитывайте следующее.

- Значения `spec.version`, `mainContainer.imageConfigs[].version` и `tag` должны соответствовать версии FDB в образе. Для версии 7.1 сначала выполните [настройку FDB 7.1](#fdb-71).
- Контейнеры запускаются с UID/GID 4059, а права доступа к томам задаются через `fsGroup: 4059`. Убедитесь, что ваш драйвер CSI позволяет этой группе записывать данные. Если вы используете собственные образы, подберите идентификаторы пользователя и группы в соответствии с образом.

После обновления конфигурации разверните кластер.

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system apply -f fdb-cluster.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb
```

Пример с одной репликой создаёт кластер `fdb-single`, а пример с двумя репликами — кластер `fdb-double`. В следующих командах используется `fdb-single`. Для варианта с двумя репликами замените его на `fdb-double`.

### Шаг 4. Проверка доступности и согласования состояния {#step-4-verify-availability-and-reconciliation}

Дождитесь, пока кластер станет доступен, затем проверьте его состояние, поды и PVC.

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get pods,pvc
```

Когда кластер с одной репликой будет готов, вторая команда должна вывести следующую строку.

```text
configured=true available=true fullReplication=true generation=1 reconciled=1
```

После развёртывания проверьте следующие условия.

- Тома привязаны, а контейнеры базы данных успешно запустились. Состояние Running у пода само по себе не гарантирует готовности.
- Значения `status.configured`, `status.health.available` и `status.health.fullReplication` равны `true`.
- Значение `status.generations.reconciled` достигло значения `metadata.generation`. Даже при доступной базе данных контроллер может ещё обрабатывать замену экземпляров или уменьшение размера кластера.

Если все проверки пройдены, настройте MetaService с помощью созданного ConfigMap и перед созданием таблиц убедитесь, что MetaService подключается к FDB. Перед вводом в эксплуатацию также проверьте работоспособность кластера, размещение координаторов и доступность при отказах хостов.

## Получение ConfigMap с данными для доступа к FoundationDB {#get-the-configmap-that-contains-foundationdb-access-information}

Оператор создаёт ConfigMap `<FoundationDBCluster name>-config` в пространстве имён базы данных. В его поле `cluster-file` хранится строка подключения к FDB.

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

Команда выведет строку примерно такого вида.

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

Если команда ничего не вывела, кластер FDB ещё не закончил настройку. Сначала выполните проверки из шага 4. Doris Operator считывает `cluster-file` при создании MetaService. Без этого поля в ConfigMap MetaService не сможет подключиться к FDB.

Настройте ресурс Doris, как показано ниже. Для варианта с двумя репликами используйте `fdb-double-config`.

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
Одну FDB могут совместно использовать несколько кластеров Doris. При удалении отдельного кластера Doris сохраняйте общую FDB. При удалении ресурса `FoundationDBCluster` FDB Operator также удаляет PVC этого кластера и ConfigMap с данными для подключения. Метаданные из удалённых ресурсов восстановить невозможно. Заранее подготовьте план резервного копирования и восстановления.
:::

## Вариант для сборок MetaService, которым требуется FDB 7.1 {#fdb-71}

Если MetaService использует клиент версии 7.1, можно создать кластер FDB 7.1.67 на узлах amd64. Перед развёртыванием кластера FDB добавьте клиент версии 7.1 в оператор с помощью следующих команд.

```shell
curl -fSL "$FDB_ASSETS/operator-client-7.1.patch.yaml" -o fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system patch \
  deployment fdb-kubernetes-operator-controller-manager --type=strategic \
  --patch-file fdb-client-7.1.patch.yaml
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system rollout status \
  deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
```

В скопированном YAML-файле кластера измените `spec.version`, а также `version` и `tag` в конфигурации основного образа на `7.1.67`. Образ 7.1.67 поддерживает только amd64. В кластере с узлами разных архитектур задайте `nodeSelector: {kubernetes.io/arch: amd64}` для контроллера и каждого шаблона пода базы данных. Используйте эту конфигурацию только для создания нового кластера, совместимого с вашей сборкой MetaService. Понижение версии действующего кластера FDB в эту процедуру не входит.

## Частные реестры и устранение неполадок {#private-registries-and-troubleshooting}

Если в вашей среде нет доступа к Docker Hub, скопируйте нужные образы в частный реестр и обновите файлы развёртывания.

- Для оператора и инициализатора измените `image`.
- Для кластера FDB измените `mainContainer.imageConfigs[].baseImage`. Убедитесь, что версия FDB в образе соответствует `spec.version`. В режиме unified основной и sidecar-контейнеры используют один образ.
- Если реестр требует аутентификации, задайте `imagePullSecrets` в шаблонах подов оператора и FDB.

Скопируйте образы всех включённых инициализаторов клиента и выберите платформы, соответствующие вашим узлам. Ниже перечислены распространённые проблемы при развёртывании и способы их диагностики.

| Симптом | Что проверить |
| --- | --- |
| Сбой инициализации контроллера / образ не запускается | Доступ к зеркалу, тег образа и архитектуру узла. Дополнительный инициализатор версии 7.1 поддерживает только amd64 |
| PVC или под в состоянии Pending | StorageClass, выделение томов через CSI, доступную ёмкость, запросы ресурсов, селекторы узлов и антисвязанность |
| `File could not be written` | Владельца тома, UID/GID/fsGroup и обработку прав доступа драйвером CSI |
| Согласование состояния FDB не завершено | Пространство имён, за которым следит контроллер, права RBAC, события, журналы контроллера, ресурсы для замены экземпляров и ход восстановления |
| FDB доступна, но MS не может подключиться | Совместимость клиента MetaService, сгенерированные данные для подключения, DNS и сеть подов |

```shell
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system get events --sort-by=.metadata.creationTimestamp
kubectl --kubeconfig "$KUBECONFIG" -n fdb-system logs \
  deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

При устранении неполадок сохраняйте общие CRD, кластеры FDB и PVC, чтобы защитить данные действующих кластеров.
