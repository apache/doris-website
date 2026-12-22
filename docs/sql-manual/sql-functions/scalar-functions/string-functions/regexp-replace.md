---
{
    "title": "REGEXP_REPLACE",
    "language": "en",
    "description": "REGEXP_REPLACE replaces all matches of a regular expression with a specified string."
}
---

## Description

`REGEXP_REPLACE` replaces all matches of `pattern` in `str` with `repl`.

Invalid constant patterns raise an error. In the development version and in the 4.1 series starting with 4.1.6, a query also fails if a pattern read from a column cannot be compiled. In 4.1.5 and 4.2.0, such a column value returns `NULL` for that row.

## Syntax

```sql
REGEXP_REPLACE(<str>, <pattern>, <repl> [, <options>])
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<str>` | Input string of type VARCHAR or STRING. |
| `<pattern>` | Regular expression string in [RE2 syntax](https://github.com/google/re2/wiki/Syntax). |
| `<repl>` | Replacement string. Use `\1`, `\2`, and so on to reference capture groups. Write these as `'\\1'`, `'\\2'`, and so on in SQL string literals. |
| `<options>` | Optional constant string. Version 4.1.6 requires a string literal. The development version and 4.2.0 also accept constant expressions. The development version rejects invalid escapes in the replacement by default. Use `'IGNORE_INVALID_ESCAPE'` to ignore invalid escapes in the replacement. It does not suppress errors in the regular expression. |

## Return Value

Returns a `VARCHAR` or `STRING`. If there is no match, the original string is returned. If `str`, `pattern`, or `repl` is `NULL`, the result is `NULL`. In the development version, a string-typed `NULL` for `options` also returns `NULL`.

## Example

Use the fourth argument to handle an invalid escape in the replacement string.

```sql
SELECT REGEXP_REPLACE('abc', 'b', '\\}', 'IGNORE_INVALID_ESCAPE');
```

```text
a}c
```

Basic replacement example.In this example, all spaces in the string 'a b c' are replaced with hyphens.

```sql
mysql> SELECT regexp_replace('a b c', ' ', '-');
+-----------------------------------+
| regexp_replace('a b c', ' ', '-') |
+-----------------------------------+
| a-b-c                             |
+-----------------------------------+
```
Using captured groups.Here, the character 'b' is captured by the group (b) in the pattern, and then it is replaced with <b> using the backreference \1 in the replacement string.

```sql
mysql> SELECT regexp_replace('a b c', '(b)', '<\\1>');
+----------------------------------------+
| regexp_replace('a b c', '(b)', '<\1>') |
+----------------------------------------+
| a <b> c                                |
+----------------------------------------+
```

Matching Chinese characters.This example replaces all consecutive Chinese characters in the string with '123'.

```sql
mysql> select regexp_replace('这是一段中文 This is a passage in English 1234567', '\\p{Han}+', '123');
+---------------------------------------------------------------------------------------------+
| regexp_replace('这是一段中文 This is a passage in English 1234567', '\p{Han}+', '123')       |
+---------------------------------------------------------------------------------------------+
| 123This is a passage in English 1234567                                                     |
+---------------------------------------------------------------------------------------------+
```

Insert and test cases.In this set of test cases, we create a table to store original strings, patterns, and replacement strings. Then we insert various test data and perform REGEXP_REPLACE operations on the original strings using the corresponding patterns and replacement strings. Finally, we retrieve and display the replaced strings.

```sql
-- Create a table to store test data
CREATE TABLE test_table_for_regexp_replace (
        id INT,
        original_text VARCHAR(500),
        pattern VARCHAR(100),
        replacement VARCHAR(100)
    ) PROPERTIES ("replication_num"="1");

-- Insert test data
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

-- Perform replacement operations on the inserted data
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

Emoji replace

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

'str' is NULL,return NULL

```sql
mysql> SELECT REGEXP_REPLACE(NULL, ' ', '-');
+--------------------------------+
| REGEXP_REPLACE(NULL, ' ', '-') |
+--------------------------------+
| NULL                           |
+--------------------------------+
```

'pattern' is NULL,return NULL

```sql
mysql> SELECT REGEXP_REPLACE('Hello World', NULL, '-');
+------------------------------------------+
| REGEXP_REPLACE('Hello World', NULL, '-') |
+------------------------------------------+
| NULL                                     |
+------------------------------------------+
```

'repl' is NULL,return NULL

```sql
mysql> SELECT REGEXP_REPLACE('Hello World', ' ', NULL);
+------------------------------------------+
| REGEXP_REPLACE('Hello World', ' ', NULL) |
+------------------------------------------+
| NULL                                     |
+------------------------------------------+
```

All parameters are NULL,return NULL

```sql
mysql> SELECT REGEXP_REPLACE(NULL, NULL, NULL);
+----------------------------------+
| REGEXP_REPLACE(NULL, NULL, NULL) |
+----------------------------------+
| NULL                             |
+----------------------------------+
```

If the `pattern` is not allowed regexp regular,throw error;

```sql
SELECT regexp_replace('a b c', '(b', '<\\1>');
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (10.16.10.2)[INVALID_ARGUMENT]Could not compile regexp pattern: (b
Error: missing ): (b

```