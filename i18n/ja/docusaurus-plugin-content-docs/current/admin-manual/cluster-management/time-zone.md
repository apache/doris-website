---
{
    "title": "タイムゾーンの管理",
    "language": "ja",
    "description": "Doris のタイムゾーン関連パラメーター、設定方法、夏時間の扱い、データ取り込み時のタイムゾーン変換を説明します。タイムゾーンに依存するデータを扱うためのベストプラクティスも紹介します。",
    "keywords": [
        "Doris タイムゾーン",
        "time_zone",
        "system_time_zone",
        "set time_zone",
        "Asia/Shanghai",
        "タイムゾーン設定",
        "夏時間",
        "tzdata",
        "IANA タイムゾーン",
        "Stream Load timezone",
        "DATETIME タイムゾーン",
        "TIMESTAMPTZ"
    ]
}
---

<!-- Knowledge type: Configuration parameter / Operational procedure -->
<!-- Applicable scenarios: Cluster initialization time zone configuration / Cross-time-zone data ingestion / Daylight saving time adjustment -->

Doris ではタイムゾーンを任意に設定できます。このドキュメントでは、Doris のタイムゾーン関連パラメーターの意味と確認・設定方法、タイムゾーンが関数やデータ型に与える影響、夏時間の扱い、タイムゾーンに依存するデータを扱うためのベストプラクティスを説明します。

## 適用シナリオ {#applicable-scenarios}

| シナリオ | 説明 |
| --- | --- |
| クラスターの初期化 | デプロイ後に、業務を行う地域や統一基準に合わせて `time_zone` を設定します |
| タイムゾーンをまたぐデータ取り込み | Stream Load や Broker Load などで、タイムゾーン情報の有無を問わずデータを取り込みます |
| 関数の戻り値の調整 | `NOW()`、`CURTIME()`、`FROM_UNIXTIME` などの関数の戻り値に適用するタイムゾーンを調整します |
| 夏時間への対応 | 夏時間の切り替えを伴う名前付きタイムゾーン（`America/Los_Angeles` など）を扱います |
| タイムゾーンデータの更新 | IANA が tzdata の新しいバージョンを公開したら、BE が稼働するマシンのタイムゾーンデータを更新します |

## 基本概念 {#basic-concepts}

Doris には、タイムゾーンに関連する次の二つのパラメーターがあります。

| パラメーター | 変更可否 | 説明 |
| --- | --- | --- |
| `system_time_zone` | 不可 | サーバーの起動時に、マシンのローカルタイムゾーンに基づいてシステムが自動的に設定します。設定後は変更できません。 |
| `time_zone` | 可 | クラスターの現在のタイムゾーンです。クラスターの起動時には `system_time_zone` と同じ値になり、手動で変更するまでその値を保持します。 |

## タイムゾーンの確認と設定 {#view-and-set-the-time-zone}

### 現在のタイムゾーンを確認する {#view-the-current-time-zone}

次の SQL 文を実行して、タイムゾーン関連の変数を確認します。

```sql
show variables like '%time_zone%';
```

### タイムゾーンを設定する {#set-the-time-zone}

`time_zone` を変更するには、`SET` 文を実行します。

```sql
SET [global] time_zone = 'Asia/Shanghai';
```

- `global` キーワードを省略すると、変更は現在のセッションにのみ適用されます。
- `global` キーワードを指定すると、Doris FE がパラメーターを永続化し、以降のすべての新規セッションに変更が適用されます。

### タイムゾーンデータの参照元 {#time-zone-data-source}

タイムゾーンデータには、タイムゾーン名、対応する時刻オフセット、夏時間による変動などの情報が含まれます。BE が稼働するマシンでは、`TZDIR` コマンドが返すディレクトリからデータを取得します。このコマンドがサポートされていない場合は、`/usr/share/zoneinfo` ディレクトリを参照します。

## タイムゾーンの値の形式 {#time-zone-value-formats}

タイムゾーンの値は複数の形式で指定できます。Doris が完全にサポートする標準形式は次のとおりです。

| 種類 | 例 | 説明 |
| --- | --- | --- |
| 標準の名前付きタイムゾーン | `Asia/Shanghai`、`America/Los_Angeles`、`Etc/GMT+3` | [local time zone data](#time-zone-data-source) から取得します |
| 標準のオフセット形式 | `+02:30`、`-10:00` | 4.2.0 以降、有効なオフセットは使用箇所によって異なります。下の表を参照してください。 |
| タイムゾーンの略称 | `GMT`、`UTC` | `+00:00` のタイムゾーンと同じです |
| タイムゾーンの略称 | `CST` | `Asia/Shanghai` タイムゾーンと同じです |
| 一文字の Z | `Z` | ズールー（Zulu）タイムゾーンを表し、`+00:00` のタイムゾーンと同じです |

4.2.0 以降、FE と BE は数値オフセットを同じルールで検証します。プレフィックスなしのオフセットに適用されるルールは、使用箇所によって異なります。符号とコロンを含む完全なオフセット形式を使用してください。

| 使用箇所 | オフセットの範囲 | 例と制約 |
| --- | --- | --- |
| セッションの `time_zone` | `-12:00` ～ `+14:00` | オフセットが範囲内であれば、分は 00 ～ 59 の値を指定できます。`+12:03` は有効です。 |
| `DATETIME` 文字列 | `-14:00` ～ `+14:00` | 分は 00、30、45 のいずれかに限られます。秒は指定できません。`+12:03` は無効です。 |
| `TIMESTAMPTZ` 文字列 | `-18:00` ～ `+18:00` | 秒を指定できます。オフセットが 18 時間に達する場合は、分と秒が両方ともゼロでなければなりません。 |

`UTC` または `GMT` をプレフィックスに持つオフセットには、セッションのオフセット範囲が適用されます。

セッションの `time_zone` を設定するときは、`Asia/Shanghai` のように、地域名を標準の大文字・小文字表記で指定してください。`CST`、`UTC`、`GMT` などの別名では、大文字と小文字を区別しません。

:::caution 注意
実装の違いにより、一部の取り込み方式では現在、ほかの形式も使用できます。**本番環境では、ここに記載されていない形式に依存しないでください。これらの形式の動作はいつ変わるかわかりません。** 関連する変更については、各リリースの変更履歴を確認してください。
:::

## タイムゾーンの影響 {#effects-of-the-time-zone}

### 関数への影響 {#effect-on-functions}

タイムゾーンは、`NOW()` や `CURTIME()` などの時刻関数の戻り値のほか、`SHOW LOAD` や `SHOW BACKENDS` に表示される時刻にも影響します。

日時型のパーティション列の `LESS THAN` 値（`CREATE TABLE` で指定）には**影響しません**。`DATE`、`DATETIME`、`TIMESTAMP_NS` 型で保存されたデータの表示値にも影響しません。

タイムゾーンの影響を受ける関数は次のとおりです。

| 関数 | 動作 |
| --- | --- |
| `FROM_UNIXTIME` | UTC タイムスタンプを受け取り、Doris セッションの `time_zone` で指定されたタイムゾーンでの日時を返します。たとえば、`time_zone` が `CST` の場合、`FROM_UNIXTIME(0)` は `1970-01-01 08:00:00` を返します。 |
| `UNIX_TIMESTAMP` | 日時を受け取り、Doris セッションの `time_zone` で指定されたタイムゾーンの日時として解釈し、対応する UTC タイムスタンプを返します。たとえば、`time_zone` が `CST` の場合、`UNIX_TIMESTAMP('1970-01-01 08:00:00')` は `0` を返します。 |
| `CURTIME` | Doris セッションの `time_zone` で指定されたタイムゾーンでの現在時刻を返します。 |
| `NOW` | Doris セッションの `time_zone` で指定されたタイムゾーンでの現在の日時を返します。 |
| `CONVERT_TZ` | 日時を、指定したタイムゾーンから別の指定したタイムゾーンに変換します。 |

### 日時型への影響 {#effect-on-time-types}

#### DATE / DATETIME / TIMESTAMP_NS 型 {#date--datetime--timestamp_ns-types}

`DATE`、`DATETIME`、`TIMESTAMP_NS` 型は、データ取り込み時のタイムゾーン変換に対応しています。`TIMESTAMP_NS` は `DATETIME` と同様にタイムゾーン情報を保存せず、秒の小数部を九桁保持します。

- **タイムゾーン付きデータ**では、たとえば入力が `2020-12-12 12:12:12+08:00` で、Stream Load の `timezone` ヘッダーが `+00:00` の場合、Doris に実際に保存される値は `2020-12-12 04:12:12` です。
- **タイムゾーンなしのデータ**では、たとえば `2020-12-12 12:12:12` は絶対時刻として扱われ、変換されません。

#### TIMESTAMPTZ 型 {#timestamptz-type}

`TIMESTAMPTZ` 型でも、データ取り込み時にタイムゾーンを変換できます。入力された時刻の値はすべて UTC（協定世界時）に変換され、出力時には現在のセッションのタイムゾーンが適用されます。

- **タイムゾーン付きデータ**では、たとえば入力が `2020-12-12 12:12:12+08:00` の場合、Doris は指定されたタイムゾーン情報を使って変換します。
- **タイムゾーンなしのデータ**では、たとえば入力が `2020-12-12 12:12:12` の場合、Doris は現在のセッションのタイムゾーン設定を使って変換します。

現在のセッションの `time_zone` は、`TIMESTAMPTZ` 型の出力に影響します。たとえば、現在のセッションで `time_zone="+08:00"` が設定され、`TIMESTAMPTZ` 値が `2020-12-12 12:12:12+08:00` の場合、`time_zone` を変更すると出力値も変わります。

```sql
set time_zone = "+08:00";

select * from tz_test;
+---------------------------+
| tz                        |
+---------------------------+
| 2020-12-12 12:12:12+08:00 |
+---------------------------+

set time_zone = "+07:00";

select * from tz_test;
+---------------------------+
| tz                        |
+---------------------------+
| 2020-12-12 11:12:12+07:00 |
+---------------------------+
```

### 夏時間 {#daylight-saving-time}

夏時間とは、名前付きタイムゾーンの実際のオフセットが一定の期間にわたって変わる仕組みです。

たとえば、`America/Los_Angeles` タイムゾーンでは毎年一回の夏時間の切り替えがあり、三月ごろに夏時間が始まり、十一月ごろに終わります。三月に夏時間が始まると、`America/Los_Angeles` の実際のオフセットは `-08:00` から `-07:00` に変わります。十一月に夏時間が終わると、`-07:00` から `-08:00` に戻ります。

夏時間を適用したくない場合は、`time_zone` を `-08:00` に設定してください。`America/Los_Angeles` を指定すると夏時間が適用されます。

## ベストプラクティス {#best-practices}

### タイムゾーンに依存するデータの扱い {#handling-time-zone-sensitive-data}

<!-- Knowledge type: Best practice -->
<!-- Applicable scenarios: Cross-time-zone data ingestion and queries -->

タイムゾーンに関する問題には、主に三つの要因が関係します。

1. **クラスターのタイムゾーン**は、セッション変数 `time_zone` で指定します。
2. **取り込み時のタイムゾーン**は、Stream Load や Broker Load などでデータを取り込む際に `timezone` ヘッダーで指定します。
3. **データのタイムゾーン**は、データに含まれるタイムゾーンリテラルです。たとえば、`+08:00` は `2023-12-12 08:00:00+08:00` に含まれるタイムゾーンリテラルです。

現在、Doris ではどのタイムゾーンのデータでも取り込めます。`DATETIME` や `TIMESTAMP_NS` などの日時型は内部にタイムゾーン情報を保持せず、取り込み後にタイムゾーンが変わっても、保存済みの値は変わりません。このため、Doris に取り込む日時データは次の二つに分類できます。

1. **絶対時刻**

    絶対時刻は、データの用途がタイムゾーンに依存しない場合に使用します。このようなデータは、タイムゾーンのサフィックスを付けずに取り込みます。データはそのまま保存されます。

2. **特定のタイムゾーンでの時刻**

    特定のタイムゾーンでの時刻は、データの用途がタイムゾーンに依存する場合に使用します。このようなデータには、取り込み時に対象となるタイムゾーンのサフィックスを付けます。取り込み時には、Doris クラスターの `time_zone` または Stream Load や Broker Load の `timezone` ヘッダーで指定したタイムゾーンに変換されます。

    このようなデータは、取り込み時に指定されたタイムゾーンでの絶対時刻として保存されます。データの意味が変わらないように、以降の取り込みやクエリでも同じタイムゾーンを使用してください。

#### INSERT 文の例 {#insert-statement-example}

```sql
Doris > select @@time_zone;
+---------------+
| @@time_zone   |
+---------------+
| Asia/Shanghai |
+---------------+

Doris > insert into dt values('2020-12-12 12:12:12+02:00'); --- The ingested data specifies the time zone as +02:00

Doris > select * from dt;
+---------------------+
| dt                  |
+---------------------+
| 2020-12-12 18:12:12 | --- Converted to the Doris cluster time zone Asia/Shanghai. Subsequent ingestion and queries must keep this time zone.
+---------------------+

Doris > set time_zone = 'America/Los_Angeles';

Doris > select * from dt;
+---------------------+
| dt                  |
+---------------------+
| 2020-12-12 18:12:12 | --- If time_zone is changed, the time value does not change, and its meaning at query time becomes inconsistent.
+---------------------+
```

#### Stream Load の例 {#stream-load-example}

Stream Load や Broker Load などの取り込み方式では、`timezone` ヘッダーを指定するとタイムゾーンを変換できます。次に例を示します。

```shell
cat dt.csv
2020-12-12 12:12:12+02:00

curl --location-trusted -u root: \
    -H "Expect:100-continue" \
    -H "strict_mode: true" \
    -H "timezone: Asia/Shanghai" \
    -T dt.csv -XPUT \
    http://127.0.0.1:8030/api/test/dt/_stream_load
```

```sql
Doris > select @@time_zone;
+---------------+
| @@time_zone   |
+---------------+
| Asia/Shanghai |
+---------------+

Doris > select * from dt;
+---------------------+
| dt                  |
+---------------------+
| 2020-12-12 18:12:12 | --- Converted to the Doris cluster time zone Asia/Shanghai. Subsequent ingestion and queries must keep this time zone.
+---------------------+
```

:::tip
- Stream Load や Broker Load などでデータを取り込む場合、`timezone` ヘッダーが Doris クラスターの `time_zone` より優先されます。取り込み時には両方の設定を一致させてください。
- Stream Load や Broker Load などでデータを取り込む場合、`timezone` ヘッダーは、取り込み時の変換に使われる関数に影響します。
- 取り込み時に `timezone` ヘッダーを指定しない場合、デフォルトでクラスターの現在のタイムゾーンが使用されます。
:::

#### ベストプラクティスのまとめ {#best-practice-summary}

:::info ベストプラクティス
1. クラスターを使用する前に、運用上の基準となるタイムゾーンを確認して `time_zone` を設定し、以降は変更しないでください。
2. データを取り込む際は、`timezone` ヘッダーをクラスターの `time_zone` と一致させてください。
3. 絶対時刻を取り込む場合は、タイムゾーンのサフィックスを付けないでください。タイムゾーン付きの時刻を取り込む場合は、対象となるタイムゾーンのサフィックスを付けてください。取り込み後、データは Doris の `time_zone` で指定されたタイムゾーンに変換されます。
:::

### 夏時間に関する推奨事項 {#daylight-saving-time-recommendations}

夏時間の開始時刻と終了時刻は [current time zone data source](#time-zone-data-source) から取得され、該当地域でその年に公式に定められた時刻と完全に一致するとは限りません。このデータは ICANN が管理しています。

夏時間の動作をその年の公式ルールに合わせるには、Doris のデータ参照元に ICANN が公開した最新のタイムゾーンデータを使用してください。ダウンロード方法は後述します。

## タイムゾーン情報の更新 {#update-time-zone-information}

<!-- Knowledge type: Operational procedure -->
<!-- Applicable scenarios: Time zone data synchronization / IANA tzdata update -->

実際のタイムゾーンや夏時間に関するデータは、さまざまな事情により随時変わります。IANA はこれらの変更を定期的に記録し、対応するタイムゾーンファイルを更新します。Doris のタイムゾーン情報を IANA の最新データと一致させるには、次の二つの方法のいずれかを使用してください。

### 方法 1　パッケージマネージャーで更新する {#method-1-update-with-a-package-manager}

現在のオペレーティングシステムで使われているパッケージマネージャーに応じて、対応するコマンドでタイムゾーンデータを直接更新します。

```shell
# yum
sudo yum update tzdata
# apt
sudo apt update tzdata
```

この方法で更新されるデータは、システムの `$TZDIR`（通常は `/usr/share/zoneinfo`）以下にあります。

### 方法 2　IANA タイムゾーンデータベースを直接取得する（推奨） {#method-2-pull-the-iana-time-zone-database-directly-recommended}

ほとんどの Linux ディストリビューションでは、パッケージマネージャー経由で最新の tzdata が反映されるまでに時間がかかります。タイムゾーンデータにより高い精度が求められる場合は、IANA が定期的に公開するデータを直接取得してください。

```shell
wget https://www.iana.org/time-zones/repository/tzdb-latest.tar.lz
```

続いて、展開したディレクトリにある README に従って、必要な zoneinfo データを生成します。生成したデータを `$TZDIR` ディレクトリにコピーし、既存のファイルを上書きします。

:::caution 重要
BE が稼働するマシンで上記の操作をすべて完了したら、変更を反映するために**該当する BE を再起動する必要があります**。
:::

## FAQ {#faq}

### Q: `time_zone` を変更すると、既存データのクエリ結果が予期せず変わるのはなぜですか？ {#q-after-changing-time_zone-the-query-results-for-existing-data-change-unexpectedly}

`DATETIME` や `TIMESTAMP_NS` などの型は内部にタイムゾーン情報を保持しないため、取り込み後にクラスターのタイムゾーンを変更しても、保存済みの値は変わりません。使用前にクラスターのタイムゾーンを確認して `time_zone` を設定し、以降は変更しないでください。

### Q: Stream Load で取り込んだデータの時刻オフセットが想定と異なるのはなぜですか？ {#q-the-time-offset-of-stream-load-ingested-data-does-not-match-expectations}

`timezone` ヘッダーの値がクラスターの `time_zone` と一致していません。`timezone` ヘッダーをクラスターの `time_zone` と一致させてください。

### Q: `NOW()` が返す時刻がローカル時刻と一致しないのはなぜですか？ {#q-the-time-returned-by-now-does-not-match-the-local-time}

クラスターの `time_zone` がローカルタイムゾーンと一致していません。`SET global time_zone = 'Asia/Shanghai'` で調整してください。

### Q: 名前付きタイムゾーンの夏時間の切り替えが今年のルールと一致しないのはなぜですか？ {#q-the-daylight-saving-time-transition-of-a-named-time-zone-does-not-match-the-current-year-rules}

BE が稼働するマシンの tzdata が古くなっています。パッケージマネージャーを使うか、IANA の tzdata を直接取得して更新し、その後 BE を再起動してください。

### Q: `America/Los_Angeles` を使用していますが、夏時間を適用しないようにするにはどうすればよいですか？ {#q-i-am-using-americalos_angeles-but-do-not-want-to-enable-daylight-saving-time}

名前付きタイムゾーンには夏時間のルールが含まれています。`-08:00` のような固定オフセット形式を使用してください。

## 関連資料 {#further-reading}

- タイムゾーン形式の一覧（[List of tz database time zones](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)）
- IANA タイムゾーンデータベース（[IANA Time Zone Database](https://www.iana.org/time-zones)）
- ICANN タイムゾーンデータベース（[The tz-announce Archives](https://mm.icann.org/pipermail/tz-announce/)）
