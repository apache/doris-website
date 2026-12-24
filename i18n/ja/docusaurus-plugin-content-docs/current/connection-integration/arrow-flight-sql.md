---
{
    "title": "Arrow Flight SQL による高速データ転送リンク",
    "sidebar_label": "Arrow Flight SQL",
    "language": "ja",
    "description": "Doris から大量のデータを高速に読み取る方法を説明します。Arrow Flight SQL プロトコルを使うと、Python/Java クライアントは Arrow の列指向形式でデータを直接取得でき、MySQL/JDBC と比べて数十倍から数百倍の性能が得られます。BI ツールとの連携や、よくあるエラーの対処方法も紹介します。",
    "keywords": [
        "Arrow Flight SQL",
        "ADBC Driver",
        "Doris columnar read",
        "pydoris",
        "jdbc:arrow-flight-sql",
        "flight-sql-jdbc-core",
        "Doris high-speed data transmission",
        "i/o timeout",
        "invalid bearer token",
        "parameter ordinal 1 out of range"
    ]
}
---

<!-- Knowledge type: Capability definition + Operation steps + Troubleshooting -->
<!-- Applicable scenarios: High-speed read of Doris data / Python/Java integration / BI tool integration / Troubleshooting -->

:::caution 実験的な機能
このドキュメントで説明する Arrow Flight SQL の高速データ転送は、現在 **実験的な機能** です。本番環境での使用は推奨されません。使用中に問題が発生した場合は、メーリングリストまたは [GitHub の Issue](https://github.com/apache/doris/issues/65615) で報告してください。
:::

Doris 2.1 以降では、Arrow Flight SQL プロトコルに基づく高速データ転送リンクを使って、さまざまな言語から SQL で Doris の大量のデータを高速に読み取れます。MySQL Client や JDBC/ODBC ドライバーを使う方法と比べて、用途によっては数十倍から数百倍の性能が得られます。Arrow Flight SQL は、同じプロトコルに対応するデータベースとシームレスに連携できる汎用 JDBC ドライバーも提供します。

## 適用シナリオ {#applicable-scenarios}

- 分析用に Doris から大量のデータを一括エクスポートする場合（MySQL/JDBC プロトコルと比べて数十倍から数百倍の性能向上）。
- 後続のデータ分析で Apache Arrow や Pandas などの列指向形式を使い、行形式から列指向形式への変換コストを避けたい場合。
- DBeaver などの BI ツールから、Arrow Flight SQL プロトコルで Doris にアクセスする場合。
- Spark や Flink などのビッグデータコンポーネントから、Doris のデータを Arrow 形式で高速に読み取る場合。

## 実装の仕組み {#implementation-principle}

<!-- Knowledge type: Architecture principle -->

Doris では、クエリ結果を列指向形式の Block として保持します。2.1 より前のバージョンでは、MySQL Client や JDBC/ODBC ドライバーを介してクライアントにクエリ結果を送る際に、列指向の Block を行形式のバイト列にシリアライズし、クライアント側で列指向形式にデシリアライズする必要がありました。

Arrow Flight SQL に基づく高速データ転送リンクでは、クライアントも Arrow の列指向形式に対応していれば、転送の全過程でシリアライズとデシリアライズが不要になり、それにかかる時間や処理の負荷をなくせます。

![Arrow_Flight_SQL](/images/next/connection-integration/arrow-flight.jpg)

関連資料

- Apache Arrow の公式インストール手順は [Apache Arrow](https://arrow.apache.org/install/) を参照してください。
- Doris での Arrow Flight プロトコルの実装については [Doris での Arrow Flight SQL プロトコルのサポート](https://github.com/apache/doris/issues/25514) を参照してください。

## サーバー側の設定 {#server-side-configuration}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Pre-deployment preparation -->

Arrow Flight SQL を使うには、Doris の FE と BE で Arrow Flight SQL サービスを有効にする必要があります。

1. `arrow_flight_sql_port` を変更します。`fe/conf/fe.conf` で `8070` などの空きポートを指定します。
2. `arrow_flight_sql_port` を変更します。`be/conf/be.conf` で `8050` などの空きポートを指定します。
3. クラスターを再起動します。

:::caution
`arrow_flight_sql_port` には、`fe.conf` と `be.conf` で異なるポート番号を設定してください。
:::

サービスが正常に起動したことを確認するには、各ログファイルで次のキーワードを検索します。

| 役割 | ログファイル     | キーワード                            |
| ---- | ---------------- | ------------------------------------- |
| FE   | `fe/log/fe.log`  | `Arrow Flight SQL service is started` |
| BE   | `be/log/be.INFO` | `Arrow Flight Service bind to host`   |

## 認証とメタデータの参照範囲 {#authentication-and-metadata-visibility}

4.1.6（4.1 系列）および 4.2.0（4.2 系列）以降では、[認証連携に紐付けられた](../sql-manual/sql-statements/account-management/CREATE-USER.md) アカウントは、Flight SQL 経由でローカルパスワード認証を利用できません。アカウントの認証方式を変更する前に、クライアントのログイン方式を確認してください。

4.1.6 と現在の開発版では、`GetCatalogs` は現在のアカウントが参照できるカタログだけを名前順に返します。`internal` が先頭にあることを前提にせず、カタログは名前で選択してください。4.2.0 では、引き続き `internal` が先頭に表示されます。カタログ内のデータを読み取る権限があるかどうかは、この一覧だけでは判断できません。

## プリペアドクエリへのパラメーターのバインド {#binding-parameters-to-prepared-queries}

4.1.5 以降、Arrow Flight SQL ではプリペアドクエリに一行分のスカラーパラメーターをバインドできます。4.2.0 でもこの機能をサポートしています。実行前に、すべての `?` プレースホルダーに値を指定してください。`NULL` もバインドできます。実行のたびに新しい行の値をバインドすることで、同じプリペアドクエリを繰り返し実行できます。

次の例では、接続済みの JDBC 接続 `Connection conn` を使います。最初の実行では `42` が、二回目の実行では SQL `NULL` が返されます。

```java
try (PreparedStatement stmt = conn.prepareStatement("SELECT CAST(? AS INT) AS value_int")) {
    stmt.setInt(1, 42);
    try (ResultSet rows = stmt.executeQuery()) {
        if (rows.next()) System.out.println(rows.getInt(1));
    }
    stmt.setNull(1, java.sql.Types.INTEGER);
    try (ResultSet rows = stmt.executeQuery()) {
        if (rows.next()) System.out.println(rows.getObject(1));
    }
}
```

サポートされるスカラー型には、真偽値、符号付き整数、有限の浮動小数点数、十進数、文字列、日付、タイムスタンプが含まれます。一回のバインドに複数行を含めることはできません。辞書エンコードされたパラメーターや複合型もバインドできません。現在の開発版では、Arrow Flight SQL 接続からマスター FE へのクエリの転送に対応していません。転送が必要なクエリを実行する場合は、マスター FE に直接接続してください。

## 4.1.5 以降の型マッピングとリソース解放 {#type-mapping-and-resource-release-since-415}

バージョン 4.1.5 以降、Arrow スキーマは、ネストされた ARRAY / MAP / STRUCT 値の子フィールドについて、論理型のメタデータと NULL 許容性を保持します。`DATETIME` はタイムゾーンなしのタイムスタンプを使います。`TIMESTAMPTZ` はセッションのタイムゾーンが付与されたタイムスタンプを使います（`Z` は `UTC` に正規化されます）。この二つの型は、それぞれのタイムゾーンの扱いに従って解析してください。サポート範囲外のタイムスタンプはエラーになり、切り捨てやラップアラウンドは行われません。

読み取りが完了する前に結果ストリームを閉じると、対応するクエリがキャンセルされ、リソースが解放されます。クライアントでは Reader や Statement を適切に閉じてください。Coordinator を保持する必要のある外部テーブルのバッチスキャンでは、FE の設定項目 [`arrow_flight_deferred_query_idle_timeout_second`](../admin-manual/config/fe-config.md#arrow_flight_deferred_query_idle_timeout_second) のデフォルト値は `3600` 秒です。この期限がクエリ実行タイムアウトより短くなることはなく、Coordinator を解放してもセッションは閉じられません。

バージョン 4.1.5 以降、Arrow Flight のクエリは MySQL プロトコルの SQL 結果キャッシュと MySQL のポイントクエリのショートサーキット処理を明示的に迂回します。クエリ自体は通常どおり実行されます。

## Python での使用方法 {#python-usage}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: Python application integration with Doris -->

Python ADBC Driver で Doris に接続すると、データを非常に高速に読み取れます。必要な Python バージョンは >= 3.9 です。以下では、DDL、DML、セッション変数の設定、SHOW 文など、ADBC Driver を使った一般的なデータベース操作を示します。

### 1. 依存パッケージをインストールする {#1-install-dependencies}

ADBC Driver は PyPI で公開されており、`pip` でインストールできます。

```bash
pip install adbc_driver_manager
pip install adbc_driver_flightsql
```

ADBC Driver を使うには、コード内で次のモジュールをインポートします。

```Python
import adbc_driver_manager
import adbc_driver_flightsql.dbapi as flight_sql

>>> print(adbc_driver_manager.__version__)
1.1.0
>>> print(adbc_driver_flightsql.__version__)
1.1.0
```

### 2. 接続を確立する {#2-establish-a-connection}

Doris の Arrow Flight SQL サービスに接続するクライアントを作成するには、FE のホスト、Arrow Flight のポート、ユーザー名、パスワードを指定します。

FE と BE の Arrow Flight SQL サービスがそれぞれポート `8070` と `8050` で動作し、ユーザー名とパスワードがそれぞれ `user` と `pass` であるとします。次のように接続します。

```Python
conn = flight_sql.connect(uri="grpc://{FE_HOST}:{fe.conf:arrow_flight_sql_port}", db_kwargs={
            adbc_driver_manager.DatabaseOptions.USERNAME.value: "user",
            adbc_driver_manager.DatabaseOptions.PASSWORD.value: "pass",
        })
cursor = conn.cursor()
```

接続が確立したら、返された Cursor を使って SQL で Doris を操作できます。テーブルの作成、メタデータの取得、データの取り込み、クエリの実行などが可能です。

### 3. DDL を実行してメタデータを照会する {#3-execute-ddl-and-query-metadata}

SQL を `cursor.execute()` 関数に渡して、テーブルの作成やメタデータの取得を行います。

```Python
cursor.execute("DROP DATABASE IF EXISTS arrow_flight_sql FORCE;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("create database arrow_flight_sql;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show databases;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("use arrow_flight_sql;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("""CREATE TABLE arrow_flight_sql_test
    (
         k0 INT,
         k1 DOUBLE,
         K2 varchar(32) NULL DEFAULT "" COMMENT "",
         k3 DECIMAL(27,9) DEFAULT "0",
         k4 BIGINT NULL DEFAULT '10',
         k5 DATE,
    )
    DISTRIBUTED BY HASH(k5) BUCKETS 5
    PROPERTIES("replication_num" = "1");""")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show create table arrow_flight_sql_test;")
print(cursor.fetchallarrow().to_pandas())
```

`StatusResult` が `0` を返した場合、クエリは正常に実行されています（これは JDBC との互換性を保つための仕様です）。

```text
  StatusResult
0            0

  StatusResult
0            0

                   Database
0         __internal_schema
1          arrow_flight_sql
..                      ...
507             udf_auth_db

[508 rows x 1 columns]

  StatusResult
0            0

  StatusResult
0            0
                   Table                                       Create Table
0  arrow_flight_sql_test  CREATE TABLE `arrow_flight_sql_test` (\n  `k0`...
```

### 4. データを取り込む {#4-ingest-data}

`INSERT INTO` を実行して、作成したテーブルに少量のテストデータを取り込みます。

```Python
cursor.execute("""INSERT INTO arrow_flight_sql_test VALUES
        ('0', 0.1, "ID", 0.0001, 9999999999, '2023-10-21'),
        ('1', 0.20, "ID_1", 1.00000001, 0, '2023-10-21'),
        ('2', 3.4, "ID_1", 3.1, 123456, '2023-10-22'),
        ('3', 4, "ID", 4, 4, '2023-10-22'),
        ('4', 122345.54321, "ID", 122345.54321, 5, '2023-10-22');""")
print(cursor.fetchallarrow().to_pandas())
```

次の出力は、データの取り込みが成功したことを示します。

```text
  StatusResult
0            0
```

:::tip
Doris に大量のデータを一括で取り込む場合は、`pydoris` で Stream Load を実行することを推奨します。
:::

### 5. クエリを実行する {#5-execute-queries}

データロードを行ったテーブルに対して、集計やソートを含むクエリを実行し、セッション変数の設定も行います。

```Python
cursor.execute("select * from arrow_flight_sql_test order by k0;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("set exec_mem_limit=2000;")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("show variables like \"%exec_mem_limit%\";")
print(cursor.fetchallarrow().to_pandas())

cursor.execute("select k5, sum(k1), count(1), avg(k3) from arrow_flight_sql_test group by k5;")
print(cursor.fetch_df())
```

実行結果

```text
   k0            k1    K2                k3          k4          k5
0   0       0.10000    ID       0.000100000  9999999999  2023-10-21
1   1       0.20000  ID_1       1.000000010           0  2023-10-21
2   2       3.40000  ID_1       3.100000000      123456  2023-10-22
3   3       4.00000    ID       4.000000000           4  2023-10-22
4   4  122345.54321    ID  122345.543210000           5  2023-10-22

[5 rows x 6 columns]

  StatusResult
0            0

    Variable_name Value Default_Value Changed
0  exec_mem_limit  2000    2147483648       1

           k5  Nullable(Float64)_1  Int64_2 Nullable(Decimal(38, 9))_3
0  2023-10-22         122352.94321        3            40784.214403333
1  2023-10-21              0.30000        2                0.500050005

[2 rows x 5 columns]
```

:::caution
クエリ結果を列指向形式のまま取得するには、次の二つのメソッドのいずれかを使います。

- `cursor.fetchallarrow()` は Arrow 形式で返します。
- `cursor.fetch_df()` は Pandas DataFrame を直接返します。

`cursor.fetchall()` は使わないでください。列指向データを行形式に戻すため、実質的には mysql-client を使う場合と同じです。クライアント側で列から行への変換が追加される分、mysql-client より遅くなることもあります。
:::

### 6. 完全なサンプル {#6-complete-example}

```Python
# Doris Arrow Flight SQL Test

# step 1, library is released on PyPI and can be easily installed.
# pip install adbc_driver_manager
# pip install adbc_driver_flightsql
import adbc_driver_manager
import adbc_driver_flightsql.dbapi as flight_sql

# step 2, create a client that interacts with the Doris Arrow Flight SQL service.
# Modify arrow_flight_sql_port in fe/conf/fe.conf to an available port, such as 8070.
# Modify arrow_flight_sql_port in be/conf/be.conf to an available port, such as 8050.
conn = flight_sql.connect(uri="grpc://{FE_HOST}:{fe.conf:arrow_flight_sql_port}", db_kwargs={
            adbc_driver_manager.DatabaseOptions.USERNAME.value: "root",
            adbc_driver_manager.DatabaseOptions.PASSWORD.value: "",
        })
cursor = conn.cursor()

# interacting with Doris via SQL using Cursor
def execute(sql):
    print("\n### execute query: ###\n " + sql)
    cursor.execute(sql)
    print("### result: ###")
    print(cursor.fetchallarrow().to_pandas())

# step3, execute DDL statements, create database/table, show stmt.
execute("DROP DATABASE IF EXISTS arrow_flight_sql FORCE;")
execute("show databases;")
execute("create database arrow_flight_sql;")
execute("show databases;")
execute("use arrow_flight_sql;")
execute("""CREATE TABLE arrow_flight_sql_test
    (
         k0 INT,
         k1 DOUBLE,
         K2 varchar(32) NULL DEFAULT "" COMMENT "",
         k3 DECIMAL(27,9) DEFAULT "0",
         k4 BIGINT NULL DEFAULT '10',
         k5 DATE,
    )
    DISTRIBUTED BY HASH(k5) BUCKETS 5
    PROPERTIES("replication_num" = "1");""")
execute("show create table arrow_flight_sql_test;")


# step4, insert into
execute("""INSERT INTO arrow_flight_sql_test VALUES
        ('0', 0.1, "ID", 0.0001, 9999999999, '2023-10-21'),
        ('1', 0.20, "ID_1", 1.00000001, 0, '2023-10-21'),
        ('2', 3.4, "ID_1", 3.1, 123456, '2023-10-22'),
        ('3', 4, "ID", 4, 4, '2023-10-22'),
        ('4', 122345.54321, "ID", 122345.54321, 5, '2023-10-22');""")


# step5, execute queries, aggregation, sort, set session variable
execute("select * from arrow_flight_sql_test order by k0;")
execute("set exec_mem_limit=2000;")
execute("show variables like \"%exec_mem_limit%\";")
execute("select k5, sum(k1), count(1), avg(k3) from arrow_flight_sql_test group by k5;")

# step6, close cursor 
cursor.close()
```

## Java での使用方法 {#java-usage}

<!-- Knowledge type: Operation steps + Architecture selection decision -->
<!-- Applicable scenarios: Java application integration with Doris -->

Java での接続方法は三つあります。それぞれの特徴と選び方を以下に示します。

| 接続方法 | URL 形式 | 戻り値の形式 | 推奨される用途 |
| ----------------------------------- | ----------------------------- | ---------------------- | ------------------------------------------------------------------- |
| **JDBC (`jdbc:arrow-flight-sql`)** | `jdbc:arrow-flight-sql://...` | JDBC ResultSet（行形式） | 後続の分析で **行形式** を使う場合や、BI ツールや既存の JDBC コードとの互換性が必要な場合 |
| **Flight ADBC Driver** | `grpc://...` | Arrow（列指向） | 後続の分析で **Arrow / 列指向形式** を使い、性能を重視する場合 |
| **Flight JDBC Driver（ADBC ラッパー）** | `jdbc:arrow-flight-sql://...` | Arrow（列指向） | Flight ADBC Driver と同じ用途で、プロジェクトで `jdbc:arrow-flight-sql` の URL 形式を引き続き使う必要がある場合 |

接続方法ごとの性能を測定するには、[JDBC/Java 向け Arrow Flight SQL サンプル](https://github.com/apache/doris/blob/master/samples/arrow-flight-sql/java/README.md) のデモを参照してください。想定される結果は [Java 向け Arrow Flight Sql デモの追加](https://github.com/apache/doris/pull/45306) に記載されています。Java での Arrow Flight SQL の各接続方法と従来の `jdbc:mysql` との性能比較は、[GitHub Issue 25514 のセクション 6.2](https://github.com/apache/doris/issues/25514) を参照してください。

**接続方法を選ぶ際の補足**

- JDBC の `ResultSet` と Arrow データはいずれも、データ本体の読み取りより解析に時間がかかります。Arrow Flight SQL の性能が `jdbc:mysql://` よりわずかにしか向上しない場合は、まずデータの解析に時間がかかりすぎていないか確認してください。
- どの接続方法でも、JDK 17 は JDK 1.8 より高速にデータを読み取れます。
- データ量が非常に多い場合、Arrow Flight SQL のメモリ使用量は `jdbc:mysql://` より少なくなります。メモリに制約がある場合は、まず Arrow Flight SQL を試してください。
- 上記の三つの方法に加えて、ネイティブの `FlightClient` で Arrow Flight Server に直接接続することもできます。この方法は自由度が高く、複数のエンドポイントからの並列読み取りに対応しています。Flight ADBC Driver 自体も `FlightClient` を使って接続を作成します。操作は `FlightClient` を直接使う場合より簡単です。

:::caution
Java 9 以降では、JDK の内部 API の一部にアクセスできるように、Java コマンドに `--add-opens=java.base/java.nio=ALL-UNNAMED` を追加する必要があります。追加しないと、次のいずれかのエラーが発生します。

- `module java.base does not "opens java.nio" to unnamed module`
- `module java.base does not "opens java.nio" to org.apache.arrow.memory.core`
- `java.lang.NoClassDefFoundError: Could not initialize class org.apache.arrow.memory.util.MemoryUtil (Internal; Prepare)`

追加方法は二通りあります。

```shell
# Option 1: Add via command-line argument directly
$ java --add-opens=java.base/java.nio=ALL-UNNAMED -jar ...

# Option 2: Add via environment variable
$ env _JAVA_OPTIONS="--add-opens=java.base/java.nio=ALL-UNNAMED" java -jar ...
```

IntelliJ IDEA でデバッグする場合は、`Build and run` 欄にこの引数を追加します。設定場所は `Run/Debug Configurations` です。下図を参照してください。

![arrow-flight-sql-IntelliJ](/images/db-connect/arrow-flight-sql/arrow-flight-sql-IntelliJ.png)
:::

### オプション 1：`jdbc:arrow-flight-sql` {#option-1-jdbcarrow-flight-sql}

Arrow Flight SQL プロトコル用のオープンソース JDBC ドライバーは、標準の JDBC API と互換性があります。ほとんどの BI ツールから JDBC 経由で Doris にアクセスでき、Apache Arrow データを高速に転送できます。使い方は MySQL JDBC ドライバーと同様です。接続 URL の `jdbc:mysql` プロトコルを `jdbc:arrow-flight-sql` プロトコルに置き換えるだけです。クエリ結果は引き続き JDBC の `ResultSet` データ構造で返されます。

POM の依存関係

```xml
<properties>
    <arrow.version>17.0.0</arrow.version>
</properties>
<dependencies>
    <dependency>
        <groupId>org.apache.arrow</groupId>
        <artifactId>flight-sql-jdbc-core</artifactId>
        <version>${arrow.version}</version>
    </dependency>
</dependencies>
```

接続コードの例

```Java
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

Class.forName("org.apache.arrow.driver.jdbc.ArrowFlightJdbcDriver");
String DB_URL = "jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}?useServerPrepStmts=false"
        + "&cachePrepStmts=true&useSSL=false&useEncryption=false";
String USER = "root";
String PASS = "";

Connection conn = DriverManager.getConnection(DB_URL, USER, PASS);
Statement stmt = conn.createStatement();
ResultSet resultSet = stmt.executeQuery("select * from information_schema.tables;");
while (resultSet.next()) {
    System.out.println(resultSet.toString());
}

resultSet.close();
stmt.close();
conn.close();
```

### オプション 2：Flight ADBC Driver / Flight JDBC Driver {#option-2-flight-adbc-driver--flight-jdbc-driver}

Java では JDBC を使う方法に加え、ドライバーを作成して Doris から直接データを読み取り、Arrow 形式で取得することもできます。以下の例では、ADBC Driver と JDBC Driver（ADBC ラッパー）で Doris の Arrow Flight Server に接続する方法を示します。

POM の依存関係

```xml
<properties>
    <adbc.version>0.15.0</adbc.version>
</properties>

<dependencies>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-jdbc</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-core</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-manager</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-sql</artifactId>
        <version>${adbc.version}</version>
    </dependency>
    <dependency>
        <groupId>org.apache.arrow.adbc</groupId>
        <artifactId>adbc-driver-flight-sql</artifactId>
        <version>${adbc.version}</version>
    </dependency>
</dependencies>
```

#### Flight ADBC Driver {#flight-adbc-driver}

接続コードの例

```Java
// 1. new driver
final BufferAllocator allocator = new RootAllocator();
FlightSqlDriver driver = new FlightSqlDriver(allocator);
Map<String, Object> parameters = new HashMap<>();
AdbcDriver.PARAM_URI.set(parameters, Location.forGrpcInsecure("{FE_HOST}", {fe.conf:arrow_flight_sql_port}).getUri().toString());
AdbcDriver.PARAM_USERNAME.set(parameters, "root");
AdbcDriver.PARAM_PASSWORD.set(parameters, "");
AdbcDatabase adbcDatabase = driver.open(parameters);

// 2. new connection
AdbcConnection connection = adbcDatabase.connect();
AdbcStatement stmt = connection.createStatement();

// 3. execute query
stmt.setSqlQuery("select * from information_schema.tables;");
QueryResult queryResult = stmt.executeQuery();
ArrowReader reader = queryResult.getReader();

// 4. load result
List<String> result = new ArrayList<>();
while (reader.loadNextBatch()) {
    VectorSchemaRoot root = reader.getVectorSchemaRoot();
    String tsvString = root.contentToTSVString();
    result.add(tsvString);
}
System.out.printf("batchs %d\n", result.size());

// 5. close
reader.close();
queryResult.close();
stmt.close();
connection.close();
```

#### Flight JDBC Driver（ADBC ラッパー） {#flight-jdbc-driver-adbc-wrapper}

接続コードの例

```Java
final Map<String, Object> parameters = new HashMap<>();
AdbcDriver.PARAM_URI.set(
        parameters,"jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}?useServerPrepStmts=false&cachePrepStmts=true&useSSL=false&useEncryption=false");
AdbcDriver.PARAM_USERNAME.set(parameters, "root");
AdbcDriver.PARAM_PASSWORD.set(parameters, "");
try (
        BufferAllocator allocator = new RootAllocator();
        AdbcDatabase db = new JdbcDriver(allocator).open(parameters);
        AdbcConnection connection = db.connect();
        AdbcStatement stmt = connection.createStatement()
) {
    stmt.setSqlQuery("select * from information_schema.tables;");
    AdbcStatement.QueryResult queryResult = stmt.executeQuery();
    ArrowReader reader = queryResult.getReader();
    List<String> result = new ArrayList<>();
    while (reader.loadNextBatch()) {
        VectorSchemaRoot root = reader.getVectorSchemaRoot();
        String tsvString = root.contentToTSVString();
        result.add(tsvString);
    }
    long etime = System.currentTimeMillis();
    System.out.printf("batchs %d\n", result.size());

    reader.close();
    queryResult.close();
    stmt.close();
}  catch (Exception e) {
    e.printStackTrace();
}
```

## 型マッピング {#type-mapping}

<!-- Knowledge type: Behavior description -->
<!-- Applicable scenarios: Parsing Arrow results on the client -->

:::caution 動作の変更（4.1.4）

バージョン 4.1.4 以降、Arrow Flight SQL が返す `DATETIME` / `DATETIMEV2` の値は、**タイムゾーンなし** の Arrow タイムスタンプです。`TIMESTAMPTZ` は引き続きタイムゾーン付きのタイムスタンプとして返されます。

4.1.4 より前のバージョンでは、`DATETIME` にタイムゾーン付きであることを示す情報が付与されていました。そのため、クライアントが自身のローカルタイムゾーンで解析すると、タイムゾーンのオフセットが余分に適用されていました。アップグレード後は、`DATETIME` 列をタイムゾーン情報を持たないローカル日時として解析してください。

同じバージョンで、次の型メタデータも修正されています。

- メタデータエンドポイント `GetTables` では、`DATEV2` の Arrow 型が `Date(MILLISECOND)` から `Date(DAY)` に修正されました。
- `ARRAY` / `MAP` / `STRUCT` のメタデータには、暫定の型に代わって実際の子フィールドの型が含まれるようになりました。

:::

## サードパーティーコンポーネントとの連携 {#integration-with-third-party-components}

<!-- Knowledge type: Integration solution -->
<!-- Applicable scenarios: BI tool / Spark / Flink integration -->

### BI ツール（DBeaver など） {#bi-tools-dbeaver-and-others}

Doris v2.1.8 以降では、DBeaver などの BI ツールから `arrow-flight-sql` プロトコルを使って Doris に接続できます。設定方法は以下を参照してください。

- [DBeaver クライアントで JDBC ドライバーを使う方法](https://www.dremio.com/blog/jdbc-driver-for-arrow-flight-sql/#h-how-to-use-jdbc-driver-with-dbeaver-client)
- [Dremio Sonar のクライアントアプリケーション：DBeaver](https://docs.dremio.com/current/sonar/client-applications/clients/dbeaver/?_gl=1*1epgwh0*_gcl_au*MjUyNjE1ODM0LjE3MzQwMDExNDg)

### Spark と Flink {#spark-and-flink}

Arrow Flight の公式な計画には、Spark と Flink のサポートは含まれていません（[GitHub の Issue](https://github.com/apache/arrow-adbc/issues/1490) を参照）。一方、バージョン 24.0.0 以降の以下のコネクターは、Arrow Flight SQL 経由での Doris へのアクセスに対応しており、読み取り性能が数倍に向上する見込みです。

- [Doris Spark Connector](https://github.com/apache/doris-spark-connector)
- [Doris Flink Connector](https://github.com/apache/doris-flink-connector)

コミュニティでは以前、[Spark-Flight-Connector](https://github.com/qwshen/spark-flight-connector) を参考に、Spark から `FlightClient` 経由で Doris に接続する方法を検証しました。結果は次のとおりです。

- Arrow と Doris Block の間の変換は、CSV と Doris Block の間の変換より 10 倍高速です。
- Arrow は Map や Array などの複合型への対応が充実しています。
- Arrow データは圧縮率が高く、転送時のネットワーク負荷を抑えられます。

ただし、Doris の Arrow Flight では、複数ノードからの並列読み取りがまだ実装されていません。クエリ結果は引き続き単一の BE ノードに集約されてから返されます。単純な一括エクスポートでは、Tablet 単位での並列読み取りに対応する Doris Spark Connector のほうが高速な場合があります。

Spark から Arrow Flight SQL で Doris に接続する処理を自分で実装する場合は、次のオープンソースプロジェクトを参照できます。

- [Spark-Flight-Connector](https://github.com/qwshen/spark-flight-connector)
- [Dremio-Flight-Connector](https://github.com/dremio-hub/dremio-flight-connector)

## 高度な設定 {#advanced-configuration}

<!-- Knowledge type: Configuration parameters + Deployment solution -->
<!-- Applicable scenarios: Performance tuning / Complex deployment topologies -->

### 複数の BE からクエリ結果を並列に返す {#multi-be-parallel-result-return}

デフォルトでは、Doris は全 BE ノードのクエリ結果を単一の BE ノードに集約します。結果の取得方法は、プロトコルによって異なります。

- **MySQL/JDBC のクエリ** では、FE が集約先の BE ノードにクエリ結果を要求します。
- **Arrow Flight SQL のクエリ** では、FE が集約先の BE ノードの IP アドレスとポートをエンドポイントとして ADBC Client に返します。ADBC Client はこのエンドポイントにデータを要求します。

#### シナリオ 1：単純な SELECT による取得（Join/Sort/ウィンドウ関数なし） {#scenario-1-pure-select-pull-no-joinsortwindow-functions}

Join、Sort、ウィンドウ関数など、データのシャッフルを伴う演算子を使わずに Doris からデータを取得する単純な SELECT クエリは、Tablet 単位で分割できます。Doris Spark/Flink Connector は次の二つの手順で並列読み取りを行います。

1. `EXPLAIN SQL` を実行します。FE から返されるクエリプランには、ScanOperator 内に Tablet ID の完全な一覧が含まれます。
2. Tablet ID の一覧に基づいて、元の SQL を複数の SQL 文に分割します。以下の例のように、各文は Tablet の一部だけを読み取ります。

    ```sql
    SELECT * FROM t1 TABLET(10001,10002) limit 1000;
    ```

    分割した SQL 文は並列に実行できます。詳しくは [SELECT でのテーブルサンプリングのサポート](https://github.com/apache/doris/pull/10170) を参照してください。

#### シナリオ 2：最外層で集計を行うクエリ {#scenario-2-queries-with-aggregation-at-the-outermost-layer}

`select k1, sum(k2) from xxx group by k1` の形式のクエリでは、Doris v3.0.4 以降、以下の設定で各 BE ノードが個別に結果を返せるようになります。

```sql
set enable_parallel_result_sink=true;
```

ADBC Client は FE からエンドポイントの一覧を受け取り、複数の BE ノードから結果を並列に取得します。実装の詳細は [結果シンクの並列化のサポート](https://github.com/apache/doris/pull/36053) を参照してください。

:::caution
集計結果が小さい場合、複数の BE から結果を返すと RPC の負荷が増加します。
:::

理論上、最外層でソートを行うクエリを除き、どのクエリでも BE ノードごとに結果を並列に返せます。この動作はまだ実装されていません。

### 複数の BE で同じ外部アクセス用 IP アドレスを共有する {#multiple-bes-sharing-the-same-external-access-ip}

FE ノードにはクラスターの外部からアクセスでき、すべての BE ノードにはクラスターの内部からのみアクセスできる構成があります。

- MySQL Client または JDBC で Doris に接続した場合、FE が結果を返すため、クエリを実行できます。
- Arrow Flight SQL で Doris に接続した場合、ADBC Client がクエリ結果の取得に BE ノードへの直接接続を必要とするため、クエリの実行に失敗します。

本番環境では通常、BE ノードをクラスターの外部に公開するのは容易ではありません。すべての BE ノードの前段に Nginx などのリバースプロキシを置くと、Nginx に接続した外部クライアントを BE ノードのいずれかにランダムに振り分けられます。ただし、デフォルトでは Arrow Flight SQL のクエリ結果も、ランダムに選ばれた特定の BE ノードに保存されます。結果を保持するノードと Nginx の振り分け先が異なる場合は、BE 側で内部的にデータを転送します。

Doris v2.1.8 以降では、`public_host` と `arrow_flight_sql_proxy_port` を全 BE ノードの `be.conf` で設定し、複数の BE ノードが共有する外部アクセス用 IP アドレスとポートを指定できます。これにより、クエリ結果が正しく転送され、ADBC Client に返されます。

```conf
public_host={nginx ip}
arrow_flight_sql_proxy_port={nginx port}
```

## FAQ {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Error diagnosis / Compatibility issues -->

### 1. `i/o timeout` エラー {#1-error-io-timeout}

**質問** エラーメッセージは `connection error: desc = "transport: Error while dialing: dial tcp <ip:arrow_flight_port>: i/o timeout"` です。

**回答** エラーメッセージ内の `<ip:arrow_flight_port>` がどちらのノードのものかに応じて、次の二つのケースに分けて確認します。

**ケース 1：`<ip:arrow_flight_port>` が FE ノードの IP アドレスと `arrow_flight_port` を示す場合**

1. FE ノードの Arrow Flight Server が正常に起動したか確認します。`Arrow Flight SQL service is started` が `fe/log/fe.log` に記録されていれば、起動は成功しています。
2. FE の Arrow Flight Server が正常に起動している場合は、クライアントマシンからこの IP アドレスに `ping` が通るか確認します。通らなければ、FE ノードで外部からアクセス可能な IP アドレスを有効にし、クラスターを再デプロイする必要があります。

**ケース 2：`<ip:arrow_flight_port>` が BE ノードの IP アドレスと `arrow_flight_port` を示す場合**

1. BE ノードの Arrow Flight Server が正常に起動したか確認します。`Arrow Flight Service bind to host` が `be/log/be.INFO` に記録されていれば、起動は成功しています。
2. BE の Arrow Flight Server が正常に起動している場合は、クライアントマシンからこの IP アドレスに `ping` が通るか確認します。

BE ノードがクラスターの内部ネットワークにあることがわかっている場合は、次の二つの方法のいずれかを使います。

- 各 BE ノードで、外部からアクセス可能な IP アドレスを有効にします。Doris v2.1.8 以降では、`public_host` をその BE ノードの `be.conf` で設定し、有効にした IP アドレスを指定します。同様に、すべての BE ノードの `public_host` に、それぞれクライアントからアクセス可能な IP アドレスを指定します。
- [複数の BE で同じ外部アクセス用 IP アドレスを共有する](#multiple-bes-sharing-the-same-external-access-ip) を参照し、すべての BE ノードの前段にリバースプロキシを追加します。

BE ノードに内部ネットワークからしかアクセスできないかどうかが不明な場合は、次の手順で確認します。

1. BE ノードのマシンで `ifconfig` を実行し、すべての IP アドレスを表示します。そのうちの一つが `<ip:arrow_flight_port>` の IP アドレスと `show backends` が出力する IP アドレスの両方に一致するはずです。
2. 残りの IP アドレスに順番に `ping` を実行します。対象は `ifconfig` の出力に含まれるほかの IP アドレスすべてです。
3. クライアントから到達できる IP アドレスがあれば、そのアドレスを `public_host` に設定します。どの IP アドレスにも到達できなければ、その BE ノードは内部ネットワークからのみアクセス可能です。

### 2. JDBC または Java で Arrow Flight SQL に接続する際の `module java.base does not "opens java.nio"...` エラー {#2-error-module-javabase-does-not-opens-javanio-when-connecting-to-arrow-flight-sql-with-jdbc-or-java}

**質問** エラーメッセージの全文は、次のいずれかです。

- `module java.base does not "opens java.nio" to unnamed module`
- `module java.base does not "opens java.nio" to org.apache.arrow.memory.core`
- `java.lang.NoClassDefFoundError: Could not initialize class org.apache.arrow.memory.util.MemoryUtil (Internal; Prepare)`

**回答** 次の手順で対処します。

1. `JAVA_OPTS_FOR_JDK_17` の設定を `fe/conf/fe.conf` で確認し、`--add-opens=java.base/java.nio=ALL-UNNAMED` が含まれていなければ追加します。
2. [Java での使用方法](#java-usage) の注意事項を参照し、`--add-opens=java.base/java.nio=ALL-UNNAMED` を Java コマンドに追加します。
3. IntelliJ IDEA でデバッグする場合は、`--add-opens=java.base/java.nio=ALL-UNNAMED` を `Build and run` 欄に追加します。設定場所は `Run/Debug Configurations` です。

### 3. ARM 環境での `arrow flight schema timeout` エラー {#3-error-arrow-flight-schema-timeout-in-arm-environments}

**質問** エラーメッセージの全文は `get flight info statement failed, arrow flight schema timeout, TimeoutException: Waited 5000 milliseconds for io.grpc.stub.Client` です。

**回答** Linux カーネルのバージョンが <= 4.19.90 の場合、4.19.279 以降にアップグレードするか、現在の古い Linux カーネル環境で Doris BE を再コンパイルする必要があります。具体的なコンパイル方法については、`docs/dev/install/source-install/compilation-arm` を参照してください。

**原因** 古い Linux カーネルには Arrow との互換性の問題があります。`cpp: arrow::RecordBatch::MakeEmpty()` が Arrow Record Batch を構築する際にハングするため、BE の Arrow Flight Server は FE の RPC リクエストに 5000ms 以内に応答できません。その結果、FE はクライアントに RPC タイムアウトエラーを返します。Spark と Flink も、Doris からデータを読み取るときにクエリ結果を Arrow Record Batch に変換してから返すため、同じ問題が発生します。

KylinV10 SP2 と SP3 で利用できる Linux カーネルは `4.19.90-24.4.v2101.ky10.aarch64` までで、それ以降のバージョンにアップグレードできません。KylinV10 上で Doris BE を再コンパイルする以外に方法はありません。新しい `ldb_toolchain` でコンパイルした後も問題が続く場合は、旧版の `ldb_toolchain v0.17` でコンパイルしてみてください。ARM 環境からインターネットに接続できない場合は、Huawei Cloud が ARM + KylinV10 を、Alibaba Cloud が x86 + KylinV10 を提供しています。

<a id="5-how-to-change-the-per-batch-read-size-for-jdbcarrow-flight-sql"></a>

### 4. `jdbc:arrow-flight-sql` のバッチあたりの読み取りサイズを変更する {#4-how-to-change-the-per-batch-read-size-for-jdbcarrow-flight-sql}

**質問** 用途によっては、性能を高めるためにバッチサイズを変更する必要があります。

**回答** 変更するのは `setTargetBatchSize` です。これは `makeJdbcConfig` メソッド（`org.apache.arrow.adbc.driver.jdbc.JdbcArrowReader` 内）で指定され、デフォルト値は `1024` です。変更したファイルをローカルディレクトリ内の同じパスに保存すると、元のファイルが上書きされ、変更が反映されます。

<a id="6-adbc-v010-does-not-support-parallel-reads"></a>

### 5. ADBC v0.10 は並列読み取りに対応していない {#5-adbc-v010-does-not-support-parallel-reads}

**質問** ADBC v0.10 の JDBC と Java ADBC/JDBC Driver は並列読み取りに対応していますか？

**回答** 対応していません。`stmt.executePartitioned()` メソッドが実装されていないためです。複数のエンドポイントから並列に読み取るには、ネイティブの FlightClient を使って実装する必要があります。呼び出しの流れは次のとおりです。

```text
sqlClient = new FlightSqlClient
execute   = sqlClient.execute(sql)
endpoints = execute.getEndpoints()
for (FlightEndpoint endpoint : endpoints) { ... }
```

また、ADBC v0.10 のデフォルトの `AdbcStatement` の実体は `JdbcStatement` です。`executeQuery` の実行後、行形式の JDBC `ResultSet` が Arrow の列指向形式に変換されます。Java ADBC の機能は ADBC 1.0.0 で拡充される見込みです。詳しくは [GitHub の Issue](https://github.com/apache/arrow-adbc/issues/1490) を参照してください。

<a id="7-specifying-database-name-in-the-url"></a>

### 6. URL でデータベース名を指定する {#6-specifying-database-name-in-the-url}

**質問** URL でデータベース名を指定できますか？

**回答** Arrow v15.0 時点では、Arrow JDBC Connector は URL でのデータベース名の指定に対応していません。たとえば、`test` データベースを `jdbc:arrow-flight-sql://{FE_HOST}:{fe.conf:arrow_flight_sql_port}/test?useServerPrepStmts=false` で指定しても反映されません。SQL の `use database` を手動で実行する必要があります。Arrow v18.0 では URL でデータベース名を指定できますが、実際の利用ではまだ不具合があります。

<a id="8-python-adbc-prints-a-cannot-disable-autocommit-warning"></a>

### 7. Python ADBC で `Cannot disable autocommit` 警告が表示される {#7-python-adbc-prints-a-cannot-disable-autocommit-warning}

**質問** 警告メッセージの全文は `Warning: Cannot disable autocommit; conn will not be DB-API 2.0 compliant` です。

**回答** Python を使用している場合、この警告は無視できます。Python ADBC Client 側の問題で、クエリには影響しません。

<a id="9-python-error-grpc-received-message-larger-than-max"></a>

### 8. Python の `grpc: received message larger than max` エラー {#8-python-error-grpc-received-message-larger-than-max}

**質問** エラーメッセージの全文は `grpc: received message larger than max (20748753 vs. 16777216)` です。

**回答** [Python の gRPC 受信メッセージのサイズ上限エラー #2078](https://github.com/apache/arrow-adbc/issues/2078) を参照し、`adbc_driver_flightsql.DatabaseOptions.WITH_MAX_MSG_SIZE.value` をデータベースオプションに追加してください。

<a id="10-error-invalid-bearer-token"></a>

### 9. `invalid bearer token` エラー {#9-error-invalid-bearer-token}

**質問** クライアントで `invalid bearer token` エラーが発生します。

**回答** 次のように対処できます。

1. 現在のユーザーの最大接続数を変更します。

    ```sql
    SET PROPERTY FOR 'root' 'max_user_connections' = '10000';
    ```

2. 次の二つの項目を `fe.conf` に追加し、FE を再起動します。

    ```conf
    qe_max_connection=30000
    arrow_flight_token_cache_size=8000
    ```

**原因：接続を長時間維持する仕組み**

ADBC Client と Arrow Flight Server の間の接続は、基本的に長時間維持されます。認証トークン、接続、セッションはサーバー側でキャッシュする必要があります。接続を作成すると、単一のクエリが完了してもすぐには閉じられません。接続の後処理には、クライアントからの `close()` リクエストが必要です。実際にはクライアントが `close()` を送信しないことが多く、認証トークン、接続、セッションが長時間サーバー上に残ります。デフォルトでは 3 日でタイムアウトします。接続数が `arrow_flight_token_cache_size` の上限を超えると、LRU によってキャッシュから削除されます。

**原因：デフォルトの接続数上限が小さい**

Doris v2.1.8 時点では、Arrow Flight 接続と MySQL/JDBC 接続に、以下の共通の接続数上限が適用されます。

- FE 上の全ユーザーの合計接続数は `qe_max_connection` で設定します。デフォルト値は `1024` です。
- ユーザーごとの接続数は、`max_user_connections` を `UserProperty` で設定します。デフォルト値は `100` です。

Arrow Flight SQL は JDBC の代わりに使われることがよくあります。JDBC ではクエリが完了すると接続がすぐに解放されるため、Arrow Flight SQL を使うと、Doris のデフォルトの接続数上限では不足しがちです。その結果、接続数が `arrow_flight_token_cache_size` を超え、使用中の接続までキャッシュから削除されることがよくあります。

<a id="11-reading-datetime-type-via-jdbc-or-java-returns-a-timestamp"></a>

### 10. JDBC または Java で Datetime 型を読み取るとタイムスタンプが返る {#10-reading-datetime-type-via-jdbc-or-java-returns-a-timestamp}

**質問** JDBC または Java で Arrow Flight SQL に接続して Datetime 型を読み取ると、タイムスタンプ（例：`1740993808`）が返ります。整形済みの日時（例：`2025-03-03 17:23:28Z`）を取得するにはどうすればよいですか？

**回答** JDBC または Java で Arrow Flight SQL に接続して Datetime 型を読み取る場合は、タイムスタンプを自分で変換する必要があります。[Arrow Flight SQL サンプルへの Java の Datetime 型解析処理の追加 #48578](https://github.com/apache/doris/pull/48578) を参照してください。Datetime 型に対し、Python の Arrow Flight SQL では `2025-03-03 17:23:28Z` が返りますが、JDBC または Java では `1740993808` が返ります。

<a id="12-jdbc-or-java-jdbc-client-error-when-reading-array-nested-types"></a>

### 11. JDBC または Java JDBC Client でネストされた Array 型を読み取る際のエラー {#11-jdbc-or-java-jdbc-client-error-when-reading-array-nested-types}

**質問** エラーメッセージの全文は `Configuration does not provide a mapping for array column 2` です。

**回答** [`sample/arrow-flight-sql`](https://github.com/apache/doris/blob/master/samples/arrow-flight-sql/java/src/main/java/doris/arrowflight/demo/FlightAdbcDriver.java) を参考に、Java ADBC Client に切り替えることを推奨します。

Python ADBC Client、Java ADBC Client、Java JDBC DriverManager は、いずれもネストされた Array 型を問題なく読み取れます。この問題が発生するのは、JDBC または Java JDBC Client で Arrow Flight SQL に接続する場合だけです。Arrow Flight JDBC はサードパーティーのデータベース企業である Dremio が開発しており、Arrow の公式実装に比べて互換性が低くなります。ほかの互換性の問題も見つかっているため、Java ADBC Client の使用を推奨します。
