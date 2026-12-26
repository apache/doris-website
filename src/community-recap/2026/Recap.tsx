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
import { AnnualPage } from '@site/src/components/community-2026/AnnualPage';
import { recap as cover } from '../../components/community-2026/annual.cjs';
import { title as pageTitle, tracks, Topic } from './story';
import features from './features.json';
import { Arrow } from './Arrow';
import { Crew } from './Crew';
import { Timeline, World } from './Closing';
import { Sculpture } from './Diagram';
import { TechnicalDemo } from './TechnicalDemo';
import './recap.scss';

function Hero() {
    const root = useRef<HTMLElement>(null);
    useEffect(() => require('./motion').mountCover(root.current), []);
    return (
        <header id="top" className="annual-hero cover" ref={root}>
            <div className="skyline" aria-hidden>
                <div className="sunset" />
                {['bursts', 'far', 'middle', 'near', 'silk'].map(layer => (
                    <canvas data-art={layer} key={layer} />
                ))}
            </div>
            <div className="annual-layout cover-inner">
                <div className="annual-intro">
                    <div className="annual-year year">
                        <span>2026</span>
                        <Crew slot="year" />
                    </div>
                    <h1 aria-label={pageTitle}>
                        Apache Doris
                        <br />
                        <span className="annual-highlight">{cover.title}</span>
                    </h1>
                    <p className="slogan">{cover.headline}</p>
                    <p className="annual-summary">{cover.summary}</p>
                    <a className="annual-cta" href="#changes">
                        Explore the year <Arrow />
                    </a>
                    <nav className="annual-links" aria-label="On this page">
                        <a href="#scale">Data types</a>
                        <a href="#accelerate">Performance</a>
                        <a href="#releases">Releases</a>
                        <a href="#community">Community</a>
                        <a href={useBaseUrl('/community/awards/2026/')} target="_blank" rel="noopener">
                            Awards <Arrow to="out" />
                        </a>
                    </nav>
                </div>
                <button type="button" className="annual-art annual-subject globe" aria-label="Spin the globe">
                    <canvas aria-hidden />
                </button>
            </div>
            <Crew slot="skyline" />
        </header>
    );
}

function Overview() {
    return (
        <section className="overview" id="changes">
            <h2>What Changed in 2026</h2>
            <p>
                Real-time, beyond the table. Doris now reaches more kinds of data and more of the places you store it.
            </p>
            <div className="directions">
                {tracks.map((track, i) => (
                    <div key={track.id}>
                        <a className="direction" href={'#' + track.id}>
                            <Sculpture fast={!!i} />
                            <h3>{track.title}</h3>
                            <p>{track.slogan}</p>
                        </a>
                        <ul>
                            {track.topics.map(({ id, tab, change }) => (
                                <li key={id}>
                                    <a href={'#' + id}>
                                        <strong>{tab}</strong>
                                        <span>{change}</span>
                                        <Arrow />
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
            <Crew slot="first" />
        </section>
    );
}

const Copy = React.memo(function Copy({ topic, index }: { topic: Topic; index: number }) {
    const { label, logo, figures, detail, source } = topic.result;
    const logoBase = useBaseUrl('/images/community-recap/2026/');
    return (
        <>
            <h3>{topic.title}</h3>
            <p>{topic.text}</p>
            <div className="features">
                <h4>Main features</h4>
                {features[index].map(({ title, url, kind }) => (
                    <a key={url} href={url} target="_blank" rel="noopener">
                        <span>{title}</span>
                        <small className={kind === 'New' ? 'new' : undefined}>{kind}</small>
                        <Arrow to="out" />
                    </a>
                ))}
            </div>
            <a
                className="user-case"
                href={'https://doris.apache.org/blog/' + source + '/'}
                target="_blank"
                rel="noopener"
            >
                <small>
                    {label}
                    {logo && <img src={logoBase + logo} alt="" loading="lazy" />}
                </small>
                <strong>
                    {figures.map((figure, i) => (
                        <React.Fragment key={figure}>
                            {i > 0 && <Arrow to="right" label="to" />}
                            <span>{figure}</span>
                        </React.Fragment>
                    ))}
                </strong>
                <span className="detail">{detail}</span>
                <Arrow to="out" />
            </a>
        </>
    );
});

// The chapter title and the visual share one sticky viewport. The actual
// sections stay in reading order and remain targets for native anchor links.
function Track({ index }: { index: number }) {
    const { title, slogan, topics, id } = tracks[index];
    const root = useRef<HTMLElement>(null);
    const [current, setCurrent] = useState(0);
    const [compact, setCompact] = useState<boolean | null>(null);
    const [after, setAfter] = useState(false);
    useEffect(() => {
        const el = root.current;
        const pages = Array.from(el.querySelectorAll<HTMLElement>('.topic'));
        const head = el.querySelector('header');
        const query = matchMedia('(max-width: 900px), (max-height: 630px)');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const line = el.querySelector<HTMLElement>('.reading-line');
        let visible = false;
        let raf = 0;
        let previous = -1;
        let settled = false;
        let top = 0;
        let offsets: { top: number; bottom: number; height: number }[] = [];

        function read() {
            raf = 0;
            if (!visible) return;
            const mid = (innerHeight + top) / 2 - el.getBoundingClientRect().top;
            const firstBelow = offsets.findIndex(s => s.bottom >= mid);
            const active = firstBelow < 0 ? offsets.length - 1 : firstBelow;
            const box = offsets[active];
            const progress = (mid - box.top) / box.height;
            const next = reduced.matches || progress > 0.44;
            if (active !== previous || next !== settled) {
                previous = active;
                settled = next;
                setCurrent(active);
                setAfter(next);
            }
            // Inheriting a progress variable from the entire track forces style
            // recalculation across every inline diagram and SQL example.
            line.style.transform = 'scaleX(' + Math.max(0, Math.min(1, (active + progress) / pages.length)) + ')';
        }
        function sync() {
            if (visible && !raf) raf = requestAnimationFrame(read);
        }
        function measure() {
            if (!visible) return;
            const origin = el.getBoundingClientRect().top;
            top = parseFloat(getComputedStyle(head).top) + head.offsetHeight;
            offsets = pages.map(page => {
                const rect = page.getBoundingClientRect();
                return { top: rect.top - origin, bottom: rect.bottom - origin, height: rect.height };
            });
            sync();
        }
        const size = new ResizeObserver(measure);
        const view = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) {
                measure();
                window.addEventListener('scroll', sync, { passive: true });
            } else {
                window.removeEventListener('scroll', sync);
            }
        });
        const resize = () => setCompact(query.matches);
        resize();
        view.observe(el);
        size.observe(head);
        pages.forEach(page => size.observe(page));
        window.addEventListener('resize', sync);
        query.addEventListener('change', resize);
        reduced.addEventListener('change', sync);
        return () => {
            size.disconnect();
            view.disconnect();
            window.removeEventListener('scroll', sync);
            window.removeEventListener('resize', sync);
            query.removeEventListener('change', resize);
            reduced.removeEventListener('change', sync);
            cancelAnimationFrame(raf);
        };
    }, []);
    return (
        <section className={'track ' + id} ref={root} id={id}>
            <header>
                <div className="chapter-nav">
                    <h2>
                        <a href="#changes" aria-label={title + ' · Back to the overview'}>
                            <Sculpture fast={!!index} compact />
                            <span>
                                {title}
                                <small>{slogan}</small>
                            </span>
                        </a>
                    </h2>
                    <nav aria-label={title}>
                        {topics.map(({ id, tab }, i) => (
                            <a
                                key={id}
                                href={'#' + id}
                                aria-label={tab}
                                aria-current={i === current ? 'step' : undefined}
                            >
                                <span>{tab}</span>
                            </a>
                        ))}
                    </nav>
                </div>
                <div className="reading-line" />
            </header>
            <div className="body">
                <div className="copy">
                    {topics.map((topic, i) => (
                        <article key={topic.id} id={topic.id} className="topic" data-active={current === i}>
                            <div>
                                <Copy topic={topic} index={index * 4 + i} />
                                {compact && (
                                    <TechnicalDemo topic={topic} after={i < current || (i === current && after)} />
                                )}
                            </div>
                        </article>
                    ))}
                </div>
                {compact === false && (
                    <div className="stage">
                        <TechnicalDemo topic={topics[current]} after={after} />
                    </div>
                )}
            </div>
            <Crew slot={index === 0 ? 'second' : 'third'} />
        </section>
    );
}

export default function Recap({ preview }: { preview: { article: string | null } }) {
    const main = useRef<HTMLElement>(null);
    useEffect(() => {
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
        });
        main.current.querySelectorAll('.fins, .fins-small').forEach(el => observer.observe(el));
        const controller = new AbortController();
        require('../../components/community-2026/crew').initCrew(main.current, controller.signal);
        return () => {
            controller.abort();
            observer.disconnect();
        };
    }, []);
    return (
        <AnnualPage
            edition="recap"
            description="A look back at the features, releases and community events that shaped Apache Doris in 2026."
        >
            <main className="annual-2026 recap26" lang="en" ref={main}>
                <Hero />
                <Overview />
                {tracks.map((track, i) => (
                    <Track key={track.id} index={i} />
                ))}
                <Timeline />
                <World />
                <section className="closing">
                    <Crew slot="closing" />
                    <h2>See you in 2027!</h2>
                    {preview.article ? (
                        <a className="read" href={preview.article} target="_blank" rel="noopener">
                            Read the full year in review <Arrow to="out" />
                        </a>
                    ) : (
                        <p>The full year in review is coming to the Doris blog.</p>
                    )}
                    <a href="#top">Back to top</a>
                </section>
            </main>
        </AnnualPage>
    );
}
