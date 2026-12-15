---
{
    "title": "CloudCanal",
    "language": "zh-CN",
    "description": "CloudCanal 是一款全自研、可视化、自动化的数据迁移、同步工具，支持 60+ 款流行关系型数据库、实时数仓、消息中间件、缓存数据库和搜索引擎之间的数据互通，具备实时高效、精确互联、稳定可拓展、一站式、混合部署、复杂数据转换等优点。"
}
---

CloudCanal 是一款全自研、可视化、自动化的数据迁移、同步工具，支持 60+ 款流行关系型数据库、实时数仓、消息中间件、缓存数据库和搜索引擎之间的数据互通，具备实时高效、精确互联、稳定可拓展、一站式、混合部署、复杂数据转换等优点。

## 功能说明

CloudCanal 通过可视化界面配置数据迁移与同步任务，核心功能包括结构迁移、全量迁移、增量同步、数据校验与订正，并通过任务参数进行精细化配置。目前 CloudCanal 支持将以下数据源集成到 Doris：

| 数据源类型 | 源端数据源 |
| --- | --- |
| 关系型数据库 | MySQL、MariaDB、Oracle、PostgreSQL、SQL Server、SAP HANA、Dameng、KingbaseES、Vastbase G100、openGauss |
| 云关系型数据库 | Aurora for MySQL、Aurora for PostgreSQL、PolarDB for MySQL、PolarDB for PostgreSQL、GaussDB、TDSQL MySQL、TDSQL-C MySQL、TDSQL PostgreSQL |
| 分布式关系型数据库 | TiDB、OceanBase（MySQL 模式）、PolarDB-X、Google Cloud Spanner |
| 分析型数据库 / 数据仓库 | ClickHouse、Greenplum、Doris、SelectDB |
| 消息中间件 | Kafka、AutoMQ |

:::info
数据源版本、数据类型、表模型及参数限制，请参考 [CloudCanal 数据库版本](https://www.clougence.com/docs/dataMigrationAndSync/datasource_version) 和 [CloudCanal 数据链路说明](https://www.clougence.com/docs/dataMigrationAndSync/connection/mysql-to-doris/)，并以实际 CloudCanal 版本和许可证支持范围为准。
:::

## 下载安装
请参考 [全新安装 (Docker Linux/MacOS)](https://www.clougence.com/docs/productOP/docker/install_all_in_one_docker)，前往 [CloudCanal 官网](https://www.clougence.com/) 下载安装私有部署版本。

## 使用示例
以下以 MySQL 为例，演示如何实现 MySQL 到 Doris 的数据迁移同步。

### 添加数据源
1. 登录 CloudCanal 控制台，点击 **数据源管理** > **新增数据源**。
2. 分别选择 MySQL 和 Doris 数据源，并填写相应信息。
   ![添加数据源 -1](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-1.png)

3. 点击 **测试连接**，连接成功后，点击 **新增数据源**，完成数据源添加。
   ![添加数据源 -2](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-2.png)

### 创建任务
1. 点击 **同步任务** > **创建任务**。
2. 选择源和目标数据源，并分别点击 **测试连接**。
   ![创建任务 -1](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-3.png)

3. 选择 **数据同步** 并勾选 **全量初始化**。
   ![创建任务 -2](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-4.png)

4. 选择需要同步的表。
   ![创建任务 -3](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-5.png)

5. 选择需要同步的列。
   ![创建任务 -4](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-6.png)

6. 确认创建任务。
7. 任务自动运行。CloudCanal 会自动进行任务流转，其中的步骤包括：
  - 结构迁移：将源端的表结构迁移到对端，如果同名表在对端已存在，则忽略。
  - 全量数据迁移：已存在的存量数据将会完整迁移到对端，支持断点续传。
  - 增量数据同步：增量数据将会持续地同步到对端数据库，并且保持实时（秒级别延迟）。   
  ![创建任务 -5](/images/next/connection-integration/data-integration/cloudcanal/cc-doris-8.png)
