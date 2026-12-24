---
{
    "title": "VARIANT",
    "language": "ja",
    "description": "VARIANT は半構造化 JSON を格納します。書き込みと解析の規則、CAST、NULL のセマンティクス、ソート順、Schema Template、ALTER、プロパティ、インデックス、制限について説明します。"
}
---

## 概要 {#overview}

VARIANT 型は、オブジェクト、配列、文字列、数値、ブール値、`null` といった半構造化 JSON データを格納します。書き込み時に、Doris は JSON の各パスの型を推論し、出現頻度の高いパスを独立した列形式のサブカラムとして格納します。この処理をサブカラム化（Subcolumnization）と呼びます。サブカラム化されたパスをクエリすると、必要なサブカラムだけが読み取られます。

:::tip VARIANT を使う理由
ドキュメントの構造が時間とともに変化しても、クエリの対象が少数の頻繁に参照されるパスに集中する場合は、`VARIANT` が適しています。

- 頻繁に参照されるパスはサブカラム化の対象となり、列指向ストレージの性能、ファイルのプルーニング、ベクトル化実行の恩恵を受けられます。
- 主要なパスではパス単位のインデックスや全文検索を使用でき、Doris のスパースインデックスによるプルーニングも引き続き利用できます。
- ワイドカラム向けの最適化により、サブカラムが 10k 規模でも自動サブカラム化を実用的に利用できます。サブカラム化の対象パスが 10,000 に近づくとハードウェア要件が急激に高くなるため、通常は DOC モードから検討するほうが安全です。

デフォルトの動作、スパースカラム、DOC モード、Schema Template の選択に迷う場合は、まず [VARIANT ワークロードガイド](./variant-workload-guide.md)を参照してください。このページは、書き込みと解析、型の規則、CAST、NULL と比較のセマンティクス、ALTER、インデックス、制限、設定のリファレンスです。
:::

:::info バージョン
このページでは Doris 5.0.0 以降の VARIANT について説明します。Doris 4.x からの変更点のうち、既存の SQL に影響しやすいものは次のとおりです。

- `INSERT` は文字列を VARIANT 文字列として格納し、JSON としては解析しません。これは `INSERT INTO ... SELECT` で `s3()` や `hdfs()` などのテーブル関数からデータを取得する場合も同様です。`INSERT` で JSON テキストを書き込むには `PARSE_TO_VARIANT` を使用してください。Stream Load などのデータロードジョブは引き続き JSON を解析します。
- VARIANT 値全体に対して `GROUP BY`、`DISTINCT`、集合演算を使用できます。二つの VARIANT 値は `=`、`!=`、`<=>` で比較でき、結合キー、`ORDER BY` のキー、ウィンドウのキーにも使用できます。
- `VARIANT_TYPE` は `object` などの型名を一つ返します。パスから型へのマッピングは返しません。
- VARIANT 配列は整数のインデックスで参照でき、インデックスは 1 から始まります。

Doris 4.x については、このページの 4.x 版を参照してください。
:::

## クイックスタート {#quick-start}

```sql
CREATE TABLE events (
    id BIGINT,
    v  VARIANT
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

-- INSERT keeps a string literal as a VARIANT string, so parse JSON text explicitly.
INSERT INTO events VALUES
    (1, PARSE_TO_VARIANT('{"user": {"id": 42, "name": "alice"}, "tags": ["doris", "sql"], "score": 9.5}')),
    (2, PARSE_TO_VARIANT('{"user": {"id": 7, "name": "bob"}, "score": 3}'));

SELECT id,
       CAST(v['user']['name'] AS STRING) AS name,
       v['tags'][1] AS first_tag
FROM events
WHERE CAST(v['score'] AS DOUBLE) > 5;
```

```text
+------+-------+-----------+
| id   | name  | first_tag |
+------+-------+-----------+
|    1 | alice | doris     |
+------+-------+-----------+
```

- `v['user']['name']` と `v['tags'][1]` は `VARIANT` 値を返します。配列のインデックスは 1 から始まります。
- パスの値を比較や計算に使う前に、具体的な型に CAST してください。
- Stream Load などのデータロードジョブは、JSON テキストを自動的に解析します。[データの書き込み](#write-data)を参照してください。

## VARIANT 列の定義 {#define-a-variant-column}

```sql
column_name VARIANT
column_name VARIANT< field_definition [, field_definition ...] >
column_name VARIANT< properties('key' = 'value' [, ...]) >
column_name VARIANT< field_definition [, ...], properties('key' = 'value' [, ...]) >

field_definition:
    [MATCH_NAME | MATCH_NAME_GLOB] 'path_or_pattern' : data_type [COMMENT 'comment']
```

- `field_definition` のリストが [Schema Template](#schema-template) です。指定したパスの格納型を固定します。
- `properties(...)` で列単位のストレージプロパティを設定します。[列プロパティ](#column-properties)を参照してください。
- VARIANT 列には `NULL` または `NOT NULL` を指定できます。デフォルト値に指定できるのは `NULL` のみです。
- 最上位の VARIANT 列名には、バッククォートで囲んでもドット（`.`）を含めることはできません。たとえば、`` `v.x` VARIANT `` は無効です。この制限は `CREATE TABLE` と `ALTER TABLE` に適用されます。VARIANT 値内の JSON フィールド名にはドットを使用できます。

```sql
CREATE TABLE IF NOT EXISTS example_tbl (
    k BIGINT,
    v VARIANT<
        'id' : INT,             -- path id is stored as INT
        'message*' : STRING,    -- paths matching message* are stored as STRING
        'tags*' : ARRAY<TEXT>,  -- paths matching tags* are stored as ARRAY<TEXT>
        properties('variant_max_subcolumns_count' = '2048')
    > NULL
)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

テーブル内で VARIANT 列を使用できる箇所は次のとおりです。

| 用途 | 対応 | 備考 |
| --- | --- | --- |
| Duplicate Key、Unique Key、Aggregate Key テーブルの値列 | 対応 | Aggregate Key テーブルでは、集約タイプを `REPLACE` または `REPLACE_IF_NOT_NULL` にする必要があります。 |
| キー列、パーティション列、バケット列 | 非対応 | |
| テーブルスキーマ内で別の型（`ARRAY<VARIANT>`、`MAP`、`STRUCT`）にネスト | 非対応 | クエリ結果は `ARRAY<VARIANT>` にできます。たとえば、`COLLECT_LIST(v)` の結果が該当します。 |
| デフォルト値 | `NULL` のみ | `DEFAULT '{}'` など、NULL 以外のデフォルト値は指定できません。 |

## データの書き込み {#write-data}

`INSERT` と `CAST` は文字列を VARIANT 文字列のまま保持します。`PARSE_TO_VARIANT`、`TRY_PARSE_TO_VARIANT`、および Stream Load などのデータロードジョブは JSON テキストを解析します。データロードの例については、[VARIANT データのロード](../../../../data-operate/import/complex-types/variant.md)を参照してください。

### 解析エラー {#parse-errors}

[PARSE_TO_VARIANT](../../../sql-functions/scalar-functions/variant-functions/parse-to-variant.md) で解析エラーが発生すると、クエリは失敗します。[TRY_PARSE_TO_VARIANT](../../../sql-functions/scalar-functions/variant-functions/try-parse-to-variant.md) は、その行に対して SQL `NULL` を返します。Stream Load などのデータロードジョブは同じ JSON パーサーを使用し、解析エラーを `TRY_PARSE_TO_VARIANT` と同じように処理して、値を SQL `NULL` としてロードします。`NOT NULL` 列でこのような行がどう扱われるかについては、[VARIANT データのロード](../../../../data-operate/import/complex-types/variant.md)を参照してください。

| 入力 | `PARSE_TO_VARIANT` | `TRY_PARSE_TO_VARIANT` およびデータロードジョブ |
| --- | --- | --- |
| 有効な JSON | 解析結果 | 解析結果 |
| SQL `NULL` | SQL `NULL` | SQL `NULL` |
| 空の入力 `''`、または `'{"id":'` のような不正な形式の JSON | エラー | SQL `NULL` |
| `{"a": 1, "n": 100000000000000000000}` のように、パーサーの対応範囲外の数値を含む JSON | エラー | SQL `NULL` |
| 128 階層を超えるネスト | エラー | SQL `NULL` |
| 長さが `variant_max_json_key_length` バイト（BE 設定、デフォルトは 255）を超えるオブジェクトキー | エラー | SQL `NULL` |
| 同じオブジェクト内の重複キー | エラー | SQL `NULL` |
| 有効な UTF-8 ではない文字列 | エラー | SQL `NULL` |

:::info バージョン
これらの規則は Doris 4.2.0 以降で適用されます。4.2.x では、FE 設定 `enable_variant_v2` が `true` の場合に限り、すべての規則が適用されます。4.2.0 より前では、範囲外の数値を含む JSON など、有効な JSON ではないテキストは VARIANT 文字列のまま保持され、空文字列は空のオブジェクト `{}` になります。BE 設定 `variant_throw_exeception_on_invalid_json` と `variant_enable_duplicate_json_path_check` でこの動作を変更できましたが、両方の設定が 4.2.0 で削除されました。
:::

範囲外の整数を含むドキュメントの構造を維持するには、JSON を経由して変換します。`CAST(CAST(text AS JSON) AS VARIANT)` を使用してください。38 桁までの整数は精度を保った数値のままです。それより大きく `LARGEINT` の範囲内にある整数は文字列に、さらに大きな整数は `DOUBLE` になります。`PARSE_TO_VARIANT(CAST(text AS JSON))` は JSON テキストを再解析するため、この用途には使えません。

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{"id": 1}')) AS valid_json,    -- object
       TRY_PARSE_TO_VARIANT('{"id":') IS NULL     AS invalid_json,  -- 1
       VARIANT_TYPE(CAST('{"id": 1}' AS VARIANT))  AS string_cast;   -- string
```

### 格納時の値の正規化 {#what-storage-keeps}

値をテーブルに書き込むと正規化されます。テーブルから読み取った値は、書き込み前に計算した値と異なることがあります。

| 書き込み前 | テーブルから読み取った値 |
| --- | --- |
| `null` が JSON の値であるオブジェクトメンバー。例は `{"a": null, "b": 1}` | メンバーが削除され、`{"b":1}` になります。`v['a']` は SQL `NULL` を返します。 |
| 値が空のオブジェクト、空の配列、またはこの規則の適用によって空になるオブジェクトであるメンバー。例は `{"a": {}, "b": [], "c": {"d": null}}` | 削除され、`{}` になります。 |
| `null` だけを含む配列を値に持つオブジェクトメンバー。例は `{"p": [null, null], "q": 1}` | 削除されて `{"q":1}` になることがあります。 |
| `{"arr": [{"a": null}, {}, [], null]}` のような配列内の値 | そのまま保持されます。`v['arr'][1]['a']` は VARIANT の `null` です。 |
| ルートが JSON の `null` である値。例は `PARSE_TO_VARIANT('null')` | 空のオブジェクト `{}` になります。 |
| ルートが空の配列 `[]` または空のオブジェクト `{}` である値 | そのまま保持されます。 |
| `DATE` と `DATETIME` の値がルートにある場合（例は `CAST(date_col AS VARIANT)`）、または他の型の値も含むパスにある場合 | テキストとして格納されるため、読み取り結果は文字列になります。日付のみを保持するオブジェクト内のパスでは、型が維持されます。 |
| 同じパスにブール値と数値が混在 | 同じ書き込み内での値の順序やコンパクションによって、ブール値が `1` または `0` として読み取られることがあります。 |
| `{"a.b": 1}` のようなドットを含むキー | デフォルトでは、Doris はドットをパスの区切りとして扱います。読み取り結果は `{"a":{"b":1}}` となり、`v['a.b']` と `v['a']['b']` は両方とも `1` を返します。キー `a.b` と、キー `b` を内包する `a` の両方がドキュメントに存在すると、INSERT またはデータロードジョブ全体が失敗します。キーのドットを維持するには、テーブル作成時にテーブルプロパティ `"variant_escape_dots_in_keys" = "true"` を設定します。[ドットを含むキーの区別](#keep-dotted-keys-distinct)を参照してください。 |
| オブジェクトのキー | バイト順で返されます。 |

これらの規則は、同時に書き込まれる他の行や DOC モードの影響を受けます。格納後も `null` 値や空のコンテナが残ることを前提にしないでください。Schema Template で宣言されたパスの値は、宣言された型に変換されます。[Schema Template](#schema-template) を参照してください。

### ドットを含むキーの区別 {#keep-dotted-keys-distinct}

4.2.0 以降、テーブルプロパティ `variant_escape_dots_in_keys`（デフォルトは `false`）を使用すると、テーブル内のすべての VARIANT 列で、ドットを含むキーを一つのキーとして格納できます。ドットはネストされたパスの区切りとして扱われなくなります。これにより、キー `a.b` と、キー `b` を内包する `a` の両方を同じドキュメントに格納できます。

```sql
CREATE TABLE dotted_keys (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1", "variant_escape_dots_in_keys" = "true");

INSERT INTO dotted_keys VALUES (1, PARSE_TO_VARIANT('{"a.b": 1, "a": {"b": 2}}'));

SELECT v,                         -- {"a":{"b":2},"a.b":1}
       v['a.b']    AS dotted,     -- 1
       v['a']['b'] AS nested      -- 2
FROM dotted_keys;
```

- このプロパティを設定できるのは、`CREATE TABLE`、CTAS、または非同期マテリアライズドビューでのテーブル作成時のみです。`ALTER TABLE ... SET` や VARIANT 列の `properties(...)` では設定できません。
- CTAS でこのプロパティを指定しなかった場合、クエリが使用する OLAP テーブルで有効になっていれば、作成先でも有効になります。非同期マテリアライズドビューは、VARIANT 列を持つ OLAP ベーステーブルからこの値を継承します。それらのテーブル間で値が異なる場合や、明示した値がベーステーブルの値と異なる場合は、ビューを作成できません。
- このプロパティを有効にしたテーブルでは、VARIANT 列の NestedGroup（`variant_enable_nested_group`）を有効にできません。
- Schema Template のパス、インデックスの `field_pattern`、および `DESC` で `describe_extend_variant_column` を有効にしたときに表示されるパスには、キーの格納形式を使用します。この形式では `%` は `%25`、キー内のドットは `%2E` と表記されます。たとえば、パス `'a%2Eb'` はキー `a.b` に一致し、パス `'a.b'` は `b` が `a` の内側にある場合に一致します。
- 4.2.0 より前のバージョンでは、このようなテーブルを読み取れません。すべての FE ノードと BE ノードをアップグレードしてからテーブルを作成し、その後は以前のバージョンにダウングレードしないでください。
- 4.2.x では、FE 設定 `enable_variant_v2` と `enable_variant_escape_dots_in_keys` が両方とも `true` の場合にのみ、このプロパティを設定できます。`enable_variant_escape_dots_in_keys` が `true` の間は、`CREATE TABLE` と CTAS で VARIANT 列を持つテーブルを作成すると、ステートメントで `false` を指定しない限り、このプロパティが有効になります。

## 型推論と型の競合 {#type-inference-and-type-conflicts}

Schema Template がない場合、Doris は JSON の解析時に値ごとに型を推論します。`VARIANT_TYPE` はこの型を返します。

| JSON 値 | 型 |
| --- | --- |
| `BIGINT` の範囲内の整数 | `tinyint`、`smallint`、`int`、`bigint` のうち、値を格納できる最小の型 |
| `BIGINT` の上限を超え、18446744073709551615 以下の整数 | `decimal` |
| 小数部または指数部を持つ数値 | `double` |
| [-2^63, 2^64 - 1] の範囲外の整数、または `DOUBLE` の範囲外の数値 | 解析エラー（[解析エラー](#parse-errors)を参照） |
| 文字列 | `string` |
| `true`、`false` | `bool` |
| `null` | `null` |
| 配列、オブジェクト | `array`、`object` |

データを格納する際、各パスには一つの格納型が割り当てられます。

- 整数は `BIGINT` で格納され、値によっては `LARGEINT` が使われます。浮動小数点数は `DOUBLE`、十進数は `DECIMAL`、文字列は `STRING`、ブール値は `BOOLEAN`、スカラー値の配列は `ARRAY<T>` で格納されます。
- オブジェクトの配列、ネストされた配列、および整数と浮動小数点数、数値と文字列、スカラー値と配列など、値の型が混在するパスは `JSONB` で格納されます。`DESC` では `json` と表示されます。要素の型が競合する配列は `ARRAY<JSONB>` になります。

```sql
{"a" : 12345678}
{"a" : "HelloWorld"}
-- a is stored as JSONB
```

`JSONB` のパスではすべての値が保持されますが、型付きの格納ではなくなるため、そのパスにはインデックスや型に基づくプルーニングが適用されません。ブール値には例外があります。パスの最初の値がブール値で後続の値が数値の場合、パスが数値型で格納され、ブール値は `1` または `0` として読み取られることがあります。パスの型を固定する必要がある場合は、Schema Template で宣言してください。

`VARIANT_TYPE` は値ごとの型を返すため、`BIGINT` のパスから読み取った整数の型が `tinyint` になることもあります。各パスの格納型を確認するには、`SET describe_extend_variant_column = true;` を実行してから `DESC table_name;` を実行します。[サブカラムと型の確認](#inspect-subcolumns-and-types)を参照してください。

## パスへのアクセスと出力 {#access-paths-and-output}

- `v['key']` と `v['a']['b']` はオブジェクトのメンバーを読み取ります。`v['arr'][1]` は配列の要素を読み取ります。インデックスは 1 から始まり、`-1` は末尾の要素を指します。[ELEMENT_AT](../../../sql-functions/scalar-functions/variant-functions/element-at.md) でも同じ結果が得られます。
- 結果は `VARIANT` 値です。キーが存在しない場合、インデックスが `0` または範囲外の場合、配列に文字列キーを指定した場合、オブジェクトに整数インデックスを指定した場合、スカラー値にキーを指定した場合は、いずれも SQL `NULL` が返ります。
- 計算で得た値、または `variant_escape_dots_in_keys` が有効なテーブルでは、`v['a.b']` はキー `a.b` を読み取ります。`v['a']['b']` は `b` を `a` の内側から読み取ります。デフォルトの格納動作については、[格納時の値の正規化](#what-storage-keeps)を参照してください。
- パスを配列の各要素に一括で適用することはできません。`{"a": [{"b": 1}]}` に対して、`v['a']['b']` は `NULL` を返します。`v['a'][1]['b']` を使用してください。

```sql
SELECT v['user']['id']      AS id,       -- 42
       v['tags'][-1]        AS last_tag, -- sql
       v['user']['missing'] AS missing   -- NULL
FROM events
WHERE id = 1;
```

一般的には、クエリで必要な型にパスの値を CAST します。

```sql
SELECT * FROM tbl WHERE ARRAY_CONTAINS(CAST(v['tags'] AS ARRAY<TEXT>), 'Doris');
SELECT * FROM tbl WHERE CAST(v['date'] AS DATE) = '2021-01-02';
SELECT * FROM tbl WHERE v['bool'];                -- implicit CAST to BOOLEAN
SELECT * FROM tbl WHERE v['str'] MATCH 'Doris';   -- uses an inverted index on the path
```

VARIANT 値全体を読み取ると、JSON テキストが返されます。オブジェクトのキーはバイト順に並び、空白は出力されないため、入力とバイト単位で一致するとは限りません。ルートが文字列の場合、引用符は付きません。

```sql
CREATE TABLE variant_tbl (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO variant_tbl VALUES (1, PARSE_TO_VARIANT('{ "b": 2, "a": 1, "c": { "y": 20, "x": 10 } }'));

SELECT v FROM variant_tbl WHERE k = 1;
-- {"a":1,"b":2,"c":{"x":10,"y":20}}
```

## CAST {#cast}

### VARIANT への CAST {#cast-to-variant}

| 変換元の型 | 結果 |
| --- | --- |
| `CHAR`、`VARCHAR`、`STRING` | VARIANT 文字列。JSON テキストは解析されません。文字列は有効な UTF-8 である必要があり、無効な場合は CAST が失敗します。 |
| `BOOLEAN` | ブール値。 |
| `TINYINT`、`SMALLINT`、`INT`、`BIGINT` | 整数。 |
| `LARGEINT` | 十進数。絶対値が 10^38 - 1 を超える値は文字列になります。 |
| `FLOAT`、`DOUBLE` | 浮動小数点数。 |
| `DECIMALV2`、および `DECIMAL(p, s)` のうち `p <= 38` を満たすもの | 十進数。 |
| `DATE`、`DATETIME(p)`、`TIMESTAMP_NS` | 日付またはタイムゾーンなしのタイムスタンプ。 |
| `IPV4`、`IPV6` | 値のテキスト表現を格納した文字列。 |
| `JSON` / `JSONB` | 同じ構造が保持されます。`DECIMAL256` の数値など VARIANT に格納できない値がある場合や、オブジェクト内に重複するキーがある場合は、CAST が失敗します。 |
| `ARRAY<T>` | 各要素が変換された配列。`T` は `VARIANT` またはこの表に記載されている型である必要があります。 |
| `MAP`、`STRUCT`、`TIME`、`TIMESTAMPTZ`、`VARBINARY`、その他の型 | 非対応。ステートメントは失敗します。 |

変換元の値は、変換元の型としても有効である必要があります。無効な値は拒否されます。CAST で文字列が解析されることはありません。`CAST('{"id": 1}' AS VARIANT)` の結果は文字列 `{"id": 1}` です。JSON テキストの解析には `PARSE_TO_VARIANT` を使用してください。

### VARIANT からの CAST {#cast-from-variant}

| 変換先の型 | 結果 |
| --- | --- |
| `BOOLEAN` | ブール値はそのままです。数値はゼロ以外なら `true` になります。文字列は `CAST(string AS BOOLEAN)` と同じ方法で変換されます。 |
| `TINYINT`、`SMALLINT`、`INT`、`BIGINT`、`LARGEINT` | 整数。十進数や浮動小数点数の小数部は切り捨てられます（`1.5` は `1` になります）。ブール値は `1` または `0` になります。`"123"` のような数値を表す文字列も変換されます。 |
| `FLOAT`、`DOUBLE`、`DECIMAL(p, s)` | 数値と数値を表す文字列を変換できます。`DECIMAL` ではスケール `s` に丸めます。`FLOAT` に収まらない大きな値は `Infinity` になります。 |
| `DATE`、`DATETIME(p)`、`TIMESTAMP_NS` | 日付と時刻の値、日付または時刻の形式の文字列、および `20240102` のような数値を変換できます。 |
| `TIMESTAMPTZ(p)` | 日付と時刻の値、および日付または時刻の形式の文字列を変換できます。 |
| `IPV4`、`IPV6` | IP アドレス形式の文字列を変換できます。 |
| `CHAR`、`VARCHAR`、`STRING` | ルートが文字列の場合は、引用符を付けずにそのまま返します。オブジェクトや配列は JSON テキストで返します。その他のスカラー値は同じ SQL 型と同じ書式になります。ルートのブール値は `1` または `0` になり、`DATETIME` 値の小数秒は六桁、`TIMESTAMP_NS` 値の小数秒は九桁になります。VARIANT の `null` は文字列 `null` になります。 |
| `JSON` / `JSONB` | 同じ構造が保持されます。日付やタイムスタンプなど、対応する JSON 型がない値は JSON 文字列になります。タイムゾーン付きタイムスタンプは、セッションのタイムゾーンで書式化されます。 |
| `ARRAY<T>` | 要素ごとに変換された配列。変換できない要素は `NULL` になります。`"[1, 2]"` のように JSON 配列を含む文字列も変換されます。それ以外の値では `NULL` を返します。 |
| `MAP`、`STRUCT`、`TIME`、その他の型 | 非対応。ステートメントは失敗します。 |

変換先の型に変換できない値に対しては、SQL `NULL` を返します。`enable_strict_cast` が有効な場合も同様です。ただし、数値から `TIMESTAMPTZ`、`IPV4`、`IPV6` への変換や、日付またはタイムスタンプから `BOOLEAN` への変換など、型の組み合わせ自体がサポートされていない場合は、ステートメントが失敗します。

```sql
SELECT CAST(PARSE_TO_VARIANT('"123"') AS INT)      AS from_string,   -- 123
       CAST(PARSE_TO_VARIANT('"abc"') AS INT)      AS not_a_number,  -- NULL
       CAST(PARSE_TO_VARIANT('1.5') AS INT)        AS truncated,     -- 1
       CAST(PARSE_TO_VARIANT('300') AS TINYINT)    AS overflow,      -- NULL
       CAST(PARSE_TO_VARIANT('{"a": 1}') AS INT)   AS from_object,   -- NULL
       CAST(PARSE_TO_VARIANT('[1, "2", null, "x"]') AS ARRAY<INT>) AS arr;  -- [1, 2, null, null]

SELECT CAST(PARSE_TO_VARIANT('true') AS STRING)        AS bool_root,     -- 1
       CAST(PARSE_TO_VARIANT('{"b": true}') AS STRING) AS object_text,   -- {"b":true}
       CAST(PARSE_TO_VARIANT('"abc"') AS STRING)       AS string_root,   -- abc
       CAST(PARSE_TO_VARIANT('null') AS STRING)        AS variant_null;  -- null
```

### 十進数と日付・時刻の値 {#decimal-and-datetime-values}

これらの型を VARIANT に変換すると、次のようになります。

| Doris の型 | 動作 |
| --- | --- |
| 従来の `DECIMALV2` | 最大 27 の精度と最大 9 のスケールがそのまま保持されます。 |
| `DECIMAL(p, s)` | `1 <= p <= 38` と `0 <= s <= p` の範囲では、精度とスケールがそのまま保持されます。精度が 38 を超える十進数には対応していません。 |
| `DATE` | 時刻やタイムゾーンを持たない暦日です。 |
| `DATETIME(p)` | `0 <= p <= 6` で、タイムゾーンの調整は行われません。 |
| `TIMESTAMP_NS` | ナノ秒精度で、タイムゾーンの調整は行われません。値は TIMESTAMP_NS の範囲内である必要があります。 |
| `TIMESTAMPTZ(p)` | CAST でも Schema Template のパスでも使用できません。 |
| `TIME` | 非対応です。 |

## NULL のセマンティクス {#null-semantics}

VARIANT には二種類の null があります。

- **SQL `NULL`** は、値が存在しないことを表します。列の値が `NULL` の場合、`v['no_such_key']` のようにパスが存在しない場合、または CAST に失敗した場合に返されます。
- **VARIANT の `null`** は JSON リテラル `null` を表す値です。たとえば、`PARSE_TO_VARIANT('null')` の結果や配列要素の `null` が該当します。この値に対して `VARIANT_TYPE` は `null` を返します。

| 操作 | SQL `NULL` | VARIANT の `null` |
| --- | --- | --- |
| `v IS NULL` | `true` | `false` |
| `COALESCE(v, x)`、`IFNULL(v, x)` で VARIANT 値の `x` を指定 | `x` を返す | VARIANT の `null` を返す |
| `COUNT(v)` | カウントしない | カウントする |
| `GROUP BY v`、`DISTINCT` | すべての SQL `NULL` 値が一つのグループになる | すべての VARIANT の `null` 値が別のグループになる |
| `v = x`、等価結合 | 一致しない | 別の VARIANT の `null` と一致する |
| `ORDER BY v` | `NULLS FIRST` または `NULLS LAST` に従って配置される | 昇順では、NULL 以外の他のすべての値より前に配置される |
| `CAST(v AS STRING)` | SQL `NULL` | 文字列 `null` |

格納時に、配列の外にあるオブジェクトの `null` メンバーは削除されます。そのため、読み取り結果は SQL `NULL` になります。また、ルートの `null` は `{}` として読み取られます（[格納時の値の正規化](#what-storage-keeps)を参照）。したがって、格納済みのデータに対して `v['a'] IS NULL` を使っても、メンバーが存在しない場合と、メンバーの値が `null` だった場合は区別できません。

### 空のオブジェクトと空文字列 {#empty-objects-and-empty-strings}

空のオブジェクトを `PARSE_TO_VARIANT('{}')` で書き込むと、`CAST(v AS STRING)` は二文字の文字列 `'{}'` を返します。SQL 文字列リテラル `'{}'` として書き込んだ値でも同じ結果になります。`VARIANT_TYPE(v)` を使うと、`object` と `string` を区別できます。`INSERT` で SQL 文字列 `''` を書き込むと、長さが 0 の空の VARIANT 文字列が格納されます。SQL `NULL` は `NULL` のままです。

空文字列は有効な JSON ではないため、解析時の扱いが異なります。`PARSE_TO_VARIANT('')` はエラーになり、`TRY_PARSE_TO_VARIANT('')` は SQL `NULL` を返します。データロードジョブは空のフィールドを SQL `NULL` としてロードします。空文字列の値を解析するには `PARSE_TO_VARIANT('""')` を使用してください。

```sql
CREATE TABLE variant_empty (k INT, v VARIANT)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO variant_empty VALUES
    (1, PARSE_TO_VARIANT('{}')),
    (2, '{}'),
    (3, ''),
    (4, NULL);

SELECT k, CAST(v AS STRING) AS text, LENGTH(CAST(v AS STRING)) AS len, VARIANT_TYPE(v) AS type
FROM variant_empty
ORDER BY k;
```

```text
+------+------+------+--------+
| k    | text | len  | type   |
+------+------+------+--------+
|    1 | {}   |    2 | object |
|    2 | {}   |    2 | string |
|    3 |      |    0 | string |
|    4 | NULL | NULL | NULL   |
+------+------+------+--------+
```

## 比較、グループ化、ソート順 {#comparison-grouping-and-ordering}

VARIANT 値は、テキスト表現や物理エンコーディングにかかわらず、論理値に基づいて比較されます。等価比較、ハッシュ化（`GROUP BY`、`DISTINCT`、結合）、ソート（`ORDER BY`、ウィンドウのキー）には同じ規則が適用されます。そのため、等しい値は常に同じグループに入り、ソート時にも同順位になります。

### サポートされる操作 {#supported-operations}

| VARIANT 値に対する操作 | 対応 | 備考 |
| --- | --- | --- |
| `=`、`!=`、`<=>` による二つの VARIANT 値の比較、または `NULL` リテラルとの比較 | 対応 | `v['a'] = w['a']` のようなサブパスの比較にも対応します。 |
| 等価結合、セミ結合とアンチ結合、`IN` と `NOT IN` のサブクエリ | 対応 | VARIANT の結合キーにはランタイムフィルターが生成されません。 |
| `GROUP BY`、`DISTINCT`、`COUNT(DISTINCT ...)`、`UNION`、`INTERSECT`、`EXCEPT` | 対応 | |
| `ORDER BY`、`ORDER BY ... LIMIT` | 対応 | |
| ウィンドウの `PARTITION BY` と `ORDER BY` | 対応 | |
| `COUNT(v)`、`COLLECT_LIST(v)`、`ARRAY_AGG(v)` | 対応 | |
| `IF`、`CASE`、`IFNULL`、`COALESCE` | 対応 | VARIANT と別の型が混在すると、VARIANT 値は相手の型に変換されます。相手が整数の場合は `DECIMAL(38, 9)` に変換されます。変換できない値は `NULL` になります。 |
| `CAST(v AS ARRAY<VARIANT>)`、`EXPLODE_VARIANT_ARRAY`、および `EXPLODE` と `EXPLODE_OUTER` の `ARRAY<VARIANT>` への適用 | 対応 | |
| VARIANT 値同士での `<`、`<=`、`>`、`>=`、`BETWEEN` | 非対応 | 先に具体的な型に CAST してください。 |
| `v = 1` のような、VARIANT 値全体と VARIANT 以外の値の比較 | 非対応 | サブパスの値は暗黙的に変換されるため、`v['a'] = 1` は使用できます。 |
| `IN` リストに VARIANT 値を含む場合。例は `v IN (PARSE_TO_VARIANT('1'))` | 非対応 | `v IN ('a', 'b')` のように、リストに VARIANT 以外の値を指定すれば、暗黙の変換により使用できます。 |
| `MIN`、`MAX` | 非対応 | 先にサブパスの値を CAST してください。 |
| `ARRAY(...)`、`MAP(...)`、`NAMED_STRUCT(...)` に VARIANT の引数を指定 | 非対応 | |

### 等価性 {#equality}

- **数値。** 整数、小数部がゼロの十進数、値が整数の浮動小数点数は、同じ数を表す場合に等しくなります。`1`、`1.0`、`1.00` は一つの値として扱われます。十進数の末尾のゼロは比較に影響せず、`-0.0` と `0` は等しくなります。小数部のある十進数と浮動小数点数は等しくなりません。`DECIMAL 1.5` と `DOUBLE 1.5` は異なる値です。小数部のある JSON 数値は `DOUBLE` として解析されます。十進数になるのは、CAST の結果、Schema Template のパスに格納される値、または `BIGINT` に収まらない大きな整数です。
- **種類の異なる値は等しくなりません。** 数値 `1`、文字列 `"1"`、`true` は、互いに異なる三つの値です。`DATE` の値は文字列 `"2024-01-01"` と等しくなりません。タイムゾーンなしのタイムスタンプとタイムゾーン付きのタイムスタンプも等しくなりません。
- **文字列**は、バイト列が一致する場合にだけ等しくなります。比較では大文字と小文字を区別します。
- **オブジェクト**は、キーの集合が同じで、対応する値が等しい場合に等しくなります。キーの順序は比較に影響しません。
- **配列**は、長さが同じで、同じ順序にある要素が等しい場合に等しくなります。
- VARIANT の `null` は、別の VARIANT の `null` と等しくなります。SQL `NULL` は SQL の規則に従います。

```sql
SELECT PARSE_TO_VARIANT('1') = PARSE_TO_VARIANT('1.0')                             AS int_double,  -- 1
       PARSE_TO_VARIANT('1.5') = CAST(CAST(1.5 AS DECIMAL(10, 2)) AS VARIANT)       AS dbl_dec,     -- 0
       PARSE_TO_VARIANT('1') = PARSE_TO_VARIANT('"1"')                             AS num_str,     -- 0
       PARSE_TO_VARIANT('{"a": 1, "b": 2}') = PARSE_TO_VARIANT('{"b": 2, "a": 1}') AS obj,         -- 1
       PARSE_TO_VARIANT('[1, 2]') = PARSE_TO_VARIANT('[2, 1]')                     AS arr;         -- 0
```

### ソート順 {#ordering}

VARIANT 値に対する `ORDER BY` では、一つの全順序が使われます。まず、値の種類に基づいて順序が決まります。

```text
null < boolean < number < string < binary < date < timestamp with time zone
     < timestamp without time zone < time < UUID < object < array
```

バイナリ、時刻、UUID の値は、Doris での JSON 解析や CAST では生成されません。このような値は、VARIANT 列を持つ Parquet ファイルなど、他のシステムが書き込んだ VARIANT データからのみ取得できます。

同じ種類の値は、次の規則で並びます。

- **ブール値。** `false` が `true` より先になります。
- **数値。** 整数（`INT`、`BIGINT` など）、十進数（`DECIMAL`）、浮動小数点数（`FLOAT`、`DOUBLE`）は数値順に並びます。`INT 1`、`FLOAT/DOUBLE 1.0`、`DECIMAL 1.00` は等しく、ソート時は同順位になります。十進数の末尾のゼロは順序に影響しません。整数ではない同じ数を表す場合は、十進数が先になります。`DECIMAL 1.5` は `FLOAT/DOUBLE 1.5` より先になり、VARIANT 値としては等しくありません。浮動小数点数の精度が順序に影響する場合もあります。`DOUBLE 0.1` は `DECIMAL 0.1` よりわずかに大きい値です。負の無限大が先頭に来て、末尾には正の無限大、NaN の順に並びます。
- **文字列。** UTF-8 のバイト順で並びます。大文字は小文字より先になり、`"10"` は `"9"` より先になります。
- **日付とタイムスタンプ。** 時系列順に並びます。すべての日付は、どのタイムスタンプよりも先になります。
- **オブジェクト。** キー順にエントリを比較します。まず最小のキー同士、次にその値同士を比較し、その後に次のキーに進みます。一方のエントリ列がもう一方の先頭部分と一致する場合は、短いほうが先になります。したがって、`{"a":1}` < `{"a":1,"b":2}` < `{"b":0}` です。
- **配列。** 要素ごとに比較します。一方の配列がもう一方の先頭部分と一致する場合は、短いほうが先になります。したがって、`[]` < `[null]` < `[1]` < `[1,2]` です。

SQL `NULL` の位置は `NULLS FIRST` または `NULLS LAST` で決まります。

```sql
SELECT v, VARIANT_TYPE(v) AS type
FROM (
    SELECT PARSE_TO_VARIANT('[1, 2]') AS v UNION ALL
    SELECT PARSE_TO_VARIANT('{"a": 1}')    UNION ALL
    SELECT PARSE_TO_VARIANT('"9"')         UNION ALL
    SELECT PARSE_TO_VARIANT('"10"')        UNION ALL
    SELECT PARSE_TO_VARIANT('10')          UNION ALL
    SELECT PARSE_TO_VARIANT('9.5')         UNION ALL
    SELECT PARSE_TO_VARIANT('true')        UNION ALL
    SELECT PARSE_TO_VARIANT('null')        UNION ALL
    SELECT NULL
) t
ORDER BY v;
```

```text
+---------+---------+
| v       | type    |
+---------+---------+
| NULL    | NULL    |
| null    | null    |
| true    | bool    |
| 9.5     | double  |
| 10      | tinyint |
| 10      | string  |
| 9       | string  |
| {"a":1} | object  |
| [1,2]   | array   |
+---------+---------+
```

### 具体型での比較と VARIANT での比較 {#typed-comparison-and-variant-comparison}

VARIANT の比較規則と具体的な型の比較規則のどちらが適用されるかは、オペランドによって決まります。パス `a` の値が `1`、`1.0`、`"1"` の場合を考えます。

| 式 | 比較時の型 | 結果 |
| --- | --- | --- |
| `v['a'] = 1` | `DECIMAL(38, 9)`。`v['a']` は暗黙的に CAST される | 三つの値がすべて一致する |
| `v['a'] = CAST(1 AS VARIANT)`、`v['a'] = w['a']` | VARIANT | `1` と `1.0` は一致し、`"1"` は一致しない |
| `GROUP BY v['a']` | VARIANT | `1` と `1.0` が同じグループになり、`"1"` は別のグループになる |
| `GROUP BY CAST(v['a'] AS STRING)` | `STRING` | グループは一つで、値は `1` |
| `ORDER BY v['a']` | VARIANT | 先に数値、後に文字列が並ぶ |
| `ORDER BY CAST(v['a'] AS INT)` | `INT` | 数値順に並び、変換できない値は `NULL` になる |

### 補足 {#notes}

- **処理コスト。** VARIANT キーのハッシュ化と比較には論理値が使われます。44 百万行のベンチマークでは、VARIANT キーに対する `GROUP BY`、ソート、結合にかかる時間は、`CAST(v['path'] AS <type>)` に対する同じ操作の 1.2 倍から 3.7 倍でした。パスの型が一つに決まっている場合は CAST してください。
- **結果は格納済みの値に基づきます。** [格納時の値の正規化](#what-storage-keeps)に記載した処理は、比較の前に行われます。元の値が `null` のメンバーは存在しなくなり、ルートが `DATE` の値は文字列として比較されます。同じパスに数値とブール値が混在すると、ブール値が `1` または `0` として読み取られることがあります。型を維持する必要があるパスは、Schema Template で宣言してください。
- **型が混在する場合は、値の種類で順序が決まります。** 同じパスに数値と数値を表す文字列の両方がある場合、`ORDER BY v['a']` ではすべての数値が文字列より先に並び、文字列はバイト順になります。数値順または辞書順にそろえるには、一つの型に CAST してください。
- **同じ表示でも別の値であることがあります。** `GROUP BY` の結果では、数値 `1` と文字列 `"1"` は同じように表示されますが、二つのグループに分かれます。違いを確認するには `VARIANT_TYPE` を使用してください。
- 値の種類をまたいだ順序は、結果が決定的になるように Doris が定義しています。この順序は JSON 標準の一部ではなく、他のシステムとは異なる場合があります。
- VARIANT 値の内部ハッシュは実装の詳細です。ユーザーが利用できる安定したチェックサムとしては使用できません。

## Schema Template {#schema-template}

Schema Template では、指定したパスの格納型を宣言します。型を固定する必要があるパスや、パス専用のインデックスが必要な主要パスだけを宣言してください。ドキュメントの残りのパスは動的に扱われます。

```sql
CREATE TABLE test_var_schema (
    id BIGINT NOT NULL,
    v1 VARIANT<
        'large_int_val': LARGEINT,
        'string_val': STRING,
        'decimal_val': DECIMAL(38, 9),
        'datetime_val': DATETIME,
        'ip_val': IPV4
    > NULL
)
PROPERTIES ("replication_num" = "1");
```

テンプレートのフィールドには、次の型を使用できます。

- 数値型。`TINYINT`、`SMALLINT`、`INT`、`BIGINT`、`LARGEINT`、`FLOAT`、`DOUBLE`、および `DECIMAL(p, s)` のうち `p <= 38` を満たすもの
- `STRING`（または `TEXT`）
- `BOOLEAN`
- `DATE`、`DATETIME(p)`、`TIMESTAMP_NS`
- `IPV4`、`IPV6`
- `ARRAY<T>`。`T` は上記の型のいずれかで、一次元配列のみ使用可能

### テンプレートのパスへの書き込み {#writing-to-template-paths}

宣言済みのパスでは、各値が非厳格モードの CAST 規則に従って宣言型に変換されます。変換できない値は `NULL` として格納されるため、読み取り時にはそのパスが存在しなくなります。行の残りの部分は書き込まれます。この変換によって値が変わる場合があります。

```sql
CREATE TABLE tpl_demo (
    k INT,
    v VARIANT<'id': INT, 'price': DECIMAL(10, 2), 'ts': DATETIME(3)>
)
DUPLICATE KEY(k)
DISTRIBUTED BY HASH(k) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO tpl_demo VALUES
    (1, PARSE_TO_VARIANT('{"id": "123", "price": 9.999, "ts": "2024-01-01 10:00:00.123456"}')),
    (2, PARSE_TO_VARIANT('{"id": "abc", "price": "x", "ts": "not a time"}')),
    (3, PARSE_TO_VARIANT('{"id": 1.7}'));

SELECT k, v FROM tpl_demo ORDER BY k;
```

```text
+------+------------------------------------------------------------+
| k    | v                                                          |
+------+------------------------------------------------------------+
|    1 | {"id":123,"price":10.00,"ts":"2024-01-01 10:00:00.123000"} |
|    2 | {}                                                         |
|    3 | {"id":1}                                                   |
+------+------------------------------------------------------------+
```

- `"123"` は `123` になり、`1.7` の小数部は切り捨てられて `1` になり、`9.999` は `10.00` に丸められます。タイムスタンプは宣言された精度（ミリ秒）を維持しますが、テキスト表現の小数秒は常に六桁です。
- `"abc"`、`"x"`、`"not a time"` は変換できないため、破棄されます。
- 小数部のある JSON 数値は、変換前に `DOUBLE` として解析されるため、`DECIMAL` のパスでは精度が失われる場合があります。すべての桁を保持するには、値を JSON 文字列として書き込んでください（[よくある質問](#faq)を参照）。
- 日付と IP アドレスの値は JSON 文字列にする必要があります。`{"date": 2020-01-01}` と `{"ip": 127.0.0.1}` は有効な JSON ではありません。`{"date": "2020-01-01"}` と `{"ip": "127.0.0.1"}` のように書き込んでください。

:::caution
値は、その JSON 型から宣言型への変換がサポートされている場合にのみ変換されます。`IPV4` または `IPV6` のパスに JSON 数値があると、書き込み全体が失敗します。一回の書き込みで `DATE`、`DATETIME`、`IPV4`、`IPV6` のいずれかのパスに JSON 文字列と数値が混在すると、そのパスの有効な値まで破棄される場合があります。このようなパスには値を JSON 文字列として書き込んでください。
:::

### テンプレートのパスの読み取り {#reading-template-paths}

`v['path']` は、宣言済みのパスでも `VARIANT` 型のままです。Doris は宣言型への CAST を自動では行いません。宣言型が必要な場合は明示的に CAST してください。フィルターでも宣言型に CAST すると、クエリでそのパスのゾーンマップやインデックスを使用できます。

```sql
SELECT CAST(v['ts'] AS DATETIME(3)) AS ts,       -- 2024-01-01 10:00:00.123
       CAST(v['ts'] AS STRING)      AS ts_text,  -- 2024-01-01 10:00:00.123000
       VARIANT_TYPE(v['price'])     AS type      -- decimal
FROM tpl_demo
WHERE CAST(v['id'] AS INT) = 123;
```

Schema Template が決めるのは値の格納方法だけです。同じ JSON をクエリ内で計算した場合、解析時の型が維持されます。

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{"price": 9.999}')['price']);  -- double
```

### パターンマッチング {#pattern-matching}

フィールド名は、デフォルトでは glob パターン（`MATCH_NAME_GLOB`）です。`*` は、ネストされたキーの間の `.` を含む任意の文字列に一致し、`?` は任意の一文字に一致します。たとえば、`'m*'` は `m1` にも `m2.x` にも一致します。パスが複数のフィールドに一致する場合は、定義順で最初のフィールドが使われます。

```sql
CREATE TABLE test_var_pattern (
    id BIGINT NOT NULL,
    v1 VARIANT<
        'enumString*' : STRING,
        'enum*' : ARRAY<TEXT>,
        'ip*' : IPV6
    > NULL
)
PROPERTIES ("replication_num" = "1");

-- enumString1 matches both enumString* and enum*; the first one (STRING) is used.
```

`*` を含む名前にリテラルとして一致させるには、`MATCH_NAME` を使用します。

```sql
v1 VARIANT<
    MATCH_NAME 'enumString*' : STRING
> NULL
```

一致したパスは常にサブカラム化され、`variant_max_subcolumns_count` の上限にはカウントされません。多数のパスに一致するパターンは避けてください。

列の作成後は Schema Template を変更できません。[ALTER TABLE](#alter-table) を参照してください。

## ALTER TABLE {#alter-table}

`ADD COLUMN`（一括追加を含む）、`MODIFY COLUMN`、`RENAME COLUMN` でも、最上位の VARIANT 列名にドットは使用できません。たとえば、次のステートメントは拒否されます。

```sql
ALTER TABLE example_tbl ADD COLUMN `v.x` VARIANT;
-- ERROR: Cannot use `VARIANT` type column named with a `.` character: v.x
```

`ALTER TABLE` では、以下の操作がサポートされています。

- `ADD COLUMN` による NULL 許容の VARIANT 列の追加。Schema Template とプロパティは任意です。
- `DROP COLUMN`、`RENAME COLUMN`、`MODIFY COLUMN ... COMMENT '...'`。
- `ADD INDEX` と `DROP INDEX`。`field_pattern` を指定するインデックスは `CREATE TABLE` でのみ定義できます。
- Schema Template のない列では、`NOT NULL` から `NULL` への変更と、`variant_doc_materialization_min_rows` の変更。バージョン 4.2 より前に DOC モードなしで `variant_max_subcolumns_count = 0` を指定して作成した列では、`0` のままにする必要があります。`MODIFY COLUMN` には列定義全体を指定します。省略したプロパティにはデフォルト値が適用されるため（[列プロパティ](#column-properties)を参照）、デフォルトと異なる値を持つプロパティはすべて再指定してください。

以下の操作はサポートされていません。

- `ADD COLUMN ... VARIANT NOT NULL`。`NOT NULL` の列を `ALTER` で追加するにはデフォルト値が必要ですが、VARIANT で指定できるのは `DEFAULT NULL` のみです。`NOT NULL` の VARIANT 列は `CREATE TABLE` で定義してください。
- 既存の列への Schema Template の追加。Schema Template を持つ列に対して `MODIFY COLUMN` で変更できるのはコメントのみです。同じテンプレートを再指定する場合も含め、それ以外の変更は失敗します。
- `variant_doc_materialization_min_rows` 以外のプロパティの変更、`NULL` から `NOT NULL` への変更、および VARIANT と他の型との相互変換。
- VARIANT 列での `BUILD INDEX`。

これらの変更が必要な場合は、新しい定義でテーブルを作成し、`INSERT INTO ... SELECT` でデータをコピーしてください。コピー元が `STRING` 列の場合は、`PARSE_TO_VARIANT` に渡してください。

```sql
ALTER TABLE t ADD COLUMN v2 VARIANT NOT NULL;
-- ERROR: Field 'v2' doesn't have a default value

-- v is a VARIANT column without a Schema Template.
ALTER TABLE t MODIFY COLUMN v VARIANT<'id': INT>;
-- ERROR: Can not change variant schema templates
```

## 列プロパティ {#column-properties}

列プロパティは、VARIANT 型の定義内にある `properties(...)` で設定します。

```sql
CREATE TABLE example_table (
  id INT,
  data_variant VARIANT<
      'path_1' : INT,
      'path_2' : STRING,
      properties(
          'variant_max_subcolumns_count' = '2048',
          'variant_doc_hash_shard_count' = '64'
      )
  >
);
```

| プロパティ | デフォルト | ALTER | 説明 |
| --- | --- | --- | --- |
| `variant_max_subcolumns_count` | `2048` | 不可 | 一つのデータファイル内でサブカラム化する動的パスの最大数です。null 以外の値が多いパスが優先され、残りのパスはスパースカラムに格納されます。`0` を指定すると、動的パスはサブカラム化されず、すべてスパースカラムに格納されます。バージョン 4.2 より前に作成された列では、`0` は引き続き上限なしを意味します。[スパースカラム](#sparse-columns)を参照してください。範囲は 0 から 100000 で、10000 以下を推奨します。ほとんどのワークロードではデフォルト値で十分です。大幅に多くのサブカラムが必要なワークロードには、[DOC モード](./variant-workload-guide.md#doc-mode-template)を推奨します。 |
| `variant_enable_typed_paths_to_sparse` | `false` | 不可 | 4.2.1 以降は非推奨となり、無視されます。値が `true` または `false` であることのみ検証されます。これは、4.2.1 より前の `SHOW CREATE TABLE` の出力や、保存済みのビューの SQL を引き続き解析できるようにするためです。`variant_sparse_hash_shard_count` も同様に無視されるため、シャード数を維持するには `variant_doc_hash_shard_count` に名前を変更してください。4.2.1 以降に作成された列では、Schema Template のパスは常にサブカラム化され、`variant_max_subcolumns_count` の上限にはカウントされません。バージョン 4.2.1 より前にこのプロパティを `true` に設定した列では、従来の動作が維持されます。そのようなパスは上限にカウントされ、スパースカラムに格納されることがあります。 |
| `variant_doc_hash_shard_count` | `1` | 不可 | スパースなパスをハッシュで分散する先の物理スパースカラム数です。DOC モードでは、ドキュメントを何列に分割して格納するかを指定します。範囲は 0 から 1024 です。`0` は `1` として扱われます。バージョン 4.2 より前では、DOC モードでのみ適用されました。 |
| `variant_max_sparse_column_statistics_size` | `10000` | 不可 | 一つのデータファイルで統計情報を記録するスパースなパスの最大数です。上限を超えて統計情報が記録されなかったパスをクエリすると、スパースカラムの読み取りを省略できません。範囲は 1 から 50000 です。 |
| `variant_enable_doc_mode` | `false` | 不可 | ドキュメント全体も格納する DOC モードを有効にします。`variant_max_subcolumns_count`、`variant_doc_materialization_min_rows`、`variant_doc_hash_shard_count` とは併用できますが、`variant_max_sparse_column_statistics_size` とは併用できません。 |
| `variant_doc_materialization_min_rows` | `0` | Schema Template がない場合のみ可 | 行数がこの値に満たないデータファイルではサブカラム化をスキップし、動的パスをスパースカラムに格納します。DOC モードではドキュメントだけを格納します。コンパクションでしきい値に達するデータファイルが書き込まれると、サブカラム化が行われます。`0` を指定すると書き込み時にサブカラム化が行われます。範囲は 0 から 1000000000 です。バージョン 4.2 より前では、DOC モードでのみ適用されました。 |

**ALTER** 列は、`ALTER TABLE ... MODIFY COLUMN` でプロパティを変更できるかどうかを示します。[ALTER TABLE](#alter-table) を参照してください。スパースカラムや DOC モードのプロパティの使い方については、[ワイドカラム](#wide-columns)を参照してください。

### BE 設定 {#be-configuration}

| 設定 | デフォルト | 説明 |
| --- | --- | --- |
| `variant_max_json_key_length` | `255` | `PARSE_TO_VARIANT`、`TRY_PARSE_TO_VARIANT`、またはデータロードジョブで解析する JSON オブジェクトキーの最大バイト長です。これを超えるキーは解析エラーになります。範囲は 1 から 65535 です。 |

この設定は実行時に変更できます。解析エラーの処理については、[解析エラー](#parse-errors)を参照してください。

## VARIANT のインデックス {#variant-indexes}

### インデックスの選択 {#choosing-indexes}

VARIANT では、サブパスに BloomFilter と転置インデックスを使用できます。
- カーディナリティの高い列に対する等価条件や IN フィルターには、BloomFilter を推奨します。インデックスがより疎で、書き込み性能に優れます。
- トークン分割、フレーズ検索、範囲検索には転置インデックスを使用し、`parser` と `analyzer` プロパティを適切に設定してください。
- 列全体を対象としたキーワード検索には、Doris 4.2 以降で [VARIANT 値インデックス](../../../../table-design/index/inverted-index/variant-values-index.md)を使用してください。

フィルターでインデックスや BloomFilter を使用できるのは、パスの値を格納型で比較するときだけです。数値のパスは明示的に CAST してください。文字列のパスを文字列リテラルと比較する場合は CAST が不要です。

```sql
...  
PROPERTIES("replication_num" = "1", "bloom_filter_columns" = "v");

-- Use BloomFilter for equality/IN filters
SELECT * FROM tbl WHERE CAST(v['id'] AS BIGINT) = 12345678;
SELECT * FROM tbl WHERE CAST(v['id'] AS BIGINT) IN (1, 2, 3);
```

VARIANT 列に通常の転置インデックスを作成すると、すべてのサブパスが同じインデックスプロパティ（パーサーなど）を継承します。

```sql
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT,
    INDEX idx_v(v) USING INVERTED PROPERTIES("parser" = "english")
);

-- All subpaths inherit the english parser
SELECT * FROM tbl WHERE v['id_1'] MATCH 'Doris';
SELECT * FROM tbl WHERE v['id_2'] MATCH 'Apache';
```

### サブパス単位のインデックス {#index-by-subpath}

VARIANT の特定のサブパスにインデックスプロパティを指定できます。同じパスにトークン分割ありとトークン分割なしの両方の転置インデックスを設定することもできます。パス単位のインデックスを作成するには、パスの型を Schema Template で宣言する必要があります。

```sql
-- Common properties: field_pattern (target path), analyzer, parser, support_phrase, norms, etc.
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT<'content' : STRING>,
    INDEX idx_tokenized(v) USING INVERTED PROPERTIES("parser" = "english", "field_pattern" = "content"),
    INDEX idx_v(v) USING INVERTED PROPERTIES("field_pattern" = "content")
);

-- v.content has both tokenized and non-tokenized inverted indexes
SELECT * FROM tbl WHERE v['content'] MATCH 'Doris';
SELECT * FROM tbl WHERE v['content'] = 'Doris';
```

ワイルドカードを指定したパスのインデックスは、次のように作成します。

```sql
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT<'pattern_*' : STRING>,
    INDEX idx_tokenized(v) USING INVERTED PROPERTIES("parser" = "english", "field_pattern" = "pattern_*"),
    INDEX idx_v(v) USING INVERTED -- global non-tokenized inverted index
);

SELECT * FROM tbl WHERE v['pattern_1'] MATCH 'Doris';
SELECT * FROM tbl WHERE v['pattern_1'] = 'Doris';
```

Doris 4.1.5 以降では、以下のインデックスプロパティまたは BE 設定で norms を無効にできます。

VARIANT パスのトークン分割ありのインデックスは、デフォルトで BM25 の norms を書き込みます。そのパスに値がない行も含め、パスごとに各行で一バイトを使用します。フィルタリングにのみ使うパスでは、`"norms" = "false"` で norms を無効にしてください。`field_pattern` を指定しない場合、このプロパティはインデックスの対象となるすべてのサブパスに適用されます。

```sql
CREATE TABLE IF NOT EXISTS tbl (
    k BIGINT,
    v VARIANT<'body_*' : STRING>,
    INDEX idx_body(v) USING INVERTED PROPERTIES("parser" = "english", "field_pattern" = "body_*", "norms" = "false")
);
```

norms を無効にしても `MATCH` によるフィルタリングには影響しませんが、norms がないセグメントを読み取ると `score()` はエラーを返します。BE 設定 `inverted_index_skip_norms_for_variant` は、インデックスに `norms` プロパティが明示されていない場合にのみデフォルト値を提供します。`"norms" = "true"` または `"norms" = "false"` を明示した場合は、そちらが優先されます。詳細は[レコード長と norms プロパティ](../../../../table-design/index/inverted-index/scoring.md#record-length-and-the-norms-property)を参照してください。

### インデックスが機能しない場合 {#when-indexes-dont-work}

1. 型の変更によりインデックスが失われます。サブパスが非互換の型に変わった場合（例は INT → JSONB）、インデックスは失われます。Schema Template で型とインデックスを固定してください。
2. フィルターがパスの値を格納型で比較していません。
   ```sql
   -- An implicit numeric comparison is evaluated row by row and uses no index
   SELECT * FROM tbl WHERE v['id'] = 123456;

   -- CAST to the stored type instead
   SELECT * FROM tbl WHERE CAST(v['id'] AS BIGINT) = 123456;
   ```
   `v['id']` が文字列として格納されている場合は、文字列として `v['id'] = '123456'` のように比較します。
3. インデックスの設定が誤っています。インデックスの適用範囲はサブパスに限られ、VARIANT 列全体には適用されません。
   ```sql
   -- VARIANT itself cannot be indexed as a whole
   SELECT * FROM tbl WHERE v MATCH 'Doris';

   -- If whole-JSON search is needed, store a duplicate STRING column and index it
   CREATE TABLE IF NOT EXISTS tbl (
       k BIGINT,
       v VARIANT,
       v_str STRING,
       INDEX idx_v_str(v_str) USING INVERTED PROPERTIES("parser" = "english")
   );
   SELECT * FROM tbl WHERE v_str MATCH 'Doris';
   ```
4. パスがスパースカラムに格納されています。サブパスのインデックスにはサブカラムが必要です。`variant_max_subcolumns_count` の上限を超えたパスにはサブカラムがなく、`variant_max_subcolumns_count = 0` の場合はどの動的パスにもサブカラムがありません。行数が `variant_doc_materialization_min_rows` に満たないデータファイルでも、コンパクションがしきい値に達するファイルを書き込むまで、動的パスのサブカラムは作成されません。サブカラムがない場合、`SEARCH()` は "SEARCH index unavailable for Variant field" というエラーで失敗します。`MATCH` は行ごとの値照合に切り替わりますが、`enable_match_without_inverted_index = false` の場合は失敗します。Schema Template でパスを固定するか、[スパースカラム](#sparse-columns)を参照してください。

## ワイドカラム {#wide-columns}

取り込むデータに異なる JSON キーが多数含まれると、サブカラム化によって生成されるサブカラムが急増することがあります。規模が大きくなると、メタデータの肥大化、書き込みやマージのコスト増加、クエリの低速化につながります。VARIANT には、サブカラムが多すぎるワイドカラムに対処する仕組みとして、**スパースカラム**と **DOC エンコーディング**の二つがあります。

ワークロードに適した方式の選び方は、[VARIANT ワークロードガイド](./variant-workload-guide.md)を参照してください。この節では、それぞれの仕組みと関連するプロパティを説明します。

DOC エンコーディングにも `variant_max_subcolumns_count`、`variant_doc_materialization_min_rows`、`variant_doc_hash_shard_count` が適用されます。抽出されるパスは最大で `variant_max_subcolumns_count` 個で、残りのパスはドキュメントから読み取られます。`variant_max_sparse_column_statistics_size` は DOC エンコーディングと併用できません。シナリオごとの設定値については、[VARIANT のストレージとチューニング](./variant-storage-tuning.md)を参照してください。

### スパースカラム {#sparse-columns}

**仕組み**

- システムは null 以外の値の割合、つまりパスの疎密度に基づいてパスに優先順位を付けます。頻度が高く疎でないパスはサブカラム化され、独立したサブカラムとして格納されます。残りの出現頻度が低く疎なパスはまとめてスパースカラムに格納されます。抽出するサブカラムの最大数は `variant_max_subcolumns_count` で指定します。
- Schema Template で宣言されたパスはスパースカラムへ移されません。ただし、バージョン 4.2 より前に `variant_enable_typed_paths_to_sparse = true` を設定した列は例外です。
- `variant_max_subcolumns_count = 0` を指定すると、すべての動的パスがスパースカラムに格納されます。Schema Template のパスは引き続きサブカラム化されます。主に値全体を読み取る場合は、この設定を使用してください。サブパスのインデックスを維持するなどの目的ですべての動的パスをサブカラム化するには、異なるパスの数を上回る値を設定します。
  ```sql
  -- every dynamic path in sparse columns
  v VARIANT<properties('variant_max_subcolumns_count' = '0')>

  -- every dynamic path as a subcolumn, as long as the paths fit in the count
  v VARIANT<properties('variant_max_subcolumns_count' = '2048')>
  ```

  バージョン 4.2 以降、この動作は `CREATE TABLE`、`CREATE TABLE LIKE`、`CREATE TABLE AS SELECT` を含む、テーブルを作成するすべてのステートメントに適用されます。バージョン 4.2 より前に作成された列では従来の動作が維持されます。`0` を指定すると、すべての動的パスが上限なしでサブカラム化されます。`SHOW CREATE TABLE` は VARIANT 列の型の直後にコメントを表示します。`/* variant_serialize_type = v1 */` はバージョン 4.2 より前に作成された列を、`/* variant_serialize_type = v2 */` はバージョン 4.2 以降に作成された列を示します。このコメントは動作を示すためのものです。出力されたステートメントを実行すると、コメントは無視され、新しい列が作成されます。

  ```sql
  -- Version 4.1
  CREATE TABLE old_t (
      k INT,
      v VARIANT<properties('variant_max_subcolumns_count' = '0')>
  )
  DUPLICATE KEY(k) DISTRIBUTED BY HASH(k) BUCKETS 1;
  INSERT INTO old_t VALUES (1, PARSE_TO_VARIANT('{"a": 1, "b": "x"}'));

  -- After upgrading to version 4.2: new_t has the same definition as old_t, with a count of 0
  CREATE TABLE new_t LIKE old_t;
  INSERT INTO new_t SELECT * FROM old_t;

  SET describe_extend_variant_column = true;
  DESC old_t;  -- lists the subcolumns v.a and v.b, because old_t keeps the old meaning
  DESC new_t;  -- lists no subcolumn, because new_t stores a and b in sparse columns
  SHOW CREATE TABLE old_t;  -- the type of v is followed by /* variant_serialize_type = v1 */
  SHOW CREATE TABLE new_t;  -- the type of v is followed by /* variant_serialize_type = v2 */
  ```

  `CREATE TABLE AS SELECT` で、クエリが `PARSE_TO_VARIANT(...)`、`TRY_PARSE_TO_VARIANT(...)`、またはサブパス `v['a']` などの式から求めた VARIANT を新しい列に格納すると、その列の `variant_max_subcolumns_count` には式の型の設定が引き継がれます。`0` が `PARSE_TO_VARIANT` と `TRY_PARSE_TO_VARIANT` に適用されるため、これらではすべての動的パスがスパースカラムに格納されます。サブパスの場合は、ソース列の設定値が引き継がれます。デフォルトの上限を使用するには、式を VARIANT に CAST してください。`CAST(PARSE_TO_VARIANT(s) AS VARIANT)` の上限は `2048` です。
- スパースカラムはシャーディングに対応しています。疎なサブパスを複数のスパースカラムに分散させることで、列ごとの読み取りオーバーヘッドが減り、読み取り効率が向上します。物理的に格納するスパースカラム数は `variant_doc_hash_shard_count` で指定します。バージョン 4.0 と 4.1 では、このシャード数を `variant_sparse_hash_shard_count` で設定します。バージョン 4.2 以降でもこのプロパティは受け付けられますが、値は無視されます。

:::caution ロールバック
バージョン 4.2 へのアップグレード後に新しい VARIANT 列を作成したら、4.2 より前のバージョンにロールバックしないでください。新しい列は、このページで説明する 4.2 の動作に従って格納されます。たとえば、4.2 より前のバージョンでは、新しい列の `0` を、`variant_max_subcolumns_count = 0` が上限なしを意味するものとして解釈します。そのバージョンでコンパクションを実行すると、スパースカラムにのみ格納されているパスが失われます。次のステートメントは新しい VARIANT 列を作成します。

- VARIANT 列を含む `CREATE TABLE`。
- VARIANT 列を含むテーブルに対する `CREATE TABLE LIKE`、または `SHOW CREATE TABLE` の出力の再実行。バージョン 4.2 より前に作成したテーブルも対象です。
- 結果に VARIANT 列が含まれる `CREATE TABLE AS SELECT`。
- VARIANT 列を追加する `ALTER TABLE ... ADD COLUMN`。バージョン 4.2 より前に作成したテーブルも対象です。
- VARIANT 列を含む非同期マテリアライズドビューの作成。

`SHOW CREATE TABLE` では、新しい列に `/* variant_serialize_type = v2 */` が表示されます。
:::

**補足**

- ほとんどのキーで null 以外の値の割合が同程度で、疎密の差が小さい場合、実際に疎なパスを見分けにくくなり、スパースカラムの効果が低下します。
- `variant_max_subcolumns_count` のデフォルトは `2048` で、ほとんどのワークロードには十分です。抽出するサブカラムの枠を先に確保する目的だけで、この値を大幅に引き上げることは避けてください。大規模なサブカラム化が必要な場合は、[DOC モード](./variant-workload-guide.md#doc-mode-template)を推奨します。実用上は、引き続き上限を ≤ `10000` に抑えることを推奨します。
- `variant_doc_hash_shard_count` の目安は「疎なパスの数 / 128」です。たとえば、JSON キーの総数が約 10,000 で `variant_max_subcolumns_count = 2000` の場合、疎なパスは約 8000 なので、`variant_doc_hash_shard_count` の初期値は `8000/128` 前後に設定できます。

### DOC エンコーディング（DOC モード） {#doc-encoding-doc-mode}

**仕組み**

- パス単位のクエリに備え、最大 `variant_max_subcolumns_count` 個のパスを引き続きサブカラム化できます。元の JSON も格納フィールドとして保存されるため、JSON ドキュメント全体を効率よく返せます。
- DOC エンコーディングはシャーディングに対応しています。元の JSON は複数の列に分割して格納され、JSON 全体をクエリすると再構成されます。DOC シャードの数は `variant_doc_hash_shard_count` で指定します。
- 小規模なバッチの書き込みでは、サブカラム化を省略し、後続のマージまで延期できます。この動作は `variant_doc_materialization_min_rows` で制御します。たとえば、`variant_doc_materialization_min_rows = 10000` の場合、10,000 行未満の書き込みでは元の JSON のみが格納され、そのバッチでサブカラム化は行われません。
- サブカラム化の規模が一万サブカラムに近づく非常に幅の広いワークロードでも、DOC モードのほうが安定します。デフォルトの書き込み時サブカラム化と比べて、コンパクションのメモリ使用量を約三分の二削減できる場合があり、疎なワイドカラムの取り込みスループットは約 5-10x に向上することがあります。
- `VARIANT` 列が非常に幅広く、クエリでドキュメント全体を頻繁に読み取る場合、DOC モードでは、多数のサブカラムからドキュメントを再構成する場合に比べて、`SELECT variant_col` の性能が桁違いに向上することがあります。

```sql
CREATE TABLE example_table (
  id INT,
  data_variant VARIANT<
      'path_1' : INT,
      'path_2' : STRING,
      properties(
          'variant_enable_doc_mode' = 'true',
          'variant_doc_materialization_min_rows' = '10000',
          'variant_doc_hash_shard_count' = '64'
      )
  >
);
```

**補足**

- DOC モードを使用するには `variant_enable_doc_mode = true` が必要です。
- DOC モードで Schema Template のフィールドに使用できるのは、文字列、整数、`FLOAT`、`DOUBLE`、`BOOLEAN`、およびこれらの型の配列です。
- DOC モードでは、`variant_doc_hash_shard_count` の目安は「JSON キーの総数 / 128」です。
- DOC モードで新しい列を作成すると、シャード数はデフォルトで `1` になります。バージョン 4.2 より前は 64 です。
- バージョン 4.2 以降は、DOC モードの有無にかかわらず、`variant_doc_hash_shard_count` でシャード数を設定します。`SHOW CREATE TABLE` で取得した、バージョン 4.2 より前に作成した DOC モードのテーブルの定義を実行すると、シャード数は維持されます。出力には `variant_max_subcolumns_count` が含まれないため、省略したまま実行すると新しい列では最大 `2048` 個のパスが抽出されます。
- バージョン 4.2 より前に作成された DOC モードの列は、従来の動作を維持します。データファイルの行数がしきい値に達するとすべてのパスが抽出され、列の作成時に設定されたシャード数も維持されます。

### 上限に達したときの動作とチューニング {#behavior-at-limits-and-tuning-suggestions}

1. しきい値を超えると、新しいパスはスパースカラムに書き込まれます。Rowset のマージによって、一部のパスがスパースカラムに移されることもあります。
2. システムは、null 以外の値の割合が高く、アクセス頻度の高いパスを、優先的にサブカラム化の対象として維持します。
3. サブカラム化の対象が 10,000 パスに近づくと、高性能なハードウェアが必要です（ノードごとに ≥128G RAM、≥32C を推奨）。ワークロードがすでにこの規模に近い場合は、最初に DOC モードを評価してください。
4. 取り込みを調整するには、クライアントの `batch_size` を適切に増やすか、Group Commit を使用します。必要に応じて `group_commit_interval_ms` と `group_commit_data_bytes` を増やしてください。
5. バケットプルーニングが不要な場合は、コンパクションの書き込み増幅を抑えるため、RANDOM バケット分割と単一タブレットへのデータロードの有効化を検討してください。
6. BE のチューニング項目には、`max_cumu_compaction_threads`（≥8）、`vertical_compaction_num_columns_per_group=500`（垂直コンパクションの性能が向上する一方で、メモリ使用量が増加）、`segment_cache_memory_percentage=20`（メタデータキャッシュの効率が向上）があります。
7. Compaction Score を監視してください。上昇が続く場合はコンパクションが追いついていないため、取り込み負荷を下げてください。
8. VARIANT に対する大規模な `SELECT *` は避け、`SELECT v['path']` のように必要なパスを指定してください。

## サブカラムと型の確認 {#inspect-subcolumns-and-types}

方法 1 では、[VARIANT_TYPE](../../../sql-functions/scalar-functions/variant-functions/variant-type.md) を使って、値や一つのパスの型を行ごとに取得します。確認の対象となる行はすべて読み取られます。

```sql
SELECT VARIANT_TYPE(v), VARIANT_TYPE(v['a']) FROM variant_tbl LIMIT 10;
```

方法 2 では、拡張された `DESC` を使用して、サブカラム化で抽出されたサブパスとその格納型を表示します。

```sql
SET describe_extend_variant_column = true;
DESC variant_tbl;
```

```sql
DESCRIBE ${table_name} PARTITION ($partition_name);
```

方法 1 では値ごとの型を確認でき、方法 2 ではパスごとの格納型を確認できます。

## 制限事項 {#limitations}

- **ワイドテーブルの最適化。** `VARIANT` 型によって多数の動的サブカラムが生成されるワイドテーブル（たとえば 2000 列を超える場合）では、**Storage Format V3** を強く推奨します。有効にするには、`"storage_format" = "V3"` をテーブルの `PROPERTIES` に指定します。これにより、列のメタデータがセグメントフッターから分離され、ファイルを開く処理が速くなり、メモリのオーバーヘッドも減ります。
- JSON キーの最大長はデフォルトで 255 バイトです（`variant_max_json_key_length`）。
- VARIANT 列はキー列、パーティション列、バケット列には使用できません。また、テーブルスキーマ内で他の型にネストすることもできません（[VARIANT 列の定義](#define-a-variant-column)を参照）。
- DOC モードを使わずに VARIANT 列全体を読み取ると、すべてのサブパスがスキャンされます。非常に幅広い列では、DOC モードを有効にしている場合を除き、直接 `SELECT variant_col` を実行することは通常推奨されません。列に多数のサブパスが含まれる場合は、`LIKE` などでオブジェクト全体を検索できるよう、元の JSON 文字列を別の STRING/JSONB 列に格納することを検討してください。

```sql
CREATE TABLE example_table (
  id INT,
  data_variant VARIANT
);
SELECT * FROM example_table WHERE data_variant LIKE '%doris%';

-- Better: keep the original JSON string for whole-object matching
CREATE TABLE example_table (
  id INT,
  data_string STRING,
  data_variant VARIANT
);
SELECT * FROM example_table WHERE data_string LIKE '%doris%';
```

## JSON 型との比較 {#compared-with-json-type}

- ストレージ。JSON は行指向の JSONB として格納されます。VARIANT は書き込み時にサブカラム化するため、圧縮率が高く、格納サイズが小さくなります。
- クエリ。JSON は解析が必要です。VARIANT は列を直接スキャンするため、通常は大幅に高速です。

ClickBench を一部変更したベンチマーク（43 クエリ）の結果は以下のとおりです。
- ストレージ。VARIANT は JSON に比べて ~65% の容量を削減します。
- クエリ。VARIANT は JSON より 8x+ 高速で、事前定義した静的な列に近い性能を示します。

**ストレージ使用量**

| 型 | サイズ |
| ------------------- | ---------- |
| 事前定義した列 | 12.618 GB |
| VARIANT | 12.718 GB |
| JSON | 35.711 GB |

**ストレージ使用量を ~65% 削減**

| 実行 | 事前定義した列 | VARIANT | JSON |
| ---------------- | ---------- | ------- | --------------- |
| 初回（コールド） | 233.79s | 248.66s | ほとんどがタイムアウト |
| 二回目（ホット） | 86.02s | 94.82s | 789.24s |
| 三回目（ホット） | 83.03s | 92.29s | 743.69s |

## よくある質問 {#faq}

1. VARIANT の `null` と SQL `NULL` は同じですか？
   - 異なります。クエリ内で計算された JSON の `null` は VARIANT の `null` 値です。パスが存在しない場合は SQL `NULL` になります。値を格納すると、配列の外にあるオブジェクトの `null` メンバーは削除され、読み取り時には SQL `NULL` が返ります。[NULL のセマンティクス](#null-semantics)を参照してください。
2. なぜ `v['a']` は `NULL` を返すのですか？ 実行したステートメントは `INSERT INTO t VALUES (1, '{"a": 1}')` です。
   - `INSERT` は文字列を解析せずに、VARIANT 文字列として格納します。`INSERT INTO ... SELECT` で `s3()`、`hdfs()`、または別の文字列列からデータを取得する場合も同様です。`PARSE_TO_VARIANT('{"a": 1}')` を使用するか、Stream Load などのデータロードジョブでデータをロードしてください。[データの書き込み](#write-data)を参照してください。
3. なぜ `PARSE_TO_VARIANT` は構文上有効な JSON ドキュメントを拒否するのですか？
   - 数値が対応範囲を超えていないか、オブジェクトに重複キーがないか、キーが設定されたバイト数の上限を超えていないかを確認してください。[解析エラー](#parse-errors)を参照してください。
4. なぜクエリやインデックスが機能しないのですか？
   - パスを格納型に CAST しているかを確認してください。暗黙の変換を伴う数値比較ではインデックスを使用できません。また、型の競合によって JSONB に昇格していないか、サブパスではなく VARIANT 全体にインデックスが適用されると想定していないかも確認してください。
5. なぜ `ORDER BY v['a']` では `"10"` が `9` の後になり、`GROUP BY v['a']` では `1` と `"1"` が別のグループになるのですか？
   - VARIANT のソート順と等価性は、まず値の種類に基づいて決まります。数値は文字列より先に並び、数値と文字列は等しくなりません。数値としての比較や辞書順の比較が必要な場合は、パスを一つの型に CAST してください。[比較、グループ化、ソート順](#comparison-grouping-and-ordering)を参照してください。
6. なぜ `COALESCE(v['a'], 0)` は `0.000000000` を返すのですか？ また、`v['a']` が文字列の場合に、なぜ `IF(..., v['a'], 1)` は `NULL` を返すのですか？
   - VARIANT と別の型が混在すると、VARIANT 値は相手の型に変換されます。相手が整数の場合は `DECIMAL(38, 9)` になります。`"abc"` のような文字列は変換できず `NULL` になるため、`COALESCE` は `0` を `0.000000000` として返します。結果を VARIANT のままにするには `COALESCE(v['a'], CAST(0 AS VARIANT))` と記述するか、`v['a']` を目的の型に CAST してください。
7. なぜ DECIMAL を VARIANT 列に書き込むと精度が失われるのですか？
   - 小数部のある JSON 数値は `DOUBLE` と推論され、`DECIMAL` としては扱われないため、末尾の桁が失われることがあります。Schema Template でパスを `DECIMAL` として宣言しても、たとえば `v VARIANT<'num': DECIMAL(9, 3)>` の場合でも、値が最初に `DOUBLE` として解析されるため、精度の低下を完全には防げません。`PARSE_TO_VARIANT('{"num": "12.345"}')` のように、ドキュメント内の値を JSON 文字列として書き込んでください。これにより、精度を落とさずに `DECIMAL(9, 3)` へ直接変換されます。
