---
{
    "title": "Changelog（変更ログ）",
    "language": "ja",
    "description": "Doris の Changelog は、行レベルの挿入、更新、削除を記録します。テーブルプロパティ、TTL による保持、自動クリーンアップ、サポート対象のテーブルモデル、トラブルシューティングについて説明します。",
    "keywords": [
        "Changelog",
        "Doris の Changelog",
        "行レベルの変更ログ",
        "changelog.enable",
        "changelog.need_historical_value",
        "changelog.ttl_seconds",
        "Changelog の TTL",
        "変更前イメージ",
        "履歴値",
        "コミット TSO",
        "__DORIS_CHANGELOG_OP__",
        "__DORIS_COMMIT_TSO_COL__",
        "changelog() テーブル関数",
        "Merge-on-Write の変更レコード",
        "Duplicate Key の変更レコード",
        "軽量スキーマ変更",
        "enable_mow_light_delete",
        "enable_feature_changelog",
        "変更データキャプチャ",
        "Doris CDC",
        "マテリアライズドビューの増分メンテナンス",
        "IVM",
        "Not allowed to perform current operation on Table With changelog",
        "Only duplicate and mow table model support changelog"
    ]
}
---

<!-- Knowledge type: Feature description + Parameter reference -->
<!-- Use cases: Enabling row-level change recording on a table / Checking whether a table model is supported / Inspecting change records -->

Changelog は、Doris の内部テーブルの行レベルの変更ログです。有効にすると、書き込みによって発生した行単位の変更（挿入、更新、削除）がすべて、変更前後の値とコミットタイムスタンプとともに永続化されます。[Table Stream](table-stream)、[Incremental Query](incremental-query)、[Incremental View Maintenance (IVM)](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view) のデータソースとなります。[Flink Doris Connector](../../connection-integration/data-integration/flink-doris-connector/incremental-read) を介して Flink からも読み取れます（コネクターのバージョン 26.4.0 以降）。

変更レコードはデフォルトで一日間保持されます。想定される最大の読み取り遅延をカバーできるように `changelog.ttl_seconds` を設定してください。変更レコードが期限切れになっても、ベーステーブルのデータは削除されません。

Changelog は、クラスター間レプリケーション（CCR）で使われる binlog とは独立した機能です。専用の `changelog.*` プロパティと有効化設定があり、同じテーブルで両方を有効にすることはできません。[CCR binlog](#ccr-binlog) を参照してください。

:::caution 試験的機能
この試験的機能はバージョン 5.0.0 以降で利用できます。FE の設定で `enable_feature_changelog = true` を指定する必要があります。
:::

:::info row binlog からの名称変更
以前の開発ビルドでは、この機能を「row binlog」と呼び、`"binlog.enable" = "true"` と `"binlog.format" = "ROW"` で有効にしていました。初回リリース前に Changelog に改名されました。これらのビルドでその方法を使って作成したテーブルは使用できなくなりました。対象のテーブルを削除し、`"changelog.enable" = "true"` を指定して作成し直してください。
:::

## 前提条件 {#prerequisites}

<!-- Knowledge type: Environment requirements -->

- Doris 5.0.0 以降。
- FE で `enable_feature_changelog = true` を `fe.conf` に設定します。静的な設定のため、FE の再起動が必要です。この設定は、Changelog を有効にしたテーブル、コミットタイムスタンプ（TSO）の割り当て、Table Stream による読み取りを制御します。`enable_feature_binlog` は CCR binlog 専用で、Changelog には不要です。
- 自動クリーンアップを使うには、各 BE でも `enable_feature_changelog = true` を `be.conf` に設定します。静的な設定のため、各 BE の再起動が必要です。
- Duplicate Key テーブル、またはクラスターキーのない Unique Key Merge-on-Write（MoW）テーブル。[Supported scope and limitations](#supported-scope-and-limitations) を参照してください。
- Changelog を有効にできるのはテーブル作成時に限られます。テーブルを作成する前に必要性を検討してください。

## 基本概念 {#basic-concepts}

<!-- Knowledge type: Concept description -->

| 概念 | 説明 |
|---|---|
| 変更レコード | ベーステーブルでトランザクションがコミットされるたびに、変更された各行について一件のレコードが生成されます。操作の種類（挿入 / 更新 / 削除）と変更後の値が記録され、設定に応じて変更前の値（変更前イメージ）も記録されます |
| コミットタイムスタンプ（TSO） | 書き込みトランザクションのコミット時に FE から取得する、システム全体で単調増加するタイムスタンプです。物理時刻部分（ミリ秒）と論理カウンターで構成されます。同一トランザクション内の変更にはすべて同じ TSO が割り当てられます。Table Stream のオフセットと `@incr` の時間ウィンドウは、どちらも TSO で表します |
| LSN | トランザクション内の変更レコードのシーケンス番号です。TSO と組み合わせて、変更レコードの順序を決定します |

## Changelog の有効化 {#enabling-changelog}

<!-- Knowledge type: Operational steps + Configuration parameters -->

Changelog を有効にできるのは、`CREATE TABLE` でテーブルプロパティを設定するときだけです。有効化すると、その後は無効にできません。

```sql
CREATE TABLE orders (
    order_id BIGINT,
    status   VARCHAR(16),
    amount   DECIMAL(10, 2)
)
UNIQUE KEY(order_id)
DISTRIBUTED BY HASH(order_id) BUCKETS 8
PROPERTIES (
    "enable_unique_key_merge_on_write" = "true",
    "changelog.enable" = "true",
    "changelog.need_historical_value" = "true",
    "changelog.ttl_seconds" = "86400"
);
```

`binlog.*` プロパティ（`binlog.enable`、`binlog.ttl_seconds` など）は CCR binlog 専用です。[CCR binlog](#ccr-binlog) を参照してください。

### プロパティ {#properties}

| プロパティ | 設定値 | デフォルト | 作成後に変更可能 | 説明 |
|---|---|---|---|---|
| `changelog.enable` | `true` / `false` | `false` | いいえ | Changelog を有効にするかどうか。`CREATE TABLE` でのみ設定できます。データベースのデフォルト設定から継承することもできます。[Database default](#database-default) を参照してください |
| `changelog.need_historical_value` | `true` / `false` | `false` | いいえ | 変更前の値（変更前イメージ）を記録するかどうか。Changelog の有効化が必要です。`true` に設定できるのは Unique Key MoW テーブルだけです。`min_delta` / `detail` の Table Stream、`MIN_DELTA` の増分クエリ、更新や削除を扱う IVM に必要です |
| `changelog.ttl_seconds` | 正の整数（秒） | `86400`（一日） | はい | 変更レコードの保持期間。Changelog の有効化が必要です。期限切れのレコードは増分読み取りから除外され、バックグラウンドのコンパクションでストレージ領域が回収されます。`0` や負の値は指定できません。[Retention and cleanup](#retention-and-cleanup) を参照してください |

### 変更不可のプロパティを変更した場合 {#changing-immutable-properties}

`changelog.enable` と `changelog.need_historical_value` は、既存のテーブルでは変更できません。このため、既存のテーブルで Changelog を有効にすることも、すでに有効な Changelog を無効にすることもできません。このような変更は直ちにエラーになります。

```sql
ALTER TABLE orders SET ("changelog.enable" = "false");
-- ERROR: not support change changelog.enable from true to false

ALTER TABLE orders SET ("changelog.need_historical_value" = "false");
-- ERROR: not support change changelog.need_historical_value from true to false

ALTER TABLE t_without_changelog SET ("changelog.enable" = "true");
-- ERROR: not support change changelog.enable from false to true
```

Changelog が無効な既存のテーブルで Changelog を使うには、Changelog を有効にした新しいテーブルを作成し、データをロードしてから、[`ALTER TABLE ... REPLACE WITH TABLE`](../../sql-manual/sql-statements/table-and-view/table/ALTER-TABLE-REPLACE) で二つのテーブルをアトミックに入れ替えます。

### プロパティの確認 {#viewing-the-properties}

`SHOW CREATE TABLE` には、Changelog を有効にしたテーブルの `changelog.*` プロパティが表示されます。

```sql
SHOW CREATE TABLE orders\G
```

```text
...
"changelog.enable" = "true",
"changelog.ttl_seconds" = "86400",
"changelog.need_historical_value" = "true",
...
```

### データベースのデフォルト設定 {#database-default}

データベースでは、その中に作成されるテーブルで Changelog をデフォルトで有効にできます。

```sql
CREATE DATABASE changelog_db PROPERTIES ("changelog.enable" = "true");
```

以降、`changelog_db` に作成するテーブルでは、`"changelog.enable" = "false"` を指定しない限り Changelog が有効になります。また、テーブル側で個別に指定しない限り、データベースの `changelog.ttl_seconds` と `changelog.need_historical_value` が使われます。このようなデータベース内で Aggregate Key など Changelog をサポートしないモデルのテーブルを作成する場合は、`"changelog.enable" = "false"` を指定する必要があります。`ALTER DATABASE ... SET PROPERTIES` によるデフォルト設定の変更は、その後に作成されるテーブルにのみ適用されます。

デフォルトで Changelog が有効なデータベースで、Changelog が無効なテーブルに対して `SHOW CREATE TABLE` を実行すると、`"changelog.enable" = "false"` が出力されます。このため、`CREATE TABLE ... LIKE` で作成したテーブルや、出力をコピーしたステートメントで作成したテーブルでも、Changelog は無効になります。

## サポート範囲と制限 {#supported-scope-and-limitations}

<!-- Knowledge type: Support matrix -->
<!-- Use cases: Checking table model / column type support before creating the table -->

### テーブルモデル {#table-models}

| テーブルモデル | 対応 | 備考 |
|---|---|---|
| Duplicate Key | はい | 挿入された行のみ記録します。`changelog.need_historical_value = true` を設定すると `Duplicate table model don't support record historical value` エラーになります |
| Unique Key, Merge-on-Write | はい | 挿入、更新、削除を記録します。変更前イメージの記録も有効にできます。**クラスターキーを持つテーブルはサポート対象外です**。該当する場合は `Unique merge-on-write tables with cluster keys do not support changelog` エラーになります |
| Unique Key, Merge-on-Read | いいえ | `Only duplicate and mow table model support changelog` エラーになります |
| Aggregate Key | いいえ | 上記と同じです |

### 列の型 {#column-types}

| 制限対象 | 備考 |
|---|---|
| 自動インクリメント列 | サポート対象外です。`CREATE TABLE` と `ADD COLUMN` のどちらで指定してもエラーになります |

VARIANT 列はサポートされます。ただし、VARIANT 列を持つテーブルの Changelog を読み取るステートメントでは、VARIANT のサブパスに対する `SEARCH` や `MATCH` は使用できません。同じステートメント内の別のテーブルにもこの制限が適用されます。

### デプロイモード {#deployment-modes}

Changelog は、ストレージとコンピュートの統合モードと分離モードの両方で有効にできます。

### 書き込み方法 {#write-methods}

すべての書き込み方法（`INSERT`、`UPDATE`、`DELETE`、Stream Load、Broker Load、Routine Load、Flink / Spark のコネクターなど）による変更が記録されます。部分列更新と柔軟な部分列更新も対象です。

### 一時テーブル {#temporary-tables}

一時テーブルでは Changelog を使用できません。一時テーブルで `"changelog.enable" = "true"` を指定すると `Cannot create temporary table with changelog enable` エラーになります。データベースの Changelog のデフォルト設定も、一時テーブルには適用されません。

### CCR binlog {#ccr-binlog}

Changelog と、クラスター間レプリケーション（CCR）で使う binlog は併用できません。

- 同一テーブルで `"binlog.enable" = "true"` と `"changelog.enable" = "true"` の両方を設定することはできません。また、Changelog を有効にしたテーブルの `binlog.*` プロパティは変更できません。
- CCR binlog を有効にしたデータベースに、Changelog を有効にしたテーブルを作成したり、復旧したりすることはできません。また、Changelog を有効にしたテーブルがあるデータベースでは、CCR binlog を有効にできません。
- 同一データベースで両方を有効にすることはできません。

Changelog を有効にしたテーブルは、バックアップと復元にも対応していません。

## 変更レコードのモデル {#change-record-model}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Understanding which change records each write operation produces -->

### 操作の種類と非表示列 {#operation-types-and-hidden-columns}

各変更レコードには、ベーステーブルのすべての表示列（変更後の値）と、次の非表示列が含まれます。

| 非表示列 | 型 | 説明 |
|---|---|---|
| `__DORIS_CHANGELOG_OP__` | BIGINT | 操作の種類。`changelog()` テーブル関数が返す未加工のレコードでは、`0` が挿入、`1` が更新、`2` が削除です。`@incr` による増分クエリでは更新が二行に分かれ、`0` が挿入、`1` が削除、`2` が更新前、`3` が更新後です |
| `__DORIS_CHANGELOG_TSO__` | BIGINT | コミットタイムスタンプ |
| `__DORIS_CHANGELOG_LSN__` | BIGINT | トランザクション内のシーケンス番号 |
| `__DORIS_CHANGELOG_BEFORE_<column>__` | 元の列と同じ | 変更前の値。キー以外の列ごとに一つあり、`changelog.need_historical_value = true` の場合にのみ含まれます |

ベーステーブル自体には、各行への最後の書き込みのコミットタイムスタンプを保持する非表示列 `__DORIS_COMMIT_TSO_COL__` が追加されます。`SET show_hidden_columns = true` の実行後は、この列を直接クエリできます。

```sql
SET show_hidden_columns = true;
SELECT order_id, status, __DORIS_COMMIT_TSO_COL__ FROM orders;
```

### Duplicate Key テーブル {#duplicate-key-tables}

Duplicate Key テーブルで記録される操作は挿入だけです。どの書き込みでも各行が挿入レコードとして記録され、同じキーを持つ行がマージされることはありません。

Duplicate Key テーブルで `DELETE FROM ... WHERE ...` を実行すると、削除述語によって行に削除の印が付けられます。この操作では**変更レコードは生成されません**。Table Stream や `@incr` を使う下流のコンシューマーは、このような削除を検知できません。削除を下流に伝える必要がある場合は、Unique Key MoW テーブルを使用してください。

### Unique Key MoW テーブル {#unique-key-mow-tables}

| 書き込み操作 | 記録内容 |
|---|---|
| 存在しないキーを書き込む | 挿入レコード一件 |
| 既存のキーに書き込む（同じキーでの `INSERT`、`UPDATE`、部分列更新） | 更新後の行全体を含む更新レコード一件。変更前イメージが有効な場合は、更新前の値も含まれます |
| 既存のキーを削除する（`DELETE`、削除フラグを付けたデータロード） | 削除レコード一件。変更前イメージが有効な場合は削除前の値を含み、無効な場合はキー列にのみ値が入ります |
| キーの削除後に同じキーを書き込む | 挿入レコード一件（以前のバージョンは削除マーカーで、現存する行はありません） |
| 可視行のシーケンス列の値よりも小さい値を書き込む | 書き込みが破棄され、変更レコードは生成されません |

MoW テーブルで `DELETE` を実行すると、デフォルトでは削除マーカーが書き込まれ、削除レコードが生成されます。テーブルプロパティ `enable_mow_light_delete` が `true` の場合、`DELETE` は削除述語を使用し、Duplicate Key テーブルと同様に変更レコードを生成しません。Changelog を有効にしたテーブルでは、このプロパティをデフォルトの `false` のままにしてください。

部分列更新では、更新対象の列も含め、マージ後の行全体が記録されます。柔軟な部分列更新（`unique_key_update_mode = UPDATE_FLEXIBLE_COLUMNS`）では、一つのバッチ内で同じキーを削除してから書き込むと、一件の更新レコードとして記録されます。変更前イメージは削除直前の行で、変更後イメージは新しく書き込まれた行です。書き込みで指定しなかった列には、デフォルト値または NULL が入ります。

次の例は、変更前イメージを有効にした MoW テーブルの未加工の変更レコードを示します。

```sql
INSERT INTO orders VALUES (1, 'created', 100.00);
INSERT INTO orders VALUES (1, 'paid', 100.00);
DELETE FROM orders WHERE order_id = 1;
INSERT INTO orders VALUES (1, 'created', 150.00);

SELECT __DORIS_CHANGELOG_OP__ AS op, order_id, status, amount,
       __DORIS_CHANGELOG_BEFORE_status__ AS before_status,
       __DORIS_CHANGELOG_BEFORE_amount__ AS before_amount
FROM changelog("table" = "orders")
ORDER BY __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__;
```

```text
+------+----------+---------+--------+---------------+---------------+
| op   | order_id | status  | amount | before_status | before_amount |
+------+----------+---------+--------+---------------+---------------+
|    0 |        1 | created | 100.00 | NULL          |          NULL |
|    1 |        1 | paid    | 100.00 | created       |        100.00 |
|    2 |        1 | paid    | 100.00 | paid          |        100.00 |
|    0 |        1 | created | 150.00 | NULL          |          NULL |
+------+----------+---------+--------+---------------+---------------+
```

## DDL の制限 {#ddl-restrictions}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Checking which ALTER TABLE operations remain available with changelog enabled -->

Changelog を有効にしたテーブルでは、次の `ALTER TABLE` 操作のみ実行できます。

| 実行可能な操作 | 備考 |
|---|---|
| `ADD COLUMN` / `DROP COLUMN` | 軽量スキーマ変更のみ可能です。テーブルの `light_schema_change` が有効である必要があり、デフォルトで有効になっています。新しい列は変更レコードに自動的に追加されます |
| `CREATE INDEX` / `DROP INDEX` | 軽量インデックス変更のみ |
| `ADD ROLLUP` / `DROP ROLLUP` / `RENAME ROLLUP` | |
| パーティション操作（`ADD PARTITION`、`DROP PARTITION`、`MODIFY PARTITION`、`RENAME PARTITION`、`REPLACE PARTITION`） | |
| テーブルの `RENAME`、`REPLACE WITH TABLE` | |
| テーブルまたは列のコメントの変更 | |
| バケット分割の変更 | |
| テーブルプロパティの変更 | `bloom_filter_columns` / `bloom_filter_fpp` を除く |
| `ENABLE FEATURE`（`SEQUENCE_LOAD` など） | 内部で `ADD COLUMN` に変換されます |

これ以外の操作を実行すると `Not allowed to perform current operation on Table With changelog` エラーになります。代表的な例を以下に示します。

- `MODIFY COLUMN`（列の型や位置の変更など）
- `RENAME COLUMN`
- `ORDER BY`（列の並べ替え）
- `BUILD INDEX`
- ブルームフィルターのプロパティの変更

`TRUNCATE TABLE` は、Changelog を有効にしたテーブルでも通常どおり実行できます。バックアップと復元はサポートされません。ベーステーブルのスキーマやパーティションを変更した場合の既存の Table Stream への影響については、[Table Stream Advanced](table-stream-advanced#effect-of-base-table-changes) を参照してください。

## 保持とクリーンアップ {#retention-and-cleanup}

<!-- Knowledge type: Behavior rules -->
<!-- Use cases: Setting retention / Handling expired offsets / Capacity planning -->

Doris 5.0.0 以降、`changelog.ttl_seconds` はストレージとコンピュートの統合モードと分離モードの両方で、Changelog の保持期間を制御します。保持期間はコミット TSO の物理時刻部分に基づいて判定し、現在の Master FE の TSO を基準にします。コミット時刻が基準時刻から TTL を引いた時刻以前のレコードは、期限切れになります。テーブルへの新たな書き込みがなくても、保持ウィンドウは時間とともに進みます。

### 保持期間の設定 {#configuring-retention}

デフォルトの TTL は `86400` 秒（一日）です。データベースに `changelog.ttl_seconds` が設定されている場合、Changelog を有効にした新規テーブルは、テーブルプロパティで上書きしない限りその値を継承します。データベースの設定を変更しても、既存のテーブルには影響しません。`CREATE TABLE ... LIKE` では、元のテーブルの TTL がコピーされます。

先ほど作成した `orders` テーブルの変更を七日間保持するには、次のステートメントを実行します。

```sql
ALTER TABLE orders SET ("changelog.ttl_seconds" = "604800");
```

ステートメントが成功すると、`SHOW CREATE TABLE orders` の出力に次の設定が含まれます。

```text
"changelog.ttl_seconds" = "604800"
```

TTL は `0` より大きくする必要があります。`0` と `-1` のどちらを指定しても、期限切れは無効になりません。TTL を短縮すると、既存のレコードがすぐに期限切れになることがあります。延長すると、物理的に残っているレコードを再び読み取れる場合があります。クリーンアップ済みのレコードは復元できません。パーティションに設定を反映する途中で `ALTER TABLE` が失敗しても、短縮後の TTL がすでに適用されている場合があります。`SHOW CREATE TABLE` で設定を確認し、同じステートメントを再実行して更新を完了してください。

### 読み取りへの影響 {#effect-on-reads}

増分読み取りでは、物理クリーンアップの完了を待たず、ステートメントの実行計画を作成するときに保持ウィンドウを適用します。ステートメントごとに一つの基準 TSO を使い、新しいステートメントを実行するたびにウィンドウを再計算します。

| 読み取り方法 | 指定した開始位置が期限切れの場合の動作 |
|---|---|
| `@incr`（`startTimestamp` の指定なし） | 保持されている変更のみを読み取ります。`MIN_DELTA` モードでも同様です |
| `@incr`（`incrementType = MIN_DELTA` を指定し、`startTimestamp` を明示） | 不完全な正味の変更を返すことを防ぐため、`Changelog offset has expired according to changelog.ttl_seconds` エラーになります |
| `@incr`（`incrementType = DETAIL` または `APPEND_ONLY`） | 実際の開始位置を保持されている最初の TSO まで進め、要求されたウィンドウのうち保持されている範囲だけを返します |
| Table Stream（`type = min_delta`） | パーティションの読み取りオフセットが期限切れの場合は、同じエラーになります |
| Table Stream（`type = detail` または `append_only`） | 期限切れの変更をスキップし、保持されている最初の TSO から読み取ります |
| MoW のスナップショット読み取り（`FOR TIME AS OF`、`FOR VERSION AS OF`、または Stream の `@snapshot()`） | 復元に Changelog が必要で、対象のスナップショットが期限切れの場合は、同じエラーになります。必要な変更前イメージが保持ウィンドウ内に残っていないためです |
| `changelog()` テーブル関数 | TTL によるフィルタリングは行いません。物理クリーンアップで削除されるまでは、期限切れの未加工レコードが表示される場合があります |

変更はコンシューマーが読み取ったかどうかにかかわらず期限切れになります。`IS_STALE` / `STALE_REASON` が Stream を引き続き使用可能と示していても、保持ウィンドウ内に変更を読み取ってください。現在の実装では、これらのフィールドは TTL による期限切れを報告しません。必要な変更が期限切れになった場合は、完全なスナップショットから下流のデータを再構築します。Table Stream の場合は、[reset procedure](table-stream-advanced#reset-reset) に従って下流のデータを再ロードし、オフセットを進めます。IVM の内部 Stream は [materialized view refresh tasks](../../query-acceleration/materialized-view/async-materialized-view/incremental-materialized-view#internal-table-streams) で管理します。

### 変更が期限切れになってもベーステーブルのデータが残る例 {#example-expired-changes-with-base-data-preserved}

この例は、`CREATE` と `LOAD` の権限、およびクエリ用の `SELECT` 権限がある既存のデータベースで実行します。

```sql
CREATE TABLE changelog_ttl_demo (id INT, value INT)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
    "replication_num" = "1",
    "changelog.enable" = "true",
    "changelog.ttl_seconds" = "30"
);

INSERT INTO changelog_ttl_demo VALUES (1, 10);

SELECT COUNT(*) AS change_count
FROM changelog_ttl_demo@incr("incrementType" = "DETAIL");
```

挿入直後のクエリは、次の結果を返します。

```text
+--------------+
| change_count |
+--------------+
|            1 |
+--------------+
```

30 秒より長く待ってから、増分クエリを再実行します。

```sql
SELECT COUNT(*) AS change_count
FROM changelog_ttl_demo@incr("incrementType" = "DETAIL");
```

```text
+--------------+
| change_count |
+--------------+
|            0 |
+--------------+
```

ベーステーブルの行は残っています。

```sql
SELECT id, value FROM changelog_ttl_demo;
```

```text
+------+-------+
| id   | value |
+------+-------+
|    1 |    10 |
+------+-------+
```

### 物理クリーンアップと容量計画 {#physical-cleanup-and-capacity-planning}

バックグラウンドのコンパクションは、すべてのレコードが期限切れになった Changelog の Rowset のストレージ領域を回収します。書き込みのないテーブルも対象です。期限切れになっていないレコードを含む Rowset は、その中のすべてのレコードが期限切れになるまで保持されます。クリーンアップの際も、ベーステーブルのデータとバージョンの連続性は維持されます。ストレージ領域は非同期で回収されるため、TTL によってファイルの削除時刻や厳密なストレージ容量の上限が決まるわけではありません。

自動クリーンアップには、各 BE で `enable_feature_changelog = true` を設定し、自動コンパクションを有効にする必要があります。BE の設定またはテーブルプロパティで `disable_auto_compaction = true` を指定すると、自動クリーンアップが停止します。増分読み取りでは、引き続き期限切れのレコードが除外されます。BE の再起動後、クリーンアップは Master FE のハートビートで有効な基準 TSO を受信するまで待機します。

Changelog の保持は時間のみに基づき、サイズや件数による上限はありません。書き込み量、TTL、クリーンアップの遅延に応じてストレージ容量を確保してください。変更前イメージを有効にした MoW テーブルでは、更新のたびに変更前の値のコピーが一つ追加で保存されます。最大の読み取り遅延、リフレッシュ間隔、想定される停止時間よりも長く TTL を設定し、復旧に必要な時間も確保してください。

## 書き込みのオーバーヘッド {#write-overhead}

<!-- Knowledge type: Performance notes -->
<!-- Use cases: Evaluating load throughput before going to production -->

Changelog を有効にすると、書き込みのたびに変更レコードが追加で生成され、永続化されます。MoW テーブルでは、更新や削除時に変更前イメージを作成するため、変更前の値も読み取ります。データロードのスループットは目に見えて低下し、低下幅はテーブルスキーマと更新の割合によって変わります。

- 増分読み取りが必要なテーブルに限って有効にしてください。
- 本番環境に導入する前に、実運用に近い書き込みワークロードでスループットの変化を評価してください。
- `changelog.need_historical_value` は、変更前の値が必要な場合にのみ有効にしてください。たとえば、`append_only` で読み取る場合や、最新の値だけが必要な場合は、変更前の値は不要です。

## changelog() テーブル関数によるトラブルシューティング {#troubleshooting-with-the-changelog-table-function}

<!-- Knowledge type: Troubleshooting -->
<!-- Use cases: Confirming whether a write produced the expected changes / Inspecting the change history of a key -->

`changelog()` テーブル関数は、テーブルの未加工の変更レコードを返します。書き込みによって想定どおりの変更が記録されたかを確認したり、特定のキーの変更履歴を調べたりできます。

:::caution
`changelog()` は主に内部デバッグ用で、本番のデータパイプラインでの使用は推奨されません。出力形式やパラメーターはバージョンによって変わる可能性があります。実運用で増分読み取りを行う場合は、[Table Stream](table-stream) または [`@incr`](incremental-query) を使用してください。
:::

```sql
SELECT __DORIS_CHANGELOG_OP__, __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__,
       order_id, status, amount
FROM changelog(
    "db" = "demo",
    "table" = "orders",
    "partition" = "p20260914"
)
WHERE order_id = 1
ORDER BY __DORIS_CHANGELOG_TSO__, __DORIS_CHANGELOG_LSN__;
```

| パラメーター | 必須 | 説明 |
|---|---|---|
| `table` | はい | テーブル名 |
| `db` | いいえ | データベース名。デフォルトは現在のデータベースです |
| `partition` | いいえ | カンマ区切りのパーティション名。デフォルトではすべてのパーティションが対象です |
| `tablet` | いいえ | カンマ区切りのタブレット ID。デフォルトではすべてのタブレットが対象です |

`changelog()` は、変更の集約や TTL によるフィルタリングを行わずに、保存された未加工のレコードを読み取ります。`__DORIS_CHANGELOG_OP__` には未加工のレコードのコードが使われます（`0` は挿入、`1` は更新、`2` は削除）。物理クリーンアップが完了するまでは、期限切れのレコードが表示される場合があります。テーブルで `changelog.need_historical_value = true` が設定されている場合、`SELECT *` で `changelog()` を読み取ると、変更前イメージの列も返されます。これらの列名は予約済みのプレフィックス `__DORIS_` で始まります。`changelog()` を使ってビュー、CTAS テーブル、マテリアライズドビューを定義する場合は、列を明示的に列挙し、非表示列と変更前イメージの列に別名を付けてください。完全な構文は、[CHANGELOG table function](../../sql-manual/sql-functions/table-valued-functions/changelog) を参照してください。

## よくあるエラー {#common-errors}

<!-- Knowledge type: Troubleshooting -->

| エラーメッセージ | 原因 | 対処 |
|---|---|---|
| `Property binlog.format is no longer supported, use "changelog.enable" = "true" to enable changelog, or remove it for CCR binlog` | ステートメントで、以前の開発ビルドで Changelog を有効にするために使われていた `binlog.format` を指定しています | `"changelog.enable" = "true"` で Changelog を有効にしてください。CCR binlog を使う場合は、このプロパティを削除してください |
| `Property binlog.need_historical_value is no longer supported, use changelog.need_historical_value instead` | 以前の開発ビルドのプロパティ名を使用しています | `changelog.need_historical_value` を使用してください |
| `Table <db>.<table> was created with "binlog.format" = "ROW", which is no longer supported; drop the table and create it again with "changelog.enable" = "true"` | 以前の開発ビルドで作成されたテーブルです | テーブルを削除し、`"changelog.enable" = "true"` を指定して作成し直してください |
| `Cannot create table <table> with changelog when enable_feature_changelog=false` | FE で Changelog が有効になっていません | `enable_feature_changelog = true` を `fe.conf` に設定して FE を再起動してください |
| `changelog.ttl_seconds must be greater than 0` | TTL が `0` または負の値です | 秒単位の正の整数を指定してください。デフォルトは `86400` です |
| `Changelog offset has expired according to changelog.ttl_seconds` | `MIN_DELTA` の開始位置または MoW のスナップショットが保持ウィンドウ外です | 完全なスナップショットから下流のデータを再構築し、読み取り位置を合わせ直してください。[Effect on reads](#effect-on-reads) を参照してください |
| `not support change changelog.enable from false to true` | `ALTER TABLE` で既存のテーブルの Changelog を有効にしようとしました | Changelog を有効にできるのはテーブル作成時のみです。Changelog を有効にした新しいテーブルを作成し、データをロードしてから、`ALTER TABLE ... REPLACE WITH TABLE` で二つのテーブルを入れ替えてください |
| `not support change changelog.enable from true to false` | Changelog を有効にしたテーブルで `changelog.enable = false` を設定しました | Changelog は一度有効にすると、無効にできません |
| `not support change changelog.need_historical_value from true to false` | `changelog.need_historical_value` を変更しようとしました | このプロパティはテーブル作成後に変更できません |
| `Property <property> requires "changelog.enable" = "true"` | `changelog.ttl_seconds` または `changelog.need_historical_value` を `CREATE TABLE` で指定しましたが、テーブルの Changelog が有効になっていません | テーブルの Changelog を有効にするか、該当するプロパティを削除してください |
| `changelog.ttl_seconds can not be set because changelog is not enabled for table: <table>` | `ALTER TABLE` で `changelog.ttl_seconds` を Changelog が無効なテーブルに設定しようとしました | Changelog の保持期間は、Changelog を有効にしたテーブルにのみ適用されます |
| `Duplicate table model don't support record historical value` | `changelog.need_historical_value = true` を Duplicate Key テーブルに設定しました | Duplicate Key テーブルでは変更前イメージを記録できません。プロパティを削除するか、変更前イメージが必要な場合は Unique Key MoW テーブルを使ってください |
| `Unique merge-on-write tables with cluster keys do not support changelog` | MoW テーブルにクラスターキーがあります | クラスターキーを指定せずにテーブルを作成してください |
| `Only duplicate and mow table model support changelog` | テーブルモデルが Aggregate Key または Unique Key Merge-on-Read です | Duplicate Key または Unique Key MoW テーブルを使用してください。デフォルトで Changelog が有効なデータベースで、サポート対象外のモデルのテーブルを使う場合は、対象のテーブルに `"changelog.enable" = "false"` を設定してください |
| `Table <table> can not enable both binlog and changelog` | `CREATE TABLE` で `binlog.enable` と `changelog.enable` の両方を `true` に設定しました | どちらか一方を選んでください。[CCR binlog](#ccr-binlog) を参照してください |
| `Can not create table <table> with changelog in database <db> because the database enables binlog` | データベースで CCR binlog が有効になっています | CCR binlog が無効なデータベースにテーブルを作成してください |
| `Cannot create temporary table with changelog enable` | `"changelog.enable" = "true"` を一時テーブルに設定しました | 一時テーブルでは Changelog を使用できません |
| `Not allowed to perform current operation on Table With changelog` | `MODIFY COLUMN`、`RENAME COLUMN`、`ORDER BY`、`BUILD INDEX`、ブルームフィルターのプロパティ変更など、許可されていない DDL 操作を実行しました | [DDL restrictions](#ddl-restrictions) の許可されている操作の一覧を参照してください |
