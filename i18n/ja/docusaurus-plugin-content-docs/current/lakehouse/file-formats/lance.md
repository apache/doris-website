---
{
    "title": "Lance | ファイル形式",
    "language": "ja",
    "description": "このドキュメントでは、Apache Doris での Lance ファイル形式の読み取りサポートについて説明します。",
    "sidebar_label": "Lance"
}
---

# Lance {#lance}

:::note
Apache Doris 4.2 以降で Lance をサポートしています。
:::

[Lance](https://docs.lancedb.com/lance) は、分析や AI ワークロード向けに設計された列指向のデータ形式です。Doris では、Lance Catalog またはテーブル値関数（TVF）の `s3()` と `local()` を使って Lance データセットを読み取れます。

Lance のデータ型の対応関係については、[Doris のデータ型マッピング](../catalogs/lance-catalog/doris-type-mapping.md)を参照してください。

## サポートされる機能 {#supported-features}

| 機能 | サポート状況 |
|---|---|
| Lance Catalog | Filesystem Catalog と REST Catalog に対応 |
| ファイル TVF | `s3()` と `local()` に対応 |
| スキーマ推論と列プルーニング | 対応 |
| フラグメントの並列スキャン | Catalog 経由のクエリと S3 TVF で対応 |
| 述語プッシュダウン | 互換性のあるスカラー述語に対応 |
| ベクトル検索 | `vector_search()` で Lance のベクトルインデックスを使った検索とフラット検索に対応 |
| Lance への書き込み | 非対応 |
| タイムトラベル | Lance Catalog で対応。ファイル TVF は現在のバージョンのみ読み取り可能 |
| 全文検索 | `full_text_search()` で既存の Lance FTS インデックスを利用可能 |
| ハイブリッド検索 | 非対応 |

Catalog の設定、述語プッシュダウン、ベクトル検索、全文検索の詳細については、[Lance Catalog](../catalogs/lance-catalog.mdx) を参照してください。

## ファイル TVF を使った Lance データセットへのクエリ {#query-a-lance-dataset-with-a-file-tvf}

`uri` または `file_path` には、**一つの Lance データセットのルートディレクトリ**を直接指定する必要があります。`data/*.lance` のような内部ファイルは指定できません。

次の例では、S3 互換のオブジェクトストレージから Lance データセットを読み取ります。

```sql
SELECT user_id, name
FROM s3(
    "uri" = "s3://my-bucket/lance/user_profiles.lance",
    "s3.endpoint" = "http://127.0.0.1:9000",
    "s3.access_key" = "admin",
    "s3.secret_key" = "password",
    "s3.region" = "us-east-1",
    "use_path_style" = "true",
    "format" = "lance"
)
WHERE user_id > 100;
```

ローカルのデータセットを読み取るには、`local()` を使用し、`file_path` でデータセットのルートディレクトリを、`backend_id` で対象の BE を指定します。Doris は `file_path` をそのまま Lance Reader に渡します。`user_files_secure_path` をパスの先頭に追加することも、パスを Glob として展開することもありません。絶対パスの使用を推奨します。

## 制限事項 {#limitations}

- Lance のファイル TVF は読み取り専用です。開発版の Catalog における UUID スキーマの作成と ALTER の制約については、[Lance Catalog](../catalogs/lance-catalog.mdx#uuid-table-creation) を参照してください。ファイル TVF 経由のデータ書き込みは引き続き非対応です。
- Lance 形式に対応するのは `s3()` と `local()` のみです。HDFS や HTTP など、その他のファイル TVF は非対応です。
- 一つの TVF パスで指定できる Lance データセットは一つだけです。`path_partition_keys` は非対応です。
- ファイル TVF のクエリは、データセットの現在のバージョンを読み取ります。過去のバージョンを指定する場合やタイムトラベルを行う場合は、[Lance Catalog](../catalogs/lance-catalog.mdx#time-travel) を使用してください。
- ローカル TVF では、スキーマの検出時とクエリの実行時に、それぞれ独立してデータセットの最新バージョンを開きます。ローカル TVF のクエリの解析中や実行中は、データセットの変更を避けてください。

## 参考資料 {#references}

- [Lance Catalog](../catalogs/lance-catalog.mdx)
- [Lance 形式のドキュメント](https://docs.lancedb.com/lance)
