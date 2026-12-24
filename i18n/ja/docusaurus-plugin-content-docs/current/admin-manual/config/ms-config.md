---
{
    "title": "Meta Service の設定",
    "language": "ja",
    "description": "コンピュートとストレージを分離したモードにおける Meta Service の設定項目の型、デフォルト値、実行時の変更可否、および動作への影響。"
}
---

このページでは、Meta Service の設定項目の一部を紹介します。これらの項目は `doris_cloud.conf` で設定します。FE の `fe.conf` や BE の `be.conf` には記述しません。

## トランザクション管理 {#transaction-management}

### `enable_get_prepare_txn_by_coordinator_by_running_key` {#enable_get_prepare_txn_by_coordinator_by_running_key}

| 項目 | 値 |
| --- | --- |
| 型 | 真偽値 |
| デフォルト値 | `true` |
| 実行時の変更 | 可 |
| バージョン | 4.1.5 で追加 |

コーディネーターに属する準備済みトランザクションを Meta Service がどのようにスキャンするかを指定します。デフォルトでは、まず実行中のトランザクションのインデックスをスキャンし、次に対応するトランザクション情報を取得することで、全トランザクションレコードのスキャンを回避します。トランザクション情報のレコードを直接スキャンするには、`false` に設定します。両方の方式で、同じ条件に基づいてトランザクションを選択し、同じ結果を返します。スキャン方式を変更する必要がない限り、デフォルト値のままにしてください。

この項目を明示的に設定するには、Meta Service の `doris_cloud.conf` に以下を追加します。

```properties
enable_get_prepare_txn_by_coordinator_by_running_key = true
```

## オブジェクトストレージ {#object-storage}

### `s3_client_http_scheme` {#s3_client_http_scheme}

| 項目 | 値 |
| --- | --- |
| 型 | 文字列 |
| デフォルト値 | `https`（4.2.0 より前は `http`） |
| 実行時の変更 | 不可 |
| バージョン | 4.2.0 でデフォルト値を変更 |

S3 エンドポイントでスキームが省略されている場合に、Meta Service が使用するスキームを設定します。有効な値は `http` と `https` です。エンドポイントにスキームが明示されている場合は、その指定が優先されます。アップグレード前に、対応する [FE](./fe-config.md#s3_client_http_scheme) と [BE](./be-config.md#s3_client_http_scheme) の設定を確認してください。
