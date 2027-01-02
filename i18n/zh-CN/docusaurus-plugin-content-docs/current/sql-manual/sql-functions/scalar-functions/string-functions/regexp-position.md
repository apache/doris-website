---
{
    "title": "REGEXP_POSITION",
    "language": "zh-CN",
    "description": "REGEXP_POSITION 返回正则表达式在字符串中匹配的起始字符位置（从 1 开始），未匹配时返回 -1。"
}
---

## REGEXP_POSITION

<version since="dev">

</version>

## 描述

`REGEXP_POSITION` 返回正则表达式在字符串中匹配的起始位置。位置从 1 开始计数，按字符（UTF-8 code point）计算，而不是按字节计算。可选参数 `start` 和 `occurrence` 用于选择后面的匹配。如果未匹配到，或者 `start` 大于字符串的字符长度，则返回 `-1`。任一参数为 `NULL` 时返回 `NULL`。

无论 `start` 是多少，`^` 始终匹配整个字符串的开头。默认情况下，`.` 不匹配换行符；可在正则中使用 `(?s)` 开启 dot-all 匹配。

## 语法

```sql
REGEXP_POSITION(<str>, <pattern>[, <start>[, <occurrence>]])
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<str>` | 要匹配的字符串，类型为 VARCHAR 或 STRING。 |
| `<pattern>` | 正则表达式，支持 [RE2 语法](https://github.com/google/re2/wiki/Syntax)。 |
| `<start>` | 可选。开始搜索的字符位置（从 1 开始，包含该位置），默认为 `1`。必须为不小于 `1` 的整数，否则报错。 |
| `<occurrence>` | 可选。从 `<start>` 开始数的第几次非重叠匹配，默认为 `1`。必须为不小于 `1` 的整数，否则报错。 |

## 返回值

返回 `INT`：选中的匹配起始字符位置（从 1 开始）。

- 没有匹配，或 `<start>` 大于 `<str>` 的字符长度时，返回 `-1`。
- 任一参数为 `NULL` 时，返回 `NULL`。
- `<start>` 或 `<occurrence>` 小于 `1`，或者 `<pattern>` 不是合法的正则表达式时，抛出错误。

## 示例

查找第一个数字的位置：

```sql
SELECT regexp_position('a1b2c3d', '[0-9]');
```

```text
2
```

从指定字符位置开始搜索：

```sql
SELECT regexp_position('a1b2c3d', '[0-9]', 5);
```

```text
6
```

返回从指定位置开始的第 2 次匹配：

```sql
SELECT regexp_position('a1b2c3d4e', '[0-9]', 4, 2);
```

```text
6
```

没有匹配时返回 `-1`：

```sql
SELECT regexp_position('abc', 'z');
```

```text
-1
```

`^` 匹配整个字符串的开头，而不是 `start` 位置：

```sql
SELECT regexp_position('abc', '^b', 2);
```

```text
-1
```

位置按字符计算，多字节字符算一个位置：

```sql
SELECT regexp_position('行成于思str而毁123于随', '于', 3, 2);
```

```text
13
```

空正则表达式在每个字符位置（包括字符串末尾）都算一次匹配：

```sql
SELECT regexp_position('a1b2c3d', '', 2, 2);
```

```text
3
```

参数为 `NULL` 时返回 `NULL`：

```sql
SELECT regexp_position('a1b2c3d', CAST(NULL AS VARCHAR));
```

```text
NULL
```

`start` 参数非法时抛出错误：

```sql
SELECT regexp_position('abc', 'b', 0);
```

```text
ERROR 1105 (HY000): start position cannot be smaller than 1
```
