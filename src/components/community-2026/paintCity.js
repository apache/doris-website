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

/**
 * Minification can turn six-digit colors into #000 or gold. Canvas serializes
 * opaque sRGB colors back to #rrggbb for channel mixing and alpha suffixes.
 * @param {Element} root
 * @param {CanvasRenderingContext2D} ctx
 * @returns {(name: string) => string}
 */
export function canvasBrandColors(root, ctx) {
    const css = getComputedStyle(root);
    return name => {
        const previous = ctx.fillStyle;
        ctx.fillStyle = css.getPropertyValue('--brand-' + name).trim();
        const hex = ctx.fillStyle;
        ctx.fillStyle = previous;
        return hex;
    };
}

export function paintCity(root, maxRatio = 2) {
    const w = root.clientWidth,
        h = root.clientHeight;
    if (!w || !h) return;
    const small = root.classList.contains('reprise');
    const ratio = Math.min(maxRatio, window.devicePixelRatio, 2800 / w);
    const compact = w < 761;
    const k = Math.min(1.45, Math.max(0.65, w / 1500), h / (small ? 390 : 760));
    const height = small ? 0.77 : 1;
    let seed = 4375;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    const tau = Math.PI * 2;
    function canvas(name, tall) {
        const el = root.querySelector('[data-art="' + name + '"]');
        el.width = w * ratio;
        el.height = tall * ratio;
        el.style.height = tall + 'px';
        const c = el.getContext('2d');
        c.scale(ratio, ratio);
        return c;
    }
    const sky = canvas('bursts', h);
    const token = canvasBrandColors(root, sky);
    const dark = token('primary-darkest'),
        deep = token('primary-darker'),
        acid = token('primary-glow'),
        light = token('primary-muted'),
        footer = token('footer');
    function dot(c, x, y, size, color, opacity) {
        c.fillStyle = color;
        c.globalAlpha = opacity;
        c.beginPath();
        c.arc(x, y, size, 0, tau);
        c.fill();
    }
    function burst(x, y, r, color, intensity = 1) {
        const c = sky;
        c.save();
        c.translate(x, y);
        const glow = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.15);
        glow.addColorStop(0, color + '7a');
        glow.addColorStop(0.12, color + '2c');
        glow.addColorStop(1, color + '00');
        c.fillStyle = glow;
        c.globalAlpha = 0.5 * intensity;
        c.fillRect(-r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
        for (let i = 0; i < 122; i++) {
            const angle = (i * tau) / 122 + rand() * 0.16,
                rad = r * (0.26 + 0.76 * Math.sqrt(rand()));
            const dx = rad * Math.cos(angle),
                dy = rad * Math.sin(angle),
                start = 0.07 + 0.51 * rand(),
                drift = (rand() - 0.5) * 0.14;
            const power = (0.22 + 0.78 * rand()) * intensity,
                end = 0.66 + 0.4 * rand();
            const point = t => [dx * t + t * t * r * drift, dy * t + r * t * t * 0.18];
            const [ax, ay] = point(start),
                [bx, by] = point(end);
            if (Math.abs(ax - bx) + Math.abs(ay - by) < 1) continue;
            const line = c.createLinearGradient(ax, ay, bx, by);
            line.addColorStop(0, color + '00');
            line.addColorStop(0.65, color + 'f0');
            line.addColorStop(1, color + '00');
            c.globalAlpha = power;
            c.lineWidth = (0.45 + rand() * 0.95) * k;
            c.strokeStyle = line;
            c.beginPath();
            c.moveTo(ax, ay);
            for (let t = start; t < end; t += 0.05) c.lineTo(...point(t));
            c.stroke();
            for (let j = 0; j < 7; j++) {
                const [px, py] = point(0.32 + rand() * 0.73);
                dot(c, px + (rand() - 0.5) * 4, py + (rand() - 0.5) * 4, rand() * 1.55 * k, color, rand() * power);
            }
            const [sx, sy] = point(0.8 + rand() * 0.26);
            if (i % 3 === 0) dot(c, sx, sy, (0.9 + rand() * 1.35) * k, '#fff9cd', power);
        }
        c.restore();
    }
    if (small) {
        burst(w * 0.1, h * 0.32, 155 * k, '#ffe397', 0.86);
        burst(w * 0.91, h * 0.24, 206 * k, light, 0.85);
    } else if (compact) {
        burst(0.005 * w, 0.135 * h, 175 * k, '#ffdf87', 0.63);
        burst(0.98 * w, 0.47 * h, 172 * k, '#ffe793', 0.92);
        burst(0.09 * w, 0.68 * h, 131 * k, light, 0.91);
    } else {
        burst(w * 0.034, h * 0.28, 184 * k, '#ffe99e', 0.53);
        burst(w * 0.943, h * 0.17, 212 * k, '#ffdd80', 0.96);
        burst(w * 0.538, h * 0.16, 124 * k, light, 0.68);
        burst(w * 0.44, h * 0.73, 86 * k, '#fff5aa', 0.78);
        burst(w * 0.9, h * 0.64, 155 * k, light, 0.76);
    }
    for (let i = 0; i < w * 0.33; i++) {
        const x = rand() * w,
            y = rand() * h;
        dot(sky, x, y, (0.25 + rand() * 1.1) * k, rand() < 0.45 ? light : '#fff9ce', 0.2 + rand() * 0.6);
    }
    for (const [level, name] of ['far', 'middle', 'near'].entries()) {
        const scale = k * height;
        const m = compact ? 0.8 : 1;
        // Leave room for the tallest tower, its crown and antenna, not a
        // full-height transparent buffer above every mobile skyline.
        const H = Math.ceil(Math.min(h * 0.61, 420, 330 * scale * m + 4));
        const ctx = canvas(name, H);
        ctx.translate(0, H - 1);
        const tint = [deep, dark, footer][level];
        const ink = ['#fff8a7', '#ffd264', '#ffe58e'][level];
        const pane = [light, acid, light][level];
        const col = ctx.createLinearGradient(0, -250 * k, 0, 10);
        col.addColorStop(0, [deep, dark, dark][level]);
        col.addColorStop(1, [dark, dark, footer][level]);
        const backdrop = [0.16, 0.3, 0.6][level];
        function rect(x, y, ww, hh, color = col, alpha = 1) {
            ctx.globalAlpha = alpha;
            ctx.fillStyle = color;
            ctx.fillRect(x, y, ww, hh);
        }
        function tower(x, bw, bh, special = 0) {
            const top = -bh,
                edge = Math.max(1, bw * 0.22);
            rect(x, top, bw, bh + 2);
            rect(x, top, edge, bh, light, 0.087);
            rect(x, top, bw, 1, light, 0.36);
            if (special === 1 || special === 2) {
                let step = 0;
                for (let j = 0; j < 3; j++) {
                    const rh = (9 + rand() * 13) * scale;
                    step += rh;
                    rect(x + (j + 1) * bw * 0.108, top - step, bw * (1 - (j + 1) * 0.216), rh + 1);
                    rect(x + (j + 1) * bw * 0.108, top - step, bw * (1 - (j + 1) * 0.216), 1.1, ink, 0.51);
                }
                rect(x + bw * 0.5, top - step - 24 * scale, 1, 25 * scale);
                dot(ctx, x + bw * 0.5, top - step - 24 * scale, 1.4, ink, 0.9);
            } else if (special === 3) {
                rect(x + 0.2 * bw, top - 6 * scale, bw * 0.62, 6 * scale + 1);
                rect(x + 0.72 * bw, top - 13 * scale, 1.4, 14 * scale);
            }
            const by = level === 2 ? 7 : 5;
            const stride = Math.max(3.2, by * scale),
                wide = rand();
            const lighting = rand();
            for (let r = top + 4; r < -1; r += stride) {
                if (wide > 0.82 && rand() > 0.7) {
                    rect(x + 3, r, bw - 6, 1.1, light, 0.2 + rand() * 0.24);
                } else {
                    for (let xx = x + 2.6; xx < x + bw - 2; xx += stride) {
                        if (rand() < 0.09 + lighting * 0.26)
                            rect(
                                xx,
                                r,
                                stride * 0.35,
                                stride * 0.39,
                                rand() > 0.36 ? pane : ink,
                                0.23 + rand() * backdrop,
                            );
                    }
                }
            }
        }
        let x = 0;
        while (x < w + 1) {
            const bw = Math.ceil((10 + rand() * 31 + level * 4) * scale);
            const left = Math.pow(Math.abs((2 * x) / w - 1), 3);
            const bh = (65 + rand() ** 1.4 * [88, 77, 75][level] + left * 76) * scale * m;
            tower(x, bw, bh, rand() > 0.75 ? 3 : 0);
            x += bw - 1;
        }
        if (level === 0) {
            for (const [at, bar, ht] of [
                [0.014, 37, 233],
                [0.186, 26, 140],
                [0.585, 30, 192],
                [0.614, 36, 146],
                [0.94, 39, 223],
            ]) {
                tower(w * at, bar * scale, ht * scale * m, 1);
            }
        }
        if (level === 1 && !small) {
            // Keep the main span in place and continue the bridge past both
            // canvas edges, including on wide screens where height limits scale.
            ctx.save();
            const center = w * (compact ? 0.24 : 0.412);
            const unit = scale * m;
            ctx.translate(center, -107 * scale);
            ctx.scale(unit, unit);
            const span = compact ? 225 : 338;
            const first = Math.floor(-center / (unit * span) + 0.5);
            const last = Math.ceil((w - center) / (unit * span) + 0.5);
            const towerX = i => span * (i - 0.5);
            for (let t = first; t < last; t++) {
                const left = towerX(t);
                ctx.globalAlpha = 0.82;
                ctx.strokeStyle = tint;
                ctx.lineWidth = 2.4;
                ctx.beginPath();
                ctx.moveTo(left, -86);
                ctx.quadraticCurveTo(left + span * 0.5, 54, left + span, -86);
                ctx.stroke();
                for (let i = 1; i < 27; i++) {
                    const a = i / 27,
                        dy = 86 - 280 * a * (1 - a);
                    rect(left + span * a, -dy, 1.6, dy, tint, 0.8);
                    dot(ctx, left + span * a, -dy, 1.28, ink, 0.82);
                }
            }
            for (let t = first; t <= last; t++) {
                const x = towerX(t);
                for (const d of [-1, 1]) rect(x + d * 6 - 2.5, -94, 5, 215, tint);
                for (let j = 0; j < 6; j++) rect(x - 6, -85 + j * 16, 12, 3, tint);
                dot(ctx, x - 6, -96, 2, ink, 0.95);
                dot(ctx, x + 6, -96, 2, ink, 0.95);
            }
            const deckWidth = towerX(last) - towerX(first);
            rect(towerX(first), 0, deckWidth, 13, tint);
            rect(towerX(first), 0, deckWidth, 1.7, ink, 0.67);
            ctx.restore();
            tower(w * 0.955, 42 * scale, 220 * scale * m, 2);
            tower(w * 0.049, 38 * scale, 171 * scale * m, 2);
        }
        ctx.globalAlpha = 1;
    }
    // A pleated gold and emerald streamer is the foremost occluding plane.
    const rh = Math.max(125, Math.round(Math.min(294, h * (compact ? 0.24 : 0.34))));
    const fabric = canvas('silk', rh);
    const ribbon = (a, b, c, d, colors, glints) => {
        const f = fabric;
        const swatch = f.createLinearGradient(0, 0, w, rh * 0.22);
        colors.forEach((item, i) => swatch.addColorStop(i / (colors.length - 1), item));
        const edge = () => {
            f.beginPath();
            f.moveTo(-1, rh * a);
            f.bezierCurveTo(w * 0.29, rh * b, w * 0.76, rh * c, w + 1, rh * d);
        };
        edge();
        f.lineTo(w + 1, rh + 1);
        f.lineTo(-1, rh + 1);
        f.closePath();
        f.fillStyle = swatch;
        f.fill();
        f.save();
        f.clip();
        for (let j = 0; j < glints; j++) {
            f.save();
            f.translate(0, j * 3 + 1);
            edge();
            f.strokeStyle = inkColor(j);
            f.globalAlpha = j === 0 ? 0.85 : 0.24 * (1 - j / glints);
            f.lineWidth = j === 0 ? 1.6 : 0.8;
            f.stroke();
            f.restore();
        }
        f.restore();
    };
    function inkColor(i) {
        return i === 0 ? '#fff2a0' : light;
    }
    ribbon(0.06, 0.64, 0.8, 0.33, [deep, dark, deep, acid, deep], 12);
    ribbon(0.45, 0.9, 0.28, 0.06, [dark, deep, deep, dark, deep], 15);
    ribbon(0.28, 0.87, 0.56, 0.18, ['#b86a0b', '#fff6b6', '#fbc750', '#af640a', '#ffe79e', '#eaa827', '#fff8c0'], 1);
    ribbon(0.37, 0.93, 0.52, 0.31, [dark, deep, dark, deep, dark], 22);
    ribbon(0.57, 0.3, 1.24, 0.52, [dark, footer, dark], 12);
    ribbon(0.79, 0.98, 0.37, 0.68, [deep, dark, dark, deep, dark], 1);
}
