const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const createLampaStorage = require('./lampa-storage');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

// The source check counts the test title's episodes that YummyAnime lists
// with YummyPlayer; yummyplayer.me itself is never asked (it has no CORS).
function start(body) {
    const lampa = createLampaStorage();
    const urls = [];
    const window = {
        Lampa: {Storage: lampa.Storage, Noty: {show: () => {}}},
        localStorage: lampa.localStorage,
        LampaYaniI18n: {getLanguage: () => 'ru', t: (key) => key},
        LampaYaniAuth: {token: () => '', get: () => ({}), refreshIfNeeded: () => Promise.resolve()},
        addEventListener: () => {}
    };
    const context = {
        window, Lampa: window.Lampa, LampaYaniAuth: window.LampaYaniAuth, LampaYaniI18n: window.LampaYaniI18n,
        URLSearchParams, AbortController, Promise, console, Date, setTimeout, clearTimeout,
        fetch: (url) => {
            urls.push(url);
            return Promise.resolve({ok: true, status: 200, headers: {get: () => 'application/json'}, json: () => Promise.resolve(body)});
        }
    };
    vm.createContext(context);
    vm.runInContext(read('src/core/config.js'), context);
    context.LampaYaniConfig = window.LampaYaniConfig;
    context.LampaYaniConfig.requestRetries = 0;
    vm.runInContext(read('src/core/storage.js'), context);
    context.LampaYaniStorage = window.LampaYaniStorage;
    vm.runInContext(read('src/core/api-mirror.js'), context);
    context.LampaYaniApiMirror = window.LampaYaniApiMirror;
    vm.runInContext(read('src/core/api.js'), context);
    return {api: window.LampaYaniApi, urls};
}

(async function () {
    const yummy = (number, team) => ({number, iframe_url: 'https://yummyplayer.me/player/27233/' + number + '?default_audio=' + team, data: {player: 'Плеер Yummy'}});
    let app = start({response: [
        yummy('1', 1), yummy('1', 2), yummy('2', 1),
        {number: '3', iframe_url: '//kodikplayer.com/seria/1/a/720p', data: {player: 'Плеер Kodik'}}
    ]});
    assert.strictEqual(await app.api.checkYummyPlayerEpisodes(), 2, 'episodes are counted once, whatever the teams');
    assert.strictEqual(app.urls.length, 1);
    assert.ok(app.urls[0].startsWith('https://api.yani.tv/anime/27233/videos'), app.urls[0]);

    app = start({response: []});
    assert.strictEqual(await app.api.checkYummyPlayerEpisodes(), 0);
    app = start({});
    await assert.rejects(app.api.checkYummyPlayerEpisodes(), /Invalid YummyAnime response/);

    // The own list and its daily snapshot are gone.
    ['src/core/api.js', 'src/core/config.js', 'build.js', '.github/workflows/pages.yml'].forEach((file) => {
        assert.doesNotMatch(read(file), /yummyplayer\.me\/api|yummySnapshot|yummyPlayerUrl|update-yummyplayer/, file);
    });
    console.log('YummyPlayer source check passed');
}()).catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
