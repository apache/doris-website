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
import React, { useEffect, useRef, useState } from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';

const names = ['Pip', 'Dori', 'Flux'];

export function Crew({ id }: { id: number }) {
    const [playing, setPlaying] = useState(0);
    const src = useBaseUrl('/community/awards/2026/assets/');
    const frame = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        if (!playing) return;
        const image = new Image();
        image.src = src + 'motion-' + id + '.webp';
        let raf = 0;
        let stopped = false;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        image.onload = () => {
            if (stopped) return;
            const el = frame.current;
            const start = performance.now();
            const run = (now: number) => {
                const p = (now - start) / (reduced ? 900 : [1050, 1500, 1850][id]);
                if (p >= 1) {
                    el.style.backgroundImage = '';
                    setPlaying(0);
                    return;
                }
                const n = reduced ? 14 : Math.floor(30 * p);
                el.style.backgroundImage = 'url("' + image.src + '")';
                el.style.backgroundPosition = (n % 6) * 20 + '% ' + Math.floor(n / 6) * 25 + '%';
                raf = requestAnimationFrame(run);
            };
            raf = requestAnimationFrame(run);
        };
        return () => {
            stopped = true;
            cancelAnimationFrame(raf);
        };
    }, [id, src, playing]);
    return (
        <button
            type="button"
            className={'friend friend-' + id}
            aria-label={'Say hello to ' + names[id]}
            onClick={() => setPlaying(n => n + 1)}
        >
            <img src={src + 'crew-' + id + '.webp'} alt="" />
            <span ref={frame} aria-hidden="true" />
            <strong>{names[id]}</strong>
        </button>
    );
}

export function Trio() {
    return (
        <div className="trio">
            {names.map((name, i) => (
                <Crew key={name} id={i} />
            ))}
        </div>
    );
}
