const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const createLampaStorage = require('./lampa-storage');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));

function start(lampa, options) {
    options = options || {};
    const state = {login: options.login || '', mode: 'online', calls: [], body: () => ({response: ['network']})};
    const timers = [];
    const window = {
        Lampa: {Storage: lampa.Storage, Cache: options.cache},
        localStorage: lampa.localStorage,
        LampaYaniI18n: {getLanguage: () => 'ru'},
        LampaYaniAuth: {
            token: () => state.login ? 'token' : '',
            get: () => ({login: state.login}),
            refreshIfNeeded: () => Promise.resolve()
        },
        addEventListener: () => {}
    };
    const context = {
        window, Lampa: window.Lampa, LampaYaniAuth: window.LampaYaniAuth, LampaYaniI18n: window.LampaYaniI18n,
        URLSearchParams, AbortController, Promise, console,
        // Delays are collected, so the start-up clean-up runs on demand.
        setTimeout: (callback, delay) => { timers.push({callback, delay}); return timers.length; },
        clearTimeout: () => {},
        fetch: (url, request) => {
            state.calls.push((request.method || 'GET') + ' ' + url.replace(/^https?:\/\/[^/]+/, ''));
            if (state.mode === 'offline') return Promise.reject(new TypeError('offline'));
            return Promise.resolve({ok: true, status: 200, json: () => Promise.resolve(state.body(url))});
        }
    };
    vm.createContext(context);
    ['src/core/config.js', 'src/core/storage.js'].forEach((file) => vm.runInContext(read(file), context));
    context.LampaYaniConfig = window.LampaYaniConfig;
    context.LampaYaniConfig.requestRetries = 0;
    context.LampaYaniStorage = window.LampaYaniStorage;
    vm.runInContext(read('src/core/api.js'), context);
    return {api: window.LampaYaniApi, storage: window.LampaYaniStorage, config: window.LampaYaniConfig, state, timers};
}

(async function () {
    // Lampa hands saved JSON out already parsed, and as its own live object.
    let lampa = createLampaStorage({list: '[{"a":1}]', broken: '{oops'});
    let app = start(lampa);
    const copy = app.storage.read('list', []);
    assert.deepStrictEqual(plain(copy), [{a: 1}], 'a parsed value must be accepted');
    copy[0].a = 2;
    assert.deepStrictEqual(plain(app.storage.read('list', [])), [{a: 1}], 'a caller must not change the saved value');
    assert.strictEqual(app.storage.read('missing', null), null);
    assert.strictEqual(app.storage.read('broken', null), null, 'damaged text must give the fallback');

    // A saved answer is used without the network, also after a restart.
    lampa = createLampaStorage();
    app = start(lampa);
    await app.api.genres();
    assert.strictEqual(app.state.calls.length, 1);
    lampa.restart();
    app = start(lampa);
    app.state.mode = 'offline';
    assert.deepStrictEqual(plain(await app.api.genres({backgroundRefresh: false})), {response: ['network']});
    assert.strictEqual(app.state.calls.length, 0, 'a fresh saved answer needs no request');

    // Both limits delete the oldest answers for real, not only from the index.
    const cached = () => lampa.keys().filter((key) => key.startsWith('lampa_yummyanime_cache_v2_'));
    lampa = createLampaStorage();
    app = start(lampa);
    app.config.cacheEntries = 3;
    for (const id of [1, 2, 3, 4, 5]) await app.api.post(id);
    assert.deepStrictEqual(cached().map((key) => key.slice(-1)), ['3', '4', '5'], 'the entry limit must delete the oldest answers');
    app.config.cacheEntries = 100;
    app.config.cacheMaxSize = 1000;
    app.state.body = () => ({response: 'x'.repeat(400)});
    for (const id of [6, 7, 8]) await app.api.post(id);
    assert.deepStrictEqual(cached().map((key) => key.slice(-1)), ['7', '8'], 'the size limit must delete the oldest answers');
    app.state.body = () => ({response: 'x'.repeat(2000)});
    await app.api.post(9);
    assert.deepStrictEqual(cached().map((key) => key.slice(-1)), ['7', '8'], 'an oversized answer must not push the others out');

    // Leftovers of older versions go at start-up; everything else stays.
    const dropped = [];
    lampa = createLampaStorage({
        'lampa_yummyanime_cache_ru_/feed': '{"time":1,"data":1}',
        'lampa_yummyanime_cache_index': '["lampa_yummyanime_cache_ru_/feed"]',
        'lampa_yummyanime_videos_cache_v1_ru_1': '{}',
        yani_pending_mutations_v1: '[{"id":"old"}]',
        yani_playback_history: '{"1":{}}',
        favorite: '{}'
    });
    const realSet = lampa.Storage.set;
    lampa.Storage.set = function (key, value) { if (value === '') dropped.push(key); realSet(key, value); };
    app = start(lampa, {cache: {getData: () => Promise.resolve([{key: 'lampa_yummyanime_cache_ru_/moved', value: '{}'}, {key: 'online_view', value: '[]'}])}});
    await app.api.genres();
    assert.ok(app.timers.some((timer) => timer.callback === app.api.cleanStoredCache), 'the clean-up must be scheduled at start-up');
    await app.api.cleanStoredCache();
    assert.deepStrictEqual(lampa.keys().sort(), [
        'favorite',
        'lampa_yummyanime_cache_index_v2',
        'lampa_yummyanime_cache_v2_guest_ru_/anime/genres',
        'lampa_yummyanime_videos_cache_v1_ru_1',
        'yani_playback_history'
    ]);
    assert.ok(dropped.includes('lampa_yummyanime_cache_ru_/moved'), 'values Lampa moved to IndexedDB must go too');
    assert.ok(!dropped.includes('online_view'));

    // One viewer's answers and waiting changes never reach another one.
    lampa = createLampaStorage();
    app = start(lampa, {login: 'anna'});
    await app.api.feed();
    app.state.login = 'boris';
    app.state.mode = 'offline';
    await assert.rejects(app.api.feed(), /offline/, 'another account must not get the saved answer');
    app.state.login = 'anna';
    assert.strictEqual(app.api.fromCache(await app.api.feed()), true, 'the same account gets it back');
    assert.ok(!lampa.keys().some((key) => key.includes('anna')), 'the login must not be readable in the key');

    await app.api.addToList(1, 0);
    await app.api.addToList(2, 0);
    assert.strictEqual(app.api.pendingMutations(), 2, 'every waiting change must be kept');
    lampa.restart();
    app = start(lampa, {login: 'boris'});
    await app.api.flushMutations();
    assert.deepStrictEqual(app.state.calls, [], 'changes of another account must not be sent');
    assert.strictEqual(app.api.pendingMutations(), 0);

    // Waiting changes survive a restart and are sent in order.
    app = start(lampa, {login: 'anna'});
    app.state.mode = 'offline';
    await app.api.addToList(1, 0);
    await app.api.rate(2, 9);
    await app.api.syncVideoWatches([{video_id: 11}]);
    await app.api.syncVideoWatches([{video_id: 12}]);
    lampa.restart();
    app = start(lampa, {login: 'Anna '});
    assert.strictEqual(app.api.pendingMutations(), 4, 'two batches of different episodes must both wait');
    // A newer change that reached the server replaces the one still waiting.
    await app.api.addToList(1, 2);
    assert.strictEqual(app.api.pendingMutations(), 3);
    app.state.calls.length = 0;
    await app.api.flushMutations();
    assert.deepStrictEqual(app.state.calls, ['PUT /anime/2/rate', 'POST /video', 'POST /video']);

    // Changing a list makes saved answers with the viewer's marks out of date.
    await app.api.feed();
    await app.api.genres();
    await app.api.addToList(5, 1);
    assert.deepStrictEqual(cached().map((key) => key.split('_ru_')[1]), ['/anime/genres']);

    // A closed screen is told so instead of getting a saved answer.
    await app.api.feed();
    const controller = new AbortController();
    controller.abort();
    app.state.mode = 'offline';
    await assert.rejects(app.api.feed({signal: controller.signal}));

    assert.doesNotMatch(read('src/core/api.js') + read('src/cards/ui-standard-card.js'), /JSON\.parse\(Lampa\.Storage/);
    console.log('stored cache tests passed');
})().catch(function (error) {
    console.error(error);
    process.exitCode = 1;
});
