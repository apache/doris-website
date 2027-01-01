---
{
    "title": "Deploy Doris Operator",
    "language": "en",
    "description": "Deploying the Doris Operator involves three steps: install the CustomResourceDefinitions, deploy the Operator service, verify the deployment status."
}
---

Deploying the Doris Operator involves three steps: install the CustomResourceDefinitions, deploy the Operator service, verify the deployment status. You can also [install it with Helm](https://doris.apache.org/docs/4.x/install/deploy-on-kubernetes/integrated-storage-compute/install-doris-operator#install-with-helm).

Doris Operator 27.0.0 requires Kubernetes 1.23 or later. If an earlier version of the Operator already runs in the Kubernetes cluster, [upgrade it](https://doris.apache.org/docs/4.x/install/deploy-on-kubernetes/upgrade-operator) instead.

## Step 1: Install CustomResourceDefinitions
Add the custom resource (CRD) of Doris Operator using the following command:
```shell
kubectl apply --server-side -f https://raw.githubusercontent.com/apache/doris-operator/27.0.0/config/crd/bases/crds.yaml
```
## Step 2: Install Doris Operator and RBAC rules
Install Doris Operator using the following command:
```shell
kubectl apply -f https://raw.githubusercontent.com/apache/doris-operator/27.0.0/config/operator/operator.yaml
```
Expected output:
```shell
namespace/doris created
role.rbac.authorization.k8s.io/leader-election-role created
rolebinding.rbac.authorization.k8s.io/leader-election-rolebinding created
clusterrole.rbac.authorization.k8s.io/doris-operator created
clusterrolebinding.rbac.authorization.k8s.io/doris-operator-rolebinding created
serviceaccount/doris-operator created
deployment.apps/doris-operator created
```
## Step 3: Verify Doris Operator status
Check the deployment status of Doris Operator using the following command:
```shell
kubectl get pods -n doris
```
Expected output:
```shell
NAME                              READY   STATUS    RESTARTS   AGE
doris-operator-7f578c86cb-nz6jn   1/1     Running   0          19m
```
