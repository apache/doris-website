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
const path = require('node:path');
const { people, shareKey, cardAssets, badgePath, portrait } = require('./people.cjs');
const { drawCard } = require('./card.cjs');
const { escape, route } = require('./markup.cjs');
function metadata(title, description, url, image) {
    return `<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Apache Doris">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escape(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${image}">
<meta name="twitter:title" content="${escape(title)}">`;
}

// Keep the source sheets for the card renderer. Sending them to browsers would
// make the first visible avatar download and decode as many as 63 others.
const artworkCache = new Map();
async function browserImages(src, data) {
    const cached = artworkCache.get(src);
    if (cached?.data.equals(data)) return cached.files;
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const image = await loadImage(data);
    const files = new Map();
    const size = image.width / 8;
    const tile = createCanvas(size, size);
    const ctx = tile.getContext('2d');
    for (const person of people) {
        const pos = portrait(person);
        if (pos?.src !== src || files.has(pos.url)) continue;
        ctx.drawImage(image, pos.x * size, pos.y * size, size, size, 0, 0, size, size);
        files.set(pos.url, await tile.encode('webp', 90));
    }
    artworkCache.set(src, { data, files });
    return files;
}

// Where the site has a horizontal logo, take just its symbol for the portrait.
// Coordinates are [left, top, width, height] in the source image.
async function emitCompanyLogos(emit) {
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const images = '../../../static/images';
    const sources = {
        hubspot: [images + '/community-recap/2026/hubspot.png'],
        kwai: [images + '/community-recap/2026/kwai.png'],
        'netease-games': [images + '/comparisons/netease-games.png', 0, 4, 55, 45],
        'netease-music': [images + '/comparisons/netease-music-zh-CN.png', 2, 2, 37, 37],
        jd: [images + '/icon/jd.png', 0, 0, 102, 76],
        xiaomi: [images + '/icon/xiaomi.png', 5, 1, 72, 74],
        alibaba: [images + '/user-logo/Technology/Alibaba.com.jpg', 83, 91, 99, 54],
        ctyun: [images + '/user-logo/Telecom & Manufacturing/CTYun.jpg', 85, 89, 85, 55],
        datanomix: ['assets/partners/datanomix.webp', 949, 46, 186, 205],
        tubatu: ['companies/tubatu.png', 0, 15, 44, 45],
    };
    for (const file of fs.readdirSync(path.join(__dirname, 'companies'))) {
        if (/\.(png|svg)$/.test(file)) sources[path.parse(file).name] ??= ['companies/' + file];
    }
    for (const [name, [file, x = 0, y = 0, width, height]] of Object.entries(sources)) {
        const image = await loadImage(path.join(__dirname, file));
        const w = width ?? image.width;
        const h = height ?? image.height;
        const scale = Math.min(1, 96 / Math.max(w, h));
        const tile = createCanvas(Math.round(w * scale), Math.round(h * scale));
        tile.getContext('2d').drawImage(image, x, y, w, h, 0, 0, tile.width, tile.height);
        emit('assets/companies/' + name + '.webp', await tile.encode('webp', 95));
    }
}

let poster;
async function trophyPreview() {
    if (poster) return poster;
    const { createCanvas, ImageData } = require('@napi-rs/canvas');
    const { createRotation } = require('../../components/community-2026/rotation.cjs');
    const { createTrophy } = require('./trophy-model.cjs');
    const { rasterizer } = require('./trophy-raster.cjs');
    const { lights, initial } = require('./trophy-light.cjs');
    const canvas = createCanvas(840, 840);
    const draw = rasterizer(createTrophy(), lights(), canvas.width);
    const pixels = draw(createRotation(initial).matrix());
    canvas.getContext('2d').putImageData(new ImageData(pixels, canvas.width, canvas.height), 0, 0);
    poster = await canvas.encode('webp', 92);
    return poster;
}

async function emitArtwork(emit) {
    await emitCompanyLogos(emit);
    // The social card uses the same geometry and lighting as the live canvas.
    emit('assets/trophy.webp', await trophyPreview());
    // Preserve the upstream MIT notice for the Three.js chunk.
    emit('three-LICENSE.txt', fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE')));
    for (const dir of ['assets', 'assets/partners']) {
        for (const entry of fs.readdirSync(path.join(__dirname, dir), { withFileTypes: true })) {
            if (!entry.isFile() || entry.name.startsWith('.')) continue;
            const src = dir + '/' + entry.name;
            const data = fs.readFileSync(path.join(__dirname, src));
            const sheet = /^assets\/(github|portrait)-\d+\.jpg$/.test(src);
            if (!sheet) emit(src, data);
            if (sheet) {
                for (const [url, bytes] of await browserImages(src, data)) emit(url, bytes);
            }
        }
    }
}
async function buildPreviews(siteDir, base, outDir) {
    const { GlobalFonts, createCanvas, loadImage } = require('@napi-rs/canvas');
    const root = path.join(siteDir, 'static');
    for (const [family, name] of [
        ['Inter', 'Inter-VariableFont_opsz,wght.ttf'],
        ['JetBrains Mono', 'JetBrainsMono-VariableFont_wght.ttf'],
    ]) {
        GlobalFonts.registerFromPath(path.join(root, 'fonts', name), family);
    }
    const cache = new Map();
    async function image(src) {
        if (!src) return;
        if (!cache.has(src)) cache.set(src, loadImage(path.join(src.startsWith('/') ? root : __dirname, src)));
        return cache.get(src);
    }
    const crew = await image(cardAssets.crew),
        logo = await image(cardAssets.logo);
    const keys = new Set();
    // Reuse the surface. Only a crawler-sized JPEG goes into the published
    // site. Full personal PNGs are still rendered on request in the browser.
    const art = createCanvas(1200, 630);
    for (const person of people) {
        const key = shareKey(person);
        if (keys.has(key) || !/^[-a-z]+\/[a-z0-9_-]+$/.test(key)) throw Error('Invalid or duplicate card ' + key);
        keys.add(key);
        const tile = portrait(person);
        const face = await image(tile?.src);
        const emblem = await image(badgePath(person.badge));
        drawCard(art, person, { face, tile, crew, logo, emblem });
        const dir = path.join(outDir, 'share', key);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'card.jpg'), await art.encode('jpeg', 85));
        const url = base + 'share/' + key + '/';
        const title = person.name + ' · ' + person.title + ' | Apache Doris 2026 Community Awards';
        const target = '../../../#recognition/' + key;
        fs.writeFileSync(
            path.join(dir, 'index.html'),
            `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1">
${metadata(title, person.story, url, url + 'card.jpg')}
<link rel="canonical" href="${base}">
</head><body>
<a href="${target}"><img style="width:100%;max-width:1200px" src="card.jpg" alt="${escape(title)}"><br>View the 2026 Community Awards</a>
<script>location.replace(document.querySelector('a').href)</script>
</body></html>`,
        );
    }
}
module.exports = { route, emitArtwork, buildPreviews };
