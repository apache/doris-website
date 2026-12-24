---
{
    "title": "迁移到 FQDN 模式",
    "language": "zh-CN",
    "description": "将 Kubernetes 上以 IP 模式运行的 Doris 存算一体集群原地迁移到 FQDN 模式，使 FE、BE、CN Pod 在 IP 变化后仍能重新加入集群。",
    "keywords": ["FQDN 模式", "IP 模式", "enable_fqdn_mode", "HOST_TYPE", "Pod IP 变化", "is not added to the cluster", "Doris Operator", "K8s", "Kubernetes"]
}
---

Doris 节点向 FE 标识自己时，要么用主机名（FQDN 模式），要么用 IP（IP 模式）。在 Kubernetes 上，Pod 每次重建（例如升级或节点故障之后）都会拿到新的 IP，IP 模式的节点就与集群登记的地址对不上了。此时 FE 会报类似下面的错误并退出：

```text
current node 10.244.1.12:9010 is not added to the cluster, will exit.
```

因此 Kubernetes 部署只支持 FQDN 模式。本页以 `doris` 命名空间下的 `doriscluster-sample` 集群为例（FE 使用 ConfigMap `fe-conf`），介绍如何把以 IP 模式运行的集群原地迁移到 FQDN 模式。迁移过程中数据不需要搬动。

## 确认集群的地址模式

连接 FE，查看 FE 和 BE 列表：

```sql
SHOW FRONTENDS;
SHOW BACKENDS;
```

`Host` 列显示的是 IP 时，集群运行在 IP 模式下：

```text
+-----------------------------------------+-------------+-------------+-...-+----------+-...-+-------+
| Name                                    | Host        | EditLogPort | ... | IsMaster | ... | Alive |
+-----------------------------------------+-------------+-------------+-...-+----------+-...-+-------+
| fe_65111d5d_a9a7_45ef_a6d1_c6ab2e533859 | 10.244.2.32 | 9010        | ... | true     | ... | true  |
| fe_db9a5015_81b6_4063_941c_fdc24186b15f | 10.244.1.12 | 9010        | ... | false    | ... | true  |
| fe_d28b7869_d5b5_4fe2_97b9_e659cf428ee3 | 10.244.2.31 | 9010        | ... | false    | ... | true  |
+-----------------------------------------+-------------+-------------+-...-+----------+-...-+-------+
```

集群进入 IP 模式通常有以下两种情况：

- **使用固定 Pod IP**：早期文档为 Pod 重启后 IP 不变的 Kubernetes 集群介绍过 IP 模式：FE 在 `fe.conf` 中设置 `enable_fqdn_mode = false`，BE、CN 和 Broker 设置环境变量 `HOST_TYPE=IP`。
- **`fe.conf` 没有设置 `enable_fqdn_mode = true`**：使用 Doris Operator 26.0.1 及更早版本时，已发布的 FE 镜像会原样使用 ConfigMap 中的 `fe.conf`，因此该文件没有设置 `enable_fqdn_mode = true` 时，FE 会以 IP 模式启动。集群可以正常运行，直到第一个 Pod 的 IP 发生变化。

26.0.1 之后发布的 Doris Operator 会为运行在 IP 模式下的集群记录原因为 `IPModeDeprecated` 的 Warning 事件：

```shell
kubectl -n doris get events --field-selector involvedObject.name=doriscluster-sample,reason=IPModeDeprecated
```

## 开始之前

- 集群至少有 3 个 FE Follower，且所有 FE 都是存活状态。迁移时逐个停止 FE，其余 FE 需要保持多数派。Follower 少于 3 个的集群无法原地迁移：请新建一个 FQDN 模式的集群，再迁移数据，例如使用[备份](../../../admin-manual/data-admin/backup-restore/backup.md)和[恢复](../../../admin-manual/data-admin/backup-restore/restore.md)。
- FE 元数据（`/opt/apache-doris/fe/doris-meta`）保存在持久化存储上，参见 [FE 持久化存储配置](install-config-cluster.md#fe-持久化存储配置)。最后一步会重启所有 Pod。
- 当前 Doris 版本支持 `ALTER SYSTEM MODIFY FRONTEND "<ip>:<edit_log_port>" HOSTNAME "<hostname>"` 语法。
- 使用 `root` 或其他具有 `Node_priv` 权限的用户执行 SQL。

:::caution 注意
从第 2 步开始，到第 3 步处理到某个 FE 之前，这个 FE 如果因为任何原因重启，都会以 FQDN 模式启动；而它在集群中仍然以 IP 登记，所以会报 `is not added to the cluster` 并退出。遇到这种情况，直接对该 FE 执行第 3 步即可。请在一个维护窗口内完成整个迁移。
:::

## 第 1 步：停止调和

迁移过程中，Operator 不能重启 Pod：完成第 2 步后，Operator 会为了应用新的 `fe.conf` 重启所有 FE，而仍以 IP 登记的 FE 将无法启动。

- 使用 26.0.1 之后发布的 Doris Operator 时，暂停该集群的调和：

  ```shell
  kubectl -n doris annotate doriscluster doriscluster-sample apache.org.doris/reconcile-paused=true
  ```

- 使用 Doris Operator 26.0.1 及更早版本时，停止 Operator。在第 5 步重新启动 Operator 之前，它管理的其他集群也不会被调和：

  ```shell
  kubectl -n doris scale deployment doris-operator --replicas=0
  ```

## 第 2 步：在 fe.conf 中启用 FQDN 模式

编辑 FE 的 ConfigMap：

```shell
kubectl -n doris edit configmap fe-conf
```

在 `fe.conf` 中把 `enable_fqdn_mode = false` 改为 `enable_fqdn_mode = true`；如果文件中没有这一项，则添加 `enable_fqdn_mode = true`。正在运行的 FE 不受影响：FE 只在启动时读取 `fe.conf`。

## 第 3 步：逐个迁移 FE

先迁移 Follower 和 Observer，最后迁移 Master。在 `SHOW FRONTENDS` 中找到 `IsMaster` 为 `true` 的那一行，用它的 `Host` 与 Pod IP 对照，即可确定 Master 所在的 Pod：

```shell
kubectl -n doris get pods -o wide
```

对每个 FE Pod 执行以下操作，下面以 IP 为 `10.244.1.12` 的 `doriscluster-sample-fe-1` 为例：

1. 让 Pod 进入 [Debug 模式](cluster-operation.md#启动-debug-模式)，并停止 FE：

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 apache.org.doris/runmode=debug
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- /opt/apache-doris/fe/bin/stop_fe.sh
   ```

   容器会以 Debug 模式重启：Pod 继续运行，IP 不变，但 FE 不再运行。

2. 通过其他 FE 执行 `SHOW FRONTENDS`，直到该 FE 所在行的 `Alive` 变为 `false`。停止 Master 时，还需要等到另一个 FE 的 `IsMaster` 变为 `true`。

3. 通过其他 FE 把该 FE 改为以主机名登记。主机名为 `<Pod 名>.<集群名>-fe-internal.<命名空间>.svc.cluster.local`，可以用 `kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- hostname -f` 查看。

   ```sql
   ALTER SYSTEM MODIFY FRONTEND "10.244.1.12:9010"
       HOSTNAME "doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local";
   ```

4. 退出 Debug 模式。Debug 模式下，容器运行的是 `doris-debug`，而不是 FE；`doris-debug` 结束后，容器会接着用新的 `fe.conf` 启动 FE：

   ```shell
   kubectl -n doris annotate pod doriscluster-sample-fe-1 apache.org.doris/runmode-
   kubectl -n doris exec doriscluster-sample-fe-1 -c fe -- pkill -f doris-debug
   ```

5. 执行 `SHOW FRONTENDS`，直到该 FE 以主机名列出且 `Alive` 为 `true`，再处理下一个 FE。

## 第 4 步：迁移 BE 和 CN

逐个把 BE 和 CN Pod 改为以主机名登记，这一步不需要重启 BE 和 CN。BE 的主机名为 `<Pod 名>.<集群名>-be-internal.<命名空间>.svc.cluster.local`，CN 的主机名为 `<Pod 名>.<集群名>-cn-internal.<命名空间>.svc.cluster.local`，端口取 `SHOW BACKENDS` 中的 `HeartbeatPort`：

```sql
ALTER SYSTEM MODIFY BACKEND "10.244.2.34:9050"
    HOSTNAME "doriscluster-sample-be-0.doriscluster-sample-be-internal.doris.svc.cluster.local";
```

执行 `SHOW BACKENDS`，直到所有 BE 和 CN 都以主机名列出且 `Alive` 为 `true`。

然后在 `DorisCluster` 资源中删除 BE、CN 和 Broker 的 `envVars` 里的 `HOST_TYPE=IP`：

```shell
kubectl -n doris edit doriscluster doriscluster-sample
```

此时调和仍处于停止状态，Pod 不会重启。修改完成后请立即恢复调和：BE 或 CN Pod 如果在仍带有 `HOST_TYPE=IP` 时重启，会再次以 IP 登记。

## 第 5 步：恢复调和

- 如果第 1 步暂停了集群的调和，删除该注解：

  ```shell
  kubectl -n doris annotate doriscluster doriscluster-sample apache.org.doris/reconcile-paused-
  ```

- 如果第 1 步停止了 Operator，重新启动它：

  ```shell
  kubectl -n doris scale deployment doris-operator --replicas=1
  ```

随后 Operator 会逐个重启 FE Pod（FQDN 模式下就绪探针不同），以及 BE、CN 和 Broker Pod（环境变量发生了变化）。等待滚动重启完成：

```shell
kubectl -n doris get pods -w
```

Broker Pod 重启后会以主机名重新登记。`SHOW BROKER` 中仍以 IP 登记的 Broker 会显示为不存活，将它们删除：

```sql
ALTER SYSTEM DROP BROKER <broker_name> "<broker_ip>:<broker_ipc_port>";
```

## 验证迁移结果

现在 `SHOW FRONTENDS` 和 `SHOW BACKENDS` 中的所有节点都以主机名列出，且 `Alive` 为 `true`：

```text
+-----------------------------------------+-----------------------------------------------------------------------------------+-...-+----------+-...-+-------+
| Name                                    | Host                                                                              | ... | IsMaster | ... | Alive |
+-----------------------------------------+-----------------------------------------------------------------------------------+-...-+----------+-...-+-------+
| fe_65111d5d_a9a7_45ef_a6d1_c6ab2e533859 | doriscluster-sample-fe-0.doriscluster-sample-fe-internal.doris.svc.cluster.local | ... | false    | ... | true  |
| fe_db9a5015_81b6_4063_941c_fdc24186b15f | doriscluster-sample-fe-1.doriscluster-sample-fe-internal.doris.svc.cluster.local | ... | true     | ... | true  |
| fe_d28b7869_d5b5_4fe2_97b9_e659cf428ee3 | doriscluster-sample-fe-2.doriscluster-sample-fe-internal.doris.svc.cluster.local | ... | false    | ... | true  |
+-----------------------------------------+-----------------------------------------------------------------------------------+-...-+----------+-...-+-------+
```

如需进一步确认，可以删除一个 FE Pod 和一个 BE Pod。它们会拿到新的 IP，并重新加入集群：

```shell
kubectl -n doris delete pod doriscluster-sample-fe-2 doriscluster-sample-be-1
```
