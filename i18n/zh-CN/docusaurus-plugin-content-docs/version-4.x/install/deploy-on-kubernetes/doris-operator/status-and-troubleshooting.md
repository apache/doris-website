---
{
    "title": "Doris Operator 状态与排障",
    "sidebar_label": "状态与排障",
    "language": "zh-CN",
    "description": "介绍 Doris Operator 的状态字段、集群健康度，以及 Doris on Kubernetes 的常用排障路径。",
    "keywords": ["Doris Operator 排障", "status", "clusterHealth", "DorisCluster", "DorisDisaggregatedCluster", "Kubernetes"]
}
---

Doris Operator 会把组件状态写入 Doris 自定义资源的 `status` 字段。排查 Doris on Kubernetes 问题时，建议先查看 CR 状态，再继续查看 Operator 日志、Kubernetes 资源和 Doris 组件日志。

## 查看资源状态

存算一体集群使用 `DorisCluster`，通常简写为 `dcr`：

```shell
kubectl get dcr -n ${namespace}
kubectl describe dcr ${cluster_name} -n ${namespace}
```

存算分离集群使用 `DorisDisaggregatedCluster`，通常简写为 `ddc`：

```shell
kubectl get ddc -n ${namespace}
kubectl describe ddc ${cluster_name} -n ${namespace}
```

如果 CR 显示组件未就绪，再继续查看底层资源：

```shell
kubectl get pod,sts,svc,pvc -n ${namespace}
kubectl get event -n ${namespace} --sort-by=.lastTimestamp
```

## DorisCluster 状态

`DorisCluster.status` 按组件汇总：

| 字段 | 说明 |
| --- | --- |
| `feStatus` | FE 状态 |
| `beStatus` | BE 状态 |
| `cnStatus` | CN 状态 |
| `brokerStatus` | Broker 状态 |

每个组件状态通常包含：

| 字段 | 说明 |
| --- | --- |
| `accessService` | 组件对外访问 Service |
| `runningInstances` | 正在运行的实例 |
| `creatingInstances` | 正在创建的实例 |
| `failedInstances` | 失败实例 |
| `componentCondition.phase` | 当前组件阶段 |
| `componentCondition.reason` | 当前阶段原因 |
| `componentCondition.message` | 可读状态说明 |

常见 phase 包括：

| Phase | 含义 |
| --- | --- |
| `available` | 组件可用 |
| `reconciling` | Operator 正在收敛资源 |
| `waitScheduling` | 正在等待调度或依赖资源就绪 |
| `haveMemberFailed` | 至少存在一个失败实例 |
| `initializing` | 组件初始化中 |
| `upgrading` | 组件升级中 |
| `scaling` | 组件扩缩容中 |
| `restarting` | 组件重启中 |

## DorisDisaggregatedCluster 状态

`DorisDisaggregatedCluster.status` 包含组件状态和整体健康度。

| 字段 | 说明 |
| --- | --- |
| `metaServiceStatus` | MetaService 状态 |
| `feStatus` | FE 状态 |
| `computeGroupStatuses` | ComputeGroup 状态列表 |
| `clusterHealth` | 集群整体健康度 |
| `observedGeneration` | Operator 已观察到的资源版本 |

`clusterHealth` 反映整体可用性：

| 字段 | 说明 |
| --- | --- |
| `health` | 整体健康度，例如 `green`、`yellow`、`red` |
| `feAvailable` | FE 是否可用 |
| `cgCount` | ComputeGroup 数量 |
| `cgAvailableCount` | 可用 ComputeGroup 数量 |
| `cgFullAvailableCount` | 所有 Pod 都可用的 ComputeGroup 数量 |

| Health | 含义 |
| --- | --- |
| `green` | 核心组件可用，ComputeGroup 可用情况符合预期 |
| `yellow` | 集群部分可用，但尚未完全就绪 |
| `red` | 核心组件不可用，或可用 ComputeGroup 数量不足 |

ComputeGroup 的 phase 可能包括 `Ready`、`Reconciling`、`Scaling`、`Decommissioning`、`ScaleDownFailed`、`Suspended`。

## 推荐排障路径

建议按下面的顺序推进：

![Recommended troubleshooting path](/images/doris-operator/mermaid/14-troubleshooting-path.jpg)

## 常见入口

### Pod 长时间 Pending

常见原因：

- 节点 CPU 或内存不足。
- 节点选择器、亲和性或容忍配置不匹配。
- PVC 绑定失败。

```shell
kubectl describe pod ${pod_name} -n ${namespace}
kubectl get event -n ${namespace} --sort-by=.lastTimestamp
kubectl get pvc -n ${namespace}
```

### PVC 无法绑定

常见原因：

- StorageClass 不存在。
- 存储容量不足。
- 访问模式不匹配。

```shell
kubectl get storageclass
kubectl describe pvc ${pvc_name} -n ${namespace}
```

### 组件反复重启

常见原因：

- Doris 启动配置错误。
- 端口冲突或 FQDN 配置不正确。
- 存储权限或挂载路径异常。
- JVM 或系统参数不满足要求。

```shell
kubectl logs ${pod_name} -n ${namespace}
kubectl describe pod ${pod_name} -n ${namespace}
```

如果 Pod 处于 `CrashLoopBackOff` 且普通日志不足以定位问题，可以参考集群运维文档中的 Debug 流程进入容器排查。

### Service 无法访问

常见原因：

- 把 internal Service 当作外部访问入口。
- Service 类型与访问环境不匹配。
- Pod 未 Ready，导致 Endpoints 为空。
- 云厂商 LoadBalancer 创建失败。

```shell
kubectl get svc -n ${namespace}
kubectl get endpoints -n ${namespace}
kubectl describe svc ${service_name} -n ${namespace}
```

### 配置变更未生效

常见原因：

- ConfigMap 已更新，但组件未重启。
- ConfigMap key 与组件要求不匹配。
- CR 未正确引用 ConfigMap。
- 挂载路径与配置文件路径不一致。

```shell
kubectl get configmap -n ${namespace}
kubectl describe dcr ${cluster_name} -n ${namespace}
kubectl describe ddc ${cluster_name} -n ${namespace}
```

对存算一体集群，如果预期核心 ConfigMap 变更后自动触发滚动重启，需要确认是否配置了 `enableRestartWhenConfigChange`。

### authSecret 配置问题

Doris Operator 在执行节点注册、缩容、下线等管理动作时，可能需要使用 Doris 管理凭证。`authSecret` 配置错误会导致这些动作无法完成。

常见原因：

- 引用的 Secret 不存在或命名空间错误。
- Secret 类型或 key 不正确。
- 用户名或密码与 Doris 管理账号不一致。
- 管理账号缺少必要权限。

```shell
kubectl get secret ${auth_secret_name} -n ${namespace}
kubectl describe dcr ${cluster_name} -n ${namespace}
kubectl describe ddc ${cluster_name} -n ${namespace}
kubectl logs deployment/${operator_deployment_name} -n ${operator_namespace}
```

如果集群已设置 root 密码，或者使用了非默认管理账号，需要确认 `authSecret` 与实际 Doris 凭证一致。

#### 存算分离集群中 BE 因凭据错误无法注册

以下步骤适用于使用 `authSecret` 登录 FE、通过 SQL 注册节点的 BE 镜像（例如 Doris 4.1.5）。

| 现象 | 排查方向 |
|------|----------|
| Pod 事件出现 `FailedMount`，提示 Secret 不存在 | 检查 Secret 名称及命名空间；Secret 必须与集群位于同一命名空间 |
| BE 注册日志持续出现 `Access denied` / `1045`，节点未加入 | 检查 Secret 的 `username`、`password` 是否与数据库一致；脚本先尝试 root 空密码，单次报错不一定表示后续凭据认证失败 |
| 使用管理账户可以登录 FE，但节点管理 SQL 被拒绝 | 检查账户是否具备所需节点管理权限 |
| Secret 已修正，但 BE 仍使用旧凭据注册失败 | 启动脚本已将凭据读入变量，注册重试不会重新读取 Secret |

先查看目标 BE Pod 的事件和注册日志：

```shell
kubectl describe pod ${be_pod_name} -n ${namespace}
kubectl logs ${be_pod_name} -c compute -n ${namespace}
```

恢复步骤：

1. 按 [配置认证](../separating-storage-compute/config-cluster.md) 修正 Secret 及 `spec.authSecret` 引用。Secret 类型为 `kubernetes.io/basic-auth`，包含 `username` 和 `password`。如果 root 已设置密码，使用已有的有效账户，或由管理员预先创建并授权管理账户；更新 Secret 不会修改数据库密码。
2. 从能够访问 FE 的环境使用同一账户连接 FE，验证密码及 `SHOW BACKENDS` 等所需管理操作。以下命令通过提示输入密码，`${fe_query_port}` 为 FE 查询端口（默认 9030）：

   ```shell
   mysql -h ${fe_host} -P ${fe_query_port} -u ${management_user} -p
   ```

3. 如果 BE 仍因旧凭据注册失败，逐个重建这些 Pod，使启动脚本重新读取 Secret。`${be_pod_name}` 必须是已确认注册失败的目标 Pod，不要批量重启正常运行的计算组：

   ```shell
   kubectl delete pod ${be_pod_name} -n ${namespace}
   ```

4. 等待 StatefulSet 重建该 Pod、Pod 恢复 Ready，并在 FE 执行以下 SQL，确认对应节点已加入且 `Alive` 为 `true`，再处理下一个失败 Pod：

   ```sql
   SHOW BACKENDS;
   ```

### ComputeGroup 缩容未完成

在存算分离集群中，ComputeGroup 缩容可能长时间停留在 `Decommissioning` 或 `ScaleDownFailed`。

常见原因：

- Doris 元数据层 decommission 尚未完成。
- FE 不可用。
- 管理凭证错误。
- 目标节点仍有数据迁移或清理任务。

```shell
kubectl describe ddc ${cluster_name} -n ${namespace}
kubectl logs deployment/${operator_deployment_name} -n ${operator_namespace}
```

必要时还需要进入 Doris 查看对应节点和 ComputeGroup 的状态。

## Operator 日志

当 CR 状态不足以说明具体原因时，应查看 Doris Operator 日志：

```shell
kubectl get pod -n ${operator_namespace}
kubectl logs ${operator_pod_name} -n ${operator_namespace}
```

## 非 Root 运行时、PVC 权限迁移与 cgroup Helper 排障 {#non-root-troubleshooting}

:::note 版本要求
本节涉及的命令、状态条件和字段适用于 **26.0.1 之后发布的 Doris Operator**。官方发布的 Doris 4.1.5 和 4.2.0 运行时镜像仍以 root 运行；官方非 root 镜像（默认 UID/GID `10001`）来自 Doris `master`（`apache/doris#70821`，计划于后续 Doris 4.2.x 版本提供），或基于 Doris 运行时 Dockerfile 自行构建。
:::

### 部署或升级前运行 `dorisctl preflight`

从对应版本的 `doris-operator` 发布包中获取 `dorisctl`，或在对应版本的 `apache/doris-operator` 源码目录中通过 `go install ./cmd/dorisctl` 或 `make release-cli VERSION=<version>` 构建，并用 `dorisctl --version` 核对版本。随后在上线非 root 工作负载前运行 `dorisctl preflight`，验证镜像身份、节点内核参数、Pod 准入策略及 cgroup v2 / CPU controller 支持：

```shell
dorisctl preflight -f cluster.yaml --operator-namespace doris --probe
```

- 预检会输出四种结果级别：
  - `PASS`：已验证通过。
  - `ADVICE`：非阻塞提示或警告（例如节点未达标时使用 `skipDefaultSystemInit: true`、非 root 自定义 `systemInitialization`、保留的存量策略注解，或集群当前的 `status.conditions` 如 `Reconciled=False` / `VolumePermissionMigration=True`）。
  - `PENDING`：缺少验证证据（例如镜像 UID/GID 未解析、Operator 版本未知或已有 PVC 内容尚未核查）。
  - `BLOCKED`：确认存在会阻塞部署或准入的问题。
- 添加 `--require-verified` 可在存在 `PENDING` 或 `BLOCKED` 项时返回非 0 退出码；添加 `-o json` 可输出结构化结果。

### 查看 `status.conditions`

26.0.1 之后发布的 Doris Operator 会将等待中或受阻的组件状态写入 `DorisCluster` / `DorisDisaggregatedCluster` 的 `status.conditions`（同时记录同名原因的 Warning 事件）：

```shell
kubectl get dcr ${cluster_name} -n ${namespace} -o jsonpath='{range .status.conditions[*]}{.type}={.status} {.reason}: {.message}{"\n"}{end}'
# 存算分离集群请将 dcr 替换为 ddc
```

常见与非 root 及滚动更新相关的条件包括：

- `Reconciled=False`：`ImageIdentityPending`、`ImageIdentityBlocked`、`VolumePermissionMigrationBlocked`、`WorkloadGroupHelperBlocked` 或 `InvalidConfiguration`（消息中会指明受影响的 spec 字段，例如 `spec.beSpec` 或 `spec.computeGroups[cg1]`）。
- `VolumePermissionMigration=True`：`InProgress` 或 `PodWaiting`（指明正在等待的迁移 Pod 与容器，并伴随 `VolumePermissionMigrationWaiting` Warning 事件）。

### PVC 权限迁移排障

Doris Operator 在业务命名空间中通过 `doris-volume-migration-<hash>` ConfigMap（`progress.json`）跟踪 PVC 权限迁移进度：

```shell
kubectl get configmap -n ${namespace} | grep doris-volume-migration
kubectl get event -n ${namespace} --sort-by=.lastTimestamp
```

迁移受阻或失败的常见原因：

- **滚动前准入被拒（`VolumePermissionMigrationBlocked`）**：首次触发迁移滚动前，Operator 会向 API Server dry-run 新 revision 的 Pod。如果准入拒绝，StatefulSet 会保持原模板不变且不会写入 PVC 保护或迁移状态；请修正准入策略、改用 `VerifyOnly` 或恢复原镜像。
- **`Auto` 模式下执行非 root → 非 root UID/GID 切换**：`Auto` 仅修复 root 到非 root 的切换。请由存储管理员外部准备卷权限，并配置 `volumePermissionMigration.mode: VerifyOnly` 及数字 `source`、`target` `{uid, gid}`。
- **NFS `root_squash`、服务端 ACL 或 Restricted Pod Security**：无论是 root 还是特权容器，都无法绕过 NFS `root_squash` 或禁止一切 UID `0` 容器的准入策略。请在存储服务端按目标数字 UID/GID 准备目录权限并改用 `mode: VerifyOnly`。若 `check-volume-permissions` 在旧 Pod 尚未退出期间新写入的文件上校验失败，请查看该容器日志或 termination message 中报告的首个阻塞路径，重新准备该卷后删除等待中的 Pod 即可立即重试。
- **Restricted 命名空间拦截镜像身份探测 Pod（`ImageIdentityBlocked`）**：请显式配置数字 `runAsUser`、`runAsGroup`（以及满足 `restricted` 要求的安全上下文），避免 Operator 启动镜像身份探测 Pod。
- **回滚**：若所有受影响 ordinal 的旧 Pod 均未变动，直接恢复原 CR 即可取消迁移。若已有旧 Pod 被替换，请先停止正在进行的修复，按原 UID/GID 准备 PVC 权限，再声明反向 `VerifyOnly` 迁移，同时保留原 PVC 和进度 ConfigMap。

### 非 Root Workload Group Helper（`doris-cgroup-helper`）诊断

在非 root BE、CN 或计算组上开启 `enableWorkloadGroup: true` 时，Doris Operator 会先对 Pod 模板执行 dry-run，并在下发新/更新的 Helper 时记录 `WorkloadGroupHelperAttached` 事件。如果准入拒绝或改写了 Helper，或者滚动更新停滞（首个替换 Pod 无法变为 Ready），请检查 `status.conditions`、事件与容器日志：

```shell
kubectl get event -n ${namespace} --sort-by=.lastTimestamp
kubectl logs ${pod_name} -c doris-cgroup-helper -n ${namespace}
kubectl logs ${pod_name} -n ${namespace}
```

| 事件 / 状态条件原因或诊断前缀 | 排查方向 |
| --- | --- |
| 事件 / 状态条件原因 `WorkloadGroupHelperBlocked`（消息前缀 `HelperAdmissionBlocked`） | 查看 `Reconciled=False` 条件及原因为 `WorkloadGroupHelperBlocked` 的 Warning 事件，其中附带 Kubernetes API 准入响应（确认命名空间准入策略允许特权可重启 init sidecar、宿主机 cgroup 挂载和挂载传播）。 |
| 诊断项 `HelperPlatformUnsupported` | 查看 Operator 日志/状态条件（`WorkloadGroupHelperBlocked`）确认集群支持 Kubernetes 1.29+ 原生 sidecar，或查看 `doris-cgroup-helper` 日志确认节点支持 Linux cgroup v2、CPU controller 与 containerd systemd scope。 |
| 诊断项 `HelperHandshakeTimeout` 或 `HelperHandshakeRejected` | 查看 `doris-cgroup-helper` 与 Doris 主容器启动日志，排查进程 UID/GID、sidecar 启动状态与挂载传播。 |
| 诊断项 `HelperConfigInvalid` | 检查组件 `securityContext` / `containerSecurityContext`、配置挂载及生效的 `be.conf`（`doris_cgroup_cpu_path` 应留空或设为 `/doris-helper/cgroup`）。 |

如需从停滞的 Helper 滚动中回退，请将该组件的 `enableWorkloadGroup` 设为 `false` 或将其调度到满足要求的节点。若 StatefulSet 存在卡住的 Pod，更新 CR 后删除该卡住 Pod 以按修正后的模板重建。

### 升级 Operator 后出现 RBAC 权限错误

从 26.0.1（或更早版本）升级到新版本 Operator 后，如果日志在解析镜像身份、记录迁移进度或上报事件时报 `forbidden`，请重新应用目标版本的 RBAC 清单（26.0.1 之后发布的 `operator.yaml` 与 `disaggregated-operator.yaml` RBAC 权限一致）。确认 `doris-operator` ClusterRole 包含 `pods: create, delete`、`pods/exec: create`、`configmaps: create, update` 和 `events: create, patch`，且 `leader-election-role` 包含 `events: update`。
