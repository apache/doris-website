---
{
    "title": "COSINE_DISTANCE",
    "language": "ko",
    "description": "두 벡터 사이의 코사인 거리를 계산합니다. 벡터의 값은 좌표입니다."
}
---

## 설명 {#description}

두 벡터 사이의 코사인 거리를 계산합니다. 벡터의 값은 좌표입니다.

## 구문 {#syntax}

```sql
COSINE_DISTANCE(<array1>, <array2>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| -- | -- |
| `<array1>` | 첫 번째 벡터입니다. 지원되는 배열 요소 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열에는 `NULL` 요소가 없어야 합니다. 4.2.1부터는 배열 전체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |
| `<array2>` | 두 번째 벡터입니다. 지원되는 배열 요소 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열에는 `NULL` 요소가 없어야 합니다. 4.2.1부터는 배열 전체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |

두 배열이 모두 비어 있지 않으면 요소 개수가 같아야 합니다.

## 반환값 {#return-value}

두 벡터 사이의 코사인 거리를 널을 허용하는 `FLOAT` 값으로 반환합니다. 배열 입력에는 다음 규칙이 적용됩니다.

- 어느 한쪽 배열 전체가 `NULL`이거나 빈 배열(`[]`)이면 결과는 `NULL`입니다. `NULL`/`NULL`과 `[]`/`[]` 조합도 여기에 포함됩니다.
- 비어 있지 않은 배열에 `NULL` 요소가 있으면 오류가 발생합니다. 다른 인수로 `NULL`이나 `[]`를 전달해도 같은 오류가 발생합니다.
- 비어 있지 않은 두 배열의 요소 개수가 서로 다르면 오류가 발생합니다.

4.2.1부터는 반환값이 널일 수 있으며, 배열이 `NULL`이거나 비어 있으면 `NULL`을 반환합니다. 4.2.1 이전에는 반환 타입이 널을 허용하지 않는 `FLOAT`입니다. `NULL` 배열을 전달하면 `First argument for function cosine_distance cannot be null`과 같은 오류가 발생합니다. 빈 배열을 전달하면 다른 배열도 비어 있는 경우를 제외하고 배열 크기 불일치 오류가 발생합니다.

## 예제 {#example}

```sql
SELECT COSINE_DISTANCE([1, 2], [2, 3]),COSINE_DISTANCE([3, 6], [4, 7]);
```

```text
+---------------------------------+---------------------------------+
| cosine_distance([1, 2], [2, 3]) | cosine_distance([3, 6], [4, 7]) |
+---------------------------------+---------------------------------+
|                     0.007722139 |                     0.001539648 |
+---------------------------------+---------------------------------+
```

입력 배열에 `NULL` 요소가 있으면 함수에서 오류가 발생합니다.

```sql
SELECT COSINE_DISTANCE([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function cosine_distance cannot have null
```

4.2.1부터는 빈 배열이나 `NULL`을 입력하면 `NULL`을 반환합니다.

```sql
SELECT COSINE_DISTANCE(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       COSINE_DISTANCE(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
