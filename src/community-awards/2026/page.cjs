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
const { awards, members, voices, ids, people, firstMember, firstVoice, firstGit, badgePath, compareNames } = require('./people.cjs');
const {
    escape,
    icon,
    ext,
    photo,
    personButton,
    route,
    searchField,
    badgeURL,
    crewURL,
    cityArt,
} = require('./markup.cjs');
const { crewMarkup } = require('../../components/community-2026/crew-markup.cjs');
const { awards: cover, awardSections, routes } = require('../../components/community-2026/annual.cjs');
const partners = [
    {
        name: '117AI Community',
        site: 'https://117aiclub.com/',
        img: 'assets/partners/117ai.webp',
        showName: true,
    },
    {
        name: 'Agent Developer Group (ADG)',
        site: 'https://developer.volcengine.com/articles/7618107587566305286',
        img: 'assets/partners/adg.webp',
    },
    {
        name: 'Alibaba Cloud',
        site: 'https://www.alibabacloud.com',
        img: 'assets/partners/alibaba-cloud.svg',
    },
    {
        name: 'Alluxio',
        site: 'https://www.alluxio.io/',
        img: 'assets/partners/alluxio.svg',
    },
    {
        name: 'Aloudata',
        site: 'https://aloudata.com/',
        img: 'assets/partners/aloudata.svg',
    },
    {
        name: 'Amazon Web Services (AWS)',
        site: 'https://aws.amazon.com',
        img: 'assets/partners/aws.svg',
    },
    {
        name: 'Apache APISIX',
        site: 'https://apisix.apache.org/',
        img: 'assets/partners/apache-apisix.svg',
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
        name: 'Apache IoTDB',
        site: 'https://iotdb.apache.org/',
        img: 'assets/partners/apache-iotdb.svg',
    },
    {
        name: 'Apache Linkis',
        site: 'https://linkis.apache.org/',
        img: 'assets/partners/apache-linkis.webp',
    },
    {
        name: 'Apache Paimon',
        site: 'https://paimon.apache.org',
        img: 'assets/partners/apache-paimon.webp',
    },
    {
        name: 'Apache Pulsar',
        site: 'https://pulsar.apache.org/',
        img: 'assets/partners/apache-pulsar.svg',
    },
    {
        name: 'Apache StreamPark',
        site: 'https://streampark.apache.org/',
        img: 'assets/partners/apache-streampark.webp',
    },
    {
        name: 'AutoMQ',
        site: 'https://www.automq.com',
        img: 'assets/partners/automq.svg',
    },
    {
        name: 'Baikaishui AI Community',
        site: 'https://www.selectdb.com/resources/events/apache-doris-meetup-20261219',
        img: 'assets/partners/baikaishui.webp',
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
        showName: true,
    },
    {
        name: 'Columnar',
        site: 'https://columnar.tech',
        img: 'assets/partners/columnar.svg',
    },
    {
        name: 'Confluent',
        site: 'https://www.confluent.io/',
        img: 'assets/partners/confluent.svg',
    },
    {
        name: 'CSDN',
        site: 'https://www.csdn.net/',
        img: 'assets/partners/csdn.webp',
    },
    {
        name: 'Datablau',
        site: 'https://www.datablau.cn/',
        img: 'assets/partners/datablau.webp',
    },
    {
        name: 'DataFun',
        site: 'https://www.datafuntalk.com/',
        img: 'assets/partners/datafun.webp',
    },
    {
        name: 'Datanomix',
        site: 'https://datalakehouse.kz/ru/',
        img: 'assets/partners/datanomix.webp',
    },
    {
        name: 'DataSift',
        site: 'https://datasift.com.tr',
        img: 'assets/partners/datasift.webp',
    },
    {
        name: 'Datastrato',
        site: 'https://datastrato.ai',
        img: 'assets/partners/datastrato.webp',
    },
    {
        name: 'DBeaver',
        site: 'https://dbeaver.com',
        img: 'assets/partners/dbeaver.svg',
    },
    {
        name: 'DigitForce',
        site: 'https://digitforce.com/en/',
        img: 'assets/partners/digitforce.svg',
    },
    {
        name: 'Dinky',
        site: 'https://dinky.org.cn/',
        img: 'assets/partners/dinky.webp',
    },
    {
        name: 'Disheng Big Data',
        site: 'https://www.dsbigdata.com/',
        img: 'assets/partners/disheng.webp',
    },
    {
        name: 'EMQ',
        site: 'https://www.emqx.com',
        img: 'assets/partners/emq.svg',
    },
    {
        name: 'eSurfing Cloud',
        site: 'https://www.esurfingcloud.com/',
        img: 'assets/partners/esurfing.svg',
    },
    {
        name: 'FanRuan',
        site: 'https://www.fanruan.com/en',
        img: 'assets/partners/fanruan.svg',
    },
    {
        name: 'GDG',
        site: 'https://gdg.community.dev/',
        img: 'assets/partners/gdg.svg',
        showName: true,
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
        name: 'Guance',
        site: 'https://www.guance.com/en/',
        img: 'assets/partners/guance.webp',
    },
    {
        name: 'Heywhale Community',
        site: 'https://www.heywhale.com/home',
        img: 'assets/partners/heywhale.svg',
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
        name: 'NebulaGraph',
        site: 'https://nebula-graph.io/',
        img: 'assets/partners/nebulagraph.svg',
    },
    {
        name: 'NineData',
        site: 'https://www.ninedata.cloud',
        img: 'assets/partners/ninedata.webp',
    },
    {
        name: 'OLake',
        site: 'https://olake.io/',
        img: 'assets/partners/olake.svg',
    },
    {
        name: 'OpenBuild',
        site: 'https://openbuild.xyz/',
        img: 'assets/partners/openbuild.svg',
    },
    {
        name: 'PowerData',
        site: 'https://segmentfault.com/blog/powerdata',
        img: 'assets/partners/powerdata.webp',
        showName: true,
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
        name: 'SelectDB',
        site: 'https://www.selectdb.com',
        img: 'assets/partners/selectdb.svg',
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
        name: 'TapData',
        site: 'https://tapdata.io/',
        img: 'assets/partners/tapdata.svg',
    },
    {
        name: 'Tencent Cloud',
        site: 'https://www.tencentcloud.com',
        img: 'assets/partners/tencent-cloud.svg',
    },
    {
        name: 'TiDB',
        site: 'https://www.pingcap.com/',
        img: 'assets/partners/tidb.svg',
    },
    {
        name: 'VeloDB',
        site: 'https://www.velodb.io',
        img: 'assets/partners/velodb.svg',
    },
    {
        name: 'WhaleOps',
        site: 'https://www.whaleops.io',
        img: 'assets/partners/whaleops.webp',
    },
].sort((a, b) => compareNames(a.name, b.name));
const badge = (id, label) =>
    `<a class="badge" href="${badgeURL}" target="_blank" rel="noopener" title="${label} badge details (opens in a new tab)"><img loading="lazy" src="${badgePath(id)}" alt="${label} badge"></a>`;
const cap = (title, text, art = '', hint = '') =>
    `<div class="intro annual-heading"><div><h2>${title}</h2><p>${text}</p>${hint ? `<p class="interact-hint">${icon('star', 14)}<span>${hint}</span></p>` : ''}</div>${art}</div>`;
function renderHero(base) {
    return `
    ${cityArt()}
    <div class="annual-layout trophy-layout">
      <div class="annual-intro trophy-intro">
        <div class="annual-year">
          <span class="trophy-year">2026</span>
          ${crewMarkup('year', base + 'assets/')}
        </div>
        <h1 aria-label="Apache Doris ${cover.title} 2026">Apache Doris<br><span class="annual-highlight">${cover.title}</span></h1>
        <p class="slogan">${cover.headline}</p>
        <p class="annual-summary">${cover.summary}</p>
        <button type="button" class="annual-cta trophy-cta" data-find>Find my name ${icon('glass', 20)}</button>
        <nav class="annual-links" id="chapters" aria-label="On this page">
          ${Object.entries(awardSections).map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}
        </nav>
      </div>
      <div class="annual-art trophy-stage">
        <div class="trophy-shadow"></div>
        <button type="button" class="trophy-depth annual-subject" aria-label="Rotate the 3D trophy" aria-describedby="trophy-help">
          <canvas width="512" height="512" aria-hidden="true"></canvas>
          <span id="trophy-help">Drag or use arrow keys to rotate. Click to spin. Home resets the view.</span>
        </button>
        <div class="trophy-foil">
          <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
        </div>
      </div>
    </div>
    ${crewMarkup('skyline', base + 'assets/')}
    <div class="stage-shade"></div>`;
}
function renderAwards(base) {
    const winners = awards
        .map((p, i) => {
            const mark = p.companyLogo
                ? `<span class="company-mark"><img src="${escape(base + 'assets/companies/' + p.companyLogo + '.webp')}" alt="" loading="lazy" decoding="async"></span>`
                : `<span class="glint">${icon('star', 18)}</span>`;
            return personButton(
                i,
                'winner',
                `<span class="portrait">${photo(p, base)}${mark}</span><strong>${escape(p.name)}</strong>${p.org ? `<span class="organization">${escape(p.org)}</span>` : ''}`,
            );
        })
        .join('');
    return `<div class="wrap">
    ${cap('Community Impact Awards', `We honor ${awards.length} people who brought Doris to new communities, improved the engine and shared lessons from production.`, badge('community-champion-2026', 'Community Champion 2026'), 'Select any honoree to read their citation and download a shareable card.')}
    <div id="full-winners" class="winners">${winners}</div>
    ${crewMarkup('first', base + 'assets/')}</div>`;
}
function renderMembers(base) {
    const committers = members.filter(m => m.role === 'Committer').length;
    const pmcCount = members.length - committers;
    const pmcLabel = pmcCount === 1 ? 'PMC Member' : 'PMC Members';
    const newPMC = pmcCount === 1 ? 'new PMC member' : `${pmcCount} new PMC members`;
    const welcome = `Welcome to our ${newPMC} and ${committers} new committers. Thank you for helping guide Apache Doris.`;
    const tiles = members
        .map((_, i) => {
            const index = firstMember + i;
            const p = people[index];
            return personButton(
                index,
                'member',
                `<span class="mini">${photo(p, base)}</span><span class="member-copy">
        <span class="member-login"><strong>${escape(p.name)}</strong>${p.role === 'PMC Member' ? '<em>PMC Member</em>' : ''}</span>
        <span class="apache-id">Apache ID <b>${escape(p.id)}</b></span>
        <small>${escape(p.area)}</small></span>`,
            );
        })
        .join('');
    return `<div class="wrap">
    ${cap(`New ${pmcLabel} & Committers`, welcome, `<div class="pins">${badge('pmc-member', 'PMC Member')}${badge('committer', 'Committer')}</div>`, 'Select any member to view and share their recognition card.')}
    <div class="members-grid">${tiles}</div>
    ${crewMarkup('second', base + 'assets/')}</div>`;
}
function chunk(list, size) {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
}

function renderVoices(base) {
    const tile = (p, i) =>
        personButton(
            firstVoice + i,
            'voice',
            `<span class="mini">${photo(p, base)}${awards.some(a => a.name === p.name) ? `<span title="Community Impact Award">${icon('star', 12)}</span>` : ''}</span><span><strong>${escape(p.name)}</strong><small>${escape(p.org)}</small></span>`,
        );
    // 24 divides 4 (desktop), 3 (tablet), and 2 (mobile) evenly so chunk seams stay invisible.
    const groups = chunk(voices.map(tile), 24)
        .map(items => `<div class="roster-chunk voices-grid">${items.join('')}</div>`)
        .join('');
    return `<div class="wrap">
    ${cap('Community Advocates', `Thank you to the ${voices.length} people who shared Apache Doris through talks, articles and demos, and helped newcomers find their way.`, badge('active-contributor-2026', 'Active Contributor 2026'), 'Select any advocate to view and share their recognition card.')}
    <div class="roster-chunks voices-chunks">${groups}</div>
    ${crewMarkup('third', base + 'assets/')}
    </div>`;
}
function renderContributors(base) {
    const tiles = ids.map((id, i) =>
        personButton(
            firstGit + i,
            'contributor',
            `<span class="avatar">${photo(people[firstGit + i], base)}</span><strong>${escape(id)}</strong>`,
        ),
    );
    // 40 divides 10 (desktop), 8 (tablet), and 4 (mobile) evenly so chunk seams stay invisible.
    const groups = chunk(tiles, 40)
        .map(items => `<div class="roster-chunk github-wall">${items.join('')}</div>`)
        .join('');
    return `<div class="parade">${cityArt(true)}<div class="wrap">
    ${cap('All Contributors', `Thank you to all ${ids.length} contributors who made Apache Doris better this year.`, `<div class="pins">${badge('contributor', 'Contributor')}</div>`, 'Select any contributor to open their personalized thank-you card.')}
    </div></div><div class="wrap">
    <div class="wall-toolbar crew-rail">${searchField('git-query', 'Find your GitHub ID')}${crewMarkup('lookout', base + 'assets/')}<span id="matches" aria-live="polite">${ids.length} contributors</span><div class="wall-progress" aria-hidden="true"></div></div>
    <div class="roster-chunks contributors-chunks">${groups}</div>
    <div id="empty" hidden>No matching GitHub ID. <button class="text-link">Show all contributors</button></div>

    </div>`;
}
function renderPartners(base) {
    const marks = partners
        .map(
            p => `<li>
      <a class="partner-mark" href="${escape(p.site)}" target="_blank" rel="noopener" aria-label="${escape(p.name)}">
        <img src="${escape(base + p.img)}" alt="${escape(p.name)}" loading="lazy">
        ${p.showName ? `<span>${escape(p.name)}</span>` : ''}
      </a>
    </li>`,
        )
        .join('');
    return `${crewMarkup('hanging', base + 'assets/')}
      <div class="wrap partner-lead">
        <h2>Community &amp; Ecosystem Partners</h2>
        <p>Thank you for bringing developers together, sharing what you’ve built and helping more people discover Apache Doris.</p>
      </div>
      <div class="partner-band"><div class="wrap">
        <ul class="logos">${marks}</ul>
      </div></div>`;
}
function renderClosing(base) {
    const siteBase = base.slice(0, -route.length);
    return `<div class="wrap">${crewMarkup('closing', base + 'assets/')}<h2>The Apache Doris community thanks you all!</h2>
       <p>We look forward to what you’ll build and share in 2027.</p>
       <div class="next-year">
         ${ext(siteBase + routes.recap, 'Explore the 2026 recap')}
         ${ext(siteBase + routes.article, 'Read the full year in review')}
         ${ext(crewURL, 'Meet D-Crew')}
         ${ext(badgeURL, 'Explore community badges')}
         ${ext('https://doris.apache.org/community/how-to-contribute/how-to-share-blogs/', 'Share your story')}
       </div></div>
       <div class="floating-nav">
         <a class="skip-wall" href="#contributors" hidden><span class="skip-wall-label">Contributors</span> ${icon('down', 16)}</a>
         <button class="jump" aria-label="Back to top">${icon('up', 20)}</button>
       </div>`;
}
module.exports = function renderPage(base = '/' + route) {
    return `<main id="top">
            <section id="hero" class="annual-hero">${renderHero(base)}</section>
            <section id="awards" class="chapter">${renderAwards(base)}</section>
            <section id="members" class="chapter">${renderMembers(base)}</section>
            <section id="voices" class="chapter">${renderVoices(base)}</section>
            <section id="contributors" class="chapter">${renderContributors(base)}</section>
            <section id="partners" class="chapter">${renderPartners(base)}</section>
            <section class="closing">${renderClosing(base)}</section>
        </main>
        <dialog id="finder" aria-labelledby="finder-title"></dialog>
        <dialog id="honor" aria-labelledby="person-name"></dialog>
`;
};
