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

ComputeGroup 的 phase 可能包括 `Ready`、`Reconciling`、`Scaling`、`Decommissioning`、`GracefulRolling`、`ScaleDownFailed`、`Suspended`。其中 `GracefulRolling` 表示正在逐个替换节点，例如修改镜像之后。

## Reconciled 状态 {#reconciled}

在 Doris Operator 27.0.0 及以后的版本中，两种集群资源都有名为 `Reconciled` 的 condition。它为 `True` 时，表示 Operator 已经完成资源中定义的全部内容；为 `False` 时，它的 message 会说明 Operator 正在等待什么，或者需要您修改什么。原因消除后，Operator 会自动继续。

```shell
kubectl get dcr,ddc -A \
  -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,RECONCILED:.status.conditions[?(@.type=="Reconciled")].status,MESSAGE:.status.conditions[?(@.type=="Reconciled")].message'
```

例如，刚创建的集群中，BE 需要等待 FE：

```text
NAMESPACE   NAME                  RECONCILED   MESSAGE
doris       doriscluster-sample   False        spec.beSpec: waiting for a ready address on FE Service doris/doriscluster-sample-fe-service
```

`DorisDisaggregatedCluster` 还有名为 `RolloutComplete` 的 condition，为 `True` 时表示所有 Pod 都已使用最新的设置。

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

在 Doris Operator 27.0.0 及以后的版本中，[`Reconciled` 状态](#reconciled)的 message 会说明缩容正在等待什么：

| message 中包含 | 处理方法 |
| --- | --- |
| `cannot ask Doris about its backends` | 修正管理凭证，或恢复与 FE 的连接。message 中有 Doris 返回的错误。此时还没有停止任何 BE。 |
| `the FE does not list any of them yet` | 等待大约 10 秒。如果仍是这条 message，请重启该 ComputeGroup 的 Pod，让 BE 加入 Doris。 |
| `needs a running backend to take over the work` | 修复 message 中提到的 Pod，例如为该 ComputeGroup 分配更多内存。 |
| `has not decommissioned a backend` | 查看 message 中 Doris 返回的错误，例如缺少权限。Operator 会重新发送该语句。 |
| `still moves the work of a backend` | 等待即可。message 会说明还剩多少 tablet，或者之前的导入尚未结束。 |
| `does not report the end of a decommission` | 该 BE 上已经没有 tablet。如果没有导入再写入该 BE，请执行 message 中的 `DROPP` 语句。 |

必要时还需要进入 Doris 查看对应节点和 ComputeGroup 的状态。

## 使用 dorisctl 检查集群 {#dorisctl}

`dorisctl` 是 Doris Operator 的命令行工具。`dorisctl preflight` 在部署前检查集群的 YAML 文件，例如各项设置能否配合使用，Kubernetes 是否允许创建它的 Pod。`dorisctl get node` 查看运行中集群的 FE 或 BE。

从 27.0.0 开始，Doris Operator 的每个[发行版本](https://github.com/apache/doris-operator/releases)都提供 Linux 和 macOS 13 及以上系统的 `dorisctl`。请使用与 Operator 相同的版本：

```shell
VERSION=27.0.0
PLATFORM=linux-amd64  # 或 linux-arm64、darwin-amd64、darwin-arm64
ARCHIVE="dorisctl-${VERSION}-${PLATFORM}"
BASE_URL="https://github.com/apache/doris-operator/releases/download/${VERSION}"
curl -fL -O "${BASE_URL}/${ARCHIVE}.tar.gz" -O "${BASE_URL}/${ARCHIVE}.tar.gz.sha512"
sha512sum --check "${ARCHIVE}.tar.gz.sha512"  # 较早的 macOS：shasum -a 512 --check
tar -xzf "${ARCHIVE}.tar.gz"
export PATH="$PWD/${ARCHIVE}:$PATH"
dorisctl --version
```

请先安装 Operator 并创建集群所在的命名空间，再检查文件。以下示例中，Operator 运行在 `doris` 命名空间：

```shell
dorisctl preflight -f cluster.yaml --operator-namespace doris
```

全部参数和检查结果的含义，参见 [Using dorisctl](https://github.com/apache/doris-operator/blob/27.0.0/doc/dorisctl_usage.md)。

## Operator 日志

当 CR 状态不足以说明具体原因时，应查看 Doris Operator 日志：

```shell
kubectl get pod -n ${operator_namespace}
kubectl logs ${operator_pod_name} -n ${operator_namespace}
```
