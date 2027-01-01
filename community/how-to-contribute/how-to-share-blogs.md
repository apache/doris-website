---
title: How to Share a Blog
language: en
description: "Submit a technical article to the Apache Doris blog. Learn where to put the Markdown file and images, what to include in the front matter, and how to open a pull request."
keywords:
    - Apache Doris
    - Technical blog submission
    - Doris Blog
    - Community contribution
    - Technical sharing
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

<!-- Knowledge type: Procedure -->
<!-- Use case: Blog submission / community content contribution -->

We recommend asking an AI agent to follow [`doc-tools/HOW-TO-ADD-BLOG.md`](https://github.com/apache/doris-website/blob/master/doc-tools/HOW-TO-ADD-BLOG.md) to add your post to the [Apache Doris blog](https://doris.apache.org/blog/). Give the agent your full English article in Markdown, the author credit, the publication date, and any images.

Review the files and submit **the article, a cover image, and any inline images** in one pull request (PR) to [apache/doris-website](https://github.com/apache/doris-website).

## Recommended Content Directions

Start with a problem you solved or a feature you explored. For a case study, explain your workload, what you changed, and how you measured the results.

| Direction | Example Topics |
| --- | --- |
| Doris usage tips | Efficient ingestion, query tuning, operations practices |
| Doris feature introductions | Materialized views, inverted indexes, lakehouse capabilities |
| Doris system tuning | FE / BE parameter tuning, JVM optimization |
| Doris internals walkthroughs | Query execution, storage format, compaction mechanism |
| Doris business scenario practices | User behavior analysis, log search, real-time reporting experience |

## Submission Process

<!-- Knowledge type: Procedure -->

### 1. Choose a URL and create the files

Choose a short, unique slug with lowercase words separated by hyphens. Leave the date out of the slug. Use the same slug for `blog/<slug>.md` and `static/images/blogs/<slug>/`. For example, an article at `/blog/log-search-with-inverted-indexes/` would use these files.

```text
blog/log-search-with-inverted-indexes.md
static/images/blogs/log-search-with-inverted-indexes/cover.jpg
static/images/blogs/log-search-with-inverted-indexes/query-plan.png
```

Use `.mdx` only if the article needs JSX, React imports, or other MDX features. For a full article hosted on this site, omit `externalLink` and the `BlogLink` and `SeeMore` imports used by external posts.

### 2. Add the front matter and article body

Start the file with YAML front matter. Replace the example values with your own. **All fields shown are required except `keywords`**, which we recommend for relevant search terms.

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

- Blog cards display `summary`. Keep it to one or two sentences. Use `description` for search results and link previews.
- Confirm the publication date (`YYYY-MM-DD`) and author credit. Use `Organization · Author Name` for contributions and `Apache Doris` for articles by the project as a whole.
- Prefer one existing category such as `Best Practice`, `Tech Sharing`, `Release Notes`, or `Glossary`.

Copy the [ASF license comment](https://github.com/apache/doris-website/blob/master/doc-tools/HOW-TO-ADD-BLOG.md#step-4-add-the-asf-license-header) immediately after the front matter. Then add the full text, starting with an introduction or a level-two heading (`##`). The page displays the title automatically, so skip the `#` heading. The blog cards use `summary`, so you can omit `<!-- truncate -->`.

When adapting an existing article, use bold sparingly for the problem, solution, or results. Link up to 10 distinct terms in the body to relevant official documentation. Count existing keyword links, link each term only once, and use a different URL for each. This limit is separate from the `keywords` field.

### 3. Prepare the images

Use a horizontal cover, ideally **1800 × 766 pixels**. Check that text and logos remain legible when the cover is cropped to a blog card. Use official logo files and preserve their proportions.

Give images descriptive, lowercase, hyphenated names. Reference them from the site root, omitting `static`. Describe each image in the alt text. Leave it empty only for decorative images.

```md
![Query plan for the log search](/images/blogs/log-search-with-inverted-indexes/query-plan.png)
```

[Compress the cover and all inline images](https://github.com/apache/doris-website/blob/master/doc-tools/prompts/img-compression-guide.md). Use JPEG for opaque photos and illustrations (quality 85, optimization enabled). Keep PNG for transparency, flat colors, or screenshots that lose detail in JPEG.

Check the compressed images for readability. Match each reference to the final filename, including its extension and capitalization. Commit only the compressed files you use. The [PR file size check](https://github.com/apache/doris-website/blob/master/.github/workflows/check-pr-file-sizes.yml) limits each image to 1,024,000 bytes.

### 4. Submit the pull request

Open a PR against the `master` branch of `apache/doris-website`. Describe the topic, credit the authors, and check that the diff includes the article and all referenced images. Respond to review comments from the community. The post appears after the PR merges and the site is published.

The blog discovers posts automatically. **Recent posts** lists up to four other posts by date, newest first, excluding drafts and unlisted posts. For a regular submission, leave indexes, sidebars, and site configuration unchanged. You do not need to add translations or run a local site build.

### Optional featured placements

- For the **blog header**, set `picked: "true"` and `order` on each selected post. Reserve `order: "1"` for the single lead story and number the others consecutively. Remove both fields from posts leaving the header.
- For the **Newsletter carousel**, update [`src/constant/newsletter.data.ts`](https://github.com/apache/doris-website/blob/master/src/constant/newsletter.data.ts). Keep the existing number of entries, newest first. The image path here is relative to `static/images/`, for example `blogs/log-search-with-inverted-indexes/cover.jpg`.

## Related Documents

- [Documentation Contribution Guide](./contribute-doc)
- [Documentation Format Specification](./docs-format-specification)
