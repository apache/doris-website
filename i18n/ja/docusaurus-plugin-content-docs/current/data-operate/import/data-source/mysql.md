---
{
    "title": "MySQL",
    "language": "ja",
    "description": "Doris では、MySQL からのデータロードに複数の方法を利用できます。JDBC Catalog によるオンデマンドのデータロード、Streaming Job による全量データと増分データの継続同期、Flink Doris Connector による CDC 同期などがあります。"
}
---

Doris では、次の方法で MySQL からデータをロードできます。

- **JDBC Catalog を使用した MySQL データのロード**

Doris は JDBC Catalog を使用して MySQL を外部カタログとしてマッピングします。これにより、MySQL のデータに対して直接 SQL クエリを実行できます。`INSERT INTO` または `CREATE TABLE AS SELECT` と組み合わせて使うと、一度限りの移行や定期的なバッチでのデータロードに適しています。

- **Streaming Job を使用した MySQL データの継続同期**

Doris は Streaming Job を使用して、MySQL の全量データと増分データを Doris に継続的に同期します。[Flink CDC](https://github.com/apache/flink-cdc) の読み取り機能を組み込み、ジョブを継続して実行しながら、MySQL の Binlog を読み取って Doris のテーブルに書き込みます。SQL マッピング同期と自動テーブル作成同期の二つのモードをサポートしています。Doris 4.1.0 以降で利用できます。

- **Flink Doris Connector を使用した MySQL データのロード**

Flink Doris Connector と Flink MySQL CDC を組み合わせると、リアルタイムに同期できます。Flink で追加のストリーム処理ロジックが必要な場合に適しています。コネクタには、データベース全体をワンクリックで同期するツールも用意されています。詳細は [Flink Doris Connector](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md) を参照してください。

- **サードパーティツールを使用した MySQL データのロード**

[DataX](../../../connection-integration/data-integration/datax.md)、[SeaTunnel](../../../connection-integration/data-integration/seatunnel.md)、[CloudCanal](../../../connection-integration/data-integration/cloudcanal.md) などのデータ統合ツールも、MySQL から Doris へのデータ同期をサポートしています。

ほとんどの場合、一度限りのデータ移行には JDBC Catalog を直接使用できます。全量データと増分データの継続同期が必要な場合は、Streaming Job を推奨します。

## JDBC Catalog を使用した MySQL データのロード {#loading-mysql-data-via-jdbc-catalog}

JDBC Catalog を使用して MySQL を外部カタログとしてマッピングし、`INSERT INTO` または `CREATE TABLE AS SELECT` でデータをロードします。詳しい構文は [JDBC MySQL Catalog](../../../lakehouse/catalogs/jdbc-mysql-catalog.md) を参照してください。

### 手順 1：MySQL でデータを準備する {#step-1-prepare-data-in-mysql}

```sql
CREATE TABLE test.students (
    id     INT PRIMARY KEY,
    name   VARCHAR(64),
    age    INT
);

INSERT INTO test.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

### 手順 2：Doris でカタログを作成する {#step-2-create-a-catalog-in-doris}

```sql
CREATE CATALOG mysql_catalog PROPERTIES (
    "type"         = "jdbc",
    "user"         = "root",
    "password"     = "123456",
    "jdbc_url"     = "jdbc:mysql://127.0.0.1:3306/test",
    "driver_url"   = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver"
);
```

### 手順 3：Doris でターゲットテーブルを作成する {#step-3-create-the-target-table-in-doris}

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id     INT,
    name   VARCHAR(64),
    age    INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### 手順 4：INSERT INTO でデータをロードする {#step-4-load-data-with-insert-into}

```sql
INSERT INTO doris_db.students
SELECT id, name, age FROM mysql_catalog.test.students;
```

ターゲットテーブルがまだ存在しない場合は、`CREATE TABLE AS SELECT` を使って、テーブルの作成とデータロードを一つの手順で行うこともできます。

```sql
CREATE TABLE doris_db.students
PROPERTIES ("replication_num" = "1")
AS
SELECT * FROM mysql_catalog.test.students;
```

### 手順 5：ロードしたデータを確認する {#step-5-verify-loaded-data}

```sql
SELECT * FROM doris_db.students;
+----+-------+------+
| id | name  | age  |
+----+-------+------+
|  1 | Emily |   25 |
|  2 | Bob   |   30 |
+----+-------+------+
```

## Streaming Job を使用した MySQL データの継続同期 {#continuously-syncing-mysql-data-via-streaming-job}

Streaming Job は Flink CDC を介して MySQL の Binlog を継続的に読み取り、Doris に書き込みます。次の二つのモードをサポートしています。

- [MySQL CDC with Auto Table Creation](../import-way/streaming-job/continuous-load-mysql-database.md)：最初の同期時に、Doris が同期先のテーブルを自動的に作成します。`include_tables` を使用して、一つのテーブル、複数のテーブル、またはすべてのテーブルを同期対象に指定できます。at-least-once セマンティクスを提供します。
- [MySQL CDC with SQL Mapping](../import-way/streaming-job/continuous-load-mysql-table.md)：同期先のテーブルは Doris で事前に作成しておく必要があります。柔軟な列マッピングとデータ変換をサポートしています。4.2.1 以降、デフォルトのセマンティクスは at-least-once です。

### 制限事項 {#limitations}

1. 主キーテーブル（Unique Key）のみをサポートしています。
2. Load 権限が必要です。自動テーブル作成同期で、最初の実行時に同期先のテーブルを自動作成する場合は、Create 権限も必要です。
3. Doris 4.1.0 以降で利用できます。

### 前提条件 {#prerequisites}

Streaming Job を投入する前に、MySQL 側で Binlog を有効にし、ユーザーに対応する REPLICATION 権限を付与する必要があります。環境ごとの設定手順は、以下を参照してください。

- [Amazon RDS MySQL の設定ガイド](../import-way/streaming-job/prerequisites/amazon-rds-mysql.md)
- [Amazon Aurora MySQL の設定ガイド](../import-way/streaming-job/prerequisites/amazon-aurora-mysql.md)
- 各モードの注意事項と必要な権限は、[継続データロードの概要](../import-way/streaming-job/continuous-load-overview.md) を参照してください。

`<sync-user>` と `<sync-password>` を、同期元の MySQL で作成した同期用アカウントのユーザー名とパスワードにそれぞれ置き換えてください。ユーザー名の末尾にある `@host` は省略してください。

### 操作例：自動テーブル作成同期 {#operation-example-auto-table-creation-sync}

自動テーブル作成同期では `FROM MYSQL ... TO DATABASE ...` 構文を使用します。同期先は Doris のデータベースです。最初の同期時に、同期先のテーブルが自動的に作成されます。

#### 手順 1：MySQL でデータを準備する {#step-1-prepare-data-in-mysql-1}

```sql
CREATE TABLE test.students (
    id     INT PRIMARY KEY,
    name   VARCHAR(64),
    age    INT
);

INSERT INTO test.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### 手順 2：Doris でターゲットデータベースを作成する {#step-2-create-the-target-database-in-doris}

自動テーブル作成同期では**テーブルの事前作成は不要です**。ただし、テーブルの作成先となるデータベースはあらかじめ作成しておく必要があります。

```sql
CREATE DATABASE IF NOT EXISTS doris_db;
```

#### 手順 3：Streaming Job を作成する {#step-3-create-a-streaming-job}

以下の例では、`include_tables` を使って `students` テーブルのみを同期します。複数のテーブルを指定する場合はカンマで区切り、データベース全体を同期する場合は空のままにします。

```sql
CREATE JOB mysql_db_sync
ON STREAMING
FROM MYSQL (
    "jdbc_url"       = "jdbc:mysql://127.0.0.1:3306",
    "driver_url"     = "mysql-connector-java-8.0.25.jar",
    "driver_class"   = "com.mysql.cj.jdbc.Driver",
    "user"           = "<sync-user>",
    "password"       = "<sync-password>",
    "database"       = "test",
    "include_tables" = "students",
    "offset"         = "initial"
)
TO DATABASE doris_db (
    "table.create.properties.replication_num" = "1"  -- set to 1 in single-BE deployments
);
```

#### 手順 4：ジョブのステータスを確認する {#step-4-check-job-status}

```sql
SELECT * FROM jobs("type"="insert") WHERE ExecuteType = "STREAMING";
```

#### 手順 5：Doris で自動作成されたテーブルとロードしたデータを確認する {#step-5-inspect-auto-created-doris-tables-and-loaded-data}

```sql
SHOW TABLES FROM doris_db;
SELECT * FROM doris_db.students;
```

その他の一般的な操作や全パラメータの詳細については、[MySQL CDC による自動テーブル作成同期](../import-way/streaming-job/continuous-load-mysql-database.md) を参照してください。

### 操作例：SQL マッピング同期 {#operation-example-sql-mapping-sync}

#### 手順 1：MySQL でデータを準備する {#step-1-prepare-data-in-mysql-2}

```sql
CREATE TABLE test.students (
    id     INT PRIMARY KEY,
    name   VARCHAR(64),
    age    INT
);

INSERT INTO test.students VALUES (1, 'Emily', 25), (2, 'Bob', 30);
```

#### 手順 2：Doris でターゲットテーブルを作成する {#step-2-create-the-target-table-in-doris}

SQL マッピング同期では、ターゲットテーブルをあらかじめ作成しておく必要があります。

```sql
CREATE DATABASE IF NOT EXISTS doris_db;

CREATE TABLE doris_db.students (
    id     INT,
    name   VARCHAR(64),
    age    INT
)
UNIQUE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

#### 手順 3：Streaming Job を作成する {#step-3-create-a-streaming-job-1}

[CREATE STREAMING JOB](../../../sql-manual/sql-statements/job/CREATE-STREAMING-JOB.md) で `INSERT INTO ... SELECT * FROM cdc_stream(...)` 構文を使用します。

```sql
CREATE JOB mysql_students_sync
ON STREAMING
DO
INSERT INTO doris_db.students
SELECT * FROM cdc_stream(
    "type"         = "mysql",
    "jdbc_url"     = "jdbc:mysql://127.0.0.1:3306",
    "driver_url"   = "mysql-connector-java-8.0.25.jar",
    "driver_class" = "com.mysql.cj.jdbc.Driver",
    "user"         = "<sync-user>",
    "password"     = "<sync-password>",
    "database"     = "test",
    "table"        = "students",
    "offset"       = "initial"
);
```

#### 手順 4：ジョブのステータスを確認する {#step-4-check-job-status-1}

```sql
SELECT * FROM jobs("type"="insert") WHERE ExecuteType = "STREAMING";
```

#### 手順 5：ロードしたデータを確認する {#step-5-verify-loaded-data-1}

```sql
SELECT * FROM doris_db.students;
```

一時停止、再開、削除、タスクの確認などの一般的な操作や全パラメータの詳細については、[SQL マッピングによる MySQL CDC](../import-way/streaming-job/continuous-load-mysql-table.md) を参照してください。
