---
{
    "title": "Amazon Aurora PostgreSQL",
    "language": "ja",
    "description": "Doris のストリーミング取り込みの前提条件を満たすため、Amazon Aurora PostgreSQL で論理レプリケーションを有効にし、同期ユーザーを設定する方法を説明します。",
    "keywords": [
        "Amazon Aurora PostgreSQL",
        "論理レプリケーション",
        "rds.logical_replication",
        "Doris のストリーミング取り込み",
        "パブリケーション",
        "dbz_publication",
        "publication_name",
        "CDC の前提条件"
    ]
}
---

:::caution 実験的機能

Doris の継続データロードは実験的な機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Pre-deployment check / Environment preparation -->

Doris のストリーミング取り込みは、**Amazon Aurora PostgreSQL-Compatible Edition 14 以降**からのデータ同期に対応しています。同期を開始する前に、Aurora クラスター側で論理レプリケーションを有効にし、必要な権限を付与してください。ここでは、データベース管理者とデータエンジニアを対象に、同期に必要な事前設定の手順をすべて説明します。

### 前提条件のチェックリスト {#prerequisite-checklist}

設定を始める前に、以下の項目を確認してください。

| 確認項目 | 要件 |
| --- | --- |
| Aurora PostgreSQL のバージョン | 14 以降 |
| 操作権限 | AWS RDS コンソールでクラスターパラメータグループを変更できること |
| データベース権限 | ユーザーの作成、権限の付与、パブリケーションの作成ができること |
| メンテナンス時間帯 | Aurora のライターインスタンスを再起動できること（論理レプリケーションのパラメータを変更した後は再起動が必要） |

### 設定の流れ {#configuration-workflow}

設定は次の 5 つのステップで行います。

1. 現在の論理レプリケーションの設定を確認する
2. クラスターパラメータグループを設定する
3. クラスターパラメータグループを適用してインスタンスを再起動する
4. Doris の同期ユーザーを作成して権限を付与する
5. Doris のバージョンに応じてパブリケーションを設定する

ステップ 1 で論理レプリケーションがすでに有効だと確認できた場合は、**ステップ 4** に直接進み、同期ユーザーを作成できます。

## ステップ 1：現在の設定を確認する {#step-1-check-the-current-configuration}

<!-- Knowledge type: Procedure -->

**目的** Aurora クラスターで論理レプリケーションが有効かどうかを確認し、パラメータグループの変更が必要かどうかを判断します。

Aurora のライターインスタンスに接続し、次の SQL を実行します。

```sql
SHOW rds.logical_replication;
```

返された値に応じて、次の操作を選びます。

| 戻り値 | 意味 | 次の操作 |
| --- | --- | --- |
| `on` | 論理レプリケーションは有効 | [ステップ 4：同期ユーザーを作成する](#step-4-create-the-sync-user) に進みます |
| `off` | 論理レプリケーションは無効 | [ステップ 2：クラスターパラメータグループを設定する](#step-2-configure-the-cluster-parameter-group) に進みます |

## ステップ 2：クラスターパラメータグループを設定する {#step-2-configure-the-cluster-parameter-group}

<!-- Knowledge type: Configuration parameters -->

**目的** Aurora クラスターで使用する、論理レプリケーションを有効にした DB クラスターパラメータグループを作成します。

手順は以下のとおりです。

1. [AWS RDS コンソール](https://console.aws.amazon.com/rds/)にサインインします。
2. 左側のナビゲーションペインで **パラメータグループ** を選択し、**パラメータグループの作成** をクリックします。
3. タイプに **DB クラスターパラメータグループ** を指定し、Aurora PostgreSQL のバージョンに対応するファミリーを選択します。
4. 作成したクラスターパラメータグループを編集します。`rds.logical_replication` を検索し、値を `1` に設定します。

    ![PostgreSQL WAL の設定](/images/next/data-operate/streaming-job/pgwalsetting.png)

5. **変更を保存** をクリックします。

設定するパラメータは次のとおりです。

| パラメータ | 推奨値 | 説明 |
| --- | --- | --- |
| `rds.logical_replication` | `1` | 論理レプリケーションを有効にします。`0` は無効を示します |

## ステップ 3：クラスターパラメータグループを適用して再起動する {#step-3-apply-the-cluster-parameter-group-and-restart}

<!-- Knowledge type: Procedure -->

**目的** 作成したパラメータグループを対象の Aurora クラスターに関連付け、ライターインスタンスを再起動して設定を反映します。

手順は以下のとおりです。

1. RDS コンソールで対象の Aurora クラスターを選択し、**変更** をクリックします。
2. **DB クラスターパラメータグループ** で、ステップ 2 で作成したクラスターパラメータグループを選択します。
3. **すぐに適用** を選択します。
4. Aurora のライターインスタンスを再起動し、設定を反映します。

:::caution
`rds.logical_replication` の変更を反映するには、Aurora のライターインスタンスを再起動する必要があります。この操作は、業務負荷の低い時間帯に実施してください。
:::

## ステップ 4：同期ユーザーを作成する {#step-4-create-the-sync-user}

<!-- Knowledge type: Procedure -->

**目的** Doris のストリーミング取り込み専用のアカウントを作成し、データの読み取りとレプリケーションの実行に必要な最小限の権限を付与します。

`<sync-user>` と `<sync-password>` を、同期アカウントに使用する任意のユーザー名とパスワードにそれぞれ置き換えてください。Doris のストリーミングジョブを作成するときは、データソースのパラメータ `user` と `password` に同じ値を指定します。

1. 専用ユーザーを作成します。

    ```sql
    CREATE USER "<sync-user>" PASSWORD '<sync-password>';
    ```

2. スキーマとテーブルに読み取り権限を付与します。ここでは `public` スキーマを例にしています。必要に応じて置き換えてください。

    ```sql
    GRANT USAGE ON SCHEMA "public" TO "<sync-user>";
    GRANT SELECT ON ALL TABLES IN SCHEMA "public" TO "<sync-user>";
    ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT SELECT ON TABLES TO "<sync-user>";
    ```

3. レプリケーション権限を付与します。

    ```sql
    GRANT rds_replication TO "<sync-user>";
    ```

各権限の用途は以下のとおりです。

| 権限 | 用途 |
| --- | --- |
| `USAGE ON SCHEMA` | 指定したスキーマへのアクセスを許可します |
| `SELECT ON ALL TABLES` | スキーマ内の既存のすべてのテーブルからデータを読み取れるようにします |
| `ALTER DEFAULT PRIVILEGES ... GRANT SELECT` | このスキーマに後から作成されるテーブルへの読み取り権限を自動的に付与します |
| `rds_replication` | Aurora PostgreSQL で論理レプリケーションを実行するために必要なロールです |

## ステップ 5：パブリケーションを設定する {#step-5-configure-the-publication}

<!-- Knowledge type: Procedure -->

デフォルトでは、パブリケーションを手動で作成する必要はありません。`publication_name` を指定しない場合、Doris は同期アカウントを使って `doris_pub_<job_id>` という名前のパブリケーションを作成し、ジョブの削除時にそのパブリケーションも削除します。そのため、同期アカウントにはパブリケーションを作成する権限が必要です。

ストリーミングジョブの作成時に `publication_name` を明示的に指定する場合は、同じ名前のパブリケーションを事前に作成してください。カスタムパブリケーションには、ジョブが同期するすべてのソーステーブルを含める必要があります。カスタムパブリケーションの管理と削除はユーザーが行います。以下は作成例です。

```sql
CREATE PUBLICATION doris_pub_custom
FOR TABLE public.orders, public.customers;
```

ジョブの作成時に `"publication_name" = "doris_pub_custom"` を設定します。名前に使用できる文字は小文字の英字、数字、アンダースコアのみです。先頭に数字は使えません。長さは 63 文字までです。

## よくある質問 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. `SHOW rds.logical_replication;` が `on` を返しました。ほかに何をする必要がありますか？**

クラスターパラメータグループの変更やインスタンスの再起動は不要です。[ステップ 4：同期ユーザーを作成する](#step-4-create-the-sync-user) から始めてください。

**Q2. Aurora PostgreSQL 13 以前のバージョンはサポートされていますか？**

いいえ。Doris のストリーミング取り込みには、Aurora PostgreSQL 14 以降が必要です。

**Q3. 任意の名前を付けたパブリケーションを使用できますか？**

`publication_name` で任意の名前を指定できます。その名前のパブリケーションをジョブの作成前に作成し、同期対象のテーブルをすべて含めてください。

**Q4. 同期にはスーパーユーザーアカウントが必要ですか？**

いいえ。`publication_name` を省略すると、Doris がデフォルトのパブリケーションを自動的に作成して管理します。パブリケーションの事前作成が必要なのは、カスタムパブリケーションを使用する場合だけです。

## トラブルシューティング {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenario: Pre-sync prerequisite check failure -->

| 症状 | 考えられる原因 | 対処方法 |
| --- | --- | --- |
| `SHOW rds.logical_replication;` が引き続き `off` を返す | 新しいパラメータグループがクラスターに関連付けられていないか、ライターインスタンスが再起動されていない | **DB クラスターパラメータグループ** が新しいパラメータグループに切り替わっていることを確認し、ライターインスタンスを再起動します |
| ユーザーの作成または権限の付与に失敗する | ログイン中のアカウントに必要な権限がない | `rds_superuser` または同等の権限を持つアカウントでサインインしてから操作します |
| `GRANT rds_replication` がエラーを返す | Aurora のバージョンが古いか、クラスターが Aurora PostgreSQL ではない | Aurora PostgreSQL 14 以降にアップグレードします |
| デフォルトのパブリケーションを作成できない | 同期アカウントにパブリケーションを作成する権限がない | 同期アカウントに必要な権限を付与するか、管理者にカスタムパブリケーションを事前に作成してもらい、`publication_name` を設定します |
| カスタムパブリケーションが存在しない | `publication_name` が設定されているものの、同じ名前のパブリケーションが作成されていない | [ステップ 5](#step-5-configure-the-publication) に従ってパブリケーションを作成するか、`publication_name` の設定を削除します |
