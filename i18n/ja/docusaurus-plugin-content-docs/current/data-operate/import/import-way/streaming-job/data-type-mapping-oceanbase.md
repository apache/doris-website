---
{
    "title": "OceanBase のデータ型マッピング",
    "language": "ja",
    "sidebar_label": "データ型マッピング",
    "description": "CDC の自動テーブル作成による同期で、MySQL 互換モードの OceanBase の列型が Doris の列型にどのようにマッピングされるかを説明します。"
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Reference / data type mapping -->

OceanBase CDC の継続データロードは MySQL 互換モードでのみ利用でき、MySQL 用の型変換処理を使用します。次の表は、テーブルの自動作成時に OceanBase の列型が Doris の列型にどのようにマッピングされるかを示します。

## JDBC URL パラメータの正規化 {#jdbc-url-parameter-normalization}

OceanBase Streaming Job を作成すると、Doris は明示的に設定されていない次のパラメータを `jdbc_url` に自動で追加します。

| パラメータ | 自動設定値 | 動作 |
| --- | --- | --- |
| `tinyInt1isBit` | `false` | `TINYINT(1)` を `TINYINT`（`1` / `0`）として読み取ります。`BOOLEAN`（`true` / `false`）への変換は無効になります。 |
| `yearIsDateType` | `false` | 日付型への変換を無効にし、`YEAR` を年を表す整数として読み取ります。 |
| `useUnicode` | `true` | Unicode エンコーディングを使用します。 |
| `characterEncoding` | `utf-8` | 文字セットに UTF-8 を使用します。 |

`jdbc_url` でこれらのパラメータを明示的に設定した場合、Doris は指定された値を使用します。

## OceanBase から Doris へのマッピング {#oceanbase-to-doris}

| OceanBase の型（MySQL 互換モード） | Doris の型 | 備考 |
| --- | --- | --- |
| `BOOLEAN` / `TINYINT(1)` | `TINYINT` | デフォルトの読み取り値は `1` / `0` です。`tinyInt1isBit=true` を指定すると、JDBC の読み取り動作を変更できます。 |
| `TINYINT` | `TINYINT` | `UNSIGNED` → `SMALLINT` |
| `SMALLINT` | `SMALLINT` | `UNSIGNED` → `INT` |
| `MEDIUMINT` | `INT` | `UNSIGNED` → `INT` |
| `INT` | `INT` | `UNSIGNED` → `BIGINT` |
| `BIGINT` | `BIGINT` | `UNSIGNED` → `LARGEINT` |
| `YEAR` | `SMALLINT` | 年を表す整数として読み取ります。年の値が `0000` の場合は `0` として保持します。 |
| `FLOAT` | `FLOAT` | |
| `DOUBLE` | `DOUBLE` | |
| `DECIMAL(p,s)` | `DECIMAL(p,s)` / `STRING` | 精度が 38 を超える場合は `STRING` にマッピングされます。 |
| `DECIMAL(p,s) UNSIGNED` | `DECIMAL(p+1,s)` / `STRING` | 精度を 1 桁増やします。拡張後の精度が 38 を超える場合は `STRING` にマッピングされます。 |
| `DATE` | `DATE` | |
| `DATETIME` | `DATETIME(s)` | 秒の小数部の桁数（0～6 桁）を保持します。 |
| `TIMESTAMP` | `DATETIME(s)` | サーバーのタイムゾーンに正規化します。 |
| `TIME` | `STRING` | `12:34:56.000000` のような文字列として格納します。 |
| `CHAR(n)` | `CHAR` / `VARCHAR` | 長さは元の長さ ×3（UTF-8 対応）です。換算後の長さが 255 を超える場合は `VARCHAR` になります。 |
| `VARCHAR(n)` | `VARCHAR` / `STRING` | 長さは元の長さ ×3（UTF-8 対応）です。換算後の長さが 65533 を超える場合は `STRING` になります。 |
| `TINYTEXT` / `TEXT` / `MEDIUMTEXT` / `LONGTEXT` | `STRING` | |
| `BINARY` / `VARBINARY` / `TINYBLOB` / `BLOB` / `MEDIUMBLOB` / `LONGBLOB` | `STRING` | Base64 でエンコードした文字列です。 |
| `BIT(1)` | `BOOLEAN` | |
| `BIT(n>1)` | `STRING` | Base64 でエンコードした文字列です。 |
| `JSON` | `STRING` | JSON テキストとして格納します。 |
| `ENUM` | `STRING` | 対応するラベルに変換します。 |
| `SET` | `STRING` | ラベルをカンマで区切った文字列に変換します。 |
| 空間データ型（`GEOMETRY`、`POINT` など）およびその他の型 | 非対応 | これらの型の列を含むテーブルは自動作成に失敗します。キー列以外の列は `table.<table_name>.exclude_columns` で除外できます。 |

## 注意事項 {#considerations}

- 型のマッピングは、OceanBase が MySQL Connector/J を通じて返すメタデータに基づきます。
- 非対応の型が別の Doris の型に自動変換されることはありません。本番環境でジョブを作成する前に、ターゲットテーブルのスキーマを確認してください。
- `TIMESTAMP` は、ソース側のタイムゾーンと JDBC URL パラメータ `serverTimezone` の影響を受けます。異なるタイムゾーンにまたがる環境では、タイムゾーンを明示的に設定し、その設定を確認してください。
- `table.<table_name>.exclude_columns` で主キー列を除外することはできません。

## 関連ドキュメント {#related-documents}

- [自動テーブル作成による OceanBase CDC](./continuous-load-oceanbase-database.md)
- [OceanBase のスキーマ変更の同期](./schema-change-oceanbase.md)
- [継続データロードの概要](./continuous-load-overview.md)
