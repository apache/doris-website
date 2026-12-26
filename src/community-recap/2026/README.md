# Apache Doris 2026 Year in Review

The [2026 recap](http://localhost:3026/community/recap/2026/) and the [original A preview URL](http://localhost:3026/community/recap/2026/a/) serve the same English page in development. Production builds exclude the preview plugin.

To enable the full article link, start the local site from the repository root with the English draft.

```sh
RECAP_ARTICLE=../docs-preparation/doris-2026-recap/output/doris-2026-year-in-review-en-v1.md \
  ./local_dev.sh start-landing --port 3026
```

The [article preview](http://localhost:3026/community/recap/2026/article/) renders the supplied Markdown. Without a draft, the recap displays a publication notice. Use the published blog URL when enabling the page for production.

## Content and interactions

- `story.ts` holds the two chapters and their eight topics. A topic has a one-line summary for the overview, the options of its demo if it has any, and a result with a figure, a source label and a link to the Doris blog. Set `compare` when the two options show the state before and after a change. User figures describe a whole deployment, not the effect of a single feature.
- `features.json` lists the features of each topic. `New` marks a capability that arrived in 2026. `Enhanced` marks an improvement to an existing one. The page covers community progress and does not name versions.
- Each chapter has a sticky heading and four interactive technical demos. Choose an option to see the SQL and the data flow change. After the reader scrolls into a topic, its demo switches to the option in `settled`. The cache demo has no options. It plays three reads on one clock and starts them again at that point. On compact screens the examples appear inline. The demos honor reduced motion.
- The browser illustrates query behavior without connecting to a database. SQL examples assume the referenced tables, indexes, jobs and catalogs exist. The hybrid search vectors follow the 4.x quick start. The trace steps, order rows, partition sizes and cache times are made up for the demos.
- The globe turns once every 36 seconds. While the mouse is within two globe radii of its center, the globe keeps rolling away from it, faster the farther the mouse is. Beyond that range it returns to its resting tilt and speed. Drag it with a mouse or a finger to turn it directly, or click or press Enter for a quick spin. With reduced motion it stays still until dragged or pressed.
- Links that leave the page open in a new tab. Links to a section scroll within the page.
- The globe and column map use Natural Earth 1:110m land data from the review materials. `coast.json` contains a 2160 × 1080 equirectangular SVG path. Each row of `land.json` contains latitude followed by pairs of longitudes for two-degree land samples. The columns rise on hover or touch. Their height does not represent a contributor count.
- `places.json` contains public locations and event dates without individual GitHub handles. The map supports pointer, touch and keyboard navigation. The block below it leads to the sections of the [2026 Community Awards](http://localhost:3026/community/awards/2026/) and to ways to take part. In development, the awards page opens at the top because its sections are not in the initial HTML.
