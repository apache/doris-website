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
import { $, compact, gentle } from './dom';

export const lift = (node, dy) => {
    node.style.translate = `0 ${dy}px`;
};

export function mountParallax(hero, signal, createEffects = null) {
    // Touch layouts use the native CSS timeline, or ordinary scrolling on
    // older browsers. Do not create desktop observers on phones.
    let desktop;
    function update() {
        desktop?.abort();
        desktop = null;
        if (compact.matches || gentle.matches) return;
        desktop = new AbortController();
        initParallax(hero, desktop.signal, createEffects);
    }
    signal.addEventListener('abort', () => desktop?.abort(), { once: true });
    compact.addEventListener('change', update, { signal });
    gentle.addEventListener('change', update, { signal });
    update();
}

function initParallax(hero, signal, createEffects) {
    const subject = $('.annual-subject', hero);
    const intro = $('.annual-intro', hero);
    // The awards page adds confetti and moving sections below the fold.
    // Share a single visibility check and animation frame for all layers.
    const effects = createEffects?.(hero);
    const planes = [
        [subject, 0.73],
        [intro, 0.53],
        [$('.sunset', hero), 0.977],
        [$('[data-art="bursts"]', hero), 0.908],
        [$('[data-art="far"]', hero), 0.56],
        [$('[data-art="middle"]', hero), 0.305],
        [$('[data-art="near"]', hero), 0.208],
        [$('[data-art="silk"]', hero), 0.126],
        ...(effects?.planes ?? []),
    ];
    const targets = planes.map(([node]) => node).concat(effects?.targets ?? []);
    const sections = [hero, ...(effects?.sections ?? [])];
    const visible = new Set();
    let pending = 0;
    let navHeight = 0;

    function moveHero(bounds) {
        const offset = Math.min(bounds.height, Math.max(0, navHeight - bounds.top));
        const t = offset / bounds.height;
        for (const [node, speed] of planes) lift(node, offset * speed);
        subject.style.rotate = -20 * t + 'deg';
        subject.style.scale = 1 + 0.25 * t;
        intro.style.opacity = Math.max(0, Math.min(1, (0.66 - t) / 0.24));
        intro.style.visibility = t >= 0.66 ? 'hidden' : 'visible';
        effects?.moveHero(t);
    }

    function draw() {
        pending = 0;
        if (signal.aborted || document.hidden) return;
        // Read only untransformed containers, before writing any child transforms.
        const boxes = new Map();
        for (const node of visible) boxes.set(node, node.getBoundingClientRect());
        if (boxes.has(hero)) moveHero(boxes.get(hero));
        effects?.draw(boxes);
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
        effects?.measure();
        request();
    }
    const observer = new ResizeObserver(measure);
    function stop() {
        observer.disconnect();
        view.disconnect();
        cancelAnimationFrame(pending);
        for (const node of targets) {
            for (const key of ['translate', 'rotate', 'scale', 'transform', 'visibility', 'opacity']) {
                node.style.removeProperty(key);
            }
        }
    }
    sections.forEach(el => view.observe(el));
    observer.observe(hero);
    for (const node of effects?.resizeTargets ?? []) observer.observe(node);
    window.addEventListener('scroll', request, { passive: true, signal });
    signal.addEventListener('abort', stop, { once: true });
    window.addEventListener('resize', measure, { signal });
}
