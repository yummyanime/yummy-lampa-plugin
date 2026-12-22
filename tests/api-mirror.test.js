const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const createLampaStorage = require('./lampa-storage');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
const MAIN = 'https://api.yani.tv';
const MIRROR = 'https://old.yummy-ani.me/api';
const MIRROR2 = 'https://old.yummyani.me/api';

function start(lampa, options) {
    options = options || {};
    const state = {main: 'ok', mirror: 'ok', mirror2: 'ok', calls: [], notices: [], now: options.now || 1800000000000, login: options.login || '', refreshes: 0, waiting: []};
    const timers = [];
    class FakeDate extends Date { static now() { return state.now; } }
    const answer = (base, url) => {
        const mode = state[base];
        if (mode === 'down') return Promise.reject(new TypeError('Failed to fetch'));
        if (mode === 'silent') return new Promise((resolve, reject) => state.waiting.push({resolve, reject}));
        if (mode === 'page') return Promise.resolve({ok: true, status: 200, headers: {get: () => 'text/html'}, json: () => Promise.reject(new SyntaxError('html'))});
        const status = typeof mode === 'number' ? mode : 200;
        return Promise.resolve({ok: status < 400, status, headers: {get: () => 'application/json'}, json: () => Promise.resolve(state.body ? state.body(base, url) : {from: base})});
    };
    const window = {
        Lampa: {Storage: lampa.Storage, Noty: {show: (text) => state.notices.push(text)}},
        localStorage: lampa.localStorage,
        LampaYaniI18n: {getLanguage: () => 'en', t: (key) => key},
        LampaYaniAuth: {
            token: () => state.login ? 'secret' : '',
            get: () => ({login: state.login}),
            refreshIfNeeded: () => { state.refreshes += 1; return Promise.resolve(); }
        },
        addEventListener: () => {}
    };
    const context = {
        window, Lampa: window.Lampa, LampaYaniAuth: window.LampaYaniAuth, LampaYaniI18n: window.LampaYaniI18n,
        URLSearchParams, AbortController, Promise, console, Date: FakeDate,
        setTimeout: (callback, delay) => { timers.push({callback, delay}); return timers.length; },
        clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].cleared = true; },
        fetch: (url, request) => {
            const base = url.startsWith(MIRROR) ? 'mirror' : url.startsWith(MIRROR2) ? 'mirror2' : 'main';
            const prefix = {mirror: MIRROR, mirror2: MIRROR2, main: MAIN}[base];
            state.calls.push({base, method: request.method || 'GET', path: url.replace(prefix, ''), headers: plain(request.headers || {})});
            return answer(base, url);
        }
    };
    vm.createContext(context);
    vm.runInContext(read('src/core/config.js'), context);
    context.LampaYaniConfig = window.LampaYaniConfig;
    context.LampaYaniConfig.requestRetries = 0;
    vm.runInContext(read('src/core/storage.js'), context);
    context.LampaYaniStorage = window.LampaYaniStorage;
    vm.runInContext(read('src/core/api-mirror.js'), context);
    context.LampaYaniApiMirror = window.LampaYaniApiMirror;
    vm.runInContext(read('src/core/api.js'), context);
    const fire = (delay) => timers.filter((timer) => timer.delay === delay && !timer.cleared).forEach((timer) => { timer.cleared = true; timer.callback(); });
    return {api: window.LampaYaniApi, state, fire, bases: () => state.calls.map((call) => call.base).join(',')};
}

(async function () {
    // While the main address answers, the mirror is left alone.
    let app = start(createLampaStorage());
    assert.strictEqual((await app.api.post(1)).from, 'main');
    assert.strictEqual(app.bases(), 'main');
    // An error status is an answer too: the mirror shares the same data.
    app.state.main = 404;
    await assert.rejects(app.api.post(2), (error) => error.status === 404);
    assert.strictEqual(app.bases(), 'main,main');

    // A refused connection goes to the mirror, with plain headers only.
    const lampa = createLampaStorage();
    app = start(lampa);
    app.state.main = 'down';
    assert.strictEqual((await app.api.post(1)).from, 'mirror');
    assert.strictEqual(app.bases(), 'main,mirror');
    assert.deepStrictEqual(app.state.calls[1].headers, {Accept: 'application/json', 'Accept-Language': 'en'});
    assert.strictEqual(app.api.mirrorActive(), true);
    assert.deepStrictEqual(app.state.notices, ['api_mirror_used']);
    // The next screen does not wait for the main address.
    await app.api.post(2);
    assert.strictEqual(app.bases(), 'main,mirror,mirror');
    // Only the viewer's own account and changes still go to the main one.
    await assert.rejects(app.api.profile());
    await assert.rejects(app.api.watchHistory(10, 0));
    assert.strictEqual(app.bases(), 'main,mirror,mirror,main,main');
    // A quiet check finds out that the main address is back.
    app.state.main = 'ok';
    app.state.now += 3 * 60 * 1000;
    await app.api.post(3);
    await tick();
    assert.strictEqual(app.api.mirrorActive(), false);
    assert.strictEqual((await app.api.post(4)).from, 'main');

    // A silent address: the mirror is asked after six seconds, and after a
    // blocked day much sooner and without a second notice.
    app = start(createLampaStorage());
    app.state.main = 'silent';
    let pending = app.api.post(1);
    await tick();
    assert.strictEqual(app.bases(), 'main');
    app.fire(6000);
    assert.strictEqual((await pending).from, 'mirror');
    assert.deepStrictEqual(app.state.notices, [], 'a slow answer alone is not a blocked address');
    app.state.waiting[0].reject(new TypeError('Failed to fetch'));
    await tick();
    assert.deepStrictEqual(app.state.notices, ['api_mirror_used']);
    lampa.restart();
    app = start(lampa, {now: 1800000000000 + 60 * 60 * 1000});
    app.state.main = 'silent';
    pending = app.api.post(9);
    await tick();
    app.fire(1500);
    assert.strictEqual((await pending).from, 'mirror');
    app.state.waiting[0].reject(new TypeError('Failed to fetch'));
    await tick();
    assert.deepStrictEqual(app.state.notices, []);

    // The first mirror down too: the second one answers, and is asked first
    // from then on.
    app = start(createLampaStorage());
    app.state.main = 'down';
    app.state.mirror = 'down';
    assert.strictEqual((await app.api.post(1)).from, 'mirror2');
    assert.strictEqual(app.bases(), 'main,mirror,mirror2');
    assert.deepStrictEqual(app.state.calls[2].headers, {Accept: 'application/json', 'Accept-Language': 'en'});
    assert.deepStrictEqual(app.state.notices, ['api_mirror_used']);
    await app.api.post(2);
    assert.strictEqual(app.bases(), 'main,mirror,mirror2,mirror2');

    // Every address down, or a filter's page instead of the mirrors: the usual error.
    for (const mode of ['down', 'page']) {
        app = start(createLampaStorage());
        app.state.main = 'down';
        app.state.mirror = mode;
        app.state.mirror2 = mode;
        await assert.rejects(app.api.post(1), /Failed to fetch/);
        assert.strictEqual(app.api.mirrorActive(), false);
    }

    // Signed in: the mirror's guest answer keeps the saved list mark and does
    // not replace the account's answer; a change waits and is sent later.
    const account = createLampaStorage();
    app = start(account, {login: 'viewer'});
    const user = {list: {list: {id: 3}, is_fav: true}, rate: 9};
    app.state.body = (base) => ({response: base === 'main' ? {anime_id: 7, title: 'old', user} : {anime_id: 7, title: 'new'}});
    await app.api.detail(7);
    const saved = () => account.keys().filter((key) => key.endsWith('/anime/7')).map((key) => account.text(key)).join();
    const before = saved();
    app.state.main = 'down';
    const detail = plain(await app.api.detail(7));
    assert.deepStrictEqual(detail, {response: {anime_id: 7, title: 'new', user}});
    assert.strictEqual(saved(), before);
    assert.ok(app.state.calls.filter((call) => call.base === 'mirror').every((call) => !call.headers.Authorization), 'the token must not reach the mirror');
    const refreshes = app.state.refreshes;
    await app.api.detail(7);
    assert.strictEqual(app.state.refreshes, refreshes, 'no token refresh while the main address is blocked');
    const queued = await app.api.rate(7, 8);
    assert.strictEqual(queued.queued, true);
    app.state.main = 'ok';
    app.state.now += 3 * 60 * 1000;
    await app.api.detail(7);
    await tick();
    await tick();
    assert.strictEqual(app.api.pendingMutations(), 0, 'waiting changes go out once the main address is back');
    assert.ok(app.state.calls.some((call) => call.base === 'main' && call.method === 'PUT' && call.path === '/anime/7/rate'));
    assert.ok(app.state.calls.every((call) => call.base === 'main' || call.method === 'GET'), 'nothing is written to the mirror');

    const i18n = read('src/core/i18n.js');
    ['ru', 'en', 'uk'].forEach((lang) => ['api_mirror_used', 'self_check_mirror', 'login_unreachable'].forEach((key) => {
        assert.ok(i18n.includes('messages.' + lang + '.' + key + ' = '), lang + ' ' + key);
    }));
    console.log('API mirror tests passed');
}()).catch((error) => {
    console.error(error);
    process.exit(1);
});
