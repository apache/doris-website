---
{
    "title": "Amazon Aurora PostgreSQL",
    "language": "ko",
    "description": "Amazon Aurora PostgreSQL에서 논리 복제를 활성화하고 동기화 사용자를 설정하여 Doris 스트리밍 데이터 적재의 사전 요구 사항을 충족하는 방법을 설명합니다.",
    "keywords": [
        "Amazon Aurora PostgreSQL",
        "논리 복제",
        "rds.logical_replication",
        "Doris 스트리밍 데이터 적재",
        "퍼블리케이션",
        "dbz_publication",
        "publication_name",
        "CDC 사전 요구 사항"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Procedure -->
<!-- Applicable scenario: Pre-deployment check / Environment preparation -->

Doris 스트리밍 데이터 적재는 **Amazon Aurora PostgreSQL-Compatible Edition 14 이상**에서 데이터를 동기화할 수 있습니다. 동기화에 앞서 Aurora 클러스터에서 논리 복제를 활성화하고 필요한 권한을 부여해야 합니다. 이 문서는 DBA와 데이터 엔지니어를 대상으로 사전 구성에 필요한 절차를 모두 안내합니다.

### 사전 점검 목록 {#prerequisite-checklist}

구성을 시작하기 전에 다음 항목을 확인합니다.

| 점검 항목 | 요구 사항 |
| --- | --- |
| Aurora PostgreSQL 버전 | 14 이상 |
| 작업 권한 | AWS RDS 콘솔에서 클러스터 파라미터 그룹을 수정할 수 있는 권한 |
| 데이터베이스 권한 | 사용자 생성, 권한 부여 및 퍼블리케이션 생성 권한 |
| 유지 관리 시간 | Aurora 쓰기 인스턴스를 재시작할 수 있는 시간대 확보. 논리 복제 파라미터를 수정한 후에는 재시작이 필요합니다. |

### 구성 절차 {#configuration-workflow}

전체 구성은 다음 5단계로 진행합니다.

1. 현재 논리 복제 설정 상태 확인
2. 클러스터 파라미터 그룹 구성
3. 클러스터 파라미터 그룹 적용 및 인스턴스 재시작
4. Doris 동기화 사용자 생성 및 권한 부여
5. Doris 버전에 맞게 퍼블리케이션 구성

1단계에서 논리 복제가 이미 활성화된 것으로 확인되면 바로 **4단계**로 이동하여 동기화 사용자를 생성할 수 있습니다.

## 1단계: 현재 구성 확인 {#step-1-check-the-current-configuration}

<!-- Knowledge type: Procedure -->

**목적**은 Aurora 클러스터에서 논리 복제가 활성화되어 있는지 확인하고 파라미터 그룹을 수정해야 하는지 판단하는 것입니다.

Aurora 쓰기 인스턴스에 연결한 후 다음 SQL을 실행합니다.

```sql
SHOW rds.logical_replication;
```

반환값에 따라 다음 작업을 선택합니다.

| 반환값 | 의미 | 다음 작업 |
| --- | --- | --- |
| `on` | 논리 복제가 활성화되어 있음 | [4단계: 동기화 사용자 생성](#step-4-create-the-sync-user)으로 바로 이동 |
| `off` | 논리 복제가 활성화되어 있지 않음 | [2단계: 클러스터 파라미터 그룹 구성](#step-2-configure-the-cluster-parameter-group)으로 진행 |

## 2단계: 클러스터 파라미터 그룹 구성 {#step-2-configure-the-cluster-parameter-group}

<!-- Knowledge type: Configuration parameters -->

**목적**은 Aurora 클러스터에서 사용할 DB 클러스터 파라미터 그룹을 만들고 논리 복제를 활성화하는 것입니다.

다음 순서로 진행합니다.

1. [AWS RDS 콘솔](https://console.aws.amazon.com/rds/)에 로그인합니다.
2. 왼쪽 탐색 창에서 **파라미터 그룹**을 선택한 다음 **파라미터 그룹 생성**을 클릭합니다.
3. 유형을 **DB 클러스터 파라미터 그룹**으로 설정하고 해당 Aurora PostgreSQL 버전 계열을 선택합니다.
4. 방금 생성한 클러스터 파라미터 그룹을 편집합니다. `rds.logical_replication`을 찾아 값을 `1`로 설정합니다.

    ![PostgreSQL WAL 설정](/images/next/data-operate/streaming-job/pgwalsetting.png)

5. **변경 사항 저장**을 클릭합니다.

주요 파라미터는 다음과 같습니다.

| 파라미터 | 권장 값 | 설명 |
| --- | --- | --- |
| `rds.logical_replication` | `1` | 논리 복제를 활성화합니다. `0`은 비활성화를 의미합니다. |

## 3단계: 클러스터 파라미터 그룹 적용 및 재시작 {#step-3-apply-the-cluster-parameter-group-and-restart}

<!-- Knowledge type: Procedure -->

**목적**은 새로 생성한 파라미터 그룹을 대상 Aurora 클러스터에 연결하고, 쓰기 인스턴스를 재시작하여 설정을 적용하는 것입니다.

다음 순서로 진행합니다.

1. RDS 콘솔에서 대상 Aurora 클러스터를 선택하고 **수정**을 클릭합니다.
2. 2단계에서 생성한 클러스터 파라미터 그룹을 **DB 클러스터 파라미터 그룹** 목록에서 선택합니다.
3. **즉시 적용**을 선택합니다.
4. Aurora 쓰기 인스턴스를 재시작하여 설정을 적용합니다.

:::caution
`rds.logical_replication` 파라미터를 수정한 후 변경 사항을 적용하려면 Aurora 쓰기 인스턴스를 재시작해야 합니다. 이 작업은 서비스 사용량이 적은 시간대에 수행합니다.
:::

## 4단계: 동기화 사용자 생성 {#step-4-create-the-sync-user}

<!-- Knowledge type: Procedure -->

**목적**은 Doris 스트리밍 데이터 적재 전용 계정을 만들고, 데이터를 읽고 복제를 수행하는 데 필요한 최소 권한을 부여하는 것입니다.

`<sync-user>`와 `<sync-password>`를 동기화 계정에 사용할 사용자 이름과 비밀번호로 각각 바꿉니다. Doris 스트리밍 작업을 생성할 때 소스 파라미터 `user`와 `password`에 같은 값을 사용합니다.

1. 전용 사용자를 생성합니다.

    ```sql
    CREATE USER "<sync-user>" PASSWORD '<sync-password>';
    ```

2. 스키마와 테이블에 읽기 권한을 부여합니다. 아래 예에서는 `public` 스키마를 사용합니다. 필요에 따라 스키마 이름을 바꿉니다.

    ```sql
    GRANT USAGE ON SCHEMA "public" TO "<sync-user>";
    GRANT SELECT ON ALL TABLES IN SCHEMA "public" TO "<sync-user>";
    ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT SELECT ON TABLES TO "<sync-user>";
    ```

3. 복제 권한을 부여합니다.

    ```sql
    GRANT rds_replication TO "<sync-user>";
    ```

각 권한의 용도는 다음과 같습니다.

| 권한 | 용도 |
| --- | --- |
| `USAGE ON SCHEMA` | 지정된 스키마에 접근할 수 있습니다. |
| `SELECT ON ALL TABLES` | 스키마에 이미 존재하는 모든 테이블에서 데이터를 읽을 수 있습니다. |
| `ALTER DEFAULT PRIVILEGES ... GRANT SELECT` | 이 스키마에 이후 생성되는 테이블에 읽기 권한을 자동으로 부여합니다. |
| `rds_replication` | Aurora PostgreSQL에서 논리 복제를 수행하는 데 필요한 역할입니다. |

## 5단계: 퍼블리케이션 구성 {#step-5-configure-the-publication}

<!-- Knowledge type: Procedure -->

기본적으로 퍼블리케이션을 수동으로 생성할 필요는 없습니다. `publication_name`을 설정하지 않으면 Doris는 동기화 계정으로 `doris_pub_<job_id>`라는 퍼블리케이션을 생성하고 작업이 삭제될 때 해당 퍼블리케이션을 정리합니다. 따라서 동기화 계정에는 퍼블리케이션을 생성할 권한이 필요합니다.

스트리밍 작업을 생성할 때 `publication_name`을 명시적으로 설정하려면 같은 이름의 퍼블리케이션을 미리 생성해야 합니다. 사용자 지정 퍼블리케이션에는 작업에서 동기화하는 모든 소스 테이블이 포함되어야 하며, 사용자가 직접 유지 관리하고 정리해야 합니다. 다음은 생성 예입니다.

```sql
CREATE PUBLICATION doris_pub_custom
FOR TABLE public.orders, public.customers;
```

작업을 생성할 때 `"publication_name" = "doris_pub_custom"`으로 설정합니다. 이름에는 소문자, 숫자, 밑줄만 사용할 수 있습니다. 숫자로 시작할 수 없으며 길이는 최대 63자입니다.

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: FAQ -->

**Q1. `SHOW rds.logical_replication;`이 `on`을 반환합니다. 추가로 어떤 작업이 필요한가요?**

클러스터 파라미터 그룹을 수정하거나 인스턴스를 재시작할 필요가 없습니다. 바로 [4단계: 동기화 사용자 생성](#step-4-create-the-sync-user)부터 진행합니다.

**Q2. Aurora PostgreSQL 13 이하 버전도 지원하나요?**

아니요. Doris 스트리밍 데이터 적재에는 Aurora PostgreSQL 14 이상이 필요합니다.

**Q3. 사용자 지정 이름의 퍼블리케이션을 사용할 수 있나요?**

`publication_name`으로 사용자 지정 이름을 지정할 수 있습니다. 작업을 생성하기 전에 해당 퍼블리케이션을 만들고 동기화할 모든 테이블이 포함되어 있는지 확인해야 합니다.

**Q4. 동기화에 슈퍼유저 계정을 사용해야 하나요?**

아니요. `publication_name`을 생략하면 Doris가 기본 퍼블리케이션을 자동으로 생성하고 관리합니다. 사용자 지정 퍼블리케이션을 사용하는 경우에만 미리 생성해야 합니다.

## 문제 해결 {#troubleshooting}

<!-- Knowledge type: Troubleshooting -->
<!-- Applicable scenario: Pre-sync prerequisite check failure -->

| 증상 | 가능한 원인 | 해결 방법 |
| --- | --- | --- |
| `SHOW rds.logical_replication;`이 여전히 `off`를 반환함 | 새 파라미터 그룹이 클러스터에 연결되지 않았거나 쓰기 인스턴스를 재시작하지 않았습니다. | **DB 클러스터 파라미터 그룹**이 새 파라미터 그룹으로 변경되었는지 확인하고 쓰기 인스턴스를 재시작합니다. |
| 사용자 생성 또는 권한 부여 실패 | 현재 로그인한 계정의 권한이 부족합니다. | `rds_superuser` 또는 그에 상응하는 권한이 있는 계정으로 로그인한 후 작업을 수행합니다. |
| `GRANT rds_replication` 실행 시 오류 발생 | 현재 Aurora 버전이 너무 낮거나 클러스터가 Aurora PostgreSQL을 사용하지 않습니다. | Aurora PostgreSQL 14 이상으로 업그레이드합니다. |
| 기본 퍼블리케이션 생성 실패 | 동기화 계정에 퍼블리케이션 생성 권한이 없습니다. | 동기화 계정에 필요한 권한을 부여합니다. 또는 관리자가 사용자 지정 퍼블리케이션을 미리 생성하고 `publication_name`을 설정합니다. |
| 사용자 지정 퍼블리케이션이 없음 | `publication_name`이 설정되어 있지만 같은 이름의 퍼블리케이션이 생성되지 않았습니다. | [5단계](#step-5-configure-the-publication)에 따라 퍼블리케이션을 생성하거나 `publication_name` 설정을 제거합니다. |
