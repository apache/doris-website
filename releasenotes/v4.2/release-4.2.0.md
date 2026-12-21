---
{
    "title": "Release 4.2.0",
    "language": "en",
    "description": "Release notes for Apache Doris 4.2.0"
}
---

Apache Doris 4.2 continues to enhance AI search, agent observability, multimodal lakehouse capabilities, and real-time analytics. This release integrates Lance data access and search, introduces a new index structure to reduce storage costs and improve search for agent observability logs, and extends Iceberg V3 compatibility with enhancements to the Variant type and a new nanosecond timestamp type.

Doris 4.2 also adds Paimon writes and row-level modifications, Python user-defined functions, multimodal embeddings, and more granular cache and compute group management, enabling data ingestion, processing, search, and analytics within a single SQL engine.

## Hybrid Search

### Lance Data Access and Vector Search

As multimodal data volumes grow, many customers are moving data from dedicated vector databases to vector data lakes. A key reason is that exploratory analysis at scale requires more than vector search: it also requires lower data storage costs and more flexible ad hoc queries.

A vector data lake brings images, videos, text, vectors, and their business metadata together in the lake, providing a foundation for reducing duplicate storage and synchronization and allocating compute resources according to analytical needs. Lance is a widely used multimodal data lake solution that allows data collection, annotation, training, evaluation, and analysis to work with the same lake data. For example, an autonomous driving team might first filter samples by city, weather, collection time, and model version, then find video clips similar to a particular road scene, and join annotation and evaluation results to measure model performance across scenarios. An embodied AI team might filter trajectories by robot model, task type, and execution outcome, retrieve similar action clips, and analyze common characteristics of failed tasks. These ad hoc queries require flexible combinations of business filters, vector search, joins, and aggregations.

Doris introduces Lance Catalog for querying Lance datasets directly. Applications can use SQL to join multimodal lake data with Doris internal tables and other external data sources, providing a flexible query interface for unified data management. Current data access focuses on reading and search; writing Lance data is not supported.

For AI search, the Lance integration provides:

- **Vector nearest-neighbor search:** Use `vector_search()` to search vectors and return `_distance`. Distributed execution, candidate reranking, and filter pushdown are supported.
- **Multi-vector search:** Supports data rows containing multiple subvectors and queries composed of multiple subvectors. Results return the top K logical rows, making this suitable for retrieval that needs to preserve multiple local representations of a document.
- **Distance range search:** Single-vector queries can specify a distance interval with an inclusive lower bound and an exclusive upper bound. Combinations that cannot safely use an index fall back to an exact scan. Distance bounds are not yet supported for multi-vector queries.
- **Filter ordering:** Use `prefilter` to choose whether to filter before or after search, depending on filter selectivity and recall requirements.

Example:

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

Several autonomous driving and embodied AI companies already use Doris with Lance to manage multimodal data in a vector data lake and perform vector search and ad hoc analysis through Doris, supporting data exploration, sample selection, and model evaluation.

Documentation: [Lance Catalog and Vector Search](https://doris.apache.org/docs/4.x/lakehouse/catalogs/lance-catalog/).

Beyond vector search, Doris also supports full-text search and historical-version search on Lance data, allowing users to find data by text content and reproduce or compare search results against specific versions.

For text search and versioned data access, the Lance integration provides:

- **Full-text search:** Use `full_text_search()` to search Lance text columns and return `_score`. Filters, top K results, and pagination are supported. Applications can call the full-text and vector search interfaces separately to organize retrieval workflows as needed.
- **Historical-version reads:** Read data by version, time, tag, or branch, including versions managed by REST Namespace, to access datasets at different stages.
- **Historical snapshot search:** Both vector and full-text searches can target historical snapshots to reproduce results on a particular dataset, compare versions, or validate queries on experimental branches.
- **OSS storage access:** Adds OSS support, expanding storage access options for Lance data.
- **Enhanced type mappings:** Extends Arrow/Lance type mappings to read more data types.
- **Index inspection:** Provides `SHOW INDEX` and `lance_index_entries` to inspect existing indexes and their entries.

Documentation: [Lance Full-Text Search](https://doris.apache.org/docs/4.x/lakehouse/catalogs/lance-catalog/#full-text-search), [Time Travel](https://doris.apache.org/docs/4.x/lakehouse/catalogs/lance-catalog/#time-travel).

### BM25 Relevance Scoring Improvements

Full-text search now collects and shares BM25 statistics at the tablet level. Within a query, parallel scan tasks for the same tablet use the document count, average document length, and term document frequencies from that tablet's entire read range. This prevents scores for identical text from changing because of how scan tasks are divided.

This improvement gives document search, knowledge base retrieval, and log relevance ranking a consistent scoring basis when scan concurrency changes or execution moves to nodes with different CPU core counts, reducing ranking fluctuations caused by parallel scan partitioning. Statistics are collected once per tablet and reused by its scan tasks. Their scope remains a single tablet; global statistical normalization across tablets is not included.

Documentation: [BM25 Relevance Scoring Guide](https://doris.apache.org/docs/4.x/table-design/index/inverted-index/scoring/).

### Multimodal Embeddings and AI Function Batching

`EMBED` now supports image, video, and audio inputs. Users can describe file locations and content types in JSON and call the corresponding models from SQL to generate embeddings. AI functions support batched requests to reduce the overhead of per-row remote calls; the embedding batch size can be adjusted with `embed_max_batch_size`. AI RESOURCE also supports separate embedding properties for configuring invocation parameters for different models.

Documentation: [EMBED](https://doris.apache.org/docs/4.x/sql-manual/sql-functions/ai-functions/distance-functions/embed/), [AI Functions Guide](https://doris.apache.org/docs/4.x/ai/ai-function-overview/).

### Additional Search Enhancements

- **ANN indexes on primary key tables:** Unique Key Merge-on-Write tables now support ANN indexes, allowing continuously updated vector data to be maintained with the primary key model. Merge-on-Read tables are not supported.
- **Custom Chinese analyzers:** `ik_smart` and `ik_max_word` can now be used in [custom inverted index analyzers](https://doris.apache.org/docs/4.x/table-design/index/inverted-index/custom-analyzer/) to meet different Chinese tokenization granularity requirements.
- **Japanese tokenization with Kuromoji.** Choose `search`, `normal`, or `extended` mode to match parts of compound words or find inflected verbs by their base form. Kuromoji is off by default. Enable `enable_kuromoji_analyzer` on each BE and check that the dictionary files are present. See [Kuromoji for Japanese text](https://doris.apache.org/docs/4.x/table-design/index/inverted-index/overview/#kuromoji).

## Agent Observability

### SNII: An S3-Native Index Structure

A single agent request often involves multiple rounds of model inference, tool calls, and knowledge retrieval, producing large volumes of traces, prompts, responses, and intermediate results with varying structures. These records need long-term retention for evaluation and investigation, while also remaining quickly searchable across historical partitions during troubleshooting. At petabyte scale, storing data and indexes in S3 helps control retention costs. Reducing scattered requests, sequential waits, and unnecessary prefetching during cold index reads is essential to efficient historical log search. Drawing on experience managing petabyte-scale logs at foundation model and agent companies, Doris continues to improve low-cost storage and efficient retrieval for massive volumes of semi-structured data. Doris 4.2 introduces SNII, an S3-native inverted index format that reorganizes index layout and reads around object storage, keeping large volumes of historical traces searchable throughout long-term retention:

- **Sequential writes and on-demand opening:** The index uses an append-only layout that separates index location metadata from bulk postings data. A directory at the end of the file locates indexes for the target column or Variant subcolumn. Dictionaries and postings are read as needed by the query, without loading the entire index into memory.
- **Read ranges determined in advance:** A sampled term index and dictionary block directory locate target terms. Reads are reused when multiple terms map to the same dictionary block and batched when terms map to different blocks, reducing waits from sequential per-term lookups.
- **Inline postings for rare terms:** Sufficiently short postings lists are stored directly in dictionary entries, so matching document information is available when the dictionary is read. This eliminates separate remote requests for small postings blocks. It reduces additional reads; it does not mean that cold index opens or dictionary lookups require no I/O.
- **Windowed, on-demand reads for large lists:** A leading directory records each window's document boundaries, encoded length, and score upper bound, allowing the reader to locate data ranges for candidate documents. Document IDs, term frequencies, and positions can be read separately. Sparse candidates require only relevant windows, while dense candidates allow more windows to be read contiguously, balancing read volume and request count.
- **Staged range coalescing and concurrent reads:** Each query stage first determines the byte ranges it needs, merges adjacent ranges, and then reads independent ranges with bounded concurrency. Ordinary filtering reads document and term-frequency information; scoring queries read normalization information as needed. Phrase queries can first identify candidate documents and then read their positions, reducing access to irrelevant positional data.
- **Early rejection of absent terms:** A small Block-Split Bloom Filter that can remain in memory rules out absent exact terms. Filters unsuitable for memory residency fall back to dictionary lookup, avoiding extra remote access solely for filtering.

To use SNII, explicitly set the following table-level property in the `CREATE TABLE` statement:

```sql
PROPERTIES (
    "inverted_index_storage_format" = "SNII"
)
```

This property selects the inverted index storage format. Inverted indexes must still be defined on the relevant columns with `USING INVERTED`. SNII is disabled by default in Doris 4.2. Upgrading to Doris 4.2 does not automatically convert inverted indexes on existing tables to SNII.

In a benchmark with 70 billion agent log records, SNII achieved up to a 57.4× speedup over the previous index structure. Phrase queries and aggregations within time windows benefited particularly strongly.

| Test Case | V3 Time (seconds) | SNII Time (seconds) | Speedup |
| --- | ---: | ---: | ---: |
| Top N for a frequent term | 10.364 | 1.618 | 6.4× |
| Full-table search for a fixed ID with few matches | 421.000 | 21.095 | 20.0× |
| Top N for an exact phrase | 82.000 | 2.118 | 38.7× |
| Top N for a URL phrase prefix | 184.000 | 5.612 | 32.8× |
| Fixed-ID search within a 1-hour window | 15.496 | 0.677 | 22.9× |
| URL prefix search within a 2-second window | 53.856 | 1.771 | 30.4× |
| Aggregation within a 1-hour window | 43.038 | 0.750 | 57.4× |
| Top N for a phrase prefix | - | 41.230 | - |
| Top N for a phrase with rare terms | - | 41.855 | - |
| Top N for a phrase with moderately frequent terms | - | 70.000 | - |
| Full-table time-series aggregation | - | 135.000 | - |

Another representative benchmark used cold queries without writing data back to File Cache to compare the load on remote S3 storage. Remote I/O metrics were as follows:

| Metric | V3 | SNII | V3 / SNII Ratio |
| --- | ---: | ---: | ---: |
| Inverted index remote I/O requests | 297,925 | 2,991 | Approximately 99.6× |
| Inverted index remote bytes read | 1,163.77 MB | 318.68 MB | Approximately 3.65× |
| Cumulative Searcher Open time | 6,127 seconds | 37.97 seconds | Approximately 161.4× |
| Total query time | 43.172 seconds | 2.195 seconds | Approximately 19.7× |

For this representative query, inverted index remote read requests fell to approximately 1/99.6 of the previous level, remote bytes read to approximately 1/3.65, and total query time to approximately 1/19.7. Searcher Open is cumulative time, not the wall-clock duration of a single query, and cannot be added directly to total query time.

### Gram Indexes (Experimental)

On string columns with the `SNII` storage format, [Gram indexes](https://doris.apache.org/docs/4.x/table-design/index/inverted-index/gram-index/) can accelerate substring searches with `LIKE` and `REGEXP`. Doris uses fixed fragments of the pattern to select candidates, then evaluates the original expression to check each match. This feature is experimental. Compare query latency, index size, and write cost using a representative sample of your logs.

### Preserve Dots in VARIANT Keys

Set `variant_escape_dots_in_keys=true` when creating an OLAP table to distinguish dots in JSON keys from nested path separators. For `{"a.b":1,"a":{"b":2}}`, `v['a.b']` returns `1` and `v['a']['b']` returns `2`. Leave the feature off during a rolling upgrade. After upgrading all FEs, BEs, and the Meta Service in compute-storage decoupled deployments, enable `enable_variant_v2` first and then `enable_variant_escape_dots_in_keys`. See [Keep dotted keys distinct](https://doris.apache.org/docs/4.x/sql-manual/basic-element/sql-data-types/semi-structured/VARIANT/#keep-dotted-keys-distinct).

### Native UUID Type

Agent logs contain many UUID identifiers, such as session IDs and trace IDs. These values were previously stored as `STRING` or `VARCHAR`, with a standard UUID requiring 36 characters. As data grows, wider string keys consume more storage, index space, and intermediate computation memory, while sorting, hashing, and joins must process more bytes. These costs are particularly noticeable with high-cardinality primary keys and large-scale sorting.

Doris 4.2 introduces a native `UUID` type with a fixed 16-byte, 128-bit representation, allowing business identifiers to use a more compact form in storage and computation. Key capabilities include:

- **More compact primary and sort keys:** Supports single-column UUID keys, composite keys, and MOW Cluster Keys across Duplicate Key, Unique Key, and Aggregate Key table models, reducing the overhead of storing UUIDs as long strings.
- **Native comparison and hashing:** Supports equality and range comparisons, `ORDER BY` / Top N, `JOIN`, `GROUP BY`, and `COUNT DISTINCT`. Comparisons use unsigned 128-bit ordering, preserving the sort semantics of canonical UUID text.
- **Indexing and data distribution:** Integrates with Short Key indexes, Zone Maps, Bloom Filters, and non-tokenized inverted indexes, and supports HASH bucketing, so UUID fields can participate directly in lookups, pruning, and data distribution.
- **Generation and conversion:** Supports UUID v4 and v7 generation, version identification, and text conversion. Both standard hyphenated text and compact hexadecimal input are accepted; output uses the canonical lowercase format. The existing string-returning `UUID()` function remains compatible.

The benchmark compared native UUID values with canonical lowercase `VARCHAR(36)` values representing the same logical identifiers. Each target table contained 500 million random UUIDs:

| Test Case | VARCHAR(36) Time (seconds) | UUID Time (seconds) | Speedup |
| --- | ---: | ---: | ---: |
| `COUNT DISTINCT` | 146.502 | 54.022 | 2.71× |
| UUID equality lookup with a match | 1.580 | 0.452 | 3.50× |
| Hash join between a 500-million-row base table and a 1-million-row dimension table | 3.790 | 3.048 | 1.24× |
| First 100 rows ordered by UUID and row ID | 0.118 | 0.053 | 2.21× |

For storage, the size reported by `SHOW DATA` for a regular DUP table fell from 19.394 GB to 7.792 GB, a reduction of approximately 59.8%. In the sample using UUID as the MOW primary key, table size fell from 30.035 GB to 16.088 GB, a reduction of approximately 46.4%. These are measured sizes for entire tables with the corresponding layouts; they should not be interpreted as compression ratios for the primary key index alone.

In a repeat benchmark that inserted 500 million rows in a single statement into a table with a MOW Cluster Key, each type was tested three times. The median time was 130.402 seconds for UUID and 188.706 seconds for VARCHAR, a reduction of approximately 30.9%.

## Lakehouse

### Enhanced Iceberg V3 Compatibility

Building on existing Iceberg V3 support, Doris now reads Iceberg Parquet Variant data and writes Iceberg V3 Variant data, including top-level and nested Variant columns. Users can read and process these semi-structured values in Doris and write them back to Iceberg V3 tables, bringing logs, events, and AI data into lakehouse workflows.

#### Deletion Vector Read Optimizations

Building on existing support for Iceberg V3 deletion vectors, Doris further optimizes their reads and cache reuse. Decoded deletion vectors remain in Roaring compressed bitmap form, reducing the memory overhead of expanding them into lists of individual row positions. Depending on the scan path, reads either use the bitmap directly or expand only the deleted positions needed for the current row group. Combined with cache reuse within a query and the underlying File Cache, this reduces repeated decoding and remote reads, improving queries on lake tables containing deletion markers.

#### Variant Type Enhancements

Doris 4.2 further extends the analytical capabilities of the Variant type and supports interoperability with open lake formats such as Iceberg and Paimon. In addition to path-based reads, semi-structured data can now participate directly in joins, grouping, sorting, and window calculations. Users can analyze JSON documents and their fields with familiar SQL, reducing the need to flatten fields or convert types in advance for different queries.

Key enhancements include:

- **JOIN:** Use Variant values as equijoin keys to associate business identifiers in logs and events with other data. Null-safe equijoins are supported.
- **GROUP BY:** Group directly by Variant values or extracted fields—for example, to count requests by user, event type, or model identifier—with fewer explicit type conversions before grouping.
- **ORDER BY and Top N:** Sort Variant values directly and combine sorting with `LIMIT` to obtain top N results for semi-structured fields.
- **DISTINCT and set operations:** Supports `DISTINCT`, `COUNT(DISTINCT ...)`, and deduplicating set operations such as `UNION DISTINCT`, `INTERSECT`, and `EXCEPT` for counting distinct values or comparing datasets.
- **Window calculations:** Use Variant values for window partitioning and ordering to calculate row numbers, rankings, and other results within the same business key.

Equality comparisons and hashing use consistent semantics for Variant values: objects are not considered different solely because their fields appear in a different order. The `=`, `!=`, and `<=>` operators are supported. Ordering comparisons such as `>` and `<` on root Variant values still require conversion to a concrete type first.

#### TIMESTAMP_NS Nanosecond Timestamp Type

High-precision events, distributed traces, and device samples can produce multiple records within a single microsecond. Version 4.2 introduces `TIMESTAMP_NS`, which has a fixed precision of nine fractional digits and represents time as signed 64-bit nanoseconds since the Unix epoch. Existing `DATETIME`/`DATETIMEV2` semantics, with up to six fractional digits, remain unchanged.

Lakehouse reads and writes map Iceberg V3 `timestamp_ns` without a time zone to `TIMESTAMP_NS` and write Doris nanosecond timestamps back to the corresponding type, preserving nanosecond precision in nested fields. Iceberg nanosecond timestamp schemas require format version 3 and File Scanner V2.

The type integrates with type conversions, time functions, storage and indexes, partition pruning, aggregations, and joins. It also supports operations such as `ASOF JOIN` that require high-precision temporal alignment. Its range is approximately 1677 to 2262, making it suitable for time data that requires nanosecond precision and falls within that range.

```sql
SELECT CAST('2026-10-15 12:34:56.123456789' AS TIMESTAMP_NS);
```

Documentation: [Iceberg Catalog](https://doris.apache.org/docs/4.x/lakehouse/catalogs/iceberg-catalog/).

#### Iceberg Schema and Metadata Management Enhancements

Iceberg now supports schema changes for nested fields, including fields in structs, structs within array elements, and structs within map values. Iceberg V3 default handling further distinguishes `initial-default`, used when fields are missing from older files, from `write-default`, used when fields are omitted during writes, preserving read and write semantics across schema evolution.

The new `rewrite_manifests` procedure reorganizes Iceberg manifest metadata. Both Iceberg and Paimon external tables support modifying native table properties with `ALTER TABLE ... SET (...)`.

Documentation: [Iceberg Catalog](https://doris.apache.org/docs/4.x/lakehouse/catalogs/iceberg-catalog/).

### GCP IAM for Google Cloud Storage

Access Google Cloud Storage with Application Default Credentials (ADC), a Compute Engine instance identity, or service account impersonation without entering HMAC keys in SQL. Select `ANONYMOUS` explicitly for public objects. Storage vaults do not support anonymous access. See [GCP IAM configuration and examples](https://doris.apache.org/docs/4.x/lakehouse/storages/gcs/#gcp-iam).

### Paimon Writes and Row-Level Data Maintenance

Paimon also gains Variant read and write support, extending the flow of semi-structured values between Doris and open lake formats.

High-precision Paimon timestamp reads now map `timestamp(7)`, `timestamp(8)`, and `timestamp(9)` to `TIMESTAMP_NS`, avoiding truncation to microsecond precision. Doris `TIMESTAMP_NS` values are written as Paimon `timestamp(9)`.

Building on existing Paimon reads and database and table management, this release adds `INSERT INTO`, `INSERT OVERWRITE`, and schema evolution. Users can write Doris SQL results directly to Paimon and perform maintenance operations such as partition overwrites and adding or dropping fields. Writes support multiple primary key merge engines and bucket modes, processing data according to the semantics of each mode.

Paimon primary key tables also support `UPDATE`, `DELETE`, and `MERGE INTO` for merging incremental data, correcting data, and deleting records. Available operations depend on the Paimon merge engine and table options. Append-only tables do not support these row-level DML operations, and `UPDATE` cannot modify primary key columns.

```sql
MERGE INTO paimon_catalog.db.target t
USING source_updates s
ON t.id = s.id
WHEN MATCHED THEN UPDATE SET value = s.value
WHEN NOT MATCHED THEN INSERT (id, value) VALUES (s.id, s.value);
```

Documentation: [Paimon Catalog](https://doris.apache.org/docs/4.x/lakehouse/catalogs/paimon-catalog/).

### Parquet Read Optimizations

File Scanner V2 is introduced with improvements to decoding, filtering, and late materialization for lake queries:

- **Deferred reads based on filter results:** Complex residual predicates are processed in stages. Subsequent columns are read only for rows retained by the previous stage, and column initialization is deferred until page data is actually needed.
- **Vectorized decoding and dictionary filtering:** Optimizes fixed-width data decoding, NULL expansion, numeric and string dictionary filtering, and read paths for sparse Runtime Filter matches.
- **Finer-grained pruning and splitting:** Supports combined Page Index pruning and refines splits by Parquet row group on the BE, improving scan parallelism and task distribution.

### Parallel External Table Writes and Metadata Management

External table writes gain a data distribution framework that is aware of partitions and buckets. Iceberg distributes data according to actual partition transforms and allows increased write concurrency for hot partitions. For Paimon tables with fixed hash buckets, each partition-and-bucket combination is assigned to a single writer, balancing parallelism with write semantics. Cases unsuitable for concurrent routing, such as dynamic buckets, retain a safe execution path.

External metadata caches now support [memory-based management](https://doris.apache.org/docs/4.x/lakehouse/external-meta-cache-memory-management/). Global, catalog-level, or entry-level limits can be configured for caches that support size estimation, including Hive partitions, Iceberg tables/snapshots/manifests, and Paimon snapshots. This prevents individual large objects from consuming excessive FE heap memory when limits are based only on entry counts.

Other lakehouse enhancements include static partition overwrite for Hive, batch partition access through Hive Metastore, and integration with the Alibaba Cloud OSS Tables REST Catalog.

## Compute-Storage Separation

### Cross-Compute-Group Cache Reads and Table-Level Warmup

Adds [cross-compute-group Peer Cache read routing](https://doris.apache.org/docs/4.x/compute-storage-decoupled/file-cache/file-cache-peer-read/) and uses bRPC IOBuf attachments to reduce copying during Peer Cache data transfers. When multiple compute groups access the same data, they can reuse caches in other compute groups and reduce repeated object storage access.

Event-driven warmup now supports table-level granularity, using `ON TABLES` to specify `INCLUDE`, `EXCLUDE`, and wildcard rules. Asynchronous materialized views are also covered. Users can warm up only core query tables, reducing writes of unrelated data to the target compute group's cache.

### File Cache Writes and Caching Policies

Optional asynchronous File Cache writes allow cache persistence to run in background threads after an ordinary remote read completes, reducing the time query threads spend waiting for local cache writes. This capability is disabled by default. Explicit warmup and download operations retain synchronous completion semantics.

Caching policies are also more granular, with options to cache indexes only, stop populating the cache after remote scan volume exceeds a threshold, and skip cache writes during Top N late-materialization reads. These capabilities help protect hot cached data in clusters running both interactive queries and broad scans.

Documentation: [File Cache Management](https://doris.apache.org/docs/4.x/compute-storage-decoupled/file-cache/file-cache/).

### Memory Optimizations for Large-Scale Metadata

For deployments with many tablets and multiple compute groups, Doris continues to reduce duplicate objects in `CloudReplica` and routing indexes, reuse identifiers, and promptly release auxiliary data for completed scheduling tasks.

A production metadata image used for a targeted benchmark contained 4,197,906 replicas and 62,708,955 routing entries. Sharing routing identifiers reduced live heap memory after forced GC from approximately 15.31 GB to 8.54 GB, a reduction of 44.2%. This is the result of one specific optimization on that metadata image, not a fixed benefit for every cluster.

### MetaService Rate Limiting and Compute Group Assignment

Adds system-level MetaService rate limiting, rate limiting for RPCs from FE and BE to MetaService, and dry-run observability. Operators can observe the impact before actually limiting requests, helping control peak metadata access pressure.

Streaming Job, Routine Load, and asynchronous materialized views can explicitly specify `compute_group`, allowing ingestion and background refresh tasks to use compute resources assigned by business workload.

### Grouped Compaction Within a Single Rowset

In compute-storage separation mode, a rowset can contain many segments. Version 4.2 supports compacting segments in groups and using the non-overlapping relationship within each group during reads, reducing the memory pressure of processing many segments at once.

## Other Enhancements

### Python UDFs, UDAFs, and UDTFs

Adds support for Python scalar, aggregate, and table functions. Users can incorporate Python logic into SQL queries and ETL workflows for data cleansing, feature computation, custom aggregations, and expanding one row into multiple rows.

Function implementations support both inline code and module-based organization. Users can also query Python environment and package information to manage runtime dependencies.

Documentation: [Python User-Defined Functions](https://doris.apache.org/docs/4.x/query-data/udf/python-user-defined-function/).

### OceanBase CDC and Incremental Synchronization Enhancements

Building on real-time synchronization from MySQL and PostgreSQL, this release adds an OceanBase CDC source in MySQL compatibility mode. It supports an initial full load and multiple incremental starting positions, extending real-time analytics pipelines from operational databases to Doris.

MySQL and PostgreSQL CDC gain schema change handling, starting-position configuration, and SSL support. The snapshot phase improves asynchronous splitting and split scheduling across multiple tables. The incremental phase reuses CDC readers and preserves BE execution affinity, reducing the overhead of periodically reestablishing connections and locating log positions.

Synchronization jobs also gain per-job visibility into latency, progress, and errors, making it easier to identify source-side backlogs, track snapshot progress, and diagnose failures.

MySQL, PostgreSQL, and OceanBase CDC jobs that create tables automatically now support [changing the set of synchronized tables](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-overview/#change-include-tables). After the job commits an incremental offset, pause it, submit the complete `include_tables` list with `ALTER JOB`, and resume the job. New tables start with a snapshot. Retained tables continue from the committed offset. Removing a table leaves its existing target data intact.

Documentation: [OceanBase CDC](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-oceanbase-database/), [MySQL CDC](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-mysql-database/), [PostgreSQL CDC](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-postgresql-database/).

### S3 Streaming Ingestion

S3 streaming ingestion now provides three explicit discovery modes: the default `ORDERED_LIST` scans incrementally in object-key order; `ONE_TIME` loads matching existing files and terminates when complete; and `NOTIFICATION` discovers new objects through AWS S3 `ObjectCreated` events and a dedicated SQS queue.

Notification mode can discover new objects whose keys sort before the current cursor and acknowledges messages after the ingestion transaction commits. It also exposes the approximate message backlog and the source event time associated with the most recent commit. This mode consumes only queue notifications and does not backfill historical objects. Objects must remain unchanged until ingestion completes.

Documentation: [S3 Event Notification Ingestion](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-s3-notification/), [S3 One-Time Ingestion](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-s3-one-time/).

### Write Optimizations

MemTable supports adaptive write buffer sizing to reduce the creation of small segments when memory allows. In compute-storage separation mode, ingestion into randomly bucketed tables gains adaptive routing, and the S3 write path improves backpressure control to balance ingestion throughput and resource usage.

Stream Load adds ZSTD compression support. Stream Load and Routine Load can use internal custom `ENCRYPTKEY` definitions to execute `AES_ENCRYPT`.

### Point Query Memory Optimizations

Point queries reduce repeated transmission of query contexts and shrink the reserved block pool in short-circuit query contexts, lowering cache usage for wide tables and large numbers of connections.

In a production point-query workload with approximately 80 columns and 8,000 client connections, `LookupConnectionCache` memory on a single BE fell from approximately 10 GB to 1.8 GB. This result applies only to that workload and cache component; it does not represent an equivalent reduction in total BE memory.

### More Granular Resource Management and Observability

[Workload Policy](https://doris.apache.org/docs/4.x/sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY/) supports matching by username and triggering query termination based on remote bytes scanned, making broad object storage scans easier to manage. [SQL Block Rule](https://doris.apache.org/docs/4.x/admin-manual/workload-management/sql-blocking/) adds partition-filter requirements to help restrict queries that lack partition predicates.

Compaction gains task-tracking system tables and HTTP APIs, along with [SQL commands for table-level FULL compaction and tablet-level compaction](https://doris.apache.org/docs/4.x/sql-manual/sql-statements/table-and-view/data-and-status-management/COMPACT-TABLE/). Operators can initiate, inspect, and troubleshoot compaction tasks more directly.

The [INDEX_DISK_USAGE](https://doris.apache.org/docs/4.x/sql-manual/sql-functions/table-valued-functions/index-disk-usage/) table-valued function reports the disk space used by inverted and ANN indexes by tablet, rowset, or segment. **Use it with care on large tables.** It reads index file metadata, so start with a small number of partitions using `partitions`. Enable `position_detail` only when you need to examine SNII position data.

The new [`information_schema.extensions`](https://doris.apache.org/docs/4.x/admin-manual/system-tables/information_schema/extensions/) table lists engine extensions loaded on the current FE and their versions. Audit logs add `queue_time_ms`, while query execution progress, per-task Routine Load metrics, and version labels are enhanced to help distinguish resource usage for queuing, execution, and background tasks.

### Keeping Query Auditing Enabled

To [keep MySQL query auditing enabled](https://doris.apache.org/docs/4.x/admin-manual/audit-plugin/#keeping-query-auditing-enabled), set `query_audit_always_on = true` in `fe.conf` on every FE and restart each FE. The setting defaults to `false`. When enabled, query auditing cannot be turned off at runtime.

### Client Compatibility

Improves compatibility with MySQL 9 clients and Connector/J. Arrow Flight SQL adds single-row scalar parameter binding for prepared queries, including repeated execution and NULL parameters. Queries that must be forwarded to the Master FE do not yet support these bound parameters.
