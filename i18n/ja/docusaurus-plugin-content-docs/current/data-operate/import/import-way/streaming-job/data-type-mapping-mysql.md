---
{
    "title": "データ型マッピング",
    "language": "ja",
    "description": "Doris Streaming Job CDC のデータ型マッピング。テーブルの自動作成時に上流の MySQL の列型がどのように Doris の列型に対応付けられ、Doris への書き込み時に値がどのように変換されるかを説明します。"
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能で、Doris 4.1.5 以降で利用できます。

:::

<!-- Knowledge type: Reference / data type mapping -->

下の型マッピング表では、上流の MySQL の各列型に対応する Doris の列型を示します。どちらの同期方式でも同じマッピングを使います。方式によって異なるのは、ターゲットテーブルを作成する主体だけです。

- **自動テーブル作成同期**では、Doris が上流のスキーマを読み取り、対応する Doris の列型を使ってターゲットテーブルを自動で作成します。
- **SQL マッピング同期**では、各列に互換性のある Doris の型を指定し、ターゲットテーブルを手動で作成します。

どちらの方式でも、値は同じマッピングに従って書き込まれます。サポート対象外の型については、[制限事項](./continuous-load-overview.md#limitations)を参照してください。

## JDBC URL パラメータの正規化 {#jdbc-url-parameter-normalization}

MySQL をデータソースとする Streaming Job を作成するときや、`cdc_stream()` テーブル関数を使うとき、Doris は `jdbc_url` に明示的に指定されていないパラメータを以下の値で自動的に追加します。

| パラメータ | 自動設定値 | 動作 |
| --- | --- | --- |
| `tinyInt1isBit` | `false` | `TINYINT(1)` を `TINYINT`（`1` / `0`）として読み取ります。`BOOLEAN`（`true` / `false`）への変換は無効になります |
| `yearIsDateType` | `false` | `YEAR` を年を表す整数として読み取ります。日付への変換は無効になります |
| `useUnicode` | `true` | Unicode エンコーディングを使用します |
| `characterEncoding` | `utf-8` | 文字セットに UTF-8 を使用します |

これらのパラメータを `jdbc_url` に明示的に設定した場合は、指定した値がそのまま使われます。PostgreSQL の `jdbc_url` は正規化の対象外です。

:::caution アップグレード時の影響

`TINYINT(1)` を `BOOLEAN` として読み取る場合や、`YEAR` を日付として読み取る場合は、それぞれ `tinyInt1isBit=true` または `yearIsDateType=true` を `jdbc_url` に明示的に設定してください。

:::

## MySQL から Doris への型マッピング {#mysql-to-doris}

| MySQL の型 | Doris の型 | 備考 |
| --- | --- | --- |
| `BOOLEAN` / `TINYINT(1)` | `TINYINT` | `TINYINT`（値は `1` / `0`）にマッピングされます。この理由については [JDBC URL Parameter Normalization](#jdbc-url-parameter-normalization) を参照してください |
| `TINYINT` | `TINYINT` | `UNSIGNED` → `SMALLINT` |
| `SMALLINT` | `SMALLINT` | `UNSIGNED` → `INT` |
| `MEDIUMINT` | `INT` | `UNSIGNED` → `INT` |
| `INT` | `INT` | `UNSIGNED` → `BIGINT` |
| `BIGINT` | `BIGINT` | `UNSIGNED` → `LARGEINT` |
| `YEAR` | `SMALLINT` | 値は日付に変換せず、年を表す整数として読み取ります。MySQL で年が `0000` の場合は `0` として保持します |
| `FLOAT` / `FLOAT UNSIGNED` | `FLOAT` | |
| `DOUBLE` / `DOUBLE UNSIGNED` | `DOUBLE` | |
| `DECIMAL(p,s)` | `DECIMAL(p,s)` / `STRING` | 精度が 38 を超える場合は `STRING` にマッピングされます |
| `DECIMAL(p,s) UNSIGNED` | `DECIMAL(p+1,s)` / `STRING` | 精度を 1 桁拡張します。拡張後の精度が 38 を超える場合は `STRING` にマッピングされます |
| `DATE` | `DATE` | |
| `DATETIME` | `DATETIME(s)` | 小数秒の精度（0–6 桁）を保持します |
| `TIMESTAMP` | `DATETIME(s)` | サーバーのタイムゾーンに正規化されます |
| `TIME` | `STRING` | 文字列にシリアライズされます（`12:34:56.000000` など） |
| `CHAR(n)` | `CHAR` / `VARCHAR` | 長さを 3 倍にして UTF-8 に対応します。拡張後の長さが 255 を超える場合は `VARCHAR` にマッピングされます |
| `VARCHAR(n)` | `VARCHAR` / `STRING` | 長さを 3 倍にして UTF-8 に対応します。拡張後の長さが 65533 を超える場合は `STRING` にマッピングされます |
| `TINYTEXT` / `TEXT` / `MEDIUMTEXT` / `LONGTEXT` | `STRING` | |
| `BINARY` / `VARBINARY` / `TINYBLOB` / `BLOB` / `MEDIUMBLOB` / `LONGBLOB` | `STRING` | Base64 でエンコードした文字列 |
| `BIT(1)` | `BOOLEAN` | |
| `BIT(n>1)` | `STRING` | Base64 でエンコードした文字列 |
| `JSON` | `STRING` | JSON テキストとして格納されます |
| `VECTOR` | `ARRAY<FLOAT>` | Doris 4.2.0 以降では、通常の列に加え、`VIRTUAL` および `STORED` の生成列をサポートします。 |
| `ENUM` | `STRING` | 対応するラベルに変換されます |
| `SET` | `STRING` | ラベルをカンマで区切った文字列に変換されます |
| 空間型（`GEOMETRY`、`POINT` など）およびその他の型 | サポート対象外 | |
