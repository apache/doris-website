---
{
    "title": "Text/CSV/JSON",
    "language": "ja",
    "description": "このドキュメントでは、Doris がサポートするテキストファイル形式の読み取りと書き込みについて説明します。"
}
---

このドキュメントでは、Doris がサポートするテキストファイル形式の読み取りと書き込みについて説明します。

## Text/CSV {#textcsv}

* カタログ

  `org.apache.hadoop.mapred.TextInputFormat` 形式の Hive テーブルを読み取れます。

  次の SerDe をサポートしています。

  - `org.apache.hadoop.hive.serde2.lazy.LazySimpleSerDe`
  - `org.apache.hadoop.hive.serde2.OpenCSVSerde`（2.1.7 以降）
  - `org.apache.hadoop.hive.serde2.MultiDelimitSerDe`（3.1.0 以降）

* テーブル値関数

* インポート

  インポート機能は Text/CSV 形式に対応しています。詳しくは、インポートのドキュメントを参照してください。

* エクスポート

  エクスポート機能は Text/CSV 形式に対応しています。詳しくは、エクスポートのドキュメントを参照してください。

### 対応する圧縮形式 {#supported-compression-formats}

既存のファイルを読み取る際は、次の圧縮形式に対応しています。

* 非圧縮
* gzip
* deflate
* bzip2
* zstd
* lz4
* snappy
* lzo

Hive の Text 形式のテーブルへの書き込みでは、`plain`、`gzip`、`bzip2`、`zstd`、`lz4`、`snappy` を使用できます。デフォルトは `plain` です。Doris でテーブルを作成する際は `compression` プロパティを使用し、既存のテーブルに書き込む際は Hive のテーブルプロパティ `text.compression` を使用します。

## JSON {#json}

### カタログ {#catalog}

- `org.apache.hadoop.hive.serde2.JsonSerDe`（3.0.4 以降）

- `org.apache.hive.hcatalog.data.JsonSerDe`（3.0.4 以降）

  1. プリミティブ型と複合型の両方をサポートしています。
  2. `timestamp.formats` は SERDEPROPERTIES としてサポートされていません。

- [`org.openx.data.jsonserde.JsonSerDe`](https://github.com/rcongiu/Hive-JSON-Serde) を使用する Hive テーブル（3.0.6 以降）

  1. プリミティブ型と複合型の両方をサポートしています。
  2. SERDEPROPERTIES のうち、[`ignore.malformed.json`](https://github.com/rcongiu/Hive-JSON-Serde?tab=readme-ov-file#importing-malformed-data) のみをサポートしており、動作はこの JsonSerDe と同じです。他の SERDEPROPERTIES を指定しても効果はありません。
  3. [`Using Arrays`](https://github.com/rcongiu/Hive-JSON-Serde?tab=readme-ov-file#using-arrays)（Text/CSV 形式と同様に、すべての列のデータを単一の配列に格納する機能）はサポートしていません。
  4. [`Promoting a Scalar to an Array`](https://github.com/rcongiu/Hive-JSON-Serde?tab=readme-ov-file#promoting-a-scalar-to-an-array)（スカラー値を一つの要素を持つ配列に変換する機能）はサポートしていません。
  5. デフォルトでは、Doris はテーブルのスキーマを正しく認識できます。ただし、一部のパラメータに対応していないため、スキーマの自動認識に失敗する場合があります。その場合は、`read_hive_json_in_one_column = true` を設定すると、JSON の行全体を最初の列に格納し、元のデータをすべて読み取れます。その後、ユーザーが手動でデータを処理できます。この機能を使用するには、最初の列のデータ型が `String` である必要があります。

### インポート {#import}

インポート機能は JSON 形式に対応しています。詳しくは、インポートのドキュメントを参照してください。

## 文字セット {#character-set}

現在、Doris がサポートする文字エンコーディングは UTF-8 のみです。ただし、Hive の Text 形式のテーブルなどには、UTF-8 以外でエンコードされたデータが含まれる場合があります。このようなデータの読み取りは失敗し、次のエラーが発生します。

```text
Only support csv data in utf8 codec
```

この場合は、次のようにセッション変数を設定できます。

```text
SET enable_text_validate_utf8 = false
```

この設定により、UTF-8 のエンコーディングチェックをスキップして、このデータを読み取れるようになります。このパラメータはチェックをスキップするだけなので、UTF-8 以外でエンコードされた内容は文字化けしたまま表示されます。

このパラメータはバージョン 3.0.4 以降でサポートされています。
