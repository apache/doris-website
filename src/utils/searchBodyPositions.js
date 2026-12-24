const lunr = require('lunr');
const {normalizeRussianSearch, normalizeSearchDelimiters} = require('./searchNormalization');

function createBodyHighlighter(language) {
    const analyzer = new lunr.Builder();
    const usesJieba = language.includes('zh');
    const usesTinySegmenter = language.includes('ja') || language.includes('jp');
    const normalize = language.includes('ru') ? normalizeRussianSearch
        : language[0] === 'ko' ? normalizeSearchDelimiters : null;
    if (language.length > 1) analyzer.use(lunr.multiLanguage(...language));
    else if (language[0] !== 'en') analyzer.use(lunr[language[0]]);
    else analyzer.pipeline.add(lunr.trimmer, lunr.stopWordFilter, lunr.stemmer);

    return function restoreBodyPositions(text, metadata) {
        const missing = new Map(
            Object.entries(metadata).filter(([, fields]) => fields.t && !Array.isArray(fields.t.position))
                .map(([term, fields]) => [term, fields.t]),
        );
        if (missing.size === 0) return;

        if (usesJieba) {
            // The index uses server-side Jieba. Match only its returned Han terms
            // and use its ASCII boundaries, including underscore-separated words.
            const tokens = [];
            const addToken = (value, offset) => tokens.push(new lunr.Token(value, {position: [offset, value.length]}));
            for (const word of text.matchAll(/\w+/g)) {
                const value = word[0].toLowerCase();
                addToken(value, word.index);
                if (value.includes('_')) {
                    for (const part of value.matchAll(/[^_]+/g)) addToken(part[0], word.index + part.index);
                }
            }
            for (const token of analyzer.pipeline.run(tokens)) addPosition(token.toString(), token.metadata.position);
            for (const term of missing.keys()) {
                if (!/^\p{Unified_Ideograph}/u.test(term)) continue;
                for (let start = text.indexOf(term); start !== -1; start = text.indexOf(term, start + term.length)) {
                    addPosition(term, [start, term.length]);
                }
            }
        } else {
            const input = normalize ? normalize(text) : text;
            const tokens = analyzer.pipeline.run(analyzer.tokenizer(input));
            // TinySegmenter drops leading whitespace before assigning offsets.
            const offset = usesTinySegmenter ? text.length - text.trimStart().length : 0;
            for (const token of tokens) {
                const [start, length] = token.metadata.position;
                addPosition(token.toString(), [start + offset, length]);
            }
        }

        function addPosition(term, position) {
            const field = missing.get(term);
            if (field) (field.position ??= []).push(position);
        }
    };
}

module.exports = {createBodyHighlighter};
