---
{
    "title": "Amazon Aurora MySQL",
    "language": "ko",
    "description": "Doris 스트리밍 데이터 적재를 지원하기 위해 Amazon Aurora MySQL에서 Binlog를 활성화하고 동기화 사용자를 구성하는 사전 절차입니다.",
    "keywords": [
        "Amazon Aurora MySQL",
        "Aurora Binlog 구성",
        "Doris 스트리밍 데이터 적재",
        "binlog_format ROW",
        "binlog_row_image FULL",
        "binlog retention hours",
        "RDS 파라미터 그룹",
        "MySQL CDC 사전 요구 사항"
    ]
}
---

:::caution 실험적 기능

Doris 지속적 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenario: Pre-deployment check / Data source onboarding prerequisite configuration -->

Doris 스트리밍 데이터 적재는 Amazon Aurora MySQL-Compatible Edition **5.6, 5.7, 8.0.x** 버전을 지원합니다. Aurora MySQL에서는 기본적으로 Binlog가 비활성화되어 있습니다. 데이터를 동기화하기 전에 먼저 Aurora 클러스터에서 Binlog를 활성화하고 구성한 다음 동기화 사용자를 생성하고 Binlog 보존 기간을 설정해야 합니다.

이 문서는 Aurora MySQL 데이터를 Doris의 스트리밍 데이터 적재 기능으로 가져오려는 사용자를 위해 전체 구성 절차를 안내합니다.

### 사전 점검 목록 {#prerequisite-checklist}

Doris에 데이터를 연동하기 전에 Aurora 클러스터가 다음 조건을 충족하는지 확인하세요.

| 점검 항목 | 예상 값 | 확인 방법 |
| :--- | :--- | :--- |
| Binlog 활성화 여부 | `log_bin = ON` | `SHOW VARIABLES LIKE 'log_bin';` |
| Binlog 형식 | `binlog_format = ROW` | `SHOW VARIABLES LIKE 'binlog_format';` |
| Binlog 행 이미지 | `binlog_row_image = FULL` | `SHOW VARIABLES LIKE 'binlog_row_image';` |
| 동기화 사용자 | 복제 권한이 있는 전용 계정이 있어야 함 | `SHOW GRANTS FOR ...;` 실행 |
| Binlog 보존 기간 | 72시간 이상 | `CALL mysql.rds_show_configuration;` |

조건을 모두 충족하면 Doris 스트리밍 데이터 적재 구성을 바로 진행할 수 있습니다. 충족하지 않는 항목이 있으면 아래 단계에 따라 구성을 완료하세요.

## 1단계: 현재 Binlog 구성 확인 {#step-1-check-the-current-binlog-configuration}

**Aurora 쓰기 인스턴스**에 연결하고 다음 SQL을 실행해 Binlog 상태를 확인합니다.

```sql
-- Check if binlog is enabled
SHOW VARIABLES LIKE 'log_bin';

-- Check binlog format
SHOW VARIABLES LIKE 'binlog_format';

-- Check binlog row image
SHOW VARIABLES LIKE 'binlog_row_image';
```

확인 결과에 따라 다음 단계로 진행하세요.

- 세 조건(`log_bin = ON`, `binlog_format = ROW`, `binlog_row_image = FULL`)을 모두 충족하면 [4단계: 동기화 사용자 생성](#step-4-create-a-sync-user)으로 **바로 이동할 수 있습니다**.
- 충족하지 않는 조건이 있으면 [2단계](#step-2-configure-the-cluster-parameter-group)로 진행하여 클러스터 파라미터 그룹에서 Binlog를 활성화합니다.

## 2단계: 클러스터 파라미터 그룹 구성 {#step-2-configure-the-cluster-parameter-group}

Aurora MySQL에서는 런타임 파라미터를 직접 수정할 수 없으므로 **DB 클러스터 파라미터 그룹**을 통해 수정해야 합니다.

다음 순서로 구성합니다.

1. [AWS RDS 콘솔](https://console.aws.amazon.com/rds/)에 로그인합니다.
2. 왼쪽 탐색 창에서 **파라미터 그룹**을 선택하고 **파라미터 그룹 생성**을 클릭합니다.
3. 유형으로 **DB 클러스터 파라미터 그룹**을 선택한 다음, 대상 클러스터에 맞는 Aurora MySQL 버전 계열을 선택합니다.
4. 새로 만든 클러스터 파라미터 그룹을 편집합니다. `binlog_format`을 검색해 값을 `ROW`로 설정합니다.

    ![MySQL Binlog 형식 설정](/images/next/data-operate/streaming-job/mysql-binlog-setting.png)

5. `binlog_row_image`를 검색해 값을 `FULL`로 설정합니다.
6. **변경 사항 저장**을 클릭해 설정을 저장합니다.

수정할 주요 파라미터는 다음과 같습니다.

| 파라미터 | 권장 값 | 설명 |
| :--- | :--- | :--- |
| `binlog_format` | `ROW` | CDC 동기화에는 행 단위 로깅이 필요합니다 |
| `binlog_row_image` | `FULL` | Binlog에 모든 열의 전체 이미지가 포함되도록 합니다 |

## 3단계: 클러스터 파라미터 그룹 적용 및 재시작 {#step-3-apply-the-cluster-parameter-group-and-restart}

새로 만든 파라미터 그룹을 대상 클러스터에 연결하고 쓰기 인스턴스를 재시작해야 변경 사항이 적용됩니다.

1. RDS 콘솔에서 대상 Aurora 클러스터를 선택하고 **수정**을 클릭합니다.
2. **DB 클러스터 파라미터 그룹** 항목에서 [2단계](#step-2-configure-the-cluster-parameter-group)에서 만든 클러스터 파라미터 그룹을 선택합니다.
3. **즉시 적용**을 선택해 변경 사항을 즉시 적용합니다.
4. 구성이 적용되도록 Aurora **쓰기 인스턴스**를 재시작합니다.

:::caution
`binlog_format` 파라미터의 변경 사항을 적용하려면 Aurora 쓰기 인스턴스를 재시작해야 합니다. 트래픽이 적은 시간대에 이 작업을 수행하세요.
:::

재시작한 뒤 [1단계](#step-1-check-the-current-binlog-configuration)의 SQL을 다시 실행해 확인합니다. 세 파라미터가 모두 예상 값과 일치해야 합니다.

## 4단계: 동기화 사용자 생성 {#step-4-create-a-sync-user}

권한 관리와 감사를 쉽게 할 수 있도록 Doris 스트리밍 데이터 적재 전용 계정을 생성합니다.

`<sync-user>`와 `<sync-password>`를 동기화 계정에 사용할 사용자 이름과 비밀번호로 각각 바꿉니다. Doris 스트리밍 작업을 생성할 때 데이터 소스 파라미터 `user`와 `password`에 각각 같은 값을 사용합니다. `user`에는 사용자 이름만 입력하고 `@host` 접미사는 생략합니다.

1. 사용자를 생성합니다.

    ```sql
    CREATE USER '<sync-user>'@'%' IDENTIFIED BY '<sync-password>';
    ```

2. 동기화에 필요한 권한을 부여합니다.

    ```sql
    GRANT SELECT, REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO '<sync-user>'@'%';
    ```

필요한 권한의 용도는 다음과 같습니다.

| 권한 | 용도 |
| :--- | :--- |
| `SELECT` | 전체 데이터 적재 단계에서 업무 테이블의 데이터 읽기 |
| `REPLICATION SLAVE` | 복제 클라이언트로 Binlog 스트림 읽기 |
| `REPLICATION CLIENT` | Binlog 파일 위치 등의 메타데이터 쿼리 |

## 5단계: Binlog 보존 기간 설정 {#step-5-configure-the-binlog-retention-period}

Aurora는 기본적으로 Binlog를 비교적 빨리 정리하므로 복제가 중단된 뒤 재개하지 못할 수 있습니다. 장애 상황에서도 바이너리 로그를 사용할 수 있도록 Binlog 보존 기간을 **최소 72시간**으로 설정하는 것이 좋습니다.

`mysql.rds_set_configuration` 저장 프로시저를 사용해 보존 기간을 설정합니다.

```sql
CALL mysql.rds_set_configuration('binlog retention hours', 72);
```

다음 SQL로 현재 구성을 확인할 수 있습니다.

```sql
CALL mysql.rds_show_configuration;
```

:::caution
이 항목을 설정하지 않거나 보존 기간을 너무 짧게 설정하면 바이너리 로그에 누락 구간이 생겨 Doris가 복제를 재개하는 데 지장이 생길 수 있습니다.
:::

## 자주 묻는 질문 {#faq}

**Q1: 값이 여전히 `ROW`와 다릅니다. `binlog_format`을 변경했는데 왜 그런가요?**

A: Aurora MySQL에서는 런타임 파라미터를 직접 수정할 수 없습니다. **DB 클러스터 파라미터 그룹**을 생성하고 연결하려면 [2단계](#step-2-configure-the-cluster-parameter-group)의 안내를 따르세요. 그런 다음 **쓰기 인스턴스**를 재시작해야 변경 사항이 적용됩니다. 기본 파라미터 그룹을 수정해도 변경 사항은 적용되지 않습니다.

**Q2: 확인과 구성은 쓰기 인스턴스에서 해야 하나요?**

A: 예. Binlog는 Aurora 쓰기 인스턴스에서만 생성되므로 모든 SQL 점검과 동기화 사용자 생성은 쓰기 인스턴스에서 수행해야 합니다.

**Q3: `binlog retention hours`를 너무 큰 값으로 설정하면 어떤 영향이 있나요?**

A: 저장 공간을 더 많이 사용합니다. 실제 장애 복구에 필요한 시간을 기준으로 값을 정하되, 최소 72시간으로 설정하는 것이 좋습니다.

## 문제 해결 {#troubleshooting}

| 증상 | 가능한 원인 | 해결 방법 |
| :--- | :--- | :--- |
| `log_bin`이 여전히 `OFF` 상태임 | 사용자 지정 클러스터 파라미터 그룹이 연결되지 않았거나 쓰기 인스턴스가 재시작되지 않음 | [3단계](#step-3-apply-the-cluster-parameter-group-and-restart)에 따라 파라미터 그룹을 연결하고 쓰기 인스턴스를 재시작합니다 |
| `binlog_format`의 값이 `ROW`와 다름 | 클러스터 파라미터 그룹 대신 인스턴스 파라미터 그룹을 수정함 | **DB 클러스터 파라미터 그룹**에서 `binlog_format = ROW`로 설정합니다 |
| Doris가 동기화 중 Binlog 파일을 찾을 수 없다고 보고함 | `binlog retention hours` 값이 너무 작아 Binlog가 이미 정리됨 | `mysql.rds_set_configuration`을 사용해 보존 기간을 72시간 이상으로 늘립니다 |
| 동기화 사용자 인증에 실패함 | 사용자 계정의 호스트 제한 또는 권한 부족 | 사용자 계정의 호스트 설정이 `'%'` 또는 Doris FE 및 BE 노드의 송신 IP 주소인지 확인합니다. `REPLICATION SLAVE, REPLICATION CLIENT` 권한이 부여되었는지도 확인합니다 |
