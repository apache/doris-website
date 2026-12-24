---
{
    "title": "TOPN クエリ最適化：ORDER BY LIMIT の高速化の仕組みと設定",
    "language": "ja",
    "description": "Doris の ORDER BY LIMIT を高速化する動的フィルタリング、キープレフィックスによる読み取り、グローバル遅延マテリアライゼーションの調整方法。EXPLAIN と Query Profile で各最適化を確認できます。",
    "keywords": ["Doris TOPN 最適化", "ORDER BY LIMIT の高速化", "topn_opt_limit_threshold", "topn_lazy_materialization_threshold", "enable_topn_lazy_mat_phase2_no_write_file_cache", "二段階読み取り", "File Cache", "RuntimePredicate", "Zonemap フィルタリング"]
}
---

<!-- Knowledge type: concept + configuration + troubleshooting -->
<!-- Applicable scenarios: log search, detail query, sorted pagination -->

## ひとことで言うと {#one-sentence-definition}

TOPN クエリ最適化は、`ORDER BY ... LIMIT n` クエリを自動的に高速化する Doris の機能です。動的フィルタリング、範囲の枝刈り、遅延マテリアライゼーションによって、スキャンとソートの負荷を大幅に削減します。

## 読む前のチェックリスト {#pre-reading-checklist}

- [ ] SQL が `SELECT ... FROM t WHERE ... ORDER BY c1, c2 ... LIMIT n` の形式になっている
- [ ] テーブルのキーモデルとストレージ上のソート順を把握している
- [ ] クエリの `LIMIT` と `OFFSET` の値、および出力にのみ使う列を把握している
- [ ] `EXPLAIN VERBOSE` と Query Profile を確認できる

## 典型的な SQL パターン {#typical-sql-pattern}

TOPN クエリは、ログ検索など、明細データを取得する場面でよく使われます。Doris は次のようなクエリを自動的に認識し、最適化します。

```sql
SELECT * FROM tablex WHERE xxx ORDER BY c1, c2 ... LIMIT n
```

<!-- Knowledge type: principle -->
<!-- Applicable scenarios: understanding how Doris internally accelerates ORDER BY LIMIT -->

## 三つの最適化ポイント {#three-optimization-points}

| 番号 | 最適化 | 仕組み | 主な効果 |
| :--- | :--- | :--- | :--- |
| 最適化 1 | 動的範囲フィルタリング（RuntimePredicate） | 現時点の TopN の境界値を使い、結果に入り得ない行を除外する | フィルタをストレージ層にプッシュダウンすると、ZoneMaps を使ってブロックをスキップできる |
| 最適化 2 | キープレフィックスによる短絡読み取り | ストレージ上の順序またはその逆順で読み取り、候補行が十分に集まった時点でスキャンを打ち切る | スキャンする行数を削減できる |
| 最適化 3 | グローバル遅延マテリアライゼーション（二段階読み取り） | 行 ID と、ソート、フィルタリング、バージョンのマージに必要な列を先に読み取る。TopN の処理後に、行 ID を使って残りの列を取得する | 最初に読み取る列を減らし、ソート処理で扱うデータ量を削減できる |

<!-- Knowledge type: limitation -->
<!-- Applicable scenarios: determining whether the current query can benefit from TOPN optimization -->

## 適用上の制約 {#applicable-limitations}

Doris は内部テーブルに対し、各最適化を適用できるか個別に判定します。一つのクエリに複数の最適化を適用できます。

1. **動的範囲フィルタリング**の適用可否は、最初のソート式、推定スキャン行数、実行計画によって決まります。マージオンリード（MoR）の Unique Key テーブルでも動的フィルタを使用できます。スキャン時にバージョンをマージする場合、値列に対する TopN フィルタはマージ後に評価します。
2. **キープレフィックスによる短絡読み取り**を適用するには、クエリのソート列がストレージ上のソート順の先頭部分と一致し、すべてのソート列のソート方向がそろっている必要があります。Duplicate Key テーブルとマージオンライト（MoW）の Unique Key テーブルでは、ストレージ層で読み取りを早期に打ち切れます。MoR では行を選ぶ前にバージョンをマージする必要があるため、各セグメントの先頭や末尾の数行をそのまま取得することはできません。
3. **グローバル遅延マテリアライゼーション**を適用するには、ベースインデックスをスキャンし、Doris が TopN の後で取得できる列が少なくとも一つ必要です。Aggregate Key テーブルは対象外です。4.1.5 以降、Doris は `light_schema_change` が有効かどうかを確認します。dev 版では、シーケンス列のマッピングを設定したテーブルも対象外です。MoR では、マージに必要なキー列を第 1 フェーズに残し、出力にしか使わない値列の取得を後回しにできます。

<!-- Knowledge type: configuration -->
<!-- Applicable scenarios: tuning or disabling TOPN optimization -->

## 設定パラメータ {#configuration-parameters}

次のセッション変数は、実行計画のそれぞれ異なる部分を制御します。

| パラメータ | デフォルト値 | 効果 | 調整の目安 |
| :--- | :--- | :--- | :--- |
| `topn_filter_ratio` | 0.5 | 統計情報がある場合、動的フィルタリングを適用するには、`LIMIT + OFFSET` が推定スキャン行数（最小値は 1）にこの比率を掛けた値を下回る必要がある | 統計情報がある場合に動的フィルタリングを無効にするには、`0` に設定する |
| `topn_opt_limit_threshold` | 1024 | キープレフィックスのプッシュダウンを適用するには、ローカルソートノードの上限が正の値で、このしきい値以下である必要がある | このプッシュダウンを無効にするには、`0` に設定する。グローバル遅延マテリアライゼーションと動的フィルタリングは引き続き適用できる |
| `topn_lazy_materialization_threshold` | 1024 | グローバル遅延マテリアライゼーションを適用するには、しきい値が正の値で、対象の物理 TopN ノードの上限がそのしきい値以下である必要がある | 通常の内部テーブルのスキャンでグローバル遅延マテリアライゼーションを無効にするには、`0` または負の値に設定する |
| `enable_topn_lazy_mat_phase2_no_write_file_cache` | false | ストレージとコンピューティングを分離したモードで、Doris 内部テーブルの遅延マテリアライゼーションの第 2 フェーズにおいて、File Cache のキャッシュミス時にキャッシュへの書き戻しを省略するかどうかを制御する | 第 2 フェーズで読み取ったデータが再利用されにくく、キャッシュ汚染につながりやすい場合にのみ有効にする |

dev 版では、`enable_two_phase_read_opt` は削除済みとマークされています。グローバル遅延マテリアライゼーションの制御には `topn_lazy_materialization_threshold` を使います。

`LIMIT 4 OFFSET 2` の場合、ローカル TopN は 6 行を要求でき、マージノードは 4 行を返します。両方のしきい値が 4 の場合、ローカルの上限はキープレフィックスのプッシュダウンのしきい値を超えますが、後回しにした列は引き続きマージ後に取得できます。

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: verifying whether TOPN optimization is enabled -->

## TOPN 最適化が有効か確認する {#check-whether-topn-optimization-is-enabled}

`EXPLAIN VERBOSE` で FE が生成した実行計画を確認します。BE が実際に読み取ったデータ量は Query Profile で確認します。

- `TOPN OPT` は、実行計画に動的フィルタが含まれることを示します。除外される行数は、データの分布とフィルタが利用可能になるタイミングによって変わります。
- `SORT LIMIT` が `VOlapScanNode` の下に表示されている場合、FE はキー順のスキャンに読み取り上限を指定しています。BE は、バージョンのマージが必要かどうかなどの条件も確認します。各スキャンインスタンスの `RowsRead` を確認してください。
- `VMaterializeNode` は、グローバル遅延マテリアライゼーションを示します。その `column_descs_lists` には、第 2 フェーズで取得する列が表示されます。

空のテスト用データベースに MoR テーブルを作成し、十行を挿入します。二度目の挿入では、`s` の値を 100 から 0 に変更します。対象のキーは `(1, 1)` です。`ANALYZE TABLE` を実行して、オプティマイザに推定行数を提供します。`s` の降順で並べた上位四行の ID は、順に 2、3、4、5 になるはずです。

```sql
CREATE TABLE ver_mor (
    id INT NOT NULL,
    k2 INT NOT NULL,
    s INT,
    a VARCHAR(40),
    b VARCHAR(40)
)
UNIQUE KEY(id, k2)
DISTRIBUTED BY HASH(id) BUCKETS 3
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true",
    "enable_unique_key_merge_on_write" = "false"
);

INSERT INTO ver_mor VALUES
    (1, 1, 100, 'old', 'x'), (2, 1, 90, 'a', 'x'), (3, 1, 80, 'b', 'x'),
    (4, 1, 70, 'c', 'x'), (5, 1, 60, 'd', 'x'), (6, 1, 50, 'e', 'x'),
    (7, 1, 40, 'f', 'x'), (8, 1, 30, 'g', 'x'), (9, 1, 20, 'h', 'x'),
    (10, 1, 10, 'i', 'x');

INSERT INTO ver_mor VALUES (1, 1, 0, 'new', 'x');
ANALYZE TABLE ver_mor WITH SYNC;

EXPLAIN VERBOSE
SELECT id, k2, s, a, b
FROM ver_mor
ORDER BY s DESC NULLS LAST, id
LIMIT 4;
```

次の実行計画の例では、Doris が各フェーズで読み取る列を確認できます。ノード ID や `TOPN OPT` の有無は変わることがあります。

```text
3:VMaterializeNode
|  column_descs_lists[[`a` varchar(40) NULL, `b` varchar(40) NULL]]
2:VMERGING-EXCHANGE
1:VTOP-N(50)
0:VOlapScanNode(35)
   TOPN OPT:1
   final projections: id[#0], k2[#1], s[#2], __DORIS_GLOBAL_ROWID_COL__ver_mor[#7]
```

第 1 フェーズでは、`id`、`k2`、`s`、行 ID を読み取ります。`k2` はクエリのソートには使いませんが、スキャン時のバージョンのマージに必要です。グローバル TopN が四行を選んだ後、第 2 フェーズでは選ばれた行についてだけ `a` と `b` を取得します。同じスキーマの MoW テーブルでは、Doris は `k2` の取得も第 2 フェーズまで遅らせることができます。

<!-- Knowledge type: configuration + operation + troubleshooting -->
<!-- Applicable scenarios: controlling File Cache writes during TOPN lazy materialization phase 2 in clusters with storage-compute separation -->

## 遅延マテリアライゼーションの第 2 フェーズで File Cache への書き込みを制御する {#control-file-cache-writes-during-lazy-materialization-phase-2}

ストレージとコンピューティングを分離したクラスタでは、TOPN 遅延マテリアライゼーションの第 2 フェーズで、第 1 フェーズで選んだ行の ID を使って残りの列を読み取ります。少数の結果行が多数のセグメントに分散している場合、こうした分散した読み取りでキャッシュに格納されたブロックはほとんど再利用されず、頻繁にアクセスされるデータをキャッシュから追い出すことがあります。この場合は `enable_topn_lazy_mat_phase2_no_write_file_cache` を有効にすると、第 2 フェーズでキャッシュミスが発生したときに、リモートストレージから直接読み取り、File Cache には書き戻しません。

この変数はクエリ結果に影響しません。変わるのは、第 2 フェーズで File Cache のキャッシュミスを処理する方法だけです。

| 設定 | 第 2 フェーズの読み取り動作 |
| :--- | :--- |
| `false`（デフォルト） | 通常のリードスルーと書き戻しのポリシーを使用する。キャッシュミス時は、Doris がリモートストレージからデータを読み取り、File Cache に書き込む |
| `true` | `DOWNLOADED` 状態のキャッシュブロックが今回の読み取り範囲全体をカバーしている場合にのみ、ローカルキャッシュから読み取る。範囲内にキャッシュされていない部分やダウンロード中の部分がある場合、Doris は範囲全体をリモートストレージから読み取り、キャッシュブロックの作成や書き込みは行わない |

この変数を有効にする前に、適用範囲を確認してください。

- ストレージとコンピューティングを分離したモードでのみ有効で、Doris 内部テーブルの TOPN 遅延マテリアライゼーションの第 2 フェーズだけを制御します。現在、外部テーブルの第 2 フェーズの読み取りは対象外です。
- Doris 内部テーブルでは、行ストアが有効な場合と無効な場合の両方に対応します。
- 既存のキャッシュエントリは削除せず、第 1 フェーズ、他のクエリ、他のオペレーターによるキャッシュへの書き込みにも影響しません。そのため、クエリ全体の File Cache への書き込み量はゼロを上回ることがあります。
- File Cache が無効の場合や、実行計画に `MaterializeNode` が含まれない場合、この変数を有効にしても動作は変わりません。

### 基本的な使い方 {#basic-usage}

次の例には、ストレージとコンピューティングを分離したクラスタと、BE で有効になっている File Cache が必要です。対象のデータベースでテーブルの作成と削除、データの挿入とクエリの実行ができるユーザーで操作します。まず、Duplicate Key の内部テーブルを作成します。

```sql
DROP TABLE IF EXISTS topn_file_cache_demo;

CREATE TABLE topn_file_cache_demo (
    id BIGINT NOT NULL,
    event_time DATETIME NOT NULL,
    payload VARCHAR(128) NOT NULL
)
ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "light_schema_change" = "true"
);

INSERT INTO topn_file_cache_demo VALUES
    (1, '2026-01-01 10:00:00', 'alpha'),
    (2, '2026-01-02 10:00:00', 'beta'),
    (3, '2026-01-03 10:00:00', 'gamma');
```

Profile と、第 2 フェーズでキャッシュに書き戻さないポリシーを有効にし、実行計画を確認してからクエリを実行します。

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;
SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;

EXPLAIN SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;

SELECT id, payload
FROM topn_file_cache_demo
ORDER BY event_time DESC
LIMIT 2;
```

実行計画には `MaterializeNode` が含まれるはずです。変数が有効かどうかにかかわらず、クエリは次の結果を返します。

```text
+----+---------+
| id | payload |
+----+---------+
|  3 | gamma   |
|  2 | beta    |
+----+---------+
2 rows in set
```

デフォルトのキャッシュ書き戻し動作に戻すには、次の SQL を実行します。

```sql
SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;
```

### Profile でキャッシュポリシーを確認する {#verify-the-cache-policy-in-profile}

`profile_level` を `2` に設定した後、第 2 フェーズ専用の次のメトリクスを確認します。Query Profile では、`MaterializeNode` に対応する実行オペレーターの下に表示されます。

| 観点 | 集計メトリクス | 意味 |
| :--- | :--- | :--- |
| 読み取り規模 | `TopNLazyMaterializationSecondPhaseRowsRead`、`TopNLazyMaterializationSecondPhaseSegmentsRead` | 第 2 フェーズで読み取った行数と、アクセスしたセグメント数 |
| ローカルキャッシュからの読み取り | `TopNLazyMaterializationSecondPhaseLocalIOCount`、`TopNLazyMaterializationSecondPhaseLocalIOBytes`、`TopNLazyMaterializationSecondPhaseLocalIOTime` | File Cache からの読み取り回数、バイト数、所要時間 |
| リモートからの読み取り | `TopNLazyMaterializationSecondPhaseRemoteIOCount`、`TopNLazyMaterializationSecondPhaseRemoteIOBytes`、`TopNLazyMaterializationSecondPhaseRemoteIOTime` | リモートストレージからの読み取り回数、バイト数、所要時間 |
| キャッシュのバイパス | `TopNLazyMaterializationSecondPhaseSkipCacheIOCount` | リモートから読み取ったデータを File Cache に書き込まなかった回数 |
| キャッシュへの書き込み | `TopNLazyMaterializationSecondPhaseWriteCacheBytes`、`TopNLazyMaterializationSecondPhaseWriteCacheIOTime` | File Cache に書き込んだバイト数と書き込みにかかった時間 |

キャッシュに書き戻さないポリシーを有効にした場合は、次のメトリクスの値で動作を確認できます。

| キャッシュの状態 | 想定されるメトリクスの値 |
| :--- | :--- |
| 今回の読み取り範囲の一部または全部がキャッシュされていない | `RemoteIOCount`、`RemoteIOBytes`、`SkipCacheIOCount` は 0 より大きく、`WriteCacheBytes` は 0 |
| ダウンロード済みのキャッシュブロックが今回の読み取り範囲全体をカバーしている | `LocalIOCount` と `LocalIOBytes` は 0 より大きく、`RemoteIOCount`、`RemoteIOBytes`、`WriteCacheBytes` は 0 |

Profile には BE ごとのメトリクスもあります。`TopNLazyMaterializationSecondPhasePerBackend` には BE の一覧が表示されます。他のメトリクス名には、`PerBackend` が `SecondPhase` の直後に付きます。たとえば `TopNLazyMaterializationSecondPhasePerBackendRowsRead` や `TopNLazyMaterializationSecondPhasePerBackendWriteCacheBytes` です。配列の各要素は同じインデックスの BE に対応し、同じクエリ内で複数回行われた第 2 フェーズの取得処理のデータを累積します。

:::note
`TopNLazyMaterializationSecondPhaseWriteCacheBytes` の集計対象は、遅延マテリアライゼーションの第 2 フェーズだけです。File Cache 全体のメトリクスに書き込みが記録されている場合は、まず第 1 フェーズまたは他のオペレーターによる書き込みかどうかを確認してください。Profile の取得方法については、[Query Profile 分析](../query-profile.md)を参照してください。
:::

<!-- Knowledge type: operation -->
<!-- Applicable scenarios: evaluating the actual benefit of TOPN optimization -->

## TOPN 最適化の実行時の効果を確認する {#check-the-execution-effect-of-topn-optimization}

上記の MoR クエリを別のセッションで実行します。変更するのはグローバル遅延マテリアライゼーションのしきい値だけです。

```sql
SET enable_profile = true;
SET profile_level = 2;
SET enable_sql_cache = false;
SET enable_query_cache = false;

SET topn_lazy_materialization_threshold = 0;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;

SET topn_lazy_materialization_threshold = 1024;
SELECT id, k2, s, a, b FROM ver_mor ORDER BY s DESC NULLS LAST, id LIMIT 4;
```

クエリ結果、実行時間、スキャンしたバイト数を比較します。しきい値が `0` の場合、実行計画に `VMaterializeNode` は含まれないはずです。`1024` に戻した後、そのノードがあることを確認し、利用可能であれば `TopNLazyMaterializationSecondPhaseRowsRead` も確認します。一回の実行では、三つのスキャンインスタンスの `RowsRead` はそれぞれ 3、3、4 でした。第 1 フェーズでは合計 10 行を読み取り、第 2 フェーズでは 4 行だけを取得しました。スキャン行数はデータの分布やフィルタリングによって変わります。

統計情報がある場合に動的フィルタリングだけを検証するには、他の設定を固定して、`topn_filter_ratio` が `0` の場合と `0.5` の場合を比較します。実行計画の `TOPN OPT` と、Profile の次のメトリクスを確認します。

| メトリクス | 意味 | 望ましい傾向 |
| :--- | :--- | :--- |
| `RowsZonemapRuntimePredicateFiltered` | RuntimePredicate で除外した行数 | 大きいほどよい |
| `NumSegmentFiltered` | 除外したデータファイル（セグメント）の数 | 大きいほどよい |
| `BlockConditionsFilteredZonemapRuntimePredicateTime` | RuntimePredicate がデータのフィルタリングに要した時間 | 小さいほどよい |

> **注記** 2.0.3 より前のバージョンでは、`RuntimePredicate` のメトリクスは個別に集計されていません。Zonemap 全般のメトリクスから、おおよその傾向を確認できます。

**Profile の例**

```text
    SegmentIterator:
          -  BitmapIndexFilterTimer:  46.54us
          -  BlockConditionsFilteredBloomFilterTime:  10.352us
          -  BlockConditionsFilteredDictTime:  7.299us
          -  BlockConditionsFilteredTime:  202.23ms
          -  BlockConditionsFilteredZonemapRuntimePredicateTime:  0ns
          -  BlockConditionsFilteredZonemapTime:  402.917ms
          -  BlockInitSeekCount:  399
          -  BlockInitSeekTime:  11.309ms
          -  BlockInitTime:  215.59ms
          -  BlockLoadTime:  7s567ms
          -  BlocksLoad:  392.97K  (392970)
          -  CachedPagesNum:  0
          -  CollectIteratorMergeTime:  0ns
          -  CollectIteratorNormalTime:  0ns
          -  CompressedBytesRead:  29.76  MB
          -  DecompressorTimer:  427.713ms
          -  ExprFilterEvalTime:  3s930ms
          -  FirstReadSeekCount:  392.921K  (392921)
          -  FirstReadSeekTime:  528.287ms
          -  FirstReadTime:  1s134ms
          -  IOTimer:  51.286ms
          -  InvertedIndexFilterTime:  49.457us
          -  InvertedIndexQueryBitmapCopyTime:  0ns
          -  InvertedIndexQueryBitmapOpTime:  0ns
          -  InvertedIndexQueryCacheHit:  0
          -  InvertedIndexQueryCacheMiss:  0
          -  InvertedIndexQueryTime:  0ns
          -  InvertedIndexSearcherOpenTime:  0ns
          -  InvertedIndexSearcherSearchTime:  0ns
          -  LazyReadSeekCount:  0
          -  LazyReadSeekTime:  0ns
          -  LazyReadTime:  106.952us
          -  NumSegmentFiltered:  0
          -  NumSegmentTotal:  50
          -  OutputColumnTime:  61.987ms
          -  OutputIndexResultColumnTimer:  12.345ms
          -  RawRowsRead:  3.929151M  (3929151)
          -  RowsBitmapIndexFiltered:  0
          -  RowsBloomFilterFiltered:  0
          -  RowsConditionsFiltered:  6.38976M  (6389760)
          -  RowsDictFiltered:  0
          -  RowsInvertedIndexFiltered:  0
          -  RowsKeyRangeFiltered:  0
          -  RowsShortCircuitPredFiltered:  0
          -  RowsShortCircuitPredInput:  0
          -  RowsStatsFiltered:  6.38976M  (6389760)
          -  RowsVectorPredFiltered:  0
          -  RowsVectorPredInput:  0
          -  RowsZonemapRuntimePredicateFiltered:  6.38976M  (6389760)
          -  SecondReadTime:  0ns
          -  ShortPredEvalTime:  0ns
          -  TotalPagesNum:  2.301K  (2301)
          -  UncompressedBytesRead:  137.99  MB
          -  VectorPredEvalTime:  0ns
```

<!-- Knowledge type: FAQ -->
<!-- Applicable scenarios: common questions and troubleshooting -->

## よくある質問（FAQ・トラブルシューティング） {#frequently-asked-questions-faq--troubleshooting}

**Q1. EXPLAIN に `TOPN OPT` が表示されないのはなぜですか？**

最初のソート式が動的フィルタリングに対応しているか、またフィルタをスキャンまで渡せるかを確認してください。統計情報がある場合、`LIMIT + OFFSET` が推定スキャン行数に `topn_filter_ratio` を掛けた値以上になると、Doris はフィルタを適用しません。

**Q2. クエリが遅くなったのはなぜですか？**

スキャン行数、ソート時間、第 2 フェーズの取得コストを比較してください。選択した行が多数のセグメントに分散していると、読み取りが分散することによるコストが、第 1 フェーズで読み取る列を減らして得られる効果を上回ることがあります。

**Q3. 通常の内部テーブルのスキャンで、グローバル遅延マテリアライゼーションだけを無効にするにはどうすればよいですか？**

`SET topn_lazy_materialization_threshold = 0;` を実行し、`topn_opt_limit_threshold` と `topn_filter_ratio` は変更しません。

**Q4. 実行計画に `SORT LIMIT 4` が表示されているのに、MoR スキャンで四行を超えて読み取るのはなぜですか？**

MoR はキーごとにバージョンをマージします。各スキャンインスタンスがローカルで候補行を選ぶため、読み取る行数の合計がグローバルの `LIMIT` を超えることがあります。第 1 フェーズでテーブル全体をスキャンしても、第 2 フェーズでは、選ばれた四行だけに絞って列を取得できます。

**Q5. 第 2 フェーズで書き戻さないポリシーを有効にしても、クエリが File Cache に書き込むのはなぜですか？**

このポリシーが制御するのは、Doris 内部テーブルの TOPN 遅延マテリアライゼーションの第 2 フェーズだけです。第 1 フェーズ、他のオペレーター、外部テーブルの読み取りでは、引き続き File Cache に書き込むことがあります。`TopNLazyMaterializationSecondPhaseWriteCacheBytes` を確認すると、クエリ全体の書き込み量に頼らず、第 2 フェーズでキャッシュに書き込んだかどうかを判断できます。

### LIMIT が大きいクエリに合わせて、しきい値を 1024 より大きくできますか？ {#larger-topn-limits}

はい。両方のしきい値のデフォルトは 1024 です。`LIMIT 5000` のクエリでグローバル遅延マテリアライゼーションを検証するには、`topn_lazy_materialization_threshold` を引き上げます。キープレフィックスのプッシュダウンを検証する場合は、`topn_opt_limit_threshold` を個別に調整します。次の例では、グローバル遅延マテリアライゼーションのしきい値だけを引き上げます。

```sql
SET topn_lazy_materialization_threshold = 10000;
```

実運用を代表する同時実行負荷の下で、実行計画、レイテンシ、ピークメモリ使用量、第 2 フェーズの読み取りを比較します。ストレージとコンピューティングを分離したクラスタでは、取得する行が増えるとリモート I/O が増えることがあります。検証後は `SET topn_lazy_materialization_threshold = 1024;` でデフォルト値に戻します。

## 関連パラメータの早見表 {#quick-reference-for-related-parameters}

| 目的 | 設定 |
| :--- | :--- |
| キープレフィックスによるソートのプッシュダウンを無効にする | `SET topn_opt_limit_threshold = 0;` |
| 通常の内部テーブルのスキャンでグローバル遅延マテリアライゼーションを無効にする | `SET topn_lazy_materialization_threshold = 0;` |
| 動的フィルタの比率を調整する | `topn_filter_ratio` を変更する |
| 第 2 フェーズでキャッシュミスが発生したときに File Cache に書き戻さない | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = true;` |
| 第 2 フェーズのキャッシュ書き戻し動作をデフォルトに戻す | `SET enable_topn_lazy_mat_phase2_no_write_file_cache = false;` |
