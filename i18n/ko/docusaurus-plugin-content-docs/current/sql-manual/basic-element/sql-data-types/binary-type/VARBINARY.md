---
{
    "title": "VARBINARY",
    "language": "ko",
    "description": "가변 길이 바이너리 바이트 시퀀스입니다. M은 최대 길이(바이트 단위)를 나타냅니다."
}
---

## VARBINARY {#varbinary}
### 설명 {#description}
가변 길이 바이너리 바이트 시퀀스입니다. M은 최대 길이(바이트 단위)를 나타냅니다.

VARCHAR와 달리 문자 집합이나 정렬 규칙을 적용해 해석하지 않고 원시 바이트를 그대로 보존합니다. 파일 조각, 해시, 암호화되거나 압축된 데이터 등 임의의 바이너리 데이터에 적합하며, 최대 길이는 2,147,483,647입니다.

현재 구체화된 뷰를 생성할 때 VARBINARY 열을 포함할 수 없습니다. Group By 키, 조인 키, 비교 술어에도 VARBINARY 열을 사용할 수 없습니다.

Doris 4.0부터 Catalog를 통해 외부 `BINARY` 및 `VARBINARY` 필드를 `VARBINARY`로 쿼리할 수 있습니다. Doris 내부 테이블은 `VARBINARY` 열을 지원하지 않습니다.

Doris 5.0.0부터 [Iceberg Catalog에서 바이너리 열을 생성](../../../../lakehouse/catalogs/iceberg-catalog.mdx#iceberg-binary-columns)할 수 있습니다. 이때 `CREATE TABLE` 또는 `CREATE TABLE AS SELECT`를 사용합니다. `VARBINARY`와 `VARBINARY(M)` 두 형식 모두 Iceberg의 `BINARY`로 매핑됩니다.

### 4.1.5부터 적용되는 외부 타입과 제약 사항 {#external-types-and-restrictions-since-415}

4.1.5부터 Catalog는 외부 바이너리 타입을 항상 `VARBINARY`로 유지합니다. `enable.mapping.varbinary=false`로 설정해도 더 이상 `STRING` 매핑으로 되돌아가지 않습니다. Iceberg의 `fixed(N)`은 `VARBINARY(N)`으로 매핑되며, Block 직렬화와 데이터 교환 과정에서도 이 매핑이 유지됩니다. dev 버전에서는 Iceberg UUID가 네이티브 `UUID`로 매핑됩니다. `VARBINARY(16)`은 4.1.5에서 사용되는 매핑입니다. dev 버전의 파일 TVF도 바이너리 매핑을 항상 활성화합니다. `enable_mapping_varbinary` 옵션은 호환성을 위해 허용되지만, 설정값은 무시됩니다. 4.1.5에서는 이 TVF 옵션을 설정할 수 있으며 기본값은 `false`입니다.

Hive Text의 바이너리 필드는 Hive와 호환되는 Base64 인코딩 및 디코딩을 사용합니다. 십육진수 표현이 포함된 변환에서는 `0x` 접두사가 필요하며, 그 뒤에는 유효한 십육진수 숫자가 짝수 개 있어야 합니다. 입력이 유효하지 않으면 `Invalid VARBINARY hex representation`을 반환합니다.

이 기능은 Doris 내부 테이블의 네이티브 바이너리 열 저장을 지원하지 않습니다. VARBINARY는 Hash Join이나 Group By의 키, 비교 술어, `IN`이나 `NOT IN`, 또는 `collect_set`처럼 바이너리 데이터에 대한 동작이 정의되지 않은 연산에 사용할 수 없습니다. Doris 4.1.5는 이러한 사용을 명시적으로 거부합니다.

### 키워드 {#keywords}
VARBINARY
