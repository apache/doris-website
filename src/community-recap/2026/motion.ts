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
import { paintCity } from '../../community-awards/2026/city';
import places from './places.json';

const tau = Math.PI * 2;
const radians = tau / 360;
const tilt = 0.32; // Resting latitude of the view, in radians
const spin = tau / 36; // One turn every 36 seconds
const radius = 0.335; // Size of the globe, as a share of its canvas
const reach = 2; // How far from the center a mouse steers the globe, in radii
const haste = 0.75; // Speed gained per radius of distance, in radians per second
const settle = 1.4; // How quickly the globe rights itself, per second
type Point = [number, number, number];
type Turn = [number, number, number, number];
type Ink = ReturnType<typeof palette>;
type Pen = CanvasRenderingContext2D;
function palette(el: HTMLElement) {
    const css = getComputedStyle(el);
    const token = (name: string) => css.getPropertyValue('--brand-' + name).trim();
    return {
        accent: token('accent'),
        shine: token('accent-bright'),
        mint: token('primary-glow'),
        soft: token('primary-soft'),
        deep: token('primary-darkest'),
        dark: token('primary-darker'),
        ink: token('footer'),
        paper: token('paper'),
        primary: token('primary'),
    };
}

function dot(c: Pen, x: number, y: number, r: number) {
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
}
function star(c: Pen, x: number, y: number, r: number, color: string) {
    c.save();
    c.translate(x, y);
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.7);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color + '00');
    c.fillStyle = glow;
    dot(c, 0, 0, r * 1.7);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, -r);
    for (let i = 0; i < 4; i++) {
        c.quadraticCurveTo(r * 0.035, -r * 0.04, r * 0.85, 0);
        c.rotate(tau / 4);
    }
    c.fill();
    c.restore();
}

const range = (from: number, to: number, step: number) =>
    Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);

// Places are points on a unit sphere, so turning the globe takes no trigonometry.
function locate(lat: number, lon: number): Point {
    const width = Math.cos(lat * radians);
    return [width * Math.sin(lon * radians), Math.sin(lat * radians), width * Math.cos(lon * radians)];
}
const grid = [
    ...range(-180, 165, 15).map(lon => range(-90, 90, 3).map(lat => locate(lat, lon))),
    ...range(-75, 75, 15).map(lat => range(-180, 180, 5).map(lon => locate(lat, lon))),
];
const events = places.filter(place => place.dates.length).map(place => locate(place.lat, place.lon));
// Open water in every direction, so at least one of these points faces the viewer.
const waters = [locate(0, -140), locate(28, -45), locate(-25, 80), locate(20, 150), locate(-35, -15), locate(86, 0)];

// Outlines that cross the 180° meridian appear twice in the map. Keep the copy
// that starts at its left edge.
function coastline(): Point[][] {
    return (require('./coast.json') as string)
        .split('Z')
        .filter(ring => ring && !/[ML]-/.test(ring))
        .map(ring =>
            ring
                .slice(1)
                .split('L')
                .map(pair => pair.split(',').map(Number))
                .map(([x, y]) => locate(90 - y / 6, x / 6 - 180)),
        );
}

// Turns are quaternions, so the globe can roll in any direction without getting stuck at a pole.
function unit(turn: number[]) {
    const length = Math.hypot(...turn) || 1;
    return turn.map(n => n / length) as Turn;
}
// Roll the front of the globe down and to the right, in radians.
function roll(down: number, right: number): Turn {
    const angle = Math.hypot(down, right);
    const part = angle && Math.sin(angle / 2) / angle;
    return [Math.cos(angle / 2), down * part, right * part, 0];
}
// Make the second turn, then the first.
function combine([a, b, c, d]: Turn, [w, x, y, z]: Turn) {
    return unit([
        a * w - b * x - c * y - d * z,
        a * x + b * w + c * z - d * y,
        a * y - b * z + c * w + d * x,
        a * z + b * y - c * x + d * w,
    ]);
}

function sphere(cx: number, cy: number, r: number, [w, x, y, z]: Turn) {
    const [xx, xy, xz] = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)];
    const [yx, yy, yz] = [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)];
    const [zx, zy, zz] = [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
    return ([a, b, c]: Point): Point => [
        cx + r * (xx * a + xy * b + xz * c),
        cy - r * (yx * a + yy * b + yz * c),
        zx * a + zy * b + zz * c,
    ];
}
type Projection = ReturnType<typeof sphere>;

function lines(project: Projection) {
    const path = new Path2D();
    for (const line of grid) {
        let drawing = false;
        for (const point of line) {
            const [u, v, z] = project(point);
            if (z > 0) drawing ? path.lineTo(u, v) : path.moveTo(u, v);
            drawing = z > 0;
        }
    }
    return path;
}

// Trace the coastlines that face the viewer. Where an outline passes behind the
// globe, follow the rim to the point where it comes back.
function land(c: Pen, coast: Point[][], project: Projection, x: number, y: number, r: number) {
    const path = new Path2D();
    const bearing = ([u, v]: Point) => Math.atan2(v - y, u - x);
    for (const ring of coast) {
        const points = ring.map(project);
        const first = points.findIndex(p => p[2] > 0);
        if (first < 0) continue;
        let from = points[first],
            start = 0,
            heading = 0,
            turn = 0;
        const sweep = (to: number) => {
            turn += Math.atan2(Math.sin(to - heading), Math.cos(to - heading));
            heading = to;
        };
        path.moveTo(from[0], from[1]);
        for (let i = 1; i <= points.length; i++) {
            const to = points[(first + i) % points.length];
            if (from[2] > 0 !== to[2] > 0) {
                const part = from[2] / (from[2] - to[2]);
                const rim = bearing(from.map((n, axis) => n + (to[axis] - n) * part) as Point);
                if (to[2] > 0) {
                    sweep(rim);
                    path.arc(x, y, r, start, start + turn, turn < 0);
                } else {
                    start = heading = rim;
                    turn = 0;
                }
            }
            if (to[2] > 0) path.lineTo(to[0], to[1]);
            else sweep(bearing(to));
            from = to;
        }
        path.closePath();
    }
    // An outline around the far side of the globe turns land and water inside out.
    const water = waters.map(project).reduce((a, b) => (a[2] > b[2] ? a : b));
    if (c.isPointInPath(path, water[0], water[1], 'evenodd')) {
        path.moveTo(x + r, y);
        path.arc(x, y, r, 0, tau);
    }
    return path;
}

// The orbit is split behind and in front of the glass sphere.
function orbit(c: Pen, p: Ink, x: number, y: number, r: number, t: number, front: boolean) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    c.rotate(-0.38);
    const foil = c.createLinearGradient(-1.4, 0, 1.4, 0.1);
    [p.accent, p.paper, p.accent, p.shine, p.paper, p.accent].forEach((col, i) => foil.addColorStop(i / 5, col));
    for (let line = 0; line < 3; line++) {
        c.strokeStyle = foil;
        c.lineWidth = [0.004, 0.015, 0.003][line];
        c.beginPath();
        c.ellipse(0, 0, 1.43 + line * 0.045, 0.37 + line * 0.03, 0, front ? 0 : Math.PI, front ? Math.PI : tau);
        c.stroke();
    }
    const a = (t * 0.62 + 0.6) % tau;
    if (a < Math.PI === front) star(c, 1.47 * Math.cos(a), 0.4 * Math.sin(a), 0.065, p.paper);
    c.restore();
}

function ocean(c: Pen, p: Ink, x: number, y: number, r: number) {
    c.save();
    c.translate(x, y);
    c.scale(r, r);
    const halo = c.createRadialGradient(0, 0, 0.9, 0, 0, 1.33);
    halo.addColorStop(0, p.mint + 'bd');
    halo.addColorStop(1, p.mint + '00');
    c.fillStyle = halo;
    dot(c, 0, 0, 1.33);
    const sea = c.createRadialGradient(-0.46, -0.57, 0.04, -0.18, -0.15, 1.25);
    [p.mint, p.primary, p.dark, p.deep, p.ink, p.primary].forEach((color, i) =>
        sea.addColorStop([0, 0.21, 0.46, 0.65, 0.81, 1][i], color),
    );
    c.fillStyle = sea;
    dot(c, 0, 0, 1);
    c.strokeStyle = p.soft;
    c.lineWidth = 0.006;
    c.stroke();
    c.restore();
}

// The light stays in place while the land turns beneath it.
function metal(c: Pen, ink: Ink, x: number, y: number, r: number) {
    const sheet = document.createElement('canvas');
    sheet.width = c.canvas.width;
    sheet.height = c.canvas.height;
    const ctx = sheet.getContext('2d');
    const size = 2 * r;
    ctx.translate(x - r, y - r);
    const foil = ctx.createLinearGradient(0, 0, size * 0.78, size);
    [ink.accent, ink.shine, ink.paper, ink.accent, ink.shine, ink.accent, ink.paper, ink.accent].forEach((color, i) =>
        foil.addColorStop([0, 0.14, 0.25, 0.38, 0.5, 0.72, 0.83, 1][i], color),
    );
    // Use a curved highlight and shaded limb on the metallic land mass.
    const light = ctx.createRadialGradient(size * 0.32, size * 0.23, 0, size * 0.48, size * 0.48, size * 0.54);
    light.addColorStop(0, ink.paper + '83');
    light.addColorStop(0.48, ink.accent + '00');
    light.addColorStop(0.79, ink.deep + '32');
    light.addColorStop(0.91, ink.ink + '63');
    light.addColorStop(0.995, ink.shine + 'ee');
    for (const fill of [foil, light]) {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, size, size);
    }
    return c.createPattern(sheet, 'no-repeat');
}

export function mountCover(root: HTMLElement) {
    const city = root.querySelector<HTMLElement>('.skyline');
    const disc = root.querySelector<HTMLElement>('.globe');
    const canvas = disc.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const coast = coastline();
    let raf = 0,
        last = 0,
        visible = false,
        boost = 0;
    let attitude = combine(roll(tilt, 0), roll(0, -0.53));
    // How fast the front rolls right and down, the globe spins around its own
    // axis, and its resting tilt comes back.
    let pace = [0, 0, spin, settle];
    let held = false,
        pointer: number[] = null,
        origin = [0, 0],
        drag = [0, 0];
    let ink: Ink, foil: CanvasPattern;
    function draw(t: number) {
        const n = canvas.width;
        if (!n || !foil) return;
        const x = n / 2,
            r = radius * n;
        const project = sphere(x, x, r, attitude);
        ctx.clearRect(0, 0, n, n);
        orbit(ctx, ink, x, x, r, t, false);
        ocean(ctx, ink, x, x, r);
        ctx.strokeStyle = ink.soft + '68';
        ctx.lineWidth = r * 0.002;
        ctx.stroke(lines(project));
        ctx.save();
        ctx.shadowColor = ink.ink;
        ctx.shadowOffsetY = r * 0.016;
        ctx.shadowBlur = r * 0.017;
        ctx.fillStyle = foil;
        ctx.fill(land(ctx, coast, project, x, x, r), 'evenodd');
        ctx.restore();
        events.forEach((event, i) => {
            const [u, v, z] = project(event);
            if (z > 0.18) star(ctx, u, v, (0.03 + 0.015 * Math.sin(t * 3 + i)) * r, ink.paper);
        });
        orbit(ctx, ink, x, x, r, t, true);
    }
    // The pace to reach. A held globe moves with the pointer. Otherwise the globe
    // rolls away from a nearby mouse, faster the farther the mouse is from the
    // center. The grip fades at the edge of its reach, and the globe recovers.
    function aim(dt: number) {
        if (!pointer) return [0, 0, spin + boost, settle];
        const box = disc.getBoundingClientRect();
        const r = radius * box.width;
        if (held) {
            const [right, down] = drag;
            drag = [0, 0];
            return [right / r / dt, down / r / dt, 0, 0];
        }
        const x = (pointer[0] - box.x - box.width / 2) / r;
        const y = (pointer[1] - box.y - box.height / 2) / r;
        const grip = Math.max(0, Math.min(1, (reach - Math.hypot(x, y)) / 0.3));
        return [-x * haste * grip, -y * haste * grip, spin * (1 - grip) + boost, settle * (1 - grip)];
    }
    function advance(dt: number) {
        const goal = aim(dt);
        // Lag a little behind the pointer, so that every change of speed is smooth.
        const ease = 1 - Math.exp(-dt * (held ? 18 : 4));
        pace = pace.map((speed, i) => speed + (goal[i] - speed) * ease);
        const [right, down, around, back] = pace.map(speed => speed * dt);
        attitude = combine(combine(roll(down, right), attitude), roll(0, -around));
        // Lean toward the resting tilt while the same side stays in front.
        const [w, , y] = combine(roll(-tilt, 0), attitude);
        const rest = combine(roll(tilt, 0), [w, 0, y, 0]);
        attitude = unit(attitude.map((n, i) => n + (rest[i] - n) * back));
    }
    function run(t: number) {
        raf = 0;
        if (!visible || reduced.matches) return;
        if (t - last >= 12) {
            const dt = Math.min(0.06, (t - last) / 1000);
            last = t;
            advance(dt);
            boost *= Math.exp(-dt * 2.4);
            draw(t * 0.001);
        }
        raf = requestAnimationFrame(run);
    }
    function refresh() {
        paintCity(city);
        const w = Math.min(
            1400,
            Math.round(disc.clientWidth * Math.min(2, Math.max(1.5, devicePixelRatio))),
        );
        canvas.width = canvas.height = w;
        ink = palette(root);
        foil = metal(ctx, ink, w / 2, w / 2, radius * w);
        draw(0);
        if (!raf) raf = requestAnimationFrame(run);
    }
    const abort = new AbortController();
    const { signal } = abort;
    const observer = new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        if (visible && !raf) raf = requestAnimationFrame(run);
    });
    const size = new ResizeObserver(refresh);
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, { attributeFilter: ['data-brand-theme'] });
    observer.observe(root);
    size.observe(root);
    reduced.addEventListener('change', refresh, { signal });
    disc.addEventListener(
        'pointerdown',
        event => {
            if (!event.isPrimary || event.button !== 0) return;
            origin = pointer = [event.clientX, event.clientY];
            drag = [0, 0];
            boost = 0;
            held = true;
            disc.setPointerCapture(event.pointerId);
        },
        { signal },
    );
    disc.addEventListener('lostpointercapture', () => (held = false), { signal });
    root.addEventListener(
        'pointermove',
        event => {
            if (!event.isPrimary) return;
            const to = [event.clientX, event.clientY];
            if (held) {
                const [right, down] = [to[0] - pointer[0], to[1] - pointer[1]];
                if (reduced.matches) {
                    const r = radius * disc.clientWidth;
                    attitude = combine(roll(down / r, right / r), attitude);
                    draw(0);
                } else drag = [drag[0] + right, drag[1] + down];
            }
            // A finger can drag the globe, but only a mouse steers it from a distance.
            pointer = held || event.pointerType !== 'touch' ? to : null;
        },
        { signal },
    );
    root.addEventListener('pointerleave', () => (pointer = null), { signal });
    disc.addEventListener(
        'click',
        event => {
            if (event.detail > 0 && Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) > 5) return;
            if (reduced.matches) {
                attitude = combine(attitude, roll(0, -1.6));
                draw(0);
            } else {
                // Spin away from the side that was clicked.
                boost = event.detail > 0 && event.offsetX < disc.clientWidth / 2 ? -4.6 : 4.6;
            }
        },
        { signal },
    );
    window.addEventListener(
        'scroll',
        () => {
            if (visible && !reduced.matches) city.style.setProperty('--travel', window.scrollY + 'px');
        },
        { passive: true, signal },
    );
    return () => {
        observer.disconnect();
        size.disconnect();
        theme.disconnect();
        abort.abort();
        cancelAnimationFrame(raf);
    };
}
