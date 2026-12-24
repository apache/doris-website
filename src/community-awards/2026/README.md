# Apache Doris Community Awards 2026

The English homepage's Community menu links to `/community/awards/2026/`. The Docusaurus plugin registers a React route using the same `NavbarNext`, brand theme and fonts as the homepage. The hero contains the five section links and name search. The directory is present in the initial HTML. The rest of the site does not load the roster, animation code or Three.js.

## Local checks

From the website root, run `node --test src/community-awards/2026/awards.test.cjs`. To check social previews, build the English site and serve it with the repository's publish preview server.

```sh
DOCS_VERSIONS=current DORIS_ASSET_ORIGIN='' yarn build:publish --locales en
yarn serve:publish --site build --port 3000
```

Open `/community/awards/2026/#github/morningman` to check a personal card. The directory, search and image download run locally. LinkedIn and X open the respective service’s composer with the public site address. The site never posts on a member’s behalf.

## Updating the roster

The contributor snapshot covers merged pull requests across 16 repositories from January 1 through December 23, 2026 at 06:15 UTC, excluding automated accounts. Each badge has its own link, even when a person appears in more than one section. Preserve the existing role and handle slugs when editing display text.

- `roster.json` holds public display data and explicit image positions. A member's `login` looks up their GitHub avatar. Their `id` is the Apache ID.
- `assets/github-N.jpg` contains 160-pixel GitHub avatars. `assets/portrait-N.jpg` contains 272-pixel event and award portraits. Each sheet has eight columns and eight rows. For zero-based position `i`, the sheet is `floor(i / 64)` and the tile is `i % 64` in reading order. Append to the next free tile without moving existing ones. The JPEG sheets use quality 85. Missing portraits use initials.
- Partner marks come from [Doris Summit](https://apache-doris-summit.org/), [OLake](https://olake.io/) and [Lucid Motors](https://lucidmotors.com/). The list includes summit partners and individual co-hosts of technical sessions. The marks belong to their respective owners.
- The original trophy is AI-generated artwork based on the Doris mark. The [D-Crew](https://doris.apache.org/blog/meet-d-crew-apache-doris-mascot-family/) models are drawn by `crew-models.js`. The six still poses and three 30-frame WebP strips supply the non-WebGL fallback. Keep `pip-origins.js` in sync with the launcher positions in the Pip strip.

At build time `buildPreviews` generates one 1200 × 630 JPEG and a metadata page per recognition. A visitor following the public link opens the matching card on the full page. The same renderer produces the on-demand PNG with its dedication. Link previews require a public deployment. LinkedIn and X decide whether to show the preview. Visitors can use Copy image or Save card to attach the PNG directly. No external image API or account credentials are needed during the build.
