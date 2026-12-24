---
{
    "title": "PostgreSQL Schema Change Sync",
    "language": "en",
    "sidebar_label": "Schema Change Sync",
    "description": "Describes the Schema Change switch and supported changes of PostgreSQL CDC Auto Table Creation Sync, the evolve and ignore values with their default and configuration, the pause behavior after an unsupported change, and the steps and limits for checking the target table and resuming the job manually.",
    "keywords": [
        "PostgreSQL Schema Change",
        "PostgreSQL CDC",
        "Auto Table Creation Sync",
        "Continuous Load",
        "Streaming Job",
        "ADD COLUMN",
        "DROP COLUMN"
    ]
}
---

:::caution Experimental feature

Doris continuous load is experimental and supported starting with Doris 4.1.5.

:::

<!-- Knowledge type: Concept -->
<!-- Applicable scenario: Upstream schema changes during PostgreSQL Auto Table Creation Sync -->

PostgreSQL Schema Change Sync automatically applies upstream PostgreSQL column changes to Doris during continuous load. This capability applies only to [PostgreSQL CDC with Auto Table Creation](./continuous-load-postgresql-database.md). It is not supported by [PostgreSQL CDC with SQL Mapping](./continuous-load-postgresql-table.md).

## Supported Schema Changes

Automatic synchronization is enabled by default (`schema_change_behavior=evolve`) and covers the following changes:

| PostgreSQL change | Doris behavior |
| --- | --- |
| Add a column (`ADD COLUMN`) | Automatically adds a column with the same name, using the type defined by the [PostgreSQL Data Type Mapping](./data-type-mapping-postgresql.md). |
| Drop a column (`DROP COLUMN`) | Automatically drops the column with the same name. |
| Column rename, or columns added and dropped in the same detected change | Pauses the job for manual handling, so that a rename is not mistaken for a dropped column. |
| Column type change | Pauses the job when the native type OID changes. Length or precision adjustments that keep the same OID do not pause the job and do not change the Doris column type. |
| Primary key change | Pauses the job for manual handling. |
| DEFAULT, `NULL` / `NOT NULL`, and other constraint changes | Not synchronized. Check the target table compatibility yourself. |
| Index and other table-level operations | Not synchronized. `TRUNCATE` and `DROP TABLE` do not truncate or drop the Doris table. |

Doris detects schema changes through Relation events. Running only the DDL does not synchronize the change immediately; Doris applies it after the table receives a subsequent INSERT, UPDATE, or DELETE. Change the source table schema only after the full snapshot completes and the job enters incremental synchronization.

An added column does not copy the default value or the `NOT NULL` constraint, and existing rows in Doris are not backfilled.

Since 4.1.6 / 4.2.0, the job pauses when it encounters an unsupported change listed in the table. Doris 4.1.5 skips unsupported changes: the job keeps running and the Doris table is not modified. On 4.1.5, before you make such a change, pause the job, change the Doris table manually, verify that both schemas are compatible, and then resume the job.

## Configure Schema Change Behavior

Since 4.1.6 / 4.2.0, you can set `schema_change_behavior` in `FROM POSTGRES (...)`. This optional string parameter is case-insensitive and defaults to `evolve`.

| Value | Behavior and use case |
| --- | --- |
| `evolve` | Doris synchronizes supported column changes automatically. An unsupported column or primary key change pauses the job; handle it by following the [recovery steps](#recovery-after-an-unsupported-change). |
| `ignore` | Use this value if you maintain the Doris table schema yourself. Source schema changes do not modify the target table, and data continues to be synchronized. Write errors caused by incompatible schemas can still fail or pause the job. |

To disable schema synchronization when you create a job, add `"schema_change_behavior" = "ignore"` to `FROM POSTGRES (...)`. For an existing job, pause the job first, and then change the value through `ALTER JOB`.

## Example

### Disable Schema Synchronization

The following example uses the job and target database created in [PostgreSQL CDC with Auto Table Creation](./continuous-load-postgresql-database.md). Before running it, make sure that the target table can accept subsequent data. If you use your own job, replace the job name and the target database name.

```sql
PAUSE JOB WHERE jobname = 'test_postgres_job';
ALTER JOB test_postgres_job
FROM POSTGRES (
    "schema_change_behavior" = "ignore"
)
TO DATABASE target_test_db;
RESUME JOB WHERE jobname = 'test_postgres_job';
```

After the job resumes, data synchronization continues, and subsequent source column changes no longer modify the Doris table automatically.

Changing the value back to `evolve` re-enables schema synchronization, but **changes skipped while the job used `ignore` are not applied afterward**. Before you re-enable it, change the target table manually so that it is compatible with the current source table schema.

## Recovery After an Unsupported Change

Since 4.1.6 / 4.2.0, if the job pauses because of an unsupported change, recover it with the following steps.

1. Check the job status and error in Doris:

   ```sql
   SELECT Name, Status, ErrorMsg
   FROM jobs("type" = "insert")
   WHERE Name = 'test_postgres_job';
   ```

   If `Status` is `PAUSED` and `ErrorMsg` contains `[SCHEMA_CHANGE_UNSUPPORTED]`, you must handle the schema change manually. This error does not trigger automatic recovery. Because Doris detects PostgreSQL schema changes through Relation events, the error message does not contain the original SQL. It describes only the detected change, such as a column type OID change (`Column 'amount' changes its source type from int4 to int8 (OID 23 -> 20)`) or added and removed columns (`columns added=[...]`, `removed=[...]`). Since 4.2.0, the error message also contains the Doris target table mapped from the source table (`Table: <source_schema>.<source_table> -> <target_db>.<target_table>`). In 4.1.6, it identifies only the source table (`Table: <source_schema>.<source_table>`), and `ErrorMsg` escapes characters such as `->`, `=`, and `'`; for example, `->` is shown as `-\u003e`. To view the complete table schemas before and after the change, search for `[SCHEMA-CHANGE-DETAIL]` in `cdc-client.log` in the BE log directory.

2. Check the corresponding Doris target table and change it manually to a compatible schema. Run `SHOW CREATE TABLE` to view the target table definition, and compare it with the changed source table: column names, type value ranges, nullability, and whether the target table key still identifies the correct row for updates and deletes. Every column of the changed source table that is not excluded by `exclude_columns` must exist in the target table; the target table can keep extra columns. The recovery check **verifies only column names and does not check whether types, nullability, and primary keys are compatible**. You must confirm these yourself.

   For example, if a signed source column changes from `SMALLINT` to `INT` and the pre-created Doris target column already uses `BIGINT`, the target column can hold the new value range. If the other checks also pass, you can keep the existing definition.

   If the error message lists both added and removed columns, the source may have renamed a column or dropped one column and added another. Check the original SQL in your source migration scripts or DDL history to confirm which operation ran. If a column was dropped and another was added, prepare a Doris column that corresponds to the new source column, and decide whether to keep the old column based on your business needs.

   If a source column was renamed, prepare a column with the new name. The job may replay data after the last committed offset, so you may also need to keep the old column to receive data from before the change. Do not just rename the target column.

3. After the target table schema changes finish and you confirm that the target table is compatible, resume the job manually:

   ```sql
   RESUME JOB WHERE jobname = 'test_postgres_job';
   ```

   Running this command accepts the unsupported changes of this round; Doris does not apply these changes to the target table. You must run it even if the target table was already compatible. If a required column is missing, the job pauses again.

4. Query the status and error again, confirm that the sync offset (`CurrentOffset`) continues to advance, and check that the affected data in the target table continues to be updated. A `RUNNING` status alone does not guarantee that subsequent writes succeed.

This confirmation remains valid until the next sync task commits successfully. Other unsupported changes encountered before that commit may also be accepted, so check the target table compatibility for them as well. If the FE restarts before the commit, check the target table and resume the job again. Switching to `ignore` does not replace necessary target table changes.

## Considerations

- If an added column already exists or a dropped column does not exist, Doris skips the operation so that a retry does not report an error.
- In `evolve` mode, if one change event contains both supported and unsupported operations, the job pauses first instead of applying only the supported part. Before you resume the job, check the target table against the complete schema after the change.
- Columns excluded by `exclude_columns` do not take part in target column DDL or the corresponding column-level unsupported-change checks; the primary key check still applies. A rename that involves a column that is not excluded can still pause the job.

## Related Docs

- [PostgreSQL CDC with Auto Table Creation](./continuous-load-postgresql-database.md)
- [PostgreSQL Data Type Mapping](./data-type-mapping-postgresql.md)
- [Continuous Load Overview](./continuous-load-overview.md)
