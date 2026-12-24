// Length-preserving normalization keeps Lunr highlight positions bound to the
// original text. Russian spelling with е and ё shares one search token.
function normalizeRussianSearch(value) {
    return normalizeSearchDelimiters(value.replace(/ё/g, 'е').replace(/Ё/g, 'Е'));
}
function normalizeSearchDelimiters(value) {
    return value.replace(/[()\[\]{},"';`]/g, ' ');
}
module.exports = {normalizeRussianSearch, normalizeSearchDelimiters};
