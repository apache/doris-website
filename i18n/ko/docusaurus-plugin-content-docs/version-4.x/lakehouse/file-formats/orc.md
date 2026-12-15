---
{
    "title": "ORC | 파일 형식",
    "language": "ko",
    "description": "Doris에서 ORC 파일을 읽고 쓰는 기능과 이를 지원하는 작업을 설명합니다.",
    "sidebar_label": "ORC"
}
---

# ORC {#orc}

Doris는 다음 작업에서 ORC 파일 읽기 또는 쓰기를 지원합니다.

* Catalog에서 데이터 읽기 및 쓰기
* 테이블 반환 함수로 데이터 읽기
* Broker Load로 데이터 읽기
* Export 작업에서 데이터 쓰기
* Outfile로 데이터 쓰기

## 지원되는 압축 형식 {#supported-compression-formats}

### 읽기 {#reading}

기존 파일을 읽을 때 다음 코덱을 지원합니다.

* uncompressed
* snappy
* lz4
* zstd
* lzo
* zlib

### 쓰기 {#writing}

| 쓰기 경로 | 지원되는 코덱 |
| --- | --- |
| Hive / Iceberg Catalog | `plain`, `snappy`, `zlib`, `zstd`, `lz4`(4.1.3부터 지원) |
| OUTFILE / EXPORT | `plain`, `snappy`, `zlib`, `zstd` |

`plain`은 압축을 사용하지 않는다는 뜻입니다. Catalog의 쓰기 설정과 기본값은 [Hive Catalog](../catalogs/hive-catalog.mdx)와 [Iceberg Catalog](../catalogs/iceberg-catalog.mdx)를 참조하세요. OUTFILE / EXPORT에서는 `compress_type` 속성으로 코덱을 선택합니다.

## 매개변수 {#parameters}

### 타임스탬프 및 날짜 호환성(4.1.5부터) {#timestamp-and-date-compatibility-since-415}

4.1.5부터 ORC의 `TIMESTAMP`는 시간대 정보가 없는 로컬 시각을 나타내고, `TIMESTAMP_INSTANT`는 절대 시점을 나타내며 `TIMESTAMPTZ`에 매핑됩니다. 읽을 때는 나노초 값을 마이크로초 단위로 반올림합니다. 지원 범위를 벗어난 값이나 유효하지 않은 나노초 값은 오류를 일으킵니다.

ORC 파일에 쓸 때 Unix 에포크 직전의 일부 음수 타임스탬프는 소수부를 손실 없이 표현할 수 없습니다. 이 경우 Doris는 `ORC cannot represent pre-epoch timestamp fractions in [-0.999, 0) seconds without data loss; use Parquet for these values` 오류를 반환합니다. 이러한 값이 포함된 데이터에는 Parquet를 사용하세요.

Doris의 이전 인코딩 방식으로 작성된 DATE 파일에 `0000-01-01`부터 `0000-02-28`까지의 날짜가 포함되어 있으면 명시적으로 마이그레이션해야 합니다. [연도 값이 영인 DATE 파일 마이그레이션](../../admin-manual/cluster-management/upgrade.md#year-zero-date-file-migration)을 참조하세요.

### 세션 변수 {#session-variables}

* `enable_orc_lazy_mat` (2.1+, 3.0+)

    ORC 리더에서 지연 구체화를 사용할지 제어합니다. 기본값은 true입니다.

* `hive_orc_use_column_names` (2.1.6+, 3.0.3+)

    Doris가 Hive 테이블의 ORC 데이터를 읽을 때는 기본적으로 Hive 테이블의 열 이름과 일치하는 ORC 파일의 열에서 데이터를 읽습니다. 이 변수를 `false`로 설정하면 열 이름과 관계없이 Hive 테이블의 열 순서에 따라 ORC 파일에서 데이터를 읽습니다. Hive의 `orc.force.positional.evolution` 변수와 비슷하게 동작합니다. 이 매개변수는 최상위 열 이름에만 적용되며 Struct 내부 필드에는 적용되지 않습니다.

* `orc_tiny_stripe_threshold_bytes` (2.1.8+, 3.0.3+)

    ORC 파일에서 Stripe의 크기가 `orc_tiny_stripe_threshold`보다 작으면 Tiny Stripe로 간주합니다. 연속된 Tiny Stripe를 한 번에 읽어 I/O 작업 횟수를 줄입니다. 이 최적화를 끄려면 값을 0으로 설정하세요. 기본값은 8M입니다.

* `orc_once_max_read_bytes` (2.1.8+, 3.0.3+)

    Tiny Stripe 읽기 최적화는 여러 Tiny Stripe를 하나의 I/O 작업으로 묶습니다. 이 매개변수는 I/O 요청당 최대 바이트 수를 제어합니다. 이 값은 `orc_tiny_stripe_threshold` 이상으로 설정하세요. 기본값은 8M입니다.

* `orc_max_merge_distance_bytes` (2.1.8+, 3.0.3+)

    Tiny Stripe 읽기 최적화에서 함께 읽을 Tiny Stripe 두 개는 서로 떨어져 있을 수 있습니다. 두 Tiny Stripe 사이의 거리가 이 매개변수 값을 초과하면 하나의 I/O 작업으로 묶지 않습니다. 기본값은 1M입니다.

* `orc_tiny_stripe_amplification_factor` (3.1.0+)

    ORC 파일에 열이 많고 쿼리에서 그중 일부만 사용하면 Tiny Stripe 최적화로 읽기 증폭이 심해질 수 있습니다. 전체 Stripe의 바이트 수 대비 실제로 읽는 바이트 수의 비율이 이 매개변수 값을 초과할 때 Tiny Stripe 읽기 최적화를 적용합니다. 기본값은 0.4이고 최솟값은 0입니다.

* `check_orc_init_sargs_success` (3.1.0+)

    디버깅을 위해 ORC 조건자 푸시다운의 성공 여부를 확인합니다. 기본값은 false입니다.

### BE 설정 {#be-configuration}

* `orc_natural_read_size_mb` (2.1+, 3.0+)

    ORC 리더가 한 번에 읽는 최대 바이트 수입니다. 기본값은 8 MB입니다.
