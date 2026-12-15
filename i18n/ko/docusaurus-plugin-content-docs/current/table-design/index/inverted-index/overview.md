---
{
    "title": "역인덱스(텍스트 검색)",
    "sidebar_label": "개요",
    "language": "ko",
    "description": "Doris의 텍스트 검색은 역인덱스를 기반으로 전문 검색, 구문 일치, 정규 표현식 일치, 사용자 정의 토큰화, BM25 관련성 점수 계산을 지원합니다. 벡터 검색과 결합해 RAG 등의 하이브리드 검색에 사용할 수 있습니다."
}
---

<!-- Knowledge type: Feature introduction + Quick start -->
<!-- Applicable scenarios: Keyword search / Phrase matching / RAG hybrid retrieval / Relevance ranking -->

텍스트 검색은 데이터 세트에서 특정 용어나 구문이 포함된 문서를 찾아 관련성에 따라 결과를 정렬합니다.

| 검색 방식 | 강점 | 활용 사례 |
|----------|------|----------|
| 텍스트 검색 | "정확하게 찾기". 정확 일치 방식을 사용하므로 키워드 일치 여부와 필터 조건 충족 여부를 일관되게 판단할 수 있으며, 일치 조건을 제어하고 결과를 설명할 수 있습니다. | 키워드 검색, 구문 일치, 불리언 필터링 |
| 벡터 검색 | "폭넓게 찾기". 의미적 유사도를 활용해 검색 범위를 넓힙니다. | 의미 기반 검색, 근사 일치 |

생성형 AI 애플리케이션, 특히 검색 증강 생성(RAG)에서는 텍스트 검색과 벡터 검색이 서로 보완합니다.

- 의미적으로 폭넓게 검색하면서도 용어 일치의 정밀도를 유지합니다.
- 결과의 정확도와 설명 가능성을 유지하면서 재현율을 높입니다.
- 두 방식을 함께 사용해 안정적인 검색 기반을 구축하고, 대규모 언어 모델에 더 정확하고 관련성 높은 컨텍스트를 제공합니다.

:::caution 4.1.5부터 V1 역인덱스 생성 금지

새 인덱스에는 V2 또는 V3를 사용하세요. 기존 V1 테이블은 계속 읽을 수 있습니다. 역인덱스 추가와 `ALTER TABLE`을 통한 인덱스 저장 형식의 제자리 업그레이드는 지원되지 않으므로, 이러한 변경이 필요하면 테이블을 다시 생성하세요. FE에 실제로 적용되는 `inverted_index_storage_format` 설정값이 `V1`이면 업그레이드 후 FE가 시작되지 않습니다. 업그레이드 전에 `fe.conf`와 `fe_custom.conf`를 수정하세요. [4.1.5로 업그레이드](../../../admin-manual/cluster-management/upgrade.md)를 참고하세요.

:::

## Doris 텍스트 검색의 발전 과정 {#evolution-of-text-search-in-doris}

Doris는 2.0.0부터 고성능 전문 검색을 지원하기 위해 역인덱스를 도입했습니다. 이후 검색 활용 사례가 다양해지고 쿼리가 복잡해짐에 따라 텍스트 검색 기능을 꾸준히 확장했습니다.

| 단계 | 버전 | 주요 기능 |
|------|------|----------|
| 기반 구축 | 2.0+ | 열 단위 역인덱스를 도입하고 기본 전문 검색 연산자(`MATCH_ANY`, `MATCH_ALL`)와 다국어 토크나이저를 제공해 대규모 데이터 세트에서 효율적으로 키워드를 검색할 수 있도록 했습니다. |
| 기능 확장 | 2.x에서 3.x까지 | 구문 일치(`MATCH_PHRASE`), 접두사 검색(`MATCH_PHRASE_PREFIX`), 정규 표현식 일치(`MATCH_REGEXP`) 등 고급 연산자를 추가했습니다. 3.1에서는 사용자 정의 토큰화를 도입했습니다. |
| 기능 개선 | 4.0+ | BM25 관련성 점수 계산과 통합 쿼리 인터페이스인 `SEARCH` 함수를 도입해 텍스트 관련성 기반 순위 산정과 하이브리드 순위 산정을 지원합니다. |

4.0+에서 개선된 주요 기능은 다음과 같습니다.

- **BM25 관련성 점수 계산** — `score()` 함수는 텍스트 관련성에 따라 결과의 순위를 매깁니다. 이 점수를 벡터 유사도 점수와 결합해 하이브리드 순위를 산정할 수 있습니다.
- **SEARCH 함수** — 여러 열을 대상으로 하는 쿼리와 불리언 논리 조합을 지원하는 통합 쿼리 DSL을 제공합니다. 복잡한 쿼리를 더 간단하게 작성할 수 있고 쿼리 성능도 향상됩니다.

---

## Doris 텍스트 검색의 주요 기능 {#core-text-search-features-in-doris}

### 1. 다양한 텍스트 검색 연산자 {#1-rich-text-operators}

Doris의 전문 검색 연산자는 기본 키워드 일치부터 복잡한 구문 쿼리까지 다양한 검색 패턴을 지원합니다.

현재 버전에서 지원하는 주요 연산자는 다음과 같습니다.

| 연산자 | 설명 | 주요 활용 사례 |
|------|------|----------|
| `MATCH_ANY` / `MATCH_ALL` | 검색어 중 하나라도 일치(OR)하거나 모든 검색어가 일치(AND)하는지 확인 | 일반 키워드 검색 |
| `MATCH_PHRASE` | 정확한 구문 일치를 지원하며, 토큰 간 허용 간격(slop)과 순서를 설정할 수 있음 | 서로 가까이 있는 단어를 찾는 쿼리 |
| `MATCH_PHRASE_PREFIX` | 구문 접두사 일치 | 자동 완성, 점진적 검색 |
| `MATCH_REGEXP` | 정규 표현식 기반 일치 | 패턴 기반 텍스트 검색 |

다음 예처럼 각 연산자를 개별적으로 사용하거나 `SEARCH()` 함수로 조합해 복잡한 논리 조건을 갖는 쿼리를 작성할 수 있습니다.

```sql
-- Exact phrase search
SELECT * FROM docs WHERE content MATCH_PHRASE 'inverted index';

-- Prefix search
SELECT * FROM docs WHERE content MATCH_PHRASE_PREFIX 'data ware';
```

[전체 연산자 보기](./search-operators.md)

---

### 2. 사용자 정의 토큰화 (3.1+) {#2-custom-tokenization-31}

텍스트 검색에서 토큰화 방식은 검색 정밀도와 재현율에 직접 영향을 줍니다. Doris는 3.1부터 **사용자 정의 분석기**를 지원하므로, 업무 요구 사항에 맞게 토큰화 파이프라인을 정의할 수 있습니다.

다음 세 종류의 구성 요소를 조합해 텍스트 처리 방식을 세밀하게 제어할 수 있습니다.

- **문자 필터(char_filter)** — 토큰화 전에 문자를 치환하거나 제거하거나 정규화합니다.
- **토크나이저(tokenizer)** — 토큰화 알고리즘을 지정합니다. `standard`, `ngram`, `edge_ngram`, `keyword`, `icu` 등 여러 유형을 지원해 다양한 언어와 구조의 텍스트를 처리할 수 있습니다.
- **토큰 필터(token_filter)** — `lowercase`, `word_delimiter`, `ascii_folding` 등의 필터로 토큰화 결과를 정규화하고 다듬습니다.

```sql
-- Example: Define a custom analyzer
CREATE INVERTED INDEX ANALYZER IF NOT EXISTS keyword_lowercase
PROPERTIES (
    "tokenizer" = "keyword",
    "token_filter" = "asciifolding, lowercase"
);

-- Use the custom analyzer when creating a table
CREATE TABLE docs (
    id BIGINT,
    content TEXT,
    INDEX idx_content (content) USING INVERTED PROPERTIES(
        "analyzer" = "keyword_lowercase",
        "support_phrase" = "true"
    )
);
```

[사용자 정의 토큰화 알아보기](./custom-analyzer.md)

---

### 3. BM25 관련성 점수 계산 (4.0+) {#3-bm25-relevance-scoring-40}

Doris는 **BM25(Best Matching 25)** 알고리즘으로 텍스트 관련성을 계산해 전문 검색 결과에 점수를 부여하고 순위를 매깁니다.

BM25의 주요 특징은 다음과 같습니다.

- 용어 빈도(TF), 역문서 빈도(IDF), 문서 길이를 기반으로 하는 확률 모델입니다.
- 짧은 텍스트와 긴 텍스트 모두에서 안정적으로 동작합니다.
- `k1`과 `b` 매개변수로 가중치 적용 방식을 조정할 수 있습니다.

```sql
SELECT id, title, score() AS relevance
FROM docs
WHERE content MATCH_ANY 'real-time OLAP analytics'
ORDER BY relevance DESC
LIMIT 10;
```

[점수 계산 방식 자세히 알아보기](./scoring.md)

---

### 4. 통합 쿼리 인터페이스를 제공하는 SEARCH 함수 (4.0+) {#4-search-function-unified-query-entry-point-40}

`SEARCH()` 함수는 텍스트 검색에 통합 구문을 제공합니다. 여러 열을 검색하고 불리언 조건을 조합할 수 있어 복잡한 쿼리도 간결하게 작성할 수 있습니다.

```sql
SELECT id, title, score() AS relevance
FROM docs
WHERE SEARCH('title:Machine AND tags:ANY(database sql)')
ORDER BY relevance DESC
LIMIT 20;
```

[SEARCH 함수 전체 가이드](./search-function.md)

---

## 빠른 시작 {#quick-start}

### 1단계. 역인덱스가 있는 테이블 생성 {#step-1-create-a-table-with-inverted-indexes}

```sql
CREATE TABLE docs (
    id BIGINT,
    title STRING,
    content STRING,
    category STRING,
    tags ARRAY<STRING>,
    created_at DATETIME,
    -- Text search indexes
    INDEX idx_title(title) USING INVERTED PROPERTIES ("parser" = "chinese"),
    INDEX idx_content(content) USING INVERTED PROPERTIES ("parser" = "chinese", "support_phrase" = "true"),
    INDEX idx_category(category) USING INVERTED,
    INDEX idx_tags(tags) USING INVERTED
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 10;
```

### 2단계. 텍스트 검색 쿼리 실행 {#step-2-run-text-queries}

```sql
-- Simple keyword search
SELECT * FROM docs WHERE content MATCH_ANY 'apache doris';

-- Phrase search
SELECT * FROM docs WHERE content MATCH_PHRASE 'full-text search';

-- Boolean query with SEARCH
SELECT * FROM docs
WHERE SEARCH('title:apache AND (category:database OR tags:ANY(sql nosql))');

-- Relevance-based ranking
SELECT id, title, score() AS relevance
FROM docs
WHERE content MATCH_ANY 'real-time analytics OLAP'
ORDER BY relevance DESC
LIMIT 10;
```

## 텍스트와 벡터를 결합한 하이브리드 검색 {#hybrid-search-text--vector}

RAG 애플리케이션에서는 텍스트 검색과 벡터 유사도를 결합해 관련 문서를 더 폭넓게 찾을 수 있습니다.

```sql
-- Hybrid retrieval: semantic similarity + keyword filtering
SELECT id, title, score() AS text_relevance
FROM docs
WHERE
    -- Vector filter for semantic similarity
    cosine_distance(embedding, [0.1, 0.2, ...]) < 0.3
    -- Text filter for keyword constraints
    AND SEARCH('title:search AND content:engine AND category:technology')
ORDER BY text_relevance DESC
LIMIT 10;
```

## 역인덱스 관리 {#managing-inverted-indexes}

### 인덱스 생성 {#create-an-index}

```sql
-- Create at table creation time
CREATE TABLE t (
    content STRING,
    INDEX idx(content) USING INVERTED PROPERTIES ("parser" = "chinese")
);

-- Create on an existing table
CREATE INDEX idx_content ON docs(content) USING INVERTED PROPERTIES ("parser" = "chinese");

-- Compute-storage integrated mode: build the index for existing data
BUILD INDEX idx_content ON docs;
```

Doris 4.2부터 [VARIANT 값 인덱스](./variant-values-index.md)를 사용해 VARIANT 열에 있는 여러 JSON 값을 검색할 수 있습니다. 인덱스 생성 방법과 기존 데이터 처리 방법은 가이드를 참고하세요.

#### 컴퓨팅·스토리지 분리 모드에서 기존 데이터 처리 {#cloud-index-build}

Doris 4.1.5에서 위의 `parser="chinese"` 인덱스처럼 토큰화하는 역인덱스를 추가하면 스키마 변경 작업을 통해 기존 데이터의 인덱스를 구축합니다. 작업 상태가 `FINISHED`가 될 때까지 기다리세요. 해당 인덱스에는 별도의 `BUILD INDEX` 실행이 필요하지 않습니다.

```sql
SHOW ALTER TABLE COLUMN WHERE TableName = 'docs';
```

토큰화하지 않는 역인덱스(`parser="none"`)와 NGram BloomFilter 인덱스도 기본 설정인 `enable_add_index_for_new_data=false`를 사용하면 스키마 변경을 통해 기존 데이터의 인덱스를 구축합니다. 새 데이터에 먼저 인덱스를 추가하고 기존 데이터의 인덱스를 별도로 구축하려면 이 설정을 `true`로 변경하세요. 사용 가능한 컴퓨팅 그룹을 사용하는 세션에서 다음 예제를 실행하세요.

```sql
CREATE TABLE cloud_index_example (
    id INT,
    tag VARCHAR(64)
) DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1;

INSERT INTO cloud_index_example VALUES (1, 'doris'), (2, 'database');
SET enable_add_index_for_new_data = true;
CREATE INDEX idx_tag ON cloud_index_example(tag)
USING INVERTED PROPERTIES("parser" = "none");
BUILD INDEX ON cloud_index_example;
SHOW BUILD INDEX WHERE TableName = 'cloud_index_example';
```

인덱스는 비동기적으로 구축됩니다. 기존 행에 인덱스가 적용되려면 `SHOW BUILD INDEX`에 `FINISHED`가 표시될 때까지 기다리세요. 클라우드 모드의 구문에서는 인덱스 이름을 생략합니다. `BUILD INDEX idx_tag ON cloud_index_example`처럼 인덱스 이름을 지정하면 명령이 거부됩니다. 이 절차는 Doris 4.1.5에서 이미 지원하는 인덱스 형식에 적용됩니다. 이후 버전의 커널에서 SNII는 별도의 구축 절차를 따릅니다.

### 인덱스 삭제 {#drop-an-index}

```sql
DROP INDEX idx_content ON docs;
```

### 인덱스 조회 {#view-indexes}

```sql
SHOW CREATE TABLE docs;
SHOW INDEX FROM docs;
```

## 자주 묻는 질문 {#inverted-index-faq}

### Doris 4.1.5는 일본어 토큰화와 오타 허용 검색을 지원하나요? {#does-doris-415-support-japanese-tokenization-and-typo-tolerance}

Doris 4.1.5는 내장 Kuromoji 토크나이저를 지원하지 않습니다. 대표적인 일본어 텍스트로 `icu` 또는 `unicode` 파서를 테스트하고 `TOKENIZE()`로 결과를 확인하세요. 이들 파서는 Kuromoji의 형태소 분석과 다른 방식으로 텍스트를 분할합니다. 더 최근에 도입된 파서를 선택하기 전에 실제 배포된 버전의 문서를 확인하세요.

[검색 연산자](./search-operators.md)는 접두사 일치, 정규 표현식 일치, 토큰 간 허용 간격(slop)을 적용한 구문 일치를 지원합니다. 편집 거리 기반 철자 교정은 지원되지 않으므로, 오타가 있는 검색어를 사전에 있는 유사한 용어로 자동 확장하지 않습니다.

## 더 읽어보기 {#further-reading}

### 주요 문서 {#core-documentation}

- [텍스트 검색 연산자](./search-operators.md) — 전체 연산자 레퍼런스와 쿼리 가속
- [SEARCH 함수](./search-function.md) — 통합 쿼리 DSL 구문과 예제
- [관련성 점수 계산](./scoring.md) — 관련성 기반 순위 산정 알고리즘과 사용법

### 고급 주제 {#advanced-topics}

- [사용자 정의 분석기](./custom-analyzer.md) — 특정 도메인에 맞는 토크나이저와 필터 구성
- [벡터 검색](../vector-index/overview.md) — 임베딩 벡터를 활용한 의미적 유사도 검색
