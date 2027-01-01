---
{
    "title": "Doris Operator の概要",
    "sidebar_label": "概要",
    "language": "ja",
    "description": "Doris Operator の基本概念、対象範囲、ユースケース、機能の限界を紹介します。",
    "keywords": ["Doris Operator", "Kubernetes", "DorisCluster", "DorisDisaggregatedCluster", "Kubernetes 上への Doris のデプロイ"]
}
---

[Doris Operator](https://github.com/apache/doris-operator) は、Apache Doris 公式の Kubernetes Operator です。Doris の運用で培われた知見と Kubernetes ネイティブのリソース管理を組み合わせることで、Kubernetes 上での Doris のデプロイと運用を簡素化し、効率と使いやすさを高めます。

Doris Operator は、CustomResourceDefinitions（CRDs）を通じて Kubernetes API を拡張します。Doris のカスタムリソースを送信すると、Operator は対応する `StatefulSet`、`Service`、`PersistentVolumeClaim` などの Kubernetes リソースを作成・維持します。一部のシナリオでは、ノードの登録、デコミッション、クリーンアップなどを Doris のメタデータレベルで実行します。

このドキュメントでは、Doris Operator の位置づけ、管理対象、適したユースケースを説明します。まず、Doris Operator の全体像を正しく把握するために読んでください。インストールとデプロイの手順については、コンピュート・ストレージ一体型モードと分離型モードのデプロイドキュメントを参照してください。

## Doris Operator を使う理由 {#why-use-doris-operator}

Kubernetes 上に Doris をデプロイするには、複数のコンポーネントを連携させ、サービスディスカバリ、設定のマウント、ストレージのバインド、ノード登録、スケーリング、ヘルスチェックを調整する必要があります。クラスターが大きくなったり、環境が複雑になったりすると、これらのリソースを手動で管理する場合は設定が分散し、運用手順が増え、状態を追跡しにくくなります。

Doris Operator を使うと、Doris のカスタムリソースでクラスターの望ましい状態を宣言的に記述できます。Operator は次の機能を提供します。

- 単一のリソースでクラスターのトポロジーを記述できます。
- `StatefulSet`、`Service`、PVC、および関連リソースを自動で作成・維持します。
- コンポーネントの起動や変更を、依存関係に応じた順序で実行します。
- コンポーネントの状態を CR の `status` に集約します。
- 設定変更、スケーリング、ローリングアップデートなど、一般的な運用操作をサポートします。
- 一部のシナリオでは、ノードの登録、デコミッション、クリーンアップを Doris のメタデータレベルで実行します。

## 動作の仕組み {#how-it-works}

Doris Operator は、CRDs を通じて Kubernetes API を拡張します。`kubectl`、Helm、またはその他のリリースツールで Doris のクラスターリソースを送信すると、Operator はそのリソースを監視し、`StatefulSet`、`Service`、`PersistentVolumeClaim` などの Kubernetes ネイティブリソースに変換します。

![Doris Operator の動作の仕組み](/images/doris-operator/mermaid/01-overview-how-doris-operator-works.jpg)

この仕組みでは、ユーザーが望ましい状態を管理し、Operator が実際の状態をその目標に近づけるよう継続的に調整します。

## アーキテクチャ {#architecture}

Doris Operator のアーキテクチャは、コントロールプレーンとデータプレーンの二つの層に分けて考えられます。コントロールプレーンには、Doris Operator、Reconciler、オプションの Webhook ロジック、ステータス集約機能が含まれます。コントロールプレーンは Doris のカスタムリソースを監視し、実際の状態を望ましい状態に近づけるよう調整します。データプレーンには、`StatefulSet`、`Service`、PVC、HPA、Doris の Pod などの Kubernetes ネイティブリソースが含まれ、実際の Doris コンポーネントはこの層で動作します。

![Doris Operator のアーキテクチャの各層](/images/doris-operator/mermaid/02-architecture-layers.jpg)

ユーザーが `kubectl`、Helm、またはその他のリリースツールで Doris のカスタムリソースを送信すると、Kubernetes API Server が望ましい状態を保存します。Doris Operator はリソースの変更を監視して Reconcile 処理を実行し、基盤となる Kubernetes リソースを作成または更新します。この階層構造により、多数の低レベルリソースを直接管理する複雑さが減り、Doris のデプロイを標準的な Kubernetes プラットフォームに適合させられます。

## サポートするクラスターリソース {#supported-cluster-resources}

Doris Operator が主にサポートするクラスターリソースは、次の二種類です。

| リソース | デプロイモード | 主なコンポーネント | 代表的なユースケース |
| --- | --- | --- | --- |
| `DorisCluster` | コンピュート・ストレージ一体型 | FE、BE、CN、Broker | 標準的な Doris クラスターをシンプルな運用モデルでデプロイする場合 |
| `DorisDisaggregatedCluster` | コンピュート・ストレージ分離型 | MetaService、FE、ComputeGroup | 柔軟にスケーリングできるコンピュートグループや、コンピュートリソースの分離が必要なワークロード |

- `DorisCluster` は、コンピュート・ストレージ一体型のデプロイに使用します。単一のリソースで、FE、BE、CN、Broker のイメージ、レプリカ数、リソース、ストレージ、設定、アクセス方法を記述できます。
- `DorisDisaggregatedCluster` は、コンピュート・ストレージ分離型のデプロイに使用します。クラスターを MetaService、FE、および一つ以上の ComputeGroup に分割します。それぞれを独立して設定・運用できます。

## 管理対象 {#managed-objects}

ユーザーの視点から見ると、Doris Operator が主に管理する対象は次のとおりです。

| オブジェクト | 説明 |
| --- | --- |
| Doris のカスタムリソース | `DorisCluster` や `DorisDisaggregatedCluster` で表すクラスターの望ましい状態 |
| `StatefulSet` | Doris コンポーネントの Pod のレプリカ数、安定したネットワーク ID、ローリングアップデート |
| `Service` | 内部通信と外部からのアクセス |
| PVC | ステートフルなコンポーネントの永続ストレージ |
| `ConfigMap` / `Secret` | 設定、認証情報、外部依存関係に関する情報 |
| HPA | 対応するコンポーネントの自動スケーリング |
| `status` | コンポーネントの状態、可用性、クラスターの健全性 |

## デプロイモードの選び方 {#choosing-a-deployment-mode}

Kubernetes 上に初めて Doris をデプロイする場合は、通常、コンピュート・ストレージ一体型モードから始めます。柔軟にスケーリングできるコンピュートグループ、コンピュートリソースの分離、またはオブジェクトストレージを基盤とするアーキテクチャが明確に必要な場合は、コンピュート・ストレージ分離型モードを選択します。

| 要件 | 推奨するリソース |
| --- | --- |
| 標準的な Doris クラスターをすばやくデプロイする | `DorisCluster` |
| 把握すべき概念を絞って検証する | `DorisCluster` |
| ワークロードごとに異なるコンピュートリソースを使う | `DorisDisaggregatedCluster` |
| コンピュートリソースをより柔軟にスケーリングする | `DorisDisaggregatedCluster` |
| オブジェクトストレージと FoundationDB の利用をすでに予定している | `DorisDisaggregatedCluster` |

## 機能の限界 {#capability-boundaries}

Doris Operator は、Doris クラスターのリソースとライフサイクルの管理に特化しています。Doris のデータベースレベルの管理機能を置き換えるものではありません。

次の項目は直接の管理対象外です。

- データベース、テーブル、パーティション、インデックスなどの SQL オブジェクト。
- データのインポートやエクスポート、ワークロードのオーケストレーションポリシー。
- ユーザー権限モデルの設計。
- あらゆる障害からの自動復旧。
- Kubernetes、ストレージ、ネットワークに関するすべての問題の完全な抽象化。

クラスターが正常に動作していない場合は、Operator のステータス、Kubernetes リソースの状態、Doris コンポーネントのログを突き合わせて、問題箇所を特定する必要があります。

## 次のステップ {#next-steps}

Doris Operator の利用を始める場合は、以下のドキュメントを順に読んでください。特定の問題を調査している場合は、該当するページを直接参照してください。

| 目的 | 推奨ドキュメント |
| --- | --- |
| コントロールプレーン、データプレーン、Reconcile モデルを理解する | [Doris Operator のアーキテクチャ](./architecture) |
| Doris のカスタムリソースと `StatefulSet`、`Service`、PVC などのリソースとの対応関係を理解する | [Doris Operator のリソースモデル](./resource-model) |
| 作成、スケーリング、設定変更、削除時の動作を理解する | [Doris Operator のライフサイクル管理](./lifecycle) |
| ステータスフィールドとトラブルシューティングの進め方を理解する | [Doris Operator のステータスとトラブルシューティング](./status-and-troubleshooting) |
| Doris Operator をアップグレードする、または直前のバージョンに戻す | [Doris Operator のアップグレード](../upgrade-operator.md) |
