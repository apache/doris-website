---
{
    "title": "COLLECT_LIST",
    "language": "ko",
    "description": "열의 모든 값을 배열로 모으는 집계 함수입니다."
}
---

## 설명 {#description}

열의 모든 값을 배열로 모으는 집계 함수입니다.

## 별칭 {#alias}

- GROUP_ARRAY

## 구문 {#syntax}

```sql
COLLECT_LIST(<expr> [,<max_size>])
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| -- | -- |
| `<expr>` | 배열에 담을 값을 결정하는 표현식입니다. 지원하는 타입은 Bool, TinyInt, SmallInt, Integer, BigInt, LargeInt, Float, Double, Decimal, Date, Datetime, TimestampNs, Timestamptz, IPV4, IPV6, UUID, String, Array, Map, Struct입니다. |
| `<max_size>` | 결과 배열의 원소 수를 최대 max_size개로 제한하는 선택적 매개변수입니다. 지원하는 타입은 Integer입니다. |

## 반환값 {#return-value}

NULL이 아닌 모든 값을 담은 ARRAY 타입의 결과를 반환합니다. 그룹에 유효한 데이터가 없으면 빈 배열을 반환합니다.

반환된 배열의 원소 순서는 보장되지 않습니다. 결과를 정렬하려면 `array_sort`를 사용합니다. `max_size`를 지정한 경우에는 정렬하더라도 어떤 원소가 남을지 보장되지 않습니다. 아래 결과는 가능한 출력 중 하나입니다. 결과 정렬은 어떤 원소가 남는지를 결정하지 않습니다.

## 예제 {#example}

```sql
-- setup
CREATE TABLE collect_list_test (
	k1 INT,
	k2 INT,
	k3 STRING
) DISTRIBUTED BY HASH(k1) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO collect_list_test VALUES (1, 10, 'a'), (1, 20, 'b'), (1, 30, 'c'), (2, 100, 'x'), (2, 200, 'y'), (3, NULL, NULL);
```

```sql
select collect_list(k1),collect_list(k1,3) from collect_list_test;
```

```text
+--------------------+--------------------+
| collect_list(k1)   | collect_list(k1,3) |
+--------------------+--------------------+
| [1, 1, 1, 2, 2, 3] | [1, 1, 1]          |
+--------------------+--------------------+
```

```sql
select k1,collect_list(k2),collect_list(k3,1) from collect_list_test group by k1 order by k1;
```

```text
+------+------------------+--------------------+
| k1   | collect_list(k2) | collect_list(k3,1) |
+------+------------------+--------------------+
|    1 | [10, 20, 30]     | ["a"]              |
|    2 | [100, 200]       | ["x"]              |
|    3 | []               | []                 |
+------+------------------+--------------------+
```

입력값이 모두 NULL이면 빈 배열을 반환합니다.

```sql
SELECT COLLECT_LIST(CAST(NULL AS INT)) AS result;
```

```text
+--------+
| result |
+--------+
| []     |
+--------+
```
