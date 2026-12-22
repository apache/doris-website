---
{
    "title": "REGEXP_REPLACE",
    "language": "zh-CN",
    "description": "REGEXP_REPLACE 用指定的字符串替换正则表达式的所有匹配项。"
}
---

## 描述

`REGEXP_REPLACE` 用 `repl` 替换输入字符串中符合正则表达式 `pattern` 的所有匹配项。

无效的常量正则表达式会报错。在开发版本和 4.1 系列的 4.1.6 及后续版本中，执行时从列中读取到无法编译的正则表达式也会报错，导致查询失败。4.1.5 和 4.2.0 对这种列值返回 NULL。

## 语法

```sql
REGEXP_REPLACE(<str>, <pattern>, <repl> [, <options>])
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<str>` | 输入字符串，类型为 VARCHAR 或 STRING。 |
| `<pattern>` | 正则表达式字符串，支持 [RE2 语法](https://github.com/google/re2/wiki/Syntax)。 |
| `<repl>` | 替换字符串。可用 `\1`、`\2` 等引用捕获组，在 SQL 字符串中写作 `'\\1'`、`'\\2'`。 |
| `<options>` | 可选字符串常量。4.1.6 要求使用字符串字面量。开发版本和 4.2.0 也接受常量表达式。默认情况下，开发版本会检查替换文本中的转义，无效时返回错误。`'IGNORE_INVALID_ESCAPE'` 可忽略替换文本中的无效转义，不会忽略非法正则表达式。 |

## 返回值

返回 VARCHAR 或 STRING。未找到匹配项时返回原字符串。`str`、`pattern` 或 `repl` 为 NULL 时返回 NULL。在开发版本中，`options` 为字符串类型的 NULL 时也返回 NULL。

## 示例

使用第四个参数处理替换文本中的无效转义。

```sql
SELECT REGEXP_REPLACE('abc', 'b', '\\}', 'IGNORE_INVALID_ESCAPE');
```

```text
a}c
```

测试基本替换示例,在此示例中，字符串 'a b c' 中的所有空格都被替换为连字符。

```sql
mysql> SELECT regexp_replace('a b c', ' ', '-');
+-----------------------------------+
| regexp_replace('a b c', ' ', '-') |
+-----------------------------------+
| a-b-c                             |
+-----------------------------------+
```
测试使用捕获组,这里，字符 'b' 被模式中的组 (b) 捕获，然后使用替换字符串中的反向引用 \1 将其替换为<b>

```sql
mysql> SELECT regexp_replace('a b c', '(b)', '<\\1>');
+----------------------------------------+
| regexp_replace('a b c', '(b)', '<\1>') |
+----------------------------------------+
| a <b> c                                |
+----------------------------------------+
```
测试匹配中文字符,此示例将字符串中所有连续的中文字符替换为 '123'

```sql
mysql> select regexp_replace('这是一段中文 This is a passage in English 1234567', '\\p{Han}+', '123');
+---------------------------------------------------------------------------------------------+
| regexp_replace('这是一段中文 This is a passage in English 1234567', '\p{Han}+', '123')       |
+---------------------------------------------------------------------------------------------+
| 123This is a passage in English 1234567                                                     |
+---------------------------------------------------------------------------------------------+
```

插入和测试用例,在这组测试用例中，我们创建一个表来存储原始字符串、模式和替换字符串。然后插入各种测试数据，并使用相应的模式和替换字符串对原始字符串执行 REGEXP_REPLACE 操作。最后，我们检索并显示替换后的字符串。

```sql
-- 创建一个表来存储测试数据
CREATE TABLE test_table_for_regexp_replace (
        id INT,
        original_text VARCHAR(500),
        pattern VARCHAR(100),
        replacement VARCHAR(100)
    ) PROPERTIES ("replication_num"="1");

--  插入测试数据
INSERT INTO test_table_for_regexp_replace VALUES
    (1, 'Hello, World!', ',', '-'),    
    (2, 'apple123', '[0-9]', '*'),    
    (3, 'aabbcc', '(aa|bb|cc)', 'XX'),         
    (4, '123-456-7890', '-', ' '), 
    (5, 'test,data', ',', ';'),              
    (6, 'a1b2c3', '[0-9]', '#'),         
    (7, 'book keeper', 'oo|ee', '**'),        
    (8, 'ababab', '(ab)', 'XY'),       
    (9, 'aabbcc', '(aa|bb|cc)', 'ZZ'),         
    (10, 'apple,banana', ',', ' - ');

-- 对插入的数据执行替换操作
SELECT id, regexp_replace(original_text, pattern, replacement) as replaced_text FROM test_table_for_regexp_replace ORDER BY id;
```

```text
+------+------------------+
| id   | replaced_text    |
+------+------------------+
|    1 | Hello- World!    |
|    2 | apple***         |
|    3 | XXXXXX           |
|    4 | 123 456 7890     |
|    5 | test;data        |
|    6 | a#b#c#           |
|    7 | b**k k**per      |
|    8 | XYXYXY           |
|    9 | ZZZZZZ           |
|   10 | apple - banana   |
+------+------------------+
```


emoji字符替换

```sql
SELECT regexp_replace('🌍 Earth 🍔 Food', '🌍|🍔', '*');
```

```text
+----------------------------------------------------------+
| regexp_replace('🌍 Earth 🍔 Food', '🌍|🍔', '*')                 |
+----------------------------------------------------------+
| * Earth * Food                                           |
+----------------------------------------------------------+
```


'str' 是NULL值，返回NULL值

```sql
mysql> SELECT REGEXP_REPLACE(NULL, ' ', '-');
+--------------------------------+
| REGEXP_REPLACE(NULL, ' ', '-') |
+--------------------------------+
| NULL                           |
+--------------------------------+
```

'pattern' 是NULL值，则返回NULL值

```sql
mysql> SELECT REGEXP_REPLACE('Hello World', NULL, '-');
+------------------------------------------+
| REGEXP_REPLACE('Hello World', NULL, '-') |
+------------------------------------------+
| NULL                                     |
+------------------------------------------+
```

'repl' 是NULL值，则返回NULL值

```sql
mysql> SELECT REGEXP_REPLACE('Hello World', ' ', NULL);
+------------------------------------------+
| REGEXP_REPLACE('Hello World', ' ', NULL) |
+------------------------------------------+
| NULL                                     |
+------------------------------------------+
```

全部参数都是NULL值，返回NULL

```sql
mysql> SELECT REGEXP_REPLACE(NULL, NULL, NULL);
+----------------------------------+
| REGEXP_REPLACE(NULL, NULL, NULL) |
+----------------------------------+
| NULL                             |
+----------------------------------+
```

如果 'pattern' 参数不符合正则表达式，则抛出错误

```sql
SELECT regexp_replace('a b c', '(b', '<\\1>');
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (10.16.10.2)[INVALID_ARGUMENT]Could not compile regexp pattern: (b
Error: missing ): (b

```