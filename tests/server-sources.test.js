const assert = require('assert');
const fs = require('fs');

// The resolver reads AniDub, Amedia, SameBand and Animebesst for the plugin.
// These checks run on recorded fragments of their pages, never the network.

const sources = require('../server/sources.js');
const {normalize, splitNames, pickCandidate, SITES} = sources;

// Names as the sites write them.
assert.deepStrictEqual(splitNames('Провожающая в последний путь Фрирен (2 сезон) &#91;1-10 из 10&#93; / Sousou no Frieren 2nd Season смотреть аниме онлайн бесплатно'),
    ['Провожающая в последний путь Фрирен 2', 'Sousou no Frieren 2nd Season']);
assert.deepStrictEqual(splitNames('Провожающая в последний путь Фрирен (1 сезон)'), ['Провожающая в последний путь Фрирен'],
    'a first season is the plain name');
assert.deepStrictEqual(splitNames('«Провожающая в последний путь Фрирен» аниме смотреть онлайн'), ['Провожающая в последний путь Фрирен']);
assert.strictEqual(normalize('Кайдзю №8'), normalize('Кайдзю номер восемь'), 'numbers compare however they are written');
assert.strictEqual(normalize('葬送のフリーレン'), '葬送のフリーレン');

// Picking the page: a common name, the same year when both know it, no ties.
const season1 = {url: 'a', names: ['Провожающая в последний путь Фрирен'], year: 2023};
const season2 = {url: 'b', names: ['Провожающая в последний путь Фрирен'], year: 2026};
const names = ['Провожающая в последний путь Фрирен', 'Sousou no Frieren'];
assert.strictEqual(pickCandidate([season2, season1], names, 2023).url, 'a', 'the year tells seasons with one name apart');
assert.strictEqual(pickCandidate([season2], names, 2023), null, 'another year is no match');
assert.strictEqual(pickCandidate([{url: 'c', names: ['Фрирен: провожающая в последний путь'], year: 2023}], names, 2023).url, 'c',
    'the same words in another order match');
assert.strictEqual(pickCandidate([{url: 'd', names: ['Провожающая в последний путь Фрирен: Магия'], year: 2023}], names, 2023), null,
    'a longer name is another title');
assert.strictEqual(pickCandidate([{url: 'e', names, year: 0}, {url: 'f', names, year: 0}], names, 2023), null, 'a tie is no match');
assert.strictEqual(pickCandidate([{url: 'g', names: ['Sousou no Frieren'], year: 0}], names, 2023).url, 'g', 'a page without a year still matches by name');

// Page parsing on recorded fragments, with fetch replaced.
const pages = {
    'https://amd.online/1497-x.html': '<h1>Провожающая в последний путь Фрирен </h1><a href="https://amd.online/anime/god/2023/">2023</a>' +
        '<a data-vid="1" data-vlnk="https://aser.pro/vod/27218" href="#">1</a><a data-vid="2" data-vlnk="https://aser.pro/vod/27219" href="#">2</a>' +
        '<a data-vid="3" data-vlnk="https://aser.pro/vod/27222 " href="#">3</a><a href="https://amd.online/anime/god/1998/">1998</a>',
    'https://aser.pro/vod/27219': 'new Playerjs({file: "https://aser.pro/content/stream/x/002_27219/hls/index.m3u8"});',
    'https://online.anidub.com/11781-x.html': '<meta property="og:title" content="Провожающая в последний путь Фрирен / Sousou no Frieren [04 из XX]">' +
        '<a href="https://online.anidub.com/xfsearch/year/2023/">2023</a><iframe src="https://player26.ladonyvesna2005.info/index.php?v=/s3/ac29a4906864e27f2c1016be583f39e3"></iframe>',
    'https://player26.ladonyvesna2005.info/index.php?v=/s3/ac29a4906864e27f2c1016be583f39e3&playlist':
        '{"link":"\\/s3\\/ac29a4906864e27f2c1016be583f39e3","label":"1 серия"},{"link":"\\/s1\\/ea4bd80a709d872ebae6ba6bcbd2c5ea","label":"2 серия"}',
    'https://player26.ladonyvesna2005.info/vid.php?v=/s1/ea4bd80a709d872ebae6ba6bcbd2c5ea':
        '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nhttps://cdn5.anivids.link/vod3/s1/x/fhd.mp4/chunk.m3u8?md5=a',
    'https://anime1.best/anime1-online/5242-x.html': '<meta property="og:title" content="Провожающая в последний путь Фрирен (1 сезон) / Sousou no Frieren смотреть аниме онлайн бесплатно">' +
        '<script>var videoList = [{"id":"1","link":"\\/\\/plus6.aff1best.org\\/vod\\/1"},{"id":"2-3","link":"\\/\\/plus6.aff1best.org\\/vod\\/2"}];</script>',
    'https://evil.example/': 'never'
};
const requested = [];
global.fetch = async (url, init) => {
    requested.push(url);
    if (!Object.prototype.hasOwnProperty.call(pages, url)) return {ok: false, status: 404, url, text: async () => ''};
    return {ok: true, status: 200, url, text: async () => pages[url], headers: {get: () => ''}};
};

const site = (id) => SITES.find((item) => item.id === id);

(async () => {
    const amedia = site('amedia');
    const amediaPage = await amedia.describe('https://amd.online/1497-x.html');
    assert.strictEqual(amediaPage.year, 2023, 'the first year link is the title\'s own');
    assert.deepStrictEqual(amediaPage.names[0], 'Провожающая в последний путь Фрирен');
    const amediaEpisodes = await amedia.episodes('https://amd.online/1497-x.html');
    assert.strictEqual(amediaEpisodes.list.map((item) => item.number).join(','), '1,2,3', 'a stray space in a link does not lose the episode');
    const amediaStream = await amedia.stream('https://amd.online/1497-x.html', 2);
    assert.strictEqual(amediaStream.url, 'https://aser.pro/content/stream/x/002_27219/hls/index.m3u8');
    assert.strictEqual(amediaStream.direct, true, 'Amedia serves CORS: the player is redirected to it');

    const anidub = site('anidub');
    const anidubPage = await anidub.describe('https://online.anidub.com/11781-x.html');
    assert.strictEqual(anidubPage.year, 2023);
    assert.ok(anidubPage.names.includes('Sousou no Frieren'));
    const anidubEpisodes = await anidub.episodes('https://online.anidub.com/11781-x.html');
    assert.strictEqual(anidubEpisodes.list.map((item) => item.number + ':' + item.ref).join(','),
        '1:s3/ac29a4906864e27f2c1016be583f39e3,2:s1/ea4bd80a709d872ebae6ba6bcbd2c5ea');
    const anidubStream = await anidub.stream('https://online.anidub.com/11781-x.html', 2);
    assert.ok(/^#EXTM3U/.test(anidubStream.text));
    assert.strictEqual(anidubStream.headers.Origin, 'https://player26.ladonyvesna2005.info', 'the CDN wants the player as Referer');
    assert.ok(!anidubStream.direct, 'AniDub links are bound to the User-Agent: they are proxied');

    const besst = site('animebesst');
    const besstEpisodes = await besst.episodes('https://anime1.best/anime1-online/5242-x.html');
    assert.strictEqual(besstEpisodes.list.map((item) => item.number).join(','), '1,2,3', 'a "2-3" entry covers both episodes');
    assert.deepStrictEqual((await besst.describe('https://anime1.best/anime1-online/5242-x.html')).names,
        ['Провожающая в последний путь Фрирен', 'Sousou no Frieren']);

    // AnimeON: found by the MyAnimeList id, one entry per dubbing on Ashdi,
    // nothing at all when Ashdi refuses the server's country.
    const animeon = site('animeon');
    Object.assign(pages, {
        'https://animeon.club/api/anime/search?text=Sousou%20no%20Frieren': JSON.stringify({result: [
            {id: 7121, malId: '56885', titleUa: 'Заклинання Фрірен'}, {id: 924, malId: '52991', titleUa: 'Проводжальниця Фрірен'}]}),
        'https://animeon.club/api/player/924/translations': JSON.stringify({translations: [
            {translation: {id: 1166, name: '4UA'}, player: [{name: 'Moon', id: 3917}]},
            {translation: {id: 1093, name: 'FanVoxUA'}, player: [{name: 'Moon', id: 1}, {name: 'Ashdi', id: 1209}, {name: 'Fenix', id: 5}]}]}),
        'https://animeon.club/api/player/924/episodes?playerId=1209&translationId=1093&take=500&skip=0': JSON.stringify({episodes: [
            {id: 14207, episode: 1}, {id: 14208, episode: 2}]}),
        'https://animeon.club/api/player/14207/episode': JSON.stringify({videoUrl: 'https://ashdi.vip/vod/104245?player=animeon.club'}),
        'https://animeon.club/api/player/14208/episode': JSON.stringify({videoUrl: 'https://ashdi.vip/vod/104246?player=animeon.club'}),
        'https://ashdi.vip/vod/104245?player=animeon.club': 'new Playerjs({file:"https://ashdi.vip/video28/1/x/hls/index.m3u8"})',
        'https://ashdi.vip/vod/104246?player=animeon.club': 'new Playerjs({file:"https://ashdi.vip/video28/2/x/hls/index.m3u8"})',
        'https://ashdi.vip/video28/2/x/hls/index.m3u8': '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=1280x720\n720/index.m3u8'
    });
    const frierenNames = ['Провожающая в последний путь Фрирен', 'Sousou no Frieren'];
    assert.deepStrictEqual(await animeon.findAll(frierenNames, 2023, 0), [], 'without a MyAnimeList id nothing is guessed');
    const offered = await animeon.findAll(frierenNames, 2023, 52991);
    assert.strictEqual(offered.length, 1, 'only dubbings on Ashdi are offered');
    assert.strictEqual(offered[0].dubbing, 'FanVoxUA');
    assert.strictEqual(offered[0].player, 'AnimeOn');
    assert.strictEqual(offered[0].episodes.join(','), '1,2');
    const ashdiStream = await animeon.stream(offered[0].page, 2);
    assert.strictEqual(ashdiStream.url, 'https://ashdi.vip/video28/2/x/hls/index.m3u8');
    assert.ok(/^#EXTM3U/.test(ashdiStream.text) && !ashdiStream.direct, 'Ashdi streams go through the proxy');
    assert.strictEqual(await animeon.stream('https://evil.example/api/player/1/episodes?playerId=1&translationId=1', 1), null,
        'a play key that is not an AnimeON episode list is refused');

    pages['https://ashdi.vip/vod/104245?player=animeon.club'] = '<div>Змініть країну перегляду</div>';
    const blocked = await sources.find(frierenNames, 2023, ['animeon'], 52991);
    assert.strictEqual(blocked.length, 0, 'a country Ashdi refuses gets no Ukrainian dubbings at all');

    // Only the site's own hosts are fetched.
    await assert.rejects(() => amedia.describe('https://evil.example/'), /not allowed/);
    assert.ok(!requested.includes('https://evil.example/'), 'a foreign host is never requested');

    // Wiring into the resolver and its image.
    const index = fs.readFileSync('server/index.js', 'utf8');
    assert.match(index, /require\('\.\/sources'\)/);
    assert.match(index, /path\.indexOf\('\/sources\/'\) === 0 && sourceRoutes\(/);
    assert.match(fs.readFileSync('server/deploy/Dockerfile', 'utf8'), /COPY index\.js alloha-session\.js wrapper\.js sources\.js[^\n]* \.\//,
        'the image must contain sources.js');
    const routes = fs.readFileSync('server/sources.js', 'utf8');
    assert.match(routes, /verifiedTarget\(query\.get\('u'\), query\.get\('s'\)\)/, 'proxied links must be signed');
    assert.match(routes, /\^https:\\\/\\\/player\\d\*\\\.ladonyvesna2005\\\.info\$/, 'the Referer passed in a link is checked');
    console.log('Server sources checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
