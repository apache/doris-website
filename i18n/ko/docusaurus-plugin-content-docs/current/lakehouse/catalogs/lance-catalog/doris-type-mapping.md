---
{
    "title": "Lance에서 Doris로의 데이터 타입 매핑",
    "sidebar_label": "Doris 데이터 타입 매핑",
    "description": "Doris 개발 버전의 Lance 타입 매핑을 설명합니다. UUID 확장, 정밀도, 중첩 타입, 버전별 제한 사항을 다룹니다."
}
---

다음 표는 Doris 개발 버전에서 Lance Catalog와 Lance 파일 TVF를 읽을 때 적용되는 데이터 타입 매핑을 보여 줍니다. 아래의 UUID 매핑을 사용하려면 [apache/doris#71627](https://github.com/apache/doris/pull/71627) 변경 사항이 포함된 빌드가 필요합니다. 정식 릴리스의 매핑은 해당 4.x 버전 문서를 참고하세요. Catalog DDL 지원은 데이터 쓰기 지원과 별개입니다. 데이터 쓰기는 여전히 지원되지 않습니다.

| Lance / Arrow 타입 | Doris 타입 | 설명 |
|---|---|---|
| `null` (NULL을 허용하는 필드) | `NULL` | 모든 값이 SQL NULL입니다. NULL을 허용하지 않는 Null 필드는 지원되지 않습니다. |
| `duration(s/ms/us/ns)` | `BIGINT` | 선언된 단위의 부호 있는 정수 값을 그대로 유지하며 초 단위로 환산하지 않습니다. |
| `bool` | `BOOLEAN` | |
| `int8` | `TINYINT` | |
| `uint8` | `SMALLINT` | 부호 없는 정수를 값 손실 없이 더 넓은 타입으로 변환합니다. |
| `int16` | `SMALLINT` | |
| `uint16` | `INT` | 부호 없는 정수를 값 손실 없이 더 넓은 타입으로 변환합니다. |
| `int32` | `INT` | |
| `uint32` | `BIGINT` | 부호 없는 정수를 값 손실 없이 더 넓은 타입으로 변환합니다. |
| `int64` | `BIGINT` | |
| `uint64` | `LARGEINT` | 부호 없는 정수를 값 손실 없이 더 넓은 타입으로 변환합니다. |
| `float16` | `FLOAT` | 32비트 부동 소수점 값으로 변환합니다. |
| `float32` | `FLOAT` | |
| `float64` | `DOUBLE` | |
| `decimal128(P,S)` | `DECIMAL(P,S)` | 최대 정밀도는 38입니다. |
| `decimal256(P,S)` | `DECIMAL(P,S)` | 최대 정밀도는 76입니다. |
| `utf8`, `large_utf8` | `STRING` | |
| `arrow.uuid` 확장 | `UUID` | 저장 타입은 `fixed_size_binary(16)`이어야 하며 표준 UUID 확장 식별자가 필요합니다. ARRAY/MAP/STRUCT 안에서도 재귀적으로 지원됩니다. |
| `arrow.json` 확장 | `JSON` | 저장 타입은 `utf8` 또는 `large_utf8`이어야 합니다. |
| `lance.json` 확장 | `JSON` | 저장 타입은 `large_binary`이어야 하며, 논리 타입인 JSON으로 읽습니다. |
| `lance.bfloat16` 확장 | `FLOAT` | 저장 타입은 `fixed_size_binary(2)`이어야 하며, 정밀도 손실 없이 Float32로 변환합니다. |
| `binary`, `large_binary` | `VARBINARY(2147483647)` | |
| 어노테이션이 없는 `fixed_size_binary(N)` | `VARBINARY(N)` | 고정 바이트 길이를 유지합니다. 길이가 16바이트라는 사실만으로 UUID로 해석하지 않습니다. |
| `date32(day)`, `date64(ms)` | `DATE` | `date64` 값은 달력상의 하루 전체를 나타내야 합니다. |
| `time32(s)` | `TIME(0)` | |
| `time32(ms)` | `TIME(3)` | |
| `time64(us)`, `time64(ns)` | `TIME(6)` | 마이크로초 미만 자릿수를 버립니다. |
| 시간대 정보가 없는 `timestamp(s)` | `DATETIME(0)` | 세션 시간대에 따른 변환을 적용하지 않습니다. |
| 시간대 정보가 없는 `timestamp(ms)` | `DATETIME(3)` | 세션 시간대에 따른 변환을 적용하지 않습니다. |
| 시간대 정보가 없는 `timestamp(us)`, `timestamp(ns)` | `DATETIME(6)` | 마이크로초 미만 자릿수를 버립니다. |
| 시간대 정보가 있는 `timestamp` | `TIMESTAMPTZ(P)` | 원래 시점을 보존하고 Doris 세션 시간대로 표시합니다. |
| `struct` | `STRUCT` | 하위 필드를 재귀적으로 매핑합니다. |
| `list`, `large_list`, `fixed_size_list` | `ARRAY` | 요소 타입을 재귀적으로 매핑합니다. |
| `map` | `MAP` | 키와 값의 타입을 재귀적으로 매핑합니다. |

## 사용 시 참고 사항 {#usage-notes}

타임스탬프 정밀도 `P`는 초 단위에서 0, 밀리초 단위에서 3, 마이크로초 또는 나노초 단위에서 6입니다. Lance의 나노초 타임스탬프 매핑은 Iceberg/Paimon의 매핑과 다릅니다. Lance에서는 여전히 `DATETIME(6)` 또는 `TIMESTAMPTZ(6)`으로 매핑하고 마이크로초 미만 자릿수를 버립니다. 고정 소수점 타입은 `1 <= P <= 76` 및 `0 <= S <= P`를 충족해야 합니다. 음수 스케일은 지원되지 않습니다.

Doris는 `ARROW:extension:name` 메타데이터 또는 등록된 Arrow 확장 타입을 통해 이러한 확장을 인식하고 저장 타입을 검증합니다. UUID에는 `arrow.uuid` 확장이 적용되어야 하고, 저장 데이터는 네트워크 바이트 순서로 정확히 16바이트여야 합니다. 어노테이션이 충돌하거나 저장 타입이 호환되지 않으면 지원되지 않습니다. JSON 확장은 Doris의 `JSON`(내부 타입은 `JSONB`)으로 매핑됩니다. 일반 `utf8`/`large_utf8` 열에 JSON 텍스트가 들어 있어도 `STRING`으로 매핑되며, 열의 내용에 따라 타입이 자동으로 바뀌지 않습니다. JSON을 읽을 수 있더라도 임의의 JSON 경로 표현식을 푸시다운할 수 있는 것은 아닙니다. 어떤 형태의 조건식을 푸시다운할 수 있는지는 별도로 확인해야 합니다.

UUID, JSON, Duration, Null 및 BFloat16을 읽으려면 FE와 해당 쿼리를 처리하는 모든 BE가 해당 타입을 지원해야 합니다. 이전 빌드에서는 이러한 타입을 여전히 미지원으로 표시할 수 있으므로, 업그레이드할 때는 스키마를 인식하는지와 실제로 읽을 수 있는지를 모두 확인하세요.

현재 다음 타입은 지원되지 않습니다.

- NULL을 허용하지 않는 Arrow `null` 필드.
- 지원 목록에 없는 Arrow/Lance 확장 타입. Lance Blob v2가 여기에 해당하며, 알려진 확장도 저장 타입이 호환되지 않으면 지원되지 않습니다.
- 하위 타입을 재귀적으로 매핑할 수 없는 복합 타입.
- Dictionary 마커가 유지되는 Arrow Dictionary 타입.

지원되지 않는 최상위 열이 있어도 Catalog 테이블에 `DESC`를 실행하거나 Lance 파일 TVF에 `DESC FUNCTION`을 실행하면 해당 열이 결과에 남고 타입은 `unknown type: UNSUPPORTED_TYPE`으로 표시됩니다. 복합 타입의 하위 항목 중 하나라도 매핑할 수 없으면 최상위 복합 타입 열 전체가 미지원으로 표시됩니다. 쿼리 결과에 지원되는 열만 포함하면 쿼리를 실행할 수 있습니다. SQL에서 지원되지 않는 열을 결과에 포함하면 Doris는 분석 단계에서 오류를 반환합니다. 다음은 지원되는 열만 선택하는 예입니다.

```sql
SELECT * EXCEPT(blob_col)
FROM lance_catalog.default.all_types;
```

:::note
일부 Lance Java SDK 버전은 스키마를 읽는 과정에서 Dictionary 마커를 잃어버려 Dictionary 열을 물리 인덱스 타입으로 노출할 수 있습니다. 이 동작은 Doris가 Dictionary의 논리 값을 지원한다는 의미가 아니므로 이에 의존하지 마세요.
:::

구현은 [LanceTypeConverter.java](https://github.com/apache/doris/blob/bcaaa5f293674f1adba0dfa52c8f8f57fb5e9549/fe/fe-core/src/main/java/org/apache/doris/datasource/lance/metadata/LanceTypeConverter.java)(`branch-4.2`)를 참고하세요.
