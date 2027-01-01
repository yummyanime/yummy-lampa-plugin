const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.65.15: skipping of openings and endings chosen for one title.
const read = (file) => fs.readFileSync(file, 'utf8');
const lampa = require('./lampa-storage')();
const context = {console};
context.window = context;
context.Lampa = {Storage: lampa.Storage};
context.localStorage = lampa.localStorage;
vm.createContext(context);
['src/core/storage.js', 'src/playback/title-skip.js'].forEach((file) => vm.runInContext(read(file), context));
const skip = context.LampaYaniTitleSkip;
const card = (id) => ({yani_id: id});

assert.strictEqual(skip.get(card(1)), '', 'a title follows the settings at first');
skip.set(card(1), 'off');
skip.set(card(2), 'op');
assert.strictEqual(skip.get(card('1')), 'off');
assert.strictEqual(skip.get(card(2)), 'op');
assert.strictEqual(skip.get(null), '');
skip.set(card(1), 'nonsense');
assert.strictEqual(skip.get(card(1)), '', 'anything else returns to the settings');
for (let id = 10; id < 330; id++) skip.set(card(id), 'ed');
assert.strictEqual(skip.get(card(2)), '', 'the oldest choices go first');
assert.strictEqual(skip.get(card(329)), 'ed');
assert.strictEqual(context.LampaYaniStorage.read('yani_title_skip', []).length, 300);

// The choice comes before marathon and the settings in both players.
const watcher = read('src/playback/ui-playback-watcher.js');
const body = watcher.match(/function skipPreference\(card\) \{[\s\S]*?\n {8}\}/)[0];
const preference = (own, marathon, general) => vm.runInNewContext('(' + body + ')({})', {
    deps: {titleSkip: () => own}, marathonEnabled: () => marathon, Lampa: {Storage: {get: () => general}}
});
assert.strictEqual(preference('off', true, 'op_ed'), 'off');
assert.strictEqual(preference('suggest', false, 'off'), 'suggest');
assert.strictEqual(preference('', true, 'off'), 'op_ed');
assert.strictEqual(preference('', false, 'ed'), 'ed');
assert.match(watcher, /skipPreference\(context\.card\)/);
assert.match(read('src/playback/ui-playback-launch.js'), /skipMode: function \(\) \{\s+var own = deps\.titleSkip/);
assert.strictEqual(read('src/ui.js').split('titleSkip: LampaYaniTitleSkip.get').length, 3);

const i18n = read('src/core/i18n.js');
['ru', 'en', 'uk'].forEach((language) => ['title_skip', 'title_skip_choose', 'title_skip_general'].forEach((key) => {
    assert.ok(i18n.includes('messages.' + language + '.' + key + ' = '), language + ' ' + key);
}));
console.log('title skip checks passed');
