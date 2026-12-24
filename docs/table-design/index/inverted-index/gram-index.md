---
{
    "title": "Gram Index (Experimental)",
    "language": "en",
    "description": "Use Gram indexes with SNII to accelerate LIKE and REGEXP substring searches. Learn about configuration, verification, and limits."
}
---

:::caution Experimental

Gram indexes are experimental in 4.2.0. They require the `SNII` storage format and a scalar `CHAR`, `VARCHAR`, or `STRING` column. Test query latency, index size, and write cost on representative data before deploying them.

:::

## When to use a Gram index

Log searches often look for fixed fragments with expressions such as `LIKE '%connection reset%'` or `REGEXP 'request.*timeout'`. A Gram index splits text into short fragments. Doris uses fixed parts of the pattern to identify candidate rows and evaluates the original expression to decide which rows match. If the pattern has no usable fixed fragment, the fragment is too short, or too many rows qualify, Doris can skip index filtering without changing the results.

For word and phrase searches, use a [tokenized inverted index](./overview.md). Gram indexes do not store term positions. [NGram BloomFilter](../ngram-bloomfilter-index.md) uses different DDL and parameters.

## Quick start

An account with global `ADMIN` privileges must create the tokenizer and analyzer. Use distinct names because the two share a namespace. Select an existing database and use an account with privileges to create a table, load data, and query it.

```sql
CREATE INVERTED INDEX TOKENIZER log_gram_tokenizer
PROPERTIES ("type" = "ngram", "mode" = "dense", "min_gram" = "3");

CREATE INVERTED INDEX ANALYZER log_gram_analyzer
PROPERTIES ("tokenizer" = "log_gram_tokenizer");

SELECT TOKENIZE('connection reset', '"analyzer"="log_gram_analyzer"');
```

The last statement verifies that the BE can resolve the analyzer. Policies propagate asynchronously through heartbeats. If you see `Policy not found`, wait for the policy to propagate and retry before loading data.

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

The first query returns `1` and the second returns `2`. The small dataset and single replica are for testing the syntax and results. Use a representative dataset for benchmarking.

## Tokenizer parameters

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `type` | String | Required | Use `ngram`. |
| `mode` | String | Required for Gram | `dense` uses a fixed sliding window over contiguous ASCII text. `sparse` samples boundaries to produce variable-length fragments. In 4.2.0, `auto` follows the sparse path. Omitting `mode` selects the regular ngram tokenizer. |
| `min_gram` | Integer | `3` | Optional. Minimum fragment length in bytes for ASCII text, from 1 to 64. This is also the window size in dense mode. |
| `max_gram` | Integer | `4` | Optional. Maximum sparse fragment length in bytes, from 1 to 256. Must be at least `min_gram`. |
| `density` | Floating point | `0.25` | Optional. Boundary sampling density for sparse fragments, from 0.001 to 1. Adaptive density is on by default. This value applies when adaptation is off or the sample is insufficient. |
| `lower_case` | Boolean | `false` | Optional. Converts text to lowercase for fragment generation. The original SQL expression still determines case sensitivity. |

If searches usually contain long fixed fragments, compare a sparse index on another table with the dense index above.

```sql
CREATE INVERTED INDEX TOKENIZER log_sparse_tokenizer
PROPERTIES (
    "type" = "ngram", "mode" = "sparse",
    "min_gram" = "3", "max_gram" = "16", "density" = "0.25"
);
CREATE INVERTED INDEX ANALYZER log_sparse_analyzer
PROPERTIES ("tokenizer" = "log_sparse_tokenizer");
```

After the analyzer reaches the BEs, reuse the sample data to verify the sparse index.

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

The query should return `1` even if the fragment is too short for index filtering.

## Limits and troubleshooting

- Do not combine `mode` with `token_chars` or `custom_token_chars`. Version 4.2.0 rejects `max_ngram_diff` together with `mode`. The development version ignores `max_ngram_diff` in Gram mode, so omit it for compatibility.
- The analyzer accepts only a tokenizer. Character filters and token filters are unsupported. Do not specify `char_filter` properties on the index. The only supported value for `support_phrase` is `false`, the default.
- Use constant patterns. Inspect `RowsGramIndexFiltered` and `GramIndexCandidateRows` in the query profile. If the index filters out no rows, check whether the pattern contains a long, selective fixed fragment.
- The [BE setting](../../../admin-manual/config/be-config.md#enable_gram_index_regexp) `enable_gram_index_regexp` enables Gram filtering for `LIKE` and `REGEXP` by default. Changes to adaptive density settings affect future index builds and leave existing files unchanged.
