---
{
    "title": "クエリの終了とセッションの切断（KILL コマンドガイド）",
    "sidebar_label": "クエリの終了とセッションの切断",
    "language": "ja",
    "description": "KILL コマンドで実行中のクエリをキャンセルしたり、セッションを切断したりできます。対象のクエリは、クエリ ID、接続 ID、またはトレース ID で特定します。",
    "keywords": ["kill query", "クエリの終了", "クエリのキャンセル", "セッションの切断", "kill connection", "クエリ ID", "トレース ID", "processlist"]
}
---

<!-- Knowledge Type: Operation Guide -->

`KILL` コマンドは、実行中のクエリをキャンセルするか、指定したセッションを切断します。対象クエリの識別子（クエリ ID、接続 ID、またはトレース ID）を取得してから、対応する KILL 文を実行します。

## クエリの識別子を取得する {#obtain-query-identifiers}

<!-- Knowledge Type: Concept Definition -->

KILL コマンドは、次の三種類のクエリ識別子に対応しています。

| 識別子の種類 | 説明 | 取得方法 |
|---|---|---|
| クエリ ID | クエリごとにシステムが自動生成する一意の識別子 | `SHOW PROCESSLIST` または `information_schema.processlist` |
| 接続 ID | セッションの接続を一意に識別する識別子 | `SHOW PROCESSLIST` または `information_schema.processlist` |
| トレース ID | ユーザーが定義するクエリ識別子（2.1.11 / 3.0.7 以降でサポート） | 変数 `session_context` で設定 |

### PROCESSLIST で確認する {#view-through-processlist}

<!-- Knowledge Type: Operation Steps -->

`SHOW PROCESSLIST` は、現在のすべてのセッション接続と各接続で実行中のクエリを表示します。出力にはクエリ ID と接続 ID が含まれます。

```sql
SHOW PROCESSLIST;
```

出力例

```
+------------------+------+------+---------------------+---------------------+----------+------+---------+------+-------+----------------------------------+------------------+---------------+--------------+
| CurrentConnected | Id   | User | Host                | LoginTime           | Catalog  | Db   | Command | Time | State | QueryId                          | Info             | FE            | CloudCluster |
+------------------+------+------+---------------------+---------------------+----------+------+---------+------+-------+----------------------------------+------------------+---------------+--------------+
| No               |    2 | root | 172.20.32.136:54850 | 2025-05-11 10:41:52 | internal |      | Query   |    6 | OK    | 12ccf7f95c1c4d2c-b03fa9c652757c15| select sleep(20) | 172.20.32.152 | NULL         |
| Yes              |    3 | root | 172.20.32.136:54862 | 2025-05-11 10:41:55 | internal |      | Query   |    0 | OK    | b710ed990d4144ee-8b15bb53002b7710| show processlist | 172.20.32.152 | NULL         |
| No               |    1 | root | 172.20.32.136:47964 | 2025-05-11 10:41:54 | internal |      | Sleep   |   11 | EOF   | b60daa992bac4fe4-b29466aacce67d27|                  | 172.20.32.153 | NULL         |
+------------------+------+------+---------------------+---------------------+----------+------+---------+------+-------+----------------------------------+------------------+---------------+--------------+
```

主なフィールドの説明

- `CurrentConnected` が `Yes` の接続は、現在のセッションに対応します。
- `Id` は、接続を一意に識別する接続 ID です。
- `QueryId` は、直近に実行された SQL または現在実行中の SQL を一意に識別するクエリ ID です。

**デフォルトの動作**として、4.0.0 以降では `SHOW PROCESSLIST` がすべての FE ノード上のセッションを表示し、`FE` 列には各セッションが属する FE ノードが表示されます。現在接続している FE ノード上のセッションだけを表示するには、クエリを実行する前に次の変数を設定します。

```sql
SET fetch_all_fe_for_system_table = false;
SHOW PROCESSLIST;
```

4.0.0 より前のバージョンでは、`SHOW PROCESSLIST` はデフォルトで現在の FE ノード上のセッションのみを表示します。この動作を制御する変数は `show_all_fe_connection`（デフォルトは `false`）です。`information_schema.processlist` にも同じ変数が適用されます。

`information_schema` システムテーブルも使用できます。4.0.0 以降では、デフォルトですべての FE ノード上のセッションが表示されるため、追加の設定は不要です。

```sql
SELECT * FROM information_schema.processlist;
```

`information_schema.processlist` にも同じ変数が適用されます。セッション内ですでに `SET fetch_all_fe_for_system_table = false` を実行している場合、このテーブルも現在の FE ノード上のセッションのみを表示します。すべての FE ノード上のセッションを再び表示するには、先に `SET fetch_all_fe_for_system_table = true;` を実行してください。

### トレース ID でクエリを識別する {#identify-queries-by-trace-id}

<!-- Knowledge Type: Operation Steps -->

> この機能はバージョン 2.1.11 および 3.0.7 以降でサポートされています。

トレース ID は、あらかじめクエリに割り当てるカスタム識別子です。管理ツールでクエリを送信前に一意に識別できる ID を記録しておけば、送信後はトレース ID を指定していつでもそのクエリをキャンセルできます。

現在のセッションにトレース ID を設定するには、次のようにします。

```sql
SET session_context = "trace_id:your_trace_id";
```

- `your_trace_id` はカスタム文字列です。`;` は含められません。一意性を確保するため、UUID を推奨します。
- トレース ID はセッションレベルのパラメーターで、現在のセッションにのみ適用されます。設定後、このセッションで実行するすべてのクエリにこのトレース ID が関連付けられます。

セッション変数を変更せずに、単一のクエリ文にヒントを指定してトレース ID を設定することもできます。

```sql
SELECT /*+SET_VAR(session_context="trace_id:your_trace_id")*/ * FROM table ...;
```

## KILL 操作を実行する {#execute-the-kill-operation}

<!-- Knowledge Type: Operation Steps -->

**権限に関する注意事項**　一般ユーザーが終了できるのは、自分で送信したクエリだけです。ADMIN ユーザーは、どのユーザーのクエリでも終了できます。

### クエリを終了する {#kill-a-query}

`KILL QUERY` は、セッションを切断せずに指定した実行中のクエリをキャンセルします。

```sql
KILL QUERY "query_id" | "trace_id" | connection_id;
```

三つの形式の比較

| パラメーターの種類 | 例 | 適用範囲 |
|---|---|---|
| `"query_id"` | `KILL QUERY "d36417cc05ff41ab-9d3afe49be251055";` | すべての FE ノードを検索し、一致するクエリをキャンセルします |
| `"trace_id"` | `KILL QUERY "your_trace_id";` | すべての FE ノードを検索し、一致するクエリをキャンセルします |
| `connection_id` | `KILL QUERY 55;` | 現在接続している FE ノード上で、指定した接続で実行中のクエリのみをキャンセルします |

注意事項

- クエリ ID とトレース ID は引用符で囲む必要があります。接続 ID は 0 より大きい整数で指定し、引用符で囲んではいけません。
- 接続 ID を指定した `KILL QUERY` は、現在接続している FE ノードでのみ有効です。

### 接続を切断する {#kill-a-connection}

`KILL CONNECTION` は、指定したセッションを切断し、その接続で実行中のクエリもキャンセルします。

```sql
KILL [CONNECTION] connection_id;
```

`CONNECTION` キーワードは省略できます。次の二つの形式は同じ動作をします。

```sql
KILL CONNECTION 55;
KILL 55;
```

異なる FE ノード間では接続 ID が重複することがあります。この操作は、現在接続している FE ノードでのみ有効です。

## トレース ID によるクエリ管理のベストプラクティス {#best-practice-manage-queries-by-trace-id}

<!-- Knowledge Type: Best Practice -->

管理システムや業務プラットフォームでは、あらかじめクエリにトレース ID を付け、その ID で対象のクエリを正確に指定してキャンセルする方法を推奨します。手順は次のとおりです。

1. **クエリの送信前に**、一意のトレース ID（UUID を推奨）を生成し、クエリに関連付けます。
2. **クエリの実行中は**、システムがトレース ID を指定して、いつでも KILL リクエストを発行できます。

トレース ID を関連付ける方法は二つあります。

- クエリの実行前にセッション変数を設定します（単一の接続を使用する場合に適しています）。

    ```sql
    SET session_context = "trace_id:your_trace_id";
    SELECT * FROM table ...;
    ```

- クエリ文にヒントを埋め込みます（コネクションプールの接続を再利用する場合に適しています）。

    ```sql
    SELECT /*+SET_VAR(session_context="trace_id:your_trace_id")*/ * FROM table ...;
    ```

関連付けが済んだら、次のコマンドでいつでもクエリをキャンセルできます。

```sql
KILL QUERY "your_trace_id";
```
