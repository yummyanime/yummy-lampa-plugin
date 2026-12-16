const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.61.3: self-check in the settings and light mode for weak TV boxes.

const build = fs.readFileSync('build.js', 'utf8');
assert.ok(build.indexOf('src/core/self-check.js') > build.indexOf('src/core/realtime.js'));

// --- Light mode.
function lightContext(storage, navigatorInfo) {
    const context = {
        navigator: navigatorInfo || {},
        Lampa: {Storage: {
            get: function (key, fallback) { return key in storage ? storage[key] : fallback; },
            field: function (key) { return storage[key]; }
        }}
    };
    context.window = context;
    vm.runInNewContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
    return context.LampaYaniUiUtils;
}
assert.strictEqual(lightContext({}, {deviceMemory: 8, hardwareConcurrency: 8}).lightMode(), false, 'a strong device stays as it is');
assert.strictEqual(lightContext({}, {deviceMemory: 2}).lightModeState().reason, 'memory');
assert.strictEqual(lightContext({}, {hardwareConcurrency: 2}).lightModeState().reason, 'cores');
assert.strictEqual(lightContext({light_version: true}, {deviceMemory: 8}).lightModeState().reason, 'lampa_lite', 'Auto follows Lampa\'s Lite version');
assert.strictEqual(lightContext({yani_light_mode: 'off', light_version: true}, {deviceMemory: 1}).lightMode(), false, 'Off wins over everything');
assert.strictEqual(lightContext({yani_light_mode: 'on'}, {deviceMemory: 16}).lightMode(), true);
assert.strictEqual(lightContext({yani_light_mode: 'junk'}, {}).lightModeState().setting, 'auto');

const browser = fs.readFileSync('src/playback/ui-playback-browser.js', 'utf8');
assert.match(browser, /function loadEpisodeThumbnails\(\) \{\s*if \(!previewsAllowed\(\)\) return;/);
assert.match(browser, /if \(!Kodik \|\| !Kodik\.available\(\) \|\| !previewsAllowed\(\)\) return;/);
assert.match(browser, /function addPreview\(item, preview\) \{\s*if \(!previewsAllowed\(\)\) return;/);
const home = fs.readFileSync('src/home/ui-home.js', 'utf8');
assert.ok(!/lowMemoryDevice|lowCpuDevice/.test(home), 'the home screen asks the shared light mode');
assert.match(home, /var lightHome = reducedMotion \|\| Boolean\(window\.LampaYaniUiUtils/);
assert.match(fs.readFileSync('style.css', 'utf8'), /body\.yani-light \[class\*="yani-"\]/);
const ui = fs.readFileSync('src/ui.js', 'utf8');
assert.match(ui, /event\.name === 'light_version' \|\| event\.name === 'yani_light_mode'/);
const settings = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
assert.match(settings, /name: 'yani_light_mode',\s*type: 'select',\s*values: \{auto: t\('light_mode_auto'\), on: t\('light_mode_on'\), off: t\('light_mode_off'\)\},\s*default: 'auto'/);
assert.match(settings, /param: \{name: 'yani_self_check', type: 'button'\}/);

// --- Self-check.
const storage = {yani_live_notifications: true};
let token = '';
const context = {
    console: console,
    Promise: Promise,
    Number: Number,
    String: String,
    Date: Date,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    navigator: {deviceMemory: 4, hardwareConcurrency: 4},
    fetch: function (url) {
        if (url.indexOf('aniskip') >= 0) return Promise.resolve({ok: false, status: 404, text: function () { return Promise.resolve('{}'); }});
        return Promise.resolve({ok: true, status: 200, text: function () { return Promise.resolve('{}'); }});
    },
    Lampa: {
        Storage: {get: function (key, fallback) { return key in storage ? storage[key] : fallback; }},
        Platform: {get: function () { return 'webos'; }},
        Manifest: {app_version: '3.4.8'}
    },
    LampaYaniConfig: {version: '0.61.3'},
    LampaYaniAuth: {token: function () { return token; }},
    LampaYaniApi: {
        health: function () { return Promise.resolve({}); },
        profile: function () { return Promise.resolve({response: {nickname: 'Tester'}}); },
        status: function () { return Promise.resolve({default_period: '3hour', periods: {'3hour': {summary: {status: 'degraded', uptime_percent: 97.1}}}}); },
        anilibertySearch: function () { return Promise.resolve([1, 2]); },
        animevostSearch: function () { return Promise.reject(new Error('AnimeVost API: 503')); }
    },
    LampaYaniResolver: {baseUrl: function () { return 'http://resolver.local'; }, health: function () { return Promise.resolve({version: '1.3.0'}); }},
    LampaYaniCorsProxy: {enabled: function () { return false; }},
    LampaYaniRealtime: {status: function () { return 'connected'; }},
    LampaYaniKodikFrames: {transport: function () { return ''; }}
};
context.window = context;
vm.runInNewContext(fs.readFileSync('src/core/self-check.js', 'utf8'), context);
const SelfCheck = context.LampaYaniSelfCheck;
assert.strictEqual(SelfCheck.compareVersions('1.4.0', '1.4.0'), 0);
assert.strictEqual(SelfCheck.compareVersions('1.3.9', '1.4.0'), -1);
assert.strictEqual(SelfCheck.compareVersions('1.10.0', '1.4.0'), 1);

const signedOut = SelfCheck.run().then(function (rows) {
    const byId = {};
    rows.forEach(function (row) { byId[row.id] = row; });
    assert.strictEqual(rows.map(function (row) { return row.id; }).join(','), 'device,api,account,yummystatus,aniliberty,animevost,yummyplayer,skip_sources,wikidata,resolver,cors_proxy,live,kodik_frames', 'rows keep their order');
    assert.strictEqual(byId.device.status, 'info');
    assert.strictEqual(byId.device.parts.join(' '), 'Lampa 3.4.8 webos memory_gb:4 cores:4');
    assert.strictEqual(byId.api.status, 'ok');
    assert.strictEqual(byId.account.note, 'signed_out');
    assert.strictEqual(byId.yummystatus.status, 'warn');
    assert.strictEqual(byId.yummystatus.uptime, 97.1);
    assert.strictEqual(byId.aniliberty.value, 2);
    assert.strictEqual(byId.animevost.status, 'fail');
    assert.strictEqual(byId.animevost.error, 'AnimeVost API: 503');
    assert.strictEqual(byId.skip_sources.status, 'ok', 'a 404 from AniSkip still means it answers');
    assert.strictEqual(byId.resolver.status, 'warn');
    assert.strictEqual(byId.resolver.note, 'resolver_old');
    assert.strictEqual(byId.cors_proxy.status, 'off');
    assert.strictEqual(byId.live.note, 'signed_out', 'no sign-in, no live connection');
    assert.strictEqual(byId.kodik_frames.note, 'frames_need');
});
const signedIn = signedOut.then(function () {
    token = 'token';
    return SelfCheck.run();
}).then(function (rows) {
    const byId = {};
    rows.forEach(function (row) { byId[row.id] = row; });
    assert.strictEqual(byId.account.value, 'Tester');
    assert.strictEqual(byId.live.status, 'ok');
});
// A check that never answers is cut off and does not hold the others.
const slow = signedIn.then(function () {
    return SelfCheck.run([{id: 'slow', run: function () { return new Promise(function () {}); }}, {id: 'broken', run: function () { throw new Error('boom'); }}]);
});

const settingsSource = settings;
assert.match(settingsSource, /if \(!window\.LampaYaniSelfCheck \|\| selfCheckRunning\) return;/, 'one run at a time');
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
['ru', 'en', 'uk'].forEach(function (lang) {
    ['device', 'api', 'account', 'yummystatus', 'aniliberty', 'animevost', 'skip_sources', 'wikidata', 'resolver', 'cors_proxy', 'live', 'kodik_frames',
        'signed_out', 'not_set', 'resolver_old', 'disabled', 'live_connected', 'live_connecting', 'live_denied', 'live_off', 'frames_need', 'light_mode',
        'via_android', 'via_resolver', 'via_proxy', 'status_up', 'status_degraded', 'status_down', 'memory_gb', 'cores',
        'reason_memory', 'reason_cores', 'reason_reduced_motion', 'reason_lampa_lite'].forEach(function (key) {
        assert.ok(i18n.indexOf('messages.' + lang + '.self_check_' + key + ' = ') >= 0, lang + ' self_check_' + key);
    });
});

Promise.race([slow, new Promise(function (resolve) { setTimeout(function () { resolve('hung'); }, SelfCheck.CHECK_TIMEOUT + 2000); })]).then(function (rows) {
    assert.notStrictEqual(rows, 'hung');
    assert.strictEqual(rows[0].error, 'timeout');
    assert.strictEqual(rows[1].error, 'boom');
    console.log('self-check and light mode tests passed');
}).catch(function (error) {
    console.error(error);
    process.exit(1);
});
