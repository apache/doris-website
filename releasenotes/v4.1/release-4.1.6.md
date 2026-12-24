---
{
    "title": "Release 4.1.6",
    "language": "en",
    "description": "Release notes for Apache Doris 4.1.6"
}
---

Apache Doris 4.1.6 adds one-time and event-driven S3 ingestion, Paimon BLOB reads, Japanese text analysis, and partition-level inverted index maintenance. It also improves BM25 scoring consistency, CDC recovery, and query correctness. Before upgrading, review changes to local authentication, file access, and search results.

## Upgrade Notes

- The FE now sets `skip_localhost_auth_check` to `false` by default. Review local scripts that connect as `root` or `admin` without credentials.
- Doris disables the `LOCAL` table-valued function, including local storage through the `FILE` table-valued function and writes to a `LOCAL` sink. Review jobs that read or write BE-local files through these interfaces. ([#69593](https://github.com/apache/doris/pull/69593))
- CDC jobs that specify an HTTP or HTTPS `driver_url` require `ADMIN`. A preinstalled driver avoids this requirement. MySQL JDBC catalog creation and URL changes now validate `LOCAL INFILE` options against `jdbc_mysql_restricted_url_parameters`. ([#70085](https://github.com/apache/doris/pull/70085), [#71375](https://github.com/apache/doris/pull/71375))
- The FE enforces `max_allowed_packet` for incoming MySQL packets and fixes packet truncation over TLS. Check the configured limit for clients that send large statements. ([#71096](https://github.com/apache/doris/pull/71096), [#68925](https://github.com/apache/doris/pull/68925))
- In compute-storage separation mode, `enable_cloud_colocate_consistent_hash` now defaults to `false`, selecting modulo placement for colocate buckets. Set it explicitly to `true` to retain rendezvous hashing. Changes require an FE restart. ([#68946](https://github.com/apache/doris/pull/68946))
- The default `spill_aggregation_sink_mem_limit_bytes` changes from 64 GiB to 64 MiB. It controls when the aggregation sink spills again after spilling has started. The FE clamps out-of-range spill settings to the bounds supported by the BE. ([#70944](https://github.com/apache/doris/pull/70944))
- Review queries that negate `SEARCH` or filter by `score()`. An ordinary term evaluates to false for a NULL or absent field, so negation can include those rows. Each matching regexp or wildcard clause contributes a constant score of 1, including regexp matches through `MATCH_REGEXP`. ([#69603](https://github.com/apache/doris/pull/69603), [#69825](https://github.com/apache/doris/pull/69825))
- Doris rejects static `PARTITION (column=value)` assignments on internal OLAP tables, malformed JSON tokens during casts, and invalid regular expressions supplied by a column. Invalid column-supplied patterns previously returned NULL. ([#70399](https://github.com/apache/doris/pull/70399), [#71493](https://github.com/apache/doris/pull/71493), [#71487](https://github.com/apache/doris/pull/71487))

## New Features


### Streaming Ingestion

- Set `s3.ingestion_mode` to `ONE_TIME` to load matching existing objects and finish, or `NOTIFICATION` to discover new objects through S3 events and SQS. The default `ORDERED_LIST` scans in object-key order. The two new modes do not accept `offset`. ([#68943](https://github.com/apache/doris/pull/68943), [#68992](https://github.com/apache/doris/pull/68992))
- Notification mode requires `s3.event.source` set to `SQS` and a queue URL in `s3.sqs.queue_url`. It consumes queue events, so use a separate load for historical objects without notifications. ([#68992](https://github.com/apache/doris/pull/68992))
- CDC jobs support `snapshot_parallelism` and `schema_change_behavior`. The FE caps snapshot parallelism per task with `streaming_cdc_max_snapshot_parallelism` (default 16). The default schema change behavior is `evolve`. Unsupported changes require manual intervention before resuming. ([#69067](https://github.com/apache/doris/pull/69067))

### Lakehouse and File Access

- Iceberg REST catalogs can unregister a table while retaining its files. Set `iceberg.rest.drop-with-purge-enabled` to `false` for this behavior. The default is `true`. ([#71010](https://github.com/apache/doris/pull/71010))
- Add Google authentication for Iceberg REST catalogs and improve access to data on Google Cloud Storage (GCS). ([#70965](https://github.com/apache/doris/pull/70965))
- `SELECT INTO OUTFILE` and `INSERT INTO FUNCTION` accept `file_name_padding` from 0 to 10. A positive width pads each writer’s file sequence numbers with leading zeros for lexical sorting. The default is 0. ([#69186](https://github.com/apache/doris/pull/69186))

### Search and Index Management

- Add the Japanese Kuromoji analyzer for inverted indexes. Enable `enable_kuromoji_analyzer` on the BE before use. It is disabled by default. Available modes are `normal`, `search` (default), and `extended`. ([#70550](https://github.com/apache/doris/pull/70550))
- Filter by a minimum `score()` without a Top N clause. The `SEARCH` DSL also accepts keyword terms and quoted parentheses. ([#69565](https://github.com/apache/doris/pull/69565), [#69753](https://github.com/apache/doris/pull/69753))
- In compute-storage coupled deployments, `DROP INDEX ... ON ... PARTITION (...)` removes inverted-index files from selected partitions while keeping the table-level definition. Doris checks for conflicting index jobs even after a partition rename. Compute-storage separated deployments reject this operation. ([#70357](https://github.com/apache/doris/pull/70357), [#71042](https://github.com/apache/doris/pull/71042), [#71046](https://github.com/apache/doris/pull/71046))
- Set the global variable `enable_dynamic_partition_drop_protection` to `ON` to prevent background dynamic partition tasks from automatically dropping partitions. The default is `OFF`. ([#69065](https://github.com/apache/doris/pull/69065))

### SQL and Client Compatibility

- Add `h3_lat_lng_to_cell`, `h3_cell_to_lat_lng`, and `h3_cell_to_boundary`. Coordinates use degrees in latitude, longitude order. Invalid input returns NULL. ([#71227](https://github.com/apache/doris/pull/71227))
- Improve compatibility with MySQL 9 clients and Connector/J. The FE setting `mysql_caching_sha2_password_clients` supports `auto` (default), `all`, and `none` to control client negotiation. ([#68944](https://github.com/apache/doris/pull/68944))
- `CREATE USER` and `ALTER USER` can bind an account to one authentication integration with `IDENTIFIED WITH AUTHENTICATION INTEGRATION`. The binding is exclusive. HTTP Basic, Flight SQL password authentication, and Stream Load password or certificate authentication reject bound accounts. Save the binding DDL before rolling back to an older FE. ([#71295](https://github.com/apache/doris/pull/71295))
- `SHOW CHARACTER SET` supports `WHERE` and `LIKE` filters. ([#70782](https://github.com/apache/doris/pull/70782))

## Improvements


### Search and Vector Indexes

- Parallel scanners on a tablet share BM25 statistics. On Merge-on-Write tables, only visible rows contribute to those statistics. Scores are more consistent across scan concurrency levels. ([#69418](https://github.com/apache/doris/pull/69418), [#69751](https://github.com/apache/doris/pull/69751))
- Enable BM25 scoring for `SEARCH` and `MATCH` on keyword indexes. New tokenized indexes default to `support_phrase=true`. Older indexes without an explicit setting retain their original interpretation. ([#69159](https://github.com/apache/doris/pull/69159), [#69791](https://github.com/apache/doris/pull/69791), [#69190](https://github.com/apache/doris/pull/69190))
- An explicit `norms` index property takes precedence over `inverted_index_skip_norms_for_variant`. This lets individual VARIANT paths retain the length information needed for BM25 scoring. ([#71253](https://github.com/apache/doris/pull/71253))
- Keep numeric conditions in `SEARCH` on the inverted index and evaluate search predicates on rows retained by other scan filters. ([#70547](https://github.com/apache/doris/pull/70547), [#71400](https://github.com/apache/doris/pull/71400))
- Set `ann_index_build_threads_per_task` on the BE to limit threads per ANN index build. The default `-1` selects the budget automatically. More Merge-on-Write Top N queries can use ANN indexes when a segment’s delete-sign filter is redundant. ([#70542](https://github.com/apache/doris/pull/70542), [#70879](https://github.com/apache/doris/pull/70879))
- ANN queries can fall back to scanning when a segment lacks index data. Index loading failures such as I/O and memory errors are now reported to the caller. ([#70906](https://github.com/apache/doris/pull/70906))

### Query Execution and Statistics

- Batch row-ID reads for late materialization, reuse column-reader hints across adaptive batches, and skip NULL materialized fields when assembling VARIANT values. ([#69331](https://github.com/apache/doris/pull/69331), [#71670](https://github.com/apache/doris/pull/71670), [#70148](https://github.com/apache/doris/pull/70148))
- Decode constant geometries once in spatial predicates such as `ST_Contains`. Reduce memory use for grouped percentile calculations by allocating t-digest buffers on demand. ([#70595](https://github.com/apache/doris/pull/70595), [#71387](https://github.com/apache/doris/pull/71387))
- Reduce planning overhead by collecting plan transformation details only when tracing is enabled. Simplify joins whose conditions can never be true. ([#69055](https://github.com/apache/doris/pull/69055), [#71536](https://github.com/apache/doris/pull/71536))
- The linear sampling estimator skips the extra scan for frequent values and reports `hot_value` as NULL when those statistics were not collected. ([#69379](https://github.com/apache/doris/pull/69379))
- Control statistics collection with `statistics_sql_max_scanners_concurrency` and `statistics_sql_max_file_scanners_concurrency`. Both default to 1 per scan instance. `stats_fetch_queue_size` limits pending statistics cache loads to 100,000 by default. ([#71099](https://github.com/apache/doris/pull/71099), [#70838](https://github.com/apache/doris/pull/70838))
- Stop enumerating external file splits when a query finishes or is cancelled. `first_split_wait_timeout_ms` defaults to 30,000 ms. `split_producer_parallelism` limits Hive split producers per scan, with 0 retaining the existing limit. ([#70004](https://github.com/apache/doris/pull/70004))

### Storage, Ingestion, and Operations

- Reduce FE memory use by sharing `CloudReplica` routing identifiers. Clean up stale routes during replay and checkpointing. Use `cloud_tablet_rebalancer_stale_route_clean_start_time` and `cloud_tablet_rebalancer_stale_route_clean_end_time` to schedule the rebalancer’s cleanup window. ([#68950](https://github.com/apache/doris/pull/68950), [#69164](https://github.com/apache/doris/pull/69164))
- Reduce the default cloud snapshot polling interval (`cloud_snapshot_handler_interval_second`) from 3,600 to 10 seconds. Synchronize tablet metadata proactively after schema changes. ([#66972](https://github.com/apache/doris/pull/66972), [#66798](https://github.com/apache/doris/pull/66798))
- Avoid redundant S3 reads when peer data is available, defer detailed File Cache profiling until the scanner finishes, and correct peer I/O counters. ([#69802](https://github.com/apache/doris/pull/69802), [#70946](https://github.com/apache/doris/pull/70946), [#68999](https://github.com/apache/doris/pull/68999))
- Improve streaming job error messages, reduce redundant schema data in CDC offset journals, and avoid MetaService requests during streaming job replay. ([#68867](https://github.com/apache/doris/pull/68867), [#69169](https://github.com/apache/doris/pull/69169), [#69599](https://github.com/apache/doris/pull/69599))
- Reduce metadata requests when querying `information_schema.SCHEMATA` and avoid loading Iceberg views as tables. ([#70319](https://github.com/apache/doris/pull/70319), [#70812](https://github.com/apache/doris/pull/70812))
- Extend FE metadata for file-based TDE root keys to record the key file path and SHA-256 digest. The key material stays in memory. ([#71126](https://github.com/apache/doris/pull/71126))
- Update FE web dependencies and runtime images. Upgrade the bundled Bouncy Castle libraries to 1.87. ([#69282](https://github.com/apache/doris/pull/69282), [#69334](https://github.com/apache/doris/pull/69334), [#71070](https://github.com/apache/doris/pull/71070), [#70699](https://github.com/apache/doris/pull/70699))

## Bug Fixes


### Search and VARIANT

- Prevent unrelated Boolean branches from contributing to a document’s score. Keep `MATCH` and `SEARCH` predicates on the intended columns, and distinguish different `SEARCH` queries in the condition cache. ([#69160](https://github.com/apache/doris/pull/69160), [#69564](https://github.com/apache/doris/pull/69564), [#70896](https://github.com/apache/doris/pull/70896))
- Fix `score()` failures with `MATCH_PHRASE_PREFIX` and with `MATCH` on a VARIANT path missing from a segment. ([#69699](https://github.com/apache/doris/pull/69699), [#71063](https://github.com/apache/doris/pull/71063))
- Write sparse VARIANT V2 keys in byte order, read the exact sparse cell when promoting a path, and rebuild path components when assigning the root path. ([#70189](https://github.com/apache/doris/pull/70189), [#70355](https://github.com/apache/doris/pull/70355), [#71718](https://github.com/apache/doris/pull/71718))
- Preserve NULL checks when casting VARIANT to other types. Allow retries after memory limits interrupt reads of external VARIANT metadata. ([#70363](https://github.com/apache/doris/pull/70363), [#70758](https://github.com/apache/doris/pull/70758))
- Reject dotted VARIANT column names in `ALTER TABLE` and Decimal256 fields in VARIANT V2 templates. Quote predefined field comments correctly in generated SQL. ([#69077](https://github.com/apache/doris/pull/69077), [#69755](https://github.com/apache/doris/pull/69755), [#71007](https://github.com/apache/doris/pull/71007))

### Query Planning and Correctness

- Preserve column mappings when merging nested set operations and column order when a CTE repeats a column. Fix plan copying for scans with virtual columns. ([#69427](https://github.com/apache/doris/pull/69427), [#69676](https://github.com/apache/doris/pull/69676), [#69563](https://github.com/apache/doris/pull/69563))
- Preserve date arithmetic evaluation order and predicate semantics during inference. Keep existing filters when adding new predicates. ([#69577](https://github.com/apache/doris/pull/69577), [#70619](https://github.com/apache/doris/pull/70619), [#71074](https://github.com/apache/doris/pull/71074))
- Prevent invalid projection pushdown when a join condition uses a constant expression. Correct NULL-aware mark join results for empty correlated subqueries. ([#69814](https://github.com/apache/doris/pull/69814), [#70233](https://github.com/apache/doris/pull/70233))
- Correct planning for `DISTINCT` aggregates and preserve bucket keys during local shuffle for multi-stage distinct aggregation. ([#70198](https://github.com/apache/doris/pull/70198), [#70929](https://github.com/apache/doris/pull/70929))
- Keep lambda variables in scope during predicate pushdown, expression extraction, and filter collection above CTE consumers. ([#71430](https://github.com/apache/doris/pull/71430), [#71528](https://github.com/apache/doris/pull/71528))
- Preserve `DATE` types in runtime filters and fix a race when publishing merged filters. Read columns needed by cast predicates even when indexes answer other conditions on those columns. ([#69963](https://github.com/apache/doris/pull/69963), [#71329](https://github.com/apache/doris/pull/71329), [#71401](https://github.com/apache/doris/pull/71401))
- Fix plan traversal for table-valued function scans that use late materialization. ([#69006](https://github.com/apache/doris/pull/69006))
- Fix short-circuit point queries on columns added by light schema change, prevent missing rows in partial row-store tables, and avoid incorrect pruning of nested fields. ([#70597](https://github.com/apache/doris/pull/70597), [#71364](https://github.com/apache/doris/pull/71364), [#71393](https://github.com/apache/doris/pull/71393))
- Honor cancellation requests received before coordinator initialization. Keep paused queries waiting under process memory pressure before deciding whether to cancel them. ([#70857](https://github.com/apache/doris/pull/70857), [#67846](https://github.com/apache/doris/pull/67846))

### Functions and Data Types

- Preserve the sample that triggers `QUANTILE_STATE` conversion to a digest. Correct the number of bytes consumed when deserializing bitmaps. ([#69049](https://github.com/apache/doris/pull/69049), [#71424](https://github.com/apache/doris/pull/71424))
- Preserve regular expression anchors across repeated searches. Prevent crashes when `array_sort` receives an inconsistent lambda comparator. Return NULL for `element_at` on an untyped NULL container. ([#71367](https://github.com/apache/doris/pull/71367), [#71415](https://github.com/apache/doris/pull/71415), [#71388](https://github.com/apache/doris/pull/71388))
- Validate local year bounds for constant `TIMESTAMPTZ` output and preserve historical offsets with second precision. Fix shared-column handling in nullable `IF` expressions and preserve bound function signatures during INSERT constant folding. ([#71188](https://github.com/apache/doris/pull/71188), [#71535](https://github.com/apache/doris/pull/71535), [#71505](https://github.com/apache/doris/pull/71505))

### Lakehouse and External Data Sources

- New Paimon tables created by Doris default to `orc.timestamp-ltz.legacy.type=false` to avoid time shifts across JVM time zones. Explicit table and catalog defaults take precedence. Existing tables retain their encoding. ORC readers also normalize zero-offset time zones. ([#68924](https://github.com/apache/doris/pull/68924), [#69123](https://github.com/apache/doris/pull/69123))
- Fix Iceberg writes involving binary partition values that can be confused with NULL, nested partition source fields, and retries after an INSERT failure. Correct default-value handling when reading position deletes. ([#68873](https://github.com/apache/doris/pull/68873), [#66825](https://github.com/apache/doris/pull/66825))
- Restore access to tables in Iceberg JDBC V0 catalogs. Skip nested namespaces dropped during enumeration. Iceberg REST catalogs can authenticate again after HTTP 401 without restarting the FE. ([#69486](https://github.com/apache/doris/pull/69486), [#69628](https://github.com/apache/doris/pull/69628), [#70029](https://github.com/apache/doris/pull/70029))
- Refresh stale external table lookups. Isolate Iceberg manifest cache entries by inherited first row ID and use file-specific predicates for condition-cache lookups. Validate temporary GCS credentials before use. ([#69629](https://github.com/apache/doris/pull/69629), [#70157](https://github.com/apache/doris/pull/70157), [#71411](https://github.com/apache/doris/pull/71411))
- Validate Parquet page indexes before pruning and partial reads. Correct NULL handling during logical type conversion and accept additional Variant array layouts. Footer errors now identify the file and Variant field. ([#69092](https://github.com/apache/doris/pull/69092), [#69127](https://github.com/apache/doris/pull/69127), [#70439](https://github.com/apache/doris/pull/70439), [#71548](https://github.com/apache/doris/pull/71548))
- Fix missed rows and crashes when seeking through cached ORC filter results. Treat positive and negative zero as equal during Bloom filter pruning and avoid unsafe floating-point MIN/MAX shortcuts when NaN values may be present. ([#70319](https://github.com/apache/doris/pull/70319), [#70952](https://github.com/apache/doris/pull/70952), [#71411](https://github.com/apache/doris/pull/71411))
- Compare `VARBINARY` literals byte by byte as unsigned values, preserving significant trailing zeros. ([#68873](https://github.com/apache/doris/pull/68873))
- Correct timestamp handling in JDBC scans of MySQL, OceanBase, Oracle, and Presto. Read PostgreSQL array dimensions from metadata even for empty or all-NULL columns. Avoid BE crashes on `COUNT(*)` over schemas containing unsupported types. ([#68873](https://github.com/apache/doris/pull/68873), [#71025](https://github.com/apache/doris/pull/71025), [#71321](https://github.com/apache/doris/pull/71321))
- Preserve row counts for JSON and WAL scans that project no file columns. Release JNI resources after open or close failures. Builds without Azure support now report an unsupported operation instead of terminating the BE. ([#70319](https://github.com/apache/doris/pull/70319), [#71369](https://github.com/apache/doris/pull/71369), [#71626](https://github.com/apache/doris/pull/71626))

### Ingestion and Transaction Recovery

- Prevent an extra insert when another concurrent `CREATE TABLE AS SELECT` creates the table first. Finish load jobs for inserts with an empty source plan. Fix spurious partition errors from `INSERT OVERWRITE ... PARTITION(*)` on unpartitioned tables. ([#68881](https://github.com/apache/doris/pull/68881), [#70710](https://github.com/apache/doris/pull/70710), [#70953](https://github.com/apache/doris/pull/70953))
- Persist Routine Load jobs before scheduling them. Fix adaptive routing to random buckets for Stream Load and Routine Load. Refresh file metadata for S3 streaming sources. ([#68773](https://github.com/apache/doris/pull/68773), [#71327](https://github.com/apache/doris/pull/71327), [#69519](https://github.com/apache/doris/pull/69519))
- Reject malformed numeric HTTP headers without terminating the BE and report missing backends when planning Stream Load. ([#69081](https://github.com/apache/doris/pull/69081), [#70069](https://github.com/apache/doris/pull/70069))
- Recover pending Doris 4.0 VARIANT V1 WAL records after an upgrade and replay schema-change WALs containing duplicate column IDs. Separate Group Commit queues for different execution types. ([#70299](https://github.com/apache/doris/pull/70299), [#71145](https://github.com/apache/doris/pull/71145), [#71668](https://github.com/apache/doris/pull/71668))
- Preserve transaction metadata during precommit replay and resume publication of committed transactions. Preserve the original abort error and keep pending callbacks for committed DELETE operations. ([#69022](https://github.com/apache/doris/pull/69022), [#69657](https://github.com/apache/doris/pull/69657), [#71379](https://github.com/apache/doris/pull/71379))

### Materialized Views and Metadata

- Return zero for an empty `COUNT` rollup after materialized view rewrite. Preserve predicates derived from constants and retain child plans as rewrite candidates. ([#69072](https://github.com/apache/doris/pull/69072), [#69522](https://github.com/apache/doris/pull/69522), [#70933](https://github.com/apache/doris/pull/70933))
- Reanalyze partition expressions using materialized view output columns. Coalesce downstream `ON COMMIT` triggers during an upstream refresh. ([#71362](https://github.com/apache/doris/pull/71362), [#71533](https://github.com/apache/doris/pull/71533))
- `CREATE MATERIALIZED VIEW IF NOT EXISTS` skips an existing synchronous materialized view. The legacy metadata API returns schemas for asynchronous materialized views. ([#69439](https://github.com/apache/doris/pull/69439), [#70828](https://github.com/apache/doris/pull/70828))
- Rebuild view column lookups after metadata recovery. Read legacy `TIME` metadata as `TIMEV2` and invalidate query caches when replaying table changes. ([#69482](https://github.com/apache/doris/pull/69482), [#69877](https://github.com/apache/doris/pull/69877), [#70397](https://github.com/apache/doris/pull/70397))
- Fix concurrent partition metadata access and protect table metadata during UPDATE planning. Skip local callbacks when forwarding a request to the master FE fails. ([#69267](https://github.com/apache/doris/pull/69267), [#69973](https://github.com/apache/doris/pull/69973), [#70732](https://github.com/apache/doris/pull/70732))

### Storage and Compute-Storage Separation

- Keep cumulative compaction inputs mergeable after score trimming. Finalize index files after non-vertical compaction and release ANN build resources per segment. Preserve secondary index IDs during restore and clone. ([#67601](https://github.com/apache/doris/pull/67601), [#69933](https://github.com/apache/doris/pull/69933), [#70879](https://github.com/apache/doris/pull/70879), [#71603](https://github.com/apache/doris/pull/71603))
- Prevent lock inversion during delete bitmap checks. Split oversized delete bitmaps across metadata transactions to stay within transaction size limits. ([#69968](https://github.com/apache/doris/pull/69968), [#70653](https://github.com/apache/doris/pull/70653))
- Preserve File Cache disk-limit hysteresis across checks. Reclaim orphaned warmup state and keep mappings for recreated compute groups. Bound abort task submissions for unhealthy clusters. ([#68945](https://github.com/apache/doris/pull/68945), [#69495](https://github.com/apache/doris/pull/69495), [#68939](https://github.com/apache/doris/pull/68939), [#68947](https://github.com/apache/doris/pull/68947))
- Fix races involving pipeline task scheduling, task shutdown, and segment metadata. Guard runtime state access during teardown and route glibc allocation entry points through jemalloc. ([#68929](https://github.com/apache/doris/pull/68929), [#70637](https://github.com/apache/doris/pull/70637), [#70701](https://github.com/apache/doris/pull/70701), [#71390](https://github.com/apache/doris/pull/71390), [#70152](https://github.com/apache/doris/pull/70152))

### Authentication, Authorization, and Diagnostics

- Align authentication policy checks in MySQL and Arrow Flight SQL. Accept padded OIDC tokens sent by Connector/J. Flight SQL lists only authorized catalogs and returns metadata rows in protocol order. ([#71295](https://github.com/apache/doris/pull/71295), [#69714](https://github.com/apache/doris/pull/69714), [#71344](https://github.com/apache/doris/pull/71344))
- Apply configured SSRF checks to HTTP table-valued function metadata requests and Hive Metastore endpoints during catalog creation or alteration. Check whether UDFs are enabled before requesting a file checksum. ([#69742](https://github.com/apache/doris/pull/69742), [#70092](https://github.com/apache/doris/pull/70092), [#71261](https://github.com/apache/doris/pull/71261))
- Keep sensitive request data and credentials out of FE RPC, fragment execution, LakeSoul, and Hudi scanner logs. Correct argument quoting in profiling and Python tools. ([#69473](https://github.com/apache/doris/pull/69473), [#69480](https://github.com/apache/doris/pull/69480), [#69542](https://github.com/apache/doris/pull/69542), [#69736](https://github.com/apache/doris/pull/69736), [#70368](https://github.com/apache/doris/pull/70368))
- Refresh BE heartbeat connections after a hostname resolves to a new IP address. Fix FE request forwarding, checkpoint synchronization, and internal file access in HTTPS deployments. ([#69496](https://github.com/apache/doris/pull/69496), [#70472](https://github.com/apache/doris/pull/70472))
- Fix visible versions reported by `SHOW TABLETS` in compute-storage separation mode. Apply explicit ordering before pagination and honor `LIMIT 0`. `SHOW PROCESSLIST` reports the active compute group. ([#68949](https://github.com/apache/doris/pull/68949), [#71330](https://github.com/apache/doris/pull/71330), [#68948](https://github.com/apache/doris/pull/68948))
- Fix `SHOW ROW POLICY` when predicates use user variables. Run `SHOW WORKLOAD GROUPS` and local query paths of `SHOW PROC` on the receiving FE. SQL block rules account for limits applied by external file scans. ([#69899](https://github.com/apache/doris/pull/69899), [#70325](https://github.com/apache/doris/pull/70325), [#71226](https://github.com/apache/doris/pull/71226))
- Fix upgrades of the `audit_log` schema when adding `queue_time_ms`. Update scanner CPU and elapsed time counters before handing off a task so profiles capture the final measurements. ([#71338](https://github.com/apache/doris/pull/71338), [#71679](https://github.com/apache/doris/pull/71679))
