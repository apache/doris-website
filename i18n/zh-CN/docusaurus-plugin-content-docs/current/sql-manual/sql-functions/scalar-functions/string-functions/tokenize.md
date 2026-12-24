---
{
    "title": "TOKENIZE",
    "language": "zh-CN",
    "description": "使用内置或自定义分析器预览分词结果，包括日文 Kuromoji 分词模式和词项位置。"
}
---

## 描述

`TOKENIZE` 使用指定的分析器对文本分词，返回包含词项的 JSON 数组字符串。可在创建倒排索引前用样本文本验证分词结果。

## 语法

```sql
TOKENIZE(<str>, <properties>)
```

## 参数

| 参数 | 描述 |
| --- | --- |
| `<str>` | STRING 类型，要分析的文本 |
| `<properties>` | STRING 类型的常量，指定分词属性，格式为 `"key1"="value1", "key2"="value2"` |

### 常用属性

| 属性 | 描述 | 示例值 |
|------|------|--------|
| `built_in_analyzer` 或 `parser` | 内置分词器类型 | `"english"`, `"chinese"`, `"kuromoji"`, `"unicode"`, `"icu"`, `"basic"`, `"ik"`, `"standard"`, `"none"` |
| `analyzer` | 自定义分词器名称(通过 `CREATE INVERTED INDEX ANALYZER` 创建) | `"my_custom_analyzer"` |
| `parser_mode` | 内置分词器的分词模式 | `chinese` 支持 `fine_grained`、`coarse_grained`，`ik` 支持 `ik_smart`、`ik_max_word`，`kuromoji` 支持 `search`（默认）、`normal`、`extended` |
| `support_phrase` | 设置为 `true` 时在分词结果中显示词项位置。调用 `TOKENIZE` 时默认为 `false` | `"true"`, `"false"` |
| `lower_case` | 将词条转换为小写 | `"true"`, `"false"` |
| `char_filter_type` | 字符过滤器类型 | 根据过滤器而异 |
| `stop_words` | 停用词配置 | 根据实现而异 |

## 返回值

返回 `STRING`。任一参数为 `NULL` 时返回 `NULL`。使用分词器处理空字符串时返回空字符串。使用 `parser="none"` 时，即使输入为空字符串，也会将原文作为单个词项返回。对非空文本分词时，结果为 JSON 数组字符串，每个对象包含以下字段。

- `token`: 分词后的词条
- `position`（可选）为启用 `support_phrase` 后的词项位置。使用 `parser="none"` 时不返回该字段。

## 示例

### 示例 1: 使用内置分词器

```sql
-- 使用标准分词器
SELECT TOKENIZE("Hello World", '"built_in_analyzer"="standard"');
```

```text
[{ "token": "hello" }, { "token": "world" }]
```

```sql
-- 使用英语分词器
SELECT TOKENIZE("running quickly", '"built_in_analyzer"="english"');
```

```text
[{ "token": "running" }, { "token": "quickly" }]
```

```sql
-- 使用unicode分词器处理中文文本
SELECT TOKENIZE("Apache Doris数据库", '"built_in_analyzer"="unicode"');
```

```text
[{ "token": "apache" }, { "token": "doris" }, { "token": "数" }, { "token": "据" }, { "token": "库" }]
```

```sql
-- 使用中文分词器
SELECT TOKENIZE("我来到北京清华大学", '"built_in_analyzer"="chinese"');
```

```text
[{ "token": "我" }, { "token": "来到" }, { "token": "北京" }, { "token": "清华大学" }]
```

```sql
-- 使用ICU分词器处理多语言文本
SELECT TOKENIZE("Hello World 世界", '"built_in_analyzer"="icu"');
```

```text
[{ "token": "hello" }, { "token": "world" }, {"token": "世界"}]
```

```sql
-- 使用基础分词器
SELECT TOKENIZE("GET /images/hm_bg.jpg HTTP/1.0", '"built_in_analyzer"="basic"');
```

```text
[{ "token": "get" }, { "token": "images" }, {"token": "hm"}, {"token": "bg"}, {"token": "jpg"}, {"token": "http"}, {"token": "1"}, {"token": "0"}]
```

```sql
-- 使用IK分词器处理中文文本
SELECT TOKENIZE("中华人民共和国国歌", '"built_in_analyzer"="ik"');
```

```text
[{ "token": "中华人民共和国" }, { "token": "国歌" }]
```

4.1 系列自 4.1.6 起、4.2 系列自 4.2.0 起，启用 [Kuromoji 日文分词](../../../../table-design/index/inverted-index/overview.md#kuromoji) 后，可检查复合词「東京都」的分词结果中是否包含「東京」。

```sql
SELECT TOKENIZE('東京都', '"parser"="kuromoji","parser_mode"="search"')
       LIKE '%"東京"%' AS has_tokyo;
```

```text
+-----------+
| has_tokyo |
+-----------+
|         1 |
+-----------+
```

```sql
-- 使用 kuromoji 分词器处理日文文本（自 Doris 4.1.6 / 4.2.0 起支持）
-- 在默认的 search 模式下,复合词也会被拆分为各个组成部分
SELECT TOKENIZE("関西国際空港", '"built_in_analyzer"="kuromoji"');
```

```text
[{ "token": "関西" }, { "token": "国際" }, { "token": "空港" }]
```

### 示例 2: 使用自定义分词器

使用具有全局 `ADMIN` 权限的账号创建分析器：

```sql
CREATE INVERTED INDEX ANALYZER lowercase_delimited
PROPERTIES (
    "tokenizer" = "standard",
    "token_filter" = "asciifolding, lowercase"
);
```

然后在 `TOKENIZE` 中使用:

```sql
SELECT TOKENIZE("FOO-BAR", '"analyzer"="lowercase_delimited"');
```

```text
[{ "token": "foo" }, { "token": "bar" }]
```

### 示例 3: 启用短语支持(位置信息)

```sql
SELECT TOKENIZE("Hello World", '"built_in_analyzer"="standard", "support_phrase"="true"');
```

```text
[{ "token": "hello", "position": 1 }, { "token": "world", "position": 2 }]
```

### NULL 输入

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

## 注意事项

1. **分词器配置**: `properties` 参数必须是有效的属性字符串。如果使用自定义分词器,必须先使用 `CREATE INVERTED INDEX ANALYZER` 创建。

2. **支持的分词器**: 当前支持的内置分词器包括:
   - `standard`: 标准分词器,用于通用文本
   - `english` 按连续的英文字母和数字切分，默认转为小写，不提取词干。
   - `chinese`: 中文文本分词器
   - `unicode`: 基于Unicode的多语言文本分词器
   - `icu`: 基于ICU的高级Unicode处理分词器
   - `basic`: 基础分词
   - `ik`: 中文IK分词器
   - `kuromoji`：日文形态分析，要求 BE 启用 `enable_kuromoji_analyzer` 并安装配套词典。
   - `none`: 不分词(返回原始字符串作为单个词条)

3. **性能考虑**: `TOKENIZE` 函数主要用于测试和调试分词器配置。在生产环境的全文搜索中,应使用带有 `MATCH` 或 `SEARCH` 操作符的倒排索引。

4. **JSON输出**: 输出是格式化的JSON字符串,如需进一步处理,可以使用JSON函数。

5. **与倒排索引的兼容性**: 在 `TOKENIZE` 中使用的相同分词器配置可以应用于创建表时的倒排索引:
   ```sql
   CREATE TABLE example (
       content TEXT,
       INDEX idx_content(content) USING INVERTED PROPERTIES("analyzer"="my_analyzer")
   )
   ```

6. **测试分词器行为**: 使用 `TOKENIZE` 可以在创建倒排索引之前预览文本的分词效果,有助于为您的数据选择最合适的分词器。

## 相关函数

- [MATCH](../../../../sql-manual/basic-element/operators/conditional-operators/full-text-search-operators): 使用倒排索引进行全文搜索
- [SEARCH](../../../../table-design/index/inverted-index/search-function): 支持DSL的高级搜索

## 关键字

TOKENIZE, STRING, 全文搜索, 倒排索引, 分词器
