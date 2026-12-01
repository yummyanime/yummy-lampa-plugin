const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.61.2: Kodik episode frames, live notifications, refreshed team logos.

const build = fs.readFileSync('build.js', 'utf8');
assert.ok(build.indexOf('src/playback/yani-resolver.js') < build.indexOf('src/playback/kodik-frames.js'), 'Kodik frames need the resolver client');
assert.ok(build.indexOf('src/playback/kodik-frames.js') < build.indexOf('src/playback/ui-playback-browser.js'));
assert.ok(build.indexOf('src/core/realtime.js') >= 0);

// --- Kodik frames on the client.
const page = '<script>var thumbnails = ["//cloud2.solodcdn.com/a:1/u/x/thumb004.jpg", "//cloud2.solodcdn.com/b:1/u/x/thumb001.jpg", "//cloud2.solodcdn.com/c:1/u/x/thumb002.jpg"];\nif (thumbnails) var playerThumbnails = new PlayerThumbnails(thumbnails, 5000);</script>';
const storage = {};
const kodikContext = {
    console: {warn: function () {}},
    Promise: Promise,
    Number: Number,
    String: String,
    JSON: JSON,
    Date: Date,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    encodeURIComponent: encodeURIComponent,
    Lampa: {Storage: {get: function (key, fallback) { return key in storage ? storage[key] : fallback; }, set: function (key, value) { storage[key] = value; }}}
};
kodikContext.window = kodikContext;
vm.runInNewContext(fs.readFileSync('src/core/cors-proxy.js', 'utf8'), kodikContext);
vm.runInNewContext(fs.readFileSync('src/playback/kodik-frames.js', 'utf8'), kodikContext);
const Kodik = kodikContext.LampaYaniKodikFrames;
assert.strictEqual(Kodik.parseThumbnails(page).join(' '),
    'https://cloud2.solodcdn.com/b:1/u/x/thumb001.jpg https://cloud2.solodcdn.com/c:1/u/x/thumb002.jpg https://cloud2.solodcdn.com/a:1/u/x/thumb004.jpg');
assert.strictEqual(Kodik.parseThumbnails('<html>no frames</html>').length, 0);
assert.strictEqual(Kodik.videoPage({iframe_url: '//kodikplayer.com/season/116916/feb419343c39fb54f0478680a99eab1b/720p?episode=1'}),
    'https://kodikplayer.com/season/116916/feb419343c39fb54f0478680a99eab1b/720p?episode=1');
assert.strictEqual(Kodik.videoPage({iframe_url: '//aksor.tv/embed/1'}), '');
assert.strictEqual(Kodik.videoPage({iframe_url: 'https://evil.example/season/1/feb419343c39fb54f0478680a99eab1b/'}), '');
// Nothing can read the page in a plain browser: no frames, no requests.
assert.strictEqual(Kodik.transport(), '');
Kodik.frame({iframe_url: '//kodikplayer.com/seria/1/feb419343c39fb54f0478680a99eab1b/720p'}).then(function (frame) {
    assert.strictEqual(frame, '');
});
// Through the viewer's CORS proxy.
storage.yani_cors_proxy = 'https://proxy.example/';
assert.strictEqual(Kodik.transport(), 'proxy');
kodikContext.fetch = function (url) {
    assert.strictEqual(url, 'https://proxy.example/https://kodikplayer.com/seria/2/feb419343c39fb54f0478680a99eab1b/720p');
    return Promise.resolve({ok: true, text: function () { return Promise.resolve(page); }});
};
const viaProxy = Kodik.frame({iframe_url: '//kodikplayer.com/seria/2/feb419343c39fb54f0478680a99eab1b/720p'}).then(function (frame) {
    assert.strictEqual(frame, 'https://cloud2.solodcdn.com/b:1/u/x/thumb001.jpg', 'the first frame of the episode');
    storage.yani_cors_proxy = '';
});
// Through the resolver server.
kodikContext.LampaYaniResolver = {
    enabled: function () { return true; },
    baseUrl: function () { return 'http://resolver.local:8790'; },
    requestJson: function (url) {
        assert.strictEqual(url, 'http://resolver.local:8790/kodik/thumbnails?url=' + encodeURIComponent('https://kodikplayer.com/seria/3/feb419343c39fb54f0478680a99eab1b/720p'));
        return Promise.resolve({thumbnails: ['https://cdn.example/thumb001.jpg']});
    }
};
const viaResolver = viaProxy.then(function () {
    assert.strictEqual(Kodik.transport(), 'resolver');
    return Kodik.frame({iframe_url: '//kodikplayer.com/seria/3/feb419343c39fb54f0478680a99eab1b/720p'});
}).then(function (frame) {
    assert.strictEqual(frame, 'https://cdn.example/thumb001.jpg');
});

// The server route accepts the same pages and parses the same way.
const server = require('../server/kodik.js');
assert.strictEqual(server.playerUrl('//kodikplayer.com/season/116916/feb419343c39fb54f0478680a99eab1b/720p'), 'https://kodikplayer.com/season/116916/feb419343c39fb54f0478680a99eab1b/720p');
assert.strictEqual(server.playerUrl('https://example.com/season/1/feb419343c39fb54f0478680a99eab1b/'), '', 'no open proxy');
assert.strictEqual(server.playerUrl('file:///etc/passwd'), '');
assert.strictEqual(server.parseThumbnails(page)[0], 'https://cloud2.solodcdn.com/b:1/u/x/thumb001.jpg');
const serverIndex = fs.readFileSync('server/index.js', 'utf8');
assert.match(serverIndex, /const VERSION = '1\.4\.0';/);
assert.match(serverIndex, /path\.indexOf\('\/kodik\/'\) === 0 && kodikRoute\(request, response, path, parsed\.searchParams\)/);
assert.match(fs.readFileSync('server/deploy/Dockerfile', 'utf8'), /COPY [^\n]*kodik\.js/, 'the Docker image carries the new file');
assert.strictEqual(JSON.parse(fs.readFileSync('server/package.json', 'utf8')).version, '1.4.0');

// The playback browser asks Kodik only for episodes without a frame.
const browser = fs.readFileSync('src/playback/ui-playback-browser.js', 'utf8');
assert.match(browser, /var KODIK_FRAME_LIMIT = 60;/);
assert.match(browser, /if \(kodikRequested\[key\] \|\| frames\[key\] \|\| thumbnails\[key\] \|\| ownFrame\(video\) \|\| !pages\[key\]\) return;/);
assert.match(browser, /while \(kodikRunning < 2 && kodikQueue\.length && kodikStarted < KODIK_FRAME_LIMIT\)/);
assert.match(browser, /content\.append\(renderEpisodes\(\)\);\s*loadKodikFrames\(\);/);

// --- Live notifications.
const shown = [];
const counts = [];
const liveContext = {
    console: console,
    Promise: Promise,
    Number: Number,
    String: String,
    JSON: JSON,
    Math: Math,
    Date: Date,
    setTimeout: function (fn) { fn(); return 1; },
    clearTimeout: function () {},
    setInterval: function () { return 1; },
    clearInterval: function () {},
    encodeURIComponent: encodeURIComponent,
    LampaYaniI18n: {t: function (key) { return key; }, getLanguage: function () { return 'ru'; }},
    LampaYaniApi: {notificationCounts: function () { return Promise.resolve({unread_count: 4}); }},
    LampaYaniHomeInsights: {notificationCount: function (payload) { return payload.unread_count; }},
    Lampa: {Noty: {show: function (text) { shown.push(text); }}}
};
liveContext.window = liveContext;
vm.runInNewContext(fs.readFileSync('src/core/realtime.js', 'utf8'), liveContext);
const live = liveContext.LampaYaniRealtime;
live.onCount(function (count) { counts.push(count); });
assert.strictEqual(live.notificationText({title_html: '<b>Новая серия</b>', text_html: 'Фрирен&nbsp;2 — серия 3<br>Озвучка AniLibria'}),
    'Новая серия: Фрирен 2 — серия 3 Озвучка AniLibria');
live.handleMessage(JSON.stringify({event: 'notification', message: {id: 7, viewed: false, title_html: 'Новая серия', text_html: 'Фрирен 2'}}));
live.handleMessage(JSON.stringify({event: 'notification', message: {id: 7, viewed: false, title_html: 'Новая серия', text_html: 'Фрирен 2'}}));
live.handleMessage(JSON.stringify({event: 'notification', message: {id: 8, viewed: true, title_html: 'old'}}));
live.handleMessage('not json');
live.handleMessage(JSON.stringify({event: 'pong'}));
assert.strictEqual(shown.length, 1, 'a notification shows once, a viewed one never');
assert.strictEqual(shown[0], 'live_notification: Новая серия: Фрирен 2');
const realtime = fs.readFileSync('src/core/realtime.js', 'utf8');
assert.match(realtime, /'wss:\/\/' \+ host \+ '\/socket\?accept=/);
assert.match(realtime, /send\(\{event: 'subscribe-events'\}\);/);
assert.match(realtime, /if \(event && event\.code === 1008\) \{\s*denied = socketToken;/, 'a refused token is not retried');
assert.ok(!/console\.[a-z]+\([^)]*socketUrl/.test(realtime), 'the address with the token is never logged');
assert.match(fs.readFileSync('src/ui.js', 'utf8'), /if \(window\.LampaYaniRealtime\) LampaYaniRealtime\.start\(\);/);
const home = fs.readFileSync('src/home/ui-home.js', 'utf8');
assert.match(home, /stopLiveNotifications = window\.LampaYaniRealtime \? LampaYaniRealtime\.onCount\(/);
assert.match(home, /destroyed = true;\s*if \(stopLiveNotifications\) stopLiveNotifications\(\);/, 'the home screen lets go of the counter');
assert.match(fs.readFileSync('src/ui/ui-settings.js', 'utf8'), /name: 'yani_live_notifications', type: 'trigger', default: true/);

// --- Logos refreshed from the maintainer's set.
const badgesContext = {};
badgesContext.window = badgesContext;
vm.runInNewContext(fs.readFileSync('src/playback/ui-translation-badges.js', 'utf8'), badgesContext);
const badges = badgesContext.LampaYaniTranslationBadges;
assert.strictEqual(badges.resolve('2x2', 'voices').id, '2x2');
assert.strictEqual(badges.resolve('2х2', 'voices').id, '2x2', 'Cyrillic х too');
assert.match(badges.resolve('2x2', 'voices').logo, /^data:image\/webp;base64,/);
assert.match(badges.resolve('AniVolume', 'voices').logo, /^data:image\/webp;base64,/);

Promise.all([viaResolver]).then(function () {
    return new Promise(function (resolve) { setTimeout(resolve, 10); });
}).then(function () {
    assert.ok(counts.indexOf(4) >= 0, 'the unread count is re-read after a notification');
    console.log('kodik frames and live notifications tests passed');
}).catch(function (error) {
    console.error(error);
    process.exit(1);
});
