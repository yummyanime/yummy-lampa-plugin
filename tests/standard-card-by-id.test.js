const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// The Lampa card of a YummyAnime title is found by the TMDB and IMDb ids
// Wikidata lists next to its MyAnimeList or Kinopoisk id, and by titles only
// when those give nothing usable.

const anime = [{id: 16, name: 'мультфильм'}];
const tmdb = {
    'find/tt0000001?external_source=imdb_id': {tv_results: [], movie_results: [{id: 400, title: 'Блам!', genre_ids: [16], release_date: '2017-05-20'}]},
    'find/tt0000002?external_source=imdb_id': {movie_results: [], tv_results: [{id: 700, name: 'Иное имя', genre_ids: [16], first_air_date: '2015-01-01'}]},
    'find/Q1?external_source=wikidata_id': {movie_results: [], tv_results: [{id: 500, name: 'Другое имя', genre_ids: [16], first_air_date: '2015-01-01'}]},
    'find/Q2?external_source=wikidata_id': {movie_results: [{id: 600, title: 'Другой', genre_ids: [16], release_date: '1990-01-01'}], tv_results: []},
    'find/Q3?external_source=wikidata_id': {movie_results: [], tv_results: [], tv_season_results: [{id: 9, season_number: 2, show_id: 100, air_date: '2022-01-01'}]},
    'tv/100': {id: 100, name: 'Совсем другое имя', original_name: 'Betsu', genres: anime, first_air_date: '2020-01-01'},
    'movie/200': {id: 200, title: 'Cooking Show', genres: [{id: 99, name: 'документальный'}], release_date: '2017-01-01'},
    'movie/300': {id: 300, title: 'Другой фильм', genres: anime, release_date: '2017-01-01'}
};

function context(extra) {
    const value = Object.assign({Promise, setTimeout, clearTimeout, console: {info() {}, warn() {}, error() {}}}, extra);
    value.window = value;
    vm.createContext(value);
    return value;
}
const run = (target, files) => files.forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), target));

function load(map, searchResults, lost) {
    const calls = [];
    const saved = [];
    const pushed = [];
    const loading = {stopped: 0};
    const target = context({Lampa: {
        Storage: {get: (key, fallback) => fallback, set: (key) => saved.push(key)},
        Listener: {follow() {}},
        Loading: {start: (cancel) => { loading.cancel = cancel; }, stop: () => { loading.stopped += 1; }},
        Activity: {push: (activity) => pushed.push(activity.id)},
        Api: {sources: {tmdb: {
            get(path, params, done, fail) {
                calls.push(path);
                if (lost && lost.includes(path)) return fail({status: 0});
                if (path.startsWith('search/')) return done({results: path === 'search/tv' ? searchResults || [{id: 7, name: params.query, genre_ids: [16], first_air_date: '2017-01-01'}] : []});
                return tmdb[path] ? done(Object.assign({}, tmdb[path])) : fail({status: 404});
            }
        }}}
    }});
    run(target, ['src/core/storage.js', 'src/ui/ui-utils.js', 'src/cards/ui-standard-card.js']);
    target.LampaYaniApi = {};
    target.LampaYaniWikidataIds = {ids: () => map instanceof Error ? Promise.reject(map) : Promise.resolve(map && Object.assign({movie: [], tv: [], imdb: [], item: []}, map))};
    const standard = target.LampaYaniStandardCard.create({getYummyId: (card) => card.yani_id, openYummyDetail: () => pushed.push('detail')});
    return {calls, saved, pushed, loading, open: (card) => standard.openStandardLampaCard(card), find: (card) => standard.findStandardLampaCard(card)};
}

const card = (type, year) => ({yani_id: 1, title: 'Some Title', original_title: 'Some Title', yani_type: {alias: type}, release_date: year, yani_remote_ids: {myanimelist_id: 5}});
const name = (match) => !match ? '' : (match.choices ? 'ask ' + Array.from(match.choices).map((item) => item.method + '/' + item.card.id).join() : match.method + '/' + match.card.id);

(async () => {
    let test = load({tv: ['100']});
    assert.strictEqual(name(await test.find(card('tv', '2024'))), 'tv/100', 'a later season, no shared title');
    assert.strictEqual(test.calls.join(), 'tv/100', 'no title search');

    assert.strictEqual(name(await load({movie: ['300'], tv: ['100']}).find(card('movie', '2017'))), 'movie/300', 'a film takes the film number');
    assert.strictEqual(name(await load({movie: ['300'], tv: ['100']}).find(card('tv', '2017'))), 'tv/100', 'a series takes the series number');
    assert.strictEqual(name(await load({imdb: ['tt0000001']}).find(card('movie', '2017'))), 'movie/400');
    assert.strictEqual(name(await load({movie: ['300']}).find(card('movie', '2001'))), 'ask tv/7', 'a film of another year is not trusted');
    assert.strictEqual(name(await load({movie: ['200']}).find(card('movie', '2017'))), 'tv/7', 'nor one that is not anime');

    // Wikidata has the item without a TMDB number: TMDB finds it by the item.
    assert.strictEqual(name(await load({item: ['Q1']}).find(card('tv', '2017'))), 'tv/500', 'a later season as well');
    assert.strictEqual(name(await load({item: ['Q2']}).find(card('movie', '2017'))), 'tv/7', 'a film of another year is not trusted');
    assert.strictEqual(name(await load({item: ['Q3']}).find(card('tv', '2022'))), 'tv/100', 'a season names its series');
    assert.strictEqual(name(await load({item: ['Q3']}).find(card('tv', '2017'))), 'tv/7', 'a season of another year does not');
    test = load({tv: ['100'], item: ['Q1']});
    await test.find(card('tv', '2020'));
    assert.strictEqual(test.calls.join(), 'tv/100', 'no extra request when the number is known');

    // The IMDb id YummyAnime gives, when the table and Wikidata have nothing.
    const withImdb = (id, type, year) => Object.assign(card(type, year), {yani_remote_ids: {myanimelist_id: 5, imdb_id: id}});
    test = load(null);
    assert.strictEqual(name(await test.find(withImdb('tt0000002', 'tv', '2024'))), 'tv/700', 'a later season: IMDb has one id for all');
    assert.strictEqual(test.calls.join(), 'find/tt0000002?external_source=imdb_id', 'no title search');
    assert.strictEqual(name(await load(null).find(withImdb('tt0000001', 'movie', '2017'))), 'movie/400');
    assert.strictEqual(name(await load(null).find(withImdb('tt0000002', 'tv', '2010'))), 'ask tv/7', 'a series that began later is a remake');
    assert.strictEqual(name(await load(null).find(withImdb('tt0000002', 'ova', '2017'))), 'tv/7', 'an extra tries its own card first');
    assert.strictEqual(name(await load(null, []).find(withImdb('tt0000002', 'ova', '2017'))), 'tv/700', 'then the series it belongs to');
    test = load({tv: ['100']});
    await test.find(withImdb('tt0000002', 'tv', '2020'));
    assert.strictEqual(test.calls.join(), 'tv/100', 'the known TMDB number comes first');
    test = load({imdb: ['tt0000002']}, []);
    await test.find(withImdb('tt0000002', 'movie', '2001'));
    assert.strictEqual(test.calls.filter((path) => path.startsWith('find/')).length, 2, 'the same id is not asked twice in a row');
    test = load({manual: true});
    assert.strictEqual(name(await test.find(withImdb('tt0000002', 'tv', '2017'))), 'tv/7', '"search by names" set by hand wins');
    assert.ok(!test.calls.some((path) => path.startsWith('find/')));
    test = load(null);
    await test.find(withImdb('tt1?x=', 'tv', '2017'));
    assert.ok(!test.calls.some((path) => path.startsWith('find/')), 'a broken id is not asked');

    // An extra without a card of its own opens its series, after the titles.
    test = load({tv: ['100']}, []);
    assert.strictEqual(name(await test.find(card('special', '2021'))), 'tv/100');
    assert.ok(test.calls[0].startsWith('search/'));

    for (const map of [null, new Error('offline')]) {
        test = load(map);
        assert.strictEqual(name(await test.find(card('tv', '2017'))), 'tv/7', 'titles as before');
        assert.strictEqual(test.saved.length, map ? 0 : 1, 'a guess made without the ids is not kept');
    }

    // TMDB lost the request for the card the ids name: the one found by titles
    // opens, but is not kept. A card TMDB does not have (404) is an answer.
    test = load({tv: ['100']}, null, ['tv/100']);
    assert.strictEqual(name(await test.find(card('tv', '2017'))), 'tv/7');
    assert.strictEqual(test.saved.length, 0);
    test = load({item: ['Q1']}, null, ['find/Q1?external_source=wikidata_id']);
    await test.find(card('tv', '2017'));
    assert.strictEqual(test.saved.length, 0);
    test = load({tv: ['404']});
    assert.strictEqual(name(await test.find(card('tv', '2017'))), 'tv/7');
    assert.strictEqual(test.saved.length, 1);

    // Back during the search stays on the page and lets the viewer ask again.
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    test = load({tv: ['100']});
    test.open(card('tv', '2020'));
    test.loading.cancel();
    await settle();
    assert.strictEqual(test.pushed.join(), '');
    assert.strictEqual(test.loading.stopped, 1);
    test.open(card('tv', '2020'));
    await settle();
    assert.strictEqual(test.pushed.join(), '100');

    // BLAME! (2003) used to open an American drama of 2018 with the same name.
    const drama = (year) => [{id: 9, name: 'Some Title', genre_ids: [18], first_air_date: year}];
    assert.strictEqual(name(await load(null, drama('2018-01-01')).find(card('ona', '2003'))), '');
    assert.strictEqual(name(await load(null, drama('2003-01-01')).find(card('ona', '2003'))), 'tv/9');
    for (const year of ['2002', '2004']) {
        assert.strictEqual(name(await load(null, drama(year + '-01-01')).find(card('ona', '2003'))), '', 'a namesake that is not anime needs the very same year');
    }

    // Several cards of the same name and year, or only ones of another year
    // (a namesake or the first season): the viewer is asked, nothing is stored.
    const found = (id, year) => ({id, name: 'Some Title', genre_ids: [16], first_air_date: year});
    test = load(null, [found(1, '2017-01-01'), found(2, '2018-01-01'), found(3, '1999-01-01')]);
    assert.strictEqual(name(await test.find(card('tv', '2017'))), 'ask tv/1,tv/2');
    assert.strictEqual(test.saved.length, 0);
    assert.strictEqual(name(await load(null, [found(3, '1999-01-01'), found(4, '')]).find(card('ona', '2003'))), 'ask tv/3,tv/4');

    // TMDB has the BLAME! series of 2003 only as "ブラム!", YummyAnime as "BLAME (ブラム!)".
    const blame = Object.assign(card('ona', '2003'), {title: 'Блейм!', original_title: '', yani_titles: ['Блейм!', 'BLAME (ブラム!)', 'Blame!']});
    const listed = [{id: 8, name: 'Вина', original_name: 'The Blame', genre_ids: [18], first_air_date: '2026-09-20'},
        {id: 94936, name: 'ブラム!', original_name: 'ブラム!', genre_ids: [16], first_air_date: '2003-10-24'}];
    assert.strictEqual(name(await load(null, listed).find(blame)), 'tv/94936');

    // The Wikidata request itself.
    const urls = [];
    let answer = {ok: true, json: () => Promise.resolve({results: {bindings: [
        {rank: {value: '1'}, item: {value: 'http://www.wikidata.org/entity/Q30609898'}, movie: {value: '409421'}, imdb: {value: 'tt6574146'}},
        {rank: {value: '2'}, movie: {value: '409421'}, tv: {value: 'x1'}, imdb: {value: 'nm1'}}
    ]}})};
    const target = context({fetch: (url) => { urls.push(decodeURIComponent(url)); return Promise.resolve(answer); }});
    run(target, ['src/cards/wikidata-ids.js']);
    const wikidata = target.LampaYaniWikidataIds;
    assert.strictEqual(JSON.stringify(await wikidata.ids({myanimelist_id: 32086, kp_id: 1042658})), '{"movie":["409421"],"tv":[],"imdb":["tt6574146"],"item":["Q30609898"]}');
    assert.ok(urls[0].includes('wdt:P4086 "32086"') && urls[0].includes('wdt:P2603 "1042658"'), 'both ids in one request');
    await wikidata.ids({myanimelist_id: 0, shikimori_id: 6});
    assert.ok(urls[1].includes('wdt:P4086 "6"') && !urls[1].includes('P2603'), 'Shikimori has the same numbers');
    assert.strictEqual(await wikidata.ids({kp_id: '1" } DROP'}), null);
    assert.strictEqual(urls.length, 2, 'no id, no request');
    answer = {ok: true, json: () => Promise.resolve({results: {bindings: []}})};
    assert.strictEqual(await wikidata.ids({kp_id: 5}), null);
    answer = {ok: false, status: 429};
    await assert.rejects(() => wikidata.ids({kp_id: 5}), /429/);
    const asked = urls.length;
    await assert.rejects(() => wikidata.ids({kp_id: 5}), (error) => error.paused === true);
    assert.strictEqual(urls.length, asked, 'no request while paused');
    console.log('standard card by id checks passed');
    // The 20-second guard of an opened card would keep the process waiting.
    process.exit(0);
})().catch((error) => { console.error(error); process.exit(1); });
