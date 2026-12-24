---
{
    "title": "02 配置 Doris 集群",
    "language": "zh-CN",
    "description": "DorisCluster 资源配置指南：镜像设置、副本数规划、计算资源分配、持久化存储配置、ConfigMap 定制、Service 访问模式及用户名密码管理。",
    "keywords": ["DorisCluster", "资源配置", "副本数", "ConfigMap", "持久化存储", "NodePort", "LoadBalancer", "ClusterIP", "访问配置", "存算一体"]
}
---

## 集群规划

[部署 Doris 集群](install-doris-cluster.md#prepare-doriscluster)中的样例是 1 FE + 1 BE 的功能测试规格。本页介绍如何按需调整镜像、副本数、计算资源、启动配置、持久化存储、访问方式和管理用户。以下配置片段都需要合并到同一个 `DorisCluster` 资源文件中，再执行 `kubectl -n doris apply -f doriscluster-sample.yaml` 使其生效。

### Image 设置

Doris Operator 与 Doris 版本相互解耦，Doris Operator 支持 2.0  以上 的 Doris 版本部署。

**FE Image 设置**  

如需指定 FE 的镜像，可按以下方式进行配置：  

```yaml
spec:
  feSpec:
    image: ${image}
```

将 `${image}` 替换想要部署的 image 名称后，将配置更新到需要部署的 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中。Doris 官方提供的 [FE Image](https://hub.docker.com/r/apache/doris/tags?name=fe) 可供使用。

**BE Image 设置**  

如需指定 BE 的镜像，可按以下方式进行配置：

```yaml
spec:
  beSpec:
    image: ${image}
```

将 `${image}` 替换想要部署的 image 名称后，将配置更新到需要部署的 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中。Doris 官方提供的 [BE Image](https://hub.docker.com/r/apache/doris/tags?name=be) 可供使用。

### 副本数设定

**FE 副本数修改**

例如将 FE 副本数设置为 3，可按以下方式进行配置：

```yaml
spec:
  feSpec:
    replicas: 3
```

将配置更新到需要部署的 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中。

**BE 副本数修改**

例如将 BE 副本数设置为 3，可按以下方式进行配置：

```yaml
spec:
  beSpec:
    replicas: 3
```

将配置更新到需要部署的 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中。

### 计算资源设定

**FE 计算资源设定**

例如将 FE 的计算资源设置为 8c 16Gi，可按以下方式进行配置：

```yaml
spec:
  feSpec:
    requests:
      cpu: 8
      memory: 16Gi
    limits:
      cpu: 8
      memory: 16Gi
```

将配置更新到需要部署的 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中。

**BE 计算资源设定**

例如将 BE 的计算资源设置为 16c 32Gi，可按以下方式进行配置：

```yaml
spec:
  beSpec:
    requests:
      cpu: 16
      memory: 32Gi
    limits:
      cpu: 16
      memory: 32Gi
```

将配置更新到需要部署的 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中。

:::tip 提示
- Doris Operator 不会根据内存 `limits` 调整 FE 的 JVM 堆。FE 镜像默认的最大堆为 8GB（`-Xmx8192m -Xms8192m`），FE 的内存 `limits` 需要高于 8Gi，并为 Metaspace、线程栈等非堆内存留出余量。需要更小的内存配额时，请通过 [FE 定制化启动配置](#fe-定制化启动配置)同时调小 `-Xmx` 和 `-Xms`。
- 快速入门样例的 `requests` 小于 `limits`，便于在资源有限的测试环境中调度。生产环境建议将 `requests` 和 `limits` 设为相同的值，并按业务负载规划资源。
:::

## 定制化启动配置

在 Kubernetes 中，Doris 使用 `ConfigMap` 将配置文件和服务分离。默认情况下，服务使用镜像里默认配置作为启动参数。请根据 [FE 配置文档](../../../admin-manual/config/fe-config)和 [BE 配置文档](../../../admin-manual/config/be-config)介绍，预先将定制好的启动参数配置到特定的 `ConfigMap` 中。配置完成后，将其部署到目标[ `DorisCluster` 资源](install-doris-cluster.md#prepare-doriscluster)所在的命名空间中。

### FE 定制化启动配置

#### 第 1 步：配置并部署 ConfigMap  

以下示例定义了名为 `fe-conf` 的 ConfigMap，该配置可供 Doris FE 使用：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: fe-conf
  labels:
    app.kubernetes.io/component: fe
data:
  fe.conf: |
    CUR_DATE=`date +%Y%m%d-%H%M%S`
    # Log dir
    LOG_DIR = ${DORIS_HOME}/log
    # For jdk 8
    JAVA_OPTS="-Dfile.encoding=UTF-8 -Djavax.security.auth.useSubjectCredsOnly=false -Xss4m -Xmx8192m -XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:MaxGCPauseMillis=200 -XX:+PrintGCDateStamps -XX:+PrintGCDetails -XX:+PrintClassHistogramAfterFullGC -Xloggc:$LOG_DIR/log/fe.gc.log.$CUR_DATE -XX:+UseGCLogFileRotation -XX:NumberOfGCLogFiles=10 -XX:GCLogFileSize=50M -Dlog4j2.formatMsgNoLookups=true"

    # For jdk 17, this JAVA_OPTS will be used as default JVM options
    JAVA_OPTS_FOR_JDK_17="-Dfile.encoding=UTF-8 -Djavax.security.auth.useSubjectCredsOnly=false -Xmx8192m -Xms8192m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=$LOG_DIR -Xlog:gc*,classhisto*=trace:$LOG_DIR/fe.gc.log.$CUR_DATE:time,uptime:filecount=10,filesize=50M --add-opens=java.base/java.nio=ALL-UNNAMED --add-opens java.base/jdk.internal.ref=ALL-UNNAMED --add-opens java.base/sun.nio.ch=ALL-UNNAMED"
    # Set your own JAVA_HOME
    # JAVA_HOME=/path/to/jdk/
    ##
    ## the lowercase properties are read by main program.
    ##
    # store metadata, must be created before start FE.
    # Default value is ${DORIS_HOME}/doris-meta
    # meta_dir = ${DORIS_HOME}/doris-meta
    # Default dirs to put jdbc drivers,default value is ${DORIS_HOME}/jdbc_drivers
    # jdbc_drivers_dir = ${DORIS_HOME}/jdbc_drivers

    http_port = 8030
    rpc_port = 9020
    query_port = 9030
    edit_log_port = 9010
    arrow_flight_sql_port = -1

    # Choose one if there are more than one ip except loopback address.
    # Note that there should at most one ip match this list.
    # If no ip match this rule, will choose one randomly.
    # use CIDR format, e.g. 10.10.10.0/24 or IP format, e.g. 10.10.10.1
    # Default value is empty.
    # priority_networks = 10.10.10.0/24;192.168.0.0/16

    # Advanced configurations
    # log_roll_size_mb = 1024
    # INFO, WARN, ERROR, FATAL
    sys_log_level = INFO
    # NORMAL, BRIEF, ASYNC
    sys_log_mode = ASYNC
    # audit_log_dir = $LOG_DIR
    # audit_log_modules = slow_query, query
    # audit_log_roll_num = 10
    # meta_delay_toleration_second = 10
    # qe_max_connection = 1024
    # qe_query_timeout_second = 300
    # qe_slow_log_ms = 5000
    enable_fqdn_mode = true
```

使用 ConfigMap 挂载 FE 启动配置信息时，配置信息对应的 key 必须为 `fe.conf` 。完成配置文件后，通过如下命令部署到 `DorisCluster` 资源将要部署的命名空间。

```shell
kubectl -n ${namespace} apply -f ${feConfigMapFile}.yaml
```

其中，`${namespace}` 为 目标 `DorisCluster` 资源 将要部署的命名空间， ${feConfigMapFile} 为包含上述配置的文件名。

#### 第 2 步：配置 DorisCluster 资源

以 fe-conf 对应的 ConfigMap 为例，需要在[部署的 `DorisCluster` 资源](install-doris-cluster.md#prepare-doriscluster)中添加如下信息：

```yaml
spec:
  feSpec:
    configMapInfo:
      configMapName: fe-conf
      resolveKey: fe.conf
```

:::tip 提示  
Kubernetes 部署只支持 FQDN 模式：`fe.conf` 中必须保留 `enable_fqdn_mode = true`，BE、CN 和 Broker 也不要设置环境变量 `HOST_TYPE=IP`。Pod 重建后 IP 会变化，用 IP 标识自己的节点（IP 模式）会因此无法重新加入集群。已经运行在 IP 模式下的集群，请参考[迁移到 FQDN 模式](migrate-to-fqdn.md)。
:::

### BE 定制化启动配置

#### 第 1 步：配置并部署 ConfigMap   

以下定义了名为 `be-conf` ConfigMap，该配置可供 Doris BE 使用：

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: be-conf
  labels:
    app.kubernetes.io/component: be
data:
  be.conf: |
    CUR_DATE=`date +%Y%m%d-%H%M%S`
    # Log dir
    LOG_DIR="${DORIS_HOME}/log/"
    # For jdk 8
    JAVA_OPTS="-Dfile.encoding=UTF-8 -Xmx2048m -DlogPath=$LOG_DIR/jni.log -Xloggc:$LOG_DIR/be.gc.log.$CUR_DATE -XX:+UseGCLogFileRotation -XX:NumberOfGCLogFiles=10 -XX:GCLogFileSize=50M -Djavax.security.auth.useSubjectCredsOnly=false -Dsun.security.krb5.debug=true -Dsun.java.command=DorisBE -XX:-CriticalJNINatives"
    # For jdk 17, this JAVA_OPTS will be used as default JVM options
    JAVA_OPTS_FOR_JDK_17="-Dfile.encoding=UTF-8 -Djol.skipHotspotSAAttach=true -Xmx2048m -DlogPath=$LOG_DIR/jni.log -Xlog:gc*:$LOG_DIR/be.gc.log.$CUR_DATE:time,uptime:filecount=10,filesize=50M -Djavax.security.auth.useSubjectCredsOnly=false -Dsun.security.krb5.debug=true -Dsun.java.command=DorisBE -XX:-CriticalJNINatives -XX:+IgnoreUnrecognizedVMOptions --add-opens=java.base/java.lang=ALL-UNNAMED --add-opens=java.base/java.lang.invoke=ALL-UNNAMED --add-opens=java.base/java.lang.reflect=ALL-UNNAMED --add-opens=java.base/java.io=ALL-UNNAMED --add-opens=java.base/java.net=ALL-UNNAMED --add-opens=java.base/java.nio=ALL-UNNAMED --add-opens=java.base/java.util=ALL-UNNAMED --add-opens=java.base/java.util.concurrent=ALL-UNNAMED --add-opens=java.base/java.util.concurrent.atomic=ALL-UNNAMED --add-opens=java.base/sun.nio.ch=ALL-UNNAMED --add-opens=java.base/sun.nio.cs=ALL-UNNAMED --add-opens=java.base/sun.security.action=ALL-UNNAMED --add-opens=java.base/sun.util.calendar=ALL-UNNAMED --add-opens=java.security.jgss/sun.security.krb5=ALL-UNNAMED --add-opens=java.management/sun.management=ALL-UNNAMED -Darrow.enable_null_check_for_get=false"
    # Set your own JAVA_HOME
    # JAVA_HOME=/path/to/jdk/
    # https://doris.apache.org/community/developer-guide/debug-tool#jemalloc-heap-profile
    # https://jemalloc.net/jemalloc.3.html
    JEMALLOC_CONF="percpu_arena:percpu,background_thread:true,metadata_thp:auto,muzzy_decay_ms:5000,dirty_decay_ms:5000,oversize_threshold:0,prof:true,prof_active:false,lg_prof_interval:-1"
    JEMALLOC_PROF_PRFIX="jemalloc_heap_profile_"
    # ports for admin, web, heartbeat service
    be_port = 9060
    webserver_port = 8040
    heartbeat_service_port = 9050
    brpc_port = 8060
    arrow_flight_sql_port = -1
    # HTTPS configures
    enable_https = false
    # path of certificate in PEM format.
    ssl_certificate_path = "$DORIS_HOME/conf/cert.pem"
    # path of private key in PEM format.
    ssl_private_key_path = "$DORIS_HOME/conf/key.pem"

    # Choose one if there are more than one ip except loopback address.
    # Note that there should at most one ip match this list.
    # If no ip match this rule, will choose one randomly.
    # use CIDR format, e.g. 10.10.10.0/24 or IP format, e.g. 10.10.10.1
    # Default value is empty.
    # priority_networks = 10.10.10.0/24;192.168.0.0/16

    # data root path, separate by ';'
    # You can specify the storage type for each root path, HDD (cold data) or SSD (hot data)
    # eg:
    # storage_root_path = /home/disk1/doris;/home/disk2/doris;/home/disk2/doris
    # storage_root_path = /home/disk1/doris,medium:SSD;/home/disk2/doris,medium:SSD;/home/disk2/doris,medium:HDD
    # /home/disk2/doris,medium:HDD(default)
    #
    # you also can specify the properties by setting '<property>:<value>', separate by ','
    # property 'medium' has a higher priority than the extension of path
    #
    # Default value is ${DORIS_HOME}/storage, you should create it by hand.
    # storage_root_path = ${DORIS_HOME}/storage

    # Default dirs to put jdbc drivers,default value is ${DORIS_HOME}/jdbc_drivers
    # jdbc_drivers_dir = ${DORIS_HOME}/jdbc_drivers

    # Advanced configurations
    # INFO, WARNING, ERROR, FATAL
    sys_log_level = INFO
    # sys_log_roll_mode = SIZE-MB-1024
    # sys_log_roll_num = 10
    # sys_log_verbose_modules = *
    # log_buffer_level = -1

    # aws sdk log level
    #    Off = 0,
    #    Fatal = 1,
    #    Error = 2,
    #    Warn = 3,
    #    Info = 4,
    #    Debug = 5,
    #    Trace = 6
    # Default to turn off aws sdk log, because aws sdk errors that need to be cared will be output through Doris logs
    aws_log_level=0
    ## If you are not running in aws cloud, you can disable EC2 metadata
    AWS_EC2_METADATA_DISABLED=true
```

使用 ConfigMap 挂载 BE 启动配置信息时，配置信息对应的 key 必须为 `be.conf` 。完成配置文件后，将其部署到目标 `DorisCluster` 资源需要部署的命名空间。

```shell
kubectl -n ${namespace} apply -f ${beConfigMapFile}.yaml
```

其中，`${namespace}` 为 `DorisCluster` 资源需要部署到的 namespace，${beConfigMapFile} 为包含上述配置的文件名。

#### 第 2 步：配置 DorisCluster 资源

以 be-conf 对应的 ConfigMap 为例，需要在[部署的 `DorisCluster` 资源](install-doris-cluster.md#prepare-doriscluster)中添加如下信息：

```yaml
spec:
  beSpec:
    configMapInfo:
      configMapName: be-conf
      resolveKey: be.conf
```

:::tip 提示  
如果需要将文件挂载到和启动配置同一目录下，需要将配置信息配置到启动配置所在的 ConfigMap 中。ConfigMap 中的 key 为文件名称，value 为配置信息。  
:::

### 多 ConfigMap 挂载

Doris Operator 除了支持通过 ConfigMap 挂载配置文件，还提供了将多个 ConfigMap 挂载到容器不同目录的功能。

**FE 挂载多 ConfigMap**

以下示例展示将 `test-fe1` ， `test-fe2` 的 ConfigMap 分别挂载到 FE 容器 `/etc/fe/config1/` 和 `/etc/fe/config2` 目录下：

```yaml
spec:
  feSpec:
    configMaps:
    - configMapName: test-fe1
      mountPath: /etc/fe/config1
    - configMapName: test-fe2
      mountPath: /etc/fe/config2
```

上述配置中，${your_storageclass} 表示希望使用的 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 名称，${storageSize} 表示希望使用的存储大小，${storageSize} 的格式遵循 K8s 的 [quantity 表达方式](https://kubernetes.io/docs/reference/kubernetes-api/common-definitions/quantity/), 比如：100Gi。请在使用时按需替换。

**BE 挂载多 ConfigMap**  

以下示例展示将 test-be1，test-be2 的 ConfigMap 分别挂载到 BE 容器 `/etc/be/config1/` 和 `/etc/be/config2` 目录下：

```yaml
spec:
  beSpec:
    configMaps:
    - configMapName: test-be1
      mountPath: /etc/be/config1
    - configMapName: test-be2
      mountPath: /etc/be/config2
```

上述配置中，${your_storageclass} 表示希望使用的 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 名称，${storageSize} 表示希望使用的存储大小，${storageSize} 的格式遵循 K8s 的 [quantity 表达方式](https://kubernetes.io/docs/reference/kubernetes-api/common-definitions/quantity/), 比如：100Gi。请在使用时按需替换。

## 配置持久化存储

在 Doris 集群中，FE、BE 组件需要将数据持久化。Kubernetes 提供了 [Persistent Volume](https://kubernetes.io/docs/concepts/storage/persistent-volumes/) 机制，将数据持久化到物理存储中。在 Kubernetes 环境中，Doris Operator 使用 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 自动创建 PersistentVolumeClaim 关联合适的 PersistentVolume。

### FE 持久化存储配置

在 Kubernetes 部署 Doris 集群时，建议默认持久化 `/opt/apache-doris/fe/doris-meta` 挂载点，该路径为 FE 元数据的默认存储路径。Doris 默认将所有的日志信息输出到标准输出（console），如集群缺乏日志收集能力，建议持久化 /opt/apache-doris/fe/log 挂载点以实现日志持久化。  

#### FE 元数据持久化

使用默认配置文件时，需要在[部署的 DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中添加如下内容：

```yaml
spec:
  feSpec:
    persistentVolumes:
    - mountPath: /opt/apache-doris/fe/doris-meta
      name: meta
      persistentVolumeClaimSpec:
        # when use specific storageclass, the storageClassName should reConfig, example as annotation.
        storageClassName: ${your_storageclass}
        accessModes:
          - ReadWriteOnce
        resources:
          # notice: if the storage size less 5G, fe will not start normal.
          requests:
            storage: ${storageSize}
```

上述配置中，${your_storageclass} 表示指定的 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 名称，${storageSize} 表示指定的存储大小，格式遵循 Kubernetes 的 [quantity 表达方式](https://kubernetes.io/docs/reference/kubernetes-api/common-definitions/quantity/), 比如：100Gi。

#### FE 日志持久化

使用默认配置文件时，将如下配置添加到需要[部署的 DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中：

```yaml
spec:
  feSpec:
    persistentVolumes:
    - mountPath: /opt/apache-doris/fe/log
      name: log
      persistentVolumeClaimSpec:
        # when use specific storageclass, the storageClassName should reConfig, example as annotation.
        storageClassName: ${your_storageclass}
        accessModes:
          - ReadWriteOnce
        resources:
          # notice: if the storage size less 5G, fe will not start normal.
          requests:
            storage: ${storageSize}
```

上述配置中，${your_storageclass} 表示希望使用的 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 名称，${storageSize} 表示希望使用的存储大小，${storageSize} 的格式遵循 Kubernetes 的 [quantity 表达方式](https://kubernetes.io/docs/reference/kubernetes-api/common-definitions/quantity/), 比如：100Gi。

:::tip 提示  
如果在[定制化配置文件中](#fe-定制化启动配置)，重新设置了 `meta_dir` 或者 `LOG_DIR` 请重新设置 `mountPath` 。
:::

### BE 持久化存储配置

在 Kubernetes 部署 Doris 集群时，建议持久化 `/opt/apache-doris/be/storage` 挂载点，该路径为 BE 节点默认的数据存储路径。在 Kubernetes 部署时，Doris 默认将所有的日志信息输出标准输出（console）。如果集群缺少日志收集能力，建议持久化 `/opt/apache-doris/be/log` 挂载点。

#### BE 数据持久化

- 默认持久化存储路径  

  如果 BE 使用默认配置，需要在[部署的 DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中添加如下内容：
  ```yaml
  beSpec:
    persistentVolumes:
    - mountPath: /opt/apache-doris/be/storage
      name: be-storage
      persistentVolumeClaimSpec:
        storageClassName: ${your_storageclass}
        accessModes:
          - ReadWriteOnce
        resources:
          requests:
            storage: ${storageSize}
  ```

  上述配置中，${your_storageclass} 表示希望使用的 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 名称，${storageSize} 表示希望使用的存储大小，格式遵循 Kubernetes 的 [quantity 表达方式](https://kubernetes.io/docs/reference/kubernetes-api/common-definitions/quantity/), 比如：100Gi。  

- 多存储路径持久化

  如果自定义配置中通过 `storage_root_path` 指定了多个存储目录（如： `storage_root_path=/home/disk1/doris.HDD;/home/disk2/doris.SSD` ）, 需要在部署 [DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中添加如下配置：

  ```yaml
  beSpec:
    persistentVolumes:
    - mountPath: /home/disk1/doris
      name: be-storage1
      persistentVolumeClaimSpec:
        storageClassName: ${your_storageclass}
        accessModes:
          - ReadWriteOnce
        resources:
          requests:
            storage: ${storageSize}
    - mountPath: /home/disk2/doris
      name: be-storage2
      persistentVolumeClaimSpec:
        storageClassName: ${your_storageclass}
        accessModes:
          - ReadWriteOnce
        resources:
          requests:
            storage: ${storageSize}
  ```
  
#### BE 日志持久化

使用默认配置文件时，在需要[部署的 DorisCluster 资源](install-doris-cluster.md#prepare-doriscluster)中，添加以下内容：

```yaml
beSpec:
  persistentVolumes:
  - mountPath: /opt/apache-doris/be/log
    name: belog
    persistentVolumeClaimSpec:
      storageClassName: ${your_storageclass}
      accessModes:
      - ReadWriteOnce
      resources:
        requests:
          storage: ${storageSize}
```

上述配置中，${your_storageclass} 表示希望使用的 [StorageClass](https://kubernetes.io/docs/concepts/storage/storage-classes/) 名称，${storageSize} 表示希望使用的存储大小，格式遵循 Kubernetes 的 [quantity 表达方式](https://kubernetes.io/docs/reference/kubernetes-api/common-definitions/quantity/), 比如：100Gi。

## 访问配置

Doris Operator 为 FE 和 BE 分别创建 Kubernetes Service。Service 支持三种暴露方式：`ClusterIP`、`NodePort` 和 `LoadBalancer`。访问步骤与示例见[访问 Doris 集群](access-cluster.md)。

### ClusterIP

Doris 在 Kubernetes 上默认使用 [ClusterIP 访问模式](https://kubernetes.io/docs/concepts/services-networking/service/#type-clusterip)。ClusterIP 访问模式在 Kubernetes 集群内提供一个内部地址，只能在 Kubernetes 集群内访问。

#### 第 1 步：配置使用 ClusterIP 作为 Service 类型

Doris 默认使用 ClusterIP 访问模式，无需额外配置。

#### 第 2 步：获取 Service 访问地址

部署集群后，通过以下命令查看 Doris Operator 创建的 Service：

```shell
kubectl -n doris get svc
```

返回结果如下：

```text
NAME                              TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)                               AGE
doris-operator-service            ClusterIP   10.96.125.220   <none>        443/TCP                               37m
doriscluster-sample-be-internal   ClusterIP   None            <none>        9050/TCP                              116s
doriscluster-sample-be-service    ClusterIP   10.96.154.191   <none>        9060/TCP,8040/TCP,9050/TCP,8060/TCP   116s
doriscluster-sample-fe-internal   ClusterIP   None            <none>        9030/TCP                              3m9s
doriscluster-sample-fe-service    ClusterIP   10.96.181.183   <none>        8030/TCP,9020/TCP,9030/TCP,9010/TCP   3m9s
```

FE 和 BE 各有两类 Service：

- 以 `-internal` 为后缀的 Service 供 Doris 内部通信使用（如心跳和数据交换），不用于客户端访问。
- 以 `-service` 为后缀的 Service 用于访问集群服务。`doris-operator-service` 属于 Operator，与 Doris 集群无关。

#### 第 3 步：在集群内访问 Doris

集群内的应用通过 FE Service 的 DNS 名称访问 Doris：

```text
doriscluster-sample-fe-service.doris.svc.cluster.local:9030
```

也可以直接在 FE Pod 内使用镜像自带的 MySQL 客户端连接：

```shell
kubectl -n doris exec -it doriscluster-sample-fe-0 -- mysql -h doriscluster-sample-fe-service -P 9030 -uroot
```

### NodePort

若需从 Kubernetes 集群外部访问 Doris，可以选择 [NodePort 的模式](https://kubernetes.io/docs/concepts/services-networking/service/#type-nodeport)。NodePort 模式提供两种配置方式：静态宿主机端口映射和动态宿主机端口分配。

- **动态宿主机端口分配**：如果未显式设置端口映射，Kubernetes 会在创建 Service 时自动分配一个未被使用的节点端口（默认范围为 30000-32767）。

- **静态宿主机端口分配**：如果显式指定了端口映射，当节点端口未被占用且无冲突时，Kubernetes 会固定分配该端口。

静态分配需要规划端口映射，Doris 提供以下端口用于与外部交互：

| 端口名称 | 默认端口 | 端口描述 |
| --- | --- | --- |
| Query Port | 9030 | 用于通过 MySQL 协议访问 Doris 集群 |
| HTTP Port | 8030 | FE 上的 HTTP Server 端口，用于查看 FE 的信息 |
| Web Server Port | 8040 | BE 上的 HTTP Server 端口，用于查看 BE 的信息 |

#### 第 1 步：配置 FE 和 BE 的 NodePort

**FE NodePort**

- 动态分配配置：

  ```yaml
  spec:
    feSpec:
      service:
        type: NodePort
  ```

- 静态分配配置示例：

  ```yaml
  spec:
    feSpec:
      service:
        type: NodePort
        servicePorts:
        - nodePort: 31001
          targetPort: 8030
        - nodePort: 31002
          targetPort: 9030
  ```

**BE NodePort**

- 动态分配配置：

  ```yaml
  spec:
    beSpec:
      service:
        type: NodePort
  ```

- 静态分配配置示例：

  ```yaml
  spec:
    beSpec:
      service:
        type: NodePort
        servicePorts:
        - nodePort: 31006
          targetPort: 8040
  ```

修改 Service 类型不会重启 FE 和 BE。

#### 第 2 步：获取 Service

集群部署完成后，通过以下命令查看 Service：

```shell
kubectl -n doris get svc
```

返回结果如下：

```text
NAME                              TYPE        CLUSTER-IP       EXTERNAL-IP   PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP   None             <none>        9030/TCP                                                      2d
doriscluster-sample-fe-service    NodePort    10.152.183.58    <none>        8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP   None             <none>        9050/TCP                                                      2d
doriscluster-sample-be-service    NodePort    10.152.183.244   <none>        9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`PORT(S)` 中的 `9030:31545/TCP` 表示 Service 端口 9030 映射到节点端口 31545。

#### 第 3 步：使用 NodePort 访问服务

以 MySQL 连接为例，Doris 的 Query Port 默认为 9030，在上述示例中被映射到节点端口 31545。要访问 Doris 集群，需要获取集群的节点 IP 地址，可以使用以下命令查看：

```shell
kubectl get nodes -o wide
```

返回结果如下：

```text
NAME   STATUS   ROLES           AGE   VERSION   INTERNAL-IP     EXTERNAL-IP   OS-IMAGE          KERNEL-VERSION          CONTAINER-RUNTIME
r60    Ready    control-plane   14d   v1.28.2   192.168.88.60   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r61    Ready    <none>          14d   v1.28.2   192.168.88.61   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r62    Ready    <none>          14d   v1.28.2   192.168.88.62   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
r63    Ready    <none>          14d   v1.28.2   192.168.88.63   <none>        CentOS Stream 8   4.18.0-294.el8.x86_64   containerd://1.6.22
```

在 NodePort 模式下，可以通过任意节点的 IP 地址和映射的节点端口访问 Kubernetes 集群内的服务。以下示例使用节点 192.168.88.62 和 Query Port 映射的节点端口 31545 连接 Doris：

```shell
mysql -h 192.168.88.62 -P 31545 -uroot
```

### LoadBalancer

[LoadBalancer](https://kubernetes.io/docs/concepts/services-networking/service/#loadbalancer) 由云服务商或集群中部署的负载均衡控制器提供。没有负载均衡控制器的集群（例如自建集群或本地 kind 集群）无法分配外部地址。

#### 第 1 步：配置 LoadBalancer 模式

**FE 配置 LoadBalancer**

```yaml
spec:
  feSpec:
    service:
      type: LoadBalancer
```

**BE 配置 LoadBalancer**

```yaml
spec:
  beSpec:
    service:
      type: LoadBalancer
```

云厂商的负载均衡器通常通过 Service 注解配置，例如是否创建内网负载均衡器。可以在 `feSpec.service.annotations` 和 `beSpec.service.annotations` 中填写云厂商要求的注解。

#### 第 2 步：获取 Service

部署集群后，通过以下命令查看 Service：

```shell
kubectl -n doris get svc
```

返回结果如下：

```text
NAME                              TYPE           CLUSTER-IP       EXTERNAL-IP                                                                     PORT(S)                                                       AGE
doriscluster-sample-fe-internal   ClusterIP      None             <none>                                                                          9030/TCP                                                      2d
doriscluster-sample-fe-service    LoadBalancer   10.152.183.58    ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com         8030:31041/TCP,9020:30783/TCP,9030:31545/TCP,9010:31610/TCP   2d
doriscluster-sample-be-internal   ClusterIP      None             <none>                                                                          9050/TCP                                                      2d
doriscluster-sample-be-service    LoadBalancer   10.152.183.244   ac4828493dgrftb884g67wg4tb68gyut-1137823345.us-east-1.elb.amazonaws.com         9060:30940/TCP,8040:32713/TCP,9050:30621/TCP,8060:30926/TCP   2d
```

`EXTERNAL-IP` 为负载均衡器分配的地址。`PORT(S)` 中的 `9030:31545/TCP` 表示负载均衡器在 Service 端口 9030 上监听，31545 是同时分配的节点端口。

如果 `EXTERNAL-IP` 一直为 `<pending>`，说明负载均衡器尚未创建成功。请执行 `kubectl -n doris describe svc doriscluster-sample-fe-service` 查看 Events；集群中没有负载均衡控制器时，Events 为空，`EXTERNAL-IP` 会一直保持 `<pending>`。

#### 第 3 步：使用 LoadBalancer 模式访问

使用 `EXTERNAL-IP` 和 Service 端口 9030 连接，而不是节点端口 31545：

```shell
mysql -h ac4828493dgrftb884g67wg4tb68gyut-1137856348.us-east-1.elb.amazonaws.com -P 9030 -uroot
```

:::caution 注意
将 Doris 暴露到 Kubernetes 集群外部之前，请先[设置 root 用户密码](#集群部署后设置-root-用户密码)，并通过云厂商的安全组、访问控制列表等方式限制可访问的来源地址。
:::

## 配置管理用户名和密码

Doris 节点的管理需要通过用户名、密码以 MySQL 协议连接活着的 FE 节点进行操作。Doris 实现[类似 RBAC 的权限管理机制](../../../admin-manual/auth/security-overview)，节点的管理需要用户拥有 [Node_priv](../../../admin-manual/auth/authorization/internal#所有权限项) 权限。Doris Operator 默认使用拥有所有权限的 root 用户无密码模式对 DorisCluster 资源配置的集群进行部署和管理。root 用户添加密码后，需要在 DorisCluster 资源中显示配置拥有 Node_Priv 权限的用户名和密码，以便 Doris Operator 对集群进行自动化管理操作。

DorisCluster 资源提供两种方式来配置管理集群节点所需的用户名、密码，包括：环境变量配置的方式，以及使用 [Secret](https://kubernetes.io/docs/concepts/configuration/secret/) 配置的方式。配置集群管理的用户名和密码分为 3 种情况：

- 集群部署需初始化 root 用户密码；

- root 无密码部署下，自动化设置拥有管理权限的非 root 用户；

- 集群 root 无密码模式部署后，设置 root 用户密码。

### 集群部署配置 root 用户密码

Doris 支持将 root 的用户以密文的形式配置在 `fe.conf` 中，在 Doris 首次部署时配置 root 用户的密码，以便让 Doris Operator 能够自动管理集群节点，请按照如下步骤操作：

#### 第 1 步：构建 root 加密密码

Doris 支持密文的方式在 [FE 的配置文件](../../../admin-manual/config/fe-config#initial_root_password)中设置 root 用户的密码，密码的加密方式是采用两阶段 SHA-1 加密实现。代码实现示例如下：

Java 代码实现：

```java
import org.apache.commons.codec.digest.DigestUtils;

public static void main( String[] args ) {
      //the original password
      String a = "123456";
      String b = DigestUtils.sha1Hex(DigestUtils.sha1(a.getBytes())).toUpperCase();
      //output the 2 stage encrypted password.
      System.out.println("*"+b);
  }
```

Golang 代码实现：

```go
import (
"crypto/sha1"
"encoding/hex"
"fmt"
"strings"
)

func main() {
	//original password
	plan := "123456"
	//the first stage encryption.
	h := sha1.New()
	h.Write([]byte(plan))
	eb := h.Sum(nil)

	//the two stage encryption.
	h.Reset()
	h.Write(eb)
	teb := h.Sum(nil)
	dst := hex.EncodeToString(teb)
	tes := strings.ToUpper(fmt.Sprintf("%s", dst))
	//output the 2 stage encrypted password. 
	fmt.Println("*"+tes)
}
```

将加密后的密码按照配置文件要求配置到 `fe.conf` 中，根据[集群参数配置章节](#fe-定制化启动配置)章节的说明，将配置文件以 `ConfigMap` 的形式下发到 Kubernetes 集群。

#### 第 2 步：构建 DorisCluster 资源

配置文件设置了 root 初始化密码后，当 Doris FE 第一个节点启动后 root 的密码会立即生效，后续节点加入集群时，Doris Operator 将使用 root 用户名和密码来添加节点。因此，需要在部署的 DorisCluster 资源中指定用户名和密码，以便 Doris Operator 管理集群节点。

- 环境变量方式

  将 root 用户名和密码配置到 DorisCluster 资源中的 ".spec.adminUser.name" 和 ".spec.adminUser.password" 字段，Doris Operator 会自动将这些配置转为容器的环境变量，容器内的辅助服务会使用环境变量来添加节点到集群。配置格式如下：

  ```yaml
  spec:
    adminUser:
      name: root
      password: ${password}
  ```

  其中，`${password}` 为 root 的非加密密码。

- Secret 方式

  Doris Operator 提供使用 [Basic authentication Secret](https://kubernetes.io/docs/concepts/configuration/secret/#basic-authentication-secret) 来指定管理节点的用户名和密码，Doris Operator 会自动将 Secret 以文件形式挂载到容器指定位置，容器的辅助服务会解析出文件中的用户名和密码，用于自动将节点加入集群。basic-authentication-secret 的 stringData 只包含 2 个字段：username 和 password。使用 Secret 配置管理用户名和密码流程如下：

  a. 配置需要使用的 Secret

  按照如下格式配置需要使用的 Basic Authentication Secret：

  ```yaml
  stringData:
    username: root
    password: ${password}
  ```

  其中，`${password}` 为 root 设置的非加密密码。  
  通过如下命令将更新后的 Secret 部署到 Kubernetes 集群中。
  ```shell
  kubectl -n ${namespace} apply -f ${secretFileName}.yaml
  ```
  其中，`${namespace}` 为 DorisCluster 资源需要部署的命名空间，${secretFileName} 为需要部署的 Secret 的文件名称。

  b. 配置 DorisCluster 资源

  在需要部署的 DorisCluster 资源中，指定使用的 Secret。配置如下：

  ```yaml
  spec:
    authSecret: ${secretName}
  ```

  其中，`${secretName}` 为包含 root 用户名和密码的 Secret 名称。

### 部署时自动创建非 root 管理用户和密码（推荐）

在首次部署时，如果不设置 root 的初始化密码，通过环境变量或者 Secret 的方式配置非 root 用户和登录密码。Doris 容器的辅助服务会自动在 Doris 中创建该用户，设置密码和赋予 Node_priv 权限，Doris Operator 将使用自动创建的用户名和密码管理集群节点。

- 环境变量模式

  按照如下格式配置需要部署的 DorisCluster 资源：
  ```yaml
  spec:
    adminUser:
      name: ${DB_ADMIN_USER}
      password: ${DB_ADMIN_PASSWD}
  ```

  其中，`${DB_ADMIN_USER}` 为需要新建拥有管理权限的用户名，`${DB_ADMIN_PASSWD}` 为新建用户的密码。

- Secret 方式

  a. 配置需要使用的 Secret

  按照如下格式配置需要使用的 Basic authentication Secret：

  ```yaml
  stringData:
    username: ${DB_ADMIN_USER}
    password: ${DB_ADMIN_PASSWD}
  ```

  其中，`${DB_ADMIN_USER}` 为新创建的用户名，`${DB_ADMIN_PASSWD}` 为新建用户名设置的密码。

  使用以下命令将 Secret 部署到 Kubernetes 集群中：

  ```
  kubectl -n ${namespace} apply -f ${secretFileName}.yaml
  ```

  其中，`${namespace}` 为 DorisCluster 资源部署的命名空间，`${secretFileName}` 为需要部署的 Secret 的文件名称。

  b. 更新 DorisCluster 资源

  在 DorisCluster 资源中指定使用的 Secret，如下所示：

  ```yaml
  spec:
    authSecret: ${secretName}
  ```

  其中，`${secretName}` 为部署的 Basic Authentication Secret 的名称。

:::tip 提示
- 部署后请设置 root 的密码，Doris Operator 会切换为使用新用户和密码管理集群节点，请避免删除新建的用户。
:::

### 集群部署后设置 root 用户密码

Doris 集群在部署后，若未设置 root 用户的密码。需要配置一个具有 [Node_priv](../../../admin-manual/auth/authorization/internal#所有权限项) 权限的用户，便于 Doris Operator 自动化的管理集群节点。建议不要使用 root 用户，请参考[用户新建和权限赋值章节](../../../sql-manual/sql-statements/account-management/CREATE-USER)来创建新用户并赋予 Node_priv 权限。创建用户后，通过环境变量或者 Secret 配置新的管理用户和密码，并在 DorisCluster 资源中配置。

#### 第 1 步：新建拥有 Node_priv 权限用户

通过 MySQL 协议连接数据库后，通过如下命令创建一个仅拥有 Node_priv 权限的用户并设置密码。

```shell
CREATE USER '${DB_ADMIN_USER}' IDENTIFIED BY '${DB_ADMIN_PASSWD}';
```

其中 ${DB_ADMIN_USER} 为要创建的用户名，${DB_ADMIN_PASSWD} 为要设置的密码。

#### 第 2 步：为新用户赋予 Node_priv 权限

使用 MySQL 协议连接数据库后，执行如下命令将 Node_priv 权限赋予新用户。

```shell
GRANT NODE_PRIV ON *.*.* TO ${DB_ADMIN_USER};
```

其中，${DB_ADMIN_USER} 为新创建的用户名。

新建用户名密码，以及赋予权限详细使用，请参考官方文档 [CREATE-USER](../../../sql-manual/sql-statements/account-management/CREATE-USER) 部分。

#### 第 3 步：配置 DorisCluster 资源

- 环境变量方式

  在 DorisCluster 资源中配置新建用户及其密码，格式如下：
  ```yaml
  spec:
    adminUser:
      name: ${DB_ADMIN_USER}
      password: ${DB_ADMIN_PASSWD}
  ```

  其中，${DB_ADMIN_USER} 为新建的用户名，${DB_ADMIN_PASSWD} 为新建用户设置的密码。

- Secret 方式

  a. 配置 Secret

  按照如下格式创建 Basic Authentication Secret：

  ```yaml
  stringData:
    username: ${DB_ADMIN_USER}
    password: ${DB_ADMIN_PASSWD}
  ```

  其中 ${DB_ADMIN_USER} 为新创建的用户名，${DB_ADMIN_PASSWD} 为新建用户名设置的密码。

  使用以下命令将 Secret 部署到 Kubernetes 集群：

  ```shell
  kubectl -n ${namespace} apply -f ${secretFileName}.yaml
  ```

  其中，`${namespace}` 为 DorisCluster 资源部署的命名空间，`${secretFileName}` 为需要部署的 Secret 的文件名称。

  b. 更新需要使用 Secret 的 DorisCluster 资源

  在 DorisCluster 资源中指定使用的 Secret，如下所示：

  ```yaml
  spec:
    authSecret: ${secretName}
  ```

  其中，`${secretName}` 为部署的 Basic authentication Secret 的名称。

:::tip 提示
- 部署后设置 root 密码，并配置新的拥有管理节点的用户名和密码后，会引起存量服务滚动重启一次。
:::

## 启动配置修改后自动重启服务生效参数
Doris 通过配置文件的方式指定启动参数。目前大部分参数可以通过相应的 web 接口进行修改并实时生效，一些不能通过 web 接口修改的参数需要重启服务生效。Doris Operator 的 25.1.0 版本后提供服务启动参数修改后自动重启生效的能力。  
在 `DorisCluster` 资源中配置开启上述能力，配置如下：
```yaml
spec:
  enableRestartWhenConfigChange: true
```
如果 DorisCluster 资源含有上述配置，Doris Operator 将会进行如下处理：
1. 监测 `DorisCluster` 资源部署的集群依赖的启动配置(通过 ConfigMap 挂载，详情请查看[定制化启动配置章节](#定制化启动配置))是否发生变化。  
2. 启动配置变化后，自动重启相应服务来使配置生效。

### 使用范例
支持 FE、BE 节点类型的 configmap 监测重启，这里以 FE 为例。
1. DorisCluster 部署规格如下：
    ```yaml
    spec:
      enableRestartWhenConfigChange: true
      feSpec:
        image: apache/doris:fe-2.1.8
        replicas: 1
        configMapInfo:
          configMapName: fe-configmap
    ```
2. 更新 `fe-configmap` 里面指定的 FE 服务启动配置。  
当更新 `fe-configmap` 中 key 为 `fe.conf` 对应的值( FE 服务的启动配置)后，Doris Operator 自动滚动重启 FE 服务使配置生效。

## 使用 Kerberos 认证
Doris Operator 从 25.2.0 版本开始支持 Doris (2.1.9 和 3.0.4 及以后版本) 在 Kubernetes 使用 Kerberos 认证。 Doris 使用 Kerberos 认证需要使用 [krb5.conf](https://web.mit.edu/kerberos/krb5-1.12/doc/admin/conf_files/krb5_conf.html) 和 [keytab 文件](https://web.mit.edu/Kerberos/krb5-1.16/doc/basic/keytab_def.html) 。
Doris Operator 使用 `ConfigMap` 资源挂载 krb5.conf 文件，使用 `Secret` 资源挂载 keytab 文件。使用 Kerberos 认证流程如下：
1. 构建包含 krb5.conf 文件的 ConfigMap：
    ```shell
    kubectl create -n ${namespace} create configmap ${name} --from-file=krb5.conf
    ```
   ${namespace} 为 `DorisCluster` 部署的命名空间，${name} 为 ConfigMap 想要指定的名字。
2. 构建包含 keytab 的 Secret:
    ```shell
    kubectl create -n ${namespace} secret generic ${name} --from-file= ${xxx.keytab}
    ```
   ${namespace} 为 `DorisCluster` 部署的命名空间，${name} 为 Secret 想要指定的名字，如果需要挂载多个 `keytab` 文件，请参考 [kubectl 创建 Secret 文档](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_secret/)将多个 `keytab` 文件放到一个 Secret 中。
3. 配置 DorisCluster 资源，指定包含 `krb5.conf` 的 ConfigMap, 以及包含 `keytab` 文件的 Secret。
    ```yaml
    spec:
      kerberosInfo:
        krb5ConfigMap: ${krb5ConfigMapName}
        keytabSecretName: ${keytabSecretName}
        keytabPath: ${keytabPath}
    ```
   ${krb5ConfigMapName} 为包含要使用的 `krb5.conf` 文件的 ConfigMap 名称。${keytabSecretName} 为包含 keytab 文件的 Secret 名称。${keytabPath} 为 Secret 希望挂载到容器中的路径，这个路径是创建 catalog 时，通过 `hadoop.kerberos.keytab` 指定 keytab 的文件所在目录。创建
   catalog 请参考配置 [Hive Catalog](../../../lakehouse/catalogs/hive-catalog.mdx#配置-catalog) 文档。

## 配置共享存储
Doris Operator 从 25.4.0 版本开始支持为多个组件的所有 Pod 挂载一个 `ReadWriteMany` 的共享存储。使用前请提前创建好共享存储 `PersistentVolume` 和 `PersistentVolumeClaim` 资源，在部署 Doris 集群之前按照如下配置 `DorisCluster` 资源：
```yaml
spec:
  sharedPersistentVolumeClaims:
  - mountPath: ${mountPath}
    persistentVolumeClaimName: ${sharedPVCName}
    supportComponents:
    - fe
    - be
```
- ${mountPath} 指定挂载到容器内的绝对路径。
- ${sharedPVCName} 表示被挂载的 `PersistentVolumeClaim` 的名称。
- `supportComponents` 指定需要挂载该共享存储的组件名称，上述实例中，指定 FE，BE 两种组件挂载该共享存储，如果 `supportComponents` 数组为空，表示所有组件部署的的组件都挂载该共享存储。

:::tip 提示
`mountPath` 支持使用 `${DORIS_HOME}` 作为路径前缀。当 `mountPath` 使用 `${DORIS_HOME}` 作为前缀使用时，在 FE 容器中 `${DORIS_HOME}` 指代 `/opt/apache-doris/fe`; 在 BE 容器中 `${DORIS_HOME}` 指代 `/opt/apache-doris/be`。
:::

## 配置探测超时
`DorisCluster` 为每种服务提供两种探测超时配置：启动探测超时配置，存活探测超时配置。当服务启动时间超过配置的启动探测超时时间时，则认定服务启动失败并重新启动服务。当服务超过存活探测时间没有响应时，Pod 会被自动重启。
### 启动探测超时配置
- FE 服务启动探测超时配置
    ```
    spec:
      feSpec:
        startTimeout: 3600
    ```
  以上配置将 FE 的启动超时设置为 3600 秒。
- BE 服务启动探测超时配置
    ```
    spec:
      beSpec:
        startTimeout: 3600
    ```
  以上配置将 BE 的启动超时设置为 3600 秒。
### 存活探测超时配置
- FE 服务存活探测超时配置
    ```
    spec:
      feSpec:
        liveTimeout: 60
    ```
  以上配置将 FE 的存活超时设置为 60 秒。
- BE 服务存活探测超时配置
    ```
    spec:
      beSpec:
        liveTimeout: 60
    ```
  以上配置将 BE 的存活超时设置为 60 秒。

## 非 Root 运行时、节点初始化与 Workload Group CPU 隔离 {#non-root-runtime}

:::note 版本要求
- **Doris Operator**：`systemInitMode`、`volumePermissionMigration`、CN 上的 `enableWorkloadGroup` 以及非 root `doris-cgroup-helper` sidecar 需要 **26.0.1 之后发布的 Doris Operator**。26.0.1 的 CRD 不包含这些字段，在 26.0.1 上应用会触发 CRD 校验失败。（root 镜像下的 `beSpec.enableWorkloadGroup` 与 `skipDefaultSystemInit` 在 26.0.1 及更早版本已支持。）
- **Apache Doris 镜像**：官方发布的 Doris 4.1.5 和 4.2.0 运行时镜像仍以 root 运行。官方非 root 运行时镜像（默认 UID/GID `10001`）来自 Doris `master`（`apache/doris#70821`，计划于后续 Doris 4.2.x 版本提供），或基于 Doris 运行时 Dockerfile 自行构建的非 root 镜像。
:::

26.0.1 之后发布的 Doris Operator 支持以**非 root Doris 镜像**（非特权进程身份）运行 FE、BE 和 CN，并提供显式节点初始化控制、root 到非 root 升级时的 PVC 权限迁移，以及非 root 场景下的 Workload Group CPU 隔离能力。

### 非 Root 镜像身份与安全上下文

Doris 容器镜像提供默认的进程 UID/GID。如果在 `securityContext` 或 `containerSecurityContext` 中显式设置了 `runAsUser` / `runAsGroup`，则显式配置优先于镜像默认身份。从 root 镜像迁移到非 root 镜像时，请移除显式的 `runAsUser: 0` 覆盖。

- 请使用不可变镜像 tag 或 digest。当镜像自带 UID/GID 且 CR 未显式指定数字 ID 时，Doris Operator 会创建一个短生命周期的镜像身份探测 Pod（不挂载数据卷、不挂载 API Token、丢弃全部 Linux Capabilities）来解析数字 UID/GID。
- 在强制执行 Kubernetes **Restricted** Pod Security Standard 的命名空间中，请显式配置数字 `runAsUser` 和 `runAsGroup`（以及满足 `restricted` 要求的安全上下文，参见 [Pod 安全策略](../doris-operator/preparation.mdx#pod-security)），避免启动准入阶段尚未确定 UID 的探测 Pod。
- 对于多架构镜像，请确保各平台使用相同的数字 UID/GID，并引用镜像 index digest 或显式配置数字 UID/GID。

### 节点初始化模式（`systemInitMode`，26.0.1 之后发布的 Operator）

`beSpec` 与 `cnSpec` 支持通过 `systemInitMode` 控制 BE/CN 启动前的宿主机内核参数准备方式：

| 取值 | 行为说明 |
| --- | --- |
| `Operator` | 注入以 UID/GID `0` 运行的特权初始化容器 `default-init`（使用对应组件镜像），检查并调高过低的 `vm.max_map_count` 及尝试关闭 swap；保留 BE 启动检查。 |
| `NodePrepared` | 不注入 `default-init`，依赖节点管理员预先完成节点配置（`vm.max_map_count >= 2000000`、关闭 swap，以及数字软 `nofile >= 60000`）；保留 BE 启动检查。 |
| 省略（默认） | 主容器解析为非 root 身份（安全上下文或镜像指定非 0 UID，或 `runAsNonRoot: true`）时自动选择 `NodePrepared`；root 身份则保持原有的 `default-init`。 |

```yaml
spec:
  beSpec:
    systemInitMode: NodePrepared
  cnSpec:
    systemInitMode: NodePrepared
```

:::tip 提示
历史字段 `skipDefaultSystemInit: true`（Doris Operator 26.0.1 及之后版本均支持）会移除 `default-init` 并注入 `SKIP_CHECK_ULIMIT=true`（跳过 BE 启动参数检查）。由于 `NodePrepared` 仍保留 BE 启动检查，在无法关闭节点 swap 的本地测试环境（例如 Docker Desktop 中的 kind）请省略 `systemInitMode` 并使用 `skipDefaultSystemInit: true`。该字段不能与显式 `systemInitMode` 同时配置。
:::

### PVC 权限迁移（`volumePermissionMigration`，26.0.1 之后发布的 Operator）

`feSpec`、`beSpec` 与 `cnSpec` 支持通过 `volumePermissionMigration` 控制组件切换运行 UID/GID 时如何处理已有 PVC：

| 模式 | 行为说明 |
| --- | --- |
| `Auto`（默认） | **仅**在 root 到非 root 切换时自动修复符合条件的专用 StatefulSet PVC。修复初始化容器以非特权模式（`privileged: false`）、UID `0` 及 `CHOWN`、`FOWNER`、`DAC_OVERRIDE` 能力运行，跳过符号链接和只读挂载，对共享/外部卷仅做权限检查而不改写。其他 UID/GID 变更（例如两个不同非 root UID 之间切换）会被拒绝，需改为显式声明 `VerifyOnly`。 |
| `VerifyOnly` | 不添加修复初始化容器，也不自动设置 `fsGroup`，而是以目标 UID/GID 运行校验初始化容器（`check-volume-permissions`）检查已有文件访问与目录写入。适用于由存储管理员外部准备权限的场景（如 NFS `root_squash`、服务端 ACL、Restricted Pod Security 环境）以及显式跨 UID 切换或回滚。 |

当 `VerifyOnly` 涉及已有 PVC 身份切换时，必须同时声明数字 `source` 和 `target`：

```yaml
spec:
  beSpec:
    systemInitMode: NodePrepared
    volumePermissionMigration:
      mode: VerifyOnly
      source:
        uid: 0
        gid: 0
      target:
        uid: 10001
        gid: 10001
```

关于升级步骤、迁移进度跟踪（`doris-volume-migration-<hash>`）与回滚方法，参见[从 Root 镜像升级到非 Root 镜像](cluster-operation.md#upgrade-root-to-non-root)。

### Workload Group CPU 隔离（`enableWorkloadGroup`）

在 `beSpec`（26.0.1 及更早版本已支持 root 镜像）或 `cnSpec`（**26.0.1 之后发布的 Doris Operator** 新增，默认 `false`）中设置 `enableWorkloadGroup: true` 以启用操作系统级 Workload Group CPU 隔离：

```yaml
spec:
  beSpec:
    enableWorkloadGroup: true
  cnSpec:
    enableWorkloadGroup: true
```

行为取决于解析出的容器运行身份：

- **root 镜像**：保持原有行为——BE/CN 主容器以特权模式运行，由镜像入口脚本准备 cgroup。
- **非 root 镜像（26.0.1 之后发布的 Doris Operator）**：Doris 主容器保持非特权运行（无额外 Linux Capabilities），Doris Operator 会注入特权可重启 init sidecar（`doris-cgroup-helper`）并开启 Pod 共享进程命名空间。仅 `doris-cgroup-helper` 挂载宿主机 cgroup 文件系统，并将 `/doris-helper/cgroup/query` 委派给 Doris 容器，同时保持 `cpu.max`、`memory.max` 和父级 `cgroup.type` 归属 root。

非 root Workload Group CPU 隔离的前提与配置说明：

- **集群与节点要求**：需要 Kubernetes 1.29+ 原生可重启 init sidecar 支持、Linux cgroup v2、CPU controller、可调度节点上的 containerd systemd scope，以及允许该特权 sidecar、宿主机 cgroup 挂载和挂载传播的命名空间准入策略。上线前可执行 `dorisctl preflight -f cluster.yaml --operator-namespace doris --probe` 检查节点兼容性。
- **`be.conf` 配置**：将 `doris_cgroup_cpu_path` 留空或设为 `/doris-helper/cgroup`。Helper 包装脚本会保留 `be.conf` 中显式配置的正整数 `num_cores`，否则基于进程 CPU 亲和性与 cgroup `cpu.max` 自动计算（并禁用入口脚本的 `BE_CPU_LIMIT` 覆盖，防止改写计算值）。
- **内存统计**：BE 主进程留在原有容器内存域中并读取真实的 `memory.max`，Workload Group 工作线程共享该内存域并在 threaded 子 cgroup 中受 CPU 配额控制，无需额外手动覆盖数字 `mem_limit`。
- **关闭方式**：将 `enableWorkloadGroup` 设为 `false` 后，下一次 Pod 滚动更新会移除 `doris-cgroup-helper` sidecar、对应挂载与启动包装脚本。

Helper 事件及滚动卡住排障参见[非 Root 运行时、PVC 权限迁移与 cgroup Helper 排障](../doris-operator/status-and-troubleshooting.md#non-root-troubleshooting)。
