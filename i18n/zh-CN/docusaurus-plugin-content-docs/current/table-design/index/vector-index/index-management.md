---
{
    "title": "ANN 索引管理",
    "language": "zh-CN",
    "description": "Apache Doris ANN 向量索引的创建、构建、查看与删除完整 SQL 操作指南，含 HNSW、IVF 与量化参数说明。",
    "keywords": [
        "ANN 索引",
        "向量索引管理",
        "HNSW",
        "IVF",
        "向量相似性搜索",
        "Doris 向量检索",
        "BUILD INDEX",
        "标量量化 SQ",
        "乘积量化 PQ"
    ]
}
---

<!--
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
-->

<!-- 知识类型: 操作步骤 + 配置参数 -->
<!-- 适用场景: 向量检索建表 / 索引运维 / 性能调优 -->

# ANN 索引管理

Apache Doris 的近似最近邻 (Approximate Nearest Neighbor，简称 ANN) 索引用于在高维向量列上进行高效的向量相似性搜索。从 Doris 4.x 开始，通用索引操作语法已经覆盖 ANN 索引。本文聚焦于 ANN 索引相关的 SQL 操作语法与参数说明。

## 快速导航

读者可根据使用场景跳转至对应章节：

| 场景                                  | 跳转章节                            |
| ------------------------------------- | ----------------------------------- |
| 第一次为向量列建索引                  | [创建 ANN 索引](#创建-ann-索引)     |
| 在已有数据上离线构建索引              | [构建 ANN 索引](#构建-ann-索引)     |
| 查看现有索引及其参数配置              | [查看 ANN 索引](#查看-ann-索引)     |
| 删除不再需要的索引                    | [删除 ANN 索引](#删除-ann-索引)     |
| 选择 HNSW / IVF / 量化器等具体算法    | [索引参数说明](#索引参数说明)       |

## 前置条件

在创建 ANN 索引之前，请确认：

-   向量列的数据类型为 `ARRAY<FLOAT> NOT NULL`。
-   已选择合适的度量类型：`l2_distance`（欧式距离）或 `inner_product`（内积）。
-   已根据数据规模与召回率/性能要求选定索引算法（HNSW、IVF 或 IVF On-Disk）。

## 空向量与 segment 索引 {#empty-vectors-and-segment-indexes}

自 4.2.1 版本起，可通过 BE 配置选择性地写入空数组。所有 BE 必须使用一致的配置；设置方法见 [BE 配置](../../../admin-manual/config/be-config.md)。

| BE 配置 | 类型 | 默认值 | 动态修改 | 作用 |
| --- | --- | --- | --- | --- |
| `enable_ann_index_empty_array` | bool | `false` | 支持 | 自 4.2.1 版本起支持。是否允许在 ANN 索引列写入 `[]`。空数组保留在数据行中，但不生成索引条目。 |
| `ann_index_build_min_segment_rows` | int64 | `0` | 支持 | 构建 segment ANN 索引所需的最少非空向量数，须为非负数。`0` 不增加额外门槛，算法自身的训练要求仍然生效。 |

非空向量必须满足 `dim` 且不包含 `NULL` 元素，列仍须声明为 `ARRAY<FLOAT> NOT NULL`。空数组支持不等于支持可空的 ANN 索引列。

每个 segment 独立决定是否生成物理索引：

- 有非空向量时，数量必须达到 `ann_index_build_min_segment_rows` 和算法最少训练样本数中的较大值，否则跳过该 segment 的索引构建。空数组不计入这个数量。
- 自 4.2.1 版本起，有数据行但全为空数组时，保存一个无需训练的空索引；ANN 搜索返回零个候选，不会仅因为索引为空而回退。对于 ANN TopN，这仅在 `LIMIT + OFFSET` 小于该 segment 的候选行数时成立。
- 没有数据行时，不保存索引。

跳过构建不会删除表中的索引定义或数据行。`SHOW INDEX` / `SHOW CREATE TABLE` 显示的是表级定义，不能证明每个 segment 都有物理索引。自 4.1.6 / 4.2.0 起，ANN TopN 查询在加载索引时若发现某个 segment 缺少物理 ANN 索引，可对该 segment 回退到暴力计算。加载索引时出现 I/O 错误、内存不足或索引损坏则直接报错。

启用空数组前，应先将所有 FE 和 BE 升级到 4.2.1 或更高版本。写入此类数据后，应保持配置开启，以支持 compaction、索引重建和 Group Commit WAL 回放；不支持降级到缺少稀疏 ANN 行号支持的旧版本。查询行为及 NULL 排序限制见[空向量与 NULL 距离](./overview.md#empty-vectors-and-null-distances)。

## 创建 ANN 索引

Doris 提供两种创建 ANN 索引的方式，可根据数据是否已经入库来选择：

| 方式                | 适用场景                              | 索引构建时机                    |
| ------------------- | ------------------------------------- | ------------------------------- |
| 建表时定义索引      | 表尚未创建，或需要随数据写入持续构建  | 数据加载时同步构建              |
| 单独创建并构建索引  | 表已存在并写入数据，需要补建索引      | 通过 `BUILD INDEX` 异步构建     |

### 方式一：建表时定义索引

在 `CREATE TABLE` 语句的列定义之后通过 `INDEX ... USING ANN` 直接声明 ANN 索引。索引会随数据加载同步构建。

```sql
CREATE TABLE [IF NOT EXISTS] <table_name> (
    <columns_definition>
    INDEX <index_name> (<vector_column>) USING ANN PROPERTIES (
        "<key>" = "<value>" [, ...]
    )
)
...
```

### 方式二：单独创建索引

对已经存在的表，可使用 `CREATE INDEX` 或 `ALTER TABLE ADD INDEX` 添加 ANN 索引，再通过 [BUILD INDEX](#构建-ann-索引) 在已有数据上完成构建。

```sql
CREATE INDEX [IF NOT EXISTS] <index_name>
             ON <table_name> (<column_name>)
             USING ANN
             PROPERTIES ("<key>" = "<value>" [, ...])
             [COMMENT '<index_comment>']

-- 或

ALTER TABLE <table_name> ADD INDEX <index_name>(<column_name>)
             USING ANN
             [PROPERTIES ("<key>" = "<value>" [, ...])]
             [COMMENT '<index_comment>']
```

## 索引参数说明

ANN 索引的行为由 `PROPERTIES` 中的属性决定，分为通用属性、索引算法特定属性和量化器特定属性三类。

### 通用属性

所有 ANN 索引都需要配置的基础属性：

| 属性          | 说明                                                                       | 默认值 |
| ------------- | -------------------------------------------------------------------------- | ------ |
| `index_type`  | ANN 索引类型，可选值：`ivf`、`ivf_on_disk`、`hnsw`                         | -      |
| `metric_type` | 度量类型，可选值：`l2_distance`（欧式距离）、`inner_product`（内积）       | -      |
| `dim`         | 向量列的维度                                                               | -      |
| `quantizer`   | 量化器类型，可选值：`flat`、`sq4`、`sq8`、`pq`                             | `flat` |

### 索引算法特定属性

#### IVF / IVF On-Disk

| 属性    | 说明                                                                                              | 默认值 |
| ------- | ------------------------------------------------------------------------------------------------- | ------ |
| `ivf_cluster_rows` | `ivf` 和 `ivf_on_disk` 每个 Segment 的每个列表的目标非空向量数（1 至 65536），不能与 `nlist` 同时设置。 | 未设置 `nlist` 时为 `384` |
| `nlist` | 可选，每个 Segment 固定的列表数，不能与 `ivf_cluster_rows` 同时设置。 | 自适应模式下不设置 |

#### HNSW

| 属性              | 说明                                                                       | 默认值 |
| ----------------- | -------------------------------------------------------------------------- | ------ |
| `max_degree`      | 每个节点的最大连接数，影响召回率与查询性能                                 | `32`   |
| `ef_construction` | 索引构建期间候选队列的大小。值越大图质量越高，但构建时间增加               | `40`   |

### 量化器特定属性

`quantizer` 用于压缩向量存储，不同量化器的差异如下：

| 量化器 | 含义                                                                                  | 额外参数                  |
| ------ | ------------------------------------------------------------------------------------- | ------------------------- |
| `flat` | 不进行量化，使用原始 32 位浮点数存储                                                  | 无                        |
| `sq4`  | 标量量化 (Scalar Quantization)，使用 4 位整数替代 32 位浮点数存储每个维度             | 无                        |
| `sq8`  | 标量量化 (Scalar Quantization)，使用 8 位整数替代 32 位浮点数存储每个维度             | 无                        |
| `pq`   | 乘积量化 (Product Quantization)，将向量切分为若干子向量后分别量化                     | 需指定 `pq_m`、`pq_nbits` |

#### 乘积量化 (PQ) 额外参数

| 属性        | 说明                                                                       |
| ----------- | -------------------------------------------------------------------------- |
| `pq_m`      | 子向量数量，向量维度 `dim` 必须能被 `pq_m` 整除                            |
| `pq_nbits`  | 表示每个子向量的比特数。在 faiss 中 `pq_nbits` 通常要求不超过 24           |

## 创建索引示例

下面给出常见组合的 SQL 示例，可作为模板复制使用。

### 建表时声明 HNSW 索引

```sql
CREATE TABLE tbl_ann (
    id int NOT NULL,
    embedding array<float> NOT NULL,
    INDEX ann_index (embedding) USING ANN PROPERTIES(
        "index_type"="hnsw",
        "metric_type"="l2_distance",
        "dim"="128"
    )
) ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### IVF 索引

```sql
CREATE INDEX ann_ivf_index ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024"
);
```

### HNSW 索引

```sql
CREATE INDEX ann_hnsw_index ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40"
);
```

### HNSW + SQ

```sql
CREATE INDEX ann_hnsw_sq ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40",
    "quantizer"="sq8"
);
```

### HNSW + PQ

```sql
CREATE INDEX ann_hnsw_pq ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40",
    "quantizer"="pq",
    "pq_m"="8",
    "pq_nbits"="8"
);
```

### IVF + SQ

```sql
CREATE INDEX ann_ivf_sq ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024",
    "quantizer"="sq8"
);
```

### IVF + PQ

```sql
CREATE INDEX ann_ivf_pq ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024",
    "quantizer"="pq",
    "pq_m"="8",
    "pq_nbits"="8"
);
```

## 构建 ANN 索引

对于通过 `CREATE INDEX` 或 `ALTER TABLE ADD INDEX` 单独创建的索引，需要使用 `BUILD INDEX` 在已有数据上构建。该操作是**异步**执行的。

### 触发构建

```sql
BUILD INDEX <index_name> ON <table_name> [PARTITION (<partition_name> [, ...])]
```

### 限制构建线程数 {#ann-build-threads}

自 4.1.6 / 4.2.0 起，可以在 `be.conf` 中设置 [ann_index_build_threads_per_task](../../../admin-manual/config/be-config.md#ann_index_build_threads_per_task)，控制单次 ANN 索引训练或添加向量时预留的 OpenMP 线程数。默认值为 `-1`，BE 首次检测到的可用 CPU 核数少于 32 时使用 1 个线程，否则使用 4 个。也可以指定正整数。并发构建影响查询时，可调低每次预留的线程数，并通过 `omp_threads_limit` 限制每台 BE 上所有并发构建共用的线程总数。

例如，在每台需要限制构建并发的 BE 上设置以下配置并重启 BE：

```ini
omp_threads_limit = 10
ann_index_build_threads_per_task = 4
```

两次调用可同时预留 8 个线程。剩余的 2 个线程不足以满足下一次调用，第三次调用需要等待。若单次预留数超过总上限，则按总上限预留。`omp_threads_limit` 默认为 `-1`，自动使用可用 CPU 核数的 80%（向下取整，至少 1 个）。

### 监控构建进度

通过 `SHOW BUILD INDEX` 查看索引构建任务的进度与状态：

```sql
-- 查看所有 BUILD INDEX 任务的进度（可指定数据库）
SHOW BUILD INDEX [FROM db_name];

-- 查看特定表的 BUILD INDEX 任务进度
SHOW BUILD INDEX WHERE TableName = "<table_name>";
```

输出包含 `JobId`、`TableName`、`State`（如 `FINISHED`、`RUNNING`）、`Progress` 等列。示例：

```sql
mysql> show build index where TableName = "sift_1M";
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| JobId         | TableName | PartitionName | AlterInvertedIndexes                                                                                                                                | CreateTime              | FinishTime              | TransactionId | State    | Msg  | Progress |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| 1764579876673 | sift_1M   | sift_1M       | [ADD INDEX idx_test_ann (`embedding`) USING ANN PROPERTIES("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024")],  | 2025-12-01 17:59:54.277 | 2025-12-01 17:59:56.987 | 82            | FINISHED |      | NULL     |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
1 row in set (0.00 sec)
```

### 取消构建

如需取消正在进行的索引构建任务：

```sql
CANCEL BUILD INDEX ON <table_name> [(<job_id> [, ...])]
```

## 查看 ANN 索引

可以通过 `SHOW INDEX` 或 `SHOW CREATE TABLE` 查看索引信息：

```sql
SHOW INDEX[ES] FROM [<db_name>.]<table_name> [FROM <db_name>]

-- 或

SHOW CREATE TABLE [<db_name>.]<table_name>
```

`SHOW INDEX` 的输出包含 `Table`、`Key_name`、`Index_type`（ANN 索引显示为 `ANN`）以及 `Properties`（包含索引完整配置）等列。示例：

```sql
mysql> SHOW INDEX FROM sift_1M;
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
| Table   | Non_unique | Key_name     | Seq_in_index | Column_name | Collation | Cardinality | Sub_part | Packed | Null | Index_type | Comment | Properties                                                                             |
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
| sift_1M |            | idx_test_ann |              | embedding   |           |             |          |        |      | ANN        |         | ("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024") |
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
1 row in set (0.01 sec)
```

## 删除 ANN 索引

使用 `DROP INDEX` 或 `ALTER TABLE DROP INDEX` 删除已有的 ANN 索引：

```sql
DROP INDEX [IF EXISTS] <index_name> ON [<db_name>.]<table_name>

-- 或

ALTER TABLE [<db_name>.]<table_name> DROP INDEX <index_name>
```
