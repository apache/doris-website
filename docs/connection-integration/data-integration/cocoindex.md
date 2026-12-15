---
{
    "title": "CocoIndex",
    "language": "en",
    "description": "Use CocoIndex, an open source framework for incremental data transformation, to load text chunks and their embeddings into an Apache Doris table with a vector index and an inverted index, and keep the table in sync as the source files change.",
    "keywords": [
        "CocoIndex",
        "Apache Doris",
        "vector index",
        "inverted index",
        "embedding",
        "incremental indexing"
    ]
}
---

<!-- Knowledge type: Scenario description -->
<!-- Applicable scenario: Load text chunks and embeddings into Doris with CocoIndex and keep them in sync with the source files -->

## Overview

[CocoIndex](https://cocoindex.io) is an open source (Apache 2.0 licensed) Python framework for incremental data transformation for AI workloads. You write in Python how source data maps to rows in a target, and CocoIndex's Rust engine keeps the target in sync with the source: each run processes only the source data and code that changed since the last run.

CocoIndex's Doris connector writes these rows to a Doris table:

- It creates the table from a Python dataclass as a Duplicate Key table keyed by the primary key you choose, and can add ANN vector indexes (HNSW or IVF) and inverted indexes to it.
- It loads new and changed rows through Stream Load, first deleting any rows with the same primary key, and deletes the rows whose source data is gone.

After reading this article, you can do the following:

- Load chunks of Markdown files and their embeddings into a Doris table with a vector index and an inverted index.
- Run the pipeline again so that the table follows edited and deleted files.
- Run vector search and full-text search on the table.

## Prerequisites

<!-- Knowledge type: Prerequisites -->
<!-- Applicable scenario: Check the Doris and Python requirements before running CocoIndex -->

- Apache Doris 4.0 or later, which ANN vector indexes require. The steps in this article were verified with Doris 4.0.1.
- Python 3.11 or later on the machine that runs CocoIndex.
- The machine that runs CocoIndex can reach the FE HTTP port (default `8030`), the FE MySQL protocol port (default `9030`), and the BE HTTP port (default `8040`). Stream Load requests sent to the FE are redirected to a BE.
- A database for the table. CocoIndex creates the table, but not the database:

  ```sql
  CREATE DATABASE IF NOT EXISTS cocoindex_demo;
  ```

Install CocoIndex with its Doris and Sentence Transformers extras:

```bash
pip install -U "cocoindex[doris,sentence_transformers]"
```

CocoIndex keeps its own state, a record of what each run wrote, in a local LMDB database. Set its path with this line in the `.env` file in the project directory (create the file if there is none), which the `cocoindex` command-line tool loads:

```text
COCOINDEX_DB=./cocoindex.db
```

## Quick Start: Index Markdown Files

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Build a Doris table of text chunks and embeddings from Markdown files -->

The example reads Markdown files from a `markdown_files` folder, splits them into chunks, embeds each chunk with the local `all-MiniLM-L6-v2` Sentence Transformers model (no API key needed), and writes one row per chunk to the `doc_chunks` table.

### 1. Define the Pipeline

Save the following as `main.py`:

```python
import pathlib
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Annotated

import cocoindex as coco
from cocoindex.connectors import doris, localfs
from cocoindex.ops.sentence_transformers import SentenceTransformerEmbedder
from cocoindex.ops.text import RecursiveSplitter
from cocoindex.resources.chunk import Chunk
from cocoindex.resources.file import FileLike, PatternFilePathMatcher
from cocoindex.resources.id import IdGenerator
from numpy.typing import NDArray

DORIS_DB = coco.ContextKey[doris.ManagedConnection]("doris_db")
EMBEDDER = coco.ContextKey[SentenceTransformerEmbedder]("embedder", detect_change=True)

_splitter = RecursiveSplitter()


@dataclass
class DocChunk:
    id: int
    filename: str
    text: str
    embedding: Annotated[NDArray, EMBEDDER]


@coco.lifespan
async def coco_lifespan(builder: coco.EnvironmentBuilder) -> AsyncIterator[None]:
    builder.provide(
        DORIS_DB,
        doris.connect(
            doris.DorisConnectionConfig(
                fe_host="localhost",
                fe_http_port=8030,
                query_port=9030,
                username="root",
                password="",
                database="cocoindex_demo",
                # For Doris in Docker: the BE address isn't reachable from the host.
                be_load_host="localhost",
            )
        ),
    )
    builder.provide(
        EMBEDDER,
        SentenceTransformerEmbedder("sentence-transformers/all-MiniLM-L6-v2"),
    )
    yield


@coco.fn
async def process_chunk(
    chunk: Chunk,
    filename: str,
    id_gen: IdGenerator,
    table: doris.DorisTableTarget[DocChunk],
) -> None:
    table.declare_row(
        row=DocChunk(
            id=await id_gen.next_id(chunk.text),
            filename=filename,
            text=chunk.text,
            embedding=await coco.use_context(EMBEDDER).embed(chunk.text),
        )
    )


@coco.fn(memo=True)
async def process_file(file: FileLike, table: doris.DorisTableTarget[DocChunk]) -> None:
    text = await file.read_text()
    chunks = _splitter.split(
        text, chunk_size=1000, chunk_overlap=200, language="markdown"
    )
    id_gen = IdGenerator()
    await coco.map(process_chunk, chunks, str(file.file_path.path), id_gen, table)


@coco.fn
async def app_main(sourcedir: pathlib.Path) -> None:
    table = await doris.mount_table_target(
        DORIS_DB,
        "doc_chunks",
        await doris.TableSchema.from_class(DocChunk, primary_key=["id"]),
        vector_indexes=[
            doris.VectorIndexDef(
                field_name="embedding",
                index_type="HNSW",
                metric_type="l2_distance",
            )
        ],
        inverted_indexes=[doris.InvertedIndexDef(field_name="text", parser="english")],
    )
    files = localfs.walk_dir(
        sourcedir,
        recursive=True,
        path_matcher=PatternFilePathMatcher(included_patterns=["**/*.md"]),
    )
    await coco.mount_each(process_file, files.items(), table)


app = coco.App(
    coco.AppConfig(name="DorisMarkdownChunks"),
    app_main,
    sourcedir=pathlib.Path("./markdown_files"),
)
```

- `DorisConnectionConfig` holds the connection settings. `fe_http_port` is the FE HTTP port used for Stream Load. Its default in CocoIndex is `8080`, so set it to `8030` for a Doris cluster with default ports. `be_load_host` replaces the host in the BE address that the FE redirects Stream Load requests to. Set it when that address isn't reachable from the machine that runs CocoIndex, for example a container IP address, and leave it out otherwise.
- `TableSchema.from_class()` maps the dataclass fields to columns: `int` to `BIGINT`, `str` to `TEXT` (or `VARCHAR(512)` in the key), and the `embedding` field to `ARRAY<FLOAT> NOT NULL`, with a dimension that comes from the embedding model.
- `VectorIndexDef` adds an ANN index named `idx_vec_embedding`, and `InvertedIndexDef` adds an inverted index named `idx_inv_text` with the `english` parser.
- `@coco.fn(memo=True)` on `process_file` skips a file when neither its content nor the code has changed since the last run.

### 2. Run the Pipeline

Create three sample Markdown files and run the pipeline:

```bash
mkdir -p markdown_files
printf '# Cats\n\nCats are small carnivores that sleep for most of the day.\n' > markdown_files/cats.md
printf '# Rivers\n\nThe Nile and the Amazon are the two longest rivers.\n' > markdown_files/rivers.md
printf '# Volcanoes\n\nA volcano erupts when magma rises through the crust.\n' > markdown_files/volcanoes.md
cocoindex update main.py
```

```text
✓ Done in 10.7s
  ✓ app_main                         1 added
  ✓ declare_target_state_with_child  1 added
  ✓ process_file                     3 added
```

Check the table that CocoIndex created (the table properties are left out of the output):

```sql
SHOW CREATE TABLE cocoindex_demo.doc_chunks;
```

```text
CREATE TABLE `doc_chunks` (
  `id` bigint NOT NULL,
  `filename` text NOT NULL,
  `text` text NOT NULL,
  `embedding` array<float> NOT NULL,
  INDEX idx_vec_embedding (`embedding`) USING ANN PROPERTIES("dim" = "384", "index_type" = "hnsw", "metric_type" = "l2_distance"),
  INDEX idx_inv_text (`text`) USING INVERTED PROPERTIES("lower_case" = "true", "parser" = "english", "support_phrase" = "true")
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS AUTO
PROPERTIES (
...
);
```

### 3. Search the Table

The following script embeds a query with the same model and runs a vector search. `build_vector_search_query()` builds the SQL with `l2_distance_approximate()`, so Doris can use the ANN index:

```python
import pymysql
from cocoindex.connectors import doris
from sentence_transformers import SentenceTransformer

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
query = "Which animal sleeps a lot?"

sql = doris.build_vector_search_query(
    table="doc_chunks",
    vector_field="embedding",
    query_vector=model.encode(query).tolist(),
    metric="l2_distance",
    limit=3,
    select_columns=["filename", "text"],
)

conn = pymysql.connect(
    host="localhost", port=9030, user="root", password="", database="cocoindex_demo"
)
with conn.cursor() as cursor:
    cursor.execute(sql)
    for filename, text, distance in cursor.fetchall():
        print(f"{distance:.3f}", filename)
conn.close()
```

```text
1.036 markdown_files/cats.md
1.304 markdown_files/rivers.md
1.414 markdown_files/volcanoes.md
```

The inverted index serves full-text search:

```sql
SELECT filename FROM cocoindex_demo.doc_chunks WHERE text MATCH_ANY 'longest rivers';
```

```text
+--------------------------+
| filename                 |
+--------------------------+
| markdown_files/rivers.md |
+--------------------------+
```

### 4. Update the Source Files

Edit one file, delete another, and run the pipeline again:

```bash
printf '# Cats\n\nCats spend much of the day asleep.\n' > markdown_files/cats.md
rm markdown_files/rivers.md
cocoindex update main.py
```

CocoIndex processes only the edited file, replaces its rows, and deletes the rows of the deleted file. The unchanged file is skipped:

```text
✓ Done in 8.8s
  ✓ app_main                         1 reprocessed
  ✓ declare_target_state_with_child  1 reprocessed
  ✓ process_file                     1 reprocessed · 1 deleted · 1 unchanged
```

```sql
SELECT filename, count(*) AS chunks FROM cocoindex_demo.doc_chunks GROUP BY filename ORDER BY filename;
```

```text
+-----------------------------+--------+
| filename                    | chunks |
+-----------------------------+--------+
| markdown_files/cats.md      |      1 |
| markdown_files/volcanoes.md |      1 |
+-----------------------------+--------+
```

## Parameters

### DorisConnectionConfig

| Parameter | Default | Description |
| --- | --- | --- |
| `fe_host` | (required) | FE host address. |
| `database` | (required) | Database that holds the tables. |
| `fe_http_port` | `8080` | FE HTTP port, used for Stream Load. The default FE HTTP port of Doris is `8030`. |
| `query_port` | `9030` | FE MySQL protocol port, used for DDL statements and `DELETE`. |
| `username` | `"root"` | Doris user. |
| `password` | `""` | Password of the user. |
| `enable_https` | `False` | Whether to use HTTPS for Stream Load. |
| `be_load_host` | `None` | Host that replaces the BE host when the FE redirects a Stream Load request. |
| `batch_size` | `10000` | Maximum number of rows in one Stream Load request. |
| `stream_load_timeout` | `600` | Stream Load timeout, in seconds. |
| `max_retries` | `3` | Number of retries of a failed Stream Load request. |
| `replication_num` | `1` | `replication_num` of the tables that CocoIndex creates. |
| `buckets` | `"auto"` | Bucket number of the tables that CocoIndex creates. |

### mount_table_target

| Parameter | Default | Description |
| --- | --- | --- |
| `db` | (required) | Context key of the connection, for example `DORIS_DB`. |
| `table_name` | (required) | Table name. |
| `table_schema` | (required) | Table schema, usually from `TableSchema.from_class(cls, primary_key=[...])`. |
| `vector_indexes` | `None` | List of `VectorIndexDef`. |
| `inverted_indexes` | `None` | List of `InvertedIndexDef`. |
| `managed_by` | `"system"` | `"system"`: CocoIndex creates, changes, and drops the table. `"user"`: the table already exists, and CocoIndex doesn't create or drop it. |

### VectorIndexDef

| Parameter | Default | Description |
| --- | --- | --- |
| `field_name` | (required) | Vector column to index. |
| `index_type` | `"HNSW"` | `"HNSW"` or `"IVF"`. |
| `metric_type` | `"l2_distance"` | `"l2_distance"` or `"inner_product"`. |
| `max_degree` | `None` | HNSW `max_degree`. |
| `ef_construction` | `None` | HNSW `ef_construction`. |
| `nlist` | `None` | IVF `nlist`. |

### InvertedIndexDef

| Parameter | Default | Description |
| --- | --- | --- |
| `field_name` | (required) | Column to index. |
| `parser` | `None` | Tokenizer for full-text search, for example `"english"`, `"chinese"`, or `"unicode"`. Without a parser, the index supports exact matching only. |

## Usage Notes

- **Upserts are two steps.** For new and changed rows, CocoIndex first deletes the rows with the same primary key with `DELETE`, then loads the new rows with Stream Load. A query that runs between the two steps doesn't see the rows being replaced. Rows whose source data is gone are deleted with `DELETE`.
- **Table lifecycle.** With the default `managed_by="system"`, CocoIndex creates the table on the first run and drops it when the pipeline no longer declares it, for example after you rename the table in the code. Changing the primary key or the vector or inverted index definitions drops the table, creates it again, and loads all rows again. CocoIndex identifies the rows it manages by the context key name (`doris_db` in the example) and the table name, so keep both unchanged between runs.
- **New fields.** CocoIndex adds a new field of the dataclass to an existing table with `ALTER TABLE`. Declare new fields as optional, for example `int | None`, so they become nullable columns. On Doris 4.0.1, adding a required field fails, because Doris needs a default value for a new `NOT NULL` column.
- **Vector indexes.** Doris ANN indexes support the `l2_distance` and `inner_product` metrics. To rank by cosine similarity, use `inner_product` on normalized vectors, as described in the [Vector index overview](../../table-design/index/vector-index/overview.md). Doris 4.0.1 accepts only `HNSW` indexes. To use `IVF`, check that your Doris version supports [IVF](../../table-design/index/vector-index/ivf.md) indexes.

## Learn More

- [CocoIndex Doris connector reference](https://cocoindex.io/docs/connectors/doris/)
- [SEC filings hybrid search example](https://cocoindex.io/docs/examples/sec-edgar-analytics/): loads 10-K text and XBRL company facts into one Doris table and combines vector and full-text ranking with Reciprocal Rank Fusion
- [CocoIndex documentation](https://cocoindex.io/docs/)
- [CocoIndex GitHub repository](https://github.com/cocoindex-io/cocoindex)
- [Vector index overview](../../table-design/index/vector-index/overview.md)
- [Inverted index overview](../../table-design/index/inverted-index/overview.md)
