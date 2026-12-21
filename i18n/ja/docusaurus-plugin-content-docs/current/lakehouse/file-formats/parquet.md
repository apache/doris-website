---
{
    "title": "Parquet | ファイル形式",
    "language": "ja",
    "description": "Doris での Parquet ファイルの読み取りと書き込みについて説明します。対象となる機能は次のとおりです。",
    "sidebar_label": "Parquet"
}
---

# Parquet {#parquet}

Doris での Parquet ファイルの読み取りと書き込みについて説明します。対象となる機能は次のとおりです。

* カタログでのデータの読み取りと書き込み。
* テーブル値関数を使ったデータの読み取り。
* Broker Load によるデータの読み取り。
* Export でのデータの書き込み。
* Outfile によるデータの書き込み。

## INT96 タイムスタンプのデコード {#int96-timestamp-decoding}

Parquet の `INT96` は、タイムゾーンのアノテーションを持たず、日付と時刻のフィールドを格納します。そのため FileScannerV2 はデフォルトで、SQL セッションのタイムゾーンによる時刻の補正を行わず、元の壁時計時刻を保持します。たとえば、元の値 `2021-01-01 10:11:00` は、時刻部分が `10:11:00` のまま `DATETIMEV2` にマッピングされます。カタログでのスキャン、テーブル値関数、Broker Load でも同様です。

この動作は `INT96` にのみ適用されます。タイムスタンプの論理型を持つ Parquet の `INT64` 値は、引き続きその論理型のセマンティクスに従います。旧バージョンの Hive の書き込み処理が既知のタイムゾーンで `INT96` 値を正規化していた場合は、`hive.parquet.time-zone` を [Hive カタログ](../catalogs/hive-catalog.mdx#timestamp-compatibility) で設定します。外部ファイルを読み取るテーブル値関数でもこのプロパティを指定できます。FileScannerV2 のその他の読み取り経路では、Hudi を除き、元の `INT96` の壁時計時刻を保持します。Hudi では、ネイティブスキャンと JNI スキャンの両方で、SQL セッションのタイムゾーンに従う従来の動作を意図的に維持しており、`hive.parquet.time-zone` は無視されます。

`INT96` 列を `TIMESTAMPTZ` にマッピングする場合、Doris は互換性のためのタイムゾーンを適用せず、UTC での時点を保持します。

## UUID 型のマッピング {#uuid-type-mapping}

UUID アノテーション付きの `FIXED_LEN_BYTE_ARRAY(16)` は、標準のビッグエンディアンのバイト順で格納されていれば、プレーンエンコーディングと辞書エンコーディングのいずれでも読み取れます。開発版では、通常の Parquet TVF および Iceberg カタログが、従来のバイナリ型マッピングの設定に関係なく、UUID アノテーション付きの列をネイティブの `UUID` 型に直接マッピングします。Doris 4.1.5 の Parquet TVF は、引き続き標準形式の UUID 文字列または VARBINARY を `enable_mapping_varbinary` の設定に応じて返します。同バージョンでは、Iceberg の UUID は `VARBINARY(16)` にマッピングされます。

Doris の `UUID` 列を書き込むと、ARRAY、MAP、STRUCT にネストされた UUID 要素も含め、UUID 論理型のアノテーション付きの `FIXED_LEN_BYTE_ARRAY(16)` が生成されます。このアノテーションに対応する他のエンジンは、値を UUID として復元できます。開発版では、これらのファイルを読み取る際に、ネストされた UUID 要素も含めてネイティブの UUID 型に復元します。

OUTFILE と EXPORT における UUID の出力マッピングの詳細は、[エクスポートファイルの列型マッピング](../../data-operate/export/export-overview.md#column-type-mapping-for-exported-files)を参照してください。

## 対応する圧縮形式 {#supported-compression-formats}

### 読み取り {#reading}

既存のファイルを読み取る際は、次のコーデックに対応しています。

* uncompressed
* snappy
* lz4
* zstd
* gzip
* lzo
* brotli

### 書き込み {#writing}

| 書き込み方法 | 対応するコーデック |
| --- | --- |
| Hive / Iceberg カタログ | `plain`、`snappy`、`zstd`、`lz4`（4.1.3 以降）、`gzip`（4.2.0 以降） |
| OUTFILE / EXPORT | `plain`、`snappy`、`gzip`、`brotli`、`zstd`、`lz4` |

`plain` は非圧縮を意味します。カタログでの書き込み設定とデフォルト値については、[Hive カタログ](../catalogs/hive-catalog.mdx)と [Iceberg カタログ](../catalogs/iceberg-catalog.mdx)を参照してください。OUTFILE / EXPORT では、`compress_type` プロパティでコーデックを指定します。

## ページインデックスの書き込み（開発版） {#writing-page-indexes-dev-version}

Doris では、OUTFILE または EXPORT によるエクスポート時や、Parquet 形式で保存される Hive や Iceberg のテーブルへの挿入時に、Parquet の `ColumnIndex` と `OffsetIndex` のメタデータを書き込めます。これらのインデックスに対応する読み取りエンジンは、値を基に読み取り候補のページを特定し、列間で行の対応を維持できます。既存のファイルには変更が加わりません。

以下のセッション変数は、書き込みステートメントを実行する前に設定します。これらの設定は Parquet への出力にのみ適用されます。読み取り時のページインデックスによるフィルタリングは有効になりません。

| 変数 | 型 | デフォルト値 | 動作 |
| --- | --- | --- | --- |
| `enable_parquet_write_page_index` | ブール値 | `true` | 新しい Parquet ファイルにページインデックスを書き込みます。`ColumnIndex` の書き込みには、その列の統計情報が必要です。`OffsetIndex` は、データページの位置と行の位置を記録します。 |
| `parquet_write_data_page_size` | 整数、単位はバイト | `1048576`（1 MiB） | 圧縮前のデータページの目標サイズです。指定範囲は `1` から `2147483647` までです。インデックスの書き込みが有効でも無効でも適用されます。行グループや辞書ページのサイズは設定しません。 |

ページサイズは目標値です。単一の値や書き込みバッチで、このサイズを超えることがあります。Hive/Iceberg の `lz4` 出力で使われる Hadoop フレーム形式の LZ4 では、Hadoop のリーダーとの互換性を維持するため、Doris はこの目標値を `131072` バイト（128 KiB）以下に制限します。このコーデック固有の上限は Raw LZ4 出力には適用されません。

たとえば、[OUTFILE](../../data-operate/export/outfile.md) の説明に従って、書き込み可能な S3 バケットと認証情報を用意します。以下の例では、インデックスを付け、ページの目標サイズを 256 KiB に設定してクエリ結果をエクスポートします。ストレージ設定のプレースホルダーは実際の設定値に置き換えてください。

```sql
SET enable_parquet_write_page_index = true;
SET parquet_write_data_page_size = 262144;

SELECT 1 AS id, 'example' AS label
INTO OUTFILE 's3://example-bucket/export/result_'
FORMAT AS PARQUET
PROPERTIES (
    "s3.endpoint" = "https://s3.example.com",
    "s3.region" = "us-east-1",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>"
);
```

生成されたファイルには、対象となる列のページインデックスのメタデータが含まれます。Hive または Iceberg では、`INSERT INTO` または `INSERT OVERWRITE` の前に、同じセッション変数を設定します。書き込み先のテーブルには、Parquet 形式で書き込む設定を済ませておく必要があります。EXPORT では、ジョブを送信する前に設定します。

インデックスの書き込みのデフォルト値は `true` で、開発版の従来の書き込み動作を維持します。以降の出力でページインデックスを省略するには、書き込み前に次のように設定します。

```sql
SET enable_parquet_write_page_index = false;
```

現在のセッションでデフォルト値に戻すには、次のように設定します。

```sql
SET enable_parquet_write_page_index = true;
SET parquet_write_data_page_size = 1048576;
```

インデックスを付けると、メタデータと書き込み時の処理が増えます。ページを小さくすると、必要なデータだけを読み取る処理が速くなる場合があります。特に値がまとまって分布している場合に効果が見込めますが、インデックスエントリとページヘッダーの数も増えます。効果は読み取り側のエンジンとデータ分布に依存するため、インデックスを有効にしてもクエリが速くなるとは限りません。リーダーは、これらのオプションのインデックスを使わずにファイルを読み取ることもできます。これらの設定によって Parquet の形式バージョンやデータページのバージョンが変わることはありません。

## ブルームフィルターの書き込み（開発版） {#writing-bloom-filters-dev-version}

下流のリーダーが等値述語や `IN` 述語を使って行グループをスキップできる場合は、ブルームフィルターの出力を有効にします。OUTFILE ステートメントの実行、書き込み可能なファイルテーブル値関数へのデータ挿入、または Parquet 形式で保存される Hive や Iceberg のテーブルへのデータ挿入の前に、以下のセッション変数を設定します。この設定は、新しく書き込むファイルにのみ適用されます。

| 変数 | 型 | デフォルト値 | 動作 |
| --- | --- | --- | --- |
| `enable_parquet_write_bloom_filter` | ブール値 | `false` | 各行グループの対象となる物理リーフ列に、標準の Parquet ブルームフィルターを書き込みます。ARRAY、MAP、STRUCT にネストされたリーフ列も含まれます。BOOLEAN 列と従来の INT96 列は対象外です。 |

たとえば、[OUTFILE](../../data-operate/export/outfile.md) の説明に従って、書き込み可能な S3 バケットと認証情報を用意します。以下の例のストレージ設定のプレースホルダーを置き換え、ブルームフィルターを有効にしてエクスポートします。

```sql
SET enable_parquet_write_bloom_filter = true;

SELECT 1 AS id, 'example' AS label
INTO OUTFILE 's3://example-bucket/export/bloom_result_'
FORMAT AS PARQUET
PROPERTIES (
    "s3.endpoint" = "https://s3.example.com",
    "s3.region" = "us-east-1",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>"
);

SET enable_parquet_write_bloom_filter = false;
```

新しいファイルには、各行グループの対象列ごとにブルームフィルターが含まれます。最後の `SET` は、現在のセッションでの以降の書き込みに対してデフォルト値を復元します。書き込み済みのファイルからフィルターが削除されることはありません。書き込み先が Parquet 形式で書き込むように設定されている場合は、`INSERT INTO` または `INSERT OVERWRITE` の前にも同じ設定を適用できます。

辞書エンコーディングを維持した場合、プレーンエンコーディングにフォールバックした場合、辞書エンコーディングを無効にした場合のいずれでも、ブルームフィルターを使用できます。ブルームフィルターを使うために辞書を無効にする必要はなく、上記のページインデックスの書き込み設定とも独立しています。NULL 値はブルームフィルターに挿入されません。Doris の読み取り側では、`enable_parquet_filter_by_bloom_filter` でフィルターを使用するかどうかを個別に制御します。出力を有効にしても、リーダーでの使用は強制されません。このオプションのブルームフィルターのメタデータを無視するリーダーでも、ファイルを読み取れます。

このオプションは、たとえば辞書がオーバーフローした高カーディナリティの列に対する等値述語など、必要な場合に限って有効にします。書き込み処理では、想定する一意な値の数のデフォルトを 1,048,576、目標偽陽性率を 0.05 とし、すべての値が NULL の列も含め、行グループごとに対象のリーフ列あたり約 1 MiB を割り当てます。ブルームフィルターのバッファは、ファイルが閉じられるまで行グループをまたいで蓄積され、クエリのメモリ使用量として計上されます。このため、列数の多いスキーマや行グループが多いファイルでは、メモリ使用量が大幅に増えることがあります。フィルターを付けるとハッシュ計算が増え、ファイルサイズも大きくなります。読み取りが速くなるとは限りません。このバージョンには、対象列の選択、ブルームフィルターのサイズ調整、ファイルごとに独立したブルームフィルター用メモリ上限の設定はありません。

## パラメーター {#parameters}

### タイムスタンプと日付の互換性（4.1.5 以降） {#timestamp-and-date-compatibility}

4.1.5 以降、Parquet の読み取りと書き込みでは、壁時計時刻と時点の区別が維持されます。タイムゾーンを持たない論理タイムスタンプは `DATETIME` に、`isAdjustedToUTC=true` の論理タイムスタンプは `TIMESTAMPTZ` にマッピングされます。後者については、カタログの互換性プロパティを使っても、ファイル TVF で `enable_mapping_timestamp_tz=false` を指定しても、`DATETIME` へのマッピングには戻せません。

Parquet の INT96 にはタイムゾーンのアノテーションがなく、`DATETIME(6)` と推論されます。Hive カタログとファイル TVF では、オプションの `hive.parquet.time-zone` プロパティで、INT96 の書き込み時のタイムゾーンを指定できます。デフォルト値は空文字列で、この場合は壁時計時刻が保持されます。IANA タイムゾーン、または `-12:00` から `+14:00` までの UTC オフセットを指定します。`UTC` と `GMT` は指定できます。`CST` や `PRC` などの短い別名は指定できません。書き込み時のタイムゾーンが分かっている場合に限り、たとえば `"hive.parquet.time-zone" = "Asia/Shanghai"` のように設定します。

4.1.5 以降、`enable_int96_timestamps` は Outfile と Export でデフォルトが `false` になり、論理型がタイムスタンプの INT64 値が書き込まれます。読み取り側が INT96 を必要とする場合に限り、`true` に設定してください。Hive テーブルへの書き込みでは、互換性の設定が異なります。[Hive カタログ](../catalogs/hive-catalog.mdx)を参照してください。

Doris の旧エンコーディングで書き込まれ、`0000-01-01` から `0000-02-28` までの範囲の日付を含む DATE ファイルは、書き込み元に応じた移行が必要です。リーダーをアップグレードするだけでは修復できません。[ゼロ年の DATE ファイルの移行](../../admin-manual/cluster-management/upgrade.md#year-zero-date-file-migration)を参照してください。

### セッション変数 {#session-variables}

* `enable_parquet_lazy_mat` (2.1+, 3.0+)

    Parquet リーダーで遅延マテリアライゼーションを有効にするかどうかを制御します。デフォルト値は true です。

* `hive_parquet_use_column_names` (2.1.6+, 3.0.3+)

    Hive テーブルの Parquet データを読み取る際、Doris はデフォルトで、Hive テーブルの列と同じ名前を持つ Parquet ファイルの列からデータを読み取ります。この変数を `false` に設定すると、Doris は列名に関係なく、Hive テーブルの列順に従って Parquet ファイルからデータを読み取ります。Hive の `parquet.column.index.access` 変数と同様の動作です。このパラメーターは最上位の列名にのみ適用され、Struct 内の列には適用されません。

### BE 設定 {#be-configuration}

* `parquet_metadata_size_limit` (4.1.5 以降)

    ネイティブ Parquet V2 リーダーで扱える、シリアライズ済みフッターメタデータの最大サイズです。デフォルト値は `268435456` バイト（256 MiB）です。値は `0` より大きい必要があり、動的に変更できます。ページヘッダーの上限は別に設定されます。この上限を超えると、`Parquet v2 footer size ... exceeds metadata limit ...` が返されます。[BE 設定](../../admin-manual/config/be-config.md#parquet_metadata_size_limit)を参照してください。

* `enable_parquet_page_index` (2.1.5+, 3.0+)

    Parquet リーダーがページインデックスを使ってデータをフィルタリングするかどうかを制御します。この設定は、ページインデックスによるフィルタリングで誤った結果が生じた場合のデバッグ専用です。デフォルト値は false です。

* `parquet_header_max_size_mb` (2.1+, 3.0+)

    Parquet のページヘッダーを読み取る際に割り当てるバッファの最大サイズです。デフォルト値は 1M です。

* `parquet_rowgroup_max_buffer_mb` (2.1+, 3.0+)

    Parquet の行グループを読み取る際に割り当てるバッファの最大サイズです。デフォルト値は 128M です。

* `parquet_column_max_buffer_mb` (2.1+, 3.0+)

    Parquet の行グループ内の列を読み取る際に割り当てるバッファの最大サイズです。デフォルト値は 8M です。
