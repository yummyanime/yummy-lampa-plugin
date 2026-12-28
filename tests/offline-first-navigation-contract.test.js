const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const apiSource = fs.readFileSync('src/core/api.js', 'utf8');
const navigation = fs.readFileSync('src/ui/ui-navigation.js', 'utf8');
const ui = fs.readFileSync('src/ui.js', 'utf8');
const genresScreen = fs.readFileSync('src/screens/ui-genres.js', 'utf8');
const catalogScreen = fs.readFileSync('src/screens/ui-catalog.js', 'utf8');
const collections = fs.readFileSync('src/screens/ui-collections.js', 'utf8');
const schedule = fs.readFileSync('src/screens/ui-schedule.js', 'utf8');

assert.match(apiSource, /function readCache\(key\)/);
assert.match(apiSource, /options\.cacheFirst && !options\.forceRefresh/);
assert.match(apiSource, /function refreshCacheInBackground\(path, options, cached, language\)/);
assert.match(apiSource, /emitCacheUpdate\(path, payload, language\)/);
assert.match(apiSource, /genres: function \(control\)[\s\S]{0,350}cacheFirst: true/);
assert.match(apiSource, /schedule: function \(control\)[\s\S]{0,550}cacheFirst: true/);
assert.match(apiSource, /collectionCatalog: function[\s\S]{0,450}cacheFirst: true/);
assert.match(apiSource, /collectionDetail: function[\s\S]{0,500}cacheFirst: true/);
assert.match(catalogScreen, /LampaYaniApi\.catalog\(baseParams, \{[\s\S]{0,220}cacheFirst: true[\s\S]{0,220}backgroundRefresh: true/);
assert.match(schedule, /schedule\(\{forceRefresh: forceRefresh === true\}\)/);
assert.match(schedule, /document\.addEventListener\('yani:cache-updated', cacheUpdateHandler\)/);
assert.match(schedule, /focusScope\.restore\(fallback, true\)/);
assert.match(navigation, /SCOPED_ROOT = '\[data-yani-navigation-scope\]'/);
assert.match(navigation, /root\(\)\.attr\('data-yani-navigation-scope', id\)/);
assert.match(navigation, /var cardKeys = \['yani_id', 'yani_collection_id', 'yani_genre_id', 'id'\]/);
assert.match(navigation, /document\.querySelector\(SCOPED_ROOT \+ ' \.selector\.focus'\)/);
assert.match(genresScreen, /id: 'genres:'[\s\S]{0,7000}focusScope\.bind/);
assert.match(genresScreen, /detail\.path !== '\/anime\/genres'/);
assert.match(collections, /id: 'collections:'[\s\S]{0,6500}focusScope\.bind/);
assert.match(collections, /id: 'collection:'[\s\S]{0,2600}focusScope\.bind/);
assert.match(collections, /function patchVisibleCollections\(self, items\)/);

const lampa = require('./lampa-storage')();
let fetchCalls = 0;
// Noon, so that the day does not change while the test runs.
let clock = new Date(2026, 11, 28, 12, 0, 0).getTime();
class Clock extends Date {
    constructor(...args) { if (args.length) super(...args); else super(clock); }
    static now() { return clock; }
}
const cacheEvents = [];
const window = {
    LampaYaniConfig: {
        apiBase: 'https://api.example.invalid',
        applicationToken: function () { return 'public'; },
        cacheTtl: 300000,
        cacheEntries: 20,
        requestTimeout: 1000,
        requestRetries: 0,
        isFresh: function (savedAt, ttl) {
            const age = clock - Number(savedAt);
            return Number(savedAt) > 0 && age >= 0 && age < ttl;
        }
    },
    LampaYaniI18n: {getLanguage: function () { return 'ru'; }},
    LampaYaniAuth: {token: function () { return ''; }},
    Lampa: {
        Storage: lampa.Storage
    },
    localStorage: lampa.localStorage
};
const context = {
    window: window,
    Lampa: window.Lampa,
    LampaYaniConfig: window.LampaYaniConfig,
    LampaYaniAuth: window.LampaYaniAuth,
    LampaYaniI18n: window.LampaYaniI18n,
    URLSearchParams: URLSearchParams,
    AbortController: AbortController,
    Date: Clock,
    Promise: Promise,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    console: console,
    document: {
        dispatchEvent: function (event) { cacheEvents.push(event); },
        createEvent: function () {
            return {initCustomEvent: function (type, bubbles, cancelable, detail) { this.type = type; this.detail = detail; }};
        }
    },
    CustomEvent: function (type, options) { this.type = type; this.detail = options.detail; },
    fetch: function () {
        fetchCalls++;
        return Promise.resolve({ok: true, status: 200, json: function () { return Promise.resolve({response: ['network']}); }});
    }
};

vm.createContext(context);
vm.runInContext(fs.readFileSync('src/core/storage.js', 'utf8'), context);
context.LampaYaniStorage = window.LampaYaniStorage;
vm.runInContext(apiSource, context);
const api = window.LampaYaniApi;

function cache(path, data, age) {
    lampa.Storage.set('lampa_yummyanime_cache_v2_guest_ru_' + path, JSON.stringify({time: clock - (age || 0), data: data}));
}

(async function () {
    cache('/anime/genres', {response: [{id: 1, title: 'Cached genre'}]});
    const genres = await api.genres({backgroundRefresh: false});
    assert.strictEqual(genres.response[0].title, 'Cached genre');
    assert.strictEqual(fetchCalls, 0, 'fresh genres must be returned without a network request');

    cache('/anime/schedule', {response: [{anime_id: 7}]});
    const schedulePayload = await api.schedule({backgroundRefresh: false});
    assert.strictEqual(schedulePayload.response[0].anime_id, 7);
    assert.strictEqual(fetchCalls, 0, 'fresh schedule must be returned without a network request');

    await api.schedule({forceRefresh: true});
    assert.strictEqual(fetchCalls, 1, 'manual refresh must bypass cache-first');

    cache('/anime/genres', {response: [{id: 1, title: 'Old genre'}]});
    const staleWhileRevalidate = await api.genres();
    assert.strictEqual(staleWhileRevalidate.response[0].title, 'Old genre');
    await new Promise(function (resolve) { setTimeout(resolve, 10); });
    assert.strictEqual(fetchCalls, 2, 'fresh cache must start one silent background refresh');
    assert.strictEqual(cacheEvents.length, 1, 'changed background payload must emit one cache update');
    assert.strictEqual(cacheEvents[0].detail.path, '/anime/genres');

    // The schedule is large: a copy younger than half an hour is final, an
    // older one is shown at once and renewed behind the scenes.
    const settle = () => new Promise(function (resolve) { setTimeout(resolve, 10); });
    fetchCalls = 0;
    cache('/anime/schedule', {response: [{anime_id: 8}]}, 29 * 60 * 1000);
    assert.strictEqual((await api.schedule()).response[0].anime_id, 8);
    await settle();
    assert.strictEqual(fetchCalls, 0, 'a recent schedule is not downloaded again');
    cache('/anime/schedule', {response: [{anime_id: 9}]}, 31 * 60 * 1000);
    assert.strictEqual((await api.schedule()).response[0].anime_id, 9);
    await settle();
    assert.strictEqual(fetchCalls, 1, 'after half an hour it is renewed in the background');
    // A copy from before midnight is not used, even two minutes later.
    clock = new Date(2026, 11, 29, 0, 1, 0).getTime();
    cache('/anime/schedule', {response: [{anime_id: 10}]}, 2 * 60 * 1000);
    assert.strictEqual((await api.schedule()).response[0], 'network', 'a new day asks for a new schedule');
    assert.strictEqual(fetchCalls, 2);

    const utils = {window: {}, console: console};
    vm.runInNewContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), utils);
    const zone = (offset) => utils.window.LampaYaniUiUtils.utcOffsetLabel({getTimezoneOffset: () => offset});
    assert.strictEqual([zone(-780), zone(-330), zone(0), zone(300), zone(210)].join(), 'UTC+13,UTC+5:30,UTC,UTC−5,UTC−3:30');

    // The schedule names the zone by its code, by the offset without one.
    const code = (zoneName, date) => require('child_process').execFileSync(process.execPath, ['-e',
        "global.window = global; eval(require('fs').readFileSync('src/ui/ui-utils.js', 'utf8')); console.log(LampaYaniUiUtils.timeZoneCode(new Date('" + date + "')))"
    ], {env: Object.assign({}, process.env, {TZ: zoneName})}).toString().trim();
    assert.strictEqual(code('Europe/Moscow', '2026-12-28'), 'MSK');
    assert.strictEqual(code('Pacific/Auckland', '2026-12-28'), 'NZDT');
    assert.strictEqual(code('Pacific/Auckland', '2026-07-01'), 'NZST');
    assert.strictEqual(code('Asia/Tbilisi', '2026-12-28'), 'UTC+4');

    assert.match(fs.readFileSync('src/home/ui-home.js', 'utf8'), /LampaYaniApi\.schedule\(\{signal: requestControl\.signal\}\)/,
        'returning home must not force the schedule');

    console.log('offline-first and navigation contract checks passed');
})().catch(function (error) {
    console.error(error);
    process.exitCode = 1;
});
