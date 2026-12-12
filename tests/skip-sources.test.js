const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// TheIntroDB / IntroDB marks, their trust, the CORS proxy and diagnostics.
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

// TheIntroDB: null start = from the beginning, null end = to the end.
const theIntro = sources.parseTheIntroDb({
    group_duration_ms: 1440000,
    intro: [{start_ms: null, end_ms: 89789, confidence: 0.99, submission_count: 23}],
    credits: [{start_ms: 1339044, end_ms: 1432948, confidence: 0.56, submission_count: 21}],
    preview: [{start_ms: 1430105, end_ms: null, confidence: 0.99, submission_count: 3}]
}, 1440);
assert.strictEqual(theIntro.op.start, 0);
assert.ok(Math.abs(theIntro.op.end - 89.789) < 0.001);
assert.strictEqual(theIntro.op.votes, 23);
assert.ok(Math.abs(theIntro.ed.start - 1339.044) < 0.001);
assert.strictEqual(theIntro.ed.confidence, 0.56);
// Another cut of the episode: its marks would land in the wrong place.
assert.strictEqual(sources.parseTheIntroDb({group_duration_ms: 1440000, intro: [{start_ms: 0, end_ms: 90000}]}, 1300).mismatch, true);
assert.deepStrictEqual(Object.keys(sources.parseTheIntroDb({error: 'x', code: 'episode_not_found'}, 1440)), []);

// IntroDB: one object per segment, outro = credits.
const introDb = sources.parseIntroDb({
    intro: {start_sec: 6.576, end_sec: 96.576, confidence: 1, submission_count: 2},
    recap: null,
    outro: {start_ms: 1460063, end_ms: 1550063, confidence: 1, submission_count: 2}
}, 1560);
assert.ok(Math.abs(introDb.op.start - 6.576) < 0.001);
assert.ok(Math.abs(introDb.ed.end - 1550.063) < 0.001);
assert.deepStrictEqual(Object.keys(sources.parseIntroDb({intro: null, outro: null}, 1560)), []);

// URLs: TVDB season first (TMDB runs a second cour on in season 1), then TMDB.
const frieren2 = {media: 'TV', imdb: 'tt22248376', tmdb: 209867, tmdbSeason: 1, tvdb: 424536, tvdbSeason: 2};
assert.strictEqual(sources.theIntroDbUrl(frieren2, 1, 1440),
    'https://api.theintrodb.org/v4/media?tvdb_id=424536&season=2&episode=1&details=true&duration_ms=1440000');
assert.strictEqual(sources.theIntroDbUrl({media: 'TV', tmdb: 95479, tmdbSeason: 1, tvdb: 0, tvdbSeason: null}, 3, 0),
    'https://api.theintrodb.org/v4/media?tmdb_id=95479&season=1&episode=3&details=true');
assert.strictEqual(sources.theIntroDbUrl({media: 'TV', tmdb: 37854, tmdbSeason: null, tvdb: 81797, tvdbSeason: null}, 1000, 1400), '',
    'without a season the episode cannot be placed');
assert.strictEqual(sources.theIntroDbUrl({media: 'MOVIE', tmdb: 12345}, 1, 0), 'https://api.theintrodb.org/v4/media?tmdb_id=12345&details=true');
assert.strictEqual(sources.introDbUrl(frieren2, 1), 'https://api.introdb.app/segments?imdb_id=tt22248376&season=2&episode=1');
assert.strictEqual(sources.introDbUrl({media: 'Movie', imdb: 'tt0000001'}, 1), 'https://api.introdb.app/segments?imdb_id=tt0000001&is_movie=true');
assert.strictEqual(sources.introDbUrl({media: 'TV', imdb: ''}, 1), '');
// IntroHater: only a plausible, undisputed timing, and only as a button.
assert.strictEqual(sources.introHaterUrl(frieren2, 3), 'https://introhater.com/api/segments/tt22248376:2:3');
assert.strictEqual(sources.introHaterUrl({media: 'Movie', imdb: 'tt0000001', tvdbSeason: 1}, 1), '');
const hater = (items) => sources.parseIntroHater(items, 1440);
const mark = (start, end, extra) => Object.assign({start: start, end: end, label: 'Intro', votes: 1, source: 'user'}, extra || {});
assert.strictEqual(JSON.stringify(hater([mark(113, 203)]).op), JSON.stringify({start: 113, end: 203, votes: 1, confidence: 0, buttonOnly: true}));
[[mark(0, 90)], [mark(1, 253)], [mark(1052, 1142)], [mark(100, 193), mark(206, 300)], [mark(67, 157, {source: 'aniskip'})], [mark(67, 157, {reportCount: 1})], []].forEach(function (items) {
    assert.strictEqual(hater(items).op, undefined, JSON.stringify(items));
});
const copied = sources.combine([{source: 'aniskip', intervals: {op: {start: 113, end: 203}}}, {source: 'introhater', intervals: {op: {start: 113, end: 203, buttonOnly: true}}}]).op;
assert.strictEqual(copied.source + copied.confirmed, 'aniskipfalse', 'IntroHater does not confirm other marks');

// Confirmation: two sources within ten seconds, or enough votes.
const joined = sources.combine([
    {source: 'aniskip', intervals: {op: {start: 0, end: 90}, ed: {start: 1300, end: 1390}}},
    {source: 'theintrodb', intervals: {op: {start: 2, end: 88, votes: 23, confidence: 0.99}, ed: {start: 1340, end: 1430, votes: 21, confidence: 0.56}}},
    {source: 'introdb', intervals: {}}
]);
assert.strictEqual(joined.op.source, 'aniskip');
assert.strictEqual(joined.op.confirmed, true);
assert.strictEqual(joined.op.confirmedBy.join(','), 'theintrodb');
assert.strictEqual(joined.ed.source, 'aniskip');
assert.strictEqual(joined.ed.confirmed, false, 'a lone AniSkip ending is not confirmed');
const voted = sources.combine([
    {source: 'aniskip', intervals: {}},
    {source: 'theintrodb', intervals: {op: {start: 0, end: 90, votes: 3, confidence: 0.85}, ed: {start: 1300, end: 1390, votes: 2, confidence: 0.95}}}
]);
assert.strictEqual(voted.op.confirmed, true, 'three votes with high confidence are enough');
assert.strictEqual(voted.ed.confirmed, false, 'two votes are not');

// IntroDB does not answer browsers: without Android or a proxy it is not asked.
assert.strictEqual(sources.transport(true), 'browser');
assert.strictEqual(sources.transport(false), '');
proxy.set('https://p.example/');
assert.strictEqual(sources.transport(false), 'proxy');
proxy.set('');

// The whole lookup with its report.
answers = {
    'arm.haglund.dev': {myanimelist: 59978, media: 'TV', imdb: 'tt22248376', themoviedb: 209867, 'themoviedb-season': 1, thetvdb: 424536, 'thetvdb-season': 2},
    'api.aniskip.com': {found: true, results: [{interval: {startTime: 116, endTime: 206}, skipType: 'op'}]},
    'api.theintrodb.org': {group_duration_ms: 1440000, intro: [{start_ms: 116583, end_ms: 207041, confidence: 0.85, submission_count: 24}], credits: [{start_ms: 1338819, end_ms: 1434096, confidence: 0.57, submission_count: 21}]}
};
const report = sources.beginReport({title: 'Frieren 2', episode: 1, length: 1440}, {});
sources.community(59978, 1, 1440, report).then(function (chosen) {
    assert.strictEqual(chosen.op.source, 'aniskip');
    assert.strictEqual(chosen.op.confirmed, true, 'AniSkip and TheIntroDB agree on the opening');
    assert.strictEqual(chosen.ed.source, 'theintrodb', 'TheIntroDB fills the ending AniSkip lacks');
    assert.strictEqual(chosen.ed.confirmed, false);
    const rows = {};
    report.sources.forEach(function (row) { rows[row.id] = row; });
    assert.strictEqual(rows.aniskip.status, 'ok');
    assert.strictEqual(rows.theintrodb.status, 'ok');
    assert.strictEqual(rows.introdb.status, 'blocked', 'IntroDB is reported as blocked in a browser');
    assert.ok(requests.some(function (url) { return url.indexOf('tvdb_id=424536&season=2&episode=1') >= 0; }));
    assert.ok(!requests.some(function (url) { return url.indexOf('api.introdb.app') >= 0; }), 'a blocked source is not requested');
    assert.strictEqual(sources.lastReport(), report);
    // A failing ARM lookup leaves AniSkip working.
    answers = {'api.aniskip.com': {found: true, results: [{interval: {startTime: 0, endTime: 90}, skipType: 'op'}]}};
    return sources.community(1, 2, 1400, sources.beginReport({}, {}));
}).then(function (chosen) {
    assert.strictEqual(chosen.op.source, 'aniskip');
    const rows = sources.lastReport().sources;
    assert.strictEqual(rows[1].status, 'no_id');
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
['skip_opening_in', 'marathon_description', 'skip_diag_blocked', 'cors_proxy_description', 'spoiler_hidden', 'rating_colors'].forEach(function (key) {
    ['ru', 'en', 'uk'].forEach(function (lang) {
        assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + ' ' + key);
    });
});

// 0.61.1: recaps and next-episode previews, statistics.
const extras = sources.parseTheIntroDb({
    group_duration_ms: 1435000,
    recap: [{start_ms: 0, end_ms: 41000, confidence: 0.9, submission_count: 1}],
    preview: [{start_ms: 1425022, end_ms: null, confidence: 0.99, submission_count: 3}]
}, 1435);
assert.strictEqual(extras.recap.end, 41);
assert.strictEqual(extras.preview.end, 1435, 'a preview without an end runs to the end of the file');
assert.strictEqual(sources.parseIntroDb({recap: {start_sec: 0.5, end_sec: 41.6}}, 1435).recap.start, 0.5);
assert.strictEqual(sources.combine([{source: 'theintrodb', intervals: {preview: {start: 1425, end: 1435, votes: 3, confidence: 0.99}}}]).preview.confirmed, true);
assert.strictEqual(context.LampaYaniAniSkip.parse(JSON.stringify({results: [{interval: {startTime: 0, endTime: 40}, skipType: 'recap'}]})).recap.end, 40);
assert.strictEqual(Object.keys(context.LampaYaniAniSkip.merge({op: {start: 1, end: 2}}, {recap: {start: 0, end: 1}, preview: {start: 3, end: 4}})).join(','), 'op,recap,preview');
assert.match(watcher, /recap: extras,\s*preview: extras/);
assert.match(watcher, /var extras = mode !== 'off' && skipExtrasEnabled\(\);/);
assert.match(watcher, /if \(marathonEnabled\(\)\) return true;\s*if \(!Lampa\.Storage/, 'marathon always skips recaps and previews');
assert.match(watcher, /type === 'ed' \|\| type === 'preview' \? 'yani_skip_ed_delay' : 'yani_skip_op_delay'/);
assert.match(watcher, /recordSkip\(segment\.type, segment\.interval\.end - from\);/);
assert.match(settings, /name: 'yani_skip_extras', type: 'trigger', default: true/);
assert.match(settings, /var items = skipStatsItems\(\);/, 'statistics open the diagnostics screen');
assert.match(settings, /Lampa\.Storage\.set\('yani_skip_stats', \{\}\);/);
assert.match(fs.readFileSync('style.css', 'utf8'), /\.yani-skip-mark--preview \{/);
['skip_extras', 'skip_recap_in', 'skip_preview_skipped', 'skip_stats_saved', 'skip_stats_reset'].forEach(function (key) {
    ['ru', 'en', 'uk'].forEach(function (lang) {
        assert.ok(i18n.indexOf('messages.' + lang + '.' + key + ' = ') >= 0, lang + ' ' + key);
    });
});
assert.match(settings, /describeSkipIntervals\(Object\.assign\(\{\}, report\.chosen, report\.local\)\)/,
    'the summary shows what the player uses: YummyAnime marks first');
