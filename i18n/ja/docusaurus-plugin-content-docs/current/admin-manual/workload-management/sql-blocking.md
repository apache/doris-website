---
{
    "title": "クエリのサーキットブレーカー（SQL Block Rule と Workload Policy の設定ガイド）",
    "sidebar_label": "クエリのサーキットブレーカー",
    "language": "ja",
    "description": "SQL Block Rule と Workload Policy を使ってテーブルのフルスキャンをブロックし、クエリのリソース消費を制限して、異常に大規模なクエリがクラスターを圧迫するのを防ぐ方法を説明します。",
    "keywords": ["クエリのサーキットブレーカー", "SQL Block Rule", "Workload Policy", "テーブルのフルスキャンの制限", "大規模クエリの管理", "クラスターの安定性"]
}
---

<!-- Knowledge type: concept + procedure -->

クエリのサーキットブレーカーは、長時間実行されるクエリやリソース消費の多いクエリから、クラスターの安定性を守る仕組みです。クエリがあらかじめ設定したリソースや実行時間の上限を超えると、サーキットブレーカーがそのクエリを自動的に終了します。これにより、単一のクエリがシステムリソースを使い果たしたり、他のワークロードを遅くしたりするのを防ぎます。

Doris には、クエリのライフサイクルの異なる段階で機能する二つの遮断方式があります。

| 比較項目 | SQL Block Rule（計画時の遮断） | Workload Policy（実行時の遮断） |
|---------|--------------------------|---------------------------|
| 適用段階 | クエリの計画段階で、実行前にブロック | クエリの実行段階で、実行中に遮断 |
| 判断基準 | 推定スキャン量、SQL パターンとの照合 | 実際の実行時間、メモリ使用量、スキャン量などのリアルタイムメトリクス |
| 精度 | コスト推定に基づくため、誤検知が起こる場合がある | リアルタイムの監視に基づくため、精度が高い |
| 用途 | 既知の危険な SQL パターンやテーブルのフルスキャンをブロック | 実行中に想定を超えたクエリを遮断 |
| 対応ステートメント | 任意のステートメント（DDL、DML） | select、insert into select、stream load、routine load |

## SQL Block Rule {#sql-block-rule}

<!-- Knowledge type: concept -->

SQL Block Rule は、特定のパターンに一致するステートメントを**計画段階**でブロックし、実行段階に進むのを防ぎます。通常は、テーブルのフルスキャンや危険な関数の呼び出しなど、リスクが既知の操作を防ぐために DBA が設定します。

### ルールのプロパティ {#rule-properties}

各ルールの動作と適用範囲は、次のプロパティで定義します。

| プロパティ | 説明 | 値 |
|------|------|------|
| `sql` | クエリ文と照合する正規表現 | Java の正規表現文字列 |
| `sqlHash` | クエリ文と照合するハッシュ値 | SQL のハッシュ値を表す文字列 |
| `cardinality` | スキャンノードごとの推定スキャン行数の上限 | 正の整数 |
| `partition_num` | スキャンを許可する最大パーティション数 | 正の整数 |
| `tablet_num` | スキャンを許可する最大タブレット数 | 正の整数 |
| `global` | ルールをグローバルに適用するかどうか | `"true"`（グローバルに適用）/ `"false"`（バインド先のユーザーにのみ適用） |
| `enable` | ルールを有効にするかどうか | `"true"` / `"false"` |

### ユースケースと例 {#use-cases-and-examples}

<!-- Knowledge type: procedure -->

#### シナリオ 1　スキャン行数の制限 {#scenario-1-limit-the-number-of-scanned-rows}

**問題**　`SELECT * FROM t` など、テーブルをフルスキャンする操作は、BE の IO と CPU のリソースを大量に消費します。

**対処方法**　単一のテーブルからスキャンできる行数に上限を設定します。しきい値を超えるクエリはブロックされます。

```sql
CREATE SQL_BLOCK_RULE rule_card 
PROPERTIES
(
    "cardinality" = "1000",
    "global" = "true",
    "enable" = "true"
);
```

いずれかのスキャンノードの推定スキャン行数が 1,000 行を超える場合、Doris は実行前にクエリを拒否します。

4.1.6 / 4.2.0 以降では、外部ファイルのスキャンノードで `LIMIT` が適用される場合、Doris は推定行数とそのノードの行数上限のうち、小さい方の値を使って判定します。たとえば、推定行数が 10,000 行で、スキャンノードに `LIMIT 100` が適用される場合、ルールは 100 行として判定し、クエリを許可します。行数制限が最終結果にのみ適用される場合、ルールは 10,000 行として判定し、クエリをブロックします。どのノードで行数制限が適用されるかは、`EXPLAIN` で確認できます。

#### シナリオ 2　スキャンするパーティション数の制限 {#scenario-2-limit-the-number-of-scanned-partitions}

**問題**　パーティションをスキャンしすぎると、BE の CPU 使用量が大幅に増えます。外部テーブルに対するクエリでは、ネットワーク通信やメタデータ取得のオーバーヘッドも増えます。通常は、パーティションのフィルター条件の指定漏れや記述ミスが原因です。

**対処方法**　単一のクエリでスキャンできるパーティション数の上限を設定します。

```sql
CREATE SQL_BLOCK_RULE rule_part_num 
PROPERTIES
(
    "partition_num" = "30",
    "global" = "true",
    "enable" = "true"
);
```

単一のテーブルのスキャンで 30 個を超えるパーティションを読み取る場合、クエリは拒否されます。

#### シナリオ 3　スキャンするタブレット数の制限 {#scenario-3-limit-the-number-of-scanned-tablets}

**問題**　タブレットをスキャンしすぎた場合も、BE の CPU 使用量が大幅に増えます。

**対処方法**　単一のクエリでスキャンできるタブレット数の上限を設定します。

```sql
CREATE SQL_BLOCK_RULE rule_tablet_num 
PROPERTIES
(
    "tablet_num" = "200",
    "global" = "true",
    "enable" = "true"
);
```

単一のテーブルのスキャンで 200 個を超えるタブレットを読み取る場合、クエリは拒否されます。

#### シナリオ 4　特定の SQL パターンのブロック {#scenario-4-block-specific-sql-patterns}

**問題**　特定の関数を呼び出したり、危険な操作を実行したりするクエリパターンでは、計算が過度に複雑になったり、実行計画の作成に時間がかかったりする場合があります。

**対処方法**　正規表現で照合し、一致するクエリをブロックします。

**例 1　特定の関数の使用をブロックする**

次のルールは、`abs` 関数を含むすべてのクエリをブロックします。

```sql
CREATE SQL_BLOCK_RULE rule_abs
PROPERTIES(
    "sql"="(?i)abs\\s*\\(.+\\)",
    "global"="true",
    "enable"="true"
);
```

正規表現の各部分は、次のように機能します。

- `(?i)` は大文字と小文字を区別せずに照合します。
- `abs` は対象の関数名です。
- `\\s*` は関数名と開き括弧の間に任意の空白文字を許容します。
- `\\(.+\\)` は関数の引数部分と照合します。

**例 2　危険な操作をブロックする**

同様に、正規表現で `set global` をブロックして意図しない変数の変更を防いだり、`truncate table` をブロックして意図しないデータの削除を防いだりできます。

> 正規表現は Java の仕様に従います。詳細は [Pattern のドキュメント](https://docs.oracle.com/javase/8/docs/api/java/util/regex/Pattern.html) を参照してください。

#### シナリオ 5　特定のユーザーに対するルールの設定 {#scenario-5-set-rules-for-specific-users}

**問題**　デフォルトでは、ルールはグローバルに適用されます。特定のユーザーにだけ制限を適用したい場合もあります。

**対処方法**　グローバルに適用しないルールを作成し、対象ユーザーにバインドします。

1. ルールを作成するときに、`global` を `"false"` に設定します。

    ```sql
    CREATE SQL_BLOCK_RULE rule_001
    PROPERTIES (
        "sql"="select \\* from t",
        "global" = "false",
        "enable" = "true"
    );
    ```

2. ルールを対象ユーザーにバインドします。

    ```sql
    SET PROPERTY FOR 'root' 'SQL_block_rules' = 'rule_001';
    ```

3. ルールが適用されていることを確認します。

    ```sql
    MySQL root@127.0.0.1:test> select * from t;
    (1105, 'errCode = 2, detailMessage = errCode = 2, detailMessage = SQL match regex SQL block rule: rule_001')
    ```

**複数のルールの管理**

- ユーザーに複数のルールをバインドするには、ルールリスト内のすべてのルール名をカンマで区切ります。たとえば、`'rule_001,rule_002'` と指定します。
- ユーザーからすべてのルールを解除するには、ルールリストを空文字列に設定します。たとえば、`SET PROPERTY FOR 'root' 'SQL_block_rules' = '';` を実行します。

### 注意事項 {#notes}

- Doris は計画段階で、**スキャンする行数、パーティション数、タブレット数の推定値**をチェックします。推定値が過大な場合、実際のスキャン量がしきい値を下回るクエリでもブロックされることがあります。
- **パフォーマンスへの影響**　正規表現による照合は計算負荷の高い処理です。正規表現を使うルールが多すぎたり複雑すぎたりすると、FE の CPU に大きな負荷がかかるため、追加する際は注意してください。
- **ルールの一時的な無効化**　ルールの `"enable"` プロパティを `"false"` に変更すると、ルールを削除せずに一時的に無効化できます。

## Workload Policy {#workload-policy}

<!-- Knowledge type: concept -->

Workload Policy は、クエリの**実行中**にリアルタイムメトリクスを監視し、想定を超えたクエリに対して遮断や変数の調整などのアクションを実行します。SQL Block Rule が計画時の静的な推定に基づくのに対し、Workload Policy は実際の実行時データに基づいて判断するため、より高い精度でクエリを判定できます。

Workload Policy は Doris 2.1 以降でサポートされています。ワークロードの種類ごとの対応状況は次のとおりです。

| ワークロードの種類 | 対応状況 |
|---------|---------|
| select | 対応 |
| insert into select | 対応 |
| insert into values | 非対応 |
| stream load | 対応 |
| routine load | 対応 |
| backup | 非対応 |
| compaction | 非対応 |

### 作成と設定 {#creation-and-configuration}

<!-- Knowledge type: procedure -->

ポリシーを作成するには、`CREATE WORKLOAD POLICY` コマンドを使用します。作成には `admin_priv` 権限が必要です。

**基本構文**

```sql
CREATE WORKLOAD POLICY <policy_name>
CONDITIONS(<condition_expr>)
ACTIONS(<action_expr>) 
PROPERTIES('<key>'='<value>');
```

次の例では、実行時間が 1000 ms を超えるクエリをキャンセルするポリシーを作成します。

```sql
CREATE WORKLOAD POLICY test_cancel_policy
CONDITIONS(query_time > 1000)
ACTIONS(cancel_query) 
PROPERTIES('enabled'='true'); 
```

#### 発動条件 {#trigger-conditions}

ポリシーを発動する条件を指定します。複数の条件はカンマ（`,`）で区切ります。カンマで区切った条件は AND で結合されます。

| 条件 | 説明 |
|-----------|------|
| `username` | クエリに含まれるユーザー名です。Doris 4.1.3 以降では、`query_time`、`be_scan_rows`、`be_scan_bytes`、`query_be_memory_bytes` などの BE 側の実行時メトリクスと組み合わせて `cancel_query` を実行できます。この条件で使えるのは等価演算子（`=`）のみで、ユーザー名は空にできません。 |
| `be_scan_rows` | SQL 文が単一の BE プロセス内でスキャンした行数です。並行実行時は累積値になります。 |
| `be_scan_bytes` | SQL 文が単一の BE プロセス内でスキャンしたバイト数です。並行実行時は累積値になります（単位はバイト）。 |
| `query_time` | SQL 文の単一の BE プロセスでの実行時間です（単位はミリ秒）。 |
| `query_be_memory_bytes` | SQL 文が単一の BE プロセス内で使用したメモリ量です。並行実行時は累積値になります（単位はバイト）。 |
| `be_scan_bytes_from_remote_storage` | 4.1.3 以降でサポートされています。クエリが単一の BE 上でリモートストレージからスキャンした累積バイト数です。リモートストレージからの大規模なスキャンを制限するには、しきい値に非負の整数を指定します。 |

#### アクション {#actions}

条件が満たされたときの処理をアクションで指定します。現在、ポリシーに定義できるアクションは一つだけです。

| アクション | 説明 |
|--------|------|
| `cancel_query` | クエリをキャンセルする |

#### ポリシーのプロパティ {#policy-properties}

| プロパティ | 説明 | デフォルト値 |
|----------|------|--------|
| `enabled` | ポリシーを有効にするかどうかを指定します。値は `true` または `false` です。 | `true` |
| `priority` | 優先度です。範囲は 0 から 100 までで、値が大きいほど優先度が高くなります。複数のポリシーが一致する場合、最も優先度が高いポリシー一つだけが適用されます。 | `0` |
| `workload_group` | バインド先の Workload Group の名前です。指定すると、その Workload Group 内のクエリにのみポリシーが適用されます。空の場合は、すべてのクエリに適用されます。 | 空（グローバルに適用） |

#### Workload Group へのバインド {#binding-to-a-workload-group}

ポリシーの適用先を特定の Workload Group に限定するには、`workload_group` プロパティでバインドします。

```sql
CREATE WORKLOAD POLICY test_cancel_big_query
CONDITIONS(query_time > 1000)
ACTIONS(cancel_query) 
PROPERTIES('workload_group'='normal');
```

:::caution クラウドモードでは完全修飾形式が必要
上記の `'workload_group'='normal'` という形式は、**非クラウドモード（ストレージとコンピュートが一体の構成）**でのみ有効です。**クラウドモード（ストレージとコンピュートが分離した構成）では、完全修飾形式 `<compute_group>.<workload_group>` が必要です**。たとえば、`'workload_group'='compute_group_a.normal'` と指定します。完全修飾形式を使わない場合、ステートメントは失敗し、`workload_group must be '<compute_group>.<workload_group>' in cloud mode` というエラーが返されます。詳細は [CREATE WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY) を参照してください。
:::

### 例 {#examples}

<!-- Knowledge type: procedure -->

#### 例 1　長時間実行されるクエリの遮断 {#example-1-break-long-running-queries}

次の監査ログでは、ある SQL 文の実行に通常 4.5 秒かかることがわかります。

```sql
MySQL [hits]> SELECT REGEXP_REPLACE(Referer, '^https?://(?:www\\.)?([^/]+)/.*$', '\\1') AS k, AVG(length(Referer)) AS l, COUNT(*) AS c, MIN(Referer) FROM hits WHERE Referer <> '' GROUP BY k HAVING COUNT(*) > 100000 ORDER BY l DESC LIMIT 25;
+-----------------------------------------------------------------------+------------------+----------+---------------------------------------------------------------------------------------------------------------------+
| k                                                                     | l                | c        | min(Referer)                                                                                                        |
+-----------------------------------------------------------------------+------------------+----------+---------------------------------------------------------------------------------------------------------------------+
| 1                                                                     | 85.4611926713085 | 67259319 | http://%26ad%3D1%25EA%25D0%26utm_source=web&cd=19590&input_onlist/би-2 место будущей кондицин                       |
| http:%2F%2Fwwww.regnancies/search&evL8gE&where=all&filmId=bEmYZc_WTDE |               69 |   207347 | http:%2F%2Fwwww.regnancies/search&evL8gE&where=all&filmId=bEmYZc_WTDE                                               |
| http://новострашная                                                   |               31 |   740277 | http://новострашная                                                                                                 |
| http://loveche.html?ctid                                              |               24 |   144901 | http://loveche.html?ctid                                                                                            |
| http://rukodeliveresult                                               |               23 |   226135 | http://rukodeliveresult                                                                                             |
| http://holodilnik.ru                                                  |               20 |   133893 | http://holodilnik.ru                                                                                                |
| http://smeshariki.ru                                                  |               20 |   210736 | http://smeshariki.ru                                                                                                |
| http:%2F%2Fviewtopic                                                  |               20 |   391115 | http:%2F%2Fviewtopic                                                                                                |
| http:%2F%2Fwwww.ukr                                                   |               19 |   655178 | http:%2F%2Fwwww.ukr                                                                                                 |
| http:%2F%2FviewType                                                   |               19 |   148907 | http:%2F%2FviewType                                                                                                 |
| http://state=2008                                                     |               17 |   139630 | http://state=2008                                                                                                   |
+-----------------------------------------------------------------------+------------------+----------+---------------------------------------------------------------------------------------------------------------------+
11 rows in set (4.50 sec)
```

実行時間が 3 秒を超えるクエリをすべてキャンセルするポリシーを作成します。

```sql
CREATE WORKLOAD POLICY test_cancel_3s_query
CONDITIONS(query_time > 3000)
ACTIONS(cancel_query); 
```

同じ SQL を再実行すると、クエリは遮断されます。

```sql
MySQL [hits]> SELECT REGEXP_REPLACE(Referer, '^https?://(?:www\\.)?([^/]+)/.*$', '\\1') AS k, AVG(length(Referer)) AS l, COUNT(*) AS c, MIN(Referer) FROM hits WHERE Referer <> '' GROUP BY k HAVING COUNT(*) > 100000 ORDER BY l DESC LIMIT 25;
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[CANCELLED]query cancelled by workload policy,id:12345
```

#### 例 2　特定のユーザーの大規模クエリを実行中に遮断する {#example-2-break-runtime-large-queries-for-a-specific-user}

Doris 4.1.3 以降では、`username` を BE 側の実行時メトリクスと組み合わせて、特定のユーザーのクエリだけをキャンセルできます。次のポリシーは、`test_user` が発行したクエリの単一の BE 上での実行時間が 3000 ms を超えると、そのクエリをキャンセルします。

```sql
CREATE WORKLOAD POLICY cancel_user_long_query
CONDITIONS(username='test_user', query_time > 3000)
ACTIONS(cancel_query);
```

`username` を `be_scan_rows`、`be_scan_bytes`、`be_scan_bytes_from_remote_storage`、`query_be_memory_bytes` のいずれかと組み合わせると、特定のユーザーのスキャン量や BE のメモリ使用量を制限できます。[Workload Policy の例](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY.md#examples) を参照してください。

### 注意事項 {#notes-1}
- **非同期実行による遅延**　非同期スレッドが 500 ms ごとにポリシーをチェックするため、ポリシーの適用には多少の遅延が生じます。実行時間が非常に短いクエリは、チェックが行われる前に完了し、ポリシーが適用されない場合があります。
- **優先度の仕組み**　クエリが複数のポリシーに一致する場合、最も優先度が高いポリシー（`priority` の値が最大のもの）が一つだけ適用されます。
- **変更の制約**　現在、既存のポリシーのアクションや条件を直接変更することはできません。変更するには、ポリシーを削除して作成し直してください。
