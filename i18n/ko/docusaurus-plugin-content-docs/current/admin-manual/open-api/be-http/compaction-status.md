---
{
    "title": "컴팩션 상태 조회",
    "language": "ko",
    "description": "BE 노드의 전체 컴팩션 상태와 지정한 태블릿의 컴팩션 상태를 조회합니다."
}
---

# 컴팩션 상태 조회 {#view-compaction-status}

## 요청 {#request}

`GET /api/compaction/run_status`
`GET /api/compaction/show?tablet_id={int}`

## 설명 {#description}

BE 노드의 전체 컴팩션 상태와 지정한 태블릿의 컴팩션 상태를 조회합니다.

## 쿼리 매개변수 {#query-parameters}

* `tablet_id`
    태블릿 ID

## 요청 본문 {#request-body}

없음

## 응답 {#response}

### 노드의 전체 컴팩션 상태 {#the-overall-compaction-status-of-the-node}

```
{
  "CumulativeCompaction": {
         "/home/disk1" : [10001, 10002],
         "/home/disk2" : [10003]
  },
  "BaseCompaction": {
         "/home/disk1" : [10001, 10002],
         "/home/disk2" : [10003]
  }
}
```

이 구조는 특정 데이터 디렉터리에서 컴팩션 작업을 수행 중인 태블릿의 ID와 컴팩션 유형을 나타냅니다.

### 지정한 태블릿의 컴팩션 상태 {#specify-the-compaction-status-of-the-tablet}

```
{
    "cumulative policy type": "SIZE_BASED",
    "cumulative point": 50,
    "last cumulative failure time": "2019-12-16 18:13:43.224",
    "last base failure time": "2019-12-16 18:13:23.320",
    "last cumu success time": ,
    "last base success time": "2019-12-16 18:11:50.780",
    "rowsets": [
        "[0-48] 10 DATA OVERLAPPING 574.00 MB",
        "[49-49] 2 DATA OVERLAPPING 574.00 B",
        "[50-50] 0 DELETE NONOVERLAPPING 574.00 B",
        "[51-51] 5 DATA OVERLAPPING 574.00 B"
    ],
    "missing_rowsets": [],
    "stale version path": [
        {
            "path id": "2",
            "last create time": "2019-12-16 18:11:15.110 +0800",
            "path list": "2-> [0-24] -> [25-48]"
        }, 
        {
            "path id": "1",
            "last create time": "2019-12-16 18:13:15.110 +0800",
            "path list": "1-> [25-40] -> [40-48]"
        }
    ]
}
```

응답의 각 필드는 다음과 같습니다.

* cumulative policy type — 현재 태블릿에 적용되는 누적 컴팩션 정책 유형입니다.
* cumulative point — 베이스 컴팩션과 누적 컴팩션을 구분하는 버전 경계입니다. 경계보다 이전 버전은 베이스 컴팩션이 처리합니다. 경계에 해당하는 버전부터는 누적 컴팩션이 처리합니다.
* last cumulative failure time — 가장 최근에 누적 컴팩션이 실패한 시각입니다. 기본적으로 실패 후 10분이 지나면 이 태블릿에서 누적 컴팩션을 다시 시도합니다.
* last base failure time — 가장 최근에 베이스 컴팩션이 실패한 시각입니다. 기본적으로 실패 후 10분이 지나면 이 태블릿에서 베이스 컴팩션을 다시 시도합니다.
* rowsets — 이 태블릿의 현재 로우셋 목록입니다. [0-48]은 버전 범위가 0-48인 로우셋을 뜻합니다. 두 번째 숫자는 로우셋에 포함된 세그먼트 수입니다. DELETE는 삭제 버전을 뜻합니다. OVERLAPPING과 NONOVERLAPPING은 세그먼트 간 데이터가 겹치는지 여부를 나타냅니다.
* missing_rowset — 누락된 로우셋입니다.
* stale version path — 태블릿에서 병합된 로우셋 모음의 버전 경로입니다. 이 필드는 배열이며 각 요소는 병합 경로 하나를 나타냅니다. 각 요소에는 세 가지 속성이 있습니다. path id는 버전 경로의 ID를, last create time은 해당 경로에서 가장 최근에 생성된 로우셋의 생성 시각을 나타냅니다. 기본적으로 이 시각부터 반 시간이 지나면 해당 경로의 모든 로우셋이 삭제됩니다.

## 예제 {#examples}

```
curl http://192.168.10.24:8040/api/compaction/show?tablet_id=10015
```

## 완료된 작업 조회 {#query-completed-tasks}

4.0.6(4.0 계열)과 4.1.1(4.1 계열)부터 `GET /api/compaction/profile`은 대상 BE의 메모리에 보관된 완료 작업을 반환합니다. 이 엔드포인트를 호출하려면 전역 `ADMIN` 권한이 필요합니다. 대기 중이거나 실행 중인 작업을 확인하려면 [be_compaction_tasks](../../system-tables/information_schema/be_compaction_tasks.md)를 조회하세요.

| 쿼리 매개변수 | 유형 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `tablet_id` | 음이 아닌 정수 | `0` | 선택 사항입니다. 태블릿 ID로 필터링합니다. 모든 태블릿을 포함하려면 0을 지정합니다. |
| `top_n` | 음이 아닌 정수 | `0` | 선택 사항입니다. 반환할 레코드 수를 제한하며, 가장 최근에 완료된 작업을 먼저 반환합니다. 0을 지정하면 조건에 맞는 레코드를 모두 반환합니다. |
| `compact_type` | 문자열 | 빈 값 | 선택 사항입니다. `base`, `cumulative`, `full`만 허용합니다. 생략하면 모든 유형을 포함합니다. |
| `success` | 문자열 | 빈 값 | 선택 사항입니다. 성공한 작업을 조회하려면 `true`를, 실패한 작업을 조회하려면 `false`를 지정합니다. 생략하면 두 경우를 모두 포함합니다. |

다음 요청은 대상 BE에서 가장 최근에 실패한 누적 컴팩션 작업 다섯 건을 반환합니다.

```bash
curl -u "$DORIS_USER:$DORIS_PASSWORD" \
  "http://$BE_HOST:$BE_HTTP_PORT/api/compaction/profile?compact_type=cumulative&success=false&top_n=5"
```

요청이 성공하면 `status` 값은 `Success`이고, `compaction_profiles`의 각 항목은 작업 하나를 나타냅니다. 조건에 맞는 작업이 없으면 응답에 빈 배열이 포함됩니다.

```json
{"status":"Success","compaction_profiles":[]}
```

음수인 `top_n`이나 지원하지 않는 `compact_type` 등 잘못된 매개변수를 지정하면 HTTP 400이 반환됩니다.
