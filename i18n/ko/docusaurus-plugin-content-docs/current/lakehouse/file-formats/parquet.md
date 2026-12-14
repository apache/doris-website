---
{
    "title": "Parquet | 파일 형식",
    "language": "ko",
    "description": "Doris에서 Parquet 파일을 읽고 쓰는 기능을 설명합니다. 다음 기능에 적용됩니다.",
    "sidebar_label": "Parquet"
}
---

# Parquet {#parquet}

Doris에서 Parquet 파일을 읽고 쓰는 기능을 설명합니다. 다음 기능에 적용됩니다.

* Catalog에서 데이터 읽기 및 쓰기
* 테이블 값 함수로 데이터 읽기
* Broker Load로 데이터 읽기
* Export로 데이터 쓰기
* Outfile로 데이터 쓰기

## INT96 타임스탬프 디코딩 {#int96-timestamp-decoding}

Parquet `INT96`은 날짜와 시간 필드를 저장하며 시간대 표기는 포함하지 않습니다. 따라서 FileScannerV2는 기본적으로 SQL 세션 시간대에 따른 변환 없이 저장된 시각을 그대로 유지합니다. 예를 들어 원본 값 `2021-01-01 10:11:00`의 시각은 `10:11:00`이며, Catalog 스캔, 테이블 값 함수, Broker Load에서 `DATETIMEV2`로 매핑한 뒤에도 그대로 유지됩니다.

이 동작은 `INT96`에만 적용됩니다. 타임스탬프 논리 타입을 가진 Parquet `INT64` 값은 계속 해당 논리 타입의 규칙을 따릅니다. 기존 Hive 작성기가 알려진 시간대를 기준으로 `INT96` 값을 정규화했다면, `hive.parquet.time-zone` 속성을 [Hive Catalog](../catalogs/hive-catalog.mdx#timestamp-compatibility)에서 설정하세요. 외부 파일 테이블 값 함수에서도 이 속성을 사용할 수 있습니다. 다른 FileScannerV2 진입점은 `INT96`에 저장된 시각을 그대로 유지합니다. Hudi는 예외로, 네이티브 스캔과 JNI 스캔 모두에서 의도적으로 기존 SQL 세션 시간대 동작을 유지하며 `hive.parquet.time-zone`을 무시합니다.

`INT96` 열이 `TIMESTAMPTZ`로 매핑되면 Doris는 호환 시간대의 적용 없이 UTC 시점을 보존합니다.

## UUID 타입 매핑 {#uuid-type-mapping}

읽기에서는 UUID로 표기된 `FIXED_LEN_BYTE_ARRAY(16)`을 지원합니다. 바이트 순서는 표준 빅 엔디언이며 일반 인코딩과 사전 인코딩을 모두 지원합니다. dev 버전에서는 일반 Parquet TVF와 Iceberg Catalog가 기존 바이너리 매핑 옵션과 관계없이 UUID로 표기된 열을 네이티브 `UUID`로 직접 매핑합니다. Doris 4.1.5의 Parquet TVF는 여전히 `enable_mapping_varbinary`에 따라 표준 형식의 UUID 문자열 또는 VARBINARY를 반환합니다. 이 릴리스에서 Iceberg UUID는 `VARBINARY(16)`으로 매핑됩니다.

Doris `UUID` 열을 쓰면 UUID 논리 타입이 표기된 `FIXED_LEN_BYTE_ARRAY(16)`이 생성됩니다. ARRAY, MAP 또는 STRUCT에 중첩된 UUID 요소에도 같은 규칙이 적용됩니다. 이 표기를 해석할 수 있는 다른 엔진은 값을 UUID로 복원할 수 있습니다. dev 버전에서 이 파일을 읽으면 중첩 요소를 포함해 UUID 값이 네이티브 UUID로 복원됩니다.

OUTFILE과 EXPORT의 전체 UUID 출력 매핑은 [내보낸 파일의 컬럼 타입 매핑](../../data-operate/export/export-overview.md#column-type-mapping-for-exported-files)을 참조하세요.

## 지원하는 압축 형식 {#supported-compression-formats}

### 읽기 {#reading}

기존 파일을 읽을 때는 다음 코덱을 지원합니다.

* uncompressed
* snappy
* lz4
* zstd
* gzip
* lzo
* brotli

### 쓰기 {#writing}

| 쓰기 진입점 | 지원하는 코덱 |
| --- | --- |
| Hive / Iceberg Catalog | `plain`, `snappy`, `zstd`, `lz4`(4.1.3부터), `gzip`(4.2.0부터) |
| OUTFILE / EXPORT | `plain`, `snappy`, `gzip`, `brotli`, `zstd`, `lz4` |

`plain`은 압축하지 않음을 뜻합니다. Catalog 쓰기 설정과 기본값은 [Hive Catalog](../catalogs/hive-catalog.mdx) 및 [Iceberg Catalog](../catalogs/iceberg-catalog.mdx)를 참조하세요. OUTFILE과 EXPORT에서는 `compress_type` 속성으로 코덱을 지정합니다.

## 페이지 인덱스 쓰기(dev 버전) {#writing-page-indexes-dev-version}

Doris는 OUTFILE 또는 EXPORT로 내보내거나 Parquet 형식의 Hive 및 Iceberg 테이블에 데이터를 삽입할 때 Parquet `ColumnIndex`와 `OffsetIndex` 메타데이터를 선택적으로 쓸 수 있습니다. 이러한 인덱스를 지원하는 리더는 값을 기준으로 읽을 후보 페이지를 찾고 열 간에 동일한 행 위치를 맞출 수 있습니다. 기존 파일은 그대로 유지됩니다.

쓰기 문을 실행하기 전에 다음 세션 변수를 설정하세요. 이 변수는 Parquet 출력에만 적용되며 읽기 측의 페이지 인덱스 필터링을 활성화하지 않습니다.

| 변수 | 타입 | 기본값 | 동작 |
| --- | --- | --- | --- |
| `enable_parquet_write_page_index` | 불리언 | `true` | 새 Parquet 파일에 페이지 인덱스를 씁니다. `ColumnIndex`를 쓰려면 해당 열의 통계 정보가 있어야 합니다. `OffsetIndex`는 데이터 페이지의 위치와 행 위치를 기록합니다. |
| `parquet_write_data_page_size` | 정수, 바이트 | `1048576`(1 MiB) | 압축 전 데이터 페이지의 목표 크기입니다. 범위는 `1`부터 `2147483647`까지입니다. 인덱스 쓰기 활성화 여부와 관계없이 적용됩니다. 행 그룹 크기나 사전 페이지 크기는 설정하지 않습니다. |

페이지 크기는 목표값이므로 단일 값이나 쓰기 배치로 인해 이 크기를 초과할 수 있습니다. Hive/Iceberg의 `lz4` 출력은 Hadoop 프레임 형식의 LZ4를 사용합니다. Doris는 Hadoop 리더와의 호환성을 위해 이 형식의 목표 크기를 `131072`바이트(128 KiB)로 제한합니다. 원시 LZ4 출력에는 이 코덱 전용 상한이 적용되지 않습니다.

예를 들어 [OUTFILE](../../data-operate/export/outfile.md)에 설명된 대로 쓰기 가능한 S3 버킷과 자격 증명을 준비한 후, 페이지 목표 크기를 256 KiB로 설정해 쿼리 결과를 인덱스와 함께 내보낼 수 있습니다. 스토리지 관련 자리표시자를 실제 구성 값으로 바꾸세요.

```sql
SET enable_parquet_write_page_index = true;
SET parquet_write_data_page_size = 262144;

SELECT 1 AS id, 'example' AS label
INTO OUTFILE 's3://example-bucket/export/result_'
FORMAT AS PARQUET
PROPERTIES (
    "s3.endpoint" = "https://s3.example.com",
    "s3.region" = "us-east-1",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>"
);
```

생성된 파일에는 조건을 충족하는 열의 페이지 인덱스 메타데이터가 포함됩니다. Hive 또는 Iceberg에서는 `INSERT INTO` 또는 `INSERT OVERWRITE`를 실행하기 전에 같은 세션 변수를 설정하세요. 대상 테이블은 Parquet 형식으로 쓰도록 미리 구성되어 있어야 합니다. EXPORT에서는 작업을 제출하기 전에 변수를 설정하세요.

인덱스 쓰기의 기본값은 `true`로, dev 버전 작성기의 기존 동작을 유지합니다. 이후 출력에서 페이지 인덱스를 생략하려면 쓰기 전에 옵션을 다음과 같이 설정하세요.

```sql
SET enable_parquet_write_page_index = false;
```

현재 세션에서 기본값을 복원하려면 다음과 같이 설정하세요.

```sql
SET enable_parquet_write_page_index = true;
SET parquet_write_data_page_size = 1048576;
```

인덱스는 메타데이터와 쓰기 작업량을 늘립니다. 페이지가 작으면 특히 값이 모여 있을 때 선택적 읽기 성능이 향상될 수 있지만, 인덱스 항목과 페이지 헤더도 더 많아집니다. 효과는 파일을 읽는 엔진과 데이터 분포에 따라 다르며, 인덱스를 활성화해도 쿼리 속도 향상이 보장되지는 않습니다. 리더는 선택적 인덱스를 사용하지 않고도 파일을 읽을 수 있습니다. 이러한 설정은 Parquet 형식 버전이나 데이터 페이지 버전을 변경하지 않습니다.

## Bloom 필터 쓰기(dev 버전) {#writing-bloom-filters-dev-version}

후속 리더가 동등 비교 또는 `IN` 조건으로 행 그룹을 건너뛸 수 있는 경우 Bloom 필터 쓰기를 활성화하세요. OUTFILE 문을 실행하거나, 쓰기를 지원하는 파일 테이블 값 함수에 데이터를 삽입하거나, Parquet 형식의 Hive 또는 Iceberg 테이블에 데이터를 삽입하기 전에 다음 세션 변수를 설정하세요. 이 설정은 새로 쓰는 파일에만 적용됩니다.

| 변수 | 타입 | 기본값 | 동작 |
| --- | --- | --- | --- |
| `enable_parquet_write_bloom_filter` | 불리언 | `false` | 각 행 그룹에서 조건을 충족하는 물리 리프 열에 표준 Parquet Bloom 필터를 씁니다. ARRAY, MAP, STRUCT에 중첩된 리프 열도 포함됩니다. BOOLEAN과 레거시 INT96 열에는 필터를 쓰지 않습니다. |

예를 들어 [OUTFILE](../../data-operate/export/outfile.md)에 설명된 대로 쓰기 가능한 S3 버킷과 자격 증명을 준비하세요. 그런 다음 스토리지 관련 자리표시자를 실제 구성 값으로 바꾸고 Bloom 필터를 활성화한 상태로 내보내세요.

```sql
SET enable_parquet_write_bloom_filter = true;

SELECT 1 AS id, 'example' AS label
INTO OUTFILE 's3://example-bucket/export/bloom_result_'
FORMAT AS PARQUET
PROPERTIES (
    "s3.endpoint" = "https://s3.example.com",
    "s3.region" = "us-east-1",
    "s3.access_key" = "<access_key>",
    "s3.secret_key" = "<secret_key>"
);

SET enable_parquet_write_bloom_filter = false;
```

새 파일에는 각 행 그룹의 대상 열마다 Bloom 필터가 포함됩니다. 마지막 `SET`은 현재 세션의 이후 쓰기에 사용할 기본값을 복원합니다. 이미 작성한 파일의 필터는 그대로 유지됩니다. 대상이 Parquet 형식으로 쓰도록 구성되어 있다면 `INSERT INTO` 또는 `INSERT OVERWRITE`를 실행하기 전에도 같은 변수를 설정할 수 있습니다.

사전 인코딩을 유지하거나 일반 인코딩으로 폴백하거나 사전 인코딩을 비활성화한 경우 모두 Bloom 필터를 쓸 수 있습니다. Bloom 필터는 위의 페이지 인덱스 쓰기 설정과도 독립적으로 동작합니다. NULL 값은 Bloom 필터에 삽입되지 않습니다. Doris에서는 읽기 측 설정인 `enable_parquet_filter_by_bloom_filter`로 필터 사용 여부를 별도로 제어합니다. 쓰기를 활성화해도 리더가 필터를 사용하도록 강제하지 않습니다. 리더는 선택적 Bloom 메타데이터를 사용하지 않고도 파일을 읽을 수 있습니다.

예를 들어 사전이 오버플로된 뒤 카디널리티가 높은 열에 동등 비교 조건을 적용하는 경우처럼, 필요한 곳에서만 이 옵션을 활성화하세요. 작성기는 예상 고유 값 개수의 기본값으로 1,048,576을 사용하며 목표 거짓 양성 확률은 0.05입니다. 값이 모두 NULL인 열도 포함하여 행 그룹마다 대상 리프 열당 약 1 MiB를 할당합니다. 행 그룹마다 생성되는 Bloom 필터 버퍼는 파일을 닫을 때까지 누적되며 쿼리 메모리 한도에 포함됩니다. 따라서 열이 많은 스키마나 행 그룹이 많은 파일에서는 메모리 사용량이 크게 늘어날 수 있습니다. 필터는 해시 연산을 추가하고 파일 크기를 늘리며, 읽기 속도 향상을 보장하지는 않습니다. 이 버전에서는 적용할 열 선택, Bloom 필터 크기 조정, 별도의 파일별 Bloom 필터 메모리 한도 설정을 지원하지 않습니다.

## 매개변수 {#parameters}

### 타임스탬프 및 날짜 호환성(4.1.5부터) {#timestamp-and-date-compatibility}

4.1.5부터 Parquet를 읽고 쓸 때 시계에 표시되는 시각과 시간축상의 특정 시점을 구분합니다. 시간대가 없는 논리 타임스탬프는 `DATETIME`으로, `isAdjustedToUTC=true`인 논리 타임스탬프는 `TIMESTAMPTZ`로 매핑됩니다. Catalog 호환성 속성이나 파일 TVF의 `enable_mapping_timestamp_tz=false`로는 후자를 다시 `DATETIME`에 매핑할 수 없습니다.

Parquet INT96에는 시간대 표기가 없으며 타입은 `DATETIME(6)`으로 추론됩니다. Hive Catalog와 파일 TVF에서는 선택적 `hive.parquet.time-zone` 속성으로 INT96 작성에 사용한 시간대를 지정할 수 있습니다. 기본값은 빈 문자열이며, 이때 저장된 시각을 그대로 유지합니다. IANA 시간대 또는 `-12:00`부터 `+14:00`까지의 UTC 오프셋을 사용하세요. `UTC`와 `GMT`를 사용할 수 있습니다. `CST`, `PRC` 같은 짧은 별칭은 허용되지 않습니다. 작성 시 사용한 시간대를 아는 경우에만 `"hive.parquet.time-zone" = "Asia/Shanghai"`처럼 설정하세요.

4.1.5부터 Outfile과 Export의 `enable_int96_timestamps` 기본값은 `false`입니다. 기본 설정에서는 논리 타임스탬프를 INT64로 씁니다. INT96이 필요한 읽기 측과 호환해야 할 때만 `true`로 설정하세요. Hive 테이블에 쓸 때는 다른 호환성 설정이 적용됩니다. [Hive Catalog](../catalogs/hive-catalog.mdx)를 참조하세요.

이전 Doris 인코딩으로 작성되었으며 `0000-01-01`부터 `0000-02-28`까지의 날짜 값을 포함하는 DATE 파일은 파일을 작성한 시스템에 따라 마이그레이션해야 합니다. 리더만 업그레이드해서는 파일을 복구할 수 없습니다. [영년 DATE 파일 마이그레이션](../../admin-manual/cluster-management/upgrade.md#year-zero-date-file-migration)을 참조하세요.

### 세션 변수 {#session-variables}

* `enable_parquet_lazy_mat` (2.1+, 3.0+)

    Parquet 리더의 지연 구체화 활성화 여부를 제어합니다. 기본값은 true입니다.

* `hive_parquet_use_column_names` (2.1.6+, 3.0.3+)

    Doris는 Hive 테이블에서 Parquet 데이터를 읽을 때 기본적으로 Hive 테이블의 열과 이름이 같은 Parquet 파일의 열에서 데이터를 읽습니다. 이 변수를 `false`로 설정하면 열 이름과 관계없이 Hive 테이블의 열 순서에 따라 Parquet 파일에서 데이터를 읽습니다. Hive의 `parquet.column.index.access` 변수와 유사합니다. 이 매개변수는 최상위 열 이름에만 적용되며 Struct 내부 열에는 영향을 주지 않습니다.

### BE 설정 {#be-configuration}

* `parquet_metadata_size_limit` (4.1.5부터)

    네이티브 Parquet V2 리더의 직렬화된 푸터 메타데이터 크기 상한입니다. 기본값은 `268435456`바이트(256 MiB)이며, 값은 `0`보다 커야 합니다. 동적으로 변경할 수 있습니다. 페이지 헤더 크기에는 별도의 상한이 적용됩니다. 푸터 메타데이터가 이 상한을 초과하면 `Parquet v2 footer size ... exceeds metadata limit ...` 오류가 반환됩니다. [BE 설정](../../admin-manual/config/be-config.md#parquet_metadata_size_limit)을 참조하세요.

* `enable_parquet_page_index` (2.1.5+, 3.0+)

    Parquet 리더가 페이지 인덱스를 사용해 데이터를 필터링할지 결정합니다. 페이지 인덱스가 간혹 데이터를 잘못 필터링하는 경우를 조사하기 위한 디버깅 용도로만 사용합니다. 기본값은 false입니다.

* `parquet_header_max_size_mb` (2.1+, 3.0+)

    Parquet 페이지 헤더를 읽을 때 할당하는 최대 버퍼 크기입니다. 기본값은 1M입니다.

* `parquet_rowgroup_max_buffer_mb` (2.1+, 3.0+)

    Parquet 행 그룹을 읽을 때 할당하는 최대 버퍼 크기입니다. 기본값은 128M입니다.

* `parquet_column_max_buffer_mb` (2.1+, 3.0+)

    Parquet 행 그룹 내 열을 읽을 때 할당하는 최대 버퍼 크기입니다. 기본값은 8M입니다.
