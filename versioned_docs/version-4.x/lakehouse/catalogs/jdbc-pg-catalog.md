---
{
    "title": "PostgreSQL JDBC Catalog",
    "language": "en",
    "description": "Doris JDBC Catalog supports connecting to PostgreSQL databases via the standard JDBC interface."
}
---

Doris JDBC Catalog supports connecting to PostgreSQL databases via the standard JDBC interface. This document describes how to configure a PostgreSQL database connection.

For an overview of JDBC Catalog, please refer to: [JDBC Catalog Overview](./jdbc-catalog-overview.md)

## Usage Notes

To connect to a PostgreSQL database, you need

* PostgreSQL 11.x or higher

* JDBC driver for PostgreSQL database, which you can download the latest or specified version from [Maven Repository](https://mvnrepository.com/artifact/org.postgresql/postgresql). It is recommended to use PostgreSQL JDBC Driver version 42.5.x or above.

* Network connection between each FE and BE node of Doris and the PostgreSQL server, with the default port being 5432.

## Connecting to PostgreSQL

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

`jdbc_url` defines the connection information and parameters to be passed to the PostgreSQL JDBC driver. Supported URL parameters can be found in the [PostgreSQL JDBC Driver Documentation](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database).

### Connection Security

If you have configured TLS with a globally trusted certificate installed on the data source, you can enable TLS between the cluster and the data source by appending parameters to the JDBC connection string set in the jdbc\_url property.

For example, for version 42 of the PostgreSQL JDBC driver, enable TLS by adding the ssl=true parameter to the jdbc\_url configuration property:

```sql
"jdbc_url"="jdbc:postgresql://example.net:5432/database?ssl=true"
```

For more information on TLS configuration options, please refer to the [PostgreSQL JDBC Driver Documentation](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database).

## Hierarchical Mapping

When mapping PostgreSQL, a Database in Doris corresponds to a Schema under a specified database in PostgreSQL (as in the example `jdbc_url` parameter under `postgres`). A Table under a Database in Doris corresponds to Tables under that Schema in PostgreSQL. The mapping relationship is as follows:

| Doris    | PostgreSQL |
| -------- | ---------- |
| Catalog  | Database   |
| Database | Schema     |
| Table    | Table      |

## Column Type Mapping

| PostgreSQL Type                         | Doris Type             |                                                                 |
| --------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| boolean                                 | boolean                |                                                                 |
| smallint/int2                           | smallint               |                                                                 |
| integer/int4                            | int                    |                                                                 |
| bigint/int8                             | bigint                 |                                                                 |
| decimal/numeric                         | decimal(P, S) / string | Numeric without precision will be mapped to string type, and needs to be converted to decimal type for numerical calculations, and does not support write-back.    |
| real/float4                             | float                  |                                                                 |
| double                                  | double                 |                                                                 |
| smallserial                             | smallint               |                                                                 |
| serial                                  | int                    |                                                                 |
| bigserial                               | bigint                 |                                                                 |
| char(N)                                 | char(N)                |                                                                 |
| varchar/text                            | string                 |                                                                 |
| timestamp(S)              | datetime(S)            |                                                                 |
| timestamptz(S) | TIMESTAMPTZ(S) | Since 4.1.5, this type always maps to `TIMESTAMPTZ(S)`. The `enable.mapping.timestamp_tz` property is retained for compatibility; setting it to `false` no longer restores the `DATETIME` mapping. Precision is capped at 6, so higher precision is lost. Earlier versions allow the property to select the legacy mapping. |
| date                                    | date                   |                                                                 |
| json/jsonb                              | string                 | For better reading and computing performance balance, Doris maps JSON type to STRING type.                   |
| time                                    | string                 | Doris does not support time type, time type will be mapped to string.                          |
| interval                                | string                 |                                                                 |
| point/line/lseg/box/path/polygon/circle | string                 |                                                                 |
| cidr/inet/macaddr                       | string                 |                                                                 |
| uuid                                    | string                 |                                                                 |
| bit                                     | boolean / string       | Doris does not support bit type, bit type will be mapped to boolean when bit(1), otherwise mapped to string. |
| bytea | VARBINARY | Since 4.1.5, this type always maps to `VARBINARY`. The `enable.mapping.varbinary` property is retained for compatibility; setting it to `false` no longer restores the `STRING` mapping. Earlier versions allow the property to select the legacy mapping. |
| array                                   | array                  | Please refer to the following explanation regarding the mapping methods for array types. |
| other                                   | UNSUPPORTED            |                                                                 |

- Array Types

    In PostgreSQL, array types can be defined as follows:

    ```
    col1 text[]
    col2 int4[][]
    ```

    Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, Doris reads `pg_attribute.attndims` to determine the declared number of array dimensions. This works even if the table is empty or all values in the column are NULL. For example, `int4[][]` maps to `ARRAY<ARRAY<INT>>`. If the metadata does not provide a valid number of dimensions, as with `attndims = 0`, the column still maps to `UNSUPPORTED`.

    Doris 4.1.5 infers the number of dimensions from a non-NULL value. An array column can map to `UNSUPPORTED` if the table is empty or the column contains only NULLs.

## Appendix

### Time Zone Issues

Since Doris 4.1.5, PostgreSQL `timestamptz` maps to `TIMESTAMPTZ`, preserving the instant in time. Set the session variable `time_zone` to control the display time zone. A PostgreSQL `timestamp` without a time zone maps to `DATETIME`.
