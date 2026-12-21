---
{
    "title": "04 Доступ к кластеру Doris",
    "language": "ru",
    "description": "Как подключиться к кластеру Doris с совмещёнными хранением и вычислениями в Kubernetes в режимах ClusterIP, NodePort и LoadBalancer. Подключение из пода FE, проброс порта через kubectl port-forward, различия между портами узлов и портами балансировщика нагрузки, настройка доступа для Stream Load.",
    "keywords": ["доступ к кластеру Doris", "клиент MySQL", "ClusterIP", "NodePort", "LoadBalancer", "port-forward", "StreamLoad", "Service", "K8s"]
}
---

Doris Operator создаёт сервисы Kubernetes для FE и BE. Настроить доступ к сервису можно тремя способами — `ClusterIP`, `NodePort` и `LoadBalancer`. Каждый способ показан на примере кластера `doriscluster-sample` в пространстве имён `doris`, созданного по инструкции [Развёртывание кластера Doris](install-doris-cluster.md).

После первого развёртывания у пользователя `root` нет пароля. Прежде чем открывать доступ к Doris извне кластера Kubernetes, [задайте пароль для пользователя root](install-config-cluster.md#set-the-root-user-password-after-cluster-deployment).

## Режим ClusterIP {#clusterip-mode}

По умолчанию Doris в Kubernetes использует [режим доступа ClusterIP](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip). В этом режиме сервис получает внутренний адрес, доступный только изнутри кластера Kubernetes.

### Шаг 1. Просмотрите список сервисов {#step-1-get-the-service}

После развёртывания кластера выполните следующую команду, чтобы просмотреть сервисы, созданные Doris Operator.

```shell
kubectl -n doris get svc
```

Вывод команды выглядит так.

```text
NAME                              TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                               AGE
doris-operator-service            ClusterIP   10.96.125.220   <none>        443/TCP                               37m
doriscluster-sample-be-internal   ClusterIP   None            <none>        9050/TCP                              116s
doriscluster-sample-be-service    ClusterIP   10.96.154.191   <none>        9060/TCP,8040/TCP,9050/TCP,8060/TCP   116s
doriscluster-sample-fe-internal   ClusterIP   None            <none>        9030/TCP                              3m9s
doriscluster-sample-fe-service    ClusterIP   10.96.181.183   <none>        8030/TCP,9020/TCP,9030/TCP,9010/TCP   3m9s
```

У FE и BE есть по два вида сервисов.

- Сервисы с суффиксом `-internal` нужны для внутреннего взаимодействия компонентов Doris, например для передачи сигналов heartbeat и обмена данными. Клиенты их не используют.
- Сервисы с суффиксом `-service` обеспечивают доступ к кластеру. Сервис `doris-operator-service` принадлежит Doris Operator и не входит в кластер Doris.

### Шаг 2. Подключитесь к Doris {#step-2-access-doris}

Выберите способ доступа в зависимости от того, где работает клиент.

| Где работает клиент | Способ доступа |
| --- | --- |
| Администратор выполняет разовые SQL-запросы | Запустите внутри пода FE клиент MySQL, входящий в образ FE |
| Приложение внутри кластера Kubernetes | Используйте DNS-имя сервиса FE |
| Локальный компьютер с установленным клиентом MySQL | Пробросьте порт FE на локальный компьютер с помощью `kubectl port-forward` |

**Подключение из пода FE**

Клиент MySQL входит в образ FE, поэтому отдельный образ с клиентом не требуется.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

**Доступ из приложений внутри кластера**

Приложения внутри кластера Kubernetes подключаются к Doris по приведённому ниже адресу. Приложения в том же пространстве имён могут использовать `doriscluster-sample-fe-service:9030`.

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

**Доступ с локального компьютера через port-forward**

Выполните следующую команду на локальном компьютере, чтобы пробросить на него порт FE 9030. Команда продолжит работать, поэтому оставьте этот терминал открытым.

```shell
kubectl -n doris port-forward svc/doriscluster-sample-fe-service 9030:9030
```

В другом терминале подключитесь с помощью локального клиента MySQL.

```shell
mysql -h 127.0.0.1 -P 9030 -uroot
```

`port-forward` подходит для временной отладки. Соединение проходит через сервер API Kubernetes, поэтому этот способ не подходит для постоянного доступа из приложений.

## Режим NodePort {#nodeport-mode}

После того как вы [настроите режим доступа NodePort](install-config-cluster.md#nodeport) в ресурсе `DorisCluster`, выполните следующие шаги для подключения к FE по протоколу MySQL.

### Шаг 1. Просмотрите список сервисов {#step-1-get-the-service-1}

```shell
kubectl -n doris get svc
```

Вывод команды выглядит так.

```text
NAME                              TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP   None             <none>        9030/TCP                                                      2d
doriscluster-sample-fe-service    NodePort    10.152.183.58    <none>        8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP   None             <none>        9050/TCP                                                      2d
doriscluster-sample-be-service    NodePort    10.152.183.244   <none>        9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

В столбце `PORT(S)` запись `9030:31545/TCP` означает, что порту сервиса 9030 соответствует порт узла 31545.

### Шаг 2. Подключитесь к Doris {#step-2-access-doris-1}

Для доступа к кластеру Doris потребуется также IP-адрес узла кластера.

```shell
kubectl get nodes -o wide
```

Вывод команды выглядит так.

```text
NAME   STATUS   ROLES           AGE   VERSION   INTERNAL-IP     EXTERNAL-IP   OS-IMAGE          KERNEL-VERSION          CONTAINER-RUNTIME
r60    Ready    control-plane   14d   v1.28.2   192.168.88.60   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r61    Ready    <none>          14d   v1.28.2   192.168.88.61   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r62    Ready    <none>          14d   v1.28.2   192.168.88.62   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r63    Ready    <none>          14d   v1.28.2   192.168.88.63   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
```

В режиме NodePort к Doris можно подключиться по IP-адресу любого узла и порту узла. В следующем примере для подключения используется узел с IP-адресом 192.168.88.62 и портом узла 31545, который соответствует порту запросов.

```shell
mysql -h 192.168.88.62 -P 31545 -uroot
```

У клиента должен быть сетевой доступ к IP-адресу узла. Если кластер kind запущен в среде для настольных систем, например в Docker Desktop, IP-адрес узла обычно недоступен с хоста. В этом случае используйте `port-forward`.

## Режим LoadBalancer {#loadbalancer-mode}

После того как вы [настроите режим доступа LoadBalancer](install-config-cluster.md#loadbalancer) в ресурсе `DorisCluster` в публичном облаке, выполните следующие шаги для подключения к FE по протоколу MySQL.

### Шаг 1. Просмотрите список сервисов {#step-1-get-the-service-2}

```shell
kubectl -n doris get svc
```

Вывод команды выглядит так.

```text
NAME                              TYPE           CLUSTER-IP       EXTERNAL-IP                                                                     PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP      None             <none>                                                                          9030/TCP                                                      2d
doriscluster-sample-fe-service    LoadBalancer   10.152.183.58    ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com         8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP      None             <none>                                                                          9050/TCP                                                      2d
doriscluster-sample-be-service    LoadBalancer   10.152.183.244   ac4828493dgrftb884g67wg4tb68gyut-1137823345.us-east-1.elb.amazonaws.com         9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`EXTERNAL-IP` — адрес, который назначает балансировщик нагрузки. В столбце `PORT(S)` запись `9030:31545/TCP` означает, что балансировщик прослушивает порт сервиса 9030. Одновременно выделяется порт узла 31545.

Если в поле `EXTERNAL-IP` по-прежнему указано `<pending>`, балансировщик нагрузки пока не создан. Чтобы просмотреть события, выполните следующую команду.

```shell
kubectl -n doris describe svc doriscluster-sample-fe-service
```

Если в кластере нет контроллера балансировщика нагрузки, как бывает в самостоятельно управляемом кластере или локальном кластере kind, список событий будет пуст, а в поле `EXTERNAL-IP` останется `<pending>`. В этом случае используйте режим NodePort.

### Шаг 2. Подключитесь к Doris {#step-2-access-doris-2}

Для подключения используйте `EXTERNAL-IP` и порт сервиса 9030. Порт узла 31545 для этого подключения не нужен.

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

## Доступ к BE извне Kubernetes {#access-be-from-outside-kubernetes}

Некоторые клиенты сначала подключаются к FE, а затем обращаются к BE. При Stream Load клиент после ответа HTTP 307 перенаправляется на BE, а клиент Arrow Flight SQL получает результат запроса с BE. FE передаёт этим клиентам внутренние адреса BE в Kubernetes — имена хостов подов BE. Эти адреса недоступны клиентам за пределами Kubernetes. Чтобы такие клиенты могли подключаться, настройте доступ следующим образом.

1. Откройте доступ к FE, как описано в разделах [Режим NodePort](#nodeport-mode) или [Режим LoadBalancer](#loadbalancer-mode).
2. Откройте доступ к BE через его сервис. Сервис работает как прокси и направляет каждый запрос в один из подов BE.
3. Укажите в Doris адрес, по которому клиенты за пределами Kubernetes могут подключаться к BE. Настройки для Stream Load и Arrow Flight SQL приведены ниже.

В примерах используется режим NodePort с фиксированными портами узлов. Каждый узел прослушивает эти порты, а `192.168.88.62` — IP-адрес одного из узлов. В режиме LoadBalancer используйте `EXTERNAL-IP` и порты сервиса.

### Откройте доступ к сервису BE {#expose-the-be-service}

Настройте для сервиса BE тип [NodePort](install-config-cluster.md#nodeport) или [LoadBalancer](install-config-cluster.md#loadbalancer). В следующем примере `webserver_port` (8040) для Stream Load и `arrow_flight_sql_port` (8050) для Arrow Flight SQL сопоставляются с фиксированными портами узлов.

```yaml
spec:
  beSpec:
    service:
      type: NodePort
      servicePorts:
      - nodePort: 30040
        targetPort: 8040
      - nodePort: 30050
        targetPort: 8050
```

Сервисы FE и BE включают порт Arrow Flight SQL, только если в файлах `fe.conf` и `be.conf` в соответствующих объектах ConfigMap задан параметр `arrow_flight_sql_port`.

### Stream Load {#stream-load}

Начиная с Doris 3.1.0 для BE можно задать публичную конечную точку. Это адрес, по которому клиенты за пределами Kubernetes подключаются к порту `webserver_port`. Для каждого BE укажите одну и ту же публичную конечную точку — адрес сервиса BE.

```sql
ALTER SYSTEM MODIFY BACKEND "doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local:9050"
    SET ("tag.location" = "default", "tag.public_endpoint" = "192.168.88.62:30040");
```

Этот оператор заменяет все теги BE, поэтому укажите в нём текущее значение `tag.location` из столбца `Tag` в выводе `SHOW BACKENDS`. Без `tag.location` оператор завершится с ошибкой `Backend must have location type tag`.

Затем отправляйте запросы Stream Load на FE с заголовком `redirect-policy: public`. FE перенаправит запрос на публичную конечную точку, а сервис BE передаст его одному из BE.

```shell
curl --location-trusted -u root:${password} \
    -H "Expect:100-continue" -H "redirect-policy: public" -H "column_separator:," \
    -T data.csv http://192.168.88.62:30080/api/${db}/${table}/_stream_load
```

- Без `redirect-policy` FE перенаправит запрос на публичную конечную точку, только если IP-адрес, по которому клиент подключился к FE, совпадает с IP-адресом этой точки. В примере оба адреса указывают на один и тот же узел. В остальных случаях FE перенаправит запрос на внутреннее имя хоста BE в Kubernetes, и загрузка извне Kubernetes завершится ошибкой.
- У BE, добавленного позже, например при увеличении числа BE, публичная конечная точка появится только после её настройки. Если FE направит запрос на загрузку такому BE, загрузка завершится ошибкой `public endpoint is null, please check be public endpoint config`.
- Другие политики перенаправления и используемые ими адреса BE описаны в разделе [Stream Load в сложных сетевых средах](../../../data-operate/import/load-best-practices/stream-load-in-complex-network.md).

В версиях Doris до 3.1.0 отправляйте запросы Stream Load в обход FE, напрямую на адрес и порт сервиса BE, соответствующие `webserver_port`.

### Arrow Flight SQL {#arrow-flight-sql}

Начиная с Doris 2.1.8 BE может возвращать клиентам Arrow Flight SQL адрес прокси, через который доступны все BE. Если результат запроса находится на другом BE, принявший запрос BE получает результат с него. Добавьте адрес и порт сервиса BE, соответствующие `arrow_flight_sql_port`, в файл `be.conf` в [ConfigMap для BE](install-config-cluster.md#be-customized-startup-configuration) и перезапустите BE.

```text
arrow_flight_sql_port = 8050
public_host = 192.168.88.62
arrow_flight_sql_proxy_port = 30050
```

Затем подключите клиент Arrow Flight SQL к порту Arrow Flight SQL на FE. Например, используйте `grpc://192.168.88.62:30070`, если сервис FE сопоставляет порт 8070 с портом узла 30070. Подробнее см. в разделе [Общий IP-адрес внешнего доступа для нескольких BE](../../../connection-integration/arrow-flight-sql.md#multiple-bes-sharing-the-same-external-access-ip).

### Ограничения {#limitations}

Клиенты, которые читают данные напрямую с BE через порт Thrift (`be_port`, 9060), не могут работать через прокси. Это относится, например, к Spark Doris Connector и Flink Doris Connector при чтении по протоколу Thrift. Каждый запрос должен поступать на тот BE, где хранятся данные. Запускайте такие клиенты внутри Kubernetes или обеспечьте им доступ к каждому BE.
