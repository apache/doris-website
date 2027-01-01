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
const roster = require('./roster.json');
const { github } = roster;
const compareNames = new Intl.Collator('en', { sensitivity: 'base' }).compare;
const byName = (a, b) => compareNames(a.name, b.name);
const awards = [...roster.awards].sort(byName);
const members = [...roster.members].sort((a, b) => compareNames(a.login, b.login));
const voices = [...roster.voices].sort(byName);
const ids = Object.keys(github).sort(compareNames);
const people = [
    ...awards.map(p => ({
        ...p,
        title: 'Community Impact Award',
        badge: 'community-champion-2026',
        badgeLabel: 'Community Champion 2026',
    })),
    ...members.map(m => ({
        ...m,
        name: '@' + m.login,
        avatar: github[m.login] ?? m.avatar,
        title: m.role === 'Committer' ? 'New Committer' : 'New PMC Member',
        badge: m.role === 'Committer' ? 'committer' : 'pmc-member',
        badgeLabel: m.role,
        org: 'Apache ID · ' + m.id,
        story: 'Thank you for your work on ' + m.area.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) + '.',
    })),
    ...voices.map(p => ({
        ...p,
        title: 'Community Advocate',
        story: p.story || 'Thank you for sharing what you learned with the Apache Doris community.',
        advocate: true,
        badge: 'active-contributor-2026',
        badgeLabel: 'Active Contributor 2026',
    })),
    ...ids.map(id => ({
        id,
        name: '@' + id,
        avatar: github[id],
        title: 'Contributor',
        badge: 'contributor',
        badgeLabel: 'Contributor',
        git: true,
        story: 'Your work is part of Apache Doris. Thank you for contributing in 2026.',
    })),
];
const firstMember = awards.length,
    firstVoice = firstMember + members.length,
    firstGit = firstVoice + voices.length;
const socialLabels = {
    'community-champion-2026': 'impact',
    'pmc-member': 'pmc',
    committer: 'committer',
    'active-contributor-2026': 'advocate',
    contributor: 'contributor',
};
function shareKey(p) {
    const handle = p.login || p.id || p.name;
    const slug = handle
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return socialLabels[p.badge] + '/' + slug;
}

// The browser and the preview renderer share one stable source tile per person.
function portrait(p) {
    const slot = p.avatar ?? p.portrait;
    if (slot == null) return null;
    const type = p.avatar == null ? 'portrait' : 'github';
    return {
        src: `assets/${type}-${Math.floor(slot / 64)}.jpg`,
        url: `assets/${type}-${slot}.webp`,
        x: slot % 8,
        y: Math.floor((slot % 64) / 8),
    };
}
const badgePath = id => `/images/community-badges/badge-${id}.png`;
const cardAssets = {
    logo: '/images/brand-assets/doris-logo-horizontal-mark.svg',
    crew: '/images/next/home-page/doris-mascot.png',
};
module.exports = {
    compareNames,
    people,
    awards,
    members,
    voices,
    ids,
    firstMember,
    firstVoice,
    firstGit,
    shareKey,
    portrait,
    badgePath,
    cardAssets,
};
