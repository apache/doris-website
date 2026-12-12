---
{
    "title": "데이터 유형 매핑",
    "language": "ko",
    "description": "Doris Streaming Job CDC의 데이터 유형 매핑을 설명합니다. 테이블을 자동으로 생성할 때 업스트림 PostgreSQL 유형이 Doris 열 유형에 어떻게 매핑되는지, Doris에 데이터를 기록할 때 값이 어떻게 변환되는지 다룹니다."
}
---

:::caution 실험적 기능

Doris 연속 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Reference / data type mapping -->

아래 표는 업스트림 PostgreSQL의 각 열 유형이 Doris 열 유형에 매핑되는 방식을 보여 줍니다. 두 동기화 방식은 동일한 매핑을 사용하며, 대상 테이블을 생성하는 주체만 다릅니다.

- **자동 테이블 생성 동기화**: Doris가 업스트림 스키마를 읽고, 아래 표의 Doris 열 유형을 사용해 대상 테이블을 자동으로 생성합니다.
- **SQL 매핑 동기화**: 사용자가 각 열에 호환되는 Doris 유형을 지정해 대상 테이블을 직접 생성합니다.

두 방식 모두 동일한 매핑에 따라 값을 기록합니다. 지원되지 않는 유형은 [제한 사항](./continuous-load-overview.md#limitations)을 참조하세요.

## PostgreSQL에서 Doris로 {#postgresql-to-doris}

| PostgreSQL 유형 | Doris 유형 | 비고 |
| --- | --- | --- |
| `bool` / `boolean` | `BOOLEAN` | |
| `bit(1)` | `BOOLEAN` | |
| `bit(n>1)` / `varbit` / `bit varying` | `STRING` | Base64로 인코딩된 문자열 |
| `int2` / `smallint` / `smallserial` | `SMALLINT` | |
| `int4` / `integer` / `serial` | `INT` | |
| `int8` / `bigint` / `bigserial` | `BIGINT` | |
| `float4` / `real` | `FLOAT` | |
| `float8` / `double precision` | `DOUBLE` | |
| `numeric(p,s)` / `decimal(p,s)` | `DECIMAL(p,s)` / `STRING` | 정밀도가 38을 초과하면 `STRING`으로 매핑됩니다. |
| `bpchar(n)` (즉, `CHAR(n)`) | `CHAR` / `VARCHAR` | UTF-8 호환을 위해 길이를 3배로 늘립니다. 조정된 길이가 255를 초과하면 `VARCHAR`로 매핑됩니다. |
| `varchar` / `text` | `STRING` | PostgreSQL의 `varchar`는 길이 지정이 없는 `STRING`으로 매핑됩니다. |
| `date` | `DATE` | |
| `timestamp` / `timestamp without time zone` / `timestamptz` / `timestamp with time zone` | `DATETIME(s)` | 스케일은 0–6입니다. `timestamptz`는 서버 시간대에 맞춰 정규화됩니다. |
| `time` / `time without time zone` / `timetz` / `time with time zone` / `interval` | `STRING` | `timetz`는 UTC로 정규화한 오프셋을 유지합니다. |
| `uuid` | `UUID` | |
| `inet` / `cidr` / `macaddr` / `macaddr8` | `STRING` | |
| `bytea` | `STRING` | Base64로 인코딩된 문자열 |
| `xml` / `hstore` | `STRING` | |
| `json` / `jsonb` | `STRING` | JSON 텍스트로 저장됩니다. |
| `point` | `STRING` | GeoJSON 문자열(`type` / `coordinates` / `srid`)로 직렬화됩니다. |
| 배열 유형 | `ARRAY<T>` | 단일 차원 배열만 지원합니다. 지원되는 요소 유형은 `int2`, `int4`, `int8`, `float4`, `float8`, `numeric(p,s)`, `bool`, `bpchar`, `varchar`, `text`, `date`, `timestamp`, `timestamptz`, `json`, `jsonb`, `uuid`입니다. 배열의 차원 수를 추론하려면 소스에서 비어 있지 않은 배열 값을 샘플링해야 합니다. `bpchar[]`는 `ARRAY<STRING>`으로 매핑됩니다. |
| 기타 유형 | 지원되지 않음 | |
