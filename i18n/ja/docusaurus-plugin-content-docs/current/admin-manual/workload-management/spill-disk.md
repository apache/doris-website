---
{
    "title": "クエリの中間結果をディスクにスピルする",
    "sidebar_label": "中間結果のディスクへのスピル",
    "language": "ja",
    "description": "大規模なクエリや ETL タスクでメモリが不足した場合、Doris は中間結果をディスクにスピルし、OOM エラーを回避して実行を継続できます。この記事では、スピルの仕組み、設定方法、監視方法を説明します。",
    "keywords": ["スピル", "ディスクへのスピル", "大規模クエリのメモリ不足", "OOM", "メモリ管理", "ワークロードグループ", "クエリの安定性"]
}
---

<!-- Knowledge type: concept introduction + procedure -->

## スピルが必要な理由 {#why-spilling-is-needed}

Doris のコンピューティング層は MPP アーキテクチャに基づいています。すべての演算タスクは BE のメモリ上で実行され、ノード間のデータ交換にもメモリを使用するため、メモリ管理はクエリの安定性に直接影響します。**ETL データ処理、複数のテーブルにまたがるマテリアライズドビューの処理、複雑なアドホッククエリ**を Doris に移行するユーザーが増えるにつれ、中間状態のすべてを単一ノードのメモリに保持できないケースが増えています。

**スピル**（ディスクへの退避）は、集約処理の状態やソート時の一時データなどの中間状態をディスクに書き出し、利用可能なメモリが限られているクエリでも実行を継続できるようにします。スピルには次の三つの利点があります。

| 利点 | 説明 |
|------|------|
| スケーラビリティ | 単一ノードのメモリ上限を超えるデータセットを処理できます。 |
| 安定性 | メモリ不足によるクエリエラーやプロセスのクラッシュを減らします。 |
| 柔軟性 | ハードウェアを追加せずに、より複雑なクエリを実行できます。 |

現在スピルをサポートしている演算子は、Hash Join、Aggregation、Sort、CTE です。

:::caution 注意
スピルによってディスク I/O が増え、クエリの応答時間が大幅に延びることがあります。セッション変数 `query_timeout` の値をそれに応じて引き上げてください。通常のデータロードやクエリ処理への影響を抑えるには、スピル先のディレクトリに専用ディスクをマウントするか、SSD を使用してください。

**クエリのスピルはデフォルトで無効です。**
:::

## スピルが発生する仕組み {#how-spilling-is-triggered}

Doris は**メモリ予約**の仕組みを使って、スピルを開始するタイミングを制御します。処理の流れは次のとおりです。

1. クエリの実行中、Doris は各 Block の処理に必要なメモリ量を見積もり、統合メモリマネージャーに要求します。
2. グローバルメモリアロケーターは、この要求によってクエリ、ワークロードグループ、またはプロセスのメモリ上限を超えるかどうかを確認します。
3. 上限を超える場合、要求は失敗します。Doris は現在のクエリを一時停止し、そのクエリで最も多くのメモリを使用している演算子でスピルを開始します。
4. スピルが完了すると、クエリの実行を再開します。

## メモリ管理の階層 {#memory-management-hierarchy}

Doris のメモリ管理には、**プロセスレベル -> ワークロードグループレベル -> クエリレベル**の三つの階層があります。スピルの動作は、これら三つすべての制約を受けます。

### プロセスレベルのメモリ（BE） {#process-level-memory-be}

`mem_limit` は `be.conf` の設定項目で、BE プロセス全体のメモリ使用量の上限を定めます。メモリ使用量がこのしきい値を超えると、Doris はメモリを要求しているクエリをキャンセルします。また、非同期のバックグラウンドタスクが一部のクエリを強制終了するか、キャッシュを解放します。

**問題が起こりやすい二つの構成**

- **混在デプロイ**：BE が FE、Kafka、HDFS などのプロセスと同じホスト上で動作する場合、実際に利用できるメモリは `mem_limit` を大幅に下回ることがあります。その場合、メモリ解放機構が機能せず、OS の OOM Killer が作動します。
- **コンテナ環境へのデプロイ**：K8s や Cgroup の環境では、Doris がコンテナのメモリ設定を自動的に検出するため、手動調整は不要です。

### ワークロードグループのメモリ {#workload-group-memory}

<!-- Knowledge type: parameter reference -->

| パラメーター | 説明 |
|------|------|
| `max_memory_percent` | このワークロードグループが使用できるプロセスメモリの最大割合です。この値を超えると、スピルが発生するか、クエリが強制終了されます。 |
| `min_memory_percent` | このワークロードグループに保証されるメモリの最小割合です。メモリが逼迫すると、システムはこの値に基づいて割り当てを行い、ほかのグループにも十分なメモリを確保します。 |
| `memory_low_watermark` | メモリ使用量の下限しきい値です。デフォルトはグループのメモリ上限の 75% です。使用量がこのしきい値を超えると、クエリは低メモリモードに移行します。 |
| `memory_high_watermark` | メモリ使用量の上限しきい値です。デフォルトはグループのメモリ上限の 85% です。メモリ逼迫時の制御とスロットのメモリ予算の計算に使用されます。 |

同じコンピュートグループ（非クラウドモードではリソースグループ）内の全ワークロードグループで、`min_memory_percent` の合計は 100% 以下でなければなりません。また、単一グループ内の `min_memory_percent` は、そのグループの `max_memory_percent` 以下でなければなりません。

### クエリレベルのメモリ {#query-level-memory}

#### 静的メモリ割り当て {#static-memory-allocation}

クエリの実行前に、セッション変数で `exec_mem_limit` を設定します。実行中にこの値を動的に変更することはできません。

:::warning アップグレード時の注意
`exec_mem_limit` のデフォルト値は、**バージョン 3.1** より前では 2 GB でした。デフォルト値は 100 GB に引き上げられ、バージョン 3.1 以降では、この設定が実際に BE 側で適用されます。バージョン 3.1 以降にアップグレードする前に、このパラメーターを明示的に `100g` に設定してください。これにより、既存のクエリが上限超過でキャンセルされたり、意図せずスピルが発生したりするのを防げます。
:::

#### スロットベースの動的メモリ割り当て {#slot-based-dynamic-memory-allocation}

静的割り当てでは、単一のクエリに必要なメモリ量を正確に見積もることが難しく、プロセスメモリの半分など、必要以上に大きな値を設定しがちです。その結果、きめ細かい制御ができなくなります。ワークロードグループのスロット機構は、この問題を解決します。

**スロットによる割り当ての仕組み**

- ワークロードグループのメモリ上限（以下 `group_memory_limit`）は `max_memory_percent / 100 x BE process memory limit` で求めます。BE プロセスのメモリ上限は `mem_limit`（`be.conf` で設定）で決まります。`group_memory_limit` はこの説明で用いる計算値で、ワークロードグループのプロパティとしては定義されていません。スロットへの割り当てには、上限しきい値に基づくメモリ予算 `slot_memory_budget = group_memory_limit x memory_high_watermark / 100` を使用します。`max_concurrency` が正の値の場合、固定ポリシーで各スロットに割り当てる予算は `slot_memory_budget / max_concurrency` です。
- デフォルトでは、各クエリが 1 スロットを使用します。より多くのメモリを使うには、セッション変数 `query_slot_count` を変更します。
- クエリが使用するスロットが増えると、ワークロードグループで同時に実行できるクエリの数は自動的に減り、新しいクエリはキューに入ります。

**`slot_memory_policy` に指定できる値**

| 値 | 説明 |
|----|------|
| `none` | デフォルト値です。スロット単位でクエリのメモリを配分しません。`exec_mem_limit` とグループのメモリ上限は引き続き適用されます。 |
| `fixed` | クエリあたりのスロットのメモリ予算 = `slot_memory_budget x query_slot_count / max_concurrency`。同時実行数に基づく固定割り当てです。 |
| `dynamic` | メモリが逼迫すると、各クエリに `slot_memory_budget x query_slot_count / sum(running query slots)` に比例する予算が割り当てられます（バイト単位の丸めは考慮しません）。メモリ使用量が下限しきい値を下回り、予算が強制的に縮小されていない場合、クエリはより大きな共有予算を使用できます。 |

スロットから算出したメモリ予算にも `exec_mem_limit` が上限として適用されます。スロットポリシーでクエリのメモリ上限を引き上げることはできません。実際に適用される予算を超えると、スピルが有効で対象の演算子が対応している場合はスピルが発生するか、クエリがキャンセルされることがあります。`max_concurrency` には、`slot_memory_policy` の設定に合わせて適切な正の値を指定してください。

## クエリのスピルを有効にする {#enable-query-spilling}

<!-- Knowledge type: procedure -->

### ステップ 1：BE のスピルパスを設定する {#step-1-configure-be-spill-paths}

以下の設定を `be.conf` に追加します。変更を反映するには、**変更後に BE を再起動する必要があります**。

```properties
spill_storage_root_path=/mnt/disk1/spilltest/doris/be/storage;/mnt/disk2/doris-spill;/mnt/disk3/doris-spill
spill_storage_limit=100%
```

| パラメーター | 説明 |
|------|------|
| `spill_storage_root_path` | スピルファイルの保存先です。デフォルトは `storage_root_path` と同じ値です。専用ディスク上のパスを推奨します。 |
| `spill_storage_limit` | スピルファイルに使用できるディスク容量の上限です。絶対値（`100G` や `1T` など）または割合（デフォルトは `20%`）で指定できます。専用ディスクを使用する場合は `100%` に設定できます。 |

### ステップ 2：FE のセッション変数を設定する {#step-2-configure-fe-session-variables}

```sql
SET enable_spill = true;
SET exec_mem_limit = 10g;
SET query_timeout = 3600;
```

| 変数 | 説明 |
|------|------|
| `enable_spill` | スピルを有効にするかどうかを指定します。デフォルトは `false` です。有効にすると、メモリが逼迫したときに自動的にスピルが発生します。 |
| `exec_mem_limit` | 単一のクエリが使用できるメモリの上限です。 |
| `query_timeout` | スピルによってクエリの応答時間が延びるため、それに応じてタイムアウト（秒単位）を引き上げます。 |

### ステップ 3：ワークロードグループを設定する（任意） {#step-3-configure-workload-group-optional}

単一のワークロードグループがプロセスメモリを使い切らないように、`max_memory_percent` を調整します。

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('max_memory_percent'='90%');
```

大規模なクエリから先にスピルするよう、スロットベースの動的メモリ割り当てを有効にします。

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('slot_memory_policy'='dynamic');
```

### 集約処理でスピルが始まった後のメモリしきい値 {#memory-threshold-after-aggregation-starts-spilling}

バージョン 4.1.6 と 4.2.0 では、[spill_aggregation_sink_mem_limit_bytes](../../sql-manual/basic-element/session-variables.md#spill_aggregation_sink_mem_limit_bytes) のデフォルト値が 64 GiB から 64 MiB に引き下げられました。このしきい値は、集約処理でスピルが始まった後にのみ適用されます。アップグレード後に書き込み回数が変わった場合は、セッションで以前の設定値が引き続き使われていないか確認してください。Doris は 4 GiB を超える値を 4 GiB に制限します。

4.1.6 および 4.2.0 以降、FE はスピルのパーティション数、再帰の深さ、バッファサイズ、ソートマージのメモリ予算についても、許容範囲外の値を最も近い境界値に補正します。開発版では、新たに負の値を設定しようとすると拒否され、非負の値のみが補正の対象となります。これらの設定を調整した後、`SHOW VARIABLES LIKE 'spill_%';` を実行して、現在のセッションで有効な値を確認してください。デフォルト値と許容範囲については、[スピル設定](../../sql-manual/basic-element/session-variables.md#spill-settings)を参照してください。

## スピルの状況を監視する {#monitor-spilling-status}

<!-- Knowledge type: monitoring and operations -->

### 監査ログ {#audit-log}

FE の監査ログには、スピル時の読み取り量と書き込み量を記録するために次のフィールドが追加されます。

```
SpillWriteBytesToLocalStorage=503412182|SpillReadBytesFromLocalStorage=503412182
```

| フィールド | 説明 |
|------|------|
| `SpillWriteBytesToLocalStorage` | スピル時にディスクへ書き込んだデータの総量（バイト）。 |
| `SpillReadBytesFromLocalStorage` | スピル時にディスクから読み取ったデータの総量（バイト）。 |

### クエリプロファイル {#query-profile}

クエリでスピルが発生すると、プロファイルに `Spill` で始まるカウンターが表示されます。以下は HashJoin Build HashTable の例です。

```
PARTITIONED_HASH_JOIN_SINK_OPERATOR  (id=4  ,  nereids_id=179):(ExecTime:  6sec351ms)
      -  Spilled:  true
      -  CloseTime:  528ns
      -  ExecTime:  6sec351ms
      -  InitTime:  5.751us
      -  InputRows:  6.001215M  (6001215)
      -  MemoryUsage:  0.00  
      -  MemoryUsagePeak:  554.42  MB
      -  MemoryUsageReserved:  1024.00  KB
      -  OpenTime:  2.267ms
      -  PendingFinishDependency:  0ns
      -  SpillBuildTime:  2sec437ms
      -  SpillInMemRow:  0
      -  SpillMaxRowsOfPartition:  68.569K  (68569)
      -  SpillMinRowsOfPartition:  67.455K  (67455)
      -  SpillPartitionShuffleTime:  836.302ms
      -  SpillPartitionTime:  131.839ms
      -  SpillTotalTime:  5sec563ms
      -  SpillWriteBlockBytes:  714.13  MB
      -  SpillWriteBlockCount:  1.344K  (1344)
      -  SpillWriteFileBytes:  244.40  MB
      -  SpillWriteFileTime:  350.754ms
      -  SpillWriteFileTotalCount:  32
      -  SpillWriteRows:  6.001215M  (6001215)
      -  SpillWriteSerializeBlockTime:  4sec378ms
      -  SpillWriteTaskCount:  417
      -  SpillWriteTaskWaitInQueueCount:  0
      -  SpillWriteTaskWaitInQueueTime:  8.731ms
      -  SpillWriteTime:  5sec549ms
```

`Spilled: true` は、その演算子でスピルが発生したことを示します。

### システムテーブル `backend_active_tasks` {#system-table-backend_active_tasks}

二つの新しい列が `information_schema.backend_active_tasks` に追加され、実行中のクエリのスピル量をリアルタイムで確認できるようになりました。

| 列 | 説明 |
|------|------|
| `SPILL_WRITE_BYTES_TO_LOCAL_STORAGE` | 現在のクエリがディスクに書き込み済みのスピルデータ量（バイト）。 |
| `SPILL_READ_BYTES_FROM_LOCAL_STORAGE` | 現在のクエリがディスクから読み取り済みのスピルデータ量（バイト）。 |

```sql
SELECT * FROM information_schema.backend_active_tasks;
```

出力例

```
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| BE_ID | FE_HOST    | WORKLOAD_GROUP_ID | QUERY_ID                          | TASK_TIME_MS | TASK_CPU_TIME_MS | SCAN_ROWS | SCAN_BYTES | BE_PEAK_MEMORY_BYTES | CURRENT_USED_MEMORY_BYTES | SHUFFLE_SEND_BYTES | SHUFFLE_SEND_ROWS | QUERY_TYPE | SPILL_WRITE_BYTES_TO_LOCAL_STORAGE | SPILL_READ_BYTES_FROM_LOCAL_STORAGE |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
| 10009 | 10.16.10.8 |                 1 | 6f08c74afbd44fff-9af951270933842d |        13612 |            11025 |  12002430 | 1960955904 |            733243057 |                  70113260 |                  0 |                 0 | SELECT     |                          508110119 |                            26383070 |
| 10009 | 10.16.10.8 |                 1 | 871d643b87bf447b-865eb799403bec96 |            0 |                0 |         0 |          0 |                    0 |                         0 |                  0 |                 0 | SELECT     |                                  0 |                                   0 |
+-------+------------+-------------------+-----------------------------------+--------------+------------------+-----------+------------+----------------------+---------------------------+--------------------+-------------------+------------+------------------------------------+-------------------------------------+
```

## パフォーマンスの参考値（TPC-DS 10TB） {#performance-reference-tpc-ds-10tb}

<!-- Knowledge type: test data -->

以下は、Alibaba Cloud のサーバーでクエリを一つずつ実行したテストの結果です。スピルを利用すると、TPC-DS の全 99 クエリが、メモリ容量とデータ量の比が約 **1:52** という極端な条件でも完了することを確認しました。

**テスト環境**

- 1 FE（16 vCPU コア、32 GiB のメモリ、ecs.c6.4xlarge）
- 3 BE（16 vCPU コア、64 GiB のメモリ、ecs.g6.4xlarge）
- テストデータは TPC-DS 10TB で、Alibaba Cloud DLF Catalog 経由でマウント

**合計実行時間は 28,102.386 秒**

| クエリ | 実行時間（ms） | クエリ | 実行時間（ms） | クエリ | 実行時間（ms） |
|-------|---------|-------|---------|-------|---------|
| query1 | 29092 | query34 | 84055 | query67 | 3939554 |
| query2 | 130003 | query35 | 69885 | query68 | 183648 |
| query3 | 96119 | query36 | 148662 | query69 | 11031 |
| query4 | 1199097 | query37 | 21598 | query70 | 137901 |
| query5 | 212719 | query38 | 164746 | query71 | 166454 |
| query6 | 62259 | query39 | 5874 | query72 | 2859001 |
| query7 | 209154 | query40 | 51602 | query73 | 92015 |
| query8 | 62433 | query41 | 563 | query74 | 336694 |
| query9 | 579371 | query42 | 93005 | query75 | 838989 |
| query10 | 54260 | query43 | 67769 | query76 | 174235 |
| query11 | 560169 | query44 | 79527 | query77 | 174525 |
| query12 | 26084 | query45 | 26575 | query78 | 1956786 |
| query13 | 228756 | query46 | 134991 | query79 | 162259 |
| query14 | 1137097 | query47 | 161873 | query80 | 602088 |
| query15 | 27509 | query48 | 153657 | query81 | 16184 |
| query16 | 84806 | query49 | 259387 | query82 | 56292 |
| query17 | 288164 | query50 | 141421 | query83 | 26211 |
| query18 | 94770 | query51 | 158056 | query84 | 11906 |
| query19 | 124955 | query52 | 91392 | query85 | 57739 |
| query20 | 30970 | query53 | 89497 | query86 | 34350 |
| query21 | 4333 | query54 | 124118 | query87 | 173631 |
| query22 | 9890 | query55 | 82584 | query88 | 449003 |
| query23 | 1757755 | query56 | 152110 | query89 | 113799 |
| query24 | 399553 | query57 | 83417 | query90 | 30825 |
| query25 | 291474 | query58 | 259580 | query91 | 12239 |
| query26 | 79832 | query59 | 177125 | query92 | 26695 |
| query27 | 175894 | query60 | 161729 | query93 | 275828 |
| query28 | 647497 | query61 | 258058 | query94 | 56464 |
| query29 | 1299597 | query62 | 39619 | query95 | 64932 |
| query30 | 11434 | query63 | 91258 | query96 | 48102 |
| query31 | 106665 | query64 | 234882 | query97 | 597371 |
| query32 | 33481 | query65 | 278610 | query98 | 112399 |
| query33 | 146101 | query66 | 90246 | query99 | 64472 |

今後は、Window Function や Intersect など、さらに多くの演算子にスピルの対応範囲を広げ、スピルのパフォーマンスも引き続き最適化していきます。
