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

const { contours } = require('../../components/community-2026/doris-mark.cjs');

// Positions and normals share a right-handed coordinate system, with Y up.
// A vertex also carries recess shading and a finish (gold, emerald or relief).
const tau = Math.PI * 2;

function curve(steps, a, b, c, d) {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps,
            s = 1 - t;
        return a.map((v, j) => s ** 3 * v + 3 * s * t * (s * b[j] + t * c[j]) + t ** 3 * d[j]);
    });
}

function createTrophy() {
    const vertices = [],
        indices = [];
    function vertex(x, y, z, nx, ny, nz, light, finish = 0) {
        const length = Math.hypot(nx, ny, nz) || 1;
        vertices.push(x, y, z, nx / length, ny / length, nz / length, light, finish);
    }
    // Stitch adjacent rings. The last column wraps back onto the first.
    function surface(rows, cols, sample) {
        const start = vertices.length / 8;
        for (let i = 0; i < rows; i++) {
            for (let j = 0; j < cols; j++) {
                sample(i, j, (tau * j) / cols);
                if (!i) continue;
                const a = start + i * cols + j,
                    b = start + i * cols + ((j + 1) % cols);
                indices.push(a - cols, b - cols, a, a, b - cols, b);
            }
        }
    }

    // Sweep a meridian (radius, height, ambient light) from the foot upward.
    function lathe(profile, flutes = 0) {
        surface(profile.length, flutes ? 160 : 104, (i, j, angle) => {
            const [r, y, light = 1] = profile[i];
            const below = profile[Math.max(0, i - 1)],
                above = profile[Math.min(profile.length - 1, i + 1)];
            const dr = above[0] - below[0],
                dy = above[1] - below[1];
            const ripple = flutes * Math.cos(20 * angle);
            const bearing = angle + Math.atan2(20 * flutes * Math.sin(20 * angle), r);
            vertex(
                (r + ripple) * Math.sin(angle),
                y,
                (r + ripple) * Math.cos(angle),
                dy * Math.sin(bearing),
                -dr,
                dy * Math.cos(bearing),
                light,
            );
        });
    }
    function bead(radius, y, thickness) {
        const ring = Array.from({ length: 15 }, (_, k) => {
            const t = tau * (k / 14 - 0.25);
            return [radius + thickness * Math.cos(t), y + thickness * Math.sin(t), 0.9 + 0.1 * Math.cos(t)];
        });
        lathe(ring);
    }

    // Turned foot with a dark, faceted crystal insert and polished gold rims.
    lathe([
        [0, -1.65, 0.45],
        [0.76, -1.65, 0.5],
        [0.821, -1.642],
        [0.852, -1.624],
        [0.859, -1.6],
        [0.859, -1.59],
        [0.854, -1.511],
        [0.85, -1.49],
        [0.84, -1.48],
        [0.79, -1.464],
        [0, -1.464],
    ]);
    bead(0.842, -1.611, 0.02);
    bead(0.834, -1.487, 0.019);
    const crystal = [
        [0.76, -1.48, 0.5],
        [0.832, -1.403, 0.9],
        [0.785, -1.027, 1],
        [0.723, -0.957, 0.62],
    ];
    const cuts = 20;
    for (let k = 0; k < cuts; k++) {
        const mid = (tau * k) / cuts;
        for (let row = 0; row < crystal.length - 1; row++) {
            const [r0, y0] = crystal[row],
                [r1, y1] = crystal[row + 1];
            const slope = (r0 - r1) / (y1 - y0);
            const p = vertices.length / 8;
            for (const [r, y, light] of [crystal[row], crystal[row + 1]]) {
                for (const side of [-1, 1]) {
                    const a = mid + (side * Math.PI) / cuts;
                    const n = mid + side * 0.029;
                    vertex(
                        r * Math.sin(a),
                        y,
                        r * Math.cos(a),
                        Math.sin(n),
                        slope,
                        Math.cos(n),
                        light * (0.87 + 0.13 * Math.sin(7 * mid)),
                        1,
                    );
                }
            }
            indices.push(p, p + 1, p + 2, p + 2, p + 1, p + 3);
        }
    }
    lathe([
        [0, -0.979],
        [0.72, -0.979],
        [0.746, -0.968],
        [0.746, -0.95],
        [0.723, -0.897],
        [0.697, -0.878],
        [0.598, -0.865, 0.82],
        [0.563, -0.844],
        [0.545, -0.795],
        [0.522, -0.774],
        [0.48, -0.761],
        [0, -0.758, 0.62],
    ]);
    bead(0.72, -0.91, 0.022);
    bead(0.51, -0.777, 0.03);
    lathe(curve(22, [0.49, -0.773, 0.84], [0.192, -0.69, 1], [0.143, -0.397, 1], [0.342, -0.257, 0.76]), 0.009);
    bead(0.332, -0.259, 0.041);
    lathe([
        [0, -0.263],
        [0.32, -0.263],
        [0.37, -0.221],
        [0.425, -0.196],
        [0.445, -0.172],
        [0.449, -0.145],
        [0.421, -0.112],
        [0, -0.1],
    ]);
    bead(0.427, -0.155, 0.027);

    // Return along the inner wall to give the rolled mouth a real opening.
    const bowl = curve(42, [0.378, -0.139, 0.75], [1.122, 0.096, 0.84], [1.03, 0.985, 1.18], [1.07, 1.408, 0.75]);
    lathe([
        [0, -0.139, 0.45],
        ...bowl,
        [1.09, 1.455, 0.73],
        [1.134, 1.49],
        [1.153, 1.518],
        [1.155, 1.55],
        [1.139, 1.583],
        [1.105, 1.601],
        [1.051, 1.594],
        [1.021, 1.569],
        [1.012, 1.524, 0.84],
        [1.009, 1.491, 0.83],
        ...bowl
            .slice()
            .reverse()
            .map(([r, y]) => [r - 0.064, y, 0.31 + (0.49 * y) / 1.41]),
        [0, -0.08, 0.32],
    ]);
    bead(1.065, 1.423, 0.018);

    // The two rolled handles curl inward at the top and flare into the bowl.
    const handle = [
        ...curve(16, [1.246, 1.044, 0.012], [1.181, 1.011, 0.046], [1.167, 1.175, 0.052], [1.272, 1.169, 0.056]),
        ...curve(16, [1.272, 1.169, 0.056], [1.465, 1.161, 0.061], [1.323, 0.91, 0.065], [1.18, 0.99, 0.07]).slice(1),
        ...curve(19, [1.18, 0.99, 0.07], [0.98, 1.11, 0.079], [1.148, 1.493, 0.103], [1.424, 1.417, 0.102]).slice(1),
        ...curve(22, [1.424, 1.417, 0.102], [1.76, 1.325, 0.125], [1.743, 0.949, 0.115], [1.493, 0.707, 0.081]).slice(
            1,
        ),
        ...curve(26, [1.493, 0.707, 0.081], [1.223, 0.44, 0.066], [0.895, 0.39, 0.04], [0.826, 0.107, 0.065]).slice(1),
        ...curve(16, [0.826, 0.107, 0.065], [0.766, -0.013, 0.074], [0.632, 0.055, 0.113], [0.615, 0.126, 0.106]).slice(
            1,
        ),
    ];
    for (const sign of [-1, 1]) {
        surface(handle.length, 24, (i, j, a) => {
            const [x, y, r] = handle[i];
            const lo = handle[Math.max(0, i - 1)],
                hi = handle[Math.min(handle.length - 1, i + 1)];
            const dx = hi[0] - lo[0],
                dy = hi[1] - lo[1],
                len = Math.hypot(dx, dy);
            const nx = dy / len,
                ny = -dx / len;
            const offset = r * Math.cos(a);
            const b = a + 0.12 * Math.sin(4 * a);
            vertex(
                sign * (x + nx * offset),
                y + ny * offset,
                r * Math.sin(a),
                sign * nx * Math.cos(b),
                ny * Math.cos(b),
                Math.sin(b),
                0.93,
            );
        });
    }

    // Raised Doris mark. Follow the bowl curvature even across the faces of
    // the three strokes, so their edges meet the cup at every viewing angle.
    function relief(outline) {
        const edge = [];
        for (let i = 0; i < outline.length; i++) {
            const p = outline[i],
                next = outline[(i + 1) % outline.length];
            const count = Math.ceil(Math.hypot(next[0] - p[0], next[1] - p[1]) / 4);
            for (let j = 0; j < count; j++) edge.push(p.map((v, d) => v + ((next[d] - v) * j) / count));
        }
        const center = [0, 1].map(d => edge.reduce((sum, p) => sum + p[d], 0) / edge.length);
        const layers = [
            [1.04, -0.006, 0.32],
            [1.04, 0.024, 0.33],
            [1, 0.048, 0.81],
            [0.92, 0.062, 1.06],
            [0.92, 0.062, 1],
            [0.85, 0.064, 1],
            [0.6, 0.066, 1],
            [0.3, 0.068, 1],
            [0, 0.069, 1],
        ];
        surface(layers.length, edge.length, (i, j) => {
            const [scale, lift, light] = layers[i];
            const x = (center[0] + scale * (edge[j][0] - center[0])) * 0.014;
            const y = 0.789 - (center[1] + scale * (edge[j][1] - center[1])) * 0.014;
            const k = bowl.findIndex(p => p[1] >= y);
            const [r0, y0] = bowl[k - 1],
                [r1, y1] = bowl[k];
            const r = r0 + ((y - y0) * (r1 - r0)) / (y1 - y0),
                z = Math.sqrt(r * r - x * x);
            const slope = (bowl[k + 1][0] - bowl[k - 1][0]) / (bowl[k + 1][1] - bowl[k - 1][1]);
            const a = edge[(j + edge.length - 1) % edge.length],
                b = edge[(j + 1) % edge.length];
            const dx = b[0] - a[0],
                dy = b[1] - a[1],
                bevel = [2, 2, 0.85, 0.3][i] || 0;
            const fac = bevel / Math.hypot(dx, dy);
            vertex(x, y, z + lift, x / r + dy * fac, -slope + dx * fac, z / r, light, i < 4 ? 0 : 2);
        });
    }
    contours.forEach(relief);
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

module.exports = { createTrophy };
