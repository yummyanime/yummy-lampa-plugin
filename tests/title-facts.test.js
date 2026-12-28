const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Tiles learn about titles with few requests: saved facts, one list for many
// titles, the schedule for episode counts, a title's own page only at last.
const HOUR = 3600000;
const source = ['src/core/config.js', 'src/core/storage.js', 'src/core/title-facts.js'].map((file) => fs.readFileSync(file, 'utf8'));

function setup(options) {
    options = options || {};
    const saved = options.saved || {};
    const calls = {list: [], detail: [], schedule: 0};
    const state = {now: 1800000000000, offline: false, language: 'ru', activeDetails: 0, peak: 0};
    const context = {
        console, setTimeout, clearTimeout,
        localStorage: {getItem: () => null, setItem() {}, removeItem() {}},
        Lampa: {Storage: {get: (key, fallback) => key in saved ? saved[key] : fallback, set: (key, value) => { saved[key] = value; }}}
    };
    context.window = context;
    vm.createContext(context);
    source.forEach((code) => vm.runInContext(code, context));
    const status = (id) => ({value: id >= 900 ? 1 : 0, alias: id >= 900 ? 'ongoing' : 'released', title: 'x'});
    const facts = context.LampaYaniTitleFacts.create({
        now: () => state.now,
        setTimeout: (task, delay) => setTimeout(task, delay >= 2000 ? 40 : 0),
        language: () => state.language,
        list: (ids) => {
            calls.list.push(ids.length);
            if (state.offline) return Promise.reject(new Error('offline'));
            return Promise.resolve({response: ids.filter((id) => id !== '666').map((id) => ({
                anime_id: Number(id), title: 'T' + id, description: 'long text', rating: {average: 8, kp_rating: 0}, anime_status: status(Number(id)), genres: [{id: 1, title: 'g', more: 'x'}]
            }))});
        },
        detail: (id) => {
            calls.detail.push(id);
            state.activeDetails += 1;
            state.peak = Math.max(state.peak, state.activeDetails);
            return new Promise((resolve, reject) => setTimeout(() => {
                state.activeDetails -= 1;
                if (state.offline) reject(new Error('offline'));
                else resolve({response: {anime_id: Number(id), title: 'T' + id, anime_status: status(Number(id)), episodes: {count: 12, aired: 12}}});
            }, 1));
        },
        schedule: () => {
            calls.schedule += 1;
            if (state.slow) return new Promise(() => {});
            return state.offline ? Promise.reject(new Error('offline')) : Promise.resolve({response: [{anime_id: 900, episodes: {count: 24, aired: 7, next_date: 5}}]});
        }
    });
    return {facts, calls, state, saved};
}
const range = (count, from) => Array.from({length: count}, (unused, index) => (from || 1) + index);
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

(async () => {
    // Sixty tiles without episode counts: two lists, nothing else.
    let run = setup();
    const items = await Promise.all(range(60).map((id) => run.facts.title(id)));
    assert.strictEqual(run.calls.list.join(), '50,10');
    assert.strictEqual(run.calls.detail.length + run.calls.schedule, 0);
    assert.strictEqual(items[0].title, 'T1');
    assert.strictEqual(items[0].description, undefined, 'descriptions are not kept');
    assert.strictEqual(items[0].rating.kp_rating, undefined, 'empty ratings are not kept');
    items[0].title = 'changed';
    assert.strictEqual((await run.facts.title(1)).title, 'T1', 'callers get copies');
    assert.strictEqual(run.calls.list.length, 2, 'known titles are not asked again');

    // The next start reads the saved facts; after a day they are refreshed.
    await settle();
    const again = setup({saved: run.saved});
    await again.facts.title(5);
    assert.strictEqual(again.calls.list.length, 0, 'facts survive a restart');
    again.state.language = 'en';
    await again.facts.title(5);
    assert.strictEqual(again.calls.list.length, 1, 'each language has its own facts');
    again.state.language = 'ru';
    again.state.now += 25 * HOUR;
    await again.facts.title(5);
    assert.strictEqual(again.calls.list.length, 2);

    // Episode counts: the schedule first, a page of its own only when missing.
    run = setup();
    const airing = await run.facts.title(900, {episodes: true});
    assert.strictEqual(airing.episodes.aired, 7);
    assert.strictEqual(airing.anime_status.alias, 'ongoing');
    assert.strictEqual(run.calls.detail.length, 0);
    run.facts.prepare(range(20), {episodes: true});
    await Promise.all(range(20).map((id) => run.facts.title(id, {episodes: true})));
    assert.strictEqual(run.calls.detail.length, 20, 'a prepared title is not read twice');
    assert.ok(run.state.peak <= 4, 'single requests stay bounded');
    assert.strictEqual(run.calls.schedule, 1);

    // A day later: finished titles keep their counts, the rest is one list.
    run.state.now += 25 * HOUR;
    const later = await Promise.all(range(20).map((id) => run.facts.title(id, {episodes: true})));
    assert.strictEqual(later[0].episodes.count, 12);
    assert.strictEqual(run.calls.detail.length, 20);
    // An airing title looks at the schedule again.
    await run.facts.title(900, {episodes: true});
    assert.strictEqual(run.calls.schedule, 2);
    // An airing title the schedule does not list is read at most every 6 hours.
    await run.facts.title(901, {episodes: true});
    run.state.now += 2 * HOUR;
    await run.facts.title(901, {episodes: true});
    assert.strictEqual(run.calls.detail.filter((id) => id === '901').length, 1);
    run.state.now += 5 * HOUR;
    await run.facts.title(901, {episodes: true});
    assert.strictEqual(run.calls.detail.filter((id) => id === '901').length, 2);

    // A schedule that does not answer in time does not hold the list up.
    run = setup();
    run.state.slow = true;
    assert.strictEqual((await run.facts.title(901, {episodes: true})).episodes.count, 12);
    // Finished titles do not ask for it at all.
    run = setup();
    await run.facts.title(3, {episodes: true});
    assert.strictEqual(run.calls.schedule, 0);

    // A title missing from the list is read by itself.
    run = setup();
    assert.strictEqual((await run.facts.title(666)).title, 'T666');
    assert.strictEqual(run.calls.detail.join(), '666');

    // Offline: saved facts stay usable, and a failed list is not followed by
    // a request per title.
    run = setup();
    await run.facts.title(1);
    run.state.offline = true;
    run.state.now += 48 * HOUR;
    assert.strictEqual((await run.facts.title(1)).title, 'T1');
    await assert.rejects(run.facts.title(2));
    assert.strictEqual(run.calls.detail.length, 0);
    run.state.offline = false;
    assert.strictEqual((await run.facts.title(2)).title, 'T2', 'a failure is not remembered');

    // Tiles, history and the schedule go through it; so do focused tiles' videos.
    const ui = fs.readFileSync('src/ui.js', 'utf8');
    assert.strictEqual((ui.match(/detail: tileDetail/g) || []).length, 3);
    assert.match(fs.readFileSync('src/screens/ui-schedule.js', 'utf8'), /deps\.titleFacts\(animeId\)/);
    assert.match(fs.readFileSync('src/cards/ui-card-renderers.js', 'utf8'), /MEDIA_FOCUS_WAIT\)/);
    console.log('title facts tests passed');
})().catch((error) => { console.error(error); process.exit(1); });
