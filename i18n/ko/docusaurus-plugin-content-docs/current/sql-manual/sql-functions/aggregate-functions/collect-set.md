---
{
    "title": "COLLECT_SET",
    "language": "ko",
    "description": "지정된 열의 값을 집계하고 중복 요소를 제거하여 모든 고유 값을 집합 형태로 반환하는 집계 함수입니다."
}
---

## 설명 {#description}

지정된 열의 값을 집계하고 중복 요소를 제거하여 모든 고유 값을 집합 형태로 반환하는 집계 함수입니다.

## 별칭 {#alias}

- GROUP_UNIQ_ARRAY

## 구문 {#syntax}

```sql
COLLECT_SET(<expr> [,<max_size>])
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| -- | -- |
| `<expr>` | 배열에 담을 값을 결정하는 표현식입니다. 지원하는 타입은 Bool, TinyInt, SmallInt, Integer, BigInt, LargeInt, Float, Double, Decimal, Date, Datetime, TimestampNs, Timestamptz, IPV4, IPV6, UUID, String, Array, Map, Struct입니다. |
| `<max_size>` | 결과 배열의 요소 수를 max_size 이하로 제한하는 선택적 매개변수입니다. 지원하는 타입은 Integer입니다. |

## 반환값 {#return-value}

중복을 제거한 뒤 NULL이 아닌 값을 모두 담은 ARRAY 타입의 결과를 반환합니다. 그룹에 유효한 데이터가 없으면 빈 배열을 반환합니다.

반환된 배열의 요소 순서는 보장되지 않습니다. `array_sort`로 결과를 정렬할 수 있습니다. `max_size`를 지정하면 어떤 요소가 남을지는 여전히 보장되지 않습니다. 아래 결과는 가능한 출력 중 한 가지를 보여 줍니다. 결과를 정렬해도 어떤 요소가 남을지는 결정되지 않습니다.

## 예제 {#example}

```sql
-- setup
CREATE TABLE collect_set_test (
	k1 INT,
	k2 INT,
	k3 STRING
) DISTRIBUTED BY HASH(k1) BUCKETS 1
PROPERTIES ("replication_num" = "1");
INSERT INTO collect_set_test VALUES (1, 10, 'a'), (1, 20, 'b'), (1, 10, 'a'), (2, 100, 'x'), (2, 200, 'y'), (3, NULL, NULL);
```

```sql
select collect_set(k1),collect_set(k1,2) from collect_set_test;
```

```text
+-----------------+-------------------+
| collect_set(k1) | collect_set(k1,2) |
+-----------------+-------------------+
| [2, 1, 3]       | [2, 1]            |
+-----------------+-------------------+
```

```sql
select k1,collect_set(k2),collect_set(k3,1) from collect_set_test group by k1 order by k1;
```

```text
+------+-----------------+-------------------+
| k1   | collect_set(k2) | collect_set(k3,1) |
+------+-----------------+-------------------+
|    1 | [20, 10]        | ["a"]             |
|    2 | [200, 100]      | ["x"]             |
|    3 | []              | []                |
+------+-----------------+-------------------+
```

입력에 NULL만 포함되어 있으면 빈 배열을 반환합니다.

```sql
SELECT COLLECT_SET(CAST(NULL AS INT)) AS result;
```

```text
+--------+
| result |
+--------+
| []     |
+--------+
```
