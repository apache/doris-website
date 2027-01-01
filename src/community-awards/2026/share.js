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
import { $, $$ } from '../../components/community-2026/dom';
import { icon, badgeURL } from './markup.cjs';
import { shareKey } from './people.cjs';
import { exportCard } from './card.cjs';
// Claim routes follow the public Apache Doris badge program. Only the
// Contributor form accepts applications, including a prefilled GitHub ID.
const applicationForm =
    'https://docs.google.com/forms/d/e/1FAIpQLSdKLtMaI_-JFI6wP6H221qNOv-GV7Ki7L2E1TaXnmmRVQsO6A/viewform';
const badgePaths = {
    contributor: '#step-1',
    committer: '#committer-pmc-badges',
    'pmc-member': '#committer-pmc-badges',
    'active-contributor-2026': '#badges:~:text=Active%20Contributor%202026',
    'community-champion-2026': '#badges:~:text=Community%20Champion%202026',
};
function badgeAction(p) {
    const guide = badgeURL + badgePaths[p.badge];
    if (p.git) {
        const form = new URL(applicationForm);
        form.searchParams.set('usp', 'pp_url');
        form.searchParams.set('entry.1447490681', p.id);
        return { link: form.href, label: 'Claim digital badge', tip: 'Apply for the Contributor badge', guide };
    }
    if (p.login)
        return { link: guide, label: 'Badge invitation', tip: `How to claim your ${p.badgeLabel} badge by invitation` };
    return { link: guide, label: 'Badge details', tip: `${p.badgeLabel} · Community award` };
}

function awardsURL() {
    return document.querySelector('.awards-2026').dataset.awardsUrl;
}
function publishedCard(p) {
    return new URL('share/' + shareKey(p) + '/', awardsURL()).href;
}
const hashtags = '#ApacheDoris #ApacheDorisCommunityBadge #OpenSource';
function postText(p) {
    const opening = {
        'community-champion-2026': 'I’m delighted to receive the 2026 Apache Doris Community Impact Award!',
        'pmc-member': 'I’m happy to be part of the Apache Doris Project Management Committee in 2026!',
        committer: 'I’m happy to contribute to Apache Doris as a committer in 2026!',
        'active-contributor-2026': 'I’m happy to have shared my experience with the Apache Doris community in 2026!',
        contributor: 'I’m happy to have contributed to Apache Doris in 2026!',
    };
    const invite = 'Join the Apache Doris community! Ask a question, share a use case or open your first pull request.';
    return [opening[p.badge], invite, hashtags].join('\n\n');
}
// Keep the destination independent of the editable caption. The actual
// image upload uses the event homepage. Link-only composers use a copy of
// that same page with the selected recipient's social metadata.
function postWithLink(text, link) {
    return [text.trim().replaceAll(link, '').trim(), link].filter(Boolean).join('\n\n');
}
function draftLinks(p, text) {
    const url = publishedCard(p);
    const linkedin = new URL('https://www.linkedin.com/feed/');
    linkedin.searchParams.set('shareActive', 'true');
    // Keep the landing URL ahead of the hashtags so it survives clients
    // that shorten the composer at a hash character.
    const body = text.trim();
    linkedin.searchParams.set(
        'text',
        body.endsWith(hashtags)
            ? [body.slice(0, -hashtags.length).trim(), url, hashtags].filter(Boolean).join('\n\n')
            : postWithLink(body, url),
    );
    const x = new URL('https://x.com/intent/tweet');
    x.searchParams.set('text', text.trim());
    x.searchParams.set('url', url);
    return { linkedin: linkedin.href, x: x.href };
}
const shareGlyphs = {
    linkedin:
        'M4.29925 26.9996H9.66738V11.6781H4.29925V26.9996ZM22.1628 11.1949C19.9409 11.1949 18.7157 11.9388 17.3054 13.7407V11.6777H11.9459V26.9996H17.305V18.6738C17.305 16.9168 18.145 15.1982 20.1535 15.1982C22.162 15.1982 22.6559 16.9164 22.6559 18.632V27H28V18.2902C28 12.2386 24.3854 11.1949 22.1628 11.1949ZM6.99325 4C5.3395 4 4 5.21047 4 6.7046C4 8.19759 5.3395 9.40617 6.99325 9.40617C8.6455 9.40617 9.985 8.19722 9.985 6.7046C9.985 5.21047 8.6455 4 6.99325 4Z',
    x: 'M4.625 4.625H11.2809L27.375 27.375H20.7191L4.625 4.625ZM7.52549 6.10639L21.5236 25.8936H24.4746L10.4764 6.10639H7.52549Z M14.4268 18.4803L6.53447 27.375H4.625L13.5581 17.2525L14.4268 18.4803ZM18.1299 14.3066L26.7203 4.625H24.7017L17.2525 13.0662L18.1299 14.3066Z',
    medal: 'M12 2a7 7 0 1 0 0 14 7 7 0 1 0 0-14Zm-4.5 13L6 22l6-3 6 3-1.5-7M9.5 9l1.8 1.8 3.6-3.6',
    send: 'M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2',
    copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
    pen: 'M4 15 16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1 1-6Zm10-10 5 5',
};
function glyph(key) {
    const logo = key === 'x' || key === 'linkedin';
    return `<svg class="symbol-${key}" aria-hidden="true" width="18" height="18" viewBox="${logo ? '0 0 32 32' : '0 0 24 24'}" fill="${logo ? 'currentColor' : 'none'}" stroke="${logo ? 'none' : 'currentColor'}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path fill-rule="evenodd" d="${shareGlyphs[key]}"/></svg>`;
}
function shareMarkup(p) {
    const action = badgeAction(p);
    return `<div class="card-tools">
        <button id="save" class="fill" disabled>${icon('save', 17)} Save card</button>
        <a class="claim" href="${action.link}" target="_blank" rel="noopener noreferrer" title="${action.tip}">${glyph('medal')}<span>${action.label}</span>${icon('out', 15)}</a>
        ${p.git ? `<a class="claim-guide" target="_blank" rel="noopener noreferrer" href="${action.guide}" aria-label="How to verify your GitHub profile" title="How to verify your GitHub profile">?</a>` : ''}
    </div>
    <div class="share-row" role="group" aria-label="Share recognition">
      <span class="share-label">Share</span>
      <a class="social-link" aria-disabled="true" data-network="linkedin" target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn" title="Share your card on LinkedIn">${glyph('linkedin')} LinkedIn</a>
      <a class="social-link" aria-disabled="true" data-network="x" target="_blank" rel="noopener noreferrer" aria-label="Share on X" title="Share your card on X">${glyph('x')}<span class="x-word">Post</span></a>
      <button class="copy-png" title="Copy the card to paste into your post" aria-label="Copy image" disabled>${glyph('copy')}<span>Copy image</span></button>
      <button class="edit-caption" aria-label="Edit post"  aria-controls="post-editor" aria-expanded="false">${glyph('pen')}<span>Edit post</span></button>
      <button class="native-share" title="Share the card and text with an app" aria-label="Share the card and text with an app" hidden>${glyph('send')}</button>
    </div>
    <div id="post-editor" hidden>
        <textarea id="post-caption" aria-label="Post text" rows="5" spellcheck="true"></textarea>
        <a class="uneditable-link" target="_blank" rel="noopener" href="${awardsURL()}">2026 Community Awards ${icon('out', 15)}</a>
        <div class="editor-commands">
          <button class="copy-caption">${glyph('copy')} Copy text</button>

        </div>
    </div>
    <div class="share-status" role="status" aria-live="polite"></div>`;
}
async function postFile(canvas, p) {
    const blob = await new Promise(resolve =>
        exportCard(canvas, p, document.createElement('canvas')).toBlob(resolve, 'image/png'),
    );
    if (!blob) throw new Error('PNG encoding failed');
    const name = 'Apache-Doris-2026-' + p.name.replace(/^@/, '').replace(/\s/g, '-') + '-' + p.badge + '.png';
    return new File([blob], name, { type: 'image/png' });
}
function prepareSharing(p, canvas) {
    const honor = canvas.closest('dialog');
    const find = selector => $(selector, honor);
    const editor = find('#post-editor'),
        caption = find('#post-caption'),
        toggle = find('.edit-caption');
    const native = find('.native-share'),
        save = find('#save'),
        status = find('.share-status');
    const networks = $$('[data-network]', honor);
    // Browsing and switching cards only needs the front canvas. Encode once
    // on demand, except where the native share dialog requires a ready File.
    let pendingFile;
    const getFile = () => pendingFile ??= postFile(canvas, p).catch(error => {
        pendingFile = null;
        throw error;
    });
    const say = message => {
        if (!status.isConnected || !honor.open) return;
        status.textContent = message;
        if (message) status.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    };
    function showEditor(visible) {
        editor.hidden = !visible;
        honor.classList.toggle('editing-post', visible);
        toggle.setAttribute('aria-expanded', String(visible));
        say('');
        if (visible) {
            caption.style.height = 'auto';
            caption.style.height = Math.min(220, caption.scrollHeight + 3) + 'px';
            honor.scrollTop = 0;
            caption.focus({ preventScroll: true });
        }
    }
    toggle.onclick = () => showEditor(editor.hidden);
    function updateLinks() {
        const links = draftLinks(p, caption.value);
        for (const link of networks) link.href = links[link.dataset.network];
    }
    caption.value = postText(p);
    caption.oninput = updateLinks;
    updateLinks();
    find('.copy-caption').onclick = async () => {
        try {
            await navigator.clipboard.writeText(postWithLink(caption.value, awardsURL()));
            say('Post text copied.');
        } catch {
            caption.focus();
            caption.select();
            say('Text selected. Copy it with your keyboard or device menu.');
        }
    };
    async function download() {
        save.disabled = true;
        try {
            const file = await getFile();
            const anchor = document.createElement('a');
            const url = URL.createObjectURL(file);
            anchor.href = url;
            anchor.download = file.name;
            anchor.click();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
        } catch {
            say('Couldn’t save the card. Please try again.');
        } finally {
            save.disabled = false;
        }
    }
    const copyImage = async () => {
        try {
            if (!navigator.clipboard?.write || !window.ClipboardItem) throw new Error('Clipboard unavailable');
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': getFile() })]);
            say('Card copied. Paste it into your LinkedIn or X post.');
        } catch {
            say('Clipboard unavailable. Choose Save card to attach the PNG.');
        }
    };
    find('.copy-png').onclick = () => copyImage();
    return () => {
        for (const link of networks) link.removeAttribute('aria-disabled');
        find('.copy-png').disabled = false;
        save.disabled = false;
        save.onclick = download;
        if (!navigator.share || !navigator.canShare) return;
        setTimeout(async () => {
            if (!canvas.isConnected || !honor.open) return;
            try {
                const file = await getFile();
                const payload = () => ({ files: [file], text: postWithLink(caption.value, awardsURL()) });
                if (!canvas.isConnected || !honor.open || !navigator.canShare(payload())) return;
                native.hidden = false;
                native.onclick = async () => {
                    try {
                        await navigator.share(payload());
                    } catch (error) {
                        if (error.name !== 'AbortError') {
                            showEditor(true);
                            say('This app couldn’t share the card. Save the PNG and copy your post text.');
                        }
                    }
                };
            } catch {
                native.hidden = true;
            }
        }, 300);
    };
}

export { shareMarkup, prepareSharing };
