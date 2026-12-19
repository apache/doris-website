---
{
    "title": "Iceberg から Doris へのデータ型マッピング",
    "sidebar_label": "Doris のデータ型マッピング",
    "description": "Doris 4.2 における Iceberg の型マッピングを、精度、ネストされた型、未対応の型も含めて説明します。Doris 5.0.0 では、Iceberg v3 の Parquet テーブル向けに空間型のマッピングが追加されました。"
}
---

次の表は、Doris 4.2（`branch-4.2`）が Iceberg の外部テーブルを読み取る際に、スキーマ内の型をどのようにマッピングするかを示しています。備考列には、各空間型を初めてサポートした Doris のバージョンを示します。書き込み時のマッピングは、書き込み先のスキーマとサポートされている書き込み操作によって異なります。

| Iceberg の型 | Doris の型 | 備考 |
| ------------ | ---------- | ---- |
| boolean | boolean | |
| integer | int | |
| long | bigint | |
| float | float | |
| double | double | |
| decimal(P, S) | decimal(P, S) | |
| date | date | |
| timestamp (タイムゾーンなしのタイムスタンプ) | datetime(6) | 精度が 6 の datetime にマッピングされます。 |
| timestamptz (タイムゾーン付きのタイムスタンプ) | TIMESTAMPTZ(6) | 4.1.5 以降、この型は常に `TIMESTAMPTZ(6)` にマッピングされます。精度の上限は 6 で、それを超える精度は失われます。 |
| fixed(N) | VARBINARY(N) | 4.1.5 以降、固定長バイナリの長さが保持されます。 |
| string | string | |
| binary | VARBINARY | 4.1.5 以降、この型は常に `VARBINARY` にマッピングされます。 |
| uuid | UUID | 4.2 ではネイティブの `UUID` 型にマッピングされます。Doris 4.1.5 では `VARBINARY(16)` にマッピングされます。 |
| struct | struct (バージョン 2.1.3 以降でサポート) | |
| map | map (バージョン 2.1.3 以降でサポート) | |
| list | array | |
| timestamp_ns (タイムゾーンなし) | TIMESTAMP_NS | セッションのタイムゾーンへの変換は行わず、ナノ秒精度を保持します。 |
| timestamptz_ns (タイムゾーン付き) | UNSUPPORTED | タイムゾーン付きのナノ秒精度のタイムスタンプはサポートされていません。 |
| time | UNSUPPORTED | Doris の `TIME` にはマッピングされません。 |
| variant | VARIANT | Iceberg V3 の Variant 型です。読み取りに参加する BE は Variant の読み取りをサポートしている必要があります。 |
| geometry | GEOMETRY | Iceberg v3 の Parquet テーブルでは、Doris 5.0.0 以降でサポートされます。 |
| geography | GEOGRAPHY | Iceberg v3 の Parquet テーブルでは、Doris 5.0.0 以降でサポートされます。 |
| その他 | UNSUPPORTED | |

読み取りと書き込みの例は、[Iceberg v3 の空間型](../iceberg-catalog.mdx#iceberg-spatial-types)を参照してください。

## 使用上の注意 {#usage-notes}

Doris 5.0.0 以降では、`CREATE TABLE` と `CREATE TABLE AS SELECT` は、`VARBINARY` と `VARBINARY(n)` の両方を Iceberg の `BINARY` にマッピングします。既存の `FIXED(n)` 列を読み取る場合に限り、バイナリの長さが保持され、`VARBINARY(n)` にマッピングされます。[バイナリ列の作成](../iceberg-catalog.mdx#iceberg-binary-columns)を参照してください。

複合型の子フィールドには、同じマッピングが再帰的に適用されます。`TIMESTAMPTZ` はある時点を表し、セッションの `time_zone` に従って表示されます。

`timestamp` と `timestamptz` はマイクロ秒精度です。タイムゾーンを持たない `timestamp_ns` のみが `TIMESTAMP_NS` にマッピングされます。表現可能な範囲は `1677-09-21 00:12:43.145224192` から `2262-04-11 23:47:16.854775807` までです。この範囲外の値は表現できません。

`DESCRIBE table_name` の結果で、Extra 列の `WITH_TIMEZONE` は、元のフィールドがタイムゾーン付きであることを示します。

Iceberg の UUID フィールドに Parquet 形式で書き込む際は、ネストされたフィールドも含めて、UUID の論理型アノテーションが保持されます。

実装の詳細は [IcebergUtils.java](https://github.com/apache/doris/blob/bcaaa5f293674f1adba0dfa52c8f8f57fb5e9549/fe/fe-core/src/main/java/org/apache/doris/datasource/iceberg/IcebergUtils.java)（`branch-4.2`）を参照してください。
