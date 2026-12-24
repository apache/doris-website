---
{
    "title": "認証の設定",
    "language": "ja",
    "description": "ストレージとコンピュートを分離したクラスターで使用できる二つのクラスター単位の設定方式（環境変数と Secret）を詳しく解説します。パスワードを設定する三つのシナリオの全手順と、Kerberos 認証の設定方法も説明します。",
    "keywords": ["Doris", "ストレージとコンピュートの分離", "Kubernetes", "ユーザー名とパスワード", "Secret", "Kerberos", "認証", "Node_priv"]
}
---

## この章で学ぶこと {#what-you-will-learn-in-this-chapter}

- Doris Operator がクラスターノードを管理するために必要な認証の仕組みを理解する
- 環境変数または Secret を使って管理用の認証情報を設定する
- デプロイ前、デプロイ時、デプロイ後の三つの段階で、ユーザー名とパスワードを正しく設定する
- ストレージとコンピュートを分離したクラスターで Kerberos 認証を設定する

## 設定方針とシナリオの選択 {#configuration-principles-and-scenario-selection}

### 管理用の認証情報が必要な理由 {#why-management-credentials-need-to-be-configured}

Doris のノードを管理するには、ユーザー名とパスワードを使い、MySQL プロトコルで稼働中の FE ノードに接続する必要があります。Doris は [RBAC に類似した権限管理の仕組み](../../../admin-manual/auth/authentication-and-authorization)を採用しています。ノードを管理するには、ユーザーに [Node_priv](../../../admin-manual/auth/authentication-and-authorization#types-of-permissions) 権限が必要です。

デフォルトでは、Doris Operator はすべての権限を持つパスワード未設定の root ユーザーを使い、DorisDisaggregatedCluster リソースで定義されたクラスターをデプロイして管理します。root ユーザーにパスワードを設定した後も Doris Operator がクラスターの管理操作を自動で実行できるように、Node_priv 権限を持つユーザーの名前とパスワードを DorisDisaggregatedCluster リソースに明示的に設定する必要があります。

### 三つのパスワード設定シナリオの比較 {#comparison-of-the-three-password-configuration-scenarios}

クラスターの状態と管理要件に応じて、三つの設定シナリオから選択できます。次の表を参照してください。

| シナリオ | 適用条件 | 作業の複雑さ | コードによる暗号化の要否 |
|------|---------|-----------|-----------------|
| シナリオ 1：デプロイ時に root ユーザーの初期パスワードを設定する | クラスターの初回デプロイ | 中 | 必要（二段階の SHA-1 暗号化） |
| シナリオ 2：デプロイ時に root 以外の管理ユーザーを自動作成する（推奨） | クラスターの初回デプロイ | 低 | 不要 |
| シナリオ 3：デプロイ後に root ユーザーのパスワードを設定する | クラスターがすでに稼働中 | 高 | 不要 |

### 共通の設定方針 {#general-configuration-principles}

どのシナリオでパスワードを設定する場合も、次の点に注意してください。

- **既存ユーザーのパスワードは自動で変更されません**。root や admin などの既存ユーザーについて、Operator がパスワードを自動で変更することは一切ありません。パスワードの設定や変更は手動で行う必要があります。
- **admin ユーザーを管理ユーザーとして使うことは推奨されません**。admin ユーザーは通常、データベースの読み書きにおける最高権限を持つユーザーとして使われ、クラスターの運用・保守には使われません。admin ユーザーには、Operator の一部の機能に必要な権限がありません。
- **root 以外の管理ユーザーは専用にすることを推奨します**。root 以外の管理ユーザーは単一の用途に限定し、他の用途には使わないことを推奨します。これにより、パスワードの変更を Operator に同期できなかったり、権限が失われたりして、運用・保守に支障が出ることを防げます。

### 認証情報を渡す二つの方法 {#two-credential-delivery-methods}

DorisDisaggregatedCluster リソースでは、次の二つの方法で認証情報を設定できます。どのシナリオでも、いずれか一方を選べます。

| 設定方法 | 使用するフィールド | 仕組み |
|---------|---------|---------|
| 環境変数 | `.spec.adminUser` | Operator がユーザー名とパスワードをコンテナの環境変数に自動変換し、コンテナ内のヘルパーサービスがその値を読み取ります。 |
| [Secret](https://kubernetes.io/docs/concepts/configuration/secret/) | `.spec.authSecret` | Operator が Basic Authentication Secret をコンテナ内の所定の場所にファイルとしてマウントし、コンテナ内のヘルパーサービスがファイルの内容を解析します。 |

## シナリオ 1：デプロイ時に root ユーザーの初期パスワードを設定する {#scenario-1-initialize-the-root-user-password-during-deployment}

クラスターを初めてデプロイする際に、root を管理ユーザーとして使い、あらかじめ初期パスワードを設定できます。Doris では、root ユーザーのパスワードを暗号化して `fe.conf` に設定できます。Doris の初回デプロイ時にこのパスワードが適用され、Doris Operator がクラスターノードを自動で管理できるようになります。

設定の流れは次のとおりです。

1. root ユーザーの暗号化パスワードを生成する
2. 暗号化パスワードを `fe.conf` に設定する
3. DorisDisaggregatedCluster に管理用の認証情報を設定する（環境変数または Secret のいずれか一方を選択）

### 手順 1：root ユーザーの暗号化パスワードを生成する {#step-1-generate-the-encrypted-root-password}

Doris では、root ユーザーのパスワードを暗号化して [FE の設定ファイル](../../../admin-manual/config/fe-config#initial_root_password)に設定できます。暗号化には二段階の SHA-1 暗号化を使用します。以下に実装例を示します。

**Java での実装**

```java
import org.apache.commons.codec.digest.DigestUtils;

public static void main(String[] args) {
    // the original password
    String a = "123456";
    String b = DigestUtils.sha1Hex(DigestUtils.sha1(a.getBytes())).toUpperCase();
    // output the 2 stage encrypted password.
    System.out.println("*" + b);
}
```

**Golang での実装**

```go
import (
    "crypto/sha1"
    "encoding/hex"
    "fmt"
    "strings"
)

func main() {
    // original password
    plan := "123456"
    // the first stage encryption.
    h := sha1.New()
    h.Write([]byte(plan))
    eb := h.Sum(nil)

    // the two stage encryption.
    h.Reset()
    h.Write(eb)
    teb := h.Sum(nil)
    dst := hex.EncodeToString(teb)
    tes := strings.ToUpper(fmt.Sprintf("%s", dst))
    // output the 2 stage encrypted password.
    fmt.Println("*" + tes)
}
```

### 手順 2：暗号化パスワードを fe.conf に設定する {#step-2-configure-the-encrypted-password-in-feconf}

前の手順で生成した暗号化パスワードを、設定ファイルの要件に従って `fe.conf` に設定します。[FE の起動パラメーターの設定手順](config-fe#custom-startup-configuration)に従い、設定ファイルを `ConfigMap` として Kubernetes クラスターにデプロイします。

### 手順 3：DorisDisaggregatedCluster に管理用の認証情報を設定する {#step-3-configure-management-credentials-in-dorisdisaggregatedcluster}

設定ファイルに root ユーザーの初期パスワードを指定すると、最初の Doris FE ノードが起動した時点で、そのパスワードが直ちに有効になります。後続のノードがクラスターに参加するとき、Doris Operator は root ユーザーの名前とパスワードを使ってノードを追加します。Doris Operator がクラスターノードを管理できるように、デプロイする DorisDisaggregatedCluster リソースにユーザー名とパスワードを指定する必要があります。

次の二つの方法のうち、いずれか一方で設定してください。

#### 方法 A：環境変数による設定 {#method-a-environment-variable-configuration}

DorisDisaggregatedCluster リソースの `.spec.adminUser.name` に root ユーザー名を、`.spec.adminUser.password` にパスワードを設定します。Doris Operator はこれらの設定をコンテナの環境変数に自動変換し、コンテナ内のヘルパーサービスは環境変数を使ってノードをクラスターに追加します。設定形式は次のとおりです。

```yaml
spec:
    adminUser:
        name: root
        password: ${password}
```

ここで、`${password}` は root ユーザーの暗号化されていないパスワードです。

#### 方法 B：Secret による設定 {#method-b-secret-configuration}

Doris Operator では、ノード管理用のユーザー名とパスワードを [Basic Authentication Secret](https://kubernetes.io/docs/concepts/configuration/secret/#basic-authentication-secret) で指定できます。Doris Operator は Secret をコンテナ内の所定の場所にファイルとして自動でマウントします。コンテナ内のヘルパーサービスはファイルからユーザー名とパスワードを読み取り、それらを使ってノードをクラスターに自動で追加します。Basic Authentication Secret の stringData に含まれるフィールドは、username と password の二つだけです。

**手順 1：Secret を作成してデプロイする**

使用する Basic Authentication Secret を次の形式で設定します。

```yaml
stringData:
    username: root
    password: ${password}
```

ここで、`${password}` は root ユーザーに設定した暗号化されていないパスワードです。

次のコマンドで Secret を Kubernetes クラスターにデプロイします。

```shell
kubectl -n ${namespace} apply -f ${secretFileName}.yaml
```

| パラメーター | 説明 |
|------|------|
| `${namespace}` | DorisDisaggregatedCluster リソースのデプロイ先の名前空間 |
| `${secretFileName}` | デプロイする Secret のファイル名 |

**手順 2：DorisDisaggregatedCluster で Secret を参照する**

デプロイする DorisDisaggregatedCluster リソースに、使用する Secret を指定します。設定は次のとおりです。

```yaml
spec:
    authSecret: ${secretName}
```

ここで、`${secretName}` は root ユーザーの名前とパスワードを格納した Secret の名前です。

## シナリオ 2：デプロイ時に root 以外の管理ユーザーを自動作成する（推奨） {#scenario-2-automatically-create-a-non-root-management-user-during-deployment-recommended}

クラスターを初めてデプロイする際に、Operator で root 以外の専用管理ユーザーを自動作成できます。初回デプロイ時に root ユーザーの初期パスワードが設定されていなければ、環境変数または Secret で root 以外のユーザーとログインパスワードを設定できます。Doris コンテナ内のヘルパーサービスは、Doris にそのユーザーを自動作成し、パスワードを設定して Node_priv 権限を付与します。以降、Doris Operator は自動作成されたユーザーの名前とパスワードを使ってクラスターノードを管理します。

次の二つの方法のうち、いずれか一方で設定してください。

### 方法 A：環境変数による設定 {#method-a-environment-variable-configuration-1}

デプロイする DorisDisaggregatedCluster リソースを次の形式で設定します。

```yaml
spec:
    adminUser:
        name: ${DB_ADMIN_USER}
        password: ${DB_ADMIN_PASSWD}
```

| パラメーター | 説明 |
|------|------|
| `${DB_ADMIN_USER}` | 管理権限を持つユーザーとして作成するユーザーの名前 |
| `${DB_ADMIN_PASSWD}` | 新しいユーザーのパスワード |

### 方法 B：Secret による設定 {#method-b-secret-configuration-1}

**手順 1：Secret を作成してデプロイする**

使用する Basic Authentication Secret を次の形式で設定します。

```yaml
stringData:
    username: ${DB_ADMIN_USER}
    password: ${DB_ADMIN_PASSWD}
```

| パラメーター | 説明 |
|------|------|
| `${DB_ADMIN_USER}` | 新規作成するユーザーの名前 |
| `${DB_ADMIN_PASSWD}` | 新規作成するユーザーに設定するパスワード |

次のコマンドで Secret を Kubernetes クラスターにデプロイします。

```shell
kubectl -n ${namespace} apply -f ${secretFileName}.yaml
```

| パラメーター | 説明 |
|------|------|
| `${namespace}` | DorisDisaggregatedCluster リソースのデプロイ先の名前空間 |
| `${secretFileName}` | デプロイする Secret のファイル名 |

**手順 2：DorisDisaggregatedCluster で Secret を参照する**

DorisDisaggregatedCluster リソースに、次のように使用する Secret を指定します。

```yaml
spec:
    authSecret: ${secretName}
```

ここで、`${secretName}` はデプロイ済みの Basic Authentication Secret の名前です。

:::tip ヒント
デプロイ後に root ユーザーのパスワードを設定してください。Doris Operator は、クラスターノードの管理に使う認証情報を新しいユーザーとそのパスワードに切り替えます。新しく作成したユーザーは削除しないでください。
:::

## シナリオ 3：クラスターのデプロイ後に root ユーザーのパスワードを設定する {#scenario-3-set-the-root-user-password-after-the-cluster-is-deployed}

Doris クラスターのデプロイ後に root ユーザーのパスワードが未設定の場合、Doris Operator がクラスターノードを自動で管理できるように、[Node_priv](../../../admin-manual/auth/authentication-and-authorization#types-of-permissions) 権限を持つユーザーを設定する必要があります。root ユーザーの使用は推奨されません。[ユーザーの作成と権限の付与](../../../sql-manual/sql-statements/account-management/CREATE-USER)を参照し、新しいユーザーを作成して Node_priv 権限を付与します。ユーザーの作成後、新しい管理ユーザーの名前とパスワードを、環境変数または Secret を使って DorisDisaggregatedCluster リソースに設定します。

設定の流れは次のとおりです。

1. MySQL プロトコルを使い、Node_priv 権限を持つユーザーを作成する
2. 新しいユーザーに Node_priv 権限を付与する
3. DorisDisaggregatedCluster に管理用の認証情報を設定する（環境変数または Secret のいずれか一方を選択）

### 手順 1：Node_priv 権限を持つユーザーを作成する {#step-1-create-a-user-with-the-node_priv-privilege}

MySQL プロトコルでデータベースに接続した後、次のコマンドでユーザーを作成し、パスワードを設定します。

```shell
CREATE USER '${DB_ADMIN_USER}' IDENTIFIED BY '${DB_ADMIN_PASSWD}';
```

| パラメーター | 説明 |
|------|------|
| `${DB_ADMIN_USER}` | 作成するユーザーの名前 |
| `${DB_ADMIN_PASSWD}` | 設定するパスワード |

### 手順 2：新しいユーザーに Node_priv 権限を付与する {#step-2-grant-the-node_priv-privilege-to-the-new-user}

MySQL プロトコルでデータベースに接続した後、次のコマンドを実行して新しいユーザーに Node_priv 権限を付与します。

```shell
GRANT NODE_PRIV ON *.*.* TO ${DB_ADMIN_USER};
```

ここで、`${DB_ADMIN_USER}` は新しく作成したユーザーの名前です。

ユーザーの作成、パスワードの設定、権限の付与については、公式の [CREATE-USER](../../../sql-manual/sql-statements/account-management/CREATE-USER) ドキュメントを参照してください。

### 手順 3：DorisDisaggregatedCluster に管理用の認証情報を設定する {#step-3-configure-management-credentials-in-dorisdisaggregatedcluster-1}

次の二つの方法のうち、いずれか一方で設定してください。

#### 方法 A：環境変数による設定 {#method-a-environment-variable-configuration-2}

新しく作成したユーザーの名前とパスワードを、次の形式で DorisDisaggregatedCluster リソースに設定します。

```yaml
spec:
    adminUser:
        name: ${DB_ADMIN_USER}
        password: ${DB_ADMIN_PASSWD}
```

| パラメーター | 説明 |
|------|------|
| `${DB_ADMIN_USER}` | 新しく作成したユーザーの名前 |
| `${DB_ADMIN_PASSWD}` | 新しく作成したユーザーに設定したパスワード |

#### 方法 B：Secret による設定 {#method-b-secret-configuration-2}

**手順 1：Secret を作成してデプロイする**

次の形式で Basic Authentication Secret を作成します。

```yaml
stringData:
    username: ${DB_ADMIN_USER}
    password: ${DB_ADMIN_PASSWD}
```

| パラメーター | 説明 |
|------|------|
| `${DB_ADMIN_USER}` | 新しく作成したユーザーの名前 |
| `${DB_ADMIN_PASSWD}` | 新しく作成したユーザーに設定したパスワード |

次のコマンドで Secret を Kubernetes クラスターにデプロイします。

```shell
kubectl -n ${namespace} apply -f ${secretFileName}.yaml
```

| パラメーター | 説明 |
|------|------|
| `${namespace}` | DorisDisaggregatedCluster リソースのデプロイ先の名前空間 |
| `${secretFileName}` | デプロイする Secret のファイル名 |

**手順 2：DorisDisaggregatedCluster で Secret を参照する**

DorisDisaggregatedCluster リソースに、次のように使用する Secret を指定します。

```yaml
spec:
    authSecret: ${secretName}
```

ここで、`${secretName}` はデプロイ済みの Basic Authentication Secret の名前です。

:::tip ヒント
デプロイ後に root ユーザーのパスワードを設定し、ノード管理権限を持つ新しいユーザーの名前とパスワードを設定すると、既存のサービスのローリング再起動が一回実行されます。
:::

## Kerberos 認証ファイルのマウント {#mounting-kerberos-authentication-files}

この節では、Kubernetes 環境で、ストレージとコンピュートを分離した Doris クラスターに Kerberos 認証ファイルをマウントする方法を説明します。設定後は、Kerberos 認証に必要な設定ファイル `krb5.conf` と鍵ファイル `keytab` が Doris コンテナにマウントされます。[Hive Catalog](../../../lakehouse/catalogs/hive-catalog) などの機能でこれらのファイルを使えるようになり、Doris は Kerberos 認証が有効な Hive やその他の外部データソースに接続できます。

:::caution 注意
この設定は、Kerberos で Doris クラスターにアクセスするためのものではありません。マウント後、Doris はこれらの Kerberos ファイルを使って HDFS などの外部データソースにアクセスできます。
:::

### 前提条件 {#prerequisites}

- Doris Operator 25.5.1 以降
- ストレージとコンピュートを分離した Doris クラスターのバージョン 2.1.10 または 3.0.6 以降

### 必要なファイル {#required-files}

| ファイル | 説明 |
|------|------|
| [krb5.conf](https://web.mit.edu/kerberos/krb5-1.12/doc/admin/conf_files/krb5_conf.html) | Kerberos の設定ファイル |
| [keytab ファイル](https://web.mit.edu/Kerberos/krb5-1.16/doc/basic/keytab_def.html) | Kerberos プリンシパルと暗号鍵を格納するファイル |

### 手順 1：krb5.conf を格納する ConfigMap を作成する {#step-1-create-a-configmap-to-store-krb5conf}

```shell
kubectl create -n ${namespace} configmap ${name} --from-file=krb5.conf
```

| パラメーター | 説明 |
|------|------|
| `${namespace}` | `DorisDisaggregatedCluster` のデプロイ先の名前空間 |
| `${name}` | ConfigMap の名前 |

### 手順 2：keytab ファイルを格納する Secret を作成する {#step-2-create-a-secret-to-store-the-keytab-file}

```shell
kubectl create -n ${namespace} secret generic ${name} --from-file=${xxx.keytab}
```

| パラメーター | 説明 |
|------|------|
| `${namespace}` | `DorisDisaggregatedCluster` のデプロイ先の名前空間 |
| `${name}` | Secret の名前 |
| `${xxx.keytab}` | keytab ファイルの名前 |

:::tip ヒント
複数の `keytab` ファイルをマウントする必要がある場合は、[kubectl create secret のドキュメント](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_secret/)を参照し、複数の `keytab` ファイルを単一の Secret に格納してください。
:::

### 手順 3：DorisDisaggregatedCluster に Kerberos の情報を設定する {#step-3-configure-kerberos-information-in-dorisdisaggregatedcluster}

```yaml
spec:
    kerberosInfo:
        krb5ConfigMap: ${krb5ConfigMapName}
        keytabSecretName: ${keytabSecretName}
        keytabPath: ${keytabPath}
```

| パラメーター | 説明 |
|------|------|
| `${krb5ConfigMapName}` | `krb5.conf` ファイルを格納した ConfigMap の名前 |
| `${keytabSecretName}` | keytab ファイルを格納した Secret の名前 |
| `${keytabPath}` | コンテナ内で keytab ファイルがマウントされるパス |

### 手順 4：Hive Catalog で Kerberos 認証を使用する {#step-4-use-kerberos-authentication-in-hive-catalog}

Kerberos の設定後、Hive Catalog を作成する際に Kerberos 認証を有効にできます。具体的な設定方法については、[Hive Catalog の設定ドキュメント](../../../lakehouse/catalogs/hive-catalog#configuring-catalog)を参照してください。
