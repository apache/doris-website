---
{
    "title": "SHOW CHARSET",
    "language": "zh-CN",
    "description": "使用 SHOW CHARSET 或 SHOW CHARACTER SET 查看字符集和排序规则，并用 LIKE 或 WHERE 过滤结果。"
}
---

## 描述

`SHOW CHARSET` 和 `SHOW CHARACTER SET` 等价，显示当前会话中的服务端字符集、说明、排序规则和每个字符的最大字节数。不指定过滤条件时返回一行。

## 语法

```sql
SHOW { CHARSET | CHARACTER SET } [ LIKE '<pattern>' | WHERE <condition> ];
```

## 可选参数

自 4.1.6 / 4.2.0 起，可以选择以下一种方式过滤结果。没有匹配项时返回空集。

- `LIKE` 仅按字符集名称匹配，不区分大小写。`%` 匹配任意数量的字符，`_` 匹配一个字符。
- `WHERE` 可引用下表中的任意列。列名 `Default collation` 含空格，引用时需用反引号包围。

## 返回值

| 列名 | 说明 |
| -- | -- |
| Charset | 字符集 |
| Description | 描述 |
| Default collation | 当前会话的 `collation_connection` 值 |
| Maxlen | 最大字节长度 |

## 示例

```sql
SHOW CHARSET;
```

```text
+---------+---------------+-------------------+--------+
| Charset | Description   | Default collation | Maxlen |
+---------+---------------+-------------------+--------+
| utf8mb4 | UTF-8 Unicode | utf8mb4_0900_bin  | 4      |
+---------+---------------+-------------------+--------+
```

按字符集名称过滤。在上述会话中，以下语句仍返回 `utf8mb4` 这一行。

```sql
SHOW CHARACTER SET LIKE 'UTF8%';
```

同时按排序规则和最大字节数过滤。以下语句在上述会话中返回一行，将条件改为 `Maxlen > 4` 则返回空集。

```sql
SHOW CHARSET WHERE `Default collation` = 'utf8mb4_0900_bin' AND Maxlen = 4;
```

