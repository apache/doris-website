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
import { $, $$ } from '../../components/community-2026/dom';
import { lift, mountParallax } from '../../components/community-2026/parallax';

export function initFestival(signal) {
    mountParallax($('#hero'), signal, festivalEffects);
}

function festivalEffects(hero) {
    const parade = $('.parade');
    const crossing = [
        ['.night', 0.32],
        ['.sunset', 0.18],
        ['.far', 0.14],
        ['.middle', 0.08],
        ['.near', -0.046],
        ['.silk', -0.12],
        ['.intro', 0.087],
    ].map(([sel, speed]) => [$(sel, parade), speed]);
    const foil = $('.trophy-foil', hero);
    const chips = $$('.trophy-foil i');
    const badges = $$('.intro > .badge, .intro > .pins');
    const columns = $$('.winner');
    const winners = $('.winners');
    let rows = [];
    const clamp = n => Math.max(0, Math.min(n, 1));
    const progress = rect => clamp((innerHeight - rect.top) / (innerHeight + rect.height)) * 2 - 1;

    function moveHero(t) {
        foil.style.rotate = 62 * t + 'deg';
        chips.forEach((chip, i) => {
            chip.style.translate = `${t * (i % 2 ? 200 : -180)}% ${-t * (1350 + ((i * 427) % 1700))}%`;
        });
    }

    function draw(boxes) {
        if (boxes.has(parade)) {
            const box = boxes.get(parade);
            const distance = box.height * progress(box);
            for (const [node, rate] of crossing) lift(node, distance * rate);
        }
        for (const el of badges) {
            const box = boxes.get(el.parentElement);
            if (!box) continue;
            const amount = progress(box);
            el.style.translate = `0 ${amount * 28}%`;
            el.style.rotate = amount * 13 + 'deg';
        }
        const grid = boxes.get(winners);
        if (grid) {
            for (const { node, y, height, rate } of rows) {
                lift(node, rate * progress({ top: grid.top + y, height }));
            }
        }
    }
    function measure() {
        const top = columns[0]?.offsetTop;
        rows = innerWidth > 900
            ? columns.map((node, i) => ({
                  node,
                  y: node.offsetTop - top,
                  height: node.offsetHeight,
                  rate: [38, -24, 14, -40, 27][i % 5],
              }))
            : [];
        if (!rows.length) columns.forEach(el => el.style.removeProperty('translate'));
    }

    return {
        planes: [
            [$('.sparkles', hero), 0.81],
            [foil, 0.12],
        ],
        sections: [parade, winners, ...badges.map(el => el.parentElement)],
        targets: crossing.map(([el]) => el).concat(chips, badges, columns),
        resizeTargets: [winners, document.body],
        measure,
        moveHero,
        draw,
    };
}
