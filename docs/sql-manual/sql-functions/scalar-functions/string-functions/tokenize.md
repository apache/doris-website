---
{
    "title": "TOKENIZE",
    "language": "en",
    "description": "Preview the tokens produced by a built-in or custom analyzer, including Japanese Kuromoji modes and term positions."
}
---

## Description

`TOKENIZE` analyzes text with the specified analyzer and returns the tokens as a JSON array string. Use it to check how sample text is segmented before creating an inverted index.

## Syntax

```sql
TOKENIZE(<str>, <properties>)
```

## Parameters

| Parameter | Description |
| --- | --- |
| `<str>` | STRING. Text to analyze. |
| `<properties>` | Constant STRING. Analyzer options in the form `"key1"="value1", "key2"="value2"`. |

### Common Properties

| Property | Description | Example Values |
|----------|-------------|----------------|
| `built_in_analyzer` or `parser` | Built-in analyzer type | `"english"`, `"chinese"`, `"kuromoji"`, `"unicode"`, `"icu"`, `"basic"`, `"ik"`, `"standard"`, `"none"` |
| `analyzer` | Custom analyzer name (created via `CREATE INVERTED INDEX ANALYZER`) | `"my_custom_analyzer"` |
| `parser_mode` | Segmentation mode for a built-in analyzer | `chinese` supports `fine_grained` and `coarse_grained`. `ik` supports `ik_smart` and `ik_max_word`. `kuromoji` supports `search` (default), `normal`, and `extended`. |
| `support_phrase` | Set to `true` to include token positions in the output. Defaults to `false` for `TOKENIZE`. | `"true"`, `"false"` |
| `lower_case` | Convert tokens to lowercase | `"true"`, `"false"` |
| `char_filter_type` | Character filter type | Varies by filter |
| `stop_words` | Stop words configuration | Varies by implementation |

## Return Value

Returns a `STRING`, or `NULL` if either argument is `NULL`. Tokenizing an empty string returns an empty string. With `parser="none"`, the result contains the original input as a single token even when the input is empty. For nonempty text, the string contains a JSON array of objects with the following fields.

- `token`: The tokenized term
- `position` (optional) gives the token position when `support_phrase` is enabled. With `parser="none"`, this field is omitted.

## Examples

### Example 1: Using built-in analyzers

```sql
-- Using the standard analyzer
SELECT TOKENIZE("Hello World", '"built_in_analyzer"="standard"');
```

```text
[{ "token": "hello" }, { "token": "world" }]
```

```sql
-- Using the english analyzer
SELECT TOKENIZE("running quickly", '"built_in_analyzer"="english"');
```

```text
[{ "token": "running" }, { "token": "quickly" }]
```

```sql
-- Using the unicode analyzer with Chinese text
SELECT TOKENIZE("Apache Doris数据库", '"built_in_analyzer"="unicode"');
```

```text
[{ "token": "apache" }, { "token": "doris" }, { "token": "数" }, { "token": "据" }, { "token": "库" }]
```

```sql
-- Using the chinese analyzer
SELECT TOKENIZE("我来到北京清华大学", '"built_in_analyzer"="chinese"');
```

```text
[{ "token": "我" }, { "token": "来到" }, { "token": "北京" }, { "token": "清华大学" }]
```

```sql
-- Using the icu analyzer for multilingual text
SELECT TOKENIZE("Hello World 世界", '"built_in_analyzer"="icu"');
```

```text
[{ "token": "hello" }, { "token": "world" }, {"token": "世界"}]
```

```sql
-- Using the basic analyzer
SELECT TOKENIZE("GET /images/hm_bg.jpg HTTP/1.0", '"built_in_analyzer"="basic"');
```

```text
[{ "token": "get" }, { "token": "images" }, {"token": "hm"}, {"token": "bg"}, {"token": "jpg"}, {"token": "http"}, {"token": "1"}, {"token": "0"}]
```

```sql
-- Using the ik analyzer for Chinese text
SELECT TOKENIZE("中华人民共和国国歌", '"built_in_analyzer"="ik"');
```

```text
[{ "token": "中华人民共和国" }, { "token": "国歌" }]
```

```sql
-- Using the kuromoji analyzer for Japanese text (supported since Doris 4.1.6 / 4.2.0)
-- In the default search mode, the compound noun is also broken into its parts
SELECT TOKENIZE("関西国際空港", '"built_in_analyzer"="kuromoji"');
```

```text
[{ "token": "関西" }, { "token": "国際" }, { "token": "空港" }]
```

After enabling [Kuromoji](../../../../table-design/index/inverted-index/overview.md#kuromoji), available starting with 4.1.6 in the 4.1 series and 4.2.0 in the 4.2 series, check whether the output includes the term `カメラ` (camera).

```sql
SELECT TOKENIZE('カメラをつかいます', '"parser"="kuromoji","parser_mode"="search"')
       LIKE '%"カメラ"%' AS has_camera;
```

```text
+------------+
| has_camera |
+------------+
|          1 |
+------------+
```

### Example 2: Using custom analyzers

Use an account with global `ADMIN` privileges to create a custom analyzer.

```sql
CREATE INVERTED INDEX ANALYZER lowercase_delimited
PROPERTIES (
    "tokenizer" = "standard",
    "token_filter" = "asciifolding, lowercase"
);
```

Then use it with `TOKENIZE`:

```sql
SELECT TOKENIZE("FOO-BAR", '"analyzer"="lowercase_delimited"');
```

```text
[{ "token": "foo" }, { "token": "bar" }]
```

### Example 3: With phrase support (position information)

```sql
SELECT TOKENIZE("Hello World", '"built_in_analyzer"="standard", "support_phrase"="true"');
```

```text
[{ "token": "hello", "position": 1 }, { "token": "world", "position": 2 }]
```

### NULL input

```sql
SELECT TOKENIZE(NULL, '"parser"="standard"') AS tokens;
```

```text
+--------+
| tokens |
+--------+
| NULL   |
+--------+
```

## Notes

1. **Analyzer Configuration**: The `properties` parameter must be a valid property string. If using a custom analyzer, it must be created beforehand using `CREATE INVERTED INDEX ANALYZER`.

2. **Supported Analyzers**: Currently supported built-in analyzers include:
   - `standard`: Standard analyzer for general text
   - `english` splits text into runs of ASCII letters and digits. It lowercases tokens by default and does not stem them.
   - `chinese`: Chinese text analyzer
   - `unicode`: Unicode-based analyzer for multilingual text
   - `icu`: ICU-based analyzer for advanced Unicode processing
   - `basic`: Basic tokenization
   - `ik`: IK analyzer for Chinese text
   - `kuromoji`: Japanese morphological analyzer, available since 4.1.6 / 4.2.0. Enable `enable_kuromoji_analyzer` on the BEs and install the dictionary first.
   - `none`: No tokenization (returns original string as single token)

3. **Performance**: The `TOKENIZE` function is primarily intended for testing and debugging analyzer configurations. For production full-text search, use inverted indexes with the `MATCH` or `SEARCH` operators.

4. **JSON Output**: The output is a formatted JSON string that can be further processed using JSON functions if needed.

5. **Compatibility with Inverted Indexes**: The same analyzer configuration used in `TOKENIZE` can be applied to inverted indexes when creating tables:
   ```sql
   CREATE TABLE example (
       content TEXT,
       INDEX idx_content(content) USING INVERTED PROPERTIES("analyzer"="my_analyzer")
   )
   ```

6. **Testing Analyzer Behavior**: Use `TOKENIZE` to preview how text will be tokenized before creating inverted indexes, helping to choose the most appropriate analyzer for your data.

## Related Functions

- [MATCH](../../../../sql-manual/basic-element/operators/conditional-operators/full-text-search-operators): Full-text search using inverted indexes
- [SEARCH](../../../../table-design/index/inverted-index/search-function.md): Advanced search with DSL support

## Keywords

TOKENIZE, STRING, FULL-TEXT SEARCH, INVERTED INDEX, ANALYZER
