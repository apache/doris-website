---
{
    "title": "OLake",
    "language": "ja",
    "description": "OLake Go は、業務データベースの内容を Amazon S3 上の Apache Iceberg テーブルまたは Parquet ファイルに複製するオープンソースの EL（抽出・ロード）プラットフォームです。Apache Doris では、Iceberg Catalog を通じて OLake Go が作成した Iceberg テーブルをクエリできます。"
}
---

[OLake Go](https://olake.io/) は、業務データベースとオープンなレイクハウスストレージをつなぐ、高性能なオープンソースの EL（抽出・ロード）プラットフォームです。データを Amazon S3 上の Apache Iceberg テーブルまたは Parquet ファイルに書き込みます。増分同期、変更データキャプチャ（CDC）、同期状態を保存して中断箇所から再開する機能を備えており、Web UI と CLI の両方から利用できます。

ソースには、PostgreSQL や MySQL などのリレーショナルデータベース、MongoDB などのドキュメントストアのほか、Kafka や S3 も利用できます。書き込み先に Iceberg を選択すると、OLake Go はオブジェクトストレージ上の Iceberg テーブルにデータを書き込み、AWS Glue、Hive Metastore、REST カタログなどの Iceberg カタログにテーブルを登録します。対応するソースとカタログの一覧は、[OLake ドキュメント](https://olake.io/docs/)を参照してください。

## Apache Doris との連携 {#apache-doris-integration}

Apache Doris は Iceberg Catalog を通じて Iceberg テーブルを読み取ります。OLake Go が複製したデータを Doris でクエリするには、両方のシステムが対応する Iceberg カタログを選び、同じメタデータサービスに接続する Iceberg Catalog を Doris に作成します。Doris はオブジェクトストレージから複製済みの Iceberg テーブルを直接読み取るため、データを移動したり、さらにコピーを作成したりする必要はありません。

- Doris 3.x および 4.x では、位置削除ファイル（position delete）と等値削除ファイル（equality delete）を読み取れます。
- 削除ベクトルを使用するには、Apache Doris 4.1.0 以降が必要です。

Doris の設定例は [Iceberg Catalog](../../lakehouse/catalogs/iceberg-catalog.mdx) を参照してください。OLake Go に対応するカタログと削除形式は、[OLake Go と Apache Doris の連携ガイド](https://olake.io/docs/integrations/doris/)を参照してください。

## 関連情報 {#learn-more}

- [OLake 公式サイト](https://olake.io/)
- [OLake Go の GitHub リポジトリ](https://github.com/datazip-inc/olake-go)
- [OLake ドキュメント](https://olake.io/docs/)
