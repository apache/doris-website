---
{
    "title": "Convert SQL with SQLGlot",
    "sidebar_label": "SQLGlot",
    "language": "en",
    "description": "Convert PostgreSQL, ClickHouse, Hive, and other SQL dialects to Doris SQL with SQLGlot, and develop an HTTP conversion service for Doris."
}
---

## Overview

Migrating queries from PostgreSQL or other databases to Apache Doris requires adapting dialect differences in functions, data types, and identifiers. [SQLGlot](https://github.com/tobymao/sqlglot) provides SQL parsing and dialect conversion to help convert source queries to Doris SQL and reduce manual rewriting.

SQLGlot is implemented in Python and supports source dialects including PostgreSQL, ClickHouse, Hive, Spark, BigQuery, and Snowflake.

This guide uses the community `tobymao/sqlglot` project and covers two approaches:

- **Standard usage**: convert SQL locally through the Python API or command line.
- **Integration development**: develop an HTTP conversion service that receives requests from Doris FE and returns converted SQL for Doris to execute.

For offline conversion, use the local API or command line. For Doris integration, use the HTTP example as a starting point and deploy and maintain the service for your environment.

SQLGlot is maintained as an independent third-party project. Refer to its release notes for installation requirements and supported features. Execute generated SQL on your target Doris version and validate query results before migration.

## Conversion Flow and Scope

```text
Source SQL from PostgreSQL / Hive / ClickHouse / ...
  → Source dialect Parser: parse the SQL
  → SQLGlot common AST: represent the query as an expression tree
  → Doris Generator: generate SQL in the Doris dialect
  → Doris SQL text
```

SQLGlot converts functions and expressions using built-in rules. Migration also requires the following separate work:

- Migrate data, configure database connections, and execute the generated SQL.
- Design Doris table models, partitions, buckets, and indexes for your workload.
- Check function availability in the target version and deploy any required user-defined functions (UDFs).
- Validate data types, session settings, and query results.

This guide focuses on query conversion. Schema migration also requires adapting table definitions to Doris requirements.

## Installation

### Prerequisites

Install Python and pip. Source installation also requires Git. Python 3.11 or later and an isolated virtual environment are recommended. Check the package metadata of your selected SQLGlot version for its minimum Python requirement.

The following commands use macOS/Linux:

```bash
mkdir sqlglot-doris-demo
cd sqlglot-doris-demo
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
```

Downloading dependencies and source code requires network access. After installation, SQL conversion can run offline.

### Option 1: Install an Official Release

Install SQLGlot from PyPI and check the installed version:

```bash
python -m pip install "sqlglot==30.35.0"
python -c "import sqlglot; print(sqlglot.__version__)"
```

This guide uses `30.35.0`. To use another version, replace the version number based on the [PyPI release history](https://pypi.org/project/sqlglot/#history). Pin your project dependency and run regression tests on representative queries after upgrading.

### Option 2: Install from Official Source

To debug conversion rules or use a specific source revision, run these commands in the activated virtual environment:

```bash
git clone --branch v30.35.0 --depth 1 https://github.com/tobymao/sqlglot.git sqlglot-source
cd sqlglot-source
python -m pip install -e .
python -c "import sqlglot; print(sqlglot.__version__); print(sqlglot.__file__)"
git rev-parse HEAD
cd ..
```

Choose either release installation or source installation. The `-e .` option installs the current checkout in editable mode. Replace the Git tag when using another version. When using `main`, record the actual commit to reproduce conversion results.

These commands install the pure Python version of SQLGlot, which supports local conversion. C extensions are optional, and Doris compilation and deployment are independent. SQLGlot also provides `make install` for editable installation; see the [SQLGlot installation instructions](https://github.com/tobymao/sqlglot#install).

## Local Conversion

Local conversion requires only the installed SQLGlot package. A Python API call or command-line invocation performs the conversion without starting a service or connecting to a database.

### Use the Python API

**Parse and generate in one call**

Create `convert_sql.py` with the following code. Avoid naming the file `sqlglot.py`, which would conflict with the package name.

```python
import sqlglot
from sqlglot.errors import ErrorLevel

source_sql = "SELECT 'hello'::TEXT AS message"

target_sql = sqlglot.transpile(
    source_sql,
    read="postgres",
    write="doris",
    pretty=True,
    unsupported_level=ErrorLevel.RAISE,
)[0]

print(target_sql)
```

Run:

```bash
python convert_sql.py
```

Output:

```sql
SELECT
  CAST('hello' AS STRING) AS message
```

The example converts PostgreSQL `::TEXT` to Doris `CAST(... AS STRING)` and returns SQL text.

Key parameters:

- `read="postgres"`: the source SQL dialect; match it to the actual input dialect.
- `write="doris"`: the target SQL dialect.
- `pretty=True`: format generated SQL with line breaks and indentation.
- `unsupported_level=ErrorLevel.RAISE`: raise an exception for unsupported cases recognized by the converter.

`transpile()` returns a list of SQL strings. The example contains one statement and uses `[0]` to retrieve it. For a multi-statement script, iterate over the returned list.

**Parse and generate separately**

To inspect or modify the abstract syntax tree (AST), call the parsing and generation interfaces separately:

```python
import sqlglot
from sqlglot.errors import ErrorLevel

source_sql = "SELECT 'hello'::TEXT AS message"
tree = sqlglot.parse_one(source_sql, read="postgres")

target_sql = tree.sql(
    dialect="doris",
    pretty=True,
    unsupported_level=ErrorLevel.RAISE,
)
print(target_sql)
```

Both interfaces use SQLGlot's built-in dialect implementations and are available after installing the package.

### Use the Command Line

Convert PostgreSQL SQL to Doris SQL:

```bash
python -m sqlglot "SELECT 'hello'::TEXT AS message" --read postgres --write doris
```

The command line applies identifier quoting rules, for example adding backticks around the alias `message`. Identifier quoting can therefore differ from the Python API example.

Use `-` to read SQL from standard input and write the result to a target file:

```bash
python -m sqlglot - --read postgres --write doris < input.sql > output.doris.sql
```

The `input.sql` file should contain SQL statements only. For PostgreSQL `psql` scripts, first handle client commands such as `\set` and `\copy`.

The command line warns about some unsupported conversions by default; also check standard error. Use the Python API to configure `unsupported_level` or custom error handling. The CLI `--error-level` option controls parsing errors, while the API `unsupported_level` parameter controls unsupported-generation diagnostics.

### Specify Other Source Dialects

Keep the target as `doris` and select `read` for your actual input:

- PostgreSQL: `read="postgres"`.
- ClickHouse: `read="clickhouse"`.
- Hive: `read="hive"`.
- Spark SQL: `read="spark"`.
- BigQuery: `read="bigquery"`.
- Snowflake: `read="snowflake"`.

Conversion coverage depends on the SQLGlot version and the target syntax and functions supported by Doris. For Hive and Spark SQL, select the dialect based on the actual execution engine.

## Error Handling and Migration Validation

Common conversion and execution issues include:

- `ParseError`: check the `read` dialect, input SQL, and SQLGlot version. Confirm source SQL validity on the source database.
- `UnsupportedError`: save the source SQL and full error message, then check the conversion rule and target-version support.
- Doris execution failure: check functions, data types, syntax, and the database environment. Unknown functions may be preserved by name; confirm target support.
- Result differences: check data, result types, NULLs, precision, time zones, and ordering settings on both engines.

`unsupported_level=RAISE` raises errors only for unsupported cases the converter recognizes. Generated SQL still needs validation on Doris. `transpile()` does not query table schemas; type-dependent conversions may require schema information or type inference. See [SQLGlot conversion limitations](https://github.com/tobymao/sqlglot#unsupported-errors).

Before migration, execute source and generated SQL against the same logical data with fixed session settings. Compare column types, row values, NULLs, duplicates, and final ordering. Also test boundary values for Decimal, floating-point, date/time, array, and JSON types.

For data loading and ongoing synchronization, see the [Doris migration overview](../../migration/overview.md).

## Develop an HTTP Conversion Service for Doris

### Integration Flow and Responsibilities

Wrap SQLGlot in an HTTP service for applications to call directly, or integrate it with the Doris dialect conversion entry point:

```text
Standalone conversion:
Caller → HTTP service → SQLGlot → return Doris SQL text

Doris integration:
Client submits source-dialect SQL to Doris through the MySQL protocol
  → FE selects the conversion entry point using sql_dialect
  → FE sends an HTTP POST to sql_converter_service_url
  → Your service calls SQLGlot and returns Doris SQL text
  → FE parses and plans the query; Doris executes the converted SQL
  → Client receives query results
```

The HTTP service receives SQL text and returns conversion results without database connections. Before executing table queries, migrate the data or configure an external catalog so Doris can access the required databases and tables.

The following example accepts one query only. It does not support DDL, DML, EXPLAIN, multi-statement scripts, or client commands. Add validation, conversion rules, and tests before expanding the supported statement scope.

### Doris Interface Contract

Match the service interface to your deployed Doris version. For request formats and plugin configuration, refer to:

- [HttpDialectUtils.java](https://github.com/apache/doris/blob/branch-4.2/fe/fe-core/src/main/java/org/apache/doris/plugin/dialect/HttpDialectUtils.java): HTTP requests, responses, and failure handling.
- [HttpDialectConverterPlugin.java](https://github.com/apache/doris/blob/branch-4.2/fe/fe-core/src/main/java/org/apache/doris/plugin/dialect/HttpDialectConverterPlugin.java): service URL configuration and accepted source dialects.

The example uses protocol `v1` at `/api/v1/convert`. FE sends HTTP POST with `Content-Type: application/json` and the following body:

```json
{
  "version": "v1",
  "sql_query": "SELECT 'hello'::TEXT AS message",
  "from": "postgres",
  "to": "doris",
  "source": "text",
  "case_sensitive": "0",
  "enable_sql_convertor_features": [""],
  "config": "{}"
}
```

`sql_query` contains the SQL to convert. The `from` and `to` fields map to SQLGlot's `read` and `write` parameters. The HTTP service handles the remaining fields according to the interface contract.

`enable_sql_convertor_features` comes from the session variable of the same name, split on commas (allowed values: `ctas`, `delete_all_comment`); with the variable's default empty value, FE sends `[""]`, which the example service below treats as no feature enabled. The feature values are case-insensitive: since 4.2.0, FE sends them in lowercase, while earlier versions send them as entered, so compare them case-insensitively in your service. `config` comes from the session variable `sql_convertor_config` and is sent as a string (default `'{}'`).

On success, return HTTP 200 with:

```json
{
  "version": "v1",
  "data": "SELECT CAST('hello' AS STRING) AS message",
  "code": 0,
  "message": "Success"
}
```

`data` is the generated SQL string, and `code=0` indicates conversion success. On conversion failure, return a nonzero `code` and explain the cause in `message`. For example, submitting two SELECT statements returns:

```json
{
  "version": "v1",
  "data": "",
  "code": 1,
  "message": "ValueError: Exactly one query is required"
}
```

FastAPI returns HTTP 422 for request parameter or JSON validation failures.

### Minimal Example

This section uses FastAPI, Pydantic 2, and Uvicorn to implement a basic conversion endpoint for local development and integration testing. Production access control, resource limits, and monitoring are discussed at the end of this section.

Return to the `sqlglot-doris-demo` directory, activate the virtual environment, and install dependencies:

```bash
source .venv/bin/activate
python -m pip install "fastapi>=0.115,<1" "pydantic>=2,<3" "uvicorn>=0.30,<1"
```

Use the SQLGlot version installed earlier. After validation, run `python -m pip freeze > requirements.txt` to record dependency versions.

Create `converter_server.py` with:

```python
import json
from typing import Literal

import sqlglot
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field
from sqlglot import exp
from sqlglot.errors import ErrorLevel, SqlglotError

app = FastAPI(title="SQL conversion example")
READ_DIALECTS = {"postgres", "clickhouse", "hive", "spark", "bigquery", "snowflake"}


class ConvertRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    version: Literal["v1"] = "v1"
    sql_query: str = Field(min_length=1, max_length=100_000)
    source_dialect: str = Field(alias="from")
    target_dialect: Literal["doris"] = Field(default="doris", alias="to")
    source: Literal["text"] = "text"
    case_sensitive: Literal["0"] = "0"
    enable_sql_convertor_features: list[str] = Field(default_factory=list)
    config: str | None = None


def convert_one(sql: str, read: str) -> str:
    if read not in READ_DIALECTS:
        raise ValueError(f"Unsupported source dialect: {read}")
    statements = sqlglot.parse(sql, read=read, error_level=ErrorLevel.RAISE)
    trees = [tree for tree in statements if tree is not None]
    if len(trees) != 1:
        raise ValueError("Exactly one query is required")
    tree = trees[0]
    excluded = (exp.DDL, exp.DML, exp.Command, exp.Into, exp.Lock)
    if not isinstance(tree, exp.Query) or any(isinstance(node, excluded) for node in tree.walk()):
        raise ValueError("Only a single query without DDL/DML, INTO or locking is supported")
    return tree.sql(dialect="doris", unsupported_level=ErrorLevel.RAISE)


def response(data: str = "", code: int = 0, message: str = "Success") -> dict:
    return {"version": "v1", "data": data, "code": code, "message": message}


@app.get("/healthz")
def health() -> dict:
    return {"status": "ok", "sqlglot_version": sqlglot.__version__}


@app.post("/api/v1/convert")
def convert(request: ConvertRequest) -> dict:
    try:
        enabled = [item for item in request.enable_sql_convertor_features if item.strip()]
        config = json.loads(request.config) if request.config else {}
        if enabled or config != {}:
            raise ValueError("This example does not implement converter features or config")
        return response(data=convert_one(request.sql_query, request.source_dialect))
    except (SqlglotError, ValueError) as exc:
        return response(code=1, message=f"{type(exc).__name__}: {exc}")
    except Exception:
        return response(code=1, message="Internal conversion error")
```

Implementation notes:

- Each request parses and generates independently and returns the conversion result. No database driver or account is required.
- `case_sensitive` accepts only `"0"` and uses SQLGlot's default dialect identifier rules. Add implementation and tests for other case-handling modes.
- `enable_sql_convertor_features` accepts an empty list or blank string items only. `config` accepts `"{}"`, null, an empty string, or omission. Nonempty configuration and unknown fields are rejected.
- Statement checks limit the input scope. A UDF in a SELECT can still have side effects; configure the required permissions in Doris.
- `sql_query` is limited to 100,000 characters. Configure request-body byte limits, CPU and memory limits, and conversion timeouts separately.

### Start and Test the Standalone Endpoint

In the directory containing `converter_server.py`, start the service:

```bash
python -m uvicorn converter_server:app --host 127.0.0.1 --port 5001
```

The service runs in the foreground; press `Ctrl+C` to stop it. Binding to `127.0.0.1` allows access only from clients in the same host network environment.

In another terminal, check its health:

```bash
curl --fail-with-body http://127.0.0.1:5001/healthz
```

Send a conversion request:

```bash
curl --fail-with-body http://127.0.0.1:5001/api/v1/convert \
  -H 'Content-Type: application/json' \
  --data-binary @- <<'JSON'
{
  "version": "v1",
  "sql_query": "SELECT 'hello'::TEXT AS message",
  "from": "postgres",
  "to": "doris",
  "source": "text",
  "case_sensitive": "0",
  "enable_sql_convertor_features": [],
  "config": "{}"
}
JSON
```

On success, the response matches the JSON shown earlier, with generated Doris SQL in `data`. This verifies the conversion endpoint independently. `curl --fail-with-body` checks HTTP errors; also inspect `code` to determine conversion status.

Direct endpoint calls can use all six source dialects in the example allowlist. Calls through Doris must also satisfy the built-in HTTP plugin's dialect restrictions, described next.

### Configure Doris and Test the Integration

Run the following in Doris to inspect the related variables:

```sql
SHOW GLOBAL VARIABLES LIKE 'sql_converter_service_url';
SHOW VARIABLES LIKE 'sql_dialect';
```

Variable descriptions:

- `sql_converter_service_url`: a global variable specifying the conversion service endpoint called by FE. Start the service before configuring this variable.
- `sql_dialect`: a session variable specifying the dialect of SQL submitted on the current connection.

Use an account with the required permissions to configure the service URL. This example assumes FE and the service share the same host network environment:

```sql
SET GLOBAL sql_converter_service_url = 'http://127.0.0.1:5001/api/v1/convert';
```

For cross-host or container deployment, use a hostname or network address reachable by FE and configure the service bind address and firewall. Inside Docker, `127.0.0.1` refers to the container itself; configure an appropriate address to reach a host service. The example has no authentication; restrict access to a controlled network.

Connect to the Doris FE query port with a MySQL client:

```bash
mysql -h <fe-host> -P <query-port> -u <user> -p
```

Replace `<fe-host>`, `<query-port>`, and `<user>` with your settings. The query port defaults to 9030. Set the dialect and run the query in the same connection:

```sql
SET sql_dialect = 'postgres';
SELECT 'hello'::TEXT AS message;
SET sql_dialect = 'doris';
```

On success, Doris returns one row with `message` equal to `hello`. This constant query verifies the path from FE through the conversion service to generated-SQL execution. Validate business queries with their actual tables and data.

The example service rejects SET and other non-query statements. Doris's HTTP conversion implementation may fall back to the original statement and process it with native syntax. Confirm this behavior in your deployed version before switching and restoring session dialects.

The referenced Doris HTTP plugin accepts `presto`, `trino`, `hive`, `spark`, `postgres`, `clickhouse`, and `starrocks`; BigQuery and Snowflake are not listed. The dialects jointly supported by that plugin and this example are PostgreSQL, ClickHouse, Hive, and Spark. Extend `READ_DIALECTS` and add tests before accepting Presto, Trino, or StarRocks requests. Check the deployed version for the actual plugin dialect list.

After testing, restore the session dialect to `doris`. To remove the service URL configuration, have an administrator restore its previous global value.

### Failure Fallback and Production Considerations

The referenced `HttpDialectUtils` logs failures and returns the original SQL when an HTTP request fails, the response `code` is nonzero, the protocol version does not match, or a request exception occurs. Doris may then parse the original SQL as native syntax. Client errors may come from that later stage; check both service responses and FE logs.

:::caution
Since 4.0.3, FE sets no connect or read timeout on its HTTP request to the conversion service. If the service accepts the connection but never responds, the statement waits indefinitely and does not fall back to the original SQL. Keep the conversion service highly available and monitor it. Versions 4.0.0 to 4.0.2 set a 3-second connect timeout and a 10-second read timeout, and fall back to the original SQL after a timeout.
:::

When using this fallback behavior:

- `unsupported_level=RAISE` controls conversion errors inside the service only. Configure database read/write permissions in Doris.
- If the original SQL is compatible with Doris, it may execute successfully after fallback. Use the `::TEXT` example above and check that the service actually received a request.
- If conversion failure must stop execution, add the necessary control in the caller, proxy, or Doris integration layer.

Before production deployment, add and validate:

1. **Compatibility tests**: pin SQLGlot and Doris versions; cover valid input, NULL, invalid input, empty input, multiple statements, DDL/DML, unimplemented parameters, and concurrent requests. Compare local API and HTTP outputs.
2. **Resource and availability controls**: limit request size, complexity, concurrency, and queue time. Use terminable worker processes when conversion must stop on timeout; a thread may keep running after its caller times out.
3. **FE request behavior**: the referenced HTTP utility does not explicitly configure connection or read timeouts. Synchronous requests may increase query latency. Verify network timeouts, connection failures, and service unavailability in your deployed version.
4. **Access control and transport security**: restrict request sources and configure a gateway and TLS as needed. Before adding endpoint authentication, confirm that the FE client can send the required credentials; the referenced request implementation does not set custom authentication headers.
5. **Logging and monitoring**: record request identifiers, versions, latency, success rates, and error types. SQL and exception text may contain sensitive information; configure redaction and log access controls.

Implement these production capabilities on top of the example. Conversion coverage depends on SQLGlot rules and the Doris version; validate business-query compatibility after HTTP integration.

## References

- [SQLGlot repository and installation instructions](https://github.com/tobymao/sqlglot#install)
- [SQLGlot Python API documentation](https://sqlglot.com/sqlglot.html)
- [SQLGlot PyPI package](https://pypi.org/project/sqlglot/)
- [SQLGlot command-line implementation](https://github.com/tobymao/sqlglot/blob/main/sqlglot/__main__.py)
- [SQLGlot supported dialects](https://github.com/tobymao/sqlglot#supported-dialects)
- [Doris HTTP protocol and failure fallback](https://github.com/apache/doris/blob/branch-4.2/fe/fe-core/src/main/java/org/apache/doris/plugin/dialect/HttpDialectUtils.java)
- [Doris HTTP conversion plugin](https://github.com/apache/doris/blob/branch-4.2/fe/fe-core/src/main/java/org/apache/doris/plugin/dialect/HttpDialectConverterPlugin.java)
- [Doris global variable definitions](https://github.com/apache/doris/blob/branch-4.2/fe/fe-core/src/main/java/org/apache/doris/qe/GlobalVariable.java)
- [FastAPI introduction](https://fastapi.tiangolo.com/tutorial/first-steps/)
- [Pydantic fields and aliases](https://docs.pydantic.dev/latest/concepts/fields/)
