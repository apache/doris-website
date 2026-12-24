---
{
    "title": "Amazon RDS MySQL",
    "language": "ko",
    "description": "Doris 스트리밍 데이터 적재를 위한 사전 준비로 Amazon RDS MySQL에서 Binlog를 활성화하고 파라미터 그룹을 구성하며 동기화 사용자를 만드는 방법을 설명합니다.",
    "keywords": [
        "Amazon RDS MySQL",
        "Doris 스트리밍 데이터 적재",
        "MySQL Binlog",
        "binlog_format ROW",
        "binlog_row_image FULL",
        "RDS 파라미터 그룹",
        "binlog retention hours",
        "CDC 동기화"
    ]
}
---

:::caution 실험적 기능

Doris의 지속적 데이터 적재는 실험적 기능이며 Doris 4.1.5부터 지원됩니다.

:::

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenario: Pre-deployment check / Environment configuration -->

Doris 스트리밍 데이터 적재는 Amazon RDS MySQL에서 데이터를 동기화할 수 있습니다. 호환 버전에는 **MySQL 5.6, 5.7 및 8.0.x**가 포함됩니다. 동기화 작업을 시작하기 전에 RDS 인스턴스에서 Binlog를 활성화하고 올바른 형식으로 변경 로그를 기록하도록 설정해야 합니다.

이 문서는 스트리밍 데이터 적재(CDC)를 통해 Amazon RDS MySQL의 데이터를 Doris에 동기화하려는 사용자를 대상으로 합니다. 상황별로 필요한 모든 사전 설정을 진행 순서에 따라 안내합니다.

## 사전 확인 항목 {#prerequisite-checklist}

시작하기 전에 다음 조건을 확인합니다.

| 확인 항목 | 충족 조건 | 설명 |
| --- | --- | --- |
| `log_bin` | `ON` | Binlog가 활성화되어 있습니다. |
| `binlog_format` | `ROW` | 변경 사항을 행 단위로 기록합니다. |
| `binlog_row_image` | `FULL` | 전체 행 이미지를 기록합니다. |
| 동기화 사용자 | 생성됨 | `SELECT`, `REPLICATION SLAVE`, `REPLICATION CLIENT` 권한이 있습니다. |
| Binlog 보관 기간 | 최소 72시간 | 로그가 너무 일찍 삭제되어 동기화가 중단되는 일을 방지합니다. |

충족하지 못한 조건이 있으면 아래 절차에 따라 하나씩 설정합니다.

## 1단계. 현재 Binlog 구성 확인 {#step-1-check-the-current-binlog-configuration}

**목적**은 RDS 인스턴스의 현재 Binlog 상태를 확인하고 파라미터 그룹을 수정해야 하는지 판단하는 것입니다.

RDS 인스턴스에 연결한 뒤 다음 SQL을 실행합니다.

```sql
-- Check if binlog is enabled
SHOW VARIABLES LIKE 'log_bin';

-- Check binlog format
SHOW VARIABLES LIKE 'binlog_format';

-- Check binlog row image
SHOW VARIABLES LIKE 'binlog_row_image';
```

**결과 해석**

-   `log_bin = ON`, `binlog_format = ROW`, `binlog_row_image = FULL` 조건을 모두 충족하면 추가 설정이 필요하지 않습니다. 바로 [4단계. 동기화 사용자 생성](#step-4-create-a-sync-user)으로 이동할 수 있습니다.
-   충족하지 못한 조건이 있으면 2단계와 3단계를 진행합니다.

## 2단계. 파라미터 그룹 생성 및 구성 {#step-2-create-and-configure-a-parameter-group}

**목적**은 AWS 콘솔에서 사용자 지정 파라미터 그룹을 만들고 Binlog 관련 파라미터를 Doris 스트리밍 데이터 적재에 필요한 값으로 설정하는 것입니다.

다음 순서로 진행합니다.

1.  [AWS RDS 콘솔](https://console.aws.amazon.com/rds/)에 로그인합니다.
2.  왼쪽 탐색 창에서 **파라미터 그룹**을 선택하고 **파라미터 그룹 생성**을 클릭합니다.
3.  해당 MySQL 버전 계열을 선택하고 새 파라미터 그룹을 생성합니다.
4.  파라미터 그룹을 편집하고 `binlog_format`을 검색하여 값을 `ROW`로 설정합니다.

    ![MySQL Binlog 형식 설정](/images/next/data-operate/streaming-job/mysql-binlog-setting.png)

5.  같은 방식으로 `binlog_row_image`를 검색하여 값을 `FULL`로 설정합니다.
6.  **변경 사항 저장**을 클릭합니다.

변경할 파라미터는 다음과 같습니다.

| 파라미터 | 목표 값 | 용도 |
| --- | --- | --- |
| `binlog_format` | `ROW` | 데이터 변경 사항을 행 단위로 기록합니다. CDC 동기화에 필요한 설정입니다. |
| `binlog_row_image` | `FULL` | 변경이 발생할 때마다 변경 전후의 전체 행 데이터를 기록합니다. |

## 3단계. 파라미터 그룹 적용 및 인스턴스 재시작 {#step-3-apply-the-parameter-group-and-restart-the-instance}

**목적**은 새 파라미터 그룹을 대상 RDS 인스턴스에 연결하고 인스턴스를 재시작하여 설정을 적용하는 것입니다.

다음 순서로 진행합니다.

1.  RDS 콘솔에서 대상 인스턴스를 선택하고 **수정**을 클릭합니다.
2.  **DB 파라미터 그룹**에서 새로 생성한 파라미터 그룹을 선택합니다.
3.  **즉시 적용**을 선택하여 변경 사항을 즉시 적용합니다.
4.  설정이 적용되도록 RDS 인스턴스를 재시작합니다.

:::caution
`binlog_format` 파라미터를 수정한 뒤에는 RDS 인스턴스를 재시작해야 변경 사항이 적용됩니다. 사용량이 적은 시간대에 이 작업을 수행하세요.
:::

## 4단계. 동기화 사용자 생성 {#step-4-create-a-sync-user}

**목적**은 최소 권한 원칙에 따라 Doris 스트리밍 데이터 적재에 사용할 전용 계정을 만드는 것입니다.

`<sync-user>`와 `<sync-password>`를 동기화 계정에 사용할 사용자 이름과 비밀번호로 바꿉니다. Doris 스트리밍 작업을 생성할 때 소스 파라미터 `user`와 `password`에 같은 값을 사용합니다. `user`에는 사용자 이름만 입력하고 `@host` 접미사는 생략합니다.

1.  전용 사용자를 생성합니다.

    ```sql
    CREATE USER '<sync-user>'@'%' IDENTIFIED BY '<sync-password>';
    ```

2.  동기화에 필요한 권한을 부여합니다.

    ```sql
    GRANT SELECT, REPLICATION SLAVE, REPLICATION CLIENT ON *.* TO '<sync-user>'@'%';
    ```

동기화에 필요한 권한은 다음과 같습니다.

| 권한 | 용도 |
| --- | --- |
| `SELECT` | 전체 데이터 적재 단계에서 기존 데이터를 읽습니다. |
| `REPLICATION SLAVE` | 복제본으로서 Binlog를 가져옵니다. |
| `REPLICATION CLIENT` | 프라이머리 인스턴스에서 Binlog 상태를 쿼리합니다. |

## 5단계. Binlog 보관 기간 설정 {#step-5-configure-binlog-retention}

**목적**은 장애가 발생하더라도 복제에 필요한 Binlog 파일을 사용할 수 있도록 하는 것입니다. 기본적으로 Amazon RDS MySQL은 바이너리 로그를 가능한 한 빨리 삭제합니다. 장애에 대비해 Binlog 보관 기간을 최소 **72시간**으로 설정하는 것이 좋습니다.

`mysql.rds_set_configuration` 저장 프로시저를 사용하여 보관 기간을 설정합니다.

```sql
CALL mysql.rds_set_configuration('binlog retention hours', 72);
```

:::caution
이 항목을 설정하지 않거나 보관 기간을 너무 짧게 설정하면 바이너리 로그의 일부 구간이 누락되어 Doris가 복제를 재개하는 데 영향을 줄 수 있습니다.
:::

## 자주 묻는 질문(FAQ) {#frequently-asked-questions-faq}

**Q1. `binlog_format`을 수정한 뒤 인스턴스를 반드시 재시작해야 하나요?**

예. `binlog_format`은 정적 파라미터이므로 RDS 인스턴스를 재시작해야 변경 사항이 적용됩니다. 사용량이 적은 시간대에 이 작업을 수행하세요.

**Q2. `binlog_row_image`를 반드시 `FULL`로 설정해야 하는 이유는 무엇인가요?**

Doris 스트리밍 데이터 적재에서는 `UPDATE`와 `DELETE` 작업을 정확히 재구성하기 위해 각 변경 전후의 전체 행 데이터가 필요합니다. 이 값을 `MINIMAL` 또는 `NOBLOB`으로 설정하면 동기화 오류가 발생하거나 데이터가 일부 누락됩니다.

**Q3. 같은 파라미터 그룹을 여러 RDS 인스턴스에서 재사용할 수 있나요?**

예. 버전 계열이 같은 여러 RDS 인스턴스에 모두 동일한 Binlog 구성이 필요하다면 하나의 파라미터 그룹을 공유할 수 있습니다.

**Q4. Binlog 보관 기간을 더 길게 설정할 수 있나요?**

예. `binlog retention hours`는 1~168시간(최대 7일) 범위의 값을 지원합니다. 보관 기간을 늘리면 복구 가능한 시간 범위가 넓어지는 만큼 저장 공간도 더 많이 사용합니다.

## 문제 해결 {#troubleshooting}

| 증상 | 가능한 원인 | 해결 방법 |
| --- | --- | --- |
| `SHOW VARIABLES LIKE 'log_bin'` 실행 시 `OFF` 반환 | 인스턴스에서 자동 백업이 꺼져 있어 Binlog가 비활성화되어 있습니다. | RDS 콘솔에서 해당 인스턴스의 자동 백업을 활성화하면 Binlog도 자동으로 활성화됩니다. |
| 수정 후에도 `binlog_format`이 `MIXED` 또는 `STATEMENT`로 표시됨 | 인스턴스를 재시작하지 않았거나 올바른 파라미터 그룹이 연결되어 있지 않습니다. | 새 파라미터 그룹이 연결되어 있는지 확인한 뒤 인스턴스를 재시작합니다. |
| Doris 동기화 중 `binary log not found` 오류 발생 | Binlog가 삭제되었습니다. | `binlog retention hours` 값을 늘리고 Doris 동기화 작업을 재시작합니다. |
| 동기화 사용자가 연결할 수 없음 | 허용 호스트 목록이나 비밀번호가 올바르지 않습니다. | 비밀번호를 확인하고 MySQL 계정에서 Doris FE 및 BE 노드의 송신 IP 주소를 통한 연결을 허용하는지 확인합니다. |
| 권한 부족 오류 발생 | `REPLICATION SLAVE` 등의 권한이 누락되었습니다. | 4단계의 `GRANT` 문을 다시 실행합니다. |
