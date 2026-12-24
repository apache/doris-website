// The native scanner assigns IDs as parallel HTML reads finish. Normalize
// each index independently and keep the original section order within a page.
module.exports = function stableSearchDocuments(sections) {
    const ids = new Map();
    const idFor = id => {
        if (!ids.has(id)) ids.set(id, ids.size + 1);
        return ids.get(id);
    };
    return Array.from(sections, documents => [...(documents ?? [])]
        .sort((a, b) => a.u < b.u ? -1 : a.u > b.u ? 1 : 0)
        .map(doc => ({...doc, i: idFor(doc.i), ...(doc.p !== undefined && {p: idFor(doc.p)})})));
};
