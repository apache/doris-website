---
{
    "title": "VARBINARY",
    "language": "ja",
    "description": "可変長のバイナリデータを表すバイト列です。M は最大長（バイト単位）を表します。"
}
---

## VARBINARY {#varbinary}
### 説明 {#description}
可変長のバイナリデータを表すバイト列です。M は最大長（バイト単位）を表します。

VARCHAR とは異なり、文字セットや照合順序に基づく解釈を行わず、生のバイト列をそのまま保持します。ファイルの断片、ハッシュ値、暗号化データや圧縮データなど、任意のバイナリデータに適しています。最大長は 2,147,483,647 です。

現在、VARBINARY 列を含むマテリアライズドビューは作成できません。また、VARBINARY 列を Group By キー、結合キー、比較述語に使用することもできません。

Doris 4.0 以降では、カタログを通じて外部の `BINARY` および `VARBINARY` フィールドを `VARBINARY` としてクエリできます。Doris の内部テーブルは `VARBINARY` 列をサポートしていません。

Doris 5.0.0 以降では、[Iceberg カタログにバイナリ列を作成](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-binary-columns)できます。作成には `CREATE TABLE` または `CREATE TABLE AS SELECT` を使用します。`VARBINARY` と `VARBINARY(M)` はどちらも Iceberg の `BINARY` にマッピングされます。

### 4.1.5 以降の外部型と制限事項 {#external-types-and-restrictions-since-415}

4.1.5 以降、カタログでは外部のバイナリ型が常に `VARBINARY` として保持されます。`enable.mapping.varbinary=false` を指定しても、`STRING` へのマッピングには戻りません。Iceberg の `fixed(N)` は `VARBINARY(N)` にマッピングされ、このマッピングは Block のシリアライズやデータ交換を経ても維持されます。開発版では、Iceberg の UUID はネイティブの `UUID` にマッピングされます。`VARBINARY(16)` は 4.1.5 でのマッピング先です。開発版のファイル TVF でも、バイナリ型のマッピングは常に有効です。互換性のため `enable_mapping_varbinary` は受け付けますが、その値は無視されます。4.1.5 では、この TVF オプションは引き続き設定可能で、デフォルト値は `false` です。

Hive Text のバイナリフィールドには、Hive 互換の Base64 エンコードとデコードが使われます。十六進表現を伴う変換では、`0x` 接頭辞の後に、有効な十六進数字を偶数個指定する必要があります。入力が無効な場合は `Invalid VARBINARY hex representation` が返されます。

Doris の内部テーブルへのバイナリ列のネイティブ格納は、この対応の対象外です。VARBINARY は、Hash Join や Group By のキー、比較述語、`IN` や `NOT IN`、または `collect_set` などバイナリデータに対する動作が定義されていない演算には使用できません。Doris 4.1.5 は、これらの使用を明示的に拒否します。

### キーワード {#keywords}
VARBINARY
