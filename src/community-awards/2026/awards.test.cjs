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
        contributor: 263,
    });
    assert.equal(shareKey(people.find(p => p.git && p.id === 'morningman')), 'contributor/morningman');
    assert.equal(new Set(ids.map(s => s.toLowerCase())).size, 263);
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
    assert.equal(entries.size, 381);
});

test('the initial HTML contains the complete roster, individual partners and only public member IDs', async () => {
    const assets = new Map();
    await emitArtwork((file, data) => assets.set(file, data));
    const $ = load(require('./page.cjs')());
    assert.equal($('.mast').length, 0);
    assert.equal($('#hero [data-find]').length, 1);
    const sections = $('#hero #chapters a')
        .map((_, el) => $(el).attr('href'))
        .get();
    assert.deepEqual(sections, ['#awards', '#members', '#voices', '#contributors', '#partners']);
    for (const anchor of sections) assert.equal($(anchor).length, 1);
    assert.equal($('#awards .winner').length, 25);
    assert.equal($('#awards .winner .organization').length, 23);
    assert.equal($('#awards .winner .photo').length, 25);
    assert.equal($('#members .member').length, members.length);
    assert.match($('#members .intro').text(), /new PMC member and 20 new committers/);
    assert.equal($('#voices .voice').length, 104);
    assert.equal($('#contributors .contributor').length, 263);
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
        assert.ok(src.startsWith('/') ? fs.existsSync(path.join(root, 'static', src)) : assets.has(src), src);
    }
    const smallTrophy = $('#hero picture source').attr('srcset');
    assert.equal(smallTrophy, 'assets/trophy-small.webp');
    assert.ok(assets.get(smallTrophy).length < assets.get('assets/trophy.webp').length);
    assert.equal($('#hero picture img').attr('fetchpriority'), 'high');
    const avatars = new Set();
    for (const element of $('main [data-person]').toArray()) {
        const tile = portrait(people[Number($(element).attr('data-person'))]);
        const face = $(element).find('img.photo');
        assert.equal(face.attr('loading'), 'lazy');
        assert.equal(face.attr('decoding'), 'async');
        assert.equal(face.attr('src'), tile.url);
        assert.ok(!assets.has(tile.src), 'Only individual portraits should ship to browsers');
        avatars.add(tile.url);
    }
    assert.equal(avatars.size, 381);
    for (const [url, size] of [['assets/github-0.webp', 160], ['assets/portrait-111.webp', 272]]) {
        const image = await loadImage(assets.get(url));
        assert.equal(image.width, size);
        assert.equal(image.height, size);
    }
});
