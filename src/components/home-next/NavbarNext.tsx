import { translate } from '@docusaurus/Translate';
import { useLocation } from '@docusaurus/router';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import React, { JSX, useState, useEffect, useRef } from 'react';
import Link from '@site/src/components/home-next/LocalizedLink';
import { annualLinks } from '@site/src/components/community-2026/links';
import { STAR_COUNT } from '@site/src/constant/github.data';
import { StarGreenIcon } from '@site/src/components/Icons/star-green-icon';
import { GithubIcon } from '@site/src/components/Icons/github';
import { DorisLogoHorizontal } from '@site/src/components/Icons/doris-logo-horizontal';
import { BrandThemeSwitcher } from '@site/src/components/brand-theme/BrandThemeSwitcher';
import { localizedAiLabels } from '@site/src/utils/localization';
import './NavbarNext.scss';
import { LanguageMenu } from './LanguageMenu';

const GITHUB_REPO = 'apache/doris';

interface DropdownItem {
    label: string;
    href: string;
    external?: boolean;
    ariaLabel?: string;
}

interface NavItem {
    id: string;
    label: string;
    items: DropdownItem[];
}

function buildNavItems(
    devDocsHref: string,
    stableDocsHref: string,
    v3xDocsHref: string,
    archivedDocsHref: string,
    releasesHref: string,
    roadmapHref: string,
    contributorGuideHref: string,
    communityReportHref: string,
): NavItem[] {
    return [
        {
            id: 'why-doris',
            label: translate({ id: 'homepage.navbar.001', message: 'Why Doris' }),
            items: [
                {
                    label: translate({ id: 'homepage.navbar.002', message: 'Doris vs. Others' }),
                    href: '/why-doris/compare',
                },
                {
                    label: translate({ id: 'homepage.navbar.003', message: 'Benchmarks' }),
                    href: '/why-doris/benchmarks',
                },
                {
                    label: translate({ id: 'homepage.navbar.004', message: 'Key Features' }),
                    href: '/why-doris/key-features',
                },
                { label: translate({ id: 'homepage.navbar.005', message: 'User Stories' }), href: '/why-doris/users' },
            ],
        },
        {
            id: 'use-cases',
            label: translate({ id: 'homepage.navbar.006', message: 'Use Cases' }),
            items: [
                {
                    label: translate({ id: 'homepage.navbar.007', message: 'Customer-Facing Analytics' }),
                    href: '/use-cases/customer-facing-analytics',
                },
                {
                    label: translate({ id: 'homepage.navbar.008', message: 'Data Warehousing' }),
                    href: '/use-cases/data-warehousing',
                },
                {
                    label: translate({ id: 'homepage.navbar.009', message: 'Observability' }),
                    href: '/use-cases/observability',
                },
                { label: translate({ id: 'homepage.navbar.010', message: 'Doris for AI' }), href: '/use-cases/ai' },
            ],
        },
        {
            id: 'docs',
            label: translate({ id: 'homepage.navbar.011', message: 'Docs' }),
            items: [
                { label: 'Dev', href: devDocsHref },
                { label: '4.x', href: stableDocsHref },
                { label: '3.x', href: v3xDocsHref },
                { label: translate({id: 'docs.archive.title', message: 'Archived Versions'}), href: archivedDocsHref },
            ],
        },
        {
            id: 'resources',
            label: translate({ id: 'homepage.navbar.015', message: 'Resources' }),
            items: [
                { label: translate({ id: 'homepage.navbar.016', message: 'Release Notes' }), href: releasesHref },
                { label: translate({ id: 'homepage.navbar.017', message: 'Blogs' }), href: '/blog' },
                { label: translate({ id: 'homepage.navbar.018', message: 'Course' }), href: '/course' },
                {
                    label: translate({ id: 'homepage.navbar.019', message: 'Profile Analysis' }),
                    href: '/profile-analysis',
                },
            ],
        },
        {
            id: 'community',
            label: translate({ id: 'homepage.navbar.020', message: 'Community' }),
            items: [
                {
                    label: translate({ id: 'homepage.navbar.021', message: 'Community Report' }),
                    href: communityReportHref,
                },
                { label: translate({ id: 'homepage.navbar.022', message: 'Roadmap' }), href: roadmapHref },
                { label: translate({ id: 'homepage.navbar.023', message: 'Build with Us' }), href: contributorGuideHref },
                {
                    label: translate({ id: 'homepage.navbar.024', message: 'Join GitHub Discussions' }),
                    href: 'https://github.com/apache/doris/discussions',
                    external: true,
                },
            ],
        },
        {
            id: 'doris-2026',
            label: annualLinks.label,
            items: [
                {
                    label: translate({ id: 'homepage.navbar.036', message: 'Community Awards' }),
                    href: annualLinks.awards,
                },
                {
                    label: translate({ id: 'homepage.navbar.037', message: 'Year in Review' }),
                    href: annualLinks.recap,
                },
                {
                    label: 'Doris Summit 2026',
                    href: annualLinks.summit,
                    external: true,
                    ariaLabel: translate({
                        id: 'homepage.navbar.027',
                        message: 'Visit Doris Summit 2026 (opens in a new tab)',
                    }),
                },
            ],
        },
    ];
}

function ChevronDown(): JSX.Element {
    return (
        <svg className="navbar-next__chevron" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
                d="M4 6l4 4 4-4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

function StarIcon(): JSX.Element {
    return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0l2.4 5.5L16 6.2l-4 3.9 1 5.9L8 13.2l-5 2.8 1-5.9-4-3.9 5.6-.7L8 0z" />
        </svg>
    );
}

// Compact AI entry keeps its full accessible name on narrow screens.
function AiIcon(): JSX.Element {
    return (
        <svg
            className="navbar-next__ask-ai-icon navbar-next__ask-ai-icon--compact"
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
        >
            <path d="M8 2v2.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="8" cy="1.5" r="1.1" fill="currentColor" />
            <rect x="2.75" y="4.5" width="10.5" height="8.5" rx="2.25" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="6" cy="8.75" r="1.15" fill="currentColor" />
            <circle cx="10" cy="8.75" r="1.15" fill="currentColor" />
            <path d="M.75 7.75v2.5M15.25 7.75v2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
    );
}

function MenuIcon({ open }: { open: boolean }): JSX.Element {
    return (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? (
                <path d="M6 6l12 12M18 6L6 18" />
            ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
            )}
        </svg>
    );
}

function normalizePath(path: string): string {
    return path.replace(/\/+$/, '') || '/';
}

export function NavbarNext(): JSX.Element {
    const {
        i18n: { currentLocale },
    } = useDocusaurusContext();
    const { pathname } = useLocation();
    const currentPath = normalizePath(pathname);
    const starDisplay = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(
        Number(STAR_COUNT) * 1000,
    );
    const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [mobileSection, setMobileSection] = useState<string | null>(null);
    const navbarRef = useRef<HTMLElement>(null);
    const barRef = useRef<HTMLDivElement>(null);
    const menuToggleRef = useRef<HTMLButtonElement>(null);
    const devDocsHref = `/docs/dev/getting-started/what-is-apache-doris`;
    const stableDocsHref = `/docs/4.x/getting-started/what-is-apache-doris`;
    // 3.x uses the legacy slug structure (gettingStarted/ with camelCase).
    const v3xDocsHref = `/docs/3.x/gettingStarted/what-is-apache-doris`;
    const archivedDocsHref = '/archived-docs';
    const releasesHref = `/releases/all-release`;
    const roadmapHref = `/community/roadmap`;
    const contributorGuideHref = '/community/how-to-contribute/contribute-to-doris';
    // The community report is an ordinary page, so a locale that renders the
    // default locale's ordinary pages links to it without a prefix.
    const communityReportHref = `/community-report`;
    const navItems = buildNavItems(
        devDocsHref,
        stableDocsHref,
        v3xDocsHref,
        archivedDocsHref,
        releasesHref,
        roadmapHref,
        contributorGuideHref,
        communityReportHref,
    );
    const homeHref = '/';
    const closeLanguageMenu = () => {
        const details = navbarRef.current?.querySelector<HTMLDetailsElement>('.navbar-next__actions > .language-menu');
        if (details) details.open = false;
    };
    const closeThemeMenu = () => {
        const details = navbarRef.current?.querySelector<HTMLDetailsElement>('.navbar-next__actions > .brand-theme-switcher');
        if (details) details.open = false;
    };
    const closePreferences = () => {
        closeLanguageMenu();
        closeThemeMenu();
    };
    const isCurrentLink = (href: string, external?: boolean): boolean =>
        !external && normalizePath(href) === currentPath;

    useEffect(() => {
        setMobileOpen(false);
        setActiveDropdown(null);
    }, [pathname]);

    useEffect(() => {
        if (!mobileOpen) return undefined;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setMobileOpen(false);
                menuToggleRef.current?.focus();
            }
        };
        const mq = window.matchMedia('(min-width: 769px)');
        const onResize = () => {
            if (mq.matches) setMobileOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        mq.addEventListener('change', onResize);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            mq.removeEventListener('change', onResize);
        };
    }, [mobileOpen]);

    useEffect(() => {
        const target = barRef.current ?? navbarRef.current;
        if (!target) return undefined;

        const root = document.documentElement;
        const updateNavbarHeight = () => {
            root.style.setProperty('--navbar-next-height', `${target.getBoundingClientRect().height}px`);
        };
        updateNavbarHeight();

        const resizeObserver =
            typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateNavbarHeight) : undefined;
        resizeObserver?.observe(target);
        window.addEventListener('resize', updateNavbarHeight);

        return () => {
            resizeObserver?.disconnect();
            window.removeEventListener('resize', updateNavbarHeight);
            root.style.removeProperty('--navbar-next-height');
        };
    }, []);

    return (
        <nav
            ref={navbarRef}
            lang={currentLocale}
            aria-label={translate({ id: 'homepage.navbar.mainLabel', message: 'Main' })}
            className="navbar navbar--fixed-top navbar-next"
        >
            <div ref={barRef} className="navbar-next__inner">
                <Link to={homeHref} className="navbar-next__logo" aria-label="Apache Doris">
                    <DorisLogoHorizontal className="navbar-next__logo-mark" />
                </Link>

                <div className="navbar-next__nav">
                    {navItems.map(item => {
                        const hasCurrentChild = item.items.some(sub => isCurrentLink(sub.href, sub.external));
                        return (
                            <div
                                key={item.id}
                                className="navbar-next__item"
                                onMouseEnter={() => {
                                    if (window.matchMedia('(hover: hover)').matches) {
                                        closePreferences();
                                        setActiveDropdown(item.id);
                                    }
                                }}
                                onMouseLeave={() => setActiveDropdown(null)}
                                onBlur={event => {
                                    if (!event.currentTarget.contains(event.relatedTarget as Node)) setActiveDropdown(null);
                                }}
                                onKeyDown={event => {
                                    if (event.key === 'Escape') {
                                        setActiveDropdown(null);
                                        event.currentTarget.querySelector('button')?.focus();
                                    }
                                }}
                            >
                                <button
                                    className={`navbar-next__trigger${hasCurrentChild ? ' navbar-next__trigger--active' : ''}`}
                                    type="button"
                                    aria-expanded={activeDropdown === item.id}
                                    aria-controls={`navbar-dropdown-${item.id}`}
                                    onClick={event => {
                                        closePreferences();
                                        setActiveDropdown(current =>
                                            current === item.id &&
                                            (event.detail === 0 || !window.matchMedia('(hover: hover)').matches)
                                                ? null
                                                : item.id,
                                        );
                                    }}
                                >
                                    {item.label}
                                    <ChevronDown />
                                </button>
                                <div
                                    id={`navbar-dropdown-${item.id}`}
                                    className={`navbar-next__dropdown${activeDropdown === item.id ? ' navbar-next__dropdown--open' : ''}`}
                                >
                                    {item.items.map(sub => {
                                        const current = isCurrentLink(sub.href, sub.external);
                                        return (
                                            <Link
                                                key={sub.label}
                                                to={sub.href}
                                                preserveLocale={item.id === 'doris-2026'}
                                                className="navbar-next__dropdown-link"
                                                aria-current={current ? 'page' : undefined}
                                                aria-label={sub.ariaLabel}
                                                onClick={() => setActiveDropdown(null)}
                                                {...(sub.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                                            >
                                                <span>{sub.label}</span>
                                                {sub.external && <span aria-hidden="true">↗</span>}
                                            </Link>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="navbar-next__actions">
                    <button
                        type="button"
                        id="navbar-ask-ai-btn"
                        className="navbar-next__ask-ai"
                        aria-label={translate({ id: 'homepage.navbar.029', message: 'Ask Me' })}
                        aria-busy="false"
                        aria-disabled="false"
                        data-kapa-trigger
                        suppressHydrationWarning
                    >
                        <span className="navbar-next__ask-ai-icon navbar-next__ask-ai-icon--full" aria-hidden="true">
                            <StarGreenIcon />
                        </span>
                        <AiIcon />
                        <span
                            data-kapa-label
                            {...localizedAiLabels()}
                            className="navbar-next__ask-ai-label navbar-next__ask-ai-label--full"
                            aria-live="polite"
                            suppressHydrationWarning
                        >
                            {translate({ id: 'homepage.navbar.029', message: 'Ask Me' })}
                        </span>
                        <span
                            data-kapa-label
                            data-kapa-loading-label="…"
                            data-kapa-error-label={translate({ id: 'homepage.navbar.030', message: 'N/A' })}
                            className="navbar-next__ask-ai-label navbar-next__ask-ai-label--compact"
                            aria-live="polite"
                            suppressHydrationWarning
                        >
                            {translate({ id: 'homepage.navbar.031', message: 'Ask' })}
                        </span>
                    </button>
                    <Link
                        to={`https://github.com/${GITHUB_REPO}`}
                        className="navbar-next__github"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={translate(
                            { id: 'homepage.navbar.starLabel', message: 'Star Apache Doris on GitHub ({stars} stars)' },
                            { stars: starDisplay },
                        )}
                    >
                        <StarIcon />
                        <span className="navbar-next__github-label">Star</span>
                        <span className="navbar-next__github-count">{starDisplay}</span>
                        <span className="navbar-next__github-mark" aria-hidden="true">
                            <GithubIcon />
                        </span>
                    </Link>
                    <BrandThemeSwitcher
                        onOpen={() => {
                            setActiveDropdown(null);
                            closeLanguageMenu();
                        }}
                    />
                    <LanguageMenu
                        onOpen={() => {
                            setActiveDropdown(null);
                            closeThemeMenu();
                        }}
                    />
                    <Link to="/download" className="navbar-next__cta">
                        {translate({ id: 'homepage.navbar.033', message: 'DOWNLOAD' })}
                    </Link>
                    <button
                        ref={menuToggleRef}
                        type="button"
                        className="navbar-next__menu-toggle"
                        aria-expanded={mobileOpen}
                        aria-controls="navbar-mobile-drawer"
                        aria-label={
                            mobileOpen
                                ? translate({ id: 'homepage.navbar.closeMenu', message: 'Close navigation menu' })
                                : translate({ id: 'homepage.navbar.openMenu', message: 'Open navigation menu' })
                        }
                        onClick={() => {
                            closePreferences();
                            setActiveDropdown(null);
                            setMobileOpen(open => !open);
                        }}
                    >
                        <MenuIcon open={mobileOpen} />
                    </button>
                </div>
            </div>

            <div
                id="navbar-mobile-drawer"
                className={`navbar-next__drawer${mobileOpen ? ' navbar-next__drawer--open' : ''}`}
                hidden={!mobileOpen}
            >
                <div className="navbar-next__drawer-inner">
                    <div className="navbar-next__drawer-quick">
                        <button
                            type="button"
                            className="navbar-next__drawer-ask-ai"
                            aria-label={translate({ id: 'homepage.navbar.029', message: 'Ask Me' })}
                            aria-busy="false"
                            aria-disabled="false"
                            data-kapa-trigger
                            onClick={() => setMobileOpen(false)}
                            suppressHydrationWarning
                        >
                            <span className="navbar-next__ask-ai-icon" aria-hidden="true">
                                <StarGreenIcon />
                            </span>
                            <span data-kapa-label {...localizedAiLabels()} aria-live="polite" suppressHydrationWarning>
                                {translate({ id: 'homepage.navbar.029', message: 'Ask Me' })}
                            </span>
                        </button>
                        <Link
                            to={`https://github.com/${GITHUB_REPO}`}
                            className="navbar-next__drawer-github"
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setMobileOpen(false)}
                            aria-label={translate(
                                { id: 'homepage.navbar.starLabel', message: 'Star Apache Doris on GitHub ({stars} stars)' },
                                { stars: starDisplay },
                            )}
                        >
                            <StarIcon />
                            <span>Star</span>
                            <span className="navbar-next__github-count">{starDisplay}</span>
                            <span className="navbar-next__github-mark" aria-hidden="true">
                                <GithubIcon />
                            </span>
                        </Link>
                    </div>

                    <div className="navbar-next__drawer-groups">
                        {navItems.map(item => {
                            const expanded = mobileSection === item.id;
                            const hasCurrentChild = item.items.some(sub => isCurrentLink(sub.href, sub.external));
                            return (
                                <div key={item.id} className="navbar-next__drawer-group">
                                    <button
                                        type="button"
                                        className={`navbar-next__drawer-trigger${hasCurrentChild ? ' navbar-next__drawer-trigger--active' : ''}`}
                                        aria-expanded={expanded}
                                        aria-controls={`navbar-mobile-group-${item.id}`}
                                        onClick={() => setMobileSection(current => (current === item.id ? null : item.id))}
                                    >
                                        <span>{item.label}</span>
                                        <ChevronDown />
                                    </button>
                                    <div
                                        id={`navbar-mobile-group-${item.id}`}
                                        className="navbar-next__drawer-links"
                                        hidden={!expanded}
                                    >
                                        {item.items.map(sub => {
                                            const current = isCurrentLink(sub.href, sub.external);
                                            return (
                                                <Link
                                                    key={sub.label}
                                                    to={sub.href}
                                                    preserveLocale={item.id === 'doris-2026'}
                                                    className="navbar-next__mobile-link"
                                                    aria-current={current ? 'page' : undefined}
                                                    aria-label={sub.ariaLabel}
                                                    onClick={() => setMobileOpen(false)}
                                                    {...(sub.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                                                >
                                                    <span>{sub.label}</span>
                                                    {sub.external && <span aria-hidden="true">↗</span>}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="navbar-next__drawer-prefs">
                        <LanguageMenu inline onSelect={() => setMobileOpen(false)} />
                        <BrandThemeSwitcher mobile onSelect={() => setMobileOpen(false)} />
                    </div>
                </div>
            </div>
        </nav>
    );
}
