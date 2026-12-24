---
{
    "title": "REFRESH",
    "language": "ko",
    "description": "이 SQL 문은 지정한 Catalog, 데이터베이스 또는 테이블의 메타데이터를 새로 고칩니다."
}
---

## 설명 {#description}

이 SQL 문은 지정한 Catalog, 데이터베이스 또는 테이블의 메타데이터를 새로 고칩니다.

## 구문 {#syntax}

```sql
REFRESH CATALOG <catalog_name>
    [PROPERTIES ("invalid_cache" = "true" | "false")];
REFRESH DATABASE [<catalog_name>.]<database_name>;
REFRESH TABLE [[<catalog_name>.]<database_name>.]<table_name>;
```

## 필수 매개변수 {#required-parameters}

**1. `<catalog_name>`**

새로 고칠 Catalog의 이름입니다.

**2. `[<catalog_name>.]<database_name>`**

Catalog 내에서 새로 고칠 데이터베이스의 이름입니다.

**3. `[[<catalog_name>.]<database_name>.]<table_name>`**

Catalog 내에서 새로 고칠 테이블의 이름입니다.

## 접근 제어 요구 사항 {#access-control-requirements}
| 권한 | 객체 | 비고 |
|:---|:---|:---|
| ADMIN_PRIV / SELECT_PRIV / LOAD_PRIV / ALTER_PRIV / CREATE_PRIV / SHOW_VIEW_PRIV / DROP_PRIV | Catalog | 위 권한 중 하나가 필요합니다. |


## 사용 시 유의 사항 {#usage-notes}
Catalog를 새로 고치면 객체 관련 캐시가 강제로 무효화됩니다. 여기에는 파티션 캐시, 스키마 캐시, 파일 캐시 등이 포함됩니다.

`invalid_cache`는 `REFRESH CATALOG` 실행 시 하위 수준의 메타데이터 캐시를 무효화할지 결정합니다.

- `true`이면 Catalog 객체 캐시와 파티션, 스키마, 파일 캐시 등의 하위 캐시를 무효화합니다. 기본 동작입니다.
- `false`이면 Catalog 수준의 객체 및 이름 메타데이터만 새로 고치고 하위 캐시는 유지합니다.

`invalid_cache`는 현재 `REFRESH CATALOG`에 적용됩니다.

5.0.0부터 `REFRESH TABLE`은 외부 데이터베이스가 존재하면 지정한 테이블 이름을 메타데이터 무효화 대상으로 처리합니다. 원격 테이블이 삭제되었거나 지정한 이름의 테이블이 존재한 적이 없어도 명령은 성공합니다. Catalog나 데이터베이스가 존재하지 않거나, 내부 Catalog를 지정하거나, 권한이 부족하면 여전히 오류가 발생합니다. 5.0.0 이전 버전에서는 테이블을 찾을 수 없을 때 `REFRESH TABLE`이 `Table <table_name> does not exist in db <database_name>`과 같은 오류를 반환합니다.

테이블 새로 고침이 성공하더라도 원격 테이블의 존재 여부를 확인하거나 해당 테이블의 스키마를 즉시 다시 불러오지는 않습니다. Doris는 이후 해당 테이블에 접근할 때 메타데이터를 다시 불러오므로, 삭제된 테이블을 대상으로 하는 쿼리는 여전히 실패합니다. 따라서 마스터에 해당 테이블이 캐시되어 있지 않아도 FE 전반에서 오래된 테이블 조회 정보를 무효화할 수 있습니다.

## 예제 {#example}

1. hive Catalog 새로 고침

    ```sql
    REFRESH CATALOG hive;
    ```

2. 하위 캐시를 무효화하지 않고 hive Catalog 새로 고침

    ```sql
    REFRESH CATALOG hive PROPERTIES("invalid_cache" = "false");
    ```

3. database1 새로 고침

    ```sql
    REFRESH DATABASE ctl.database1;
    REFRESH DATABASE database1;
    ```

4. table1 새로 고침

    ```sql
    REFRESH TABLE ctl.db.table1;
    REFRESH TABLE db.table1;
    REFRESH TABLE table1;
    ```
