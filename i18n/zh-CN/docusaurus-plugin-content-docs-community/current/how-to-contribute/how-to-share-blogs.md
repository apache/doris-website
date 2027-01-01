---
title: 如何分享 Blog
language: zh-CN
description: 了解如何向 Apache Doris 博客投稿，包括 Markdown 文件和图片的存放位置、文章元数据的填写要求以及提交 PR 的流程。
keywords:
    - Apache Doris
    - 技术博客投稿
    - Doris Blog
    - 社区贡献
    - 技术分享
---

<!--
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
-->

<!-- 知识类型: 操作步骤 -->
<!-- 适用场景: 博客投稿 / 社区内容贡献 -->

推荐让 AI Agent 按照 [`doc-tools/HOW-TO-ADD-BLOG.md`](https://github.com/apache/doris-website/blob/master/doc-tools/HOW-TO-ADD-BLOG.md) 的说明，向 [Apache Doris 博客](https://doris.apache.org/blog/) 添加文章。请将完整的英文 Markdown 原稿、作者署名、发布日期和相关图片提供给 Agent。

核对文件后，请将**文章、封面和正文配图**放在同一个 Pull Request（PR）中，提交到 [apache/doris-website](https://github.com/apache/doris-website) 仓库。

## 推荐的内容方向

可以从你解决的一个问题或探索的一项功能写起。如果分享实践案例，请说明业务负载、做了哪些调整，以及如何衡量效果。

| 方向 | 示例选题 |
| --- | --- |
| Doris 使用技巧 | 高效写入、查询调优、运维实践 |
| Doris 功能介绍 | 物化视图、倒排索引、湖仓一体能力 |
| Doris 系统调优 | FE / BE 参数调优、JVM 优化 |
| Doris 功能原理解读 | 查询执行、存储格式、Compaction 机制 |
| Doris 业务场景实践 | 用户行为分析、日志检索、实时报表落地经验 |

## 投稿流程

<!-- 知识类型: 操作步骤 -->

### 1. 确定文章地址并创建文件

为文章选择一个简短且未被占用的 URL 标识（slug），用连字符连接小写英文单词，避免包含日期。文章文件 `blog/<slug>.md` 和图片目录 `static/images/blogs/<slug>/` 使用同一个标识。例如，要将文章发布到 `/blog/log-search-with-inverted-indexes/`，可以这样组织文件。

```text
blog/log-search-with-inverted-indexes.md
static/images/blogs/log-search-with-inverted-indexes/cover.jpg
static/images/blogs/log-search-with-inverted-indexes/query-plan.png
```

仅在需要 JSX、导入 React 组件或使用其他 MDX 功能时才使用 `.mdx`。在官网发布全文时，请勿设置 `externalLink`，也不要导入外链文章使用的 `BlogLink` 或 `SeeMore`。

### 2. 填写文章元数据并添加正文

在文件开头添加 YAML 格式的 front matter，将示例中的值替换为文章的实际信息。**以下字段除 `keywords` 外均为必填项**，建议在 `keywords` 中列出与文章相关的搜索词。

```yaml
---
title: 'Searching Logs with Inverted Indexes in Apache Doris'
summary: 'Learn how to index a log message column and find requests that timed out.'
description: 'Create an inverted index in Apache Doris, run a log search, and inspect the query plan.'
keywords: ['Apache Doris', 'inverted index', 'log search']
date: '2026-07-26'
author: 'Organization · Author Name'
tags: ['Best Practice']
image: '/images/blogs/log-search-with-inverted-indexes/cover.jpg'
---
```

- 博客列表卡片展示 `summary`，用一两句话概括文章内容。`description` 用于搜索结果和链接预览。
- 请核实发布日期（`YYYY-MM-DD`）和作者署名。投稿文章按 `组织 · 作者姓名` 的格式署名，项目集体撰写的文章署名为 `Apache Doris`。
- 优先选用一个已有分类，如 `Best Practice`、`Tech Sharing`、`Release Notes` 或 `Glossary`。

在 front matter 结束后紧接着粘贴 [ASF 许可证注释](https://github.com/apache/doris-website/blob/master/doc-tools/HOW-TO-ADD-BLOG.md#step-4-add-the-asf-license-header)，然后写入完整正文。正文从引言或二级标题（`##`）开始。页面会自动显示文章标题，无需重复添加一级标题（`#`）。博客卡片直接使用 `summary`，因此无需添加 `<!-- truncate -->` 标记。

如果从已有文章改编，请只对关键问题、解决方案或成果等少量内容加粗。正文中最多为 10 个不同的关键词添加相关官方文档链接，已有的关键词链接也计入上限。每个词只链接一次，且不同词使用不同的目标 URL。此限制与 front matter 中的 `keywords` 字段无关。

### 3. 准备图片

封面使用横图，建议尺寸为 **1800 × 766 像素**。检查封面裁剪为博客卡片后，文字和标志是否仍然清晰。请使用官方提供的标志文件，并保持原始宽高比。

图片文件名应能说明图片内容，用连字符连接小写英文单词。引用图片时使用从网站根目录开始的路径，省略 `static`。替代文本应描述图片内容，仅装饰性图片可留空。

```md
![Query plan for the log search](/images/blogs/log-search-with-inverted-indexes/query-plan.png)
```

提交前请[压缩封面和所有正文配图](https://github.com/apache/doris-website/blob/master/doc-tools/prompts/img-compression-guide.md)。不透明的照片和插图使用 JPEG（质量设为 85，开启优化）。透明图片、纯色图形或转为 JPEG 后细节模糊的截图保留 PNG 格式。

检查压缩后图片是否清晰，逐一核对引用路径与最终文件名的大小写和扩展名，只提交实际使用的压缩文件。根据 [PR 文件大小检查规则](https://github.com/apache/doris-website/blob/master/.github/workflows/check-pr-file-sizes.yml)，每张图片不得超过 1,024,000 字节。

### 4. 提交 PR

向 `apache/doris-website` 的 `master` 分支提交 PR，说明文章主题和作者信息，确认变更中包含正文及所有引用的图片。请根据社区的审阅意见修改。PR 合入且网站发布后，读者就能看到文章。

博客列表会自动收录文章。**Recent posts** 按发布日期从新到旧列出最多 4 篇其他文章，排除草稿和未公开列出的文章。常规投稿无需修改索引、侧边栏或站点配置，也无需另建翻译副本或在本地构建网站。

### 可选的推荐位置

- 如果文章入选**博客页头推荐区**，请为每篇入选文章设置 `picked: "true"` 和 `order`。仅头条使用 `order: "1"`，其余文章依次连续编号。取消推荐时，移除这两个字段即可。
- 如果文章入选 **Newsletter 轮播区**，请更新 [`src/constant/newsletter.data.ts`](https://github.com/apache/doris-website/blob/master/src/constant/newsletter.data.ts)，保持现有条目数量，按时间从新到旧排列。此处的图片路径相对于 `static/images/`，例如 `blogs/log-search-with-inverted-indexes/cover.jpg`。

## 相关文档

- [文档贡献指南](./contribute-doc)
- [文档格式规范](./docs-format-specification)
