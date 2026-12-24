---
{
    "title": "BE 구성",
    "language": "ko",
    "toc_min_heading_level": 2,
    "toc_max_heading_level": 4,
    "description": "BE의 구성 항목과 설정 방법을 설명합니다."
}
---

# BE 구성 {#be-configuration}

이 문서에서는 BE의 구성 항목을 설명합니다.

BE 구성 파일 `be.conf`는 일반적으로 BE 배포 경로의 `conf/` 디렉터리에 있습니다. 0.14 버전에는 `be_custom.conf` 구성 파일이 추가되었습니다. 이 파일에는 사용자가 실행 중에 동적으로 설정하고 영구 저장한 구성 항목이 기록됩니다.

BE 프로세스는 시작할 때 `be.conf`의 구성 항목을 먼저 읽은 다음 `be_custom.conf`의 구성 항목을 읽습니다. `be_custom.conf`에 있는 항목은 `be.conf`에 있는 동일한 항목을 덮어씁니다.

`be_custom.conf` 파일의 위치는 `be.conf`의 `custom_config_dir` 항목에서 설정할 수 있습니다.

## 구성 항목 조회 {#view-configuration-items}

BE 구성 항목을 조회하는 방법은 두 가지입니다.

1. BE 웹 페이지에서 조회

    다음 BE 웹 페이지에 접속하면 현재 구성 항목을 확인할 수 있습니다.

    `http://be_host:be_webserver_port/varz`

2. 명령으로 조회

   MySQL 클라이언트에서 다음 명령으로 BE 구성 항목을 조회할 수 있습니다. 자세한 구문은 [SHOW-CONFIG](../../sql-manual/sql-statements/cluster-management/instance-management/SHOW-FRONTEND-CONFIG)를 참조하세요.

    `SHOW BACKEND CONFIG;`

    결과의 각 열은 다음과 같은 의미입니다.

    1. BackendId: BE의 ID입니다.
    2. Host: BE의 IP 주소입니다.
    3. Key: 구성 항목의 이름입니다.
    4. Value: 구성 항목의 현재 값입니다.
    5. Type: 정수, 문자열 등 구성 항목 값의 자료형입니다.
    6. IsMutable: 동적으로 설정할 수 있는지 나타냅니다. true이면 실행 중에 변경할 수 있습니다. false이면 be.conf에서만 설정할 수 있으며 BE를 재시작한 후 적용됩니다.

## 구성 항목 설정 {#set-configuration-items}

BE 구성 항목을 설정하는 방법은 두 가지입니다.

1. 정적 설정

   `conf/be.conf` 파일에 구성 항목과 값을 추가합니다. BE는 시작할 때 `be.conf`를 읽습니다. `be.conf`에 없는 항목에는 기본값을 사용합니다.

2. 동적 설정

   BE가 시작된 후 다음 명령으로 구성 항목을 동적으로 설정할 수 있습니다.

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?{key}={value}
    ```

   0.13 이하 버전에서는 이 방법으로 변경한 설정이 BE 프로세스를 재시작하면 사라집니다. 0.14 이상 버전에서는 다음 명령으로 변경 사항을 영구 저장할 수 있습니다. 변경된 구성 항목은 `be_custom.conf` 파일에 저장됩니다.

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?{key}={value}\&persist=true
    ```

## 예시 {#examples}

1. `max_base_compaction_threads` 정적 변경

   `be.conf` 파일에 다음 항목을 추가합니다.

   ```max_base_compaction_threads=5```

   BE 프로세스를 재시작하면 설정이 적용됩니다.

2. `streaming_load_max_mb` 동적 변경

   BE가 시작된 후 다음 명령으로 `streaming_load_max_mb` 항목을 동적으로 설정합니다.

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?streaming_load_max_mb=1024
    ```

   다음 응답이 반환되면 설정이 적용된 것입니다.

    ```
    {
        "status": "OK",
        "msg": ""
    }
    ```

   BE를 재시작하면 변경 사항이 사라집니다. 변경 사항을 영구 저장하려면 다음 명령을 사용합니다.

    ```
    curl -X POST http://{be_ip}:{be_http_port}/api/update_config?streaming_load_max_mb=1024\&persist=true
    ```

## 구성 항목 {#configurations}

### 서비스 {#services}

#### `deploy_mode` {#deploy_mode}

* 유형: string
* 설명: BE의 실행 모드입니다. `cloud`는 컴퓨팅·스토리지 분리 모드를 나타냅니다.
* 기본값: ""

#### `bvar_max_dump_multi_dimension_metric_num` {#bvar_max_dump_multi_dimension_metric_num}

* 유형: string
* 설명: 4.1.5 버전부터 지원합니다. `/brpc_metrics`로 내보내는 다차원 bvar 메트릭 샘플의 최대 개수입니다. `0`으로 설정하면 이 샘플을 내보내지 않습니다. 변경 사항을 적용하려면 BE를 재시작해야 합니다.
* 기본값: 5000

#### `be_port` {#be_port}

* 유형: int32
* 설명: FE의 요청을 수신하는 BE의 Thrift 서버 포트입니다.
* 기본값: 9060

#### `heartbeat_service_port` {#heartbeat_service_port}

* 유형: int32
* 설명: FE의 하트비트를 수신하는 BE의 하트비트 서비스 포트(Thrift)입니다.
* 기본값: 9050

#### `webserver_port` {#webserver_port}

* 유형: int32
* 설명: BE의 HTTP 서버 서비스 포트입니다.
* 기본값: 8040

#### `brpc_port` {#brpc_port}

* 유형: int32
* 설명: BE 간 통신에 사용하는 BRPC 포트입니다.
* 기본값: 8060

#### `arrow_flight_sql_port` {#arrow_flight_sql_port}

* 유형: int32
* 설명: Arrow Flight Client와 BE 간 통신에 사용하는 BE의 Arrow Flight SQL 서버 포트입니다.
* 기본값: -1

#### `enable_https` {#enable_https}

* 유형: bool
* 설명: HTTPS 지원 여부입니다. HTTPS를 사용하려면 be.conf에서 `ssl_certificate_path`와 `ssl_private_key_path`를 설정합니다.
* 기본값: false

#### `priority_networks` {#priority_networks}

* 설명: IP 주소가 여러 개인 서버에서 사용할 주소를 선택하는 규칙입니다. 이 목록과 일치하는 IP 주소는 최대 하나여야 합니다. 10.10.10.0/24와 같은 CIDR 표기법을 사용하고 항목은 세미콜론으로 구분합니다. 규칙에 일치하는 IP 주소가 없으면 임의로 하나를 선택합니다.
* 기본값: 비어 있음

#### `storage_root_path` {#storage_root_path}

* 유형: string

* 설명: 데이터의 루트 경로입니다. 경로는 ';'로 구분합니다. 각 루트 경로의 저장 매체를 HDD 또는 SSD로 지정할 수 있습니다. 각 경로 끝에 용량 제한을 추가할 수 있으며 경로와 용량 제한은 ','로 구분합니다. SSD와 HDD를 함께 사용하지 않는 경우 아래 예시 1과 예시 2의 방식으로 설정할 필요 없이 저장 디렉터리만 지정하면 됩니다. FE의 기본 저장 매체 설정도 그대로 사용할 수 있습니다.

  예시 1: `storage_root_path=/home/disk1/doris.HDD;/home/disk2/doris.SSD;/home/disk2/doris`

    - 1./home/disk1/doris.HDD는 저장 매체가 HDD임을 나타냅니다.
    - 2./home/disk2/doris.SSD는 저장 매체가 SSD임을 나타냅니다.
    - 3./home/disk2/doris는 기본 저장 매체인 HDD를 사용합니다.

  예시 2: `storage_root_path=/home/disk1/doris,medium:hdd;/home/disk2/doris,medium:ssd`

    - 1./home/disk1/doris,medium:hdd는 저장 매체가 HDD임을 나타냅니다.
    - 2./home/disk2/doris,medium:ssd는 저장 매체가 SSD임을 나타냅니다.

* 기본값: ${DORIS_HOME}/storage

#### `heartbeat_service_thread_count` {#heartbeat_service_thread_count}

* 유형: int32
* 설명: BE에서 하트비트 서비스를 실행하는 스레드 수입니다. 기본값은 1이며 변경하지 않는 것이 좋습니다.
* 기본값: 1

#### `ignore_broken_disk` {#ignore_broken_disk}

* 유형: bool
* 설명: BE는 시작할 때 ``storage_root_path``에 설정된 모든 경로를 검사합니다.

    - `ignore_broken_disk=true`

  경로가 없거나 디스크 불량으로 해당 경로의 파일을 읽거나 쓸 수 없으면 그 경로를 건너뜁니다. 사용 가능한 다른 경로가 있으면 시작을 계속합니다.

    - `ignore_broken_disk=false`

  경로가 없거나 디스크 불량으로 해당 경로의 파일을 읽거나 쓸 수 없으면 시작을 중단하고 종료합니다.

* 기본값: false

#### `mem_limit` {#mem_limit}

* 유형: string
* 설명: 서버 전체 메모리 중 BE 프로세스가 사용할 수 있는 최대 비율입니다. BE가 시스템 메모리를 과도하게 점유하는 것을 방지합니다. 값은 0보다 커야 합니다. 비율이 100%를 초과하면 100%로 적용됩니다.
* 기본값: 90%

#### `cluster_id` {#cluster_id}

* 유형: int32
* 설명: BE가 속한 클러스터의 ID를 설정합니다.
    - 일반적으로 FE가 하트비트를 통해 BE에 이 값을 전달하므로 별도로 설정할 필요가 없습니다. BE가 특정 Doris 클러스터에 속한다는 사실이 확인되면 직접 설정할 수 있습니다. 이 경우 데이터 디렉터리의 cluster_id 파일도 이 설정값과 일치하도록 변경해야 합니다.
* 기본값: -1

#### `custom_config_dir` {#custom_config_dir}

* 설명: `be_custom.conf` 파일의 위치를 설정합니다. 기본 위치는 `conf/` 디렉터리입니다.
    - 일부 배포 환경에서는 시스템 업그레이드 시 `conf/` 디렉터리가 덮어써져 사용자가 변경한 설정이 사라질 수 있습니다. 이 경우 `be_custom.conf`를 다른 디렉터리에 저장하면 설정 파일을 보존할 수 있습니다.
* 기본값: 비어 있음

#### `trash_file_expire_time_sec` {#trash_file_expire_time_sec}

* 설명: 휴지통 정리 간격은 24시간입니다. 디스크 공간이 부족하면 휴지통에 있는 파일의 보존 기간이 이 설정값과 달라질 수 있습니다.
* 기본값: 86400

#### `es_http_timeout_ms` {#es_http_timeout_ms}

* 설명: HTTP를 통해 ES에 연결할 때의 제한 시간입니다.
* 기본값: 5000 (ms)

#### `es_scroll_keepalive` {#es_scroll_keepalive}

* 설명: ES 스크롤 컨텍스트의 유지 시간입니다.
* 기본값: 5 (m)

#### `external_table_connect_timeout_sec` {#external_table_connect_timeout_sec}

* 유형: int32
* 설명: ODBC 테이블과 같은 외부 테이블에 연결할 때의 제한 시간입니다.
* 기본값: 5초

#### `pipeline_status_report_interval` {#pipeline_status_report_interval}

* 설명: 프로파일 보고 간격입니다.
* 기본값: 5초

#### `brpc_max_body_size` {#brpc_max_body_size}

* 설명: brpc의 `max_body_size` 매개변수를 조정하는 데 사용합니다.

  - 쿼리가 실패하고 BE 로그에 `body_size is too large` 오류가 표시될 수 있습니다. 예를 들어 DISTINCT 연산이 여러 개이고 GROUP BY 절이 없는 SQL에서 1T를 초과하는 데이터를 처리할 때 발생할 수 있습니다. 이 오류는 brpc 패킷 크기가 설정값을 초과했음을 의미합니다. 값을 높이면 오류를 피할 수 있습니다.

#### `brpc_socket_max_unwritten_bytes` {#brpc_socket_max_unwritten_bytes}

* 설명: brpc의 `socket_max_unwritten_bytes` 매개변수를 조정하는 데 사용합니다.
  - 쿼리가 실패하고 BE 로그에 `The server is overcrowded` 오류가 표시될 수 있습니다. 이는 송신 측에서 버퍼링할 메시지가 너무 많다는 뜻입니다. SQL에서 큰 비트맵 값을 전송해야 할 때 발생할 수 있으며, 값을 높이면 오류를 피할 수 있습니다.

#### `transfer_large_data_by_brpc` {#transfer_large_data_by_brpc}

* 유형: bool
* 설명: Tuple/Block 데이터 길이가 1.8G를 초과할 때 protobuf 요청을 직렬화하고 Tuple/Block 데이터를 컨트롤러의 첨부 데이터에 넣어 HTTP brpc로 전송할지 설정합니다. 이렇게 하면 protobuf 요청 길이가 2G를 초과할 때 발생하는 "Bad request, error_text=[E1003]Fail to compress request" 오류를 피할 수 있습니다. 이전 버전에서는 Tuple/Block 데이터를 첨부한 후 기본 baidu_std brpc로 전송했으며, 첨부 데이터가 2G를 초과하면 잘렸습니다. HTTP brpc 전송에는 2G 제한이 없습니다.
* 기본값: true

#### `brpc_num_threads` {#brpc_num_threads}

* 설명: brpc에서 사용하는 bthread 수를 조정합니다. 기본값은 256입니다.
  - 값을 높이면 QPS를 개선할 수 있습니다. 자세한 내용은 `https://github.com/apache/incubator-brpc/blob/master/docs/cn/benchmark.md`를 참조하세요.
* 기본값: 256

#### `thrift_rpc_timeout_ms` {#thrift_rpc_timeout_ms}

* 설명: Thrift의 기본 제한 시간입니다.
* 기본값: 60000

#### `thrift_client_retry_interval_ms` {#thrift_client_retry_interval_ms}

* 유형: int64
* 설명: BE의 Thrift 클라이언트 재시도 간격입니다. 재시도가 몰려 FE의 Thrift 서버에 과부하가 발생하는 것을 방지합니다. 단위는 ms입니다.
* 기본값: 1000

#### `thrift_connect_timeout_seconds` {#thrift_connect_timeout_seconds}

* 설명: Thrift 클라이언트의 기본 연결 제한 시간입니다.
* 기본값: 3 (s)

#### `thrift_server_type_of_fe` {#thrift_server_type_of_fe}

* 유형: string
* 설명: FE의 Thrift 서비스 모델입니다. 문자열 값은 대소문자를 구분하지 않습니다. FE의 thrift_server_type 설정과 일치해야 합니다. 현재 지원하는 값은 `THREADED`와 `THREAD_POOL`입니다.

    - `THREADED`는 논블로킹 I/O 모델입니다.

    - `THREAD_POOL`은 블로킹 I/O 모델입니다.

#### `thrift_max_message_size` {#thrift_max_message_size}

기본값: 100MB

Thrift 서버가 수신하는 메시지의 최대 크기(바이트)입니다. 클라이언트가 보낸 메시지가 이 한도를 초과하면 Thrift 서버는 요청을 거부하고 연결을 닫습니다. 이때 클라이언트에 "connection has been closed by peer." 오류가 표시됩니다. 이 값을 높여 오류를 해결할 수 있습니다.

#### `txn_commit_rpc_timeout_ms` {#txn_commit_rpc_timeout_ms}

* 설명: 트랜잭션 커밋 RPC의 제한 시간입니다.
* 기본값: 60,000 (ms)

#### `txn_map_shard_size` {#txn_map_shard_size}

* 설명: txn_map_lock의 샤드 크기입니다. 값은 2^n, n=0,1,2,3,4입니다. 트랜잭션 관리 성능을 높이는 데 사용합니다.
* 기본값: 128

#### `txn_shard_size` {#txn_shard_size}

* 설명: txn_lock의 샤드 크기입니다. 값은 2^n, n=0,1,2,3,4입니다. 트랜잭션의 커밋 및 게시 성능을 높이는 데 사용합니다.
* 기본값: 1024

#### `unused_rowset_monitor_interval` {#unused_rowset_monitor_interval}

* 설명: 만료된 Rowset을 정리하는 간격입니다.
* 기본값: 30 (s)

#### `max_client_cache_size_per_host` {#max_client_cache_size_per_host}

* 설명: 호스트당 클라이언트 캐시의 최대 개수입니다. BE에는 클라이언트 캐시가 여러 개 있으며 현재 모든 캐시에서 같은 크기 설정을 사용합니다. 필요한 경우 클라이언트 캐시마다 별도의 설정을 사용할 수 있습니다.
* 기본값: 10

#### `string_type_length_soft_limit_bytes` {#string_type_length_soft_limit_bytes}

* 유형: int32
* 설명: String 유형의 최대 길이에 대한 소프트 한도입니다.
* 기본값: 1,048,576

#### `big_column_size_buffer` {#big_column_size_buffer}

* 유형: int64
* 설명: ODBC 외부 테이블을 사용할 때 원본 테이블의 열 유형이 HLL, CHAR 또는 VARCHAR이고 열 값의 길이가 이 값을 초과하면 쿼리에서 'column value length longer than buffer length' 오류가 발생합니다. 이 값을 높일 수 있습니다.
* 기본값: 65535

#### `small_column_size_buffer` {#small_column_size_buffer}

* 유형: int64
* 설명: ODBC 외부 테이블을 사용할 때 원본 테이블의 열 유형이 HLL, CHAR, VARCHAR 이외의 유형이고 열 값의 길이가 이 값을 초과하면 쿼리에서 'column value length longer than buffer length' 오류가 발생합니다. 이 값을 높일 수 있습니다.
* 기본값: 100

### 쿼리 {#query}

#### `ignore_not_found_file_in_external_table` {#ignore_not_found_file_in_external_table}

* 유형: bool
* 설명: 외부 테이블 리더가 누락된 파일을 건너뛸 수 있는지 설정합니다. 동적으로 변경할 수 있습니다. 4.1.5 버전부터는 커밋된 Iceberg 스냅샷에 데이터 파일이나 삭제 파일이 누락되어 있으면 이 값이 `true`여도 쿼리에 실패합니다. 불완전한 스냅샷을 오류 없이 반환하는 것을 방지하기 위한 동작입니다.
* 기본값: true

#### `parquet_metadata_size_limit` {#parquet_metadata_size_limit}

* 유형: int64
* 설명: 4.1.5 버전부터 지원합니다. 네이티브 Parquet V2 리더에서 허용하는 직렬화된 파일 푸터 메타데이터의 최대 크기(바이트)입니다. 값은 `0`보다 커야 합니다. 한도를 초과하면 `Parquet v2 footer size ... exceeds metadata limit ...` 오류가 반환됩니다. 동적으로 변경할 수 있습니다. 푸터가 큰 정상 파일을 읽어야 하는 경우 메모리 여유 범위에서 이 값을 높일 수 있습니다.
* 기본값: 268435456 (256 MiB)

#### `fragment_mgr_asynic_work_pool_queue_size` {#fragment_mgr_asynic_work_pool_queue_size}

* 설명: 단일 노드에서 처리할 수 있는 비동기 작업 수의 상한입니다.
* 기본값: 4096

#### `fragment_mgr_asynic_work_pool_thread_num_min` {#fragment_mgr_asynic_work_pool_thread_num_min}

* 설명: 비동기 작업을 실행하는 최소 스레드 수입니다. 기본적으로 최소 16개의 스레드를 사용합니다.
* 기본값: 16

#### `fragment_mgr_asynic_work_pool_thread_num_max` {#fragment_mgr_asynic_work_pool_thread_num_max}

* 설명: 비동기 작업에 따라 스레드를 동적으로 생성하며 최대 512개까지 생성할 수 있습니다.
* 기본값: 512

#### `doris_scanner_row_num` {#doris_scanner_row_num}

* 설명: 각 스캔 스레드가 한 번 실행될 때 반환하는 최대 행 수입니다.
* 기본값: 16384

#### `doris_scanner_row_bytes` {#doris_scanner_row_bytes}

* 설명: 프래그먼트가 한 번의 읽기에서 처리하는 행 데이터의 바이트 수입니다.
    - 참고로 열이 많은 테이블에서 `select *` 실행이 멈추면 이 값을 조정할 수 있습니다.
* 기본값: 10485760

#### `doris_scanner_thread_pool_queue_size` {#doris_scanner_thread_pool_queue_size}

* 유형: int32
* 설명: Scanner 스레드 풀의 큐 길이입니다. Doris는 스캔 시 각 Scanner를 스레드 작업으로 스레드 풀에 제출하고 실행 순서를 기다립니다. 큐가 가득 차면 빈자리가 생길 때까지 후속 작업의 제출이 차단됩니다.
* 기본값: 102400

#### `doris_scanner_thread_pool_thread_num` {#doris_scanner_thread_pool_thread_num}

* 유형: int32
* 설명: Scanner 스레드 풀의 스레드 수입니다. Doris는 스캔 시 각 Scanner를 스레드 작업으로 스레드 풀에 제출해 실행을 예약합니다. 이 항목으로 Scanner 스레드 풀의 크기를 정합니다.
* 기본값: CPU 코어 수에 따라 `max(48, 2 * num_of_cpu_cores)`로 결정됩니다.

#### `doris_max_remote_scanner_thread_pool_thread_num` {#doris_max_remote_scanner_thread_pool_thread_num}

* 유형: int32
* 설명: 원격 Scanner 스레드 풀의 최대 스레드 수입니다. 이 풀은 모든 외부 데이터 소스의 스캔 작업에 사용됩니다.
* 기본값: 512

#### `exchg_node_buffer_size_bytes` {#exchg_node_buffer_size_bytes}

* 유형: int32
* 설명: ExchangeNode의 버퍼 큐 크기(바이트)입니다. 송신 측에서 보낸 데이터가 ExchangeNode의 버퍼 크기를 초과하면, 버퍼에 데이터를 쓸 공간이 생길 때까지 후속 전송이 차단됩니다.
* 기본값: 10485760

#### `doris_scan_range_max_mb` {#doris_scan_range_max_mb}

* 유형: int32
* 설명: 각 OlapScanner가 읽는 데이터의 최대 크기입니다.
* 기본값: 1024

### 컴팩션 {#compaction}

#### `disable_auto_compaction` {#disable_auto_compaction}

* 유형: bool
* 설명: 자동 컴팩션 작업을 비활성화할지 설정합니다.
  - 일반적으로 이 설정은 끈 상태로 유지합니다. 디버깅이나 테스트 환경에서 컴팩션을 수동으로 실행하려면 이 설정을 켤 수 있습니다.
* 기본값: false

#### `enable_vertical_compaction` {#enable_vertical_compaction}

* 유형: bool
* 설명: 수직 컴팩션을 활성화할지 설정합니다.
* 기본값: true

#### `vertical_compaction_num_columns_per_group` {#vertical_compaction_num_columns_per_group}

* 유형: int32
* 설명: 수직 컴팩션에서 그룹당 열 수입니다.
* 기본값: 5

#### `vertical_compaction_max_row_source_memory_mb` {#vertical_compaction_max_row_source_memory_mb}

* 유형: int32
* 설명: 수직 컴팩션에서 row_source_buffer가 사용할 수 있는 최대 메모리입니다. 단위는 MB입니다.
* 기본값: 200

#### `vertical_compaction_max_segment_size` {#vertical_compaction_max_segment_size}

* 유형: int32
* 설명: 수직 컴팩션에서 생성하는 세그먼트 파일의 최대 크기입니다. 단위는 m 바이트입니다.
* 기본값: 268435456

#### `enable_ordered_data_compaction` {#enable_ordered_data_compaction}

* 유형: bool
* 설명: 정렬된 데이터의 컴팩션을 활성화할지 설정합니다.
* 기본값: true

#### `ordered_data_compaction_min_segment_size` {#ordered_data_compaction_min_segment_size}

* 유형: int32
* 설명: 정렬된 데이터의 컴팩션에 사용할 입력 Rowset의 최소 세그먼트 크기입니다. 단위는 m 바이트입니다.
* 기본값: 10485760

#### `max_base_compaction_threads` {#max_base_compaction_threads}

* 유형: int32
* 설명: 베이스 컴팩션 스레드 풀의 최대 스레드 수입니다. -1이면 디스크당 스레드 하나를 사용합니다.
* 기본값: 4

#### `generate_compaction_tasks_interval_ms` {#generate_compaction_tasks_interval_ms}

* 설명: 컴팩션 작업을 생성하는 최소 간격(ms)입니다.
* 기본값: 10 (ms)

#### `base_compaction_min_rowset_num` {#base_compaction_min_rowset_num}

* 설명: 베이스 컴팩션을 트리거하는 조건 중 하나로, 누적 파일 수가 이 값에 도달하면 베이스 컴팩션이 실행됩니다.
* 기본값: 5

#### `base_compaction_min_data_ratio` {#base_compaction_min_data_ratio}

* 설명: 베이스 컴팩션을 트리거하는 조건 중 하나로, 베이스 파일 크기에 대한 누적 파일 크기의 비율이 이 값에 도달하면 베이스 컴팩션이 실행됩니다.
* 기본값: 0.3 (30%)

#### `total_permits_for_compaction_score` {#total_permits_for_compaction_score}

* 유형: int64
* 설명: 모든 컴팩션 작업이 보유할 수 있는 허가량의 상한입니다. 이 값으로 컴팩션의 메모리 사용량을 제한할 수 있습니다.
* 기본값: 10000
* 동적 변경 가능: 예

#### `compaction_promotion_size_mbytes` {#compaction_promotion_size_mbytes}

* 유형: int64
* 설명: 누적 컴팩션에서 생성한 Rowset의 전체 디스크 크기가 이 값을 초과하면 그 Rowset을 베이스 컴팩션에 사용합니다. 단위는 MB입니다.
  - 일반적으로 2G 미만으로 설정하면 누적 컴팩션이 오래 걸려 버전이 쌓이는 것을 방지할 수 있습니다.
* 기본값: 1024

#### `compaction_promotion_ratio` {#compaction_promotion_ratio}

* 유형: double
* 설명: 누적 컴팩션의 출력 Rowset이 차지하는 전체 디스크 크기를 베이스 버전 Rowset의 크기와 비교합니다. 이 비율이 설정값을 초과하면 해당 Rowset을 베이스 컴팩션에 사용합니다.
  - 일반적으로 0.1 이하, 0.02 이상으로 설정하는 것이 좋습니다.
* 기본값: 0.05

#### `compaction_promotion_min_size_mbytes` {#compaction_promotion_min_size_mbytes}

* 유형: int64
* 설명: 누적 컴팩션에서 생성한 Rowset의 전체 디스크 크기가 이 값보다 작으면 해당 Rowset은 누적 컴팩션의 대상으로 남습니다. 단위는 MB입니다.
  - 일반적으로 512m 이내로 설정합니다. 값이 너무 크면 초기 베이스 버전의 크기가 작아 베이스 컴팩션이 실행되지 않습니다.
* 기본값: 128

#### `compaction_min_size_mbytes` {#compaction_min_size_mbytes}

* 유형: int64
* 설명: 누적 컴팩션 시 병합 대상 Rowset의 전체 디스크 크기가 이 값을 초과하면 레벨 정책에 따라 나누어 병합합니다. 이 값보다 작으면 바로 병합합니다. 단위는 MB입니다.
  - 일반적으로 128m 이내로 설정합니다. 값이 너무 크면 누적 컴팩션의 쓰기 증폭이 커집니다.
* 기본값: 64

#### `default_rowset_type` {#default_rowset_type}

* 유형: string
* 설명: BE가 기본으로 선택하는 저장 형식입니다. 설정 가능한 값은 "**ALPHA**"와 "**BETA**"입니다. 다음 경우에 사용합니다.
  - 테이블의 storage_format이 Default이면 이 값을 BE의 저장 형식으로 사용합니다.
  - BE가 컴팩션을 수행할 때의 저장 형식을 정합니다.
* 기본값: BETA

#### `cumulative_compaction_min_deltas` {#cumulative_compaction_min_deltas}

* 설명: 누적 컴팩션 정책에서 요구하는 증분 파일의 최소 개수입니다.
* 기본값: 5

#### `cumulative_compaction_max_deltas` {#cumulative_compaction_max_deltas}

* 설명: 누적 컴팩션 정책에서 허용하는 증분 파일의 최대 개수입니다.
* 기본값: 1000

#### `base_compaction_trace_threshold` {#base_compaction_trace_threshold}

* 유형: int32
* 설명: 베이스 컴팩션의 추적 정보를 로그에 남기는 시간 임계값(초)입니다.
* 기본값: 10

베이스 컴팩션은 시간이 오래 걸리는 백그라운드 작업입니다. 이 설정은 작업의 추적 정보를 언제 기록할지 결정합니다. 로그 파일에 기록되는 추적 정보의 예시는 다음과 같습니다.

```
W0610 11:26:33.804431 56452 storage_engine.cpp:552] execute base compaction cost 0.00319222
BaseCompaction:546859:
  - filtered_rows: 0
   - input_row_num: 10
   - input_rowsets_count: 10
   - input_rowsets_data_size: 2.17 KB
   - input_segments_num: 10
   - merge_rowsets_latency: 100000.510ms
   - merged_rows: 0
   - output_row_num: 10
   - output_rowset_data_size: 224.00 B
   - output_segments_num: 1
0610 11:23:03.727535 (+     0us) storage_engine.cpp:554] start to perform base compaction
0610 11:23:03.728961 (+  1426us) storage_engine.cpp:560] found best tablet 546859
0610 11:23:03.728963 (+     2us) base_compaction.cpp:40] got base compaction lock
0610 11:23:03.729029 (+    66us) base_compaction.cpp:44] rowsets picked
0610 11:24:51.784439 (+108055410us) compaction.cpp:46] got concurrency lock and start to do compaction
0610 11:24:51.784818 (+   379us) compaction.cpp:74] prepare finished
0610 11:26:33.359265 (+101574447us) compaction.cpp:87] merge rowsets finished
0610 11:26:33.484481 (+125216us) compaction.cpp:102] output rowset built
0610 11:26:33.484482 (+     1us) compaction.cpp:106] check correctness finished
0610 11:26:33.513197 (+ 28715us) compaction.cpp:110] modify rowsets finished
0610 11:26:33.513300 (+   103us) base_compaction.cpp:49] compaction finished
0610 11:26:33.513441 (+   141us) base_compaction.cpp:56] unused rowsets have been moved to GC queue
```

#### `cumulative_compaction_trace_threshold` {#cumulative_compaction_trace_threshold}

* 유형: int32
* 설명: 누적 컴팩션의 추적 정보를 로그에 남기는 시간 임계값(초)입니다.
  - `base_compaction_trace_threshold`와 유사합니다.
* 기본값: 2

#### `compaction_task_num_per_disk` {#compaction_task_num_per_disk}

* 유형: int32
* 설명: 디스크(HDD) 하나에서 병렬로 실행하는 컴팩션 작업 수입니다.
* 기본값: 4

#### `compaction_task_num_per_fast_disk` {#compaction_task_num_per_fast_disk}

* 유형: int32
* 설명: 고속 디스크(SSD) 하나에서 병렬로 실행하는 컴팩션 작업 수입니다.
* 기본값: 8

#### `cumulative_compaction_rounds_for_each_base_compaction_round` {#cumulative_compaction_rounds_for_each_base_compaction_round}

* 유형: int32
* 설명: 작업을 생성할 때 베이스 컴팩션 한 번당 누적 컴팩션을 몇 번 실행할지 정합니다.
* 기본값: 9

#### `max_cumu_compaction_threads` {#max_cumu_compaction_threads}

* 유형: int32
* 설명: 누적 컴팩션 스레드 풀의 최대 스레드 수입니다. -1이면 디스크당 스레드 하나를 사용합니다.
* 기본값: -1

#### `enable_segcompaction` {#enable_segcompaction}

* 유형: bool
* 설명: 데이터 적재 중 세그먼트 컴팩션을 사용해 -238 오류를 방지할지 설정합니다.
* 기본값: true

#### `segcompaction_batch_size` {#segcompaction_batch_size}

* 유형: int32
* 설명: 세그먼트 수가 이 임계값을 초과하면 세그먼트 컴팩션이 실행됩니다. 이 값은 세그먼트 컴팩션 작업 한 건에서 처리할 원본 세그먼트의 최대 개수이기도 합니다.
* 기본값: 10

#### `segcompaction_candidate_max_rows` {#segcompaction_candidate_max_rows}

* 유형: int32
* 설명: 원본 세그먼트 하나에 허용되는 최대 행 수입니다. 이를 초과하는 세그먼트는 건너뜁니다.
* 기본값: 1048576

#### `segcompaction_candidate_max_bytes` {#segcompaction_candidate_max_bytes}

* 유형: int64
* 설명: 원본 세그먼트 하나에 허용되는 최대 파일 크기입니다. 이를 초과하는 세그먼트는 건너뜁니다.
* 기본값: 104857600

#### `segcompaction_task_max_rows` {#segcompaction_task_max_rows}

* 유형: int32
* 설명: 세그먼트 컴팩션 작업 한 건에서 처리할 수 있는 최대 전체 행 수입니다.
* 기본값: 1572864

#### `segcompaction_task_max_bytes` {#segcompaction_task_max_bytes}

* 유형: int64
* 설명: 세그먼트 컴팩션 작업 한 건에서 처리할 수 있는 최대 전체 파일 크기입니다.
* 기본값: 157286400

#### `segcompaction_num_threads` {#segcompaction_num_threads}

* 유형: int32
* 설명: 전역 세그먼트 컴팩션 스레드 풀의 크기입니다.
* 기본값: 5

#### `disable_compaction_trace_log` {#disable_compaction_trace_log}

* 유형: bool
* 설명: 컴팩션 추적 로그를 비활성화할지 설정합니다.
  - true로 설정하면 `cumulative_compaction_trace_threshold`와 `base_compaction_trace_threshold`가 적용되지 않으며 추적 로그를 기록하지 않습니다.
* 기본값: true

#### `pick_rowset_to_compact_interval_sec` {#pick_rowset_to_compact_interval_sec}

* 유형: int64
* 설명: 컴팩션할 Rowset을 선택하는 간격(초)입니다.
* 기본값: 86400

#### `update_replica_infos_interval_seconds` {#update_replica_infos_interval_seconds}

* 설명: 피어 복제본 정보를 갱신하는 최소 간격(초)입니다.
* 기본값: 60 (s)

#### `cold_data_compaction_score_threshold` {#cold_data_compaction_score_threshold}

* 유형: int32
* 설명: 콜드 데이터의 컴팩션을 시작하기 전에 적용하는 최소 점수 임계값입니다. 콜드 데이터의 컴팩션 점수가 이 값을 초과하면 컴팩션 실행을 검토합니다. 값을 조정해 원격 스토리지에 있는 콜드 데이터의 컴팩션 빈도와 실행 강도를 제어할 수 있습니다. 3.1.3 버전부터 지원합니다.
* 기본값: 100

#### `cold_data_compaction_thread_num` {#cold_data_compaction_thread_num}

* 유형: int32
* 설명: 콜드 데이터 컴팩션에 사용하는 스레드 수로, 작업의 병렬도를 결정합니다. 값을 높이면 동시에 더 많은 컴팩션 작업을 실행할 수 있어 처리량이 향상될 수 있지만 리소스 사용량도 늘어납니다.
* 기본값: 2

#### `cold_data_compaction_interval_sec` {#cold_data_compaction_interval_sec}

* 유형: int32
* 설명: 콜드 데이터 컴팩션을 트리거하는 간격(초)입니다. 간격을 줄이면 컴팩션 실행 여부를 더 자주 확인하므로 정리가 빨라질 수 있지만 리소스 사용량도 늘어날 수 있습니다.
* 기본값: 1800 (초)

#### `enable_compaction_pause_on_high_memory` {#enable_compaction_pause_on_high_memory}

* 유형: bool
* 설명: 프로세스 메모리 사용량이 높을 때 컴팩션을 일시 중지할지 설정합니다. 동적으로 변경할 수 있습니다.
  - 활성화하면 BE는 메모리가 부족할 때 컴팩션을 일시 중지하여 쿼리와 데이터 적재를 우선 처리합니다.
  - 컴팩션을 일시 중지하면 점수가 높은 태블릿의 병합이 더 어려워져, 줄이려던 메타데이터와 메모리 사용량이 오히려 더 늘어날 수 있습니다. **4.0.8 버전부터 기본값이 `true`에서 `false`로 변경**되어, 기본 설정에서는 메모리 사용량이 높아도 컴팩션을 일시 중지하지 않습니다.
  - 이전 동작을 유지하려면 `true`로 다시 설정합니다.
* 기본값: false (4.0.8 이전에는 true)

### 데이터 적재 {#load}

#### `request_cdc_client_timeout_ms` {#request_cdc_client_timeout_ms}

* 유형: int32
* 설명: CDC 클라이언트 요청의 제한 시간(밀리초)입니다. 동적으로 변경할 수 있습니다. 4.1.5 버전에서는 더 오래 걸리는 CDC 요청을 처리할 수 있도록 기본값을 `60000`에서 `120000`으로 늘렸습니다.
* 기본값: 120000 (60000은 4.1.5 이전 기본값)

#### `enable_table_memtable_flush_backpressure` {#enable_table_memtable_flush_backpressure}

* 유형: bool
* 설명: 4.1.4 버전에 추가되었습니다. 이 BE에서 특정 테이블의 플러시 대기 MemTable이 너무 많을 때 해당 테이블에 대한 새 쓰기를 차단할지 설정합니다. FE의 `enable_adaptive_random_bucket_load` 설정과 함께 사용해 적응형 랜덤 버킷으로 데이터를 적재할 때 MemTable이 쌓여 메모리 사용량이 늘어나는 것을 방지합니다.
* 기본값: true

#### `table_memtable_flush_pending_count_limit` {#table_memtable_flush_pending_count_limit}

* 유형: int32
* 설명: 4.1.4 버전에 추가되었습니다. 하나의 테이블에 대해 이 BE에서 플러시를 기다릴 수 있는 MemTable의 최대 개수입니다. 한도를 초과하면 대기 개수가 한도 아래로 떨어질 때까지 새 쓰기를 차단합니다. `enable_table_memtable_flush_backpressure = true`일 때만 적용됩니다.
* 기본값: 10

#### `group_commit_max_wal_num_per_table` {#group_commit_max_wal_num_per_table}

* 유형: int32
* 설명: 4.1.4 버전에 추가되었습니다. 테이블 하나에 존재할 수 있는 Group Commit WAL 파일의 최대 개수입니다. `0`이면 한도가 없습니다. WAL 재생이 계속 실패해 WAL 파일 수가 한도를 넘으면 해당 테이블의 `async_mode` Group Commit 데이터 적재는 `EXCEEDED_LIMIT` 오류로 거부되며 `Too many group commit async WALs for table ...`과 같은 메시지가 표시됩니다. 이 한도는 WAL 파일이 무한히 쌓여 디스크가 가득 차는 것을 방지합니다.
* 기본값: 10

#### `enable_stream_load_record` {#enable_stream_load_record}

* 유형: bool
* 설명: Stream Load 이력을 기록할지 설정합니다. 기본값은 false입니다.
* 기본값: false

#### `load_data_reserve_hours` {#load_data_reserve_hours}

* 설명: mini load 데이터 파일의 보존 시간입니다. 이 시간이 지나면 파일이 삭제됩니다.
* 기본값: 4 (h)

#### `push_worker_count_high_priority` {#push_worker_count_high_priority}

* 설명: HIGH 우선순위의 데이터 적재 작업을 처리하는 스레드 수입니다.
* 기본값: 3

#### `push_worker_count_normal_priority` {#push_worker_count_normal_priority}

* 설명: NORMAL 우선순위의 데이터 적재 작업을 처리하는 스레드 수입니다.
* 기본값: 3

#### `enable_single_replica_load` {#enable_single_replica_load}

* 설명: 단일 복제본으로 데이터를 적재하는 기능을 활성화할지 설정합니다.
* 기본값: true

#### `load_error_log_reserve_hours` {#load_error_log_reserve_hours}

* 설명: 데이터 적재 오류 로그가 삭제되기까지의 보존 시간입니다.
* 기본값: 48 (h)

#### `load_error_log_limit_bytes` {#load_error_log_limit_bytes}

* 설명: 이 크기를 초과하는 데이터 적재 오류 로그는 잘립니다.
* 기본값: 209715200 (바이트)

#### `load_process_max_memory_limit_percent` {#load_process_max_memory_limit_percent}

* 설명: 단일 노드에서 모든 데이터 적재 스레드가 사용할 수 있는 메모리 상한의 비율입니다. 기본값은 50%입니다.
  - Doris 업그레이드 시 데이터 적재 성능에 영향을 주지 않도록 기본값을 높게 설정했습니다. 필요한 경우 환경에 맞게 조정합니다.
* 기본값: 50 (%)

#### `load_process_soft_mem_limit_percent` {#load_process_soft_mem_limit_percent}

* 설명: 단일 노드의 데이터 적재 메모리 한도에 적용하는 소프트 한도의 비율입니다. 예를 들어 모든 적재 작업의 메모리 한도가 20GB이면 소프트 한도는 기본적으로 그 값의 50%인 10GB입니다. 적재 메모리 사용량이 소프트 한도를 초과하면 메모리를 가장 많이 사용하는 작업을 플러시해 메모리를 확보합니다. 기본값은 50%입니다.
* 기본값: 50 (%)

#### `slave_replica_writer_rpc_timeout_sec` {#slave_replica_writer_rpc_timeout_sec}

* 유형: int32
* 설명: 단일 복제본으로 데이터를 적재할 때 주 복제본과 보조 복제본 간 brpc 통신의 제한 시간입니다.
* 기본값: 60

#### `max_segment_num_per_rowset` {#max_segment_num_per_rowset}

* 유형: int32
* 설명: 데이터 적재 시 새로 생성된 Rowset에 포함할 수 있는 세그먼트 수를 제한합니다. 임계값을 초과하면 -238 오류와 함께 적재가 실패합니다. 세그먼트가 너무 많으면 컴팩션이 많은 메모리를 사용해 OOM 오류가 발생할 수 있습니다.
* 기본값: 200

#### `high_priority_flush_thread_num_per_store` {#high_priority_flush_thread_num_per_store}

* 유형: int32
* 설명: 우선순위가 높은 데이터 적재 작업에 할당하는 저장 경로당 플러시 스레드 수입니다.
* 기본값: 1

#### `routine_load_consumer_pool_size` {#routine_load_consumer_pool_size}

* 유형: int32
* 설명: Routine Load에 사용하는 데이터 컨슈머의 캐시 개수입니다.
* 기본값: 10

#### `multi_table_batch_plan_threshold` {#multi_table_batch_plan_threshold}

* 유형: int32
* 설명: 단일 스트림에서 여러 테이블에 데이터를 적재할 때 사용합니다. Kafka에서 받은 메시지 배치의 크기가 이 임계값을 초과하면 관련된 모든 테이블의 실행 계획을 요청합니다.
* 기본값: 200

#### `multi_table_max_wait_tables` {#multi_table_max_wait_tables}

* 유형: int32
* 설명: 단일 스트림에서 여러 테이블에 데이터를 적재할 때 사용합니다. Kafka에서 메시지 배치를 수신한 후 실행 계획을 기다리는 테이블 수가 이 임계값을 초과하면 관련된 모든 테이블의 실행 계획을 요청합니다. 이 설정은 한꺼번에 너무 많은 계획을 요청하고 실행하는 것을 방지합니다. 여러 테이블의 데이터를 작은 배치로 나누어 처리하면 개별 RPC의 부하를 줄이고 실시간 데이터 처리 성능을 높일 수 있습니다.
* 기본값: 5

#### `single_replica_load_download_num_workers` {#single_replica_load_download_num_workers}

* 유형: int32
* 설명: 단일 복제본으로 데이터를 적재할 때 세그먼트 다운로드에 사용하는 HTTP 워커 스레드 수입니다. 동시 데이터 적재 작업이 늘어나면 보조 복제본이 주 복제본의 데이터 파일을 제때 동기화할 수 있도록 이 값을 조정할 수 있습니다. 필요한 경우 `webserver_num_workers`도 높여 I/O 성능을 개선할 수 있습니다.
* 기본값: 64

#### `load_task_high_priority_threshold_second` {#load_task_high_priority_threshold_second}

* 유형: int32
* 설명: 데이터 적재 작업의 제한 시간이 이 임계값보다 짧으면 Doris는 우선순위가 높은 작업으로 처리합니다. 우선순위가 높은 작업은 별도의 플러시 스레드 풀을 사용합니다.
* 기본값: 120

#### `min_load_rpc_timeout_ms` {#min_load_rpc_timeout_ms}

* 유형: int32
* 설명: 데이터 적재 작업에서 각 RPC의 최소 제한 시간입니다.
* 기본값: 20

#### `kafka_api_version_request` {#kafka_api_version_request}

* 유형: bool
* 설명: 사용하는 Kafka 버전이 0.10.0.0 미만이면 이 값을 false로 설정해야 합니다.
* 기본값: true

#### `kafka_broker_version_fallback` {#kafka_broker_version_fallback}

* 설명: 사용하는 Kafka 버전이 0.10.0.0 미만이고 kafka_api_version_request가 false이면 kafka_broker_version_fallback에 설정된 대체 버전을 사용합니다. 유효한 값은 0.9.0.x, 0.8.x.y입니다.
* 기본값: 0.10.0

#### `max_consumer_num_per_group` {#max_consumer_num_per_group}

* 설명: Routine Load의 데이터 컨슈머 그룹당 최대 컨슈머 수입니다.
* 기본값: 3

#### `streaming_load_max_mb` {#streaming_load_max_mb}

* 유형: int64
* 설명: Stream Load 요청 한 건의 본문 최대 크기를 제한합니다. `read_json_by_line=true`를 지정하지 않은 JSON 데이터 적재에는 `streaming_load_json_max_mb`도 적용됩니다.
  - Stream Load는 일반적으로 수 GB 미만의 데이터를 적재하는 데 적합합니다. 지나치게 큰 데이터에는 적합하지 않습니다.
* 기본값: 102400 (MB)
* 동적 변경 가능: 예

이 값은 소스 코드의 기본값입니다. 실제 적용 값은 배포 설정에 따라 달라집니다. ADMIN_PRIV 권한이 있는 사용자는 `SHOW BACKEND CONFIG LIKE 'streaming_load_max_mb';`를 실행하여 각 BE의 실제 적용 값을 확인할 수 있습니다. 이 항목은 BE를 재시작하지 않고 동적으로 변경할 수 있습니다. 관리형 클라우드 서비스를 사용하는 경우 서비스에서 제공하는 설정 기능을 이용하거나 관리자에게 값의 확인 또는 조정을 요청하세요.

**버전별 변경 이력**

- 3.x 계열에서는 `streaming_load_max_mb`의 기본값이 10240 MB(10 GB)에서 102400 MB(100 GB)로 증가했습니다. 이 변경은 Doris 3.0.2부터 적용됩니다. Doris 3.0.0과 3.0.1의 기본값은 10 GB입니다.
- 2.1 계열에서는 2.1.7에 같은 변경이 적용되었습니다.
- Doris 4.x 및 dev의 기본값은 100 GB입니다. 실제 적용 값은 배포 설정에 따라 달라집니다.

#### `streaming_load_json_max_mb` {#streaming_load_json_max_mb}

* 유형: int64
* 설명: 한 번의 Stream Load에서 허용하는 JSON 데이터의 최대 크기입니다. 단위는 MB입니다.
  - JSON과 같이 분할할 수 없는 형식은 Doris가 파싱하기 전에 전체 데이터를 메모리로 읽어야 합니다. 이 값으로 한 번의 Stream Load에서 적재할 수 있는 데이터 크기를 제한합니다.
* 기본값: 100
* 동적 변경 가능: 예

#### `olap_table_sink_send_interval_microseconds` {#olap_table_sink_send_interval_microseconds}

* 설명: 데이터 적재 중에는 폴링 스레드가 코디네이터의 싱크 노드에서 대상 BE로 데이터를 전송합니다. 이 스레드는 `olap_table_sink_send_interval_microseconds` 마이크로초마다 전송할 데이터가 있는지 확인합니다.
* 기본값: 1000

#### `olap_table_sink_send_interval_auto_partition_factor` {#olap_table_sink_send_interval_auto_partition_factor}

* 설명: 자동 파티셔닝이 활성화된 테이블에 데이터를 적재할 때는 `olap_table_sink_send_interval_microseconds`의 간격이 너무 길 수 있습니다. 이 경우 해당 간격에 이 계수를 곱해 실제 간격을 계산합니다.
* 기본값: 0.001

#### `enable_group_commit_streamload_be_forward` {#enable_group_commit_streamload_be_forward}

* 유형: bool
* 설명: 컴퓨팅·스토리지 분리 모드에서 Group Commit에 대한 Stream Load 요청을 BE 간에 전달할지 설정합니다. Doris 4.0 계열에서는 4.0.8, 4.1 계열에서는 4.1.4 버전에 추가되었습니다. 동적으로 변경할 수 있습니다.
  - 로드 밸런서가 같은 테이블의 Group Commit 요청을 여러 BE에 무작위로 분산하면 요청을 효율적으로 일괄 처리하기 어렵습니다. 이 설정을 활성화하면 BE가 요청을 하나의 대상 BE로 전달합니다.
  - **4.0.8 버전부터 이 설정으로 BE 엔드포인트 `/api/{db}/{table}/_stream_load_forward`에 대한 요청을 제어합니다. 값이 `false`이면 엔드포인트는 `403 Forbidden`을 반환하며 메시지는 `Stream load forward is disabled`입니다. `true`이면 요청이 인증을 통과해야 하며 전역 `LOAD` 권한도 필요합니다.**
  - 이 전달 기능을 사용하는 배포 환경에서는 FE와 BE 모두에서 값을 `true`로 설정해야 합니다. [FE 구성](./fe-config)의 같은 이름을 가진 항목을 참조하세요.
* 기본값: false

### 스레드 {#thread}

#### `delete_worker_count` {#delete_worker_count}

* 설명: 데이터 삭제 작업을 수행하는 스레드 수입니다.
* 기본값: 3

#### `clear_transaction_task_worker_count` {#clear_transaction_task_worker_count}

* 설명: 트랜잭션을 정리하는 스레드 수입니다.
* 기본값: 1

#### `clone_worker_count` {#clone_worker_count}

* 설명: 복제 작업을 수행하는 스레드 수입니다.
* 기본값: 3

#### `be_service_threads` {#be_service_threads}

* 유형: int32
* 설명: FE 요청을 처리하는 BE Thrift 서버의 실행 스레드 수입니다.
* 기본값: 64

#### `download_worker_count` {#download_worker_count}

* 설명: 다운로드 스레드 수입니다.
* 기본값: 1

#### `drop_tablet_worker_count` {#drop_tablet_worker_count}

* 설명: 태블릿을 삭제하는 스레드 수입니다.
* 기본값: 3

#### `flush_thread_num_per_store` {#flush_thread_num_per_store}

* 설명: 저장 경로당 MemTable을 플러시하는 스레드 수입니다.
* 기본값: 2

#### `publish_version_worker_count` {#publish_version_worker_count}

* 설명: 버전을 게시하는 스레드 수입니다.
* 기본값: 8

#### `upload_worker_count` {#upload_worker_count}

* 설명: 파일 업로드에 사용하는 최대 스레드 수입니다.
* 기본값: 1

#### `webserver_num_workers` {#webserver_num_workers}

* 설명: 웹 서버의 기본 워커 스레드 수입니다.
* 기본값: 48

#### `send_batch_thread_pool_thread_num` {#send_batch_thread_pool_thread_num}

* 유형: int32
* 설명: SendBatch 스레드 풀의 스레드 수입니다. NodeChannel이 데이터를 전송할 때 각 NodeChannel의 SendBatch 연산을 스레드 작업으로 스레드 풀에 제출해 실행을 예약합니다. 이 항목으로 SendBatch 스레드 풀의 크기를 정합니다.
* 기본값: 64

#### `send_batch_thread_pool_queue_size` {#send_batch_thread_pool_queue_size}

* 유형: int32
* 설명: SendBatch 스레드 풀의 큐 길이입니다. NodeChannel이 데이터를 전송할 때 각 NodeChannel의 SendBatch 연산을 스레드 작업으로 스레드 풀에 제출하고 실행 순서를 기다립니다. 큐가 가득 차면 빈자리가 생길 때까지 후속 작업의 제출이 차단됩니다.
* 기본값: 102400

#### `make_snapshot_worker_count` {#make_snapshot_worker_count}

* 설명: 스냅샷을 생성하는 스레드 수입니다.
* 기본값: 5

#### `release_snapshot_worker_count` {#release_snapshot_worker_count}

* 설명: 스냅샷을 해제하는 스레드 수입니다.
* 기본값: 5

### 메모리 {#memory}

#### `madvise_huge_pages` {#madvise_huge_pages}

* 유형: bool
* 설명: Linux의 Huge Pages를 사용할지 설정합니다.
* 기본값: false

#### `max_memory_sink_batch_count` {#max_memory_sink_batch_count}

* 설명: 외부 스캔 캐시에 저장할 수 있는 최대 배치 수입니다. 캐시에는 max_memory_cache_batch_count * batch_size개의 행을 저장할 수 있습니다. 이 설정의 기본값은 20이고 batch_size의 기본값은 1024이므로 기본적으로 20 * 1024개의 행을 캐시합니다.
* 기본값: 20

#### `memory_max_alignment` {#memory_max_alignment}

* 설명: 메모리 정렬의 최대 크기입니다.
* 기본값: 16

#### `mmap_buffers` {#mmap_buffers}

* 설명: 메모리 할당에 mmap을 사용할지 설정합니다.
* 기본값: false

#### `memtable_mem_tracker_refresh_interval_ms` {#memtable_mem_tracker_refresh_interval_ms}

* 설명: MemTable 플러시 관리자의 갱신 간격(밀리초)입니다.
* 기본값: 100

#### `zone_map_row_num_threshold` {#zone_map_row_num_threshold}

* 유형: int32
* 설명: 페이지의 행 수가 이 값보다 작으면 데이터 크기 증가를 줄이기 위해 존 맵을 생성하지 않습니다.
* 기본값: 20

#### `memory_mode` {#memory_mode}

* 유형: string
* 설명: tcmalloc의 가비지 컬렉션을 제어합니다. performance 모드에서는 사용량이 90% * mem_limit 이상일 때 Doris가 tcmalloc 캐시 메모리를 해제합니다. 다른 모드에서는 사용량이 50% * mem_limit 이상일 때 해제합니다.
* 기본값: performance

#### `max_sys_mem_available_low_water_mark_bytes` {#max_sys_mem_available_low_water_mark_bytes}

* 유형: int64
* 설명: 시스템의 `/proc/meminfo/MemAvailable`에 적용하는 하한 임계값의 최댓값입니다. 단위는 바이트이며 기본값은 1.6G입니다. 실제 하한 임계값은 min(1.6G, MemTotal * 10%)입니다. 이렇게 하면 메모리가 16G를 초과하는 머신에서 메모리를 과도하게 예약하지 않습니다. 이 최댓값을 높이면 메모리가 16G를 초과하는 머신에서 Full GC용 메모리 버퍼를 더 많이 확보합니다. 값을 낮추면 사용 가능한 메모리를 최대한 활용합니다.
* 기본값: 1717986918

#### `memory_limitation_per_thread_for_schema_change_bytes` {#memory_limitation_per_thread_for_schema_change_bytes}

* 설명: 단일 스키마 변경 작업에 허용되는 최대 메모리입니다.
* 기본값: 2147483648 (2GB)

#### `mem_tracker_consume_min_size_bytes` {#mem_tracker_consume_min_size_bytes}

* 유형: int32
* 설명: TCMalloc 훅에서 MemTracker의 consume 또는 release를 호출할 때 적용하는 최소 크기입니다. 이 값보다 작은 메모리 사용량은 누적하여 MemTracker의 consume 또는 release를 자주 호출하지 않도록 합니다. 값을 낮추면 호출 빈도가 늘어납니다. 값을 높이면 MemTracker 통계의 정확도가 떨어집니다. 이론적으로 MemTracker의 통곗값과 실제 값의 차이는 mem_tracker_consume_min_size_bytes에 해당 MemTracker가 속한 BE 스레드 수를 곱한 값입니다.
* 기본값: 1,048,576

#### `min_buffer_size` {#min_buffer_size}

* 설명: 읽기 버퍼의 최소 크기입니다.
* 기본값: 1024 (바이트)

#### `write_buffer_size` {#write_buffer_size}

* 설명: 플러시하기 전 쓰기 버퍼의 크기입니다.
  - 적재 데이터는 먼저 BE의 메모리 블록에 기록되고, 블록이 임계값에 도달하면 디스크에 기록됩니다. 기본 크기는 200MB입니다. 임계값이 너무 낮으면 BE에 작은 파일이 많이 생성될 수 있습니다. 임계값을 높이면 파일 수를 줄일 수 있지만, 너무 높으면 RPC 시간 초과가 발생할 수 있습니다.
* 기본값: 209,715,200

#### `remote_storage_read_buffer_mb` {#remote_storage_read_buffer_mb}

* 유형: int32
* 설명: HDFS 또는 객체 스토리지에서 파일을 읽을 때 사용하는 캐시 크기입니다.
  - 값을 높이면 원격 데이터 읽기 호출 횟수가 줄어들지만 메모리 사용량은 늘어납니다.
* 기본값: 16 (MB)

#### `file_cache_type` {#file_cache_type}

* 유형: string
* 설명: 파일 캐시 유형입니다. `whole_file_cache`는 전체 세그먼트 파일을 다운로드하고, `sub_file_cache`는 세그먼트 파일을 크기에 따라 여러 파일로 나눕니다. ""로 설정하면 캐시를 사용하지 않습니다. 캐시가 필요한 경우 이 항목을 설정합니다.
* 기본값: ""

#### `path_gc_check` {#path_gc_check}

* 유형: bool
* 설명: 데이터 정리를 위해 경로를 스캔하는 검사 스레드를 활성화할지 설정합니다.
* 기본값: true

#### `path_gc_check_interval_second` {#path_gc_check_interval_second}

* 설명: 데이터 정리용 스캔 스레드의 검사 간격입니다.
* 기본값: 86400 (s)

#### `path_gc_check_step` {#path_gc_check_step}

* 기본값: 1000

#### `path_gc_check_step_interval_ms` {#path_gc_check_step_interval_ms}

* 기본값: 10 (ms)

#### `scan_context_gc_interval_min` {#scan_context_gc_interval_min}

* 설명: 스캔 컨텍스트를 정리하는 GC 스레드의 실행 주기입니다. 단위는 분이며 기본값은 5분입니다.
* 기본값: 5

### 스토리지 {#storage}

#### `inverted_index_skip_norms_for_variant` {#inverted_index_skip_norms_for_variant}

* 유형: bool
* 설명: 4.1.5 버전부터 지원합니다. 동적으로 변경할 수 있습니다. [우선순위 변경](https://github.com/apache/doris/pull/71163)이 적용되지 않은 버전에서는 BE 설정을 `true`로 지정하면 인덱스에 명시된 `"norms" = "true"`까지 덮어씁니다. 변경이 적용된 버전에서는 명시된 인덱스 속성이 우선하며, `norms`가 지정되지 않았을 때만 BE 설정이 적용됩니다. 이전 4.x 릴리스에 이 변경이 포함되어 있다고 가정하지 마세요. Norms를 생략하면 저장 공간을 절약할 수 있지만 Norms가 필요한 BM25 `score()` 계산을 수행할 수 없습니다. [관련성 점수](../../table-design/index/inverted-index/scoring.md)를 참조하세요.
* 기본값: false

#### `default_num_rows_per_column_file_block` {#default_num_rows_per_column_file_block}

* 유형: int32
* 설명: RowBlock 하나에 포함할 데이터 행 수입니다.
* 기본값: 1024

#### `disable_storage_page_cache` {#disable_storage_page_cache}

* 유형: bool
* 설명: 인덱스 캐싱에 페이지 캐시를 사용하지 않도록 설정합니다. BETA 저장 형식에서만 적용되며 일반적으로 false를 권장합니다.
* 기본값: false

#### `disk_stat_monitor_interval` {#disk_stat_monitor_interval}

* 설명: 디스크 상태 검사 간격입니다.
* 기본값: 5 (s)

#### `max_free_io_buffers` {#max_free_io_buffers}

* 설명: IoMgr가 I/O 버퍼 크기별로 예약할 수 있는 최대 버퍼 수입니다. 버퍼 크기는 1024B에서 8MB까지이며, 예약되는 전체 버퍼 크기는 최대 약 2GB입니다.
* 기본값: 128

#### `max_garbage_sweep_interval` {#max_garbage_sweep_interval}

* 설명: 디스크에서 불필요한 데이터를 정리하는 최대 간격입니다.
* 기본값: 3600 (s)

#### `max_percentage_of_error_disk` {#max_percentage_of_error_disk}

* 유형: int32
* 설명: 스토리지 엔진이 허용하는 불량 디스크 비율입니다. 불량 디스크 비율이 이 값을 초과하면 BE가 자동으로 종료됩니다.
* 기본값: 0

#### `min_garbage_sweep_interval` {#min_garbage_sweep_interval}

* 설명: 디스크에서 불필요한 데이터를 정리하는 최소 간격입니다.
* 기본값: 180 (s)

#### `pprof_profile_dir` {#pprof_profile_dir}

* 설명: pprof 프로파일 저장 디렉터리입니다.
* 기본값: ${DORIS_HOME}/log

#### `small_file_dir` {#small_file_dir}

* 설명: SmallFileMgr가 다운로드한 파일을 저장하는 디렉터리입니다.
* 기본값: ${DORIS_HOME}/lib/small_file/

#### `user_function_dir` {#user_function_dir}

* 설명: 사용자 정의 함수(UDF) 디렉터리입니다.
* 기본값: `${DORIS_HOME}/lib/udf`

#### `storage_flood_stage_left_capacity_bytes` {#storage_flood_stage_left_capacity_bytes}

* 설명: 데이터 디렉터리에 남아 있어야 하는 최소 여유 공간(바이트)입니다.
* 기본값: 1073741824

#### `storage_flood_stage_usage_percent` {#storage_flood_stage_usage_percent}

* 설명: storage_flood_stage_usage_percent와 storage_flood_stage_left_capacity_bytes는 데이터 디렉터리에서 사용할 수 있는 최대 용량을 제한합니다.
* 기본값: 90 (90%)

#### `storage_medium_migrate_count` {#storage_medium_migrate_count}

* 설명: 복제 작업에 사용하는 스레드 수입니다.
* 기본값: 1

#### `storage_page_cache_limit` {#storage_page_cache_limit}

* 설명: 스토리지 페이지 캐시의 크기입니다.
* 기본값: 20%

#### `storage_page_cache_shard_size` {#storage_page_cache_shard_size}

* 설명: StoragePageCache의 샤드 크기입니다. 값은 밑이 둘인 거듭제곱이어야 합니다. 잠금 경합을 줄이려면 BE의 코어 수에 가까운 값으로 설정하는 것이 좋습니다.
* 기본값: 16

#### `index_page_cache_percentage` {#index_page_cache_percentage}

* 유형: int32
* 설명: 전체 스토리지 페이지 캐시에서 인덱스 페이지 캐시가 차지하는 비율입니다. 값의 범위는 [0, 100]입니다.
* 기본값: 10

#### `segment_cache_capacity` {#segment_cache_capacity}
* 유형: int32
* 설명: 세그먼트 캐시의 최대 항목 수입니다. 키는 Rowset ID입니다. 하위 호환성을 위해 -1로 설정하면 fd_number * 2/5를 사용합니다.
* 기본값: -1

#### `storage_strict_check_incompatible_old_format` {#storage_strict_check_incompatible_old_format}

* 유형: bool
* 설명: 호환되지 않는 이전 저장 형식을 엄격하게 검사하는 데 사용합니다.
* 기본값: true
* 동적 변경 가능: false

#### `sync_tablet_meta` {#sync_tablet_meta}

* 설명: 스토리지 엔진에서 동기화를 활성화하여 태블릿 메타데이터를 디스크에 저장할지 설정합니다.
* 기본값: true

#### `pending_data_expire_time_sec` {#pending_data_expire_time_sec}

* 설명: 스토리지 엔진이 검증되지 않은 데이터를 보관하는 최대 시간입니다.
* 기본값: 1800 (s)

#### `ignore_rowset_stale_unconsistent_delete` {#ignore_rowset_stale_unconsistent_delete}

* 유형: boolean
* 설명: 병합이 끝나 만료된 Rowset을 삭제하면 일관된 버전 경로를 구성할 수 없는 경우에도 삭제할지 설정합니다.
  - 병합이 끝나 만료된 Rowset의 버전 경로는 반 시간이 지나면 삭제됩니다. 비정상적인 상황에서는 이 버전들을 삭제하면 쿼리에 필요한 일관된 경로를 구성할 수 없습니다. false이면 엄격하게 검사하므로 오류를 보고하고 즉시 종료합니다. true이면 이 오류를 무시하고 실행을 계속합니다. 일반적으로 이 오류를 무시해도 쿼리에 영향이 없지만, FE가 병합된 버전을 지정하면 -230 오류가 발생합니다.
* 기본값: false

#### `create_tablet_worker_count` {#create_tablet_worker_count}

* 설명: BE가 태블릿을 생성하는 데 사용하는 워커 스레드 수입니다.
* 기본값: 3

#### `check_consistency_worker_count` {#check_consistency_worker_count}

* 설명: 태블릿의 체크섬을 계산하는 워커 스레드 수입니다.
* 기본값: 1

#### `max_tablet_version_num` {#max_tablet_version_num}

* 유형: int
* 설명: 단일 태블릿의 버전 수를 제한합니다. 데이터 적재가 너무 잦거나 컴팩션이 제때 수행되지 않아 버전이 과도하게 누적되는 것을 방지합니다. 한도를 초과하면 데이터 적재 작업을 거부합니다.
* 기본값: 2000

#### `tablet_map_shard_size` {#tablet_map_shard_size}

* 설명: tablet_map_lock의 샤드 크기입니다. 값은 2^n, n=0,1,2,3,4입니다. 태블릿 관리 성능을 높이는 데 사용합니다.
* 기본값: 4

#### `tablet_meta_checkpoint_min_interval_secs` {#tablet_meta_checkpoint_min_interval_secs}

* 설명: TabletMeta 체크포인트 스레드의 폴링 간격입니다.
* 기본값: 600 (s)

#### `tablet_meta_checkpoint_min_new_rowsets_num` {#tablet_meta_checkpoint_min_new_rowsets_num}

* 설명: TabletMeta 체크포인트를 저장하는 데 필요한 최소 Rowset 수입니다.
* 기본값: 10

#### `tablet_rowset_stale_sweep_time_sec` {#tablet_rowset_stale_sweep_time_sec}

* 유형: int64
* 설명: 병합이 끝난 Rowset 버전의 정리 시점을 제어합니다. 현재 시각 now()에서 버전 경로에 있는 가장 최근 Rowset의 생성 시각을 뺀 값이 tablet_rowset_stale_sweep_time_sec를 초과하면 해당 경로를 정리하고 병합된 Rowset을 삭제합니다. 단위는 초입니다.
  - 쓰기가 너무 잦으면 FE가 병합된 버전을 조회하지 못해 쿼리에서 -230 오류가 발생할 수 있습니다. 이 값을 높이면 오류를 피할 수 있습니다.
* 기본값: 300

#### `tablet_writer_open_rpc_timeout_sec` {#tablet_writer_open_rpc_timeout_sec}

* 설명: 태블릿 상태 캐시의 갱신 간격입니다.
    - 데이터 적재 중 배치 하나(1024행)를 전송하는 RPC의 제한 시간입니다. 기본값은 60초입니다. 이 RPC에서 여러 메모리 배치를 디스크에 기록할 수 있으며, 이 쓰기 작업 때문에 RPC 시간 초과가 발생할 수 있습니다. 이 값을 조정하여 send batch fail과 같은 시간 초과 오류를 줄일 수 있습니다. write_buffer_size를 높일 때는 이 값도 높여야 합니다.
* 기본값: 60

#### `tablet_writer_ignore_eovercrowded` {#tablet_writer_ignore_eovercrowded}

* 유형: bool
* 설명: 데이터를 쓸 때 발생하는 brpc 오류 '[E1011]The server is overcrowded'를 무시할지 설정합니다.
* 기본값: false

#### `streaming_load_rpc_max_alive_time_sec` {#streaming_load_rpc_max_alive_time_sec}

* 설명: TabletsChannel의 수명입니다. 채널이 이 시간 동안 데이터를 받지 못하면 삭제됩니다.
* 기본값: 1200

#### `alter_tablet_worker_count` {#alter_tablet_worker_count}

* 설명: 스키마 변경을 수행하는 스레드 수입니다.
* 기본값: 3

#### `alter_index_worker_count` {#alter_index_worker_count}

* 설명: 인덱스 변경을 수행하는 스레드 수입니다.
* 기본값: 3

#### `ignore_load_tablet_failure` {#ignore_load_tablet_failure}

* 유형: bool
* 설명: 태블릿을 불러오지 못했을 때 오류를 무시하고 BE 시작을 계속할지 설정합니다.
* 기본값: false

BE가 시작되면 데이터 디렉터리마다 별도의 스레드를 시작해 태블릿 헤더의 메타데이터를 불러옵니다. 기본 설정에서는 데이터 디렉터리에서 태블릿을 불러오지 못하면 시작을 중단합니다. 이때 BE INFO 로그(` be The following error message is seen in the INFO `)에 다음 오류 메시지가 표시됩니다.

```
load tablets from header failed, failed tablets size: xxx, path=xxx
```

이 메시지는 데이터 디렉터리에서 불러오지 못한 태블릿 수를 나타냅니다. 로그에는 실패한 태블릿의 상세 정보도 기록됩니다. 운영자가 직접 원인을 조사해야 합니다. 원인을 확인한 후에는 일반적으로 다음 두 가지 방법으로 복구할 수 있습니다.
  - 태블릿 정보를 복구할 수 없고 다른 복제본이 정상이라면 `meta_tool`로 문제가 있는 태블릿을 삭제할 수 있습니다.
  - `ignore_load_tablet_failure`를 true로 설정하면 BE가 문제가 있는 태블릿을 건너뛰고 정상적으로 시작합니다.

#### `report_disk_state_interval_seconds` {#report_disk_state_interval_seconds}

* 설명: 에이전트가 FE에 디스크 상태를 보고하는 간격입니다.
* 기본값: 60 (s)

#### `result_buffer_cancelled_interval_time` {#result_buffer_cancelled_interval_time}

* 설명: 결과 버퍼를 취소할 때까지 대기하는 시간입니다.
* 기본값: 300 (s)

#### `snapshot_expire_time_sec` {#snapshot_expire_time_sec}

* 설명: 스냅샷 파일 정리 간격입니다.
* 기본값: 172800 (48시간)

### 로그 {#log}

#### `sys_log_dir` {#sys_log_dir}

* 유형: string
* 설명: BE 로그 데이터를 저장하는 디렉터리입니다.
* 기본값: `${DORIS_HOME}/log`

#### `sys_log_level` {#sys_log_level}

* 설명: 로그 수준은 INFO < WARNING < ERROR < FATAL 순입니다.
* 기본값: INFO

#### `sys_log_roll_mode` {#sys_log_roll_mode}

* 설명: 로그 파일을 분할하는 기준 크기입니다. 1G마다 새 로그 파일을 생성합니다.
* 기본값: SIZE-MB-1024

#### `sys_log_roll_num` {#sys_log_roll_num}

* 설명: 보관할 로그 파일 수입니다.
* 기본값: 10

#### `sys_log_verbose_level` {#sys_log_verbose_level}

* 설명: 상세 로그 수준입니다. 코드에서 VLOG로 시작하는 로그의 출력을 제어합니다.
* 기본값: 10

#### `sys_log_verbose_modules` {#sys_log_verbose_modules}

* 설명: 로그를 출력할 모듈입니다. olap을 지정하면 olap 모듈의 로그만 출력합니다.
* 기본값: 비어 있음

#### `aws_log_level` {#aws_log_level}

* 유형: int32
* 설명: AWS SDK의 로그 수준입니다.
  ```
     Off = 0,
     Fatal = 1,
     Error = 2,
     Warn = 3,
     Info = 4,
     Debug = 5,
     Trace = 6
  ```
* 기본값: 3

#### `log_buffer_level` {#log_buffer_level}

* 설명: 로그 플러시 정책입니다. 기본적으로 플러시 전 로그를 메모리에 보관합니다.
* 기본값: 비어 있음

### 기타 {#others}

#### `enable_arrow_input_validation` {#enable_arrow_input_validation}

* 유형: bool
* 설명: 4.1.4 버전에 추가되었습니다. Arrow 데이터를 Doris 내부 열 형식으로 변환하기 전에 Arrow 입력 버퍼를 검증할지 설정합니다. 활성화하면 잘못된 형식의 Arrow 데이터로 인해 BE가 비정상 종료되는 것을 방지할 수 있으며, 검증에 소량의 추가 비용이 발생합니다.
* 기본값: true

#### `report_tablet_interval_seconds` {#report_tablet_interval_seconds}

* 설명: 에이전트가 FE에 OLAP 테이블을 보고하는 간격입니다.
* 기본값: 60 (s)

#### `report_task_interval_seconds` {#report_task_interval_seconds}

* 설명: 에이전트가 FE에 작업 서명을 보고하는 간격입니다.
* 기본값: 10 (s)

#### `periodic_counter_update_period_ms` {#periodic_counter_update_period_ms}

* 설명: 비율 카운터와 샘플링 카운터의 갱신 주기입니다.
* 기본값: 500 (ms)

#### `enable_metric_calculator` {#enable_metric_calculator}

* 설명: true이면 메트릭 계산기를 실행해 BE 관련 메트릭을 수집합니다. false이면 실행하지 않습니다.
* 기본값: true

#### `enable_system_metrics` {#enable_system_metrics}

* 설명: 시스템 메트릭을 활성화하거나 비활성화할지 설정합니다.
* 기본값: true

#### `enable_token_check` {#enable_token_check}

* 설명: 향후 버전과의 호환성을 위해 사용하며 나중에 제거될 예정입니다.
* 기본값: true

#### `max_runnings_transactions_per_txn_map` {#max_runnings_transactions_per_txn_map}

* 설명: 트랜잭션 관리자의 각 txn_partition_map에 저장할 수 있는 최대 트랜잭션 수입니다. 관리자에 너무 많은 트랜잭션이 쌓이는 것을 방지합니다.
* 기본값: 2000

#### `max_download_speed_kbps` {#max_download_speed_kbps}

* 설명: 다운로드 속도의 상한입니다.
* 기본값: 50000 (kb/s)

#### `download_low_speed_time` {#download_low_speed_time}

* 설명: 다운로드 제한 시간입니다.
* 기본값: 300 (s)

#### `download_low_speed_limit_kbps` {#download_low_speed_limit_kbps}

* 설명: 최소 다운로드 속도입니다.
* 기본값: 50 (KB/s)

#### `enable_batch_download` {#enable_batch_download}

* 설명: 파일을 일괄 다운로드할지 설정합니다. binlog를 활성화한 경우 이 설정도 활성화하는 것이 좋습니다.
* 기본값: false

#### `priority_queue_remaining_tasks_increased_frequency` {#priority_queue_remaining_tasks_increased_frequency}

* 설명: BlockingPriorityQueue에서 대기 중인 작업의 우선순위를 높이는 빈도입니다.
* 기본값: 512


#### `jdbc_drivers_dir` {#jdbc_drivers_dir}

* 설명: JDBC 드라이버를 저장하는 기본 디렉터리입니다.
* 기본값: `${DORIS_HOME}/jdbc_drivers`

#### `enable_simdjson_reader` {#enable_simdjson_reader}

* 설명: Stream Load 중 JSON 파싱에 simdjson을 사용할지 설정합니다.
* 기본값: true

#### `user_files_secure_path` {#user_files_secure_path}

* 설명: 테이블 값 함수 `local`로 조회하는 파일의 저장 디렉터리입니다.
* 기본값: `${DORIS_HOME}`

#### `brpc_streaming_client_batch_bytes` {#brpc_streaming_client_batch_bytes}

* 설명: brpc 스트리밍 클라이언트에서 데이터를 전송할 때 사용하는 배치 크기입니다.
* 기본값: 262144

#### `grace_shutdown_wait_seconds` {#grace_shutdown_wait_seconds}

* 설명: 클라우드 네이티브 환경에서는 BE를 클러스터에 추가하거나 제거하는 일이 잦습니다. 종료되는 BE에서 실행 중인 프래그먼트가 있으면 해당 쿼리가 실패합니다. stop_be.sh --grace를 사용하면 실행 중인 쿼리가 실패하지 않도록 모든 쿼리가 끝날 때까지 BE가 대기합니다. 대기 시간이 한도를 넘으면 BE는 즉시 종료합니다. 이 기간에 FE는 해당 BE로 새 쿼리를 보내지 않고 실행 중인 쿼리가 모두 끝날 때까지 기다립니다.
* 기본값: 120

#### `enable_java_support` {#enable_java_support}

* 설명: BE에서 Java JNI를 사용할지 설정합니다. 활성화하면 C++과 Java가 서로 호출할 수 있습니다. 현재 지원하는 항목은 Hudi, Java UDF, JDBC, MaxCompute, Paimon, preload, Avro입니다.
* 기본값: true

#### `group_commit_wal_path` {#group_commit_wal_path}

* Group Commit의 `WAL` 디렉터리입니다.
* 기본값: `wal`이라는 디렉터리를 `storage_root_path`의 각 디렉터리 아래에 생성합니다. 다음은 설정 예시입니다.
  ```
  group_commit_wal_path=/data1/storage/wal;/data2/storage/wal;/data3/storage/wal
  ```

### 컴퓨팅·스토리지 분리 모드 {#compute-and-storage-disaggregated-mode}

#### `deploy_mode` {#deploy_mode-1}

* 기본값: ""

* 설명: BE의 실행 모드입니다. `cloud`는 컴퓨팅·스토리지 분리 모드를 나타냅니다.

#### `meta_service_endpoint` {#meta_service_endpoint}

기본값: ""

* 설명: Meta Service의 엔드포인트는 'host1:port,host2:port' 형식으로 지정합니다. 일반적으로 FE가 하트비트를 통해 BE에 이 값을 전달하므로 별도로 설정할 필요가 없습니다.

#### `enable_file_cache` {#enable_file_cache}

기본값: true (4.1.5부터 기본 활성화, 이전에는 false. 컴퓨팅·스토리지 분리 모드에서는 항상 활성화됩니다.)

* 설명: 파일 캐시를 사용할지 설정합니다. 변경 사항을 적용하려면 BE를 재시작해야 합니다. 세션 변수 `enable_file_cache`도 활성화해야 합니다. 4.1.5 버전에서는 BE 구성과 세션 변수의 기본값이 모두 `true`로 변경되었습니다. 기존에 명시적으로 지정한 구성과 영구 저장된 전역 변수는 각각 확인해야 합니다.

#### `enable_ms_rpc_host_level_rate_limit_dry_run` {#enable_ms_rpc_host_level_rate_limit_dry_run}

* 유형: bool
* 설명: 4.1.5 버전부터 지원하며 동적으로 변경할 수 있습니다. BE에서 Meta Service로 보내는 RPC에 대해 대기 없이 호스트 단위 요청률 제한을 평가합니다. `enable_ms_rpc_host_level_rate_limit`과 독립적으로 작동하므로 해당 설정이 `false`여도 평가를 수행합니다. 두 설정이 모두 `true`이면 드라이런이 우선합니다. 실제로 요청률을 제한하려면 `enable_ms_rpc_host_level_rate_limit`을 활성화하고 이 설정을 비활성화합니다.
* 기본값: true

#### `enable_ms_backpressure_handling_dry_run` {#enable_ms_backpressure_handling_dry_run}

* 유형: bool
* 설명: 4.1.5 버전부터 지원하며 동적으로 변경할 수 있습니다. Meta Service의 `MS_BUSY` 응답에 따라 트리거되는 테이블 단위 적응형 요청률 제한을 대기 없이 평가합니다. `enable_ms_backpressure_handling`과 독립적으로 작동하며 두 설정이 모두 `true`이면 드라이런이 우선합니다. 실제로 테이블 단위 요청률을 제한하려면 `enable_ms_backpressure_handling`을 활성화하고 이 설정을 비활성화합니다.
* 기본값: true

#### `cache_peer_read_failure_threshold` {#cache_peer_read_failure_threshold}

* 유형: int32
* 설명: 4.2.0 버전부터 지원하며 동적으로 변경할 수 있습니다. 특정 피어 주소에 대한 연결 또는 RPC가 이 횟수만큼 연속으로 실패하면 해당 주소의 서킷 브레이커가 열립니다. 실제 적용되는 최솟값은 `1`입니다. 주소 단위 상태를 여러 태블릿의 피어 읽기에서 공유하여 접근할 수 없는 노드에 반복적으로 연결하는 것을 방지합니다.
* 기본값: 3

#### `cache_peer_read_circuit_open_seconds` {#cache_peer_read_circuit_open_seconds}

* 유형: int32
* 설명: 4.2.0 버전부터 지원하며 동적으로 변경할 수 있습니다. 피어의 서킷 브레이커가 열린 상태에서 해당 주소로의 읽기 요청을 거부하는 시간(초)입니다. 음수는 `0`으로 처리합니다. 이 시간이 지나면 복구 여부를 확인하는 요청을 한 번 허용합니다.
* 기본값: 30

#### `delete_bitmap_store_v2_max_bytes_in_fdb` {#delete_bitmap_store_v2_max_bytes_in_fdb}

* 유형: int64
* 설명: 컴퓨팅·스토리지 분리 모드에서 FDB에 직접 저장할 수 있는 Delete Bitmap V2의 직렬화된 최대 크기(바이트)입니다. 동적으로 변경할 수 있습니다. 임계값이 음수가 아니면 한도를 초과하는 데이터는 객체 스토리지의 파일에 저장됩니다. 음수로 지정하면 이 크기 기준의 별도 저장을 비활성화합니다. 4.1.5 버전에서는 기본값을 `1024`에서 `89000`으로 높여 90000바이트 청크에 추가 메시지 필드를 담을 여유를 확보했습니다.
* 기본값: 89000 (1024는 4.1.5 이전 기본값)

#### `enable_remove_agg_pre_rowsets_delete_bitmap_by_keys` {#enable_remove_agg_pre_rowsets_delete_bitmap_by_keys}

* 유형: bool
* 설명: 4.1.5 버전부터 지원하며 동적으로 변경할 수 있습니다. 컴퓨팅·스토리지 분리 모드에서 집계된 과거 Delete Bitmap을 교체할 때 종료 버전의 레코드를 키로 삭제합니다. 범위 삭제를 사용하려면 `false`로 설정합니다. 이 설정은 기존 정리 작업의 레코드 삭제 방식만 변경하며, 별도의 정리 작업을 추가하지 않습니다.
* 기본값: true

#### `enable_remove_pre_rowsets_delete_bitmap_by_keys` {#enable_remove_pre_rowsets_delete_bitmap_by_keys}

* 유형: bool
* 설명: 4.1.5 버전부터 지원하며 동적으로 변경할 수 있습니다. 컴퓨팅·스토리지 분리 모드에서 집계 범위 내 과거 Delete Bitmap을 정리할 때 시작 버전은 포함하고 종료 버전은 제외하여 레코드를 키로 삭제합니다. 범위 삭제를 사용하려면 `false`로 설정합니다. 기존 정리 작업의 설정과 선행 조건은 그대로 적용됩니다.
* 기본값: true

#### `file_cache_path` {#file_cache_path}

기본값: [{"path":"${DORIS_HOME}/file_cache"}]
* 설명: 파일 캐시에 사용할 디스크 경로와 기타 매개변수를 배열로 지정합니다. 디스크마다 배열 항목을 하나씩 추가합니다. `path`는 디스크 경로를 지정하고 `total_size`는 캐시 크기를 제한합니다. -1 또는 0이면 디스크 공간 전체를 사용합니다.
* 형식: [{"path":"/path/to/file_cache","total_size":21474836480,{"path":"/path/to/file_cache2","total_size":21474836480}]

#### `enable_async_file_cache_write` {#enable_async_file_cache_write}

* 유형: bool
* 설명: 4.1.4 버전에 추가되었습니다. 파일 캐시를 비동기로 쓸지 설정합니다. 활성화하면 원격 데이터를 파일 캐시에 기록하는 작업을 백그라운드 스레드 풀에 넘깁니다. 읽기 경로가 차단되지 않아 콜드 읽기 지연 시간이 줄어듭니다.
* 기본값: false

#### `async_file_cache_write_workers_per_disk` {#async_file_cache_write_workers_per_disk}

* 유형: int32
* 설명: 4.1.4 버전에 추가되었습니다. 파일 캐시를 비동기로 쓸 때 각 캐시 디스크에 사용하는 쓰기 스레드 수입니다. `enable_async_file_cache_write = true`일 때만 적용됩니다.
* 기본값: 16

#### `async_file_cache_write_max_pending_bytes` {#async_file_cache_write_max_pending_bytes}

* 유형: int64
* 설명: 4.1.4 버전에 추가되었습니다. 파일 캐시에 비동기로 쓰기 위해 대기 중인 데이터의 최대 전체 크기(바이트)입니다. 한도를 초과하는 캐시 쓰기 요청은 폐기됩니다. 쿼리 결과의 정확성에는 영향이 없지만 해당 데이터는 캐시되지 않습니다. `-1`은 한도가 없음을 의미합니다.
* 기본값: -1

#### `enable_file_cache_write_from_s3_file_writer` {#enable_file_cache_write_from_s3_file_writer}

* 유형: bool
* 설명: 4.1.4 버전에 추가되었습니다. 객체 스토리지에 데이터를 쓸 때 로컬 파일 캐시에도 함께 기록할지 설정합니다. 활성화하면 방금 쓴 데이터를 캐시에서 바로 읽을 수 있습니다.
* 기본값: true

#### `enable_file_cache_write_index_file_only` {#enable_file_cache_write_index_file_only}

* 유형: bool
* 설명: 4.1.4 버전에 추가되었습니다. 인덱스 파일만 파일 캐시에 기록할지 설정합니다. 활성화하면 캐시 공간이 부족할 때 인덱스 파일을 우선하여 캐시에 유지할 수 있습니다.
* 기본값: false

#### `enable_cache_read_from_peer` {#enable_cache_read_from_peer}

* 유형: bool
* 설명: 피어 캐시 읽기를 제어하는 기본 설정입니다. 활성화하면 로컬 파일 캐시에 블록이 없을 때 같은 컴퓨팅 그룹 또는 다른 컴퓨팅 그룹의 BE 파일 캐시에서 먼저 해당 블록을 찾습니다. 어느 BE에도 블록이 없을 때만 객체 스토리지에서 읽습니다. 이 설정은 같은 그룹 내 읽기와 그룹 간 읽기를 함께 제어하므로 그룹 간 읽기만 별도로 끌 수는 없습니다. 그룹 간 피어 읽기는 4.2.0 버전부터 지원하며, 이 버전에서 `cache_read_from_peer_expired_seconds` 항목이 제거되었습니다. [피어 캐시 읽기](../../compute-storage-decoupled/file-cache/file-cache-peer-read)를 참조하세요.
* 기본값: false (필요한 경우 명시적으로 활성화)

#### `enable_peer_s3_race` {#enable_peer_s3_race}

* 유형: bool
* 설명: 4.2.0 버전에 추가되었습니다. 피어 읽기와 객체 스토리지 읽기를 경합시켜 먼저 반환된 결과를 사용할지 설정합니다. 비활성화하면 피어 후보를 하나씩 순서대로 시도하고 모든 후보에서 실패한 후에만 객체 스토리지에서 읽습니다.
* 기본값: true

#### `peer_race_hedge_delay_ms` {#peer_race_hedge_delay_ms}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 경합 시 피어 읽기를 먼저 시작하고 객체 스토리지 읽기를 시작하기까지의 지연 시간(밀리초)입니다. 이 시간 안에 피어가 응답하면 객체 스토리지에 읽기 요청을 보내지 않습니다. `0`이면 두 읽기를 동시에 시작합니다.
* 기본값: 20

#### `max_concurrent_peer_races` {#max_concurrent_peer_races}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 단일 BE에서 동시에 수행할 수 있는 피어 읽기와 객체 스토리지 읽기 간 경합의 최대 수입니다. 한도를 초과하는 캐시 미스는 순차 읽기로 처리합니다.
* 기본값: 64

#### `peer_cache_fill_compute_group_id` {#peer_cache_fill_compute_group_id}

* 유형: string
* 설명: 4.2.0 버전에 추가되었습니다. 읽기를 요청하는 BE에서 설정합니다. 그룹 간 캐시 채우기를 담당할 컴퓨팅 그룹의 ID입니다. `compute_group_id` 값은 `Tag` 열에 있으며 `SHOW BACKENDS`로 조회할 수 있습니다. 컴퓨팅 그룹 이름과는 구분됩니다. 선택된 피어 후보가 이 그룹에 속하고 블록을 보유하지 않으면, 요청을 받은 피어가 객체 스토리지에서 블록을 가져와 자체 파일 캐시에 기록합니다. 값이 비어 있으면 캐시 채우기를 사용하지 않습니다.
* 기본값: ""

#### `enable_peer_server_cache_fill` {#enable_peer_server_cache_fill}

* 유형: bool
* 설명: 4.2.0 버전에 추가되었습니다. 캐시를 제공하는 BE에서 설정합니다. 캐시 채우기 플래그가 지정된 피어 읽기 요청을 수락할지 설정합니다. 비활성화하면 로컬 캐시에 없는 블록을 찾을 수 없다고 응답하며, 요청을 보낸 BE는 객체 스토리지에서 읽습니다.
* 기본값: true

#### `peer_server_cache_fill_timeout_ms` {#peer_server_cache_fill_timeout_ms}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 캐시 제공 측에서 캐시 채우기 한 건을 완료할 때까지 대기하는 최대 시간(밀리초)입니다. 제한 시간이 지나면 요청을 보낸 BE는 객체 스토리지에서 읽습니다.
* 기본값: 6000

#### `max_concurrent_peer_server_fills` {#max_concurrent_peer_server_fills}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 캐시 제공 측에서 동시에 수행할 수 있는 캐시 채우기의 최대 수입니다. 한도를 초과한 채우기 요청은 거부되며, 요청을 보낸 BE는 객체 스토리지에서 읽습니다.
* 기본값: 32

#### `peer_rpc_failure_eviction_threshold` {#peer_rpc_failure_eviction_threshold}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 특정 피어의 연속 RPC 실패 횟수가 이 값에 도달하면 해당 피어를 후보 목록에서 제거합니다.
* 기본값: 3

#### `peer_all_miss_cooldown_threshold` {#peer_all_miss_cooldown_threshold}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 모든 피어 후보에서 캐시 미스가 발생하는 읽기가 이 횟수만큼 연속으로 발생하면 태블릿이 피어 읽기 대기 상태로 전환됩니다. 대기 중에는 객체 스토리지에서 바로 읽습니다.
* 기본값: 5

#### `peer_all_miss_cooldown_duration_s` {#peer_all_miss_cooldown_duration_s}

* 유형: int64
* 설명: 4.2.0 버전에 추가되었습니다. 피어 읽기 재시도 전 대기 시간(초)입니다.
* 기본값: 300

#### `peer_candidate_expiry_s` {#peer_candidate_expiry_s}

* 유형: int64
* 설명: 4.2.0 버전에 추가되었습니다. 피어 후보 항목의 만료 시간(초)입니다. 마지막 사용 시점부터 계산합니다. 만료된 항목은 메모리에서 제거되며 다음 캐시 미스가 발생하면 FE에서 다시 가져옵니다.
* 기본값: 3600

#### `peer_candidate_cleanup_interval_s` {#peer_candidate_cleanup_interval_s}

* 유형: int64
* 설명: 4.2.0 버전에 추가되었습니다. 만료된 피어 후보를 제거하는 백그라운드 작업의 실행 간격(초)입니다.
* 기본값: 3600

#### `peer_fetch_queue_timeout_ms` {#peer_fetch_queue_timeout_ms}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 피어 읽기 요청이 캐시 제공 측의 처리 큐에서 대기할 수 있는 최대 시간(밀리초)입니다. 이 시간보다 오래 대기한 요청은 거부되므로 요청을 보낸 BE는 객체 스토리지에서 신속하게 읽을 수 있습니다.
* 기본값: 100

#### `brpc_peer_fetch_pool_threads` {#brpc_peer_fetch_pool_threads}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 캐시 제공 측에서 피어 읽기 요청을 처리하는 스레드 풀의 크기입니다. 데이터 적재와 같이 부하가 큰 RPC의 스레드 풀과 분리되어 있습니다. `-1`은 `max(64, 2 × CPU cores)`를 의미합니다. 동적으로 변경할 수 없습니다.
* 기본값: -1

#### `brpc_peer_fetch_pool_max_queue_size` {#brpc_peer_fetch_pool_max_queue_size}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 캐시 제공 측에서 피어 읽기 요청을 처리하는 스레드 풀의 큐 길이입니다. `-1`은 `max(4096, 128 × CPU cores)`를 의미합니다. 동적으로 변경할 수 없습니다.
* 기본값: -1

#### `min_peer_race_s3_thread_num` / `max_peer_race_s3_thread_num` {#min_peer_race_s3_thread_num--max_peer_race_s3_thread_num}

* 유형: int32
* 설명: 4.2.0 버전에 추가되었습니다. 피어 읽기와 객체 스토리지 읽기가 경합할 때 요청 측에서 객체 스토리지 읽기를 수행하는 풀의 최소 및 최대 스레드 수입니다. 동적으로 변경할 수 없습니다.
* 기본값: 0 / 32

#### `s3_get_requests_per_second_per_core` / `s3_put_requests_per_second_per_core` {#s3_get_requests_per_second_per_core--s3_put_requests_per_second_per_core}

* 유형: int64
* 설명: 4.1.4 버전에 추가되었습니다. 객체 스토리지의 GET / PUT 요청에 적용하는 CPU 코어당 QPS 한도입니다. 음수이면 이 모드를 비활성화하고 기존의 고정 토큰 설정을 사용합니다. `0`은 QPS를 제한하지 않음을 의미합니다.
* 기본값: -1

#### `s3_get_requests_per_second_max` / `s3_put_requests_per_second_max` {#s3_get_requests_per_second_max--s3_put_requests_per_second_max}

* 유형: int64
* 설명: 4.1.4 버전에 추가되었습니다. CPU 코어 수를 기준으로 계산한 GET / PUT QPS의 절대 상한입니다. `0` 이하이면 상한이 없습니다.
* 기본값: 0

#### `s3_get_bytes_per_second_per_core` / `s3_put_bytes_per_second_per_core` {#s3_get_bytes_per_second_per_core--s3_put_bytes_per_second_per_core}

* 유형: int64
* 설명: 4.1.4 버전에 추가되었습니다. 객체 스토리지의 GET / PUT에 적용하는 CPU 코어당 대역폭 한도(코어당 초당 바이트)입니다. `0` 이하이면 대역폭을 제한하지 않습니다.
* 기본값: -1

#### `s3_get_bytes_per_second_max` / `s3_put_bytes_per_second_max` {#s3_get_bytes_per_second_max--s3_put_bytes_per_second_max}

* 유형: int64
* 설명: 4.1.4 버전에 추가되었습니다. CPU 코어 수를 기준으로 계산한 GET / PUT 대역폭의 절대 상한(초당 바이트)입니다. `0` 이하이면 상한이 없습니다.
* 기본값: 0

#### `s3_rate_limiter_cpu_cores_override` {#s3_rate_limiter_cpu_cores_override}

* 유형: int32
* 설명: 4.1.4 버전에 추가되었습니다. 위의 한도를 계산하는 데 사용할 CPU 코어 수입니다. `0` 이하이면 머신의 코어 수를 자동으로 감지합니다.
* 기본값: 0

#### `s3_rate_limiter_log_interval` {#s3_rate_limiter_log_interval}

* 유형: int64
* 설명: 4.1.4 버전에 추가되었습니다. 객체 스토리지의 요청률 또는 대역폭 제한이 적용될 때 로그를 기록하는 최소 간격(밀리초)입니다.
* 기본값: 1000

#### `file_cache_mem_storage_shard_num` {#file_cache_mem_storage_shard_num}

* 유형: int32
* 설명: 4.1.4 버전에 추가되었습니다. 파일 캐시의 메모리 저장소를 나누는 샤드 수입니다. 동시 접근 시 잠금 경합을 줄이는 데 사용합니다.
* 기본값: 1024

#### `time_series_max_tablet_version_num` {#time_series_max_tablet_version_num}

* 유형: int
* 설명: 시계열 컴팩션 정책에서 단일 태블릿의 버전 수를 제한합니다. 데이터 적재가 너무 잦거나 컴팩션이 제때 수행되지 않아 버전이 과도하게 누적되는 것을 방지합니다. 한도를 초과하면 데이터 적재 작업을 거부합니다.
* 기본값: 20000
