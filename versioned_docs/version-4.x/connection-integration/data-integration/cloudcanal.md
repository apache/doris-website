---
{
    "title": "BladePipe",
    "language": "en",
    "description": "BladePipe is a fully self-developed, visual, and automated data migration and synchronization tool. It supports data interchange between 60+ popular relational databases, real-time data warehouses, message middleware, cache databases, and search engines. It offers real-time efficiency, precise interconnection, stability and scalability, one-stop operation, hybrid deployment, and complex data transformation."
}
---

BladePipe is a fully self-developed, visual, and automated data migration and synchronization tool. It supports data interchange between 60+ popular relational databases, real-time data warehouses, message middleware, cache databases, and search engines. It offers real-time efficiency, precise interconnection, stability and scalability, one-stop operation, hybrid deployment, and complex data transformation.

## Feature Description

BladePipe provides a visual interface for configuring data migration and synchronization tasks. Its core features include schema migration, full migration, incremental synchronization, and data verification and correction, with task parameters for more detailed configuration. BladePipe currently supports integrating the following data sources into Doris:

| Data source category | Source data sources |
| --- | --- |
| Relational databases | MySQL, MariaDB, Oracle, PostgreSQL, SQL Server, SAP HANA, Dameng, KingbaseES, Vastbase G100, openGauss |
| Cloud relational databases | Aurora for MySQL, Aurora for PostgreSQL, PolarDB for MySQL, PolarDB for PostgreSQL, GaussDB, TDSQL MySQL, TDSQL-C MySQL, TDSQL PostgreSQL |
| Distributed relational databases | TiDB, OceanBase (MySQL mode), PolarDB-X, Google Cloud Spanner |
| Analytical databases / data warehouses | ClickHouse, Greenplum, Doris, SelectDB |
| Message middleware | Kafka, AutoMQ |

:::info
For supported data source versions, data types, table models, and parameter restrictions, refer to [BladePipe Supported DataSources](https://www.bladepipe.com/docs/dataMigrationAndSync/datasource_version/) and [BladePipe Connection Documentation](https://www.bladepipe.com/docs/dataMigrationAndSync/connection/mysql2/doris/). Availability depends on the installed BladePipe version and license.
:::

## Download and Installation
Refer to [Install All-In-One (Docker)](https://www.bladepipe.com/docs/productOP/onPremise/installation/install_all_in_one_docker/) and visit the [BladePipe official website](https://www.bladepipe.com/) to download and install the on-premise edition.

## Usage Example
The following uses MySQL as an example to demonstrate how to migrate and synchronize data from MySQL to Doris.

### Add a Data Source
1. Log in to the BladePipe console and click **DataSource** > **Add DataSource**.
2. Select MySQL and Doris data sources separately, and fill in the corresponding information.
   ![Add data source -1](/images/bp-doris-1.png)

3. Click **Test Connection**. After the connection succeeds, click **Add DataSource** to complete the data source addition.
   ![Add data source -2](/images/bp-doris-2.png)

### Create a Task
1. Click **DataJob** > **Create DataJob**.
2. Select the source and target data sources, and click **Test Connection** for each.
   ![Create task -1](/images/bp-doris-3.png)

3. Select **Incremental** for the DataJob type and enable **Full Data**.
   ![Create task -2](/images/bp-doris-4.png)

4. Select the tables to synchronize.
   ![Create task -3](/images/bp-doris-5.png)

5. Select the columns to synchronize.
   ![Create task -4](/images/bp-doris-6.png)

6. Confirm DataJob creation.
7. The DataJob runs automatically. BladePipe runs the following DataTasks:
  - Schema migration: The source-side table schema is migrated to the target. If a table with the same name already exists on the target, it is ignored.
  - Full data migration: Existing data is fully migrated to the target, with support for resumable transfer.
  - Incremental data synchronization: Incremental data is continuously synchronized to the target database in real time (with second-level latency).
  ![Create task -5](/images/bp-doris-8.png)
