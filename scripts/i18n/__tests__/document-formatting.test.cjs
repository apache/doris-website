const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {inspectDocument} = require('../document-checks.cjs');
const {translateWholeDocument, translateManagedDocument} = require('../translate-document.cjs');

const options = {extension: '.md', glossary: {keep: [], terms: []}, targetLocale: 'ja', targetScriptPattern: '[日]'};
const sql = '```sql\nSELECT 1;  \n```';
const source = `# Guide\n\nDetails.\n\n${sql}\n`;
const japanese = source.replace('Guide', '日本語').replace('Details.', '日本語の説明。');

const protectedIssue = ({issues}) => issues.some(issue => issue.check === 'protected-content');

test('the real spill profile retains its two trailing spaces under default formatting', async () => {
    const file = path.join(__dirname, '../../../docs/admin-manual/workload-management/spill-disk.md');
    const source = fs.readFileSync(file, 'utf8');
    const result = await inspectDocument({...options, source, translation: source});
    const sourceLine = source.split('\n')[171];
    assert.match(sourceLine, /0\.00 {2}$/);
    assert.equal(result.target.split('\n')[171], sourceLine);
    assert.equal(protectedIssue(result), false);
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
