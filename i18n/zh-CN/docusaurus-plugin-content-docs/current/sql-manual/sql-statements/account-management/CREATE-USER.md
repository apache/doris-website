---
{
    "title": "CREATE USER",
    "language": "zh-CN",
    "description": "创建 Doris 用户，设置本地密码、绑定认证集成或锁定账号，并通过 SHOW CREATE USER 检查认证方式。"
}
---

## 描述

`CREATE USER` 用于创建 Doris 用户。自 4.1.6 / 4.2.0 起，可以在创建用户时绑定一个认证集成，由指定的插件验证该账号的身份。

## 语法

```sql
CREATE USER [IF NOT EXISTS] <user_identity>
[IDENTIFIED BY [PASSWORD] <password>
 | IDENTIFIED WITH AUTHENTICATION INTEGRATION <integration_name> [AS '<external_identity>']]
[DEFAULT ROLE <role_name>]
[<password_policy>]
[ACCOUNT_LOCK | ACCOUNT_UNLOCK]
[REQUIRE {NONE | SAN '<san>'}]
[COMMENT '<comment>']

password_policy:
    1. PASSWORD_HISTORY { <n> | DEFAULT }
    2. PASSWORD_EXPIRE { DEFAULT | NEVER | INTERVAL <n> { DAY | HOUR | SECOND }}
    3. FAILED_LOGIN_ATTEMPTS <n>
    4. PASSWORD_LOCK_TIME { UNBOUNDED | <n> { DAY | HOUR | SECOND }}
```

## 必选参数

**1. `<user_identity>`**

> `'user_name'@'host'` 唯一标识一个账号。`host` 支持用 `%` 匹配任意字符串，省略时默认为 `'%'`。指定域名时使用 `'user_name'@('example.com')`，Doris 会将域名解析为 IP 地址。

## 可选参数

**1. `<password>`**

> `IDENTIFIED BY` 指定本地密码，`IDENTIFIED BY PASSWORD` 指定由 `PASSWORD()` 生成的值。不能同时设置本地密码和认证集成。

**2. `<role_name>`**

> 指定用户角色。
> 如果指定了角色，则会自动将该角色所拥有的权限赋予新创建的这个用户。如果不指定，则该用户默认没有任何权限。指定的 ROLE 必须已经存在。

**3. `<password_policy>`**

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
> 设置当前用户登录时，如果使用错误的密码登录 n 次后，账户将被锁定。如 `FAILED_LOGIN_ATTEMPTS 3 PASSWORD_LOCK_TIME 1 DAY` 表示如果 3 次错误登录，则账户会被锁定。
>  
> `PASSWORD_LOCK_TIME { UNBOUNDED | <n> { DAY | HOUR | SECOND }}`
>
> 设置如果账户被锁定，将设置锁定时间。如 `PASSWORD_LOCK_TIME 1 DAY` 表示账户会被锁定一天。

**4. `<comment>`**

> 指定用户注释

**5. `IDENTIFIED WITH AUTHENTICATION INTEGRATION`（4.1.6 / 4.2.0 起）**

> `<integration_name>` 是已创建的认证集成名称。`AS` 指定外部身份字符串，是否必填取决于插件。指定后，登录时插件返回的外部身份必须与保存的值完全匹配。不能为 `'root'@'%'` 或用户名为 `admin` 的账号绑定认证集成。
>
> Doris 按用户名和来源主机匹配账号。如果匹配的账号已绑定集成，只使用该集成认证。认证失败时不会尝试本地密码、其他集成或同名的其他账号。绑定期间不能设置本地密码策略或使用 `SET PASSWORD`。

**6. `ACCOUNT_LOCK` 和 `ACCOUNT_UNLOCK`**

> 自 4.1.6 / 4.2.0 起，可用 `ACCOUNT_LOCK` 在创建时禁止账号登录。本地账号和绑定账号都可以锁定。默认不锁定。需要允许登录时，执行 [ALTER USER](./ALTER-USER.md) 的 `ACCOUNT_UNLOCK` 操作。

**7. `REQUIRE`**

> `REQUIRE SAN 'DNS:client.example.com'` 要求客户端证书的主题备用名称（SAN）满足指定条件。`REQUIRE NONE` 不设置此条件。对绑定账号，证书匹配后仍须通过指定的集成认证。

## 权限控制

根据要执行的操作授予相应权限。

| 权限         | 对象         | 说明            |
|:------------|:------------|:--------------|
| GRANT_PRIV 或 ADMIN_PRIV | 全局 | 创建用户，包括为新用户绑定已有的认证集成 |
| ADMIN_PRIV | 全局 | 仅在需要创建认证集成时要求 |

## 示例

- 创建一个无密码用户（不指定 host，则等价于 jack@'%'）

```sql
CREATE USER 'jack';
```

- 创建一个有密码用户，允许从 '172.10.1.10' 登陆

```sql
CREATE USER jack@'172.10.1.10' IDENTIFIED BY '123456';
```

- 为了避免传递明文，用例 2 也可以使用下面的方式来创建

```sql
CREATE USER jack@'172.10.1.10' IDENTIFIED BY PASSWORD '*6BB4837EB74329105EE4568DDA7DC67ED2CA2AD9';
-- 使用 PASSWORD() 获取上面的值
SELECT PASSWORD('123456');
```

- 创建一个允许从 '192.168' 子网登陆的用户，同时指定其角色为 example_role

```sql
CREATE USER 'jack'@'192.168.%' DEFAULT ROLE 'example_role';
```

- 创建一个允许从域名 'example_domain' 登陆的用户

```sql
CREATE USER 'jack'@('example_domain') IDENTIFIED BY '12345';
```

- 创建一个用户，并指定一个角色

```sql
CREATE USER 'jack'@'%' IDENTIFIED BY '12345' DEFAULT ROLE 'my_role';
```

- 创建一个用户，设定密码 10 天后过期，并且设置如果 3 次错误登录则账户会被锁定一天。

```sql
CREATE USER 'jack' IDENTIFIED BY '12345' PASSWORD_EXPIRE INTERVAL 10 DAY FAILED_LOGIN_ATTEMPTS 3 PASSWORD_LOCK_TIME 1 DAY;
```

- 创建一个用户，并限制不可重置密码为最近 8 次是用过的密码。

```sql
CREATE USER 'jack' IDENTIFIED BY '12345' PASSWORD_HISTORY 8;
```

- 创建一个用户并添加注释

```sql
CREATE USER 'jack' COMMENT "this is my first user";
```

### 创建绑定 LDAP 认证集成的用户

自 4.1.6 / 4.2.0 起支持。先确认每台 FE 都能从 `authentication_plugins_dir`（默认 `${DORIS_HOME}/plugins/authentication`）加载 `ldap` 认证插件。创建集成只保存配置，绑定用户时才会检查插件。若出现 `No authentication plugin factory found for type: ldap`，请检查插件及其依赖是否已部署。

以下示例假设 FE 信任 LDAP 服务器证书，LDAP 允许匿名查询目录，用户位于 `ou=users,dc=example,dc=com` 下，登录名对应 `uid`。请按实际目录替换服务地址、基础 DN 和用户 DN。若已有可用的集成，可跳过第一条语句并使用已有集成名。

```sql
CREATE AUTHENTICATION INTEGRATION corp_ldap
PROPERTIES (
    'type' = 'ldap',
    'server' = 'ldaps://ldap.example.com:636',
    'base_dn' = 'dc=example,dc=com'
);

CREATE USER 'alice'@'%'
    IDENTIFIED WITH AUTHENTICATION INTEGRATION corp_ldap
    AS 'uid=alice,ou=users,dc=example,dc=com';

SHOW CREATE USER 'alice'@'%';
```

执行后，`Create Stmt` 中应显示 `corp_ldap` 和指定的 DN。LDAP 插件要求客户端通过 TLS 向 FE 传递密码。请用支持明文密码插件的 MySQL 客户端连接，验证 LDAP 登录。HTTP Basic、Flight SQL 的本地密码认证及 Stream Load 的密码或证书认证均不能代替绑定的集成。

