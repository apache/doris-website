---
{
    "title": "Amazon Aurora MySQL",
    "language": "ja",
    "description": "Doris のストリーミング取り込みを利用するために、Amazon Aurora MySQL で Binlog を有効にし、同期ユーザーを設定する事前手順です。",
    "keywords": [
        "Amazon Aurora MySQL",
        "Aurora Binlog の設定",
        "Doris のストリーミング取り込み",
        "binlog_format ROW",
        "binlog_row_image FULL",
        "binlog retention hours",
        "RDS パラメータグループ",
        "MySQL CDC の前提条件"
    ]
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能であり、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenario: Pre-deployment check / Data source onboarding prerequisite configuration -->

Doris のストリーミング取り込みは、Amazon Aurora MySQL-Compatible Edition のバージョン **5.6、5.7、8.0.x** をサポートしています。Aurora MySQL ではデフォルトで Binlog が無効です。データを同期する前に、まず Aurora クラスターで Binlog の有効化と設定、同期ユーザーの作成、Binlog の保持期間の設定を行ってください。

このドキュメントは、Aurora MySQL のデータを Doris にストリーミングで取り込む予定のユーザーを対象とし、設定の全手順を説明します。

### 前提条件のチェックリスト {#prerequisite-checklist}

Doris への取り込みを始める前に、Aurora クラスターが以下の条件を満たしていることを確認してください。

| 確認項目 | 期待値 | 確認方法 |
| :--- | :--- | :--- |
| Binlog の有効化 | `log_bin = ON` | `SHOW VARIABLES LIKE 'log_bin';` |
| Binlog の形式 | `binlog_format = ROW` | `SHOW VARIABLES LIKE 'binlog_format';` |
| Binlog の行イメージ | `binlog_row_image = FULL` | `SHOW VARIABLES LIKE 'binlog_row_image';` |
| 同期ユーザー | レプリケーション権限を持つ専用アカウントがある | `SHOW GRANTS FOR ...;` を実行する |
| Binlog の保持期間 | 少なくとも 72 時間 | `CALL mysql.rds_show_configuration;` |

すべての条件を満たしていれば、そのまま Doris のストリーミング取り込みの設定に進めます。満たしていない項目があれば、以下の手順に沿って設定してください。

## 手順 1　現在の Binlog 設定を確認する {#step-1-check-the-current-binlog-configuration}

**Aurora のライターインスタンス**に接続し、次の SQL を実行して Binlog の状態を確認します。

```sql
-- Check if binlog is enabled
SHOW VARIABLES LIKE 'log_bin';

-- Check binlog format
SHOW VARIABLES LIKE 'binlog_format';

-- Check binlog row image
SHOW VARIABLES LIKE 'binlog_row_image';
```

確認結果に応じて次の手順に進みます。

- 三つの条件（`log_bin = ON`、`binlog_format = ROW`、`binlog_row_image = FULL`）をすべて満たす場合は、[手順 4　同期ユーザーを作成する](#step-4-create-a-sync-user) **に直接進めます**。
- それ以外の場合は、[手順 2](#step-2-configure-the-cluster-parameter-group) に進み、クラスターパラメータグループで Binlog を有効にします。

## 手順 2　クラスターパラメータグループを設定する {#step-2-configure-the-cluster-parameter-group}

Aurora MySQL では実行時パラメータを直接変更できないため、**DB クラスターパラメータグループ**で変更する必要があります。

以下の手順で設定します。

1. [AWS RDS コンソール](https://console.aws.amazon.com/rds/)にログインします。
2. 左側のナビゲーションペインで **パラメータグループ** を選択し、**パラメータグループを作成** をクリックします。
3. タイプに **DB クラスターパラメータグループ** を選択し、対象クラスターに対応する Aurora MySQL のバージョンファミリーを選択します。
4. 作成したクラスターパラメータグループを編集し、`binlog_format` を検索して値を `ROW` に設定します。

    ![MySQL の Binlog 形式の設定](/images/next/data-operate/streaming-job/mysql-binlog-setting.png)

5. `binlog_row_image` を検索して値を `FULL` に設定します。
6. **変更を保存** をクリックします。

変更が必要な主なパラメータは以下のとおりです。

| パラメータ | 推奨値 | 説明 |
| :--- | :--- | :--- |
| `binlog_format` | `ROW` | CDC による同期には行単位のログ記録が必要です |
| `binlog_row_image` | `FULL` | Binlog に全列の完全なイメージが記録されます |

## 手順 3　クラスターパラメータグループを適用して再起動する {#step-3-apply-the-cluster-parameter-group-and-restart}

変更を有効にするには、作成したパラメータグループを対象クラスターに関連付け、ライターインスタンスを再起動する必要があります。

1. RDS コンソールで対象の Aurora クラスターを選択し、**変更** をクリックします。
2. **DB クラスターパラメータグループ** で、[手順 2](#step-2-configure-the-cluster-parameter-group) で作成したクラスターパラメータグループを選択します。
3. **すぐに適用** にチェックを入れ、変更をすぐに適用します。
4. Aurora の **ライターインスタンス** を再起動して、設定を有効にします。

:::caution
`binlog_format` パラメータの変更を反映するには、Aurora のライターインスタンスを再起動する必要があります。この操作は負荷の低い時間帯に行ってください。
:::

再起動後、[手順 1](#step-1-check-the-current-binlog-configuration) の SQL を再実行し、三つのパラメータがすべて期待値と一致することを確認します。

## 手順 4　同期ユーザーを作成する {#step-4-create-a-sync-user}

権限管理と監査を容易にするため、Doris のストリーミング取り込み専用のアカウントを作成します。

`<sync-user>` と `<sync-password>` を、同期用アカウントに使用する任意のユーザー名とパスワードに置き換えます。Doris のストリーミングジョブを作成するときは、データソースのパラメータ `user` と `password` に同じ値を指定します。`user` にはユーザー名だけを指定し、末尾の `@host` は省略します。

1. ユーザーを作成します。

    ```sql
    CREATE USER '<sync-user>'@'%' IDENTIFIED BY '<sync-password>';
    ```

2. 同期に必要な権限を付与します。

    ```sql
    GRANT SELECT, REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO '<sync-user>'@'%';
    ```

必要な権限とその用途は以下のとおりです。

| 権限 | 用途 |
| :--- | :--- |
| `SELECT` | 全量データロード時に業務テーブルのデータを読み取る |
| `REPLICATION SLAVE` | レプリケーションクライアントとして Binlog ストリームを読み取る |
| `REPLICATION CLIENT` | Binlog ファイル内の位置などのメタデータをクエリする |

## 手順 5　Binlog の保持期間を設定する {#step-5-configure-the-binlog-retention-period}

Aurora はデフォルトで Binlog を比較的早く削除するため、レプリケーションが中断した後に再開できないことがあります。障害時にもバイナリログを利用できるよう、Binlog の保持期間は **少なくとも 72 時間** に設定することを推奨します。

`mysql.rds_set_configuration` ストアドプロシージャで保持期間を設定します。

```sql
CALL mysql.rds_set_configuration('binlog retention hours', 72);
```

次の SQL で現在の設定を確認できます。

```sql
CALL mysql.rds_show_configuration;
```

:::caution
この項目が未設定の場合や保持期間が短すぎる場合、バイナリログに欠落が生じ、Doris がレプリケーションを再開できなくなることがあります。
:::

## よくある質問 {#faq}

**Q1　値が `ROW` にならないのはなぜですか？ `binlog_format` は変更済みです。**

A　Aurora MySQL では実行時パラメータを直接変更できません。[手順 2](#step-2-configure-the-cluster-parameter-group) に従って **DB クラスターパラメータグループ** を作成してクラスターに関連付け、**ライターインスタンス** を再起動すると、変更が反映されます。デフォルトのパラメータグループを変更しても反映されません。

**Q2　確認と設定はライターインスタンスで行う必要がありますか？**

A　はい。Binlog は Aurora のライターインスタンスでのみ生成されるため、SQL による確認はすべてライターインスタンスで行い、同期ユーザーもそこで作成してください。

**Q3　`binlog retention hours` の設定値が大きすぎると、どのような影響がありますか？**

A　ストレージの使用量が増えます。実際に障害復旧に必要な時間に合わせて、少なくとも 72 時間に設定することを推奨します。

## トラブルシューティング {#troubleshooting}

| 症状 | 考えられる原因 | 対処方法 |
| :--- | :--- | :--- |
| `log_bin` が `OFF` のまま | カスタムクラスターパラメータグループが関連付けられていないか、ライターインスタンスが再起動されていない | [手順 3](#step-3-apply-the-cluster-parameter-group-and-restart) に従ってパラメータグループを関連付け、ライターインスタンスを再起動します |
| `binlog_format` が `ROW` にならない | クラスターパラメータグループではなくインスタンスパラメータグループを変更した | **DB クラスターパラメータグループ** で `binlog_format = ROW` に設定します |
| Doris の同期で Binlog ファイルが見つからないというエラーが出る | `binlog retention hours` の設定値が小さすぎて、Binlog がすでに削除された | `mysql.rds_set_configuration` で保持期間を少なくとも 72 時間に延長します |
| 同期ユーザーの認証に失敗する | ユーザーの接続元ホストに制限があるか、権限が不足している | ユーザーの接続元ホストが `'%'` または Doris の FE および BE ノードの外向き通信に使われる IP アドレスに設定されていることと、`REPLICATION SLAVE, REPLICATION CLIENT` が付与されていることを確認します |
