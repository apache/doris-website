const test = require('node:test');
const assert = require('node:assert/strict');
const {inspectDocument} = require('../document-checks.cjs');
const {translateWholeDocument, translateManagedDocument} = require('../translate-document.cjs');

const options = {extension: '.md', glossary: {keep: [], terms: []}, targetLocale: 'ja', targetScriptPattern: '[日]'};
const sql = '```sql\nSELECT 1;  \n```';
const source = `# Guide\n\nDetails.\n\n${sql}\n`;
const japanese = source.replace('Guide', '日本語').replace('Details.', '日本語の説明。');

const protectedIssue = ({issues}) => issues.some(issue => issue.check === 'protected-content');

// The next two fixtures copy the shapes of published pages that exposed these
// cases (a Query Profile excerpt and an ASF license header). They stay inline so
// edits to those pages cannot change what the tests exercise.
const profileLine = '      -  MemoryUsage:  0.00  ';
const profilePage = ['---', '{', '    "title": "Spill Query Intermediate Results to Disk"', '}', '---', '',
    '<!-- Knowledge type: monitoring and operations -->', '', '### Query Profile', '',
    'After a query triggers spilling, counters prefixed with `Spill` appear in the Profile:', '',
    '```', 'PARTITIONED_HASH_JOIN_SINK_OPERATOR  (id=4  ,  nereids_id=179):(ExecTime:  6sec351ms)',
    '      -  Spilled:  true', profileLine, '      -  MemoryUsagePeak:  554.42  MB', '```', '',
    '| Field | Description |', '|------|------|',
    '| `SpillWriteBytesToLocalStorage` | Total data written to disk during spilling (bytes). |', ''].join('\n');

test('a profile code fence retains its two trailing spaces under default formatting', async () => {
    const index = profilePage.split('\n').indexOf(profileLine);
    assert.ok(index > 0);
    const result = await inspectDocument({...options, source: profilePage, translation: profilePage});
    assert.equal(result.target.split('\n')[index], profileLine);
    assert.equal(protectedIssue(result), false);
});

const license = ['<!-- ', 'Licensed to the Apache Software Foundation (ASF) under one',
    'or more contributor license agreements.  See the NOTICE file', '',
    '  http://www.apache.org/licenses/LICENSE-2.0', '', 'under the License.', '-->'].join('\n');
const licensePage = ['---', '{', '    "title": "ST_ASBINARY"', '}', '---', '', license, '',
    '##  Description ', '', 'Converts a geometric object into a standard WKB binary representation.', '',
    '## Syntax', '', '```sql', 'ST_ASBINARY( <geo>)', '```', ''].join('\n');

test('a license comment that opens with a trailing space survives default formatting', async () => {
    const comment = /^<!--[\s\S]*?^-->/m;
    const translation = licensePage.replace('##  Description ', '## 日本語');
    const result = await inspectDocument({...options, source: licensePage, translation});
    assert.deepEqual({license: result.target.match(comment)?.[0], protectedIssue: protectedIssue(result)},
        {license, protectedIssue: false});
});

const commentWithWhitespace = ['<!-- ', 'License text  \t', ' \t', 'More license text\t', '-->'].join('\r\n');
const sourceWithComment = `---\r\ntitle: Guide\r\n---\r\n\r\nBefore.\r\n\r\n${commentWithWhitespace}\r\n\r\nAfter.\r\n`;
const translationWithComment = sourceWithComment.replace('Before.', '日本語の前。 \t').replace('After.', '日本語の後。\t ');

test('default formatting preserves comment whitespace and trims the surrounding prose', async () => {
    const result = await inspectDocument({...options, source: sourceWithComment, translation: translationWithComment});
    assert.equal(result.target, sourceWithComment.replace('Before.', '日本語の前。').replace('After.', '日本語の後。'));
    assert.deepEqual(result.issues, []);
});

test('modified comment text or removed comment whitespace is reported by protected-content', async () => {
    for (const replacement of ['Changed text', 'License text\t']) {
        const translation = translationWithComment.replace('License text  \t', replacement);
        const result = await inspectDocument({...options, source: sourceWithComment, translation});
        assert.equal(protectedIssue(result), true, JSON.stringify(replacement));
    }
});

test('default formatting trims prose but retains raw nested fences and MDX offsets with CRLF', async () => {
    const fences = ['- List item', '', '  ````markdown  ', '  ```  ', '  select\t ', '  ````', '',
        '> ~~~sql', '> SELECT 1;  ', '> ~~~'].join('\r\n');
    const source = `---\r\ntitle: Guide\r\n---\r\n# Guide {#guide}\r\n\r\n${fences}\r\n\r\nParagraph.\r\n\r\n- Label\r\n`;
    const translation = source.replace('# Guide {#guide}', '# 日本語 {#guide}  ')
        .replace('Paragraph.', '日本語。 \t').replace('- Label', '- 日本語 \t') + '\r\n\r\n';
    const result = await inspectDocument({...options, source, translation, extension: '.mdx'});
    assert.ok(result.target.includes(fences));
    assert.ok(result.target.includes('# 日本語 {#guide}\r\n'));
    assert.ok(result.target.endsWith('日本語。\r\n\r\n- 日本語\r\n'));
    assert.deepEqual(result.issues, []);
});

test('a fence extending to EOF retains blank code lines', async () => {
    const source = '# Guide\n\n```sql\nSELECT 1;  \n\n\n';
    const result = await inspectDocument({...options, source, translation: source.replace('Guide', '日本語')});
    assert.ok(result.target.endsWith('SELECT 1;  \n\n\n'));
    assert.deepEqual(result.issues, []);
});

test('an adjacent indented code block also keeps its significant whitespace', async () => {
    const source = '# Guide\n\n    SELECT 1;  \n\nParagraph.\n';
    const translation = source.replace('Guide', '日本語').replace('Paragraph.', '日本語。  ');
    const result = await inspectDocument({...options, source, translation});
    assert.ok(result.target.includes('    SELECT 1;  \n'));
    assert.ok(result.target.endsWith('日本語。\n'));
    assert.deepEqual(result.issues, []);
});

test('actual SQL or removed code whitespace is reported by protected-content', async () => {
    for (const replacement of ['SELECT 2;  ', 'SELECT 1;', '']) {
        const result = await inspectDocument({...options, source, translation: japanese.replace('SELECT 1;  ', replacement)});
        assert.equal(protectedIssue(result), true, JSON.stringify(replacement));
    }
});

test('malformed MDX still returns structured syntax issues', async () => {
    const result = await inspectDocument({...options, source, translation: japanese + '\n<Widget label="broken\n', extension: '.mdx'});
    assert.ok(result.issues.some(issue => issue.check === 'syntax' && issue.message));
});

test('whole-page generation succeeds first try with significant code whitespace', async () => {
    const result = await translateWholeDocument({...options, source,
        adapter: {translateDocument: async () => ({translation: japanese})}});
    assert.equal(result.requests, 1);
    assert.equal(result.generation.acceptedWithWarnings, false);
    assert.ok(result.target.includes(sql));
});

test('incremental generation preserves a reused fence and adjacent target bytes', async () => {
    const previousSource = source + '\nFirst.\n\nSecond.\n\nThird.\n';
    const previousTarget = japanese + '\n日本語です。  \n\n二番目。\n\n三番目。\n';
    const result = await translateManagedDocument({...options, previousSource, previousTarget,
        source: previousSource.replace('Second.', 'Updated.'),
        adapter: {translateChanges: async ({changes}) => ({translations: [{id: changes[0].id, text: '更新。'}]})}});
    assert.equal(result.generation.mode, 'incremental');
    assert.equal(result.requests, 1);
    assert.deepEqual(result.generation.warnings, []);
    assert.equal(result.target, previousTarget.replace('二番目。', '更新。'));
});
