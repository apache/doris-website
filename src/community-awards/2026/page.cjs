/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership. The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License. You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
const { awards, members, voices, ids, people, firstMember, firstVoice, firstGit, badgePath } = require('./people.cjs');
const {
    escape,
    icon,
    ext,
    photo,
    personButton,
    searchField,
    badgeURL,
    crewURL,
    cityArt,
    crewMarkup,
} = require('./markup.cjs');
const partners = [
    {
        name: 'Amazon Web Services (AWS)',
        site: 'https://aws.amazon.com',
        img: 'assets/partners/aws.svg',
    },
    {
        name: 'Apache Flink',
        site: 'https://flink.apache.org',
        img: 'assets/partners/apache-flink.svg',
    },
    {
        name: 'Apache Fluss',
        site: 'https://fluss.apache.org',
        img: 'assets/partners/apache-fluss.svg',
    },
    {
        name: 'Apache Paimon',
        site: 'https://paimon.apache.org',
        img: 'assets/partners/apache-paimon.png',
    },
    {
        name: 'AutoMQ',
        site: 'https://www.automq.com',
        img: 'assets/partners/automq.svg',
    },
    {
        name: 'Bytebase',
        site: 'https://www.bytebase.com',
        img: 'assets/partners/bytebase.svg',
    },
    {
        name: 'CocoIndex',
        site: 'https://cocoindex.io',
        img: 'assets/partners/cocoindex.svg',
    },
    {
        name: 'Columnar',
        site: 'https://columnar.tech',
        img: 'assets/partners/columnar.svg',
    },
    {
        name: 'Datanomix',
        site: 'https://datalakehouse.kz/ru/',
        img: 'assets/partners/datanomix.png',
    },
    {
        name: 'DataSift',
        site: 'https://datasift.com.tr',
        img: 'assets/partners/datasift.png',
    },
    {
        name: 'Datastrato',
        site: 'https://datastrato.ai',
        img: 'assets/partners/datastrato.png',
    },
    {
        name: 'DBeaver',
        site: 'https://dbeaver.com',
        img: 'assets/partners/dbeaver.svg',
    },
    {
        name: 'EMQ',
        site: 'https://www.emqx.com',
        img: 'assets/partners/emq.svg',
    },
    {
        name: 'GeoPITS',
        site: 'https://www.geopits.com',
        img: 'assets/partners/geopits.svg',
    },
    {
        name: 'Google Cloud',
        site: 'https://cloud.google.com',
        img: 'assets/partners/gcp.svg',
    },
    {
        name: 'LanceDB',
        site: 'https://lancedb.com',
        img: 'assets/partners/lancedb.svg',
    },
    {
        name: 'LaserData',
        site: 'https://laserdata.com',
        img: 'assets/partners/laserdata.svg',
    },
    {
        name: 'Lucid Motors',
        site: 'https://lucidmotors.com/',
        img: 'assets/partners/lucid.svg',
    },
    {
        name: 'Microsoft Azure',
        site: 'https://azure.microsoft.com',
        img: 'assets/partners/azure.svg',
    },
    {
        name: 'NineData',
        site: 'https://www.ninedata.cloud',
        img: 'assets/partners/ninedata.png',
    },
    {
        name: 'OLake',
        site: 'https://olake.io/',
        img: 'assets/partners/olake.svg',
    },
    {
        name: 'PuppyGraph',
        site: 'https://www.puppygraph.com',
        img: 'assets/partners/puppygraph.svg',
    },
    {
        name: 'Redpanda',
        site: 'https://www.redpanda.com',
        img: 'assets/partners/redpanda.svg',
    },
    {
        name: 'RisingWave',
        site: 'https://risingwave.com',
        img: 'assets/partners/risingwave.svg',
    },
    {
        name: 'Severity',
        site: 'https://severity.com.tr',
        img: 'assets/partners/severity.webp',
    },
    {
        name: 'StreamNative',
        site: 'https://streamnative.io',
        img: 'assets/partners/streamnative.svg',
    },
    {
        name: 'Supermetal',
        site: 'https://supermetal.io',
        img: 'assets/partners/supermetal.svg',
    },
    {
        name: 'Tabsdata',
        site: 'https://tabsdata.com',
        img: 'assets/partners/tabsdata.svg',
    },
    {
        name: 'WhaleOps',
        site: 'https://www.whaleops.io',
        img: 'assets/partners/whaleops.png',
    },
];
const badge = (id, label) =>
    `<a class="badge" href="${badgeURL}" target="_blank" rel="noopener"><img loading="lazy" src="${badgePath(id)}" alt="${label} badge"></a>`;
const cap = (title, text, art = '') => `<div class="intro"><div><h2>${title}</h2><p>${text}</p></div>${art}</div>`;
function renderHero() {
    return `
    ${cityArt()}
    <div class="wrap trophy-layout">
      <div class="trophy-intro">
        <div class="trophy-title">
          <h1>
            <span class="trophy-year">2026</span>
            <span>Community</span>
            <span>Awards</span>
          </h1>
          <div class="trophy-crowd">${crewMarkup()}</div>
        </div>
        <p>Thank you to everyone who wrote code, shared a story, or helped someone get started with Apache&nbsp;Doris.</p>
        <a class="trophy-cta" href="#awards">Meet the honorees
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
            <path d="M12 3v17m-7-7 7 7 7-7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </a>
      </div>
      <div class="trophy-stage" aria-hidden="true">
        <div class="trophy-shadow"></div>
        <div class="trophy-depth">
          <img src="assets/trophy.webp" width="1254" height="1254" alt="" fetchpriority="high">
        </div>
        <div class="trophy-foil">
          <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
        </div>
      </div>
    </div>
    <div class="rider"></div>
    <div class="stage-shade"></div>`;
}
function renderAwards() {
    const winners = awards
        .map((p, i) =>
            personButton(
                i,
                'winner',
                `<span class="portrait">${photo(p)}<span class="glint">${icon('star', 18)}</span></span><strong>${escape(p.name)}</strong><span class="organization">${escape(p.org)}</span>`,
            ),
        )
        .join('');
    return `<div class="wrap">
    ${cap('Community Impact Awards', `We honor ${awards.length} people who brought Doris to new communities, improved the engine and shared lessons from production.`, badge('community-champion-2026', 'Community Champion 2026'))}
    <div id="full-winners" class="winners">${winners}</div>
    <div class="passage"><div class="perch"></div></div></div>`;
}
function renderMembers() {
    const groups = new Map();
    members.forEach((member, i) => {
        if (!groups.has(member.group)) groups.set(member.group, []);
        groups.get(member.group).push(firstMember + i);
    });
    return `<div class="wrap">
    ${cap('New PMC member & committers', 'Welcome to our new PMC member and 14 new committers. Thank you for helping guide Apache Doris.', `<div class="pins">${badge('pmc-member', 'PMC Member')}${badge('committer', 'Committer')}</div>`)}
    <div class="departments">${Array.from(groups)
        .map(
            ([title, indices]) => `<div class="department">
        <h3>${escape(title)}</h3><div>${indices
            .map(index => {
                const p = people[index];
                return personButton(
                    index,
                    'member',
                    `<span class="mini">${photo(p)}</span><span class="member-copy">
        <span class="member-login"><strong>@${escape(p.login)}</strong>${p.role === 'PMC Member' ? '<em>PMC Member</em>' : ''}</span>
        <span class="apache-id">Apache ID <b>${escape(p.id)}</b></span>
        <small>${escape(p.area)}</small></span>`,
                );
            })
            .join('')}</div></div>`,
        )
        .join('')}
    </div><div class="passage"><div class="perch"></div></div></div>`;
}
function renderVoices() {
    const tile = (p, i) =>
        personButton(
            firstVoice + i,
            'voice',
            `<span class="mini">${photo(p)}${awards.some(a => a.name === p.name) ? `<span title="Community Impact Award">${icon('star', 12)}</span>` : ''}</span><span><strong>${escape(p.name)}</strong><small>${escape(p.org)}</small></span>`,
        );
    return `<div class="wrap">
    ${cap('Community advocates', `Thank you to the ${voices.length} people who shared Apache Doris through talks, articles and demos, and helped newcomers find their way.`, badge('active-contributor-2026', 'Active Contributor 2026'))}
    <div class="guest"></div>
    <div class="voices-grid">${voices.map(tile).join('')}</div>
    </div>`;
}
function renderContributors() {
    return `<div class="parade">${cityArt(true)}<div class="wrap">
    ${cap('All contributors', `Thank you to all ${ids.length} contributors who made Apache Doris better this year.`, `<div class="pins">${badge('contributor', 'Contributor')}</div>`)}
    <div class="rider"></div></div></div><div class="wrap">
    <div class="wall-toolbar">${searchField('git-query', 'Find your GitHub ID')}<div class="lookout"></div><span id="matches" aria-live="polite">${ids.length} contributors</span></div>
    <div class="wall-bed"><div class="github-wall">${ids.map((id, i) => personButton(firstGit + i, 'contributor', `<span class="avatar">${photo(people[firstGit + i])}</span><strong>${escape(id)}</strong>`)).join('')}</div></div>
    <div id="empty" hidden>No matching GitHub ID. <button class="text-link">Show all contributors</button></div>

    </div>`;
}
function renderPartners() {
    const marks = partners
        .map(
            p => `<li>
      <a class="partner-mark" href="${escape(p.site)}" target="_blank" rel="noopener" aria-label="${escape(p.name)}">
        <img src="${escape(p.img)}" alt="${escape(p.name)}" loading="lazy">
      </a>
    </li>`,
        )
        .join('');
    return `<div class="perch"></div>
      <div class="wrap partner-lead">
        <h2>Community & ecosystem partners</h2>
        <p>Thank you for bringing developers together, sharing what you’ve built and helping more people discover Apache Doris.</p>
      </div>
      <div class="partner-band"><div class="wrap">
        <ul class="logos">${marks}</ul>
      </div></div>`;
}
function renderFooter() {
    return `<div class="wrap"><div class="closing">${crewMarkup(true)}<h2>Thank you, Doris community!</h2>
       <p>We look forward to what you’ll build and share in 2027.</p>
       <div class="next-year">${ext(crewURL, 'Meet D-Crew')}${ext(badgeURL, 'Explore community badges')}${ext('https://doris.apache.org/community/how-to-contribute/how-to-share-blogs/', 'Share your story')}</div></div>
       <div class="credits"><a class="logo" aria-label="Apache Doris" href="https://doris.apache.org/"></a> <a href="#top">Back to top ${icon('up')}</a></div></div>
       <p class="legal">Copyright © 2026 The Apache Software Foundation. Apache, Apache Doris, and the Apache Doris logo are trademarks of the Apache Software Foundation. Other names and logos belong to their respective owners. <a href="https://privacy.apache.org/policies/privacy-policy-public.html">Privacy</a></p>
       <button class="jump" aria-label="Back to top">${icon('up', 20)}</button>`;
}
module.exports = function renderPage() {
    return `    <body id="top">
        <a class="skip" href="#awards">Skip to awards</a>
        <header class="mast">
            <div class="wrap">
                <a
                    class="logo"
                    href="/"
                    aria-label="Apache Doris"
                ></a>
                <nav id="chapters" aria-label="Recognition">
                    <a href="#awards">Awards</a><a href="#members">New members</a><a href="#voices">Advocates</a
                    ><a href="#contributors">Contributors</a><a href="#partners">Partners</a>
                </nav>
                <button class="find" data-find>
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        aria-hidden="true"
                    >
                        <circle cx="10" cy="10" r="7.2" />
                        <path d="m16 16 5 5" /></svg
                    >Find my name
                </button>
                <button class="menu" aria-label="Toggle navigation" aria-controls="chapters" aria-expanded="false">
                    <span></span><span></span>
                </button>
            </div>
        </header>
        <main>
            <section id="hero">${renderHero()}</section>
            <section id="awards" class="chapter">${renderAwards()}</section>
            <section id="members" class="chapter">${renderMembers()}</section>
            <section id="voices" class="chapter">${renderVoices()}</section>
            <section id="contributors" class="chapter">${renderContributors()}</section>
            <section id="partners" class="chapter">${renderPartners()}</section>
        </main>
        <footer>${renderFooter()}</footer>
        <dialog id="finder" aria-labelledby="finder-title"></dialog>
        <dialog id="honor" aria-labelledby="person-name"></dialog>
</body>`;
};
