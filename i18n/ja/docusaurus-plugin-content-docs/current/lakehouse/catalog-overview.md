---
{
    "title": "データカタログの概要",
    "language": "ja",
    "description": "Apache Doris のデータカタログの概念と使い方を説明します。外部データカタログを作成して Hive、Iceberg、Paimon、PostgreSQL などのデータソースに接続し、データソースをまたぐフェデレーテッドクエリ、データの取り込み、書き戻しを行えます。"
}
---

データカタログは、データソースのプロパティを記述するものです。

Doris では、Hive、Iceberg、Paimon、PostgreSQL など、異なるデータソースを参照する複数のデータカタログを作成できます。Doris はデータカタログを通じて、対応するデータソースからデータベース、テーブル、スキーマ、パーティション、データの保存場所を自動で取得します。ユーザーは標準 SQL 文でこれらのデータカタログにアクセスしてデータを分析したり、複数のデータカタログにまたがる結合クエリを実行したりできます。

Doris のデータカタログには、次の二種類があります。

| 種類 | 説明 |
| ---------------- | -------------------------------------------------------- |
| 内部カタログ | 名前が `internal` に固定された組み込みのデータカタログで、Doris の内部テーブルのデータを格納するために使われます。作成、変更、削除はできません。 |
| 外部カタログ | 内部カタログ以外のすべてのデータカタログを指します。ユーザーは外部データカタログを作成、変更、削除できます。 |

データカタログは主に次の三種類の用途に使われます。対応する用途はカタログごとに異なります。詳しくは、各データカタログのドキュメントを参照してください。

| 用途 | 説明 |
| ---- | ------------------------------------------- |
| クエリの高速化 | Hive、Iceberg、Paimon などのレイクハウスデータに対するクエリを直接高速化します。 |
| データ統合 | ZeroETL 方式で異なるデータソースに直接アクセスして結果データを生成したり、データソース間でのデータのやり取りを容易にしたりします。 |
| データの書き戻し | Doris でデータを処理・変換し、外部データソースに書き戻します。 |

この記事では、[Iceberg カタログ](./catalogs/iceberg-catalog)を例に、データカタログの基本操作を説明します。各データカタログの詳細については、対応するドキュメントを参照してください。

## 機密プロパティのマスキング {#sensitive-property-masking}

カタログプロパティに共通のマスキングポリシーは、Doris 4.2.0、および 5.0 以降のリリースで導入される予定です。対応する表示、監査、データリネージの各処理では、パスワード、アクセスキー、トークン、JDBC 接続文字列、URL 内の認証情報がマスキングされます。実行時の接続には元の値が使われます。ルール、バージョンによる違い、設定、制限事項については、[カタログプロパティのマスキング](./catalog-property-masking.md)を参照してください。

## データカタログの作成 {#creating-a-data-catalog}

Iceberg カタログを作成するには、`CREATE CATALOG` 文を使用します。

```sql
CREATE CATALOG iceberg_catalog PROPERTIES (
    'type' = 'iceberg',
    'iceberg.catalog.type' = 'hadoop',
    'warehouse' = 's3://bucket/dir/key',
    's3.endpoint' = 'https://s3.us-east-1.amazonaws.com',
    's3.access_key' = 'ak',
    's3.secret_key' = 'sk'
);
```

Doris で作成したデータカタログは、対応するデータソースのメタデータサービス（Hive Metastore など）やストレージサービス（HDFS/S3 など）にアクセスするためのプロキシとして機能します。Doris が保存するのはデータカタログの接続プロパティなどの情報だけで、対応するデータソースの実際のメタデータやデータは保存しません。

### 共通プロパティ {#common-properties}

データカタログごとに固有のプロパティがあります。ここでは、すべてのデータカタログで使用できる共通プロパティ `{CommonProperties}` を説明します。

| プロパティ | 説明 | 例 |
| ----------------------- | ------------------------------------------------------------------------- | ------------------------------------- |
| `include_database_list` | 同期する複数のデータベースを `,` 区切りで指定します。デフォルトではすべてのデータベースが同期されます。データベース名の大文字・小文字は区別されます。外部データソースに多数のデータベースがあり、一部だけにアクセスする場合は、このパラメーターを使うことで大量のメタデータの同期を避けられます。 | `'include_database_list' = 'db1,db2'` |
| `exclude_database_list` | 同期対象から除外する複数のデータベースを `,` 区切りで指定します。デフォルトではフィルタリングを行わず、すべてのデータベースを同期します。データベース名の大文字・小文字は区別されます。上記と同じ用途で、アクセスする必要のないデータベースを除外する場合に使います。指定が競合する場合は、`exclude` が `include` より優先されます。 | `'exclude_database_list' = 'db1,db2'` |
| `include_table_list` | 同期する複数のテーブルを `db.tbl` 形式で、`,` 区切りで指定します。設定すると、データベース内のテーブルを一覧表示する際、リモートのメタデータサービスからテーブル一覧全体を取得せず、指定したテーブルだけを返します。外部データソースに多数のテーブルがあり、一覧全体の取得がタイムアウトする可能性がある場合に適しています。 | `'include_table_list' = 'db1.tbl1,db1.tbl2,db2.tbl3'` |
| `lower_case_table_names` | カタログ単位でテーブル名の大文字・小文字の扱いを制御します。設定値とその意味については、後述の[テーブル名の大文字・小文字の区別](#table-name-case-sensitivity-lower_case_table_names)を参照してください。デフォルト値はグローバル変数 `lower_case_table_names` の値を引き継ぎます。 | `'lower_case_table_names' = '1'` |
| `lower_case_database_names` | カタログ単位でデータベース名の大文字・小文字の扱いを制御します。設定値とその意味については、後述の[データベース名の大文字・小文字の区別](#database-name-case-sensitivity-lower_case_database_names)を参照してください。デフォルト値は `0`（大文字・小文字を区別する）です。 | `'lower_case_database_names' = '2'` |

### テーブル一覧の指定 {#specifying-table-list}

この機能はバージョン 4.1.0 以降でサポートされます。

Hive Metastore などの外部データソースに多数のテーブルがある場合、リモートのメタデータサービスからテーブル一覧全体を取得するのに長い時間がかかり、タイムアウトすることもあります。`include_table_list` プロパティで同期するテーブルを指定すると、リモートから一覧全体を取得せずに済みます。

`include_table_list` では `db.tbl` 形式を使用し、複数のテーブルをコンマ `,` で区切ります。

```sql
CREATE CATALOG hive_catalog PROPERTIES (
    'type' = 'hms',
    'hive.metastore.uris' = 'thrift://hms-host:9083',
    'include_table_list' = 'db1.table1,db1.table2,db2.table3'
);
```

設定後は次のように動作します。

- `db1` のテーブルを一覧表示すると、`table1` と `table2` だけが返されます。リモートのメタデータサービスから一覧全体を取得する API は呼び出されません。
- `db2` のテーブルを一覧表示すると、`table3` だけが返されます。
- `include_table_list` に含まれないデータベース（`db3` など）では、引き続きリモートのメタデータサービスからテーブル一覧全体を取得します。
- `include_table_list` のうち、`db.tbl` 形式になっていない項目は無視されます。

:::tip
このプロパティは `include_database_list` と組み合わせて使用できます。たとえば、まず `include_database_list` で必要なデータベースを絞り込み、次に `include_table_list` で必要なテーブルを指定します。
:::

### テーブル名の大文字・小文字の区別 {#table-name-case-sensitivity-lower_case_table_names}

この機能はバージョン 4.1.0 以降でサポートされます。

`lower_case_table_names` プロパティを使用すると、テーブル名の大文字・小文字の扱いをカタログ単位で制御できます。このプロパティには三種類のモードがあります。

| 値 | モード | 説明 |
| -- | ---- | ---- |
| `0` | 大文字・小文字を区別する（デフォルト） | テーブル名は元の大文字・小文字表記のまま保存され、比較時も区別されます。テーブルを参照する際は、テーブル名がリモートのメタデータと大文字・小文字まで完全に一致している必要があります。 |
| `1` | 小文字で保存する | Doris では、テーブル名を小文字で保存します。テーブル名を小文字に統一して外部データソースにアクセスする場合に適しています。 |
| `2` | 大文字・小文字を区別せずに比較する | テーブル名の比較時は大文字・小文字を区別せず、表示時はリモートのメタデータにある元の表記を保持します。外部データソース内でテーブル名の大文字・小文字表記が統一されておらず、その違いを意識せずにアクセスしたい場合に適しています。 |

このプロパティを設定しない場合は、デフォルトでグローバル変数 `lower_case_table_names` の値を引き継ぎます。

```sql
CREATE CATALOG hive_catalog PROPERTIES (
    'type' = 'hms',
    'hive.metastore.uris' = 'thrift://hms-host:9083',
    'lower_case_table_names' = '2'
);
```

:::caution
`lower_case_table_names` を `1` または `2` に設定した場合、リモートのメタデータに大文字・小文字だけが異なるテーブル名（`MyTable` と `mytable` など）があると、名前が競合することがあります。Doris はこのような競合を検出すると、エラーを報告します。
:::

### データベース名の大文字・小文字の区別 {#database-name-case-sensitivity-lower_case_database_names}

この機能はバージョン 4.1.0 以降でサポートされます。

`lower_case_database_names` プロパティを使用すると、データベース名の大文字・小文字の扱いをカタログ単位で制御できます。このプロパティには三種類のモードがあります。

| 値 | モード | 説明 |
| -- | ---- | ---- |
| `0` | 大文字・小文字を区別する（デフォルト） | データベース名は元の大文字・小文字表記のまま保存され、比較時も区別されます。データベースを参照する際は、データベース名がリモートのメタデータと大文字・小文字まで完全に一致している必要があります。 |
| `1` | 小文字で保存する | Doris では、データベース名を小文字で保存します。データベース名を小文字に統一して外部データソースにアクセスする場合に適しています。 |
| `2` | 大文字・小文字を区別せずに比較する | データベース名の比較時は大文字・小文字を区別せず、表示時はリモートのメタデータにある元の表記を保持します。外部データソース内でデータベース名の大文字・小文字表記が統一されておらず、その違いを意識せずにアクセスしたい場合に適しています。 |

デフォルト値は `0`（大文字・小文字を区別する）です。

```sql
CREATE CATALOG hive_catalog PROPERTIES (
    'type' = 'hms',
    'hive.metastore.uris' = 'thrift://hms-host:9083',
    'lower_case_database_names' = '2',
    'lower_case_table_names' = '2'
);
```

:::caution
`lower_case_database_names` を `1` または `2` に設定した場合、リモートのメタデータに大文字・小文字だけが異なるデータベース名（`MyDB` と `mydb` など）があると、名前が競合することがあります。Doris はこのような競合を検出すると、エラーを報告します。
:::

:::info
`lower_case_database_names` と `lower_case_table_names` は、互いに影響することなく個別に設定できます。たとえば、データベース名では大文字・小文字を区別し（`0`）、テーブル名では区別しない（`2`）ように設定できます。
:::

### 列の型マッピング {#column-type-mapping}

ユーザーがデータカタログを作成すると、Doris はそのデータカタログのデータベース、テーブル、スキーマを自動で同期します。列の型マッピングのルールについては、各データカタログのドキュメントを参照してください。

`UNION` や `INTERVAL` など、現時点で Doris の列の型にマッピングできない外部データ型は、`UNSUPPORTED` にマッピングされます。`UNSUPPORTED` 型を含むクエリについては、次の例を参照してください。

同期後のテーブルのスキーマを次のように仮定します。

```text
k1 INT,
k2 INT,
k3 UNSUPPORTED,
k4 INT
```

クエリは次のように動作します。

```sql
SELECT * FROM table;                -- Error: Unsupported type 'UNSUPPORTED_TYPE' in 'k3'
SELECT * EXCEPT(k3) FROM table;     -- Query OK.
SELECT k1, k3 FROM table;           -- Error: Unsupported type 'UNSUPPORTED_TYPE' in 'k3'
SELECT k1, k4 FROM table;           -- Query OK.
```

### Nullable プロパティ {#nullable-property}

現在、Doris での外部テーブルの列に対する Nullable プロパティのサポートには、次の制限があります。

| データソース側の型 | Doris での読み取り時の動作 | Doris での書き込み時の動作 |
| --- | --- | --- |
| Nullable | Nullable | NULL 値の書き込みを許可します。 |
| Not Null | Nullable として扱い、NULL を許容する列として読み取ります。 | NULL 値の書き込みを許可し、厳密な NULL チェックは行いません。データの整合性と一貫性はユーザー自身で確保する必要があります。 |

## データカタログの使用 {#using-data-catalogs}

### データカタログの確認 {#viewing-data-catalogs}

作成したデータカタログは、`SHOW CATALOGS` コマンドで確認できます。

```text
mysql> SHOW CATALOGS;
+-----------+-----------------+----------+-----------+-------------------------+---------------------+------------------------+
| CatalogId | CatalogName     | Type     | IsCurrent | CreateTime              | LastUpdateTime      | Comment                |
+-----------+-----------------+----------+-----------+-------------------------+---------------------+------------------------+
|     10024 | iceberg_catalog | iceberg  | yes       | 2023-12-25 16:11:41.687 | 2023-12-25 20:43:18 | NULL                   |
|         0 | internal        | internal |           | NULL                    | NULL                | Doris internal catalog |
+-----------+-----------------+----------+-----------+-------------------------+---------------------+------------------------+
```

CREATE CATALOG 文は、[SHOW CREATE CATALOG](../sql-manual/sql-statements/catalog/SHOW-CREATE-CATALOG)で確認できます。

### データカタログの切り替え {#switching-data-catalogs}

接続セッションのコンテキストを対象のデータカタログに切り替えるには、Doris の `SWITCH` 文を使用します。これは `USE` 文でデータベースを切り替える操作と同様です。

データカタログを切り替えた後は、`USE` 文で特定のデータベースに切り替えたり、`SHOW DATABASES` で現在のデータカタログ内のデータベースを確認したりできます。

```sql
SWITCH iceberg_catalog;

SHOW DATABASES;
+--------------------+
| Database           |
+--------------------+
| information_schema |
| mysql              |
| test               |
| iceberg_db         |
+--------------------+

USE iceberg_db;
```

`USE` 文に完全修飾名 `catalog_name.database_name` を指定すると、特定のデータカタログ内のデータベースに直接切り替えることもできます。

```sql
USE iceberg_catalog.iceberg_db;
```

完全修飾名は MySQL の接続プロトコルと互換性があり、MySQL のコマンドラインや JDBC 接続文字列でも使用できます。

```sql
# Command line tool
mysql -h host -P9030 -uroot -Diceberg_catalog.iceberg_db

# JDBC url
jdbc:mysql://host:9030/iceberg_catalog.iceberg_db
```

組み込みのデータカタログの名前は `internal` に固定されています。切り替え方法は外部データカタログと同じです。

### デフォルトのデータカタログ {#default-data-catalog}

ユーザープロパティ `default_init_catalog` を使用すると、特定のユーザーにデフォルトのデータカタログを設定できます。設定後、そのユーザーが Doris に接続すると、セッションは設定されたデータカタログに自動で切り替わります。

```sql
SET PROPERTY default_init_catalog=hive_catalog;
```

注記 1　MySQL のコマンドラインや JDBC 接続文字列でデータカタログが明示的に指定されている場合は、その指定が優先され、ユーザープロパティ `default_init_catalog` は適用されません。

注記 2　ユーザープロパティ `default_init_catalog` で設定したデータカタログが存在しなくなった場合、セッションはデフォルトのデータカタログ `internal` に自動で切り替わります。

注記 3　この機能はバージョン 3.1.x 以降でサポートされます。

### 基本的なクエリ {#simple-queries}

Doris がサポートする任意の SQL 文を使って、外部データカタログ内のテーブルにクエリを実行できます。

```sql
SELECT id, SUM(cost) FROM iceberg_db.table1
GROUP BY id ORDER BY id;
```

### カタログをまたぐクエリ {#cross-catalog-queries}

Doris は、データカタログをまたぐ結合クエリをサポートしています。

ここでは、追加で [MySQL カタログ](./catalogs/jdbc-mysql-catalog.md)を作成します。

```sql
CREATE CATALOG mysql_catalog properties(
    'type' = 'jdbc',
    'user' = 'root',
    'password' = '123456',
    'jdbc_url' = 'jdbc:mysql://host:3306/mysql_db',
    'driver_url' = 'mysql-connector-java-8.0.25.jar',
    'driver_class' = 'com.mysql.cj.jdbc.Driver'
);
```

次に、SQL を使用して Iceberg のテーブルと MySQL のテーブルを結合するクエリを実行します。

```sql
SELECT * FROM
iceberg_catalog.iceberg_db.table1 tbl1 JOIN mysql_catalog.mysql_db.dim_table tbl2
ON tbl1.id = tbl2.id;
```

### データの取り込み {#data-ingestion}

`INSERT` コマンドを使用すると、データソースから Doris にデータを取り込めます。

```sql
INSERT INTO internal.doris_db.tbl1
SELECT * FROM iceberg_catalog.iceberg_db.table1;
```

`CTAS (Create Table As Select)` 文を使用して、外部データソースをもとに Doris の内部テーブルを作成し、データを取り込むこともできます。

```sql
CREATE TABLE internal.doris_db.tbl1
PROPERTIES('replication_num' = '1')
AS
SELECT * FROM iceberg_catalog.iceberg_db.table1;
```

### データの書き戻し {#data-write-back}

Doris では、`INSERT` 文を使用して外部データソースにデータを直接書き戻せます。詳しくは次のドキュメントを参照してください。

* [Hive カタログ](./catalogs/hive-catalog.mdx)

* [Iceberg カタログ](./catalogs/iceberg-catalog.mdx)

* [JDBC カタログ](./catalogs/jdbc-catalog-overview.md)

## データカタログの更新 {#refreshing-data-catalogs}

Doris で作成したデータカタログは、対応するデータソースのメタデータサービスにアクセスするためのプロキシとして機能します。Doris は一部のメタデータをキャッシュします。キャッシュにより、メタデータへのアクセス性能が向上し、ネットワーク経由のリクエストが頻繁に発生するのを防げます。キャッシュを更新しないと最新のメタデータにアクセスできないため、Doris にはデータカタログを更新する方法が複数あります。

```sql
-- Refresh catalog
REFRESH CATALOG catalog_name;

-- Refresh specified database
REFRESH DATABASE catalog_name.db_name;

-- Refresh specified table
REFRESH TABLE catalog_name.db_name.table_name;
```

Doris では、メタデータキャッシュを無効にして、最新のメタデータにリアルタイムでアクセスすることもできます。

- Doris 4.1.x より前のバージョンでは、[メタデータキャッシュ](./meta-cache.md)を参照してください。
- Doris 4.1.x 以降では、各カタログのドキュメントにある「メタデータキャッシュ」セクションを参照してください。
    - [Hive カタログ](./catalogs/hive-catalog.mdx#meta-cache)
    - [Iceberg カタログ](./catalogs/iceberg-catalog.mdx#meta-cache)
    - [Hudi カタログ](./catalogs/hudi-catalog.md#meta-cache)
    - [Paimon カタログ](./catalogs/paimon-catalog.mdx#meta-cache)
    - [MaxCompute カタログ](./catalogs/maxcompute-catalog.md#meta-cache)

## データカタログの変更 {#modifying-data-catalogs}

`ALTER CATALOG` を使用して、データカタログのプロパティや名前を変更できます。

```sql
-- Rename a catalog
ALTER CATALOG iceberg_catalog RENAME iceberg_catalog2;

-- Modify properties of a catalog
ALTER CATALOG iceberg_catalog SET PROPERTIES ('key1' = 'value1' [, 'key' = 'value2']); 

-- Modify the comment of a catalog
ALTER CATALOG iceberg_catalog MODIFY COMMENT 'my iceberg catalog';
```

## データカタログの削除 {#dropping-data-catalogs}

`DROP CATALOG` を使用して、指定した外部データカタログを削除できます。

```sql
DROP CATALOG [IF EXISTS] iceberg_catalog;
```

Doris から外部データカタログを削除しても、実際のデータは削除されません。削除されるのは、Doris に保存されているデータカタログのマッピングだけです。

## 権限管理 {#permission-management}

外部データカタログ内のデータベースやテーブルの権限管理は、内部テーブルの場合と同じです。詳しくは、[認証と認可](../admin-manual/auth/authentication-and-authorization.md)を参照してください。

## 外部テーブルのパーティション検証（4.1.5 以降） {#external-table-partition-validation-since-415}

4.1.5 以降では、外部テーブルの作成時に、パーティション定義を変換する前にカタログのパーティションモデルを検証します。

| カタログ | サポートされる定義 | サポートされない定義 |
| --- | --- | --- |
| Hive | 既存の列名を使った `PARTITION BY LIST` | RANGE、パーティション式、パーティション値の明示指定 |
| Paimon / MaxCompute | 列名で指定したパーティションキー | パーティション関数式、パーティション値の明示指定 |
| Iceberg | 列または変換を使った、サポート対象のパーティション定義 | Doris の内部テーブル構文によるパーティション値の明示指定 |

パーティション値を列挙する内部テーブル定義を外部テーブルに流用しないでください。たとえば、Hive は書き込まれたデータに基づいてパーティションを作成するため、あらかじめ `VALUES IN (...)` で値を列挙する必要はありません。
