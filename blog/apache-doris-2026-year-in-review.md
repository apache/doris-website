---
title: 'Apache Doris 2026 Year in Review'
summary: 'See what 272 contributors built across 30 releases, from trace search to lakehouse updates.'
description: 'Explore Apache Doris 4.1 and 4.2, hybrid search, real-time ingestion, Iceberg and Paimon updates, and stories from the Doris community in 23 cities.'
picked: "true"
order: "1"
keywords:
  - 'Apache Doris 2026'
  - 'real-time analytics'
  - 'hybrid search'
  - 'agent observability'
  - 'lakehouse analytics'
  - 'Apache Doris community'
date: '2027-01-01'
author: 'Apache Doris · Mingyu Chen'
tags:
  - 'Top News'
image: '/images/blogs/apache-doris-2026-year-in-review/cover.jpg'
---
<!--
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements. See the NOTICE file
distributed with this work for additional information
regarding copyright ownership. The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License. You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied. See the License for the
specific language governing permissions and limitations
under the License.
-->

*What we built together*

In 2026, **272 people** had pull requests merged into the Apache Doris repositories. Many more gave talks, organized meetups, and helped newcomers get started. Together we published **30 releases** and met in person in **23 cities**, from Singapore in January to Astana and Chongqing in December.

## What Is Apache Doris

If you are new to Apache Doris, here is a short introduction.

Apache Doris is an **open-source real-time analytical and search database** and a top-level project of the Apache Software Foundation. Applications, analysts, and AI agents can analyze and search data in one engine, whether the data has just been written or has been sitting in a data lake for years. As data grows, you scale out by adding machines, and a single cluster can store petabytes. Doris is compatible with the MySQL protocol, and you query it with standard SQL.

Apache Doris has three main technical capabilities.

![Apache Doris supports real-time analytics, hybrid search, and analytics on lakehouse tables.](/images/blogs/apache-doris-2026-year-in-review/what-is-doris.jpg)

**Real-Time Analytics.** Doris ingests and updates data in real time. Data that upstream systems have just produced [can be queried in Doris within seconds](https://doris.apache.org/docs/4.x/data-operate/import/load-best-practices#flink-end-to-end-latency). You can use a primary key to replace a row, update a few columns, or delete the row. The next query sees the change once it is committed. Messages from Kafka, and inserts, updates, and deletes from databases such as MySQL, can stream in continuously while queries run, with little effect on query speed. For interactive workloads, Doris can return results in under a second even when many people query at once.

**Hybrid Search.** Structured fields, text, JSON, and vectors can live in the same table, and **one SQL statement can search them all**. Structured fields give you exact filters, text is matched by keyword, and vectors find content with a similar meaning. With the `VARIANT` data type, you can query fields in JSON without defining each one in advance. You can combine these conditions, sort the results by relevance, and go on to join and aggregate them. The search and the analysis use the same copy of the data.

**Open Data Warehousing.** Doris can query data in open lake formats such as Iceberg, Paimon, Hudi, and Lance directly, **without loading it first**. It automatically caches the data you query often, so repeat queries are faster. A complex join across many large tables can be written as one SQL statement and run as is, which saves you from building a wide table beforehand. Lake tables can also be joined with Doris's own tables. For recurring data processing, define an asynchronous materialized view in SQL. Doris refreshes the result on the schedule you set and, for supported partitioned tables, can refresh just the partitions that changed. Doris can handle lightweight ETL on its own, without a separate scheduling system.

In practice, teams use real-time analytics for **dashboards, dynamic pricing, risk control, and recommendations**. When an order or a stock level changes, the numbers people see and the decisions they make follow seconds later. AI agents, knowledge base Q&A, and log troubleshooting rely mostly on hybrid search. One query can apply permissions, time, keywords, and meaning together, so nobody has to piece results together from a search engine, a vector database, and an operational database. With lakehouse analytics, reports, ad hoc analysis, and data processing run directly on the lake, with one less copy to store and no sync job to wait for. Some workloads need several of these capabilities. An agent, for example, may finish looking up its material and then need to compute a current metric, and it can do both in the same engine.

## What Changed in 2026

**Real-time, beyond the table.** In 2026, Doris made it easier to search and analyze more kinds of data and to get results faster wherever that data lives. Try all eight examples and open the full list of feature guides in the [interactive 2026 recap](/community/recap/2026/).

![An order becomes visible after an ingestion delay. Query time determines how quickly the reader sees the result.](/images/blogs/apache-doris-2026-year-in-review/real-time.jpg)

The issues people opened on GitHub reflected both needs. In 2026, roughly three times as many issues mentioned full-text search or inverted indexes as in 2025. Mentions of VARIANT, Iceberg, and compute-storage separation or object storage grew at similar rates.

At the start of 2026, we called our roadmap [Scale Intelligence, Accelerate Insights](https://github.com/apache/doris/issues/60036). The two halves of that title describe what changed. An engineer can now find a word anywhere in an agent trace, even when each tool records errors in a different field. A query running on a new machine can read data that another machine already has in its cache.

## Part 1 · Search and Analyze More Kinds of Data

*Scale Intelligence* starts with the data an analyst or an AI agent needs to answer a question. Much of it comes in forms that are hard to fit into a fixed set of columns. An agent can leave a deeply nested JSON record at each step. Customers of a SaaS product add fields to their own business data whenever they like. Documents and chat logs are long passages of text, and the cameras on a car record images and video.

![Pip points to four examples of data Doris can search, from agent traces and JSON to text, vectors, and media.](/images/blogs/apache-doris-2026-year-in-review/data-types.jpg)

When fields keep changing, it is hard to define them all in advance. Someone looking for a particular record may remember a single keyword or have only a rough description. Many teams add another system for each new kind of data. The same data then has to be kept in sync across several systems, and answering one question can mean querying several of them.

In 2026, working with this data became much closer to working with ordinary tables. You can **search, filter, join, and aggregate the data in SQL** as soon as it is available.

### See Every Step an Agent Takes

Once an agent is in production, the hard part is knowing whether it is doing the right thing. In November and December, LangChain [surveyed 1,106 professionals](https://www.langchain.com/state-of-agent-engineering?report=2027). It found that 87% of teams run evaluations on their agents, but only 12% are very confident that they would quickly detect a drop in quality in production. The report also notes that some agents work for hours or even days and leave traces too long for a person to review by hand.

An agent trace records the steps in a run, including **prompts, tool calls, responses, and errors**. An agent can run from start to finish without an error and still give the wrong answer, and finding the step that went wrong means digging through its trace. Traces are deeply nested JSON. Each new tool adds a few more fields, and long prompts and responses are mixed in. What just happened has to be searchable right away. Traces from months ago have to be kept as well, because evaluations use them too. At this volume, object storage is the economical choice, but it copes badly with large numbers of small reads.

StepFun, an AI company that develops large language models, built its [agent observability platform](https://doris.apache.org/blog/how-stepfun-built-agent-observability-platform-with-apache-doris/) on Doris. Its algorithm engineers used to investigate problems through logs and trajectory files, which made it hard to compare different versions of an agent. **The platform stores petabytes of trace data, ingests gigabytes per second, and makes new traces searchable within seconds.**

One tool might record `timeout` in a `message` field and another in a `details` array. Searching just `message` misses the second failure. With a values index on the whole VARIANT column, **`payload MATCH_ANY 'timeout'` finds both** without requiring you to name either field.

![One search for timeout finds two matches, one in the message field and one inside the details array.](/images/blogs/apache-doris-2026-year-in-review/agent-traces.jpg)

The values index uses SNII, a new inverted index format designed for object storage. **SNII combines small reads into larger requests.** In a separate test on 70 billion agent log records, searching for a fixed ID within a one-hour window took 15.5 seconds with the previous format and [0.68 seconds with SNII](https://doris.apache.org/releases/v4.2/release-4.2.0/).

**Main features**

- **New** · [VARIANT values index for JSON](https://doris.apache.org/docs/4.x/table-design/index/inverted-index/variant-values-index). Search values across fields and arrays with one index. This experimental feature requires SNII.
- **New** · SNII index format for object storage. Read the index dictionary and postings on demand. Enable SNII when you create the table.
- **New** · Litefuse integration. Store agent traces in Doris, replay them in Litefuse, and score the results.
- **Enhanced** · OpenTelemetry integration. Send logs and traces to Doris through the OpenTelemetry Collector.

### Let Every Customer Shape Their Own Data

The Iceberg v3 specification defines a VARIANT type for semi-structured data. [Amazon S3 Tables added support for it in September](https://aws.amazon.com/blogs/aws/amazon-s3-tables-now-support-all-apache-iceberg-v3-data-types/), so events with different structures can go into one table without predefined fields. This is especially useful when customers decide which fields their application needs.

HubSpot's CRM is a typical example. Customers can define their own objects and properties, and some have thousands of properties on a single object type. An analytical query often has to filter on those properties and match text, then join contacts, companies, and deals before aggregating the result. A single query often contains around 10 joins.

HubSpot groups properties by type and maps them to fields in a VARIANT column. Doris can store these fields as typed columns and index them individually. HubSpot now runs analytical queries on CRM objects across [33 clusters worldwide](https://doris.apache.org/blog/hubspot-apache-doris-search-analytics/). **Median (P50) backend latency fell from about 1.8 seconds to about 500 milliseconds**, and the time users wait fell from about 2 seconds to about 1 second. About 90% of the 120,000 write requests the system receives each second update existing records.

Doris automatically extracts frequently used JSON fields into columns. On a table with thousands of columns, the cost of opening a data file used to depend on the width of the entire table. The V3 storage format **loads metadata only for the columns a query reads**. In a test on a table with 7,000 columns, [opening 10,000 data files (segments)](https://doris.apache.org/docs/4.x/table-design/storage-format) took 4 seconds with V3, down from 65 seconds with V2.

![When a query selects one column, V2 loads metadata for every column while V3 loads only the selected column’s metadata.](/images/blogs/apache-doris-2026-year-in-review/wide-json.jpg)

For workloads that mostly write or retrieve whole documents, DOC mode takes a different approach. It keeps a copy of the document and **defers field extraction until compaction**. This speeds up ingestion and avoids rebuilding the document from thousands of columns on each read, at the cost of extra storage.

**Main features**

- **New** · Wide-table storage format V3. Choose V3 when creating a table to load column metadata on demand.
- **New** · [DOC mode for VARIANT](https://doris.apache.org/docs/4.x/sql-manual/basic-element/sql-data-types/semi-structured/variant-workload-guide#doc-mode-template). Defer field extraction and retrieve whole documents without reconstructing them from individual columns.
- **New** · VARIANT columns in Iceberg v3. Read and write VARIANT data in Parquet files. Writes require unshredded values.
- **Enhanced** · VARIANT type. Use JSON values directly in equality joins, grouping, and sorting. For internal tables, set `enable_variant_v2 = true` on the frontend. It is off by default.

### Search by Keyword, Meaning, and Filter at Once

Demand for search grew noticeably in 2026, and it no longer comes only from people. A person searches once, sees a good result, and stops to read it. An agent rephrases its query based on what it just found and searches again. [One study](https://arxiv.org/abs/2601.17617) of 14.44 million search requests from agents found an average of 3.6 searches per session, and most follow-up searches came within a minute of the previous one.

There is more than one way to search, too. Sometimes you remember a few letters of a name, sometimes a keyword, and sometimes only the general idea. A common setup sends keywords to a search engine and semantic queries to a vector database, then goes back to the operational database to check permissions and time. All three copies of the data have to stay in sync. A copy that falls behind returns outdated results, and a copy that misses a change no longer matches the others.

Using only one kind of search often gives the wrong results as well. ByteDance built a system on Doris that [searches 1 billion resumes](https://doris.apache.org/blog/bytedance-hybrid-search-usecase/). Suppose a recruiter is looking for Python developers in San Francisco with at least 5 years of experience. A vector search alone can return a strong match in Seattle even though the job requires someone in San Francisco. In this system, location and seniority are filters, `Python` is matched as a keyword, and what remains is ranked by meaning, all in one SQL statement. In ByteDance's own tests, **the share of relevant results for queries requiring exact matches rose from 58% to 94%**. The whole search system runs on a single server and returns 95% of queries within 0.4 seconds.

![The resume search filters by city and skill before ranking the remaining candidates by similarity.](/images/blogs/apache-doris-2026-year-in-review/hybrid-search.jpg)

The new **IVF On-Disk** index keeps most of its data on disk and loads frequently used entries into a cache. Vector indexes also work on primary-key tables that receive continuous updates. In a separate vector search benchmark with 1 million vectors, a machine with 16 cores and 64 GB of memory [reached 900 queries per second](https://doris.apache.org/releases/v4.1/release-4.1.0) at 97% recall, four times the throughput of the earlier index implementation.

**Main features**

- **New** · IVF On-Disk. Keep inverted lists on disk and cache frequently accessed entries.
- **Enhanced** · Vector index. Build vector indexes on primary-key tables that receive continuous updates.
- **Enhanced** · [Hybrid search](https://doris.apache.org/docs/4.x/key-features/hybrid-search). Combine exact filters, keyword matching, and vector ranking in one SQL statement.

### Ask Questions of Images, Video, and Audio

In January, NVIDIA released an open dataset with [more than 1,700 hours of driving data](https://nvidianews.nvidia.com/news/alpamayo-autonomous-vehicle-development). It includes rare and complex road situations, which matter a great deal when training autonomous driving models. Once you have the data, you still have to find the clips you need.

An engineer might need a nighttime scene with pedestrians that looks like one the model misread. Engineers have to pick those scenes out of hundreds of millions of video clips and assemble them into a new training set. At [one autonomous driving company](https://doris.apache.org/blog/autonomous-driving-multimodal-search/), labels were kept in a data warehouse, feature vectors in a vector database, and vehicle and sensor information in a search engine, so finding a scene meant going back and forth among three systems. With **tags, text, and image vectors** searchable together in Doris, **query times dropped from minutes to seconds**. The system handles close to 1,000 queries per second and searches nearly 1 trillion records in a seven-day window.

![A search in Lance combines a nighttime filter with an example image of a pedestrian to find a matching video clip.](/images/blogs/apache-doris-2026-year-in-review/multimodal-search.jpg)

In 2026, Doris gained direct access to Lance datasets. Lance is a lake format that can store images, video, vectors, and metadata together. **You can run vector search and full-text search on this data, and join it with business tables, without loading it into Doris.** In a separate benchmark, we tested Lance queries on 1 billion autonomous driving records. A vector search with 4 filters that returned 20,000 results [took 2.32 seconds](https://doris.apache.org/blog/apache-doris-lance-vector-search) at 95% recall, with caches enabled and no concurrent queries. To generate vectors for images, video, and audio, call `EMBED` in SQL.

**Main features**

- **New** · [Lance Catalog](https://doris.apache.org/docs/4.x/lakehouse/catalogs/lance-catalog). Query Lance datasets directly. The catalog is experimental and read-only.
- **New** · Hybrid search on Lance. Run filtered text or vector searches in Lance and join the matches with business data in Doris.
- **Enhanced** · `EMBED` for images, video and audio. Generate embeddings for media as well as text in SQL.

## Part 2 · Get Results Faster, Wherever Data Lives

*Accelerate Insights* covers two kinds of delay. How long does it take for a change to become visible? Once the data is available, how long does the query take?

![Four ways to shorten waits include syncing changes, updating lake tables in place, sharing caches, and spilling to disk.](/images/blogs/apache-doris-2026-year-in-review/speed.jpg)

An order can change in the operational database while a dashboard still shows its old status. A team may spend hours copying lake data before it can run a query. A machine added to handle a peak starts with an empty cache. And a batch job can run out of memory after hours of work.

In 2026, Doris added ways to follow changes at the source, update lake tables in place, share cached data, and finish large jobs with limited memory.

### Keep Results in Step with the Business

A report that arrives ten minutes late usually causes little trouble. When a price updates ten minutes late, customers see the wrong price. Among the users who shared their work with the community in 2026, some use query results from Doris to set product prices, and others use them to recommend destinations to passengers. For them, results have to keep up as soon as the data changes.

At [Silpo](https://doris.apache.org/blog/silpo-real-time-retail-pricing-apache-doris/), a Ukrainian supermarket chain, prices change many times a day. Promotions start and end, and the products each store carries that day change too. Changes flow through Kafka and Flink into Doris, where the pricing engine recalculates about 15 million prices per run. **A run used to take about 10 minutes and now takes about 75 seconds**, and none of the 286 recorded runs failed.

GreenSM (also known as Xanh SM), a Vietnamese EV ride-hailing platform, recommends destinations to its passengers. In [a conversation that inspired the project](https://doris.apache.org/blog/xanhsm-with-apache-doris), a colleague pointed out that the popular destinations in other ride-hailing apps almost never changed. [The system](https://apache-doris-summit.org/watch/real-time-recommendations) now **writes more than 1 million records per second and answers queries in under 100 milliseconds**.

For other businesses, the hard part is volume. Data keeps coming in, and queries still have to stay fast. A delivery company keeps a record for every parcel, and from pickup to delivery its status, route, and exception flags keep changing. ZTO Express, one of the largest express delivery companies in Asia, uses Doris to analyze these shipment records, which receive about 500 million updates a day. The changes [can be queried within seconds](https://doris.apache.org/use-cases/customer-facing-analytics). **Filtering shipments on several conditions used to take more than 1 minute and now takes less than 1 second.** Timeouts on critical queries fell from 30% to under 5%.

When traffic on the PlayStation Network suddenly rises, engineers at Sony Interactive Entertainment need to find out right away where it is coming from and where it is going. That is also when the most data is arriving. Their previous database would throttle writes at such moments, and queries would time out. [With Doris](https://apache-doris-summit.org/watch/million-rows-per-second), **dozens of nodes around the world can ingest, aggregate, and query at the same time**, with no noticeable slowdown in queries. Some sites have room for only one server, so the team tested how fast a single server could ingest data. After tuning, it reached 1.4 million rows per second, with more than 60 columns in each row.

Silpo, GreenSM, and ZTO Express use message queues and Flink to bring data into Doris. For teams that need to replicate database tables directly, **one `CREATE JOB` statement** can now create the target tables, load existing rows, and follow changes from MySQL or PostgreSQL. The job follows the MySQL binlog or the PostgreSQL write-ahead log. You can also choose to follow only new changes.

![One CREATE JOB statement loads a MySQL snapshot into Doris and then streams subsequent changes.](/images/blogs/apache-doris-2026-year-in-review/continuous-load.jpg)

For files arriving in S3, a notification sent to **a dedicated Amazon SQS queue** tells Doris which new object to load. The job reads the file directly from S3. Files already in the bucket need a separate initial load.

**Main features**

- **New** · [Database sync with `CREATE JOB`](https://doris.apache.org/docs/4.x/data-operate/import/import-way/streaming-job/continuous-load-overview). Use one streaming job to replicate tables from MySQL or PostgreSQL. This experimental feature also supports OceanBase in MySQL compatibility mode.
- **New** · S3 notification ingestion. Load new files in response to S3 events delivered through SQS. This feature is experimental.

### Query and Update the Lake Without Moving the Data

Paimon 2.0, released in August, can [build vector indexes directly on its tables](https://paimon.apache.org/docs/2.0/multimodal-table/global-index/vector/), so vectors no longer have to be stored apart from business data.

Kwai, the short-video company, had 128 million vectors to search, each with 2,048 dimensions. The usual approach would be to sync the vectors, filter fields, and result fields to a separate vector database. The sync job would then have to keep running, and permissions would have to be managed on both sides. Kwai left everything in Paimon tables, about 1.1 TB in all, and [searches it directly with Doris SQL](https://doris.apache.org/blog/kwai-paimon-vector-search-apache-doris/). **Finding the 100 most similar vectors and returning their IDs takes 1.8 seconds, at 97% recall.**

For reports and analysis, the data is often already in Iceberg, Paimon, or Hive, where several engines share it. Making another copy to speed up queries adds a delay, and it leaves one more copy to reconcile. JD.com uses Doris to query lake data in place. It runs [millions of queries a day](https://doris.apache.org/blog/jd-apache-doris-lakehouse-query-optimization) that scan petabytes of data, and **about 20% of those queries come from AI agents**.

In Xiaomi's advertising business, detailed data used to be rolled up by the hour and then imported into Doris on a schedule, and engineers had to build and maintain the scheduling jobs themselves. Now they [define a materialized view](https://doris.apache.org/blog/xiaomi-unified-usecase), and Doris reads the data from the lake, aggregates it, and refreshes the result on schedule.

Doris SQL can now **update, delete, or merge rows in Iceberg and supported Paimon primary-key tables**. For example, one `MERGE INTO` statement can update an order, delete a canceled order, and insert a new one. Other orders remain unchanged.

![MERGE INTO can change individual rows in Iceberg tables or supported Paimon primary-key tables.](/images/blogs/apache-doris-2026-year-in-review/lakehouse-updates.jpg)

Repeat queries also benefit from caching. Doris can reuse **Iceberg manifest entries** when it plans a query and cached Parquet pages when it reads the data. The new Parquet scanner is enabled by default.

**Main features**

- **New** · [Row-level changes in Iceberg](https://doris.apache.org/docs/4.x/lakehouse/catalogs/iceberg-catalog#merge-into). Use `UPDATE`, `DELETE`, and `MERGE INTO` on Iceberg tables with format version 2 or later. These operations are experimental.
- **New** · Row-level changes in Paimon. Modify rows in supported primary-key tables. The merge engine determines which operations are available.
- **Enhanced** · Metadata cache. Reuse Iceberg manifest entries when planning subsequent queries.
- **Enhanced** · Data cache. Reuse remote file blocks on local disk and Parquet pages in memory.

### Skip the Cold Start on Object Storage

In March, the Kafka community [voted to accept KIP-1150](https://cwiki.apache.org/confluence/display/KAFKA/KIP-1150%3A+Diskless+Topics), a proposal for diskless topics that write data directly to object storage and use local disks for caching.

With compute-storage separation in Doris, data stays in object storage such as S3. You can add machines during a traffic spike and remove them when demand falls. A newly added machine starts with an empty cache, even if a neighboring machine has already read every block the query needs.

Peer Read lets a machine fetch a missing block from another node, even one in a different compute group. When a candidate is available, Doris gives it a **20 ms head start** by default. If the peer has not responded by then, Doris also requests the block from object storage and uses the first response. With no candidate, Doris goes straight to object storage.

![After a local miss, Doris tries a peer first and starts an object storage request after 20 milliseconds if needed.](/images/blogs/apache-doris-2026-year-in-review/peer-read.jpg)

In [a primary-key lookup workload](https://doris.apache.org/blog/apache-doris-4-2-peer-read-cache-sharing/), a query on a cold cache made more than 200 remote requests on average, mostly small reads of file footers and indexes. With Peer Read enabled, **average latency fell from 4.45 seconds to 0.59 seconds**. P99 fell from 7.69 seconds to 1.52 seconds, and the queries made about 98% fewer requests to object storage.

When writes and queries run in separate compute groups, you can also select tables for warm-up. Doris copies newly written data from those tables into the cache of the query group.

**Main features**

- **New** · [Peer cache read](https://doris.apache.org/docs/4.x/compute-storage-decoupled/file-cache/file-cache-peer-read). Fetch blocks from another node after a local miss. Cross-group reads are experimental and disabled by default.
- **Enhanced** · Table-level warm-up. Choose which tables to keep warm in the query compute group.

### Run Bigger Jobs on the Memory You Have

A large join can run for hours and then fail when its intermediate results outgrow memory. With spilling enabled, Doris can write intermediate data from hash joins, aggregations, and sorts to disk and continue processing. In 2026, Doris improved how it decides when to spill and how it reads the data back.

Doris now checks how much memory it needs for the next block of work. If that request would exceed the limit, it can start spilling before memory runs out. A join, for example, can split its input into partitions on disk and read them back one at a time. If a partition is still too large, **Doris splits it again**, up to a configurable depth.

![Doris splits an oversized disk partition again so it can process each smaller piece in memory.](/images/blogs/apache-doris-2026-year-in-review/spill-to-disk.jpg)

In a [10 TB TPC-DS benchmark](https://doris.apache.org/blog/apache-doris-4-1-spill-to-disk/), **all 99 queries finished on a single backend (BE) with 8 cores and 16 GB of memory**. For this test, we rewrote queries that used `INTERSECT` or `EXCEPT` to use joins.

Kwai tackled a different batch processing problem. When an A/B test ended, the product team usually had to wait until the next morning to see the results. On a Doris cluster with 2,000 BE nodes, the team colocated the tables it joined, removed duplicates locally before the final aggregation, and rewrote the experiment assignment function in C++. **One execution path went from about 21 minutes to 8.7 seconds.** The longest path took just over 2 minutes, down from 65 minutes, and resource consumption fell by 72%.

**Main features**

- **New** · Multi-level partitioning for spilled data. Split oversized partitions again when reading them back. The `spill_repartition_max_depth` setting defaults to eight levels.
- **Enhanced** · [Spill to disk](https://doris.apache.org/docs/4.x/admin-manual/workload-management/spill-disk). Let hash joins, aggregations, and sorts write intermediate results to disk under memory pressure. Spilling is off by default. Run `SET enable_spill = true` to enable it for a session.

## The Year in Releases

The community published 30 releases in 2026. **Doris Core accounted for 15 releases**, including patches. The other 15 covered the Flink, Spark, and Kafka connectors, Doris Operator for Kubernetes, and the MCP Server.

![Apache Doris 4.1.0 came out on April 21 and 4.2.0 on December 14, 2026.](/images/blogs/apache-doris-2026-year-in-review/release-milestones.jpg)

Doris 4.1.0 arrived in April with on-disk IVF indexes, the V3 storage format for wide tables, and row-level changes in Iceberg. It also improved spilling with multi-level partitioning. In December, 4.2.0 introduced SNII, Peer Read across compute groups, Paimon writes, and a native UUID type.

| Month | Doris Core | Connectors and Tools |
| --- | --- | --- |
| January | | [Doris Operator 25.8.0](https://doris.apache.org/releases/ecosystem/doris-operator/#2580) (Jan 2) |
| February | [4.0.3](https://doris.apache.org/releases/v4.0/release-4.0.3/) (Feb 2) | |
| March | [4.0.4](https://doris.apache.org/releases/v4.0/release-4.0.4/) (Mar 11) | [Flink Connector 26.0.0](https://doris.apache.org/releases/ecosystem/doris-flink-connector/#2600) (Mar 5)<br>[MCP Server 0.6.1](https://github.com/apache/doris-mcp-server/releases/tag/0.6.1) (Mar 18) |
| April | [4.0.5](https://doris.apache.org/releases/v4.0/release-4.0.5/) (Apr 7)<br>[**4.1.0**](https://doris.apache.org/releases/v4.1/release-4.1.0/) (Apr 21) | [Flink Connector 26.1.0](https://doris.apache.org/releases/ecosystem/doris-flink-connector/#2610) (Apr 14)<br>[Spark Connector 26.0.0](https://doris.apache.org/releases/ecosystem/doris-spark-connector/#2600) (Apr 14)<br>[Kafka Connector 26.0.0](https://doris.apache.org/releases/ecosystem/doris-kafka-connector/#2600) (Apr 14) |
| May | [4.1.1](https://doris.apache.org/releases/v4.1/release-4.1.1/) (May 24) | [Flink Connector 26.1.1](https://doris.apache.org/releases/ecosystem/doris-flink-connector/#2611) (May 11) |
| June | [4.0.6](https://doris.apache.org/releases/v4.0/release-4.0.6/) (Jun 8)<br>[4.1.2](https://doris.apache.org/releases/v4.1/release-4.1.2/) (Jun 17) | |
| July | [4.0.7](https://doris.apache.org/releases/v4.0/release-4.0.7/) (Jul 12)<br>[4.1.3](https://doris.apache.org/releases/v4.1/release-4.1.3/) (Jul 13) | [Doris Operator 26.0.0](https://doris.apache.org/releases/ecosystem/doris-operator/#2600) (Jul 21) |
| August | [4.0.8](https://doris.apache.org/releases/v4.0/release-4.0.8/) (Aug 14) | [MCP Server 1.0.0](https://github.com/apache/doris-mcp-server/releases/tag/1.0.0) (Aug 1)<br>[Doris Operator 26.0.1](https://doris.apache.org/releases/ecosystem/doris-operator/#2601) (Aug 14)<br>[Flink Connector 26.2.0](https://doris.apache.org/releases/ecosystem/doris-flink-connector/#2620) (Aug 31)<br>[Spark Connector 26.1.0](https://doris.apache.org/releases/ecosystem/doris-spark-connector/#2610) (Aug 31)<br>[Kafka Connector 26.1.0](https://doris.apache.org/releases/ecosystem/doris-kafka-connector/#2610) (Aug 31) |
| September | [4.1.4](https://doris.apache.org/releases/v4.1/release-4.1.4/) (Sep 10)<br>[4.1.4.1](https://doris.apache.org/releases/v4.1/release-4.1.4.1/) (Sep 29) | [Flink Connector 26.3.0](https://doris.apache.org/releases/ecosystem/doris-flink-connector/#2630) (Sep 21) |
| October | [4.1.5](https://doris.apache.org/releases/v4.1/release-4.1.5/) (Oct 16) | |
| November | | |
| December | [**4.2.0**](https://doris.apache.org/releases/v4.2/release-4.2.0/) (Dec 14)<br>[4.1.6](https://doris.apache.org/releases/v4.1/release-4.1.6/) (Dec 21) | [Flink Connector 26.4.1](https://doris.apache.org/releases/ecosystem/doris-flink-connector/#2641) (Dec 4) |

Since their April releases, the Flink, Spark, and Kafka connectors have used gzip compression by default for Stream Load. The Flink Connector now supports Flink 2.x, and the Spark Connector supports Spark 4.1. The Operator can take compute groups offline gracefully during rolling updates and scale-downs. The MCP Server reached 1.0.0 in August and gives AI agents read-only access to Doris.

For details on each version, see the [release notes](https://doris.apache.org/releases/all-release/).

## A Truly Global Community

Contributors listed **42 places in 19 countries** on their public GitHub profiles.

![Contributors listed 42 places in 19 countries on GitHub. In-person events took place in 23 cities.](/images/blogs/apache-doris-2026-year-in-review/community-map-42.jpg)

- **Americas** · San Francisco, Los Angeles, Irvine, Las Vegas, Cedar City, Phoenix, Cambridge (Massachusetts), Vancouver, Toronto, Montreal, Campeche, São Paulo, Argentina
- **Europe** · London, Berlin, Copenhagen, Stockholm, Grenoble, Málaga, Istanbul
- **Central, South, and Southeast Asia** · Bukhara, Delhi, Gurugram, Pilani, Pimpri-Chinchwad, Pune, Hyderabad, Bengaluru, Bangkok, Ho Chi Minh City, Singapore, Indonesia
- **East Asia** · Beijing, Shanghai, Hangzhou, Suzhou, Wuhu, Wuhan, Chengdu, Xi'an, Shenzhen, Guangzhou

We held Doris meetups and joined events hosted by other communities, including Apache Polaris and AWS user groups. We also held a hackathon at Community Over Code in Glasgow.

We met in person in **23 cities** across Asia, Australia, Europe, and North America. Events took place in Astana, Beijing, Bengaluru, Boston, Changsha, Chongqing, Glasgow, Hong Kong, Hyderabad, Jinan, Las Vegas, Los Angeles, Melbourne, Menlo Park, San Francisco, Shenzhen, Singapore, Sydney, Tashkent, Tokyo, Xi'an, Xiamen, and Zhengzhou.

### Meet the People Behind 2026

The [2026 Community Awards](/community/awards/2026/) celebrate the people who wrote code, gave talks, and helped newcomers. Meet the [awardees](/community/awards/2026/#awards), [new Committers and PMC members](/community/awards/2026/#members), [community advocates](/community/awards/2026/#voices), contributors, and [partners](/community/awards/2026/#partners) who made this work possible.

![Dori explains how data becomes a chart as a member of the audience raises a hand.](/images/blogs/apache-doris-2026-year-in-review/community-voices.jpg)

### Ways to Take Part

![Three ways to take part in Apache Doris are writing code, creating content, and helping others.](/images/blogs/apache-doris-2026-year-in-review/contribute.jpg)

- **Write code**. Fix bugs, add features, write tests, review PRs, and improve the docs. For a first contribution, pick something small, such as fixing a page of documentation, adding a test, or reproducing an issue. You may use AI to write code, but you are responsible for what you submit. Start with the [contribution guide](https://doris.apache.org/community/how-to-contribute/contribute-to-doris), and ask questions in the `#dev` channel on Slack.
- **Create content**. Write a blog post about how you use Doris and the problems you ran into, record a video, give a talk, or translate the docs. Blog posts are submitted directly to the website repository, and the steps are in [How to Share a Blog](https://doris.apache.org/community/how-to-contribute/how-to-share-blogs).
- **Help others**. Answer questions on [Slack](https://doris.apache.org/slack?utm_source=website&utm_medium=content&utm_content=blog_apache-doris-2026-year-in-review), in [GitHub Discussions](https://github.com/apache/doris/discussions), and on the [mailing list](https://doris.apache.org/community/subscribe-mail-list), help newcomers get started, or organize a meetup in your city.

Once your first contribution is merged, you are an Apache Doris Contributor and can claim a [community badge](https://doris.apache.org/community/how-to-contribute/community-badges/). People who contribute over a long time may be invited to become a Committer or a PMC member.

### Thank You to All 272 Contributors

![Pip presents a thank-you note to all 272 Apache Doris contributors.](/images/blogs/apache-doris-2026-year-in-review/contributors-272.jpg)

Thank you to everyone who had a pull request merged into an Apache Doris repository in 2026. Find all 272 contributors in the [Community Awards gallery](/community/awards/2026/#contributors) or select a name below to visit their GitHub profile.

[0AyanamiRei](https://github.com/0AyanamiRei) · [924060929](https://github.com/924060929)

[abhinav-phi](https://github.com/abhinav-phi) · [acarofpigs](https://github.com/acarofpigs) · [adarshomrey](https://github.com/adarshomrey) · [addu390](https://github.com/addu390) · [ahmedelnaqa](https://github.com/ahmedelnaqa) · [airborne12](https://github.com/airborne12) · [Al-assad](https://github.com/Al-assad) · [alona789](https://github.com/alona789) · [alvarotuso](https://github.com/alvarotuso) · [Angvannor](https://github.com/Angvannor) · [AnilMaktala](https://github.com/AnilMaktala) · [AntiTopQuark](https://github.com/AntiTopQuark) · [apupier](https://github.com/apupier) · [Aranya7](https://github.com/Aranya7) · [arpitjain099](https://github.com/arpitjain099) · [aryash45](https://github.com/aryash45) · [asdf2014](https://github.com/asdf2014) · [Asthenia0412](https://github.com/Asthenia0412) · [Authorlove](https://github.com/Authorlove) · [aviv4339](https://github.com/aviv4339)

[badmonster0](https://github.com/badmonster0) · [Baymine](https://github.com/Baymine) · [biley06](https://github.com/biley06) · [bingquanzhao](https://github.com/bingquanzhao) · [BiteTheDDDDt](https://github.com/BiteTheDDDDt) · [bobhan1](https://github.com/bobhan1) · [boluor](https://github.com/boluor) · [bosswnx](https://github.com/bosswnx) · [brucearctor](https://github.com/brucearctor) · [bzhang-obsec](https://github.com/bzhang-obsec)

[caidashi](https://github.com/caidashi) · [CalvinKirs](https://github.com/CalvinKirs) · [cambyzju](https://github.com/cambyzju) · [caoliang-web](https://github.com/caoliang-web) · [catpineapple](https://github.com/catpineapple) · [cheonsija](https://github.com/cheonsija) · [ChetanChekuri](https://github.com/ChetanChekuri) · [ChocZoe](https://github.com/ChocZoe) · [chrislusf](https://github.com/chrislusf) · [codeDing18](https://github.com/codeDing18) · [Cq-study](https://github.com/Cq-study) · [csun5285](https://github.com/csun5285) · [curiosity-hyf](https://github.com/curiosity-hyf)

[daluan217](https://github.com/daluan217) · [dataroaring](https://github.com/dataroaring) · [deardeng](https://github.com/deardeng) · [dewanshshekhar](https://github.com/dewanshshekhar) · [dh-cloud](https://github.com/dh-cloud) · [diggle1](https://github.com/diggle1) · [driskell](https://github.com/driskell) · [dtkavin](https://github.com/dtkavin) · [dzr171712](https://github.com/dzr171712)

[ecniiv](https://github.com/ecniiv) · [eldenmoon](https://github.com/eldenmoon) · [englefly](https://github.com/englefly) · [eric666666](https://github.com/eric666666) · [EscaperLL](https://github.com/EscaperLL) · [Ezequie1Sc](https://github.com/Ezequie1Sc)

[FANNG1](https://github.com/FANNG1) · [fcuello-fudo](https://github.com/fcuello-fudo) · [feiniaofeiafei](https://github.com/feiniaofeiafei) · [felix021](https://github.com/felix021) · [felixwluo](https://github.com/felixwluo) · [figurant](https://github.com/figurant) · [foxtail463](https://github.com/foxtail463) · [freemandealer](https://github.com/freemandealer) · [FreeOnePlus](https://github.com/FreeOnePlus)

[Gabriel39](https://github.com/Gabriel39) · [gary-cloud](https://github.com/gary-cloud) · [gauravkangale](https://github.com/gauravkangale) · [gauri-i](https://github.com/gauri-i) · [gavinchou](https://github.com/gavinchou) · [gnehil](https://github.com/gnehil) · [gohalo](https://github.com/gohalo) · [guptashivam04](https://github.com/guptashivam04) · [guyuemiaoshou](https://github.com/guyuemiaoshou)

[hacklu-tu](https://github.com/hacklu-tu) · [hailcpy](https://github.com/hailcpy) · [hakanuzum](https://github.com/hakanuzum) · [hankkyy](https://github.com/hankkyy) · [HappenLee](https://github.com/HappenLee) · [Hastyshell](https://github.com/Hastyshell) · [heguanhui](https://github.com/heguanhui) · [hello-stephen](https://github.com/hello-stephen) · [heroyin](https://github.com/heroyin) · [hfxsd](https://github.com/hfxsd) · [HonestManXin](https://github.com/HonestManXin) · [hoshinojyunn](https://github.com/hoshinojyunn) · [HSn0918](https://github.com/HSn0918) · [huangkevin-apr](https://github.com/huangkevin-apr) · [hubgeter](https://github.com/hubgeter) · [Humbedooh](https://github.com/Humbedooh) · [hutiefang76](https://github.com/hutiefang76) · [hyongtao-code](https://github.com/hyongtao-code)

[iaorekhov-1980](https://github.com/iaorekhov-1980) · [ixzc](https://github.com/ixzc)

[jacktengg](https://github.com/jacktengg) · [jaeytea](https://github.com/jaeytea) · [jaredmdobson](https://github.com/jaredmdobson) · [Jay-ju](https://github.com/Jay-ju) · [jgq2008303393](https://github.com/jgq2008303393) · [jgua760](https://github.com/jgua760) · [JinVei](https://github.com/JinVei) · [Jmmt-mingrui](https://github.com/Jmmt-mingrui) · [JNSimba](https://github.com/JNSimba) · [jonasbrami](https://github.com/jonasbrami) · [JoverZhang](https://github.com/JoverZhang) · [Jungzhang](https://github.com/Jungzhang) · [juruo-c](https://github.com/juruo-c)

[kaka11chen](https://github.com/kaka11chen) · [kaya-abdullah](https://github.com/kaya-abdullah) · [KazeBox33](https://github.com/KazeBox33) · [koarz](https://github.com/koarz)

[Larborator](https://github.com/Larborator) · [laskoviymishka](https://github.com/laskoviymishka) · [lazerg](https://github.com/lazerg) · [lemire](https://github.com/lemire) · [LemonCL](https://github.com/LemonCL) · [leooo2025](https://github.com/leooo2025) · [lets-order-some-fries](https://github.com/lets-order-some-fries) · [LGDHuaOPER](https://github.com/LGDHuaOPER) · [LIANG751234313](https://github.com/LIANG751234313) · [liaoxin01](https://github.com/liaoxin01) · [linrrzqqq](https://github.com/linrrzqqq) · [liujiwen-up](https://github.com/liujiwen-up) · [liutang123](https://github.com/liutang123) · [LompleZ](https://github.com/LompleZ) · [loyvon](https://github.com/loyvon) · [lsy3993](https://github.com/lsy3993) · [LuciferYang](https://github.com/LuciferYang) · [LuGuangming](https://github.com/LuGuangming) · [luwei16](https://github.com/luwei16) · [LYF234](https://github.com/LYF234) · [lzydmxy](https://github.com/lzydmxy)

[Manas756](https://github.com/Manas756) · [manesioz](https://github.com/manesioz) · [marcoma2018](https://github.com/marcoma2018) · [MarkLee131](https://github.com/MarkLee131) · [matanper](https://github.com/matanper) · [MaxonT](https://github.com/MaxonT) · [MaxwellM34](https://github.com/MaxwellM34) · [Mesut-Doner](https://github.com/Mesut-Doner) · [Mikkey-f](https://github.com/Mikkey-f) · [minKasent](https://github.com/minKasent) · [MoanasDaddyXu](https://github.com/MoanasDaddyXu) · [morningman](https://github.com/morningman) · [morrySnow](https://github.com/morrySnow) · [mortalBibo](https://github.com/mortalBibo) · [mpanichella](https://github.com/mpanichella) · [mrhhsg](https://github.com/mrhhsg) · [Mryange](https://github.com/Mryange) · [MukundaKatta](https://github.com/MukundaKatta) · [mxw-sec](https://github.com/mxw-sec) · [mymeiyi](https://github.com/mymeiyi)

[ninedata-cloud](https://github.com/ninedata-cloud) · [nooneuse](https://github.com/nooneuse) · [nsivarajan](https://github.com/nsivarajan) · [NUAAwqy](https://github.com/NUAAwqy)

[officialasishkumar](https://github.com/officialasishkumar) · [ohye3166](https://github.com/ohye3166) · [OIiveirra](https://github.com/OIiveirra) · [Owen-CH-Leung](https://github.com/Owen-CH-Leung)

[pardofeli-s](https://github.com/pardofeli-s) · [perkolatte](https://github.com/perkolatte) · [pingchunzhang](https://github.com/pingchunzhang) · [plchy2](https://github.com/plchy2) · [py023](https://github.com/py023) · [pzhdfy](https://github.com/pzhdfy)

[qinchencq](https://github.com/qinchencq) · [QuakeWang](https://github.com/QuakeWang) · [qzsee](https://github.com/qzsee)

[radnov](https://github.com/radnov) · [raghav-reglobe](https://github.com/raghav-reglobe) · [Ragnaroos](https://github.com/Ragnaroos) · [Rango-2017](https://github.com/Rango-2017) · [re20052](https://github.com/re20052) · [Ripening](https://github.com/Ripening) · [RiseOfPrime](https://github.com/RiseOfPrime) · [RoanHeNaN](https://github.com/RoanHeNaN) · [Ruffianjiang](https://github.com/Ruffianjiang) · [ruoyue1024](https://github.com/ruoyue1024) · [Ryan19929](https://github.com/Ryan19929)

[sahildevgon](https://github.com/sahildevgon) · [Sallery-X](https://github.com/Sallery-X) · [Sbaia](https://github.com/Sbaia) · [sdk2](https://github.com/sdk2) · [seawinde](https://github.com/seawinde) · [Shekharrajak](https://github.com/Shekharrajak) · [shuaiqidexiaosu](https://github.com/shuaiqidexiaosu) · [shuke987](https://github.com/shuke987) · [sishuoyang](https://github.com/sishuoyang) · [sjyango](https://github.com/sjyango) · [SLoeuillet](https://github.com/SLoeuillet) · [smith1000](https://github.com/smith1000) · [sollhui](https://github.com/sollhui) · [spaces-X](https://github.com/spaces-X) · [Standing-Man](https://github.com/Standing-Man) · [starocean999](https://github.com/starocean999) · [stevenpall](https://github.com/stevenpall) · [stinger1206](https://github.com/stinger1206) · [Subham-KRLX](https://github.com/Subham-KRLX) · [SudharsanK2308](https://github.com/SudharsanK2308) · [sufan721](https://github.com/sufan721) · [suichuan689](https://github.com/suichuan689) · [suxiaogang223](https://github.com/suxiaogang223)

[Tan-JiaLiang](https://github.com/Tan-JiaLiang) · [Tech-Circle-48](https://github.com/Tech-Circle-48) · [thecatontheflat](https://github.com/thecatontheflat) · [tomz-alt](https://github.com/tomz-alt) · [tonsV2](https://github.com/tonsV2) · [tonywasson](https://github.com/tonywasson) · [TsukiokaKogane](https://github.com/TsukiokaKogane) · [tuantran0910](https://github.com/tuantran0910)

[u70b3](https://github.com/u70b3) · [uchenily](https://github.com/uchenily) · [unconsolable](https://github.com/unconsolable) · [Userwhite](https://github.com/Userwhite)

[vajaw](https://github.com/vajaw) · [Vallishp](https://github.com/Vallishp) · [vchag](https://github.com/vchag) · [VictorMoni](https://github.com/VictorMoni) · [vitvara](https://github.com/vitvara)

[w41ter](https://github.com/w41ter) · [wangzhaobo957-cloud](https://github.com/wangzhaobo957-cloud) · [wenzhenghu](https://github.com/wenzhenghu) · [wrlcke](https://github.com/wrlcke) · [wushilin](https://github.com/wushilin) · [wy471x](https://github.com/wy471x) · [wyxxxcat](https://github.com/wyxxxcat) · [wzz6423](https://github.com/wzz6423)

[xiaoaiaxss](https://github.com/xiaoaiaxss) · [xiaohao66109](https://github.com/xiaohao66109) · [xiaokang](https://github.com/xiaokang) · [xiedeyantu](https://github.com/xiedeyantu) · [xinxingi](https://github.com/xinxingi) · [xuchenhao](https://github.com/xuchenhao) · [xxiao2018](https://github.com/xxiao2018) · [xxntti3n](https://github.com/xxntti3n) · [xy720](https://github.com/xy720) · [xylaaaaa](https://github.com/xylaaaaa)

[yang1666204](https://github.com/yang1666204) · [YangShaw](https://github.com/YangShaw) · [YanzhiJin5](https://github.com/YanzhiJin5) · [yiguolei](https://github.com/yiguolei) · [yoock](https://github.com/yoock) · [youcare7](https://github.com/youcare7) · [yraivo](https://github.com/yraivo) · [yuanyuan8983](https://github.com/yuanyuan8983) · [yujun777](https://github.com/yujun777) · [Yukang-Lian](https://github.com/Yukang-Lian) · [Yulei-Yang](https://github.com/Yulei-Yang) · [yx-keith](https://github.com/yx-keith) · [yy782](https://github.com/yy782)

[ZainnQureshii](https://github.com/ZainnQureshii) · [zclllyybb](https://github.com/zclllyybb) · [zeevolker](https://github.com/zeevolker) · [zfr9527](https://github.com/zfr9527) · [zgxme](https://github.com/zgxme) · [zhangrq5](https://github.com/zhangrq5) · [zhangstar333](https://github.com/zhangstar333) · [zhaorongsheng](https://github.com/zhaorongsheng) · [Zhou-lemon](https://github.com/Zhou-lemon) · [zhuxiangyi](https://github.com/zhuxiangyi) · [zhuxt2015](https://github.com/zhuxt2015) · [ziyanTOP](https://github.com/ziyanTOP) · [ZoruaSama](https://github.com/ZoruaSama) · [zxc20041](https://github.com/zxc20041) · [zy-kkk](https://github.com/zy-kkk) · [zyp-V](https://github.com/zyp-V) · [zzzxl1993](https://github.com/zzzxl1993)

**See you in 2027!**
