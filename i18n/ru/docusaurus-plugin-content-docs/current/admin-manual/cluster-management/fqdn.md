---
{
    "title": "FQDN",
    "language": "ru",
    "description": "Как включить режим FQDN (полное доменное имя) в Apache Doris при настройке нового кластера, миграции существующего кластера и развёртывании в Kubernetes, а также как изменить IP-адрес сервера."
}
---

<!-- Knowledge type: Operational steps / Configuration parameters -->
<!-- Applicable scenarios: Cluster deployment / Node changes / Kubernetes deployment -->

В этой статье описано, как настроить кластер Apache Doris для работы с FQDN (Fully Qualified Domain Name). FQDN — это полное доменное имя конкретного компьютера или хоста в Интернете.

После включения режима FQDN узлы Doris взаимодействуют друг с другом только по FQDN. При добавлении узла указывайте его FQDN. Например, узел BE добавляют следующей командой.

```sql
ALTER SYSTEM ADD BACKEND "be_host:heartbeat_service_port";
```

В режиме FQDN указывайте в `be_host` только FQDN узла BE.

## Сценарии использования {#applicable-scenarios}

<!-- Knowledge type: Architecture decision -->

| Сценарий | Описание | Раздел с инструкциями |
| --- | --- | --- |
| Развёртывание нового кластера | Включите FQDN при создании кластера, чтобы избежать последующей миграции | [Включение FQDN в новом кластере](#enable-fqdn-on-a-new-cluster) |
| Развёртывание в Kubernetes | После перезапуска Pod его IP-адрес может измениться. Доменное имя сохраняется, поэтому FQDN обеспечивает непрерывную работу сервиса. | [Развёртывание Doris в K8s](#deploy-doris-on-k8s) |
| Смена IP-адреса сервера | При переключении на другой сетевой интерфейс или замене машины изменять метаданные Doris не требуется | [Смена IP-адреса сервера](#server-ip-change) |
| Миграция существующего кластера | Переведите кластер, который уже работает с IP-адресами, в режим FQDN | [Включение FQDN в существующем кластере](#enable-fqdn-on-an-existing-cluster) |

## Предварительные требования {#prerequisites}

<!-- Knowledge type: Pre-deployment checks -->

Для включения FQDN должны выполняться следующие условия.

- Установите `enable_fqdn_mode = true` в `fe.conf`.
- На каждой машине кластера должно быть настроено имя хоста.
- В файле `/etc/hosts` на каждой машине кластера должны быть указаны соответствия между IP-адресами и FQDN всех остальных машин.
- В файле `/etc/hosts` IP-адреса должны быть уникальными.

## Включение FQDN в новом кластере {#enable-fqdn-on-a-new-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: New cluster deployment -->

Рассмотрим развёртывание кластера в конфигурации 3 FE + 3 BE.

1. **Подготовьте машины.** Их количество зависит от размера кластера (в этом примере нужно 6 машин).

2. **Проверьте уникальность имён хостов.** Выполните команду `host` на каждой машине и убедитесь, что она возвращает уникальное имя. Допустим, 6 машинам присвоены имена `fe1`, `fe2`, `fe3`, `be1`, `be2` и `be3`.

3. **Настройте `/etc/hosts`.** На всех 6 машинах укажите фактические IP-адреса для всех 6 FQDN в файле `/etc/hosts`.

    ```text
    172.22.0.1 fe1
    172.22.0.2 fe2
    172.22.0.3 fe3
    172.22.0.4 be1
    172.22.0.5 be2
    172.22.0.6 be3
    ```

4. **Проверьте сеть.** На любом узле (например, `fe1`) выполните `ping fe2`. Если имя разрешается в правильный IP-адрес и узел доступен, сеть готова к работе.

5. **Включите режим FQDN.** На каждом узле FE добавьте в `fe.conf` следующую строку.

    ```text
    enable_fqdn_mode = true
    ```

6. **Разверните кластер.** Выполните инструкции из раздела [Развёртывание вручную](../../install/deploy-manually/integrated-storage-compute-deploy-manually), чтобы завершить развёртывание FE и BE.

7. **При необходимости добавьте Broker.** Разверните Broker на выбранных машинах и выполните следующую команду.

    ```sql
    ALTER SYSTEM ADD BROKER broker_name "fe1:8000","be1:8000",...;
    ```

## Развёртывание Doris в K8s {#deploy-doris-on-k8s}

<!-- Knowledge type: Architecture decision -->
<!-- Applicable scenarios: Kubernetes deployment -->

В Kubernetes IP-адрес Pod после неожиданного перезапуска может измениться. Доменное имя Pod сохраняется, поэтому в режиме FQDN сервис Doris остаётся доступным после перезапуска Pod.

В Kubernetes поддерживается только режим FQDN. Если вы передаёте `fe.conf` через ConfigMap, укажите в этом файле `enable_fqdn_mode = true`. Для BE, CN и Broker нельзя задавать переменную окружения `HOST_TYPE=IP`. Порядок перевода кластера в Kubernetes из режима IP в режим FQDN описан в разделе [Переход в режим FQDN](../../install/deploy-on-kubernetes/integrated-storage-compute/migrate-to-fqdn.md).

Полный порядок развёртывания Doris в K8s описан в разделе [Развёртывание Doris в K8s](../../install/deploy-on-kubernetes/integrated-storage-compute/install-doris-cluster.md).

## Смена IP-адреса сервера {#server-ip-change}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Node IP change / Network interface switch / Machine replacement -->

Если после развёртывания по инструкции из раздела «Включение FQDN в новом кластере» нужно сменить IP-адрес машины (например, при переключении на другой сетевой интерфейс или замене машины), достаточно обновить файл `/etc/hosts` на каждой машине. Изменять метаданные кластера Doris не требуется.

## Включение FQDN в существующем кластере {#enable-fqdn-on-an-existing-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Migration of existing cluster -->

**Требование к версии.** Текущая версия Doris должна поддерживать следующий синтаксис.

```sql
ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
```

Если текущая версия его не поддерживает, сначала обновите Doris до версии с поддержкой этого синтаксиса.

:::caution
Для выполнения следующих операций в кластере должно быть не менее 3 узлов Follower. Иначе кластер не сможет запуститься в штатном режиме.
:::

### Включение FQDN на узлах FE {#enable-fqdn-on-fe-nodes}

Выполняйте следующие действия по очереди на каждом узле Follower и Observer. **Узел Master обработайте последним.**

1. **Остановите узел.** Остановите текущий процесс FE.

2. **Проверьте состояние узла.** В клиенте MySQL выполните `SHOW FRONTENDS` и убедитесь, что значение `Alive` для этого узла FE сменилось на `false`.

3. **Задайте FQDN.** Выполните следующую команду SQL. После остановки узла Master кластер автоматически выбирает новый Master. В этом случае выполните команду на новом Master.

    ```sql
    ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
    ```

4. **Измените конфигурацию узла.** В корневом каталоге FE на остановленном узле откройте файл `conf/fe.conf` и добавьте следующую строку.

    ```text
    enable_fqdn_mode = true
    ```

    Если после добавления этой настройки узел по-прежнему не запускается в штатном режиме, добавьте `enable_fqdn_mode = true` в `fe.conf` на **всех** узлах FE, затем запустите только что остановленный узел FE.

5. **Запустите узел.** Запустите процесс FE, чтобы узел снова присоединился к кластеру.

### Включение FQDN на узлах BE {#enable-fqdn-on-be-nodes}

Для включения FQDN на узле BE перезапуск не требуется. Выполните следующую команду через MySQL.

```sql
ALTER SYSTEM MODIFY BACKEND "<backend_ip>:<HeartbeatPort>" HOSTNAME "<be_hostname>";
```

Чтобы узнать номер порта `HeartbeatPort`, выполните команду `SHOW BACKENDS`.

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->

### Вопрос: Можно ли менять параметр `enable_fqdn_mode` произвольно? {#q-can-the-enable_fqdn_mode-configuration-item-be-changed-at-will}

Нет. Чтобы перевести кластер, который уже работает с IP-адресами, в режим FQDN, выполните действия из раздела [Включение FQDN в существующем кластере](#enable-fqdn-on-an-existing-cluster).

### Вопрос: Можно ли включить FQDN, если в кластере меньше 3 узлов Follower? {#q-can-fqdn-be-enabled-when-there-are-fewer-than-3-follower-nodes}

Нет. Для миграции существующего кластера в нём должно быть не менее 3 узлов Follower. Иначе кластер не сможет запуститься в штатном режиме.

### Вопрос: Нужно ли менять метаданные Doris после смены IP-адреса сервера? {#q-does-doris-metadata-need-to-be-modified-after-a-server-ip-change}

Нет. Достаточно обновить соответствия между IP-адресами и FQDN в `/etc/hosts` на всех машинах.

### Вопрос: Какое значение указать для `be_host` при добавлении узла? {#q-what-should-be_host-be-set-to-when-adding-a-node}

После включения режима FQDN указывайте в `be_host` только FQDN узла BE.
