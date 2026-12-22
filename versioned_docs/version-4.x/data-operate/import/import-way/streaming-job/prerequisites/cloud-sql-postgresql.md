---
{
    "title": "Google Cloud SQL for PostgreSQL",
    "language": "en",
    "description": "Prepare Google Cloud SQL for PostgreSQL for Doris continuous load.",
    "keywords": [
        "Google Cloud SQL for PostgreSQL",
        "Doris continuous load",
        "wal_level",
        "CDC"
    ]
}
---

:::caution Experimental feature

Doris continuous load is experimental and supported starting with Doris 4.1.5.

:::

<!-- Knowledge type: Procedure / Configuration parameters -->
<!-- Applicable scenario: Pre-deployment check / Environment configuration -->

Prepare a Google Cloud SQL for PostgreSQL primary instance for Doris continuous load. Doris can read a snapshot and then stream changes from the write-ahead log (WAL) through logical replication, or stream changes only.

## Prerequisite Checklist

| Check | Requirement |
| --- | --- |
| Logical replication | `wal_level = logical` and available replication slots and WAL senders |
| Sync user | `LOGIN`, `REPLICATION`, and read access to the source tables |
| Source tables | Each table to sync has a primary key |
| Network | Both the Doris FE and the CDC Client on the BE can reach the instance. The default port is `5432`. |

For private IP, check routing to the instance. For direct public IP connections, allow only the required outbound IPs under **Connections > Networking > Authorized networks**. Configure clients to meet the instance’s encryption requirements.

## Step 1: Enable Logical Decoding

Doris reads WAL changes through logical decoding. You do not need to enable point-in-time recovery (PITR) for this. Run these queries on the primary. If `wal_level` is already `logical`, skip the flag change.

```sql
SHOW wal_level;
SHOW max_replication_slots;
SHOW max_wal_senders;
SHOW max_connections;
```

In the Google Cloud console, open **Cloud SQL > Instances**, select the primary, and click **Edit**. Under **Flags**, set `cloudsql.logical_decoding` to **On**, click **Done**, and save. Schedule a maintenance window because the primary restarts and read replicas may also restart. Reconnect and verify that `wal_level = logical`.

![Cloud SQL logical decoding flag and the resulting PostgreSQL WAL level](/images/next/data-operate/streaming-job/cloud-sql-postgresql.svg)

Doris automatically uses the built-in `pgoutput` plugin. You do not need to configure it or install the `pglogical` extension. See [Configure logical replication in Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/replication/configure-logical-replication).

## Step 2: Create the Sync User

As an administrator with grant privileges, replace `source_db`, the schema, and the table names with your own values. Set a strong password for the sync user.

```sql
CREATE USER doris_sync WITH LOGIN REPLICATION PASSWORD 'REPLACE_WITH_A_STRONG_PASSWORD';
GRANT CONNECT ON DATABASE source_db TO doris_sync;
```

Connect to `source_db` and run the following statements. Both `rolcanlogin` and `rolreplication` should be `true`.

```sql
GRANT USAGE ON SCHEMA public TO doris_sync;
GRANT SELECT ON TABLE public.orders, public.customers TO doris_sync;
SELECT rolcanlogin, rolreplication FROM pg_roles WHERE rolname = 'doris_sync';
```

## Step 3: Choose How to Manage the Publication

If the sync user has only the privileges above, have a role that owns the source tables and has `CREATE` on `source_db` create a publication in that database.

```sql
CREATE PUBLICATION doris_pub_custom FOR TABLE public.orders, public.customers;
```

Set `publication_name` to `doris_pub_custom` in the job. Add new tables to this publication when you expand the sync scope. Omit `slot_name` to let Doris manage the replication slot.

If the sync user owns all the source tables, grant the following privilege and omit `publication_name` to let Doris manage the publication.

```sql
GRANT CREATE ON DATABASE source_db TO doris_sync;
```

## Create the Sync Job

Follow [PostgreSQL CDC with Auto Table Creation](../continuous-load-postgresql-database.md) or [PostgreSQL CDC with SQL Mapping](../continuous-load-postgresql-table.md).

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Publication creation fails | Check table ownership and database `CREATE` privilege, or use a pre-created publication. |
| `remaining connection slots are reserved` | Compare `pg_stat_activity` with `max_connections`. Run fewer snapshots concurrently or increase instance capacity. |
| WAL keeps growing | Inspect `active` and `restart_lsn` in `pg_replication_slots` for stalled slots. |
