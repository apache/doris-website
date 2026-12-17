---
{
    "title": "TOPN Query Optimization for ORDER BY LIMIT in Doris 4.x",
    "language": "en",
    "description": "Tune dynamic filters, key-prefix reads, and global lazy materialization for ORDER BY LIMIT in Doris. Verify each optimization with EXPLAIN and Query Profile.",
    "keywords": ["Doris TOPN optimization", "ORDER BY LIMIT acceleration", "topn_opt_limit_threshold", "topn_lazy_materialization_threshold", "enable_topn_lazy_mat_phase2_no_write_file_cache", "two-phase read", "File Cache", "RuntimePredicate", "Zonemap filtering"]
}
---

<!-- Knowledge type: concept + configuration + troubleshooting -->
<!-- Applicable scenarios: log search, detail query, sorted pagination -->

## One-Sentence Definition

TOPN query optimization is Doris's automatic acceleration capability for `ORDER BY ... LIMIT n` queries. It significantly reduces scan and sort overhead through dynamic filtering, range pruning, and lazy materialization.

## Pre-Reading Checklist

- [ ] My SQL has the form `SELECT ... FROM t WHERE ... ORDER BY c1, c2 ... LIMIT n`
- [ ] I know the table's key model and storage sort order
- [ ] I know the query's `LIMIT`, `OFFSET`, and which columns it needs only for output
- [ ] I can inspect `EXPLAIN VERBOSE` and the Query Profile

## Typical SQL Pattern

TOPN queries are common in detail-query scenarios such as log search. Doris automatically recognizes and optimizes them:

```sql
SELECT * FROM tablex WHERE xxx ORDER BY c1, c2 ... LIMIT n
```

<!-- Knowledge type: principle -->
<!-- Applicable scenarios: understanding how Doris internally accelerates ORDER BY LIMIT -->

## Three Optimization Points

| No. | Optimization | Principle | Key Benefit |
| :--- | :--- | :--- | :--- |
| Optimization 1 | Dynamic range filtering (RuntimePredicate) | Use the current TopN boundary to discard rows that cannot enter the result | A filter pushed to storage can skip blocks using ZoneMaps |
| Optimization 2 | Key-prefix short-circuit reads | Read in storage order or reverse order and stop once the scan has enough candidates | Scan fewer rows |
| Optimization 3 | Global lazy materialization (two-phase read) | Read row IDs and the columns needed for sorting, filtering, and version merging first. Fetch the remaining columns by row ID after TopN | Read fewer columns initially and carry less data through the sort |

<!-- Knowledge type: limitation -->
<!-- Applicable scenarios: determining whether the current query can benefit from TOPN optimization -->

## Applicable Limitations

Doris evaluates these optimizations independently for internal tables. One query can use several of them.

1. **Dynamic range filtering** depends on the first sort expression, the estimated scan row count, and the plan. A Unique Key table with merge-on-read (MoR) can also use a dynamic filter. When a scan merges versions, it evaluates the TopN filter on a value column after the merge.
2. **Key-prefix short-circuit reads** require the sort columns to match a prefix of the storage sort order, all in the same direction. Storage can stop early for Duplicate Key tables and Unique Key tables with merge-on-write (MoW). MoR must merge versions before selecting rows, so storage cannot simply take the first or last few rows of each segment.
3. **Global lazy materialization** requires a scan of the base index and at least one column that Doris can fetch after TopN. Aggregate Key tables are ineligible. Since 4.1.5, Doris checks that `light_schema_change` is enabled. MoR keeps the key columns needed for merging in phase 1 and can defer value columns used only for output.

<!-- Knowledge type: configuration -->
<!-- Applicable scenarios: tuning or disabling TOPN optimization -->

## Configuration Parameters

The following session variables control different parts of the plan.

| Parameter | Default | Effect | Tuning Suggestion |
| :--- | :--- | :--- | :--- |
| `topn_filter_ratio` | 0.5 | With statistics available, dynamic filtering requires `LIMIT + OFFSET` to be less than this ratio times the estimated scan row count (at least 1) | Set to `0` to disable dynamic filtering when statistics are available |
| `topn_opt_limit_threshold` | 1024 | Key-prefix pushdown requires the local sort node's limit to be positive and at most this threshold | Set to `0` to disable this pushdown. Global lazy materialization and dynamic filtering can still apply |
| `topn_lazy_materialization_threshold` | 1024 | Global lazy materialization requires a positive threshold and a limit on the target physical TopN node no greater than the threshold | Set to `0` or a negative value to disable global lazy materialization for ordinary internal table scans |
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | false | In storage-compute separation mode, controls whether phase 2 of lazy materialization for Doris internal tables skips cache writeback on a File Cache miss | Enable it only when phase-2 reads have low reuse and are likely to pollute the cache |

In 4.0 and 4.1, `enable_two_phase_read_opt` controls only the legacy two-phase read. After you disable global lazy materialization, eligible Duplicate Key and Unique Key MoW queries can still show `OPT TWO PHASE`. From 4.2 onward, the legacy switch no longer controls TopN reads.

With `LIMIT 4 OFFSET 2`, a local TopN can request 6 rows while the merge node returns 4. If both thresholds are 4, the local limit exceeds the key-prefix pushdown threshold, but the plan can still fetch deferred columns after the merge.

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: verifying whether TOPN optimization is enabled -->

## Check Whether TOPN Optimization Is Enabled

Use `EXPLAIN VERBOSE` to see what the FE planned. Use the Query Profile to check how much data the BEs read.

- `TOPN OPT` indicates a planned dynamic filter. The number of rows it filters depends on the data distribution and when the filter becomes available.
- `SORT LIMIT` under `VOlapScanNode` means the FE requested a limit on a key-ordered scan. The BE also checks whether it must merge versions, among other conditions. Check `RowsRead` across scan instances.
- `VMaterializeNode` indicates global lazy materialization. Its `column_descs_lists` lists the columns fetched in phase 2.

In an empty test database, create a MoR table and insert ten rows. The second insert changes `s` from 100 to 0 for key `(1, 1)`. Run `ANALYZE TABLE` to give the optimizer a row count estimate. The top four rows by descending `s` should now have IDs 2, 3, 4, and 5, in that order.

```sql
CREATE TABLE ver_mor (
    id INT NOT NULL,
    k2 INT NOT NULL,
    s INT,
    a VARCHAR(40),
    b VARCHAR(40)
)
UNIQUE KEY(id, k2)
DISTRIBUTED BY HASH(id) BUCKETS 3
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true",
    "enable_unique_key_merge_on_write" = "false"
);

INSERT INTO ver_mor VALUES
    (1, 1, 100, 'old', 'x'), (2, 1, 90, 'a', 'x'), (3, 1, 80, 'b', 'x'),
    (4, 1, 70, 'c', 'x'), (5, 1, 60, 'd', 'x'), (6, 1, 50, 'e', 'x'),
    (7, 1, 40, 'f', 'x'), (8, 1, 30, 'g', 'x'), (9, 1, 20, 'h', 'x'),
    (10, 1, 10, 'i', 'x');

INSERT INTO ver_mor VALUES (1, 1, 0, 'new', 'x');
ANALYZE TABLE ver_mor WITH SYNC;

EXPLAIN VERBOSE
SELECT id, k2, s, a, b
FROM ver_mor
ORDER BY s DESC NULLS LAST, id
LIMIT 4;
```

This example plan shows which columns Doris reads in each phase. Node IDs and the presence of `TOPN OPT` can vary.

```text
3:VMaterializeNode
|  column_descs_lists[[`a` varchar(40) NULL, `b` varchar(40) NULL]]
2:VMERGING-EXCHANGE
1:VTOP-N(50)
0:VOlapScanNode(35)
   TOPN OPT:1
   final projections: id[#0], k2[#1], s[#2], __DORIS_GLOBAL_ROWID_COL__ver_mor[#7]
```

Phase 1 reads `id`, `k2`, `s`, and the row ID. The scan needs `k2` to merge versions even though the query does not sort by it. After the global TopN selects four rows, phase 2 fetches `a` and `b` for just those rows. On a MoW table with the same schema, Doris can also defer `k2` until phase 2.

<!-- Knowledge type: configuration + operation + troubleshooting -->
<!-- Applicable scenarios: controlling File Cache writes during TOPN lazy materialization phase 2 in clusters with storage-compute separation -->

## Control File Cache Writes During Lazy Materialization Phase 2

In a cluster with storage-compute separation, phase 2 of TOPN lazy materialization reads the remaining columns by the row IDs selected in phase 1. When a small number of result rows are scattered across many Segments, the cache blocks populated by these sparse reads may see little reuse and displace hot data. In this case, enable `enable_topn_lazy_mat_phase2_no_write_file_cache` so that phase 2 reads cache misses directly from remote storage without writing them back to File Cache.

This variable does not change query results. It changes only how phase 2 handles File Cache misses:

| Setting | Phase-2 Read Behavior |
| :--- | :--- |
| `false` (default) | Uses the regular read-through and writeback policy: on a cache miss, Doris reads remote data and writes the data to File Cache |
| `true` | Reads local cache only when cache blocks in the `DOWNLOADED` state fully cover the current read range. If any part is uncached or still downloading, Doris reads the entire current range from remote storage without creating or writing cache blocks |

Before enabling this variable, note the following boundaries:

- It takes effect only in storage-compute separation mode and controls only phase 2 of TOPN lazy materialization for Doris internal tables. It currently does not control phase-2 reads for external tables.
- It supports Doris internal tables both with and without row store enabled.
- It neither removes existing cache entries nor changes cache writes made by phase 1, other queries, or other operators. The query's total File Cache writes may therefore still be greater than zero.
- It has no additional effect when File Cache is disabled or when the execution plan does not contain a `MaterializeNode`.

### Basic Usage

The following example requires a cluster with storage-compute separation, File Cache enabled on the BEs, and a user that can create and drop tables and insert and query data in the target database. First, create a Duplicate Key internal table:

```sql
DROP TABLE IF EXISTS topn_file_cache_demo;

CREATE TABLE topn_file_cache_demo (
    id BIGINT NOT NULL,
    event_time DATETIME NOT NULL,
    payload VARCHAR(128) NOT NULL
)
ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true"
);

INSERT INTO topn_file_cache_demo VALUES
    (1, '2026-01-01 10:00:00', 'alpha'),
    (2, '2026-01-02 10:00:00', 'beta'),
    (3, '2026-01-03 10:00:00', 'gamma');
```

Enable Profile and the phase-2 no-write policy, inspect the execution plan, and run the query:

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

EXPLAIN SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;

SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;
```

The execution plan should contain a `MaterializeNode`. The query returns the following result regardless of whether the variable is enabled:

```text
+----+---------+
| id | payload |
+----+---------+
|  3 | gamma   |
|  2 | beta    |
+----+---------+
2 rows in set
```

To restore the default cache writeback behavior, run:

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;
```

### Verify the Cache Policy in Profile

After setting `profile_level` to `2`, inspect the following phase-2-specific metrics under the execution operator corresponding to `MaterializeNode` in Query Profile:

| Dimension | Aggregate Metrics | Meaning |
| :--- | :--- | :--- |
| Read scale | `TopNLazyMaterializationSecondPhaseRowsRead`, `TopNLazyMaterializationSecondPhaseSegmentsRead` | Number of rows read and Segments accessed in phase 2 |
| Local cache reads | `TopNLazyMaterializationSecondPhaseLocalIOCount`, `TopNLazyMaterializationSecondPhaseLocalIOBytes`, `TopNLazyMaterializationSecondPhaseLocalIOTime` | Count, bytes, and time of reads from File Cache |
| Remote reads | `TopNLazyMaterializationSecondPhaseRemoteIOCount`, `TopNLazyMaterializationSecondPhaseRemoteIOBytes`, `TopNLazyMaterializationSecondPhaseRemoteIOTime` | Count, bytes, and time of reads from remote storage |
| Cache bypass | `TopNLazyMaterializationSecondPhaseSkipCacheIOCount` | Number of remote reads that were not written to File Cache |
| Cache writes | `TopNLazyMaterializationSecondPhaseWriteCacheBytes`, `TopNLazyMaterializationSecondPhaseWriteCacheIOTime` | Bytes written to File Cache and time spent writing them |

When the no-write policy is enabled, use the following patterns to verify its behavior:

| Cache State | Expected Metric Pattern |
| :--- | :--- |
| The current read range is not fully cached | `RemoteIOCount`, `RemoteIOBytes`, and `SkipCacheIOCount` are greater than 0, while `WriteCacheBytes` is 0 |
| The current read range is fully covered by downloaded cache blocks | `LocalIOCount` and `LocalIOBytes` are greater than 0, while `RemoteIOCount`, `RemoteIOBytes`, and `WriteCacheBytes` are 0 |

Profile also provides per-BE metrics. `TopNLazyMaterializationSecondPhasePerBackend` lists the BEs. The other metric names add `PerBackend` after `SecondPhase`, for example, `TopNLazyMaterializationSecondPhasePerBackendRowsRead` and `TopNLazyMaterializationSecondPhasePerBackendWriteCacheBytes`. Array elements correspond to the BE list by index and accumulate data from multiple phase-2 fetches within the same query.

:::note
`TopNLazyMaterializationSecondPhaseWriteCacheBytes` covers only phase 2 of lazy materialization. If general File Cache metrics still report writes, first determine whether they come from phase 1 or another operator. For information about obtaining a Profile, see [Query Profile Analysis](../query-profile.md).
:::

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: evaluating the actual benefit of TOPN optimization -->

## Check the Execution Effect of TOPN Optimization

Run the MoR query above in a separate session. Vary only the global lazy materialization threshold.

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;

SET topn_lazy_materialization_threshold = 0;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;

SET topn_lazy_materialization_threshold = 1024;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;
```

Compare the results, elapsed time, and bytes scanned. With a threshold of `0`, the plan should omit `VMaterializeNode`. After restoring `1024`, look for that node and check `TopNLazyMaterializationSecondPhaseRowsRead` where available. In one run, the three scan instances reported `RowsRead` values of 3, 3, and 4. Phase 1 read 10 rows in total and phase 2 fetched only 4. Scan counts can vary with data distribution and filtering.

To test dynamic filtering separately when statistics are available, keep other settings fixed and compare `topn_filter_ratio` values of `0` and `0.5`. Check `TOPN OPT` in the plan and the following Profile metrics.

| Metric | Meaning | Expected Trend |
| :--- | :--- | :--- |
| `RowsZonemapRuntimePredicateFiltered` | Number of rows filtered out by RuntimePredicate | The larger, the better |
| `NumSegmentFiltered` | Number of data files (Segments) filtered out | The larger, the better |
| `BlockConditionsFilteredZonemapRuntimePredicateTime` | Time taken by RuntimePredicate to filter data | The smaller, the better |

> Note: In versions before 2.0.3, the metrics for `RuntimePredicate` are not yet tracked separately. You can roughly observe them through the general Zonemap metrics.

**Profile Example**:

```text
    SegmentIterator:
          -  BitmapIndexFilterTimer:  46.54us
          -  BlockConditionsFilteredBloomFilterTime:  10.352us
          -  BlockConditionsFilteredDictTime:  7.299us
          -  BlockConditionsFilteredTime:  202.23ms
          -  BlockConditionsFilteredZonemapRuntimePredicateTime:  0ns
          -  BlockConditionsFilteredZonemapTime:  402.917ms
          -  BlockInitSeekCount:  399
          -  BlockInitSeekTime:  11.309ms
          -  BlockInitTime:  215.59ms
          -  BlockLoadTime:  7s567ms
          -  BlocksLoad:  392.97K  (392970)
          -  CachedPagesNum:  0
          -  CollectIteratorMergeTime:  0ns
          -  CollectIteratorNormalTime:  0ns
          -  CompressedBytesRead:  29.76  MB
          -  DecompressorTimer:  427.713ms
          -  ExprFilterEvalTime:  3s930ms
          -  FirstReadSeekCount:  392.921K  (392921)
          -  FirstReadSeekTime:  528.287ms
          -  FirstReadTime:  1s134ms
          -  IOTimer:  51.286ms
          -  InvertedIndexFilterTime:  49.457us
          -  InvertedIndexQueryBitmapCopyTime:  0ns
          -  InvertedIndexQueryBitmapOpTime:  0ns
          -  InvertedIndexQueryCacheHit:  0
          -  InvertedIndexQueryCacheMiss:  0
          -  InvertedIndexQueryTime:  0ns
          -  InvertedIndexSearcherOpenTime:  0ns
          -  InvertedIndexSearcherSearchTime:  0ns
          -  LazyReadSeekCount:  0
          -  LazyReadSeekTime:  0ns
          -  LazyReadTime:  106.952us
          -  NumSegmentFiltered:  0
          -  NumSegmentTotal:  50
          -  OutputColumnTime:  61.987ms
          -  OutputIndexResultColumnTimer:  12.345ms
          -  RawRowsRead:  3.929151M  (3929151)
          -  RowsBitmapIndexFiltered:  0
          -  RowsBloomFilterFiltered:  0
          -  RowsConditionsFiltered:  6.38976M  (6389760)
          -  RowsDictFiltered:  0
          -  RowsInvertedIndexFiltered:  0
          -  RowsKeyRangeFiltered:  0
          -  RowsShortCircuitPredFiltered:  0
          -  RowsShortCircuitPredInput:  0
          -  RowsStatsFiltered:  6.38976M  (6389760)
          -  RowsVectorPredFiltered:  0
          -  RowsVectorPredInput:  0
          -  RowsZonemapRuntimePredicateFiltered:  6.38976M  (6389760)
          -  SecondReadTime:  0ns
          -  ShortPredEvalTime:  0ns
          -  TotalPagesNum:  2.301K  (2301)
          -  UncompressedBytesRead:  137.99  MB
          -  VectorPredEvalTime:  0ns
```

<!-- Knowledge type: FAQ -->
<!-- Applicable scenarios: common questions and troubleshooting -->

## Frequently Asked Questions (FAQ / Troubleshooting)

**Q1: `TOPN OPT` is not present in EXPLAIN. What might be the reasons?**

Check whether the first sort expression supports dynamic filtering and whether the filter can reach the scan. With statistics available, Doris skips the filter when `LIMIT + OFFSET` reaches or exceeds the estimated scan row count multiplied by `topn_filter_ratio`.

**Q2: Why did the query slow down?**

Compare scan rows, sort time, and phase-2 fetch costs. If the selected rows span many segments, scattered reads can outweigh the savings from reading fewer columns in phase 1.

**Q3: How can I disable global lazy materialization for ordinary internal table scans in isolation?**

Run `SET topn_lazy_materialization_threshold = 0;` and keep `topn_opt_limit_threshold` and `topn_filter_ratio` unchanged. For Duplicate Key or Unique Key MoW tables on 4.0 and 4.1, also run `SET enable_two_phase_read_opt = false;` before both tests to prevent a fallback to the legacy read path.

**Q4: Why does a MoR scan read more than four rows when the plan shows `SORT LIMIT 4`?**

MoR merges versions of each key. Each scan instance selects local candidates, so the total number of rows read can exceed the global `LIMIT`. Even if phase 1 scans the whole table, phase 2 can still fetch columns for just the four selected rows.

**Q5: Why does the query still write to File Cache after I enable the phase-2 no-write policy?**

The policy controls only phase 2 of TOPN lazy materialization for Doris internal tables. Phase 1, other operators, and external-table reads may still write to File Cache. Use `TopNLazyMaterializationSecondPhaseWriteCacheBytes` to determine whether phase 2 performed cache writes instead of relying on the query's total write volume.

### Can I raise the 1024 threshold for larger LIMIT queries? {#larger-topn-limits}

Yes. Both thresholds default to 1024. For a query with `LIMIT 5000`, raise `topn_lazy_materialization_threshold` to test global lazy materialization. To test key-prefix pushdown, adjust `topn_opt_limit_threshold` separately. This example raises only the global lazy materialization threshold.

```sql
SET topn_lazy_materialization_threshold = 10000;
```

Compare plans, latency, peak memory, and phase-2 reads under representative concurrency. Fetching more rows can increase remote I/O in a compute-storage decoupled cluster. Restore the default with `SET topn_lazy_materialization_threshold = 1024;` after the test.

## Quick Reference for Related Parameters

| Desired Effect | Setting |
| :--- | :--- |
| Disable key-prefix sort pushdown | `SET topn_opt_limit_threshold = 0;` |
| Disable global lazy materialization for ordinary internal table scans | `SET topn_lazy_materialization_threshold = 0;` |
| Adjust the dynamic filter ratio | Change `topn_filter_ratio` |
| Do not write phase-2 cache misses back to File Cache | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;` |
| Restore the default phase-2 cache writeback behavior | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;` |
