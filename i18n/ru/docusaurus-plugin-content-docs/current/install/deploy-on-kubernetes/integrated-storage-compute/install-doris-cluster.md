---
{
    "title": "03 Развёртывание кластера Doris",
    "language": "ru",
    "description": "Разверните в Kubernetes кластер Apache Doris с совмещённым хранением и вычислениями (1 FE и 1 BE) с помощью Doris Operator. Подготовьте ресурс DorisCluster с постоянным хранилищем, дождитесь готовности кластера, устраните типичные проблемы и подключитесь из пода FE, чтобы создать таблицу, записать данные и выполнить запрос.",
    "keywords": ["развёртывание кластера Doris", "Kubernetes", "K8s", "DorisCluster", "совмещённое хранение и вычисления", "быстрое развёртывание", "PVC", "проверка чтения и записи"]
}
---

В этом примере в пространстве имён `doris` развёртывается кластер Doris 4.1.5 с совмещённым хранением и вычислениями, состоящий из 1 FE и 1 BE. После развёртывания подключитесь к кластеру из пода FE, чтобы создать таблицу, записать в неё данные и прочитать их с помощью запроса.

Перед началом проверьте, что выполнены следующие условия.

- Вы выполнили [проверки перед развёртыванием](../doris-operator/preparation.mdx). В кластере есть StorageClass по умолчанию, на узлах ещё доступно для выделения как минимум 4 CPU / 8Gi, а политика безопасности подов разрешает запуск привилегированного контейнера инициализации BE.
- Вы установили CRD и Doris Operator по инструкции [Развёртывание Doris Operator](install-doris-operator.md), и под оператора находится в состоянии `Running`.

## Шаг 1. Подготовьте ресурс DorisCluster {#prepare-doriscluster}

Сохраните следующий манифест в файле `doriscluster-sample.yaml`.

```yaml
apiVersion: doris.selectdb.com/v1
kind: DorisCluster
metadata:
  name: doriscluster-sample
  namespace: doris
spec:
  feSpec:
    replicas: 1
    image: apache/doris:fe-4.1.5
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 10Gi
    persistentVolumes:
    - name: fe-meta
      mountPath: /opt/apache-doris/fe/doris-meta
      persistentVolumeClaimSpec:
        # Without storageClassName, the default StorageClass of the cluster is used
        # storageClassName: <your-storageclass>
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 10Gi
  beSpec:
    replicas: 1
    image: apache/doris:be-4.1.5
    requests:
      cpu: 2
      memory: 4Gi
    limits:
      cpu: 4
      memory: 8Gi
    persistentVolumes:
    - name: be-storage
      mountPath: /opt/apache-doris/be/storage
      persistentVolumeClaimSpec:
        # storageClassName: <your-storageclass>
        accessModes:
        - ReadWriteOnce
        resources:
          requests:
            storage: 20Gi
```

Основные поля манифеста

| Поле | Значение в примере | Описание |
| --- | --- | --- |
| `metadata.namespace` | `doris` | То же пространство имён, в котором работает Doris Operator. Во всех последующих командах на этой странице используется `-n doris` |
| `feSpec.image`, `beSpec.image` | `apache/doris:fe-4.1.5`, `apache/doris:be-4.1.5` | FE и BE должны использовать одну и ту же версию. Образы доступны для amd64 и arm64 |
| `replicas` | 1 FE и 1 BE | Конфигурация для проверки работоспособности. Если в кластере только один BE, при создании таблиц обязательно указывайте `"replication_num" = "1"` |
| `requests` / `limits` | FE: 2 CPU / 4Gi, максимум 4 CPU / 10Gi<br />BE: 2 CPU / 4Gi, максимум 4 CPU / 8Gi | `requests` учитываются при размещении подов на узлах, а `limits` ограничивают объём ресурсов, доступных контейнеру. Максимальный размер кучи JVM в образе FE по умолчанию составляет 8 GB (`-Xmx8192m`), поэтому для FE задан лимит памяти 10Gi, чтобы оставить запас для памяти вне кучи |
| `persistentVolumes` | 10Gi для метаданных FE и 20Gi для данных BE | Doris Operator создаёт PVC для каталога метаданных FE и каталога данных BE. Если `storageClassName` не указан, используется StorageClass по умолчанию |

:::caution Жизненный цикл данных
- Метаданные FE и данные BE хранятся в PVC и сохраняются после перезапуска, удаления или повторного планирования пода.
- При удалении ресурса `DorisCluster` Doris Operator удаляет StatefulSet для FE и BE, сохраняя PVC. Данные удаляются только при удалении PVC вручную. Если в StorageClass задана политика освобождения `Delete`, удаляются и соответствующие тома.
- Если убрать из примера разделы `persistentVolumes`, FE и BE будут использовать временное хранилище. После удаления или пересоздания пода все метаданные и данные будут потеряны. Такой вариант подходит только для краткой проверки. Определите параметры постоянного хранилища до первого развёртывания.
:::

Чтобы изменить образы, число реплик, ресурсы, параметры запуска, способы доступа или пароли администраторов, отредактируйте этот файл по инструкции [Настройка кластера Doris](install-config-cluster.md). Для рабочей среды подбирайте ресурсы и число реплик с учётом нагрузки.

## Шаг 2. Разверните кластер {#step-2-deploy-the-cluster}

```shell
kubectl -n doris apply -f doriscluster-sample.yaml
```

Ожидаемый вывод

```text
doriscluster.doris.selectdb.com/doriscluster-sample created
```

Doris Operator сначала создаёт и запускает FE. Когда FE становится доступен, оператор создаёт BE.

## Шаг 3. Дождитесь готовности кластера {#step-3-wait-for-the-cluster-to-become-ready}

Выполните следующие команды, чтобы дождаться перехода FE и BE в состояние `available`.

```shell
kubectl -n doris wait --for=jsonpath='{.status.feStatus.componentCondition.phase}'=available \
  dcr/doriscluster-sample --timeout=900s
kubectl -n doris wait --for=jsonpath='{.status.beStatus.componentCondition.phase}'=available \
  dcr/doriscluster-sample --timeout=900s
```

Ожидаемый вывод

```text
doriscluster.doris.selectdb.com/doriscluster-sample condition met
doriscluster.doris.selectdb.com/doriscluster-sample condition met
```

При первом развёртывании образы FE и BE загружаются из Docker Hub. Время загрузки зависит от сети. После загрузки образов FE и BE обычно готовы в течение 2 минут.

После завершения ожидания проверьте состояние кластера, подов и PVC.

```shell
kubectl -n doris get dcr,pods,pvc
```

Ожидаемый вывод

```text
NAME                                                  FESTATUS    BESTATUS    CNSTATUS   BROKERSTATUS
doriscluster.doris.selectdb.com/doriscluster-sample   available   available

NAME                                  READY   STATUS    RESTARTS   AGE
pod/doris-operator-5665bb679c-ttdh5   1/1     Running   0          36m
pod/doriscluster-sample-be-0          1/1     Running   0          10s
pod/doriscluster-sample-fe-0          1/1     Running   0          83s

NAME                                                        STATUS   VOLUME                                     CAPACITY   ACCESS MODES   STORAGECLASS   VOLUMEATTRIBUTESCLASS   AGE
persistentvolumeclaim/be-storage-doriscluster-sample-be-0   Bound    pvc-427f9e99-b89b-4ced-b247-805f0fa351c7   20Gi       RWO            standard       <unset>                 10s
persistentvolumeclaim/fe-meta-doriscluster-sample-fe-0      Bound    pvc-2548f70d-2407-4eb9-9986-fa5bc94f5952   10Gi       RWO            standard       <unset>                 83s
```

Кластер готов, когда `FESTATUS` и `BESTATUS` имеют значение `available`, для обоих подов FE и BE отображается `1/1 Running`, а оба PVC находятся в состоянии `Bound`. В начале развёртывания `FESTATUS` и `BESTATUS` имеют значение `initializing`.

### Устранение проблем при развёртывании {#troubleshooting}

Если время ожидания истекло, сначала проверьте состояние подов и связанные с ними события.

```shell
kubectl -n doris get pods
kubectl -n doris describe pod <pod-name>
kubectl -n doris get events --sort-by=.lastTimestamp
```

| Признак | Возможные причины и способы устранения |
| --- | --- |
| Под в состоянии `Pending` | Проверьте раздел Events в выводе `describe`. Сообщения `Insufficient cpu` и `Insufficient memory` означают, что на узлах не хватает ресурсов. Сообщение `unbound immediate PersistentVolumeClaims` означает, что для PVC не удаётся выделить том. В этом случае проверьте StorageClass |
| PVC в состоянии `Pending` | Если в StorageClass используется режим привязки `WaitForFirstConsumer`, PVC остаются в состоянии `Pending`, пока соответствующие поды не назначены на узлы. Это ожидаемое поведение. Если под уже назначен на узел, а PVC по-прежнему в состоянии `Pending`, выполните `kubectl -n doris describe pvc <pvc-name>`, чтобы проверить StorageClass и компонент, выделяющий тома |
| `ImagePullBackOff` или `ErrImagePull` | Узлам не удаётся загрузить образ. Проверьте имя образа, сетевой доступ с узлов к Docker Hub или вашему частному реестру, а также `imagePullSecrets` |
| FE готов, но под BE так и не появился | Сначала выполните `kubectl -n doris get statefulset`.<br />- Если `doriscluster-sample-be` отсутствует, Doris Operator ещё не создал BE. Выполните `kubectl -n doris annotate dcr doriscluster-sample reconcile-at="$(date +%s)" --overwrite`, чтобы запустить повторное согласование состояния.<br />- Если `doriscluster-sample-be` существует, выполните `kubectl -n doris describe statefulset doriscluster-sample-be`. События `FailedCreate` с сообщением `violates PodSecurity` означают, что под отклонён политикой допуска. См. [Политики безопасности подов](../doris-operator/preparation.mdx#pod-security) |
| BE в состоянии `Init:Error` или `Init:CrashLoopBackOff` | Привилегированный контейнер инициализации BE `default-init` завершился с ошибкой. Чтобы узнать причину, выполните `kubectl -n doris logs doriscluster-sample-be-0 -c default-init`. Код выхода 32 обычно означает, что на узле включена подкачка. См. совет ниже |
| `CrashLoopBackOff` | Выполните `kubectl -n doris logs <pod-name> --previous`, чтобы просмотреть журналы предыдущего запуска. Если контейнер был завершён из-за превышения лимита памяти, в выводе `describe` появится `OOMKilled`. В этом случае увеличьте лимит памяти в `limits` |

:::tip На узле включена подкачка
Контейнер `default-init` выполняет `swapoff -a`. Если на узле включена подкачка, а файл подкачки недоступен внутри контейнера (например, при запуске kind в Docker Desktop), `swapoff` завершается с кодом 32. Даже если пропустить этот шаг, скрипт запуска BE прервёт запуск при обнаружении подкачки. Выберите один из способов устранения проблемы.

- Отключите подкачку на узле. kubelet автоматически повторит запуск контейнера инициализации. Чтобы повторить попытку сразу, удалите под BE.
- Попросите администратора узла установить `vm.max_map_count` не ниже `2000000`, затем задайте `skipDefaultSystemInit: true` в `spec.beSpec`. Doris Operator перестанет добавлять `default-init`, и BE пропустит проверку системных параметров при запуске. Параметр применяется только при первом создании BE. Если изменить его в уже развёрнутом кластере, `default-init` останется. В этом случае удалите ресурс `DorisCluster` (PVC сохранятся), добавьте параметр в YAML и разверните кластер заново.
:::

## Шаг 4. Подключитесь к кластеру и проверьте чтение и запись {#step-4-connect-to-the-cluster-and-verify-reads-and-writes}

В образ FE входит клиент MySQL, поэтому к кластеру можно подключиться прямо из пода FE.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

После первого развёртывания у пользователя `root` нет пароля. Чтобы задать пароль, следуйте инструкции [Настройка имени пользователя и пароля администратора](install-config-cluster.md#configure-admin-username-and-password).

### 1. Проверьте состояние FE и BE {#1-check-the-fe-and-be-status}

```sql
SHOW FRONTENDS\G
SHOW BACKENDS\G
```

Ожидаемый вывод (фрагмент)

```text
*************************** 1. row ***************************
              Name: fe_77e335e4_78ea_490d_81dd_7bc94ba0379d
              Host: doriscluster-sample-fe-0.doriscluster-sample-fe-internal.doris.svc.cluster.local
              ...
              Role: FOLLOWER
          IsMaster: true
              ...
             Alive: true
              ...
           Version: doris-4.1.5-release-917b20be838
1 row in set (0.01 sec)

*************************** 1. row ***************************
              BackendId: 1795859523402
                   Host: doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local
                   ...
                  Alive: true
                   ...
                Version: doris-4.1.5-release-917b20be838
                   ...
1 row in set (0.00 sec)
```

`SHOW FRONTENDS` возвращает одну строку, в которой `IsMaster` и `Alive` имеют значение `true`. `SHOW BACKENDS` возвращает одну строку, в которой `Alive` имеет значение `true`.

### 2. Запишите тестовые данные и выполните запрос {#2-write-and-query-test-data}

```sql
CREATE DATABASE IF NOT EXISTS k8s_demo;
DROP TABLE IF EXISTS k8s_demo.hello;
CREATE TABLE k8s_demo.hello (
    id INT,
    msg VARCHAR(64)
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO k8s_demo.hello VALUES (1, 'hello doris');
SELECT * FROM k8s_demo.hello;
```

Ожидаемый вывод `INSERT`

```text
Query OK, 1 row affected (0.08 sec)
{'label':'label_bcd4ca04f4c64f68_83f746e7aabb2b6e', 'status':'VISIBLE', 'txnId':'2'}
```

Ожидаемый вывод `SELECT`

```text
+------+-------------+
| id   | msg         |
+------+-------------+
|    1 | hello doris |
+------+-------------+
1 row in set (0.03 sec)
```

Таблица `k8s_demo.hello` используется только для проверки. Эти SQL-команды сначала удаляют и заново создают таблицу, поэтому их можно выполнять повторно. При каждом запуске запрос должен возвращать ровно одну строку, показанную выше. Если запрос вернул эту строку, FE, BE и каталог данных работают. Чтобы выйти из клиента MySQL, выполните `exit`.

### 3. Проверьте сохранность данных (необязательно) {#3-optional-verify-data-persistence}

Удалите поды FE и BE, дождитесь, пока StatefulSet пересоздадут их, и повторите запрос.

```shell
kubectl -n doris delete pod doriscluster-sample-fe-0 doriscluster-sample-be-0
kubectl -n doris rollout status statefulset/doriscluster-sample-fe --timeout=600s
kubectl -n doris rollout status statefulset/doriscluster-sample-be --timeout=600s
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot -e "SELECT * FROM k8s_demo.hello"
```

Если запрос по-прежнему возвращает `1 | hello doris`, метаданные FE и данные BE хранятся в PVC. После того как поды готовы, FE требуется ещё несколько секунд, чтобы снова получить сигнал активности от BE. В это время запрос может вернуть ошибку `has no queryable replicas`. Подождите около 10 секунд и повторите запрос.

## Удаление кластера {#clean-up-the-cluster}

Чтобы удалить кластер и сохранить данные, выполните следующую команду.

```shell
kubectl -n doris delete dcr doriscluster-sample
```

PVC сохраняются. Если вы заново развернёте кластер с тем же файлом `doriscluster-sample.yaml`, он будет использовать сохранённые в этих PVC метаданные и данные.

Если данные больше не нужны, удалите также PVC. После удаления PVC восстановить данные будет невозможно.

```shell
kubectl -n doris delete pvc -l 'app.doris.ownerreference/name in (doriscluster-sample-fe,doriscluster-sample-be)'
```

## Дальнейшие шаги {#next-steps}

- Чтобы подключаться к Doris извне кластера Kubernetes или из других пространств имён, см. [Доступ к кластеру Doris](access-cluster.md).
- Чтобы изменить число реплик, ресурсы, параметры запуска и настройки аутентификации, см. [Настройка кластера Doris](install-config-cluster.md).
- Сведения о масштабировании, обновлении и устранении неполадок см. в разделе [Управление кластером](cluster-operation.md).
