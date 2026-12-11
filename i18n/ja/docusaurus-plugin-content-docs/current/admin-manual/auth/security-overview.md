---
{
    "title": "セキュリティの概要",
    "language": "ja",
    "description": "Apache Doris のエンタープライズ向けセキュリティ機能の概要。認証、RBAC と Ranger による認可、行・列レベルのアクセス制御、データマスキング、SSL による通信の暗号化、監査ログ、UDF のセキュリティ、サードパーティパッケージの管理を取り上げます。"
}
---

<!-- Knowledge type: Concept overview + Architecture selection decision -->
<!-- Applicable scenarios: Security architecture planning / Authentication and authorization solution selection / Security compliance review -->

Apache Doris は、エンタープライズ向けデータプラットフォームに必要な認証、認可、データ保護、通信の暗号化、操作履歴の監査・追跡を包括的にサポートします。このドキュメントでは、利用シナリオを起点として、Doris のセキュリティアーキテクチャの全体像、基本概念、認証・認可の仕組みを説明します。管理者がセキュリティ対策をすばやく策定できるよう、各機能のドキュメントも案内します。

## 適用シナリオ {#applicable-scenarios}

| シナリオ | 主な機能 | 参照ドキュメント |
| --- | --- | --- |
| ユーザーの一元管理（企業の LDAP/AD との連携） | LDAP 認証 | [LDAP による認証](./authentication/ldap) |
| 内部ユーザーとパスワードポリシーの管理 | 組み込み認証、パスワードポリシー、許可リスト | [組み込み認証](./authentication/internal) |
| 複数のチームでクラスターを共有し、ロールに基づいて権限を付与 | RBAC、ロール | [組み込み認可](./authorization/internal) |
| ビッグデータエコシステム全体での権限の一元管理 | Apache Ranger との連携 | [Ranger による認可](./authorization/ranger) |
| 機密データの保護（行・列レベルのアクセス制御、マスキング） | データアクセス制御 | [データアクセス制御](./authorization/data) |
| クライアントと FE 間の通信の暗号化 | MySQL プロトコルの SSL、FE の HTTPS | [MySQL プロトコルの SSL](./certificate)、[FE の HTTPS 設定](./fe-certificate) |
| 対応する FE/BE の内部 RPC の暗号化（Doris 5.0+） | ノード証明書による認証、gRPC/BRPC およびブロッキング Thrift の mTLS | [相互 TLS による内部 RPC の暗号化](./private-rpc-tls.md) |
| 監査やコンプライアンス確認のための操作履歴の追跡 | 監査ログ | [監査ログ](../audit-plugin) |
| データの暗号化と復号 | 暗号化関数 | [データ暗号化関数](./encryption-function) |
| AWS へのデプロイと IAM との連携 | AWS の認証と認可 | [AWS の認証と認可](./integrations/aws-authentication-and-authorization) |

## セキュリティ機能の概要 {#security-capability-overview}

<!-- Knowledge type: Capability list -->

Doris は、以下の仕組みを通じて、ユーザーの識別、認可、データ、通信、監査の五つの側面からデータのセキュリティを管理します。

| セキュリティの分野 | 機能 | 説明 |
| --- | --- | --- |
| 認証 | 組み込み認証 | Doris はユーザー名とパスワードによる認証を備えており、パスワードポリシーをカスタマイズできます。 |
| 認証 | LDAP 認証 | LDAP サービスでユーザーの認証情報を一元管理することで、アクセス制御を簡素化し、システムのセキュリティを強化します。 |
| 認可 | ロールベースのアクセス制御（RBAC） | ユーザーのロールと権限に基づいて、データベースリソースへのアクセスや操作を制限します。 |
| 認可 | Ranger による認可 | Apache Ranger と連携して認可を一元化し、きめ細かなアクセス制御ポリシーを適用します。 |
| データ保護 | データの暗号化とマスキング | テーブル内のデータを暗号化およびマスキングし、不正アクセスによる機密データの漏えいを防ぎます。 |
| データ保護 | きめ細かなアクセス制御 | ルールに基づいて行・列レベルのアクセス権限を設定します。 |
| 通信のセキュリティ | SSL 暗号化プロトコル | クライアントと Doris サーバー間の通信を保護し、データの盗聴や改ざんを防ぎます。 |
| 監査・追跡 | 監査ログ | ユーザーのログイン、クエリ、データの変更など、すべての操作を記録し、事後監査や問題の追跡を可能にします。 |
| 拡張機能のセキュリティ | Java UDF のセキュリティ | root 管理者は、操作の安全性を確保し、データの削除やシステムの破壊などのリスクの高い操作を防ぐため、ユーザーが作成した UDF の実装を確認する必要があります。 |
| 拡張機能のセキュリティ | サードパーティパッケージの管理 | JDBC Catalog や UDF などの機能でサードパーティパッケージを導入する場合、管理者は入手元が安全で信頼できることを確認する必要があります。依存パッケージは公式の配布元または信頼できるコミュニティからのみ入手してください。 |

## 基本概念 {#core-concepts}

<!-- Knowledge type: Concept overview -->

Doris の認可システムは、MySQL の認可の仕組みをモデルにしています。行レベルのきめ細かなアクセス制御、ロールベースのアクセス制御、許可リストに対応しています。以下の四つの基本概念を理解すると、Doris の認証・認可モデルを把握しやすくなります。

### ユーザー識別子 {#user-identity}

認可システムでは、ユーザーをユーザー識別子で識別します。ユーザー識別子は `username` と `host` の二つの要素で構成されます。

- `username` はユーザー名で、英字（大文字・小文字）で構成されます。
- `host` はユーザーの接続元 IP アドレスです。

ユーザー識別子は `username@'host'` と表記します。これは、ユーザー `username` の接続元が `host` であることを示します。

ユーザー識別子は `username@['domain']` と表記することもできます。この場合、`domain` はドメイン名であり、DNS で IP アドレスの集合に名前解決できます。最終的には `username@'host'` の集合として表されます。以降では `username@'host'` の表記を使用します。

### 権限 {#privilege}

権限はノード、データカタログ、データベース、またはテーブルに対して設定します。許可される操作は権限の種類によって異なります。

### ロール {#role}

Doris では、任意の名前でロールを作成できます。ロールは権限の集合です。新しく作成したユーザーにロールを割り当てると、そのロールの権限がユーザーに自動的に付与されます。ロールの権限を後から変更すると、そのロールが割り当てられているすべてのユーザーの権限に変更が反映されます。

### ユーザー属性 {#user-property}

ユーザー属性はユーザーに直接ひも付きます。そのため、`user@'192.%'` と `user@['domain']` は同じユーザー属性を共有します。これらの属性はユーザー `user` に属し、`user@'192.%'` と `user@['domain']` の両方に適用されます。

ユーザー属性には、ユーザーごとの最大接続数やデータロード用のクラスター設定などが含まれます。

## 認証・認可の仕組み {#authentication-and-authorization-framework}

<!-- Knowledge type: Architecture selection decision -->
<!-- Applicable scenarios: Authentication and authorization solution selection -->

Apache Doris にログインする際は、**認証**と**認可**の二つの処理が行われます。

- **認証**では、ユーザーが提示する情報（ユーザー名、クライアントの IP アドレス、パスワードなど）に基づいてユーザーの身元を確認します。認証に成功すると、ユーザーはシステム内のユーザー識別子に対応付けられます。
- **認可**では、認証で得られたユーザー識別子と、それに対応する権限に基づいて、ユーザーが要求した操作を実行できるか確認します。

Doris では、認証方式として **組み込み認証** と **LDAP 認証** を、認可方式として **RBAC による組み込み認可** と **Apache Ranger による外部認可** をサポートしています。認証方式と認可方式は自由に組み合わせられます。たとえば、認証に LDAP を使い、認可に Ranger を使うことができます。

よく使われる組み合わせと適用シナリオを以下に示します。

| 認証方式 | 認可方式 | 適用シナリオ |
| --- | --- | --- |
| 組み込み認証 | 組み込み RBAC | 外部依存関係なしでスタンドアロンにデプロイする小規模から中規模のクラスター。 |
| LDAP 認証 | 組み込み RBAC | 企業の LDAP/AD と連携し、認可モデルは Doris で管理する構成。 |
| 組み込み認証 | Apache Ranger | 既存の Ranger 環境を利用して、ビッグデータエコシステム全体で権限を一元管理する構成。 |
| LDAP 認証 | Apache Ranger | ユーザーの識別情報を統合し、認可を一元化して監査を可能にする、エンタープライズ向けのベストプラクティス。 |

## 関連ドキュメント {#section-navigation}

<!-- Knowledge type: Document index -->

Doris のセキュリティ機能の詳細は、トピックごとに以下のドキュメントを参照してください。

| トピック | ドキュメント |
| --- | --- |
| 組み込み認証（パスワードポリシー、許可リスト、パスワードを忘れた場合の対応） | [組み込み認証](./authentication/internal) |
| LDAP 認証 | [LDAP による認証](./authentication/ldap) |
| 組み込み RBAC による認可（権限の種類、権限の階層、ロール） | [組み込み認可](./authorization/internal) |
| 行・列レベルのアクセス権限とデータマスキング | [データアクセス制御](./authorization/data) |
| Apache Ranger による認可の一元管理 | [Ranger による認可](./authorization/ranger) |
| 監査ログ | [監査ログ](../audit-plugin) |
| MySQL プロトコルの SSL による通信の暗号化 | [MySQL プロトコルの SSL](./certificate) |
| FE の HTTP/HTTPS 通信の暗号化 | [FE の HTTPS 設定](./fe-certificate) |
| FE/BE の内部 RPC の相互 TLS（Doris 5.0+） | [相互 TLS による内部 RPC の暗号化](./private-rpc-tls.md) |
| 暗号化関数 | [データ暗号化関数](./encryption-function) |
| クラウドプロバイダーとの連携（AWS） | [AWS の認証と認可](./integrations/aws-authentication-and-authorization) |
