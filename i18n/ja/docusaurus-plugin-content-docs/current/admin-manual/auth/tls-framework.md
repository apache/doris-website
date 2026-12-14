---
{
    "title": "TLS フレームワークの設定",
    "language": "ja",
    "description": "Apache Doris の TLS フレームワークの設定仕様を説明します。フレームワークが定める設定名、デフォルト値、対象コンポーネント、拡張時の指針を記載しています。",
    "keywords": [
        "Doris TLS フレームワーク",
        "enable_tls",
        "tls_verify_mode",
        "mTLS",
        "TLS 設定"
    ]
}
---

<!-- Knowledge type: Configuration parameters / Extension contract -->
<!-- Applicable scenarios: TLS module integration / Configuration compatibility -->

このドキュメントでは、Apache Doris の TLS フレームワークで互換性を保つための設定仕様を説明します。

:::note
このフレームワークは Apache Doris 4.1.4 から利用できます。4.0 では、これらの統一 TLS 設定は利用できません。
:::

オープンソース版の Doris パッケージには、TLS と証明書ベースの認証に関するフレームワーク、設定項目、設定の解析機能、拡張ポイントが含まれています。ただし、TLS のランタイム実装は一部のプロトコルに限られます。標準のオープンソースビルドで、対応する実装がないプロトコルの TLS を有効にすると、TLS モジュールが必要であることを示すエラーが発生します。

Apache Doris 5.0 以降のオープンソースビルドでは、内部通信の gRPC/BRPC とブロッキング方式の Thrift に組み込みの相互 TLS が用意されています。証明書の準備、上書きが必要な設定、各コンポーネントで足並みをそろえて有効化する手順、プロトコルの制限については、[相互 TLS による内部 RPC の暗号化](./private-rpc-tls.md)を参照してください。

以下に示す設定名、デフォルト値、意味はフレームワークで定められています。独自の TLS モジュールを実装する場合は、互換性を保つために、このフレームワークと設定項目を使用してください。証明書の読み込み、TLS コンテキストの作成、ハンドシェイクの動作、証明書の再読み込み、プロトコル固有のピア検証などの詳細は、TLS モジュール側で実装できます。

## 設定リファレンス {#configuration-reference}

以下の設定項目はすべて省略可能で、省略時は表に示すデフォルト値が適用されます。対象に応じて、FE の `fe.conf`、BE の `be.conf`、または Cloud Meta Service/Recycler コンポーネントの設定ファイルに指定してください。FE の `tls_cert_based_auth_ignore_password` は動的に変更できます。それ以外は起動時に適用されるため、設定を変更したら対象のプロセスを再起動してください。対象プロトコルで TLS を有効にする前に、モジュールをデプロイし、動作を検証してください。

| 設定項目 | 型 | 対象コンポーネント | デフォルト値 | 説明 | 備考 |
| --- | --- | --- | --- | --- | --- |
| `enable_tls` | Boolean | FE、BE、Cloud | `false` | プロセスで統一 TLS フレームワークを有効にします。 | `true` の場合、`tls_excluded_protocols` で除外されていないプロトコルでは、モジュールが提供する TLS 実装の使用が前提となります。関連するすべての Doris コンポーネントで、互換性のある TLS 設定を使用する必要があります。 |
| `tls_verify_mode` | String | FE、BE、Cloud | `verify_peer` | 証明書の検証方法を指定します。指定できる値は `verify_none`、`verify_peer`、`verify_fail_if_no_peer_cert` です。 | [TLS 検証モード](#tls-verification-modes)を参照してください。 |
| `tls_certificate_path` | String | FE、BE、Cloud | 空 | コンポーネントが TLS サーバーまたはクライアントとして動作する際に使用する証明書のパスです。 | フレームワークの仕様では PEM 形式の証明書を想定しています。TLS モジュールは、リーフ証明書のみ、または証明書チェーン全体を含む PEM ファイルに対応できます。 |
| `tls_private_key_path` | String | FE、BE、Cloud | 空 | `tls_certificate_path` の証明書に対応する秘密鍵のパスです。 | フレームワークの仕様では PEM 形式の秘密鍵を想定しています。 |
| `tls_private_key_password` | String | FE、BE、Cloud | 空 | 秘密鍵ファイルのパスワードです。 | Base64 エンコードせず、パスワードの文字列をそのまま指定します。 |
| `tls_ca_certificate_path` | String | FE、BE、Cloud | 空 | ピア証明書の検証に使用する CA 証明書または CA 証明書バンドルのパスです。 | フレームワークの仕様では PEM 形式の CA 証明書を想定しています。この値が空で、利用条件が許せば、TLS モジュールはシステムまたは JDK のデフォルトのトラストストアも使用できます。 |
| `tls_cert_refresh_interval_seconds` | Integer | FE、BE、Cloud | `3600` | 証明書ファイルの再読み込みが必要かどうかを確認する間隔です。単位は秒です。 | フレームワークがこの間隔を設定項目として公開し、実際の再読み込み処理は TLS モジュールが実装します。 |
| `tls_excluded_protocols` | String | FE、BE、Cloud | 空 | TLS を使用しないプロトコル名をカンマで区切ったリストです。名前の照合では大文字と小文字を区別しません。 | 指定できるプロトコル名は、コンポーネントと TLS モジュールによって異なります。オープンソースのフレームワークでは、`thrift`、`mysql`、`http`、`arrowflight`、`brpc`、`bdbje` などのセレクターを予約しています。使用する実装がサポートするセレクターのみを指定してください。 |
| `tls_peer_cert_required_san_dns` | String | FE、BE、Cloud | 空 | 指定したプライベートプロトコルで、ピア証明書のサブジェクト代替名（SAN）に含まれる DNS 名に適用する許可リストです。 | 構文は `<protocol>=<dns1>,<dns2>;...` です。この設定仕様は、ピア証明書に基づいて接続の可否を制御する必要があるモジュール向けに予約されています。 |
| `tls_cert_based_auth_ignore_password` | Boolean | FE | `false` | 証明書ベースの認証に成功した後で、パスワード検証を省略できるようにします。 | FE のユーザー認証処理にのみ影響します。有効にするとパスワードによる保護が弱まるため、TLS モジュールが必要な証明書認証を実装している環境でのみ使用してください。 |

## TLS 検証モード {#tls-verification-modes}

| モード | クライアント側 | サーバー側 | 用途 |
| --- | --- | --- | --- |
| `verify_none` | サーバー証明書を検証しません。 | クライアント証明書を検証しません。 | 証明書の検証を行わず、TLS による暗号化のみを必要とする環境向けです。 |
| `verify_peer` | サーバー証明書を検証します。 | クライアント証明書を要求しません。 | 一方向の TLS 検証向けです。この設定では mTLS は必須ではありません。 |
| `verify_fail_if_no_peer_cert` | サーバー証明書を検証します。 | クライアント証明書を要求し、検証します。 | 双方の証明書を検証する必要がある mTLS 環境向けです。 |

## オープンソースビルドでのフレームワークの動作 {#framework-behavior-in-the-open-source-build}

オープンソースのフレームワークは、設定の定義と拡張ポイントを提供します。`enable_tls` が `false` の場合、デフォルトのプロバイダーは従来どおり平文で通信します。

`enable_tls` が `true` の場合、プロトコルの起動やチャネルの作成は TLS フレームワークを経由します。プライベート RPC プロバイダーを組み込んだビルドでは、そのプロバイダーがサポートする内部プロトコルで TLS を使用できます。対象のプロトコルに対応する TLS 実装がない場合、オープンソース版のデフォルト実装は、そのプロトコルの TLS の起動を拒否し、TLS モジュールが必要であることを示すエラーを返します。

上の表は、設定の互換性を保つための仕様を示しています。標準のオープンソースパッケージで TLS を有効にするための詳細な運用手順は、別途確認が必要です。

## 5.0 での Iceberg PME 向けプライベート RPC {#private-rpc-for-iceberg-pme-in-50}

Iceberg PME で暗号化されたデータの読み取りは Doris 5.0.0 でサポートされる予定で、バージョンがそろった FE/BE パッケージに組み込まれたプライベート RPC プロバイダーが必要です。FE から BE へ実行フラグメントを送る RPC と、BE が FE からスプリットを取得する RPC の両方で、信頼できる証明書を使用した相互 TLS が必要です。プロバイダーの初期実装では静的な証明書を使用し、ピア証明書の検証を必須とし、Thrift はブロッキング方式を使用します。除外するプロトコルの設定と有効化の手順は、[Iceberg の暗号化データの読み取り（PME）](../../lakehouse/catalogs/iceberg-catalog/iceberg-encryption.md#1-configure-private-mutual-tls)を参照してください。

REST Catalog、KMS、オブジェクトストレージ、公開 SQL/HTTP の TLS 設定は、このプライベートプロバイダーの対象外です。これらの接続と認証は個別に設定します。

## 実装上の指針 {#implementation-guidance}

カスタム TLS モジュールを実装する場合は、次のルールに従ってください。

- このドキュメントに記載された設定名と意味を使用してください。同じ TLS の動作には、ここで定めた設定名を使用します。
- FE、BE、Cloud で共通する設定項目は、どのコンポーネントでも同じように動作させてください。
- `tls_excluded_protocols` の指定に従い、TLS モジュールで処理するプロトコルをユーザーが選べるようにしてください。
- サーバー側とクライアント側の両方で、`tls_verify_mode` に従って一貫した検証を行ってください。
- 証明書の再読み込みをサポートする場合は、`tls_cert_refresh_interval_seconds` を再読み込みの要否を確認する間隔として使用してください。
- ピア証明書の DNS SAN に基づく接続制御をサポートする場合は、表に示した `tls_peer_cert_required_san_dns` の構文を使用してください。
- 証明書ベースの認証では、フレームワークの拡張ポイントを通じて、実行時に認証を行う実装を提供してください。カスタム実装がない場合、オープンソース版のデフォルトサービスは認証処理を行いません。
