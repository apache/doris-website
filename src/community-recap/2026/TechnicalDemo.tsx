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
import { Arrow } from './Arrow';
import type { Topic } from './story';
import { technicalPlans } from './plans';
import './technical.scss';

export const TechnicalDemo = React.memo(function TechnicalDemo({ topic, after }: { topic: Topic; after: boolean }) {
    const { id, choices, compare, settled } = topic;
    const [selection, setSelection] = useState<Record<string, number>>({});
    const ref = useRef<HTMLElement>(null);
    const selected = selection[id] ?? (after ? settled : 0);
    const choose = (value: number) => setSelection(prev => ({ ...prev, [id]: value }));
    const Plan = technicalPlans[id];
    useEffect(() => {
        const el = ref.current;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) el.classList.add('is-visible');
                else el.classList.remove('is-visible');
            },
            { threshold: 0.15 },
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return (
        <figure ref={ref} className="tech-demo" data-demo={id} aria-label={topic.tab}>
            {choices && (
                <div className="demo-options" role="group" aria-label={topic.tab}>
                    {choices.map((name, i) => (
                        <React.Fragment key={name}>
                            {compare && i > 0 && <Arrow to="right" />}
                            <button type="button" aria-pressed={selected === i} onClick={() => choose(i)}>
                                {compare && <b>{i ? 'After' : 'Before'}</b>} {name}
                            </button>
                        </React.Fragment>
                    ))}
                </div>
            )}
            <Plan mode={selected} choose={choose} />
        </figure>
    );
});
