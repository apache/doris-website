---
{
    "title": "FE 配置项 | Config",
    "language": "zh-CN",
    "toc_min_heading_level": 2,
    "toc_max_heading_level": 4,
    "description": "该文档主要介绍 FE 的相关配置项。",
    "sidebar_label": "FE 配置项"
}
---

# Doris FE 配置参数

该文档主要介绍 FE 的相关配置项。

FE 的配置文件 `fe.conf` 通常存放在 FE 部署路径的 `conf/` 目录下。而在 0.14 版本中会引入另一个配置文件 `fe_custom.conf`。该配置文件用于记录用户在运行时动态配置并持久化的配置项。

FE 进程启动后，会先读取 `fe.conf` 中的配置项，之后再读取 `fe_custom.conf` 中的配置项。`fe_custom.conf` 中的配置项会覆盖 `fe.conf` 中相同的配置项。

`fe_custom.conf` 文件的位置可以在 `fe.conf` 通过 `custom_config_dir` 配置项配置。

## 查看配置项

FE 的配置项有两种方式进行查看：

1. FE 前端页面查看

   在浏览器中打开 FE 前端页面 `http://fe_host:fe_http_port/variable`。在 `Configure Info` 中可以看到当前生效的 FE 配置项。

2. 通过命令查看

   FE 启动后，可以在 MySQL 客户端中，通过以下命令查看 FE 的配置项，具体语法参照[SHOW-CONFIG](../../sql-manual/sql-statements/cluster-management/instance-management/SHOW-FRONTEND-CONFIG)：

   `SHOW FRONTEND CONFIG;`

   结果中各列含义如下：

   - Key：配置项名称。
   - Value：当前配置项的值。
   - Type：配置项值类型，如整型、字符串。
   - IsMutable：是否可以动态配置。如果为 true，表示该配置项可以在运行时进行动态配置。如果 false，则表示该配置项只能在 `fe.conf` 中配置并且重启 FE 后生效。
   - MasterOnly：是否为 Master FE 节点独有的配置项。如果为 true，则表示该配置项仅在 Master FE 节点有意义，对其他类型的 FE 节点无意义。如果为 false，则表示该配置项在所有 FE 节点中均有意义。
   - Comment：配置项的描述。

## 设置配置项

自 4.1.5 版本起，`SHOW FRONTEND CONFIG` 和配置导出接口会将非空的敏感配置值显示为 `********`，包括 `initial_root_password`、TLS 私钥密码、HTTPS Key Store 密码和 MySQL SSL 证书密码。空值仍显示为空，表示尚未设置；脱敏不会改变实际生效的配置。

FE 的配置项有两种方式进行配置：

1. 静态配置

   在 `conf/fe.conf` 文件中添加和设置配置项。`fe.conf` 中的配置项会在 FE 进程启动时被读取。没有在 `fe.conf` 中的配置项将使用默认值。

2. 通过 MySQL 协议动态配置

   FE 启动后，可以通过以下命令动态设置配置项。该命令需要管理员权限。

   `ADMIN SET FRONTEND CONFIG ("fe_config_name" = "fe_config_value");`

   不是所有配置项都支持动态配置。可以通过 `SHOW FRONTEND CONFIG;` 命令结果中的 `IsMutable` 列查看是否支持动态配置。

   如果是修改 `MasterOnly` 的配置项，则该命令会直接转发给 Master FE 并且仅修改 Master FE 中对应的配置项。

   **通过该方式修改的配置项将在 FE 进程重启后失效。**

   更多该命令的帮助，可以通过 `HELP ADMIN SET CONFIG;` 命令查看。

3. 通过 HTTP 协议动态配置

   具体请参阅 [Set Config Action](../../admin-manual/open-api/fe-http/set-config-action)

   该方式也可以持久化修改后的配置项。配置项将持久化在 `fe_custom.conf` 文件中，在 FE 重启后仍会生效。

## 应用举例

1. 修改 `async_pending_load_task_pool_size`

   通过 `SHOW FRONTEND CONFIG;` 可以查看到该配置项不能动态配置（`IsMutable` 为 false）。则需要在 `fe.conf` 中添加：

   `async_pending_load_task_pool_size=20`

   之后重启 FE 进程以生效该配置。

2. 修改 `dynamic_partition_enable`

   通过 `SHOW FRONTEND CONFIG;` 可以查看到该配置项可以动态配置（`IsMutable` 为 true）。并且是 Master FE 独有配置。则首先我们可以连接到任意 FE，执行如下命令修改配置：

   ```text
   ADMIN SET FRONTEND CONFIG ("dynamic_partition_enable" = "true");`
   ```

   之后可以通过如下命令查看修改后的值：

   ```text
   set forward_to_master=true;
   SHOW FRONTEND CONFIG;
   ```

   通过以上方式修改后，如果 Master FE 重启或进行了 Master 切换，则配置将失效。可以通过在 `fe.conf` 中直接添加配置项，并重启 FE 后，永久生效该配置项。

3. 修改 `max_distribution_pruner_recursion_depth`

   通过 `SHOW FRONTEND CONFIG;` 可以查看到该配置项可以动态配置（`IsMutable` 为 true）。并且不是 Master FE 独有配置。

   同样，我们可以通过动态修改配置的命令修改该配置。因为该配置不是 Master FE 独有配置，所以需要单独连接到不同的 FE，进行动态修改配置的操作，这样才能保证所有 FE 都使用了修改后的配置值

## 配置项列表

### 元数据与集群管理

#### `meta_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/doris-meta"

Doris 元数据将保存在这里。强烈建议将此目录的存储为：

1. 高写入性能（SSD）

2. 安全（RAID）

#### `catalog_try_lock_timeout_ms`

默认值：5000（ms）

是否可以动态配置：true

元数据锁的 tryLock 超时配置。通常它不需要改变，除非你需要测试一些东西。

#### `datasource_sensitive_property_pattern`

自 Doris 4.2.0 起支持；不能将完整脱敏规则视为 4.0、4.1 或 3.x 的已有能力。

- 类型：string
- 是否可以动态配置：true
- 是否仅 Master 生效：false（FE 本地配置）
- 默认值：

```text
password|passwd|secret|token|credential|access[._-]?key|api[._-]?key
```

在支持的输出入口脱敏时，对数据源属性名及 URL 查询参数名进行不区分大小写查找的正则表达式。其匹配与内置及已注册秘密规则取并集。`(?!)` 只关闭补充表达式；空表达式匹配所有名称。启动、custom 配置加载及运行时更新会拒绝非法表达式。

所有提供查询服务的 FE 应使用相同配置。运行时 SQL 修改不会持久化；重启和加入新 FE 时，应通过 `fe.conf` 或文档中的持久化配置机制保留设置。用法、范围及 URI 规则见 [Catalog 属性脱敏](../../lakehouse/catalog-property-masking.md#配置补充名称规则)。

#### `enable_bdbje_debug_mode`

默认值：false

如果设置为 true，FE 将在 BDBJE 调试模式下启动，在 Web 页面 `System->bdbje` 可以查看相关信息，否则不可以查看

#### `max_bdbje_clock_delta_ms`

默认值：5000（5 秒）

设置非主 FE 到主 FE 主机之间的最大可接受时钟偏差。每当非主 FE 通过 BDBJE 建立到主 FE 的连接时，都会检查该值。如果时钟偏差大于此值，则放弃连接。

#### `metadata_failure_recovery`

从 2.0.2 起，这不再是配置项，写在 `fe.conf` 中不会生效。它改为 FE 的启动参数：

```shell
sh bin/start_fe.sh --daemon --metadata_failure_recovery
```

带上这个参数时，FE 会重置 BDB JE 复制组（删除其他所有可选举节点），并以 Master 身份启动。只在无法选出 Master 时使用，恢复后要去掉这个参数再启动 FE：每次带着它启动都会再次重置复制组。在 Kubernetes 上，请参考 [FE 使用 metadata_failure_recovery 模式启动](../../install/deploy-on-kubernetes/integrated-storage-compute/cluster-operation.md#fe-使用-metadata_failure_recovery-模式启动)。

#### `txn_rollback_limit`

默认值：100

尝试重新加入组时 bdbje 可以回滚的最大 txn 数

#### `bdbje_replica_ack_timeout_second`

默认值：10

元数据会同步写入到多个 Follower FE，这个参数用于控制 Master FE 等待 Follower FE 发送 ack 的超时时间。当写入的数据较大时，可能 ack 时间较长，如果超时，会导致写元数据失败，FE 进程退出。此时可以适当调大这个参数。

#### `grpc_threadmgr_threads_nums`

默认值：4096

在 grpc_threadmgr 中处理 grpc events 的线程数量。

#### `bdbje_lock_timeout_second`

默认值：5

bdbje 操作的 lock timeout  如果 FE WARN 日志中有很多 LockTimeoutException，可以尝试增加这个值

#### `bdbje_heartbeat_timeout_second`

默认值：30

master 和 follower 之间 bdbje 的心跳超时。默认为 30 秒，与 bdbje 中的默认值相同。如果网络遇到暂时性问题，一些意外的长 Java GC 使您烦恼，您可以尝试增加此值以减少错误超时的机会

#### `replica_ack_policy`

默认值：SIMPLE_MAJORITY

选项：ALL, NONE, SIMPLE_MAJORITY

bdbje 的副本 ack 策略。更多信息，请参见：<http://docs.oracle.com/cd/E17277_02/html/java/com/sleepycat/je/Durability.ReplicaAckPolicy.html>

#### `replica_sync_policy`

默认值：SYNC

选项：SYNC, NO_SYNC, WRITE_NO_SYNC

bdbje 的 Follower FE 同步策略。

#### `master_sync_policy`

默认值：SYNC

选项：SYNC, NO_SYNC, WRITE_NO_SYNC

Master FE 的 bdbje 同步策略。如果您只部署一个 Follower FE，请将其设置为“SYNC”。如果你部署了超过 3 个 Follower FE，你可以将这个和下面的 `replica_sync_policy` 设置为 WRITE_NO_SYNC。更多信息，参见：<http://docs.oracle.com/cd/E17277_02/html/java/com/sleepycat/je/Durability.SyncPolicy.html>

#### `bdbje_reserved_disk_bytes`

用于限制 bdbje 能够保留的文件的最大磁盘空间。

默认值：1073741824

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `ignore_meta_check`

默认值：false

是否可以动态配置：true

如果为 true，非主 FE 将忽略主 FE 与其自身之间的元数据延迟间隙，即使元数据延迟间隙超过 `meta_delay_toleration_second`。
非主 FE 仍将提供读取服务。当您出于某种原因尝试停止 Master FE 较长时间，但仍希望非 Master FE 可以提供读取服务时，这会很有帮助。

#### `meta_delay_toleration_second`

默认值：300（5 分钟）

如果元数据延迟间隔超过  `meta_delay_toleration_second`，非主 FE 将停止提供服务

#### `edit_log_port`

默认值：9010

bdbje 端口

#### `edit_log_type`

默认值：BDB

编辑日志类型。
BDB：将日志写入 bdbje
LOCAL：已弃用。

#### `edit_log_roll_num`

默认值：50000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Master FE will save image every  `edit_log_roll_num` meta journals.

#### `force_do_metadata_checkpoint`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，则无论 jvm 内存使用百分比如何，检查点线程都会创建检查点

#### `metadata_checkpoint_memory_threshold`

默认值：60（60%）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果 jvm 内存使用百分比（堆或旧内存池）超过此阈值，则检查点线程将无法工作以避免 OOM。

#### `max_same_name_catalog_trash_num`

用于设置回收站中同名元数据的最大个数，超过最大值时，最早删除的元数据将被彻底删除，不能再恢复。0 表示不保留同名对象。< 0 表示不做限制。

注意：同名元数据的判断会局限在一定的范围内。比如同名 database 的判断会限定在相同 cluster 下，同名 table 的判断会限定在相同 database（指相同 database id）下，同名 partition 的判断会限定在相同 database（指相同 database id）并且相同 table（指相同 table id）下。

默认值：3

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `cluster_id`

默认值：-1

如果节点（FE 或 BE）具有相同的集群 id，则将认为它们属于同一个 Doris 集群。Cluster id 通常是主 FE 首次启动时生成的随机整数。您也可以指定一个。

#### `heartbeat_mgr_blocking_queue_size`

默认值：1024

是否为 Master FE 节点独有的配置项：true

在 heartbeat_mgr 中存储心跳任务的阻塞队列大小。

#### `heartbeat_mgr_threads_num`

默认值：8

是否为 Master FE 节点独有的配置项：true

heartbeat_mgr 中处理心跳事件的线程数。

#### `disable_cluster_feature`

默认值：true

是否可以动态配置：true

多集群功能将在 0.12 版本中弃用，将此配置设置为 true 将禁用与集群功能相关的所有操作，包括：

1. 创建/删除集群
2. 添加、释放 BE/将 BE 添加到集群/停用集群 balance
3. 更改集群的后端数量
4. 链接/迁移数据库

#### `enable_fqdn_mode`

此配置用于 k8s 部署环境。当 enable_fqdn_mode 为 true 时，将允许更改 be 的重建 pod 的 ip。

默认值：false

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

#### `enable_token_check`

默认值：true

为了向前兼容，稍后将被删除。下载 image 文件时检查令牌。

#### `fe_meta_auth_token`

默认值：""（空字符串）

是否可以动态配置：false

FE 之间元数据 HTTP 接口（`image`、`role`、`check`、`put`、`journal_id` 等）的集群认证 Token。Doris 4.0 系列自 4.0.8 版本起新增，4.1 系列自 4.1.4 版本起新增。

设置为非空值后，这些接口在原有的 node-host 校验之上，额外要求调用方携带匹配的 Token 请求头，可以防止非集群成员访问 FE 元数据接口。保持默认空值时行为与旧版本一致，仅做 node-host 校验，因此存量集群和滚动升级不受影响。

:::caution 注意

该配置必须在**所有 FE** 上取值一致，并在启用前写入 `fe.conf`，否则 FE 之间会互相拒绝元数据请求，导致元数据同步失败。

:::

#### `enable_multi_tags`

默认值：false

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

是否开启单 BE 的多标签功能

#### `initial_root_password`

设置 root 用户初始化 2 阶段 SHA-1 加密密码，默认为''，即不设置 root 密码。后续 root 用户的 `set password` 操作会将 root 初始化密码覆盖。

示例：如要配置密码的明文是 `root@123`，可在 Doris 执行 SQL `select password('root@123')` 获取加密密码 `*A00C34073A26B40AB4307650BFB9309D6BFA6999`。

默认值：空字符串

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

#### `enable_cooldown_replica_affinity`

用户可以选择是否首先使用冷却副本进行扫描，默认为 true

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

### 服务

#### `skip_localhost_auth_check`

默认值：false（4.1.6），true（4.1.5 和 4.2.0）

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

4.1 系列自 4.1.6 起默认检查本机登录密码。设为 `true` 时，FE 在 MySQL 密码认证中对来自 `127.0.0.1` 的 `root` 和 `admin` 跳过密码检查。升级前请为本机运维脚本配置登录凭据。仅在[重置密码](../auth/authentication/internal.md)时临时开启，恢复后应显式设为 `false` 并重启相应 FE。

#### `mysql_caching_sha2_password_clients`

默认值：`auto`

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

4.1.6 / 4.2.0 起支持。控制 [MySQL 客户端](../../connection-integration/mysql-proto.mdx) 声明 `caching_sha2_password` 时的认证方式，不改变已有密码的存储格式。

| 值 | 行为 |
| --- | --- |
| `auto` | 对声明此插件且 `_client_version` 主版本号至少为 9 的客户端执行完整认证，其他客户端切换到 `mysql_native_password` |
| `all` | 对所有声明此插件的客户端执行完整认证 |
| `none` | 沿用旧行为，切换到 `mysql_native_password` |

#### `arrow_flight_deferred_query_idle_timeout_second`

默认值：3600（秒）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

自 4.1.5 版本起支持。Arrow Flight SQL 外表批量扫描查询在返回 `GetFlightInfo` 后，仍需保留 FE Coordinator，以便客户端通过 `DoGet` 读取结果时 BE 继续获取 Split。此配置为闲置会话中的这类查询设置资源释放期限，期限从查询开始计时，且不会短于该查询自身的执行超时。到期后释放 Coordinator、Workload Group 排队槽位和 `active_queries` 记录，但不会关闭会话；会话仍由 `wait_timeout` 控制。设置为 `0` 可禁用该期限。

#### `query_port`

默认值：9030

Doris FE 通过 mysql 协议查询连接端口

#### `arrow_flight_sql_port`

默认值：-1

Doris FE 通过 Arrow Flight SQL 协议查询连接端口

#### `frontend_address`

状态：已弃用，不建议使用。

类型:string

描述：显式配置 FE 的 IP 地址，不使用*InetAddress。getByName*获取 IP 地址。通常在*InetAddress 中。getByName*当无法获得预期结果时。只支持 IP 地址，不支持主机名。

默认值:0.0.0.0

#### `priority_networks`

默认值：空

为那些有很多 ip 的服务器声明一个选择策略。请注意，最多应该有一个 ip 与此列表匹配。这是一个以分号分隔格式的列表，用 CIDR 表示法，例如 10.10.10.0/24。如果没有匹配这条规则的 ip，会随机选择一个。

#### `http_port`

默认值：8030

FE http 端口，当前所有 FE http 端口都必须相同

#### `https_port`

默认值：8050

FE https 端口，当前所有 FE https 端口都必须相同

#### `enable_https`

默认值：false

是否开启 FE https 的支持，false 表示支持 http，true 表示同时支持 http 与 https，并且会自动将 http 请求重定向到 https
如果 enable_https 为 true，需要在 fe.conf 中配置 ssl 证书信息

#### `enable_ssl`

默认值：true

如果设置为 true，doris 将与 mysql 服务 建立基于 SSL 协议的加密通道。

#### `qe_max_connection`

默认值：1024

每个 FE 的最大连接数

#### `check_java_version`

默认值：true

Doris 将检查已编译和运行的 Java 版本是否兼容，如果不兼容将抛出 Java 版本不匹配的异常信息，并终止启动

#### `rpc_port`

默认值：9020

FE Thrift Server 的端口

#### `thrift_server_type`

该配置表示 FE 的 Thrift 服务使用的服务模型，类型为 string, 大小写不敏感。

若该参数为 `SIMPLE`, 则使用 `TSimpleServer` 模型，该模型一般不适用于生产环境，仅限于测试使用。

若该参数为 `THREADED`, 则使用 `TThreadedSelectorServer` 模型，该模型为非阻塞式 I/O 模型，即主从 Reactor 模型，该模型能及时响应大量的并发连接请求，在多数场景下有较好的表现。

若该参数为 `THREAD_POOL`, 则使用 `TThreadPoolServer` 模型，该模型为阻塞式 I/O 模型，使用线程池处理用户连接，并发连接数受限于线程池的数量，如果能提前预估并发请求的数量，并且能容忍足够多的线程资源开销，该模型会有较好的性能表现，默认使用该服务模型

#### `thrift_server_max_worker_threads`

默认值：4096

Thrift Server 最大工作线程数

#### `thrift_backlog_num`

默认值：1024

thrift 服务器的 backlog_num 当你扩大这个 backlog_num 时，你应该确保它的值大于 linux `/proc/sys/net/core/somaxconn` 配置

#### `thrift_client_timeout_ms`

默认值：0

thrift 服务器的连接超时和套接字超时配置

thrift_client_timeout_ms 的默认值设置为零以防止读取超时

#### `thrift_max_message_size`

默认值：100MB

thrift 服务器接收请求消息的大小（字节数）上限。如果客户端发送的消息大小超过该值，那么 thrift 服务器会拒绝该请求并关闭连接，这种情况下，client 会遇到错误：“connection has been closed by peer”，使用者可以尝试增大该参数以绕过上述限制。

#### `use_compact_thrift_rpc`

默认值：true

是否使用压缩格式发送查询计划结构体。开启后，可以降低约 50% 的查询计划结构体大小，从而避免一些 "send fragment timeout" 错误。
但是在某些高并发小查询场景下，可能会降低约 10% 的并发度。

#### `grpc_max_message_size_bytes`

默认值：1G

用于设置 GRPC 客户端通道的初始流窗口大小，也用于设置最大消息大小。当结果集较大时，可能需要增大该值。

#### `max_mysql_service_task_threads_num`

默认值：4096

mysql 中处理任务的最大线程数。

#### `mysql_service_io_threads_num`

默认值：4

mysql 中处理 io 事件的线程数。

#### `mysql_nio_backlog_num`

默认值：1024

mysql nio server 的 backlog_num 当你放大这个 backlog_num 时，你应该同时放大 linux `/proc/sys/net/core/somaxconn`文件中的值

#### `broker_timeout_ms`

默认值：10000（10 秒）

Broker rpc 的默认超时时间

#### `backend_rpc_timeout_ms`

FE 向 BE 的 BackendService 发送 rpc 请求时的超时时间，单位：毫秒。

默认值：60000

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

#### `drop_backend_after_decommission`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

该配置用于控制系统在成功下线（Decommission）BE 后，是否 Drop 该 BE。如果为 true，则在 BE 成功下线后，会删除掉该 BE 节点。如果为 false，则在 BE 成功下线后，该 BE 会一直处于 DECOMMISSION 状态，但不会被删除。

该配置在某些场景下可以发挥作用。假设一个 Doris 集群的初始状态为每个 BE 节点有一块磁盘。运行一段时间后，系统进行了纵向扩容，即每个 BE 节点新增 2 块磁盘。因为 Doris 当前还不支持 BE 内部各磁盘间的数据均衡，所以会导致初始磁盘的数据量可能一直远高于新增磁盘的数据量。此时我们可以通过以下操作进行人工的磁盘间均衡：

1. 将该配置项置为 false。
2. 对某一个 BE 节点，执行 decommission 操作，该操作会将该 BE 上的数据全部迁移到其他节点中。
3. decommission 操作完成后，该 BE 不会被删除。此时，取消掉该 BE 的 decommission 状态。则数据会开始从其他 BE 节点均衡回这个节点。此时，数据将会均匀的分布到该 BE 的所有磁盘上。
4. 对所有 BE 节点依次执行 2，3 两个步骤，最终达到所有节点磁盘均衡的目的。

#### `max_backend_down_time_second`

默认值：3600（1 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果 BE 关闭了 `max_backend_down_time_second`，将触发 BACKEND_DOWN 事件。

#### `disable_backend_black_list`

用于禁止 BE 黑名单功能。禁止该功能后，如果向 BE 发送查询请求失败，也不会将这个 BE 添加到黑名单。
该参数适用于回归测试环境，以减少偶发的错误导致大量回归测试失败。

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

#### `max_backend_heartbeat_failure_tolerance_count`

最大可容忍的 BE 节点心跳失败次数。如果连续心跳失败次数超过这个值，则会将 BE 状态置为 dead。
该参数适用于回归测试环境，以减少偶发的心跳失败导致大量回归测试失败。

默认值：1

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `abort_txn_after_lost_heartbeat_time_second`

丢失 be 心跳后丢弃 be 事务的时间。默认时间为三百秒，当三百秒 fe 没有接收到 be 心跳时，会丢弃该 be 的所有事务。

默认值：300(秒)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `enable_access_file_without_broker`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

此配置用于在通过代理访问 bos 或其他云存储时尝试跳过代理

#### `agent_task_resend_wait_time_ms`

默认值：5000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

当代理任务的创建时间被设置的时候，此配置将决定是否重新发送代理任务，当且仅当当前时间减去创建时间大于 `agent_task_task_resend_wait_time_ms` 时，ReportHandler 可以重新发送代理任务。

该配置目前主要用来解决 `PUBLISH_VERSION` 代理任务的重复发送问题，目前该配置的默认值是 5000，是个实验值。

由于把代理任务提交到代理任务队列和提交到 BE 存在一定的时间延迟，所以调大该配置的值可以有效解决代理任务的重复发送问题，

但同时会导致提交失败或者执行失败的代理任务再次被执行的时间延长。

#### `max_agent_task_threads_num`

默认值：4096

是否为 Master FE 节点独有的配置项：true

代理任务线程池中处理代理任务的最大线程数。

#### `remote_fragment_exec_timeout_ms`

默认值：30000（ms）

是否可以动态配置：true

异步执行远程 fragment 的超时时间。在正常情况下，异步远程 fragment 将在短时间内执行。如果系统处于高负载状态，请尝试将此超时设置更长的时间。

#### `auth_token`

默认值：空

用于内部身份验证的集群令牌。

#### `enable_http_server_v2`

默认值：从官方 0.14.0 release 版之后默认是 true，之前默认 false

HTTP Server V2 由 SpringBoot 实现，并采用前后端分离的架构。只有启用 HTTPv2，用户才能使用新的前端 UI 界面

#### `http_api_extra_base_path`

基本路径是所有 API 路径的 URL 前缀。
一些部署环境需要配置额外的基本路径来匹配资源。
此 Api 将返回在 Config.http_api_extra_base_path 中配置的路径。
默认为空，表示未设置。

#### `jetty_server_acceptors`

默认值：2

#### `jetty_server_selectors`

默认值：4

#### `jetty_server_workers`

默认值：0

Jetty 的线程数量由以上三个参数控制。Jetty 的线程架构模型非常简单，分为 acceptors、selectors 和 workers 三个线程池。acceptors 负责接受新连接，然后交给 selectors 处理 HTTP 消息协议的解包，最后由 workers 处理请求。前两个线程池采用非阻塞模型，一个线程可以处理很多 socket 的读写，所以线程池数量较小。

大多数项目，acceptors 线程只需要 1～2 个，selectors 线程配置 2～4 个足矣。workers 是阻塞性的业务逻辑，往往有较多的数据库操作，需要的线程数量较多，具体数量随应用程序的 QPS 和 IO 事件占比而定。QPS 越高，需要的线程数量越多，IO 占比越高，等待的线程数越多，需要的总线程数也越多。

workers 线程池默认不做设置，根据自己需要进行设置

#### `jetty_server_max_http_post_size`

默认值：`100 * 1024 * 1024`  （100MB）

这个是 put 或 post 方法上传文件的最大字节数，默认值：100MB

#### `jetty_server_max_http_header_size`

默认值：1048576（1M）

http header size 配置参数

#### `http_sql_submitter_max_worker_threads`

默认值：2

http 请求处理/api/query 中 sql 任务的最大线程池

#### `http_load_submitter_max_worker_threads`

默认值：2

http 请求处理/api/upload 任务的最大线程池

:::caution 版本行为变更（4.1.4）
`/api/upload` 系列接口已于 4.1.4 版本移除，该配置项也随之移除。详见 [Upload Action](../open-api/fe-http/upload-action)。
:::

### 查询引擎

#### `default_max_query_instances`

默认值：-1

用户属性 max_query_instances 小于等于 0 时，使用该配置，用来限制单个用户同一时刻可使用的查询 instance 个数。该参数小于等于 0 表示无限制。

#### `max_query_retry_time`

默认值：3

是否可以动态配置：true

查询重试次数。如果我们遇到 RPC 异常并且没有将结果发送给用户，则可能会重试查询。您可以减少此数字以避免雪崩灾难。

#### `max_dynamic_partition_num`

默认值：500

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于限制创建动态分区表时可以创建的最大分区数，避免一次创建过多分区。数量由动态分区参数中的“开始”和“结束”决定。

#### `dynamic_partition_enable`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

是否启用动态分区调度，默认启用

#### `dynamic_partition_check_interval_seconds`

默认值：600 秒，10 分钟

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

检查动态分区的频率

#### `max_multi_partition_num`

默认值：4096

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于限制批量创建分区表时可以创建的最大分区数，避免一次创建过多分区。

#### `multi_partition_name_prefix`

默认值：p_

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

使用此参数设置 multi partition 的分区名前缀，仅仅 multi partition 生效，不作用于动态分区，默认前缀是“p_”。

#### `partition_in_memory_update_interval_secs`

默认值：300 (s)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

更新内存中全局分区信息的时间

#### `lower_case_table_names`

默认值：0

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

用于控制用户表表名大小写是否敏感。
该配置只能在集群初始化时配置，初始化完成后集群重启和升级时不能修改。

0：表名按指定存储，比较区分大小写。
1：表名以小写形式存储，比较不区分大小写。
2：表名按指定存储，但以小写形式进行比较。

#### `table_name_length_limit`

默认值：64

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于控制最大的表名长度

#### `cache_enable_sql_mode`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

如果设置为 true，SQL 查询结果集将被缓存。如果查询中所有表的所有分区最后一次访问版本时间的间隔大于 cache_last_version_interval_second，且结果集行数小于 cache_result_max_row_count，且数据大小小于 cache_result_max_data_size，则结果集会被缓存，下一条相同的 SQL 会命中缓存

如果设置为 true，FE 会启用 sql 结果缓存，该选项适用于离线数据更新场景

|                        | case1 | case2 | case3 | case4 |
| ---------------------- | ----- | ----- | ----- | ----- |
| enable_sql_cache       | false | true  | true  | false |
| enable_partition_cache | false | false | true  | true  |

#### `cache_enable_partition_mode`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

如果设置为 true，FE 将从 BE cache 中获取数据，该选项适用于部分分区的实时更新。

#### `cache_result_max_row_count`

默认值：3000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

设置可以缓存的最大行数，详细的原理可以参考官方文档：操作手册->分区缓存

#### `cache_result_max_data_size`

默认值：31457280

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

设置可以缓存的最大数据大小，单位 Bytes

#### `cache_last_version_interval_second`

默认值：30

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

缓存结果时上一版本的最小间隔，该参数区分离线更新和实时更新

#### `max_allowed_in_element_num_of_delete`

默认值：1024

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于限制 delete 语句中 Predicate 的元素个数

#### `max_running_rollup_job_num_per_table`

默认值：1

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

控制 Rollup 作业并发限制

#### `max_distribution_pruner_recursion_depth`

默认值：100

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

这将限制哈希分布修剪器的最大递归深度。例如：其中 a  in（5 个元素）和 b in（4 个元素）和 c in（3 个元素）和 d in（2 个元素）。a/b/c/d 是分布式列，所以递归深度为 5 *4* 3 * 2 = 120，大于 100，因此该分发修剪器将不起作用，只会返回所有 buckets。增加深度可以支持更多元素的分布修剪，但可能会消耗更多的 CPU

通过 `SHOW FRONTEND CONFIG;` 可以查看到该配置项可以动态配置（`IsMutable` 为 true）。并且不是 Master FE 独有配置。

同样，我们可以通过动态修改配置的命令修改该配置。因为该配置不是 Master FE 独有配置，所以需要单独连接到不同的 FE，进行动态修改配置的操作，这样才能保证所有 FE 都使用了修改后的配置值

#### `enable_local_replica_selection`

默认值：false

是否可以动态配置：true

如果设置为 true，Planner 将尝试在与此前端相同的主机上选择 tablet 的副本。
在以下情况下，这可能会减少网络传输：

1. N 个主机，部署了 N 个 BE 和 N 个 FE。

2. 数据有 N 个副本。

3. 高并发查询均匀发送到所有 Frontends

在这种情况下，所有 Frontends 只能使用本地副本进行查询。如果想当本地副本不可用时，使用非本地副本服务查询，请将 enable_local_replica_selection_fallback 设置为 true

#### `enable_local_replica_selection_fallback`

默认值：false

是否可以动态配置：true

与 enable_local_replica_selection 配合使用，当本地副本不可用时，使用非本地副本服务查询。

#### `expr_depth_limit`

默认值：3000

是否可以动态配置：true

限制 expr 树的深度。超过此限制可能会导致在持有 db read lock 时分析时间过长。

#### `expr_children_limit`

默认值：10000

是否可以动态配置：true

限制 expr 树的 expr 子节点的数量。超过此限制可能会导致在持有数据库读锁时分析时间过长。

#### `statistics_sql_max_scanners_concurrency`

默认值：1

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

4.1.6 / 4.2.0 起支持。限制[统计信息收集](../../query-acceleration/optimization-technology-principle/statistics.md) SQL 中每个内表扫描实例的最大扫描并发数。取值为 `0` 至 `256` 的整数，`0` 表示继承全局变量 `max_scanners_concurrency`。

#### `statistics_sql_max_file_scanners_concurrency`

默认值：1

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

4.1.6 / 4.2.0 起支持。限制统计 SQL 中每个文件扫描实例的最大扫描并发数。取值为 `0` 至 `256` 的整数，`0` 表示继承全局变量 `max_file_scanners_concurrency`。

#### `stats_fetch_queue_size`

默认值：100000

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

4.1.6 / 4.2.0 起支持。限制当前 FE 等待加载统计信息缓存的任务数，取值为正整数。队列已满时，新提交的加载任务会被拒绝，相应查询会按统计信息未知处理。可通过[监控指标](../maint-monitor/metrics.md) `doris_fe_stats_cache_load_rejected` 查看累计拒绝次数。修改后需重启 FE。

#### `be_exec_version`

用于定义 fragment 之间传递 block 的序列化格式。

有时我们的一些代码改动会改变 block 的数据格式，为了使得 BE 在滚动升级的过程中能够相互兼容数据格式，我们需要从 FE 下发一个数据版本来决定以什么格式发送数据。

具体的来说，例如集群中有 2 个 BE，其中一台经过升级能够支持最新的$v_1$，而另一台只支持$v_0$，此时由于 FE 还未升级，所以统一下发$v_0$，BE 之间以旧的数据格式进行交互。待 BE 都升级完成，我们再升级 FE，此时新的 FE 会下发$v_1$，集群统一切换到新的数据格式。

默认值为`max_be_exec_version`，如果有特殊需要，我们可以手动设置将格式版本降低，但不应低于`min_be_exec_version`。

需要注意的是，我们应该始终保持该变量的值处于**所有**BE 的`BeExecVersionManager::min_be_exec_version`和`BeExecVersionManager::max_be_exec_version`之间。（也就是说如果一个已经完成更新的集群如果需要降级，应该保证先降级 FE 再降级 BE 的顺序，或者手动在设置中将该变量调低再降级 BE）

#### `max_be_exec_version`

FE 支持的最高数据版本，不可修改，应与配套 BE 的 `BeExecVersionManager::max_be_exec_version` 一致。4.1.5、4.1.6 和 4.2.0 分别为 `13`、`17` 和 `14`。混合版本集群应按所有 BE 共同支持的范围设置 `be_exec_version`，例如包含 4.2.0 BE 的集群不能使用 `17`。在 4.2.0 中使用 `TIMESTAMP_NS` 时，`be_exec_version` 至少为 `14`。

#### `min_be_exec_version`

目前支持的最旧数据版本，不可修改，应与配套版本的 BE 中的`BeExecVersionManager::min_be_exec_version`一致。

#### `max_query_profile_num`

用于设置保存查询的 profile 的最大个数。

默认值：100

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

#### `publish_version_interval_ms`

默认值：10（ms）

两个发布版本操作之间的最小间隔

#### `publish_version_timeout_second`

默认值：30（s）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

一个事务的所有发布版本任务完成的最大等待时间

#### `query_colocate_join_memory_limit_penalty_factor`

默认值：1

是否可以动态配置：true

colocate join PlanFragment instance 的 memory_limit = exec_mem_limit / min (query_colocate_join_memory_limit_penalty_factor, instance_num)

#### `rewrite_count_distinct_to_bitmap_hll`

默认值：true

该变量为 session variable，session 级别生效。

- 类型：boolean
- 描述：**仅对于 AGG 模型的表来说**，当变量为 true 时，用户查询时包含 count(distinct c1) 这类聚合函数时，如果 c1 列本身类型为 bitmap，则 count distinct 会改写为 bitmap_union_count(c1)。当 c1 列本身类型为 hll，则 count distinct 会改写为 hll_union_agg(c1) 如果变量为 false，则不发生任何改写。

### 导入与导出

#### `streaming_cdc_max_snapshot_parallelism`

默认值：16

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

4.1.6 / 4.2.0 起支持。限制 CDC 自动建表同步中每个全量 Task 的 split 调度并行度。小于 1 按 1 处理。即使显式设置了 `snapshot_parallelism` 也不能超过该上限。详见[持续导入](../../data-operate/import/import-way/streaming-job/continuous-load-overview.md)。
#### `streaming_cdc_fetch_splits_batch_size`

默认值：16（4.1.5 之前为 100）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Streaming CDC 每次获取 Split 的批量大小。4.1.5 将默认值从 100 调整为 16，以减小单批请求的规模。

#### `max_export_history_job_num`

默认值：1000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

EXPORT 历史记录的清理阈值。自 4.1.5 版本起，清理只删除 `FINISHED` / `CANCELLED` 历史作业，不删除执行中的作业，因此总记录数可以因活跃作业而超过该值。

#### `enable_pipeline_load`

默认值：true

是否可以动态配置：true

是否开启 Pipeline 引擎执行 Streamload 等导入任务。

#### `enable_vectorized_load`

默认值：true

是否开启向量化导入

#### `enable_new_load_scan_node`

默认值：true

是否开启新的 file scan node

#### `default_max_filter_ratio`

默认值：0

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

可过滤数据（由于数据不规则等原因）的最大百分比。默认值为 0，表示严格模式，只要数据有一条被过滤掉整个导入失败

#### `max_running_txn_num_per_db`

默认值：1000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

这个配置主要是用来控制同一个 DB 的并发导入个数的。

当集群中有过多的导入任务正在运行时，新提交的导入任务可能会报错：

```text
current running txns on db xxx is xx, larger than limit xx
```

该遇到该错误时，说明当前集群内正在运行的导入任务超过了该配置值。此时建议在业务侧进行等待并重试导入任务。

如果使用 Connector 方式写入，该参数的值可以适当调大，上千也没有问题

#### `using_old_load_usage_pattern`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，处理错误的 insert stmt  仍将返回一个标签给用户。用户可以使用此标签来检查导入作业的状态。默认值为 false，表示插入操作遇到错误，不带导入标签，直接抛出异常给用户客户端。

#### `disable_load_job`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

不禁用，如果这设置为 true

- 调用开始 txn api 时，所有挂起的导入作业都将失败
- 调用 commit txn api 时，所有准备导入作业都将失败
- 所有提交的导入作业将等待发布

#### `commit_timeout_second`

默认值：30

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

在提交一个事务之前插入所有数据的最大等待时间
这是命令“commit”的超时秒数

#### `max_unfinished_load_job`

默认值：1000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

最大加载任务数，包括 PENDING、ETL、LOADING、QUORUM_FINISHED。如果超过此数量，则不允许提交导入作业。

#### `db_used_data_quota_update_interval_secs`

默认值：300 (s)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

一个主守护线程将每 `db_used_data_quota_update_interval_secs` 更新数据库 txn 管理器的数据库使用数据配额

为了更好的数据导入性能，在数据导入之前的数据库已使用的数据量是否超出配额的检查中，我们并不实时计算数据库已经使用的数据量，而是获取后台线程周期性更新的值。

该配置用于设置更新数据库使用的数据量的值的时间间隔

#### `disable_show_stream_load`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

是否禁用显示 stream load 并清除内存中的 stream load 记录。

#### `max_stream_load_record_size`

默认值：5000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

可以存储在内存中的最近 stream load 记录的默认最大数量

#### `fetch_stream_load_record_interval_second`

默认值：120

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

获取 stream load 记录间隔

#### `max_bytes_per_broker_scanner`

默认值：`500 * 1024 * 1024 * 1024L`  （500G）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

broker scanner 程序可以在一个 broker 加载作业中处理的最大字节数。通常，每个 BE 都有一个 broker scanner 程序。

#### `default_load_parallelism`

默认值：8

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

单个节点 broker load 导入的默认并发度。
如果用户在提交 broker load 任务时，在 properties 中自行指定了并发度，则采用用户自定义的并发度。
此参数将与`max_broker_concurrency`、`min_bytes_per_broker_scanner`等多个配置共同决定导入任务的并发度。

#### `max_broker_concurrency`

默认值：10

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

broker scanner 的最大并发数。

#### `min_bytes_per_broker_scanner`

默认值：67108864L (64M)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

单个 broker scanner 将读取的最小字节数。

#### `period_of_auto_resume_min`

默认值：10（分钟）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

已暂停的 Routine Load 作业距上次自动重试达到该时长后，下次重试将重新计算退避间隔。同一轮退避中，重试间隔逐步增加，最长为 5 分钟。

#### `max_tolerable_backend_down_num`

默认值：0

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

仅适用于 4.0.0 至 4.0.2，4.0.3 起已移除。当不可用的 BE 数量超过该值时，Routine Load 作业不会自动恢复。

#### `max_routine_load_task_num_per_be`

默认值：1024

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

每个 BE 的最大并发 Routine Load 任务数。该值不应超过 BE 配置 `max_routine_load_thread_pool_size`（默认 1024），即 BE 上 Routine Load 线程池的最大线程数。

#### `max_routine_load_task_concurrent_num`

默认值：256

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

单个 Routine Load 作业的最大并发任务数

#### `max_routine_load_job_num`

默认值：100

最大 Routine Load 作业数，包括 NEED_SCHEDULED, RUNNING, PAUSE

#### `desired_max_waiting_jobs`

默认值：100

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

routine load V2 版本加载的默认等待作业数，这是一个理想的数字。在某些情况下，例如切换 master，当前数量可能超过`desired_max_waiting_jobs`

#### `disable_hadoop_load`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

默认不禁用，将来不推荐使用 hadoop 集群 load。设置为 true 以禁用这种 load 方式。

#### `enable_spark_load`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

是否临时启用 spark load，默认不启用

**注意：** 这个参数在 1.2 版本中已经删除，默认开启 spark_load

#### `spark_load_checker_interval_second`

默认值：60

Spark 负载调度程序运行间隔，默认 60 秒

#### `async_loading_load_task_pool_size`

默认值：10

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

`loading_load`任务执行程序池大小。该池大小限制了正在运行的最大 `loading_load`任务数。

当前，它仅限制 `broker load`的 `loading_load`任务的数量。

#### `async_pending_load_task_pool_size`

默认值：10

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

`pending_load`任务执行程序池大小。该池大小限制了正在运行的最大 `pending_load`任务数。

当前，它仅限制 `broker load`和 `spark load`的 `pending_load`任务的数量。

它应该小于 `max_running_txn_num_per_db`的值

#### `async_load_task_pool_size`

默认值：10

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

此配置只是为了兼容旧版本，此配置已被 `async_loading_load_task_pool_size`取代，以后会被移除。

#### `enable_single_replica_load`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

是否启动单副本数据导入功能。

#### `min_load_timeout_second`

默认值：1（1 秒）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

最小超时时间，适用于所有类型的 load

#### `max_stream_load_timeout_second`

默认值：259200（3 天）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

stream load 和 mini load 最大超时时间

#### `max_load_timeout_second`

默认值：259200（3 天）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

load 最大超时时间，适用于除 stream load 之外的所有类型的加载

#### `stream_load_default_timeout_second`

默认值：86400 * 3（3 天）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

默认 stream load 和 mini load 超时时间

#### `stream_load_default_precommit_timeout_second`

默认值：3600（s）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

默认 stream load 预提交超时时间

#### `stream_load_default_memtable_on_sink_node`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

当 HTTP header 没有设置 `memtable_on_sink_node` 的时候，stream load 是否默认打开前移

#### `insert_load_default_timeout_second`

默认值：3600（1 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

默认 insert load 超时时间

#### `mini_load_default_timeout_second`

默认值：3600（1 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

默认非 stream load 类型的 mini load 的超时时间

#### `broker_load_default_timeout_second`

默认值：14400（4 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Broker load 的默认超时时间

#### `spark_load_default_timeout_second`

默认值：86400 (1 天)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

默认 Spark 导入超时时间

#### `hadoop_load_default_timeout_second`

默认值：86400 * 3 (3 天)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Hadoop 导入超时时间

#### `load_running_job_num_limit`

默认值：0

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Load 任务数量限制，默认 0，无限制

#### `load_input_size_limit_gb`

默认值：0

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Load 作业输入的数据大小，默认是 0，无限制

#### `load_etl_thread_num_normal_priority`

默认值：10

NORMAL 优先级 etl 加载作业的并发数。

#### `load_etl_thread_num_high_priority`

默认值：3

高优先级 etl 加载作业的并发数。

#### `load_pending_thread_num_normal_priority`

默认值：10

NORMAL 优先级挂起加载作业的并发数。

#### `load_pending_thread_num_high_priority`

默认值：3

高优先级挂起加载作业的并发数。加载作业优先级定义为 HIGH 或 NORMAL。所有小批量加载作业都是 HIGH 优先级，其他类型的加载作业是 NORMAL 优先级。设置优先级是为了避免慢加载作业长时间占用线程。这只是内部优化的调度策略。目前，您无法手动指定作业优先级。

#### `load_checker_interval_second`

默认值：5（s）

负载调度器运行间隔。加载作业将其状态从 PENDING 转移到 LOADING 到 FINISHED。加载调度程序将加载作业从 PENDING 转移到 LOADING  而 txn 回调会将加载作业从 LOADING 转移到 FINISHED。因此，当并发未达到上限时，加载作业最多需要一个时间间隔才能完成。

#### `s3_load_endpoint_white_list`

默认值：空

是否可以动态配置：false

S3 Load 允许使用的 Endpoint 白名单，多个值用逗号分隔，例如 `s3_load_endpoint_white_list=a,b,c`。为空表示不设置白名单。

:::caution 版本行为变更（4.1.4）
自 4.1.4 版本起，出于安全考虑该配置项**不再支持动态修改**，只能在 `fe.conf` 中设置并重启 FE 生效，无法再通过 `ADMIN SET FRONTEND CONFIG` 修改。
:::

#### `resource_group_load_success_quorum`

默认值：空

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自 4.1.4 版本起新增。按资源组（Resource Group，即 BE 的 Location Tag）设置导入事务提交时，每个资源组内**必须写入成功的最少副本数**。

取值为逗号分隔的列表，每一项的格式为 `<resource_group>:<min_success_replicas>`，其中 `<min_success_replicas>` 为非负整数。例如：

```properties
resource_group_load_success_quorum=group_a:2,group_b:1
```

事务提交时，如果某个已配置的资源组内写入成功的副本数少于配置值，事务会提交失败。未在配置中出现的资源组不做该项检查。格式非法的配置项会被忽略并在 `fe.log` 中打印告警。

该配置用于多机房 / 多可用区部署下，确保数据在指定机房内至少写入若干副本后才认为导入成功。

#### `enable_adaptive_random_bucket_load`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自 4.1.4 版本起新增。是否开启自适应随机分桶导入。

开启后，FE 会把 Tablet 的位置信息下发给 BE，每个 BE 据此计算出自己持有主副本的本地桶集合；当单个 Tablet 的写入量超过阈值（默认 200 MB）后，在本地桶之间轮转写入。该策略可以降低导入的内存压力，并提升随机分桶（`DISTRIBUTED BY RANDOM`）表的导入吞吐，且对所有导入方式统一生效。

该功能同时受 BE 配置 `enable_table_memtable_flush_backpressure` 与 `table_memtable_flush_pending_count_limit` 的约束，详见 [BE 配置项](./be-config)。

#### `enable_forward_group_commit_stream_load_to_follower`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自 4.1.4 版本起新增。是否将使用 Group Commit 的 Stream Load 请求转发到 Follower FE。

开启后，Group Commit 模式的 Stream Load 会以轮询（Round Robin）方式转发到某个 Follower FE 处理，从而把攒批压力分散到多个 FE 上。

注意：目标表的 `light_schema_change` 属性为 `false` 时不支持该转发，会直接报错。

#### `streaming_job_snapshot_offset_persist_interval_sec`

默认值：300（秒）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自 4.1.4 版本起新增。Streaming Job（持续导入作业）在全量快照阶段，两次持久化 Offset 之间的最小间隔，单位为秒。调小该值可以减少作业重启后需要重放的数据量，但会增加元数据写入频率。

#### `label_keep_max_second`

默认值：`3 * 24 * 3600`  (3 天)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

`label_keep_max_second`后将删除已完成或取消的加载作业的标签，

1. 去除的标签可以重复使用。
2. 设置较短的时间会降低 FE 内存使用量（因为所有加载作业的信息在被删除之前都保存在内存中）

在高并发写的情况下，如果出现大量作业积压，出现 `call frontend service failed`的情况，查看日志如果是元数据写占用锁的时间太长，可以将这个值调成 12 小时，或者更小 6 小时

#### `streaming_label_keep_max_second`

默认值：43200（12 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

对于一些高频负载工作，例如：INSERT、STREAMING LOAD、ROUTINE_LOAD_TASK。如果过期，则删除已完成的作业或任务。

#### `label_clean_interval_second`

默认值：1 * 3600（1 小时）

load 标签清理器将每隔 `label_clean_interval_second` 运行一次以清理过时的作业。

#### `transaction_clean_interval_second`

默认值：30

如果事务 visible 或者 aborted 状态，事务将在 `transaction_clean_interval_second` 秒后被清除，我们应该让这个间隔尽可能短，每个清洁周期都尽快

#### `sync_commit_interval_second`

提交事务的最大时间间隔。若超过了这个时间 channel 中还有数据没有提交，consumer 会通知 channel 提交事务。

默认值：10（秒）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `sync_checker_interval_second`

数据同步作业运行状态检查

默认值：10（秒）

#### `max_sync_task_threads_num`

数据同步作业线程池中的最大线程数量。

默认值：10

#### `min_sync_commit_size`

提交事务需满足的最小 event 数量。若 Fe 接收到的 event 数量小于它，会继续等待下一批数据直到时间超过了 `sync_commit_interval_second` 为止。默认值是 10000 个 events，如果你想修改此配置，请确保此值小于 canal 端的 `canal.instance.memory.buffer.size` 配置（默认 16384），否则在 ack 前 Fe 会尝试获取比 store 队列长度更多的 event，导致 store 队列阻塞至超时为止。

默认值：10000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `min_bytes_sync_commit`

提交事务需满足的最小数据大小。若 Fe 接收到的数据大小小于它，会继续等待下一批数据直到时间超过了 `sync_commit_interval_second` 为止。默认值是 15 MB，如果你想修改此配置，请确保此值小于 canal 端的 `canal.instance.memory.buffer.size` 和 `canal.instance.memory.buffer.memunit` 的乘积（默认 16 MB），否则在 ack 前 Fe 会尝试获取比 store 空间更大的数据，导致 store 队列阻塞至超时为止。

默认值：`15 * 1024 * 1024`（15M）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `max_bytes_sync_commit`

数据同步作业线程池中的最大线程数量。此线程池整个 FE 中只有一个，用于处理 FE 中所有数据同步作业向 BE 发送数据的任务 task，线程池的实现在 `SyncTaskPool` 类。

默认值：10

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `enable_outfile_to_local`

默认值：false

是否允许 outfile 函数将结果导出到本地磁盘

#### `export_tablet_num_per_task`

默认值：5

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

每个导出查询计划的 tablet 数量

#### `export_task_default_timeout_second`

默认值：2 * 3600（2 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

导出作业的默认超时时间

#### `export_running_job_num_limit`

默认值：5

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

运行导出作业的并发限制，默认值为 5，0 表示无限制

#### `export_checker_interval_second`

默认值：5

导出检查器的运行间隔

#### `enable_mow_load_force_take_ms_lock`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

存算分离模式下 Merge-On-Write Unique 表上的导入是否开启强制抢锁功能。开启后，当导入事务在提交阶段尝试获取位于 meta-service 中该表的分布式锁时的等待时间超过一个阈值(由配置`mow_load_force_take_ms_lock_threshold_ms`决定)后，将强制获取该分布式锁。该功能可用于减少高频高并发导入下由于等锁导致的导入延迟长尾。

#### `mow_load_force_take_ms_lock_threshold_ms`

默认值：500

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

存算分离模式下 Merge-On-Write Unique 表上的导入事务强制抢锁的超时阈值。

#### `enable_stream_load_profile`

默认值: false

是否为Master FE节点独有的配置项: false

是否开启StreamLoad profile

### 日志

#### `query_audit_always_on`

默认值：false

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

自 4.2.0 起支持。在每台 FE 的 `fe.conf` 中设置为 `true` 并重启各 FE 后，强制开启 MySQL 查询审计，运行时不能关闭。详见[强制开启查询审计](../audit-plugin.md#强制开启查询审计)。

#### `log_roll_size_mb`

默认值：1024（1G）

一个系统日志和审计日志的最大大小

#### `sys_log_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/log"

这指定了 FE 日志目录。FE 将产生 2 个日志文件：

1. fe.log：FE 进程的所有日志。
2. fe.warn.log FE 进程的所有警告和错误日志。

#### `sys_log_level`

默认值：INFO

日志级别，可选项：INFO, WARN, ERROR, FATAL

#### `sys_log_roll_num`

默认值：10

要保存在  `sys_log_roll_interval` 内的最大 FE 日志文件。默认为 10，表示一天最多有 10 个日志文件

#### `sys_log_verbose_modules`

默认值：{}

详细模块。VERBOSE 级别由 log4j DEBUG 级别实现。

例如：
   sys_log_verbose_modules = org.apache.doris.catalog
   这只会打印包 org.apache.doris.catalog 及其所有子包中文件的调试日志。

#### `sys_log_roll_interval`

默认值：DAY

可选项：

- DAY:  log 前缀是 yyyyMMdd
- HOUR: log 前缀是 yyyyMMddHH

#### `sys_log_delete_age`

默认值：7d

默认为 7 天，如果日志的最后修改时间为 7 天前，则将其删除。

支持格式：

- 7d: 7 天
- 10h: 10 小时
- 60m: 60 分钟
- 120s: 120 秒

#### `sys_log_roll_mode`

默认值：SIZE-MB-1024

日志拆分的大小，每 1G 拆分一个日志文件

#### `sys_log_enable_compress`

默认值：false

控制是否压缩 fe log, 包括 fe.log 及 fe.warn.log。如果开启，则使用 gzip 算法进行压缩。

#### `audit_log_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/log"

审计日志目录：
这指定了 FE 审计日志目录。
审计日志 fe.audit.log 包含所有请求以及相关信息，如  `user, host, cost, status` 等。

#### `audit_log_roll_num`

默认值：90

保留在  `audit_log_roll_interval` 内的最大 FE 审计日志文件。

#### `audit_log_modules`

默认值：{"slow_query", "query", "load", "stream_load"}

慢查询包含所有开销超过 *qe_slow_log_ms* 的查询

#### `qe_slow_log_ms`

默认值：5000（5 秒）

如果查询的响应时间超过此阈值，则会在审计日志中记录为 slow_query。

#### `audit_log_roll_interval`

默认值：DAY

DAY:  log 前缀是：yyyyMMdd
HOUR: log 前缀是：yyyyMMddHH

#### `audit_log_delete_age`

默认值：30d

默认为 30 天，如果日志的最后修改时间为 30 天前，则将其删除。

支持格式：

- 7d     7 天
- 10 小时  10 小时
- 60m    60 分钟
- 120s   120 秒

#### `audit_log_enable_compress`

默认值：false

控制是否压缩 fe.audit.log。如果开启，则使用 gzip 算法进行压缩。

#### `nereids_trace_log_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/log/nereids_trace"

用于存储 nereids trace 日志的目录

### 存储

#### `enable_variant_v2`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

控制 VARIANT 的 V2 执行和存储格式。自 4.2.0 起，Doris 内表的 [VARIANT 关系运算](../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#支持的运算与-cast-规则) 和 Paimon Variant 列读写需要开启此项。Iceberg Variant 列在查询时独立使用 V2 执行格式。

#### `enable_variant_escape_dots_in_keys`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

自 4.2.0 起支持。允许创建和写入启用 [VARIANT 点号转义](../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#keep-dotted-keys-distinct) 的表。只在所有 FE、BE 和存算分离的 Meta Service 都升级完成后开启。先开启 `enable_variant_v2`，否则新建含 VARIANT 列的表时若未显式关闭转义会报错。

开启后，新建含 VARIANT 列的表默认启用 `variant_escape_dots_in_keys`，可在建表时显式设为 `false`。已有表不变。创建新编码表后不支持降级或加入旧节点。

#### `enable_light_index_change`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

控制是否允许轻量级索引变更。4.1 系列自 4.1.6 起，在存算一体模式下按分区[删除倒排索引文件](../../sql-manual/sql-statements/table-and-view/index/DROP-INDEX.md)需要开启此项。4.2.0 不支持按分区删除索引。

#### `inverted_index_storage_format`

默认值：`V3`

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

新建倒排索引使用的默认存储格式。自 4.2.0 起还支持 [SNII](../../table-design/index/inverted-index/overview.md#使用-snii-存储倒排索引)，需要按表启用时可直接设置同名表属性。自 4.1.5 版本起，禁止新建 V1 格式倒排索引，也不允许通过动态配置设置为 `V1`。如果 `fe.conf` 或 `fe_custom.conf` 中生效的值为 `V1`，FE 将拒绝启动，应在升级前改为 `V2` 或 `V3`。已有 V1 表仍可读取，但不能继续添加倒排索引；需要新索引时，应重建为 V2 或 V3 格式的表。

#### `min_replication_num_per_tablet`

默认值：1

用于设置单个 tablet 的最小 replication 数量。

#### `max_replication_num_per_tablet`

默认值：32767

用于设置单个 tablet 的最大 replication 数量。

#### `default_db_data_quota_bytes`

默认值：8192PB

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于设置默认数据库数据配额大小，设置单个数据库的配额大小可以使用：

```
设置数据库数据量配额，单位为B/K/KB/M/MB/G/GB/T/TB/P/PB
ALTER DATABASE db_name SET DATA QUOTA quota;
查看配置
show data （其他用法：HELP SHOW DATA）
```

#### `default_db_replica_quota_size`

默认值：1073741824

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于设置默认数据库 Replica 数量配额大小，设置单个数据库配额大小可以使用：

```
设置数据库Replica数量配额
ALTER DATABASE db_name SET REPLICA QUOTA quota;
查看配置
show data （其他用法：HELP SHOW DATA）
```

#### `recover_with_empty_tablet`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

在某些情况下，某些 tablet 可能会损坏或丢失所有副本。此时数据已经丢失，损坏的 tablet 会导致整个查询失败，无法查询剩余的健康 tablet。

在这种情况下，您可以将此配置设置为 true。系统会将损坏的 tablet 替换为空 tablet，以确保查询可以执行。 （但此时数据已经丢失，所以查询结果可能不准确）

#### `min_clone_task_timeout_sec`  和 `max_clone_task_timeout_sec`

默认值：最小 3 分钟，最大两小时

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

`min_clone_task_timeout_sec` 和 `max_clone_task_timeout_sec` 用于限制克隆任务的最小和最大超时间。一般情况下，克隆任务的超时时间是通过数据量和最小传输速度（5MB/s）来估计的。但在特殊情况下，您可能需要手动设置这两个配置，以确保克隆任务不会因超时而失败。

#### `disable_storage_medium_check`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果 disable_storage_medium_check 为 true，ReportHandler 将不会检查 tablet 的存储介质，并使得存储冷却功能失效，默认值为 false。当您不关心 tablet 的存储介质是什么时，可以将值设置为 true。

#### `decommission_tablet_check_threshold`

默认值：5000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

该配置用于控制 FE 是否执行检测（Decommission）BE 上 Tablets 状态的阈值。如果（Decommission）BE 上的 Tablets 个数大于 0 但小于该阈值，FE 会定时对该 BE 开启一项检测，

如果该 BE 上的 Tablets 数量大于 0 但是所有 Tablets 均处于被回收的状态，那么 FE 会立即下线该（Decommission）BE。注意，不要把该值配置的太大，不然在 Decommission 阶段可能会对 FE 造成性能压力。

#### `partition_rebalance_max_moves_num_per_selection`

默认值：10

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

仅在使用  PartitionRebalancer  时有效，

#### `partition_rebalance_move_expire_after_access`

默认值：600   (s)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

仅在使用  PartitionRebalancer  时有效。如果更改，缓存的移动将被清除

#### tablet_rebalancer_type

默认值：BeLoad

是否为 Master FE 节点独有的配置项：true

rebalancer 类型（忽略大小写）：BeLoad、Partition。如果类型解析失败，默认使用 BeLoad

#### `max_balancing_tablets`

默认值：100

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果 TabletScheduler 中的 balance tablet 数量超过 `max_balancing_tablets`，则不再进行 balance 检查

#### `max_scheduling_tablets`

默认值：2000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果 TabletScheduler 中调度的 tablet 数量超过 `max_scheduling_tablets`，则跳过检查。

#### `disable_balance`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，TabletScheduler 将不会做 balance

#### `disable_disk_balance`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，TabletScheduler 将不会做单个 BE 上磁盘之间的 balance

#### `balance_load_score_threshold`

默认值：0.1 (10%)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

集群 balance 百分比的阈值，如果一个 BE 的负载分数比平均分数低 10%，这个后端将被标记为低负载，如果负载分数比平均分数高 10%，将被标记为高负载。

#### `capacity_used_percent_high_water`

默认值：0.75（75%）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

磁盘容量的高水位使用百分比。这用于计算后端的负载分数

#### `clone_distribution_balance_threshold`

默认值：0.2

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

BE 副本数的平衡阈值。

#### `clone_capacity_balance_threshold`

默认值：0.2

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

- BE 中数据大小的平衡阈值。

  平衡算法为：

   1. 计算整个集群的平均使用容量（AUC）（总数据大小/BE 数）

   2. 高水位为 (AUC * (1 + clone_capacity_balance_threshold))

   3. 低水位为 (AUC * (1 - clone_capacity_balance_threshold))

   4. 克隆检查器将尝试将副本从高水位 BE 移动到低水位 BE。

#### `disable_colocate_balance`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

此配置可以设置为 true 以禁用自动 colocate 表的重新定位和平衡。如果 `disable_colocate_balance'`设置为 true，则 ColocateTableBalancer 将不会重新定位和平衡并置表。

**注意：**

1. 一般情况下，根本不需要关闭平衡。
2. 因为一旦关闭平衡，不稳定的 colocate 表可能无法恢复
3. 最终查询时无法使用 colocate 计划。

#### `balance_slot_num_per_path`

默认值：1

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

balance 时每个路径的默认 slot 数量

#### `disable_tablet_scheduler`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，将关闭副本修复和均衡逻辑。

#### `enable_force_drop_redundant_replica`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，系统会在副本调度逻辑中，立即删除冗余副本。这可能导致部分正在对对应副本写入的导入作业失败，但是会加速副本的均衡和修复速度。
当集群中有大量等待被均衡或修复的副本时，可以尝试设置此参数，以牺牲部分导入成功率为代价，加速副本的均衡和修复。

#### `colocate_group_relocate_delay_second`

默认值：1800

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

重分布一个 Colocation Group 可能涉及大量的 tablet 迁移。因此，我们需要一个更保守的策略来避免不必要的 Colocation 重分布。
重分布通常发生在 Doris 检测到有 BE 节点宕机后。这个参数用于推迟对 BE 宕机的判断。如默认参数下，如果 BE 节点能够在 1800 秒内恢复，则不会触发 Colocation 重分布。

#### `allow_replica_on_same_host`

默认值：false

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

是否允许同一个 tablet 的多个副本分布在同一个 host 上。这个参数主要用于本地测试是，方便搭建多个 BE 已测试某些多副本情况。不要用于非测试环境。

#### `repair_slow_replica`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果设置为 true，会自动检测 compaction 比较慢的副本，并将迁移到其他机器，检测条件是 最慢副本的版本计数超过 `min_version_count_indicate_replica_compaction_too_slow` 的值，且与最快副本的版本计数差异所占比例超过 `valid_version_count_delta_ratio_between_replicas` 的值

#### `min_version_count_indicate_replica_compaction_too_slow`

默认值：200

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

版本计数阈值，用来判断副本做 compaction 的速度是否太慢

#### `skip_compaction_slower_replica`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

如果设置为 true，则在选择可查询副本时，将跳过 compaction 较慢的副本

#### `valid_version_count_delta_ratio_between_replicas`

默认值：0.5

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

最慢副本的版本计数与最快副本的差异有效比率阈值，如果设置 `repair_slow_replica` 为 true，则用于判断是否修复最慢的副本

#### `min_bytes_indicate_replica_too_large`

默认值：`2 * 1024 * 1024 * 1024` (2G)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

数据大小阈值，用来判断副本的数据量是否太大

#### `schedule_slot_num_per_hdd_path`

默认值：4

对于 hdd 盘，tablet 调度程序中每个路径的默认 slot 数量

#### `schedule_slot_num_per_ssd_path`

默认值：8

对于 ssd 盘，tablet 调度程序中每个路径的默认 slot 数量

#### `tablet_repair_delay_factor_second`

默认值：60（s）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

决定修复 tablet 前的延迟时间因素。

1. 如果优先级为 VERY_HIGH，请立即修复。
2. HIGH，延迟 tablet_repair_delay_factor_second  * 1；
3. 正常：延迟 tablet_repair_delay_factor_second * 2；
4. 低：延迟 tablet_repair_delay_factor_second * 3；

#### `tablet_stat_update_interval_second`

默认值：300，（5 分钟）

tablet 状态更新间隔
所有 FE 将在每个时间间隔从所有 BE 获取 tablet 统计信息

#### `storage_flood_stage_usage_percent`

默认值：95（95%）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `storage_flood_stage_left_capacity_bytes`

默认值： `1 * 1024 * 1024 * 1024` (1GB)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

如果磁盘容量达到 `storage_flood_stage_usage_percent` 和 `storage_flood_stage_left_capacity_bytes` 以下操作将被拒绝：

1. load 作业
2. restore 工作

#### `storage_high_watermark_usage_percent`

默认值：85  (85%)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `storage_min_left_capacity_bytes`

默认值： `2 * 1024 * 1024 * 1024`  (2GB)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

`storage_high_watermark_usage_percent` 限制 BE 端存储路径使用最大容量百的分比。  `storage_min_left_capacity_bytes`限制 BE 端存储路径的最小剩余容量。如果达到这两个限制，则不能选择此存储路径作为 tablet 存储目的地。但是对于 tablet 恢复，我们可能会超过这些限制以尽可能保持数据完整性。

#### `catalog_trash_expire_second`

默认值：86400L (1 天)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

删除数据库（表/分区）后，您可以使用 RECOVER stmt 恢复它。这指定了最大数据保留时间。一段时间后，数据将被永久删除。

#### `default_storage_medium`

默认值：HDD

创建表（或分区）时，可以指定其存储介质（HDD 或 SSD）。如果未设置，则指定创建时的默认介质。

#### `default_compression_type`

默认值：LZ4F（4.0.3 之前），ZSTD（4.0.3 及之后）

创建表时可以指定其压缩算法。如果未设置，则此配置项指定创建表时的默认压缩类型。有效值：LZ4、LZ4F、LZ4HC、ZLIB、ZSTD、SNAPPY、NONE（大小写不敏感）。

#### `enable_storage_policy`

是否开启 Storage Policy 功能。该功能用户冷热数据分离功能。

默认值：false。即不开启

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `check_consistency_default_timeout_second`

默认值：600（10 分钟）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

单个一致性检查任务的默认超时。设置足够长以适合您的 tablet 大小。

#### `consistency_check_start_time`

默认值：23

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

一致性检查开始时间

一致性检查器将从 `consistency_check_start_time` 运行到 `consistency_check_end_time`。

如果两个时间相同，则不会触发一致性检查。

#### `consistency_check_end_time`

默认值：23

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

一致性检查结束时间

一致性检查器将从 `consistency_check_start_time` 运行到 `consistency_check_end_time`。

如果两个时间相同，则不会触发一致性检查。

#### `replica_delay_recovery_second`

默认值：0

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

副本之间的最小延迟秒数失败，并且尝试使用克隆来恢复它。

#### `tablet_create_timeout_second`

默认值：1（s）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

创建单个副本的最长等待时间。

例如。
   如果您为每个表创建一个包含 m 个 tablet 和 n 个副本的表，
   创建表请求将在超时前最多运行 (m *n* tablet_create_timeout_second)。

#### `tablet_delete_timeout_second`

默认值：2

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

与 `tablet_create_timeout_second` 含义相同，但在删除 tablet 时使用

#### `delete_job_max_timeout_second`

默认值：300(s)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

Delete 操作的最大超时时间，单位是秒

#### `alter_table_timeout_second`

默认值：86400 * 30（1 月）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

ALTER TABLE 请求的最大超时时间。设置足够长以适合您的表格数据大小

#### `max_replica_count_when_schema_change`

OlapTable 在做 schema change 时，允许的最大副本数，副本数过大会导致 FE OOM。

默认值：100000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `history_job_keep_max_second`

默认值：`7 * 24 * 3600`  （7 天）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

某些作业的最大保留时间。像 schema 更改和 Rollup 作业。

#### `max_create_table_timeout_second`

默认值：1 * 3600（1 小时）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

为了在创建表（索引）不等待太久，设置一个最大超时时间

#### `autobucket_min_buckets`

默认值：3（4.0.8 / 4.1.4 之前为 1）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自动分桶（`DISTRIBUTED BY ... BUCKETS AUTO`）策略推算出的最小分桶数。

**Doris 4.0 系列自 4.0.8 版本起、4.1 系列自 4.1.4 版本起，默认值由 `1` 调整为 `3`。** 旧的默认值会让小分区被推算成单个分桶，并行度和数据分布都不足；调整后自动分桶的结果不会低于 3 个分桶。该变更只影响新创建的分区，已有分区的分桶数不会改变。

#### `autobucket_max_buckets`

默认值：128

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自动分桶策略推算出的最大分桶数。推算结果超过该值时会被截断到该值。

### 外部表

#### `s3_client_http_scheme`

默认值：`https`

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

4.2.0 新增。指定未带协议的 S3 Endpoint 使用的协议，可选 `http` 或 `https`。显式协议优先，请同时核对 BE 和 Meta Service 的同名配置。详见 [S3 存储](../../lakehouse/storages/s3.md)。

#### `jdbc_mysql_restricted_url_parameters`

默认值：`allowLoadLocalInfile,allowUrlInLocalInfile,allowLoadLocalInfileInPath`

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

4.1.6 / 4.2.0 起支持。检查新建或变更 [MySQL JDBC Catalog](../../lakehouse/catalogs/jdbc-mysql-catalog.md) 时的有效连接 URL。默认列表中前两个选项只允许关闭，第三个选项仅允许空值。额外加入列表的其他参数禁止使用。

#### `enable_external_meta_cache_manual_miss_load`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

4.1 系列自 4.1.3 起支持。外部元数据缓存未命中时，FE 默认在缓存内部锁之外加载元数据，避免慢请求阻塞元数据回放。自 4.1.6 / 4.2.0 起，外部数据源引擎注册的缓存项始终采用这种加载方式，即使设为 `false` 也不例外。

#### `external_meta_cache_max_weight`

默认值：`0`

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

自 4.1.4 版本起新增。FE 级别的外部元数据缓存（External Meta Cache）总容量上限。

取值可以是带单位的字节数（如 `1024MB`、`4GB`），也可以是 JVM 最大堆内存的百分比（如 `10%`）。取值为 `0` 时表示不设置全局配额，行为与旧版本一致。

该配额用于统一约束各类外部表元数据缓存（Hive 分区值、Iceberg 表 / 快照 / manifest、Paimon 快照等）的内存占用。单个 Catalog 还可以通过 `meta.cache.max-weight`、`meta.cache.<engine>.<entry>.max-weight` 属性做更细粒度的控制，缓存使用情况可通过 `information_schema.catalog_meta_cache_statistics` 系统表观察。

#### `jdbc_driver_url_white_list`

默认值：空

是否可以动态配置：false

创建 JDBC Catalog 时允许使用的 `driver_url` 白名单，多个值用逗号分隔，例如 `jdbc_driver_url_white_list=a,b,c`。为空表示不设置白名单。

:::caution 版本行为变更（4.1.4）
自 4.1.4 版本起，出于安全考虑该配置项**不再支持动态修改**，只能在 `fe.conf` 中设置并重启 FE 生效，无法再通过 `ADMIN SET FRONTEND CONFIG` 修改。
:::

#### `force_sqlserver_jdbc_encrypt_false`

默认值：false

是否可以动态配置：false

是否强制将 SQLServer JDBC Catalog 的 `encrypt` 参数设置为 `false`。

:::caution 版本行为变更（4.1.4）
该配置会关闭 SQLServer JDBC 的传输加密，属于安全敏感开关。自 4.1.4 版本起**不再支持动态修改**，只能在 `fe.conf` 中设置并重启 FE 生效。
:::

#### `file_scan_node_split_num`

默认值：128

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

multi catalog 并发文件扫描线程数

#### `file_scan_node_split_size`

默认值：`256 * 1024 * 1024`

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

multi catalog 并发文件扫描大小

#### `enable_odbc_mysql_broker_table`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

从 2.1 版本开始，我们不再支持创建 odbc, mysql 和 broker 外表。对于 odbc 外表，可以使用 jdbc 外表或者 jdbc catalog 替代。对于 broker 外表，可以使用 table valued function 替代。

#### `max_hive_partition_cache_num`

hive partition 的最大缓存数量。

默认值：100000

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `hive_metastore_client_timeout_second`

hive metastore 的默认超时时间

默认值：10

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

#### `max_external_cache_loader_thread_pool_size`

外表元数据缓存加载线程池的最大线程数。4.1 系列自 4.1.6 起、4.2 系列自 4.2.1 起，当 [split_producer_parallelism](../../sql-manual/basic-element/session-variables.md#split_producer_parallelism) 为 `0` 时，Hive 扫描使用此值作为并行生成分片的任务数上限。

默认值：64

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `max_external_file_cache_num`

用于 external 外部表的最大文件缓存数量。

默认值：100000

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `max_external_schema_cache_num`

用于 external 外部表的最大 schema 缓存数量。

默认值：10000

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `external_cache_expire_time_minutes_after_access`

设置缓存中的数据，在最后一次访问后多久失效。单位为分钟。
适用于 External Schema Cache 以及 Hive Partition Cache.

默认值：1440

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

#### `es_state_sync_interval_second`

默认值：10

FE 会在每隔 es_state_sync_interval_secs 调用 es api 获取 es 索引分片信息

### 外部资源

#### `ai_resource_allowed_user`

默认值：`*`

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

自 4.1.5 版本起支持。限制允许创建 AI Resource 的用户身份。`*` 表示不额外限制身份，创建者仍需满足原有权限检查；其他取值采用 `'user'@'host'` 格式，必须与当前用户身份匹配。修改后需要重启 FE。

#### `dpp_hadoop_client_path`

默认值：/lib/hadoop-client/hadoop/bin/hadoop

#### `dpp_bytes_per_reduce`

默认值：`100 * 1024 * 1024L` (100M)

#### `dpp_default_cluster`

默认值：palo-dpp

#### `dpp_default_config_str`

默认值：{
            hadoop_configs : 'mapred.job.priority=NORMAL;mapred.job.map.capacity=50;mapred.job.reduce.capacity=50;mapred.hce.replace.streaming=false;abaci.long.stored.job=true;dce.shuffle.enable=false;dfs.client.authserver.force_stop=true;dfs.client.auth.method=0'
        }

#### `dpp_config_str`

默认值：{
            palo-dpp : {
                    hadoop_palo_path : '/dir',
                    hadoop_configs : 'fs.default.name=hdfs://host:port;mapred.job.tracker=host:port;hadoop.job.ugi=user,password'
                }
        }

#### `yarn_config_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/lib/yarn-config"

默认的 Yarn 配置文件目录每次运行 Yarn 命令之前，我们需要检查一下这个路径下是否存在 config 文件，如果不存在，则创建它们。

#### `yarn_client_path`

默认值：DorisFE.DORIS_HOME_DIR + "/lib/yarn-client/hadoop/bin/yarn"

默认 Yarn 客户端路径

#### `spark_launcher_log_dir`

默认值：sys_log_dir + "/spark_launcher_log"

指定的 Spark 启动器日志目录

#### `spark_resource_path`

默认值：空

默认值的 Spark 依赖路径

#### `spark_home_default_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/lib/spark2x"

默认的 Spark home 路径

#### `spark_dpp_version`

默认值：1.0.0

Spark 默认版本号

### 其他参数

#### `tmp_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/temp_dir"

temp dir 用于保存某些过程的中间结果，例如备份和恢复过程。这些过程完成后，将清除此目录中的文件。

#### `custom_config_dir`

默认值：DorisFE.DORIS_HOME_DIR + "/conf"

自定义配置文件目录

配置 `fe_custom.conf` 文件的位置。默认为 `conf/` 目录下。

在某些部署环境下，`conf/` 目录可能因为系统的版本升级被覆盖掉。这会导致用户在运行是持久化修改的配置项也被覆盖。这时，我们可以将 `fe_custom.conf` 存储在另一个指定的目录中，以防止配置文件被覆盖。

#### `plugin_dir`

默认值：DORIS_HOME + "/plugins

插件安装目录

#### `plugin_enable`

默认值:true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

插件是否启用，默认启用

#### `small_file_dir`

默认值：DORIS_HOME_DIR + “/small_files”

保存小文件的目录

#### `max_small_file_size_bytes`

默认值：1M

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

SmallFileMgr 中单个文件存储的最大大小

#### `max_small_file_number`

默认值：100

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

SmallFileMgr 中存储的最大文件数

#### `enable_metric_calculator`

默认值：true

如果设置为 true，指标收集器将作为守护程序计时器运行，以固定间隔收集指标

#### `report_queue_size`

默认值：100

是否可以动态配置：true

是否为  Master FE  节点独有的配置项：true

这个阈值是为了避免在 FE 中堆积过多的报告任务，可能会导致 OOM 异常等问题。

并且每个 BE 每 1 分钟会报告一次 tablet 信息，因此无限制接收报告是不可接受的。
以后我们会优化 tablet 报告的处理速度

**不建议修改这个值**

#### `backup_job_default_timeout_ms`

默认值：86400 * 1000  (1 天)

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

备份作业的默认超时时间

#### `backup_upload_snapshot_batch_size`

默认值：10

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

备份过程中，一个 upload 任务上传的快照数量上限，默认值为 10 个。

#### `restore_reset_index_id`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

4.1 系列自 4.1.6 起废弃，保留此项以兼容已有配置。无论取值如何，恢复表时都会保留二级索引 ID，以便 BE 能找到原有的倒排索引文件。4.1.5 和 4.2.0 仍会在设为 `true` 时重新分配 ID，建议保留默认值。

#### `restore_download_snapshot_batch_size`

默认值：10

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

恢复过程中，一个 download 任务下载的快照数量上限，默认值为 10 个。

#### `max_backup_restore_job_num_per_db`

默认值：10

此配置用于控制每个 DB 能够记录的 backup/restore 任务的数量

#### `max_backup_tablets_per_job`

默认值：300000

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

此配置用于控制每个 backup job 最大涉及的 tablets 数量，以避免因保存过多元数据导致 FE OOM。

#### `enable_quantile_state_type`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

是否开启 quantile_state 数据类型

#### `enable_date_conversion`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

FE 会自动将 Date/Datetime 转换为 DateV2/DatetimeV2(0)。

#### `enable_decimal_conversion`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

FE 将自动将 DecimalV2 转换为 DecimalV3。

#### `proxy_auth_magic_prefix`

默认值：x@8

#### `proxy_auth_enable`

默认值：false

#### `enable_func_pushdown`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

在 ODBC、JDBC 的 MYSQL 外部表查询时，是否将带函数的过滤条件下推到 MYSQL 中执行

#### `jdbc_drivers_dir`

默认值：`${DORIS_HOME}/jdbc_drivers`;

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

用于存放默认的 jdbc drivers

#### `max_error_tablet_of_broker_load`

默认值：3;

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

broker load job 保存的失败 tablet 信息的最大数量

#### `default_db_max_running_txn_num`

默认值：-1

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

用于设置默认数据库事务配额大小。

默认值设置为 -1 意味着使用 `max_running_txn_num_per_db` 而不是 `default_db_max_running_txn_num`。

设置单个数据库的配额大小可以使用：

```
设置数据库事务量配额
ALTER DATABASE db_name SET TRANSACTION QUOTA quota;
查看配置
show data （其他用法：HELP SHOW DATA）
```

#### `prefer_compute_node_for_external_table`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

如果设置为 true，对外部表的查询将优先分配给计算节点。计算节点的最大数量由 `min_backend_num_for_external_table` 控制。如果设置为 false，对外部表的查询将分配给任何节点。

#### `min_backend_num_for_external_table`

默认值：3

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

仅在 `prefer_compute_node_for_external_table` 为 true 时生效。如果计算节点数小于此值，则对外部表的查询将尝试使用一些混合节点，让节点总数达到这个值。
如果计算节点数大于这个值，外部表的查询将只分配给计算节点。

#### `infodb_support_ext_catalog`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

当设置为 false 时，查询 `information_schema` 中的表时，将不再返回 external catalog 中的表的信息。

这个参数主要用于避免因 external catalog 无法访问、信息过多等原因导致的查询 `information_schema` 超时的问题。

#### `enable_query_hit_stats`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

控制是否启用查询命中率统计。默认为 false。

#### `div_precision_increment`

默认值：4

此变量表示增加与/运算符执行的除法操作结果规模的位数。默认为 4。

#### `enable_convert_light_weight_schema_change`

默认值：true

暂时性配置项，开启后会启动后台线程自动将所有的 olap 表修改为可 light schema change，修改结果可通过命令`show convert_light_schema_change [from db]` 来查看，将会展示所有非 light schema change 表的转换结果

#### `disable_local_deploy_manager_drop_node`

默认值：true

禁止 LocalDeployManager 删除节点，防止 cluster.info 文件有误导致节点被删除。

#### `mysqldb_replace_name`

默认值：mysql

Doris 为了兼用 mysql 周边工具生态，会内置一个名为 mysql 的数据库，如果该数据库与用户自建数据库冲突，请修改这个字段，为 doris 内置的 mysql database 更换一个名字

#### `max_auto_partition_num`

默认值：2000

对于自动分区表，防止用户意外创建大量分区，每个 OLAP 表允许的分区数量为`max_auto_partition_num`。默认 2000。

### 计算与存储分离模式

#### `enable_notify_be_after_load_txn_commit`

默认值：true（4.2.0 之前为 false）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自 4.2.0 起默认开启。导入事务提交后，有 Tablet 提交信息时通知 BE 使临时 Rowset 可见。尚未完成的延迟提交不会触发这次通知。与 BE 的 `enable_cloud_make_rs_visible_on_be` 配合使用。

#### `enable_partition_inverted_index_storage_format_rollout`

默认值：false

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

4.2.0 新增。开启后可用表属性 `partition.inverted_index_storage_format` 指定新建分区的倒排索引格式（`V2`、`V3` 或 `SNII`）。关闭时忽略该属性。不会转换已有分区。**动态开启后不允许再动态关闭**，请先确认所有节点支持目标格式。
#### `cloud_edit_log_roll_interval_second`

默认值：3600（秒）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

自 4.1.5 版本起支持。存算分离模式下按时间触发 Edit Log 滚动的间隔，用于在元数据写入较少时推进周期性 Checkpoint。是否到达该间隔是在追加日志时检查，完全没有新日志时不会由独立定时器强制滚动。非正值禁用按时间滚动，按日志条目数滚动的机制仍保留。

#### `cloud_version_syncer_interval_second`

默认值：60（秒，4.1.5 之前为 20）

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

所有 FE 在存算分离模式下后台同步表和分区版本的间隔。需要 `cloud_enable_version_syncer=true`，且全局 / 默认的表或分区版本缓存 TTL 至少有一个为 `Long.MAX_VALUE`，后台同步才运行；有限 TTL 的缓存按读取惰性刷新。4.1.5 将默认间隔从 20 秒调整为 60 秒，以减少 Meta Service 请求。修改后需要重启 FE。

#### `cloud_get_version_task_batch_size`

默认值：200（4.1.5 之前为 2000）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

存算分离版本同步任务中，单个 Get Version 批次包含的表或分区数量上限。4.1.5 将默认值从 2000 调整为 200，以减小单次请求规模。

#### `cloud_version_syncer_get_version_retry_times`

默认值：3

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

自 4.1.5 版本起支持。存算分离后台版本同步任务获取表或分区版本时的最大尝试次数，包含首次请求；默认最多尝试 3 次，而不是首次请求后再重试 3 次。与前台查询的 Meta Service RPC 重试配置独立。

#### `cloud_warm_up_job_scheduler_interval_millisecond`

默认值：1000（毫秒）

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

缓存预热任务的调度间隔。自 4.1.5 版本起，动态修改时要求值大于 `0`，否则返回 `cloud_warm_up_job_scheduler_interval_millisecond must be greater than 0`。

#### `max_active_cloud_warm_up_job`

默认值：10

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

同时调度的缓存预热任务数量。自 4.1.5 版本起，动态调整会同时更新预热执行器的并发数；非正值暂停调度新的预热工作。

#### `cluster_id`

默认值：-1

如果节点（FE 或 BE）具有相同的集群 ID，则将认为它们属于同一个 Doris 集群。您应该在计算和存储分离模式中指定一个随机整数。

#### `deploy_mode`

默认值： ""

描述：FE 运行的模式。`cloud` 表示解耦的存储 - 计算模式。

#### `meta_service_endpoint`

默认值： ""

Meta Service 的端点应以 'host1:port,host2:port' 的格式指定。此配置对于存储和计算分离模式是必要的。

#### `enable_group_commit_streamload_be_forward`

默认值：false

是否可以动态配置：true

是否开启存算分离模式下 Group Commit 的 Stream Load BE 转发能力。仅在存算分离模式且请求使用 Group Commit 时生效。

开启后，FE 会把 Stream Load 请求重定向到 `_stream_load_forward` 接口，由收到请求的 BE 再转发到该表对应的目标 BE，避免负载均衡器随机分发打散同一张表的 Group Commit 攒批。

需要在 FE 和 BE 上同时开启同名配置。**Doris 4.0 系列自 4.0.8 版本起、4.1 系列自 4.1.4 版本起，BE 端的 `_stream_load_forward` 接口受 BE 同名配置控制：关闭时返回 `403 Forbidden`，开启后访问还需要通过认证并具备全局 `LOAD` 权限**，详见 [Group Commit](../../data-operate/import/load-best-practices/group-commit-manual) 与 [BE 配置项](./be-config)。

#### `default_get_version_from_ms_timeout_second`

默认值：30（秒）

是否可以动态配置：false

FE 向 Meta Service 获取版本号（Version）的超时时间。

:::caution 版本行为变更（4.1.4）
默认值自 4.1.4 版本起由 `3` 秒调整为 `30` 秒。此前在 Meta Service 抖动或压力较大时，3 秒的超时容易导致查询直接失败；调大后可以显著减少这类偶发失败。
:::

#### `cloud_snapshot_handler_interval_second`

默认值：10（4.1.6），3600（4.1.5 和 4.2.0）

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：false

指定存算分离模式下快照处理器的轮询间隔，单位为秒。仅部署了快照处理器实现时才有实际效果。开源版默认处理器不执行快照任务，调小此值不会启用自动快照。

#### `enable_cloud_replica_stale_route_clean`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

自 4.1.4 起，FE 在加载元数据镜像和执行 Tablet 均衡时清理已移除 BE 对应的主备路由，减少 FE 内存占用和镜像体积。自 4.1.6 / 4.2.0 起，各 FE 在回放一批移除 BE 的日志后也会清理这些路由。设为 `false` 时停止清理，查询仍会忽略失效路由。

#### `cloud_tablet_rebalancer_stale_route_clean_start_time`

默认值：`00:00`

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

4.1.6 / 4.2.0 起支持。与 `cloud_tablet_rebalancer_stale_route_clean_end_time` 一起限制 Tablet 均衡器清理失效路由的时段，格式为 `HH:mm`。需开启 `enable_cloud_replica_stale_route_clean`。时段可跨午夜，例如开始时间设为 `23:00`，结束时间设为 `06:00`。起止时间相同或任一时间无法解析时，不限制清理时段。

#### `cloud_tablet_rebalancer_stale_route_clean_end_time`

默认值：`00:00`

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：true

4.1.6 / 4.2.0 起支持。指定 Tablet 均衡器清理失效路由的结束时间，格式为 `HH:mm`。此时间窗口不影响加载镜像和回放日志时的清理。

#### `enable_cloud_colocate_consistent_hash`

默认值：false（4.1.6 / 4.2.0 之前为 true）

是否可以动态配置：false

是否为 Master FE 节点独有的配置项：true

4.0 系列自 4.0.8 起、4.1 系列自 4.1.4 起支持。存算分离模式下，设为 `true` 时使用 Rendezvous 一致性哈希放置 Colocate 表的分桶，设为 `false` 时按取模结果放置。升级后如需保留一致性哈希，请在 `fe.conf` 中显式设为 `true` 并重启 FE。

#### `meta_service_rpc_rate_limit_enabled`

默认值：true（4.1.5 之前为 false）

是否可以动态配置：true

自 4.1.4 版本起新增。是否对 FE 发往 Meta Service 的 RPC 请求启用 QPS 限流评估。自 4.1.5 版本起默认开启，同时默认启用 `meta_service_rpc_rate_limit_dry_run`，因此只记录预计等待和拒绝情况，不实际延迟或拒绝请求。要执行限流，需保持本项为 `true` 并将 dry-run 设置为 `false`。

#### `meta_service_rpc_rate_limit_dry_run`

默认值：true

是否可以动态配置：true

是否为 Master FE 节点独有的配置项：false

自 4.1.5 版本起支持。仅在 `meta_service_rpc_rate_limit_enabled=true` 时生效。为 `true` 时，评估限流并记录相关指标，但不会等待或拒绝请求；为 `false` 时，按 QPS、突发窗口和等待超时配置实际限流。观察模式下的等待指标表示预计等待时间。

#### `meta_service_rpc_rate_limit_default_qps_per_core`

默认值：50

是否可以动态配置：true

自 4.1.4 版本起新增。未在 `meta_service_rpc_rate_limit_qps_per_core_config` 中单独配置的 Meta Service RPC 方法，每个 CPU 核心允许的默认 QPS。小于等于 `0` 表示不限流。

#### `meta_service_rpc_rate_limit_qps_per_core_config`

默认值：`getPartitionVersion:500;getTableVersion:500;getTabletStats:50;beginTxn:50`

是否可以动态配置：true

自 4.1.4 版本起新增。按 Meta Service RPC 方法单独设置的每核 QPS 限制，格式为 `method1:qps1;method2:qps2`。小于等于 `0` 表示该方法不限流。

#### `meta_service_rpc_rate_limit_burst_seconds`

默认值：2（秒）

是否可以动态配置：true

自 4.1.4 版本起新增。Meta Service RPC 限流的突发窗口长度，单位为秒。长期平均 QPS 不变，但允许在该窗口内突发。

#### `meta_service_rpc_rate_limit_wait_timeout_ms`

默认值：1000（毫秒）

是否可以动态配置：true

自 4.1.4 版本起新增。RPC 被限流时的最长等待时间，单位为毫秒。取值为 `0` 表示不等待，直接快速失败。
