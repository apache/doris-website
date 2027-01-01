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

const assert = require('node:assert/strict');
const test = require('node:test');
const plugin = require('../../../config/community-recap.cjs');

test('the public recap has one canonical route and never exposes a local draft', async t => {
    const env = { ...process.env };
    t.after(() => {
        for (const key of ['NODE_ENV', 'RECAP_ARTICLE']) {
            if (env[key] === undefined) delete process.env[key];
            else process.env[key] = env[key];
        }
    });
    const context = {
        siteConfig: { baseUrl: '/preview/' },
        i18n: { defaultLocale: 'en', currentLocale: 'en' },
    };
    const base = '/preview/community/recap/2026/';
    const routes = [];
    const actions = {
        createData: (name, text) => JSON.parse(text),
        addRoute: route => routes.push(route),
    };

    process.env.NODE_ENV = 'production';
    process.env.RECAP_ARTICLE = 'unpublished.md';
    const production = plugin(context);
    assert.deepEqual(production.getPathsToWatch(), []);
    await production.contentLoaded({ actions });
    assert.deepEqual(routes.map(route => route.path), [base]);
    assert.equal(routes[0].modules, undefined);

    context.i18n.currentLocale = 'zh-CN';
    assert.equal(plugin(context).contentLoaded, undefined);
    context.i18n.currentLocale = 'en';
    routes.length = 0;
    process.env.NODE_ENV = 'development';
    delete process.env.RECAP_ARTICLE;
    await plugin(context).contentLoaded({ actions });
    assert.deepEqual(routes.map(route => route.path), [base, base + 'a/']);

    routes.length = 0;
    process.env.RECAP_ARTICLE = __filename;
    await plugin(context).contentLoaded({ actions });
    assert.deepEqual(routes.map(route => route.path), [base, base + 'a/', base + 'article/']);
    assert.equal(routes[0].modules, undefined);
    assert.ok(routes[2].modules.article.text);
});
