const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// When neither the API nor its mirror answers, the viewer is told whether
// YummyAnime is down or only this network cannot reach it.
const NOW = 1800000000000;
const HOST = 'api.example.test';
const wait = () => new Promise((resolve) => setTimeout(resolve, 15));
const point = (failed, checks) => ({time: new Date(NOW - 3600000).toISOString(), failed, checks: checks === undefined ? 9 : checks});
const snapshot = (history, domain) => ({
    generated_at: new Date(NOW - 3000000).toISOString(),
    default_period: '3hour',
    periods: {'3hour': {domains: [{domain: domain || HOST, history}]}}
});

function start() {
    const lampa = require('./lampa-storage')();
    const state = {api: 'down', mirror: 'down', status: snapshot([point(0), point(0), point(0)]), notices: [], statusCalls: 0, now: NOW, component: 'yani_catalog'};
    class Clock extends Date {
        constructor(...args) { super(...(args.length ? args : [state.now])); }
        static now() { return state.now; }
    }
    const json = (body) => Promise.resolve({ok: true, status: 200, headers: {get: () => 'application/json'}, json: () => Promise.resolve(body)});
    const context = {
        fetch: (url) => {
            if (url.startsWith('https://status.test')) {
                state.statusCalls += 1;
                return state.status ? json(state.status) : Promise.reject(new TypeError('offline'));
            }
            const mode = url.startsWith('https://mirror.test') ? state.mirror : state.api;
            if (mode === 'down') return Promise.reject(new TypeError('Failed to fetch'));
            if (mode === 500) return Promise.resolve({ok: false, status: 500, headers: {get: () => 'application/json'}});
            return json({response: []});
        },
        setTimeout: (task, delay) => setTimeout(task, delay === 500 ? 0 : delay),
        clearTimeout, console, URLSearchParams, AbortController, Date: Clock,
        localStorage: lampa.localStorage,
        Lampa: {Storage: lampa.Storage, Noty: {show: (text) => state.notices.push(text)}, Activity: {active: () => ({component: state.component})}},
        LampaYaniConfig: {
            apiBase: 'https://' + HOST, apiMirrors: ['https://mirror.test/api'], statusSnapshotUrl: 'https://status.test/status.json',
            requestTimeout: 100, requestRetries: 0, applicationToken: () => 'app', isFresh: () => false
        },
        LampaYaniAuth: {token: () => ''},
        LampaYaniI18n: {getLanguage: () => 'ru', t: (key) => key + ' {time}'}
    };
    context.window = context;
    vm.createContext(context);
    ['storage', 'api-mirror', 'reachability', 'api'].forEach((name) => vm.runInContext(fs.readFileSync('src/core/' + name + '.js', 'utf8'), context));
    const ask = async (signal) => {
        await context.LampaYaniApi.catalog({limit: 1}, {cache: false, signal}).catch(() => {});
        const reason = context.LampaYaniApi.unreachableReason();
        await wait();
        return reason;
    };
    return {state, ask, api: context.LampaYaniApi, judge: context.LampaYaniReachability.judge};
}

(async () => {
    let app = start();
    const time = new Date(NOW - 3600000);
    const clock = String(time.getHours()).padStart(2, '0') + ':' + String(time.getMinutes()).padStart(2, '0');
    assert.strictEqual(await app.ask(), 'api_unreachable_network ' + clock);
    assert.deepStrictEqual(app.state.notices, ['api_unreachable_network ' + clock]);
    await app.ask();
    assert.strictEqual(app.state.statusCalls, 1, 'the copy is not read for every failed request');
    assert.strictEqual(app.state.notices.length, 1);
    app.state.now += 11 * 60 * 1000;
    await app.ask();
    assert.strictEqual(app.state.statusCalls, 2);

    app.state.api = 'ok';
    assert.strictEqual(await app.ask(), '', 'forgotten once the API answers');

    app = start();
    app.state.status = snapshot([point(0), point(9)]);
    assert.match(await app.ask(), /^api_unreachable_outage /);

    // Nothing is claimed without clear data.
    for (const status of [null, snapshot([point(0), point(2)]), snapshot([]), snapshot([point(0)], 'other.test'), snapshot([point(0, 0)])]) {
        app = start();
        app.state.status = status;
        assert.strictEqual(await app.ask(), '');
        assert.strictEqual(app.state.notices.length, 0);
    }
    app = start();
    app.state.status.generated_at = new Date(NOW - 7 * 3600000).toISOString();
    assert.strictEqual(await app.ask(), '', 'an old copy proves nothing');

    // A working mirror, a server error, a closed screen and a request that
    // never goes to the mirror are no reason to ask.
    app = start();
    app.state.mirror = 'ok';
    await app.ask();
    assert.strictEqual(app.state.statusCalls, 0);
    app = start();
    app.state.api = 500;
    await app.ask();
    assert.strictEqual(app.state.statusCalls, 0);
    app = start();
    const closed = new AbortController();
    closed.abort();
    await app.ask(closed.signal);
    assert.strictEqual(app.state.statusCalls, 0);
    app = start();
    await app.api.watchHistory().catch(() => {});
    await wait();
    assert.strictEqual(app.state.statusCalls, 0);

    // Lampa's own screens are left alone.
    app = start();
    app.state.component = 'main';
    await app.ask();
    assert.strictEqual(app.state.notices.length, 0);

    const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
    ['ru', 'en', 'uk'].forEach((language) => ['network', 'outage'].forEach((reason) => {
        assert.match(i18n, new RegExp('messages\\.' + language + '\\.api_unreachable_' + reason + " = '[^\\n]*\\{time\\}"));
    }));
    assert.match(fs.readFileSync('src/ui/ui-section-state.js', 'utf8'), /unreachableReason\(\)/);
    console.log('reachability tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
