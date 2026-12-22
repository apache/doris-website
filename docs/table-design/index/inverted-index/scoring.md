---
{
    "title": "Relevance Scoring",
    "language": "en",
    "description": "Doris full-text search calculates a relevance score for query results using the BM25 algorithm, combining term frequency, inverse document frequency, and record length to rank results so that the most relevant content is returned first."
}
---

<!-- Knowledge type: Feature / Query usage -->
<!-- Applicable scenarios: Full-text search result ranking / Search relevance optimization -->

When you run full-text search queries (such as `MATCH_ANY`, `MATCH_ALL`, `MATCH_PHRASE`, and so on), you often need to sort results by "match degree" so that the most relevant records are returned first. Doris provides **Relevance Scoring**: each row is given a numeric score based on the query conditions, and a higher score indicates stronger relevance.

Doris currently uses the **BM25 (Best Matching 25)** algorithm as the default implementation for relevance scoring.

**Typical use cases:**

- Search engine applications: return the most relevant document list based on keywords
- Log analysis: sort by relevance to quickly locate the logs that best match the keywords
- Content recommendation: filter priority content based on text similarity
- Knowledge base retrieval: return candidate answers ranked by question relevance

## Quick Start

Use an account with privileges to create a database and a table, load data, and run queries. All examples below use this table.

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

Call `score()` in the select list and sort by descending score to get the top 10 results.

```sql
SELECT id, content, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
ORDER BY relevance DESC
LIMIT 10;
```

Only rows 1 and 3 match. Row 1 matches all three terms, so it scores higher than row 3, which matches only `search`.

## Activation Conditions

The `SELECT` that calls `score()` must read a single OLAP table directly and include a `MATCH`, `MATCH_*`, or `SEARCH` predicate in its own `WHERE` clause. Joins, subqueries in that `SELECT`, and lateral views are unsupported. A `MATCH` predicate that uses a VARIANT values index does not support `score()`. To join the results to another table, compute the scores in a single-table subquery first.

Doris 4.0.x and 4.1.0 through 4.1.5 require the Top-N form above. Include `score()` in the select list, order by the score alias alone, and specify `LIMIT`. Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, the requirements depend on where you call `score()`.

| Query context | Requirements |
| --- | --- |
| Outermost single-table query | You can filter by score in `WHERE` without returning the score, or return each row's score. You can also use the score in window functions or `ORDER BY`. Sorting and limiting the results are optional. |
| Query with `GROUP BY`, aggregate functions, or `DISTINCT` | Use `score()` only in `WHERE` to filter by a minimum score before grouping, aggregation, or deduplication. |
| Subquery, view, CTE, or branch of a set operation | The `SELECT` that calls `score()` still needs a `LIMIT` and must order by `score()` or its direct alias alone. Correlated subqueries cannot call `score()`. |

In a query that calls `score()`, `HAVING` and `QUALIFY` cannot reference `score()`, `MATCH`, or `SEARCH` directly or through aliases.

### Filter by Relevance Score

Doris 4.0.4 and later support filtering the minimum score directly in `WHERE`. The following Top-N form is compatible with Doris 4.0.4 and later:

```sql
SELECT *, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
  AND score() > 5
ORDER BY relevance DESC
LIMIT 10;
```

This returns up to 10 matching rows with a score greater than 5, ordered by score from highest to lowest. If no matching row passes the threshold, the result is empty. Scores depend on the query and corpus, so 5 is only an example threshold.

Use one minimum-score predicate, `score() > <threshold>` or `score() >= <threshold>`, with a numeric constant as the threshold. Combine it with the search predicate using a top-level `AND` in `WHERE`. You cannot use a table column as the threshold, specify an upper bound or equality, add multiple score predicates, or nest a score predicate inside `OR`.

#### Filtering Without Top-N in the Development Version

In the current development version, an outermost single-table `SELECT` can filter by score without `ORDER BY` or `LIMIT`:

```sql
SELECT id, content, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
  AND score() > 5;
```

This returns all matching rows with a score greater than 5, without imposing an order or row limit. A scored `SELECT` inside a subquery, view, CTE, or set operation still needs its own score ordering and `LIMIT`.

Starting with 4.1.6 and 4.2.0 in their respective series, you can count all rows above the threshold directly without selecting the top N rows first. Only rows 1 and 3 match `search` in this example, and both scores are positive.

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

#### Compatibility with Doris 4.0.0 to 4.0.3

Doris 4.0.0 through 4.0.3 do not allow `score()` in `WHERE`. On these versions, first select a bounded set of scored candidates in a subquery, with the `MATCH_*` predicate, `ORDER BY` on the score alias, and `LIMIT` all inside that subquery. Then filter the alias in the outer query:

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

This returns up to 10 rows with a score greater than 5 from the top 1000 candidates. It returns no rows if none of those candidates passes the threshold. Choose the candidate limit for your application; this pattern filters that candidate set rather than returning every matching row above the threshold.

On Doris 4.0.0 through 4.0.3, keep the inner `LIMIT`: without it, the query no longer has the required inner Top-N shape, and the optimizer can move the outer score predicate into the scoring query. An outer `ORDER BY` and `LIMIT` alone do not supply the required inner Top-N operation.

### Supported Index Types

| Index Type                       | Scoring Supported | Description                                                |
| -------------------------------- | ----------------- | ---------------------------------------------------------- |
| Tokenized inverted index         | Yes               | Can compute BM25 relevance scores                          |
| Non-tokenized string inverted index | Since 4.1.6 / 4.2.0 | `MATCH` and `SEARCH` treat the entire value as one term. Both term frequency and document length are 1. An ordinary equality predicate only filters rows. |
| Numeric BKD index | No | Numeric conditions filter rows without contributing to the score. |

### Supported Query Types

- `MATCH`, `MATCH_ANY`
- `MATCH_ALL`
- `MATCH_PHRASE`
- `MATCH_PHRASE_PREFIX`
- `MATCH_REGEXP`
- `SEARCH`

Starting with 4.1.6 and 4.2.0 in their respective series, each matching `MATCH_REGEXP` condition or regex, wildcard, or prefix clause in `SEARCH` contributes a constant score of `1`. A pattern counts once per row regardless of how many terms it matches. In Boolean queries, branches that do not match contribute no score.

## BM25 Algorithm

BM25 is a text relevance algorithm based on a probabilistic model. It performs a weighted calculation on matching results by considering three factors together: **term frequency (TF)**, **inverse document frequency (IDF)**, and **record length**. Compared with the traditional TF-IDF model, BM25 offers better robustness and tunability, and effectively balances the score difference between long and short text.

### Core Formula

```text
score = IDF × (tf × (k1 + 1)) / (tf + k1 × (1 - b + b × |d| / avgdl))
```

The variables in the formula are defined as follows:

| Variable    | Meaning                                              |
| ----------- | ---------------------------------------------------- |
| `tf`        | Number of occurrences of the query term in the current row |
| `IDF`       | Inverse document frequency, which measures how rare the term is |
| `\|d\|`     | Length of the current row (number of tokens after tokenization) |
| `avgdl`     | Average length of the rows counted in the current tablet scan              |
| `k1`, `b`   | Algorithm tuning parameters                          |

### Parameters

| Parameter | Default | Description                                            |
| --------- | ------- | ------------------------------------------------------ |
| `k1`      | 1.2     | Controls how much term frequency influences the score  |
| `b`       | 0.75    | Controls the strength of record-length normalization   |
| `boost`   | 1.0     | Query-level weight factor                              |

### Auxiliary Statistics

```text
IDF   = log(1 + (N - n + 0.5) / (n + 0.5))
avgdl = total_terms / total_rows
```

Where:

- `N`: total number of rows counted in the current tablet scan
- `n`: number of those rows that contain the query term

For ordinary term queries, the BM25 score is the sum of the scores of the matching terms. For the fixed scores of regex and wildcard clauses, see [Supported Query Types](#supported-query-types).

### Record Length and the `norms` Property

The `norms` index property and the `inverted_index_skip_norms_for_variant` BE config are supported since Doris 4.1.5.

`|d|` comes from norms, which by default cost one byte per row per indexed field, including rows with no value for that field. Tokenized indexes write norms by default (`"norms" = "true"`); non-tokenized indexes do not. For indexes used only for filtering, set `"norms" = "false"` to save space:

```sql
INDEX idx_content(content) USING INVERTED PROPERTIES("parser" = "english", "norms" = "false")
```

VARIANT subpaths inherit the `norms` property of the index. By default, norms use `rows × paths` bytes. The BE setting [`inverted_index_skip_norms_for_variant`](../../../admin-manual/config/be-config.md#inverted_index_skip_norms_for_variant) defaults to `false` and can be changed at runtime. This setting does not affect indexes on ordinary columns.

- In 4.1.5, setting the BE option to `true` overrides even an explicit `"norms" = "true"`.
- Starting with 4.1.6 and 4.2.0 in their respective series, explicit index properties take precedence. The BE setting applies only when `norms` is omitted. To save space, you can set the BE option to `true` and specify `"norms" = "true"` only on paths that need BM25 ranking.

Disabling norms does not affect `MATCH_*` filtering, but BM25 scoring on a tokenized index fails if it reads any segment without norms. These settings affect newly written segments. Changing the configuration or index metadata does not restore missing norms in existing segments; rebuild or rewrite the affected indexes before scoring the whole collection. Upgrade all BEs to a version supporting the desired precedence before changing these settings.

### Scope of Statistics for Parallel Scans

Starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, parallel scans of the same tablet share the document count, average document length, and document frequency of each term across the entire read range. Splitting the scan into more tasks no longer changes these statistics. Statistics are still local to each tablet. Scores across tablets are not normalized over the entire table.

Starting with 4.1.6 and 4.2.0 in their respective series, only visible rows contribute to statistics for Merge-on-Write tables. If rankings change after an upgrade, recheck your `score()` thresholds on the same data snapshot.

## Interpreting the Results

Understanding the scoring results helps you use relevance ranking more accurately:

| Characteristic | Description                                                                            |
| -------------- | -------------------------------------------------------------------------------------- |
| Score range | Nonnegative, with no fixed upper bound. Relative scores are usually more useful than absolute values. |
| Multi-term query | For ordinary terms, the query sums the BM25 scores of the matching terms. |
| Length effect  | Given the same matching terms, a shorter record receives a slightly higher score        |
| No matching term | If the query term does not appear in the table, the corresponding score is 0          |

## FAQ

**Q1: Why does my query not return scores?**

Check the following in order:

1. Whether `score()` is projected in `SELECT` when you want it in the output.
2. Whether the same `SELECT` reads one internal table and contains a `MATCH_*` or `SEARCH` predicate in `WHERE`.
3. For a scored `SELECT` inside a subquery, view, CTE, or set operation, whether it orders by its score and has its own `LIMIT`.
4. Whether your version supports scoring on this type of index and the tokenized index has the norms required for BM25.

**Q2: What is the difference between BM25 and TF-IDF?**

BM25 builds on TF-IDF by introducing two improvements: **term frequency saturation** and **length normalization**. These make the scores of long and short text more balanced and provide better robustness.

**Q3: Can scores be compared across queries?**

This is not recommended. BM25 scores depend on the specific query terms and the data distribution in the table. Absolute values are not comparable between different queries. **Compare relative magnitudes only within the result set of the same query.**
