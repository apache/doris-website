const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {acceptedFallback, inspectDocument} = require('../document-checks.cjs');
const {translateWholeDocument, translateManagedDocument} = require('../translate-document.cjs');
const {translateDocument} = require('../translation-engine.cjs');
const {checkTranslations, checkChangedTranslations} = require('../check-translations.cjs');
const {hash, identity} = require('../state.cjs');
const {structure} = require('../structure.cjs');
const {info, resolveRecord} = require('../source-revisions.cjs');

const options = {extension: '.md', glossary: {schemaVersion: 1, version: '1', keep: [], terms: []},
    targetLocale: 'ja', targetScriptPattern: '[日]'};
const source = '# Guide\n\nAn English paragraph.\n';
const japanese = '# 日本語 {#guide}\n\n日本語の段落。\n';
const controlIssue = issues => issues.find(issue => issue.check === 'control-characters');
const sampleCodes = [0x00, 0x02, 0x10, 0x1A, 0x7F, 0x80, 0x85, 0x9F];
const label = code => 'U+' + code.toString(16).toUpperCase().padStart(4, '0');
const damaged = (translation, code) => translation.replace('段落', '段' + String.fromCharCode(code) + '落');
const controlError = /added control character/i;

test('inspection counts controls by character and accepts multilingual text and normal whitespace', async () => {
    const multilingual = '# 日本語 {#guide}\r\n\r\n日本語\t한국어 Русский 👩‍💻\r\n';
    assert.deepEqual((await inspectDocument({...options, source, translation: multilingual})).issues, []);
    const allowedSource = source.replace('English', 'Eng\x00lish\x02\x00');
    const retained = japanese.replace('段落', '段\x00落\x02\x00');
    assert.deepEqual((await inspectDocument({...options, source: allowedSource, translation: retained})).issues, []);
    const excess = await inspectDocument({...options, source: allowedSource, translation: retained + '文\x7F'});
    assert.match(controlIssue(excess.issues)?.message ?? '', /U\+007F/);
    const duplicated = await inspectDocument({...options, source: allowedSource, translation: retained + '文\x00'});
    assert.match(controlIssue(duplicated.issues)?.message ?? '', /U\+0000/);
});

test('whole-document generation declines every representative damaged third response', async t => {
    for (const code of sampleCodes) await t.test(label(code), async () => {
        const attempts = [];
        await assert.rejects(translateWholeDocument({...options, source, onAttempt: attempt => attempts.push(attempt),
            adapter: {translateDocument: async ({feedback}) => {
                assert.equal(feedback.length, attempts.length);
                if (feedback.length) assert.ok(controlIssue(feedback.at(-1).issues));
                return {translation: damaged(japanese, code)};
            }}}), controlError);
        assert.equal(attempts.length, 3);
        for (const attempt of attempts) assert.ok(controlIssue(attempt.issues)?.message.includes(label(code)));
    });
});

test('a clean response after two control-character failures is accepted', async () => {
    const result = await translateWholeDocument({...options, source,
        adapter: {translateDocument: async ({feedback}) => ({translation: feedback.length < 2 ? damaged(japanese, 0) : japanese})}});
    assert.equal(result.requests, 3);
    assert.equal(result.generation.acceptedWithWarnings, false);
    assert.equal(result.target, japanese);
});

test('incremental generation cannot retain a damaged third changed block', async () => {
    const previousSource = source + '\nFirst.\n\nSecond.\n\nThird.\n';
    const previousTarget = japanese + '\n日本語です。\n\n二番目。\n\n三番目。\n';
    const input = {...options, source: previousSource.replace('Second.', 'Updated.'), previousSource, previousTarget};
    let calls = 0;
    const adapter = {translateChanges: async ({changes, feedback}) => {
        assert.equal(feedback.length, calls++);
        assert.equal(changes.length, 1);
        return {translations: [{id: changes[0].id, text: '日\x1A本語。'}]};
    }};
    await assert.rejects(translateManagedDocument({...input, adapter}), controlError);
    assert.equal(calls, 3);
    const clean = await translateManagedDocument({...input, adapter: {translateChanges: async ({changes}) => ({
        translations: [{id: changes[0].id, text: '日本語。'}],
    })}});
    assert.equal(clean.generation.mode, 'incremental');
    assert.equal(clean.requests, 1);
    assert.equal(clean.generation.acceptedWithWarnings, false);
});

test('incremental replies report controls before removing wrappers or trimming block edges', async () => {
    const previousSource = 'Alpha.\n\nBeta.\n\nGamma.\n\nDelta.\n';
    const previousTarget = '甲。\n\n乙。\n\n丙。\n\n丁。\n';
    const source = previousSource.replace('Gamma.', 'Updated.');
    const replies = ['日本語。\x0B', '```markdown\n日本語。\n```\x0C', '\x0B\x0C'];
    const attempts = [];
    const adapter = {translateChanges: async ({changes, feedback}) => {
        assert.deepEqual(changes.map(change => change.id), ['b2']);
        assert.deepEqual(feedback, attempts);
        return {translations: [{id: 'b2', text: replies[feedback.length]}]};
    }};
    await assert.rejects(translateManagedDocument({...options, source, previousSource, previousTarget, adapter,
        onAttempt: attempt => attempts.push(attempt)}), /control character U\+000B/);
    assert.deepEqual(attempts.map(({issues}) => issues.map(issue => issue.check)),
        Array.from({length: 3}, () => ['control-characters']));
    for (const [attempt, code] of [0x0B, 0x0C, 0x0B].entries()) {
        assert.ok(attempts[attempt].issues[0].message.includes(label(code)));
    }
});

test('raw incremental controls and reused controls share the current source document budget', async () => {
    const previousSource = 'Alpha.\n\nBe\x0Bta.\n\nGamma.\n\nDelta.\n';
    const previousTarget = '甲。\n\n乙。\n\n丙。\n\n丁。\n';
    const source = previousSource.replace('Gamma.', 'Updated.');
    const adapter = {translateChanges: async ({changes}) => ({
        translations: [{id: changes[0].id, text: '```md\n日本語。\n```\x0B'}],
    })};
    const input = {...options, source, previousSource, previousTarget, adapter};
    const allowed = await translateManagedDocument(input);
    assert.equal(allowed.requests, 1);
    assert.deepEqual(allowed.generation.warnings, []);
    assert.equal(allowed.target, previousTarget.replace('丙。', '日本語。'));

    const attempts = [];
    await assert.rejects(translateManagedDocument({...input, previousTarget: previousTarget.replace('乙。', '乙\x0B。'),
        onAttempt: attempt => attempts.push(attempt)}), /control character U\+000B/);
    assert.equal(attempts.length, 3);
    assert.ok(attempts.every(({issues}) => issues.length === 1 && controlIssue(issues)));
});

test('structured translation rejects controls in prose or a JSON string before serialization can hide them', async () => {
    const source = '---\n{\n  "title": "Guide"\n}\n---\n\nAn English paragraph.\n';
    const adapter = (title, prose) => ({translate: async ({units}) => ({translations: units.map(unit => ({
        id: unit.id, text: unit.text === 'Guide' ? title : prose,
    }))})});
    await assert.rejects(translateDocument({...options, source, adapter: adapter('日本語', '日\x9F本語。')}), controlError);
    await assert.rejects(translateDocument({...options, source, adapter: adapter('日\x00本語', '日本語。')}), controlError);
    const clean = await translateDocument({...options, source, adapter: adapter('日本語', '日本語。')});
    assert.ok(clean.target.includes('"title": "日本語"'));

    const withExisting = source.replace('English', 'Eng\x00lish');
    const redistributed = await translateDocument({...options, source: withExisting, adapter: adapter('日\x00本語', '日本語。')});
    assert.ok(redistributed.target.includes('"title": "日\\u0000本語"'));
});

function admissionFixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'admission-controls-'));
    t.after(() => fs.rmSync(root, {recursive: true, force: true}));
    const write = (file, value) => {
        fs.mkdirSync(path.dirname(path.join(root, file)), {recursive: true});
        fs.writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
    };
    const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8', stdio: 'pipe'}).trim();
    const commit = () => {
        git('add', '.');
        git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
        return git('rev-parse', 'HEAD');
    };
    write('translations/config.json', {schemaVersion: 1, maintenancePolicy: 'source-revisions-v1',
        locales: {ja: {sourceLocale: 'en', sourceOverrides: [], languageName: 'Japanese', scriptPattern: '[日]'}}});
    write('translations/scope/ja.json', {groups: [{pluginId: 'default', version: 'current', sourceRoot: 'docs'}]});
    git('init', '-q');
    return {root, write, commit};
}

const makePage = (docId, target, extra = {}) => ({pluginId: 'default', version: 'current', docId, locale: 'ja',
    sourceLocale: 'en', sourcePath: `docs/${docId}.md`, targetPath: `i18n/ja/docusaurus-plugin-content-docs/current/${docId}.md`,
    status: 'current', sourceHash: hash(source), targetHash: hash(target), ...extra});
const recordFor = async (page, sourceCommit, extra = {}) => ({...page, sourceCommit,
    sourceTechnicalHash: (await structure(source, '.md')).technicalHash, ownership: 'machine', reviewStatus: 'machine', ...extra});

test('admission checks third-attempt fallback and pinned exception bytes independently', async t => {
    const {root, write, commit} = admissionFixture(t);
    const target = damaged(japanese, 0x7F);
    const page = makePage('guide', target);
    write(page.sourcePath, source);
    write(page.targetPath, target);
    const sourceCommit = commit();
    const warnings = [{check: 'language', message: 'Retained for review'}];
    const fallback = await recordFor(page, sourceCommit, {generation: {policy: 'whole-document-v1', attempts: 3,
        acceptedWithWarnings: true, sourceHash: page.sourceHash, targetHash: page.targetHash, warnings,
        history: [1, 2, 3].map(attempt => ({attempt, issues: warnings}))}});
    assert.equal(acceptedFallback(fallback, source, target), true);
    const check = record => checkTranslations({root, locale: 'ja', pages: [page], files: [page.targetPath],
        records: new Map([[identity(page), record]])});
    const fallbackResult = await check(fallback);

    const pinned = await recordFor(page, sourceCommit);
    write('translations/state/ja/docs.json', {schemaVersion: 1, pages: [pinned]});
    const baselineCommit = commit();
    write('translations/protection-exceptions/ja.json', {schemaVersion: 1, baselineCommit, pages: [{...page, reason: 'Pinned fixture'}]});
    const exceptionResult = await check(pinned);
    for (const mode of [fallbackResult, exceptionResult]) {
        assert.equal(mode.errors.length, 1);
        assert.equal(mode.errors[0].path, page.targetPath);
        assert.match(mode.errors[0].message, controlError);
    }
});

test('Git-selected manual, blog and supporting targets are checked while untouched controls are ignored', async t => {
    const {root, write, commit} = admissionFixture(t);
    const target = damaged(japanese, 0x02);
    const manual = makePage('manual', target);
    const older = makePage('older', target);
    const clean = makePage('clean', japanese);
    const blog = makePage('old-blog', target, {pluginId: 'blog', sourcePath: 'blog/old-blog.md',
        targetPath: 'i18n/ja/docusaurus-plugin-content-blog/old-blog.md', eligibility: {kind: 'historical'}});
    const supporting = makePage('support', target, {pluginId: 'community-report', sourcePath: 'src/pages/_reports/support.md',
        targetPath: 'i18n/ja/docusaurus-plugin-content-docs-community-report/current/support.md'});
    const pages = [manual, older, clean, blog, supporting];
    for (const page of pages) write(page.sourcePath, source);
    write(older.targetPath, target);
    const sourceCommit = commit();
    write('translations/state/ja/docs.json', {schemaVersion: 1, pages: [await recordFor(supporting, sourceCommit)]});
    const base = commit();
    write(clean.targetPath, japanese);
    commit();
    const check = () => checkChangedTranslations({root, locale: 'ja', base, collectPages: async () => ({pages})});
    assert.deepEqual((await check()).errors, []);
    for (const page of [manual, blog, supporting]) write(page.targetPath, target);
    commit();
    assert.equal(info(resolveRecord(root, manual))?.manual, true);
    const result = await check();
    assert.deepEqual(result.errors.map(error => error.path).sort(), [manual, blog, supporting].map(page => page.targetPath).sort());
    assert.ok(result.errors.every(error => controlError.test(error.message)));
});
