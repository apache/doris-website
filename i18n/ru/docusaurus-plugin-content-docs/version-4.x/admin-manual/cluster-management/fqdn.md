---
{
    "title": "FQDN",
    "language": "ru",
    "description": "В статье описано, как включить режим FQDN (Fully Qualified Domain Name) в Apache Doris. Рассмотрены настройка нового кластера, миграция существующих кластеров, развёртывание в Kubernetes и смена IP-адресов серверов."
}
---

<!-- Knowledge type: Operational steps / Configuration parameters -->
<!-- Applicable scenarios: Cluster deployment / Node changes / Kubernetes deployment -->

В этой статье описано, как включить режим FQDN (Fully Qualified Domain Name) в кластере Apache Doris. FQDN — это полное доменное имя конкретного компьютера или хоста в Интернете.

После включения режима FQDN узлы Doris обращаются друг к другу только по полным доменным именам. При добавлении узла указывайте его FQDN. Например, для добавления узла BE используйте приведённую ниже команду.

```sql
ALTER SYSTEM ADD BACKEND "be_host:heartbeat_service_port";
```

В режиме FQDN для `be_host` допустимо только полное доменное имя узла BE. Указывать IP-адрес нельзя.

## Сценарии использования {#applicable-scenarios}

<!-- Knowledge type: Architecture decision -->

| Сценарий | Описание | Раздел с инструкциями |
| --- | --- | --- |
| Новый кластер | Включите FQDN при создании кластера, чтобы избежать последующей миграции | [Включение FQDN в новом кластере](#enable-fqdn-on-a-new-cluster) |
| Развёртывание в Kubernetes | После перезапуска Pod его IP-адрес может измениться. Постоянное доменное имя позволяет сохранить доступность сервиса в режиме FQDN. | [Развёртывание Doris в K8s](#deploy-doris-on-k8s) |
| Смена IP-адреса сервера | При смене сетевых интерфейсов или замене машин метаданные Doris менять не требуется | [Смена IP-адреса сервера](#server-ip-change) |
| Миграция существующего кластера | Переведите кластер, который уже работает по IP-адресам, в режим FQDN | [Включение FQDN в существующем кластере](#enable-fqdn-on-an-existing-cluster) |

## Предварительные требования {#prerequisites}

<!-- Knowledge type: Pre-deployment checks -->

Перед включением режима FQDN выполните следующие требования.

- Задайте `enable_fqdn_mode = true` в `fe.conf`.
- На каждой машине кластера должно быть настроено имя хоста.
- Файл `/etc/hosts` на каждой машине кластера должен содержать соответствия между IP-адресами и FQDN всех остальных машин.
- В файле `/etc/hosts` не допускаются повторяющиеся IP-адреса.

## Включение FQDN в новом кластере {#enable-fqdn-on-a-new-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: New cluster deployment -->

Рассмотрим порядок развёртывания кластера с конфигурацией 3 FE + 3 BE.

1. **Подготовка машин.** Подготовьте машины с учётом размера кластера (в этом примере потребуется 6 машин).

2. **Проверка уникальности имён хостов.** Выполните команду `host` на каждой машине и убедитесь, что она возвращает уникальное имя. Допустим, у 6 машин следующие имена хостов — `fe1`, `fe2`, `fe3`, `be1`, `be2` и `be3`.

3. **Настройка `/etc/hosts`.** На всех 6 машинах укажите в `/etc/hosts` фактические IP-адреса для всех 6 FQDN, как показано ниже.

    ```text
    172.22.0.1 fe1
    172.22.0.2 fe2
    172.22.0.3 fe3
    172.22.0.4 be1
    172.22.0.5 be2
    172.22.0.6 be3
    ```

4. **Проверка сети.** На любом узле, например на `fe1`, выполните `ping fe2`. Если имя разрешается в правильный IP-адрес и узел доступен, сеть готова к работе.

5. **Включение режима FQDN.** На каждом узле FE укажите в `fe.conf` приведённую ниже настройку.

    ```text
    enable_fqdn_mode = true
    ```

6. **Развёртывание кластера.** Завершите развёртывание FE и BE по инструкции [Ручное развёртывание](../../install/deploy-manually/integrated-storage-compute-deploy-manually).

7. **Добавление Broker при необходимости.** Разверните Broker на выбранных машинах и выполните приведённую ниже команду.

    ```sql
    ALTER SYSTEM ADD BROKER broker_name "fe1:8000","be1:8000",...;
    ```

## Развёртывание Doris в K8s {#deploy-doris-on-k8s}

<!-- Knowledge type: Architecture decision -->
<!-- Applicable scenarios: Kubernetes deployment -->

В Kubernetes доменное имя Pod сохраняется после неожиданного перезапуска, при котором IP-адрес может измениться. Режим FQDN позволяет Doris использовать постоянное доменное имя, чтобы сервис оставался доступным после перезапуска Pod.

При развёртывании в Kubernetes поддерживается только режим FQDN. Если вы передаёте `fe.conf` через ConfigMap, укажите в нём `enable_fqdn_mode = true`. Для BE, CN и Broker нельзя задавать переменную окружения `HOST_TYPE=IP`. Порядок перевода кластера в Kubernetes из режима IP в режим FQDN описан в разделе [Переход на режим FQDN](../../install/deploy-on-kubernetes/integrated-storage-compute/migrate-to-fqdn.md).

Полный порядок развёртывания Doris в K8s описан в разделе [Развёртывание Doris в K8s](../../install/deploy-on-kubernetes/integrated-storage-compute/install-doris-cluster.md).

## Смена IP-адреса сервера {#server-ip-change}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Node IP change / Network interface switch / Machine replacement -->

Если после развёртывания по инструкции «Включение FQDN в новом кластере» нужно изменить IP-адрес машины, например при смене сетевого интерфейса или замене машины, достаточно обновить файл `/etc/hosts` на каждой машине. Менять метаданные кластера Doris не требуется.

## Включение FQDN в существующем кластере {#enable-fqdn-on-an-existing-cluster}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Migration of existing cluster -->

**Требование к версии.** Текущая версия Doris должна поддерживать приведённый ниже синтаксис.

```sql
ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
```

Если текущая версия не поддерживает этот синтаксис, сначала обновите Doris до версии, в которой он поддерживается.

:::caution
Для выполнения следующих операций в кластере должно быть не менее 3 узлов Follower. При меньшем числе таких узлов кластер не сможет штатно запуститься.
:::

### Включение FQDN на узлах FE {#enable-fqdn-on-fe-nodes}

Выполните следующие операции на узлах Follower и Observer по одному и **в последнюю очередь выполните их на узле Master**.

1. **Остановка узла.** Остановите процесс FE на текущем узле.

2. **Проверка состояния узла.** Выполните `SHOW FRONTENDS` в клиенте MySQL и убедитесь, что статус `Alive` этого узла FE изменился на `false`.

3. **Установка FQDN.** Выполните приведённую ниже команду SQL. После остановки узла Master выполните её на новом узле Master, который кластер выберет автоматически.

    ```sql
    ALTER SYSTEM MODIFY FRONTEND "<fe_ip>:<edit_log_port>" HOSTNAME "<fe_hostname>";
    ```

4. **Изменение конфигурации узла.** В корневом каталоге FE на остановленном узле откройте файл `conf/fe.conf` и добавьте приведённую ниже настройку.

    ```text
    enable_fqdn_mode = true
    ```

    Если после добавления этой настройки узел по-прежнему не запускается штатно, добавьте `enable_fqdn_mode = true` в `fe.conf` на **всех** узлах FE, а затем запустите только что остановленный узел FE.

5. **Запуск узла.** Запустите процесс FE, чтобы узел снова присоединился к кластеру.

### Включение FQDN на узлах BE {#enable-fqdn-on-be-nodes}

Режим FQDN на узле BE можно включить без перезапуска. Выполните приведённую ниже команду через MySQL.

```sql
ALTER SYSTEM MODIFY BACKEND "<backend_ip>:<HeartbeatPort>" HOSTNAME "<be_hostname>";
```

Если номер порта `HeartbeatPort` неизвестен, его можно посмотреть с помощью команды `SHOW BACKENDS`.

## Часто задаваемые вопросы {#faq}

<!-- Knowledge type: Troubleshooting -->

### Вопрос: Можно ли произвольно менять параметр `enable_fqdn_mode`? {#q-can-the-enable_fqdn_mode-configuration-item-be-changed-at-will}

Нет. Чтобы перевести кластер, который уже работает по IP-адресам, в режим FQDN, выполните шаги из раздела [Включение FQDN в существующем кластере](#enable-fqdn-on-an-existing-cluster).

### Вопрос: Можно ли включить FQDN, если в кластере меньше 3 узлов Follower? {#q-can-fqdn-be-enabled-when-there-are-fewer-than-3-follower-nodes}

Нет. Для миграции существующего кластера в нём должно быть не менее 3 узлов Follower. При меньшем числе таких узлов кластер не сможет штатно запуститься.

### Вопрос: Нужно ли менять метаданные Doris после смены IP-адреса сервера? {#q-does-doris-metadata-need-to-be-modified-after-a-server-ip-change}

Нет. Достаточно обновить соответствия между IP-адресами и FQDN в `/etc/hosts` на всех машинах.

### Вопрос: Какое значение указать для `be_host` при добавлении узла? {#q-what-should-be_host-be-set-to-when-adding-a-node}

После включения режима FQDN для `be_host` допустимо только полное доменное имя узла BE. Указывать IP-адрес нельзя.
