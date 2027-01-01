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
import { $, $$, compact as compactDevice } from '../../components/community-2026/dom';
import { paintCity } from '../../components/community-2026/paintCity';

export function initScenery(signal) {
    const cities = $$('.city');
    const painted = new Map();
    function refresh(city) {
        const key = [city.clientWidth, city.clientHeight, devicePixelRatio, document.documentElement.dataset.brandTheme].join('/');
        if (painted.get(city) === key) return;
        paintCity(city, city.classList.contains('reprise') ? 1.25 : 1.5);
        painted.set(city, key);
    }
    const observer = new ResizeObserver(entries => {
        for (const { target } of entries) refresh(target);
    });
    // Paint the second skyline shortly before it enters the viewport. Keep its
    // pixels when leaving so reversing direction doesn't rebuild the scene.
    const view = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            target.classList.toggle('in-view', isIntersecting);
            if (isIntersecting) {
                observer.observe(target);
                refresh(target);
            } else {
                observer.unobserve(target);
            }
        }
    }, { rootMargin: '480px 0px' });
    const theme = new MutationObserver(() => {
        for (const city of cities) if (city.classList.contains('in-view')) refresh(city);
    });
    theme.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-brand-theme'],
    });
    signal.addEventListener(
        'abort',
        () => {
            theme.disconnect();
            observer.disconnect();
            view.disconnect();
        },
        { once: true },
    );
    for (const city of cities) {
        view.observe(city);
        const stars = $('.sparkles', city);
        const count = city.classList.contains('reprise') ? 12 : 27;
        stars.innerHTML = Array.from({ length: compactDevice.matches ? Math.ceil(count / 2) : count }, (_, i) => {
            const x = ((i * 0.318831) % 1) * 100,
                y = ((i * 0.16775) % 1) * 77;
            const size = 2 + (i % 5);
            return `<i style="left:${x}%;top:${y}%;width:${size}px;animation-delay:-${i * 0.93}s"></i>`;
        }).join('');
    }
}
