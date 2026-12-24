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
const badgeURL = 'https://doris.apache.org/community/how-to-contribute/community-badges/';
const crewURL = 'https://doris.apache.org/blog/meet-d-crew-apache-doris-mascot-family/';
// Roster text is shared by prerendered markup and the interactive directory.
const escape = value =>
    String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
const paths = {
    close: 'M5 5l14 14M5 19 19 5',
    right: 'M3 12h17m-7-7 7 7-7 7',
    left: 'M21 12H4m7-7-7 7 7 7',
    up: 'M12 21V3m-7 7 7-7 7 7',
    out: 'M5 19 19 5M6 5h13v13',
    down: 'M5 9l7 7 7-7',
    save: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    glass: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6',
    star: 'M12 1q.75 10.25 11 11-10.25.75-11 11Q11.25 12.75 1 12 11.25 11.25 12 1Z',
};
const icon = (name, size = 19) =>
    `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name === 'star' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
const ext = (href, title) =>
    `<a target="_blank" rel="noopener" href="${escape(href)}">${escape(title)} ${icon('out', 16)}</a>`;
const { portrait, people } = require('./people.cjs');
const { initials } = require('./card.cjs');
function photo(p) {
    const pos = portrait(p);
    if (!pos) return `<span class="initials">${escape(initials(p.name))}</span>`;
    return `<span class="photo" aria-hidden="true" style="background-image:url('${pos.src}');background-position:${(pos.x / 7) * 100}% ${(pos.y / 7) * 100}%"></span>`;
}
const searchField = (id, label) =>
    `<label class="inputbox">${icon('glass', 20)}<input id="${id}" type="search" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="${label}" aria-label="${label}"></label>`;
const personButton = (i, cl, html) =>
    `<button class="${cl}" data-person="${i}" aria-label="Celebrate ${escape(people[i].name)}, ${people[i].title}">${html}</button>`;
const friends = ['Pip', 'Dori', 'Flux'];

function actor(index, prop) {
    return `<button type="button" class="traveler" data-friend="${index}" data-prop="${prop ? 1 : 0}" aria-label="${friends[index]}">
        <span class="pose"><img src="assets/crew-${index + (prop ? 3 : 0)}.webp" alt=""><canvas width="280" height="${index === 1 ? 560 : 280}" aria-hidden="true"></canvas></span></button>`;
}
function crewMarkup(props = false) {
    return `<span class="crew">${friends.map((_, i) => actor(i, props)).join('')}</span>`;
}

function cityArt(short = false) {
    return `<div class="city${short ? ' reprise' : ''}" aria-hidden="true">
        <div class="sunset"></div>
        <div class="night"><canvas data-art="bursts"></canvas></div>
        <div class="far"><canvas data-art="far"></canvas></div>
        <div class="middle"><canvas data-art="middle"></canvas></div>
        <div class="near"><canvas data-art="near"></canvas></div>
        <div class="silk"><canvas data-art="silk"></canvas></div>
        <div class="sparkles"></div>
    </div>`;
}
module.exports = {
    escape,
    icon,
    ext,
    photo,
    personButton,
    searchField,
    badgeURL,
    crewURL,
    cityArt,
    actor,
    crewMarkup,
    friends,
};
