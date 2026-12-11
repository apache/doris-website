---
{
    "title": "同時実行制御とキューイング：同時実行数が多い場合の OOM やシステムのハングを防ぐ",
    "sidebar_label": "同時実行制御とキューイング",
    "language": "ja",
    "description": "Doris のワークロードグループで同時実行数の上限とキューイングのポリシーを設定し、同時実行数が多い場合の OOM やシステムのハングを防ぎます。",
    "keywords": ["同時実行制御", "キューイング", "ワークロードグループ", "max_concurrency", "max_queue_size", "queue_timeout", "高い同時実行数", "OOM", "リソース管理", "クエリの実行制限"]
}
---

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: High-concurrency query throttling / OOM prevention / System resource management -->

同時実行制御とキューイングは、Doris のワークロード管理の中核をなす仕組みです。同時に実行するクエリの数がシステムの上限を超えると、Doris は超過分のクエリを待機キューに入れます。これにより、超過分のクエリを即時に拒否せずに過負荷を抑え、OOM やシステムのハングなどを防ぎます。

この仕組みは **ワークロードグループ** で実現します。ワークロードグループごとに、同時実行数の上限、キューの長さ、キューの待機タイムアウトを設定できます。

## 同時実行制御とキューイングを設定する {#configure-concurrency-control-and-queuing}

<!-- Knowledge type: Procedure -->

**目的**：ワークロードグループを作成または変更し、クエリの同時実行数を制限してキューイングを有効にします。

**コマンド**：

```sql
CREATE WORKLOAD GROUP IF NOT EXISTS queue_group
PROPERTIES (
    "max_concurrency" = "10",
    "max_queue_size" = "20",
    "queue_timeout" = "3000"
);
```

この CREATE の例は非クラウドモード用です。クラウドモードでは、グループ名の後に `FOR <compute_group>` を追加します。詳細は[ワークロードグループをコンピュートグループに紐付ける](./workload-group-bind-compute-group)を参照してください。

**パラメータの説明**：

| パラメータ | 型 | デフォルト値 | 範囲 | 説明 |
|---|---|---|---|---|
| `max_concurrency` | 整数 | 2147483647 | [0, 2147483647] | クエリの同時実行数の上限です。デフォルト値は整数型の最大値で、同時実行数は無制限です。実行中のクエリ数が上限に達すると、新しいクエリはキューイングの対象になります。 |
| `max_queue_size` | 整数 | 0 | [0, 2147483647] | 待機キューの長さです。キューが満杯になると、新しいクエリは直ちに拒否されます。デフォルト値は 0 で、キューイングは行われません。 |
| `queue_timeout` | 整数 | 0 | [0, 2147483647] | キューの待機タイムアウト（ミリ秒）です。デフォルトの 0 では、クエリのタイムアウト値が使われます。正の値を指定すると、指定値とクエリのタイムアウト値のうち小さい方が使われます。ゼロを指定した場合も、待機キューを利用できるかどうかは `max_queue_size` の設定で決まります。 |

**設定例の動作**：

FE が単一の場合、上記の設定は次のように動作します。

- 各クエリがデフォルトの 1 スロットを使用する場合、このワークロードグループがこの FE 上で同時に実行できるクエリは最大 10 件です。
- 同時実行数が上限に達すると、新しいクエリは待機キューに入ります。キューには最大 20 件まで入ります。
- キュー内のクエリは最大 3 秒（3000 ミリ秒）待機し、タイムアウトするとエラーが返ります。

:::tip 複数 FE 構成での注意事項
キューイングのパラメータは **FE ごと** に適用され、クラスタ内の FE の総数は考慮されません。たとえば、次のようになります。

- `max_concurrency = 1` でクラスタ内の FE が 1 台の場合、同時に実行できる SQL は最大 1 件です。
- `max_concurrency = 1` でクラスタ内の FE が 3 台の場合、同時に実行できる SQL は最大 3 件です（FE ごとに 1 件）。

複数 FE のクラスタでは、クラスタ全体で目標とする同時実行数を FE の台数で割った値を `max_concurrency` に設定します。
:::

## 現在のキューイング状態を確認する {#view-the-current-queuing-status}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Monitor queuing / Diagnose concurrency issues -->

**目的**：ワークロードグループごとに、現在実行中のクエリ数とキューで待機中のクエリ数を確認します。

**コマンド**：

```sql
SHOW WORKLOAD GROUPS;
```

**出力例**：

```text
mysql [(none)]> SHOW WORKLOAD GROUPS\G;
*************************** 1. row ***************************
                          Id: 1
                        Name: normal
             min_cpu_percent: 0%
             max_cpu_percent: 100%
          min_memory_percent: 0%
          max_memory_percent: 100%
             max_concurrency: 2147483647
              max_queue_size: 0
               queue_timeout: 0
             scan_thread_num: 16
  max_remote_scan_thread_num: -1
  min_remote_scan_thread_num: -1
        memory_low_watermark: 75%
       memory_high_watermark: 85%
               compute_group: default
       read_bytes_per_second: -1
remote_read_bytes_per_second: -1
          slot_memory_policy: none
           running_query_num: 0
           waiting_query_num: 0
```

主なフィールド：

- `running_query_num`：現在実行中のクエリ数。
- `waiting_query_num`：現在キューで待機中のクエリ数。

## キューイングの制限を回避する（管理者操作） {#bypass-the-queuing-limit-administrator-operation}

<!-- Knowledge type: Procedure -->
<!-- Applicable scenarios: Operations / Emergency administration -->

**目的**：運用作業時に、管理者アカウントでキューイング処理をスキップして管理用 SQL を直接実行します。

**コマンド**：

```sql
SET bypass_workload_group = true;
```

**説明**：この設定はセッション変数で、現在のセッションでのみ有効です。運用作業中に限って一時的に有効にし、作業の完了後は無効にするか、接続し直してください。

## よくある質問 {#faq}

<!-- Knowledge type: Troubleshooting -->

### Q：新しいクエリがキューに入らず、すぐに失敗する {#q-a-new-query-fails-immediately-and-does-not-enter-the-queue}
同時実行数やリソースの条件を満たさず、新しいクエリを実行できない場合、`max_queue_size = 0` に設定されているか待機キューが満杯であれば、クエリは直ちに拒否されます。キューイングを有効にするには `max_queue_size > 0` に設定します。`queue_timeout` が 0 の場合は、クエリのタイムアウト値が使われます。正の値を設定すると、クエリのタイムアウトより短い待機タイムアウトを指定できます。

### Q：キューが満杯になるとクエリが拒否される {#q-queries-are-rejected-after-the-queue-is-full}
`max_queue_size` の設定値が小さすぎます。`max_queue_size` を増やすか、`max_concurrency` を引き上げてください。

### Q：複数 FE のクラスタで同時実行数の上限が想定と異なる {#q-the-concurrency-limit-in-a-multi-fe-cluster-does-not-match-expectations}
キューイングのパラメータは FE ごとに適用されます。クラスタ全体で目標とする同時実行数を FE の台数で割った値を `max_concurrency` に設定します。

### Q：管理者の操作もキューによってブロックされる {#q-administrator-operations-are-also-blocked-by-the-queue}
キューイングを回避するための変数が有効になっていません。`SET bypass_workload_group = true` を実行してください。
