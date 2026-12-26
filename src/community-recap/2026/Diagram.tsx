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
import React from 'react';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

// Both emblems use the same stack of glass plates. In the second one the
// stack turns upright and a signal crosses all five layers.
export function Sculpture({ fast, compact = false }: { fast: boolean; compact?: boolean }) {
    const name = (fast ? 'fins' : 'layers') + (compact ? '-small' : '');
    const fill = (id: string) => 'url(#' + name + id + ')';
    return (
        <svg
            className={'emblem ' + name}
            viewBox={compact ? (fast ? '62 0 350 214' : '105 0 270 226') : '0 0 480 230'}
            aria-hidden
        >
            <defs>
                <linearGradient id={name + 'glass'} x2="1" y2=".65">
                    <stop stopColor="var(--brand-primary-soft)" />
                    <stop offset=".42" stopColor="var(--brand-primary-glow)" />
                    <stop offset=".8" stopColor="var(--brand-primary)" />
                    <stop offset="1" stopColor="var(--dark)" />
                </linearGradient>
                <linearGradient id={name + 'edge'}>
                    <stop stopColor="var(--brand-primary)" />
                    <stop offset=".46" stopColor="var(--dark)" />
                    <stop offset=".5" stopColor="var(--brand-primary-glow)" />
                    <stop offset=".52" stopColor="var(--brand-primary)" />
                    <stop offset="1" stopColor="var(--deep)" />
                </linearGradient>
                <linearGradient id={name + 'gold'} x2="1" y2=".6">
                    <stop stopColor="var(--button)" />
                    <stop offset=".45" stopColor="var(--highlight)" />
                    <stop offset="1" stopColor="var(--brass)" />
                </linearGradient>
                <radialGradient id={name + 'blur'}>
                    <stop stopColor="var(--dark)" stopOpacity=".28" />
                    <stop offset="1" stopColor="var(--dark)" stopOpacity="0" />
                </radialGradient>
            </defs>
            <ellipse cx="243" cy="191" rx="170" ry="30" fill={fill('blur')} />
            {fast ? (
                <>
                    {range(5).map(i => (
                        <g key={i} transform={`translate(${116 + i * 44} ${98 - i * 6})`}>
                            <g className="fin" style={{ '--i': i } as React.CSSProperties}>
                                <path d="M0 -66l10 -5q4 -2 10 1l60 29q8 4 8 13v97l-10 6z" fill={fill('edge')} />
                                <path
                                    d="M0 -55q0 -16 14 -8l55 26q9 5 9 14v91q0 13-13 6L9 45Q0 41 0 31Z"
                                    transform="translate(0 15)"
                                    fill={fill('glass')}
                                    stroke="var(--paper)"
                                    strokeOpacity=".75"
                                    fillOpacity=".82"
                                />
                                <path
                                    d="M12 -36l48 23m-48-11 31 15"
                                    stroke="var(--paper)"
                                    strokeWidth="1.6"
                                    opacity=".75"
                                />
                            </g>
                        </g>
                    ))}
                    <g className="signal">
                        <path
                            d="M50 136L382 92l-20 -20 68 23-55 40 9-25-334 28Z"
                            fill={fill('gold')}
                            stroke="var(--button)"
                            strokeWidth="1.6"
                        />
                        <path d="M382 110l-2 9-330 19Z" fill="var(--brass)" />
                        <path d="M105 120l207-26M82 151l190-17" stroke="var(--highlight)" strokeWidth="3" />
                    </g>
                </>
            ) : (
                range(4).map(i => (
                    <g transform={`translate(240 ${151 - i * 30})`} key={i}>
                        <g className="plate" style={{ '--i': i } as React.CSSProperties}>
                            <path
                                d="M-120 -2v9q0 4 8 8L-10 61Q0 65 10 61l102-46q8-4 8-8v-9Z"
                                fill={i === 2 ? 'var(--brass)' : fill('edge')}
                            />
                            <path
                                d="M-113-7 -10-53Q0-57 10-53L113-7Q127 0 113 7L10 53Q0 57-10 53L-113 7Q-127 0-113-7Z"
                                fill={fill(i === 2 ? 'gold' : 'glass')}
                                stroke="var(--paper)"
                                strokeWidth="1.6"
                            />
                            {i === 3 && (
                                <g transform="matrix(1 .45 -1 .45 0 -45)">
                                    {range(16).map(j => (
                                        <rect
                                            key={j}
                                            x={(j % 4) * 25}
                                            y={Math.floor(j / 4) * 25}
                                            width="22"
                                            height="22"
                                            rx="3"
                                            fill={j === 6 ? fill('gold') : 'var(--paper)'}
                                            opacity={j === 6 ? 1 : 0.34}
                                        />
                                    ))}
                                </g>
                            )}
                        </g>
                    </g>
                ))
            )}
        </svg>
    );
}
