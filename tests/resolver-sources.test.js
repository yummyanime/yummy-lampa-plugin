const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// Dubbing sites read by the self-hosted resolver join the dubbing list. The
// plugin asks the resolver only when one is configured, and asks for Russian
// sites only when the extension speaks Russian or English.

const context = {console: {log() {}, info() {}, warn() {}, error() {}}, Promise, Date};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/playback/resolver-sources.js', 'utf8'), context);
const Sources = context.LampaYaniResolverSources;
const plain = (value) => JSON.parse(JSON.stringify(value));

const base = 'http://192.168.1.10:8790';
const payload = {sources: [
    {id: 'anidub', label: 'AniDub', episodes: [1, 2, 3], play: '/sources/play/anidub/aHR0cHM6Ly9vbmxpbmU/'},
    {id: 'amedia', label: 'Amedia', episodes: [1, 2.5, 0], play: '/sources/play/amedia/aHR0cHM6Ly9hbWQ/'},
    {id: 'bad', label: 'Bad', episodes: [1], play: 'https://elsewhere.example/x/'}
]};
const videos = Sources.toVideos(base, payload);
assert.strictEqual(videos.length, 4, 'whole positive episodes of well-formed sources only');
assert.strictEqual(videos[0].iframe_url, base + '/sources/play/anidub/aHR0cHM6Ly9vbmxpbmU/1/index.m3u8');
assert.deepStrictEqual(plain(videos[0].data), {player: 'AniDub', dubbing: 'AniDub'});
assert.strictEqual(videos[0].video_id, '', 'no YummyAnime video id: progress stays local');
assert.ok(!videos.some((video) => /elsewhere/.test(video.iframe_url)), 'a play path pointing elsewhere is ignored');

// Russian sites for a Russian or English interface, none for Ukrainian.
const all = () => true;
assert.strictEqual(Sources.sitesFor('ru', all).length, 4);
assert.strictEqual(Sources.sitesFor('en', all).length, 4);
assert.strictEqual(Sources.sitesFor('uk', all).map((site) => site.id).join(','), 'animeon', 'a Ukrainian interface asks the Ukrainian catalogue, not Russian sites');
assert.ok(!Sources.sitesFor('ru', all).some((site) => site.id === 'animeon'), 'a Russian interface does not ask AnimeOn');
assert.strictEqual(Sources.sitesFor('ru', (id) => id !== 'amedia').map((site) => site.id).join(','), 'anidub,sameband,animebesst');

// A catalogue site names each dubbing; the player is the catalogue.
const catalogue = Sources.toVideos(base, {sources: [{id: 'animeon', label: 'AnimeOn', player: 'AnimeOn', dubbing: 'Glass Moon', episodes: [1], play: '/sources/play/animeon/abc/'}]});
assert.deepStrictEqual(plain(catalogue[0].data), {player: 'AnimeOn', dubbing: 'Glass Moon'});

const card = {yani_id: 10661, title: 'Провожающая в последний путь Фрирен', yani_year: 2023, yani_remote_ids: {myanimelist_id: 52991},
    yani_titles: ['Провожающая в последний путь Фрирен', 'Sousou no Frieren']};

(async () => {
    const urls = [];
    const resolver = {
        baseUrl: () => base,
        requestJson: (url) => { urls.push(url); return Promise.resolve(payload); }
    };
    const source = Sources.create({resolver, language: () => 'ru'});
    const merged = await source.withVideos(card, {response: [{video_id: 1, number: '1'}]});
    assert.strictEqual(merged.response.length, 5);
    assert.strictEqual(urls.length, 1);
    assert.match(urls[0], /^http:\/\/192\.168\.1\.10:8790\/sources\/find\?name=/);
    assert.match(urls[0], /&year=2023&mal=52991&sites=anidub,amedia,sameband,animebesst$/, 'the MyAnimeList id goes along');
    assert.ok(urls[0].includes('name=' + encodeURIComponent('Sousou no Frieren')));
    await source.videos(card);
    assert.strictEqual(urls.length, 1, 'the lookup is cached');

    const ukrainian = Sources.create({resolver, language: () => 'uk'});
    await ukrainian.videos(Object.assign({}, card, {yani_id: 2}));
    assert.strictEqual(urls.length, 2);
    assert.match(urls[1], /&sites=animeon$/, 'a Ukrainian interface asks only AnimeOn');

    const noServer = Sources.create({resolver: {baseUrl: () => '', requestJson: () => { throw new Error('asked'); }}});
    assert.strictEqual((await noServer.videos(card)).length, 0, 'without a resolver nothing is asked');

    const failing = Sources.create({resolver: {baseUrl: () => base, requestJson: () => Promise.reject(new Error('down'))}, language: () => 'ru'});
    assert.strictEqual((await failing.videos({yani_id: 3, title: 'Другой тайтл', yani_year: 2020})).length, 0, 'a failing resolver resolves empty');

    const ui = fs.readFileSync('src/ui.js', 'utf8');
    assert.match(ui, /'animevost', 'yummyplayer', 'anidub', 'amedia', 'sameband', 'animebesst', 'animeon'\]/);
    assert.match(ui, /return resolverSources\.withVideos\(card, withAnimeVost\)/);
    assert.match(fs.readFileSync('build.js', 'utf8'), /src\/playback\/resolver-sources\.js/);
    assert.match(fs.readFileSync('src/playback/yani-resolver.js', 'utf8'), /requestJson: requestJson,/);
    console.log('Resolver sources checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
