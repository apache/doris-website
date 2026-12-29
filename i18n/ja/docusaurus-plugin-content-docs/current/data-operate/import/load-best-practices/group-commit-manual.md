---
{
    "title": "同時実行数が多いデータロードの最適化（Group Commit）",
    "language": "ja",
    "description": "Doris の Group Commit は、高頻度の小規模バッチ書き込みをまとめてコミットし、FE での解析負荷とバージョン数の増加に伴う負荷を抑えます。これにより、同時実行数が多い場合の INSERT と Stream Load の性能が向上します。",
    "keywords": [
        "Group Commit",
        "同時実行数が多いデータロード",
        "高頻度の小規模バッチ書き込み",
        "INSERT INTO の最適化",
        "Stream Load の最適化",
        "Doris のデータロード性能",
        "PreparedStatement",
        "WAL"
    ]
}
---

<!-- Knowledge type: Feature capability + Operational steps + Configuration parameters -->
<!-- Applicable scenarios: High-concurrency small-batch writes / Real-time load / Performance tuning -->

小規模なバッチを高頻度で書き込む場合、従来のデータロード方式には次の課題があります。

- データロードのたびに独立したトランザクションが作成されます。FE はその都度 SQL を解析し、実行計画を生成するため、全体の性能が低下します。
- データロードのたびに新しいバージョンが生成されます。バージョン数が急増し、バックグラウンドで実行される Compaction の負荷が高まります。

これらの課題を解消するため、Doris は Group Commit を備えています。Group Commit は既存のデータロード方式を拡張して最適化する仕組みで、主に次の方式を対象とします。

- `INSERT INTO tbl VALUES(...)` 文
- Stream Load

Group Commit は、複数の小規模なデータロードをバックグラウンドで単一の大きなトランザクションにまとめてコミットします。これにより、多数の小規模バッチを同時に書き込む場合の性能が大幅に向上します。PreparedStatement と組み合わせると、さらに性能が向上します。

## 適用場面とモードの選択 {#applicable-scenarios-and-selection}

| シナリオ | 推奨モード | 説明 |
| --- | --- | --- |
| 同時書き込みが多く、書き込んだデータをすぐに参照する必要がある | `sync_mode` | 複数のデータロードを単一のトランザクションにまとめ、コミット後に呼び出し元へ応答します。 |
| レイテンシを抑えたい高頻度の書き込み | `async_mode` | データをまず WAL に書き込んですぐに応答し、バックグラウンドで非同期にコミットします。 |
| Group Commit が不要 | `off_mode` | Group Commit を無効にし、通常のデータロード処理を使用します。 |

## Group Commit のモード {#group-commit-modes}

Group Commit の書き込みには、三つのモードがあります。

- **オフモード（`off_mode`）**

    Group Commit を無効にします。

- **同期モード（`sync_mode`）**

    Doris は、負荷とテーブルの `group_commit_interval` プロパティに基づいて、複数のデータロードを単一のトランザクションにまとめてコミットします。各データロードはトランザクションのコミット後に応答を返します。このモードは、同時書き込みが多く、データロードの完了直後からデータを参照する必要がある場合に適しています。

- **非同期モード（`async_mode`）**

    Doris はまずデータを WAL（`Write Ahead Log`）に書き込み、データロードはすぐに応答を返します。その後、Doris は負荷とテーブルの `group_commit_interval` プロパティに基づいて非同期でコミットします。データはコミット後に参照できるようになります。WAL によるディスク領域の消費を抑えるため、単一のデータロードで大量のデータを取り込む場合、Doris は自動的に `sync_mode` に切り替えます。このモードは、レイテンシを抑えたい高頻度の書き込みに適しています。

    WAL ファイル数は FE の HTTP インターフェースで確認できます。詳細は[こちら](../../../admin-manual/open-api/fe-http/get-wal-size-action)を参照してください。BE のメトリクスでキーワード `wal` を検索することもできます。

## クイックスタート {#quick-start}

以下の例ではすべて、次のテーブルスキーマを使用します。

```sql
CREATE TABLE `dt` (
    `id` int(11) NOT NULL,
    `name` varchar(50) NULL,
    `score` int(11) NULL
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "replication_num" = "1"
);
```

### テーブルプロパティの設定 {#table-property-configuration}

:::info
テーブルプロパティ `group_commit_mode` はバージョン **4.1.0** 以降でサポートされています。
:::

テーブルごとにデフォルトの Group Commit モードを設定できます。Stream Load のリクエストで `group_commit` HTTP ヘッダーを指定しない場合は、テーブルプロパティのモードが使われます。

**1. テーブルの作成時に設定する**

```sql
CREATE TABLE `dt` (
    `id` int(11) NOT NULL,
    `name` varchar(50) NULL,
    `score` int(11) NULL
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "group_commit_mode" = "async_mode"
);
```

**2. テーブルプロパティを変更する**

```sql
# Change to sync mode
ALTER TABLE dt SET ("group_commit_mode" = "sync_mode");

# Disable Group Commit
ALTER TABLE dt SET ("group_commit_mode" = "off_mode");
```

**3. テーブルプロパティを確認する**

`SHOW CREATE TABLE` で `group_commit_mode` プロパティを確認できます（値が `off_mode` の場合は表示されません）。

```sql
mysql> SHOW CREATE TABLE dt;
+-------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| Table | Create Table                                                                                                                                                                                                       |
+-------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| dt    | CREATE TABLE `dt` (
  `id` int(11) NOT NULL,
  `name` varchar(50) NULL,
  `score` int(11) NULL
) ENGINE=OLAP
DUPLICATE KEY(`id`)
DISTRIBUTED BY HASH(`id`) BUCKETS 1
PROPERTIES (
    "group_commit_mode" = "async_mode"
) |
+-------+----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
1 row in set (0.00 sec)
```

**4. 設定の優先順位**

| データロード方式 | 優先順位（高い順） |
| --- | --- |
| Stream Load | `group_commit` HTTP ヘッダー > テーブルプロパティ `group_commit_mode` |
| INSERT INTO VALUES | セッション変数 `group_commit` > テーブルプロパティ `group_commit_mode` |

## 使用方法 {#usage}

### INSERT INTO VALUES {#insert-into-values}

セッション変数 `group_commit` を設定して Group Commit を有効にします。セッション変数はテーブルプロパティより優先されます。

**非同期モード**

```sql
# Set the session variable to enable group commit (default is off_mode), using async mode
mysql> set group_commit = async_mode;

# The returned label starts with group_commit, which tells you that group commit is in use
mysql> insert into dt values(1, 'Bob', 90), (2, 'Alice', 99);
Query OK, 2 rows affected (0.05 sec)
{'label':'group_commit_a145ce07f1c972fc-bd2c54597052a9ad', 'status':'PREPARE', 'txnId':'181508'}

# This label and txn_id match the previous one, indicating that the inserts are batched into the same load task
mysql> insert into dt(id, name) values(3, 'John');
Query OK, 1 row affected (0.01 sec)
{'label':'group_commit_a145ce07f1c972fc-bd2c54597052a9ad', 'status':'PREPARE', 'txnId':'181508'}

# The data is not immediately queryable
mysql> select * from dt;
Empty set (0.01 sec)

# After 10 seconds, the data is queryable. The data visibility delay is controlled by the table property group_commit_interval.
mysql> select * from dt;
+------+-------+-------+
| id   | name  | score |
+------+-------+-------+
|    1 | Bob   |    90 |
|    2 | Alice |    99 |
|    3 | John  |  NULL |
+------+-------+-------+
3 rows in set (0.02 sec)
```

**同期モード**

```sql
# Set the session variable to enable group commit (default is off_mode), using sync mode
mysql> set group_commit = sync_mode;

# The returned label starts with group_commit, which tells you that group commit is in use. The load takes at least the value of the table property group_commit_interval.
mysql> insert into dt values(4, 'Bob', 90), (5, 'Alice', 99);
Query OK, 2 rows affected (10.06 sec)
{'label':'group_commit_d84ab96c09b60587_ec455a33cb0e9e87', 'status':'PREPARE', 'txnId':'3007', 'query_id':'fc6b94085d704a94-a69bfc9a202e66e2'}

# The data is queryable immediately
mysql> select * from dt;
+------+-------+-------+
| id   | name  | score |
+------+-------+-------+
|    1 | Bob   |    90 |
|    2 | Alice |    99 |
|    3 | John  |  NULL |
|    4 | Bob   |    90 |
|    5 | Alice |    99 |
+------+-------+-------+
5 rows in set (0.03 sec)
```

**オフモード**

```sql
mysql> set group_commit = off_mode;
```

### JDBC（PreparedStatement）の使用 {#using-jdbc-preparedstatement}

JDBC で `insert into values` を使ってデータを書き込む際の SQL 解析と実行計画生成の負荷を抑えるため、Doris は FE 側で MySQL プロトコルの `PreparedStatement` 機能をサポートしています。`PreparedStatement` を使用すると、SQL とデータロードの実行計画がセッション単位のメモリキャッシュに保存されます。以降のデータロードではキャッシュ済みのオブジェクトをそのまま使うため、FE の CPU 使用率が下がります。

**1. JDBC URL を設定し、サーバー側で PreparedStatement を有効にする**

```text
url = jdbc:mysql://127.0.0.1:9030/db?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=500
```

**2. セッション変数 `group_commit` を次の二通りの方法のいずれかで設定する**

- JDBC URL に `sessionVariables=group_commit=async_mode` を追加して設定します。

    ```text
    url = jdbc:mysql://127.0.0.1:9030/db?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=500&sessionVariables=group_commit=async_mode,enable_nereids_planner=false
    ```

- SQL 文を実行して設定します。

    ```java
    try (Statement statement = conn.createStatement()) {
        statement.execute("SET group_commit = async_mode;");
    }
    ```

**3. `PreparedStatement` でバッチ書き込みを行う**

```java
private static final String JDBC_DRIVER = "com.mysql.jdbc.Driver";
private static final String URL_PATTERN = "jdbc:mysql://%s:%d/%s?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=50&sessionVariables=group_commit=async_mode";
private static final String HOST = "127.0.0.1";
private static final int PORT = 9030;
private static final String DB = "db";
private static final String TBL = "dt";
private static final String USER = "root";
private static final String PASSWD = "";
private static final int INSERT_BATCH_SIZE = 10;

private static void groupCommitInsertBatch() throws Exception {
    Class.forName(JDBC_DRIVER);
    // add rewriteBatchedStatements=true and cachePrepStmts=true in JDBC url
    // set session variables by sessionVariables=group_commit=async_mode in JDBC url
    try (Connection conn = DriverManager.getConnection(
            String.format(URL_PATTERN, HOST, PORT, DB), USER, PASSWD)) {

        String query = "insert into " + TBL + " values(?, ?, ?)";
        try (PreparedStatement stmt = conn.prepareStatement(query)) {
            for (int j = 0; j < 5; j++) {
                // 10 rows per insert
                for (int i = 0; i < INSERT_BATCH_SIZE; i++) {
                    stmt.setInt(1, i);
                    stmt.setString(2, "name" + i);
                    stmt.setInt(3, i + 10);
                    stmt.addBatch();
                }
                int[] result = stmt.executeBatch();
            }
        }
    } catch (Exception e) {
        e.printStackTrace();
    }
}
```

:::tip
`INSERT INTO` 文を高頻度で実行すると大量の監査ログが出力され、書き込み性能に影響します。そのため、プリペアドステートメントの監査ログはデフォルトで無効です。出力するかどうかはセッション変数で制御できます。

```sql
# Set the session variable to enable audit logging for prepared statements. The default value is false, which disables audit logging for prepared statements.
set enable_prepared_stmt_audit_log=true;
```
:::

JDBC の使用方法の詳細は、[INSERT によるデータ同期](../import-way/insert-into-manual.md)を参照してください。

### Golang クライアントでのバッチ化 {#batching-with-the-golang-client}

Golang ではプリペアドステートメントのサポートに制限があるため、クライアント側で手動でバッチ化すると Group Commit の性能を向上させられます。以下はプログラムの例です。

```Golang
package main

import (
	"database/sql"
	"fmt"
	"math/rand"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

const (
	host     = "127.0.0.1"
	port     = 9030
	db       = "test"
	user     = "root"
	password = ""
	table    = "async_lineitem"
)

var (
	threadCount = 20
	batchSize   = 100
)

var totalInsertedRows int64
var rowsInsertedLastSecond int64

func main() {
	dbDSN := fmt.Sprintf("%s:%s@tcp(%s:%d)/%s?parseTime=true", user, password, host, port, db)
	db, err := sql.Open("mysql", dbDSN)
	if err != nil {
		fmt.Printf("Error opening database: %s\n", err)
		return
	}
	defer db.Close()

	var wg sync.WaitGroup
	for i := 0; i < threadCount; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			groupCommitInsertBatch(db)
		}()
	}

	go logInsertStatistics()

	wg.Wait()
}

func groupCommitInsertBatch(db *sql.DB) {
	for {
		valueStrings := make([]string, 0, batchSize)
		valueArgs := make([]interface{}, 0, batchSize*16)
		for i := 0; i < batchSize; i++ {
		    valueStrings = append(valueStrings, "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, rand.Intn(1000))
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, sql.NullFloat64{Float64: 1.0, Valid: true})
			valueArgs = append(valueArgs, "N")
			valueArgs = append(valueArgs, "O")
			valueArgs = append(valueArgs, time.Now())
			valueArgs = append(valueArgs, time.Now())
			valueArgs = append(valueArgs, time.Now())
			valueArgs = append(valueArgs, "DELIVER IN PERSON")
			valueArgs = append(valueArgs, "SHIP")
			valueArgs = append(valueArgs, "N/A")
		}
		stmt := fmt.Sprintf("INSERT INTO %s VALUES %s",
			table, strings.Join(valueStrings, ","))
		_, err := db.Exec(stmt, valueArgs...)
		if err != nil {
			fmt.Printf("Error executing batch: %s\n", err)
			return
		}
		atomic.AddInt64(&rowsInsertedLastSecond, int64(batchSize))
		atomic.AddInt64(&totalInsertedRows, int64(batchSize))
	}
}

func logInsertStatistics() {
	for {
		time.Sleep(1 * time.Second)
		fmt.Printf("Total inserted rows: %d\n", totalInsertedRows)
		fmt.Printf("Rows inserted in the last second: %d\n", rowsInsertedLastSecond)
		rowsInsertedLastSecond = 0
	}
}

```

### Stream Load {#stream-load}

Stream Load でデータをロードする場合は、HTTP ヘッダーで `group_commit` パラメータを指定して Group Commit を有効にできます。

:::note
`group_commit` ヘッダーが指定されておらず、テーブルプロパティに `group_commit_mode` が設定されている場合は、テーブルプロパティのモードが自動的に使われます。
:::

ここでは `data.csv` の内容を次のように想定します。

```text
6,Amy,60
7,Ross,98
```

**非同期モード**

```shell
# Add the "group_commit:async_mode" header during load

curl --location-trusted -u {user}:{passwd} -T data.csv -H "group_commit:async_mode"  -H "column_separator:,"  http://{fe_host}:{http_port}/api/db/dt/_stream_load
{
    "TxnId": 7009,
    "Label": "group_commit_c84d2099208436ab_96e33fda01eddba8",
    "Comment": "",
    "GroupCommit": true,
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 2,
    "NumberLoadedRows": 2,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 19,
    "LoadTimeMs": 35,
    "StreamLoadPutTimeMs": 5,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 26
}

# The returned GroupCommit is true, which means the load entered the group commit path
# The returned Label starts with group_commit and is the label associated with the load that actually consumes the data
```

**同期モード**

```shell
# Add the "group_commit:sync_mode" header during load

curl --location-trusted -u {user}:{passwd} -T data.csv -H "group_commit:sync_mode"  -H "column_separator:,"  http://{fe_host}:{http_port}/api/db/dt/_stream_load
{
    "TxnId": 3009,
    "Label": "group_commit_d941bf17f6efcc80_ccf4afdde9881293",
    "Comment": "",
    "GroupCommit": true,
    "Status": "Success",
    "Message": "OK",
    "NumberTotalRows": 2,
    "NumberLoadedRows": 2,
    "NumberFilteredRows": 0,
    "NumberUnselectedRows": 0,
    "LoadBytes": 19,
    "LoadTimeMs": 10044,
    "StreamLoadPutTimeMs": 4,
    "ReadDataTimeMs": 0,
    "WriteDataTimeMs": 10038
}

# The returned GroupCommit is true, which means the load entered the group commit path
# The returned Label starts with group_commit and is the label associated with the load that actually consumes the data
```

Stream Load の構文とベストプラクティスの詳細は、[Stream Load](../import-way/stream-load-manual)を参照してください。

## 自動コミットの条件 {#auto-commit-conditions}

<!-- Knowledge type: Configuration parameters -->

コミット間隔（デフォルトは 10 秒）が経過するか、蓄積したデータ量がデフォルトのしきい値である 128 MB に達すると、コミットが実行されます。この二つのしきい値は、ワークロードに合わせてテーブルごとに調整してください。

### コミット間隔の調整 {#adjusting-the-commit-interval}

デフォルトのコミット間隔は 10 秒です。テーブルの設定を変更して調整できます。

```sql
# Change the commit interval to 2 seconds
ALTER TABLE dt SET ("group_commit_interval_ms" = "2000");
```

**調整の目安**

| 設定値の例 | メリット | デメリット |
| --- | --- | --- |
| 短い間隔（例として 2 秒） | データが参照可能になるまでの遅延が短く、即時性が求められる場合に適している | コミット頻度が上がり、バージョン数の増加が速くなり、バックグラウンドの Compaction の負荷が高まる |
| 長い間隔（例として 30 秒） | コミットするバッチが大きくなり、バージョン数の増加が緩やかになり、システムのオーバーヘッドが減る | データが参照可能になるまでの遅延が長くなる |

業務上許容できる参照遅延に合わせて値を設定してください。システムの負荷が高い場合は、必要に応じて間隔を長くできます。

### コミットするデータ量の調整 {#adjusting-the-commit-data-size}

**バージョン履歴**

- テーブルプロパティ `group_commit_data_bytes` は Doris 2.1.0 で導入され、デフォルト値は 134217728 バイト（128 MB）です。
- このデフォルト値は 3.x、4.x、dev でも同じです。
- BE パラメータ `group_commit_queue_mem_limit` のデフォルト値は 64 MB で、キューのメモリ使用量に対するバックプレッシャーを制御します。コミットを開始するしきい値とは独立した設定です。

Group Commit でコミットを開始するデータ量のしきい値は、デフォルトで 128 MB です。テーブルの設定を変更して調整できます。

```sql
# Set the commit data-size trigger threshold to 256 MB
ALTER TABLE dt SET ("group_commit_data_bytes" = "268435456");
```

**調整の目安**

| 設定値の例 | メリット | デメリット |
| --- | --- | --- |
| 小さいしきい値（例として 32 MB） | メモリ使用量が少なく、リソースに制約がある環境に適している | コミットするバッチが小さくなり、スループットが制限される場合がある |
| 大きいしきい値（例として 256 MB） | バッチコミットの効率が上がり、システムのスループットが向上する | メモリ使用量が増える |

利用可能なメモリとデータの信頼性要件のバランスを考慮して値を選んでください。メモリに余裕があり、スループットを高めたい場合は、256 MB 以上に引き上げることができます。

## 関連するシステム設定 {#related-system-configuration}

### BE の設定 {#be-configuration}

**`group_commit_wal_path`**

- 説明。Group Commit が WAL ファイルを保存するディレクトリです。
- デフォルトでは、`wal` という名前のディレクトリが、`storage_root_path` に設定された各ディレクトリの配下に作成されます。以下は設定例です。

    ```text
    group_commit_wal_path=/data1/storage/wal;/data2/storage/wal;/data3/storage/wal
    ```

### コンピューティングとストレージの分離モードでの Stream Load の転送 {#stream-load-forwarding-in-compute-storage-decoupled-mode}

コンピューティングとストレージの分離モードでロードバランサーが Stream Load リクエストをランダムに分散すると、同じテーブル宛てのリクエストが異なる BE ノードに届くため、Group Commit で効率よくバッチ化できません。BE 転送を有効にすると、リクエストを受け取った BE がそのテーブルの転送先 BE にリクエストを転送します。これにより、同じテーブル宛てのリクエストがすべて単一の BE に集約されます。

| 設定項目 | 設定箇所 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `enable_group_commit_streamload_be_forward` | FE | `false` | Stream Load の BE 転送を有効にするかどうかを指定します。分離モードで、リクエストが Group Commit を使用する場合にのみ有効です。 |
| `enable_group_commit_streamload_be_forward` | BE | `false` | BE のエンドポイント `/api/{db}/{table}/_stream_load_forward` へのリクエストを許可するかどうかを指定します。**Doris 4.0.8（4.0 系列）および Doris 4.1.4（4.1 系列）で追加されました。** |

この設定は `true` にし、FE と BE の**両方**に適用する必要があります。

:::caution 動作の変更（4.0.8 / 4.1.4）

Doris 4.0.8（4.0 系列）および Doris 4.1.4（4.1 系列）以降では、BE の `_stream_load_forward` エンドポイントに二つの制限が適用されます。

- このエンドポイントへのアクセスは、BE の `enable_group_commit_streamload_be_forward` 設定で制御されます。値が `false`（デフォルト）の場合、リクエストに対して `403 Forbidden` とメッセージ `Stream load forward is disabled` が返されます。
- 設定を有効にした場合、エンドポイントへのリクエストには認証が必要で、リクエストを送信するアカウントにはグローバルな `LOAD` 権限が必要です。

アップグレード前に FE 側でのみ有効にしていた場合、アップグレード後は転送に失敗します。すべての `enable_group_commit_streamload_be_forward=true` の設定先は各 `be.conf` です。データロード用のアカウントに `LOAD` 権限があることも確認してください。

:::

### Follower FE への転送 {#forwarding-to-a-follower-fe}

> バージョン 4.1.4 以降でサポートされています。

前述の BE 転送に加え、FE は Group Commit を使用する Stream Load リクエストをラウンドロビン方式で Follower FE に転送し、バッチ化の負荷を複数の FE に分散できます。

| 設定項目 | 設定箇所 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `enable_forward_group_commit_stream_load_to_follower` | FE | `false` | Group Commit を使用する Stream Load リクエストをラウンドロビン方式で Follower FE に転送するかどうかを指定します。 |

対象テーブルで `light_schema_change` が `false` に設定されている場合、この転送はサポートされず、リクエストはエラーになります。

### WAL ファイル数の上限 {#wal-count-limit}

> バージョン 4.1.4 以降でサポートされています。

Group Commit の `async_mode` では、まずデータを WAL に書き込み、非同期でリプレイします。WAL のリプレイが失敗し続けると WAL ファイルが蓄積され、ディスクの空き容量を使い切るおそれがあります。バージョン 4.1.4 以降では、BE の設定 `group_commit_max_wal_num_per_table` によって、テーブルごとの WAL ファイル数に上限を設定できます。

| 設定項目 | 設定箇所 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `group_commit_max_wal_num_per_table` | BE | `10` | 単一のテーブルで許可される Group Commit の WAL ファイル数の上限です。`0` は上限なしを意味します。動的に変更できます。 |

上限を超えると、そのテーブルへの `async_mode` の Group Commit によるデータロードは、次のような `EXCEEDED_LIMIT` エラーで拒否されます。

```text
Too many group commit async WALs for table <table_name>
```

このエラーは、スキーマ変更やディスク障害などによって WAL のリプレイに問題が起きていることを示します。上限値の引き上げだけでは問題は解消しないため、原因を調査して WAL のリプレイを復旧してください。

## 制限事項 {#limitations}

### Group Commit が適用されなくなる場合 {#group-commit-fallback-scenarios}

| データロード方式 | 通常のデータロード処理に切り替わる条件 |
| --- | --- |
| `INSERT INTO VALUES` | トランザクションで書き込む（`Begin; INSERT INTO VALUES; COMMIT`）<br/>ラベルを指定する（`INSERT INTO dt WITH LABEL {label} VALUES`）<br/>VALUES に式が含まれる（`INSERT INTO dt VALUES (1 + 100)`）<br/>列の更新を書き込む<br/>テーブルが軽量スキーマ変更をサポートしていない |
| `Stream Load` | 二相コミットを使用する<br/>ラベルを指定する（`-H "label:my_label"`）<br/>列の更新を書き込む<br/>テーブルが軽量スキーマ変更をサポートしていない |

### Unique モデル {#unique-model}

- Group Commit ではコミット順序が保証されません。データの整合性を確保するには、Sequence 列を使用してください。

### 実行タイプの変更 {#changes-to-execution-types}

4.1.6（4.1 系列）以降では、実行タイプが異なるデータロードリクエストは別々の Group Commit キューを使います。FE が実行計画の生成中に型の表現方式を切り替えると、データロードが `Group Commit execution types changed while creating the plan` エラーで失敗することがあります。設定が安定してからリクエストを再試行してください。

### WAL の制限 {#wal-limitations}

4.1.5 以降では、WAL のリプレイ時に、末尾の長さフィールドまたはペイロードの書き込みが途中であれば、その位置をファイルの終端として扱います。データブロックが完全であれば、末尾のチェックサムフィールドの書き込みが途中でもリプレイできます。末尾の未完了のレコードは、完全なレコードとしては復元されません。WAL ファイルが欠落または破損している場合は、引き続きデータの整合性が保証されません。

- `async_mode` はデータを WAL に書き込みます。成功時には WAL を削除し、失敗時には WAL からデータを復旧します。
- WAL ファイルは単一のレプリカとして保存されます。保存先のディスクが破損したり、ファイルが誤って削除されたりすると、データが失われる可能性があります。
- BE ノードをオフラインにする場合は、データの消失を防ぐために `DECOMMISSION` コマンドを使用してください。
- `async_mode` は、次の場合に自動的に `sync_mode` へ切り替わります。
    - 単一のデータロードのデータ量が多すぎる場合（単一の WAL ディレクトリの容量の 80% を超える場合）
    - データサイズが不明なチャンク転送の Stream Load を使用する場合
    - ディスクの空き容量が不足している場合
- 重量級のスキーマ変更の実行中は Group Commit による書き込みが拒否されるため、クライアント側で再試行する必要があります。

## 性能 {#performance}

同時実行数が多く、データ量が少ない場合の `group commit`（`async_mode` を使用）の書き込み性能を、`Stream Load` と `JDBC` でテストしました。

### Stream Load のログデータを使ったテスト {#stream-load-log-scenario-test}

**マシン構成**

- FE 1 台（Alibaba Cloud、8 コア CPU、メモリ 16 GB、1 x 100 GB の ESSD PL1 クラウドディスク）
- BE 3 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 1 TB の ESSD PL1 クラウドディスク）
- テストクライアント 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 100 GB の ESSD PL1 クラウドディスク）
- テストバージョンは Doris-3.0.1

**データセット**

- `httplogs` データセット（合計 31 GB、247 百万行）

**テストツール**

- [doris-streamloader](../../../connection-integration/data-integration/doris-streamloader.md)

**テスト方法**

- `non-group_commit` モードと `group_commit` の `async_mode` を比較しました。同時実行あたりのデータ量と同時実行数を変えながら、`247249096` 行をロードしました。

**テスト結果**

| データロード方式 | 同時実行あたりのデータ量 | 同時実行数 | 所要時間（秒） | データロード速度（行/秒） | データロードのスループット（MB/秒） |
| --- | --- | --- | --- | --- | --- |
| `group_commit` | 10 KB | 10 | 2204 | 112,181 | 14.8 |
| `group_commit` | 10 KB | 30 | 2176 | 113,625 | 15.0 |
| `group_commit` | 100 KB | 10 | 283 | 873,671 | 115.1 |
| `group_commit` | 100 KB | 30 | 244 | 1,013,315 | 133.5 |
| `group_commit` | 500 KB | 10 | 125 | 1,977,992 | 260.6 |
| `group_commit` | 500 KB | 30 | 122 | 2,026,631 | 267.1 |
| `group_commit` | 1 MB | 10 | 119 | 2,077,723 | 273.8 |
| `group_commit` | 1 MB | 30 | 119 | 2,077,723 | 273.8 |
| `group_commit` | 10 MB | 10 | 118 | 2,095,331 | 276.1 |
| `non-group_commit` | 1 MB | 10 | 1883 | 131,305 | 17.3 |
| `non-group_commit` | 10 MB | 10 | 294 | 840,983 | 105.4 |
| `non-group_commit` | 10 MB | 30 | 118 | 2,095,331 | 276.1 |

上記の `group_commit` のテストでは、BE の CPU 使用率は 10% から 40% の範囲で推移しました。

`group_commit` モードでは、少量のデータを同時にロードするときの性能が向上し、バージョン数とバックグラウンドでのデータマージの負荷も減りました。

### JDBC {#jdbc}

**マシン構成**

- FE 1 台（Alibaba Cloud、8 コア CPU、メモリ 16 GB、1 x 100 GB の ESSD PL1 クラウドディスク）
- BE 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 500 GB の ESSD PL1 クラウドディスク）
- テストクライアント 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 100 GB の ESSD PL1 クラウドディスク）
- テストバージョンは Doris-3.0.1
- 性能を向上させるため、プリペアドステートメントの監査ログは無効にしました。

**データセット**

- TPC-H sf10 の `lineitem` テーブルのデータセット（30 ファイル、合計で約 22 GB、180 百万行）

**テストツール**

- [DataX](https://github.com/alibaba/DataX)

**テスト方法**

- `txtfilereader` から `mysqlwriter` にデータを渡して書き込みました。同時実行数と `INSERT` あたりの行数を変えて測定しました。

**テスト結果**

| INSERT あたりの行数 | 同時実行数 | データロード速度（行/秒） | データロードのスループット（MB/秒） |
| --- | --- | --- | --- |
| 100 | 10 | 160,758 | 17.21 |
| 100 | 20 | 210,476 | 22.19 |
| 100 | 30 | 214,323 | 22.92 |

上記のテストでは、FE の CPU 使用率はおおむね 60-70%、BE の CPU 使用率はおおむね 10-20% で推移しました。

### INSERT INTO の同期モードでの小規模バッチ {#insert-into-sync-mode-small-batches}

**マシン構成**

- FE 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 500 GB の ESSD PL1 クラウドディスク）
- BE 5 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 1 TB の ESSD PL1 クラウドディスク）
- テストクライアント 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 100 GB の ESSD PL1 クラウドディスク）
- テストバージョンは Doris-3.0.1

**データセット**

- TPC-H sf10 の `lineitem` テーブルのデータセット。
- CREATE TABLE 文は以下のとおりです。

    ```sql
    CREATE TABLE IF NOT EXISTS lineitem (
      L_ORDERKEY    INTEGER NOT NULL,
      L_PARTKEY     INTEGER NOT NULL,
      L_SUPPKEY     INTEGER NOT NULL,
      L_LINENUMBER  INTEGER NOT NULL,
      L_QUANTITY    DECIMAL(15,2) NOT NULL,
      L_EXTENDEDPRICE  DECIMAL(15,2) NOT NULL,
      L_DISCOUNT    DECIMAL(15,2) NOT NULL,
      L_TAX         DECIMAL(15,2) NOT NULL,
      L_RETURNFLAG  CHAR(1) NOT NULL,
      L_LINESTATUS  CHAR(1) NOT NULL,
      L_SHIPDATE    DATE NOT NULL,
      L_COMMITDATE  DATE NOT NULL,
      L_RECEIPTDATE DATE NOT NULL,
      L_SHIPINSTRUCT CHAR(25) NOT NULL,
      L_SHIPMODE     CHAR(10) NOT NULL,
      L_COMMENT      VARCHAR(44) NOT NULL
    )
    DUPLICATE KEY(L_ORDERKEY, L_PARTKEY, L_SUPPKEY, L_LINENUMBER)
    DISTRIBUTED BY HASH(L_ORDERKEY) BUCKETS 32
    PROPERTIES (
      "replication_num" = "3"
    );
    ```

**テストツール**

- [Jmeter](https://jmeter.apache.org/)

Jmeter では以下のパラメータを設定します。

![jmeter1](/images/group-commit/jmeter1.jpg)
![jmeter2](/images/group-commit/jmeter2.jpg)

1. テスト前に初期化用の文として `set group_commit=async_mode` と `set enable_nereids_planner=false` を設定します。
2. JDBC の PreparedStatement を有効にします。完全な URL は以下のとおりです。

    ```text
    jdbc:mysql://127.0.0.1:9030?useServerPrepStmts=true&useLocalSessionState=true&rewriteBatchedStatements=true&cachePrepStmts=true&prepStmtCacheSqlLimit=99999&prepStmtCacheSize=50&sessionVariables=group_commit=async_mode,enable_nereids_planner=false`.
    ```

3. データロードの種類を prepared update statement に設定します。
4. データロードに使用する文を設定します。
5. 毎回ロードする値を設定します。各値の型が、データロード側で指定した型と一つずつ対応していることを確認してください。

**テスト方法**

- `Doris` に `Jmeter` でデータを書き込みました。同時実行される各処理では、`INSERT INTO` あたり 1 行を書き込みます。

**テスト結果（単位は行/秒）**

以下に、同時実行数 30、100、500 のテスト結果を示します。

**同時実行数 30、同期モード、BE 5 台、レプリカ数 3**

| Group Commit のコミット間隔 | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 891.8 | 701.1 | 400.0 | 237.5 |
| `enable_nereids_planner=false` | 885.8 | 688.1 | 398.7 | 232.9 |

**同時実行数 100、同期モード、BE 5 台、レプリカ数 3**

| Group Commit のコミット間隔 | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 2427.8 | 2068.9 | 1259.4 | 764.9 |
| `enable_nereids_planner=false` | 2320.4 | 1899.3 | 1206.2 | 749.7 |

**同時実行数 500、同期モード、BE 5 台、レプリカ数 3**

| Group Commit のコミット間隔 | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 5567.5 | 5713.2 | 4681.0 | 3131.2 |
| `enable_nereids_planner=false` | 4471.6 | 5042.5 | 4932.2 | 3641.1 |

### INSERT INTO の同期モードでの大規模バッチ {#insert-into-sync-mode-large-batches}

**マシン構成**

- FE 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 500 GB の ESSD PL1 クラウドディスク）
- BE 5 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 1 TB の ESSD PL1 クラウドディスク）。テストでは BE をそれぞれ 1 台、3 台、5 台使用しました。
- テストクライアント 1 台（Alibaba Cloud、16 コア CPU、メモリ 64 GB、1 x 100 GB の ESSD PL1 クラウドディスク）
- テストバージョンは Doris-3.0.1

**データセット**

- TPC-H sf10 の `lineitem` テーブルのデータセット。
- CREATE TABLE 文は以下のとおりです。

    ```sql
    CREATE TABLE IF NOT EXISTS lineitem (
      L_ORDERKEY    INTEGER NOT NULL,
      L_PARTKEY     INTEGER NOT NULL,
      L_SUPPKEY     INTEGER NOT NULL,
      L_LINENUMBER  INTEGER NOT NULL,
      L_QUANTITY    DECIMAL(15,2) NOT NULL,
      L_EXTENDEDPRICE  DECIMAL(15,2) NOT NULL,
      L_DISCOUNT    DECIMAL(15,2) NOT NULL,
      L_TAX         DECIMAL(15,2) NOT NULL,
      L_RETURNFLAG  CHAR(1) NOT NULL,
      L_LINESTATUS  CHAR(1) NOT NULL,
      L_SHIPDATE    DATE NOT NULL,
      L_COMMITDATE  DATE NOT NULL,
      L_RECEIPTDATE DATE NOT NULL,
      L_SHIPINSTRUCT CHAR(25) NOT NULL,
      L_SHIPMODE     CHAR(10) NOT NULL,
      L_COMMENT      VARCHAR(44) NOT NULL
    )
    DUPLICATE KEY(L_ORDERKEY, L_PARTKEY, L_SUPPKEY, L_LINENUMBER)
    DISTRIBUTED BY HASH(L_ORDERKEY) BUCKETS 32
    PROPERTIES (
      "replication_num" = "3"
    );
    ```

**テストツール**

- [Jmeter](https://jmeter.apache.org/)

**テスト方法**

- `Doris` に `Jmeter` でデータを書き込みました。同時実行される各処理では、`INSERT INTO` あたり 1000 行を書き込みます。

**テスト結果（単位は行/秒）**

以下に、同時実行数 30、100、500 のテスト結果を示します。

**同時実行数 30、同期モード、BE 5 台、レプリカ数 3**

| Group Commit のコミット間隔 | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 9.1K | 11.1K | 11.4K | 11.1K |
| `enable_nereids_planner=false` | 157.8K | 159.9K | 154.1K | 120.4K |

**同時実行数 100、同期モード、BE 5 台、レプリカ数 3**

| Group Commit のコミット間隔 | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 10.0K | 9.2K | 8.9K | 8.9K |
| `enable_nereids_planner=false` | 130.4K | 131.0K | 130.4K | 124.1K |

**同時実行数 500、同期モード、BE 5 台、レプリカ数 3**

| Group Commit のコミット間隔 | 10ms | 20ms | 50ms | 100ms |
| --- | --- | --- | --- | --- |
| `enable_nereids_planner=true` | 2.5K | 2.5K | 2.3K | 2.1K |
| `enable_nereids_planner=false` | 94.2K | 95.1K | 94.4K | 94.8K |

## よくある質問 {#faq}

<!-- Knowledge type: FAQ / Troubleshooting -->

**Q1. データロードで Group Commit が使われたかどうかを確認するにはどうすればよいですか？**

- INSERT INTO VALUES では、返された結果の `label` が `group_commit_` で始まります。複数のデータロードで同じ `label` と `txnId` が返される場合があります。
- Stream Load では、返された JSON の `GroupCommit` フィールドが `true` になり、`Label` が `group_commit_` で始まります。

**Q2. `async_mode` を有効にすると、どのくらいでクエリからデータを参照できますか？**

- データが参照可能になるまでの遅延は、テーブルプロパティ `group_commit_interval_ms`（デフォルトは 10 秒）と `group_commit_data_bytes`（コミットを開始するデフォルトのしきい値は 128 MB）の両方で決まります。どちらかのしきい値に達した時点でコミットが開始されます。

**Q3. `async_mode` はどのような場合に自動的に `sync_mode` に切り替わりますか？**

- 単一のデータロードのデータ量が、単一の WAL ディレクトリの容量の 80% を超える場合。
- データサイズが不明なチャンク転送の Stream Load を使用する場合。
- ディスクの空き容量が不足している場合。

**Q4. `INSERT INTO VALUES` で Group Commit が使われないのはなぜですか？**

- 明示的なトランザクション内で実行していないか、ラベルを指定していないか、VALUES に式が含まれていないか、列の更新を書き込んでいないか、対象テーブルが軽量スキーマ変更をサポートしているかを確認してください。詳細は、[Group Commit が適用されなくなる場合](#group-commit-fallback-scenarios)を参照してください。

**Q5. `async_mode` を使用するとデータが失われる可能性はありますか？**

- WAL ファイルは単一のレプリカとして保存されます。保存先のディスクが破損したり、ファイルが誤って削除されたりすると、データが失われる可能性があります。BE ノードをオフラインにする場合は、データの消失を防ぐために必ず `DECOMMISSION` コマンドを使用してください。

**Q6. Unique モデルで Group Commit を使用するときの注意点は何ですか？**

- Group Commit ではコミット順序が保証されません。データの整合性を確保するには、Sequence 列を使用してください。
