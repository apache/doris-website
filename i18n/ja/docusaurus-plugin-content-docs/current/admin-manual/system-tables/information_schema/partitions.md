---
{
    "title": "partitions",
    "language": "ja",
    "description": "データベース内のすべてのテーブルについて、パーティションの状態を表示します。"
}
---

## 概要 {#overview}

データベース内のすべてのテーブルについて、パーティションの状態を表示します。

## データベース {#database}

`information_schema`

## テーブル情報 {#table-information}

| 列名 | 型 | 説明 |
| ----------------------------- | ------------- | ------------------------------------ |
| PARTITION_ID | bigint | パーティション ID |
| TABLE_CATALOG | varchar(64) | カタログ名 |
| TABLE_SCHEMA | varchar(64) | データベース名 |
| TABLE_NAME | varchar(64) | テーブル名 |
| PARTITION_NAME | varchar(64) | パーティション名 |
| SUBPARTITION_NAME | varchar(64) | 常に空 |
| PARTITION_ORDINAL_POSITION | int | パーティションの順序番号 |
| SUBPARTITION_ORDINAL_POSITION | int | 常に空 |
| PARTITION_METHOD | varchar(13) | パーティション分割方式 |
| SUBPARTITION_METHOD | varchar(13) | 常に空 |
| PARTITION_EXPRESSION | varchar(2048) | パーティション式 |
| SUBPARTITION_EXPRESSION | varchar(2048) | 常に空 |
| PARTITION_DESCRIPTION | text | パーティションの説明 |
| TABLE_ROWS | bigint | |
| AVG_ROW_LENGTH | bigint | |
| DATA_LENGTH | bigint | |
| MAX_DATA_LENGTH | bigint | |
| INDEX_LENGTH | bigint | |
| DATA_FREE | bigint | |
| CREATE_TIME | bigint | |
| UPDATE_TIME | datetime | |
| CHECK_TIME | datetime | |
| CHECKSUM | bigint | |
| PARTITION_COMMENT | text | |
| NODEGROUP | varchar(256) | |
| TABLESPACE_NAME | varchar(268) | |
| LOCAL_DATA_SIZE | text | パーティションのローカルデータサイズ。コンピュート・ストレージ分離モードでは通常 `0` です。詳細は後述します。 |
| REMOTE_DATA_SIZE | text | パーティションのリモートデータサイズ（クラウド） |
| STATE | text | パーティションの状態 |
| REPLICA_ALLOCATION | text | タブレットのレプリカの配置。コンピュート・ストレージ分離モードでは `NULL` です。 |
| REPLICA_NUM | int | レプリカ数 |
| STORAGE_POLICY | text | ストレージポリシー |
| STORAGE_MEDIUM | text | ストレージメディア |
| COOLDOWN_TIME_MS | text | クールダウン時刻 |
| LAST_CONSISTENCY_CHECK_TIME | text | 最後に整合性をチェックした時刻 |
| BUCKET_NUM | int | パーティションのバケット数 |
| COMMITTED_VERSION | bigint | 最後にコミットされたバージョン |
| VISIBLE_VERSION | bigint | 現在参照可能なバージョン |
| PARTITION_KEY | text | パーティションキー |
| RANGE | text | パーティションの範囲（最小値と最大値） |
| DISTRIBUTION | text | 分散方式 |

## コンピュート・ストレージ分離モードでのデータサイズの扱い {#data-size-semantics-in-compute-storage-decoupled-mode}

<!-- Knowledge type: Behavior description -->
<!-- Applicable scenarios: Capacity reconciliation in decoupled deployments / Partition data size statistics -->

:::caution 動作の変更（4.0.8）

バージョン 4.0.8 以降、コンピュート・ストレージ分離モードでは、パーティションのデータサイズを一律に**リモート**側のデータサイズとして報告します。レプリカの統計でリモートとして記録されていないデータサイズは `REMOTE_DATA_SIZE` に計上され、対応する `LOCAL_DATA_SIZE` は `0` と表示されます。そのため、コンピュートとストレージを分離したクラスタでは通常、`LOCAL_DATA_SIZE` は `0` となり、パーティションの実際のデータサイズは `REMOTE_DATA_SIZE` に表示されます。

4.0.8 より前は、このデータサイズが `LOCAL_DATA_SIZE` に計上されていたため、`information_schema.partitions`、[`SHOW TABLETS`](../../../sql-manual/sql-statements/table-and-view/data-and-status-management/SHOW-TABLET)、[`information_schema.backend_tablets`](./backend_tablets) の間で、ローカルとリモートの区分が一致していませんでした。この変更では、データの保存場所とデータ量を維持したまま、サイズの表示方法だけを調整しています。

同じ変更により、`REPLICA_ALLOCATION` は、コンピュート・ストレージ分離モードの `information_schema.partitions` では `NULL` と表示されます（以前は内部プレースホルダーの `\N` が表示されていました）。レプリカの配置は分離アーキテクチャ自体が管理し、コンピュート・ストレージ一体型モードのレプリカ割り当て方式は適用されなくなりました。

:::

パーティションが実際に占有する容量を算出するには、コンピュート・ストレージ分離モードでは `REMOTE_DATA_SIZE` を使用します。

```sql
SELECT
    TABLE_SCHEMA,
    TABLE_NAME,
    PARTITION_NAME,
    LOCAL_DATA_SIZE,
    REMOTE_DATA_SIZE
FROM information_schema.partitions
WHERE TABLE_SCHEMA = 'your_db';
```
