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
import React, { useEffect, useId, useState } from 'react';
import { Highlight } from 'prism-react-renderer';

function Copy({ text }: { text: string }) {
    const [state, setState] = useState('Copy');
    useEffect(() => {
        if (state === 'Copy') return;
        const handle = window.setTimeout(() => setState('Copy'), 2200);
        return () => window.clearTimeout(handle);
    }, [state]);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setState('Copied');
        } catch {
            setState('Select to copy');
        }
    };
    return (
        <button type="button" onClick={copy} aria-live="polite">
            <svg
                viewBox="0 0 20 20"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                aria-hidden
            >
                <rect x="7" y="7" width="10" height="10" rx="2" />
                <path d="M3 13V5q0-2 2-2h8" />
            </svg>
            {state}
        </button>
    );
}

export function Code({ sql, active = [], label = 'Example SQL' }: { sql: string; active?: number[]; label?: string }) {
    return (
        <div className="statement">
            <div className="statement-bar">
                <span>
                    <svg
                        viewBox="0 0 20 20"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.7"
                        aria-hidden
                    >
                        <path d="m3 5 5 5-5 5m7 0h7" />
                    </svg>
                    {label}
                </span>
                <Copy key={sql} text={sql} />
            </div>
            <Highlight code={sql} language="sql">
                {({ tokens }) => (
                    <pre tabIndex={0} aria-label={label}>
                        <code>
                            {tokens.map((line, i) => (
                                <span className="code-line" key={i} data-line={i + 1} data-on={active.includes(i + 1)}>
                                    {line.map(({ content, types }, j) => (
                                        <span key={j} className={'lex-' + types[types.length - 1]}>
                                            {content}
                                        </span>
                                    ))}
                                    {i < tokens.length - 1 ? '\n' : ''}
                                </span>
                            ))}
                        </code>
                    </pre>
                )}
            </Highlight>
        </div>
    );
}

type Tone = 'paper' | 'ink' | 'active' | 'gold' | 'muted';
const icons = {
    index: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
    file: 'M5 2h9l5 5v15H5zM14 2v6h5m-11 5h8m-8 4h5',
    stream: 'M3 12h4l3-8 4 16 3-8h4',
    vector: 'M4 4v16h16M8 16 20 4M13 4h7v7',
};
type Icon = keyof typeof icons;

function Glyph({ icon, x, y, size = 22 }: { icon: Icon; x: number; y: number; size?: number }) {
    return (
        <path
            d={icons[icon]}
            transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    );
}

export function Flow({ label, height = 202, children }: { label: string; height?: number; children: React.ReactNode }) {
    const marker = 'arrow-' + useId().replace(/:/g, '');
    return (
        <div>
            <div className="plan-scroll">
                <svg
                    className="query-plan"
                    role="group"
                    aria-label={label}
                    viewBox={'0 0 560 ' + height}
                    style={{ '--end': 'url(#' + marker + ')' } as React.CSSProperties}
                >
                    <defs>
                        <marker
                            id={marker}
                            orient="auto"
                            markerUnits="userSpaceOnUse"
                            markerWidth="13"
                            markerHeight="14"
                            refX="12"
                            refY="7"
                        >
                            <path d="M0 1 12 7 0 13 3 7Z" fill="var(--wire)" />
                        </marker>
                    </defs>
                    {children}
                </svg>
            </div>
            <p className="plan-scroll-hint" aria-hidden="true">
                Scroll diagram horizontally →
            </p>
        </div>
    );
}

// Coordinates refer to the node centre. A single SVG coordinate system keeps
// inputs, output ports and moving signals aligned through responsive resizes.
export function Box({
    x,
    y,
    w = 144,
    h = 48,
    title,
    sub,
    icon,
    tone = 'paper',
    delay = 0,
    action,
    hint,
}: {
    x: number;
    y: number;
    w?: number;
    h?: number;
    title: string;
    sub?: string;
    icon?: Icon;
    tone?: Tone;
    delay?: number;
    action?: () => void;
    hint?: string;
}) {
    const cx = x + (icon ? 14 : 0);
    return (
        <g
            className={'plan-box ' + tone}
            style={{ '--delay': delay + 'ms' } as React.CSSProperties}
            role={action ? 'button' : undefined}
            tabIndex={action ? 0 : undefined}
            aria-label={hint}
            onClick={action}
            onKeyDown={
                action
                    ? event => {
                          if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              action();
                          }
                      }
                    : undefined
            }
        >
            {hint && <title>{hint}</title>}
            <rect key={title + tone} x={x - w / 2} y={y - h / 2} width={w} height={h} rx="9" />
            {icon && <Glyph icon={icon} x={x - w / 2 + 21} y={y} />}
            <text x={cx} y={sub ? y - 10 : y}>
                {title}
            </text>
            {sub && (
                <text className="plan-sub" x={cx} y={y + 12}>
                    {sub}
                </text>
            )}
        </g>
    );
}

export function Wire({ path, on = true, delay = 0 }: { path: string; on?: boolean; delay?: number }) {
    return (
        <g className={'wire' + (on ? ' live' : '')} style={{ '--delay': delay + 'ms' } as React.CSSProperties}>
            <path className="conduit" d={path} />
            {on && (
                <>
                    <path d={path} className="route" pathLength="100" />
                    <path d={path} className="signal" pathLength="100" />
                </>
            )}
        </g>
    );
}

export function Note({ children }: { children: React.ReactNode }) {
    return <figcaption aria-live="polite">{children}</figcaption>;
}
