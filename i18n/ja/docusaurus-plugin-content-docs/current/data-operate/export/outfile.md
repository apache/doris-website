---
{
    "title": "SELECT INTO OUTFILE",
    "language": "ja",
    "description": "SELECT INTO OUTFILE を使用して、Doris のクエリ結果を S3、HDFS などのストレージに同期エクスポートする方法を、Parquet、ORC、CSV の例とともに説明します。",
    "keywords": [
        "SELECT INTO OUTFILE",
        "Doris のエクスポート",
        "クエリ結果のエクスポート",
        "S3 へのエクスポート",
        "HDFS へのエクスポート",
        "Parquet 形式でのエクスポート",
        "ORC 形式でのエクスポート",
        "CSV 形式でのエクスポート",
        "並列エクスポート",
        "enable_parallel_outfile",
        "max_file_size",
        "success_file_name"
    ]
}
---

<!-- Knowledge type: Operation steps / Configuration parameters -->
<!-- Applicable scenarios: Data export / Query result persistence / Offline analysis data delivery -->

このドキュメントでは、`SELECT INTO OUTFILE` コマンドを使用して、Doris のクエリ結果を指定したファイル形式でオブジェクトストレージまたは HDFS に同期エクスポートする方法を説明します。

`SELECT INTO OUTFILE` は、Doris が提供する**同期エクスポートコマンド**です。`SELECT` クエリの結果を Parquet、ORC、CSV などの形式でオブジェクトストレージ（S3/COS/OSS/OBS/GCS）または HDFS に書き出します。コマンドが結果を返した時点で、エクスポート処理は完了しています。

- 成功時は、エクスポートされたファイルの数、サイズ、パスなどの情報を返します。
- 失敗時は、エラーメッセージを返します。

> `SELECT INTO OUTFILE` と `EXPORT` の使い分けについては、[エクスポートの概要](./export-overview.md)を参照してください。
> コマンドの詳細については、[SELECT INTO OUTFILE の構文](../../sql-manual/sql-statements/data-modification/load-and-export/OUTFILE)を参照してください。

## 適用シナリオ {#applicable-scenarios}

<!-- Knowledge type: Architecture selection decision -->

`SELECT INTO OUTFILE` は、次のようなデータエクスポートに適しています。

| シナリオの種類 | 説明 |
| ----------------- | -------------------------------------------------------------------------------------------- |
| 複雑な演算を伴うエクスポート | エクスポートするデータに、フィルタリング、集計、結合（JOIN）などの複雑な処理が必要な場合。 |
| 同期タスク | 業務フローの後続処理を開始する前に、エクスポートの完了を待つ必要がある場合。 |

### 制限事項 {#limitations}

- 圧縮テキスト形式でのエクスポートはサポートされていません。
- バージョン 2.1 のパイプラインエンジンは、並列エクスポートをサポートしていません。

## 機能概要 {#capability-overview}

<!-- Knowledge type: Configuration parameters -->

### サポート対象のエクスポート先 {#supported-storage-locations}

| ストレージの種類 | サポート内容 |
| ---------------------- | --------------------------------------------------------- |
| オブジェクトストレージ | Amazon S3、Tencent Cloud COS、Alibaba Cloud OSS、Huawei Cloud OBS、Google GCS |
| 分散ファイルシステム | HDFS |
| ローカルファイルシステム | デバッグ専用。手動で有効にする必要があります（付録を参照）。 |

### サポート対象のファイル形式 {#supported-file-formats}

- Parquet
- ORC
- csv
- csv\_with\_names
- csv\_with\_names\_and\_types

## クイックスタート {#quick-start}

<!-- Knowledge type: Operation steps -->

### ステップ 1. テーブルの作成とデータロード {#step-1-create-a-table-and-load-data}

```sql
CREATE TABLE IF NOT EXISTS tbl (
    `c1` int(11) NULL,
    `c2` string NULL,
    `c3` bigint NULL
)
DISTRIBUTED BY HASH(c1) BUCKETS 20
PROPERTIES("replication_num" = "1");

insert into tbl values
    (1, 'doris', 18),
    (2, 'nereids', 20),
    (3, 'pipelibe', 99999),
    (4, 'Apache', 122123455),
    (5, null, null);
```

### ステップ 2. HDFS へのエクスポート {#step-2-export-to-hdfs}

クエリ結果を Parquet 形式で `hdfs://path/to/` ディレクトリにエクスポートします。

```sql
SELECT c1, c2, c3 FROM tbl
INTO OUTFILE "hdfs://ip:port/path/to/result_"
FORMAT AS PARQUET
PROPERTIES
(
    "fs.defaultFS" = "hdfs://ip:port",
    "hadoop.username" = "hadoop"
);
```

### ステップ 3. オブジェクトストレージへのエクスポート {#step-3-export-to-object-storage}

クエリ結果を ORC 形式で `s3://bucket/export/` ディレクトリにエクスポートします。`ak` と `sk` などのアクセス認証情報を指定する必要があります。

```sql
SELECT * FROM tbl
INTO OUTFILE "s3://bucket/export/result_"
FORMAT AS ORC
PROPERTIES(
    "s3.endpoint" = "xxxxx",
    "s3.region" = "xxxxx",
    "s3.secret_key"="xxxx",
    "s3.access_key" = "xxxxx"
);
```

## 高度な機能 {#advanced-capabilities}

### 並列エクスポートの有効化（エクスポート効率の向上） {#enable-parallel-export-improve-export-efficiency}

<!-- Applicable scenarios: Large data volume export / Performance tuning -->

セッション変数 `enable_parallel_outfile` で並列エクスポートを有効にします。

```sql
SET enable_parallel_outfile=true;
```

| 項目 | 説明 |
| ------------------ | ---------------------------------------------------------------------------- |
| 動作の仕組み | 複数の BE ノードと複数のスレッドを使用して、結果データを並列にエクスポートします。 |
| 利点 | エクスポート全体の効率が大幅に向上します。 |
| 副作用 | 生成されるファイルの数が増える場合があります。 |
| 適用されない条件 | グローバルソートを含むクエリでは、このパラメーターを有効にしても並列エクスポートは適用されません。 |
| 適用の確認方法 | エクスポートコマンドが返す結果が一行を超えていれば、並列エクスポートが適用されています。 |

## 代表的なシナリオと実行例 {#typical-scenario-examples}

### シナリオ 1. 高可用性を有効にした HDFS クラスターへのエクスポート {#scenario-1-export-to-an-hdfs-cluster-with-high-availability-enabled}

<!-- Applicable scenarios: HA HDFS environment -->

HDFS で HA が有効になっている場合は、ネームサービスと NameNode に関する設定も指定する必要があります。

```sql
SELECT c1, c2, c3 FROM tbl
INTO OUTFILE "hdfs://HDFS8000871/path/to/result_"
FORMAT AS PARQUET
PROPERTIES
(
    "fs.defaultFS" = "hdfs://HDFS8000871",
    "hadoop.username" = "hadoop",
    "dfs.nameservices" = "your-nameservices",
    "dfs.ha.namenodes.your-nameservices" = "nn1,nn2",
    "dfs.namenode.rpc-address.HDFS8000871.nn1" = "ip:port",
    "dfs.namenode.rpc-address.HDFS8000871.nn2" = "ip:port",
    "dfs.client.failover.proxy.provider.HDFS8000871" = "org.apache.hadoop.hdfs.server.namenode.ha.ConfiguredFailoverProxyProvider"
);
```

### シナリオ 2. HA と Kerberos 認証を有効にした HDFS クラスターへのエクスポート {#scenario-2-export-to-an-hdfs-cluster-with-ha-and-kerberos-authentication-enabled}

<!-- Applicable scenarios: Kerberos secure authentication environment -->

HDFS クラスターで高可用性と Kerberos 認証の両方が有効になっている場合は、次の SQL を参照してください。

```sql
SELECT * FROM tbl
INTO OUTFILE "hdfs://path/to/result_"
FORMAT AS PARQUET
PROPERTIES
(
    "fs.defaultFS"="hdfs://hacluster/",
    "hadoop.username" = "hadoop",
    "dfs.nameservices"="hacluster",
    "dfs.ha.namenodes.hacluster"="n1,n2",
    "dfs.namenode.rpc-address.hacluster.n1"="192.168.0.1:8020",
    "dfs.namenode.rpc-address.hacluster.n2"="192.168.0.2:8020",
    "dfs.client.failover.proxy.provider.hacluster"="org.apache.hadoop.hdfs.server.namenode.ha.ConfiguredFailoverProxyProvider",
    "dfs.namenode.kerberos.principal"="hadoop/_HOST@REALM.COM",
    "hadoop.security.authentication"="kerberos",
    "hadoop.kerberos.principal"="doris_test@REALM.COM",
    "hadoop.kerberos.keytab"="/path/to/doris_test.keytab"
);
```

### シナリオ 3. エクスポート成功を示すマーカーファイルの生成 {#scenario-3-generate-an-export-success-marker-file}

<!-- Applicable scenarios: Synchronous task integrity verification / Avoiding unknown status caused by network disconnection -->

**背景**　`SELECT INTO OUTFILE` は同期コマンドです。SQL の実行中に接続が切断されると、エクスポートが完了したかどうかを判断できません。

**解決方法**　`success_file_name` パラメーターを使用します。エクスポートが成功すると、Hive の `_SUCCESS` に相当するマーカーファイルがディレクトリに生成されます。このファイルの有無で、エクスポートが完全に完了したかどうかを確認できます。

次の例では、クエリ結果を CSV 形式で S3 にエクスポートし、完了後に `SUCCESS` という名前のマーカーファイルを生成します。

```sql
SELECT k1,k2,v1 FROM tbl1 LIMIT 100000
INTO OUTFILE "s3://bucket/export/result_"
FORMAT AS CSV
PROPERTIES
(
    "s3.endpoint" = "xxxxx",
    "s3.region" = "xxxxx",
    "s3.secret_key"="xxxx",
    "s3.access_key" = "xxxxx",
    "column_separator" = ",",
    "line_delimiter" = "\n",
    "success_file_name" = "SUCCESS"
);
```

### シナリオ 4. エクスポート前の出力先ディレクトリのクリア {#scenario-4-clear-the-target-directory-before-export}

<!-- Applicable scenarios: Overwrite-style export / Periodic full replacement -->

`delete_existing_files` パラメーターを使用すると、エクスポート前に出力先ディレクトリの既存ファイルを削除できます。

```sql
SELECT * FROM tbl1
INTO OUTFILE "s3://bucket/export/result_"
FORMAT AS CSV
PROPERTIES
(
    "s3.endpoint" = "xxxxx",
    "s3.region" = "xxxxx",
    "s3.secret_key"="xxxx",
    "s3.access_key" = "xxxxx",
    "column_separator" = ",",
    "line_delimiter" = "\n",
    "delete_existing_files" = "true"
);
```

**条件とリスク**

| 項目 | 説明 |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| 動作 | 最初に `s3://bucket/export/` 配下のすべてのファイルとサブディレクトリを削除し、その後でデータをエクスポートします。 |
| 有効化の条件 | `enable_delete_existing_files = true` の設定を `fe.conf` に追加し、FE を再起動する必要があります。 |
| リスク | この操作では外部システムのデータを削除します。リスクの高い操作であるため、外部システムのアクセス権限とデータの安全性は利用者自身で確保してください。 |

### シナリオ 5. エクスポートファイル一つあたりのサイズの制御 {#scenario-5-control-the-size-of-a-single-exported-file}

`max_file_size` パラメーターで、エクスポートファイルごとの最大サイズを制御します。

```sql
SELECT * FROM tbl
INTO OUTFILE "s3://path/to/result_"
FORMAT AS ORC
PROPERTIES(
    "s3.endpoint" = "xxxxx",
    "s3.region" = "xxxxx",
    "s3.secret_key"="xxxx",
    "s3.access_key" = "xxxxx",
    "max_file_size" = "2048MB"
);
```

**注意事項**

- 最終的に生成されるデータが 2 GB 以下の場合、ファイルは一つだけ生成されます。
- 2 GB を超える場合、データは複数のファイルに分割されます。
- ファイル分割では、一行分のデータ全体が単一のファイルに収まることが保証されます。そのため、実際のファイルサイズが `max_file_size` と厳密に一致するとは限りません。

### シナリオ 6. 連番順でのファイルの並べ替え {#scenario-6-sort-files-by-sequence-number}

4.1.6（4.1 系）および 4.2.0（4.2 系）以降では、後続のツールがファイル名を辞書順で並べ替える場合に、`file_name_padding` で連番の先頭をゼロ埋めできます。たとえば、接頭辞が同じ場合に `_10.csv` が `_2.csv` より前に並ぶのを防げます。設定できる値は 0 から 10 までの整数で、デフォルトは 0（ゼロ埋めなし）です。

エクスポート権限を持つアカウントを使用します。パス、リージョン、認証情報は、書き込み可能な S3 の出力先に合わせて置き換えてください。

```sql
SELECT 7 AS id
INTO OUTFILE "s3://bucket/export/part_"
FORMAT AS CSV
PROPERTIES (
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.region" = "us-east-1",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>",
    "file_name_padding" = "5"
);
```

`7` を含む最初のファイルの名前は `_00000.csv` で終わります。連番の桁数が指定した幅を超えても、桁が切り捨てられることはありません。並列エクスポートでは、各ライターが個別に 0 から連番を付けます。ゼロ埋めによって、ライターをまたいだ行の順序が保証されるわけではありません。

## 注意事項 {#notes}

<!-- Knowledge type: Configuration parameters / Troubleshooting -->

### パフォーマンスとタイムアウト {#performance-and-timeout}

| 項目 | 説明 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| エクスポートの所要時間の内訳 | `SELECT INTO OUTFILE` は SQL クエリとして実行されるため、総所要時間はクエリ実行時間と結果セットの書き出し時間の合計です。 |
| 単一スレッドによるボトルネック | 並列エクスポートが無効な場合、単一の BE ノードが単一のスレッドでクエリ結果を書き出します。 |
| パフォーマンスの最適化 | `enable_parallel_outfile` を有効にして並列エクスポートを使用すると、所要時間を大幅に短縮できます。 |
| エクスポートのタイムアウト | エクスポートコマンドのタイムアウトは、クエリのタイムアウトと同じです。データ量が多い場合は、`query_timeout` を設定して適宜延長できます。 |

### ファイル管理 {#file-management}

- **Doris によるエクスポートファイルの管理なし**　正常にエクスポートされたファイルも、失敗後に残ったファイルも、利用者自身で削除する必要があります。
- **パスやファイルの存在確認なし**　`SELECT INTO OUTFILE` は、ファイルやパスが存在するかどうかを確認しません。パスが自動作成されるか、既存ファイルが上書きされるかは、すべてリモートストレージシステムの仕様によって決まります。

### データと形式 {#data-and-format}

- **空の結果セット**　クエリの結果セットが空の場合でも、空のファイルが生成されます。
- **ファイル分割のルール**　一行分のデータ全体が単一のファイルに格納されることが保証されるため、ファイルサイズが `max_file_size` と厳密に一致するとは限りません。
- **非印字文字を出力する関数**　`BITMAP` や `HLL` など、非印字文字を出力する関数の結果は、CSV にエクスポートすると `\N` として書き出されます。

## 付録 {#appendix}

### ローカルファイルシステムへのエクスポート（デバッグ専用） {#export-to-the-local-file-system-debugging-only}

<!-- Applicable scenarios: Local debugging / Development verification -->
<!-- Knowledge type: Configuration parameters -->

:::caution
この機能はローカルでのデバッグと開発専用です。**本番環境では使用しないでください。** エクスポート先ディレクトリのアクセス権限とデータの安全性は、利用者自身で確保してください。
:::

**有効化の手順**　`enable_outfile_to_local=true` を `fe.conf` に追加し、FE を再起動します。

**実行例**　`tbl` テーブルの全データを、デフォルトの CSV 形式でローカルファイルシステムにエクスポートします。列の区切り文字には `,` を使用します。

```sql
SELECT c1, c2 FROM db.tbl
INTO OUTFILE "file:///path/to/result_"
FORMAT AS CSV
PROPERTIES(
    "column_separator" = ","
);
```

**動作上の注意事項**

- データは BE ノードのローカルディスクに書き込まれます。
- 複数の BE ノードがある環境では、エクスポートタスクの並列度に応じて、データが各 BE ノードに振り分けられます。
- `result_c6df5f01bd664dde-a2168b019b6c2b3f_0.csv` などのファイルが、BE ノード上の `/path/to/` ディレクトリ配下に生成されます。
- 書き込み先の BE ノードの IP アドレスは、コマンドの戻り値で確認できます。

**戻り値の例**

```text
+------------+-----------+----------+--------------------------------------------------------------------------+
| FileNumber | TotalRows | FileSize | URL                                                                      |
+------------+-----------+----------+--------------------------------------------------------------------------+
|          1 |   1195072 |  4780288 | file:///172.20.32.136/path/to/result_c6df5f01bd664dde-a2168b019b6c2b3f_* |
|          1 |   1202944 |  4811776 | file:///172.20.32.136/path/to/result_c6df5f01bd664dde-a2168b019b6c2b40_* |
|          1 |   1198880 |  4795520 | file:///172.20.32.137/path/to/result_c6df5f01bd664dde-a2168b019b6c2b43_* |
|          1 |   1198880 |  4795520 | file:///172.20.32.137/path/to/result_c6df5f01bd664dde-a2168b019b6c2b45_* |
+------------+-----------+----------+--------------------------------------------------------------------------+
```
