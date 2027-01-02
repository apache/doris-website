import React, {useState} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import styles from './styles.module.scss';

const partitions = ['p250101', 'p250102'];
const bucketCount = 8;
const predicates = ["dt = '2025-01-02'", 'seller_id = 42', 'order_id = 1002'];
const states = ['scan', 'bucket', 'partition'] as const;
type State = typeof states[number];

function Tablet({state}: {state: State}) {
    return (
        <svg aria-hidden="true" viewBox="0 0 36 28" preserveAspectRatio="none" className={styles[state]}>
            <path d="M4 2.4 Q17 1.5 32 2.3 Q34.5 2.5 34 6 L33.7 23 Q33.5 26 31 25.8 Q14 25.2 5 26 Q2 26 2.2 22 L1.8 5 Q2 2 5 2.4Z" />
            {state === 'scan' && <path d="M9 10 Q17 9.5 27 10 M9 17 L21 17.3" />}
            {state === 'partition' && <path d="M4 14 L14 4 M6 24 L26 4 M18 24 L32 10 M29 24 L32 21" />}
        </svg>
    );
}

export default function TabletPruning() {
    const zh = useDocusaurusContext().i18n.currentLocale === 'zh-CN';
    const [filters, setFilters] = useState([true, true, false]);
    const [date, seller, order] = filters;
    const conditions = predicates.filter((_, i) => filters[i]);
    const selected = date ? 1 : partitions.length;
    const labels = zh ? ['1 月 2 日', '商家 42', '订单 1002'] : ['Jan 2', 'Seller 42', 'Order 1002'];
    const days = zh ? ['1 月 1 日', '1 月 2 日'] : ['Jan 1', 'Jan 2'];
    const legend = zh ? ['计划扫描', '分桶裁剪', '分区裁剪'] : ['Scan', 'Bucket pruned', 'Partition pruned'];

    // Zero-based slots for the example BIGINT keys: CRC32 of the little-endian values modulo 8.
    // A missing key leaves all buckets eligible in each selected partition.
    const layouts = [
        {name: 'HASH(seller_id)', slot: seller ? 7 : null},
        {name: 'HASH(order_id)', slot: order ? 5 : null},
        {name: 'HASH(seller_id, order_id)', slot: seller && order ? 0 : null},
        {name: 'RANDOM', slot: null},
    ];

    return (
        <figure className={styles.figure}>
            <figcaption className={styles.title}>
                {zh ? '同一条查询会选中几个 Tablet？' : 'How many Tablets does the same query select?'}
            </figcaption>
            <div className={styles.filters} role="group" aria-label={zh ? '查询条件' : 'Query filters'}>
                {labels.map((label, i) => (
                    <label key={predicates[i]}>
                        <input
                            type="checkbox"
                            checked={filters[i]}
                            onChange={() => setFilters(previous => previous.map((on, j) => j === i ? !on : on))}
                        />
                        {label}
                    </label>
                ))}
            </div>
            <div className={styles.query}>
                {conditions.length ? conditions.map((condition, i) => (
                    <span key={condition}>{i === 0 ? 'WHERE ' : ' AND '}{condition}</span>
                )) : (zh ? '无过滤条件' : 'No filters')}
            </div>
            <div aria-live="polite" aria-atomic="true">
                <div className={styles.line}>
                    <strong>{zh ? '预计扫描范围' : 'Expected scan'}</strong>
                    <span>partitions={selected}/{partitions.length}</span>
                </div>
                <div className={styles.days}>
                    {partitions.map((name, i) => (
                        <span key={name} className={date && i === 0 ? styles.skipped : undefined}>
                            {days[i]} <small>{name}</small>
                        </span>
                    ))}
                </div>
                {layouts.map(({name, slot}) => (
                    <div key={name} className={styles.row}>
                        <div className={styles.line}>
                            <span>{name}</span>
                            <span className={slot === null ? undefined : styles.pruned}>
                                tablets={selected * (slot === null ? bucketCount : 1)}/{selected * bucketCount}
                            </span>
                        </div>
                        <div className={styles.days} aria-hidden="true">
                            {partitions.map((partition, i) => (
                                <div className={styles.buckets} key={partition}>
                                    {Array.from({length: bucketCount}, (_, j) => {
                                        const pruned = slot !== null && slot !== j;
                                        const state = date && i === 0 ? 'partition' : pruned ? 'bucket' : 'scan';
                                        return <Tablet key={j} state={state} />;
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
            <div className={styles.legend}>
                {states.map((state, i) => <span key={state}><Tablet state={state} />{legend[i]}</span>)}
            </div>
        </figure>
    );
}
