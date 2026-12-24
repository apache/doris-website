---
{
    "title": "監査ログ",
    "language": "ja",
    "description": "Doris はデータベース操作の監査機能を備えており、ユーザーのログイン、クエリ、"
}
---

Doris はデータベース操作の監査機能を備えており、ユーザーのログイン、クエリ、データベースへの変更操作を記録できます。Doris の監査ログは、組み込みのシステムテーブルに直接クエリを実行するか、Doris の監査ログファイルを開いて確認できます。

## 監査ログの有効化 {#enabling-audit-logs}

Doris にはバージョン 2.1.0 から監査ログプラグインが組み込まれており、別途インストールする必要はありません。グローバル変数 `enable_audit_plugin` は、監査ログを `__internal_schema.audit_log` に書き込むかどうかを制御します。デフォルト値は Doris のバージョンによって異なります。

| Doris のバージョン | `enable_audit_plugin` のデフォルト値 |
| --- | --- |
| 2.1.x、3.0.x、3.1.0、3.1.1 | `false`（無効） |
| 3.1.2 以降の 3.1.x リリース | `true`（有効） |
| 4.0.0 以降のリリース | `true`（有効） |

監査ログプラグインは、3.1.2 以降の 3.1.x リリースでデフォルトで有効です。4.0.0 以降のリリースでもデフォルトで有効です。これらのバージョンでは、`enable_audit_plugin` のデフォルト値は `true` です。

クラスターで現在の値を確認するには、次のコマンドを実行します。

```sql
SHOW GLOBAL VARIABLES LIKE 'enable_audit_plugin';
```

`false` の場合は、次のコマンドでいつでも有効にできます。

```sql
SET GLOBAL enable_audit_plugin = true;
```

有効にすると、Doris はそれ以降の監査ログを `__internal_schema.audit_log` に書き込みます。

Doris のバージョンが 4.2.0 より前の場合、または `query_audit_always_on` が無効の場合は、次のコマンドで監査ログテーブルへの書き込みを無効にできます。

```sql
SET GLOBAL enable_audit_plugin = false;
```

プラグインを無効にすると、`__internal_schema.audit_log` への新規書き込みが停止し、既存のレコードは保持されます。以下で説明する `fe.audit.log` ファイルは、この変数の制御対象外です。

### クエリ監査の常時有効化 {#keeping-query-auditing-enabled}

Doris 4.2.0 以降で MySQL のクエリ監査を常時有効にするには、`query_audit_always_on = true` を各 FE の `fe.conf` に設定し、各 FE を再起動します。この設定のデフォルト値は `false` です。有効にすると、実行時にクエリ監査を無効にできなくなります。

## 監査ログテーブルの参照 {#viewing-the-audit-log-table}

:::caution 注意

バージョン 2.1.8 より前では、システムをアップグレードすると監査ログテーブルのフィールドが増える場合があります。アップグレード後は、`audit_log` テーブルに対して `ALTER TABLE` コマンドを実行し、監査ログテーブルのフィールドに合わせて不足しているフィールドを追加する必要があります。

:::

Doris バージョン 2.1 以降では、監査ログ機能を有効にすると、ユーザーの操作を [`audit_log`](../admin-manual/system-tables/internal_schema/audit_log) テーブルに記録できます。このテーブルは `__internal_schema` データベースにあります。

監査ログテーブルは動的パーティションテーブルです。デフォルトでは日単位でパーティションを作成し、直近 30 日分のデータを保持します。動的パーティションの保持期間を調整するには、`dynamic_partition.start` プロパティを `ALTER TABLE` ステートメントで変更します。

## 監査ログファイル {#audit-log-files}

`fe.conf` の `LOG_DIR` は、FE ログの保存先を指定します。この FE ノードで実行されたすべてのデータベース操作は、`${LOG_DIR}/fe.audit.log` に記録されます。クラスター内のすべての操作を確認するには、各 FE ノードの監査ログを確認する必要があります。

## 監査ログの形式 {#audit-log-format}

バージョン 3.0.7 より前では、ステートメント内の `\n`、`\t`、`\r` は、それぞれ `\\n`、`\\t`、`\\r` に置き換えられていました。置き換え後のステートメントは、`fe.audit.log` ファイルと `audit_log` テーブルに保存されていました。

バージョン 3.0.7 以降では、`fe.audit.log` ファイルへの記録時に、ステートメント内の `\n` だけが `\\n` に置き換えられます。`audit_log` テーブルには、ステートメントが元の形式のまま保存されます。

## 監査ログの設定 {#audit-log-configuration}

**グローバル変数**

監査ログの変数は `set [global] <var_name> = <var_value>` で変更できます。

| 変数 | デフォルト値 | 説明 |
| --- | --- | --- |
| `audit_plugin_max_batch_interval_sec` | 60 秒 | 監査ログテーブルへの書き込み間隔の上限。 |
| `audit_plugin_max_batch_bytes` | 50MB | 監査ログテーブルにバッチごとに書き込むデータ量の上限。 |
| `audit_plugin_max_sql_length` | 4096 | 監査ログテーブルに記録する SQL ステートメントの最大長。 |
| `audit_plugin_load_timeout` | 600 秒 | 監査ログのインポートジョブのデフォルトタイムアウト。 |
| `audit_plugin_max_insert_stmt_length` | Int.MAX | `INSERT` ステートメントの長さの上限。この値が `audit_plugin_max_sql_length` より大きい場合は、`audit_plugin_max_sql_length` の値が使われます。このパラメーターは 3.0.6 以降でサポートされています。 |

長すぎる `INSERT INTO VALUES` ステートメントが頻繁に送信されると、監査ログが肥大化することがあります。そのため、Doris は `audit_plugin_max_insert_stmt_length` をバージョン 3.0.6 で追加し、`INSERT` ステートメントを監査ログに記録する際の長さを個別に制限できるようにしました。これにより、監査ログの肥大化を防ぎながら、SQL ステートメントを漏れなく監査できます。

**FE の設定項目**

FE の設定項目は、`fe.conf` ディレクトリを編集して変更できます。

| 設定項目 | 説明 |
| --- | --- |
| `skip_audit_user_list` | 特定のユーザーの操作を監査ログの記録対象から除外するには、この設定を変更します（バージョン 3.0.01 以降でサポート）。たとえば、`user1` と `user2` を監査ログの記録対象から除外するには、`skip_audit_user_list=user1,user2` と設定します。 |
