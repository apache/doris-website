import {translate} from '@docusaurus/Translate';
import React, { JSX } from 'react';
import Link from '@docusaurus/Link';
import { LayoutNext } from '../home-next/LayoutNext';
import './CommunityRoadmap.scss';

const ROADMAP_URL = 'https://github.com/apache/doris/issues/60036';
const TRACKING_ISSUES_URL =
    'https://github.com/apache/doris/issues?q=state%3Aopen%20label%3A%22tracking%20issue%22';
const GOOD_FIRST_ISSUE_URL = 'https://github.com/apache/doris/issues/17176';
const ALL_RELEASES_PATH = '/releases/all-release';

interface DevelopmentDestination {
    phase: string;
    title: string;
    titleDetail?: string;
    description: string;
    meta: string;
    href: string;
    ariaLabel: string;
}

const DESTINATIONS: DevelopmentDestination[] = [
    {
        phase: translate({id: "landing.roadmap.data.001", message: "Understand the direction"}),
        title: translate({id: "landing.CommunityRoadmap.001", message: "Roadmap"}),
        titleDetail: '2026',
        description: translate({id: "landing.CommunityRoadmap.002", message: "Start with the high-level direction and priorities shaping Apache Doris."}),
        meta: translate({id: "landing.roadmap.data.002", message: "Issue #60036"}),
        href: ROADMAP_URL,
        ariaLabel: translate({id: "landing.CommunityRoadmap.003", message: "Read the Apache Doris Roadmap 2026 on GitHub (opens in a new tab)"}),
    },
    {
        phase: translate({id: "landing.roadmap.data.003", message: "Follow active work"}),
        title: translate({id: "landing.CommunityRoadmap.004", message: "Tracking Issues"}),
        description: translate({id: "landing.CommunityRoadmap.005", message: "Explore topic-level coordination across features, improvements, and engineering work."}),
        meta: translate({id: "landing.roadmap.data.004", message: "Live label search"}),
        href: TRACKING_ISSUES_URL,
        ariaLabel: translate({id: "landing.CommunityRoadmap.006", message: "Browse open Apache Doris tracking issues on GitHub (opens in a new tab)"}),
    },
    {
        phase: translate({id: "landing.roadmap.data.005", message: "Find a place to contribute"}),
        title: translate({id: "landing.CommunityRoadmap.007", message: "Good First Issue"}),
        description: translate({id: "landing.CommunityRoadmap.008", message: "Begin with a curated path toward approachable work for new contributors."}),
        meta: translate({id: "landing.roadmap.data.006", message: "Issue #17176"}),
        href: GOOD_FIRST_ISSUE_URL,
        ariaLabel: translate({id: "landing.CommunityRoadmap.009", message: "View Apache Doris Good First Issue opportunities on GitHub (opens in a new tab)"}),
    },
];

interface ReleasePlanEntry {
    version: string;
    /** `shipping` releases are maintained today; `planned` ones are still ahead. */
    stage: 'shipping' | 'planned';
    status: string;
    timing: string;
    description: string;
}

function monthlyRelease(version: string): ReleasePlanEntry {
    return {
        version,
        stage: 'shipping',
        status: translate({id: "landing.roadmap.data.009", message: "In maintenance"}),
        timing: translate({id: "landing.roadmap.data.010", message: "Monthly"}),
        description: translate(
            {id: "landing.CommunityRoadmap.011", message: "Under regular maintenance, with a {version}.x patch release roughly every month."},
            {version},
        ),
    };
}

const RELEASE_PLAN: ReleasePlanEntry[] = [
    {
        version: '4.0',
        stage: 'shipping',
        status: translate({id: "landing.roadmap.data.007", message: "Winding down"}),
        timing: translate({id: "landing.roadmap.data.008", message: "Aug 2026"}),
        description: translate({id: "landing.CommunityRoadmap.010", message: "The maintenance window is closing with a final 4.0.x patch release."}),
    },
    monthlyRelease('4.1'),
    monthlyRelease('4.2'),
    {
        version: '5.0',
        stage: 'planned',
        status: translate({id: "landing.roadmap.data.011", message: "Planned"}),
        timing: translate({id: "landing.roadmap.data.013", message: "Feb 2027"}),
        description: translate({id: "landing.CommunityRoadmap.013", message: "A feature release focused on real-time incremental computation."}),
    },
];

function ExternalArrow(): JSX.Element {
    return (
        <span className="community-roadmap__card-arrow" aria-hidden="true">
            {translate({id: "landing.CommunityRoadmap.014", message: "↗"})}
        </span>
    );
}

export default function CommunityRoadmap(): JSX.Element {
    return (
        <LayoutNext
            title={translate({id: "landing.CommunityRoadmap.015", message: "Community Development"})}
            description={translate({id: "landing.CommunityRoadmap.016", message: "Explore the Apache Doris roadmap, active tracking issues, and approachable contribution opportunities."})}
        >
            <div className="community-roadmap">
                <div className="community-roadmap__background" aria-hidden="true" />

                <div className="community-roadmap__inner">
                    <header className="community-roadmap__hero">
                        <div className="community-roadmap__hero-title">
                            <h1>
                                {translate({id: "landing.CommunityRoadmap.017", message: "See what we’re"})} <span>{translate({id: "landing.CommunityRoadmap.018", message: "building next."})}</span>
                            </h1>
                        </div>
                        <p className="community-roadmap__intro">
                            <strong>{translate({id: "landing.CommunityRoadmap.019", message: "Apache Doris plans and builds in the open."})}</strong> {translate({id: "landing.CommunityRoadmap.020", message: "Use this guide to understand the direction, follow active engineering work, and find a place to contribute."})}
                        </p>
                    </header>

                    <section className="community-roadmap__destinations" aria-label={translate({id: "landing.CommunityRoadmap.021", message: "Community development links"})}>
                        <div className="community-roadmap__grid">
                            {DESTINATIONS.map((destination, index) => (
                                <a
                                    className="community-roadmap__card"
                                    href={destination.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={destination.ariaLabel}
                                    key={destination.title}
                                >
                                    <span className="community-roadmap__card-number" aria-hidden="true">
                                        {String(index + 1).padStart(2, '0')}
                                    </span>
                                    <div className="community-roadmap__card-top">
                                        <p>{destination.phase}</p>
                                        <ExternalArrow />
                                    </div>
                                    <h3>
                                        <span>{destination.title}</span>
                                        {destination.titleDetail && <span>{destination.titleDetail}</span>}
                                    </h3>
                                    <p className="community-roadmap__card-description">{destination.description}</p>
                                    <p className="community-roadmap__card-meta">{translate({id: "landing.CommunityRoadmap.022", message: "Opens on GitHub ·"})} {destination.meta}</p>
                                </a>
                            ))}
                        </div>
                    </section>

                    <section className="community-roadmap__releases" aria-labelledby="community-roadmap-releases-title">
                        <div className="community-roadmap__section-head">
                            <div>
                                <h2 id="community-roadmap-releases-title">{translate({id: "landing.CommunityRoadmap.023", message: "Release plan"})}</h2>
                                <p className="community-roadmap__section-note">
                                    {translate({id: "landing.CommunityRoadmap.024", message: "What the community expects to ship over the coming months. Dates are current expectations and may shift."})}
                                </p>
                            </div>
                            <Link className="community-roadmap__section-link" to={ALL_RELEASES_PATH}>
                                {translate({id: "landing.CommunityRoadmap.025", message: "All release notes →"})}
                            </Link>
                        </div>

                        <ol className="community-roadmap__timeline">
                            {RELEASE_PLAN.map(entry => (
                                <li
                                    className={`community-roadmap__release community-roadmap__release--${entry.stage}`}
                                    key={entry.version}
                                >
                                    <span className="community-roadmap__release-marker" aria-hidden="true" />
                                    {entry.stage === 'shipping' ? (
                                        <Link
                                            className="community-roadmap__release-version"
                                            to={`/releases/v${entry.version}/release-${entry.version}.0`}
                                            aria-label={translate(
                                                {id: "landing.roadmap.releaseNotes", message: "Release notes for {version}"},
                                                {version: `${entry.version}.0`},
                                            )}
                                        >
                                            {entry.version}
                                        </Link>
                                    ) : (
                                        <span className="community-roadmap__release-version">{entry.version}</span>
                                    )}
                                    <div className="community-roadmap__release-head">
                                        <span className="community-roadmap__release-status">{entry.status}</span>
                                        <span className="community-roadmap__release-timing">{entry.timing}</span>
                                    </div>
                                    <p className="community-roadmap__release-description">{entry.description}</p>
                                </li>
                            ))}
                        </ol>
                    </section>

                    <div className="community-roadmap__footer-action">
                        <Link to="/community/how-to-contribute/contribute-to-doris">{translate({id: "landing.CommunityRoadmap.026", message: "Read the contribution guide →"})}</Link>
                    </div>
                </div>
            </div>
        </LayoutNext>
    );
}
