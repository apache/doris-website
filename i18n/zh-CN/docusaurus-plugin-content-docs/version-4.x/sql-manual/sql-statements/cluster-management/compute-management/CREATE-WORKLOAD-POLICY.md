---
{
    "title": "CREATE WORKLOAD POLICY",
    "language": "zh-CN",
    "description": "创建一个 Workload Policy，用于当一个查询满足一些条件时，就对该查询执行相应的动作。"
}
---

## 描述

创建一个 Workload Policy，用于当一个查询满足一些条件时，就对该查询执行相应的动作。

## 语法

```sql
CREATE WORKLOAD POLICY [ IF NOT EXISTS ] <workload_policy_name>
CONDITIONS(<conditions>) ACTIONS(<actions>)
[ PROPERTIES (<properties>) ]
```

## 必选参数

1. `<workload_policy_name>`: Workload Policy 的名字

2. `<conditions>`
    - `username`，自 4.1.3 起支持。按查询携带的用户名匹配，只支持 `=`，值不能为空。
    - `be_scan_bytes_from_remote_storage`，自 4.1.3 起支持。一个查询在单个 BE 上从远端存储扫描的累计字节数，阈值必须是非负整数。
    - be_scan_rows，一个 SQL 在单个 BE 进程内 Scan 的行数，如果这个 SQL 在 BE 上是多并发执行，那么就是多个并发的累加值。
    - be_scan_bytes，一个 SQL 在单个 BE 进程内 Scan 的字节数，如果这个 SQL 在 BE 上是多并发执行，那么就是多个并发的累加值，单位是字节。
    - query_time，一个 SQL 在单个 BE 进程上的运行时间，时间单位是毫秒。
    - query_be_memory_bytes，从 2.1.5 版本开始支持。一个 SQL 在单个 BE 进程内使用的内存用量，如果这个 SQL 在 BE 上是多并发执行，那么就是多个并发的累加值，单位是字节。

3. `<actions>`
    - cancel_query，取消查询。

## 可选参数

1. `<properties>`
    - enabled，取值为 true 或 false，默认值为 true，表示当前 Policy 处于启用状态，false 表示当前 Policy 处于禁用状态。
    - priority，取值范围为 0 到 100 的正整数，默认值为 0，代表 Policy 的优先级，该值越大，优先级越高。这个属性的主要作用是，当匹配到多个 Policy 时，选择优先级最高的 Policy。
    - workload_group，目前一个 Policy 可以绑定一个 Workload Group，代表这个 Policy 只对某个 Workload Group 生效。默认为空，代表对所有查询生效。

        由于 Workload Group 自身归属于 Compute Group，因此该属性的取值需要按以下规则书写：

        - **存算分离模式（Cloud 模式）**：必须使用完整的 `<compute_group>.<workload_group>` 形式，例如 `'workload_group'='compute_group_a.wg1'`。如果使用裸的 `<workload_group>` 形式、出现多于一个的 `.`、或前后存在空段（如 `.wg1`、`wg1.`），都会被拒绝并抛出 `workload_group must be '<compute_group>.<workload_group>' in cloud mode` 错误。
        - **存算一体模式（非 Cloud 模式）**：支持以下两种形式：
            - `<workload_group>`：默认绑定到默认 Resource Group（`default`）下的同名 Workload Group。
            - `<resource_group>.<workload_group>`：显式指定 Resource Group。此处的前缀实际指代 Resource Group（Tag），与存算分离模式共用语法只是为了形式统一。
            
            同样不允许多于一个的 `.` 或空段，违反将抛出 `workload_group must be '<workload_group>' or '<resource_group>.<workload_group>' in non-cloud mode` 错误。

## 权限控制

至少具备`ADMIN_PRIV`权限

## 示例

1. 新建一个 Workload Policy，作用是杀死所有查询时间超过 3s 的查询

    ```Java
    create workload policy kill_big_query conditions(query_time > 3000) actions(cancel_query)
    ```

2. 新建一个 Workload Policy，默认不开启

    ```Java
    create workload policy kill_big_query conditions(query_time > 3000) actions(cancel_query) properties('enabled'='false')
    ```

3. 新建一个只对存算分离模式下 `compute_group_a` 中的 Workload Group `wg1` 生效的 Policy（注意完整限定形式）

    ```Java
    create workload policy kill_big_query conditions(query_time > 3000) actions(cancel_query) properties('workload_group'='compute_group_a.wg1')
    ```

仅取消指定用户的大范围远端扫描：

```sql
CREATE WORKLOAD POLICY limit_remote_scan
CONDITIONS(username = 'test_user', be_scan_bytes_from_remote_storage > 10737418240)
ACTIONS(cancel_query);
```

策略生效后，`test_user` 的查询在任一 BE 上从远端扫描超过 10 GiB，且被策略检查命中时，查询会被取消。各 BE 独立统计，不能用集群总扫描量判断是否应当触发。
