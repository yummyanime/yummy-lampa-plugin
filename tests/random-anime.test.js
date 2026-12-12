const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.64.14: "Random anime" on the home screen.

function load(overrides) {
    const log = {opened: [], notes: [], menus: [], requests: 0};
    const context = {console: {warn() {}}, Promise, Math};
    context.window = context;
    context.Lampa = {Noty: {show: (text) => log.notes.push(text)}};
    vm.runInNewContext(fs.readFileSync('src/screens/ui-random-anime.js', 'utf8'), context);
    log.query = context.LampaYaniRandomAnime.CATALOG_QUERY;
    log.random = context.LampaYaniRandomAnime.create(Object.assign({
        t: (name) => name,
        random: () => 0,
        authorized: () => false,
        select: (menu) => log.menus.push(menu),
        toCard: (item) => item,
        openDetail: (card) => log.opened.push(card.anime_id),
        loadPlanned: () => Promise.resolve([]),
        loadCatalog: () => { log.requests += 1; return Promise.resolve([{anime_id: 1}, {anime_id: 2}]); }
    }, overrides));
    return log;
}

(async () => {
    const guest = load();
    assert.strictEqual(guest.query.sort, 'random');
    assert.strictEqual(guest.query.min_rating_counters, 20);
    await guest.random.open();
    await guest.random.open();
    assert.deepStrictEqual(guest.opened, [1, 2], 'no title twice in a row');
    assert.strictEqual(guest.requests, 1, 'one request serves several presses');
    assert.strictEqual(guest.menus.length, 0, 'a guest has no lists to choose from');
    await guest.random.open();
    assert.strictEqual(guest.requests, 2);
    assert.strictEqual(guest.opened.length, 3);

    const planned = [{anime_id: 5, anime_status: {alias: 'announcement'}}, {anime_id: 6, anime_status: {alias: 'released'}}];
    const viewer = load({authorized: () => true, loadPlanned: () => Promise.resolve(planned)});
    await viewer.random.open();
    assert.strictEqual(viewer.menus[0].items.map((item) => item.source).join(), 'planned,catalog');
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
    await offline.random.open();
    assert.deepStrictEqual(offline.notes, ['random_error']);
    fail = false;
    await offline.random.open();
    assert.deepStrictEqual(offline.opened, [9], 'works again after a failure');

    assert.match(fs.readFileSync('src/home/ui-home.js', 'utf8'), /key: 'random'[^\n]+group: 'explore', action: openRandom/);
    assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /\['random', 'random_anime'\]/);
    const i18n = fs.readFileSync('src/core/i18n.js', 'utf8');
    ['ru', 'en', 'uk'].forEach((language) => {
        ['random_anime', 'random_tile', 'random_from_planned', 'random_from_catalog', 'random_planned_empty', 'random_error'].forEach((key) => {
            assert.ok(i18n.includes('messages.' + language + '.' + key + ' = '), language + ' ' + key);
        });
    });
    console.log('random anime checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
