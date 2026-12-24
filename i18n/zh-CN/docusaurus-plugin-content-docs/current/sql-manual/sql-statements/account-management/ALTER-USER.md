---
{
    "title": "ALTER USER",
    "language": "zh-CN",
    "description": "使用 ALTER USER 绑定或更换认证集成、恢复本地密码、锁定与解锁账号，并了解 4.2.1 起支持的双密码轮换。"
}
---

## 描述

`ALTER USER` 用于修改用户的认证方式、密码、密码策略和账号状态。自 4.1.6 / 4.2.0 起，可为已有账号绑定或更换认证集成，也可手动锁定账号。

自 4.2.1 起，Doris 内置密码认证支持通过 `RETAIN CURRENT PASSWORD` 和 `DISCARD OLD PASSWORD` 管理双密码。

## 语法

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

## 必选参数

**1. `<user_identity>`**

> `'user_name'@'host'` 唯一标识一个账号。省略 `host` 时默认为 `'%'`。请指定与创建用户时相同的主机部分，域名账号使用 `'user_name'@('example.com')`。

## 可选参数

**1. `<password>`**

> 指定用户密码

**2. `<password_policy>`**

> 用于指定密码认证登录相关策略的子句，目前支持以下策略：
>
> `PASSWORD_HISTORY { <n> | DEFAULT }`
>
> 是否允许当前用户重置密码时使用历史密码。如 `PASSWORD_HISTORY 10` 表示禁止使用过去 10 次设置过的密码为新密码。如果设置为 `PASSWORD_HISTORY DEFAULT`，则会使用全局变量 `password_history` 中的值。`0` 表示不启用这个功能。默认为 0。
>
> `PASSWORD_EXPIRE { DEFAULT | NEVER | INTERVAL <n> { DAY | HOUR | SECOND }}`
>
> 设置当前用户密码的过期时间。如 `PASSWORD_EXPIRE INTERVAL 10 DAY` 表示密码会在 10 天后过期。`PASSWORD_EXPIRE NEVER` 表示密码不过期。如果设置为 `PASSWORD_EXPIRE DEFAULT`，则会使用全局变量 `default_password_lifetime` 中的值。默认为 NEVER（或 0），表示不会过期。
>
> `FAILED_LOGIN_ATTEMPTS <n>` 
> 
> 设置当前用户登录时，如果使用错误的密码登录 n 次后，账户将被锁定。如 `FAILED_LOGIN_ATTEMPTS 3` 表示如果 3 次错误登录，则账户会被锁定。
> 被锁定的账户可以通过 ALTER USER 语句主动解锁。
>  
> `PASSWORD_LOCK_TIME { UNBOUNDED | <n> { DAY | HOUR | SECOND }}`
>
> 设置如果账户被锁定，将设置锁定时间。如 `PASSWORD_LOCK_TIME 1 DAY` 表示账户会被锁定一天。

**3. `<comment>`**

> 指定用户注释

**4. `RETAIN CURRENT PASSWORD`（自 4.2.1 起支持）**

> 与 `IDENTIFIED BY` 一起使用，将原主密码保留为次密码，新密码成为主密码。主密码和次密码均可用于登录；更早保留的次密码会被替换。

**5. `DISCARD OLD PASSWORD`（自 4.2.1 起支持）**

> 删除保留的次密码，主密码保持不变。这是独立操作，不能与修改密码、密码策略、注释或其他账号操作组合使用。不存在次密码时，执行后没有变化。

**6. `IDENTIFIED WITH AUTHENTICATION INTEGRATION`（4.1.6 / 4.2.0 起）**

> 绑定或更换已有的认证集成。集成和插件的准备步骤见 [CREATE USER](./CREATE-USER.md)。`AS` 指定外部身份。再次绑定时，若插件允许省略 `AS`，省略它会清除原来的外部身份。不能绑定 `'root'@'%'` 或用户名为 `admin` 的账号。
>
> 绑定后原本地密码失效，Doris 会清除本地密码策略和密码历史，保留手动锁定状态。自 4.2.1 起，绑定、切换或解除集成也会清除次密码，不能同时使用 `RETAIN CURRENT PASSWORD`。此时不能使用 `SET PASSWORD` 或设置本地密码策略。使用 `ALTER USER ... IDENTIFIED BY` 解除绑定并设置新密码。要删除认证集成，需先解除或更换所有引用它的账号绑定。

**7. `ACCOUNT_LOCK` 和 `ACCOUNT_UNLOCK`**

> 自 4.1.6 / 4.2.0 起，`ACCOUNT_LOCK` 可手动禁止账号登录，但不能锁定 `'root'@'%'`。手动锁定不受 `PASSWORD_LOCK_TIME` 限制。`ACCOUNT_UNLOCK` 解除锁定并重置失败登录计数。两项操作都适用于绑定认证集成的账号。

**8. `REQUIRE`**

> `REQUIRE SAN '<san>'` 修改客户端证书的主题备用名称（SAN）要求。`REQUIRE NONE` 取消此要求。这两种操作都不会解除认证集成绑定。

## 权限控制

执行此 SQL 命令的用户必须至少具有以下权限：

| 权限         | 对象         | 说明            |
|:------------|:------------|:--------------|
| GRANT_PRIV 或 ADMIN_PRIV | 全局 | 执行 ALTER USER，包括 RETAIN CURRENT PASSWORD 和 DISCARD OLD PASSWORD，均需要此权限。 |

## 注意事项

自 4.1.5 版本起，特殊 root 身份仅指 `'root'@'%'`。例如 `'root'@'localhost'` 仍是普通用户身份，不会仅因用户名为 root 而获得修改真正 root 账号的特权；真正 root 的保护也不会错误地套用到其他同名用户。

1. 从 2.0 版本开始，此命令不再支持修改用户角色，相关操作请使用[GRANT](./GRANT-TO.md)和[REVOKE](./REVOKE-FROM.md)。

2. 每条 `ALTER USER` 语句只能执行一种操作。例如，绑定认证集成、锁定账号和修改注释须分开执行。可在一次密码策略修改中同时设置 `FAILED_LOGIN_ATTEMPTS` 和 `PASSWORD_LOCK_TIME`。

3. 从旧版本升级后，绑定域名账号若遇到 `legacy image does not record resolver origin`，说明 Doris 无法区分同名 IP 账号和历史域名解析记录。请先核对报错列出的 IP 账号和权限，清理失效的解析记录或显式重建需保留的 IP 账号，再重试绑定。

### 双密码（自 4.2.1 起支持）

- `RETAIN CURRENT PASSWORD` 必须伴随修改密码，且当前主密码非空。新密码为空时，两份密码都会被清除，即使指定了 RETAIN。
- 普通的非空改密语句如果不带 RETAIN，已有次密码仍然有效，不会因此被撤销。
- 主密码和次密码均受账号锁定和密码过期策略约束。DISCARD 不改变密码历史，也不重新计算密码过期时间。

完整轮换步骤、可观测性、域名账号行为和升级限制见[双密码](../../../admin-manual/auth/authentication/internal#双密码)。这些子句管理内置密码，不管理 LDAP 或外部认证集成持有的凭据。

## 示例

以下示例相互独立，均假设已用下面的语句创建用户 `jack`。

```sql
CREATE USER jack@'%' IDENTIFIED BY "12345";
```

- 修改用户的密码

```sql
ALTER USER jack@'%' IDENTIFIED BY "12345";
```
	
- 修改用户的密码策略

```sql
ALTER USER jack@'%' FAILED_LOGIN_ATTEMPTS 3 PASSWORD_LOCK_TIME 1 DAY;
```
	
- 手动锁定并解锁用户（4.1.6 / 4.2.0 起）

```sql
ALTER USER jack@'%' ACCOUNT_LOCK;
ALTER USER jack@'%' ACCOUNT_UNLOCK;
```

- 为已有用户绑定认证集成，再切换回本地密码（4.1.6 / 4.2.0 起）

假设已按 [CREATE USER](./CREATE-USER.md) 中的示例创建 `corp_ldap`，目录中存在用户 `jack`。请替换示例中的 DN 和新密码。

```sql
ALTER USER 'jack'@'%'
    IDENTIFIED WITH AUTHENTICATION INTEGRATION corp_ldap
    AS 'uid=jack,ou=users,dc=example,dc=com';
SHOW CREATE USER 'jack'@'%';
```

`Create Stmt` 显示绑定的集成和 DN。此时只能通过该集成登录。要恢复本地密码认证，执行以下语句。

```sql
ALTER USER 'jack'@'%' IDENTIFIED BY 'Replace_With_New_Pwd_1!';
SHOW CREATE USER 'jack'@'%';
```

结果中的 `IDENTIFIED BY ***` 表明已切换回本地密码。原来的密码策略不会自动恢复，如有需要请重新设置。

- 修改一个用户的注释
    
```sql
ALTER USER jack@'%' COMMENT "this is my first user"
```

- 修改密码并保留旧密码（自 4.2.1 起支持）

```sql
ALTER USER jack@'%' IDENTIFIED BY 'NewPwd_2026!' RETAIN CURRENT PASSWORD;
```

原密码和 `NewPwd_2026!` 均可登录。所有客户端切换到新密码后，删除保留的旧密码：

```sql
ALTER USER jack@'%' DISCARD OLD PASSWORD;
```

此后只有 `NewPwd_2026!` 可以登录。
