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
import { $, $$, compact, gentle } from './dom';

const clamp = n => Math.max(0, Math.min(n, 1));
const lift = (node, dy) => {
    node.style.translate = `0 ${dy}px`;
};

export function initFestival(signal) {
    // Touch layouts use the native CSS timeline, or ordinary scrolling on
    // older browsers. Do not create desktop observers and foil on phones.
    let desktop;
    function update() {
        desktop?.abort();
        desktop = null;
        if (compact.matches || gentle.matches) return;
        desktop = new AbortController();
        initParallax(desktop.signal);
    }
    signal.addEventListener('abort', () => desktop?.abort(), { once: true });
    compact.addEventListener('change', update, { signal });
    gentle.addEventListener('change', update, { signal });
    update();
}

function initParallax(signal) {
    const hero = $('#hero'),
        parade = $('.parade'),
        stage = $('.trophy-stage');
    const planes = [
        ['.sunset', 0.977],
        ['.night', 0.908],
        ['.sparkles', 0.81],
        ['.far', 0.56],
        ['.middle', 0.305],
        ['.near', 0.208],
        ['.silk', 0.126],
        ['.trophy-depth', 0.73],
        ['.trophy-intro', 0.53],
        ['.trophy-foil', 0.12],
    ].map(([sel, speed]) => [$(sel, hero), speed]);
    const crossing = [
        ['.night', 0.32],
        ['.sunset', 0.18],
        ['.far', 0.14],
        ['.middle', 0.08],
        ['.near', -0.046],
        ['.silk', -0.12],
        ['.intro', 0.087],
        ['.rider', -0.04],
    ].map(([sel, speed]) => [$(sel, parade), speed]);
    const depth = $('.trophy-depth'),
        intro = $('.trophy-intro'),
        foil = $('.trophy-foil'),
        rider = $('.rider', hero);
    const chips = $$('.trophy-foil i');
    const badges = $$('.intro > .badge, .intro > .pins');
    const columns = $$('.winner');
    const rails = $$('.chapter:not(#contributors)').map(section => {
        const rail = document.createElement('div');
        rail.className = 'confetti-rail';
        rail.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < (section.id === 'awards' ? 19 : 10); i++) {
            const piece = document.createElement('i');
            piece.className = 'foil-piece';
            piece.style.cssText = `${i % 2 ? 'right' : 'left'}:${1.1 + ((i * 1.432) % 3)}%;top:${3 + ((i * 19.761) % 93)}%;--angle:${i * 53 + 33}deg`;
            rail.append(piece);
        }
        section.prepend(rail);
        return rail;
    });
    const visible = new Set();
    const winners = $('.winners');
    const sections = [hero, parade, winners, ...rails, ...badges.map(el => el.parentElement)];
    let pending = 0;
    let pointerFrame = 0;
    let pointerX, pointerY;
    let navHeight = 0;
    let rows = [];
    const progress = rect => clamp((innerHeight - rect.top) / (innerHeight + rect.height)) * 2 - 1;

    function moveHero(bounds) {
        const offset = Math.min(bounds.height, Math.max(0, navHeight - bounds.top));
        const t = offset / bounds.height;
        for (const [node, speed] of planes) lift(node, offset * speed);
        depth.style.rotate = -20 * t + 'deg';
        depth.style.scale = 1 + 0.25 * t;
        foil.style.rotate = 62 * t + 'deg';
        intro.style.opacity = clamp(1 - (t - 0.42) / 0.24);
        intro.style.visibility = t >= 0.66 ? 'hidden' : 'visible';
        const sign = parseFloat(rider.style.getPropertyValue('--dock')) < 50 ? -1 : 1;
        const enter = (1 - clamp((t - 0.04) / 0.34)) ** 3;
        rider.style.translate = `${sign * 175 * enter}% ${enter * 40}%`;
        rider.style.rotate = sign * enter * 28 + 'deg';
        chips.forEach((chip, i) => {
            chip.style.translate = `${t * (i % 2 ? 200 : -180)}% ${-t * (1350 + ((i * 427) % 1700))}%`;
        });
    }

    function draw() {
        pending = 0;
        if (signal.aborted || document.hidden) return;
        // Read only untransformed containers, before writing any child transforms.
        const boxes = new Map();
        for (const node of visible) boxes.set(node, node.getBoundingClientRect());
        if (boxes.has(hero)) moveHero(boxes.get(hero));
        if (boxes.has(parade)) {
            const box = boxes.get(parade);
            const distance = box.height * progress(box);
            for (const [node, rate] of crossing) lift(node, distance * rate);
        }
        for (const rail of rails) {
            if (!boxes.has(rail)) continue;
            const phase = progress(boxes.get(rail));
            for (let j = 0; j < rail.children.length; j++) {
                const bit = rail.children[j];
                lift(bit, phase * (90 + (j % 4) * 110));
                bit.style.rotate = phase * (j % 2 ? -160 : 160) + 'deg';
            }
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
    function request() {
        if (!signal.aborted && visible.size && !pending) pending = requestAnimationFrame(draw);
    }
    const view = new IntersectionObserver(
        entries => {
            for (const { target, isIntersecting } of entries) {
                if (isIntersecting) visible.add(target);
                else visible.delete(target);
            }
            request();
        },
        { rootMargin: '160px 0px' },
    );
    function measure() {
        if (signal.aborted) return;
        navHeight = parseFloat(getComputedStyle(hero).getPropertyValue('--navbar-next-height')) || 65;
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
        request();
    }
    const observer = new ResizeObserver(measure);
    function stop() {
        observer.disconnect();
        view.disconnect();
        cancelAnimationFrame(pending);
        cancelAnimationFrame(pointerFrame);
        for (const node of [...planes, ...crossing].map(([el]) => el).concat(chips, badges, columns, rider, stage)) {
            for (const key of ['translate', 'rotate', 'scale', 'transform', 'visibility', 'opacity']) {
                node.style.removeProperty(key);
            }
        }
        rails.forEach(rail => rail.remove());
    }
    sections.forEach(el => view.observe(el));
    observer.observe(hero);
    observer.observe(winners);
    observer.observe(document.body);
    window.addEventListener('scroll', request, { passive: true, signal });
    signal.addEventListener('abort', stop, { once: true });
    window.addEventListener('resize', measure, { signal });
    function tilt() {
        pointerFrame = 0;
        const r = hero.getBoundingClientRect();
        const dx = (pointerX - r.left) / r.width - 0.5,
            dy = (pointerY - r.top) / r.height - 0.5;
        stage.style.transform = `translate(${dx * 24}px,${dy * 20}px) rotate(${dx * 4}deg)`;
    }
    hero.addEventListener(
        'pointermove',
        e => {
            if (e.pointerType !== 'mouse') return;
            pointerX = e.clientX;
            pointerY = e.clientY;
            if (!pointerFrame) pointerFrame = requestAnimationFrame(tilt);
        },
        { passive: true, signal },
    );
    hero.addEventListener(
        'pointerleave',
        () => {
            cancelAnimationFrame(pointerFrame);
            pointerFrame = 0;
            stage.style.removeProperty('transform');
        },
        { signal },
    );
}
