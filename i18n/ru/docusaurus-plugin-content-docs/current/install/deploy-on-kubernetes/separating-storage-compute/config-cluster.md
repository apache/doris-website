---
{
    "title": "Настройка аутентификации",
    "language": "ru",
    "description": "Подробное описание двух способов настройки на уровне кластера с разделением хранения и вычислений (через переменные окружения и Secret), полный порядок действий для трёх сценариев настройки паролей и настройка аутентификации Kerberos.",
    "keywords": ["Doris", "Разделение хранения и вычислений", "Kubernetes", "Имя пользователя и пароль", "Secret", "Kerberos", "Аутентификация", "Node_priv"]
}
---

## Что вы узнаете из этой главы {#what-you-will-learn-in-this-chapter}

- Какой механизм аутентификации нужен Doris Operator для управления узлами кластера
- Как настроить учётные данные для управления через переменные окружения или Secret
- Как правильно настроить имена пользователей и пароли на трёх этапах — до, во время и после развёртывания
- Как настроить аутентификацию Kerberos для кластера с разделением хранения и вычислений

## Принципы настройки и выбор сценария {#configuration-principles-and-scenario-selection}

### Зачем настраивать учётные данные для управления {#why-management-credentials-need-to-be-configured}

Для управления узлами Doris требуется подключиться к работающему узлу FE по протоколу MySQL, указав имя пользователя и пароль. В Doris реализован [механизм управления привилегиями, аналогичный RBAC](../../../admin-manual/auth/authentication-and-authorization). Для управления узлами пользователю нужна привилегия [Node_priv](../../../admin-manual/auth/authentication-and-authorization#types-of-permissions).

По умолчанию Doris Operator развёртывает кластер, заданный ресурсом DorisDisaggregatedCluster, и управляет им от имени пользователя root со всеми привилегиями и без пароля. После установки пароля для root явно укажите в ресурсе DorisDisaggregatedCluster имя пользователя с привилегией Node_priv и его пароль, чтобы Doris Operator мог автоматически управлять кластером.

### Сравнение трёх сценариев настройки паролей {#comparison-of-the-three-password-configuration-scenarios}

В зависимости от состояния кластера и требований к управлению доступны три сценария настройки. Выберите подходящий сценарий по таблице.

| Сценарий | Когда использовать | Сложность выполнения | Требуется ли шифрование с помощью кода |
|------|---------|-----------|-----------------|
| Сценарий 1. Задать начальный пароль root при развёртывании | Первое развёртывание кластера | Средняя | Да (двухэтапное шифрование SHA-1) |
| Сценарий 2. Автоматически создать пользователя для управления, отличного от root, при развёртывании (рекомендуется) | Первое развёртывание кластера | Низкая | Нет |
| Сценарий 3. Задать пароль root после развёртывания | Кластер уже работает | Высокая | Нет |

### Общие принципы настройки {#general-configuration-principles}

При настройке паролей учитывайте следующие правила независимо от выбранного сценария.

- **Пароли существующих пользователей меняются только вручную.** Operator ни при каких условиях не меняет автоматически пароли существующих пользователей, например root и admin. Задавайте и меняйте их самостоятельно.
- **Использовать admin для управления кластером не рекомендуется.** Обычно учётную запись admin с максимальными привилегиями используют для чтения и записи в базе данных. Эксплуатация и обслуживание кластера выходят за рамки этого назначения. У admin отсутствуют отдельные привилегии, необходимые для некоторых функций Operator.
- **Для управления от имени пользователя, отличного от root, следует выделить отдельную учётную запись.** Такую учётную запись рекомендуется использовать только для одной задачи. Иначе Operator может не получить изменённый пароль или учётная запись может потерять привилегии, что приведёт к сбоям при эксплуатации и обслуживании кластера.

### Два способа передачи учётных данных {#two-credential-delivery-methods}

Ресурс DorisDisaggregatedCluster поддерживает два способа настройки учётных данных. В каждом сценарии можно выбрать один из них.

| Способ настройки | Поле | Как это работает |
|---------|---------|---------|
| Переменные окружения | `.spec.adminUser` | Operator автоматически передаёт имя пользователя и пароль в переменных окружения контейнера. Вспомогательная служба в контейнере считывает эти переменные |
| [Secret](https://kubernetes.io/docs/concepts/configuration/secret/) | `.spec.authSecret` | Operator монтирует Secret для базовой аутентификации в виде файла по заданному пути в контейнере. Вспомогательная служба в контейнере разбирает содержимое файла |

## Сценарий 1. Задать начальный пароль пользователя root при развёртывании {#scenario-1-initialize-the-root-user-password-during-deployment}

При первом развёртывании кластера можно использовать root для управления и заранее задать для него начальный пароль. Doris позволяет указать пароль пользователя root в зашифрованном виде в `fe.conf`. Тогда пароль root будет задан при первом развёртывании Doris, и Doris Operator сможет автоматически управлять узлами кластера.

Порядок настройки

1. Сгенерируйте зашифрованный пароль root
2. Укажите зашифрованный пароль в `fe.conf`
3. Настройте учётные данные для управления в DorisDisaggregatedCluster (через переменные окружения или Secret)

### Шаг 1. Сгенерируйте зашифрованный пароль root {#step-1-generate-the-encrypted-root-password}

Doris позволяет указать пароль пользователя root в зашифрованном виде в [файле конфигурации FE](../../../admin-manual/config/fe-config#initial_root_password). Используется двухэтапное шифрование SHA-1. Ниже приведены примеры реализации.

**Реализация на Java**

```java
import org.apache.commons.codec.digest.DigestUtils;

public static void main(String[] args) {
    // the original password
    String a = "123456";
    String b = DigestUtils.sha1Hex(DigestUtils.sha1(a.getBytes())).toUpperCase();
    // output the 2 stage encrypted password.
    System.out.println("*" + b);
}
```

**Реализация на Golang**

```go
import (
    "crypto/sha1"
    "encoding/hex"
    "fmt"
    "strings"
)

func main() {
    // original password
    plan := "123456"
    // the first stage encryption.
    h := sha1.New()
    h.Write([]byte(plan))
    eb := h.Sum(nil)

    // the two stage encryption.
    h.Reset()
    h.Write(eb)
    teb := h.Sum(nil)
    dst := hex.EncodeToString(teb)
    tes := strings.ToUpper(fmt.Sprintf("%s", dst))
    // output the 2 stage encrypted password.
    fmt.Println("*" + tes)
}
```

### Шаг 2. Укажите зашифрованный пароль в fe.conf {#step-2-configure-the-encrypted-password-in-feconf}

Добавьте зашифрованный пароль, полученный на предыдущем шаге, в `fe.conf`, соблюдая требования к формату файла. Следуйте инструкциям в разделе [Настройка параметров запуска FE](config-fe#custom-startup-configuration), чтобы передать файл конфигурации в кластер Kubernetes как `ConfigMap`.

### Шаг 3. Настройте учётные данные для управления в DorisDisaggregatedCluster {#step-3-configure-management-credentials-in-dorisdisaggregatedcluster}

Если начальный пароль root задан в файле конфигурации, он вступает в силу сразу после запуска первого узла Doris FE. Для добавления последующих узлов в кластер Doris Operator использует имя пользователя root и его пароль. Укажите эти учётные данные в развёртываемом ресурсе DorisDisaggregatedCluster, чтобы Doris Operator мог управлять узлами кластера.

Выберите один из двух способов настройки.

#### Способ A. Настройка через переменные окружения {#method-a-environment-variable-configuration}

Укажите имя пользователя root и его пароль в полях `.spec.adminUser.name` и `.spec.adminUser.password` ресурса DorisDisaggregatedCluster. Doris Operator автоматически передаёт эти значения в переменных окружения контейнера. Вспомогательная служба в контейнере использует эти переменные, чтобы добавлять узлы в кластер. Используйте следующий формат конфигурации.

```yaml
spec:
    adminUser:
        name: root
        password: ${password}
```

Здесь `${password}` — пароль root в открытом виде.

#### Способ B. Настройка через Secret {#method-b-secret-configuration}

Doris Operator позволяет указать имя пользователя и пароль для управления узлами через [Secret для базовой аутентификации](https://kubernetes.io/docs/concepts/configuration/secret/#basic-authentication-secret). Doris Operator автоматически монтирует Secret в виде файла по заданному пути в контейнере. Вспомогательная служба в контейнере извлекает из файла имя пользователя и пароль и использует их для автоматического добавления узлов в кластер. В разделе stringData объекта Secret для базовой аутентификации указываются только два поля — username и password.

**Шаг 1. Создайте и разверните Secret**

Задайте конфигурацию Secret для базовой аутентификации в следующем формате.

```yaml
stringData:
    username: root
    password: ${password}
```

Здесь `${password}` — заданный для root пароль в открытом виде.

Выполните следующую команду, чтобы развернуть Secret в кластере Kubernetes.

```shell
kubectl -n ${namespace} apply -f ${secretFileName}.yaml
```

| Параметр | Описание |
|------|------|
| `${namespace}` | Пространство имён, в котором нужно развернуть ресурс DorisDisaggregatedCluster |
| `${secretFileName}` | Имя файла развёртываемого Secret |

**Шаг 2. Укажите Secret в DorisDisaggregatedCluster**

Укажите нужный Secret в развёртываемом ресурсе DorisDisaggregatedCluster по следующему примеру.

```yaml
spec:
    authSecret: ${secretName}
```

Здесь `${secretName}` — имя объекта Secret, содержащего имя пользователя root и его пароль.

## Сценарий 2. Автоматически создать пользователя для управления, отличного от root, при развёртывании (рекомендуется) {#scenario-2-automatically-create-a-non-root-management-user-during-deployment-recommended}

При первом развёртывании кластера можно поручить Operator автоматически создать отдельного пользователя для управления кластером, отличного от root. Если при первом развёртывании начальный пароль root не задан, через переменные окружения или Secret можно указать имя пользователя, отличного от root, и его пароль для входа. Вспомогательная служба в контейнере Doris автоматически создаёт пользователя в Doris, задаёт ему пароль и предоставляет привилегию Node_priv. Затем Doris Operator использует имя и пароль автоматически созданного пользователя для управления узлами кластера.

Выберите один из двух способов настройки.

### Способ A. Настройка через переменные окружения {#method-a-environment-variable-configuration-1}

Задайте конфигурацию развёртываемого ресурса DorisDisaggregatedCluster в следующем формате.

```yaml
spec:
    adminUser:
        name: ${DB_ADMIN_USER}
        password: ${DB_ADMIN_PASSWD}
```

| Параметр | Описание |
|------|------|
| `${DB_ADMIN_USER}` | Имя пользователя, которого нужно создать с привилегиями для управления |
| `${DB_ADMIN_PASSWD}` | Пароль нового пользователя |

### Способ B. Настройка через Secret {#method-b-secret-configuration-1}

**Шаг 1. Создайте и разверните Secret**

Задайте конфигурацию Secret для базовой аутентификации в следующем формате.

```yaml
stringData:
    username: ${DB_ADMIN_USER}
    password: ${DB_ADMIN_PASSWD}
```

| Параметр | Описание |
|------|------|
| `${DB_ADMIN_USER}` | Имя нового пользователя |
| `${DB_ADMIN_PASSWD}` | Пароль, заданный для нового пользователя |

Выполните следующую команду, чтобы развернуть Secret в кластере Kubernetes.

```shell
kubectl -n ${namespace} apply -f ${secretFileName}.yaml
```

| Параметр | Описание |
|------|------|
| `${namespace}` | Пространство имён, в котором развёртывается ресурс DorisDisaggregatedCluster |
| `${secretFileName}` | Имя файла развёртываемого Secret |

**Шаг 2. Укажите Secret в DorisDisaggregatedCluster**

Укажите нужный Secret в ресурсе DorisDisaggregatedCluster по следующему примеру.

```yaml
spec:
    authSecret: ${secretName}
```

Здесь `${secretName}` — имя развёрнутого объекта Secret для базовой аутентификации.

:::tip Совет
После развёртывания задайте пароль root. Doris Operator перейдёт на имя и пароль нового пользователя для управления узлами кластера. Сохраните учётную запись нового пользователя.
:::

## Сценарий 3. Задать пароль пользователя root после развёртывания кластера {#scenario-3-set-the-root-user-password-after-the-cluster-is-deployed}

Если после развёртывания кластера Doris пароль пользователя root не задан, настройте учётную запись с привилегией [Node_priv](../../../admin-manual/auth/authentication-and-authorization#types-of-permissions), чтобы Doris Operator мог автоматически управлять узлами кластера. Для этой задачи рекомендуется использовать пользователя, отличного от root. В разделе [Создание пользователей и предоставление привилегий](../../../sql-manual/sql-statements/account-management/CREATE-USER) описано, как создать пользователя и предоставить ему привилегию Node_priv. После создания пользователя передайте его имя и пароль для управления кластером через переменные окружения или Secret, настроив соответствующие поля ресурса DorisDisaggregatedCluster.

Порядок настройки

1. По протоколу MySQL создайте пользователя с привилегией Node_priv
2. Предоставьте новому пользователю привилегию Node_priv
3. Настройте учётные данные для управления в DorisDisaggregatedCluster (через переменные окружения или Secret)

### Шаг 1. Создайте пользователя с привилегией Node_priv {#step-1-create-a-user-with-the-node_priv-privilege}

Подключитесь к базе данных по протоколу MySQL и выполните следующую команду, чтобы создать пользователя и задать пароль.

```shell
CREATE USER '${DB_ADMIN_USER}' IDENTIFIED BY '${DB_ADMIN_PASSWD}';
```

| Параметр | Описание |
|------|------|
| `${DB_ADMIN_USER}` | Имя создаваемого пользователя |
| `${DB_ADMIN_PASSWD}` | Пароль, который нужно задать |

### Шаг 2. Предоставьте новому пользователю привилегию Node_priv {#step-2-grant-the-node_priv-privilege-to-the-new-user}

Подключившись к базе данных по протоколу MySQL, выполните следующую команду, чтобы предоставить новому пользователю привилегию Node_priv.

```shell
GRANT NODE_PRIV ON *.*.* TO ${DB_ADMIN_USER};
```

Здесь `${DB_ADMIN_USER}` — имя только что созданного пользователя.

Подробнее о создании пользователей, настройке паролей и предоставлении привилегий см. в официальной документации по [CREATE-USER](../../../sql-manual/sql-statements/account-management/CREATE-USER).

### Шаг 3. Настройте учётные данные для управления в DorisDisaggregatedCluster {#step-3-configure-management-credentials-in-dorisdisaggregatedcluster-1}

Выберите один из двух способов настройки.

#### Способ A. Настройка через переменные окружения {#method-a-environment-variable-configuration-2}

Укажите имя и пароль созданного пользователя в ресурсе DorisDisaggregatedCluster в следующем формате.

```yaml
spec:
    adminUser:
        name: ${DB_ADMIN_USER}
        password: ${DB_ADMIN_PASSWD}
```

| Параметр | Описание |
|------|------|
| `${DB_ADMIN_USER}` | Имя только что созданного пользователя |
| `${DB_ADMIN_PASSWD}` | Пароль, заданный для только что созданного пользователя |

#### Способ B. Настройка через Secret {#method-b-secret-configuration-2}

**Шаг 1. Создайте и разверните Secret**

Создайте Secret для базовой аутентификации в следующем формате.

```yaml
stringData:
    username: ${DB_ADMIN_USER}
    password: ${DB_ADMIN_PASSWD}
```

| Параметр | Описание |
|------|------|
| `${DB_ADMIN_USER}` | Имя только что созданного пользователя |
| `${DB_ADMIN_PASSWD}` | Пароль, заданный для только что созданного пользователя |

Выполните следующую команду, чтобы развернуть Secret в кластере Kubernetes.

```shell
kubectl -n ${namespace} apply -f ${secretFileName}.yaml
```

| Параметр | Описание |
|------|------|
| `${namespace}` | Пространство имён, в котором развёртывается ресурс DorisDisaggregatedCluster |
| `${secretFileName}` | Имя файла развёртываемого Secret |

**Шаг 2. Укажите Secret в DorisDisaggregatedCluster**

Укажите нужный Secret в ресурсе DorisDisaggregatedCluster по следующему примеру.

```yaml
spec:
    authSecret: ${secretName}
```

Здесь `${secretName}` — имя развёрнутого объекта Secret для базовой аутентификации.

:::tip Совет
Если после развёртывания задать пароль root и настроить имя и пароль нового пользователя с привилегиями для управления узлами, произойдёт один поэтапный перезапуск существующих сервисов.
:::

## Монтирование файлов для аутентификации Kerberos {#mounting-kerberos-authentication-files}

В этом разделе описано, как смонтировать файлы для аутентификации Kerberos в кластере Doris с разделением хранения и вычислений в среде Kubernetes. После настройки файл конфигурации `krb5.conf` и файл ключей `keytab`, необходимые для аутентификации Kerberos, монтируются в контейнер Doris. Эти файлы можно использовать, например, в [Hive Catalog](../../../lakehouse/catalogs/hive-catalog), чтобы Doris мог подключаться к Hive или другим внешним источникам данных, в которых включена аутентификация Kerberos.

:::caution Примечание
Эта настройка касается только подключений из кластера Doris. После монтирования Doris может использовать эти файлы Kerberos для доступа к внешним источникам данных, например HDFS.
:::

### Предварительные требования {#prerequisites}

- Doris Operator 25.5.1 или более поздней версии
- Кластер Doris с разделением хранения и вычислений версии 2.1.10 или 3.0.6 либо более поздней версии

### Необходимые файлы {#required-files}

| Файл | Описание |
|------|------|
| [krb5.conf](https://web.mit.edu/kerberos/krb5-1.12/doc/admin/conf_files/krb5_conf.html) | Файл конфигурации Kerberos |
| [файл keytab](https://web.mit.edu/Kerberos/krb5-1.16/doc/basic/keytab_def.html) | Файл, содержащий принципал Kerberos и ключи шифрования |

### Шаг 1. Создайте ConfigMap для хранения krb5.conf {#step-1-create-a-configmap-to-store-krb5conf}

```shell
kubectl create -n ${namespace} configmap ${name} --from-file=krb5.conf
```

| Параметр | Описание |
|------|------|
| `${namespace}` | Пространство имён, в котором развёрнут ресурс `DorisDisaggregatedCluster` |
| `${name}` | Имя объекта ConfigMap |

### Шаг 2. Создайте Secret для хранения файла keytab {#step-2-create-a-secret-to-store-the-keytab-file}

```shell
kubectl create -n ${namespace} secret generic ${name} --from-file=${xxx.keytab}
```

| Параметр | Описание |
|------|------|
| `${namespace}` | Пространство имён, в котором развёрнут ресурс `DorisDisaggregatedCluster` |
| `${name}` | Имя объекта Secret |
| `${xxx.keytab}` | Имя файла keytab |

:::tip Совет
Если нужно смонтировать несколько файлов `keytab`, воспользуйтесь [документацией команды kubectl create secret](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_secret/), чтобы поместить несколько файлов `keytab` в один Secret.
:::

### Шаг 3. Укажите параметры Kerberos в DorisDisaggregatedCluster {#step-3-configure-kerberos-information-in-dorisdisaggregatedcluster}

```yaml
spec:
    kerberosInfo:
        krb5ConfigMap: ${krb5ConfigMapName}
        keytabSecretName: ${keytabSecretName}
        keytabPath: ${keytabPath}
```

| Параметр | Описание |
|------|------|
| `${krb5ConfigMapName}` | Имя объекта ConfigMap, содержащего файл `krb5.conf` |
| `${keytabSecretName}` | Имя объекта Secret, содержащего файл keytab |
| `${keytabPath}` | Путь монтирования файла keytab внутри контейнера |

### Шаг 4. Используйте аутентификацию Kerberos в Hive Catalog {#step-4-use-kerberos-authentication-in-hive-catalog}

После настройки Kerberos можно включить аутентификацию Kerberos при создании Hive Catalog. Конкретные параметры приведены в [документации по настройке Hive Catalog](../../../lakehouse/catalogs/hive-catalog#configuring-catalog).
