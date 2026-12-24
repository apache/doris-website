---
{
    "title": "SHOW CREATE USER",
    "language": "en",
    "description": "Inspect the CREATE USER statement for an account to check its authentication integration, external identity, or local password policy."
}
---

## Description

`SHOW CREATE USER` displays the current creation statement for an account. Use it to verify the authentication method configured with [CREATE USER](./CREATE-USER.md) or [ALTER USER](./ALTER-USER.md).

## Syntax

```sql
SHOW CREATE USER <user_identity>;
```

## Return Value

| Column | Description |
|:-------|:------------|
| User Identity | Username |
| Create Stmt | Creation statement. Doris masks the local password as `***`. You cannot use this placeholder to recover the password. |

Starting with 4.1.6 / 4.2.0, `Create Stmt` for a bound account includes `IDENTIFIED WITH AUTHENTICATION INTEGRATION` and the integration name. If an external identity is set, the statement also shows `AS` and its value. Manually locked bound accounts show `ACCOUNT_LOCK`. In the current development version, manually locked local password accounts also show this clause. Before rolling back to an FE version that does not support bindings, save the creation statements and integration settings for bound accounts.

## Access Control Requirements

You can inspect your own account without additional privileges. To inspect another account, you need global `GRANT_PRIV` or `ADMIN_PRIV`.

## Examples

Inspect an account that uses a local password.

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

Inspect the account bound to LDAP in the [CREATE USER](./CREATE-USER.md) example.

```sql
SHOW CREATE USER 'alice'@'%';
```

`Create Stmt` includes the following clause.

```text
IDENTIFIED WITH AUTHENTICATION INTEGRATION `corp_ldap` AS "uid=alice,ou=users,dc=example,dc=com"
```
