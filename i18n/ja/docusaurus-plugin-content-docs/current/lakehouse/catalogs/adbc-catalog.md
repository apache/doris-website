---
{
    "title": "ADBC カタログ",
    "language": "ja",
    "description": "ADBC ドライバーを介して Arrow Flight SQL などの外部データソースにクエリを実行します。データは Arrow 形式で転送され、BE で並列に読み取られます。",
    "keywords": [
        "ADBC カタログ",
        "Arrow Database Connectivity",
        "Arrow Flight SQL",
        "ADBC ドライバー",
        "driver_url",
        "partitioned_read",
        "並列読み取り",
        "述語プッシュダウン",
        "クラスター間のフェデレーテッドクエリ",
        "Doris のデータ統合",
        "ADBC と JDBC の比較"
    ]
}
---

<!-- Knowledge Type: Capability Definition + Configuration Reference -->
<!-- Applicable Scenarios: Cross-cluster federated query / External data source access / Data integration -->

## 概要 {#overview}

ADBC（[Arrow Database Connectivity](https://arrow.apache.org/adbc/)）は、Arrow エコシステムで定義されたデータベースアクセスインターフェースです。**ADBC カタログは、ADBC ドライバーを介して外部データソースを読み取ります。データは Arrow 形式でネットワークを経由して転送され、複数の BE ノードが並列に読み取ります。**

JDBC カタログとの違いは次の二つです。

- Arrow ネイティブ形式での転送。データは Arrow 形式でネットワークを経由して転送され、Doris が直接読み取ります。JDBC カタログで行われる行ごと、値ごとの変換は不要です。
- 並列読み取り。一回のスキャンをドライバーが生成する結果パーティションに分割し、複数の BE ノードが同時に読み取ります。JDBC カタログでは、単一の BE ノードが単一の接続を使って読み取ります。

:::note
- この機能は実験的な機能で、バージョン 5.0.0 からサポートされています。
- 読み取り操作のみサポートしています。外部データソースへの書き込みはサポートしていません。
- Doris に ADBC ドライバーは同梱されていません。ドライバーライブラリは、FE とすべての BE ノードに自分でデプロイする必要があります。
:::

現段階では、別の Doris クラスターを含む Arrow Flight SQL データソースを対象としており、[Doris Catalog](./doris-catalog.mdx) を置き換えます。他のデータソースを使う場合は、そのデータソース用の ADBC ドライバーライブラリがあれば利用できます。その SQL が ANSI SQL と異なる場合は、方言の実装も必要です。

### JDBC カタログとの違い {#differences-from-a-jdbc-catalog}

| 項目 | JDBC カタログ | ADBC カタログ |
| --- | --- | --- |
| データ転送 | ソースの行を JDBC オブジェクトに変換し、さらに値ごとに Doris のデータ形式に変換する | データを Arrow 形式で転送して直接読み取る。値ごとの変換は不要 |
| 読み取りの並列度 | 単一の BE ノードが単一の接続で読み取る | ドライバーの結果パーティションに分割し、複数の BE ノードが並列に読み取る |
| ドライバーの形式 | JDBC ドライバーの JAR。リモート URL からダウンロード可能 | ADBC ドライバーの共有ライブラリ（`.so`）。ローカルファイルとしてのみ参照可能 |
| 書き込みのサポート | 書き戻しをサポート | 現時点では未サポート |

## 利用シナリオ {#applicable-scenarios}

| シナリオ | 説明 |
| --- | --- |
| データ統合 | 外部データソースから読み取ったデータを Doris の内部テーブルに格納したり、内部テーブルや他のカタログのテーブルを横断するフェデレーテッドクエリを実行したりできます。データは Arrow 形式で転送され、複数の BE ノードが並列に読み取るため、JDBC 経由よりも高い性能が得られます。 |
| 書き戻し | サポートしていません。 |

## 機能の概要 {#feature-overview}

<!-- Knowledge Type: Capability Matrix -->

| 機能 | サポート状況 | 説明 |
| --- | --- | --- |
| メタデータへのアクセス | サポート | `SHOW DATABASES`、`SHOW TABLES`、`DESC`、`SHOW CREATE TABLE`、`information_schema` |
| データクエリ | サポート | 外部テーブルへのクエリに加え、内部テーブルや他のカタログのテーブルを組み合わせた結合、集約、`ORDER BY`、`UNION`、サブクエリ |
| 列プルーニング | サポート | クエリに必要な列だけをデータソースに要求する |
| 述語プッシュダウン | サポート | 一部のスカラー述語がリモート SQL の `WHERE` 句になる |
| `LIMIT` プッシュダウン | サポート | `WHERE` 句全体がプッシュダウンされた場合に適用する |
| `COUNT(*)` の最適化 | サポート | 列データを読み取らない |
| 並列読み取り | サポート | スキャンをドライバーの結果パーティションに分割し、複数の BE ノードが読み取る |
| 型マッピング | サポート | `ARRAY`、`MAP`、`STRUCT`、`DECIMAL`、日付、タイムゾーン付きおよびタイムゾーンなしのタイムスタンプなどを自動的にマッピングする |
| メタデータキャッシュ | サポート | デフォルトで 10 分間キャッシュし、どの `REFRESH` 文でもキャッシュをクリアできる |
| `SELECT INTO OUTFILE` | サポート | クエリ結果をファイルにエクスポートできる |
| マテリアライズドビュー（MTMV） | サポート | ADBC テーブルを基に MTMV を構築およびリフレッシュできる |
| データソースへの書き込み | 現時点では未サポート | `INSERT`、`CREATE TABLE`、`DROP TABLE` などの書き込み文は拒否される |
| 統計情報 | 現時点では未サポート | 統計情報は収集できない |
| 集約プッシュダウン | 現時点では未サポート | 集約は Doris で実行される |

## ADBC ドライバーのデプロイ {#deploying-the-adbc-driver}

<!-- Knowledge Type: Deployment Steps -->

Doris に ADBC ドライバーは同梱されていません。カタログを作成する前に、クラスターのノードにドライバーライブラリをデプロイしてください。

### ドライバーの配置要件 {#driver-placement-requirements}

:::caution
`CREATE CATALOG` の実行時に、FE は `driver_url` を絶対パスに解決し、そのパスをそのまま BE に送信します。各 BE は受け取ったパスからドライバーをロードします。そのため、次の要件を満たす必要があります。

- ドライバーファイルは、FE と**すべての** BE ノードで**同じ絶対パス**に存在する必要があります。
- FE とすべての BE が**同じビルド**をロードする必要があります。ADBC のパーティション情報はドライバー固有の形式で記述され、異なるドライバー実装間の相互運用性は保証されません。バージョンの異なるドライバーを混在させると、エラーが出ずに誤った結果が返ることがあります。
:::

ビルド時には、ドライバー用のディレクトリが二つ作成されます。

- FE: `<FE_HOME>/plugins/adbc_drivers`
- BE: `<BE_HOME>/plugins/adbc_drivers`

通常、FE と BE は異なるディレクトリにデプロイされるため、これら二つの絶対パスは一致しません。複数ノード構成では、すべての FE ノードと BE ノードで共通の絶対パスにドライバーを配置します。たとえば `/opt/doris/adbc_drivers` に配置し、`drivers_dir` がそのディレクトリを指すように FE の `adbc.conf` で設定します。

### adbc.conf {#adbcconf}

ADBC コネクタープラグインは、FE 上の `<DORIS_HOME>/plugins/connector/adbc/adbc.conf` から設定を読み込みます。このファイルは**すべての FE ノード**に存在する必要があります。Doris はカタログのメタデータを通じてこのファイルを複製しません。変更は FE の再起動後に反映されます。

| 設定項目 | デフォルト値 | 説明 |
| --- | --- | --- |
| `drivers_dir` | `<DORIS_HOME>/plugins/adbc_drivers` | `driver_url` にファイル名だけを指定した場合に、そのファイル名の解決先となるディレクトリ。 |
| `driver_secure_path` | `*` | ドライバーのロードを許可するディレクトリをセミコロン（`;`）で区切って指定します。`*` または空欄の場合は、すべてのディレクトリが許可されます。具体的なパスを設定すると、ドライバーのパスを構成要素ごとに照合するため、パストラバーサルやパスの接頭辞の混同（`/opt/drv` と `/opt/drv-evil` など）による回避を防げます。 |

設定例を示します。

```properties
drivers_dir=/opt/doris/adbc_drivers
driver_secure_path=/opt/doris/adbc_drivers
```

## カタログの設定 {#configuring-catalog}

<!-- Knowledge Type: Configuration Parameters -->

### 構文 {#syntax}

```sql
CREATE CATALOG [IF NOT EXISTS] catalog_name PROPERTIES (
    'type' = 'adbc',
    'driver_url' = '<driver_url>',
    'uri' = '<connection_uri>',
    {DriverProperties},
    {ConnectionProperties},
    {ReadProperties},
    {DriverOptions},
    {CommonProperties}
);
```

* `<driver_url>`

    必須。ADBC ドライバーの共有ライブラリを指定します。**ローカル参照のみ**が使用できます。指定できる形式は次の三つです。

    | 形式 | 説明 |
    | --- | --- |
    | ファイル名のみ | `drivers_dir` で指定したディレクトリを基準に解決されます。このディレクトリは `adbc.conf` で設定します。ファイル名は `[A-Za-z0-9._-]+.so` に一致する必要があり、`.so.1` のようなバージョン接尾辞を付けることもできます。パス区切り文字は使用できません。 |
    | `file://` URL | オーソリティ、クエリ、フラグメントは指定できません。 |
    | 絶対パス | FE とすべての BE がそのパスからドライバーライブラリをロードします。 |

    `http://` などのリモートスキームは拒否されます。ノードごとにダウンロードすると、すべてのノードで同じドライバービルドが使われる保証がないためです。

* `<connection_uri>`

    必須。ADBC の接続文字列です。

    **リモートカタログを一つに固定する必要があります**。たとえば `postgresql://host:5432/mydb` を指定します。Doris が ADBC の三階層の名前を自身の二階層にマッピングするためです。詳細は[名前空間のマッピング](#namespace-mapping)を参照してください。

* `{DriverProperties}`

    DriverProperties セクションには、ドライバーのロード方法を制御するオプションのプロパティを指定します。

    | プロパティ | デフォルト値 | 説明 |
    | --- | --- | --- |
    | `driver_checksum` | 検証なし | ドライバーライブラリファイルの MD5。`CREATE CATALOG` の実行時に検証されます。 |
    | `driver_entrypoint` | 空 | ドライバーのエントリーポイントのシンボル。空の場合はドライバーが推定します。 |

    `driver_checksum` を使うと、誤ったビルドや、あるノードに残った古いコピーを検出できます。このようなファイルでも通常は問題なくロードされ、ずっと後でドライバーに言及しないクエリエラーとして問題が現れます。

    :::caution
    `driver_checksum` で検証されるのは FE 上のコピーだけです。BE 上のコピーは検証されません。
    :::

* `{ConnectionProperties}`

    ConnectionProperties セクションには、データソースの認証情報と、プッシュダウンする SQL を生成するための方言を指定します。

    | プロパティ | デフォルト値 | 説明 |
    | --- | --- | --- |
    | `user` | なし | ユーザー名。指定した値がそのままドライバーに渡されます。必須かどうかはデータソースによって異なります。 |
    | `password` | なし | パスワード。指定した値がそのままドライバーに渡されます。必須かどうかはデータソースによって異なります。 |
    | `sql_dialect` | 自動検出 | プッシュダウンする SQL の生成に使う方言。デフォルトでは、ドライバーが報告したデータソースのベンダー名に基づいて Doris が方言を選択します。ベンダー名を認識できない場合は `ansi` が使用されます。 |

    データソースが報告するベンダー名から方言を判断できない場合や、そのデータソースの SQL がベンダー名から想定される方言と一致しない場合は、`sql_dialect` を明示的に指定します。組み込みの方言は次の二つです。

    | 値 | 説明 |
    | --- | --- |
    | `ansi` | 標準 SQL。デフォルトであり、認識できないデータソースにも使用されます。 |
    | `doris` | `ansi` との違いは、識別子をバッククォート（`` ` ``）で囲むことだけです。Doris は二重引用符で囲まれた名前を文字列リテラルとして解釈するため、ANSI 方式で識別子を引用した SQL は Doris データソースで構文解析に失敗します。ベンダー名が大文字と小文字を区別せずに `doris` で始まるデータソースでは、この方言が自動的に選択されます。 |

* `{ReadProperties}`

    ReadProperties セクションでは並列読み取りを制御します。

    | プロパティ | デフォルト値 | 説明 |
    | --- | --- | --- |
    | `partitioned_read` | `auto` | 並列読み取りのモード。無効な値を指定するとエラーになり、デフォルト値へのフォールバックは行われません。 |
    | `max_partitions` | `1024` | 一回のスキャンで計画できるパーティション数の上限。 |

    `partitioned_read` に指定できる値は次の三つです。

    | 値 | 説明 |
    | --- | --- |
    | `auto` | デフォルト値です。ドライバーがパーティション分割できる場合はスキャンを分割し、できない場合は単一のステートメントで読み取ります。 |
    | `disabled` | パーティションを要求しません。Arrow Flight SQL データソースでは、パーティションを返す呼び出しが**クエリの実行そのもの**です。この要求を行うと、計画時にリモートとの往復が一回増え、Doris がクエリの実行を確定する前にデータソースが処理を開始します。データソースでの処理コストが高すぎる場合や、返されたパーティションを Doris が読み取れない場合は、この値を指定して単一のステートメントでの読み取りに切り替えます。 |
    | `required` | スキャンの分割が必須です。分割できない場合はクエリが失敗し、理由が報告されます。並列読み取りが通知なしに無効になることを避けたい場合に指定します。`auto` では、ドライバーがパーティション分割を行わなくなってもクエリは成功し、フォールバックが発生したことは結果に現れません。 |

    `max_partitions` は、異常なデータソースから FE を保護するための上限です。性能調整用のパラメーターではありません。パーティションごとに計画用のリソースを消費するため、パーティションが多すぎると FE のリソースが枯渇します。上限を超えるとクエリは失敗します。この時点でデータソースはすでにクエリを実行しており、単一のステートメントでの読み取りにフォールバックすると、同じクエリがもう一度実行されるためです。

* `{DriverOptions}`

    DriverOptions セクションには、ドライバーにそのまま渡すオプションを `adbc.` 接頭辞付きで指定します。

    :::caution
    **接頭辞はオプション名の一部であり、取り除かれません。** ADBC 自体のオプション名は、`adbc.` で始まります。たとえば `adbc.snowflake.sql.db` の場合、`CREATE CATALOG` では `adbc.adbc.snowflake.sql.db` と記述します。
    :::

    ```sql
    'adbc.adbc.snowflake.sql.db' = 'my_database'
    ```

* `{CommonProperties}`

    CommonProperties セクションには共通プロパティを指定します。[カタログの概要](../catalog-overview.md)の共通プロパティのセクションを参照してください。

    メタデータキャッシュのプロパティについては、[メタデータキャッシュ](#meta-cache)を参照してください。

## 例 {#examples}

<!-- Knowledge Type: Operational Examples -->

### 別の Doris クラスターへのクエリ {#querying-another-doris-cluster}

Arrow Flight SQL ドライバーを使って、別の Doris クラスターからデータを読み取ります。`uri` には、対象クラスターの FE の Arrow Flight ポートを指定します。

```sql
CREATE CATALOG remote_doris PROPERTIES (
    'type' = 'adbc',
    'driver_url' = 'libadbc_driver_flightsql.so',
    'uri' = 'grpc://remote-doris-fe:8070',
    'user' = 'root',
    'password' = '<password>'
);

SELECT id, name FROM remote_doris.some_db.some_table ORDER BY id LIMIT 10;
```

この例の `driver_url` にはファイル名だけを指定しているため、`drivers_dir` を基準に解決されます。このディレクトリは `adbc.conf` で設定します。

### 絶対パスの指定とドライバービルドの固定 {#using-an-absolute-path-and-pinning-the-driver-build}

ドライバーを絶対パスで参照し、FE 上のコピーを `driver_checksum` で特定のビルドに固定します。

```sql
CREATE CATALOG remote_source PROPERTIES (
    'type' = 'adbc',
    'driver_url' = '/opt/doris/adbc_drivers/libadbc_driver_flightsql.so',
    'driver_checksum' = 'd41d8cd98f00b204e9800998ecf8427e',
    'uri' = 'grpc+tls://remote-host:8070',
    'user' = 'analyst',
    'password' = '<password>'
);
```

### 方言の指定と並列読み取りの必須化 {#setting-the-dialect-and-requiring-parallel-reads}

Doris データソースに対して `doris` 方言を使用します。並列読み取りが通知なしに無効にならないように、スキャンの分割を必須にします。

```sql
CREATE CATALOG remote_doris_parallel PROPERTIES (
    'type' = 'adbc',
    'driver_url' = 'libadbc_driver_flightsql.so',
    'uri' = 'grpc://remote-doris-fe:8070',
    'user' = 'root',
    'password' = '<password>',
    'sql_dialect' = 'doris',
    'partitioned_read' = 'required',
    'max_partitions' = '256'
);
```

### 並列読み取りの無効化 {#disabling-parallel-reads}

クエリ実行前のパーティション要求にかかるデータソース側の負荷が高すぎる場合は、並列読み取りを無効にします。

```sql
CREATE CATALOG remote_source_single PROPERTIES (
    'type' = 'adbc',
    'driver_url' = 'libadbc_driver_flightsql.so',
    'uri' = 'grpc://remote-host:8070',
    'user' = 'root',
    'password' = '<password>',
    'partitioned_read' = 'disabled'
);
```

## 名前空間のマッピング {#namespace-mapping}

<!-- Knowledge Type: Behavior Rules -->

ADBC のオブジェクト名は三階層（catalog / db_schema / table）ですが、Doris の外部テーブル名は二階層（database / table）です。最上位の名前は作成したカタログですでに使われているため、リモート側の階層を一つ、名前から除く必要があります。

- `uri` ではリモートカタログを一つに固定する必要があります。これにより、リモート側の二つの階層のうち変動するのは多くても一つです。Doris が二つの名前を連結して単一のデータベース名にする必要はありません。
- リモート側の `db_schema` が空でなければ、Doris のデータベース名にはその `db_schema` が使われます。空の場合はリモート側のカタログ名が使われます。

| リモート側（catalog、db_schema） | Doris のデータベース名 |
| --- | --- |
| `mydb`、`public` | `public` |
| `mydb`、空 | `mydb` |

データソースがカタログ名も db_schema 名もないオブジェクトを返すと、Doris はそれをデータベースとして参照できないため、エラーを返します。

`uri` でリモートカタログを固定していない場合、Doris は `CREATE CATALOG` の実行時にその旨を報告し、`postgresql://host:5432/mydb` の例のように uri にリモートカタログ名を含めるか、ドライバーオプションで指定するよう求めます。ドライバーによっては、この確認に Doris が使用するインターフェースが実装されていません。その場合はカタログが指定どおりに作成され、最初の `SHOW DATABASES` で問題が表面化します。

## 列の型マッピング {#column-type-mapping}

<!-- Knowledge Type: Type Reference -->

Doris は、データソースが返す Arrow の型を Doris の型にマッピングします。

| Arrow の型 | Doris の型 | 備考 |
| --- | --- | --- |
| `bool` | `BOOLEAN` | |
| `int8` | `TINYINT` | |
| `int16` | `SMALLINT` | |
| `int32` | `INT` | |
| `int64` | `BIGINT` | |
| `uint8` | `SMALLINT` | 符号なし整数は一段階幅の広い型に変換されます |
| `uint16` | `INT` | 符号なし整数は一段階幅の広い型に変換されます |
| `uint32` | `BIGINT` | 符号なし整数は一段階幅の広い型に変換されます |
| `uint64` | `LARGEINT` | 符号なし整数は一段階幅の広い型に変換されます |
| `float16`、`float32` | `FLOAT` | |
| `float64` | `DOUBLE` | |
| `decimal128(P,S)` | `DECIMAL(P,S)` | 最大精度は 38 です。これを超える列は拒否されます |
| `decimal256(P,S)` | `DECIMAL(P,S)` | 最大精度は 76 です。これを超える列は拒否されます |
| `date32(day)` | `DATE` | |
| `date64(ms)` | `DATETIME(3)` | `date64` には時刻が含まれ、`DATE` に変換すると時刻が失われます |
| タイムゾーンなしの `timestamp(s)` | `DATETIME(0)` | |
| タイムゾーンなしの `timestamp(ms)` | `DATETIME(3)` | |
| タイムゾーンなしの `timestamp(us)`、`timestamp(ns)` | `DATETIME(6)` | ナノ秒精度の値はマイクロ秒精度に切り捨てられます |
| タイムゾーン付きの `timestamp` | `TIMESTAMPTZ(0-6)` | 精度には同じ規則が適用されます。タイムゾーン付きの Arrow タイムスタンプは特定の瞬間を表し、`DATETIME` に変換するとタイムゾーンが失われます |
| `utf8`、`large_utf8`、`utf8_view` | `STRING` | |
| `arrow.uuid` 拡張を持つ `fixed_size_binary(16)` | `UUID` | 開発版で利用できます。登録済みの拡張または `ARROW:extension:name=arrow.uuid` フィールドメタデータが必要で、格納サイズは厳密に 16 バイトです |
| `binary`、`large_binary`、`binary_view`、アノテーションのない `fixed_size_binary` | `STRING` | バイナリの幅だけでは UUID と判定されません |
| `list`、`large_list`、`fixed_size_list`、`list_view`、`large_list_view` | `ARRAY` | 要素の型は再帰的にマッピングされます |
| `struct` | `STRUCT` | フィールドの型は再帰的にマッピングされ、**フィールド名は小文字に変換されます** |
| `map` | `MAP` | キーと値の型は再帰的にマッピングされます |
| `dictionary` | 辞書の値の型に従ってマッピング | |
| `run_end_encoded` | 値の型に従ってマッピング | |
| その他 | サポート対象外 | |

:::note
- Doris には符号なし整数型がないため、符号なしの型は一段階幅の広い型にマッピングされます。`uint32` のマッピング先は `BIGINT` です。`INT` では幅が狭く、2^31 を超える値はすべてエラーが出ずに負の値へとラップアラウンドします。
- マッピングできない型があると、Doris はテーブル定義の取得時にエラーを返し、該当する列とその Arrow の型を示します。情報が失われる型への変換は行いません。データソース側で列をキャストするか、クエリから除外してください。
- Doris データソースから読み取る場合、`IPV4` 列は `INT` として返されます。両側で int32 としてエンコードされるためです。また、ソースの `DATETIME` 列は `TIMESTAMPTZ` として返されます。
:::

### UUID フィールド {#uuid-fields}

サポート対象の ARRAY、MAP、STRUCT フィールドでは、UUID のマッピングが再帰的に行われます。子要素の `list_view` と `large_list_view` も対象です。ドライバーは UUID アノテーションを保持する必要があります。通常の 16 バイトのバイナリ値だけでは、UUID として扱われません。SQL による読み取り（`partitioned_read=disabled`）とパーティショントークンによる読み取り（`partitioned_read=required`）の両方で、このマッピングが使われ、NULL が保持されます。

クエリ結果のフィールドが UUID かどうかがキャッシュ済みのスキーマと一致しなくなると、`ADBC Arrow type mismatch` エラーが発生します。アノテーションが失われた場合や、通常のバイナリフィールドが UUID に変わった場合も該当します。データソース側で型が変わったら、外部スキーマをリフレッシュしてください。リモート側での比較結果を変える可能性があるスカラー UUID のキャストは Doris 側で行われ、Doris 側に残るフィルターがある場合は LIMIT がデータソースにプッシュダウンされません。[外部カタログの UUID アップグレード](../../sql-manual/basic-element/sql-data-types/uuid.md#external-catalogs-and-upgrades)を参照してください。ADBC は引き続き読み取り専用です。

## クエリ操作 {#query-operations}

<!-- Knowledge Type: Operational Examples + Behavior Rules -->

### 基本的なクエリ {#basic-query}

カタログを設定したら、次のいずれかの方法でテーブルにクエリを実行できます。

```sql
-- 1. switch to catalog, use database and query
SWITCH adbc_ctl;
USE adbc_db;
SELECT * FROM adbc_tbl LIMIT 10;

-- 2. use adbc database directly
USE adbc_ctl.adbc_db;
SELECT * FROM adbc_tbl LIMIT 10;

-- 3. use full qualified name to query
SELECT * FROM adbc_ctl.adbc_db.adbc_tbl LIMIT 10;
```

### メタデータ操作 {#metadata-operations}

```sql
SHOW DATABASES FROM adbc_ctl;

SHOW TABLES FROM adbc_ctl.adbc_db;

DESC adbc_ctl.adbc_db.adbc_tbl;

SHOW CREATE TABLE adbc_ctl.adbc_db.adbc_tbl;
```

データベースとテーブルの一覧は常にデータソースから直接取得されます。そのため、データソース上で作成されたテーブルは `REFRESH` を実行しなくても表示されます。テーブルスキーマはキャッシュされます。詳しくは[メタデータキャッシュ](#meta-cache)を参照してください。

:::note
データソース上のビューはテーブル一覧に表示されません。
:::

### データ統合 {#data-integration}

外部データソースのデータを Doris の内部テーブルに書き込めます。

```sql
INSERT INTO internal.demo.local_tbl
SELECT * FROM adbc_ctl.adbc_db.adbc_tbl;
```

内部テーブルや他のカタログのテーブルを組み合わせたフェデレーテッドクエリ、`SELECT ... INTO OUTFILE`、ADBC テーブルを基にしたマテリアライズドビュー（MTMV）も利用できます。

### 列プルーニング {#column-pruning}

Doris は、クエリに必要な列だけを要求します。使用されない列は、生成されるリモート SQL に含まれません。

### 述語プッシュダウン {#predicate-pushdown}

次の述語はリモート SQL の `WHERE` 句に変換されます。

| カテゴリ | サポートされる形式 |
| --- | --- |
| 比較 | `=`、`!=`、`<`、`<=`、`>`、`>=` |
| NULL の判定 | `IS NULL`、`IS NOT NULL` |
| 集合 | `IN`、`NOT IN` |
| 論理演算子 | 上記の述語に対する `AND`、`OR`、`NOT` |

関数呼び出し、算術式、`LIKE`、`BETWEEN` はプッシュダウンされず、Doris 側で処理されます。

最上位の `AND` で結合された各条件は、条件全体がプッシュダウンされるか、まったくプッシュダウンされないかのいずれかです。**プッシュダウンの有無にかかわらず、Doris はすべての述語を再適用します。** そのため、プッシュダウンはクエリの速度に影響しますが、返される行は変わりません。

### LIMIT プッシュダウン {#limit-pushdown}

`LIMIT` は、`WHERE` 句全体がプッシュダウンされた場合にのみプッシュダウンされます。これにより、Doris 側で適用するフィルターが残っている段階でデータソースが結果を打ち切ることを防ぎます。

### COUNT(*) の最適化 {#count-optimization}

`COUNT(*)` はデータソースから列データを読み取りません。

### 生成されたリモート SQL の確認 {#inspecting-the-generated-remote-sql}

`EXPLAIN` で、データソースに送信される SQL 文を確認できます。

```sql
EXPLAIN
SELECT id, name
FROM adbc_ctl.adbc_db.adbc_tbl
WHERE id > 100 AND name IS NOT NULL
LIMIT 10;
```

出力の `QUERY:` 行には、プッシュダウンされるリモート SQL 文が表示されます。この文に含まれる列は、スキャンが実際に要求する列と一致します。

:::tip
Arrow Flight SQL データソースでは、パーティションを要求する呼び出しがクエリの実行そのものです。そのため、ADBC テーブルに対して `EXPLAIN` を実行しても、Doris はデータソースにパーティションを要求せず、データソース側でクエリが実行されることはありません。
:::

### 並列読み取り {#parallel-reads}

`partitioned_read` が `auto`（デフォルト）または `required` の場合、Doris は一回のスキャンを複数の結果パーティションに分割するようドライバーに要求します。各パーティションは一つの BE ノードが読み取り、ノード間で並列に処理されます。

データソースがスキャンを分割できない場合の動作は次のとおりです。

- `auto`：一つの BE ノードが単一のステートメントで読み取る方式にフォールバックします。
- `required`：クエリは失敗し、理由が報告されます。

パーティション数が `max_partitions` を超えると、クエリは失敗します。

## メタデータキャッシュ {#meta-cache}

<!-- Knowledge Type: Configuration Parameters + Usage Guidance -->

外部データソースへのアクセスを高速化するため、Doris は ADBC カタログのメタデータの一部をキャッシュします。対象はデータベース名の解決結果、テーブル名の解決結果、テーブルスキーマです。

データベースとテーブルの一覧は**キャッシュされません**。常にデータソースから直接取得されるため、データソース上で作成されたテーブルには `REFRESH` を実行しなくてもアクセスできます。

### キャッシュプロパティの設定 {#meta-cache-unified-model}

ADBC カタログのメタデータキャッシュは、共通の設定キー `meta.cache.<engine>.<entry>.{enable,ttl-second,capacity}` で設定します。

| プロパティ | デフォルト値 | 意味 |
| --- | --- | --- |
| `meta.cache.adbc.metadata.enable` | `true` | メタデータキャッシュを有効にするかどうか。 |
| `meta.cache.adbc.metadata.ttl-second` | `600` | `0` にするとキャッシュが即座に無効になり、最新のメタデータを確認できます。`-1` の場合は期限切れになりません。その他の正の整数は、アクセス時刻を基準とする秒単位の TTL です。 |
| `meta.cache.adbc.metadata.capacity` | `1000` | キャッシュエントリの最大数。`0` にするとキャッシュが無効になります。 |

**キャッシュが有効になる条件**は、`enable=true`、`ttl-second != 0`、`capacity > 0` のすべてを満たすことです。

:::tip
デフォルトの TTL は 10 分で、他のカタログのデフォルト値よりも大幅に短く設定されています。ADBC のデータソースは別に稼働しているデータベースであり、他のユーザーの DDL によってテーブルがいつでも変更される可能性があります。その変更は Doris に通知されません。この値は、`REFRESH` を実行し忘れた場合に古いテーブルスキーマが見え続ける時間の上限です。
:::

### キャッシュモジュール {#meta-cache-unified-modules}

データベース名の解決結果、テーブル名の解決結果、テーブルスキーマでは、単一の設定セットを共有します。これらはすべてリモートデータソースの構造を表し、まとめて読み込まれ、まとめて破棄されます。

| モジュール（`<entry>`） | プロパティキーの接頭辞 | キャッシュの内容と影響 |
| --- | --- | --- |
| `metadata` | `meta.cache.adbc.metadata.` | データベース名の解決結果、テーブル名の解決結果、テーブルスキーマをキャッシュします。データソース側の列の追加、削除、型変更が Doris に反映されるまでの時間に影響します。 |

### 手動リフレッシュ {#manual-refresh}

次の各文は、それぞれ対象範囲のキャッシュを破棄します。

```sql
REFRESH CATALOG adbc_ctl;
REFRESH DATABASE adbc_ctl.adbc_db;
REFRESH TABLE adbc_ctl.adbc_db.adbc_tbl;
```

### ベストプラクティス {#meta-cache-best-practices}

* **最新のメタデータへのリアルタイムアクセス**。すべてのクエリでデータソースの最新のテーブルスキーマを読み取るには、`ttl-second` を `0` に設定します。

  ```sql
  ALTER CATALOG adbc_ctl SET PROPERTIES ("meta.cache.adbc.metadata.ttl-second" = "0");
  ```

* **スキーマが頻繁に変わるデータソース**。`ttl-second` を短くするか、変更を確認した時点で `REFRESH` を実行します。

### キャッシュの監視 {#meta-cache-unified-observability}

キャッシュのメトリクスは、`information_schema.catalog_meta_cache_statistics` システムテーブルから取得できます。

```sql
SELECT catalog_name, engine_name, entry_name,
       effective_enabled, ttl_second, capacity,
       estimated_size, hit_rate, load_failure_count, last_error
FROM information_schema.catalog_meta_cache_statistics
WHERE catalog_name = 'adbc_ctl' AND engine_name = 'adbc'
ORDER BY entry_name;
```

システムテーブルの詳細は [catalog_meta_cache_statistics](../../admin-manual/system-tables/information_schema/catalog_meta_cache_statistics.md) を参照してください。

:::caution
クエリを実行するユーザーにかかわらず、ADBC 接続はカタログに設定された単一の認証主体としてデータソースにアクセスします。そのため、キャッシュエントリはすべてのユーザーで共有されます。
:::

## 制限事項 {#limitations}

<!-- Knowledge Type: Limitations -->

- 読み取り専用です。データソースに対する `INSERT`、`CREATE TABLE`、`DROP TABLE` などの書き込み文は拒否されます。
- 統計情報の収集と集約プッシュダウンはサポートしていません。
- データソース上のビューはテーブル一覧に表示されません。
- `driver_checksum` は FE 上のドライバーのコピーのみを検証します。BE 上のコピーは検証されず、FE と BE のファイル同士の比較も行われません。
- `driver_url` にはローカル参照のみ指定できます。Doris はリモート URL からドライバーをダウンロードしません。
- Doris データソースから読み取る場合、`IPV4` 列は `INT` として、ソースの `DATETIME` 列は `TIMESTAMPTZ` として返されます。

## 付録 {#appendix}

### よくある質問 {#faq}

<!-- Knowledge Type: Troubleshooting -->

| 症状またはエラー | 原因 | 対処方法 |
| --- | --- | --- |
| `Driver file not found` | FE が、解決したパスでドライバーファイルを見つけられません。 | `driver_url` にファイル名だけを指定した場合は、そのファイルが `drivers_dir` のディレクトリにあることを確認してください。このディレクトリは `adbc.conf` で設定します。絶対パスまたは `file://` URL を指定した場合は、参照先のファイルが FE ノード上に存在し、読み取れることを確認してください。 |
| `Driver path does not match any path allowed by driver_secure_path` | ドライバーのパスが `adbc.conf` の許可リストに含まれていません。 | ドライバーを許可されたディレクトリに移動するか、`driver_secure_path` を変更して FE を再起動してください。 |
| `scheme 'xxx' is not supported, only a local file is` | `driver_url` に `http://` などのリモートスキームが指定されています。 | ADBC ドライバーはノードごとにダウンロードされません。ドライバーファイルを FE とすべての BE に配置し、ファイル名、絶対パス、`file://` URL のいずれかで参照してください。 |
| `The ADBC source reports no current catalog, so 'uri' does not pin one` | `uri` でリモートカタログが固定されていません。 | `postgresql://host:5432/mydb` の例のように uri にリモートカタログ名を含めるか、`adbc.` 接頭辞付きのドライバーオプションで指定してください。 |
| Arrow の列型に対応する Doris の型がないというエラーでクエリが失敗する | その列の型をマッピングできません。 | データソース側でマッピング可能な型にキャストするか、クエリで対象列を明示し、その列を除外してください。その場合は `SELECT *` の使用を避けてください。 |
| クエリの結果が正しくないように見えるが、エラーが報告されない | FE とすべての BE でドライバーファイルのビルドが一致していない可能性があります。ADBC はドライバー固有の形式でパーティション情報を記述するため、異なる実装間ではエラーを出さずに互いのパーティション情報を誤って解釈することがあります。 | `driver_checksum` で FE のビルドを固定し、各 BE のドライバーファイルの MD5 を手動で比較してください。 |
| リモート SQL が構文エラーになる | データソースの SQL 方言が使用中の方言と一致していません。 | `sql_dialect` を明示的に指定してください。たとえば、Doris データソースには `'sql_dialect' = 'doris'` を指定します。 |
