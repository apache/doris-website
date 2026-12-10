---
{
    "title": "OLake",
    "language": "ko",
    "description": "OLake Go는 운영 데이터베이스의 데이터를 Amazon S3의 Apache Iceberg 테이블 또는 Parquet 파일로 복제하는 오픈 소스 EL(추출·적재) 플랫폼입니다. Apache Doris에서는 Iceberg Catalog를 통해 OLake Go가 생성한 Iceberg 테이블을 쿼리할 수 있습니다."
}
---

[OLake Go](https://olake.io/)는 운영 데이터베이스와 개방형 레이크하우스 스토리지를 연결하는 고성능 오픈 소스 EL(추출·적재) 플랫폼입니다. Amazon S3에 Apache Iceberg 테이블 또는 Parquet 파일로 데이터를 기록합니다. 증분 동기화와 변경 데이터 캡처(CDC)를 지원하며, 동기화 상태를 저장해 중단된 지점부터 재개할 수 있습니다. 웹 UI와 CLI를 모두 제공합니다.

데이터 소스로는 PostgreSQL, MySQL 같은 관계형 데이터베이스, MongoDB 같은 문서 저장소, Kafka 및 S3를 사용할 수 있습니다. 대상을 Iceberg로 선택하면 OLake Go는 오브젝트 스토리지의 Iceberg 테이블에 데이터를 기록하고 AWS Glue, Hive Metastore, REST 카탈로그 등의 Iceberg 카탈로그에 해당 테이블을 등록합니다. 지원하는 소스와 카탈로그의 전체 목록은 [OLake 문서](https://olake.io/docs/)를 참고하세요.

## Apache Doris 연동 {#apache-doris-integration}

Apache Doris는 Iceberg Catalog를 통해 Iceberg 테이블을 읽습니다. Doris에서 OLake Go로 복제한 데이터를 쿼리하려면 두 시스템이 모두 지원하는 Iceberg 카탈로그를 선택한 다음, 동일한 메타데이터 서비스에 연결하는 Iceberg Catalog를 Doris에 생성하세요. Doris는 오브젝트 스토리지에서 복제된 Iceberg 테이블을 직접 읽으므로 데이터를 이동하거나 별도로 복사할 필요가 없습니다.

- Doris 3.x와 4.x는 위치 기반 삭제 파일(position delete)과 값 기반 삭제 파일(equality delete)을 읽을 수 있습니다.
- 삭제 벡터를 사용하려면 Apache Doris 4.1.0 이상이 필요합니다.

Doris 설정 예시는 [Iceberg Catalog](../../lakehouse/catalogs/iceberg-catalog.mdx)를 참고하세요. OLake Go와 호환되는 카탈로그와 삭제 형식은 [OLake Go와 Apache Doris 연동 가이드](https://olake.io/docs/integrations/doris/)에서 확인할 수 있습니다.

## 더 알아보기 {#learn-more}

- [OLake 공식 웹사이트](https://olake.io/)
- [OLake Go GitHub 저장소](https://github.com/datazip-inc/olake-go)
- [OLake 문서](https://olake.io/docs/)
