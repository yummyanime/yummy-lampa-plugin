const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// AniSkip marks with their report, the CORS proxy and the skip settings.
const source = fs.readFileSync('src/playback/skip-sources.js', 'utf8');
const proxySource = fs.readFileSync('src/core/cors-proxy.js', 'utf8');
const build = fs.readFileSync('build.js', 'utf8');
assert.ok(build.indexOf('src/playback/aniskip.js') < build.indexOf('src/playback/skip-sources.js'), 'skip sources load after AniSkip');
assert.ok(build.indexOf('src/core/cors-proxy.js') < build.indexOf('src/playback/skip-sources.js'), 'the proxy loads before skip sources');

const storage = {};
const requests = [];
let answers = {};
const context = {
    console: console,
    Promise: Promise,
    Object: Object,
    Array: Array,
    Number: Number,
    String: String,
    Math: Math,
    Date: Date,
    JSON: JSON,
    isFinite: isFinite,
    encodeURIComponent: encodeURIComponent,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    Lampa: {Storage: {get: function (key, fallback) { return key in storage ? storage[key] : fallback; }, set: function (key, value) { storage[key] = value; }}},
    fetch: function (url) {
        requests.push(url);
        const key = Object.keys(answers).find(function (part) { return url.indexOf(part) >= 0; });
        if (!key) return Promise.reject(new TypeError('Failed to fetch'));
        return Promise.resolve({text: function () { return Promise.resolve(JSON.stringify(answers[key])); }});
    }
};
context.window = context;
vm.runInNewContext(proxySource, context);
vm.runInNewContext(fs.readFileSync('src/playback/aniskip.js', 'utf8'), context);
vm.runInNewContext(source, context);
const proxy = context.LampaYaniCorsProxy;
const sources = context.LampaYaniSkipSources;

// The proxy: prefix, query prefix and a {url} template; nothing else.
assert.strictEqual(proxy.wrap('https://a.example/x?y=1', 'https://p.example/'), 'https://p.example/https://a.example/x?y=1');
assert.strictEqual(proxy.wrap('https://a.example/x', 'https://p.example/raw?url='), 'https://p.example/raw?url=https://a.example/x');
assert.strictEqual(proxy.wrap('https://a.example/x?y=1', 'https://p.example/get?u={url}'), 'https://p.example/get?u=' + encodeURIComponent('https://a.example/x?y=1'));
assert.strictEqual(proxy.wrap('https://a.example/x', 'https://p.example'), 'https://p.example/https://a.example/x');
assert.strictEqual(proxy.normalize('ftp://p.example'), '');
assert.strictEqual(proxy.normalize('not a url'), '');
assert.strictEqual(proxy.set('  https://p.example/  '), 'https://p.example/');
assert.strictEqual(proxy.current(), 'https://p.example/');
proxy.set('');
assert.strictEqual(proxy.enabled(), false);
// The account token never goes through it: the API module does not use it.
assert.ok(!/LampaYaniCorsProxy/.test(fs.readFileSync('src/core/api.js', 'utf8')));

// The whole lookup with its report.
answers = {'api.aniskip.com': {found: true, results: [{interval: {startTime: 116, endTime: 206}, skipType: 'op'}]}};
const report = sources.beginReport({title: 'Frieren 2', episode: 1, length: 1440}, {});
sources.community(59978, 1, 1440, report).then(function (chosen) {
    assert.strictEqual(chosen.op.source, 'aniskip');
    assert.strictEqual(chosen.op.start, 116);
    assert.strictEqual(report.sources.map(function (row) { return row.id + ':' + row.status; }).join(), 'aniskip:ok');
    assert.strictEqual(sources.lastReport(), report);
    assert.ok(requests.every(function (url) { return url.indexOf('https://api.aniskip.com/') === 0; }), 'nothing else is asked');
    answers = {};
    return sources.community(1, 2, 1400, sources.beginReport({}, {}));
}).then(function (chosen) {
    assert.strictEqual(Object.keys(chosen).length, 0);
    assert.strictEqual(sources.lastReport().sources[0].status, 'error');
    console.log('skip sources tests passed');
}).catch(function (error) {
    console.error(error);
    process.exit(1);
});

// The watcher: trust levels, delays with a countdown, marathon.
const watcher = fs.readFileSync('src/playback/ui-playback-watcher.js', 'utf8');
assert.match(watcher, /var SKIP_DELAYS = \[0, 3, 5, 10\];/);
assert.match(watcher, /segment\.delay = segment\.prompt \? 0 : skipDelay\(segment\.type\);/);
assert.match(watcher, /var left = Math\.ceil\(countdown\.from \+ segment\.delay - position\);/, 'the countdown runs in playing time');
assert.match(watcher, /playbackWatcher\.skipped\[segment\.type\] = 'cancelled';/, 'Back cancels a counting skip');
assert.match(watcher, /if \(marathonEnabled\(\)\) return 'op_ed';/);
assert.match(watcher, /if \(marathonEnabled\(\) \|\| !Lampa\.Storage \|\| !Lampa\.Storage\.get\) return 0;/, 'marathon skips without waiting');
assert.match(watcher, /return marathonEnabled\(\) \|\| storedFlag\('yani_auto_next'\);/);
const launch = fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8');
assert.match(launch, /if \(result\.finished && openNextAfterExternal\(context\)\) return;/, 'a finished external episode is followed by the next');
assert.match(launch, /\{autoAdvance: true, externalAdvance: true, alternatives: context\.alternatives \|\| \[\]\}/);
const settings = fs.readFileSync('src/ui/ui-settings.js', 'utf8');
['yani_skip_op_delay', 'yani_skip_ed_delay', 'yani_marathon', 'yani_skip_diagnostics', 'yani_cors_proxy_edit', 'yani_hide_spoilers', 'yani_rating_colors'].forEach(function (name) {
    assert.ok(settings.indexOf("'" + name + "'") >= 0, name + ' is in the settings');
});
const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
['skip_opening_in', 'marathon_description', 'skip_diag_error', 'cors_proxy_description', 'spoiler_hidden', 'rating_colors'].forEach(function (key) {
    ['ru', 'en', 'uk'].forEach(function (lang) {
        assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + ' ' + key);
    });
});

// Recaps and statistics.
assert.strictEqual(context.LampaYaniAniSkip.parse(JSON.stringify({results: [{interval: {startTime: 0, endTime: 40}, skipType: 'recap'}]})).recap.end, 40);
assert.strictEqual(Object.keys(context.LampaYaniAniSkip.merge({op: {start: 1, end: 2}}, {recap: {start: 0, end: 1}})).join(','), 'op,recap');
assert.match(watcher, /recap: extras/);
assert.match(watcher, /var extras = mode !== 'off' && skipExtrasEnabled\(\);/);
assert.match(watcher, /if \(marathonEnabled\(\)\) return true;\s*if \(!Lampa\.Storage/, 'marathon always skips recaps');
assert.match(watcher, /type === 'ed' \? 'yani_skip_ed_delay' : 'yani_skip_op_delay'/);
assert.match(watcher, /recordSkip\(segment\.type, segment\.interval\.end - from\);/);
assert.match(settings, /name: 'yani_skip_extras', type: 'trigger', default: true/);
assert.match(settings, /var items = skipStatsItems\(\);/, 'statistics open the diagnostics screen');
assert.match(settings, /Lampa\.Storage\.set\('yani_skip_stats', \{\}\);/);
['skip_extras', 'skip_recap_in', 'skip_recap_skipped', 'skip_stats_saved', 'skip_stats_reset'].forEach(function (key) {
    ['ru', 'en', 'uk'].forEach(function (lang) {
        assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + ' ' + key);
    });
});
assert.match(settings, /describeSkipIntervals\(Object\.assign\(\{\}, report\.chosen, report\.local\)\)/,
    'the summary shows what the player uses: YummyAnime marks first');
