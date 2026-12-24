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
import { $, $$, gentle, normalize } from './dom';
import { shareMarkup, prepareSharing } from './share';
import {
    people,
    awards,
    voices,
    ids,
    firstMember,
    firstVoice,
    firstGit,
    portrait,
    cardAssets,
    badgePath,
    shareKey,
} from './people.cjs';
import { escape, icon, ext, photo, personButton, searchField } from './markup.cjs';
import { drawCard } from './card.cjs';
import { initCrew } from './crew';
import { initScenery } from './city';
import { initFestival } from './motion';
const xButton = `<button class="x-btn" aria-label="Close">${icon('close', 21)}</button>`;
function searchNames() {
    const finder = $('#finder');
    finder.innerHTML = `<div class="modal-top"><h2 id="finder-title">Find your name</h2>${xButton}</div>
        ${searchField('all-query', 'Name, GitHub ID or Apache ID')}
        <div class="results-heading" aria-live="polite"></div><div class="results"></div>`;
    const input = $('#all-query');
    const index = people.map((p, i) => ({
        p,
        i,
        fields: [p.id, p.login, p.name, p.original, p.org].filter(Boolean).map(normalize),
    }));
    const search = () => {
        const term = normalize(input.value);
        const hits = index.filter(({ fields }) => fields.some(s => s.includes(term)));
        const priority = ({ fields, p }) =>
            fields.includes(term) ? (p.login ? 0 : 1) : fields.some(x => x.startsWith(term)) ? 2 : 3;
        if (term) hits.sort((a, b) => priority(a) - priority(b));
        $('.results-heading').textContent = term ? hits.length + ' match' + (hits.length === 1 ? '' : 'es') : '';
        const results = $('.results');
        results.innerHTML = hits.length
            ? hits
                  .map(({ p, i }) =>
                      personButton(
                          i,
                          'hit',
                          `<span class="mini">${photo(p)}</span><span><strong>${escape(p.name)}</strong><small>${p.title}${p.org ? ' · ' + escape(p.org) : ''}</small></span>${icon('right')}`,
                      ),
                  )
                  .join('')
            : '<p>Try a shorter name or check your GitHub spelling.</p>';
        results.scrollTop = 0;
    };
    input.oninput = search;
    input.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            $('.hit')?.click();
        }
    };
    search();
    finder.showModal();
    input.focus();
}
function celebrate() {
    if (gentle.matches) return;
    const bits = $('.foil');
    bits.replaceChildren();
    for (let i = 0; i < 43; i++) {
        const b = document.createElement('span');
        b.style.cssText = `background:${['#ffd23f', '#ffe8a6', '#43d69e', '#36bedb', '#fff6dc'][i % 5]};left:${i % 2 ? 1 : 99}%;top:63%`;
        bits.append(b);
        const far = (i % 2 ? 1 : -1) * (12 + Math.random() * 78),
            high = 5 + Math.random() * 35;
        b.animate(
            [
                { transform: 'rotate(0deg)', opacity: 0 },
                { opacity: 1, offset: 0.13 },
                {
                    left: (i % 2 ? 1 : 99) + far * 0.7 + '%',
                    top: high + '%',
                    transform: 'rotate(320deg)',
                    opacity: 1,
                    offset: 0.45,
                },
                { left: (i % 2 ? 1 : 99) + far + '%', top: '92%', transform: 'rotate(710deg)', opacity: 0 },
            ],
            {
                duration: 1300 + Math.random() * 550,
                delay: Math.random() * 280,
                easing: 'cubic-bezier(.14,.58,.56,.99)',
            },
        ).onfinish = () => b.remove();
    }
}
function openPerson(i) {
    const honor = $('#honor'),
        finder = $('#finder');
    const p = people[i];
    const extraRole = p.advocate ? awards.findIndex(a => a.name === p.name) : -1;
    const next = i < firstMember || (i >= firstVoice && i < firstGit);
    const kind = p.git ? 'GitHub contributor' : p.title;
    if (finder.open) {
        finder.close();
        $('.results').replaceChildren();
    }
    const identity =
        p.git || p.login
            ? `<a href="https://github.com/${encodeURIComponent(p.login || p.id)}" target="_blank" rel="noopener noreferrer" title="View on GitHub">${escape(p.name)}</a>`
            : escape(p.name);
    honor.innerHTML = `<div class="modal-top">
      <span>${kind}</span>
      <div class="honor-controls">
       ${next ? `<button class="next">Next ${icon('right', 17)}</button>` : ''}
       <button class="cheer" aria-label="Celebrate again" title="Celebrate again">${icon('star', 18)}</button>
       ${xButton}
      </div></div>
      <div class="memento">
       <canvas id="card" width="1440" height="960" role="img" aria-label="2026 Apache Doris ${p.title} · ${escape(p.name)}${p.badge ? ' · ' + p.badgeLabel + ' badge' : ''}${p.login ? ' · Apache ID ' + escape(p.id) : ''}"></canvas>
       <div class="foil" aria-hidden="true"></div>
      </div>
      <div class="caption" aria-live="polite">
        <h2 id="person-name">${p.git ? 'Thank you, ' : ''}${identity}${p.git ? '!' : ''}</h2>
        ${p.org ? `<span>${escape(p.org)}</span>` : ''}
        <div class="tribute"><span aria-hidden="true">${icon('star', 15)}</span><p>${escape(p.story)}</p><span aria-hidden="true">${icon('star', 15)}</span></div>
        ${extraRole < 0 ? '' : `<button class="text-link" data-person="${extraRole}">View Community Impact Award ${icon('right')}</button>`}
      </div>
      ${shareMarkup(p)}`;
    if (!honor.open) honor.showModal();
    $('.x-btn', honor).focus({ preventScroll: true });
    honor.scrollTop = 0;
    const save = $('#save'),
        canvas = $('#card');
    const ready = prepareSharing(p, canvas);
    makeCard(canvas, p)
        .then(() => {
            if (!canvas.isConnected) return;
            celebrate();
            return ready();
        })
        .catch(() => {
            save.textContent = 'Card unavailable';
            if (!canvas.isConnected) return;
            canvas.hidden = true;
        });
    $('.cheer').onclick = () => {
        if (gentle.matches) {
            $('.cheer').innerHTML = icon('star', 26);
            $('.modal-top span', honor).textContent = 'Thank you, ' + p.name + '!';
            return;
        }
        celebrate();
        if (!gentle.matches) canvas.animate([{ scale: '.975' }, { scale: '1' }], { duration: 420, easing: 'ease-out' });
        $('.cheer').title = 'Thank you, ' + p.name + '!';
    };
    if (next)
        $('.next').onclick = () => {
            const index = i < firstMember ? (i + 1) % firstMember : firstVoice + ((i + 1 - firstVoice) % voices.length);
            openPerson(index);
            $('.next').focus({ preventScroll: true });
        };
}

async function makeCard(canvas, p) {
    const image = async src => {
        if (!src) return;
        const img = new Image();
        img.src = src;
        await img.decode();
        return img;
    };
    const [face, crew, logo, emblem] = await Promise.all([
        image(portrait(p)?.src),
        image(cardAssets.crew),
        image(cardAssets.logo),
        image(badgePath(p.badge)),
        document.fonts.load('700 84px Inter'),
        document.fonts.load('600 36px "JetBrains Mono"'),
    ]);
    drawCard(canvas, p, { face, crew, logo, emblem });
}
function initDirectory() {
    const query = $('#git-query'),
        tiles = $$('.contributor');
    query.oninput = () => {
        let total = 0;
        const term = normalize(query.value);
        ids.forEach((id, i) => {
            tiles[i].classList.toggle('match', normalize(id) === term);
            tiles[i].hidden = !normalize(id).includes(term);
            if (!tiles[i].hidden) total++;
        });
        $('#matches').textContent = total + ' contributor' + (total === 1 ? '' : 's');
        $('#empty').hidden = !!total;
        if ($('.wall-toolbar').getBoundingClientRect().top <= $('.wall-toolbar').offsetHeight)
            $('.wall-toolbar').scrollIntoView({ behavior: 'instant' });
    };
    query.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) {
            e.preventDefault();
            $('.contributor:not([hidden])')?.click();
        }
    };
    $('#empty button').onclick = () => {
        query.value = '';
        query.oninput();
        query.focus();
    };
}

function bindControls(root, signal) {
    const jump = $('.jump');
    jump.onclick = () => window.scrollTo(0, 0);
    const update = () => jump.classList.toggle('visible', scrollY > innerHeight);
    update();
    window.addEventListener('scroll', update, { passive: true, signal });
    root.addEventListener(
        'click',
        e => {
            if (e.target.closest('[data-find]')) searchNames();
            const tile = e.target.closest('[data-person]');
            if (tile) openPerson(+tile.dataset.person);
            if (e.target.closest('.x-btn')) e.target.closest('dialog').close();
            if (e.target.matches('dialog')) {
                const r = e.target.getBoundingClientRect();
                if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
                    e.target.close();
            }
        },
        { signal },
    );
    document.addEventListener(
        'keydown',
        e => {
            if (
                e.key === '/' &&
                !e.defaultPrevented &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey &&
                !document.querySelector('dialog[open]') &&
                !e.target.closest('input,textarea,[contenteditable]')
            ) {
                e.preventDefault();
                searchNames();
            }
        },
        { signal },
    );
}
// Resolve shared links by role and stable handle. A person can hold several badges.
function locateRecognition() {
    const legacy = /^#github\/([A-Za-z0-9_-]+)$/.exec(location.hash);
    const direct = /^#recognition\/([a-z]+\/[a-z0-9_-]+)$/.exec(location.hash);
    if (!legacy && !direct) return;
    const index = people.findIndex(p =>
        legacy ? p.git && normalize(p.id) === normalize(legacy[1]) : shareKey(p) === direct[1],
    );
    if (index < 0) return;
    const tile = $('main [data-person="' + index + '"]');
    const section = tile.closest('.chapter');
    if (people[index].git && tile.hidden) {
        const q = $('#git-query');
        q.value = '';
        q.oninput();
    }
    tile.classList.add('spotlight');
    tile.scrollIntoView({ block: 'center', behavior: 'instant' });
    tile.focus({ preventScroll: true });
    openPerson(index);
    const hash = location.hash;
    $('#honor').addEventListener(
        'close',
        () => {
            if (location.hash === hash) history.replaceState(history.state, '', '#' + section.id);
            setTimeout(() => tile.classList.remove('spotlight'), 4200);
        },
        { once: true },
    );
}

export function mount(root) {
    const controller = new AbortController();
    const { signal } = controller;
    initDirectory();
    bindControls(root, signal);
    initScenery(signal);
    initCrew(root, signal);
    initFestival(signal);
    window.addEventListener('hashchange', locateRecognition, { signal });
    document.fonts.ready.then(() =>
        requestAnimationFrame(() => {
            if (!signal.aborted) locateRecognition();
        }),
    );
    return () => controller.abort();
}
