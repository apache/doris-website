---
{
    "title": "PostgreSQL JDBC カタログ",
    "language": "ja",
    "description": "Doris の JDBC カタログは、標準の JDBC インターフェースを介した PostgreSQL データベースへの接続に対応しています。"
}
---

Doris の JDBC カタログは、標準の JDBC インターフェースを介した PostgreSQL データベースへの接続に対応しています。ここでは、PostgreSQL データベースへの接続を設定する方法を説明します。

JDBC カタログの概要については、[JDBC Catalog Overview](./jdbc-catalog-overview.md) を参照してください。

## 利用上の注意 {#usage-notes}

PostgreSQL データベースに接続するには、以下が必要です。

* PostgreSQL 11.x 以降

* PostgreSQL データベース用の JDBC ドライバー。最新版または指定のバージョンを [Maven Repository](https://mvnrepository.com/artifact/org.postgresql/postgresql) からダウンロードできます。PostgreSQL JDBC ドライバーのバージョン 42.5.x 以降を推奨します。

* Doris の各 FE ノードおよび各 BE ノードと PostgreSQL サーバー間のネットワーク接続。デフォルトのポートは 5432 です。

## PostgreSQL への接続 {#connecting-to-postgresql}

```sql
CREATE CATALOG postgresql_catalog PROPERTIES (
    'type' = 'jdbc',
    'user' = 'username',
    'password' = 'pwd',
    'jdbc_url' = 'jdbc:postgresql://host:5432/postgres',
    'driver_url' = 'postgresql-42.5.6.jar',
    'driver_class' = 'org.postgresql.Driver'
);
```

`jdbc_url` には、PostgreSQL JDBC ドライバーに渡す接続情報とパラメーターを指定します。サポートされている URL パラメーターは、[PostgreSQL JDBC Driver Documentation](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database) を参照してください。

### 接続のセキュリティ {#connection-security}

広く信頼されている証明書をデータソースにインストールして TLS を構成している場合は、jdbc\_url プロパティに設定した JDBC 接続文字列にパラメーターを追加することで、クラスターとデータソース間の TLS を有効にできます。

たとえば、PostgreSQL JDBC ドライバーのバージョン 42 では、ssl=true パラメーターを jdbc\_url 設定プロパティに追加すると、TLS を有効にできます。

```sql
"jdbc_url"="jdbc:postgresql://example.net:5432/database?ssl=true"
```

TLS の設定オプションの詳細は、[PostgreSQL JDBC Driver Documentation](https://jdbc.postgresql.org/documentation/use/#connecting-to-the-database) を参照してください。

## 階層のマッピング {#hierarchical-mapping}

PostgreSQL をマッピングする際、Doris のデータベースは、PostgreSQL で指定したデータベース配下のスキーマに対応します（例の `jdbc_url` パラメーターでは `postgres` を指定しています）。Doris のデータベース配下のテーブルは、PostgreSQL のそのスキーマ配下のテーブルに対応します。対応関係は次のとおりです。

| Doris    | PostgreSQL |
| -------- | ---------- |
| カタログ | データベース |
| データベース | スキーマ |
| テーブル | テーブル |

## 列の型マッピング {#column-type-mapping}

| PostgreSQL の型                         | Doris の型             |                                                                 |
| --------------------------------------- | ---------------------- | --------------------------------------------------------------- |
| boolean                                 | boolean                |                                                                 |
| smallint/int2                           | smallint               |                                                                 |
| integer/int4                            | int                    |                                                                 |
| bigint/int8                             | bigint                 |                                                                 |
| decimal/numeric                         | decimal(P, S) / string | 精度が指定されていない Numeric は string 型にマッピングされます。数値計算に使用するには decimal 型に変換する必要があります。書き戻しには対応していません。 |
| real/float4                             | float                  |                                                                 |
| double                                  | double                 |                                                                 |
| smallserial                             | smallint               |                                                                 |
| serial                                  | int                    |                                                                 |
| bigserial                               | bigint                 |                                                                 |
| char(N)                                 | char(N)                |                                                                 |
| varchar/text                            | string                 |                                                                 |
| timestamp(S)              | datetime(S)            |                                                                 |
| timestamptz(S) | TIMESTAMPTZ(S) | 4.1.5 以降、この型は常に `TIMESTAMPTZ(S)` にマッピングされます。`enable.mapping.timestamp_tz` プロパティは互換性のために残されています。`false` に設定しても `DATETIME` へのマッピングには戻りません。精度の上限は 6 で、これを超える精度は失われます。以前のバージョンでは、このプロパティで従来のマッピングを選択できます。 |
| date                                    | date                   |                                                                 |
| json/jsonb                              | string                 | 読み取り性能と演算性能のバランスを取るため、Doris は JSON 型を STRING 型にマッピングします。 |
| time                                    | string                 | Doris は time 型に対応していないため、time 型は string にマッピングされます。 |
| interval                                | string                 |                                                                 |
| point/line/lseg/box/path/polygon/circle | string                 |                                                                 |
| cidr/inet/macaddr                       | string                 |                                                                 |
| uuid | UUID | 開発版では、PostgreSQL の配列内の UUID 要素も含め、ネイティブの UUID 型にマッピングされます。 |
| bit                                     | boolean / string       | Doris は bit 型に対応していません。bit 型が boolean にマッピングされるのは bit(1) の場合で、それ以外は string にマッピングされます。 |
| bytea | VARBINARY | 4.1.5 以降、この型は常に `VARBINARY` にマッピングされます。`enable.mapping.varbinary` プロパティは互換性のために残されています。`false` に設定しても `STRING` へのマッピングには戻りません。以前のバージョンでは、このプロパティで従来のマッピングを選択できます。 |
| array                                   | array                  | 配列型のマッピング方法については、以下の説明を参照してください。 |
| その他                                  | UNSUPPORTED            |                                                                 |

- 配列型

    PostgreSQL では、配列型を次のように定義できます。

    ```
    col1 text[]
    col2 in4[][]
    ```

    ただし、配列の次元数は PostgreSQL のメタデータから直接取得できません。たとえば、`text[]` は一次元配列の場合も二次元配列の場合もあります。配列の次元数は、データが書き込まれて初めて特定できます。

    Doris では、配列の次元数を明示する必要があります。そのため、PostgreSQL の対応する配列列にデータが含まれている場合にのみ、Doris は正しくマッピングできます。データが含まれていない場合、その列は `UNSUPPORTED` にマッピングされます。

## 付録 {#appendix}

### タイムゾーンに関する注意点 {#time-zone-issues}

Doris はタイムゾーン付きのタイムスタンプ型に対応していないため、PostgreSQL の timestampz 型を読み取る際は、DATETIME 型にマッピングし、ローカルタイムゾーンの時刻に変換します。

また、JDBC カタログからデータを読み取る際、BE の Java 部分は JVM のタイムゾーンを使用します。JVM のタイムゾーンにはデフォルトで BE が稼働するマシンのタイムゾーンが使われるため、JDBC でデータを読み取る際のタイムゾーン変換に影響します。

タイムゾーンを統一するには、`JAVA_OPTS`（`be.conf` 内）で JVM のタイムゾーンを Doris セッションの `time_zone` と一致するように設定することを推奨します。
