---
{
    "title": "SHOW PROCESSLIST",
    "language": "en",
    "description": "View connections visible to the current user, the SQL statements running on them, and the FE for each connection."
}
---

## Description

Displays the thread that the user is running.  
Since 4.0.0, the command lists the connections of all FEs in the cluster by default, and the `FE` column shows the FE each connection belongs to.

To list only the connections of the current FE, set the session variable:
```sql
SET fetch_all_fe_for_system_table = false;
```
Before 4.0.0, the command lists only the connections of the current FE by default, and the session variable is `show_all_fe_connection` (default `false`).

## Syntax

```sql
SHOW [FULL] PROCESSLIST
```

## Optional Parameters

**1. `FULL`**

> Displays the full SQL text. `FULL` does not change which connections you can see.

## Return Value

| column           | Instructions                                   |
|------------------|--------------------------------------|
| CurrentConnected | Whether the connection is current                              |
| Id               | The unique identification of this thread                            |
| User             | The user who started this thread                            |
| Host             | The IP address and port number of the client sending the request are recorded                |
| LoginTime        | Time to establish a connection                              |
| Catalog          | In which data directory is the command currently executed                    |
| Db               | On which database is the command being executed? If no database is specified, the value is NULL |
| Command          | The command that the thread is executing at this moment                         |
| Time             | Time when the previous command is submitted to the current status, in seconds                 |
| State            | State of thread                                |
| QueryId          | ID of the current query statement                           |
| TraceId          | Trace ID that the client set for the session with `SET session_context = 'trace_id:<id>'`; empty if not set |
| Info             | Generally, the statement executed by the thread is recorded, and only the first 100 characters are displayed by default         |
| FE               | The FE that the connection is on |
| CloudCluster     | Compute group in compute-storage decoupled mode. Starting with 4.1.6 / 4.2.0, this column shows the current session's compute group first. If the session has none, it shows the group recorded for the connection, or NULL if neither is set. |
| Protocol         | Protocol that the connection uses: `MySQL` or `ArrowFlightSQL`. Since 5.0.0 |

Common Command types are as follows:

| column | Instructions |
| -- | -- |
| Query | The thread is executing a statement |
| Sleep | Waiting for the client to send it an execution statement |
| Quit | The thread is exiting |
| Kill | Executing the kill statement |

## Access Control Requirements

The user who executes this SQL command must have at least the following permissions:

| Privilege    | Object    | Notes                      |
|:-------------|:----------|:---------------------------|
| ADMIN_PRIV | Global | Required to view other users' connections. Since 4.2.0, requests between FEs must include the requesting user's identity. The remote FE uses that identity to filter connections and rejects requests without it. |

## Examples

```sql
SHOW PROCESSLIST
```

```text
+------------------+----+------+-----------------+---------------------+----------+------+---------+------+-------+-----------------------------------+---------+-----------------------+------------+--------------+----------+
| CurrentConnected | Id | User | Host            | LoginTime           | Catalog  | Db   | Command | Time | State | QueryId                           | TraceId | Info                  | FE         | CloudCluster | Protocol |
+------------------+----+------+-----------------+---------------------+----------+------+---------+------+-------+-----------------------------------+---------+-----------------------+------------+--------------+----------+
| Yes              |  0 | root | 127.0.0.1:34650 | 2025-01-21 12:01:02 | internal | test | Query   |    0 | OK    | c84e397193a54fe7-bbe9bc219318b75e |         | select 1              | 10.16.10.6 | NULL         | MySQL    |
| No               |  1 | root | 127.0.0.1:34776 | 2025-01-21 12:01:07 | internal |      | Sleep   |   29 | EOF   | 886ffe2894314f50-8dd73a6ca06699e4 |         | show full processlist | 10.16.10.6 | NULL         | MySQL    |
+------------------+----+------+-----------------+---------------------+----------+------+---------+------+-------+-----------------------------------+---------+-----------------------+------------+--------------+----------+
```


