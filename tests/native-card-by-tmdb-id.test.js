const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// A plain Lampa card has only a TMDB number. Wikidata turns it into MyAnimeList
// and Kinopoisk ids and YummyAnime is asked for those before any title search,
// so the YA rating and button belong to the right title even when no name agrees.

const anime = (id, title, year, alias, mal, kp) => ({anime_id: id, title, year, type: {alias}, remote_ids: {myanimelist_id: mal, kp_id: kp}});
const all = [
    anime(45, 'Атака титанов', 2013, 'tv', 16498),
    anime(49, 'Атака титанов 2', 2017, 'tv', 25777),
    anime(10661, 'Фрирен', 2023, 'tv', 52991, 5401195),
    anime(15084, 'Фрирен 2', 2026, 'tv', 59978, 5401195),
    anime(10662, 'Фрирен: мини', 2023, 'ona', 56805, 5401195),
    anime(1463, 'Твоё имя', 2016, 'movie', 32281),
    anime(7865, 'Блейм! Город', 2017, 'movie', 32086),
    anime(70, 'Тёзка', 2016, 'movie', 700),
    anime(71, 'Без номера', 2016, 'movie', 0),
    anime(81, 'Близнец А', 2020, 'tv', 801),
    anime(82, 'Близнец Б', 2020, 'tv', 802),
    anime(90, 'Старый фильм', 1990, 'movie', 900),
    anime(91, 'Верный фильм', 2016, 'movie', 910),
    anime(92, 'Чужой фильм', 1990, 'movie', 920, 77)
];
const wikidata = {
    'P4983 "1429"': [{mal: 16498}],
    'P4983 "209867"': [{kp: 5401195}],
    'P4947 "372058"': [{mal: 32281, kp: 958722}],
    'P4947 "500"': [{mal: 999}],
    'P4983 "800"': [{mal: 801}, {mal: 802}],
    'P345 "tt6574146"': [{mal: 32086}],
    'P4947 "600"': [{mal: 900}],
    'P4947 "700"': [{mal: 999, kp: 77}]
};
const items = {'wd:Q94936 ': [{mal: 16498}]};
// What TMDB itself says about a card.
const external = {'tv/94936/external_ids': {wikidata_id: 'Q94936', imdb_id: ''}, 'tv/94937/external_ids': {wikidata_id: null, imdb_id: 'tt6574146'}};

function load(offline) {
    const requests = [];
    const clock = class extends Date { static now() { return Date.now() + (offline.later || 0); } };
    const context = {console, Promise, setTimeout, clearTimeout, Date: clock};
    context.window = context;
    context.Lampa = {Storage: {get: (key, fallback) => fallback, set() {}}, Listener: {follow() {}}, Api: {sources: {tmdb: {get(path, params, done, fail) {
        requests.push(path);
        return external[path] ? done(external[path]) : fail({status: 404});
    }}}}};
    context.fetch = (url) => {
        const query = decodeURIComponent(url);
        requests.push('wikidata');
        if (offline.status) return Promise.resolve({ok: false, status: offline.status});
        if (offline.wikidata) return Promise.reject(new Error('offline'));
        const rows = [].concat(...Object.keys(wikidata).filter((key) => query.includes('wdt:' + key)).map((key) => wikidata[key]),
            ...Object.keys(items).filter((key) => query.includes(key)).map((key) => items[key]));
        return Promise.resolve({ok: true, json: () => Promise.resolve({results: {bindings: rows.map((row) =>
            Object.fromEntries(Object.entries(row).map(([key, value]) => [key, {value: String(value)}])))}})});
    };
    vm.createContext(context);
    ['src/core/storage.js', 'src/ui/ui-utils.js', 'src/cards/wikidata-ids.js', 'src/cards/ui-standard-card.js']
        .forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context));
    context.LampaYaniApi = {
        catalog: (params) => {
            const key = params.mal_ids ? 'myanimelist_id' : 'kp_id';
            const wanted = String(params.mal_ids || params.kp_ids).split(',').map(Number);
            requests.push((params.mal_ids ? 'mal:' : 'kp:') + wanted.join());
            return Promise.resolve({response: all.filter((item) => wanted.includes(item.remote_ids[key]))});
        },
        search: (query) => {
            requests.push('search:' + query);
            return Promise.resolve({response: all.filter((item) => item.title === query)});
        },
        normalize: (payload) => payload.response || [],
        detail: (id) => Promise.resolve({response: all.find((item) => item.anime_id === id)})
    };
    const standard = context.LampaYaniStandardCard.create({
        toCard: (item) => ({yani_id: item.anime_id, title: item.title, yani_titles: [item.title], release_date: String(item.year), yani_type: item.type, yani_remote_ids: item.remote_ids}),
        t: (key) => key
    });
    return {requests, find: async (movie) => {
        requests.length = 0;
        return Array.from(await standard.findYummyMatches(movie)).map((card) => card.yani_id).join(',');
    }};
}

(async () => {
    const offline = {};
    const run = load(offline);

    assert.strictEqual(await run.find({id: 372058, source: 'tmdb', title: 'Other Name', release_date: '2016-08-26'}), '1463', 'no shared title is needed');
    assert.strictEqual(run.requests.join(' '), 'wikidata mal:32281', 'no title search');
    assert.strictEqual(await run.find({id: 1429, source: 'cub', name: 'Other Name', first_air_date: '2013-04-07'}), '45');
    assert.strictEqual(await run.find({id: 209867, name: 'Other Name', first_air_date: '2023-09-29'}), '10661', 'the year tells the seasons of one Kinopoisk id apart');
    assert.strictEqual(run.requests.join(' '), 'wikidata kp:5401195');
    assert.strictEqual(await run.find({id: 800, name: 'Other Name', first_air_date: '2020-01-01'}), '81,82', 'equal candidates are left to the viewer');

    // The same number is another title for the other kind of card.
    assert.strictEqual(await run.find({id: 372058, name: 'Тёзка', first_air_date: '2016-01-01'}), '');

    // Wikidata knows the film and YummyAnime does not have it: a namesake with
    // another id gets neither the rating nor the button.
    assert.strictEqual(await run.find({id: 500, title: 'Тёзка', release_date: '2016-01-01'}), '');
    assert.strictEqual(await run.find({id: 500, title: 'Без номера', release_date: '2016-01-01'}), '71', 'without an id the title decides');

    assert.strictEqual(await run.find({id: 901, title: 'Other Name', release_date: '2017-05-20', imdb_id: 'tt6574146'}), '7865', 'the IMDb id does as well');

    // Anyone may edit Wikidata: a film of another year and name is not taken,
    // and the wrong link does not hide the right film either.
    assert.strictEqual(await run.find({id: 600, title: 'Other Name', release_date: '2016-01-01'}), '');
    assert.strictEqual(await run.find({id: 600, title: 'Верный фильм', release_date: '2016-01-01'}), '91');
    assert.strictEqual(await run.find({id: 600, title: 'Старый фильм'}), '90', 'a shared title is enough');

    // A wrong Kinopoisk link does not let a namesake with another MyAnimeList id in.
    assert.strictEqual(await run.find({id: 700, title: 'Тёзка', release_date: '2016-01-01'}), '');

    // Wikidata does not list the number, TMDB names the item or the IMDb id.
    assert.strictEqual(await run.find({id: 94936, name: 'Other Name', first_air_date: '2013-04-07'}), '45');
    assert.strictEqual(run.requests.join(' '), 'wikidata tv/94936/external_ids wikidata mal:16498');
    assert.strictEqual(await run.find({id: 94937, name: 'Other Name', first_air_date: '2017-04-07'}), '7865');

    // Wikidata does not know the number: titles as before.
    assert.strictEqual(await run.find({id: 900, title: 'Тёзка', release_date: '2016-01-01'}), '70');
    // Numbers of other sources are not TMDB's.
    assert.strictEqual(await run.find({id: 372058, source: 'kp', title: 'Тёзка', release_date: '2016-01-01'}), '70');
    assert.ok(!run.requests.includes('wikidata'));

    // Wikidata down: titles still work, and an empty answer is not remembered.
    const down = {wikidata: true};
    const second = load(down);
    assert.strictEqual(await second.find({id: 900, title: 'Тёзка', release_date: '2016-01-01'}), '70');
    const film = {id: 372058, title: 'Other Name', release_date: '2016-08-26'};
    assert.strictEqual(await second.find(film), '');
    assert.ok(!second.requests.includes('wikidata'), 'after a failure the titles are searched at once');
    down.wikidata = false;
    assert.strictEqual(await second.find(film), '', 'still paused');
    down.later = 3 * 60 * 1000 + 1000;
    assert.strictEqual(await second.find(film), '1463');

    // Told to slow down, the plugin stays away for longer.
    const busy = {status: 429};
    const third = load(busy);
    assert.strictEqual(await third.find(film), '');
    busy.status = 0;
    busy.later = 4 * 60 * 1000;
    assert.strictEqual(await third.find(film), '');
    assert.ok(!third.requests.includes('wikidata'));
    busy.later = 10 * 60 * 1000 + 1000;
    assert.strictEqual(await third.find(film), '1463');
    console.log('native card by TMDB id checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
