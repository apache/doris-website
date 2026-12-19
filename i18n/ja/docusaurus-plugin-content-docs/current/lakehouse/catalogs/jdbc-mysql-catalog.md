---
{
    "title": "MySQL JDBC カタログ",
    "language": "ja",
    "description": "Doris の JDBC カタログは、標準の JDBC インターフェースを介した MySQL データベースへの接続に対応しています。"
}
---

Doris の JDBC カタログは、標準の JDBC インターフェースを介した MySQL データベースへの接続に対応しています。このドキュメントでは、MySQL データベースへの接続を設定する方法を説明します。

JDBC カタログの全体像については、[JDBC カタログの概要](./jdbc-catalog-overview.md)を参照してください。

## 利用上の注意 {#usage-notes}

MySQL データベースに接続するには、以下が必要です。

* MySQL 5.7、8.0、またはそれ以降のバージョン。

* MySQL 用の JDBC ドライバー。[Maven リポジトリ](https://mvnrepository.com/artifact/com.mysql/mysql-connector-j)からダウンロードできます。MySQL Connector/J バージョン 8.0.31 以降を推奨します。

* Doris の各 FE ノードおよび各 BE ノードと MySQL サーバーの間のネットワーク接続。デフォルトのポートは 3306 です。

## MySQL への接続 {#connecting-to-mysql}

```sql
CREATE CATALOG mysql_catalog PROPERTIES (
    'type' = 'jdbc',
    'user' = 'username',
    'password' = 'pwd',
    'jdbc_url' = 'jdbc:mysql://host:3306',
    'driver_url' = 'mysql-connector-j-8.3.0.jar',
    'driver_class' = 'com.mysql.cj.jdbc.Driver'
);
```

`jdbc_url` には、MySQL JDBC ドライバーに渡す接続情報とパラメータを指定します。サポートされている URL パラメータは、[MySQL 開発者ガイド](https://dev.mysql.com/doc/connector-j/en/connector-j-reference-configuration-properties.html)を参照してください。

### 接続のセキュリティ {#connection-security}

データソースにインストールしたグローバルに信頼される証明書を使って TLS を設定済みの場合は、クラスタとデータソースの間で TLS を有効にできます。これには、`jdbc_url` プロパティに指定した JDBC 接続文字列にパラメータを追加します。

たとえば、`MySQL Connector/J 8.0` では、`sslMode` パラメータを使って TLS で接続を保護します。このパラメータのデフォルト値は PREFERRED で、サーバー側で TLS が有効であれば接続を TLS で保護できます。REQUIRED に設定することもでき、その場合は TLS 接続を確立できなければ接続に失敗します。

sslMode パラメータを `jdbc_url` に追加して設定します。

```sql
'jdbc_url' = 'jdbc:mysql://host:3306/?sslMode=REQUIRED'
```

TLS の設定オプションの詳細は、[MySQL JDBC セキュリティドキュメント](https://dev.mysql.com/doc/connector-j/en/connector-j-connp-props-security.html#cj-conn-prop_sslMode)を参照してください。

## 階層のマッピング {#hierarchical-mapping}

MySQL をマッピングする際、Doris のデータベースは MySQL のデータベースに対応します。Doris のデータベース内のテーブルは、対応する MySQL データベース内のテーブルに対応します。マッピングは以下のとおりです。

| Doris | MySQL |
| -------- | ------------ |
| カタログ | MySQL サーバー |
| データベース | データベース |
| テーブル | テーブル |

## 列の型のマッピング {#column-type-mapping}

| MySQL の型 | Doris の型 | 備考 |
| ------------------------------------ | -------------------------- | ------------------------------------------------------------------------------ |
| boolean | tinyint | |
| tinyint | tinyint | |
| smallint | smallint | |
| mediumint | int | |
| int | int | |
| bigint | bigint | |
| unsigned tinyint | smallint | Doris は符号なしデータ型をサポートしていないため、対応する、より広い範囲を表せる Doris のデータ型にマッピングします。 |
| unsigned mediumint | int | 上記と同様です。 |
| unsigned int | bigint | 上記と同様です。 |
| unsigned bigint | largeint | 上記と同様です。 |
| float | float | |
| double | double | |
| decimal(P, S) | decimal(P, S) | |
| unsigned decimal(P, S) | decimal(P + 1, S) / string | Doris がサポートする最大精度を超える場合は、String として扱います。String にマッピングされた場合はクエリのみ可能で、MySQL への書き込みはできません。 |
| date | date | |
| timestamp(S) | TIMESTAMPTZ(S) | 4.1.5 以降、この型は常に `TIMESTAMPTZ(S)` にマッピングされます。互換性のために `enable.mapping.timestamp_tz` プロパティは残されていますが、`false` に設定しても `DATETIME` へのマッピングには戻りません。精度の上限は 6 で、それを超える分は失われます。それ以前のバージョンでは、このプロパティで従来のマッピングを選択できます。 |
| datetime(S) | datetime(S) | |
| year | smallint | Doris は year 型をサポートしていないため、year 型を smallint にマッピングします。 |
| time | string | Doris は time 型をサポートしていないため、time 型を string にマッピングします。 |
| char | char | |
| varchar | varchar | |
| json | string | 読み取りと計算のパフォーマンスのバランスを取るため、Doris は json 型を string 型にマッピングします。 |
| set | string | |
| enum | string | |
| bit | boolean / string | Doris は bit 型をサポートしていないため、bit(1) は boolean に、それ以外は string にマッピングします。 |
| tinytext, text, mediumtext, longtext | string | |
| blob, mediumblob, longblob, tinyblob, binary, varbinary | VARBINARY | 4.1.5 以降、この型は常に `VARBINARY` にマッピングされます。互換性のために `enable.mapping.varbinary` プロパティは残されていますが、`false` に設定しても `STRING` へのマッピングには戻りません。それ以前のバージョンでは、このプロパティで従来のマッピングを選択できます。 |
| MariaDB のネイティブ `UUID`、リモート Doris の `UUID` | UUID | 開発版ではネイティブの型名から認識します。CHAR/BINARY の値は判定に使用しません。リモート Doris の ARRAY 内の UUID 要素は再帰的にマッピングします。 |
| その他 | UNSUPPORTED | |

### UUID データソース {#uuid-sources}

MySQL 自体にはネイティブの UUID 列型がありません。UUID 文字列を格納する CHAR 列や BINARY(16) 列には、従来のマッピングが適用されます。開発版では、MariaDB に加え、この MySQL プロトコルのカタログ経由でアクセスするリモート Doris サーバーのネイティブ UUID メタデータも認識します。

MariaDB のネイティブ UUID（サーバーバージョン 10.7 以降）を使用するには、MariaDB Connector/J を使い、`uuidAsString=false` を指定します。回帰テストで検証済みの組み合わせは MariaDB 10.11 と Connector/J 3.5.8（`org.mariadb.jdbc.Driver`）です。旧バージョンの MariaDB 10.4 サーバーにはネイティブ UUID がありません。運用担当者が管理する Doris の JDBC ドライバーディレクトリにドライバーをインストールし、接続先のエンドポイントと認証情報を指定してカタログを作成します。

```sql
CREATE CATALOG mariadb_uuid PROPERTIES (
    'type' = 'jdbc',
    'jdbc_url' = 'jdbc:mariadb://mariadb.example.com:3306/uuid_demo?uuidAsString=false',
    'user' = '<user>',
    'password' = '<password>',
    'driver_url' = 'mariadb-java-client-3.5.8.jar',
    'driver_class' = 'org.mariadb.jdbc.Driver'
);
```

データソースにある既存のネイティブ UUID 列に対して `DESC` を実行すると、Doris の型は `uuid` と表示されます。読み取り時には正規形式の UUID 文字列または SQL NULL が返されます。スカラー UUID の書き込み時には、正規形式の文字列と SQL NULL をバインドします。リモート Doris から ARRAY を読み取る際は、ネストされた配列や NULL を含め、UUID 要素が再帰的に保持されます。この読み取り時のマッピングによる汎用 JDBC ARRAY の書き込み対応はありません。

MariaDB と Doris では、UUID の並び順と受け付ける UUID 値の集合が異なります。そのため、UUID の範囲条件や、MariaDB で表現できないリテラルとの比較は Doris 側で評価されます。`CAST(u AS STRING)` のような非恒等のスカラー UUID キャストも Doris 側で評価し、リモート側でのフィルタリング時にキャストが失われるのを防ぎます。これらの制約は、リモート Doris を含め、MySQL プロトコルを使う経路全体に安全側の措置として適用されます。Doris 側にフィルターが残る場合は、LIMIT をデータソースにプッシュダウンしないため、転送される行数が増えることがあります。[外部カタログの UUID に関するアップグレード](../../sql-manual/basic-element/sql-data-types/uuid.md#external-catalogs-and-upgrades)を参照してください。

## 付録 {#appendix}

### タイムゾーンの問題 {#time-zone-issues}

JDBC カタログ経由でデータにアクセスすると、BE の JNI 部分では JVM のタイムゾーンが使われます。JVM のデフォルトのタイムゾーンは BE の稼働ホストのタイムゾーンであり、JDBC がデータを読み取る際のタイムゾーン変換に影響します。タイムゾーンをそろえるには、`be.conf` の `JAVA_OPTS` で JVM のタイムゾーンを Doris のセッション変数 `time_zone` と同じ値に設定することを推奨します。

MySQL の timestamp 型を読み取る場合は、`connectionTimeZone=LOCAL` と `forceConnectionTimeZoneToSession=true` を JDBC URL に追加してください。これらのパラメータは MySQL Connector/J のバージョン 8 以降で使用できます。この設定により、読み取り時には Doris の BE の JVM タイムゾーンが使われ、MySQL サーバーのタイムゾーンは使われません。

## よくある問題 {#common-issues}

### 接続エラーのトラブルシューティング {#connection-exception-troubleshooting}

* Communications link failure The last packet successfully received from the server was 7 milliseconds ago.

  * 原因

      * ネットワークの問題

          * ネットワークが不安定か、接続が中断されています。

          * クライアントとサーバー間のネットワーク遅延が大きくなっています。

      * MySQL サーバーの設定

          * MySQL サーバーに `wait_timeout` や `interactive_timeout` などの接続タイムアウトパラメータが設定されていると、タイムアウトによって接続が切断されることがあります。

      * ファイアウォールの設定

          * ファイアウォールのルールがクライアントとサーバー間の通信を遮断している可能性があります。

      * 接続プールの設定

          * 接続プールの `connection_pool_max_life_time` の設定によって、接続が閉じられるか回収されたり、接続を維持する処理が間に合わなかったりすることがあります。

      * サーバーリソースの問題

          * MySQL サーバーで、新しい接続要求を処理するためのリソースが不足している可能性があります。

      * クライアントの設定

          * `autoReconnect` パラメータが未設定または不適切な値になっているなど、クライアントの JDBC ドライバーの設定に誤りがある可能性があります。

  * 対処方法

      * ネットワーク接続を確認する

          * クライアントとサーバー間のネットワーク接続が安定しており、遅延が大きくなっていないことを確認してください。

      * MySQL サーバーの設定を確認する

          * MySQL サーバーの `wait_timeout` と `interactive_timeout` を確認し、適切な値に調整してください。

      * ファイアウォールの設定を確認する

          * ファイアウォールのルールでクライアントとサーバー間の通信が許可されていることを確認してください。

      * 接続プールの設定を調整する

          * 接続プールの `connection_pool_max_life_time` を確認し、MySQL の `wait_timeout` と `interactive_timeout` を下回り、最も長い SQL 実行時間を上回る値に調整してください。

      * サーバーリソースを監視する

          * MySQL サーバーのリソース使用量を監視し、接続要求を処理できるだけのリソースがあることを確認してください。

      * クライアントの設定を最適化する

          * `autoReconnect=true` など、JDBC ドライバーのパラメータが正しく設定され、接続が中断された後に自動で再接続できることを確認してください。

* java.io.EOFException MESSAGE: Can not read response from server. Expected to read 819 bytes, read 686 bytes before connection was unexpectedly lost.

  * 原因は、MySQL が接続を強制的に切断したか、MySQL がクラッシュしたことです。

  * 対処するには、MySQL に接続を強制的に切断する仕組みがあるか、大規模なクエリで MySQL がクラッシュしたかを確認してください。

### その他の問題 {#other-issues}

1. MySQL で絵文字を読み書きすると文字化けする

   Doris から MySQL にクエリを実行する際、MySQL のデフォルトの utf8 エンコーディングである utf8mb3 では、4 バイトのエンコーディングが必要な絵文字を表現できません。MySQL のエンコーディングを utf8mb4 に変更して、4 バイトのエンコーディングに対応させる必要があります。

   設定項目はグローバルに変更できます。

   ```text
   Modify the my.ini file in the mysql directory (for Linux systems, it is the my.cnf file in the etc directory)
   [client]
   default-character-set=utf8mb4

   [mysql]
   Set mysql default character set
   default-character-set=utf8mb4

   [mysqld]
   Set mysql character set server
   character-set-server=utf8mb4
   collation-server=utf8mb4_unicode_ci
   init_connect='SET NAMES utf8mb4

   Modify the type of the corresponding table and column
   ALTER TABLE table_name MODIFY colum_name VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ALTER TABLE table_name CHARSET=utf8mb4;
   SET NAMES utf8mb4
   ```

2. MySQL の DATE/DATETIME 型を読み取ると例外が発生する

   ```text
   ERROR 1105 (HY000): errCode = 2, detailMessage = (10.16.10.6)[INTERNAL_ERROR]UdfRuntimeException: get next block failed: 
   CAUSED BY: SQLException: Zero date value prohibited
   CAUSED BY: DataReadException: Zero date value prohibited
   ```

   無効な DATE/DATETIME 値に対して、JDBC はデフォルトで例外をスローします。この動作は URL パラメータ `zeroDateTimeBehavior` で制御できます。指定できる値は `exception`、`convertToNull`、`round` です。それぞれ、例外をスローする、`NULL` に変換する、`"0001-01-01 00:00:00"` に変換する動作に対応します。

   カタログを作成する際は、`zeroDateTimeBehavior=convertToNull` を `jdbc_url` に指定する JDBC 接続文字列の末尾に追加します。指定例は `"jdbc_url" = "jdbc:mysql://127.0.0.1:3306/test?zeroDateTimeBehavior=convertToNull"` です。この場合、JDBC は 0000-00-00 または 0000-00-00 00:00:00 を null に変換します。Doris はそのカタログ内のすべての Date/DateTime 型の列を NULL 許容型として扱うため、正常に読み取れます。

3. MySQL カタログやその他の JDBC カタログから読み取ると、`failed to load driver class com.mysql.cj.jdbc.driver in either of hikariconfig class loader` のようなクラス読み込みエラーが発生する

   カタログの作成時に指定した `driver_class` の値が正しくないことが原因です。上の例では大文字と小文字の使い分けに誤りがあるため、`'driver_class' = 'com.mysql.cj.jdbc.Driver'` と指定してください。

4. MySQL から読み取ると通信リンクのエラーが発生する

  ```text
  ERROR 1105 (HY000): errCode = 2, detailMessage = PoolInitializationException: Failed to initialize pool: Communications link failure

  The last packet successfully received from the server was 7 milliseconds ago.  The last packet sent successfully to the server was 4 milliseconds ago.
  CAUSED BY: CommunicationsException: Communications link failure
      
  The last packet successfully received from the server was 7 milliseconds ago.  The last packet sent successfully to the server was 4 milliseconds ago.
  CAUSED BY: SSLHandshakeException
  ```

  BE の be.out ログに次の情報が含まれているか確認してください。

  ```
  WARN: Establishing SSL connection without server's identity verification is not recommended. 
  According to MySQL 5.5.45+, 5.6.26+ and 5.7.6+ requirements SSL connection must be established by default if explicit option isn't set. 
  For compliance with existing applications not using SSL the verifyServerCertificate property is set to 'false'. 
  You need either to explicitly disable SSL by setting useSSL=false, or set useSSL=true and provide truststore for server certificate verification.
  ```

  その場合は、`useSSL=false` を `jdbc_url` に追加できます。指定例は `'jdbc_url' = 'jdbc:mysql://127.0.0.1:3306/test?useSSL=false'` です。

* MySQL に対して大量のデータを取得するクエリを実行すると、成功することもあれば、次のエラーが発生することもあります。エラーが発生すると MySQL への接続がすべて切断され、MySQL サーバーに接続できなくなります。しばらくすると MySQL は復旧しますが、切断された接続は復元されません。

  ```text
  ERROR 1105 (HY000): errCode = 2, detailMessage = [INTERNAL_ERROR]UdfRuntimeException: JDBC executor sql has error:
  CAUSED BY: CommunicationsException: Communications link failure
  The last packet successfully received from the server was 4,446 milliseconds ago. The last packet sent successfully to the server was 4,446 milliseconds ago.
  ```

  この現象は、MySQL サーバーのメモリまたは CPU リソースが枯渇し、MySQL のサービスが利用できなくなった場合に発生することがあります。MySQL サーバーに割り当てるメモリや CPU リソースを増やしてみてください。

* Doris から MySQL にクエリを実行した結果が、MySQL データベース上でのクエリ結果と一致しない

  最初に、クエリ対象のフィールドで大文字と小文字の区別が結果に影響するか確認してください。たとえば、`"aaa"` と `"AAA"` という二つの値が、テーブルのフィールド `c_1` にあるとします。MySQL データベースの初期化時に大文字と小文字を区別するよう指定していなければ、MySQL はデフォルトで区別しません。Doris は大文字と小文字を厳密に区別するため、次のような結果になります。

  ```text
  MySQL behavior:
  select count(c_1) from table where c_1 = "aaa"; Does not distinguish case, so the result is: 2

  Doris behavior:
  select count(c_1) from table where c_1 = "aaa"; Strictly distinguishes case, so the result is: 1
  ```

  このような場合は、要件に応じて次のいずれかの方法で調整してください。

  * MySQL のクエリに「BINARY」キーワードを追加し、大文字と小文字を明示的に区別します。`select count(c_1) from table where BINARY c_1 = "aaa";`

  * MySQL でテーブルを作成する際に指定することもできます。`CREATE TABLE table (c_1 VARCHAR(255) CHARACTER SET binary);`

  * MySQL データベースを初期化する際に、大文字と小文字を区別する照合順序を指定する方法もあります。

		```text
		[mysqld]
		character-set-server=utf8
		collation-server=utf8_bin
		[client]
		default-character-set=utf8
		[mysql]
		default-character-set=utf8
		```

* MySQL へのクエリが長時間止まって結果が返らない、またはクエリが長時間止まり、fe.warn.log に書き込みロックのログが大量に出力される

  URL に socketTimeout を追加すると、MySQL に接続を切断された後に JDBC クライアントが無期限に待機するのを防げます。指定例は `jdbc:mysql://host:port/database?socketTimeout=30000` です。

* MySQL カタログの使用中に、FE の JVM メモリ使用量やスレッド数が増え続けて減少しない。同時に Forward to master connection timed out エラーが発生する場合もある

  FE のスレッドスタックを `jstack fe_pid > fe.js` で出力します。`mysql-cj-abandoned-connection-cleanup` スレッドが大量に表示される場合は、MySQL JDBC ドライバーに問題があります。

  次の手順で対処します。

  * MySQL JDBC ドライバーをバージョン 8.0.31 以降にアップグレードします。

  * パラメータ `-Dcom.mysql.cj.disableAbandonedConnectionCleanup=true` を FE と BE の設定ファイルの `JAVA_OPTS` に追加し、MySQL JDBC ドライバーの接続クリーンアップ機能を無効にしてから、クラスタを再起動します。

	Doris のバージョンが 2.0.13 以降、または 2.1.5 以降の場合は、Doris が MySQL JDBC ドライバーの接続クリーンアップ機能をデフォルトで無効にしているため、このパラメータの追加は不要です。MySQL JDBC ドライバーのバージョンを更新するだけで済みます。ただし、すでにリークしたスレッドを解放するには、Doris クラスタを再起動する必要があります。
