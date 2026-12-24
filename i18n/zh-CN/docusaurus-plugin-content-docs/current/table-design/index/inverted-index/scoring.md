---
{
    "title": "相关性打分",
    "language": "zh-CN",
    "description": "Doris 全文检索通过 BM25 算法为查询结果计算相关性得分，结合词频、逆文档频率与记录长度进行加权排序，帮助用户优先返回最相关内容。"
}
---

<!-- 知识类型: 功能特性 / 查询用法 -->
<!-- 适用场景: 全文检索结果排序 / 搜索相关性优化 -->

在执行全文检索类查询（如 `MATCH_ANY`、`MATCH_ALL`、`MATCH_PHRASE` 等）时，往往需要按"匹配程度"对结果进行排序，从而优先返回最相关的记录。Doris 提供了 **相关性打分（Relevance Scoring）** 能力：每一行都会根据查询条件计算一个数值化的得分，分数越高表示相关性越强。

当前 Doris 使用 **BM25（Best Matching 25）** 算法作为相关性打分的默认实现。

**典型使用场景：**

- 搜索引擎类应用：根据关键词返回最相关的文档列表
- 日志分析：按相关性排序，快速定位与关键词最匹配的日志
- 内容推荐：基于文本相似度筛选优先内容
- 知识库检索：按问题相关度返回候选答案

## 快速上手

使用有建库、建表、导入和查询权限的账号创建示例表。下文所有查询均使用这张表。

```sql
CREATE DATABASE IF NOT EXISTS score_filter_example;
USE score_filter_example;

CREATE TABLE score_filter_demo (
    id BIGINT,
    content TEXT,
    INDEX idx_content (content) USING INVERTED
        PROPERTIES("parser" = "english", "support_phrase" = "true")
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO score_filter_demo VALUES
(1, 'Full text search engine test demo'),
(2, 'Database performance analysis'),
(3, 'Search engine examples');
```

在查询列表中调用 `score()`，按得分降序取前 10 条记录。

```sql
SELECT id, content, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
ORDER BY relevance DESC
LIMIT 10;
```

示例数据中只有 `id = 1` 和 `id = 3` 命中。第 1 条记录匹配三个词项，得分高于仅匹配 `search` 的第 3 条记录。

## 启用条件

调用 `score()` 的查询必须直接读取一张 OLAP 表，并在同一层 `WHERE` 中包含 `MATCH`、`MATCH_*` 或 `SEARCH` 检索条件。该层不支持 JOIN、子查询或 LATERAL VIEW。使用 VARIANT 值索引执行的 `MATCH` 不支持 `score()`。需要关联其他表时，先在单表子查询中计算得分，再使用子查询的结果进行关联。

Doris 4.0.x 和 4.1.0～4.1.5 需要使用上面的 Top-N 写法，在查询列表中返回 `score()`，仅按得分别名排序并指定 `LIMIT`。4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，按查询位置区分以下情况。

| 使用位置 | 要求 |
| --- | --- |
| 最外层单表查询 | 可以只在 `WHERE` 中过滤得分，也可以直接返回每行得分。也可以在窗口函数或 `ORDER BY` 中使用得分。无需按得分排序或限制返回行数 |
| 含 `GROUP BY`、聚合函数或 `DISTINCT` 的查询 | 只能在 `WHERE` 中按最低得分过滤，再分组、聚合或去重 |
| 子查询、视图、CTE 或集合运算的分支 | 在调用 `score()` 的这一层仍须指定 `LIMIT`，并且只按 `score()` 或其直接别名排序。相关子查询不支持 `score()` |

在调用 `score()` 的查询中，`HAVING` 和 `QUALIFY` 不能直接或通过别名引用 `score()`、`MATCH` 或 `SEARCH`。

### 按相关性得分过滤

从 Doris 4.0.4 开始，可以直接在 `WHERE` 中按最低得分过滤。以下 Top-N 写法适用于 Doris 4.0.4 及后续版本：

```sql
SELECT *, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
  AND score() > 5
ORDER BY relevance DESC
LIMIT 10;
```

此查询按得分从高到低返回最多 10 条得分大于 5 的匹配记录；没有匹配记录达到阈值时，返回空结果。得分取决于查询和数据集，5 只是示例阈值。

在 `WHERE` 中只允许一个最低得分条件，使用 `score() > <threshold>` 或 `score() >= <threshold>`，以顶层 `AND` 和检索条件连接。阈值使用数值常量，不能引用表中的列。不支持得分上限、等值、多个得分条件或嵌套在 `OR` 中的得分条件。

#### 开发版本中不带 Top-N 的过滤

在当前开发版本中，最外层单表 `SELECT` 可以省略 `ORDER BY` 和 `LIMIT`，直接按得分过滤：

```sql
SELECT id, content, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
  AND score() > 5;
```

此查询返回全部得分大于 5 的匹配记录，不限定顺序和返回条数。位于子查询、视图、CTE 或集合运算中的打分 `SELECT` 仍需在自身内部按得分排序并设置 `LIMIT`。

自 4.1.6 / 4.2.0 起，要统计所有超过阈值的记录，可以直接聚合，无需先选出前 N 条。在上面的示例表中，只有 `id = 1` 和 `id = 3` 命中 `search`，且得分均大于 0。

```sql
SELECT COUNT(*) AS hits
FROM score_filter_demo
WHERE content MATCH 'search' AND score() > 0;
```

```text
+------+
| hits |
+------+
|    2 |
+------+
```

#### Doris 4.0.0～4.0.3 的兼容写法

Doris 4.0.0～4.0.3 不允许在 `WHERE` 中使用 `score()`。在这些版本中，请先在子查询中获取数量受限的打分候选结果，并将 `MATCH_*` 条件、按得分别名的 `ORDER BY` 和 `LIMIT` 都放在该子查询内，再在外层查询中按别名过滤：

```sql
SELECT a.*
FROM (
    SELECT *, score() AS relevance
    FROM score_filter_demo
    WHERE content MATCH_ANY 'text search test'
    ORDER BY relevance DESC
    LIMIT 1000
) AS a
WHERE a.relevance > 5
ORDER BY a.relevance DESC
LIMIT 10;
```

此查询从得分最高的 1000 条候选记录中返回最多 10 条得分大于 5 的记录；候选记录均未达到阈值时，返回空结果。应按应用需求选择候选数量；该写法过滤的是候选结果集，而不是返回全部得分超过阈值的匹配记录。

在 Doris 4.0.0～4.0.3 中，请保留内层 `LIMIT`：缺少它时，子查询不再具备所需的 Top-N 结构，优化器可能将外层得分条件移入计算得分的查询。仅在外层设置 `ORDER BY` 和 `LIMIT` 不能替代内层 Top-N 操作。

### 支持的索引类型

| 索引类型         | 是否支持打分 | 说明                       |
| ---------------- | ------------ | -------------------------- |
| 分词型倒排索引   | 支持         | 可计算 BM25 相关性得分     |
| 非分词型字符串倒排索引 | 4.1.6 / 4.2.0 起支持 | `MATCH` 和 `SEARCH` 将整个值作为一个词项，词频和文档长度按 1 计算。普通等值条件只过滤，不计分 |
| 数值型 BKD 索引 | 不支持 | 数值条件只过滤，不计分 |

### 支持的查询类型

- `MATCH`、`MATCH_ANY`
- `MATCH_ALL`
- `MATCH_PHRASE`
- `MATCH_PHRASE_PREFIX`
- `MATCH_REGEXP`
- `SEARCH`

自 4.1.6 / 4.2.0 起，每个命中的 `MATCH_REGEXP` 条件以及 `SEARCH` 中的正则表达式、通配符或前缀匹配子句各贡献固定分值 `1`。同一个模式在一行中匹配多个词项时只计一次。组合查询中，未命中的布尔分支不计分。

## BM25 算法说明

BM25 是一种基于概率模型的文本相关性算法。它综合考虑 **词频（TF）**、**逆文档频率（IDF）** 与 **记录长度** 三个因子，对匹配结果进行加权计算。相比传统 TF-IDF 模型，BM25 具有更好的鲁棒性与可调性，能够有效平衡长文本与短文本之间的得分差异。

### 核心公式

```text
score = IDF × (tf × (k1 + 1)) / (tf + k1 × (1 - b + b × |d| / avgdl))
```

公式中各变量的含义：

| 变量      | 含义                                   |
| --------- | -------------------------------------- |
| `tf`      | 查询词在当前行中的出现次数             |
| `IDF`     | 逆文档频率，衡量词的稀有程度           |
| `\|d\|`   | 当前行的长度（分词后的词元数）         |
| `avgdl`   | 当前 Tablet 读取范围内参与统计的行的平均长度                   |
| `k1`、`b` | 算法调节参数                           |

### 参数说明

| 参数    | 默认值 | 说明                       |
| ------- | ------ | -------------------------- |
| `k1`    | 1.2    | 控制词频对得分的影响程度   |
| `b`     | 0.75   | 控制记录长度归一化的强度   |
| `boost` | 1.0    | 查询级别的权重因子         |

### 辅助统计量

```text
IDF   = log(1 + (N - n + 0.5) / (n + 0.5))
avgdl = total_terms / total_rows
```

其中：

- `N`：当前 Tablet 读取范围内参与统计的总行数
- `n`：其中包含该查询词的行数

普通词项查询的 BM25 得分为匹配词项得分之和。正则表达式和通配符的固定分值规则见[支持的查询类型](#支持的查询类型)。

### 记录长度与 `norms` 属性

`norms` 索引属性和 `inverted_index_skip_norms_for_variant` BE 配置项自 Doris 4.1.5 起支持。

`|d|` 来自 norms，默认每个索引字段每行占 1 字节，包括该字段没有值的行。分词索引默认写入 norms（`"norms" = "true"`），非分词索引不写。仅用于过滤的索引可设置 `"norms" = "false"` 节省空间：

```sql
INDEX idx_content(content) USING INVERTED PROPERTIES("parser" = "english", "norms" = "false")
```

VARIANT 子路径继承索引的 `norms` 属性，默认空间开销为 `行数 × 路径数` 字节。BE 配置项 [`inverted_index_skip_norms_for_variant`](../../../admin-manual/config/be-config.md#inverted_index_skip_norms_for_variant) 默认值为 `false`，可动态修改。此配置不影响普通列索引。

- 在 4.1.5 中，BE 配置设为 `true` 会覆盖显式的 `"norms" = "true"`。
- 自 4.1.6 / 4.2.0 起，显式索引属性优先。未指定 `norms` 时才采用 BE 配置。例如，可以将该配置设为 `true` 以节省空间，再为需要 BM25 排序的路径单独设置 `"norms" = "true"`。

关闭 norms 不影响 `MATCH_*` 过滤，但在分词索引上执行 BM25 打分时，读到任一缺少 norms 的段就会报错。这些设置影响新写入的段。修改配置或索引元数据不会补齐已有段缺失的 norms；对整个集合评分前，需要重建或重写受影响的索引。修改设置前，应将所有 BE 升级到支持目标优先级的版本。

### 并行扫描时的统计范围

4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，同一 Tablet 的并行扫描任务共享本次读取范围的文档数、平均文档长度和各词项的文档频率。调整扫描并发度时，拆分任务本身不再改变这些统计值。统计范围仍限于单个 Tablet，跨 Tablet 的分数没有经过全表归一化。

自 4.1.6 / 4.2.0 起，Merge-on-Write 表只统计可见行。升级后若相关性排序变化，请在相同数据快照上重新检查原有 `score()` 阈值。

## 结果解读

理解打分结果有助于更准确地使用相关性排序：

| 特征       | 说明                                                       |
| ---------- | ---------------------------------------------------------- |
| 得分范围   | 非负数，无固定上限；通常仅比较相对大小，不关注绝对数值       |
| 多词查询   | 普通词项查询累加各匹配词项的 BM25 得分                   |
| 长度影响   | 在包含相同词项的前提下，较短的记录得分略高                 |
| 无匹配词项 | 若查询词未在表中出现，对应得分为 0                         |

## 常见问题

**Q1：为什么我的查询没有返回打分？**

请依次确认：

1. 需要输出得分时，是否在 `SELECT` 查询列表中调用了 `score()`
2. 同一个 `SELECT` 是否读取一张内表，并在 `WHERE` 中包含 `MATCH_*` 或 `SEARCH` 条件
3. 打分 `SELECT` 位于子查询、视图、CTE 或集合运算中时，是否在自身内部按得分排序并设置 `LIMIT`
4. 当前版本是否支持该索引类型，分词索引是否已写入 BM25 所需的 norms

**Q2：BM25 与 TF-IDF 有什么区别？**

BM25 在 TF-IDF 的基础上引入了 **词频饱和** 与 **长度归一化** 两个改进，使长短文本间的得分更加均衡，鲁棒性更好。

**Q3：得分可以跨查询比较吗？**

不建议。BM25 得分依赖具体查询词及表中数据的分布，不同查询之间的绝对值不具备可比性，**仅在同一查询的结果集内比较相对大小**。
