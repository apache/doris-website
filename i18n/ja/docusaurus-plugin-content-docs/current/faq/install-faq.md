---
{
    "title": "運用に関するよくある質問",
    "language": "ja",
    "description": "Apache Doris の運用に関する FAQ とトラブルシューティングガイドです。FE/BE ノードの管理、ログ分析、設定の最適化、バージョンアップグレード、ストレージメディアの設定、負荷分散など、運用でよくある質問に回答し、Doris クラスターの問題をすばやく特定して解決できるようにします。"
}
---

このドキュメントでは、Doris の運用時によく発生する問題を取り上げます。内容は随時更新されます。

**このドキュメントに記載されている BE のバイナリファイル名 `doris_be` は、以前のバージョンでは `palo_be` でした。**

### Q1. DECOMMISSION で BE ノードを廃止するときに、一部のタブレットが残るのはなぜですか？ {#q1-why-are-there-always-some-tablets-remaining-when-decommissioning-a-be-node-through-decommission}

廃止処理中に、対象ノードの `tabletNum` を `show backends` で確認すると、`tabletNum` の値が減っていきます。これは、データシャードがこのノードから移行されていることを示します。値が 0 になると、システムはこのノードを自動的に削除します。ただし、`tabletNum` がある値まで減ったところで変化しなくなる場合があります。通常、次の二つの原因が考えられます。

1.  これらのタブレットは、削除されたばかりのテーブル、パーティション、またはマテリアライズドビューに属しています。削除直後のオブジェクトはごみ箱に保持されるため、これらのシャードは廃止処理の対象外です。FE の設定パラメーター `catalog_trash_expire_second` を変更すると、ごみ箱内のオブジェクトの保持期間を調整できます。ごみ箱からオブジェクトが削除されると、これらのタブレットも廃止処理の対象になります。

2.  これらのタブレットの移行タスクで問題が発生しています。この場合は、`show proc "/cluster_balance"` でタスクのエラーの詳細を確認してください。

いずれの場合も、まず `show proc "/cluster_health/tablet_health";` を実行し、クラスター内に異常なシャードがあるか確認できます。異常なシャードの数が 0 であれば、`drop backend` 文でこの BE を直接削除できます。異常なシャードがある場合は、そのレプリカの状態を個別に確認する必要があります。

### Q2. priority_networks はどのように設定すればよいですか？ {#q2-how-should-priority_networks-be-configured}

`priority_networks` は FE と BE の両方にある設定パラメーターです。主に、システムが自身の IP アドレスとして正しいネットワークインターフェースの IP アドレスを選択できるようにするために使います。後からマシンにネットワークインターフェースを追加した際に誤った IP アドレスが選ばれないよう、このパラメーターは常に明示的に設定することを推奨します。

`priority_networks` の値は CIDR 形式で指定します。値は二つの部分で構成され、最初の部分はドット区切りの十進表記の IP アドレス、二番目の部分はプレフィックス長です。たとえば、`10.168.1.0/8` はすべての `10.xx.xx.xx` の IP アドレスに一致し、`10.168.1.0/16` はすべての `10.168.xx.xx` の IP アドレスに一致します。

CIDR 形式を使うと、個々の IP アドレスを直接指定する場合とは異なり、すべてのノードで共通の設定値を使えます。たとえば、`10.168.10.1` と `10.168.10.2` の二つのノードがある場合は、`10.168.10.0/24` を `priority_networks` の値にできます。

### Q3. FE の Master、Follower、Observer とは何ですか？ {#q3-what-are-master-follower-and-observer-in-fe}

まず、FE のロールは Follower と Observer の二つだけです。Master は、Follower ノードのグループから選出された一つの FE です。Master は特別な Follower とみなせます。そのため、クラスター内の FE の台数とロールを説明する際は、FE ノードの総数と、Follower および Observer のそれぞれの台数を示します。

Follower ロールを持つすべての FE ノードは、Paxos 合意プロトコルのグループに相当する選出グループを構成します。そのグループ内で、いずれかの Follower が Master に選出されます。Master に障害が発生すると、別の Follower が自動的に Master に選出されます。Observer は選出に参加しないため、Master になることはありません。

メタデータログの書き込みは、過半数の Follower ノードへの書き込みが成功した時点で成功とみなされます。たとえば、FE が 3 台の場合は、2 台への書き込みが成功する必要があります。このため、Follower ロールのノード数は奇数にする必要があります。

Observer はその名のとおり、書き込みに成功したメタデータログを同期し、メタデータの読み取りサービスを提供する役割に徹します。過半数への書き込み処理には参加しません。

通常は、Follower 1 台 + Observer 2 台、または Follower 3 台 + Observer N 台の構成でデプロイできます。前者は運用と保守が容易で、Follower 間の整合性プロトコルに起因する複雑なエラーがほとんど発生しません（ほとんどの企業がこの構成を採用しています）。後者は、メタデータ書き込みの高可用性を確保できます。同時実行されるクエリが多い場合は、必要に応じて Observer の台数を増やせます。

### Q4. ノードにディスクを追加しても、新しいディスクにデータが再分散されないのはなぜですか？ {#q4-why-doesnt-data-balance-to-new-disks-when-new-disks-are-added-to-nodes}

現在の Doris は、ノード単位で負荷を分散します。各ノード全体の負荷指標（シャード数とディスク全体の使用率）に基づいてクラスターの負荷を判定し、負荷の高いノードから低いノードへデータシャードを移行します。各ノードにディスクを一台ずつ追加しても、ノード全体で見た負荷のバランスは変化しないため、再分散は実行されません。

また、現在の Doris は単一ノード内のディスク間での再分散に対応していません。このため、新しいディスクを追加しても、そのディスクへのデータの再分散は行われません。

ノード間でデータを移行する際には、Doris はディスクの使用状況も考慮します。たとえば、ノード A からノード B にシャードを移行する場合は、ノード B の中でディスク領域の使用率が低いディスクが優先されます。

この問題には 3 つの対処方法があります。

1.  テーブルを作り直す

    `create table like` 文で新しいテーブルを作成し、`insert into select` で古いテーブルから新しいテーブルにデータを同期します。テーブルの作成時に新しいテーブルのデータシャードが新しいディスクに配置されるため、同期したデータも新しいディスクに書き込まれます。この方法は、データ量が少ない場合（数十 GB 以内）に適しています。

2.  Decommission コマンドを使用する

    `decommission` コマンドを使うと、BE ノードを安全に廃止できます。このコマンドは、まず対象ノードのデータシャードを他のノードに移行し、その後に対象ノードを削除します。データの移行時には使用率の低いディスクが優先されるため、この方法でデータを他のノードのディスクへ強制的に移行できます。データの移行が完了したら、`cancel` を使ってこの `decommission` 操作を取り消します。すると、データは元のノードにも再分散されます。この手順をすべての BE ノードで実行すると、すべてのノードのすべてのディスクにデータが均等に分散されます。

    `decommission` コマンドを実行する前に、まず次のコマンドを実行してください。これにより、廃止処理の完了後にノードが削除されるのを防げます。

    `admin set frontend config("drop_backend_after_decommission" = "false");`

3.  API を使ってデータを手動で移行する

    Doris が提供する [HTTP API](https://doris.apache.org/docs/dev/admin-manual/open-api/be-http/tablet-migration) を使うと、あるディスク上のデータシャードを手動で指定し、別のディスクに移行できます。

### Q5. FE/BE のログはどのように読み取ればよいですか？ {#q5-how-to-correctly-read-febe-logs}

問題の調査には、ログの確認が必要になることがよくあります。ここでは、FE/BE ログの形式と確認方法を説明します。

1.  FE

    FE の主なログは次のとおりです。

    -   `fe.log` はメインログです。`fe.out` に出力される内容を除くすべてのログが含まれます。

    -   `fe.warn.log` はメインログの一部で、WARN と ERROR レベルのログのみを記録します。

    -   `fe.out` は標準出力と標準エラー出力（stdout と stderr）のログです。

    -   `fe.audit.log` は監査ログで、この FE が受け取ったすべての SQL リクエストを記録します。

    FE ログの典型的なエントリは次のとおりです。

    ```text
    2021-09-16 23:13:22,502 INFO (tablet scheduler|43) [BeLoadRebalancer.selectAlternativeTabletsForCluster():85] cluster is balance: default_cluster with medium: HDD. skip
    ```

    -   `2021-09-16 23:13:22,502` はログのタイムスタンプです。

    -   `INFO` はログレベルです。デフォルトは INFO です。

    -   `(tablet scheduler|43)` はスレッド名とスレッド ID です。スレッド ID を手掛かりにそのスレッドの処理の流れを追い、何が起きたかを調べられます。

    -   `BeLoadRebalancer.selectAlternativeTabletsForCluster():85` はクラス名、メソッド名、ソースコードの行番号です。

    -   `cluster is balance xxx` はログの内容です。

    通常は主に `fe.log` を確認します。状況によっては、一部のログが `fe.out` に出力されることもあります。

2.  BE

    BE の主なログは次のとおりです。

    -   `be.INFO` はメインログです。最新の `be.INFO.xxxx` を指すシンボリックリンクです。

    -   `be.WARNING` はメインログの一部で、WARN と FATAL レベルのログのみを記録します。最新の `be.WARN.xxxx` を指すシンボリックリンクです。

    -   `be.out` は標準出力と標準エラー出力（stdout と stderr）のログです。

    BE ログの典型的なエントリは次のとおりです。

    ```text
    I0916 23:21:22.038795 28087 task_worker_pool.cpp:1594] finish report TASK. master host: 10.10.10.10, port: 9222
    ```

    -   `I0916 23:21:22.038795` はログレベルと日時です。大文字の I は INFO、W は WARN、F は FATAL を表します。

    -   `28087` はスレッド ID です。この ID を手掛かりにそのスレッドの処理の流れを追い、何が起きたかを調べられます。

    -   `task_worker_pool.cpp:1594` はソースコードのファイル名と行番号です。

    -   `finish report TASK xxx` はログの内容です。

    通常は主に `be.INFO` を確認します。BE がクラッシュした場合などは、`be.out` を確認する必要があります。

### Q6. FE/BE ノードが停止したときは、どのように原因を調べればよいですか？ {#q6-how-to-troubleshoot-when-febe-nodes-go-down}

1.  BE

    BE は C/C++ のプロセスであり、プログラムのバグ（メモリの範囲外アクセス、不正なアドレスへのアクセスなど）やメモリ不足（Out Of Memory、OOM）によってクラッシュすることがあります。その場合は、次の手順で原因を調べられます。

    1.  `be.out` を確認する

        BE プロセスが異常終了すると、その時点のエラーのスタックトレースが `be.out` に出力されます。出力先は `be.out` です。`be.INFO` や `be.WARNING` には出力されません。スタックトレースを確認すれば、通常はプログラムのどのあたりでエラーが発生したかを特定できます。

        `be.out` にエラーのスタックトレースが出ている場合は、通常、プログラムのバグが原因で、ユーザー側だけでは解決できないことがあります。WeChat グループ、GitHub Discussion、または dev メーリングリストでサポートを求める際に、該当するスタックトレースを投稿すると、問題をすばやく調査できます。

    2.  dmesg で確認する

        `be.out` にスタック情報がない場合は、OOM によってシステムがプロセスを強制終了した可能性が高いです。その場合は、`dmesg -T` コマンドで Linux のシステムログを確認できます。ログの末尾に `Memory cgroup out of memory: Kill process 7187 (doris_be) score 1007 or sacrifice child` のようなメッセージがあれば、原因は OOM です。

        メモリの問題は、大規模なクエリ、データロード、コンパクションなど、さまざまな要因で発生します。Doris ではメモリ使用量の最適化を継続しています。サポートが必要な場合は、WeChat グループ、GitHub Discussion、または dev メーリングリストにお問い合わせください。

    3.  `be.INFO` に F で始まるログがあるか確認する

        F で始まるログは Fatal ログです。たとえば、`F0916` は九月16日の Fatal ログを表します。Fatal ログは通常、プログラムのアサーションエラーを示します。アサーションエラーが発生すると、プログラムにバグがあることを示し、プロセスは直ちに終了します。サポートが必要な場合は、WeChat グループ、GitHub Discussion、または dev メーリングリストにお問い合わせください。

2.  FE

    FE は Java プロセスで、C/C++ プログラムより堅牢です。FE がクラッシュする一般的な原因は、OOM（Out-of-Memory、メモリ不足）やメタデータの書き込み失敗です。これらのエラーのスタックトレースは通常、`fe.log` または `fe.out` に記録されます。その情報を基に、原因をさらに調べる必要があります。

### Q7. データディレクトリの SSD/HDD 設定によって、テーブル作成時に `Failed to find enough host with storage medium and tag` が発生することがある {#q7-regarding-the-configuration-of-data-directories-ssd-and-hdd-sometimes-you-may-encounter-the-error-failed-to-find-enough-host-with-storage-medium-and-tag-when-creating-tables}

Doris では、一つの BE ノードに複数のストレージパスを設定できます。通常、ディスクごとに一つのストレージパスを設定すれば十分です。また、各パスに SSD や HDD などのストレージメディア属性を指定できます。SSD は高速なストレージデバイスを、HDD は低速なストレージデバイスを表します。

クラスター内のストレージメディアがすべて HDD またはすべて SSD のように一種類だけの場合は、`be.conf` でメディア属性を明示的に指定しないことを推奨します。上記の `Failed to find enough host with storage medium and tag` が発生するのは、通常、`be.conf` に SSD だけを設定し、テーブル作成時に `properties {"storage_medium" = "hdd"}` を明示的に指定した場合です。同様に、`be.conf` に HDD だけを設定し、テーブル作成時に `properties {"storage_medium" = "ssd"}` を明示的に指定した場合も、同じエラーが発生します。解決するには、テーブル作成時の `properties` パラメーターを設定に合わせて変更するか、`be.conf` から SSD/HDD の明示的な設定を削除します。

パスのストレージメディア属性を指定すると、Doris のホットデータとコールドデータのパーティションストレージ機能を利用できます。ホットデータはパーティション単位で SSD に保存され、コールドデータは自動的に HDD に移されます。

Doris は、ストレージパスが置かれているディスクの実際のストレージメディアの種類を自動検出しません。ユーザーがパスの設定で種類を明示する必要があります。たとえば、パス `/path/to/data1.SSD` は、このパスのストレージメディアが SSD であることを示します。実際のディレクトリ名は `data1.SSD` です。Doris は、ディレクトリ名の末尾にある `.SSD` サフィックスに基づいてストレージメディアの種類を判定します。そのため、任意のパスを SSD として指定できます。Doris はディレクトリ名のサフィックスのみを認識し、実際のストレージメディアと一致するかは確認しません。サフィックスを省略した場合のデフォルトは HDD です。

つまり、`.HDD` と `.SSD` はストレージディレクトリを「相対的に低速」か「相対的に高速」かで区別するためのもので、実際のストレージメディアの種類を識別するものではありません。そのため、BE ノード上のストレージパス間でメディアに違いがなければ、サフィックスを指定する必要はありません。

### Q8. Nginx で複数の FE に Web UI の負荷を分散するとログインできない {#q8-when-using-nginx-to-implement-web-ui-load-balancing-with-multiple-fes-unable-to-log-in}

Doris では複数の FE をデプロイできます。Web UI へのアクセスを Nginx で負荷分散している場合、セッションの共有に問題があると何度もログインを求められます。Nginx にはセッション共有を一元的に扱う仕組みがあります。ここでは、Nginx の `ip_hash` を使用します。`ip_hash` は、特定の IP アドレスからのリクエストを同じバックエンドに振り分けます。これにより、その IP アドレスを使うクライアントとバックエンドの間でセッションを安定して維持できます。`ip_hash` は `upstream` の設定で指定します。

```text
upstream  doris.com {
   server    172.22.197.238:8030 weight=3;
   server    172.22.197.239:8030 weight=4;
   server    172.22.197.240:8030 weight=4;
   ip_hash;
}
```

Nginx の設定例全体は次のとおりです。

```text
user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log;
pid /run/nginx.pid;

# Load dynamic modules. See /usr/share/doc/nginx/README.dynamic.
include /usr/share/nginx/modules/*.conf;

events {
    worker_connections 1024;
}

http {
    log_format  main  '$remote_addr - $remote_user [$time_local] "$request" '
                      '$status $body_bytes_sent "$http_referer" '
                      '"$http_user_agent" "$http_x_forwarded_for"';

    access_log  /var/log/nginx/access.log  main;

    sendfile            on;
    tcp_nopush          on;
    tcp_nodelay         on;
    keepalive_timeout   65;
    types_hash_max_size 2048;

    include             /etc/nginx/mime.types;
    default_type        application/octet-stream;

    # Load modular configuration files from the /etc/nginx/conf.d directory.
    # See http://nginx.org/en/docs/ngx_core_module.html#include
    # for more information.
    include /etc/nginx/conf.d/*.conf;
    #include /etc/nginx/custom/*.conf;
    upstream  doris.com {
      server    172.22.197.238:8030 weight=3;
      server    172.22.197.239:8030 weight=4;
      server    172.22.197.240:8030 weight=4;
      ip_hash;
    }

    server {
        listen       80;
        server_name  gaia-pro-bigdata-fe02;
        if ($request_uri ~ _load) {
           return 307 http://$host$request_uri ;
        }

        location / {
            proxy_pass http://doris.com;
            proxy_redirect default;
        }
        error_page   500 502 503 504  /50x.html;
        location = /50x.html {
            root   html;
        }
    }
 }
```

### Q9. FE が起動せず、fe.log に "wait catalog to be ready. FE type UNKNOWN" が繰り返し出力される {#q9-fe-startup-fails-felog-keeps-scrolling-wait-catalog-to-be-ready-fe-type-unknown}

通常、この問題には二つの原因が考えられます。

1.  今回の起動時に FE が取得したローカル IP アドレスが、前回の起動時と異なっています。通常、`priority_network` が正しく設定されておらず、FE が起動時に誤った IP アドレスを選択したことが原因です。`priority_network` を修正し、FE を再起動してください。

2.  クラスター内の Follower FE ノードの大半が起動していません。たとえば、Follower が 3 台あるうち、一台しか起動していない場合です。この場合は、FE の選出グループがサービスを提供する Master を選出できるように、少なくとももう一台の FE を起動する必要があります。

上記の問題を解決できない場合は、Doris 公式ドキュメントの [メタデータ操作ガイド](../admin-manual/trouble-shooting/metadata-operation.md) に従って復旧できます。

### Q10. Lost connection to MySQL server at 'reading initial communication packet', system error: 0 {#q10-lost-connection-to-mysql-server-at-reading-initial-communication-packet-system-error-0}

MySQL クライアントで Doris に接続する際にこの問題が発生する場合は、通常、FE のコンパイルに使った JDK のバージョンと、FE の実行に使っている JDK のバージョンが異なっています。Docker のビルドイメージでコンパイルする場合、デフォルトの JDK バージョンは OpenJDK 11 です。コマンドで OpenJDK 8 に切り替えられます（詳細はコンパイル手順のドキュメントを参照してください）。

### Q11. recoveryTracker should overlap or follow on disk last VLSN of 4,422,880 recoveryFirst= 4,422,882 UNEXPECTED_STATE_FATAL {#q11-recoverytracker-should-overlap-or-follow-on-disk-last-vlsn-of-4422880-recoveryfirst-4422882-unexpected_state_fatal}

FE の再起動時に、上記のエラーが発生することがあります（通常、Follower が複数ある場合に限られます）。エラーに含まれる二つの値には 2 の差があり、FE が起動できません。

これは BDB JE の未解決のバグです。この状況でメタデータを復旧するには、[メタデータ操作ガイド](../admin-manual/trouble-shooting/metadata-operation.md) に記載されている障害復旧手順を実行する必要があります。

### Q12. Doris のコンパイル環境とインストール環境で JDK のバージョンに互換性がない {#q12-doris-compilation-and-installation-jdk-version-incompatibility-issue}

Docker を使って Doris を自分でコンパイルし、インストール後に FE を起動すると、`java.lang.Suchmethoderror: java.nio.ByteBuffer.limit(I)Ljava/nio/ByteBuffer;` という例外が発生する場合があります。これは Docker 内のデフォルトが JDK 11 であることが原因です。インストール先の環境で JDK 8 を使用している場合は、Docker 内の JDK 環境を JDK 8 に切り替える必要があります。具体的な切り替え方法は、[コンパイル手順](https://doris.apache.org/community/source-install/compilation-with-docker)を参照してください。

### Q13. FE のローカル起動時や単体テストの開始時に Cannot find external parser table action_table.dat が発生する {#q13-starting-fe-locally-or-starting-unit-tests-reports-error-cannot-find-external-parser-table-action_tabledat}

次のコマンドを実行してください。

```bash
cd fe && mvn clean install -DskipTests
```

同じエラーが引き続き発生する場合は、次のコマンドを手動で実行してください。

```bash
cp fe-core/target/generated-sources/cup/org/apache/doris/analysis/action_table.dat fe-core/target/classes/org/apache/doris/analysis
```

### Q14. バージョン 1.2 にアップグレードした後、NoClassDefFoundError が発生して BE が起動しない {#q14-after-upgrading-to-version-12-be-fails-to-start-with-noclassdeffounderror-issue}

:::note
この Java UDF の依存関係エラーへの対処は、Doris バージョン 1.2 以降が対象です。
:::

アップグレード後の BE 起動時に、次の Java の `NoClassDefFoundError` が発生する場合があります。

```text
Exception in thread "main" java.lang.NoClassDefFoundError: org/apache/doris/udf/JniUtil
Caused by: java.lang.ClassNotFoundException: org.apache.doris.udf.JniUtil
```

その場合は、公式サイトから Java UDF の依存パッケージ `apache-doris-java-udf-jar-with-dependencies-1.2.0` をダウンロードし、BE のインストールディレクトリ配下の `lib` ディレクトリに配置してから、BE を再起動してください。

### Q15. バージョン 1.2 にアップグレードした後、BE の起動時に Failed to initialize JNI が発生する {#q15-after-upgrading-to-version-12-be-startup-shows-failed-to-initialize-jni-issue}

:::note
この Java 環境の問題への対処は、Doris バージョン 1.2 以降が対象です。
:::

アップグレード後の BE 起動時に、次の `Failed to initialize JNI` エラーが発生する場合があります。

```text
Failed to initialize JNI: Failed to find the library libjvm.so.
```

その場合は、システムの環境変数 `JAVA_HOME` を設定するか、`JAVA_HOME` 変数を `be.conf` に設定してから、BE ノードを再起動してください。

### Q16. Docker でバックエンドが起動しない {#q16-docker-backend-fails-to-start}
CPU が AVX2 に対応していない可能性があります。`docker logs -f be` でバックエンドのログを確認してください。
CPU が AVX2 に対応していない場合は、`apache/doris:1.2.2-be-x86_64-noavx2` イメージを使用する必要があります。
この構成では `apache/doris:1.2.2-be-x86_64` イメージは使用できません。
イメージのバージョン番号は今後変わるため、最新バージョンは [Dockerhub](https://registry.hub.docker.com/r/apache/doris/tags?page=1&name=avx2) で確認してください。
