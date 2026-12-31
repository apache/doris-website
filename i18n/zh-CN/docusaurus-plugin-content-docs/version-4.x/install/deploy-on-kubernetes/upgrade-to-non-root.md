---
{
    "title": "在 Kubernetes 上升级到 Doris 非 root 镜像",
    "sidebar_label": "升级到非 root 镜像",
    "language": "zh-CN",
    "description": "使用 Doris Operator 26.0.1 将 Kubernetes 上的 Doris 集群从 root 镜像升级到非 root 镜像，检查节点参数、持久卷权限和初始化容器，按组件升级并验证原有数据。",
    "keywords": ["Doris Operator", "Kubernetes", "非 root 镜像", "集群升级", "PVC 权限", "fsGroup", "default-init"]
}
---

从 4.1.6（4.1 系列）和 4.2.0（4.2 系列）开始，Doris 为 FE、BE 和 MetaService（MS）同时提供 [Ubuntu 26.04 和 Red Hat UBI 9 两种镜像](intro.mdx#choose-image)。两种镜像默认都以非 root 用户 `doris`（UID/GID `10001:10001`）运行。

:::tip Doris Operator 27.0.0 及以后的版本
如果先[升级 Operator](upgrade-operator.md)，则不需要执行本页的步骤。将组件从 root 镜像换成非 root 镜像时，27.0.0 及以后的版本会在 Doris 启动前，自动让新用户可以访问 PVC 上已有的文件。具体行为，以及使用共享卷、NFS 或限制了 Pod 权限的命名空间时需要做的准备，参见 [Non-root images and existing volumes](https://github.com/apache/doris-operator/blob/27.0.0/doc/non-root-runtime.md#installation-and-upgrade)。
:::

**使用 Doris Operator 26.0.1 的集群无需先升级 Operator。** 从旧版 root 镜像升级前，请先检查以下两项。

- **旧数据能否写入。** 换镜像不会改变已有文件的属主。例如，旧 FE 创建的 `process.lock` 属于 `root:root`、权限为 `0644`，用户 `doris` 能读却不能写，FE 启动时会报权限错误。
- **BE 由谁初始化。** 26.0.1 默认用 BE 镜像启动特权初始化容器 `default-init`。它没有指定以 UID 0 运行，换镜像后可能无法修改节点参数，导致 Pod 卡在 Init 阶段。

这里改变的是容器进程的权限。Doris 的 SQL 账户和密码保持不变，无需重置 SQL `root` 密码。

## 1. 确认升级路径和现有数据

本文以[存算一体部署教程](integrated-storage-compute/install-doris-cluster.md)中的 `doriscluster-sample` 为例，从 4.1.5 升级到 4.1.6。命令中的命名空间 `doris` 和资源名称请替换为实际值。跨版本升级还要遵循[版本兼容性说明](../../admin-manual/cluster-management/upgrade.md#版本兼容性说明)。

```shell
kubectl config current-context
kubectl -n doris get doriscluster,sts,pod,pvc
kubectl -n doris get pvc -o custom-columns='NAME:.metadata.name,UID:.metadata.uid,PV:.spec.volumeName'
```

连接 FE，保存以下两条 SQL 的结果，以及一条能读到已有业务数据的查询和结果，供升级后比对。

```sql
SHOW FRONTENDS;
SHOW BACKENDS;
```

| 检查项 | 如何判断 |
| --- | --- |
| 成员地址 | 记录 FE 的 `Name`、`ClusterId` 和 BE 的 `BackendId`、`LastStartTime`。若 `Host` 是 IP 地址，请先[迁移到 FQDN 模式](integrated-storage-compute/migrate-to-fqdn.md)。新镜像在 `fe.conf` 省略 `enable_fqdn_mode` 时默认使用域名，直接切换可能使 FE 无法识别原成员。 |
| 数据卷 | 记录 PVC 的 UID、PV 名称和挂载路径。检查 FE 的 `doris-meta`、BE 的每个 `storage_root_path` 以及自定义日志和缓存目录。若持久数据放在 `emptyDir` 中，先迁移，否则重建 Pod 会丢失数据。 |
| 备份 | 备份原集群配置、凭据、FE 元数据和 BE 数据，确认有可恢复的备份。存算分离还应按原有备份策略保护 FoundationDB 和对象存储中的数据。 |

## 2. 准备节点和 Pod 权限 {#pod-settings}

新建集群也适用本节。先请节点管理员在每个可能运行 BE 的节点上设置 `vm.max_map_count` 不小于 `2000000`，关闭 swap，并确认容器打开文件数上限至少为 `60000`。下文会跳过默认初始化，26.0.1 同时会设置 `SKIP_CHECK_ULIMIT=true`，BE 启动时不再检查这些条件。

以下是存算一体集群的 BE 配置片段。请合并到原资源中，保留原来的副本数、卷定义、ConfigMap 和 Secret。`securityContext` 设置 Pod 的运行身份和卷访问组，`containerSecurityContext` 限制主容器的权限。

```yaml
spec:
  beSpec:
    image: apache/doris:be-4.1.6-ubuntu26.04
    skipDefaultSystemInit: true
    enableWorkloadGroup: false
    securityContext:
      runAsNonRoot: true
      runAsUser: 10001
      runAsGroup: 10001
      fsGroup: 10001
      seccompProfile:
        type: RuntimeDefault
    containerSecurityContext:
      privileged: false
      allowPrivilegeEscalation: false
      capabilities:
        drop: ["ALL"]
```

只有 BE 需要设置上例中的两个开关。`skipDefaultSystemInit: true` 跳过默认初始化。`enableWorkloadGroup: false` 避免 26.0.1 为配置 CPU 控制组而强制 BE 以特权模式运行。FE 和 MS 只需更换对应镜像并复制两个权限配置块。

| 部署模式 | 添加用户和权限设置的位置 | 添加两个 BE 字段的位置 |
| --- | --- | --- |
| 存算一体 `DorisCluster` | `spec.feSpec`、`spec.beSpec` | `spec.beSpec` |
| 存算分离 `DorisDisaggregatedCluster` | `spec.metaService`、`spec.feSpec`、`spec.computeGroups` 的每个计算组 | 每个计算组 |

**已有集群先准备配置，等对应组件升级时再提交。** 检查是否仍有容器级 `runAsUser: 0`、`runAsNonRoot: false` 或自定义 `systemInitialization`。容器级用户设置会覆盖 Pod 级设置，跳过默认初始化也不会移除自定义初始化容器。

### 检查已有的初始化容器 {#existing-init}

```shell
kubectl -n doris get sts doriscluster-sample-be \
  -o jsonpath='{.spec.template.spec.initContainers[*].name}{"\n"}'
```

若输出含 `default-init`，仅修改 `skipDefaultSystemInit` 不会自动清除 26.0.1 已写入 StatefulSet 的旧配置。需要在维护窗口一并处理，步骤见下文。存算分离请逐个检查计算组的 StatefulSet。

## 3. 分组件切换镜像

| 部署模式 | 升级顺序 |
| --- | --- |
| 存算一体 | 先 BE，确认旧数据可读，再 FE。详见[集群运维](integrated-storage-compute/cluster-operation.md#升级-doris-集群)。 |
| 存算分离 | 先 MS 和单独部署的 Recycler（如有），再逐个计算组升级 BE，最后 FE。参见[存算分离升级顺序](../../compute-storage-decoupled/upgrade.md#升级流程概览)。在原资源中逐项编辑，保留所有计算组及其 `uniqueId`。 |

如果用户 `10001` 能读写历史文件，且没有遗留的 `default-init`，可以按上述顺序逐个修改原资源。例如，执行 `kubectl -n doris edit doriscluster doriscluster-sample`，先更新 `spec.beSpec` 的镜像和权限，完成第 4 节的检查后再更新 `spec.feSpec`。存算分离请编辑对应的 `DorisDisaggregatedCluster`，不要用只包含一个计算组的列表覆盖其他计算组。

如果旧卷需要离线授权，或者仍有 `default-init`，先安排维护窗口。`fsGroup` 的效果取决于存储驱动，不能只看挂载目录是否可写，还要检查目录里的历史文件。

### 示例：单 FE、单 BE 集群的停机升级

:::warning
以下命令只适用于 1 个 FE、1 个 BE、1 个专用 Operator 副本的存算一体集群，期间服务会中断。共享 Operator 或多副本集群不要执行这些缩容命令。请按集群维护流程逐卷处理权限。
:::

**停写并备份。** 停止业务写入和导入，等待在途事务完成。确认 Operator 只管理本集群，下面的标签只匹配该 Operator，两个 StatefulSet 的 `WHEN_SCALED` 为 `Retain` 或未设置。若为 `Delete`，请停止操作，避免缩容时删除 PVC。

```shell
kubectl -n doris get pod -l control-plane=doris-operator
kubectl -n doris get sts doriscluster-sample-fe doriscluster-sample-be \
  -o custom-columns='NAME:.metadata.name,WHEN_SCALED:.spec.persistentVolumeClaimRetentionPolicy.whenScaled'
```

先暂停专用 Operator，避免它在维护期间重建 Pod。临时缩减 StatefulSet 的副本数，不要把 `DorisCluster` 的副本数改为 0，否则可能触发集群成员缩容。

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=3m &&
  kubectl -n doris scale sts doriscluster-sample-be --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod/doriscluster-sample-be-0 --timeout=8m &&
  kubectl -n doris scale sts doriscluster-sample-fe --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod/doriscluster-sample-fe-0 --timeout=8m
```

确认两个 Pod 都已退出，对同一停机时间点的 FE、BE 卷制作快照或冷备，验证备份可用后再修改权限。

**先升级 BE。** 解除 FE 卷的备份挂载，用原镜像恢复 FE。Operator 要等 FE 可用后才会启动 BE。旧 FE 还会创建属于 root 的文件，暂时保留 FE 卷的原权限。

```shell
kubectl -n doris scale sts doriscluster-sample-fe --current-replicas=0 --replicas=1 &&
  kubectl -n doris rollout status sts/doriscluster-sample-fe --timeout=15m
```

确认 FE 仍是原集群的 Master，原 BackendId 仍在。请存储管理员将每块 BE 数据卷单独挂载，给 `10001:10001` 授予目录访问权限和历史文件读写权限。下面的命令仅适用于已核对的独占 PVC，`/mnt/doris-volume` 表示维护环境中该卷的挂载根目录。不要对共享目录或宿主机父目录递归操作。

```shell
chown -Rh 10001:10001 /mnt/doris-volume
```

解除维护挂载后，执行 `kubectl -n doris edit doriscluster doriscluster-sample`。只修改 `spec.beSpec`，将 `image` 改为 `apache/doris:be-4.1.6-ubuntu26.04`，并加入第 2 节的权限设置和两个 BE 字段。

如果第 2 节查到的初始化容器只有 `default-init`，在 Operator 仍暂停、BE 副本数仍为 0 时移除旧条目。没有初始化容器时跳过此命令。若存在其他初始化容器，请先核对各自的用途和权限。

```shell
kubectl -n doris patch sts doriscluster-sample-be --type=json -p='[
  {"op":"test","path":"/spec/replicas","value":0},
  {"op":"test","path":"/spec/template/spec/initContainers/0/name","value":"default-init"},
  {"op":"remove","path":"/spec/template/spec/initContainers/0"}
]'
```

恢复 Operator，等 BE 使用新镜像启动。按第 4 节确认原 BE 恢复、旧数据可读后，再升级 FE。

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=0 --replicas=1
kubectl -n doris get sts,pod
```

**再升级 FE。** 保持 BE 运行和业务停写。再次暂停专用 Operator，只停止 FE。

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=3m &&
  kubectl -n doris scale sts doriscluster-sample-fe --current-replicas=1 --replicas=0 &&
  kubectl -n doris wait --for=delete pod/doriscluster-sample-fe-0 --timeout=8m
```

确认原 FE 元数据卷包含 `image/ROLE`。用相同方法为 `10001:10001` 授权，重点检查 `process.lock`、`bdb` 和 `image`。解除维护挂载后，编辑同一个 `DorisCluster`，将 `spec.feSpec.image` 改为 `apache/doris:fe-4.1.6-ubuntu26.04`，加入第 2 节的用户和权限设置。再将 Operator 副本数恢复为 1。

```shell
kubectl -n doris scale deploy doris-operator --current-replicas=0 --replicas=1
kubectl -n doris rollout status deploy/doris-operator
```

## 4. 验证升级结果

```shell
kubectl -n doris get doriscluster,pod,pvc
kubectl -n doris exec doriscluster-sample-be-0 -c be -- id
kubectl -n doris exec doriscluster-sample-fe-0 -c fe -- id
```

1. 等待 Operator 和已升级组件就绪，确认 Pod 使用目标镜像。已升级组件的 UID 和 GID 都应为 `10001`，原 PVC 的 UID 和 PV 名称应保持不变。
2. 重新执行 `SHOW FRONTENDS` 和 `SHOW BACKENDS`。确认成员身份和 Host 未变，已升级组件的版本正确，`Alive` 为 `true`。对重启过的 BE，还要确认 `LastStartTime` 已更新、`LastHeartbeat` 持续推进。
3. 逐行比对升级前的查询结果。全部组件升级完成后，在验证表中写入一条新记录并读回，再恢复业务写入。

BE 更换 IP 后，Pod 可能已经 Ready，FE 却仍显示旧进程的 `Alive=true`。如果读表报 1105（`no queryable replicas`），先等待新心跳，只重试查询，不要删除并重新添加 BE。

如果 FE 启动成空集群、卷标识变化或数据不符，请保持停写，先检查卷挂载、权限和 FQDN。需要回退时，使用原镜像和原配置，将同一时间点的备份成对恢复到空卷。不要让旧版本直接打开新版本写过的卷。恢复到备份时间点会丢失之后的写入。
