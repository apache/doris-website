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

const { friends } = require('./annual.cjs');

// The same slots and cast are used for both the React page and the HTML directory.
const cast = {
    year: [0, 1, 2],
    skyline: [0],
    first: [1],
    second: [2],
    third: [0],
    lookout: [2],
    hanging: [1],
    closing: [0, 1, 2],
};

function actor(id, prop, base) {
    const source = (base + 'crew-' + (id + (prop ? 3 : 0)) + '.webp')
        .replaceAll('&', '&amp;')
        .replaceAll('"', '&quot;');
    return `<button type="button" class="traveler" data-friend="${id}" data-prop="${Number(prop)}" aria-label="Say hello to ${friends[id]}">
        <span class="pose"><img src="${source}" alt="" decoding="async"><canvas width="280" height="${id === 1 ? 560 : 280}" aria-hidden="true"></canvas></span></button>`;
}

function crewContent(slot, base) {
    return cast[slot].map(id => actor(id, slot !== 'year', base)).join('');
}
function crewMarkup(slot, base) {
    return `<div class="crew" data-crew="${slot}">${crewContent(slot, base)}</div>`;
}

module.exports = { crewContent, crewMarkup };
