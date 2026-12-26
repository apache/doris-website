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
export const title = 'Apache Doris 2026 Year in Review';

export interface Topic {
    id: string;
    tab: string;
    // One line for the overview.
    change: string;
    title: string;
    text: string;
    // The options of the demo. `compare` marks them as before and after.
    choices?: string[];
    compare?: boolean;
    // The example that opens once the reader scrolls past the first one.
    settled: number;
    result: {
        label: string;
        logo?: string;
        // A single figure, or the figures before and after.
        figures: string[];
        detail: string;
        source: string;
    };
}

interface Track {
    id: string;
    title: string;
    slogan: string;
    topics: Topic[];
}

export const tracks: Track[] = [
    {
        id: 'scale',
        title: 'Search and Analyze More Kinds of Data',
        slogan: 'Scale Intelligence',
        topics: [
            {
                id: 'traces',
                tab: 'Agent Observability',
                change: 'Search a whole agent trace for one word',
                title: 'See Every Step an Agent Takes',
                text: 'An agent run leaves a trace of prompts, tool calls and errors, and every step has its own set of fields. You can now search the whole trace for a word like “timeout” without knowing which field holds it.',
                choices: ['One field', 'Whole trace'],
                compare: true,
                settled: 1,
                result: {
                    label: 'Case study · StepFun',
                    logo: 'stepfun.svg',
                    figures: ['Searchable in seconds'],
                    detail: 'New agent traces, written at GB/s to a petabyte-scale platform',
                    source: 'how-stepfun-built-agent-observability-platform-with-apache-doris',
                },
            },
            {
                id: 'fields',
                tab: 'JSON Analytics',
                change: 'Query wide JSON without loading every field',
                title: 'Let Every Customer Shape Their Own Data',
                text: 'VARIANT, the JSON type in Doris, turns frequently used fields into columns automatically. The V3 storage format loads metadata only for the columns a query reads, even on tables with thousands of fields.',
                choices: ['V2 storage', 'V3 storage'],
                compare: true,
                settled: 1,
                result: {
                    label: 'Case study · HubSpot',
                    logo: 'hubspot.png',
                    figures: ['1.8 s', '500 ms'],
                    detail: 'P50 latency for analytical queries on CRM data, now on 33 clusters',
                    source: 'hubspot-apache-doris-search-analytics',
                },
            },
            {
                id: 'resumes',
                tab: 'Hybrid Search',
                change: 'Combine keywords, vectors and filters in SQL',
                title: 'Search by Keyword, Meaning, and Filter at Once',
                text: 'Combine keyword matching, vector ranking and exact filters in one SQL statement. New on-disk IVF indexes keep more vectors out of memory, and vector indexes now support primary-key tables that change continuously.',
                choices: ['Vector only', 'Hybrid search'],
                settled: 1,
                result: {
                    label: 'Case study · ByteDance',
                    logo: 'bytedance.png',
                    figures: ['58%', '94%'],
                    detail: 'Relevant results with hybrid search, in a test on queries that need exact matches',
                    source: 'bytedance-hybrid-search-usecase',
                },
            },
            {
                id: 'media',
                tab: 'Multimodal Search',
                change: 'Search images, video and audio in Lance',
                title: 'Ask Questions of Images, Video, and Audio',
                text: 'The new Lance Catalog searches vectors and text directly in Lance datasets. Join the matches with business data in SQL, or use EMBED to turn images, video and audio into vectors.',
                choices: ['Full text', 'Vector search'],
                settled: 1,
                result: {
                    label: 'Case study · Autonomous driving',
                    figures: ['Minutes', 'seconds'],
                    detail: 'Query time over tags, text and image vectors, with nearly 1 trillion records a week',
                    source: 'autonomous-driving-multimodal-search',
                },
            },
        ],
    },
    {
        id: 'accelerate',
        title: 'Get Results Faster, Wherever Data Lives',
        slogan: 'Accelerate Insights',
        topics: [
            {
                id: 'prices',
                tab: 'Real-Time Ingestion',
                change: 'Sync a database with one SQL statement',
                title: 'Keep Results in Step with the Business',
                text: 'One SQL statement can now create tables, load existing rows and follow changes from MySQL or PostgreSQL. S3 notifications can start a load as soon as a file arrives. Kafka and Flink pipelines work as before.',
                choices: ['MySQL', 'PostgreSQL', 'S3'],
                settled: 0,
                result: {
                    label: 'Case study · Silpo',
                    logo: 'silpo.svg',
                    figures: ['10 min', '75 s'],
                    detail: 'To recalculate 15 million prices, with changes streaming in through Kafka and Flink',
                    source: 'silpo-real-time-retail-pricing-apache-doris',
                },
            },
            {
                id: 'lake',
                tab: 'Lakehouse Analytics',
                change: 'Update rows in Iceberg and Paimon tables',
                title: 'Query and Update the Lake Without Moving the Data',
                text: 'Update, delete or merge rows in Iceberg and supported Paimon primary-key tables with Doris SQL. Search vectors directly in Paimon tables. Doris can now cache Iceberg manifests and Parquet pages too, which speeds up repeat queries.',
                choices: ['Iceberg', 'Paimon'],
                settled: 0,
                result: {
                    label: 'Case study · Kwai',
                    logo: 'kwai.png',
                    figures: ['1.8 seconds'],
                    detail: 'To find the top 100 of 128 million vectors in a Paimon table, at 97% recall',
                    source: 'kwai-paimon-vector-search-apache-doris',
                },
            },
            {
                id: 'cache',
                tab: 'Cache Acceleration',
                change: 'Read cached data from another node',
                title: 'Skip the Cold Start on Object Storage',
                text: 'On a local cache miss, Peer Read can fetch the block from another node, even across compute groups. By default, a candidate peer gets a 20 ms head start before Doris also tries object storage.',
                settled: 1,
                result: {
                    label: 'User workload · Primary-key lookups',
                    figures: ['4.45 s', '0.59 s'],
                    detail: 'Average latency on a cold cache, with 98% fewer object storage requests',
                    source: 'apache-doris-4-2-peer-read-cache-sharing',
                },
            },
            {
                id: 'jobs',
                tab: 'Batch Processing',
                change: 'Finish large queries with limited memory',
                title: 'Run Bigger Jobs on the Memory You Have',
                text: 'Joins, aggregations and sorts that outgrow memory can spill to disk and keep going. Spilling now starts earlier, before memory runs out. If a partition is still too large to read back, Doris splits it again until it fits.',
                choices: ['Split once', 'Split again'],
                compare: true,
                settled: 1,
                result: {
                    label: 'Benchmark · TPC-DS',
                    figures: ['10 TB on 16 GB'],
                    detail: 'All 99 queries finished on a single 8-core backend with 16 GB of memory',
                    source: 'apache-doris-4-1-spill-to-disk',
                },
            },
        ],
    },
];
