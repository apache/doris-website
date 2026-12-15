---
{
    "title": "관련성 점수 산정",
    "language": "ko",
    "description": "Doris 전문 검색은 BM25 알고리즘으로 쿼리 결과의 관련성 점수를 계산합니다. 단어 빈도, 역문서 빈도, 레코드 길이를 종합해 결과의 순위를 매기고, 관련성이 가장 높은 콘텐츠를 먼저 반환합니다."
}
---

<!-- Knowledge type: Feature / Query usage -->
<!-- Applicable scenarios: Full-text search result ranking / Search relevance optimization -->

`MATCH_ANY`, `MATCH_ALL`, `MATCH_PHRASE` 등의 전문 검색 쿼리를 실행할 때는 일치 정도에 따라 결과를 정렬해 관련성이 가장 높은 레코드를 먼저 반환해야 하는 경우가 많습니다. Doris의 **관련성 점수 산정** 기능은 쿼리 조건에 따라 각 행의 점수를 계산합니다. 점수가 높을수록 관련성이 높습니다.

현재 Doris는 관련성 점수를 산정하는 기본 알고리즘으로 **BM25 (Best Matching 25)**를 사용합니다.

**주요 사용 사례**

- 검색 엔진 애플리케이션에서 키워드와 관련성이 가장 높은 문서 목록을 반환합니다.
- 로그를 관련성순으로 정렬해 키워드와 가장 잘 일치하는 로그를 빠르게 찾습니다.
- 콘텐츠를 추천할 때 텍스트 유사도를 기준으로 우선순위가 높은 콘텐츠를 선별합니다.
- 지식 베이스를 검색할 때 질문과의 관련성순으로 답변 후보를 반환합니다.

## 빠른 시작 {#quick-start}

다음 예에서는 쿼리에서 관련성 점수를 계산하고 결과를 점수순으로 정렬합니다.

```sql
SELECT *,
       score() AS relevance
FROM search_demo
WHERE content MATCH_ANY 'text search test'
ORDER BY relevance DESC
LIMIT 10;
```

실행 후 Doris는 BM25 알고리즘으로 각 행의 점수를 계산하고 관련성이 가장 높은 레코드 10개를 반환합니다.

```text
+------+-----------------------------------+---------+--------------+-----------+
| id   | content                           | author  | publish_date | relevance |
+------+-----------------------------------+---------+--------------+-----------+
|    1 | Full text search engine test demo | Alice   | 2024-01-01   |  2.915228 |
|    7 | Text processing techniques        | Grace   | 2024-01-07   |  1.341931 |
|    5 | Performance test framework        | Eve     | 2024-01-05   |  1.341931 |
|    3 | Advanced search algorithms        | Charlie | 2024-01-03   |  1.341931 |
+------+-----------------------------------+---------+--------------+-----------+
```

## 사용 조건 {#activation-conditions}

현재 개발 버전에서 `SELECT`가 `score()`를 계산하려면 Doris 내부 테이블 하나를 읽어야 합니다. 또한 `MATCH_*` 또는 `SEARCH` 조건이 해당 문의 `WHERE` 절에 하나 이상 있어야 합니다. 해당 `SELECT`에서는 조인, 서브쿼리, 래터럴 뷰를 지원하지 않습니다.

집계를 수행하지 않는 최상위 `SELECT`에서는 `score()`를 조회 목록, 윈도 함수, `ORDER BY`에 사용할 수 있습니다. `ORDER BY`와 `LIMIT`는 선택 사항입니다. `GROUP BY`, 집계 함수 또는 `DISTINCT`가 있는 쿼리에서는 `score()`를 최저 점수를 지정하는 `WHERE` 필터로만 사용할 수 있습니다.

서브쿼리, 뷰, CTE 또는 집합 연산 안에서 점수를 계산하는 `SELECT`는 해당 문에서 계산한 점수로 정렬하고 `LIMIT`도 지정해야 합니다. 상관 서브쿼리에서는 `score()`를 호출할 수 없습니다. 빠른 시작의 Top-N 형태도 계속 지원합니다.

### 관련성 점수로 필터링 {#filter-by-relevance-score}

먼저 토큰화된 역색인이 있는 별도의 예제 테이블을 준비합니다. 다음 문을 실행하려면 데이터베이스 및 테이블 생성, 데이터 적재, 쿼리 권한이 필요합니다.

```sql
CREATE DATABASE IF NOT EXISTS score_filter_example;
USE score_filter_example;

CREATE TABLE score_filter_demo (
    id BIGINT,
    content TEXT,
    INDEX idx_content (content) USING INVERTED
        PROPERTIES("parser" = "english", "support_phrase" = "true")
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");

INSERT INTO score_filter_demo VALUES
(1, 'Full text search engine test demo'),
(2, 'Database performance analysis'),
(3, 'Search engine examples');
```

Doris 4.0.4 이상에서는 `WHERE`에서 최저 점수 조건을 직접 적용할 수 있습니다. 다음 Top-N 형태는 Doris 4.0.4 이상과 호환됩니다.

```sql
SELECT *, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
  AND score() > 5
ORDER BY relevance DESC
LIMIT 10;
```

이 쿼리는 검색 조건과 일치하고 점수가 5보다 큰 행을 점수가 높은 순으로 최대 10개 반환합니다. 일치하는 행 중 임곗값을 넘는 행이 없으면 빈 결과를 반환합니다. 점수는 쿼리와 검색 대상 데이터 집합에 따라 달라지므로 5는 예시로 든 임곗값입니다.

`score()`는 `WHERE`에서 직접 사용하고, 조회 목록에서 지정한 별칭은 `ORDER BY`에서 사용합니다. 직접 필터링할 때는 최저 점수 조건을 하나만 지정할 수 있습니다. 조건은 `score() > <threshold>` 또는 `score() >= <threshold>` 형태여야 하며, 임곗값은 숫자 상수여야 합니다. 출시된 4.x 버전과의 호환성을 위해 숫자 리터럴을 사용하세요. 점수 조건과 검색 조건은 `AND`로 결합하세요. 상한 조건(`<`, `<=`), 등호 조건(`=`), 여러 점수 조건, `OR` 안에 중첩된 점수 조건은 지원하지 않습니다.

#### 개발 버전에서 Top-N 없이 필터링 {#filtering-without-top-n-in-the-development-version}

현재 개발 버전에서는 단일 테이블을 읽는 최상위 `SELECT`에서 `ORDER BY`와 `LIMIT`를 생략하고 점수로 필터링할 수 있습니다.

```sql
SELECT id, content, score() AS relevance
FROM score_filter_demo
WHERE content MATCH_ANY 'text search test'
  AND score() > 5;
```

이 쿼리는 결과를 정렬하거나 행 수를 제한하지 않고, 검색 조건과 일치하면서 점수가 5보다 큰 행을 모두 반환합니다. 서브쿼리, 뷰, CTE 또는 집합 연산 안에서 점수를 계산하는 `SELECT`는 해당 문에서 계산한 점수로 정렬하고 `LIMIT`도 지정해야 합니다.

#### Doris 4.0.0부터 4.0.3까지의 호환 쿼리 {#compatibility-with-doris-400-to-403}

Doris 4.0.0부터 4.0.3까지는 `score()`를 `WHERE`에서 사용할 수 없습니다. 이 버전에서는 먼저 서브쿼리에서 점수를 계산하고 후보 수를 제한합니다. `MATCH_*` 조건, 점수 별칭을 기준으로 한 `ORDER BY`, `LIMIT`를 모두 해당 서브쿼리 안에 넣은 다음, 바깥쪽 쿼리에서 별칭을 기준으로 필터링합니다.

```sql
SELECT a.*
FROM (
    SELECT *, score() AS relevance
    FROM score_filter_demo
    WHERE content MATCH_ANY 'text search test'
    ORDER BY relevance DESC
    LIMIT 1000
) AS a
WHERE a.relevance > 5
ORDER BY a.relevance DESC
LIMIT 10;
```

이 쿼리는 점수가 가장 높은 후보 1000개 중에서 점수가 5보다 큰 행을 최대 10개 반환합니다. 해당 후보 중 임곗값을 넘는 행이 없으면 아무 행도 반환하지 않습니다. 애플리케이션에 맞게 후보 수 제한을 선택하세요. 이 방식은 선택한 후보 집합에 대해서만 임곗값을 검사합니다.

Doris 4.0.0부터 4.0.3까지는 내부 `LIMIT`를 유지하세요. 이를 제거하면 서브쿼리에서 필요한 Top-N 연산이 이루어지지 않아 옵티마이저가 바깥쪽 점수 조건을 점수 계산 쿼리 안으로 옮길 수 있습니다. 바깥쪽의 `ORDER BY`와 `LIMIT`만으로는 필요한 내부 Top-N 연산을 충족할 수 없습니다.

### 지원하는 인덱스 유형 {#supported-index-types}

| 인덱스 유형 | 점수 산정 지원 | 설명 |
| ---------- | -------------- | ---- |
| 토큰화된 역색인 | 예 | BM25 관련성 점수를 계산할 수 있음 |
| 토큰화되지 않은 역색인 | 아니요 | 정확히 일치하는 항목만 검색할 수 있으며 점수는 계산하지 않음 |

### 지원하는 쿼리 유형 {#supported-query-types}

- `MATCH_ANY`
- `MATCH_ALL`
- `MATCH_PHRASE`
- `MATCH_PHRASE_PREFIX`
- `SEARCH`

## BM25 알고리즘 {#bm25-algorithm}

BM25는 확률 모델에 기반한 텍스트 관련성 알고리즘입니다. **단어 빈도(TF)**, **역문서 빈도(IDF)**, **레코드 길이**를 함께 고려해 검색 조건과 일치하는 결과에 가중 점수를 부여합니다. 기존 TF-IDF 모델에 비해 BM25는 강건성이 높고 조정하기 쉬우며, 긴 텍스트와 짧은 텍스트 사이의 점수 차이를 효과적으로 줄입니다.

### 핵심 공식 {#core-formula}

```text
score = IDF × (tf × (k1 + 1)) / (tf + k1 × (1 - b + b × |d| / avgdl))
```

공식에 사용된 변수의 의미는 다음과 같습니다.

| 변수 | 의미 |
| ---- | ---- |
| `tf` | 현재 행에서 검색어가 등장하는 횟수 |
| `IDF` | 해당 검색어가 얼마나 드문지 나타내는 역문서 빈도 |
| `\|d\|` | 현재 행의 길이(토큰화 후 토큰 수) |
| `avgdl` | 테이블에 있는 모든 행의 평균 길이 |
| `k1`, `b` | 알고리즘 조정 매개변수 |

### 매개변수 {#parameters}

| 매개변수 | 기본값 | 설명 |
| -------- | ------ | ---- |
| `k1` | 1.2 | 단어 빈도가 점수에 미치는 영향의 정도를 조절 |
| `b` | 0.75 | 레코드 길이 정규화의 강도를 조절 |
| `boost` | 1.0 | 쿼리 수준의 가중치 계수 |

### 보조 통계값 {#auxiliary-statistics}

```text
IDF   = log(1 + (N - n + 0.5) / (n + 0.5))
avgdl = total_terms / total_rows
```

각 변수의 의미는 다음과 같습니다.

- `N`은 테이블의 전체 행 수입니다.
- `n`은 해당 검색어를 포함하는 행 수입니다.

쿼리에 검색어가 여러 개 있으면 **검색어별 점수를 더해 최종 점수를 구합니다.**

### 레코드 길이와 `norms` 속성 {#record-length-and-the-norms-property}

`norms` 인덱스 속성과 `inverted_index_skip_norms_for_variant` BE 설정은 Doris 4.1.5부터 지원됩니다.

`|d|`는 norms에서 가져옵니다. norms는 인덱싱된 필드마다 행당 한 바이트를 사용하며, 해당 필드에 값이 없는 행도 포함됩니다. 토큰화된 인덱스는 기본적으로 norms를 기록합니다(`"norms" = "true"`). 토큰화되지 않은 인덱스는 norms를 기록하지 않습니다. 필터링에만 사용하는 인덱스는 `"norms" = "false"`로 설정해 저장 공간을 절약할 수 있습니다.

```sql
INDEX idx_content(content) USING INVERTED PROPERTIES("parser" = "english", "norms" = "false")
```

VARIANT 하위 경로는 인덱스의 `norms` 속성을 상속합니다. norms를 저장하는 데 `rows × paths` 바이트, 즉 행 수에 경로 수를 곱한 만큼의 바이트가 필요합니다. 인덱스에 명시한 `norms` 값이 우선합니다. BE 설정과 관계없이 `"norms" = "true"`는 norms를 유지하고 `"norms" = "false"`는 norms를 생략합니다. `norms`를 지정하지 않으면 `inverted_index_skip_norms_for_variant`가 VARIANT 경로 인덱스의 기본 동작을 결정합니다. 이 설정의 기본값은 `false`이며 실행 중에 변경할 수 있습니다. `true`이면 norms를 생략하고 `false`이면 norms를 기록합니다. 일반 컬럼의 인덱스는 이 BE 설정의 영향을 받지 않습니다.

[우선순위 변경 사항](https://github.com/apache/doris/pull/71163)이 포함되지 않은 버전에서는 BE 설정을 `true`로 지정하면 인덱스에 명시한 `"norms" = "true"`보다 BE 설정이 우선합니다. 변경 사항이 적용된 버전에서는 명시한 인덱스 속성이 우선하며, BE 설정은 `norms`를 지정하지 않은 경우에만 적용됩니다. 이전 4.x 릴리스에서는 이 변경 사항이 포함되어 있는지 확인하세요.

norms를 비활성화해도 `MATCH_*` 필터링은 그대로 동작합니다. `score()`는 norms가 없는 세그먼트를 하나라도 읽으면 오류를 반환합니다. 이러한 설정은 새로 기록하는 세그먼트에 적용됩니다. 설정이나 인덱스 메타데이터를 변경해도 기존 세그먼트에 누락된 norms는 복구되지 않습니다. 전체 데이터 집합에 대해 점수를 계산하기 전에 영향을 받은 인덱스를 재구축하거나 다시 기록하세요. 이러한 설정을 변경하기 전에 모든 BE를 원하는 우선순위 동작을 지원하는 버전으로 업그레이드하세요.

## 결과 해석 {#interpreting-the-results}

점수 산정 결과를 이해하면 관련성 순위를 더 정확하게 활용할 수 있습니다.

| 특성 | 설명 |
| ---- | ---- |
| 점수 범위 | 고정된 상한이 없는 양수이며, 일반적으로 절댓값보다 상대적 크기가 중요함 |
| 검색어가 여러 개인 쿼리 | 총점은 검색어별 점수의 합 |
| 길이의 영향 | 일치하는 검색어가 같다면 더 짧은 레코드가 약간 더 높은 점수를 받음 |
| 일치하는 검색어 없음 | 해당 검색어가 테이블에 나타나지 않으면 해당 점수는 0 |

## 자주 묻는 질문 {#faq}

**Q1: 쿼리가 점수를 반환하지 않는 이유는 무엇인가요?**

다음 항목을 순서대로 확인하세요.

1. 점수를 출력하려는 경우 `score()`가 `SELECT`의 조회 목록에 포함되어 있는지 확인합니다.
2. 동일한 `SELECT`가 내부 테이블 하나를 읽는지, `MATCH_*` 또는 `SEARCH` 조건이 해당 문의 `WHERE` 절에 있는지 확인합니다.
3. 점수를 계산하는 `SELECT`가 서브쿼리, 뷰, CTE 또는 집합 연산 안에 있다면 해당 문에서 계산한 점수로 정렬하고 `LIMIT`도 지정했는지 확인합니다.
4. 인덱스가 토큰화된 역색인인지 확인합니다.

**Q2: BM25와 TF-IDF의 차이점은 무엇인가요?**

BM25는 TF-IDF를 바탕으로 **단어 빈도 포화**와 **길이 정규화**라는 두 가지 개선 사항을 도입합니다. 이를 통해 긴 텍스트와 짧은 텍스트 간 점수의 균형을 맞추고 점수 산정의 강건성을 높입니다.

**Q3: 서로 다른 쿼리의 점수를 비교할 수 있나요?**

권장하지 않습니다. BM25 점수는 쿼리에 사용한 검색어와 테이블의 데이터 분포에 따라 달라집니다. 서로 다른 쿼리 간에는 절댓값을 비교할 수 없습니다. **상대적 크기는 동일한 쿼리의 결과 집합 안에서만 비교하세요.**
