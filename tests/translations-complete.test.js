const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Every interface string exists in Russian, English and Ukrainian, and no
// language shows another one's letters by mistake.
const source = fs.readFileSync('src/core/i18n.js', 'utf8').replace('var messages = {', 'var messages = window.__messages = {');
const window = {};
vm.runInNewContext(source, {window, console, localStorage: {getItem() { return null; }, setItem() {}}, navigator: {language: 'ru'}});
const messages = window.__messages;

const languages = ['ru', 'en', 'uk'];
const all = new Set();
languages.forEach((lang) => Object.keys(messages[lang]).forEach((key) => all.add(key)));
languages.forEach((lang) => {
    const missing = [...all].filter((key) => !(key in messages[lang]));
    assert.deepStrictEqual(missing, [], lang + ' misses keys: ' + missing.join(', '));
});

// Letters that exist only in Russian never belong in Ukrainian text, and the
// other way round; English has no Cyrillic except the language's own name.
const russianOnly = /[ыэъёЫЭЪЁ]/;
const ukrainianOnly = /[іїєґІЇЄҐ]/;
Object.keys(messages.uk).forEach((key) => assert.ok(!russianOnly.test(messages.uk[key]), 'uk.' + key + ' is still Russian: ' + messages.uk[key]));
Object.keys(messages.ru).forEach((key) => assert.ok(!ukrainianOnly.test(messages.ru[key]), 'ru.' + key + ' has Ukrainian letters: ' + messages.ru[key]));
Object.keys(messages.en).filter((key) => key !== 'language_name').forEach((key) => assert.ok(!/[А-Яа-яЁё]/.test(messages.en[key]), 'en.' + key + ' has Cyrillic: ' + messages.en[key]));

// The Ukrainian strings that used to fall back to Russian are really translated.
['history_empty', 'status_error_hint', 'domain_old', 'auth_login_empty', 'token_removed', 'input_unavailable'].forEach((key) => {
    assert.notStrictEqual(messages.uk[key], messages.ru[key], 'uk.' + key + ' must differ from the Russian text');
});

console.log('translations complete');
