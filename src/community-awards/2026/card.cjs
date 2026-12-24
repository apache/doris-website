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
const { portrait } = require('./people.cjs');
const eyes = [
    [22.96, 54.01],
    [28.59, 54.01],
    [51.01, 51.27],
    [56.39, 51.95],
    [74.99, 58.71],
    [80.3, 59.91],
];
const initials = name =>
    name
        .split(' ')
        .map(part => part[0])
        .join('')
        .slice(0, 2);
// Fixed 2026 print artwork, shared by the browser download and link images.
function drawCard(canvas, p, { face, crew, logo, emblem }) {
    const c = canvas.getContext('2d');

    const bg = c.createRadialGradient(720, 210, 60, 720, 240, 960);
    bg.addColorStop(0, '#078965');
    bg.addColorStop(1, '#02382b');
    c.fillStyle = bg;
    c.fillRect(0, 0, 1440, 960);
    const gold = c.createLinearGradient(180, 80, 1320, 960);
    ['#edb94f', '#fff4c1', '#ffce67', '#fff3be', '#efb24f'].forEach((v, i) => gold.addColorStop(i * 0.25, v));
    const star = (x, y, r) => {
        c.save();
        c.translate(x, y);
        c.beginPath();
        c.moveTo(0, -r);
        c.quadraticCurveTo(0, 0, r, 0);
        c.quadraticCurveTo(0, 0, 0, r);
        c.quadraticCurveTo(0, 0, -r, 0);
        c.quadraticCurveTo(0, 0, 0, -r);
        c.fillStyle = gold;
        c.fill();
        c.restore();
    };
    c.strokeStyle = gold;
    c.lineWidth = 2;
    c.strokeRect(32, 32, 1376, 896);
    c.lineWidth = 1;
    c.strokeRect(44, 44, 1352, 872);
    for (const x of [44, 1396]) for (const y of [44, 916]) star(x, y, 25);
    for (let side of [-1, 1]) {
        c.save();
        if (side === 1) {
            c.translate(1440, 0);
            c.scale(-1, 1);
        }
        c.globalAlpha = 0.28;
        for (let i = 0; i < 50; i++) {
            c.beginPath();
            c.moveTo(0, 320 + i * 3);
            c.bezierCurveTo(235 + 6 * i, 570, 8, 810 + i * 2, 360 + i * 6, 960);
            c.stroke();
        }
        c.globalAlpha = 1;
        [
            [185, 184, 16],
            [138, 241, 8],
            [394, 420, 9],
            [302, 316, 21],
            [504, 135, 8],
            [160, 742, 16],
            [330, 806, 10],
        ]
            .filter(([x, y]) => !emblem || x < 260 || y < 165 || y > 570)
            .forEach(a => star(...a));
        c.restore();
    }
    c.drawImage(logo, 610, 86, 220, 77);
    c.save();
    if (emblem) c.translate(-215, 0);
    const ring = (r, fill = false) => {
        c.beginPath();
        c.arc(720, 365, r, 0, Math.PI * 2);
        if (fill) c.fill();
        else c.stroke();
    };
    c.fillStyle = '#083c30';
    ring(143, true);
    c.lineWidth = 5;
    ring(139);
    c.lineWidth = 1.5;
    ring(148);
    c.save();
    ring(131);
    c.clip();
    if (face) {
        const { x, y } = portrait(p);
        const s = face.width / 8;
        c.drawImage(face, x * s, y * s, s, s, 589, 234, 262, 262);
    } else {
        c.textAlign = 'center';
        c.fillStyle = gold;
        c.font = '700 96px Inter';
        c.fillText(initials(p.name), 720, 400);
    }
    c.restore();
    // Two curved laurel branches frame every portrait at the same size.
    for (const side of [-1, 1]) {
        c.save();
        c.translate(720, 365);
        c.scale(side, 1);
        c.fillStyle = gold;
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, -8, 197, -0.45, 1.22);
        c.stroke();
        for (let j = 0; j < 10; j++) {
            const angle = 1.17 - j * 0.168;
            c.save();
            c.translate(197 * Math.cos(angle), 197 * Math.sin(angle) - 8);
            c.rotate(angle);
            for (let d of [-1, 1]) {
                c.save();
                c.rotate(d === 1 ? 0.64 : -0.74);
                c.beginPath();
                c.moveTo(0, 0);
                c.quadraticCurveTo(15, -24, 0, d === 1 ? -49 : -34);
                c.quadraticCurveTo(-14, -18, 0, 0);
                c.fill();
                c.restore();
            }
            c.restore();
        }
        c.restore();
    }
    c.restore();
    if (emblem) {
        c.save();
        const aura = c.createRadialGradient(953, 361, 35, 953, 361, 235);
        aura.addColorStop(0, '#fff3a649');
        aura.addColorStop(1, '#ffde7300');
        c.fillStyle = aura;
        c.fillRect(713, 122, 490, 475);
        c.shadowColor = '#001c1675';
        c.shadowBlur = 22;
        c.shadowOffsetY = 12;
        c.drawImage(emblem, 771, 179, 366, 366);
        c.restore();
        star(744, 368, 15);
    }
    c.textAlign = 'center';
    c.fillStyle = '#fff9e9';
    let fs = 94;

    do {
        c.font = `700 ${fs}px Inter`;
        fs -= 2;
    } while (c.measureText(p.name).width > 1200 && fs > 28);
    c.fillText(p.name, 720, 647);
    c.font = '600 36px "JetBrains Mono"';
    c.fillStyle = gold;
    const caption = '2026  ' + (p.git ? 'Apache Doris Contributor' : p.title);
    c.fillText(caption.toUpperCase(), 720, 726);
    const w = c.measureText(caption.toUpperCase()).width;
    star(720 - w / 2 - 39, 712, 12);
    star(720 + w / 2 + 39, 712, 12);
    if (p.login) {
        c.font = '500 32px "JetBrains Mono"';
        c.fillStyle = '#fff5d8';
        c.fillText('Apache ID · ' + p.id, 720, 792);
    }
    drawCrew(c, crew, 720, 918, p.login ? 338 : 510);
}
function drawCrew(c, crew, center, floor, width) {
    const height = (width * 768) / 1344,
        top = floor - 0.714 * height;
    c.drawImage(crew, center - width / 2, top, width, height);
    c.fillStyle = '#11152a';
    for (const [x, y] of eyes) {
        c.beginPath();
        c.arc(center + (x / 100 - 0.5) * width, top + height * (y / 100 - 0.007), width * 0.009, 0, Math.PI * 2);
        c.fill();
    }
}
// Attach the same dedication to the full-resolution download.
function exportCard(front, p, png) {
    const cx = png.getContext('2d');
    const text = p.story,
        lines = [];
    const font = '500 39px Inter';
    cx.font = font;
    let line = '';
    for (const word of text.split(' ')) {
        const fit = (line + ' ' + word).trim();
        if (line && cx.measureText(fit).width > 1170) {
            lines.push(line);
            line = word;
        } else line = fit;
    }
    lines.push(line);
    const org = p.login ? '' : p.org;
    const h = 140 + lines.length * 56 + (org ? 60 : 0);
    png.width = 1440;
    png.height = 960 + h;
    cx.drawImage(front, 0, 0);
    cx.translate(0, 960);
    const paper = cx.createLinearGradient(0, 0, 1440, h);
    ['#f1deb0', '#fff9e8', '#fffdf4', '#fff7e2', '#f2dda9'].forEach((v, i) => paper.addColorStop(i / 4, v));
    cx.fillStyle = paper;
    cx.fillRect(0, 0, 1440, h);
    cx.strokeStyle = '#bfa063';
    cx.lineWidth = 2;
    cx.strokeRect(32, 24, 1376, h - 56);
    cx.fillStyle = '#073d2d';
    cx.textAlign = 'center';
    let y = 110;
    if (org) {
        cx.font = '700 36px Inter';
        cx.fillText(org, 720, y - 3, 1170);
        y += 60;
    }
    cx.font = font;
    lines.forEach((l, i) => cx.fillText(l, 720, y + i * 56));
    for (const x of [78, 1362]) {
        cx.save();
        cx.translate(x, h / 2);
        cx.beginPath();
        cx.moveTo(0, -28);
        for (let i = 0; i < 4; i++) {
            cx.quadraticCurveTo(0, 0, 28, 0);
            cx.rotate(Math.PI / 2);
        }
        cx.fillStyle = '#b78926';
        cx.fill();
        cx.restore();
    }
    return png;
}

module.exports = { drawCard, exportCard, initials };
