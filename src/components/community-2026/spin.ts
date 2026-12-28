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

import { createRotation } from './rotation.cjs';

const spin = (Math.PI * 2) / 36; // One turn every 36 seconds
const reach = 2; // How far from the center a mouse steers the model, in radii
const haste = 0.75; // Speed gained per radius of distance, in radians per second
const settle = 1.4; // How quickly the model rights itself, per second

type Scene = {
    initial: { yaw: number; pitch: number; bank?: number };
    radius: number;
    resize: (compact: boolean) => void;
    draw: (matrix: Float32Array, elapsed: number) => void;
    software?: () => boolean;
};

// Both annual covers use the same screen-space steering, drag and release.
// The scenes own their artwork and only receive the resulting orientation.
export function mountSpin(root: HTMLElement, disc: HTMLElement, scene: Scene, signal: AbortSignal) {
    const { initial, radius, draw } = scene;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const compact = matchMedia('(max-width: 900px), (pointer: coarse)');
    let dragged = false;
    let raf = 0,
        last = 0,
        elapsed = 0,
        visible = false,
        scrolling = 0,
        boost = 0;
    const rotation = createRotation(initial);
    let pace = [0, 0, spin, settle];
    let held = false;
    let pointer: [number, number] | null = null;
    let origin = [0, 0];
    let dragX = 0,
        dragY = 0;
    let bounds: DOMRect | null = null;

    function aim(dt: number, dragging: boolean) {
        // A short swipe may have released capture before the next frame.
        if (dragging) {
            const r = radius * (bounds ??= disc.getBoundingClientRect()).width;
            const goal = [dragX / r / dt, dragY / r / dt, 0, 0];
            dragX = dragY = 0;
            return goal;
        }
        if (!pointer) return [0, 0, spin + boost, settle];
        const box = (bounds ??= disc.getBoundingClientRect());
        const r = radius * box.width;
        const x = (pointer[0] - box.x - box.width / 2) / r;
        const y = (pointer[1] - box.y - box.height / 2) / r;
        const grip = Math.max(0, Math.min(1, (reach - Math.hypot(x, y)) / 0.3));
        // Use the same screen-space signs as dragging the front of the model.
        return [x * haste * grip, y * haste * grip, spin * (1 - grip) + boost, settle * (1 - grip)];
    }
    function advance(dt: number) {
        const dragging = held || dragX !== 0 || dragY !== 0;
        const goal = aim(dt, dragging);
        const ease = 1 - Math.exp(-dt * (dragging ? 22 : pointer ? 8 : 4));
        pace = pace.map((speed, i) => speed + (goal[i] - speed) * ease);
        const [right, down, around, back] = pace.map(speed => speed * dt);
        rotation.advance(right, down, around, back);
    }

    function queue() {
        if (!raf && visible && !document.hidden && !scrolling && !signal.aborted) raf = requestAnimationFrame(run);
    }
    function run(t: number) {
        raf = 0;
        if (!visible || document.hidden || scrolling) return;
        if (reduced.matches) {
            draw(rotation.matrix(), 0);
            return;
        }
        // Limit idle work on phones and in the software fallback. Keep drags responsive.
        const idle = !held && !pointer && Math.abs(boost) < 0.1;
        const interval = !idle ? 0 : scene.software?.() ? 64 : compact.matches ? 32 : 0;
        if (!last || t - last >= interval) {
            const dt = last ? Math.min(0.08, (t - last) / 1000) : 0;
            last = t;
            if (dt > 0) advance(dt);
            boost *= Math.exp(-dt * 2.4);
            elapsed += dt;
            draw(rotation.matrix(), elapsed);
        }
        queue();
    }
    function resume() {
        last = 0;
        queue();
    }
    function refresh() {
        bounds = null;
        scene.resize(compact.matches);
        resume();
    }
    const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) resume();
        else pointer = null;
    });
    const size = new ResizeObserver(refresh);
    observer.observe(disc);
    size.observe(root);
    size.observe(disc);
    document.addEventListener('visibilitychange', resume, { signal });
    reduced.addEventListener('change', resume, { signal });
    compact.addEventListener('change', refresh, { signal });
    function releaseDrag() {
        held = false;
        pointer = null;
        dragX = dragY = 0;
    }
    disc.addEventListener(
        'pointerdown',
        event => {
            if (!event.isPrimary || event.button !== 0) return;
            if (scrolling) {
                clearTimeout(scrolling);
                scrolling = 0;
                resume();
            }
            origin = pointer = [event.clientX, event.clientY];
            bounds = disc.getBoundingClientRect();
            dragX = dragY = boost = 0;
            dragged = false;
            held = true;
            try {
                disc.setPointerCapture(event.pointerId);
            } catch {
                // Synthetic or already-ended pointers cannot be captured.
            }
            queue();
        },
        { signal },
    );
    disc.addEventListener(
        'touchmove',
        event => {
            if (held && event.touches.length === 1) event.preventDefault();
        },
        { passive: false, signal },
    );
    disc.addEventListener(
        'lostpointercapture',
        event => {
            held = false;
            if (event.pointerType === 'touch' || reduced.matches || !root.matches(':hover')) pointer = null;
        },
        { signal },
    );
    window.addEventListener(
        'pointerup',
        event => {
            if (!held || !event.isPrimary) return;
            held = false;
            if (event.pointerType === 'touch' || reduced.matches || !root.matches(':hover')) pointer = null;
        },
        { signal },
    );
    disc.addEventListener('pointercancel', releaseDrag, { signal });
    window.addEventListener('blur', releaseDrag, { signal });
    root.addEventListener(
        'pointermove',
        event => {
            if (!event.isPrimary || (!held && (event.pointerType === 'touch' || reduced.matches))) return;
            if (held && pointer) {
                const right = event.clientX - pointer[0],
                    down = event.clientY - pointer[1];
                if (!dragged) {
                    const dx = event.clientX - origin[0],
                        dy = event.clientY - origin[1];
                    if (Math.hypot(dx, dy) <= 5) return;
                    dragged = true;
                }
                if (reduced.matches) {
                    const r = radius * (bounds ??= disc.getBoundingClientRect()).width;
                    rotation.advance(right / r, down / r);
                    queue();
                } else {
                    dragX += right;
                    dragY += down;
                }
            }
            pointer = [event.clientX, event.clientY];
        },
        { passive: true, signal },
    );
    root.addEventListener(
        'pointerleave',
        () => {
            if (!held) pointer = null;
        },
        { signal },
    );
    disc.addEventListener(
        'click',
        event => {
            if (event.detail > 0 && dragged) return;
            if (reduced.matches) {
                rotation.advance(0, 0, 1.6);
                queue();
            } else {
                boost = event.detail > 0 && event.offsetX < disc.clientWidth / 2 ? -4.6 : 4.6;
            }
        },
        { signal },
    );
    window.addEventListener(
        'scroll',
        () => {
            bounds = null;
            if (!visible || !compact.matches || reduced.matches) return;
            clearTimeout(scrolling);
            scrolling = window.setTimeout(() => {
                scrolling = 0;
                resume();
            }, 140);
        },
        { passive: true, signal },
    );

    disc.addEventListener(
        'keydown',
        event => {
            const step = Math.PI / 6;
            switch (event.key) {
                case 'ArrowLeft':
                    rotation.advance(-step, 0);
                    break;
                case 'ArrowRight':
                    rotation.advance(step, 0);
                    break;
                case 'ArrowUp':
                    rotation.advance(0, -step / 2);
                    break;
                case 'ArrowDown':
                    rotation.advance(0, step / 2);
                    break;
                case 'Home':
                    rotation.reset();
                    break;
                default:
                    return;
            }
            event.preventDefault();
            pointer = null;
            boost = 0;
            pace = [0, 0, spin, settle];
            queue();
        },
        { signal },
    );

    signal.addEventListener(
        'abort',
        () => {
            observer.disconnect();
            size.disconnect();
            clearTimeout(scrolling);
            cancelAnimationFrame(raf);
        },
        { once: true },
    );
    return refresh;
}
