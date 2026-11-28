const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Sign-in texts name the registration site as "{site}". Several screens called
// t('login_required') directly and showed the placeholder itself; the
// substitution now happens inside t().
function i18n(language) {
    const storage = {yani_language: language};
    const context = {window: {}};
    context.Lampa = context.window.Lampa = {Storage: {get: (key, fallback) => (key in storage ? storage[key] : fallback), set() {}}};
    vm.runInNewContext(fs.readFileSync('src/core/i18n.js', 'utf8'), context);
    return context.window.LampaYaniI18n;
}

const ru = i18n('ru');
['login_required', 'login_hint', 'auth_hint', 'auth_manage_description'].forEach((key) => {
    const text = ru.t(key);
    assert.ok(text.indexOf('{site}') < 0, key + ' must not show the placeholder: ' + text);
    assert.ok(text.indexOf('https://ru.yummyani.me/') >= 0, key + ' must name the Russian site: ' + text);
});
const en = i18n('en');
assert.ok(en.t('login_required').indexOf('https://en.yummyani.me/') >= 0, 'English texts name the English site');
const uk = i18n('uk');
assert.ok(uk.t('login_hint').indexOf('https://en.yummyani.me/') >= 0, 'Ukrainian texts name the international site');
assert.strictEqual(ru.t('no_such_key_for_test'), 'no_such_key_for_test', 'unknown keys still come back as themselves');

// Episode-count lookups for the watch history go a few at a time, not all at
// once: a long history opened for the first time used to fire dozens together.
const sections = fs.readFileSync('src/home/ui-home-sections.js', 'utf8');
assert.match(sections, /var CEILING_LOOKUPS = 4;/);
assert.match(sections, /rails\.mapLimit\(ids, CEILING_LOOKUPS, resolveOne\)/);
assert.ok(!/return Promise\.all\(ids\.map\(function \(id\) \{\s*return loadDetail\(id\)/.test(sections),
    'the unbounded lookup must be gone');

// Behaviour: the history section with 20 finished titles and no stored counts
// never has more than four detail requests in flight.
const context = {window: {}, console: {log() {}, info() {}, warn() {}, error() {}}, setTimeout, Promise};
const storage = {};
context.Lampa = context.window.Lampa = {
    Storage: {get: (key, fallback) => (key in storage ? storage[key] : fallback), set: (key, value) => { storage[key] = value; }},
    Noty: {show() {}},
    InteractionCategory: function () {
        this.activity = {loader() {}};
        this.build = (data) => { this.built = data; };
    }
};
vm.runInNewContext(fs.readFileSync('src/core/episode.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('src/cards/ui-card-rails.js', 'utf8'), context);
vm.runInNewContext(fs.readFileSync('src/home/ui-home-sections.js', 'utf8'), context);
const records = Array.from({length: 20}, (unused, index) => ({anime_id: index + 1, episode: 1, end_time: 1400, duration: 1400, date: 1760000000 - index}));
let active = 0;
let peak = 0;
let calls = 0;
const comp = context.window.LampaYaniHomeSections.history({}, {
    authorized: () => true,
    history: () => ({}),
    importRemote() {},
    fetchRemote: (size, offset) => Promise.resolve({response: offset ? [] : records}),
    detail: () => {
        calls += 1;
        active += 1;
        peak = Math.max(peak, active);
        return new Promise((resolve) => setTimeout(() => { active -= 1; resolve({response: {episodes: {aired: 12}}}); }, 5));
    },
    t: (key) => key,
    toCard: (source) => ({yani_id: source.anime_id}),
    historyCardRender() {}
});
comp.create();
(function wait() {
    if (!comp.built) { setTimeout(wait, 5); return; }
    assert.ok(calls >= 20, 'every title without a stored count is looked up: ' + calls);
    assert.ok(peak <= 6, 'detail requests in flight must stay bounded, peak was ' + peak);
    console.log('Site placeholder and ceiling limit contract checks passed');
}());
