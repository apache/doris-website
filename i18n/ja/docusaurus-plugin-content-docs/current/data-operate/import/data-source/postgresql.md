---
{
    "title": "PostgreSQL",
    "language": "ja",
    "description": "Doris では、JDBC Catalog を使った必要に応じたデータロード、Streaming Job による全量データと増分データの継続同期、Flink Doris Connector による CDC 同期など、複数の方法で PostgreSQL からデータをロードできます。"
}
---

Doris では、次の方法で PostgreSQL からデータをロードできます。

- **JDBC Catalog を使った PostgreSQL からのデータロード**

Doris は JDBC Catalog を使って PostgreSQL を外部カタログとしてマッピングします。これにより、PostgreSQL のデータに対して SQL クエリを直接実行できます。`INSERT INTO` または `CREATE TABLE AS SELECT` と組み合わせることで、一度限りの移行や定期的なバッチでのデータロードに利用できます。

- **Streaming Job を使った PostgreSQL データの継続同期**

Doris は Streaming Job を使って、PostgreSQL の全量データと増分データを Doris に継続的に同期します。[Flink CDC](https://github.com/apache/flink-cdc) の読み取り機能を組み込むことで、Doris はジョブを継続して実行し、PostgreSQL から WAL を読み取って、そのデータを Doris のテーブルに書き込みます。SQL マッピングによる同期とテーブル自動作成による同期の二つのモードをサポートします。Doris 4.1.0 以降で利用できます。

- **Flink Doris Connector を使った PostgreSQL からのデータロード**

Flink Doris Connector と Flink Postgres CDC を組み合わせると、リアルタイムに同期できます。Flink で追加のストリーム処理が必要な場合に適しています。このコネクタには、データベース全体をワンクリックで同期できるツールも用意されています。詳細は [Flink Doris Connector](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md) を参照してください。

- **サードパーティツールを使った PostgreSQL からのデータロード**

[DataX](../../../connection-integration/data-integration/datax.md)、[SeaTunnel](../../../connection-integration/data-integration/seatunnel.md)、[CloudCanal](../../../connection-integration/data-integration/cloudcanal.md) などのデータ統合ツールでも、PostgreSQL から Doris にデータを同期できます。

一度限りのデータ移行には、ほとんどの場合、JDBC Catalog をそのまま利用できます。全量データと増分データを継続的に同期する必要がある場合は、Streaming Job を推奨します。

## JDBC Catalog を使った PostgreSQL からのデータロード {#loading-postgresql-data-via-jdbc-catalog}

JDBC Catalog を使って PostgreSQL を外部カタログとしてマッピングし、`INSERT INTO` または `CREATE TABLE AS SELECT` でデータをロードします。構文の詳細は [JDBC PostgreSQL Catalog](../../../lakehouse/catalogs/jdbc-pg-catalog.md) を参照してください。

### ステップ 1. PostgreSQL でデータを準備する {#step-1-prepare-data-in-postgresql}

```sql
CREATE TABLE public.students (
    id    INT PRIMARY KEY,
    name  VARCHAR(64),
    age   INT
);

INSERT INTO public.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

### ステップ 2. Doris でカタログを作成する {#step-2-create-a-catalog-in-doris}

```sql
CREATE CATALOG pg_catalog PROPERTIES (
    "type"         = "jdbc",
    "user"         = "postgres",
    "password"     = "postgres",
    "jdbc_url"     = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url"   = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver"
);
```

### ステップ 3. Doris でロード先テーブルを作成する {#step-3-create-the-target-table-in-doris}

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id    INT,
    name  VARCHAR(64),
    age   INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### ステップ 4. INSERT INTO でデータをロードする {#step-4-load-data-with-insert-into}

```sql
INSERT INTO doris_db.students
SELECT id, name, age FROM pg_catalog.postgres.public.students;
```

ロード先テーブルがまだ存在しない場合は、`CREATE TABLE AS SELECT` を使って、一度の操作でテーブルの作成とデータロードを行うこともできます。

```sql
CREATE TABLE doris_db.students
PROPERTIES ("replication_num" = "1")
AS
SELECT * FROM pg_catalog.postgres.public.students;
```

### ステップ 5. ロードしたデータを確認する {#step-5-verify-loaded-data}

```sql
SELECT * FROM doris_db.students;
+----+-------+------+
| id | name  | age  |
+----+-------+------+
|  1 | Emily |   25 |
|  2 | Bob   |   30 |
+----+-------+------+
```

## Streaming Job を使った PostgreSQL データの継続同期 {#continuously-syncing-postgresql-data-via-streaming-job}

Streaming Job は Flink CDC を介して PostgreSQL の WAL を継続的に読み取り、Doris に書き込みます。次の二つのモードをサポートします。

- [PostgreSQL CDC with Auto Table Creation](../import-way/streaming-job/continuous-load-postgresql-database.md)では、初回同期時に Doris が同期先テーブルを自動的に作成します。`include_tables` を使って、一つのテーブル、複数のテーブル、またはすべてのテーブルを同期できます。このモードは at-least-once セマンティクスを提供します。
- [PostgreSQL CDC with SQL Mapping](../import-way/streaming-job/continuous-load-postgresql-table.md)では、同期先テーブルを Doris で事前に作成する必要があります。このモードは柔軟な列マッピングとデータ変換をサポートします。4.2.1 以降、デフォルトのセマンティクスは at-least-once です。

### 制限事項 {#limitations}

1. 主キーテーブル（Unique Key）のみをサポートします。
2. Load 権限が必要です。テーブル自動作成による同期では、初回実行時に同期先テーブルを自動作成するために Create 権限も必要です。
3. Doris 4.1.0 以降で利用できます。

### 前提条件 {#prerequisites}

Streaming Job を送信する前に、PostgreSQL 側で論理レプリケーション（`wal_level=logical`）を有効にし、ユーザーに必要な REPLICATION 権限を付与してください。環境ごとの設定手順は、以下のガイドを参照してください。

- [Amazon RDS PostgreSQL の設定ガイド](../import-way/streaming-job/prerequisites/amazon-rds-postgresql.md)
- [Amazon Aurora PostgreSQL の設定ガイド](../import-way/streaming-job/prerequisites/amazon-aurora-postgresql.md)
- 各モードの注意事項と必要な権限については、[継続データロードの概要](../import-way/streaming-job/continuous-load-overview.md)を参照してください。

`<sync-user>` と `<sync-password>` は、同期元の PostgreSQL で作成した同期アカウントのユーザー名とパスワードにそれぞれ置き換えてください。

### テーブル自動作成による同期の操作例 {#operation-example-auto-table-creation-sync}

テーブル自動作成による同期では、`FROM POSTGRES ... TO DATABASE ...` 構文を使います。同期先は Doris のデータベースで、初回同期時に同期先テーブルが自動的に作成されます。

#### ステップ 1. PostgreSQL でデータを準備する {#step-1-prepare-data-in-postgresql-1}

```sql
CREATE TABLE public.students (
    id    INT PRIMARY KEY,
    name  VARCHAR(64),
    age   INT
);

INSERT INTO public.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### ステップ 2. Doris で同期先データベースを作成する {#step-2-create-the-target-database-in-doris}

テーブル自動作成による同期では、**テーブルを事前に作成する必要はありません**。テーブルの作成先となるデータベースは事前に用意してください。

```sql
CREATE DATABASE IF NOT EXISTS doris_db;
```

#### ステップ 3. Streaming Job を作成する {#step-3-create-a-streaming-job}

次の例では、`include_tables` を使って `students` テーブルのみを同期します。複数のテーブルを指定する場合はカンマで区切ります。指定を空にすると、データベース全体が同期されます。

```sql
CREATE JOB pg_db_sync
ON STREAMING
FROM POSTGRES (
    "jdbc_url"       = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url"     = "postgresql-42.5.1.jar",
    "driver_class"   = "org.postgresql.Driver",
    "user"           = "<sync-user>",
    "password"       = "<sync-password>",
    "database"       = "postgres",
    "schema"         = "public",
    "include_tables" = "students",
    "offset"         = "initial"
)
TO DATABASE doris_db (
    "table.create.properties.replication_num" = "1"  -- set to 1 in single-BE deployments
);
```

#### ステップ 4. ジョブの状態を確認する {#step-4-check-job-status}

```sql
SELECT * FROM jobs("type"="insert") WHERE ExecuteType = "STREAMING";
```

#### ステップ 5. Doris で自動作成されたテーブルとロードしたデータを確認する {#step-5-inspect-auto-created-doris-tables-and-loaded-data}

```sql
SHOW TABLES FROM doris_db;
SELECT * FROM doris_db.students;
```

そのほかの一般的な操作やすべてのパラメーターの詳細については、[テーブル自動作成による PostgreSQL CDC 同期](../import-way/streaming-job/continuous-load-postgresql-database.md)を参照してください。

### SQL マッピングによる同期の操作例 {#operation-example-sql-mapping-sync}

#### ステップ 1. PostgreSQL でデータを準備する {#step-1-prepare-data-in-postgresql-2}

```sql
CREATE TABLE public.students (
    id    INT PRIMARY KEY,
    name  VARCHAR(64),
    age   INT
);

INSERT INTO public.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### ステップ 2. Doris で同期先テーブルを作成する {#step-2-create-the-target-table-in-doris}

SQL マッピングによる同期では、同期先テーブルを事前に作成する必要があります。

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id    INT,
    name  VARCHAR(64),
    age   INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

#### ステップ 3. Streaming Job を作成する {#step-3-create-a-streaming-job-1}

[CREATE STREAMING JOB](../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) で `INSERT INTO ... SELECT * FROM cdc_stream(...)` 構文を使います。

```sql
CREATE JOB pg_students_sync
ON STREAMING
DO
INSERT INTO doris_db.students
SELECT * FROM cdc_stream(
    "type"         = "postgres",
    "jdbc_url"     = "jdbc:postgresql://127.0.0.1:5432/postgres",
    "driver_url"   = "postgresql-42.5.1.jar",
    "driver_class" = "org.postgresql.Driver",
    "user"         = "<sync-user>",
    "password"     = "<sync-password>",
    "database"     = "postgres",
    "schema"       = "public",
    "table"        = "students",
    "offset"       = "initial"
);
```

#### ステップ 4. ジョブの状態を確認する {#step-4-check-job-status-1}

```sql
SELECT * FROM jobs("type"="insert") WHERE ExecuteType = "STREAMING";
```

#### ステップ 5. ロードしたデータを確認する {#step-5-verify-loaded-data-1}

```sql
SELECT * FROM doris_db.students;
```

そのほかの一般的な操作（一時停止、再開、削除、タスクの確認など）やすべてのパラメーターの詳細については、[SQL マッピングによる PostgreSQL CDC 同期](../import-way/streaming-job/continuous-load-postgresql-table.md)を参照してください。
