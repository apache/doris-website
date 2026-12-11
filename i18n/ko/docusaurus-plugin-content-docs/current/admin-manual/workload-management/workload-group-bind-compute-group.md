---
{
    "title": "Workload Group을 Compute Group에 바인딩: 워크로드 간 리소스 격리",
    "sidebar_label": "Workload Group을 Compute Group에 바인딩",
    "language": "ko",
    "description": "Apache Doris에서 Workload Group을 특정 Compute Group에 바인딩하여 워크로드별 리소스 할당량을 독립적으로 관리하는 방법을 설명합니다. 스토리지-컴퓨트 분리형과 통합형 아키텍처에 모두 적용됩니다.",
    "keywords": ["Workload Group", "Compute Group", "Resource Group", "리소스 격리", "멀티테넌시", "리소스 관리", "스토리지-컴퓨트 분리"]
}
---

<!-- Knowledge type: Concept + Procedure -->

## Workload Group을 Compute Group에 바인딩하는 이유 {#why-bind-workload-group-to-compute-group}

Doris는 **Compute Group**을 통해 클러스터 내 BE 노드를 논리적으로 묶어 독립적인 하위 클러스터를 구성합니다. 이렇게 하면 워크로드별로 컴퓨트 리소스를 격리할 수 있습니다.

이전 버전에서는 **Workload Group이 모든 Compute Group에 전역적으로 적용**되었으므로 서로 다른 워크로드가 같은 리소스 할당량 설정을 공유해야 했습니다. 예를 들면 다음과 같습니다.

- 워크로드 A와 워크로드 B가 각각 Workload Group을 생성했고, 두 그룹의 리소스 할당량 합계가 이미 100%에 도달했습니다.
- 워크로드 A는 Workload Group을 추가로 생성할 수 없었습니다.
- 두 워크로드에 필요한 Workload Group 설정은 크게 달랐습니다. 이전 아키텍처에서는 이 설정을 워크로드별로 독립적으로 관리할 수 없었습니다.

이 문제를 해결하기 위해 현재 버전에서는 **Workload Group을 Compute Group에 바인딩**할 수 있습니다. 각 Compute Group은 자체 Workload Group 설정을 독립적으로 관리할 수 있습니다.

## Compute Group과 Resource Group의 관계 {#relationship-between-compute-group-and-resource-group}

<!-- Knowledge type: Concept definition -->

| 아키텍처 유형 | 해당 개념 | 설명 |
|---------|---------|------|
| 스토리지-컴퓨트 분리형 | Compute Group | 독립적인 하위 클러스터를 구성하는 논리적 분할 단위 |
| 스토리지-컴퓨트 통합형 | Resource Group | 기능적으로 Compute Group과 동일 |

리소스 관리 관점에서 두 개념은 논리적으로 동등합니다. **이 문서에서 설명하는 Workload Group과 Compute Group 간 바인딩은 스토리지-컴퓨트 분리형과 통합형 아키텍처에 모두 적용됩니다.**

## 동작 방식 {#how-it-works}

<!-- Knowledge type: Concept -->

### 이전 버전의 설계 {#design-in-earlier-versions}

클러스터에서 Compute Group A는 워크로드 A를, Compute Group B는 워크로드 B를 처리한다고 가정합니다. 클러스터에는 두 Workload Group `group_a`와 `group_b`가 있고, 두 그룹의 리소스 할당량 합계는 100%입니다.

아래 그림과 같이 이전 버전에서는 `group_a`와 `group_b`가 Compute Group의 경계와 관계없이 **모든 BE 노드**에 적용되었습니다.

![이전 버전에서 모든 Compute Group에 적용되는 Workload Group](/images/wg_bind_cg1.png)

이로 인해 다음과 같은 문제가 발생했습니다.

- 워크로드 A가 `group_a`를 생성한 뒤에는 리소스 할당량이 한도에 도달해 Workload Group을 추가로 생성할 수 없었습니다.
- 두 워크로드의 Workload Group 설정이 서로 영향을 주어 워크로드별로 설정을 다르게 관리하기 어려웠습니다.

### 현재 버전의 설계 {#design-in-the-current-version}

현재 버전에서는 Workload Group을 특정 Compute Group에 바인딩할 수 있습니다. 아래 그림과 같이 **각 Compute Group은 자체 Workload Group 설정을 독립적으로 유지합니다**.

![현재 버전에서 Compute Group별로 격리된 Workload Group](/images/wg_bind_cg2.png)

## 사용 방법 {#usage}

<!-- Knowledge type: Procedure -->

:::tip 기본 Compute Group
Doris에서 소속 그룹을 지정하지 않고 새 BE 노드를 추가하면 해당 노드는 기본 Compute Group에 자동으로 배치됩니다.

| 아키텍처 유형 | 기본 Compute Group 이름 |
|---------|----------------------|
| 스토리지-컴퓨트 분리형 | `default_compute_group` |
| 스토리지-컴퓨트 통합형 | `default` |
:::

:::caution 아키텍처별 `FOR` 절 동작
- **클라우드 모드(스토리지-컴퓨트 분리형)**에서는 CREATE / ALTER / DROP WORKLOAD GROUP에 `FOR <compute_group>` 절을 **반드시** 명시해야 합니다. 생략하면 `Must specify compute group via 'FOR <compute_group>' in cloud mode.` 오류가 발생합니다.
- **비클라우드 모드(스토리지-컴퓨트 통합형)**에서는 `FOR <compute_group>` 절이 선택 사항입니다. 클라우드 모드와 문법을 통일하기 위해 같은 절을 사용하며, 이때 지정하는 값은 Resource Group(Tag)을 가리킵니다. 생략하면 기본 Resource Group(`default`)이 사용됩니다.
:::

### Workload Group 생성 {#create-a-workload-group}

**특정 Compute Group에 바인딩**

```sql
CREATE WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='10%');
```

**Compute Group을 생략하여 기본 Resource Group에 바인딩(비클라우드 모드에서만 가능)**

```sql
CREATE WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='10%');
```

### Workload Group 삭제 {#drop-a-workload-group}

**특정 Compute Group에서 삭제**

```sql
DROP WORKLOAD GROUP group_a FOR compute_group_a;
```

**Compute Group을 생략하여 기본 Resource Group에서 삭제(비클라우드 모드에서만 가능)**

```sql
DROP WORKLOAD GROUP group_a;
```

### Workload Group 속성 변경 {#alter-workload-group-properties}

**특정 Compute Group에 속한 Workload Group의 속성 변경**

```sql
ALTER WORKLOAD GROUP group_a FOR compute_group_a PROPERTIES ('min_cpu_percent'='20%');
```

**Compute Group을 생략하여 기본 Resource Group에 속한 Workload Group의 속성 변경(비클라우드 모드에서만 가능)**

```sql
ALTER WORKLOAD GROUP group_a PROPERTIES ('min_cpu_percent'='20%');
```

:::note
`ALTER` 문으로 변경할 수 있는 것은 Workload Group의 속성뿐입니다. **Workload Group과 Compute Group 간의 바인딩 관계는 변경할 수 없습니다.**
:::

### Workload Policy에서 Workload Group 참조 {#referencing-a-workload-group-from-a-workload-policy}

Workload Group은 Compute Group에 속하므로 `workload_group` 속성을 [CREATE WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/CREATE-WORKLOAD-POLICY) 또는 [ALTER WORKLOAD POLICY](../../sql-manual/sql-statements/cluster-management/compute-management/ALTER-WORKLOAD-POLICY)에서 지정할 때는 다음 규칙을 따릅니다.

- **클라우드 모드(스토리지-컴퓨트 분리형)**에서는 `<compute_group>.<workload_group>` 형식으로 Compute Group까지 명시해야 합니다. 예를 들면 다음과 같습니다.

    ```sql
    CREATE WORKLOAD POLICY p1 CONDITIONS(query_time > 3000) ACTIONS(cancel_query)
    PROPERTIES('workload_group'='compute_group_a.wg1');
    ```

- **비클라우드 모드(스토리지-컴퓨트 통합형)**에서는 `<workload_group>`(기본 Resource Group)과 `<resource_group>.<workload_group>` 형식을 모두 사용할 수 있습니다.

## 참고 사항 {#notes}

<!-- Knowledge type: Constraints and limitations -->

1. Workload Group은 생성 시 특정 Compute Group에 할당되며 **다른 Compute Group으로 옮길 수 없습니다**.

2. **이전 버전에서 현재 버전으로 업그레이드하면** 시스템은 기존 Workload Group을 바탕으로 각 Compute Group에 이름은 같고 ID는 다른 새 Workload Group을 자동으로 생성합니다. 예를 들어 이전 버전에 Compute Group 두 개와 `group_a`가 있었다면, 업그레이드 후 각 Compute Group에 `group_a`라는 새 Workload Group이 하나씩 생성됩니다. 어떤 Compute Group에도 속하지 않았던 기존 `group_a`는 자동으로 삭제됩니다.

3. **권한 관리 방식은 이전 버전과 동일합니다.** Workload Group에 대한 권한은 Workload Group 이름을 기준으로 검사합니다.

4. Doris에는 `normal`이라는 기본 Workload Group이 있습니다. **`normal` Workload Group의 생성과 삭제는 Compute Group의 수명 주기를 따릅니다.** Compute Group을 새로 생성할 때마다 시스템은 해당 그룹에 `normal` Workload Group을 자동으로 생성합니다. Compute Group을 삭제하면 연결된 `normal` Workload Group도 자동으로 삭제됩니다. 따라서 `normal` Workload Group의 수명 주기를 관리하기 위한 수동 작업은 필요하지 않습니다.
