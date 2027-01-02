---
{
    "title": "REGEXP_POSITION",
    "language": "en",
    "description": "REGEXP_POSITION returns the 1-based character position of a regular expression match in a string, or -1 if there is no match."
}
---

## REGEXP_POSITION

<version since="dev">

</version>

## Description

`REGEXP_POSITION` returns the position of the first occurrence of a regular expression match in a string. Positions are 1-based and counted in characters (UTF-8 code points), not bytes. Optional `start` and `occurrence` arguments select later matches. If the pattern is not found or `start` is greater than the character length of the string, it returns `-1`. If any argument is `NULL`, the result is `NULL`.

`^` always matches the beginning of the whole string, regardless of `start`. By default, `.` does not match a newline character; use `(?s)` in the pattern to enable dot-all matching.

## Syntax

```sql
REGEXP_POSITION(<str>, <pattern>[, <start>[, <occurrence>]])
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<str>` | Input string of type VARCHAR or STRING. |
| `<pattern>` | Regular expression in [RE2 syntax](https://github.com/google/re2/wiki/Syntax). |
| `<start>` | Optional. 1-based character position where the search starts, inclusive. Defaults to `1`. Must be an integer not smaller than `1`, otherwise an error is raised. |
| `<occurrence>` | Optional. The non-overlapping match to return, counted from `<start>`. Defaults to `1`. Must be an integer not smaller than `1`, otherwise an error is raised. |

## Return Value

Returns an `INT`: the 1-based character position where the selected match starts.

- Returns `-1` if there is no matching occurrence, or if `<start>` is greater than the character length of `<str>`.
- Returns `NULL` if any argument is `NULL`.
- Raises an error if `<start>` or `<occurrence>` is smaller than `1`, or if `<pattern>` is not a valid regular expression.

## Examples

Find the first digit:

```sql
SELECT regexp_position('a1b2c3d', '[0-9]');
```

```text
2
```

Start searching from a given character position:

```sql
SELECT regexp_position('a1b2c3d', '[0-9]', 5);
```

```text
6
```

Return the second match from the given position:

```sql
SELECT regexp_position('a1b2c3d4e', '[0-9]', 4, 2);
```

```text
6
```

Return `-1` when there is no match:

```sql
SELECT regexp_position('abc', 'z');
```

```text
-1
```

`^` matches the beginning of the whole string, not the `start` position:

```sql
SELECT regexp_position('abc', '^b', 2);
```

```text
-1
```

Positions are counted in characters, so a multi-byte character counts as one position:

```sql
SELECT regexp_position('行成于思str而毁123于随', '于', 3, 2);
```

```text
13
```

An empty pattern matches at every character position, including the end of the string:

```sql
SELECT regexp_position('a1b2c3d', '', 2, 2);
```

```text
3
```

A `NULL` argument returns `NULL`:

```sql
SELECT regexp_position('a1b2c3d', CAST(NULL AS VARCHAR));
```

```text
NULL
```

An invalid `start` value raises an error:

```sql
SELECT regexp_position('abc', 'b', 0);
```

```text
ERROR 1105 (HY000): start position cannot be smaller than 1
```
