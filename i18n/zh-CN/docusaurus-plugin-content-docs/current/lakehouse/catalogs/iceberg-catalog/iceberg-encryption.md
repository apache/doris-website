---
{
    "title": "Iceberg 加密读取（PME）",
    "language": "zh-CN",
    "description": "配置 Iceberg v3/v4 加密读取，了解 KMS、私有双向 TLS、Parquet 列密钥、Puffin 删除向量和元数据表的支持范围，以及 REST 写入约束和元数据聚合上限。",
    "keywords": ["Iceberg 加密读取", "Parquet Modular Encryption", "PME", "Puffin 删除向量", "KMS", "双向 TLS"]
}
---

## 概述

:::caution 实验性功能

Iceberg PME 加密读取目前是实验性功能，功能、配置和兼容性可能在后续版本中调整。

:::

Iceberg 加密读取计划自 Apache Doris **5.0.0** 起支持。Doris 通过 **Hive Metastore（HMS）或 REST Catalog** 读取 Iceberg v3 和 v4 表，使用 Iceberg 标准加密管理器和原生 Parquet Modular Encryption（PME）。

Doris 读取已经存在的加密表，不负责生成加密数据文件。该能力默认关闭，需要匹配的 FE、BE 和连接器插件、已配置的 KMS，以及 Doris 节点间经过认证的私有 RPC。

| 组件或操作 | 支持范围 |
| --- | --- |
| Catalog 与表版本 | HMS 或 REST；Iceberg v3 和 v4 |
| 加密 Parquet 文件 | `AES_GCM_V1` 或 `AES_GCM_CTR_V1`，支持加密页脚与带签名的明文页脚 |
| 加密 delete 文件 | Parquet position delete 和 equality delete，各自使用独立密钥 |
| Parquet 独立列密钥 | 需要运维人员安装与生产端不透明密钥元数据约定匹配的 provider |
| 加密删除向量 | SDK 加密的 Puffin 文件，支持一个文件包含多个 DV |
| Manifest 与 manifest list | SDK 加密的 Avro/Parquet manifest 和 Avro manifest list；V4 相对路径描述符及混合版本历史保留密钥链 |
| 混合文件 | 明文/加密 Parquet data/delete 文件共存；明文 ORC 数据配合加密 Parquet delete 或 Puffin DV |
| 查询 | 投影、过滤、聚合、JOIN、时间旅行和物理 COUNT |
| 原生 position-delete 元数据 | 通过原生 `$position_deletes` 路径读取 |
| 其他元数据表 | 在 FE 完成认证读取，移除文件密钥元数据后，向 JNI 读取器发送有界的独立行批次 |
| 加密写入与维护 | 不支持 |
| 对明文 REST v3 表的原生写入及生成清单的维护操作 | 关闭加密读取时保留已有支持；`enable_encryption_read=true` 时拒绝执行，因为 REST 无法原子检查并发的加密状态变更 |
| 加密 Avro 或 ORC 数据文件 | 不支持 |
| SQL 结果缓存 | 加密结果不进入缓存，也不重放缓存结果 |

FE 从可信 Catalog 加载元数据，调用 KMS，并准备每个文件的密钥和 AAD。BE 通过受保护的私有 RPC 接收这些信息，解密 data 和 delete 文件。数据文件、position-delete 文件和 equality-delete 文件不会隐式继承彼此的密钥。

`AES_GCM_CTR_V1` 会认证元数据，但不会认证页的数据内容。需要校验页数据完整性时，应在外部写入端选择 `AES_GCM_V1`。详见 [Parquet 加密规范](https://github.com/apache/parquet-format/blob/master/Encryption.md)。

Iceberg 方案加密 data/delete 文件、manifest 和 manifest list，但不加密 metadata JSON；部署仍需保护 Catalog 和元数据的完整性。在外部创建加密表的方法见 [Iceberg 加密指南](https://github.com/apache/iceberg/blob/apache-iceberg-1.12.0/docs/docs/encryption.md)。

## 快速开始

### 前提条件

查询前准备以下条件：

- 由外部写入引擎创建的 Iceberg v3 或 v4 表，使用 SDK 标准加密管理器、已配置的 KMS 和 `encryption.key-id`。仅设置属性不会转换已有明文文件。保留表的加密元数据和历史密钥。
- FE 能访问 Catalog、KMS 和对象存储，BE 能访问物理 data/delete 对象。读取需要解包相应表密钥的权限，例如 AWS KMS `Decrypt` 权限。
- 匹配的 Doris 5.0 FE、BE 和 Iceberg 连接器包，包含原生加密 Parquet reader 和私有 RPC provider。
- 集群 CA，以及每个节点独立的证书和私钥。节点证书必须受配置的集群 CA 信任。

以下示例假设已有表 `analytics.encrypted_events`，其 `id` 列包含 `1, 2, 3, 4`。请替换端点、身份、凭据和表名。由 Catalog 管理员执行配置，查询用户需要对应的表权限。

### 1. 配置私有双向 TLS

在所有参与查询的 FE 和 BE 上配置：

```properties
enable_tls=true
tls_verify_mode=verify_fail_if_no_peer_cert
tls_ca_certificate_path=<cluster-ca-certificate-path>
tls_cert_refresh_interval_seconds=0
```

在 FE 的 `fe.conf` 中增加：

```properties
tls_certificate_path=<fe-certificate-path>
tls_private_key_path=<fe-private-key-path>
tls_excluded_protocols=http,mysql,arrowflight,bdbje
thrift_server_type=THREAD_POOL
```

在 BE 的 `be.conf` 中增加：

```properties
tls_certificate_path=<be-certificate-path>
tls_private_key_path=<be-private-key-path>
tls_private_key_password=
tls_excluded_protocols=http,arrowflight
thrift_server_type_of_fe=THREAD_POOL
```

这些配置启用内置私有 RPC provider。FE 向 BE 下发执行片段，以及 BE 向 FE 获取 split 的 RPC，都必须受到保护。REST Catalog、KMS 或对象存储使用 HTTPS，不会自动配置这两条内部连接。SQL、HTTP 和其他被排除协议按各自机制管理配置。

该 provider 使用静态证书：`tls_cert_refresh_interval_seconds` 保持 `0`，`tls_peer_cert_required_san_dns` 保持为空。BE 私钥必须为未加密的 PEM 文件。在所有参与节点上协调启用 TLS，更换证书或信任文件后重启节点。配置框架见 [TLS 框架](../../../admin-manual/auth/tls-framework.md)。

### 2. 在 Iceberg 插件中启用加密读取

修改每个 FE 安装目录中的 `plugins/connector/iceberg/iceberg.conf`：

```properties
enable_encryption_read=true
```

修改后重启 FE。这是插件部署配置，**不是** Catalog 属性、Session 变量或 `fe.conf` 配置，默认值为 `false`。

在统一重启参与节点前，完成 TLS 和插件配置。外部扫描调度器可能选择的所有存活 BE，都必须提供新鲜的原生加密读取能力证明。插件开关不能跳过 reader、传输或能力检查。

### 3. 创建 Catalog

REST Catalog 认证、KMS 认证和对象存储认证分别解决不同问题。以下 REST 示例使用 OAuth2 访问 Catalog，并为 KMS 与 S3 配置独立的静态凭据：

```sql
CREATE CATALOG encrypted_lake PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = 'rest',
    'iceberg.rest.uri' = 'https://catalog.example.com',
    'iceberg.rest.security.type' = 'oauth2',
    'iceberg.rest.oauth2.credential' = '<client-id>:<client-secret>',
    'iceberg.rest.oauth2.server-uri' = 'https://auth.example.com/oauth/token',
    'iceberg.rest.oauth2.scope' = '<catalog-scope>',
    'io-impl' = 'org.apache.iceberg.aws.s3.S3FileIO',
    'encryption.kms-type' = 'aws',
    'client.region' = 'us-east-1',
    'client.credentials-provider' = 'org.apache.doris.connector.iceberg.glue.ConfigurationAWSCredentialsProvider2x',
    'client.credentials-provider.glue.access_key' = '<kms-access-key>',
    'client.credentials-provider.glue.secret_key' = '<kms-secret-key>',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.region' = 'us-east-1',
    's3.access_key' = '<storage-access-key>',
    's3.secret_key' = '<storage-secret-key>'
);
```

凭据 provider 属性名中的 `glue` 来自该 provider 的既有接口。此处用于为 KMS 的 SDK 客户端提供凭据，不会将 Catalog 类型改为 Glue。请使用 REST 服务实际要求的认证参数和 scope。其他认证模式见 [Iceberg Catalog](../iceberg-catalog.mdx)。

HMS 使用相同的加密和存储配置，连接部分改为 HMS：

```sql
CREATE CATALOG encrypted_hms PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = 'hms',
    'hive.metastore.uris' = 'thrift://metastore.example.com:9083',
    'io-impl' = 'org.apache.iceberg.aws.s3.S3FileIO',
    'encryption.kms-type' = 'aws',
    'client.region' = 'us-east-1',
    'client.credentials-provider' = 'org.apache.doris.connector.iceberg.glue.ConfigurationAWSCredentialsProvider2x',
    'client.credentials-provider.glue.access_key' = '<kms-access-key>',
    'client.credentials-provider.glue.secret_key' = '<kms-secret-key>',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.region' = 'us-east-1',
    's3.access_key' = '<storage-access-key>',
    's3.secret_key' = '<storage-secret-key>'
);
```

示例使用 AWS KMS 兼容客户端。其他 KMS 实现需要对应的 SDK 兼容客户端和运维人员安装的本地依赖，不能由这些示例推断其已通过验证。按部署的凭据管理策略保护和管理凭据。

### 4. 查询表

```sql
SELECT id
FROM encrypted_lake.analytics.encrypted_events
ORDER BY id;
```

```text
1
2
3
4
```

如果 `encrypted_hms` 暴露同一张表，可通过该 Catalog 执行相同查询。成功执行原生加密查询才能证明 reader 与能力准入路径正常，仅能加载 REST 元数据不代表原生执行已经可用。

## 参数说明

| 参数 | 位置与类型 | 默认值 / 是否必需 | 作用 |
| --- | --- | --- | --- |
| `enable_encryption_read` | FE Iceberg 插件；布尔值 | `false`；加密读取必需 | 表达启用意图，需要重启 FE，不跳过执行检查 |
| `parquet_column_key_provider_class` | FE Iceberg 插件；类名 | 默认未设置；仅独立列密钥场景需要 | 使用运维人员安装的 `IcebergParquetColumnKeyProvider`；Catalog/表属性不能指定此类 |
| `split_batch_size` | SQL 会话；正整数 | `8` | 生产者每批 range 数量上限；元数据字节预算可能使实际批次更小 |
| `enable_tls` | FE 和 BE；布尔值 | `false`；此场景必需 | 启用已配置的 TLS provider |
| `tls_verify_mode` | FE 和 BE；字符串 | 设置为 `verify_fail_if_no_peer_cert` | 私有 RPC 要求受信任的对端证书 |
| `tls_certificate_path`、`tls_private_key_path`、`tls_ca_certificate_path` | 节点配置；路径 | 此场景必需 | 节点身份、私钥与集群信任，每个节点使用独立身份 |
| `tls_excluded_protocols` | 节点配置；协议列表 | 按上文设置 | 将内置私有 provider 不处理的协议分开配置 |
| `tls_cert_refresh_interval_seconds` | FE 和 BE；整数 | 此 provider 使用 `0` | 静态身份与信任配置，更换后重启 |
| `thrift_server_type`、`thrift_server_type_of_fe` | 分别配置在 FE 和 BE；字符串 | 设置为 `THREAD_POOL` | 选择此私有 RPC provider 支持的 Thrift 服务模式 |
| `encryption.kms-type` | Catalog；字符串 | 未使用 `encryption.kms-impl` 时必需 | 选择标准 SDK KMS 客户端，示例为 `aws` |
| `encryption.kms-impl` | Catalog；类名 | 预定义 KMS 类型的替代配置 | 使用运维人员已安装的 SDK 兼容 KMS 客户端 |
| `client.region` | Catalog；字符串 | SDK 环境未提供时指定 KMS 区域 | 选择 AWS 客户端区域 |
| `client.credentials-provider` 及其属性 | Catalog；类名与字符串 | 取决于部署的 KMS 认证方式 | 提供 SDK 凭据，示例使用内置静态 provider |
| `kms.endpoint` | Catalog；URI | 可选，默认使用 SDK 服务端点 | 覆盖为兼容 KMS 服务的端点 |
| `s3.*` | Catalog / 存储配置 | 取决于存储认证方式 | 控制物理对象访问，与 Catalog 和 KMS 凭据独立 |
| `encryption.key-id` | 已有外部表元数据 | 由外部写入端设置 | 标识 wrapping key，不要通过移除或修改该属性绕过加密 |

自定义 **KMS 客户端**与自定义**加密管理器**不同。此读取路径要求 SDK 标准加密管理器；安装 KMS 实现不会自动支持另一种文件加密方案。

## 使用示例

### 过滤与聚合

```sql
SELECT COUNT(*), SUM(id)
FROM encrypted_lake.analytics.encrypted_events
WHERE id >= 2;
```

```text
3  9
```

对于已声明加密的表，COUNT 生成物理扫描范围，不直接返回元数据计数。即使启用了外部表 COUNT 下推，执行仍包括权限验证和文件/delete 处理。

### 时间旅行

```sql
SELECT id
FROM encrypted_lake.analytics.encrypted_events
FOR VERSION AS OF <snapshot-id>
ORDER BY id;
```

从 `$snapshots`、外部 Catalog 或 Iceberg 客户端获取快照 ID。结果为该快照可见的行。FE 必须能解包快照所需的所有密钥；当前写入端改用其他密钥后，保留的旧密钥仍可能需要使用。

### Position-delete 行

```sql
SELECT file_path, pos
FROM encrypted_lake.analytics.`encrypted_events$position_deletes`;
```

结果为与该表关联的 position-delete 记录，包括加密 Puffin DV 中的位置。该路径使用原生 reader。

### 元数据表

```sql
SELECT SUM(record_count)
FROM encrypted_lake.analytics.`encrypted_events$files`;
```

```text
4
```

此示例假定没有 delete，因此物理文件的记录数也是 4。`$files` 同时包含数据文件和 delete 文件。若只需数据文件的记录数，使用 `$data_files`；这些计数仍可能大于应用 delete 后查询可见的行数。

元数据表在 FE 解密输入。JNI 读取器接收独立行数据，不接收加密管理器、KMS 凭据或文件密钥。`$files` 中及 `$entries.data_file` 嵌套结构中的 `key_metadata` 字段返回 NULL；`lower_bounds` 等普通二进制统计信息仍可读取。

### 查询用户权限

```sql
CREATE USER pme_reader IDENTIFIED BY '<reader-password>';
GRANT SELECT_PRIV ON encrypted_lake.analytics.* TO pme_reader;
```

该用户查询时，部署仍需具备 Catalog、KMS 和存储访问权限。Doris 表权限不授予 KMS 权限，KMS 权限也不授予 Doris 表权限。

## Parquet 独立列密钥

生产端为物理列配置了与页脚密钥不同的密钥时，使用此选项。Parquet 列密钥元数据采用生产端自己的约定，Iceberg 文件密钥不能单独标识这些列密钥。

在每个 FE 的 Iceberg 插件本地 `lib/` 目录安装可信的 `org.apache.doris.connector.iceberg.IcebergParquetColumnKeyProvider` 实现，在 `iceberg.conf` 配置其完整类名后重启 FE：

```properties
parquet_column_key_provider_class=com.example.iceberg.CustomColumnKeyProvider
```

将示例类名替换为实际安装的实现，并确保实现匹配生产端的元数据约定。Catalog 属性、表属性和 REST 下发配置不能选择类或下载代码。

Provider 接收文件位置、由路径段列表表示的物理列路径、可选的不透明元数据字节，以及受限的 KMS 解包回调。带点号的物理字段名是一个路径段，与嵌套路径不同；不存在的元数据与空字节数组也不同。Provider 返回 16、24 或 32 字节 AES 密钥，并负责遵循生产端的授权规则。

Doris 在调用 provider 前认证页脚，并检查每列经过认证的元数据及路径。每个串行扫描在多个文件页脚间复用同一个 provider 和惰性创建的 KMS 客户端，并在完成、取消或失败时关闭；不同扫描分别持有实例。相同引用可以在一条语句内合并解析，不会据此跳过后续语句的密钥授权。缺少或错误的独立列密钥会明确报错，不会改用页脚密钥。

## 错误处理

| 错误分类 | 处理方式 |
| --- | --- |
| `READ_DISABLED` | 在所有 FE 的插件部署配置中启用开关并重启 |
| `BACKEND_CAPABILITY_UNAVAILABLE` | 检查包版本、私有双向 TLS、FE split 监听器，以及选定计算组内 BE 的新鲜能力证明 |
| `UNSUPPORTED_CATALOG` | 此读取路径使用 HMS 或 REST |
| `UNSUPPORTED_TABLE_FORMAT` | 使用加密 Iceberg v3 或 v4 表 |
| `UNSUPPORTED_ENCRYPTION_MANAGER` | 检查是否使用 SDK 标准加密方案 |
| `UNSUPPORTED_FILE_FORMAT` | 检查实际加密 data/delete 文件；修改默认写入格式不会转换已有文件 |
| `COLUMN_KEY_RESOLUTION_FAILED` | 检查已安装的 provider、生产端元数据约定、密钥访问权限和实际 Parquet 页脚 |
| `METADATA_PLAN_TOO_LARGE` | 对较大的元数据批次启用 `enable_external_table_batch_mode`；该开关不会解除 `$partitions` 的聚合上限 |
| `SCAN_RANGE_TOO_LARGE` | 减少单个 split 携带的元数据或密钥描述；仅当私有传输支持更大的载荷和 RPC 信封时，才可提高 `external_scan_max_single_range_bytes`。批量规划不能拆分单个超大描述 |
| `FRAGMENT_TOO_LARGE` | 受保护的 fragment 超过 64 MiB 序列化上限；支持批量规划的路径可启用外部批量规划，其他路径需缩小扫描范围。原生 position-deletes 使用同步规划 |
| `ENCRYPTION_PLAN_TOO_LARGE` | 若达到同步规划的累计上限，可在支持的路径启用批量规划或缩小扫描范围；若达到单个 task 的上限，使用兼容的外部写入引擎合并 delete 文件或减少密钥描述。批量规划不会放宽单个 task 的上限 |
| `REST_ENCRYPTION_FENCE_UNAVAILABLE` | `enable_encryption_read=true` 时，REST v3+ 原生写入和生成清单的维护操作需要原子检查加密状态，标准 REST 提交条件不提供此能力 |
| `WRITE_UNAVAILABLE` | 使用兼容的外部写入引擎写入或维护加密表 |
| KMS 访问或认证失败 | 修复 KMS 凭据、权限和可用性，热查询不能回退到明文读取 |

密钥元数据或密文认证失败时，需要检查外部表的密钥与物理文件。诊断时保留原有元数据和密钥链。

## 使用限制

- 仅支持读取。启用开关不会开放加密 `INSERT`、`INSERT OVERWRITE`、`UPDATE`、`DELETE`、`MERGE INTO` 或维护操作。
- 不支持加密 Avro 和 ORC 数据文件。明文 ORC 配合加密 delete 文件受支持，但这不代表支持 ORC 数据加密。
- Parquet 独立列密钥需要与生产端匹配的 provider。带签名的明文页脚必须先通过认证，才能用于裁剪或 COUNT 决策。
- 即使开启 `enable_sql_cache` 和 `enable_hive_sql_cache`，加密查询结果也不会进入 SQL 结果缓存，查询仍走物理执行。表采用加密后不能继续依赖以前的明文缓存结果。
- 一次查询成功不代表后续查询已经获得授权。后续需要受保护密钥的语句必须重新授权，共享缓存不会跳过该检查。权限撤销不会强制取消已经取得密钥的 I/O；不需要受保护密钥的语句可能不发起 KMS 请求。
- 启用外部批量规划后，加密 V3/V4 只读扫描可以惰性规划；明文 V3/V4 扫描仍保留同步规划，以维护写入端的 delete 处理状态。
- 元数据单行上限为 4 MiB，序列化批次上限为 6 MiB，同步元数据规划最多保留估算为 64 MiB 的批次。较大的元数据结果需要启用外部批量规划。
- 加密 `$partitions` 的聚合另有 64 MiB 预算，每次保留新的分区前检查。超限时报 `METADATA_PLAN_TOO_LARGE`，批量模式也遵守该上限。
- 懒加载 split 响应以低于 8 MiB 的 range 序列化大小为目标，每个 BE 对应的队列以 32 MiB 的 range 序列化大小为目标。单个较大的 range 会单独发送。FE 可动态修改的正值配置 `external_scan_max_single_range_bytes` 默认为 104792064 字节（100 MiB 减去 64 KiB），最大允许 2147418111 字节；range 超过该值时报 `SCAN_RANGE_TOO_LARGE`。提高该值还要求私有传输的消息上限能容纳载荷和 RPC 信封；它不会改变批次或队列目标。这些是传输大小预算，不代表 FE 总堆内存上限。
- 生产者在估算的 connector 元数据达到 8 MiB 后结束当前批次，包含跨越该阈值的 split；单个超大 split 仍可向前推进。`split_batch_size`（默认 `8`）同时限制每批 range 数量。
- 受保护的同步 fragment 设置 64 MiB 序列化上限，避免 row-group 拆分把共享密钥重复写成超大 fragment。遇到 `FRAGMENT_TOO_LARGE`，支持批量规划的路径可启用外部批量规划，其他路径需缩小扫描范围；原生 position-deletes 仍使用同步规划。
- 同一扫描算子内可复用已认证的 Puffin 数据块，最多保留 8 个块（8 MiB 明文）。不同查询或加密身份必须重新认证。
- 每个加密扫描 task 对估算保留的密钥和 delete 描述设置 64 MiB 预算，包含数据文件密钥。超限时停止解析后续 delete 页脚，报 `ENCRYPTION_PLAN_TOO_LARGE`。
- 原生数据和 `$position_deletes` 的同步规划还对累计保留的密钥设置 64 MiB 上限，同一共享密钥载体的多个切片只计费一次。语句缓存淘汰不会释放规划 range 仍持有的密钥。遇到 `ENCRYPTION_PLAN_TOO_LARGE` 时，可在支持的路径启用批量规划，或缩小扫描范围。
- `$manifests` 流式读取带类型的 manifest-list 描述，并仅格式化投影字段，再执行行复制预算检查。BE 在同一扫描算子内复用已认证的不可变 Parquet 页脚，最多保留 8 项、估算为 64 MiB 的元数据和密钥。活动 reader 可在缓存淘汰后继续持有对象。存储或文件版本、schema 选项、加密描述不同都需要分别认证；加密读取仍绕过进程级明文元数据和页缓存。
- 当 operator 配置 `enable_encryption_read=true` 时，对格式 v3 及以上 REST 表的原生写入及 `rewrite_manifests`、`rewrite_data_files`、`cherrypick_snapshot`、`publish_changes` 会在暂存前拒绝执行，即使当前表仍为明文。标准 REST 提交条件无法识别并发发生的纯加密状态变更。默认值 `false` 保留已有明文 REST 写入行为，但不保证其他写入端并发启用加密时的安全性；此时不能在 Doris 写入期间并发启用表加密。REST Catalog 必须遵守 Iceberg 对 `encryption.key-id` 在表生命周期内保持不可变的要求。已经加密的目标无论此开关如何配置都保持只读。HMS 和 v1/v2 REST 的行为保持不变。

## 最佳实践

- 使用专用集群 CA，并限制节点证书的签发。静态身份与信任文件需匹配 provider 配置，更换时统一协调节点。
- 保留历史快照所需 wrapping key 的访问权限，使用同一 Catalog 和热缓存验证权限撤销与恢复。
- 与外部写入端和表元数据协调 KMS 轮换。仅移动 KMS 别名不会重新包装已有 KEK，别名切换与 Catalog 提交也不是原子操作。保留历史密钥 ID 和属性，并在 FE 冷重启后验证旧快照。
- 为 KMS 和对象存储请求规划容量。加密 COUNT、语句私有的元数据读取与明文元数据 COUNT 的成本不同。
- 为实际工作负载启用前，使用独立 data/delete 密钥的代表性数据执行原生查询。SDK 兼容模拟服务的测试与目标 KMS provider 的验收应分别完成。
