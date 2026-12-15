---
{
    "title": "SHOW CREATE VIEW",
    "language": "ko",
    "description": "지정한 뷰를 생성할 때 사용한 CREATE VIEW 문을 표시합니다."
}
---

## 설명 {#description}

지정한 뷰를 생성할 때 사용한 CREATE VIEW 문을 표시합니다.

## 구문 {#syntax}

```sql
SHOW CREATE VIEW [[<catalog_name>.]<db_name>.]<name>
```

## 필수 매개변수 {#required-parameters}

`<name>`은 뷰 이름입니다. 뷰 이름 앞에 `<db_name>` 또는 `<catalog_name>.<db_name>`을 붙여 범위를 지정할 수 있습니다. Catalog나 데이터베이스를 생략하면 각각 현재 Catalog나 현재 데이터베이스를 사용합니다.

## 결과 설명 {#result-description}

- View는 조회한 뷰의 이름입니다.
- Create View는 데이터베이스에 저장된 SQL 문입니다.
- character_set_client는 뷰를 생성할 당시 세션의 character_set_client 시스템 변수 값입니다.
- collation_connection은 뷰를 생성할 당시 세션의 collation_connection 시스템 변수 값입니다.

## 접근 권한 요구 사항 {#access-control-requirements}

이 SQL 명령을 실행하려면 다음 권한이 필요합니다.

| 권한 | 대상 | 비고 |
| ---------------- | ------ | ----- |
| SHOW_VIEW_PRIV   | 테이블 |       |

외부 뷰의 경우 해당 뷰에 대한 `SELECT_PRIV`, `LOAD_PRIV`, `ALTER_PRIV`, `CREATE_PRIV`, `DROP_PRIV`, `SHOW_VIEW_PRIV` 중 하나만 있으면 됩니다.

뷰 정보는 INFORMATION_SCHEMA.VIEWS 테이블에서도 조회할 수 있습니다.

## 사용 시 참고 사항 {#usage-notes}

- 방언 모드가 꺼져 있을 때는 `SHOW CREATE TABLE`로 외부 뷰의 생성문을 조회합니다.
- 5.0.0부터 Iceberg REST Catalog, Iceberg HMS Catalog 및 지원되는 Hive Catalog에서 `SHOW CREATE VIEW`를 사용할 수 있습니다. 이 명령을 사용하려면 `iceberg.view.dialect-mode`가 `true`여야 합니다. Iceberg 뷰의 경우 반환되는 문에 뷰에 선언된 열 이름과 선택된 Doris SQL이 포함됩니다. 뷰에 Doris SQL이 없으면 명령이 오류를 반환합니다. 저장된 SQL과 선택 결과를 확인하려면 [SHOW VIEW DIALECTS](./SHOW-VIEW-DIALECTS.md)를 사용하세요. 자세한 내용은 [뷰의 SQL 확인](../../../../lakehouse/catalogs/iceberg-catalog.mdx#view-dialect-mode-show)을 참조하세요.

## 예제 {#examples}

```sql
CREATE VIEW vtest AS SELECT 1, 'test';
SHOW CREATE VIEW vtest;
```

쿼리 결과는 다음과 같습니다.

```sql
+-------+------------------------------------------+----------------------+----------------------+
| View  | Create View                              | character_set_client | collation_connection |
+-------+------------------------------------------+----------------------+----------------------+
| vtest | CREATE VIEW `vtest` AS SELECT 1, 'test'; | utf8mb4              | utf8mb4_0900_bin     |
+-------+------------------------------------------+----------------------+----------------------+
```
