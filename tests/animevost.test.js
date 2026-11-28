const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// AnimeVost episodes join the dubbing list of a YummyAnime title. AnimeVost
// has no MyAnimeList or Shikimori ids, so a release is taken only when a name
// matches exactly and the year is the same; a near name or a sequel from
// another year is left out.

const context = {console: {log() {}, info() {}, warn() {}, error() {}}, Promise, Date};
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync('src/core/episode.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/ui/ui-utils.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('src/playback/animevost.js', 'utf8'), context);
const AnimeVost = context.LampaYaniAnimeVost;
const plain = (value) => JSON.parse(JSON.stringify(value));

const frieren = {id: 3044, title: 'Провожающая в последний путь Фрирен / Sousou no Frieren [1-28 из 28]', year: '2023', type: 'ТВ'};
const frieren2 = {id: 3706, title: 'Провожающая в последний путь Фрирен (второй сезон) / Sousou no Frieren 2nd Season [1-10 из 10]', year: '2026', type: 'ТВ'};
const card = {yani_id: 10661, title: 'Провожающая в последний путь Фрирен', yani_year: 2023, yani_type: {alias: 'tv'},
    yani_titles: ['Провожающая в последний путь Фрирен', 'Frieren: Beyond Journey\'s End', 'Sousou no Frieren', '葬送のフリーレン']};

assert.deepStrictEqual(plain(AnimeVost.releaseNames(frieren)), ['Провожающая в последний путь Фрирен', 'Sousou no Frieren']);
assert.strictEqual(AnimeVost.matchRelease(card, [frieren2, frieren]).id, 3044, 'the same name and year match');
assert.strictEqual(AnimeVost.matchRelease(Object.assign({}, card, {yani_year: 2026}), [frieren]), null, 'another year does not match');
assert.strictEqual(AnimeVost.matchRelease(card, [Object.assign({}, frieren, {title: 'Провожающая в последний путь Фрирен: Магия / Sousou no Frieren: no Mahou [1-10]'})]), null,
    'a longer name of a spin-off does not match');
assert.strictEqual(AnimeVost.matchRelease({yani_id: 1, title: 'Фрирен'}, [frieren]), null, 'no year, no match');
// Two releases with the same name and year: the kind decides, a tie is no match.
const film = {id: 9, title: 'Провожающая в последний путь Фрирен / Sousou no Frieren [Фильм]', year: '2023', type: 'полнометражный фильм'};
assert.strictEqual(AnimeVost.matchRelease(card, [frieren, film]).id, 3044, 'the TV kind picks the series');
assert.strictEqual(AnimeVost.matchRelease(Object.assign({}, card, {yani_type: null}), [frieren, film]), null, 'an unresolved tie is no match');
assert.deepStrictEqual(plain(AnimeVost.searchQueries(card)), ['Провожающая в последний путь Фрирен', 'Провожающая']);
assert.deepStrictEqual(plain(AnimeVost.searchQueries({title: 'Блейм!'})), ['Блейм!', 'Блейм'], 'punctuation is dropped from the wider query');
assert.deepStrictEqual(plain(AnimeVost.searchQueries({title: 'Ох, мой бог'})), ['Ох, мой бог'], 'a short first word is not searched alone');
// AnimeVost writes "Кайдзю №8", YummyAnime "Кайдзю номер восемь": the same name.
assert.strictEqual(AnimeVost.matchRelease({title: 'Кайдзю номер восемь', yani_year: 2024, yani_titles: ['Kaijuu 8-gou']},
    [{id: 3516, title: 'Кайдзю №8 (второй сезон) / Kaijuu 8-gou 2nd Season [0-11 из 11]', year: '2025'}, {id: 3163, title: 'Кайдзю №8 / Kaijuu 8-gou [1-12 из 12]', year: '2024'}]).id, 3163);

const playlist = [
    {name: '2 серия', hd: 'http://video.animetop.info/720/2.mp4', std: 'http://video.animetop.info/2.mp4'},
    {name: '1 серия', hd: 'http://video.animetop.info/720/1.mp4', std: 'http://video.animetop.info/1.mp4'},
    {name: 'Анонс', hd: 'http://video.animetop.info/720/x.mp4'},
    {name: '3 серия', hd: '', std: 'http://video.animetop.info/3.mp4'}
];
const videos = AnimeVost.toVideos(frieren, playlist);
assert.strictEqual(videos.map((video) => video.number).join(','), '1,2,3', 'numbered episodes in order, extras left out');
assert.strictEqual(videos[0].iframe_url, 'https://video.animetop.info/720/1.mp4', 'HTTPS, best quality first');
assert.strictEqual(Object.keys(videos[0].yani_source_qualities).join(','), '720p,480p');
assert.strictEqual(videos[2].iframe_url, 'https://video.animetop.info/3.mp4', 'an episode with one quality still plays');
assert.deepStrictEqual(plain(videos[0].data), {player: 'AnimeVost', dubbing: 'AnimeVost'});
assert.strictEqual(videos[0].video_id, '', 'no YummyAnime video id: progress stays local');
assert.strictEqual(AnimeVost.toVideos(film, [{name: 'Фильм', hd: 'http://v/720/f.mp4'}])[0].number, '1', 'a film is episode 1');

(async () => {
    const calls = [];
    const api = {
        animevostSearch: (query) => { calls.push('search:' + query); return Promise.resolve([frieren2, frieren]); },
        animevostPlaylist: (id) => { calls.push('playlist:' + id); return Promise.resolve(playlist); }
    };
    const source = AnimeVost.create({api});
    const payload = {response: [{video_id: 7, number: '1', data: {player: 'Kodik', dubbing: 'Other'}}]};
    const merged = await source.withVideos(card, payload);
    assert.strictEqual(calls.join(','), 'search:Провожающая в последний путь Фрирен,playlist:3044', 'one search is enough when it matches');
    assert.strictEqual(merged.response.length, 4);
    assert.strictEqual(payload.response.length, 1, 'the cached YummyAnime payload is not changed');
    await source.withVideos(card, payload);
    assert.strictEqual(calls.length, 2, 'the lookup is cached');

    // The first word is searched when the full title finds nothing.
    const latin = [];
    const second = AnimeVost.create({api: {
        animevostSearch: (query) => { latin.push(query); return Promise.resolve(query === 'Провожающая' ? [frieren] : []); },
        animevostPlaylist: () => Promise.resolve(playlist)
    }});
    const found = await second.videos({yani_id: 5, title: 'Провожающая Фрирен', yani_year: 2023, yani_titles: ['Провожающая Фрирен', 'Sousou no Frieren']});
    assert.strictEqual(latin.join('|'), 'Провожающая Фрирен|Провожающая');
    assert.strictEqual(found.length, 3);

    const off = AnimeVost.create({api, enabled: () => false});
    assert.strictEqual((await off.videos(Object.assign({}, card, {yani_id: 6}))).length, 0, 'a disabled source asks nothing');
    const failing = AnimeVost.create({api: {animevostSearch: () => Promise.reject(new Error('down')), animevostPlaylist: () => Promise.reject(new Error('down'))}});
    assert.strictEqual((await failing.videos(Object.assign({}, card, {yani_id: 7}))).length, 0, 'a failing source resolves empty');

    const ui = fs.readFileSync('src/ui.js', 'utf8');
    assert.match(ui, /'aniliberty', 'animevost'[,\]]/);
    // AnimeVost is a Russian site: a Ukrainian interface does not ask it.
    assert.match(ui, /enabled: function \(\) \{ return russianSitesWanted\(\) && isPlaybackSourceEnabled\('animevost'\); \}/);
    assert.match(ui, /LampaYaniI18n\.getLanguage\(\) === 'uk'/);
    assert.match(ui, /return animeVost\.withVideos\(card, withAniLiberty\)/);
    assert.match(fs.readFileSync('build.js', 'utf8'), /src\/playback\/animevost\.js/);
    assert.match(fs.readFileSync('src/core/api.js', 'utf8'), /https:\/\/api\.animevost\.org\/v1/);
    console.log('AnimeVost source checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
