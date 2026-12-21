---
{
    "title": "개요 | 시스템 테이블",
    "language": "ko",
    "description": "Apache Doris 클러스터에는 Doris 시스템 자체의 메타데이터를 저장하는 여러 시스템 데이터베이스가 내장되어 있습니다.",
    "sidebar_label": "개요"
}
---

# 개요 {#overview}

Apache Doris 클러스터에는 Doris 시스템 자체의 메타데이터를 저장하는 여러 시스템 데이터베이스가 내장되어 있습니다.

### information_schema {#information_schema}

`information_schema` 데이터베이스의 모든 테이블은 물리적으로 저장되지 않는 가상 테이블입니다. 이 시스템 테이블에는 Doris 클러스터와 데이터베이스, 테이블, 열, 권한 등 클러스터의 모든 데이터베이스 객체에 대한 메타데이터가 들어 있습니다. Workload Group, Task 같은 기능의 상태 정보도 포함됩니다.

각 Catalog에는 `information_schema` 데이터베이스가 있으며, 여기에는 해당 Catalog의 데이터베이스와 테이블에 대한 메타데이터만 들어 있습니다.

`information_schema` 데이터베이스의 모든 테이블은 읽기 전용입니다. 사용자는 이 데이터베이스에서 테이블을 수정, 삭제 또는 생성할 수 없습니다.

기본적으로 모든 사용자는 이 데이터베이스의 모든 테이블에 대한 읽기 권한을 갖습니다. 쿼리 결과는 사용자가 실제로 보유한 권한에 따라 달라집니다. 예를 들어 사용자 A가 `db1.table1`에 대한 권한만 갖고 있다면, `information_schema.tables` 테이블을 쿼리할 때 `db1.table1` 관련 정보만 반환됩니다.

4.2.0부터 [extensions](./information_schema/extensions.md)를 쿼리하면 현재 FE에 로드된 엔진 확장과 각 확장의 버전을 확인할 수 있습니다.

[be_compaction_tasks](./information_schema/be_compaction_tasks.md)를 쿼리하면 실행 중이거나 최근에 완료된 컴팩션 작업을 확인할 수 있습니다.

### mysql {#mysql}

`mysql` 데이터베이스의 모든 테이블은 물리적으로 저장되지 않는 가상 테이블입니다. 이 시스템 테이블에는 권한 등의 정보가 들어 있으며, 주로 MySQL 생태계와의 호환성을 위해 사용됩니다.

각 Catalog에는 `mysql` 데이터베이스가 있으며, 테이블의 내용은 모든 Catalog에서 동일합니다.

`mysql` 데이터베이스의 모든 테이블은 읽기 전용입니다. 사용자는 이 데이터베이스에서 테이블을 수정, 삭제 또는 생성할 수 없습니다.

### __internal_schema {#__internal_schema}

`__internal_schema` 데이터베이스의 모든 테이블은 Doris의 실제 테이블이며, 사용자가 생성한 데이터 테이블과 유사한 방식으로 저장됩니다. Doris 클러스터를 생성하면 이 데이터베이스의 모든 시스템 테이블이 자동으로 생성됩니다.

일반 사용자는 기본적으로 이 데이터베이스의 테이블에 대한 읽기 권한만 갖습니다. 필요한 권한을 부여받으면 이 데이터베이스에서 테이블을 수정, 삭제 또는 생성할 수 있습니다.
