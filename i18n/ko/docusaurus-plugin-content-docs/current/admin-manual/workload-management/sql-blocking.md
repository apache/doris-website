---
{
    "title": "쿼리 차단을 위한 SQL Block Rule 및 Workload Policy 구성 가이드",
    "sidebar_label": "쿼리 차단",
    "language": "ko",
    "description": "SQL Block Rule과 Workload Policy를 사용해 전체 테이블 스캔을 차단하고 쿼리의 리소스 사용량을 제한하여, 비정상적으로 규모가 큰 쿼리로 인한 클러스터 과부하를 방지하는 방법을 설명합니다.",
    "keywords": ["쿼리 차단", "SQL Block Rule", "Workload Policy", "전체 테이블 스캔 제한", "대규모 쿼리 관리", "클러스터 안정성"]
}
---

<!-- Knowledge type: concept + procedure -->

쿼리 차단은 오래 실행되거나 리소스를 많이 사용하는 쿼리가 클러스터 안정성에 영향을 주지 않도록 하는 보호 메커니즘입니다. 쿼리가 미리 설정된 리소스 한도나 시간 제한을 넘으면 자동으로 종료합니다. 이를 통해 쿼리 하나가 시스템 리소스를 소진하거나 다른 워크로드의 처리 속도를 떨어뜨리는 일을 방지합니다.

Doris는 쿼리 수명 주기의 서로 다른 단계에서 작동하는 두 가지 차단 방식을 제공합니다.

| 비교 항목 | SQL Block Rule (계획 단계에서 차단) | Workload Policy (실행 중 차단) |
|---------|--------------------------|---------------------------|
| 적용 단계 | 쿼리 계획 단계에서 실행 전에 차단 | 쿼리 실행 단계에서 실행 중에 차단 |
| 판단 기준 | 예상 스캔량, SQL 패턴 일치 여부 | 실제 실행 시간, 메모리 사용량, 스캔량 등의 실시간 지표 |
| 정확도 | 비용 추정에 기반하므로 정상 쿼리를 차단할 수 있음 | 실시간 모니터링에 기반하므로 더 정확함 |
| 사용 사례 | 알려진 위험 SQL 패턴과 전체 테이블 스캔 차단 | 실행 중 예상 범위를 벗어나는 쿼리 차단 |
| 지원하는 문 | 모든 문 (DDL, DML) | select, insert into select, stream load, routine load |

## SQL Block Rule {#sql-block-rule}

<!-- Knowledge type: concept -->

SQL Block Rule은 특정 패턴에 일치하는 문을 **계획 단계**에서 가로채 실행 단계로 넘어가지 못하게 합니다. 일반적으로 데이터베이스 관리자가 전체 테이블 스캔이나 위험한 함수 호출처럼 위험성이 알려진 작업을 방지하도록 구성합니다.

### 규칙 속성 {#rule-properties}

다음 속성이 각 규칙의 동작과 적용 범위를 결정합니다.

| 속성 | 설명 | 값 |
|------|------|------|
| `sql` | 쿼리 문과 일치하는 정규 표현식 | Java 정규 표현식 문자열 |
| `sqlHash` | 쿼리 문과 일치하는 해시 값 | SQL 해시 값 문자열 |
| `cardinality` | 스캔 노드별 예상 스캔 행 수의 상한 | 양의 정수 |
| `partition_num` | 스캔할 수 있는 최대 파티션 수 | 양의 정수 |
| `tablet_num` | 스캔할 수 있는 최대 태블릿 수 | 양의 정수 |
| `global` | 규칙을 전역으로 적용할지 여부 | `"true"` (전역 적용) / `"false"` (규칙이 연결된 사용자에게만 적용) |
| `enable` | 규칙을 활성화할지 여부 | `"true"` / `"false"` |

### 사용 사례와 예제 {#use-cases-and-examples}

<!-- Knowledge type: procedure -->

#### 시나리오 1. 스캔 행 수 제한 {#scenario-1-limit-the-number-of-scanned-rows}

**문제** — `SELECT * FROM t`와 같은 전체 테이블 스캔은 BE의 IO와 CPU 리소스를 많이 사용합니다.

**해결 방법** — 한 테이블에서 스캔할 행 수의 상한을 설정합니다. 임계값을 초과하는 쿼리는 차단됩니다.

```sql
CREATE SQL_BLOCK_RULE rule_card 
PROPERTIES
(
    "cardinality" = "1000",
    "global" = "true",
    "enable" = "true"
);
```

스캔 노드 중 하나라도 스캔할 것으로 예상되는 행 수가 1,000개를 초과하면 Doris는 실행 전에 쿼리를 거부합니다.

4.1.6 / 4.2.0부터 외부 파일 스캔 노드에서 `LIMIT`을 적용하면 Doris는 예상 행 수와 해당 노드의 행 수 제한 중 더 작은 값을 기준으로 검사합니다. 예를 들어 예상 행 수가 10,000개이고 스캔 노드에서 `LIMIT 100`을 적용하면 규칙은 100행을 기준으로 검사하여 쿼리를 허용합니다. 행 수 제한이 최종 결과에만 적용되면 규칙은 10,000행을 기준으로 검사하여 쿼리를 차단합니다. `EXPLAIN`을 사용하면 어느 노드에서 행 수 제한을 적용하는지 확인할 수 있습니다.

#### 시나리오 2. 스캔 파티션 수 제한 {#scenario-2-limit-the-number-of-scanned-partitions}

**문제** — 너무 많은 파티션을 스캔하면 BE의 CPU 사용량이 크게 증가합니다. 외부 테이블을 쿼리할 때는 네트워크 통신과 메타데이터 조회에 추가 비용이 발생합니다. 이런 문제는 주로 파티션 필터 조건이 누락되거나 잘못 작성되어 발생합니다.

**해결 방법** — 쿼리 하나가 스캔할 수 있는 최대 파티션 수를 설정합니다.

```sql
CREATE SQL_BLOCK_RULE rule_part_num 
PROPERTIES
(
    "partition_num" = "30",
    "global" = "true",
    "enable" = "true"
);
```

한 테이블에서 스캔하는 파티션 수가 30개를 초과하면 쿼리가 거부됩니다.

#### 시나리오 3. 스캔 태블릿 수 제한 {#scenario-3-limit-the-number-of-scanned-tablets}

**문제** — 너무 많은 태블릿을 스캔해도 BE의 CPU 사용량이 크게 증가합니다.

**해결 방법** — 쿼리 하나가 스캔할 수 있는 최대 태블릿 수를 설정합니다.

```sql
CREATE SQL_BLOCK_RULE rule_tablet_num 
PROPERTIES
(
    "tablet_num" = "200",
    "global" = "true",
    "enable" = "true"
);
```

한 테이블에서 스캔하는 태블릿 수가 200개를 초과하면 쿼리가 거부됩니다.

#### 시나리오 4. 특정 SQL 패턴 차단 {#scenario-4-block-specific-sql-patterns}

**문제** — 특정 함수를 호출하거나 위험한 작업을 수행하는 등의 쿼리 패턴은 연산 복잡도를 지나치게 높이거나 쿼리 계획 수립 시간을 늘릴 수 있습니다.

**해결 방법** — 정규 표현식으로 패턴이 일치하는 쿼리를 차단합니다.

**예제 1. 특정 함수 사용 차단**

다음 규칙은 `abs` 함수가 포함된 모든 쿼리를 차단합니다.

```sql
CREATE SQL_BLOCK_RULE rule_abs
PROPERTIES(
    "sql"="(?i)abs\\s*\\(.+\\)",
    "global"="true",
    "enable"="true"
);
```

정규 표현식의 각 부분은 다음과 같은 의미입니다.

- `(?i)` — 대소문자를 구분하지 않고 일치 여부를 확인합니다.
- `abs` — 대상 함수 이름입니다.
- `\\s*` — 함수 이름과 여는 괄호 사이에 공백을 허용합니다.
- `\\(.+\\)` — 함수 인수와 일치합니다.

**예제 2. 위험한 작업 차단**

같은 방식으로 정규 표현식을 사용해 `set global`을 차단하여 의도치 않은 변수 변경을 방지하거나, `truncate table`을 차단하여 의도치 않은 데이터 삭제를 방지할 수 있습니다.

> 정규 표현식은 Java 규칙을 따릅니다. 자세한 내용은 [Pattern documentation](https://docs.oracle.com/javase/8/docs/api/java/util/regex/Pattern.html)을 참조하세요.

#### 시나리오 5. 특정 사용자에게 규칙 적용 {#scenario-5-set-rules-for-specific-users}

**문제** — 기본 규칙은 전역으로 적용되며, 경우에 따라 특정 사용자에게만 제한을 적용해야 합니다.

**해결 방법** — 전역으로 적용되지 않는 규칙을 만들어 대상 사용자에게 연결합니다.

1. 규칙을 생성할 때 `global`을 `"false"`로 설정합니다.

    ```sql
    CREATE SQL_BLOCK_RULE rule_001
    PROPERTIES (
        "sql"="select \\* from t",
        "global" = "false",
        "enable" = "true"
    );
    ```

2. 규칙을 대상 사용자에게 연결합니다.

    ```sql
    SET PROPERTY FOR 'root' 'SQL_block_rules' = 'rule_001';
    ```

3. 규칙이 적용되는지 확인합니다.

    ```sql
    MySQL root@127.0.0.1:test> select * from t;
    (1105, 'errCode = 2, detailMessage = errCode = 2, detailMessage = SQL match regex SQL block rule: rule_001')
    ```

**여러 규칙 관리**

- 사용자에게 여러 규칙을 연결하려면 `'rule_001,rule_002'`처럼 규칙 목록의 모든 규칙 이름을 쉼표로 구분합니다.
- 사용자에게 연결된 모든 규칙을 해제하려면 `SET PROPERTY FOR 'root' 'SQL_block_rules' = '';`처럼 규칙 목록을 빈 문자열로 설정합니다.

### 참고 사항 {#notes}

- Doris는 쿼리 계획 단계에서 **스캔할 것으로 예상되는 행, 파티션, 태블릿 수**를 검사합니다. 예상치가 실제보다 높으면 실제 스캔량이 임계값보다 적은 쿼리도 차단될 수 있습니다.
- **성능 영향** — 정규 표현식 일치 여부를 확인하는 데는 연산이 많이 필요합니다. 정규 표현식 규칙이 너무 많거나 지나치게 복잡하면 FE CPU에 큰 부담이 생기므로 신중하게 추가하세요.
- **규칙 일시 비활성화** — 규칙의 `"enable"` 속성을 `"false"`로 변경하면 규칙을 삭제하지 않고 일시적으로 비활성화할 수 있습니다.

## Workload Policy {#workload-policy}

<!-- Knowledge type: concept -->

Workload Policy는 쿼리 **실행 중**에 실시간 지표를 모니터링하고, 예상 범위를 벗어난 쿼리에 대해 차단이나 변수 조정 등의 동작을 수행합니다. Workload Policy는 실제 실행 데이터를 바탕으로 판단하므로, SQL Block Rule이 계획 단계에서 사용하는 정적 추정보다 정확합니다.

Workload Policy는 Doris 2.1부터 지원됩니다. 워크로드 유형별 지원 여부는 다음과 같습니다.

| 워크로드 유형 | 지원 여부 |
|---------|---------|
| select | 지원 |
| insert into select | 지원 |
| insert into values | 미지원 |
| stream load | 지원 |
| routine load | 지원 |
| 백업 | 미지원 |
| 컴팩션 | 미지원 |

### 생성 및 구성 {#creation-and-configuration}

<!-- Knowledge type: procedure -->

`CREATE WORKLOAD POLICY` 명령으로 정책을 생성합니다. `admin_priv` 권한이 필요합니다.

**기본 구문**

```sql
CREATE WORKLOAD POLICY <policy_name>
CONDITIONS(<condition_expr>)
ACTIONS(<action_expr>) 
PROPERTIES('<key>'='<value>');
```

다음 예제는 실행 시간이 1000 ms를 초과하는 쿼리를 취소하는 정책을 생성합니다.

```sql
CREATE WORKLOAD POLICY test_cancel_policy
CONDITIONS(query_time > 1000)
ACTIONS(cancel_query) 
PROPERTIES('enabled'='true'); 
```

#### 트리거 조건 {#trigger-conditions}

조건은 정책이 발동하는 시점을 지정합니다. 여러 조건을 쉼표(`,`)로 구분하면 모든 조건을 충족해야 하는 "AND" 관계가 됩니다.

| 조건 | 설명 |
|-----------|------|
| `username` | 쿼리에 포함된 사용자 이름입니다. Doris 4.1.3부터 `query_time`, `be_scan_rows`, `be_scan_bytes`, `query_be_memory_bytes` 등의 BE 실행 시점 지표와 조합해 `cancel_query`를 실행할 수 있습니다. 이 조건은 등호 연산자(`=`)만 지원하며, 사용자 이름은 비워 둘 수 없습니다. |
| `be_scan_rows` | 단일 BE 프로세스에서 SQL 문이 스캔한 행 수입니다. 동시 실행 시에는 누적값입니다. |
| `be_scan_bytes` | 단일 BE 프로세스에서 SQL 문이 스캔한 바이트 수입니다. 동시 실행 시에는 누적값입니다(단위는 바이트). |
| `query_time` | 단일 BE 프로세스에서 SQL 문을 실행하는 데 걸린 시간입니다(단위는 밀리초). |
| `query_be_memory_bytes` | 단일 BE 프로세스에서 SQL 문이 사용한 메모리입니다. 동시 실행 시에는 누적값입니다(단위는 바이트). |
| `be_scan_bytes_from_remote_storage` | 4.1.3부터 지원됩니다. 단일 BE에서 쿼리가 원격 스토리지로부터 스캔한 누적 바이트 수입니다. 대규모 원격 스캔을 제한하려면 음이 아닌 정수를 임계값으로 지정합니다. |

#### 동작 {#actions}

동작은 조건이 충족되었을 때 수행할 작업을 지정합니다. 현재 정책 하나에 동작을 하나만 정의할 수 있습니다.

| 동작 | 설명 |
|--------|------|
| `cancel_query` | 쿼리를 취소합니다. |

#### 정책 속성 {#policy-properties}

| 속성 | 설명 | 기본값 |
|----------|------|--------|
| `enabled` | 정책을 활성화할지 여부입니다. 값은 `true` 또는 `false`입니다. | `true` |
| `priority` | 우선순위이며, 범위는 0부터 100까지입니다. 값이 클수록 우선순위가 높습니다. 여러 정책의 조건을 충족하면 우선순위가 가장 높은 정책만 적용됩니다. | `0` |
| `workload_group` | 연결된 Workload Group의 이름입니다. 지정하면 해당 Workload Group의 쿼리에만 정책이 적용됩니다. 비워 두면 모든 쿼리에 적용됩니다. | 빈 값 (전역 적용) |

#### Workload Group에 연결 {#binding-to-a-workload-group}

정책을 특정 Workload Group으로 제한하려면 `workload_group` 속성으로 연결합니다.

```sql
CREATE WORKLOAD POLICY test_cancel_big_query
CONDITIONS(query_time > 1000)
ACTIONS(cancel_query) 
PROPERTIES('workload_group'='normal');
```

:::caution 클라우드 모드에서는 컴퓨트 그룹까지 명시해야 합니다
위 예제의 `'workload_group'='normal'` 형식은 **스토리지와 컴퓨팅이 통합된 비클라우드 모드**에서만 유효합니다. **클라우드 모드(스토리지와 컴퓨팅 분리)에서는 컴퓨트 그룹을 포함한 전체 형식인 `<compute_group>.<workload_group>`을 사용해야 합니다.** 예를 들어 `'workload_group'='compute_group_a.normal'`으로 지정합니다. 이 형식을 따르지 않으면 `workload_group must be '<compute_group>.<workload_group>' in cloud mode` 오류가 발생하고 문 실행이 실패합니다. 자세한 내용은 [CREATE WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY)를 참조하세요.
:::

### 예제 {#examples}

<!-- Knowledge type: procedure -->

#### 예제 1. 오래 실행되는 쿼리 차단 {#example-1-break-long-running-queries}

다음 감사 로그는 SQL 문을 실행하는 데 일반적으로 4.5초가 걸림을 보여 줍니다.

```sql
MySQL [hits]> SELECT REGEXP_REPLACE(Referer, '^https?://(?:www\\.)?([^/]+)/.*$', '\\1') AS k, AVG(length(Referer)) AS l, COUNT(*) AS c, MIN(Referer) FROM hits WHERE Referer <> '' GROUP BY k HAVING COUNT(*) > 100000 ORDER BY l DESC LIMIT 25;
+-----------------------------------------------------------------------+------------------+----------+---------------------------------------------------------------------------------------------------------------------+
| k                                                                     | l                | c        | min(Referer)                                                                                                        |
+-----------------------------------------------------------------------+------------------+----------+---------------------------------------------------------------------------------------------------------------------+
| 1                                                                     | 85.4611926713085 | 67259319 | http://%26ad%3D1%25EA%25D0%26utm_source=web&cd=19590&input_onlist/би-2 место будущей кондицин                       |
| http:%2F%2Fwwww.regnancies/search&evL8gE&where=all&filmId=bEmYZc_WTDE |               69 |   207347 | http:%2F%2Fwwww.regnancies/search&evL8gE&where=all&filmId=bEmYZc_WTDE                                               |
| http://новострашная                                                   |               31 |   740277 | http://новострашная                                                                                                 |
| http://loveche.html?ctid                                              |               24 |   144901 | http://loveche.html?ctid                                                                                            |
| http://rukodeliveresult                                               |               23 |   226135 | http://rukodeliveresult                                                                                             |
| http://holodilnik.ru                                                  |               20 |   133893 | http://holodilnik.ru                                                                                                |
| http://smeshariki.ru                                                  |               20 |   210736 | http://smeshariki.ru                                                                                                |
| http:%2F%2Fviewtopic                                                  |               20 |   391115 | http:%2F%2Fviewtopic                                                                                                |
| http:%2F%2Fwwww.ukr                                                   |               19 |   655178 | http:%2F%2Fwwww.ukr                                                                                                 |
| http:%2F%2FviewType                                                   |               19 |   148907 | http:%2F%2FviewType                                                                                                 |
| http://state=2008                                                     |               17 |   139630 | http://state=2008                                                                                                   |
+-----------------------------------------------------------------------+------------------+----------+---------------------------------------------------------------------------------------------------------------------+
11 rows in set (4.50 sec)
```

실행 시간이 3초를 넘는 모든 쿼리를 취소하는 정책을 생성합니다.

```sql
CREATE WORKLOAD POLICY test_cancel_3s_query
CONDITIONS(query_time > 3000)
ACTIONS(cancel_query); 
```

같은 SQL 문을 다시 실행하면 쿼리가 차단됩니다.

```sql
MySQL [hits]> SELECT REGEXP_REPLACE(Referer, '^https?://(?:www\\.)?([^/]+)/.*$', '\\1') AS k, AVG(length(Referer)) AS l, COUNT(*) AS c, MIN(Referer) FROM hits WHERE Referer <> '' GROUP BY k HAVING COUNT(*) > 100000 ORDER BY l DESC LIMIT 25;
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[CANCELLED]query cancelled by workload policy,id:12345
```

#### 예제 2. 특정 사용자의 대규모 쿼리를 실행 중에 차단 {#example-2-break-runtime-large-queries-for-a-specific-user}

Doris 4.1.3부터 `username`을 BE 실행 시점 지표와 조합하여 특정 사용자의 쿼리만 취소할 수 있습니다. 다음 정책은 `test_user`가 제출한 쿼리의 단일 BE 실행 시간이 3000 ms를 초과하면 해당 쿼리를 취소합니다.

```sql
CREATE WORKLOAD POLICY cancel_user_long_query
CONDITIONS(username='test_user', query_time > 3000)
ACTIONS(cancel_query);
```

`username`을 `be_scan_rows`, `be_scan_bytes`, `be_scan_bytes_from_remote_storage` 또는 `query_be_memory_bytes`와 조합하면 특정 사용자의 스캔량이나 BE 메모리 사용량을 제한할 수 있습니다. 자세한 내용은 [Workload Policy examples](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY.md#examples)를 참조하세요.

### 참고 사항 {#notes-1}

- **비동기 실행 지연** — 비동기 스레드가 500 ms마다 정책을 확인하므로 정책 적용에 지연이 생길 수 있습니다. 실행 시간이 매우 짧은 쿼리는 정책을 확인하기 전에 완료되어 정책이 적용되지 않을 수 있습니다.
- **우선순위 적용 방식** — 쿼리 하나가 여러 정책의 조건을 충족할 수 있으며, 우선순위가 가장 높은 정책(`priority` 값이 가장 큰 정책)만 적용됩니다.
- **수정 제한** — 현재 기존 정책의 동작과 조건을 직접 수정하는 기능은 지원되지 않습니다. 정책을 삭제한 뒤 다시 생성하세요.
