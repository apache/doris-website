---
{
    "title": "OceanBase 데이터 유형 매핑",
    "language": "ko",
    "sidebar_label": "데이터 유형 매핑",
    "description": "OceanBase CDC 자동 테이블 생성 동기화 중 MySQL 호환 OceanBase 열 유형이 Doris 열 유형에 매핑되는 방식을 설명합니다."
}
---

:::caution 실험적 기능

Doris 연속 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Reference / data type mapping -->

OceanBase CDC 연속 데이터 적재는 MySQL 호환 모드만 지원하며 MySQL의 유형 변환 로직을 사용합니다. 아래 표는 테이블을 자동으로 생성할 때 OceanBase 열 유형이 Doris 열 유형에 어떻게 매핑되는지 보여 줍니다.

## JDBC URL 매개변수 정규화 {#jdbc-url-parameter-normalization}

OceanBase Streaming Job을 생성할 때 Doris는 다음 매개변수 중 명시적으로 설정하지 않은 항목을 `jdbc_url`에 자동으로 추가합니다.

| 매개변수 | 자동으로 추가되는 값 | 효과 |
| --- | --- | --- |
| `tinyInt1isBit` | `false` | `TINYINT(1)`을 `TINYINT`(`1` / `0`)으로 읽으며, `BOOLEAN`(`true` / `false`)으로 읽지 않습니다. |
| `yearIsDateType` | `false` | `YEAR`를 날짜 대신 정수형 연도로 읽습니다. |
| `useUnicode` | `true` | Unicode 인코딩을 사용합니다. |
| `characterEncoding` | `utf-8` | UTF-8 문자 집합을 사용합니다. |

이 매개변수를 `jdbc_url`에 명시적으로 설정하면 Doris는 설정된 값을 그대로 사용합니다.

## OceanBase에서 Doris로 {#oceanbase-to-doris}

| OceanBase 유형(MySQL 호환 모드) | Doris 유형 | 참고 |
| --- | --- | --- |
| `BOOLEAN` / `TINYINT(1)` | `TINYINT` | 기본적으로 `1` / `0`으로 읽습니다. `tinyInt1isBit=true`를 설정하면 JDBC 읽기 동작을 변경할 수 있습니다. |
| `TINYINT` | `TINYINT` | `UNSIGNED` → `SMALLINT` |
| `SMALLINT` | `SMALLINT` | `UNSIGNED` → `INT` |
| `MEDIUMINT` | `INT` | `UNSIGNED` → `INT` |
| `INT` | `INT` | `UNSIGNED` → `BIGINT` |
| `BIGINT` | `BIGINT` | `UNSIGNED` → `LARGEINT` |
| `YEAR` | `SMALLINT` | 정수형 연도로 읽으며, 연도 값 `0000`은 `0`으로 유지됩니다. |
| `FLOAT` | `FLOAT` | |
| `DOUBLE` | `DOUBLE` | |
| `DECIMAL(p,s)` | `DECIMAL(p,s)` / `STRING` | 정밀도가 38을 초과하면 `STRING`으로 매핑됩니다. |
| `DECIMAL(p,s) UNSIGNED` | `DECIMAL(p+1,s)` / `STRING` | 정밀도를 1자리 늘리며, 늘어난 정밀도가 38을 초과하면 `STRING`으로 매핑됩니다. |
| `DATE` | `DATE` | |
| `DATETIME` | `DATETIME(s)` | 초의 소수 자릿수를 0에서 6까지 유지합니다. |
| `TIMESTAMP` | `DATETIME(s)` | 서버 시간대로 정규화됩니다. |
| `TIME` | `STRING` | 문자열로 저장됩니다(예: `12:34:56.000000`). |
| `CHAR(n)` | `CHAR` / `VARCHAR` | UTF-8에 맞춰 길이를 3배로 늘립니다. 늘어난 길이가 255를 초과하면 `VARCHAR`로 매핑됩니다. |
| `VARCHAR(n)` | `VARCHAR` / `STRING` | UTF-8에 맞춰 길이를 3배로 늘립니다. 늘어난 길이가 65533을 초과하면 `STRING`으로 매핑됩니다. |
| `TINYTEXT` / `TEXT` / `MEDIUMTEXT` / `LONGTEXT` | `STRING` | |
| `BINARY` / `VARBINARY` / `TINYBLOB` / `BLOB` / `MEDIUMBLOB` / `LONGBLOB` | `STRING` | Base64로 인코딩된 문자열입니다. |
| `BIT(1)` | `BOOLEAN` | |
| `BIT(n>1)` | `STRING` | Base64로 인코딩된 문자열입니다. |
| `JSON` | `STRING` | JSON 텍스트로 저장됩니다. |
| `ENUM` | `STRING` | 레이블 값으로 해석됩니다. |
| `SET` | `STRING` | 쉼표로 구분된 레이블로 해석됩니다. |
| 공간 유형(`GEOMETRY`, `POINT` 등) 및 기타 유형 | 지원되지 않음 | 이러한 유형의 열이 포함된 테이블은 자동 생성에 실패합니다. 키가 아닌 열은 `table.<table_name>.exclude_columns`로 제외할 수 있습니다. |

## 고려 사항 {#considerations}

- 유형 매핑은 OceanBase가 MySQL Connector/J를 통해 반환하는 메타데이터를 기준으로 합니다.
- 지원되지 않는 유형은 임의의 Doris 유형으로 대체되지 않습니다. 운영용 작업을 생성하기 전에 대상 테이블 스키마를 확인하세요.
- `TIMESTAMP`는 소스 시간대와 JDBC URL 매개변수 `serverTimezone`의 영향을 받습니다. 시간대가 서로 다른 환경에 배포할 때는 시간대를 명시적으로 설정하고 확인하세요.
- 기본 키 열은 `table.<table_name>.exclude_columns`로 제외할 수 없습니다.

## 관련 문서 {#related-documents}

- [OceanBase CDC 자동 테이블 생성](./continuous-load-oceanbase-database.md)
- [OceanBase 스키마 변경 동기화](./schema-change-oceanbase.md)
- [연속 데이터 적재 개요](./continuous-load-overview.md)
