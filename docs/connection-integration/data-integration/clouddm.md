---
{
    "title": "CloudDM",
    "language": "en",
    "description": "Use CloudDM to connect to Apache Doris and manage Doris data sources, with support for data access, masking, visual editing, and database CI/CD."
}
---

## Overview

<!-- Knowledge type: Scenario description -->
<!-- Applicable scenario: Use CloudDM to connect to and manage Apache Doris data sources -->

CloudDM is an open-source database management tool for teams and individual users, with support for over 40 data sources. It helps users make database changes and manage databases securely, efficiently, and in compliance with requirements.

For Apache Doris, CloudDM provides dedicated support for Doris features, including data access, data masking, visual editing, and database CI/CD. After reading this article, you can complete the following tasks:

- Add a Doris data source in CloudDM.
- Enable data management for a Doris instance and test the connection.
- Use CloudDM to access and manage Doris data.

## Preparation

<!-- Knowledge type: Prerequisites -->
<!-- Applicable scenario: Check the CloudDM installation and verified version before connecting to Doris -->

| Item | Requirement |
|-------|------|
| CloudDM | CloudDM is installed. You can visit the [CloudDM official website](https://www.cdmgr.com/) to download and install it. |
| Verified version | The instructions in this article were verified with CloudDM 4.9.0. |

## Connect to a Doris data source

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Create a Doris data source connection in CloudDM -->

### 1. Add a Doris data source

1. Log in to CloudDM.
2. In the workspace, click **Instances** > **New**.
3. Select the Doris data source.

![Add a data source](/images/next/connection-integration/data-integration/clouddm/clouddm1-en.png)

### 2. Configure connection information

On the Add DataSource page, configure the following connection information:

| Item | Description |
|-------|------|
| Address | The FE query endpoint of the Doris cluster, for example, `hostID:9030`. |
| Account | The username used to log in to the Doris cluster, for example, `admin`. |
| Password | The password of the user used to log in to the Doris cluster. |

After entering the connection information, click **Test Connection**. Once the connection succeeds, click **Add DataSource**.

![Configure connection information](/images/next/connection-integration/data-integration/clouddm/clouddm2-en.png)

:::tip
CloudDM can manage both `internal catalog` and `external catalog` in Doris.

To manage a Doris `external catalog` using the `catalog.db` database format, Doris must be version 2.1.0 or later.
:::

### 3. Access Doris data

On the SQL Query page, you can view the connected data sources in the database connection navigator on the left and use CloudDM to connect to and manage databases.

![Access Doris data](/images/next/connection-integration/data-integration/clouddm/clouddm3-en.png)

## Supported Doris management scenarios

<!-- Knowledge type: Feature support -->
<!-- Applicable scenario: Understand which Doris management capabilities CloudDM supports -->

CloudDM supports the following two categories of Doris features:

| Scenario | Supported capabilities |
|---------|---------|
| Data queries | Visually manage database objects in Doris; write SQL in the console to operate Doris; use the AI assistant to help write SQL; export query results. |
| Team usage | Statement-level authorization down to the table level; multi-level work order approval for teams; database CI/CD; sensitive data masking; SQL review rules. |
