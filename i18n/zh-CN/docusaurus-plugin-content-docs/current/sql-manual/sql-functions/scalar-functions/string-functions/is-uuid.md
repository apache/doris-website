---
{
    "title": "IS_UUID",
    "language": "zh-CN",
    "description": "检查字符串是否为有效的 UUID 文本，说明与原生 UUID 类型输入格式的区别。"
}
---

## 描述

`IS_UUID` 检查字符串是否符合以下三种 UUID 文本格式之一，十六进制数字不区分大小写。输入为 `NULL` 时返回 `NULL`。

```text
aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee
aaaaaaaabbbbccccddddeeeeeeeeeeee
{aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee}
```

自 4.2.0 起，原生 [UUID 类型](../../../basic-element/sql-data-types/uuid.md) 的输入不接受花括号。要检查文本能否写入 UUID 列，请用 [TO_UUID_OR_NULL](../uuid-functions/to-uuid-or-null.md) 并检查结果是否为 `NULL`。

## 语法

```sql
IS_UUID ( <str> )
```

## 参数

| 参数 | 描述 |
|-------|--------------|
| `<str>` | 待校验的字符串，接受上面列出的三种文本格式。 |

## 返回值

返回 `BOOLEAN`。格式有效时为 `TRUE`（显示为 `1`），格式无效时为 `FALSE`（显示为 `0`），输入为 `NULL` 时返回 `NULL`。

## 示例

```sql
select is_uuid("88a06b4a-732c-48bd-9984-fecb81285cc1");
```

```text
+-------------------------------------------------+
| is_uuid("88a06b4a-732c-48bd-9984-fecb81285cc1") |
+-------------------------------------------------+
|                                               1 |
+-------------------------------------------------+
```

```sql
SELECT IS_UUID('{88a06b4a-732c-48bd-9984-fecb81285cc1}') AS valid;
```

```text
+-------+
| valid |
+-------+
|     1 |
+-------+
```

```sql
select is_uuid("88a06b4a732c48bd9984fecb81285cc1");
```

```text
+---------------------------------------------+
| is_uuid("88a06b4a732c48bd9984fecb81285cc1") |
+---------------------------------------------+
|                                           1 |
+---------------------------------------------+
```

```sql
select is_uuid("{88a06b4a732c48bd9984fecb81285cc1}");
```

```text
+-----------------------------------------------+
| is_uuid("{88a06b4a732c48bd9984fecb81285cc1}") |
+-----------------------------------------------+
|                                             0 |
+-----------------------------------------------+
```

```sql
select is_uuid(NULL);
```

```text
+---------------+
| is_uuid(NULL) |
+---------------+
|          NULL |
+---------------+
```
