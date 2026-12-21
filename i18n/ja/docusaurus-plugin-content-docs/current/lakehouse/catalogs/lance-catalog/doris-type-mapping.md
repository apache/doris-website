---
{
    "title": "Lance から Doris へのデータ型マッピング",
    "sidebar_label": "Doris のデータ型マッピング",
    "description": "Doris の開発版における Lance の型マッピング。UUID 拡張、精度、ネストされた型、バージョン固有の制限を説明します。"
}
---

以下のテーブルは、Doris の開発版で Lance Catalog および Lance ファイル TVF からデータを読み取る際の型マッピングを示しています。以下で説明する UUID サポートには、[apache/doris#71627](https://github.com/apache/doris/pull/71627) を含むビルドが必要です。リリース版のマッピングについては、4.x のバージョン別ドキュメントを参照してください。Catalog DDL のサポートとは別に、データの書き込みは引き続きサポート対象外です。

| Lance / Arrow の型 | Doris の型 | 説明 |
|---|---|---|
| `null`（NULL 許容フィールド） | `NULL` | すべての値は SQL NULL です。NULL を許容しない Null フィールドはサポート対象外です。 |
| `duration(s/ms/us/ns)` | `BIGINT` | 宣言された単位のまま符号付きのカウント値を保持します。秒への正規化は行いません。 |
| `bool` | `BOOLEAN` | |
| `int8` | `TINYINT` | |
| `uint8` | `SMALLINT` | 符号なし整数を、値を損なわずにより広い型に変換します。 |
| `int16` | `SMALLINT` | |
| `uint16` | `INT` | 符号なし整数を、値を損なわずにより広い型に変換します。 |
| `int32` | `INT` | |
| `uint32` | `BIGINT` | 符号なし整数を、値を損なわずにより広い型に変換します。 |
| `int64` | `BIGINT` | |
| `uint64` | `LARGEINT` | 符号なし整数を、値を損なわずにより広い型に変換します。 |
| `float16` | `FLOAT` | 32 ビットの浮動小数点値に拡張します。 |
| `float32` | `FLOAT` | |
| `float64` | `DOUBLE` | |
| `decimal128(P,S)` | `DECIMAL(P,S)` | 最大精度は 38 です。 |
| `decimal256(P,S)` | `DECIMAL(P,S)` | 最大精度は 76 です。 |
| `utf8`, `large_utf8` | `STRING` | |
| `arrow.uuid` 拡張 | `UUID` | ストレージ型が `fixed_size_binary(16)` であり、正規の UUID 拡張識別子が指定されている必要があります。ARRAY/MAP/STRUCT の内部でも再帰的にサポートされます。 |
| `arrow.json` 拡張 | `JSON` | ストレージ型は `utf8` または `large_utf8` である必要があります。 |
| `lance.json` 拡張 | `JSON` | ストレージ型は `large_binary` である必要があります。論理型 JSON として読み取ります。 |
| `lance.bfloat16` 拡張 | `FLOAT` | ストレージ型は `fixed_size_binary(2)` である必要があります。精度を損なわずに Float32 に拡張します。 |
| `binary`, `large_binary` | `VARBINARY(2147483647)` | |
| アノテーションなしの `fixed_size_binary(N)` | `VARBINARY(N)` | 固定バイト幅を保持します。幅が 16 でも、アノテーションがなければ UUID として扱いません。 |
| `date32(day)`, `date64(ms)` | `DATE` | `date64` の値は暦日全体を表す必要があります。 |
| `time32(s)` | `TIME(0)` | |
| `time32(ms)` | `TIME(3)` | |
| `time64(us)`, `time64(ns)` | `TIME(6)` | ナノ秒精度の値はマイクロ秒単位に切り捨てます。 |
| タイムゾーン情報なしの `timestamp(s)` | `DATETIME(0)` | セッションタイムゾーンに応じた変換は行いません。 |
| タイムゾーン情報なしの `timestamp(ms)` | `DATETIME(3)` | セッションタイムゾーンに応じた変換は行いません。 |
| タイムゾーン情報なしの `timestamp(us)`, `timestamp(ns)` | `DATETIME(6)` | ナノ秒精度の値はマイクロ秒単位に切り捨てます。 |
| タイムゾーン情報付きの `timestamp` | `TIMESTAMPTZ(P)` | 同じ時点を保持したまま、Doris のセッションタイムゾーンで表示します。 |
| `struct` | `STRUCT` | 子フィールドを再帰的にマッピングします。 |
| `list`, `large_list`, `fixed_size_list` | `ARRAY` | 要素の型を再帰的にマッピングします。 |
| `map` | `MAP` | キーと値の型を再帰的にマッピングします。 |

## 使用上の注意 {#usage-notes}

タイムスタンプの精度 `P` は、秒では 0、ミリ秒では 3、マイクロ秒またはナノ秒では 6 です。Iceberg/Paimon にはナノ秒精度のマッピングがあります。Lance のナノ秒精度のタイムスタンプは引き続き `DATETIME(6)` または `TIMESTAMPTZ(6)` にマッピングされ、マイクロ秒単位に切り捨てられます。固定小数点型では `1 <= P <= 76` と `0 <= S <= P` を満たす必要があります。負のスケールはサポート対象外です。

Doris は `ARROW:extension:name` メタデータまたは登録済みの Arrow 拡張型を使ってこれらの拡張を認識し、ストレージ型を検証します。UUID には `arrow.uuid` が必要で、格納データはネットワークバイトオーダーでちょうど 16 バイトでなければなりません。アノテーションが競合する場合やストレージ型に互換性がない場合は、サポート対象外です。JSON 拡張は Doris の `JSON` 型（内部では `JSONB`）にマッピングされます。JSON テキストを格納する通常の `utf8`/`large_utf8` 列は、引き続き `STRING` にマッピングされます。列の内容によって型が自動的に変わることはありません。JSON の読み取りに対応していても、任意の JSON パス式をプッシュダウンできるとは限りません。サポートされる述語の形式は別途確認する必要があります。

UUID、JSON、Duration、Null、BFloat16 を読み取るには、FE とクエリを処理する各 BE の両方が、対応する型をサポートしている必要があります。古いビルドでは、これらの型がサポート対象外と報告される場合があります。アップグレード時には、スキーマの検出と実際の読み取りができることを確認してください。

現在サポート対象外の型は次のとおりです。

- NULL を許容しない Arrow `null` フィールド。
- Lance Blob v2 など、サポート対象として記載されていない Arrow/Lance 拡張型。既知の拡張型でも、ストレージ型に互換性がなければサポート対象外です。
- 子の型を再帰的にマッピングできない複合型。
- Dictionary マーカーを保持する Arrow Dictionary 型。

トップレベルの列がサポート対象外の場合、Catalog テーブルに対する `DESC` と Lance ファイル TVF に対する `DESC FUNCTION` は、どちらもその列を結果に残し、`unknown type: UNSUPPORTED_TYPE` と表示します。複合型の子のいずれかをマッピングできない場合は、トップレベルの複合型の列全体がサポート対象外になります。クエリでは、引き続きサポート対象の列だけを射影できます。SQL でサポート対象外の列を射影すると、Doris は解析時にエラーを報告します。たとえば、次のようになります。

```sql
SELECT * EXCEPT(blob_col)
FROM lance_catalog.default.all_types;
```

:::note
Lance Java SDK の一部のバージョンでは、スキーマの読み取り時に Dictionary マーカーが失われ、Dictionary 列が物理インデックス型として公開される場合があります。この場合も、Dictionary の論理値は Doris のサポート対象外です。この挙動に依存しないでください。
:::

実装については [LanceTypeConverter.java](https://github.com/apache/doris/blob/bcaaa5f293674f1adba0dfa52c8f8f57fb5e9549/fe/fe-core/src/main/java/org/apache/doris/datasource/lance/metadata/LanceTypeConverter.java)（`branch-4.2`）を参照してください。
