---
{
    "title": "PostgreSQL JDBC Catalog",
    "language": "zh-CN",
    "description": "Doris JDBC Catalog 支持通过标准 JDBC 接口连接 PostgreSQL 数据库。本文档介绍如何配置 PostgreSQL 数据库连接。"
}
---

Doris JDBC Catalog 支持通过标准 JDBC 接口连接 PostgreSQL 数据库。本文档介绍如何配置 PostgreSQL 数据库连接。

关于 JDBC Catalog 概述，请参阅：[ JDBC Catalog 概述](./jdbc-catalog-overview.md)

## 使用须知

要连接到 PostgreSQL 数据库，您需要

* PostgreSQL 11.x 或更高版本

* PostgreSQL 数据库的 JDBC 驱动程序，您可以从 [Maven 仓库](https://mvnrepository.com/artifact/org.postgresql/postgresql)下载最新或指定版本的 PostgreSQL JDBC 驱动程序。推荐使用 PostgreSQL JDBC Driver 42.5.x 及以上版本。

* Doris 每个 FE 和 BE 节点和 PostgreSQL 服务器之间的网络连接，默认端口为 5432。

## 连接 PostgreSQL

```sql
CREATE CATALOG postgresql_catalog PROPERTIES (
    'type' = 'jdbc',
    'user' = 'username',
    'password' = 'pwd',
    'jdbc_url' = 'jdbc:postgresql://host:5432/postgres',
    'driver_url' = 'postgresql-42.5.6.jar',
    'driver_class' = 'org.postgresql.Driver'
);
```

`jdbc_url` 定义要传递给 PostgreSQL JDBC 驱动程序的连接信息和参数。支持的 URL 的参数可在 [PostgreSQL JDBC 驱动程序文档](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database) 中找到。

### 连接安全

如果您使用数据源上安装的全局信任证书配置了 TLS，则可以通过将参数附加到在 jdbc\_url 属性中设置的 JDBC 连接字符串来启用集群和数据源之间的 TLS。

例如，对于版本 42 的 PostgreSQL JDBC 驱动程序，通过将 ssl=true 参数添加到 jdbc\_url 配置属性中启用 TLS：

```sql
"jdbc_url"="jdbc:postgresql://example.net:5432/database?ssl=true"
```

有关 TLS 配置选项的更多信息，请参阅 [PostgreSQL JDBC 驱动程序文档](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database)。

## 层级映射

映射 PostgreSQL 时，Doris 的一个 Database 对应于 PostgreSQL 中指定 database 下的一个 Schema（如示例中 `jdbc_url` 参数中 `postgres` 下的 schemas）。而 Doris 的 Database 下的 Table 则对应于 PostgreSQL 中，该 Schema 下的 Tables。即映射关系如下：

| Doris    | PostgreSQL |
| -------- | ---------- |
| Catalog  | Database   |
| Database | Schema     |
| Table    | Table      |

## 列类型映射

| PostgreSQL Type                         | Doris Type             |                                                                 |
| --------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| boolean                                 | boolean                |                                                                 |
| smallint/int2                           | smallint               |                                                                 |
| integer/int4                            | int                    |                                                                 |
| bigint/int8                             | bigint                 |                                                                 |
| decimal/numeric                         | decimal(P, S) / string | 无精度 numeric 会被映射为 string 类型，进行数值计算时需要先转换为 decimal 类型，且不支持回写。    |
| real/float4                             | float                  |                                                                 |
| double                                  | double                 |                                                                 |
| smallserial                             | smallint               |                                                                 |
| serial                                  | int                    |                                                                 |
| bigserial                               | bigint                 |                                                                 |
| char(N)                                 | char(N)                |                                                                 |
| varchar/text                            | string                 |                                                                 |
| timestamp(S)              | datetime(S)            |                                                                 |
|timestamptz(S)| TIMESTAMPTZ(S) | 自 4.1.5 版本起固定映射为 `TIMESTAMPTZ(S)`，`enable.mapping.timestamp_tz` 仅作为兼容标记，设为 `false` 不再恢复 `DATETIME` 映射。精度最高为 6，超过的部分会丢失。4.1.5 之前可通过该属性选择旧映射。 |
| date                                    | date                   |                                                                 |
| json/jsonb                              | string                 | 为了更好的读取与计算性能均衡，Doris 会将 JSON 类型映射为 STRING 类型。                   |
| time                                    | string                 | Doris 不支持 time 类型，time 类型会被映射为 string。                          |
| interval                                | string                 |                                                                 |
| point/line/lseg/box/path/polygon/circle | string                 |                                                                 |
| cidr/inet/macaddr                       | string                 |                                                                 |
| uuid                                    | string                 |                                                                 |
| bit                                     | boolean / string       | Doris 不支持 bit 类型，bit 类型会在 bit(1) 时被映射为 boolean，其他情况下映射为 string。 |
| bytea | VARBINARY | 自 4.1.5 版本起固定映射为 `VARBINARY`，`enable.mapping.varbinary` 仅作为兼容标记，设为 `false` 不再恢复 `STRING` 映射。4.1.5 之前可通过该属性选择旧映射。 |
| array                                   | array                  | 关于数组类型的映射方式，请参阅下方说明。 |
| other                                   | UNSUPPORTED            |                                                                 |

- 数组类型

    PostgreSQL 中可以通过如下方式定义数组类型：

    ```
    col1 text[]
    col2 int4[][]
    ```

    自 4.1.6 / 4.2.0 起，Doris 读取 PostgreSQL 系统表 `pg_attribute` 中的 `attndims` 获取声明的维度。即使表为空或整列均为 NULL，也能按声明映射数组。例如，`int4[][]` 映射为 `ARRAY<ARRAY<INT>>`。如果元数据没有提供有效维度（如 `attndims = 0`），该列仍映射为 `UNSUPPORTED`。

    4.1.5 需要根据列中的非空数据推断数组维度，空表或全为 NULL 的列可能被映射为 `UNSUPPORTED`。

## 附录

### 时区问题

自 4.1.5 起，PostgreSQL 的 `timestamptz` 映射为 Doris 的 `TIMESTAMPTZ`，保留时间点语义。请通过会话变量 `time_zone` 设置显示时区。无时区的 `timestamp` 映射为 `DATETIME`。
