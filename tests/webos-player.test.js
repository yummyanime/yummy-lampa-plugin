const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

// 0.64.17: the launch of the LG system player, corrected on its way to the TV.

const source = fs.readFileSync('src/playback/webos-player.js', 'utf8');
const URL_HLS = 'https://cdn.example/1/720.mp4:hls:manifest.m3u8';
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

// tv.installed: ids that exist; tv.refuse: ids that fail to launch.
function television(tv) {
    const calls = [];
    const saved = {};
    const request = (uri, options) => {
        calls.push({uri, method: options.method, id: options.parameters.id || options.parameters.appId, payload: options.parameters.params && options.parameters.params.payload[0]});
        if (options.method === 'getAppLoadStatus') {
            if (tv.silentStatus) return options.onFailure({errorCode: -1});
            return options.onSuccess({exist: tv.installed.includes(options.parameters.appId)});
        }
        if (tv.installed.includes(options.parameters.id) && !(tv.refuse || []).includes(options.parameters.id)) options.onSuccess({});
        else options.onFailure({errorCode: '-101', errorText: 'not found'});
    };
    const context = {setTimeout: (run, time) => setTimeout(run, time).unref(), console: {warn() {}}, webOS: {service: {request}},
        Lampa: {Storage: {set: (key, value) => { saved[key] = value; }}}, LampaYaniStorage: {read: (key, fallback) => saved[key] || fallback}};
    context.window = context;
    vm.runInNewContext(source, context);
    // What Lampa 3.5 sends.
    const launch = (url, name) => context.webOS.service.request('luna://com.webos.applicationManager', {method: 'launch', parameters: {
        id: 'com.webos.app.photovideo', params: {payload: [{fullPath: url, fileName: name, lastPlayPosition: 42, deviceType: 'DMR', mediaType: 'VIDEO',
            dlnaInfo: {flagVal: 4096, protocolInfo: 'http-get:*:video/x-matroska:DLNA'}}]}}, onSuccess() {}, onFailure() { calls.push({lampaRetry: true}); }});
    return {api: context.LampaYaniWebOsPlayer, calls, launch, context, request, launches: () => calls.filter((call) => call.method === 'launch')};
}

(async () => {
    const PHOTO = 'com.webos.app.photovideo';
    const MEDIA = 'com.webos.app.mediadiscovery';

    let tv = television({installed: [MEDIA]});
    let opened = '';
    const options = {urls: [URL_HLS], failed() { assert.fail('must open'); }, opened(id) { opened = id; }};
    assert.strictEqual(tv.api.prepare(options), true);
    tv.launch(URL_HLS, 'Title: part 1/2 · Episode 3');
    await tick();
    assert.strictEqual(tv.launches().map((call) => call.id).join(), MEDIA, 'the app this TV has goes first');
    const sent = tv.launches()[0].payload;
    assert.match(sent.dlnaInfo.protocolInfo, /^http-get:\*:application\/vnd\.apple\.mpegurl:DLNA\.ORG_OP=01/);
    assert.strictEqual(sent.dlnaInfo.flagVal, 4096);
    assert.strictEqual(sent.fileName, 'Title part 1 2 · Episode 3');
    assert.strictEqual(sent.lastPlayPosition, 42, 'the saved position stays');
    assert.strictEqual(opened, MEDIA);
    assert.strictEqual(tv.context.webOS.service.request, tv.request, 'one launch only');
    assert.strictEqual(tv.api.last().app + tv.api.last().type + tv.api.last().result, 'mediadiscoverym3u8');

    // A TV that tells nothing about its apps is still asked to open them.
    tv = television({installed: [PHOTO], silentStatus: true});
    tv.api.prepare({urls: [URL_HLS], failed() { assert.fail('must open'); }});
    tv.launch(URL_HLS, 'x');
    await tick();
    assert.strictEqual(tv.launches().map((call) => call.id).join(), MEDIA + ',' + PHOTO);

    tv = television({installed: [MEDIA, PHOTO], refuse: [MEDIA, PHOTO]});
    let reason = '';
    tv.api.prepare({urls: [URL_HLS], failed(text) { reason = text; }});
    tv.launch(URL_HLS, 'x');
    await tick();
    assert.strictEqual(tv.launches().length, 3);
    assert.match(reason, /mediadiscovery \[-101\] not found/);
    assert.match(tv.api.last().result, /\[-101\]/);
    assert.ok(!tv.calls.some((call) => call.lampaRetry), 'Lampa must not repeat the launch');

    // Somebody else's video is passed on untouched.
    tv = television({installed: [PHOTO]});
    tv.api.prepare(options);
    tv.context.webOS.service.request('luna://com.webos.media', {method: 'selectTrack', parameters: {}, onSuccess() {}, onFailure() {}});
    tv.launch('http://192.168.1.2/torrent.mkv', 'torrent.mkv');
    await tick();
    assert.match(tv.launches()[0].payload.dlnaInfo.protocolInfo, /x-matroska/);
    assert.strictEqual(tv.context.webOS.service.request, tv.request);

    const {mimeType} = tv.api;
    assert.strictEqual(mimeType('https://a/1.mp4?x=1.m3u8'), 'video/mp4');
    assert.strictEqual(mimeType('https://a/v.mpd'), 'application/dash+xml');
    assert.strictEqual(mimeType('https://a/stream', 'm3u8'), 'application/vnd.apple.mpegurl');
    assert.strictEqual(mimeType('https://a/stream'), 'video/mp4');

    delete tv.context.webOS;
    assert.strictEqual(tv.api.prepare(options), false, 'no LG services, no launch');

    const launch = fs.readFileSync('src/playback/ui-playback-launch.js', 'utf8');
    assert.match(launch, /Lampa\.Player\.play\(item\);[\s\S]{0,200}Lampa\.Player\.runas\(''\);/, 'the next Lampa video must not inherit the LG player');
    const menu = fs.readFileSync('src/playback/ui-playback-menu.js', 'utf8');
    assert.match(menu, /externalPlayerKind\(\) === 'webos' && needsRequestHeaders\(current\)\) canExternal = false/);
    console.log('webOS player checks passed');
})().catch((error) => { console.error(error); process.exit(1); });
