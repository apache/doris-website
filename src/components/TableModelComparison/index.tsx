import React, {useEffect, useRef, useState} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import styles from './styles.module.scss';

const morning = {time: '09:00', clicks: 10};
const afternoon = {time: '15:00', clicks: 12};
const scenarios = {
    ordered: {zh: '依次写入', en: 'In order', rows: [morning, afternoon]},
    late: {zh: '旧数据晚到', en: 'Late arrival', rows: [afternoon, morning]},
    repeat: {zh: '重复写入', en: 'Duplicate write', rows: [morning, afternoon, afternoon]},
};
type Scenario = keyof typeof scenarios;
const scenarioOrder = Object.keys(scenarios) as Scenario[];
const dwellSeconds = 5;

const scenarioIcons: Record<Scenario, string> = {
    ordered: 'M3 7h9M3 12h17m-5-5 5 5-5 5M3 17h6',
    late: 'M3 5v5h5M3.5 10a9 9 0 1 1 1.2 7M12 7v5l3 2',
    repeat: 'M5 8a5 5 0 0 1 4-2h12l-4-4m4 4-4 4M19 16a5 5 0 0 1-4 2H3l4 4m-4-4 4-4',
};

function SupportMark({supported}: {supported: boolean}) {
    const zh = useDocusaurusContext().i18n.currentLocale === 'zh-CN';
    const label = supported ? (zh ? '支持' : 'Supported') : (zh ? '不支持' : 'Unsupported');
    return (
        <svg className={styles.supportMark} role="img" aria-label={label} viewBox="0 0 24 24">
            <title>{label}</title>
            <path d={supported ? 'M4 12.5L9.5 18L20 6' : 'M5.5 5.5L18.5 18.5M18.5 5.5L5.5 18.5'} />
        </svg>
    );
}

export const Supported = () => <SupportMark supported />;
export const Unsupported = () => <SupportMark supported={false} />;

function Underline() {
    return (
        <svg className={styles.underline} aria-hidden="true" viewBox="0 0 160 8" preserveAspectRatio="none">
            <path d="M2 5Q29 2 81 2.2T159 4.6C111 4.8 62 4.2 3 7Q0 7 2 5Z" />
            <path d="M18 5Q58 3 148 5.6Q99 5 18 6Z" />
        </svg>
    );
}

function Report({time, clicks}: typeof morning) {
    return (
        <span className={styles.report}>
            <svg className={styles.frame} aria-hidden="true" viewBox="0 0 178 56" preserveAspectRatio="none">
                <path d="M3 6Q2 3 8 3Q69 2 159 3L175 18Q174 35 175 51Q175 54 171 53Q99 52 5 53Q2 53 3 49Q2 32 3 5Z" />
                <path d="M159 3L160 19L175 18" />
            </svg>
            <svg className={styles.clock} aria-hidden="true" viewBox="0 0 26 26">
                <path d="M13 2C27 1 28 23 14 24C-1 25 -2 3 13 2ZM13 6L12.8 13L18 16" />
            </svg>
            <span>{time}</span>
            <strong>{clicks}<Underline /></strong>
        </span>
    );
}

function Result({model, label, rows}: {model: string; label: string; rows: (typeof morning)[]}) {
    return (
        <div className={styles.result}>
            <div className={styles.model}>{model} Key<Underline /></div>
            <span className={styles.label}>{label}</span>
            <div className={styles.tableArea}>
                <div className={styles.sheet}>
                    <svg className={styles.frame} aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <path d="M0 5Q0 0 2 0Q20 -1 50 0T98 0Q100 0 100 5L100.3 95Q100 100 98 100Q45 101 2 99.5Q0 100 0 95L0.2 3" />
                        <path d="M56 0Q55.5 44 56.4 100" />
                    </svg>
                    {rows.map(({time, clicks}, index) => (
                        <div className={styles.row} key={index}>
                            <span>{time}</span><strong>{clicks}</strong>
                        </div>
                    ))}
                </div>
            </div>
            <span className={styles.count}>COUNT(*) = {rows.length}</span>
        </div>
    );
}

export default function TableModelComparison() {
    const zh = useDocusaurusContext().i18n.currentLocale === 'zh-CN';
    const figure = useRef<HTMLElement>(null);
    const [scenario, setScenario] = useState<Scenario>('ordered');
    const [paused, setPaused] = useState(false);
    const [visible, setVisible] = useState(false);
    const [sequence, setSequence] = useState(false);

    useEffect(() => {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const respectMotionPreference = () => {
            if (motion.matches) setPaused(true);
        };
        respectMotionPreference();
        motion.addEventListener('change', respectMotionPreference);

        let inView = !window.IntersectionObserver;
        const syncVisibility = () => setVisible(inView && !document.hidden);
        const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting;
            syncVisibility();
        });
        if (figure.current) observer?.observe(figure.current);
        syncVisibility();
        document.addEventListener('visibilitychange', syncVisibility);
        return () => {
            observer?.disconnect();
            document.removeEventListener('visibilitychange', syncVisibility);
            motion.removeEventListener('change', respectMotionPreference);
        };
    }, []);

    useEffect(() => {
        if (paused || !visible) return;
        const timer = window.setTimeout(() => {
            const next = (scenarioOrder.indexOf(scenario) + 1) % scenarioOrder.length;
            setScenario(scenarioOrder[next]);
        }, dwellSeconds * 1000);
        return () => window.clearTimeout(timer);
    }, [paused, visible, scenario]);

    function selectScenario(key: Scenario) {
        setPaused(key === scenario ? !paused : true);
        setScenario(key);
    }

    const {rows} = scenarios[scenario];
    const byTime = [...rows].sort((a, b) => a.time.localeCompare(b.time));
    const latestReport = byTime[byTime.length - 1];
    const useReportTime = scenario === 'late' && sequence;
    const latest = useReportTime ? latestReport : rows[rows.length - 1];
    const sum = rows.reduce((total, row) => total + row.clicks, 0);

    return (
        <figure className={styles.figure} ref={figure}>
            <figcaption>
                {zh ? '切换写入场景，对比查询结果' : 'Choose a write scenario to compare query results'}
                <span className={styles.playbackHint} role="status">
                    <span aria-hidden={paused}>
                        {zh ? `每 ${dwellSeconds} 秒自动切换，点击任一场景暂停` : `Changes every ${dwellSeconds} seconds. Select a scenario to pause.`}
                    </span>
                    <span aria-hidden={!paused}>
                        {zh ? '已暂停，再次点击当前场景继续轮播' : 'Paused. Select the same scenario again to resume.'}
                    </span>
                </span>
            </figcaption>
            <div className={styles.controls} role="group" aria-label={zh ? '写入场景' : 'Write scenario'}>
                {scenarioOrder.map(key => (
                    <button key={key} type="button" aria-pressed={scenario === key} onClick={() => selectScenario(key)}>
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                            <path d={scenarioIcons[key]} />
                        </svg>
                        {zh ? scenarios[key].zh : scenarios[key].en}
                    </button>
                ))}
            </div>
            <div aria-live={paused ? 'polite' : 'off'} aria-atomic="true">
                <div className={styles.inputs} data-batches={rows.length}>
                    {rows.map((row, index) => (
                        <React.Fragment key={index}>
                            {index > 0 && (
                                <svg aria-hidden="true" viewBox="0 0 44 36">
                                    <path d="M2 11L24 10.5L24 2L42 18L24 34L24 25Q13 24 2 25Z" />
                                    <path d="M4 16L8 13M4 21L14 13M8 23L20 13M14 22L27 12M20 22L31 13M26 22L34 15M27 27L38 18" />
                                </svg>
                            )}
                            <Report {...row} />
                        </React.Fragment>
                    ))}
                </div>
                <svg className={styles.branches} aria-hidden="true" viewBox="0 0 720 60" preserveAspectRatio="none">
                    <path d="M120 54C127 5 323 27 360 5M360 54Q358 33 360 5M600 54C590 5 397 27 360 5" />
                    <path d="M111 40L120 55L133 44M350 43L360 55L370 43M587 44L600 55L608 40" />
                    <circle cx="360" cy="5" r="2.5" />
                </svg>
                <div className={styles.results}>
                    <Result model="Duplicate" rows={byTime} label={zh ? '保留每次上报' : 'Keep every report'} />
                    <Result model="Unique" rows={[latest]} label={useReportTime
                        ? (zh ? '按上报时间取最新值' : 'Latest report time')
                        : (zh ? '按写入版本取最新值' : 'Latest write version')} />
                    <Result model="Aggregate" rows={[{time: latestReport.time, clicks: sum}]} label={zh ? '按 SUM 累加点击数' : 'Sum all clicks'} />
                </div>
                <div className={styles.note}>
                    <div aria-hidden={scenario !== 'ordered'}>
                        {zh ? '如果 12 是当天累计值，选主键模型。如果 12 是新增量，选 SUM 聚合。'
                            : 'Use Unique Key for a running total of 12, or SUM for 12 additional clicks.'}
                    </div>
                    <div aria-hidden={scenario !== 'late'}>
                        <div>{sequence
                            ? (zh ? '15:00 的上报时间更晚，主键表保留 12。' : 'The 15:00 report has the later timestamp. Unique Key keeps 12.')
                            : (zh ? '09:00 的记录最后写入，主键表的点击数从 12 变回 10。' : 'The 09:00 report arrived last. The Unique Key value drops from 12 to 10.')}</div>
                        <label className={styles.sequence}>
                            <input
                                type="checkbox"
                                checked={sequence}
                                onFocus={() => setPaused(true)}
                                onChange={event => {
                                    setPaused(true);
                                    setSequence(event.target.checked);
                                }}
                            />
                            {zh ? '将上报时间设为主键表的顺序列（Sequence Column）' : 'Use report time as the Sequence column for Unique Key'}
                        </label>
                    </div>
                    <div aria-hidden={scenario !== 'repeat'}>
                        {zh ? '15:00 的记录成功写入了两次。SUM 重复累加了 12，汇总值从 22 变为 34。'
                            : 'The 15:00 report was committed twice. SUM counts the extra 12 again, raising the total from 22 to 34.'}
                    </div>
                </div>
            </div>
        </figure>
    );
}
