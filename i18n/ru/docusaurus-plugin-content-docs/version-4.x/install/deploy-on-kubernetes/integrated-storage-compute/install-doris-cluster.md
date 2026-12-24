---
{
    "title": "03 Развёртывание кластера Doris",
    "language": "ru",
    "description": "Разверните в Kubernetes кластер Apache Doris с совмещённым хранением и вычислениями, в котором работают 1 FE и 1 BE. С помощью Doris Operator настройте ресурс DorisCluster с постоянным хранилищем, дождитесь готовности кластера, устраните типичные неполадки и подключитесь из пода FE, чтобы создать таблицу, записать данные и выполнить запрос.",
    "keywords": ["развёртывание кластера Doris", "Kubernetes", "K8s", "DorisCluster", "совмещённое хранение и вычисления", "быстрое развёртывание", "PVC", "проверка чтения и записи"]
}
---

На этой странице показано, как развернуть Doris в пространстве имён `doris` на примере кластера Doris 4.1.5 с совмещённым хранением и вычислениями, в котором работают 1 FE и 1 BE. После развёртывания подключитесь к кластеру из пода FE, создайте таблицу, запишите в неё данные и выполните запрос к ней.

Перед началом проверьте следующее.

- Выполнены [предварительные проверки](../doris-operator/preparation.mdx). В кластере задан StorageClass по умолчанию, на узлах ещё доступно для выделения не менее 4 CPU / 8Gi, а политика безопасности подов разрешает запуск привилегированного init-контейнера BE.
- CRD и Doris Operator установлены по инструкции [Развёртывание Doris Operator](install-doris-operator.md), а под оператора находится в состоянии `Running`.

## Шаг 1. Подготовка ресурса DorisCluster {#prepare-doriscluster}

Сохраните следующую конфигурацию в файле `doriscluster-sample.yaml`.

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

Основные поля

| Поле | Значение в примере | Описание |
| --- | --- | --- |
| `metadata.namespace` | `doris` | То же пространство имён, в котором работает оператор. Во всех последующих командах на этой странице используется `-n doris` |
| `feSpec.image`, `beSpec.image` | `apache/doris:fe-4.1.5`, `apache/doris:be-4.1.5` | Версии FE и BE должны совпадать. Образы доступны для amd64 и arm64 |
| `replicas` | 1 FE и 1 BE | Конфигурация для проверки работоспособности. Если в кластере только один BE, при создании таблиц нужно указывать `"replication_num" = "1"` |
| `requests` / `limits` | FE — 2 CPU / 4Gi, до 4 CPU / 10Gi<br />BE — 2 CPU / 4Gi, до 4 CPU / 8Gi | Значения `requests` учитываются при планировании подов, а `limits` ограничивают объём ресурсов, доступных контейнеру. Максимальный размер кучи JVM в образе FE по умолчанию составляет 8 GB (`-Xmx8192m`), поэтому для памяти FE задан лимит 10Gi с запасом для памяти вне кучи |
| `persistentVolumes` | 10Gi для метаданных FE, 20Gi для данных BE | Оператор создаёт PVC для каталога метаданных FE и каталога данных BE. Если `storageClassName` не указан, используется StorageClass по умолчанию |

:::caution Жизненный цикл данных
- Метаданные FE и данные BE хранятся в PVC и сохраняются при перезапуске, удалении или перепланировании пода.
- При удалении ресурса `DorisCluster` оператор удаляет StatefulSet для FE и BE, сохраняя PVC. Данные удаляются только после ручного удаления PVC. Если для StorageClass задана политика освобождения томов `Delete`, удаляются и соответствующие тома.
- Если убрать из примера разделы `persistentVolumes`, FE и BE будут использовать временное хранилище. При удалении или пересоздании пода все метаданные и данные будут потеряны. Такая конфигурация подходит только для краткой проверки. Определите параметры постоянного хранилища до первого развёртывания.
:::

Чтобы изменить образы, число реплик, ресурсы, параметры запуска, способы доступа или пароли администраторов, отредактируйте этот файл по инструкции [Настройка кластера Doris](install-config-cluster.md). Для рабочей среды планируйте ресурсы и число реплик с учётом нагрузки.

## Шаг 2. Развёртывание кластера {#step-2-deploy-the-cluster}

```shell
kubectl -n doris apply -f doriscluster-sample.yaml
```

Ожидаемый вывод

```text
doriscluster.doris.selectdb.com/doriscluster-sample created
```

Оператор сначала создаёт и запускает FE. Когда FE становится доступен, оператор создаёт BE.

## Шаг 3. Ожидание готовности кластера {#step-3-wait-for-the-cluster-to-become-ready}

Выполните следующие команды, чтобы дождаться состояния `available` у FE и BE.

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

По завершении ожидания проверьте состояние кластера, подов и PVC.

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

Кластер готов, когда `FESTATUS` и `BESTATUS` имеют значение `available`, поды FE и BE отображаются как `1/1 Running`, а оба PVC находятся в состоянии `Bound`. В начале развёртывания `FESTATUS` и `BESTATUS` показывают `initializing`.

### Устранение неполадок при развёртывании {#troubleshooting}

Если время ожидания истекло, сначала проверьте состояния подов и события.

```shell
kubectl -n doris get pods
kubectl -n doris describe pod <pod-name>
kubectl -n doris get events --sort-by=.lastTimestamp
```

| Симптом | Возможные причины и способы устранения |
| --- | --- |
| Под находится в состоянии `Pending` | Проверьте раздел Events в выводе `describe`. Сообщения `Insufficient cpu` и `Insufficient memory` указывают на нехватку ресурсов на узлах. Сообщение `unbound immediate PersistentVolumeClaims` означает, что для PVC не удаётся выделить том. Проверьте StorageClass |
| PVC находится в состоянии `Pending` | Если в StorageClass используется режим `WaitForFirstConsumer`, PVC остаются в состоянии `Pending` до назначения соответствующих подов на узлы. Это ожидаемое поведение. Если PVC всё ещё находится в состоянии `Pending` после назначения его пода на узел, выполните `kubectl -n doris describe pvc <pvc-name>` и проверьте StorageClass и компонент, выделяющий тома |
| `ImagePullBackOff` или `ErrImagePull` | Узлы не могут загрузить образ. Проверьте имя образа, доступ с узлов к Docker Hub или частному реестру и настройки `imagePullSecrets` |
| FE готов, а под BE так и не появляется | Сначала выполните `kubectl -n doris get statefulset`.<br />- Если `doriscluster-sample-be` отсутствует, оператор ещё не создал BE. Выполните `kubectl -n doris annotate dcr doriscluster-sample reconcile-at="$(date +%s)" --overwrite`, чтобы оператор повторно сверил состояние кластера с конфигурацией.<br />- Если `doriscluster-sample-be` существует, выполните `kubectl -n doris describe statefulset doriscluster-sample-be`. События `FailedCreate` с сообщением `violates PodSecurity` означают, что политика допуска отклоняет под. См. [Политики безопасности подов](../doris-operator/preparation.mdx#pod-security) |
| BE находится в состоянии `Init:Error` или `Init:CrashLoopBackOff` | Привилегированный init-контейнер BE `default-init` завершился с ошибкой. Чтобы выяснить причину, выполните `kubectl -n doris logs doriscluster-sample-be-0 -c default-init`. Код завершения 32 обычно означает, что на узле включена подкачка. См. подсказку ниже |
| `CrashLoopBackOff` | Выполните `kubectl -n doris logs <pod-name> --previous`, чтобы просмотреть журнал предыдущего запуска. Если контейнер был завершён из-за превышения лимита памяти, в выводе `describe` будет указано `OOMKilled`. Увеличьте лимит памяти в `limits` |

:::tip На узле включена подкачка
Контейнер `default-init` выполняет команду `swapoff -a`. Если на узле включена подкачка, а файл подкачки недоступен внутри контейнера, например при запуске kind в Docker Desktop, `swapoff` завершается с кодом 32. Даже если пропустить этот шаг, скрипт запуска BE прервёт запуск при обнаружении включённой подкачки. Воспользуйтесь одним из следующих способов.

- Отключите подкачку на узле. kubelet автоматически повторит запуск init-контейнера. Чтобы повторить запуск сразу, удалите под BE.
- Попросите администратора узла задать для `vm.max_map_count` значение не ниже `2000000`, затем укажите `skipDefaultSystemInit: true` в `spec.beSpec`. Оператор перестанет добавлять `default-init`, а BE при запуске пропустит проверку системных параметров. Этот параметр действует только при первом создании BE. Если изменить его в уже развёрнутом кластере, `default-init` останется. В этом случае удалите ресурс `DorisCluster` (PVC сохранятся), добавьте параметр в YAML и разверните кластер заново.
:::

## Шаг 4. Подключение к кластеру и проверка чтения и записи {#step-4-connect-to-the-cluster-and-verify-reads-and-writes}

В образ FE входит клиент MySQL, поэтому подключиться к кластеру можно из пода FE.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot
```

После первого развёртывания у пользователя `root` нет пароля. Чтобы задать пароль, см. раздел [Настройка имени пользователя и пароля администратора](install-config-cluster.md#configure-admin-username-and-password).

### 1. Проверка состояния FE и BE {#1-check-the-fe-and-be-status}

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

Команда `SHOW FRONTENDS` возвращает одну строку, в которой оба поля `IsMaster` и `Alive` имеют значение `true`. Команда `SHOW BACKENDS` возвращает одну строку, в которой поле `Alive` имеет значение `true`.

### 2. Запись тестовых данных и выполнение запроса {#2-write-and-query-test-data}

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

Таблица `k8s_demo.hello` используется только для проверки. Эти команды сначала удаляют и заново создают таблицу, поэтому их можно выполнять повторно. При каждом выполнении запрос должен возвращать только показанную строку. Если строка вернулась, FE, BE и каталог данных работают. Чтобы выйти из клиента MySQL, выполните `exit`.

### 3. Проверка сохранности данных (необязательно) {#3-optional-verify-data-persistence}

Удалите поды FE и BE, дождитесь, пока соответствующие ресурсы StatefulSet пересоздадут их, и повторите запрос.

```shell
kubectl -n doris delete pod doriscluster-sample-fe-0 doriscluster-sample-be-0
kubectl -n doris rollout status statefulset/doriscluster-sample-fe --timeout=600s
kubectl -n doris rollout status statefulset/doriscluster-sample-be --timeout=600s
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h 127.0.0.1 -P 9030 -uroot -e "SELECT * FROM k8s_demo.hello"
```

Если запрос по-прежнему возвращает `1 | hello doris`, метаданные FE и данные BE хранятся в PVC. После того как поды будут готовы, FE потребуется несколько секунд, чтобы снова получить от BE сигнал о его доступности. В это время запрос может завершиться ошибкой `has no queryable replicas`. Подождите около 10 секунд и повторите запрос.

## Удаление кластера {#clean-up-the-cluster}

Удалите кластер с сохранением данных.

```shell
kubectl -n doris delete dcr doriscluster-sample
```

PVC сохраняются. Если снова развернуть кластер с тем же файлом `doriscluster-sample.yaml`, он будет использовать уже имеющиеся в этих PVC метаданные и данные.

Если данные больше не нужны, удалите и PVC. После удаления PVC восстановить данные невозможно.

```shell
kubectl -n doris delete pvc -l 'app.doris.ownerreference/name in (doriscluster-sample-fe,doriscluster-sample-be)'
```

## Дальнейшие действия {#next-steps}

- Чтобы получить доступ к Doris извне кластера Kubernetes или из других пространств имён, см. [Доступ к кластеру Doris](access-cluster.md).
- Чтобы настроить число реплик, ресурсы, параметры запуска и аутентификацию, см. [Настройка кластера Doris](install-config-cluster.md).
- Сведения о масштабировании, обновлениях и устранении неполадок приведены в разделе [Управление кластером](cluster-operation.md).
