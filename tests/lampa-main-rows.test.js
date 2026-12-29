const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.62.7: YummyAnime rows on Lampa's own main screen.

const ui = fs.readFileSync('src/ui.js', 'utf8');
assert.ok(ui.indexOf('mainRows.register();') < ui.indexOf('if (window.appready) addInterface();'), 'rows are known before the main screen is built');

const rows = [];
const timers = [];
const window = {Lampa: {ContentRows: {add: (row) => rows.push(row)}}};
window.window = window;
const context = {window, Lampa: window.Lampa, Promise, console: {warn: () => {}}, setTimeout: (fn) => timers.push(fn), clearTimeout: () => {}, $: (node) => ({attr: () => {}, closest: () => null, node})};
vm.runInNewContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
context.LampaYaniUiUtils = context.window.LampaYaniUiUtils;
vm.runInNewContext(fs.readFileSync('src/home/lampa-main-rows.js', 'utf8'), context);

const opened = [];
const card = {yani_id: 5, title: 'A'};
const deps = {
    t: (key) => key,
    openCard: (value) => opened.push(value),
    showActions: () => {},
    loadContinue: () => Promise.resolve([card, {title: 'no id'}]),
    loadNewEpisodes: () => Promise.reject(new Error('offline')),
    openContinue: () => opened.push('more')
};
assert.strictEqual(window.LampaYaniMainRows.create(deps).register(), true);
assert.strictEqual(rows.map((row) => row.name).join(), 'yani_continue,yani_new_episodes', 'a row without a loader is left out');
assert.ok(rows.every((row) => row.title && row.screen.join() === 'main,category'));
assert.strictEqual(rows[0].call({url: 'movie'}, 'category'), undefined, 'film and series categories get no rows');
assert.strictEqual(typeof rows[0].call({url: 'anime'}, 'category'), 'function', 'the Anime category does');

// Today's releases from the schedule, in order of time.
const now = new Date(2026, 11, 4, 12, 0).getTime();
const at = (hour) => Math.floor(new Date(2026, 11, 4, hour, 0).getTime() / 1000);
const today = window.LampaYaniMainRows.scheduleToday({response: [
    {anime_id: 1, episodes: {aired: 3, next_date: at(20)}},
    {anime_id: 2, episodes: {aired: 0, next_date: at(9)}},
    {anime_id: 3, episodes: {aired: 5, next_date: at(9) + 86400}}
]}, (item) => ({yani_id: item.anime_id}), now);
assert.strictEqual(today.map((card) => card.yani_id + ':' + card.yani_release_episode).join(), '2:1,1:4');

const ask = (row) => new Promise((resolve) => row.call({}, 'main')(resolve));
(async () => {
    const line = await ask(rows[0]);
    assert.strictEqual(line.results.length, 1, 'cards without a YummyAnime id are dropped');
    line.results[0].params.emit.onlyEnter();
    line.params.emit.onlyMore();
    assert.ok(opened[0] === card && !card.params, 'the title page gets the card without Lampa params');
    assert.strictEqual(opened[1], 'more');
    assert.strictEqual((await ask(rows[1])).results.length, 0, 'a failed source leaves the row out');

    // A source that never answers must not hold the main screen.
    deps.loadContinue = () => new Promise(() => {});
    rows.length = 0;
    window.LampaYaniMainRows.create(deps).register();
    const stuck = ask(rows[0]);
    timers[timers.length - 1]();
    assert.strictEqual((await stuck).results.length, 0);

    delete window.Lampa.ContentRows;
    assert.strictEqual(window.LampaYaniMainRows.create(deps).register(), false, 'old Lampa builds have no rows');
    console.log('Lampa main rows tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
