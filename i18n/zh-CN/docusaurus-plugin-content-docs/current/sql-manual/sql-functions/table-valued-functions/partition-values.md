---
{
    "title": "PARTITION_VALUES",
    "language": "zh-CN",
    "description": "表函数，生成分区值临时表，可以查看某个 TABLE 的分区值列表。"
}
---

## 描述

表函数，生成分区值临时表，可以查看某个 TABLE 的分区值列表。

该函数用于 FROM 子句中，支持 Hive 表。自 5.0.0 版本起，也支持 Paimon 表，包括通过 [Hive Catalog](../../../lakehouse/catalogs/hive-catalog.mdx#paimon-tables) 访问的 Paimon 表。

## 使用说明

- 支持以下类型的分区列：BOOLEAN、TINYINT、SMALLINT、INT、BIGINT、FLOAT、DOUBLE、CHAR、VARCHAR、STRING、DATE、DATETIME。自 5.0.0 版本起，如果查询在 SELECT 列表或过滤条件中引用了其他类型的分区列（如 DECIMAL），会在规划阶段报错，`EXPLAIN` 同样报错。只查询支持类型的分区列，即可正常返回结果。
- 对于 Paimon 表，返回的分区来自本次查询所用的表快照，与同一查询中扫描该表看到的数据一致。其他引擎或其他 Catalog 新提交的分区，要等快照缓存过期或执行 `REFRESH TABLE` 后才能查到。使用 REST 元数据服务的 Paimon Catalog 除外：其分区列表以 REST 服务返回的结果为准，可能与查询所用的快照不一致。
- 如果在查询规划之后、读取分区值之前，分区列的类型或可空性发生了变化（例如表被删除后重建），或者规划时选定的 Paimon 快照已经失效，查询会报错并提示重试。重新执行查询，即可按新的表结构规划。所有 FE 和 BE 节点都升级到 5.0.0 或更高版本后，这项检查才会完整生效。

常见报错如下：

| 报错信息 | 原因 | 处理方式 |
| --- | --- | --- |
| `partition_values() does not support partition column '<catalog>.<database>.<table>.<column>' of type <type>` | 查询引用了不支持类型的分区列 | 只查询支持类型的分区列 |
| `Partition column '<column>' changed in <catalog>.<database>.<table>: expected <planned_type>, found <current_type>. Retry the query.` | 规划之后，分区列的类型或可空性发生了变化。报错中的类型带有可空性，例如 `int NULL` | 重新执行查询 |
| `Paimon partition_values() snapshot changed; retry the query` | 规划时选定的 Paimon 快照已不再对应原来的元数据，例如表被重建，或快照已过期清理 | 重新执行查询 |

## 语法

```sql
PARTITION_VALUES(
    "catalog"="<catalog>",
    "database"="<database>",
    "table"="<table>"
)
```

## 必填参数 (Required Parameters)
| 字段               | 描述                                       |
|------------------|------------------------------------------|
| `<catalog>`  | 指定需要查询的集群 catalog 名。                     |
| `<database>` | 指定需要查询的集群数据库名。                           |
| `<table>`    | 指定需要查询的集群表名。                             |

## 返回值

要查的表有几个分区字段，该表就有几列

## 示例

### 查询 Hive 表的分区值

hive3 CATALOG 下 multi_catalog 的 text_partitioned_columns 的建表语句如下：

```sql
CREATE TABLE `text_partitioned_columns`(
  `t_timestamp` timestamp)
PARTITIONED BY (
 `t_int` int,
 `t_float` float,
 `t_string` string)
```

数据如下：

```text
mysql> select * from text_partitioned_columns;
+----------------------------+-------+---------+----------+
| t_timestamp                | t_int | t_float | t_string |
+----------------------------+-------+---------+----------+
| 2023-01-01 00:00:00.000000 |  NULL |     0.1 | test1    |
| 2023-01-02 00:00:00.000000 |  NULL |     0.2 | test2    |
| 2023-01-03 00:00:00.000000 |   100 |     0.3 | test3    |
+----------------------------+-------+---------+----------+
```

查看 hive3 CATALOG 下 multi_catalog 的 text_partitioned_columns 的分区值列表

```sql
select * from partition_values("catalog"="hive3", "database" = "multi_catalog","table" = "text_partitioned_columns");
```
```text
+-------+---------+----------+
| t_int | t_float | t_string |
+-------+---------+----------+
|   100 |     0.3 | test3    |
|  NULL |     0.2 | test2    |
|  NULL |     0.1 | test1    |
+-------+---------+----------+
```

### 查询 Paimon 表的分区值

以下 Paimon 表通过 Hive Catalog `hive_ctl` 创建，其中分区列 `amount` 的类型为 DECIMAL，不在支持的类型范围内：

```sql
CREATE TABLE hive_ctl.hive_db.amounts (
    id INT,
    region STRING,
    amount DECIMAL(10, 2)
) ENGINE=paimon
PARTITION BY (region, amount) ()
PROPERTIES ('file.format' = 'parquet');

INSERT INTO hive_ctl.hive_db.amounts VALUES (1, 'east', 1.25), (2, 'west', 2.50);
```

只查询 `region` 列，可以正常返回：

```sql
select region from partition_values("catalog" = "hive_ctl", "database" = "hive_db", "table" = "amounts") order by region;
```

```text
+--------+
| region |
+--------+
| east   |
| west   |
+--------+
```

查询全部列时引用了 `amount` 列，规划阶段报错：

```sql
select * from partition_values("catalog" = "hive_ctl", "database" = "hive_db", "table" = "amounts");
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = partition_values() does not support partition column 'hive_ctl.hive_db.amounts.amount' of type decimalv3(10,2)
```
