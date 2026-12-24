---
{
    "title": "L2_DISTANCE_APPROXIMATE",
    "language": "ko",
    "description": "l2distance의 근사 버전입니다. 해당 배열 열에 ANN 인덱스가 구축되어 있으면 인덱스에서 이 함수의 결과를 가져올 수 있습니다."
}
---

## 설명 {#description}

`l2_distance`의 근사 버전입니다. 해당 배열 열에 ANN 인덱스가 구축되어 있으면 인덱스에서 이 함수의 결과를 가져올 수 있습니다.

## 구문 {#syntax}

```sql
L2_DISTANCE_APPROXIMATE(<array1>, <array2>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| -- | -- |
| `<array1>` | 첫 번째 벡터입니다. 지원하는 배열 요소 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열에는 `NULL` 요소를 포함할 수 없습니다. 4.2.1부터는 배열 자체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |
| `<array2>` | 두 번째 벡터입니다. 지원하는 배열 요소 타입은 TINYINT, SMALLINT, INT, BIGINT, LARGEINT, FLOAT, DOUBLE입니다. 비어 있지 않은 배열에는 `NULL` 요소를 포함할 수 없습니다. 4.2.1부터는 배열 자체가 `NULL`이거나 빈 배열(`[]`)이어도 됩니다. |

두 배열이 모두 비어 있지 않으면 요소 개수가 같아야 합니다.

## 반환값 {#return-value}

두 벡터 사이의 유클리드 거리를 널을 허용하는 `FLOAT` 타입으로 반환합니다. 배열 입력에는 다음 규칙이 적용됩니다.

- 어느 한쪽 배열 자체가 `NULL`이거나 빈 배열(`[]`)이면 결과는 `NULL`입니다. `NULL`/`NULL`과 `[]`/`[]` 조합도 여기에 포함됩니다.
- 비어 있지 않은 배열에 `NULL` 요소가 포함되어 있으면 오류가 발생합니다. 다른 인수로 `NULL`이나 `[]`를 전달해도 해당 배열은 유효한 입력이 되지 않습니다.
- 비어 있지 않은 두 배열의 요소 개수가 다르면 오류가 발생합니다.

4.2.1부터는 반환값에 널이 허용되며, `NULL`이나 빈 배열을 입력하면 `NULL`을 반환합니다. 4.2.1 이전에는 반환 타입이 널을 허용하지 않는 `FLOAT`입니다. `NULL` 배열을 입력하면 `First argument for function l2_distance_approximate cannot be null`과 같은 오류가 발생합니다. 빈 배열을 입력하면 다른 배열도 비어 있는 경우를 제외하고 요소 개수 불일치 오류가 발생합니다.

ANN 인덱스의 사용 조건과 쿼리 동작은 [벡터 검색 개요](../../../../table-design/index/vector-index/overview.md#empty-vectors-and-null-distances)를 참고하세요.

## 예제 {#example}

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT "",
  INDEX ann_index (embedding) USING ANN PROPERTIES(
      "index_type"="hnsw",
      "metric_type"="l2_distance",
      "dim"="128",
      "quantizer"="flat"
  )
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);
```

```sql
INSERT INTO sift_1M
SELECT *
FROM S3(
  "uri" = "https://selectdb-customers-tools-bj.oss-cn-beijing.aliyuncs.com/sift_database.tsv",
  "format" = "csv");
```

ANN 인덱스로 가속할 수 있는 TopN 검색을 실행합니다.

```sql
SELECT id,
       L2_distance_approximate(embedding,
[0,11,77,24,3,0,0,0,28,70,125,8,0,0,0,0,44,35,50,45,9,0,0,0,4,0,4,56,18,0,3,9,16,17,59,10,10,8,57,57,100,105,125,41,1,0,6,92,8,14,73,125,29,7,0,5,0,0,8,124,66,6,3,1,63,5,0,1,49,32,17,35,125,21,0,3,2,12,6,109,21,0,0,35,74,125,14,23,0,0,6,50,25,70,64,7,59,18,7,16,22,5,0,1,125,23,1,0,7,30,14,32,4,0,2,2,59,125,19,4,0,0,2,1,6,53,33,2]
) AS distance
FROM   sift_1M
ORDER  BY distance
LIMIT  10 
```
결과

```text
+--------+----------+
| id     | distance |
+--------+----------+
| 178811 | 210.1595 |
| 177646 | 217.0161 |
| 181997 | 218.5406 |
| 181605 | 219.2989 |
| 821938 | 221.7228 |
| 807785 | 226.7135 |
| 716433 | 227.3148 |
| 358802 | 230.7314 |
| 803100 | 230.9112 |
| 866737 | 231.6441 |
+--------+----------+
10 rows in set (0.08 sec)
```

입력 배열에 `NULL` 요소가 포함되어 있으면 함수는 오류를 반환합니다.

```sql
SELECT L2_DISTANCE_APPROXIMATE([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function l2_distance_approximate cannot have null
```

4.2.1부터는 빈 배열이나 `NULL`을 입력하면 `NULL`을 반환합니다.

```sql
SELECT L2_DISTANCE_APPROXIMATE(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       L2_DISTANCE_APPROXIMATE(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
