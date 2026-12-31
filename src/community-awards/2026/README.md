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

The snapshot includes authors of pull requests merged into any branch of `apache/doris` or the 15 `apache/doris-*` repositories from January 1 through December 31, 2026 at 23:17 UTC. It excludes automated accounts and counts each GitHub login once, ignoring case. Keep the [year in review](../../../blog/apache-doris-2026-year-in-review.md) and the [recap map](../../community-recap/2026/places.json) in sync with the roster.

Each badge has its own link, even when a person appears in more than one section. Preserve the existing role and handle slugs when editing display text. Lists sort by displayed name, using GitHub logins for members and contributors.

- `roster.json` holds public display data and explicit image positions. A member's `id` is their Apache ID. Their `login` looks up their avatar in the `github` contributor list. For members outside that snapshot, set `avatar` on the member without adding a contributor.
- Check new members against [Doris board reports](https://www.apache.org/foundation/board/minutes/Doris.html), [ASF project metrics](https://projects.apache.org/metrics/project.html?id=doris) and the [ASF roster](https://people.apache.org/committers-by-project.html#doris). The metrics alone miss existing ASF committers who join Doris, including `zhengshengjun` in September 2026. Use the [committee roster](https://whimsy.apache.org/public/committee-info.json) for PMC appointments.
- `assets/github-N.jpg` contains 160-pixel GitHub avatars. `assets/portrait-N.jpg` contains 272-pixel event and award portraits. Each sheet has eight columns and eight rows. For zero-based position `i`, the sheet is `floor(i / 64)` and the tile is `i % 64` in reading order. Append to the next free tile without moving existing ones. The JPEG sheets use quality 85. Missing portraits use initials.
- The build emits one lazy-loaded WebP per occupied slot. Update the source sheets and keep generated images out of the repository.
- Set `companyLogo` on a Community Impact Award entry to the mark's filename without the extension. Omit it for people without a company to keep the star. The `emitCompanyLogos` function in `build.cjs` takes symbols from existing site logos and converts additional PNG and SVG files in `companies/` to small WebP images. The original English affiliation stays below the portrait.
- Frame each portrait before placing it in the sheet. For tall photos, choose a square around the head and shoulders. Check the circular crop in the directory and on the share card, which both use the same tile.
- Keep partner marks in `assets/partners/` and set `showName` in `page.cjs` for icons without a wordmark. The marks belong to their respective owners. Sources include the partners’ own sites, [Apache project logos](https://www.apache.org/logos/), the [global](https://apache-doris-summit.org/) and [Chinese](https://doris-summit.org.cn/#partner) Doris Summit sites, and the [Jinan](https://www.selectdb.com/resources/events/apache-doris-meetup-20260829) and [Chongqing](https://www.selectdb.com/resources/events/apache-doris-meetup-20261219) meetup posters. Additional sources include [SelectDB Docs](https://docs.selectdb.com/img/logo.svg), [Tencent Cloud via Good Code](https://security-logos.goodcode.us/logo/tencent-cloud), [TiDB brand assets](https://www.pingcap.com/tidb-brand-guidelines/) and [VeloDB](https://www.velodb.io/img/velodb-logo-blue.svg).
- `trophy-model.cjs` generates the cup, handles, Doris relief and pedestal. The live WebGL canvas, software fallback and social preview all use the same mesh and procedural lighting. The trophy and recap globe share the same rotation controls in `src/components/community-2026/spin.ts`. Both turn once every 36 seconds. Steer with the mouse, drag or use the arrow keys to rotate, click to spin faster and press Home to reset. Reduced motion disables automatic rotation.
- Both annual pages share the [D-Crew](https://doris.apache.org/blog/meet-d-crew-apache-doris-mascot-family/) layout, interaction handlers and models in `src/components/community-2026/`. The six still poses and three 30-frame WebP strips supply the non-WebGL fallback. Keep `pip-origins.js` in sync with the launcher positions in the Pip strip.

At build time `buildPreviews` generates one 1200 × 630 JPEG and a metadata page per recognition. A visitor following the public link opens the matching card on the full page. The same renderer produces the on-demand PNG with its dedication. Link previews require a public deployment. LinkedIn and X decide whether to show the preview. Visitors can use Copy image or Save card to attach the PNG directly. No external image API or account credentials are needed during the build.

### Company mark sources

The marks belong to their respective owners. Green SM uses the symbol from `static/images/next/user-logos/green-sm.svg`. The [sort.dev logo](https://sort.dev/assets/sort-dev-logo-black.svg) comes from its official site. The other files in `companies/` use icons from [Apple](https://www.apple.com/favicon.ico), [Bank of Hangzhou](https://www.hzbank.com.cn/hzyh/imageDir/siteIcon.ico), [Cake](https://cake.vn/cake-favicon.svg), [Cashify](https://www.cashify.in/favicon.ico), [Exness](https://www.exness.com/static/apple-icon.png), [Melian](https://melian.io/favicon.svg), [Recruit CRM](https://recruitcrm.io/apple-icon.png), [Suanzhi Weilai](https://www.siflow.cn/favicon.ico) and [Tubatu](https://img.to8to.com/to8to_pc/index/statics/img/city_logo.png), along with the site icons for [LINE MAN Wongnai](https://lmwn.com/), [OneXtel](https://onextel.com/) and [Tesco](https://www.tesco.com/) retrieved through Google's favicon service.
