---
{
    "title": "user",
    "language": "ko",
    "description": "현재 사용자가 볼 수 있는 계정과 권한을 조회합니다."
}
---

## 개요 {#overview}

4.2.0부터 전역 `ADMIN_PRIV` 또는 `GRANT_PRIV` 권한이 있는 사용자는 모든 계정을 조회할 수 있습니다. 그 외 사용자는 자신의 계정만 조회할 수 있습니다. 사용자 이름이 같아도 호스트가 다르면 서로 다른 계정입니다. 비밀번호 해시와 비밀번호 이력은 모든 사용자에게 숨겨집니다.

## 데이터베이스 {#database}


`mysql`


## 테이블 정보 {#table-information}

| 열 이름                                | 유형           | 설명 |
| -------------------------------------- | -------------- | --------------------------------------------------- |
| host                                   | character(255) | 사용자의 접속이 허용되는 출발지 호스트. |
| user                                   | char(32)       | 사용자 이름. |
| node_priv                              | char(1)        | 사용자에게 노드 권한이 있는지 여부. |
| admin_priv                             | char(1)        | 사용자에게 관리자 권한이 있는지 여부. |
| grant_priv                             | char(1)        | 사용자가 권한을 부여할 수 있는지 여부. |
| select_priv                            | char(1)        | 사용자에게 조회 권한이 있는지 여부. |
| load_priv                              | char(1)        | 사용자에게 데이터 적재 권한이 있는지 여부. |
| alter_priv                             | char(1)        | 사용자에게 변경 권한이 있는지 여부. |
| create_priv                            | char(1)        | 사용자에게 생성 권한이 있는지 여부. |
| drop_priv                              | char(1)        | 사용자에게 삭제 권한이 있는지 여부. |
| usage_priv                             | char(1)        | 사용자에게 사용 권한이 있는지 여부. |
| show_view_priv                         | char(1)        | 사용자에게 뷰 표시 권한이 있는지 여부. |
| cluster_usage_priv                     | char(1)        | 사용자에게 클러스터 사용 권한이 있는지 여부. |
| stage_usage_priv                       | char(1)        | 사용자에게 스테이지 사용 권한이 있는지 여부. |
| ssl_type                               | char(9)        | MySQL 호환성만을 위한 항목으로, 항상 비어 있습니다. |
| ssl_cipher                             | varchar(65533) | MySQL 호환성만을 위한 항목으로, 항상 비어 있습니다. |
| x509_issuer                            | varchar(65533) | MySQL 호환성만을 위한 항목으로, 항상 비어 있습니다. |
| x509_subject                           | varchar(65533) | MySQL 호환성만을 위한 항목으로, 항상 비어 있습니다. |
| max_questions                          | bigint         | MySQL 호환성만을 위한 항목으로, 값은 항상 0입니다. |
| max_updates                            | bigint         | MySQL 호환성만을 위한 항목으로, 값은 항상 0입니다. |
| max_connections                        | bigint         | MySQL 호환성만을 위한 항목으로, 값은 항상 0입니다. |
| max_user_connections                   | bigint         | 허용되는 최대 연결 수. |
| plugin                                 | char(64)       | 4.2.0부터 비밀번호 기반 계정의 경우 비어 있습니다. |
| authentication_string                  | varchar(65533) | 4.2.0부터 비밀번호 기반 계정의 경우 항상 `***`가 표시됩니다. |
| password_policy.expiration_seconds     | varchar(32)    | 비밀번호 만료 시간. |
| password_policy.password_creation_time | varchar(32)    | 비밀번호 생성 시간. |
| password_policy.history_num            | varchar(32)    | 이력에 있는 비밀번호 수. |
| password_policy.history_passwords      | varchar(65533) | 4.2.0부터 항상 `***`가 표시됩니다. |
| password_policy.num_failed_login       | varchar(32)    | 허용되는 연속 로그인 실패 횟수. |
| password_policy.password_lock_seconds  | varchar(32)    | 잠금이 적용된 후 비밀번호가 잠겨 있는 시간. |
| password_policy.failed_login_counter   | varchar(32)    | 로그인 실패 횟수. |
| password_policy.lock_time              | varchar(32)    |                                                     |
