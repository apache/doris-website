---
{
    "title": "COSINE_SIMILARITY",
    "language": "ko",
    "description": "두 벡터 사이의 코사인 유사도를 계산합니다."
}
---

## 설명 {#description}

두 벡터 사이의 코사인 유사도를 계산합니다.
두 벡터의 내적과 각 벡터의 크기를 이용해 유사도를 계산하며, 결과 범위는 `[-1, 1]`입니다.

## 구문 {#syntax}

```sql
COSINE_SIMILARITY(<array1>, <array2>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| -- | -- |
| `<array1>` | 첫 번째 벡터입니다. 지원되는 배열 원소 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열은 `NULL` 원소를 포함할 수 없습니다. 4.2.1부터는 배열 자체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |
| `<array2>` | 두 번째 벡터입니다. 지원되는 배열 원소 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열은 `NULL` 원소를 포함할 수 없습니다. 4.2.1부터는 배열 자체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |

두 배열이 모두 비어 있지 않으면 원소 개수가 같아야 합니다.

## 반환값 {#return-value}

두 벡터 사이의 코사인 유사도를 널을 허용하는 `FLOAT`로 반환합니다. 배열 입력에는 다음 규칙이 적용됩니다.

- 어느 한 배열이라도 배열 자체가 `NULL`이거나 빈 배열(`[]`)이면 결과는 `NULL`입니다. `NULL`/`NULL`과 `[]`/`[]` 조합도 여기에 포함됩니다.
- 비어 있지 않은 배열에 `NULL` 원소가 있으면 오류가 발생합니다. 다른 인수로 `NULL`이나 `[]`를 전달해도 해당 배열은 유효하지 않습니다.
- 비어 있지 않은 두 배열의 원소 개수가 서로 다르면 오류가 발생합니다.

두 배열이 모두 유효하고 비어 있지 않으면 `[0, 0]`과 같은 영벡터를 입력했을 때 여전히 `0.0`이 반환됩니다. 영벡터는 빈 배열과 다르게 처리됩니다.

4.2.1부터는 반환값이 널일 수 있으며, 배열이 `NULL`이거나 비어 있으면 `NULL`을 반환합니다. 4.2.1 이전에는 반환 타입이 널을 허용하지 않는 `FLOAT`이며, 배열이 `NULL`이면 `First argument for function cosine_similarity cannot be null`과 같은 오류가 발생합니다. 빈 배열을 전달하면 다른 배열도 비어 있는 경우를 제외하고 배열 크기 불일치 오류가 발생합니다. `COSINE_SIMILARITY([], [])`는 `0`을 반환합니다.

## 예제 {#example}

```sql
-- Two identical vectors have similarity 1
SELECT COSINE_SIMILARITY([1, 2, 3], [1, 2, 3]);
```

```text
+-----------------------------------------+
| COSINE_SIMILARITY([1, 2, 3], [1, 2, 3]) |
+-----------------------------------------+
|                                       1 |
+-----------------------------------------+
```

`[1, 2, 3]`과 `[1, 2, 3]`은 같은 방향을 가리키므로 유사도는 `1`입니다.

```sql
-- Orthogonal vectors have similarity 0
SELECT COSINE_SIMILARITY([1, 0], [0, 1]);
```

```text
+-----------------------------------+
| COSINE_SIMILARITY([1, 0], [0, 1]) |
+-----------------------------------+
|                                 0 |
+-----------------------------------+
```

벡터가 서로 직교하므로 내적은 `0`이고 유사도는 `0`입니다.

```sql
-- A zero vector returns 0
SELECT COSINE_SIMILARITY([0, 0, 0], [1, 2, 3]);
```

```text
+-----------------------------------------+
| COSINE_SIMILARITY([0, 0, 0], [1, 2, 3]) |
+-----------------------------------------+
|                                       0 |
+-----------------------------------------+
```

영벡터는 유효한 방향이 없으므로 결과는 `0`입니다.

```sql
-- Since 4.2.1, an empty array returns NULL (0 in earlier versions)
SELECT COSINE_SIMILARITY([], []);
```

```text
+---------------------------+
| COSINE_SIMILARITY([], []) |
+---------------------------+
|                      NULL |
+---------------------------+
```

```sql
-- NULL inside the input array raises an error
SELECT COSINE_SIMILARITY([1, NULL, 3], [1, 2, 3]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function cosine_similarity cannot have null
```

4.2.1부터는 빈 배열이나 `NULL`을 입력하면 `NULL`을 반환합니다.

```sql
SELECT COSINE_SIMILARITY(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       COSINE_SIMILARITY(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
