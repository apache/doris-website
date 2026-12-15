---
{
    "title": "INSERT",
    "language": "ko",
    "description": "테이블에 데이터를 삽입하는 문입니다."
}
---

## 설명 {#description}

이 문은 테이블에 데이터를 삽입합니다.

```sql
INSERT INTO table_name
    [ PARTITION (p1, ...) ]
    [ WITH LABEL label]
    [ (column [, ...]) ]
    [ [ hint [, ...] ] ]
    { VALUES ( { expression | DEFAULT } [, ...] ) [, ...] | query }
```

 매개변수

> tablet_name: 데이터를 적재할 대상 테이블입니다. `db_name.table_name` 형식으로 지정할 수 있습니다.
>
> partitions: 데이터를 적재할 파티션을 지정합니다. `table_name`에 존재하는 파티션이어야 하며, 여러 파티션 이름은 쉼표로 구분합니다.
>
> label: INSERT 작업의 레이블을 지정합니다.
>
> column_name: 데이터를 적재할 대상 열을 지정합니다. `table_name`에 존재하는 열이어야 합니다.
>
> expression: 해당 열에 할당할 값을 계산하는 표현식입니다.
>
> DEFAULT: 해당 열의 기본값을 사용합니다.
>
> query: 결과를 대상 테이블에 기록할 쿼리입니다. Amazon S3에서 파일을 읽을 때는 `S3()`에 역할 ARN을 지정할 수 있습니다. [IAM 역할을 사용하여 Amazon S3에서 데이터 적재](../../../../data-operate/import/import-way/insert-into-manual.md#s3-iam-role)를 참조하세요.
>
> hint: `INSERT`의 실행 방식을 지정하는 힌트입니다. 다음 값 중 하나를 지정할 수 있습니다. `/*+ STREAMING */`, `/*+ SHUFFLE */` 또는 `/*+ NOSHUFFLE */.
> 1. STREAMING: 이전 버전과의 호환성을 위해 유지되며, 현재 실행 동작에는 영향을 주지 않습니다. 이전 버전에서는 이 힌트를 지정해야 레이블을 반환했지만, 현재는 기본적으로 레이블을 반환합니다.
> 2. SHUFFLE: 대상 테이블이 파티션 테이블이면 이 힌트를 지정할 때 데이터를 재파티셔닝합니다.
> 3. NOSHUFFLE: 대상 테이블이 파티션 테이블이어도 재파티셔닝을 생략합니다. 각 파티션에 데이터가 올바르게 적재되도록 별도의 처리를 수행합니다.

merge-on-write가 활성화된 Unique 테이블에서는 INSERT 문으로 일부 열만 업데이트할 수 있습니다. 이 기능을 사용하려면 세션 변수 enable_unique_key_partial_update를 true로 설정하세요. 기본값은 false이며, 기본 설정에서는 INSERT 문을 통한 일부 열 업데이트가 비활성화되어 있습니다. 일부 열을 업데이트할 때는 키 열을 모두 포함하고 업데이트할 열을 지정해야 합니다. 삽입할 행의 키 열 값과 일치하는 행이 테이블에 있으면 해당 행을 업데이트합니다. 일치하는 행이 없으면 새 행을 테이블에 삽입합니다. 이 경우 INSERT 문에서 생략한 열은 기본값이 있거나 NULL을 허용해야 합니다. 생략한 열에는 먼저 기본값을 사용합니다. 기본값이 없으면 NULL을 사용하며, 열이 NULL을 허용하지 않으면 삽입이 실패합니다.

INSERT 문의 엄격 모드 사용 여부를 제어하는 세션 변수 `enable_insert_strict`의 기본값은 true입니다. 따라서 INSERT 문은 기본적으로 엄격 모드에서 실행되며, 이 모드에서 일부 열을 업데이트할 때는 기존 키에 해당하는 행만 처리할 수 있습니다. 일부 열을 업데이트하면서 기존에 없는 키의 행도 삽입하려면 `enable_unique_key_partial_update`를 true로 설정하고 `enable_insert_strict`를 false로 설정하세요.

주의 사항

`INSERT` 문을 실행하면 대상 테이블의 형식과 맞지 않는 데이터는 기본적으로 필터링됩니다. 예를 들어 문자열이 허용 길이를 초과하면 해당 행이 필터링됩니다. 필터링을 허용할 수 없는 경우 세션 변수 `enable_insert_strict`를 `true`로 설정하면 필터링되는 데이터가 있을 때 `INSERT` 문이 실패합니다.

## 예제 {#example}

`test` 테이블에는 `c1`, `c2` 두 열이 있습니다.

1. `test` 테이블에 데이터 한 행 적재

```sql
INSERT INTO test VALUES (1, 2);
INSERT INTO test (c1, c2) VALUES (1, 2);
INSERT INTO test (c1, c2) VALUES (1, DEFAULT);
INSERT INTO test (c1) VALUES (1);
```

첫 번째 문과 두 번째 문의 결과는 같습니다. 대상 열을 지정하지 않으면 테이블에 정의된 열 순서에 따라 값을 할당합니다.
세 번째 문과 네 번째 문의 결과도 같습니다. 두 문 모두 `c2` 열의 기본값을 사용해 데이터를 적재합니다.

2. `test` 테이블에 데이터 여러 행을 한 번에 적재

```sql
INSERT INTO test VALUES (1, 2), (3, 2 + 2);
INSERT INTO test (c1, c2) VALUES (1, 2), (3, 2 * 2);
INSERT INTO test (c1) VALUES (1), (3);
INSERT INTO test (c1, c2) VALUES (1, DEFAULT), (3, DEFAULT);
```

첫 번째 문과 두 번째 문은 모두 `test` 테이블에 데이터 두 행을 한 번에 적재합니다.
세 번째 문과 네 번째 문은 모두 `c2` 열의 기본값을 사용해 `test` 테이블에 데이터 두 행을 적재합니다.

3. 쿼리 결과를 `test` 테이블에 적재

```sql
INSERT INTO test SELECT * FROM test2;
INSERT INTO test (c1, c2) SELECT * from test2;
```

4. 파티션과 레이블을 지정하여 쿼리 결과를 `test` 테이블에 적재

```sql
INSERT INTO test PARTITION(p1, p2) WITH LABEL `label1` SELECT * FROM test2;
INSERT INTO test WITH LABEL `label1` (c1, c2) SELECT * from test2;
```


## 키워드 {#keywords}

    INSERT

## 권장 사항 {#best-practice}

1. 반환 결과 확인

   INSERT는 동기 작업이며, 결과가 반환되면 작업이 종료된 것입니다. 반환된 결과에 따라 후속 처리를 수행하세요.

   1. 실행에 성공하고 결과 집합이 비어 있는 경우

      INSERT 문의 SELECT 결과 집합이 비어 있으면 다음과 같은 결과가 반환됩니다.

      ```sql
      mysql> insert into tbl1 select * from empty_tbl;
      Query OK, 0 rows affected (0.02 sec)
      ```

      `Query OK`는 실행에 성공했음을 나타냅니다. `0 rows affected`는 적재된 데이터가 없음을 나타냅니다.

   2. 실행에 성공하고 결과 집합에 데이터가 있는 경우

      결과 집합에 데이터가 있으면 상태에 따라 다음과 같은 결과가 반환됩니다.

      1. INSERT 실행에 성공하여 데이터가 조회 가능한 경우

         ```sql
         mysql> insert into tbl1 select * from tbl2;
         Query OK, 4 rows affected (0.38 sec)
         {'label':'insert_8510c568-9eda-4173-9e36-6adc7d35291c', 'status':'visible', 'txnId':'4005'}
         
         mysql> insert into tbl1 with label my_label1 select * from tbl2;
         Query OK, 4 rows affected (0.38 sec)
         {'label':'my_label1', 'status':'visible', 'txnId':'4005'}
         
         mysql> insert into tbl1 select * from tbl2;
         Query OK, 2 rows affected, 2 warnings (0.31 sec)
         {'label':'insert_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'visible', 'txnId':'4005'}
         
         mysql> insert into tbl1 select * from tbl2;
         Query OK, 2 rows affected, 2 warnings (0.31 sec)
         {'label':'insert_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
         ```

         `Query OK`는 실행에 성공했음을 나타냅니다. `4 rows affected`는 총 4행이 적재되었음을 나타냅니다. `2 warnings`의 숫자는 필터링된 행 수입니다.

         다음과 같은 JSON 문자열도 반환됩니다.

         ```json
         {'label':'my_label1', 'status':'visible', 'txnId':'4005'}
         {'label':'insert_f0747f0e-7a35-46e2-affa-13a235f4020d', 'status':'committed', 'txnId':'4005'}
         {'label':'my_label1', 'status':'visible', 'txnId':'4005', 'err':'some other error'}
         ```

         `label`은 사용자가 지정했거나 자동으로 생성된 레이블입니다. 레이블은 INSERT INTO 데이터 적재 작업의 ID이며, 같은 데이터베이스에서 각 적재 작업의 레이블은 고유합니다.

         `status`는 적재된 데이터를 조회할 수 있는지를 나타냅니다. 조회할 수 있으면 `visible`, 아직 조회할 수 없으면 `committed`로 표시됩니다.

         `txnId`는 이 INSERT 문에 해당하는 데이터 적재 트랜잭션의 ID입니다.

         `err` 필드에는 그 밖의 예기치 않은 오류가 표시됩니다.

         필터링된 행을 확인하려면 다음 문을 실행하세요.

         ```sql
         show load where label="xxx";
         ```

         반환 결과의 URL에서 오류가 있는 데이터를 확인할 수 있습니다. 자세한 내용은 아래의 **오류 행 확인**을 참조하세요.

         **데이터를 조회할 수 없는 상태는 일시적이며, 이후에는 이 데이터를 조회할 수 있습니다.**

         다음 문으로 적재된 데이터를 조회할 수 있는 상태인지 확인할 수 있습니다.

         ```sql
         show transaction where id=4005;
         ```

         반환 결과의 `TransactionStatus` 열 값이 `visible`이면 데이터를 조회할 수 있습니다.

   3. 실행에 실패한 경우

      실행에 실패하면 적재된 데이터가 없으며, 다음과 같은 결과가 반환됩니다.

      ```sql
      mysql> insert into tbl1 select * from tbl2 where k1 = "a";
      ERROR 1064 (HY000): all partitions have no load data. url: http://10.74.167.16:8042/api/_load_error_log?file=__shard_2/error_log_insert_stmt_ba8bb9e158e4879-ae8de8507c0bf8a2_ba8bb9e158e4879_ae8de8507c0
      ```

      `ERROR 1064 (HY000): all partitions have no load data`에는 실패 원인이 표시됩니다. 그 뒤의 URL을 다음 문에 지정하면 오류가 있는 데이터를 확인할 수 있습니다.

      ```sql
      show load warnings on "url";
      ```

      실행 결과에서 오류가 발생한 행을 확인할 수 있습니다.

2. 타임아웃

   INSERT 작업의 타임아웃은 max(insert_timeout, query_timeout)으로 결정됩니다. 두 값은 모두 환경 변수이며, insert_timeout의 기본값은 4시간이고 query_timeout의 기본값은 5분입니다. 작업이 제한 시간을 초과하면 취소됩니다. insert_timeout은 INSERT 문에 더 긴 기본 제한 시간을 부여하여 데이터 적재 작업이 일반 쿼리의 짧은 기본 제한 시간에 영향을 받지 않도록 합니다.

3. 레이블과 원자성

   INSERT 작업은 데이터 적재의 원자성을 보장합니다. [데이터 적재 트랜잭션과 원자성](../../../../data-operate/transaction.md) 문서를 참조하세요.

   INSERT 문에서 쿼리 부분에 `CTE(Common Table Expressions)`를 사용하려면 `WITH LABEL`과 `column` 부분을 모두 지정해야 합니다.

4. 필터링 임계값

   INSERT는 세션 변수 `insert_max_filter_ratio`로 필터링 임계값을 제어합니다. 데이터 적재 속성 `max_filter_ratio`는 INSERT의 필터링 임계값에 영향을 주지 않습니다. `insert_max_filter_ratio`는 2.1.5 버전부터 지원되며, 값의 범위는 0부터 1까지이고 기본값은 1.0입니다. 이 변수는 `enable_insert_strict = false`일 때만 적용됩니다. 적용 대상은 `INSERT INTO ... VALUES` 및 `INSERT INTO ... SELECT`이며, Doris 테이블, 외부 테이블, 파일 TVF를 사용하는 경우도 포함됩니다. `filtered_rows / (loaded_rows + filtered_rows)`가 이 값을 초과하면 INSERT가 실패합니다.

   필터링을 허용하지 않으려면 [세션 변수](../../session/variable/SET-VARIABLE) `enable_insert_strict`를 `true`(기본값)로 설정하세요. 이 경우 한 행이라도 필터링되면 INSERT가 실패합니다. SQL 분석 오류나 데이터 소스 접근 실패와 같은 다른 실행 오류는 필터링 임계값과 관계없이 발생합니다.

5. 성능 문제

   `VALUES`를 사용해 한 행씩 삽입하는 방식은 권장하지 않습니다. 이 방식을 사용해야 한다면 여러 행을 하나의 INSERT 문으로 묶어 일괄 커밋하세요.
