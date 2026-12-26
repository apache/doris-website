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
const path = require('node:path');
const { awards } = require('./community-pages.json');

module.exports = function communityAwards({ siteDir, siteConfig, i18n }) {
    const name = 'doris-community-awards-2026';
    if (i18n.currentLocale !== i18n.defaultLocale) return { name };
    const { emitArtwork, buildPreviews } = require('../src/community-awards/2026/build.cjs');
    const route = awards.path;
    const base = new URL(siteConfig.baseUrl + route, siteConfig.url).href;
    return {
        name,
        contentLoaded({ actions }) {
            actions.addRoute({
                path: siteConfig.baseUrl + route,
                component: '@site/' + awards.component,
                exact: true,
            });
        },
        configureWebpack(_config, isServer) {
            if (isServer) return {};
            return {
                plugins: [
                    {
                        apply(compiler) {
                            compiler.hooks.thisCompilation.tap(name, compilation => {
                                const { Compilation, sources } = compiler.webpack;
                                if (compiler.options.mode === 'development') {
                                    compilation.contextDependencies.add(
                                        path.join(siteDir, 'src/community-awards/2026'),
                                    );
                                }
                                compilation.hooks.processAssets.tapPromise(
                                    { name, stage: Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE },
                                    () =>
                                        emitArtwork((file, data) =>
                                            compilation.emitAsset(route + file, new sources.RawSource(data)),
                                        ),
                                );
                            });
                        },
                    },
                ],
            };
        },
        async postBuild({ outDir }) {
            await buildPreviews(siteDir, base, path.join(outDir, route));
        },
    };
};
