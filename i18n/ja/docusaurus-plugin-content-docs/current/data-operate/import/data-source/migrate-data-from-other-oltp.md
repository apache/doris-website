---
{
    "title": "他の TP システムからのデータ移行",
    "language": "ja",
    "description": "MySQL、SQL Server、Oracle、PostgreSQL などの OLTP システムから Apache Doris にデータを移行する方法を、オフライン同期とリアルタイム同期の両方について説明します。",
    "keywords": [
        "MySQL から Doris への移行",
        "Oracle から Doris への移行",
        "SQL Server から Doris への移行",
        "PostgreSQL から Doris への同期",
        "OLTP データ移行",
        "Flink CDC Doris",
        "JDBC Catalog",
        "データベース全体の同期"
    ]
}
---

<!-- Knowledge type: Architecture selection decision / Operational steps -->
<!-- Applicable scenario: Migrating or synchronizing data from OLTP databases (MySQL / SQL Server / Oracle / PostgreSQL) to Apache Doris -->

このドキュメントでは、MySQL、SQL Server、Oracle、PostgreSQL など、従来型のトランザクション処理用データベース（OLTP / TP）から Apache Doris にデータを移行する方法を説明します。Doris には、一度限りの移行、オフラインのバッチ同期、リアルタイムの増分同期に対応する複数のデータ取り込み方式があります。

## 移行方式の概要 {#overview-of-migration-options}

次の表は、Doris がサポートする主な移行方式をまとめたものです。データ量、許容される同期遅延、CDC（変更データキャプチャ）の要否に応じて、いずれか一つの方式を選択できます。

| 方式 | 適用シナリオ | 同期モード | データベース全体の同期への対応 | 増分同期 / CDC への対応 |
|------|----------|----------|--------------|--------------------|
| Multi-Catalog | 一度限りの移行、アドホッククエリ、CTAS によるテーブル作成 | オフライン / オンデマンド | SQL で実装 | 非対応 |
| Flink Doris Connector (JDBC) | Flink 環境でのオフラインバッチ同期 | オフライン | 非対応 | 非対応 |
| Flink Doris Connector (CDC) | リアルタイムの全量同期 + 増分同期 | リアルタイム | 対応 | 対応（INSERT / UPDATE / DELETE） |
| Spark Connector | Spark 環境でのデータのバッチ書き込み | オフライン | 非対応 | 非対応 |
| Streaming Job | Doris の組み込み機能による MySQL / PostgreSQL からの継続同期 | ストリーミング（継続） | 対応 | 対応 |
| サードパーティツール（NineData / DataX / SeaTunnel / CloudCanal） | 既存の同期プラットフォームの利用、画面上での操作 | オフライン / リアルタイム | 対応 | 対応 |

> 外部のコンピューティングエンジンを導入せずに移行を完了する必要がある場合は、**Multi-Catalog** または **Streaming Job** を使用します。MySQL 互換のソースから Doris へリアルタイムで増分同期する必要がある場合は、**Flink Doris Connector + CDC**、**Streaming Job**、または **NineData** を使用します。

---

## 方式 1: Multi-Catalog（一度限りの移行に推奨） {#option-1-multi-catalog-recommended-for-one-time-migration}

JDBC Catalog を使用して、TP データベースのテーブルを Doris の外部テーブルとしてマッピングします。その後、`INSERT INTO` または `CREATE TABLE AS SELECT (CTAS)` でデータロードを行います。

### 手順 {#steps}

1. 移行元の TP データベースを参照する JDBC Catalog を作成します。
2. 既存の Doris テーブルに書き込むには `INSERT INTO` を使用します。テーブルの作成とデータロードを一つのステップで行うには `CTAS` を使用します。
3. 行数とフィールドの整合性を確認します。

### MySQL からのデータ移行の例 {#example-migrating-data-from-mysql}

```sql
CREATE CATALOG mysql_catalog properties(
    'type' = 'jdbc',
    'user' = 'root',
    'password' = '123456',
    'jdbc_url' = 'jdbc:mysql://host:3306/mysql_db',
    'driver_url' = 'mysql-connector-java-8.0.25.jar',
    'driver_class' = 'com.mysql.cj.jdbc.Driver'
);

-- Load into an existing table with INSERT INTO
INSERT INTO internal.doris_db.tbl1
SELECT * FROM mysql_catalog.mysql_db.table1;

-- Create the table and load data in one step with CTAS
CREATE TABLE internal.doris_db.tbl1
PROPERTIES('replication_num' = '1')
AS
SELECT * FROM mysql_catalog.mysql_db.table1;
```

詳細は [カタログを使用したデータインポート](../../../lakehouse/catalog-overview.md#data-ingestion) を参照してください。

---

## 方式 2: Flink Doris Connector {#option-2-flink-doris-connector}

Flink を使用すると、TP システムからの同期をオフラインのバッチモードまたはリアルタイムの増分モードで実行できます。

### 2.1 オフライン同期: Flink JDBC Source + Doris Sink {#21-offline-synchronization-flink-jdbc-source--doris-sink}

この方式は、Flink 環境でのオフラインのデータ転送に適しています。以下の Flink SQL はその実装例です。

```sql
CREATE TABLE student_source (
    id INT,
    name STRING,
    age INT,
  PRIMARY KEY (id) NOT ENFORCED
) WITH (
  'connector' = 'jdbc',
  'url' = 'jdbc:mysql://localhost:3306/mydatabase',
  'table-name' = 'students',
  'username' = 'username',
  'password' = 'password'
);

CREATE TABLE student_sink (
    id INT,
    name STRING,
    age INT
    )
    WITH (
      'connector' = 'doris',
      'fenodes' = '127.0.0.1:8030',
      'table.identifier' = 'test.students',
      'username' = 'root',
      'password' = 'password',
      'sink.label-prefix' = 'doris_label'
);

INSERT into student_sink select * from student_source;
```

詳細は [Flink JDBC](https://nightlies.apache.org/flink/flink-docs-master/zh/docs/connectors/table/jdbc/#%e5%a6%82%e4%bd%95%e5%88%9b%e5%bb%ba-jdbc-%e8%a1%a8) を参照してください。

### 2.2 リアルタイム同期: Flink CDC {#22-real-time-synchronization-flink-cdc}

Flink CDC では、単一のジョブで全データの読み取りと増分変更のキャプチャを行い、INSERT / UPDATE / DELETE イベントを同期できます。

#### 単一テーブルのリアルタイム同期の例 {#single-table-real-time-synchronization-example}

```sql
SET 'execution.checkpointing.interval' = '10s';

CREATE TABLE cdc_mysql_source (
  id int
  ,name VARCHAR
  ,PRIMARY KEY (id) NOT ENFORCED
) WITH (
'connector' = 'mysql-cdc',
'hostname' = '127.0.0.1',
'port' = '3306',
'username' = 'root',
'password' = 'password',
'database-name' = 'database',
'table-name' = 'table'
);

-- Supports synchronization of INSERT / UPDATE / DELETE events
CREATE TABLE doris_sink (
id INT,
name STRING
)
WITH (
  'connector' = 'doris',
  'fenodes' = '127.0.0.1:8030',
  'table.identifier' = 'database.table',
  'username' = 'root',
  'password' = '',
  'sink.properties.format' = 'json',
  'sink.properties.read_json_by_line' = 'true',
  'sink.enable-delete' = 'true',  -- Synchronize delete events
  'sink.label-prefix' = 'doris_label'
);

insert into doris_sink select id,name from cdc_mysql_source;
```

#### データベース全体 / 複数テーブルの同期 {#whole-database--multi-table-synchronization}

TP データベース全体または複数のテーブルを同期する場合は、Flink Doris Connector に標準で備わっているデータベース全体の同期機能を使用できます。この機能は、スキーマの同期とデータの書き込みを一つのステップで行います。

```shell
<FLINK_HOME>bin/flink run \
    -Dexecution.checkpointing.interval=10s \
    -Dparallelism.default=1 \
    -c org.apache.doris.flink.tools.cdc.CdcTools \
    lib/flink-doris-connector-1.16-24.0.1.jar \
    mysql-sync-database \
    --database test_db \
    --mysql-conf hostname=127.0.0.1 \
    --mysql-conf port=3306 \
    --mysql-conf username=root \
    --mysql-conf password=123456 \
    --mysql-conf database-name=mysql_db \
    --including-tables "tbl1|test.*" \
    --sink-conf fenodes=127.0.0.1:8030 \
    --sink-conf username=root \
    --sink-conf password=123456 \
    --sink-conf jdbc-url=jdbc:mysql://127.0.0.1:9030 \
    --sink-conf sink.label-prefix=label \
    --table-conf replication_num=1
```

詳細は [データベース全体の同期](../../../connection-integration/data-integration/flink-doris-connector/cdc-sync.md) を参照してください。

---

## 方式 3: Spark Connector {#option-3-spark-connector}

この方式は、すでに Spark をバッチ処理に使用している場合に適しています。Spark Connector の JDBC Source で TP データベースからデータを読み取り、Doris Sink で Doris に書き込めます。

```java
val jdbcDF = spark.read
  .format("jdbc")
  .option("url", "jdbc:postgresql:dbserver")
  .option("dbtable", "schema.tablename")
  .option("user", "username")
  .option("password", "password")
  .load()

 jdbcDF.write.format("doris")
  .option("doris.table.identifier", "db.table")
  .option("doris.fenodes", "127.0.0.1:8030")
  .option("user", "root")
  .option("password", "")
  .save()
```

関連ドキュメント

- [JDBC による他のデータベースへの接続](https://spark.apache.org/docs/latest/sql-data-sources-jdbc.html)
- [Spark Doris Connector によるバッチ書き込み](../../../connection-integration/data-integration/spark-doris-connector.md#scenario-2-batch-write-doris-data)

---

## 方式 4: Streaming Job（Doris 組み込みの継続同期） {#option-4-streaming-job-built-in-continuous-synchronization-in-doris}

Doris の組み込み機能である Streaming Job は、外部のコンピューティングエンジンに依存せずに、MySQL または PostgreSQL からデータを継続的に同期します。

### 複数テーブルの同期の例 {#multi-table-synchronization-example}

`<sync-user>` と `<sync-password>` は、同期元の MySQL で作成した同期用アカウントの認証情報に置き換えてください。ユーザー名の末尾に付く `@host` は省いてください。

```sql
CREATE JOB multi_table_sync
ON STREAMING
FROM MYSQL (
        "jdbc_url" = "jdbc:mysql://127.0.0.1:3306",
        "driver_url" = "mysql-connector-j-8.0.31.jar",
        "driver_class" = "com.mysql.cj.jdbc.Driver",
        "user" = "<sync-user>",
        "password" = "<sync-password>",
        "database" = "test",
        "include_tables" = "user_info,order_info",
        "offset" = "initial"
)
TO DATABASE target_test_db (
    "table.create.properties.replication_num" = "1"
)
```

詳細は [Postgres / MySQL の継続データロード](../import-way/streaming-job/continuous-load-overview.md) を参照してください。

---

## 方式 5: サードパーティの同期ツール {#option-5-third-party-synchronization-tools}

上記の標準の方式に加えて、コミュニティプロジェクトやベンダーが提供するサードパーティの同期ツールでもデータを移行できます。すでに同期プラットフォームを使用している場合や、画面上でタスクを管理したい場合に適しています。

- [NineData](https://docs.ninedata.cloud/en/replication/mysql_to_others/mysql_to_doris/)
- [DataX](../../../connection-integration/data-integration/datax.md)
- [SeaTunnel](../../../connection-integration/data-integration/seatunnel.md)
- [CloudCanal](../../../connection-integration/data-integration/cloudcanal.md)

---

## よくある質問 {#faq}

**Q1: MySQL のテーブルをいくつか Doris に一度だけ移行する場合、どの方式を選べばよいですか？**

**Multi-Catalog** を使用します。JDBC Catalog を作成した後、`INSERT INTO` または `CTAS` を実行すれば、追加のコンポーネントなしで移行を完了できます。

**Q2: MySQL から Doris に増分データ（UPDATE / DELETE を含む）をリアルタイムで同期するにはどうすればよいですか？**

**Flink Doris Connector + Flink CDC** を使用し、Doris Sink で `sink.enable-delete = true` を設定します。または、Doris 組み込みの **Streaming Job** で継続的に同期します。

**Q3: MySQL データベース全体を一つのステップで Doris に同期するにはどうすればよいですか？**

Flink Doris Connector のデータベース全体の同期機能 `mysql-sync-database`、または Streaming Job の複数テーブル同期機能を使用します。どちらの方式でも、スキーマとデータの両方を一つのステップで同期できます。

**Q4: ソースデータベースとして Oracle、SQL Server、PostgreSQL も利用できますか？**

はい。Multi-Catalog と Flink / Spark の各コネクターは、対応する JDBC ドライバーを介して Oracle、SQL Server、PostgreSQL などの TP データベースをサポートしています。Streaming Job は現在、MySQL と PostgreSQL をサポートしています。

**Q5: 移行時に Doris テーブルのレプリカ数を指定するにはどうすればよいですか？**

`PROPERTIES('replication_num' = 'N')` を `CTAS` 文に記述するか、Flink でデータベース全体を同期するコマンドに `--table-conf replication_num=N` を渡します。
