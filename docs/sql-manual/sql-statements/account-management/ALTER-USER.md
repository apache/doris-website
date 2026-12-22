---
{
    "title": "ALTER USER",
    "language": "en",
    "description": "Use ALTER USER to bind or change an authentication integration, restore local password authentication, lock or unlock an account, and use dual-password rotation since 4.2.1."
}
---

## Description

`ALTER USER` changes the authentication method, password, password policy, or lock status of an account. Starting with 4.1.6 / 4.2.0, you can bind an existing account to an authentication integration, change its binding, or lock the account manually.

Since 4.2.1, Doris supports dual passwords for built-in password authentication with `RETAIN CURRENT PASSWORD` and `DISCARD OLD PASSWORD`.

## Syntax

```sql
ALTER USER [IF EXISTS] <user_identity>
    { IDENTIFIED BY [PASSWORD] <password> [RETAIN CURRENT PASSWORD]
    | IDENTIFIED WITH AUTHENTICATION INTEGRATION <integration_name> [AS '<external_identity>']
    | DISCARD OLD PASSWORD
    | <password_policy>
    | ACCOUNT_LOCK
    | ACCOUNT_UNLOCK
    | REQUIRE {NONE | SAN '<san>'}
    | COMMENT '<comment>' }

password_policy:
    1. PASSWORD_HISTORY { <n> | DEFAULT }
    2. PASSWORD_EXPIRE { DEFAULT | NEVER | INTERVAL <n> { DAY | HOUR | SECOND }}
    3. FAILED_LOGIN_ATTEMPTS <n>
    4. PASSWORD_LOCK_TIME { UNBOUNDED | <n> { DAY | HOUR | SECOND }}
```

## Required Parameters

**1. `<user_identity>`**

> `'user_name'@'host'` uniquely identifies an account. The host defaults to `'%'`. Specify the same host you used when you created the account. For a domain account, use `'user_name'@('example.com')`.

## Optional Parameters

**1. `<password>`**

> Specify the user password. 

**2. `<password_policy>`**

> `password_policy` is a clause used to specify policies related to password authentication login. Currently, the following policies are supported:
>
> `PASSWORD_HISTORY { <n> | DEFAULT}`
>
>    Whether to allow the current user to use historical passwords when resetting their passwords. For example, `PASSWORD_HISTORY 10` means that it is forbidden to use the password set in the past 10 times as a new password. If set to `PASSWORD_HISTORY DEFAULT`, the value in the global variable `password_history` will be used. `0` means do not enable this feature. Default is 0.
>
> `PASSWORD_EXPIRE { DEFAULT | NEVER | INTERVAL <n> { DAY | HOUR | SECOND }}`
>
>    Set the expiration time of the current user's password. For example `PASSWORD_EXPIRE INTERVAL 10 DAY` means the password will expire in 10 days. `PASSWORD_EXPIRE NEVER` means that the password does not expire. If set to `PASSWORD_EXPIRE DEFAULT`, the value in the global variable `default_password_lifetime` is used. Defaults to NEVER (or 0), which means it will not expire.
>
> `FAILED_LOGIN_ATTEMPTS <n>` 
>
> When the current user logs in, if the user logs in with the wrong password for n times, the account will be locked.For example, `FAILED_LOGIN_ATTEMPTS 3` means that if you log in wrongly for 3 times, the account will be locked.
>   
> `PASSWORD_LOCK_TIME { UNBOUNDED | <n> { DAY | HOUR | SECOND }}`
>
> When the account is locked, the lock time is set. For example, `PASSWORD_LOCK_TIME 1 DAY` means that the account will be locked for one day.

**3. `<comment>`**

>Specify the user comment.

**4. `RETAIN CURRENT PASSWORD` (since 4.2.1)**

> Use with `IDENTIFIED BY` to make the previous primary password the retained secondary password. The new password becomes the primary; either password can authenticate. Any earlier secondary password is replaced.

**5. `DISCARD OLD PASSWORD` (since 4.2.1)**

> Remove the retained secondary password, leaving the primary unchanged. This is a standalone operation: do not combine it with a password change, password policy, comment, or other account operation. If no secondary password exists, it has no effect.

**6. `IDENTIFIED WITH AUTHENTICATION INTEGRATION` (since 4.1.6 / 4.2.0)**

> Binds the account to an existing integration or replaces the current binding. See [CREATE USER](./CREATE-USER.md) for plugin and integration setup. Use `AS` to specify the external identity. If the plugin allows you to omit `AS`, omitting it when rebinding clears the previous external identity. You cannot bind `'root'@'%'` or any account named `admin`.
>
> Binding invalidates the local password and clears the local password policy and history. A manual account lock remains in effect. Starting with 4.2.1, binding, switching, or unbinding an integration also clears the secondary password. You cannot combine these operations with `RETAIN CURRENT PASSWORD`. While the account is bound, you cannot use `SET PASSWORD` or set a local password policy. Use `ALTER USER ... IDENTIFIED BY` to remove the binding and set a new password. Before dropping an integration, unbind or rebind every account that uses it.

**7. `ACCOUNT_LOCK` and `ACCOUNT_UNLOCK`**

> Starting with 4.1.6 / 4.2.0, use `ACCOUNT_LOCK` to prevent logins to an account. You cannot lock `'root'@'%'`. Manual locks do not expire after `PASSWORD_LOCK_TIME`. `ACCOUNT_UNLOCK` removes the lock and resets the failed login count. Both operations also apply to accounts bound to an integration.

**8. `REQUIRE`**

> `REQUIRE SAN '<san>'` changes the subject alternative name (SAN) requirement for the client certificate. `REQUIRE NONE` removes this requirement. Both operations preserve the authentication binding.

## Access Control Requirements

The user executing this SQL command must have at least the following privileges:

| Privilege     | Object    | Notes |
|:--------------|:----------|:------|
| GRANT_PRIV or ADMIN_PRIV | Global | Required for ALTER USER, including RETAIN CURRENT PASSWORD and DISCARD OLD PASSWORD. |

## Usage Notes

Since 4.1.5, only `'root'@'%'` is the special root identity. An identity such as `'root'@'localhost'` remains an ordinary user and gains no privilege to modify the actual root account merely from its username. Protection of the actual root account also does not apply to other users named root.

1. Starting from version 2.0, this command no longer supports modifying user roles. Please use [GRANT](./GRANT-TO.md) and [REVOKE](./REVOKE-FROM.md) for related operations.

2. Each `ALTER USER` statement performs one operation. For example, use separate statements to bind an integration, lock the account, and change the comment. A single password policy change can set both `FAILED_LOGIN_ATTEMPTS` and `PASSWORD_LOCK_TIME`.

3. If binding a domain account after an upgrade fails with `legacy image does not record resolver origin`, Doris cannot distinguish old domain resolution entries from IP accounts with the same username. Check the listed IP accounts and their privileges. Remove obsolete aliases or explicitly recreate the IP accounts you need to keep before retrying the binding.

### Dual Passwords (Since 4.2.1)

- `RETAIN CURRENT PASSWORD` requires a nonempty current primary password and a password change. An empty new password clears both password slots, even with RETAIN.
- An ordinary nonempty password change without RETAIN preserves an existing secondary password; it does not revoke that credential.
- Account lock and password expiration checks apply to both passwords. DISCARD does not change password history or restart the password expiration clock.

See [Dual Passwords](../../../admin-manual/auth/authentication/internal#dual-passwords) for the rotation procedure, observability, domain-account behavior, and upgrade restrictions. These clauses manage built-in passwords, not credentials held by LDAP or an external authentication integration.

## Example

The following examples are independent. Each assumes that you have created the user `jack` with this statement.

```sql
CREATE USER jack@'%' IDENTIFIED BY "12345";
```

- Change the user's password

```sql
ALTER USER jack@'%' IDENTIFIED BY "12345";
```

- Modify the user's password policy
	
```sql
ALTER USER jack@'%' FAILED_LOGIN_ATTEMPTS 3 PASSWORD_LOCK_TIME 1 DAY;
```

- Lock and unlock an account manually (since 4.1.6 / 4.2.0)

```sql
ALTER USER jack@'%' ACCOUNT_LOCK;
ALTER USER jack@'%' ACCOUNT_UNLOCK;
```

- Bind an existing account to an authentication integration and restore local password authentication (since 4.1.6 / 4.2.0)

This example assumes that you have created `corp_ldap` as shown in [CREATE USER](./CREATE-USER.md) and that `jack` exists in the directory. Replace the example DN and new password with your own values.

```sql
ALTER USER 'jack'@'%'
    IDENTIFIED WITH AUTHENTICATION INTEGRATION corp_ldap
    AS 'uid=jack,ou=users,dc=example,dc=com';
SHOW CREATE USER 'jack'@'%';
```

`Create Stmt` shows the integration and DN. The account now authenticates only through this integration. To restore local password authentication, run the following statements.

```sql
ALTER USER 'jack'@'%' IDENTIFIED BY 'Replace_With_New_Pwd_1!';
SHOW CREATE USER 'jack'@'%';
```

The result now contains `IDENTIFIED BY ***`. Reapply the previous password policy if needed. Doris does not restore it automatically.

- Modify the user's comment

```sql
ALTER USER jack@'%' COMMENT "this is my first user"
```

- Rotate the password while keeping the previous password usable (since 4.2.1)

```sql
ALTER USER jack@'%' IDENTIFIED BY 'NewPwd_2026!' RETAIN CURRENT PASSWORD;
```

Both the previous password and `NewPwd_2026!` can authenticate. After all clients have switched to the new password, discard the retained one:

```sql
ALTER USER jack@'%' DISCARD OLD PASSWORD;
```

Only `NewPwd_2026!` can authenticate afterward.
