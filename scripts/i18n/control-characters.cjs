const controlCharacterCheck = 'control-characters';
// Tab, line feed and carriage return are normal document whitespace.
const controls = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g;

class AddedControlCharacterError extends Error {}

function checkControlCharacters(source, target) {
    const remaining = new Map();
    for (const [character] of source.matchAll(controls)) {
        remaining.set(character, (remaining.get(character) ?? 0) + 1);
    }
    for (const [character] of target.matchAll(controls)) {
        const count = remaining.get(character) ?? 0;
        if (count === 0) {
            const code = character.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
            throw new AddedControlCharacterError(`Translation added control character U+${code} beyond the source count`);
        }
        remaining.set(character, count - 1);
    }
}

module.exports = {controlCharacterCheck, checkControlCharacters, AddedControlCharacterError};
