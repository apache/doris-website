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
const { createHash } = require('node:crypto');
const { people, shareKey, cardAssets, badgePath, portrait } = require('./people.cjs');
const { drawCard } = require('./card.cjs');
// The dev compiler persists across roster edits. esbuild reloads the client
// entry on every compilation, so the prerenderer must read the same data.
function renderPage() {
    if (process.env.NODE_ENV === 'development') {
        for (const file of ['./page.cjs', './markup.cjs', './people.cjs', './roster.json']) {
            delete require.cache[require.resolve(file)];
        }
    }
    return require('./page.cjs')();
}

const route = 'community/awards/2026/';
const { escape } = require('./markup.cjs');
function metadata(title, description, url, image) {
    return `<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Apache Doris">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:alt" content="${escape(title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${image}">
<meta name="twitter:title" content="${escape(title)}">`;
}

// The isolated campaign has its own full-screen scrolling scene. Only this
// entry point loads the year’s data and the lazy WebGL chunk.
async function buildPage(siteDir, base, emit) {
    const sass = require('sass');
    const tokens = sass.compile(path.join(siteDir, 'src/scss/_variables.scss')).css;
    const styles = ['site', 'trophy', 'honors', 'festival', 'share'].map(name =>
        fs.readFileSync(path.join(__dirname, name + '.css'), 'utf8'),
    );
    const esbuild = require('esbuild');
    const css = esbuild.transformSync([tokens, ...styles].join('\n'), { loader: 'css', minify: true }).code;
    const sheet = 'style-' + createHash('sha256').update(css).digest('hex').slice(0, 12) + '.css';
    emit(sheet, css);
    const result = await esbuild.build({
        absWorkingDir: __dirname,
        entryPoints: ['index.js'],
        entryNames: 'app-[hash]',
        chunkNames: '[name]-[hash]',
        outdir: 'dist',
        write: false,
        bundle: true,
        splitting: true,
        format: 'esm',
        minify: true,
        target: 'es2020',
    });
    let main;
    for (const file of result.outputFiles) {
        const name = path.basename(file.path);
        if (name.startsWith('app-')) main = name;
        emit(name, Buffer.from(file.contents));
    }
    // Preserve the upstream MIT notice for the Three.js chunk.
    emit('three-LICENSE.txt', fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE')));
    for (const dir of ['assets', 'assets/partners']) {
        for (const entry of fs.readdirSync(path.join(__dirname, dir), { withFileTypes: true })) {
            if (entry.isFile() && !entry.name.startsWith('.'))
                emit(dir + '/' + entry.name, fs.readFileSync(path.join(__dirname, dir, entry.name)));
        }
    }
    emit(
        'index.html',
        `<!doctype html>
<html lang="en" class="trophy">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${metadata('2026 Community Awards · Apache Doris', 'Meet the developers, speakers, authors and partners who shaped the Apache Doris community in 2026.', base, base + 'assets/trophy.webp')}
<link rel="canonical" href="${base}">
<link rel="icon" href="/images/favicon.ico">
<script src="/js/brand-theme-bootstrap.js"></script>
<link rel="stylesheet" href="${sheet}">
<script type="module" src="${main}"></script>
</head>
${renderPage()}
</html>`,
    );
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
    // Reuse both surfaces. Only a crawler-sized JPEG goes into the published
    // site. Full personal PNGs are still rendered on request in the browser.
    const canvas = createCanvas(1440, 960),
        art = createCanvas(1200, 630);
    const c = art.getContext('2d');
    for (const person of people) {
        const key = shareKey(person);
        if (keys.has(key) || !/^[-a-z]+\/[a-z0-9_-]+$/.test(key)) throw Error('Invalid or duplicate card ' + key);
        keys.add(key);
        const face = await image(portrait(person)?.src);
        const emblem = await image(badgePath(person.badge));
        drawCard(canvas, person, { face, crew, logo, emblem });
        c.fillStyle = '#034734';
        c.fillRect(0, 0, 1200, 630);
        c.drawImage(canvas, 128, 0, 945, 630);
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
module.exports = { route, buildPage, buildPreviews };
