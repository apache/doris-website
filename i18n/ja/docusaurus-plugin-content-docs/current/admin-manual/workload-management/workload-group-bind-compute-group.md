---
{
    "title": "Workload Group を Compute Group にバインドしてワークロード間のリソースを分離する",
    "sidebar_label": "Workload Group を Compute Group にバインドする",
    "language": "ja",
    "description": "Apache Doris で Workload Group を特定の Compute Group にバインドし、ワークロードごとにリソースクォータを個別に管理する方法を説明します。ストレージ・コンピュート分離型と一体型の両方のアーキテクチャに対応しています。",
    "keywords": ["Workload Group", "Compute Group", "Resource Group", "リソース分離", "マルチテナンシー", "リソース管理", "ストレージ・コンピュート分離"]
}
---

<!-- Knowledge type: Concept + Procedure -->

## Workload Group を Compute Group にバインドする理由 {#why-bind-workload-group-to-compute-group}

Doris では、**Compute Group** を使ってクラスタ内の BE ノードを論理的にグループ化できます。これにより、独立したサブクラスタを構成し、ワークロード間でコンピュートリソースを分離できます。

以前のバージョンでは、**Workload Group がすべての Compute Group に適用されていた**ため、異なるワークロードでも同じリソースクォータ設定を共有する必要がありました。例えば、次のようなケースです。

- ワークロード A とワークロード B がそれぞれ Workload Group を作成し、リソースクォータの合計がすでに 100% に達していました。
- ワークロード A は Workload Group を追加で作成できませんでした。
- 両ワークロードで必要な Workload Group の設定は大きく異なっていましたが、従来の仕組みではワークロードごとに個別に管理できませんでした。

この問題に対応するため、現行バージョンでは **Workload Group を Compute Group にバインドする仕組み**が導入されました。これにより、Compute Group ごとに独立した Workload Group 設定を管理できます。

## Compute Group と Resource Group の関係 {#relationship-between-compute-group-and-resource-group}

<!-- Knowledge type: Concept definition -->

| アーキテクチャの種類 | 対応する概念 | 説明 |
|---------|---------|------|
| ストレージ・コンピュート分離型 | Compute Group | 独立したサブクラスタに分割するための論理単位 |
| ストレージ・コンピュート一体型 | Resource Group | Compute Group と機能的に同等 |

リソース管理では、両者を論理的に同等の概念として扱えます。**このドキュメントで説明する Workload Group と Compute Group のバインドに関する仕様は、すべてストレージ・コンピュート分離型と一体型の両方に適用されます。**

## 仕組み {#how-it-works}

<!-- Knowledge type: Concept -->

### 以前のバージョンの設計 {#design-in-earlier-versions}

クラスタに Compute Group A（ワークロード A 用）と Compute Group B（ワークロード B 用）があり、Workload Group `group_a` と `group_b` のリソースクォータの合計が 100% であるとします。

以前のバージョンでは、次の図のように、`group_a` と `group_b` は Compute Group の境界に関係なく、**すべての BE ノード**に適用されていました。

![以前のバージョンでは Workload Group がクラスタ全体に適用される](/images/wg_bind_cg1.png)

その結果、次のような問題がありました。

- ワークロード A が `group_a` を作成した時点でリソースクォータが上限に達し、Workload Group を追加で作成できませんでした。
- 両ワークロードの Workload Group 設定が互いに影響するため、ワークロードごとに異なる設定を管理するのが困難でした。

### 現行バージョンの設計 {#design-in-the-current-version}

現行バージョンでは、Workload Group を特定の Compute Group にバインドできます。次の図のように、**各 Compute Group は独立した Workload Group 設定を持ちます**。

![現行バージョンでは Workload Group が Compute Group ごとに分離される](/images/wg_bind_cg2.png)

## 使用方法 {#usage}

<!-- Knowledge type: Procedure -->

:::tip デフォルトの Compute Group
Doris では、新しい BE ノードを追加する際に所属先を指定しないと、そのノードはデフォルトの Compute Group に自動的に割り当てられます。

| アーキテクチャの種類 | デフォルトの Compute Group 名 |
|---------|----------------------|
| ストレージ・コンピュート分離型 | `default_compute_group` |
| ストレージ・コンピュート一体型 | `default` |
:::

:::caution アーキテクチャによる `FOR` 句の動作の違い
- **Cloud モード（ストレージ・コンピュート分離型）**では、CREATE / ALTER / DROP WORKLOAD GROUP で `FOR <compute_group>` 句の明示的な指定が**必須**です。省略すると、`Must specify compute group via 'FOR <compute_group>' in cloud mode.` というエラーが返されます。
- **非 Cloud モード（ストレージ・コンピュート一体型）**では、`FOR <compute_group>` 句は省略できます。この句の値は Resource Group（Tag）を指します。指定方法を統一するため、Cloud モードと同じ構文を使用します。省略した場合は、デフォルトの Resource Group（`default`）が使用されます。
:::

### Workload Group を作成する {#create-a-workload-group}

**特定の Compute Group にバインドする場合**

```sql
CREATE WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='10%');
```

**Compute Group を指定しない場合（非 Cloud モードのみ。デフォルトの Resource Group にバインドされます）**

```sql
CREATE WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='10%');
```

### Workload Group を削除する {#drop-a-workload-group}

**特定の Compute Group から削除する場合**

```sql
DROP WORKLOAD GROUP group_a FOR compute_group_a;
```

**Compute Group を指定しない場合（非 Cloud モードのみ。デフォルトの Resource Group から削除されます）**

```sql
DROP WORKLOAD GROUP group_a;
```

### Workload Group のプロパティを変更する {#alter-workload-group-properties}

**特定の Compute Group 内にある Workload Group のプロパティを変更する場合**

```sql
ALTER WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='20%');
```

**Compute Group を指定しない場合（非 Cloud モードのみ。デフォルトの Resource Group 内にある Workload Group のプロパティが変更されます）**

```sql
ALTER WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='20%');
```

:::note
`ALTER` 文で変更できるのは Workload Group のプロパティだけです。**Workload Group と Compute Group のバインド先は変更できません。**
:::

### Workload Policy から Workload Group を参照する {#referencing-a-workload-group-from-a-workload-policy}

`workload_group` は、[CREATE WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY) / [ALTER WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-POLICY) で Workload Group を指定するプロパティです。Workload Group は Compute Group に所属するため、プロパティの値は次のルールに従う必要があります。

- **Cloud モード（ストレージ・コンピュート分離型）**では、次の例のように、完全修飾形式 `<compute_group>.<workload_group>` で指定する必要があります。

    ```sql
    CREATE WORKLOAD POLICY p1 CONDITIONS(query_time > 3000) ACTIONS(cancel_query)
    PROPERTIES('workload_group'='compute_group_a.wg1');
    ```

- **非 Cloud モード（ストレージ・コンピュート一体型）**では、`<workload_group>`（デフォルトの Resource Group）と `<resource_group>.<workload_group>` のどちらの形式も使用できます。

## 注意事項 {#notes}

<!-- Knowledge type: Constraints and limitations -->

1. **バインド先の変更は不可**。Workload Group が所属する Compute Group は作成時に確定し、別の Compute Group には移動できません。

2. **アップグレード時の動作**。以前のバージョンから現行バージョンにアップグレードすると、既存の Workload Group をもとに、システムが Compute Group ごとに同じ名前で異なる ID を持つ新しい Workload Group を自動作成します。例えば、以前のバージョンに Compute Group が二つあり、`group_a` が存在していた場合、アップグレード後は各 Compute Group に `group_a` という名前の新しい Workload Group が作成されます。どの Compute Group にも所属していなかった元の `group_a` は自動的に削除されます。

3. **権限管理は従来どおり**。Workload Group の権限チェックは引き続き Workload Group 名に基づいて行われ、管理方法も以前のバージョンと同じです。

4. **`normal` Workload Group のライフサイクル**。Doris には `normal` という名前のデフォルトの Workload Group があります。Compute Group を作成すると、システムは対応する `normal` Workload Group を自動的に作成します。Compute Group を削除すると、対応する `normal` Workload Group も自動的に削除されます。`normal` Workload Group のライフサイクル全体はシステムが管理するため、手動操作は不要です。
