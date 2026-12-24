---
title: Leading Hint로 조인 순서 제어하기
language: ko
description: Doris에서 Leading Hint로 여러 테이블의 조인 순서를 수동으로 지정해 복잡한 쿼리의 성능 튜닝 문제를 해결하는 방법입니다.
keywords:
    - Doris Leading Hint
    - 조인 순서 제어
    - Ordered Hint
    - 왼쪽 깊은 트리, 오른쪽 깊은 트리, Bushy 트리
    - 조인 순서 재배치 튜닝
    - SyntaxError UnUsed
---

<!-- Knowledge type: Feature description / Operation steps -->
<!-- Applicable scenario: Complex query performance tuning / Manual intervention in Join order -->

## 한 문장 정의 {#one-sentence-definition}

Leading Hint는 여러 테이블의 조인 순서를 수동으로 지정하는 Doris의 쿼리 힌트입니다. `/*+ LEADING(...) */` 주석을 `SELECT` 키워드 뒤에 추가하면 옵티마이저가 지정된 순서대로 조인 실행 계획을 생성하므로 복잡한 쿼리의 성능을 개선할 수 있습니다.

## 적용 사례 한눈에 보기 {#quick-look-at-applicable-scenarios}

<!-- Knowledge type: Scenario guide -->
<!-- Applicable scenario: Choosing the appropriate Hint type -->

다음과 같은 경우 Leading Hint 또는 Ordered Hint 사용을 고려하세요.

- 옵티마이저가 자동으로 선택한 조인 순서가 적절하지 않아 수동으로 조정해야 하는 경우
- 여러 테이블을 조인하는 복잡한 쿼리에서 왼쪽 깊은 트리, 오른쪽 깊은 트리, Bushy 트리 또는 지그재그 트리 형태를 명시적으로 지정하려는 경우
- 뷰나 서브쿼리가 별칭으로 조인 순서 재배치에 참여하며, 해당 서브트리 전체의 위치를 지정해야 하는 경우
- SQL 텍스트에 테이블을 작성한 순서대로 조인하도록 강제하려는 경우(Ordered Hint 사용)

## 사용 전 확인 사항 {#pre-use-checklist}

<!-- Knowledge type: Operation checklist -->

힌트를 작성하기 전에 다음 사항을 확인하세요.

- [ ] SQL에서 조인에 참여하는 테이블이 두 개 이상 있습니다.
- [ ] 힌트에 사용한 테이블 이름이나 별칭이 `FROM` 절의 이름이나 별칭과 일치합니다.
- [ ] `EXPLAIN SHAPE PLAN`으로 원래 실행 계획과 목표 실행 계획을 비교했습니다.
- [ ] 목표 조인 순서가 원래 SQL과 의미상 동등한지 검토했습니다. 특히 외부 조인, 세미 조인, 안티 조인에서 확인하세요.

## 바로가기 {#quick-navigation}

- [일반 Leading Hint](#regular-leading-hint) 기본 구문, 적용 상태, 대표적인 사용법
- [대표 사용 예제](#typical-scenario-examples) 기본 사용법, 왼쪽 깊은 트리, 오른쪽 깊은 트리, Bushy 트리, 지그재그 트리, 내부 조인 이외의 조인, 뷰
- [Ordered Hint](#ordered-hint) 조인 순서를 SQL에 작성된 순서로 고정하는 특수한 경우
- [자주 묻는 질문(FAQ)](#frequently-asked-questions-faq) 힌트가 적용되지 않는 경우, 다른 힌트와의 우선순위 등

## 일반 Leading Hint {#regular-leading-hint}

<!-- Knowledge type: Syntax description -->

### 구문 {#syntax}

Leading Hint로 옵티마이저가 테이블을 조인할 순서를 지정할 수 있습니다. Doris의 기본 구문은 다음과 같습니다.

```sql
SELECT /*+ LEADING(tablespec [tablespec]...) */ ...
```

구문을 작성할 때 다음 규칙을 따르세요.

- Leading Hint를 `/*+`와 `*/`로 감싸고 SQL 문의 `SELECT` 키워드 뒤에 배치합니다.
- `tablespec`은 테이블 이름 또는 별칭입니다. 테이블을 두 개 이상 지정해야 합니다.
- 여러 테이블은 공백 또는 `,`로 구분합니다.
- 중괄호 `{}`로 조인 트리의 형태를 명시적으로 지정할 수 있습니다.

다음은 최소 구성 예제입니다.

```sql
mysql> explain shape plan select /*+ leading(t2 t1) */ * from t1 join t2 on c1 = c2;
+------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                              |
+------------------------------------------------------------------------------+
| PhysicalResultSink                                                           |
| --PhysicalDistribute[DistributionSpecGather]                                 |
| ----PhysicalProject                                                          |
| ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| --------PhysicalOlapScan[t2]                                                 |
| --------PhysicalDistribute[DistributionSpecHash]                             |
| ----------PhysicalOlapScan[t1]                                               |
|                                                                              |
| Hint log:                                                                    |
| Used: leading(t2 t1)                                                         |
| UnUsed:                                                                      |
| SyntaxError:                                                                 |
+------------------------------------------------------------------------------+
```

### 힌트 적용 상태 {#hint-effective-states}

Leading Hint가 적용되지 않으면 일반 절차에 따라 실행 계획을 생성합니다. `EXPLAIN`에서 힌트 적용 여부를 확인할 수 있으며, 주요 상태는 세 가지입니다.

| 상태 | 설명 |
| --- | --- |
| `Used` | Leading Hint가 정상적으로 적용됩니다. |
| `UnUsed` | Leading Hint에서 지정한 조인 순서가 원래 SQL과 동등하지 않거나 현재 버전에서 해당 기능을 아직 지원하지 않는 경우 등이 해당합니다. 자세한 내용은 제한 사항을 참조하세요. |
| `SyntaxError` | Leading Hint에 구문 오류가 있습니다. 예를 들어 지정한 테이블을 찾을 수 없는 경우입니다. |

### 핵심 규칙 {#core-rules}

1. **기본 트리 형태는 왼쪽 깊은 트리입니다.** 괄호를 사용하지 않으면 Leading Hint는 기본적으로 왼쪽 깊은 트리를 구성합니다.

    ```sql
    mysql> explain shape plan select /*+ leading(t1 t2 t3) */ * from t1 join t2 on c1 = c2 join t3 on c2=c3;
    +--------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                |
    +--------------------------------------------------------------------------------+
    | PhysicalResultSink                                                             |
    | --PhysicalDistribute[DistributionSpecGather]                                   |
    | ----PhysicalProject                                                            |
    | ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
    | --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
    | ----------PhysicalOlapScan[t1]                                                 |
    | ----------PhysicalDistribute[DistributionSpecHash]                             |
    | ------------PhysicalOlapScan[t2]                                               |
    | --------PhysicalDistribute[DistributionSpecHash]                               |
    | ----------PhysicalOlapScan[t3]                                                 |
    |                                                                                |
    | Hint log:                                                                      |
    | Used: leading(t1 t2 t3)                                                        |
    | UnUsed:                                                                        |
    | SyntaxError:                                                                   |
    +--------------------------------------------------------------------------------+
    ```

2. **중괄호로 조인 트리의 형태를 지정할 수 있습니다.** `{}`를 사용하면 조인 트리의 형태를 명시적으로 제어할 수 있습니다.

    ```sql
    mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 join t2 on c1 = c2 join t3 on c2=c3;
    +----------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                  |
    +----------------------------------------------------------------------------------+
    | PhysicalResultSink                                                               |
    | --PhysicalDistribute[DistributionSpecGather]                                     |
    | ----PhysicalProject                                                              |
    | ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=()     |
    | --------PhysicalOlapScan[t1]                                                     |
    | --------PhysicalDistribute[DistributionSpecHash]                                 |
    | ----------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
    | ------------PhysicalOlapScan[t2]                                                 |
    | ------------PhysicalDistribute[DistributionSpecHash]                             |
    | --------------PhysicalOlapScan[t3]                                               |
    |                                                                                  |
    | Hint log:                                                                        |
    | Used: leading(t1 { t2 t3 })                                                      |
    | UnUsed:                                                                          |
    | SyntaxError:                                                                     |
    +----------------------------------------------------------------------------------+
    ```

3. **뷰와 별칭을 매개변수로 사용할 수 있습니다.** 뷰가 별칭으로 조인 순서 재배치에 참여하면 해당 뷰를 Leading Hint의 매개변수로 지정할 수 있습니다.

    ```sql
    mysql> explain shape plan select /*+ leading(alias t1) */ count(*) from t1 join (select c2 from t2 join t3 on t2.c2 = t3.c3) as alias on t1.c1 = alias.c2;
    +--------------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                                      |
    +--------------------------------------------------------------------------------------+
    | PhysicalResultSink                                                                   |
    | --hashAgg[GLOBAL]                                                                    |
    | ----PhysicalDistribute[DistributionSpecGather]                                       |
    | ------hashAgg[LOCAL]                                                                 |
    | --------PhysicalProject                                                              |
    | ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = alias.c2)) otherCondition=()  |
    | ------------PhysicalProject                                                          |
    | --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
    | ----------------PhysicalProject                                                      |
    | ------------------PhysicalOlapScan[t2]                                               |
    | ----------------PhysicalDistribute[DistributionSpecHash]                             |
    | ------------------PhysicalProject                                                    |
    | --------------------PhysicalOlapScan[t3]                                             |
    | ------------PhysicalDistribute[DistributionSpecHash]                                 |
    | --------------PhysicalProject                                                        |
    | ----------------PhysicalOlapScan[t1]                                                 |
    |                                                                                      |
    | Hint log:                                                                            |
    | Used: leading(alias t1)                                                              |
    | UnUsed:                                                                              |
    | SyntaxError:                                                                         |
    +--------------------------------------------------------------------------------------+
    ```

## 대표 사용 예제 {#typical-scenario-examples}

<!-- Knowledge type: Operation example -->
<!-- Applicable scenario: Learning Leading Hint usage / Copying examples for verification -->

### 준비에 필요한 테이블 생성문 {#preparation-table-creation-statements}

아래 예제는 모두 다음 테스트 테이블을 사용합니다.

```sql
CREATE DATABASE testleading;
USE testleading;

create table t1 (c1 int, c11 int) distributed by hash(c1) buckets 3 properties('replication_num' = '1');
create table t2 (c2 int, c22 int) distributed by hash(c2) buckets 3 properties('replication_num' = '1');
create table t3 (c3 int, c33 int) distributed by hash(c3) buckets 3 properties('replication_num' = '1');
create table t4 (c4 int, c44 int) distributed by hash(c4) buckets 3 properties('replication_num' = '1');
```

### 기본 예제에서 두 테이블의 조인 순서 바꾸기 {#basic-scenario-swapping-the-join-order-of-two-tables}

1. 원래 실행 계획입니다.

    ```sql
    mysql> explain shape plan select * from t1 join t2 on t1.c1 = c2;
    +-------------------------------------------+
    | Explain String                            |
    +-------------------------------------------+
    | PhysicalResultSink                        |
    | --PhysicalDistribute                      |
    | ----PhysicalProject                       |
    | ------hashJoin[INNER_JOIN](t1.c1 = t2.c2) |
    | --------PhysicalOlapScan[t2]              |
    | --------PhysicalDistribute                |
    | ----------PhysicalOlapScan[t1]            |
    +-------------------------------------------+
    ```

2. t1과 t2의 조인 순서를 바꾸려면 앞에 `leading(t2 t1)`을 추가하면 됩니다. `EXPLAIN`을 실행했을 때 `Used`가 표시되면 힌트가 정상적으로 적용된 것입니다.

    ```sql
    mysql> explain shape plan select /*+ leading(t2 t1) */ * from t1 join t2 on c1 = c2;
    +------------------------------------------------------------------------------+
    | Explain String(Nereids Planner)                                              |
    +------------------------------------------------------------------------------+
    | PhysicalResultSink                                                           |
    | --PhysicalDistribute[DistributionSpecGather]                                 |
    | ----PhysicalProject                                                          |
    | ------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
    | --------PhysicalOlapScan[t2]                                                 |
    | --------PhysicalDistribute[DistributionSpecHash]                             |
    | ----------PhysicalOlapScan[t1]                                               |
    |                                                                              |
    | Hint log:                                                                    |
    | Used: leading(t2 t1)                                                         |
    | UnUsed:                                                                      |
    | SyntaxError:                                                                 |
    +------------------------------------------------------------------------------+
    ```

3. Leading Hint에 구문 오류가 있으면 오류 정보가 `SyntaxError` 항목에 표시됩니다. 이 항목은 `EXPLAIN` 출력에서 확인할 수 있습니다. 실행 계획은 평소대로 생성되며 Leading Hint는 적용되지 않습니다.

    ```sql
    mysql> explain shape plan select /*+ leading(t2 t3) */ * from t1 join t2 on t1.c1 = c2;
    +--------------------------------------------------------+
    | Explain String                                         |
    +--------------------------------------------------------+
    | PhysicalResultSink                                     |
    | --PhysicalDistribute                                   |
    | ----PhysicalProject                                    |
    | ------hashJoin[INNER_JOIN](t1.c1 = t2.c2)              |
    | --------PhysicalOlapScan[t1]                           |
    | --------PhysicalDistribute                             |
    | ----------PhysicalOlapScan[t2]                         |
    |                                                        |
    | Used:                                                  |
    | UnUsed:                                                |
    | SyntaxError: leading(t2 t3) Msg:can not find table: t3 |
    +--------------------------------------------------------+
    ```

### 확장 예제에서 다양한 조인 트리 구성하기 {#extended-scenario-constructing-different-join-tree-shapes}

다음 표는 자주 사용하는 네 가지 조인 트리 형태의 구문을 보여 줍니다.

| 형태 | Leading 구문 | 설명 |
| --- | --- | --- |
| 왼쪽 깊은 트리 | `leading(t1 t2 t3)` | 기본 형태이므로 중괄호를 생략할 수 있습니다. |
| 오른쪽 깊은 트리 | `leading(t1 {t2 t3})` | 오른쪽 서브트리를 `{}`로 감쌉니다. |
| Bushy 트리 | `leading({t1 t2} {t3 t4})` | 왼쪽과 오른쪽 서브트리를 모두 `{}`로 감쌉니다. |
| 지그재그 트리 | `leading(t1 {t2 t3} t4)` | 가운데에 서브트리를 넣어 지그재그 형태를 만듭니다. |

#### 왼쪽 깊은 트리 {#left-deep-tree}

앞서 설명한 대로 괄호를 사용하지 않으면 Leading Hint는 기본적으로 왼쪽 깊은 트리를 생성합니다.

```sql
mysql> explain shape plan select /*+ leading(t1 t2 t3) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalOlapScan[t1]                                                 |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalOlapScan[t2]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalOlapScan[t3]                                                 |
|                                                                                |
| Hint log:                                                                      |
| Used: leading(t1 t2 t3)                                                        |
| UnUsed:                                                                        |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

#### 오른쪽 깊은 트리 {#right-deep-tree}

실행 계획을 오른쪽 깊은 트리, Bushy 트리 또는 지그재그 트리로 구성하려면 중괄호를 추가해 형태를 지정하면 됩니다. Oracle에서처럼 왼쪽 깊은 트리에서 시작해 조인 순서를 단계적으로 바꿀 필요가 없습니다.

```sql
mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3;
+-----------------------------------------------+
| Explain String                                |
+-----------------------------------------------+
| PhysicalResultSink                            |
| --PhysicalDistribute                          |
| ----PhysicalProject                           |
| ------hashJoin[INNER_JOIN](t1.c1 = t2.c2)     |
| --------PhysicalOlapScan[t1]                  |
| --------PhysicalDistribute                    |
| ----------hashJoin[INNER_JOIN](t2.c2 = t3.c3) |
| ------------PhysicalOlapScan[t2]              |
| ------------PhysicalDistribute                |
| --------------PhysicalOlapScan[t3]            |
|                                               |
| Used: leading(t1 { t2 t3 })                   |
| UnUsed:                                       |
| SyntaxError:                                  |
+-----------------------------------------------+
```

#### Bushy 트리 {#bushy-tree}

```sql
mysql> explain shape plan select /*+ leading({t1 t2} {t3 t4}) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3 join t4 on c3 = c4;
+-----------------------------------------------+
| Explain String                                |
+-----------------------------------------------+
| PhysicalResultSink                            |
| --PhysicalDistribute                          |
| ----PhysicalProject                           |
| ------hashJoin[INNER_JOIN](t2.c2 = t3.c3)     |
| --------hashJoin[INNER_JOIN](t1.c1 = t2.c2)   |
| ----------PhysicalOlapScan[t1]                |
| ----------PhysicalDistribute                  |
| ------------PhysicalOlapScan[t2]              |
| --------PhysicalDistribute                    |
| ----------hashJoin[INNER_JOIN](t3.c3 = t4.c4) |
| ------------PhysicalOlapScan[t3]              |
| ------------PhysicalDistribute                |
| --------------PhysicalOlapScan[t4]            |
|                                               |
| Used: leading({ t1 t2 } { t3 t4 })            |
| UnUsed:                                       |
| SyntaxError:                                  |
+-----------------------------------------------+
```

#### 지그재그 트리 {#zig-zag-tree}

```sql
mysql> explain shape plan select /*+ leading(t1 {t2 t3} t4) */ * from t1 join t2 on t1.c1 = c2 join t3 on c2 = c3 join t4 on c3 = c4;
+--------------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                      |
+--------------------------------------------------------------------------------------+
| PhysicalResultSink                                                                   |
| --PhysicalDistribute[DistributionSpecGather]                                         |
| ----PhysicalProject                                                                  |
| ------hashJoin[INNER_JOIN] hashCondition=((t3.c3 = t4.c4)) otherCondition=()         |
| --------PhysicalDistribute[DistributionSpecHash]                                     |
| ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=()     |
| ------------PhysicalOlapScan[t1]                                                     |
| ------------PhysicalDistribute[DistributionSpecHash]                                 |
| --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
| ----------------PhysicalOlapScan[t2]                                                 |
| ----------------PhysicalDistribute[DistributionSpecHash]                             |
| ------------------PhysicalOlapScan[t3]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                                     |
| ----------PhysicalOlapScan[t4]                                                       |
|                                                                                      |
| Hint log:                                                                            |
| Used: leading(t1 { t2 t3 } t4)                                                       |
| UnUsed:                                                                              |
| SyntaxError:                                                                         |
+--------------------------------------------------------------------------------------+
```

### 내부 조인 이외의 조인을 사용하는 경우 {#non-inner-join-scenarios}

외부 조인이나 세미 조인, 안티 조인처럼 내부 조인 이외의 조인이 포함되면 Leading Hint는 원래 SQL의 의미를 바탕으로 각 조인의 유형을 자동으로 결정합니다. 힌트에 지정된 조인 순서가 원래 SQL과 의미상 동등하지 않거나 해당 순서로 실행 계획을 생성할 수 없으면 Leading Hint는 `UnUsed`로 분류됩니다. 이 경우에도 실행 계획은 정상적으로 생성됩니다.

다음은 조인 순서를 바꿀 수 없는 예제입니다.

```sql
-------- test outer join which can not swap
-- t1 leftjoin (t2 join t3 on (P23)) on (P12) != (t1 leftjoin t2 on (P12)) join t3 on (P23)
mysql> explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalOlapScan[t1]                                                 |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalOlapScan[t2]                                               |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalOlapScan[t3]                                                 |
|                                                                                |
| Hint log:                                                                      |
| Used:                                                                          |
| UnUsed: leading(t1 { t2 t3 })                                                  |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

다음 예제에서는 조인 순서를 바꿀 수 있는 경우와 바꿀 수 없는 경우를 직접 확인할 수 있습니다.

```sql
-------- test outer join which can swap
-- (t1 leftjoin t2  on (P12)) innerjoin t3 on (P13) = (t1 innerjoin t3 on (P13)) leftjoin t2  on (P12)
explain shape plan select * from t1 left join t2 on c1 = c2 join t3 on c1 = c3;
explain shape plan select /*+ leading(t1 t3 t2) */ * from t1 left join t2 on c1 = c2 join t3 on c1 = c3;

-- (t1 leftjoin t2  on (P12)) leftjoin t3 on (P13) = (t1 leftjoin t3 on (P13)) leftjoin t2  on (P12)
explain shape plan select * from t1 left join t2 on c1 = c2 left join t3 on c1 = c3;
explain shape plan select /*+ leading(t1 t3 t2) */ * from t1 left join t2 on c1 = c2 left join t3 on c1 = c3;

-- (t1 leftjoin t2  on (P12)) leftjoin t3 on (P23) = t1 leftjoin (t2  leftjoin t3 on (P23)) on (P12)
select /*+ leading(t2 t3 t1) SWAP_INPUT(t1) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 left join t3 on c2 = c3;

-------- test outer join which can not swap
--  t1 leftjoin (t2  join t3 on (P23)) on (P12) != (t1 leftjoin t2  on (P12)) join t3 on (P23)
-- eliminated to inner join
explain shape plan select /*+ leading(t1 {t2 t3}) */ * from t1 left join t2 on c1 = c2 join t3 on c2 = c3;
explain graph select /*+ leading(t1 t2 t3) */ * from t1 left join (select * from t2 join t3 on c2 = c3) on c1 = c2;

-- test semi join
explain shape plan select * from t1 where c1 in (select c2 from t2);
explain shape plan select /*+ leading(t2 t1) */ * from t1 where c1 in (select c2 from t2);

-- test anti join
explain shape plan select * from t1 where exists (select c2 from t2);
```

### 뷰와 별칭을 사용하는 경우 {#view--alias-scenarios}

별칭이 있는 경우 해당 별칭을 독립적인 서브트리 전체로 지정할 수 있습니다. 각 서브트리 내부의 조인 순서는 SQL 텍스트에 작성된 순서를 따릅니다.

```sql
mysql> explain shape plan select /*+ leading(alias t1) */ count(*) from t1 join (select c2 from t2 join t3 on t2.c2 = t3.c3) as alias on t1.c1 = alias.c2;
+--------------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                      |
+--------------------------------------------------------------------------------------+
| PhysicalResultSink                                                                   |
| --hashAgg[GLOBAL]                                                                    |
| ----PhysicalDistribute[DistributionSpecGather]                                       |
| ------hashAgg[LOCAL]                                                                 |
| --------PhysicalProject                                                              |
| ----------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = alias.c2)) otherCondition=()  |
| ------------PhysicalProject                                                          |
| --------------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=() |
| ----------------PhysicalProject                                                      |
| ------------------PhysicalOlapScan[t2]                                               |
| ----------------PhysicalDistribute[DistributionSpecHash]                             |
| ------------------PhysicalProject                                                    |
| --------------------PhysicalOlapScan[t3]                                             |
| ------------PhysicalDistribute[DistributionSpecHash]                                 |
| --------------PhysicalProject                                                        |
| ----------------PhysicalOlapScan[t1]                                                 |
|                                                                                      |
| Hint log:                                                                            |
| Used: leading(alias t1)                                                              |
| UnUsed:                                                                              |
| SyntaxError:                                                                         |
+--------------------------------------------------------------------------------------+
```

## Ordered Hint {#ordered-hint}

<!-- Knowledge type: Feature description -->
<!-- Applicable scenario: Forcing the Join order to follow the SQL textual order -->

Ordered Hint는 Leading Hint의 특수한 형태로, 조인 순서를 SQL 텍스트에 작성된 순서로 강제합니다.

### 구문 {#syntax-1}

Ordered Hint의 구문은 `/*+ ORDERED */`입니다. `SELECT` 키워드 뒤에 배치하고, 해당 `SELECT` 문의 나머지 부분을 바로 이어서 작성합니다.

### 예제 {#example}

다음은 Ordered Hint를 사용하는 예제입니다.

```sql
mysql> explain shape plan select /*+ ORDERED */ t1.c1 from t2 join t1 on t1.c1 = t2.c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t2]                                               |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalProject                                                    |
| --------------PhysicalOlapScan[t1]                                             |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t3]                                               |
|                                                                                |
| Hint log:                                                                      |
| Used: ORDERED                                                                  |
| UnUsed:                                                                        |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

### Leading Hint와 함께 사용할 때의 우선순위 {#priority-relationship-with-leading-hint}

Ordered Hint와 Leading Hint를 동시에 사용하면 Ordered Hint가 우선합니다. 이 경우 쿼리 실행 계획은 Ordered Hint의 규칙을 따르며 Leading Hint는 무시됩니다.

다음은 두 힌트를 모두 사용하는 예제입니다.

```sql
mysql> explain shape plan select /*+ ORDERED LEADING(t1 t2 t3) */ t1.c1 from t2 join t1 on t1.c1 = t2.c2 join t3 on c2 = c3;
+--------------------------------------------------------------------------------+
| Explain String(Nereids Planner)                                                |
+--------------------------------------------------------------------------------+
| PhysicalResultSink                                                             |
| --PhysicalDistribute[DistributionSpecGather]                                   |
| ----PhysicalProject                                                            |
| ------hashJoin[INNER_JOIN] hashCondition=((t2.c2 = t3.c3)) otherCondition=()   |
| --------hashJoin[INNER_JOIN] hashCondition=((t1.c1 = t2.c2)) otherCondition=() |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t2]                                               |
| ----------PhysicalDistribute[DistributionSpecHash]                             |
| ------------PhysicalProject                                                    |
| --------------PhysicalOlapScan[t1]                                             |
| --------PhysicalDistribute[DistributionSpecHash]                               |
| ----------PhysicalProject                                                      |
| ------------PhysicalOlapScan[t3]                                               |
|                                                                                |
| Hint log:                                                                      |
| Used: ORDERED                                                                  |
| UnUsed: leading(t1 t2 t3)                                                      |
| SyntaxError:                                                                   |
+--------------------------------------------------------------------------------+
```

## Leading Hint와 Ordered Hint 비교 {#leading-hint-vs-ordered-hint-comparison}

<!-- Knowledge type: Comparison table -->
<!-- Applicable scenario: Choosing the appropriate Hint -->

| 비교 항목 | Leading Hint | Ordered Hint |
| --- | --- | --- |
| 구문 | `/*+ LEADING(t1 t2 ...) */` | `/*+ ORDERED */` |
| 조인 순서 | 힌트에 테이블을 나열한 순서를 따름 | SQL의 `FROM` 절에 테이블을 작성한 순서를 따름 |
| 조인 트리 형태 제어 | `{}`로 형태를 명시적으로 지정할 수 있음 | 형태 제어를 지원하지 않으며 왼쪽 깊은 트리로 고정됨 |
| 유연성 | 높음. 원하는 형태의 조인 트리를 지정할 수 있음 | 낮음. SQL 텍스트에 작성된 순서만 따름 |
| 함께 사용할 때 | `UnUsed`로 분류됨 | 우선 적용됨 |

## 자주 묻는 질문(FAQ) {#frequently-asked-questions-faq}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenario: Hint not taking effect / Error troubleshooting -->

### Q1. Leading Hint가 `UnUsed`로 표시되고 `Used`로 표시되지 않는 이유는 무엇인가요(`EXPLAIN` 출력)? {#q1-why-does-the-leading-hint-appear-in-unused-instead-of-used-in-explain}

일반적으로 다음 두 가지 이유가 있습니다.

- Leading Hint로 지정한 조인 순서가 원래 SQL과 의미상 동등하지 않습니다. 예를 들어 외부 조인의 순서를 바꿀 수 없는 경우입니다.
- 현재 버전에서 해당 기능을 아직 지원하지 않습니다.

이 경우 Doris는 일반 절차에 따라 실행 계획을 생성하며, 쿼리는 정상적으로 실행할 수 있습니다.

### Q2. `SyntaxError`에 테이블을 찾을 수 없다고 표시되면 어떻게 해야 하나요? {#q2-what-should-i-do-if-syntaxerror-reports-that-a-table-cannot-be-found}

`SyntaxError`는 힌트 자체에 구문 오류가 있음을 나타냅니다. 예를 들어 `leading(t2 t3)`에서 지정한 `t3`가 SQL의 `FROM` 절에 없을 수 있습니다. 힌트에 지정한 테이블 이름이나 별칭이 SQL에서 실제로 사용하는 이름과 일치하는지 확인하세요.

### Q3. Ordered Hint와 Leading Hint를 동시에 사용하면 어느 쪽이 적용되나요? {#q3-which-one-takes-effect-when-ordered-hint-and-leading-hint-are-used-at-the-same-time}

Ordered Hint의 우선순위가 더 높습니다. 두 힌트가 모두 있으면 쿼리는 Ordered Hint에 따라 SQL 텍스트에 작성된 순서대로 조인하며, Leading Hint는 `UnUsed`로 분류됩니다.

### Q4. 기본 조인 트리의 형태는 무엇이며 어떻게 바꿀 수 있나요? {#q4-what-shape-of-join-tree-is-generated-by-default-how-do-i-adjust-it}

중괄호를 사용하지 않으면 기본적으로 왼쪽 깊은 트리가 생성됩니다. 오른쪽 깊은 트리, Bushy 트리 또는 지그재그 트리를 구성하려면 중괄호 `{}`로 형태를 명시적으로 지정하세요. Oracle에서처럼 왼쪽 깊은 트리에서 시작해 조인 순서를 단계적으로 바꿀 필요가 없습니다.

### Q5. 힌트에서 완전 한정 테이블 이름을 사용해야 하나요? {#q5-do-the-table-names-in-a-hint-need-to-be-fully-qualified}

아니요. 힌트에 지정하는 테이블 이름이나 별칭은 현재 쿼리의 `FROM` 절에서 사용하는 이름과 일치하면 됩니다. 데이터베이스 이름을 앞에 붙일 필요는 없습니다.

## 요약 {#summary}

Leading Hint는 조인 순서를 수동으로 제어하는 기능으로, 운영 환경의 성능 튜닝에 널리 쓰입니다. 적절히 활용하면 운영 환경에서 필요한 조인 순서 조정을 수행하고 시스템을 더 유연하게 제어할 수 있습니다. Ordered Hint는 Leading Hint의 특수한 형태로, 현재 워크로드의 조인 순서를 SQL 텍스트에 작성된 순서로 고정합니다. 사용할 때는 다른 힌트와의 우선순위를 확인하세요.
