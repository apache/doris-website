const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const linkPreloadLoader = require('../link-preload-loader.cjs');

test('Docusaurus Link preloads on interaction only and keeps native link handling', () => {
    const source = fs.readFileSync(require.resolve('@docusaurus/core/lib/client/exports/Link.js'), 'utf8');
    const output = linkPreloadLoader(source);
    assert.doesNotMatch(output, /IntersectionObserver|docusaurus\.prefetch/);
    assert.match(output, /window\.docusaurus\.preload\(targetLink\)/);
    assert.match(output, /onMouseEnter=\{onInteractionEnter\} onTouchStart=\{onInteractionEnter\}/);
    assert.match(output, /props\.onFocus\?\.\(event\); onInteractionEnter\(\)/);
    assert.match(output, /innerRef=\{innerRef\} to=\{targetLink\}/);
    assert.throws(() => linkPreloadLoader(source.replace('const IOSupported', 'const changed')), /Unexpected Docusaurus Link/);
});
