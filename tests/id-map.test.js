const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const builder = require('../scripts/update-id-map.js');

// The table of TMDB cards: how it is built, kept on the device and used.

// --- Building.
const value = (text) => ({value: text});
const found = builder.collectIds([
    {key: value('5'), movie: value('10'), imdb: value('tt0000010')},
    {key: value('5'), movie: value('10'), tv: value('x')},
    {key: value('6'), tv: value('20')}
], {});
assert.deepStrictEqual(found, {5: {movie: ['10'], tv: [], imdb: ['tt0000010']}, 6: {movie: [], tv: ['20'], imdb: []}});
assert.strictEqual(builder.exactIds({type: 'movie', mal: 5, kp: 6}, found, found), 'm10', 'the MyAnimeList id wins');
assert.strictEqual(builder.exactIds({type: 'tv', mal: 0, kp: 6}, found, found), 't20');
assert.strictEqual(builder.exactIds({type: 'ova', mal: 0, kp: 6}, found, found), 't20');
const imdbOnly = {7: {movie: [], tv: [], imdb: ['tt0388629']}};
assert.strictEqual(builder.exactIds({type: 'tv', mal: 7, kp: 0}, imdbOnly, {}), 'i0388629', 'leading zeros stay');
assert.strictEqual(builder.exactIds({type: 'tv', mal: 8, kp: 8}, found, found), '');

assert.deepStrictEqual(builder.manualIds({1: {tv: 5, note: 'x'}, 2: {movie: 6}, 3: {search: true}}), {1: 't5', 2: 'm6', 3: ''});
[{1: {}}, {1: {tv: 5, movie: 6}}, {1: {tv: '5'}}, {1: {tv: 0}}, {x: {tv: 5}}, {1: {search: false}}].forEach((bad) => assert.throws(() => builder.manualIds(bad), /overrides\.json/));

// --- The committed files.
const committed = JSON.parse(fs.readFileSync('id-map/id-map.json', 'utf8'));
assert.strictEqual(committed.version, 1);
assert.ok(Object.keys(committed.titles).length > 5000);
Object.values(committed.titles).forEach((entry) => assert.match(entry, /^[mti]\d+(?: [mti]\d+)*$/));
assert.deepStrictEqual(committed.manual, builder.manualIds(JSON.parse(fs.readFileSync('id-map/overrides.json', 'utf8'))), 'run node scripts/update-id-map.js --manual');

// Only sources with a free licence, see docs/id-map.md.
const script = fs.readFileSync('scripts/update-id-map.js', 'utf8');
assert.strictEqual(script.match(/https:\/\/[a-z.]+/g).join(), 'https://api.yani.tv,https://query.wikidata.org');

// --- The workflows.
const pages = fs.readFileSync('.github/workflows/pages.yml', 'utf8');
const daily = fs.readFileSync('.github/workflows/id-map.yml', 'utf8');
assert.ok(pages.indexOf('update-id-map.js --manual') > pages.indexOf('restore-keys: id-map-'), 'corrections go on top of the collected table');
assert.ok(pages.indexOf('cp -R dist assets id-map _pages/') > pages.indexOf('update-id-map.js --manual'));
assert.match(pages, /workflow_run:\s*\n\s*workflows: \[Update the id table\]/, 'a new table is published');
assert.match(daily, /^name: Update the id table$/m);
assert.match(daily, /cron: '41 3 \* \* 1'/);
assert.doesNotMatch(daily, /git\s+(add|commit|push)/);

// --- The plugin.
const MAP = {version: 1, manual: {7: 't700', 8: ''}, titles: {1: 't100', 2: 't100', 3: 'm300 t100', 5: 'i0000500', 7: 't701', 8: 'm800'}};

function load(options) {
    options = Object.assign({map: MAP, stored: '', tmdb: {}, anime: []}, options);
    const log = [];
    const storage = {yani_id_map: options.stored};
    const clock = class extends Date { static now() { return Date.now() + (options.later || 0); } };
    const context = {Promise, setTimeout, clearTimeout, Date: clock, console: {info() {}, warn() {}, error() {}}};
    context.window = context;
    context.fetch = () => {
        log.push('table');
        return options.map ? Promise.resolve({ok: true, json: () => Promise.resolve(JSON.parse(JSON.stringify(options.map)))}) : Promise.reject(new Error('offline'));
    };
    context.Lampa = {
        Storage: {get: (key, fallback) => storage[key] || fallback, set: (key, data) => { storage[key] = data; }},
        Listener: {follow() {}},
        Api: {sources: {tmdb: {get(path, params, done, fail) {
            log.push(path.startsWith('search/') ? 'search' : path);
            if (path.startsWith('search/')) return done({results: path === 'search/tv' && options.found || []});
            return options.tmdb[path] ? done(Object.assign({}, options.tmdb[path])) : fail({status: 404});
        }}}}
    };
    vm.createContext(context);
    ['src/core/config.js', 'src/core/storage.js', 'src/ui/ui-utils.js', 'src/cards/id-map.js', 'src/cards/ui-standard-card.js'].forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context));
    context.LampaYaniWikidataIds = {
        ids: () => { log.push('wikidata'); return options.down ? Promise.reject(new Error('down')) : Promise.resolve(null); },
        animeIds: () => { log.push('wikidata'); return Promise.resolve(null); },
        animeIdsOfItem: () => Promise.resolve(null)
    };
    context.LampaYaniApi = {
        catalog: (params) => { log.push('ids:' + params.ids); return Promise.resolve(options.anime.filter((item) => String(params.ids).split(',').includes(String(item.yani_id)))); },
        search: () => { log.push('yummy search'); return Promise.resolve([]); },
        normalize: (payload) => payload,
        detail: () => Promise.resolve({})
    };
    const standard = context.LampaYaniStandardCard.create({getYummyId: (card) => card.yani_id, toCard: (item) => Object.assign({}, item), t: (key) => key});
    return {log, options, storage, map: context.LampaYaniIdMap, standard};
}

const genres = [{id: 16, name: 'мультфильм'}];
const series = (id, name, year) => ({id, name, genres, first_air_date: year + '-01-01'});
const title = (id, type, year, name) => ({yani_id: id, title: name || 'Zzqx', yani_titles: [name || 'Zzqx'], yani_type: {alias: type}, release_date: String(year), yani_remote_ids: {myanimelist_id: 9}});
const name = (match) => match ? match.method + '/' + match.card.id : '';

(async () => {
    const tmdb = {'tv/100': series(100, 'Series', 2013), 'movie/300': {id: 300, title: 'Film', genres, release_date: '2015-01-01'},
        'tv/700': {id: 700, name: 'Not marked as anime', genres: [], first_air_date: '1980-01-01'}};

    let run = load({tmdb});
    assert.strictEqual(name(await run.standard.findStandardLampaCard(title(1, 'tv', 2013))), 'tv/100');
    assert.strictEqual(name(await run.standard.findStandardLampaCard(title(3, 'movie', 2015))), 'movie/300');
    assert.strictEqual(run.log.join(' '), 'table tv/100 movie/300', 'one download, no Wikidata, no search');

    // A correction is final: no year, title or genre is asked for.
    run = load({tmdb});
    assert.strictEqual(name(await run.standard.findStandardLampaCard(title(7, 'movie', 2020))), 'tv/700');

    // Not in the table, or no table: Wikidata as before.
    run = load({tmdb});
    await run.standard.findStandardLampaCard(title(99, 'tv', 2013));
    assert.strictEqual(run.log.slice(0, 2).join(' '), 'table wikidata');
    run = load({tmdb, map: null});
    await run.standard.findStandardLampaCard(title(1, 'tv', 2013));
    await run.standard.findStandardLampaCard(title(2, 'tv', 2013));
    assert.strictEqual(run.log.filter((entry) => entry === 'table').length, 1, 'a failed download is not repeated at once');
    assert.ok(run.log.includes('wikidata'));
    run = load({map: {version: 2, titles: {}, manual: {}}});
    assert.strictEqual(await run.map.ids(1), null, 'an unknown format is not used');

    // The copy on the device: used at once, renewed after a day.
    const stored = JSON.stringify({time: Date.now(), table: MAP});
    run = load({stored});
    assert.strictEqual((await run.map.ids(1)).tv.join(), '100');
    assert.strictEqual(run.log.length, 0);
    run = load({stored, later: 25 * 60 * 60 * 1000, map: Object.assign({}, MAP, {titles: {1: 't101'}})});
    assert.strictEqual((await run.map.ids(1)).tv.join(), '100', 'the old copy answers');
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.strictEqual((await run.map.ids(1)).tv.join(), '101', 'the new one comes next');
    assert.strictEqual(JSON.parse(run.storage.yani_id_map).table.titles[1], 't101');

    // A card remembered for a month gives way to a correction.
    run = load({stored});
    assert.strictEqual([run.map.corrected(7, 'tv', 701), run.map.corrected(7, 'tv', 700), run.map.corrected(1, 'tv', 5)].join(), 'true,false,false');
    assert.strictEqual([run.map.corrected(8, 'movie', 800), run.map.corrected(8, 'movie', 801)].join(), 'true,false', 'a card picked since stays');

    // Lampa card -> YummyAnime titles.
    const anime = [title(1, 'tv', 2013, 'Season 1'), title(2, 'tv', 2017, 'Season 2'), title(3, 'movie', 2015, 'Film')];
    run = load({anime});
    const matches = async (movie) => Array.from(await run.standard.findYummyMatches(movie)).map((card) => card.yani_id).join();
    assert.strictEqual(await matches({id: 100, name: 'Other', first_air_date: '2013-04-07'}), '1', 'the first season');
    assert.strictEqual(await matches({id: 300, title: 'Other', release_date: '2015-01-01'}), '3');
    assert.strictEqual(run.log.join(' '), 'table ids:1,2,3 ids:3');
    assert.strictEqual((await run.map.yummyIds('tv', 701)).length, 0, 'a corrected title leaves its old card');
    assert.strictEqual(Array.from(await run.map.yummyIds('tv', 700)).join(), '7');
    assert.strictEqual((await run.map.yummyIds('movie', 100)).length, 0, 'film and series numbers are apart');
    await run.standard.findYummyMatches({id: 12345, name: 'Other', first_air_date: '2013-04-07'});
    assert.ok(run.log.includes('wikidata'), 'an unknown card goes on to Wikidata');
    console.log('id map checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
