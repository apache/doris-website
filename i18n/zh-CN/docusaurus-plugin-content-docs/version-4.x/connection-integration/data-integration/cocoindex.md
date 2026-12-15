---
{
    "title": "CocoIndex",
    "language": "zh-CN",
    "description": "使用开源增量数据转换框架 CocoIndex，将文本分块及其向量嵌入写入带有向量索引和倒排索引的 Apache Doris 表，并在源文件变化时保持表数据同步。",
    "keywords": [
        "CocoIndex",
        "Apache Doris",
        "向量索引",
        "倒排索引",
        "向量嵌入",
        "增量索引"
    ]
}
---

<!-- Knowledge type: Scenario description -->
<!-- Applicable scenario: 使用 CocoIndex 将文本分块和向量嵌入写入 Doris，并与源文件保持同步 -->

## 概述

[CocoIndex](https://cocoindex.io) 是一个开源（Apache 2.0 许可）的 Python 框架，用于面向 AI 场景的增量数据转换。您用 Python 描述源数据如何映射为目标中的行，CocoIndex 的 Rust 引擎负责让目标与源数据保持同步：每次运行只处理自上次运行以来发生变化的源数据和代码。

CocoIndex 的 Doris 连接器将这些行写入 Doris 表：

- 根据 Python dataclass 创建表，表为 Duplicate Key 表，以您指定的主键作为 Key 列，并可在表上创建 ANN 向量索引（HNSW 或 IVF）和倒排索引。
- 通过 Stream Load 写入新增和变化的行（写入前先删除主键相同的行），并删除源数据已不存在的行。

阅读本文后，您可以：

- 将 Markdown 文件的分块及其向量嵌入写入带有向量索引和倒排索引的 Doris 表。
- 再次运行流水线，使表数据随文件的修改和删除而更新。
- 在表上执行向量检索和全文检索。

## 前提条件

<!-- Knowledge type: Prerequisites -->
<!-- Applicable scenario: 运行 CocoIndex 前检查 Doris 与 Python 环境要求 -->

- Apache Doris 4.0 或更高版本（ANN 向量索引需要 Doris 4.0 或更高版本）。本文的步骤已在 Doris 4.0.1 上验证。
- 运行 CocoIndex 的机器安装了 Python 3.11 或更高版本。
- 运行 CocoIndex 的机器可以访问 FE HTTP 端口（默认 `8030`）、FE MySQL 协议端口（默认 `9030`）和 BE HTTP 端口（默认 `8040`）。发送到 FE 的 Stream Load 请求会被重定向到 BE。
- 准备好存放表的数据库。CocoIndex 会创建表，但不会创建数据库：

  ```sql
  CREATE DATABASE IF NOT EXISTS cocoindex_demo;
  ```

安装 CocoIndex 及其 Doris 和 Sentence Transformers 扩展：

```bash
pip install -U "cocoindex[doris,sentence_transformers]"
```

CocoIndex 将自身状态（记录每次运行写入了哪些内容）保存在本地的 LMDB 数据库中。在项目目录的 `.env` 文件中单独加入下面这一行来设置其路径（没有该文件时先创建），`cocoindex` 命令行工具会自动加载该文件：

```text
COCOINDEX_DB=./cocoindex.db
```

## 快速开始：为 Markdown 文件建立索引

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: 基于 Markdown 文件构建包含文本分块和向量嵌入的 Doris 表 -->

示例从 `markdown_files` 目录读取 Markdown 文件，将其切分为文本块，使用本地运行的 Sentence Transformers 模型 `all-MiniLM-L6-v2`（无需 API Key）为每个文本块生成向量嵌入，并为每个文本块向 `doc_chunks` 表写入一行。

### 1. 定义流水线

将以下代码保存为 `main.py`：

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

- `DorisConnectionConfig` 保存连接配置。`fe_http_port` 是 Stream Load 使用的 FE HTTP 端口，CocoIndex 中其默认值为 `8080`，因此对于使用默认端口的 Doris 集群，需要将其设置为 `8030`。FE 会将 Stream Load 请求重定向到 BE 的地址，`be_load_host` 用于替换该地址中的主机。当运行 CocoIndex 的机器无法访问该地址时（例如容器 IP 地址）设置此参数，否则可以省略。
- `TableSchema.from_class()` 将 dataclass 的字段映射为列：`int` 映射为 `BIGINT`，`str` 映射为 `TEXT`（作为 Key 列时为 `VARCHAR(512)`），`embedding` 字段映射为 `ARRAY<FLOAT> NOT NULL`，其维度来自向量嵌入模型。
- `VectorIndexDef` 创建名为 `idx_vec_embedding` 的 ANN 索引，`InvertedIndexDef` 创建名为 `idx_inv_text`、使用 `english` 分词器的倒排索引。
- `process_file` 上的 `@coco.fn(memo=True)` 表示：如果文件内容和代码自上次运行以来都没有变化，则跳过该文件。

### 2. 运行流水线

创建三个示例 Markdown 文件，然后运行流水线：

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

查看 CocoIndex 创建的表（输出中省略了表属性）：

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

### 3. 检索数据

以下脚本使用同一模型为查询文本生成向量嵌入，并执行向量检索。`build_vector_search_query()` 生成的 SQL 使用 `l2_distance_approximate()`，因此 Doris 可以使用 ANN 索引：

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

倒排索引用于全文检索：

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

### 4. 更新源文件

修改一个文件、删除另一个文件，然后再次运行流水线：

```bash
printf '# Cats\n\nCats spend much of the day asleep.\n' > markdown_files/cats.md
rm markdown_files/rivers.md
cocoindex update main.py
```

CocoIndex 只处理被修改的文件，替换该文件对应的行，并删除被删除文件对应的行。未变化的文件会被跳过：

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

## 参数说明

### DorisConnectionConfig

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `fe_host` | （必填） | FE 主机地址。 |
| `database` | （必填） | 存放表的数据库。 |
| `fe_http_port` | `8080` | FE HTTP 端口，用于 Stream Load。Doris FE 的默认 HTTP 端口为 `8030`。 |
| `query_port` | `9030` | FE MySQL 协议端口，用于执行 DDL 语句和 `DELETE`。 |
| `username` | `"root"` | Doris 用户名。 |
| `password` | `""` | 用户密码。 |
| `enable_https` | `False` | Stream Load 是否使用 HTTPS。 |
| `be_load_host` | `None` | FE 重定向 Stream Load 请求时，用于替换 BE 主机的地址。 |
| `batch_size` | `10000` | 单次 Stream Load 请求的最大行数。 |
| `stream_load_timeout` | `600` | Stream Load 超时时间，单位为秒。 |
| `max_retries` | `3` | Stream Load 请求失败后的重试次数。 |
| `replication_num` | `1` | CocoIndex 所建表的 `replication_num`。 |
| `buckets` | `"auto"` | CocoIndex 所建表的分桶数。 |

### mount_table_target

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `db` | （必填） | 连接的 Context Key，例如 `DORIS_DB`。 |
| `table_name` | （必填） | 表名。 |
| `table_schema` | （必填） | 表结构，通常由 `TableSchema.from_class(cls, primary_key=[...])` 生成。 |
| `vector_indexes` | `None` | `VectorIndexDef` 列表。 |
| `inverted_indexes` | `None` | `InvertedIndexDef` 列表。 |
| `managed_by` | `"system"` | `"system"`：由 CocoIndex 创建、变更和删除表。`"user"`：表已存在，CocoIndex 不会创建或删除该表。 |

### VectorIndexDef

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `field_name` | （必填） | 要建索引的向量列。 |
| `index_type` | `"HNSW"` | `"HNSW"` 或 `"IVF"`。 |
| `metric_type` | `"l2_distance"` | `"l2_distance"` 或 `"inner_product"`。 |
| `max_degree` | `None` | HNSW 的 `max_degree`。 |
| `ef_construction` | `None` | HNSW 的 `ef_construction`。 |
| `nlist` | `None` | IVF 的 `nlist`。 |

### InvertedIndexDef

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `field_name` | （必填） | 要建索引的列。 |
| `parser` | `None` | 全文检索使用的分词器，例如 `"english"`、`"chinese"` 或 `"unicode"`。不指定分词器时，索引仅支持精确匹配。 |

## 使用说明

- **更新分两步执行。** 对于新增和变化的行，CocoIndex 先用 `DELETE` 删除主键相同的行，再通过 Stream Load 写入新行。在两步之间执行的查询看不到正在被替换的行。源数据已不存在的行会通过 `DELETE` 删除。
- **表的生命周期。** 使用默认的 `managed_by="system"` 时，CocoIndex 在首次运行时创建表，并在流水线不再声明该表时删除它，例如在代码中修改了表名之后。修改主键、向量索引或倒排索引的定义时，CocoIndex 会删除并重新创建表，然后重新写入所有行。CocoIndex 通过 Context Key 名称（示例中为 `doris_db`）和表名识别其管理的行，因此请在多次运行之间保持二者不变。
- **新增字段。** 向 dataclass 新增字段时，CocoIndex 通过 `ALTER TABLE` 为已有表添加列。请将新增字段声明为可选类型，例如 `int | None`，使其成为可为 NULL 的列。在 Doris 4.0.1 上，新增必填字段会失败，因为 Doris 要求新增的 `NOT NULL` 列必须有默认值。
- **向量索引。** Doris ANN 索引支持 `l2_distance` 和 `inner_product` 两种度量方式。如需按余弦相似度排序，请对归一化后的向量使用 `inner_product`，详见[向量索引概述](../../table-design/index/vector-index/overview.md)。Doris 4.0.1 仅支持 `HNSW` 索引。如需使用 `IVF`，请确认您的 Doris 版本支持 [IVF](../../table-design/index/vector-index/ivf.md) 索引。

## 相关链接

- [CocoIndex Doris 连接器参考文档](https://cocoindex.io/docs/connectors/doris/)
- [SEC 文件混合检索示例](https://cocoindex.io/docs/examples/sec-edgar-analytics/)：将 10-K 文本和 XBRL 公司财务数据写入同一张 Doris 表，并使用倒数排序融合（Reciprocal Rank Fusion）合并向量检索和全文检索的排序结果
- [CocoIndex 文档](https://cocoindex.io/docs/)
- [CocoIndex GitHub 仓库](https://github.com/cocoindex-io/cocoindex)
- [向量索引概述](../../table-design/index/vector-index/overview.md)
- [倒排索引概述](../../table-design/index/inverted-index/overview.md)
