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
const fs = require('node:fs');
const { routes } = require('../src/components/community-2026/annual.cjs');

module.exports = function communityRecap({ siteConfig, i18n }) {
    const name = 'doris-community-recap-2026';
    if (i18n.currentLocale !== i18n.defaultLocale) return { name };
    const base = siteConfig.baseUrl + routes.recap;
    // The public recap is independent of the local design and article previews.
    const development = process.env.NODE_ENV === 'development';
    const source = development && process.env.RECAP_ARTICLE;
    return {
        name,
        getPathsToWatch: () => (source ? [source] : []),
        async contentLoaded({ actions }) {
            const preview = await actions.createData(
                'preview.json',
                JSON.stringify({ article: source ? base + 'article/' : null }),
            );
            for (const path of development ? [base, base + 'a/'] : [base]) {
                actions.addRoute({
                    path,
                    component: '@site/src/community-recap/2026/Recap.tsx',
                    modules: { preview },
                    exact: true,
                });
            }
            if (source) {
                actions.addRoute({
                    path: base + 'article/',
                    component: '@site/src/community-recap/2026/Article.tsx',
                    modules: {
                        article: await actions.createData(
                            'draft.json',
                            JSON.stringify({ text: fs.readFileSync(source, 'utf8') }),
                        ),
                    },
                    exact: true,
                });
            }
        },
    };
};
