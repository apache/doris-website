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

// Turns are quaternions, so the model can roll in any direction without getting stuck at a pole.
function unit(turn) {
    const length = Math.hypot(...turn) || 1;
    return turn.map(n => n / length);
}
// Roll the front of the model down and to the right, in radians.
function roll(down, right) {
    const angle = Math.hypot(down, right);
    const part = angle && Math.sin(angle / 2) / angle;
    return [Math.cos(angle / 2), down * part, right * part, 0];
}
// Make the second turn, then the first.
function combine([a, b, c, d], [w, x, y, z]) {
    return unit([
        a * w - b * x - c * y - d * z,
        a * x + b * w + c * z - d * y,
        a * y - b * z + c * w + d * x,
        a * z + b * y - c * x + d * w,
    ]);
}

// Both the globe projection and the trophy renderers use column-major matrices.
function createRotation({ yaw, pitch, bank = 0 }) {
    const tilt = combine([Math.cos(bank / 2), 0, 0, Math.sin(bank / 2)], roll(pitch, 0));
    const [a, b, c, d] = tilt;
    const inverse = [a, -b, -c, -d];
    const home = combine(tilt, roll(0, yaw));
    const matrix = new Float32Array(9);
    let attitude = home;

    return {
        reset() {
            attitude = home;
        },
        advance(right, down, around = 0, settle = 0) {
            // The mouse steers in screen space. Idle spin is around the model's own axis.
            attitude = combine(combine(roll(down, right), attitude), roll(0, -around));
            if (!settle) return;
            const [w, , y] = combine(inverse, attitude);
            const rest = combine(tilt, [w, 0, y, 0]);
            attitude = unit(attitude.map((n, i) => n + (rest[i] - n) * settle));
        },
        matrix() {
            const [w, x, y, z] = attitude;
            matrix[0] = 1 - 2 * (y * y + z * z);
            matrix[1] = 2 * (x * y + w * z);
            matrix[2] = 2 * (x * z - w * y);
            matrix[3] = 2 * (x * y - w * z);
            matrix[4] = 1 - 2 * (x * x + z * z);
            matrix[5] = 2 * (y * z + w * x);
            matrix[6] = 2 * (x * z + w * y);
            matrix[7] = 2 * (y * z - w * x);
            matrix[8] = 1 - 2 * (x * x + y * y);
            return matrix;
        },
    };
}

module.exports = { createRotation };
