---
{
    "title": "ワークロードの分析と診断：実行時の監視と履歴監査",
    "sidebar_label": "ワークロード分析",
    "language": "ja",
    "description": "リアルタイム監視と過去の監査ログを使って、クラスタのボトルネックを特定し、異常な SQL を調査して、クラスタの可用性を迅速に回復する方法を説明します。",
    "keywords": ["ワークロード管理", "ワークロードグループ", "クラスタ診断", "異常な SQL", "監査ログ", "リソースのボトルネック", "CPU メモリ IO", "クエリの強制終了", "backend_active_tasks", "active_queries"]
}
---

<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

クラスタのワークロード分析は、可用性が低下したときに影響を速やかに抑えるための**実行時分析**と、事後に監査ログから不適切なワークロードを特定するための**履歴データ分析**の二段階に分かれます。

## 適用場面 {#applicable-scenarios}

| 場面 | 実施するタイミング | 主な手段 |
|------|----------|----------|
| 実行時分析 | 監視で CPU / メモリ / IO の使用量が異常に増加したとき | `workload_group_resource_usage`、`backend_active_tasks`、KILL 文 |
| 履歴データ分析 | 障害の事後検証や定期点検を行うとき | 監査ログテーブル、パーセンタイル関数、SQL チューニング |

## 実行時のワークロード分析 {#runtime-workload-analysis}

<!-- Knowledge type: Procedure -->

監視でクラスタの可用性の低下を検知したら、以下の手順で対処します。

### ステップ 1：リソースのボトルネックの種類を特定する {#step-1-determine-the-type-of-resource-bottleneck}

監視データから、現在の主なボトルネックがメモリ、CPU、IO のどれかを特定します。いずれも使用量が多い場合は、メモリの問題を優先して対処します。

### ステップ 2：リソース使用量の多いワークロードグループを特定する {#step-2-find-the-workload-group-with-the-highest-resource-usage}

`workload_group_resource_usage` テーブルのデータを該当するリソース指標の降順に並べ、使用量が上位 N 件のグループを特定します。詳細は[よく使う診断 SQL](#common-diagnostic-sql)を参照してください。

### ステップ 3：使用量の多いグループのクエリ同時実行数を制限する {#step-3-limit-query-concurrency-for-high-usage-groups}

クラスタのリソースが逼迫している場合は、対象グループのクエリの最大同時実行数を引き下げます。これにより、新たなクエリが次々と実行されてリソースが枯渇するのを防ぎます。

### ステップ 4：使用量の多いグループの負荷を抑える {#step-4-apply-degradation-to-high-usage-groups}

<!-- Knowledge type: Configuration parameters -->

ボトルネックの種類に応じて、負荷を抑える方法を選びます。

| ボトルネックの種類 | 負荷を抑える方法 | 補足 |
|----------|----------|------|
| CPU | `max_cpu_percent` を引き下げ、`min_cpu_percent` が新しい上限以下になるようにする | CPU リソースを他のグループに譲り、他のグループへの影響を避ける |
| IO | `read_bytes_per_second` を設定する | 対象グループのディスク読み取り速度に上限を設ける |
| メモリ | `max_memory_percent` を引き下げ、`min_memory_percent` が新しい上限以下になるようにする | メモリの一部が解放される一方で、対象グループのクエリが多数失敗する可能性がある |

### ステップ 5：根本原因をさらに調べる {#step-5-further-analyze-the-root-cause}

負荷を抑えると、通常はクラスタの可用性がある程度回復します。この段階で、リソース使用量の急増がクエリ全体の同時実行数の増加によるものか、特定の大規模なクエリによるものかを調べます。大規模なクエリが原因であれば、KILL 文で速やかに終了させ、障害からの復旧を早めます。

### ステップ 6：異常な SQL を特定して強制終了する {#step-6-locate-and-kill-abnormal-sql}

`backend_active_tasks` と `active_queries` を組み合わせて、リソース使用量が異常な SQL を特定します。KILL 文で対象のクエリを終了させ、リソースを解放します。詳細は[よく使う診断 SQL](#common-diagnostic-sql)を参照してください。

## 履歴データ分析 {#historical-data-analysis}

<!-- Knowledge type: Procedure -->

Doris の監査ログテーブルには、SQL の実行に関する概要が記録されます。この情報を使って、事後に不適切なクエリを特定できます。

### ステップ 1：過去のリソースのボトルネックを監視データで確認する {#step-1-confirm-historical-resource-bottlenecks-through-monitoring}

過去の監視データを確認して、クラスタのボトルネックの種類（CPU、メモリ、IO）を特定し、調査対象の時間範囲を絞り込みます。

### ステップ 2：監査ログから異常な SQL を特定する {#step-2-locate-abnormal-sql-from-the-audit-log}

異常な SQL は、次のいずれかの基準で判定できます。

- **業務上の想定に基づく判定**では、大半のクエリのレイテンシが秒単位で、スキャン行数が数千万行規模であれば、数億行や数十億行をスキャンする SQL を異常とみなし、手動で対処します。

- **パーセンタイルの基準値に基づく判定**は、業務側でリソース使用量の想定値がない場合に使えます。CPU がボトルネックの場合は、まずパーセンタイル関数を使い、過去の一定期間におけるクエリの CPU 時間の tp50/tp75/tp99/tp999 を平常時の基準値として算出します。次に、現在の期間の同じ時間枠で算出したパーセンタイル値と比較します。たとえば、過去の tp999 が 1 分で、現在の tp50 が 1 分に達している場合、現在の期間に CPU 時間が 1 分を超える SQL 文が多数実行されていることを示します。これらの SQL 文を異常と判定できます。他のリソース指標にも同じ方法を適用できます。

### ステップ 3：異常な SQL を最適化する {#step-3-optimize-abnormal-sql}

リソース使用量が異常な SQL を最適化します。一般的には、SQL の書き換え、テーブルスキーマの最適化、並列度の調整によって、SQL 文ごとのリソース使用量を削減します。

### ステップ 4：スケールアウトや流量制限が必要かを判断する {#step-4-decide-whether-to-scale-out-or-throttle}

監査ログで個々の SQL 文のリソース使用量が正常であることを確認できた場合は、監視データと監査ログを使って、当時の SQL 文の実行件数が過去の水準を上回っていたかを調べます。大幅に増えていた場合は、アクセストラフィックが増加したかを上流の業務システムの担当者に確認し、クラスタをスケールアウトするか、キューイングと流量制限を有効にするかを判断します。

## よく使う診断 SQL {#common-diagnostic-sql}

<!-- Knowledge type: Procedure -->

:::tip 補足
`active_queries` には FE に登録されたクエリが記録され、`backend_active_tasks` には BE で実行中のタスクが記録されます。Stream Load など、FE への登録対象外のクエリもあります。そのため、`backend_active_tasks` を左側にして `active_queries` と LEFT JOIN したときに、対応する行がなくても正常です。

- クエリの種類が SELECT の場合、両方のテーブルの `queryId` は同じです。
- クエリの種類が Stream Load の場合、`queryId` は `active_queries` 側では空で、`queryId` は `backend_active_tasks` 側ではその Stream Load の ID です。
:::

**1. ワークロードグループごとのリソース使用量を確認する（メモリ / CPU / IO の降順）**

```sql
SELECT be_id, workload_group_id, memory_usage_bytes, cpu_usage_percent, local_scan_bytes_per_second
FROM workload_group_resource_usage
ORDER BY memory_usage_bytes DESC, cpu_usage_percent DESC, local_scan_bytes_per_second DESC;
```

**2. CPU 使用量の上位 N 件の SQL**

```sql
SELECT
    t1.query_id AS be_query_id,
    t1.query_type,
    t2.query_id,
    t2.workload_group_id,
    t2.`database`,
    t1.cpu_time,
    t2.`sql`
FROM
    (SELECT query_id, query_type, sum(task_cpu_time_ms) AS cpu_time
     FROM backend_active_tasks
     GROUP BY query_id, query_type) t1
LEFT JOIN active_queries t2 ON t1.query_id = t2.query_id
ORDER BY cpu_time DESC
LIMIT 10;
```

**3. メモリ使用量の上位 N 件の SQL**

```sql
SELECT
    t1.query_id AS be_query_id,
    t1.query_type,
    t2.query_id,
    t2.workload_group_id,
    t1.mem_used
FROM
    (SELECT query_id, query_type, sum(current_used_memory_bytes) AS mem_used
     FROM backend_active_tasks
     GROUP BY query_id, query_type) t1
LEFT JOIN active_queries t2 ON t1.query_id = t2.query_id
ORDER BY mem_used DESC
LIMIT 10;
```

**4. スキャンデータ量の上位 N 件の SQL**

```sql
SELECT
    t1.query_id AS be_query_id,
    t1.query_type,
    t2.query_id,
    t2.workload_group_id,
    t1.scan_rows,
    t1.scan_bytes
FROM
    (SELECT query_id, query_type, sum(scan_rows) AS scan_rows, sum(scan_bytes) AS scan_bytes
     FROM backend_active_tasks
     GROUP BY query_id, query_type) t1
LEFT JOIN active_queries t2 ON t1.query_id = t2.query_id
ORDER BY scan_rows DESC, scan_bytes DESC
LIMIT 10;
```

**5. ワークロードグループごとのスキャンデータ量を集計する**

```sql
SELECT
    t2.workload_group_id,
    sum(t1.scan_rows) AS wg_scan_rows,
    sum(t1.scan_bytes) AS wg_scan_bytes
FROM
    (SELECT query_id, sum(scan_rows) AS scan_rows, sum(scan_bytes) AS scan_bytes
     FROM backend_active_tasks
     GROUP BY query_id) t1
LEFT JOIN active_queries t2 ON t1.query_id = t2.query_id
GROUP BY t2.workload_group_id
ORDER BY wg_scan_rows DESC, wg_scan_bytes DESC;
```

**6. ワークロードグループごとにキューで待機中のクエリと待機時間を確認する**

```sql
SELECT
    workload_group_id,
    query_id,
    query_status,
    now() - queue_start_time AS queued_time
FROM active_queries
WHERE query_status = 'queued'
ORDER BY workload_group_id;
```
