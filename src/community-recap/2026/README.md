# Apache Doris 2026 Year in Review

The [2026 recap](http://localhost:3026/community/recap/2026/) is published in English. All languages link to the same page from the navigation and the community prompt. The [original A preview URL](http://localhost:3026/community/recap/2026/a/) is available only in development.

The recap and awards pages link to the [full blog post](../../../blog/apache-doris-2026-year-in-review.md). Use a development server with the blog enabled to check these links. To preview a separate Markdown draft, start the site from the repository root with its path.

```sh
RECAP_ARTICLE=../docs-preparation/doris-2026-recap/output/doris-2026-year-in-review-en-v2.md \
  ./local_dev.sh start --port 3026
```

The [article preview](http://localhost:3026/community/recap/2026/article/) renders the supplied Markdown in development. It does not replace the blog link. Production builds ignore `RECAP_ARTICLE`.

## Content and interactions

- `story.ts` holds the two chapters and their eight topics. A topic has a one-line summary for the overview, the options of its demo if it has any, and a result with a figure, a source label and a link to the Doris blog. Set `compare` when the two options show the state before and after a change. User figures describe a whole deployment, not the effect of a single feature.
- Named case studies use the optional `result.logo` file in `static/images/community-recap/2026/`. The marks belong to their respective owners. Sources include [StepFun](https://www.stepfun.com/step_favicon.svg), [HubSpot](https://www.hubspot.com/hubfs/HubSpot_Logos/HubSpot-Inversed-Favicon.png), [ByteDance](https://www.bytedance.com/), [Silpo via Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Silpo_wordmark.svg) and [Kwai](https://www.kwai.com/en/brand-resource).
- `features.json` lists the features of each topic. `New` marks a capability that arrived in 2026. `Enhanced` marks an improvement to an existing one. The page covers community progress and does not name versions.
- Each chapter has a sticky heading and four interactive technical demos. Choose an option to see the SQL and the data flow change. After the reader scrolls into a topic, its demo switches to the option in `settled`. The cache demo has no options. It plays three reads on one clock and starts them again at that point. On compact screens the examples appear inline. The demos honor reduced motion.
- The browser illustrates query behavior without connecting to a database. SQL examples assume the referenced tables, indexes, jobs and catalogs exist. The hybrid search vectors follow the 4.x quick start. The trace steps, order rows, partition sizes and cache times are made up for the demos.
- The shared annual layout aligns headings, column gutters and section spacing with the Community Awards page. The globe shares its 36-second rotation and pointer controls with the awards trophy. The orbiting Doris symbol is extruded from the same contours as the relief on the trophy. The lights on the globe mark cities that hosted events. While the mouse is within two globe radii of its center, the globe rolls toward it, faster the farther the mouse is. Beyond that range it returns to its resting tilt and speed. Drag it with a mouse or a finger to turn it directly, or click or press Enter for a quick spin. With reduced motion it stays still until dragged or pressed.
- The recap and awards pages share the D-Crew positions and actions in `src/components/community-2026/`. Use the same slot names on both pages. Small screens use sprite strips from the awards assets.
- Links that leave the page open in a new tab. Links to a section scroll within the page.
- The timeline links to individual Doris Core pages and to version headings on connector and operator pages. MCP Server publishes its [release notes on GitHub](https://github.com/apache/doris-mcp-server/releases).
- The globe and column map use Natural Earth 1:110m land data from the review materials. `coast.json` contains a 2160 × 1080 equirectangular SVG path. Each row of `land.json` contains latitude followed by pairs of longitudes for two-degree land samples. The columns rise on hover or touch. Their height does not represent a contributor count.
- `places.json` contains public locations and event dates without individual GitHub handles. The map supports pointer, touch and keyboard navigation. The block below it leads to the sections of the [2026 Community Awards](http://localhost:3026/community/awards/2026/) and to ways to take part. In development, the awards page opens at the top because its sections are not in the initial HTML.
- Event dates use the first day of participation. Sources for the additional cities include [SCaLE 23x in the Los Angeles area](https://www.velodb.io/blog/february-2026-newsletter), [PgDay Boston](https://2026.pgdayboston.org/sponsors/), [AWS Community Day Central Asia in Tashkent](https://awsug.uz/) and [AWS re:Invent in Las Vegas](https://www.velodb.io/blog/velo-db-awarded-a-2026-aws-partner-award).
