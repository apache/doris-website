---
{
    "title": "Inverted Index (Text Search)",
    "sidebar_label": "Overview",
    "language": "en",
    "description": "Doris text search is based on inverted indexes and supports full-text search, phrase matching, regex matching, custom tokenization, and BM25 relevance scoring. It can be combined with vector search for hybrid retrieval scenarios such as RAG."
}
---

<!-- Knowledge type: Feature introduction + Quick start -->
<!-- Applicable scenarios: Keyword search / Phrase matching / RAG hybrid retrieval / Relevance ranking -->

Text search retrieves documents that contain specific terms or phrases from a dataset and ranks the results by relevance.

| Retrieval method | Strength | Applicable scenarios |
|----------|------|----------|
| Text search | "Find precisely": controllable, explainable exact matching that ensures deterministic keyword hits and filter conditions | Keyword search, phrase matching, boolean filtering |
| Vector search | "Find broadly": uses semantic similarity to expand the recall range | Semantic search, approximate matching |

In generative AI applications, especially in retrieval-augmented generation (RAG) scenarios, text search and vector search complement each other:

- Balance semantic breadth with lexical precision
- Improve recall while ensuring accuracy and explainability of results
- Together build a reliable retrieval foundation that provides more accurate and relevant context for large language models

:::caution Creating V1 inverted indexes is prohibited since 4.1.5

Use V2 or V3 for new indexes. Starting in 4.2.0, you can also choose SNII. Existing V1 tables remain readable, but you cannot add inverted indexes or upgrade the index storage format in place with `ALTER TABLE`; rebuild the table instead. The FE cannot start after upgrading if its effective `inverted_index_storage_format` configuration remains `V1`. Update `fe.conf` and `fe_custom.conf` beforehand. See [Upgrading to 4.1.5](../../../admin-manual/cluster-management/upgrade.md).

:::

## Evolution of text search in Doris

Starting from version 2.0.0, Doris introduced the inverted index to support high-performance full-text search. As retrieval scenarios diversified and query complexity increased, Doris has continued to expand its text search capabilities in subsequent releases.

| Stage | Version | Key capabilities |
|------|------|----------|
| Foundation stage | 2.0+ | Introduced column-level inverted indexes; provided basic full-text search operators (`MATCH_ANY`, `MATCH_ALL`) and multi-language tokenizers, supporting efficient keyword search on large-scale datasets |
| Feature expansion | 2.x to 3.x | Enhanced the operator system, added advanced operators such as phrase matching (`MATCH_PHRASE`), prefix search (`MATCH_PHRASE_PREFIX`), and regex matching (`MATCH_REGEXP`); version 3.1 introduced custom tokenization |
| Capability enhancement | 4.0+ | Introduced BM25 relevance scoring and the unified query entry point `SEARCH` function, supporting text relevance ranking and hybrid ranking |

The core enhancements in 4.0+ include:

- **BM25 relevance scoring**: The `score()` function ranks results by text relevance and can be combined with vector similarity scores to enable hybrid ranking.
- **SEARCH function**: Provides a unified query DSL that supports cross-column queries and boolean logic combinations, simplifying the construction of complex queries while further improving query performance.

---

## Core text search features in Doris

### 1. Rich text operators

Doris provides a set of full-text search operators that cover multiple retrieval patterns, satisfying needs ranging from basic keyword matching to complex phrase queries.

Main operators supported in the current version:

| Operator | Description | Typical scenarios |
|------|------|----------|
| `MATCH_ANY` / `MATCH_ALL` | Any-term match (OR) and all-term match (AND) | General keyword search |
| `MATCH_PHRASE` | Exact phrase match, with support for custom slop and order control | Proximity word queries |
| `MATCH_PHRASE_PREFIX` | Phrase prefix match | Auto-completion, incremental search |
| `MATCH_REGEXP` | Matching based on regular expressions | Pattern-based text retrieval |

These operators can be used independently or combined through the `SEARCH()` function to build complex logical queries. For example (the `docs` table referenced here is the one created in the [Quick start](#quick-start) section below):

```sql
-- Exact phrase search
SELECT * FROM docs WHERE content MATCH_PHRASE 'inverted index';

-- Prefix search
SELECT * FROM docs WHERE content MATCH_PHRASE_PREFIX 'data ware';
```

[View all operators](./search-operators.md)

---

### 2. Custom tokenization (3.1+)

In text search, the tokenization method directly determines retrieval precision and recall. Starting from version 3.1, Doris supports **custom analyzers**, allowing you to flexibly define the tokenization pipeline based on business needs.

Custom tokenization achieves fine-grained text control by combining the following three types of components:

- **Character filter (char_filter)**: Replaces, removes, or normalizes symbols before tokenization
- **Tokenizer (tokenizer)**: Selects the tokenization algorithm. Supports types such as `standard`, `ngram`, `edge_ngram`, `keyword`, and `icu` for processing text in different languages and structures
- **Token filter (token_filter)**: For example, `lowercase`, `word_delimiter`, and `ascii_folding`, used to normalize and refine tokenization results

```sql
-- Example: Define a custom analyzer
CREATE INVERTED INDEX ANALYZER IF NOT EXISTS keyword_lowercase
PROPERTIES (
    "tokenizer" = "keyword",
    "token_filter" = "asciifolding, lowercase"
);

-- Use the custom analyzer when creating a table
CREATE TABLE docs (
    id BIGINT,
    content TEXT,
    INDEX idx_content (content) USING INVERTED PROPERTIES(
        "analyzer" = "keyword_lowercase",
        "support_phrase" = "true"
    )
);
```

[Learn about custom tokenization](./custom-analyzer.md)

---

### 3. BM25 relevance scoring (4.0+)

Doris implements the **BM25 (Best Matching 25)** algorithm for text relevance computation, providing ranking and scoring capabilities for full-text search.

Core characteristics of BM25:

- A probabilistic model based on term frequency (TF), inverse document frequency (IDF), and document length
- Robust for both short and long texts
- Weighting strategy can be tuned through the `k1` and `b` parameters

```sql
SELECT id, title, score() AS relevance
FROM docs
WHERE content MATCH_ANY 'real-time OLAP analytics'
ORDER BY relevance DESC
LIMIT 10;
```

[Learn more about the scoring mechanism](./scoring.md)

---

### 4. SEARCH function: unified query entry point (4.0+)

The `SEARCH()` function provides a unified syntax entry point for text retrieval, supporting multi-column search and boolean logic combinations, which makes complex queries more concise to express:

```sql
SELECT id, title, score() AS relevance
FROM docs
WHERE SEARCH('title:Machine AND tags:ANY(database sql)')
ORDER BY relevance DESC
LIMIT 20;
```

[Complete SEARCH function guide](./search-function.md)

---

## Quick start

### Step 1: Create a table with inverted indexes

```sql
CREATE TABLE docs (
    id BIGINT,
    title STRING,
    content STRING,
    category STRING,
    tags ARRAY<STRING>,
    created_at DATETIME,
    -- Text search indexes
    INDEX idx_title(title) USING INVERTED PROPERTIES ("parser" = "chinese"),
    INDEX idx_content(content) USING INVERTED PROPERTIES ("parser" = "chinese", "support_phrase" = "true"),
    INDEX idx_category(category) USING INVERTED,
    INDEX idx_tags(tags) USING INVERTED
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 10
PROPERTIES ("replication_num" = "1");
```

### Step 2: Run text queries

```sql
-- Simple keyword search
SELECT * FROM docs WHERE content MATCH_ANY 'apache doris';

-- Phrase search
SELECT * FROM docs WHERE content MATCH_PHRASE 'full-text search';

-- Boolean query with SEARCH
SELECT * FROM docs
WHERE SEARCH('title:apache AND (category:database OR tags:ANY(sql nosql))');

-- Relevance-based ranking
SELECT id, title, score() AS relevance
FROM docs
WHERE content MATCH_ANY 'real-time analytics OLAP'
ORDER BY relevance DESC
LIMIT 10;
```

## Hybrid search: text + vector

In RAG applications, combining text search with vector similarity enables more comprehensive retrieval:

```sql
-- Hybrid retrieval: semantic similarity + keyword filtering
SELECT id, title, score() AS text_relevance
FROM docs
WHERE
    -- Vector filter for semantic similarity
    cosine_distance(embedding, [0.1, 0.2, ...]) < 0.3
    -- Text filter for keyword constraints
    AND SEARCH('title:search AND content:engine AND category:technology')
ORDER BY text_relevance DESC
LIMIT 10;
```

## Kuromoji for Japanese text {#kuromoji}

Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, the built-in `kuromoji` analyzer supports Japanese morphological analysis. Use it to match part of a compound word or find an inflected verb by its base form.

Set [enable_kuromoji_analyzer](../../../admin-manual/config/be-config.md#enable_kuromoji_analyzer) to `true` on every BE that loads data, builds indexes, or serves queries. It is disabled by default. You can enable it dynamically through the BE configuration API or add the following setting to `be.conf` and restart the BE.

```ini
enable_kuromoji_analyzer = true
```

Check that `${inverted_index_dict_path}/kuromoji` on each BE contains `system.bin`, `matrix.bin`, `chardef.bin`, and `unkdict.bin`. The default directory is `${DORIS_HOME}/dict/kuromoji`. If you see `kuromoji dictionary could not be loaded`, check the path, files, and read permissions for the BE process.

| `parser_mode` | Tokenization |
| --- | --- |
| `search` (default) | Splits long compounds into shorter terms to improve recall. |
| `normal` | Chooses the lowest-cost segmentation using the dictionary and connection costs. It tends to preserve compounds. |
| `extended` | Applies search mode and also splits unknown words into individual characters. |

Select an existing database and use an account with privileges to create tables, load data, and run queries. The single replica is for demonstration only.

```sql
CREATE TABLE japanese_docs (
    id INT,
    content TEXT,
    INDEX idx_content (content) USING INVERTED
        PROPERTIES ("parser" = "kuromoji", "parser_mode" = "search")
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO japanese_docs VALUES (1, 'カメラをつかいます'), (2, 'りんごをたべます');
SELECT id FROM japanese_docs WHERE content MATCH 'カメラ';
```

The query returns `id = 1` because the first document contains the term `カメラ` (camera). Compare modes on your own sample text with [TOKENIZE](../../../sql-manual/sql-functions/scalar-functions/string-functions/tokenize.md) before creating an index.

## Store inverted indexes in SNII format

Since 4.2.0, you can select `SNII` for new tables. SNII reads the dictionary and postings on demand. It is useful when the index resides in object storage and a query accesses only a few terms or VARIANT subcolumns. The FE still defaults to `V3`. Upgrading does not rewrite existing indexes. Choosing a storage format alone does not create an index on a column.

Run this example in an existing database with privileges to create tables, load data, and run queries. The single replica is for demonstration only.

```sql
CREATE TABLE request_logs (
    id BIGINT,
    message STRING,
    INDEX idx_message (message) USING INVERTED
        PROPERTIES ("parser" = "english", "support_phrase" = "true")
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "inverted_index_storage_format" = "SNII"
);

INSERT INTO request_logs VALUES (1, 'request timeout'), (2, 'request completed');
SELECT id FROM request_logs WHERE message MATCH_PHRASE 'request timeout';
```

The result contains only `id = 1`. Run `SHOW CREATE TABLE request_logs` to verify the format and index definition. To measure the effect on your workload, compare query latency and remote read volume with both cold and warm caches on the same data.

- To search for substrings in logs with `LIKE` or `REGEXP`, evaluate [Gram indexes (Experimental)](./gram-index.md).
- For a large one-off scan, use `SET inverted_index_snii_read_no_write_file_cache = true;` to serve existing cache hits without filling the cache on misses. This affects only SNII index reads. See [Session variables](../../../sql-manual/basic-element/session-variables.md#inverted_index_snii_read_no_write_file_cache).
- In compute-storage decoupled deployments, set `partition.inverted_index_storage_format` to select the format for new partitions. First enable the [FE setting for partition formats](../../../admin-manual/config/fe-config.md#enable_partition_inverted_index_storage_format_rollout), which defaults to off. Existing partitions retain their format.

## Managing inverted indexes

### Create an index

```sql
-- Create at table creation time
CREATE TABLE t (
    content STRING,
    INDEX idx(content) USING INVERTED PROPERTIES ("parser" = "chinese")
);

-- Create on an existing table
CREATE INDEX idx_content ON docs(content) USING INVERTED PROPERTIES ("parser" = "chinese");

-- Compute-storage integrated mode: build the index for existing data
BUILD INDEX idx_content ON docs;
```

Starting with Doris 4.2, use a [VARIANT values index](./variant-values-index.md) to search across JSON values in a VARIANT column. See the guide for index creation and historical data handling.

#### Existing data in compute-storage decoupled mode {#cloud-index-build}

In Doris 4.1.5, adding a tokenized inverted index, such as the `parser="chinese"` index above, builds historical data through a schema-change job. Wait for the job to reach `FINISHED`; a separate `BUILD INDEX` is not needed for that index:

```sql
SHOW ALTER TABLE COLUMN WHERE TableName = 'docs';
```

For non-tokenized inverted indexes (`parser="none"`) and NGram BloomFilter indexes, the default `enable_add_index_for_new_data=false` also builds historical data through schema change. Set it to `true` when you want to add the index for new data first and backfill historical data separately. Run the following example in a session with an available compute group:

```sql
CREATE TABLE cloud_index_example (
    id INT,
    tag VARCHAR(64)
) DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1;

INSERT INTO cloud_index_example VALUES (1, 'doris'), (2, 'database');
SET enable_add_index_for_new_data = true;
CREATE INDEX idx_tag ON cloud_index_example(tag)
USING INVERTED PROPERTIES("parser" = "none");
BUILD INDEX ON cloud_index_example;
SHOW BUILD INDEX WHERE TableName = 'cloud_index_example';
```

The build is asynchronous. Wait for `SHOW BUILD INDEX` to report `FINISHED` before expecting historical rows to use the index. The cloud syntax omits the index name: `BUILD INDEX idx_tag ON cloud_index_example` is rejected. Since 4.2.0, you can also use `BUILD INDEX ON table_name` to backfill tokenized SNII indexes on non-VARIANT columns. Tables with a VARIANT values index do not support this operation. See [BUILD INDEX](../../../sql-manual/sql-statements/table-and-view/index/BUILD-INDEX.md).

### Drop an index

The following statement removes the index definition and its index files from the entire table.

```sql
DROP INDEX idx_content ON docs;
```

To reclaim space in older partitions while keeping the table-level definition, use `DROP INDEX ... ON ... PARTITION (...)` in compute-storage coupled mode. This syntax is available in the 4.1 series starting with 4.1.6. List regular partitions explicitly by name. Compute-storage decoupled deployments and version 4.2.0 do not support this syntax. See [DROP INDEX](../../../sql-manual/sql-statements/table-and-view/index/DROP-INDEX.md) for the procedure and restrictions.

### View indexes

```sql
SHOW CREATE TABLE docs;
SHOW INDEX FROM docs;
```

Since 4.2.0, [INDEX_DISK_USAGE](../../../sql-manual/sql-functions/table-valued-functions/index-disk-usage.md) reports disk usage for inverted and ANN indexes. Start with a small number of partitions on large tables because the function reads index file metadata.

## Frequently asked questions {#inverted-index-faq}

### Does Doris 4.1.5 support Japanese tokenization and typo tolerance?

Doris 4.1.5 does not support the built-in Kuromoji tokenizer. Evaluate the `icu` or `unicode` parser with representative Japanese text and inspect its output with `TOKENIZE()`; their segmentation is different from Kuromoji morphological analysis. After upgrading to 4.1.6 or 4.2.0, see [Kuromoji for Japanese text](#kuromoji) for setup and verification.

Prefix, regular-expression, and phrase-slop matching are supported by the [search operators](./search-operators.md). They do not provide edit-distance spelling correction: a misspelled term is not automatically expanded to nearby dictionary terms.

## Further reading

### Core documentation

- [Text search operators](./search-operators.md): Complete operator reference and query acceleration
- [SEARCH function](./search-function.md): Unified query DSL syntax and examples
- [Relevance scoring](./scoring.md): Relevance ranking algorithm and usage

### Advanced topics

- [Custom analyzer](./custom-analyzer.md): Build domain-specific tokenizers and filters
- [Vector search](../vector-index/overview.md): Use embedding vectors for semantic similarity search
