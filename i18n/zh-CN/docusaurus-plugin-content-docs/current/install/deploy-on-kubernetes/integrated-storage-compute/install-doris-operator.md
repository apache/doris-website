---
{
    "title": "01 部署 Doris Operator",
    "language": "zh-CN",
    "description": "以 Doris Operator 27.0.0 为例，介绍在 Kubernetes 上用 YAML 或 Helm 安装 Apache Doris Operator：以 server-side apply 安装 CRD，部署 Operator，等待控制器就绪，并说明在同一集群中同时运行存算一体和存算分离集群的方法。",
    "keywords": ["Doris Operator", "Kubernetes", "K8s", "CRD", "Operator 部署", "Helm", "存算一体", "server-side apply"]
}
---

本页以 Doris Operator 27.0.0 为例介绍 Doris Operator 的安装，分为安装 CRD、部署 Operator 和等待 Operator 就绪三步。也可以[使用 Helm 安装](#install-with-helm)。Operator 和后续创建的 Doris 集群都位于 `doris` 命名空间中。开始前请完成[部署前准备](../doris-operator/preparation.mdx)。

如果该 Kubernetes 集群中已经运行旧版本的 Doris Operator，请改为按[升级 Doris Operator](../upgrade-operator.md) 操作。

本页命令可以重复执行。CRD、部署清单和 Operator 镜像使用同一版本，避免拉取到 `master` 分支中尚未发布的变更。

## 第 1 步：安装 CRD

```shell
DORIS_OPERATOR_VERSION=27.0.0
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/crd/bases/crds.yaml
kubectl wait --for=condition=Established --timeout=60s \
  crd/dorisclusters.doris.selectdb.com \
  crd/dorisdisaggregatedclusters.disaggregated.cluster.doris.com
```

期望输出：

```text
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisscaletargets.autoscaling.doris.apache.org serverside-applied
customresourcedefinition.apiextensions.k8s.io/dorisclusters.doris.selectdb.com condition met
customresourcedefinition.apiextensions.k8s.io/dorisdisaggregatedclusters.disaggregated.cluster.doris.com condition met
```

`crds.yaml` 包含存算一体使用的 `DorisCluster`、存算分离使用的 `DorisDisaggregatedCluster`，以及 Operator 用于自动伸缩的 `DorisScaleTarget`。CRD 文件超过 1MB，必须使用 `--server-side`：普通的 `kubectl apply` 会因 `last-applied-configuration` 注解超出大小限制而失败，`kubectl create` 在重复执行时会报 `AlreadyExists`。

## 第 2 步：部署 Operator

应用同一版本的部署清单：

```shell
DORIS_OPERATOR_VERSION=27.0.0
kubectl apply -f https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}/config/operator/operator.yaml
```

期望输出：

```text
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
deployment.apps/doris-operator created
```

清单使用镜像 `apache/doris:operator-27.0.0`。如果节点从私有仓库拉取镜像，请先下载清单，修改其中的 `image` 后再应用。

清单会创建 `doris` 命名空间，后续的 Doris 集群也部署在该命名空间中。重复执行时，输出中的 `created` 会变为 `unchanged` 或 `configured`。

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

## 使用 Helm 安装 {#install-with-helm}

除了以上三步，也可以使用 Helm 3.11.3 及以上版本安装 Operator。Chart 会同时安装 CRD：

```shell
helm repo add doris https://doris.apache.org/charts --force-update
helm repo update doris
helm install operator doris/doris-operator --version 27.0.0 -n doris --create-namespace
kubectl -n doris rollout status deployment/doris-operator --timeout=300s
```

Apache Doris 的 Helm 仓库提供 27.0.0 及以后版本的 Chart。25.8.0 及更早的 Chart 来自另一个仓库。如果您曾以 `doris` 为名称添加过那个仓库，`--force-update` 会将其替换。

需要自定义配置时（例如使用私有仓库中的镜像），请添加参数 `-f values.yaml`。可用的配置项可以通过 `helm show values doris/doris-operator --version 27.0.0` 查看。

Doris 集群也可以用 Helm 部署：存算一体使用 [`doris/doris`](https://github.com/apache/doris-operator/blob/27.0.0/helm-charts/doris/README.md)，存算分离使用 [`doris/doris-disaggregated`](https://github.com/apache/doris-operator/blob/27.0.0/helm-charts/doris-disaggregated/README.md)。这两个 Chart 默认的 Doris 版本较旧，请在 values 中设置所需版本的镜像标签。

## 在同一集群中同时运行两种模式 {#run-both-modes}

存算一体和存算分离集群可以运行在同一个 Kubernetes 集群中，共用一套 CRD 和一个 Operator。`crds.yaml` 包含两种模式的 CRD，Operator 会同时启动两种模式的控制器。

在 27.0.0 中，`operator.yaml` 与 `disaggregated-operator.yaml` 内容相同，使用任意一个即可。在 26.0.1 及更早的版本中，只有 `disaggregated-operator.yaml` 授予了存算分离控制器所需的权限。
