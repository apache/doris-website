---
{
    "title": "BUILD INDEX",
    "language": "en",
    "description": "Builds indexes for existing data in an OLAP table or selected partitions. Specify the index name in compute-storage integrated mode and omit it in compute-storage decoupled mode."
}
---

## Description

Builds indexes for existing data in an OLAP table or selected partitions. Specify the index name in compute-storage integrated mode and omit it in compute-storage decoupled mode.

## Syntax

```sql
-- Compute-storage integrated mode
BUILD INDEX <index_name> ON <table_name> [partition_list]

-- Compute-storage decoupled mode
BUILD INDEX ON <table_name> [partition_list]
```

Where:

```sql
partition_list
  : PARTITION (<partition_name1>[ , partition_name2 ][ ... ])
```

## Required Parameters

**`<index_name>` (compute-storage integrated mode only)**

> Specifies the identifier (name) of the index, which must be unique within its table.
>
> The identifier must start with a letter character (or any language character if unicode name support is enabled) and cannot contain spaces or special characters unless the entire identifier string is enclosed in backticks (e.g., `My Object`).
>
> The identifier cannot use reserved keywords.
>
> For more details, see Identifier Requirements and Reserved Keywords.

**`<table_name>`**

> Specifies the identifier (name) of the table, which must be unique within its database.
>
> The identifier must start with a letter character (or any language character if unicode name support is enabled) and cannot contain spaces or special characters unless the entire identifier string is enclosed in backticks (e.g., `My Object`).
>
> The identifier cannot use reserved keywords.
>
> For more details, see Identifier Requirements and Reserved Keywords.

## Optional Parameters

**`<partition_list>`**

> Specifies a list of partition identifiers (names) separated by commas, which must be unique within their table.
>
> The identifier must start with a letter character (or any language character if unicode name support is enabled) and cannot contain spaces or special characters unless the entire identifier string is enclosed in backticks (e.g., `My Object`).
>
> The identifier cannot use reserved keywords.
>
> For more details, see Identifier Requirements and Reserved Keywords.

## Access Control Requirements

Users executing this SQL command must have at least the following privileges:

| Privilege  | Object | Notes                                        |
| :--------- | :----- | :------------------------------------------- |
| ALTER_PRIV | Table  | BUILD INDEX is an ALTER operation on a table |

## Usage Notes

- In compute-storage decoupled mode, `BUILD INDEX` operates on the table. Specifying an index name returns `Not support specify index name in cloud mode`. The operation fails if the table contains an index that does not support lightweight index changes.
- Since 4.2.0, compute-storage decoupled mode supports building [tokenized SNII inverted indexes](../../../../table-design/index/inverted-index/overview.md#store-inverted-indexes-in-snii-format) for existing data. For tokenized inverted indexes in other formats, schema change already indexes existing data, so you do not need to run this command.
- You cannot use `BUILD INDEX` on a VARIANT column. If the table has a VARIANT values index, you cannot run this command on any column of the table.
- This command does not apply to regular BloomFilter indexes.
- Use `SHOW BUILD INDEX` to check progress.

## Examples

In compute-storage decoupled mode, if an existing SNII inverted index on `request_logs` needs to cover historical data, run the following statements and check that the job reaches `FINISHED`.

```sql
BUILD INDEX ON request_logs;
SHOW BUILD INDEX;
```

The following examples use compute-storage integrated mode.

- Build index index1 on the entire table1.

  ```sql
  BUILD INDEX index1 ON table1
  ```

- Build index index1 on partitions p1 and p2 of table1.

  ```sql
  BUILD INDEX index1 ON table1 PARTITION(p1, p2)
  ```