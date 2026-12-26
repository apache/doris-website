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
import * as T from 'three';
const v = (...xyz) => new T.Vector3(...xyz);
const tau = Math.PI * 2;
const paint = (color, shine = 36, specular = 0x343538) =>
    new T.MeshPhongMaterial({ color, shininess: shine, specular });
const black = paint(0x171825, 26, 0x151828),
    pupilMat = paint(0x070717, 66, 0x111326);
const ivory = paint(0xffffff),
    gold = paint(0xffad0b, 15, 0xffd465),
    cream = paint(0xffec8e);
const jade = paint(0x00795c),
    flame = paint(0xf04516),
    mint = paint(0x3bdec2);
const violet = paint(0x544fd5),
    blue = paint(0x009fe3),
    green = paint(0x2bcd90);
const sphere = new T.SphereGeometry(1, 24, 16);
function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
}
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    parent.add(mesh);
    mesh.position.set(x, y, z);
    return mesh;
}
function ball(parent, m, x, y, z, w, h = w, d = w) {
    const obj = add(parent, sphere, m, x, y, z);
    obj.scale.set(w, h, d);
    return obj;
}
function tube(parent, m, pts, width) {
    const curve = new T.CatmullRomCurve3(pts.map(p => v(...p)));
    return add(parent, new T.TubeGeometry(curve, 12, width, 8, false), m);
}
function cyl(parent, m, top, base, height, x, y, z) {
    return add(parent, new T.CylinderGeometry(top, base, height, 32), m, x, y, z);
}
function hoop(parent, m, x, y, z, r, thickness) {
    return add(parent, new T.TorusGeometry(r, thickness, 10, 44), m, x, y, z);
}
function silhouette(g, path, material, depth = 0.26, round = 0.15) {
    const geometry = new T.ExtrudeGeometry(path, {
        depth,
        curveSegments: 20,
        bevelThickness: round,
        bevelSize: round,
        bevelSegments: 9,
    });
    return add(g, geometry, material, 0, 0, -depth / 2);
}
function head(parent, id) {
    const path = new T.Shape();
    if (id === 0) {
        path.moveTo(-0.58, -0.8);
        path.quadraticCurveTo(-0.58, -0.91, -0.485, -0.846);
        path.lineTo(0.82, -0.067);
        path.quadraticCurveTo(0.94, 0, 0.82, 0.067);
        path.lineTo(-0.485, 0.846);
        path.quadraticCurveTo(-0.58, 0.91, -0.58, 0.8);
        path.closePath();
        silhouette(parent, path, violet);
    } else if (id === 1) {
        path.absarc(0, -0.55, 0.36, Math.PI, 0, false);
        path.absarc(0, 0.55, 0.36, 0, Math.PI, false);
        path.closePath();
        silhouette(parent, path, blue, 0.26, 0.18);
    } else {
        path.moveTo(-0.89, -0.44);
        path.bezierCurveTo(-0.94, -0.86, -0.39, -1.09, -0.12, -0.72);
        path.lineTo(0.67, 0.32);
        path.bezierCurveTo(0.9, 0.66, 0.75, 0.93, 0.54, 1.14);
        path.bezierCurveTo(0.5, 0.99, 0.41, 0.9, 0.31, 0.78);
        path.lineTo(-0.81, -0.24);
        path.quadraticCurveTo(-0.89, -0.325, -0.89, -0.44);
        path.closePath();
        silhouette(parent, path, green, 0.26, 0.15);
    }
    const face = group(
        parent,
        id === 0 ? -0.09 : id === 2 ? -0.12 : 0,
        id === 0 ? 0.025 : id === 2 ? -0.018 : 0.09,
        id === 1 ? 0.316 : 0.29,
    );
    const eyes = [],
        pupils = [];
    for (const s of [-1, 1]) {
        const eye = group(face, s * 0.205, 0.062, 0);
        eyes.push(eye);
        ball(eye, ivory, 0, 0, 0, 0.153, 0.157, 0.111);
        const iris = group(eye, 0, -0.004, 0.101);
        ball(iris, pupilMat, 0, 0, 0, 0.078, 0.083, 0.037);
        ball(iris, ivory, -0.022, 0.038, 0.035, 0.019);
        pupils.push(iris);
    }
    const smile = group(face, 0, -0.157, 0.024);
    tube(
        smile,
        pupilMat,
        [
            [-0.103, 0.014, 0],
            [-0.06, -0.023, 0.006],
            [0, -0.038, 0.01],
            [0.06, -0.023, 0.006],
            [0.103, 0.014, 0],
        ],
        0.027,
    );
    for (const s of [-1, 1]) ball(smile, pupilMat, s * 0.103, 0.01, 0, 0.027);
    return { eyes, pupils, smile };
}
function prop(hand, id, mode) {
    const item = group(hand, 0, 0.045, 0.06);
    if (!mode) return item;
    if (id === 0) {
        item.rotation.z = 0.22;
        cyl(item, flame, 0.223, 0.026, 0.54, 0, 0.153, 0);
        for (let i = 0; i < 3; i++) {
            const r = 0.075 + i * 0.057;
            cyl(item, gold, r + 0.017, r - 0.007, 0.062, 0, 0.01 + i * 0.155, 0);
        }
        cyl(item, gold, 0.23, 0.23, 0.035, 0, 0.427, 0);
        const opening = cyl(item, black, 0.18, 0.18, 0.025, 0, 0.45, 0);
        // Anchor the emitter on the actual outer face of the black opening.
        item.userData.muzzle = group(opening, 0, opening.geometry.parameters.height / 2, 0);
        const streamers = group(item);
        item.userData.streamers = streamers;
        for (let i = -1; i <= 1; i++) {
            tube(
                streamers,
                i === 0 ? gold : mint,
                [
                    [0.07 * i, 0.447, 0],
                    [0.1 * i, 0.54, 0],
                    [0.22 * i + 0.037, 0.65, 0],
                    [0.19 * i, 0.74, 0],
                ],
                0.019,
            );
            ball(streamers, gold, 0.215 * i, 0.79 + Math.abs(i) * 0.06, 0, 0.044);
        }
    } else if (id === 1) {
        item.rotation.z = -0.15;
        cyl(item, jade, 0.155, 0.183, 0.1, 0, 0.034, 0);
        cyl(item, gold, 0.091, 0.12, 0.165, 0, 0.143, 0);
        for (const s of [-1, 1]) hoop(item, gold, s * 0.212, 0.398, -0.02, 0.123, 0.034);
        ball(item, gold, 0, 0.484, 0, 0.25, 0.278, 0.24);
        cyl(item, gold, 0.295, 0.25, 0.105, 0, 0.542, 0);
        cyl(item, cream, 0.301, 0.303, 0.026, 0, 0.603, 0);
    } else {
        item.rotation.z = 0.25;
        cyl(item, black, 0.05, 0.061, 0.46, 0, 0.085, 0);
        cyl(item, gold, 0.063, 0.063, 0.086, 0, 0.298, 0);
        hoop(item, black, 0, 0.665, 0, 0.334, 0.048);
        hoop(item, cream, 0, 0.665, 0.012, 0.298, 0.012);
        const lens = new T.MeshPhongMaterial({ color: 0x93f6ff, transparent: true, opacity: 0.34 });
        ball(item, lens, 0, 0.665, 0, 0.3, 0.3, 0.05);
        tube(
            item,
            ivory,
            [
                [-0.225, 0.675, 0.075],
                [-0.195, 0.765, 0.075],
                [-0.128, 0.844, 0.075],
            ],
            0.019,
        );
    }
    return item;
}
function character(id, mode) {
    const root = new T.Group();
    const torso = group(root, 0, 1.54, 0);
    const features = head(torso, id),
        arms = [],
        legs = [];
    const handed = id === 1 ? 1 : -1;
    for (const s of [-1, 1]) {
        const wx = id === 0 ? (s === -1 ? -0.62 : 0.56) : id === 1 ? s * 0.44 : s === 1 ? 0.4 : -0.49;
        const arm = group(torso, wx, id === 2 && s === -1 ? -0.23 : -0.12, 0.012);
        const active = s === handed;
        const reach = active && mode ? 0.62 : 0.61;
        const pts = active
            ? [
                  [0, 0, 0],
                  [s * 0.39, -0.15, 0.04],
                  [s * reach, 0.3, 0.22],
              ]
            : [
                  [0, 0, 0],
                  [s * 0.39, -0.29, 0.09],
                  [s * 0.15, -0.5, 0.4],
              ];
        const fixedArm = tube(arm, black, pts, 0.058);
        const elbow = ball(arm, black, ...pts[1], 0.063);
        const upper = cyl(arm, black, 0.058, 0.058, 1, 0, 0, 0);
        const lower = cyl(arm, black, 0.058, 0.058, 1, 0, 0, 0);
        const connect = (mesh, a, b) => {
            const delta = b.clone().sub(a);
            mesh.scale.y = delta.length();
            mesh.position.copy(a).lerp(b, 0.5);
            mesh.quaternion.setFromUnitVectors(v(0, 1, 0), delta.normalize());
        };
        function bend(amount) {
            fixedArm.visible = amount === 0;
            elbow.visible = upper.visible = lower.visible = amount !== 0;
            if (!amount) return;
            const location = v(-0.6, -0.68, 0.62);
            wrist.position.copy(v(...pts[2])).lerp(arm.worldToLocal(torso.localToWorld(location)), amount);
            elbow.position.copy(v(...pts[1])).lerp(v(-0.48, -0.52, 0.17), amount);
            connect(upper, v(0, 0, 0), elbow.position);
            connect(lower, elbow.position, wrist.position);
        }

        const wrist = group(arm, ...pts[2]);
        ball(wrist, black, 0, 0, 0, 0.129, 0.137, 0.114);
        if (active && !mode) {
            for (let j = -1; j < 2; j++)
                ball(wrist, black, j * 0.075, 0.095 - Math.abs(j) * 0.025, 0, 0.051, 0.114, 0.059).rotation.z =
                    -j * 0.26;
            ball(wrist, black, -s * 0.103, 0.022, 0.058, 0.07, 0.092, 0.067);
        }
        const held = active ? prop(wrist, id, true) : null;
        arms.push({ s, arm, active, wrist, held, bend });
        const leg = group(root, s * 0.21, 0.95, 0);
        tube(
            leg,
            black,
            [
                [0, 0, 0],
                [s * 0.023, -0.47, 0.045],
                [s * 0.075, -0.81, 0.015],
            ],
            0.063,
        );
        ball(leg, black, s * 0.122, -0.832, 0.103, 0.17, 0.103, 0.18);
        legs.push({ s, leg });
    }
    const ramp = (lo, hi, t) => {
        const u = T.MathUtils.clamp((t - lo) / (hi - lo), 0, 1);
        return u * u * (3 - 2 * u);
    };
    function pose(t, x, y, over, action, walk) {
        const playing = action > 0 && action < 1;
        const amount = ramp(0, 0.12, action) * (1 - ramp(0.87, 1, action));
        const scan = id === 2 ? ramp(0.1, 0.37, action) * (1 - ramp(0.67, 0.92, action)) : 0;
        const lift = id === 1 ? T.MathUtils.clamp((action - 0.17) / 0.62, 0, 1) : 0;
        const toss = 4 * lift * (1 - lift);
        const catchDip =
            (Math.sin(Math.PI * ramp(0.76, 0.96, action)) + Math.sin(Math.PI * ramp(0, 0.16, action))) *
            (id === 1 ? 1 : 0);
        x = x * (1 - scan) + Math.sin(action * tau * 2) * scan * 0.47;
        y = y * (1 - scan) * (1 - toss) + toss * 0.96;
        const a = Math.sin(t * 2.8),
            b = Math.sin(t * 4.3),
            bounce = Math.sin(action * Math.PI);
        const hop =
            id === 0
                ? Math.abs(Math.sin(action * tau)) * bounce
                : id === 1
                  ? 0.5 * Math.sin(Math.PI * ramp(0.12, 0.4, action))
                  : 0;
        const stride = Math.sin(t * 12) * walk;
        root.position.y = 0.012 + 0.42 * hop + Math.abs(stride) * 0.1;
        root.rotation.y = 0.22 * x + (id === 1 ? -1 : 1) * 0.07 + Math.sin(t * 1.6) * 0.08 + walk * 0.47;
        torso.position.y = 1.54 + 0.033 * a + 0.04 * over - 0.07 * hop - 0.21 * catchDip + 0.06 * scan;
        torso.rotation.z = 0.034 * a + 0.095 * x + (0.08 + over * 0.16) * stride - 0.105 * hop * handed;
        torso.rotation.x = -0.13 * y - 0.06 * over;
        const blink = playing ? 0 : Math.pow(Math.max(0, Math.cos(t * 1.85)), 220);
        torso.scale.setScalar(1 + 0.14 * scan);
        torso.rotation.z += 0.13 * scan * Math.sin(action * tau * 2);
        features.eyes[0].scale.setScalar(1 + 0.84 * scan);
        features.eyes[0].position.z = 0.135 * scan;
        for (const eye of features.eyes) eye.scale.y = eye.scale.x * (1 - 0.935 * blink);
        for (const iris of features.pupils) {
            iris.position.x = x * 0.048;
            iris.position.y = y * 0.043;
        }
        features.smile.scale.set(1 + 0.25 * over, 1 + 0.91 * over + 0.35 * bounce, 1);
        for (const { s, arm, active, wrist, held, bend } of arms) {
            arm.rotation.z =
                s * (active ? 0.04 + 0.097 * b + 0.2 * over + 0.31 * hop : 0.08 * a - 0.08 * over) - stride * s * 0.57;
            wrist.rotation.z = active ? (mode ? 0.13 : 0.38) * Math.sin(t * (over > 0 ? 11 : 4.3)) + 0.19 * bounce : 0;
            if (!active) {
                bend(0);
                continue;
            }
            if (id === 2) {
                arm.rotation.z *= 1 - scan;
                wrist.rotation.z = wrist.rotation.z * (1 - scan) - 0.42 * scan;
                bend(scan);
                held.rotation.z = 0.25 * (1 - scan);
            } else bend(0);
            held.visible = mode || playing;
            held.scale.setScalar((mode ? 1 : amount) * (1 + 0.45 * toss + 0.07 * scan));
            if (id === 0) {
                // Raise the tube and clear its opening before the first shot.
                held.userData.streamers.visible = amount < 0.45;
                held.rotation.x = amount * 0.42;
                held.rotation.z =
                    0.22 + amount * (0.05 - arm.rotation.z - wrist.rotation.z + 0.15 * Math.cos(action * tau * 1.2));
            }
            if (id === 1) {
                // Counter-rotate the hand while the cup is airborne and spin
                // around the bowl, then return the base to the open palm.
                arm.rotation.z += 0.28 * toss - 0.43 * catchDip;
                const spin = tau * lift;
                held.rotation.z = -0.15 + spin;
                held.rotation.y = spin * 0.5 * (1 - Math.abs(2 * lift - 1));
                const travel = v(-0.48 * toss, 2.35 * toss, 0.22 * toss);
                const worldRotation = wrist.getWorldQuaternion(new T.Quaternion()).invert();
                held.position.copy(travel.applyQuaternion(worldRotation));
                held.position.x += Math.sin(spin) * 0.3;
                held.position.y += 0.045 + (1 - Math.cos(spin)) * 0.3;
            }
        }
        for (const { s, leg } of legs) {
            leg.rotation.z = s * (0.14 * hop) + stride * s * 0.64;
            leg.rotation.x = stride * s * 0.35 + 0.23 * hop;
        }
    }
    const launcher = id === 0 ? arms.find(a => a.active).held : null;
    function emission(camera, tall) {
        if (!launcher?.visible || launcher.scale.x < 0.92) return null;
        // Camera NDC to the exact crop drawn into this mascot's canvas.
        function project(localY) {
            const point = launcher.userData.muzzle.localToWorld(v(0, localY, 0)).project(camera);
            return [(point.x + 1) / 2, tall ? (1 - point.y) / 2 : -point.y];
        }
        return [...project(0), ...project(-0.4)];
    }
    return { root, pose, emission };
}
export function createStudio() {
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    const size = 256;
    renderer.setSize(size, size * 2, false);
    const scene = new T.Scene(),
        camera = new T.OrthographicCamera(-1.85, 1.85, 7.23, -0.17, 0.1, 24);
    camera.position.set(0, 0, 8);
    scene.add(new T.HemisphereLight(0xfffeff, 0xc7d4f8, 1.74));
    for (const [pos, color, energy] of [
        [[-4, 7, 5], 0xfff9ef, 1.64],
        [[4, 3, 4], 0xcfffff, 1.1],
        [[1, 3, -5], 0xe6ffec, 3.6],
        [[-3, -1, -4], 0x88ffee, 2.1],
    ]) {
        const light = new T.DirectionalLight(color, energy);
        light.position.set(...pos);
        scene.add(light);
    }
    const cast = [];
    function draw(ctx, id, mode, ...args) {
        const key = id + (mode ? 3 : 0);
        const model = cast[key] ??= character(id, mode);
        model.pose(...args);
        scene.add(model.root);
        renderer.render(scene, camera);
        scene.remove(model.root);
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        const tall = ctx.canvas.height > ctx.canvas.width;
        ctx.drawImage(
            renderer.domElement,
            0,
            tall ? 0 : size,
            size,
            tall ? size * 2 : size,
            0,
            0,
            ctx.canvas.width,
            ctx.canvas.height,
        );
        return model.emission(camera, tall);
    }
    function dispose() {
        const resources = new Set();
        cast.forEach(model => model.root.traverse(node => {
            if (!node.isMesh) return;
            resources.add(node.geometry);
            resources.add(node.material);
        }));
        resources.forEach(resource => resource.dispose());
        renderer.dispose();
    }
    return { draw, element: renderer.domElement, dispose };
}
