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
import React, { useRef, useEffect, useState } from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { buildSlackEntryUrl } from '@site/src/components/slack-redirect/slack-attribution.logic';
import { Arrow } from './Arrow';
import { Crew } from './Crew';
import releases from './releases.json';
import { locations, mountMap } from './geography';
import { awardSections } from '../../components/community-2026/annual.cjs';

const months = 'January February March April May June July August September October November December'.split(' ');
const notesBase = 'https://doris.apache.org/releases';
const ecosystemNotes = (slug: string) => (version: string) =>
    `${notesBase}/ecosystem/doris-${slug}/#${version.replace(/\./g, '')}`;
const releaseNotes: Record<string, (version: string) => string> = {
    Doris: version => `${notesBase}/v${version.split('.').slice(0, 2).join('.')}/release-${version}/`,
    'Flink Connector': ecosystemNotes('flink-connector'),
    'Spark Connector': ecosystemNotes('spark-connector'),
    'Kafka Connector': ecosystemNotes('kafka-connector'),
    'Doris Operator': ecosystemNotes('operator'),
    'MCP Server': version => `https://github.com/apache/doris-mcp-server/releases/tag/${version}`,
};
const projects = Object.keys(releaseNotes);
const calendar = months.map((name, i) => ({
    name,
    entries: releases
        .filter(r => Number(r.date.slice(0, 2)) === i + 1)
        .map(r => ({ ...r, href: releaseNotes[r.project](r.version) })),
}));
const labelDate = (date: string) => months[+date.slice(0, 2) - 1].slice(0, 3) + ' ' + Number(date.slice(3));

function useReveal() {
    const section = useRef<HTMLElement>(null);
    useEffect(() => {
        const watcher = new IntersectionObserver(
            entries => {
                if (entries[0].isIntersecting) {
                    section.current?.classList.add('revealed');
                    watcher.disconnect();
                }
            },
            { threshold: 0.12 },
        );
        watcher.observe(section.current);
        return () => watcher.disconnect();
    }, []);
    return section;
}

export function Timeline() {
    const ref = useReveal();
    const [active, setActive] = useState(3);
    return (
        <section className="timeline" id="releases" ref={ref}>
            <div className="yearbook">
                <div className="section-heading annual-heading">
                    <div>
                        <h2>The Year in Releases</h2>
                        <p>30 releases in 2026, split evenly between Doris Core and its connectors and tools.</p>
                    </div>
                    <div className="release-link crew-rail">
                        <Crew slot="lookout" />
                        <a href={notesBase + '/all-release/'} target="_blank" rel="noopener">
                            Release notes <Arrow to="out" />
                        </a>
                    </div>
                </div>
                <div className="calendar" role="group" aria-label="Releases by month">
                    <div className="keys" aria-hidden>
                        <b>2026</b>
                        {projects.map(p => (
                            <span key={p}>{p === 'Doris' ? 'Doris Core' : p}</span>
                        ))}
                    </div>
                    {calendar.map(({ name, entries }, i) => (
                        <div
                            className="month"
                            key={name}
                            style={{ '--index': i } as React.CSSProperties}
                            onFocus={() => setActive(i)}
                            onPointerEnter={() => setActive(i)}
                        >
                            <button
                                type="button"
                                aria-label={name}
                                aria-pressed={active === i}
                                onClick={() => setActive(i)}
                            >
                                {name.slice(0, 3)}
                            </button>
                            {projects.map(project => {
                                const rows = entries.filter(r => r.project === project);
                                return (
                                    <span key={project} className="slot">
                                        {rows.map(r => (
                                            <a
                                                className={/^4\.[12]\.0$/.test(r.version) ? 'major' : ''}
                                                key={r.version}
                                                href={r.href}
                                                target="_blank"
                                                rel="noopener"
                                                aria-label={`${project} ${r.version} release notes, ${labelDate(r.date)}`}
                                            >
                                                {r.version}
                                            </a>
                                        ))}
                                    </span>
                                );
                            })}
                        </div>
                    ))}
                </div>
                <div className="month-summary" aria-live="polite">
                    <b>{months[active]}</b>
                    <div>
                        {calendar[active].entries.map(({ date, project, version, href }) => (
                            <span key={project + version}>
                                <time dateTime={'2026-' + date}>{labelDate(date)}</time>{' '}
                                <a href={href} target="_blank" rel="noopener">
                                    {project} {version}
                                </a>
                            </span>
                        ))}
                        {!calendar[active].entries.length && 'No releases this month'}
                    </div>
                </div>
            </div>
        </section>
    );
}

const [contributorPlaces, eventCities] = locations;
const countryCount = new Set(contributorPlaces.map(place => place.country)).size;
const ways = {
    [buildSlackEntryUrl({ medium: 'website', campaign: 'community_recap_2026', content: 'recap_take_part' })]:
        'Join us on Slack',
    'https://doris.apache.org/community/how-to-contribute/contribute-to-doris': 'Start contributing',
    'https://doris.apache.org/community/how-to-contribute/how-to-share-blogs': 'Share your Doris story',
};

export function World() {
    const awards = useBaseUrl('/community/awards/2026/');
    const [mode, setMode] = useState(0);
    const [selected, select] = useState('Singapore');
    const group = locations[mode];
    const current = group.find(p => p.name === selected) || group[0];
    const canvas = useRef<HTMLCanvasElement>(null);
    const label = useRef<HTMLSpanElement>(null);
    const map = useRef<ReturnType<typeof mountMap>>(null);
    useEffect(() => {
        const instance = mountMap(canvas.current, label.current, select);
        map.current = instance;
        return () => instance.dispose();
    }, []);
    useEffect(() => map.current.show(mode, current), [mode, current]);
    return (
        <section id="community" className="world">
            <Crew slot="hanging" />
            <div className="section-heading annual-heading">
                <div>
                    <h2>A Truly Global Community</h2>
                    <p>
                        Contributors listed {contributorPlaces.length} places in {countryCount} countries on GitHub.
                        We met in person in {eventCities.length} cities.
                    </p>
                </div>
                <div className="switch" role="group" aria-label="Locations">
                    {['Contributors', 'In-person events'].map((name, i) => (
                        <button type="button" key={name} aria-pressed={i === mode} onClick={() => setMode(i)}>
                            {name}
                        </button>
                    ))}
                </div>
            </div>
            <div className="atlas">
                <canvas
                    ref={canvas}
                    role="img"
                    tabIndex={0}
                    aria-label="3D world map. Hover or tap to raise columns. Use the left and right arrow keys to explore places."
                    onKeyDown={event => {
                        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                        event.preventDefault();
                        const step = event.key === 'ArrowRight' ? 1 : -1;
                        select(group[(group.indexOf(current) + step + group.length) % group.length].name);
                    }}
                />
                <span ref={label} aria-live="polite">
                    {current.name}
                </span>
            </div>
            <div className="people">
                <div>
                    <h3>Meet the People Behind 2026</h3>
                    <p>The Community Awards page thanks everyone who wrote code, gave a talk or helped a newcomer.</p>
                </div>
                <a className="read" href={awards} target="_blank" rel="noopener">
                    2026 Community Awards <Arrow to="out" />
                </a>
                <nav aria-label="2026 Community Awards">
                    {Object.entries(awardSections).map(([id, name]) => (
                        <a key={id} href={awards + '#' + id} target="_blank" rel="noopener">
                            {name} <Arrow to="out" />
                        </a>
                    ))}
                </nav>
                <nav aria-label="Take part">
                    {Object.entries(ways).map(([url, name]) => (
                        <a key={url} href={url} target="_blank" rel="noopener">
                            {name} <Arrow to="out" />
                        </a>
                    ))}
                </nav>
            </div>
        </section>
    );
}
