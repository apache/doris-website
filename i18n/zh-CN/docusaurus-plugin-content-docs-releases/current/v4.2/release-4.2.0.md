---
{
    "title": "Release 4.2.0",
    "language": "zh-CN",
    "description": "Apache Doris 4.2.0 版本发布说明"
}
---

Apache Doris 4.2 进一步增强了 AI 搜索、智能体可观测性、多模态湖仓和实时分析能力。本版本集成了 Lance 数据访问与检索功能，引入新的索引结构以降低智能体可观测性日志的存储成本、提升搜索效率，并通过增强 Variant 类型和引入纳秒时间戳类型，进一步兼容 Iceberg V3。

Doris 4.2 还支持 Paimon 写入与行级修改、Python 自定义函数、多模态向量化，以及更细粒度的缓存和计算组管理。用户可以在同一个 SQL 引擎中完成数据导入、处理、检索和分析。

## 混合搜索

### Lance 数据访问与向量检索

随着多模态数据量增长，许多用户开始将数据从专用向量数据库迁移到向量数据湖。大规模探索式分析除了需要向量检索，还要求降低存储成本，灵活支持即席查询。

向量数据湖将图像、视频、文本、向量及其业务元数据集中存放在湖中，有助于减少重复存储与同步，并按分析需求分配计算资源。Lance 是广泛使用的多模态数据湖方案，数据采集、标注、训练、评测和分析可以共用一份湖上数据。例如，自动驾驶团队可以先按城市、天气、采集时间和模型版本筛选样本，再查找与某个道路场景相似的视频片段，并关联标注和评测结果，衡量模型在不同场景下的表现。具身智能团队可以按机器人型号、任务类型和执行结果筛选轨迹，检索相似动作片段，分析失败任务的共性。这些即席查询需要灵活组合业务过滤、向量检索、关联和聚合。

Doris 引入 Lance Catalog，可直接查询 Lance 数据集。应用可以用 SQL 将湖上的多模态数据与 Doris 内表及其他外部数据源关联，为统一数据管理提供灵活的查询接口。当前支持读取和检索，暂不支持写入 Lance 数据。

在 AI 搜索方面，Doris 集成了以下 Lance 功能。

- **向量近邻检索**。使用 `vector_search()` 检索向量并返回 `_distance`，支持分布式执行、候选结果重排和过滤条件下推。
- **多向量检索**。数据行和查询均可包含多个子向量。结果按逻辑行返回前 K 项，适用于需要保留文档多个局部表示的检索场景。
- **距离范围检索**。单向量查询可指定左闭右开的距离区间。无法安全使用索引的组合会回退到精确扫描。多向量查询暂不支持距离边界。
- **过滤顺序**。可根据过滤选择性和召回率要求，用 `prefilter` 选择在检索前或检索后过滤。

SQL 示例

```sql
SELECT document_id, title, _distance
FROM vector_search(
    "table" = "lance_catalog.default.documents",
    "column" = "embedding",
    "query_vector" = "[0.1, 0.2, 0.3]",
    "top_k" = "10",
    "metric" = "l2"
)
ORDER BY _distance;
```

多家自动驾驶和具身智能企业已使用 Doris 和 Lance 管理向量数据湖中的多模态数据，通过 Doris 执行向量检索和即席分析，支持数据探索、样本筛选和模型评测。

参阅 [Lance Catalog 与向量检索](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/catalogs/lance-catalog/)。

除向量检索外，Doris 还支持在 Lance 数据上执行全文检索和历史版本检索，用户可按文本内容查找数据，也可针对特定版本复现或对比搜索结果。

文本检索和版本化数据访问支持以下功能。

- **全文检索**。使用 `full_text_search()` 检索 Lance 文本列并返回 `_score`，支持过滤、Top K 和分页。应用可以按需分别调用全文和向量检索接口，组织检索流程。
- **历史版本读取**。按版本、时间、标签或分支读取不同阶段的数据集，也支持由 REST Namespace 管理的版本。
- **历史快照检索**。向量和全文检索均可指定历史快照，用于复现特定数据集上的结果、比较版本或在实验分支上验证查询。
- **OSS 存储访问**。新增 OSS 支持，扩展了 Lance 数据的存储选择。
- **增强类型映射**。扩展 Arrow/Lance 类型映射，支持读取更多数据类型。
- **查看索引**。通过 `SHOW INDEX` 和 `lance_index_entries` 查看已有索引及其条目。

参阅 [Lance 全文检索](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/catalogs/lance-catalog/#全文检索)、[时间旅行](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/catalogs/lance-catalog/#time-travel)。

### BM25 相关性评分改进

全文检索现在按 Tablet 收集和共享 BM25 统计信息。一次查询中，同一 Tablet 的并行扫描任务使用该 Tablet 整个读取范围内的文档数、平均文档长度和各词项的文档频率。即使扫描任务的划分方式发生变化，相同文本的评分也能保持一致。

当扫描并发度改变或查询转到 CPU 核数不同的节点执行时，文档搜索、知识库检索和日志相关性排序可以使用一致的评分依据，减少并行扫描切分引起的排序波动。每个 Tablet 只收集一次统计信息，供其扫描任务复用。统计范围限于单个 Tablet，暂不涉及跨 Tablet 的全局统计归一化。

参阅 [BM25 相关性评分指南](https://doris.apache.org/zh-CN/docs/4.x/table-design/index/inverted-index/scoring/)。

### 多模态向量化与 AI 函数批处理

`EMBED` 新增图像、视频和音频输入支持。用户可以用 JSON 描述文件位置和内容类型，在 SQL 中调用相应模型生成向量。AI 函数支持批量请求，可降低逐行远程调用的开销。通过 `embed_max_batch_size` 可调整向量化批次大小。AI RESOURCE 还支持独立的向量化属性，便于为不同模型配置调用参数。

参阅 [EMBED](https://doris.apache.org/zh-CN/docs/4.x/sql-manual/sql-functions/ai-functions/distance-functions/embed/)、[AI 函数指南](https://doris.apache.org/zh-CN/docs/4.x/ai/ai-function-overview/)。

### 其他搜索增强

- **主键表 ANN 索引**。Unique Key Merge-on-Write 表支持 ANN 索引，可用主键模型维护持续更新的向量数据。暂不支持 Merge-on-Read 表。
- **自定义中文分词器**。可在[自定义倒排索引分析器](https://doris.apache.org/zh-CN/docs/4.x/table-design/index/inverted-index/custom-analyzer/)中使用 `ik_smart` 和 `ik_max_word`，满足不同的中文分词粒度需求。
- **Kuromoji 日文分词**。支持 `search`、`normal` 和 `extended` 三种模式，可按复合词中的词项或动词原形检索日文。例如，检索「住む」可以匹配「住んでいます」。该分词器默认关闭，使用前需在各 BE 开启 `enable_kuromoji_analyzer` 并确认词典完整。参阅 [Kuromoji 日文分词](https://doris.apache.org/zh-CN/docs/4.x/table-design/index/inverted-index/overview/#kuromoji)。

## 智能体可观测性

### 面向 S3 的原生索引结构 SNII

一次智能体请求通常涉及多轮模型推理、工具调用和知识检索，产生大量结构各异的调用链、提示词、响应和中间结果。这些记录需要长期保留以供评测和排查问题，排障时还要能快速检索历史分区。在 PB 级规模下，将数据和索引存放在 S3 有助于控制留存成本。要高效检索历史日志，需要减少冷读索引时的零散请求、串行等待和无效预取。基于在大模型和智能体企业管理 PB 级日志的实践，Doris 持续改进海量半结构化数据的低成本存储和高效检索。Doris 4.2 引入 S3 原生倒排索引格式 SNII，围绕对象存储重新组织索引布局和读取方式，使长期留存的大量历史调用链也可快速检索。

- **顺序写入与按需打开**。索引采用仅追加布局，将索引定位元数据与大体量倒排数据分开。文件尾部目录负责定位目标列或 Variant 子列的索引。查询按需读取词典和倒排列表，无需将整个索引载入内存。
- **预先确定读取范围**。通过采样词项索引和词典块目录定位目标词项。多个词项命中同一词典块时复用读取结果，命中不同块时批量读取，减少逐词串行查询的等待时间。
- **低频词倒排列表内联**。足够短的倒排列表直接保存在词典条目中，读取词典即可获得匹配文档信息，省去单独读取小倒排块的远程请求。冷启动打开索引和查询词典仍可能产生 I/O。
- **大列表分窗口按需读取**。前置目录记录各窗口的文档边界、编码长度和评分上界，便于定位候选文档的数据范围。文档 ID、词频和位置信息可分别读取。候选稀疏时只读取相关窗口，候选密集时连续读取更多窗口，兼顾读取量和请求数。
- **分阶段合并范围并发读取**。查询每个阶段先确定所需字节范围，合并相邻范围，再以受控并发度读取相互独立的范围。普通过滤读取文档与词频信息，评分查询按需读取归一化信息。短语查询可先确定候选文档，再读取其位置信息，减少无关位置数据的访问。
- **提前排除不存在的词项**。可常驻内存的小型 Block-Split Bloom Filter 用于排除不存在的精确词项。过滤器不适合常驻内存时回退到词典查找，避免仅为过滤而额外访问远端。

要使用 SNII，请在 `CREATE TABLE` 语句中显式设置以下表属性。

```sql
PROPERTIES (
    "inverted_index_storage_format" = "SNII"
)
```

该属性指定倒排索引的存储格式。仍需在相关列上使用 `USING INVERTED` 定义倒排索引。Doris 4.2 默认关闭 SNII，升级后已有表的倒排索引不会自动转换为 SNII。

在包含 700 亿条智能体日志的基准测试中，SNII 相比原索引结构最高加速 57.4 倍，短语查询和时间窗口内聚合的收益尤其明显。

| 测试场景 | V3 耗时（秒） | SNII 耗时（秒） | 加速比 |
| --- | ---: | ---: | ---: |
| 高频词 Top N | 10.364 | 1.618 | 6.4× |
| 全表检索匹配结果很少的固定 ID | 421.000 | 21.095 | 20.0× |
| 精确短语 Top N | 82.000 | 2.118 | 38.7× |
| URL 短语前缀 Top N | 184.000 | 5.612 | 32.8× |
| 1 小时窗口内检索固定 ID | 15.496 | 0.677 | 22.9× |
| 2 秒窗口内检索 URL 前缀 | 53.856 | 1.771 | 30.4× |
| 1 小时窗口内聚合 | 43.038 | 0.750 | 57.4× |
| 短语前缀 Top N | - | 41.230 | - |
| 含低频词的短语 Top N | - | 41.855 | - |
| 含中频词的短语 Top N | - | 70.000 | - |
| 全表时间序列聚合 | - | 135.000 | - |

另一项代表性基准测试采用冷查询，读取的数据不回写 File Cache，以比较远端 S3 的存储负载。远程 I/O 指标如下。

| 指标 | V3 | SNII | V3 / SNII 比值 |
| --- | ---: | ---: | ---: |
| 倒排索引远程 I/O 请求数 | 297,925 | 2,991 | 约 99.6× |
| 倒排索引远程读取量 | 1,163.77 MB | 318.68 MB | 约 3.65× |
| 累计 Searcher Open 耗时 | 6,127 秒 | 37.97 秒 | 约 161.4× |
| 查询总耗时 | 43.172 秒 | 2.195 秒 | 约 19.7× |

在该查询中，倒排索引远程读取请求数降至原来的约 1/99.6，远程读取量降至约 1/3.65，查询总耗时降至约 1/19.7。Searcher Open 统计的是累计耗时，不能直接与单次查询的实际总耗时相加。

### Gram 索引（Experimental）

使用 `SNII` 格式的字符串列可以通过 [Gram 索引](https://doris.apache.org/zh-CN/docs/4.x/table-design/index/inverted-index/gram-index/) 加速 `LIKE` 和 `REGEXP` 子串检索。查询先用模式中的固定片段筛选候选行，再用原始表达式检查匹配结果。该功能处于实验阶段，建议用实际日志样本比较索引体积、写入开销和查询延迟。

### 保留 VARIANT 键名中的点号

新建 OLAP 表可设置 `variant_escape_dots_in_keys=true`，区分 JSON 键名中的字面点号和嵌套层级。例如，对 `{"a.b":1,"a":{"b":2}}`，`v['a.b']` 返回 `1`，`v['a']['b']` 返回 `2`。滚动升级期间请保持该功能关闭。所有 FE、BE 及存算分离的 Meta Service 升级完成后，按[配置说明](https://doris.apache.org/zh-CN/docs/4.x/sql-manual/basic-element/sql-data-types/semi-structured/VARIANT/#keep-dotted-keys-distinct)先启用 `enable_variant_v2`，再启用 `enable_variant_escape_dots_in_keys`。

### 原生 UUID 类型

智能体日志中有大量 UUID 标识符，例如会话 ID 和调用链 ID。此前通常用 `STRING` 或 `VARCHAR` 保存这些标识符，一个标准 UUID 占 36 个字符。随着数据量增长，较宽的字符串键会占用更多存储、索引空间和中间计算内存，排序、哈希和关联也要处理更多字节。这些开销在高基数主键和大规模排序场景下尤为明显。

Doris 4.2 引入原生 `UUID` 类型，以固定的 16 字节、128 位表示业务标识符，使存储和计算更加紧凑。主要能力如下。

- **更紧凑的主键和排序键**。在 Duplicate Key、Unique Key 和 Aggregate Key 表模型中支持单列 UUID 键和组合键，也支持 MOW Cluster Key，减少以长字符串存储 UUID 的开销。
- **原生比较和哈希**。支持等值与范围比较、`ORDER BY` / Top N、`JOIN`、`GROUP BY` 和 `COUNT DISTINCT`。比较采用无符号 128 位顺序，保留标准 UUID 文本的排序语义。
- **索引和数据分布**。支持 Short Key 索引、Zone Map、Bloom Filter、非分词倒排索引和 HASH 分桶，UUID 字段可直接用于查找、裁剪和数据分布。
- **生成与转换**。支持 UUID v4 和 v7 生成、版本识别和文本转换。输入可使用带连字符的标准文本或紧凑的十六进制格式，输出采用规范的小写格式。兼容已有的返回字符串的 `UUID()` 函数。

基准测试将原生 UUID 与表示相同逻辑标识符的规范小写 `VARCHAR(36)` 进行比较，每张目标表包含 5 亿个随机 UUID。

| 测试场景 | VARCHAR(36) 耗时（秒） | UUID 耗时（秒） | 加速比 |
| --- | ---: | ---: | ---: |
| `COUNT DISTINCT` | 146.502 | 54.022 | 2.71× |
| 命中记录的 UUID 等值查询 | 1.580 | 0.452 | 3.50× |
| 5 亿行基表与 100 万行维表的哈希关联 | 3.790 | 3.048 | 1.24× |
| 按 UUID 和行 ID 排序取前 100 行 | 0.118 | 0.053 | 2.21× |

存储方面，`SHOW DATA` 显示普通 DUP 表的大小从 19.394 GB 降至 7.792 GB，约减少 59.8%。以 UUID 为 MOW 主键的样例表从 30.035 GB 降至 16.088 GB，约减少 46.4%。这些数据衡量的是对应布局下的整表大小，不能用于推算单独的主键索引压缩率。

另一项测试用单条语句向带 MOW Cluster Key 的表中写入 5 亿行，每种类型重复测试三次。UUID 和 VARCHAR 的耗时中位数分别为 130.402 秒和 188.706 秒，UUID 约减少 30.9%。

## 湖仓一体

### 增强 Iceberg V3 兼容性

在已有 Iceberg V3 支持的基础上，Doris 可读取 Iceberg Parquet Variant 数据，并向 Iceberg V3 写入 Variant 数据，覆盖顶层和嵌套 Variant 列。用户可在 Doris 中读取和处理这些半结构化值，再写回 Iceberg V3 表，将日志、事件和 AI 数据纳入湖仓处理流程。

#### 删除向量读取优化

Doris 进一步优化了 Iceberg V3 删除向量的读取和缓存复用。解码后的删除向量保留 Roaring 压缩位图形式，减少展开为逐行位置列表的内存开销。不同扫描路径可以直接使用位图，或仅展开当前行组需要的删除位置。配合查询内缓存复用和底层 File Cache，减少重复解码和远程读取，提升含删除标记的湖表查询效率。

#### Variant 类型增强

Doris 4.2 进一步扩展 Variant 类型的分析能力，支持与 Iceberg、Paimon 等开放湖格式互操作。除了按路径读取，半结构化数据还可直接参与关联、分组、排序和窗口计算。用户可用熟悉的 SQL 分析 JSON 文档及其字段，减少针对不同查询预先展开字段或转换类型的工作。

主要增强如下。

- **JOIN**。使用 Variant 值作为等值关联键，将日志和事件中的业务标识符与其他数据关联。支持 NULL 安全的等值关联。
- **GROUP BY**。直接按 Variant 值或提取的字段分组，例如按用户、事件类型或模型标识统计请求量，减少分组前的显式类型转换。
- **ORDER BY 和 Top N**。可直接对 Variant 值排序，并结合 `LIMIT` 获取半结构化字段的前 N 项结果。
- **DISTINCT 和集合运算**。支持 `DISTINCT`、`COUNT(DISTINCT ...)` 以及 `UNION DISTINCT`、`INTERSECT` 和 `EXCEPT` 等去重集合运算，便于统计不同值或比较数据集。
- **窗口计算**。可使用 Variant 值进行窗口分区和排序，计算同一业务键内的行号、排名等结果。

Variant 值的等值比较和哈希采用一致的语义。仅字段顺序不同的对象视为相同。支持 `=`、`!=` 和 `<=>` 运算符。对 Variant 根值执行 `>`、`<` 等大小比较时，仍需先转换为具体类型。

#### TIMESTAMP_NS 纳秒时间戳类型

高精度事件、分布式调用链和设备采样可能在同一微秒内产生多条记录。4.2 引入 `TIMESTAMP_NS`，小数秒固定为 9 位，以有符号 64 位整数表示从 Unix 纪元起的纳秒数。已有的 `DATETIME`/`DATETIMEV2` 沿用最多 6 位小数秒的语义。

湖仓读取将 Iceberg V3 中不带时区的 `timestamp_ns` 映射为 `TIMESTAMP_NS`，写入时将 Doris 纳秒时间戳写回对应类型，嵌套字段也能保留纳秒精度。使用 Iceberg 纳秒时间戳需要格式版本 3 和 File Scanner V2。

该类型支持类型转换、时间函数、存储与索引、分区裁剪、聚合和关联，也支持 `ASOF JOIN` 等需要高精度时间对齐的操作。可表示的时间范围约为 1677 年至 2262 年，适合该范围内需要纳秒精度的时间数据。

```sql
SELECT CAST('2026-10-15 12:34:56.123456789' AS TIMESTAMP_NS);
```

参阅 [Iceberg Catalog](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/catalogs/iceberg-catalog/)。

#### Iceberg Schema 与元数据管理增强

Iceberg 支持修改嵌套字段的 Schema，包括结构体中的字段、数组元素内的结构体字段和 Map 值中的结构体字段。Iceberg V3 进一步区分两种默认值，旧文件缺少字段时使用 `initial-default`，写入时省略字段则使用 `write-default`，以保持 Schema 演进过程中的读写语义。

新增 `rewrite_manifests` 过程，用于重组 Iceberg 的 Manifest 元数据。Iceberg 和 Paimon 外表均可通过 `ALTER TABLE ... SET (...)` 修改原生表属性。

参阅 [Iceberg Catalog](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/catalogs/iceberg-catalog/)。

### GCP IAM 访问 Google Cloud Storage

访问 Google Cloud Storage 时，可使用应用默认凭据（ADC）、Compute Engine 实例身份或模拟服务账号，无需在 SQL 中填写 HMAC 密钥。读取公开对象时可显式选择 `ANONYMOUS`，Storage Vault 不支持匿名访问。参阅 [GCP IAM 配置与示例](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/storages/gcs/#gcp-iam)。

### Paimon 写入与行级数据维护

Paimon 新增 Variant 读写支持，便于在 Doris 和开放湖格式之间传递半结构化值。

读取 Paimon 高精度时间戳时，将 `timestamp(7)`、`timestamp(8)` 和 `timestamp(9)` 映射为 `TIMESTAMP_NS`，避免截断到微秒精度。Doris 的 `TIMESTAMP_NS` 写入 Paimon 时使用 `timestamp(9)`。

在原有 Paimon 读取和库表管理能力的基础上，本版本新增 `INSERT INTO`、`INSERT OVERWRITE` 和 Schema 演进支持。用户可将 Doris SQL 结果直接写入 Paimon，执行分区覆盖、增删字段等维护操作。写入支持多种主键合并引擎和分桶模式，按各自语义处理数据。

Paimon 主键表还支持 `UPDATE`、`DELETE` 和 `MERGE INTO`，可合并增量数据、修正数据和删除记录。可用操作取决于 Paimon 合并引擎和表选项。仅追加表不支持这些行级 DML 操作，`UPDATE` 不能修改主键列。

```sql
MERGE INTO paimon_catalog.db.target t
USING source_updates s
ON t.id = s.id
WHEN MATCHED THEN UPDATE SET value = s.value
WHEN NOT MATCHED THEN INSERT (id, value) VALUES (s.id, s.value);
```

参阅 [Paimon Catalog](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/catalogs/paimon-catalog/)。

### Parquet 读取优化

引入 File Scanner V2，改进湖上查询的解码、过滤和延迟物化。

- **根据过滤结果延迟读取**。分阶段处理复杂的剩余谓词，仅为上一阶段保留的行读取后续列，并将列初始化推迟到实际需要页数据时。
- **向量化解码与字典过滤**。优化定长数据解码、NULL 展开、数值和字符串字典过滤，以及 Runtime Filter 命中稀疏时的读取路径。
- **更细粒度的裁剪与切分**。支持组合 Page Index 裁剪，BE 端按 Parquet 行组细化切分，提升扫描并行度并改善任务分配。

### 外表并行写入与元数据管理

外表写入引入感知分区和分桶的数据分发框架。Iceberg 按实际分区变换分发数据，支持提高热点分区的写入并发度。对于固定哈希分桶的 Paimon 表，每个分区与桶的组合分配给单个写入器，兼顾并行度与写入语义。动态分桶等不适合并发路由的场景沿用安全的执行路径。

外部元数据缓存支持[按内存用量管理](https://doris.apache.org/zh-CN/docs/4.x/lakehouse/external-meta-cache-memory-management/)。对于支持大小估算的缓存，可在全局、Catalog 或缓存项级别设置上限，覆盖 Hive 分区、Iceberg 表、快照和 Manifest，以及 Paimon 快照等。这能避免仅按条目数量限制时，单个大对象占用过多 FE 堆内存。

其他湖仓增强还包括 Hive 静态分区覆盖写入、通过 Hive Metastore 批量访问分区，以及集成阿里云 OSS Tables REST Catalog。

## 存算分离

### 跨计算组读取缓存与表级预热

新增[跨计算组 Peer Cache 读取路由](https://doris.apache.org/zh-CN/docs/4.x/compute-storage-decoupled/file-cache/file-cache-peer-read/)，并使用 bRPC IOBuf 附件减少 Peer Cache 数据传输过程中的复制。多个计算组访问相同数据时可复用其他计算组的缓存，减少对对象存储的重复访问。

事件驱动的预热支持表级粒度，可通过 `ON TABLES` 指定 `INCLUDE`、`EXCLUDE` 和通配符规则，也支持异步物化视图。用户可仅预热核心查询表，减少向目标计算组缓存写入无关数据。

### File Cache 写入与缓存策略

开启 File Cache 异步写入后，普通远程读取完成后可由后台线程将缓存落盘，减少查询线程等待本地写入的时间。该功能默认关闭。显式预热和下载操作仍采用同步完成语义。

缓存策略支持更细粒度的控制，可选择仅缓存索引、远程扫描量超过阈值后停止填充缓存，以及在 Top N 延迟物化读取时跳过缓存写入。在同时运行交互式查询和大范围扫描的集群中，这些策略有助于保护缓存中的热点数据。

参阅 [File Cache 管理](https://doris.apache.org/zh-CN/docs/4.x/compute-storage-decoupled/file-cache/file-cache/)。

### 大规模元数据内存优化

对于包含大量 Tablet 和多个计算组的部署，Doris 进一步减少 `CloudReplica` 和路由索引中的重复对象，复用标识符，并及时释放已完成调度任务的辅助数据。

一项专项测试使用的生产元数据镜像包含 4,197,906 个副本和 62,708,955 条路由记录。共享路由标识符后，强制 GC 后的存活对象堆内存占用从约 15.31 GB 降至 8.54 GB，减少 44.2%。该结果来自特定镜像上的单项优化，各集群实际收益会有所不同。

### MetaService 限流和计算组分配

新增 MetaService 系统级限流、FE 和 BE 到 MetaService 的 RPC 限流，以及试运行观测功能。运维人员可在实际限制请求前观察影响，控制元数据访问峰值压力。

Streaming Job、Routine Load 和异步物化视图可显式指定 `compute_group`，使导入和后台刷新任务使用按业务负载分配的计算资源。

### 单个 Rowset 内的分组 Compaction

在存算分离模式下，一个 Rowset 可能包含大量 Segment。4.2 支持将 Segment 分组进行 Compaction，读取时利用组内数据互不重叠的特性，减轻一次处理大量 Segment 的内存压力。

## 其他增强

### Python UDF、UDAF 和 UDTF

新增 Python 标量函数、聚合函数和表函数。用户可在 SQL 查询与 ETL 流程中引入 Python 逻辑，进行数据清洗、特征计算、自定义聚合及单行展开为多行等处理。

函数实现支持内联代码和模块化组织，也可查询 Python 环境与包信息，便于管理运行时依赖。

参阅 [Python 自定义函数](https://doris.apache.org/zh-CN/docs/4.x/query-data/udf/python-user-defined-function/)。

### OceanBase CDC 与增量同步增强

在 MySQL 和 PostgreSQL 实时同步的基础上，新增 MySQL 兼容模式下的 OceanBase CDC 数据源，支持初始全量导入和多种增量起始位置，扩展业务数据库到 Doris 的实时分析链路。

MySQL 和 PostgreSQL CDC 增强了 Schema 变更处理、起始位置配置和 SSL 支持。快照阶段优化异步切分和多表间的分片调度。增量阶段复用 CDC 读取器并保持 BE 执行亲和性，减少周期性重建连接和定位日志位置的开销。

同步作业还支持按作业查看延迟、进度和错误，便于发现源端积压、跟踪快照进度和诊断故障。

MySQL、PostgreSQL 和 OceanBase 自动建表同步支持[动态调整同步表](https://doris.apache.org/zh-CN/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-overview/#change-include-tables)。作业提交增量位点后，暂停作业，通过 `ALTER JOB` 提交完整的 `include_tables` 名单，再恢复作业。新增表先补快照，保留表沿用已提交的位点，移除表不会删除目标端已有数据。

参阅 [OceanBase CDC](https://doris.apache.org/zh-CN/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-oceanbase-database/)、[MySQL CDC](https://doris.apache.org/zh-CN/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-mysql-database/)、[PostgreSQL CDC](https://doris.apache.org/zh-CN/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-postgresql-database/)。

### S3 流式导入

S3 流式导入提供三种明确的文件发现模式。默认的 `ORDERED_LIST` 按对象键顺序增量扫描。`ONE_TIME` 导入匹配的存量文件后结束。`NOTIFICATION` 通过 AWS S3 的 `ObjectCreated` 事件和专用 SQS 队列发现新对象。

通知模式可以发现键值排在当前游标之前的新对象，在导入事务提交后确认消息。该模式还提供队列中近似的消息积压量和最近一次提交对应的源事件时间。它仅消费队列通知，不回补历史对象。导入完成前，对象内容必须保持不变。

参阅 [S3 事件通知导入](https://doris.apache.org/zh-CN/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-s3-notification/)、[S3 一次性导入](https://doris.apache.org/zh-CN/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-s3-one-time/)。

### 写入优化

MemTable 支持自适应调整写缓冲区大小，在内存允许时减少小 Segment 的生成。存算分离模式下，随机分桶表的导入支持自适应路由，S3 写入路径改进了背压控制，以平衡导入吞吐量和资源占用。

Stream Load 新增 ZSTD 压缩支持。Stream Load 和 Routine Load 均可使用内部自定义的 `ENCRYPTKEY` 定义执行 `AES_ENCRYPT`。

### 点查内存优化

点查减少了查询上下文的重复传输，并缩小了短路查询上下文中的预留块池，降低宽表和高连接数场景下的缓存占用。

在一个约有 80 列、8,000 个客户端连接的生产点查负载中，单个 BE 的 `LookupConnectionCache` 内存占用从约 10 GB 降至 1.8 GB。该结果仅适用于这一负载和缓存组件，BE 整体内存降幅需另行衡量。

### 更细粒度的资源管理与可观测性

[Workload Policy](https://doris.apache.org/zh-CN/docs/4.x/sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY/) 支持按用户名匹配，并根据远端扫描字节数触发查询终止，便于管理大范围对象存储扫描。[SQL Block Rule](https://doris.apache.org/zh-CN/docs/4.x/admin-manual/workload-management/sql-blocking/) 新增分区过滤要求，可限制缺少分区谓词的查询。

Compaction 新增任务跟踪系统表和 HTTP API，以及[用于表级 FULL Compaction 和 Tablet 级 Compaction 的 SQL 命令](https://doris.apache.org/zh-CN/docs/4.x/sql-manual/sql-statements/table-and-view/data-and-status-management/COMPACT-TABLE/)，方便运维人员发起、查看和排查 Compaction 任务。

[INDEX_DISK_USAGE](https://doris.apache.org/zh-CN/docs/4.x/sql-manual/sql-functions/table-valued-functions/index-disk-usage/) 表值函数可按 Tablet、Rowset 或 Segment 查看倒排索引和 ANN 索引的磁盘占用。**大表请谨慎使用**。该函数会读取索引文件元数据，建议先用 `partitions` 限定少量分区，仅在需要分析 SNII 位置数据时开启 `position_detail`。

新增的 [`information_schema.extensions`](https://doris.apache.org/zh-CN/docs/4.x/admin-manual/system-tables/information_schema/extensions/) 展示当前 FE 加载的引擎扩展及其版本。审计日志新增 `queue_time_ms`，同时增强了查询执行进度、Routine Load 单任务指标和版本标签，便于区分排队、执行和后台任务的资源消耗。

### 强制开启查询审计

在每台 FE 的 `fe.conf` 中设置 `query_audit_always_on = true` 并重启各 FE，可[强制开启 MySQL 查询审计](https://doris.apache.org/zh-CN/docs/4.x/admin-manual/audit-plugin/#强制开启查询审计)。该配置默认关闭，开启后无法在运行时关闭查询审计。

### 客户端兼容性

改进 MySQL 9 客户端和 Connector/J 的兼容性。Arrow Flight SQL 为预处理查询新增单行标量参数绑定，支持重复执行和 NULL 参数。需要转发至 Master FE 的查询暂不支持此类绑定参数。
