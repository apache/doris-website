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
import React, { useState } from 'react';
import { Box, Code, Flow, Note, Wire } from './Flow';

type Props = { mode: number; choose: (mode: number) => void };

// Every step of an agent run carries its own fields. Step 4 reports the timeout
// in its message, while step 2 keeps it in a list that a message search misses.
const term = 'timeout';
const steps = [
    { kind: 'Model', payload: { message: '"Plan the lookup"', tokens: '412' } },
    { kind: 'Tool', payload: { message: '"Order found"', details: '["retry", "timeout"]' } },
    { kind: 'Model', payload: { message: '"Draft a reply"', tokens: '655' } },
    { kind: 'Tool', payload: { message: '"Upstream timeout"', status: '504' } },
];

function Traces({ mode }: Props) {
    const rows = steps.map(({ kind, payload }) => {
        const fields = Object.entries(payload).map(([name, value]) => ({
            name,
            text: value.split(term),
            searched: mode === 1 || name === 'message',
        }));
        return { kind, fields, match: fields.some(({ text, searched }) => searched && text.length > 1) };
    });
    return (
        <>
            <Code
                sql={`SELECT step FROM agent_steps
WHERE ${mode ? 'payload' : "payload['message']"} MATCH_ANY '${term}'
ORDER BY step;`}
                active={[2]}
            />
            <div className="trace" key={mode}>
                <div className="demo-summary">
                    <span>Four steps of one agent run</span>
                    <strong>{rows.filter(row => row.match).length} of 2 timeouts found</strong>
                </div>
                <ol>
                    {rows.map(({ kind, fields, match }, i) => (
                        <li
                            key={i}
                            data-match={match}
                            data-kind={kind.toLowerCase()}
                            style={{ '--delay': 200 + i * 160 + 'ms' } as React.CSSProperties}
                        >
                            <span className="trace-step" aria-hidden="true">
                                {i + 1}
                            </span>
                            <div className="trace-card">
                                <span className="trace-role">{kind}</span>
                                <code>
                                    {fields.map(({ name, text, searched }) => (
                                        <span key={name} data-searched={searched}>
                                            {`"${name}": ${text[0]}`}
                                            {text.length > 1 && <mark>{term}</mark>}
                                            {text[1]}
                                        </span>
                                    ))}
                                </code>
                                {match && (
                                    <span className="trace-hit" aria-label="Matched">
                                        <svg
                                            viewBox="0 0 16 16"
                                            width="12"
                                            height="12"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2.2"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            aria-hidden="true"
                                        >
                                            <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                                        </svg>
                                        Match
                                    </span>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            </div>
            <Note>
                {mode
                    ? 'Searching the whole payload finds both, and you don’t need to know a single field name.'
                    : 'A search on message misses step 2, where the tool reported the timeout in its details.'}
            </Note>
        </>
    );
}

const paths = ['region', 'tier', 'host', 'zone'];
function Fields({ mode }: Props) {
    const [picked, setPicked] = useState([0, 1]);
    const projected = paths.filter((_, i) => picked.includes(i));
    const columns = projected.map(field => "attrs['" + field + "']");
    const sql =
        'SELECT ' +
        columns.slice(0, 2).join(', ') +
        (columns.length > 2 ? ',\n       ' + columns.slice(2).join(', ') : '') +
        '\nFROM events;';
    function toggle(i: number) {
        if (picked.includes(i)) {
            if (picked.length > 1) setPicked(picked.filter(n => n !== i));
        } else setPicked([...picked, i]);
    }
    return (
        <>
            <Code sql={sql} active={columns.length > 2 ? [1, 2] : [1]} />
            <div className="path-picker" role="group" aria-label="Choose the projected VARIANT fields">
                {paths.map((name, i) => (
                    <button
                        key={name}
                        type="button"
                        aria-pressed={picked.includes(i)}
                        disabled={picked.length === 1 && picked[0] === i}
                        onClick={() => toggle(i)}
                    >
                        {name}
                    </button>
                ))}
            </div>
            <Flow
                height={145}
                label={
                    mode
                        ? 'Fetch metadata on demand using lightweight pointers'
                        : 'Read all column metadata from the segment footer'
                }
            >
                {paths.map((field, i) => {
                    const x = i * 140 + 70,
                        read = !mode || picked.includes(i);
                    return (
                        <g key={field}>
                            <Wire key={sql + mode} path={`M${x} 94V62`} on={read} delay={i * 70} />
                            <Box
                                x={x}
                                y={39}
                                w={127}
                                h={45}
                                title={field}
                                icon="file"
                                tone={read ? 'active' : 'muted'}
                                delay={280 + i * 70}
                                action={picked.length === 1 && picked[0] === i ? undefined : () => toggle(i)}
                                hint={(picked.includes(i) ? 'Remove ' : 'Add ') + field + ' in SELECT'}
                            />
                        </g>
                    );
                })}
                <Box
                    x={280}
                    y={114}
                    w={546}
                    title={mode ? 'V3 footer   /   metadata pointers' : 'V2 footer   /   all column metadata'}
                    tone="ink"
                />
            </Flow>
            <Note>
                {mode
                    ? `V3 loads metadata for ${picked.length} of 4 example paths. Select fields above to change the projection.`
                    : 'V2 reads all column metadata when a segment opens, even for a single projected field.'}
            </Note>
        </>
    );
}

// Example vectors and the query vector come from the hybrid search quick start.
const vector = [0.1, 0.1, 0.2, 0.2, 0.3, 0.3, 0.4, 0.4];
const docs = [
    { id: 1, term: 'music', v: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8] },
    { id: 2, term: 'sports', v: [0.2, 0.1, 0.5, 0.3, 0.9, 0.4, 0.7, 0.1] },
    { id: 3, term: 'music', v: [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2] },
    { id: 4, term: 'politics', v: [0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.2, 0.3] },
].map(row => ({ ...row, distance: Math.hypot(...row.v.map((n, i) => n - vector[i])) }));

function Hybrid({ mode, choose }: Props) {
    const [limit, setLimit] = useState(2);
    const [keyword, setKeyword] = useState('music');
    const match = (term: string) => !mode || term === keyword;
    const result = docs
        .filter(row => match(row.term))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, limit);
    const sql = `SELECT id, l2_distance_approximate(
  embedding, [${vector.join(',')}]
) AS dist FROM docs
${mode ? "WHERE body MATCH_ANY '" + keyword + "'" : '-- No text pre-filter'}
ORDER BY dist ASC LIMIT ${limit};`;
    return (
        <>
            <Code sql={sql} active={[4, 5]} />
            <Flow
                height={184}
                label={'Nearest IDs in ascending L2 distance order: ' + result.map(d => d.id).join(', ')}
            >
                {docs.map(({ id, term }, i) => {
                    const y = 23 + i * 46;
                    const rank = result.findIndex(row => row.id === id);
                    const end = rank === 0 ? 69 : 115;
                    return (
                        <g key={id}>
                            <Box
                                x={78}
                                y={y}
                                w={144}
                                h={36}
                                tone={match(term) ? 'paper' : 'muted'}
                                title={'#' + id + ' · ' + term}
                                action={() => {
                                    setKeyword(term);
                                    choose(1);
                                }}
                                hint={'Filter by ' + term}
                            />
                            {match(term) && <Wire key={mode + keyword} path={`M150 ${y} C195 ${y} 184 92 225 92`} />}
                            {rank >= 0 && (
                                <Wire
                                    key={keyword + mode + limit}
                                    path={`M335 92 C365 92 358 ${end} 393 ${end}`}
                                    delay={440}
                                />
                            )}
                        </g>
                    );
                })}
                <Box x={280} y={92} w={109} h={76} title="Top-K" sub="L2" tone="ink" delay={280} />
                <text className="hint" x={470} y={29}>
                    ID / distance
                </text>
                {result.map(({ id, distance }, i) => (
                    <Box
                        key={id}
                        x={472}
                        y={69 + i * 46}
                        w={158}
                        h={38}
                        title={'#' + id + ' · ' + distance.toFixed(4)}
                        tone="gold"
                        delay={770 + 120 * i}
                    />
                ))}
            </Flow>
            <figcaption className="limit">
                <span className="k-buttons" role="group" aria-label="Limit results">
                    <span>LIMIT</span>
                    {[1, 2].map(n => (
                        <button key={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>
                            {n}
                        </button>
                    ))}
                </span>
                <span aria-live="polite">
                    {mode
                        ? 'Pick a term in the diagram to filter before ranking.'
                        : 'Rank all four vectors by distance.'}
                </span>
            </figcaption>
        </>
    );
}

function Lance({ mode, choose }: Props) {
    const sql = mode
        ? `SELECT id, cosine_distance_approximate(
  embedding, [0.1,0.2,0.3,0.4]
) AS dist FROM lance_catalog.demo.assets
WHERE media_type = 'video'
ORDER BY dist ASC LIMIT 10;`
        : `SELECT id, score() AS relevance
FROM lance_catalog.demo.assets
WHERE caption MATCH_ALL 'night traffic'
  AND media_type = 'video'
ORDER BY relevance DESC LIMIT 10;`;
    return (
        <>
            <Code sql={sql} active={mode ? [1, 2, 5] : [1, 3, 5]} />
            <Flow
                height={194}
                label={
                    mode ? 'Push down a filtered cosine search to Lance' : 'Push down a filtered BM25 search to Lance'
                }
            >
                <rect className="boundary" x="170" y="5" width="222" height="184" rx="15" />
                <text className="hint" x={281} y={29}>
                    Lance dataset
                </text>
                {['BM25 index', 'Vector index'].map((label, i) => {
                    const y = 72 + i * 73;
                    return (
                        <g key={label}>
                            <Wire key={mode + 'in'} on={i === mode} path={`M138 108 C171 108 161 ${y} 198 ${y}`} />
                            <Wire
                                key={mode + 'out'}
                                on={i === mode}
                                path={`M364 ${y} C405 ${y} 396 108 427 108`}
                                delay={470}
                            />
                            <Box
                                x={281}
                                y={y}
                                w={166}
                                h={48}
                                title={label}
                                icon={i ? 'vector' : 'index'}
                                tone={i === mode ? 'ink' : 'muted'}
                                delay={320}
                                action={() => choose(i)}
                                hint={'Use ' + label}
                            />
                        </g>
                    );
                })}
                <Box x={72} y={108} w={132} h={76} title="Pre-filter" sub="media_type" tone="active" />
                <Box
                    x={490}
                    y={108}
                    w={126}
                    h={76}
                    title="Top 10"
                    sub={mode ? 'distance ↑' : 'score ↓'}
                    tone="gold"
                    delay={820}
                />
            </Flow>
            <Note>
                {mode
                    ? 'For eligible queries, Lance ranks the filtered vectors by cosine distance.'
                    : 'With a full-text index, Lance scores captions containing both terms and returns the highest scores first.'}
            </Note>
        </>
    );
}

const sources = [
    { name: 'MySQL', type: 'MYSQL', log: 'binlog', scope: '"database" = "shop"' },
    { name: 'PostgreSQL', type: 'POSTGRES', log: 'WAL', scope: '"database" = "shop", "schema" = "public"' },
    { name: 'S3' },
];

function Ingestion({ mode }: Props) {
    const { name, type, log, scope } = sources[mode];
    const s3 = !log;
    const [snapshot, change] = useState(true);
    const sql = s3
        ? `CREATE JOB new_orders PROPERTIES (
  "s3.ingestion_mode" = "NOTIFICATION",
  "s3.event.source" = "SQS",
  "s3.sqs.queue_url" = "<queue-url>"
) ON STREAMING DO INSERT INTO orders
SELECT * FROM S3( -- Region and credentials go here
  "uri" = "s3://shop/orders/*.json", "format" = "json");`
        : `CREATE JOB shop_sync ON STREAMING
FROM ${type} (
  -- Connection settings go here
  ${scope},
  "include_tables" = "orders,prices",
  "offset" = "${snapshot ? 'initial' : 'latest'}"
) TO DATABASE shop_live;`;
    return (
        <>
            <Code sql={sql} active={[s3 ? 2 : 6]} />
            <div className="load-offset">
                {s3 ? (
                    <span>Every upload sends a message to SQS</span>
                ) : (
                    <label>
                        <input type="checkbox" checked={snapshot} onChange={e => change(e.target.checked)} /> Load
                        existing rows first
                    </label>
                )}
            </div>
            <Flow
                key={mode + '-' + snapshot}
                height={186}
                label={
                    s3
                        ? 'An SQS message tells the job about a new file, and the job reads the file from S3.'
                        : `The job reads ${snapshot ? 'existing rows, then ' : ''}changes in the ${name} ${log}.`
                }
            >
                <Wire path="M135 93H151Q163 93 163 81V53Q163 41 175 41H195" on={s3 || snapshot} />
                <Wire path="M135 93H151Q163 93 163 105V133Q163 145 175 145H195" delay={!s3 && snapshot ? 540 : 0} />
                <Box x={71} y={93} w={130} h={70} title={name} sub={s3 ? 'orders/*.json' : 'shop'} tone="ink" />
                <Box
                    x={276}
                    y={41}
                    w={162}
                    title={s3 ? 'SQS message' : 'Existing rows'}
                    icon={s3 ? 'stream' : 'table'}
                    tone={s3 || snapshot ? 'active' : 'muted'}
                    delay={280}
                />
                <Box
                    x={276}
                    y={145}
                    w={162}
                    title={s3 ? 'New file' : (mode ? 'WAL' : 'Binlog') + ' changes'}
                    icon={s3 ? 'file' : 'stream'}
                    tone="active"
                    delay={!s3 && snapshot ? 810 : 280}
                />
                <Wire path="M357 41H377Q393 41 393 57V77Q393 93 409 93H425" delay={405} on={s3 || snapshot} />
                <Wire path="M357 145H377Q393 145 393 129V109Q393 93 409 93H425" delay={s3 || snapshot ? 950 : 405} />
                <Box
                    x={490}
                    y={93}
                    w={130}
                    h={70}
                    title="Doris"
                    sub={s3 ? 'orders' : 'shop_live'}
                    tone="gold"
                    delay={800}
                />
                {!s3 && (
                    <text className="hint" x="276" y="93">
                        {snapshot ? 'then' : 'only'}
                    </text>
                )}
            </Flow>
            <Note>
                {s3
                    ? 'Doris loads each file as soon as its message arrives. Files uploaded earlier are not loaded.'
                    : snapshot
                      ? `Doris creates the tables, loads the existing rows, then keeps following the ${log}.`
                      : `Doris creates the tables and follows the ${log} from now on, skipping the existing rows.`}
            </Note>
        </>
    );
}

// One MERGE statement updates, deletes and inserts. The third order has no
// matching change, so it stays as it is.
const orders = [
    { id: 1, before: 'NEW', after: 'PAID', action: 'UPDATE', lines: [4] },
    { id: 2, before: 'NEW', after: 'deleted', action: 'DELETE', lines: [3] },
    { id: 3, before: 'PAID', after: 'PAID' },
    { id: 4, before: 'no match', after: 'NEW', action: 'INSERT', lines: [5, 6] },
];

function Lake({ mode }: Props) {
    const [picked, pick] = useState(orders[0]);
    return (
        <>
            <Code
                sql={`MERGE INTO ${mode ? 'paimon' : 'iceberg'}.shop.orders t
USING order_changes s ON t.order_id = s.order_id
WHEN MATCHED AND s.op = 'DELETE' THEN DELETE
WHEN MATCHED THEN UPDATE SET state = s.state
WHEN NOT MATCHED THEN INSERT (order_id, state)
  VALUES (s.order_id, s.state);`}
                active={picked.lines}
            />
            <Flow
                key={mode}
                height={210}
                label="One MERGE statement updates order 1, deletes order 2 and inserts order 4. Order 3 stays the same."
            >
                {['Orders before', 'MERGE INTO', 'Orders after'].map((heading, i) => (
                    <text key={heading} className="hint" x={83 + i * 197} y="13">
                        {heading}
                    </text>
                ))}
                {orders.map((order, i) => {
                    const { id, before, after, action } = order;
                    const y = 48 + i * 47;
                    return (
                        <g key={id}>
                            <Wire path={`M162 ${y}H214`} on={!!action} delay={i * 90} />
                            <Wire path={`M345 ${y}H397`} on={!!action} delay={i * 90 + 380} />
                            <Box
                                x={83}
                                y={y}
                                w={154}
                                h={37}
                                title={`#${id} · ${before}`}
                                tone={action === 'INSERT' ? 'muted' : 'paper'}
                            />
                            {action ? (
                                <Box
                                    x={280}
                                    y={y}
                                    w={126}
                                    h={37}
                                    title={action}
                                    tone={order === picked ? 'ink' : 'active'}
                                    delay={i * 90 + 220}
                                    action={() => pick(order)}
                                    hint={`Show the ${action} clause`}
                                />
                            ) : (
                                <text className="hint" x="280" y={y}>
                                    unchanged
                                </text>
                            )}
                            <Box
                                x={477}
                                y={y}
                                w={154}
                                h={37}
                                title={`#${id} · ${after}`}
                                tone={action === 'DELETE' ? 'muted' : action ? 'gold' : 'paper'}
                                delay={i * 90 + 600}
                            />
                        </g>
                    );
                })}
            </Flow>
            <Note>
                {mode
                    ? 'The same statement works on Paimon tables with a primary key. New queries read the committed snapshot.'
                    : 'Iceberg data files stay in place. Doris marks replaced rows as deleted and writes new rows to new files.'}
            </Note>
        </>
    );
}

// Three reads of a block that is missing from the local cache. Times are in
// milliseconds: every read ends at `time`, and `from` is when Doris asks a source.
const reads = [
    { title: 'Without Peer Read', time: 30, sources: [{ name: 'Object storage', from: 0, wins: true }] },
    {
        title: 'With Peer Read',
        time: 5,
        sources: [{ name: 'Peer cache', from: 0, wins: true }, { name: 'Object storage' }],
    },
    {
        title: 'With Peer Read, if the peer is slow',
        time: 50,
        sources: [
            { name: 'Peer cache', from: 0 },
            { name: 'Object storage', from: 20, wins: true },
        ],
    },
];

// All reads run on the same clock. It starts again once the topic has scrolled
// into place, which is when `mode` changes.
function Peer({ mode }: Props) {
    return (
        <>
            <Code
                label="BE configuration · be.conf"
                sql={`enable_cache_read_from_peer = true
peer_race_hedge_delay_ms = 20`}
                active={[1]}
            />
            <div className="race" key={mode}>
                <div className="demo-summary">
                    <span>Time to read a block that is not in the local cache</span>
                    <span>Example times</span>
                </div>
                <ol>
                    {reads.map(({ title, time, sources }) => (
                        <li key={title} style={{ '--time': time } as React.CSSProperties}>
                            <b>{title}</b>
                            {sources.map(({ name, from, wins }) => (
                                <div
                                    key={name}
                                    className={'lane' + (name === 'Peer cache' ? ' peer' : '') + (wins ? ' wins' : '')}
                                    style={{ '--from': from } as React.CSSProperties}
                                >
                                    <span>{name}</span>
                                    <div>
                                        {from > 0 && <span className="wait" />}
                                        {from >= 0 ? (
                                            <span className="bar">
                                                {from > 0 ? `After ${from} ms` : !wins && 'No answer yet'}
                                            </span>
                                        ) : (
                                            <span className="unused">No request sent</span>
                                        )}
                                        {wins && <strong>{time} ms</strong>}
                                    </div>
                                </div>
                            ))}
                        </li>
                    ))}
                </ol>
            </div>
            <Note>
                Doris asks the peer first. If there is no answer within 20&nbsp;ms, it asks object storage too and takes
                the first reply.
            </Note>
        </>
    );
}

// Example sizes in GB. Every box is as wide as the data it holds, so a partition
// that does not fit in memory is wider than the memory outline below it.
const memory = 8;
const unit = 13.3;
const partitions = [6, 5, 24, 5].map((size, i, all) => ({
    size,
    left: 14 + unit * all.slice(0, i).reduce((sum, n) => sum + n, 0),
}));

function Batch({ mode, choose }: Props) {
    return (
        <>
            <Code
                sql={`SET enable_spill = true;
SELECT c.region, SUM(o.amount)
FROM orders o JOIN customers c
  ON o.customer_id = c.id
GROUP BY c.region;`}
                active={[1]}
            />
            <Flow
                height={216}
                label={
                    'The join input is split into four partitions on disk. ' +
                    (mode
                        ? 'The one that is larger than memory is split again into four.'
                        : 'One of them is larger than memory.')
                }
            >
                <path
                    className="boundary"
                    d="M16 68H544Q558 68 558 82V200Q558 214 544 214H162Q148 214 148 200V156Q148 142 134 142H16Q2 142 2 128V82Q2 68 16 68Z"
                />
                <text className="hint" x="515" y="181">
                    On disk
                </text>
                <rect className="capacity" x="14" y="161" width={unit * memory} height="40" rx="9" />
                <text className="hint" x={14 + (unit * memory) / 2} y="181">
                    {memory} GB memory
                </text>
                {partitions.map(({ size, left }, i) => {
                    const x = left + (unit * size) / 2;
                    const fits = size <= memory;
                    return (
                        <g key={i}>
                            <Wire path={`M${x} 46V88`} delay={i * 90} />
                            <Box
                                x={x}
                                y={111}
                                w={unit * size - 6}
                                h={40}
                                title={size + ' GB' + (fits ? '' : mode ? ', split again' : ', too large to read back')}
                                tone={fits ? 'active' : 'muted'}
                                delay={i * 90 + 300}
                                action={fits ? undefined : () => choose(1 - mode)}
                                hint={fits ? undefined : mode ? 'Split only once' : 'Split this partition again'}
                            />
                            {!fits &&
                                !!mode &&
                                [0, 1, 2, 3].map(j => {
                                    const part = size / 4;
                                    const center = left + unit * part * (j + 0.5);
                                    return (
                                        <g key={j}>
                                            <Wire path={`M${center} 132V157`} delay={420 + j * 70} />
                                            <Box
                                                x={center}
                                                y={181}
                                                w={unit * part - 6}
                                                h={40}
                                                title={part + ' GB'}
                                                tone="gold"
                                                delay={600 + j * 70}
                                            />
                                        </g>
                                    );
                                })}
                        </g>
                    );
                })}
                <Box x={280} y={24} w={532} h={40} title="Join input · 40 GB" tone="ink" />
            </Flow>
            <Note>
                {mode
                    ? 'Doris splits the large partition again, up to eight levels deep by default. Now every piece fits in memory.'
                    : 'Doris splits the join into partitions on disk and reads them back one by one. One is still too large.'}
            </Note>
        </>
    );
}

export const technicalPlans: Record<string, React.ComponentType<Props>> = {
    traces: Traces,
    fields: Fields,
    resumes: Hybrid,
    media: Lance,
    prices: Ingestion,
    lake: Lake,
    cache: Peer,
    jobs: Batch,
};
