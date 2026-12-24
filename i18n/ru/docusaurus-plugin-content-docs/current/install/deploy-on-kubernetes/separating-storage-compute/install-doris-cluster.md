---
{
    "title": "Развёртывание полноценного кластера Doris с разделением вычислений и хранения",
    "language": "ru",
    "description": "Разверните с нуля в Kubernetes тестовый кластер Doris с разделением вычислений и хранения, который поддерживает чтение и запись. Разверните FoundationDB с одной репликой и Doris Operator, создайте DorisDisaggregatedCluster с 1 FE, 1 MS и 1 вычислительной группой, создайте Storage Vault на базе имеющегося объектного хранилища и проверьте чтение и запись.",
    "keywords": ["Doris", "разделение вычислений и хранения", "Kubernetes", "развёртывание кластера", "FoundationDB", "Doris Operator", "Storage Vault", "DorisDisaggregatedCluster"]
}
---

Это руководство предназначено для тех, кто впервые развёртывает кластер Doris с разделением вычислений и хранения в Kubernetes. Выполните следующие 5 шагов по порядку, чтобы получить тестовый кластер, в котором можно читать и записывать данные.

1. Разверните FoundationDB (FDB) с одной репликой в Kubernetes для хранения метаданных.
2. Разверните Doris Operator.
3. Разверните кластер с разделением вычислений и хранения с 1 FE, 1 MetaService (MS) и 1 вычислительной группой (1 BE).
4. Создайте Storage Vault на базе подготовленного объектного хранилища.
5. Создайте таблицу, запишите в неё данные и выполните запрос, чтобы проверить работу всего кластера.

## Результат развёртывания {#deployment-outcome}

| Компонент | Пространство имён | Описание |
| --- | --- | --- |
| FoundationDB | `fdb-system` | 1 кластер с одной репликой (4 пода) для хранения метаданных, только для разработки и тестирования |
| Doris Operator | `doris` | 1 под, который управляет кластерами Doris |
| MetaService (MS) | `doris` | 1 под службы метаданных, которая читает и записывает данные в FoundationDB |
| FE | `doris` | 1 под для разбора SQL и координации запросов. Метаданные хранятся в PVC |
| Вычислительная группа `cg1` | `doris` | 1 BE, который выполняет запросы и загружает данные. Локальный диск используется только как кэш |
| Storage Vault `s3_vault` | - | Указывает на предоставленное вами объектное хранилище, куда записываются данные таблиц |

## Перед началом работы {#before-you-start}

1. Выполните проверки с 1 по 5 из раздела [Подготовительные проверки](../doris-operator/preparation.mdx). Суммарный запрос ресурсов всех подов в этом руководстве составляет около 11 CPU / 16.25Gi.
2. Подготовьте конечную точку, регион, бакет, префикс пути к данным, Access Key / Secret Key и сведения о поставщике, как описано в разделе [Подготовка объектного хранилища](../doris-operator/preparation.mdx#object-storage). Убедитесь, что узлы Kubernetes могут подключиться к конечной точке. **Объектное хранилище обязательно.** Без Storage Vault кластер запустится, но создавать таблицы и записывать данные будет невозможно.
3. Выберите StorageClass для FoundationDB. Выполните `kubectl get storageclass`, чтобы вывести список доступных классов хранения. В рабочей среде используйте хранилище на SSD.

В этом руководстве используются следующие версии.

| Компонент | Версия | Описание |
| --- | --- | --- |
| Doris Operator | 26.0.1 | Образ `apache/doris:operator-26.0.1` |
| Doris FE, MS, BE | 4.1.5 | Все три компонента должны использовать одинаковую версию. В образ MS входят клиенты FoundationDB 7.1 и 7.3 |
| FoundationDB Operator | v2.35.0 | Образ `velodb/fdb-kubernetes-operator:v2.35.0` |
| FoundationDB | 7.3.69 | Образ `velodb/fdb-kubernetes-monitor:7.3.69` |

:::info Источник файлов для развёртывания FoundationDB
VeloDB публикует CRD для FDB, манифест FDB Operator, пример конфигурации кластера и образы, используемые на шаге 1. URL для скачивания привязаны к коммиту `d062b417991432f511bf907ba8649bf919ebc17d` репозитория [velodb/fdb-kubernetes-operator](https://github.com/velodb/fdb-kubernetes-operator), чтобы при каждом скачивании содержимое файлов было одинаковым. Если вам разрешено использовать только артефакты, опубликованные Apache Doris, [используйте существующий кластер FoundationDB](#use-existing-fdb).
:::

## Шаг 1. Развёртывание FoundationDB {#step-1-deploy-foundationdb}

Кластер с разделением вычислений и хранения хранит метаданные в FoundationDB, поэтому перед развёртыванием Doris необходимо обеспечить доступность FoundationDB. Выберите способ развёртывания с учётом имеющейся инфраструктуры.

| Способ развёртывания | Когда подходит | Что делать |
| --- | --- | --- |
| Развернуть в Kubernetes | Для разработки и тестирования или для управления FDB в Kubernetes | Выполните инструкции в разделах с 1 по 5 этого шага |
| Использовать существующий кластер FDB или развернуть FDB на машинах | Кластер FDB уже существует или FDB должен работать независимо от Kubernetes | См. раздел [Использование существующего кластера FoundationDB](#use-existing-fdb), затем перейдите к шагу 2 |

В этом шаге в качестве примера используется кластер FDB с одной репликой. Суммарный запрос ресурсов с учётом контейнеров sidecar составляет 4.4 CPU / 5Gi. Кластеру также нужны два PVC по 10Gi. **Такая конфигурация не подходит для рабочей среды.** Конфигурация с двумя репликами, планирование ресурсов, вариант с FDB 7.1, частные реестры и дополнительные способы устранения неполадок описаны в разделе [Развёртывание FoundationDB](install-fdb.md).

### 1. Скачайте файлы для развёртывания {#1-download-the-deployment-files}

```shell
FDB_REF=d062b417991432f511bf907ba8649bf919ebc17d
FDB_CRDS=https://raw.githubusercontent.com/velodb/fdb-kubernetes-operator/${FDB_REF}/config/crd/bases
FDB_ASSETS=https://raw.githubusercontent.com/velodb/fdb-kubernetes-operator/${FDB_REF}/config/samples/velodb
mkdir -p fdb-install && cd fdb-install
for resource in clusters backups restores; do
  curl -fsSL "${FDB_CRDS}/apps.foundationdb.org_foundationdb${resource}.yaml" -o "fdb-${resource}-crd.yaml"
done
curl -fsSL "${FDB_ASSETS}/operator.yaml" -o fdb-operator.yaml
curl -fsSL "${FDB_ASSETS}/monitor-rbac.yaml" -o fdb-monitor-rbac.yaml
curl -fsSL "${FDB_ASSETS}/cluster-single.yaml" -o fdb-cluster.yaml
ls
```

Ожидаемый вывод

```text
fdb-backups-crd.yaml
fdb-cluster.yaml
fdb-clusters-crd.yaml
fdb-monitor-rbac.yaml
fdb-operator.yaml
fdb-restores-crd.yaml
```

### 2. Установите CRD, FDB Operator и правила RBAC для Monitor {#2-install-the-crds-fdb-operator-and-monitor-rbac}

Если в кластере уже есть CRD для FDB или FDB Operator, проверьте, можно ли использовать их повторно, как описано в разделе [Развёртывание FoundationDB](install-fdb.md). Не перезаписывайте CRD, которыми пользуются другие команды. В новой среде выполните следующие команды.

```shell
kubectl create namespace fdb-system --dry-run=client -o yaml | kubectl apply -f -
kubectl apply --server-side -f fdb-clusters-crd.yaml -f fdb-backups-crd.yaml -f fdb-restores-crd.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/foundationdbclusters.apps.foundationdb.org \
  crd/foundationdbbackups.apps.foundationdb.org \
  crd/foundationdbrestores.apps.foundationdb.org
kubectl -n fdb-system apply -f fdb-operator.yaml
kubectl -n fdb-system rollout status deployment/fdb-kubernetes-operator-controller-manager --timeout=300s
kubectl -n fdb-system apply -f fdb-monitor-rbac.yaml
```

Ожидаемый вывод

```text
namespace/fdb-system created
customresourcedefinition.apiextensions.k8s.io/foundationdbclusters.apps.foundationdb.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/foundationdbbackups.apps.foundationdb.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/foundationdbrestores.apps.foundationdb.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/foundationdbclusters.apps.foundationdb.org condition met
customresourcedefinition.apiextensions.k8s.io/foundationdbbackups.apps.foundationdb.org condition met
customresourcedefinition.apiextensions.k8s.io/foundationdbrestores.apps.foundationdb.org condition met
serviceaccount/fdb-kubernetes-operator-controller-manager created
clusterrole.rbac.authorization.k8s.io/fdb-kubernetes-operator-manager-role created
rolebinding.rbac.authorization.k8s.io/fdb-kubernetes-operator-manager-rolebinding created
deployment.apps/fdb-kubernetes-operator-controller-manager created
deployment "fdb-kubernetes-operator-controller-manager" successfully rolled out
serviceaccount/fdb-monitor created
role.rbac.authorization.k8s.io/fdb-monitor created
rolebinding.rbac.authorization.k8s.io/fdb-monitor created
```

FDB Operator управляет только кластерами FDB в пространстве имён `fdb-system`. Эти команды можно выполнять повторно. При повторном выполнении вместо `created` в выводе появится `unchanged`.

### 3. Создайте кластер FoundationDB {#3-create-the-foundationdb-cluster}

Замените заполнитель для StorageClass в `fdb-cluster.yaml` на имя используемого класса хранения. В примере указан `standard`. Подставьте имя своего StorageClass.

```shell
STORAGE_CLASS=standard
sed -i.bak "s/REPLACE_WITH_SSD_STORAGE_CLASS/${STORAGE_CLASS}/g" fdb-cluster.yaml
grep -n "storageClassName" fdb-cluster.yaml
```

Ожидаемый вывод (оба вхождения заменены)

```text
103:          storageClassName: standard
156:          storageClassName: standard
```

Создайте кластер FDB.

```shell
kubectl -n fdb-system apply -f fdb-cluster.yaml
```

Ожидаемый вывод

```text
foundationdbcluster.apps.foundationdb.org/fdb-single created
```

### 4. Дождитесь готовности FoundationDB {#4-wait-for-foundationdb-to-become-ready}

```shell
kubectl -n fdb-system wait --for=jsonpath='{.status.health.available}'=true \
  foundationdbcluster/fdb-single --timeout=900s
kubectl -n fdb-system get fdb fdb-single
kubectl -n fdb-system get fdb fdb-single -o jsonpath='configured={.status.configured} available={.status.health.available} fullReplication={.status.health.fullReplication} generation={.metadata.generation} reconciled={.status.generations.reconciled}{"\n"}'
```

Ожидаемый вывод

```text
foundationdbcluster.apps.foundationdb.org/fdb-single condition met
NAME         GENERATION   RECONCILED   AVAILABLE   FULLREPLICATION   VERSION   AGE
fdb-single   1            1            true        true              7.3.69    2m28s
configured=true available=true fullReplication=true generation=1 reconciled=1
```

FDB готов к работе, когда `configured`, `available` и `fullReplication` имеют значение `true`, а `reconciled` равен `generation`. Самого запуска подов недостаточно, чтобы подтвердить доступность FDB. После загрузки образов FDB кластер обычно готов в течение 3 минут.

Проверьте поды и PVC.

```shell
kubectl -n fdb-system get pods,pvc
```

Ожидаемый вывод

```text
NAME                                                              READY   STATUS    RESTARTS   AGE
pod/fdb-kubernetes-operator-controller-manager-658c6b44d5-ckcdd   1/1     Running   0          3m3s
pod/fdb-single-log-57659                                          2/2     Running   0          2m29s
pod/fdb-single-stateless-17701                                    2/2     Running   0          2m29s
pod/fdb-single-stateless-42431                                    2/2     Running   0          2m29s
pod/fdb-single-storage-92513                                      2/2     Running   0          2m29s

NAME                                                  STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/fdb-single-log-57659-data       Bound    pvc-cac044d8-9dce-421e-8c8f-a24f7d4981b5   10Gi       RWO            standard       <unset>                 2m29s
persistentvolumeclaim/fdb-single-storage-92513-data   Bound    pvc-6b13224b-1ea5-43e3-91ce-40cad1c9530a   10Gi       RWO            standard       <unset>                 2m29s
```

Если FDB долго не переходит в состояние готовности, проверьте события и журналы FDB Operator.

```shell
kubectl -n fdb-system get events --sort-by=.lastTimestamp
kubectl -n fdb-system logs deployment/fdb-kubernetes-operator-controller-manager -c manager --tail=100
```

Среди частых причин — неверный StorageClass, из-за которого не создаются PVC, нехватка ресурсов на узлах и отсутствие прав записи на тома для `fsGroup: 4059`. Дополнительные способы устранения неполадок описаны в разделе [Развёртывание FoundationDB](install-fdb.md#private-registries-and-troubleshooting).

### 5. Проверьте параметры подключения {#5-check-the-connection-information}

FDB Operator создаёт ConfigMap с именем `fdb-single-config` в пространстве имён `fdb-system`. Ключ `cluster-file` содержит строку подключения к FDB.

```shell
kubectl -n fdb-system get configmap fdb-single-config -o jsonpath='{.data.cluster-file}{"\n"}'
```

Пример вывода

```text
fdb_single:CkSr0MxcWyVky600RxkO7zXqwuTK1TcM@fdb-single-log-57659.fdb-single.fdb-system.svc.cluster.local:4501
```

Строка подключения имеет формат `<description>:<ID>@<address>:<port>`. Кластер Doris из шага 3 ссылается на этот ConfigMap (пространство имён `fdb-system`, имя `fdb-single-config`) через `spec.metaService.fdb.configMapNamespaceName`. Doris Operator считывает `cluster-file` и передаёт его в MS при создании MS, поэтому развёртывайте кластер Doris только после появления `cluster-file` в ConfigMap.

### Использование существующего кластера FoundationDB {#use-existing-fdb}

Если кластер FDB уже существует или вы развернули FDB на машинах по инструкции [Ручное развёртывание кластера с разделением вычислений и хранения](../../deploy-manually/separating-storage-compute-deploy-manually.md), пропустите разделы с 1 по 5 этого шага и выполните следующие действия.

1. Получите строку подключения на любом узле FDB. При установке из официальных пакетов FDB строка подключения находится в `/etc/foundationdb/fdb.cluster`. При установке через скрипт `fdb_ctl.sh`, поставляемый с Doris, она находится в `conf/fdb.cluster` в каталоге установки FDB.

   ```shell
   cat /etc/foundationdb/fdb.cluster
   ```

   Строка подключения имеет формат `<description>:<ID>@<IP>:<port>[,<IP>:<port>...]`, например `doris_fdb:ra7eOp7x@192.168.1.10:4500,192.168.1.11:4500,192.168.1.12:4500`.

2. В YAML из шага 3 замените раздел `configMapNamespaceName` в `spec.metaService.fdb` на `address`.

   ```yaml
   spec:
     metaService:
       fdb:
         address: "doris_fdb:ra7eOp7x@192.168.1.10:4500,192.168.1.11:4500,192.168.1.12:4500"
   ```

3. Убедитесь, что узлы Kubernetes, на которых работает MS, могут подключиться ко всем адресам и портам из строки подключения, а версия сервера FDB — 7.1 или 7.3 (образ MS для Doris 4.1.5 включает клиенты для обеих веток).

## Шаг 2. Развёртывание Doris Operator {#step-2-deploy-doris-operator}

В этом шаге установка Doris Operator показана на примере версии 26.0.1. В пространстве имён `fdb-system` находятся ресурсы FDB, а в `doris` — Doris Operator и кластер Doris. ClusterRole оператора Doris разрешает читать ConfigMap во всех пространствах имён, поэтому оператор может получить параметры подключения к FDB из пространства имён `fdb-system`.

### 1. Установите CRD {#1-install-the-crds}

```shell
DORIS_OPERATOR_VERSION=26.0.1
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

Ожидаемый вывод

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

В `crds.yaml` содержатся CRD для обоих режимов — с совмещёнными вычислениями и хранением и с разделением вычислений и хранения. Если вы уже развернули кластер с совмещёнными вычислениями и хранением, эту команду можно выполнить повторно без ошибок.

### 2. Разверните оператор {#2-deploy-the-operator}

Скачайте манифест развёртывания для режима с разделением вычислений и хранения и зафиксируйте в нём образ `apache/doris:operator-26.0.1`.

```shell
curl -fsSL -o doris-operator.yaml \
  https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/disaggregated-operator.yaml
sed -i.bak "s#apache/doris:operator-latest#apache/doris:operator-${DORIS_OPERATOR_VERSION}#" doris-operator.yaml
grep 'image:' doris-operator.yaml
kubectl apply -f doris-operator.yaml
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
```

Ожидаемый вывод

```text
          image: apache/doris:operator-26.0.1
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
validatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-validate-webhook created
mutatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-mutate-webhook created
secret/doris-operator-secret-cert created
service/doris-operator-service created
deployment.apps/doris-operator created
deployment "doris-operator" successfully rolled out
```

Манифест `operator.yaml` используется в режиме с совмещёнными вычислениями и хранением. Манифест `disaggregated-operator.yaml` дополнительно предоставляет права на операции `update` и `delete` для подов, а также разрешение `pods/exec`, необходимое контроллеру режима с разделением вычислений и хранения. Если вы уже установили оператор по инструкции для режима с совмещёнными вычислениями и хранением, в выводе этих команд появятся `configured` и `unchanged`. Существующие ресурсы с теми же именами обновятся на месте, оператор продолжит работу без перезапуска, а уже развёрнутые кластеры с совмещёнными вычислениями и хранением продолжат работать без изменений. Подробнее см. в разделе [Запуск обоих режимов в одном кластере](../integrated-storage-compute/install-doris-operator.md#run-both-modes).

## Шаг 3. Развёртывание кластера с разделением вычислений и хранения {#step-3-deploy-the-compute-storage-decoupled-cluster}

### 1. Подготовьте манифест ресурса DorisDisaggregatedCluster {#ddc-manifest}

Сохраните следующее содержимое в файле `ddc-sample.yaml`.

```yaml
apiVersion: disaggregated.cluster.doris.com/v1
kind: DorisDisaggregatedCluster
metadata:
  name: test-disaggregated-cluster
  namespace: doris
spec:
  metaService:
    image: apache/doris:ms-4.1.5
    replicas: 1
    requests:
      cpu: 1
      memory: 1Gi
    limits:
      cpu: 2
      memory: 2Gi
    fdb:
      configMapNamespaceName:
        name: fdb-single-config
        namespace: fdb-system
  feSpec:
    image: apache/doris:fe-4.1.5
    replicas: 1
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 10Gi
    persistentVolumes:
    - logNotStore: true
      persistentVolumeClaimSpec:
        # Without storageClassName, the default StorageClass of the cluster is used
        # storageClassName: <your-storageclass>
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 10Gi
  computeGroups:
  - uniqueId: cg1
    image: apache/doris:be-4.1.5
    replicas: 1
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 8Gi
```

Основные поля

| Поле | Значение в примере | Описание |
| --- | --- | --- |
| `metadata.namespace` | `doris` | То же пространство имён, в котором работает Doris Operator. Во всех последующих командах этого руководства используется `-n doris` |
| `metaService.image`, `feSpec.image`, `computeGroups[].image` | `apache/doris:ms-4.1.5`, `fe-4.1.5`, `be-4.1.5` | Версии MS, FE и BE должны совпадать |
| `metaService.fdb.configMapNamespaceName` | `fdb-system` / `fdb-single-config` | Параметры подключения к FDB, полученные на шаге 1. Для существующего кластера FDB укажите вместо этого `address`. См. раздел [Использование существующего кластера FoundationDB](#use-existing-fdb) |
| `feSpec.replicas` | 1 | Число узлов FE с ролью Follower задаётся параметром `electionNumber`. Его значение по умолчанию — 1, после развёртывания изменить его нельзя. Для рабочей среды определите нужное число заранее. См. раздел [Настройка FE](config-fe.md#configure-the-number-of-follower-nodes) |
| `feSpec.persistentVolumes` | 10Gi, `logNotStore: true` | Создаётся PVC для каталога метаданных FE. Журналы в PVC не записываются. Без постоянного хранилища метаданные теряются при пересоздании FE |
| `computeGroups[].uniqueId` | `cg1` | Имя вычислительной группы. Оно должно соответствовать шаблону `[a-zA-Z][0-9a-zA-Z_]+`. После развёртывания изменить его нельзя |
| `computeGroups[].replicas` | 1 | Число BE в вычислительной группе. Локальный диск BE используется только для кэширования данных. В этом примере кэш не сохраняется, поэтому после пересоздания BE его нужно заполнить заново |
| `requests` / `limits` | FE: 2 CPU / 4Gi, до 4 CPU / 10Gi<br />MS: 1 CPU / 1Gi, до 2 CPU / 2Gi<br />BE: 2 CPU / 4Gi, до 4 CPU / 8Gi | Ресурсы для функциональной проверки. Максимальный размер кучи JVM в образе FE по умолчанию составляет 8 GB, поэтому лимит памяти FE задан равным 10Gi |

### 2. Разверните кластер и дождитесь его готовности {#2-deploy-and-wait-for-the-cluster-to-become-ready}

```shell
kubectl -n doris apply -f ddc-sample.yaml
kubectl -n doris wait --for=jsonpath='{.status.clusterHealth.health}'=green \
  ddc/test-disaggregated-cluster --timeout=900s
kubectl -n doris wait --for=jsonpath='{.status.clusterHealth.cgFullAvailableCount}'=1 \
  ddc/test-disaggregated-cluster --timeout=900s
kubectl -n doris get ddc test-disaggregated-cluster
```

Ожидаемый вывод

```text
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster created
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster condition met
dorisdisaggregatedcluster.disaggregated.cluster.doris.com/test-disaggregated-cluster condition met
NAME                         CLUSTERHEALTH   MSPHASE   FEPHASE   CGCOUNT   CGAVAILABLECOUNT   CGFULLAVAILABLECOUNT
test-disaggregated-cluster   green           Ready     Ready     1         1                  1
```

Оператор создаёт MS, FE и вычислительные группы в указанном порядке. После загрузки образов кластер обычно готов в течение 2 минут. В таблице приведены значения столбцов вывода.

| Столбец | Значение |
| --- | --- |
| `CLUSTERHEALTH` | Общее состояние кластера. Значение `green` означает, что и MS, и FE находятся в состоянии `Ready`, а в каждой вычислительной группе доступен хотя бы один BE. Значение `red` означает, что MS или FE недоступен либо доступно не более половины вычислительных групп. В остальных случаях значение — `yellow` |
| `MSPHASE`, `FEPHASE` | Состояние MS и FE. Значение `Ready` означает готовность соответствующего компонента |
| `CGCOUNT` | Число вычислительных групп |
| `CGAVAILABLECOUNT` | Число вычислительных групп, в которых доступен хотя бы один BE |
| `CGFULLAVAILABLECOUNT` | Число вычислительных групп, в которых готовы все BE |

Кластер готов, когда `CLUSTERHEALTH` имеет значение `green`, а `CGFULLAVAILABLECOUNT` равен `CGCOUNT`. В `CGAVAILABLECOUNT` учитываются группы, в которых доступен хотя бы один BE, даже если часть BE в группе ещё не готова. Если у вас несколько вычислительных групп, замените `1` во второй команде `wait` на число вычислительных групп.

Проверьте поды и PVC.

```shell
kubectl -n doris get pods,pvc -l app.doris.disaggregated.cluster=test-disaggregated-cluster
```

Ожидаемый вывод

```text
NAME                                   READY   STATUS    RESTARTS      AGE
pod/test-disaggregated-cluster-cg1-0   1/1     Running   2 (36s ago)   41s
pod/test-disaggregated-cluster-fe-0    1/1     Running   0             90s
pod/test-disaggregated-cluster-ms-0    1/1     Running   0             96s

NAME                                                               STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/doris-meta-test-disaggregated-cluster-fe-0   Bound    pvc-e0cb2d96-2814-40cb-8e70-2277cd11a3e4   10Gi       RWO            standard       <unset>                 90s
```

При первом развёртывании BE может перезапуститься один или два раза (`RESTARTS` отличается от 0), поскольку повторяет попытку зарегистрироваться в FE. Это нормально, если в итоге BE переходит в состояние `1/1 Running`.

Проверьте, что MS подключён к FDB.

```shell
kubectl -n doris logs test-disaggregated-cluster-ms-0 | grep -E "fdb txn kv is initialized|MetaService has been started"
```

Ожидаемый вывод

```text
I20261128 09:55:46.269853   231 txn_kv.cpp:162] fdb txn kv is initialized
I20261128 09:55:46.276001   231 main.cpp:292] MetaService has been started successfully
```

При запуске MS может записать в журнал предупреждение, содержащее `The protocol version of the cluster has changed`. Эта строка появляется, когда клиент FDB с поддержкой нескольких версий выбирает подходящую версию. Её можно игнорировать.

Если время ожидания истекло, воспользуйтесь таблицей для диагностики.

| Признак | Возможные причины и способы устранения |
| --- | --- |
| MS постоянно перезапускается или в его журналах отсутствует `fdb txn kv is initialized` | FDB не готов, указано неверное имя или пространство имён ConfigMap либо MS не может подключиться к FDB. Выполните `kubectl -n doris describe ddc test-disaggregated-cluster`. Если в событиях есть `FDBAddressNotConfiged`, оператор не смог прочитать `cluster-file` из ConfigMap. Вернитесь к разделу 5 шага 1 |
| Под находится в состоянии `Pending`, `ImagePullBackOff` или `ErrImagePull` | Применяются те же способы, что и в режиме с совмещёнными вычислениями и хранением. См. раздел [Устранение неполадок при развёртывании](../integrated-storage-compute/install-doris-cluster.md#troubleshooting) |
| BE находится в состоянии `Init:CrashLoopBackOff` | Выполните `kubectl -n doris logs test-disaggregated-cluster-cg1-0 -c default-init`. Код завершения 32 обычно означает, что на узле включена подкачка. См. раздел [Проверка подкачки на узлах](../doris-operator/preparation.mdx#node-swap) |
| BE остаётся в состоянии `CrashLoopBackOff` | Выполните `kubectl -n doris logs test-disaggregated-cluster-cg1-0 --previous`, чтобы просмотреть журналы предыдущего запуска |

## Шаг 4. Создание Storage Vault {#create-storage-vault}

### 1. Подключитесь к FE {#1-connect-to-fe}

В образ FE входит клиент MySQL, поэтому к кластеру можно подключиться из пода FE.

```shell
kubectl -n doris exec -it test-disaggregated-cluster-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

После первого развёртывания у пользователя `root` нет пароля. Если на вашем компьютере установлен клиент MySQL, можно сначала выполнить `kubectl -n doris port-forward svc/test-disaggregated-cluster-fe 9030:9030`, а затем в другом терминале выполнить `mysql -h 127.0.0.1 -P 9030 -uroot`. Порядок настройки постоянного доступа извне кластера описан в разделе [Настройка FE](config-fe.md#access-configuration).

На этом этапе Storage Vault ещё не создан, поэтому попытка создать таблицу приводит к следующей ошибке.

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = No default storage vault. You can use `SHOW STORAGE VAULT` to get all available vaults, and pick one set default vault with `SET <vault_name> AS DEFAULT STORAGE VAULT`
```

### 2. Создайте Storage Vault {#2-create-the-storage-vault}

Замените заполнители в следующей инструкции данными, собранными по указаниям из раздела [Подготовка объектного хранилища](../doris-operator/preparation.mdx#object-storage).

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault
PROPERTIES (
    "type" = "S3",
    "s3.endpoint" = "<endpoint>",
    "s3.region" = "<region>",
    "s3.bucket" = "<bucket>",
    "s3.root.path" = "<prefix>",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>",
    "provider" = "<provider>",
    "use_path_style" = "<true_or_false>"
);
```

Пример для Alibaba Cloud OSS в регионе Пекин

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault
PROPERTIES (
    "type" = "S3",
    "s3.endpoint" = "oss-cn-beijing.aliyuncs.com",
    "s3.region" = "cn-beijing",
    "s3.bucket" = "doris-data",
    "s3.root.path" = "doris/test-disaggregated-cluster",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>",
    "provider" = "OSS",
    "use_path_style" = "false"
);
```

Если вы самостоятельно развернули S3-совместимый сервис в кластере Kubernetes, укажите для `s3.endpoint` адрес его Service, для `provider` — `S3`, а для `use_path_style` — `true`. Пример значения конечной точки — `"s3.endpoint" = "http://<service>.<namespace>.svc.cluster.local:9000"`.

Ожидаемый вывод

```text
Query OK, 0 rows affected (0.47 sec)
```

При создании Storage Vault FE обращается к объектному хранилищу, чтобы проверить конечную точку, учётные данные и разрешения на операции put, head, delete, list и multipartUpload. Если проверка завершается ошибкой, Storage Vault не создаётся.

| Сообщение об ошибке | Причина |
| --- | --- |
| `pingS3 failed(put)` с `Status Code: 403` | Указаны неверные Access Key / Secret Key или у этих учётных данных нет прав на запись по указанному префиксу |
| `pingS3 failed(put)` с `UnknownHostException` | Указана неверная конечная точка или доменное имя конечной точки не разрешается из пода |

Параметры и примеры для каждого облачного поставщика приведены в разделе [Управление Storage Vault](../../../compute-storage-decoupled/managing-storage-vault.md). Проверьте параметры перед созданием Storage Vault, поскольку удалить его после создания нельзя.

### 3. Назначьте Storage Vault по умолчанию {#3-set-the-default-storage-vault}

```sql
SET s3_vault AS DEFAULT STORAGE VAULT;
SHOW STORAGE VAULTS\G
```

Пример вывода

```text
*************************** 1. row ***************************
     Name: s3_vault
       Id: 1
Propeties: ctime: 1795859872 mtime: 1795859872 ak: "<access_key>" sk: "xxxxxxx" bucket: "<bucket>" prefix: "<prefix>" endpoint: "http://<endpoint>" region: "<region>" provider: <provider> external_endpoint: "" encryption_info { encryption_method: "AES_256_ECB" key_id: 1 } sse_enabled: false use_path_style: <true_or_false>
IsDefault: true
```

Значение `IsDefault` равно `true`, поэтому данные таблиц, созданных без явного указания Storage Vault, записываются в `s3_vault`. Secret Key отображается как `xxxxxxx`. Если в `s3.endpoint` отсутствует схема, Doris добавляет в начало `http://`.

## Шаг 5. Проверка чтения и записи {#step-5-verify-reads-and-writes}

Выполните следующие инструкции в рамках того же подключения MySQL.

### 1. Проверьте состояние FE и BE {#1-check-the-fe-and-be-status}

```sql
SHOW FRONTENDS\G
SHOW BACKENDS\G
```

Ожидаемый вывод (фрагмент)

```text
*************************** 1. row ***************************
              Name: fe_bb3b1189_fe1c_4b2a_888f_e626ee55a63a
              Host: test-disaggregated-cluster-fe-0.test-disaggregated-cluster-fe-internal.doris.svc.cluster.local
              ...
              Role: FOLLOWER
          IsMaster: true
              ...
             Alive: true
              ...
1 row in set (0.00 sec)

*************************** 1. row ***************************
              BackendId: 1795859798462
                   Host: test-disaggregated-cluster-cg1-0.test-disaggregated-cluster-cg1.doris.svc.cluster.local
                   ...
                  Alive: true
                   ...
                    Tag: {"cloud_unique_id" : "1:1814801713:OU2S2nox", "compute_group_status" : "NORMAL", "private_endpoint" : "", "compute_group_name" : "cg1", "location" : "default", "public_endpoint" : "", "compute_group_id" : "AoxMKnwT"}
                   ...
1 row in set (0.00 sec)
```

`SHOW FRONTENDS` возвращает одну строку, в которой оба поля, `IsMaster` и `Alive`, имеют значение `true`. `SHOW BACKENDS` возвращает столько строк, сколько BE во всех вычислительных группах (1 в этом руководстве). Поле `Alive` имеет значение `true`, а `compute_group_name` в `Tag` имеет значение `cg1`.

### 2. Запишите тестовые данные и выполните запрос {#2-write-and-query-test-data}

```sql
CREATE DATABASE IF NOT EXISTS k8s_demo;
DROP TABLE IF EXISTS k8s_demo.hello;
CREATE TABLE k8s_demo.hello (
    id INT,
    msg VARCHAR(64)
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1;
INSERT INTO k8s_demo.hello VALUES (1, 'hello doris');
SELECT * FROM k8s_demo.hello;
```

Ожидаемый вывод `INSERT`

```text
Query OK, 1 row affected (0.24 sec)
{'label':'label_7703464ad56a4432_afeb67948cec9a2c', 'status':'VISIBLE', 'txnId':'1425240708096'}
```

Ожидаемый вывод `SELECT`

```text
+------+-------------+
| id   | msg         |
+------+-------------+
|    1 | hello doris |
+------+-------------+
1 row in set (0.04 sec)
```

Таблица `k8s_demo.hello` используется только для проверки. Эти инструкции сначала удаляют таблицу, а затем создают её заново. Их можно выполнять повторно, и каждый запуск должен возвращать ровно эту строку. В режиме с разделением вычислений и хранения данные записываются в объектное хранилище, поэтому задавать число реплик для таблицы не требуется. Если запрос возвращает эту строку, а в объектном хранилище появляются новые файлы под префиксом `s3.root.path`, чтение и запись через FE, MetaService, FDB, вычислительную группу и Storage Vault работают.

Теперь кластер может читать и записывать данные. Если удалить под FE или BE, он будет автоматически пересоздан, а записанные данные по-прежнему будут доступны для запросов, поскольку метаданные FE хранятся в PVC, а данные таблиц — в объектном хранилище.

## Перед использованием в рабочей среде {#before-production-use}

По этому руководству вы получите тестовый кластер с поддержкой чтения и записи данных. В таблице перечислены его отличия от кластера, подготовленного к работе в производственной среде.

| Параметр | В этом руководстве | Рекомендация для рабочей среды |
| --- | --- | --- |
| FoundationDB | Одна реплика с уменьшенными настройками памяти | Две реплики и как минимум три независимых домена отказа на уровне хостов. См. раздел [Развёртывание FoundationDB](install-fdb.md) |
| FE | 1 Follower | Определите число узлов с ролью Follower до развёртывания. См. раздел [Настройка FE](config-fe.md) |
| Вычислительные группы | 1 BE без постоянного хранилища для кэша | Спланируйте вычислительные группы и число BE с учётом нагрузки и настройте постоянное хранилище для кэша. См. раздел [Настройка вычислительных групп](config-cg.md) |
| Ресурсы | Значения `requests` меньше значений `limits` | Рассчитайте ресурсы с учётом нагрузки и задайте одинаковые значения для `requests` и `limits` |
| Аутентификация | У пользователя `root` нет пароля | Задайте пароль для root и настройте учётные записи администраторов. См. раздел [Настройка аутентификации](config-cluster.md) |

## Удаление тестового кластера {#clean-up-the-test-cluster}

Удалите ресурсы в указанном порядке. Перед удалением убедитесь, что эти ресурсы не используются другими кластерами Doris.

1. Удалите кластер Doris. PVC с метаданными FE сохранится.

   ```shell
   kubectl -n doris delete ddc test-disaggregated-cluster
   kubectl -n doris delete pvc -l app.doris.disaggregated.cluster=test-disaggregated-cluster
   ```

2. Удалите кластер FoundationDB. FDB Operator также удалит PVC и ConfigMap кластера FDB, и **все метаданные в FDB будут безвозвратно потеряны**. Пропустите этот шаг, если несколько кластеров Doris используют один и тот же кластер FDB.

   ```shell
   kubectl -n fdb-system delete foundationdbcluster fdb-single
   ```

3. Данные в объектном хранилище под префиксом `s3.root.path` не удаляются автоматически. Если они больше не нужны, удалите префикс в объектном хранилище вручную.

## Дополнительная настройка {#advanced-configuration}

После выполнения описанных выше 5 шагов вы можете настроить кластер под свои задачи.

| Тема | Документация | Основное содержание |
|--------|----------|----------|
| Подробности развёртывания FoundationDB, конфигурация с двумя репликами для рабочей среды, FDB 7.1, частные реестры образов | [Развёртывание FoundationDB](install-fdb.md) | Принципы работы FDB и все варианты развёртывания |
| Замена образа MetaService, настройка ресурсов и параметров запуска, изменение тайм-аута проверки работоспособности | [Настройка MetaService](config-ms.md) | Все поля `spec.metaService.*` |
| Настройка ресурсов FE, изменение числа узлов с ролью Follower, настройка параметров запуска, режимов доступа (NodePort / LoadBalancer) и постоянного хранилища | [Настройка FE](config-fe.md) | Все поля `spec.feSpec.*` |
| Одна или несколько вычислительных групп, лимиты ресурсов, режимы доступа, постоянное хранение кэша и журналов | [Настройка вычислительных групп](config-cg.md) | Все поля `spec.computeGroups[*]` |
| Настройка паролей для root и других администраторов, учётные данные в Secret, подключение файлов аутентификации Kerberos | [Настройка аутентификации](config-cluster.md) | Учётные данные уровня кластера и Kerberos |
| Изменение числа BE, добавление и удаление вычислительных групп, проверка уменьшения масштаба и удаления PVC | [Масштабирование вычислительных ресурсов](config-cg.md#scaling-compute-groups) | Порядок действий, поведение при выводе узлов из эксплуатации и проверка результата |
