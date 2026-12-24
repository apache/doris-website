---
{
    "title": "user",
    "language": "ja",
    "description": "現在のユーザーが参照できるアカウントと権限を確認できます。"
}
---

## 概要 {#overview}

4.2.0 以降、グローバルな `ADMIN_PRIV` または `GRANT_PRIV` 権限を持つユーザーは、すべてのアカウントを参照できます。それ以外のユーザーは、自分のアカウントのみ参照できます。ユーザー名が同じでも、ホストが異なれば別のアカウントとして扱われます。パスワードハッシュとパスワード履歴は、どのユーザーにも表示されません。

## データベース {#database}


`mysql`


## テーブル情報 {#table-information}

| 列名                                   | 型             | 説明 |
| -------------------------------------- | -------------- | --------------------------------------------------- |
| host                                   | character(255) | ユーザーの接続元として許可されているホスト。 |
| user                                   | char(32)       | ユーザー名。 |
| node_priv                              | char(1)        | ユーザーが Node 権限を持っているかどうか。 |
| admin_priv                             | char(1)        | ユーザーが Admin 権限を持っているかどうか。 |
| grant_priv                             | char(1)        | ユーザーが Grant 権限を持っているかどうか。 |
| select_priv                            | char(1)        | ユーザーが Select 権限を持っているかどうか。 |
| load_priv                              | char(1)        | ユーザーがデータロード権限を持っているかどうか。 |
| alter_priv                             | char(1)        | ユーザーが Alter 権限を持っているかどうか。 |
| create_priv                            | char(1)        | ユーザーが Create 権限を持っているかどうか。 |
| drop_priv                              | char(1)        | ユーザーが Drop 権限を持っているかどうか。 |
| usage_priv                             | char(1)        | ユーザーが Usage 権限を持っているかどうか。 |
| show_view_priv                         | char(1)        | ユーザーが Show View 権限を持っているかどうか。 |
| cluster_usage_priv                     | char(1)        | ユーザーがクラスターの使用権限を持っているかどうか。 |
| stage_usage_priv                       | char(1)        | ユーザーがステージの使用権限を持っているかどうか。 |
| ssl_type                               | char(9)        | 常に空です。MySQL との互換性のためだけに用意されています。 |
| ssl_cipher                             | varchar(65533) | 常に空です。MySQL との互換性のためだけに用意されています。 |
| x509_issuer                            | varchar(65533) | 常に空です。MySQL との互換性のためだけに用意されています。 |
| x509_subject                           | varchar(65533) | 常に空です。MySQL との互換性のためだけに用意されています。 |
| max_questions                          | bigint         | 常に 0 です。MySQL との互換性のためだけに用意されています。 |
| max_updates                            | bigint         | 常に 0 です。MySQL との互換性のためだけに用意されています。 |
| max_connections                        | bigint         | 常に 0 です。MySQL との互換性のためだけに用意されています。 |
| max_user_connections                   | bigint         | 許可される最大接続数。 |
| plugin                                 | char(64)       | 4.2.0 以降、パスワード認証を使用するアカウントでは空です。 |
| authentication_string                  | varchar(65533) | パスワード認証を使用するアカウントでは、常に `***` と表示されます（4.2.0 以降）。 |
| password_policy.expiration_seconds     | varchar(32)    | パスワードの有効期限。 |
| password_policy.password_creation_time | varchar(32)    | パスワードの作成日時。 |
| password_policy.history_num            | varchar(32)    | パスワード履歴に含まれるパスワードの数。 |
| password_policy.history_passwords      | varchar(65533) | 常に `***` と表示されます（4.2.0 以降）。 |
| password_policy.num_failed_login       | varchar(32)    | 許容される連続ログイン失敗回数。 |
| password_policy.password_lock_seconds  | varchar(32)    | ロックが発動してからのパスワードのロック期間。 |
| password_policy.failed_login_counter   | varchar(32)    | ログイン失敗回数。 |
| password_policy.lock_time              | varchar(32)    |                                                     |
