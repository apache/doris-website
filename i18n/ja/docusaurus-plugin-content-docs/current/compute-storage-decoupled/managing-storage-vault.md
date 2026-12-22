---
{
    "title": "Storage Vault の管理：作成、設定、アクセス制御",
    "sidebar_label": "Storage Vault の管理",
    "language": "ja",
    "description": "コンピューティングとストレージを分離したモードで、Storage Vault を作成、確認、変更する方法、テーブルやデータベースの保存先を指定する方法、ユーザーのアクセス権限を管理する方法を説明します。",
    "keywords": ["Storage Vault", "コンピューティングとストレージの分離", "オブジェクトストレージ", "HDFS", "S3", "ストレージ管理", "Doris"]
}
---

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Storage configuration and management for compute-storage decoupled clusters -->

Storage Vault は、Doris がコンピューティングとストレージを分離したモードで使用する、リモート共有ストレージの抽象化です。一つまたは複数の Storage Vault を設定し、テーブルごとに異なる Storage Vault に保存することで、ストレージを柔軟に管理できます。

## Storage Vault を作成する {#create-a-storage-vault}

<!-- Knowledge type: Operational steps -->

**構文**

```sql
CREATE STORAGE VAULT [IF NOT EXISTS] <vault_name>
PROPERTIES
("key" = "value", ...)
```

`<vault_name>` はユーザーが定義する Storage Vault の名前で、以降の操作で一意の識別子として使用します。

### HDFS Storage Vault を作成する {#create-an-hdfs-storage-vault}

<!-- Applicable scenarios: Using HDFS as shared storage -->

HDFS を使用する Storage Vault を作成する前に、Kerberos の認可設定と接続確認を済ませ、すべてのノード（FE ノード、BE ノード、Meta Service を含む）から対象の HDFS にアクセスできることを確認してください。接続は各ノードで Hadoop Client を使って確認できます。

```sql
CREATE STORAGE VAULT IF NOT EXISTS hdfs_vault_demo
PROPERTIES (
    "type"                          = "hdfs",                      -- required
    "fs.defaultFS"                  = "hdfs://127.0.0.1:8020",     -- required
    "path_prefix"                   = "big/data",                  -- optional, typically filled with the business name
    "hadoop.username"               = "user",                      -- optional
    "hadoop.security.authentication" = "kerberos",                 -- optional
    "hadoop.kerberos.principal"     = "hadoop/127.0.0.1@XXX",     -- optional
    "hadoop.kerberos.keytab"        = "/etc/emr.keytab"            -- optional
);
```

### S3 Storage Vault を作成する {#create-an-s3-storage-vault}

<!-- Applicable scenarios: Using object storage (OSS/S3/COS, etc.) as shared storage -->

```sql
CREATE STORAGE VAULT IF NOT EXISTS s3_vault_demo
PROPERTIES (
    "type"           = "S3",                                -- required
    "s3.endpoint"    = "oss-cn-beijing.aliyuncs.com",       -- required
    "s3.region"      = "cn-beijing",                        -- required
    "s3.bucket"      = "bucket",                            -- required
    "s3.root.path"   = "big/data/prefix",                   -- required
    "s3.access_key"  = "ak",                                -- required
    "s3.secret_key"  = "sk",                                -- required
    "provider"       = "OSS",                               -- required
    "use_path_style" = "false"                              -- optional
);
```

:::caution 必要な権限
オブジェクトストレージのパスには、`head`、`get`、`list`、`put`、`multipartUpload`、`delete` のアクセス権限が必要です。
:::

他のクラウドプロバイダーの例やパラメーターの説明については、[CREATE-STORAGE-VAULT](../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT) を参照してください。

4.2.0 以降、Google Cloud Storage で [GCP IAM](../lakehouse/storages/gcs.md#gcp-iam) を使用できます。`provider` を `GCP` に設定し、`gs.credential_provider_type` を `DEFAULT` または `COMPUTE_ENGINE` に設定します。アクセスキーとシークレットキーは指定しません。Storage Vault は匿名アクセスをサポートしていません。設定例は [GCP example](../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT.md) を参照してください。

## Storage Vault の一覧を表示する {#view-storage-vaults}

<!-- Knowledge type: Operational steps -->

**構文**

```sql
SHOW STORAGE VAULTS
```

結果には次の 4 列が含まれます。

| 列 | 説明 |
|--------|-------------|
| Storage Vault 名 | ユーザーが定義した Storage Vault の識別子 |
| Storage Vault ID | システムが割り当てた一意の ID |
| プロパティ | Storage Vault の設定プロパティ |
| デフォルトかどうか | デフォルトの Storage Vault であるかどうか |

## デフォルトの Storage Vault を設定する {#set-the-default-storage-vault}

<!-- Knowledge type: Operational steps -->

**構文**

```sql
SET <vault_name> AS DEFAULT STORAGE VAULT
```

設定後、テーブルの作成時に Storage Vault を明示的に指定しなければ、デフォルトの Storage Vault が自動的に使用されます。

## テーブルの作成時に Storage Vault を指定する {#specify-a-storage-vault-when-creating-a-table}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Binding a storage location to a specific table -->

`storage_vault_name` を指定する `PROPERTIES` 句を `CREATE TABLE` 文に含めます。テーブルのデータは、指定した Storage Vault に保存されます。

:::warning 注意
テーブルの作成が完了すると、そのテーブルの `storage_vault` は **変更できません**。作成後の Storage Vault の切り替えには対応していません。
:::

**例**

```sql
CREATE TABLE IF NOT EXISTS supplier (
    s_suppkey int(11)      NOT NULL COMMENT "",
    s_name    varchar(26)  NOT NULL COMMENT "",
    s_address varchar(26)  NOT NULL COMMENT "",
    s_city    varchar(11)  NOT NULL COMMENT "",
    s_nation  varchar(16)  NOT NULL COMMENT "",
    s_region  varchar(13)  NOT NULL COMMENT "",
    s_phone   varchar(16)  NOT NULL COMMENT ""
)
UNIQUE KEY (s_suppkey)
DISTRIBUTED BY HASH(s_suppkey) BUCKETS 1
PROPERTIES (
    "replication_num"    = "1",
    "storage_vault_name" = "hdfs_demo_vault"
);
```

## データベースの作成時に Storage Vault を指定する {#specify-a-storage-vault-when-creating-a-database}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Setting a default storage location for a database -->

`storage_vault_name` を指定する `PROPERTIES` 句を `CREATE DATABASE` 文に含めます。そのデータベースで新しく作成するテーブルは、Storage Vault を個別に指定しない場合、データベースの Storage Vault 設定を継承します。

**例**

```sql
CREATE DATABASE IF NOT EXISTS `db_test`
PROPERTIES (
    "storage_vault_name" = "hdfs_demo_vault"
);
```

データベースの `storage_vault_name` は [ALTER-DATABASE](../sql-manual/sql-statements/database/ALTER-DATABASE.md) で変更できます。**変更が適用されるのは新規作成するテーブルのみで、既存のテーブルには影響しません。**

:::info 対応バージョンと優先順位

- データベースの作成時に Storage Vault を指定できるのは、**バージョン 3.0.5** 以降です。
- テーブルの作成時に使用する Storage Vault の優先順位は、高い順に **テーブル** > **データベース** > **デフォルトの Storage Vault** です。
- Storage Vault の `VAULT_NAME` を変更すると、データベースに設定した Storage Vault が無効になり、エラーが発生する場合があります。その場合は、データベースに有効な `storage_vault_name` を設定し直す必要があります。

:::

## Storage Vault を変更する {#modify-a-storage-vault}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Updating storage credentials or renaming a Vault -->

`ALTER STORAGE VAULT` は、Storage Vault の変更可能なプロパティを更新します。

### 変更可能なプロパティ {#modifiable-properties}

**S3 Storage Vault** では、次のプロパティを変更できます。

| プロパティ | 説明 |
|----------|-------------|
| `VAULT_NAME` | Storage Vault の名前（名前の変更に使用） |
| `s3.access_key` | アクセスキー ID |
| `s3.secret_key` | シークレットアクセスキー |
| `use_path_style` | パススタイルのアクセスを使用するかどうか |
| `gs.credential_provider_type` | 4.2.0 以降、GCP の Storage Vault では `DEFAULT` または `COMPUTE_ENGINE` を選択できます。 |
| `gs.impersonation_service_account` | 4.2.0 以降、GCP の Storage Vault では、権限を借用するサービスアカウントのメールアドレスを指定できます。空文字列を設定すると、権限の借用が無効になります。 |

**HDFS Storage Vault** では、次のプロパティは **変更できません**。

| プロパティ | 理由 |
|----------|--------|
| `path_prefix` | 変更すると、過去に保存したデータのパスに不整合が生じるため |
| `fs.defaultFS` | 変更すると、書き込み済みのデータにアクセスできなくなるため |

その他のプロパティの説明は、[CREATE-STORAGE-VAULT](../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT) を参照してください。

### 例 {#examples}

S3 Storage Vault を変更する例です。

```sql
ALTER STORAGE VAULT old_s3_vault
PROPERTIES (
    "type"           = "S3",
    "VAULT_NAME"     = "new_s3_vault",
    "s3.access_key"  = "new_ak",
    "s3.secret_key"  = "new_sk"
);
```

HDFS Storage Vault を変更する例です。

```sql
ALTER STORAGE VAULT old_hdfs_vault
PROPERTIES (
    "type"             = "hdfs",
    "VAULT_NAME"       = "new_hdfs_vault",
    "hadoop.username"  = "hdfs"
);
```

## Storage Vault を削除する {#delete-a-storage-vault}

現在、Storage Vault の削除はサポートされていません。

## Storage Vault のアクセス制御 {#storage-vault-access-control}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Storage access control in multi-user environments -->

管理者ユーザーは、指定した MySQL ユーザーまたはロールに Storage Vault の使用権限を付与できます。これにより、テーブルの作成時にその Storage Vault を参照したり、Storage Vault の情報を閲覧したりできるユーザーを制御できます。

Storage Vault に対する `USAGE_PRIV` を持つユーザーまたはロールは、以下の操作を実行できます。

- `SHOW STORAGE VAULTS` でその Storage Vault の情報を表示する
- テーブルの作成時に、その Storage Vault を `PROPERTIES` に指定する

### 権限を付与する {#grant-permissions}

**構文**

```sql
GRANT
    USAGE_PRIV
    ON STORAGE VAULT <vault_name>
    TO { ROLE | USER } {<role> | <user>}
```

**例**

```sql
GRANT USAGE_PRIV ON STORAGE VAULT my_storage_vault TO USER user1;
```

### 権限を取り消す {#revoke-permissions}

**構文**

```sql
REVOKE
    USAGE_PRIV
    ON STORAGE VAULT <vault_name>
    FROM { ROLE | USER } {<role> | <user>}
```

**例**

```sql
REVOKE USAGE_PRIV ON STORAGE VAULT my_storage_vault FROM USER user1;
```

## よくある質問 {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Routine operations and troubleshooting -->

### Q1: 特定の Storage Vault を参照しているテーブルを確認するには？ {#q1-how-do-i-find-out-which-tables-reference-a-specific-storage-vault}

**手順 1**では、`SHOW STORAGE VAULTS` を実行し、対象の Storage Vault の `storage_vault_id` を確認します。

**手順 2**では、以下の SQL クエリを実行して、その Storage Vault を参照しているテーブルを調べます。`PROPERTY_VALUE=3` を実際の `storage_vault_id` の値に置き換えてください。

```sql
SELECT *
FROM information_schema.table_properties
WHERE PROPERTY_NAME = "storage_vault_id"
  AND PROPERTY_VALUE = 3;
```

クエリ結果の例を以下に示します。

```
+---------------+---------------------------------+-------------------------------------+------------------+----------------+
| TABLE_CATALOG | TABLE_SCHEMA                    | TABLE_NAME                          | PROPERTY_NAME    | PROPERTY_VALUE |
+---------------+---------------------------------+-------------------------------------+------------------+----------------+
| internal      | regression_test_vault_p0_create | s3_92ba28c209154d968e680e58dd54d0cc | storage_vault_id | 3              |
+---------------+---------------------------------+-------------------------------------+------------------+----------------+
1 row in set (0.04 sec)
```

### Q2: テーブルの作成後に Storage Vault を変更できますか？ {#q2-can-i-change-the-storage-vault-after-a-table-is-created}

変更できません。テーブルの作成が完了すると、そのテーブルの `storage_vault` プロパティは変更できなくなります。別の Storage Vault を使うには、テーブルを作り直してデータを再ロードする必要があります。

### Q3: Storage Vault の名前を変更すると、変更前から参照していたデータベースに影響しますか？ {#q3-after-renaming-a-storage-vault-are-databases-that-previously-referenced-that-vault-affected}

はい。Storage Vault の `VAULT_NAME` を変更すると、データベースに設定した `storage_vault_name` が無効になり、そのデータベースで新しいテーブルを作成するときにエラーが発生する場合があります。[ALTER-DATABASE](../sql-manual/sql-statements/database/ALTER-DATABASE.md) を使って、データベースに有効な `storage_vault_name` を設定し直す必要があります。
