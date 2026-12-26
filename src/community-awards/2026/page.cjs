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
    searchField,
    badgeURL,
    crewURL,
    cityArt,
    crewMarkup,
} = require('./markup.cjs');
const partners = [
    {
        name: '117AI Community',
        site: 'https://117aiclub.com/',
        img: 'assets/partners/117ai.png',
        showName: true,
    },
    {
        name: 'Agent Developer Group (ADG)',
        site: 'https://developer.volcengine.com/articles/7618107587566305286',
        img: 'assets/partners/adg.png',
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
        img: 'assets/partners/apache-linkis.png',
    },
    {
        name: 'Apache Paimon',
        site: 'https://paimon.apache.org',
        img: 'assets/partners/apache-paimon.png',
    },
    {
        name: 'Apache Pulsar',
        site: 'https://pulsar.apache.org/',
        img: 'assets/partners/apache-pulsar.svg',
    },
    {
        name: 'Apache StreamPark',
        site: 'https://streampark.apache.org/',
        img: 'assets/partners/apache-streampark.png',
    },
    {
        name: 'AutoMQ',
        site: 'https://www.automq.com',
        img: 'assets/partners/automq.svg',
    },
    {
        name: 'Baikaishui AI Community',
        site: 'https://www.selectdb.com/resources/events/apache-doris-meetup-20261219',
        img: 'assets/partners/baikaishui.png',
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
        img: 'assets/partners/csdn.png',
    },
    {
        name: 'Datablau',
        site: 'https://www.datablau.cn/',
        img: 'assets/partners/datablau.png',
    },
    {
        name: 'DataFun',
        site: 'https://www.datafuntalk.com/',
        img: 'assets/partners/datafun.png',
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
        name: 'DigitForce',
        site: 'https://digitforce.com/en/',
        img: 'assets/partners/digitforce.svg',
    },
    {
        name: 'Dinky',
        site: 'https://dinky.org.cn/',
        img: 'assets/partners/dinky.png',
    },
    {
        name: 'Disheng Big Data',
        site: 'https://www.dsbigdata.com/',
        img: 'assets/partners/disheng.png',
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
        img: 'assets/partners/ninedata.png',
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
        img: 'assets/partners/powerdata.png',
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
        img: 'assets/partners/whaleops.png',
    },
].sort((a, b) => compareNames(a.name, b.name));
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
        <button class="trophy-cta" data-find>${icon('glass', 20)} Find my name</button>
        <nav id="chapters" aria-label="On this page">
            <a href="#awards">Awards</a>
            <a href="#members">New members</a>
            <a href="#voices">Advocates</a>
            <a href="#contributors">Contributors</a>
            <a href="#partners">Partners</a>
        </nav>
      </div>
      <div class="trophy-stage" aria-hidden="true">
        <div class="trophy-shadow"></div>
        <div class="trophy-depth">
          <picture>
            <source media="(max-width: 760px)" srcset="assets/trophy-small.webp">
            <img src="assets/trophy.webp" width="1254" height="1254" alt="" fetchpriority="high">
          </picture>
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
                `<span class="portrait">${photo(p)}<span class="glint">${icon('star', 18)}</span></span><strong>${escape(p.name)}</strong>${p.org ? `<span class="organization">${escape(p.org)}</span>` : ''}`,
            ),
        )
        .join('');
    return `<div class="wrap">
    ${cap('Community Impact Awards', `We honor ${awards.length} people who brought Doris to new communities, improved the engine and shared lessons from production.`, badge('community-champion-2026', 'Community Champion 2026'))}
    <div id="full-winners" class="winners">${winners}</div>
    <div class="passage"><div class="perch"></div></div></div>`;
}
function renderMembers() {
    const committers = members.filter(m => m.role === 'Committer').length;
    const pmcCount = members.length - committers;
    const pmcLabel = pmcCount === 1 ? 'PMC member' : 'PMC members';
    const newPMC = pmcCount === 1 ? 'new PMC member' : `${pmcCount} new PMC members`;
    const welcome = `Welcome to our ${newPMC} and ${committers} new committers. Thank you for helping guide Apache Doris.`;
    const tiles = members
        .map((_, i) => {
            const index = firstMember + i;
            const p = people[index];
            return personButton(
                index,
                'member',
                `<span class="mini">${photo(p)}</span><span class="member-copy">
        <span class="member-login"><strong>${escape(p.name)}</strong>${p.role === 'PMC Member' ? '<em>PMC Member</em>' : ''}</span>
        <span class="apache-id">Apache ID <b>${escape(p.id)}</b></span>
        <small>${escape(p.area)}</small></span>`,
            );
        })
        .join('');
    return `<div class="wrap">
    ${cap(`New ${pmcLabel} & committers`, welcome, `<div class="pins">${badge('pmc-member', 'PMC Member')}${badge('committer', 'Committer')}</div>`)}
    <div class="members-grid">${tiles}</div>
    <div class="passage"><div class="perch"></div></div></div>`;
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
        ${p.showName ? `<span>${escape(p.name)}</span>` : ''}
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
    return `<a class="skip" href="#awards">Skip to awards</a>
        <main id="top">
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
`;
};
