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

import { createTrophy } from './trophy-model.cjs';
import { initial, size, span, lights } from './trophy-light.cjs';
import { rasterizer } from './trophy-raster.cjs';
import { mountSpin } from '../../components/community-2026/spin';

const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec2 finish;
    uniform mat3 turn;
    uniform float extent;
    varying vec3 direction;
    varying vec2 surface;
    void main() {
        vec3 p = turn * position;
        gl_Position = vec4(p.xy / extent, -p.z / 3.0, 1.0);
        direction = turn * normal;
        surface = finish;
    }
`;
const fragmentSource = `
    precision highp float;
    varying vec3 direction;
    varying vec2 surface;
    uniform sampler2D studio;
    void main() {
        vec2 uv = normalize(direction).xy * ${0.5 - 0.5 / size} + 0.5;
        uv.y = (uv.y + floor(surface.y + 0.5)) / 3.0;
        gl_FragColor = vec4(texture2D(studio, uv).rgb * surface.x, 1.0);
    }
`;

// One indexed draw for the entire cup. Only the orientation changes on drag.
function gpu(gl, model, colors) {
    const program = gl.createProgram();
    function attach(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vertexSource);
    attach(gl.FRAGMENT_SHADER, fragmentSource);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const message = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error(message);
    }
    gl.useProgram(program);
    const vertices = gl.createBuffer();
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, model.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, model.indices, gl.STATIC_DRAW);
    for (const [name, count, offset] of [
        ['position', 3, 0],
        ['normal', 3, 3],
        ['finish', 2, 6],
    ]) {
        const id = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(id);
        gl.vertexAttribPointer(id, count, gl.FLOAT, false, 32, offset * 4);
    }
    const turn = gl.getUniformLocation(program, 'turn');
    const extent = gl.getUniformLocation(program, 'extent');
    const studio = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, studio);
    gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        size,
        size * 3,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(colors.buffer),
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);
    return {
        draw(matrix) {
            gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.uniformMatrix3fv(turn, false, matrix);
            gl.uniform1f(extent, span(matrix));
            gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_SHORT, 0);
        },
        dispose() {
            gl.deleteBuffer(vertices);
            gl.deleteBuffer(indices);
            gl.deleteTexture(studio);
            gl.deleteProgram(program);
        },
    };
}

function software(canvas, model, colors) {
    const ctx = canvas.getContext('2d');
    let width, draw;
    return {
        draw(matrix) {
            if (width !== canvas.width) {
                width = canvas.width;
                draw = rasterizer(model, colors, width);
            }
            ctx.putImageData(new ImageData(draw(matrix), width, width), 0, 0);
        },
        dispose() {
            draw = null;
        },
    };
}

export function mountTrophy(button, signal) {
    if (signal.aborted) return;
    const model = createTrophy();
    const colors = lights();
    let canvas = button.querySelector('canvas');
    let renderer,
        accelerated = false;
    function resize(compact) {
        const width = Math.min(
            accelerated ? (compact ? 640 : 1080) : 480,
            Math.round(button.clientWidth * Math.min(devicePixelRatio, 2)),
        );
        if (width && width !== canvas.width) canvas.width = canvas.height = width;
    }
    function fallback() {
        renderer?.dispose();
        accelerated = false;
        // A canvas cannot switch context types after WebGL initialization.
        const replacement = canvas.cloneNode(false);
        canvas.replaceWith(replacement);
        canvas = replacement;
        renderer = software(canvas, model, colors);
    }
    try {
        const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
        if (gl) {
            renderer = gpu(gl, model, colors);
            accelerated = true;
        } else renderer = software(canvas, model, colors);
    } catch {
        fallback();
    }
    const refresh = mountSpin(
        button.closest('.annual-hero'),
        button,
        {
            initial,
            radius: 0.36,
            resize,
            draw: matrix => renderer.draw(matrix),
            software: () => !accelerated,
        },
        signal,
    );
    if (accelerated) {
        canvas.addEventListener(
            'webglcontextlost',
            () => {
                fallback();
                refresh();
            },
            { once: true, signal },
        );
    }
    signal.addEventListener(
        'abort',
        () => {
            renderer.dispose();
            canvas.width = canvas.height = 0;
        },
        { once: true },
    );
}
