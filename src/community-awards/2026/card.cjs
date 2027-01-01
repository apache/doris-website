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
// The front is fixed print artwork shared by the dialog, PNG and social preview.
const tau = 2 * Math.PI;
function spark(c, x, y, size) {
    c.beginPath();
    c.moveTo(x, y - size);
    c.quadraticCurveTo(x, y, x + size, y);
    c.quadraticCurveTo(x, y, x, y + size);
    c.quadraticCurveTo(x, y, x - size, y);
    c.quadraticCurveTo(x, y, x, y - size);
    c.fill();
}

// Draw one side of the engraving, then reflect it across the portrait.
function engraving(c) {
    c.save();
    c.lineWidth = 1.3;
    for (let i = 0; i < 44; i++) {
        const t = i / 43;
        c.globalAlpha = 0.12 + t * 0.32;
        c.beginPath();
        c.moveTo(-10, 290 + t * 460);
        c.bezierCurveTo(155 + t * 70, 580, 10 + t * 30, 985 - t * 260, 610 - t * 395, 970);
        c.stroke();
    }
    c.restore();
    // Clipped corners and an inset arc make the frame meet the corner stars.
    for (const bottom of [false, true]) {
        c.save();
        if (bottom) {
            c.translate(0, 960);
            c.scale(1, -1);
        }
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(28, 480);
        c.lineTo(28, 85);
        c.lineTo(85, 28);
        c.lineTo(720, 28);
        c.stroke();
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(42, 480);
        c.lineTo(42, 115);
        c.arc(42, 42, 73, Math.PI / 2, 0, true);
        c.lineTo(720, 42);
        c.stroke();
        spark(c, 78, 78, 21);
        c.restore();
    }
    spark(c, 156, 204, 11);
    spark(c, 407, 147, 8);
    spark(c, 112, 541, 8);
    spark(c, 244, 803, 20);
    spark(c, 314, 851, 8);
    spark(c, 530, 96, 11);
    c.beginPath();
    c.moveTo(400, 96);
    c.lineTo(507, 96);
    c.stroke();
}

// The two halves of the year use the same double-line lettering as the frame.
function drawYearPair(c, x, pair) {
    c.save();
    c.translate(x, 350);
    c.lineWidth = 3.5;
    for (const inset of [0, 9]) {
        const r = 47 - inset;
        c.beginPath();
        c.arc(-59, -22, r, Math.PI, tau + 0.85);
        c.lineTo(-81 - 2.65 * inset, 60 + inset);
        c.lineTo(-10, 60 + inset);
        c.stroke();
        c.beginPath();
        if (pair === '20') {
            c.moveTo(59 - r, 22);
            c.arc(59, -22, r, Math.PI, tau);
            c.arc(59, 22, r, 0, Math.PI);
        } else {
            c.moveTo(73 + inset * 1.25, -70);
            c.arc(59, 22, r, Math.PI + 0.67, 3 * Math.PI + 0.67);
        }
        c.stroke();
    }
    for (const y of [-115, 115]) {
        spark(c, 0, y, 12);
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(-67, y);
        c.lineTo(-20, y);
        c.moveTo(20, y);
        c.lineTo(67, y);
        c.stroke();
    }
    c.restore();
}

function medallion(c, name, face, tile) {
    c.save();
    c.translate(720, 346);
    for (let i = 0; i < 120; i++) {
        const angle = (i * tau) / 120;
        const length = i % 5 === 0 ? 29 : 12;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        c.globalAlpha = i % 5 === 0 ? 0.95 : 0.52;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x * 178, y * 178);
        c.lineTo(x * (178 + length), y * (178 + length));
        c.stroke();
    }
    c.globalAlpha = 1;
    for (const side of [-1, 1]) {
        c.save();
        c.scale(side, 1);
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, -20, 236, -0.47, 1.16);
        c.stroke();
        for (let j = 0; j < 11; j++) {
            const angle = 1.08 - j * 0.15;
            c.save();
            c.translate(236 * Math.cos(angle), 236 * Math.sin(angle) - 20);
            c.rotate(angle);
            for (const direction of [-1, 1]) {
                c.save();
                c.rotate(direction === 1 ? 0.73 : -0.55);
                const length = direction === 1 ? 54 : 38;
                c.beginPath();
                c.moveTo(0, 0);
                c.quadraticCurveTo(15, -24, 0, -length);
                c.fill();
                c.globalAlpha = 0.72;
                c.beginPath();
                c.moveTo(0, 0);
                c.quadraticCurveTo(-11, -25, 0, -length);
                c.fill();
                c.restore();
            }
            c.restore();
        }
        c.restore();
    }
    for (const [radius, weight] of [[170, 2], [161, 6]]) {
        c.lineWidth = weight;
        c.beginPath();
        c.arc(0, 0, radius, 0, tau);
        c.stroke();
    }
    if (face) {
        const size = tile ? face.width / 8 : face.width;
        c.beginPath();
        c.arc(0, 0, 153, 0, tau);
        c.clip();
        c.drawImage(face, (tile?.x ?? 0) * size, (tile?.y ?? 0) * size, size, size, -153, -153, 306, 306);
    } else {
        c.font = '700 96px Inter';
        c.fillText(initials(name), 0, 34);
    }
    c.restore();
}

function drawCard(canvas, p, { face, tile, crew, logo, emblem }) {
    const c = canvas.getContext('2d');
    c.save();
    // Both formats use a 960-unit height. Widen only the frame for link previews.
    const scale = canvas.height / 960;
    const width = canvas.width / scale;
    const extra = (width - 1440) / 2;
    c.scale(scale, scale);
    c.translate(extra, 0);
    const bg = c.createRadialGradient(720, 315, 10, 720, 320, 865);
    bg.addColorStop(0, '#0b795e');
    bg.addColorStop(0.54, '#014d3e');
    bg.addColorStop(1, '#002820');
    c.fillStyle = bg;
    c.fillRect(-extra, 0, width, 960);
    const gold = c.createLinearGradient(120, 60, 1320, 960);
    ['#d79d42', '#fff1b0', '#e8ad4c', '#fff0a9', '#d49c43'].forEach((v, i) => gold.addColorStop(i / 4, v));
    c.fillStyle = c.strokeStyle = gold;
    c.textAlign = 'center';
    c.save();
    c.translate(-extra, 0);
    c.scale(width / 1440, 1);
    engraving(c);
    c.translate(1440, 0);
    c.scale(-1, 1);
    engraving(c);
    c.restore();
    c.drawImage(logo, 624, 62, 192, 67);
    drawYearPair(c, 309 - extra / 2, '20');
    drawYearPair(c, 1131 + extra / 2, '26');
    medallion(c, p.name, face, tile);
    if (emblem) {
        c.save();
        c.shadowColor = '#001d19a6';
        c.shadowBlur = 18;
        c.shadowOffsetY = 8;
        c.drawImage(emblem, 788, 337, 212, 212);
        c.restore();
    }
    c.fillStyle = '#fff9e9';
    c.letterSpacing = '-1px';
    let fs = 96;
    do {
        c.font = `700 ${fs}px Inter`;
        fs -= 2;
    } while (c.measureText(p.name).width > 1140 && fs > 28);
    c.fillText(p.name, 720, 651);
    c.font = '600 38px Inter';
    c.letterSpacing = '4px';
    c.fillStyle = '#ffdf91';
    const caption = (p.git ? 'Apache Doris Contributor' : p.title).toUpperCase();
    c.fillText(caption, 720, 727);
    const offset = c.measureText(caption).width / 2 + 39;
    for (const side of [-1, 1]) {
        spark(c, 720 + side * offset, 713, 15);
        c.beginPath();
        c.moveTo(720 + side * (offset + 25), 713);
        c.lineTo(720 + side * (offset + 95), 713);
        c.stroke();
    }
    if (p.login) {
        c.letterSpacing = '0px';
        c.font = '500 32px "JetBrains Mono"';
        c.fillStyle = '#fff5d8';
        c.fillText('Apache ID · ' + p.id, 720, 792);
    }
    drawCrew(c, crew, 720, 918, p.login ? 338 : 510);
    c.restore();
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
    cx.fillStyle = '#b78926';
    for (const x of [78, 1362]) spark(cx, x, h / 2, 28);
    return png;
}

module.exports = { drawCard, exportCard, initials };
