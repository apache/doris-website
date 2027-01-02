---
{
    "title": "向量搜索",
    "sidebar_label": "概述",
    "language": "zh-CN",
    "description": "Apache Doris ANN 向量索引使用指南：建表、查询、量化、过滤、性能调优与 Cosine 相似度实现方案。",
    "keywords": [
        "向量搜索",
        "ANN 索引",
        "向量检索",
        "近似最近邻",
        "HNSW",
        "IVF",
        "向量量化",
        "RAG 检索",
        "Cosine 相似度",
        "Faiss",
        "Doris 向量数据库"
    ]
}
---

<!-- 知识类型: 能力概述 + 操作指南 + 配置参数 -->
<!-- 适用场景: RAG 检索 / 向量相似度搜索 / 多模态检索 / 性能调优 -->

Apache Doris 自 4.0 版本起原生支持 ANN（Approximate Nearest Neighbor，近似最近邻）向量搜索，基于 Faiss 实现 HNSW 与 IVF 索引，可在亿级向量数据上实现毫秒级 TopN 与范围检索。

## 适用场景

向量搜索是 RAG（Retrieval-Augmented Generation，检索增强生成）以及多模态检索的核心能力。其典型应用包括：

- **RAG 检索**：从大规模知识库中检索与用户查询最相关的 Top-K 文本片段，作为大模型生成的依据，缓解模型幻觉与知识时效性问题。
- **多模态检索**：将图片、语音、视频等数据编码为向量，用于语义相似度查询。例如医学问答中检索病例资料与文献，辅助生成诊断建议。
- **推荐系统**：基于范围搜索获取“相似但不重复”的候选内容，提升推荐多样性。
- **异常检测**：定位远离正常模式的数据点。

向量检索的本质是：将查询与文档统一编码为语义向量后，从大规模向量集合中找出与查询最相似的 K 个向量。

## 快速导航

| 场景 | 跳转章节 |
|------|----------|
| 了解如何创建向量索引 | [近似最近邻搜索](#近似最近邻搜索) |
| 实现 Cosine 余弦相似度检索 | [使用 Cosine 相似度](#使用-cosine-相似度) |
| 基于距离阈值进行过滤 | [近似范围搜索](#近似范围搜索) |
| 同时使用 TopN 与范围条件 | [组合搜索](#组合搜索) |
| 在 ANN 检索前先用其他列过滤 | [带过滤条件的 ANN 搜索](#带过滤条件的-ann-搜索) |
| 写入空向量并了解 NULL 排序 | [空向量与 NULL 距离](#empty-vectors-and-null-distances) |
| 调节查询行为参数 | [查询参数](#查询参数) |
| 节省内存与索引大小 | [向量量化](#向量量化) |
| 提升 QPS 与降低延迟 | [性能调优](#性能调优) |
| 使用 Python SDK 接入 | [Python SDK](#python-sdk) |
| 了解使用限制 | [使用限制](#使用限制) |

---

## 近似最近邻搜索

<!-- 知识类型: 操作步骤 + 配置参数 -->

Doris 不引入额外数据类型，向量以定长 `Array<Float>` 存储；针对距离检索提供基于 Faiss 的 ANN 索引类型。

### 建表示例

以常见的 [SIFT](http://corpus-texmex.irisa.fr/) 数据集为例：

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT "",
  INDEX ann_index (embedding) USING ANN PROPERTIES(
      "index_type"="hnsw",
      "metric_type"="l2_distance",
      "dim"="128",
      "quantizer"="flat"
  )
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);
```

各核心参数含义：

- `index_type`：索引算法，可选 `hnsw`（[Hierarchical Navigable Small World 算法](https://en.wikipedia.org/wiki/Hierarchical_navigable_small_world)）、`ivf`（倒排文件索引）或 `ivf_on_disk`（倒排列表落盘并通过缓存提供查询能力的 IVF）。
- `metric_type`：距离度量，`l2_distance` 表示使用 L2 距离作为距离函数。
- `dim`：向量维度，`128` 表示该列每条向量长度为 128。
- `quantizer`：编码方式，`flat` 表示按原始 float32 存储各维度。

### 完整索引参数

| 参数 | 是否必填 | 支持/可选值 | 默认值 | 说明 |
|------|----------|-------------|--------|------|
| `index_type` | 是 | `hnsw`、`ivf`、`ivf_on_disk` | （无） | 指定所使用的 ANN 索引算法。当前支持 HNSW、内存 IVF 和 IVF On-Disk。 |
| `metric_type` | 是 | `l2_distance`、`inner_product` | （无） | 指定向量相似度/距离度量方式。L2 为欧氏距离；`inner_product` 可用于余弦相似度场景，但需先对向量进行归一化。 |
| `dim` | 是 | 正整数 (> 0) | （无） | 指定向量维度，后续导入的所有向量维度必须与此一致，否则报错。 |
| `ivf_cluster_rows` | 否 | 1 至 65536 的整数 | 未设置 `nlist` 时为 `384` | `ivf` 和 `ivf_on_disk` 每个 Segment 的每个倒排列表的目标非空向量数，不能与 `nlist` 同时设置。 |
| `nlist` | 否 | 正整数 | 自适应模式下不设置 | `ivf` 和 `ivf_on_disk` 每个 Segment 固定的倒排列表数，不能与 `ivf_cluster_rows` 同时设置。 |
| `max_degree` | 否 | 正整数 | `32` | HNSW 图中单个节点的最大邻居数（M），影响索引内存与搜索性能。 |
| `ef_construction` | 否 | 正整数 | `40` | HNSW 构建阶段的候选队列大小（efConstruction），越大构图质量越好，但构建更慢。 |
| `quantizer` | 否 | `flat`、`sq8`、`sq4`、`pq` | `flat` | 向量编码/量化方式：`flat` 为原始存储；`sq8`/`sq4` 为标量量化（8/4 bit）；`pq` 为乘积量化。 |
| `pq_m` | `quantizer=pq` 时必填 | 正整数 | （无） | 将原始高维向量分割成多少个子向量（`dim` 必须能被 `pq_m` 整除）。 |
| `pq_nbits` | `quantizer=pq` 时必填 | 正整数 | （无） | 每个子向量量化的比特数，决定子空间码本大小（k = 2 ^ pq_nbits）。在 Faiss 中一般要求不大于 24。 |

### 数据导入

通过 S3 TVF 导入 SIFT 数据集：

```sql
INSERT INTO sift_1M
SELECT *
FROM S3(
  "uri" = "https://selectdb-customers-tools-bj.oss-cn-beijing.aliyuncs.com/sift_database.tsv",
  "format" = "csv");

select count(*) from sift_1M
--------------

+----------+
| count(*) |
+----------+
|  1000000 |
+----------+
```

### 查询示例

使用 `l2_distance_approximate` / `inner_product_approximate` 函数会触发 ANN 索引路径。

**调用规则：**

- 函数名必须与索引的 `metric_type` 完全匹配：
    - `metric_type=l2_distance` → 使用 `l2_distance_approximate`
    - `metric_type=inner_product` → 使用 `inner_product_approximate`
- 排序规则：
    - L2 距离使用升序（`ORDER BY dist ASC`，越小越近）
    - Inner Product 使用降序（`ORDER BY dist DESC`，越大越近）

```sql
SELECT id,
       l2_distance_approximate(
        embedding,
        [0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2]
       ) AS distance
FROM sift_1M
ORDER BY distance
LIMIT 10;
--------------

+--------+----------+
| id     | distance |
+--------+----------+
| 178811 | 210.1595 |
| 177646 | 217.0161 |
| 181997 | 218.5406 |
| 181605 | 219.2989 |
| 821938 | 221.7228 |
| 807785 | 226.7135 |
| 716433 | 227.3148 |
| 358802 | 230.7314 |
| 803100 | 230.9112 |
| 866737 | 231.6441 |
+--------+----------+
10 rows in set (0.02 sec)
```

要与精确结果对比，可使用 `l2_distance` / `inner_product`（不带 `_approximate` 后缀）。在该示例中，精确搜索耗时约 290 毫秒；使用 ANN 索引后，查询延迟从约 290 毫秒降至约 20 毫秒。

```
10 rows in set (0.29 sec)
```

### 执行机制

ANN 索引以 segment 为粒度构建。在分布式表中：

1. 每个 segment 返回其本地 TopN 结果。
2. TopN 算子在 tablet 与 segment 之间合并结果，得到全局 TopN。

---

## 使用 Cosine 相似度

<!-- 知识类型: 操作步骤 + 设计原理 -->
<!-- 适用场景: 语义相似度检索 / 推荐召回 -->

Doris 的 ANN 索引 `metric_type` 目前只支持 `l2_distance` 与 `inner_product`，**不直接支持 `cosine`**。当业务指标为余弦相似度时，可通过归一化将其等价转换为内积。

### 操作步骤

1. **写入前**：对向量做 L2 归一化（归一化到单位长度）。
2. **建索引时**：使用 `metric_type="inner_product"`。
3. **查询时**：使用 `inner_product_approximate(...)`，并按 `ORDER BY ... DESC` 排序。

示例：

```sql
CREATE INDEX idx_emb_cosine ON your_table (embedding) USING ANN PROPERTIES (
  "index_type"="hnsw",
  "metric_type"="inner_product",
  "dim"="768"
);
```

### 等价原理

- Cosine 相似度公式：`cos(x, y) = (x · y) / (||x|| ||y||)`
- 当向量已做 L2 归一化时（`||x|| = ||y|| = 1`）：`cos(x, y) = x · y`

因此，在单位向量空间里，最大化 cosine 相似度等价于最大化 inner product。如果不做归一化，inner product 与 cosine 不再等价。

---

## 近似范围搜索

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 推荐多样性召回 / 异常检测 -->

除 TopN 最近邻搜索外，向量检索还有一类常见查询：**基于距离阈值的范围搜索**。该查询不返回固定数量，而是找出所有与目标向量距离满足条件的数据点。

典型应用：

- 推荐系统中获取“接近但不完全相同”的内容，增加多样性。
- 异常检测中定位远离正常模式的数据点。

示例：查找与目标向量 L2 距离大于 300 的数据数量：

```sql
SELECT count(*)
FROM   sift_1M
WHERE  l2_distance_approximate(
        embedding,
        [0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2])
        > 300 
--------------

+----------+
| count(*) |
+----------+
|   999271 |
+----------+
1 row in set (0.19 sec)
```

范围搜索同样通过 ANN 索引加速：系统先快速筛选候选向量集合，再计算精确的近似距离，从而显著降低开销。**目前支持的范围条件**：`>`、`>=`、`<`、`<=`。

---

## 组合搜索

<!-- 知识类型: 操作步骤 + 执行原理 -->

组合搜索（Compound Search）指在同一条 SQL 中同时进行 ANN TopN 与 Range 条件过滤，返回满足范围约束的 TopN。

```sql
SELECT id,
       l2_distance_approximate(
        embedding, [0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2]) as dist
FROM sift_1M
WHERE l2_distance_approximate(
        embedding, [0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2])
        > 300
ORDER BY dist limit 10
--------------

+--------+----------+
| id     | dist     |
+--------+----------+
| 243590 |  300.005 |
| 549298 | 300.0317 |
| 429685 | 300.0533 |
| 690172 | 300.0916 |
| 123410 | 300.1333 |
| 232540 | 300.1649 |
| 547696 | 300.2066 |
| 855437 | 300.2782 |
| 589017 | 300.3048 |
| 930696 | 300.3381 |
+--------+----------+
10 rows in set (0.12 sec)
```

### 前过滤 vs 后过滤

| 策略 | 含义 | 优点 | 缺点 |
|------|------|------|------|
| 前过滤（Doris 采用） | 先做谓词过滤，再在剩余集合上取 TopN | 召回率高 | 速度相对较慢 |
| 后过滤 | 先做 TopN，再过滤 | 速度快 | 可能显著降低召回 |

在 Doris 中，组合搜索的两个阶段均可通过索引加速。但在某些场景（如第一阶段 Range 过滤率极高）双阶段同时使用索引可能导致召回下降。Doris 会根据谓词过滤率与索引类型综合决策，**自适应**判断是否对两阶段均使用索引。

---

## 带过滤条件的 ANN 搜索

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 多条件混合检索 / 全文+向量联合查询 -->

带过滤条件的 ANN 搜索指：在执行 ANN TopN 之前先应用其他谓词过滤，返回满足条件的 TopN。

下面用一个 8 维示例说明混合搜索流程：

```sql
CREATE TABLE ann_with_fulltext (
  id int NOT NULL,
  embedding array<float> NOT NULL,
  comment String NOT NULL,
  value int NULL,
  INDEX idx_comment(`comment`) USING INVERTED PROPERTIES("parser" = "english") COMMENT 'inverted index for comment',
  INDEX ann_embedding(`embedding`) USING ANN PROPERTIES("index_type"="hnsw","metric_type"="l2_distance","dim"="8")
) DUPLICATE KEY (`id`) 
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES("replication_num"="1");

INSERT INTO ann_with_fulltext VALUES
(1, [0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8], 'this is about music', 10),
(2, [0.2,0.1,0.5,0.3,0.9,0.4,0.7,0.1], 'sports news today',   20),
(3, [0.9,0.8,0.7,0.6,0.5,0.4,0.3,0.2], 'latest music trend',  30),
(4, [0.05,0.06,0.07,0.08,0.09,0.1,0.2,0.3], 'politics update',40)
```

假设用户输入查询向量 `[0.1,0.1,0.2,0.2,0.3,0.3,0.4,0.4]`，只在 `comment` 含 “music” 的文档中检索最相似的前 2 条：

```sql
SELECT id, comment,
       l2_distance_approximate(embedding, [0.1,0.1,0.2,0.2,0.3,0.3,0.4,0.4]) AS dist
FROM ann_with_fulltext
WHERE comment MATCH_ANY 'music'       -- 先用倒排索引过滤
ORDER BY dist ASC                     -- 在过滤后的结果集上做 ANN TopN
LIMIT 2;

+------+---------------------+----------+
| id   | comment             | dist     |
+------+---------------------+----------+
|    1 | this is about music | 0.663325 |
|    3 | latest music trend  | 1.280625 |
+------+---------------------+----------+
2 rows in set (0.04 sec)
```

:::tip 关键提示
带过滤条件的 ANN 搜索若希望利用向量索引加速 TopN，**必须确保涉及的过滤列具备倒排等二级索引**。
:::

---

## 查询参数

<!-- 知识类型: 配置参数 -->

除了在构建 HNSW 索引时可指定参数外，查询阶段也可通过会话变量调节行为：

| 会话变量 | 默认值 | 说明 |
|----------|--------|------|
| `hnsw_ef_search` | `32` | HNSW 索引的 EF 搜索参数。控制搜索阶段 candidates 队列的最大长度，越大精度越高、耗时越高。 |
| `hnsw_check_relative_distance` | `true` | 是否启用相对距离检查机制，以提升 HNSW 搜索的准确性。 |
| `hnsw_bounded_queue` | `true` | 是否使用有界优先队列以优化 HNSW 的搜索性能。 |

---

## 向量量化

<!-- 知识类型: 优化策略 + 配置参数 -->
<!-- 适用场景: 内存受限 / 超大规模向量集 -->

采用 FLAT 编码时，HNSW 索引（原始向量 + 图结构）可能占用大量内存。HNSW 必须**全量驻留内存**才能工作，因此在超大规模数据集上易成瓶颈。

Doris 提供两类量化方案：

| 量化方式 | 原理 | Doris 支持 |
|----------|------|-----------|
| 标量量化 SQ（Scalar Quantization） | 压缩 FLOAT32 单维数值，减少内存开销 | `sq8`（INT8）、`sq4`（INT4） |
| 乘积量化 PQ（Product Quantization） | 分解高维向量并分别量化子向量 | `pq` |

### 标量量化（SQ）示例

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT "",
  INDEX ann_index (embedding) USING ANN PROPERTIES(
      "index_type"="hnsw",
      "metric_type"="l2_distance",
      "dim"="128",
      "quantizer"="sq8"    -- 指定使用 INT8 进行量化
  )
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);
```

在 768 维的 Cohere-MEDIUM-1M 与 Cohere-LARGE-10M 数据集测试中，SQ8 可将索引大小压缩至 FLAT 的约 1/3。

### 量化效果对比

| 数据集 | 向量维度 | 存储/索引方案 | 总磁盘占用 | 数据部分 | 索引部分 | 备注 |
|--------|----------|---------------|------------|----------|----------|------|
| Cohere-MEDIUM-1M | 768D | Doris (FLAT) | 5.647 GB (2.533 + 3.114) | 2.533 GB | 3.114 GB | 1M 向量，原始 + HNSW FLAT 索引 |
| Cohere-MEDIUM-1M | 768D | Doris SQ INT8 | 3.501 GB (2.533 + 0.992) | 2.533 GB | 0.992 GB | INT8 对称量化 |
| Cohere-MEDIUM-1M | 768D | Doris PQ (pq_m=384, pq_nbits=8) | 3.149 GB (2.535 + 0.614) | 2.535 GB | 0.614 GB | 乘积量化 |
| Cohere-LARGE-10M | 768D | Doris (FLAT) | 56.472 GB (25.328 + 31.145) | 25.328 GB | 31.145 GB | 10M 向量 |
| Cohere-LARGE-10M | 768D | Doris SQ INT8 | 35.016 GB (25.329 + 9.687) | 25.329 GB | 9.687 GB | INT8 量化，索引显著减小 |

### 乘积量化（PQ）

Doris 也支持乘积量化，但使用 PQ 时需要提供额外参数：

- `pq_m`：表示将原始的高维向量分割成多少个子向量（向量维度 `dim` 必须能被 `pq_m` 整除）。
- `pq_nbits`：表示每个子向量量化的比特数，决定子空间码本的大小，在 Faiss 中一般要求不大于 24。

:::caution 注意
PQ 量化在训练阶段对训练数据量有要求：至少需要与每一个聚类中心数量一样多，即**训练点个数 n >= 2 ^ pq_nbits**。
:::

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT "",
  INDEX ann_index (embedding) USING ANN PROPERTIES(
      "index_type"="hnsw",
      "metric_type"="l2_distance",
      "dim"="128",
      "quantizer"="pq",    -- 指定使用 PQ 进行量化
      "pq_m"="2",          -- 使用 PQ 时需要指定，表示将高维向量分割成 pq_m 个低维子向量
      "pq_nbits"="2"       -- 使用 PQ 时需要指定，表示每个子空间码本的比特数
  )
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);
```

### 量化的代价

量化会带来额外构建开销：构建阶段需要大量距离计算，且每次计算需对量化值解码。以 128 维向量为例，随着行数增长构建时间上升，SQ 相比 FLAT 可能引入约 10 倍构建成本。

![ANN-SQ-BUILD_COSTS](/images/ann-index-quantization-build-time.jpg)

---

## 性能调优

<!-- 知识类型: 性能调优 -->
<!-- 适用场景: 高 QPS 低延迟需求 -->

向量搜索是典型的二级索引点查场景。若对 QPS 与延迟要求较高，可参考以下建议。**经调优，在 FE 32C 64GB + BE 32C 64GB 机器上，Doris 可达到 3000+ QPS（数据集：Cohere-MEDIUM-1M）。**

### 查询性能基准

| 并发 | 方案 | QPS | 平均延迟 (s) | P99 延迟 (s) | CPU 使用率 | 召回率 |
|------|------|------|---------------|--------------|------------|--------|
| 240 | Doris | 3340.4399 | 0.071368168 | 0.163399825 | 40% | 91.00% |
| 240 | Doris SQ INT8 | 3188.6359 | 0.074728852 | 0.160370195 | 40% | 88.26% |
| 240 | Doris SQ INT4 | 2818.2291 | 0.084663868 | 0.174826815 | 43% | 80.38% |
| 240 | Doris 暴力计算 | 3.6787 | 25.554878826 | 29.363227973 | 100% | 100.00% |
| 480 | Doris | 4155.7220 | 0.113387271 | 0.261086075 | 60% | 91.00% |
| 480 | Doris SQ INT8 | 3833.1130 | 0.123040214 | 0.276912867 | 50% | 88.26% |
| 480 | Doris SQ INT4 | 3431.0538 | 0.137636995 | 0.281631249 | 57% | 80.38% |
| 480 | Doris 暴力计算 | 3.6787 | 25.554878826 | 29.363227973 | 100% | 100.00% |

### 使用 Prepared Statement

常见 embedding 模型输出通常为 768 维或更高。若将该向量作为字面量直接写入 SQL，**解析耗时可能超过实际执行时间**，因此建议使用 Prepared Statement。当前 Doris 不支持通过 mysql client 直接执行相关命令，需要通过 JDBC 调用。

1. 在 jdbc url 里面开启服务端 prepared statement

    ```shell
    url = jdbc:mysql://127.0.0.1:9030/demo?useServerPrepStmts=true
    ```

2. 使用 prepared statement

    ```java
    // use `?` for placement holders, readStatement should be reused
    PreparedStatement readStatement = conn.prepareStatement("SELECT id, l2_distance_approximate(embedding, cast (? as ARRAY<FLOAT>)) AS distance
        FROM sift_1M
        ORDER BY distance
        LIMIT 10");
      
    ...
    
    readStatement.setString("[0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2]");
    
    ResultSet resultSet = readStatement.executeQuery();
    ```

### 减少 segment 数量

Doris 的 ANN 索引建立在 segment 上，segment 过多会引入额外开销。

- **建议**：带 ANN 索引的表，每个 tablet 下 segment 数不应超过 5 个。
- **方法**：调整 `be.conf` 中的 `write_buffer_size` 与 `vertical_compaction_max_segment_size`，增大单 segment 大小以减少数量；建议两者设置为 `10737418240`（10 GB）。

### 减少 rowset 数量

每次导入都会生成一个 rowset，过多 rowset 同样会增加调度开销。建议使用 **Stream Load** 或 **`INSERT INTO SELECT`** 做批量导入。

### ANN 索引常驻内存

当前 ANN 索引算法基于内存。若查询到的 segment 索引未驻留内存，会触发磁盘 I/O。为性能考虑建议常驻：在 `be.conf` 中设置：

```
enable_segment_cache_prune=false
```

### `parallel_pipeline_task_num = 1`

ANN TopN 查询返回行数很少，无需高并行度，建议：

```sql
SET parallel_pipeline_task_num = 1;
```

### `enable_profile = false`

若对延迟极其敏感，建议关闭 query profile：

```sql
SET enable_profile = false;
```

---

## Python SDK

<!-- 知识类型: 生态集成 -->

在 AI 时代，Python 已成为数据处理与智能应用开发的主流语言。为了让开发者更方便地在 Python 环境中使用 Doris 的向量搜索能力，社区贡献了 Python SDK：

- [doris_vector_search](https://github.com/uchenily/doris_vector_search)：针对向量距离检索做了性能优化，是目前性能较好的 Doris vector search Python SDK。

---

## 空向量与 NULL 距离 {#empty-vectors-and-null-distances}

空数组写入与 `NULL` 距离自 4.2.1 版本起支持。4.2.1 之前，ANN 索引列不接受空数组，输入数组为 `NULL` 时距离函数会报错。

### 写入空向量

默认情况下，ANN 索引列不接受空数组 `[]`。在所有 FE 和 BE 都升级到 4.2.1 或更高版本后，可在所有 BE 上设置 [`enable_ann_index_empty_array=true`](../../../admin-manual/config/be-config.md#enable_ann_index_empty_array)。此时 `[]` 保存在数据行中，但不生成 ANN 索引条目，适用于尚未生成 embedding 的记录。

索引列仍须为 `ARRAY<FLOAT> NOT NULL`，不能存储 SQL `NULL`。非空向量必须满足 `dim`，且不能包含 `NULL` 元素，例如 `[1, NULL, 3]` 仍是非法输入。`[0, 0, 0]` 是普通的非空向量，不是缺失向量。

写入空数组后，后续 compaction、索引重建以及 Group Commit WAL 回放仍需要开启此配置。关闭配置不会删除已存储的空数组，也不会改变已有索引的读取方式，但后续写入或重建可能失败。不支持将这些数据降级到不支持稀疏 ANN 行号的旧版本。配置及构建规则见 [ANN 索引管理](./index-management.md#empty-vectors-and-segment-indexes)。

### 距离计算与排序

`l1_distance`、`l2_distance`、`cosine_distance`、`cosine_similarity`、`inner_product` 的数组重载，以及两个 `*_approximate` 函数，在标量计算时将 `[]` 或整个 `NULL` 数组视为缺失向量，返回 `NULL`。这一规则不依赖写入配置；包含 `NULL` 元素的非空数组仍会报错。

- **ANN TopN 路径**：只在非空的已索引向量中搜索。即使指定 `NULLS FIRST` 或 `NULLS LAST`，也不会为了补入空向量行而改为暴力扫描；结果可能少于 `LIMIT`。只含空数组且已生成空索引的 segment，在 `LIMIT + OFFSET` 小于其候选行数时返回零个 ANN 候选。
- **标量或暴力扫描路径**：空向量产生的 `NULL` 距离仍按 SQL 的 `NULLS FIRST` / `NULLS LAST` 参与排序。查询向量本身为 `NULL` 或 `[]` 时也走此路径。需要对所有行计算距离并保留 SQL NULL 排序语义时，使用 `l2_distance` 或 `inner_product` 等精确函数。
- **混合路径的限制**：同一查询可在部分 segment 上使用 ANN，而在缺少物理索引等情况下对其他 segment 暴力扫描。后者的 `NULL` 距离可能进入最终结果，尤其在 `NULLS FIRST` 时。因此，不能依赖近似 TopN 在所有 segment 上统一排除空向量。建议显式指定 `NULLS LAST`，让非空距离优先参与 TopN 排序；它本身不会触发 ANN 回退，但也不会过滤 NULL 行。
- **范围查询**：空向量的距离为 `NULL`，不满足 `<`、`<=`、`>`、`>=` 距离比较条件；走 ANN 范围索引时，空向量也不属于候选集合。

表中声明了 ANN 索引，并不保证每个 segment 都已生成物理索引。非空向量不足可能跳过构建，查询该 segment 时回退；详见 [segment 索引构建规则](./index-management.md#empty-vectors-and-segment-indexes)。当 `LIMIT + OFFSET` 不小于某个 segment 的候选行数（即经其他过滤条件筛选后该 segment 中剩余的行数）时，该 segment 也会回退到逐行计算，其空向量行会以 `NULL` 距离参与排序。仅仅索引条目数少于数据行数，不会触发 TopN 回退。

### NULL 排序示例

`NULLS FIRST` / `NULLS LAST` 决定的是参与排序的行中 NULL 距离的位置，并不会把没有 ANN 索引条目的空向量行补入候选集合。

假设已有表 `vector_examples`，向量列 `embedding` 上声明了二维 L2 ANN 索引，允许写入空数组，数据分布如下。查询向量为 `[0, 0]`：

| segment | id | embedding | 逐行计算的 L2 距离 |
| --- | --- | --- | --- |
| A | 1 | `[1, 0]` | `1` |
| A | 2 | `[]` | `NULL` |
| A | 3 | `[3, 0]` | `3` |
| B | 4 | `[2, 0]` | `2` |
| B | 5 | `[]` | `NULL` |
| B | 6 | `[4, 0]` | `4` |

查询显式指定 `NULLS LAST`，优先返回非空距离：

```sql
SELECT id, l2_distance_approximate(embedding, [0, 0]) AS distance
FROM vector_examples
ORDER BY distance ASC NULLS LAST
LIMIT 2;
```

`LIMIT 2` 小于每个 segment 的 3 个候选行，因此每个 segment 都可以使用 ANN TopN。下面对比使用 `NULLS FIRST` 与 `NULLS LAST` 时的结果，具体行为取决于各 segment 实际使用的路径：

| 执行情况 | `NULLS FIRST` 的 id 顺序 | `NULLS LAST` 的 id 顺序 |
| --- | --- | --- |
| A、B 都走 ANN | `1, 4` | `1, 4` |
| A 走 ANN，B 因缺少物理索引而暴力扫描 | `5, 1` | `1, 4` |
| 全部逐行计算，例如将函数改为 `l2_distance` | `2` 和 `5`，顺序不定 | `1, 4` |

这个示例用于说明候选集合和 NULL 排序，假设 ANN 搜索召回了每个 segment 中的非空向量；不是通过插入这六行即可固定复现的执行计划。实际是否建索引、是否回退取决于构建门槛、查询条件等。两个 NULL 距离相等，未指定其他排序键时，`2` 和 `5` 的相对顺序不确定。

A、B 都走 ANN 时，即使使用 `NULLS FIRST`，也不会补入 `id=2` 和 `id=5`。混合路径下，`id=2` 不在 A 的 ANN 候选中，而 `id=5` 会从 B 的扫描结果进入排序：`NULLS FIRST` 把它排在最前，`NULLS LAST` 把它放到非空距离之后（本例中超出 `LIMIT 2`），但都不会将其过滤掉。如果改为 `LIMIT 3` 或 `LIMIT 2 OFFSET 1`，`LIMIT + OFFSET` 不再小于每个 segment 的 3 个候选行，两个 segment 都会改为逐行计算，`id=2` 和 `id=5` 也会参与排序。

### 推荐用法

对于希望优先返回有效向量并保留 ANN TopN 加速的查询，建议显式使用 `NULLS LAST`：L2 距离使用 `ORDER BY distance ASC NULLS LAST`，内积使用 `ORDER BY score DESC NULLS LAST`。它可以避免暴力扫描产生的 NULL 距离排在有效结果之前，本身不会阻止 ANN 索引的使用；其他索引使用条件仍需满足。

不要仅为了把 NULL 距离排在最后，就在 `WHERE` 中对距离表达式添加 `IS NOT NULL`。当前实现无法通过 ANN 索引完成这个过滤，它会成为需要逐行计算的剩余条件，阻止 ANN TopN 加速并回退到暴力计算。

`NULLS LAST` 不等价于过滤 NULL：如果非空候选不足以填满 `LIMIT`，暴力扫描路径产生的 NULL 距离行仍可能出现在结果末尾。只有业务要求严格排除这些行、并接受逐行计算开销时，才使用距离表达式的 `IS NOT NULL` 过滤。如果需要把所有行（包括空向量行）都纳入距离排序，则使用精确距离函数。

---

## 使用限制

<!-- 知识类型: 限制约束 + 故障排查 -->

使用 Doris 向量索引时，需要注意以下限制：

1. **数据类型限制**：ANN Index 对应的列必须是 `ARRAY<FLOAT> NOT NULL`。非空向量的长度必须等于索引属性 `dim`，且不能包含 `NULL` 元素。自 4.2.1 版本起，可通过 `enable_ann_index_empty_array=true` 允许写入空数组 `[]`，详见[空向量与 NULL 距离](#empty-vectors-and-null-distances)。

2. **表模型限制**：ANN Index 只能在 **DuplicateKey** 表模型，或开启了 Merge-on-Write（`enable_unique_key_merge_on_write = true`）的 **UniqueKey** 表模型上使用（UniqueKey 表的支持自 4.1.4 版本开始）。Merge-on-Read 的 UniqueKey 表以及 AggregateKey 表仍不支持，建索引时会报错：`ANN index can only be used in DUP_KEYS table or UNIQUE_KEYS table with merge-on-write enabled`。

3. **谓词列必须有二级索引**：Doris 使用前过滤语义（谓词计算在 AnnTopN 之前）。当 SQL 中的谓词涉及到的列**没有二级索引**时，为保证结果正确性，Doris 会回退到暴力计算。例如：

    ```sql
    SELECT id, l2_distance_approximate(embedding, [xxx]) AS distance
        FROM sift_1M
        WHERE round(id) > 100
        ORDER BY distance limit 10;
    ```

    虽然 `id` 是主键，但未在该列上构建倒排等可精确定位行号的二级索引，此类谓词在索引分析之后执行。为保证 ANN TopN 的前过滤语义，系统会回退为暴力计算。

4. **距离函数与 metric 类型必须匹配**：如果 SQL 中指定的距离函数与 DDL 中索引的 `metric_type` 不匹配，那么 Doris 无法通过 ANN 索引进行 TopN 计算（即使你使用的是 `l2_distance_approximate` / `inner_product_approximate`）。

5. **inner_product 必须使用 DESC 排序**：如果 `metric_type` 是 `inner_product`，那么只有 `ORDER BY inner_product_approximate() DESC LIMIT N`（**`DESC` 不能省略**）才能通过 ANN 索引加速。

6. **函数参数顺序**：`xxx_approximate()` 函数的第一个参数为 `ColumnArray`，第二个参数为 `CAST` 或 `ArrayLiteral` 时，才能触发索引分析；交换位置会回退暴力搜索。

---

## FAQ

### Q1：Doris 的 ANN 索引支持哪些距离度量？

目前支持 `l2_distance`（欧氏距离）和 `inner_product`（内积）。如需 Cosine 相似度，请参考[使用 Cosine 相似度](#使用-cosine-相似度)章节。

### Q2：为什么我的 ANN 查询没有走索引？

可能原因：

- 距离函数与 `metric_type` 不匹配。
- 使用 `inner_product` 时未使用 `ORDER BY ... DESC`。
- 函数参数顺序颠倒（`ColumnArray` 必须为第一个参数）。
- 涉及的过滤列缺少倒排等二级索引，触发了暴力计算回退。

### Q3：如何选择 HNSW、IVF、IVF On-Disk？

| 索引 | 内存占用 | 查询性能 | 适用场景 |
|------|----------|----------|----------|
| HNSW | 高（必须全量驻留内存） | 高 | 中小规模、低延迟要求高 |
| IVF | 中 | 中 | 大规模数据 |
| IVF On-Disk | 低（落盘 + 缓存） | 中 | 超大规模数据、内存受限 |

### Q4：内存不够用怎么办？

可以通过量化降低内存占用：

- 优先尝试 `sq8`（INT8 标量量化），通常可将索引压缩至原来的 1/3，召回率影响较小。
- 内存非常紧张时可使用 `sq4` 或 `pq`，但召回率会有一定下降。

### Q5：如何在向量检索中结合关键字过滤？

为过滤列建立倒排索引，再使用带 `WHERE` 子句的 ANN 查询。详见[带过滤条件的 ANN 搜索](#带过滤条件的-ann-搜索)。

### Q6：如何提升 QPS？

参考[性能调优](#性能调优)章节，重点：

- 使用 Prepared Statement 避免 SQL 解析开销。
- 减少 segment 与 rowset 数量。
- 设置 ANN 索引常驻内存。
- `parallel_pipeline_task_num = 1`。
- 关闭 query profile。


开发版本待实现的过滤后 PQ 距离计算模式见 [PQ On-Disk](./pq-on-disk.md)。该功能暂未发布。
