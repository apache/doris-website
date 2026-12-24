---
{
    "title": "ORC | ファイル形式",
    "language": "ja",
    "description": "このドキュメントでは、Doris での ORC ファイルの読み取りと書き込みのサポートについて説明します。対象となる機能は次のとおりです。",
    "sidebar_label": "ORC"
}
---

# ORC {#orc}

このドキュメントでは、Doris での ORC ファイルの読み取りと書き込みのサポートについて説明します。対象となる機能は次のとおりです。

* Catalog でのデータの読み取りと書き込み。
* テーブル値関数によるデータの読み取り。
* Broker Load によるデータの読み取り。
* Export 時のデータの書き込み。
* Outfile によるデータの書き込み。

## タイムスタンプの小数秒精度 {#timestamp-fractional-second-precision}

ORC のタイムスタンプはナノ秒まで格納できます。Doris の `DATETIMEV2` と `TIMESTAMPTZ` はマイクロ秒までサポートします。FileScannerV2 は、Catalog のスキャン、テーブル値関数、Broker Load で、ORC の小数秒を四捨五入（half up）で最も近いマイクロ秒に丸めます。

| ORC の値 | Doris の値 |
|---|---|
| `2024-01-01 00:00:00.123456499` | `2024-01-01 00:00:00.123456` |
| `2024-01-01 00:00:00.123456500` | `2024-01-01 00:00:00.123457` |
| `2024-01-01 00:00:00.999999500` | `2024-01-01 00:00:01.000000` |

`DATETIMEV2` と `TIMESTAMPTZ` の両方へのマッピングにこの規則が適用され、次の秒への繰り上がりも処理されます。行のデコード、統計情報の変換、述語のプッシュダウンでは、同じ境界を使用します。ORC の統計情報の精度が丸め後の境界を正確に表すのに足りない場合、Doris はプルーニングの境界を安全側に広げます。`!=` などのタイムスタンプに対する述語を安全に表現できない場合、Doris は該当する検索引数を使わず、デコードした行に対して述語を評価します。その述語で除外できる行は減る可能性がありますが、有効な行が誤って除外されるのを防げます。

## UUID 型のマッピング {#uuid-type-mapping}

Doris は `UUID` 列を、ARRAY、MAP、STRUCT 内にネストされた UUID 要素も含め、正規形式の 16 バイトの値をビッグエンディアンで格納する `BINARY` として書き込みます。ネイティブ UUID であることを示す `doris.logical_type=uuid` 属性も付与します。ORC には標準の UUID 型がないため、Doris 以外のツールでは、UUID としての意味を持たない通常のバイナリ列として扱われます。OUTFILE で ORC の `schema` プロパティを明示的に指定する場合、UUID 列は `binary` として宣言してください。`string` などの別の型は指定できません。

`BINARY` 列に `doris.logical_type=uuid` 属性が付いている場合、両方のファイルリーダーで、ネストされた要素も含めてネイティブ UUID 型が復元されます。この場合、テーブル値関数は列の型を `uuid`、`array<uuid>`、または `struct<k:uuid>` として返します。開発版では、この属性がない `BINARY` は `VARBINARY` にマッピングされます。`STRING` は `STRING` のままです。

OUTFILE と EXPORT での UUID の出力型マッピングの詳細は、[エクスポートファイルの列型マッピング](../../data-operate/export/export-overview.md#column-type-mapping-for-exported-files)を参照してください。

## サポートされる圧縮形式 {#supported-compression-formats}

### 読み取り {#reading}

既存のファイルを読み取る際は、以下のコーデックをサポートします。

* uncompressed
* snappy
* lz4
* zstd
* lzo
* zlib

### 書き込み {#writing}

| 書き込み方法 | サポートされるコーデック |
| --- | --- |
| Hive / Iceberg Catalog | `plain`、`snappy`、`zlib`、`zstd`、`lz4`（4.1.3 以降） |
| OUTFILE / EXPORT | `plain`、`snappy`、`zlib`、`zstd` |

`plain` は非圧縮を表します。Catalog への書き込みの設定方法とデフォルト値は、[Hive Catalog](../catalogs/hive-catalog.mdx) と [Iceberg Catalog](../catalogs/iceberg-catalog.mdx) を参照してください。OUTFILE / EXPORT では、`compress_type` プロパティでコーデックを選択します。

## パラメータ {#parameters}

### タイムスタンプと日付の互換性（4.1.5 以降） {#timestamp-and-date-compatibility-since-415}

4.1.5 以降、ORC の `TIMESTAMP` はタイムゾーンを持たない壁時計時刻を表し、`TIMESTAMP_INSTANT` は特定の時点を表して `TIMESTAMPTZ` にマッピングされます。読み取り時にはナノ秒をマイクロ秒に丸めます。範囲外の値や無効なナノ秒値はエラーになります。

ORC に書き込む際、Unix エポックの直前にある小数秒付きの負のタイムスタンプの一部は、データを失わずに表現できません。Doris は `ORC cannot represent pre-epoch timestamp fractions in [-0.999, 0) seconds without data loss; use Parquet for these values` を返します。このような値を含むデータには Parquet を使用してください。

Doris の旧エンコーディングで書き込まれた DATE ファイルに `0000-01-01` から `0000-02-28` までの日付が含まれている場合は、明示的に移行する必要があります。[西暦ゼロ年の DATE ファイルの移行](../../admin-manual/cluster-management/upgrade.md#year-zero-date-file-migration)を参照してください。

### セッション変数 {#session-variables}

* `enable_orc_lazy_mat` (2.1+, 3.0+)

    ORC リーダーで遅延マテリアライゼーションを有効にするかどうかを制御します。デフォルトは true です。

* `hive_orc_use_column_names` (2.1.6+, 3.0.3+)

    Hive テーブルから ORC データ型を読み取る際、Doris はデフォルトで、Hive テーブルの列と同じ名前の列を ORC ファイルから読み取ります。この変数を `false` に設定すると、列名に関係なく、Hive テーブルの列順に従って ORC ファイルからデータを読み取ります。この動作は Hive の `orc.force.positional.evolution` 変数と同様です。このパラメータが適用されるのは最上位の列名だけで、Struct 内の列には適用されません。

* `orc_tiny_stripe_threshold_bytes` (2.1.8+, 3.0.3+)

    ORC ファイル内の Stripe のサイズが `orc_tiny_stripe_threshold` 未満の場合、その Stripe は Tiny Stripe とみなされます。複数の Tiny Stripe が連続している場合は、それらを一度に読み取り、IO 操作の回数を減らします。この最適化を無効にするには、この値を 0 に設定します。デフォルトは 8M です。

* `orc_once_max_read_bytes` (2.1.8+, 3.0.3+)

    Tiny Stripe の読み取り最適化を使用すると、複数の Tiny Stripe の読み取りが単一の IO 操作にまとめられます。このパラメータは、各 IO リクエストの最大バイト数を制御します。この値を `orc_tiny_stripe_threshold` より小さく設定しないでください。デフォルトは 8M です。

* `orc_max_merge_distance_bytes` (2.1.8+, 3.0.3+)

    Tiny Stripe の読み取り最適化では、読み取る二つの Tiny Stripe が隣接していない場合があります。二つの Tiny Stripe の間隔がこのパラメータの値を超えると、読み取りは単一の IO 操作にまとめられません。デフォルトは 1M です。

* `orc_tiny_stripe_amplification_factor` (3.1.0+)

    ORC ファイルに多数の列があり、クエリで使う列が少ない場合、Tiny Stripe の最適化によって読み取り量が大幅に増えることがあります。Stripe 全体のバイト数に対する実際に読み取るバイト数の割合がこのパラメータの値を超えると、Tiny Stripe の読み取り最適化が適用されます。デフォルト値は 0.4、最小値は 0 です。

* `check_orc_init_sargs_success` (3.1.0+)

    デバッグ用の変数で、ORC の述語のプッシュダウンが成功したかどうかを確認します。デフォルトは false です。

### BE の設定 {#be-configuration}

* `orc_natural_read_size_mb` (2.1+, 3.0+)

    ORC リーダーが一度に読み取る最大バイト数です。デフォルトは 8 MB です。
