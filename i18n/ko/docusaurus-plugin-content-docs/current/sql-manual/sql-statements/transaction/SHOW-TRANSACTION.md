---
{
    "title": "SHOW TRANSACTION",
    "language": "ko",
    "description": "지정한 트랜잭션 ID 또는 레이블로 트랜잭션의 상세 정보를 조회합니다."
}
---

## 설명 {#description}

지정한 트랜잭션 ID 또는 레이블로 트랜잭션의 상세 정보를 조회합니다.

## 구문 {#syntax}

```sql
SHOW TRANSACTION
[FROM <db_name>]
WHERE
[id = <transaction_id> | label = <label_name> | label LIKE '<label_pattern>'];
```

## 필수 매개변수 {#required-parameters}

**1. `<transaction_id>`**

상세 정보를 조회할 트랜잭션의 ID입니다.

**2. `<label_name>`**

상세 정보를 조회할 트랜잭션의 레이블입니다.

**3. `<label_pattern>`**

조회할 각 트랜잭션의 전체 레이블과 일치해야 하는 패턴입니다. Doris는 각 `%`를 `.*`로 바꾼 뒤, 그 결과를 Java 정규 표현식(`String.matches()`)으로 사용해 전체 레이블과 일치하는지 확인합니다. 따라서 `%`는 임의의 문자 시퀀스와 일치하며 `_`는 와일드카드가 아닙니다. 컴퓨팅과 스토리지가 분리된 모드에서는 지원되지 않습니다.

## 선택 매개변수 {#optional-parameters}

**1. `<db_name>`**

트랜잭션의 상세 정보를 조회할 데이터베이스입니다.

## 반환값 {#return-value}

| 열 이름 | 설명 |
|---|---|
| TransactionId | 트랜잭션 ID |
| Label | 데이터 적재 작업에 연결된 레이블 |
| Coordinator | 트랜잭션을 조정하는 노드 |
| TransactionStatus | 트랜잭션 상태 |
| PREPARE | 준비 단계 |
| COMMITTED | 트랜잭션이 성공했지만 아직 데이터를 조회할 수 없음 |
| VISIBLE | 트랜잭션이 성공했고 데이터를 조회할 수 있음 |
| ABORTED | 트랜잭션 실패 |
| LoadJobSourceType | 데이터 적재 작업 유형 |
| PrepareTime | 트랜잭션 시작 시각 |
| CommitTime | 트랜잭션 커밋이 완료된 시각 |
| FinishTime | 데이터를 조회할 수 있게 된 시각 |
| Reason | 오류 메시지 |
| ErrorReplicasCount | 오류가 발생한 복제본 수 |
| ListenerId | 관련 데이터 적재 작업의 ID |
| TimeoutMs | 트랜잭션 제한 시간(밀리초) |

## 접근 제어 요구 사항 {#access-control-requirements}

| 권한 | 객체 | 비고 |
|:----------| :----------- | :------------------------ |
| LOAD_PRIV | 데이터베이스 |  |

## 예제 {#examples}

1. ID가 4005인 트랜잭션을 조회합니다.

   ```sql
   SHOW TRANSACTION WHERE ID=4005;
   ```

2. 지정한 데이터베이스에서 ID가 4005인 트랜잭션을 조회합니다.

   ```sql
   SHOW TRANSACTION FROM db WHERE ID=4005;
   ```

3. 레이블이 label_name인 트랜잭션을 조회합니다.

   ```sql
   SHOW TRANSACTION WHERE LABEL = 'label_name';
   ```

4. 레이블이 `insert_`로 시작하는 트랜잭션을 조회합니다(컴퓨팅과 스토리지가 분리된 모드에서는 지원되지 않음).

   ```sql
   SHOW TRANSACTION FROM db WHERE LABEL LIKE 'insert_%';
   ```
