---
{
    "title": "Upgrade Doris Operator",
    "sidebar_label": "Upgrade Doris Operator",
    "language": "en",
    "description": "Upgrade Doris Operator to 27.0.0 with YAML manifests or Helm: compare the clusters with their resources, install the new version, and check the result.",
    "keywords": ["Doris Operator", "Kubernetes", "upgrade", "CRD", "Helm", "rollback", "Operator 26.0.1", "reconcile-paused"]
}
---

This page describes how to upgrade Doris Operator to 27.0.0. You can upgrade directly from 25.8.0 and 26.0.1. The version of Doris does not change, and Doris keeps serving during the upgrade. To upgrade Doris itself, see [Upgrade Doris Cluster](integrated-storage-compute/cluster-operation.md#upgrade-doris-cluster) or, for the compute-storage decoupled mode, [Cluster Upgrade](../../compute-storage-decoupled/upgrade.md).

The CRDs, the permissions, and the image of the Operator belong together. Upgrade all of them to the same version. Doris Operator 27.0.0 requires Kubernetes 1.23 or later, and OpenShift 4.11 or later.

## Before you start

First check whether one of these cases applies to you:

| Case | What to do |
| --- | --- |
| You run Operator 25.8.0 | Do not restart the Operator before the upgrade. The manifest and the Helm chart of 25.8.0 use the image tag `operator-latest`, which has been Operator 26.0.1 since August 2026. A restart therefore starts 26.0.1, which replaces every Pod of your clusters once. |
| You run a compute-storage decoupled cluster with Doris 4.0 that was installed with a `doris-disaggregated` chart up to 25.8.0 | Its compute nodes can crash after every restart, whatever the reason for the restart is. Follow [Compute nodes of Doris 4.0 that crash after a restart](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_upgrade_control.md#compute-nodes-of-doris-40-that-crash-after-a-restart). |
| A GitOps tool manages the Operator | Suspend the tool until the upgrade is complete. Otherwise, it can start the old Operator again. |

### Compare the clusters with their resources {#compare}

After the upgrade, the `DorisCluster` or `DorisDisaggregatedCluster` resource decides what runs. A cluster that matches its resource keeps its Pods. If an earlier version left something behind, or if somebody changed a StatefulSet or a Service by hand, Operator 27.0.0 corrects it at once. Check these three points first, because the correction can cost data:

- **The resource has no `feSpec`, but FE still runs.** The upgrade deletes the FE. An FE without a persistent volume loses the metadata of the whole cluster. If FE should stay, add `feSpec` back.
- **More BE Pods run than the resource says,** for example after `kubectl scale`. The upgrade stops the additional BEs at the same time and does not move their data. To keep them, set `replicas` in the resource to the number that runs. To remove them, [decommission them first](integrated-storage-compute/cluster-operation.md#scale-in-be).
- **A PVC has the status `Terminating`.** It was deleted while its Pod runs, and its data is lost when this Pod stops. [Replace the volume](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/persistent_volume.md#replace-the-volume-of-a-pod) first.

The first two commands show how many Pods run and how many the resources ask for. `<none>` means 1 if the resource has this component. CNs with an `autoScalingPolicy` can differ.

```shell
kubectl get statefulsets -A -l 'app.kubernetes.io/component in (fe,be,cn,broker)' \
  -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,RUNNING:.spec.replicas'
kubectl get dorisclusters -A \
  -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,FE:.spec.feSpec.replicas,BE:.spec.beSpec.replicas,CN:.spec.cnSpec.replicas,BROKER:.spec.brokerSpec.replicas'
kubectl get pvc -A | grep Terminating
```

For all differences that the new version corrects, see [What an upgrade of the Operator changes](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_upgrade_control.md#what-an-upgrade-of-the-operator-changes).

## Upgrade steps {#upgrade-steps}

Run all commands in the same shell. If your Operator runs in another namespace than `doris`, change the namespace.

1. **Save which Pods run now:**

   ```shell
   kubectl get pods -A -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,UID:.metadata.uid' > pods-before.txt
   ```

2. **Update the CRDs.** This is also necessary if you use Helm, because `helm upgrade` does not update them. **Never delete a CRD:** Kubernetes would delete your Doris clusters with it.

   ```shell
   DORIS_OPERATOR_VERSION=27.0.0
   BASE_URL="https://raw.githubusercontent.com/apache/doris-operator/${DORIS_OPERATOR_VERSION}"
   kubectl apply --server-side -f "${BASE_URL}/config/crd/bases/crds.yaml"
   ```

   If the command reports a conflict, another tool owns the CRDs, usually Helm. See [Update the CRDs](https://github.com/apache/doris-operator/blob/27.0.0/helm-charts/doris-operator/README.md#update-the-crds).

3. **Stop the old Operator,** and go on when its Pod is gone:

   ```shell
   kubectl -n doris scale deployment/doris-operator --replicas=0
   kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=120s
   ```

   Do not skip this step. Operator 26.0.1 usually has no permission to delete Pods, so it can have left the replacement of a compute node unfinished. If it still ran in the next step, it would get this permission and restart that node.

4. **Install the new version.** This also starts the Operator again. Use the same method as for the installation.

   - With YAML, apply the whole manifest and do not only change the image, because a new version can need other permissions:

     ```shell
     kubectl apply -f "${BASE_URL}/config/operator/operator.yaml"
     ```

   - With Helm, use the release name and the namespace of your installation. `helm list -A` shows them. If your values set `dorisOperator.image.tag`, change it to `operator-27.0.0`. Otherwise, Helm keeps the old image.

     ```shell
     helm repo add doris https://doris.apache.org/charts --force-update
     helm repo update doris
     helm -n doris upgrade operator doris/doris-operator --version "${DORIS_OPERATOR_VERSION}"
     ```

5. **Check the result.** The new Operator takes over after about 30 seconds.

   ```shell
   kubectl -n doris rollout status deployment/doris-operator
   kubectl -n doris get deployment doris-operator -o wide
   kubectl get pods -A -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,UID:.metadata.uid' | diff pods-before.txt -
   kubectl get dorisclusters,dorisdisaggregatedclusters -A \
     -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,RECONCILED:.status.conditions[?(@.type=="Reconciled")].status,MESSAGE:.status.conditions[?(@.type=="Reconciled")].message'
   ```

   - The Operator has the image `apache/doris:operator-27.0.0`.
   - Apart from the Operator itself and its short-lived `doris-image-user-*` Pods, no Pod is new, unless its cluster [differed from its resource](#compare).
   - `RECONCILED` is `True` for every cluster. `<none>` means that the new Operator has not checked the cluster yet, so repeat the command. If it is `False`, the message says what to change in the resource. The Operator goes on as soon as it is correct.

### Upgrade one cluster at a time

If one Operator manages several clusters, you can decide when each of them changes. Pause all clusters before the upgrade. Operator 26.0.1 ignores this annotation and manages the clusters until you upgrade it.

```shell
kubectl annotate dorisclusters,dorisdisaggregatedclusters --all --all-namespaces \
  apache.org.doris/reconcile-paused=true --overwrite
```

After the upgrade, remove the annotation from one cluster after the other, for example:

```shell
kubectl -n doris annotate doriscluster doriscluster-sample apache.org.doris/reconcile-paused-
```

### After the upgrade

- If you installed 26.0.1 with YAML, its webhooks stay registered, although nothing uses them any more. If you have not customized them, delete them:

  ```shell
  kubectl delete mutatingwebhookconfiguration doris-operator-mutate-webhook --ignore-not-found
  kubectl delete validatingwebhookconfiguration doris-operator-validate-webhook --ignore-not-found
  kubectl -n doris delete service doris-operator-service --ignore-not-found
  kubectl -n doris delete secret doris-operator-secret-cert --ignore-not-found
  ```

- A Warning event with the reason `PodSettingsKept` names settings of the old version that the Operator keeps, so that the upgrade does not replace Pods. They change with the next change of the Pods, for example with a new image. You do not have to do anything.

## Return to 26.0.1 {#return-to-26-0-1}

**`helm rollback` or the manifest of 26.0.1 alone is not enough.** Operator 26.0.1 does not know everything that 27.0.0 writes into a StatefulSet, and Kubernetes then refuses to create the Pods. In the steps below, you therefore delete the StatefulSets, but not their Pods, and 26.0.1 creates the StatefulSets again. The volumes and the data stay. The steps also help if you have already installed 26.0.1 and Pods are missing.

:::caution Caution
- Plan a maintenance window. Kubernetes replaces every Pod once, and all components at the same time. Only clusters that 26.0.1 created and that have not changed since the upgrade keep their Pods. In our small test clusters, the database stopped for one to two minutes with one FE. With three FEs, writes failed for up to three minutes.
- FE and BE need persistent volumes. Otherwise, FE loses its metadata and BE its data.
- Keep the CRDs of 27.0.0. The CRDs of 26.0.1 would remove the new settings from your clusters for good.
- Let running changes finish first, such as an image update or a scale-in. `RECONCILED` should be `True` for every cluster, as in the [last upgrade step](#upgrade-steps). If 27.0.0 holds a change back, for example because it would remove a voting FE, 26.0.1 makes it at once and without a check.
:::

1. Suspend GitOps tools, save the cluster resources, and stop the Operator. Go on when its Pod is gone.

   ```shell
   kubectl get dorisclusters,dorisdisaggregatedclusters -A -o yaml > clusters-before-return.yaml
   kubectl -n doris scale deployment/doris-operator --replicas=0
   kubectl -n doris wait --for=delete pod -l control-plane=doris-operator --timeout=120s
   ```

2. Change the settings that 26.0.1 does not support, for example `elasticity`, `autoScalingPolicy`, `authSecretProviderClass`, or `systemInitMode`. [Change the cluster resources](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_rollback.md#2-change-the-cluster-resources) says what to write for each of them.

3. Delete the StatefulSets. **Do not leave out `--cascade=orphan`.** Without it, all Pods stop at the same time.

   ```shell
   kubectl delete statefulsets -A -l app.doris.ownerreference/name --cascade=orphan
   kubectl delete statefulsets -A -l app.doris.disaggregated.cluster --cascade=orphan
   ```

4. Install 26.0.1 without its CRDs.

   - With YAML:

     ```shell
     curl -fsSL https://raw.githubusercontent.com/apache/doris-operator/26.0.1/config/operator/operator.yaml \
       | sed 's|apache/doris:operator-latest|apache/doris:operator-26.0.1|g' | kubectl apply -f -
     ```

   - With Helm, name the revision of 26.0.1. Without a number, Helm goes back by one revision only.

     ```shell
     helm -n doris history operator
     helm -n doris rollback operator <revision>
     ```

5. Wait until Kubernetes has replaced the Pods. Repeat the command until `PODS`, `UPDATED`, and `READY` are the same in every line:

   ```shell
   for label in app.doris.ownerreference/name app.doris.disaggregated.cluster; do
     kubectl get statefulsets -A -l "$label" \
       -o custom-columns='NAMESPACE:.metadata.namespace,NAME:.metadata.name,PODS:.spec.replicas,UPDATED:.status.updatedReplicas,READY:.status.readyReplicas'
   done
   ```

6. If you have compute-storage decoupled clusters, [allow 26.0.1 to replace Pods](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_rollback.md#6-allow-2601-to-replace-pods), but only when step 5 is complete. Without this permission, a later update of a compute group never ends.

Some settings behave differently until you upgrade again. See [What is different with 26.0.1](https://github.com/apache/doris-operator/blob/27.0.0/doc/operation/operator_rollback.md#what-is-different-with-2601).
