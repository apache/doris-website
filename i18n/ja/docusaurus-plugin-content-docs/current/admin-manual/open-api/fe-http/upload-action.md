---
{
    "title": "アップロードアクション",
    "language": "ja",
    "description": "アップロードアクションは現在、主に FE のフロントエンドページで、ユーザーがサイズの小さいテストファイルをデータロードする際に使われます。"
}
---

# アップロードアクション {#upload-action}

:::caution 動作の変更 (4.1.4)

セキュリティ上の理由から、アップロードアクションのすべての HTTP エンドポイント（`/api/<namespace>/<db>/<tbl>/upload`、`/api/<namespace>/<db>/<tbl>/upload/load`、`/api/<namespace>/<db>/<tbl>/upload/delete`）はバージョン **4.1.4** 以降で削除され、呼び出すと 404 が返ります。FE の設定項目 `http_load_submitter_max_worker_threads` も削除されました。

サイズの小さいファイルのデータロードには、代わりに [Stream Load](../../../data-operate/import/import-way/stream-load-manual) または [INSERT INTO ... SELECT ... FROM S3/HDFS TVF](../../../sql-manual/sql-functions/table-valued-functions/s3) を使用してください。

このドキュメントには、4.1.4 より前のバージョン向けにエンドポイントのリファレンスを残しています。

:::

アップロードアクションは現在、主に FE のフロントエンドページで、ユーザーがサイズの小さいテストファイルをデータロードする際に使われます。

## データロード用ファイルのアップロード {#upload-load-file}

後でデータロードに使用するファイルを FE ノードにアップロードします。現在アップロードできるファイルのサイズは最大 100MB です。

### リクエスト {#request}

```
POST /api/<namespace>/<db>/<tbl>/upload
```

### パスパラメーター {#path-parameters}

* `<namespace>`

    名前空間を指定します。現在は `default_cluster` のみサポートしています。

* `<db>`

    データベースを指定します。

* `<tbl>`

    テーブルを指定します。

### クエリパラメーター {#query-parameters}

* `column_separator`

    オプション。ファイルの列区切り文字を指定します。デフォルトは `\t` です。

* `preview`

    オプション。`true` に設定すると、レスポンスには、`column_separator` に従って列に分割されたデータが最大 10 行表示されます。

### リクエストボディ {#request-body}

アップロードするファイルの内容です。Content-type は `multipart/form-data` です。

### レスポンス {#response}

```
{
	"msg": "success",
	"code": 0,
	"data": {
        "id": 1,
        "uuid": "b87824a4-f6fd-42c9-b9f1-c6d68c5964c2",
        "originFileName": "data.txt",
        "fileSize": 102400,
        "absPath": "/path/to/file/data.txt",
        "maxColNum" : 5
	},
	"count": 1
}
```

## アップロードしたファイルのデータロード {#load-the-uploaded-file}

### リクエスト {#request-1}

```
PUT /api/<namespace>/<db>/<tbl>/upload
```

### パスパラメーター {#path-parameters-1}

* `<namespace>`

    名前空間を指定します。現在は `default_cluster` のみサポートしています。

* `<db>`

    データベースを指定します。

* `<tbl>`

    テーブルを指定します。

### クエリパラメーター {#query-parameters-1}

* `file_id`

    データロードに使用するファイルの ID を指定します。この ID は、ファイルをアップロードする API から返されます。

* `file_uuid`

    ファイルの UUID を指定します。この UUID は、ファイルをアップロードする API から返されます。

### ヘッダー {#header}

ヘッダーで指定できるオプションは、Stream Load リクエストのヘッダーと同じです。

### リクエストボディ {#request-body-1}

なし

### レスポンス {#response-1}

```
{
	"msg": "success",
	"code": 0,
	"data": {
		"TxnId": 7009,
		"Label": "9dbdfb0a-120b-47a2-b078-4531498727cb",
		"Status": "Success",
		"Message": "OK",
		"NumberTotalRows": 3,
		"NumberLoadedRows": 3,
		"NumberFilteredRows": 0,
		"NumberUnselectedRows": 0,
		"LoadBytes": 12,
		"LoadTimeMs": 71,
		"BeginTxnTimeMs": 0,
		"StreamLoadPutTimeMs": 1,
		"ReadDataTimeMs": 0,
		"WriteDataTimeMs": 13,
		"CommitAndPublishTimeMs": 53
	},
	"count": 1
}
```

### 例 {#example}

```
PUT /api/default_cluster/db1/tbl1/upload?file_id=1&file_uuid=b87824a4-f6fd-42c9-b9f1-c6d68c5964c2
```
