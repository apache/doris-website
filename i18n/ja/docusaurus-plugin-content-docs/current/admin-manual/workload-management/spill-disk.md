---
{
    "title": "クエリの中間結果をディスクにスピルする",
    "sidebar_label": "中間結果のディスクスピル",
    "language": "ja",
    "description": "大規模なクエリや ETL タスクの実行中にメモリが不足した場合、Doris は中間結果をディスクにスピルして、OOM エラーを回避しながら処理を続行できます。この記事では、スピルの仕組み、設定方法、監視方法を説明します。",
    "keywords": ["スピル", "ディスクスピル", "大規模クエリのメモリ不足", "OOM", "メモリ管理", "Workload Group", "クエリの安定性"]
}
---

<!-- Knowledge type: concept introduction + procedure -->

## スピルが必要な理由 {#why-spilling-is-needed}

Doris の計算レイヤーは MPP アーキテクチャに基づいています。すべての計算タスクは BE のメモリ上で実行され、ノード間のデータ交換にもメモリを使うため、メモリ管理はクエリの安定性に直接影響します。**ETL データ処理、複数テーブルにまたがるマテリアライズドビューの処理、複雑なアドホッククエリ**を Doris に移行するユーザーが増えるにつれ、単一ノードのメモリにすべての中間状態を保持しきれないケースが増えています。

**スピル**（ディスクへの退避）は、集約の中間状態やソートの一時データなどをディスクに書き込み、メモリが不足しているクエリの実行を続けられるようにする仕組みです。次の三つの利点があります。

| 利点 | 説明 |
|------|------|
| 拡張性 | 単一ノードのメモリ上限を超えるデータセットを処理できる |
| 安定性 | メモリ不足によるクエリエラーやプロセスのクラッシュを減らせる |
| 柔軟性 | ハードウェアを追加せずに、より複雑なクエリを実行できる |

現在スピルに対応している演算子は、Hash Join、Aggregation、Sort、CTE です。

:::caution 注意
スピルによってディスク I/O が増え、クエリの実行時間が大幅に延びることがあります。それに応じてセッション変数 `query_timeout` の値を大きくしてください。通常のデータロードやクエリへの影響を抑えるには、スピル用ディレクトリに専用ディスクをマウントするか、SSD を使用してください。

**クエリのスピルはデフォルトで無効です。**
:::

## スピルが発生する仕組み {#how-spilling-is-triggered}

Doris は**メモリ予約**の仕組みを使って、スピルを開始するタイミングを制御します。

1. クエリの実行中に、Doris は各 Block の処理に必要なメモリを見積もり、統合メモリマネージャーに割り当てを要求します。
2. グローバルメモリアロケーターは、要求されたメモリを割り当てると、クエリ、Workload Group、プロセスのいずれかのメモリ上限を超えるかどうかを確認します。
3. 上限を超える場合、要求は失敗します。Doris はそのクエリを一時停止し、クエリ内でメモリ使用量が最も大きい演算子をスピルさせます。
4. スピルが完了すると、クエリの実行を再開します。

## メモリ管理の階層 {#memory-management-hierarchy}

Doris のメモリ管理は、**プロセスレベル -> Workload Group レベル -> クエリレベル**の三階層で構成されます。スピルの動作には、すべての階層の制約が適用されます。

### プロセスレベルのメモリ（BE） {#process-level-memory-be}

`mem_limit` は `be.conf` で指定するパラメータで、BE プロセス全体のメモリ上限を設定します。メモリ使用量がこのしきい値を超えると、Doris はその時点でメモリを要求しているクエリをキャンセルします。さらに、非同期のバックグラウンドタスクが一部のクエリを終了させるか、キャッシュを解放します。

**デプロイ形態ごとの注意点**

- **同一ホストへの混在デプロイ**。BE が FE、Kafka、HDFS などのプロセスとホストを共有すると、実際に利用できるメモリが `mem_limit` を大幅に下回ることがあります。その場合、メモリ解放の仕組みが機能せず、OS の OOM Killer が作動します。
- **コンテナへのデプロイ**。K8s や Cgroup の環境では、Doris がコンテナのメモリ設定を自動検出するため、手動で調整する必要はありません。

### Workload Group のメモリ {#workload-group-memory}

<!-- Knowledge type: parameter reference -->

| パラメータ | 説明 |
|------|------|
| `max_memory_percent` | この Workload Group が使用できるプロセスメモリの最大割合です。超過すると、スピルが発生するか、クエリが強制終了されます。 |
| `min_memory_percent` | この Workload Group に保証されるメモリの最小割合です。メモリが逼迫すると、ほかのグループにも十分なメモリを確保できるよう、システムがこの値に基づいてメモリを割り当てます。 |
| `memory_low_watermark` | メモリの低ウォーターマークです。デフォルトはグループのメモリ上限の 75% です。このしきい値を超えると、クエリは低メモリモードに移行します。 |
| `memory_high_watermark` | メモリの高ウォーターマークです。デフォルトはグループのメモリ上限の 85% です。メモリ逼迫時の制御や、スロットに割り当てるメモリ量の算出に使います。 |

同じコンピュートグループ（非クラウドモードでは同じリソースグループ）に属するすべての Workload Group の `min_memory_percent` の合計は 100% 以下にする必要があります。また、各グループの `min_memory_percent` はそのグループの `max_memory_percent` 以下にする必要があります。

### クエリレベルのメモリ {#query-level-memory}

#### 静的メモリ割り当て {#static-memory-allocation}

`exec_mem_limit` はクエリの実行前にセッション変数として設定します。実行中に動的に変更することはできません。

:::warning アップグレード時の注意
`exec_mem_limit` のデフォルト値は **バージョン 3.1** より前は 2 GB でした。バージョン 3.1 以降は 100 GB に変更され、この上限が BE 側で実際に適用されます。既存のクエリが上限超過でキャンセルされたり、意図せずスピルしたりするのを防ぐため、バージョン 3.1 以降にアップグレードする前に、このパラメータを明示的に `100g` に設定してください。
:::

#### スロットを使った動的メモリ割り当て {#slot-based-dynamic-memory-allocation}

静的割り当てでは、個々のクエリに必要なメモリを正確に見積もるのが難しく、プロセスメモリの半分など、大きすぎる値を設定しがちです。その結果、メモリを細かく制御できなくなります。Workload Group のスロット機構は、この問題を解消します。

**スロットへの割り当ての仕組み**

- Workload Group のメモリ上限（以下では `group_memory_limit`）は `max_memory_percent / 100 x BE process memory limit` で求めます。BE プロセスのメモリ上限は `mem_limit` によって決まり、設定先は `be.conf` です。`group_memory_limit` はここでの説明用の計算値であり、Workload Group のプロパティ一覧には含まれません。スロットへの割り当てには、高ウォーターマークから求めたメモリ割り当て枠 `slot_memory_budget = group_memory_limit x memory_high_watermark / 100` を使います。`max_concurrency` が正の値の場合、固定ポリシーでは各スロットの割り当て枠が `slot_memory_budget / max_concurrency` になります。
- デフォルトでは、各クエリが 1 スロットを使用します。クエリにより多くのメモリを割り当てるには、セッション変数 `query_slot_count` を変更します。
- クエリが使用するスロット数を増やすと、その Workload Group で同時に実行できるクエリ数が自動的に減り、新しいクエリはキューに入ります。

**`slot_memory_policy` に指定できる値**

| 値 | 説明 |
|----|------|
| `none` | デフォルトです。スロット単位のメモリ配分は行われません。`exec_mem_limit` とグループのメモリ上限は引き続き適用されます。 |
| `fixed` | クエリごとのスロットメモリ割り当て枠は `slot_memory_budget x query_slot_count / max_concurrency` です。同時実行数に基づく固定割り当てです。 |
| `dynamic` | メモリが逼迫すると、各クエリには `slot_memory_budget x query_slot_count / sum(running query slots)` に応じたメモリが割り当てられます（バイト単位の丸めは考慮しません）。メモリ使用量が低ウォーターマークを下回り、割り当ての強制的な引き締めも行われていない場合、クエリはより大きな共有の割り当て枠を利用できます。 |

スロットから算出したメモリ割り当て枠にも `exec_mem_limit` が上限として適用されます。スロットポリシーを変えても、クエリに設定されたこの上限は変わりません。適用される割り当て枠を超えると、スピルが有効で対象の演算子が対応している場合はスピルが発生することがあり、クエリがキャンセルされることもあります。`max_concurrency` には、`slot_memory_policy` を設定する際に適切な正の値を指定してください。

## クエリのスピルを有効にする {#enable-query-spilling}

<!-- Knowledge type: procedure -->

### 手順 1. BE のスピル先パスを設定する {#step-1-configure-be-spill-paths}

次の設定を `be.conf` に追加します。設定を反映するには、**変更後に BE を再起動する必要があります**。

```properties
spill_storage_root_path=/mnt/disk1/spilltest/doris/be/storage;/mnt/disk2/doris-spill;/mnt/disk3/doris-spill
spill_storage_limit=100%
```

| パラメータ | 説明 |
|------|------|
| `spill_storage_root_path` | スピルファイルの保存先パスです。デフォルトでは `storage_root_path` と同じ値が使われます。専用ディスク上のパスを推奨します。 |
| `spill_storage_limit` | スピルファイルが使用できるディスク容量の上限です。絶対値（`100G` や `1T` など）または割合（デフォルトは `20%`）を指定できます。専用ディスクを使用する場合は `100%` に設定できます。 |

### 手順 2. FE のセッション変数を設定する {#step-2-configure-fe-session-variables}

```sql
SET enable_spill = true;
SET exec_mem_limit = 10g;
SET query_timeout = 3600;
```

| 変数 | 説明 |
|------|------|
| `enable_spill` | スピルを有効にするかどうかを指定します。デフォルトは `false` です。有効にすると、メモリが逼迫したときに自動的にスピルが発生します。 |
| `exec_mem_limit` | 単一のクエリが使用できるメモリの上限です。 |
| `query_timeout` | スピルによってクエリの実行時間が延びるため、それに応じてタイムアウト値（秒）を大きくします。 |

### 手順 3. Workload Group を設定する（任意） {#step-3-configure-workload-group-optional}

単一の Workload Group がプロセスのメモリを使い切らないように、`max_memory_percent` を調整します。

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('max_memory_percent'='90%');
```

大規模なクエリから先にスピルするように、スロットを使った動的メモリ割り当てを有効にします。

```sql
ALTER WORKLOAD GROUP normal PROPERTIES ('slot_memory_policy'='dynamic');
```

## スピルの状態を監視する {#monitor-spilling-status}

<!-- Knowledge type: monitoring and operations -->

### 監査ログ {#audit-log}

FE の監査ログには、スピルによる読み書きのデータ量を記録する次のフィールドが追加されます。

```
SpillWriteBytesToLocalStorage=503412182|SpillReadBytesFromLocalStorage=503412182
```

| フィールド | 説明 |
|------|------|
| `SpillWriteBytesToLocalStorage` | スピル中にディスクに書き込んだデータの総量（バイト）。 |
| `SpillReadBytesFromLocalStorage` | スピル中にディスクから読み込んだデータの総量（バイト）。 |

### Query Profile {#query-profile}

クエリでスピルが発生すると、Query Profile に `Spill` で始まるカウンターが表示されます。次は、HashJoin でハッシュテーブルを構築する処理の例です。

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

`information_schema.backend_active_tasks` に追加された次の二つの列で、実行中のクエリのスピル量をリアルタイムに確認できます。

| 列 | 説明 |
|------|------|
| `SPILL_WRITE_BYTES_TO_LOCAL_STORAGE` | 実行中のクエリがその時点までにディスクに書き込んだスピルデータの量（バイト）。 |
| `SPILL_READ_BYTES_FROM_LOCAL_STORAGE` | 実行中のクエリがその時点までにディスクから読み込んだスピルデータの量（バイト）。 |

```sql
SELECT * FROM information_schema.backend_active_tasks;
```

**出力例**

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

以下は Alibaba Cloud のサーバーでクエリを一つずつ実行したテストの結果です。メモリ容量とデータ量の比が約 **1:52** という厳しい条件でも、スピルを使うことで TPC-DS の全 99 クエリが完了することを確認しました。

**テスト環境**

- FE 1 台。16 vCPU コア、メモリ 32 GiB（ecs.c6.4xlarge）
- BE 3 台。各 16 vCPU コア、メモリ 64 GiB（ecs.g6.4xlarge）
- テストデータは TPC-DS 10TB。Alibaba Cloud DLF Catalog 経由でマウント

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

今後は Window Function や Intersect など、より多くの演算子をスピルに対応させるとともに、スピルのパフォーマンスも引き続き最適化します。
