---
{
    "title": "ANN 인덱스 관리",
    "language": "ko",
    "description": "Apache Doris의 ANN 벡터 인덱스를 생성하고 구축하고 조회하고 삭제하는 SQL 구문과 HNSW, IVF, 양자화 파라미터를 설명하는 가이드입니다.",
    "keywords": [
        "ANN 인덱스",
        "벡터 인덱스 관리",
        "HNSW",
        "IVF",
        "벡터 유사도 검색",
        "Doris 벡터 검색",
        "BUILD INDEX",
        "스칼라 양자화 SQ",
        "곱 양자화 PQ"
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

<!-- Knowledge type: Operation steps + Configuration parameters -->
<!-- Applicable scenarios: Vector retrieval table creation / Index operations / Performance tuning -->

# ANN 인덱스 관리 {#ann-index-management}

Apache Doris의 근사 최근접 이웃(ANN) 인덱스를 사용하면 고차원 벡터 열에서 벡터 유사도 검색을 효율적으로 수행할 수 있습니다. Doris 4.x부터는 일반 인덱스 작업 구문을 ANN 인덱스에도 사용할 수 있습니다. 이 문서에서는 ANN 인덱스 관련 SQL 구문과 파라미터를 설명합니다.

## 바로 가기 {#quick-navigation}

작업에 해당하는 섹션으로 이동할 수 있습니다.

| 작업 | 섹션 |
| --- | --- |
| 벡터 열에 처음으로 인덱스 생성 | [ANN 인덱스 생성](#create-an-ann-index) |
| 기존 데이터에서 오프라인으로 인덱스 구축 | [ANN 인덱스 구축](#build-an-ann-index) |
| 기존 인덱스 및 파라미터 설정 조회 | [ANN 인덱스 조회](#view-an-ann-index) |
| 더 이상 필요하지 않은 인덱스 삭제 | [ANN 인덱스 삭제](#drop-an-ann-index) |
| HNSW, IVF 또는 양자화기 등 구체적인 알고리즘 선택 | [인덱스 파라미터](#index-parameters) |

## 사전 조건 {#prerequisites}

ANN 인덱스를 생성하기 전에 다음 사항을 확인하세요.

-   벡터 열의 데이터 타입이 `ARRAY<FLOAT> NOT NULL`입니다.
-   적절한 측정 지표로 `l2_distance`(유클리드 거리) 또는 `inner_product`(내적)를 선택했습니다.
-   데이터 규모와 재현율 및 성능 요구 사항에 맞춰 인덱스 알고리즘(HNSW, IVF 또는 IVF On-Disk)을 선택했습니다.

## 빈 벡터와 세그먼트 인덱스 {#empty-vectors-and-segment-indexes}

4.2.1부터 BE 설정에서 빈 배열 쓰기를 허용하는 옵션을 활성화할 수 있습니다. 모든 BE에 동일한 설정을 적용하세요. 설정 방법은 [BE 설정](../../../admin-manual/config/be-config.md)을 참고하세요.

| BE 설정 | 타입 | 기본값 | 동적 변경 | 동작 |
| --- | --- | --- | --- | --- |
| `enable_ann_index_empty_array` | bool | `false` | 가능 | 4.2.1부터 지원됩니다. ANN 인덱스가 있는 열에 `[]`를 쓸 수 있습니다. 빈 배열은 데이터 행에 남지만 인덱스 항목은 생성되지 않습니다. |
| `ann_index_build_min_segment_rows` | int64 | `0` | 가능 | 세그먼트의 ANN 인덱스를 구축하는 데 필요한, 비어 있지 않은 벡터의 최소 개수입니다. 음이 아닌 값이어야 합니다. `0`이면 추가 임계값이 적용되지 않으며, 알고리즘 자체의 학습 요구 사항은 그대로 적용됩니다. |

비어 있지 않은 벡터의 차원은 `dim`과 일치해야 하며 `NULL` 원소를 포함할 수 없습니다. 열은 여전히 `ARRAY<FLOAT> NOT NULL`이어야 하며, 빈 배열을 허용하더라도 ANN 인덱스가 있는 열에 NULL을 허용할 수는 없습니다.

물리 인덱스를 저장할지는 세그먼트마다 독립적으로 결정합니다.

- 비어 있지 않은 벡터가 있다면, 그 개수가 `ann_index_build_min_segment_rows`와 알고리즘의 최소 학습 샘플 수 중 더 큰 값 이상이어야 합니다. 이 기준에 미달하면 해당 세그먼트의 인덱스 구축을 건너뜁니다. 빈 배열은 이 개수에 포함되지 않습니다.
- 4.2.1부터 데이터 행이 있고 배열이 모두 비어 있으면 학습 없이 빈 인덱스를 저장합니다. ANN 검색은 후보를 하나도 반환하지 않으며, 인덱스가 비어 있다는 이유만으로 대체 방식으로 전환하지 않습니다. ANN TopN에서는 `LIMIT + OFFSET`이 해당 세그먼트의 후보 행 수보다 작을 때만 이 동작이 적용됩니다.
- 데이터 행이 없으면 인덱스를 저장하지 않습니다.

구축을 건너뛰어도 스키마의 인덱스 정의와 데이터 행은 그대로 유지됩니다. `SHOW INDEX` / `SHOW CREATE TABLE`은 테이블 수준의 정의를 표시합니다. 이 출력만으로는 각 세그먼트에 물리 인덱스가 있는지 확인할 수 없습니다. 물리 ANN 인덱스를 읽으려 할 때 해당 인덱스가 없으면 그 세그먼트는 전수 탐색으로 전환합니다. 그 밖의 인덱스 읽기 오류를 모두 ‘인덱스 없음’으로 처리하지는 않습니다.

빈 배열을 허용하기 전에 모든 FE와 BE를 4.2.1 이상으로 업그레이드하세요. 빈 배열을 포함한 데이터를 쓴 뒤에는 컴팩션, 인덱스 재구축, Group Commit WAL 재생을 위해 설정을 활성화한 상태로 유지하세요. 희소 ANN 행 ID를 지원하지 않는 이전 버전으로의 다운그레이드는 지원되지 않습니다. 쿼리 동작과 NULL 정렬의 제약 사항은 [빈 벡터와 NULL 거리](./overview.md#empty-vectors-and-null-distances)를 참고하세요.

## ANN 인덱스 생성 {#create-an-ann-index}

Doris에서 ANN 인덱스를 생성하는 방식은 두 가지입니다. 데이터가 이미 적재되었는지에 따라 한 가지를 선택하세요.

| 방식 | 적용 상황 | 인덱스 구축 시점 |
| --- | --- | --- |
| 테이블을 생성할 때 인덱스 정의 | 테이블이 아직 없거나 데이터가 기록될 때마다 인덱스를 구축해야 하는 경우 | 데이터 적재 중 동기식으로 구축 |
| 인덱스를 별도로 생성하고 구축 | 데이터가 들어 있는 테이블에 나중에 인덱스를 추가해야 하는 경우 | `BUILD INDEX`를 통해 비동기식으로 구축 |

### 방식 1. 테이블을 생성할 때 인덱스 정의 {#method-1-define-the-index-when-creating-the-table}

`INDEX ... USING ANN` 구문으로 ANN 인덱스를 직접 선언합니다. 이 구문은 `CREATE TABLE` 문의 열 정의 뒤에 작성합니다. 인덱스는 데이터 적재 중에 동기식으로 구축됩니다.

```sql
CREATE TABLE [IF NOT EXISTS] <table_name> (
    <columns_definition>
    INDEX <index_name> (<vector_column>) USING ANN PROPERTIES (
        "<key>" = "<value>" [, ...]
    )
)
...
```

### 방식 2. 인덱스를 별도로 생성 {#method-2-create-the-index-separately}

기존 테이블에는 `CREATE INDEX` 또는 `ALTER TABLE ADD INDEX`로 ANN 인덱스를 추가한 뒤 [BUILD INDEX](#build-an-ann-index)로 기존 데이터에 대한 인덱스를 구축합니다.

```sql
CREATE INDEX [IF NOT EXISTS] <index_name>
             ON <table_name> (<column_name>)
             USING ANN
             PROPERTIES ("<key>" = "<value>" [, ...])
             [COMMENT '<index_comment>']

-- Or

ALTER TABLE <table_name> ADD INDEX <index_name>(<column_name>)
             USING ANN
             [PROPERTIES ("<key>" = "<value>" [, ...])]
             [COMMENT '<index_comment>']
```

## 인덱스 파라미터 {#index-parameters}

ANN 인덱스의 동작은 `PROPERTIES`의 속성으로 결정됩니다. 속성은 일반 속성, 인덱스 알고리즘별 속성, 양자화기별 속성의 세 범주로 나뉩니다.

### 일반 속성 {#general-attributes}

모든 ANN 인덱스에서 설정해야 하는 기본 속성은 다음과 같습니다.

| 속성 | 설명 | 기본값 |
| --- | --- | --- |
| `index_type` | ANN 인덱스 유형입니다. `ivf`, `ivf_on_disk`, `hnsw`를 지정할 수 있습니다. | - |
| `metric_type` | 측정 지표의 유형입니다. `l2_distance`(유클리드 거리), `inner_product`(내적)를 지정할 수 있습니다. | - |
| `dim` | 벡터 열의 차원입니다. | - |
| `quantizer` | 양자화기 유형입니다. `flat`, `sq4`, `sq8`, `pq`를 지정할 수 있습니다. | `flat` |

### 인덱스 알고리즘별 속성 {#index-algorithm-specific-attributes}

#### IVF / IVF On-Disk {#ivf--ivf-on-disk}

| 속성 | 설명 | 기본값 |
| --- | --- | --- |
| `ivf_cluster_rows` | `ivf`와 `ivf_on_disk`에서 각 세그먼트의 목록당 비어 있지 않은 벡터의 목표 개수입니다(1~65536). `nlist`와 함께 설정할 수 없습니다. | `384` (`nlist`를 생략한 경우) |
| `nlist` | 모든 세그먼트에 적용할 고정 목록 수입니다. 선택 사항이며 `ivf_cluster_rows`와 함께 설정할 수 없습니다. | 목록 수를 자동으로 정하는 경우 미설정 |

#### HNSW {#hnsw}

| 속성 | 설명 | 기본값 |
| --- | --- | --- |
| `max_degree` | 노드당 최대 연결 수로, 재현율과 쿼리 성능에 영향을 줍니다. | `32` |
| `ef_construction` | 인덱스를 구축할 때 사용하는 후보 큐의 크기입니다. 값이 클수록 그래프의 품질이 높아지고 구축 시간도 늘어납니다. | `40` |

### 양자화기별 속성 {#quantizer-specific-attributes}

`quantizer`를 사용하면 저장할 벡터를 압축할 수 있습니다. 양자화기별 동작은 다음과 같습니다.

| 양자화기 | 설명 | 추가 파라미터 |
| --- | --- | --- |
| `flat` | 양자화를 적용하지 않습니다. 벡터를 원래의 32비트 부동소수점 수 그대로 저장합니다. | 없음 |
| `sq4` | 스칼라 양자화입니다. 각 차원의 값을 4비트 정수로 저장해 32비트 부동소수점 수를 대체합니다. | 없음 |
| `sq8` | 스칼라 양자화입니다. 각 차원의 값을 8비트 정수로 저장해 32비트 부동소수점 수를 대체합니다. | 없음 |
| `pq` | 곱 양자화입니다. 벡터를 여러 하위 벡터로 나누고 각각을 양자화합니다. | `pq_m`과 `pq_nbits`가 필요합니다. |

#### 곱 양자화(PQ)의 추가 파라미터 {#extra-parameters-for-product-quantization-pq}

| 속성 | 설명 |
| --- | --- |
| `pq_m` | 하위 벡터의 개수입니다. 벡터 차원 `dim`은 `pq_m`으로 나누어떨어져야 합니다. |
| `pq_nbits` | 하위 벡터당 비트 수입니다. faiss에서는 일반적으로 `pq_nbits`가 24 이하여야 합니다. |

## 인덱스 생성 예제 {#index-creation-examples}

다음 SQL 예제는 자주 사용하는 조합을 보여 주며 템플릿으로 사용할 수 있습니다.

### 테이블을 생성할 때 HNSW 인덱스 선언 {#declare-an-hnsw-index-when-creating-the-table}

```sql
CREATE TABLE tbl_ann (
    id int NOT NULL,
    embedding array<float> NOT NULL,
    INDEX ann_index (embedding) USING ANN PROPERTIES(
        "index_type"="hnsw",
        "metric_type"="l2_distance",
        "dim"="128"
    )
) ENGINE=OLAP
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 1
PROPERTIES ("replication_num" = "1");
```

### IVF 인덱스 {#ivf-index}

```sql
CREATE INDEX ann_ivf_index ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024"
);
```

### HNSW 인덱스 {#hnsw-index}

```sql
CREATE INDEX ann_hnsw_index ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40"
);
```

### HNSW + SQ {#hnsw--sq}

```sql
CREATE INDEX ann_hnsw_sq ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40",
    "quantizer"="sq8"
);
```

### HNSW + PQ {#hnsw--pq}

```sql
CREATE INDEX ann_hnsw_pq ON tbl_hnsw (`embedding`) USING ANN PROPERTIES(
    "index_type"="hnsw",
    "metric_type"="l2_distance",
    "dim"="128",
    "max_degree"="32",
    "ef_construction"="40",
    "quantizer"="pq",
    "pq_m"="8",
    "pq_nbits"="8"
);
```

### IVF + SQ {#ivf--sq}

```sql
CREATE INDEX ann_ivf_sq ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024",
    "quantizer"="sq8"
);
```

### IVF + PQ {#ivf--pq}

```sql
CREATE INDEX ann_ivf_pq ON tbl_ivf (`embedding`) USING ANN PROPERTIES(
    "index_type"="ivf",
    "metric_type"="l2_distance",
    "dim"="128",
    "nlist"="1024",
    "quantizer"="pq",
    "pq_m"="8",
    "pq_nbits"="8"
);
```

## ANN 인덱스 구축 {#build-an-ann-index}

`CREATE INDEX` 또는 `ALTER TABLE ADD INDEX`로 별도로 생성한 인덱스는 `BUILD INDEX`를 사용해 기존 데이터에 대해 구축합니다. 이 작업은 **비동기식**으로 실행됩니다.

### 구축 시작 {#trigger-a-build}

```sql
BUILD INDEX <index_name> ON <table_name> [PARTITION (<partition_name> [, ...])]
```

### 구축 진행 상황 확인 {#monitor-build-progress}

`SHOW BUILD INDEX`를 사용해 인덱스 구축 작업의 진행 상황과 상태를 확인할 수 있습니다.

```sql
-- View the progress of all BUILD INDEX tasks (a database can be specified)
SHOW BUILD INDEX [FROM db_name];

-- View the progress of BUILD INDEX tasks for a specific table
SHOW BUILD INDEX WHERE TableName = "<table_name>";
```

출력에는 `JobId`, `TableName`, `State`(예를 들어 `FINISHED` 또는 `RUNNING`), `Progress` 등의 열이 포함됩니다. 다음은 출력 예시입니다.

```sql
mysql> show build index where TableName = "sift_1M";
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| JobId         | TableName | PartitionName | AlterInvertedIndexes                                                                                                                                | CreateTime              | FinishTime              | TransactionId | State    | Msg  | Progress |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
| 1764579876673 | sift_1M   | sift_1M       | [ADD INDEX idx_test_ann (`embedding`) USING ANN PROPERTIES("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024")],  | 2025-12-01 17:59:54.277 | 2025-12-01 17:59:56.987 | 82            | FINISHED |      | NULL     |
+---------------+-----------+---------------+-----------------------------------------------------------------------------------------------------------------------------------------------------+-------------------------+-------------------------+---------------+----------+------+----------+
1 row in set (0.00 sec)
```

### 구축 취소 {#cancel-a-build}

진행 중인 인덱스 구축 작업을 취소하려면 다음 구문을 사용합니다.

```sql
CANCEL BUILD INDEX ON <table_name> [(<job_id> [, ...])]
```

## ANN 인덱스 조회 {#view-an-ann-index}

`SHOW INDEX` 또는 `SHOW CREATE TABLE`을 사용해 인덱스 정보를 조회할 수 있습니다.

```sql
SHOW INDEX[ES] FROM [<db_name>.]<table_name> [FROM <db_name>]

-- Or

SHOW CREATE TABLE [<db_name>.]<table_name>
```

`SHOW INDEX`의 출력에는 `Table`, `Key_name`, `Index_type`(ANN 인덱스의 경우 `ANN`으로 표시), `Properties`(전체 인덱스 설정 포함) 등의 열이 포함됩니다. 다음은 출력 예시입니다.

```sql
mysql> SHOW INDEX FROM sift_1M;
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
| Table   | Non_unique | Key_name     | Seq_in_index | Column_name | Collation | Cardinality | Sub_part | Packed | Null | Index_type | Comment | Properties                                                                             |
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
| sift_1M |            | idx_test_ann |              | embedding   |           |             |          |        |      | ANN        |         | ("dim" = "128", "index_type" = "ivf", "metric_type" = "l2_distance", "nlist" = "1024") |
+---------+------------+--------------+--------------+-------------+-----------+-------------+----------+--------+------+------------+---------+----------------------------------------------------------------------------------------+
1 row in set (0.01 sec)
```

## ANN 인덱스 삭제 {#drop-an-ann-index}

기존 ANN 인덱스를 삭제하려면 `DROP INDEX` 또는 `ALTER TABLE DROP INDEX`를 사용합니다.

```sql
DROP INDEX [IF EXISTS] <index_name> ON [<db_name>.]<table_name>

-- Or

ALTER TABLE [<db_name>.]<table_name> DROP INDEX <index_name>
```
