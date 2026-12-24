---
{
    "title": "通过 MySQL 协议连接",
    "toc_max_heading_level": 2,
    "language": "zh-CN",
    "description": "介绍 Apache Doris 兼容 MySQL 网络协议的能力，并提供 MySQL CLI 与 Java、Go、Rust、Python、C++ 等主流语言的连接示例。"
}
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

Apache Doris 完整兼容 **MySQL 网络通信协议**。因此，所有遵循该协议的客户端工具、可视化工具，以及各主流编程语言的 MySQL 驱动 / 类库，都可以直接连接 Doris，**无需安装任何 Doris 专属驱动**。

> Doris FE 默认在 `9030` 端口提供 MySQL 协议服务，对应 `fe.conf` 中的 `query_port` 配置项。

## 典型使用场景

根据使用目的，MySQL 协议连接可分为两类典型场景：

| 场景 | 典型用途 | 推荐方式 |
| --- | --- | --- |
| 命令行 / 脚本访问 | 运维排查、临时查询、自动化脚本 | MySQL CLI |
| 应用程序集成 | 后端服务、数据处理程序、ETL 任务 | 对应语言的 MySQL 驱动（Java / Go / Rust / Python / C++ 等） |

## 连接前的准备

执行连接前，需要确认以下信息：

| 信息 | 说明 | 示例 |
| --- | --- | --- |
| `FE_IP` | Doris FE 节点的 IP 地址或主机名 | `172.20.63.118` |
| `FE_QUERY_PORT` | FE MySQL 协议服务端口，对应 `fe.conf` 中的 `query_port` | `9030` |
| `USER` | 登录账户 | `root` |
| `PASSWORD` | 登录密码（默认 `root` 账户密码为空） | - |

> 如需自定义端口，请同步修改 FE 节点上 `fe.conf` 的 `query_port` 配置项并重启 FE。

## MySQL 9 客户端与大请求

4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，FE 默认对声明使用 `caching_sha2_password` 且上报 `_client_version` 主版本号至少为 9 的客户端执行完整认证。例如，符合条件的 `mysql` 和 `mysqldump` 9.x 无需加载旧的客户端认证插件。其他客户端默认仍切换到 `mysql_native_password`。若驱动的握手信息与预期不同，可检查各 FE 的 [mysql_caching_sha2_password_clients](../admin-manual/config/fe-config.md#mysql_caching_sha2_password_clients)。

从上述版本开始，FE 会按 [max_allowed_packet](../sql-manual/basic-element/session-variables.md#max_allowed_packet) 检查客户端发来的完整逻辑包，默认上限为 16 MiB。超限时 FE 返回错误 `1153 (08S01) Got a packet bigger than 'max_allowed_packet' bytes` 并断开连接。请重新连接并减少每次批量写入的行数，或改用 [Stream Load](../data-operate/import/import-way/stream-load-manual.md)。

Doris 4.1.6 和当前开发版本默认会校验从 `127.0.0.1` 登录的 `root` 和 `admin` 的密码。若本机脚本在升级后登录失败，请核对脚本使用的凭据和 FE 配置 [skip_localhost_auth_check](../admin-manual/config/fe-config.md#skip_localhost_auth_check)。4.1.5 和 4.2.0 的这项配置默认仍为 `true`。

4.2.0 中通过预处理语句分块上传长参数时，`COM_STMT_SEND_LONG_DATA` 按单个参数累计大小。超限错误在执行时返回，拆分同一参数的发送次数无法绕过上限。

## 连接示例

下面针对不同的 MySQL 客户端 / 语言驱动，给出最小化连接示例。可通过 Tab 切换查看：

<Tabs groupId="mysql-client">

<TabItem value="mysql-cli" label="MySQL CLI" default>

适用于命令行运维、临时查询及脚本化调用等场景。

### 1. 下载并解压 MySQL 客户端

从 [MySQL 官网](https://dev.mysql.com/downloads/mysql/) 下载 MySQL 客户端。Doris 兼容 **MySQL 5.7 及以上**版本的客户端。

解压后，可在 `bin/` 目录下找到 `mysql` 命令行工具。

### 2. 连接 Doris

执行以下命令连接 Doris：

```shell
mysql -h FE_IP -P FE_QUERY_PORT -u USER -p
```

回车后输入密码即可（`root` 账户默认无密码，直接回车）。

### 3. 验证登录

登录成功后，将显示如下信息：

```text
Welcome to the MySQL monitor.  Commands end with ; or \g.
Your MySQL connection id is 236
Server version: 5.7.99 Doris version doris-2.0.3-rc06-37d31a5

Type 'help;' or '\h' for help. Type '\c' to clear the current input statement.

mysql>
```

</TabItem>

<TabItem value="java" label="Java">

适用于 Java 应用程序集成 Doris 的场景。Doris 推荐使用 **MySQL JDBC Connector** 进行连接。

### 1. 引入 JDBC 驱动

在项目中引入 MySQL JDBC Connector 依赖（建议使用 MySQL 5.1.49 及以上版本）。

### 2. 编写连接代码

```java
String user = "user_name";
String password = "user_password";
String url = "jdbc:mysql://FE_IP:FE_QUERY_PORT/demo"
        + "?useUnicode=true"
        + "&characterEncoding=utf8"
        + "&useTimezone=true"
        + "&serverTimezone=Asia/Shanghai"
        + "&useSSL=false"
        + "&allowPublicKeyRetrieval=true";

try (Connection conn = DriverManager.getConnection(url, user, password);
     Statement stmt = conn.createStatement();
     ResultSet rs = stmt.executeQuery("show databases")) {

    ResultSetMetaData metaData = rs.getMetaData();
    int columnCount = metaData.getColumnCount();
    while (rs.next()) {
        for (int i = 1; i <= columnCount; i++) {
            System.out.println(rs.getObject(i));
        }
    }
} catch (SQLException e) {
    log.error("get JDBC connection exception.", e);
}
```

### 3. 常用 JDBC URL 参数

| 参数 | 含义 | 推荐值 / 示例 | 是否必需 |
| --- | --- | --- | --- |
| `useUnicode` | 是否使用 Unicode 字符集 | `true` | 否 |
| `characterEncoding` | 字符编码 | `utf8` | 否 |
| `useTimezone` | 是否启用时区转换 | `true` | 否 |
| `serverTimezone` | 服务器时区 | `Asia/Shanghai` | 否 |
| `useSSL` | 是否使用 SSL 连接 | `false` | 否 |
| `allowPublicKeyRetrieval` | 是否允许从服务器获取公钥（MySQL 8 驱动通常需要） | `true` | 否 |
| `sessionVariables` | 连接建立时初始化的会话变量 | `key1=val1,key2=val2` | 否 |

### 4. 初始化会话变量（可选）

如需在连接建立时初始化会话变量（Session Variables），可使用如下 URL 格式：

```text
jdbc:mysql://FE_IP:FE_QUERY_PORT/demo?sessionVariables=key1=val1,key2=val2
```

</TabItem>

<TabItem value="go" label="Go">

:::info 待补充
Go 语言通过 MySQL 驱动连接 Doris 的示例，将在后续版本中补充。
:::

</TabItem>

<TabItem value="rust" label="Rust">

:::info 待补充
Rust 语言通过 MySQL 驱动连接 Doris 的示例，将在后续版本中补充。
:::

</TabItem>

<TabItem value="python" label="Python">

:::info 待补充
Python 通过 MySQL 驱动连接 Doris 的示例，将在后续版本中补充。
:::

</TabItem>

<TabItem value="cpp" label="C++">

:::info 待补充
C++ 通过 MySQL Connector 连接 Doris 的示例，将在后续版本中补充。
:::

</TabItem>

</Tabs>
