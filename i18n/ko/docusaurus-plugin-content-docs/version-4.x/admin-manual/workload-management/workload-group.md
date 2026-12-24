---
{
    "title": "Workload Group을 사용한 Doris 프로세스 내부 리소스 격리 가이드",
    "sidebar_label": "Workload Group",
    "language": "ko",
    "description": "Workload Group으로 Doris BE 프로세스의 CPU, 메모리, IO 리소스를 세밀하게 격리해 부하가 높은 쿼리가 온라인 서비스에 미치는 영향을 줄이는 방법을 알아봅니다.",
    "keywords": ["Workload Group", "리소스 격리", "CPU 제한", "메모리 제한", "IO 제한", "CGroup", "쿼리 대기열", "워크로드 관리", "Workload Group 구성", "Doris 리소스 관리"]
}
---

<!-- Knowledge type: Architecture decision -->

Workload Group은 Doris 프로세스 내부의 논리적 리소스 격리 메커니즘입니다. BE 프로세스의 CPU, 메모리, IO 리소스를 세밀하게 나누어 서로 다른 업무의 워크로드가 간섭하지 않도록 합니다.

![Workload Group 아키텍처](/images/workload_group_arch.png)

현재 다음 세 가지 유형의 리소스 격리를 지원합니다.

- **CPU 리소스**는 소프트 제한(최소 보장)과 하드 제한(최대 상한)을 지원합니다.
- **메모리 리소스**는 소프트 제한과 하드 제한을 지원합니다.
- **IO 리소스**는 로컬 파일과 원격 파일을 읽을 때 사용하는 IO 대역폭의 제한을 지원합니다.

:::tip 프로세스 내부 격리와 프로세스 간 격리

Workload Group은 프로세스 내부에서 리소스를 격리합니다. Resource Group과 Compute Group은 프로세스 간에 리소스를 격리합니다.

1. **프로세스 내부 격리**에서는 공유 캐시와 RPC 스레드 풀 같은 공용 구성 요소를 격리할 수 없습니다. 부하가 높은 작업이 부하가 낮은 작업의 지연 시간에 영향을 줄 수 있지만, 별도의 제어가 없을 때보다 그 영향이 크게 줄어듭니다.
2. **선택 기준**은 허용 가능한 지연 시간과 비용입니다. 어느 정도의 지연을 감수할 수 있고 비용을 줄이는 것이 중요하다면 Workload Group을 선택합니다. 완전한 격리가 필요하고 추가 비용을 감수할 수 있다면 Resource Group 또는 Compute Group을 선택해 우선순위가 높은 워크로드를 전용 BE 노드에 배치합니다.

:::

## 버전별 변경 사항 {#version-notes}

<!-- Knowledge type: Configuration parameters -->

| 버전 | 설명 |
|---------|-------------|
| Doris 2.0 | Workload Group이 도입되었습니다. CGroup에 의존하지 않습니다. |
| Doris 2.1 | Workload Group에 CGroup이 필요합니다. 시스템이 삭제할 수 없는 `normal` 그룹을 자동으로 생성합니다. |
| Doris 4.0 | CPU 소프트 제한과 하드 제한은 각각 `min_cpu_percent`와 `max_cpu_percent`로, 메모리 소프트 제한과 하드 제한은 각각 `min_memory_percent`와 `max_memory_percent`로 통합되었습니다. |

**업그레이드 참고 사항**

- **1.2 → 2.0** 업그레이드에서는 클러스터 전체를 업그레이드한 뒤 Workload Group을 활성화하는 것이 좋습니다. 일부 팔로워 FE 노드만 업그레이드하면 나머지 노드에 메타데이터가 없어 쿼리가 실패할 수 있습니다.
- **2.0 → 2.1** 업그레이드에서는 CGroup 환경을 먼저 구성한 뒤 2.1 버전으로 업그레이드합니다.

**2.x / 3.x Workload Group 속성을 4.x로 마이그레이션**

이전 버전의 다음 속성은 `CREATE WORKLOAD GROUP`과 `ALTER WORKLOAD GROUP`에서 더 이상 사용할 수 없습니다. 업그레이드할 때 스크립트와 예제도 수정합니다.

| 이전 속성 | 4.x 구성 방법 |
| --- | --- |
| `cpu_share` | CPU 최소 보장 비율은 `min_cpu_percent`로 설정합니다. 기존 값은 상대 가중치이므로 그대로 복사하지 말고 워크로드에 맞는 백분율을 정합니다. |
| `cpu_hard_limit` | CPU 상한은 `max_cpu_percent`로 설정합니다. |
| `memory_limit`, `enable_memory_overcommit` | 메모리 최소 보장 비율과 상한은 `min_memory_percent`와 `max_memory_percent`로 설정합니다. 메모리 초과 할당을 위한 별도 스위치는 없습니다. |
| `spill_threshold_low_watermark`, `spill_threshold_high_watermark` | `memory_low_watermark`와 `memory_high_watermark`를 사용합니다. |
| `tag` | 그룹은 `FOR <compute_group>` 절로 바인딩합니다. `tag` 속성은 더 이상 사용하지 않습니다. 비클라우드 모드에서는 이 절이 리소스 그룹을 지정합니다. |

기존 메타데이터는 시스템에서 읽어 들일 때 변환됩니다. 메모리 초과 할당을 활성화한 그룹은 `max_memory_percent = 100%`로 변환되며, `min_memory_percent`의 기본값은 `0%`입니다. 기존 메모리 비율은 최소 보장 비율로 승계되지 않습니다. 업그레이드 후 `SHOW WORKLOAD GROUPS`로 구성을 확인하고 워크로드에 맞게 최소 보장 비율, 상한, 워터마크를 명시적으로 설정합니다.

BE 설정 `mem_limit`과 쿼리 세션 변수 `exec_mem_limit`은 계속 사용할 수 있습니다. 각각 프로세스 메모리와 쿼리 메모리를 제어하며, 삭제된 Workload Group 속성 `memory_limit`과는 별개입니다.

## 주요 속성 {#core-properties}

<!-- Knowledge type: Configuration parameters -->

### CPU 리소스 매개변수 {#cpu-resource-parameters}

| 매개변수 | 값 범위 | 설명 |
|-----------|-------------|-------------|
| `min_cpu_percent` | [0%, 100%] | 이 Workload Group에 예약되는 최소 CPU 대역폭입니다. CPU 경합이 발생하면 다른 그룹이 이 대역폭을 선점할 수 없습니다. 리소스가 유휴 상태라면 이 그룹이 설정값보다 더 많은 대역폭을 사용할 수 있습니다. |
| `max_cpu_percent` | [1%, 100%] | 이 Workload Group의 CPU 대역폭 상한입니다. 현재 CPU 사용률과 관계없이 이 그룹의 CPU 사용률은 이 값을 넘지 않습니다. |

같은 컴퓨트 그룹(비클라우드 모드에서는 리소스 그룹)에 속한 Workload Group의 `min_cpu_percent` 합계는 100%를 넘을 수 없으며, `min_cpu_percent`는 `max_cpu_percent`보다 클 수 없습니다.

`min_cpu_percent`의 기본값은 `0%`이고 `max_cpu_percent`의 기본값은 `100%`입니다.

**구성 예시**로, CPU 사용량이 많은 영업 부서와 마케팅 부서가 같은 Doris 인스턴스를 공유한다고 가정합니다. 우선순위가 높은 영업 부서의 Workload Group에 40%를 `min_cpu_percent`로 할당하고, 우선순위가 낮은 마케팅 부서의 Workload Group에 30%를 `max_cpu_percent`로 설정하면 영업 업무에 필요한 CPU 리소스를 안정적으로 확보할 수 있습니다.

### 메모리 리소스 매개변수 {#memory-resource-parameters}

| 매개변수 | 값 범위 | 설명 |
|-----------|-------------|-------------|
| `min_memory_percent` | [0%, 100%] | 이 Workload Group에 예약되는 최소 메모리 비율입니다. 메모리가 부족하면 시스템은 이 값에 따라 메모리를 할당합니다. 필요하면 일부 쿼리를 종료해 메모리를 확보하고 다른 그룹에도 충분한 가용 메모리를 보장합니다. |
| `max_memory_percent` | [1%, 100%] | 이 Workload Group의 메모리 상한입니다. 쿼리가 사용하는 메모리가 이 값을 넘으면 디스크 스필이 시작되거나 쿼리가 종료됩니다. |

같은 컴퓨트 그룹(비클라우드 모드에서는 리소스 그룹)에 속한 Workload Group의 `min_memory_percent` 합계는 100%를 넘을 수 없으며, `min_memory_percent`는 `max_memory_percent`보다 클 수 없습니다.

`min_memory_percent`의 기본값은 `0%`이고 `max_memory_percent`의 기본값은 `100%`입니다. 두 비율은 모두 BE 프로세스 메모리 상한을 기준으로 합니다. 이 상한을 결정하는 `mem_limit`는 `be.conf`에서 설정합니다. 그룹별 `max_memory_percent`의 합계는 100%를 넘을 수 있지만, 사용 가능한 물리 메모리의 양은 그대로입니다.

### 기타 속성 {#other-properties}

| 속성 이름 | 데이터 유형 | 기본값 | 값 범위 | 설명 |
|---------------|-----------|---------------|-------------|-------------|
| `max_concurrency` | 정수 | 2147483647 | [0, 2147483647] | 동시에 실행할 수 있는 최대 쿼리 수입니다. 기본적으로 제한이 없습니다. 실행 중인 쿼리 수가 상한에 도달하면 새 쿼리는 대기열 처리 로직을 따릅니다. |
| `max_queue_size` | 정수 | 0 | [0, 2147483647] | 쿼리 대기열의 길이입니다. 기본값인 0에서는 쿼리를 대기열에 넣지 않습니다. 대기열이 가득 차면 새 쿼리는 즉시 실패합니다. |
| `queue_timeout` | 정수 | 0 | [0, 2147483647] | 대기열 타임아웃입니다. 단위는 밀리초입니다. 기본값인 0에서는 쿼리 타임아웃을 사용합니다. 양수로 설정하면 설정값과 쿼리 타임아웃 중 더 작은 값을 사용합니다. 기본값을 사용해도 대기열 자체는 비활성화되지 않습니다. 대기열을 사용할 수 있는지는 `max_queue_size`로 결정합니다. |
| `scan_thread_num` | 정수 | -1 | -1 / [1, 2147483647] | 현재 Workload Group이 스캔에 사용하는 스레드 수입니다. -1로 설정하면 `doris_scanner_thread_pool_thread_num`이 양수일 때 BE가 해당 값을 사용하고, 그 외에는 CPU 코어 수를 기준으로 기본값을 결정합니다. |
| `max_remote_scan_thread_num` | 정수 | -1 | -1 / [1, 2147483647] | 외부 데이터 소스를 읽는 스캔 스레드 풀의 최대 스레드 수입니다. -1로 설정하면 BE가 자체적으로 결정하며, 일반적으로 코어 수를 기준으로 합니다. |
| `min_remote_scan_thread_num` | 정수 | -1 | -1 / [1, 2147483647] | 외부 데이터 소스를 읽는 스캔 스레드 풀의 최소 스레드 수입니다. -1로 설정하면 BE가 자체적으로 결정하며, 일반적으로 코어 수를 기준으로 합니다. |
| `read_bytes_per_second` | 정수 | -1 | -1 / [1, 9223372036854775807] | Doris 내부 테이블을 읽을 때의 최대 IO 처리량(바이트/초)입니다. 기본값은 -1이며 제한이 없음을 뜻합니다. 이 값은 디스크가 아닌 디렉터리 단위로 적용되며, 스필 파일이 저장되는 디렉터리도 이 제한을 받습니다. |
| `remote_read_bytes_per_second` | 정수 | -1 | -1 / [1, 9223372036854775807] | Doris 외부 테이블을 읽을 때의 최대 IO 처리량(바이트/초)입니다. 기본값은 -1이며 제한이 없음을 뜻합니다. |
| `memory_low_watermark` | 정수 백분율 | 75% | [1%, 100%] | `max_memory_percent`로 산정한 그룹 메모리 상한을 기준으로 한 하한 워터마크입니다. 메모리 사용량이 이 값을 넘으면 쿼리가 저메모리 모드로 전환됩니다. |
| `memory_high_watermark` | 정수 백분율 | 85% | [1%, 100%] | 그룹 메모리 상한을 기준으로 한 상한 워터마크입니다. 메모리 압력을 제어하고 쿼리 메모리를 할당할 때 사용합니다. |
| `slot_memory_policy` | 문자열 | none | none / fixed / dynamic | 슬롯을 기준으로 쿼리 메모리를 할당하는 정책입니다. 자세한 내용은 [디스크 스필](./spill-disk)을 참조하세요. |

`memory_low_watermark`는 `memory_high_watermark`를 넘을 수 없습니다. 원격 스캔의 최소 및 최대 스레드 수에는 둘 다 -1을 지정하거나 둘 다 양수를 지정해야 하며, 최솟값은 최댓값을 넘을 수 없습니다.

## Workload Group 구성 {#configure-workload-group}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Pre-deployment check / Environment acceptance -->

### 1단계 CGroup 환경 구성 {#step-1-configure-the-cgroup-environment}

Workload Group은 CGroup 구성 요소를 사용해 CPU를 관리합니다. 메모리와 IO 리소스만 관리하려면 이 단계를 건너뛸 수 있습니다.

**1. CGroup 버전 확인**

```shell
cat /proc/filesystems | grep cgroup
nodev	cgroup
nodev	cgroup2
nodev	cgroupfs
```

출력에 `cgroup`이 있으면 CGroup V1이 설치된 것이고, `cgroup2`가 있으면 CGroup V2가 설치된 것입니다.

**2. 현재 적용 중인 버전 확인**

```shell
# If this path exists, the currently effective version is CGroup V1
/sys/fs/cgroup/cpu/

# If this path exists, the currently effective version is CGroup V2
/sys/fs/cgroup/cgroup.controllers
```

**3. CGroup 경로 아래에 doris 디렉터리 생성**

```shell
# CGroup V1: create under the cpu directory
mkdir /sys/fs/cgroup/cpu/doris

# CGroup V2: create under the cgroup directory
mkdir /sys/fs/cgroup/doris
```

**4. BE 프로세스에 읽기, 쓰기, 실행 권한 부여**

```shell
# CGroup V1
chmod 770 /sys/fs/cgroup/cpu/doris
chown -R doris:doris /sys/fs/cgroup/cpu/doris

# CGroup V2
chmod 770 /sys/fs/cgroup/doris
chown -R doris:doris /sys/fs/cgroup/doris
```

**5. CGroup V2 추가 작업(V1에서는 생략)**

프로세스를 CGroup 디렉터리 간에 이동할 수 있도록 루트 디렉터리의 `cgroup.procs` 파일 권한을 변경합니다.

```shell
chmod a+w /sys/fs/cgroup/cgroup.procs
```

doris 디렉터리에 CPU 컨트롤러가 활성화되어 있는지 확인합니다. `doris/cgroup.controllers`에 `cpu`가 없으면 다음 명령으로 활성화합니다.

```shell
# After successful execution, a cpu.max file appears under the doris directory, and the output of cgroup.controllers includes cpu
# If it fails, the parent directory has not enabled the cpu controller either; enable it for the parent directory first
echo +cpu > ../cgroup.subtree_control
```

**6. BE 설정에서 CGroup 경로 지정**

```shell
# CGroup V1
doris_cgroup_cpu_path = /sys/fs/cgroup/cpu/doris

# CGroup V2
doris_cgroup_cpu_path = /sys/fs/cgroup/doris
```

**7. BE 재시작**

재시작 후 `add thread xxx to group` 메시지가 `be.INFO` 로그에 나타나면 구성이 완료된 것입니다.

:::tip CGroup 사용 시 참고 사항

1. 머신당 BE 인스턴스를 하나만 배포하는 것이 좋습니다. 현재 Workload Group은 한 머신에 여러 BE를 배포하는 구성을 지원하지 않습니다.
2. 머신을 재부팅하면 CGroup 경로 아래의 설정이 초기화됩니다. 설정을 유지하려면 디렉터리 생성과 권한 부여 작업을 systemd 시스템 서비스로 등록해 재부팅할 때마다 자동으로 실행되도록 구성합니다.
3. 컨테이너에서 CGroup을 사용하려면 컨테이너에 호스트를 조작할 수 있는 권한이 있어야 합니다.

:::

#### 컨테이너에서 Workload Group 사용 {#using-workload-group-in-containers}

<!-- Knowledge type: Operational steps -->

Workload Group은 CGroup을 기반으로 CPU를 관리합니다. 컨테이너에서 사용하려면 Doris 프로세스가 호스트의 CGroup 파일을 읽고 쓸 수 있도록 컨테이너를 특권 모드로 시작합니다.

컨테이너 내부에서는 컨테이너에 할당된 CPU 리소스를 다시 나눕니다. 예를 들어 호스트에 코어가 64개 있고 컨테이너에 코어 8개가 할당되며 Workload Group의 CPU 하드 제한이 50%라면, 실제로 사용할 수 있는 코어는 4개(코어 8개 × 50%)입니다.

Workload Group의 메모리 및 IO 관리는 Doris 내부에서 구현되며 외부 구성 요소에 의존하지 않습니다. 컨테이너와 물리 머신에서 사용 방법은 같습니다. Kubernetes에서 Doris를 사용한다면 하위 계층의 권한 설정을 대신 처리하는 Doris Operator로 배포하는 것이 좋습니다.

### 2단계 Workload Group 생성 {#step-2-create-a-workload-group}

<!-- Knowledge type: Operational steps -->

```sql
CREATE WORKLOAD GROUP IF NOT EXISTS g1
PROPERTIES (
    "min_cpu_percent" = "10%"
);
```

이 예제에서는 최소 CPU 리소스 비율을 10%로 설정합니다. 2.1 버전부터는 시스템이 삭제할 수 없는 `normal` 그룹을 자동으로 생성합니다.

:::caution 클라우드 모드에서는 컴퓨트 그룹을 명시해야 합니다
이 문서의 모든 CREATE / ALTER / DROP WORKLOAD GROUP 예제는 `FOR <compute_group>` 절을 생략합니다. 예제를 그대로 실행할 수 있는 환경은 **비클라우드(스토리지와 컴퓨팅이 결합된) 모드**이며, 이 경우 기본 리소스 그룹에 적용됩니다.

**클라우드(스토리지와 컴퓨팅이 분리된) 모드에서는 `FOR <compute_group>` 절을 명시해야 합니다**. 이 절을 생략하면 문이 실패하며 다음 오류가 발생합니다. `Must specify compute group via 'FOR <compute_group>' in cloud mode.` 자세한 내용은 [Workload Group을 Compute Group에 바인딩](./workload-group-bind-compute-group)을 참조하세요.
:::

전체 구문은 [CREATE-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-GROUP)을 참조하세요.

### 3단계 사용자에게 권한을 부여하고 Workload Group 바인딩 {#step-3-grant-permissions-to-a-user-and-bind-the-workload-group}

<!-- Knowledge type: Operational steps -->

**사용자 권한 확인**

`information_schema.workload_groups` 시스템 테이블을 쿼리하면 현재 사용자가 사용할 권한이 있는 Workload Group이 반환됩니다.

```sql
SELECT name FROM information_schema.workload_groups;
+--------+
| name   |
+--------+
| normal |
| g1     |
+--------+
```

**권한 부여**

사용자에게 대상 Workload Group이 표시되지 않으면 관리자 계정으로 GRANT 문을 실행합니다.

```sql
GRANT USAGE_PRIV ON WORKLOAD GROUP 'g1' TO 'user_1'@'%';
```

권한 부여에 관한 자세한 내용은 [GRANT-TO](../../sql-manual/sql-statements/account-management/GRANT-TO)를 참조하세요.

**바인딩 방법**

다음 두 가지 바인딩 방법을 지원합니다. 세션 변수가 사용자 속성보다 우선합니다.

| 바인딩 방법 | 명령 | 설명 |
|----------------|---------|-------------|
| 사용자 속성(지속 적용) | `SET PROPERTY 'default_workload_group' = 'g1';` | 사용자가 기본적으로 사용하는 Workload Group입니다. 값을 비워 둘 수 없습니다. |
| 세션 변수(일시 적용) | `SET workload_group = 'g1';` | 현재 세션에서만 적용되며, 기본적으로 비어 있습니다. |

## Workload Group 관리 {#manage-workload-group}

<!-- Knowledge type: Operational steps -->

### Workload Group 조회 {#view-workload-group}

**방법 1. SHOW 문 실행**

```sql
SHOW WORKLOAD GROUPS;
```

자세한 내용은 [SHOW-WORKLOAD-GROUPS](../../sql-manual/sql-statements/cluster-management/compute-management/SHOW-WORKLOAD-GROUPS)를 참조하세요.

**방법 2. 시스템 테이블 쿼리**

```sql
SELECT name, min_cpu_percent FROM information_schema.workload_groups WHERE name = 'g1';
+------+-----------------+
| name | min_cpu_percent |
+------+-----------------+
| g1   | 10%             |
+------+-----------------+
```

### Workload Group 수정 {#modify-workload-group}

```sql
ALTER WORKLOAD GROUP g1 PROPERTIES('min_cpu_percent' = '20%');

SELECT min_cpu_percent FROM information_schema.workload_groups WHERE name = 'g1';
+-----------------+
| min_cpu_percent |
+-----------------+
| 20%             |
+-----------------+
```

자세한 내용은 [ALTER-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-GROUP)을 참조하세요.

### Workload Group 삭제 {#drop-workload-group}

```sql
DROP WORKLOAD GROUP g1;
```

자세한 내용은 [DROP-WORKLOAD-GROUP](../../sql-manual/sql-statements/cluster-management/compute-management/DROP-WORKLOAD-GROUP)을 참조하세요.

## 제한 효과 검증 {#effect-verification}

<!-- Knowledge type: Operational steps -->
<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

다음 단계에서는 ClickBench로 제한 효과를 검증하는 방법을 보여 줍니다. 아래의 CPU 및 IO 측정값은 이전 테스트의 결과이며, 실제 결과는 테스트 환경에 따라 달라집니다.

### 메모리 하드 제한 효과 검증 {#verify-the-memory-hard-limit-effect}

비정형 쿼리의 메모리 사용량은 예측하기 어려울 수 있습니다. `max_memory_percent`를 설정하면 각 BE에서 해당 Workload Group에 집계되는 메모리 사용량에 상한을 둘 수 있습니다. 메모리 압력이 높아지면 디스크 스필이 활성화된 경우 이를 지원하는 연산자가 스필을 수행할 수 있으며, 메모리를 회수할 수 없으면 쿼리가 취소될 수 있습니다.

**메모리 하드 제한을 별도로 설정하지 않은 경우**

이 경우에는 기본값인 `max_memory_percent = 100%`를 사용하며 그룹에 더 낮은 상한을 별도로 설정하지 않습니다. BE 프로세스와 쿼리의 메모리 제한은 계속 적용됩니다.

1. 테스트 환경에서 그룹을 만들고 각 부하 테스트 연결을 해당 그룹에 바인딩합니다. 아래 예제에서는 비클라우드 모드의 관리자 계정을 사용합니다. 클라우드 모드에서는 각 CREATE / ALTER 문에 `FOR <compute_group>`을 추가하고 테스트 연결에서 해당 컴퓨트 그룹을 사용합니다.

    ```sql
    CREATE WORKLOAD GROUP g2 PROPERTIES (
        'min_memory_percent' = '0%',
        'max_memory_percent' = '100%'
    );
    SET workload_group = 'g2';
    ```

2. 동시 연결 3개에서 ClickBench q29를 실행합니다. 각 연결에서 `g2`를 사용하고 BE별 그룹 메모리 사용량을 기록합니다.

    ```sql
    SELECT u.BE_ID, u.WORKLOAD_GROUP_ID,
           u.MEMORY_USAGE_BYTES / 1024 / 1024 AS wg_mem_used_mb
    FROM information_schema.workload_group_resource_usage u
    JOIN information_schema.workload_groups g ON u.WORKLOAD_GROUP_ID = g.ID
    WHERE g.NAME = 'g2' AND g.COMPUTE_GROUP = 'default';
    ```

    클라우드 모드에서는 `default`를 컴퓨트 그룹 이름으로 바꿉니다. 프로세스 RSS에는 공유 캐시, 메타데이터, 기타 구성 요소의 메모리도 포함되므로 일반적으로 개별 그룹에 집계되는 메모리 사용량보다 큽니다.

**메모리 하드 제한을 설정한 경우**

1. 그룹 상한을 BE 프로세스 메모리 상한의 1%로 설정합니다. 최소 보장 비율이 새 상한을 넘지 않도록 0%로 설정합니다.

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES (
        'min_memory_percent' = '0%',
        'max_memory_percent' = '1%'
    );
    SHOW WORKLOAD GROUPS LIKE 'g2';
    ```

2. 같은 워크로드와 모니터링 쿼리를 다시 실행합니다. 바이트 단위의 그룹 상한은 `1% x BE process memory limit`으로 계산합니다. 프로세스 상한을 결정하는 `mem_limit`는 `be.conf`에서 설정합니다. 예를 들어 프로세스 상한이 100 GiB이면 해당 BE에서 이 그룹의 상한은 1 GiB입니다. 메모리 워터마크에 따라 상한에 도달하기 전에 제어가 이루어질 수 있으며, 샘플링과 메모리 회수에는 시간이 걸립니다.

3. 메모리 사용량, 쿼리 결과, `be.INFO` 로그를 확인합니다. 쿼리와 스필 설정에 따라 디스크 스필이 발생하거나 메모리 제한 오류로 쿼리가 실패할 수 있습니다. 메모리 사용량이 항상 1.5 GB이거나 특정 오류 메시지가 표시되는 것은 아닙니다. 실제 결과는 BE 메모리 상한, 쿼리, 동시 실행 수, 버전에 따라 달라집니다.

:::tip 권장 구성

메모리 상한이 낮으면 많은 쿼리가 실패할 수 있습니다. 운영 환경에서는 적절한 `max_memory_percent`를 쿼리 대기열 및 디스크 스필과 함께 사용해 메모리 압력을 제어하면서 쿼리 성공률을 유지합니다.

:::

### CPU 하드 제한 효과 검증 {#verify-the-cpu-hard-limit-effect}

Doris의 대표적인 워크로드는 세 가지로 나뉩니다. 각 유형의 권장 구성은 다음과 같습니다.

| 워크로드 유형 | 특성 | 권장 구성 |
|---------------|-----------------|---------------------------|
| 핵심 보고서 쿼리 | CPU 사용량이 많고 높은 가용성이 필요함 | CPU 소프트 제한을 사용하고 우선순위를 높게 설정 |
| 비정형 쿼리 | 실행되는 SQL이 일정하지 않고 리소스 사용량을 예측하기 어려움 | CPU 하드 제한을 사용하고 상한을 낮게 설정 |
| ETL 쿼리 | 실행되는 SQL이 고정되어 있고 리소스 사용량이 간헐적으로 급증함 | CPU 하드 제한으로 온라인 서비스에 미치는 영향 방지 |

BE의 CPU가 포화되면 RPC 구성 요소 등 내부 구성 요소에서 사용할 수 있는 CPU가 줄어들고, 클러스터 전체의 가용성이 눈에 띄게 떨어집니다. 따라서 **운영 환경에서는 CPU 하드 제한을 권장합니다**.

**테스트 환경**은 96코어 머신에 FE 1개와 BE 1개를 배치한 구성입니다. 데이터 세트는 ClickBench이며, 테스트 SQL은 q29입니다.

메모리 테스트에서 만든 `g2`를 재사용한다면 1% 메모리 상한이 CPU 테스트에 영향을 주지 않도록 메모리 상한을 복원하고 CPU 설정을 초기화합니다.

```sql
ALTER WORKLOAD GROUP g2 PROPERTIES (
    'max_memory_percent' = '100%',
    'min_cpu_percent' = '0%',
    'max_cpu_percent' = '100%'
);
```

1. jmeter로 쿼리 3개를 동시에 실행해 BE 프로세스의 CPU 사용률을 높입니다. top 명령에 표시되는 CPU 사용률은 7600%로, 약 76개 코어에 해당합니다.

    ![제한 변경 전 Workload Group의 CPU 사용률](/images/workload-management/use_wg_cpu_1.png)

2. Workload Group의 CPU 하드 제한을 10%로 변경합니다.

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES('max_cpu_percent' = '10%');
    ```

3. 부하 테스트를 다시 실행합니다. 프로세스가 사용할 수 있는 코어는 약 9~10개로, 전체 코어의 10%에 해당합니다.

    ![제한 변경 후 Workload Group의 CPU 사용률](/images/workload-management/use_wg_cpu_2.png)

4. 시스템 테이블에서 CPU 사용률이 10% 정도로 제한되는지 확인합니다.

    ```sql
    SELECT CPU_USAGE_PERCENT FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +-------------------+
    | CPU_USAGE_PERCENT |
    +-------------------+
    |              9.57 |
    +-------------------+
    1 row in set (0.02 sec)
    ```

:::tip 참고 사항

1. 지연 시간에 민감한 환경에서 가용성을 확보하려면 같은 컴퓨트 그룹(비클라우드 모드에서는 리소스 그룹)에 속한 Workload Group의 CPU 설정값 합계를 100% 미만으로 두어 다른 구성 요소가 사용할 CPU를 남겨 두는 것이 좋습니다. 지연 시간이 중요하지 않고 리소스 활용률을 극대화하려면 합계를 100%로 설정할 수 있습니다.
2. FE가 Workload Group 메타데이터를 BE에 동기화하는 주기는 30초입니다. 변경 사항이 적용되기까지 최대 30초가 걸릴 수 있습니다.

:::

:::tip 고처리량 데이터 적재 시 참고 사항

쿼리 워크로드로 CPU 하드 제한을 테스트하면 더 정확한 결과를 얻을 수 있습니다. 처리량이 높은 데이터 적재 작업은 Compaction을 유발할 수 있습니다. 현재 Workload Group은 Compaction 워크로드를 관리하지 않으므로 측정값이 Workload Group의 설정값을 넘을 수 있습니다.

:::

### 로컬 IO 하드 제한 효과 검증 {#verify-the-local-io-hard-limit-effect}

OLAP 시스템에서 ETL 작업이나 대규모 비정형 쿼리를 실행할 때 여러 스레드가 여러 디스크 파일을 병렬로 스캔하면 디스크 IO가 크게 늘어나 다른 온라인 쿼리에 영향을 줍니다. 오프라인 ETL 작업에 IO 대역폭 상한을 설정하면 온라인 보고서 생성과 분석에 미치는 영향을 줄일 수 있습니다.

**테스트 환경**은 96코어 머신에 FE 1개와 BE 1개를 배치한 구성입니다. 데이터 세트는 ClickBench입니다.

**IO 하드 제한을 설정하지 않은 경우**

1. 캐시를 비활성화합니다.

    ```sql
    -- Clear the operating system cache
    sync; echo 3 > /proc/sys/vm/drop_caches

    -- Disable the BE page cache
    disable_storage_page_cache = true
    ```

2. ClickBench 테이블 전체를 스캔하는 쿼리를 하나만 실행합니다.

    ```sql
    SET dry_run_query = true;
    SELECT * FROM hits.hits;
    ```

3. 시스템 테이블을 쿼리하면 최대 처리량이 약 3 GB/s로 표시됩니다.

    ```sql
    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 1146.6208400726318 |
    +--------------------+
    1 row in set (0.03 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 3496.2762966156006 |
    +--------------------+
    1 row in set (0.04 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 2192.7690029144287 |
    +--------------------+
    1 row in set (0.02 sec)
    ```

4. pidstat 명령으로 프로세스의 IO를 확인합니다. 첫 번째 열은 프로세스 ID이고 두 번째 열은 읽기 IO 처리량(KB/s)입니다. 제한이 없을 때 최대 처리량은 약 2 GB/s입니다.

    ![제한 적용 전 로컬 읽기 IO 처리량](/images/workload-management/use_wg_io_1.png)

**IO 하드 제한을 설정한 경우**

1. 캐시를 비활성화합니다.

    ```sql
    -- Clear the operating system cache
    sync; echo 3 > /proc/sys/vm/drop_caches

    -- Disable the BE page cache
    disable_storage_page_cache = true
    ```

2. 최대 읽기 처리량을 100 MB/s로 제한합니다.

    ```sql
    ALTER WORKLOAD GROUP g2 PROPERTIES('read_bytes_per_second' = '104857600');
    ```

3. 시스템 테이블에서 최대 IO 처리량이 약 98 MB/s로 제한된 것을 확인할 수 있습니다.

    ```sql
    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 97.94296646118164  |
    +--------------------+
    1 row in set (0.03 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 98.37584781646729  |
    +--------------------+
    1 row in set (0.04 sec)

    SELECT LOCAL_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS mb_per_sec FROM workload_group_resource_usage WHERE WORKLOAD_GROUP_ID = 11201;
    +--------------------+
    | mb_per_sec         |
    +--------------------+
    | 98.06641292572021  |
    +--------------------+
    1 row in set (0.02 sec)
    ```

4. pidstat 도구에서 프로세스의 최대 IO 처리량이 약 131 MB/s인 것을 확인합니다.

    ![제한 적용 후 로컬 읽기 IO 처리량](/images/workload-management/use_wg_io_2.png)

:::tip 참고 사항

1. 시스템 테이블의 `LOCAL_SCAN_BYTES_PER_SECOND`는 프로세스 단위의 집계값입니다. 파일 경로를 12개 구성한 경우 이 값은 12개 경로의 IO 처리량 중 최댓값입니다. 경로별 IO 처리량은 Grafana에서 확인할 수 있습니다.
2. 운영체제와 Doris의 페이지 캐시 때문에 Linux IO 모니터링 스크립트의 측정값은 대체로 시스템 테이블의 값보다 낮습니다.

:::

### 원격 IO 하드 제한 효과 검증 {#verify-the-remote-io-hard-limit-effect}

BrokerLoad와 S3Load는 대량의 데이터를 일괄 적재할 때 흔히 사용하는 방법입니다. Doris가 여러 스레드로 HDFS/S3에서 데이터를 병렬로 가져오면 외부 스토리지에 큰 부하가 발생해 다른 작업의 안정성에 영향을 줍니다. 원격 IO 대역폭에 상한을 설정하면 데이터 적재가 다른 업무에 미치는 영향을 줄일 수 있습니다.

**테스트 환경**은 코어 16개와 메모리 64 GB가 있는 머신 한 대에 FE 1개와 BE 1개를 배치한 구성입니다. 테스트 데이터는 ClickBench 데이터 세트에서 가져온 천만 행(10 million)이며, S3에 업로드한 상태입니다.

스키마 정보를 확인합니다.

```sql
DESC FUNCTION s3 (
    "URI" = "https://bucketname/1kw.tsv",
    "s3.access_key" = "ak",
    "s3.secret_key" = "sk",
    "format" = "csv",
    "use_path_style" = "true"
);
```

**원격 읽기 IO를 제한하지 않은 경우**

1. 테이블 전체를 스캔하는 쿼리를 하나만 실행합니다.

    ```sql
    -- Set to scan data only, do not return results
    SET dry_run_query = true;

    SELECT * FROM s3(
        "URI" = "https://bucketname/1kw.tsv",
        "s3.access_key" = "ak",
        "s3.secret_key" = "sk",
        "format" = "csv",
        "use_path_style" = "true"
    );
    ```

2. 시스템 테이블에 표시되는 원격 IO 처리량은 약 837 MB/s입니다. 실제 처리량은 BE와 외부 스토리지 사이의 대역폭에 따라 달라집니다.

    ```sql
    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     837 |
    +---------+
    1 row in set (0.104 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     867 |
    +---------+
    1 row in set (0.070 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     867 |
    +---------+
    1 row in set (0.186 sec)
    ```

3. `sar -n DEV 1 3600`으로 머신의 네트워크 대역폭을 확인합니다. 첫 번째 열은 초당 수신한 데이터양(KB/s)입니다. 머신 전체의 최대 네트워크 대역폭은 약 1033 MB/s입니다.

    ![제한 적용 전 원격 읽기 시 네트워크 대역폭](/images/workload-management/use_wg_rio_1.png)

**원격 읽기 IO를 제한한 경우**

1. 원격 읽기 IO 처리량을 100 MB/s로 제한합니다.

    ```sql
    ALTER WORKLOAD GROUP normal PROPERTIES('remote_read_bytes_per_second' = '104857600');
    ```

2. 테이블 전체를 스캔하는 쿼리를 하나만 실행합니다.

    ```sql
    SET dry_run_query = true;

    SELECT * FROM s3(
        "URI" = "https://bucketname/1kw.tsv",
        "s3.access_key" = "ak",
        "s3.secret_key" = "sk",
        "format" = "csv",
        "use_path_style" = "true"
    );
    ```

3. 시스템 테이블에서 원격 읽기 IO 처리량이 약 100 MB/s로 제한된 것을 확인할 수 있습니다. 알고리즘 특성상 처리량은 변동하며, 일시적으로 급증할 수 있습니다.

    ```sql
    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |      56 |
    +---------+
    1 row in set (0.010 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     131 |
    +---------+
    1 row in set (0.009 sec)

    SELECT CAST(REMOTE_SCAN_BYTES_PER_SECOND / 1024 / 1024 AS INT) AS read_mb FROM information_schema.workload_group_resource_usage;
    +---------+
    | read_mb |
    +---------+
    |     111 |
    +---------+
    1 row in set (0.009 sec)
    ```

4. `sar -n DEV 1 3600`으로 NIC의 수신 트래픽을 확인합니다. 첫 번째 열은 초당 수신한 데이터양입니다. 최댓값이 약 207 MB/s로 낮아져 IO 제한이 적용된 것을 확인할 수 있습니다. sar 명령은 머신 전체의 트래픽을 보여 주므로 일반적으로 Doris의 통계값보다 큽니다.

    ![제한 적용 후 원격 읽기 시 네트워크 대역폭](/images/workload-management/use_wg_rio_2.png)

## 자주 묻는 질문 {#faq}

<!-- Knowledge type: Configuration parameters -->
<!-- Applicable scenarios: Troubleshooting / Performance tuning -->

### Q. CPU 하드 제한을 설정했지만 적용되지 않습니다 {#q-the-cpu-hard-limit-is-configured-but-does-not-take-effect}
1. **환경 초기화 실패** 여부를 확인합니다. `SHOW WORKLOAD GROUPS`로 대상 그룹의 ID를 조회한 뒤, CGroup V1 경로의 `/sys/fs/cgroup/cpu/doris/query/<workload_group_id>/tasks` 파일에 해당 Workload Group의 스레드 ID가 있는지 확인합니다. 스레드 ID는 `top -H -b -n 1 -p pid`로 확인할 수 있습니다. `cpu.cfs_quota_us` 값이 -1인지도 확인합니다. -1이면 하드 제한이 적용되지 않은 것입니다.
2. **BE 프로세스의 CPU 사용률이 설정값을 초과**할 수 있습니다. Workload Group은 쿼리 스레드와 데이터 적재 시 memtable을 플러시하는 스레드를 관리합니다. Compaction 등 BE 내부의 다른 구성 요소도 CPU를 사용하므로, 프로세스 전체의 CPU 사용률은 일반적으로 Workload Group의 설정값보다 높습니다. 테스트용 Workload Group을 만든 뒤 `information_schema.workload_group_resource_usage`에서 해당 그룹의 CPU 사용률을 확인할 수 있습니다. 이 기능은 2.1.6부터 지원됩니다.

### Q. Workload Group의 기본 개수 제한은 15개입니다 {#q-the-default-workload-group-count-is-limited-to-15}
Workload Group은 단일 머신의 리소스를 나눕니다. 그룹을 너무 많이 만들면 그룹당 가용 리소스가 부족해집니다. 업무상 그룹이 더 필요하다면 클러스터의 BE를 여러 집합으로 나누고 집합별로 서로 다른 Workload Group을 만드는 방안을 고려하세요. FE 설정 `workload_group_max_num`을 변경해 이 제한을 일시적으로 우회할 수도 있습니다.

### Q. Workload Group을 많이 구성하자 "Resource temporarily unavailable" 오류가 발생합니다 {#q-after-configuring-many-workload-groups-the-error-resource-temporarily-unavailable-appears}
각 Workload Group은 독립된 스레드 풀 집합입니다. 그룹을 너무 많이 만들면 BE 프로세스가 시작하려는 스레드 수가 운영체제에서 허용하는 상한을 넘을 수 있습니다. BE 프로세스가 더 많은 스레드를 생성할 수 있도록 운영체제 설정을 변경하세요.
