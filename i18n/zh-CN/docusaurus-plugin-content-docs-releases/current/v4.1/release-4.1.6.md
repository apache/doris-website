---
{
    "title": "Release 4.1.6",
    "language": "zh-CN",
    "description": "Apache Doris 4.1.6 版本发布说明"
}
---

Apache Doris 4.1.6 新增 S3 一次性导入与事件通知导入、Paimon BLOB 读取、日语分词和分区级倒排索引维护，改进了 BM25 评分一致性、CDC 作业恢复和查询结果正确性。升级前请重点检查本机认证、文件访问和搜索结果变化。

## 升级前请关注

- FE 将 `skip_localhost_auth_check` 的默认值改为 `false`。请检查以 `root` 或 `admin` 身份从本机免密连接的脚本。
- Doris 禁用 `LOCAL` 表值函数、通过 `FILE` 表值函数访问本地存储的方式，以及向 `LOCAL` 目标写入的操作。请检查通过这些接口读写 BE 本地文件的作业。 ([#69593](https://github.com/apache/doris/pull/69593))
- CDC 作业指定 HTTP 或 HTTPS `driver_url` 时需要 `ADMIN` 权限，也可改用预装驱动。创建 MySQL JDBC Catalog 或修改其连接地址时，Doris 会根据 `jdbc_mysql_restricted_url_parameters` 校验 `LOCAL INFILE` 相关选项。 ([#70085](https://github.com/apache/doris/pull/70085), [#71375](https://github.com/apache/doris/pull/71375))
- FE 对收到的 MySQL 数据包执行 `max_allowed_packet` 限制，并修复 TLS 连接下数据包被截断的问题。使用大 SQL 语句的客户端需核对该限制。 ([#71096](https://github.com/apache/doris/pull/71096), [#68925](https://github.com/apache/doris/pull/68925))
- 存算分离模式下，`enable_cloud_colocate_consistent_hash` 默认值改为 `false`，Colocate 分桶默认按取模方式放置。需要继续使用Rendezvous Hashing时，请显式设为 `true`。该配置重启 FE 后生效。 ([#68946](https://github.com/apache/doris/pull/68946))
- `spill_aggregation_sink_mem_limit_bytes` 默认值从 64 GiB 调整为 64 MiB。该参数控制聚合已开始落盘后再次主动落盘的阈值。FE 会将超出范围的落盘参数调整到 BE 支持的最近边界。 ([#70944](https://github.com/apache/doris/pull/70944))
- 请检查对 `SEARCH` 取反或按 `score()` 过滤的查询。普通词项在字段为 NULL 或缺失时返回假，取反后可能包含这些行。每个正则或通配符子句对一个匹配行只贡献 1 分，`MATCH_REGEXP` 也采用这一规则。 ([#69603](https://github.com/apache/doris/pull/69603), [#69825](https://github.com/apache/doris/pull/69825))
- Doris 会拒绝内表上的 `PARTITION (column=value)` 静态分区赋值，以及类型转换中格式错误的 JSON 标记。列中提供的非法正则表达式由返回 NULL 改为报错。 ([#70399](https://github.com/apache/doris/pull/70399), [#71493](https://github.com/apache/doris/pull/71493), [#71487](https://github.com/apache/doris/pull/71487))

## 新功能


### 流式导入

- `s3.ingestion_mode` 新增两种模式。`ONE_TIME` 导入匹配的存量对象后结束，`NOTIFICATION` 通过 S3 事件和 SQS 队列发现新对象。默认的 `ORDERED_LIST` 按对象键顺序扫描。两种新模式均不接受 `offset`。 ([#68943](https://github.com/apache/doris/pull/68943), [#68992](https://github.com/apache/doris/pull/68992))
- 通知模式要求 `s3.event.source` 为 `SQS`，并通过 `s3.sqs.queue_url` 指定队列地址。该模式消费队列事件，未产生通知的历史对象需另行导入。 ([#68992](https://github.com/apache/doris/pull/68992))
- CDC 作业支持 `snapshot_parallelism` 和 `schema_change_behavior`。FE 通过 `streaming_cdc_max_snapshot_parallelism` 限制单个任务的快照并行度，默认为 16。Schema 变更默认采用 `evolve` 策略，遇到不支持的变更时需人工处理后再恢复。 ([#69067](https://github.com/apache/doris/pull/69067))

### 湖仓与文件访问

- Iceberg REST Catalog 支持注销表并保留数据文件。将 `iceberg.rest.drop-with-purge-enabled` 设为 `false` 即可启用该行为，默认值为 `true`。 ([#71010](https://github.com/apache/doris/pull/71010))
- Iceberg REST Catalog 新增 Google 身份认证，并改进 Google Cloud Storage（GCS）数据访问。 ([#70965](https://github.com/apache/doris/pull/70965))
- `SELECT INTO OUTFILE` 和 `INSERT INTO FUNCTION` 支持取值为 0 至 10 的 `file_name_padding`。设置正数后，各写入器按指定位数为文件序号补前导零，方便按文件名排序。默认值为 0。 ([#69186](https://github.com/apache/doris/pull/69186))

### 搜索与索引管理

- 倒排索引新增日语 Kuromoji 分词器。使用前需开启 BE 配置 `enable_kuromoji_analyzer`，默认关闭。支持 `normal`、`search`（默认）和 `extended` 三种模式。 ([#70550](https://github.com/apache/doris/pull/70550))
- 无需 Top N 子句即可按 `score()` 最低分值过滤结果。`SEARCH` DSL 支持关键字词项和引号内的括号。 ([#69565](https://github.com/apache/doris/pull/69565), [#69753](https://github.com/apache/doris/pull/69753))
- 存算一体部署支持通过 `DROP INDEX ... ON ... PARTITION (...)` 删除指定分区的倒排索引文件，保留表级索引定义。分区重命名后仍会检查索引任务冲突。存算分离部署暂不支持该操作。 ([#70357](https://github.com/apache/doris/pull/70357), [#71042](https://github.com/apache/doris/pull/71042), [#71046](https://github.com/apache/doris/pull/71046))
- 将全局变量 `enable_dynamic_partition_drop_protection` 设为 `ON`，可阻止后台动态分区任务自动删除分区。默认值为 `OFF`。 ([#69065](https://github.com/apache/doris/pull/69065))

### SQL 与客户端兼容性

- 新增 `h3_lat_lng_to_cell`、`h3_cell_to_lat_lng` 和 `h3_cell_to_boundary`。经纬度以度为单位，顺序为纬度、经度。非法输入返回 NULL。 ([#71227](https://github.com/apache/doris/pull/71227))
- 增强 MySQL 9 客户端和 Connector/J 兼容性。FE 配置 `mysql_caching_sha2_password_clients` 支持 `auto`（默认）、`all` 和 `none`，用于控制客户端认证协商。 ([#68944](https://github.com/apache/doris/pull/68944))
- `CREATE USER` 和 `ALTER USER` 支持通过 `IDENTIFIED WITH AUTHENTICATION INTEGRATION` 将账户绑定到一个认证集成。绑定具有排他性。绑定账户无法通过 HTTP Basic、Flight SQL 密码认证或 Stream Load 密码及证书认证登录。回滚到旧版 FE 前请保存绑定 DDL。 ([#71295](https://github.com/apache/doris/pull/71295))
- `SHOW CHARACTER SET` 支持 `WHERE` 和 `LIKE` 过滤。 ([#70782](https://github.com/apache/doris/pull/70782))

## 改进


### 搜索与向量索引

- 同一 Tablet 上的并行扫描任务共享 BM25 统计信息。Merge-on-Write 表只统计可见行，减少扫描并发度变化带来的评分波动。 ([#69418](https://github.com/apache/doris/pull/69418), [#69751](https://github.com/apache/doris/pull/69751))
- 关键字索引上的 `SEARCH` 和 `MATCH` 支持 BM25 评分。新建分词索引默认设置 `support_phrase=true`。旧索引未显式设置该属性时沿用原有语义。 ([#69159](https://github.com/apache/doris/pull/69159), [#69791](https://github.com/apache/doris/pull/69791), [#69190](https://github.com/apache/doris/pull/69190))
- 索引中显式指定的 `norms` 优先于 `inverted_index_skip_norms_for_variant`，可为指定的 VARIANT 路径保留 BM25 评分所需的长度信息。 ([#71253](https://github.com/apache/doris/pull/71253))
- `SEARCH` 中的数值条件可继续使用倒排索引。执行搜索谓词时，优先利用其他扫描条件已筛选出的行。 ([#70547](https://github.com/apache/doris/pull/70547), [#71400](https://github.com/apache/doris/pull/71400))
- 新增 BE 参数 `ann_index_build_threads_per_task`，可限制单个 ANN 索引构建任务的线程数，默认 `-1` 表示自动分配。当整个 Segment 均满足删除标记过滤条件时，更多 Merge-on-Write 表上的 Top N 查询可使用 ANN 索引。 ([#70542](https://github.com/apache/doris/pull/70542), [#70879](https://github.com/apache/doris/pull/70879))
- Segment 缺少 ANN 索引数据时，查询可回退到扫描。索引加载过程中发生的 I/O 和内存错误会直接返回给调用方。 ([#70906](https://github.com/apache/doris/pull/70906))

### 查询执行与统计信息

- 延迟物化支持按行 ID 批量读取，自适应批次之间复用列读取器提示，组装 VARIANT 值时跳过为 NULL 的物化字段。 ([#69331](https://github.com/apache/doris/pull/69331), [#71670](https://github.com/apache/doris/pull/71670), [#70148](https://github.com/apache/doris/pull/70148))
- `ST_Contains` 等空间谓词只需解码一次常量几何对象。分组计算分位数时按需分配 t-digest 缓冲区，减少内存占用。 ([#70595](https://github.com/apache/doris/pull/70595), [#71387](https://github.com/apache/doris/pull/71387))
- 仅在启用跟踪时收集执行计划变换过程，减少规划开销。简化连接条件恒不为真的 Join。 ([#69055](https://github.com/apache/doris/pull/69055), [#71536](https://github.com/apache/doris/pull/71536))
- 线性采样估算器省去收集高频值的额外扫描，未收集时 `hot_value` 返回 NULL。 ([#69379](https://github.com/apache/doris/pull/69379))
- 通过 `statistics_sql_max_scanners_concurrency` 和 `statistics_sql_max_file_scanners_concurrency` 控制统计信息收集的并发度，二者默认均为每个扫描实例 1 个并发。`stats_fetch_queue_size` 限制等待加载统计信息缓存的任务数，默认 100,000。 ([#71099](https://github.com/apache/doris/pull/71099), [#70838](https://github.com/apache/doris/pull/70838))
- 查询结束或取消时停止枚举外部文件分片。`first_split_wait_timeout_ms` 默认等待首个分片 30,000 毫秒。`split_producer_parallelism` 限制每次 Hive 扫描生成分片的并发度，默认值 0 表示沿用原有限制。 ([#70004](https://github.com/apache/doris/pull/70004))

### 存储、导入与运维

- 共享 `CloudReplica` 路由标识符以降低 FE 内存占用，在回放和生成检查点时清理过期路由。通过 `cloud_tablet_rebalancer_stale_route_clean_start_time` 和 `cloud_tablet_rebalancer_stale_route_clean_end_time` 设置均衡器清理过期路由的时间窗口。 ([#68950](https://github.com/apache/doris/pull/68950), [#69164](https://github.com/apache/doris/pull/69164))
- 存算分离模式下，快照任务默认轮询间隔（`cloud_snapshot_handler_interval_second`）从 3,600 秒缩短到 10 秒。Schema 变更后主动同步 Tablet 元数据。 ([#66972](https://github.com/apache/doris/pull/66972), [#66798](https://github.com/apache/doris/pull/66798))
- 可从其他节点获取数据时减少重复的 S3 读取。将 File Cache 明细统计推迟至扫描结束，并校正节点间读取的 I/O 计数。 ([#69802](https://github.com/apache/doris/pull/69802), [#70946](https://github.com/apache/doris/pull/70946), [#68999](https://github.com/apache/doris/pull/68999))
- 改进流式作业的错误提示，减少 CDC 位点日志中重复写入的 Schema 信息，并避免回放流式作业时请求 MetaService。 ([#68867](https://github.com/apache/doris/pull/68867), [#69169](https://github.com/apache/doris/pull/69169), [#69599](https://github.com/apache/doris/pull/69599))
- 查询 `information_schema.SCHEMATA` 时减少元数据请求，避免将 Iceberg 视图作为表加载。 ([#70319](https://github.com/apache/doris/pull/70319), [#70812](https://github.com/apache/doris/pull/70812))
- 扩展 FE 的 TDE 本地根密钥元数据，记录密钥文件路径和 SHA-256 摘要，密钥内容仅保存在内存中。 ([#71126](https://github.com/apache/doris/pull/71126))
- 更新 FE Web 依赖和运行时镜像，将随附的 Bouncy Castle 组件升级到 1.87。 ([#69282](https://github.com/apache/doris/pull/69282), [#69334](https://github.com/apache/doris/pull/69334), [#71070](https://github.com/apache/doris/pull/71070), [#70699](https://github.com/apache/doris/pull/70699))

## 问题修复


### 搜索与 VARIANT

- 修复无关布尔分支影响文档评分的问题。避免通过列等值关系错误推导 `MATCH` 和 `SEARCH` 谓词，并在条件缓存中区分不同的 `SEARCH` 查询。 ([#69160](https://github.com/apache/doris/pull/69160), [#69564](https://github.com/apache/doris/pull/69564), [#70896](https://github.com/apache/doris/pull/70896))
- 修复 `score()` 与 `MATCH_PHRASE_PREFIX` 组合使用时的报错，以及某个 Segment 缺少 VARIANT 路径时对该路径执行 `MATCH` 评分失败的问题。 ([#69699](https://github.com/apache/doris/pull/69699), [#71063](https://github.com/apache/doris/pull/71063))
- VARIANT V2 按字节序写入稀疏键，路径提升时读取准确匹配的稀疏值，并在赋值为根路径时重新构建路径组成部分。 ([#70189](https://github.com/apache/doris/pull/70189), [#70355](https://github.com/apache/doris/pull/70355), [#71718](https://github.com/apache/doris/pull/71718))
- VARIANT 转换为其他类型时保留 NULL 判断。读取 VARIANT 外置元数据因内存限制中断后允许重试。 ([#70363](https://github.com/apache/doris/pull/70363), [#70758](https://github.com/apache/doris/pull/70758))
- `ALTER TABLE` 拒绝带点号的 VARIANT 列名，VARIANT V2 模板拒绝 Decimal256 字段。修复生成 SQL 时预定义字段注释的引号处理。 ([#69077](https://github.com/apache/doris/pull/69077), [#69755](https://github.com/apache/doris/pull/69755), [#71007](https://github.com/apache/doris/pull/71007))

### 查询规划与结果正确性

- 修复合并嵌套集合运算时列映射错误、CTE 重复引用同一列时列顺序错误，以及复制包含虚拟列的扫描计划失败的问题。 ([#69427](https://github.com/apache/doris/pull/69427), [#69676](https://github.com/apache/doris/pull/69676), [#69563](https://github.com/apache/doris/pull/69563))
- 修复日期运算求值边界和谓词推导语义错误，新增谓词时保留已有过滤条件。 ([#69577](https://github.com/apache/doris/pull/69577), [#70619](https://github.com/apache/doris/pull/70619), [#71074](https://github.com/apache/doris/pull/71074))
- 修复连接条件引用常量表达式时错误下推投影的问题，并修正相关子查询结果为空时 NULL 感知 Mark Join 的结果。 ([#69814](https://github.com/apache/doris/pull/69814), [#70233](https://github.com/apache/doris/pull/70233))
- 修复 `DISTINCT` 聚合的规划问题。多阶段去重聚合执行本地 Shuffle 时保留分桶键。 ([#70198](https://github.com/apache/doris/pull/70198), [#70929](https://github.com/apache/doris/pull/70929))
- 修复谓词下推、表达式提取和 CTE 消费端上层过滤条件收集过程中错误使用 Lambda 作用域内变量的问题。 ([#71430](https://github.com/apache/doris/pull/71430), [#71528](https://github.com/apache/doris/pull/71528))
- 运行时过滤器保留 `DATE` 类型，修复发布合并后过滤器时的竞态。即使索引已处理同一列的其他条件，也会读取类型转换谓词需要的列。 ([#69963](https://github.com/apache/doris/pull/69963), [#71329](https://github.com/apache/doris/pull/71329), [#71401](https://github.com/apache/doris/pull/71401))
- 修复表值函数扫描启用延迟物化时执行计划遍历错误的问题。 ([#69006](https://github.com/apache/doris/pull/69006))
- 修复短路点查访问轻量 Schema Change 新增列时失败、部分列行存表点查丢行和嵌套字段错误裁剪的问题。 ([#70597](https://github.com/apache/doris/pull/70597), [#71364](https://github.com/apache/doris/pull/71364), [#71393](https://github.com/apache/doris/pull/71393))
- 修复查询协调器初始化前收到的取消请求丢失的问题。进程内存紧张时，暂停的查询会先等待，再判断是否需要取消。 ([#70857](https://github.com/apache/doris/pull/70857), [#67846](https://github.com/apache/doris/pull/67846))

### 函数与数据类型

- 修复 `QUANTILE_STATE` 转为 t-digest 结构时丢失触发转换的样本，以及 Bitmap 反序列化时已读取字节数计算错误的问题。 ([#69049](https://github.com/apache/doris/pull/69049), [#71424](https://github.com/apache/doris/pull/71424))
- 重复执行正则匹配时保留锚点语义。修复 `array_sort` 使用不满足一致性要求的 Lambda 比较器时可能崩溃的问题。`element_at` 的容器参数为无类型 NULL 时返回 NULL。 ([#71367](https://github.com/apache/doris/pull/71367), [#71415](https://github.com/apache/doris/pull/71415), [#71388](https://github.com/apache/doris/pull/71388))
- 校验 `TIMESTAMPTZ` 常量输出在会话时区下的年份范围，保留精确到秒的历史时区偏移。修复条件可空的 `IF` 表达式处理共享列时的问题，并在 INSERT 常量折叠时保留已绑定的函数签名。 ([#71188](https://github.com/apache/doris/pull/71188), [#71535](https://github.com/apache/doris/pull/71535), [#71505](https://github.com/apache/doris/pull/71505))

### 湖仓与外部数据源

- Doris 新建 Paimon 表时默认设置 `orc.timestamp-ltz.legacy.type=false`，避免不同 JVM 时区导致时间偏移。显式表属性和 Catalog 默认属性优先，已有表保留原编码。ORC 读取器还统一处理了零偏移时区。 ([#68924](https://github.com/apache/doris/pull/68924), [#69123](https://github.com/apache/doris/pull/69123))
- 修复 Iceberg 写入时二进制分区值与 NULL 混淆、嵌套分区源字段处理和 INSERT 失败重试问题。修正读取位置删除记录时的默认值处理。 ([#68873](https://github.com/apache/doris/pull/68873), [#66825](https://github.com/apache/doris/pull/66825))
- 恢复对 Iceberg JDBC V0 Catalog 中表的访问。枚举嵌套命名空间时跳过并发删除的项。Iceberg REST Catalog 收到 HTTP 401 后可重新认证，无需重启 FE。 ([#69486](https://github.com/apache/doris/pull/69486), [#69628](https://github.com/apache/doris/pull/69628), [#70029](https://github.com/apache/doris/pull/70029))
- 刷新过期的外表查找状态。按继承的首行 ID 隔离 Iceberg Manifest 缓存条目，使用针对各文件实际生效的谓词查询条件缓存，并在使用前校验临时 GCS 凭据。 ([#69629](https://github.com/apache/doris/pull/69629), [#70157](https://github.com/apache/doris/pull/70157), [#71411](https://github.com/apache/doris/pull/71411))
- Parquet 读取器在裁剪和局部读取前校验页索引，修复逻辑类型转换时的 NULL 处理问题，并兼容更多 Variant 数组布局。文件尾解析错误会指出文件和 Variant 字段。 ([#69092](https://github.com/apache/doris/pull/69092), [#69127](https://github.com/apache/doris/pull/69127), [#70439](https://github.com/apache/doris/pull/70439), [#71548](https://github.com/apache/doris/pull/71548))
- 修复使用 ORC 条件缓存定位数据时可能丢行或崩溃的问题。Bloom Filter 裁剪将正零和负零视为相等，可能存在 NaN 时避免直接使用不可靠的浮点 MIN/MAX 元数据。 ([#70319](https://github.com/apache/doris/pull/70319), [#70952](https://github.com/apache/doris/pull/70952), [#71411](https://github.com/apache/doris/pull/71411))
- 按无符号字节逐一比较 `VARBINARY` 字面量，正确区分末尾的零字节。 ([#68873](https://github.com/apache/doris/pull/68873))
- 修复 JDBC 读取 MySQL、OceanBase、Oracle 和 Presto 时间戳时的转换问题。PostgreSQL 数组列为空或全为 NULL 时也能从元数据获取维度。修复对含不支持类型的表执行 `COUNT(*)` 可能导致 BE 崩溃的问题。 ([#68873](https://github.com/apache/doris/pull/68873), [#71025](https://github.com/apache/doris/pull/71025), [#71321](https://github.com/apache/doris/pull/71321))
- 扫描 JSON 和 WAL 时，即使未投影文件列也能正确保留行数。JNI 打开或关闭失败后会释放资源。未编译 Azure 支持的版本访问相关存储时返回不支持的操作错误，避免 BE 退出。 ([#70319](https://github.com/apache/doris/pull/70319), [#71369](https://github.com/apache/doris/pull/71369), [#71626](https://github.com/apache/doris/pull/71626))

### 导入与事务恢复

- 并发执行 `CREATE TABLE AS SELECT` 时，其他请求已成功建表后跳过本次写入。源计划为空的 INSERT 可正常结束导入作业。修复非分区表执行 `INSERT OVERWRITE ... PARTITION(*)` 时误报分区被删除的问题。 ([#68881](https://github.com/apache/doris/pull/68881), [#70710](https://github.com/apache/doris/pull/70710), [#70953](https://github.com/apache/doris/pull/70953))
- Routine Load 作业先持久化再调度。修复 Stream Load 和 Routine Load 写入随机分桶表时的自适应路由问题，并刷新 S3 流式导入源文件的元数据。 ([#68773](https://github.com/apache/doris/pull/68773), [#71327](https://github.com/apache/doris/pull/71327), [#69519](https://github.com/apache/doris/pull/69519))
- 修复数值型 HTTP 请求头格式错误导致 BE 退出的问题。Stream Load 规划阶段找不到 BE 时会返回明确错误。 ([#69081](https://github.com/apache/doris/pull/69081), [#70069](https://github.com/apache/doris/pull/70069))
- 升级后可回放 Doris 4.0 遗留的 VARIANT V1 WAL 记录，并修复 Schema Change 期间含重复列 ID 的 WAL 回放问题。Group Commit 按执行类型隔离队列。 ([#70299](https://github.com/apache/doris/pull/70299), [#71145](https://github.com/apache/doris/pull/71145), [#71668](https://github.com/apache/doris/pull/71668))
- 回放预提交记录时保留事务元数据，并恢复已提交事务的发布流程。终止事务时保留原始错误，避免过早清理已提交 DELETE 操作的回调。 ([#69022](https://github.com/apache/doris/pull/69022), [#69657](https://github.com/apache/doris/pull/69657), [#71379](https://github.com/apache/doris/pull/71379))

### 物化视图与元数据

- 物化视图改写后，空输入的 `COUNT` 上卷聚合正确返回 0。保留常量传播产生的谓词，避免丢失子计划的改写候选。 ([#69072](https://github.com/apache/doris/pull/69072), [#69522](https://github.com/apache/doris/pull/69522), [#70933](https://github.com/apache/doris/pull/70933))
- 使用物化视图输出列重新分析分区表达式。上游物化视图刷新期间，合并下游的 `ON COMMIT` 触发请求。 ([#71362](https://github.com/apache/doris/pull/71362), [#71533](https://github.com/apache/doris/pull/71533))
- `CREATE MATERIALIZED VIEW IF NOT EXISTS` 遇到已有同步物化视图时跳过创建。旧版元数据接口可返回异步物化视图的 Schema。 ([#69439](https://github.com/apache/doris/pull/69439), [#70828](https://github.com/apache/doris/pull/70828))
- 元数据恢复后重建视图列查找映射。将旧版 `TIME` 元数据读取为 `TIMEV2`，并在回放表变更时使相关查询缓存失效。 ([#69482](https://github.com/apache/doris/pull/69482), [#69877](https://github.com/apache/doris/pull/69877), [#70397](https://github.com/apache/doris/pull/70397))
- 修复并发访问分区元数据的问题，在规划 UPDATE 时锁定表元数据。向 Master FE 转发请求失败后跳过本地回调。 ([#69267](https://github.com/apache/doris/pull/69267), [#69973](https://github.com/apache/doris/pull/69973), [#70732](https://github.com/apache/doris/pull/70732))

### 存储与存算分离

- 修复按分数裁剪后累积 Compaction 输入无法合并的问题。非垂直 Compaction 完成后正确封存索引文件，按 Segment 释放 ANN 构建资源。恢复与克隆时保留二级索引 ID。 ([#67601](https://github.com/apache/doris/pull/67601), [#69933](https://github.com/apache/doris/pull/69933), [#70879](https://github.com/apache/doris/pull/70879), [#71603](https://github.com/apache/doris/pull/71603))
- 避免删除位图检查时发生锁顺序反转，并将超大删除位图拆分到多个元数据事务中写入，防止超过单个事务大小限制。 ([#69968](https://github.com/apache/doris/pull/69968), [#70653](https://github.com/apache/doris/pull/70653))
- File Cache 在多次检查之间保留磁盘限流状态，避免在阈值附近频繁切换。清理失效的预热状态，保留重建计算组的映射，并限制集群状态异常时提交的终止任务数量。 ([#68945](https://github.com/apache/doris/pull/68945), [#69495](https://github.com/apache/doris/pull/69495), [#68939](https://github.com/apache/doris/pull/68939), [#68947](https://github.com/apache/doris/pull/68947))
- 修复流水线任务调度、任务停止和 Segment 元数据访问中的竞态。销毁任务时保护运行状态的访问，并通过 jemalloc 统一处理 glibc 内存分配入口。 ([#68929](https://github.com/apache/doris/pull/68929), [#70637](https://github.com/apache/doris/pull/70637), [#70701](https://github.com/apache/doris/pull/70701), [#71390](https://github.com/apache/doris/pull/71390), [#70152](https://github.com/apache/doris/pull/70152))

### 认证、权限与诊断

- 统一 MySQL 和 Arrow Flight SQL 的认证策略检查。兼容 Connector/J 发送的带填充字节的 OIDC 令牌。Flight SQL 仅列出有权访问的 Catalog，并按协议规定的顺序返回元数据。 ([#71295](https://github.com/apache/doris/pull/71295), [#69714](https://github.com/apache/doris/pull/69714), [#71344](https://github.com/apache/doris/pull/71344))
- HTTP 表值函数请求元数据，以及创建或修改 Hive Metastore Catalog 时，按配置执行 SSRF 检查。请求文件校验和前先判断是否已启用 UDF。 ([#69742](https://github.com/apache/doris/pull/69742), [#70092](https://github.com/apache/doris/pull/70092), [#71261](https://github.com/apache/doris/pull/71261))
- 避免 FE RPC、执行片段、LakeSoul 和 Hudi 扫描器日志记录敏感请求内容及凭据。修复性能分析和 Python 工具的命令参数引用问题。 ([#69473](https://github.com/apache/doris/pull/69473), [#69480](https://github.com/apache/doris/pull/69480), [#69542](https://github.com/apache/doris/pull/69542), [#69736](https://github.com/apache/doris/pull/69736), [#70368](https://github.com/apache/doris/pull/70368))
- 主机名解析到新 IP 地址后刷新 BE 心跳连接。修复 HTTPS 部署中 FE 请求转发、检查点同步和内部文件访问问题。 ([#69496](https://github.com/apache/doris/pull/69496), [#70472](https://github.com/apache/doris/pull/70472))
- 修复存算分离模式下 `SHOW TABLETS` 显示的可见版本。指定排序时先排序再分页，`LIMIT 0` 正确返回空结果。`SHOW PROCESSLIST` 显示当前使用的计算组。 ([#68949](https://github.com/apache/doris/pull/68949), [#71330](https://github.com/apache/doris/pull/71330), [#68948](https://github.com/apache/doris/pull/68948))
- 修复谓词包含用户变量时 `SHOW ROW POLICY` 执行失败的问题，`SHOW WORKLOAD GROUPS` 和查询本地执行状态的 `SHOW PROC` 路径在接收请求的 FE 上执行。SQL 拦截规则会考虑外部文件扫描实际执行的行数限制。 ([#69899](https://github.com/apache/doris/pull/69899), [#70325](https://github.com/apache/doris/pull/70325), [#71226](https://github.com/apache/doris/pull/71226))
- 修复 `audit_log` 表升级时新增 `queue_time_ms` 列的问题。扫描任务交接前更新 CPU 时间和实际耗时计数，确保 Profile 包含最终统计值。 ([#71338](https://github.com/apache/doris/pull/71338), [#71679](https://github.com/apache/doris/pull/71679))
