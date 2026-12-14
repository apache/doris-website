---
{
    "title": "データ型マッピング",
    "language": "ja",
    "description": "Doris Streaming Job CDC でテーブルを自動作成する際の上流 PostgreSQL と Doris の列型の対応、および Doris への書き込み時の値の変換について説明します。"
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Reference / data type mapping -->

下表は、上流の PostgreSQL の各列型に対応する Doris の列型を示します。どちらの同期方式でも共通のマッピングを使用します。違いは、同期先テーブルを誰が作成するかだけです。

- **自動テーブル作成同期**では、Doris が上流のスキーマを読み取り、下表に示す Doris の列型を使って同期先テーブルを自動で作成します。
- **SQL マッピング同期**では、同期先テーブルを自分で作成し、各列に互換性のある Doris のデータ型を指定します。

どちらの同期方式でも、値は同じマッピングに従って書き込まれます。サポートされていない型については、[制限事項](./continuous-load-overview.md#limitations)を参照してください。

## PostgreSQL から Doris へ {#postgresql-to-doris}

| PostgreSQL 型 | Doris 型 | 備考 |
| --- | --- | --- |
| `bool` / `boolean` | `BOOLEAN` | |
| `bit(1)` | `BOOLEAN` | |
| `bit(n>1)` / `varbit` / `bit varying` | `STRING` | Base64 でエンコードされた文字列 |
| `int2` / `smallint` / `smallserial` | `SMALLINT` | |
| `int4` / `integer` / `serial` | `INT` | |
| `int8` / `bigint` / `bigserial` | `BIGINT` | |
| `float4` / `real` | `FLOAT` | |
| `float8` / `double precision` | `DOUBLE` | |
| `numeric(p,s)` / `decimal(p,s)` | `DECIMAL(p,s)` / `STRING` | 精度が 38 を超える場合は `STRING` にマッピングされます |
| `bpchar(n)`（`CHAR(n)` と同じ） | `CHAR` / `VARCHAR` | UTF-8 に対応するため長さを 3 倍にし、その結果が 255 を超える場合は `VARCHAR` にマッピングされます |
| `varchar` / `text` | `STRING` | PostgreSQL の `varchar` は長さ指定のない `STRING` にマッピングされます |
| `date` | `DATE` | |
| `timestamp` / `timestamp without time zone` / `timestamptz` / `timestamp with time zone` | `DATETIME(s)` | 小数秒の桁数は 0–6。`timestamptz` はサーバーのタイムゾーンに正規化されます |
| `time` / `time without time zone` / `timetz` / `time with time zone` / `interval` | `STRING` | `timetz` は UTC に正規化されたオフセットを保持します |
| `uuid` | `UUID` | |
| `inet` / `cidr` / `macaddr` / `macaddr8` | `STRING` | |
| `bytea` | `STRING` | Base64 でエンコードされた文字列 |
| `xml` / `hstore` | `STRING` | |
| `json` / `jsonb` | `STRING` | JSON テキストとして保存されます |
| `point` | `STRING` | GeoJSON 文字列（`type` / `coordinates` / `srid`）にシリアル化されます |
| 配列型 | `ARRAY<T>` | 一次元配列のみサポートされます。対応する要素型は `int2`、`int4`、`int8`、`float4`、`float8`、`numeric(p,s)`、`bool`、`bpchar`、`varchar`、`text`、`date`、`timestamp`、`timestamptz`、`json`、`jsonb`、`uuid` です。次元数を推定するには、同期元から空でない配列値をサンプルとして取得する必要があります。`bpchar[]` は `ARRAY<STRING>` にマッピングされます |
| その他の型 | サポート対象外 | |
