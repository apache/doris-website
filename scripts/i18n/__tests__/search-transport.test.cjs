const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const ts = require('typescript');
const lunr = require('lunr');
const {createBodyHighlighter} = require('../../../src/utils/searchBodyPositions');
const {adaptSearchWorker} = require('../search-worker-loader.cjs');
const {contentAddressSearchIndexes, targetFingerprint} = require('../search-plugin.cjs');
const stableSearchDocuments = require('../search-document-ids.cjs');
const root = path.resolve(__dirname, '../../..');
function compile(source, imports = {}) {
    const {outputText} = ts.transpileModule(source, {compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
    }});
    const module = {exports: {}};
    new Function('require','module','exports','location',outputText)(name => {
        if (Object.hasOwn(imports, name)) return imports[name];
        return require(name);
    },module,module.exports,{origin:'https://doris.apache.org'});
    return module.exports;
}
const {fetchSearchIndex} = compile(fs.readFileSync(path.join(root,'src/utils/fetchSearchIndex.js'),'utf8'));
const base = {origin:'https://doris.apache.org',siteOrigin:'https://doris.apache.org',assetOrigin:'https://cdnd.selectdb.com'};

test('production search reads its configured CDN and preserves version, locale and fingerprint', async () => {
    const requests=[],data=[{documents:[]}];
    const result=await fetchSearchIndex('/ko/search-index-docs-dev-aabb.json?probe=1', {...base,
        fetchImpl:async url=>{requests.push(url);return {ok:true,json:async()=>data};}});
    assert.equal(result,data);
    assert.deepEqual(requests,['https://cdnd.selectdb.com/ko/search-index-docs-dev-aabb.json?probe=1']);
});

test('prefixed CDN search URLs preserve the asset directory, locale, version, and query', async () => {
    for (const assetOrigin of ['https://assets-cdn.selectdb.com/site', 'https://assets-cdn.selectdb.com/site/']) {
        const requests = [];
        await fetchSearchIndex('/ko/docs/4.x/search-index-docs-aabb.json?probe=1', {...base, assetOrigin,
            fetchImpl: async url => {requests.push(url);return {ok:true,json:async()=>[]};}});
        assert.deepEqual(requests, ['https://assets-cdn.selectdb.com/site/ko/docs/4.x/search-index-docs-aabb.json?probe=1']);
    }
});

test('prefixed CDN failures fall back to the page origin without the CDN directory', async () => {
    const requests = [];
    const result = await fetchSearchIndex('/zh-CN/search-index-docs-aabb.json', {...base,
        assetOrigin: 'https://assets-cdn.selectdb.com/site',
        fetchImpl: async url => {
            requests.push(url);
            return requests.length === 1 ? {ok:false,status:503} : {ok:true,json:async()=>[]};
        }});
    assert.deepEqual(result, []);
    assert.deepEqual(requests, [
        'https://assets-cdn.selectdb.com/site/zh-CN/search-index-docs-aabb.json',
        'https://doris.apache.org/zh-CN/search-index-docs-aabb.json',
    ]);
});

test('build manifests resolve to the same index URL for unchanged index bytes', t => {
    const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'doris-search-addressing-'));
    t.after(() => fs.rmSync(fixture, {recursive:true, force:true}));
    const version = path.join(fixture, 'docs', '4.x');
    fs.mkdirSync(version, {recursive:true});
    const put = (revision, contents) => {
        fs.writeFileSync(path.join(version, `search-index-docs-${revision}.json`), contents);
        contentAddressSearchIndexes(fixture, revision);
        return JSON.parse(fs.readFileSync(path.join(version, `search-manifest-${revision}.json`)))['search-index-docs'];
    };
    const first = put('a'.repeat(16), '[]');
    const second = put('b'.repeat(16), '[]');
    const third = put('c'.repeat(16), '[{}]');
    assert.equal(first, second);
    assert.notEqual(second, third);
    assert.deepEqual(fs.readdirSync(version).filter(name => name.startsWith('search-index')).sort(),
        [first, third].map(hash => `search-index-docs-${hash}.json`).sort());
});

test('parallel scan order and IDs from preceding contexts do not change an index', () => {
    const doc = (i, u, t, p) => ({i, u, t, ...(p === undefined ? {} : {p})});
    const alphaFirst = [[doc(1, '/alpha/', 'Alpha'), doc(4, '/beta/', 'Beta')],
        [doc(2, '/alpha/', 'Second', 1), doc(3, '/alpha/', 'First', 1), doc(5, '/beta/', 'Usage', 4)],
        [doc(1, '/alpha/', 'Description', 1)]];
    const betaFirst = [[doc(31, '/beta/', 'Beta'), doc(37, '/alpha/', 'Alpha')],
        [doc(32, '/beta/', 'Usage', 31), doc(38, '/alpha/', 'Second', 37), doc(39, '/alpha/', 'First', 37)],
        [doc(37, '/alpha/', 'Description', 37)]];
    const normalized = stableSearchDocuments(alphaFirst);
    assert.deepEqual(stableSearchDocuments(betaFirst), normalized);
    assert.deepEqual(normalized[1].map(item => item.t), ['Second', 'First', 'Usage']);
    assert.deepEqual(normalized[1].map(item => item.p), [1, 1, 2]);
    assert.equal(normalized[2][0].i, normalized[0][0].i);
});

test('content-addressed indexes resolve on the CDN and retry the whole lookup at the page origin', async () => {
    const requests = [], assetOrigin = 'https://assets-cdn.selectdb.com/site';
    const revision = 'a'.repeat(16), hash = 'b'.repeat(16);
    await fetchSearchIndex(`/zh-CN/docs/4.x/search-index-docs-${revision}.json?manifest=1`, {...base, assetOrigin,
        fetchImpl: async url => {
            requests.push(url);
            if (url.includes('search-manifest')) {
                return {ok:true, json:async () => ({'search-index-docs': hash})};
            }
            return url.startsWith(assetOrigin) ? {ok:false, status:404} : {ok:true, json:async () => []};
        }});
    const manifest = `search-manifest-${revision}.json`;
    const data = `search-index-docs-${hash}.json`;
    assert.deepEqual(requests, [assetOrigin, base.origin].flatMap(origin =>
        [manifest, data].map(file => `${origin}/zh-CN/docs/4.x/${file}`)));
});

test('a search manifest cannot select a different path or origin', async () => {
    await assert.rejects(fetchSearchIndex(`/search-index-docs-${'a'.repeat(16)}.json?manifest=1`, {
        ...base, assetOrigin:'', fetchImpl:async () => ({ok:true, json:async () => ({'search-index-docs':'../other.json'})}),
    }), /Invalid search manifest entry/);
});

test('CDN HTTP, JSON and network failures fall back to the same-origin index', async () => {
    for (const failure of ['http','json','network']) {
        const requests=[];
        const result=await fetchSearchIndex('/zh-CN/docs/dev/search-index-docs-aabb.json', {...base,
            fetchImpl:async url=>{
                requests.push(url);
                if(requests.length===1) {
                    if(failure==='network')throw new Error('offline');
                    return {ok:failure!=='http',status:503,json:async()=>{throw new Error('bad JSON');}};
                }
                return {ok:true,json:async()=>[]};
            }});
        assert.deepEqual(result,[]);
        assert.deepEqual(requests,['https://cdnd.selectdb.com/zh-CN/docs/dev/search-index-docs-aabb.json','https://doris.apache.org/zh-CN/docs/dev/search-index-docs-aabb.json']);
    }
});

test('local previews do not read production CDN data, and external version URLs fail closed', async () => {
    const requests=[];
    await fetchSearchIndex('/docs/dev/search-index-docs-aabb.json', {...base,origin:'http://127.0.0.1:3000',
        fetchImpl:async url=>{requests.push(url);return {ok:true,json:async()=>[]};}});
    assert.deepEqual(requests,['http://127.0.0.1:3000/docs/dev/search-index-docs-aabb.json']);
    await assert.rejects(fetchSearchIndex('https://example.com/search-index.json',base),/Unexpected search index origin/);
});

test('a stalled response is aborted before trying the other host', async () => {
    const requests=[];
    await fetchSearchIndex('/search-index-aabb.json', {...base,timeoutMs:5,
        fetchImpl:async(url,{signal})=>{
            requests.push(url);
            if(requests.length===1)return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted'))));
            return {ok:true,json:async()=>[]};
        }});
    assert.equal(requests.length,2);
});

test('the actual worker discards rejected cache entries and reuses successful ones', async () => {
    const source=fs.readFileSync(require.resolve('@yang1666204/docusaurus-search-local/dist/client/client/theme/worker.js'),'utf8');
    const index=lunr(function(){this.ref('i');this.field('t');this.add({i:'1',t:'Doris'});});
    const payload=[{documents:[{i:1,t:'Doris',u:'/docs/dev/intro/'}],index:index.toJSON()}];
    let calls=0;
    const {SearchWorker}=compile(adaptSearchWorker(source,base), {
        [require.resolve('../../../src/utils/fetchSearchIndex.js')]:{fetchSearchIndex:async()=>{if(++calls===1)throw new Error('offline');return payload;}},
        [require.resolve('../../../src/utils/searchBodyPositions.js')]:{createBodyHighlighter},
        comlink:{expose(){}},
        '../utils/proxiedGeneratedConstants':{searchIndexUrl:'search-index{dir}-aabb.json',language:['en']},
        '../utils/tokenize':{},'../utils/smartQueries':{},'../../shared/interfaces':{},
        '../utils/sortSearchResults':{},'../utils/processTreeStatusOfSearchResults':{},
    });
    const worker=new SearchWorker();
    await assert.rejects(worker.fetchIndexes('/docs/dev/','docs'),/offline/);
    await worker.fetchIndexes('/docs/dev/','docs');
    await worker.fetchIndexes('/docs/dev/','docs');
    assert.equal(calls,2);
    await assert.rejects(worker.fetchIndexes('https://example.com/','docs'),/Unexpected version url/);
    assert.throws(()=>adaptSearchWorker(source.replace('const cache = new Map();','const changed = 1;')),/Unexpected search worker/);
});

test('old positions survive and missing English positions are restored from stemmed terms', () => {
    const restore = createBodyHighlighter(['en']);
    const metadata = {index:{t:{}}, query:{t:{position:[[0,5]]}}};
    restore('Query indexes and indexing.', metadata);
    assert.deepEqual(metadata.index.t.position, [[6,7],[18,9]]);
    assert.deepEqual(metadata.query.t.position, [[0,5]]);
});

test('the production index builder omits body positions and keeps heading positions', () => {
    const {buildIndex} = require('@yang1666204/docusaurus-search-local/dist/server/server/utils/buildIndex');
    const doc = {i:1, t:'Doris', u:'/docs/dev/intro/'};
    const indexes = buildIndex([[doc], [doc], [], [], [doc]], {language:['en']});
    assert.deepEqual(indexes[1].index.search('Doris')[0].matchData.metadata.dori.t.position, [[0,5]]);
    const {metadata} = indexes[4].index.search('Doris')[0].matchData;
    assert.equal(metadata.dori.t.position, undefined);
    createBodyHighlighter(['en'])(doc.t, metadata);
    assert.deepEqual(metadata.dori.t.position, [[0,5]]);
});

test('source-language search fingerprints include historical versions; managed fallback versions do not', t => {
    const fixture=fs.mkdtempSync(path.join(os.tmpdir(),'doris-search-fingerprint-'));
    t.after(()=>fs.rmSync(fixture,{recursive:true,force:true}));
    fs.writeFileSync(path.join(fixture,'versions.json'),'["4.x","3.x","2.1"]');
    fs.mkdirSync(path.join(fixture,'versioned_docs/version-3.x'),{recursive:true});
    const file=path.join(fixture,'versioned_docs/version-3.x/topic.md');fs.writeFileSync(file,'Before');
    const english=targetFingerprint(fixture,'en',{allVersions:true}),japanese=targetFingerprint(fixture,'ja');
    fs.writeFileSync(file,'After');
    assert.notEqual(targetFingerprint(fixture,'en',{allVersions:true}),english);
    assert.equal(targetFingerprint(fixture,'ja'),japanese);
});
