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
import { PageMetadata } from '@docusaurus/theme-common';
import { BrandThemeProvider } from '@site/src/components/brand-theme/BrandThemeProvider';
import { NavbarNext } from '@site/src/components/home-next/NavbarNext';
import { title as pageTitle, tracks, Topic } from './story';
import features from './features.json';
import { Arrow } from './Arrow';
import { Trio } from './Crew';
import { Timeline, World } from './Closing';
import { Sculpture } from './Diagram';
import { TechnicalDemo } from './TechnicalDemo';
import './recap.scss';

function Hero() {
    const root = useRef<HTMLElement>(null);
    useEffect(() => require('./motion').mountCover(root.current), []);
    return (
        <header id="top" className="cover" ref={root}>
            <div className="skyline" aria-hidden>
                {['bursts', 'far', 'middle', 'near', 'silk'].map(layer => (
                    <canvas data-art={layer} key={layer} />
                ))}
            </div>
            <div className="cover-inner">
                <div className="cover-copy">
                    <div className="year">
                        2026 <Trio />
                    </div>
                    <h1>
                        Apache Doris
                        <br /> <span>Year in Review</span>
                    </h1>
                    <p className="slogan">Scale Intelligence, Accelerate Insights</p>
                    <p>A look back at what the Doris community built, released and shared.</p>
                    <nav aria-label="Jump to a chapter">
                        <a className="read" href="#changes">
                            What changed <Arrow />
                        </a>
                        <a href="#releases">Releases</a>
                        <a href="#community">Community</a>
                        <a href={useBaseUrl('/community/awards/2026/')} target="_blank" rel="noopener">
                            Awards <Arrow to="out" />
                        </a>
                    </nav>
                </div>
                <button className="globe" aria-label="Spin the globe">
                    <canvas aria-hidden />
                </button>
            </div>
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
        </section>
    );
}

function Copy({ topic, index }: { topic: Topic; index: number }) {
    const { label, figures, detail, source } = topic.result;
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
                <small>{label}</small>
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
}

// The chapter title and the visual share one sticky viewport. The actual
// sections stay in reading order and remain targets for native anchor links.
function Track({ index }: { index: number }) {
    const { title, slogan, topics, id } = tracks[index];
    const root = useRef<HTMLElement>(null);
    const [current, setCurrent] = useState(0);
    const [compact, setCompact] = useState(false);
    const [after, setAfter] = useState(false);
    useEffect(() => {
        const el = root.current;
        const pages = Array.from(el.querySelectorAll<HTMLElement>('.topic'));
        const head = el.querySelector('header');
        const query = matchMedia('(max-width: 900px), (max-height: 630px)');
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        let raf = 0;
        const read = () => {
            raf = 0;
            const rect = el.getBoundingClientRect();
            if (rect.bottom < 0 || rect.top > innerHeight) return;
            const top = parseFloat(getComputedStyle(head).top) + head.offsetHeight;
            const mid = (innerHeight + top) / 2;
            const firstBelow = pages.findIndex(s => s.getBoundingClientRect().bottom >= mid);
            const active = firstBelow < 0 ? pages.length - 1 : firstBelow;
            const box = pages[active].getBoundingClientRect();
            const progress = (mid - box.top) / box.height;
            setCurrent(active);
            setAfter(reduced.matches || progress > 0.44);
            el.style.setProperty('--progress', String(Math.max(0, Math.min(1, (active + progress) / pages.length))));
        };
        const sync = () => {
            if (!raf) raf = requestAnimationFrame(read);
        };
        const resize = () => {
            setCompact(query.matches);
            sync();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        observer.observe(head);
        resize();
        window.addEventListener('scroll', sync, { passive: true });
        window.addEventListener('resize', resize);
        reduced.addEventListener('change', sync);
        return () => {
            observer.disconnect();
            window.removeEventListener('scroll', sync);
            window.removeEventListener('resize', resize);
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
                {!compact && (
                    <div className="stage">
                        <TechnicalDemo topic={topics[current]} after={after} />
                    </div>
                )}
            </div>
        </section>
    );
}

export default function Recap({ preview }: { preview: { article: string | null } }) {
    return (
        <BrandThemeProvider>
            <PageMetadata
                title={pageTitle}
                description="A look back at Apache Doris in 2026: new ways to search and analyze more kinds of data, faster results wherever data lives, 30 releases and the community behind them."
            />
            <NavbarNext />
            <main className="recap26" lang="en">
                <Hero />
                <Overview />
                {tracks.map((track, i) => (
                    <Track key={track.id} index={i} />
                ))}
                <Timeline />
                <World />
                <footer>
                    <Trio />
                    <h2>See you in 2027!</h2>
                    {preview.article ? (
                        <a className="read" href={preview.article} target="_blank" rel="noopener">
                            Read the full year in review <Arrow to="out" />
                        </a>
                    ) : (
                        <p>The full year in review is coming to the Doris blog.</p>
                    )}
                    <a href="#top">Back to top</a>
                </footer>
            </main>
        </BrandThemeProvider>
    );
}
