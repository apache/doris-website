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
import { $, $$, gentle } from './dom';

const clamp = n => Math.max(0, Math.min(n, 1));
const lift = (node, dy) => {
    node.style.translate = `0 ${dy}px`;
};

export function initFestival(signal) {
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
    const chips = $$('.trophy-foil i'),
        wall = $('.wall-bed');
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
    // Measure first, then move independent planes. Keep scrolling native.
    function draw() {
        pending = false;
        const wide = innerWidth > 900;
        const bounds = hero.getBoundingClientRect();
        const navHeight = parseFloat(getComputedStyle(hero).getPropertyValue('--navbar-next-height')) || 65;
        const offset = gentle.matches ? 0 : Math.min(bounds.height, Math.max(0, navHeight - bounds.top));
        const t = offset / bounds.height;
        const rect = parade.getBoundingClientRect();
        const progress = box =>
            gentle.matches ? 0 : clamp((innerHeight - box.top) / (innerHeight + box.height)) * 2 - 1;
        const railProgress = rails.map(r => progress(r.getBoundingClientRect()));
        const badgeProgress = badges.map(el => progress(el.parentElement.getBoundingClientRect()));
        const wallProgress = progress(wall.getBoundingClientRect());
        const colProgress = columns.map(el => (wide ? progress(el.getBoundingClientRect()) : 0));

        for (const [node, speed] of planes) lift(node, offset * (node === depth && innerWidth < 761 ? 0.58 : speed));
        depth.style.rotate = -20 * t + 'deg';
        depth.style.scale = 1 + 0.25 * t;
        foil.style.rotate = 62 * t + 'deg';
        intro.style.opacity = clamp(1 - (t - 0.42) / 0.24);
        intro.style.visibility = t >= 0.66 ? 'hidden' : 'visible';
        const sign = parseFloat(rider.style.getPropertyValue('--dock')) < 50 ? -1 : 1;
        const enter = gentle.matches ? 0 : (1 - clamp((t - 0.04) / 0.34)) ** 3;
        rider.style.translate = `${sign * 175 * enter}% ${enter * 40}%`;
        rider.style.rotate = sign * enter * 28 + 'deg';
        chips.forEach((chip, i) => {
            chip.style.translate = `${t * (i % 2 ? 200 : -180)}% ${-t * (1350 + ((i * 427) % 1700))}%`;
        });
        for (const [node, rate] of crossing) lift(node, rect.height * rate * progress(rect));
        rails.forEach((rail, i) => {
            Array.from(rail.children).forEach((bit, j) => {
                const phase = railProgress[i];
                lift(bit, phase * (90 + (j % 4) * 110));
                bit.style.rotate = phase * (j % 2 ? -160 : 160) + 'deg';
            });
        });
        badges.forEach((el, i) => {
            el.style.translate = `0 ${badgeProgress[i] * 28}%`;
            el.style.rotate = badgeProgress[i] * 13 + 'deg';
        });
        columns.forEach((el, i) => lift(el, [38, -24, 14, -40, 27][i % 5] * colProgress[i]));
        wall.style.setProperty('--flow', (wallProgress + 1) * 428 + 'px');
    }
    let pending = false;
    function request() {
        if (!signal.aborted && !pending) {
            pending = true;
            requestAnimationFrame(() => {
                if (!signal.aborted) draw();
            });
        }
    }
    const observer = new ResizeObserver(request);
    observer.observe(document.body);
    signal.addEventListener(
        'abort',
        () => {
            observer.disconnect();
            rails.forEach(rail => rail.remove());
        },
        { once: true },
    );
    gentle.addEventListener('change', request, { signal });
    window.addEventListener('resize', request, { signal });
    addEventListener(
        'scroll',
        () => {
            if (!gentle.matches) request();
        },
        { passive: true, signal },
    );
    hero.addEventListener(
        'pointermove',
        e => {
            if (gentle.matches || e.pointerType !== 'mouse') return;
            const r = hero.getBoundingClientRect();
            const dx = (e.clientX - r.left) / r.width - 0.5,
                dy = (e.clientY - r.top) / r.height - 0.5;
            stage.style.transform = `translate(${dx * 24}px,${dy * 20}px) rotate(${dx * 4}deg)`;
        },
        { signal },
    );
    hero.addEventListener('pointerleave', () => stage.style.removeProperty('transform'), { signal });
    draw();
}
