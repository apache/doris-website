---
{
    "title": "S3 通知による取り込み",
    "sidebar_label": "通知による取り込み",
    "language": "ja",
    "description": "専用の SQS キューを介して Doris Streaming Job で S3 ファイルを取り込む方法を説明します。AWS の設定、IAM ポリシー、SQL、監視、配信の制限事項を扱います。",
    "keywords": [
        "Doris S3",
        "Streaming Job",
        "通知による取り込み"
    ]
}
---

:::caution 実験的機能

S3 通知による取り込みは実験的機能で、4.1 系列では 4.1.6 以降、4.2 系列では 4.2.0 以降でサポートされています。

:::

通知による取り込みでは、`NOTIFICATION` を使って SQS から S3 オブジェクトの作成イベントを受信し、新しいファイルを継続的に Doris に取り込みます。ファイル名の順序に依存しないため、ファイル名が UUID の場合や、ファイルが順不同で到着する場合に適しています。

サポート対象は、**AWS S3 から同じリージョンの SQS 標準キューに直接送信される通知**に限られます。ジョブごとに専用のキューが必要です。過去のオブジェクトをスキャンしたり、さかのぼって取り込んだりすることはありません。エンドツーエンドでは少なくとも一度の配信が保証されます。同じオブジェクトが複数回取り込まれることがあり、ファイルの取り込み順序は保証されません。

## クイックスタート {#quick-start}

この例では `s3://example-bucket/data/*.csv` を `us-east-1` で使用します。バケット、アカウント、キュー、認証情報は、環境に合わせて置き換えてください。

### Doris の対象テーブルを準備する {#prepare-the-doris-target-table}

使用するアカウントには、対象テーブルの `LOAD` 権限と、該当するデータベースやテーブルの作成権限が必要です。他の例と重複しないよう、この例専用の空のテーブルを使用してください。

```sql
CREATE DATABASE IF NOT EXISTS db1;
CREATE TABLE db1.tbl1 (
    id INT,
    name STRING
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

この例では、単一の BE でレプリカを一つ使用します。本番環境ではレプリカ数を調整してください。

### ステップ 1　SQS 標準キューを作成する {#step-1-create-an-sqs-standard-queue}

S3 バケットと**同じリージョン**に標準キューを作成し、その URL と ARN を控えておきます。ジョブの一時停止や障害に備え、メッセージ保持期間は 14 日間を推奨します。保持期間が過ぎると、SQS はメッセージを削除します。

### ステップ 2　S3 からの通知送信を許可する {#step-2-allow-s3-to-send-notifications}

アカウント、バケット、キューの識別子を置き換えたうえで、以下のステートメントをキューのアクセスポリシーに組み込みます。

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowS3ToSendMessage",
      "Effect": "Allow",
      "Principal": {"Service": "s3.amazonaws.com"},
      "Action": "sqs:SendMessage",
      "Resource": "arn:aws:sqs:us-east-1:<account-id>:<queue-name>",
      "Condition": {
        "ArnEquals": {"aws:SourceArn": "arn:aws:s3:::example-bucket"},
        "StringEquals": {"aws:SourceAccount": "<account-id>"}
      }
    }
  ]
}
```

### ステップ 3　Doris にアクセス権限を付与する {#step-3-grant-doris-access}

ジョブが使用する IAM ユーザーまたはロールに、以下の権限を付与します。FE には SQS と S3 へのアクセス権限が、BE には S3 オブジェクトの読み取り権限が必要です。AssumeRole を使用する場合は、STS への接続も必要です。

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::example-bucket"
    },
    {
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::example-bucket/data/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "sqs:ReceiveMessage",
        "sqs:DeleteMessage",
        "sqs:GetQueueAttributes",
        "sqs:ChangeMessageVisibility"
      ],
      "Resource": "arn:aws:sqs:us-east-1:<account-id>:<queue-name>"
    }
  ]
}
```

### ステップ 4　S3 イベント通知を設定する {#step-4-configure-s3-event-notifications}

バケットの「イベント通知」でルールを作成します。

- **すべてのオブジェクト作成イベント**（`s3:ObjectCreated:*`）を選択します。
- プレフィックスに `data/`、サフィックスに `.csv` を設定します。ワイルドカードは使用しません。ルールの対象範囲にジョブの URI パターンが含まれるようにしてください。
- 送信先として SQS キューを選択します。SNS エンベロープでラップせず、S3 のメッセージを直接送信します。

取り込むファイルをアップロードする前に、ルールを有効にしてください。通知ルールを作成しても、既存のオブジェクトについてはイベントが生成されません。

### ステップ 5　Streaming Job を作成する {#step-5-create-the-streaming-job}

ジョブ作成時に S3 TVF がスキーマを推論するには、パターンに一致するファイルが必要です。通知を有効にしてから、以下の内容を含む空でない `data/001.csv` をアップロードします。

```text
1,Alice
2,Bob
```

続いて、ジョブを作成します。

```sql
CREATE JOB s3_event_job
PROPERTIES (
    "s3.ingestion_mode" = "NOTIFICATION",
    "s3.event.source" = "SQS",
    "s3.sqs.queue_url" = "https://sqs.us-east-1.amazonaws.com/<account-id>/<queue-name>",
    "max_interval" = "10"
)
ON STREAMING DO
INSERT INTO db1.tbl1
SELECT * FROM S3(
    "uri" = "s3://example-bucket/data/*.csv",
    "format" = "csv",
    "column_separator" = ",",
    "provider" = "S3",
    "s3.region" = "us-east-1",
    "s3.endpoint" = "https://s3.us-east-1.amazonaws.com",
    "s3.access_key" = "<access-key>",
    "s3.secret_key" = "<secret-key>"
);
```

このファイルのアップロードにより、SQS に通知が届きます。通知の設定前にアップロードしたオブジェクトもスキーマ推論には使用できますが、さかのぼって自動で取り込まれることはありません。ジョブの作成時点で、パターンに一致するファイルが少なくとも一つ読み取り可能な状態で残っている必要があります。

IAM ロールを使用する場合は、アクセスキーとシークレットキーのオプションを以下の設定に置き換えます。`s3.external_id` は信頼ポリシーに応じて省略できます。

```sql
"s3.role_arn" = "arn:aws:iam::<account-id>:role/<role-name>",
"s3.external_id" = "<external-id>"
```

FE は設定済みの AWS 認証情報を使用して AssumeRole を呼び出します。ロールには S3 と SQS の権限が、呼び出し元には `sts:AssumeRole` 権限が必要です。ロールの信頼ポリシーで、その呼び出し元を許可する必要もあります。

`data/001.csv` の通知が処理されると、対応する二行がテーブルに含まれます。後から到着したファイルは、キーが処理済みのキーより小さくても、通知を通じて取り込まれます。通知が重複して届くと、対象テーブルのモデルによっては行数に影響する場合があります。

### ステップ 6　キューの滞留状況を監視する {#step-6-monitor-the-queue-backlog}

```sql
SELECT Name, Status, CurrentOffset, EndOffset, LagBytes,
       LastSourceEventTimestamp, LastTaskSuccessTime
FROM jobs("type" = "insert")
WHERE Name = 's3_event_job';
```

`CurrentOffset` の例は `{"fileName":"data/a.csv"}` です。`EndOffset` の例は `{"fileName":"data/b.csv","lagMessages":12}` です。これらのキーはバッチの処理位置を示します。辞書順のウォーターマークとしては使えず、取り込みが追いついたかどうかも判定できません。

| フィールド | 通知モードでの意味 |
| --- | --- |
| `LagBytes` | `-1` は、キューに滞留しているオブジェクトのバイト数を取得できないことを示します。 |
| `EndOffset.lagMessages` | SQS から取得可能なメッセージ数の概算。処理中のメッセージと遅延配信待ちのメッセージは含まれません。データロード対象のファイル数とは異なる場合があります。 |
| `LastSourceEventTimestamp` | 直近にコミットされたバッチに含まれる S3 イベントのタイムスタンプの最大値（Unix 秒）。この値から、それ以前のイベントがすべて処理済みかどうかは判断できません。 |
| `LastTaskSuccessTime` | 直近で成功したタスクの完了時刻。 |

FE は `EndOffset.lagMessages` に [`ApproximateNumberOfMessages`](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_GetQueueAttributes.html) の値を設定します。この値は SQS の `GetQueueAttributes` のレスポンスから取得します。CloudWatch では、同じキューの [`ApproximateNumberOfMessagesVisible`](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html) を確認してください。二つの値はいずれも概算で、サンプリング時刻も異なるため、一致しないことがあります。

FE は `EndOffset.lagMessages` を `doris_fe_streaming_job_per_job_lag_messages` としてエクスポートします。FE がキュー属性を読み取れない場合、フィールドとメトリクスの両方が出力されません。値が `0` でも、処理中のバッチが残っていることがあります。

FE は `LastSourceEventTimestamp` も `doris_fe_streaming_job_per_job_last_source_event_timestamp_seconds` としてエクスポートします。全メトリクスの一覧は [Monitoring Metrics](./continuous-load-overview.md#monitoring-metrics) を参照してください。

## 通知の受信確認と制限事項 {#acknowledgment-and-limitations}

- SQS に保持されている通知だけが処理されます。過去のオブジェクトはスキャンされません。
- ジョブの作成時に S3 TVF がスキーマを推論するには、パターンに一致し、読み取り可能で、空でないファイルが必要です。
- 各キューは一つのジョブが専有する必要があります。Doris は、対象範囲外のレコード、形式が不正な通知や未対応の通知、S3 のテストイベントをスキップし、受信確認を行います。URI パターンが異なるジョブでキューを共有しないでください。
- 有効なファイルに対応するメッセージは、INSERT トランザクションのコミット後に削除されます。処理中はメッセージの可視性タイムアウトが延長され、失敗したバッチは再試行できます。FE は復旧時に、直近にコミットされたバッチの永続化済みキーを使って、そのバッチの再配信に対処できます。Doris はグローバルな重複排除のために過去のキーをすべて永続化することはありません。
- S3 と SQS は、同じ通知を重複して配信することがあります。エンドツーエンドでは少なくとも一度の配信が保証されますが、ファイルの取り込み順序は保証されません。必要に応じて、業務データの重複排除には Unique Key テーブルを、順序に依存する更新には Sequence 列を使用してください。
- オブジェクトキーは一意にし、内容は変更せずに読み取り可能な状態に保ってください。Doris は処理時点の内容を読み取ります。イベント生成時点のバージョンとは異なる場合があります。オブジェクトを早期に削除すると、処理が失敗して再試行が発生します。

## パラメーター {#parameters}

以下のパラメーターは、ジョブの `PROPERTIES` で設定します。S3 の接続、認証情報、ファイル形式に関するオプションは `S3(...)` で設定します。

| パラメーター | 型 | デフォルト値 | 必須 | 説明 |
| --- | --- | --- | --- | --- |
| `s3.ingestion_mode` | 文字列 | `ORDERED_LIST` | はい | `NOTIFICATION` に設定します。作成後は変更できません。 |
| `s3.event.source` | 文字列 | なし | はい | `SQS` を指定する必要があります。作成後は変更できません。 |
| `s3.sqs.queue_url` | 文字列 | なし | はい | 専用 SQS キューの URL。作成後は変更できません。 |
| `s3.max_batch_files` | 正の整数 | `256` | いいえ | バッチあたりのファイル数のしきい値。 |
| `s3.max_batch_bytes` | 整数 | `10737418240` | いいえ | バッチあたりのバイト数のしきい値。範囲は `104857600` から `10737418240` までです。単位の接尾辞は指定できません。 |
| `max_interval` | 正の整数 | `10` | いいえ | アイドル時のスケジューリング間隔（秒）。`7200` 未満である必要があります。 |

バッチのしきい値は厳密な上限ではなく、しきい値に達するまで処理を待つ必要もありません。すでに受信したメッセージは同じバッチに残り、しきい値に達すると次の受信は行われません。このため、バッチがどちらのしきい値を超えることもあります。`offset` は、ジョブの作成時にも `ALTER JOB` の実行時にも指定できません。S3 URI は変更できません。パスやキューを変更するには、別のジョブを作成してください。

## トラブルシューティングとベストプラクティス {#troubleshooting-and-best-practices}

| 症状 | 確認事項と対処方法 |
| --- | --- |
| ジョブの作成に失敗する | パターンに一致する空でないファイルの有無、S3/SQS の権限、ネットワーク接続を確認してください。 |
| ジョブは実行されているがファイルが取り込まれない | アップロード前に通知が有効になっていたこと、`s3:ObjectCreated:*` が選択されていること、フィルターが URI をカバーしていること、他のコンシューマーがキューからメッセージを取得していないことを確認してください。 |
| 過去のファイルが取り込まれない | 通知ルールは過去のイベントを再送しません。別のプレフィックスを使い、[one-time ingestion](./continuous-load-s3-one-time.md) を実行してください。 |
| 一時停止後に取り込まれていないファイルがある | SQS のメッセージ保持期間を確認し、必要に応じて不足分のファイルを別途取り込んでください。 |
| 読み取りが繰り返し失敗する | `ErrorMsg` とタスクエラーを確認してください。オブジェクトが利用可能か、内容が変更されていないか、形式に互換性があるかも確認してください。 |
| 行が重複する | 業務キーと対象テーブルのモデルを確認してください。過去のファイルすべてを対象とした重複排除には依存しないでください。 |

メッセージ保持期間を十分に確保し、オブジェクトの内容を変更せず読み取り可能な状態に保ち、滞留件数の概算、直近の成功時刻、タスクエラーを監視してください。ジョブの管理については、[Continuous Load Overview](./continuous-load-overview.md) と [ALTER JOB](../../../../sql-manual/sql-statements/job/ALTER-JOB.md) を参照してください。
