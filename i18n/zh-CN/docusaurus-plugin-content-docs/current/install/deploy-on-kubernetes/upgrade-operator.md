---
{
    "title": "升级 Doris Operator",
    "sidebar_label": "升级 Doris Operator",
    "language": "zh-CN",
    "description": "使用 YAML 或 Helm 将 Doris Operator 升级到 27.0.0：升级前比对集群与资源定义，更新 CRD，停止旧 Operator，安装新版本并检查结果，以及在需要时退回 26.0.1。",
    "keywords": ["Doris Operator", "Kubernetes", "升级", "CRD", "Helm", "回退", "Operator 26.0.1", "reconcile-paused"]
}
---

本页介绍如何将 Doris Operator 升级到 27.0.0。25.8.0 和 26.0.1 都可以直接升级。升级 Operator 不改变 Doris 的版本，升级期间 Doris 照常提供服务。要升级 Doris 本身，请参见[升级 Doris 集群](integrated-storage-compute/cluster-operation.md#升级-doris-集群)；存算分离集群参见[集群升级](../../compute-storage-decoupled/upgrade.md)。

Operator 的 CRD、权限和镜像是配套的，请全部升级到同一版本。Doris Operator 27.0.0 要求 Kubernetes 1.23 及以上，OpenShift 4.11 及以上。

## 升级前

先确认是否属于以下情况：

| 情况 | 处理方法 |
| --- | --- |
| 当前是 Operator 25.8.0 | 升级前不要重启 Operator。25.8.0 的部署清单和 Helm Chart 使用镜像标签 `operator-latest`，从 2026 年 8 月起，该标签指向 26.0.1。重启后运行的会是 26.0.1，它会把集群的每个 Pod 都替换一次。 |
| 运行 Doris 4.0 的存算分离集群，且由 25.8.0 或更早的 `doris-disaggregated` Chart 安装 | 计算节点不管因为什么原因重启，都可能启动失败并反复崩溃。请按 [Compute nodes of Doris 4.0 that crash after a restart](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_upgrade_control.md#compute-nodes-of-doris-40-that-crash-after-a-restart) 处理。 |
| Operator 由 GitOps 工具管理 | 升级完成前先暂停该工具，否则它可能把旧 Operator 重新启动起来。 |

### 比对集群与资源定义 {#compare}

升级后，集群以 `DorisCluster` 或 `DorisDisaggregatedCluster` 资源中的定义为准。实际运行情况与定义一致的集群，Pod 不会变动。如果旧版本留下了没有清理的内容，或者有人手工改过 StatefulSet、Service，27.0.0 会立即改回与定义一致。请先检查以下三点，因为改回的过程可能造成数据丢失：

- **资源中没有 `feSpec`，但 FE 仍在运行。** 升级会删除这些 FE。没有持久卷的 FE 会丢失整个集群的元数据。如果需要保留 FE，请先把 `feSpec` 加回去。
- **实际运行的 BE 比资源中定义的多**，例如执行过 `kubectl scale`。升级会同时停止多出来的 BE，不会迁移它们的数据。需要保留时，把资源中的 `replicas` 改为实际运行的数量；需要移除时，[先在 Doris 中下线这些 BE](integrated-storage-compute/cluster-operation.md#scale-in-be)。
- **有 PVC 处于 `Terminating` 状态。** 这表示 Pod 还在运行，PVC 却已被删除，Pod 一停止，数据就会丢失。请先[更换该持久卷](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/persistent_volume.md#replace-the-volume-of-a-pod)。

以下前两条命令分别列出实际运行的 Pod 数和资源中定义的数量。资源中有该组件但显示 `<none>` 时，表示数量为 1。配置了 `autoScalingPolicy` 的 CN，两者可以不同。

```shell
kubectl get statefulsets -A -l 'app.kubernetes.io/component in (fe,be,cn,broker)' \
  -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,RUNNING:.spec.replicas'
kubectl get dorisclusters -A \
  -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,FE:.spec.feSpec.replicas,BE:.spec.beSpec.replicas,CN:.spec.cnSpec.replicas,BROKER:.spec.brokerSpec.replicas'
kubectl get pvc -A | grep Terminating
```

新版本会改回的全部内容，参见 [What an upgrade of the Operator changes](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_upgrade_control.md#what-an-upgrade-of-the-operator-changes)。

## 升级步骤 {#upgrade-steps}

请在同一个 shell 中执行所有命令。如果 Operator 不在 `doris` 命名空间中，请替换命令中的命名空间。

1. **记录当前运行的 Pod：**

   ```shell
   kubectl get pods -A -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,UID:.metadata.uid' > pods-before.txt
   ```

2. **更新 CRD。** 使用 Helm 时也需要执行这一步，因为 `helm upgrade` 不会更新 CRD。**不要删除 CRD**：删除 CRD 时，Kubernetes 会把所有 Doris 集群一起删除。

   ```shell
   DORIS_OPERATOR_VERSION=27.0.0
   BASE_URL="https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}"
   kubectl apply --server-side -f "${BASE_URL}/config/crd/bases/crds.yaml"
   ```

   如果命令报告冲突（conflict），说明 CRD 由其他工具管理，通常是 Helm。处理方法参见 [Update the CRDs](https://github.com/apache/doris-operator/blob/27.0.0/helm-charts/doris-operator/README.md#update-the-crds)。

3. **停止旧 Operator**，等它的 Pod 消失后再继续：

   ```shell
   kubectl -n doris scale deployment/doris-operator --replicas=0
   kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=120s
   ```

   不要跳过这一步。26.0.1 通常没有删除 Pod 的权限，可能留下没有完成的计算节点替换。如果执行下一步时它还在运行，就会得到这个权限，并重启该节点。

4. **安装新版本。** 这一步同时会重新启动 Operator。请使用与安装时相同的方式。

   - 使用 YAML 时，请应用完整的部署清单，不要只修改镜像，因为新版本需要的权限可能不同：

     ```shell
     kubectl apply -f "${BASE_URL}/config/operator/operator.yaml"
     ```

   - 使用 Helm 时，请使用安装时的 release 名称和命名空间，可以通过 `helm list -A` 查看。如果您的 values 中设置了 `dorisOperator.image.tag`，请改为 `operator-27.0.0`，否则 Helm 会继续使用旧镜像。

     ```shell
     helm repo add doris https://doris.apache.org/charts --force-update
     helm repo update doris
     helm -n doris upgrade operator doris/doris-operator --version "${DORIS_OPERATOR_VERSION}"
     ```

5. **检查结果。** 新 Operator 大约 30 秒后接管集群。

   ```shell
   kubectl -n doris rollout status deployment/doris-operator
   kubectl -n doris get deployment doris-operator -o wide
   kubectl get pods -A -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,UID:.metadata.uid' | diff pods-before.txt -
   kubectl get dorisclusters,dorisdisaggregatedclusters -A \
     -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,RECONCILED:.status.conditions[?(@.type=="Reconciled")].status,MESSAGE:.status.conditions[?(@.type=="Reconciled")].message'
   ```

   - Operator 的镜像为 `apache/doris:operator-27.0.0`。
   - 除了 Operator 自身和它短暂运行的 `doris-image-user-*` Pod，没有新的 Pod，除非该集群[与资源定义不一致](#compare)。
   - 每个集群的 `RECONCILED` 都为 `True`。如果为 `<none>`，表示新 Operator 还没有检查该集群，请稍后重复执行该命令。如果为 `False`，`MESSAGE` 会说明需要修改资源中的什么内容，改正后 Operator 会自动继续。

### 逐个升级集群

一个 Operator 管理多个集群时，可以自行决定每个集群何时变更。升级前先暂停所有集群。26.0.1 会忽略该注解，在升级之前仍会管理这些集群。

```shell
kubectl annotate dorisclusters,dorisdisaggregatedclusters --all --all-namespaces \
  apache.org.doris/reconcile-paused=true --overwrite
```

升级 Operator 后，再逐个删除集群上的注解，例如：

```shell
kubectl -n doris annotate doriscluster doriscluster-sample apache.org.doris/reconcile-paused-
```

### 升级之后

- 如果 26.0.1 是用 YAML 安装的，它注册的 Webhook 会保留下来，但已不再使用。如果没有改动过这些对象，请删除：

  ```shell
  kubectl delete mutatingwebhookconfiguration doris-operator-mutate-webhook --ignore-not-found
  kubectl delete validatingwebhookconfiguration doris-operator-validate-webhook --ignore-not-found
  kubectl -n doris delete service doris-operator-service --ignore-not-found
  kubectl -n doris delete secret doris-operator-secret-cert --ignore-not-found
  ```

- 原因为 `PodSettingsKept` 的 Warning 事件会列出 Operator 暂时保留的旧版本设置，这样升级时不需要替换 Pod。下次变更 Pod 时（例如更换镜像），这些设置会一起更新，无需处理。

## 退回 26.0.1 {#return-to-26-0-1}

**只执行 `helm rollback` 或只应用 26.0.1 的部署清单是不够的。** 27.0.0 写入 StatefulSet 的内容，26.0.1 并不全部认识，会导致 Kubernetes 拒绝创建 Pod。因此，以下步骤会删除 StatefulSet，但不删除 Pod，再由 26.0.1 重新创建 StatefulSet。持久卷和数据都会保留。如果您已经装回 26.0.1 并且发现缺少 Pod，也可以按这些步骤恢复。

:::caution 注意
- 请安排维护窗口。Kubernetes 会把每个 Pod 替换一次，并且所有组件同时进行。只有由 26.0.1 创建、升级后没有变更过的集群，Pod 才不会变动。在我们的小型测试集群中，只有 1 个 FE 时，数据库中断了一到两分钟；有 3 个 FE 时，写入最多失败了三分钟。
- FE 和 BE 必须使用持久卷，否则 FE 会丢失元数据，BE 会丢失数据。
- 保留 27.0.0 的 CRD。26.0.1 的 CRD 会把新增的设置从集群中永久删除。
- 先等待正在进行的变更完成，例如更换镜像或缩容。每个集群的 `RECONCILED` 都应为 `True`，查看方法见[升级步骤](#upgrade-steps)的最后一步。如果 27.0.0 因为某项变更有风险而没有执行，例如会移除有投票权的 FE，26.0.1 会不加检查地立即执行。
:::

1. 暂停 GitOps 工具，保存集群资源，然后停止 Operator，等它的 Pod 消失后再继续：

   ```shell
   kubectl get dorisclusters,dorisdisaggregatedclusters -A -o yaml > clusters-before-return.yaml
   kubectl -n doris scale deployment/doris-operator --replicas=0
   kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=120s
   ```

2. 修改 26.0.1 不支持的设置，例如 `elasticity`、`autoScalingPolicy`、`authSecretProviderClass`、`systemInitMode`。每项应该改成什么，参见 [Change the cluster resources](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_rollback.md#2-change-the-cluster-resources)。

3. 删除 StatefulSet。**不要漏掉 `--cascade=orphan`。** 缺少该参数时，所有 Pod 会同时停止。

   ```shell
   kubectl delete statefulsets -A -l app.doris.ownerreference/name --cascade=orphan
   kubectl delete statefulsets -A -l app.doris.disaggregated.cluster --cascade=orphan
   ```

4. 安装 26.0.1，但不要安装它的 CRD。

   - 使用 YAML：

     ```shell
     curl -fsSL https://raw.githubusercontent.com/apache/doris-operator/26.0.1/config/operator/operator.yaml \
       | sed 's|apache/doris:operator-latest|apache/doris:operator-26.0.1|g' | kubectl apply -f -
     ```

   - 使用 Helm 时，请写明 26.0.1 对应的 revision。不写时，Helm 只退回上一个 revision。

     ```shell
     helm -n doris history operator
     helm -n doris rollback operator <revision>
     ```

5. 等待 Kubernetes 替换完所有 Pod。重复执行以下命令，直到每一行的 `PODS`、`UPDATED` 和 `READY` 都相同：

   ```shell
   for label in app.doris.ownerreference/name app.doris.disaggregated.cluster; do
     kubectl get statefulsets -A -l "$label" \
       -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,PODS:.spec.replicas,UPDATED:.status.updatedReplicas,READY:.status.readyReplicas'
   done
   ```

6. 如果有存算分离集群，请[授予 26.0.1 替换 Pod 的权限](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_rollback.md#6-allow-2601-to-replace-pods)，但必须等第 5 步完成后再执行。没有该权限时，之后对计算组的更新永远无法完成。

再次升级之前，部分设置的行为会有所不同，参见 [What is different with 26.0.1](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_rollback.md#what-is-different-with-2601)。
