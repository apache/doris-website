---
{
    "title": "Analyzing Files on S3/HDFS",
    "language": "en",
    "description": "Learn how to use Apache Doris Table Value Function (TVF) to directly query and analyze Parquet, ORC, CSV, and JSON files on storage systems like S3 and HDFS, with support for automatic schema inference, multi-file matching, data import, and exporting query results to files."
}
---

Through the Table Value Function (TVF) feature, Doris can directly query and analyze files on object storage or HDFS as tables without importing data in advance, and supports automatic column type inference. Starting from version 4.1.0, it also supports exporting query results to file systems via `INSERT INTO` TVF syntax.

## Supported Storage Systems

Doris provides the following TVFs for accessing different storage systems:

| TVF | Supported Storage | Description |
|-----|-------------------|-------------|
| [S3](../sql-manual/sql-functions/table-valued-functions/s3.md) | S3-compatible object storage | Supports AWS S3, Alibaba Cloud OSS, Tencent Cloud COS, etc. |
| [HDFS](../sql-manual/sql-functions/table-valued-functions/hdfs.md) | HDFS | Supports Hadoop Distributed File System |
| [HTTP](../sql-manual/sql-functions/table-valued-functions/http.md) | HTTP | Supports accessing files from HTTP addresses (since version 4.0.2) |
| [FILE](../sql-manual/sql-functions/table-valued-functions/file.md) | S3/HDFS/HTTP | Unified table function supporting multiple storage types (since version 3.1.0) |

## Supported File Formats

TVF supports reading and analyzing the following file formats. Click the links for format-specific details and parameters:

- [Parquet](./file-formats/parquet.md)
- [ORC](./file-formats/orc.md)
- [Text / CSV / JSON](./file-formats/text.md)
- [Lance](./file-formats/lance.md) (supported since version 4.2)

## Use Cases

### Scenario 1: Direct Query and Analysis of Files

TVF is ideal for directly analyzing files on storage systems without importing data into Doris first.

The following example queries a Parquet file on object storage using the S3 TVF:

```sql
SELECT * FROM s3(
    'uri' = 's3://bucket/path/to/tvf_test/test.parquet',
    'format' = 'parquet',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.region' = 'us-east-1',
    's3.access_key' = 'ak',
    's3.secret_key' = 'sk'
)
ORDER BY p_partkey LIMIT 5;
```

Example query result:

```
+-----------+------------------------------------------+----------------+----------+-------------------------+--------+-------------+---------------+---------------------+
| p_partkey | p_name                                   | p_mfgr         | p_brand  | p_type                  | p_size | p_container | p_retailprice | p_comment           |
+-----------+------------------------------------------+----------------+----------+-------------------------+--------+-------------+---------------+---------------------+
|         1 | goldenrod lavender spring chocolate lace | Manufacturer#1 | Brand#13 | PROMO BURNISHED COPPER  |      7 | JUMBO PKG   |           901 | ly. slyly ironi     |
|         2 | blush thistle blue yellow saddle         | Manufacturer#1 | Brand#13 | LARGE BRUSHED BRASS     |      1 | LG CASE     |           902 | lar accounts amo    |
|         3 | spring green yellow purple cornsilk      | Manufacturer#4 | Brand#42 | STANDARD POLISHED BRASS |     21 | WRAP CASE   |           903 | egular deposits hag |
|         4 | cornflower chocolate smoke green pink    | Manufacturer#3 | Brand#34 | SMALL PLATED BRASS      |     14 | MED DRUM    |           904 | p furiously r       |
|         5 | forest brown coral puff cream            | Manufacturer#3 | Brand#32 | STANDARD POLISHED TIN   |     15 | SM PKG      |           905 |  wake carefully     |
+-----------+------------------------------------------+----------------+----------+-------------------------+--------+-------------+---------------+---------------------+
```

A TVF is essentially a table and can appear anywhere a "table" can appear in SQL statements, such as:

- In the `FROM` clause
- In the `WITH` clause of a CTE
- In `JOIN` statements

### Scenario 2: Creating Views to Simplify Access

You can create logical views for TVFs using the `CREATE VIEW` statement to avoid repeatedly writing connection information and to support permission management:

```sql
-- Create a view based on TVF
CREATE VIEW tvf_view AS 
SELECT * FROM s3(
    'uri' = 's3://bucket/path/to/tvf_test/test.parquet',
    'format' = 'parquet',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.region' = 'us-east-1',
    's3.access_key' = 'ak',
    's3.secret_key' = 'sk'
);

-- View the structure of the view
DESC tvf_view;

-- Query the view
SELECT * FROM tvf_view;

-- Grant access to other users
GRANT SELECT_PRIV ON db.tvf_view TO other_user;
```

### Scenario 3: Importing Data into Doris

Combined with the `INSERT INTO SELECT` syntax, you can import file data into Doris tables:

```sql
-- 1. Create the target table
CREATE TABLE IF NOT EXISTS test_table
(
    id int,
    name varchar(50),
    age int
)
DISTRIBUTED BY HASH(id) BUCKETS 4
PROPERTIES("replication_num" = "1");

-- 2. Import data via TVF
INSERT INTO test_table (id, name, age)
SELECT cast(id as INT) as id, name, cast(age as INT) as age
FROM s3(
    'uri' = 's3://bucket/path/to/tvf_test/test.parquet',
    'format' = 'parquet',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.region' = 'us-east-1',
    's3.access_key' = 'ak',
    's3.secret_key' = 'sk'
);
```

### Scenario 4: Exporting Query Results to Files (Since Version 4.1.0) {#export-query-results}

:::tip
This feature is supported since Apache Doris version 4.1.0 and is currently an experimental feature.
:::

Use `INSERT INTO` with a TVF to export query results as CSV, Parquet, or ORC files to HDFS or S3-compatible object storage.

**Syntax:**

```sql
INSERT INTO tvf_name(
    "file_path" = "<file_path_prefix>",
    "format" = "<file_format>",
    ... -- other connection properties and format options
)
[WITH LABEL label_name]
SELECT ... ;
```

Where `tvf_name` can be:

| TVF Name | Target Storage | Description |
|----------|---------------|-------------|
| `hdfs` | HDFS | Export to Hadoop Distributed File System |
| `s3` | S3-compatible object storage | Export to AWS S3, Alibaba Cloud OSS, Tencent Cloud COS, etc. |

**Common Properties:**

| Property | Required | Description |
|----------|----------|-------------|
| `file_path` | Yes | Output file path prefix. The actual generated file name format is `{prefix}{query_id}_{idx}.{ext}` |
| `format` | No | Output file format, supports `csv` (default), `parquet`, `orc` |
| `max_file_size` | No | Maximum size per file (in bytes). A new file is automatically created when exceeded |
| `file_name_padding` | No | Available since 4.1.6 and 4.2.0. An integer from 0 to 10, default 0. Each writer pads its file sequence numbers on the left with zeros to the specified minimum width. Longer numbers are never truncated. |
| `delete_existing_files` | No | Whether to delete existing files in the target directory before writing, default `false` |

**Additional Properties for CSV Format:**

| Property | Description |
|----------|-------------|
| `column_separator` | Column separator, default is `,` |
| `line_delimiter` | Line delimiter, default is `\n` |
| `compress_type` | Compression format, supports `gz`, `zstd`, `lz4`, `snappy` |

**Example 1: Export CSV to HDFS**

```sql
INSERT INTO hdfs(
    "file_path" = "/tmp/export/csv_data_",
    "format" = "csv",
    "column_separator" = ",",
    "hadoop.username" = "doris",
    "fs.defaultFS" = "hdfs://namenode:8020",
    "delete_existing_files" = "true"
)
SELECT * FROM my_table ORDER BY id;
```

**Example 2: Export Parquet to S3**

```sql
INSERT INTO s3(
    "file_path" = "s3://bucket/export/parquet_data_",
    "file_name_padding" = "5",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.region" = "us-east-1",
    "format" = "parquet"
)
SELECT * FROM my_table WHERE dt = '2024-01-01';
```

If the query matches rows, the first file from each writer ends in `_00000.parquet`. Subsequent files from that writer end in `_00001.parquet`, `_00002.parquet`, and so on.

**Example 3: Export ORC to S3**

```sql
INSERT INTO s3(
    "uri" = "s3://bucket/export/orc_data_",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.region" = "us-east-1",
    "format" = "orc",
    "delete_existing_files" = "true"
)
SELECT c_int, c_varchar, c_string FROM my_table WHERE c_int IS NOT NULL ORDER BY c_int;
```

Starting with 4.1.6 and 4.2.0, you can no longer use [LOCAL](../sql-manual/sql-functions/table-valued-functions/local.md) to read or write files on a BE. If you need the results on a client, export them to remote storage as shown above and download the files.

:::note
- `file_path` is a file name prefix. The actual generated file name format is `{prefix}{query_id}_{idx}.{ext}`, where `idx` starts from 0 and increments.
- When using `delete_existing_files`, the system will delete all files in the directory where `file_path` is located before writing. Use with caution.
- Executing `INSERT INTO TVF` requires ADMIN or LOAD privileges.
- For S3 TVF, the `file_path` property corresponds to the `uri` property.
:::

## Core Features

### Multi-File Matching

The file path (URI) supports using wildcards and range patterns to match multiple files:

| Pattern | Example | Match Result |
|---------|---------|--------------|
| `*` | `file_*` | All files starting with `file_` |
| `{n..m}` | `file_{1..3}` | `file_1`, `file_2`, `file_3` |
| `{a,b,c}` | `file_{a,b}` | `file_a`, `file_b` |

### Using Resource to Simplify Configuration

TVF supports referencing pre-created S3 or HDFS Resources through the `resource` property, avoiding the need to repeatedly fill in connection information for each query.

**1. Create a Resource**

```sql
CREATE RESOURCE "s3_resource"
PROPERTIES
(
    "type" = "s3",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.region" = "us-east-1",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "s3.bucket" = "bucket"
);
```

**2. Use the Resource in TVF**

```sql
SELECT * FROM s3(
    'uri' = 's3://bucket/path/to/tvf_test/test.parquet',
    'format' = 'parquet',
    'resource' = 's3_resource'
);
```

:::tip
- Properties in the Resource serve as default values; properties specified in the TVF will override properties with the same name in the Resource
- Using Resources enables centralized management of connection information for easier maintenance and permission control
:::

### Automatic Schema Inference

You can view the automatically inferred schema of a TVF using the `DESC FUNCTION` syntax:

```sql
DESC FUNCTION s3 (
    "URI" = "s3://bucket/path/to/tvf_test/test.parquet",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "format" = "parquet",
    "use_path_style" = "true"
);
```

```
+---------------+--------------+------+-------+---------+-------+
| Field         | Type         | Null | Key   | Default | Extra |
+---------------+--------------+------+-------+---------+-------+
| p_partkey     | INT          | Yes  | false | NULL    | NONE  |
| p_name        | TEXT         | Yes  | false | NULL    | NONE  |
| p_mfgr        | TEXT         | Yes  | false | NULL    | NONE  |
| p_brand       | TEXT         | Yes  | false | NULL    | NONE  |
| p_type        | TEXT         | Yes  | false | NULL    | NONE  |
| p_size        | INT          | Yes  | false | NULL    | NONE  |
| p_container   | TEXT         | Yes  | false | NULL    | NONE  |
| p_retailprice | DECIMAL(9,0) | Yes  | false | NULL    | NONE  |
| p_comment     | TEXT         | Yes  | false | NULL    | NONE  |
+---------------+--------------+------+-------+---------+-------+
```

**Schema Inference Rules:**

| File Format | Inference Method |
|-------------|------------------|
| Parquet, ORC | Automatically obtains schema from file metadata |
| CSV, JSON | Parses the first row of data to get the schema; default column type is `string` |
| Multi-file matching | Uses the schema of the first file |

### Manually Specifying Column Types (CSV/JSON)

For CSV and JSON formats, you can manually specify column names and types using the `csv_schema` property in the format `name1:type1;name2:type2;...`:

```sql
S3 (
    'uri' = 's3://bucket/path/to/tvf_test/test.csv',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.region' = 'us-east-1',
    's3.access_key' = 'ak',
    's3.secret_key' = 'sk',
    'format' = 'csv',
    'column_separator' = '|',
    'csv_schema' = 'k1:int;k2:int;k3:int;k4:decimal(38,10)'
)
```

**Supported Column Types:**

| Integer Types | Floating-Point Types | Other Types |
|---------------|----------------------|-------------|
| tinyint | float | decimal(p,s) |
| smallint | double | date |
| int | | datetime |
| bigint | | char |
| largeint | | varchar |
| | | string |
| | | boolean |
| | | uuid |

For UUID columns, specify a schema such as `"csv_schema" = "id:int;u:uuid"`. Values accept canonical or compact hexadecimal UUID text; CSV/JSON schema inference does not identify UUID automatically. See the [UUID type](../sql-manual/basic-element/sql-data-types/uuid.md) for input rules.

:::note
- If the column type does not match (e.g., the file contains a string but `int` is specified), the column returns `null`
- If the number of columns does not match (e.g., the file has 4 columns but 5 are specified), missing columns return `null`
:::

## Notes

| Scenario | Behavior |
|----------|----------|
| `uri` matches no files or all files are empty | TVF returns an empty result set; using `DESC FUNCTION` to view the schema will show a placeholder column `__dummy_col` |
| First line of CSV file is empty (file is not empty) | Error message: `The first line is empty, can not parse column numbers` |
