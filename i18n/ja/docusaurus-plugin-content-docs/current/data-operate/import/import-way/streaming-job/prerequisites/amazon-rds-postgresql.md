---
{
    "title": "Amazon RDS PostgreSQL",
    "language": "ja",
    "description": "Amazon RDS PostgreSQL で論理レプリケーションを有効にし、同期ユーザーとパブリケーションを設定して、Doris のストリーミング取り込みに備えます。",
    "keywords": [
        "Amazon RDS PostgreSQL",
        "Doris のストリーミング取り込み",
        "論理レプリケーション",
        "rds.logical_replication",
        "rds_replication",
        "パブリケーション",
        "dbz_publication",
        "publication_name",
        "CDC 同期"
    ]
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Procedure / Configuration parameters -->
<!-- Applicable scenario: Pre-deployment check / Environment preparation -->

Doris のストリーミング取り込みは、**Amazon RDS PostgreSQL 14 以降**からのデータ同期をサポートしています。同期タスクを開始する前に、RDS インスタンスで **論理レプリケーション** を有効にし、同期ユーザーとその権限、パブリケーションを設定してください。

このドキュメントは RDS PostgreSQL インスタンスの管理者を対象とし、Doris のストリーミング取り込みに必要な準備手順を説明します。

### 事前確認チェックリスト {#pre-check-checklist}

設定を始める前に、以下の条件を確認してください。

| 確認項目 | 要件 |
| --- | --- |
| RDS PostgreSQL のバージョン | 14 以降 |
| 操作権限 | パラメータグループの変更とインスタンスの再起動に必要な AWS 権限があること |
| データベースの権限 | ユーザーの作成、権限の付与、パブリケーションの作成に必要な権限があること |
| メンテナンス時間帯 | 負荷の低い時間帯に作業を予定していること（論理レプリケーションのパラメータを変更するには、インスタンスの再起動が必要です） |

### 設定の流れ {#configuration-flow-overview}

設定は以下の順に進めます。

1. `rds.logical_replication` の現在の状態を確認する
2. 論理レプリケーションが無効な場合は、カスタムパラメータグループを作成して設定する
3. パラメータグループをインスタンスに適用し、インスタンスを再起動する
4. Doris の同期ユーザーを作成し、権限を付与する
5. Doris のバージョンに応じてパブリケーションを設定する

---

## 手順 1　現在の設定を確認する {#step-1-check-the-current-configuration}

<!-- Knowledge type: Procedure -->

**目的**は、RDS インスタンスで論理レプリケーションが現在有効かどうかを確認し、パラメータグループの変更が必要かを判断することです。

RDS インスタンスに接続したら、以下の SQL を実行します。

```sql
SHOW rds.logical_replication;
```

戻り値に応じて次の手順に進みます。

| 戻り値 | 意味 | 次の手順 |
| --- | --- | --- |
| `on` | 論理レプリケーションが有効 | [手順 4「同期ユーザーを作成する」](#step-4-create-the-sync-user)までスキップする |
| `off` | 論理レプリケーションが無効 | [手順 2](#step-2-configure-the-parameter-group)に進む |

---

## 手順 2　パラメータグループを設定する {#step-2-configure-the-parameter-group}

<!-- Knowledge type: Procedure / Configuration parameters -->

**目的**は、カスタムパラメータグループを作成し、`rds.logical_replication` を有効にすることです。

以下の手順で設定します。

1. [AWS RDS コンソール](https://console.aws.amazon.com/rds/)にログインします。
2. 左側のナビゲーションペインで **パラメータグループ** を選択し、**パラメータグループの作成** をクリックします。
3. 対象のインスタンスに対応する PostgreSQL バージョンのファミリーを選択し、新しいパラメータグループを作成します。
4. パラメータグループを編集し、`rds.logical_replication` を検索して、値を `1` に設定します。

    ![PostgreSQL の WAL 設定](/images/next/data-operate/streaming-job/pgwalsetting.png)

5. **変更を保存** をクリックします。

主なパラメータは次のとおりです。

| パラメータ | 値 | 説明 |
| --- | --- | --- |
| `rds.logical_replication` | `1` | 論理レプリケーションを有効にします。`wal_level` を `logical` に設定するのと同じです |

---

## 手順 3　パラメータグループを適用して再起動する {#step-3-apply-the-parameter-group-and-restart}

<!-- Knowledge type: Procedure -->

**目的**は、新しいパラメータグループを RDS インスタンスに関連付け、再起動して設定を反映することです。

以下の手順で適用します。

1. RDS コンソールで対象のインスタンスを選択し、**変更** をクリックします。
2. **DB パラメータグループ** で、[手順 2](#step-2-configure-the-parameter-group)で作成したパラメータグループを選択します。
3. **すぐに適用** を選択して変更を直ちに適用します。
4. RDS インスタンスを再起動して、設定を反映します。

:::caution
`rds.logical_replication` の変更を反映するには、RDS インスタンスの再起動が必要です。この操作は負荷の低い時間帯に行ってください。
:::

---

## 手順 4　同期ユーザーを作成する {#step-4-create-the-sync-user}

<!-- Knowledge type: Procedure / Configuration parameters -->

**目的**は、Doris のストリーミング取り込み専用のデータベースアカウントを作成し、必要な読み取り権限とレプリケーション権限を付与することです。

`<sync-user>` と `<sync-password>` を、同期アカウントに使用する任意のユーザー名とパスワードに置き換えてください。Doris のストリーミングジョブを作成するときは、データソースのパラメータ `user` と `password` に同じ値を指定してください。

### 1. ユーザーを作成する {#1-create-the-user}

```sql
CREATE USER "<sync-user>" PASSWORD '<sync-password>';
```

### 2. スキーマへのアクセス権限を付与する {#2-grant-schema-access-privileges}

以下の例では `public` スキーマを使用します。必要に応じて対象のスキーマに置き換えてください。

```sql
GRANT USAGE ON SCHEMA "public" TO "<sync-user>";
GRANT SELECT ON ALL TABLES IN SCHEMA "public" TO "<sync-user>";
ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT SELECT ON TABLES TO "<sync-user>";
```

### 3. レプリケーション権限を付与する {#3-grant-replication-privileges}

```sql
GRANT rds_replication TO "<sync-user>";
```

:::tip
Amazon RDS PostgreSQL では、レプリケーション権限の付与に `rds_replication` ロールを使用します。標準の PostgreSQL では、この権限の付与に `REPLICATION` 属性を使用します。
:::

各権限の内容は次のとおりです。

| 権限 | 用途 |
| --- | --- |
| `USAGE ON SCHEMA` | 指定したスキーマへのアクセスを許可します |
| `SELECT ON ALL TABLES` | スキーマ内の既存のすべてのテーブルの読み取りを許可します |
| `ALTER DEFAULT PRIVILEGES ... SELECT` | 今後追加されるテーブルに `SELECT` 権限を自動的に付与します |
| `rds_replication` | RDS で論理レプリケーションを実行するために必要なロールです |

---

## 手順 5　パブリケーションを設定する {#step-5-configure-the-publication}

<!-- Knowledge type: Procedure / Configuration parameters -->

デフォルトでは、パブリケーションを手動で作成する必要はありません。`publication_name` を指定しない場合、Doris は同期アカウントで `doris_pub_<job_id>` という名前のパブリケーションを作成し、ジョブの削除時にそのパブリケーションを削除します。そのため、同期アカウントにはパブリケーションの作成権限が必要です。

Streaming Job の作成時に `publication_name` を明示的に指定する場合は、同じ名前のパブリケーションを事前に作成してください。カスタムパブリケーションには、ジョブで同期するすべてのソーステーブルを含める必要があります。そのパブリケーションの管理と削除はユーザーが行います。以下は作成例です。

```sql
CREATE PUBLICATION doris_pub_custom
FOR TABLE public.orders, public.customers;
```

ジョブの作成時に `"publication_name" = "doris_pub_custom"` を指定します。名前に使用できるのは小文字、数字、アンダースコアのみです。先頭に数字は使用できません。長さは 63 文字以内です。

---

## よくある質問 {#faq}

<!-- Knowledge type: FAQ -->

**Q1　`SHOW rds.logical_replication;` が `on` を返した場合も、インスタンスを再起動する必要がありますか？**

いいえ。`on` は論理レプリケーションがすでに有効であることを示します。[手順 4「同期ユーザーを作成する」](#step-4-create-the-sync-user)に直接進めます。

**Q2　別の名前のパブリケーションを使用できますか？**

`publication_name` で任意の名前を指定できます。その名前のパブリケーションはジョブを作成する前に作成し、同期対象のすべてのテーブルを含めてください。

**Q3　`rds_replication` ロールは必須ですか？**

はい。セキュリティ上の理由から、RDS PostgreSQL では標準の PostgreSQL の `REPLICATION` 属性を使用できません。権限は `GRANT rds_replication` で付与してください。

**Q4　パブリケーションを手動で作成する必要がありますか？**

`publication_name` を省略すると、Doris がデフォルトのパブリケーションを自動で作成し、管理します。事前の作成が必要なのは、カスタムパブリケーションを使用する場合だけです。詳しくは[手順 5](#step-5-configure-the-publication)を参照してください。

---

## トラブルシューティング {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->

| 症状 | 考えられる原因 | 対処方法 |
| --- | --- | --- |
| `SHOW rds.logical_replication;` が引き続き `off` を返す | パラメータグループがインスタンスに関連付けられていないか、インスタンスが再起動されていない | インスタンスが新しいパラメータグループを使用していることを確認し、再起動します |
| ユーザーの作成時に権限エラーが発生する | 現在のアカウントに必要な権限がない | ユーザーの作成権限を持つ管理者アカウントを使用します |
| `GRANT rds_replication` を実行するとエラーになる | 現在のアカウントにこのロールを付与する権限がない | `rds_superuser` アカウントか、このロールを付与できる別のアカウントを使用します |
| デフォルトのパブリケーションを作成できない | 同期アカウントにパブリケーションの作成権限がない | 同期アカウントに必要な権限を付与するか、管理者にカスタムパブリケーションを事前に作成してもらい、`publication_name` を設定します |
| カスタムパブリケーションが存在しない | `publication_name` は設定されているが、同じ名前のパブリケーションが作成されていない | [手順 5](#step-5-configure-the-publication)に従ってパブリケーションを作成するか、`publication_name` を削除して Doris が管理するデフォルトのパブリケーションを使用します |
| パラメータの変更が反映されない | **すぐに適用** が選択されていないか、インスタンスが再起動されていない | [手順 3](#step-3-apply-the-parameter-group-and-restart)をやり直します |
