---
{
    "title": "시간대 관리",
    "language": "ko",
    "description": "Doris의 시간대 매개변수와 설정 방법, 서머타임 처리 방식, 데이터 적재 시 시간대 변환을 알아봅니다. 시간대에 민감한 데이터를 처리할 때의 권장 사항도 살펴봅니다.",
    "keywords": [
        "Doris 시간대",
        "time_zone",
        "system_time_zone",
        "set time_zone",
        "Asia/Shanghai",
        "시간대 설정",
        "서머타임",
        "tzdata",
        "IANA 시간대",
        "Stream Load timezone",
        "DATETIME 시간대",
        "TIMESTAMPTZ"
    ]
}
---

<!-- Knowledge type: Configuration parameter / Operational procedure -->
<!-- Applicable scenarios: Cluster initialization time zone configuration / Cross-time-zone data ingestion / Daylight saving time adjustment -->

Doris에서는 시간대를 원하는 값으로 설정할 수 있습니다. 이 문서에서는 Doris의 시간대 관련 매개변수의 의미와 조회 및 설정 방법, 시간대가 함수와 데이터 타입에 미치는 영향, 서머타임 처리 방식, 시간대에 민감한 데이터를 처리할 때의 권장 사항을 설명합니다.

## 적용 시나리오 {#applicable-scenarios}

| 시나리오 | 설명 |
| --- | --- |
| 클러스터 초기화 | 배포 후 사업 운영 지역이나 공통 기준에 맞춰 `time_zone` 설정 |
| 서로 다른 시간대의 데이터 적재 | Stream Load, Broker Load 등의 방식으로 시간대 정보가 있거나 없는 데이터 적재 |
| 함수 반환값의 시간대 조정 | `NOW()`, `CURTIME()`, `FROM_UNIXTIME` 등 함수의 반환값에 적용할 시간대 조정 |
| 서머타임 처리 | `America/Los_Angeles`처럼 서머타임 전환이 있는 이름 기반 시간대 처리 |
| 시간대 데이터 업데이트 | IANA가 새 tzdata 버전을 출시한 후 BE가 실행되는 머신의 시간대 데이터 업데이트 |

## 기본 개념 {#basic-concepts}

Doris에는 시간대와 관련된 매개변수가 다음과 같이 두 개 있습니다.

| 매개변수 | 수정 가능 여부 | 설명 |
| --- | --- | --- |
| `system_time_zone` | 불가능 | 서버가 시작될 때 시스템이 머신의 로컬 시간대를 기준으로 자동으로 설정합니다. 설정된 값은 수정할 수 없습니다. |
| `time_zone` | 가능 | 클러스터의 현재 시간대입니다. 클러스터가 시작될 때는 `system_time_zone`과 같으며, 수동으로 수정하기 전까지 그 값이 유지됩니다. |

## 시간대 조회 및 설정 {#view-and-set-the-time-zone}

### 현재 시간대 조회 {#view-the-current-time-zone}

시간대 관련 변수를 조회하려면 다음 SQL 문을 실행합니다.

```sql
show variables like '%time_zone%';
```

### 시간대 설정 {#set-the-time-zone}

`time_zone`은 `SET` 문으로 변경합니다.

```sql
SET [global] time_zone = 'Asia/Shanghai';
```

- `global` 키워드를 생략하면 현재 세션에만 적용됩니다.
- `global` 키워드를 지정하면 Doris FE가 매개변수 값을 영구 저장하며, 이후에 시작하는 모든 새 세션에 그 값이 적용됩니다.

### 시간대 데이터 소스 {#time-zone-data-source}

시간대 데이터에는 시간대 이름과 해당 시간 오프셋, 서머타임 변경 정보 등이 포함됩니다. BE가 실행되는 머신에서는 `TZDIR` 명령이 반환하는 디렉터리에서 데이터를 가져옵니다. 이 명령을 지원하지 않으면 `/usr/share/zoneinfo` 디렉터리를 사용합니다.

## 시간대 값 형식 {#time-zone-value-formats}

시간대 값은 여러 형식으로 지정할 수 있습니다. Doris가 완전히 지원하는 표준 형식은 다음과 같습니다.

| 유형 | 예시 | 설명 |
| --- | --- | --- |
| 표준 이름 기반 시간대 | `Asia/Shanghai`, `America/Los_Angeles`, `Etc/GMT+3` | [로컬 시간대 데이터](#time-zone-data-source)에서 가져옵니다. |
| 표준 오프셋 형식 | `+02:30`, `-10:00` | 4.2.0부터 허용되는 오프셋은 사용 맥락에 따라 달라집니다. 아래 표를 참조하세요. |
| 시간대 약어 | `GMT`, `UTC` | `+00:00` 시간대와 같습니다. |
| 시간대 약어 | `CST` | `Asia/Shanghai` 시간대와 같습니다. |
| 한 글자 Z | `Z` | Zulu 시간대를 나타내며 `+00:00` 시간대와 같습니다. |

4.2.0부터 FE와 BE는 숫자 오프셋에 동일한 검증 규칙을 적용합니다. 접두사가 없는 오프셋에 적용되는 규칙은 사용 위치에 따라 다릅니다. 부호와 콜론을 포함한 전체 오프셋 형식을 사용하세요.

| 사용 맥락 | 오프셋 범위 | 예시 및 제한 사항 |
| --- | --- | --- |
| 세션 `time_zone` | `-12:00`부터 `+14:00`까지 | 오프셋이 허용 범위 안에 있으면 분 값은 00부터 59까지 지정할 수 있습니다. `+12:03`은 유효합니다. |
| `DATETIME` 문자열 | `-14:00`부터 `+14:00`까지 | 분 값은 00, 30 또는 45여야 합니다. 초는 지정할 수 없습니다. `+12:03`은 유효하지 않습니다. |
| `TIMESTAMPTZ` 문자열 | `-18:00`부터 `+18:00`까지 | 초를 지정할 수 있습니다. 오프셋의 절댓값이 18시간이면 분과 초가 모두 영이어야 합니다. |

`UTC` 또는 `GMT` 접두사가 붙은 오프셋에는 세션 오프셋의 허용 범위가 적용됩니다.

세션의 `time_zone`을 설정할 때는 `Asia/Shanghai`처럼 지역 이름에 표준 대소문자 표기를 사용하세요. `CST`, `UTC`, `GMT` 등의 별칭은 대소문자를 구분하지 않습니다.

:::caution 참고
구현 방식의 차이로 일부 적재 방식에서는 현재 다른 형식도 지원합니다. **운영 환경에서는 여기에 나열되지 않은 형식에 의존해서는 안 됩니다. 이러한 형식의 동작은 언제든 바뀔 수 있습니다.** 각 릴리스의 변경 로그에서 관련 업데이트를 확인하세요.
:::

## 시간대의 영향 {#effects-of-the-time-zone}

### 함수에 미치는 영향 {#effect-on-functions}

시간대는 `NOW()`, `CURTIME()` 등 시간 함수의 반환값과 `SHOW LOAD`, `SHOW BACKENDS`에 표시되는 시간 값에 영향을 줍니다.

시간 타입 파티션 컬럼에 지정하는 `LESS THAN` 값은 `CREATE TABLE` 문에서 시간대의 영향을 **받지 않습니다**. `DATE`, `DATETIME`, `TIMESTAMP_NS` 타입으로 저장된 데이터의 표시 값도 시간대의 영향을 받지 않습니다.

다음 함수는 시간대의 영향을 받습니다.

| 함수 | 동작 |
| --- | --- |
| `FROM_UNIXTIME` | UTC 타임스탬프를 입력하면 Doris 세션의 `time_zone`으로 지정된 시간대의 날짜와 시간을 반환합니다. 예를 들어 `time_zone`이 `CST`이면 `FROM_UNIXTIME(0)`은 `1970-01-01 08:00:00`을 반환합니다. |
| `UNIX_TIMESTAMP` | 입력한 날짜와 시간을 Doris 세션의 `time_zone`으로 지정된 시간대의 값으로 해석하여 UTC 타임스탬프를 반환합니다. 예를 들어 `time_zone`이 `CST`이면 `UNIX_TIMESTAMP('1970-01-01 08:00:00')`는 `0`을 반환합니다. |
| `CURTIME` | Doris 세션의 `time_zone`으로 지정된 시간대의 현재 시간을 반환합니다. |
| `NOW` | Doris 세션의 `time_zone`으로 지정된 시간대의 현재 날짜와 시간을 반환합니다. |
| `CONVERT_TZ` | 날짜와 시간을 지정한 한 시간대에서 다른 시간대로 변환합니다. |

### 시간 타입에 미치는 영향 {#effect-on-time-types}

#### DATE / DATETIME / TIMESTAMP_NS 타입 {#date--datetime--timestamp_ns-types}

`DATE`, `DATETIME`, `TIMESTAMP_NS` 타입은 데이터 적재 시 시간대 변환을 지원합니다. `TIMESTAMP_NS`는 `DATETIME`과 동일하게 시간대 정보 없이 값을 저장하며, 초의 소수부 아홉 자리를 보존합니다.

- **시간대가 있는 데이터**의 예로 `2020-12-12 12:12:12+08:00`을 적재할 때 Stream Load 헤더 `timezone`의 값이 `+00:00`이면, Doris에 실제로 저장되는 값은 `2020-12-12 04:12:12`입니다.
- **시간대가 없는 데이터**의 예로 `2020-12-12 12:12:12`는 절대 시간으로 취급되며 변환 없이 저장됩니다.

#### TIMESTAMPTZ 타입 {#timestamptz-type}

`TIMESTAMPTZ` 타입도 데이터 적재 시 시간대 변환을 지원합니다. 입력한 시간 값은 모두 UTC(협정 세계시)로 변환되며, 출력할 때는 현재 세션의 시간대가 적용됩니다.

- **시간대가 있는 데이터**의 예로 `2020-12-12 12:12:12+08:00`을 입력하면, Doris는 입력값에 포함된 시간대 정보를 사용해 변환합니다.
- **시간대가 없는 데이터**의 예로 `2020-12-12 12:12:12`를 입력하면, Doris는 현재 세션에 설정된 시간대를 사용해 변환합니다.

현재 세션의 `time_zone`은 `TIMESTAMPTZ` 타입의 출력에 영향을 줍니다. 예를 들어 현재 세션에 `time_zone="+08:00"`이 설정되어 있고 `TIMESTAMPTZ` 값이 `2020-12-12 12:12:12+08:00`이면, `time_zone`을 변경했을 때 출력값도 달라집니다.

```sql
set time_zone = "+08:00";

select * from tz_test;
+---------------------------+
| tz                        |
+---------------------------+
| 2020-12-12 12:12:12+08:00 |
+---------------------------+

set time_zone = "+07:00";

select * from tz_test;
+---------------------------+
| tz                        |
+---------------------------+
| 2020-12-12 11:12:12+07:00 |
+---------------------------+
```

### 서머타임 {#daylight-saving-time}

서머타임은 이름 기반 시간대의 실제 오프셋이 특정 날짜 범위에서 달라지는 제도입니다.

예를 들어 `America/Los_Angeles` 시간대에서는 해마다 서머타임 전환이 한 차례 있으며, 서머타임은 삼월 무렵에 시작해 십일월 무렵에 끝납니다. 삼월에 서머타임이 시작되면 `America/Los_Angeles`의 실제 오프셋이 `-08:00`에서 `-07:00`으로 바뀝니다. 십일월에 서머타임이 끝나면 `-07:00`에서 `-08:00`으로 돌아갑니다.

서머타임을 적용하지 않으려면 `time_zone`을 `-08:00`으로 설정합니다. `America/Los_Angeles`를 지정하면 서머타임 규칙이 적용됩니다.

## 권장 사항 {#best-practices}

### 시간대에 민감한 데이터 처리 {#handling-time-zone-sensitive-data}

<!-- Knowledge type: Best practice -->
<!-- Applicable scenarios: Cross-time-zone data ingestion and queries -->

시간대 관련 문제에는 주로 다음 세 가지 요소가 관여합니다.

1. **클러스터 시간대**는 세션 변수 `time_zone`의 값입니다.
2. **적재 시간대**는 Stream Load, Broker Load 등의 방식으로 데이터를 적재할 때 헤더 `timezone`으로 지정하는 시간대입니다.
3. **데이터 시간대**는 데이터에 포함된 시간대 리터럴입니다. 예를 들어 `+08:00`은 `2023-12-12 08:00:00+08:00`의 시간대 접미사입니다.

현재 Doris는 어느 시간대의 데이터든 적재할 수 있습니다. `DATETIME`, `TIMESTAMP_NS` 등의 시간 타입은 내부에 시간대 정보를 저장하지 않으며, 적재 후 시간대를 변경해도 저장된 데이터는 그대로 유지됩니다. 따라서 Doris에 적재하는 시간 데이터는 두 가지로 나뉩니다.

1. **절대 시간**

    절대 시간은 데이터의 의미가 시간대와 무관한 경우를 말합니다. 이런 데이터는 적재할 때 시간대 접미사를 붙이지 않습니다. 데이터는 입력한 그대로 저장됩니다.

2. **특정 시간대의 시간**

    특정 시간대의 시간은 데이터의 의미가 시간대에 따라 달라지는 경우를 말합니다. 이런 데이터는 적재할 때 해당 시간대의 접미사를 붙입니다. 적재 중에 데이터는 Doris 클러스터의 `time_zone` 또는 Stream Load나 Broker Load의 헤더 `timezone`으로 지정한 시간대로 변환됩니다.

    적재가 끝나면 이 데이터는 적재 시 지정한 시간대의 절대 시간으로 저장됩니다. 데이터의 의미를 유지하려면 이후 적재와 쿼리에서도 같은 시간대를 사용해야 합니다.

#### Insert 문 예시 {#insert-statement-example}

```sql
Doris > select @@time_zone;
+---------------+
| @@time_zone   |
+---------------+
| Asia/Shanghai |
+---------------+

Doris > insert into dt values('2020-12-12 12:12:12+02:00'); --- The ingested data specifies the time zone as +02:00

Doris > select * from dt;
+---------------------+
| dt                  |
+---------------------+
| 2020-12-12 18:12:12 | --- Converted to the Doris cluster time zone Asia/Shanghai. Subsequent ingestion and queries must keep this time zone.
+---------------------+

Doris > set time_zone = 'America/Los_Angeles';

Doris > select * from dt;
+---------------------+
| dt                  |
+---------------------+
| 2020-12-12 18:12:12 | --- If time_zone is changed, the time value does not change, and its meaning at query time becomes inconsistent.
+---------------------+
```

#### Stream Load 예시 {#stream-load-example}

Stream Load, Broker Load 등의 방식으로 데이터를 적재할 때는 헤더 `timezone`을 지정해 시간대를 변환할 수 있습니다. 다음은 그 예시입니다.

```shell
cat dt.csv
2020-12-12 12:12:12+02:00

curl --location-trusted -u root: \
    -H "Expect:100-continue" \
    -H "strict_mode: true" \
    -H "timezone: Asia/Shanghai" \
    -T dt.csv -XPUT \
    http://127.0.0.1:8030/api/test/dt/_stream_load
```

```sql
Doris > select @@time_zone;
+---------------+
| @@time_zone   |
+---------------+
| Asia/Shanghai |
+---------------+

Doris > select * from dt;
+---------------------+
| dt                  |
+---------------------+
| 2020-12-12 18:12:12 | --- Converted to the Doris cluster time zone Asia/Shanghai. Subsequent ingestion and queries must keep this time zone.
+---------------------+
```

:::tip
- Stream Load, Broker Load 등으로 적재할 때는 헤더 `timezone`이 Doris 클러스터의 `time_zone`보다 우선 적용됩니다. 적재 시 두 값이 일치하도록 설정하세요.
- Stream Load, Broker Load 등으로 적재할 때 헤더 `timezone`은 적재 중 데이터 변환에 사용되는 함수에 영향을 줍니다.
- 적재 시 헤더 `timezone`을 지정하지 않으면 현재 클러스터 시간대가 기본값으로 사용됩니다.
:::

#### 권장 사항 요약 {#best-practice-summary}

:::info 권장 사항
1. 클러스터를 사용하기 전에 클러스터가 기준으로 삼을 시간대를 확인해 `time_zone`을 설정하고, 이후에는 변경하지 않습니다.
2. 적재 시 헤더 `timezone`을 클러스터의 `time_zone`과 일치하도록 설정합니다.
3. 절대 시간은 적재할 때 시간대 접미사를 붙이지 않습니다. 시간대 정보가 있는 시간은 적재할 때 해당 시간대의 접미사를 붙입니다. 적재 후 데이터는 Doris의 `time_zone`으로 지정된 시간대로 변환됩니다.
:::

### 서머타임 관련 권장 사항 {#daylight-saving-time-recommendations}

서머타임 시작 및 종료 시각은 [현재 시간대 데이터 소스](#time-zone-data-source)에서 가져오며, 해당 지역에서 올해 공식적으로 확정한 시각과 정확히 일치하지 않을 수 있습니다. 이 데이터는 ICANN에서 관리합니다.

서머타임이 올해의 공식 규칙에 맞게 적용되도록 Doris에서 ICANN이 공개한 최신 시간대 데이터를 사용하세요. 다운로드 방법은 아래를 참조하세요.

## 시간대 정보 업데이트 {#update-time-zone-information}

<!-- Knowledge type: Operational procedure -->
<!-- Applicable scenarios: Time zone data synchronization / IANA tzdata update -->

실제 시간대와 서머타임 정보는 여러 이유로 수시로 바뀝니다. IANA는 이러한 변경 사항을 정기적으로 기록하고 해당 시간대 파일을 업데이트합니다. Doris의 시간대 정보를 최신 IANA 데이터와 일치시키려면 다음 두 가지 방법 중 하나를 사용하세요.

### 방법 1. 패키지 관리자로 업데이트 {#method-1-update-with-a-package-manager}

현재 운영체제에서 사용하는 패키지 관리자에 맞는 명령으로 시간대 데이터를 직접 업데이트합니다.

```shell
# yum
sudo yum update tzdata
# apt
sudo apt update tzdata
```

이 방법으로 업데이트한 데이터는 시스템의 `$TZDIR` 디렉터리(일반적으로 `/usr/share/zoneinfo`)에 있습니다.

### 방법 2. IANA 시간대 데이터베이스 직접 다운로드(권장) {#method-2-pull-the-iana-time-zone-database-directly-recommended}

대부분의 Linux 배포판에서는 패키지 관리자를 통해 최신 tzdata가 제때 반영되지 않습니다. 더 정확한 시간대 데이터가 필요하면 IANA가 정기적으로 공개하는 데이터를 직접 내려받습니다.

```shell
wget https://www.iana.org/time-zones/repository/tzdb-latest.tar.lz
```

그런 다음 압축을 푼 디렉터리의 README에 따라 해당 zoneinfo 데이터를 생성합니다. 생성한 데이터를 `$TZDIR` 디렉터리에 복사하여 기존 파일을 덮어씁니다.

:::caution 중요
BE가 실행되는 머신에서 위 작업을 모두 마친 후 **해당 BE를 재시작해야** 변경 사항이 적용됩니다.
:::

## 자주 묻는 질문 {#faq}

### 질문: `time_zone`을 변경한 후 기존 데이터의 쿼리 결과가 예상과 다르게 바뀌는 이유는 무엇인가요? {#q-after-changing-time_zone-the-query-results-for-existing-data-change-unexpectedly}

`DATETIME`, `TIMESTAMP_NS` 등의 타입은 내부에 시간대 정보를 저장하지 않으며, 적재 후 클러스터 시간대를 변경해도 저장된 값은 바뀌지 않습니다. 사용 전에 클러스터의 시간대를 확인해 `time_zone`을 설정하고, 이후에는 변경하지 마세요.

### 질문: Stream Load로 적재한 데이터의 시간 오프셋이 예상과 다른 이유는 무엇인가요? {#q-the-time-offset-of-stream-load-ingested-data-does-not-match-expectations}

헤더 `timezone`이 클러스터의 `time_zone`과 일치하지 않습니다. 헤더 `timezone`을 클러스터의 `time_zone`과 일치하도록 설정하세요.

### 질문: `NOW()`가 반환하는 시간이 로컬 시간과 다른 이유는 무엇인가요? {#q-the-time-returned-by-now-does-not-match-the-local-time}

클러스터의 `time_zone`이 로컬 시간대와 일치하지 않습니다. `SET global time_zone = 'Asia/Shanghai'`로 조정하세요.

### 질문: 이름 기반 시간대의 서머타임 전환이 올해 규칙과 다른 이유는 무엇인가요? {#q-the-daylight-saving-time-transition-of-a-named-time-zone-does-not-match-the-current-year-rules}

BE가 실행되는 머신의 tzdata가 오래되었습니다. 패키지 관리자를 이용하거나 IANA의 tzdata를 직접 내려받아 업데이트한 다음 BE를 재시작하세요.

### 질문: `America/Los_Angeles`를 사용하고 있지만 서머타임을 적용하고 싶지 않으면 어떻게 하나요? {#q-i-am-using-americalos_angeles-but-do-not-want-to-enable-daylight-saving-time}

이름 기반 시간대에는 서머타임 규칙이 포함됩니다. `-08:00`과 같은 고정 오프셋 형식을 사용하세요.

## 더 읽어보기 {#further-reading}

- 시간대 형식 목록 — [tz 데이터베이스 시간대 목록](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones)
- IANA 시간대 데이터베이스 — [IANA 시간대 데이터베이스](https://www.iana.org/time-zones)
- ICANN 시간대 데이터베이스 — [tz-announce 아카이브](https://mm.icann.org/pipermail/tz-announce/)
