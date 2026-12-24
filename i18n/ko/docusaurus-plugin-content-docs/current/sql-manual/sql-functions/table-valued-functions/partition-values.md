---
{
    "title": "PARTITION_VALUES",
    "language": "ko",
    "description": "파티션 값을 담은 임시 테이블을 생성하여 특정 테이블의 파티션 값 목록을 조회할 수 있게 하는 테이블 함수입니다."
}
---

## 설명 {#description}

파티션 값을 담은 임시 테이블을 생성하여 특정 테이블의 파티션 값 목록을 조회할 수 있게 하는 테이블 함수입니다.

이 함수는 FROM 절에서 사용하며 Hive 테이블을 지원합니다. 5.0.0부터는 [Hive Catalog](../../../lakehouse/catalogs/hive-catalog.mdx#paimon-tables)를 통해 접근하는 Paimon 테이블을 포함해 Paimon 테이블도 지원합니다.

## 사용 시 참고 사항 {#usage-notes}

- 지원되는 파티션 열의 타입은 BOOLEAN, TINYINT, SMALLINT, INT, BIGINT, FLOAT, DOUBLE, CHAR, VARCHAR, STRING, DATE, DATETIME입니다. 5.0.0부터는 쿼리의 SELECT 목록이나 필터 조건에서 DECIMAL 등 다른 타입의 파티션 열을 참조하면 실행 계획 수립에 실패하며, `EXPLAIN`도 실패합니다. 결과를 얻으려면 지원되는 타입의 파티션 열만 쿼리하세요.
- Paimon 테이블에서 반환되는 파티션은 쿼리가 사용하는 테이블 스냅샷에서 가져오므로 같은 쿼리에서 해당 테이블을 스캔할 때 읽는 파티션과 일치합니다. 다른 엔진이나 다른 Catalog에서 새로 커밋한 파티션은 스냅샷 캐시가 만료되거나 `REFRESH TABLE`을 실행한 후에만 조회할 수 있습니다. REST 메타스토어를 사용하는 Paimon Catalog는 예외입니다. 이 경우 파티션 목록은 REST 서비스가 반환한 결과를 따르므로 쿼리가 사용하는 스냅샷과 다를 수 있습니다.
- 쿼리 실행 계획을 수립한 뒤 파티션 값을 읽기 전에 파티션 열의 타입이나 NULL 허용 여부가 바뀌거나, 계획 단계에서 선택한 Paimon 스냅샷이 유효하지 않게 되면 쿼리가 실패하고 재시도를 요청하는 오류가 표시됩니다. 예를 들어 테이블을 삭제한 후 다시 생성하면 파티션 열의 타입이나 NULL 허용 여부가 달라질 수 있습니다. 새 테이블 스키마를 기준으로 실행 계획이 수립되도록 쿼리를 다시 실행하세요. 이 검사는 모든 FE 및 BE 노드를 5.0.0 이상으로 업그레이드한 후에야 완전히 적용됩니다.

자주 발생하는 오류는 다음과 같습니다.

| 오류 | 원인 | 조치 |
| --- | --- | --- |
| `partition_values() does not support partition column '<catalog>.<database>.<table>.<column>' of type <type>` | 쿼리가 지원되지 않는 타입의 파티션 열을 참조합니다. | 지원되는 타입의 파티션 열만 쿼리합니다. |
| `Partition column '<column>' changed in <catalog>.<database>.<table>: expected <planned_type>, found <current_type>. Retry the query.` | 실행 계획을 수립한 후 파티션 열의 타입이나 NULL 허용 여부가 변경되었습니다. 오류 메시지에 표시되는 타입에는 `int NULL`과 같이 NULL 허용 여부가 포함됩니다. | 쿼리를 다시 실행합니다. |
| `Paimon partition_values() snapshot changed; retry the query` | 실행 계획 수립 시 선택한 Paimon 스냅샷이 더 이상 같은 메타데이터를 가리키지 않습니다. 예를 들어 테이블이 다시 생성되었거나 스냅샷이 만료되어 정리된 경우입니다. | 쿼리를 다시 실행합니다. |

## 구문 {#syntax}

```sql
PARTITION_VALUES(
    "catalog"="<catalog>",
    "database"="<database>",
    "table"="<table>"
)
```

## 필수 매개변수 {#required-parameters}
| 필드 | 설명 |
|------------------|------------------------------------------|
| `<catalog>` | 쿼리 대상 클러스터의 Catalog 이름을 지정합니다. |
| `<database>` | 쿼리 대상 클러스터의 데이터베이스 이름을 지정합니다. |
| `<table>` | 쿼리 대상 클러스터의 테이블 이름을 지정합니다. |

## 반환 값 {#return-value}

쿼리 대상 테이블에 파티션 필드가 여러 개 있으면 반환되는 테이블에도 그 수만큼 열이 생깁니다.

## 예제 {#example}

### Hive 테이블의 파티션 값 조회 {#query-partition-values-of-a-hive-table}

다음은 `text_partitioned_columns` 테이블(hive3 Catalog의 multi_catalog 데이터베이스)을 생성하는 문입니다.

```sql
CREATE TABLE `text_partitioned_columns`(
  `t_timestamp` timestamp)
PARTITIONED BY (
 `t_int` int,
 `t_float` float,
 `t_string` string)
```

데이터는 다음과 같습니다.

```text
mysql> select * from text_partitioned_columns;
+----------------------------+-------+---------+----------+
| t_timestamp                | t_int | t_float | t_string |
+----------------------------+-------+---------+----------+
| 2023-01-01 00:00:00.000000 |  NULL |     0.1 | test1    |
| 2023-01-02 00:00:00.000000 |  NULL |     0.2 | test2    |
| 2023-01-03 00:00:00.000000 |   100 |     0.3 | test3    |
+----------------------------+-------+---------+----------+
```

다음 쿼리는 `text_partitioned_columns` 테이블(hive3 Catalog의 multi_catalog 데이터베이스)의 파티션 값 목록을 조회합니다.

```sql
select * from partition_values("catalog"="hive3", "database" = "multi_catalog","table" = "text_partitioned_columns");
```
```text
+-------+---------+----------+
| t_int | t_float | t_string |
+-------+---------+----------+
|   100 |     0.3 | test3    |
|  NULL |     0.2 | test2    |
|  NULL |     0.1 | test1    |
+-------+---------+----------+
```

### Paimon 테이블의 파티션 값 조회 {#query-partition-values-of-a-paimon-table}

다음 Paimon 테이블은 Hive Catalog `hive_ctl`을 통해 생성합니다. 파티션 열 `amount`는 이 함수가 지원하지 않는 DECIMAL 타입입니다.

```sql
CREATE TABLE hive_ctl.hive_db.amounts (
    id INT,
    region STRING,
    amount DECIMAL(10, 2)
) ENGINE=paimon
PARTITION BY (region, amount) ()
PROPERTIES ('file.format' = 'parquet');

INSERT INTO hive_ctl.hive_db.amounts VALUES (1, 'east', 1.25), (2, 'west', 2.50);
```

`region` 열만 쿼리하면 결과가 정상적으로 반환됩니다.

```sql
select region from partition_values("catalog" = "hive_ctl", "database" = "hive_db", "table" = "amounts") order by region;
```

```text
+--------+
| region |
+--------+
| east   |
| west   |
+--------+
```

모든 열을 쿼리하면 `amount` 열도 참조하므로 실행 계획 수립에 실패합니다.

```sql
select * from partition_values("catalog" = "hive_ctl", "database" = "hive_db", "table" = "amounts");
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = partition_values() does not support partition column 'hive_ctl.hive_db.amounts.amount' of type decimalv3(10,2)
```
