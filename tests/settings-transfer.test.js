const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.65.15: the settings go to another TV as a code of 20 digits.
const read = (file) => fs.readFileSync(file, 'utf8');
const lampa = require('./lampa-storage')();
const log = {notes: [], menus: [], inputs: [], refreshed: 0};
const context = {console, setTimeout: (run) => run()};
context.window = context;
context.Lampa = {Storage: lampa.Storage, Noty: {show: (text) => log.notes.push(text)}, Select: {show: (menu) => log.menus.push(menu)}};
vm.createContext(context);
vm.runInContext(read('src/screens/ui-settings-transfer.js'), context);
const {TABLE, encode, decode, create} = context.LampaYaniSettingsTransfer;

// Every combination of extremes and many random ones come back unchanged.
const pick = (choose) => Object.fromEntries(TABLE.map((row) => [row[0], row[1][choose(row[1].length)]]));
let seed = 7;
const random = (count) => { seed = (seed * 48271) % 2147483647; return seed % count; };
const samples = [pick(() => 0), pick((count) => count - 1)];
for (let i = 0; i < 300; i++) samples.push(pick(random));
samples.forEach((values) => {
    const code = encode((name) => values[name]);
    assert.match(code, /^1\d{19}$/);
    assert.deepStrictEqual(Object.assign({}, decode(code).values), values);
});

// A typing mistake never gets through: one wrong digit or two swapped ones.
const code = encode((name) => samples[5][name]);
assert.ok(decode(code.replace(/(.{4})/g, '$1 ')).values, 'spaces do not matter');
for (let i = 0; i < code.length; i++) {
    for (let digit = 0; digit < 10; digit++) {
        if (String(digit) !== code[i]) assert.ok(decode(code.slice(0, i) + digit + code.slice(i + 1)).error, 'digit ' + i);
    }
    if (i && code[i] !== code[i - 1]) assert.ok(decode(code.slice(0, i - 1) + code[i] + code[i - 1] + code.slice(i + 1)).error, 'swap ' + i);
}
['', '1', '0000', code.slice(1), code + '1'].forEach((text) => assert.strictEqual(decode(text).error, 'wrong', text));

// Codes already written down keep their meaning in later versions.
const fixed = encode((name) => name === 'yani_aniskip' ? 'op_ed' : name === 'yani_language' ? 'uk' : TABLE.find((row) => row[0] === name)[1][0]);
assert.strictEqual(fixed, '13602879701896396885', 'the table must only grow at the end');

// Every setting of the table exists; the device's own ones stay out.
const settings = read('src/ui/ui-settings.js');
const sources = read('src/ui.js').match(/PLAYBACK_SOURCE_IDS = \[([^\]]+)/)[1];
TABLE.forEach(([name]) => {
    const part = name.match(/^yani_(source|section)_(.+)$/);
    if (part && part[1] === 'source') assert.ok(sources.includes("'" + part[2] + "'"), name);
    else if (part) assert.ok(settings.includes("['" + part[2] + "', '"), name);
    else assert.ok(settings.includes("'" + name + "'"), name);
});
const names = TABLE.map((row) => row[0]);
assert.strictEqual(new Set(names).size, names.length);
['yani_playback_target', 'yani_light_mode', 'yani_source_cvh', 'yani_recovery_same_voice', 'yani_alloha_iframe', 'yani_resolver_server', 'lampa_yani_auth']
    .forEach((name) => assert.ok(!names.includes(name), name));

// The screens: a wrong code asks again with the digits kept, a right one
// lists what changes and waits for a yes.
const entries = [
    {param: {type: 'title'}, field: {name: 'Playback'}},
    {param: {name: 'yani_aniskip', type: 'select', values: {off: 'Off', op_ed: 'Both'}, default: 'off'}, field: {name: 'Skip'}},
    {param: {name: 'yani_auto_next', type: 'trigger', default: false}, field: {name: 'Auto next'}}
];
const transfer = create({t: (name) => name, entries: () => entries, back() {}, refresh: () => { log.refreshed += 1; },
    input: (params, done) => log.inputs.push({params, done})});
const wanted = Object.assign({}, samples[0], {yani_aniskip: 'op_ed'});
const good = encode((name) => wanted[name]);
transfer.open();
log.menus[0].onSelect(log.menus[0].items[1]);
log.inputs[0].done('123');
assert.deepStrictEqual(log.notes, ['transfer_wrong']);
assert.strictEqual(log.inputs[1].params.value, '123');
log.inputs[1].done(good);
const menu = log.menus[1];
assert.strictEqual(menu.items.length, 2);
assert.strictEqual(menu.items[1].subtitle, 'Playback · Off → Both');
assert.strictEqual(lampa.Storage.get('yani_aniskip', 'off'), 'off', 'nothing changes before the yes');
menu.onSelect(menu.items[0]);
assert.strictEqual(lampa.Storage.get('yani_aniskip', 'off'), 'op_ed');
assert.strictEqual(log.refreshed, 1);
transfer.open();
log.menus[2].onSelect(log.menus[2].items[1]);
log.inputs[2].done(good);
assert.strictEqual(log.notes.pop(), 'transfer_same');

const i18n = read('src/core/i18n.js');
['ru', 'en', 'uk'].forEach((language) => ['settings', 'settings_description', 'show', 'show_hint', 'enter', 'enter_hint', 'code', 'code_hint', 'close',
    'changes', 'apply', 'done', 'same', 'wrong', 'newer'].forEach((key) => {
    assert.ok(i18n.includes('messages.' + language + '.transfer_' + key + ' = '), language + ' ' + key);
}));
console.log('settings transfer checks passed');
