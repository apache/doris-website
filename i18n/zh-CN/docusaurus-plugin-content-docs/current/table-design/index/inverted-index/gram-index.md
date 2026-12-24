---
{
    "title": "Gram 索引（Experimental）",
    "language": "zh-CN",
    "description": "在 SNII 倒排索引上使用 Gram 加速 LIKE 和 REGEXP 子串检索，说明配置、适用场景、验证方式和限制。"
}
---

:::caution Experimental

Gram 索引自 4.2.0 起提供，处于实验阶段。仅支持采用 `SNII` 格式的标量 `CHAR`、`VARCHAR` 和 `STRING` 列。上线前请用实际数据评估查询延迟、索引体积和写入成本。

:::

## 适用场景

日志检索常用 `LIKE '%connection reset%'` 或 `REGEXP 'request.*timeout'` 查找固定片段。Gram 索引把文本切成短片段，用模式中的固定部分筛选候选行，再由原始表达式判断是否匹配。模式没有可利用的固定片段、片段太短或候选行过多时，Doris 可以放弃索引过滤，查询结果不受影响。

如果需要按自然语言词项或短语匹配，请选择[分词倒排索引](./overview.md)。Gram 不保存词项位置，不能用于短语检索。[NGram BloomFilter](../ngram-bloomfilter-index.md) 是另一种索引，建表语法和参数不同。

## 快速开始

使用具有全局 `ADMIN` 权限的账号创建分词器和分析器。两者共用名称空间，需要不同的名称。随后在已有数据库中使用具有建表、导入和查询权限的账号创建测试表。

```sql
CREATE INVERTED INDEX TOKENIZER log_gram_tokenizer
PROPERTIES ("type" = "ngram", "mode" = "dense", "min_gram" = "3");

CREATE INVERTED INDEX ANALYZER log_gram_analyzer
PROPERTIES ("tokenizer" = "log_gram_tokenizer");

SELECT TOKENIZE('connection reset', '"analyzer"="log_gram_analyzer"');
```

最后一条语句用于检查 BE 能否解析分析器。策略通过心跳异步下发。如果提示 `Policy not found`，请等待策略同步并重试，再写入数据。

```sql
CREATE TABLE gram_logs (
    id INT,
    message VARCHAR(512),
    INDEX idx_message (message) USING INVERTED
        PROPERTIES ("analyzer" = "log_gram_analyzer")
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1", "inverted_index_storage_format" = "SNII");

INSERT INTO gram_logs VALUES
    (1, 'connection reset by peer'),
    (2, 'request 42 timeout'),
    (3, 'connection established');

SELECT id FROM gram_logs WHERE message LIKE '%connection reset%';
SELECT id FROM gram_logs WHERE message REGEXP 'request.*timeout';
```

第一条查询返回 `1`，第二条返回 `2`。单副本和小数据集用于验证语法及结果，评估性能时应使用有代表性的数据规模。

## 分词器参数

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `type` | 字符串 | 必填 | 使用 `ngram` |
| `mode` | 字符串 | Gram 必填 | `dense` 对连续 ASCII 文本按固定长度滑窗切分。`sparse` 对边界采样，生成变长片段。4.2.0 中 `auto` 进入稀疏切分路径。省略此参数时使用普通 ngram 分词器 |
| `min_gram` | 整数 | `3` | 可选，范围 1 至 64。控制 ASCII 片段的最小字节数，dense 模式下也是固定窗口长度 |
| `max_gram` | 整数 | `4` | 可选，范围 1 至 256，不能小于 `min_gram`。限制稀疏片段的最大字节数 |
| `density` | 浮点数 | `0.25` | 可选，范围 0.001 至 1。稀疏切分的边界采样密度。默认启用自适应密度，此值用于未启用自适应或样本不足时的回退 |
| `lower_case` | 布尔值 | `false` | 可选，控制生成片段时是否转为小写，不改变原始 SQL 表达式的大小写匹配规则 |

例如，长日志中大部分查询包含较长的固定片段时，可创建稀疏分词器，在另一张测试表上比较两种索引。

```sql
CREATE INVERTED INDEX TOKENIZER log_sparse_tokenizer
PROPERTIES (
    "type" = "ngram", "mode" = "sparse",
    "min_gram" = "3", "max_gram" = "16", "density" = "0.25"
);
CREATE INVERTED INDEX ANALYZER log_sparse_analyzer
PROPERTIES ("tokenizer" = "log_sparse_tokenizer");
```

等待分析器同步至 BE 后，使用上面的测试数据验证稀疏索引：

```sql
CREATE TABLE sparse_logs (
    id INT,
    message VARCHAR(512),
    INDEX idx_sparse (message) USING INVERTED PROPERTIES ("analyzer" = "log_sparse_analyzer")
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1", "inverted_index_storage_format" = "SNII");

INSERT INTO sparse_logs SELECT id, message FROM gram_logs;
SELECT id FROM sparse_logs WHERE message LIKE '%connection reset%';
```

即使短片段未能触发索引过滤，查询也应返回 `1`。

## 限制与排查

- `mode` 不能与 `token_chars` 或 `custom_token_chars` 一起设置。4.2.0 不允许同时设置 `mode` 和 `max_ngram_diff`。当前开发版在 Gram 模式下忽略 `max_ngram_diff`，建议省略该参数。
- 分析器只能指定分词器，不支持字符过滤器或词元过滤器。索引属性中也不能指定 `char_filter` 相关配置。`support_phrase` 默认且只能为 `false`。
- 使用常量模式。通过 Query Profile 中的 `RowsGramIndexFiltered` 和 `GramIndexCandidateRows` 观察过滤行数和候选行数。过滤行数为零时，请先核对模式是否有足够长、选择性好的固定片段。
- [BE 参数](../../../admin-manual/config/be-config.md#enable_gram_index_regexp) `enable_gram_index_regexp` 默认开启，控制 `LIKE` 和 `REGEXP` 的 Gram 过滤。修改自适应密度设置只影响后续构建的索引，不会重写已有文件。
