---
{
    "title": "OceanBase のスキーマ変更同期",
    "language": "ja",
    "sidebar_label": "スキーマ変更同期",
    "description": "OceanBase CDC の自動テーブル作成同期におけるスキーマ変更同期の切り替え設定とサポート対象の変更、evolve と ignore の設定方法とデフォルト値、サポート対象外の変更が発生したときの一時停止動作、およびターゲットテーブルの確認とジョブの手動再開の手順と制約について説明します。",
    "keywords": [
        "OceanBase スキーマ変更",
        "OceanBase CDC",
        "自動テーブル作成同期",
        "継続データロード",
        "ADD COLUMN",
        "DROP COLUMN"
    ]
}
---

:::caution 実験的機能

Doris の継続データロードは実験的機能で、Doris 4.1.5 以降でサポートされています。

:::

<!-- Knowledge type: Concept -->
<!-- Applicable scenario: Upstream schema changes during OceanBase Auto Table Creation Sync -->

OceanBase のスキーマ変更同期は、継続データロード中に上流での列の変更を Doris のターゲットテーブルに自動で適用します。この機能は、[自動テーブル作成を使用する OceanBase CDC](./continuous-load-oceanbase-database.md) にのみ適用されます。

OceanBase のスキーマ変更同期は MySQL 互換モードのみをサポートします。

## サポートされるスキーマ変更 {#supported-schema-changes}

自動同期はデフォルトで有効（`schema_change_behavior=evolve`）で、次の変更が対象です。

| OceanBase での変更 | Doris の動作 |
| --- | --- |
| 列の追加（`ADD COLUMN`） | [OceanBase のデータ型マッピング](./data-type-mapping-oceanbase.md) で定義された型を使って同じ名前の列を自動で追加し、列コメントをコピーします。 |
| 列の削除（`DROP COLUMN`） | 同じ名前の列を自動で削除します。 |
| `CHANGE COLUMN`、`MODIFY COLUMN`、`RENAME COLUMN` | 手動対応のためジョブを一時停止します。これらの操作でデフォルト値、NULL の許容可否、コメントを変更した場合も、ジョブは一時停止します。 |
| 主キーの変更 | 手動対応のためジョブを一時停止します。 |
| インデックス、パーティション、テーブル名の変更など、テーブルレベルの操作 | 同期されません。`TRUNCATE` や `DROP TABLE` を実行しても、Doris テーブルのデータの全消去やテーブルの削除は行われません。 |

追加した列にはデフォルト値と `NOT NULL` 制約はコピーされず、Doris の既存行へのバックフィルも行われません。`FIRST` と `AFTER` で指定した列位置は同期されず、新しい列はターゲットテーブルの末尾に追加されます。

4.1.6 / 4.2.0 以降では、表に示したサポート対象外の変更が検出されると、ジョブが一時停止します。Doris 4.1.5 ではサポート対象外の変更をスキップし、Doris テーブルを変更せずにジョブの実行を継続します。4.1.5 でこのような変更を行う前に、ジョブを一時停止してください。その後、Doris テーブルを手動で変更し、両方のスキーマに互換性があることを確認してから、ジョブを再開してください。

## スキーマ変更時の動作の設定 {#configure-schema-change-behavior}

4.1.6 / 4.2.0 以降では、`schema_change_behavior` を `FROM OCEANBASE (...)` で設定できます。このパラメータは省略可能な文字列で、大文字と小文字を区別しません。デフォルト値は `evolve` です。

| 値 | 動作と用途 |
| --- | --- |
| `evolve` | Doris はサポート対象の列の変更を自動で同期します。サポート対象外の列の変更や主キーの変更が発生すると、ジョブが一時停止します。[復旧手順](#recovery-after-an-unsupported-change) に従って対応してください。 |
| `ignore` | Doris テーブルのスキーマを自分で管理する場合に指定します。ソースのスキーマが変わってもターゲットテーブルは変更されず、データの同期は続行されます。スキーマに互換性がなく書き込みエラーが発生すると、ジョブが失敗したり一時停止したりすることがあります。 |

ジョブの作成時にスキーマ同期を無効にするには、`"schema_change_behavior" = "ignore"` を `FROM OCEANBASE (...)` に追加します。既存のジョブでは、先にジョブを一時停止してから `ALTER JOB` で値を変更します。

## 例 {#example}

### スキーマ同期を無効にする {#disable-schema-synchronization}

次の例では、[自動テーブル作成を使用する OceanBase CDC](./continuous-load-oceanbase-database.md) で作成したジョブとターゲットデータベースを使用します。実行前に、ターゲットテーブルが後続のデータを受け入れられることを確認してください。ご自身のジョブを使用する場合は、ジョブ名とターゲットデータベース名を置き換えてください。

```sql
PAUSE JOB WHERE jobname = 'oceanbase_db_sync';
ALTER JOB oceanbase_db_sync
FROM OCEANBASE (
    "schema_change_behavior" = "ignore"
)
TO DATABASE target_db;
RESUME JOB WHERE jobname = 'oceanbase_db_sync';
```

ジョブの再開後もデータ同期は続行されます。以降、ソースの列を変更しても Doris テーブルは自動では変更されません。

値を `evolve` に戻すとスキーマ同期が再び有効になりますが、**ジョブで `ignore` を使用していた間にスキップされた変更は、後から適用されません**。再び有効にする前に、現在のソーステーブルのスキーマと互換性があるように、ターゲットテーブルを手動で変更してください。

### 列の追加が同期されることを確認する {#verify-column-addition-sync}

ジョブが `evolve` モードで増分同期に移行しており、ソーステーブル `source_db.users` に `id INT PRIMARY KEY` と `name VARCHAR(100)` があり、`city` 列はまだ存在しないものとします。OceanBase で次のステートメントを実行してください。例で使う主キー値 `2` は未使用である必要があります。

```sql
ALTER TABLE source_db.users ADD COLUMN city VARCHAR(50);
INSERT INTO source_db.users (id, name, city) VALUES (2, 'Alice', 'Hangzhou');
```

増分データが同期されたら、Doris でテーブルに対して次のクエリを実行します。

```sql
SELECT id, name, city FROM target_db.users WHERE id = 2;
```

想定される結果は、`city` 列がターゲットテーブルに自動で追加され、新しい行が書き込まれることです。

```text
+----+-------+----------+
| id | name  | city     |
+----+-------+----------+
|  2 | Alice | Hangzhou |
+----+-------+----------+
```

## サポート対象外の変更が発生した場合の復旧 {#recovery-after-an-unsupported-change}

4.1.6 / 4.2.0 以降では、サポート対象外の変更によってジョブが一時停止した場合、次の手順で復旧します。

1. Doris でジョブの状態とエラーを確認します。

   ```sql
   SELECT Name, Status, ErrorMsg
   FROM jobs("type" = "insert")
   WHERE Name = 'oceanbase_db_sync';
   ```

   `Status` が `PAUSED` で、`ErrorMsg` に `[SCHEMA_CHANGE_UNSUPPORTED]` が含まれている場合は、スキーマ変更に手動で対応する必要があります。このエラーでは自動復旧は行われません。エラーメッセージには、サポート対象外の操作と影響を受ける列が示されます。たとえば、列名を変更しない `MODIFY COLUMN` は `MODIFY COLUMN is not supported (amount)` と表示され、列名を変更する `CHANGE COLUMN` は `CHANGE COLUMN is not supported (amount -> total_amount)` と表示されます。4.2.0 以降では、エラーメッセージに、ソーステーブルに対応する Doris のターゲットテーブル（`Table: <source_db>.<source_table> -> <target_db>.<target_table>`）と、ソース側の完全な DDL（`Source DDL: [...]`）も含まれます。変更前後のテーブルスキーマ全体を確認するには、`[SCHEMA-CHANGE-DETAIL]` を BE のログディレクトリにある `cdc-client.log` で検索してください。

2. 対応する Doris のターゲットテーブルを確認し、互換性のあるスキーマに手動で変更します。`SHOW CREATE TABLE` でターゲットテーブルの定義を表示し、変更後のソーステーブルと比較します。列名、データ型の値域、NULL の許容可否、およびターゲットテーブルのキーで更新や削除の対象行を引き続き正しく特定できるかを確認してください。変更後のソーステーブルで `exclude_columns` によって除外されていない列は、すべてターゲットテーブルに存在する必要があります。ターゲットテーブルに追加の列があっても構いません。復旧時のチェックでは、**列名のみを照合し、型、NULL の許容可否、主キーの互換性は検証しません**。これらの互換性は手動で確認してください。

   たとえば、ソースの符号付き列の型が `SMALLINT` から `INT` に変更され、あらかじめ作成した Doris のターゲット列の型がすでに `BIGINT` である場合、ターゲット列は変更後の値域の値を格納できます。ほかの確認項目にも問題がなければ、既存の定義をそのまま使用できます。

   ソースで列名が変更された場合は、新しい名前の列を用意してください。ジョブが最後にコミットされたオフセットより後のデータを再処理することがあるため、変更前のデータを受け取れるように、旧名の列も残しておく必要がある場合があります。ターゲット列の名前を変えるだけでは不十分です。

3. ターゲットテーブルのスキーマ変更が完了し、互換性を確認したら、ジョブを手動で再開します。

   ```sql
   RESUME JOB WHERE jobname = 'oceanbase_db_sync';
   ```

   このコマンドを実行すると、今回のサポート対象外の変更が受け入れられます。Doris はそれらの変更をターゲットテーブルに適用しません。ターゲットテーブルにすでに互換性がある場合でも、このコマンドを実行する必要があります。必要な列が不足していると、ジョブは再び一時停止します。

4. 状態とエラーを再度クエリし、同期オフセット（`CurrentOffset`）が引き続き進むことと、ターゲットテーブル内の影響を受けるデータが更新され続けていることを確認します。状態が `RUNNING` であるだけでは、後続の書き込みが成功するとは限りません。

この確認は、次の同期タスクが正常にコミットされるまで有効です。そのコミットまでに検出された他のサポート対象外の変更も受け入れられる場合があるため、それらについてもターゲットテーブルの互換性を確認してください。コミット前に FE が再起動した場合は、改めてターゲットテーブルを確認し、ジョブを再開してください。`ignore` に切り替えても、ターゲットテーブルに必要な変更は省略できません。

## 注意事項 {#considerations}

- 追加する列がすでに存在するか、削除する列が存在しない場合、Doris は操作をスキップします。そのため、再試行してもエラーは報告されません。
- `evolve` モードで、単一の変更イベントにサポート対象とサポート対象外の操作の両方が含まれる場合、ジョブは先に一時停止し、サポート対象の操作だけが適用されることはありません。ジョブを再開する前に、変更後のスキーマ全体とターゲットテーブルを照合してください。
- `exclude_columns` によって除外された列は、ターゲット列の DDL や、それに対応する列レベルの変更がサポート対象かどうかを判定するチェックの対象になりません。主キーのチェックは引き続き行われます。除外されていない列が列名の変更に関係する場合は、ジョブが一時停止することがあります。

## 関連ドキュメント {#related-documents}

- [自動テーブル作成を使用する OceanBase CDC](./continuous-load-oceanbase-database.md)
- [OceanBase のデータ型マッピング](./data-type-mapping-oceanbase.md)
- [継続データロードの概要](./continuous-load-overview.md)
