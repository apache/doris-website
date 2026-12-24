---
{
    "title": "SHOW CREATE USER",
    "language": "zh-CN",
    "description": "查看 Doris 账号的创建语句，核对认证集成、外部身份或本地密码策略。"
}
---

## 描述

`SHOW CREATE USER` 显示指定账号当前的创建语句，可用于检查 [CREATE USER](./CREATE-USER.md) 或 [ALTER USER](./ALTER-USER.md) 设置的认证方式。

## 语法

```sql
SHOW CREATE USER <user_identity>;
```

## 返回值

| 列名         | 说明         |
|:------------|:------------|
| User Identity  | 用户名 |
| Create Stmt  | 创建语句。本地密码显示为 `***`，不能用该占位符恢复密码。 |

自 4.1.6 / 4.2.0 起，绑定账号的 `Create Stmt` 显示 `IDENTIFIED WITH AUTHENTICATION INTEGRATION` 和集成名称。若指定了外部身份，还会显示 `AS` 及其值。手动锁定的绑定账号会显示 `ACCOUNT_LOCK`。当前开发版本还会为手动锁定的本地密码账号显示该子句。回退到不支持绑定的 FE 版本前，请保存这些账号的创建语句和集成配置。

## 权限控制

查看当前账号无需额外权限。查看其他账号需要全局 `GRANT_PRIV` 或 `ADMIN_PRIV`。

## 示例

查看使用本地密码的账号。

```sql
SHOW CREATE USER 'xxxxxxx'@'%';
```
  
```text
+---------------+---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| User Identity | Create Stmt                                                                                                                                                                     |
+---------------+---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
| xxxxxxx       | CREATE USER 'xxxxxxx'@'%' IDENTIFIED BY ***  PASSWORD_HISTORY DEFAULT PASSWORD_EXPIRE INTERVAL 864000 SECOND FAILED_LOGIN_ATTEMPTS 3 PASSWORD_LOCK_TIME 86400 SECOND COMMENT "" |
+---------------+---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------+
```

查看 [CREATE USER](./CREATE-USER.md) 示例中绑定 LDAP 集成的账号。

```sql
SHOW CREATE USER 'alice'@'%';
```

`Create Stmt` 中包含以下子句。

```text
IDENTIFIED WITH AUTHENTICATION INTEGRATION `corp_ldap` AS "uid=alice,ou=users,dc=example,dc=com"
```
