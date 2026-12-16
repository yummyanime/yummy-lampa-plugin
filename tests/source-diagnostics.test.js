const fs = require('fs');
const assert = require('assert');
const vm = require('vm');

const storage = {};
const env = {
    Lampa: {
        Storage: {get: (key, fallback) => storage[key] ?? fallback, set: (key, value) => storage[key] = value},
        Noty: {show() {}},
        Select: {show: params => env.dialog = params}
    },
    console
};
env.window = env;
const src = fs.readFileSync('src/ui.js', 'utf8');
vm.runInNewContext(src.slice(src.indexOf('function recordSource('), src.indexOf('var playbackMenu =')), env);
env.playbackSourceId = group => group.player;
const first = {card: {yani_id: 1}, group: {player: 'kodik', title: 'A'}};
env.recordSource(first, true);
env.recordSource({...first, group: {player: 'cvh', title: 'B'}}, false);
assert.equal(env.titleSource({yani_id: '1'}).id, 'kodik');
assert.equal(env.titleSource({yani_id: 2}), undefined);

env.LampaYaniI18n = {getLanguage: () => 'ru'};
env.LampaYaniSelfCheck = {
    checks: [{id: 'api'}, {id: 'resolver'}],
    run: async checks => {
        assert.equal(checks.length, 1);
        return [{id: 'api', status: 'ok', ms: 1}];
    }
};
const settings = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
vm.runInNewContext(settings.replace('addSettings: addSettings,', 'check: showSourceCheck,'), env);
env.LampaYaniSettings.create({
    playbackSourceIds: ['kodik', 'cvh', 'vk'],
    sourceEnabled: id => id !== 'vk',
    playbackSourceLabel: id => id
}).check();
setImmediate(() => {
    assert.match(env.dialog.items[0].subtitle, /source_played/);
    assert.match(env.dialog.items[1].subtitle, /source_failed/);
    assert.match(env.dialog.items[2].subtitle, /source_off/);
    console.log('Source diagnostics and preferences passed');
});
