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
import { canvasBrandColors } from '../../components/community-2026/paintCity';
import bands from './land.json';
import places from './places.json';

type Place = (typeof places)[number];
const width = 1440,
    height = 620;
const cell = 8;
const depth = 0.84;
const yStep = cell * depth;
const sky = 112;

function project(lat: number, lon: number) {
    const row = (84 - lat) / 2;
    return { x: width / 2 + lon * 4 + ((Math.round(row) % 2) * cell) / 2, y: sky + row * yStep };
}

// Back to front, so each prism correctly occludes the rows behind it.
const land = bands
    .slice()
    .reverse()
    .flatMap(([lat, ...ranges]) => {
        const row: { x: number; y: number }[] = [];
        for (let i = 0; i < ranges.length; i += 2) {
            for (let lon = ranges[i]; lon < ranges[i + 1]; lon += 2) row.push(project(lat, lon));
        }
        return row;
    });

export const locations = [places.filter(p => p.contributor), places.filter(p => p.dates.length)];
const dist = (x: number, y: number) => x * x + y * y;

function nearest(point: Place, occupied: Set<number>) {
    const { x, y } = project(point.lat, point.lon);
    let index = 0,
        best = Infinity;
    land.forEach((base, i) => {
        const d = dist(base.x - x, base.y - y);
        if (d < best && !occupied.has(i)) {
            index = i;
            best = d;
        }
    });
    return index;
}

// Nearby cities can share a land sample. Give each one a selectable column within its map layer.
const layers = locations.map(group => {
    const pins = new Set<number>();
    const markers = new Map<Place, number>();
    for (const place of group) {
        const index = nearest(place, pins);
        markers.set(place, index);
        pins.add(index);
    }
    return { markers, pins };
});
const levels = 96,
    shades = 13;
const tileWidth = 10,
    tileHeight = 110;

// Orthographic view of a hexagonal column. Since all columns have the
// same camera and lighting, cache the projected faces by height and shade.
function prismAtlas(canvas: HTMLCanvasElement, scale: number) {
    const atlas = document.createElement('canvas');
    atlas.width = tileWidth * levels * scale;
    atlas.height = tileHeight * shades * scale;
    const ctx = atlas.getContext('2d');
    const token = canvasBrandColors(canvas, ctx);
    const footer = token('footer');
    const mix = (a: string, b: string, t: number) => {
        const rgb = [1, 3, 5].map(i =>
            Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t),
        );
        return 'rgb(' + rgb.join(',') + ')';
    };
    ctx.scale(scale, scale);
    // The top and base share XY coordinates. The camera compresses depth,
    // while the height projects upward along the screen's vertical axis.
    const hex = Array.from({ length: 6 }, (_, i) => {
        const a = (i * Math.PI) / 3;
        return [Math.sin(a) * 4.32, Math.cos(a) * 4.32 * depth];
    });
    const face = (corners: number[][], color: string) => {
        ctx.beginPath();
        for (const [x, y] of corners) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
    };
    for (let tone = 0; tone < shades; tone++) {
        const marker = tone === shades - 1;
        const main = marker ? token('map-marker') : token('primary-glow');
        const t = tone / (shades - 2);
        const top = marker
            ? mix(main, token('paper'), 0.25)
            : t < 0.48
              ? mix(token('primary-deep'), main, 0.4 + t)
              : mix(main, token('primary-soft'), (t - 0.48) * 1.85);
        const left = mix(token('primary-darkest'), main, marker ? 0.96 : 0.46 * t + 0.2);
        const right = mix(footer, main, marker ? 0.72 : 0.25 * t + 0.06);
        for (let rise = 1; rise < levels; rise++) {
            ctx.save();
            ctx.translate(rise * tileWidth + 5, tone * tileHeight + 5);
            for (const i of [0, 1, 4, 5]) {
                const a = hex[i],
                    b = hex[(i + 1) % 6];
                face([a, b, [b[0], b[1] + rise], [a[0], a[1] + rise]], i === 5 ? left : right);
            }
            face(hex, top);
            if (marker) {
                ctx.strokeStyle = footer;
                ctx.lineWidth = 1.25;
                ctx.stroke();
            }
            ctx.restore();
        }
    }
    return atlas;
}

export function mountMap(canvas: HTMLCanvasElement, label: HTMLSpanElement, onChoose: (name: string) => void) {
    const ctx = canvas.getContext('2d');
    const painted = new Uint8Array(land.length);
    const colors = new Uint8Array(land.length);
    let full = true;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const altitude = new Float32Array(land.length);
    const speed = new Float32Array(land.length);
    const terrain = land.map(
        ({ x, y }) =>
            0.48 +
            0.21 * Math.sin(0.023 * x - 0.017 * y) +
            0.19 * Math.cos(0.035 * y + 0.015 * x) +
            0.11 * Math.sin(x * y),
    );
    let texture: HTMLCanvasElement;
    let needsResize = true;
    let pendingPointer: PointerEvent | null = null;
    let layer = layers[0];
    let selected = 0;
    let pointer: { x: number; y: number } | null = null;
    let visible = false,
        raf = 0,
        last = 0;
    let startTime = 0;
    function queue() {
        if (visible && !document.hidden && !raf) raf = requestAnimationFrame(frame);
    }
    function frame(now: number) {
        raf = 0;
        if (!visible || document.hidden) return;
        if (needsResize) resize();
        if (pendingPointer) {
            pointAt(pendingPointer);
            pendingPointer = null;
        }
        if (!startTime) startTime = now;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
        last = now;
        let left = width,
            right = 0,
            top = height,
            bottom = 0;
        const fast = Math.exp(-31 * dt),
            slow = Math.exp(-16 * dt);
        let moving = false;
        const ratio = texture.width / (tileWidth * levels);
        const elapsed = now - startTime;
        for (let i = 0; i < land.length; i++) {
            const { x, y } = land[i];
            const marked = layer.pins.has(i),
                active = i === selected;
            const floor = 9 + terrain[i] * 13;
            const distance = pointer ? dist(x - pointer.x, (y - floor - pointer.y) * 1.2) : Infinity;
            const influence = distance < 28000 ? Math.exp(-distance / 4600) : 0;
            const base = active ? 49 : marked ? 32 : floor;
            // Keep marked columns above the crest even under the pointer.
            const peak = marked ? 91 : 76;
            const target = base + (peak - base) * influence;
            const reveal = reduced.matches ? 1 : Math.max(0, Math.min(1, (elapsed - x * 0.26) / 410));
            const dest = target * reveal;
            // Exact solution of a critically damped spring. Pointer input can
            // change every frame without restarting or queuing tweens.
            const delta = altitude[i] - dest;
            const omega = delta < 0 ? 31 : 16;
            const e = delta < 0 ? fast : slow;
            const v = speed[i] + omega * delta;
            if (reduced.matches || (Math.abs(delta) < 0.08 && Math.abs(speed[i]) < 0.5)) {
                altitude[i] = dest;
                speed[i] = 0;
            } else {
                altitude[i] = dest + (delta + v * dt) * e;
                speed[i] = (speed[i] - omega * v * dt) * e;
                moving = true;
            }
            const h = Math.min(levels - 1, Math.round(altitude[i]));
            const shade = marked ? shades - 1 : Math.min(shades - 2, Math.round(terrain[i] * 8 + influence * 6));
            if (painted[i] !== h || colors[i] !== shade) {
                left = Math.min(left, x - 6);
                right = Math.max(right, x + 6);
                top = Math.min(top, y - Math.max(painted[i], h) - 6);
                bottom = Math.max(bottom, y + 6);
                painted[i] = h;
                colors[i] = shade;
            }
        }
        const animating = moving || (!reduced.matches && elapsed < 900);
        // Repaint the resting frame once to clear any subpixel edges left
        // by incremental updates at fractional device pixel ratios.
        if (!animating && !pointer) full = true;
        // Restore only the area touched by the spring. Round outwards on
        // device pixel boundaries so clipping doesn't leave translucent seams.
        if (full || right > left) {
            const px = canvas.width / width;
            if (full) {
                left = 0;
                right = width;
                top = 0;
                bottom = height;
                full = false;
            }
            left = Math.floor(left * px) / px;
            right = Math.ceil(right * px) / px;
            top = Math.floor(top * px) / px;
            bottom = Math.ceil(bottom * px) / px;
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top, right - left, bottom - top);
            ctx.clip();
            ctx.clearRect(left, top, right - left, bottom - top);
            for (let i = 0; i < land.length; i++) {
                const { x, y } = land[i],
                    h = painted[i];
                if (!h || x + 5 < left || x - 5 > right || y + 5 < top || y - h - 5 > bottom) continue;
                ctx.drawImage(
                    texture,
                    h * tileWidth * ratio,
                    colors[i] * tileHeight * ratio,
                    tileWidth * ratio,
                    (h + 10) * ratio,
                    x - 5,
                    y - h - 5,
                    tileWidth,
                    h + 10,
                );
            }
            ctx.restore();
        }
        const rise = (altitude[selected] + 6) * displayScale;
        label.style.transform = `translate(-50%, calc(-100% - ${rise}px))`;
        if (animating) queue();
    }
    let displayScale = 1;
    function resize() {
        needsResize = false;
        displayScale = canvas.clientWidth / width;
        const ratio = Math.min(2, window.devicePixelRatio) * displayScale;
        const w = Math.max(1, Math.round(width * ratio));
        const h = Math.max(1, Math.round(height * ratio));
        // Only build a high-resolution atlas when the map actually displays
        // more than one physical pixel per source unit.
        const scale = ratio > 1 ? 2 : 1;
        if (texture?.width !== tileWidth * levels * scale) {
            texture = prismAtlas(canvas, scale);
            full = true;
        }
        if (canvas.width === w && canvas.height === h) return;
        canvas.width = w;
        canvas.height = h;
        ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
        full = true;
    }
    let touchRelease = 0;
    function move(event: PointerEvent) {
        if (!event.isPrimary) return;
        window.clearTimeout(touchRelease);
        pendingPointer = event;
        queue();
    }
    function pointAt(event: PointerEvent) {
        const bounds = canvas.getBoundingClientRect();
        const x = ((event.clientX - bounds.left) * width) / bounds.width;
        const y = ((event.clientY - bounds.top) * height) / bounds.height;
        pointer = { x, y };
        let best = event.pointerType === 'touch' ? 3400 : 570;
        let next: Place;
        for (const [place, i] of layer.markers) {
            const pos = land[i];
            const d = dist(pos.x - x, pos.y - 29 - y);
            if (d < best) {
                next = place;
                best = d;
            }
        }
        if (next && layer.markers.get(next) !== selected) onChoose(next.name);
    }
    const controller = new AbortController();
    const { signal } = controller;
    function leave(event: PointerEvent) {
        window.clearTimeout(touchRelease);
        const reset = () => {
            pendingPointer = null;
            pointer = null;
            queue();
        };
        // A tap dispatches pointerleave before the next animation frame.
        if (event.pointerType === 'touch' && event.type !== 'pointercancel')
            touchRelease = window.setTimeout(reset, 560);
        else reset();
    }
    canvas.addEventListener('pointermove', move, { signal, passive: true });
    canvas.addEventListener('pointerdown', move, { signal, passive: true });
    canvas.addEventListener('pointerleave', leave, { signal });
    canvas.addEventListener('pointercancel', leave, { signal });
    reduced.addEventListener('change', queue, { signal });
    document.addEventListener('visibilitychange', queue, { signal });
    function invalidate() {
        needsResize = true;
        queue();
    }
    const resizeObserver = new ResizeObserver(invalidate);
    const theme = new MutationObserver(() => {
        texture = null;
        invalidate();
    });
    theme.observe(document.documentElement, { attributeFilter: ['data-brand-theme'] });
    const view = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
            pendingPointer = null;
            pointer = null;
            return;
        }
        last = 0;
        invalidate();
    }, { rootMargin: '120px 0px' });
    view.observe(canvas);
    resizeObserver.observe(canvas);
    return {
        show(mode: number, place: Place) {
            layer = layers[mode];
            selected = layer.markers.get(place);
            const center = land[selected];
            label.style.left = (center.x / width) * 100 + '%';
            label.style.top = (center.y / height) * 100 + '%';
            queue();
        },
        dispose() {
            window.clearTimeout(touchRelease);
            controller.abort();
            theme.disconnect();
            resizeObserver.disconnect();
            view.disconnect();
            cancelAnimationFrame(raf);
        },
    };
}
