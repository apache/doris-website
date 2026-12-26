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
import { mountParallax } from '../../components/community-2026/parallax';
import { mountSpin } from '../../components/community-2026/spin';
import { contours } from '../../components/community-2026/doris-mark.cjs';
import { paintCity } from '../../components/community-2026/paintCity';
import places from './places.json';

const tau = Math.PI * 2;
const radians = tau / 360;
const radius = 0.322; // Size of the globe, as a share of its canvas
type Point = [number, number, number];
type Ink = ReturnType<typeof palette>;
type Pen = CanvasRenderingContext2D;
function palette(el: HTMLElement) {
    const css = getComputedStyle(el);
    const token = (name: string) => css.getPropertyValue('--brand-' + name).trim();
    return {
        mark: token('doris-mark'),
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
function coastline() {
    return (require('./coast.json') as string)
        .split('Z')
        .filter(ring => ring && !/[ML]-/.test(ring))
        .map(ring =>
            ring
                .slice(1)
                .split('L')
                .map(pair => pair.split(',').map(Number))
                .map(([x, y]) => locate(90 - y / 6, x / 6 - 180)),
        )
        .map(ring => ({ ring, points: ring.map((): Point => [0, 0, 0]) }));
}

function sphere(cx: number, cy: number, r: number, matrix: Float32Array) {
    const [xx, yx, zx, xy, yy, zy, xz, yz, zz] = matrix;
    // Write into reusable screen coordinates. A frame projects over 7,000
    // points, so returning a new array for each one creates frequent GC work.
    return (point: Point, out: Point) => {
        const a = point[0],
            b = point[1],
            c = point[2];
        out[0] = cx + r * (xx * a + xy * b + xz * c);
        out[1] = cy - r * (yx * a + yy * b + yz * c);
        out[2] = zx * a + zy * b + zz * c;
    };
}
type Projection = ReturnType<typeof sphere>;

function lines(project: Projection) {
    const path = new Path2D();
    const screen: Point = [0, 0, 0];
    for (const line of grid) {
        let drawing = false;
        for (const point of line) {
            project(point, screen);
            const [u, v, z] = screen;
            if (z > 0) drawing ? path.lineTo(u, v) : path.moveTo(u, v);
            drawing = z > 0;
        }
    }
    return path;
}

// Trace the coastlines that face the viewer. Where an outline passes behind the
// globe, follow the rim to the point where it comes back.
function land(c: Pen, coast: ReturnType<typeof coastline>, project: Projection, x: number, y: number, r: number) {
    const path = new Path2D();
    for (const { ring, points } of coast) {
        let first = -1;
        for (let i = 0; i < ring.length; i++) {
            project(ring[i], points[i]);
            if (first < 0 && points[i][2] > 0) first = i;
        }
        if (first < 0) continue;
        let from = points[first],
            start = 0,
            heading = 0,
            turn = 0;
        const sweep = (to: number) => {
            const delta = to - heading;
            turn += delta > Math.PI ? delta - tau : delta < -Math.PI ? delta + tau : delta;
            heading = to;
        };
        path.moveTo(from[0], from[1]);
        for (let i = 1; i <= points.length; i++) {
            const to = points[(first + i) % points.length];
            if (from[2] > 0 !== to[2] > 0) {
                const part = from[2] / (from[2] - to[2]);
                const rim = Math.atan2(
                    from[1] + (to[1] - from[1]) * part - y,
                    from[0] + (to[0] - from[0]) * part - x,
                );
                if (to[2] > 0) {
                    sweep(rim);
                    path.arc(x, y, r, start, start + turn, turn < 0);
                } else {
                    start = heading = rim;
                    turn = 0;
                }
            }
            if (to[2] > 0) path.lineTo(to[0], to[1]);
            else sweep(Math.atan2(to[1] - y, to[0] - x));
            from = to;
        }
        path.closePath();
    }
    // An outline around the far side of the globe turns land and water inside out.
    const water: Point = [0, 0, -Infinity];
    const sample: Point = [0, 0, 0];
    for (const position of waters) {
        project(position, sample);
        if (sample[2] > water[2]) {
            water[0] = sample[0];
            water[1] = sample[1];
            water[2] = sample[2];
        }
    }
    if (c.isPointInPath(path, water[0], water[1], 'evenodd')) {
        path.moveTo(x + r, y);
        path.arc(x, y, r, 0, tau);
    }
    return path;
}

// Project a solid extrusion of the same three contours used on the trophy.
// Keep its face toward the viewer as it banks around the ends of the orbit.
function satellite(c: Pen, p: Ink, a: number) {
    const yaw = 0.54 * Math.cos(a + 0.2);
    const pitch = 0.32 + 0.11 * Math.sin(2 * a);
    const cy = Math.cos(yaw),
        sy = Math.sin(yaw);
    const cp = Math.cos(pitch),
        sp = Math.sin(pitch);
    const size = (0.255 + 0.04 * Math.sin(a)) / 81;
    c.translate(1.47 * Math.cos(a), 0.4 * Math.sin(a));
    c.rotate(0.38 + 0.16 * Math.sin(2 * a));
    c.scale(size, size);
    // Project the front plane. In this basis all points on the rear plane
    // are displaced by the same projected thickness.
    c.transform(cy, sy * sp, 0, cp, 0, 0);
    const depth = 15;
    const dx = (-depth * sy) / cy,
        dy = (depth * sp) / (cy * cp);
    c.translate(-dx / 2, -dy / 2);
    c.lineJoin = 'round';
    // Shade the official mark itself, independent of the current site palette.
    const shine = c.createLinearGradient(-20, -35, 16, 38);
    shine.addColorStop(0, p.paper + '64');
    shine.addColorStop(0.25, p.paper + '00');
    shine.addColorStop(0.5 + sy * 0.24, p.paper + '48');
    shine.addColorStop(0.69, p.paper + '00');
    shine.addColorStop(1, p.ink + '24');
    const side = c.createLinearGradient(-28, -20, 26, 10);
    side.addColorStop(0, p.ink + 'b0');
    side.addColorStop(0.45, p.ink + '50');
    side.addColorStop(0.7, p.ink + 'c0');
    side.addColorStop(1, p.ink + '62');

    const face = new Path2D();
    const sides = new Path2D();
    for (const outline of contours) {
        face.moveTo(outline[0][0], outline[0][1]);
        for (let i = 0; i < outline.length; i++) {
            const [x, y] = outline[i],
                [u, v] = outline[(i + 1) % outline.length];
            face.lineTo(u, v);
            if ((u - x) * dy >= (v - y) * dx) continue;
            sides.moveTo(x, y);
            sides.lineTo(u, v);
            sides.lineTo(u + dx, v + dy);
            sides.lineTo(x + dx, y + dy);
            sides.closePath();
        }
        face.closePath();
    }
    c.lineWidth = 2.8;
    c.strokeStyle = p.ink;
    c.stroke(sides);
    c.fillStyle = p.mark;
    c.fill(sides);
    c.fillStyle = side;
    c.fill(sides);
    c.stroke(face);
    c.fillStyle = p.mark;
    c.fill(face);
    c.fillStyle = shine;
    c.fill(face);
    c.lineWidth = 2;
    c.strokeStyle = p.paper;
    c.stroke(face);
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
    if ((a < Math.PI) === front) satellite(c, p, a);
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
    const size = 2 * r;
    sheet.width = sheet.height = Math.ceil(size);
    const ctx = sheet.getContext('2d');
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
    const pattern = c.createPattern(sheet, 'no-repeat');
    pattern.setTransform(new DOMMatrix().translate(x - r, y - r));
    return pattern;
}

export function mountCover(root: HTMLElement) {
    const city = root.querySelector<HTMLElement>('.skyline');
    const disc = root.querySelector<HTMLElement>('.globe');
    const canvas = disc.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    let compact = false;
    const coast = coastline();
    const sea = document.createElement('canvas');
    const spark = document.createElement('canvas');
    spark.width = spark.height = 64;
    const point: Point = [0, 0, 0];
    const controller = new AbortController();
    let ink: Ink, foil: CanvasPattern;
    let skyKey = '',
        globeKey = '';

    function resize(isCompact: boolean) {
        compact = isCompact;
        const theme = document.documentElement.dataset.brandTheme;
        const sky = [city.clientWidth, city.clientHeight, devicePixelRatio, theme].join('/');
        const n = Math.min(1080, Math.round(disc.clientWidth * Math.min(compact ? 1.5 : 1.75, devicePixelRatio)));
        const globe = n + '/' + theme;
        if (sky !== skyKey) {
            skyKey = sky;
            paintCity(city, 1.5);
        }
        if (!n || globe === globeKey) return;
        globeKey = globe;
        if (canvas.width !== n || canvas.height !== n) canvas.width = canvas.height = n;
        ink = palette(root);
        const r = radius * n;
        foil = metal(ctx, ink, n / 2, n / 2, r);
        // The lighting and the glow of each city marker don't change with rotation.
        sea.width = sea.height = Math.ceil(r * 2.68);
        ocean(sea.getContext('2d'), ink, sea.width / 2, sea.height / 2, r);
        const light = spark.getContext('2d');
        light.clearRect(0, 0, 64, 64);
        star(light, 32, 32, 18, ink.paper);
    }

    function draw(matrix: Float32Array, t: number) {
        if (!foil) return;
        const n = canvas.width,
            x = n / 2,
            r = radius * n;
        const project = sphere(x, x, r, matrix);
        ctx.clearRect(0, 0, n, n);
        orbit(ctx, ink, x, x, r, t, false);
        ctx.drawImage(sea, x - sea.width / 2, x - sea.height / 2);
        ctx.strokeStyle = ink.soft + '68';
        ctx.lineWidth = r * 0.002;
        ctx.stroke(lines(project));
        ctx.save();
        ctx.shadowColor = ink.ink;
        ctx.shadowOffsetY = r * 0.016;
        ctx.shadowBlur = compact ? 0 : r * 0.012;
        ctx.fillStyle = foil;
        ctx.fill(land(ctx, coast, project, x, x, r), 'evenodd');
        ctx.restore();
        for (let i = 0; i < events.length; i++) {
            project(events[i], point);
            if (point[2] <= 0.18) continue;
            const size = (0.03 + 0.015 * Math.sin(t * 3 + i)) * r * (64 / 18);
            ctx.drawImage(spark, point[0] - size / 2, point[1] - size / 2, size, size);
        }
        orbit(ctx, ink, x, x, r, t, true);
    }

    mountParallax(root, controller.signal);
    const refresh = mountSpin(
        root,
        disc,
        { initial: { yaw: -0.53, pitch: 0.32 }, radius, resize, draw },
        controller.signal,
    );
    const theme = new MutationObserver(refresh);
    theme.observe(document.documentElement, { attributeFilter: ['data-brand-theme'] });
    return () => {
        theme.disconnect();
        controller.abort();
    };
}
