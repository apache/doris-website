---
{
    "title": "コンパクションの状態を確認する",
    "language": "ja",
    "description": "BE ノード全体と、指定したタブレットのコンパクションの状態を確認できます。"
}
---

# コンパクションの状態を確認する {#view-compaction-status}

## リクエスト {#request}

`GET /api/compaction/run_status`
`GET /api/compaction/show?tablet_id={int}`

## 説明 {#description}

BE ノード全体と、指定したタブレットのコンパクションの状態を確認できます。

## クエリパラメーター {#query-parameters}

* `tablet_id`
    タブレットの ID

## リクエストボディ {#request-body}

なし

## レスポンス {#response}

### ノード全体のコンパクションの状態 {#the-overall-compaction-status-of-the-node}

```
{
  "CumulativeCompaction": {
         "/home/disk1" : [10001, 10002],
         "/home/disk2" : [10003]
  },
  "BaseCompaction": {
         "/home/disk1" : [10001, 10002],
         "/home/disk2" : [10003]
  }
}
```

この構造は、データディレクトリごとに、コンパクションを実行中のタブレットの ID とコンパクションの種類を示します。

### 指定したタブレットのコンパクションの状態 {#specify-the-compaction-status-of-the-tablet}

```
{
    "cumulative policy type": "SIZE_BASED",
    "cumulative point": 50,
    "last cumulative failure time": "2019-12-16 18:13:43.224",
    "last base failure time": "2019-12-16 18:13:23.320",
    "last cumu success time": ,
    "last base success time": "2019-12-16 18:11:50.780",
    "rowsets": [
        "[0-48] 10 DATA OVERLAPPING 574.00 MB",
        "[49-49] 2 DATA OVERLAPPING 574.00 B",
        "[50-50] 0 DELETE NONOVERLAPPING 574.00 B",
        "[51-51] 5 DATA OVERLAPPING 574.00 B"
    ],
    "missing_rowsets": [],
    "stale version path": [
        {
            "path id": "2",
            "last create time": "2019-12-16 18:11:15.110 +0800",
            "path list": "2-> [0-24] -> [25-48]"
        }, 
        {
            "path id": "1",
            "last create time": "2019-12-16 18:13:15.110 +0800",
            "path list": "1-> [25-40] -> [40-48]"
        }
    ]
}
```

レスポンスの各項目を以下に示します。

* cumulative policy type は、このタブレットで使用されている累積コンパクションポリシーの種類を示します。
* cumulative point は、ベースコンパクションと累積コンパクションの対象を分けるバージョンの境界です。境界より前のバージョンはベースコンパクションが処理し、境界以降のバージョンは累積コンパクションが処理します。
* last cumulative failure time は、直近で累積コンパクションが失敗した時刻です。デフォルトでは、失敗から 10 分後にこのタブレットの累積コンパクションが再試行されます。
* last base failure time は、直近でベースコンパクションが失敗した時刻です。デフォルトでは、失敗から 10 分後にこのタブレットのベースコンパクションが再試行されます。
* rowsets は、このタブレットが現在保持しているローセットの集合です。[0-48] は、バージョン範囲が 0-48 のローセットを表します。二番目の数値は、ローセット内のセグメント数を示します。DELETE は削除バージョンを示します。OVERLAPPING と NONOVERLAPPING は、セグメント間でデータが重複しているかどうかを示します。
* missing_rowset は、欠落しているローセットを示します。
* stale version path は、このタブレット内でマージされたローセット群のバージョンパスを示します。この項目は配列で、各要素がマージパスを表します。各要素には三つの属性があり、path id はバージョンパスの ID、last create time はそのパス上で最も新しいローセットの作成時刻を示します。デフォルトでは、その作成時刻から半時間後に、このパス上のすべてのローセットが削除されます。

## 例 {#examples}

```
curl http://192.168.10.24:8040/api/compaction/show?tablet_id=10015
```

## 完了済みタスクのクエリ {#query-completed-tasks}

4.0.6（4.0 シリーズ）以降および 4.1.1（4.1 シリーズ）以降では、`GET /api/compaction/profile` は対象の BE のメモリに保持されている完了済みタスクを返します。このエンドポイントにはグローバルな `ADMIN` 権限が必要です。キューで待機中または実行中のタスクを確認するには、[be_compaction_tasks](../../system-tables/information_schema/be_compaction_tasks.md) に対してクエリを実行します。

| クエリパラメーター | 型 | デフォルト値 | 説明 |
| --- | --- | --- | --- |
| `tablet_id` | 非負整数 | `0` | 省略可能。タブレット ID で絞り込みます。すべてのタブレットを対象にするには 0 を指定します。 |
| `top_n` | 非負整数 | `0` | 省略可能。返すレコードの件数を制限します。完了時刻が最も新しいタスクから順に返します。一致するレコードをすべて取得するには 0 を指定します。 |
| `compact_type` | 文字列 | 空 | 省略可能。指定できる値は `base`、`cumulative`、`full` のみです。省略するとすべての種類が対象になります。 |
| `success` | 文字列 | 空 | 省略可能。成功したタスクを取得するには `true`、失敗したタスクを取得するには `false` を指定します。省略すると両方が対象になります。 |

次のリクエストは、対象の BE で失敗した累積コンパクションタスクを直近のものから五件返します。

```bash
curl -u "$DORIS_USER:$DORIS_PASSWORD" \
  "http://$BE_HOST:$BE_HTTP_PORT/api/compaction/profile?compact_type=cumulative&success=false&top_n=5"
```

リクエストが成功すると、`status` は `Success` になり、`compaction_profiles` の各要素が一つのタスクを表します。条件に一致するタスクがない場合、レスポンスには空の配列が含まれます。

```json
{"status":"Success","compaction_profiles":[]}
```

`top_n` に負の値を指定した場合や、`compact_type` にサポートされていない値を指定した場合など、無効なパラメーターを指定すると HTTP 400 が返されます。
