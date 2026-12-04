---
{
    "title": "Doris Flink Connector",
    "language": "zh-CN",
    "description": "Doris Flink Connector 版本发布说明。"
}
---

# Doris Flink Connector

本文按版本倒序列出 Doris Flink Connector 的版本发布说明。

## 26.4.1

来源：[Release Note 26.4.1](https://github.com/apache/doris-flink-connector/issues/729)

### 功能与改进

- 支持按 Tablet 组并行读取增量数据、以变更后的 Source 并行度恢复，以及 `scan.parallelism` 选项；协调外部 offset 的发布，确保在 Checkpoint 成功后发布。[#709](https://github.com/apache/doris-flink-connector/pull/709)
- 支持从已保存的外部 offset 恢复增量读取，同时以恢复的 Flink Source 状态为准。[#708](https://github.com/apache/doris-flink-connector/pull/708)
- 将增量 Source 的配置选项、Java API 和隐藏列适配为 Doris Changelog 命名。[#710](https://github.com/apache/doris-flink-connector/pull/710)
- 避免在 Stream Load 期间重复执行 FE 健康检查，防止在启用自动重定向且未显式配置 BE 节点时阻塞 Checkpoint。[#701](https://github.com/apache/doris-flink-connector/pull/701)
- 在 JDK 8 和 JDK 17 的 staging 部署脚本中禁用制品并行上传。[#700](https://github.com/apache/doris-flink-connector/pull/700)
- 读取器结束时关闭已认证的 Flight SQL 会话，防止空闲 FE 会话累积。[#719](https://github.com/apache/doris-flink-connector/pull/719)
- 在规划快照 Tablet 前记录初始增量读取起始时间戳，避免遗漏启动期间新建分区中的行。[#720](https://github.com/apache/doris-flink-connector/pull/720)
- PostgreSQL CDC 整库同步支持 `scan.startup.mode=committed-offset`。[#721](https://github.com/apache/doris-flink-connector/pull/721)
- 将 Testcontainers 升级到 1.21.4，以兼容当前 Docker 引擎。[#714](https://github.com/apache/doris-flink-connector/pull/714)
- 加固 GitHub Actions 权限和依赖版本锁定，并增强分支保护。[#723](https://github.com/apache/doris-flink-connector/pull/723)
- 集成测试和端到端测试使用 Apache Doris 4.1.5，并更新 DATETIME 断言。[#728](https://github.com/apache/doris-flink-connector/pull/728)

### 升级说明

- 五个 `source.binlog.*` 选项重命名为 `source.changelog.*`，不保留弃用别名，相关 Java API 也一并重命名。增量读取需要使用支持重命名后 Changelog 功能的 Doris 构建版本。[#710](https://github.com/apache/doris-flink-connector/pull/710)
- Source split 和 enumerator 状态的序列化版本升级到版本 4，不支持早期的 Checkpoint/Savepoint 格式。[#709](https://github.com/apache/doris-flink-connector/pull/709)
- 外部 offset 仅恢复 Source 进度，不恢复 Flink 算子状态或 Sink 事务。从外部 offset 重启可能重放记录，无法提供端到端 Exactly-Once 恢复保证。[#708](https://github.com/apache/doris-flink-connector/pull/708)

### 致谢

- @JNSimba
- @morningman
- @xxntti3n

## 26.3.0

来源：[Release Note 26.3.0](https://github.com/apache/doris-flink-connector/issues/699)

### 功能与改进

- 优化 Doris Source 日志和 offset 校验。[#692](https://github.com/apache/doris-flink-connector/pull/692)
- 支持 Flink 2.3。[#696](https://github.com/apache/doris-flink-connector/pull/696)
- 优化 CDC TSO 处理和 S3 TVF 上传效率。[#694](https://github.com/apache/doris-flink-connector/pull/694)
- visibility wait 超时后重试增量读取。[#697](https://github.com/apache/doris-flink-connector/pull/697)
- S3 TVF Sink 支持 IAM Role 和 gzip 压缩。[#698](https://github.com/apache/doris-flink-connector/pull/698)

### 致谢

- @JNSimba

## 26.2.0

来源：[Release Note 26.2.0](https://github.com/apache/doris-flink-connector/issues/691)

### 功能与改进

- Doris Source 支持 snapshot、incremental 和 initial 三种扫描模式。[#679](https://github.com/apache/doris-flink-connector/pull/679)
- 支持通过 HTTP、MySQL/JDBC、Thrift 和 Arrow Flight SQL 与 Doris 建立单向 TLS 连接。[#686](https://github.com/apache/doris-flink-connector/pull/686)
- 支持 S3 TVF Sink 写入模式。[#688](https://github.com/apache/doris-flink-connector/pull/688)
- 为 Flink 2.x 增加 JDK 21 构建和 CI 验证。[#678](https://github.com/apache/doris-flink-connector/pull/678)
- 上报标准 FLIP-33 Sink 指标 `numRecordsSend` 和 `numBytesSend`。[#681](https://github.com/apache/doris-flink-connector/pull/681)
- CDC 同步支持 PostgreSQL `regclass` 类型。[#658](https://github.com/apache/doris-flink-connector/pull/658)
- 增加 Doris 回归测试程序。[#687](https://github.com/apache/doris-flink-connector/pull/687)

### Bug 修复

- 修复大表 initial snapshot 的 checkpoint state 过大的问题。[#690](https://github.com/apache/doris-flink-connector/pull/690)
- 修复 `DorisWriter` abort 错误事务的问题。[#683](https://github.com/apache/doris-flink-connector/pull/683)
- 修复 `fullDocument` 以 JSON 字符串返回时 MongoDB CDC 的解析问题。[#671](https://github.com/apache/doris-flink-connector/pull/671)
- 修复 Doris `DATETIME` 和 `TIMESTAMPTZ` 类型的 Arrow timestamp 转换问题。[#676](https://github.com/apache/doris-flink-connector/pull/676)

### 致谢

- @Cq-study
- @JNSimba
- @liujiwen-up
- @Sbaia
- @Tan-JiaLiang
- @ziyanTOP

## 26.1.1

来源：[Release Note 26.1.1](https://github.com/apache/doris-flink-connector/issues/654)

### Bug 修复

- 修复启用压缩后，批量 Sink 长时间运行时可能卡住的问题。[#653](https://github.com/apache/doris-flink-connector/pull/653)

### 致谢

- @addu390

## 26.1.0

来源：[Release Note 26.1.0](https://github.com/apache/doris-flink-connector/issues/649)

### 功能与改进

- Stream Load 默认启用 gzip 压缩。[#648](https://github.com/apache/doris-flink-connector/pull/648)

### 致谢

- @JNSimba

## 26.0.0

来源：[Release Note 26.0.0](https://github.com/apache/doris-flink-connector/issues/637)

### 功能与改进

- 支持 Doris `DECIMAL256` 类型。[#628](https://github.com/apache/doris-flink-connector/pull/628)
- 支持 `ArrayData` 中的嵌套类型字段。[#606](https://github.com/apache/doris-flink-connector/pull/606)
- 支持带 UTF-8 字符集编码的 HTTP 请求。[#623](https://github.com/apache/doris-flink-connector/pull/623)
- 增加可配置的 Thrift 最大消息大小。[#593](https://github.com/apache/doris-flink-connector/pull/593)
- 优化 MongoDB CDC 类型推断，避免不必要的 decimal 转换。[#596](https://github.com/apache/doris-flink-connector/pull/596)
- 改进 FE host 无效时的错误信息。[#629](https://github.com/apache/doris-flink-connector/pull/629)
- 支持 Flink 2.x。[#636](https://github.com/apache/doris-flink-connector/pull/636)

### Bug 修复

- 修复 group commit 重试时 label 处理的问题。[#635](https://github.com/apache/doris-flink-connector/pull/635)
- 修复没有行分隔符的类型在 batch Stream Load 中的处理问题。[#619](https://github.com/apache/doris-flink-connector/pull/619)
- 修复 Doris 字段默认值为空字符串时 DDL 生成不正确的问题。[#600](https://github.com/apache/doris-flink-connector/pull/600)
- 修复 `BackendClient` 中可能影响 Arrow Flight 读取的拼写错误。[#622](https://github.com/apache/doris-flink-connector/pull/622)

### 致谢

- @QuakeWang
- @JNSimba
- @jqcc
- @potterhe
- @kwonder0926
- @gnehil
- @keytouch
- @AlexRiedler

## 25.1.0

来源：[Release Note 25.1.0](https://github.com/apache/doris-flink-connector/issues/590)

### 功能与改进

- 在分库分表场景中自动创建新的同步表。[#564](https://github.com/apache/doris-flink-connector/pull/564)
- Doris Source 默认使用 Arrow Flight SQL 读取。[#574](https://github.com/apache/doris-flink-connector/pull/574)
- 增加集成测试和端到端测试用例。[#569](https://github.com/apache/doris-flink-connector/pull/569) [#577](https://github.com/apache/doris-flink-connector/pull/577) [#580](https://github.com/apache/doris-flink-connector/pull/580)
- 兼容 Doris 2.1.3 及之后版本的 IP 类型读取。[#576](https://github.com/apache/doris-flink-connector/pull/576)
- 增加发布脚本。[#567](https://github.com/apache/doris-flink-connector/pull/567)
- 增加 batch mode 的重试间隔。[#579](https://github.com/apache/doris-flink-connector/pull/579)
- 在 MongoDB CDC 同步中自动创建新表。[#573](https://github.com/apache/doris-flink-connector/pull/573)
- 增加使用示例。[#589](https://github.com/apache/doris-flink-connector/pull/589)

### Bug 修复

- 修复 Stream Load 线程异常退出后 Flink 任务可能卡住的问题。[#578](https://github.com/apache/doris-flink-connector/pull/578)
- 修复 PostgreSQL CDC 同步中的类型转换问题。[#582](https://github.com/apache/doris-flink-connector/pull/582)
- 修复 MongoDB CDC 同步中非 `_id` ObjectId 字段的 schema 长度不匹配问题。[#588](https://github.com/apache/doris-flink-connector/pull/588)

### 致谢

- @Aalron
- @JNSimba
- @kwonder0926
- @vinlee19

## 25.0.0

来源：[Release Note 25.0.0](https://github.com/apache/doris-flink-connector/issues/562)

### 功能与改进

- 支持通过 Arrow Flight SQL 读取 catalog table。[#530](https://github.com/apache/doris-flink-connector/pull/530)
- 支持 `INSERT OVERWRITE`。[#544](https://github.com/apache/doris-flink-connector/pull/544)
- 支持 partial limit pushdown。[#553](https://github.com/apache/doris-flink-connector/pull/553)
- 下推时拼接 `doris.filter.query` 选项。[#552](https://github.com/apache/doris-flink-connector/pull/552)
- 兼容 FE API 变化，支持配置需要忽略的响应字段。[#549](https://github.com/apache/doris-flink-connector/pull/549)
- 优化 MongoDB CDC `sampleSize` 计算逻辑。[#542](https://github.com/apache/doris-flink-connector/pull/542)
- 忽略 MongoDB schema change 失败。[#537](https://github.com/apache/doris-flink-connector/pull/537)
- 为 lookup query 和 Arrow Flight query 增加前缀。[#531](https://github.com/apache/doris-flink-connector/pull/531) [#530](https://github.com/apache/doris-flink-connector/pull/530)

### Bug 修复

- 修复极端情况下写入错误可能绕过 checkpoint 的问题。[#560](https://github.com/apache/doris-flink-connector/pull/560) [#555](https://github.com/apache/doris-flink-connector/pull/555)
- 修复发生 HTTP 错误时写入可能卡住的问题。[#539](https://github.com/apache/doris-flink-connector/pull/539)
- 修复 MongoDB timestamp 和 array 类型解析问题。[#547](https://github.com/apache/doris-flink-connector/pull/547)
- 修复同步大量表时出现 ORA-12733 的问题。[#532](https://github.com/apache/doris-flink-connector/pull/532)
- 修复 timestamp format pushdown 错误。[#528](https://github.com/apache/doris-flink-connector/pull/528)
- 修复 SQL parser schema table 注释和字段类型解析不准确的问题。[#540](https://github.com/apache/doris-flink-connector/pull/540)
- 修复 `Transfer-Encoding` header already present 错误。[#525](https://github.com/apache/doris-flink-connector/pull/525)
- 修复多数据库同步中的空指针异常。[#534](https://github.com/apache/doris-flink-connector/pull/534)

### 致谢

- @awol2005ex
- @DongLiang-0
- @JNSimba
- @nativeCat
- @vinlee19
- @xuqinghuang
