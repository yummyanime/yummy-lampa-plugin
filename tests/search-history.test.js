const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Earlier searches are offered before the keyboard opens.
const lampa = require('./lampa-storage')();
const log = {menus: [], inputs: [], results: [], notes: []};
const context = {console, setTimeout: (task) => task(), clearTimeout, localStorage: lampa.localStorage,
    Lampa: {Storage: lampa.Storage, Noty: {show: (text) => log.notes.push(text)}}};
context.window = context;
vm.createContext(context);
['src/core/storage.js', 'src/screens/ui-search.js'].forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context));
const controller = context.LampaYaniSearch.create({
    t: (key) => key,
    select: (menu) => log.menus.push(menu),
    showInput: (params, done) => log.inputs.push(done),
    openResults: (query) => log.results.push(query)
});
const type = (query) => {
    controller.open();
    const menu = log.menus.pop();
    if (menu) menu.onSelect(menu.items[0]);
    log.inputs.pop()(query);
};
const queries = () => {
    controller.open();
    return log.menus[log.menus.length - 1].items.filter((item) => item.query).map((item) => item.query).join();
};

type('Наруто');
assert.strictEqual(log.menus.length, 0, 'the first search goes straight to the keyboard');
type('   ');
type('Фрирен');
type('наруто');
assert.strictEqual(queries(), 'наруто,Фрирен', 'newest first, no repeats, nothing empty');
assert.deepStrictEqual(log.results, ['Наруто', 'Фрирен', 'наруто']);

lampa.restart();
assert.strictEqual(queries(), 'наруто,Фрирен', 'kept after a restart');
const menu = log.menus.pop();
menu.onSelect(menu.items.find((item) => item.query === 'Фрирен'));
assert.strictEqual(log.results.pop(), 'Фрирен');
assert.strictEqual(log.inputs.length, 0, 'an earlier search needs no typing');
assert.strictEqual(queries(), 'Фрирен,наруто');

for (let index = 0; index < 15; index++) { log.menus.length = 0; type('title ' + index); }
assert.strictEqual(queries().split(',').length, 10);
const full = log.menus.pop();
full.onSelect(full.items.find((item) => item.action === 'clear'));
assert.deepStrictEqual(log.notes, ['search_history_cleared']);
log.menus.length = 0;
controller.open();
assert.strictEqual(log.menus.length, 0, 'cleared');
assert.strictEqual(log.inputs.length, 1);

const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
['ru', 'en', 'uk'].forEach((language) => ['search_new', 'search_history_clear', 'search_history_cleared'].forEach((key) => {
    assert.ok(i18n.includes('messages.' + language + '.' + key + ' = '), language + ' ' + key);
}));
console.log('search history tests passed');
