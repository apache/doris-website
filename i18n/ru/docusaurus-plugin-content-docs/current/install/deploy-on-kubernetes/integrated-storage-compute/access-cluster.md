---
{
    "title": "04 Доступ к кластеру Doris",
    "language": "ru",
    "description": "Как подключиться к кластеру Doris с совмещением хранения и вычислений в Kubernetes в режимах ClusterIP, NodePort и LoadBalancer. В статье описаны подключение из пода FE, проброс порта через kubectl port-forward, различия между портами узлов и балансировщика нагрузки, а также настройка доступа для StreamLoad.",
    "keywords": ["доступ к кластеру Doris", "клиент MySQL", "ClusterIP", "NodePort", "LoadBalancer", "port-forward", "StreamLoad", "Service", "K8s"]
}
---

Doris Operator создаёт в Kubernetes сервисы для FE и BE. Доступ к сервису можно настроить в одном из трёх режимов — `ClusterIP`, `NodePort` или `LoadBalancer`. Далее на примере кластера `doriscluster-sample` в пространстве имён `doris`, созданного по инструкции [Развёртывание кластера Doris](install-doris-cluster.md), показано, как подключиться в каждом из этих режимов.

После первого развёртывания у пользователя `root` нет пароля. Прежде чем открывать доступ к Doris извне кластера Kubernetes, [задайте пароль пользователя root](install-config-cluster.md#set-the-root-user-password-after-cluster-deployment).

## Режим ClusterIP {#clusterip-mode}

По умолчанию Doris в Kubernetes использует [режим доступа ClusterIP](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip). В этом режиме сервис получает внутренний адрес, доступный только из кластера Kubernetes.

### Шаг 1. Просмотрите список сервисов {#step-1-get-the-service}

После развёртывания кластера выполните следующую команду, чтобы просмотреть список сервисов, созданных Doris Operator.

```shell
kubectl -n doris get svc
```

Пример вывода команды.

```text
NAME                              TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                               AGE
doris-operator-service            ClusterIP   10.96.125.220   <none>        443/TCP                               37m
doriscluster-sample-be-internal   ClusterIP   None            <none>        9050/TCP                              116s
doriscluster-sample-be-service    ClusterIP   10.96.154.191   <none>        9060/TCP,8040/TCP,9050/TCP,8060/TCP   116s
doriscluster-sample-fe-internal   ClusterIP   None            <none>        9030/TCP                              3m9s
doriscluster-sample-fe-service    ClusterIP   10.96.181.183   <none>        8030/TCP,9020/TCP,9030/TCP,9010/TCP   3m9s
```

Для FE и BE создаются сервисы двух видов.

- Сервисы с суффиксом `-internal` предназначены исключительно для внутреннего взаимодействия компонентов Doris, например для обмена сигналами проверки доступности и передачи данных.
- Сервисы с суффиксом `-service` используются для доступа к кластеру. Сервис `doris-operator-service` относится к Doris Operator и не входит в состав кластера Doris.

### Шаг 2. Подключитесь к Doris {#step-2-access-doris}

Выберите способ доступа в зависимости от того, где запущен клиент.

| Где запущен клиент | Способ доступа |
| --- | --- |
| Администратор выполняет разовые команды SQL | Запустите в поде FE клиент MySQL, который входит в образ FE |
| Приложение в кластере Kubernetes | Используйте DNS-имя сервиса FE |
| Локальный компьютер с установленным клиентом MySQL | Пробросьте порт FE на локальный компьютер с помощью `kubectl port-forward` |

**Подключение из пода FE**

Клиент MySQL уже входит в образ FE. Дополнительный образ с клиентом не требуется.

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

**Доступ из приложений в кластере**

Приложения в кластере Kubernetes подключаются к Doris по указанному ниже адресу. Приложения в том же пространстве имён могут использовать короткий адрес `doriscluster-sample-fe-service:9030`.

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

**Доступ с локального компьютера через port-forward**

На локальном компьютере выполните следующую команду, чтобы пробросить на него порт 9030 компонента FE. Команда продолжит работать после запуска, поэтому оставьте терминал открытым.

```shell
kubectl -n doris port-forward svc/doriscluster-sample-fe-service 9030:9030
```

В другом терминале подключитесь с помощью локального клиента MySQL.

```shell
mysql -h 127.0.0.1 -P 9030 -uroot
```

`port-forward` подходит для временной отладки. Соединение проходит через сервер API Kubernetes, поэтому этот способ не подходит для постоянного доступа из приложений.

## Режим NodePort {#nodeport-mode}

После [настройки режима доступа NodePort](install-config-cluster.md#nodeport) в ресурсе `DorisCluster` выполните следующие действия, чтобы подключиться к FE по протоколу MySQL.

### Шаг 1. Просмотрите список сервисов {#step-1-get-the-service-1}

```shell
kubectl -n doris get svc
```

Пример вывода команды.

```text
NAME                              TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP   None             <none>        9030/TCP                                                      2d
doriscluster-sample-fe-service    NodePort    10.152.183.58    <none>        8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP   None             <none>        9050/TCP                                                      2d
doriscluster-sample-be-service    NodePort    10.152.183.244   <none>        9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

В столбце `PORT(S)` запись `9030:31545/TCP` означает, что порт сервиса 9030 сопоставлен с портом узла 31545.

### Шаг 2. Подключитесь к Doris {#step-2-access-doris-1}

Для доступа к кластеру Doris также нужен IP-адрес одного из узлов кластера.

```shell
kubectl get nodes -o wide
```

Пример вывода команды.

```text
NAME   STATUS   ROLES           AGE   VERSION   INTERNAL-IP     EXTERNAL-IP   OS-IMAGE          KERNEL-VERSION          CONTAINER-RUNTIME
r60    Ready    control-plane   14d   v1.28.2   192.168.88.60   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r61    Ready    <none>          14d   v1.28.2   192.168.88.61   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r62    Ready    <none>          14d   v1.28.2   192.168.88.62   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r63    Ready    <none>          14d   v1.28.2   192.168.88.63   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
```

В режиме NodePort к Doris можно подключиться по IP-адресу любого узла и порту узла. В следующем примере для подключения используются IP-адрес узла 192.168.88.62 и порт узла 31545, сопоставленный с портом запросов Doris.

```shell
mysql -h 192.168.88.62 -P 31545 -uroot
```

Клиенту должен быть доступен IP-адрес узла. Если кластер kind запущен в Docker Desktop или аналогичной среде, IP-адрес узла обычно недоступен с хостовой машины. В этом случае используйте `port-forward`.

## Режим LoadBalancer {#loadbalancer-mode}

В публичном облаке после [настройки режима доступа LoadBalancer](install-config-cluster.md#loadbalancer) в ресурсе `DorisCluster` выполните следующие действия, чтобы подключиться к FE по протоколу MySQL.

### Шаг 1. Просмотрите список сервисов {#step-1-get-the-service-2}

```shell
kubectl -n doris get svc
```

Пример вывода команды.

```text
NAME                              TYPE           CLUSTER-IP       EXTERNAL-IP                                                                     PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP      None             <none>                                                                          9030/TCP                                                      2d
doriscluster-sample-fe-service    LoadBalancer   10.152.183.58    ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com         8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP      None             <none>                                                                          9050/TCP                                                      2d
doriscluster-sample-be-service    LoadBalancer   10.152.183.244   ac4828493dgrftb884g67wg4tb68gyut-1137823345.us-east-1.elb.amazonaws.com         9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

В столбце `EXTERNAL-IP` указан адрес, назначенный балансировщиком нагрузки. В столбце `PORT(S)` запись `9030:31545/TCP` означает, что балансировщик принимает подключения на порту сервиса 9030, а 31545 — порт узла, выделенный одновременно с портом сервиса.

Если в столбце `EXTERNAL-IP` по-прежнему указано `<pending>`, балансировщик нагрузки ещё не создан. Чтобы просмотреть события Kubernetes, выполните следующую команду.

```shell
kubectl -n doris describe svc doriscluster-sample-fe-service
```

Если в кластере нет контроллера балансировщика нагрузки, например в самостоятельно управляемом кластере или локальном кластере kind, список событий будет пустым, а в столбце `EXTERNAL-IP` сохранится значение `<pending>`. В этом случае используйте режим NodePort.

### Шаг 2. Подключитесь к Doris {#step-2-access-doris-2}

Для подключения к балансировщику используйте `EXTERNAL-IP` и порт сервиса 9030. Порт 31545 предназначен для доступа через узел.

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

## Использование StreamLoad для доступа к Doris, развёрнутому в Kubernetes {#using-streamload-to-access-doris-deployed-on-kubernetes}

Doris поддерживает загрузку данных через StreamLoad. Если клиент и кластер Doris находятся в одной локальной сети, клиент может отправить запрос напрямую на адрес FE. Сервис FE принимает запрос и возвращает код ответа HTTP 307 и доступный адрес BE, по которому клиент должен повторить запрос на загрузку данных. Компоненты кластера Doris, развёрнутого в Kubernetes, взаимодействуют по адресам, доступным только внутри кластера Kubernetes. Если для StreamLoad указан доступный клиенту адрес FE, то при перенаправлении FE возвращает внутренний адрес BE. Поэтому при попытке загрузить данные с клиента за пределами кластера Kubernetes возникает ошибка.

Если клиент за пределами Kubernetes использует StreamLoad для загрузки данных в кластер Doris, развёрнутый в Kubernetes, укажите доступный извне адрес BE для запросов на загрузку.

### Настройка внешнего доступа к сервису BE {#configure-the-be-service-to-be-externally-accessible}

Настройте `Service` для BE по инструкциям для [NodePort](install-config-cluster.md#nodeport) или [LoadBalancer](install-config-cluster.md#loadbalancer), чтобы он был доступен извне кластера Kubernetes. Затем обновите ресурс `DorisCluster`.

### Настройка прокси-адреса BE {#configure-the-be-proxy-address}

Следуя инструкциям для [режима NodePort](#nodeport-mode) или [режима LoadBalancer](#loadbalancer-mode), определите доступный извне адрес BE и порт, соответствующий параметру BE `webserver_port` (по умолчанию 8040). В режиме NodePort используйте IP-адрес и порт узла. В режиме LoadBalancer используйте `EXTERNAL-IP` и порт 8040. Укажите полученные адрес и порт в настройках StreamLoad в качестве адреса для запросов на загрузку данных.
