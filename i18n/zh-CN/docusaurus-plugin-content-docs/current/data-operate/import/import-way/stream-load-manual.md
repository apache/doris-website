---
{
    "title": "Stream Load",
    "language": "zh-CN",
    "description": "Stream Load 通过 HTTP 协议同步导入本地文件或数据流到 Doris，支持 CSV/JSON/Parquet/ORC 格式，保证导入原子性。",
    "keywords": [
        "Stream Load",
        "Doris 数据导入",
        "HTTP 导入",
        "CSV 导入",
        "JSON 导入",
        "同步导入",
        "Doris Streamloader",
        "curl 导入",
        "原子性导入"
    ]
}
---

<!-- 知识类型: 操作指南 + 配置参数参考 -->
<!-- 适用场景: 数据导入 / 本地文件导入 / 流式数据写入 -->

Stream Load 支持通过 HTTP 协议将本地文件或数据流导入到 Doris 中。Stream Load 是一个同步导入方式，执行导入后返回导入结果，可以通过请求的返回判断导入是否成功。一般来说，可以使用 Stream Load 导入 10GB 以下的文件，如果文件过大，建议将文件进行切分后使用 Stream Load 进行导入。Stream Load 可以保证一批导入任务的原子性，要么全部导入成功，要么全部导入失败。

:::tip

相比于直接使用 `curl` 的单并发导入，更推荐使用专用导入工具 Doris Streamloader。该工具是一款用于将数据导入 Doris 数据库的专用客户端工具，可以提供**多并发导入**的功能，降低大数据量导入的耗时。点击 [Doris Streamloader 文档](../../../connection-integration/data-integration/doris-streamloader) 了解使用方法与实践详情。

:::

## 使用场景

Stream Load 适用于以下典型场景：

- 将本地或远程的 CSV、JSON、Parquet、ORC 格式文件导入 Doris；
- 通过程序（Java、Go、Python 等）以 HTTP 流式方式持续写入数据；
- 需要保证一次导入作业的原子性（全部成功或全部失败）；
- 单文件大小通常在 10GB 以内（更大文件建议切分后导入或使用 Doris Streamloader）。

在导入 CSV 文件时，需要明确区分空值（null）与空字符串：

- 空值（null）：使用 `\N` 表示。例如 `a,\N,b` 表示中间列的值为 null。
- 空字符串：当两个分隔符之间没有任何字符时表示空字符串。例如 `a,,b` 中，两个逗号之间没有字符，表示中间列的值为空字符串。

## 基本原理

<!-- 知识类型: 架构原理 -->

在使用 Stream Load 时，需要通过 HTTP 协议发起导入作业给 FE 节点，FE 会以轮询方式，重定向（redirect）请求给一个 BE 节点以达到负载均衡的效果。也可以直接发送 HTTP 请求作业给指定的 BE 节点。在 Stream Load 中，Doris 会选定一个节点作为 Coordinator 节点。Coordinator 节点负责接受数据并分发数据到其他节点上。

下图展示了 Stream Load 的主要流程：

![Stream Load 基本原理](/images/stream-load.png)

执行流程如下：

1. Client 向 FE 提交 Stream Load 导入作业请求。
2. FE 会轮询选择一台 BE 作为 Coordinator 节点，负责导入作业调度，然后返回给 Client 一个 HTTP 重定向。
3. Client 连接 Coordinator BE 节点，提交导入请求。
4. Coordinator BE 会分发数据给相应 BE 节点，导入完成后会返回导入结果给 Client。
5. Client 也可以直接通过指定 BE 节点作为 Coordinator，直接分发导入作业。

## 快速上手

<!-- 知识类型: 操作步骤 -->

Stream Load 通过 HTTP 协议提交和传输。下例以 curl 工具为例，演示通过 Stream Load 提交导入作业。

### 前置检查

Stream Load 需要对目标表的 INSERT 权限。如果没有 INSERT 权限，可以通过 [GRANT](../../../sql-manual/sql-statements/account-management/GRANT-TO) 命令给用户授权。

### 创建导入作业

#### 导入 CSV 数据

1. 创建导入数据

    创建 CSV 文件 streamload_example.csv 文件。具体内容如下：

    ```sql
    1,Emily,25
    2,Benjamin,35
    3,Olivia,28
    4,Alexander,60
    5,Ava,17
    6,William,69
    7,Sophia,32
    8,James,64
    9,Emma,37
    10,Liam,64
    ```

2. 创建导入 Doris 表

    在 Doris 中创建被导入的表，具体语法如下：

    ```sql
    CREATE TABLE testdb.test_streamload(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. 启用导入作业

    通过 `curl` 命令可以提交 Stream Load 导入作业。

    ```shell
    curl --location-trusted -u <doris_user>:<doris_password> \
        -H "Expect:100-continue" \
        -H "column_separator:," \
        -H "columns:user_id,name,age" \
        -T streamload_example.csv \
        -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
    ```

    Stream Load 是一种同步导入方式，导入结果会直接返回给用户。

    ```sql
    {
        "TxnId": 3,
        "Label": "123",
        "Comment": "",
        "TwoPhaseCommit": "false",
        "Status": "Success",
        "Message": "OK",
        "NumberTotalRows": 10,
        "NumberLoadedRows": 10,
        "NumberFilteredRows": 0,
        "NumberUnselectedRows": 0,
        "LoadBytes": 118,
        "LoadTimeMs": 173,
        "BeginTxnTimeMs": 1,
        "StreamLoadPutTimeMs": 70,
        "ReadDataTimeMs": 2,
        "WriteDataTimeMs": 48,
        "CommitAndPublishTimeMs": 52
    }
    ```

4. 查看导入数据

    ```sql
    mysql> select count(*) from testdb.test_streamload;
    +----------+
    | count(*) |
    +----------+
    |       10 |
    +----------+
    ```

#### 导入 JSON 数据

1. 创建导入数据

    创建 JSON 文件 streamload_example.json。具体内容如下：

    ```sql
    [
    {"userid":1,"username":"Emily","userage":25},
    {"userid":2,"username":"Benjamin","userage":35},
    {"userid":3,"username":"Olivia","userage":28},
    {"userid":4,"username":"Alexander","userage":60},
    {"userid":5,"username":"Ava","userage":17},
    {"userid":6,"username":"William","userage":69},
    {"userid":7,"username":"Sophia","userage":32},
    {"userid":8,"username":"James","userage":64},
    {"userid":9,"username":"Emma","userage":37},
    {"userid":10,"username":"Liam","userage":64}
    ]
    ```

2. 创建导入 Doris 表

    在 Doris 中创建被导入的表，具体语法如下：

    ```sql
    CREATE TABLE testdb.test_streamload(
        user_id            BIGINT       NOT NULL COMMENT "user id",
        name               VARCHAR(20)           COMMENT "name",
        age                INT                   COMMENT "age"
    )
    DUPLICATE KEY(user_id)
    DISTRIBUTED BY HASH(user_id) BUCKETS 10;
    ```

3. 启用导入作业

    通过 `curl` 命令可以提交 Stream Load 导入作业。

    ```shell
    curl --location-trusted -u <doris_user>:<doris_password> \
        -H "label:124" \
        -H "Expect:100-continue" \
        -H "format:json" -H "strip_outer_array:true" \
        -H "jsonpaths:[\"$.userid\", \"$.username\", \"$.userage\"]" \
        -H "columns:user_id,name,age" \
        -T streamload_example.json \
        -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
    ```

    :::info 备注

    若 JSON 文件内容不是 JSON Array，而是每行一个 JSON 对象，添加 Header `-H "strip_outer_array:false"` `-H "read_json_by_line:true"`。
    如果需要将 JSON 文件中根节点的 JSON 对象导入，jsonpaths 需要指定为 `$.`，如：`-H "jsonpaths:[\"$.\"]"`。

    :::

    Stream Load 是一种同步导入方式，导入结果会直接返回给用户。

    ```sql
    {
        "TxnId": 7,
        "Label": "125",
        "Comment": "",
        "TwoPhaseCommit": "false",
        "Status": "Success",
        "Message": "OK",
        "NumberTotalRows": 10,
        "NumberLoadedRows": 10,
        "NumberFilteredRows": 0,
        "NumberUnselectedRows": 0,
        "LoadBytes": 471,
        "LoadTimeMs": 52,
        "BeginTxnTimeMs": 0,
        "StreamLoadPutTimeMs": 11,
        "ReadDataTimeMs": 0,
        "WriteDataTimeMs": 23,
        "CommitAndPublishTimeMs": 16
    }
    ```

### 查看导入作业

默认情况下，Stream Load 是同步返回给 Client，所以系统模式是不记录 Stream Load 历史作业的。如果需要记录，则在 be.conf 中添加配置 `enable_stream_load_record=true`。具体配置可以参考 [BE 配置项](../../../admin-manual/config/be-config)。

配置后，可以通过 `show stream load` 命令查看已完成的 Stream Load 任务。

```sql
mysql> show stream load from testdb;
+-------+--------+-----------------+---------------+---------+---------+------+-----------+------------+--------------+----------------+-----------+-------------------------+-------------------------+------+---------+
| Label | Db     | Table           | ClientIp      | Status  | Message | Url  | TotalRows | LoadedRows | FilteredRows | UnselectedRows | LoadBytes | StartTime               | FinishTime              | User | Comment |
+-------+--------+-----------------+---------------+---------+---------+------+-----------+------------+--------------+----------------+-----------+-------------------------+-------------------------+------+---------+
| 12356 | testdb | test_streamload | 192.168.88.31 | Success | OK      | N/A  | 10        | 10         | 0            | 0              | 118       | 2023-11-29 08:53:00.594 | 2023-11-29 08:53:00.650 | root |         |
+-------+--------+-----------------+---------------+---------+---------+------+-----------+------------+--------------+----------------+-----------+-------------------------+-------------------------+------+---------+
1 row in set (0.00 sec)
```

### 取消导入作业

用户无法手动取消 Stream Load，Stream Load 在超时或者导入错误后会被系统自动取消。

### 绑定 Compute Group

用户可以指定 Stream Load 在具体的某个 Compute Group 上运行。

**存算分离模式**

存算分离模式下指定 Compute Group 的方式如下：

1. 通过 HTTP Header 参数指定。

    ```text
    -H "cloud_cluster:cluster1"
    ```

    从 Doris 4.0.0 开始，你也可以使用 `compute_group` 参数来指定：

    ```text
    -H "compute_group:cluster1"
    ```

    同时设置 `compute_group` 与 `cloud_cluster` 时，以 `compute_group` 为准。

2. 在 Stream Load 绑定的 user 属性中指定 Compute Group。如果 user 属性和 HTTP Header 同时指定了 Compute Group，那么以 Header 中指定的 Compute Group 为准。

    ```text
    set property for user1 'default_compute_group'='cluster1';
    ```

3. 如果 user 属性中和 HTTP Header 中均未指定 Compute Group，那么会从 Stream Load 绑定的 user 有权限访问的 Compute Group 中选择一个。如果 user 没有任何有权限访问的 Compute Group，那么导入就会失败。

:::info 版本说明（4.0.8 / 4.1.4）

Doris 4.0 系列自 4.0.8 版本起、4.1 系列自 4.1.4 版本起，修复了存算分离模式下 Stream Load 的 Compute Group 路由与执行计划不一致的问题：

- `compute_group` Header 的优先级高于 `cloud_cluster`，此前 FE 只识别 `cloud_cluster`。
- 生成执行计划时，统一使用**实际接收请求的 BE 所属的 Compute Group**，避免计划落在与执行位置不同的 Compute Group 上。
- 该路径同时会校验导入账号对目标 Compute Group 的访问权限、Compute Group 是否存在及其状态。因此，如果导入账号对实际承载请求的 Compute Group 没有权限，升级后该导入会失败并报权限错误，需要为账号补充相应授权。

:::

:::info 版本说明（4.1.4）

自 4.1.4 版本起，BE 上的 Stream Load 相关接口（`PUT /api/{db}/{table}/_stream_load`、`PUT /api/_http_stream`、`PUT /api/{db}/_stream_load_2pc`）不再做全局 `LOAD` 权限预检查，鉴权统一在 FE 侧按实际的库表进行。

因此，只拥有库 / 表级 `LOAD_PRIV`（没有全局 `LOAD` 权限）的账号现在也可以正常执行 Stream Load 和 2PC 提交 / 回滚。

:::

**存算一体模式**

存算一体模式下，只支持通过 Stream Load 绑定的 user 属性指定 Compute Group，如果 user 属性中未指定，那么就会选择名为 `default` 的 Compute Group。

```text
set property for user1 'resource_tags.location'='group_1';
```

### Group Commit 权限检查

4.1.6 / 4.2.0 起，标准 Stream Load 显式启用 Group Commit 时，FE 在规划前校验请求。使用账号密码时，需要目标表的 `LOAD` 权限。启用批量提交不会跳过认证。

## 参考手册

<!-- 知识类型: 配置参数参考 -->

### 导入命令

Stream Load 导入语法如下：

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
  -H "Expect:100-continue" [-H ""...] \
  -T <file_path> \
  -XPUT http://fe_host:http_port/api/{db}/{table}/_stream_load
```

Stream Load 操作支持 HTTP 分块导入（HTTP chunked）与 HTTP 非分块导入方式。对于非分块导入方式，必须要有 Content-Length 来标示上传内容的长度，这样能保证数据的完整性。

### 导入配置参数

#### FE 配置

**1. stream_load_default_timeout_second**

| 项目         | 说明                                |
| ------------ | ----------------------------------- |
| 默认值       | 259200（s）                         |
| 动态配置     | 是                                  |
| FE Master 独有配置 | 是                            |

参数描述：Stream Load 默认的超时时间。导入任务的超时时间（以秒为单位），导入任务在设定的 timeout 时间内未完成则会被系统取消，变成 CANCELLED。如果导入的源文件无法在规定时间内完成导入，用户可以在 Stream Load 请求中设置单独的超时时间。或者调整 FE 的参数 `stream_load_default_timeout_second` 来设置全局的默认超时时间。

#### BE 配置

**1. streaming_load_max_mb**

| 项目     | 说明           |
| -------- | -------------- |
| 默认值   | 102400（MB）   |
| 动态配置 | 是             |

参数描述：Stream Load 请求体的最大大小。源码默认值为 102400 MB（100 GB），实际限制以部署环境中的 BE 配置为准。未设置 `read_json_by_line=true` 的 JSON 导入还受 `streaming_load_json_max_mb` 限制。

请求超过实际限制时，可拆分数据批次，或联系管理员调整配置。

对于托管云服务，应使用服务提供的配置管理方式或联系管理员，无需直接访问 BE 主机。

**版本说明：**

- 在 3.x 系列中，`streaming_load_max_mb` 的默认值从 Doris 3.0.2 起由 10240 MB（10 GB）提高到 102400 MB（100 GB）；3.0.0 和 3.0.1 的默认值仍为 10 GB。
- 2.1 系列从 2.1.7 起进行相同调整。
- 4.x 和 dev 沿用 100 GB 的默认值。实际生效值以部署环境配置为准。

#### Header 参数

可以通过 HTTP 的 Header 部分来传入导入参数。具体参数介绍如下：

| 标签                            | 参数说明                                                     |
| ------------------------------- | ------------------------------------------------------------ |
| label                           | 用于指定 Doris 该次导入的标签，标签相同的数据无法多次导入。如果不指定 label，Doris 会自动生成一个标签。用户可以通过指定 label 的方式来避免一份数据重复导入的问题。Doris 默认保留三天内的导入作业标签，可以 `label_keep_max_second` 调整保留时长。例如，指定本次导入 label 为 123，需要指定命令 `-H "label:123"`。label 的使用，可以防止用户重复导入相同的数据。强烈推荐用户同一批次数据使用相同的 label。这样同一批次数据的重复请求只会被接受一次，保证了 At-Most-Once 当 label 对应的导入作业状态为 CANCELLED 时，该 label 可以再次被使用。 |
| column_separator                | 用于指定导入文件中的列分隔符，默认为 `\t`。如果是不可见字符，则需要加 `\x` 作为前缀，使用十六进制来表示分隔符。可以使用多个字符的组合作为列分隔符。例如，hive 文件的分隔符 `\x01`，需要指定命令 `-H "column_separator:\x01"`。 |
| line_delimiter                  | 用于指定导入文件中的换行符，默认为 `\n`。可以使用做多个字符的组合作为换行符。例如，指定换行符为 `\n`，需要指定命令 `-H "line_delimiter:\n"`。 |
| columns                         | 用于指定导入文件中的列和 table 中的列的对应关系。如果源文件中的列正好对应表中的内容，那么是不需要指定这个字段的内容的。如果源文件与表 schema 不对应，那么需要这个字段进行一些数据转换。有两种形式 column：直接对应导入文件中的字段，直接使用字段名表示衍生列，语法为 `column_name = expression`。详细案例参考 [导入过程中数据转换](../../../data-operate/import/load-data-convert)。 |
| where                           | 用于抽取部分数据。用户如果有需要将不需要的数据过滤掉，那么可以通过设定这个选项来达到。例如，只导入 k1 列等于 20180601 的数据，那么可以在导入时候指定 `-H "where: k1 = 20180601"`。 |
| max_filter_ratio                | 最大容忍可过滤（数据不规范等原因）的数据比例，默认零容忍。取值范围是 0~1。当导入的错误率超过该值，则导入失败。数据不规范不包括通过 where 条件过滤掉的行。例如，最大程度保证所有正确的数据都可以导入（容忍度 100%），需要指定命令 `-H "max_filter_ratio:1"`。 |
| partitions                      | 用于指定这次导入所涉及的 partition。如果用户能够确定数据对应的 partition，推荐指定该项。不满足这些分区的数据将被过滤掉。例如，指定导入到 p1, p2 分区，需要指定命令 `-H "partitions: p1, p2"`。 |
| timeout                         | 指定导入的超时时间。单位秒。默认是 600 秒。可设置范围为 1 秒 ~ 259200 秒。例如，指定导入超时时间为 1200s，需要指定命令 `-H "timeout:1200"`。 |
| strict_mode                     | 用户指定此次导入是否开启严格模式，默认为关闭。例如，指定开启严格模式，需要指定命令 `-H "strict_mode:true"`。 |
| timezone                        | 指定本次导入所使用的时区。默认为集群当前时区。该参数会影响所有导入涉及的和时区有关的函数结果。例如，指定导入时区为 Africa/Abidjan，需要指定命令 `-H "timezone:Africa/Abidjan"`。 |
| exec_mem_limit                  | 导入内存限制。默认为 2GB。单位为字节。                       |
| format                          | 指定导入数据格式，默认是 CSV 格式。目前支持以下格式：CSV, JSON, arrow, csv_with_names（支持 csv 文件行首过滤）csv_with_names_and_types（支持 CSV 文件前两行过滤）Parquet, ORC。例如，指定导入数据格式为 JSON，需要指定命令 `-H "format:json"`。 |
| jsonpaths                       | 导入 JSON 数据格式有两种方式：简单模式：没有指定 jsonpaths 为简单模式，这种模式要求 JSON 数据是对象类型；匹配模式：用于 JSON 数据相对复杂，需要通过 jsonpaths 参数匹配对应的 value。在简单模式下，要求 JSON 中的 key 列与表中的列名是一一对应的，如 JSON 数据 `{"k1":1, "k2":2, "k3":"hello"}`，其中 k1、k2 及 k3 分别对应表中的列。 |
| strip_outer_array               | 指定 strip_outer_array 为 true 时表示 JSON 数据以数组对象开始且将数组对象中进行展平，默认为 false。在 JSON 数据的最外层是 `[]` 表示的数组时，需要设置 strip_outer_array 为 true。如以下示例数据，在设置 strip_outer_array 为 true 后，导入 Doris 中生成两行数据 `[{"k1" : 1, "v1" : 2},{"k1" : 3, "v1" : 4}]`。 |
| json_root                       | json_root 为合法的 jsonpath 字符串，用于指定 json document 的根节点，默认值为 ""。 |
| merge_type                      | 数据的合并类型，支持三种类型：<br/>- APPEND（默认值）：表示这批数据全部追加到现有数据中<br/>- DELETE：表示删除与这批数据 Key 相同的所有行<br/>- MERGE：需要与 DELETE 条件联合使用，表示满足 DELETE 条件的数据按照 DELETE 语义处理，其余的按照 APPEND 语义处理<br/>例如，指定合并模式为 MERGE：`-H "merge_type: MERGE" -H "delete: flag=1"` |
| delete                          | 仅在 MERGE 下有意义，表示数据的删除条件                      |
| function_column.sequence_col    | 只适用于 UNIQUE KEYS 模型，相同 Key 列下，保证 Value 列按照 source_sequence 列进行 REPLACE。source_sequence 可以是数据源中的列，也可以是表结构中的一列。 |
| fuzzy_parse                     | 布尔类型，为 true 表示 JSON 将以第一行为 schema 进行解析。开启这个选项可以提高 json 导入效率，但是要求所有 json 对象的 key 的顺序和第一行一致，默认为 false，仅用于 JSON 格式 |
| num_as_string                   | 布尔类型，为 true 表示在解析 JSON 数据时会将数字类型转为字符串，确保不会出现精度丢失的情况下进行导入。 |
| read_json_by_line               | 布尔类型，为 true 表示支持每行读取一个 JSON 对象，默认值为 false。 |
| send_batch_parallelism          | 整型，用于设置发送批处理数据的并行度，如果并行度的值超过 BE 配置中的 `max_send_batch_parallelism_per_job`，那么作为协调点的 BE 将使用 `max_send_batch_parallelism_per_job` 的值。 |
| hidden_columns                  | 用于指定导入数据中包含的隐藏列，在 Header 中不包含 Columns 时生效，多个 hidden column 用逗号分割。系统会使用用户指定的数据导入数据。在下例中，导入数据中最后一列数据为 `__DORIS_SEQUENCE_COL__`。`hidden_columns: __DORIS_DELETE_SIGN__,__DORIS_SEQUENCE_COL__` |
| load_to_single_tablet           | 布尔类型，为 true 表示支持一个任务只导入数据到对应分区的一个 Tablet，默认值为 false。该参数只允许在对带有 random 分桶的 OLAP 表导数的时候设置。 |
| compress_type                   | 指定输入文件的压缩格式。CSV 支持 gz、lzo、bz2、lz4、lzop、deflate 等。自 4.1.3 起，ZSTD 压缩的 CSV 和逐行 JSON 可使用 `compress_type: zstd`。 |
| trim_double_quotes              | 布尔类型，默认值为 false，为 true 时表示裁剪掉 CSV 文件每个字段最外层的双引号。 |
| skip_lines                      | 整数类型，默认值为 0，含义为跳过 CSV 文件的前几行。当设置 format 设置为 `csv_with_names` 或 `csv_with_names_and_types` 时，该参数会失效。 |
| comment                         | 字符串类型，默认值为空。给任务增加额外的信息。               |
| enclose                         | 指定包围符。当 CSV 数据字段中含有行分隔符或列分隔符时，为防止意外截断，可指定单字节字符作为包围符起到保护作用。例如列分隔符为 ","，包围符为 "'"，数据为 "a,'b,c'"，则 "b,c" 会被解析为一个字段。注意：当 enclose 设置为 `"` 时，trim_double_quotes 一定要设置为 true。 |
| escape                          | 指定转义符。用于转义在字段中出现的与包围符相同的字符。例如数据为 "a,'b,'c'"，包围符为 "'"，希望 "b,'c" 被作为一个字段解析，则需要指定单字节转义符，例如 "\\"，将数据修改为 "a,'b,\\'c'"。 |
| memtable_on_sink_node           | 导入数据的时候是否开启 MemTable 前移，默认为 false。         |
| unique_key_update_mode          | Unique 表上的更新模式，目前仅对 Merge-On-Write Unique 表有效，一共支持三种类型 `UPSERT`, `UPDATE_FIXED_COLUMNS`, `UPDATE_FLEXIBLE_COLUMNS`。`UPSERT`：表示以 upsert 语义导入数据；`UPDATE_FIXED_COLUMNS`：表示以[部分列更新](../../../data-operate/update/partial-column-update.md#主键模型的列更新)的方式导入数据；`UPDATE_FLEXIBLE_COLUMNS`：表示以[灵活部分列更新](../../../data-operate/update/partial-column-update.md#灵活部分列更新)的方式导入数据。 |
| partial_update_new_key_behavior | Unique 表上进行部分列更新或灵活列更新时，对新插入行的处理方式。有两种类型 `APPEND`、`ERROR`。<br/>- `APPEND`：允许插入新行数据<br/>- `ERROR`：插入新行时倒入失败并报错 |

### 导入返回值

Stream Load 是一种同步的导入方式，导入结果会通过创建导入的返回值直接给用户，如下所示：

```sql
{
    "TxnId": 1003,
    "Label": "b6f3bc78-0d2c-45d9-9e4c-faa0a0149bee",
    "Status": "Success",
    "ExistingJobStatus": "FINISHED", // optional
    "Message": "OK",
    "NumberTotalRows": 1000000,
    "NumberLoadedRows": 1000000,
    "NumberFilteredRows": 1,
    "NumberUnselectedRows": 0,
    "LoadBytes": 40888898,
    "LoadTimeMs": 2144,
    "BeginTxnTimeMs": 1,
    "StreamLoadPutTimeMs": 2,
    "ReadDataTimeMs": 325,
    "WriteDataTimeMs": 1933,
    "CommitAndPublishTimeMs": 106,
    "ErrorURL": "http://192.168.1.1:8042/api/_load_error_log?file=__shard_0/error_log_insert_stmt_db18266d4d9b4ee5-abb00ddd64bdf005_db18266d4d9b4ee5_abb00ddd64bdf005"
}
```

其中，返回结果参数如下表说明：

| 参数名称               | 说明                                                         |
| ---------------------- | ------------------------------------------------------------ |
| TxnId                  | 导入事务的 ID                                                |
| Label                  | 导入作业的 label，通过 `-H "label:<label_id>"` 指定          |
| Status                 | 导入的最终状态：<br/>- Success：表示导入成功<br/>- Publish Timeout：该状态也表示导入已经完成，但数据可能会延迟可见，无需重试<br/>- Label Already Exists：Label 重复，需要更换 label<br/>- Fail：导入失败 |
| ExistingJobStatus      | 已存在的 Label 对应的导入作业的状态。这个字段只有在当 Status 为 "Label Already Exists" 时才会显示。用户可以通过这个状态，知晓已存在 Label 对应的导入作业的状态。"RUNNING" 表示作业还在执行，"FINISHED" 表示作业成功。 |
| Message                | 导入错误信息                                                 |
| NumberTotalRows        | 导入总处理的行数                                             |
| NumberLoadedRows       | 成功导入的行数                                               |
| NumberFilteredRows     | 数据质量不合格的行数                                         |
| NumberUnselectedRows   | 被 where 条件过滤的行数                                      |
| LoadBytes              | 导入的字节数                                                 |
| LoadTimeMs             | 导入完成时间。单位毫秒                                       |
| BeginTxnTimeMs         | 向 FE 请求开始一个事务所花费的时间，单位毫秒                 |
| StreamLoadPutTimeMs    | 向 FE 请求获取导入数据执行计划所花费的时间，单位毫秒         |
| ReadDataTimeMs         | 读取数据所花费的时间，单位毫秒                               |
| WriteDataTimeMs        | 执行写入数据操作所花费的时间，单位毫秒                       |
| CommitAndPublishTimeMs | 向 FE 请求提交并且发布事务所花费的时间，单位毫秒             |
| ErrorURL               | 如果有数据质量问题，通过访问这个 URL 查看具体错误行          |

通过 ErrorURL 可以查看因为数据质量不佳导致的导入失败数据。使用命令 `curl "<ErrorURL>"` 命令直接查看错误数据的信息。

### 导入 ZSTD 压缩文件

自 4.1.3 起，可直接发送 ZSTD 压缩的数据。请按快速上手准备好表和导入账号。下例假设 `events.csv.zst` 解压后是与目标表列顺序一致的逗号分隔数据。请提前在环境变量中设置 FE 地址、端口、账号、密码、数据库和表名。

```bash
curl --location-trusted -u "$DORIS_USER:$DORIS_PASSWORD" \
  -H "Expect: 100-continue" -H "format: csv" -H "column_separator: ," \
  -H "compress_type: zstd" -T events.csv.zst \
  "http://$FE_HOST:$FE_HTTP_PORT/api/$DB/$TABLE/_stream_load"
```

正常提交后响应的 `Status` 为 `Success`。核对 `NumberLoadedRows` 与文件行数是否一致。若输入为每行一个 JSON 对象，使用 `format: json` 和 `read_json_by_line: true` 替换上述 CSV 格式和分隔符请求头，保留压缩设置。

### 在列映射中引用加密密钥

自 4.1.3 起，Stream Load 和 Routine Load 均可在 `AES_ENCRYPT` 中用 `KEY 库名.密钥名` 引用已有的 ENCRYPTKEY。假设源文件依次包含编号、名称和待加密内容，目标表的 `encrypted_data` 为字符串列，账号可使用 `demo.load_key`，即可使用以下 Stream Load 请求头。

```text
columns: id, name, tmp_data, encrypted_data=TO_BASE64(AES_ENCRYPT(tmp_data, KEY demo.load_key))
```

`tmp_data` 只接收源字段。目标列保存密文的 Base64 文本。

## 导入举例

<!-- 知识类型: 操作示例 -->
<!-- 适用场景: 多场景导入实践 -->

### 设置导入超时时间与最大导入

导入任务的超时时间（以秒为单位），导入任务在设定的 timeout 时间内未完成则会被系统取消，变成 CANCELLED。通过指定参数 timeout 或者在 fe.conf 中添加参数 `stream_load_default_timeout_second`，可以调整 Stream Load 的导入超时时间。

在导入前需要根据文件大小计算导入的超时时间，如 100GB 的文件，预估 50MB/s 的性能导入：

```sql
导入时间 ≈ 100GB / 50MB/s ≈ 2048s 
```

通过以下命令可以指定 timeout 3000s 创建 Stream Load 导入任务：

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "timeout:3000" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 设置导入最大容错率

Doris 的导入任务可以容忍一部分格式错误的数据。容忍率通过 `max_filter_ratio` 设置。默认为 0，即表示当有一条错误数据时，整个导入任务将会失败。如果用户希望忽略部分有问题的数据行，可以将次参数设置为 0~1 之间的数值，Doris 会自动跳过哪些数据格式不正确的行。关于容忍率的一些计算方式，可以参阅 [数据转换](../../../data-operate/import/load-data-convert) 文档。

通过以下命令可以指定 `max_filter_ratio` 容忍度为 0.4 创建 Stream Load 导入任务：

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "max_filter_ratio:0.4" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 设置导入过滤条件

导入过程中可以通过 WHERE 参数对导入的数据进行条件过滤。被过滤的数据不会参与到 filter ratio 的计算中，不影响 `max_filter_ratio` 的设置。在导入结束后，可以通过查看 `num_rows_unselected` 获取过滤的行数。

通过以下命令可以指定 WHERE 过滤条件创建 Stream Load 导入任务：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "where:age>=35" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 导入指定分区数据

将本地文件中的数据导入到表中的 p1, p2 分区，允许 20% 的错误率。

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "label:123" \
    -H "Expect:100-continue" \
    -H "max_filter_ratio:0.2" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -H "partitions: p1, p2" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 指定导入时区

`DATETIME`、`TIMESTAMP_NS` 等不带时区的类型不包含时区信息，存储值不因 Doris 系统时区变化而发生变化。因此，导入带时区的数据时，会先将其转换为指定目标时区中的日期时间，再以不带时区的形式存储。在 Doris 中，目标时区由会话变量 `time_zone` 表示。

而在导入中，我们的目标时区通过参数 `timezone` 指定，该变量在发生时区转换、运算时区敏感函数时将会替代 session variable `time_zone`。因此，如果没有特殊情况，在导入事务中应当设定 `timezone` 与当前 Doris 集群的 `time_zone` 一致。此时意味着所有带时区的时间数据，均会发生向该时区的转换。

例如，Doris 系统时区为 "+08:00"，导入数据中的时间列包含两条数据，分别为 "2012-01-01 01:00:00+00:00" 和 "2015-12-12 12:12:12-08:00"，则我们在导入时通过 `-H "timezone: +08:00"` 指定导入事务的时区后，这两条数据都会向该时区发生转换，从而得到结果 "2012-01-01 09:00:00" 和 "2015-12-13 04:12:12"。

更多关于时区解读可参考文档 [时区](../../../admin-manual/cluster-management/time-zone)。

### 使用 Streaming 方式导入

Stream Load 是基于 HTTP 的协议进行导入，所以是支持使用程序，比如 Java、Go 或者 Python 等程序来流式写入，这也是为什么起名叫 Stream Load 的原因。

下面通过 `bash` 的命令管道来举例这种使用方式，这种导入的数据就是程序流式生成的，而不是本地文件。

```shell
seq 1 10 | awk '{OFS="\t"}{print $1, $1 * 10}' | curl --location-trusted -u root -T - http://host:port/api/testDb/testTbl/_stream_load
```

### 设置 CSV 首行过滤导入

文件数据：

```Plain
 id,name,age
 1,doris,20
 2,flink,10
```

通过指定 `format=csv_with_names` 过滤首行导入：

```Plain
curl --location-trusted -u root -T test.csv  -H "label:1" -H "format:csv_with_names" -H "column_separator:," http://host:port/api/testDb/testTbl/_stream_load
```

### 指定 merge_type 进行 Delete 操作

在 Stream Load 中有三种导入类型：APPEND、DELETE 与 MERGE。可以通过指定参数 `merge_type` 进行调整。如想指定将与导入数据 Key 相同的数据全部删除，可以使用以下命令：

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "merge_type: DELETE" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

如导入数据前表中数据为：

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      3 |        2 | tom      |    2 |
|      4 |        3 | bush     |    3 |
|      5 |        3 | helen    |    3 |
+--------+----------+----------+------+
```

导入数据为：

```sql
3,2,tom,0
```

导入后会删除原表数据，变成以下结果集：

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      4 |        3 | bush     |    3 |
|      5 |        3 | helen    |    3 |
+--------+----------+----------+------+
```

### 指定 merge_type 进行 Merge 操作

指定 `merge_type` 为 MERGE，可以将导入的数据 MERGE 到表中。MERGE 语义需要结合 DELETE 条件联合使用，表示满足 DELETE 条件的数据按照 DELETE 语义处理，其余按照 APPEND 语义添加到表中。如下面操作表示删除 siteid 为 1 的行，其余数据添加到表中：

```shell
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "merge_type: MERGE" \
    -H "delete: siteid=1" \
    -H "column_separator:," \
    -H "columns:user_id,name,age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

如导入前的数据为：

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      4 |        3 | bush     |    3 |
|      5 |        3 | helen    |    3 |
|      1 |        1 | jim      |    2 |
+--------+----------+----------+------+
```

导入的数据为：

```sql
2,1,grace,2
3,2,tom,2
1,1,jim,2
```

导入后，将按照条件删除 siteid = 1 的行，siteid 为 2 与 3 的行会添加到表中：

```sql
+--------+----------+----------+------+
| siteid | citycode | username | pv   |
+--------+----------+----------+------+
|      4 |        3 | bush     |    3 |
|      2 |        1 | grace    |    2 |
|      3 |        2 | tom      |    2 |
|      5 |        3 | helen    |    3 |
+--------+----------+----------+------+
```

### 指定导入需要 Merge 的 Sequence 列

当 Unique Key 表设置了 Sequence 列时，在相同 Key 列下，Sequence 列的值会作为 REPLACE 聚合函数替换顺序的依据，较大值可以替换较小值。当对这种表基于 `DORIS_DELETE_SIGN` 进行删除标记时，需要保证 Key 相同和 Sequence 列值要大于等于当前值。通指定 `function_column.sequence_col` 参数可以结合 `merge_type: DELETE` 进行删除操作：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "merge_type: DELETE" \
    -H "function_column.sequence_col: age" \
    -H "column_separator:," \
    -H "columns: name, gender, age" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

如有以下表结构：

```sql
mysql> SET show_hidden_columns=true;
Query OK, 0 rows affected (0.00 sec)

mysql> DESC table1;
+------------------------+--------------+------+-------+---------+---------+
| Field                  | Type         | Null | Key   | Default | Extra   |
+------------------------+--------------+------+-------+---------+---------+
| name                   | VARCHAR(100) | No   | true  | NULL    |         |
| gender                 | VARCHAR(10)  | Yes  | false | NULL    | REPLACE |
| age                    | INT          | Yes  | false | NULL    | REPLACE |
| __DORIS_DELETE_SIGN__  | TINYINT      | No   | false | 0       | REPLACE |
| __DORIS_SEQUENCE_COL__ | INT          | Yes  | false | NULL    | REPLACE |
+------------------------+--------------+------+-------+---------+---------+
4 rows in set (0.00 sec)
```

假设原表中数据为：

```sql
+-------+--------+------+
| name  | gender | age  |
+-------+--------+------+
| li    | male   |   10 |
| wang  | male   |   14 |
| zhang | male   |   12 |
+-------+--------+------+
```

**1. Sequence 参数生效，导入 Sequence 列大于等于表中原有数据**

导入数据为：

```sql
li,male,10
```

由于指定了 `function_column.sequence_col: age`，并且 age 大于等于表中原有的列，原表数据被删除，表中数据变为：

```sql
+-------+--------+------+
| name  | gender | age  |
+-------+--------+------+
| wang  | male   |   14 |
| zhang | male   |   12 |
+-------+--------+------+
```

**2. Sequence 参数未生效，导入 Sequence 列小于等于表中原有数据**

导入数据为：

```sql
li,male,9
```

由于指定了 `function_column.sequence_col: age`，但 age 小于表中原有的列，DELETE 操作并未生效，表中数据不变，依然会看到主键为 li 的列：

```sql
+-------+--------+------+
| name  | gender | age  |
+-------+--------+------+
| li    | male   |   10 |
| wang  | male   |   14 |
| zhang | male   |   12 |
+-------+--------+------+
```

并没有被删除，这是因为在底层的依赖关系上，会先判断 Key 相同的情况，对外展示 Sequence 列的值大的行数据，然后在看该行的 `DORIS_DELETE_SIGN` 值是否为 1，如果为 1 则不会对外展示，如果为 0，则仍会读出来。

### 导入包含包围符的数据

当 CSV 中的数据包含了分隔符或者分列符，为了防止截断，可以指定单字节字符作为包围符起到保护的作用。

如下列数据中，列中包含了分隔符 `,`：

```sql
张三,30,'上海市，黄浦区，大沽路'
```

通过制定包围符 `'`，可以将"上海市，黄浦区，大沽路"指定为一个字段：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "column_separator:," \
    -H "enclose:'" \
    -H "columns:username,age,address" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

如果包围字符也出现在字段中，如希望将"上海市，黄浦区，'大沽路"作为一个字段，需要先在列中进行字符串转义：

```sql
张三,30,'上海市，黄浦区，\'大沽路'
```

可以通过 escape 参数可以指定单字节转义字符，如下例中 `\`：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "column_separator:," \
    -H "enclose:'" \
    -H "escape:\\" \
    -H "columns:username,age,address" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 导入包含 DEFAULT CURRENT_TIMESTAMP 类型的字段

下面给出导入数据到表字段含有 DEFAULT CURRENT_TIMESTAMP 的表中的例子：

表结构：

```sql
CREATE TABLE testDb.testTbl (
    `id` BIGINT(30) NOT NULL,
    `order_code` VARCHAR(30) DEFAULT NULL COMMENT '',
    `create_time` DATETIMEv2(3) DEFAULT CURRENT_TIMESTAMP
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 10;
```

JSON 数据格式：

```Plain
{"id":1,"order_Code":"avc"}
```

导入命令：

```shell
curl --location-trusted -u root -T test.json -H "label:1" -H "format:json" -H 'columns: id, order_code, create_time=CURRENT_TIMESTAMP()' http://host:port/api/testDb/testTbl/_stream_load
```

### 简单模式导入 JSON 格式数据

在 JSON 字段和表中的列名一一对应时，可以通过指定参数 `"strip_outer_array:true"` 与 `"format:json"` 将 JSON 数据格式导入到表中。

如表定义如下：

```sql
CREATE TABLE testdb.test_streamload(
    user_id            BIGINT       NOT NULL COMMENT "user id",
    name               VARCHAR(20)           COMMENT "name",
    age                INT                   COMMENT "age"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

导入数据字段名与表中的字段名一一对应：

```sql
[
{"user_id":1,"name":"Emily","age":25},
{"user_id":2,"name":"Benjamin","age":35},
{"user_id":3,"name":"Olivia","age":28},
{"user_id":4,"name":"Alexander","age":60},
{"user_id":5,"name":"Ava","age":17},
{"user_id":6,"name":"William","age":69},
{"user_id":7,"name":"Sophia","age":32},
{"user_id":8,"name":"James","age":64},
{"user_id":9,"name":"Emma","age":37},
{"user_id":10,"name":"Liam","age":64}
]
```

通过以下命令，可以将 JSON 数据导入到表中：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format:json" \
    -H "strip_outer_array:true" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 匹配模式导入复杂的 JSON 格式数据

在 JSON 数据较为复杂，无法与表中的列名一一对应，或者有多余的列时，可以通过指定参数 jsonpaths 完成列名映射，进行数据匹配导入。如下列数据：

```sql
[
{"userid":1,"hudi":"lala","username":"Emily","userage":25,"userhp":101},
{"userid":2,"hudi":"kpkp","username":"Benjamin","userage":35,"userhp":102},
{"userid":3,"hudi":"ji","username":"Olivia","userage":28,"userhp":103},
{"userid":4,"hudi":"popo","username":"Alexander","userage":60,"userhp":103},
{"userid":5,"hudi":"uio","username":"Ava","userage":17,"userhp":104},
{"userid":6,"hudi":"lkj","username":"William","userage":69,"userhp":105},
{"userid":7,"hudi":"komf","username":"Sophia","userage":32,"userhp":106},
{"userid":8,"hudi":"mki","username":"James","userage":64,"userhp":107},
{"userid":9,"hudi":"hjk","username":"Emma","userage":37,"userhp":108},
{"userid":10,"hudi":"hua","username":"Liam","userage":64,"userhp":109}
]
```

通过指定 jsonpaths 参数可以匹配指定的列：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format:json" \
    -H "strip_outer_array:true" \
    -H "jsonpaths:[\"$.userid\", \"$.username\", \"$.userage\"]" \
    -H "columns:user_id,name,age" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 指定 JSON 根节点导入数据

如果 JSON 数据包含了嵌套 JSON 字段，需要指定导入 JSON 的根节点。默认值为 ""。

如下列数据，期望将 comment 列中的数据导入到表中：

```sql
[
    {"user":1,"comment":{"userid":101,"username":"Emily","userage":25}},
    {"user":2,"comment":{"userid":102,"username":"Benjamin","userage":35}},
    {"user":3,"comment":{"userid":103,"username":"Olivia","userage":28}},
    {"user":4,"comment":{"userid":104,"username":"Alexander","userage":60}},
    {"user":5,"comment":{"userid":105,"username":"Ava","userage":17}},
    {"user":6,"comment":{"userid":106,"username":"William","userage":69}},
    {"user":7,"comment":{"userid":107,"username":"Sophia","userage":32}},
    {"user":8,"comment":{"userid":108,"username":"James","userage":64}},
    {"user":9,"comment":{"userid":109,"username":"Emma","userage":37}},
    {"user":10,"comment":{"userid":110,"username":"Liam","userage":64}}
    ]
```

首先需要通过 `json_root` 参数指定根节点为 comment，然后根据 jsonpaths 参数完成列名映射：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format:json" \
    -H "strip_outer_array:true" \
    -H "json_root: $.comment" \
    -H "jsonpaths:[\"$.userid\", \"$.username\", \"$.userage\"]" \
    -H "columns:user_id,name,age" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 导入 Array 数据类型

如下列数据中包含了数组类型：

```sql
1|Emily|[1,2,3,4]
2|Benjamin|[22,45,90,12]
3|Olivia|[23,16,19,16]
4|Alexander|[123,234,456]
5|Ava|[12,15,789]
6|William|[57,68,97]
7|Sophia|[46,47,49]
8|James|[110,127,128]
9|Emma|[19,18,123,446]
10|Liam|[89,87,96,12]
```

将数据导入以下的表结构中：

```sql
CREATE TABLE testdb.test_streamload(
    typ_id     BIGINT          NOT NULL COMMENT "ID",
    name       VARCHAR(20)     NULL     COMMENT "name",
    arr        ARRAY<int(10)>  NULL     COMMENT "array"
)
DUPLICATE KEY(typ_id)
DISTRIBUTED BY HASH(typ_id) BUCKETS 10;
```

通过 Stream Load 任务作业，可以直接将文本文件中的 ARRAY 类型导入到表中：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "column_separator:|" \
    -H "columns:typ_id,name,arr" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 导入 Map 数据类型

当导入数据中包含 Map 类型，如以下的例子中：

```sql
[
{"user_id":1,"namemap":{"Emily":101,"age":25}},
{"user_id":2,"namemap":{"Benjamin":102,"age":35}},
{"user_id":3,"namemap":{"Olivia":103,"age":28}},
{"user_id":4,"namemap":{"Alexander":104,"age":60}},
{"user_id":5,"namemap":{"Ava":105,"age":17}},
{"user_id":6,"namemap":{"William":106,"age":69}},
{"user_id":7,"namemap":{"Sophia":107,"age":32}},
{"user_id":8,"namemap":{"James":108,"age":64}},
{"user_id":9,"namemap":{"Emma":109,"age":37}},
{"user_id":10,"namemap":{"Liam":110,"age":64}}
]
```

将数据导入以下表结构中：

```sql
CREATE TABLE testdb.test_streamload(
    user_id            BIGINT       NOT NULL COMMENT "ID",
    namemap            Map<STRING, INT>  NULL     COMMENT "namemap"
)
DUPLICATE KEY(user_id)
DISTRIBUTED BY HASH(user_id) BUCKETS 10;
```

通过 Stream Load 任务作业，可以直接将文本文件中的 Map 类型导入到表中：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "format: json" \
    -H "strip_outer_array:true" \
    -T streamload_example.json \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 导入 Bitmap 类型数据

在导入过程中，遇到 Bitmap 类型的数据，可以通过 `to_bitmap` 将数据转换成 Bitmap，或者通过 `bitmap_empty` 函数填充 Bitmap。

如导入数据如下：

```sql
1|koga|17723
2|nijg|146285
3|lojn|347890
4|lofn|489871
5|jfin|545679
6|kon|676724
7|nhga|767689
8|nfubg|879878
9|huang|969798
10|buag|97997
```

将数据导入到以下包含 Bitmap 类型的表中：

```sql
CREATE TABLE testdb.test_streamload(
    typ_id     BIGINT                NULL   COMMENT "ID",
    hou        VARCHAR(10)           NULL   COMMENT "one",
    arr        BITMAP  BITMAP_UNION  NOT NULL   COMMENT "two"
)
AGGREGATE KEY(typ_id,hou)
DISTRIBUTED BY HASH(typ_id,hou) BUCKETS 10;
```

通过以 `to_bitmap` 可以将数据转换成 Bitmap 类型：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "Expect:100-continue" \
    -H "columns:typ_id,hou,arr,arr=to_bitmap(arr)" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 导入 HLL 数据类型

通过 `hll_hash` 函数可以将数据转换成 HLL 类型，如下数据：

```sql
1001|koga
1002|nijg
1003|lojn
1004|lofn
1005|jfin
1006|kon
1007|nhga
1008|nfubg
1009|huang
1010|buag
```

导入下例表中：

```sql
CREATE TABLE testdb.test_streamload(
    typ_id           BIGINT          NULL   COMMENT "ID",
    typ_name         VARCHAR(10)     NULL   COMMENT "NAME",
    pv               hll hll_union   NOT NULL   COMMENT "hll"
)
AGGREGATE KEY(typ_id,typ_name)
DISTRIBUTED BY HASH(typ_id) BUCKETS 10;
```

通过 `hll_hash` 命令进行导入：

```sql
curl --location-trusted -u <doris_user>:<doris_password> \
    -H "column_separator:|" \
    -H "columns:typ_id,typ_name,pv=hll_hash(typ_id)" \
    -T streamload_example.csv \
    -XPUT http://<fe_ip>:<fe_http_port>/api/testdb/test_streamload/_stream_load
```

### 列映射、衍生列和过滤

Doris 可以在导入语句中支持非常丰富的列转换和过滤操作。支持绝大多数内置函数。关于如何正确的使用这个功能，可参阅 [数据转换](../../../data-operate/import/load-data-convert) 文档。

### 启用严格模式导入

`strict_mode` 属性用于设置导入任务是否运行在严格模式下。该属性会对列映射、转换和过滤的结果产生影响。关于严格模式的具体说明，可参阅 [严格模式](../handling-messy-data#严格模式) 文档。

### 导入时进行部分列更新/灵活部分列更新

关于导入时，如何表达部分列更新，可以参考 [列更新](../../../data-operate/update/partial-column-update.md) 文档。

## 常见问题

<!-- 知识类型: 故障排查 -->
<!-- 适用场景: 故障排查 / 常见问题 -->

### Stream Load 是否支持手动取消？

不支持。Stream Load 在超时或者发生导入错误后会被系统自动取消，用户无法手动取消正在进行的 Stream Load 作业。

### 单次 Stream Load 导入文件大小有限制吗？

建议单次导入文件大小不超过 10GB。如果文件过大，建议先切分文件再导入；也可以调整 BE 配置参数 `streaming_load_max_mb` 提升单次导入上限，或使用 [Doris Streamloader](../../../connection-integration/data-integration/doris-streamloader) 实现多并发导入以提升性能。

### 如何查询历史 Stream Load 作业？

默认情况下系统不记录 Stream Load 历史作业。需要在 `be.conf` 中设置 `enable_stream_load_record=true`，重启后即可使用 `show stream load from <db>` 查看历史记录。

### 出现 "Label Already Exists" 错误如何处理？

该错误表示同一个 Label 已被使用。可通过返回值中的 `ExistingJobStatus` 字段判断已有作业的状态：

- `RUNNING`：作业仍在执行，请等待完成；
- `FINISHED`：作业已成功完成，无需重试；
- 若已 CANCELLED，可使用相同 Label 重新发起导入。

建议同一批次数据始终使用相同 Label，以保证 At-Most-Once 语义并避免重复导入。

### 导入因数据格式错误失败怎么办？

可通过以下方式定位与处理：

1. 通过返回值中的 `ErrorURL` 字段查看具体错误行：`curl "<ErrorURL>"`；
2. 适当调高 `max_filter_ratio`（取值范围 0~1）以容忍部分错误数据；
3. 检查 CSV 中的空值（`\N`）与空字符串（两个分隔符之间无字符）是否使用正确；
4. 检查列分隔符、换行符、包围符（`enclose`）、转义符（`escape`）配置是否与文件实际内容匹配。

### 导入超时（CANCELLED）如何处理？

根据数据量预估合理的超时时间：

```text
导入时间 ≈ 文件大小 / 预估导入速度（如 50MB/s）
```

可通过以下两种方式调整超时时间：

- 单次导入：使用 Header 参数 `-H "timeout:3000"`；
- 全局默认：调整 FE 参数 `stream_load_default_timeout_second`。

### CSV 中的 null 值与空字符串如何区分？

| 类型     | 表示方式                            | 示例    | 中间列含义     |
| -------- | ----------------------------------- | ------- | -------------- |
| 空值 null | 使用 `\N`                           | `a,\N,b` | 中间列为 null  |
| 空字符串 | 两个分隔符之间没有任何字符          | `a,,b`  | 中间列为空字符串 |
