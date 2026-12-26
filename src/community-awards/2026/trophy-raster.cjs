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

// A depth-buffered renderer for previews and browsers without WebGL.
// Use the same mesh, orientation and studio lighting as the GPU renderer.
const { size, span } = require('./trophy-light.cjs');

function rasterizer({ vertices, indices }, colors, width) {
    const pixels = new Uint8ClampedArray(width * width * 4);
    const depths = new Float32Array(width * width);
    const view = new Float32Array(vertices.length);
    return m => {
        const scale = width / (span(m) * 2);
        pixels.fill(0);
        depths.fill(-Infinity);
        for (let i = 0; i < vertices.length; i += 8) {
            const x = vertices[i],
                y = vertices[i + 1],
                z = vertices[i + 2];
            view[i] = width / 2 + scale * (m[0] * x + m[3] * y + m[6] * z);
            view[i + 1] = width / 2 - scale * (m[1] * x + m[4] * y + m[7] * z);
            view[i + 2] = m[2] * x + m[5] * y + m[8] * z;
            const a = vertices[i + 3],
                b = vertices[i + 4],
                c = vertices[i + 5];
            view[i + 3] = m[0] * a + m[3] * b + m[6] * c;
            view[i + 4] = m[1] * a + m[4] * b + m[7] * c;
            view[i + 5] = m[2] * a + m[5] * b + m[8] * c;
        }
        for (let i = 0; i < indices.length; i += 3) {
            const a = indices[i] * 8,
                b = indices[i + 1] * 8,
                c = indices[i + 2] * 8;
            const x = view[a],
                y = view[a + 1],
                bx = view[b] - x,
                by = view[b + 1] - y,
                cx = view[c] - x,
                cy = view[c + 1] - y;
            const det = bx * cy - by * cx;
            if (Math.abs(det) < 0.0001) continue;
            const top = Math.max(0, Math.floor(y + Math.min(0, by, cy)));
            const bottom = Math.min(width, Math.ceil(y + Math.max(0, by, cy)));
            const left = Math.max(0, Math.floor(x + Math.min(0, bx, cx)));
            const right = Math.min(width, Math.ceil(x + Math.max(0, bx, cx)));
            const finish = vertices[a + 7];
            for (let v = top; v < bottom; v++) {
                const dy = v + 0.5 - y;
                for (let u = left; u < right; u++) {
                    const dx = u + 0.5 - x;
                    const t = (dx * cy - dy * cx) / det,
                        s = (bx * dy - by * dx) / det,
                        w = 1 - t - s;
                    if (t < 0 || s < 0 || w < 0) continue;
                    const pos = v * width + u;
                    const z = w * view[a + 2] + t * view[b + 2] + s * view[c + 2];
                    if (z <= depths[pos]) continue;
                    depths[pos] = z;
                    const nx = w * view[a + 3] + t * view[b + 3] + s * view[c + 3];
                    const ny = w * view[a + 4] + t * view[b + 4] + s * view[c + 4];
                    const nz = w * view[a + 5] + t * view[b + 5] + s * view[c + 5];
                    const f = ((size - 1) * 0.5) / Math.sqrt(nx * nx + ny * ny + nz * nz);
                    const texel =
                        4 * (size * (size * finish + Math.floor(size / 2 + ny * f)) + Math.floor(size / 2 + nx * f));
                    const light = w * vertices[a + 6] + t * vertices[b + 6] + s * vertices[c + 6];
                    pixels[pos * 4] = colors[texel] * light;
                    pixels[pos * 4 + 1] = colors[texel + 1] * light;
                    pixels[pos * 4 + 2] = colors[texel + 2] * light;
                    pixels[pos * 4 + 3] = 255;
                }
            }
        }
        return pixels;
    };
}
module.exports = { rasterizer };
