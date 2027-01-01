const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.64.14: "Random anime" on the home screen, with filters since 0.65.13.
const createStorage = require('./lampa-storage');
const flush = () => new Promise(setImmediate);

function load(overrides, lampa) {
    lampa = lampa || createStorage();
    const log = {opened: [], notes: [], menus: [], queries: [], requests: 0, lampa};
    const context = {console: {warn() {}}, Promise, Math};
    context.window = context;
    context.Lampa = {Storage: lampa.Storage, Noty: {show: (text) => log.notes.push(text)}};
    context.localStorage = lampa.localStorage;
    vm.createContext(context);
    ['src/core/storage.js', 'src/screens/ui-catalog-filters.js', 'src/screens/ui-random-anime.js'].forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context));
    log.query = context.LampaYaniRandomAnime.CATALOG_QUERY;
    log.random = context.LampaYaniRandomAnime.create(Object.assign({
        t: (name) => name,
        random: () => 0,
        authorized: () => false,
        select: (menu) => log.menus.push(menu),
        toCard: (item) => item,
        openDetail: (card) => log.opened.push(card.anime_id),
        loadPlanned: () => Promise.resolve([]),
        loadGenres: () => Promise.resolve([{title: 'Гарем', value: 77, group_id: -3}, {title: 'Ужасы', value: 36, group_id: -2}, {title: 'Драма', value: 15, group_id: -2}]),
        loadCatalog: (query) => { log.requests += 1; log.queries.push(query); return Promise.resolve([{anime_id: 1}, {anime_id: 2}]); }
    }, overrides));
    log.menu = () => log.menus[log.menus.length - 1];
    log.choose = async (find) => { const menu = log.menu(); menu.onSelect(menu.items.find(find)); await flush(); };
    log.catalog = async () => { log.random.open(); await log.choose((item) => item.source === 'catalog'); };
    return log;
}

(async () => {
    const guest = load();
    assert.strictEqual(guest.query.sort, 'random');
    assert.strictEqual(guest.query.min_rating_counters, 20);
    await guest.catalog();
    await guest.catalog();
    assert.deepStrictEqual(guest.opened, [1, 2], 'no title twice in a row');
    assert.strictEqual(guest.requests, 1, 'one request serves several presses');
    assert.strictEqual(guest.menus[0].items.map((item) => item.source).join(), 'catalog,filters', 'a guest has no lists to choose from');
    await guest.catalog();
    assert.strictEqual(guest.requests, 2);
    assert.strictEqual(guest.opened.length, 3);

    const planned = [{anime_id: 5, anime_status: {alias: 'announcement'}}, {anime_id: 6, anime_status: {alias: 'released'}}];
    const viewer = load({authorized: () => true, loadPlanned: () => Promise.resolve(planned)});
    await viewer.random.open();
    assert.strictEqual(viewer.menus[0].items.map((item) => item.source).join(), 'planned,catalog,filters');
    viewer.menus[0].onSelect({source: 'planned'});
    await new Promise(setImmediate);
    assert.deepStrictEqual(viewer.opened, [6], 'an announced title has nothing to watch');

    const empty = load({authorized: () => true});
    await empty.random.open();
    empty.menus[0].onSelect({source: 'planned'});
    await new Promise(setImmediate);
    assert.deepStrictEqual(empty.notes, ['random_planned_empty']);

    let fail = true;
    const offline = load({loadCatalog: () => fail ? Promise.reject(new Error('offline')) : Promise.resolve([{anime_id: 9}])});
    await offline.catalog();
    assert.deepStrictEqual(offline.notes, ['random_error']);
    fail = false;
    await offline.catalog();
    assert.deepStrictEqual(offline.opened, [9], 'works again after a failure');

    // Filters: type, year and genre, remembered on the device.
    const picky = load();
    await picky.catalog();
    picky.random.open();
    await picky.choose((item) => item.source === 'filters');
    await picky.choose((item) => item.field && item.field.key === 'type');
    await picky.choose((item) => item.value === 'movie');
    await picky.choose((item) => item.field && item.field.key === 'year');
    await picky.choose((item) => item.title === '2019');
    await picky.choose((item) => item.action === 'genre');
    assert.strictEqual(picky.menu().items.map((item) => item.title).join(), 'catalog_filter_all,Драма,Ужасы,Гарем', 'the best known genres first');
    await picky.choose((item) => item.title === 'Ужасы');
    await picky.choose((item) => item.action === 'pick');
    assert.strictEqual(picky.requests, 2, 'titles picked without the filters are not offered');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(picky.queries[1])),
        {limit: 50, sort: 'random', min_rating_counters: 20, types: 'movie', from_year: 2019, to_year: 2019, genres: '36'});

    const later = load({loadCatalog: (query) => { later.queries.push(query); return Promise.resolve([]); }}, picky.lampa);
    await later.catalog();
    assert.strictEqual(later.queries[0].genres, '36', 'remembered after a restart');
    assert.strictEqual(later.menus[0].items[0].subtitle, 'catalog_filter_movie · 2019 · Ужасы');
    assert.deepStrictEqual(later.notes, ['random_filter_empty']);
    later.random.open();
    await later.choose((item) => item.source === 'filters');
    await later.choose((item) => item.action === 'reset');
    assert.ok(!later.menu().items.some((item) => item.action === 'reset'));
    later.menu().onBack();
    assert.strictEqual(later.menu().items[0].title, 'random_from_catalog', 'Back leads to the first list');

    // 0.65.15: the viewer's lists can be left out; a guest's request never says so.
    const member = load({authorized: () => true});
    member.random.open();
    await member.choose((item) => item.source === 'filters');
    await member.choose((item) => item.field && item.field.key === 'lists');
    await member.choose((item) => item.value === '0,2,3');
    await member.choose((item) => item.action === 'pick');
    assert.strictEqual(member.queries[0].exclude_list, '0,2,3');
    const signedOut = load({}, member.lampa);
    await signedOut.catalog();
    assert.strictEqual('exclude_list' in signedOut.queries[0], false);
    assert.strictEqual(signedOut.menus[0].items[0].title, 'random_from_catalog');
    signedOut.random.open();
    await signedOut.choose((item) => item.source === 'filters');
    assert.ok(!signedOut.menu().items.some((item) => item.field && item.field.key === 'lists' || item.action === 'reset'));

    assert.match(fs.readFileSync('src/home/ui-home.js', 'utf8'), /key: 'random'[^\n]+group: 'explore', action: openRandom/);
    assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /\['random', 'random_anime'\]/);
    const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
    ['ru', 'en', 'uk'].forEach((language) => {
        ['random_anime', 'random_tile', 'random_from_planned', 'random_from_catalog', 'random_planned_empty', 'random_error',
            'random_from_filtered', 'random_filters', 'random_filters_hint', 'random_filter_genre', 'random_filter_pick', 'random_filter_reset', 'random_filter_empty'].forEach((key) => {
            assert.ok(i18n.includes('messages.' + language + '.' + key + ' = '), language + ' ' + key);
        });
    });
    console.log('random anime checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
