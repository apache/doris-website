---
{
    "title": "PARSE_TO_VARIANT",
    "language": "ko",
    "description": "텍스트 또는 JSON/JSONB 표현식에서 완전한 JSON 값 하나를 파싱하여 타입이 지정된 VARIANT 값으로 변환합니다."
}
---

## 설명 {#description}

`PARSE_TO_VARIANT`는 완전한 JSON 값 하나를 파싱하여 `VARIANT`로 변환합니다. JSON 객체, 배열, 문자열, 숫자, 불리언 값, JSON 리터럴 `null`을 받을 수 있습니다. 이 함수는 Doris 4.1.4 이상에서 사용할 수 있습니다. 이 문서에서는 Doris 5.0.0 이상에서의 동작을 설명합니다. [반환값](#return-value)에 나오는 파싱 오류는 Doris 4.2.0부터 적용됩니다.

## 구문 {#syntax}

```sql
PARSE_TO_VARIANT(<json_value>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| --- | --- |
| `<json_value>` | 완전한 JSON 값 하나를 담은 `CHAR`, `VARCHAR` 또는 `STRING` 표현식이나 `JSON`/`JSONB` 표현식입니다. JSON/JSONB 입력은 JSON 텍스트로 변환한 뒤 파싱하여 VARIANT 값으로 만듭니다. |

## 반환값 {#return-value}

`VARIANT` 값을 반환합니다.

- SQL `NULL`을 입력하면 SQL `NULL`을 반환합니다.
- JSON 리터럴 `null`은 VARIANT `null`을 반환합니다. 이 값은 SQL `NULL`과 다릅니다.
- 입력이 빈 SQL 문자열 `''`과 같이 형식이 잘못된 JSON이거나 숫자가 파서의 지원 범위를 벗어나면 쿼리가 실패합니다.
- 객체에 중복 키가 있거나, 키 길이가 `variant_max_json_key_length` 바이트(BE 설정, 기본값 255)를 초과하거나, 중첩 깊이가 128단계를 초과하거나, UTF-8 인코딩이 유효하지 않은 경우에도 쿼리가 실패합니다.
- 빈 객체에는 `PARSE_TO_VARIANT('{}')`를, 빈 문자열 값에는 `PARSE_TO_VARIANT('""')`를 사용합니다.

:::info 버전
이러한 파싱 오류는 Doris 4.2.0부터 적용됩니다. 4.2.x에서는 FE 설정 `enable_variant_v2`가 `true`일 때만 이러한 오류가 모두 적용됩니다. 4.2.0 이전에는 범위를 벗어난 숫자가 포함된 JSON을 비롯해 유효하지 않은 JSON 텍스트가 VARIANT 문자열로 반환됩니다. 이 경우 BE 설정 `variant_throw_exeception_on_invalid_json`(4.2.0에서 제거됨)이 `true`일 때만 쿼리가 실패합니다. 빈 문자열을 입력하면 빈 객체 `{}`를 반환합니다.
:::

## 예제 {#example}

JSON 텍스트를 파싱합니다.

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"id": 42, "tags": ["doris", "sql"]}')
           AS STRING
       ) AS value;
```

```text
+----------------------------------+
| value                            |
+----------------------------------+
| {"id":42,"tags":["doris","sql"]} |
+----------------------------------+
```

JSON/JSONB 표현식을 파싱합니다.

```sql
SELECT CAST(
           PARSE_TO_VARIANT(CAST('{"id": 42}' AS JSON))
           AS STRING
       ) AS value;
```

```text
+-----------+
| value     |
+-----------+
| {"id":42} |
+-----------+
```

값을 추출한 뒤 CAST로 구체적인 SQL 타입으로 변환합니다.

```sql
SELECT CAST(
           PARSE_TO_VARIANT('{"user": {"id": 42}}')['user']['id']
           AS BIGINT
       ) AS user_id;
```

```text
+---------+
| user_id |
+---------+
|      42 |
+---------+
```

SQL `NULL`은 그대로 SQL `NULL`로 반환됩니다.

```sql
SELECT PARSE_TO_VARIANT(NULL) IS NULL AS is_sql_null;
```

```text
+-------------+
| is_sql_null |
+-------------+
|           1 |
+-------------+
```

빈 JSON 객체와 문자가 없는 JSON 문자열을 파싱합니다.

```sql
SELECT VARIANT_TYPE(PARSE_TO_VARIANT('{}')) AS object_type,
       LENGTH(CAST(PARSE_TO_VARIANT('""') AS STRING)) AS string_length;
```

```text
+-------------+---------------+
| object_type | string_length |
+-------------+---------------+
| object      |             0 |
+-------------+---------------+
```

중복 키가 있으면 오류가 반환됩니다.

```sql
SELECT PARSE_TO_VARIANT('{"id": 1, "id": 2}');
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = [INVALID_ARGUMENT]Parse json document failed at row 0, error: [INVALID_ARGUMENT]Duplicate Variant object key
```

## 사용 시 참고 사항 {#usage-notes}

- 파싱에 [TRY_PARSE_TO_VARIANT](./try-parse-to-variant.md)를 사용하면 파싱 오류가 발생할 때 쿼리를 실패시키는 대신 SQL `NULL`을 반환합니다.
- `PARSE_TO_VARIANT`는 JSON을 명시적으로 파싱합니다. 반면 `CAST(string AS VARIANT)`를 사용하거나 `INSERT`로 문자열을 VARIANT 컬럼에 삽입하면 JSON을 파싱하지 않고 입력을 VARIANT 문자열로 유지합니다. JSON 텍스트를 쓰려면 `INSERT`에서 해당 텍스트를 `PARSE_TO_VARIANT`로 감쌉니다. [데이터 쓰기](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#write-data)와 [VARIANT로 CAST](../../../basic-element/sql-data-types/semi-structured/VARIANT.md#cast-to-variant)를 참조하세요.
