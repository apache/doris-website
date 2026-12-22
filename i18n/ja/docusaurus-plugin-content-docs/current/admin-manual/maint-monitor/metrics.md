---
{
    "title": "監視メトリクス",
    "language": "ja",
    "description": "Doris の FE と BE の監視メトリクスを網羅したリファレンスです。プロセス、JVM、マシンのメトリクスを掲載し、クラスターの正常性の監視やアラートの設定に向けて、優先度 P0 の項目を明示します。"
}
---

# 監視メトリクス {#monitoring-metrics}

<!-- Knowledge type: Configuration parameters / Parameter reference -->
<!-- Applicable scenarios: Cluster health monitoring / Alert configuration / Performance troubleshooting -->

Doris の FE と BE の両方のプロセスには監視メトリクスが組み込まれており、デフォルトで Prometheus 互換形式で公開されます。本ドキュメントでは、観測可能なすべてのメトリクスを体系的に整理し、優先度（Priority）を示します。Prometheus + Grafana との連携後、監視とアラートの仕組みをすばやく構築できます。

## 利用シーン {#applicable-scenarios}

| シーン | 目的 |
| --- | --- |
| クラスターの正常性の監視 | P0 のメトリクスを使って FE/BE ノードの異常をすばやく検出する |
| アラートの設定 | QPS、エラー率、Compaction Score などのメトリクスにしきい値を設定してアラートを発報する |
| パフォーマンスのトラブルシューティング | クエリのレイテンシ、スレッドプールのキュー、メモリ使用量のメトリクスを使ってボトルネックを特定する |
| キャパシティプランニング | ディスク使用量、タブレット数、接続数からクラスターの負荷を評価する |
| インシデントの振り返り | マシンのメトリクス（CPU、IO、ネットワーク）とプロセスのメトリクスを組み合わせて障害の根本原因を分析する |

## メトリクスの分類 {#metric-categories}

Doris の監視メトリクスは、監視対象に応じて二つに分類されます。

1. **プロセス監視**：クエリ数、トランザクション数、Compaction の状態など、Doris プロセス自体の実行時メトリクスを示します。
2. **ノード監視**：CPU、メモリ、IO、ネットワークなど、Doris プロセスが動作するマシンのリソースメトリクスを示します。

## 監視メトリクスの取得 {#retrieving-monitoring-metrics}

### Prometheus 互換形式（デフォルト） {#prometheus-compatible-format-default}

FE または BE ノードの HTTP ポートに直接アクセスします。

```shell
curl http://fe_host:http_port/metrics
curl http://be_host:webserver_port/metrics
```

レスポンスの例を示します。

```text
doris_fe_cache_added{type="partition"} 0
doris_fe_cache_added{type="sql"} 0
doris_fe_cache_hit{type="partition"} 0
doris_fe_cache_hit{type="sql"} 0
doris_fe_connection_total 2
```

### JSON 形式 {#json-format}

`type=json` パラメーターを指定すると、メトリクスを JSON 形式で取得できます。

```shell
curl http://fe_host:http_port/metrics?type=json
curl http://be_host:webserver_port/metrics?type=json
```

### bvar メトリクス {#bvar-metrics}

BE と Meta Service / Recycler のプロセスは、brpc サービスを通じて bvar メトリクスも公開します。Prometheus 互換形式で取得するには `/brpc_metrics` を、名前を指定して診断情報を確認するには `/vars` を使用します。

```shell
curl http://be_host:brpc_port/brpc_metrics
curl http://be_host:brpc_port/vars
curl http://cloud_host:brpc_listen_port/brpc_metrics
```

これらのエンドポイントは、BE の `brpc_port`（デフォルトは `8060`）または Meta Service / Recycler の `brpc_listen_port`（デフォルトは `5000`）を使用します。これらは前述の FE / BE の HTTP 監視ポートとは異なります。以下の bvar 名は登録名に従っており、`doris_be_` プレフィックスが付かないものもあります。

#### バージョンの識別 {#version-identification}

バージョン 4.1.5 以降、BE と Meta Service / Recycler のバージョンメトリクスには、`/brpc_metrics` で以下のラベルが付与されます。

| メトリクス | 型 | ラベル | 意味 |
| --- | --- | --- | --- |
| `doris_be_version` | Gauge | `version`, `major`, `minor`, `patch`, `hotfix`, `short_hash` | BE のビルドバージョンとコミット識別子 |
| `doris_cloud_version` | Gauge | 上と同じ | Meta Service / Recycler のビルドバージョンとコミット識別子 |

各プロセスはバージョンサンプルを一つ公開します。メトリクス値には従来のバージョンエンコーディングが使われます。完全なバージョンは `version` ラベルで、コミット識別子は `short_hash` で確認できます。`doris_cloud_version` からは、プロセスが Meta Service、Recycler、または両方を実行しているかを判別できません。ロールを識別するには、スクレイプターゲットにラベルを追加します。

プロセスの `bvar_max_dump_multi_dimension_metric_num` 設定は、多次元 bvar サンプル数の上限を指定します。デフォルトは `5000` です。`0` を指定すると、バージョンメトリクスなどのサンプルが無効になります。BE はバージョン 4.1.5 以降でこの設定に対応しており、変更後は再起動が必要です。[BE の設定](../config/be-config.md#bvar_max_dump_multi_dimension_metric_num)を参照してください。

## 監視の優先度とベストプラクティス {#monitoring-priority-and-best-practices}

<!-- Knowledge type: Best practices -->

- 各メトリクス表の最後の列は優先度（Priority）です。**P0 が最も重要**で、値が大きいほど重要度は低くなります。まず P0 のメトリクスを監視に組み込んでください。
- 監視メトリクスの大半は Counter 型（累積値）です。**意味のある情報を得るには、一定の間隔（たとえば 15 秒ごと）でサンプリングし、単位時間あたりの変化率を計算する必要があります**。

    たとえば、`doris_fe_query_err` の変化率を計算すると、クエリのエラー率（毎秒のエラー件数）が得られます。

> 監視に役立つメトリクスをさらに充実させるため、この表へのコントリビューションを歓迎します。

## FE の監視メトリクス {#fe-monitoring-metrics}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: FE node health monitoring / Metadata sync monitoring / Query performance monitoring -->

### プロセス監視 {#process-monitoring}

| 名前 | ラベル | 単位 | 意味 | 説明 | 優先度 |
| --- | --- | --- | --- | --- | --- |
| `doris_fe_cache_added` | {type="partition"} | 数 | 新規追加された Partition Cache の累積数 |  |  |
|  | {type="sql"} | 数 | 新規追加された SQL Cache の累積数 |  |  |
| `doris_fe_cache_hit` | {type="partition"} | 数 | Partition Cache のヒット数 |  |  |
|  | {type="sql"} | 数 | SQL Cache のヒット数 |  |  |
| `doris_fe_connection_total` |  | 数 | FE の MySQL ポートへの現在の接続数 | クエリ接続数の監視に使用します。接続数が上限を超えると、新規接続を受け付けられなくなります | P0 |
| `doris_fe_counter_hit_sql_block_rule` |  | 数 | SQL BLOCK RULE によってブロックされたクエリ数 |  |  |
| `doris_fe_edit_log_clean` | {type="failed"} | 数 | 過去のメタデータログのクリーンアップに失敗した回数 | 通常は失敗しない処理です。失敗した場合は手動での対応が必要です | P0 |
|  | {type="success"} | 数 | 過去のメタデータログのクリーンアップに成功した回数 |  |  |
| `doris_fe_edit_log` | {type="accumulated_bytes"} | バイト | メタデータログへの累積書き込み量 | 変化率から書き込み速度を求め、メタデータの書き込みに遅延がないか確認します | P0 |
|  | {type="current_bytes"} | バイト | メタデータログの現在のサイズ | editlog のサイズの監視に使用します。上限を超えた場合は手動での対応が必要です | P0 |
|  | {type="read"} | 数 | メタデータログの読み取り回数 | 変化率からメタデータの読み取り頻度が正常かどうかを確認します | P0 |
|  | {type="write"} | 数 | メタデータログの書き込み回数 | 変化率からメタデータの書き込み頻度が正常かどうかを確認します | P0 |
|  | {type="current"} | 数 | メタデータログの現在の件数 | editlog の件数の監視に使用します。上限を超えた場合は手動での対応が必要です | P0 |
| `doris_fe_editlog_write_latency_ms` |  | ミリ秒 | メタデータログの書き込みレイテンシのパーセンタイル統計。たとえば、{quantile="0.75"} は書き込みレイテンシの 75 パーセンタイルを示します |  |  |
| `doris_fe_image_clean` | {type="failed"} | 数 | 過去のメタデータイメージファイルのクリーンアップに失敗した回数 | 通常は失敗しない処理です。失敗した場合は手動での対応が必要です | P0 |
|  | {type="success"} | 数 | 過去のメタデータイメージファイルのクリーンアップに成功した回数 |  |  |
| `doris_fe_image_push` | {type="failed"} | 数 | 他の FE ノードへのメタデータイメージファイルの送信に失敗した回数 |  |  |
|  | {type="success"} | 数 | 他の FE ノードへのメタデータイメージファイルの送信に成功した回数 |  |  |
| `doris_fe_image_write` | {type="failed"} | 数 | メタデータイメージファイルの生成に失敗した回数 | 通常は失敗しない処理です。失敗した場合は手動での対応が必要です | P0 |
|  | {type="success"} | 数 | メタデータイメージファイルの生成に成功した回数 |  |  |
| `doris_fe_job` |  | 数 | 種類と状態ごとのジョブ数。たとえば、{job="load", type="INSERT", state="LOADING"} は LOADING 状態にある INSERT 型のデータロードジョブ数を示します | 必要に応じて、クラスター内のジョブ数を種類ごとに確認します | P0 |
| `doris_fe_max_journal_id` |  | 数 | 現在の FE ノードにおけるメタデータログ ID の最大値。Master FE では現時点までに書き込んだログの最大 ID、その他の FE では現時点までにリプレイしたログの最大 ID です | 複数の FE 間で ID に大きな差がないか確認します。差が大きい場合はメタデータの同期に問題があります | P0 |
| `doris_fe_max_tablet_compaction_score` |  | 数 | すべての BE ノードにおける Compaction Score の最大値 | 現在のクラスターで Compaction Score の最大値が高すぎないか確認します。値が高いとクエリや書き込みに遅延が発生することがあります | P0 |
| `doris_fe_qps` |  | 数/秒 | 現在の FE における毎秒のクエリ数（クエリリクエストのみを集計） | QPS | P0 |
| `doris_fe_query_err` |  | 数 | 失敗したクエリの累積数 |  |  |
| `doris_fe_query_err_rate` |  | 数/秒 | 毎秒のクエリ失敗数 | クラスターでクエリエラーが発生しているか確認します | P0 |
| `doris_fe_query_latency_ms` |  | ミリ秒 | クエリリクエストのレイテンシのパーセンタイル統計。たとえば、{quantile="0.75"} はクエリレイテンシの 75 パーセンタイルを示します | 各パーセンタイルのクエリレイテンシを詳しく確認します | P0 |
| `doris_fe_query_latency_ms_db` |  | ミリ秒 | データベースごとのクエリリクエストのレイテンシのパーセンタイル統計。たとえば、{quantile="0.75",db="test"} はデータベース test のクエリレイテンシの 75 パーセンタイルを示します | データベースごとに各パーセンタイルのクエリレイテンシを詳しく確認します | P0 |
| `doris_fe_query_olap_table` |  | 数 | 内部テーブル（OlapTable）に対するクエリリクエスト数 |  |  |
| `doris_fe_query_total` |  | 数 | すべてのクエリリクエストの累積数 |  |  |
| `doris_fe_report_queue_size` |  | 数 | BE から送られる各種定期レポートタスク用の FE 側キューの長さ | Master FE ノードでレポートタスクがどの程度滞留しているかを示します。値が大きいほど FE の処理能力に余裕がありません | P0 |
| `doris_fe_request_total` |  | 数 | MySQL ポートで受信したすべての操作リクエスト数（クエリやその他のステートメントを含む） |  |  |
| `doris_fe_routine_load_error_rows` |  | 数 | クラスター内の全 Routine Load ジョブのエラー行の総数 |  |  |
| `doris_fe_routine_load_receive_bytes` |  | バイト | Routine Load ジョブが受信したソースメッセージのペイロードの累積バイト数。WHERE でフィルタリングする前に計測するため、WHERE で除外されるデータも含まれます。テーブルへの書き込みバイト数は計測対象外です。 |  |  |
| `doris_fe_routine_load_rows` |  | 数 | クラスター内の全 Routine Load ジョブが受信したデータ行の総数 |  |  |
| `doris_fe_routine_load_get_meta_latency` |  | ミリ秒 | クラスター内の全 Routine Load ジョブのメタデータ取得レイテンシ |  |  |
| `doris_fe_routine_load_get_meta_count` |  | 数 | クラスター内の全 Routine Load ジョブのメタデータ取得回数 |  |  |
| `doris_fe_routine_load_get_meta_fail_count` |  | 数 | クラスター内の全 Routine Load ジョブでメタデータ取得に失敗した回数 |  |  |
| `doris_fe_routine_load_task_execute_time` |  | ミリ秒 | クラスター内の全 Routine Load タスクの実行時間 |  |  |
| `doris_fe_routine_load_task_execute_count` |  | 数 | クラスター内の全 Routine Load タスクの実行回数 |  |  |
| `doris_fe_routine_load_lag` |  | ミリ秒 | クラスター内の全 Routine Load ジョブのコンシューム遅延 |  |  |
| `doris_fe_routine_load_progress` |  | ミリ秒 | クラスター内の全 Routine Load ジョブのコンシューム進捗 |  |  |
| `doris_fe_routine_load_abort_task_num` |  | 数 | クラスター内の全 Routine Load ジョブで失敗したタスクの数 |  |  |
| `doris_fe_rps` |  | 数 | 現在の FE における毎秒のリクエスト数（クエリやその他の種類のステートメントを含む） | QPS と併せて、クラスターが処理するリクエスト量を確認します | P0 |
| `doris_fe_scheduled_tablet_num` |  | 数 | Master FE ノードでスケジューリング中のタブレット数。修復中のレプリカと負荷分散中のレプリカを含みます | クラスター内で現在移行中のタブレット数を反映します。値が長時間ゼロ以外のままであれば、クラスターは不安定です | P0 |
| `doris_fe_stats_cache_load_rejected` |  | 件数 | キューが満杯のため、この FE が拒否した統計情報キャッシュの読み込みリクエストの累積数。4.1.6 および 4.2.0 以降で利用できます。 | 件数が増え続ける場合は、読み込みレイテンシ、リクエスト量、[stats_fetch_queue_size](../config/fe-config.md#stats_fetch_queue_size) を確認してください。 |  |
| `doris_fe_streaming_job_per_job_lag_messages` | `{job_id, job_name}` | メッセージ数 | [S3 通知によるデータロード](../../data-operate/import/import-way/streaming-job/continuous-load-s3-notification.md)で可視状態にある SQS メッセージ数の最新の概算値。処理中のメッセージは集計対象外です。4.1.6 および 4.2.0 以降で利用できます。 | このメトリクスは Master FE のみが報告します。メッセージ数を取得できない場合は省略されます。 |  |
| `doris_fe_tablet_max_compaction_score` |  | 数 | 各 BE ノードが報告する Compaction Score。たとえば、{backend="172.21.0.1:9556"} は "172.21.0.1:9556" の BE が報告する値を示します |  |  |
| `doris_fe_tablet_num` |  | 数 | 各 BE ノードのタブレットの総数。たとえば、{backend="172.21.0.1:9556"} は "172.21.0.1:9556" の BE における現在のタブレット数を示します | タブレットの分布が均等か、絶対数が妥当かを確認します | P0 |
| `doris_fe_tablet_status_count` |  | 数 | Master FE ノードのタブレットスケジューラーがスケジューリングしたタブレットの累積数 |  |  |
|  | {type="added"} | 数 | Master FE ノードのタブレットスケジューラーがスケジューリングしたタブレットの累積数。"added" はスケジューリング済みのタブレット数を示します |  |  |
|  | {type="in_sched"} | 数 | 上と同様に、繰り返しスケジューリングされたタブレット数を示します | 値が急増している場合、一部のタブレットが長時間異常な状態にあり、スケジューラーによって繰り返しスケジューリングされています |  |
|  | {type="not_ready"} | 数 | 上と同様に、スケジューリングの開始条件をまだ満たしていないタブレット数を示します | 値が急増している場合、多数のタブレットが異常な状態にあり、スケジューリングできていません |  |
|  | {type="total"} | 数 | 上と同様に、チェック済みのタブレットの累積数を示します。スケジューリングされなかったタブレットも含まれます |  |  |
|  | {type="unhealthy"} | 数 | 上と同様に、チェック済みの異常なタブレットの累積数を示します |  |  |
| `doris_fe_thread_pool` |  | 数 | 各スレッドプールのワーカースレッドとキューの統計。`active_thread_num` は実行中のタスク数を示します。`pool_size` はプール内のスレッドの総数を示します。`task_in_queue` は現在キューに入っているタスク数を示します |  |  |
|  | {name="agent-task-pool"} | 数 | Master FE が BE に Agent Task を送信するために使用するスレッドプール |  |  |
|  | {name="connect-scheduler-check-timer"} | 数 | アイドル状態の MySQL 接続がタイムアウトしたか確認するためのスレッドプール |  |  |
|  | {name="connect-scheduler-pool"} | 数 | MySQL 接続リクエストを受け付けるためのスレッドプール |  |  |
|  | {name="mysql-nio-pool"} | 数 | NIO MySQL サーバーがタスクを処理するために使用するスレッドプール |  |  |
|  | {name="export-exporting-job-pool"} | 数 | エクスポート実行中のジョブをスケジューリングするためのスレッドプール |  |  |
|  | {name="export-pending-job-pool"} | 数 | 保留中のエクスポートジョブをスケジューリングするためのスレッドプール |  |  |
|  | {name="heartbeat-mgr-pool"} | 数 | Master FE が各ノードからのハートビートを処理するために使用するスレッドプール |  |  |
|  | {name="loading-load-task-scheduler"} | 数 | Master FE が Broker Load ジョブのデータロード中のタスクをスケジューリングするために使用するスレッドプール |  |  |
|  | {name="pending-load-task-scheduler"} | 数 | Master FE が Broker Load ジョブの保留中のタスクをスケジューリングするために使用するスレッドプール |  |  |
|  | {name="schema-change-pool"} | 数 | Master FE がスキーマ変更ジョブをスケジューリングするために使用するスレッドプール |  |  |
|  | {name="thrift-server-pool"} | 数 | FE 側の ThriftServer のワーカースレッドプール。fe.conf の `rpc_port` に対応し、BE との通信に使用されます |  |  |
| `doris_fe_txn_counter` |  | 数 | 状態ごとのデータロードトランザクションの累積数 | データロードトランザクションの実行状況を確認します | P0 |
|  | {type="begin"} | 数 | 開始したトランザクション数 |  |  |
|  | {type="failed"} | 数 | 失敗したトランザクション数 |  |  |
|  | {type="reject"} | 数 | 拒否されたトランザクション数（たとえば、実行中のトランザクション数がしきい値を超えると、新規トランザクションが拒否されます） |  |  |
|  | {type="success"} | 数 | 成功したトランザクション数 |  |  |
| `doris_fe_txn_status` |  | 数 | 各状態にある現在のデータロードトランザクション数。たとえば、{type="committed"} はコミット済み状態のトランザクション数を示します | 状態ごとのデータロードトランザクション数から、滞留が発生しているか確認します | P0 |
| `doris_fe_query_instance_num` |  | 数 | 特定のユーザーが現在リクエストしているフラグメントインスタンス数。たとえば、{user="test_u"} はユーザー test_u が現在リクエストしているインスタンス数を示します | 特定のユーザーがクエリ用リソースを過剰に消費していないか確認します | P0 |
| `doris_fe_query_instance_begin` |  | 数 | 特定のユーザーがリクエストを開始したフラグメントインスタンス数。たとえば、{user="test_u"} はユーザー test_u がリクエストを開始したインスタンス数を示します | 特定のユーザーがクエリを過剰に送信していないか確認します | P0 |
| `doris_fe_query_rpc_total` |  | 数 | 特定の BE に送信した RPC 数。たとえば、{be="192.168.10.1"} は IP アドレス 192.168.10.1 の BE に送信した RPC 数を示します | 特定の BE に RPC が過剰に送信されていないか確認します |  |
| `doris_fe_query_rpc_failed` |  | 数 | 特定の BE に送信した RPC のうち、失敗したものの数。たとえば、{be="192.168.10.1"} は IP アドレス 192.168.10.1 の BE に送信した RPC の失敗数を示します | 特定の BE で RPC に問題が発生していないか確認します |  |
| `doris_fe_query_rpc_size` |  | 数 | 特定の BE に対する RPC データのサイズ。たとえば、{be="192.168.10.1"} は IP アドレス 192.168.10.1 の BE に送信した RPC データのバイト数を示します | 特定の BE にサイズの大きすぎる RPC が送信されていないか確認します |  |
| `doris_fe_txn_exec_latency_ms` |  | ミリ秒 | トランザクション実行時間のパーセンタイル統計。たとえば、{quantile="0.75"} はトランザクション実行時間の 75 パーセンタイルを示します | 各パーセンタイルのトランザクション実行時間を詳しく確認します | P0 |
| `doris_fe_txn_publish_latency_ms` |  | ミリ秒 | トランザクションの公開処理時間のパーセンタイル統計。たとえば、{quantile="0.75"} はトランザクションの公開処理時間の 75 パーセンタイルを示します | 各パーセンタイルのトランザクションの公開処理時間を詳しく確認します | P0 |
| `doris_fe_txn_num` |  | 数 | 特定のデータベースで現在実行中のトランザクション数。たとえば、{db="test"} はデータベース test で現在実行中のトランザクション数を示します | 特定のデータベースで多数のトランザクションが送信されていないか確認します | P0 |
| `doris_fe_publish_txn_num` |  | 数 | 特定のデータベースで現在公開処理中のトランザクション数。たとえば、{db="test"} はデータベース test で現在公開処理中のトランザクション数を示します | 特定のデータベースにおける公開処理中のトランザクション数を確認します | P0 |
| `doris_fe_txn_replica_num` |  | 数 | 特定のデータベースで実行中のトランザクションが開いているレプリカ数。たとえば、{db="test"} はデータベース test で実行中のトランザクションが開いているレプリカ数を示します | 特定のデータベースで開いているレプリカが多すぎないか確認します。多すぎると、他のトランザクションの実行に影響することがあります | P0 |
| `doris_fe_thrift_rpc_total` |  | 数 | FE の Thrift インターフェースの各メソッドが受信した RPC リクエスト数。たとえば、{method="report"} は report メソッドが受信した RPC リクエスト数を示します | 特定の Thrift RPC メソッドの負荷を確認します |  |
| `doris_fe_thrift_rpc_latency_ms` |  | ミリ秒 | FE の Thrift インターフェースの各メソッドにおける RPC リクエストの処理時間。たとえば、{method="report"} は report メソッドの RPC リクエスト処理時間を示します | 特定の Thrift RPC メソッドの負荷を確認します |  |
| `doris_fe_external_schema_cache` | {catalog="hive"} | 数 | 特定の外部カタログのスキーマキャッシュ内のエントリ数 |  |  |
| `doris_fe_hive_meta_cache` | {catalog="hive"} | 数 |  |  |  |
|  | `{type="partition_value"}` | 数 | 特定の外部 Hive Metastore カタログのパーティション値キャッシュ内のエントリ数 |  |  |
|  | `{type="partition"}` | 数 | 特定の外部 Hive Metastore カタログのパーティションキャッシュ内のエントリ数 |  |  |
|  | `{type="file"}` | 数 | 特定の外部 Hive Metastore カタログのファイルキャッシュ内のエントリ数 |  |  |
| `doris_fe_virtual_compute_group_switch_total` | `{virtual_compute_group_id, virtual_compute_group_name, src_compute_group_id, src_compute_group_name, dst_compute_group_id, dst_compute_group_name}` | 数 | 仮想コンピュートグループのアクティブ系とスタンバイ系の切り替え回数の累積値。バージョン 4.0.8 以降に対応し、コンピュートとストレージの分離モードでのみ出力されます | 変化率から仮想コンピュートグループの切り替えが頻発しているか確認します。頻発する場合は通常、プライマリのコンピュートグループが不安定です |  |

### JVM 監視 {#jvm-monitoring}

| 名前 | ラベル | 単位 | 意味 | 説明 | 優先度 |
| --- | --- | --- | --- | --- | --- |
| `jvm_heap_size_bytes` |  | バイト | JVM のメモリ監視。ラベルの max、used、committed は、それぞれメモリの最大量、使用量、コミット済み量に対応します | JVM のメモリ使用量を確認します | P0 |
| `jvm_non_heap_size_bytes` |  | バイト | JVM のヒープ外メモリの統計 |  |  |
| `<GarbageCollector>` |  |  | GC の監視 | GarbageCollector は特定のガベージコレクターを指します | P0 |
|  | {type="count"} | 数 | GC の累積回数 |  |  |
|  | {type="time"} | ミリ秒 | GC の累積時間 |  |  |
| `jvm_old_size_bytes` |  | バイト | JVM の Old 世代のメモリ統計 |  | P0 |
| `jvm_thread` |  | 数 | JVM のスレッド数の統計 | JVM のスレッド数が妥当か確認します | P0 |
| `jvm_young_size_bytes` |  | バイト | JVM の Young 世代のメモリ統計 |  | P0 |

### マシン監視 {#machine-monitoring}

| 名前 | ラベル | 単位 | 意味 | 説明 | 優先度 |
| --- | --- | --- | --- | --- | --- |
| `system_meminfo` |  | バイト | FE ノードが稼働するマシンのメモリ監視。`/proc/meminfo` から収集します。`buffers`、`cached`、`memory_available`、`memory_free`、`memory_total` を含みます |  |  |
| `system_snmp` |  |  | FE ノードが稼働するマシンのネットワーク監視。`/proc/net/snmp` から収集します |  |  |
|  | `{name="tcp_in_errs"}` | 数 | TCP パケットの受信エラー数 |  |  |
|  | `{name="tcp_in_segs"}` | 数 | 受信した TCP パケット数 |  |  |
|  | `{name="tcp_out_segs"}` | 数 | 送信した TCP パケット数 |  |  |
|  | `{name="tcp_retrans_segs"}` | 数 | TCP パケットの再送回数 |  |  |

## BE の監視メトリクス {#be-monitoring-metrics}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: BE node health monitoring / Query and write performance monitoring / Compaction monitoring -->

### プロセス監視 {#process-monitoring-1}

| 名前 | ラベル | 単位 | 意味 | 説明 | 優先度 |
| --- | --- | --- | --- | --- | --- |
| `doris_be_active_scan_context_count` |  | 数 | 外部システムが直接開いているスキャナーの現在の数 |  |  |
| `doris_be_ann_index_build_index_threads` |  | スレッド数 | この BE で ANN インデックスの構築用に現在予約されている OpenMP スレッド数。各呼び出しは完了時に予約したスレッドを解放します。 | 4.1.6 および 4.2.0 以降では、この値を[呼び出しごとの予約数と全体の上限](../../table-design/index/vector-index/index-management.md#ann-build-threads)と比較して、新規呼び出しが待機する必要があるか確認できます。 |  |
| `doris_be_add_batch_task_queue_size` |  | 数 | データロード時にバッチを受信するスレッドプールのキューの長さ | 0 より大きい場合、データロードタスクの受信側で滞留が発生しています | P0 |
| `agent_task_queue_size` |  | 数 | 各 Agent Task 処理キューの長さ。たとえば、`{type="CREATE_TABLE"}` は CREATE_TABLE タスクのキューの長さを示します |  |  |
| `doris_be_brpc_endpoint_stub_count` |  | 数 | BE 間の通信に使用する、作成済みの brpc スタブ数 |  |  |
| `doris_be_brpc_function_endpoint_stub_count` |  | 数 | Remote RPC との通信に使用する、作成済みの brpc スタブ数 |  |  |
| `doris_be_cache_capacity` |  |  | 特定の LRU キャッシュの容量 |  |  |
| `doris_be_cache_usage` |  |  | 特定の LRU キャッシュの使用量 | メモリ使用量を確認します | P0 |
| `doris_be_cache_usage_ratio` |  |  | 特定の LRU キャッシュの使用率 |  |  |
| `doris_be_cache_lookup_count` |  |  | 特定の LRU キャッシュの参照回数 |  |  |
| `doris_be_cache_hit_count` |  |  | 特定の LRU キャッシュのヒット数 |  |  |
| `doris_be_cache_hit_ratio` |  |  | 特定の LRU キャッシュのヒット率 | キャッシュが有効に機能しているか確認します | P0 |
|  | {name="DataPageCache"} | 数 | DataPageCache はデータページをキャッシュします | データキャッシュ。クエリの効率に直接影響します | P0 |
|  | {name="IndexPageCache"} | 数 | IndexPageCache はインデックスページをキャッシュします | インデックスキャッシュ。クエリの効率に直接影響します | P0 |
|  | {name="LastSuccessChannelCache"} | 数 | LastSuccessChannelCache はデータロードの受信側の LoadChannel をキャッシュします |  |  |
|  | {name="SegmentCache"} | 数 | SegmentCache は開いた Segment のインデックス情報などをキャッシュします |  |  |
| `doris_be_chunk_pool_local_core_alloc_count` |  | 数 | ChunkAllocator が、割り当て先のコアに対応するメモリキューからメモリを割り当てた回数 |  |  |
| `doris_be_chunk_pool_other_core_alloc_count` |  | 数 | ChunkAllocator が、他のコアのメモリキューからメモリを割り当てた回数 |  |  |
| `doris_be_chunk_pool_reserved_bytes` |  | バイト | ChunkAllocator が予約しているメモリのサイズ |  |  |
| `doris_be_chunk_pool_system_alloc_cost_ns` |  | ナノ秒 | SystemAllocator がメモリの割り当てに費やした累積時間 | 変化率からメモリの割り当てにかかる時間を確認します | P0 |
| `doris_be_chunk_pool_system_alloc_count` |  | 数 | SystemAllocator がメモリを割り当てた回数 |  |  |
| `doris_be_chunk_pool_system_free_cost_ns` |  | ナノ秒 | SystemAllocator がメモリの解放に費やした累積時間 | 変化率からメモリの解放にかかる時間を確認します | P0 |
| `doris_be_chunk_pool_system_free_count` |  | 数 | SystemAllocator がメモリを解放した回数 |  |  |
| `doris_be_compaction_bytes_total` |  | バイト | Compaction で処理したデータ量の累積値 | Compaction タスクに入力された Rowset のディスク上のサイズを記録します。変化率から Compaction の処理速度を確認できます | P0 |
|  | {type="base"} | バイト | Base Compaction で処理した累積データ量 |  |  |
|  | {type="cumulative"} | バイト | Cumulative Compaction で処理した累積データ量 |  |  |
| `doris_be_compaction_deltas_total` |  | 数 | Compaction で処理した Rowset の累積数 | Compaction タスクに入力された Rowset の数を記録します |  |
|  | {type="base"} | 数 | Base Compaction で処理した Rowset の累積数 |  |  |
|  | {type="cumulative"} | 数 | Cumulative Compaction で処理した Rowset の累積数 |  |  |
| `doris_be_disks_compaction_num` |  | 数 | 特定のデータディレクトリで現在実行中の Compaction タスク数。たとえば、`{path="/path1/"}` は `/path1` ディレクトリで現在実行中のタスク数を示します | ディスクごとの Compaction タスク数が妥当か確認します | P0 |
| `doris_be_disks_compaction_score` |  | 数 | 特定のデータディレクトリで現在使用中の Compaction トークン数。たとえば、`{path="/path1/"}` は `/path1` ディレクトリで現在使用中のトークン数を示します |  |  |
| `doris_be_compaction_used_permits` |  | 数 | Compaction タスクがすでに使用しているトークン数 | Compaction のリソース消費量を反映します |  |
| `doris_be_compaction_waitting_permits` |  | 数 | Compaction トークンの取得待ちの項目数 |  |  |
| `doris_be_data_stream_receiver_count` |  | 数 | データ受信側の Receiver の数 | FIXME: ベクトル化エンジンにはこのメトリクスがありません |  |
| `doris_be_disks_avail_capacity` |  | バイト | 特定のデータディレクトリがあるディスクの空き容量。たとえば、`{path="/path1/"}` は `/path1` ディレクトリがあるディスクの空き容量を示します |  | P0 |
| `doris_be_disks_local_used_capacity` |  | バイト | 特定のデータディレクトリがあるディスクのローカル使用容量 |  |  |
| `doris_be_disks_remote_used_capacity` |  | バイト | 特定のデータディレクトリがあるディスクに対応するリモートディレクトリの使用容量 |  |  |
| `doris_be_disks_state` |  | 真偽値 | 特定のデータディレクトリがあるディスクの状態。1 は正常、0 は異常を示します |  |  |
| `doris_be_disks_total_capacity` |  | バイト | 特定のデータディレクトリがあるディスクの総容量 | `doris_be_disks_avail_capacity` と併せてディスク使用量を計算します | P0 |
| `doris_be_engine_requests_total` |  | 数 | BE 上の各種タスクの実行状態ごとの累積件数 |  |  |
|  | {status="failed",type="xxx"} | 数 | 種類 xxx のタスクの累積失敗回数 |  |  |
|  | {status="total",type="xxx"} | 数 | 種類 xxx のタスクの累積実行回数 | 必要に応じて種類ごとのタスクの失敗回数を監視します | P0 |
|  | `{status="skip",type="report_all_tablets"}` | 数 | 種類 xxx のタスクがスキップされた累積回数 |  |  |
| `doris_be_fragment_endpoint_count` |  | 数 | `doris_be_data_stream_receiver_count` と同じ | FIXME: `doris_be_data_stream_receiver_count` と同じカウントです。このメトリクスもベクトル化エンジンにはありません |  |
| `doris_be_fragment_request_duration_us` |  | マイクロ秒 | 全フラグメントインスタンスの累積実行時間 | 変化率からインスタンスの実行時間を確認します | P0 |
| `doris_be_fragment_requests_total` |  | 数 | 実行されたフラグメントインスタンスの累積数 |  |  |
| `doris_be_load_channel_count` |  | 数 | 現在開いているデータロード用チャネルの数 | 値が大きいほど、実行中のデータロードタスクが多いことを示します | P0 |
| `doris_be_local_bytes_read_total` |  | バイト | `LocalFileReader` が読み取ったバイト数 |  | P0 |
| `doris_be_local_bytes_written_total` |  | バイト | `LocalFileWriter` が書き込んだバイト数 |  | P0 |
| `doris_be_local_file_reader_total` |  | 数 | 開いた `LocalFileReader` インスタンスの累積数 |  |  |
| `doris_be_local_file_open_reading` |  | 数 | 現在開いている `LocalFileReader` インスタンス数 |  |  |
| `doris_be_local_file_writer_total` |  | 数 | 開いた `LocalFileWriter` インスタンスの累積数 |  |  |
| `doris_be_mem_consumption` |  | バイト | 特定のモジュールの現在のメモリ消費量。たとえば、{type="compaction"} は Compaction モジュールの現在の総メモリ消費量を示します | 同じ種類の MemTracker から値を取得します。FIXME |  |
| `doris_be_memory_allocated_bytes` |  | バイト | BE プロセスの物理メモリ使用量。`/proc/self/status/VmRSS` から取得します |  | P0 |
| `doris_be_memory_jemalloc` |  | バイト | Jemalloc の統計。`je_mallctl` から取得します | 各値の意味は以下を参照してください。 https://jemalloc.net/jemalloc.3.html | P0 |
| `doris_be_memory_pool_bytes_total` |  | バイト | すべての MemPool が現在占有しているメモリのサイズ。実際のメモリ使用量とは異なる統計値です |  |  |
| `doris_be_memtable_flush_duration_us` |  | マイクロ秒 | MemTable をディスクに書き込むのに費やした累積時間 | 変化率から書き込みレイテンシを確認します | P0 |
| `doris_be_memtable_flush_total` |  | 数 | ディスクに書き込んだ MemTable の累積数 | 変化率からファイルへの書き込み頻度を算出します | P0 |
| `doris_be_meta_request_duration` |  | マイクロ秒 | RocksDB 内のメタデータへのアクセスに費やした累積時間 | 変化率から BE のメタデータの読み書きのレイテンシを確認します | P0 |
|  | {type="read"} | マイクロ秒 | 読み取り時間 |  |  |
|  | {type="write"} | マイクロ秒 | 書き込み時間 |  |  |
| `doris_be_meta_request_total` |  | 数 | RocksDB 内のメタデータへの累積アクセス回数 | 変化率から BE のメタデータへのアクセス頻度を確認します | P0 |
|  | {type="read"} | 数 | 読み取り回数 |  |  |
|  | {type="write"} | 数 | 書き込み回数 |  |  |
| `doris_be_fragment_instance_count` |  | 数 | 現在受信済みのフラグメントインスタンス数 | インスタンスが滞留していないか確認します | P0 |
| `doris_be_process_fd_num_limit_hard` |  | 数 | BE プロセスのファイルハンドル数のハードリミット。`/proc/pid/limits` から収集します |  |  |
| `doris_be_process_fd_num_limit_soft` |  | 数 | BE プロセスのファイルハンドル数のソフトリミット。`/proc/pid/limits` から収集します |  |  |
| `doris_be_process_fd_num_used` |  | 数 | BE プロセスが使用しているファイルハンドル数。`/proc/self/fd` のエントリを数えて取得します |  |  |
| `doris_be_process_thread_num` |  | 数 | BE プロセス内のスレッド数。`/proc/pid/task` から収集します |  | P0 |
| `doris_be_query_cache_memory_total_byte` |  | バイト | Query Cache が占有するバイト数 |  |  |
| `doris_be_query_cache_partition_total_count` |  | 数 | Partition Cache の現在のエントリ数 |  |  |
| `doris_be_query_cache_sql_total_count` |  | 数 | SQL Cache の現在のエントリ数 |  |  |
| `doris_be_query_scan_bytes` |  | バイト | 読み取ったデータ量の累積値。Olap テーブルからの読み取りのみを集計します |  |  |
| `doris_be_query_scan_bytes_per_second` |  | バイト/秒 | `doris_be_query_scan_bytes` から算出した読み取り速度 | クエリの処理速度を確認します | P0 |
| `doris_be_query_scan_rows` |  | 数 | 読み取った行の累積数。Olap テーブルからの読み取りのみを集計します。この値は RawRowsRead です。インデックスによってスキップされ、実際には読み取られなかった行も含まれます | 変化率からクエリの処理速度を確認します | P0 |
| `doris_be_result_block_queue_count` |  | 数 | クエリ結果キャッシュ内の現在のフラグメントインスタンス数 | このキューは、外部システムが直接読み取る場合にのみ使用されます。たとえば、Spark on Doris は外部スキャンでデータをクエリします |  |
| `doris_be_result_buffer_block_count` |  | 数 | クエリ結果キャッシュ内の現在のクエリ数 | この BE で FE による取得を待っているクエリ結果の数を示します | P0 |
| `doris_be_routine_load_task_count` |  | 数 | 現在実行中の Routine Load タスクの数 |  |  |
| `doris_be_rowset_count_generated_and_in_use` |  | 数 | 前回の起動以降に新たに追加され、使用中の Rowset ID の数 |  |  |
| `doris_be_s3_bytes_read_total` |  | 数 | `S3FileReader` を開いた累積回数 |  |  |
| `doris_be_s3_file_open_reading` |  | 数 | 現在開いている `S3FileReader` インスタンス数 |  |  |
| `doris_be_s3_bytes_read_total` |  | バイト | `S3FileReader` が読み取った累積バイト数 |  |  |
| `doris_be_scanner_thread_pool_queue_size` |  | 数 | OlapScanner に使用するスレッドプールの現在のキューの長さ | ゼロより大きい場合、スキャナーの滞留が発生し始めています | P0 |
| `doris_be_segment_read` | `{type="segment_read_total"}` | 数 | 読み取った Segment の累積数 |  |  |
| `doris_be_segment_read` | `{type="segment_row_total"}` | 数 | 各 Segment で読み取った行の累積数 | この値には、インデックスで除外された行も含まれます。読み取った Segment 数に Segment あたりの総行数を掛けた値に相当します |  |
| `doris_be_send_batch_thread_pool_queue_size` |  | 数 | データロード時にデータパケットの送信に使用するスレッドプールのキューの長さ | 0 より大きい場合、滞留が発生しています | P0 |
| `doris_be_send_batch_thread_pool_thread_num` |  | 数 | データロード時にデータパケットの送信に使用するスレッドプールのスレッド数 |  |  |
| `doris_be_small_file_cache_count` |  | 数 | BE に現在キャッシュされている小さいファイルの数 |  |  |
| `doris_be_streaming_load_current_processing` |  | 数 | 現在実行中の Stream Load タスクの数 | curl コマンドで送信されたタスクのみを集計します |  |
| `doris_be_streaming_load_duration_ms` |  | ミリ秒 | 全 Stream Load タスクの累積実行時間 |  |  |
| `doris_be_streaming_load_requests_total` |  | 数 | Stream Load タスクの累積数 | 変化率からタスクの送信頻度を確認します | P0 |
| `doris_be_stream_load_pipe_count` |  | 数 | Stream Load のデータパイプの現在の数 | Stream Load と Routine Load の両方のタスクを含みます |  |
| `doris_be_stream_load` | {type="load_rows"} | 数 | Stream Load で最終的にロードされた行の累積数 | Stream Load と Routine Load の両方のタスクを含みます | P0 |
| `doris_be_stream_load` | {type="receive_bytes"} | バイト | Stream Load で受信したデータの累積バイト数 | Stream Load が HTTP 経由で受信したデータと、Routine Load が Kafka から読み取ったデータを含みます | P0 |
| `doris_be_tablet_base_max_compaction_score` |  | 数 | Base Compaction Score の現在の最大値 | 値はリアルタイムで変化するため、ピーク値を取り逃すことがあります。値が高いほど Compaction の滞留が深刻です | P0 |
| `doris_be_tablet_cumulative_max_compaction_score` |  | 数 | すべての Cumulative Compaction 戦略における現在の Compaction Score の最大値 | 全戦略を通じた最大値として保持されます |  |
| `doris_be_tablet_version_num_distribution` |  | 数 | タブレットのバージョン数のヒストグラム | タブレットのバージョン数の分布を示します | P0 |
| `doris_be_thrift_connections_total` |  | 数 | 確立された Thrift 接続の累積数。たとえば、`{name="heartbeat"}` はハートビートサービスへの接続の累積数を示します | BE がサーバーとして動作する Thrift サーバーの値です |  |
| `doris_be_thrift_current_connections` |  | 数 | 現在の Thrift 接続数。たとえば、`{name="heartbeat"}` はハートビートサービスへの現在の接続数を示します | 上と同じです |  |
| `doris_be_thrift_opened_clients` |  | 数 | 現在開いている Thrift クライアント数。たとえば、`{name="frontend"}` は FE サービスにアクセスするクライアントの数を示します |  |  |
| `doris_be_thrift_used_clients` |  | 数 | 現在使用中の Thrift クライアント数。たとえば、`{name="frontend"}` は FE サービスへのアクセスに現在使用されているクライアントの数を示します |  |  |
| `doris_be_timeout_canceled_fragment_count` |  | 数 | タイムアウトによってキャンセルされたフラグメントインスタンスの累積数 | 複数回記録されることがあります。たとえば、一部のフラグメントインスタンスは複数回キャンセルされることがあります | P0 |
| `doris_be_stream_load_txn_request` | {type="begin"} | 数 | 開始した Stream Load トランザクションの累積数 | Stream Load と Routine Load の両方のタスクを含みます |  |
| `doris_be_stream_load_txn_request` | {type="commit"} | 数 | 正常にコミットされた Stream Load トランザクションの累積数 | 上と同じです |  |
| `doris_be_stream_load_txn_request` | {type="rollback"} | 数 | 失敗した Stream Load トランザクションの累積数 | 上と同じです |  |
| `doris_be_unused_rowsets_count` |  | 数 | 現在、廃止扱いになっている Rowset の数 | 通常、これらの Rowset は定期的に削除されます |  |
| `doris_be_upload_fail_count` |  | 数 | 階層化ストレージ機能で Rowset のリモートストレージへのアップロードに失敗した累積回数 |  |  |
| `doris_be_upload_rowset_count` |  | 数 | 階層化ストレージ機能で Rowset のリモートストレージへのアップロードに成功した累積回数 |  |  |
| `doris_be_upload_total_byte` |  | バイト | 階層化ストレージ機能でリモートストレージへのアップロードに成功した Rowset の累積データ量 |  |  |
| `doris_be_load_bytes` |  | バイト | タブレットシンク経由で送信された累積バイト数 | データロードのデータ量を確認します | P0 |
| `doris_be_load_rows` |  | 数 | タブレットシンク経由で送信された累積行数 | データロードのデータ量を確認します | P0 |
| `fragment_thread_pool_queue_size` |  | 数 | クエリ実行用スレッドプールの現在の待機キューの長さ | ゼロより大きい場合、クエリを実行できる空きスレッドがなく、クエリが滞留しています | P0 |
| `doris_be_all_rowsets_num` |  | 数 | 現在の全 Rowset の総数 |  | P0 |
| `doris_be_all_segments_num` |  | 数 | 現在の全 Segment の総数 |  | P0 |
| `doris_be_heavy_work_max_threads` |  | 数 | brpc の高負荷処理用スレッドプールのスレッド数 |  | P0 |
| `doris_be_light_work_max_threads` |  | 数 | brpc の軽負荷処理用スレッドプールのスレッド数 |  | P0 |
| `doris_be_heavy_work_pool_queue_size` |  | 数 | brpc の高負荷処理用スレッドプールのキューの最大長。上限を超えるとタスクの投入がブロックされます |  | P0 |
| `doris_be_light_work_pool_queue_size` |  | 数 | brpc の軽負荷処理用スレッドプールのキューの最大長。上限を超えるとタスクの投入がブロックされます |  | P0 |
| `doris_be_heavy_work_active_threads` |  | 数 | brpc の高負荷処理用スレッドプールで稼働中のスレッド数 |  | P0 |
| `doris_be_light_work_active_threads` |  | 数 | brpc の軽負荷処理用スレッドプールで稼働中のスレッド数 |  | P0 |
| `routine_load_get_msg_latency` |  | ミリ秒 | Routine Load が Kafka メッセージを取得する際のレイテンシ |  |  |
| `routine_load_get_msg_count` |  | 数 | Routine Load が Kafka メッセージを取得した回数 |  |  |
| `routine_load_consume_bytes` |  | バイト | Routine Load が Kafka からコンシュームしたデータ量 |  |  |
| `routine_load_consume_rows` |  | 数 | Routine Load が Kafka からコンシュームした行数 |  |  |
| `doris_be_tablet_size_based_max_compaction_score` |  | 数 | Size-based 戦略における Cumulative Compaction Score の現在の最大値 | 4.1.5 で追加された Gauge。コンピュートとストレージの統合モードと分離モードに対応します |  |
| `doris_be_tablet_time_series_max_compaction_score` |  | 数 | Time-series 戦略における Cumulative Compaction Score の現在の最大値 | 4.1.5 で追加された Gauge。コンピュートとストレージの統合モードと分離モードに対応します |  |
| `doris_be_hdfs_file_open_reading` |  | 数 | 現在実際に開いている HDFS ファイルハンドル数 | Gauge。バージョン 4.1.5 以降の集計対象は、共有ファイルハンドルです。リーダーオブジェクトは集計対象外です |  |
| `doris_be_hdfs_file_reader_total` |  | 数 | HDFS ファイルハンドルを開くことに成功した累積回数 | Counter。バージョン 4.1.5 以降、ファイルを一度も開かなかったリーダーやキャッシュ済みハンドルの再利用は、このカウントを増加させません |  |

戦略別の二つの Compaction Score は、いずれも最大値です。これらを合計したり、Counter として変化率を計算したりしないでください。全体のチェックが完了すると、条件を満たすタブレットがない戦略の値はゼロに戻ることがあります。統合モードでディスク容量の制限により一部のディレクトリのチェックがスキップされた場合、それを理由に前回の観測値が引き下げられることはありません。

### マシン監視 {#machine-monitoring-1}

| 名前 | ラベル | 単位 | 意味 | 説明 | 優先度 |
| --- | --- | --- | --- | --- | --- |
| `doris_be_cpu` |  | 数 | CPU 関連の監視メトリクス。`/proc/stat` から論理コアごとに値を収集します。たとえば、`{device="cpu0",mode="nice"}` は cpu0 の nice 値を示します | この値から CPU 使用率を計算できます | P0 |
| `doris_be_disk_bytes_read` |  | バイト | ディスクからの累積読み取り量。`/proc/diskstats` からディスクごとに値を収集します。たとえば、`{device="vdd"}` はディスク vdd の値を示します |  |  |
| `doris_be_disk_bytes_written` |  | バイト | ディスクへの累積書き込み量。上と同じ方法で収集します |  |  |
| `doris_be_disk_io_time_ms` |  | ミリ秒 | 上と同じ方法で収集します | この値から IO 使用率（IO Util）を計算できます | P0 |
| `doris_be_disk_io_time_weighted` |  | ミリ秒 | 上と同じ方法で収集します |  |  |
| `doris_be_disk_reads_completed` |  | 数 | 上と同じ方法で収集します |  |  |
| `doris_be_disk_read_time_ms` |  | ミリ秒 | 上と同じ方法で収集します |  |  |
| `doris_be_disk_writes_completed` |  | 数 | 上と同じ方法で収集します |  |  |
| `doris_be_disk_write_time_ms` |  | ミリ秒 | 上と同じ方法で収集します |  |  |
| `doris_be_fd_num_limit` |  | 数 | システムのファイルハンドル数の上限。`/proc/sys/fs/file-nr` から収集します |  |  |
| `doris_be_fd_num_used` |  | 数 | システムが使用しているファイルハンドル数。`/proc/sys/fs/file-nr` から収集します |  |  |
| `doris_be_file_created_total` |  | 数 | ローカルファイルを作成した累積回数 | `local_file_writer` の呼び出しで作成され、最終的に閉じられたすべてのファイルを数えます |  |
| `doris_be_load_average` |  | 数 | マシンのロードアベレージの監視。たとえば、{mode="15_minutes"} は 15 分間のロードアベレージを示します | マシン全体の負荷を確認します | P0 |
| `doris_be_max_disk_io_util_percent` |  | パーセント | 全ディスクの IO UTIL の算出値の最大値 |  | P0 |
| `doris_be_max_network_receive_bytes_rate` |  | バイト/秒 | 全ネットワークインターフェースの受信速度の算出値の最大値 |  | P0 |
| `doris_be_max_network_send_bytes_rate` |  | バイト/秒 | 全ネットワークインターフェースの送信速度の算出値の最大値 |  | P0 |
| `doris_be_memory_pgpgin` |  | バイト | システムがディスクからメモリページに書き込んだデータ量 |  |  |
| `doris_be_memory_pgpgout` |  | バイト | システムがメモリページからディスクに書き込んだデータ量 |  |  |
| `doris_be_memory_pswpin` |  | バイト | システムがディスクからメモリにスワップインしたデータ量 | 通常はスワップを無効にするため、この値は 0 になるはずです |  |
| `doris_be_memory_pswpout` |  | バイト | システムがメモリからディスクにスワップアウトしたデータ量 | 通常はスワップを無効にするため、この値は 0 になるはずです |  |
| `doris_be_network_receive_bytes` |  | バイト | ネットワークインターフェースごとの累積受信バイト数。`/proc/net/dev` から収集します |  |  |
| `doris_be_network_receive_packets` |  | 数 | ネットワークインターフェースごとの累積受信パケット数。`/proc/net/dev` から収集します |  |  |
| `doris_be_network_send_bytes` |  | バイト | ネットワークインターフェースごとの累積送信バイト数。`/proc/net/dev` から収集します |  |  |
| `doris_be_network_send_packets` |  | 数 | ネットワークインターフェースごとの累積送信パケット数。`/proc/net/dev` から収集します |  |  |
| `doris_be_proc` | `{mode="ctxt_switch"}` | 数 | CPU のコンテキストスイッチの累積回数。`/proc/stat` から収集します | コンテキストスイッチに異常がないか確認します | P0 |
| `doris_be_proc` | `{mode="interrupt"}` | 数 | CPU の割り込みの累積回数。`/proc/stat` から収集します |  |  |
| `doris_be_proc` | `{mode="procs_blocked"}` | 数 | システム上で現在ブロックされているプロセス数（たとえば IO 待ちのプロセス）。`/proc/stat` から収集します |  |  |
| `doris_be_proc` | `{mode="procs_running"}` | 数 | システム上で現在実行中のプロセス数。`/proc/stat` から収集します |  |  |
| `doris_be_snmp_tcp_in_errs` |  | 数 | TCP パケットの受信エラー数。`/proc/net/snmp` から収集します | 再送やパケットロスなどのネットワークエラーを確認します。他の SNMP メトリクスと併せて使用します | P0 |
| `doris_be_snmp_tcp_in_segs` |  | 数 | 受信した TCP パケット数。`/proc/net/snmp` から収集します |  |  |
| `doris_be_snmp_tcp_out_segs` |  | 数 | 送信した TCP パケット数。`/proc/net/snmp` から収集します |  |  |
| `doris_be_snmp_tcp_retrans_segs` |  | 数 | TCP パケットの再送回数。`/proc/net/snmp` から収集します |  |  |

## bvar 診断メトリクス {#bvar-diagnostic-metrics}

以下のメトリクスはバージョン 4.1.5 以降で利用でき、前述の brpc ポートから取得します。Counter はプロセスの起動以降の累積値を、Gauge は現在値を示します。

| 名前またはプレフィックス | プロセス | 型 | 意味 |
| --- | --- | --- | --- |
| `sync_tablets_meta_num` | コンピュートとストレージの分離モードの BE | Counter | バックグラウンドでタブレットのメタデータの同期を試行した累積回数。呼び出し前に計上するため、成否を問わず試行を集計します |
| `sync_tablets_rowsets_num` | コンピュートとストレージの分離モードの BE | Counter | バックグラウンドでタブレットの Rowset の同期を試行した累積回数。呼び出し前に計上するため、成否を問わず試行を集計します |
| `vertical_compaction_active_segment_contexts` | BE | Gauge | 垂直 Compaction が保持しているアクティブな Segment コンテキストの現在の数 |
| `hdfs_get_path_info` | BE | レイテンシ統計、マイクロ秒 | `hdfsGetPathInfo` のレイテンシメトリクスのプレフィックス。HDFS ファイルのメタデータへのアクセスを診断するために使用します |
| `ms_repair_tablet_index` | Meta Service | Counter | トランザクションのコミット時に、欠落していた `db_id` を追加して修復した過去の Tablet Index レコードの累積数。コミットの成功後にのみ計上します |
| `file_cache_ttl_mgr_ttl_info_map_size`（キャッシュパスのプレフィックス付き） | BE | Gauge | メモリ内で追跡しているタブレットの TTL 情報エントリの現在の数。キャッシュブロックは集計対象外です |

キャッシュパスのプレフィックスとキャッシュの追い出しに関するメトリクスについては、[ファイルキャッシュの監視](../../compute-storage-decoupled/file-cache/file-cache.md#cache-space-and-hit-rate-metrics)を参照してください。垂直 Compaction の終了時には、BE の INFO ログフィールド `vertical_compaction_active_segment_contexts_peak` に、そのタスクでのコンテキスト数のピーク値が記録されます。この値はログフィールドから確認でき、プロセスレベルの Gauge には含まれません。

## FAQ {#faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenarios: Monitoring metric integration and interpretation -->

### Q: 監視エンドポイントが 404 を返す場合はどうすればよいですか？ {#q-the-monitoring-endpoint-returns-404-what-should-i-do}

FE の `http_port` または BE の `webserver_port` にアクセスしていることを確認し、`fe.conf` / `be.conf` で実際のポート番号を確認してください。

### Q: Counter メトリクスが増加するだけで減少しないのは正常ですか？ {#q-counter-metrics-only-increase-and-never-decrease-is-this-normal}

正常です。Counter は累積値を表します。瞬間的な変化率を得るには、一定の間隔でサンプリングし、変化率を計算する必要があります。たとえば、PromQL の `rate()` を使用します。

### Q: FE 間の `doris_fe_max_journal_id` の差が大きすぎる場合はどうすればよいですか？ {#q-the-gap-of-doris_fe_max_journal_id-between-multiple-fes-is-too-large-what-should-i-do}

メタデータの同期が遅れています。Follower / Observer FE と Master FE 間のネットワーク接続、および Follower / Observer FE のリプレイ速度を確認してください。

### Q: Compaction Score が高い状態が続く場合は、どのように調査すればよいですか？ {#q-compaction-score-remains-too-high-how-do-i-troubleshoot}

`doris_be_tablet_base_max_compaction_score` と `doris_be_tablet_cumulative_max_compaction_score` に着目し、ディスク IO および Compaction タスク数と併せて確認して、ボトルネックを特定してください。

### Q: クエリやデータロードが滞留している場合は、どのように調査すればよいですか？ {#q-queries-or-loads-are-accumulating-how-do-i-troubleshoot}

`fragment_thread_pool_queue_size`、`doris_be_scanner_thread_pool_queue_size`、`doris_be_send_batch_thread_pool_queue_size` など、スレッドプールのキューに関するメトリクスを確認してください。
