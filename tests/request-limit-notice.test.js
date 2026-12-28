const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// HTTP 429 is explained on the extension's screens, once in a while.
const lampa = require('./lampa-storage')();
const notices = [];
const state = {status: 429, component: 'yani_catalog', now: 1800000000000};
class Clock extends Date { static now() { return state.now; } }
const context = {
    fetch: () => Promise.resolve({ok: state.status === 200, status: state.status, json: () => Promise.resolve({response: []})}),
    setTimeout: (task, delay) => setTimeout(task, delay === 500 ? 0 : delay),
    clearTimeout, console, URLSearchParams, AbortController, Date: Clock,
    localStorage: lampa.localStorage,
    Lampa: {Storage: lampa.Storage, Noty: {show: (text) => notices.push(text)}, Activity: {active: () => ({component: state.component})}},
    LampaYaniConfig: {apiBase: 'https://api.example.test', requestTimeout: 100, requestRetries: 0, applicationToken: () => 'app', isFresh: () => false},
    LampaYaniAuth: {token: () => ''},
    LampaYaniI18n: {getLanguage: () => 'ru', t: (key) => key}
};
context.window = context;
vm.createContext(context);
['src/core/storage.js', 'src/core/api.js'].forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context));

const ask = async () => {
    await context.LampaYaniApi.catalog({limit: 1}, {cache: false}).catch((error) => assert.strictEqual(error.status, state.status));
    await new Promise((resolve) => setTimeout(resolve, 5));
    return notices.length;
};

(async () => {
    state.component = 'main';
    assert.strictEqual(await ask(), 0, 'Lampa\'s own screens are left alone');
    state.component = 'yani_catalog';
    state.status = 500;
    assert.strictEqual(await ask(), 0, 'another failure is not a limit');
    state.status = 429;
    assert.strictEqual(await ask(), 1);
    assert.strictEqual(notices[0], 'api_limit_reached');
    assert.strictEqual(await ask(), 1, 'not with every request');
    state.now += 11 * 60 * 1000;
    assert.strictEqual(await ask(), 2);
    const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
    ['ru', 'en', 'uk'].forEach((language) => assert.ok(i18n.includes('messages.' + language + '.api_limit_reached')));
    console.log('request limit notice tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
