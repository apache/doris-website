---
{
    "title": "IVF",
    "language": "ko",
    "description": "Apache Doris에서 IVF 인덱스로 대규모 벡터 검색을 가속하는 방법을 설명합니다. IVF의 원리, 매개변수 튜닝, 재현율 최적화, 성능 벤치마크를 다룹니다.",
    "keywords": [
        "IVF",
        "역파일 인덱스",
        "벡터 인덱스",
        "ANN 인덱스",
        "근사 최근접 이웃 검색",
        "Apache Doris 벡터 검색",
        "nlist",
        "nprobe",
        "재현율 최적화",
        "벡터 데이터베이스"
    ]
}
---

<!--
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at
  http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
-->

# IVF: Apache Doris에서 IVF 인덱스로 벡터 검색 가속하기 {#ivf-accelerating-vector-search-in-apache-doris-with-ivf-indexes}

<!-- Knowledge type: Feature concept + Operation steps + Configuration parameters -->
<!-- Applicable scenarios: Vector index selection / Index building / Recall and performance tuning -->

**한 문장으로 보는 IVF**

IVF(Inverted File Index)는 클러스터링으로 벡터 공간을 분할해 검색 범위를 좁히는 근사 최근접 이웃(ANN) 인덱스입니다. Apache Doris 4.x부터 기본 지원됩니다.

이 문서에서는 다음 질문에 답합니다.

- IVF 인덱스란 무엇이며, 어떻게 벡터 검색을 가속하나요?
- Apache Doris에서 IVF 인덱스를 어떻게 생성하고 구축하고 삭제하나요?
- 재현율과 성능의 균형을 맞추려면 `ivf_cluster_rows`, `nlist`, 탐색 설정을 어떻게 선택해야 하나요?
- 재현율에 영향을 주는 요인은 무엇이며, 성능 저하를 어떻게 방지할 수 있나요?

## 빠른 탐색 {#quick-navigation}

| 목표 | 바로 가기 |
| --- | --- |
| IVF의 기본 원리 이해 | [IVF 인덱스란](#what-is-the-ivf-index) |
| IVF 인덱스 생성 및 사용 | [Apache Doris에서 IVF 사용하기](#using-ivf-in-apache-doris) |
| 재현율 튜닝 | [재현율 최적화](#recall-optimization) |
| 쿼리 성능 문제 해결 | [쿼리 성능](#query-performance) |
| 성능 벤치마크 재현 | [벤치마크](#benchmark) |
| 자주 묻는 질문 | [자주 묻는 질문](#faq) |

---

## IVF 인덱스란 {#what-is-the-ivf-index}

<!-- Knowledge type: Concept explanation -->

### 역색인에서 벡터 역색인으로 {#from-inverted-indexes-to-vector-inverted-indexes}

IVF(Inverted File)라는 용어는 정보 검색 분야에서 유래했습니다. 텍스트 검색을 예로 들어 보겠습니다.

- **정방향 인덱스**는 문서별로 단어 목록을 관리합니다. 쿼리를 실행할 때는 모든 문서를 스캔해야 합니다.

    | 문서 | 단어 |
    | --- | --- |
    | 문서 1 | the, cow, says, moo |
    | 문서 2 | the, cat, and, the, hat |
    | 문서 3 | the, dish, ran, away, with, the, spoon |

- **역색인**은 단어별로 해당 단어가 들어 있는 문서 목록을 관리합니다. 쿼리를 실행할 때는 관련 목록만 스캔하면 됩니다.

    | 단어 | 문서 |
    | --- | --- |
    | the | 문서 1, 문서 3, 문서 4, 문서 5, 문서 7 |
    | cow | 문서 2, 문서 3, 문서 4 |
    | says | 문서 5 |
    | moo | 문서 7 |

오늘날 텍스트는 주로 벡터 임베딩으로 표현됩니다. IVF는 역색인의 원리를 벡터에 적용합니다. 클러스터의 중심점이 사전의 항목 역할을 하며, 각 중심점에는 해당 클러스터에 속한 벡터 목록이 연결됩니다. 쿼리를 실행할 때는 선택된 소수의 클러스터만 살펴보면 됩니다.

### IVF가 벡터 검색을 가속하는 원리 {#why-ivf-accelerates-vector-search}

데이터셋이 수백만 또는 수십억 개의 벡터로 늘어나면 정확한 kNN 검색의 계산 비용을 감당하기 어려워집니다. 쿼리 벡터와 데이터베이스의 모든 벡터 사이의 거리를 계산하는 작업이 대규모 행렬 곱셈에 해당하기 때문입니다.

근사 최근접 이웃(ANN) 검색은 정확도를 조금 희생하는 대신 검색 속도를 열 배가량 높입니다. IVF는 업계에서 가장 널리 쓰이는 효과적인 ANN 방법 중 하나이며, 핵심 원리는 **분할 정복**입니다.

1. 전체 벡터 데이터셋을 여러 클러스터로 분할하고 각 클러스터를 **중심점**으로 표현합니다.
2. 쿼리 시에는 중심점이 쿼리 벡터에 가장 가까운 클러스터를 몇 개 고릅니다. 선택한 클러스터 안에서만 검색하고 나머지 데이터는 건너뜁니다.

![IVF 검색](/images/vector-search/dataset-points-query-clusters.png)

---

## Apache Doris에서 IVF 사용하기 {#using-ivf-in-apache-doris}

<!-- Knowledge type: Operation steps -->
<!-- Applicable scenarios: Table creation / Index building / Index management -->

Apache Doris는 4.x 버전부터 IVF 기반 ANN 인덱스를 지원합니다. 인덱스 유형은 `ANN`으로 고정되며, `index_type=ivf`를 지정해 IVF 알고리즘을 선택합니다.

### 인덱스 구축 방식 {#index-building-approaches}

ANN 인덱스를 생성하는 방법은 두 가지이며, 각 방식이 적합한 상황은 다음과 같습니다.

| 방식 | 구축 시점 | 장점 | 단점 | 적합한 상황 |
| --- | --- | --- | --- | --- |
| 테이블 생성 시 인덱스 정의 | 데이터 적재 중 동기적으로 구축 | 데이터가 기록되는 즉시 쿼리 가속 가능 | 쓰기 속도가 저하되고, Compaction으로 인덱스가 재구축되면 리소스가 낭비될 수 있음 | 인덱스 매개변수가 확정된 운영 환경 |
| `CREATE INDEX` + `BUILD INDEX` | 데이터 적재 후 비동기적으로 구축 | 데이터 적재에 영향을 주지 않으며 매개변수 튜닝이 쉬움 | 구축 중에는 쿼리를 가속할 수 없음 | 매개변수 튜닝 단계, 초대형 테이블 초기화 |

### 방식 1. 테이블 생성 시 인덱스 정의 {#approach-1-define-the-index-at-table-creation}

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT "",
  INDEX ann_index (embedding) USING ANN PROPERTIES(
      "index_type"="ivf",
      "metric_type"="l2_distance",
      "dim"="128"
  )
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);

INSERT INTO sift_1M
SELECT *
FROM S3(
  "uri" = "https://selectdb-customers-tools-bj.oss-cn-beijing.aliyuncs.com/sift_database.tsv",
  "format" = "csv");
```

### 방식 2. CREATE INDEX + BUILD INDEX {#approach-2-create-index--build-index}

**1단계.** 인덱스 없이 테이블을 생성하고 데이터를 적재합니다.

```sql
CREATE TABLE sift_1M (
  id int NOT NULL,
  embedding array<float>  NOT NULL  COMMENT ""
) ENGINE=OLAP
DUPLICATE KEY(id) COMMENT "OLAP"
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1"
);

INSERT INTO sift_1M
SELECT *
FROM S3(
  "uri" = "https://selectdb-customers-tools-bj.oss-cn-beijing.aliyuncs.com/sift_database.tsv",
  "format" = "csv");
```

**2단계.** `CREATE INDEX`를 실행해 인덱스 정의를 추가합니다. 이 단계에서는 인덱스 메타데이터만 등록합니다. 기존 데이터에 대한 인덱스는 다음 단계에서 구축합니다.

```sql
CREATE INDEX idx_test_ann ON sift_1M (`embedding`) USING ANN PROPERTIES (
  "index_type"="ivf",
  "metric_type"="l2_distance",
  "dim"="128",
  "nlist"="1024"
);

SHOW DATA ALL FROM sift_1M;
```

예상 출력에서 `LocalIndexSize`는 여전히 0입니다.

```text
+-----------+-----------+--------------+----------+----------------+---------------+----------------+-----------------+----------------+-----------------+
| TableName | IndexName | ReplicaCount | RowCount | LocalTotalSize | LocalDataSize | LocalIndexSize | RemoteTotalSize | RemoteDataSize | RemoteIndexSize |
+-----------+-----------+--------------+----------+----------------+---------------+----------------+-----------------+----------------+-----------------+
| sift_1M   | sift_1M   | 10           | 1000000  | 170.093 MB     | 170.093 MB    | 0.000          | 0.000           | 0.000          | 0.000           |
|           | Total     | 10           |          | 170.093 MB     | 170.093 MB    | 0.000          | 0.000           | 0.000          | 0.000           |
+-----------+-----------+--------------+----------+----------------+---------------+----------------+-----------------+----------------+-----------------+
```

**3단계.** `BUILD INDEX`를 실행해 기존 데이터에 대한 인덱스를 구축합니다. 이 작업은 비동기적으로 실행됩니다.

```sql
BUILD INDEX idx_test_ann ON sift_1M;
```

**4단계.** `SHOW BUILD INDEX`로 작업 상태를 확인합니다.

```sql
SHOW BUILD INDEX WHERE TableName = "sift_1M";
```

작업이 완료되면 데이터 크기를 다시 확인합니다. 이제 `LocalIndexSize`에 구축된 인덱스의 크기가 표시됩니다.

```text
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| JobId         | TableName | PartitionName | AlterInvertedIndexes                                                                                                                                | CreateTime              | FinishTime              | TransactionId | State    | Msg  | Progress |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| 1764392359610 | sift_1M   | sift_1M       | [ADD INDEX idx_test_ann (`embedding`) USING ANN PROPERTIES("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024")],  | 2025-12-01 14:18:22.360 | 2025-12-01 14:18:27.885 | 5036          | FINISHED |      | NULL     |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+

mysql> SHOW DATA ALL FROM sift_1M;
+-----------+-----------+--------------+----------+----------------+---------------+----------------+-----------------+----------------+-----------------+
| TableName | IndexName | ReplicaCount | RowCount | LocalTotalSize | LocalDataSize | LocalIndexSize | RemoteTotalSize | RemoteDataSize | RemoteIndexSize |
+-----------+-----------+--------------+----------+----------------+---------------+----------------+-----------------+----------------+-----------------+
| sift_1M   | sift_1M   | 10           | 1000000  | 671.084 MB     | 170.093 MB    | 500.991 MB     | 0.000           | 0.000          | 0.000           |
|           | Total     | 10           |          | 671.084 MB     | 170.093 MB    | 500.991 MB     | 0.000           | 0.000          | 0.000           |
+-----------+-----------+--------------+----------+----------------+---------------+----------------+-----------------+----------------+-----------------+
```

### 인덱스 삭제 {#dropping-the-index}

매개변수를 튜닝할 때는 목표 재현율을 확보하기 위해 여러 매개변수 조합을 테스트해야 하는 경우가 많습니다. `DROP INDEX`로 기존 인덱스를 삭제하면서 인덱스를 유연하게 관리할 수 있습니다.

```sql
ALTER TABLE sift_1M DROP INDEX idx_test_ann;
```

### 벡터 쿼리 실행 {#running-vector-queries}

ANN 인덱스는 **TopN 검색**과 **범위 검색**을 모두 가속합니다.

**운영 환경 권장 사항**

고차원 벡터를 문자열로 표현하면 SQL 파싱에 추가 비용이 발생합니다. 동시 요청이 많은 환경에서는 원시 SQL을 직접 실행하는 대신 다음 두 가지 최적화 방법을 권장합니다.

1. 준비된 SQL 문(Prepared Statement)을 사용해 SQL을 미리 파싱합니다.
2. Doris의 공식 벡터 검색용 [Python 라이브러리](https://github.com/uchenily/doris_vector_search)를 사용합니다. 이 라이브러리는 Prepared Statement 호출을 캡슐화하고 쿼리 결과를 pandas DataFrame으로 바로 변환하므로 AI 애플리케이션 개발에 편리합니다.

예제 코드

```python
from doris_vector_search import DorisVectorClient, AuthOptions

auth = AuthOptions(
    host="127.0.0.1",
    query_port=9030,
    user="root",
    password="",
)

client = DorisVectorClient(database="test", auth_options=auth)

tbl = client.open_table("sift_1M")

query = [0.1] * 128  # Example 128-dimensional vector

# SELECT id FROM sift_1M ORDER BY l2_distance_approximate(embedding, query) LIMIT 10;
result = tbl.search(query, metric_type="l2_distance").limit(10).select(["id"]).to_pandas()

print(result)
```

예상 출력

```text
       id
0  123911
1  926855
2  123739
3   73311
4  124493
5  153178
6  126138
7  123740
8  125741
9  124048
```

---

## 재현율 최적화 {#recall-optimization}

<!-- Knowledge type: Performance tuning -->
<!-- Applicable scenarios: Index parameter tuning / Recall troubleshooting -->

벡터 검색의 핵심 지표는 재현율입니다. **성능 수치는 재현율이 허용 가능한 수준일 때만 의미가 있습니다.** 재현율에 영향을 주는 주요 요인은 다음과 같습니다.

1. IVF 인덱스 매개변수(`nlist`)와 쿼리 매개변수(`nprobe`)
2. 인덱스의 벡터 양자화
3. Segment의 크기와 개수

이 절에서는 1번과 3번 항목을 다룹니다. 벡터 양자화는 다른 문서에서 설명합니다.

### 인덱스 및 쿼리 매개변수 {#index-and-query-parameters}

IVF는 인덱스를 구축할 때와 쿼리를 실행할 때 각각 다른 매개변수를 사용합니다.

**인덱스 구축 단계**

1. **클러스터링**에서는 k-means와 같은 클러스터링 알고리즘으로 벡터를 `nlist`개의 클러스터로 분할한 다음, 각 클러스터의 중심점을 계산해 저장합니다.
2. **벡터 할당**에서는 각 벡터를 중심점이 가장 가까운 클러스터에 할당하고 해당 역색인 목록에 추가합니다.

**쿼리 단계**

1. **클러스터 선택**에서는 쿼리 벡터에서 `nlist`개의 모든 중심점까지 거리를 계산하고 가장 가까운 `nprobe`개의 클러스터를 선택합니다.
2. **클러스터 내부 전수 검색**에서는 선택한 `nprobe`개의 클러스터 안에서 벡터를 하나씩 비교해 최근접 이웃을 찾습니다.

| 매개변수 | 용도 | 영향 | Doris 기본값 |
| --- | --- | --- | --- |
| `ivf_cluster_rows` | 각 Segment의 역색인 목록 하나에 포함할 비어 있지 않은 벡터의 목표 수 | Doris는 `max(1, round(nonempty_vectors / ivf_cluster_rows))`로 목록 수를 산정합니다. 목록 수의 상한은 BE 설정 `ann_index_ivf_max_nlist`로 정합니다. 유효 범위는 1~65536이며 `nlist`와 함께 설정할 수 없습니다. | `nlist`를 생략하면 384 |
| `nlist` | 모든 Segment에 적용할 고정 목록 수 | `ivf_cluster_rows` 대신 선택할 수 있습니다. 고정값은 크기가 서로 다른 Segment에 적합하지 않을 수 있습니다. | 목록 수를 자동으로 조정할 때는 설정하지 않음 |
| `ivf_nprobe` | 탐색할 목록의 절대 개수 | 양수로 설정하면 `ivf_nprobe_ratio`보다 우선합니다. `-1`로 설정하면 비율에 따라 탐색합니다. | `-1` |
| `ivf_nprobe_ratio` | `ivf_nprobe = -1`일 때 각 Segment에서 탐색할 목록의 비율 | Doris는 `max(1, ceil(ratio * actual_segment_nlist))`개의 목록을 탐색합니다. 유효 범위는 0~1이며 비율이 0이어도 목록을 하나 탐색합니다. | `0.05` |

예를 들어 비어 있지 않은 벡터가 100,000개인 Segment에 기본값 `ivf_cluster_rows=384`를 적용하면 목록이 약 260개 생성됩니다. 기본 탐색 비율인 5%를 적용하면 그중 13개를 탐색합니다. `ann_index_ivf_max_nlist`의 기본값은 65536이며 BE에서 변경할 수 있습니다. 이 상한은 `ivf_cluster_rows`에서 산정한 목록 수에만 적용되므로 명시적으로 설정한 `nlist`는 그대로 사용됩니다.

탐색할 목록 수를 고정하려면 `SET ivf_nprobe = 64;`를 실행합니다. 비율에 따른 탐색으로 되돌리려면 `SET ivf_nprobe = -1;`을 실행하고, 필요하면 `SET ivf_nprobe_ratio = 0.1;`로 비율을 조정합니다. 더 많은 목록을 탐색하면 재현율이 높아질 수 있지만 지연 시간도 늘어납니다. 실제 데이터로 재현율과 지연 시간을 확인하세요.

**SIFT_1M 데이터셋에서 `nlist`와 `ivf_nprobe`를 명시적으로 고정했을 때의 측정 결과**

표에 나온 매개변수 값은 벤치마크용으로 별도로 지정한 값입니다.

| nlist | nprobe | recall@100 |
| --- | --- | --- |
| 1024 | 64 | 0.9542 |
| 1024 | 32 | 0.9034 |
| 1024 | 16 | 0.8299 |
| 1024 | 8 | 0.7337 |
| 512 | 32 | 0.9384 |
| 512 | 16 | 0.8763 |
| 512 | 8 | 0.7869 |

### 실무에서의 하이퍼파라미터 선택 {#hyperparameter-selection-in-practice}

최적의 매개변수를 미리 정확히 알 수는 없지만, 다음 절차로 적합한 조합을 찾을 수 있습니다.

1. 벡터 컬럼이 2~3개인 임시 테이블 `table_multi_index`를 인덱스 없이 생성합니다.
2. Stream Load 또는 다른 방법으로 이 테이블에 데이터를 적재합니다.
3. 각 벡터 컬럼에서 서로 다른 매개변수를 사용해 `CREATE INDEX`와 `BUILD INDEX`를 실행합니다.
4. 각 컬럼의 재현율을 비교해 가장 적합한 매개변수 조합을 선택합니다.

예제

```sql
ALTER TABLE tbl DROP INDEX idx_embedding;
CREATE INDEX idx_embedding ON tbl (`embedding`) USING ANN PROPERTIES (
  "index_type"="ivf",
  "metric_type"="inner_product",
  "dim"="768",
  "nlist"="1024"
);
BUILD INDEX idx_embedding ON tbl;
```

### 인덱스가 처리하는 행 수 {#number-of-rows-covered-by-the-index}

Doris 내부 테이블의 데이터는 다음과 같은 계층으로 구성됩니다.

- **테이블 → Tablet**. 테이블의 데이터는 버킷 키에 따라 N개의 **Tablet**에 균등하게 분산됩니다. Tablet은 데이터 마이그레이션과 리밸런싱의 기본 단위입니다.
- **Tablet → Rowset**. 데이터를 적재하거나 Compaction을 수행할 때마다 새 **Rowset**이 추가됩니다. Rowset은 버전 관리 단위입니다.
- **Rowset → Segment**. 실제 데이터는 **Segment** 파일에 저장됩니다.

역색인과 마찬가지로 벡터 인덱스도 Segment 단위로 동작합니다. Segment 크기는 BE 설정 항목 `write_buffer_size`와 `vertical_compaction_max_segment_size`로 제어합니다. 데이터 적재 또는 Compaction 중에 memtable이 일정 크기에 도달하면 Segment 파일로 플러시되고, 해당 Segment의 벡터 인덱스가 구축됩니다. 인덱스를 설정한 컬럼이 여러 개이면 컬럼별로 인덱스가 생성됩니다.

`nlist`를 명시적으로 고정하면 탐색 목록 수가 같더라도 Segment가 커질수록 재현율이 낮아질 수 있습니다. 기본 설정인 `ivf_cluster_rows`는 Compaction으로 다시 만들어진 Segment를 포함해 각 Segment에 맞는 목록 수를 산정합니다. 비율에 따른 탐색은 해당 Segment의 실제 목록 수를 기준으로 탐색할 목록 수를 정합니다. 재현율은 데이터 분포, 학습 품질, 선택한 탐색 비율의 영향도 받습니다.

> 팁. `SHOW TABLETS FROM <table>`을 실행해 테이블의 Compaction 상태를 확인할 수 있습니다. 해당 URL을 열면 Segment 개수가 표시됩니다.

### Compaction이 재현율에 미치는 영향 {#effect-of-compaction-on-recall}

Compaction은 여러 작은 Segment를 더 큰 Segment로 병합합니다. 작은 Segment에 맞춰 고정한 `nlist`와 탐색 목록 수는 병합 후 다시 튜닝해야 할 수 있습니다. 목록 수를 자동으로 조정하고 비율에 따라 탐색하면 새로 만들어진 Segment의 크기에 맞게 두 값이 조정됩니다.

**권장 사항**

`BUILD INDEX`를 실행하기 전에 FULL COMPACTION을 수행합니다. 완전히 병합된 Segment에 인덱스를 구축하면 다음 두 가지 이점이 있습니다.

- 재현율을 안정적으로 유지할 수 있습니다.
- 인덱스 구축으로 인한 쓰기 증폭이 줄어듭니다.

---

## 쿼리 성능 {#query-performance}

<!-- Knowledge type: Performance tuning -->
<!-- Applicable scenarios: Online query performance optimization / Memory capacity planning -->

### 인덱스 파일의 콜드 로딩 {#cold-loading-of-index-files}

Doris의 ANN 인덱스는 Meta의 오픈 소스 [faiss](https://github.com/facebookresearch/faiss)를 기반으로 구현되었습니다. **IVF 인덱스 전체를 메모리에 로드해야 쿼리를 가속할 수 있습니다.**

동시 쿼리가 몰리기 전에 콜드 쿼리를 실행해 관련 Segment 인덱스 파일을 모두 메모리에 로드하는 것이 좋습니다. 미리 로드하지 않으면 첫 쿼리의 성능이 크게 저하됩니다.

### 메모리 사용량과 성능 {#memory-footprint-and-performance}

> **양자화 압축을 적용하지 않은 IVF 인덱스는 인덱싱 대상 벡터가 차지하는 메모리의 약 1.02배를 사용합니다.**

예를 들어 128차원 벡터가 1M행인 데이터셋의 IVF FLAT 인덱스는 다음과 같은 메모리를 사용합니다.

```text
128 * 4 * 1,000,000 * 1.02 ≈ 500 MB
```

참고 값

| 차원 | 행 수 | 예상 메모리 사용량 |
| --- | --- | --- |
| 128 | 1M | 500 MB |
| 768 | 1M | 2.9 GB |

쿼리 성능을 보장하려면 BE에 전체 인덱스를 담을 수 있는 메모리가 필요합니다. 메모리가 부족하면 인덱스 파일에 대한 I/O가 자주 발생해 쿼리 성능이 크게 저하됩니다.

---

## 벤치마크 {#benchmark}

<!-- Knowledge type: Performance benchmark -->
<!-- Applicable scenarios: Performance reproduction / Selection evaluation -->

**배포 권장 사항**

벤치마크 환경은 운영 환경과 유사하게 구성합니다. FE와 BE를 분리해 배포하고 클라이언트는 별도의 머신에서 실행합니다.

테스트 프레임워크는 [VectorDBBench](https://github.com/zilliztech/VectorDBBench)입니다.

### Performance768D1M {#performance768d1m}

벤치마크 명령

```bash
# load
NUM_PER_BATCH=1000000 python3 -m vectordbbench doris --host 127.0.0.1 --port 9030 --case-type Performance768D1M --db-name Performance768D1M --stream-load-rows-per-batch 500000 --index-prop index_type=ivf,nlist=1024 --skip-search-serial --skip-search-concurrent

# search
NUM_PER_BATCH=1000000 python3 -m vectordbbench doris --host 127.0.0.1 --port 9030 --case-type Performance768D1M --db-name Performance768D1M --search-concurrent --search-serial --num-concurrency 10,40,80 --stream-load-rows-per-batch 500000 --index-prop index_type=ivf,nlist=1024 --session-var ivf_nprobe=64 --skip-load --skip-drop-old
```

---

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. IVF와 HNSW 중 무엇을 선택해야 하나요?**
IVF는 메모리가 충분하고 인덱스 구축 비용과 쿼리 지연 시간의 균형을 맞춰야 하는 대규모 환경에 적합합니다. HNSW는 쿼리 지연 시간이 짧지만 메모리를 더 많이 사용합니다. 자세한 내용은 [HNSW 문서](./hnsw.md)를 참조하세요.

**Q2. `BUILD INDEX` 이후에도 재현율이 낮은 이유는 무엇인가요?**
탐색하는 목록이 너무 적거나, 명시적으로 고정한 `nlist`가 Segment 크기에 맞지 않거나, BUILD 전에 FULL COMPACTION을 수행하지 않은 경우가 대표적입니다. [재현율 최적화](#recall-optimization)를 참조하세요.

**Q3. 동시 쿼리가 몰리기 전에 왜 콜드 쿼리를 실행하나요?**
IVF 인덱스 전체를 메모리에 로드해야 쿼리를 가속할 수 있습니다. 콜드 쿼리는 디스크에 있는 인덱스를 메모리에 로드해 캐시를 예열하고, 첫 온라인 쿼리의 성능 저하를 방지합니다.

**Q4. 기본 목록 수와 탐색 목록 수는 어떻게 정해지나요?**
Doris의 기본 설정은 `ivf_cluster_rows=384`이며, `nlist`를 생략하면 이 설정이 적용됩니다. 각 Segment는 자체 목록 수를 계산합니다. `ivf_nprobe=-1`과 `ivf_nprobe_ratio=0.05`를 사용하면 목록의 5%를 탐색합니다. 탐색 목록 수는 올림하며 최소 하나는 탐색합니다. 목록 수를 고정하려면 `nlist`를 명시적으로 지정하고, 탐색 목록 수를 고정하려면 `ivf_nprobe`를 양수로 설정합니다. [실무에서의 하이퍼파라미터 선택](#hyperparameter-selection-in-practice)에 따라 재현율과 지연 시간을 조정하세요.

**Q5. `DROP INDEX`를 실행하면 메모리가 즉시 해제되나요?**
`DROP INDEX`는 인덱스 정의를 제거하며, 인덱스 파일은 이후에 정리됩니다. 매개변수를 튜닝할 때는 `CREATE INDEX` 및 `BUILD INDEX`와 함께 사용하세요.

---

## 문제 해결 {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->

| 증상 | 가능한 원인 | 해결 방법 |
| --- | --- | --- |
| 재현율이 예상보다 크게 낮음 | 탐색하는 목록이 너무 적음 / 고정된 `nlist`가 Segment 크기에 맞지 않음 / FULL COMPACTION을 실행하지 않음 | `ivf_nprobe_ratio`를 높이거나 `ivf_nprobe`를 양수로 설정합니다. BUILD 전에 FULL COMPACTION을 실행합니다. 목록 수를 자동으로 조정하는 방식도 고려합니다. |
| 첫 쿼리의 지연 시간이 매우 길고 이후 쿼리는 정상임 | 인덱스가 아직 메모리에 로드되지 않음(콜드 로딩) | 동시 쿼리가 몰리기 전에 콜드 쿼리를 실행해 캐시를 예열합니다. |
| BE 메모리가 부족하고 쿼리 성능이 저하됨 | 전체 인덱스를 메모리에 유지할 수 없어 I/O가 자주 발생함 | BE 메모리를 늘립니다. 메모리 사용량을 줄이려면 양자화 압축도 고려합니다. |
| `BUILD INDEX`가 오랫동안 완료되지 않음 | 작업이 비동기적으로 실행되며 데이터 양이 많음 | `SHOW BUILD INDEX WHERE TableName = "<tbl>"`로 진행 상황을 확인합니다. |
| 데이터 적재 속도가 느려짐 | 테이블 생성 시 정의한 인덱스를 데이터 적재 중에 동기적으로 구축함 | `CREATE INDEX` + `BUILD INDEX` 방식으로 전환해 인덱스를 비동기적으로 구축합니다. |
