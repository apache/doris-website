const fetchIndex = require.resolve('../../src/utils/fetchSearchIndex.js');
const highlightBody = require.resolve('../../src/utils/searchBodyPositions.js');

// Adapt transport and enrich ranked body hits with snippet positions.
// Fail closed if the pinned worker changes.
function adaptSearchWorker(source, options = {}) {
    const replacements = [
        ['const cache = new Map();',
            `import {fetchSearchIndex} from ${JSON.stringify(fetchIndex)};\n` +
            `import {createBodyHighlighter} from ${JSON.stringify(highlightBody)};\n` +
            'const cache = new Map();\nconst restoreBodyPositions = createBodyHighlighter(language);'],
        ['promise = legacyFetchIndexes(baseUrl, searchContext);',
            `promise = legacyFetchIndexes(baseUrl, searchContext).catch(error => {\n` +
            `                if (cache.get(cacheKey) === promise) cache.delete(cacheKey);\n` +
            `                throw error;\n            });`],
        ['const json = (await (await fetch(url)).json());',
            `const json = await fetchSearchIndex(fullUrl, ${JSON.stringify(options)});`],
        ['processTreeStatusOfSearchResults(results);\n        return results;',
            'processTreeStatusOfSearchResults(results);\n' +
            '        for (const result of results) {\n' +
            '            if (result.type === SearchDocumentType.Content) restoreBodyPositions(result.document.t, result.metadata);\n' +
            '        }\n        return results;'],
    ];
    for (const [before, after] of replacements) {
        if (source.split(before).length !== 2) throw new Error('Unexpected search worker format; revalidate the pinned search plugin');
        source = source.replace(before, after);
    }
    return source;
}
module.exports = function searchWorkerLoader(source) {
    this.cacheable?.();
    return adaptSearchWorker(source, this.getOptions());
};
module.exports.adaptSearchWorker = adaptSearchWorker;
