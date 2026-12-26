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
import { actor, friends } from './markup.cjs';
import { pipOrigins } from './pip-origins';
const durations = [1050, 1500, 1850];
const ease = 'cubic-bezier(.23,.8,.22,1)';
// Both points live inside the same transformed pose as the canvas. This keeps
// the projection correct even when a visitor peeks in sideways or upside down.
function launchFrame(model, projection) {
    const pose = model.ctx.canvas.parentElement;
    if (!model.anchors) {
        model.anchors = Array.from({ length: 2 }, () => {
            const point = document.createElement('span');
            point.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
            pose.append(point);
            return point;
        });
    }
    model.anchors.forEach((point, i) => {
        point.style.left = projection[2 * i] * 100 + '%';
        point.style.top = projection[2 * i + 1] * 100 + '%';
    });
    const [tip, base] = model.anchors.map(el => el.getBoundingClientRect());
    const dx = tip.left - base.left,
        dy = tip.top - base.top;
    const length = Math.hypot(dx, dy);
    if (length < 1 || tip.left < 0 || tip.left > innerWidth || tip.top < 0 || tip.top > innerHeight) return;
    return { x: tip.left, y: tip.top, ux: dx / length, uy: dy / length, length };
}

// Fire on the rendered poses, after the arm has raised the launcher. A new
// projectile takes its own origin and heading, then travels independently.
function fireOnPose(model, now, progress, projection) {
    if (!model.volley) return;
    if (gentle.matches || progress > 0.84) {
        model.volley = null;
        return;
    }
    if (!projection || progress < 0.16) return;
    const volley = model.volley;
    if (volley.next >= volley.count || progress < 0.16 + 0.228 * volley.next) return;
    if (now - volley.last < 140) return;
    const launch = launchFrame(model, projection);
    if (!launch) return;
    if (!volley.shoot) volley.shoot = fireworks(volley.count);
    volley.shoot(launch, volley.next, now);
    volley.next++;
    volley.last = now;
    if (volley.next === volley.count) model.volley = null;
}

function fireworks(count) {
    const canvas = document.createElement('canvas');
    canvas.className = 'celebration';
    canvas.setAttribute('aria-hidden', 'true');
    $('.crew').closest('.awards-2026').append(canvas);
    const w = innerWidth,
        h = innerHeight,
        r = Math.min(1.6, devicePixelRatio);
    canvas.width = w * r;
    canvas.height = h * r;
    const ctx = canvas.getContext('2d');
    ctx.scale(r, r);
    ctx.lineCap = 'round';
    const random = (a, b) => a + Math.random() * (b - a);
    const paint = ['#ffda50', '#fff3ae', '#77fcd0', '#ffb54d', '#69ddff'];
    const bursts = [];
    function shoot(origin, index, now) {
        const side = origin.x < w / 2 ? 1 : -1;
        const lane = side > 0 ? index : count - 1 - index;
        const x = (w * (lane + random(0.18, 0.84))) / count;
        const y = origin.y < h * 0.36 ? random(0.09, 0.28) * h : random(0.14, 0.41) * h;
        const size = random(0.11, 0.21) * Math.min(w * 1.12, h);
        const color = paint[Math.floor(random(0, paint.length))];
        const reach = Math.max(46, Math.min(130, origin.length * 6));
        const first = [origin.x + origin.ux * reach, origin.y + origin.uy * reach];
        // The cubic's first tangent is the axis of the tube.
        const guide = [first[0] + (x - first[0]) * 0.42, Math.max(15, Math.min(first[1], y) - reach * 0.76)];
        const flight = Math.min(0.86, 0.48 + Math.hypot(x - origin.x, y - origin.y) / 2460);
        const point = u => {
            const a = 1 - u;
            return [
                origin.x * a * a * a + 3 * a * a * u * first[0] + 3 * a * u * u * guide[0] + u * u * u * x,
                origin.y * a * a * a + 3 * a * a * u * first[1] + 3 * a * u * u * guide[1] + u * u * u * y,
            ];
        };
        const sparkCount = compact.matches ? 42 : 80;
        const sparks = Array.from({ length: sparkCount }, (_, i) => {
            const rad = (Math.PI * 2 * (i + random(-0.22, 0.22))) / sparkCount,
                dist = size * random(0.36, 1.08);
            return {
                dx: Math.cos(rad) * dist,
                dy: Math.sin(rad) * dist,
                color: i % 5 === 0 ? '#fffcce' : color,
                life: random(0.78, 1.46),
                width: random(1, 2.75),
            };
        });
        bursts.push({ x, y, origin, point, color, flight, sparks, start: now });
        glow(origin.x, origin.y, 15, '#ffcc37', 0.95);
    }
    function path(x, y, endX, endY, style, width, opacity) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(endX, endY);
        ctx.stroke();
    }
    function glow(x, y, radius, color, opacity) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, '#fffef0');
        g.addColorStop(0.18, '#fff4be');
        g.addColorStop(0.38, color + 'be');
        g.addColorStop(1, color + '00');
        ctx.fillStyle = g;
        ctx.globalAlpha = opacity;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    function render(t) {
        if (gentle.matches || !canvas.isConnected || w !== innerWidth || h !== innerHeight) {
            canvas.remove();
            return;
        }
        ctx.clearRect(0, 0, w, h);
        let active = false;
        for (const burst of bursts) {
            const { x, y, color, start, point, flight, sparks, origin } = burst;
            const age = (t - start) * 0.001;
            if (age >= flight + 1.5) continue;
            active = true;
            if (age < 0) continue;
            if (age < 0.115) glow(origin.x, origin.y, 16, '#ffbf34', 1 - age / 0.115);
            if (age < flight) {
                const head = age / flight;
                for (let j = 0; j < 22; j++) {
                    const u = head - j * 0.012;
                    if (u <= 0) break;
                    const a = point(u),
                        b = point(Math.max(0, u - 0.012));
                    path(...a, ...b, color, 5.4 - j * 0.2, 0.63 * (1 - j / 22));
                    path(...a, ...b, '#fffde1', 2.3 - j * 0.092, 1 - j / 22);
                    if (j % 3 === 0) path(a[0] - 1, a[1] + 2, a[0] + 1, a[1] + 4, color, 1.3, 0.72);
                }
                glow(...point(head), 11, color, 0.99);
                continue;
            }
            const elapsed = age - flight;
            if (elapsed < 0.26) glow(x, y, 66, color, 1 - elapsed / 0.26);
            for (const s of sparks) {
                const f = elapsed / s.life;
                if (f >= 1) continue;
                const at = a => [
                    x + s.dx * (1 - Math.exp(-a * 4.35)),
                    y + s.dy * (1 - Math.exp(-a * 4.35)) + a * a * 82,
                ];
                const alpha = (1 - f) * (0.85 + 0.15 * Math.cos(39 * f + s.dx));
                const pos = at(f);
                path(...at(Math.max(0, f - 0.084)), ...pos, s.color, s.width * 0.68, alpha * 0.68);
                path(...at(Math.max(0, f - 0.02)), ...pos, s.color, s.width, alpha);
            }
        }
        if (active) requestAnimationFrame(render);
        else {
            canvas.remove();
            canvas.width = 0;
        }
    }
    requestAnimationFrame(render);
    return shoot;
}

// The compact strips are baked from the same poses for browsers without WebGL.
const strips = new Map();
async function fallbackAction(model, signal) {
    const still = gentle.matches;
    const { node, id, ctx, action } = model;
    if (!strips.has(id)) {
        const sheet = new Image();
        sheet.src = `assets/motion-${id}.webp`;
        strips.set(id, sheet);
    }
    const strip = strips.get(id);
    await strip.decode();
    const origin = performance.now(),
        w = strip.naturalWidth / 6,
        h = strip.naturalHeight / 5;
    const original = $('img', node);
    let previous = -1;
    const draw = now => {
        if (signal.aborted || !node.isConnected || action !== model.action) return;
        const progress = (now - origin) / (still ? 620 : durations[id]);
        if (progress >= 1 || still !== gentle.matches) {
            ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            original.hidden = false;
            model.playingStrip = false;
            return;
        }
        const f = still ? 14 : Math.max(0, Math.floor(progress * 30));
        if (previous !== f) {
            previous = f;
            ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            ctx.drawImage(strip, (f % 6) * w, Math.floor(f / 6) * h, w, h, 0, 0, ctx.canvas.width, ctx.canvas.height);
            if (!original.hidden) original.hidden = true;
            if (!still && id === 0) fireOnPose(model, now, progress, pipOrigins[f]);
        }
        requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
}
export function initCrew(root, signal) {
    const pick = xs => xs[Math.floor(Math.random() * xs.length)];
    const locations = $$('.rider,.perch,.guest,.lookout');
    let last = -1;
    for (const slot of locations) {
        const id = slot.matches('.lookout')
            ? 2
            : pick([0, 1, 2].filter(n => n !== last && (!slot.closest('.parade') || n !== 2)));
        last = id;
        slot.innerHTML = actor(id, true);
        if (slot.matches('.guest')) {
            slot.style.setProperty('--dock', pick([0, 3, 6]) + '%');
        } else {
            slot.style.setProperty('--dock', pick([24, 29, 67, 76]) + '%');
        }
    }
    const alcove = document.createElement('aside');
    alcove.className = 'edge-friend';
    alcove.setAttribute('aria-label', 'D-Crew visitor');
    alcove.innerHTML = friends.map((_, i) => actor(i, true)).join('');
    alcove.hidden = true;
    root.append(alcove);
    const tip = document.createElement('div');
    tip.className = 'crew-tip';
    tip.setAttribute('role', 'status');
    root.append(tip);
    let current;
    const hideTip = () => {
        if (!current) return;
        tip.classList.remove('on');
        current = null;
    };
    function label(node) {
        hideTip();
        const b = node.getBoundingClientRect(),
            id = +node.dataset.friend;
        current = node;
        tip.textContent = friends[id];
        const width = tip.offsetWidth,
            x = b.x + b.width / 2,
            y = b.top + 2;
        const left = Math.max(9, Math.min(innerWidth - width - 9, x - width / 2)),
            below = y < tip.offsetHeight + 18;
        tip.style.left = left + 'px';
        tip.style.top = (below ? b.bottom + 7 : y - tip.offsetHeight - 6) + 'px';
        tip.style.setProperty('--pointer', x - left + 'px');
        tip.classList.toggle('under', below);
        tip.classList.add('on');
    }
    addEventListener('scroll', hideTip, { passive: true, signal });
    const items = new Map(),
        viewer = { x: innerWidth * 0.52, y: innerHeight * 0.42 };
    const onscreen = new Set();
    const dialogs = $$('dialog', root);
    let studio,
        models,
        loading,
        resumeTimer,
        raf = 0,
        then = 0,
        disabled = false;
    const canRender = () =>
        !signal.aborted && !compact.matches && !gentle.matches && !disabled &&
        !resumeTimer && onscreen.size && !document.hidden && !dialogs.some(dialog => dialog.open);
    function begin() {
        if (raf || !canRender()) return;
        if (!models) loadModels();
        else raf = requestAnimationFrame(frame);
    }
    // Don't compete with scrolling for GPU time or copy WebGL frames to
    // 2D canvases while the page is moving.
    function pause() {
        if (compact.matches || gentle.matches || disabled || (!raf && !resumeTimer && !onscreen.size)) return;
        cancelAnimationFrame(raf);
        raf = 0;
        clearTimeout(resumeTimer);
        resumeTimer = setTimeout(() => {
            resumeTimer = 0;
            begin();
        }, 160);
    }
    window.addEventListener('scroll', pause, { passive: true, signal });
    function frame(now) {
        raf = 0;
        if (!canRender()) return;
        let interacting = false;
        for (const m of onscreen) {
            if (m.over || now - m.action < durations[m.id] || now - m.step < 920) {
                interacting = true;
                break;
            }
        }
        if (now - then < (interacting ? 33 : 65)) {
            raf = requestAnimationFrame(frame);
            return;
        }
        then = now;
        if (!studio) {
            try {
                studio = models.createStudio();
                studio.element.addEventListener('webglcontextlost', () => {
                    disabled = true;
                    for (const { original, ctx } of items.values()) {
                        if (!original.hidden) continue;
                        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
                        original.hidden = false;
                    }
                });
                studio.element.addEventListener('webglcontextrestored', () => {
                    disabled = false;
                    begin();
                });
            } catch (e) {
                disabled = true;
                return;
            }
        }
        for (const model of onscreen) {
            if (!model.playingStrip) model.rect = model.node.getBoundingClientRect();
        }
        for (const model of onscreen) {
            if (model.playingStrip) continue;
            const { node, ctx, id, prop, offset, rect, original } = model;
            if (!rect.width) continue;
            const greeting = model.over || node.matches(':focus-visible');
            const x = (viewer.x - rect.x - rect.width * 0.5) / 190;
            const y = (rect.top + rect.height * 0.5 - viewer.y) / 170;
            const turn = node.closest('#partners')
                ? Math.PI
                : node.closest('.edge-friend')
                  ? (alcove.classList.contains('east') ? -1 : 1) * Math.PI * 0.39
                  : 0;
            const localX = Math.cos(turn) * x - Math.sin(turn) * y,
                localY = Math.cos(turn) * y + Math.sin(turn) * x;
            model.x += 0.17 * (Math.tanh(localX) - model.x);
            model.y += 0.17 * (Math.tanh(localY) - model.y);
            model.hover += 0.25 * (Number(greeting) - model.hover);
            const age = (now - model.action) / durations[id];
            const walk = (now - model.step) / 920;

            const projection = studio.draw(
                ctx,
                id,
                prop,
                now * 0.001 + offset,
                model.x,
                model.y,
                model.hover,
                Math.min(1, Math.max(0, age)),
                walk > 0 && walk < 1 ? Math.sin(Math.PI * walk) : 0,
            );
            if (!original.hidden) original.hidden = true;
            if (id === 0) fireOnPose(model, now, age, projection);
        }
        begin();
    }
    function loadModels() {
        if (loading) return;
        loading = import('./crew-models')
            .then(lib => {
                if (signal.aborted) return;
                models = lib;
                begin();
            })
            .catch(() => {
                disabled = true;
            });
    }
    const restart = () => {
        if (!gentle.matches && !compact.matches) begin();
        else
            for (const { original, ctx } of items.values()) {
                if (!original.hidden) continue;
                ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
                original.hidden = false;
            }
    };
    gentle.addEventListener('change', restart, { signal });
    compact.addEventListener('change', restart, { signal });
    document.addEventListener('visibilitychange', begin, { signal });
    document.addEventListener('close', begin, { capture: true, signal });
    const lens = $('.lookout .traveler'),
        query = $('#git-query');
    query.addEventListener(
        'input',
        () => {
            const single = $('.contributor.match', root);
            if (!single || gentle.matches) return;
            items.get(lens).action = performance.now();
            single.animate([{ scale: '.94' }, { scale: '1' }], { duration: 400, easing: ease });
        },
        { signal },
    );
    addEventListener(
        'pointermove',
        e => {
            viewer.x = e.clientX;
            viewer.y = e.clientY;
        },
        { passive: true, signal },
    );
    const watch = new IntersectionObserver(
        entries => {
            for (const { target, isIntersecting } of entries) {
                const m = items.get(target);
                if (!isIntersecting) {
                    onscreen.delete(m);
                    continue;
                }
                onscreen.add(m);
                const place = target.parentElement;
                if (gentle.matches || place.matches('.crew,#hero .rider,.lookout,.edge-friend')) continue;
                if (place.matches('.perch,.rider') && !place.closest('#partners')) {
                    const docks = [24, 31, 66, 75].filter(n => Math.abs(n - m.dock) > 5);
                    const dock = pick(docks);
                    place.style.setProperty('--dock', dock + '%');
                    m.dock = dock;
                    m.step = performance.now();
                    $('.pose', target).animate(
                        [{ translate: (dock > 50 ? '65%' : '-65%') + ' 0' }, { translate: '0 0' }],
                        { duration: 960, easing: ease },
                    );
                } else if (place.closest('#partners')) {
                    target.animate([{ translate: '0 -80%' }, { translate: '0 0' }], { duration: 750, easing: ease });
                } else {
                    target.animate(
                        [
                            { scale: '.3', rotate: '-15deg' },
                            { scale: '1', rotate: '0deg' },
                        ],
                        { duration: 700, easing: ease },
                    );
                }
            }
            begin();
        },
        { threshold: 0.001 },
    );
    initEdgeVisits(alcove, signal);
    signal.addEventListener(
        'abort',
        () => {
            watch.disconnect();
            clearTimeout(resumeTimer);
            if (raf) cancelAnimationFrame(raf);
            studio?.dispose();
            alcove.remove();
            tip.remove();
            root.querySelectorAll('.celebration').forEach(el => el.remove());
        },
        { once: true },
    );

    for (const node of $$('.traveler')) {
        const id = +node.dataset.friend,
            prop = !!+node.dataset.prop,
            canvas = $('canvas', node);
        let context;
        const m = {
            node,
            original: $('img', node),
            get ctx() {
                return context ??= canvas.getContext('2d');
            },
            id,
            prop,
            over: false,
            hover: 0,
            x: 0,
            y: 0,
            action: -2000,
            step: -2000,
            offset: Math.random() * 9,
            dock: 0,
        };
        items.set(node, m);
        watch.observe(node);
        node.addEventListener(
            'pointerenter',
            e => {
                m.over = true;
                if (e.pointerType !== 'touch') label(node);
            },
            { signal },
        );
        node.addEventListener(
            'pointerleave',
            () => {
                m.over = false;
                if (current === node) hideTip();
            },
            { signal },
        );
        node.addEventListener(
            'focus',
            () => {
                if (node.matches(':focus-visible')) label(node);
            },
            { signal },
        );
        node.addEventListener(
            'blur',
            () => {
                if (current === node) hideTip();
            },
            { signal },
        );
        node.onclick = () => {
            const now = performance.now();
            if (now - m.action < (gentle.matches ? 650 : durations[id])) return;
            hideTip();
            m.action = now;
            if (compact.matches || gentle.matches || disabled || !studio) {
                m.playingStrip = true;
                fallbackAction(m, signal).catch(() => {
                    m.playingStrip = false;
                    m.original.hidden = false;
                });
            }
            if (gentle.matches) return;
            if (id === 0) m.volley = { count: innerWidth < 540 ? 2 : 3, next: 0, last: -Infinity };
            if (id === 2)
                $('.pose', node).animate(
                    [
                        { transform: 'scale(1)' },
                        { transform: 'scale(1.23)', offset: 0.29 },
                        { transform: 'scale(1.2)', offset: 0.74 },
                        { transform: 'scale(1)' },
                    ],
                    { duration: 1760, easing: 'ease-in-out' },
                );
            begin();
        };
    }
}

// A visitor waits until scrolling has stopped. Test the actual space beside
// the directory before entering, and retreat when the reader moves on.
function initEdgeVisits(alcove, signal) {
    signal.addEventListener(
        'abort',
        () => {
            clearTimeout(pending);
            clearTimeout(retreat);
        },
        { once: true },
    );
    const actors = $$('.traveler', alcove);
    let pending,
        retreat,
        previous = -1,
        lastY = -Infinity;
    const canStay = () => alcove.matches(':hover,:focus-within');
    function hide() {
        if (alcove.hidden) return;
        if (canStay()) {
            retreat = setTimeout(hide, 1300);
            return;
        }
        const direction = alcove.classList.contains('east') ? 1 : -1;
        alcove.animate([{ translate: direction * 22 + '%' }, { translate: direction * 115 + '%' }], {
            duration: 480,
            easing: 'ease-in',
        }).onfinish = () => {
            alcove.hidden = true;
        };
    }
    function peek() {
        if (
            gentle.matches ||
            innerWidth < 980 ||
            document.hidden ||
            $('dialog[open]') ||
            !alcove.hidden ||
            Math.abs(lastY - scrollY) < innerHeight * 0.8
        )
            return;
        const y = innerHeight * (Math.random() < 0.5 ? 0.25 : 0.7);
        const area = $$('#awards .wrap,#members .wrap,#voices .wrap,#contributors>.wrap,#partners .wrap').find(el => {
            const b = el.getBoundingClientRect();
            return b.top < y - 77 && b.bottom > y + 77 && b.left >= 62;
        });
        if (!area) return;
        const east = Math.random() > 0.5;
        const side = area.getBoundingClientRect().left;
        const size = Math.min(150, (side - 4) * 1.24);
        const spots = $$('.rider,.perch,.guest,.lookout').map(el => el.getBoundingClientRect());
        if (spots.some(r => r.bottom > y - 145 && r.top < y + 145)) return;
        const id = (previous + 1 + Math.floor(Math.random() * 2)) % 3;
        previous = id;
        lastY = scrollY;
        actors.forEach((button, i) => (button.hidden = i !== id));
        alcove.style.width = size + 'px';
        alcove.style.top = y - size / 2 + 'px';
        alcove.classList.toggle('east', east);
        alcove.hidden = false;
        alcove.style.translate = east ? '22%' : '-22%';
        alcove.animate([{ translate: east ? '115% -18px' : '-115% -18px' }, { translate: alcove.style.translate }], {
            duration: 790,
            easing: ease,
        });
        retreat = setTimeout(hide, 6000 + Math.random() * 2800);
    }
    function schedule() {
        if (compact.matches || gentle.matches || innerWidth < 980) return;
        clearTimeout(pending);
        if (!alcove.hidden && Math.abs(scrollY - lastY) > 140 && !canStay()) {
            clearTimeout(retreat);
            alcove.getAnimations().forEach(a => a.cancel());
            alcove.hidden = true;
        }
        pending = setTimeout(peek, 460 + Math.random() * 530);
    }
    addEventListener('scroll', schedule, { passive: true, signal });
    addEventListener(
        'resize',
        () => {
            if (!canStay()) alcove.hidden = true;
            clearTimeout(pending);
        },
        { passive: true, signal },
    );
}
