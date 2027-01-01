---
{
    "title": "集群运维",
    "language": "zh-CN",
    "description": "Doris 集群运维指南：服务扩缩容、滚动升级、CrashLoopBackOff 处理、Debug 模式启动、元数据恢复等 Kubernetes 环境集群管理操作。",
    "keywords": ["Doris 集群运维", "扩缩容", "滚动升级", "CrashLoopBackOff", "Debug 模式", "元数据恢复", "K8s", "Kubernetes"]
}
---

## 服务 Crash 情况下如何进入容器

在 K8s 环境中服务因为一些预期之外的事情会进入 `CrashLoopBackOff` 状态，通过 `kubectl get pod --namespace ${namespace}` 命令可以查看指定 namespace 下的 pod 状态和 pod_name。

在这种状态下，单纯通过 describe 和 logs 命令无法判定服务出问题的原因。当服务进入 `CrashLoopBackOff` 状态时，需要有一种机制允许部署服务的 pod 进入 `running` 状态方便用户通过 exec 进入容器内进行 debug。

Doris Operator 提供了 `Debug` 的运行模式，下面描述了当服务进入 `CrashLoopBackOff` 时如何进入 Debug 模式进行人工 Debug，以及解决后如何恢复到正常启动状态。

### 启动 Debug 模式

当服务一个 pod 进入 CrashLoopBackOff 或者正常运行过程中无法再正常启动时，通过以下步骤让服务进入 `Debug` 模式，进行手动启动服务查找问题。

1. **通过以下命令给运行有问题的 pod 进行添加 annnotation**

  ```shell
  kubectl annotate pod ${pod_name} --namespace ${namespace} apache.org.doris/runmode=debug
  ```

  当服务进行下一次重启时候，服务会检测到标识 `Debug` 模式启动的 annotation 就会进入 `Debug` 模式启动，pod 状态为 `running`。

2. **当服务进入 `Debug` 模式，此时服务的 pod 显示为正常状态，用户可以通过如下命令进入 pod 内部**

  ```shell
  kubectl --namespace ${namespace} exec -ti ${pod_name} bash
  ```
  
3. **`Debug` 下手动启动服务，当用户进入 pod 内部，通过修改对应配置文件有关端口进行手动执行 `start_xx.sh` 脚本，脚本目录为 `/opt/apache-doris/xx/bin` 下。**

  FE 需要修改 `query_port`，BE 需要修改 `heartbeat_service_port`，避免 `Debug` 模式下还能通过 service 访问到 crash 的节点导致误导流。

### 退出 Debug 模式

当服务定位到问题后需要退出 `Debug` 运行，此时只需要按照如下命令删除对应的 pod，服务就会按照正常的模式启动。

```shell
kubectl delete pod ${pod_name} --namespace ${namespace}
```

:::tip 提示  
**进入 pod 内部后，需要修改配置文件的端口信息，才能手动启动 相应的 Doris 组件**
- FE 需要修改默认路径为：`/opt/apache-doris/fe/conf/fe.conf` 的 `query_port=9030` 配置。
- BE 需要修改默认路径为：`/opt/apache-doris/be/conf/be.conf` 的 `heartbeat_service_port=9050` 配置。  
:::

## 服务扩缩容

Doris 在 K8s 之上的扩缩容可通过修改 DorisCluster 资源对应组件的 replicas 字段来实现。修改可直接编辑对应的资源，也可通过命令的方式。

### 获取 DorisCluster 资源

使用命令 `kubectl --namespace {namespace} get doriscluster` 获取已部署 DorisCluster (简称 dcr ) 资源的名称。本文中，我们以 `doris` 为 namespace.

```shell
kubectl --namespace doris get doriscluster
NAME                  FESTATUS    BESTATUS    CNSTATUS   BROKERSTATUS
doriscluster-sample   available   available
```

### 扩缩容资源

K8s 所有运维操作通过修改资源为最终状态，由 Operator 服务自动完成运维。扩缩容操作可通过 `kubectl --namespace {namespace}  edit doriscluster {dcr_name}` 直接进入编辑模式修改对应 spec 的 replicas 值，保存退出后 Doris Operator 完成运维，也可以通过如下命令实现不同组件的扩缩容。

#### FE 扩容

1. **查看当前 FE 服务数量**

  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=fe"
  NAME                       READY   STATUS    RESTARTS       AGE
  doriscluster-sample-fe-0   1/1     Running   0              10d
  ```

2. **扩容 FE**

  ```shell
  kubectl --namespace doris patch doriscluster doriscluster-sample --type merge --patch '{"spec":{"feSpec":{"replicas":3}}}'
  ```

3. **检测扩容结果**
  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=fe"
  NAME                       READY   STATUS    RESTARTS   AGE
  doriscluster-sample-fe-2   1/1     Running   0          9m37s
  doriscluster-sample-fe-1   1/1     Running   0          9m37s
  doriscluster-sample-fe-0   1/1     Running   0          8m49s
  ```

#### BE 扩容

1. **查看当前 BE 服务数量**

  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=be"
  NAME                       READY   STATUS    RESTARTS      AGE
  doriscluster-sample-be-0   1/1     Running   0             3d2h
  ```

2. **扩容 BE**

  ```shell
  kubectl --namespace doris patch doriscluster doriscluster-sample --type merge --patch '{"spec":{"beSpec":{"replicas":3}}}'
  ```

3. **检测扩容结果**
  ```shell
  kubectl --namespace doris get pods -l "app.kubernetes.io/component=be"
  NAME                       READY   STATUS    RESTARTS      AGE
  doriscluster-sample-be-0   1/1     Running   0             3d2h
  doriscluster-sample-be-2   1/1     Running   0             12m
  doriscluster-sample-be-1   1/1     Running   0             12m
  ```

### 节点缩容

:::caution 注意
**请先在 Doris 中下线 BE，再减少 `spec.beSpec.replicas`。** Doris Operator 不会迁移数据，它会同时停止超出新数量的所有 BE。如果 BE 使用持久卷，只存在于这些 BE 上的数据会不可用，直到您把数量改回原值。如果没有使用持久卷，这些数据会丢失。
:::

缩容通过减少对应组件的 `replicas` 实现，序号最大的 Pod 最先停止。例如，将 BE 从 4 个减为 3 个时，停止的是 `doriscluster-sample-be-3`。

| 组件 | 缩容方法 |
| --- | --- |
| BE | 先在 Doris 中下线。参见 [BE 缩容](#scale-in-be)。 |
| CN | 直接减少 `replicas`。只用于计算的 CN 不保存数据，但它缓存的远端数据会丢失，查询可能在一段时间内变慢。如果 `SHOW BACKENDS` 中的 `NodeRole` 是 `mix` 而不是 `computation`，说明该 CN 也保存数据，请像 BE 一样先下线。 |
| FE | 取决于 FE 的角色。参见 [FE 缩容](#scale-in-fe)。 |
| Broker | 直接减少 `replicas`。 |

#### BE 缩容 {#scale-in-be}

以下示例将 BE 从 4 个减为 3 个：

1. 确认所有 BE 存活，留下的 BE 有足够的磁盘空间，并且所有副本健康。第二条语句的 `Total` 行中，`HealthyNum` 与 `TabletNum` 相等即为健康。

   ```sql
   SHOW BACKENDS;
   SHOW PROC '/cluster_health/tablet_health';
   ```

2. 下线序号最大的 BE，地址使用 `SHOW BACKENDS` 中的 `Host` 和 `HeartbeatPort`。需要移除多个 BE 时，请选择序号最大的几个，地址之间用逗号分隔。

   ```sql
   ALTER SYSTEM DECOMMISSION BACKEND "doriscluster-sample-be-3.doriscluster-sample-be-internal.doris.svc.cluster.local:9050";
   ```

3. 重复执行 `SHOW BACKENDS`，直到列表中不再有这个 BE。`TabletNum` 表示 Doris 还需要迁移多少 tablet。在此期间不要停止该 BE。

4. 随后立即减少 `replicas`。如果该 BE 在此之前重启，它会重新加入 Doris 并再次分到数据。

   ```shell
   kubectl --namespace doris patch doriscluster doriscluster-sample --type merge --patch '{"spec":{"beSpec":{"replicas":3}}}'
   ```

被移除的 BE 的 PVC 会保留。确认不再需要后，请自行删除。

- **从 3 个 BE 继续减少：** 如果留下的 BE 放不下某张表的全部副本，Doris 会拒绝下线。这种情况一定会出现，因为集群有 3 个 BE 后，Doris 的内部表就会使用 3 副本。请先按 [Keep fewer than three BEs](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/scale_up_down.md#keep-fewer-than-three-bes) 降低副本数。
- **过早减少了 `replicas`：** 请改回原来的数量，并且不要删除任何 PVC。使用持久卷的 BE 会带着数据恢复。

#### FE 缩容 {#scale-in-fe}

本节适用于 Doris Operator 27.0.0 及以后的版本。减少 `spec.feSpec.replicas` 后的行为，取决于 `SHOW FRONTENDS` 中的 `Role`：

- **`OBSERVER`：** Operator 会从 Doris 中移除该 FE，删除它的 PVC，并停止它的 Pod。请不要自行移除该 FE。
- **`FOLLOWER`：** Operator 不做任何变更，并在 [`Reconciled` 状态](../doris-operator/status-and-troubleshooting.md#reconciled)中说明原因。只有半数以上的 Follower 存活时，Doris 才能工作，因此必须先从 Doris 中移除 Follower，再停止它的 Pod。

移除 Follower 前，请在 `SHOW FRONTENDS` 中确认所有 FE 存活，并找到 Master（`IsMaster`）。请保留奇数个 Follower，例如 1 个或 3 个。如果 Master 在留下的 FE 中，请按以下步骤操作。示例将 Follower 从 3 个减为 1 个，Master 是 `fe-0`：

1. 移除需要停止的 FE，地址使用 `SHOW FRONTENDS` 中的 `Host` 和 `EditLogPort`。

   ```sql
   ALTER SYSTEM DROP FOLLOWER "doriscluster-sample-fe-2.doriscluster-sample-fe-internal.doris.svc.cluster.local:9010";
   ALTER SYSTEM DROP FOLLOWER "doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local:9010";
   ```

2. 同时将 `replicas` 和 `electionNumber` 改为新的数量。Operator 会删除已移除 FE 的 PVC，并停止它们的 Pod。留下的 FE 会逐个重启。如果只留下 1 个 FE，它重启期间 Doris 不可用。

   ```shell
   kubectl --namespace doris patch doriscluster doriscluster-sample --type merge --patch '{"spec":{"feSpec":{"replicas":1,"electionNumber":1}}}'
   ```

如果 Master 在需要停止的 FE 中，请按 [Remove voting FEs](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/scale_up_down.md#remove-voting-fes) 操作。

## 升级 Doris 集群

如果要从 root 镜像切换到带 `-ubuntu26.04` 或 `-ubi9` 后缀的镜像，请先阅读[升级到非 root 镜像](../upgrade-to-non-root.md)。只修改 `image` 不会改变已有数据卷的文件权限。

Doris 集群整体升级需要先升级 BE，再升级 FE。Doris Operator 基于 Kubernetes 的 [滚动更新功能](https://kubernetes.io/docs/tutorials/kubernetes-basics/update/update-intro/) 实现每个组件的滚动平滑升级。

### 升级前注意事项

- 升级操作推荐在业务低峰期进行。

- 滚动升级过程中，会导致连接到被关闭节点的连接失效，造成请求失败，对于这类业务，推荐在客户端添加重试能力。

- 升级前可以阅读 [常规升级手册](../../../admin-manual/cluster-management/upgrade.md)，便于理解升级中的一些原理和注意事项。

- 升级前无法对数据和元数据的兼容性进行验证，因此集群升级一定要避免数据存在 单副本 情况 和 集群单 FE FOLLOWER 节点。

- 升级过程中会有节点重启，所以可能会触发不必要的集群均衡和副本修复逻辑，先通过以下命令关闭

```
admin set frontend config("disable_balance" = "true");
admin set frontend config("disable_colocate_balance" = "true");
admin set frontend config("disable_tablet_scheduler" = "true");
```

- Doris 升级请遵守不要跨两个及以上关键节点版本升级的原则，若要跨多个关键节点版本升级，先升级到最近的关键节点版本，随后再依次往后升级，若是非关键节点版本，则可忽略跳过。具体参考 [升级版本说明](../../../admin-manual/cluster-management/upgrade.md)

### 升级操作

升级过程节点类型顺序如下，如果某类型节点不存在则跳过：

```
  cn/be -> fe -> broker
```

建议依次修改对应集群组件的 `image` 然后 应用该配置，待当前类型的组件完全升级成功状态恢复正常后，再进行下一个类型节点的滚动升级。如果同时修改 BE 和 FE 的镜像，Doris Operator 27.0.0 及以后的版本会等所有 BE 都运行新镜像并就绪后，再更新 FE。

#### 升级 BE

如果保留了集群的 CRD（Doris Operator 定义了 `DorisCluster` 类型资源名称的简写）文件，则可以通过修改该配置文件并且 `kubectl apply` 的命令来进行升级。

1. 修改 `spec.beSpec.image`

   将 `apache/doris:be-2.1.8` 变为 `apache/doris:be-2.1.9`
  
2. 保存修改后应用本次修改进行 BE 升级：

   ```shell
   kubectl apply -f doriscluster-sample.yaml -n doris
   ```

也可通过 `kubectl edit dcr` 的方式直接修改。

1. 查看 namespace 为 'doris' 下的 dcr 列表，获取需要更新的 `cluster_name`

   ```shell
   $ kubectl get dcr -n doris
   NAME                  FESTATUS    BESTATUS    CNSTATUS
   Doriscluster-sample   available   available
   ```

2. 修改、保存并生效

   ```shell
   kubectl edit dcr doriscluster-sample -n doris
   ```
  
   进入文本编辑器后，将找到 `spec.beSpec.image` ，将 `apache/doris:be-2.1.8` 修改为 `apache/doris:be-2.1.9`

3. 查看升级过程和结果：

   ```shell
   kubectl get pod -n doris
   ```
  
当所有 Pod 都重建完毕进入 Running 状态后，升级完成。

#### 升级 FE

如果保留了集群的 crd（Doris-Operator 定义了 `DorisCluster` 类型资源名称的简写）文件，则可以通过修改该配置文件并且 `kubectl apply` 的命令来进行升级。

1. 修改 `spec.feSpec.image`

   将 `apache/doris:fe-2.1.8` 变为 `apache/doris:fe-2.1.9`

   ```shell
   vim doriscluster-sample.yaml
   ```

2. 保存修改后应用本次修改进行 be 升级：

   ```shell
   kubectl apply -f doriscluster-sample.yaml -n doris
   ```

也可通过 `kubectl edit dcr` 的方式直接修改。

1. 修改、保存并生效

   ```shell
   kubectl edit dcr doriscluster-sample -n doris
   ```

   进入文本编辑器后，将找到`spec.feSpec.image`，将 `apache/doris:fe-2.1.8` 修改为 `apache/doris:fe-2.1.9`

2. 查看升级过程和结果
   ```shell
   kubectl get pod -n doris
   ```
  
当所有 Pod 都重建完毕进入 Running 状态后，升级完成。

### 升级完成处理

#### 验证集群节点状态

通过  [访问 Doris 集群](install-config-cluster.md#访问配置) 文档提供的方式，通过 `mysql-client` 访问 Doris。

使用 `show frontends` 和 `show backends` 等 SQL 查看各个组件的 版本 和 状态。

```sql
show frontends\G;
*************************** 1. row ***************************
              Name: fe_13c132aa_3281_4f4f_97e8_655d01287425
              Host: doriscluster-sample-fe-0.doriscluster-sample-fe-internal.doris.svc.cluster.local
       EditLogPort: 9010
          HttpPort: 8030
         QueryPort: 9030
           RpcPort: 9020
ArrowFlightSqlPort: -1
              Role: FOLLOWER
          IsMaster: false
         ClusterId: 1779160761
              Join: true
             Alive: true
 ReplayedJournalId: 2422
     LastStartTime: 2024-02-19 06:38:47
     LastHeartbeat: 2024-02-19 09:31:33
          IsHelper: true
            ErrMsg:
           Version: doris-2.1.0
  CurrentConnected: Yes
*************************** 2. row ***************************
              Name: fe_f1a9d008_d110_4780_8e60_13d392faa54e
              Host: doriscluster-sample-fe-2.doriscluster-sample-fe-internal.doris.svc.cluster.local
       EditLogPort: 9010
          HttpPort: 8030
         QueryPort: 9030
           RpcPort: 9020
ArrowFlightSqlPort: -1
              Role: FOLLOWER
          IsMaster: true
         ClusterId: 1779160761
              Join: true
             Alive: true
 ReplayedJournalId: 2423
     LastStartTime: 2024-02-19 06:37:35
     LastHeartbeat: 2024-02-19 09:31:33
          IsHelper: true
            ErrMsg:
           Version: doris-2.1.0
  CurrentConnected: No
*************************** 3. row ***************************
              Name: fe_e42bf9da_006f_4302_b861_770d2c955a47
              Host: doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local
       EditLogPort: 9010
          HttpPort: 8030
         QueryPort: 9030
           RpcPort: 9020
ArrowFlightSqlPort: -1
              Role: FOLLOWER
          IsMaster: false
         ClusterId: 1779160761
              Join: true
             Alive: true
 ReplayedJournalId: 2422
     LastStartTime: 2024-02-19 06:38:17
     LastHeartbeat: 2024-02-19 09:31:33
          IsHelper: true
            ErrMsg:
           Version: doris-2.1.0
  CurrentConnected: No
3 rows in set (0.02 sec)
```

若 FE 节点 `alive` 状态为 true，且 `Version` 值为新版本，则该 FE 节点升级成功。

```sql
show backends\G;
*************************** 1. row ***************************
              BackendId: 10002
                   Host: doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local
          HeartbeatPort: 9050
                 BePort: 9060
               HttpPort: 8040
               BrpcPort: 8060
     ArrowFlightSqlPort: -1
          LastStartTime: 2024-02-19 06:37:56
          LastHeartbeat: 2024-02-19 09:32:43
                  Alive: true
   SystemDecommissioned: false
              TabletNum: 14
       DataUsedCapacity: 0.000
     TrashUsedCapcacity: 0.000
          AvailCapacity: 12.719 GB
          TotalCapacity: 295.167 GB
                UsedPct: 95.69 %
         MaxDiskUsedPct: 95.69 %
     RemoteUsedCapacity: 0.000
                    Tag: {"location" : "default"}
                 ErrMsg:
                Version: doris-2.1.0
                 Status: {"lastSuccessReportTabletsTime":"2024-02-19 09:31:48","lastStreamLoadTime":-1,"isQueryDisabled":false,"isLoadDisabled":false}
HeartbeatFailureCounter: 0
               NodeRole: mix
*************************** 2. row ***************************
              BackendId: 10003
                   Host: doriscluster-sample-be-1.doriscluster-sample-be-internal.doris.svc.cluster.local
          HeartbeatPort: 9050
                 BePort: 9060
               HttpPort: 8040
               BrpcPort: 8060
     ArrowFlightSqlPort: -1
          LastStartTime: 2024-02-19 06:37:35
          LastHeartbeat: 2024-02-19 09:32:43
                  Alive: true
   SystemDecommissioned: false
              TabletNum: 8
       DataUsedCapacity: 0.000
     TrashUsedCapcacity: 0.000
          AvailCapacity: 12.719 GB
          TotalCapacity: 295.167 GB
                UsedPct: 95.69 %
         MaxDiskUsedPct: 95.69 %
     RemoteUsedCapacity: 0.000
                    Tag: {"location" : "default"}
                 ErrMsg:
                Version: doris-2.1.0
                 Status: {"lastSuccessReportTabletsTime":"2024-02-19 09:31:43","lastStreamLoadTime":-1,"isQueryDisabled":false,"isLoadDisabled":false}
HeartbeatFailureCounter: 0
               NodeRole: mix
*************************** 3. row ***************************
              BackendId: 11024
                   Host: doriscluster-sample-be-2.doriscluster-sample-be-internal.doris.svc.cluster.local
          HeartbeatPort: 9050
                 BePort: 9060
               HttpPort: 8040
               BrpcPort: 8060
     ArrowFlightSqlPort: -1
          LastStartTime: 2024-02-19 08:50:36
          LastHeartbeat: 2024-02-19 09:32:43
                  Alive: true
   SystemDecommissioned: false
              TabletNum: 0
       DataUsedCapacity: 0.000
     TrashUsedCapcacity: 0.000
          AvailCapacity: 12.719 GB
          TotalCapacity: 295.167 GB
                UsedPct: 95.69 %
         MaxDiskUsedPct: 95.69 %
     RemoteUsedCapacity: 0.000
                    Tag: {"location" : "default"}
                 ErrMsg:
                Version: doris-2.1.0
                 Status: {"lastSuccessReportTabletsTime":"2024-02-19 09:32:04","lastStreamLoadTime":-1,"isQueryDisabled":false,"isLoadDisabled":false}
HeartbeatFailureCounter: 0
               NodeRole: mix
3 rows in set (0.01 sec)
```

若 BE 节点 `alive` 状态为 true，且 `Version` 值为新版本，则该 BE 节点升级成功

#### 恢复集群副本同步和均衡

在确认各个节点状态无误后，执行以下 SQL 恢复集群均衡和副本修复：

```sql
admin set frontend config("disable_balance" = "false");
admin set frontend config("disable_colocate_balance" = "false");
admin set frontend config("disable_tablet_scheduler" = "false");
```

## FE 使用 metadata_failure_recovery 模式启动

FE 把元数据存放在 BDB JE 中，并复制到所有 FE。选出 Master 需要过半数 Follower 的投票。当过半数的 Follower 同时丢失元数据时，例如它们的 PVC 随所在节点一起丢失，就无法选出 Master，集群停止服务。在 `metadata_failure_recovery` 模式下，一个 Follower 会重置 BDB JE 复制组，使自己成为唯一的成员，并以 Master 身份启动。其他 FE 再从它重建。

:::caution 注意
- 只有在无法选出 Master 时才使用这个模式。Master 正常运行时，丢失元数据的 FE 不需要这个模式：删除这个 FE 的 PVC 和 Pod 即可。StatefulSet 会重新创建两者，FE 启动时从 Master 复制元数据。
- 只存在于其他 FE 上的元数据会丢失。
- 这个模式无法修复 Pod IP 已经变化的 IP 模式 FE：在这个模式下，FE 不会更新元数据中自己的地址。
:::

在 Kubernetes 上，没有 Master 的集群有以下表现：

- 序号为 0 的 FE Pod 如果以空元数据启动，会等待 Master 60 秒；没有 Master 应答时，它会创建一个新的空集群。这个 FE 会报告就绪，FE Service 会把客户端连接转发给它，其他以空元数据启动的 FE 也可能加入它。
- 这种新集群中的 FE 使用相同的复制组名称，地址也与被替换的 FE 相同。如果它们在恢复过程中运行，就会参与选举，还可能被加入恢复后 FE 的复制组，此后所有元数据写入都会失败，报 `InsufficientReplicasException`。第 4 步会停止这些 FE。
- 启动脚本只检查 Pod 上是否有注解 `selectdb.com.doris/recovery`，不看它的值，所以写成 `false` 也会以恢复模式启动。只要这个注解还在 Pod 上，这个 FE 容器每次重启都会再次重置复制组。如果此时其他 FE 在运行，集群会分裂成两个集群，各有一个 Master。

下面的示例使用命名空间 `doris` 和集群 `doriscluster-sample`，并从 `doriscluster-sample-fe-1` 恢复。

### 第 1 步：选定用于恢复的 FE

1. 查看一个 BE 和每个 FE 的集群 ID：

   ```shell
   kubectl -n doris exec doriscluster-sample-be-0 -c be -- cat /opt/apache-doris/be/storage/cluster_id
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- cat /opt/apache-doris/fe/doris-meta/image/VERSION
   ```

   只有 `clusterId` 与 BE 的集群 ID 相同的 FE 才有这个集群的元数据。没有这个文件的 FE 没有元数据；`clusterId` 不同的 FE 属于一个新的空集群。

2. 在这些 FE 中只保留 Follower，即序号小于 FE 的 `electionNumber`（默认为 3）的 Pod，它们的 `/opt/apache-doris/fe/doris-meta/image/ROLE` 显示 `role=FOLLOWER`。不能从 Observer 恢复：它的 FE 会报 `Current node is not in the electable_nodes list` 并退出。

3. 查看这些 Follower 各自最后的 VLSN，选择值最大的一个：

   ```shell
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- bash -c 'cd /opt/apache-doris/fe/doris-meta/bdb && f=$(ls *.jdb | tail -n 2 | head -n 1) && $JAVA_HOME/bin/java -cp "$(ls /opt/apache-doris/fe/lib/je-*.jar)" com.sleepycat.je.util.DbPrintLog -h . -r -q -s 0x${f%.jdb} | grep -o "<vlsn v=\"[0-9]*\"" | tail -n 1 | sed "s/[^0-9]//g"'
   ```

   这条命令只读取元数据，FE 运行时也可以执行。不要比较 FE 容器启动时打印的 `VLSN` 日志：这些日志在副本连接时写下，不能说明各个 FE 的元数据新到什么程度。

如果容器重启太频繁，来不及执行这些命令，可以先按第 4 步让它的 Pod 进入 Debug 模式。

### 第 2 步：备份元数据

把选定 FE 以及其他所有仍有这个集群元数据的 FE 的元数据从 Pod 中复制出来：

```shell
kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- tar -C /opt/apache-doris/fe -czf - doris-meta > doriscluster-sample-fe-1-doris-meta.tar.gz
```

### 第 3 步：按需调大启动超时

如果 FE 启动所需的时间超过[启动探测超时](install-config-cluster.md#启动探测超时配置)（至少 360 秒），kubelet 会在 FE 启动完成前重启容器。这时先调大 `DorisCluster` 资源中 FE 的 `startTimeout`。修改后，FE Pod 会逐个重启；在没有 Master 的集群中，滚动更新会停在第一个 Pod，因为这个 FE 无法就绪。删除选定 FE 的 Pod（不要删除它的 PVC），让 Pod 以新的超时时间重新创建：

```shell
kubectl -n doris delete pod doriscluster-sample-fe-1
```

请在手动添加任何注解之前完成这一步：Pod 重新创建后，手动添加的注解会丢失。

### 第 4 步：停止其他 FE

让除选定 FE 之外的每个 FE Pod 进入 [Debug 模式](#启动-debug-模式)，并停止其中的 FE：

```shell
kubectl -n doris annotate pod doriscluster-sample-fe-0 apache.org.doris/runmode=debug
kubectl -n doris exec doriscluster-sample-fe-0 -c fe -- /opt/apache-doris/fe/bin/stop_fe.sh
```

容器会以 Debug 模式重启，运行 `doris-debug` 而不是 FE。正在等待重启（`CrashLoopBackOff`）的容器会在下次启动时进入 Debug 模式。Debug 模式只能阻止有元数据的 FE 启动。没有元数据的 FE Pod 会不断重启，这不会造成影响，除非它是 FE 0（见上文）：FE 0 创建新集群之后，也要让它进入 Debug 模式。

确认除选定 FE 外，没有 Pod 在运行 FE。对已停止的 FE，下面的命令输出 `0`：

```shell
kubectl -n doris exec doriscluster-sample-fe-0 -c fe -- bash -c "ps -eo args | grep '[o]rg.apache.doris.DorisFE' | wc -l"
```

### 第 5 步：以恢复模式启动选定的 FE

1. 给选定 FE 的 Pod 添加注解：

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 selectdb.com.doris/recovery=true
   ```

2. 等待容器看到这个注解。kubelet 一般在一分钟内更新这个文件：

   ```shell
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- cat /etc/podinfo/annotations
   ```

3. 重启 FE 容器。不要删除 Pod，否则注解会随之消失：

   ```shell
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- /opt/apache-doris/fe/bin/stop_fe.sh
   ```

4. 确认 FE 以恢复模式启动：

   ```shell
   kubectl -n doris logs doriscluster-sample-fe-1 -c fe | grep "start with meta run start_fe.sh"
   ```

   输出的最后一行在启动参数中列出了 `--metadata_failure_recovery`：

   ```text
   [Tue Dec 22 05:34:44 UTC 2026] start with meta run start_fe.sh with additional options: '--console --metadata_failure_recovery'
   ```

### 第 6 步：检查恢复后的 FE

Pod 就绪后连接它的 FE，例如执行 `kubectl -n doris exec -it doriscluster-sample-fe-1 -c fe -- mysql -h127.0.0.1 -P9030 -uroot`（如果 `root` 设置了密码，加上 `-p`），然后检查：

- `SHOW FRONTENDS`：这个 FE 的 `IsMaster` 为 `true`，其他 FE 的 `Alive` 为 `false`。
- `SHOW BACKENDS`：各个 BE 的 `Alive` 为 `true`。
- 能查询到业务数据，写入（例如向测试表 `INSERT` 一行）能够成功。

如果写入卡住，并且 `kubectl -n doris logs doriscluster-sample-fe-1 -c fe | grep InsufficientReplicasException` 能找到日志，说明有其他 FE 在运行并加入了复制组。按第 4 步停止它，再按第 5 步第 3 项重新启动这个 FE 容器。

### 第 7 步：删除注解并重启 FE

1. 删除注解。改成 `false` 没有用，因为启动脚本不看它的值：

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 selectdb.com.doris/recovery-
   ```

2. 在容器中执行 `cat /etc/podinfo/annotations`，直到注解消失，然后按第 5 步用 `stop_fe.sh` 重启 FE 容器。

3. 按第 5 步检查启动日志：这次的启动参数只有 `--console`，FE 重新以 Master 身份启动。

### 第 8 步：重建其他 FE

同时重建其他所有 FE，包括 Follower 和 Observer：先删除存放它们元数据的 PVC，再删除它们的 Pod。它们的元数据属于旧的复制组或新的空集群，恢复后的 FE 不会接受。同时重建时，重建后的 FE 通过 FE Service 只能连到恢复后的 FE。

```shell
kubectl -n doris get pod doriscluster-sample-fe-0 -o jsonpath='{.spec.volumes[*].persistentVolumeClaim.claimName}'
kubectl -n doris delete pvc meta-doriscluster-sample-fe-0 meta-doriscluster-sample-fe-2 --wait=false
kubectl -n doris delete pod doriscluster-sample-fe-0 doriscluster-sample-fe-2 --grace-period=5
```

第一条命令列出一个 Pod 的 PVC。Debug 模式下的 Pod 不响应 `SIGTERM`，设置较短的宽限期可以免去等满整个宽限期。StatefulSet 会重新创建 Pod 和 PVC，新的 Pod 不带 Debug 模式注解。每个 FE 启动时，启动脚本会把它重新登记到 Master，FE 随后从 Master 复制元数据。它在 `SHOW FRONTENDS` 中的那一行会保留，因此不需要执行 `ALTER SYSTEM DROP FOLLOWER` 或 `DROP OBSERVER`。执行 `SHOW FRONTENDS`，直到每个 FE 的 `Alive` 都为 `true`，且 `ReplayedJournalId` 与 Master 接近。
