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

const pages = require('../../../config/community-pages.json');
const routes = {
    awards: pages.awards.path,
    recap: pages.recap.path,
    article: 'blog/apache-doris-2026-year-in-review/',
};

// Both the React recap and the prerendered awards directory use these labels.
const recap = {
    title: 'Year in Review',
    headline: 'What we built together',
    summary: 'Explore the features, releases, and events that shaped our year.',
};
const awards = {
    title: 'Community Awards',
    headline: 'Who made it possible',
    summary: 'Meet the contributors, advocates, and partners who shaped our year.',
};
const awardSections = {
    awards: 'Awardees',
    members: 'New members',
    voices: 'Advocates',
    contributors: 'Contributors',
    partners: 'Partners',
};

const friends = ['Pip', 'Dori', 'Flux'];
const durations = [1050, 1500, 1850];

module.exports = { routes, awards, recap, awardSections, friends, durations };
