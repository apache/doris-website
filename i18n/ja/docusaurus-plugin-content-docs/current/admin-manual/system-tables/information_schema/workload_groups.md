---
{
    "title": "workload_groups",
    "language": "ja",
    "description": "Workload Group の設定情報を記録します。"
}
---

## 概要 {#overview}

Workload Group の設定情報を記録します。

## データベース {#database}


`information_schema`


## テーブル情報 {#table-information}

| カラム名 | 型 | 説明 |
| --- | --- | --- |
| ID | bigint | Workload Group の ID |
| NAME | varchar(256) | Workload Group の名前 |
| MIN_CPU_PERCENT | varchar(256) | CPU 使用率の最低保証値（%） |
| MAX_CPU_PERCENT | varchar(256) | CPU 使用率の上限（%） |
| MIN_MEMORY_PERCENT | varchar(256) | メモリ使用率の最低保証値（%） |
| MAX_MEMORY_PERCENT | varchar(256) | メモリ使用率の上限（%） |
| MAX_CONCURRENCY | bigint | FE ごとのクエリ同時実行数の上限 |
| MAX_QUEUE_SIZE | bigint | FE ごとのキューの最大長 |
| QUEUE_TIMEOUT | bigint | キューでの待機タイムアウト（ミリ秒） |
| SCAN_THREAD_NUM | bigint | ローカルスキャンのスレッド数 |
| MAX_REMOTE_SCAN_THREAD_NUM | bigint | リモートスキャンの最大スレッド数 |
| MIN_REMOTE_SCAN_THREAD_NUM | bigint | リモートスキャンの最小スレッド数 |
| MEMORY_LOW_WATERMARK | varchar(256) | メモリの低水位（グループのメモリ上限に対するパーセンテージ） |
| MEMORY_HIGH_WATERMARK | varchar(256) | メモリの高水位（グループのメモリ上限に対するパーセンテージ） |
| COMPUTE_GROUP | varchar(256) | コンピュートグループ。ストレージ・コンピュート一体型モードではリソースグループ（Tag） |
| READ_BYTES_PER_SECOND | bigint | ローカル読み取り速度の上限（バイト/秒）。-1 は無制限 |
| REMOTE_READ_BYTES_PER_SECOND | bigint | リモート読み取り速度の上限（バイト/秒）。-1 は無制限 |

このテーブルは設定情報を記録し、`slot_memory_policy`、`running_query_num`、`waiting_query_num` は含みません。これらのフィールドを確認するには、[SHOW WORKLOAD GROUPS](../../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS) を使用します。
