---
{
    "title": "データレイクのクエリ最適化",
    "language": "ja",
    "description": "このドキュメントでは、主にデータレイク上のデータ（Hive、Iceberg、Paimon など）をクエリする際の最適化手法と方針を紹介します。"
}
---

このドキュメントでは、主にデータレイク上のデータ（Hive、Iceberg、Paimon など）をクエリする際の最適化手法と方針を紹介します。

## パーティションプルーニング {#partition-pruning}

クエリでパーティション列に対する条件を指定すると、不要なパーティションをスキャン対象から除外でき、読み取るデータ量を削減できます。

`EXPLAIN <SQL>` の出力で `partition` セクション（`XXX_SCAN_NODE` 内）を参照すると、パーティションプルーニングが機能しているかどうかと、そのクエリでスキャンが必要なパーティションの数を確認できます。

例を以下に示します。

```
0:VPAIMON_SCAN_NODE(88)
    table: paimon_ctl.db.table
    predicates: (user_id[#4] = 431304818)
    inputSplitNum=15775, totalFileSize=951754154566, scanRanges=15775
    partition=203/0
```

## ローカルデータキャッシュ {#local-data-cache}

データキャッシュは、リモートストレージシステム（HDFS またはオブジェクトストレージ）にある最近アクセスしたデータファイルをローカルディスクにキャッシュし、同じデータにアクセスする後続のクエリを高速化します。

キャッシュ機能はデフォルトで無効です。設定と有効化の手順は [Data Cache](../data-cache.md) を参照してください。

バージョン 4.0.2 以降では、キャッシュのウォームアップがサポートされています。あらかじめデータキャッシュにデータを読み込んでおくことで、クエリのパフォーマンスをさらに向上させることができます。

## 外部スキャンのスプリット分散 {#external-split-spreading}

外部スキャンのスプリット分散に対応する開発ビルドでは、同じリモートファイルのスプリットを読み取るクエリを繰り返し実行する際に、それらのクエリを条件を満たす BE に分散できます。こうしたクエリでひとつの BE の処理能力が上限に達し、ほかの対象 BE に余力がある場合は、有効化を検討してください。

```sql
-- Enable automatic spreading for the current session.
SET external_scan_consistent_hash_spread_num = 0;
```

デフォルト値の `1` では、従来のスケジューリングが維持されます。分散時には BE のリアルタイムの CPU 使用率は考慮されず、スループットが一定の倍率で向上する保証もありません。キャッシュのコピー数やウォームアップ時の読み取りが増えることもあります。同じクエリ、キャッシュ状態、リソースでスループットを比較してください。候補数の上限、ローカリティのルール、リセットコマンドについては、[`external_scan_consistent_hash_spread_num`](../../sql-manual/basic-element/session-variables.md#external_scan_consistent_hash_spread_num) を参照してください。

## HDFS の読み取り最適化 {#hdfs-read-optimization}

[HDFS Documentation](../storages/hdfs.md) の **HDFS IO の最適化**セクションを参照してください。

## スプリット数の上限 {#split-count-limit}

4.2.0 では、`num_partitions_in_batch_mode` と `num_files_in_batch_mode` のデフォルト値が `1024` から `1` に変更されました。これらのしきい値は、Doris がスキャン範囲のバッチ取得を開始する条件を決めます。クエリで読み取れるファイルの総数には影響しません。詳細は [external table scan session variables](../../sql-manual/basic-element/session-variables.md#num_partitions_in_batch_mode) を参照してください。

Doris は外部テーブル（Hive、Iceberg、Paimon など）をクエリする際、ファイルを複数のスプリットに分割して並列に処理します。特にサイズの小さいファイルが多数ある場合は、スプリットが過剰に生成され、以下の問題が発生することがあります。

1. スプリットが多すぎると、FE のメモリを大量に消費し、メモリが逼迫します。
2. スプリット数が過剰になると、OOM（OutOfMemoryError）が発生することがあります。
3. 多数のスプリットを管理するとクエリプランの作成時のオーバーヘッドが増え、パフォーマンスが低下します。

セッション変数 `max_file_split_num` を使用すると、テーブルスキャンごとに許容されるスプリット数の上限を設定できます（4.0.4 以降でサポート）。

- 型は `int` です。
- デフォルト値は `100000` です。
- 非バッチモードでテーブルスキャンごとに許容されるスプリット数の上限です。スプリット数の過剰による OOM を防ぎます。

使用例を以下に示します。

```sql
-- Set maximum split count to 50000
SET max_file_split_num = 50000;

-- Disable this limit (set to 0 or negative number)
SET max_file_split_num = 0;
```

この上限を設定すると、Doris はスプリット数が指定された上限を超えないよう、スプリットの最小サイズを動的に計算します。

## File Scanner V2 {#file-scanner-v2}

> バージョン 4.1.4 以降でサポートされています。

File Scanner V2 は、外部テーブルのファイルをスキャンするための新しい実行エンジンです。Parquet、ORC、CSV、JSON のファイル形式に加え、Hive、Iceberg、Paimon、Hudi などのテーブル形式の読み取りにも対応します。従来のスキャナーに比べ、データのプルーニング、スプリット生成の並行処理、メモリ使用効率が改善されています。

4.2.0 では、セッション変数 `enable_file_scanner_v2` がこのスキャナーを使用するかどうかを制御します。デフォルト値は `true` です。開発版では、ファイルスキャンに常に File Scanner V2 が使用されます。この変数を `false` に設定しても従来のスキャナーには戻らず、ベクトル検索が利用できなくなる可能性があります。デフォルト値を使用してください。

### データプルーニングの動作 {#data-pruning-behavior}

File Scanner V2 は、**安全なパーティションプルーニングと式に基づく ZoneMap プルーニングを常に実行**します。この動作は、以下のセッション変数では制御されなくなりました。

| 変数 | デフォルト値 | 説明 |
| --- | --- | --- |
| `enable_runtime_filter_partition_prune` | `true` | Runtime Filter によるパーティションプルーニングを有効にするかどうかを指定します。File Scanner V2 では安全なパーティションプルーニングが常に有効なので、この変数を `false` に設定してもその動作には影響しません。 |
| `enable_expr_zonemap_filter` | `true`（`false` は 4.2.0 より前のデフォルト値） | 式に基づく ZoneMap フィルタリングを有効にするかどうかを指定します。File Scanner V2 では安全な式に基づく ZoneMap フィルタリングが常に有効です。 |

## Merge IO の最適化 {#merge-io-optimization}

HDFS やオブジェクトストレージなどのリモートストレージシステムに対して、Doris は Merge IO を使って IO アクセスを最適化します。Merge IO は、隣接する複数の小さな IO リクエストをひとつの大きな IO リクエストにまとめることで、IOPS を削減し、IO スループットを向上させることができます。

例えば、元のリクエストで [0, 10] と [20, 50] の範囲をファイル `file1` から読み取る必要があるとします。

```
Request Range: [0, 10], [20, 50]
```

Merge IO によって、ひとつのリクエストにまとめられます。

```
Request Range: [0, 50]
```

この例では、ふたつの IO リクエストをひとつにまとめる際に、追加のデータ（10-20 の範囲のデータ）も読み取ります。このため、Merge IO で IO 操作の回数を減らすと、読み取り増幅が発生する場合があります。

Merge IO の詳細は Query Profile で確認できます。

```
- MergedSmallIO:
    - MergedBytes: 3.00 GB
    - MergedIO: 424
    - RequestBytes: 2.50 GB
    - RequestIO: 65.555K (65555)
```

`RequestBytes` と `RequestIO` は、それぞれマージ前のデータ量とリクエスト数を示します。`MergedBytes` と `MergedIO` は、それぞれマージ後のデータ量とリクエスト数を示します。

`MergedBytes` が `RequestBytes` を大きく上回る場合は、読み取り増幅が顕著です。以下のパラメーターで調整できます。

- `merge_io_read_slice_size_bytes`

    バージョン 3.1.3 以降でサポートされるセッション変数です。デフォルト値は 8MB です。読み取り増幅が顕著な場合は、この値を例えば 64KB に下げて、変更後の IO リクエストやクエリのレイテンシが改善するかを確認できます。

## Parquet Page Cache {#parquet-page-cache}

:::info
バージョン 4.1.0 以降でサポートされています。
:::

Parquet Page Cache は、Parquet ファイルをページ単位でキャッシュする仕組みです。Doris の既存の Page Cache フレームワークと統合されており、展開済み（または圧縮済み）のデータページをメモリにキャッシュすることで、クエリのパフォーマンスを大幅に向上させます。

### 主な機能 {#key-features}

1. **Page Cache との統合**
    - Doris の内部テーブルと同じ `StoragePageCache` フレームワークを使用します。
    - メモリプールとキャッシュのエビクションポリシーを共有します。
    - 既存のキャッシュ統計と RuntimeProfile を再利用し、パフォーマンスを一元的にモニタリングします。

2. **キャッシュ方式の最適化**
    - **圧縮率を考慮**し、`parquet_page_cache_decompress_threshold` の値に基づいて、圧縮済みデータと展開済みデータのどちらをキャッシュするかを自動的に決定します。
    - **保存形式の切り替え**では、`decompressed size / compressed size ≤ threshold` の条件を満たす場合に展開済みデータをキャッシュします。条件を満たさない場合は、`enable_parquet_cache_compressed_pages` の設定に従って圧縮済みデータをキャッシュするかどうかを決定します。
    - **キャッシュキー**に `file_path::mtime::offset` を使用し、ファイルの変更後もキャッシュの整合性を保ちます。

### 設定パラメーター {#configuration-parameters}

以下は BE の設定パラメーターです。

- `enable_parquet_page_cache`

    Parquet Page Cache を有効にするかどうかを指定します。デフォルト値は `false` です。

- `parquet_page_cache_decompress_threshold`

    圧縮済みデータと展開済みデータのどちらをキャッシュするかを決めるしきい値です。デフォルト値は `1.5` です。`decompressed size / compressed size` の値がこのしきい値以下の場合は、展開済みデータをキャッシュします。しきい値を超える場合は、`enable_parquet_cache_compressed_pages` の設定に従って圧縮済みデータをキャッシュするかどうかを決定します。

- `enable_parquet_cache_compressed_pages`

    圧縮率がしきい値を超える場合に、圧縮済みデータページをキャッシュするかどうかを指定します。デフォルト値は `false` です。

### パフォーマンスのモニタリング {#performance-monitoring}

Parquet Page Cache の使用状況は Query Profile で確認できます。

```
ParquetPageCache:
    - PageCacheHitCount: 1024
    - PageCacheMissCount: 128
```

`PageCacheHitCount` はキャッシュヒット数を示し、`PageCacheMissCount` はキャッシュミス数を示します。
