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
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { load } = require('cheerio');
const { loadImage } = require('@napi-rs/canvas');
const plugin = require('../../../config/community-awards.cjs');
const { people, shareKey, portrait, members, ids, firstGit, firstMember } = require('./people.cjs');
const { emitArtwork, route } = require('./build.cjs');
const root = path.resolve(__dirname, '../../..');

test('compressed Awards CSS has no leading BOM before bundling', async () => {
    const { loadSiteConfig } = require('@docusaurus/core/lib/server/config.js');
    const { siteConfig } = await loadSiteConfig({ siteDir: root });
    const sassPlugin = siteConfig.plugins.find(plugin => Array.isArray(plugin) && plugin[0] === 'docusaurus-plugin-sass');
    const { css } = require('sass').compile(path.join(__dirname, 'awards.scss'), {
        style: 'compressed',
        ...sassPlugin?.[1].sassOptions,
    });
    assert.equal(css.startsWith('\uFEFF'), false);
});

test('only the default locale emits the English campaign', () => {
    const context = {
        siteDir: root,
        siteConfig: { url: 'https://doris.apache.org', baseUrl: '/' },
        i18n: { defaultLocale: 'en', currentLocale: 'zh-CN' },
    };
    assert.equal(plugin(context).postBuild, undefined);
    context.i18n.currentLocale = 'en';
    const routes = [];
    plugin(context).contentLoaded({ actions: { addRoute: route => routes.push(route) } });
    assert.equal(routes[0].path, '/community/awards/2026/');
    assert.equal(routes[0].component, '@site/src/community-awards/2026/CommunityAwards.tsx');
});

test('all recognitions have unique, role-specific links and the expected badges', () => {
    const keys = people.map(shareKey);
    assert.equal(new Set(keys).size, people.length);
    const counts = {};
    for (const person of people) {
        const key = shareKey(person);
        assert.match(key, /^[a-z]+\/[a-z0-9_-]+$/);
        counts[person.badge] = (counts[person.badge] ?? 0) + 1;
    }
    assert.deepEqual(counts, {
        'community-champion-2026': 25,
        'pmc-member': 1,
        committer: 20,
        'active-contributor-2026': 104,
        contributor: 272,
    });
    assert.equal(shareKey(people.find(p => p.git && p.id === 'morningman')), 'contributor/morningman');
    assert.equal(new Set(ids.map(s => s.toLowerCase())).size, ids.length);
    assert.equal(new Set(members.map(m => m.id)).size, members.length);
    members.forEach(({ login, id, avatar }, i) => {
        const member = people[firstMember + i];
        assert.equal(member.name, '@' + login);
        assert.equal(member.id, id);
        const contributor = ids.indexOf(login);
        if (contributor >= 0) {
            assert.deepEqual(portrait(member), portrait(people[firstGit + contributor]));
        } else {
            assert.ok(Number.isInteger(avatar), login);
            assert.equal(member.avatar, avatar);
        }
    });
});

test('the year in review links to every contributor in the same order as the awards directory', () => {
    const article = fs.readFileSync(path.join(root, 'blog/apache-doris-2026-year-in-review.md'), 'utf8');
    const heading = `### Thank You to All ${ids.length} Contributors`;
    assert.ok(article.includes(heading));
    const section = article.slice(article.indexOf(heading));
    const profiles = Array.from(section.matchAll(/\[([\w-]+)\]\(https:\/\/github\.com\/\1\)/g), match => match[1]);
    assert.deepEqual(profiles, ids);
});

test('all five lists are alphabetical by displayed name and open the matching recognition', () => {
    const $ = load(require('./page.cjs')());
    const compare = new Intl.Collator('en', { sensitivity: 'base' }).compare;
    for (const selector of ['.winner', '.member', '.voice', '.contributor', '.partner-mark']) {
        const names = $(selector)
            .toArray()
            .map(el => {
                if (selector === '.partner-mark') return $(el).attr('aria-label');
                const name = $(el).find('strong').first().text().replace(/^@/, '');
                const person = people[Number($(el).attr('data-person'))];
                assert.equal(name, person.name.replace(/^@/, ''));
                return name;
            });
        assert.deepEqual(names, [...names].sort(compare), selector);
    }
});

test('the two annual covers rotate in screen space and return to their own resting tilts', () => {
    const { createRotation } = require('../../components/community-2026/rotation.cjs');
    for (const initial of [require('./trophy-light.cjs').initial, { yaw: -0.53, pitch: 0.32 }]) {
        const view = createRotation(initial);
        const start = view.matrix().slice();
        view.advance(0.2, 0.15);
        assert.ok(view.matrix()[6] > start[6], 'the front moves right');
        assert.ok(view.matrix()[7] < start[7], 'the front moves down');
        view.advance(0, 0, 0, 1);
        assert.deepEqual(view.matrix().slice(3, 6), start.slice(3, 6));
        view.reset();
        assert.deepEqual(view.matrix(), start);
        for (let i = 0; i < 360; i++) view.advance(0, 0, Math.PI / 180, 0.14);
        assert.ok(view.matrix().every((v, i) => Math.abs(v - start[i]) < 1e-6));
    }
});

test('the trophy turns in three dimensions and fits the canvas at steep angles', () => {
    const { createRotation } = require('../../components/community-2026/rotation.cjs');
    const { createTrophy } = require('./trophy-model.cjs');
    const { initial, lights } = require('./trophy-light.cjs');
    const { rasterizer } = require('./trophy-raster.cjs');
    const model = createTrophy();
    assert.ok(model.vertices.every(Number.isFinite));
    assert.ok(model.vertices.length / 8 <= 65536);
    const width = 160;
    const draw = rasterizer(model, lights(), width);
    function render(yaw, pitch, bank = initial.bank) {
        const pixels = draw(createRotation({ yaw, pitch, bank }).matrix());
        const mask = pixels.filter((_, i) => i % 4 === 3);
        assert.ok(mask.some(Boolean));
        for (let i = 0; i < width; i++) {
            assert.equal(mask[i] + mask[mask.length - i - 1] + mask[i * width] + mask[(i + 1) * width - 1], 0);
        }
        return mask;
    }
    const front = render(initial.yaw, initial.pitch);
    const side = render(Math.PI / 2, initial.pitch);
    assert.ok(front.filter(Boolean).length > side.filter(Boolean).length);
    render(Math.PI / 2, 0.93);
    render(-Math.PI / 2, -0.93);
    render(0, 0, Math.PI / 9);
    render(0, 0, Math.PI / 4);
    render(Math.PI / 2, Math.PI);
});

test('portrait positions resolve to complete, non-overlapping image tiles', async () => {
    const sheets = new Map();
    const entries = new Map();
    for (const person of people) {
        const p = portrait(person);
        assert.ok(p, 'Missing portrait for ' + person.name);
        if (!sheets.has(p.src)) {
            const sheet = await loadImage(path.join(__dirname, p.src));
            assert.equal(sheet.width, sheet.height);
            assert.equal(sheet.width % 8, 0);
            sheets.set(p.src, sheet);
        }
        const tile = JSON.stringify(p);
        const name = person.login || person.id || person.name;
        if (entries.has(tile)) assert.equal(entries.get(tile), name);
        entries.set(tile, name);
    }
    assert.equal(entries.size, 390);
});

test('portraits, company marks, crew and partners resolve with or without the trailing slash', () => {
    const base = '/preview/' + route;
    const $ = load(require('./page.cjs')(base));
    const { photo, photoURL } = require('./markup.cjs');
    const person = people.find(p => p.name === 'Alvaro Tuso');
    const expected = base + 'assets/portrait-0.webp';
    assert.equal(photoURL(person, base), expected);
    assert.equal(load(photo(person, base))('img').attr('src'), expected);
    for (const img of $('img.photo, .company-mark img, .crew img, .partner-mark img').toArray()) {
        const src = $(img).attr('src');
        for (const path of [base, base.slice(0, -1)]) {
            const url = new URL(src, 'https://example.org' + path + '#awards');
            assert.ok(url.pathname.startsWith(base + 'assets/'), url.pathname);
        }
    }
});

test('the awards link to the interactive recap and its full blog post under the site base', () => {
    const $ = load(require('./page.cjs')('/preview/' + route));
    const links = $('.closing a').map((_, el) => $(el).attr('href')).get();
    assert.ok(links.includes('/preview/community/recap/2026/'));
    assert.ok(links.includes('/preview/blog/apache-doris-2026-year-in-review/'));
});

test('the initial HTML contains the complete roster, individual partners and only public member IDs', async () => {
    const assets = new Map();
    await emitArtwork((file, data) => assets.set(file, data));
    const base = '/' + route;
    const $ = load(require('./page.cjs')(base));
    assert.equal($('.mast').length, 0);
    assert.equal($('#hero [data-find]').length, 1);
    const sections = $('#hero #chapters a')
        .map((_, el) => $(el).attr('href'))
        .get();
    assert.deepEqual(sections, ['#awards', '#members', '#voices', '#contributors', '#partners']);
    for (const anchor of sections) assert.equal($(anchor).length, 1);
    assert.equal($('#awards .winner').length, 25);
    assert.equal($('#awards .winner .organization').length, 24);
    assert.equal($('#awards .winner .photo').length, 25);
    assert.equal($('.company-mark img').length, 23);
    assert.deepEqual(
        $('#awards .winner:has(.glint) strong').map((_, el) => $(el).text()).get(),
        ['Arpit Jain', 'Nishant Saharan'],
    );
    for (const el of $('#awards .winner').toArray()) {
        const person = people[Number($(el).attr('data-person'))];
        const mark = $(el).find('.portrait .company-mark img');
        assert.equal(mark.length + $(el).find('.portrait .glint').length, 1);
        if (!person.companyLogo) continue;
        const src = 'assets/companies/' + person.companyLogo + '.webp';
        assert.ok($(el).attr('aria-label').includes(person.org));
        assert.equal(mark.attr('src'), base + src);
        assert.equal(mark.attr('alt'), '');
        const image = await loadImage(assets.get(src));
        assert.ok(image.width > 0 && image.height > 0 && Math.max(image.width, image.height) <= 96);
    }
    assert.equal($('#members .member').length, members.length);
    assert.match($('#members .intro').text(), /new PMC member and 20 new committers/);
    assert.equal($('#voices .voice').length, 104);
    assert.equal($('#contributors .contributor').length, ids.length);
    const partners = $('#partners .partner-mark');
    assert.equal(partners.length, 60);
    for (const attr of ['aria-label', 'href']) {
        assert.equal(new Set(partners.map((_, el) => $(el).attr(attr)).get()).size, partners.length);
    }
    for (const el of partners.toArray()) {
        assert.equal($(el).find('img').attr('alt'), $(el).attr('aria-label'));
        assert.match($(el).attr('href'), /^https:\/\//);
        const caption = $(el).find('span');
        if (caption.length) assert.equal(caption.text(), $(el).attr('aria-label'));
    }
    assert.deepEqual($('#members .apache-id b').map((_, el) => $(el).text()).get(), members.map(m => m.id));
    assert.doesNotMatch($('#members').text(), /Calvin Kirs/);
    assert.equal($('main [data-person]').length, people.length);
    assert.doesNotMatch($.html(), /localhost|127\.0\.0\.1|undefined|data:image\/.*;base64/);
    for (const element of $('img,script[src],link[rel=stylesheet]').toArray()) {
        const src = $(element).attr('src') || $(element).attr('href');
        assert.ok(src.startsWith('/'), src);
        assert.ok(src.startsWith(base) ? assets.has(src.slice(base.length)) : fs.existsSync(path.join(root, 'static', src)), src);
    }
    assert.equal($('#hero button.trophy-depth canvas').length, 1);
    assert.equal($('#hero .trophy-stage img').length, 0);
    assert.equal($('#hero .trophy-depth').attr('aria-describedby'), 'trophy-help');
    assert.equal((await loadImage(assets.get('assets/trophy.webp'))).width, 840);
    const slots = $('.crew[data-crew]').map((_, el) => $(el).attr('data-crew')).get();
    assert.deepEqual(slots, ['year', 'skyline', 'first', 'second', 'third', 'lookout', 'hanging', 'closing']);
    const avatars = new Set();
    for (const element of $('main [data-person]').toArray()) {
        const tile = portrait(people[Number($(element).attr('data-person'))]);
        const face = $(element).find('img.photo');
        assert.equal(face.attr('loading'), 'lazy');
        assert.equal(face.attr('decoding'), 'async');
        assert.equal(face.attr('src'), base + tile.url);
        assert.ok(!assets.has(tile.src), 'Only individual portraits should ship to browsers');
        avatars.add(tile.url);
    }
    assert.equal(avatars.size, 390);
    for (const [url, size] of [['assets/github-0.webp', 160], ['assets/portrait-111.webp', 272]]) {
        const image = await loadImage(assets.get(url));
        assert.equal(image.width, size);
        assert.equal(image.height, size);
    }
});
