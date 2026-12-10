---
{
    "title": "AUTO_PARTITION_NAME",
    "language": "en",
    "description": "The AUTO_PARTITION_NAME function is used to generate partition names for auto partitions. It supports two modes: RANGE mode generates partition names based on time units, and LIST mode generates partition names based on string values."
}
---

## Description

The AUTO_PARTITION_NAME function is used to generate partition names for auto partitions. It supports two modes: RANGE mode generates partition names based on time units, and LIST mode generates partition names based on string values.

Supported since Apache Doris 2.1.6.

## Syntax

```sql
AUTO_PARTITION_NAME('RANGE', <unit>, <datetime>)
AUTO_PARTITION_NAME('LIST', <value>[, <value> ...])
```

## Parameters

| Parameter | Description |
| ----------- | ----------------------------------------- |
| `'RANGE'` | RANGE partition mode, generates partition names based on time |
| `'LIST'` | LIST partition mode, generates partition names based on string values |
| `<unit>` | Time unit for RANGE mode: `year`, `month`, `day`, `hour`, `minute`, `second`. Type: VARCHAR |
| `<datetime>` | Datetime value for RANGE mode. Type: DATETIME |
| `<value>` | Partition value(s) for LIST mode (can be multiple). Type: VARCHAR |

## Return Value

Returns VARCHAR type, representing the generated partition name.

Special cases:
- RANGE mode: Partition name format is `pYYYYMMDDHHMMSS`, truncated to the corresponding precision based on unit
- LIST mode: Partition name format is `p<value><length>`, multiple values separated by length
- If parameters are invalid, returns an error

## Examples

1. Basic usage: RANGE by day
```sql
SELECT auto_partition_name('range', 'day', '2022-12-12 19:20:30');
```
```text
+------------------------------------------------------------+
| auto_partition_name('range', 'day', '2022-12-12 19:20:30') |
+------------------------------------------------------------+
| p20221212000000                                            |
+------------------------------------------------------------+
```

2. RANGE by month
```sql
SELECT auto_partition_name('range', 'month', '2022-12-12 19:20:30');
```
```text
+--------------------------------------------------------------+
| auto_partition_name('range', 'month', '2022-12-12 19:20:30') |
+--------------------------------------------------------------+
| p20221201000000                                              |
+--------------------------------------------------------------+
```

3. LIST single value
```sql
SELECT auto_partition_name('list', 'helloworld');
```
```text
+-------------------------------------------+
| auto_partition_name('list', 'helloworld') |
+-------------------------------------------+
| phelloworld10                             |
+-------------------------------------------+
```

4. LIST multiple values
```sql
SELECT auto_partition_name('list', 'hello', 'world');
```
```text
+-----------------------------------------------+
| auto_partition_name('list', 'hello', 'world') |
+-----------------------------------------------+
| phello5world5                                 |
+-----------------------------------------------+
```

5. UTF-8 special character support: LIST mode
```sql
SELECT auto_partition_name('list', 'ṭṛì', 'ḍḍumai');
```
```text
+-------------------------------------------------------+
| auto_partition_name('list', 'ṭṛì', 'ḍḍumai')          |
+-------------------------------------------------------+
| p1e6d1e5bec31e0d1e0dumai6                             |
+-------------------------------------------------------+
```

6. Invalid unit parameter
```sql
SELECT auto_partition_name('range', 'years', '2022-12-12');
```
```text
ERROR 1105 (HY000): errCode = 2, detailMessage = range auto_partition_name must accept year|month|day|hour|minute|second for 2nd argument
```

### TIMESTAMPTZ LIST Name Lookup {#timestamptz-list-names}

For TIMESTAMPTZ AUTO LIST partitions using the [UTC automatic partition rules](../../../../table-design/data-partitioning/auto-partitioning.md#timestamptz-partitions) planned for Doris 4.2.x, new partition names use UTC text. This does not change the scalar function: `AUTO_PARTITION_NAME('list', ...)` encodes its string arguments. It does not read table metadata or convert time zones. `CAST(ts AS STRING)` uses the session time zone.

To generate the standard name, use UTC text with the partition column's precision. In a database where you can create tables, run:

```sql
CREATE TABLE tz_name_example (ts TIMESTAMPTZ(6) NOT NULL)
DUPLICATE KEY(ts)
AUTO PARTITION BY LIST(ts) ()
DISTRIBUTED BY HASH(ts) BUCKETS 1
PROPERTIES ("replication_num" = "1");

SET time_zone = '+08:00';
INSERT INTO tz_name_example VALUES ('2024-06-17 08:00:00+08:00');

SET time_zone = '+00:00';
SELECT CAST(ts AS STRING) AS utc_text,
       AUTO_PARTITION_NAME('list', CAST(ts AS STRING)) AS candidate_name
FROM tz_name_example;
```

```text
utc_text                          candidate_name
2024-06-17 00:00:00.000000+00:00    p20242d062d1720003a003a002e0000002b003a0032
```

The generated name matches the actual partition in this example:

```sql
SELECT partition_name
FROM information_schema.partitions
WHERE table_schema = DATABASE() AND table_name = 'tz_name_example'
  AND partition_name IN (
      SELECT AUTO_PARTITION_NAME('list', CAST(ts AS STRING)) FROM tz_name_example
  );
```

```text
partition_name
p20242d062d1720003a003a002e0000002b003a0032
```

Restore the previous session time zone if later statements need it. An explicit UTC string with the same precision also works without changing the session time zone. For `TIMESTAMPTZ(0)`, use `2024-06-17 00:00:00+00:00`; for `TIMESTAMPTZ(6)`, include `.000000`.

For a composite LIST key, supply values in partition-column order. Normalize only TIMESTAMPTZ values. Keep VARCHAR and CHAR values unchanged, even if they look like timestamps with offsets.

#### Name Lookup Limits

The function returns a candidate name, not a guaranteed catalog match:

- A later string argument that starts with `-` can produce a different composite name even on an empty table. For `LIST(ts, v)` with TIMESTAMPTZ(0) value `2024-06-17 00:00:00+00:00` and VARCHAR value `-a`, the actual name is `p20242d062d1720003a003a002b003a00252da2`, while the function returns `p20242d062d1720003a003a002b003a0025_2da2`. Partition creation encodes the combined tuple; the function encodes each argument separately and inserts the extra underscore. UTC normalization does not remove this difference.
- A partition can have a manually assigned name. The function cannot infer that name from values alone.
- Different keys can produce the same encoded name. UTC normalization makes names consistent for equivalent TIMESTAMPTZ instants; it does not add collision detection or automatic suffixes for different keys. A name match alone does not prove that the partition contains the expected key.

Do not alter a string value to force a name match. Use `SHOW PARTITIONS FROM table_name` and inspect the partition values. The function retains its existing string-encoding behavior. Before upgrading existing TIMESTAMPTZ AUTO PARTITION tables, read the [compatibility policy](../../../../table-design/data-partitioning/auto-partitioning.md#timestamptz-auto-partition-upgrade).

### Keywords

    AUTO_PARTITION_NAME,AUTO,PARTITION,NAME
