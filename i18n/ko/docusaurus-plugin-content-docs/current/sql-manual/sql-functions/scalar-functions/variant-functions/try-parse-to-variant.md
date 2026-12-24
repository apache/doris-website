---
{
    "title": "TRY_PARSE_TO_VARIANT",
    "language": "ko",
    "description": "TRY_PARSE_TO_VARIANT는 완전한 JSON 값 하나를 VARIANT로 파싱합니다. 빈 입력, 형식이 잘못된 JSON, 중복된 객체 키 등으로 파싱 오류가 발생하면 SQL NULL을 반환합니다."
}
---

## 설명 {#description}

`TRY_PARSE_TO_VARIANT`는 완전한 JSON 값 하나를 `VARIANT`로 파싱을 시도합니다. 함수 이름의 `TRY_` 접두사는 파싱 오류가 발생하면 SQL `NULL`을 반환해 쿼리 실패를 방지한다는 뜻입니다. 이 함수는 Doris 4.1.4 이상에서 사용할 수 있습니다. 이 문서는 Doris 5.0.0 이상에서의 동작을 설명합니다. [반환값](#return-value) 섹션의 파싱 오류 처리 규칙은 Doris 4.2.0부터 적용됩니다.

## 구문 {#syntax}

```sql
TRY_PARSE_TO_VARIANT(<json_value>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| --- | --- |
| `<json_value>` | 완전한 JSON 값 하나를 포함하는 `CHAR`, `VARCHAR` 또는 `STRING` 표현식이거나 `JSON`/`JSONB` 표현식입니다. JSON/JSONB 입력은 JSON 텍스트로 변환한 뒤 VARIANT로 파싱합니다. |

## 반환값 {#return-value}

NULL을 허용하는 `VARIANT` 값을 반환합니다.

- 유효한 입력이면 파싱한 VARIANT 값을 반환합니다.
- 빈 SQL 문자열 `''`처럼 JSON 형식이 잘못되었거나 숫자가 파서의 지원 범위를 벗어나면 SQL `NULL`을 반환합니다.
- 객체 키가 중복되거나, 키 길이가 `variant_max_json_key_length`바이트(BE 설정, 기본값 255)를 초과하거나, 중첩 깊이가 128단계를 초과하거나, UTF-8이 유효하지 않은 경우에도 SQL `NULL`을 반환합니다.
- `TRY_PARSE_TO_VARIANT('{}')`는 빈 객체를 반환합니다. `TRY_PARSE_TO_VARIANT('""')`는 빈 문자열 값을 반환합니다.
- SQL `NULL`을 입력하면 SQL `NULL`을 반환합니다.
- JSON 리터럴 `null`의 반환값은 VARIANT `null`이며, SQL `NULL`과 구분됩니다.

:::info 버전
Doris 4.2.0부터 위 파싱 오류 처리 규칙이 적용됩니다. 4.2.x에서는 FE 설정 `enable_variant_v2`가 `true`일 때만 위 규칙이 모두 적용됩니다. 4.2.0 이전에는 유효하지 않은 JSON 텍스트를 VARIANT 문자열로 반환합니다. 지원 범위를 벗어난 숫자가 포함된 JSON도 여기에 해당합니다. 이 경우 SQL `NULL`은 BE 설정 `variant_throw_exeception_on_invalid_json`(4.2.0에서 제거됨)이 `true`일 때만 반환됩니다. 빈 문자열을 입력하면 빈 객체 `{}`를 반환합니다.
:::

## 예제 {#example}

유효한 값은 유지하고 파싱 오류는 SQL `NULL`로 변환합니다.

```sql
SELECT CAST(
           TRY_PARSE_TO_VARIANT('{"id": 1}')
           AS STRING
       ) AS valid_value,
       TRY_PARSE_TO_VARIANT('{"id": 1, "id": 2}') IS NULL AS duplicate_is_null,
       TRY_PARSE_TO_VARIANT(NULL) IS NULL AS input_is_null;
```

```text
+-------------+-------------------+---------------+
| valid_value | duplicate_is_null | input_is_null |
+-------------+-------------------+---------------+
| {"id":1}    |                 1 |             1 |
+-------------+-------------------+---------------+
```

JSON/JSONB 입력을 파싱합니다.

```sql
SELECT CAST(
           TRY_PARSE_TO_VARIANT(CAST('[10, 20, 30]' AS JSON))
           AS STRING
       ) AS value;
```

```text
+------------+
| value      |
+------------+
| [10,20,30] |
+------------+
```

유효한 JSON `null`을 파싱에 실패하는 두 입력과 비교합니다.

```sql
SELECT TRY_PARSE_TO_VARIANT('null') IS NULL AS json_null_is_sql_null,
       TRY_PARSE_TO_VARIANT('') IS NULL AS empty_input_is_null,
       TRY_PARSE_TO_VARIANT('{"id":') IS NULL AS malformed_is_null;
```

```text
+-----------------------+---------------------+-------------------+
| json_null_is_sql_null | empty_input_is_null | malformed_is_null |
+-----------------------+---------------------+-------------------+
|                     0 |                   1 |                 1 |
+-----------------------+---------------------+-------------------+
```

## 사용 시 참고 사항 {#usage-notes}

- 파싱 오류가 발생했을 때 쿼리를 실패 처리해 데이터 품질 문제를 드러내려면 [PARSE_TO_VARIANT](./parse-to-variant.md)를 사용하세요.
- 이 함수는 파싱 오류만 SQL `NULL`로 변환하며, 유효한 JSON `null`의 의미는 그대로 유지합니다.
- Stream Load 같은 데이터 적재 작업은 이 함수와 동일한 규칙으로 JSON 텍스트를 파싱합니다. [파싱 오류](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#parse-errors)를 참조하세요.
