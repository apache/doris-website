---
{
    "title": "INNER_PRODUCT",
    "language": "ko",
    "description": "두 밀집 벡터 또는 두 희소 벡터의 스칼라곱을 계산합니다"
}
---

## 설명 {#description}

배열로 표현한 두 밀집 벡터 또는 맵으로 표현한 두 희소 벡터의 스칼라곱을 계산합니다. 희소 벡터에서 맵의 각 키는 차원을 식별하고, 해당 값은 그 차원의 좌표를 나타냅니다. 두 맵에 모두 있는 차원만 계산에 포함됩니다.

## 구문 {#syntax}

```sql
INNER_PRODUCT(<array1>, <array2>)
INNER_PRODUCT(<map1>, <map2>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| -- | -- |
| `<array1>` | 첫 번째 벡터입니다. 배열 요소로 지원되는 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열에는 `NULL` 요소를 포함할 수 없습니다. 4.2.1부터는 배열 전체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |
| `<array2>` | 두 번째 벡터입니다. 배열 요소로 지원되는 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열에는 `NULL` 요소를 포함할 수 없습니다. 4.2.1부터는 배열 전체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |
| `<map1>` | 첫 번째 희소 벡터입니다. 타입은 `MAP<K, FLOAT>`여야 합니다. 여기서 `K`는 정수 타입(TINYINT, SMALLINT, INT, BIGINT 또는 LARGEINT)이나 문자열 타입(CHAR, VARCHAR 또는 STRING)이어야 합니다. 키 타입은 `<map2>`의 키 타입과 같은 타입 계열에 속해야 합니다. |
| `<map2>` | 두 번째 희소 벡터입니다. 타입 제약 조건은 `<map1>`과 같습니다. 두 맵의 항목 수는 서로 달라도 됩니다. |

두 배열이 모두 비어 있지 않으면 요소 수가 같아야 합니다.

MAP 오버로드는 `<map1>`과 `<map2>`를 인수로 받습니다. 인수의 타입은 `MAP<K, FLOAT>`입니다. 키는 모두 정수 타입 계열에 속하거나 모두 문자열 타입 계열에 속해야 하며, 공통 타입으로 변환할 수 있어야 합니다. 다른 숫자 타입의 값은 FLOAT로 변환할 수 있습니다. 공통 키에 해당하는 값으로 희소 벡터의 내적을 계산합니다.

## 반환값 {#return-value}

배열을 입력하면 두 벡터의 스칼라곱을 널을 허용하는 `FLOAT`로 반환합니다. 배열 입력에는 다음 규칙이 적용됩니다.

- 어느 한 배열이라도 전체가 `NULL`이거나 빈 배열(`[]`)이면 결과는 `NULL`입니다. `NULL`/`NULL`과 `[]`/`[]` 조합도 이에 해당합니다.
- 비어 있지 않은 배열에 `NULL` 요소가 포함되어 있으면 오류가 발생합니다. 다른 인수로 `NULL` 또는 `[]`를 전달해도 해당 배열은 여전히 유효하지 않습니다.
- 두 배열이 모두 비어 있지 않고 요소 수가 서로 다르면 오류가 발생합니다.

4.2.1부터 배열 오버로드는 널을 허용하는 결과를 반환하며, `NULL` 또는 빈 배열을 입력하면 `NULL`을 반환합니다. 4.2.1 이전에는 배열 오버로드가 널을 허용하지 않는 `FLOAT`를 반환합니다. `NULL` 배열을 입력하면 `First argument for function inner_product cannot be null`과 같은 오류가 발생합니다. 빈 배열을 입력하면 다른 배열도 비어 있는 경우를 제외하고 요소 수 불일치 오류가 발생합니다.

MAP 오버로드는 이전과 동일하게 널을 허용하지 않는 `FLOAT`를 반환하며, 빈 MAP을 입력하거나 공통 키가 없으면 `0`을 반환합니다. MAP 전체가 `NULL`이거나 키 중복 제거 후 남은 값이 `NULL`이면 오류가 발생합니다. 키가 중복되면 마지막 값을 사용하며, `NULL` 키는 다른 MAP의 `NULL` 키와 일치할 수 있습니다.

## 예제 {#example}

```sql
SELECT INNER_PRODUCT([1, 2], [2, 3]),INNER_PRODUCT([3, 6], [4, 7]);
```

```text
+-------------------------------+-------------------------------+
| inner_product([1, 2], [2, 3]) | inner_product([3, 6], [4, 7]) |
+-------------------------------+-------------------------------+
|                             8 |                            54 |
+-------------------------------+-------------------------------+
```

다음 예제에서는 두 희소 벡터의 내적을 계산합니다. 키 `a`와 `b`만 두 맵에 모두 있으므로 결과는 `2 * 5 + 3 * 4 = 22`입니다.

```sql
SELECT INNER_PRODUCT(
    MAP('a', CAST(2 AS FLOAT), 'b', CAST(3 AS FLOAT)),
    MAP('b', CAST(4 AS FLOAT), 'c', CAST(100 AS FLOAT), 'a', CAST(5 AS FLOAT))
) AS result;
```

```text
+--------+
| result |
+--------+
|     22 |
+--------+
```

입력 배열에 `NULL` 요소가 포함되어 있으면 함수가 오류를 반환합니다.

```sql
SELECT INNER_PRODUCT([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function inner_product cannot have null
```

맵의 값이 `NULL`이면 함수가 오류를 반환합니다.

```sql
SELECT INNER_PRODUCT(
    MAP(1, CAST(NULL AS FLOAT)),
    MAP(1, CAST(2 AS FLOAT))
);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function inner_product cannot have null
```

4.2.1부터는 빈 배열이나 `NULL`을 입력하면 `NULL`을 반환합니다.

```sql
SELECT INNER_PRODUCT(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       INNER_PRODUCT(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```

```sql
SELECT INNER_PRODUCT(MAP(1, 2.0, 2, 3.0), MAP(2, 4.0, 3, 5.0)) AS map_result,
       INNER_PRODUCT(CAST(MAP() AS MAP<INT, FLOAT>), MAP(1, 2.0)) AS empty_map_result;
```

```text
+------------+------------------+
| map_result | empty_map_result |
+------------+------------------+
|         12 |                0 |
+------------+------------------+
```
