---
{
    "title": "集群滚动升级",
    "sidebar_label": "集群升级",
    "language": "zh-CN",
    "description": "按当前版本和目标版本查找 Apache Doris 升级风险，核对跨分支修复、配置和行为差异，并按步骤完成元数据兼容性测试、BE 和 FE 滚动升级、业务验证和常见故障排查。",
    "keywords": [
        "Doris 升级",
        "Doris 滚动升级",
        "Doris 集群升级",
        "FE 升级",
        "BE 升级",
        "元数据兼容性测试",
        "metadata_failure_recovery",
        "disable_balance",
        "副本修复与均衡",
        "Doris 版本号规则",
        "跨版本升级",
        "灰度升级"
    ]
}
---

本文介绍存算一体集群的滚动升级。存算分离集群也可以在这里核对版本差异，升级操作请参考[存算分离集群升级指南](../../compute-storage-decoupled/upgrade.md)。

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 集群升级 / 版本迭代 / 滚动升级 -->

[选择升级路径](#适用场景) → [核对关键修复](#cross-branch-fixes) → [核对业务风险](#workload-checks) → [升级前检查](#前置条件) → [元数据兼容性测试](#元数据兼容性测试) → [滚动升级](#升级步骤) → [升级后验证](#verify-upgrade)

## 版本兼容性说明

执行 `SELECT @@version_comment;` 查看当前版本。Doris 通常使用 `X.Y.Z` 表示主版本、次版本和补丁版本。**只要 `X` 或 `Y` 不同，就是跨分支升级。** 详见[版本规则](https://doris.apache.org/zh-CN/community/release-and-verify/release-versioning)。

### 选择升级路径 {#适用场景}

| 升级类型 | 推荐路径 | 需要查阅的[发行说明](https://doris.apache.org/zh-CN/releases/core/) |
| --- | --- | --- |
| 同一分支，只有补丁版本变化 | 可以直接升级到目标补丁版本 | 从当前版本之后到目标版本为止的变更，包括跳过的补丁。补丁也可能包含功能和默认值调整。 |
| 跨次版本 | 建议逐个次版本升级 | 每个途经分支的首个版本，以及该分支上截至所选版本的补丁。另需[核对已有修复](#cross-branch-fixes)。 |
| 跨主版本 | 建议先升到当前主版本下的最新次版本，再跨主版本升级 | 除上述跨分支检查外，重点查找数据格式、元数据迁移和降级限制。 |

跨分支前先备份数据。目标版本能读取现有数据和元数据，并不保证升级后能直接降级。

### 跨分支升级后，已修复的问题会重现吗？ {#cross-branch-fixes}

:::caution 版本号更高，仍可能缺少当前版本的修复

Doris 各分支独立发布。假设两个分支都存在同一个问题，当前分支在目标版本发布后才发布修复补丁。此时从已修复的版本升级到该目标版本，在相同条件下问题就会重现。

:::

1. **列出业务依赖的修复。** 从生产故障记录和当前分支的发行说明中找出相关问题，记下症状、Issue 或 PR 编号。若目标版本发布更早，优先检查此后当前分支交付的修复。
2. **确认目标发布包包含修复。** 在目标分支的发行说明中查找首次包含该修复的版本，必要时核对目标版本的 Git 标签对应的代码。仅凭发布时间更晚或 PR 已合入分支，无法确认目标发布包包含修复。发行说明未提及时，先按“待确认”处理。
3. **用目标发布包验证。** 在测试环境重跑原问题的复现步骤，确认结果符合预期。关键修复缺失或仍无法确认时，暂缓升级，选择已确认包含修复的版本。

### 按业务核对升级风险 {#workload-checks}

| 关注点 | 升级前怎么验证 |
| --- | --- |
| 节点能否启动 | 对照目标版本的 [FE 配置](../config/fe-config.md)和 [BE 配置](../config/be-config.md)，检查已移除的参数、默认值和自定义启动选项。 |
| 新旧节点能否混用 | 检查 [`be_exec_version`](../config/fe-config.md#be_exec_version) 是否在所有新旧 BE 共同支持的范围内。等相关节点全部支持后再启用新格式。 |
| 写入会不会丢数据 | 在测试表上用部分分区和空输入验证覆盖写入范围。检查导入任务遇到表结构变化时会暂停、跳过还是报错。 |
| 查询和客户端结果是否变化 | 在相同数据上对比关键查询的行数、列类型、NULL 值、排序和精度。检查脚本依赖的 SQL 语法和接口是否仍受支持。 |
| 账号和脚本能否正常运行 | 用实际业务角色测试登录、导入和运维操作。再用受限账号验证可见的对象和允许的操作。 |

具体变更请查看目标分支的[发行说明](https://doris.apache.org/zh-CN/releases/core/)。涉及旧配置或历史数据时，可查阅[历史版本迁移参考](#各版本升级注意事项)。

## 升级前检查 {#前置条件}

<!-- 知识类型: 操作前检查 -->
<!-- 适用场景: 升级前准备 -->

- **集群与备份**。用 `SHOW FRONTENDS;` 和 `SHOW BACKENDS;` 检查节点状态和版本，确认数据有 3 副本，备份 Master FE 元数据。生产环境建议部署至少 3 个 FE。
- **兼容性**。准备开发机或 BE 节点进行[元数据兼容性测试](#元数据兼容性测试)。单 FE 集群或元数据可能不兼容时，必须先通过测试。用目标版本验证关键查询、导入任务和依赖的修复。
- **客户端重试**。为查询和 Stream Load 配置重试，避免节点重启导致任务中断。Routine Load、Flink Doris Connector 和 Spark Doris Connector 已内置重试。
- **安装包**。下载并解压目标版本。下文用 `${DORIS_NEW_HOME}` 表示新安装包根目录，`${DORIS_OLD_HOME}` 表示线上安装根目录，两者都包含 `fe/` 和 `be/`。

### 升级注意事项

按[升级步骤](#升级步骤)备份和替换 FE、BE 的 `bin/`、`lib/` 及 FE 默认的证书目录。保留自定义配置和证书，不要覆盖存放第三方 JAR 包的 `custom_lib/` 目录。无论升级成功还是中止，结束维护时都要恢复副本修复与均衡功能。

## 元数据兼容性测试

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 升级前验证 / 元数据兼容性 -->

建议每次升级前，都用目标版本的 FE 加载 Master FE 的元数据副本。加载失败时，暂停升级并排查原因。

:::caution 仅在隔离的测试环境中操作

下文的 [`--metadata_failure_recovery`](../config/fe-config.md#metadata_failure_recovery) 会重置 BDB JE 复制组。请使用独立的测试安装包和元数据副本，确保测试 FE 不能连接生产集群。不要在生产元数据目录上执行这些操作。

:::

### 1. 备份元数据信息

执行 `SHOW FRONTENDS;`，找到 `IsMaster` 为 `true` 的 FE，备份该节点的元数据目录。默认路径是 `fe/doris-meta`，实际位置以 `fe.conf` 中的 `meta_dir` 为准。备份时无需停止 FE。

### 2. 修改测试用的 FE 配置文件

编辑测试环境的 `fe.conf`：

```shell
vi ${DORIS_NEW_HOME}/fe/conf/fe.conf
```

为测试 FE 分配与生产环境不同的端口和 `cluster_id`。确认 `meta_dir` 指向测试目录。以下示例使用默认目录 `${DORIS_NEW_HOME}/fe/doris-meta`。

```text
http_port = 18030
rpc_port = 19020
query_port = 19030
arrow_flight_sql_port = 19040
edit_log_port = 19010
cluster_id = 123456
```

各配置项的用途如下。

| 参数 | 示例值 | 说明 |
| --- | --- | --- |
| `http_port` | 18030 | FE HTTP 服务端口 |
| `rpc_port` | 19020 | FE Thrift Server 端口 |
| `query_port` | 19030 | FE MySQL 协议查询端口 |
| `arrow_flight_sql_port` | 19040 | Arrow Flight SQL 端口 |
| `edit_log_port` | 19010 | FE BDBJE 通信端口 |
| `cluster_id` | 123456 | 测试集群 ID，需与线上不同 |

### 3. 拷贝 Master FE 元数据

将 `${META_BACKUP}` 设为测试机上包含 `image/` 和 `bdb/` 的备份目录。将备份复制到空的测试元数据目录。

```shell
mkdir -p "${DORIS_NEW_HOME:?}/fe/doris-meta"
cp -R "${META_BACKUP:?}/." "${DORIS_NEW_HOME:?}/fe/doris-meta/"
```

### 4. 修改测试副本的 VERSION 文件 {#4-修改元数据-version-文件中的-cluster_id}

编辑测试副本中的 `image/VERSION`，将已有的 `clusterId` 改为 `123456`。这个值必须与测试用 `fe.conf` 中的 `cluster_id` 相同。

```shell
vi ${DORIS_NEW_HOME}/fe/doris-meta/image/VERSION
```

### 5. 在测试环境中启动 FE 进程

```shell
sh ${DORIS_NEW_HOME}/fe/bin/start_fe.sh --daemon --metadata_failure_recovery
```

在 2.0.2 之前的版本，需要先在 `fe.conf` 中加入 `metadata_failure_recovery=true`，再启动 FE 进程：

```shell
echo "metadata_failure_recovery=true" >> ${DORIS_NEW_HOME}/fe/conf/fe.conf
sh ${DORIS_NEW_HOME}/fe/bin/start_fe.sh --daemon
```

### 6. 验证 FE 启动成功

通过 MySQL 客户端连接测试 FE，使用上例中的 `query_port` 为 19030：

```shell
mysql -uroot -p -P19030 -h127.0.0.1
```

连接成功后执行 `SHOW DATABASES;`，确认能看到备份中的数据库。测试通过只说明目标 FE 能加载元数据。还需在测试集群验证[跨分支修复](#cross-branch-fixes)和关键业务。

## 升级流程总览

关闭副本修复与均衡 → 逐台升级 **BE** → 逐台升级 **Observer 和 Follower FE** → 最后升级 **Master FE** → 恢复副本修复与均衡。每台节点验证通过后再升级下一台。

## 升级步骤

开始前先完成[升级前检查](#前置条件)。跨分支升级还要确认[关键修复是否保留](#cross-branch-fixes)。

### 第 1 步：关闭副本修复与均衡功能

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 升级前准备 -->

节点重启可能触发不必要的副本均衡和修复。升级前将以下三项配置设为 `true`，暂停这些操作。

```sql
admin set frontend config("disable_balance" = "true");
admin set frontend config("disable_colocate_balance" = "true");
admin set frontend config("disable_tablet_scheduler" = "true");
```

| 配置项 | 升级期间的值 | 作用 |
| --- | --- | --- |
| `disable_balance` | `true` | 关闭副本均衡，避免节点重启触发副本迁移 |
| `disable_colocate_balance` | `true` | 关闭 Colocate Join 表的副本均衡 |
| `disable_tablet_scheduler` | `true` | 关闭 Tablet 调度，避免副本修复 |

### 第 2 步：升级 BE 节点

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: BE 滚动升级 -->

:::caution 先检查新旧 BE 支持的执行版本

**停止第一台 BE 前**，在 Master FE 上执行 `SHOW FRONTEND CONFIG LIKE "be_exec_version";`。将 `Value` 与新旧 BE 支持的[执行版本范围](../config/fe-config.md#be_exec_version)比较。即使目标版本号更高，它支持的执行版本上限也可能更低。

如果当前值不在共同范围内，先[调整 FE 配置](../../sql-manual/sql-statements/cluster-management/instance-management/SET-FRONTEND-CONFIG.md)并确认生效。若没有共同支持的值，暂停滚动升级。Master FE 切换或重启后请重新检查。

:::

在多副本集群中，可以选择一台 BE 节点先做灰度升级，验证通过后再依次升级其他节点。

#### 2.1 停止待升级的 BE 节点

```shell
sh ${DORIS_OLD_HOME}/be/bin/stop_be.sh
```

#### 2.2 备份原有 `/bin` 与 `/lib` 目录

```shell
mv ${DORIS_OLD_HOME}/be/bin ${DORIS_OLD_HOME}/be/bin_back
mv ${DORIS_OLD_HOME}/be/lib ${DORIS_OLD_HOME}/be/lib_back
```

#### 2.3 拷贝新版本的 `/bin` 与 `/lib` 目录

```shell
cp -r ${DORIS_NEW_HOME}/be/bin ${DORIS_OLD_HOME}/be/bin
cp -r ${DORIS_NEW_HOME}/be/lib ${DORIS_OLD_HOME}/be/lib
```

#### 2.4 启动该 BE 节点

```shell
sh ${DORIS_OLD_HOME}/be/bin/start_be.sh --daemon
```

#### 2.5 验证升级结果

连接集群，查看该节点信息：

```sql
show backends\G
```

若该 BE 节点 `Alive` 状态为 `true`，且 `Version` 值为新版本，则该节点升级成功。确认无误后，按相同流程依次升级其他 BE 节点。

### 第 3 步：升级 FE 节点

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: FE 滚动升级 -->

多个 FE 节点情况下，先升级非 Master 节点（Observer 或 Follower），全部完成后最后升级 Master 节点。

#### 3.1 停止待升级的 FE 节点

```shell
sh ${DORIS_OLD_HOME}/fe/bin/stop_fe.sh
```

#### 3.2 备份原有目录

需要备份 `/bin`、`/lib`、`/mysql_ssl_default_certificate` 三个目录：

```shell
mv ${DORIS_OLD_HOME}/fe/bin ${DORIS_OLD_HOME}/fe/bin_back
mv ${DORIS_OLD_HOME}/fe/lib ${DORIS_OLD_HOME}/fe/lib_back
mv ${DORIS_OLD_HOME}/fe/mysql_ssl_default_certificate ${DORIS_OLD_HOME}/fe/mysql_ssl_default_certificate_back
```

#### 3.3 拷贝新版本的目录

```shell
cp -r ${DORIS_NEW_HOME}/fe/bin ${DORIS_OLD_HOME}/fe/bin
cp -r ${DORIS_NEW_HOME}/fe/lib ${DORIS_OLD_HOME}/fe/lib
cp -r ${DORIS_NEW_HOME}/fe/mysql_ssl_default_certificate ${DORIS_OLD_HOME}/fe/mysql_ssl_default_certificate
```

#### 3.4 启动该 FE 节点

```shell
sh ${DORIS_OLD_HOME}/fe/bin/start_fe.sh --daemon
```

#### 3.5 验证升级结果

连接集群，查看该节点信息：

```sql
show frontends\G
```

若该 FE 节点 `Alive` 状态为 `true`，且 `Version` 值为新版本，则该节点升级成功。

#### 3.6 依次升级剩余 FE 节点

按相同流程依次升级其他非 Master FE 节点，**最后升级 Master FE 节点**。

### 第 4 步：打开副本修复与均衡功能

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 升级后收尾 -->

升级完成，并且所有 BE 节点状态变为 `Alive` 后，重新打开集群副本修复和均衡功能：

```sql
admin set frontend config("disable_balance" = "false");
admin set frontend config("disable_colocate_balance" = "false");
admin set frontend config("disable_tablet_scheduler" = "false");
```

## 升级后验证 {#verify-upgrade}

1. 执行 `SHOW BACKENDS;` 和 `SHOW FRONTENDS;`。确认所有节点的 `Alive` 为 `true`，`Version` 为目标版本。
2. 确认上一步的三项配置均已恢复为 `false`。检查副本状态和导入任务，确认没有持续失败或意外暂停的任务。
3. 用相同的数据和账号复查关键查询的结果、登录和权限。跨分支升级还要重跑[升级前确认过的修复用例](#cross-branch-fixes)。

## 常见问题

<!-- 知识类型: 故障排查 -->
<!-- 适用场景: 升级失败 / 异常处理 -->

### Q: 升级后 BE / FE 节点 `Alive` 为 `false`，`Version` 仍是旧版本？

进程未拉起或新版本启动失败。检查 `be.log` / `fe.log` 错误日志，确认 `/bin`、`/lib` 是否替换正确。

### Q: 升级后 FE 启动失败，提示元数据不兼容？

暂停后续节点升级，保留 FE 日志和升级前的元数据备份。在隔离环境中按[元数据兼容性测试](#元数据兼容性测试)复现问题。跨主版本或次版本时，不要假定旧版 FE 可以加载新版写入的元数据。

### Q: 升级后 `custom_lib/` 中的 jar 包丢失？

检查 `custom_lib/` 是否被覆盖。从备份恢复缺失的 JAR 包。升级时请保留该目录。

### Q: 升级期间 Stream Load 任务失败？

节点重启导致客户端连接中断。在客户端增加重试机制；Routine Load、Flink/Spark Doris Connector 已内置重试。

### Q: 升级后副本数异常或副本迁移频繁？

检查 `disable_balance`、`disable_colocate_balance` 和 `disable_tablet_scheduler`。升级期间这三项应为 `true`，升级结束后应恢复为 `false`。

### Q: 跨次版本升级失败或已修复的问题再次出现？ {#q-跨二位版本升级失败}

检查[升级路径](#适用场景)和 FE、BE 错误日志。若节点均已启动但原有问题再次出现，请[确认目标发布包是否包含该修复](#cross-branch-fixes)。

### Q: 单 FE 集群升级失败导致元数据丢失？

停止升级并保留现有元数据和日志，检查升级前的备份。单 FE 集群升级前必须通过[元数据兼容性测试](#元数据兼容性测试)。生产环境建议扩容至至少 3 个 FE。

## 历史版本迁移参考 {#各版本升级注意事项}

以下内容保留了部分历史版本的迁移步骤和行为变化。各节的对比基准可能不同。其他版本请查阅对应的[发行说明](https://doris.apache.org/zh-CN/releases/core/)，跨分支时另请[核对业务依赖的修复](#cross-branch-fixes)。

<!-- 新版本的具体变更记录在对应的发行说明中。正文保留通用的检查方法和升级步骤。 -->

### 从 3.x 升级到 4.0 时的会话变量迁移

FE 通过内部变量 `variable_version` 记录会话变量默认值的迁移进度。从 3.x 升级到 4.0 时（`variable_version` 低于 400），FE 会自动调整以下变量的**全局默认值**：

| 变量 | 迁移后的默认值 | 说明 |
| --- | --- | --- |
| `enable_ansi_query_organization_behavior` | `false` | 保持 3.x 的查询组织行为，避免升级后语义变化 |
| `enable_new_type_coercion_behavior` | `false` | 保持 3.x 的类型转换行为 |
| `enable_sql_cache` | `true` | 开启 SQL Cache |
| `enable_nereids_distribute_planner` | `true` | **自 4.0.8 版本起新增的迁移项**，见下方说明 |

该迁移只在 `variable_version` 从低于 400 提升到 400 时执行一次，之后不会覆盖用户显式设置的值。

### 升级到 4.0.8

:::caution 启用 Nereids 分布式规划器

自 4.0.8 版本起，从 3.x 升级到 4.0 会启用 Nereids 分布式规划器（`enable_nereids_distribute_planner`）。

在 4.0.8 之前，如果集群的元数据镜像中持久化了 `enable_nereids_distribute_planner=false`，升级后该值会被原样恢复，集群继续使用旧版分布式规划器。4.0.8 将该变量纳入 `variable_version=400` 的迁移逻辑，升级后统一启用新的分布式规划器。

升级后如果观察到查询计划的分布方式与升级前不同，可以先执行 `SET GLOBAL enable_nereids_distribute_planner = false;` 回退，并反馈相关查询。

:::

升级到 4.0.8 时，还需关注以下变更：

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| Compaction 不再因内存水位高而暂停（BE 配置 `enable_compaction_pause_on_high_memory` 默认 `true` → `false`） | 所有部署形态 | 如需保留旧行为，显式设置为 `true`。详见 [BE 配置项](../config/be-config) |
| 自动分桶最小分桶数由 1 提升到 3（FE 配置 `autobucket_min_buckets`） | 使用 `BUCKETS AUTO` 建表 | 只影响升级后新创建的分区。详见 [数据分桶](../../table-design/data-partitioning/data-bucketing) |
| BE `_stream_load_forward` 接口需要开启配置并通过认证 | 存算分离模式下依赖 Group Commit BE 转发的部署 | 在所有 BE 的 `be.conf` 中设置 `enable_group_commit_streamload_be_forward=true`，并确认导入账号具备全局 `LOAD` 权限。详见 [Group Commit](../../data-operate/import/load-best-practices/group-commit-manual) |
| 节点增删改接口需要全局 `ADMIN` 权限 | 调用 `/rest/v2/manager/node/{action}/{be\|fe\|broker}` 的自动化脚本 | 为调用方补充带 `ADMIN` 权限的账号认证。详见 [Node Action](../open-api/fe-http/node-action) |
| Stream Load 会校验账号对实际承载请求的 Compute Group 的访问权限 | 存算分离模式下的 Stream Load | 为导入账号补充对应 Compute Group 的授权。详见 [Stream Load](../../data-operate/import/import-way/stream-load-manual) |
| 存算分离模式下数据量统一按远端大小上报 | 依赖 `SHOW TABLETS`、`information_schema.partitions` 做容量统计的脚本 | 改用 `REMOTE_DATA_SIZE` 统计。详见 [partitions](../system-tables/information_schema/partitions) |
| Routine Load 的 Kafka 敏感属性在查询结果中脱敏为 `******` | 依赖 `SHOW ROUTINE LOAD` 读取认证信息的脚本 | 改从配置管理侧获取原值。详见 [SHOW ROUTINE LOAD](../../sql-manual/sql-statements/data-modification/load-and-export/SHOW-ROUTINE-LOAD) |
| 预热任务时间戳格式由 `HH:mm:ss` 改为 `yyyy-MM-dd HH:mm:ss` | 解析预热任务状态的脚本 | 调整时间解析格式。详见 [读写分离](../../compute-storage-decoupled/rw/read-write-separation) |
| 扫描报错不再统一加 `failed to initialize storage reader` 前缀 | 按该前缀匹配告警的监控规则 | 改用错误码与 `tablet=` / `backend=` 信息定位 |

### 升级到 4.1.4

:::caution 启用 Nereids 分布式规划器

4.1 系列自 4.1.4 版本起，**从 3.x 升级到 4.1.4** 时会把会话变量 `enable_nereids_distribute_planner` 的全局默认值刷新为 `true`（4.0 系列自 4.0.8 起已是该行为）。

该刷新只在集群的 `variable_version` 低于 `400` 时触发。因此已经运行在 4.0.x / 4.1.x 的集群升级到 4.1.4 时，不会改变该变量已持久化的取值。

升级后如果观察到查询计划的分布方式与升级前不同，可以执行 `SET GLOBAL enable_nereids_distribute_planner = false;` 回退，并反馈相关查询。

:::

:::caution 浮点数的字符串输出形式变化

自 4.1.4 版本起，FLOAT / DOUBLE 转字符串时输出**能够无损还原该值的最短字符串**，而不再按固定有效位数输出。存储的数值不变，但文本形式可能与 4.1.3 不同（例如 `246.9120025634766` → `246.91200256347656`，`0.0000123456` → `1.23456e-05`）。

影响 MySQL 协议查询结果、`CAST(... AS STRING)`、复杂类型 / JSON / VARIANT 展示、`SELECT INTO OUTFILE`、EXPORT 以及外表浮点列。如果下游系统对浮点数的字符串形式做精确比对，升级后需要相应调整。详见 [浮点类型](../../sql-manual/basic-element/sql-data-types/numeric/FLOATING-POINT)。

:::

升级到 4.1.4 时，需要关注以下变更：

**接口与语法移除**

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| `iceberg_meta()` 表函数移除 | 使用该表函数查询 Iceberg 元数据的 SQL | 改用 Iceberg 系统表 `<table>$<system_table_name>`。详见 [ICEBERG_META](../../sql-manual/sql-functions/table-valued-functions/iceberg-meta) |
| FE `/api/<ns>/<db>/<tbl>/upload` 系列接口移除，FE 配置 `http_load_submitter_max_worker_threads` 同时移除 | 通过该接口上传小文件导入的脚本 | 改用 Stream Load 或 S3 / HDFS TVF。详见 [Upload Action](../open-api/fe-http/upload-action) |
| `PLAN REPLAYER PLAY '<file>'` 语句移除 | 回放 Minidump 的调试流程 | 仅保留 `PLAN REPLAYER DUMP` |
| Workload Policy 的 `set_session_variable` 动作移除 | 使用该动作的 Workload Policy | 改用 `cancel_query` / `move_query_to_group` |
| BE 配置 `get_stack_trace_tool` 移除，BE 线程栈 HTTP 输出字段调整 | 采集 BE 线程栈的脚本 | 按新的输出字段解析 |
| 存算分离 BE 配置 `s3_client_retry_slow_down` 移除 | 依赖该配置控制 S3 限流重试的部署 | BE 现在对 S3 429 / 503 始终重试，Recycler 不重试，无需配置 |
| Query Profile 中的 `HdfsIO` 计时器及其 7 个计数器移除 | 解析 Profile 的自动化脚本 | 改用其他 IO 相关计数器 |

**默认值与行为变更**

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| 自动分桶最小分桶数由 1 提升到 3（FE 配置 `autobucket_min_buckets`） | 使用 `BUCKETS AUTO` 建表 | 只影响升级后新创建的分区。详见 [数据分桶](../../table-design/data-partitioning/data-bucketing) |
| FE 配置 `default_get_version_from_ms_timeout_second` 默认值由 3 调整为 30 | 存算分离模式 | 无需处理，可减少 Meta Service 抖动导致的查询失败 |
| BE 配置 `enable_cache_read_from_peer` 默认值由 `true` 调整为 `false`，`cache_read_from_peer_expired_seconds` 移除 | 依赖跨 Compute Group Peer Cache 读取的部署 | 如需保留旧行为，在 `be.conf` 中显式设置 `enable_cache_read_from_peer=true` |
| 会话变量 `eager_aggregation_on_join` 移除，新增 `eager_aggregation_on_broadcast_join`（默认 `true`）和 `eager_agg_broadcast_row_count`（默认 250000） | 设置过 `eager_aggregation_on_join` 的会话 / 脚本 | 删除对该变量的设置 |
| `jobs()` 表函数中 Streaming Job 的 `Lag` 列改名为 `LagBytes`，单位由秒改为字节；新增 `LastSourceEventTimestamp` 列 | 解析 `jobs()` 输出的脚本、基于 `streaming_job_per_job_lag` 指标的监控 | 改用 `LagBytes` 列和 `streaming_job_per_job_lag_bytes` 指标。详见 [持续导入](../../data-operate/import/import-way/streaming-job/continuous-load-overview) |
| Arrow Flight SQL 返回的 `DATETIME` / `DATETIMEV2` 改为**不带时区**的 Arrow Timestamp（`TIMESTAMPTZ` 仍带时区） | 通过 Arrow Flight SQL 读取时间列的客户端 | 按不带时区的语义解析 |
| 聚合函数的任意参数中包含聚合函数时报错 `aggregate function cannot contain aggregate parameters` | 形如 `group_concat(x ORDER BY sum(k))` 的历史 SQL | 改写 SQL，先聚合再引用 |
| 修改 `default.replication_num` 或 `default.replication_allocation` 时，会自动移除另一个冲突的历史属性 | 元数据中同时残留这两个属性的老表 | 无需处理。修复后 `SHOW CREATE TABLE` 与实际生效的副本分配保持一致。**滚动升级期间**，请在所有 FE 都升级完成后再修改这两个属性，否则新旧 FE 可能应用不同的副本设置 |
| Paimon `paimon.table-option.*` Catalog 属性被限制为 7 个键的白名单 | 使用其他 `paimon.table-option.*` 键的 Catalog | 移除白名单外的键。详见 [Paimon Catalog](../../lakehouse/catalogs/paimon-catalog) |
| 存储属性新增保留键 `doris.fs.cache.key`，并移除隐式的 `fs.<schema>.impl.disable.cache=true` 默认值 | 使用外部存储的 Catalog / TVF | 升级时**先升级 BE 再升级 FE** |
| 存算分离模式下 `ADMIN SET FRONTEND CONFIG` 限制为 `root` 用户执行 | 使用非 root 账号动态改 FE 配置的脚本 | 改用 root 账号，或改为在 `fe.conf` 中配置 |
| FE 配置 `s3_load_endpoint_white_list`、`jdbc_driver_url_white_list`、`force_sqlserver_jdbc_encrypt_false` 不再支持动态修改 | 通过 `ADMIN SET FRONTEND CONFIG` 修改这些配置的脚本 | 改为在 `fe.conf` 中配置并重启 FE |
| Routine Load 的 Kafka 敏感属性、`information_schema` 加密密钥的 `IV` / `CIPHER` 列在查询结果中脱敏为 `******` | 依赖这些结果读取认证信息的脚本 | 改从配置管理侧获取原值 |

**部署与配置文件变更**

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| JDK 17 的 `JAVA_OPTS` 需要把 `--add-opens=java.base/java.nio=ALL-UNNAMED` 改为 `--add-opens=java.base/java.nio=org.apache.arrow.memory.core,ALL-UNNAMED` | 自定义修改过 `fe.conf` / `be.conf` 中 `JAVA_OPTS_FOR_JDK_17` 的部署 | 按新版本发布包中的 `fe.conf` / `be.conf` 同步该参数，否则 Arrow 相关功能（Arrow Flight SQL 等）可能启动或运行失败 |
| BE `_stream_load_forward` 接口需要开启配置并通过认证 | 存算分离模式下依赖 Group Commit BE 转发的部署 | 在所有 BE 的 `be.conf` 中设置 `enable_group_commit_streamload_be_forward=true`，并确认导入账号具备全局 `LOAD` 权限。详见 [Group Commit](../../data-operate/import/load-best-practices/group-commit-manual) |

### 升级到 4.1.5

以下变更相对于 4.1.4.1。升级前应重点检查倒排索引 V1 配置、外表类型映射和历史日期文件。

**接口与语法移除**

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| 禁止创建 V1 格式倒排索引；已有 V1 表不能再添加倒排索引 | `CREATE TABLE`、`CREATE INDEX`、`ALTER TABLE ADD INDEX` | 新表使用 V2 或 V3；旧表仍可读取。需要新增索引时重建表，不能通过 `ALTER TABLE` 转换存储格式 |
| 自定义函数不再接受可变参数 `...` 签名 | Java / Python UDF、UDAF、UDTF 及 ALIAS FUNCTION | 改为固定参数个数，或通过一个 `ARRAY` 参数接收多个值。详见 [CREATE FUNCTION](../../sql-manual/sql-statements/function/CREATE-FUNCTION.md) |
| 文件格式 `native` 移除 | 使用该格式的文件读取或导出请求 | 改用 Parquet、ORC 等受支持格式；旧文件应在升级前用原版本转为受支持格式 |

**默认值与行为变更**

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| Catalog 的二进制类型固定映射为 `VARBINARY`，带时区时间类型固定映射为 `TIMESTAMPTZ` | Hive、Iceberg、Paimon 及相关 JDBC 类型映射 | `enable.mapping.varbinary`、`enable.mapping.timestamp_tz` 仅保留为兼容标记，设为 `false` 也不能恢复旧映射。Master FE 会将旧 Catalog 的标记持久化为 `true`；核对客户端字段类型、时区和显式转换 |
| S3 / HDFS / LOCAL TVF 固定保留时间戳的时区语义 | 通过 TVF 读取 Parquet UTC Timestamp 或 ORC `TIMESTAMP_INSTANT` | 4.1.5 中，`enable_mapping_timestamp_tz` 仅作为兼容参数接收，设为 `false` 也被忽略；`enable_mapping_varbinary` 仍可配置且默认 `false`。当前 dev 分支忽略这两个旧标记，二进制类型固定映射为 `VARBINARY`，带时区时间戳固定映射为 `TIMESTAMPTZ`。详见 [S3 TVF](../../sql-manual/sql-functions/table-valued-functions/s3.md)和 [HDFS TVF](../../sql-manual/sql-functions/table-valued-functions/hdfs.md)。[LOCAL TVF](../../sql-manual/sql-functions/table-valued-functions/local.md) 在 4.2.0 中已禁用 |
| BE 配置与会话变量 `enable_file_cache` 默认由 `false` 改为 `true` | 存算一体的远端文件读取；存算分离 BE 原本已强制开启 | 核对缓存路径、磁盘容量，以及已有显式 BE 配置和持久化的全局变量。详见 [File Cache](../../compute-storage-decoupled/file-cache/file-cache.md) |
| FE `meta_service_rpc_rate_limit_enabled` 默认开启，同时新增默认开启的 dry-run | 存算分离 FE 到 Meta Service 的 RPC | 默认只评估和记录；要实际限流需将 `meta_service_rpc_rate_limit_dry_run=false`。BE 新增的两个 dry-run 开关也须关闭后才实际等待。详见 [FE 配置](../config/fe-config.md#meta_service_rpc_rate_limit_dry_run) 与 [BE 配置](../config/be-config.md#enable_ms_rpc_host_level_rate_limit_dry_run) |
| `cloud_version_syncer_interval_second` 默认 `20` → `60` 秒，`cloud_get_version_task_batch_size` 默认 `2000` → `200`，新增同步尝试次数 `3` | 启用后台版本同步的存算分离集群 | 如需原同步频率或批量大小，显式配置；间隔需重启 FE 生效 |
| FE `streaming_cdc_fetch_splits_batch_size` 默认 `100` → `16`；BE `request_cdc_client_timeout_ms` 默认 `60000` → `120000` | Streaming CDC 导入 | 无需迁移；如已有吞吐或超时调优，核对显式配置 |
| 旧 LDAP 认证路径默认拒绝空密码 | 依赖 LDAP 未认证 Bind 的登录方式 | 使用有效密码；兼容开关 `ldap_allow_empty_pass` 默认 `false`，修改需重启 FE。LDAP 认证插件始终拒绝空密码。详见 [LDAP](../auth/authentication/ldap.md#空密码登录) |
| Iceberg 已提交快照中的数据或删除文件缺失时，始终报错 | 设置了 `ignore_not_found_file_in_external_table=true` 的 Iceberg 查询 | 恢复缺失文件或使用有效快照；该开关不再允许跳过 Iceberg 已提交文件 |
| 无效 Iceberg `schema.name-mapping.default` 从容错读取改为报错 | 带有错误名称映射属性的表 | 在写入端修复或删除该属性，再刷新 Doris 元数据。详见 [Iceberg Catalog](../../lakehouse/catalogs/iceberg-catalog.mdx) |
| Dictionary、预热、约束等命令补齐权限检查；列级 GRANT / REVOKE 检查操作者自身权限 | 相关运维账号和自动化脚本 | 补齐目标对象和关联对象所需权限；详细要求见对应命令文档 |
| 新建且由 root 创建的 AI Resource 只能由 root 修改和删除 | 4.1.5 起创建并记录 root 标记的 AI Resource | 使用 root 操作；升级前无该标记的资源不追溯限制。详见 [AI 资源](../../sql-manual/sql-functions/ai-functions/overview.md) |

**部署与配置文件变更**

| 变更内容 | 影响范围 | 处理方式 |
| --- | --- | --- |
| 生效的 FE `inverted_index_storage_format=V1` 会导致启动失败 | 在 `fe.conf` 或 `fe_custom.conf` 中配置过 V1 的集群 | **升级前**改为 `V2` 或 `V3`，检查 `fe_custom.conf` 对 `fe.conf` 的覆盖值 |
| Parquet 导出 `enable_int96_timestamps` 默认改为 `false`，使用带逻辑类型的 INT64 时间戳 | 依赖旧 INT96 导出格式的 Outfile / Export 消费端 | 确认消费端支持逻辑 INT64；确需旧格式时显式设置 `enable_int96_timestamps=true`，取值只接受 `true` 或 `false` |
| 旧 Doris DATE 编码文件存在零年日期偏移 | Doris 曾导出的 ORC / Parquet，且包含 `0000-01-01` 至 `0000-02-28` | 按下节确认文件来源并迁移；仅升级 Reader 不能恢复原日期 |
| 4.1.5 的内置 Thrift 从 0.16.0 升级到 0.24.0，Iceberg SDK 从 1.10.1 升级到 1.11.0（当前 dev 分支使用 Iceberg SDK 1.12.0） | 自行编译或复用第三方依赖产物的部署 | 按目标版本源码重新准备依赖，避免复用旧 Thrift 生成器或混装 JAR |

#### 命令权限校验

4.1.5 对以下路径补齐权限检查。使用运维脚本或委派账号时，请核对目标对象及级联关联对象的权限：

| 操作 | 所需权限 |
| --- | --- |
| `ADD CONSTRAINT` / `DROP CONSTRAINT` | 目标表的 `ALTER`；添加外键还需被引用表的 `ALTER`；删除主键并级联处理外键时，还需每张被级联修改表的 `ALTER` |
| `CREATE DICTIONARY` / `DROP DICTIONARY` | 创建需字典对象的 `CREATE` 和源表的 `SELECT`；删除需字典对象的 `DROP` |
| `WARM UP COMPUTE GROUP` | 目标组及指定来源组的 `USAGE`，显式表的 `SELECT`；`ON TABLES` 规则还需全局 `ADMIN` |
| 取消预热、清理 Catalog 回收站、删除 Stage、TDE 根密钥管理 | 全局 `ADMIN` |
| 需要管理权限的 `/rest/v1` 接口 | Basic 和 Cookie 认证统一要求全局 `ADMIN` 或 `NODE`；成功调用 `/login` 仅代表认证成功，不代表能访问管理接口 |

元数据查询也有一项容错变化：`information_schema.view_dependency` 会跳过定义无法解析或引用失效对象的视图，而不再让整次查询失败。结果缺少某个视图时，应检查 FE 警告日志及其定义，不要将缺失行理解为该视图没有依赖。

#### 零年 DATE 文件迁移

4.1.5 修正 Arrow、Parquet 和 ORC V2 中 DATE 的公历纪元日转换。旧 Doris 编码对 `0000-01-01` 至 `0000-02-28` 写出的纪元日大了 1；`0000-03-01` 及以后的日期不受此问题影响，`0000-02-29` 仍不在 Doris DATE 支持范围内。

旧值与合法的新编码无法自动区分，必须根据写入来源确认文件。对于确认全部 DATE 字段使用旧 Doris 编码的文件，可使用本版本源码中的[离线迁移工具](https://github.com/apache/doris/tree/4.1.5-release/tools/legacy_date_migration)：

```bash
python tools/legacy_date_migration/migrate_legacy_dates.py \
  --input legacy.parquet --output migrated.parquet --format parquet \
  --confirm-legacy-doris-date-encoding
```

ORC 文件将 `--format` 改为 `orc`。工具需要 Python 3.8+ 和支持相应格式的 PyArrow，写入新文件且不覆盖原文件。不要对其他写入器的文件、混合来源文件或已迁移文件重复执行。迁移后使用 `enable_file_scanner_v2=true`，对照可信源验证边界日期、行数及 NULL，再切换消费者。Iceberg 等表格式不能原地替换数据文件，应通过表格式的写入器重建表或执行受支持的事务性重写，以同步重算分区、统计和快照元数据。

### 升级到 4.1.6

以下以 4.1.5 为基准。升级前先检查本机登录脚本、读写 BE 本地文件的任务和 CDC 作业。升级后，用同一批数据复查全文检索的结果和评分阈值。

#### 禁用的接口和不再接受的语法

| 变更 | 影响范围 | 处理建议 |
| --- | --- | --- |
| 禁用 `LOCAL` 表值函数 | 通过 `LOCAL` 读写 BE 文件、通过 `FILE` 访问本地存储、使用 `PARQUET_META` 展开本地通配符 | 将文件移到对象存储或 HDFS，按 [LOCAL 迁移说明](../../sql-manual/sql-functions/table-valued-functions/local.md) 替换读写语句。客户端本地文件可通过 Stream Load 导入。 |
| OLAP 内表拒绝 `PARTITION (列名=值)` | `INSERT INTO` 和 `INSERT OVERWRITE` | 写明已有分区名并提供分区列值。覆盖写入也可以用 [PARTITION (*)](../../sql-manual/sql-statements/data-modification/DML/INSERT-OVERWRITE.md#overwrite-auto-detect-partition) 自动检测分区。 |
| `GROUP_CONCAT` 的分隔符必须为常量 | 用表列作分隔符的聚合查询 | 将第二个参数改为固定分隔符，见 [GROUP_CONCAT](../../sql-manual/sql-functions/aggregate-functions/group-concat.md)。 |

#### 默认值和行为变化

| 变更 | 影响范围 | 处理建议 |
| --- | --- | --- |
| FE 检查入站 MySQL 逻辑包大小 | 大批量写入或较长 SQL，`max_allowed_packet` 默认 16 MiB | 遇到错误 1153 后重新连接，减小单次提交量或改用 [Stream Load](../../data-operate/import/import-way/stream-load-manual.md)。 |
| 使用默认 `schema_change_behavior=evolve` 的 CDC 自动建表作业遇到不支持的表结构变更时暂停 | 4.1.5 会跳过此类变更。新版本报 `[SCHEMA_CHANGE_UNSUPPORTED]`，不会自动恢复 | 按[持续导入](../../data-operate/import/import-way/streaming-job/continuous-load-overview.md)核对源表和目标表结构，手动处理后再恢复。全量同步的默认并行度也从 1 改为自动计算。 |
| `SEARCH` 普通词项将 NULL 和缺失路径视为不匹配 | 对检索条件取反时可能多返回行 | 需要排除空值时显式加 `IS NOT NULL`。对照 [SEARCH 示例](../../table-design/index/inverted-index/search-function.md#null-与三值逻辑)检查取反条件。 |
| BM25 的统计范围和部分子句的评分变化 | 同一 Tablet 的并行扫描共享统计，Merge-on-Write 表只统计可见行。匹配的正则或通配符子句贡献常量分值 1 | 复查 [score()](../../table-design/index/inverted-index/scoring.md) 排序及下限。VARIANT 路径上显式设置的 `norms` 现在优先于 BE 默认值。 |
| 加强 JSON 和正则表达式校验 | 不完整的 JSON 标记或非法数字，以及从列读取的非法正则表达式 | 先清洗源数据。非法 JSON 在严格转换时会报错，非严格转换返回 SQL NULL。非法的列正则会使[提取或替换](../../sql-manual/sql-functions/scalar-functions/string-functions/regexp-extract.md)失败。 |
| `spill_aggregation_sink_mem_limit_bytes` 从 64 GiB 改为 64 MiB | 已开始落盘的聚合查询，FE 还会将越界值调整到支持的范围 | 用 `SHOW VARIABLES LIKE 'spill_%';` 检查[落盘参数](../../sql-manual/basic-element/session-variables.md#spill-settings)和实际写盘次数。 |

#### 部署和配置检查

| 变更 | 影响范围 | 处理建议 |
| --- | --- | --- |
| [skip_localhost_auth_check](../config/fe-config.md#skip_localhost_auth_check) 默认改为 `false` | 从 `127.0.0.1` 以 `root` 或 `admin` 登录 FE 的脚本 | 检查各 FE 上的显式配置，使用账号的实际凭据测试登录。保留旧配置 `true` 会继续跳过密码检查。 |
| 下载 CDC 驱动和修改 MySQL JDBC URL 时增加校验 | CDC 作业指定 HTTP 或 HTTPS `driver_url`，以及新建或修改 [MySQL JDBC Catalog](../../lakehouse/catalogs/jdbc-mysql-catalog.md) | 将驱动预装到集群，或由具备全局 `ADMIN_PRIV` 的用户配置远端驱动。核对 JDBC URL 中的 `LOCAL INFILE` 选项。 |
| 存算分离模式默认用取模方式放置 Colocate 分桶 | 原来使用一致性哈希的集群 | 如需保持原策略，在各 FE 的 `fe.conf` 中显式设置 [enable_cloud_colocate_consistent_hash](../config/fe-config.md#enable_cloud_colocate_consistent_hash) 为 `true` 并重启。 |
| 恢复表时保留二级索引 ID | 显式配置了 `restore_reset_index_id=true` 的集群 | 4.1.6 不再重置索引 ID，可移除该项。 |
| BE 最高执行版本从 13 变为 17 | 滚动升级、跨版本切换和使用 IP 键的 `MAP_AGG` 查询 | 确保 [be_exec_version](../config/fe-config.md#be_exec_version) 在所有 BE 共同支持的范围内。使用 IP 键前确认执行版本已达到 17。 |

如果升级后为账号[绑定了认证集成](../../sql-manual/sql-statements/account-management/ALTER-USER.md)，回退到旧版 FE 前，请先用 [SHOW CREATE USER](../../sql-manual/sql-statements/account-management/SHOW-CREATE-USER.md) 保存绑定关系，备份集成配置，并确认有可在旧版本登录的管理账号。

### 升级到 4.2.0

以下变更以 4.1.5 为基准。跨分支时请先[核对已有修复](#cross-branch-fixes)。4.2.0 的 [`skip_localhost_auth_check`](../config/fe-config.md#skip_localhost_auth_check) 默认值为 `true`，不支持[按分区删除倒排索引文件](../../sql-manual/sql-statements/table-and-view/index/DROP-INDEX.md)。使用 Flight SQL 的客户端还需核对 [`GetCatalogs` 的可见性和排序](../../connection-integration/arrow-flight-sql.md#认证与元数据可见性)。

**升级前**检查 Iceberg 覆盖写入、依赖 BE 本地文件的任务和未指定协议的 S3 Endpoint。**滚动升级期间**，等所有参与执行的节点都支持新格式后，再使用 SNII、UUID 或 TIMESTAMP_NS。

本节只说明升级到 4.2.0 时的变化。当前开发版有以下区别：

- `min_scanners_concurrency` 默认值为 `1`，4.2.0 为 `4`。自动建表 CDC 快照并行度按 BE 核数的四分之一向下取整，4.2.0 按二分之一计算。两者最少均为 1，默认上限均为 16。
- 当前开发版的 `max_be_exec_version` 为 `21`。表中的执行版本上限和 Hive Catalog Shade 依赖版本只适用于 4.2.0 发布包。
- 当前开发版不再使用 `enable_variant_v2` 和 `enable_variant_escape_dots_in_keys` 两项 FE 配置。新建普通内表需要保留键名中的点号时，请显式设置 `variant_escape_dots_in_keys=true`。

#### 移除或停用的接口与语法

| 变更 | 影响范围 | 处理方法 |
| --- | --- | --- |
| `LOCAL()` 读写停用，返回 `LOCAL TVF is disabled.` | 直接访问 BE 本地文件、通过 `FILE()` 访问本地文件、通过 `PARQUET_META()` 展开本地 `file_path` 通配符，以及本地 Lance 数据集 | 本地导入改用 Stream Load，文件分析和导出迁到远端存储。见 [LOCAL 迁移说明](../../sql-manual/sql-functions/table-valued-functions/local.md) |
| `USE_CBO_RULE` 和 `NO_USE_CBO_RULE` 不再解析 | 依赖 Hint 干预代价改写的查询 | 删除旧 Hint，使用 `EXPLAIN` 比较计划。见[历史用法与迁移](../../query-acceleration/tuning/tuning-plan/controlling-hints-with-cbo-rule.md) |
| 两个 `enable_common_expr_pushdown` 相关变量和八个 `default_variant_*` 变量移除 | 连接初始化、调优和建表脚本 | 清理已移除的设置。`enable_pushdown_string_minmax` 仍作为别名保留。见[会话变量](../../sql-manual/basic-element/session-variables.md#已移除的变量) |
| 带反引号的表名和紧邻的 `$` 后缀不能分开引用 | 使用元数据表或以 `$` 开头的别名的 SQL | 将后缀一起放在反引号内，如 `` SELECT * FROM `orders$files` ``。若本意是别名，使用 `AS` 或空格分隔 |
| `IN` 值列表不再接受 ARRAY 和 STRUCT，MAP 键不能为复杂类型 | 将多个字段组合成一个值进行匹配或建表的 SQL | 按标量字段重写匹配条件。将复合字段移到 MAP 的值一侧，见 [IN](../../sql-manual/basic-element/operators/conditional-operators/in-operators.md) 和 [MAP](../../sql-manual/basic-element/sql-data-types/semi-structured/MAP.md) |

#### 默认值和行为变更

| 变更 | 影响范围 | 处理方法 |
| --- | --- | --- |
| **Iceberg 分区表省略 `PARTITION` 时默认覆盖整表，空输入也会清空表** | `INSERT OVERWRITE` 只提供部分分区的任务 | 要保留原有分区覆盖行为，在写入会话中执行 `SET iceberg_partition_overwrite_mode = 'dynamic';`。见[覆盖范围与空输入](../../lakehouse/catalogs/iceberg-catalog.mdx#insert-overwrite) |
| 文件 TVF 固定保留原始二进制，`enable_mapping_varbinary=false` 不再恢复 STRING | 通过 S3 或 HDFS 推断 Parquet、ORC 列类型的查询 | 使用 `DESC FUNCTION` 复查 Schema，调整字符串表达式与目标列。见 [VARBINARY](../../sql-manual/basic-element/sql-data-types/binary-type/VARBINARY.md) |
| Iceberg `uuid` 改为原生 UUID，无时区纳秒时间戳保留 9 位小数秒 | 读取 [Iceberg](../../lakehouse/catalogs/iceberg-catalog/doris-type-mapping.md) 或 [Paimon](../../lakehouse/catalogs/paimon-catalog/doris-type-mapping.md) 的查询与客户端 | 检查原先按 `VARBINARY(16)` 或微秒读取的结果集。需要文本时显式转换 UUID，降低时间精度前确认舍入影响 |
| `PARSE_TO_VARIANT` 遇到非法 JSON 会报错，TRY 版本返回 SQL NULL | 依赖非法 JSON 被保留为字符串的任务 | 先用 [TRY_PARSE_TO_VARIANT](../../sql-manual/sql-functions/scalar-functions/variant-functions/try-parse-to-variant.md) 筛查异常输入。移除 BE 上的 `variant_throw_exeception_on_invalid_json` 和 `variant_enable_duplicate_json_path_check` |
| `CHAR` 和 `VARCHAR` 默认值及 Schema Change 结果按字节检查长度 | 多字节默认值、转换后超长的历史数据 | 变更前用 `LENGTH` 检查转换结果的字节数，增大目标列长度或先清洗数据 |
| `ARRAY_SORT` 比较函数和 `NTILE` 桶数加强校验，时区偏移解析规则统一 | 用减法作比较函数、时间文本含特殊偏移的查询 | [比较函数](../../sql-manual/sql-functions/scalar-functions/array-functions/array-sort.md) 只返回整数 -1、0 或 1。[NTILE](../../sql-manual/sql-functions/window-functions/ntile.md) 不接受 LARGEINT 桶数。按[使用场景](./time-zone.md#时区取值格式)检查数字偏移 |
| MySQL 入站逻辑包受 `max_allowed_packet` 限制，默认 16 MiB | 大批量 INSERT、长参数和预处理语句 | 错误 1153 后重新连接，减少批次大小。检查 [MySQL 客户端](../../connection-integration/mysql-proto.mdx)握手和长参数设置 |
| 账号和字典可见性收紧，数据源属性在展示时脱敏 | 读取 [mysql.user](../system-tables/mysql/user.md)、跨 FE 连接、字典及 Catalog 的管理脚本 | 按需授权。刷新[字典](../../query-acceleration/dictionary.md)需要目标 LOAD 和源列 SELECT 权限。勿从 [SHOW CREATE CATALOG](../../sql-manual/sql-statements/catalog/SHOW-CREATE-CATALOG.md) 复制脱敏值重建连接 |
| 自动建表 CDC 默认快照并行度按执行 BE 核数的一半向下取整，最少为 1，默认上限为 16。遇到不支持的 Schema Change 时作业暂停 | MySQL、PostgreSQL 和 OceanBase 持续导入 | 核对源端连接预算。需要串行时设置 `snapshot_parallelism=1`。遇到 `SCHEMA_CHANGE_UNSUPPORTED` 时按[持续导入](../../data-operate/import/import-way/streaming-job/continuous-load-overview.md)处理后再恢复 |
| 默认扫描并发度、批量获取扫描范围的阈值及聚合落盘阈值变化 | 外表扫描、内存敏感查询和已显式调优的会话 | 复核[会话变量](../../sql-manual/basic-element/session-variables.md#420-版本变更概览)，对比升级前后的 Profile。BM25 并行扫描改为按 Tablet 共享统计信息，请同时核对[得分阈值](../../table-design/index/inverted-index/scoring.md) |

#### 部署和配置文件变更

| 变更 | 影响范围 | 处理方法 |
| --- | --- | --- |
| 未指定协议的 S3 Endpoint 默认使用 HTTPS | FE、BE、Meta Service 以及只提供 HTTP 的自建对象存储 | 检查 `fe.conf`、`be.conf` 和 `doris_cloud.conf` 的 `s3_client_http_scheme`。优先明确填写 [Endpoint 协议](../../lakehouse/storages/s3.md)，验证证书和读写连通性 |
| BE 执行版本上限为 14 | 滚动升级和手动固定 `be_exec_version` 的集群 | 升级前检查[新旧 BE 支持的执行版本](../config/fe-config.md#be_exec_version)。4.2.0 不支持以 IP 地址为键的 [MAP_AGG](../../sql-manual/sql-functions/aggregate-functions/map-agg.md)。使用 [TIMESTAMP_NS](../../sql-manual/basic-element/sql-data-types/date-time/TIMESTAMP-NS.md) 前确认执行版本已达到 14。 |
| Paimon 依赖更新为 2.1.0，Hive Catalog Shade 依赖更新为 4.1.0 | 自行替换过连接器 JAR 的部署 | 采用与发行包匹配的依赖，核对自定义类路径。MySQL JDBC URL 还须检查[受限参数](../../lakehouse/catalogs/jdbc-mysql-catalog.md) |
| 远程 CDC 驱动下载和显式 Group Commit 导入增加权限检查 | 使用 HTTP/HTTPS 驱动地址或批量导入的账号 | 普通账号改用预装驱动，确认 [Stream Load](../../data-operate/import/import-way/stream-load-manual.md) 账号有目标表的 LOAD 权限 |
| 存算分离下 Colocate 一致性哈希默认关闭，导入提交后默认通知 BE | 自定义分桶放置和 Merge-on-Write 写入路径 | 核对 [FE 配置](../config/fe-config.md#enable_cloud_colocate_consistent_hash) 和 [BE 配置](../config/be-config.md#enable_cloud_make_rs_visible_on_be)。`cloud_mow_sync_rowsets_when_load_txn_begin` 默认关闭 |
| File Cache 默认不再转储 LRU 尾部，MOW 表不再仅按版本跨度提升 Rowset | 依赖重启后缓存顺序或旧 Compaction 策略的集群 | 复核 `file_cache_background_lru_dump_tail_record_num` 和 `compaction_promotion_version_count`，观察缓存命中率及 [Compaction](../trouble-shooting/compaction.md) 负载 |
| 新的 VARIANT 键名编码需要所有节点支持 | 使用 [variant_escape_dots_in_keys](../../sql-manual/basic-element/sql-data-types/semi-structured/VARIANT.md#keep-dotted-keys-distinct) 的内表 | 滚动升级期间保持开关关闭。全部 FE、BE 和存算分离的 Meta Service 升级完成后，先启用 `enable_variant_v2` 再启用 `enable_variant_escape_dots_in_keys`。创建新编码表后不能降级 |
| GCS 在未指定密钥或其他认证方式时默认使用 ADC | 未显式提供凭据的 GCS 访问 | 确认访问节点可获取应用默认凭据。读取公开对象时显式指定 `gs.credential_provider_type=ANONYMOUS`。Storage Vault 不支持匿名访问，见 [GCP IAM](../../lakehouse/storages/gcs.md#gcp-iam) |
