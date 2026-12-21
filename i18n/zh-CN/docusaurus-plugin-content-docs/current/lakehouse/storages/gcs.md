---
{
    "title": "Google Cloud Storage | Storages",
    "language": "zh-CN",
    "description": "使用 GCP IAM、服务账号模拟或 HMAC 凭据访问 Google Cloud Storage，配置 Doris S3 TVF、导入和 Storage Vault。",
    "sidebar_label": "Google Cloud Storage"
}
---

# Google Cloud Storage

自 4.2.0 起，Doris 可使用 GCP IAM 身份访问 Google Cloud Storage（GCS）。使用应用默认凭据（Application Default Credentials，ADC）或 Compute Engine 实例的服务账号时，SQL 中无需填写密钥。已有的 HMAC 密钥配置仍可使用。

## 选择凭据 {#gcp-iam}

| 访问方式 | `gs.credential_provider_type` | 使用条件 |
| --- | --- | --- |
| 应用默认凭据 | `DEFAULT` | 运行 Doris 的进程可以获取 ADC。在已绑定服务账号的 Google Cloud 虚拟机上，ADC 可以使用该账号 |
| 实例服务账号 | `COMPUTE_ENGINE` | 通过 Compute Engine 元数据服务取得凭据。执行访问的节点需要能够访问该服务 |
| 模拟服务账号 | `DEFAULT` 或 `COMPUTE_ENGINE` | 另设 `gs.impersonation_service_account`。源身份须有权为目标服务账号获取访问令牌，目标账号须有相应的对象访问权限 |
| 公开对象 | `ANONYMOUS` | 仅适用于允许匿名访问的对象。不能模拟服务账号，也不能用于 Storage Vault |
| HMAC 密钥 | 不设置 | 同时填写配对的 Access Key 和 Secret Key，见 [GCS 导入示例](../../data-operate/import/data-source/google-cloud-storage.md) |

## 快速开始

先将下面两行写入无表头的 `events.csv`，上传到已有存储桶的 `demo/events.csv`。将示例中的 `your-bucket` 替换为实际桶名。确保参与访问的 FE 和 BE 都能获取 ADC，并授予相应身份读取该对象的权限。使用通配符时还要允许列举对象。

```text
1,login
2,logout
```

先运行以下 [S3 表值函数](../../sql-manual/sql-functions/table-valued-functions/s3.md) 查询，验证身份和路径是否正确。

```sql
SELECT id, event_name
FROM S3(
    "uri" = "gs://your-bucket/demo/events.csv",
    "provider" = "GCP",
    "gs.credential_provider_type" = "DEFAULT",
    "format" = "csv",
    "column_separator" = ",",
    "csv_schema" = "id:int;event_name:string"
)
ORDER BY id;
```

```text
+----+------------+
| id | event_name |
+----+------------+
|  1 | login      |
|  2 | logout     |
+----+------------+
```

## 认证参数

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `provider` | 字符串 | 可按 URI 等推断 | 建议显式指定 `GCP`。开发版也接受别名 `GCS`。指定其他 provider 时不能使用原生 GCP 认证参数 |
| `gs.credential_provider_type` | 字符串 | 未指定密钥或其他认证方式时为 `DEFAULT` | 可选。可选值见[凭据表](#gcp-iam)。显式指定时不能同时提供 HMAC 密钥、会话令牌、AWS Role、External ID 或 AWS 凭据提供方 |
| `gs.impersonation_service_account` | 字符串 | 空 | 可选，目标服务账号的完整邮箱地址。省略时直接使用来源身份 |
| `gs.endpoint` | 字符串 | `https://storage.googleapis.com` | 可选，GCS 访问端点。原生 GCP OAuth 认证要求使用受信任的 GCS HTTPS 端点和 443 端口，不能包含桶名、路径或查询参数。创建 Storage Vault 时使用 `s3.endpoint` |

## 模拟服务账号导入

下面的示例在选定的 Doris 数据库中创建目标表，再用 S3 Load 异步导入同一文件。账号需要在目标库建表及向目标表导入的权限。将桶名和服务账号邮箱替换为实际值。

```sql
CREATE TABLE gcs_events (
    id INT,
    event_name STRING
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

LOAD LABEL gcs_events_demo
(
    DATA INFILE("gs://your-bucket/demo/events.csv")
    INTO TABLE gcs_events
    COLUMNS TERMINATED BY ","
    FORMAT AS "CSV"
    (id, event_name)
)
WITH S3
(
    "provider" = "GCP",
    "gs.endpoint" = "https://storage.googleapis.com",
    "gs.credential_provider_type" = "COMPUTE_ENGINE",
    "gs.impersonation_service_account" = "reader@your-project.iam.gserviceaccount.com"
);

SHOW LOAD WHERE LABEL = 'gcs_events_demo';
```

等待状态变为 `FINISHED`，再执行 `SELECT * FROM gcs_events ORDER BY id;`，应看到与快速开始相同的两行数据。使用 `DEFAULT` 模拟服务账号时，只需替换凭据来源，并确保 ADC 对应的身份有权模拟该账号。

## 使用限制与排查

- 省略访问密钥不表示匿名访问。读取公开对象时应显式指定 `ANONYMOUS`，不要同时指定模拟账号。
- 如果只有部分查询失败，请检查实际执行访问的 FE、BE 上的凭据来源和网络连通性。模拟账号时分别检查源身份的令牌权限和目标身份的存储权限。
- [Storage Vault](../../sql-manual/sql-statements/cluster-management/storage-management/CREATE-STORAGE-VAULT.md) 需要读写和删除对象，不能使用匿名身份。存算分离模式还要确保访问存储的 Meta Service 和 Recycler 能取得所选凭据。
- 使用 [Iceberg REST Catalog](../metastores/iceberg-rest.md) 时，`iceberg.rest.security.type` 控制 REST 服务认证，`gs.*` 控制 GCS 文件访问。两处授权应分别检查。
