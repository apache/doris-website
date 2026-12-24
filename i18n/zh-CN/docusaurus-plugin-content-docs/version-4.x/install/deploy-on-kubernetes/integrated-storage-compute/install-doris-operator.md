---
{
    "title": "01 部署 Doris Operator",
    "language": "zh-CN",
    "description": "以 Doris Operator 26.0.1 为例，介绍在 Kubernetes 上安装 Apache Doris Operator：以 server-side apply 安装 CRD，固定 Operator 镜像版本，等待控制器就绪，并说明在同一集群中同时运行存算一体和存算分离集群的方法。",
    "keywords": ["Doris Operator", "Kubernetes", "K8s", "CRD", "Operator 部署", "存算一体", "server-side apply"]
}
---

本页以 Doris Operator 26.0.1 为例介绍 Doris Operator 的安装，分为安装 CRD、部署 Operator 和等待 Operator 就绪三步。Operator 和后续创建的 Doris 集群都位于 `doris` 命名空间中。开始前请完成[部署前准备](../doris-operator/preparation.mdx)。

本页命令可以重复执行。CRD、部署清单和 Operator 镜像使用同一版本，避免拉取到 `master` 分支或 `latest` 镜像中尚未发布的变更。

## 第 1 步：安装 CRD

```shell
DORIS_OPERATOR_VERSION=26.0.1
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

期望输出：

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

`crds.yaml` 同时包含存算一体使用的 `DorisCluster` 和存算分离使用的 `DorisDisaggregatedCluster`。CRD 文件超过 1MB，必须使用 `--server-side`：普通的 `kubectl apply` 会因 `last-applied-configuration` 注解超出大小限制而失败，`kubectl create` 在重复执行时会报 `AlreadyExists`。

## 第 2 步：部署 Operator

下载同一版本的部署清单，并将其中的镜像固定为 `apache/doris:operator-26.0.1`：

```shell
DORIS_OPERATOR_VERSION=26.0.1
curl -fsSL -o doris-operator.yaml \
  https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/operator.yaml
sed -i.bak "s#apache/doris:operator-latest#apache/doris:operator-${DORIS_OPERATOR_VERSION}#" doris-operator.yaml
grep 'image:' doris-operator.yaml
```

期望输出：

```text
          image: apache/doris:operator-26.0.1
```

`26.0.1` tag 中的部署清单仍引用 `apache/doris:operator-latest`，`sed` 命令将其替换为固定版本。`-i.bak` 的写法同时兼容 Linux 和 macOS，原文件备份为 `doris-operator.yaml.bak`。

确认镜像版本后部署 Operator：

```shell
kubectl apply -f doris-operator.yaml
```

期望输出：

```text
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
validatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-validate-webhook created
mutatingwebhookconfiguration.admissionregistration.k8s.io/doris-operator-mutate-webhook created
secret/doris-operator-secret-cert created
service/doris-operator-service created
deployment.apps/doris-operator created
```

清单会创建 `doris` 命名空间，后续的 Doris 集群也部署在该命名空间中。重复执行时，输出中的 `created` 会变为 `unchanged` 或 `configured`。

:::tip 提示
如果同一个 Kubernetes 集群中还会部署存算分离集群，请将上面的 `operator.yaml` 换成 `disaggregated-operator.yaml`，详见[在同一集群中同时运行两种模式](#run-both-modes)。
:::

## 第 3 步：等待 Operator 就绪

```shell
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
kubectl -n doris get pods
```

期望输出：

```text
deployment "doris-operator" successfully rolled out
NAME                              READY   STATUS    RESTARTS   AGE
doris-operator-5665bb679c-ttdh5   1/1     Running   0          20s
```

`rollout status` 返回成功、Pod 为 `1/1 Running` 后，即可[部署 Doris 集群](install-doris-cluster.md)。

如果等待超时，按以下方法排查：

```shell
kubectl -n doris describe pod -l control-plane=doris-operator
kubectl -n doris logs deployment/doris-operator -c dorisoperator --tail=100
```

| 现象 | 常见原因 |
| --- | --- |
| `Pending` | 节点可分配资源不足。Operator 的 requests 为 1 CPU / 2Gi |
| `ImagePullBackOff` 或 `ErrImagePull` | 节点无法访问 Docker Hub，或镜像名写错。请在 `describe` 输出的 Events 中查看具体错误 |
| `CrashLoopBackOff` | 查看 Operator 日志。常见原因是 CRD 未安装或版本不匹配，请重新执行第 1 步 |

## 在同一集群中同时运行两种模式 {#run-both-modes}

存算一体和存算分离集群可以运行在同一个 Kubernetes 集群中，共用一套 CRD 和一个 Operator：

- **CRD**：`crds.yaml` 已包含两种模式的 CRD，安装一次即可。存算分离教程中的 CRD 安装命令与第 1 步相同，重复执行不会报错。
- **Operator**：`operator.yaml` 与 `disaggregated-operator.yaml` 创建的是同一组资源（`doris` 命名空间中的 `doris-operator` Deployment、ServiceAccount，以及集群级的 `doris-operator` ClusterRole 等），两者都会同时启动存算一体和存算分离的控制器。
  - 在 **Doris Operator 26.0.1 及更早版本**中，`disaggregated-operator.yaml` 相比 `operator.yaml` 额外授予了 `pods` 的 `delete` 权限、`pods/exec` 的 `create` 权限，以及 `leader-election-role` 上 `events` 的 `update` 权限（供存算分离控制器使用）。在 26.0.1 上需要同时运行两种模式时，请按第 2 步下载 `disaggregated-operator.yaml`、固定镜像版本后执行 `kubectl apply`；之后不要再执行 `operator.yaml`，否则这些额外权限会被移除。
  - 在 **26.0.1 之后发布的 Doris Operator** 中，`operator.yaml` 与 `disaggregated-operator.yaml` 授予的 RBAC 权限已完全一致。

## 升级 Doris Operator 与 RBAC 权限 {#upgrade-operator-rbac}

从 Doris Operator 26.0.1（或更早版本）升级到 **26.0.1 之后发布的 Doris Operator**（在将工作负载切换为非 root Doris 镜像，或配置 `systemInitMode`、`volumePermissionMigration`、非 root Workload Group CPU 隔离之前必须先完成升级）时，请注意：

1. **先升级 CRD 与 Operator**：在修改任何业务组件镜像或 CR 字段之前，先使用 `kubectl apply --server-side` 应用目标版本的 `crds.yaml`，并应用对应版本的 `operator.yaml`（或 `disaggregated-operator.yaml`）。已有 StatefulSet 在未修改镜像、初始化方式或运行身份前，会继续沿用现有配置。
2. **核对更新后的 RBAC 权限**：如果你自行维护 RBAC 清单而非直接应用上游清单，对照 26.0.1 的 `operator.yaml` 基线，请确认 Operator ServiceAccount 新增了以下权限：
   - `doris-operator` `ClusterRole`：
     - `pods`：新增 `create`、`delete`（26.0.1 的 `operator.yaml` 仅有 `get`、`list`、`watch`、`update`，不包含 `delete`），用于创建和清理短生命周期的镜像身份探测 Pod 以及管理 Pod 生命周期。
     - `pods/exec`：新增 `create`（`operator.yaml` 与 `disaggregated-operator.yaml` 已统一）。
     - `configmaps`：在 `get`、`list`、`watch` 基础上新增 `create`、`update`，用于将 PVC 权限迁移进度持久化到 `doris-volume-migration-<hash>`。
     - `events`：新增 `create`、`patch`，用于在业务命名空间中记录迁移、Workload Group Helper 与调谐事件。
   - `leader-election-role` `Role`（位于 Operator 命名空间）：
     - `events`：在 `create`、`patch` 基础上新增 `update`。
3. **移除冗余权限与可选 Webhook**：26.0.1 之后发布的 Doris Operator 还移除了未使用的运行时 RBAC 权限（`clusterrolebindings`、`rolebindings`、`serviceaccounts`、`mutatingwebhookconfigurations`、`validatingwebhookconfigurations` 以及 `secrets` 的 `update` 权限，仅保留 `secrets` 只读权限），并将准入校验 Webhook 改为默认关闭的可选项。使用独立 YAML 升级且未启用校验 Webhook 时，请在升级完成后检查并清理 26.0.1 遗留且不再使用的 Webhook 配置、`doris-operator-service` 和 `doris-operator-secret-cert`。
