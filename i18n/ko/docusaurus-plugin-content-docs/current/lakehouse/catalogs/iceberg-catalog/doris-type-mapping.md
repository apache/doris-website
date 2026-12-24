---
{
    "title": "Iceberg에서 Doris로의 데이터 타입 매핑",
    "sidebar_label": "Doris 데이터 타입 매핑",
    "description": "Doris 4.2의 Iceberg 타입 매핑과 정밀도, 중첩 타입, 지원하지 않는 타입을 설명합니다. Doris 5.0.0에서는 Iceberg v3 Parquet 테이블에 대한 공간 타입 매핑이 추가됩니다."
}
---

다음 표는 Doris 4.2 (`branch-4.2`)가 Iceberg 외부 테이블의 스키마를 읽을 때 적용하는 타입 매핑을 보여 줍니다. 비고 열에는 각 공간 타입을 처음 지원한 Doris 버전이 표시됩니다. 쓰기 시에는 대상 스키마와 지원되는 쓰기 작업에 따라 매핑이 달라집니다.

| Iceberg 타입 | Doris 타입 | 비고 |
| -------------------------------------- | -------------------- | --------------------------------------- |
| boolean | boolean | |
| integer | int | |
| long | bigint | |
| float | float | |
| double | double | |
| decimal(P, S) | decimal(P, S) | |
| date | date | |
| timestamp (시간대가 없는 타임스탬프) | datetime(6) | 정밀도 6의 datetime으로 매핑됩니다. |
| timestamptz (시간대가 있는 타임스탬프) | TIMESTAMPTZ(6) | 4.1.5부터 항상 `TIMESTAMPTZ(6)`으로 매핑됩니다. 최대 정밀도는 6이며, 이를 초과하는 정밀도는 손실됩니다. |
| fixed(N) | VARBINARY(N) | 4.1.5부터 고정 길이 바이너리의 길이가 유지됩니다. |
| string | string | |
| binary | VARBINARY | 4.1.5부터 항상 `VARBINARY`로 매핑됩니다. |
| uuid | UUID | 4.2에서는 네이티브 `UUID`로 매핑됩니다. Doris 4.1.5에서는 `VARBINARY(16)`으로 매핑됩니다. |
| struct | struct (버전 2.1.3부터 지원) | |
| map | map (버전 2.1.3부터 지원) | |
| list | array | |
| timestamp_ns (시간대 없음) | TIMESTAMP_NS | 세션 시간대로 변환하지 않고 나노초 정밀도를 유지합니다. |
| timestamptz_ns (시간대 있음) | UNSUPPORTED | 시간대가 있는 나노초 타임스탬프는 지원하지 않습니다. |
| time | UNSUPPORTED | Doris의 `TIME`으로 매핑되지 않습니다. |
| variant | VARIANT | Iceberg V3의 Variant 타입입니다. 읽기에 참여하는 BE는 Variant 읽기를 지원해야 합니다. |
| geometry | GEOMETRY | Iceberg v3 Parquet 테이블에서 Doris 5.0.0부터 지원됩니다. |
| geography | GEOGRAPHY | Iceberg v3 Parquet 테이블에서 Doris 5.0.0부터 지원됩니다. |
| 기타 | UNSUPPORTED | |

읽기 및 쓰기 예제는 [Iceberg v3 공간 타입](../iceberg-catalog.mdx#iceberg-spatial-types)을 참조하세요.

## 사용 시 참고 사항 {#usage-notes}

Doris 5.0.0부터 `CREATE TABLE`과 `CREATE TABLE AS SELECT`는 `VARBINARY`와 `VARBINARY(n)`을 모두 Iceberg의 `BINARY`로 매핑합니다. 기존 `FIXED(n)` 열을 읽을 때만 길이를 유지하여 `VARBINARY(n)`으로 매핑합니다. [바이너리 열 생성](../iceberg-catalog.mdx#iceberg-binary-columns)을 참조하세요.

복합 타입의 하위 필드에도 같은 매핑이 재귀적으로 적용됩니다. `TIMESTAMPTZ`는 특정 시점을 나타내며, 이 시점은 세션의 `time_zone`에 따라 표시됩니다.

`timestamp`와 `timestamptz`는 마이크로초 정밀도를 사용합니다. 시간대가 없는 `timestamp_ns`만 `TIMESTAMP_NS`로 매핑됩니다. 이 타입의 범위는 `1677-09-21 00:12:43.145224192`부터 `2262-04-11 23:47:16.854775807`까지입니다. 이 범위를 벗어난 값은 표현할 수 없습니다.

`DESCRIBE table_name`의 결과에서 Extra 열에 `WITH_TIMEZONE`이 표시되면 원본 필드에 시간대 정보가 있음을 뜻합니다.

Iceberg의 UUID 필드에 Parquet 형식으로 데이터를 쓸 때는 중첩 필드에서도 UUID 논리 타입 어노테이션이 유지됩니다.

구현은 [IcebergUtils.java](https://github.com/apache/doris/blob/bcaaa5f293674f1adba0dfa52c8f8f57fb5e9549/fe/fe-core/src/main/java/org/apache/doris/datasource/iceberg/IcebergUtils.java) (`branch-4.2`)를 참조하세요.
