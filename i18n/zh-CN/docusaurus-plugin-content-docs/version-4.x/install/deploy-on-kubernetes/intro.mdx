---
{
    "title": "Kubernetes 部署",
    "language": "zh-CN",
    "description": "使用 Doris Operator 在 Kubernetes 上部署 Apache Doris。从 4.1.6 和 4.2.0 开始，Doris 同时提供 Ubuntu 26.04 和 UBI 9 镜像，两种镜像默认均以非 root 用户运行。了解如何选择部署模式和镜像。",
    "keywords": ["Kubernetes", "Doris Operator", "镜像选择", "Ubuntu 26.04", "UBI 9", "非 root 镜像"]
}
---

import GettingStartedCard from '@site/src/components/getting-started-card/getting-started-card';

# Kubernetes 部署

Apache Doris 在 Kubernetes 上由 Doris Operator 管理。首次部署按以下顺序进行：

1. 完成[部署前准备](doris-operator/preparation.mdx)，确认集群权限、资源、StorageClass、镜像拉取和 Pod 安全策略。
2. 选择部署模式和 [Doris 镜像](#choose-image)，按对应教程部署集群。
3. 按教程连接集群，完成建表、写入和查询验证。

## 选择部署模式

| 对比项 | 存算一体 | 存算分离 |
| --- | --- | --- |
| 数据存放位置 | BE 本地磁盘（PVC） | 对象存储；BE 本地磁盘只作缓存 |
| 部署的组件 | FE、BE | FE、MetaService（MS）、计算组（BE），以及存放元数据的 FoundationDB |
| 部署前需要准备 | Kubernetes 集群、默认 StorageClass | 同左；另需 S3 兼容对象存储及访问凭证 |
| 教程所需资源（requests） | 约 5 CPU / 10Gi | 约 11 CPU / 16.25Gi |

如果没有现成的对象存储，或只想先体验 Doris，请选择存算一体。两种架构的详细对比参见[选择部署模式](../choosing-deployment-mode.md#存算一体-vs-存算分离)。

## 选择 Doris 镜像 {#choose-image}

从 4.1.6（4.1 系列）和 4.2.0（4.2 系列）开始，Doris 为 FE、BE 和 MetaService（MS）同时提供 **Ubuntu 26.04** 和 **Red Hat UBI 9** 两种镜像。两种镜像默认都以非 root 用户 `doris`（UID/GID `10001:10001`）运行，支持 `linux/amd64` 和 `linux/arm64`。

没有特定基础镜像要求时，建议选择 Ubuntu 26.04。

| 基础镜像 | 适用场景 | 镜像标签示例 |
| --- | --- | --- |
| Ubuntu 26.04 | 通用 Kubernetes 环境，或已有基于 Ubuntu 的运维脚本 | `apache/doris:fe-4.1.6-ubuntu26.04`、`apache/doris:fe-4.2.0-ubuntu26.04` |
| Red Hat UBI 9 | 企业要求使用 Red Hat 通用基础镜像（UBI），或现有运维工具依赖 RHEL 9 环境 | `apache/doris:fe-4.1.6-ubi9`、`apache/doris:fe-4.2.0-ubi9` |

镜像中的发行版不必与 Kubernetes 节点的发行版相同。在 x86 节点上使用 UBI 9 时，CPU 必须支持 `x86-64-v2`。如果使用自定义 JNI 或其他本地库，请先验证它们与所选镜像的兼容性。

将示例标签中的 `fe-` 换成 `be-` 或 `ms-` 即可得到对应组件的镜像地址。建议同一集群的各组件统一使用同一种基础镜像。

新建集群请先配置[节点和 Pod 权限](upgrade-to-non-root.md#pod-settings)。已有集群从 root 镜像升级时，请按[升级到非 root 镜像](upgrade-to-non-root.md)检查数据卷权限和 BE 初始化设置。

## 示例版本

部署教程中的命令、YAML 和示例输出基于以下版本。

| 组件 | 版本 | 镜像或文件来源 |
| --- | --- | --- |
| Doris Operator | 26.0.1 | 镜像 `apache/doris:operator-26.0.1`；CRD 与部署清单来自 [apache/doris-operator](https://github.com/apache/doris-operator/tree/26.0.1) 的 `26.0.1` tag |
| Doris（FE、BE、MS） | 4.1.5 | [Apache Doris 官方镜像仓库](https://hub.docker.com/r/apache/doris) |
| FoundationDB Operator（仅存算分离） | v2.35.0 | `velodb/fdb-kubernetes-operator:v2.35.0`，由 VeloDB 发布 |
| FoundationDB（仅存算分离） | 7.3.69 | `velodb/fdb-kubernetes-monitor:7.3.69`，由 VeloDB 发布 |
| Kubernetes | v1.35.8 | kind 单节点集群，arm64 |

以上 Doris、Doris Operator 和 FoundationDB 镜像均提供 `linux/amd64` 和 `linux/arm64` 版本。使用其他 Doris 版本时，FE、BE 和 MS 必须使用同一版本；存算分离还要确认 MetaService 内置的 FoundationDB 客户端与 FoundationDB 版本兼容。

## 开始部署

<div className="cards-grid">
<GettingStartedCard
    title="部署前准备"
    description="检查集群权限、节点架构与资源、StorageClass、镜像拉取、Pod 安全策略和对象存储"
    link="doris-operator/preparation"
/>

<GettingStartedCard
    title="存算一体部署"
    description="部署 1 FE + 1 BE 的存算一体集群，并完成读写验证"
    link="integrated-storage-compute/intro"
/>

<GettingStartedCard
    title="存算分离部署"
    description="部署 FoundationDB、MetaService、FE 和计算组，配置 Storage Vault 后完成读写验证"
    link="separating-storage-compute/install-doris-cluster"
/>

<GettingStartedCard
    title="Doris Operator 原理与能力"
    description="了解 Doris Operator 的架构、资源模型、生命周期和状态排障"
    link="doris-operator/intro"
/>
</div>
