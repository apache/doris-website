---
title: Leading Hint による結合順序の制御
language: ja
description: Doris の Leading Hint を使って複数のテーブルの結合順序を手動で指定し、複雑なクエリのチューニング課題を解決する方法。
keywords:
    - Doris Leading Hint
    - 結合順序の制御
    - Ordered Hint
    - 左深木、右深木、Bushy 木
    - 結合順序の入れ替え（Join Reorder）のチューニング
    - SyntaxError UnUsed
---

<!-- Knowledge type: Feature description / Operation steps -->
<!-- Applicable scenario: Complex query performance tuning / Manual intervention in Join order -->

## 一文でわかる Leading Hint {#one-sentence-definition}

Leading Hint は、Doris で複数のテーブルの結合順序を手動で指定するためのクエリヒントです。`/*+ LEADING(...) */` コメントを `SELECT` キーワードの後に追加すると、オプティマイザが指定された順序で結合プランを生成するようになり、複雑なクエリのパフォーマンスを改善できます。

## 適用場面の早見 {#quick-look-at-applicable-scenarios}

<!-- Knowledge type: Scenario guide -->
<!-- Applicable scenario: Choosing the appropriate Hint type -->

次のような場合は、Leading Hint または Ordered Hint の使用を検討してください。

- オプティマイザが自動的に選んだ結合順序が適切でなく、手動で調整する必要がある場合。
- 複数のテーブルを結合する複雑なクエリで、結合ツリーの形状を左深木、右深木、Bushy 木、ジグザグ木のいずれかに明示的に指定したい場合。
- ビューやサブクエリがエイリアスとして結合順序の入れ替え（Join Reorder）の対象になり、サブツリー全体をまとめて配置する必要がある場合。
- SQL にテーブルが記述された順序に、結合順序を固定したい場合（Ordered Hint を使用）。

## 使用前のチェックリスト {#pre-use-checklist}

<!-- Knowledge type: Operation checklist -->

ヒントを記述する前に、以下を確認してください。

- [ ] SQL に、結合に参加するテーブルが少なくとも二つある。
- [ ] ヒントに記述したテーブル名またはエイリアスが `FROM` 句の名前と一致している。
- [ ] `EXPLAIN SHAPE PLAN` を使って元のプランと目標のプランを比較した。
- [ ] 目標の結合順序が元の SQL と意味的に等価かどうかを確認した（特に外部結合、セミ結合、アンチ結合の場合）。

## ページ内リンク {#quick-navigation}

- [通常の Leading Hint](#regular-leading-hint) では、基本構文、適用状態、代表的な使い方を説明します。
- [代表的なシナリオの例](#typical-scenario-examples) では、基本的な使い方と、左深木、右深木、Bushy 木、ジグザグ木、内部結合以外の結合、ビューの例を示します。
- [Ordered Hint](#ordered-hint) は、結合順序を SQL の記述順に固定する特殊なヒントです。
- [よくある質問（FAQ）](#frequently-asked-questions-faq) では、ヒントが適用されない場合や、他のヒントとの優先順位などを扱います。

## 通常の Leading Hint {#regular-leading-hint}

<!-- Knowledge type: Syntax description -->

### 構文 {#syntax}

Leading Hint は、オプティマイザがテーブルを結合する順序を指定します。Doris での基本構文は次のとおりです。

```sql
SELECT /*+ LEADING(tablespec [tablespec]...) */ ...
```

構文上の注意点

- Leading Hint は `/*+` と `*/` で囲み、SQL 文の `SELECT` キーワードの後に配置します。
- `tablespec` はテーブル名またはテーブルのエイリアスです。少なくとも二つのテーブルを指定する必要があります。
- 複数のテーブルは空白または `,` で区切ります。
- 波括弧 `{}` で結合ツリーの形状を明示的に指定できます。

最小構成の例

```sql
mysql> explain shape plan select /*+ leading(t2 t1) */ * from t1 join t2 on c1 = c2;
+------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                              |
+------------------------------------------------------------------------------+
| PhysicalResultSink                                                           |
| --PhysicalDistribute[DistributionSpecGather]                                 |
| ----PhysicalProject                                                          |
| ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| --------PhysicalOlapScan[t2]                                                 |
| --------PhysicalDistribute[DistributionSpecHash]                             |
| ----------PhysicalOlapScan[t1]                                               |
|                                                                              |
| Hint log:                                                                    |
| Used: leading(t2 t1)                                                         |
| UnUsed:                                                                      |
| SyntaxError:                                                                 |
+------------------------------------------------------------------------------+
```

### ヒントの適用状態 {#hint-effective-states}

Leading Hint が適用されない場合、通常の処理でプランが生成されます。`EXPLAIN` でヒントの適用結果を確認できます。主な状態は次の三つです。

| 状態 | 説明 |
| --- | --- |
| `Used` | Leading Hint が正常に適用されています。 |
| `UnUsed` | Leading Hint で指定した結合順序が元の SQL と等価でない場合や、このバージョンでまだサポートされていない機能を使った場合など、ヒントが適用されていません（詳細は制限事項を参照）。 |
| `SyntaxError` | Leading Hint に構文エラーがあります。たとえば、指定したテーブルが見つからない場合です。 |

### 基本ルール {#core-rules}

1. **既定では左深木を構築する**。括弧を使わない場合、Leading Hint は既定で左深木を構築します。

    ```sql
    mysql> explain shape plan select /*+ leading(t1 t2 t3) */ * from t1 join t2 on c1 = c2 join t3 on c2=c3;
    +--------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                |
    +--------------------------------------------------------------------------------+
    | PhysicalResultSink                                                             |
    | --PhysicalDistribute[DistributionSpecGather]                                   |
    | ----PhysicalProject                                                            |
    | ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
    | --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
    | ----------PhysicalOlapScan[t1]                                                 |
    | ----------PhysicalDistribute[DistributionSpecHash]                             |
    | ------------PhysicalOlapScan[t2]                                               |
    | --------PhysicalDistribute[DistributionSpecHash]                               |
    | ----------PhysicalOlapScan[t3]                                                 |
    |                                                                                |
    | Hint log:                                                                      |
    | Used: leading(t1 t2 t3)                                                        |
    | UnUsed:                                                                        |
    | SyntaxError:                                                                   |
    +--------------------------------------------------------------------------------+
    ```

2. **波括弧で結合ツリーの形状を指定する**。`{}` を使うと、結合ツリーの形状を明示的に指定できます。

    ```sql
    mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 join t2 on c1 = c2 join t3 on c2=c3;
    +----------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                  |
    +----------------------------------------------------------------------------------+
    | PhysicalResultSink                                                               |
    | --PhysicalDistribute[DistributionSpecGather]                                     |
    | ----PhysicalProject                                                              |
    | ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=()     |
    | --------PhysicalOlapScan[t1]                                                     |
    | --------PhysicalDistribute[DistributionSpecHash]                                 |
    | ----------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
    | ------------PhysicalOlapScan[t2]                                                 |
    | ------------PhysicalDistribute[DistributionSpecHash]                             |
    | --------------PhysicalOlapScan[t3]                                               |
    |                                                                                  |
    | Hint log:                                                                        |
    | Used: leading(t1 { t2 t3 })                                                      |
    | UnUsed:                                                                          |
    | SyntaxError:                                                                     |
    +----------------------------------------------------------------------------------+
    ```

3. **ビューやエイリアスを引数に指定できる**。ビューがエイリアスとして結合順序の入れ替えの対象になる場合、該当するビューを Leading Hint の引数に指定できます。

    ```sql
    mysql> explain shape plan select /*+ leading(alias t1) */ count(*) from t1 join (select c2 from t2 join t3 on t2.c2 = t3.c3) as alias on t1.c1 = alias.c2;
    +--------------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                      |
    +--------------------------------------------------------------------------------------+
    | PhysicalResultSink                                                                   |
    | --hashAgg[GLOBAL]                                                                    |
    | ----PhysicalDistribute[DistributionSpecGather]                                       |
    | ------hashAgg[LOCAL]                                                                 |
    | --------PhysicalProject                                                              |
    | ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = alias.c2)) otherCondition=()  |
    | ------------PhysicalProject                                                          |
    | --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
    | ----------------PhysicalProject                                                      |
    | ------------------PhysicalOlapScan[t2]                                               |
    | ----------------PhysicalDistribute[DistributionSpecHash]                             |
    | ------------------PhysicalProject                                                    |
    | --------------------PhysicalOlapScan[t3]                                             |
    | ------------PhysicalDistribute[DistributionSpecHash]                                 |
    | --------------PhysicalProject                                                        |
    | ----------------PhysicalOlapScan[t1]                                                 |
    |                                                                                      |
    | Hint log:                                                                            |
    | Used: leading(alias t1)                                                              |
    | UnUsed:                                                                              |
    | SyntaxError:                                                                         |
    +--------------------------------------------------------------------------------------+
    ```

## 代表的なシナリオの例 {#typical-scenario-examples}

<!-- Knowledge type: Operation example -->
<!-- Applicable scenario: Learning Leading Hint usage / Copying examples for verification -->

### 準備として実行するテーブル作成文 {#preparation-table-creation-statements}

以降の例では、すべて次のテスト用テーブルを使います。

```sql
CREATE DATABASE testleading;
USE testleading;

create table t1 (c1 int, c11 int) distributed by hash(c1) buckets 3 properties('replication_num' = '1');
create table t2 (c2 int, c22 int) distributed by hash(c2) buckets 3 properties('replication_num' = '1');
create table t3 (c3 int, c33 int) distributed by hash(c3) buckets 3 properties('replication_num' = '1');
create table t4 (c4 int, c44 int) distributed by hash(c4) buckets 3 properties('replication_num' = '1');
```

### 基本例：二つのテーブルの結合順序を入れ替える {#basic-scenario-swapping-the-join-order-of-two-tables}

1. 元のプラン

    ```sql
    mysql> explain shape plan select * from t1 join t2 on t1.c1 = c2;
    +-------------------------------------------+
    | Explain String                            |
    +-------------------------------------------+
    | PhysicalResultSink                        |
    | --PhysicalDistribute                      |
    | ----PhysicalProject                       |
    | ------hashJoin[INNER_JOIN](t1.c1 = t2.c2) |
    | --------PhysicalOlapScan[t2]              |
    | --------PhysicalDistribute                |
    | ----------PhysicalOlapScan[t1]            |
    +-------------------------------------------+
    ```

2. t1 と t2 の結合順序を入れ替えるには、先頭に `leading(t2 t1)` を追加します。`EXPLAIN` を実行して `Used` 欄にヒントが表示されれば、正常に適用されています。

    ```sql
    mysql> explain shape plan select /*+ leading(t2 t1) */ * from t1 join t2 on c1 = c2;
    +------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                              |
    +------------------------------------------------------------------------------+
    | PhysicalResultSink                                                           |
    | --PhysicalDistribute[DistributionSpecGather]                                 |
    | ----PhysicalProject                                                          |
    | ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
    | --------PhysicalOlapScan[t2]                                                 |
    | --------PhysicalDistribute[DistributionSpecHash]                             |
    | ----------PhysicalOlapScan[t1]                                               |
    |                                                                              |
    | Hint log:                                                                    |
    | Used: leading(t2 t1)                                                         |
    | UnUsed:                                                                      |
    | SyntaxError:                                                                 |
    +------------------------------------------------------------------------------+
    ```

3. Leading Hint に構文エラーがある場合、詳細は `SyntaxError` 欄に表示されます。この欄は `EXPLAIN` の出力で確認できます。Leading Hint は適用されず、プランは通常どおり生成されます。

    ```sql
    mysql> explain shape plan select /*+ leading(t2 t3) */ * from t1 join t2 on t1.c1 = c2;
    +--------------------------------------------------------+
    | Explain String                                         |
    +--------------------------------------------------------+
    | PhysicalResultSink                                     |
    | --PhysicalDistribute                                   |
    | ----PhysicalProject                                    |
    | ------hashJoin[INNER_JOIN](t1.c1 = t2.c2)              |
    | --------PhysicalOlapScan[t1]                           |
    | --------PhysicalDistribute                             |
    | ----------PhysicalOlapScan[t2]                         |
    |                                                        |
    | Used:                                                  |
    | UnUsed:                                                |
    | SyntaxError: leading(t2 t3) Msg:can not find table: t3 |
    +--------------------------------------------------------+
    ```

### 応用例：さまざまな形状の結合ツリーを構築する {#extended-scenario-constructing-different-join-tree-shapes}

次の表は、代表的な四つの結合ツリーの形状と、それぞれの構文をまとめたものです。

| 形状 | Leading Hint の構文 | 説明 |
| --- | --- | --- |
| 左深木 | `leading(t1 t2 t3)` | 既定の動作です。波括弧は不要です。 |
| 右深木 | `leading(t1 {t2 t3})` | 右側のサブツリーを `{}` で囲みます。 |
| Bushy 木 | `leading({t1 t2} {t3 t4})` | 左右両方のサブツリーを `{}` で囲みます。 |
| ジグザグ木 | `leading(t1 {t2 t3} t4)` | 途中にサブツリーを組み込み、ジグザグの形状にします。 |

#### 左深木 {#left-deep-tree}

前述のとおり、括弧を使わない場合、Leading Hint は既定で左深木を生成します。

```sql
mysql> explain shape plan select /*+ leading(t1 t2 t3) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalOlapScan[t1]                                                 |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalOlapScan[t2]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalOlapScan[t3]                                                 |
|                                                                                |
| Hint log:                                                                      |
| Used: leading(t1 t2 t3)                                                        |
| UnUsed:                                                                        |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

#### 右深木 {#right-deep-tree}

プランを右深木、Bushy 木、ジグザグ木のいずれかにするには、波括弧を追加して形状を指定するだけです。Oracle のように左深木から段階的に入れ替える必要はありません。

```sql
mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3;
+-----------------------------------------------+
| Explain String                                |
+-----------------------------------------------+
| PhysicalResultSink                            |
| --PhysicalDistribute                          |
| ----PhysicalProject                           |
| ------hashJoin[INNER_JOIN](t1.c1 = t2.c2)     |
| --------PhysicalOlapScan[t1]                  |
| --------PhysicalDistribute                    |
| ----------hashJoin[INNER_JOIN](t2.c2 = t3.c3) |
| ------------PhysicalOlapScan[t2]              |
| ------------PhysicalDistribute                |
| --------------PhysicalOlapScan[t3]            |
|                                               |
| Used: leading(t1 { t2 t3 })                   |
| UnUsed:                                       |
| SyntaxError:                                  |
+-----------------------------------------------+
```

#### Bushy 木 {#bushy-tree}

```sql
mysql> explain shape plan select /*+ leading({t1 t2} {t3 t4}) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3 join t4 on c3 = c4;
+-----------------------------------------------+
| Explain String                                |
+-----------------------------------------------+
| PhysicalResultSink                            |
| --PhysicalDistribute                          |
| ----PhysicalProject                           |
| ------hashJoin[INNER_JOIN](t2.c2 = t3.c3)     |
| --------hashJoin[INNER_JOIN](t1.c1 = t2.c2)   |
| ----------PhysicalOlapScan[t1]                |
| ----------PhysicalDistribute                  |
| ------------PhysicalOlapScan[t2]              |
| --------PhysicalDistribute                    |
| ----------hashJoin[INNER_JOIN](t3.c3 = t4.c4) |
| ------------PhysicalOlapScan[t3]              |
| ------------PhysicalDistribute                |
| --------------PhysicalOlapScan[t4]            |
|                                               |
| Used: leading({ t1 t2 } { t3 t4 })            |
| UnUsed:                                       |
| SyntaxError:                                  |
+-----------------------------------------------+
```

#### ジグザグ木 {#zig-zag-tree}

```sql
mysql> explain shape plan select /*+ leading(t1 {t2 t3} t4) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3 join t4 on c3 = c4;
+--------------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                      |
+--------------------------------------------------------------------------------------+
| PhysicalResultSink                                                                   |
| --PhysicalDistribute[DistributionSpecGather]                                         |
| ----PhysicalProject                                                                  |
| ------hashJoin[INNER_JOIN] hashCondition=((t3.c3 = t4.c4)) otherCondition=()         |
| --------PhysicalDistribute[DistributionSpecHash]                                     |
| ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=()     |
| ------------PhysicalOlapScan[t1]                                                     |
| ------------PhysicalDistribute[DistributionSpecHash]                                 |
| --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
| ----------------PhysicalOlapScan[t2]                                                 |
| ----------------PhysicalDistribute[DistributionSpecHash]                             |
| ------------------PhysicalOlapScan[t3]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                                     |
| ----------PhysicalOlapScan[t4]                                                       |
|                                                                                      |
| Hint log:                                                                            |
| Used: leading(t1 { t2 t3 } t4)                                                       |
| UnUsed:                                                                              |
| SyntaxError:                                                                         |
+--------------------------------------------------------------------------------------+
```

### 内部結合以外の結合を含む場合 {#non-inner-join-scenarios}

外部結合やセミ結合、アンチ結合など、内部結合以外の結合を含む場合、Leading Hint は元の SQL の意味に基づいて各結合の種類を自動的に判定します。Leading Hint で指定した結合順序が元の SQL と意味的に等価でない場合や、その順序でプランを生成できない場合は、Leading Hint が `UnUsed` 欄に表示されます。プランは通常どおり生成されます。

次は、結合順序を入れ替えられない例です。

```sql
-------- test outer join which can not swap
-- t1 leftjoin (t2 join t3 on (P23)) on (P12) != (t1 leftjoin t2 on (P12)) join t3 on (P23)
mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalOlapScan[t1]                                                 |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalOlapScan[t2]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalOlapScan[t3]                                                 |
|                                                                                |
| Hint log:                                                                      |
| Used:                                                                          |
| UnUsed: leading(t1 { t2 t3 })                                                  |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

次の例を使って、結合順序を入れ替えられる場合と入れ替えられない場合を確認できます。

```sql
-------- test outer join which can swap
-- (t1 leftjoin t2  on (P12)) innerjoin t3 on (P13) = (t1 innerjoin t3 on (P13)) leftjoin t2  on (P12)
explain shape plan select * from t1 left join t2 on c1 = c2 join t3 on c1 = c3;
explain shape plan select /*+ leading(t1 t3 t2) */ * from t1 left join t2 on c1 = c2 join t3 on c1 = c3;

-- (t1 leftjoin t2  on (P12)) leftjoin t3 on (P13) = (t1 leftjoin t3 on (P13)) leftjoin t2  on (P12)
explain shape plan select * from t1 left join t2 on c1 = c2 left join t3 on c1 = c3;
explain shape plan select /*+ leading(t1 t3 t2) */ * from t1 left join t2 on c1 = c2 left join t3 on c1 = c3;

-- (t1 leftjoin t2  on (P12)) leftjoin t3 on (P23) = t1 leftjoin (t2  leftjoin t3 on (P23)) on (P12)
select /*+ leading(t2 t3 t1) SWAP_INPUT(t1) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;

-------- test outer join which can not swap
--  t1 leftjoin (t2  join t3 on (P23)) on (P12) != (t1 leftjoin t2  on (P12)) join t3 on (P23)
-- eliminated to inner join
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 join t3 on c2 = c3;
explain graph select /*+ leading(t1 t2 t3) */ * from t1 left join (select * from t2 join t3 on c2 = c3) on c1 = c2;

-- test semi join
explain shape plan select * from t1 where c1 in (select c2 from t2);
explain shape plan select /*+ leading(t2 t1) */ * from t1 where c1 in (select c2 from t2);

-- test anti join
explain shape plan select * from t1 where exists (select c2 from t2);
```

### ビューやエイリアスを使う場合 {#view--alias-scenarios}

エイリアスを使う場合は、そのエイリアスを独立したサブツリー全体として指定できます。各サブツリー内の結合順序は、SQL の記述順に従います。

```sql
mysql> explain shape plan select /*+ leading(alias t1) */ count(*) from t1 join (select c2 from t2 join t3 on t2.c2 = t3.c3) as alias on t1.c1 = alias.c2;
+--------------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                      |
+--------------------------------------------------------------------------------------+
| PhysicalResultSink                                                                   |
| --hashAgg[GLOBAL]                                                                    |
| ----PhysicalDistribute[DistributionSpecGather]                                       |
| ------hashAgg[LOCAL]                                                                 |
| --------PhysicalProject                                                              |
| ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = alias.c2)) otherCondition=()  |
| ------------PhysicalProject                                                          |
| --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
| ----------------PhysicalProject                                                      |
| ------------------PhysicalOlapScan[t2]                                               |
| ----------------PhysicalDistribute[DistributionSpecHash]                             |
| ------------------PhysicalProject                                                    |
| --------------------PhysicalOlapScan[t3]                                             |
| ------------PhysicalDistribute[DistributionSpecHash]                                 |
| --------------PhysicalProject                                                        |
| ----------------PhysicalOlapScan[t1]                                                 |
|                                                                                      |
| Hint log:                                                                            |
| Used: leading(alias t1)                                                              |
| UnUsed:                                                                              |
| SyntaxError:                                                                         |
+--------------------------------------------------------------------------------------+
```

## Ordered Hint {#ordered-hint}

<!-- Knowledge type: Feature description -->
<!-- Applicable scenario: Forcing the Join order to follow the SQL textual order -->

Ordered Hint は Leading Hint の特殊な形で、結合順序を SQL の記述順に固定します。

### 構文 {#syntax-1}

Ordered Hint の構文は `/*+ ORDERED */` です。`SELECT` キーワードの後に配置し、その直後に `SELECT` 文の残りの部分を記述します。

### 例 {#example}

次は、Ordered Hint の使用例です。

```sql
mysql> explain shape plan select /*+ ORDERED */ t1.c1 from t2 join t1 on t1.c1 = t2.c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t2]                                               |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalProject                                                    |
| --------------PhysicalOlapScan[t1]                                             |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t3]                                               |
|                                                                                |
| Hint log:                                                                      |
| Used: ORDERED                                                                  |
| UnUsed:                                                                        |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

### Leading Hint との優先順位 {#priority-relationship-with-leading-hint}

Ordered Hint と Leading Hint を同時に指定すると、Ordered Hint が優先されます。Leading Hint を指定していても、Ordered Hint があれば、クエリプランは Ordered Hint のルールに従って実行され、Leading Hint は無視されます。

次は、両方のヒントを同時に指定する例です。

```sql
mysql> explain shape plan select /*+ ORDERED LEADING(t1 t2 t3) */ t1.c1 from t2 join t1 on t1.c1 = t2.c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t2]                                               |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalProject                                                    |
| --------------PhysicalOlapScan[t1]                                             |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t3]                                               |
|                                                                                |
| Hint log:                                                                      |
| Used: ORDERED                                                                  |
| UnUsed: leading(t1 t2 t3)                                                      |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

## Leading Hint と Ordered Hint の比較 {#leading-hint-vs-ordered-hint-comparison}

<!-- Knowledge type: Comparison table -->
<!-- Applicable scenario: Choosing the appropriate Hint -->

| 比較項目 | Leading Hint | Ordered Hint |
| --- | --- | --- |
| 構文 | `/*+ LEADING(t1 t2 ...) */` | `/*+ ORDERED */` |
| 結合順序 | ヒント内に列挙したテーブルの順序に従います。 | SQL の `FROM` 句に記述したテーブルの順序に従います。 |
| 結合ツリーの形状の制御 | `{}` で明示的に指定できます。 | 形状は指定できず、左深木に固定されます。 |
| 柔軟性 | 高く、任意の形状の結合ツリーを指定できます。 | 低く、SQL の記述順にのみ従います。 |
| 同時に使った場合 | `UnUsed` 欄に表示されます。 | 優先されます。 |

## よくある質問（FAQ） {#frequently-asked-questions-faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenario: Hint not taking effect / Error troubleshooting -->

### Q1. Leading Hint が `UnUsed` 欄に表示され、`Used` 欄に表示されないのはなぜですか？（`EXPLAIN` の出力） {#q1-why-does-the-leading-hint-appear-in-unused-instead-of-used-in-explain}

通常、考えられる理由は次の二つです。

- Leading Hint で指定した結合順序が元の SQL と意味的に等価でない（たとえば、外部結合で順序を入れ替えられない場合）。
- 現在のバージョンがその機能をまだサポートしていない。

この場合、Doris は通常の処理でプランを生成するため、クエリは引き続き正常に実行できます。

### Q2. `SyntaxError` 欄にテーブルが見つからないと表示されたら、どうすればよいですか？ {#q2-what-should-i-do-if-syntaxerror-reports-that-a-table-cannot-be-found}

`SyntaxError` は、ヒント自体に構文エラーがあることを示します。たとえば、`leading(t2 t3)` で指定した `t3` が SQL の `FROM` 句にない場合です。ヒントのテーブル名またはエイリアスが、SQL で実際に使われている名前と一致しているか確認してください。

### Q3. Ordered Hint と Leading Hint を同時に使うと、どちらが適用されますか？ {#q3-which-one-takes-effect-when-ordered-hint-and-leading-hint-are-used-at-the-same-time}

Ordered Hint のほうが優先順位は高くなります。両方を指定すると、クエリは Ordered Hint に従って実行され（結合順序は SQL の記述順に従います）、Leading Hint は `UnUsed` 欄に表示されます。

### Q4. 既定で生成される結合ツリーの形状は何ですか？ 変更するにはどうすればよいですか？ {#q4-what-shape-of-join-tree-is-generated-by-default-how-do-i-adjust-it}

波括弧を使わない場合、既定では左深木が生成されます。右深木、Bushy 木、ジグザグ木を生成するには、波括弧 `{}` で形状を明示的に指定します。Oracle のように左深木から段階的に入れ替える必要はありません。

### Q5. ヒントのテーブル名は完全修飾名で指定する必要がありますか？ {#q5-do-the-table-names-in-a-hint-need-to-be-fully-qualified}

完全修飾名で指定する必要はありません。ヒントのテーブル名またはエイリアスは、現在のクエリの `FROM` 句で使われている名前と一致していれば十分です。データベース名を接頭辞として付ける必要はありません。

## まとめ {#summary}

Leading Hint は、結合順序を手動で制御するための強力な機能で、本番環境のチューニングで広く使われています。適切に使えば、運用時に必要な結合順序の調整に対応でき、システムの動作をより柔軟に制御できます。Ordered Hint は Leading Hint の特殊な形で、現在のワークロードの結合順序を SQL の記述順に固定します。使用する際は、他のヒントとの優先順位に注意してください。
