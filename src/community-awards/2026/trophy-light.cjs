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

// Analytic studio reflections. Index the finish by the view-space normal:
// the highlights stay with the lights when a handle turns through them.
const size = 256;
// The second column projects the stem's up axis. The wide handles need
// extra room sooner when banking sideways than when tipping toward us.
function span(matrix) {
    const bank = Math.abs(matrix[3]);
    const tilt = Math.sqrt(Math.max(0, 1 - matrix[4] ** 2));
    return 1.99 + Math.min(0.25, Math.max(0, (bank - 0.14) * 0.75, (tilt - 0.26) * 0.6));
}
const initial = { yaw: -0.055, pitch: 0.19, bank: -0.105 };

// Soft light panels in the cylindrical studio around the trophy.
const panels = [
    [-2.72, 0.32, 1.0],
    [-1.95, 0.11, 0.85],
    [-1.42, 0.36, 1.27],
    [-0.79, 0.075, 0.66],
    [-0.47, 0.24, 0.48],
    [0.17, 0.16, 0.75],
    [0.94, 0.4, 1.35],
    [1.55, 0.095, 1.25],
    [2.12, 0.21, 0.9],
    [2.92, 0.12, 1.2],
];
function lights() {
    const colors = new Uint8ClampedArray(size * size * 4 * 3);
    const plane = size * size * 4;
    for (let j = 0; j < size; j++) {
        const y = ((j + 0.5) / size) * 2 - 1;
        for (let i = 0; i < size; i++) {
            const x = ((i + 0.5) / size) * 2 - 1;
            const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
            const a = Math.atan2(2 * x * z, 2 * z * z - 1);
            const h = 2 * y * z;
            let panel = 0;
            for (const [mid, width, brightness] of panels) {
                const d = (a - mid) / width;
                panel += brightness / (1 + d * d * d * d);
            }
            const band = (v, w) => 1 / (1 + ((h - v) / w) ** 4);
            const floor = band(-0.73 + 0.19 * x, 0.13);
            const sky = band(0.7 - 0.22 * x, 0.27);
            const flash = band(0.22 + x * 0.48, 0.047);
            const edge = (1 - z) ** 5;
            const horizon = Math.max(0, 1 - h * h);
            const key = panel * (0.65 + 0.25 * h) + sky * 0.52 + floor * 0.44 + flash * (0.09 + 0.2 * panel);
            const l =
                0.14 +
                0.075 * h +
                horizon * (key + 0.1 * Math.cos(4 * a + 4 * h)) +
                (1 - horizon) * (0.43 + 0.28 * h) +
                edge * 0.74;
            const offset = (j * size + i) * 4;
            const color = (k, r, g, b) => {
                const pos = offset + k * plane;
                colors[pos] = r;
                colors[pos + 1] = g;
                colors[pos + 2] = b;
                colors[pos + 3] = 255;
            };
            // Warm metal, deep green cut glass, and satin gold on the relief.
            color(0, 48 + 311 * l, 11 + 199 * l + 13 * l * l, 2 + 40 * l + 180 * Math.max(0, l - 0.62) ** 1.38);
            const light = Math.max(0, l - 0.76);
            color(1, 1 + light * 96, 12 + 124 * l * l + 44 * floor, 8 + 72 * l * l + 42 * light);
            const satin = 0.665 - 0.045 * x + 0.16 * h + 0.13 * key + 0.56 * band(-0.42 + x * 0.95, 0.136);
            color(2, 396 * satin, 223 * satin, 7 + 116 * satin * satin * satin);
        }
    }
    return colors;
}

module.exports = { size, span, initial, lights };
