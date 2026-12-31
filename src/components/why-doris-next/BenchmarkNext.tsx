import { translate } from '@docusaurus/Translate';
import React, {
    CSSProperties,
    Fragment,
    JSX,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import Link from '@site/src/components/home-next/LocalizedLink';
import { LayoutNext } from '../home-next/LayoutNext';
import benchmarkData from '@site/src/constant/benchmark.data.json';
import agentlogBenchmarkData from '@site/src/constant/agentlog-benchmark.data.json';
import './BenchmarkNext.scss';

/* ──────────────────────────────────────────────────────────────────────────
 * Types
 * ────────────────────────────────────────────────────────────────────────── */

type ProductId = string;

interface Product {
    id: ProductId;
    name: string;
    version: string;
    machine: string;
    clusterSize: number;
    totalRuntime: number;
    queriesCompleted: number;
    queriesTotal: number;
    perQuery: Record<string, number | null>;
}

interface Benchmark {
    id: string;
    name: string;
    scale: string;
    queries: string[];
    products: Product[];
}

interface Tab {
    id: string;
    label: string;
    benchmarks: Benchmark[];
}

interface BenchmarkDataset {
    syncedAt: string;
    tabs: Tab[];
}

/* ──────────────────────────────────────────────────────────────────────────
 * Data — loaded from src/constant/benchmark.data.json
 * ────────────────────────────────────────────────────────────────────────── */

function localizeDataset(dataset: BenchmarkDataset): BenchmarkDataset {
    const labels: Record<string, string> = {
        'Internal Table Format': translate({ id: 'marketing.benchmarkLabels.internal', message: 'Internal Table Format' }),
        'Iceberg Table Format': translate({ id: 'marketing.benchmarkLabels.iceberg', message: 'Iceberg Table Format' }),
        '100M rows': translate({ id: 'marketing.benchmarkLabels.100m', message: '100M rows' }),
        '10M rows': translate({ id: 'marketing.benchmarkLabels.10m', message: '10M rows' }),
        '1M rows': translate({ id: 'marketing.benchmarkLabels.1m', message: '1M rows' }),
        'Search & Retrieval': translate({ id: 'marketing.benchmarkLabels.retrieval', message: 'Search & Retrieval' }),
        'Analytics Rollups': translate({ id: 'marketing.benchmarkLabels.analytics', message: 'Analytics Rollups' }),
        'Semi-Structured Payload': translate({ id: 'marketing.benchmarkLabels.semi', message: 'Semi-Structured Payload' }),
        '8 queries': translate({ id: 'marketing.benchmarkLabels.8queries', message: '8 queries' }),
        '6 queries': translate({ id: 'marketing.benchmarkLabels.6queries', message: '6 queries' }),
    };
    return { ...dataset, tabs: dataset.tabs.map(tab => ({
        ...tab,
        label: labels[tab.label] ?? tab.label,
        benchmarks: tab.benchmarks.map(bench => ({ ...bench,
            name: labels[bench.name] ?? bench.name,
            scale: labels[bench.scale] ?? bench.scale,
        })),
    })) };
}

const DATA = localizeDataset(benchmarkData as unknown as BenchmarkDataset);
const AGENTLOG_DATA = localizeDataset(agentlogBenchmarkData as unknown as BenchmarkDataset);

const TAB_DESCRIPTIONS: Record<string, string> = {
    internal:
        translate({ id: "marketing.benchmarks.001", message: "Each engine reads and writes data in its own native format." }),
    iceberg:
        translate({ id: "marketing.benchmarks.002", message: "Every engine reads the same Apache Iceberg dataset, so only the engine changes." }),
    s100m: translate({ id: "marketing.benchmarks.003", message: "Official leaderboard size. Around 100M rows." }),
    s10m:  translate({ id: "marketing.benchmarks.004", message: "Full validation pass that still fits on a single machine. Around 10M rows." }),
    s1m:   translate({ id: "marketing.benchmarks.005", message: "Quick smoke-test size. Around 1M rows." }),
};

const BENCH_DESC: Record<string, string> = {
    ssb:   translate({ id: "marketing.benchmarks.006", message: "A star-schema benchmark with 13 queries, heavy on wide joins and aggregations." }),
    tpch:  translate({ id: "marketing.benchmarks.007", message: "The classic decision-support benchmark: 22 ad-hoc queries against a normalized schema." }),
    tpcds: translate({ id: "marketing.benchmarks.008", message: "The hardest decision-support benchmark: 99 queries that cover most of what an analytical engine has to do." }),
    retrieval: translate({ id: "marketing.benchmarks.009", message: "Observation lookup, trace replay, generation-to-tool chain expansion, and incident keyword / phrase retrieval over large text bodies." }),
    analytics: translate({ id: "marketing.benchmarks.010", message: "Trace-level failure and cost summaries, model and observation-type rollups, tool usage distributions, and operational diagnostics." }),
    semi:      translate({ id: "marketing.benchmarks.011", message: "Filtering and aggregation over evolving payload fields: release rings, customer tiers, retrieval strategies, and nested provider / tool diagnostics." }),
};

const PRODUCT_COLORS: Record<string, string> = {
    doris:      'var(--bn-green-deep)',
    clickhouse: '#3D4A55',
    redshift:   '#A4633A',
    snowflake:  '#3C6CAA',
    trino:      'var(--bn-coral)',
    elastic:    '#00BFB3',
    opensearch: '#005EB8',
    postgres:   '#BA3F66',
    duckdb:     '#FCB232',
};

/* ──────────────────────────────────────────────────────────────────────────
 * Reveal-on-scroll
 * ────────────────────────────────────────────────────────────────────────── */

function useRevealObserver(): void {
    useEffect(() => {
        const items = document.querySelectorAll<HTMLElement>('.bench-next [data-reveal]');
        if (!('IntersectionObserver' in window)) {
            items.forEach(i => i.classList.add('is-visible'));
            return undefined;
        }
        const io = new IntersectionObserver(
            entries => {
                entries.forEach(e => {
                    if (e.isIntersecting) {
                        e.target.classList.add('is-visible');
                        io.unobserve(e.target);
                    }
                });
            },
            { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
        );
        items.forEach(i => io.observe(i));
        return () => io.disconnect();
    }, []);
}

/* ──────────────────────────────────────────────────────────────────────────
 * Hero
 * ────────────────────────────────────────────────────────────────────────── */

function Hero(): JSX.Element {
    return (
        <section className="b-hero">
            <div className="b-container b-hero-inner">
                <h1 className="b-hero-title" data-reveal>
                    {translate({ id: "marketing.benchmarks.012", message: "See how fast" })}<br />
                    <span className="b-accent">Apache Doris</span> {translate({ id: "marketing.benchmarks.013", message: "really is." })}</h1>
                <p className="b-hero-sub" data-reveal data-reveal-delay="1">
                    {translate({ id: "marketing.benchmarks.014", message: "Two workloads people actually run on Apache Doris: classic SQL analytics, and AI-agent observability logs. Both compared against the engines you’d realistically consider. Scripts and raw timings are public." })}</p>
            </div>
        </section>
    );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Summary card row — total-runtime bars per benchmark
 * ────────────────────────────────────────────────────────────────────────── */

function SummaryBar({ product, max }: { product: Product; max: number }): JSX.Element {
    const [w, setW] = useState(0);
    const ref = useRef<HTMLDivElement | null>(null);
    const targetW = max > 0 ? (product.totalRuntime / max) * 100 : 0;

    useEffect(() => {
        if (!ref.current) return undefined;
        const el = ref.current;
        if (!('IntersectionObserver' in window)) {
            setW(targetW);
            return undefined;
        }
        const io = new IntersectionObserver(
            entries => {
                entries.forEach(e => {
                    if (e.isIntersecting) {
                        requestAnimationFrame(() => setW(targetW));
                        io.disconnect();
                    }
                });
            },
            { threshold: 0.25 }
        );
        io.observe(el);
        return () => io.disconnect();
    }, [targetW]);

    return (
        <div ref={ref} className={`b-bar ${product.id === 'doris' ? 'is-doris' : ''}`}>
            <div className="b-bar-label">
                <span title={product.name}>{product.name}</span>
            </div>
            <div className="b-bar-track">
                <div className="b-bar-fill" style={{ width: `${w}%` }} />
            </div>
            <div className="b-bar-value tabular">
                {product.totalRuntime != null ? `${product.totalRuntime.toFixed(1)}s` : '—'}
            </div>
        </div>
    );
}

function SummaryCard({
    bench,
    active,
    onToggle,
}: {
    bench: Benchmark;
    active: boolean;
    onToggle: () => void;
}): JSX.Element {
    const cardRef = useRef<HTMLButtonElement | null>(null);
    const [revealed, setRevealed] = useState(false);
    const sortedProducts = useMemo(
        () =>
            [...bench.products].sort((a, b) => {
                const ar = a.totalRuntime ?? Infinity;
                const br = b.totalRuntime ?? Infinity;
                return ar - br;
            }),
        [bench]
    );
    const max = useMemo(
        () => Math.max(...sortedProducts.map(p => p.totalRuntime || 0)),
        [sortedProducts]
    );

    useEffect(() => {
        if (!cardRef.current) return undefined;
        if (!('IntersectionObserver' in window)) {
            setRevealed(true);
            return undefined;
        }
        const node = cardRef.current;
        const io = new IntersectionObserver(
            entries => {
                entries.forEach(e => {
                    if (e.isIntersecting) {
                        setRevealed(true);
                        io.unobserve(node);
                    }
                });
            },
            { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }
        );
        io.observe(node);
        return () => io.disconnect();
    }, []);

    const handleEnter = () => {
        const card = cardRef.current;
        if (!card) return;
        const fills = card.querySelectorAll<HTMLElement>('.b-bar-fill');
        const widths = Array.from(fills).map(f => f.style.width);
        fills.forEach(f => {
            f.style.transition = 'none';
            f.style.width = '0%';
        });
        void card.offsetWidth;
        fills.forEach((f, i) => {
            f.style.transition = '';
            requestAnimationFrame(() => {
                f.style.width = widths[i];
            });
        });
    };

    return (
        <button
            ref={cardRef}
            type="button"
            className={`b-card ${active ? 'is-active' : ''} ${revealed ? 'is-visible' : ''}`}
            onClick={onToggle}
            onMouseEnter={handleEnter}
            data-reveal-local
        >
            <div className="b-card-head">
                <h3 className="b-card-title">{bench.name}</h3>
                <span className="b-card-tag">{bench.scale}</span>
            </div>
            <div className="b-card-metric">{translate({ id: "marketing.benchmarks.015", message: "Total Run Time" })}</div>
            <div className="b-bars">
                {sortedProducts.map(p => (
                    <SummaryBar key={p.id} product={p} max={max} />
                ))}
            </div>
            <div className="b-card-desc">{BENCH_DESC[bench.id] || ''}</div>
            <div className="b-card-tip">
                {active ? <>{translate({ id: "marketing.benchmarks.016", message: "Hide per-query breakdown ↑" })}</> : <>{translate({ id: "marketing.benchmarks.017", message: "See per-query breakdown ↓" })}</>}
            </div>
        </button>
    );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Detail strip — per-query grouped bars
 * ────────────────────────────────────────────────────────────────────────── */

function niceAxis(maxValue: number): { niceMax: number; ticks: number[] } {
    if (maxValue <= 0) return { niceMax: 1, ticks: [1, 0] };
    const roughStep = maxValue / 4;
    const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const normalized = roughStep / magnitude;
    let nice: number;
    if (normalized <= 1) nice = 1;
    else if (normalized <= 2) nice = 2;
    else if (normalized <= 5) nice = 5;
    else nice = 10;
    const step = nice * magnitude;
    const niceMax = Math.ceil(maxValue / step) * step;
    const ticks: number[] = [];
    for (let v = niceMax; v >= -1e-9; v -= step) ticks.push(Math.round(v * 1000) / 1000);
    return { niceMax, ticks };
}

function DetailStrip({ bench }: { bench: Benchmark }): JSX.Element {
    const sortedProducts = useMemo(
        () =>
            [...bench.products].sort((a, b) => {
                const ar = a.totalRuntime ?? Infinity;
                const br = b.totalRuntime ?? Infinity;
                return ar - br;
            }),
        [bench]
    );

    const dataMax = useMemo(() => {
        let m = 0;
        sortedProducts.forEach(p => {
            bench.queries.forEach(q => {
                const v = p.perQuery[q];
                if (v != null && v > m) m = v;
            });
        });
        return m;
    }, [sortedProducts, bench.queries]);

    // When a few engines run orders of magnitude slower than the rest, a linear
    // axis flattens the fast tier into invisibility. Cap the axis at ~10× the
    // median observation; bars that exceed the cap are rendered at chart height
    // with a "broken top" marker and their real value is in the hover tooltip.
    const cappedMax = useMemo(() => {
        const vals: number[] = [];
        sortedProducts.forEach(p => {
            bench.queries.forEach(q => {
                const v = p.perQuery[q];
                if (v != null) vals.push(v);
            });
        });
        if (vals.length < 4) return dataMax;
        const sorted = [...vals].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
        const max = sorted[sorted.length - 1];
        if (median <= 0) return dataMax;
        const capValue = median * 10;
        if (max <= capValue * 1.2) return dataMax;
        return capValue;
    }, [sortedProducts, bench.queries, dataMax]);

    const { niceMax, ticks: yticks } = useMemo(() => niceAxis(cappedMax), [cappedMax]);
    const isCapped = cappedMax < dataMax;

    const [animated, setAnimated] = useState(false);
    useEffect(() => {
        setAnimated(false);
        const t = setTimeout(() => setAnimated(true), 30);
        return () => clearTimeout(t);
    }, [bench.id]);

    const barW = 10;
    const barGap = 2;
    const clusterPad = 8;
    const clusterW =
        sortedProducts.length * barW + (sortedProducts.length - 1) * barGap + clusterPad * 2;

    const tipRef = useRef<HTMLDivElement | null>(null);
    const placeTip = (clientX: number, clientY: number) => {
        const el = tipRef.current;
        if (!el) return;
        // Keep tip within viewport: flip to the left of the cursor if it would
        // overflow the right edge.
        const offset = 14;
        const w = el.offsetWidth;
        const vw = window.innerWidth;
        const left = clientX + offset + w > vw ? clientX - offset - w : clientX + offset;
        el.style.left = `${left}px`;
        el.style.top = `${clientY + offset}px`;
    };
    const showTip = (e: React.MouseEvent, content: string) => {
        const el = tipRef.current;
        if (!el) return;
        el.textContent = content;
        el.style.opacity = '1';
        placeTip(e.clientX, e.clientY);
    };
    const moveTip = (e: React.MouseEvent) => {
        placeTip(e.clientX, e.clientY);
    };
    const hideTip = () => {
        const el = tipRef.current;
        if (!el) return;
        el.style.opacity = '0';
    };

    return (
        <div className="b-detail">
            <div className="b-detail-head">
                <h3 className="b-detail-title">
                    {bench.name} {translate({ id: "marketing.benchmarks.018", message: "per-query runtime" })}<span className="b-detail-title-sub">
                        {translate({ id: "marketing.benchmarks.019", message: "scale" })}{" "}{bench.scale} · {bench.queries.length} {translate({ id: "marketing.benchmarks.020", message: "queries" })}</span>
                </h3>
                <div className="b-detail-legend">
                    {sortedProducts.map(p => (
                        <span key={p.id} className="b-detail-legend-item">
                            <span
                                className="b-detail-legend-swatch"
                                style={{ background: PRODUCT_COLORS[p.id] || 'rgba(245,239,228,0.4)' }}
                            />
                            {p.name}
                        </span>
                    ))}
                    <span className="b-detail-legend-item" style={{ color: 'rgba(255,92,57,0.85)' }}>
                        <span
                            className="b-detail-legend-swatch"
                            style={{ background: 'transparent', border: '1px dashed rgba(255,92,57,0.7)' }}
                        />
                        {translate({ id: "marketing.benchmarks.021", message: "Failed" })}</span>
                </div>
            </div>
            <div className="b-detail-scroll">
                <div
                    className="b-chart"
                    style={{ minWidth: 60 + bench.queries.length * clusterW + 24 }}
                >
                    <div className="b-chart-yaxis" aria-hidden="true">
                        {yticks.map((t, i) => (
                            <span key={i}>{t}{translate({ id: "marketing.benchmarks.022", message: "s" })}</span>
                        ))}
                    </div>
                    <div className="b-chart-grid" aria-hidden="true" />
                    <div className="b-chart-body">
                        {bench.queries.map((q, qi) => (
                            <div key={q} className="b-cluster" style={{ width: clusterW }}>
                                <div className="b-cluster-bars" style={{ gap: barGap }}>
                                    {sortedProducts.map((p, pi) => {
                                        const v = p.perQuery[q];
                                        const failed = v == null;
                                        const overCap = !failed && (v as number) > niceMax;
                                        const h = failed
                                            ? 18
                                            : overCap
                                                ? 230
                                                : Math.max(2, ((v as number) / niceMax) * 230);
                                        const color = PRODUCT_COLORS[p.id] || 'rgba(245,239,228,0.4)';
                                        const style: CSSProperties = {
                                            width: barW,
                                            height: animated ? (failed ? 18 : h) : 0,
                                            // Use backgroundColor (not the `background` shorthand) so the
                                            // `.is-over-cap` gradient overlay in SCSS isn't wiped out.
                                            backgroundColor: failed ? undefined : color,
                                            transitionDelay: `${Math.min(qi * 12 + pi * 30, 1100)}ms`,
                                        };
                                        const tipText = `${p.name} · ${q} · ${
                                            failed ? translate({ id: 'marketing.benchmarks.failedTooltip', message: 'failed' }) : `${(v as number).toFixed(2)}s`
                                        }`;
                                        return (
                                            <span
                                                key={p.id}
                                                className={`b-cluster-bar ${p.id === 'doris' ? 'is-doris' : ''} ${
                                                    failed ? 'is-failed' : ''
                                                } ${overCap ? 'is-over-cap' : ''}`}
                                                style={style}
                                                onMouseEnter={e => showTip(e, tipText)}
                                                onMouseMove={moveTip}
                                                onMouseLeave={hideTip}
                                            />
                                        );
                                    })}
                                </div>
                                <div className="b-cluster-label">{q.replace(/^query0?/, 'q')}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="b-detail-env">
                <ul className="b-detail-env-list">
                    {sortedProducts.map(p => {
                        const partial = p.queriesCompleted < p.queriesTotal;
                        return (
                            <li
                                key={p.id}
                                className={`b-detail-env-prod ${p.id === 'doris' ? 'is-doris' : ''}`}
                            >
                                <span className="b-detail-env-prod-name">
                                    {p.name} {p.version}
                                </span>
                                <span>
                                    {' · '}
                                    {p.clusterSize} × {p.machine}
                                </span>
                                {partial ? (
                                    <span className="b-detail-env-partial">
                                        {' · '}{translate({ id: "marketing.benchmarks.023", message: "completed" })}{" "}{p.queriesCompleted} / {p.queriesTotal}
                                    </span>
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
            </div>
            <div className="b-detail-foot">
                {translate({ id: "marketing.benchmarks.024", message: "Hover any bar for its exact runtime. Hatched bars timed out." })}{isCapped ? (
                    <>
                        {' '}{translate({ id: "marketing.benchmarks.025", message: "Bars with a broken top run past the visible scale; hover for the real number." })}</>
                ) : null}
            </div>
            <div ref={tipRef} className="b-floating-tip" aria-hidden="true" />
        </div>
    );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Comparison section
 * ────────────────────────────────────────────────────────────────────────── */

interface ComparisonProps {
    dataset: BenchmarkDataset;
    title: string;
    subtitle: React.ReactNode;
    reportHref?: string;
}

function Comparison({ dataset, title, subtitle, reportHref }: ComparisonProps): JSX.Element {
    const [activeTab, setActiveTab] = useState<string>(dataset.tabs[0].id);
    const [expanded, setExpanded] = useState<string | null>(null);

    const tab = dataset.tabs.find(t => t.id === activeTab) ?? dataset.tabs[0];
    const expandedBench = tab.benchmarks.find(b => b.id === expanded);
    const colsClass = `is-cols-${tab.benchmarks.length}`;

    const switchTab = (id: string) => {
        setActiveTab(id);
        setExpanded(null);
    };

    return (
        <section className="b-cmp">
            <div className="b-cmp-bggrid" aria-hidden="true" />
            <div className="b-container">
                <div className="b-cmp-head" data-reveal>
                    <h2 className="b-cmp-title">{title}</h2>
                    <p className="b-cmp-sub">{subtitle}</p>
                    {reportHref ? (
                        <a
                            className="b-btn b-btn-report"
                            href={reportHref}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {translate({ id: "marketing.benchmarks.026", message: "See Report ↗" })}</a>
                    ) : (
                        <button
                            type="button"
                            className="b-btn b-btn-report"
                            disabled
                            aria-disabled="true"
                        >
                            {translate({ id: "marketing.benchmarks.027", message: "See Report (Coming Soon)" })}</button>
                    )}
                </div>

                <div className="b-tabs" role="tablist" data-reveal>
                    {dataset.tabs.map(t => (
                        <button
                            key={t.id}
                            role="tab"
                            type="button"
                            aria-selected={t.id === activeTab}
                            className={`b-tab ${t.id === activeTab ? 'is-active' : ''}`}
                            onClick={() => switchTab(t.id)}
                        >
                            {t.label}
                            {TAB_DESCRIPTIONS[t.id] ? (
                                <span className="b-tab-tip" role="tooltip">
                                    {TAB_DESCRIPTIONS[t.id]}
                                </span>
                            ) : null}
                        </button>
                    ))}
                </div>

                <div className={`b-sum-row ${colsClass}`}>
                    {tab.benchmarks.map(b => (
                        <SummaryCard
                            key={b.id}
                            bench={b}
                            active={expanded === b.id}
                            onToggle={() => setExpanded(expanded === b.id ? null : b.id)}
                        />
                    ))}
                </div>

                {expandedBench ? (
                    <DetailStrip bench={expandedBench} />
                ) : null}
            </div>
        </section>
    );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Reproduce section
 * ────────────────────────────────────────────────────────────────────────── */

interface StepLine {
    p?: string;
    cmd?: string;
    arg?: string;
    c?: string;
}

interface ReproStep {
    id: number;
    title: string;
    body: string;
    promptLine: string;
    file: string;
    lines: StepLine[];
}

const METHODOLOGY: { label: string; body: string }[] = [
    {
        label: translate({ id: "marketing.benchmarks.028", message: "What we measure" }),
        body: translate({ id: "marketing.benchmarks.029", message: "Per-query runtime, summed across the selected queries for each benchmark." }),
    },
    {
        label: translate({ id: "marketing.benchmarks.030", message: "Runs per query" }),
        body: translate({ id: "marketing.benchmarks.031", message: "Each query runs at least 3×. Cold = first run; hot = faster of runs 2 and 3." }),
    },
    {
        label: translate({ id: "marketing.benchmarks.032", message: "Cache control" }),
        body: translate({ id: "marketing.benchmarks.033", message: "Result caches disabled on every engine. Doris BE caches cleared before cold runs." }),
    },
    {
        label: translate({ id: "marketing.benchmarks.034", message: "Hardware parity" }),
        body: translate({ id: "marketing.benchmarks.035", message: "Same region and VPC across engines, with identical machine class for each cluster." }),
    },
    {
        label: translate({ id: "marketing.benchmarks.036", message: "Data parity" }),
        body: translate({ id: "marketing.benchmarks.037", message: "Same source data loaded into each engine before the run, in its native format." }),
    },
    {
        label: translate({ id: "marketing.benchmarks.038", message: "Transparency" }),
        body: translate({ id: "marketing.benchmarks.039", message: "All scripts, queries, configs, and per-run metadata are published in the repo." }),
    },
];

const REPRO_STEPS: ReproStep[] = [
    {
        id: 1,
        title: translate({ id: "marketing.benchmarks.040", message: "Clone the benchmark scripts" }),
        body: translate({ id: "marketing.benchmarks.041", message: "Pull the benchmark repository onto the machine that will drive the run." }),
        promptLine: 'user@bench ~ %',
        file: 'shell',
        lines: [
            { p: '$ ', cmd: 'git clone', arg: 'https://github.com/velodb-dev/benchmarks' },
            { c: "Cloning into 'benchmarks'…" },
            { c: 'remote: Enumerating objects: 1,842, done.' },
            { c: 'Receiving objects: 100% (1,842/1,842), 4.21 MiB | 8.32 MiB/s, done.' },
            { p: '$ ', cmd: 'cd', arg: 'benchmarks' },
        ],
    },
    {
        id: 2,
        title: translate({ id: "marketing.benchmarks.042", message: "Configure your Doris cluster endpoint" }),
        body:
            translate({ id: "marketing.benchmarks.043", message: "Open the config file and fill in the host, port, user, password, and database for your Doris cluster." }),
        promptLine: 'user@bench ~/benchmarks %',
        file: 'benchmark.yaml',
        lines: [
            { p: '$ ', cmd: 'vim', arg: 'benchmarks/clickbench/doris/benchmark.yaml' },
            { c: '# fill in:' },
            { c: '#   host: <your-doris-fe-host>' },
            { c: '#   port: 9030' },
            { c: '#   user: root' },
            { c: '#   password: <your-password>' },
            { c: '#   database: benchmark' },
        ],
    },
    {
        id: 3,
        title: translate({ id: "marketing.benchmarks.044", message: "Install third-party tooling" }),
        body:
            translate({ id: "marketing.benchmarks.045", message: "The runner relies on a few CLI clients (mysql, jq, hyperfine). One make target installs them all." }),
        promptLine: 'user@bench ~/benchmarks %',
        file: 'shell',
        lines: [
            { p: '$ ', cmd: 'make', arg: 'thirdparty' },
            { c: '→ Installing mysql-client … ok' },
            { c: '→ Installing jq           … ok' },
            { c: '→ Installing hyperfine    … ok' },
            { c: 'Third-party tooling ready.' },
        ],
    },
    {
        id: 4,
        title: translate({ id: "marketing.benchmarks.046", message: "Run the benchmark and generate the report" }),
        body:
            translate({ id: "marketing.benchmarks.047", message: "Kick off the run, then collect the report. The runner prints a per-query summary as it goes." }),
        promptLine: 'user@bench ~/benchmarks %',
        file: 'shell',
        lines: [
            { p: '$ ', cmd: 'bash', arg: 'benchmark.sh --config benchmarks/clickbench/doris/benchmark.yaml' },
            { c: '[ssb]  q1.1 … 0.149s   q1.2 … 0.106s   q1.3 … 0.099s' },
            { c: '[ssb]  q2.1 … 1.162s   q2.2 … 1.237s   q2.3 … 1.107s' },
            { c: '[ssb]  q3.1 … 2.223s   …' },
            { c: 'Benchmark complete · 13/13 queries · 11.559 s total' },
            { p: '$ ', cmd: 'make', arg: 'result' },
            { c: '→ Wrote results to results/aws.32C.json' },
        ],
    },
];

function ReproSection(): JSX.Element {
    const [active, setActive] = useState(1);
    const step = REPRO_STEPS.find(s => s.id === active) ?? REPRO_STEPS[0];

    return (
        <section className="b-repro">
            <div className="b-container">
                <div className="b-repro-head" data-reveal>
                    <h2 className="b-repro-title">
                        {translate({ id: "marketing.benchmarks.048", message: "Run it yourself" })}<br />{translate({ id: "marketing.benchmarks.049", message: "in five minutes." })}</h2>
                    <p className="b-repro-sub">
                        {translate({ id: "marketing.benchmarks.050", message: "Every number above is reproducible from open scripts. Four steps, four shell commands. Click a step to see what runs." })}</p>
                </div>
                <div className="b-method" data-reveal data-reveal-delay="1">
                    <div className="b-method-head">
                        <span className="b-eyebrow">
                            <span className="b-eyebrow-line" />
                            {translate({ id: "marketing.benchmarks.051", message: "How we measure" })}</span>
                        <a
                            className="b-method-link"
                            href="https://github.com/velodb-dev/benchmarks#readme"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            {translate({ id: "marketing.benchmarks.052", message: "Read the full methodology ↗" })}</a>
                    </div>
                    <div className="b-method-grid">
                        {METHODOLOGY.map(m => (
                            <div key={m.label} className="b-method-item">
                                <div className="b-method-label">{m.label}</div>
                                <div className="b-method-body">{m.body}</div>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="b-repro-grid" data-reveal>
                    <div className="b-steps">
                        {REPRO_STEPS.map(s => (
                            <button
                                key={s.id}
                                type="button"
                                className={`b-step ${s.id === active ? 'is-active' : ''}`}
                                onClick={() => setActive(s.id)}
                            >
                                <div className="b-step-num">0{s.id}</div>
                                <div>
                                    <h4 className="b-step-title">{s.title}</h4>
                                    <p className="b-step-body">{s.body}</p>
                                </div>
                            </button>
                        ))}
                    </div>

                    <div className="b-term">
                        <div className="b-term-bar">
                            <span className="b-term-dots">
                                <span /><span /><span />
                            </span>
                            <span className="b-term-title">
                                <span>{step.promptLine}</span>
                                <span className="b-term-step">{translate({ id: "marketing.benchmarks.053", message: "— step 0" })}{step.id}</span>
                            </span>
                            <span>{step.file}</span>
                        </div>
                        <pre key={step.id}>
                            {step.lines.map((ln, i) => (
                                <Fragment key={i}>
                                    {ln.p ? <span className="c-prompt">{ln.p}</span> : null}
                                    {ln.cmd ? <span className="c-cmd">{ln.cmd}</span> : null}
                                    {ln.arg ? (
                                        <>
                                            {' '}
                                            <span className="c-arg">{ln.arg}</span>
                                        </>
                                    ) : null}
                                    {ln.c ? <span className="c-comment">{ln.c}</span> : null}
                                    {'\n'}
                                </Fragment>
                            ))}
                            <span className="c-prompt">$ </span>
                            <span className="b-term-cursor" />
                        </pre>
                    </div>
                </div>
            </div>
        </section>
    );
}

/* ──────────────────────────────────────────────────────────────────────────
 * CTA
 * ────────────────────────────────────────────────────────────────────────── */

function CTA(): JSX.Element {
    return (
        <section className="b-cta">
            <div className="b-container b-cta-inner">
                <h2 className="b-cta-title" data-reveal data-reveal-delay="1">
                    {translate({ id: "marketing.benchmarks.054", message: "Try Apache" })}{" "}<span className="b-accent">Doris</span> {translate({ id: "marketing.benchmarks.055", message: "on" })}<br />{translate({ id: "marketing.benchmarks.056", message: "your own data." })}</h2>
                <div className="b-cta-actions" data-reveal data-reveal-delay="2">
                    <Link
                        className="b-btn b-btn-yellow"
                        to="/docs/dev/getting-started/quick-start"
                    >
                        <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            aria-hidden="true"
                        >
                            <path d="M12 4v12m0 0l-5-5m5 5l5-5M4 20h16" />
                        </svg>
                        {translate({ id: "marketing.benchmarks.057", message: "Get Started" })}</Link>
                </div>
            </div>
        </section>
    );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Top-level
 * ────────────────────────────────────────────────────────────────────────── */

export default function BenchmarkNext(): JSX.Element {
    useRevealObserver();
    return (
        <LayoutNext
            title={translate({ id: "marketing.benchmarks.058", message: "Apache Doris Benchmarks: SQL Analytics and Agent Observability" })}
            description={translate({ id: "marketing.benchmarks.059", message: "Apache Doris benchmark results against ClickHouse, Redshift, Snowflake, Trino, Elasticsearch, OpenSearch, PostgreSQL, and DuckDB on structured analytics (SSB, TPC-H, TPC-DS) and AI-agent observability workloads." })}
        >
            <div className="bench-next">
                <Hero />
                <Comparison
                    dataset={DATA}
                    title={translate({ id: "marketing.benchmarks.060", message: "Structured analytics, query by query." })}
                    subtitle={
                        <>
                            {translate({ id: "marketing.benchmarks.061", message: "Doris versus ClickHouse, Redshift, Snowflake, and Trino on" })}{' '}
                            <a
                                href="https://www.cs.umb.edu/~poneil/StarSchemaB.PDF"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {translate({ id: "marketing.benchmarks.062", message: "Star Schema Benchmark" })}</a>
                            ,{' '}
                            <a
                                href="https://www.tpc.org/tpch/"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {translate({ id: "marketing.benchmarks.063", message: "TPC-H" })}</a>
                            {translate({ id: "marketing.benchmarks.064", message: ", and" })}{' '}
                            <a
                                href="https://www.tpc.org/tpcds/"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                {translate({ id: "marketing.benchmarks.065", message: "TPC-DS" })}</a>
                            {translate({ id: "marketing.benchmarks.066", message: ". All three lean heavily on joins and analytical SQL, which is what Doris was built for. Click any benchmark to see per-query times." })}</>
                    }
                />
                <Comparison
                    dataset={AGENTLOG_DATA}
                    title={translate({ id: "marketing.benchmarks.067", message: "Agent observability, query by query." })}
                    reportHref="https://www.velodb.io/blog/agentlogsbench-apache-doris-in-ai-observability"
                    subtitle={
                        <>
                            {translate({ id: "marketing.benchmarks.068", message: "AI-agent observability logs: trace replay, incident phrase retrieval, and rollups over evolving payload fields. Doris against ClickHouse, Elasticsearch, OpenSearch, PostgreSQL, and DuckDB on the same data. Click any workload to see per-query times." })}</>
                    }
                />
                {/* <ReproSection /> hidden for now; revisit later */}
                <CTA />
            </div>
        </LayoutNext>
    );
}
