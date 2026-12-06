const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// The options page is built from the registered settings: a title starts a block,
// triggers, selects and buttons become tiles, everything else is ignored.
const source = fs.readFileSync('src/screens/ui-settings-page.js', 'utf8');
const storage = {};
const sandbox = {
    window: {Lampa: {Storage: {get: (name, fallback) => (name in storage ? storage[name] : fallback), set: (name, value) => { storage[name] = value; }}}},
    console
};
sandbox.window.window = sandbox.window;
sandbox.Lampa = sandbox.window.Lampa;
vm.runInNewContext(source, sandbox);

const entries = [
    {component: 'yani_options', param: {name: 'a_title', type: 'title'}, field: {name: 'First', description: 'About'}},
    {component: 'yani_options', param: {name: 'a_on', type: 'trigger', default: true}, field: {name: 'On by default'}},
    {component: 'yani_options', param: {name: 'a_off', type: 'trigger', default: false}, field: {name: 'Off by default'}},
    {component: 'yani_options', param: {name: 'b_title', type: 'title'}, field: {name: 'Empty block'}},
    {component: 'yani_options', param: {name: 'c_title', type: 'title'}, field: {name: 'Second'}},
    {component: 'yani_options', param: {name: 'c_select', type: 'select', values: {x: 'Ex', y: 'Why'}, default: 'y'}, field: {name: 'Pick'}},
    {component: 'yani_options', param: {name: 'c_button', type: 'button'}, field: {name: 'Go'}, onChange: () => {}}
];
const dict = {settings_value_on: 'On', settings_value_off: 'Off'};
const page = sandbox.window.LampaYaniSettingsPage.create({t: (key) => dict[key] || key, entries: () => entries});

const groups = page.groups();
assert.strictEqual(groups.length, 2, 'a title without parameters makes no block');
assert.strictEqual(groups[0].title, 'First');
assert.strictEqual(groups[0].description, 'About');
assert.strictEqual(groups[0].items.length, 2);
assert.strictEqual(groups[1].items.length, 2);

assert.strictEqual(page.valueText(entries[1]), 'On');
assert.strictEqual(page.valueText(entries[2]), 'Off');
storage.a_off = 'true';
assert.strictEqual(page.valueText(entries[2]), 'On', 'a stored "true" reads as on');
assert.strictEqual(page.valueText(entries[5]), 'Why', 'a select shows the label of its stored key');
assert.strictEqual(page.valueText(entries[6]), '', 'a button has no value');

const ui = fs.readFileSync('src/ui.js', 'utf8');
assert.match(ui, /Lampa\.Component\.add\('yani_settings', SettingsPageComponent\)/);
const build = fs.readFileSync('build.js', 'utf8');
assert.match(build, /src\/screens\/ui-settings-page\.js/);

console.log('settings page checks passed');
